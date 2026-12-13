import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
if (!apiKey && fs.existsSync('.env')) {
  const m = fs.readFileSync('.env', 'utf8').match(/(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*["']?([^\s"'\r\n]+)/);
  if (m) apiKey = m[1];
}
if (!apiKey) { console.error('Khong tim thay GEMINI_API_KEY trong .env!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_scan';
fs.mkdirSync(OUT_DIR, { recursive: true });

const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
// Uu tien bo De luyen TSA 3 phan truoc
const scanPdfs = manifest
  .filter(x => x.kind === 'scan')
  .sort((a, b) => (b.folder.includes('TSA 3') ? 1 : 0) - (a.folder.includes('TSA 3') ? 1 : 0));

const models = ['gemini-3.1-flash-lite-preview', 'gemini-3.5-flash-lite'];
let modelIdx = 0;

function safeName(rel) {
  return rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';
}

async function renderPageToBase64(doc, pageNum) {
  const page = await doc.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toBuffer('image/jpeg', 82).toString('base64');
}

async function callGeminiVision(imagesBase64, sourceName, pageRange) {
  const prompt = `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy (TSA - ĐHBK Hà Nội).
Đọc các trang ảnh đề thi sau (${sourceName}, trang ${pageRange}) và trích xuất TẤT CẢ câu hỏi thành JSON array thuần túy.
Mỗi phần tử gồm:
- "question_type": "Trac_nghiem_1_dap_an" | "Dung_Sai_4_y" | "Dien_dap_an_ngan" | "Keo_tha" | "Chon_nhieu_dap_an"
- "content": nội dung câu hỏi đầy đủ (dùng LaTeX $...$, escape \\\\ chuẩn JSON)
- "options": object {"A":"...","B":"...","C":"...","D":"..."} hoặc rỗng nếu điền đáp án
- "answer": đáp án chính xác (tự giải nếu đề chưa có)
- "solution": lời giải chi tiết từng bước (LaTeX $...$)
- "difficulty": "M1" | "M2" | "M3"
- "topic": chủ đề môn học`;

  const parts = [
    { text: prompt },
    ...imagesBase64.map(b64 => ({ inlineData: { mimeType: 'image/jpeg', data: b64 } }))
  ];

  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
        })
      });
      if (res.status === 429 || res.status === 503) {
        modelIdx++;
        await new Promise(r => setTimeout(r, 4000));
        continue;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      let raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      return JSON.parse(raw);
    } catch (err) {
      modelIdx++;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  return [];
}

console.log(`Bat dau boc ${scanPdfs.length} file scanPdf bang Gemini Flash Lite...`);

for (let i = 0; i < scanPdfs.length; i++) {
  const item = scanPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) {
    console.log(`[Bo qua - da xong] (${i + 1}/${scanPdfs.length}) ${item.rel}`);
    continue;
  }

  console.log(`\n[${i + 1}/${scanPdfs.length}] Dang scan: ${item.rel} (${item.pages} trang)`);
  const data = new Uint8Array(fs.readFileSync(item.path));
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const allQuestions = [];

  for (let p = 1; p <= doc.numPages; p += 2) {
    const endP = Math.min(p + 1, doc.numPages);
    const imgs = [];
    for (let k = p; k <= endP; k++) {
      imgs.push(await renderPageToBase64(doc, k));
    }
    const qs = await callGeminiVision(imgs, item.rel, `${p}-${endP}`);
    if (Array.isArray(qs)) {
      for (const q of qs) {
        if (q && q.content) {
          q.source_pdf = item.rel;
          q.folder = item.folder;
          allQuestions.push(q);
        }
      }
    }
    console.log(`  -> Trang ${p}-${endP}/${doc.numPages}: tong ${allQuestions.length} cau`);
    await new Promise(r => setTimeout(r, 4200));
  }

  fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));
  console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
}
console.log('\nHOAN TAT TOAN BO 337 FILE SCAN PDF!');
