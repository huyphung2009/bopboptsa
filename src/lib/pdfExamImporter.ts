import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Exam, ExamSection, ExamType, Passage, Question } from '../types/exam';
import { normalizeExamType } from '../utils/examTypes';
import { supabase } from './supabase';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedCrop {
  page: number;
  box_2d: [number, number, number, number];
  caption?: string;
}

const EXAM_IMAGES_BUCKET = 'exam-images';
const PDF_RENDER_SCALE = 2.5;
const CROP_MARGIN_NORM = 20; // 2% of 0..1000 normalized coordinates

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20MB
const LARGE_PDF_BYTES = 1.5 * 1024 * 1024; // 1.5MB
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

function buildGeminiEndpoint(model?: string): string {
  const cleanModel = (model?.trim() || DEFAULT_GEMINI_MODEL).replace(/^models\//, '');
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Không thể đọc dữ liệu file PDF.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Lỗi đọc file PDF từ trình duyệt.'));
    reader.readAsDataURL(file);
  });
}

function buildExtractionPrompt(
  targetExamType: ExamType,
  expectedQuestionCount?: number,
  batchRange?: { start: number; end: number; batchIndex: number; totalBatches: number }
): string {
  const examStructureNote =
    targetExamType === 'VACT'
      ? `\n- ĐÂY LÀ KỲ THI ĐGNL ĐHQG TP.HCM (V-ACT): BẮT BUỘC phân loại vào đúng 3 phần lớn: "Sử dụng ngôn ngữ" (sec-vact-lang, 70p), "Toán học" (sec-vact-math, 40p), "Tư duy khoa học" (sec-vact-science, 40p), tổng duration_minutes = 150.`
      : targetExamType === 'HSA'
        ? `\n- ĐÂY LÀ KỲ THI ĐGNL ĐHQGHN (HSA): Phân loại theo 3 phần ("Toán học & Xử lý số liệu", "Ngôn ngữ - Văn học", "Khoa học / Tiếng Anh"), tổng duration_minutes = 195.`
        : `\n- ĐÂY LÀ KỲ THI ${targetExamType}: Nếu là đề tổng hợp nhiều phần (VD TSA: Tư duy Toán học 60p - Tư duy Đọc hiểu 30p - Tư duy Khoa học 60p), hãy tạo mảng "sections" tương ứng.`;

  const batchRule = batchRange
    ? `\n8. CHẾ ĐỘ BÓC TÁCH THEO LÔ (LÔ ${batchRange.batchIndex}/${batchRange.totalBatches}): CHỈ trích xuất ĐÚNG các câu hỏi từ Câu ${batchRange.start} đến Câu ${batchRange.end} (kèm các ngữ liệu "passages" liên quan đến khoảng câu này). Tuyệt đối KHÔNG trích xuất câu ngoài khoảng ${batchRange.start}–${batchRange.end}.`
    : expectedQuestionCount && expectedQuestionCount > 0
      ? `\n8. ĐỐI CHIẾU SỐ LƯỢNG CÂU BẮT BUỘC: Đề thi này có đúng ${expectedQuestionCount} câu hỏi. Hãy quét kỹ và đối chiếu từng số thứ tự từ câu 1 đến câu ${expectedQuestionCount}, bắt buộc bóc tách ĐẦY ĐỦ đúng ${expectedQuestionCount} câu vào mảng "questions" (tuyệt đối không bỏ sót hoặc dừng sớm).`
      : '';

  return `Bạn là chuyên gia số hóa đề thi Đánh giá tư duy TSA (${targetExamType}) của Đại học Bách khoa Hà Nội.
Hãy quét tuần tự từng trang từ đầu đến cuối file PDF đính kèm và trích xuất CHÍNH XÁC 100% nội dung đề thi thành một đối tượng JSON hợp lệ theo đúng schema dưới đây.

YÊU CẦU BẮT BUỘC:
1. Chỉ trả về JSON thuần hợp lệ (không markdown code fence, không giải thích thừa).
2. Quét tuần tự từng trang từ trang đầu đến trang cuối, KHÔNG được bỏ qua câu hỏi nằm ở vị trí ngắt trang hoặc câu hỏi có hình vẽ/đồ thị/bảng biểu.
   - BẤT CỨ KHI NÀO gặp hình vẽ, đồ thị, biểu đồ, sơ đồ mạch điện, hình học, công thức hóa học dạng hình hoặc bảng số liệu phức tạp trong PDF (ở cả Ngữ liệu lẫn Câu hỏi), BẮT BUỘC phải trả về mảng "extracted_crops" cho đúng ngữ liệu hoặc câu hỏi đó:
     + Mỗi phần tử gồm: { "page": <số trang bắt đầu từ 1>, "box_2d": [ymin, xmin, ymax, xmax], "caption": "Mô tả ngắn" }.
     + Tọa độ "box_2d" chuẩn hóa từ 0 đến 1000 (0 là mép trên/trái, 1000 là mép dưới/phải của trang PDF), phải bao trọn cả hình vẽ lẫn tên trục tọa độ, số liệu và chú thích đi kèm.
     + Nếu một ngữ liệu hoặc một câu hỏi có nhiều hình ảnh, trả về nhiều phần tử trong "extracted_crops".
     + Vẫn giữ nguyên đầy đủ phần chữ của câu hỏi và các đáp án (không được bỏ qua câu).
3. Giữ nguyên toàn bộ công thức Toán, Vật lí, Hóa học dưới dạng LaTeX:
   - Dùng $...$ cho công thức nội dòng (inline).
   - Dùng $$...$$ cho công thức đứng riêng dòng (block).
   - Escape đúng dấu gạch chéo ngược trong JSON (ví dụ: "\\\\frac{a}{b}", "\\\\int_0^1", "\\\\sqrt{x}").
4. Tự động tách các đoạn văn đọc hiểu hoặc ngữ liệu khoa học dùng chung vào mảng "passages" với id "p1", "p2",... và gắn "passageId" tương ứng cho các câu hỏi liên quan. Câu hỏi độc lập hoặc câu Toán không có đoạn văn thì bỏ trống hoặc không gắn "passageId".
5. Nhận diện chính xác 5 dạng câu hỏi vào trường "type":
   - "single_choice": Trắc nghiệm 1 đáp án (A, B, C, D). Cần có "options": [{"id":"A","text":"..."}, ...] và "correctOption": "A".
   - "multiple_choice_multi": Trắc nghiệm nhiều đáp án đúng (Checkbox). Nếu câu hỏi có các cụm từ như "Chọn nhiều đáp án đúng", "Chọn các đáp án đúng", "Chọn 2 đáp án..." hoặc bảng đáp án có từ 2 chữ cái trở lên (VD: "A, C"), hãy gán type là "multiple_choice_multi", kèm "options": [{"id":"A","text":"..."}, ...] và "correctAnswers": ["A", "C"].
   - "true_false": Câu Đúng/Sai nhiều ý. Cần có "statements": [{"id":"s1","text":"...","correct":true}, ...].
   - "drag_drop": Điền từ / Kéo thả chỗ trống. Trong "prompt" đặt placeholder dạng [[b1]], [[b2]]...; cần có "blanks": [{"id":"b1","correctWord":"..."}] và "wordBank": ["...", ...] (bao gồm cả từ đúng và từ nhiễu nếu có).
   - "short_answer": Trả lời ngắn / Điền số. Cần có "correctAnswers": ["..."].
6. Cấu trúc phần thi theo kỳ thi:${examStructureNote}
7. Nếu cuối file PDF có bảng đáp án hoặc hướng dẫn giải, hãy điền chính xác đáp án đúng vào từng câu. Giữ "explanation" thật ngắn gọn (chỉ 1-2 câu cốt lõi nêu cách giải hoặc ý chính) để tiết kiệm token cho việc trích xuất đủ toàn bộ câu hỏi và ngữ liệu. Nếu không có đáp án trong PDF, đặt đáp án mặc định hợp lý và ghi chú ngắn trong "explanation".${batchRule}

SCHEMA JSON MỤC TIÊU:
{
  "title": "Tên đề thi trích xuất từ PDF",
  "description": "Mô tả ngắn gọn nội dung đề thi",
  "exam_type": "${targetExamType}",
  "section": "Tổng hợp" | "Tư duy Toán học" | "Tư duy Đọc hiểu" | "Tư duy Khoa học",
  "duration_minutes": 60,
  "sections": [
    { "id": "sec-1", "title": "Phần 1: Tư duy Toán học", "duration_minutes": 60 }
  ],
  "passages": [
    {
      "id": "p1",
      "section": "Tư duy Đọc hiểu",
      "title": "Tiêu đề ngữ liệu",
      "content": "Nội dung đầy đủ của ngữ liệu...",
      "extracted_crops": [
        { "page": 1, "box_2d": [120, 100, 450, 900], "caption": "Hình minh họa hoặc biểu đồ (nếu có)" }
      ]
    }
  ],
  "questions": [
    {
      "id": "q1",
      "type": "single_choice",
      "section": "Tư duy Toán học",
      "sectionId": "sec-1",
      "prompt": "Nội dung câu hỏi...",
      "extracted_crops": [
        { "page": 2, "box_2d": [200, 150, 520, 820], "caption": "Đồ thị hàm số (nếu có)" }
      ],
      "options": [
        {"id": "A", "text": "..."},
        {"id": "B", "text": "..."},
        {"id": "C", "text": "..."},
        {"id": "D", "text": "..."}
      ],
      "correctOption": "A",
      "explanation": "Lời giải chi tiết...",
      "points": 1
    }
  ]
}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseExtractedCrops(rawCrops: any): ExtractedCrop[] {
  if (!Array.isArray(rawCrops)) return [];
  const valid: ExtractedCrop[] = [];
  for (const item of rawCrops) {
    const page = Number(item?.page);
    const box = item?.box_2d;
    if (
      Number.isFinite(page) &&
      page >= 1 &&
      Array.isArray(box) &&
      box.length === 4 &&
      box.every((n) => Number.isFinite(Number(n)))
    ) {
      const [ymin, xmin, ymax, xmax] = box.map(Number) as [
        number,
        number,
        number,
        number,
      ];
      if (ymax > ymin && xmax > xmin) {
        valid.push({
          page: Math.floor(page),
          box_2d: [ymin, xmin, ymax, xmax],
          caption: item?.caption ? String(item.caption) : undefined,
        });
      }
    }
  }
  return valid;
}

function canvasToWebpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Không thể tạo ảnh WebP từ canvas.'));
        }
      },
      'image/webp',
      0.92
    );
  });
}

async function cropAndUploadPdfImages(params: {
  file: File;
  passageCrops: ExtractedCrop[][];
  questionCrops: ExtractedCrop[][];
  passages: Passage[];
  questions: Question[];
}): Promise<number> {
  const { file, passageCrops, questionCrops, passages, questions } = params;
  const totalCrops =
    passageCrops.reduce((sum, c) => sum + c.length, 0) +
    questionCrops.reduce((sum, c) => sum + c.length, 0);

  if (totalCrops === 0) return 0;

  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pageCanvasCache = new Map<number, HTMLCanvasElement>();

  const getPageCanvas = async (pageNum: number): Promise<HTMLCanvasElement | null> => {
    if (pageNum < 1 || pageNum > pdfDoc.numPages) return null;
    const cached = pageCanvasCache.get(pageNum);
    if (cached) return cached;

    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    pageCanvasCache.set(pageNum, canvas);
    return canvas;
  };

  let uploadedCount = 0;

  const processCropList = async (crops: ExtractedCrop[]): Promise<string[]> => {
    const urls: string[] = [];
    for (const crop of crops) {
      try {
        const pageCanvas = await getPageCanvas(crop.page);
        if (!pageCanvas) continue;

        const [rawYmin, rawXmin, rawYmax, rawXmax] = crop.box_2d;
        const ymin = Math.max(0, Math.min(1000, rawYmin) - CROP_MARGIN_NORM);
        const xmin = Math.max(0, Math.min(1000, rawXmin) - CROP_MARGIN_NORM);
        const ymax = Math.min(1000, Math.max(0, rawYmax) + CROP_MARGIN_NORM);
        const xmax = Math.min(1000, Math.max(0, rawXmax) + CROP_MARGIN_NORM);

        const sx = Math.max(0, Math.floor((xmin / 1000) * pageCanvas.width));
        const sy = Math.max(0, Math.floor((ymin / 1000) * pageCanvas.height));
        const sw = Math.min(
          pageCanvas.width - sx,
          Math.max(1, Math.ceil(((xmax - xmin) / 1000) * pageCanvas.width))
        );
        const sh = Math.min(
          pageCanvas.height - sy,
          Math.max(1, Math.ceil(((ymax - ymin) / 1000) * pageCanvas.height))
        );

        if (sw <= 1 || sh <= 1) continue;

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = sw;
        cropCanvas.height = sh;
        const cropCtx = cropCanvas.getContext('2d');
        if (!cropCtx) continue;

        cropCtx.drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        const blob = await canvasToWebpBlob(cropCanvas);

        const fileName = `pdf-crops/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.webp`;
        const { error: uploadError } = await supabase.storage
          .from(EXAM_IMAGES_BUCKET)
          .upload(fileName, blob, {
            contentType: 'image/webp',
            upsert: false,
          });

        if (uploadError) {
          console.warn('[pdfExamImporter] Upload crop failed:', uploadError.message);
          continue;
        }

        const { data: pubData } = supabase.storage
          .from(EXAM_IMAGES_BUCKET)
          .getPublicUrl(fileName);

        if (pubData?.publicUrl) {
          urls.push(pubData.publicUrl);
          uploadedCount += 1;
        }
      } catch (err) {
        console.warn('[pdfExamImporter] Failed to crop/upload image:', err);
      }
    }
    return urls;
  };

  for (let i = 0; i < passages.length; i += 1) {
    const crops = passageCrops[i] ?? [];
    if (crops.length === 0) continue;
    const urls = await processCropList(crops);
    if (urls.length > 0) {
      passages[i] = {
        ...passages[i],
        images: [...(passages[i].images ?? []), ...urls],
      };
    }
  }

  for (let i = 0; i < questions.length; i += 1) {
    const crops = questionCrops[i] ?? [];
    if (crops.length === 0) continue;
    const urls = await processCropList(crops);
    if (urls.length > 0) {
      questions[i] = {
        ...questions[i],
        images: [...(questions[i].images ?? []), ...urls],
      };
    }
  }

  return uploadedCount;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeQuestion(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  q: any,
  idx: number
): { question: Question; crops: ExtractedCrop[] } {
  const crops = parseExtractedCrops(q?.extracted_crops);
  const type =
    q?.type === 'single_choice' ||
    q?.type === 'multiple_choice_multi' ||
    q?.type === 'true_false' ||
    q?.type === 'drag_drop' ||
    q?.type === 'short_answer'
      ? q.type
      : 'single_choice';

  const rawPassageId = q?.passageId ?? q?.passage_id;
  const rawSectionId = q?.sectionId ?? q?.section_id;

  return {
    crops,
    question: {
      id: String(q?.id || `q_${Date.now().toString(36)}_${idx + 1}`),
      type,
      section: String(q?.section || 'Tư duy Toán học'),
      sectionId: rawSectionId ? String(rawSectionId) : undefined,
      passageId: rawPassageId ? String(rawPassageId) : undefined,
      prompt: String(q?.prompt || ''),
      images: Array.isArray(q?.images) ? q.images.map(String) : undefined,
      options: Array.isArray(q?.options) ? q.options : undefined,
      correctOption: q?.correctOption ? String(q.correctOption) : undefined,
      statements: Array.isArray(q?.statements) ? q.statements : undefined,
      wordBank: Array.isArray(q?.wordBank) ? q.wordBank : undefined,
      blanks: Array.isArray(q?.blanks) ? q.blanks : undefined,
      correctAnswers: Array.isArray(q?.correctAnswers)
        ? q.correctAnswers.map(String)
        : undefined,
      placeholder: q?.placeholder ? String(q.placeholder) : undefined,
      explanation: q?.explanation ? String(q.explanation) : '',
      points: Number(q?.points ?? 1),
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeExtractedExam(raw: any, targetExamType: ExamType): {
  exam: Partial<Exam>;
  passageCrops: ExtractedCrop[][];
  questionCrops: ExtractedCrop[][];
} {
  const sections: ExamSection[] | undefined = Array.isArray(raw?.sections)
    ? raw.sections.map((s: Partial<ExamSection>, idx: number) => ({
        id: String(s.id || `sec-${idx + 1}`),
        title: String(s.title || `Phần ${idx + 1}`),
        duration_minutes: Math.max(5, Number(s.duration_minutes ?? 30)),
      }))
    : undefined;

  const passageCrops: ExtractedCrop[][] = [];
  const passages: Passage[] = Array.isArray(raw?.passages)
    ? raw.passages.map((p: Partial<Passage> & { extracted_crops?: unknown }, idx: number) => {
        passageCrops.push(parseExtractedCrops(p.extracted_crops));
        return {
          id: String(p.id || `p${idx + 1}`),
          section: String(p.section || 'Tư duy Đọc hiểu'),
          title: String(p.title || `Ngữ liệu ${idx + 1}`),
          content: String(p.content || ''),
          images: Array.isArray(p.images) ? p.images.map(String) : undefined,
        };
      })
    : [];

  const questionCrops: ExtractedCrop[][] = [];
  const questions: Question[] = Array.isArray(raw?.questions)
    ? raw.questions.map((q: unknown, idx: number) => {
        const sanitized = sanitizeQuestion(q, idx);
        questionCrops.push(sanitized.crops);
        return sanitized.question;
      })
    : [];

  return {
    exam: {
      title: String(raw?.title || 'Đề thi trích xuất từ PDF'),
      description: String(raw?.description || 'Đề thi được bóc tách tự động bởi Gemini AI'),
      exam_type: normalizeExamType(raw?.exam_type ?? targetExamType),
      section: String(raw?.section || 'Tổng hợp'),
      duration_minutes: Math.max(5, Number(raw?.duration_minutes ?? 60)),
      sections,
      passages,
      questions,
    },
    passageCrops,
    questionCrops,
  };
}

function repairJsonBackslashes(str: string): string {
  return str.replace(
    /\\\\|\\u[0-9a-fA-F]{4}|\\(.)/g,
    (match, nextChar: string | undefined) => {
      if (nextChar === undefined) return match;
      if (
        nextChar === '"' ||
        nextChar === '\\' ||
        nextChar === '/' ||
        'bfnrt'.includes(nextChar)
      ) {
        return match;
      }
      return `\\\\${nextChar}`;
    }
  );
}

function closeTruncatedJson(partial: string): string {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < partial.length; i += 1) {
    const ch = partial[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  let closed = partial;
  if (inString) closed += '"';
  while (stack.length > 0) {
    closed += stack.pop();
  }
  return closed;
}

function salvageTruncatedJson(text: string): unknown | null {
  // Try cutting back to earlier '}' boundaries (discarding incomplete trailing question)
  let searchPos = text.length;
  for (let tries = 0; tries < 25; tries += 1) {
    const lastBrace = text.lastIndexOf('}', searchPos - 1);
    if (lastBrace <= 0) break;
    const candidate = closeTruncatedJson(text.slice(0, lastBrace + 1));
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // continue stepping backward
    }
    searchPos = lastBrace;
  }
  return null;
}

export function safeParseGeminiJson(rawText: string): unknown {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const firstObj = stripped.indexOf('{');
  const firstArr = stripped.indexOf('[');
  let startIdx = -1;
  if (firstObj >= 0 && firstArr >= 0) {
    startIdx = Math.min(firstObj, firstArr);
  } else {
    startIdx = Math.max(firstObj, firstArr);
  }

  let sliced = startIdx >= 0 ? stripped.slice(startIdx) : stripped;
  const openChar = sliced[0];
  const closeChar = openChar === '[' ? ']' : '}';
  const lastClose = sliced.lastIndexOf(closeChar);
  if (lastClose > 0) {
    sliced = sliced.slice(0, lastClose + 1);
  }

  try {
    return JSON.parse(sliced);
  } catch {
    // Pass 2: repair unescaped LaTeX backslashes
    const repaired = repairJsonBackslashes(sliced);
    try {
      return JSON.parse(repaired);
    } catch (err2) {
      // Pass 3: salvage truncated JSON if output got cut off mid-object
      const salvaged = salvageTruncatedJson(repaired);
      if (salvaged !== null) {
        return salvaged;
      }
      const msg = err2 instanceof Error ? err2.message : String(err2);
      throw new Error(`Không thể phân tích JSON trả về từ Gemini (${msg}).`);
    }
  }
}

const GEMINI_FILE_API_THRESHOLD_BYTES = 3 * 1024 * 1024;
const GEMINI_RETRY_DELAYS_MS = [4000, 8000] as const;

type PdfInputPart =
  | { kind: 'fileUri'; fileUri: string }
  | { kind: 'inlineBase64'; base64Data: string };

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function uploadPdfToGeminiFileApi(
  file: File,
  apiKey: string,
  signal?: AbortSignal
): Promise<string> {
  const cleanKey = apiKey.trim();
  const startRes = await fetch(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(cleanKey)}`,
    {
      method: 'POST',
      signal,
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(file.size),
        'X-Goog-Upload-Header-Content-Type': 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        file: {
          display_name: file.name || 'exam.pdf',
        },
      }),
    }
  );

  if (!startRes.ok) {
    throw new Error(`File API start failed (HTTP ${startRes.status})`);
  }

  const uploadUrl =
    startRes.headers.get('X-Goog-Upload-URL') || startRes.headers.get('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('File API missing X-Goog-Upload-URL header');
  }

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    signal,
    headers: {
      'Content-Length': String(file.size),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: file,
  });

  if (!uploadRes.ok) {
    throw new Error(`File API upload failed (HTTP ${uploadRes.status})`);
  }

  const payload = (await uploadRes.json()) as {
    file?: { uri?: string; state?: string; name?: string };
  };
  const fileUri = payload?.file?.uri;
  if (!fileUri) {
    throw new Error('File API did not return file.uri');
  }

  return fileUri;
}

