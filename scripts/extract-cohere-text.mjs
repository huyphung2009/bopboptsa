import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let apiKey = process.env.COHERE_API_KEY || '';
if (!apiKey && fs.existsSync('.env')) {
  const m = fs.readFileSync('.env', 'utf8').match(/COHERE_API_KEY\s*=\s*["']?([^\s"'\r\n]+)/);
  if (m) apiKey = m[1];
}
if (!apiKey) { console.error('Khong tim thay COHERE_API_KEY trong .env!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_text';
fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
const textPdfs = manifest.filter(x => x.kind === 'text').reverse();
const models = ['command-a-03-2025', 'command-r-plus-08-2024', 'command-r-08-2024'];
let modelIdx = 0;

const safeName = rel => rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';

async function callCohere(chunkText, sourceName) {
  const prompt = `Trích xuất TẤT CẢ câu hỏi TSA trong đoạn sau thành JSON array thuần túy (chỉ trả về JSON array). Mỗi phần tử gồm: "question_type" ("Trac_nghiem_1_dap_an"|"Dung_Sai_4_y"|"Dien_dap_an_ngan"|"Keo_tha"|"Chon_nhieu_dap_an"), "content" (LaTeX $...$, escape \\\\), "options" (object A/B/C/D hoặc rỗng), "answer", "solution", "difficulty" ("M1"|"M2"|"M3"), "topic".\nNguồn: ${sourceName}\nVăn bản:\n${chunkText}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch('https://api.cohere.com/v2/chat', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.1 })
      });
      if ([429, 503, 404].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      let raw = data?.message?.content?.[0]?.text || '[]';
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      return JSON.parse(raw);
    } catch { modelIdx++; await new Promise(r => setTimeout(r, 3500)); }
  }
  return [];
}

console.log(`Bat dau boc NGUOC ${textPdfs.length} file textPdf bang Cohere...`);
for (let i = 0; i < textPdfs.length; i++) {
  const item = textPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) { console.log(`[Bo qua] ${item.rel}`); continue; }
  console.log(`\n[${i + 1}/${textPdfs.length}] Dang doc: ${item.rel} (${item.pages} trang)`);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(item.path)), verbosity: 0 }).promise;
  let fullText = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    fullText += tc.items.map(it => it.str).join(' ') + '\n';
  }
  const chunks = [];
  for (let pos = 0; pos < fullText.length; pos += 4500) chunks.push(fullText.slice(pos, pos + 4500));
  const allQuestions = [];
  for (let c = 0; c < chunks.length; c++) {
    const qs = await callCohere(chunks[c], item.rel);
    if (Array.isArray(qs)) qs.forEach(q => { if (q?.content) { q.source_pdf = item.rel; q.folder = item.folder; allQuestions.push(q); } });
    console.log(`  -> Khuc ${c + 1}/${chunks.length}: tong ${allQuestions.length} cau`);
    await new Promise(r => setTimeout(r, 3500));
  }
  if (allQuestions.length > 0) if (allQuestions.length > 0) fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2)); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint"); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint");
  console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
}
