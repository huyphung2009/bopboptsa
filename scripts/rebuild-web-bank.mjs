import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK, 'khoa_hoc.json'), 'utf8'));

function mapToWebItem(q, sharedPassageImgs = new Set()) {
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
    if (!wordBank && !blanks) {
      const entries = Object.entries(q.options).map(([k, v]) => ({ id: k, text: String(v) }));
      if (entries.length) { if (isTF) statements = entries; else options = entries; }
    }
  }

    if ((!statements || !statements.length) && Array.isArray(q.statements) && q.statements.length) statements = q.statements;
  if ((!wordBank || !wordBank.length) && Array.isArray(q.wordBank) && q.wordBank.length) wordBank = q.wordBank;
  if ((!blanks || !blanks.length) && Array.isArray(q.blanks) && q.blanks.length) blanks = q.blanks;

  const groupImgs = sharedPassageImgs.size > 0 ? [...sharedPassageImgs] : undefined;
  const distinctQImgs = (q.figures || []).filter((img) => !sharedPassageImgs.has(img));

  return {
    id: q.id,
    section: q.section,
    topic: q.topic,
    difficulty: q.difficulty,
    question_type: q.question_type,
    group_id: q.passage_id || undefined,
    group_content: q.passage_text || undefined,
    group_images: groupImgs,
    prompt: q.content,
    images: distinctQImgs.length ? distinctQImgs : undefined,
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

// Compute shared passage images per passage_id so question.images never duplicates passage.images
const passageSharedImgs = new Map();
for (const q of [...docHieu, ...khoaHoc]) {
  if (!q.passage_id) continue;
  if (!passageSharedImgs.has(q.passage_id)) passageSharedImgs.set(q.passage_id, new Map());
  const cntMap = passageSharedImgs.get(q.passage_id);
  for (const img of q.figures || []) {
    cntMap.set(img, (cntMap.get(img) || 0) + 1);
  }
}

const getSharedSet = (pid) => {
  if (!pid || !passageSharedImgs.has(pid)) return new Set();
  const cntMap = passageSharedImgs.get(pid);
  const shared = new Set();
  for (const [img, cnt] of cntMap.entries()) {
    if (cnt >= 2) shared.add(img);
  }
  return shared;
};

const webBank = [...toan, ...docHieu, ...khoaHoc].map((q) =>
  mapToWebItem(q, getSharedSet(q.passage_id))
);
fs.writeFileSync(path.join(ROOT, 'public', 'tsa-math-bank.json'), JSON.stringify(webBank, null, 2), 'utf8');

const withOpts = webBank.filter((x) => x.options?.length).length;
const withStmts = webBank.filter((x) => x.statements?.length).length;
const withWB = webBank.filter((x) => x.wordBank?.length).length;
console.log(`Rebuilt public/tsa-math-bank.json (${webBank.length} items) -> options:${withOpts} | statements:${withStmts} | wordBank:${withWB}`);
