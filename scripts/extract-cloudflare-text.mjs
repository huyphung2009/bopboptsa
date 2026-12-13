import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let accountId = process.env.CLOUDFLARE_ACCOUNT_ID || 'b3338b129782eadad2b67c1f8f5df171';
let apiToken = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
if (fs.existsSync('.env')) {
  const env = fs.readFileSync('.env', 'utf8');
  if (!apiToken) {
    const m = env.match(/(?:CLOUDFLARE_API_TOKEN|CF_API_TOKEN)\s*=\s*["']?([^\s"'\r\n]+)/);
    if (m) apiToken = m[1];
  }
}
if (!apiToken) { console.error('Khong tim thay CLOUDFLARE_API_TOKEN trong .env!'); process.exit(1); }

const OUT_DIR = 'bank/extracted_text';
fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = JSON.parse(fs.readFileSync('pdf_inbox/manifest.json', 'utf8'));
const sorted = manifest.filter(x => x.kind === 'text');
const mid = Math.floor(sorted.length / 2);
const textPdfs = [...sorted.slice(mid), ...sorted.slice(0, mid)];

const models = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast'];
let modelIdx = 0;
const safeName = rel => rel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 120) + '.json';

async function callCloudflare(chunkText, sourceName) {
  const prompt = `Trích xuất TẤT CẢ câu hỏi TSA trong đoạn sau thành JSON array thuần túy (chỉ trả về JSON array). Mỗi phần tử gồm: "question_type" ("Trac_nghiem_1_dap_an"|"Dung_Sai_4_y"|"Dien_dap_an_ngan"|"Keo_tha"|"Chon_nhieu_dap_an"), "content" (LaTeX $...$, escape \\\\), "options" (object A/B/C/D hoặc rỗng), "answer", "solution", "difficulty" ("M1"|"M2"|"M3"), "topic".\nNguồn: ${sourceName}\nVăn bản:\n${chunkText}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const model = models[modelIdx % models.length];
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], max_tokens: 4096, temperature: 0.1 })
      });
      if ([429, 503].includes(res.status)) { modelIdx++; await new Promise(r => setTimeout(r, 4000)); continue; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      let raw = data?.result?.response || '[]';
      if (typeof raw !== 'string') raw = JSON.stringify(raw);
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      return JSON.parse(raw);
    } catch { modelIdx++; await new Promise(r => setTimeout(r, 3000)); }
  }
  return [];
}

console.log(`Bat dau boc tu GIUA (${mid}/${textPdfs.length}) bang Cloudflare Workers AI...`);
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
    const qs = await callCloudflare(chunks[c], item.rel);
    if (Array.isArray(qs)) qs.forEach(q => { if (q?.content) { q.source_pdf = item.rel; q.folder = item.folder; allQuestions.push(q); } });
    console.log(`  -> Khuc ${c + 1}/${chunks.length}: tong ${allQuestions.length} cau`);
    await new Promise(r => setTimeout(r, 2000));
  }
  fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));
  console.log(`  [DA LUU] ${outFile} (${allQuestions.length} cau)`);
}
