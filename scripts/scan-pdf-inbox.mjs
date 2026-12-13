import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = 'pdf_inbox/gdrive';
const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.toLowerCase().endsWith('.pdf')) files.push(full);
  }
}
walk(ROOT);

const manifest = [];
const byFolder = {};

console.log(`Dang quet ${files.length} file PDF trong ${ROOT}...`);

for (let i = 0; i < files.length; i++) {
  const f = files[i];
  const rel = path.relative(ROOT, f);
  const topFolder = rel.split(path.sep)[0];
  if (!byFolder[topFolder]) byFolder[topFolder] = { total: 0, textPdf: 0, scanPdf: 0, error: 0 };
  byFolder[topFolder].total++;

  try {
    const data = new Uint8Array(fs.readFileSync(f));
    const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
    const numPages = doc.numPages;
    let sampleChars = 0;
    for (let p = 1; p <= Math.min(2, numPages); p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      sampleChars += tc.items.map(it => it.str).join('').trim().length;
    }
    const kind = sampleChars > 100 ? 'text' : 'scan';
    if (kind === 'text') byFolder[topFolder].textPdf++;
    else byFolder[topFolder].scanPdf++;

    manifest.push({ path: f, rel, folder: topFolder, pages: numPages, kind, sampleChars });
  } catch (err) {
    byFolder[topFolder].error++;
    manifest.push({ path: f, rel, folder: topFolder, pages: 0, kind: 'error', err: err.message });
  }
  if ((i + 1) % 25 === 0) console.log(`  ...da quet ${i + 1}/${files.length}`);
}

fs.writeFileSync('pdf_inbox/manifest.json', JSON.stringify(manifest, null, 2));
console.log('\n=== TONG KET KHO PDF ===');
console.table(byFolder);
console.log('Da luu danh muc tai: pdf_inbox/manifest.json');
