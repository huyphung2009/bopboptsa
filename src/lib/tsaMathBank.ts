import type { Exam, ExamSection, Passage, Question, QuestionType } from '../types/exam';

export type TsaSection = 'TOAN' | 'DOC_HIEU' | 'KHOA_HOC';

export type TsaToanTopic =
  | 'Giai_tich_Ham_so'
  | 'To_hop_Xac_suat_Thong_ke'
  | 'Hinh_hoc_Oxyz'
  | 'Dai_so_Day_so_So_hoc';

export type TsaDocHieuTopic =
  | 'Y_chinh_Tieu_de'
  | 'Chi_tiet'
  | 'Tu_vung_Ngu_canh'
  | 'Cau_truc_Doan'
  | 'Giong_dieu_Thai_do'
  | 'Suy_luan_Ham_y'
  | 'Danh_gia_Lap_luan';

export type TsaKhoaHocTopic =
  | 'Bieu_do_So_lieu'
  | 'Thi_nghiem_Nghien_cuu'
  | 'Tranh_luan_Quan_diem'
  | 'Tinh_toan_Lien_mon';

export type TsaTopic = TsaToanTopic | TsaDocHieuTopic | TsaKhoaHocTopic;
export type TsaDifficulty = 'M1' | 'M2' | 'M3';

export type TsaQuestionType =
  | 'Trac_nghiem_1_dap_an'
  | 'Chon_nhieu_dap_an'
  | 'Dung_Sai_4_y'
  | 'Keo_tha'
  | 'Dien_dap_an_ngan';

export const MISSING_ANSWER_PLACEHOLDER = 'CHƯA CÓ ĐÁP ÁN GỐC';

export interface TsaBankQuestion {
  id: number; // Unique 6-digit integer: 100000..999999
  section: TsaSection;
  topic: TsaTopic;
  difficulty: TsaDifficulty;
  question_type: TsaQuestionType;
  group_id?: string; // e.g., DL_01, TN_02, BH_01
  group_title?: string;
  group_content?: string;
  group_images?: string[];
  prompt: string;
  images?: string[];
  options?: { id: string; text: string }[];
  statements?: { id: string; text: string; correct: boolean | null }[];
  wordBank?: string[];
  blanks?: { id: string; correctWord: string }[];
  correctAnswer: string | string[] | Record<string, string> | Record<string, boolean>;
  acceptedAnswers?: string[];
  roundingNote?: string;
  explanation?: string;
  sourceExam?: string;
  source?: string;
  source_pdf?: string;
  source_file?: string;
  filename?: string;
  pdf?: string;
  file?: string;
  origin?: string;
  page?: number | string;
  page_number?: number | string;
  source_page?: number | string;
  meta?: { source?: string; page?: number | string; [key: string]: unknown };
}

export const TSA_SECTION_LABELS: Record<TsaSection, string> = {
  TOAN: 'Tư duy Toán học (40 câu / 60p)',
  DOC_HIEU: 'Tư duy Đọc hiểu (20 câu / 30p)',
  KHOA_HOC: 'Tư duy Khoa học (40 câu / 60p)',
};

export const TSA_TOPIC_LABELS: Record<TsaTopic, string> = {
  Giai_tich_Ham_so: 'Giải tích & Hàm số',
  To_hop_Xac_suat_Thong_ke: 'Tổ hợp - Xác suất - Thống kê',
  Hinh_hoc_Oxyz: 'Hình học không gian & Oxyz',
  Dai_so_Day_so_So_hoc: 'Đại số, Dãy số & Số học',
  Y_chinh_Tieu_de: 'Ý chính & Tiêu đề',
  Chi_tiet: 'Thông tin chi tiết',
  Tu_vung_Ngu_canh: 'Từ vựng & Ngữ cảnh',
  Cau_truc_Doan: 'Cấu trúc đoạn văn',
  Giong_dieu_Thai_do: 'Giọng điệu & Thái độ',
  Suy_luan_Ham_y: 'Suy luận & Hàm ý',
  Danh_gia_Lap_luan: 'Đánh giá lập luận',
  Bieu_do_So_lieu: 'Biểu đồ & Số liệu',
  Thi_nghiem_Nghien_cuu: 'Thí nghiệm & Nghiên cứu',
  Tranh_luan_Quan_diem: 'Tranh luận & Quan điểm',
  Tinh_toan_Lien_mon: 'Tính toán liên môn',
};

export function formatTopicLabel(topic: string): string {
  if (topic in TSA_TOPIC_LABELS) return TSA_TOPIC_LABELS[topic as TsaTopic];
  if (topic === 'Dai_so_So_hoc') return TSA_TOPIC_LABELS.Dai_so_Day_so_So_hoc;
  if (topic === 'To_hop_Xac_suat') return TSA_TOPIC_LABELS.To_hop_Xac_suat_Thong_ke;
  return topic.replace(/_/g, ' ').trim();
}

export const TSA_DIFFICULTY_LABELS: Record<TsaDifficulty, string> = {
  M1: 'M1 - Tái hiện',
  M2: 'M2 - Suy luận',
  M3: 'M3 - Bậc cao',
};

export const TSA_QTYPE_LABELS: Record<TsaQuestionType, string> = {
  Trac_nghiem_1_dap_an: 'Trắc nghiệm 1 đáp án',
  Chon_nhieu_dap_an: 'Chọn nhiều đáp án',
  Dung_Sai_4_y: 'Đúng / Sai (4 ý)',
  Keo_tha: 'Kéo thả',
  Dien_dap_an_ngan: 'Điền đáp án ngắn',
};

export interface MatrixSlotSummary {
  topic: TsaTopic;
  difficulty: TsaDifficulty;
  target: number;
  actual: number;
  ids: number[];
  fallbackNote?: string;
}

export interface MatrixExamResult {
  mode: 'FULL_100' | 'TOAN_40' | 'DOC_HIEU_20' | 'KHOA_HOC_40';
  questions: TsaBankQuestion[];
  matrix: MatrixSlotSummary[];
  notes: string[];
  generatedAt: string;
}

const TOAN_TOPICS: TsaToanTopic[] = [
  'Giai_tich_Ham_so',
  'To_hop_Xac_suat_Thong_ke',
  'Hinh_hoc_Oxyz',
  'Dai_so_Day_so_So_hoc',
];

/** Generate a unique 6-digit integer ID in [100000, 999999] not in usedIds. */
export function generateUnique6DigitId(usedIds: Set<number>): number {
  if (usedIds.size >= 899999) {
    throw new Error('Đã hết dải ID 6 chữ số (100000-999999).');
  }
  for (let attempt = 0; attempt < 1000; attempt++) {
    const candidate = 100000 + Math.floor(Math.random() * 900000);
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
  }
  for (let id = 100000; id <= 999999; id++) {
    if (!usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }
  }
  throw new Error('Không thể cấp phát ID 6 chữ số.');
}

