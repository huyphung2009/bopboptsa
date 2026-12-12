import fs from 'fs';
import path from 'path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

const PUA_MAP = {
  0xf022: '∀', 0xf028: '(', 0xf029: ')', 0xf02b: '+', 0xf02d: '-',
  0xf03c: '<', 0xf03d: '=', 0xf03e: '>', 0xf044: 'Δ', 0xf04c: 'Λ',
  0xf04e: 'N', 0xf052: 'ℝ', 0xf057: 'Ω', 0xf05a: 'ℤ', 0xf05b: '[',
  0xf05d: ']', 0xf05e: '⊥', 0xf061: 'α', 0xf06a: 'φ', 0xf06c: 'λ',
  0xf06f: 'o', 0xf070: 'π', 0xf072: 'ρ', 0xf075: 'υ', 0xf07b: '{',
  0xf07d: '}', 0xf083: ' ', 0xf0a1: 'ϒ', 0xf0a2: "'", 0xf0a3: '≤',
  0xf0a5: '∞', 0xf0ae: '→', 0xf0b1: '±', 0xf0b3: '≥', 0xf0b9: '≠',
  0xf0bb: '≈', 0xf0bc: '…', 0xf0be: '−', 0xf0c6: '∅', 0xf0ce: '∈',
  0xf0cf: '∉', 0xf0d7: '×', 0xf0db: '⇔', 0xf0de: '⇒',
  0xf0e6: '(', 0xf0e7: '|', 0xf0e8: '(', 0xf0e9: '[', 0xf0ea: '|',
  0xf0eb: '[', 0xf0ec: '{', 0xf0ed: '{', 0xf0ee: '{', 0xf0ef: '|',
  0xf0f2: '∫', 0xf0f6: ')', 0xf0f7: '|', 0xf0f8: ')', 0xf0f9: ']',
  0xf0fa: '|', 0xf0fb: ']', 0xf0fe: '}',
};

function cleanText(s) {
  let out = '';
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    out += code >= 0xf000 && code <= 0xf0ff ? PUA_MAP[code] ?? ' ' : ch;
  }
  return out.replace(/\uF0A1|\u00A1/g, '').replace(/[ \t]+/g, ' ').trim();
}

function isBoilerplate(line) {
  const s = line.trim();
  if (!s) return true;
  if (/^KHÓA LUYỆN THI ĐÁNH GIÁ TƯ DUY/i.test(s)) return true;
  if (/^ĐẠI HỌC BÁCH KHOA HÀ NỘI/i.test(s)) return true;
  if (/^Học tương tác S-REAL|^Xem lại bài giảng|^TSA$/i.test(s)) return true;
  if (/Trên bước đường thành công/i.test(s)) return true;
  return false;
}

async function parseSolutionsFromPdf(pdfPath) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
  let curSec = 'TOAN';
  let curQ = null;
  let mode = null; // 'method' | 'sol' | null
  const solMap = { TOAN: new Map(), DOC_HIEU: new Map(), KHOA_HOC: new Map() };

  for (let p = 2; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const lines = [];
    let curY = null;
    let curLine = '';
    for (const it of tc.items) {
      const yTop = vp.height - it.transform[5];
      if (curY !== null && Math.abs(yTop - curY) > 4) {
        const cl = cleanText(curLine);
        if (!isBoilerplate(cl)) lines.push(cl);
        curLine = '';
      }
      curY = yTop;
      curLine += it.str;
    }
    const cl = cleanText(curLine);
    if (!isBoilerplate(cl)) lines.push(cl);

    for (const l of lines) {
      if (/^TƯ DUY TOÁN HỌC/i.test(l)) { curSec = 'TOAN'; curQ = null; mode = null; continue; }
      if (/^TƯ DUY ĐỌC HIỂU/i.test(l)) { curSec = 'DOC_HIEU'; curQ = null; mode = null; continue; }
      if (/^TƯ DUY KHOA HỌC/i.test(l)) { curSec = 'KHOA_HOC'; curQ = null; mode = null; continue; }

      const qm = l.match(/^Câu\s+(\d+)\s*[:.]/i);
      if (qm) {
        curQ = parseInt(qm[1], 10);
        mode = null;
        if (!solMap[curSec].has(curQ)) solMap[curSec].set(curQ, { method: [], sol: [] });
        continue;
      }
      if (curQ !== null) {
        if (/^Phương pháp giải$/i.test(l)) { mode = 'method'; continue; }
        if (/^Lời giải$/i.test(l)) { mode = 'sol'; continue; }
        if (/^(Đáp án|Đọc văn bản|Đọc ngữ liệu)/i.test(l)) { mode = null; continue; }
        const entry = solMap[curSec].get(curQ);
        if (mode === 'method') entry.method.push(l);
        else if (mode === 'sol') entry.sol.push(l);
      }
    }
  }
  return solMap;
}

