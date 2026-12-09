import type { Exam, Question, QuestionType } from '../types/exam';

export type TsaMathTopic = 'GT' | 'THXS' | 'HH' | 'DS';
export type TsaMathDifficulty = 'M1' | 'M2' | 'M3';
export type TsaBankQuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'true_false'
  | 'drag_drop'
  | 'short_answer';

export const TSA_TOPIC_LABELS: Record<TsaMathTopic, string> = {
  GT: 'Giải tích & Hàm số',
  THXS: 'Tổ hợp - Xác suất - Thống kê',
  HH: 'Hình học không gian & Oxyz',
  DS: 'Đại số, Dãy số & Số học',
};

export const TSA_DIFFICULTY_LABELS: Record<TsaMathDifficulty, string> = {
  M1: 'Tái hiện (nhận biết, thông hiểu)',
  M2: 'Suy luận (vận dụng nhiều bước)',
  M3: 'Bậc cao (mô hình hóa tối ưu, xác suất cây, quy luật lặp)',
};

export const TSA_TYPE_LABELS: Record<TsaBankQuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multi_choice: 'Trắc nghiệm nhiều đáp án',
  true_false: 'Đúng / Sai nhiều ý',
  drag_drop: 'Kéo thả ô trống',
  short_answer: 'Điền số / Trả lời ngắn',
};

export interface TsaBankQuestion {
  id: number; // Unique 6-digit integer: 100000..999999
  topic: TsaMathTopic;
  difficulty: TsaMathDifficulty;
  question_type: TsaBankQuestionType;
  prompt: string;
  images?: string[];
  options?: { id: string; text: string }[];
  statements?: { id: string; text: string; correct: boolean }[];
  wordBank?: string[];
  blanks?: { id: string; correctWord: string }[];
  correctAnswer: string | string[] | Record<string, string> | Record<string, boolean>;
  acceptedAnswers?: string[];
  roundingNote?: string;
  explanation?: string;
  sourceExam?: string;
}

export interface MatrixCellInfo {
  topic: TsaMathTopic;
  difficulty: TsaMathDifficulty;
  targetCount: number;
  actualCount: number;
  selectedIds: number[];
}

export interface MatrixExamResult {
  totalQuestions: number;
  generatedAt: string;
  matrixCells: MatrixCellInfo[];
  topicTotals: Record<TsaMathTopic, { target: number; actual: number }>;
  difficultyTotals: Record<TsaMathDifficulty, { target: number; actual: number }>;
  shortageNotes: string[];
  questions: TsaBankQuestion[];
  quickAnswerKey: Array<{
    order: number;
    id: number;
    topic: TsaMathTopic;
    difficulty: TsaMathDifficulty;
    question_type: TsaBankQuestionType;
    answerText: string;
  }>;
}

