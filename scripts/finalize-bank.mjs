import fs from 'fs';
import path from 'path';

const dirs = [
  ['TXT', 'bank/extracted_text'],
  ['SCN', 'bank/extracted_scan']
];

const merged = [];
const seen = new Set();
let fileCount = 0, rawCount = 0, dupCount = 0, hasAns = 0, hasSol = 0;

for (const [prefix, dir] of dirs) {
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();

  for (const f of files) {
    const fullPath = path.join(dir, f);
    let arr;
    try { arr = JSON.parse(fs.readFileSync(fullPath, 'utf8')); } catch { continue; }
    if (!Array.isArray(arr) || arr.length === 0) continue;

    fileCount++;
    let changed = false;
    const base = f.replace(/\.json$/, '').slice(0, 45);

    arr.forEach((q, idx) => {
      if (!q || !q.content) return;
      rawCount++;
      if (!q.id) {
        q.id = `${prefix}_${base}_Q${String(idx + 1).padStart(3, '0')}`;
        changed = true;
      }

      const key = String(q.content).replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 180);
      if (seen.has(key)) { dupCount++; return; }
      seen.add(key);

      if (q.answer && String(q.answer).trim()) hasAns++;
      if (q.solution && String(q.solution).trim()) hasSol++;
      merged.push(q);
    });

    if (changed) fs.writeFileSync(fullPath, JSON.stringify(arr, null, 2));
  }
}

const missing = merged.filter(q => !q.answer || !String(q.answer).trim() || !q.solution || !String(q.solution).trim());

fs.writeFileSync('bank/merged_tsa_bank.json', JSON.stringify(merged, null, 2));
fs.writeFileSync('bank/missing_answers.json', JSON.stringify(missing, null, 2));

console.log('=== TONG KET FINALIZE ===');
console.log(`File da xu ly   : ${fileCount}`);
console.log(`Tong cau goc    : ${rawCount}`);
console.log(`Trung da loc    : ${dupCount}`);
console.log(`Tong cau sach   : ${merged.length} -> bank/merged_tsa_bank.json`);
console.log(`Co dap an       : ${hasAns}`);
console.log(`Co loi giai     : ${hasSol}`);
console.log(`Thieu DA/LG     : ${missing.length} -> bank/missing_answers.json`);