const NON_MATH_READING_RE = /(?:Theo\s+đoạn|đoạn\s*\[|nhân\s+vật|tác\s+giả|văn\s+bản|bài\s+đọc|tác\s+phẩm|ý\s+chính|bài\s+báo|văn\s+học|xã\s+hội)/i;
const NON_MATH_SCIENCE_RE = /(?:dung\s+dịch|bão\s+hòa|chất\s+tan|hòa\s+tan|\bNaCl\b|muối\s+ăn|phản\s+ứng|nguyên\s+tử|phân\s+tử|tế\s+bào|điện\s+trở|enzim|quang\s+hợp|khí\s+hậu|sinh\s+vật|\bđất\b|\bGPT-4\b)/i;
const MATH_SIGNAL_RE = /(?:\$|hàm\s+số|phương\s+trình|bất\s+phương\s+trình|tích\s+phân|nguyên\s+hàm|đạo\s+hàm|giới\s+hạn|\blim\b|xác\s+suất|tổ\s+hợp|tam\s+giác|\bhình\b|vectơ|tọa\s+độ|mặt\s+phẳng|đường\s+thẳng|số\s+nguyên|nghiệm|diện\s+tích|thể\s+tích|cấp\s+số|\blog\b|\bsin\b|\bcos\b|tập\s+hợp|chia\s+hết|số\s+phức|bao\s+nhiêu\s+cách|cách\s+xếp|cách\s+chọn|số\s+cách|mỗi\s+cặp|bao\s+nhiêu\s+người|\d+\s*[+\-*/^=]\s*\d+)/i;

function normalizeSection(raw?: string, text = ''): TsaSection {
  const s = (raw || '').toUpperCase().trim();
  const isReading = NON_MATH_READING_RE.test(text);
  const isScience = NON_MATH_SCIENCE_RE.test(text);
  if (s === 'TOAN' || s === 'MATH_THINKING') {
    if (!isReading && (!isScience || MATH_SIGNAL_RE.test(text))) return 'TOAN';
    return isReading ? 'DOC_HIEU' : 'KHOA_HOC';
  }
  if (s === 'DOC_HIEU' || s === 'READING_COMP') return 'DOC_HIEU';
  if (s === 'KHOA_HOC' || s === 'SCIENTIFIC_THINKING') return 'KHOA_HOC';

  const t = text.toLowerCase();
  if (/thí nghiệm|nghiên cứu|biểu đồ|quan điểm|nhà khoa học|học sinh\s*[12]|phản ứng|áp suất|nhiệt độ|điện trở|quang hợp|tế bào/.test(t)) {
    return 'KHOA_HOC';
  }
  if (/đoạn văn|tác giả|văn bản|ý chính|tiêu đề|từ\s*"|ngữ liệu|đọc hiểu|nhan đề|giọng điệu/.test(t)) {
    return 'DOC_HIEU';
  }
  return 'TOAN';
}

export function classifyTopic(section: TsaSection, text: string, explicit?: string): TsaTopic {
  if (explicit && explicit in TSA_TOPIC_LABELS) {
    return explicit as TsaTopic;
  }
  // Backward-compat short codes
  if (explicit === 'GT') return 'Giai_tich_Ham_so';
  if (explicit === 'THXS' || explicit === 'To_hop_Xac_suat') return 'To_hop_Xac_suat_Thong_ke';
  if (explicit === 'HH') return 'Hinh_hoc_Oxyz';
  if (explicit === 'DS' || explicit === 'Dai_so_So_hoc') return 'Dai_so_Day_so_So_hoc';

  const t = text.toLowerCase();
  if (section === 'DOC_HIEU') {
    if (/ý chính|tiêu đề|nhan đề|nội dung chính|chủ đề chính/.test(t)) return 'Y_chinh_Tieu_de';
    if (/theo đoạn|theo văn bản|chi tiết nào|được đề cập|không đúng theo/.test(t)) return 'Chi_tiet';
    if (/từ\s*"|cụm từ|nghĩa là|đồng nghĩa|ám chỉ|thay thế cho/.test(t)) return 'Tu_vung_Ngu_canh';
    if (/cấu trúc|chức năng của đoạn|mục đích của đoạn|liên kết/.test(t)) return 'Cau_truc_Doan';
    if (/giọng điệu|thái độ|quan điểm của tác giả|cảm xúc/.test(t)) return 'Giong_dieu_Thai_do';
    if (/suy ra|hàm ý|có thể kết luận|ngụ ý/.test(t)) return 'Suy_luan_Ham_y';
    if (/lập luận|bằng chứng|củng cố|phản bác|giả định/.test(t)) return 'Danh_gia_Lap_luan';
    return 'Chi_tiet';
  }

  if (section === 'KHOA_HOC') {
    if (/quan điểm|tranh luận|học sinh\s*[12]|nhà khoa học\s*[12]|giả thuyết\s*[12]|ý kiến/.test(t)) {
      return 'Tranh_luan_Quan_diem';
    }
    if (/thí nghiệm|ống nghiệm|mẫu vật|mô hình|quy trình|đối chứng|biến độc lập|biến phụ thuộc/.test(t)) {
      return 'Thi_nghiem_Nghien_cuu';
    }
    return 'Bieu_do_So_lieu';
  }

  if (/xác suất|tổ hợp|chỉnh hợp|hoán vị|nhị thức|biến cố|thống kê|trung vị|phương sai|độ lệch chuẩn|tứ phân vị|cách chọn|sắp xếp|gieo/.test(t)) {
    return 'To_hop_Xac_suat_Thong_ke';
  }
  if (/oxyz|không gian|lăng trụ|hình chóp|tứ diện|khối nón|khối trụ|mặt cầu|mặt phẳng|vectơ|vector|tọa độ|khoảng cách|thiết diện|góc giữa|hình phẳng|tam giác|đường tròn|elip|parabol/.test(t)) {
    return 'Hinh_hoc_Oxyz';
  }
  if (/đạo hàm|tích phân|nguyên hàm|cực trị|đồng biến|nghịch biến|tiệm cận|lim|giới hạn|liên tục|logarit|\\log|\\ln|hàm số|đồ thị|tiếp tuyến|giá trị lớn nhất|giá trị nhỏ nhất/.test(t)) {
    return 'Giai_tich_Ham_so';
  }
  return 'Dai_so_Day_so_So_hoc';
}

export function classifyDifficulty(text: string, explicit?: string): TsaDifficulty {
  const e = (explicit || '').toUpperCase().trim();
  if (e === 'M1' || e === 'M2' || e === 'M3') return e;
  if (/\[mức\s*1\]/i.test(text)) return 'M1';
  if (/\[mức\s*2\]/i.test(text)) return 'M2';
  if (/\[mức\s*3\]/i.test(text)) return 'M3';

  const t = text.toLowerCase();
  if (/tối ưu|lớn nhất|nhỏ nhất|mô hình|thực tế|truy hồi|quy luật|đồng dư|chia hết|xác suất có điều kiện|sơ đồ cây|đồ thị đạo hàm|có bao nhiêu giá trị nguyên|kiểm soát biến|lập luận/.test(t)) {
    return 'M3';
  }
  if (/đúng\/sai|kéo thả|tìm tham số|bất phương trình|hệ phương trình|hàm hợp|tích phân từng phần|suy ra|giải thích/.test(t) || text.length > 260) {
    return 'M2';
  }
  return 'M1';
}

export function mapExamQuestionType(type?: QuestionType | string): TsaQuestionType {
  if (type === 'multiple_choice_multi' || type === 'multi_choice' || type === 'Chon_nhieu_dap_an') {
    return 'Chon_nhieu_dap_an';
  }
  if (type === 'true_false' || type === 'Dung_Sai_4_y') return 'Dung_Sai_4_y';
  if (type === 'drag_drop' || type === 'Keo_tha') return 'Keo_tha';
  if (type === 'short_answer' || type === 'Dien_dap_an_ngan' || type === 'Dien_khuyet') {
    return 'Dien_dap_an_ngan';
  }
  return 'Trac_nghiem_1_dap_an';
}

export function toAppQuestionType(t: TsaQuestionType): QuestionType {
  if (t === 'Chon_nhieu_dap_an') return 'multiple_choice_multi';
  if (t === 'Dung_Sai_4_y') return 'true_false';
  if (t === 'Keo_tha') return 'drag_drop';
  if (t === 'Dien_dap_an_ngan') return 'short_answer';
  return 'single_choice';
}

export function extractRoundingNote(text: string, _qType: TsaQuestionType, existing?: string): string {
  const notes: string[] = [];
  if (existing) notes.push(...existing.split(' | ').map((note) => note.trim()).filter((note) => note && !/All-or-Nothing/i.test(note)));
  const roundMatches = text.match(/\(([^)]*(?:làm tròn|đơn vị|hàng phần|chữ số thập phân|lấy\s*π|pi\s*=)[^)]*)\)/gi);
  if (roundMatches) {
    for (const m of roundMatches) {
      const clean = m.replace(/^\(|\)$/g, '').trim();
      if (!notes.some((n) => n.includes(clean))) notes.push(clean);
    }
  }
  return notes.join(' | ');
}

