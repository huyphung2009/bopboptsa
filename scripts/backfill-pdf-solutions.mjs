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
    if (code >= 0xf000 && code <= 0xf0ff) out += PUA_MAP[code] ?? ' ';
    else out += ch;
  }
  return out.replace(/\uF0A1|\u00A1/g, '').replace(/[ \t]+/g, ' ').trim();
}

function isBoilerplate(line) {
  const s = line.trim();
  if (!s) return true;
  if (/^KHÓA LUYỆN THI ĐÁNH GIÁ TƯ DUY|^ĐẠI HỌC BÁCH KHOA HÀ NỘI|^Học tương tác S-REAL|^Xem lại bài giảng|^TSA$/i.test(s)) return true;
  if (/Trên bước đường thành công/i.test(s)) return true;
  if (/^\\?\s*CHINH PHỤC KÌ THI|^ĐÁNH GIÁ TƯ DUY TSA$|^PAGE \\\*|^BMC EDUCATION/i.test(s)) return true;
  return false;
}

async function readPdfLines(pdfPath, startPage = 1, endPage = 9999) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
  const maxP = Math.min(endPage, doc.numPages);
  const lines = [];
  for (let p = startPage; p <= maxP; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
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
  }
  return lines;
}

function tokens(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\$[^$]*\$/g, ' ')
    .replace(/điền số thích hợp vào chỗ trống|kéo thả.*chỗ trống|cho biết.*đúng hay sai/gi, ' ')
    .replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]+/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function jaccard(a, b) {
  const sa = new Set(tokens(a));
  const sb = new Set(tokens(b));
  if (sa.size < 3 || sb.size < 3) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

function parseSstudyBlocks(lines) {
  const blocks = [];
  let curSec = 'TOAN';
  let curQ = null;
  let buf = [];

  function flush() {
    if (!curQ) return;
    const text = buf.join('\n').trim();
    const idxLg = text.search(/\bLời giải\b/i);
    const idxPp = text.search(/\bPhương pháp giải\b/i);
    const stemEnd = idxPp >= 0 ? idxPp : idxLg >= 0 ? idxLg : text.length;
    const stem = text.slice(0, stemEnd).replace(/^Câu\s+\d+\s*[:.]\s*/i, '').trim();

    let ans = null;
    const mQuote = text.match(/Đáp án đúng là\s*["“]?([^"\n”]+)["”]?/i);
    if (mQuote) {
      ans = mQuote[1].trim();
    } else {
      const dsLines = text.split('\n').filter((l) => l.includes('') || l.includes(''));
      if (dsLines.length > 0) {
        const flags = [];
        for (const dl of dsLines) {
          const iTrue = dl.indexOf('');
          const iFalse = dl.indexOf('');
          if (iTrue >= 0 && iFalse >= 0) flags.push(iTrue < iFalse ? 'Đ' : 'S');
          else if (dl.includes('')) {
            const idxCheck = dl.indexOf('');
            const idxBox = dl.indexOf('⬜');
            if (idxBox >= 0) flags.push(idxCheck < idxBox ? 'Đ' : 'S');
          }
        }
        if (flags.length > 0) ans = flags.join(' - ');
      }
      if (!ans) {
        const mChon = text.match(/(?:Đáp án|Chọn)\s*[:.]?\s*([A-D](?:\s*[,;/]\s*[A-D])*)\b/i);
        if (mChon) ans = mChon[1].replace(/\s+/g, '');
      }
    }

    let sol = '';
    if (idxLg >= 0) sol = text.slice(idxLg).replace(/^Lời giải\s*/i, '').trim();
    else if (idxPp >= 0) sol = text.slice(idxPp).trim();

    blocks.push({ section: curSec, qNum: curQ, stem, ans, sol });
  }

  for (const l of lines) {
    if (/^TƯ DUY TOÁN HỌC$/i.test(l)) { flush(); curQ = null; buf = []; curSec = 'TOAN'; continue; }
    if (/^TƯ DUY ĐỌC HIỂU$/i.test(l)) { flush(); curQ = null; buf = []; curSec = 'DOC_HIEU'; continue; }
    if (/^TƯ DUY KHOA HỌC/i.test(l)) { flush(); curQ = null; buf = []; curSec = 'KHOA_HOC'; continue; }
    const qm = l.match(/^Câu\s+(\d+)\s*[:.]/i);
    if (qm) {
      flush();
      curQ = parseInt(qm[1], 10);
      buf = [l];
    } else if (curQ !== null) {
      buf.push(l);
    }
  }
  flush();
  return blocks;
}

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK, 'khoa_hoc.json'), 'utf8'));

