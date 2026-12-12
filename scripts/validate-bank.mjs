import fs from 'fs';
import path from 'path';

const bank = JSON.parse(fs.readFileSync('public/tsa-math-bank.json', 'utf8'));
const ids = new Set();
let badId = 0;
let missingImg = 0;
let dupPassImg = 0;

for (const q of bank) {
  const id = Number(q.id);
  if (!Number.isInteger(id) || id < 100000 || id > 999999 || ids.has(id)) badId++;
  ids.add(id);
  const pFigs = new Set(q.passage_figures || []);
  for (const url of [...(q.figures || []), ...(q.passage_figures || [])]) {
    if (!url || typeof url !== 'string') continue;
    const fp = path.join('public', url.replace(/^\//, ''));
    if (!fs.existsSync(fp)) missingImg++;
  }
  for (const url of q.figures || []) {
    if (pFigs.has(url)) dupPassImg++;
  }
}

console.log('VALIDATED:', {
  total: bank.length,
  uniqueIds: ids.size,
  badId,
  missingImg,
  dupPassImg,
});
