import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

// 1. WA GIAO DIEN: Chan loi hien chu "undefined" & tu mo san bai doc
for (const rel of ['src/components/StudentIdLookupModal.tsx', 'src/components/MathText.tsx']) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  let code = fs.readFileSync(p, 'utf8');
  const orig = code;

  // Tu dong mo khung ngu lieu bai doc de hoc sinh thay ngay
  code = code.replace(/<details(\s+className="rounded-xl)/g, '<details open$1');

  // Bao ve chong loi undefined khi thay the cho trong hoac render text
  code = code.replace(/blanks\?\.\[([^\]]+)\]\?\.text/g, "(blanks?.[$1]?.text || '______')");
  code = code.replace(/blanks\[([^\]]+)\]\.text/g, "(blanks?.[$1]?.text || '______')");
  if (rel.endsWith('MathText.tsx') && !code.includes('if (text == null)')) {
    code = code.replace(/(export\s+(?:default\s+)?function\s+MathText[^{]*\{)/, '$1\n  if (text == null) return null;');
  }

  if (code !== orig) {
    fs.writeFileSync(p, code, 'utf8');
    console.log('[OK] Da va giao dien:', rel);
  }
}

// In doan render prompt trong StudentIdLookupModal de kiem tra
const modalPath = path.join(ROOT, 'src/components/StudentIdLookupModal.tsx');
if (fs.existsSync(modalPath)) {
  const lines = fs.readFileSync(modalPath, 'utf8').split(/\r?\n/);
  const idx = lines.findIndex(l => l.includes('group_content'));
  if (idx !== -1) {
    console.log('--- Code render prompt hien tai ---');
    console.log(lines.slice(idx + 8, idx + 42).join('\n'));
  }
}

// 2. GOM NGU LIEU BAI DOC TU CAC FILE RAW (extracted_text / extracted_scan)
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/g, '').slice(0, 45);
const passageBySnippet = new Map();

function walkJson(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJson(full);
    else if (entry.name.endsWith('.json')) {
      try {
        const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
        const list = Array.isArray(raw) ? raw : (raw.questions || raw.items || []);
        const topPassage = raw.passage_text || raw.passage || (Array.isArray(raw.passages) ? raw.passages.map(p => p.text || p.content || p).join('\n\n') : '');
        for (const item of list) {
          const pText = item.passage_text || item.passage || topPassage;
          const qText = item.content || item.prompt || item.question;
          if (pText && String(pText).trim().length > 40 && qText) {
            const key = norm(qText);
            if (key.length >= 15 && !passageBySnippet.has(key)) passageBySnippet.set(key, String(pText).trim());
          }
        }
      } catch {}
    }
  }
}
walkJson(path.join(BANK, 'extracted_text'));
walkJson(path.join(BANK, 'extracted_scan'));

// 3. DON DEP DATA GOC (Sua vo cong thuc PDF, bu bai doc, xoa rac)
function fixBrokenPdfMath(str) {
  if (!str) return str;
  let s = String(str);
  // Sua so mu bi rot xuong dong: x\n7\n+ -> x^7 +
  s = s.replace(/([a-zA-Z\)])\r?\n(\d{1,2})(?=\r?\n\s*[+\-*/=<>≤≥≠,.)])/g, '$1^$2');
  // Gop dau phep tinh bi rot dong
  s = s.replace(/\r?\n(\s*[+\-*/=<>≤≥≠]\s*)/g, ' $1');
  s = s.replace(/\r?\n√\r?\n/g, ' √');
  return s;
}

let fixedMath = 0, recoveredPassages = 0;
for (const file of ['toan.json', 'doc_hieu.json', 'khoa_hoc.json']) {
  const fp = path.join(BANK, file);
  let arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  // Xoa cau rong / rac
  arr = arr.filter(q => q && typeof q.id === 'number' && q.content && String(q.content).trim().length >= 10);

  // Map bai doc theo passage_id
  const pidMap = new Map();
  for (const q of arr) {
    if (q.passage_id && q.passage_text && String(q.passage_text).trim().length > 30) {
      pidMap.set(q.passage_id, q.passage_text);
    }
  }

  for (const q of arr) {
    const cleanC = fixBrokenPdfMath(q.content);
    if (cleanC !== q.content) { q.content = cleanC; fixedMath++; }
    if (q.solution) q.solution = fixBrokenPdfMath(q.solution);

    if (!q.passage_text || String(q.passage_text).trim().length < 20) {
      const fromPid = q.passage_id && pidMap.get(q.passage_id);
      const fromRaw = passageBySnippet.get(norm(q.content));
      if (fromPid) { q.passage_text = fromPid; recoveredPassages++; }
      else if (fromRaw) { q.passage_text = fromRaw; recoveredPassages++; }
    }
  }
  fs.writeFileSync(fp, JSON.stringify(arr, null, 2), 'utf8');
}
console.log(`[OK] Da sua vo cong thuc PDF: ${fixedMath} cau | Khoi phuc bai doc: ${recoveredPassages} cau`);

// 4. NANG CAP REBUILD-WEB-BANK VOI BO LOC CHAT LUONG CHUAN 100%
const rebuildCode = `import fs from 'fs';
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

  // Neu de co dau ___ nhung thieu mang blanks thi tao placeholder an toan chong loi undefined
  const promptText = String(q.content || '').trim();
  if ((!blanks || !blanks.length) && /___|\\[\\[blank_/.test(promptText)) {
    const matches = promptText.match(/___|\\[\\[blank_\\d+\\]\\]/g) || ['___'];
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
  if (!ans || /CHUA_CO|CHƯA|\[object Object\]/i.test(ans)) return false;
  if (!exp || /CHUA_CO|\[object Object\]/i.test(exp)) return false;

  const qt = String(item.question_type || '');
  if (/Trac_nghiem|Chon_nhieu/i.test(qt) && (!item.options || item.options.length < 2)) return false;
  if (/Dung_Sai/i.test(qt)) {
    if (!item.statements || item.statements.length === 0) return false;
    // Loai bo cau bi cat cut nua chung (VD: "a) của các phát biểu sau:")
    const firstTxt = String(item.statements[0]?.text || '').trim();
    if (item.statements.length === 1 && (firstTxt.endsWith(':') || firstTxt.length < 15)) return false;
    const ansParts = ans.split(/[;,]/).filter(Boolean);
    if (ansParts.length >= 2 && item.statements.length === 1) return false;
  }
  // Doc hieu bat buoc phai co bai doc di kem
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
console.log(\`[OK] Web bank sach 100%: \${webBank.length} / \${allMapped.length} cau (da loc an \${allMapped.length - webBank.length} cau thieu dap an/bai doc/cut y)\`);
`;
fs.writeFileSync(path.join(ROOT, 'scripts/rebuild-web-bank.mjs'), rebuildCode, 'utf8');
