#!/usr/bin/env node
/**
 * 100% Automated PDF -> TSA Standard JSON & 300-DPI Image Cropper Pipeline
 *
 * Usage:
 *   node scripts/pdf-to-tsa.mjs <path-to-pdf> [--id <exam_id>] [--title "<title>"] [--gemini-key <key>] [--no-supabase]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const TARGET_DPI = 300;
const PDF_SCALE = TARGET_DPI / 72; // 4.1666667x for crisp 300 DPI
const CROP_PADDING_PX = 20; // Mandatory >=20px safety padding around all detected figures

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const EXAMS_DIR = path.join(PUBLIC_DIR, 'exams');
const IMAGES_DIR = path.join(PUBLIC_DIR, 'exam-images');
const MANIFEST_PATH = path.join(EXAMS_DIR, 'manifest.json');

// Ensure pdfjs worker is configured for Node
const workerPath = path.join(ROOT_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');
if (fs.existsSync(workerPath)) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
}

class NodeCanvasFactory {
  create(width, height) {
    const canvas = createCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
    const context = canvas.getContext('2d');
    return { canvas, context };
  }
  reset(canvasAndContext, width, height) {
    canvasAndContext.canvas.width = Math.max(1, Math.ceil(width));
    canvasAndContext.canvas.height = Math.max(1, Math.ceil(height));
  }
  destroy(canvasAndContext) {
    canvasAndContext.canvas.width = 0;
    canvasAndContext.canvas.height = 0;
  }
}

export function loadEnvFile(envPath = path.join(ROOT_DIR, '.env')) {
  const env = { ...process.env };
  if (!fs.existsSync(envPath)) return env;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx < 0) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    let v = trimmed.slice(eqIdx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!env[k]) env[k] = v;
  }
  return env;
}

function slugify(input) {
  return String(input || 'tsa-exam')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'tsa-exam';
}

/**
 * Render a single PDF page to a 300-DPI PNG canvas.
 */
export async function renderPage300Dpi(page) {
  const viewport = page.getViewport({ scale: PDF_SCALE });
  const factory = new NodeCanvasFactory();
  const { canvas, context } = factory.create(viewport.width, viewport.height);

  // Fill white background so transparent PDFs don't turn black
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: context,
    viewport,
    canvasFactory: factory,
  }).promise;

  return { canvas, width: canvas.width, height: canvas.height, viewport };
}

/**
 * Crop a region from a 300-DPI page canvas using normalized [ymin, xmin, ymax, xmax] (0..1000)
 * and ALWAYS add CROP_PADDING_PX (20px) safety margin on all 4 sides.
 */
export function cropNormalizedBoxWithPadding(canvas, box2d, paddingPx = CROP_PADDING_PX) {
  const [ymin, xmin, ymax, xmax] = box2d;
  const w = canvas.width;
  const h = canvas.height;

  const rawLeft = Math.floor((Math.max(0, Math.min(1000, xmin)) / 1000) * w);
  const rawTop = Math.floor((Math.max(0, Math.min(1000, ymin)) / 1000) * h);
  const rawRight = Math.ceil((Math.max(0, Math.min(1000, xmax)) / 1000) * w);
  const rawBottom = Math.ceil((Math.max(0, Math.min(1000, ymax)) / 1000) * h);

  const left = Math.max(0, rawLeft - paddingPx);
  const top = Math.max(0, rawTop - paddingPx);
  const right = Math.min(w, rawRight + paddingPx);
  const bottom = Math.min(h, rawBottom + paddingPx);

  const cropW = Math.max(1, right - left);
  const cropH = Math.max(1, bottom - top);

  const out = createCanvas(cropW, cropH);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cropW, cropH);
  ctx.drawImage(canvas, left, top, cropW, cropH, 0, 0, cropW, cropH);

  return out.toBuffer('image/png');
}

/**
 * Local fallback: detect embedded image & non-header/non-footer graphic bounding boxes
 * from PDF operator list, returning normalized [ymin, xmin, ymax, xmax] (0..1000).
 */
