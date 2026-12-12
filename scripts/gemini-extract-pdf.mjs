import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-gemini');
fs.mkdirSync(IMG_OUT, { recursive: true });

function loadEnv() {
  const env = {};
  const envPath = path.join(ROOT, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx > 0 && !line.trim().startsWith('#')) {
        env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }
  }
  return { ...env, ...process.env };
}

const ENV = loadEnv();
const GEMINI_API_KEY = ENV.GEMINI_API_KEY || ENV.VITE_GEMINI_API_KEY;
const GEMINI_MODEL = ENV.GEMINI_MODEL || 'gemini-flash-latest';

if (!GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY in .env');
  process.exit(1);
}

const SCALE_150 = 150 / 72;
const SCALE_300 = 300 / 72;

async function renderPageCanvas(doc, pageNum, scale) {
  const page = await doc.getPage(pageNum);
  const vp = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

async function callGeminiOnPages(pageImages, sourceLabel) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  const parts = [
    {
      text: `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy TSA (ĐHBK Hà Nội).
Hãy đọc các trang ảnh đính kèm (từ nguồn: ${sourceLabel}) và trích xuất TẤT CẢ các câu hỏi hoàn chỉnh có mặt trên các trang này thành JSON array hợp lệ.

QUY TẮC BẮT BUỘC:
1. Chỉ trả về JSON array thuần (không markdown fence). Nếu trang chỉ là bìa hoặc không có câu hỏi hoàn chỉnh, trả về [].
2. Giữ nguyên 100% nội dung câu hỏi, bảng số liệu (Markdown table), công thức toán/khoa học bằng LaTeX ($...$). Lọc bỏ watermark, header/footer, số trang, khẩu hiệu động viên.
3. Mỗi phần tử trong JSON array có cấu trúc:
{
  "section": "TOAN" | "DOC_HIEU" | "KHOA_HOC",
  "subject": "LY" | "HOA" | "SINH" | null,
  "topic": "string",
  "difficulty": "M1" | "M2" | "M3",
  "question_type": "Trac_nghiem_1_dap_an" | "Chon_nhieu_dap_an" | "Dung_Sai_4_y" | "Keo_tha" | "Dien_dap_an_ngan",
  "passage_id": "string or null",
  "passage_text": "toàn văn ngữ liệu nếu có (chỉ ghi ở câu đầu của passage_id, các câu sau để chuỗi rỗng)",
  "content": "đề bài chi tiết (nếu Keo_tha dùng [[blank_1]], [[blank_2]]...)",
  "options": [{"id":"A","text":"..."}, ...] | null,
  "statements": [{"id":"a","text":"...","correct":true/false}, ...] | null,
  "wordBank": ["..."] | null,
  "blanks": [{"id":"blank_1","correctWord":"..."}] | null,
  "answer": "A" | ["A","C"] | {"a":true,"b":false} | "đáp án ngắn" | "CHUA_CO_DAP_AN",
  "solution": "lời giải chi tiết chuẩn LaTeX (nếu đề có lời giải/đáp án; nếu không có thì giải thích ngắn gọn hoặc ghi rõ chưa có đáp án gốc)",
  "figures": [{"pageNumber": 1, "box_2d": [ymin, xmin, ymax, xmax], "isPassageFigure": false}]
}
4. QUY TẮC HÌNH ẢNH: Chỉ gắn "figures" nếu có hình vẽ, đồ thị, sơ đồ, bảng ảnh thực sự (tọa độ box_2d theo chuẩn 0..1000: [ymin, xmin, ymax, xmax] ôm sát vùng hình vẽ, KHÔNG chụp cả trang chữ). Nếu hình thuộc ngữ liệu chung của bài đọc/thí nghiệm, đặt "isPassageFigure": true và chỉ gắn ở câu đầu tiên của passage_id đó.`,
    },
  ];

  for (const { pageNum, base64 } of pageImages) {
    parts.push({ text: `--- Trang ${pageNum} ---` });
    parts.push({
      inlineData: {
        mimeType: 'image/png',
        data: base64,
      },
    });
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(90000),
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      });

      if (res.status === 429 || res.status === 503 || res.status === 500) {
        const err = await res.text();
        lastErr = new Error(`Gemini HTTP ${res.status}: ${err.slice(0, 200)}`);
        await new Promise((r) => setTimeout(r, attempt * 4000));
        continue;
      }

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Gemini HTTP ${res.status}: ${err.slice(0, 300)}`);
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '[]';
      const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        const repaired = cleaned.replace(/\\(?!["\\/bfnrtu]|u[0-9a-fA-F]{4})/g, '\\\\');
        parsed = JSON.parse(repaired);
      }
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
  throw lastErr;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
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
          : 'Đối chiếu dữ kiện gốc và loại trừ đáp án nhiễu.';
  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${secLabel} · ${item.topic || 'Tổng hợp'} · **${lvlDesc}**.\n**2. Dữ kiện & Bẫy cần lưu ý:** ${trap}`;
  return `${header}\n**3. Các bước suy luận chi tiết:**\n${raw || 'Đối chiếu dữ kiện đề bài và áp dụng phương pháp giải chuẩn TSA.'}`;
}

