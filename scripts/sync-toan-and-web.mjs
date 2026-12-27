import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const IMG_OUT_DIR = path.join(ROOT, 'public', 'exam-images', 'tsa-ptk');
fs.mkdirSync(IMG_OUT_DIR, { recursive: true });

const PDF_MAP = {
  aeck1: path.join(ROOT, 'pdf_inbox', 'tsa', 'AECK 1.pdf'),
  aeck2: path.join(ROOT, 'pdf_inbox', 'tsa', 'AECK 2.pdf'),
  aeck3: path.join(ROOT, 'pdf_inbox', 'tsa', 'AECK 3.pdf'),
  aeck4: path.join(ROOT, 'pdf_inbox', 'tsa', 'AECK 4.pdf'),
};

const toan = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), 'utf8'));
const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => q.id));

let nextId = 100001;
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

const mapToanTopic = (t, text = '') => {
  if (t === 'GT' || t === 'Giai_tich_Ham_so') return 'Giai_tich_Ham_so';
  if (t === 'THXS' || t === 'To_hop_Xac_suat_Thong_ke') return 'To_hop_Xac_suat_Thong_ke';
  if (t === 'HH' || t === 'Hinh_hoc_Oxyz') return 'Hinh_hoc_Oxyz';
  if (t === 'DS' || t === 'Dai_so_Day_so_So_hoc') return 'Dai_so_Day_so_So_hoc';
  const s = text.toLowerCase();
  if (/xác suất|tổ hợp|chỉnh hợp|hoán vị|nhị thức|biến cố|thống kê|trung vị/.test(s)) {
    return 'To_hop_Xac_suat_Thong_ke';
  }
  if (/oxyz|không gian|lăng trụ|hình chóp|tứ diện|nón|trụ|mặt cầu|mặt phẳng|vectơ|khoảng cách/.test(s)) {
    return 'Hinh_hoc_Oxyz';
  }
  if (/đạo hàm|tích phân|nguyên hàm|cực trị|đồng biến|nghịch biến|tiệm cận|lim|logarit|hàm số/.test(s)) {
    return 'Giai_tich_Ham_so';
  }
  return 'Dai_so_Day_so_So_hoc';
};

const mapQType = (t) => {
  if (t === 'multiple_choice_multi' || t === 'multi_choice' || t === 'Chon_nhieu_dap_an') {
    return 'Chon_nhieu_dap_an';
  }
  if (t === 'true_false' || t === 'Dung_Sai_4_y') return 'Dung_Sai_4_y';
  if (t === 'drag_drop' || t === 'Keo_tha') return 'Keo_tha';
  if (t === 'short_answer' || t === 'Dien_dap_an_ngan') return 'Dien_dap_an_ngan';
  return 'Trac_nghiem_1_dap_an';
};

const pdfDocs = {};
const pageCache = new Map();
const SCALE_300 = 300 / 72;

async function cropFigure300Dpi(pageFile, boxNorm, outName) {
  const m = pageFile.match(/^(aeck\d)_p(\d+)\.png$/);
  if (!m) return null;
  const [, tag, pStr] = m;
  const pageNum = Number(pStr);
  const outPath = path.join(IMG_OUT_DIR, outName);
  const publicUrl = `/exam-images/tsa-ptk/${outName}`;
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

const existingToanClean = toan.filter(
  (q) => !String(q.source_pdf || '').startsWith('AECK ')
);
const addedToan = [];

for (const [fname, srcPdf] of [
  ['de_01_03.json', 'AECK 1.pdf'],
  ['de_04_05.json', 'AECK 1.pdf'],
  ['de_06_08.json', 'AECK 2.pdf'],
  ['de_09_10.json', 'AECK 2.pdf'],
  ['de_11_13.json', 'AECK 3.pdf'],
  ['de_14_15.json', 'AECK 3.pdf'],
  ['de_16_18.json', 'AECK 4.pdf'],
  ['de_19_20.json', 'AECK 4.pdf'],
]) {
  const fp = path.join(SCRATCH, fname);
  if (!fs.existsSync(fp)) continue;
  const items = JSON.parse(fs.readFileSync(fp, 'utf8'));
  for (const raw of items) {
    let figures = [];
    if (raw.figure?.pageFile && Array.isArray(raw.figure?.boxNorm)) {
      const imgName = `de${String(raw.examNum).padStart(2, '0')}_q${String(raw.qNum).padStart(2, '0')}.png`;
      const url = await cropFigure300Dpi(raw.figure.pageFile, raw.figure.boxNorm, imgName);
      if (url) figures = [url];
    }
    const qType = mapQType(raw.question_type);
    addedToan.push({
      id: allocId(),
      section: 'TOAN',
      topic: mapToanTopic(raw.topic, raw.prompt),
      difficulty: ['M1', 'M2', 'M3'].includes(raw.difficulty) ? raw.difficulty : 'M2',
      question_type: qType,
      figures,
      content: raw.prompt,
      options: raw.options || raw.statements || (raw.wordBank ? { wordBank: raw.wordBank, blanks: raw.blanks } : null),
      answer: raw.correctAnswer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.roundingNote || '',
      solution: raw.explanation || '',
      source_pdf: `${srcPdf} (Đề ${String(raw.examNum).padStart(2, '0')})`,
    });
  }
}

const finalToan = [...existingToanClean, ...addedToan];
fs.writeFileSync(path.join(BANK_DIR, 'toan.json'), JSON.stringify(finalToan, null, 2), 'utf8');

// Also sync unified public/tsa-math-bank.json for the Web UI (Tra ID câu hỏi & Ngân hàng TSA)
const webBank = [...finalToan, ...docHieu, ...khoaHoc].map((q) => ({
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
  options: Array.isArray(q.options) && q.question_type !== 'Dung_Sai_4_y' ? q.options : undefined,
  statements: Array.isArray(q.options) && q.question_type === 'Dung_Sai_4_y' ? q.options : undefined,
  correctAnswer: q.answer === 'CHUA_CO_DAP_AN' ? 'CHƯA CÓ ĐÁP ÁN GỐC' : q.answer,
  roundingNote: q.format_note || undefined,
  explanation: q.solution || undefined,
  sourceExam: q.source_pdf,
}));
fs.writeFileSync(path.join(ROOT, 'public', 'tsa-math-bank.json'), JSON.stringify(webBank, null, 2), 'utf8');

console.log(
  'Synced banks -> TOAN:',
  finalToan.length,
  '| DOC_HIEU:',
  docHieu.length,
  '| KHOA_HOC:',
  khoaHoc.length,
  '| TOTAL:',
  webBank.length
);