const TOPICS: TsaMathTopic[] = ['GT', 'THXS', 'HH', 'DS'];
const DIFFICULTIES: TsaMathDifficulty[] = ['M1', 'M2', 'M3'];

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function generateUnique6DigitId(usedIds: Set<number>): number {
  for (let attempt = 0; attempt < 2000; attempt++) {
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
  throw new Error('Ngân hàng đã đạt giới hạn tối đa mã ID 6 chữ số.');
}

export function classifyMathTopic(text: string): TsaMathTopic {
  const norm = stripAccents(text);
  if (
    norm.includes('oxyz') ||
    norm.includes('mat cau') ||
    norm.includes('mat phang') ||
    norm.includes('lang tru') ||
    norm.includes('khoi chop') ||
    norm.includes('hinh chop') ||
    norm.includes('khoi tru') ||
    norm.includes('hinh vuong') ||
    norm.includes('tam giac') ||
    norm.includes('thiet dien') ||
    norm.includes('khoi lap phuong') ||
    norm.includes('khoi tron xoay') ||
    norm.includes('toa do')
  ) {
    return 'HH';
  }
  if (
    norm.includes('xac suat') ||
    norm.includes('ngau nhien') ||
    norm.includes('trung vi') ||
    norm.includes('phuong sai') ||
    norm.includes('thong ke') ||
    norm.includes('tan so') ||
    norm.includes('mot') ||
    norm.includes('tap con') ||
    norm.includes('phan tu') ||
    norm.includes('tin hieu') ||
    norm.includes('bang so lieu')
  ) {
    return 'THXS';
  }
  if (
    norm.includes('day so') ||
    norm.includes('truy hoi') ||
    norm.includes('cap so') ||
    norm.includes('giai thua') ||
    norm.includes('nguyen to') ||
    norm.includes('mersenne') ||
    norm.includes('log_') ||
    norm.includes('logarit') ||
    norm.includes('phuong trinh') ||
    norm.includes('luong giac') ||
    norm.includes('cot(') ||
    norm.includes('sin(') ||
    norm.includes('cos(')
  ) {
    return 'DS';
  }
  return 'GT';
}

export function classifyMathDifficulty(
  text: string,
  qType: TsaBankQuestionType
): TsaMathDifficulty {
  const norm = stripAccents(text);
  if (
    norm.includes('nho nhat') ||
    norm.includes('lon nhat') ||
    norm.includes('toi uu') ||
    norm.includes('truy hoi') ||
    norm.includes('mersenne') ||
    norm.includes('hinh tron xoay') ||
    norm.includes('khong the phan biet') ||
    norm.includes('duong truyen') ||
    norm.includes('tiem can den') ||
    norm.includes('nghin') ||
    norm.includes('tham so m') ||
    norm.includes('3a + 6b') ||
    norm.includes('8m')
  ) {
    return 'M3';
  }
  if (
    qType === 'true_false' ||
    qType === 'drag_drop' ||
    qType === 'short_answer' ||
    norm.includes('tinh') ||
    norm.includes('tim') ||
    norm.includes('gioi han') ||
    norm.includes('tiep tuyen') ||
    norm.includes('dong bien') ||
    norm.includes('nghich bien')
  ) {
    return 'M2';
  }
  return 'M1';
}

export function extractRoundingOrTrapNote(
  text: string,
  qType: TsaBankQuestionType
): string | undefined {
  const notes: string[] = [];
  if (qType === 'true_false' || qType === 'multi_choice' || qType === 'drag_drop') {
    notes.push('Quy tắc All-or-Nothing: phải đúng toàn bộ các ý/ô mới đạt điểm tối đa.');
  }
  const roundMatch = text.match(/\(([^)]*(?:làm tròn|đơn vị|phân số tối giản|kết quả)[^)]*)\)/i);
  if (roundMatch) {
    notes.push(`Lưu ý đề bài: ${roundMatch[1].trim()}.`);
  }
  if (qType === 'short_answer' && !roundMatch) {
    notes.push('Điền đúng số hoặc phân số/đáp án ngắn gọn (hệ thống chấp nhận dấu chấm hoặc phẩy thập phân).');
  }
  return notes.length > 0 ? notes.join(' ') : undefined;
}

function mapQuestionType(rawType?: string): TsaBankQuestionType {
  const t = String(rawType || '').toLowerCase();
  if (t === 'multiple_choice_multi' || t === 'multiple_choice' || t === 'multi_choice') {
    return 'multi_choice';
  }
  if (t === 'true_false') return 'true_false';
  if (t === 'drag_drop' || t === 'drag_and_drop') return 'drag_drop';
  if (t === 'short_answer') return 'short_answer';
  return 'single_choice';
}

export function formatCorrectAnswerText(q: TsaBankQuestion): string {
  if (q.question_type === 'single_choice') {
    return String(q.correctAnswer || '');
  }
  if (q.question_type === 'multi_choice') {
    return Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : String(q.correctAnswer || '');
  }
  if (q.question_type === 'true_false') {
    if (q.statements && q.statements.length > 0) {
      return q.statements
        .map((s, idx) => `${String.fromCharCode(97 + idx)}) ${s.correct ? 'Đúng' : 'Sai'}`)
        .join(' | ');
    }
    if (q.correctAnswer && typeof q.correctAnswer === 'object' && !Array.isArray(q.correctAnswer)) {
      return Object.entries(q.correctAnswer)
        .map(([k, v]) => `${k}: ${v ? 'Đúng' : 'Sai'}`)
        .join(' | ');
    }
  }
  if (q.question_type === 'drag_drop') {
    if (q.blanks && q.blanks.length > 0) {
      return q.blanks.map((b, i) => `Ô ${i + 1}: ${b.correctWord}`).join(' | ');
    }
    if (q.correctAnswer && typeof q.correctAnswer === 'object' && !Array.isArray(q.correctAnswer)) {
      return Object.entries(q.correctAnswer)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' | ');
    }
  }
  return Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0
    ? q.acceptedAnswers[0]
    : String(q.correctAnswer || '');
}

