import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK, 'khoa_hoc.json'), 'utf8'));

function mapToWebItem(q, sharedPassageImgs = new Set()) {
  const isTF = q.question_type === 'Dung_Sai_4_y';
  let options, statements, wordBank, blanks;

  if (Array.isArray(q.options)) {
    if (isTF) statements = q.options;
    else options = q.options;
  } else if (q.options && typeof q.options === 'object') {
    if (Array.isArray(q.options.wordBank)) wordBank = q.options.wordBank;
    if (Array.isArray(q.options.blanks)) blanks = q.options.blanks;
    if (!wordBank && !blanks) {
      const entries = Object.entries(q.options).map(([k, v]) => ({ id: k, text: String(v) }));
      if (entries.length) {
        if (isTF) statements = entries;
        else options = entries;
      }
    }
  }

  if ((!statements || !statements.length) && Array.isArray(q.statements) && q.statements.length) statements = q.statements;
  if ((!wordBank || !wordBank.length) && Array.isArray(q.wordBank) && q.wordBank.length) wordBank = q.wordBank;
  if ((!blanks || !blanks.length) && Array.isArray(q.blanks) && q.blanks.length) blanks = q.blanks;

  const promptText = String(q.content || '').trim();
  if ((!blanks || !blanks.length) && (/___|\[blank_/.test(promptText))) {
    const matches = promptText.match(/___|\[\[blank_\d+\]\]/g) || ['___'];
    blanks = matches.map((_, i) => ({ id: 'blank_' + (i + 1), label: 'Chỗ trống ' + (i + 1) }));
  }

  const groupImgs = sharedPassageImgs.size > 0 ? [...sharedPassageImgs] : undefined;
  const distinctQImgs = (q.images || q.figures || []).filter((img) => !sharedPassageImgs.has(img));

  return {
    id: Number(q.id),
    section: q.section,
    topic: q.topic,
    difficulty: q.difficulty,
    question_type: q.question_type,
    group_id: q.passage_id || undefined,
    group_content: q.passage_text || undefined,
    group_images: groupImgs,
    prompt: promptText,
    images: distinctQImgs.length ? distinctQImgs : undefined,
    options,
    statements,
    wordBank,
    blanks,
    correctAnswer: q.answer,
    explanation: q.solution,
    sourceExam: q.source_pdf,
  };
}

function isWebReady(item) {
  if (!item.id || !item.prompt || item.prompt.length < 10 || item.prompt.includes('undefined')) return false;
  const ans = String(item.correctAnswer || '').trim();
  const exp = String(item.explanation || '').trim();
  if (!ans || /CHUA_CO|CHƯA/i.test(ans) || ans.includes('[object Object]')) return false;
  if (!exp || /CHUA_CO/i.test(exp) || exp.includes('[object Object]')) return false;

  const qt = String(item.question_type || '');
  if (/Trac_nghiem|Chon_nhieu/i.test(qt) && (!item.options || item.options.length < 2)) return false;
  if (/Dung_Sai/i.test(qt)) {
    if (!item.statements || item.statements.length === 0) return false;
    const firstTxt = String(item.statements[0]?.text || '').trim();
    if (item.statements.length === 1 && (firstTxt.endsWith(':') || firstTxt.length < 15)) return false;
    const ansParts = ans.split(/[;,]/).filter(Boolean);
    if (ansParts.length >= 2 && item.statements.length === 1) return false;
  }
  if (item.section === 'DOC_HIEU' && (!item.group_content || item.group_content.trim().length < 30)) return false;

  return true;
}

const passageSharedImgs = new Map();
for (const q of [...docHieu, ...khoaHoc]) {
  if (!q.passage_id) continue;
  if (!passageSharedImgs.has(q.passage_id)) passageSharedImgs.set(q.passage_id, new Map());
  const cntMap = passageSharedImgs.get(q.passage_id);
  for (const img of q.images || q.figures || []) cntMap.set(img, (cntMap.get(img) || 0) + 1);
}
const getSharedSet = (pid) => {
  if (!pid || !passageSharedImgs.has(pid)) return new Set();
  const shared = new Set();
  for (const [img, cnt] of passageSharedImgs.get(pid).entries()) if (cnt >= 2) shared.add(img);
  return shared;
};

const allMapped = [...toan, ...docHieu, ...khoaHoc].map((q) => mapToWebItem(q, getSharedSet(q.passage_id)));
const webBank = allMapped.filter(isWebReady);

fs.writeFileSync(path.join(ROOT, 'public', 'tsa-math-bank.json'), JSON.stringify(webBank, null, 2), 'utf8');
console.log(`[OK] Web bank sach: ${webBank.length} / ${allMapped.length} cau (da loc an ${allMapped.length - webBank.length} cau loi/thieu dap an)`);
