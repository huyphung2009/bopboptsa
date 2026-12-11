import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const TOAN_DIR = path.join(
  ROOT,
  'pdf_inbox/gdrive/đề luyện TSA 3 phần/Bộ đề thi thử Đánh Giá Năng Lực TSA Phần Toán Học/Lời giải'
);
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-toan3p');
fs.mkdirSync(IMG_OUT, { recursive: true });

const SCALE_300 = 300 / 72;
const pdfCache = new Map();
const pageCache = new Map();
const allFiles = fs.readdirSync(TOAN_DIR).filter((f) => f.endsWith('.pdf'));

async function getPdfDoc(examNum) {
  if (!pdfCache.has(examNum)) {
    const re = new RegExp(`ĐỀ\\s*SỐ\\s*${examNum}\\b`, 'i');
    const fname = allFiles.find((x) => re.test(x));
    if (!fname) throw new Error(`Missing PDF for Toan ${examNum}`);
    const data = new Uint8Array(fs.readFileSync(path.join(TOAN_DIR, fname)));
    pdfCache.set(examNum, await pdfjs.getDocument({ data, verbosity: 0 }).promise);
  }
  return pdfCache.get(examNum);
}

async function cropFigure300Dpi(pageFile, boxNorm, outName) {
  const m = String(pageFile || '').match(/^t(\d+)_p(\d+)\.png$/i);
  if (!m) return null;
  const examNum = parseInt(m[1], 10);
  const pageNum = parseInt(m[2], 10);
  const doc = await getPdfDoc(examNum);
  if (pageNum < 1 || pageNum > doc.numPages) return null;

  const cacheKey = `${examNum}_${pageNum}`;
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

  const [nx1, ny1, nx2, ny2] = boxNorm;
  const pad = 20;
  const x1 = Math.max(0, Math.floor(nx1 * fullCanvas.width) - pad);
  const y1 = Math.max(0, Math.floor(ny1 * fullCanvas.height) - pad);
  const x2 = Math.min(fullCanvas.width, Math.ceil(nx2 * fullCanvas.width) + pad);
  const y2 = Math.min(fullCanvas.height, Math.ceil(ny2 * fullCanvas.height) + pad);
  const w = Math.max(10, x2 - x1);
  const h = Math.max(10, y2 - y1);

  const crop = createCanvas(w, h);
  crop.getContext('2d').drawImage(fullCanvas, x1, y1, w, h, 0, 0, w, h);
  fs.writeFileSync(path.join(IMG_OUT, outName), crop.toBuffer('image/png'));
  return `/exam-images/tsa-toan3p/${outName}`;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

const isToan3P = (q) => String(q.source_pdf || '').includes('Tư duy Toán học (TSA 2025 - 3P)');
const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => !isToan3P(q));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json'));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json'));

const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => Number(q.id)));
let nextId = 100000;
function allocId() {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
}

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

function formatHandbookSolution(item) {
  const raw = String(item.solution || '').trim();
  if (raw.includes('Nhận diện dạng bài & Cấp độ tư duy')) return raw;
  const lvl = item.difficulty || 'M2';
  const lvlDesc =
    lvl === 'M1'
      ? 'Cấp độ 1: Tư duy tái hiện'
      : lvl === 'M3'
        ? 'Cấp độ 3: Tư duy bậc cao'
        : 'Cấp độ 2: Tư duy suy luận';
  const trap =
    item.question_type === 'Dung_Sai_4_y'
      ? 'Quy tắc All-or-Nothing: kiểm tra độc lập từng mệnh đề (a, b, c, d).'
      : item.question_type === 'Chon_nhieu_dap_an'
        ? 'Quy tắc All-or-Nothing: chọn đủ tất cả phương án đúng.'
        : item.question_type === 'Dien_dap_an_ngan'
          ? 'Kiểm tra kỹ đơn vị đo và quy tắc làm tròn.'
          : item.question_type === 'Keo_tha'
            ? 'Đối chiếu logic và giá trị ngay tại vị trí ô trống.'
            : 'Kiểm tra điều kiện xác định và loại trừ đáp án nhiễu.';
  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** Tư duy Toán học · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** ${trap}`;
  return `${header}\n**3. Các bước suy luận chi tiết:**\n${raw || 'Áp dụng công thức và quy trình giải chuẩn TSA.'}`;
}

let figCounter = 1;
for (let n = 1; n <= 10; n++) {
  const fp = path.join(SCRATCH, `toan_3p_${n}.json`);
  if (!fs.existsSync(fp)) continue;
  const items = loadJson(fp);
  for (const raw of items) {
    const figures = [];
    const figList = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of figList) {
      if (f?.pageFile && Array.isArray(f.boxNorm)) {
        const url = await cropFigure300Dpi(
          f.pageFile,
          f.boxNorm,
          `t${n}_q${String(raw.qNum).padStart(2, '0')}_${figCounter++}.png`
        );
        if (url) figures.push(url);
      }
    }
    const item = {
      id: allocId(),
      section: 'TOAN',
      topic: raw.topic || 'Dai_so_Day_so_So_hoc',
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Trac_nghiem_1_dap_an',
      figures,
      content: raw.content,
      options: normalizeInteractiveOptions(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: raw.solution || '',
      source_pdf: `Đề ${n} - Tư duy Toán học (TSA 2025 - 3P)`,
    };
    item.solution = formatHandbookSolution(item);
    toan.push(item);
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
console.log(
  `Toan 3P Merge Complete -> TOAN:${toan.length} | DOC_HIEU:${docHieu.length} | KHOA_HOC:${khoaHoc.length} | TOTAL:${toan.length + docHieu.length + khoaHoc.length}`
);
