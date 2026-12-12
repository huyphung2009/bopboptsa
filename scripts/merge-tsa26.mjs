import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-2026');
fs.mkdirSync(IMG_OUT, { recursive: true });

const PDF_MAP = {
  d2_k1: path.join(
    ROOT,
    'pdf_inbox/gdrive/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỢT 2/KÍP 1.pdf'
  ),
  d2_ms: path.join(
    ROOT,
    'pdf_inbox/gdrive/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỢT 2/Một số câu hỏi trong đề thi đợt 2.pdf'
  ),
  d3_k12: path.join(
    ROOT,
    'pdf_inbox/gdrive/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỀ THI CHÍNH THỨC 2026 (ĐỀ LEAK THAM KHẢO)/ĐỢT 3/KÍP 1 + 2.pdf'
  ),
};

const SCALE_300 = 300 / 72;
const pdfCache = new Map();
const pageCache = new Map();

async function getPdf(tag) {
  if (!pdfCache.has(tag)) {
    const data = new Uint8Array(fs.readFileSync(PDF_MAP[tag]));
    pdfCache.set(tag, await pdfjs.getDocument({ data, verbosity: 0 }).promise);
  }
  return pdfCache.get(tag);
}

async function crop300(pageFile, boxNorm, outName) {
  const m = String(pageFile || '').match(/^([a-z0-9_]+)_p(\d+)\.png$/i);
  if (!m) return null;
  const tag = m[1];
  const pageNum = parseInt(m[2], 10);
  if (!PDF_MAP[tag]) return null;
  const doc = await getPdf(tag);
  if (pageNum < 1 || pageNum > doc.numPages) return null;

  const key = `${tag}_${pageNum}`;
  let full = pageCache.get(key);
  if (!full) {
    const page = await doc.getPage(pageNum);
    const vp = page.getViewport({ scale: SCALE_300 });
    full = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = full.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, full.width, full.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pageCache.set(key, full);
  }

  const [nx1, ny1, nx2, ny2] = boxNorm;
  const pad = 20;
  const x1 = Math.max(0, Math.floor(nx1 * full.width) - pad);
  const y1 = Math.max(0, Math.floor(ny1 * full.height) - pad);
  const x2 = Math.min(full.width, Math.ceil(nx2 * full.width) + pad);
  const y2 = Math.min(full.height, Math.ceil(ny2 * full.height) + pad);
  const w = Math.max(10, x2 - x1);
  const h = Math.max(10, y2 - y1);

  const crop = createCanvas(w, h);
  crop.getContext('2d').drawImage(full, x1, y1, w, h, 0, 0, w, h);
  fs.writeFileSync(path.join(IMG_OUT, outName), crop.toBuffer('image/png'));
  return `/exam-images/tsa-2026/${outName}`;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

const isTsa26New = (q) =>
  ['TSA 2026 Đợt 2 - Kíp 1', 'TSA 2026 Đợt 2 - Tổng hợp', 'TSA 2026 Đợt 3 - Kíp 1-2'].includes(
    q.source_pdf
  );

const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => !isTsa26New(q));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter((q) => !isTsa26New(q));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => !isTsa26New(q));

const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => Number(q.id)));
const seenContent = new Set(
  [...toan, ...docHieu, ...khoaHoc]
    .map((q) => String(q.content || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140))
    .filter((k) => k.length > 20)
);

let nextId = 100000;
function allocId() {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
}

function normalizeOpts(raw) {
  if (raw.question_type === 'Dung_Sai_4_y' && Array.isArray(raw.statements)) return raw.statements;
  if (raw.question_type === 'Keo_tha') {
    return {
      wordBank: Array.isArray(raw.wordBank) ? raw.wordBank : raw.options?.wordBank || [],
      blanks: Array.isArray(raw.blanks) ? raw.blanks : raw.options?.blanks || [],
    };
  }
  return Array.isArray(raw.options) ? raw.options : null;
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
  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** Tư duy Toán học · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ điều kiện bài toán và lưu ý quy tắc All-or-Nothing / làm tròn.`;
  return `${header}\n**3. Các bước suy luận chi tiết:**\n${raw || 'Đề thi gốc tham khảo chưa kèm lời giải chi tiết.'}`;
}

let figCounter = 1;
let added = 0;
let skippedDup = 0;

for (const [fname, srcLabel] of [
  ['tsa26_d2_k1.json', 'TSA 2026 Đợt 2 - Kíp 1'],
  ['tsa26_d2_ms.json', 'TSA 2026 Đợt 2 - Tổng hợp'],
  ['tsa26_d3_k12.json', 'TSA 2026 Đợt 3 - Kíp 1-2'],
]) {
  const items = loadJson(path.join(SCRATCH, fname));
  for (const raw of items) {
    const key = String(raw.content || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
    if (key.length > 20 && seenContent.has(key)) {
      skippedDup++;
      continue;
    }
    if (key.length > 20) seenContent.add(key);

    const figures = [];
    const fl = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of fl) {
      if (f?.pageFile && Array.isArray(f.boxNorm)) {
        const url = await crop300(f.pageFile, f.boxNorm, `tsa26_${figCounter++}.png`);
        if (url) figures.push(url);
      }
    }

    const item = {
      id: allocId(),
      section: 'TOAN',
      topic: raw.topic || 'Dai_so_Day_so_So_hoc',
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Dien_dap_an_ngan',
      figures,
      content: raw.content,
      options: normalizeOpts(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: '',
      source_pdf: srcLabel,
    };
    item.solution = formatHandbookSolution({ ...item, solution: raw.solution });
    toan.push(item);
    added++;
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
console.log(
  `TSA 2026 Merge Complete -> +Added:${added} | SkippedDups:${skippedDup} | TOAN:${toan.length} | DOC_HIEU:${docHieu.length} | KHOA_HOC:${khoaHoc.length} | TOTAL:${toan.length + docHieu.length + khoaHoc.length}`
);
