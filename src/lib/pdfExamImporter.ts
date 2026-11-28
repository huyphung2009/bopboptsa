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
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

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
  expectedQuestionCount?: number
): string {
  const expectedRule =
    expectedQuestionCount && expectedQuestionCount > 0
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
6. Nếu đề thi trong PDF là đề tổng hợp gồm nhiều phần của kỳ thi TSA (Tư duy Toán học 60p - Tư duy Đọc hiểu 30p - Tư duy Khoa học 60p), hãy tạo mảng "sections" với id "sec-1", "sec-2",... kèm "duration_minutes" tương ứng cho từng phần, và gắn "sectionId" cho mỗi câu hỏi khớp với id phần đó.
7. Nếu cuối file PDF có bảng đáp án hoặc hướng dẫn giải, hãy điền chính xác đáp án đúng vào từng câu. Giữ "explanation" thật ngắn gọn (chỉ 1-2 câu cốt lõi nêu cách giải hoặc ý chính) để tiết kiệm token cho việc trích xuất đủ toàn bộ câu hỏi và ngữ liệu. Nếu không có đáp án trong PDF, đặt đáp án mặc định hợp lý và ghi chú ngắn trong "explanation".${expectedRule}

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
    ? raw.questions.map((q: Partial<Question> & { extracted_crops?: unknown }, idx: number) => {
        questionCrops.push(parseExtractedCrops(q.extracted_crops));
        const type =
          q.type === 'single_choice' ||
          q.type === 'multiple_choice_multi' ||
          q.type === 'true_false' ||
          q.type === 'drag_drop' ||
          q.type === 'short_answer'
            ? q.type
            : 'single_choice';

        return {
          id: String(q.id || `q_${Date.now().toString(36)}_${idx + 1}`),
          type,
          section: String(q.section || 'Tư duy Toán học'),
          sectionId: q.sectionId ? String(q.sectionId) : undefined,
          passageId: q.passageId ? String(q.passageId) : undefined,
          prompt: String(q.prompt || ''),
          images: Array.isArray(q.images) ? q.images.map(String) : undefined,
          options: Array.isArray(q.options) ? q.options : undefined,
          correctOption: q.correctOption ? String(q.correctOption) : undefined,
          statements: Array.isArray(q.statements) ? q.statements : undefined,
          wordBank: Array.isArray(q.wordBank) ? q.wordBank : undefined,
          blanks: Array.isArray(q.blanks) ? q.blanks : undefined,
          correctAnswers: Array.isArray(q.correctAnswers)
            ? q.correctAnswers.map(String)
            : undefined,
          placeholder: q.placeholder ? String(q.placeholder) : undefined,
          explanation: q.explanation ? String(q.explanation) : '',
          points: Number(q.points ?? 1),
        };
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

export async function extractExamFromPdf(params: {
  file: File;
  apiKey: string;
  targetExamType: ExamType;
  model?: string;
  expectedQuestionCount?: number;
  onProgress?: (message: string) => void;
}): Promise<Partial<Exam> & { uploadedImagesCount?: number }> {
  const { file, apiKey, targetExamType, model, expectedQuestionCount, onProgress } = params;

  if (!apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key.');
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Chỉ hỗ trợ định dạng file .pdf.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('Dung lượng file PDF vượt quá giới hạn tối đa 20MB.');
  }

  onProgress?.('Bước 1/2: AI đang đọc đề & định vị hình ảnh...');
  const base64Data = await fileToBase64(file);

  const response = await fetch(
    `${buildGeminiEndpoint(model)}?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: base64Data,
                },
              },
              {
                text: buildExtractionPrompt(targetExamType, expectedQuestionCount),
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

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const errMsg =
      errBody?.error?.message || `Gemini API trả về lỗi HTTP ${response.status}`;
    throw new Error(errMsg);
  }

  const data = await response.json();
  const rawText: string | undefined =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error('Gemini không trả về nội dung JSON hợp lệ.');
  }

  let parsed: unknown;
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Không thể phân tích JSON trả về từ Gemini. Vui lòng thử lại.');
  }

  const { exam, passageCrops, questionCrops } = sanitizeExtractedExam(
    parsed,
    targetExamType
  );
  if (!exam.questions || exam.questions.length === 0) {
    throw new Error('AI không tìm thấy câu hỏi nào trong file PDF này.');
  }

  const totalCrops =
    passageCrops.reduce((sum, c) => sum + c.length, 0) +
    questionCrops.reduce((sum, c) => sum + c.length, 0);

  let uploadedImagesCount = 0;
  if (totalCrops > 0) {
    onProgress?.(
      `Bước 2/2: Đang tự động cắt và tải ${totalCrops} hình ảnh từ PDF...`
    );
    uploadedImagesCount = await cropAndUploadPdfImages({
      file,
      passageCrops,
      questionCrops,
      passages: exam.passages ?? [],
      questions: exam.questions,
    });
  }

  return {
    ...exam,
    uploadedImagesCount,
  };
}