function buildGroupCode(section: TsaSection, index: number, title = ''): string {
  const num = String(index).padStart(2, '0');
  if (section === 'DOC_HIEU') return `DL_${num}`;
  if (/biểu đồ|số liệu/i.test(title)) return `BH_${num}`;
  return `TN_${num}`;
}

const WATERMARK_RES: RegExp[] = [
  /(?:TSA\s*\d{4}\s*)?Luyện\s+Thi\s+Đánh\s+Giá\s+Tư\s+Duy\s+TSA(?:\s*\d+\s*Trang)?(?:\s*Hệ\s+Thống\s+LABSTUDY)?(?:\s*Làm\s+chủ\s+tri\s+thức\s+bứt\s+phá\s+tư\s+duy)?/gi,
  /\b(?:Hệ\s+Thống\s+)?LABSTUDY(?:\.vn)?\b/gi,
  /Học\s+tương\s+tác\s+S-REAL\s+trên\s+Classin/gi,
  /Xem\s+lại\s+bài\s+giảng\s+và\s+làm\s+bài\s+tập\s+trên\s+ssstudy\.vn/gi,
  /\bssstudy\.vn\b/gi,
  /\bClassin\b/gi,
  /THẤT\s+BẠI\s+trong\s+chuẩn\s+bị[^\n]*/gi,
  /Khóa\s+học\s+chỉ\s+dành\s+cho\s+học\s+sinh\s+có\s+MỤC\s+TIÊU[^\n]*/gi,
  /KHÓA\s*H\s*ỌC\s*:/gi,
  /KHÓA\s+LUYỆN\s+THI/gi,
  /ÔN\s+THI\s+ĐÁNH\s+GIÁ\s+TƯ\s+DUY(?:\s*ĐH\s*BK\s*HN(?:\s*\d{4})?)?/gi,
  /ĐH\s*BK\s*HN(?:\s*\d{4})?/gi,
  /[\[(]\s*[DB]edu\s*[-–—]\s*TSA\s*\d*\s*[\])]/gi,
];

export function isInternalPassageCode(title?: string | null): boolean {
  const t = (title ?? '').trim();
  if (!t) return true;
  return /^[A-Z0-9_-]{3,}$/.test(t);
}

/**
 * Chuẩn hóa văn bản ngữ liệu PDF:
 * - Gộp dấu đầu dòng đứng cô đơn (•\n..., -\n..., +\n...) liền vào dòng chữ ngay sau thành "• ...".
 * - Nối dấu \n đơn nằm giữa câu thành dấu cách, chỉ giữ ngắt đoạn trước các mốc đầu đoạn
 *   ([0], [1]..., Bước \d+, Thí nghiệm \d+, Học sinh \d+, Bảng \d+, Hình \d+, bullet, bảng Markdown)
 *   hoặc sau dấu kết thúc câu (., ?, !, :) khi dòng sau viết hoa.
 */
export function formatPassageText(text: string): string {
  if (!text) return '';
  let normalized = text.replace(/\r\n?/g, '\n');

  // Gộp dấu đầu dòng đứng cô đơn (•, -, +) vào dòng ngay sau nó thành "• ..."
  normalized = normalized.replace(/(^|\n)[ \t]*[•\-+][ \t]*\n+[ \t]*/g, '$1• ');

  const markerRe =
    /^(?:\[\d+\]|Bước\s+\d+|Thí\s+nghiệm\s+\d+|Học\s+sinh\s+\d+|Bảng\s+\d+|Hình\s+\d+|[•\-+]\s+|\|.*\|)/i;
  const sentenceEndRe = /[.?!:]\s*$/;
  const startsUpperRe = /^[\p{Lu}"“'(\[]/u;

  const blocks = normalized.split(/\n{2,}/);
  const formattedBlocks = blocks.map((block) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length <= 1) return lines.join('');

    const out: string[] = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const prev = out[out.length - 1];
      const curr = lines[i];
      const isTableBreak = /^\|.*\|$/.test(curr) || /^\|.*\|$/.test(prev);
      const isMarker = markerRe.test(curr);
      const isSentenceBreak = sentenceEndRe.test(prev) && startsUpperRe.test(curr);

      if (isTableBreak || isMarker || isSentenceBreak) {
        out.push(curr);
      } else {
        out[out.length - 1] = `${prev} ${curr}`;
      }
    }
    return out.join('\n');
  });

  return formattedBlocks.join('\n\n').trim();
}

function stableGroupHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function stripQuestionDisplayTags(text: string): string {
  return text
    .replace(/^\s*\[ID:\s*\d+\]\s*/gi, '')
    .replace(/\[M[123]\]\s*/gi, '')
    .replace(/\[Mức\s*[123]\]\s*/gi, '')
    .replace(/\(HSA\s*&\s*TSA\s*VN\)\s*/gi, '')
    .replace(/(^|\s)Bài\s+\d+\s*\.\s*/gi, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function stripWatermarks(text: string): string {
  let out = text;
  for (const re of WATERMARK_RES) {
    out = out.replace(re, ' ');
  }
  return out.replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').trim();
}

const BROKEN_FONT_RE = /\u220e|[\uE000-\uF8FF]|\|\|\s*\|\||\{\s*\}/;
const DISJOINT_MATH_RE = /(?:^|\s)(?:[A-Za-z0-9+\-*/=()]|\{\})(?:\s+(?:[A-Za-z0-9+\-*/=()]|\{\})){5,}(?=\s|$)/;
const LEAKED_SOL_RE = /(Đáp\s+án\s+đúng\s+là|Phương\s+pháp\s+giải|Lời\s+giải(?:\s+chi\s+tiết)?|Hướng\s+dẫn\s+giải)/i;
const VALID_START_RE = /^[A-ZÀ-ỸĐ0-9$\(\[\{"'“‘]/;
const JUNK_ANSWER_RE = /Kéo\s+biểu\s+thức|\[Dedu|Chọn\s+đáp\s+án/i;
const LEAKED_JUNK_SNIPPET_RE = /(?:Đáp\s+án\s+|ĐÁNH\s+GIÁ\s+Đúng\s+hay\s+Sai|o\s+Đúng\s*\|\s*Sai|\|\s*A\.\s*Đúng\s*\|\s*B\.\s*Sai)/i;
const MISSING_FIG_REF_RE = /(?:Hình\s+\d+|như\s+hình\s+vẽ|đồ\s+thị\s+bên|bảng\s+biến\s+thiên\s+sau)/i;
const TF_ANSWER_PATTERN_RE = /\ba\)\s*(?:Đúng|Sai)\b/i;
const DOTS_ONLY_ANSWER_RE = /^\s*[.\-_…\s]+\s*$/;
const MATH_OR_NUM_ANSWER_RE = /[0-9$\\+\-*/^=()\[\]π]|^(?:[ABCD]|Đúng|Sai)$/i;

function hasBrokenFontChar(value: unknown): boolean {
  if (typeof value === 'string') return BROKEN_FONT_RE.test(value) || DISJOINT_MATH_RE.test(value);
  if (Array.isArray(value)) return value.some(hasBrokenFontChar);
  if (value && typeof value === 'object') {
    return Object.values(value).some(hasBrokenFontChar);
  }
  return false;
}

function hasValidBankAnswer(answer: TsaBankQuestion['correctAnswer']): boolean {
  const isInvalidText = (v: string) => {
    const s = v.trim();
    return (
      !s ||
      DOTS_ONLY_ANSWER_RE.test(s) ||
      s === MISSING_ANSWER_PLACEHOLDER ||
      s === 'CHUA_CO_DAP_AN' ||
      s.length > 100 ||
      JUNK_ANSWER_RE.test(s)
    );
  };

  if (typeof answer === 'string') return !isInvalidText(answer);
  if (Array.isArray(answer)) return answer.length > 0 && answer.some((v) => !isInvalidText(v));
  if (answer && typeof answer === 'object') return Object.keys(answer).length > 0;
  return false;
}

export function isValidBankQuestion(q: TsaBankQuestion): boolean {
  const prompt = (q.prompt || '').trim();
  if (prompt.length < 15 || !VALID_START_RE.test(prompt) || LEAKED_SOL_RE.test(prompt)) return false;
  if (
    q.section === 'TOAN' &&
    (NON_MATH_READING_RE.test(prompt) || NON_MATH_SCIENCE_RE.test(prompt) || !MATH_SIGNAL_RE.test(prompt))
  ) {
    return false;
  }
  if (!hasValidBankAnswer(q.correctAnswer)) return false;
  if (!q.explanation || !q.explanation.trim()) return false;
  if (q.section === 'DOC_HIEU' && (!q.group_content || !q.group_content.trim())) return false;

  if (typeof q.correctAnswer === 'string') {
    const ans = q.correctAnswer.trim();
    if (q.section === 'TOAN' && !MATH_OR_NUM_ANSWER_RE.test(ans)) return false;
    if (
      (q.question_type === 'Dien_dap_an_ngan' || q.question_type === 'Trac_nghiem_1_dap_an') &&
      ans.length > 40
    ) {
      return false;
    }
    if (/^[ABCD]$/i.test(ans) && (!q.options || q.options.length < 2)) return false;
  }

  const isTf =
    q.question_type === 'Dung_Sai_4_y' ||
    (typeof q.correctAnswer === 'string' && TF_ANSWER_PATTERN_RE.test(q.correctAnswer));
  if (isTf) {
    const stmtIds = new Set((q.statements || []).map((s) => s.id.trim().toLowerCase()));
    if (!q.statements || q.statements.length < 2 || !['a', 'b'].every((id) => stmtIds.has(id))) {
      return false;
    }
    if (typeof q.correctAnswer === 'string' && q.correctAnswer.trim().length > 40) return false;
  }

  const hasStemTable = /\|.*\|/.test(prompt) && /---/.test(prompt);
  const hasImages = (q.images && q.images.length > 0) || (q.group_images && q.group_images.length > 0);
  if (!hasImages && !hasStemTable && MISSING_FIG_REF_RE.test(prompt)) return false;

  const allFields = [
    q.prompt,
    q.group_title,
    q.group_content,
    q.explanation,
    q.options,
    q.statements,
    q.wordBank,
    q.blanks,
    q.correctAnswer,
  ];
  if (hasBrokenFontChar(allFields)) return false;
  const checkLeaked = (v: unknown): boolean =>
    typeof v === 'string'
      ? LEAKED_JUNK_SNIPPET_RE.test(v)
      : Array.isArray(v)
        ? v.some(checkLeaked)
        : v && typeof v === 'object'
          ? Object.values(v).some(checkLeaked)
          : false;
  if (checkLeaked(allFields)) return false;

  return true;
}

/**
 * CHỨC NĂNG 1: NHẬP ĐỀ & GÁN ID 6 CHỮ SỐ TỰ ĐỘNG (TOAN / DOC_HIEU / KHOA_HOC)
 */
export interface BankImportResult {
  bank: TsaBankQuestion[];
  added: TsaBankQuestion[];
  rejected: number;
  rejectionReasons: Record<string, number>;
}

export function getBankQuestionRejectionReason(q: TsaBankQuestion): string | null {
  if (!hasValidBankAnswer(q.correctAnswer)) return 'thiếu answer';
  if (!q.explanation?.trim()) return 'thiếu explanation';
  const allText = [q.prompt, q.group_content, q.explanation, ...(q.options || []).map((o) => o.text)].join(' ');
  if (allText.includes('∎')) return 'lỗi font ∎';
  if (q.section === 'DOC_HIEU' && !q.group_content?.trim()) return 'DOC_HIEU thiếu passage';
  const hasOptions = Boolean(q.options?.length);
  const answer = q.correctAnswer;
  const hasNonEmptyAnswerMap = Boolean(
    answer && typeof answer === 'object' && !Array.isArray(answer) && Object.keys(answer).length > 0
  );
  const hasNonEmptyAnswerArray = Array.isArray(answer) && answer.length > 0;
  const hasAnswer = hasValidBankAnswer(answer);
  if (['Trac_nghiem_1_dap_an', 'Chon_nhieu_dap_an'].includes(q.question_type) && !hasOptions) {
    if (!hasAnswer) return 'options rỗng';
  }
  if (q.question_type === 'Keo_tha' && !hasOptions) {
    const hasDragAnswer = (hasNonEmptyAnswerMap || hasNonEmptyAnswerArray) && hasAnswer;
    if (!hasDragAnswer) return 'options rỗng';
  }
  return null;
}

export function importQuestionsToBank(
  input: unknown,
  existingBank: TsaBankQuestion[],
  sourceLabel = 'Nhập thủ công',
  options?: { trustedPrebuilt?: boolean }
): BankImportResult {
  const trustedPrebuilt = Boolean(options?.trustedPrebuilt);
  const usedIds = new Set<number>(existingBank.map((q) => q.id));
  const usedFullKeys = new Set<string>(
    existingBank.map((q) => `${q.prompt}\u0000${q.group_id || ''}\u0000${JSON.stringify(q.correctAnswer)}`)
  );
  const added: TsaBankQuestion[] = [];
  let rejected = 0;
  const rejectionReasons: Record<string, number> = {};
  const reject = (reason: string) => {
    rejected += 1;
    rejectionReasons[reason] = (rejectionReasons[reason] || 0) + 1;
  };

  const pushNormalized = (raw: Record<string, unknown>, passageMap?: Map<string, { code: string; passage: Passage }>) => {
    const prompt = String(raw.prompt ?? raw.question ?? raw.content ?? '').trim();
    if (!prompt) {
      reject('question rỗng');
      if (trustedPrebuilt) console.warn('[tsaMathBank] Skipped question: empty prompt', { id: raw.id });
      return;
    }

    const section = normalizeSection(
      raw.section ? String(raw.section) : raw.subject ? String(raw.subject) : undefined,
      `${prompt} ${String(raw.group_content || raw.passage || '')}`
    );
    const qType = mapExamQuestionType(
      typeof raw.question_type === 'string' ? raw.question_type : typeof raw.type === 'string' ? raw.type :
        Array.isArray(raw.statements) ? 'true_false' : Array.isArray(raw.blanks) ? 'drag_drop' : raw.options ? 'single_choice' : 'short_answer'
    );
    const records = (value: unknown): Record<string, unknown>[] => Array.isArray(value)
      ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item))
      : [];
    const statements = records(raw.statements).map((s, i) => ({
      id: String(s.id ?? i + 1), text: String(s.text ?? ''),
      correct: typeof s.correct === 'boolean' ? s.correct : null,
    }));
    const blanks = records(raw.blanks).map((b, i) => ({
      id: String(b.id ?? i + 1), correctWord: String(b.correctWord ?? ''),
    }));

    const diff = classifyDifficulty(
      `${prompt} ${String(raw.explanation || '')}`,
      raw.difficulty ? String(raw.difficulty) : undefined
    );
    const topic = classifyTopic(section, prompt, raw.topic ? String(raw.topic) : undefined);

    let group_id = raw.passage_id ? String(raw.passage_id) : raw.group_id ? String(raw.group_id) : undefined;
    let group_title = raw.group_title ? String(raw.group_title) : undefined;
    let group_content = typeof raw.group_content === 'string' ? raw.group_content : typeof raw.passage === 'string' ? raw.passage : undefined;
    let group_images = Array.isArray(raw.group_images) ? (raw.group_images as string[]) : undefined;

    if (raw.passageId && passageMap?.has(String(raw.passageId))) {
      const pInfo = passageMap.get(String(raw.passageId))!;
      group_id = pInfo.code;
      group_title = pInfo.passage.title;
      group_content = pInfo.passage.content;
      group_images = pInfo.passage.images;
    }

    if (!group_id && (group_content?.trim() || (group_images && group_images.length > 0))) {
      const basis = (group_content || '').trim().slice(0, 300) || (group_images ?? []).join('|');
      group_id = `GRP_${section}_${stableGroupHash(basis)}`;
    }

    const answer = raw.correctAnswer ?? raw.correctOption ?? raw.correctAnswers ?? raw.answer;
    const isPairArray =
      Array.isArray(answer) &&
      answer.length > 0 &&
      answer.every((v) => Array.isArray(v) && v.length === 2);
    let correctAnswer: TsaBankQuestion['correctAnswer'] = typeof answer === 'string' || typeof answer === 'number' || typeof answer === 'boolean'
      ? String(answer)
      : isPairArray
        ? Object.fromEntries((answer as [unknown, unknown][]).map(([k, v]) => [String(k), typeof v === 'boolean' ? v : String(v)]))
        : Array.isArray(answer)
          ? answer.filter((v) => v != null).map(String)
          : answer && typeof answer === 'object'
            ? Object.fromEntries(Object.entries(answer).filter(([, v]) => typeof v === 'string' || typeof v === 'boolean'))
            : '';
    if (correctAnswer === '' || (Array.isArray(correctAnswer) && correctAnswer.length === 0)) {
      if (qType === 'Dung_Sai_4_y' && statements.length > 0) {
        const hasAll = statements.every((s) => typeof s.correct === 'boolean');
        if (hasAll) {
          const map: Record<string, boolean> = {};
          for (const st of statements) {
            map[st.id] = Boolean(st.correct);
          }
          correctAnswer = map;
        } else {
          correctAnswer = MISSING_ANSWER_PLACEHOLDER;
        }
      } else if (qType === 'Keo_tha' && blanks.length > 0) {
        const hasAll = blanks.every((b) => Boolean(b.correctWord));
        if (hasAll) {
          const map: Record<string, string> = {};
          for (const b of blanks) {
            map[b.id] = b.correctWord;
          }
          correctAnswer = map;
        } else {
          correctAnswer = MISSING_ANSWER_PLACEHOLDER;
        }
      } else {
        correctAnswer = MISSING_ANSWER_PLACEHOLDER;
      }
    }

    let cleanPrompt = stripQuestionDisplayTags(
      stripWatermarks(
        prompt
          .replace(/^\s*Câu\s+\d+\s*[:.]\s*/i, '')
          .trim()
      )
    );
    let explanation = raw.explanation
      ? stripWatermarks(String(raw.explanation))
      : raw.solution
        ? stripWatermarks(String(raw.solution))
        : undefined;

    if (!trustedPrebuilt) {
      const leakedMatch = LEAKED_SOL_RE.exec(cleanPrompt);
      if (leakedMatch) {
        if (/^đáp\s+án\s+đúng\s+là/i.test(leakedMatch[1])) return;
        const before = cleanPrompt.slice(0, leakedMatch.index).trim();
        const after = stripWatermarks(cleanPrompt.slice(leakedMatch.index + leakedMatch[0].length))
          .replace(/^[:.\-\s]+/, '')
          .trim();
        if (before.length < 15 || after.length < 12) return;
        cleanPrompt = before;
        if (!explanation) explanation = after;
      }
    }

    const item: TsaBankQuestion = {
      id: 0,
      section,
      topic,
      difficulty: diff,
      question_type: qType,
      group_id,
      group_title,
      group_content: group_content ? stripWatermarks(group_content) : undefined,
      group_images: Array.isArray(group_images) ? group_images.filter((v): v is string => typeof v === 'string') : [],
      prompt: cleanPrompt,
      images: Array.from(new Set([
        ...(Array.isArray(raw.images) ? raw.images.filter((v): v is string => typeof v === 'string' && !!v.trim()) : []),
        ...(typeof raw.image_url === 'string' && raw.image_url.trim() ? [raw.image_url] : []),
      ])),
      options: Array.isArray(raw.options)
        ? raw.options.filter((v) => v != null).map((v, i) => {
            const option: Record<string, unknown> = typeof v === 'object' ? v as Record<string, unknown> : { text: v };
            return { id: String(option.id ?? String.fromCharCode(65 + i)), text: String(option.text ?? '') };
          })
        : raw.options && typeof raw.options === 'object'
          ? Object.entries(raw.options as Record<string, unknown>)
              .filter(([, text]) => text != null && String(text).trim() !== '')
              .map(([id, text]) => ({ id, text: String(text) }))
          : [],
      statements,
      wordBank: Array.isArray(raw.wordBank) ? raw.wordBank.filter((v) => v != null).map(String) : [],
      blanks: blanks.length > 0
        ? blanks
        : qType === 'Keo_tha' && correctAnswer && typeof correctAnswer === 'object' && !Array.isArray(correctAnswer)
          ? Object.entries(correctAnswer).map(([id, word]) => ({ id, correctWord: typeof word === 'boolean' ? (word ? 'Đúng' : 'Sai') : String(word) }))
          : qType === 'Keo_tha' && Array.isArray(correctAnswer)
            ? correctAnswer.map((word, index) => ({ id: String(index + 1), correctWord: String(word) }))
            : blanks,
      correctAnswer,
      acceptedAnswers: Array.isArray(raw.acceptedAnswers)
        ? raw.acceptedAnswers.filter((v) => v != null).map(String)
        : Array.isArray(raw.correctAnswers)
        ? raw.correctAnswers.filter((v) => v != null).map(String)
        : [],
      roundingNote: extractRoundingNote(prompt, qType, raw.roundingNote ? String(raw.roundingNote) : undefined),
      explanation,
      sourceExam: raw.sourceExam
        ? String(raw.sourceExam)
        : raw.source
          ? String(raw.source)
        : raw.source_pdf
          ? String(raw.source_pdf)
          : sourceLabel,
      source: raw.source ? String(raw.source) : undefined,
      source_pdf: raw.source_pdf ? String(raw.source_pdf) : undefined,
      source_file: raw.source_file ? String(raw.source_file) : undefined,
      filename: raw.filename ? String(raw.filename) : undefined,
      pdf: raw.pdf ? String(raw.pdf) : undefined,
      file: raw.file ? String(raw.file) : undefined,
      origin: raw.origin ? String(raw.origin) : undefined,
      page: raw.page as number | string | undefined,
      page_number: raw.page_number as number | string | undefined,
      source_page: raw.source_page as number | string | undefined,
      meta: raw.meta && typeof raw.meta === 'object' ? raw.meta as { source?: string; page?: number | string; [key: string]: unknown } : undefined,
    };
    if (trustedPrebuilt) {
      const rejectionReason = getBankQuestionRejectionReason(item);
      if (rejectionReason) {
        reject(rejectionReason);
        return;
      }
      const rawId = Number(raw.id);
      if (Number.isInteger(rawId) && rawId >= 100000 && rawId <= 999999 && usedIds.has(rawId)) {
        console.warn('[tsaMathBank] Skipped prebuilt question: duplicate 6-digit id', { id: rawId });
        return;
      }
      const fullKey = `${item.prompt}\u0000${item.group_id || ''}\u0000${JSON.stringify(item.correctAnswer)}`;
      if (usedFullKeys.has(fullKey)) {
        console.warn('[tsaMathBank] Skipped prebuilt question: exact duplicate (question + passage_id + answer)', {
          id: raw.id,
          group_id: item.group_id,
        });
        return;
      }
      usedFullKeys.add(fullKey);
      item.id =
        Number.isInteger(rawId) && rawId >= 100000 && rawId <= 999999
          ? (usedIds.add(rawId), rawId)
          : generateUnique6DigitId(usedIds);
      added.push(item);
      return;
    }

    const rejectionReason = getBankQuestionRejectionReason(item);
    if (rejectionReason || !isValidBankQuestion(item)) {
      reject(rejectionReason || 'không đạt kiểm tra chất lượng');
      return;
    }

    const rawId = Number(raw.id);
    item.id =
      Number.isInteger(rawId) && rawId >= 100000 && rawId <= 999999 && !usedIds.has(rawId)
        ? (usedIds.add(rawId), rawId)
        : generateUnique6DigitId(usedIds);
    added.push(item);
  };

  let parsed: unknown = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = input;
      }
    }
  }

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        pushNormalized(item as Record<string, unknown>);
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Partial<Exam> & { questions?: Question[]; passages?: Passage[] };
    if (Array.isArray(obj.questions)) {
      let dlIdx = 1;
      let khIdx = 1;
      const passageMap = new Map<string, { code: string; passage: Passage }>();
      for (const p of Array.isArray(obj.passages) ? obj.passages : []) {
        if (!p || typeof p !== 'object') continue;
        const secHint = normalizeSection(typeof p.section === 'string' ? p.section : undefined, `${p.title ?? ''} ${p.content ?? ''}`);
        const code =
          secHint === 'DOC_HIEU'
            ? buildGroupCode('DOC_HIEU', dlIdx++, String(p.title ?? ''))
            : buildGroupCode('KHOA_HOC', khIdx++, String(p.title ?? ''));
        passageMap.set(p.id, { code, passage: p });
      }
      for (const q of obj.questions) {
        if (q && typeof q === 'object') {
          const secCode = normalizeSection(typeof q.section === 'string' ? q.section : undefined, typeof q.prompt === 'string' ? q.prompt : '');
          pushNormalized(
            {
              ...(q as unknown as Record<string, unknown>),
              section: secCode,
              sourceExam: obj.title || sourceLabel,
            },
            passageMap
          );
        }
      }
    } else {
      pushNormalized(obj as unknown as Record<string, unknown>);
    }
  } else if (typeof parsed === 'string') {
    const blocks = parsed
      .split(/\n(?=(?:Câu\s+\d+\s*[.:]|Q\d+[.:]|\[\s*Mức\s*[123]\s*\]))/gi)
      .map((b) => b.trim())
      .filter(Boolean);

    for (const block of blocks) {
      const cleaned = block.replace(/^(?:Câu\s+\d+\s*[.:]\s*|Q\d+[.:]\s*)/i, '').trim();
      if (!cleaned) continue;

      const optRegex = /(?:^|\n)\s*([A-D])\.\s+([^\n]+)/g;
      const options: { id: string; text: string }[] = [];
      let m: RegExpExecArray | null;
      while ((m = optRegex.exec(cleaned)) !== null) {
        options.push({ id: m[1], text: m[2].trim() });
      }

      const tfRegex = /(?:^|\n)\s*([a-d])[.)]\s+([^\n]+)/g;
      const statements: { id: string; text: string; correct: boolean | null }[] = [];
      if (options.length === 0) {
        let tm: RegExpExecArray | null;
        while ((tm = tfRegex.exec(cleaned)) !== null) {
          statements.push({ id: tm[1], text: tm[2].trim(), correct: null });
        }
      }

      const ansMatch = cleaned.match(/(?:Đáp án|Answer|ĐA)\s*[:\-]\s*([^\n]+)/i);
      const ansText = ansMatch ? ansMatch[1].trim() : MISSING_ANSWER_PLACEHOLDER;

      const promptOnly = cleaned
        .replace(/(?:^|\n)\s*[A-D]\.\s+[^\n]+/g, '')
        .replace(/(?:^|\n)\s*[a-d][.)]\s+[^\n]+/g, '')
        .replace(/(?:Đáp án|Answer|ĐA)\s*[:\-]\s*[^\n]+/gi, '')
        .trim();

      const qType =
        options.length >= 2
          ? 'single_choice'
          : statements.length >= 2
          ? 'true_false'
          : /\[\[blank_\d+\]\]|\[blank_\d+\]/i.test(promptOnly)
          ? 'drag_drop'
          : 'short_answer';

      pushNormalized({
        prompt: promptOnly || cleaned,
        question_type: qType,
        options: options.length >= 2 ? options : undefined,
        statements: statements.length >= 2 ? statements : undefined,
        correctAnswer: ansText,
      });
    }
  }

  return { bank: [...existingBank, ...added], added, rejected, rejectionReasons };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * CHỨC NĂNG 2: TRỘN ĐỀ NGẪU NHIÊN CHUẨN MA TRẬN TSA (Toán 40 / Đọc hiểu 20 / Khoa học 40 / Full 100)
 * Giữ nguyên cụm ngữ liệu (group_id) cho Đọc hiểu & Khoa học.
 */
