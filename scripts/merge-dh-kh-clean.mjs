import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-kh');
fs.mkdirSync(IMG_OUT, { recursive: true });

const PDF_MAP = {
  kh1_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 1 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh2_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 2 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh3_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 3 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh4_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 4 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh5_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 5 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh6_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 6 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh7_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 7 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh8_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 8 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh9_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 9 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh10_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 10 - TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh11_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 11 - TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh12_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 12 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh13_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 13 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh14_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 14 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh15_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 15 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải).-stamped.pdf'
  ),
  kh16_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 16 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh17_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 17 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh18_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 18 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh19_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 19 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh20_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 20 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh21_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 21 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh22_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 22 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh23_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 23 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh24_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 24 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
  kh25_sol: path.join(
    ROOT,
    'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Khoa Học/Bộ đề thi thử Đánh Giá Năng Lực TSA năm 2025 Phần Khoa Học/Lời giải/ĐỀ SỐ 25 - PHẦN TƯ DUY KHOA HỌC - GIẢI QUYẾT VẤN ĐỀ (Đáp án và lời giải)-stamped.pdf'
  ),
};

const pdfDocs = {};
const pageCache = new Map();
const SCALE_300 = 300 / 72;

async function cropFigure300Dpi(pageFile, boxNorm, outName) {
  const m = String(pageFile || '').match(/^(kh\d_sol)_p(\d+)\.png$/);
  if (!m || !Array.isArray(boxNorm) || boxNorm.length !== 4) return null;
  const [, tag, pStr] = m;
  const pageNum = Number(pStr);
  const outPath = path.join(IMG_OUT, outName);
  const publicUrl = `/exam-images/tsa-kh/${outName}`;
  if (fs.existsSync(outPath)) return publicUrl;

  if (!pdfDocs[tag] && PDF_MAP[tag] && fs.existsSync(PDF_MAP[tag])) {
    pdfDocs[tag] = await pdfjs.getDocument({
      data: new Uint8Array(fs.readFileSync(PDF_MAP[tag])),
      verbosity: 0,
    }).promise;
  }
  const doc = pdfDocs[tag];
  if (!doc) return null;

  const cacheKey = `${tag}_${pageNum}`;
  let fullCanvas = pageCache.get(cacheKey);
  if (!fullCanvas) {
    const page = await doc.getPage(pageNum);
    const vp = page.getViewport({ scale: SCALE_300 });
    fullCanvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = fullCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pageCache.set(cacheKey, fullCanvas);
  }

  const [x0, y0, x1, y1] = boxNorm;
  const pad = 20;
  const sx = Math.max(0, Math.floor(x0 * fullCanvas.width) - pad);
  const sy = Math.max(0, Math.floor(y0 * fullCanvas.height) - pad);
  const ex = Math.min(fullCanvas.width, Math.ceil(x1 * fullCanvas.width) + pad);
  const ey = Math.min(fullCanvas.height, Math.ceil(y1 * fullCanvas.height) + pad);
  const cw = Math.max(10, ex - sx);
  const ch = Math.max(10, ey - sy);

  const cropCanvas = createCanvas(cw, ch);
  cropCanvas.getContext('2d').drawImage(fullCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
  fs.writeFileSync(outPath, cropCanvas.toBuffer('image/png'));
  return publicUrl;
}

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
let docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
// Keep only ThinkLogic 4 clean base before appending dh_sol_1 & dh_sol_2
docHieu = docHieu.filter((q) => q.source_pdf === 'Đề Đọc hiểu - Thi thử TSA lần 4.pdf');
const khoaHoc = [];

const usedIds = new Set([...toan, ...docHieu].map((q) => q.id));
let nextId = 100001;
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

function normalizeInteractiveOptions(raw) {
  if (raw.question_type === 'Dung_Sai_4_y' && Array.isArray(raw.statements)) {
    return raw.statements;
  }
  if (raw.question_type === 'Keo_tha') {
    return {
      wordBank: Array.isArray(raw.wordBank) ? raw.wordBank : raw.options?.wordBank || [],
      blanks: Array.isArray(raw.blanks) ? raw.blanks : raw.options?.blanks || [],
    };
  }
  if (Array.isArray(raw.options)) return raw.options;
  return null;
}

for (const [fname, srcLabel] of [
  ['dh_sol_1.json', 'Đề 1 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_2.json', 'Đề 2 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_3.json', 'Đề 3 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_4.json', 'Đề 4 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_5.json', 'Đề 5 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_6.json', 'Đề 6 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_7.json', 'Đề 7 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_8.json', 'Đề 8 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_9.json', 'Đề 9 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_10.json', 'Đề 10 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_11.json', 'Đề 11 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_12.json', 'Đề 12 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_13.json', 'Đề 13 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_14.json', 'Đề 14 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_15.json', 'Đề 15 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_16.json', 'Đề 16 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_17.json', 'Đề 17 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_18.json', 'Đề 18 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_19.json', 'Đề 19 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_20.json', 'Đề 20 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_21.json', 'Đề 21 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_22.json', 'Đề 22 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_23.json', 'Đề 23 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_24.json', 'Đề 24 - Tư duy Đọc hiểu (TSA 2025)'],
  ['dh_sol_25.json', 'Đề 25 - Tư duy Đọc hiểu (TSA 2025)'],
]) {
  const fp = path.join(SCRATCH, fname);
  if (!fs.existsSync(fp)) continue;
  const items = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const passageMap = new Map();
  for (const raw of items) {
    if (raw.passage_id && raw.passage_text && raw.passage_text.trim()) {
      passageMap.set(raw.passage_id, raw.passage_text);
    }
  }
  for (const raw of items) {
    docHieu.push({
      id: allocId(),
      section: 'DOC_HIEU',
      passage_id: raw.passage_id,
      passage_text: (raw.passage_text && raw.passage_text.trim()) ? raw.passage_text : (passageMap.get(raw.passage_id) || ''),
      topic: raw.topic,
      difficulty: raw.difficulty,
      question_type: raw.question_type,
      content: raw.content,
      options: normalizeInteractiveOptions(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: raw.solution || '',
      source_pdf: srcLabel,
    });
  }
}

let figCounter = 1;
for (const [fname, tag, srcLabel] of [
  ['kh_sol_1.json', 'kh1', 'Đề 1 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_2.json', 'kh2', 'Đề 2 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_3.json', 'kh3', 'Đề 3 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_4.json', 'kh4', 'Đề 4 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_5.json', 'kh5', 'Đề 5 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_6.json', 'kh6', 'Đề 6 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_7.json', 'kh7', 'Đề 7 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_8.json', 'kh8', 'Đề 8 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_9.json', 'kh9', 'Đề 9 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_10.json', 'kh10', 'Đề 10 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_11.json', 'kh11', 'Đề 11 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_12.json', 'kh12', 'Đề 12 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_13.json', 'kh13', 'Đề 13 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_14.json', 'kh14', 'Đề 14 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_15.json', 'kh15', 'Đề 15 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_16.json', 'kh16', 'Đề 16 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_17.json', 'kh17', 'Đề 17 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_18.json', 'kh18', 'Đề 18 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_19.json', 'kh19', 'Đề 19 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_20.json', 'kh20', 'Đề 20 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_21.json', 'kh21', 'Đề 21 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_22.json', 'kh22', 'Đề 22 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_23.json', 'kh23', 'Đề 23 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_24.json', 'kh24', 'Đề 24 - Tư duy Khoa học (TSA 2025)'],
  ['kh_sol_25.json', 'kh25', 'Đề 25 - Tư duy Khoa học (TSA 2025)'],
]) {
  const fp = path.join(SCRATCH, fname);
  if (!fs.existsSync(fp)) continue;
  const items = JSON.parse(fs.readFileSync(fp, 'utf8'));
  for (const raw of items) {
    const figures = [];
    const figList = Array.isArray(raw.figures)
      ? raw.figures
      : raw.figure
      ? [raw.figure]
      : [];
    for (const f of figList) {
      if (f && typeof f === 'object' && f.pageFile && Array.isArray(f.boxNorm)) {
        const outName = `${tag}_q${String(raw.qNum).padStart(2, '0')}_${figCounter++}.png`;
        const url = await cropFigure300Dpi(f.pageFile, f.boxNorm, outName);
        if (url) figures.push(url);
      }
    }

    khoaHoc.push({
      id: allocId(),
      section: 'KHOA_HOC',
      subject: raw.subject,
      passage_id: raw.passage_id,
      passage_text: raw.passage_text,
      figures,
      topic: raw.topic,
      difficulty: raw.difficulty,
      question_type: raw.question_type,
      content: raw.content,
      options: normalizeInteractiveOptions(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: raw.solution || '',
      source_pdf: srcLabel,
    });
  }
}

fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');

// Audit all 3 banks
const all = [...toan, ...docHieu, ...khoaHoc];
const idSet = new Set(all.map((q) => q.id));
console.log(
  `Clean Audit -> TOAN:${toan.length} | DOC_HIEU:${docHieu.length} | KHOA_HOC:${khoaHoc.length} | TOTAL:${all.length} | UniqueIDs:${idSet.size}`
);