async function detectLocalGraphicBoxes(page) {
  const viewport = page.getViewport({ scale: 1.0 });
  const pw = viewport.width;
  const ph = viewport.height;
  const opList = await page.getOperatorList();
  const OPS = pdfjsLib.OPS;

  const multiplyMatrix = (m1, m2) => [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];

  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const rawBoxes = [];

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];
    if (fn === OPS.save) {
      stack.push([...ctm]);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === OPS.transform && Array.isArray(args) && args.length === 6) {
      ctm = multiplyMatrix(ctm, args);
    } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      // Unit square [0,0]..[1,1] transformed by CTM, then converted to viewport coords
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([x, y]) => {
        const px = ctm[0] * x + ctm[2] * y + ctm[4];
        const py = ctm[1] * x + ctm[3] * y + ctm[5];
        return viewport.convertToViewportPoint(px, py);
      });
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const xmin = (Math.min(...xs) / pw) * 1000;
      const xmax = (Math.max(...xs) / pw) * 1000;
      const ymin = (Math.min(...ys) / ph) * 1000;
      const ymax = (Math.max(...ys) / ph) * 1000;
      const bw = xmax - xmin;
      const bh = ymax - ymin;
      // Ignore tiny icons (like the red "A Câu" badge) and page header/footer banners
      if (bw > 60 && bh > 45 && ymin > 70 && ymax < 935) {
        rawBoxes.push([ymin, xmin, ymax, xmax]);
      }
    }
  }

  return rawBoxes;
}

/**
 * Call Gemini Vision / PDF API to extract TSA JSON + exact bounding boxes.
 */
