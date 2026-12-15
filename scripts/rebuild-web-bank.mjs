import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK, 'khoa_hoc.json'), 'utf8'));

function mapToWebItem(q) {
  const isTF = q.question_type === 'Dung_Sai_4_y';
  const isDrag = q.question_type === 'Keo_tha';

  let options;
  let statements;
  let wordBank;
  let blanks;

  if (Array.isArray(q.options)) {
    if (isTF) {
      statements = q.options;
    } else {
      options = q.options;
    }
  } else if (q.options && typeof q.options === 'object') {
    if (Array.isArray(q.options.wordBank)) wordBank = q.options.wordBank;
    if (Array.isArray(q.options.blanks)) blanks = q.options.blanks;
  }

  return {
    id: q.id,
    section: q.section,
    topic: q.topic,
    difficulty: q.difficulty,
    question_type: q.question_type,
    group_id: q.passage_id || undefined,
    group_content: q.passage_text || undefined,
    group_images: q.figures?.length ? q.figures : undefined,
    prompt: q.content,
    images: q.figures?.length ? q.figures : undefined,
    options,
    statements,
    wordBank,
    blanks,
    correctAnswer: q.answer === 'CHUA_CO_DAP_AN' ? 'CHƯA CÓ ĐÁP ÁN GỐC' : q.answer,
    roundingNote: q.format_note || undefined,
    explanation: q.solution || undefined,
    sourceExam: q.source_pdf,
    ...(isDrag && !wordBank && Array.isArray(q.wordBank) ? { wordBank: q.wordBank } : {}),
  };
}

const webBank = [...toan, ...docHieu, ...khoaHoc].map(mapToWebItem);
fs.writeFileSync(path.join(ROOT, 'public', 'tsa-math-bank.json'), JSON.stringify(webBank, null, 2), 'utf8');

const withOpts = webBank.filter((x) => x.options?.length).length;
const withStmts = webBank.filter((x) => x.statements?.length).length;
const withWB = webBank.filter((x) => x.wordBank?.length).length;
console.log(`Rebuilt public/tsa-math-bank.json (${webBank.length} items) -> options:${withOpts} | statements:${withStmts} | wordBank:${withWB}`);
