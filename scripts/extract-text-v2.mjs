import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let createCanvas;
try { ({ createCanvas } = await import('@napi-rs/canvas')); }
catch { ({ createCanvas } = await import('canvas')); }

const mode = (process.argv[2] || 'gemma').toLowerCase();
const env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const getEnv = k => env.match(new RegExp(k + '\\s*=\\s*["\']?([^\\s"\'\\r\\n]+)'))?.[1];

const GEMINI_KEY = getEnv('GEMINI_API_KEY');
const COHERE_KEY = getEnv('COHERE_API_KEY');
const OUT_DIR = 'bank/extracted_text';
const IMG_DIR = 'public/tsa_images';

const safeName = s => s.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) + '.json';
const safeImgBase = s => s.replace(/[^a-zA-Z0-9]/g, '_').slice(-60);

const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
let textPdfs = manifest.filter(x => x.kind === 'text');
if (mode === 'cohere') textPdfs = [...textPdfs].reverse();

let gemmaModels = ['gemma-4-31b-it', 'gemma-4-26b-a4b-it'];
const cohereModels = ['command-a-03-2025', 'command-r-plus-08-2024', 'command-r-08-2024'];
let modelIdx = 0;

if (mode === 'gemma') {
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_KEY}`);
    const d = await r.json();
    const found = (d.models || []).map(m => m.name.replace('models/', '')).filter(n => n.includes('gemma-4'));
    if (found.length) gemmaModels = found;
  } catch {}
  console.log('Gemma 4 models:', gemmaModels);
}

async function renderPageToFile(doc, pageNum, imgPath) {
  if (fs.existsSync(imgPath)) return;
  const page = await doc.getPage(pageNum);
  const vp = page.getViewport({ scale: 1.5 });
  const canvas = createCanvas(Math.floor(vp.width), Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  fs.writeFileSync(imgPath, canvas.toBuffer('image/jpeg', 82));
}

function buildPrompt(fileRel, pagesStr, textChunk, lastPassage) {
  const ctxHint = lastPassage
    ? `\nNGỮ LIỆU TRANG TRƯỚC ĐANG DỞ (nếu câu hỏi đoạn này hỏi về ngữ liệu này thì đặt "uses_passage": true):\n"""\n${lastPassage.slice(0, 3500)}\n"""\n`
    : '';
  return `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy TSA (Bách Khoa). Hãy bóc tách nội dung trang (${pagesStr}) của file "${fileRel}".
${ctxHint}
NỘI DUNG VĂN BẢN TRÍCH XUẤT TỪ PDF:
"""
${textChunk.slice(0, 12000)}
"""

QUY TẮC BẮT BUỘC:
1. Trả về DUY NHẤT 1 JSON Object theo mẫu:
{
  "current_passage": "Trích xuất ĐẦY ĐỦ ngữ liệu bài đọc hiểu / đề dẫn thí nghiệm Khoa học / bảng số liệu (dạng Markdown Table) xuất hiện trong đoạn này. Nếu là câu Toán độc lập không có ngữ liệu chung thì để chuỗi rỗng \"\".",
  "questions": [
    {
      "question_type": "Trac_nghiem_1_dap_an | Dung_Sai_4_y | Chon_nhieu_dap_an | Dien_khuyet | Keo_tha",
      "uses_passage": true,
      "content": "Nội dung câu hỏi (giữ nguyên bảng số liệu dạng Markdown Table nếu có)",
      "options": { "A": "...", "B": "...", "C": "...", "D": "..." },
      "answer": "Đáp án đúng nếu có trong văn bản, không có thì để \"\"",
      "solution": "Lời giải chi tiết nếu có trong văn bản, không có thì để \"\"",
      "difficulty": "M1 | M2 | M3",
      "topic": "Chủ đề ngắn gọn",
      "has_image": false
    }
  ]
}
2. LATEX: CHỈ bọc công thức toán/lý/hóa trong $...$ (ví dụ $x^2 + 1 = 0$). TUYỆT ĐỐI KHÔNG bọc cả câu tiếng Việt vào dấu $...$.
3. HÌNH VẼ / ĐỒ THỊ: Nếu câu hỏi nhắc tới "hình vẽ bên", "đồ thị sau", "sơ đồ sau" -> đặt "has_image": true.
4. Nếu đoạn văn chỉ là bìa hoặc chỉ có ngữ liệu -> "questions": [] nhưng vẫn điền đầy đủ "current_passage".`;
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

async function callAI(fileRel, pagesStr, textChunk, lastPassage) {
  const prompt = buildPrompt(fileRel, pagesStr, textChunk, lastPassage);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (mode === 'gemma') {
        const model = gemmaModels[modelIdx % gemmaModels.length];
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.1 } })
        });
        if ([429, 503, 404].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const parts = data.candidates?.[0]?.content?.parts || []; const raw = parts.filter(p => !p.thought).map(p => p.text).join('') || parts[parts.length-1]?.text || '';
        return parseJsonObj(raw);
      } else {
        const model = cohereModels[modelIdx % cohereModels.length];
        const res = await fetch('https://api.cohere.com/v2/chat', {
          method: 'POST',
          headers: { Authorization: `Bearer ${COHERE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.1 })
        });
        if ([429, 503, 404].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const raw = data.message?.content?.map(c => c.text).join('') || '';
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

console.log(`Bat dau TEXT V2 (${mode.toUpperCase()}) cho ${textPdfs.length} file...`);

for (let i = 0; i < textPdfs.length; i++) {
  const item = textPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) { console.log(`[Bo qua] ${item.rel}`); continue; }

  console.log(`\n[${i + 1}/${textPdfs.length}] Dang boc TEXT V2: ${item.rel} (${item.pages} trang)`);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(item.path)), verbosity: 0 }).promise;
  const allQuestions = [];
  const imgBase = safeImgBase(item.rel);
  let lastPassage = '';

  for (let p = 1; p <= doc.numPages; p += 2) {
    const endP = Math.min(p + 1, doc.numPages);
    let chunk = '';
    for (let k = p; k <= endP; k++) {
      const page = await doc.getPage(k);
      const tc = await page.getTextContent();
      chunk += `\n--- TRANG ${k} ---\n` + tc.items.map(it => it.str).join(' ');
    }
    if (chunk.trim().length < 30) continue;

    const resObj = await callAI(item.rel, `${p}-${endP}`, chunk, lastPassage);
    if (resObj.current_passage && resObj.current_passage.trim().length > 30) {
      lastPassage = resObj.current_passage.trim();
    }

    const qs = Array.isArray(resObj.questions) ? resObj.questions : [];
    for (const q of qs) {
      if (!q || !q.content) continue;
      if (q.uses_passage && lastPassage) q.passage = lastPassage;
      if (q.has_image) {
        const imgName = `${imgBase}_p${p}.jpg`;
        await renderPageToFile(doc, p, path.join(IMG_DIR, imgName));
        q.image_url = `/tsa_images/${imgName}`;
      }
      q.source_pdf = item.rel;
      q.folder = item.folder;
      q.page = p;
      allQuestions.push(q);
    }

    const pFlag = lastPassage ? ' | Co ngu lieu' : '';
    console.log(`  -> Trang ${p}-${endP}/${doc.numPages}: tong ${allQuestions.length} cau${pFlag}`);
    await new Promise(r => setTimeout(r, 3500));
  }

  if (allQuestions.length > 0) {
    fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));
    console.log(`  [DA LUU TEXT V2] ${outFile} (${allQuestions.length} cau)`);
  } else {
    console.log(`  [BO QUA - 0 CAU] Khong luu checkpoint`);
  }
}