function buildPdfContentPart(pdfPart: PdfInputPart) {
  if (pdfPart.kind === 'fileUri') {
    return {
      fileData: {
        mimeType: 'application/pdf',
        fileUri: pdfPart.fileUri,
      },
    };
  }
  return {
    inlineData: {
      mimeType: 'application/pdf',
      data: pdfPart.base64Data,
    },
  };
}

async function callGeminiPdfJson(params: {
  pdfPart?: PdfInputPart;
  base64Data?: string;
  prompt: string;
  apiKey: string;
  model?: string;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  onModelFallback?: (fallbackModel: string) => void;
  _retryIndex?: number;
}): Promise<unknown> {
  const {
    pdfPart,
    base64Data,
    prompt,
    apiKey,
    model,
    signal,
    onProgress,
    onModelFallback,
    _retryIndex = 0,
  } = params;
  const resolvedPdfPart: PdfInputPart =
    pdfPart ?? { kind: 'inlineBase64', base64Data: base64Data || '' };
  const cleanRequested = (model?.trim() || DEFAULT_GEMINI_MODEL).replace(/^models\//, '');
  const response = await fetch(
    `${buildGeminiEndpoint(cleanRequested)}?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              buildPdfContentPart(resolvedPdfPart),
              {
                text: prompt,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          maxOutputTokens: 65536,
        },
      }),
    }
  );

  if (response.status === 404 && cleanRequested !== DEFAULT_GEMINI_MODEL) {
    onProgress?.(`Model ${cleanRequested} không khả dụng (404), tự động chuyển sang ${DEFAULT_GEMINI_MODEL}...`);
    onModelFallback?.(DEFAULT_GEMINI_MODEL);
    return callGeminiPdfJson({
      pdfPart: resolvedPdfPart,
      prompt,
      apiKey,
      model: DEFAULT_GEMINI_MODEL,
      signal,
      onProgress,
      onModelFallback,
      _retryIndex: 0,
    });
  }

  if (response.status === 503 || response.status === 429) {
    if (_retryIndex < GEMINI_RETRY_DELAYS_MS.length) {
      const delayMs = GEMINI_RETRY_DELAYS_MS[_retryIndex];
      const delaySec = Math.round(delayMs / 1000);
      onProgress?.(
        `Máy chủ Gemini đang bận (${response.status}), tự động thử lại sau ${delaySec} giây...`
      );
      await sleepWithAbort(delayMs, signal);
      return callGeminiPdfJson({
        pdfPart: resolvedPdfPart,
        prompt,
        apiKey,
        model: cleanRequested,
        signal,
        onProgress,
        onModelFallback,
        _retryIndex: _retryIndex + 1,
      });
    }

    if (cleanRequested !== DEFAULT_GEMINI_MODEL) {
      onProgress?.(
        `Model ${cleanRequested} vẫn bận (${response.status}), tự động chuyển sang ${DEFAULT_GEMINI_MODEL}...`
      );
      onModelFallback?.(DEFAULT_GEMINI_MODEL);
      return callGeminiPdfJson({
        pdfPart: resolvedPdfPart,
        prompt,
        apiKey,
        model: DEFAULT_GEMINI_MODEL,
        signal,
        onProgress,
        onModelFallback,
        _retryIndex: 0,
      });
    }
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const apiStatus = errBody?.error?.status ? ` [${errBody.error.status}]` : '';
    const apiMessage =
      errBody?.error?.message || `Gemini API trả về lỗi HTTP ${response.status}`;
    throw new Error(`Google API (HTTP ${response.status}${apiStatus}): ${apiMessage}`);
  }

  const data = await response.json();
  const candidate = data?.candidates?.[0];
  const rawText: string | undefined = candidate?.content?.parts?.[0]?.text;

  if (!rawText) {
    const blockReason =
      data?.promptFeedback?.blockReason || candidate?.finishReason || 'NO_CONTENT';
    throw new Error(`Gemini không trả về nội dung (${blockReason}).`);
  }

  return safeParseGeminiJson(rawText);
}

function normalizePromptKey(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function firstWords(text: string, count = 15): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  return words.slice(0, count).join(' ');
}

function buildMissingQuestionsPrompt(params: {
  targetExamType: ExamType;
  expectedQuestionCount?: number;
  passages: Passage[];
  existingQuestions: Question[];
}): string {
  const { targetExamType, expectedQuestionCount, passages, existingQuestions } = params;
  const passageMap = new Map(passages.map((p) => [p.id, p.title]));

  const summaryLines = existingQuestions.map((q, idx) => {
    const pLabel = q.passageId
      ? `${q.passageId} (${passageMap.get(q.passageId) ?? 'Ngữ liệu'})`
      : 'Độc lập';
    const preview = firstWords(q.prompt, 15);
    return `- Câu #${idx + 1} | Ngữ liệu: ${pLabel} | 15 chữ đầu: "${preview}"`;
  });

  const passageListText =
    passages.length > 0
      ? `\nDANH SÁCH NGỮ LIỆU HIỆN CÓ:\n${passages
          .map((p) => `- ${p.id}: ${p.title}`)
          .join('\n')}`
      : '';

  const targetHint =
    expectedQuestionCount && expectedQuestionCount > 0
      ? `Đề thi ${targetExamType} này có tổng cộng ${expectedQuestionCount} câu, hiện mới bóc được ${existingQuestions.length} câu (thiếu ${Math.max(1, expectedQuestionCount - existingQuestions.length)} câu).`
      : `Hiện đã bóc được ${existingQuestions.length} câu từ đề thi ${targetExamType}.`;

  return `Bạn là chuyên gia đối chiếu và số hóa đề thi Đánh giá tư duy TSA (${targetExamType}).
${targetHint}
${passageListText}

DANH SÁCH CÁC CÂU HỎI ĐÃ BÓC ĐƯỢC (KHÔNG TRÍCH XUẤT LẠI):
${summaryLines.join('\n')}

NHIỆM VỤ BẮT BUỘC:
Đối chiếu file PDF với danh sách đã bóc ở trên, chỉ trích xuất ĐÚNG những câu hỏi còn bị sót (kèm "passageId" / "passage_id" tương ứng nếu thuộc ngữ liệu nào, và "extracted_crops" nếu có hình vẽ/đồ thị/bảng biểu), trả về đúng định dạng JSON mảng câu hỏi:
[
  {
    "id": "q_missing_1",
    "type": "single_choice" | "multiple_choice_multi" | "true_false" | "drag_drop" | "short_answer",
    "section": "Tư duy Khoa học",
    "sectionId": "sec-1",
    "passageId": "p1",
    "prompt": "Nội dung câu hỏi...",
    "extracted_crops": [{ "page": 1, "box_2d": [ymin, xmin, ymax, xmax], "caption": "..." }],
    "options": [{"id": "A", "text": "..."}],
    "correctOption": "A",
    "explanation": "Lời giải ngắn gọn 1-2 câu cốt lõi...",
    "points": 1
  }
]
Chỉ trả về JSON thuần hợp lệ (mảng JSON các câu hỏi bị sót; tuyệt đối không lặp lại câu đã có). Giữ nguyên công thức LaTeX ($...$, $$...$$) và escape dấu \\\\ đúng chuẩn JSON.`;
}

