import fs from 'fs';

const load = p => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);

const toan = load('bank/toan.json');
const docHieu = load('bank/doc_hieu.json');
const khoaHoc = load('bank/khoa_hoc.json');
const v2 = load('bank/merged_tsa_bank.json');

const seen = new Set([...toan, ...docHieu, ...khoaHoc].map(q => norm(q.content || q.question || q.prompt)));
let added = { toan: 0, doc_hieu: 0, khoa_hoc: 0 };

for (const q of v2) {
  const key = norm(q.content);
  if (!key || seen.has(key)) continue;
  seen.add(key);

  const meta = `${q.folder || ''} ${q.source_pdf || ''} ${q.topic || ''}`.toLowerCase();
  if (/đọc hiểu|doc hieu|ngữ văn|văn bản|biện pháp tu từ/.test(meta)) {
    q.section = 'DOC_HIEU';
    docHieu.push(q); added.doc_hieu++;
  } else if (/khoa học|khoa hoc|vật lí|vật lý|hóa học|sinh học|thí nghiệm|học sinh 1/.test(meta)) {
    q.section = 'KHOA_HOC';
    khoaHoc.push(q); added.khoa_hoc++;
  } else {
    q.section = 'TOAN';
    toan.push(q); added.toan++;
  }
}

for (const q of toan) if (!q.section) q.section = 'TOAN';
for (const q of docHieu) if (!q.section) q.section = 'DOC_HIEU';
for (const q of khoaHoc) if (!q.section) q.section = 'KHOA_HOC';

fs.writeFileSync('bank/toan.json', JSON.stringify(toan, null, 2));
fs.writeFileSync('bank/doc_hieu.json', JSON.stringify(docHieu, null, 2));
fs.writeFileSync('bank/khoa_hoc.json', JSON.stringify(khoaHoc, null, 2));

console.log('DA NAP THEM V2 & VA SECTION:', added);
console.log(`TONG KHO MOI -> Toan: ${toan.length} | Doc hieu: ${docHieu.length} | Khoa hoc: ${khoaHoc.length}`);
