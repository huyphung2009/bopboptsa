import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const HANDBOOK_PDF =
  'c:\\Users\\HTPC\\Downloads\\CẨM NANG ĐÁNH GIÁ TƯ DUY BÁCH KHOA HÀ NỘI.pdf';
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-camnang');
fs.mkdirSync(IMG_OUT, { recursive: true });

const SCALE_300 = 300 / 72;
const pageCache = new Map();
let handbookDoc = null;

async function getHandbookDoc() {
  if (!handbookDoc) {
    const data = new Uint8Array(fs.readFileSync(HANDBOOK_PDF));
    handbookDoc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  }
  return handbookDoc;
}

function parsePageNum(pageFile) {
  const m = String(pageFile || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

async function cropFigure300Dpi(pageFile, boxNorm, outName) {
  const outPath = path.join(IMG_OUT, outName);
  const pageNum = parsePageNum(pageFile);
  if (!pageNum) return null;

  const doc = await getHandbookDoc();
  if (pageNum < 1 || pageNum > doc.numPages) return null;

  let fullCanvas = pageCache.get(pageNum);
  if (!fullCanvas) {
    const page = await doc.getPage(pageNum);
    const vp = page.getViewport({ scale: SCALE_300 });
    fullCanvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = fullCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pageCache.set(pageNum, fullCanvas);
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
  fs.writeFileSync(outPath, crop.toBuffer('image/png'));
  return `/exam-images/tsa-camnang/${outName}`;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

// Keep non-handbook items for idempotent re-run
const isHandbookItem = (q) => String(q.source_pdf || '').includes('Cẩm nang TSA');

const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => !isHandbookItem(q));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter((q) => !isHandbookItem(q));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => !isHandbookItem(q));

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

  const secLabel =
    item.section === 'TOAN'
      ? 'Tư duy Toán học'
      : item.section === 'DOC_HIEU'
        ? 'Tư duy Đọc hiểu'
        : 'Tư duy Khoa học';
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
            ? 'Đối chiếu ngữ cảnh và logic trước-sau ngay tại vị trí ô trống.'
            : 'Đối chiếu dữ kiện gốc và loại trừ các phương án nhiễu.';

  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${secLabel} · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** ${trap}`;
  const ansStr = Array.isArray(item.answer)
    ? item.answer.join(', ')
    : typeof item.answer === 'object' && item.answer !== null
      ? JSON.stringify(item.answer)
      : String(item.answer || 'CHUA_CO_DAP_AN');

  if (!raw || raw.length < 15) {
    return `${header}\n**3. Các bước suy luận chi tiết:** Áp dụng kiến thức chuẩn TSA và đối chiếu trực tiếp dữ kiện đề bài.\n**4. Kết luận:** Đáp án chuẩn là **${ansStr}**.`;
  }
  return `${header}\n**3. Các bước suy luận chi tiết:**\n${raw}`;
}

let figIdx = 1;

// 1. Merge Toán (1.2 + 1.4)
for (const [fname, srcLabel] of [
  ['hb_toan_12.json', 'Cẩm nang TSA - Phần 1.2 Đề minh họa Toán'],
  ['hb_toan_14.json', 'Cẩm nang TSA - Phần 1.4 Đề ôn luyện Toán'],
]) {
  const items = loadJson(path.join(SCRATCH, fname));
  for (const raw of items) {
    const figures = [];
    const figList = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of figList) {
      if (f?.pageFile && Array.isArray(f.boxNorm)) {
        const url = await cropFigure300Dpi(f.pageFile, f.boxNorm, `hb_toan_${figIdx++}.png`);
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
      source_pdf: srcLabel,
    };
    item.solution = formatHandbookSolution(item);
    toan.push(item);
  }
}

// 2. Merge Đọc hiểu (2.2 + 2.3)
for (const [fname, srcLabel] of [
  ['hb_dh_22.json', 'Cẩm nang TSA - Phần 2.2 Đề minh họa Đọc hiểu'],
  ['hb_dh_23.json', 'Cẩm nang TSA - Phần 2.3 Đề ôn luyện Đọc hiểu'],
]) {
  const items = loadJson(path.join(SCRATCH, fname));
  const pMap = new Map();
  for (const r of items) {
    if (r.passage_id && r.passage_text && r.passage_text.trim()) {
      pMap.set(r.passage_id, r.passage_text.trim());
    }
  }
  for (const raw of items) {
    const item = {
      id: allocId(),
      section: 'DOC_HIEU',
      passage_id: raw.passage_id,
      passage_text: (raw.passage_text && raw.passage_text.trim()) || pMap.get(raw.passage_id) || '',
      topic: raw.topic || 'Chi_tiet',
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Trac_nghiem_1_dap_an',
      content: raw.content,
      options: normalizeInteractiveOptions(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: raw.solution || '',
      source_pdf: srcLabel,
    };
    item.solution = formatHandbookSolution(item);
    docHieu.push(item);
  }
}

// 3. Merge Khoa học (3.2a + 3.2b1 + 3.2b2 + 3.4_01 + 3.4)
for (const [fname, srcLabel] of [
  ['hb_kh_32a.json', 'Cẩm nang TSA - Phần 3.2 Đề minh họa Khoa học'],
  ['hb_kh_32b1.json', 'Cẩm nang TSA - Phần 3.2 Đề minh họa Khoa học'],
  ['hb_kh_32b2.json', 'Cẩm nang TSA - Phần 3.2 Đề minh họa Khoa học'],
  ['hb_kh_34_01.json', 'Cẩm nang TSA - Phần 3.4 Đề ôn luyện Khoa học'],
  ['hb_kh_34.json', 'Cẩm nang TSA - Phần 3.4 Đề ôn luyện Khoa học'],
]) {
  const items = loadJson(path.join(SCRATCH, fname));
  const pMap = new Map();
  const pFigMap = new Map();

  for (const r of items) {
    if (r.passage_id && r.passage_text && r.passage_text.trim()) {
      pMap.set(r.passage_id, r.passage_text.trim());
    }
    const fl = Array.isArray(r.figures) ? r.figures : r.figure ? [r.figure] : [];
    for (const f of fl) {
      if (f?.pageFile && Array.isArray(f.boxNorm) && f.isPassageFigure !== false) {
        if (!pFigMap.has(r.passage_id)) pFigMap.set(r.passage_id, []);
        const url = await cropFigure300Dpi(f.pageFile, f.boxNorm, `hb_kh_p_${figIdx++}.png`);
        if (url) pFigMap.get(r.passage_id).push(url);
      }
    }
  }

  for (const raw of items) {
    const qFigs = [];
    const fl = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    for (const f of fl) {
      if (f?.pageFile && Array.isArray(f.boxNorm) && f.isPassageFigure === false) {
        const url = await cropFigure300Dpi(f.pageFile, f.boxNorm, `hb_kh_q_${figIdx++}.png`);
        if (url) qFigs.push(url);
      }
    }
    const pFigs = pFigMap.get(raw.passage_id) || [];
    const item = {
      id: allocId(),
      section: 'KHOA_HOC',
      subject: raw.subject || 'LY',
      passage_id: raw.passage_id,
      passage_text: (raw.passage_text && raw.passage_text.trim()) || pMap.get(raw.passage_id) || '',
      passage_figures: pFigs,
      figures: qFigs, // Strictly question-only figures; NEVER duplicate passage figures
      topic: raw.topic || 'Thi_nghiem_Nghien_cuu',
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Trac_nghiem_1_dap_an',
      content: raw.content,
      options: normalizeInteractiveOptions(raw),
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: raw.format_note || '',
      solution: raw.solution || '',
      source_pdf: srcLabel,
    };
    item.solution = formatHandbookSolution(item);
    khoaHoc.push(item);
  }
}

// 4. Enrich any existing questions in all 3 banks that lack structured solutions
for (const arr of [toan, docHieu, khoaHoc]) {
  for (const q of arr) {
    if (!q.solution || q.solution.trim().length < 40) {
      q.solution = formatHandbookSolution(q);
    }
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');

console.log(
  `Handbook Merge Complete -> TOAN:${toan.length} | DOC_HIEU:${docHieu.length} | KHOA_HOC:${khoaHoc.length} | TOTAL:${toan.length + docHieu.length + khoaHoc.length}`
);

// 5. Build a ready-to-take 100-question Handbook Exam JSON (public/exams/tsa-cam-nang-chuan.json)
function mapToWebQuestion(q, secId, secTitle, passageId) {
  const qType =
    q.question_type === 'Chon_nhieu_dap_an'
      ? 'multiple_choice_multi'
      : q.question_type === 'Dung_Sai_4_y'
        ? 'true_false'
        : q.question_type === 'Keo_tha'
          ? 'drag_drop'
          : q.question_type === 'Dien_dap_an_ngan'
            ? 'short_answer'
            : 'single_choice';

  const base = {
    id: String(q.id),
    type: qType,
    section: secTitle,
    sectionId: secId,
    ...(passageId ? { passageId } : {}),
    prompt: q.content,
    images: Array.isArray(q.figures) ? q.figures : [],
    explanation: q.solution || '',
    points: 1,
  };

  if (qType === 'single_choice' || qType === 'multiple_choice_multi') {
    base.options = Array.isArray(q.options)
      ? q.options.map((o, i) =>
          typeof o === 'string'
            ? { id: ['A', 'B', 'C', 'D', 'E', 'F'][i] || String(i + 1), text: o }
            : { id: o.id || ['A', 'B', 'C', 'D', 'E', 'F'][i], text: o.text || '' }
        )
      : [];
    if (qType === 'single_choice') {
      base.correctOption = String(q.answer || 'A').trim();
    } else {
      base.correctAnswers = Array.isArray(q.answer)
        ? q.answer.map((x) => String(x).trim())
        : String(q.answer || '')
            .split(/[,;\s]+/)
            .map((s) => s.trim())
            .filter(Boolean);
    }
  } else if (qType === 'true_false') {
    const stmts = Array.isArray(q.options) ? q.options : [];
    const ansObj = typeof q.answer === 'object' && q.answer !== null ? q.answer : {};
    base.statements = stmts.map((s, i) => {
      const sid = s.id || ['a', 'b', 'c', 'd'][i] || String(i + 1);
      return {
        id: sid,
        text: s.text || String(s),
        correct: Boolean(s.correct ?? ansObj[sid] ?? false),
      };
    });
  } else if (qType === 'drag_drop') {
    const wb = q.options?.wordBank || [];
    const bl = q.options?.blanks || [];
    base.wordBank = wb;
    base.blanks = bl.map((b, i) => ({
      id: b.id || `blank_${i + 1}`,
      correctWord: b.correctWord || '',
    }));
  } else if (qType === 'short_answer') {
    base.correctAnswers = Array.isArray(q.answer)
      ? q.answer.map(String)
      : String(q.answer || '')
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean);
  }

  return base;
}

const hbToan = toan.filter((q) => isHandbookItem(q)).slice(0, 40);
const hbDh = docHieu.filter((q) => String(q.source_pdf).includes('2.3')).slice(0, 20);
const hbKh = khoaHoc.filter((q) => isHandbookItem(q)).slice(0, 40);

const passages = [];
const seenPassages = new Set();

function ensurePassage(q, secId, secTitle) {
  if (!q.passage_id) return undefined;
  const pid = `hb-${q.passage_id}`;
  if (!seenPassages.has(pid)) {
    seenPassages.add(pid);
    passages.push({
      id: pid,
      title: `Ngữ liệu ${q.passage_id}`,
      section: secTitle,
      sectionId: secId,
      content: q.passage_text || '',
      images: Array.isArray(q.passage_figures) ? q.passage_figures : [],
    });
  }
  return pid;
}

const examQuestions = [
  ...hbToan.map((q) => mapToWebQuestion(q, 'sec-math', 'Phần 1: Tư duy Toán học', undefined)),
  ...hbDh.map((q) => {
    const pid = ensurePassage(q, 'sec-reading', 'Phần 2: Tư duy Đọc hiểu');
    return mapToWebQuestion(q, 'sec-reading', 'Phần 2: Tư duy Đọc hiểu', pid);
  }),
  ...hbKh.map((q) => {
    const pid = ensurePassage(q, 'sec-science', 'Phần 3: Tư duy Khoa học');
    return mapToWebQuestion(q, 'sec-science', 'Phần 3: Tư duy Khoa học', pid);
  }),
];

const handbookExam = {
  id: 'tsa-cam-nang-chuan',
  title: 'Đề luyện tập chuẩn Cẩm nang TSA ĐHBK Hà Nội (100 câu)',
  description:
    'Bộ 100 câu hỏi chuẩn trích xuất trực tiếp từ Cẩm nang Đánh giá tư duy ĐHBK Hà Nội (40 Toán + 20 Đọc hiểu + 40 Khoa học), kèm hình 300 DPI và lời giải 4 bước.',
  exam_type: 'TSA',
  duration_minutes: 150,
  is_sample: false,
  sections: [
    { id: 'sec-math', title: 'Phần 1: Tư duy Toán học', duration_minutes: 60, max_score: 40 },
    { id: 'sec-reading', title: 'Phần 2: Tư duy Đọc hiểu', duration_minutes: 30, max_score: 20 },
    { id: 'sec-science', title: 'Phần 3: Tư duy Khoa học', duration_minutes: 60, max_score: 40 },
  ],
  passages,
  questions: examQuestions,
  created_at: new Date().toISOString(),
};

fs.writeFileSync(
  path.join(ROOT, 'public', 'exams', 'tsa-cam-nang-chuan.json'),
  JSON.stringify(handbookExam, null, 2),
  'utf8'
);

const manifestPath = path.join(ROOT, 'public', 'exams', 'manifest.json');
const manifest = loadJson(manifestPath).filter((m) => m.id !== 'tsa-cam-nang-chuan');
manifest.unshift({
  id: handbookExam.id,
  title: handbookExam.title,
  file: '/exams/tsa-cam-nang-chuan.json',
  exam_type: 'TSA',
  duration_minutes: 150,
  question_count: examQuestions.length,
  created_at: handbookExam.created_at,
});
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
console.log('Published public/exams/tsa-cam-nang-chuan.json:', examQuestions.length, 'questions,', passages.length, 'passages.');
