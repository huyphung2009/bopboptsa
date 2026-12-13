import fs from 'fs';

// 1. Lay danh sach cac question_type hop le dang co san trong kho de khop 100% voi giao dien web
const toan = JSON.parse(fs.readFileSync('bank/toan.json', 'utf8'));
const allTypes = [...new Set(toan.map(q => q.question_type).filter(Boolean))];
const tfType = allTypes.find(t => /dung_sai|true_false/i.test(t)) || 'Dung_sai';
const fillType = allTypes.find(t => /dien|tra_loi|tu_luan|short|fill/i.test(t)) || 'Dien_dap_an';
console.log('Cac question_type trong kho:', allTypes);
console.log(`-> Dung '${tfType}' cho Dung/Sai va '${fillType}' cho Dien dap an`);

let fixed = 0;
for (const f of ['toan.json', 'khoa_hoc.json', 'doc_hieu.json']) {
  const arr = JSON.parse(fs.readFileSync('bank/' + f, 'utf8'));
  for (const q of arr) {
    const optCount = q.options ? Object.keys(q.options).length : 0;
    if (q.question_type === 'Trac_nghiem_1_dap_an' && optCount < 4) {
      const ans = String(q.answer || '').trim();
      if (optCount === 2 || /^(đúng|sai|true|false)$/i.test(ans)) {
        q.question_type = tfType;
      } else {
        q.question_type = fillType;
      }
      fixed++;
    }
  }
  fs.writeFileSync('bank/' + f, JSON.stringify(arr, null, 2));
}

// 2. Xuat lai file tong public/tsa-math-bank.json
const all = [
  ...JSON.parse(fs.readFileSync('bank/toan.json', 'utf8')),
  ...JSON.parse(fs.readFileSync('bank/doc_hieu.json', 'utf8')),
  ...JSON.parse(fs.readFileSync('bank/khoa_hoc.json', 'utf8'))
];
fs.writeFileSync('public/tsa-math-bank.json', JSON.stringify(all));
console.log(`HOAN TAT! Da sua chuan question_type cho ${fixed} cau.`);
