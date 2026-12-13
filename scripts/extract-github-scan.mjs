import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
if (!token && fs.existsSync('.env')) {
  const m = fs.readFileSync('.env', 'utf8').match(/(?:GITHUB_TOKEN|GH_TOKEN)\s*=\s*["']?([^\s"'\r\n]+)/);
  if (m) token = m[1];
}
if (!token) { console.error('Khong tim thay GITHUB_TOKEN trong .env!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_scan';
fs.mkdirSync(OUT_DIR, { recursive: true });

const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
const sorted = manifest
  .filter(x => x.kind === 'scan')
  .sort((a, b) => (b.folder.includes('TSA 3') ? 1 : 0) - (a.folder.includes('TSA 3') ? 1 : 0));

// Chay tu GIUA danh sach di ra de khong dung hang Gemini (dau) va OpenRouter (cuoi)
const mid = Math.floor(sorted.length / 2);
const scanPdfs = [...sorted.slice(mid), ...sorted.slice(0, mid)];

const models = ['openai/gpt-4o-mini', 'openai/gpt-4o'];
let modelIdx = 0;

function safeName(rel) {
  return rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';
}

async function renderPageToBase64(doc, pageNum) {
  const page = await doc.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.1 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toBuffer('image/jpeg', 80).toString('base64');
}

async function callGitHubVision(imagesBase64, sourceName, pageRange) {
  const prompt = `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy (TSA - ĐHBK Hà Nội).
Đọc ảnh đề thi sau (${sourceName}, trang ${pageRange}) và trích xuất TẤT CẢ câu hỏi thành JSON array thuần túy (chỉ trả về JSON array).
Mỗi phần tử gồm: "question_type" ("Trac_nghiem_1_dap_an"|"Dung_Sai_4_y"|"Dien_dap_an_ngan"|"Keo_tha"|"Chon_nhieu_dap_an"), "content" (LaTeX $...$, escape \\\\), "options" (object A/B/C/D hoặc rỗng), "answer", "solution", "difficulty" ("M1"|"M2"|"M3"), "topic".`;

  const content = [
    { type: 'text', text: prompt },
    ...imagesBase64.map(b64 => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64}` } }))
  ];

  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch('https://models.github.ai/inference/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content }],
          temperature: 0.1
        })
      });
      if (res.status === 429 || res.status === 503 || res.status === 404) {
        console.log(`  [${model}] HTTP ${res.status} -> doi model...`);
        modelIdx++;
        await new Promise(r => setTimeout(r, 4000));
        continue;
      }
      if (!res.ok) { const t = await res.text(); throw new Error('HTTP ' + res.status + ': ' + t.slice(0, 160)); }
      const data = await res.json();
      let raw = data?.choices?.[0]?.message?.content || '[]';
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      try { return JSON.parse(raw); } catch { return JSON.parse(raw.replace(/\\(?![\\"\/bfnrtu])/g, '\\\\')); }
    } catch (err) { console.log("  [GH ERR]", err.message.slice(0, 140));
      modelIdx++;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  return [];
}

console.log(`Bat dau boc tu GIUA (${mid}/${scanPdfs.length}) bang GitHub Models...`);

for (let i = 0; i < scanPdfs.length; i++) {
  const item = scanPdfs[i];
  const outFile = path.join(OUT_DIR, safeName(item.rel));
  if (fs.existsSync(outFile)) {
    console.log(`[Bo qua - da xong] ${item.rel}`);
    continue;
  }

  console.log(`\n[${i + 1}/${scanPdfs.length}] Dang scan: ${item.rel} (${item.pages} trang)`);
  const data = new Uint8Array(fs.readFileSync(item.path));
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const allQuestions = [];

  for (let p = 1; p <= doc.numPages; p += 1) {
    const endP = p;
    const imgs = [];
    for (let k = p; k <= endP; k++) imgs.push(await renderPageToBase64(doc, k));
    const qs = await callGitHubVision(imgs, item.rel, `${p}-${endP}`);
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
    await new Promise(r => setTimeout(r, 4500));
  }

  if (allQuestions.length > 0) if (allQuestions.length > 0) fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2)); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint"); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint");
  console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
}
console.log('\nHOAN TAT WORKER GITHUB MODELS!');
