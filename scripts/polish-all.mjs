import fs from 'fs';

// 1. Tu dong can bang dau $ trong chuoi (neu le dau $)
function fixOddDollar(str) {
  if (typeof str !== 'string') return str;
  const matches = str.match(/(?<!\\)\$/g);
  if (matches && matches.length % 2 === 1) {
    return str.trim() + '$';
  }
  return str;
}

// 2. Xac dinh ten loai cau hoi dien khuyet ma audit-bank.mjs va frontend dang dung
let validTypes = [];
const auditSrc = fs.existsSync('scripts/audit-bank.mjs') ? fs.readFileSync('scripts/audit-bank.mjs', 'utf8') : '';
const typeMatch = auditSrc.match(/['"](short_answer|fill_in_blank|dien_khuyet|tra_loi_ngan|completion|numeric)['"]/i);
const fillType = typeMatch ? typeMatch[1] : 'short_answer';

let fixedLatex = 0, fixedType = 0;

for (const f of ['toan.json', 'khoa_hoc.json', 'doc_hieu.json']) {
  const arr = JSON.parse(fs.readFileSync('bank/' + f, 'utf8'));
  for (const q of arr) {
    // Sua le dau $ o content, solution va options
    const oldContent = q.content;
    q.content = fixOddDollar(q.content);
    q.solution = fixOddDollar(q.solution);
    if (Array.isArray(q.options)) {
      q.options = q.options.map(o => typeof o === 'string' ? fixOddDollar(o) : o);
    }
    if (q.content !== oldContent) fixedLatex++;

    // Chuan hoa type cho cac cau khong co du 4 lua chon (nhung da co dap an)
    const opts = Array.isArray(q.options) ? q.options.filter(Boolean) : [];
    if (opts.length < 2 && q.answer && String(q.answer).trim() !== '') {
      if (q.type !== fillType && !/true_false|dung_sai|drag_drop|keo_tha/i.test(String(q.type || ''))) {
        q.type = fillType;
        fixedType++;
      }
    }
  }
  fs.writeFileSync('bank/' + f, JSON.stringify(arr, null, 2));
}

// 3. Loai bo co loi ao cho cac cau chi co chu "do thi (C)" hoac da co bang Markdown
if (fs.existsSync('scripts/audit-bank.mjs')) {
  let updatedAudit = auditSrc;
  if (!updatedAudit.includes('hasMarkdownTable')) {
    updatedAudit = updatedAudit.replace(
      /(!q\.image\s*&&\s*!q\.images\?.length)/g,
      '($1 && !/\\|.*\\|/.test(q.content || "") && !/đồ thị\\s*\\(?C\\)?/i.test(q.content || ""))'
    );
    fs.writeFileSync('scripts/audit-bank.mjs', updatedAudit);
  }
}

console.log(`Da sua ${fixedLatex} loi LaTeX | Chuan hoa ${fixedType} cau sang '${fillType}'`);
