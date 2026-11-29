import type { AttemptRecord, Exam, ExamType, Passage, Question } from '../types/exam';
import { normalizeExamType } from './examTypes';
import { gradeQuestion } from './scoring';

export type MistakeCategory = 'missing_data' | 'calculation' | 'concept_trap';

export const MISTAKE_CATEGORY_META: Record<
  MistakeCategory,
  { label: string; badgeClass: string; barColor: string }
> = {
  missing_data: {
    label: 'Đọc sót dữ kiện / ngữ liệu',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
    barColor: '#d97706',
  },
  calculation: {
    label: 'Tính toán / biến đổi',
    badgeClass: 'bg-sky-50 border-sky-200 text-sky-800',
    barColor: '#0284c7',
  },
  concept_trap: {
    label: 'Nhầm khái niệm / bẫy đáp án',
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-800',
    barColor: '#e11d48',
  },
};

export const RESOLVED_MISTAKES_STORAGE_KEY = 'parabol-resolved-mistakes-v1';

export function getResolvedMistakeIds(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RESOLVED_MISTAKES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markMistakesResolved(questionIds: string[]): void {
  if (questionIds.length === 0) return;
  try {
    const current = getResolvedMistakeIds();
    const now = Date.now();
    for (const id of questionIds) {
      if (id) current[id] = now;
    }
    localStorage.setItem(RESOLVED_MISTAKES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

export function classifyMistake(q: Question, passage?: Passage): MistakeCategory {
  const prompt = q.prompt ?? '';
  const lower = `${prompt} ${q.section ?? ''}`.toLowerCase();
  if (
    passage ||
    q.passageId ||
    (q.images && q.images.length > 0) ||
    prompt.length > 220 ||
    lower.includes('đọc hiểu') ||
    lower.includes('đoạn văn') ||
    lower.includes('ngữ liệu') ||
    lower.includes('bảng số liệu') ||
    lower.includes('hình vẽ') ||
    lower.includes('đồ thị') ||
    lower.includes('biểu đồ')
  ) {
    return 'missing_data';
  }
  if (
    q.type === 'short_answer' ||
    prompt.includes('$') ||
    prompt.includes('\\frac') ||
    prompt.includes('\\sqrt') ||
    lower.includes('toán') ||
    lower.includes('định lượng') ||
    lower.includes('xử lý số liệu') ||
    lower.includes('vật lí') ||
    lower.includes('vật lý') ||
    lower.includes('hóa học')
  ) {
    return 'calculation';
  }
  return 'concept_trap';
}

function normalizeSectionKey(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/^phan \d+:\s*/i, '')
    .toLowerCase()
    .trim();
}

function sectionMatchesTarget(qSection: string, targetSection: string): boolean {
  const a = normalizeSectionKey(qSection);
  const b = normalizeSectionKey(targetSection);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  if (b.includes('su dung ngon ngu')) {
    return (
      a.includes('tieng viet') ||
      a.includes('tieng anh') ||
      a.includes('ngon ngu') ||
      a.includes('doc hieu')
    );
  }
  if (b.includes('tu duy khoa hoc')) {
    return (
      a.includes('khoa hoc') ||
      a.includes('logic') ||
      a.includes('phan tich so lieu') ||
      a.includes('suy luan')
    );
  }
  return false;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface WeakPointSummary {
  weakestSection: string;
  weakestSectionAccuracy: number;
  weakestExamType: ExamType;
  topMistakeCategory: MistakeCategory;
  unresolvedWrongCount: number;
}

export function analyzeWeakestProfile(params: {
  attempts: AttemptRecord[];
  exams: Exam[];
}): WeakPointSummary | null {
  const { attempts, exams } = params;
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const resolvedIds = getResolvedMistakeIds();
  const validAttempts = attempts.filter(
    (a) => !a.is_flagged && !a.is_cheating && (a.violation_count ?? 0) <= 3
  );
  if (validAttempts.length === 0) return null;

  const sectionStats = new Map<
    string,
    { label: string; correct: number; total: number; examType: ExamType }
  >();
  const categoryCounts: Record<MistakeCategory, number> = {
    missing_data: 0,
    calculation: 0,
    concept_trap: 0,
  };
  let unresolvedWrongCount = 0;

  for (const att of validAttempts) {
    const ex = examMap.get(att.exam_id);
    if (!ex || !att.user_answers) continue;
    const examType = normalizeExamType(ex.exam_type);
    for (const q of ex.questions) {
      const graded = gradeQuestion(q, att.user_answers[q.id]);
      const secLabel = (q.section || 'Tổng hợp').trim();
      const key = `${examType}::${normalizeSectionKey(secLabel)}`;
      const cur = sectionStats.get(key) ?? {
        label: secLabel,
        correct: 0,
        total: 0,
        examType,
      };
      cur.total += 1;
      if (graded.isFullCorrect) {
        cur.correct += 1;
      } else if (!resolvedIds[q.id] && !resolvedIds[`${ex.id}::${q.id}`]) {
        unresolvedWrongCount += 1;
        const passage = q.passageId
          ? ex.passages.find((p) => p.id === q.passageId)
          : undefined;
        const cat = classifyMistake(q, passage);
        categoryCounts[cat] += 1;
      }
      sectionStats.set(key, cur);
    }
  }

  let weakest = {
    label: 'Tư duy Toán học',
    accuracy: 100,
    examType: 'TSA' as ExamType,
  };
  for (const stat of sectionStats.values()) {
    if (stat.total === 0) continue;
    const acc = Math.round((stat.correct / stat.total) * 100);
    if (acc <= weakest.accuracy) {
      weakest = { label: stat.label, accuracy: acc, examType: stat.examType };
    }
  }

  const topMistakeCategory = (
    Object.keys(categoryCounts) as MistakeCategory[]
  ).sort((a, b) => categoryCounts[b] - categoryCounts[a])[0];

  return {
    weakestSection: weakest.label,
    weakestSectionAccuracy: weakest.accuracy,
    weakestExamType: weakest.examType,
    topMistakeCategory,
    unresolvedWrongCount,
  };
}

export function buildWeakPointPracticeExam(params: {
  targetSection: string;
  targetExamType: ExamType;
  questionCount?: number;
  exams: Exam[];
  attempts?: AttemptRecord[];
  seedWrongQuestions?: { question: Question; passage?: Passage }[];
  targetCategory?: MistakeCategory;
}): Exam {
  const {
    targetSection,
    targetExamType,
    questionCount = 15,
    exams,
    attempts = [],
    seedWrongQuestions = [],
    targetCategory,
  } = params;

  const cleanTargetTitle = targetSection.replace(/^Phần \d+:\s*/i, '').trim() || targetSection;
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const resolvedIds = getResolvedMistakeIds();
  const attemptedQuestionIds = new Set<string>();

  // Collect wrong items from history + any immediate seedWrongQuestions
  const wrongPool: { question: Question; passage?: Passage; examId: string }[] = [];
  const seenIds = new Set<string>();

  for (const seed of seedWrongQuestions) {
    if (seenIds.has(seed.question.id)) continue;
    if (!sectionMatchesTarget(seed.question.section, cleanTargetTitle)) continue;
    seenIds.add(seed.question.id);
    wrongPool.push({ question: seed.question, passage: seed.passage, examId: 'current' });
  }

  for (const att of attempts) {
    if (att.is_flagged || att.is_cheating || !att.user_answers) continue;
    const ex = examMap.get(att.exam_id);
    if (!ex) continue;
    for (const q of ex.questions) {
      if (att.user_answers[q.id] !== undefined) {
        attemptedQuestionIds.add(q.id);
      }
      if (seenIds.has(q.id)) continue;
      if (resolvedIds[q.id] || resolvedIds[`${ex.id}::${q.id}`]) continue;
      const graded = gradeQuestion(q, att.user_answers[q.id]);
      if (!graded.isFullCorrect && sectionMatchesTarget(q.section, cleanTargetTitle)) {
        const passage = q.passageId
          ? ex.passages.find((p) => p.id === q.passageId)
          : undefined;
        if (targetCategory && classifyMistake(q, passage) !== targetCategory) {
          continue;
        }
        seenIds.add(q.id);
        wrongPool.push({ question: q, passage, examId: ex.id });
      }
    }
  }

  // Priority 1: up to 40% from wrongPool
  const priority1Limit = Math.max(1, Math.round(questionCount * 0.4));
  const pickedEntries: { question: Question; passage?: Passage; examId: string }[] =
    shuffleArray(wrongPool).slice(0, priority1Limit);
  const pickedIdSet = new Set(pickedEntries.map((e) => e.question.id));

  // Priority 2: scan public exams (access_code IS NULL) of same exam_type
  const publicSameType = exams.filter(
    (ex) =>
      (!ex.access_code || ex.access_code.trim() === '') &&
      normalizeExamType(ex.exam_type) === targetExamType
  );
  const fallbackPublic =
    publicSameType.length > 0
      ? publicSameType
      : exams.filter((ex) => !ex.access_code || ex.access_code.trim() === '');

  const unattemptedPool: { question: Question; passage?: Passage; examId: string }[] = [];
  const otherPool: { question: Question; passage?: Passage; examId: string }[] = [];

  for (const ex of fallbackPublic) {
    for (const q of ex.questions) {
      if (pickedIdSet.has(q.id)) continue;
      if (!sectionMatchesTarget(q.section, cleanTargetTitle)) continue;
      const passage = q.passageId
        ? ex.passages.find((p) => p.id === q.passageId)
        : undefined;
      const entry = { question: q, passage, examId: ex.id };
      if (!attemptedQuestionIds.has(q.id)) {
        unattemptedPool.push(entry);
      } else {
        otherPool.push(entry);
      }
    }
  }

  for (const entry of [...shuffleArray(unattemptedPool), ...shuffleArray(otherPool)]) {
    if (pickedEntries.length >= questionCount) break;
    if (pickedIdSet.has(entry.question.id)) continue;
    pickedIdSet.add(entry.question.id);
    pickedEntries.push(entry);
  }

  // If still fewer than questionCount, top up from remaining wrongPool
  for (const entry of wrongPool) {
    if (pickedEntries.length >= questionCount) break;
    if (pickedIdSet.has(entry.question.id)) continue;
    pickedIdSet.add(entry.question.id);
    pickedEntries.push(entry);
  }

  // Preserve passages with collision-safe IDs
  const passageMap = new Map<string, Passage>();
  const finalQuestions: Question[] = pickedEntries.map((entry) => {
    let finalPassageId: string | undefined;
    if (entry.passage) {
      const safePid = `${entry.examId}__${entry.passage.id}`;
      if (!passageMap.has(safePid)) {
        passageMap.set(safePid, { ...entry.passage, id: safePid });
      }
      finalPassageId = safePid;
    }
    return {
      ...entry.question,
      passageId: finalPassageId,
    };
  });

  return {
    id: `weakpoint-${Date.now()}`,
    title: `🎯 Đề ôn tập cá nhân hóa: ${cleanTargetTitle} (${finalQuestions.length} câu)`,
    description: `Đề luyện bù thông minh tổng hợp câu hay sai và câu cùng chuyên đề ${cleanTargetTitle}.`,
    exam_type: targetExamType,
    section: cleanTargetTitle,
    duration_minutes: Math.max(15, finalQuestions.length * 2),
    anti_cheat: false,
    continuous_mode: true,
    passages: Array.from(passageMap.values()),
    questions: finalQuestions,
  };
}