export function generateMatrixExam(
  bank: TsaBankQuestion[],
  mode: MatrixExamResult['mode'] = 'TOAN_40'
): MatrixExamResult {
  const usedIds = new Set<number>();
  const selected: TsaBankQuestion[] = [];
  const matrix: MatrixSlotSummary[] = [];
  const notes: string[] = [];

  const pickMathSection = (targetCount: number) => {
    const mathPool = bank.filter((q) => q.section === 'TOAN');
    const topicTargets: Record<TsaToanTopic, number> = {
      Giai_tich_Ham_so: Math.round(targetCount * 0.38),
      To_hop_Xac_suat_Thong_ke: Math.round(targetCount * 0.23),
      Hinh_hoc_Oxyz: Math.round(targetCount * 0.24),
      Dai_so_Day_so_So_hoc: 0,
    };
    topicTargets.Dai_so_Day_so_So_hoc = Math.max(
      0,
      targetCount - topicTargets.Giai_tich_Ham_so - topicTargets.To_hop_Xac_suat_Thong_ke - topicTargets.Hinh_hoc_Oxyz
    );

    const diffRatios: Record<TsaDifficulty, number> = { M1: 0.25, M2: 0.45, M3: 0.3 };

    for (const topic of TOAN_TOPICS) {
      const tCount = topicTargets[topic];
      const m1 = Math.round(tCount * diffRatios.M1);
      const m2 = Math.round(tCount * diffRatios.M2);
      const m3 = Math.max(0, tCount - m1 - m2);
      const perDiff: Record<TsaDifficulty, number> = { M1: m1, M2: m2, M3: m3 };

      for (const diff of ['M1', 'M2', 'M3'] as TsaDifficulty[]) {
        const needed = perDiff[diff];
        if (needed === 0) continue;
        const picked: TsaBankQuestion[] = [];
        let fb: string | undefined;

        const exact = shuffleArray(
          mathPool.filter((q) => !usedIds.has(q.id) && q.topic === topic && q.difficulty === diff)
        );
        for (const q of exact) {
          if (picked.length >= needed) break;
          usedIds.add(q.id);
          picked.push(q);
        }

        if (picked.length < needed) {
          const sameTopic = shuffleArray(
            mathPool.filter((q) => !usedIds.has(q.id) && q.topic === topic)
          );
          for (const q of sameTopic) {
            if (picked.length >= needed) break;
            usedIds.add(q.id);
            picked.push(q);
          }
          if (picked.length > 0 && exact.length < needed) {
            fb = `Thiếu ${topic}/${diff}, đã bù cùng chuyên đề.`;
          }
        }

        if (picked.length < needed) {
          const anyMath = shuffleArray(mathPool.filter((q) => !usedIds.has(q.id)));
          for (const q of anyMath) {
            if (picked.length >= needed) break;
            usedIds.add(q.id);
            picked.push(q);
          }
          fb = `Kho thiếu ${topic}/${diff} (${exact.length}/${needed}), đã bù từ chuyên đề Toán khác.`;
        }

        if (fb) notes.push(fb);
        selected.push(...picked);
        matrix.push({
          topic,
          difficulty: diff,
          target: needed,
          actual: picked.length,
          ids: picked.map((q) => q.id),
          fallbackNote: fb,
        });
      }
    }
  };

  const pickClusteredSection = (section: 'DOC_HIEU' | 'KHOA_HOC', targetCount: number) => {
    const pool = bank.filter((q) => q.section === section && !usedIds.has(q.id));
    const clusters = new Map<string, TsaBankQuestion[]>();

    for (const q of pool) {
      const gid = q.group_id || `single-${q.id}`;
      const list = clusters.get(gid) || [];
      list.push(q);
      clusters.set(gid, list);
    }

    // Keep original question order within each cluster
    const allClusters = Array.from(clusters.values()).map((grp) =>
      [...grp].sort((a, b) => a.id - b.id)
    );

    const minPreferred = section === 'DOC_HIEU' ? 6 : 4;
    const maxPreferred = section === 'DOC_HIEU' ? 10 : 7;

    const preferred = shuffleArray(
      allClusters.filter((g) => g.length >= minPreferred && g.length <= maxPreferred)
    );
    const medium = shuffleArray(
      allClusters.filter((g) => g.length >= 3 && (g.length < minPreferred || g.length > maxPreferred))
    );
    const stubs = shuffleArray(allClusters.filter((g) => g.length < 3));

    let count = 0;
    const takeCluster = (groupQs: TsaBankQuestion[], allowExceed: boolean) => {
      if (count >= targetCount) return;
      if (!allowExceed && count + groupQs.length > targetCount + 2) return;
      for (const q of groupQs) {
        if (count >= targetCount) break;
        usedIds.add(q.id);
        selected.push(q);
        count++;
      }
    };

    for (const grp of preferred) takeCluster(grp, false);
    if (count < targetCount) {
      for (const grp of medium) takeCluster(grp, false);
    }
    if (count < targetCount) {
      for (const grp of [...preferred, ...medium]) {
        if (grp.some((q) => usedIds.has(q.id))) continue;
        takeCluster(grp, true);
      }
    }
    if (count < targetCount) {
      for (const grp of stubs) takeCluster(grp, true);
    }
    if (count < targetCount) {
      notes.push(`Kho ${section} hiện có ${count}/${targetCount} câu.`);
    }
  };

  if (mode === 'TOAN_40') {
    pickMathSection(40);
  } else if (mode === 'DOC_HIEU_20') {
    pickClusteredSection('DOC_HIEU', 20);
  } else if (mode === 'KHOA_HOC_40') {
    pickClusteredSection('KHOA_HOC', 40);
  } else {
    pickMathSection(40);
    pickClusteredSection('DOC_HIEU', 20);
    pickClusteredSection('KHOA_HOC', 40);
  }

  return {
    mode,
    questions: selected,
    matrix,
    notes,
    generatedAt: new Date().toISOString(),
  };
}