/**
 * [CHỨC NĂNG 1] Nhập đề từ JSON / Exam / Text thô & Gán ID 6 chữ số + phân loại tự động
 */
export function importQuestionsToBank(
  rawInput: unknown,
  existingBank: TsaBankQuestion[],
  sourceLabel = 'Nhập thủ công'
): { added: TsaBankQuestion[]; bank: TsaBankQuestion[] } {
  const usedIds = new Set<number>(existingBank.map((q) => q.id));
  const added: TsaBankQuestion[] = [];

  // Normalize rawInput into array of question-like objects
  let items: Record<string, unknown>[] = [];
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      return importQuestionsToBank(parsed, existingBank, sourceLabel);
    }
    // Parse raw text / Markdown questions split by "Câu X."
    const blocks = trimmed.split(/(?=(?:^|\n)\s*Câu\s+\d+\s*[.:])/gi).filter((b) => b.trim());
    items = blocks.map((blk) => ({
      prompt: blk.replace(/^\s*Câu\s+\d+\s*[.:]\s*/i, '').trim(),
      question_type: 'short_answer',
      correct_answer: '',
    }));
  } else if (Array.isArray(rawInput)) {
    items = rawInput.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  } else if (rawInput && typeof rawInput === 'object') {
    const obj = rawInput as Record<string, unknown>;
    if (Array.isArray(obj.sections)) {
      const mathSec = (obj.sections as Record<string, unknown>[]).find(
        (s) =>
          s.section_id === 'MATH_THINKING' ||
          String(s.section_name || s.title || '').toLowerCase().includes('toán')
      );
      const targetSections = mathSec ? [mathSec] : (obj.sections as Record<string, unknown>[]);
      for (const sec of targetSections) {
        if (Array.isArray(sec.questions)) {
          items.push(...(sec.questions as Record<string, unknown>[]));
        }
      }
    } else if (Array.isArray(obj.questions)) {
      items = (obj.questions as Record<string, unknown>[]).filter((q) => {
        const sec = String(q.section || q.sectionId || '').toLowerCase();
        return !sec || sec.includes('toán') || sec.includes('math');
      });
    }
  }

  for (const raw of items) {
    const prompt = String(raw.prompt ?? raw.content ?? raw.question ?? '').trim();
    if (!prompt) continue;

    const rawId = Number(raw.id);
    const id =
      Number.isInteger(rawId) && rawId >= 100000 && rawId <= 999999 && !usedIds.has(rawId)
        ? (usedIds.add(rawId), rawId)
        : generateUnique6DigitId(usedIds);

    const qType = mapQuestionType(String(raw.question_type ?? raw.type ?? 'single_choice'));
    const rawTopic = String(raw.topic ?? '').toUpperCase();
    const topic: TsaMathTopic = TOPICS.includes(rawTopic as TsaMathTopic)
      ? (rawTopic as TsaMathTopic)
      : classifyMathTopic(prompt);

    const rawDiff = String(raw.difficulty ?? '').toUpperCase();
    const difficulty: TsaMathDifficulty = DIFFICULTIES.includes(rawDiff as TsaMathDifficulty)
      ? (rawDiff as TsaMathDifficulty)
      : classifyMathDifficulty(prompt, qType);

    const statements = Array.isArray(raw.statements)
      ? (raw.statements as Array<{ id?: string; text?: string; correct?: boolean }>).map((s, i) => ({
          id: String(s.id ?? `s${i + 1}`),
          text: String(s.text ?? ''),
          correct: Boolean(s.correct),
        }))
      : Array.isArray(raw.sub_items)
        ? (raw.sub_items as Array<{ id?: string; text?: string; correct_answer?: boolean }>).map((s, i) => ({
            id: String(s.id ?? `s${i + 1}`),
            text: String(s.text ?? ''),
            correct: Boolean(s.correct_answer),
          }))
        : undefined;

    const blanks = Array.isArray(raw.blanks)
      ? (raw.blanks as Array<{ id?: string; correctWord?: string }>).map((b, i) => ({
          id: String(b.id ?? `b${i + 1}`),
          correctWord: String(b.correctWord ?? ''),
        }))
      : qType === 'drag_drop' &&
          raw.correct_answer &&
          typeof raw.correct_answer === 'object' &&
          !Array.isArray(raw.correct_answer)
        ? Object.entries(raw.correct_answer as Record<string, unknown>).map(([k, v]) => ({
            id: k,
            correctWord: String(v ?? ''),
          }))
        : undefined;

    const wordBank = Array.isArray(raw.wordBank)
      ? raw.wordBank.map(String)
      : Array.isArray(raw.drag_pool)
        ? raw.drag_pool.map(String)
        : undefined;

    let correctAnswer: TsaBankQuestion['correctAnswer'] = '';
    if (qType === 'single_choice') {
      correctAnswer = String(raw.correctOption ?? raw.correct_answer ?? 'A');
    } else if (qType === 'multi_choice') {
      correctAnswer = Array.isArray(raw.correctAnswers)
        ? raw.correctAnswers.map(String)
        : Array.isArray(raw.correct_answer)
          ? raw.correct_answer.map(String)
          : [];
    } else if (qType === 'true_false') {
      const map: Record<string, boolean> = {};
      for (const s of statements || []) map[s.id] = s.correct;
      correctAnswer = map;
    } else if (qType === 'drag_drop') {
      const map: Record<string, string> = {};
      for (const b of blanks || []) map[b.id] = b.correctWord;
      correctAnswer = map;
    } else {
      correctAnswer = Array.isArray(raw.accepted_answers) && raw.accepted_answers.length > 0
        ? String(raw.accepted_answers[0])
        : Array.isArray(raw.correctAnswers) && raw.correctAnswers.length > 0
          ? String(raw.correctAnswers[0])
          : String(raw.correct_answer ?? '');
    }

    const acceptedAnswers = Array.isArray(raw.acceptedAnswers)
      ? raw.acceptedAnswers.map(String)
      : Array.isArray(raw.accepted_answers)
        ? raw.accepted_answers.map(String)
        : Array.isArray(raw.correctAnswers)
          ? raw.correctAnswers.map(String)
          : typeof correctAnswer === 'string' && correctAnswer
            ? [correctAnswer]
            : undefined;

    const cleanPrompt =
      qType === 'drag_drop'
        ? prompt.replace(/(?<!\[)\[(blank_[a-zA-Z0-9_-]+|b\d+)\](?!\])/g, '[[$1]]')
        : prompt;

    added.push({
      id,
      topic,
      difficulty,
      question_type: qType,
      prompt: cleanPrompt,
      ...(Array.isArray(raw.images) && raw.images.length > 0 ? { images: raw.images.map(String) } : {}),
      ...(Array.isArray(raw.options) ? { options: raw.options as { id: string; text: string }[] } : {}),
      ...(statements ? { statements } : {}),
      ...(wordBank ? { wordBank } : {}),
      ...(blanks ? { blanks } : {}),
      correctAnswer,
      ...(acceptedAnswers ? { acceptedAnswers } : {}),
      roundingNote: String(raw.roundingNote ?? '') || extractRoundingOrTrapNote(cleanPrompt, qType),
      ...(raw.explanation ? { explanation: String(raw.explanation) } : {}),
      sourceExam: String(raw.sourceExam ?? sourceLabel),
    });
  }

  return {
    added,
    bank: [...existingBank, ...added],
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function allocateCounts(total: number, weights: number[]): number[] {
  const raw = weights.map((w) => w * total);
  const floors = raw.map((x) => Math.floor(x));
  let rem = total - floors.reduce((a, b) => a + b, 0);
  const remainders = raw.map((x, idx) => ({ idx, frac: x - floors[idx] })).sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainders.length && rem > 0; i++) {
    floors[remainders[i].idx]++;
    rem--;
  }
  return floors;
}