let fixedSstudy = 0;
for (const [ansPdf, srcLabel] of [
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 1/ĐÁP ÁN ĐỀ 1.pdf', 'ĐỀ SSTUDY - Đề 1'],
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 2/ĐÁP ÁN ĐỀ 2.pdf', 'ĐỀ SSTUDY - Đề 2'],
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 3/ĐÁP ÁN ĐỀ 3.pdf', 'ĐỀ SSTUDY - Đề 3'],
]) {
  const lines = await readPdfLines(path.join(ROOT, ansPdf), ansPdf.includes('ĐỀ 1') ? 2 : 1);
  const blocks = parseSstudyBlocks(lines);

  for (const [sec, arr] of [['TOAN', toan], ['DOC_HIEU', docHieu], ['KHOA_HOC', khoaHoc]]) {
    const secBlocks = blocks.filter((b) => b.section === sec);
    for (const item of arr.filter((q) => q.source_pdf === srcLabel)) {
      let best = null;
      let bestScore = 0;
      for (const b of secBlocks) {
        const sc = jaccard(item.content, b.stem);
        if (sc > bestScore) {
          bestScore = sc;
          best = b;
        }
      }
      if (best && bestScore >= 0.35) {
        if (best.ans) item.answer = best.ans;
        if (best.sol && best.sol.length > 20) {
          const lvl = item.difficulty || 'M2';
          const lvlDesc = lvl === 'M1' ? 'Cấp độ 1: Tư duy tái hiện' : lvl === 'M3' ? 'Cấp độ 3: Tư duy bậc cao' : 'Cấp độ 2: Tư duy suy luận';
          item.solution = `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${item.section} · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện bài toán và lưu ý quy tắc All-or-Nothing / làm tròn.\n**3. Các bước suy luận chi tiết:**\n${best.sol}`;
        }
        fixedSstudy++;
      } else if (item.source_pdf !== 'ĐỀ SSTUDY - Đề 1') {
        // Reset any wrong index-shifted answer so Gemini solver can solve it cleanly
        if (item.answer && item.solution && item.solution.includes('Các bước suy luận chi tiết:')) {
          // keep only if not shifted; if jaccard < 0.35, clear shifted solution
          item.answer = 'CHUA_CO_DAP_AN';
          item.solution = '';
        }
      }
    }
  }
}

// Fix BMC 1 Khoa hoc: clear the shifted index-based answers from earlier so Gemini/qNum matching handles them accurately
const SCRATCH = 'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const bmcP1 = JSON.parse(fs.readFileSync(path.join(SCRATCH, 'bmc1_part1.json'), 'utf8')).filter((q) => q.section === 'KHOA_HOC');
const bmcP2 = JSON.parse(fs.readFileSync(path.join(SCRATCH, 'bmc1_part2.json'), 'utf8'));
const bmcQnumMap = new Map();
for (const q of [...bmcP1, ...bmcP2]) {
  if (q.content && q.qNum) bmcQnumMap.set(q.content.slice(0, 80), q.qNum);
}
const bmcLines = await readPdfLines(path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ BMC/ĐỀ BMC/ĐỀ 1.pdf'), 43, 54);
const bmcSolMap = new Map();
let curQ = null;
let buf = [];
for (const l of bmcLines) {
  const m = l.match(/^Câu\s+(\d+)\s*[:.]\s*(.*)$/i);
  if (m) {
    if (curQ !== null) bmcSolMap.set(curQ, buf.join('\n').trim());
    curQ = parseInt(m[1], 10);
    buf = [m[2].trim()];
  } else if (curQ !== null && !/^Đoạn văn\s+\d+/i.test(l)) {
    buf.push(l);
  }
}
if (curQ !== null) bmcSolMap.set(curQ, buf.join('\n').trim());

let fixedBmc = 0;
for (const item of khoaHoc.filter((q) => q.source_pdf === 'ĐỀ BMC - Đề 1')) {
  const qNum = bmcQnumMap.get(item.content.slice(0, 80));
  if (qNum && bmcSolMap.has(qNum)) {
    const solText = bmcSolMap.get(qNum);
    const firstLine = solText.split('\n')[0].trim();
    const mAns = solText.match(/Đáp án đúng:\s*([^\n]+)/i);
    if (mAns) item.answer = mAns[1].trim();
    else if (firstLine && firstLine.length < 80) item.answer = firstLine;
    else item.answer = 'CHUA_CO_DAP_AN';
    item.solution = `**1. Nhận diện dạng bài & Cấp độ tư duy:** Tư duy Khoa học (${item.subject || 'Tổng hợp'}) · ${item.topic || 'Tổng hợp'} · **Cấp độ 2: Tư duy suy luận**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện thí nghiệm/biểu đồ và quy tắc All-or-Nothing.\n**3. Các bước suy luận chi tiết:**\n${solText}`;
    fixedBmc++;
  } else {
    item.answer = 'CHUA_CO_DAP_AN';
    item.solution = '';
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
console.log(`Content-matched SSTUDY: ${fixedSstudy} | qNum-matched BMC KH: ${fixedBmc}`);