async function processPdf(pdfPath, sourceLabel, tag) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  console.log(`Processing ${sourceLabel} (${doc.numPages} pages) with ${GEMINI_MODEL}...`);

  const extracted = [];
  const BATCH = 2;
  for (let start = 1; start <= doc.numPages; start += BATCH) {
    const end = Math.min(doc.numPages, start + BATCH - 1);
    const pageImages = [];
    for (let p = start; p <= end; p++) {
      const c150 = await renderPageCanvas(doc, p, SCALE_150);
      pageImages.push({ pageNum: p, base64: c150.toBuffer('image/png').toString('base64') });
    }
    try {
      const items = await callGeminiOnPages(pageImages, sourceLabel);
      console.log(`  Pages ${start}-${end}: extracted ${items.length} questions`);
      extracted.push(...items);
    } catch (err) {
      console.error(`  Pages ${start}-${end} error:`, err.message);
    }
  }

  // Crop 300-DPI figures with +20px padding
  const cache300 = new Map();
  let figCounter = 1;
  async function crop300(pageNum, box2d, outName) {
    if (!pageNum || pageNum < 1 || pageNum > doc.numPages || !Array.isArray(box2d) || box2d.length !== 4) {
      return null;
    }
    let full = cache300.get(pageNum);
    if (!full) {
      full = await renderPageCanvas(doc, pageNum, SCALE_300);
      cache300.set(pageNum, full);
    }
    const [ymin, xmin, ymax, xmax] = box2d.map(Number);
    if ([ymin, xmin, ymax, xmax].some((v) => Number.isNaN(v))) return null;
    // Skip full-page captures (>85% width and >85% height)
    if (xmax - xmin > 850 && ymax - ymin > 850) return null;

    const pad = 20;
    const x1 = Math.max(0, Math.floor((xmin / 1000) * full.width) - pad);
    const y1 = Math.max(0, Math.floor((ymin / 1000) * full.height) - pad);
    const x2 = Math.min(full.width, Math.ceil((xmax / 1000) * full.width) + pad);
    const y2 = Math.min(full.height, Math.ceil((ymax / 1000) * full.height) + pad);
    const w = Math.max(10, x2 - x1);
    const h = Math.max(10, y2 - y1);

    const crop = createCanvas(w, h);
    crop.getContext('2d').drawImage(full, x1, y1, w, h, 0, 0, w, h);
    fs.writeFileSync(path.join(IMG_OUT, outName), crop.toBuffer('image/png'));
    return `/exam-images/tsa-gemini/${outName}`;
  }

  const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => q.source_pdf !== sourceLabel);
  const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter((q) => q.source_pdf !== sourceLabel);
  const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => q.source_pdf !== sourceLabel);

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

  const passageTextMap = new Map();
  const passageFigMap = new Map();

  for (const raw of extracted) {
    if (raw.passage_id && raw.passage_text && String(raw.passage_text).trim()) {
      passageTextMap.set(raw.passage_id, String(raw.passage_text).trim());
    }
    for (const f of raw.figures || []) {
      if (f?.isPassageFigure && raw.passage_id) {
        const url = await crop300(f.pageNumber, f.box_2d, `${tag}_p_${figCounter++}.png`);
        if (url) {
          if (!passageFigMap.has(raw.passage_id)) passageFigMap.set(raw.passage_id, []);
          passageFigMap.get(raw.passage_id).push(url);
        }
      }
    }
  }

  let addedToan = 0, addedDh = 0, addedKh = 0, skippedDup = 0;
  for (const raw of extracted) {
    if (!raw.content || !String(raw.content).trim()) continue;
    const normKey = String(raw.content).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
    if (normKey.length > 20 && seenContent.has(normKey)) {
      skippedDup++;
      continue;
    }
    if (normKey.length > 20) seenContent.add(normKey);
    const sec = raw.section === 'DOC_HIEU' ? 'DOC_HIEU' : raw.section === 'KHOA_HOC' ? 'KHOA_HOC' : 'TOAN';
    const qFigs = [];
    for (const f of raw.figures || []) {
      if (!f?.isPassageFigure) {
        const url = await crop300(f.pageNumber, f.box_2d, `${tag}_q_${figCounter++}.png`);
        if (url) qFigs.push(url);
      }
    }

    const opts =
      raw.question_type === 'Dung_Sai_4_y' && Array.isArray(raw.statements)
        ? raw.statements
        : raw.question_type === 'Keo_tha'
          ? { wordBank: raw.wordBank || [], blanks: raw.blanks || [] }
          : Array.isArray(raw.options)
            ? raw.options
            : null;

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
      topic: raw.topic || 'Tong_hop',
      difficulty: raw.difficulty || 'M2',
      question_type: raw.question_type || 'Trac_nghiem_1_dap_an',
      figures: qFigs,
      content: String(raw.content).trim(),
      options: opts,
      answer: raw.answer ?? 'CHUA_CO_DAP_AN',
      format_note: '',
      solution: '',
      source_pdf: sourceLabel,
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

  fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
  fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
  fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
  console.log(`Merged ${sourceLabel} -> +TOAN:${addedToan}, +DOC_HIEU:${addedDh}, +KHOA_HOC:${addedKh}`);
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/gemini-extract-pdf.mjs <pdfPath> [sourceLabel] [tag]');
  process.exit(1);
}

const pdfPath = path.resolve(ROOT, args[0]);
const sourceLabel = args[1] || path.basename(pdfPath, '.pdf');
const tag = args[2] || path.basename(pdfPath, '.pdf').replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase();
await processPdf(pdfPath, sourceLabel, tag);