/**
 * [CHỨC NĂNG 2] Trộn đề ngẫu nhiên chuẩn Ma trận TSA (mặc định 40 câu / 60 phút)
 */
export function generateMatrixExam(
  bank: TsaBankQuestion[],
  requestedCount = 40
): MatrixExamResult {
  const total = Math.max(1, Math.min(requestedCount, bank.length));
  // Standard TSA weights: GT 40% (16/40), THXS 22.5% (9/40), HH 22.5% (9/40), DS 15% (6/40)
  const topicCounts = allocateCounts(total, [0.4, 0.225, 0.225, 0.15]);
  // Difficulty weights: M1 25% (10/40), M2 45% (18/40), M3 30% (12/40)
  const diffCounts = allocateCounts(total, [0.25, 0.45, 0.3]);

  // Build 4x3 target matrix matching both topic & difficulty totals
  const targetMatrix: Record<TsaMathTopic, Record<TsaMathDifficulty, number>> = {
    GT: { M1: 0, M2: 0, M3: 0 },
    THXS: { M1: 0, M2: 0, M3: 0 },
    HH: { M1: 0, M2: 0, M3: 0 },
    DS: { M1: 0, M2: 0, M3: 0 },
  };
  const diffRem = [...diffCounts];
  TOPICS.forEach((t, tIdx) => {
    const rowAlloc = allocateCounts(topicCounts[tIdx], [0.25, 0.45, 0.3]);
    DIFFICULTIES.forEach((d, dIdx) => {
      targetMatrix[t][d] = rowAlloc[dIdx];
      diffRem[dIdx] -= rowAlloc[dIdx];
    });
  });

  const usedIds = new Set<number>();
  const shuffledBank = shuffle(bank);
  const selectedByCell: Record<TsaMathTopic, Record<TsaMathDifficulty, TsaBankQuestion[]>> = {
    GT: { M1: [], M2: [], M3: [] },
    THXS: { M1: [], M2: [], M3: [] },
    HH: { M1: [], M2: [], M3: [] },
    DS: { M1: [], M2: [], M3: [] },
  };
  const shortageNotes: string[] = [];

  const takeFromPool = (predicate: (q: TsaBankQuestion) => boolean, need: number): TsaBankQuestion[] => {
    const picked: TsaBankQuestion[] = [];
    for (const q of shuffledBank) {
      if (picked.length >= need) break;
      if (usedIds.has(q.id)) continue;
      if (predicate(q)) {
        usedIds.add(q.id);
        picked.push(q);
      }
    }
    return picked;
  };

  // Pass 1: exact (topic, difficulty) matches
  for (const t of TOPICS) {
    for (const d of DIFFICULTIES) {
      const target = targetMatrix[t][d];
      if (target <= 0) continue;
      const exact = takeFromPool((q) => q.topic === t && q.difficulty === d, target);
      selectedByCell[t][d].push(...exact);
    }
  }

  // Pass 2: compensate shortages from nearest difficulty in same topic, then same difficulty, then any remaining
  for (const t of TOPICS) {
    for (const d of DIFFICULTIES) {
      const target = targetMatrix[t][d];
      const missing = target - selectedByCell[t][d].length;
      if (missing <= 0) continue;

      const adjDiffs = d === 'M1' ? ['M2', 'M3'] : d === 'M2' ? ['M1', 'M3'] : ['M2', 'M1'];
      let compensated = 0;

      // Same topic, adjacent difficulty
      for (const ad of adjDiffs) {
        if (compensated >= missing) break;
        const extra = takeFromPool((q) => q.topic === t && q.difficulty === ad, missing - compensated);
        selectedByCell[t][d].push(...extra);
        compensated += extra.length;
      }

      // Any topic, same difficulty
      if (compensated < missing) {
        const extra = takeFromPool((q) => q.difficulty === d, missing - compensated);
        selectedByCell[t][d].push(...extra);
        compensated += extra.length;
      }

      // Any remaining question in bank
      if (compensated < missing) {
        const extra = takeFromPool(() => true, missing - compensated);
        selectedByCell[t][d].push(...extra);
        compensated += extra.length;
      }

      shortageNotes.push(
        `Ô [${t} - ${d}] thiếu ${missing} câu so với ma trận chuẩn (${target} câu) -> đã tự động bù ${compensated} câu từ nhóm gần nhất.`
      );
    }
  }

  const matrixCells: MatrixCellInfo[] = [];
  const allSelected: TsaBankQuestion[] = [];
  const topicTotals: Record<TsaMathTopic, { target: number; actual: number }> = {
    GT: { target: topicCounts[0], actual: 0 },
    THXS: { target: topicCounts[1], actual: 0 },
    HH: { target: topicCounts[2], actual: 0 },
    DS: { target: topicCounts[3], actual: 0 },
  };
  const difficultyTotals: Record<TsaMathDifficulty, { target: number; actual: number }> = {
    M1: { target: diffCounts[0], actual: 0 },
    M2: { target: diffCounts[1], actual: 0 },
    M3: { target: diffCounts[2], actual: 0 },
  };

  TOPICS.forEach((t) => {
    DIFFICULTIES.forEach((d) => {
      const list = selectedByCell[t][d];
      matrixCells.push({
        topic: t,
        difficulty: d,
        targetCount: targetMatrix[t][d],
        actualCount: list.length,
        selectedIds: list.map((q) => q.id),
      });
      for (const q of list) {
        allSelected.push(q);
        topicTotals[q.topic].actual++;
        difficultyTotals[q.difficulty].actual++;
      }
    });
  });

  // Order final questions smoothly from M1 -> M2 -> M3 (or shuffled within difficulty tiers)
  const orderedQuestions = [
    ...shuffle(allSelected.filter((q) => q.difficulty === 'M1')),
    ...shuffle(allSelected.filter((q) => q.difficulty === 'M2')),
    ...shuffle(allSelected.filter((q) => q.difficulty === 'M3')),
  ];

  const quickAnswerKey = orderedQuestions.map((q, idx) => ({
    order: idx + 1,
    id: q.id,
    topic: q.topic,
    difficulty: q.difficulty,
    question_type: q.question_type,
    answerText: formatCorrectAnswerText(q),
  }));

  return {
    totalQuestions: orderedQuestions.length,
    generatedAt: new Date().toISOString(),
    matrixCells,
    topicTotals,
    difficultyTotals,
    shortageNotes,
    questions: orderedQuestions,
    quickAnswerKey,
  };
}