async function requestMissingQuestions(params: {
  pdfPart?: PdfInputPart;
  base64Data?: string;
  apiKey: string;
  model?: string;
  targetExamType: ExamType;
  expectedQuestionCount?: number;
  passages: Passage[];
  existingQuestions: Question[];
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  onModelFallback?: (fallbackModel: string) => void;
}): Promise<{ questions: Question[]; questionCrops: ExtractedCrop[][] }> {
  const prompt = buildMissingQuestionsPrompt({
    targetExamType: params.targetExamType,
    expectedQuestionCount: params.expectedQuestionCount,
    passages: params.passages,
    existingQuestions: params.existingQuestions,
  });

  const parsed = await callGeminiPdfJson({
    pdfPart: params.pdfPart,
    base64Data: params.base64Data,
    prompt,
    apiKey: params.apiKey,
    model: params.model,
    signal: params.signal,
    onProgress: params.onProgress,
    onModelFallback: params.onModelFallback,
  });

  const rawArray = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { questions?: unknown })?.questions)
      ? (parsed as { questions: unknown[] }).questions
      : [];

  const questions: Question[] = [];
  const questionCrops: ExtractedCrop[][] = [];
  rawArray.forEach((item, idx) => {
    const sanitized = sanitizeQuestion(item, params.existingQuestions.length + idx);
    if (sanitized.question.prompt.trim()) {
      questions.push(sanitized.question);
      questionCrops.push(sanitized.crops);
    }
  });

  return { questions, questionCrops };
}

