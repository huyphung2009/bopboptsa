import type {
  ChoiceOption,
  Exam,
  ExamSection,
  Passage,
  Question,
  QuestionType,
} from '../types/exam';
import { normalizeExamType } from './examTypes';

function normalizeQuestionType(rawType: unknown): QuestionType {
  const t = String(rawType ?? '')
    .trim()
    .toLowerCase();
  if (t === 'multiple_choice_multi' || t === 'multiple_select' || t === 'checkbox') {
    return 'multiple_choice_multi';
  }
  if (t === 'true_false' || t === 'truefalse') {
    return 'true_false';
  }
  if (t === 'drag_drop' || t === 'dragdrop') {
    return 'drag_drop';
  }
  if (t === 'short_answer' || t === 'shortanswer' || t === 'fill_in') {
    return 'short_answer';
  }
  return 'single_choice';
}

function normalizeOptions(rawOptions: unknown): ChoiceOption[] {
  if (Array.isArray(rawOptions)) {
    return rawOptions.map((item, idx) => {
      const fallbackId = String.fromCharCode(65 + idx);
      if (typeof item === 'string') {
        return { id: fallbackId, text: item };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return {
          id: String(obj.id ?? obj.label ?? fallbackId),
          text: String(obj.text ?? obj.content ?? obj.value ?? ''),
        };
      }
      return { id: fallbackId, text: String(item ?? '') };
    });
  }

  if (rawOptions && typeof rawOptions === 'object') {
    return Object.entries(rawOptions as Record<string, unknown>).map(([k, v]) => ({
      id: String(k),
      text: String(v ?? ''),
    }));
  }

  return [];
}

function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item) => item !== null && item !== undefined)
    .map((item) => String(item));
}

export function normalizeImportedExamJson(rawData: unknown): Omit<Exam, 'id'> {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Dữ liệu JSON phải là một Object hợp lệ.');
  }

  const raw = rawData as Record<string, unknown>;
  const rawQuestions = raw.questions;

  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error(
      'JSON thiếu mảng "questions" hoặc mảng "questions" đang rỗng (cần ít nhất 1 câu hỏi).'
    );
  }

  const title = String(raw.title ?? raw.name ?? 'Đề thi mới').trim() || 'Đề thi mới';
  const description = String(raw.description ?? '').trim();
  const exam_type = normalizeExamType(raw.exam_type);
  const section = String(raw.section ?? 'Tổng hợp').trim() || 'Tổng hợp';
  const rawDuration = Number(raw.duration_minutes ?? raw.duration ?? 60);
  const duration_minutes =
    Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 60;
  const anti_cheat = raw.anti_cheat !== false;

  const sections: ExamSection[] = Array.isArray(raw.sections)
    ? raw.sections
        .filter((s) => s && typeof s === 'object')
        .map((s, idx) => {
          const obj = s as Record<string, unknown>;
          const d = Number(obj.duration_minutes ?? obj.duration ?? 30);
          return {
            id: String(obj.id ?? `sec-${idx + 1}`),
            title: String(obj.title ?? obj.name ?? `Phần ${idx + 1}`),
            duration_minutes: Number.isFinite(d) && d > 0 ? d : 30,
          };
        })
    : [];

  const passages: Passage[] = Array.isArray(raw.passages)
    ? raw.passages
        .filter((p) => p && typeof p === 'object')
        .map((p, idx) => {
          const obj = p as Record<string, unknown>;
          return {
            id: String(obj.id ?? `p${idx + 1}`),
            title: String(obj.title ?? `Ngữ liệu ${idx + 1}`),
            section: String(obj.section ?? 'Tư duy Đọc hiểu'),
            content: String(obj.content ?? obj.text ?? ''),
            images: normalizeStringArray(obj.images),
          };
        })
    : [];

  const seed = Date.now().toString(36);
  const questions: Question[] = rawQuestions.map((qItem, idx) => {
    const q =
      qItem && typeof qItem === 'object'
        ? (qItem as Record<string, unknown>)
        : {};
    const type = normalizeQuestionType(q.type);
    const prompt = String(q.prompt ?? q.question ?? q.content ?? '');
    const options = normalizeOptions(q.options);
    const safeOptions =
      (type === 'single_choice' || type === 'multiple_choice_multi') &&
      options.length === 0
        ? [
            { id: 'A', text: '' },
            { id: 'B', text: '' },
            { id: 'C', text: '' },
            { id: 'D', text: '' },
          ]
        : options;

    const correctAnswers = Array.isArray(q.correctAnswers)
      ? q.correctAnswers.map(String)
      : Array.isArray(q.correct_answer)
        ? q.correct_answer.map(String)
        : undefined;

    const statements = Array.isArray(q.statements)
      ? q.statements
          .filter((s) => s && typeof s === 'object')
          .map((s, sIdx) => {
            const st = s as Record<string, unknown>;
            return {
              id: String(st.id ?? `s${sIdx + 1}`),
              text: String(st.text ?? st.content ?? ''),
              correct: Boolean(st.correct),
            };
          })
      : undefined;

    const blanks = Array.isArray(q.blanks)
      ? q.blanks
          .filter((b) => b && typeof b === 'object')
          .map((b, bIdx) => {
            const bl = b as Record<string, unknown>;
            return {
              id: String(bl.id ?? `b${bIdx + 1}`),
              correctWord: String(bl.correctWord ?? bl.answer ?? ''),
            };
          })
      : undefined;

    return {
      id: String(q.id ?? `q_${seed}_${idx + 1}`),
      type,
      section: String(q.section ?? 'Tư duy Toán học'),
      sectionId: q.sectionId ? String(q.sectionId) : undefined,
      passageId: q.passageId ? String(q.passageId) : undefined,
      prompt,
      images: normalizeStringArray(q.images),
      options: safeOptions.length > 0 ? safeOptions : undefined,
      correctOption: q.correctOption
        ? String(q.correctOption)
        : q.correct_answer && typeof q.correct_answer === 'string'
          ? q.correct_answer
          : safeOptions[0]?.id,
      statements,
      wordBank: Array.isArray(q.wordBank) ? q.wordBank.map(String) : undefined,
      blanks,
      correctAnswers,
      explanation: String(q.explanation ?? ''),
      points: Number.isFinite(Number(q.points)) && Number(q.points) > 0 ? Number(q.points) : 1,
    };
  });

  return {
    title,
    description,
    exam_type,
    section,
    duration_minutes,
    anti_cheat,
    sections,
    passages,
    questions,
  };
}
