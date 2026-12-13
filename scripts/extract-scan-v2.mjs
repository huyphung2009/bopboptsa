import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let createCanvas;
try { ({ createCanvas } = await import('@napi-rs/canvas')); }
catch { ({ createCanvas } = await import('canvas')); }

const mode = (process.argv[2] || 'gemini').toLowerCase();
const env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const getEnv = k => env.match(new RegExp(k + '\\s*=\\s*["\']?([^\\s"\'\\r\\n]+)'))?.[1];

const GEMINI_KEY = getEnv('GEMINI_API_KEY');
const OR_KEY = getEnv('OPENROUTER_API_KEY');
const OUT_DIR = 'bank/extracted_scan';
const IMG_DIR = 'public/tsa_images';

const safeName = s => s.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) + '.json';
const safeImgBase = s => s.replace(/[^a-zA-Z0-9]/g, '_').slice(-60);

const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
let scanPdfs = manifest.filter(x => x.kind === 'scan');
if (mode === 'openrouter') scanPdfs = [...scanPdfs].reverse();

let geminiModels = ['gemini-3.1-flash-lite-preview', 'gemini-3.5-flash-lite'];
let orModels = [];
let modelIdx = 0;

if (mode === 'openrouter') {
  const mRes = await fetch('https://openrouter.ai/api/v1/models');
  const mData = await mRes.json();
  orModels = (mData.data || [])
    .filter(m => m.id.endsWith(':free') && (m.architecture?.modality?.includes('image') || m.architecture?.input_modalities?.includes('image')))
    .map(m => m.id);
  console.log('OpenRouter Free Vision models:', orModels.slice(0, 6));
}