function mergeMissingQuestions(params: {
  existingQuestions: Question[];
  existingQuestionCrops: ExtractedCrop[][];
  newQuestions: Question[];
  newQuestionCrops: ExtractedCrop[][];
}): {
  mergedQuestions: Question[];
  mergedQuestionCrops: ExtractedCrop[][];
  addedCount: number;
  addedIndices: number[];
} {
  const mergedQuestions = [...params.existingQuestions];
  const mergedQuestionCrops = [...params.existingQuestionCrops];

  const existingIds = new Set(mergedQuestions.map((q) => q.id));
  const existingKeys = new Set(
    mergedQuestions.map((q) => normalizePromptKey(q.prompt)).filter(Boolean)
  );
  const existingPrefixes = new Set(
    mergedQuestions
      .map((q) => normalizePromptKey(firstWords(q.prompt, 15)))
      .filter((p) => p.split(' ').length >= 5)
  );

  let addedCount = 0;
  const addedItems: { q: Question; crops: ExtractedCrop[] }[] = [];

  for (let i = 0; i < params.newQuestions.length; i += 1) {
    const candidate = params.newQuestions[i];
    const crops = params.newQuestionCrops[i] ?? [];
    const normPrompt = normalizePromptKey(candidate.prompt);
    const normPrefix = normalizePromptKey(firstWords(candidate.prompt, 15));

    if (!normPrompt) continue;
    if (existingKeys.has(normPrompt)) continue;
    if (normPrefix.split(' ').length >= 5 && existingPrefixes.has(normPrefix)) continue;

    let finalId = candidate.id;
    if (!finalId || existingIds.has(finalId)) {
      finalId = `q_${Date.now().toString(36)}_${mergedQuestions.length + addedCount + 1}`;
    }

    existingIds.add(finalId);
    existingKeys.add(normPrompt);
    if (normPrefix.split(' ').length >= 5) existingPrefixes.add(normPrefix);

    addedItems.push({ q: { ...candidate, id: finalId }, crops });
    addedCount += 1;
  }

  // Insert each new question right after the last question of its matching passageId (if any)
  for (const item of addedItems) {
    let insertAt = mergedQuestions.length;
    if (item.q.passageId) {
      for (let j = mergedQuestions.length - 1; j >= 0; j -= 1) {
        if (mergedQuestions[j].passageId === item.q.passageId) {
          insertAt = j + 1;
          break;
        }
      }
    }
    mergedQuestions.splice(insertAt, 0, item.q);
    mergedQuestionCrops.splice(insertAt, 0, item.crops);
  }

  const addedIdSet = new Set(addedItems.map((it) => it.q.id));
  const addedIndices: number[] = [];
  mergedQuestions.forEach((q, idx) => {
    if (addedIdSet.has(q.id)) addedIndices.push(idx);
  });

  return { mergedQuestions, mergedQuestionCrops, addedCount, addedIndices };
}