/**
 * Convert a generated MatrixExamResult into a standard Exam payload ready for Supabase / HomePage.
 */
export function convertMatrixResultToExam(
  result: MatrixExamResult,
  title = `Đề trộn Ma trận Tư duy Toán học TSA (${result.totalQuestions} câu)`
): Omit<Exam, 'id' | 'created_at'> {
  const questions: Question[] = result.questions.map((q, idx) => {
    const type: QuestionType =
      q.question_type === 'multi_choice' ? 'multiple_choice_multi' : q.question_type;
    return {
      id: `tsa_mix_${q.id}_${idx + 1}`,
      type,
      section: 'Phần 1: Tư duy Toán học',
      sectionId: 'MATH_THINKING',
      prompt: `[ID: ${q.id}] ${q.prompt}`,
      ...(q.images ? { images: q.images } : {}),
      ...(q.options ? { options: q.options } : {}),
      ...(type === 'single_choice' ? { correctOption: String(q.correctAnswer) } : {}),
      ...(q.statements ? { statements: q.statements } : {}),
      ...(q.wordBank ? { wordBank: q.wordBank } : {}),
      ...(q.blanks ? { blanks: q.blanks } : {}),
      ...(type === 'short_answer' || type === 'multiple_choice_multi'
        ? {
            correctAnswers:
              q.acceptedAnswers ??
              (Array.isArray(q.correctAnswer)
                ? q.correctAnswer.map(String)
                : [String(q.correctAnswer)]),
          }
        : {}),
      explanation: [q.explanation, q.roundingNote].filter(Boolean).join(' '),
    };
  });

  return {
    title,
    description: `Đề trộn tự động chuẩn Ma trận TSA (${result.totalQuestions} câu · 60 phút · Thang IRT / All-or-Nothing)`,
    exam_type: 'TSA',
    section: 'Tư duy Toán học',
    duration_minutes: 60,
    sections: [
      {
        id: 'MATH_THINKING',
        title: 'Phần 1: Tư duy Toán học',
        duration_minutes: 60,
        max_score: 40,
      },
    ],
    passages: [],
    questions,
  };
}

/**
 * [CHỨC NĂNG 3] Tra cứu câu hỏi bằng 1 hoặc nhiều mã ID 6 chữ số
 */
export function lookupQuestionsByIds(
  bank: TsaBankQuestion[],
  query: string
): { found: TsaBankQuestion[]; notFoundIds: number[]; parsedIds: number[] } {
  const matches = query.match(/\b\d{6}\b/g) || [];
  const parsedIds = Array.from(new Set(matches.map(Number)));
  const byId = new Map(bank.map((q) => [q.id, q]));

  const found: TsaBankQuestion[] = [];
  const notFoundIds: number[] = [];
  for (const id of parsedIds) {
    const q = byId.get(id);
    if (q) found.push(q);
    else notFoundIds.push(id);
  }
  return { found, notFoundIds, parsedIds };
}