async function renderPage(doc, pageNum) {
  const page = await doc.getPage(pageNum);
  const vp = page.getViewport({ scale: 1.5 });
  const canvas = createCanvas(Math.floor(vp.width), Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas.toBuffer('image/jpeg', 82).toString('base64');
}

function buildPrompt(fileRel, pagesStr, lastPassage) {
  const ctxHint = lastPassage
    ? `\nNGỮ LIỆU TRANG TRƯỚC ĐANG DỞ (nếu câu hỏi trang này hỏi về ngữ liệu này thì đặt "uses_passage": true):\n"""\n${lastPassage.slice(0, 3500)}\n"""\n`
    : '';
  return `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy TSA (Bách Khoa). Hãy bóc tách 2 trang ảnh (${pagesStr}) của file "${fileRel}".
${ctxHint}
QUY TẮC BẮT BUỘC:
1. Trả về DUY NHẤT 1 JSON Object theo mẫu:
{
  "current_passage": "Trích xuất ĐẦY ĐỦ ngữ liệu bài đọc hiểu / đề dẫn thí nghiệm Khoa học / bảng số liệu (dạng Markdown Table) xuất hiện trên 2 trang này. Nếu là câu Toán độc lập không có ngữ liệu chung thì để chuỗi rỗng \"\".",
  "questions": [
    {
      "question_type": "Trac_nghiem_1_dap_an | Dung_Sai_4_y | Chon_nhieu_dap_an | Dien_khuyet | Keo_tha",
      "uses_passage": true,
      "content": "Nội dung câu hỏi (giữ nguyên bảng số liệu dạng Markdown Table nếu có)",
      "options": { "A": "...", "B": "...", "C": "...", "D": "..." },
      "answer": "Đáp án đúng nếu có trong ảnh, không có thì để \"\"",
      "solution": "Lời giải chi tiết nếu có trong ảnh, không có thì để \"\"",
      "difficulty": "M1 | M2 | M3",
      "topic": "Chủ đề ngắn gọn",
      "has_image": false,
      "image_page_offset": 0
    }
  ]
}
2. LATEX: CHỈ bọc công thức toán/lý/hóa trong $...$ (ví dụ $x^2 + 1 = 0$). TUYỆT ĐỐI KHÔNG bọc cả câu tiếng Việt vào dấu $...$.
3. HÌNH VẼ / ĐỒ THỊ: Nếu câu hỏi hoặc ngữ liệu có hình vẽ hình học, đồ thị hàm số, sơ đồ mạch điện, biểu đồ ảnh không thể gõ bằng chữ -> đặt "has_image": true và "image_page_offset": 0 (nếu hình ở ảnh 1) hoặc 1 (nếu hình ở ảnh 2).
4. Không bịa câu hỏi nếu trang chỉ có bìa hoặc chỉ có ngữ liệu (khi đó "questions": [] nhưng vẫn điền đầy đủ "current_passage").`;
}

function parseJsonObj(raw) {
  const s = raw.indexOf('{'), e = raw.lastIndexOf('}');
  if (s === -1 || e === -1) return { current_passage: '', questions: [] };
  const slice = raw.slice(s, e + 1);
  try { return JSON.parse(slice); }
  catch {
    try { return JSON.parse(slice.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
    catch { return { current_passage: '', questions: [] }; }
  }
}

async function callAI(imgs, fileRel, pagesStr, lastPassage) {
  const prompt = buildPrompt(fileRel, pagesStr, lastPassage);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (mode === 'gemini') {
        const model = geminiModels[modelIdx % geminiModels.length];
        const parts = [{ text: prompt }, ...imgs.map(im => ({ inline_data: { mime_type: 'image/jpeg', data: im.b64 } }))];
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.1, responseMimeType: 'application/json' } })
        });
        if ([429, 503, 404].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
        return parseJsonObj(raw);
      } else {
        const model = orModels[modelIdx % orModels.length];
        const content = [{ type: 'text', text: prompt }, ...imgs.map(im => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${im.b64}` } }))];
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${OR_KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://bopboptsa.local', 'X-Title': 'BopBop TSA V2' },
          body: JSON.stringify({ model, messages: [{ role: 'user', content }], temperature: 0.1 })
        });
        if ([429, 503, 404, 402].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const raw = data.choices?.[0]?.message?.content || '';
        return parseJsonObj(raw);
      }
    } catch (err) {
      console.log(`  [${mode.toUpperCase()} ERR]`, err.message.slice(0, 100));
      modelIdx++;
      await new Promise(r => setTimeout(r, 3500));
    }
  }
  return { current_passage: '', questions: [] };
}

console.log(`Bat dau V2 (${mode.toUpperCase()}) cho ${scanPdfs.length} file scan PDF...`);

for (let i = 0; i < scanPdfs.length; i++) {
  const item = scanPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) { console.log(`[Bo qua] ${item.rel}`); continue; }

  console.log(`\n[${i + 1}/${scanPdfs.length}] Dang scan V2: ${item.rel} (${item.pages} trang)`);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(item.path)), verbosity: 0 }).promise;
  const allQuestions = [];
  const imgBase = safeImgBase(item.rel);
  let lastPassage = '';

  for (let p = 1; p <= doc.numPages; p += 2) {
    const endP = Math.min(p + 1, doc.numPages);
    const imgs = [];
    for (let k = p; k <= endP; k++) imgs.push({ page: k, b64: await renderPage(doc, k) });

    const resObj = await callAI(imgs, item.rel, `${p}-${endP}`, lastPassage);
    if (resObj.current_passage && resObj.current_passage.trim().length > 30) {
      lastPassage = resObj.current_passage.trim();
    }

    const qs = Array.isArray(resObj.questions) ? resObj.questions : [];
    for (const q of qs) {
      if (!q || !q.content) continue;
      if (q.uses_passage && lastPassage) q.passage = lastPassage;
      if (q.has_image) {
        const picked = imgs[q.image_page_offset === 1 && imgs[1] ? 1 : 0];
        const imgName = `${imgBase}_p${picked.page}.jpg`;
        const imgPath = path.join(IMG_DIR, imgName);
        if (!fs.existsSync(imgPath)) fs.writeFileSync(imgPath, Buffer.from(picked.b64, 'base64'));
        q.image_url = `/tsa_images/${imgName}`;
      }
      q.source_pdf = item.rel;
      q.folder = item.folder;
      q.page = p;
      allQuestions.push(q);
    }

    const pFlag = lastPassage ? ' | Co ngu lieu' : '';
    console.log(`  -> Trang ${p}-${endP}/${doc.numPages}: tong ${allQuestions.length} cau${pFlag}`);
    await new Promise(r => setTimeout(r, 4000));
  }

  if (allQuestions.length > 0) {
    fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));
    console.log(`  [DA LUU V2] ${outFile} (${allQuestions.length} cau)`);
  } else {
    console.log(`  [BO QUA - 0 CAU] Khong luu checkpoint`);
  }
}