/** Convert MatrixExamResult into standard TSA Exam object ready for Supabase publish. */
export function convertMatrixResultToExam(result: MatrixExamResult, title?: string): Exam {
  const examId = `tsa-bank-${Date.now()}`;
  const sections: ExamSection[] = [];
  const passages: Passage[] = [];
  const questions: Question[] = [];
  const passageSeen = new Set<string>();

  const secDefs: { sec: TsaSection; id: string; title: string; duration_minutes: number }[] = [
    { sec: 'TOAN', id: 'sec-toan', title: 'Phần 1: Tư duy Toán học', duration_minutes: 60 },
    { sec: 'DOC_HIEU', id: 'sec-doc-hieu', title: 'Phần 2: Tư duy Đọc hiểu', duration_minutes: 30 },
    {
      sec: 'KHOA_HOC',
      id: 'sec-khoa-hoc',
      title: 'Phần 3: Tư duy Khoa học / Giải quyết vấn đề',
      duration_minutes: 60,
    },
  ];

  for (const def of secDefs) {
    const qs = result.questions.filter((q) => q.section === def.sec);
    if (qs.length === 0) continue;
    sections.push({
      id: def.id,
      title: def.title,
      duration_minutes: def.duration_minutes,
    });

    for (const bq of qs) {
      let passageId: string | undefined;
      if (bq.group_content || (bq.group_images && bq.group_images.length > 0)) {
        const gid = bq.group_id || `single-${bq.id}`;
        passageId = `p-${gid}`;
        if (!passageSeen.has(passageId)) {
          passageSeen.add(passageId);
          passages.push({
            id: passageId,
            title: isInternalPassageCode(bq.group_title) ? '' : (bq.group_title || ''),
            section: def.title,
            sectionId: def.id,
            content: formatPassageText(bq.group_content || ''),
            images: bq.group_images,
          });
        }
      }

      const qType = toAppQuestionType(bq.question_type);
      questions.push({
        id: `q-${bq.id}`,
        type: qType,
        section: def.title,
        sectionId: def.id,
        passageId,
        prompt: stripQuestionDisplayTags(bq.prompt),
        images: bq.images,
        options: bq.options,
        correctOption:
          qType === 'single_choice' && typeof bq.correctAnswer === 'string'
            ? bq.correctAnswer
            : undefined,
        statements: bq.statements?.map((s) => ({
          id: s.id,
          text: s.text,
          correct: Boolean(s.correct),
        })),
        wordBank: bq.wordBank,
        blanks: bq.blanks,
        correctAnswers:
          qType === 'short_answer'
            ? bq.acceptedAnswers && bq.acceptedAnswers.length > 0
              ? bq.acceptedAnswers
              : typeof bq.correctAnswer === 'string'
              ? [bq.correctAnswer]
              : undefined
            : qType === 'multiple_choice_multi' && Array.isArray(bq.correctAnswer)
            ? bq.correctAnswer
            : undefined,
        explanation: bq.explanation,
      });
    }
  }

  const totalDuration = sections.reduce((acc, s) => acc + s.duration_minutes, 0);

  return {
    id: examId,
    title:
      title ||
      `Đề trộn TSA (${result.questions.length} câu) — ${new Date().toLocaleDateString('vi-VN')}`,
    description:
      'Trộn từ Ngân hàng đề TSA chuẩn hóa (ID 6 chữ số, phân bổ ma trận & quy tắc All-or-Nothing).',
    exam_type: 'TSA',
    duration_minutes: totalDuration || 60,
    sections,
    passages,
    questions,
    created_at: new Date().toISOString(),
  };
}