const SPECS = [
  ['ĐỀ SSTUDY - Đề 1', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 1/ĐÁP ÁN ĐỀ 1.pdf'],
  ['ĐỀ SSTUDY - Đề 2', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 2/ĐÁP ÁN ĐỀ 2.pdf'],
  ['ĐỀ SSTUDY - Đề 3', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 3/ĐÁP ÁN ĐỀ 3.pdf'],
];

const solBySrc = new Map();
for (const [src, pdfRel] of SPECS) {
  solBySrc.set(src, await parseSolutionsFromPdf(path.join(ROOT, pdfRel)));
}

// Match each SSTUDY question in bank/*.json by qNum from its source order or content prefix
function updateBankFile(filePath, section) {
  const arr = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  // Track index within each source_pdf
  const idxMap = new Map();
  let updated = 0;

  for (const q of arr) {
    if (!solBySrc.has(q.source_pdf)) continue;
    const prevIdx = (idxMap.get(q.source_pdf) || 0) + 1;
    idxMap.set(q.source_pdf, prevIdx);

    const secMap = solBySrc.get(q.source_pdf)[section];
    // Try matching by sequential qNum or searching by answer/first words
    const entry = secMap?.get(prevIdx);
    if (entry && (entry.method.length > 0 || entry.sol.length > 0)) {
      const methodStr = entry.method.join(' ').trim();
      const solStr = entry.sol.join('\n').trim();
      const lvl = q.difficulty || 'M2';
      const lvlDesc =
        lvl === 'M1'
          ? 'Cấp độ 1: Tư duy tái hiện'
          : lvl === 'M3'
            ? 'Cấp độ 3: Tư duy bậc cao'
            : 'Cấp độ 2: Tư duy suy luận';
      const secLabel =
        section === 'DOC_HIEU'
          ? 'Tư duy Đọc hiểu'
          : section === 'KHOA_HOC'
            ? `Tư duy Khoa học (${q.subject || 'Tổng hợp'})`
            : 'Tư duy Toán học';
      const ansDisplay = typeof q.answer === 'string' ? q.answer : JSON.stringify(q.answer);
      q.solution =
        `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${secLabel} · ${q.topic || 'Tổng hợp'} · **${lvlDesc}**.\n` +
        `**2. Dữ kiện & Phương pháp trọng tâm:** ${methodStr || 'Phân tích trực tiếp dữ kiện bài toán và lưu ý quy tắc All-or-Nothing.'}\n` +
        `**3. Các bước suy luận chi tiết:**\n${solStr || `Đáp án chuẩn: **${ansDisplay}**.`}\n` +
        `**4. Chốt đáp án:** **${ansDisplay}**.`;
      updated++;
    }
  }
  fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), 'utf8');
  return updated;
}

const uT = updateBankFile(path.join(BANK, 'toan.json'), 'TOAN');
const uD = updateBankFile(path.join(BANK, 'doc_hieu.json'), 'DOC_HIEU');
const uK = updateBankFile(path.join(BANK, 'khoa_hoc.json'), 'KHOA_HOC');
console.log(`Upgraded SSTUDY detailed solutions -> TOAN:${uT}, DOC_HIEU:${uD}, KHOA_HOC:${uK}, TOTAL:${uT + uD + uK}`);