async function extractWithGemini(pdfBytes, geminiKey, model = 'gemini-flash-latest') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const pdfBase64 = Buffer.from(pdfBytes).toString('base64');

  const prompt = `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy TSA (Đại học Bách khoa Hà Nội).
Hãy đọc toàn bộ file PDF đính kèm và chuyển đổi CHÍNH XÁC 100% thành JSON chuẩn TSA của hệ thống với đủ 3 phần và 5 dạng câu hỏi:

YÊU CẦU BẮT BUỘC:
1. Chỉ trả về JSON thuần hợp lệ (không markdown code fence, không giải thích).
2. GIỮ NGUYÊN 100% NỘI DUNG GỐC: không tóm tắt, không sửa chữ của ngữ liệu bài đọc hay đề bài.
3. Toàn bộ công thức toán/lý/hóa chuyển sang LaTeX ($...$ nội dòng, $$...$$ khối).
4. Toàn bộ bảng biểu chuyển sang HTML Table (<table><tr><th>...</th><td>...</td></tr></table>) hoặc Markdown Table chuẩn, không vỡ cột.
5. Mọi hình vẽ, đồ thị, sơ đồ thí nghiệm, cấu tạo hóa học, bảng biến thiên phải trả về "extracted_crops": [{"page": <1-based>, "box_2d": [ymin, xmin, ymax, xmax], "caption": "..."}] với tọa độ 0..1000 bao trọn hình + chú thích/trục tọa độ.
6. Schema bắt buộc:
{
  "exam_id": "string",
  "title": "string",
  "total_duration_minutes": 150,
  "sections": [
    {
      "section_id": "MATH_THINKING" | "READING_COMP" | "SCIENTIFIC_THINKING",
      "section_name": "Phần 1: Tư duy Toán học" | "Phần 2: Tư duy Đọc hiểu" | "Phần 3: Tư duy Khoa học",
      "duration_minutes": 60 | 30 | 60,
      "passages": [
        {
          "passage_id": "string",
          "title": "string",
          "content": "string",
          "extracted_crops": [{"page": 1, "box_2d": [0,0,100,100], "caption": "..."}]
        }
      ],
      "questions": [
        {
          "question_id": "M01",
          "passage_id": "string | null",
          "question_type": "single_choice" | "multiple_choice" | "true_false" | "drag_and_drop" | "short_answer",
          "content": "string (dùng [blank_1], [blank_2]... cho drag_and_drop)",
          "extracted_crops": [{"page": 1, "box_2d": [0,0,100,100], "caption": "..."}],
          "options": [{"id": "A", "text": "..."}],
          "sub_items": [{"id": "a", "text": "...", "correct_answer": true}],
          "drag_pool": ["..."],
          "correct_answer": "A" | ["A","C"] | {"blank_1":"..."} | "42",
          "accepted_answers": ["42"],
          "explanation": "string"
        }
      ]
    }
  ]
}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inline_data: { mime_type: 'application/pdf', data: pdfBase64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 65536,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API lỗi (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Local PDF text + layout parser fallback when no Gemini API key is configured.
 * Extracts text per page + detects embedded graphic regions at 300 DPI.
 */
async function extractLocallyFromPdf(pdfDoc, fallbackTitle) {
  const numPages = pdfDoc.numPages;
  const pageTexts = [];
  const pageBoxes = new Map();

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const lines = textContent.items.map((item) => item.str).join(' ');
    pageTexts.push({ page: p, text: lines });
    const boxes = await detectLocalGraphicBoxes(page);
    if (boxes.length > 0) {
      pageBoxes.set(p, boxes);
    }
  }

  const fullText = pageTexts.map((p) => p.text).join('\n');
  const questions = [];
  const qRegex = /(?:Câu|Question)\s+(\d+)\s*[:.]\s*([\s\S]*?)(?=(?:Câu|Question)\s+\d+\s*[:.]|$)/gi;
  let match;
  let idx = 0;
  while ((match = qRegex.exec(fullText)) !== null) {
    idx++;
    const content = match[2].trim();
    if (!content) continue;
    questions.push({
      question_id: `Q${String(idx).padStart(2, '0')}`,
      passage_id: null,
      question_type: 'short_answer',
      content,
      correct_answer: '',
      accepted_answers: [],
      explanation: 'Trích xuất cục bộ từ PDF.',
    });
  }

  return {
    exam_id: slugify(fallbackTitle),
    title: fallbackTitle,
    total_duration_minutes: 150,
    sections: [
      {
        section_id: 'MATH_THINKING',
        section_name: 'Phần 1: Tư duy Toán học',
        duration_minutes: 60,
        passages: [],
        questions: questions.length > 0 ? questions : [
          {
            question_id: 'M01',
            passage_id: null,
            question_type: 'short_answer',
            content: 'Không tìm thấy câu hỏi tự động — vui lòng cấu hình GEMINI_API_KEY trong .env để bóc tách AI đầy đủ.',
            correct_answer: '',
            accepted_answers: [],
          },
        ],
      },
    ],
  };
}

/**
 * Process all extracted_crops in a TSA JSON exam: render needed pages at 300 DPI,
 * crop with +20px padding, save to public/exam-images/<examId>/, and attach `images` URLs.
 */
export async function processAndSaveTsaExam({
  tsaJson,
  pdfBytes,
  examId,
  skipSupabase = false,
}) {
  const env = loadEnvFile();
  const safeId = slugify(examId || tsaJson.exam_id || tsaJson.title || `tsa-${Date.now()}`);
  tsaJson.exam_id = tsaJson.exam_id || safeId;

  fs.mkdirSync(EXAMS_DIR, { recursive: true });
  const examImgDir = path.join(IMAGES_DIR, safeId);
  fs.mkdirSync(examImgDir, { recursive: true });

  // Load PDF if bytes provided so we can render 300-DPI crops
  let pdfDoc = null;
  const pageCanvasCache = new Map();
  if (pdfBytes) {
    pdfDoc = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes),
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;
  }

  const getPageCanvas = async (pageNum) => {
    if (!pdfDoc) return null;
    if (pageCanvasCache.has(pageNum)) return pageCanvasCache.get(pageNum);
    if (pageNum < 1 || pageNum > pdfDoc.numPages) return null;
    const page = await pdfDoc.getPage(pageNum);
    const rendered = await renderPage300Dpi(page);
    pageCanvasCache.set(pageNum, rendered.canvas);
    return rendered.canvas;
  };

  let cropCounter = 0;
  const materializeCrops = async (item, prefix) => {
    const crops = Array.isArray(item.extracted_crops) ? item.extracted_crops : [];
    const existingImages = Array.isArray(item.images) ? [...item.images] : [];
    if (crops.length === 0 || !pdfDoc) {
      delete item.extracted_crops;
      if (existingImages.length > 0) item.images = existingImages;
      return;
    }

    for (const crop of crops) {
      if (!crop || !Array.isArray(crop.box_2d) || crop.box_2d.length !== 4) continue;
      const pageNum = Number(crop.page) || 1;
      const canvas = await getPageCanvas(pageNum);
      if (!canvas) continue;
      cropCounter++;
      const fileName = `${prefix}-p${pageNum}-fig${cropCounter}.png`;
      const outPath = path.join(examImgDir, fileName);
      const pngBuffer = cropNormalizedBoxWithPadding(canvas, crop.box_2d, CROP_PADDING_PX);
      fs.writeFileSync(outPath, pngBuffer);
      const publicUrl = `/exam-images/${safeId}/${fileName}`;
      if (!existingImages.includes(publicUrl)) {
        existingImages.push(publicUrl);
      }
    }
    delete item.extracted_crops;
    if (existingImages.length > 0) {
      item.images = existingImages;
    }
  };

  for (const sec of tsaJson.sections || []) {
    for (const p of sec.passages || []) {
      await materializeCrops(p, p.passage_id || 'passage');
    }
    for (const q of sec.questions || []) {
      await materializeCrops(q, q.question_id || 'q');
    }
  }

  // Save standardized TSA JSON to public/exams/<safeId>.json
  const jsonFileName = `${safeId}.json`;
  const jsonOutPath = path.join(EXAMS_DIR, jsonFileName);
  fs.writeFileSync(jsonOutPath, JSON.stringify(tsaJson, null, 2), 'utf8');

  // Update public/exams/manifest.json
  let manifest = [];
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
      if (!Array.isArray(manifest)) manifest = [];
    } catch {
      manifest = [];
    }
  }
  const totalQuestions = (tsaJson.sections || []).reduce(
    (sum, s) => sum + (Array.isArray(s.questions) ? s.questions.length : 0),
    0
  );
  const entry = {
    id: safeId,
    exam_id: tsaJson.exam_id,
    title: tsaJson.title,
    file: `/exams/${jsonFileName}`,
    exam_type: 'TSA',
    duration_minutes: Number(tsaJson.total_duration_minutes || 150),
    question_count: totalQuestions,
    created_at: new Date().toISOString(),
  };
  manifest = [entry, ...manifest.filter((m) => m.id !== safeId && m.exam_id !== tsaJson.exam_id)];
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');

  // Attempt Supabase upsert if configured
  let supabaseResult = { attempted: false, ok: false, message: 'Skipped' };
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!skipSupabase && supabaseUrl && supabaseKey) {
    supabaseResult.attempted = true;
    try {
      const dbUuid = crypto
        .createHash('md5')
        .update(safeId)
        .digest('hex')
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-4$3-8$4-$5')
        .slice(0, 36);

      // Upload local /exam-images/... files to Supabase Storage so deployed web (Vercel) can load them too
      const uploadedUrlMap = new Map();
      const uploadImageIfLocal = async (imgUrl) => {
        if (!imgUrl || !imgUrl.startsWith('/exam-images/')) return imgUrl;
        if (uploadedUrlMap.has(imgUrl)) return uploadedUrlMap.get(imgUrl);
        const localFile = path.join(PUBLIC_DIR, imgUrl.replace(/^\//, ''));
        if (!fs.existsSync(localFile)) return imgUrl;
        try {
          const storagePath = imgUrl.replace(/^\/exam-images\//, '');
          const uploadRes = await fetch(
            `${supabaseUrl}/storage/v1/object/exam-images/${storagePath}`,
            {
              method: 'POST',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
                'Content-Type': 'image/png',
                'x-upsert': 'true',
              },
              body: fs.readFileSync(localFile),
            }
          );
          if (uploadRes.ok) {
            const publicStorageUrl = `${supabaseUrl}/storage/v1/object/public/exam-images/${storagePath}`;
            uploadedUrlMap.set(imgUrl, publicStorageUrl);
            return publicStorageUrl;
          }
        } catch {
          // ignore storage upload failure and keep local URL
        }
        return imgUrl;
      };

      const normalizeTypeForDb = (t) => {
        if (t === 'multiple_choice' || t === 'multiple_choice_multi') return 'multiple_choice_multi';
        if (t === 'drag_and_drop' || t === 'drag_drop') return 'drag_drop';
        if (t === 'true_false') return 'true_false';
        if (t === 'short_answer') return 'short_answer';
        return 'single_choice';
      };

      // Flatten passages and questions into exact frontend `Exam` schema for Supabase `exams` table
      const allPassages = [];
      const allQuestions = [];
      const dbSections = [];
      for (const sec of tsaJson.sections || []) {
        dbSections.push({
          id: sec.section_id,
          title: sec.section_name,
          duration_minutes: sec.duration_minutes,
        });
        for (const p of sec.passages || []) {
          const mappedImgs = Array.isArray(p.images)
            ? await Promise.all(p.images.map(uploadImageIfLocal))
            : undefined;
          allPassages.push({
            id: p.passage_id,
            title: p.title,
            section: sec.section_name,
            sectionId: sec.section_id,
            content: p.content,
            ...(mappedImgs && mappedImgs.length > 0 ? { images: mappedImgs } : {}),
          });
        }
        for (const q of sec.questions || []) {
          const qType = normalizeTypeForDb(q.question_type || q.type);
          let prompt = String(q.prompt ?? q.content ?? '');
          if (qType === 'drag_drop') {
            prompt = prompt.replace(/(?<!\[)\[(blank_[a-zA-Z0-9_-]+|b\d+)\](?!\])/g, '[[$1]]');
          }
          const mappedImgs = Array.isArray(q.images)
            ? await Promise.all(q.images.map(uploadImageIfLocal))
            : undefined;

          const statements = Array.isArray(q.statements)
            ? q.statements
            : Array.isArray(q.sub_items)
              ? q.sub_items.map((s, idx) => ({
                  id: String(s.id ?? `s${idx + 1}`),
                  text: String(s.text ?? ''),
                  correct: Boolean(s.correct ?? s.correct_answer),
                }))
              : undefined;

          const blanks = Array.isArray(q.blanks)
            ? q.blanks
            : qType === 'drag_drop' &&
                q.correct_answer &&
                typeof q.correct_answer === 'object' &&
                !Array.isArray(q.correct_answer)
              ? Object.entries(q.correct_answer).map(([id, val]) => ({
                  id,
                  correctWord: String(val ?? ''),
                }))
              : undefined;

          const wordBank = Array.isArray(q.wordBank)
            ? q.wordBank
            : Array.isArray(q.drag_pool)
              ? q.drag_pool
              : undefined;

          const correctAnswers = Array.isArray(q.correctAnswers)
            ? q.correctAnswers
            : Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0
              ? q.accepted_answers
              : Array.isArray(q.correct_answer)
                ? q.correct_answer
                : qType === 'short_answer' && typeof q.correct_answer === 'string'
                  ? [q.correct_answer]
                  : undefined;

          const correctOption =
            q.correctOption ??
            (typeof q.correct_answer === 'string' && qType === 'single_choice'
              ? q.correct_answer
              : undefined);

          allQuestions.push({
            id: q.question_id || q.id,
            type: qType,
            section: sec.section_name,
            sectionId: sec.section_id,
            ...(q.passage_id ? { passageId: q.passage_id } : {}),
            prompt,
            ...(mappedImgs && mappedImgs.length > 0 ? { images: mappedImgs } : {}),
            ...(Array.isArray(q.options) ? { options: q.options } : {}),
            ...(correctOption ? { correctOption } : {}),
            ...(statements ? { statements } : {}),
            ...(wordBank ? { wordBank } : {}),
            ...(blanks ? { blanks } : {}),
            ...(correctAnswers ? { correctAnswers } : {}),
            ...(q.explanation ? { explanation: q.explanation } : {}),
          });
        }
      }

      const rowPayload = {
        id: dbUuid,
        title: tsaJson.title,
        description: `Đề thi TSA chuẩn 3 phần (${totalQuestions} câu · ${tsaJson.total_duration_minutes || 150} phút)`,
        exam_type: 'TSA',
        section: 'Tổng hợp',
        duration_minutes: Number(tsaJson.total_duration_minutes || 150),
        sections: dbSections,
        passages: allPassages,
        questions: allQuestions,
      };

      const res = await fetch(`${supabaseUrl}/rest/v1/exams`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(rowPayload),
      });

      if (res.ok) {
        supabaseResult = { attempted: true, ok: true, id: dbUuid, message: 'Synced to Supabase' };
      } else {
        const txt = await res.text();
        supabaseResult = { attempted: true, ok: false, message: `Supabase HTTP ${res.status}: ${txt.slice(0, 200)}` };
      }
    } catch (err) {
      supabaseResult = { attempted: true, ok: false, message: err.message };
    }
  }

  return {
    examId: safeId,
    jsonPath: jsonOutPath,
    publicJsonUrl: `/exams/${jsonFileName}`,
    imagesCropped: cropCounter,
    totalQuestions,
    supabase: supabaseResult,
  };
}

export async function convertPdfBufferToTsaExam({
  pdfBytes,
  fileName = 'exam.pdf',
  examId,
  title,
  geminiKey,
  skipSupabase = false,
}) {
  const env = loadEnvFile();
  const effectiveGeminiKey = geminiKey || env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY;
  const fallbackTitle = title || path.basename(fileName, path.extname(fileName));

  let tsaJson;
  if (effectiveGeminiKey) {
    tsaJson = await extractWithGemini(pdfBytes, effectiveGeminiKey);
  } else {
    const pdfDoc = await pdfjsLib.getDocument({
      data: new Uint8Array(pdfBytes),
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;
    tsaJson = await extractLocallyFromPdf(pdfDoc, fallbackTitle);
  }

  if (title) tsaJson.title = title;
  return await processAndSaveTsaExam({
    tsaJson,
    pdfBytes,
    examId: examId || tsaJson.exam_id || slugify(fallbackTitle),
    skipSupabase,
  });
}

// CLI Entrypoint
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  const args = process.argv.slice(2);
  const pdfArg = args.find((a) => !a.startsWith('--'));
  if (!pdfArg) {
    console.error('Usage: node scripts/pdf-to-tsa.mjs <path-to-pdf> [--id <id>] [--title "<title>"] [--gemini-key <key>] [--no-supabase]');
    process.exit(1);
  }

  const getFlag = (name) => {
    const idx = args.indexOf(name);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
  };

  const absPdfPath = path.resolve(pdfArg);
  if (!fs.existsSync(absPdfPath)) {
    console.error(`File not found: ${absPdfPath}`);
    process.exit(1);
  }

  const pdfBytes = fs.readFileSync(absPdfPath);
  const result = await convertPdfBufferToTsaExam({
    pdfBytes,
    fileName: path.basename(absPdfPath),
    examId: getFlag('--id'),
    title: getFlag('--title'),
    geminiKey: getFlag('--gemini-key'),
    skipSupabase: args.includes('--no-supabase'),
  });

  console.log(JSON.stringify(result, null, 2));
}
