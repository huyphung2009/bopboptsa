import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const ROOT = process.cwd();
const INDEX_PATH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch/gdrive_index.json';
const OUT_ROOT = path.join(ROOT, 'pdf_inbox', 'gdrive');
fs.mkdirSync(OUT_ROOT, { recursive: true });

const items = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
const sanitize = (s) => s.replace(/[<>:"/\\|?*]/g, '_').trim();

async function downloadFile(id, destPath) {
  const url = `https://drive.google.com/uc?export=download&id=${id}`;
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/html')) {
    const html = await res.text();
    const confirmMatch = html.match(/confirm=([0-9A-Za-z_-]+)/);
    const uuidMatch = html.match(/name="uuid" value="([^"]+)"/);
    if (confirmMatch || uuidMatch) {
      const dlUrl = `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=${confirmMatch ? confirmMatch[1] : 't'}${uuidMatch ? `&uuid=${uuidMatch[1]}` : ''}`;
      const res2 = await fetch(dlUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(35000),
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res2.ok) throw new Error(`HTTP2 ${res2.status}`);
      const buf2 = Buffer.from(await res2.arrayBuffer());
      fs.writeFileSync(destPath, buf2);
      return buf2;
    }
    throw new Error('HTML_CONFIRM_FAILED');
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return buf;
}

const hashMap = new Map();
const duplicates = [];
const failed = [];
let downloaded = 0;
let skippedExisting = 0;

// Concurrency pool of 6
let cursor = 0;
async function worker() {
  while (cursor < items.length) {
    const idx = cursor++;
    const item = items[idx];
    const relFolder = (item.folder || '')
      .split('/')
      .filter(Boolean)
      .map(sanitize)
      .join(path.sep);
    const dir = path.join(OUT_ROOT, relFolder);
    fs.mkdirSync(dir, { recursive: true });
    let fname = sanitize(item.name);
    if (!/\.[a-z0-9]{2,5}$/i.test(fname)) fname += '.pdf';
    const dest = path.join(dir, fname);

    try {
      let buf;
      if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
        buf = fs.readFileSync(dest);
        skippedExisting++;
      } else {
        buf = await downloadFile(item.id, dest);
        downloaded++;
      }
      const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
      const relPath = path.relative(OUT_ROOT, dest);
      if (hashMap.has(hash)) {
        duplicates.push({ file: relPath, duplicate_of: hashMap.get(hash), hash });
      } else {
        hashMap.set(hash, relPath);
      }
    } catch (err) {
      failed.push({ id: item.id, name: item.name, folder: item.folder, error: err.message });
    }
    if ((idx + 1) % 50 === 0 || idx === items.length - 1) {
      console.log(`Progress: ${idx + 1}/${items.length} | dl:${downloaded} | exist:${skippedExisting} | dups:${duplicates.length} | fail:${failed.length}`);
    }
  }
}

await Promise.all(Array.from({ length: 6 }, () => worker()));

fs.writeFileSync(
  path.join(ROOT, 'bank', 'gdrive_download_report.json'),
  JSON.stringify({ total: items.length, downloaded, skippedExisting, duplicates, failed }, null, 2),
  'utf8'
);
console.log('DONE Drive download. Unique hashes:', hashMap.size, 'Duplicates:', duplicates.length, 'Failed:', failed.length);
