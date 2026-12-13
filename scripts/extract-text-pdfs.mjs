import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

// 1. Doc API key tu .env
let apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
if (!apiKey && fs.existsSync('.env')) {
  const m = fs.readFileSync('.env', 'utf8').match(/(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*["']?([^\s"'\r\n]+)/);
  if (m) apiKey = m[1];
}
if (!apiKey) { console.error('Khong tim thay GEMINI_API_KEY trong .env!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_text';
fs.mkdirSync(OUT_DIR, { recursive: true });

const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
// Uu tien boc DE AECK va TOAN TSA truoc, bo qua file da xong
const textPdfs = manifest.filter(x => x.kind === 'text');
const models = ['gemma-4-31b-it', 'gemma-4-26b-a4b-it'];
let modelIdx = 0;

function safeName(rel) {
  return rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';
}

async function callGemma(chunkText, sourceName) {
  const prompt = `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy (TSA - ĐHBK Hà Nội).
Trích xuất TẤT CẢ câu hỏi trong đoạn văn bản sau thành JSON array thuần túy (chỉ trả về JSON array, không giải thích).
Mỗi phần tử gồm:
- "question_type": "Trac_nghiem_1_dap_an" | "Dung_Sai_4_y" | "Dien_dap_an_ngan" | "Keo_tha" | "Chon_nhieu_dap_an"
- "content": nội dung câu hỏi (dùng LaTeX $...$, escape \\\\ chuẩn JSON)
- "options": object {"A":"...","B":"...","C":"...","D":"..."} hoặc mảng/rỗng nếu điền đáp án
- "answer": đáp án chính xác (tự giải nếu đề chưa có đáp án)
- "solution": lời giải chi tiết từng bước (LaTeX $...$)
- "difficulty": "M1" | "M2" | "M3"
- "topic": chủ đề môn học

Nguồn: ${sourceName}
Văn bản:
${chunkText}`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1 }
        })
      });
      if (res.status === 429 || res.status === 503) {
        modelIdx++;
        await new Promise(r => setTimeout(r, 3000));
        continue;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || []; let raw = parts.filter(p => !p.thought).map(p => p.text).join('') || parts[parts.length - 1]?.text || '[]';
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      return JSON.parse(raw);
    } catch (err) {
      modelIdx++;
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return [];
}

console.log(`Bat dau boc ${textPdfs.length} file textPdf bang Gemma 4...`);

for (let i = 0; i < textPdfs.length; i++) {
  const item = textPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) {
    console.log(`[Bo qua - da xong] (${i + 1}/${textPdfs.length}) ${item.rel}`);
    continue;
  }

  console.log(`\n[${i + 1}/${textPdfs.length}] Dang doc: ${item.rel} (${item.pages} trang)`);
  const data = new Uint8Array(fs.readFileSync(item.path));
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  let fullText = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    fullText += tc.items.map(it => it.str).join(' ') + '\n';
  }

  // Cat thanh cac khuc ~4500 ky tu
  const chunks = [];
  for (let pos = 0; pos < fullText.length; pos += 4500) {
    chunks.push(fullText.slice(pos, pos + 4500));
  }

  const allQuestions = [];
  for (let c = 0; c < chunks.length; c++) {
    const qs = await callGemma(chunks[c], item.rel);
    if (Array.isArray(qs)) {
      for (const q of qs) {
        if (q && q.content) {
          q.source_pdf = item.rel;
          q.folder = item.folder;
          allQuestions.push(q);
        }
      }
    }
    console.log(`  -> Khuc ${c + 1}/${chunks.length}: tong ${allQuestions.length} cau`);
    await new Promise(r => setTimeout(r, 2200));
  }

  if (allQuestions.length > 0) if (allQuestions.length > 0) fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2)); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint"); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint");
  console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
}
console.log('\nHOAN TAT TOAN BO 64 FILE TEXT PDF!');