/**
 * CHỨC NĂNG 3: TRA CỨU CÂU HỎI BẰNG ID 6 CHỮ SỐ
 */
export function lookupQuestionsByIds(
  bank: TsaBankQuestion[],
  query: string
): { found: TsaBankQuestion[]; notFound: number[] } {
  const matches = query.match(/\b\d{6}\b/g) || [];
  const requestedIds = Array.from(new Set(matches.map((m) => Number(m))));
  const byId = new Map(bank.map((q) => [q.id, q]));
  const found: TsaBankQuestion[] = [];
  const notFound: number[] = [];

  for (const id of requestedIds) {
    const hit = byId.get(id);
    if (hit) found.push(hit);
    else notFound.push(id);
  }
  return { found, notFound };
}

/** Format answer concisely for table/export display */
export function formatBankAnswer(q: TsaBankQuestion): string {
  const formatValue = (value: string) => {
    const cleaned = value
      .replace(/^a,\s*/i, '')
      .replace(/^Ô\s*trống\s*\d*\s*:\s*/i, '')
      .trim();
    return !cleaned || cleaned === MISSING_ANSWER_PLACEHOLDER || cleaned === 'CHUA_CO_DAP_AN'
      ? 'Chưa có đáp án'
      : cleaned;
  };
  if (typeof q.correctAnswer === 'string') return formatValue(q.correctAnswer);
  if (Array.isArray(q.correctAnswer)) {
    const deduped: string[] = [];
    const seenNum = new Set<string>();
    for (const item of q.correctAnswer) {
      const formatted = formatValue(item);
      const normKey = formatted.replace(/,/g, '.');
      if (!seenNum.has(normKey)) {
        seenNum.add(normKey);
        deduped.push(formatted);
      }
    }
    return deduped.join(', ') || 'Chưa có đáp án';
  }
  if (q.correctAnswer && typeof q.correctAnswer === 'object') {
    const entries = Object.entries(q.correctAnswer);
    if (entries.length === 0) return 'Chưa có đáp án';
    if (entries.length === 1 && typeof entries[0][1] === 'string' && !/^(Đúng|Sai)$/i.test(entries[0][1].trim())) {
      return formatValue(entries[0][1]);
    }
    return entries
      .map(([k, v]) => `${k.replace(/^blank_(\d+)$/i, 'Ô trống $1')}: ${typeof v === 'boolean' ? (v ? 'Đúng' : 'Sai') : formatValue(v)}`)
      .join('; ');
  }
  return 'Chưa có đáp án';
}

