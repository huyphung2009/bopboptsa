import fs from 'fs';

let fixedType = 0, fixedLatex = 0;

for (const f of ['toan.json', 'khoa_hoc.json', 'doc_hieu.json']) {
  const arr = JSON.parse(fs.readFileSync('bank/' + f, 'utf8'));
  for (const q of arr) {
    // 1. Gan dung type cho cau Dung/Sai (2 lua chon hoac dap an Dung/Sai)
    const opts = Array.isArray(q.options) ? q.options.filter(Boolean) : [];
    const ans = String(q.answer || '').trim();
    if (!q.type || q.type === 'multiple_choice' || q.type === 'single_choice') {
      if (opts.length === 2 && /^(đúng|sai|true|false)$/i.test(ans)) {
        q.type = 'true_false';
        fixedType++;
      } else if (opts.length < 2 && ans !== '') {
        q.type = 'short_answer';
        fixedType++;
      }
    }

    // 2. Sua dut diem cau le dau $ (id 102256 va bat ky cau nao le $)
    if (typeof q.solution === 'string') {
      const stripped = q.solution.replace(/\$\$/g, '');
      const count = (stripped.match(/\$/g) || []).length;
      if (count % 2 === 1) {
        q.solution = q.solution.trim() + '$';
        fixedLatex++;
      }
    }
  }
  fs.writeFileSync('bank/' + f, JSON.stringify(arr, null, 2));
}

// 3. Xuat lai file tong public/tsa-math-bank.json tu 3 file bank da chuan hoa
const all = [
  ...JSON.parse(fs.readFileSync('bank/toan.json', 'utf8')),
  ...JSON.parse(fs.readFileSync('bank/doc_hieu.json', 'utf8')),
  ...JSON.parse(fs.readFileSync('bank/khoa_hoc.json', 'utf8'))
];
fs.writeFileSync('public/tsa-math-bank.json', JSON.stringify(all));

console.log(`HOAN TAT! Sua ${fixedType} cau thieu type | Sua ${fixedLatex} cau le LaTeX | Xuat ${all.length} cau ra public/tsa-math-bank.json`);
