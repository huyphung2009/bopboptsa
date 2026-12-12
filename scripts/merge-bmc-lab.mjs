import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-bmc-lab');
fs.mkdirSync(IMG_OUT, { recursive: true });

const PDF_MAP = {
  bmc1: path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ BMC/ĐỀ BMC/ĐỀ 1.pdf'),
  lab1: path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ LAB/ĐỀ LAB/ĐỀ 1.pdf'),
  lab2: path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ LAB/ĐỀ LAB/ĐỀ 2.pdf'),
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
  if (!PDF_MAP[tag] || !fs.existsSync(PDF_MAP[tag])) return null;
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

  let [a, b, c, d] = boxNorm;
  // Handle both 0..1000 [ymin, xmin, ymax, xmax] and 0..1 [nx1, ny1, nx2, ny2]
  let nx1, ny1, nx2, ny2;
  if (Math.max(a, b, c, d) > 1.5) {
    ny1 = a / 1000;
    nx1 = b / 1000;
    ny2 = c / 1000;
    nx2 = d / 1000;
  } else {
    [nx1, ny1, nx2, ny2] = [a, b, c, d];
  }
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
  return `/exam-images/tsa-bmc-lab/${outName}`;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

const SRC_FILES = [
  ['bmc1_part1.json', 'ĐỀ BMC - Đề 1', 'bmc1'],
  ['bmc1_part2.json', 'ĐỀ BMC - Đề 1', 'bmc1'],
  ['bmc1_part3.json', 'ĐỀ BMC - Đề 1', 'bmc1'],
  ['lab2_part2.json', 'ĐỀ LAB - Đề 2', 'lab2'],
];

const targetSources = new Set(SRC_FILES.map(([, src]) => src));

const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => !targetSources.has(q.source_pdf));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter((q) => !targetSources.has(q.source_pdf));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => !targetSources.has(q.source_pdf));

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
  const secLabel =
    item.section === 'DOC_HIEU'
      ? 'Tư duy Đọc hiểu'
      : item.section === 'KHOA_HOC'
        ? `Tư duy Khoa học (${item.subject || 'Tổng hợp'})`
        : 'Tư duy Toán học';
  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${secLabel} · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện đề bài/ngữ liệu và lưu ý quy tắc All-or-Nothing / làm tròn.`;
  return `${header}\n**3. Các bước suy luận chi tiết:**\n${raw || 'Đề gốc chưa kèm lời giải chi tiết.'}`;
}

let figCounter = 1;
let addedToan = 0;
let addedDh = 0;
let addedKh = 0;
let skippedDup = 0;

for (const [fname, srcLabel, tag] of SRC_FILES) {
  const fp = path.join(SCRATCH, fname);
  if (!fs.existsSync(fp)) continue;
  const items = loadJson(fp);
  const passageTextMap = new Map();
  const passageFigMap = new Map();

  for (const raw of items) {
    if (raw.passage_id && raw.passage_text && String(raw.passage_text).trim()) {
      passageTextMap.set(raw.passage_id, String(raw.passage_text).trim());
    }
    const fl = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of fl) {
      if (f?.isPassageFigure && raw.passage_id && f?.pageFile && Array.isArray(f.boxNorm)) {
        const url = await crop300(f.pageFile, f.boxNorm, `${tag}_p_${figCounter++}.png`);
        if (url) {
          if (!passageFigMap.has(raw.passage_id)) passageFigMap.set(raw.passage_id, []);
          passageFigMap.get(raw.passage_id).push(url);
        }
      }
    }
  }

  for (const raw of items) {
    if (!raw.content || !String(raw.content).trim()) continue;
    const key = String(raw.content).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
    if (key.length > 20 && seenContent.has(key)) {
      skippedDup++;
      continue;
    }
    if (key.length > 20) seenContent.add(key);

    const sec =
      raw.section === 'DOC_HIEU'
        ? 'DOC_HIEU'
        : raw.section === 'KHOA_HOC'
          ? 'KHOA_HOC'
          : 'TOAN';

    const qFigs = [];
    const fl = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of fl) {
      if (!f?.isPassageFigure && f?.pageFile && Array.isArray(f.boxNorm)) {
        const url = await crop300(f.pageFile, f.boxNorm, `${tag}_q_${figCounter++}.png`);
        if (url) qFigs.push(url);
      }
    }

    const item = {
      id: allocId(),
      section: sec,
      ...(sec === 'KHOA_HOC' ? { subject: raw.subject || 'LY' } : {}),
      ...(raw.passage_id
        ? {
            passage_id: `${tag}_${raw.passage_id}`,
            passage_text:
              (raw.passage_text && String(raw.passage_text).trim()) ||
              passageTextMap.get(raw.passage_id) ||
              '',
            passage_figures: passageFigMap.get(raw.passage_id) || [],
          }
        : {}),
      topic: raw.topic || (sec === 'TOAN' ? 'Dai_so_Day_so_So_hoc' : 'Tong_hop'),
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Trac_nghiem_1_dap_an',
      figures: qFigs,
      content: String(raw.content).trim(),
      options: normalizeOpts(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: '',
      source_pdf: srcLabel,
    };
    item.solution = formatHandbookSolution({ ...item, solution: raw.solution });

    if (sec === 'TOAN') {
      toan.push(item);
      addedToan++;
    } else if (sec === 'DOC_HIEU') {
      docHieu.push(item);
      addedDh++;
    } else {
      khoaHoc.push(item);
      addedKh++;
    }
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');

console.log(
  `BMC+LAB2 Merge Complete -> +TOAN:${addedToan}, +DOC_HIEU:${addedDh}, +KHOA_HOC:${addedKh} | SkippedDups:${skippedDup} | Totals: TOAN=${toan.length}, DOC_HIEU=${docHieu.length}, KHOA_HOC=${khoaHoc.length}, ALL=${toan.length + docHieu.length + khoaHoc.length}`
);