export async function extractExamFromPdf(params: {
  file: File;
  apiKey: string;
  targetExamType: ExamType;
  model?: string;
  expectedQuestionCount?: number;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
  onBatchComplete?: (partial: Partial<Exam>) => void;
}): Promise<Partial<Exam> & { uploadedImagesCount?: number; aborted?: boolean }> {
  const {
    file,
    apiKey,
    targetExamType,
    model,
    expectedQuestionCount,
    signal,
    onProgress,
    onBatchComplete,
  } = params;

  if (!apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key.');
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Chỉ hỗ trợ định dạng file .pdf.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('Dung lượng file PDF vượt quá giới hạn tối đa 20MB.');
  }

  let pdfPart: PdfInputPart;
  if (file.size > GEMINI_FILE_API_THRESHOLD_BYTES) {
    onProgress?.(
      `File PDF lớn (${(file.size / (1024 * 1024)).toFixed(1)} MB) — đang tải lên Gemini File API 1 lần để dùng chung cho các lô...`
    );
    try {
      const fileUri = await uploadPdfToGeminiFileApi(file, apiKey, signal);
      pdfPart = { kind: 'fileUri', fileUri };
    } catch (uploadErr) {
      if (signal?.aborted || (uploadErr instanceof DOMException && uploadErr.name === 'AbortError')) {
        throw uploadErr;
      }
      console.warn(
        '[pdfExamImporter] Gemini File API upload failed, falling back to inline base64:',
        uploadErr
      );
      onProgress?.('Đang đọc dữ liệu file PDF...');
      pdfPart = { kind: 'inlineBase64', base64Data: await fileToBase64(file) };
    }
  } else {
    onProgress?.('Đang đọc dữ liệu file PDF...');
    pdfPart = { kind: 'inlineBase64', base64Data: await fileToBase64(file) };
  }

  let currentModel = model;

  // Auto-enable batch extraction when expectedQuestionCount > 40 OR file > 1.5MB OR long exam types (HSA/VACT)
  let effectiveExpectedCount = expectedQuestionCount;
  if (
    (!effectiveExpectedCount || effectiveExpectedCount <= 0) &&
    (file.size > LARGE_PDF_BYTES ||
      targetExamType === 'HSA' ||
      targetExamType === 'VACT')
  ) {
    effectiveExpectedCount =
      targetExamType === 'HSA'
        ? 150
        : targetExamType === 'VACT'
          ? 120
          : targetExamType === 'TSA'
            ? 100
            : 120;
  }

  // Batch / Chunk Extraction when effectiveExpectedCount > 40
  if (effectiveExpectedCount && effectiveExpectedCount > 40) {
    const CHUNK_SIZE = 25;
    const totalBatches = Math.ceil(effectiveExpectedCount / CHUNK_SIZE);

    let baseMeta: Partial<Exam> = {
      title: file.name.replace(/\.pdf$/i, ''),
      description: `Đề thi ${targetExamType} trích xuất từ PDF`,
      exam_type: targetExamType,
      section: 'Tổng hợp',
      duration_minutes: targetExamType === 'VACT' ? 150 : 60,
      sections: [],
    };
    const mergedPassages: Passage[] = [];
    const passageKeyToId = new Map<string, string>();
    let mergedQuestions: Question[] = [];
    let totalUploadedImages = 0;

    for (let b = 0; b < totalBatches; b += 1) {
      if (signal?.aborted) break;

      const start = b * CHUNK_SIZE + 1;
      const end = Math.min(effectiveExpectedCount, (b + 1) * CHUNK_SIZE);
      onProgress?.(`Đang bóc lô ${b + 1}/${totalBatches} (câu ~${start}–${end})...`);

      let parsed: unknown;
      try {
        parsed = await callGeminiPdfJson({
          pdfPart,
          prompt: buildExtractionPrompt(targetExamType, effectiveExpectedCount, {
            start,
            end,
            batchIndex: b + 1,
            totalBatches,
          }),
          apiKey,
          model: currentModel,
          signal,
          onProgress,
          onModelFallback: (fallbackModel) => {
            currentModel = fallbackModel;
          },
        });
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          break;
        }
        if (mergedQuestions.length > 0) {
          console.warn(`[pdfExamImporter] Batch ${b + 1} failed, keeping earlier batches:`, err);
          break;
        }
        throw err;
      }

      const { exam: batchExam, passageCrops, questionCrops } = sanitizeExtractedExam(
        parsed,
        targetExamType
      );

      if (b === 0) {
        baseMeta = {
          title: batchExam.title || baseMeta.title,
          description: batchExam.description || baseMeta.description,
          exam_type: batchExam.exam_type ?? targetExamType,
          section: batchExam.section || 'Tổng hợp',
          duration_minutes: batchExam.duration_minutes ?? baseMeta.duration_minutes,
          sections: batchExam.sections ?? [],
        };
      } else if (batchExam.sections && batchExam.sections.length > (baseMeta.sections?.length ?? 0)) {
        baseMeta.sections = batchExam.sections;
      }

      // Merge passages & remap passageId to avoid collisions across batches
      const batchPassages = batchExam.passages ?? [];
      const localToMergedPassageId = new Map<string, string>();
      const addedPassages: Passage[] = [];
      const addedPassageCrops: ExtractedCrop[][] = [];

      batchPassages.forEach((p, pIdx) => {
        const key = normalizePromptKey(p.content || p.title);
        const existingId = key ? passageKeyToId.get(key) : undefined;
        if (existingId) {
          localToMergedPassageId.set(p.id, existingId);
        } else {
          let newId = p.id;
          if (mergedPassages.some((mp) => mp.id === newId)) {
            newId = `p_b${b + 1}_${pIdx + 1}`;
          }
          localToMergedPassageId.set(p.id, newId);
          if (key) passageKeyToId.set(key, newId);
          const cloned: Passage = { ...p, id: newId };
          mergedPassages.push(cloned);
          addedPassages.push(cloned);
          addedPassageCrops.push(passageCrops[pIdx] ?? []);
        }
      });

      const remappedBatchQuestions = (batchExam.questions ?? []).map((q) => ({
        ...q,
        passageId: q.passageId
          ? localToMergedPassageId.get(q.passageId) ?? q.passageId
          : undefined,
      }));

      const mergedRes = mergeMissingQuestions({
        existingQuestions: mergedQuestions,
        existingQuestionCrops: mergedQuestions.map(() => []),
        newQuestions: remappedBatchQuestions,
        newQuestionCrops: questionCrops,
      });

      mergedQuestions = mergedRes.mergedQuestions;
      const addedQuestions = mergedRes.addedIndices.map((idx) => mergedQuestions[idx]);
      const addedQuestionCrops = mergedRes.addedIndices.map(
        (idx) => mergedRes.mergedQuestionCrops[idx] ?? []
      );

      const batchCropCount =
        addedPassageCrops.reduce((s, c) => s + c.length, 0) +
        addedQuestionCrops.reduce((s, c) => s + c.length, 0);

      if (batchCropCount > 0 && !signal?.aborted) {
        onProgress?.(
          `Lô ${b + 1}/${totalBatches}: đang cắt & tải ${batchCropCount} hình ảnh...`
        );
        const uploaded = await cropAndUploadPdfImages({
          file,
          passageCrops: addedPassageCrops,
          questionCrops: addedQuestionCrops,
          passages: addedPassages,
          questions: addedQuestions,
        });
        totalUploadedImages += uploaded;
      }

      onBatchComplete?.({
        ...baseMeta,
        passages: [...mergedPassages],
        questions: [...mergedQuestions],
      });
    }

    if (mergedQuestions.length === 0) {
      throw new Error(
        signal?.aborted
          ? 'Đã dừng bóc tách trước khi có câu hỏi nào.'
          : 'AI không tìm thấy câu hỏi nào trong file PDF này.'
      );
    }

    return {
      ...baseMeta,
      passages: mergedPassages,
      questions: mergedQuestions,
      uploadedImagesCount: totalUploadedImages,
      aborted: Boolean(signal?.aborted),
    };
  }

  onProgress?.('Bước 1/2: AI đang đọc đề & định vị hình ảnh...');
  const parsed = await callGeminiPdfJson({
    pdfPart,
    prompt: buildExtractionPrompt(targetExamType, expectedQuestionCount),
    apiKey,
    model: currentModel,
    signal,
    onProgress,
    onModelFallback: (fallbackModel) => {
      currentModel = fallbackModel;
    },
  });

  const { exam, passageCrops, questionCrops } = sanitizeExtractedExam(
    parsed,
    targetExamType
  );
  if (!exam.questions || exam.questions.length === 0) {
    throw new Error('AI không tìm thấy câu hỏi nào trong file PDF này.');
  }

  let finalQuestions = exam.questions;
  let finalQuestionCrops = questionCrops;

  if (
    expectedQuestionCount &&
    expectedQuestionCount > 0 &&
    finalQuestions.length < expectedQuestionCount
  ) {
    const missing = expectedQuestionCount - finalQuestions.length;
    onProgress?.(
      `Phát hiện thiếu ${missing} câu (${finalQuestions.length}/${expectedQuestionCount}) — AI đang tự động rà soát lại PDF để bù nốt...`
    );
    try {
      const pass2 = await requestMissingQuestions({
        pdfPart,
        apiKey,
        model: currentModel,
        targetExamType,
        expectedQuestionCount,
        passages: exam.passages ?? [],
        existingQuestions: finalQuestions,
        signal,
        onProgress,
        onModelFallback: (fallbackModel) => {
          currentModel = fallbackModel;
        },
      });

      if (pass2.questions.length > 0) {
        const merged = mergeMissingQuestions({
          existingQuestions: finalQuestions,
          existingQuestionCrops: finalQuestionCrops,
          newQuestions: pass2.questions,
          newQuestionCrops: pass2.questionCrops,
        });
        finalQuestions = merged.mergedQuestions;
        finalQuestionCrops = merged.mergedQuestionCrops;
      }
    } catch (err) {
      console.warn('[pdfExamImporter] Auto-Fill Pass 2 failed, keeping Pass 1 results:', err);
    }
  }

  exam.questions = finalQuestions;

  const totalCrops =
    passageCrops.reduce((sum, c) => sum + c.length, 0) +
    finalQuestionCrops.reduce((sum, c) => sum + c.length, 0);

  let uploadedImagesCount = 0;
  if (totalCrops > 0) {
    onProgress?.(
      `Bước 2/2: Đang tự động cắt và tải ${totalCrops} hình ảnh từ PDF...`
    );
    uploadedImagesCount = await cropAndUploadPdfImages({
      file,
      passageCrops,
      questionCrops: finalQuestionCrops,
      passages: exam.passages ?? [],
      questions: exam.questions,
    });
  }

  return {
    ...exam,
    uploadedImagesCount,
  };
}

