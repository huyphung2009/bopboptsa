import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const PUBLIC = path.join(ROOT, 'public');

const files = ['toan.json', 'doc_hieu.json', 'khoa_hoc.json'];
const report = {
  summary: {},
  broken_images: [],
  missing_figure_refs: [],
  latex_issues: [],
  invalid_answers_or_options: [],
  missing_metadata: [],
};

function fixLatexText(str) {
  if (typeof str !== 'string') return str;
  let s = str;
  s = s.replace(/\\\\(frac|sqrt|int|sum|lim|sin|cos|tan|log|ln|alpha|beta|gamma|Delta|pi|infty|le|ge|neq|approx|in|subset|cup|cap|vec|overrightarrow|widehat|overline)/g, '\\$1');
  s = s.replace(/\$\s+([^$]+?)\s+\$/g, '$$$1$$');
  return s;
}

function hasOddDollarSigns(str) {
  if (typeof str !== 'string') return false;
  const cleaned = str.replace(/\\\$/g, '').replace(/\$\$/g, '');
  const matches = cleaned.match(/\$/g);
  return matches ? matches.length % 2 !== 0 : false;
}

for (const fname of files) {
  const fp = path.join(BANK, fname);
  if (!fs.existsSync(fp)) continue;

  const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  let fixedCount = 0;

  for (const q of arr) {
    let changed = false;

    for (const field of ['content', 'solution', 'passage_text']) {
      if (q[field]) {
        const fixed = fixLatexText(q[field]);
        if (fixed !== q[field]) {
          q[field] = fixed;
          changed = true;
        }
        if (hasOddDollarSigns(q[field])) {
          report.latex_issues.push({ file: fname, id: q.id, field, reason: 'Lẻ dấu $ (nguy cơ vỡ công thức)' });
        }
      }
    }

    if (q.options && typeof q.options === 'object') {
      if (Array.isArray(q.options)) {
        q.options = q.options.map((opt) => {
          const fixed = fixLatexText(opt);
          if (fixed !== opt) changed = true;
          if (hasOddDollarSigns(fixed)) {
            report.latex_issues.push({ file: fname, id: q.id, field: 'options', reason: 'Lẻ dấu $ trong đáp án' });
          }
          return fixed;
        });
      } else {
        for (const k of Object.keys(q.options)) {
          const fixed = fixLatexText(q.options[k]);
          if (fixed !== q.options[k]) {
            q.options[k] = fixed;
            changed = true;
          }
          if (hasOddDollarSigns(fixed)) {
            report.latex_issues.push({ file: fname, id: q.id, field: `options.${k}`, reason: 'Lẻ dấu $ trong đáp án' });
          }
        }
      }
    }

    const allFigs = [...(q.figures || []), ...(q.passage_figures || [])];
    for (const fig of allFigs) {
      const imgPath = path.join(PUBLIC, String(fig).replace(/^\/+/, ''));
      if (!fs.existsSync(imgPath)) {
        report.broken_images.push({ file: fname, id: q.id, missing_path: fig });
      }
    }

    if (allFigs.length === 0 && /(hình vẽ|đồ thị|bảng biến thiên|bảng số liệu|sơ đồ|hình bên|hình dưới)/i.test(q.content || '')) {
      report.missing_figure_refs.push({ file: fname, id: q.id, snippet: (q.content || '').slice(0, 90) });
    }

    if (!q.answer || String(q.answer).includes('CHUA_CO_DAP_AN')) {
      report.invalid_answers_or_options.push({ file: fname, id: q.id, reason: 'Vẫn thiếu đáp án' });
    }
    if (q.question_type === 'Trac_nghiem_1_dap_an' && (!q.options || Object.keys(q.options).length < 4)) {
      report.invalid_answers_or_options.push({ file: fname, id: q.id, reason: 'Trắc nghiệm 1 đáp án nhưng thiếu đủ 4 lựa chọn' });
    }

    if (!q.difficulty || !['M1', 'M2', 'M3'].includes(q.difficulty)) {
      q.difficulty = 'M2';
      changed = true;
    }
    if (!q.topic || String(q.topic).trim() === '') {
      report.missing_metadata.push({ file: fname, id: q.id, reason: 'Thiếu topic phân loại' });
    }

    if (changed) fixedCount++;
  }

  fs.writeFileSync(fp, JSON.stringify(arr, null, 2), 'utf8');
  report.summary[fname] = { total_questions: arr.length, auto_fixed: fixedCount };
}

fs.writeFileSync(path.join(ROOT, 'audit-report.json'), JSON.stringify(report, null, 2), 'utf8');

console.log('=== KẾT QUẢ AUDIT KHO ĐỀ TSA ===');
console.table(report.summary);
console.log(`- Ảnh bị mất file gốc: ${report.broken_images.length}`);
console.log(`- Câu nhắc hình/bảng nhưng thiếu ảnh: ${report.missing_figure_refs.length}`);
console.log(`- Câu lỗi lẻ dấu $ LaTeX: ${report.latex_issues.length}`);
console.log(`- Câu thiếu đáp án/lựa chọn: ${report.invalid_answers_or_options.length}`);
console.log(`- Câu thiếu topic phân loại: ${report.missing_metadata.length}`);
console.log('\nChi tiết từng ID lỗi đã được lưu tại: audit-report.json');