/** Wrap bare LaTeX commands in $...$ so KaTeX renders quick-answer tables cleanly */
export function formatBankAnswerForLatex(q: TsaBankQuestion): string {
  const raw = formatBankAnswer(q);
  if (!raw || raw.includes('$')) return raw;
  if (/\\(?:sqrt|frac|text|pi|cdot|times|pm|mp|infty|approx|le|ge|neq|ne|cup|cap|in|notin|subset|forall|exists|rightarrow|Rightarrow|Leftrightarrow|sum|int|lim|alpha|beta|gamma|Delta|sin|cos|tan|log|ln)\b/.test(raw)) {
    return `$${raw}$`;
  }
  return raw;
}

/** Export exact requested pipe-delimited Markdown table + summary count */
export function formatBankAsStandardExport(questions: TsaBankQuestion[]): string {
  const header =
    'ID (6 số) | Phần | Dạng | Độ khó | Loại câu | Cụm ngữ liệu | Nội dung | Đáp án | Lưu ý định dạng/bẫy | Lời giải\n' +
    '---|---|---|---|---|---|---|---|---|---';

  const clean = (s?: string) => (s || '—').replace(/\r?\n/g, ' <br> ').replace(/\|/g, '\\|').trim();
  const rows = questions.map((q) =>
    [
      q.id,
      q.section,
      q.topic,
      q.difficulty,
      q.question_type,
      q.group_id || '—',
      clean(q.prompt),
      clean(formatBankAnswer(q)),
      clean(q.roundingNote),
      clean(q.explanation),
    ].join(' | ')
  );

  const toan = questions.filter((q) => q.section === 'TOAN').length;
  const doc = questions.filter((q) => q.section === 'DOC_HIEU').length;
  const kh = questions.filter((q) => q.section === 'KHOA_HOC').length;

  return `${header}\n${rows.join('\n')}\n\nTổng số câu đã nạp vào kho: ${questions.length} câu (Toán: ${toan}, Đọc hiểu: ${doc}, Khoa học: ${kh})`;
}