export async function fillMissingQuestionsFromPdf(params: {
  file: File;
  apiKey: string;
  targetExamType: ExamType;
  model?: string;
  expectedQuestionCount?: number;
  passages: Passage[];
  existingQuestions: Question[];
  onProgress?: (message: string) => void;
}): Promise<{
  questions: Question[];
  addedCount: number;
  uploadedImagesCount: number;
}> {
  const {
    file,
    apiKey,
    targetExamType,
    model,
    expectedQuestionCount,
    passages,
    existingQuestions,
    onProgress,
  } = params;

  if (!apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key.');
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Chỉ hỗ trợ định dạng file .pdf.');
  }

  onProgress?.('AI đang rà soát lại PDF để tìm các câu hỏi còn thiếu...');
  const base64Data = await fileToBase64(file);

  const pass = await requestMissingQuestions({
    base64Data,
    apiKey,
    model,
    targetExamType,
    expectedQuestionCount,
    passages,
    existingQuestions,
  });

  if (pass.questions.length === 0) {
    return { questions: existingQuestions, addedCount: 0, uploadedImagesCount: 0 };
  }

  const merged = mergeMissingQuestions({
    existingQuestions,
    existingQuestionCrops: existingQuestions.map(() => []),
    newQuestions: pass.questions,
    newQuestionCrops: pass.questionCrops,
  });

  const newCropsCount = merged.mergedQuestionCrops.reduce((sum, c) => sum + c.length, 0);
  let uploadedImagesCount = 0;
  if (merged.addedCount > 0 && newCropsCount > 0) {
    onProgress?.(`Đang cắt và tải ${newCropsCount} hình ảnh cho các câu vừa bù...`);
    uploadedImagesCount = await cropAndUploadPdfImages({
      file,
      passageCrops: [],
      questionCrops: merged.mergedQuestionCrops,
      passages: [],
      questions: merged.mergedQuestions,
    });
  }

  return {
    questions: merged.mergedQuestions,
    addedCount: merged.addedCount,
    uploadedImagesCount,
  };
}
