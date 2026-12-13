import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';

let apiKey = process.env.SAMBANOVA_API_KEY || '';
if (!apiKey && fs.existsSync('.env')) {
  const m = fs.readFileSync('.env', 'utf8').match(/SAMBANOVA_API_KEY\s*=\s*["']?([^\s"'\r\n]+)/);
  if (m) apiKey = m[1];
}
if (!apiKey) { console.error('Khong tim thay SAMBANOVA_API_KEY!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_scan';
fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
const sorted = manifest.filter(x => x.kind === 'scan');
const q1 = Math.floor(sorted.length / 4);
const scanPdfs = [...sorted.slice(q1), ...sorted.slice(0, q1)];
const models = ['Llama-4-Maverick-17B-128E-Instruct', 'Llama-3.2-90B-Vision-Instruct', 'Llama-3.2-11B-Vision-Instruct'];
let modelIdx = 0;

const safeName = rel => rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';

async function renderPage(doc, p) {
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1.2 });
  const canvas = createCanvas(vp.width, vp.height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  return canvas.toBuffer('image/jpeg', 80).toString('base64');
}

async function callSamba(imgB64, sourceName, pageNum) {
  const prompt = `Trích xuất TẤT CẢ câu hỏi TSA trong ảnh trang đề thi này thành JSON array thuần túy (chỉ trả về JSON array, nếu không có câu hỏi trả về []). Mỗi phần tử gồm: "question_type" ("Trac_nghiem_1_dap_an"|"Dung_Sai_4_y"|"Dien_dap_an_ngan"|"Keo_tha"|"Chon_nhieu_dap_an"), "content" (LaTeX $...$, escape \\\\), "options" (object A/B/C/D hoặc rỗng), "answer", "solution", "difficulty" ("M1"|"M2"|"M3"), "topic". Nguồn: ${sourceName} (Trang ${pageNum})`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch('https://api.sambanova.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imgB64}` } }
            ]
          }],
          temperature: 0.1
        })
      });
      if ([429, 503, 404].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
      if (!res.ok) { const t = await res.text(); throw new Error(`HTTP ${res.status}: ${t.slice(0, 120)}`); }
      const data = await res.json();
      let raw = data?.choices?.[0]?.message?.content || '[]';
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      try { return JSON.parse(raw); } catch { return JSON.parse(raw.replace(/\\(?![\\"\/bfnrtu])/g, '\\\\')); }
    } catch (err) {
      console.log(`  [Samba ERR - ${model}]`, err.message.slice(0, 120));
      modelIdx++;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  return [];
}

console.log(`Bat dau boc tu 1/4 (${q1}/${scanPdfs.length}) bang SambaNova Vision...`);
for (let i = 0; i < scanPdfs.length; i++) {
  const item = scanPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) { console.log(`[Bo qua] ${item.rel}`); continue; }
  console.log(`\n[${i + 1}/${scanPdfs.length}] Dang scan: ${item.rel} (${item.pages} trang)`);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(item.path)), verbosity: 0 }).promise;
  const allQuestions = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const b64 = await renderPage(doc, p);
    const qs = await callSamba(b64, item.rel, p);
    if (Array.isArray(qs)) qs.forEach(q => { if (q?.content) { q.source_pdf = item.rel; q.folder = item.folder; allQuestions.push(q); } });
    console.log(`  -> Trang ${p}/${doc.numPages}: tong ${allQuestions.length} cau`);
    await new Promise(r => setTimeout(r, 3000));
  }
  if (allQuestions.length > 0) {
    fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));
    console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
  } else {
    console.log('  [BO QUA - 0 CAU] Khong luu checkpoint');
  }
}
