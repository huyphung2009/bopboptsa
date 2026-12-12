import fs from 'fs';
import path from 'path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const PDF_PATH = path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ BMC/ĐỀ BMC/ĐỀ 1.pdf');

function isBoilerplate(line) {
  const s = line.trim();
  if (!s) return true;
  if (/^\\?\s*CHINH PHỤC KÌ THI|ĐÁNH GIÁ TƯ DUY TSA|PAGE \\\*|BMC EDUCATION|TRUNG TÂM LUYỆN THI/i.test(s)) return true;
  if (/^\d+$/.test(s)) return true;
  return false;
}

const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(PDF_PATH)), verbosity: 0 }).promise;

async function extractSolRange(startP, endP) {
  const map = new Map();
  let curQ = null;
  for (let p = startP; p <= endP; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const lines = [];
    let curY = null;
    let curLine = '';
    for (const it of tc.items) {
      const yTop = vp.height - it.transform[5];
      if (curY !== null && Math.abs(yTop - curY) > 4) {
        if (!isBoilerplate(curLine)) lines.push(curLine.trim());
        curLine = '';
      }
      curY = yTop;
      curLine += it.str;
    }
    if (!isBoilerplate(curLine)) lines.push(curLine.trim());

    for (const l of lines) {
      const qm = l.match(/^Câu\s+(\d+)\s*[:.]\s*(.*)$/i);
      if (qm) {
        curQ = parseInt(qm[1], 10);
        if (!map.has(curQ)) map.set(curQ, []);
        if (qm[2].trim()) map.get(curQ).push(qm[2].trim());
      } else if (curQ !== null && !/^(ĐÁP ÁN|LỜI GIẢI\.|Đoạn văn \d+:)$/i.test(l)) {
        map.get(curQ).push(l);
      }
    }
  }
  return map;
}

const khSols = await extractSolRange(43, 54);
const dhSols = await extractSolRange(64, 69);

function upgradeFile(fp, sec, solMap) {
  const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  let idx = 0;
  let updated = 0;
  for (const q of arr) {
    if (q.source_pdf !== 'ĐỀ BMC - Đề 1') continue;
    idx++;
    const lines = solMap.get(idx);
    if (!lines || lines.length === 0) continue;
    const rawSol = lines.join('\n').trim();
    const lvl = q.difficulty || 'M2';
    const lvlDesc =
      lvl === 'M1'
        ? 'Cấp độ 1: Tư duy tái hiện'
        : lvl === 'M3'
          ? 'Cấp độ 3: Tư duy bậc cao'
          : 'Cấp độ 2: Tư duy suy luận';
    const secLabel =
      sec === 'DOC_HIEU'
        ? 'Tư duy Đọc hiểu'
        : `Tư duy Khoa học (${q.subject || 'Tổng hợp'})`;
    const ansDisplay = typeof q.answer === 'string' ? q.answer : JSON.stringify(q.answer);
    q.solution =
      `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${secLabel} · ${q.topic || 'Tổng hợp'} · **${lvlDesc}**.\n` +
      `**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện ngữ liệu/thí nghiệm và lưu ý quy tắc All-or-Nothing.\n` +
      `**3. Các bước suy luận chi tiết:**\n${rawSol}\n` +
      `**4. Chốt đáp án:** **${ansDisplay}**.`;
    updated++;
  }
  fs.writeFileSync(fp, JSON.stringify(arr, null, 2), 'utf8');
  return updated;
}

const uKh = upgradeFile(path.join(BANK, 'khoa_hoc.json'), 'KHOA_HOC', khSols);
const uDh = upgradeFile(path.join(BANK, 'doc_hieu.json'), 'DOC_HIEU', dhSols);
console.log(`BMC 1 Solutions Upgraded -> KHOA_HOC:${uKh}, DOC_HIEU:${uDh}`);
