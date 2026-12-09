import rawTsaSampleExam from '../../tsa_sample_exam.json';
import type { Exam, ExamSection, Passage, Question } from '../types/exam';

interface RawSubItem {
  id: string;
  text: string;
  correct_answer: boolean;
}

interface RawQuestion {
  question_id: string;
  passage_id: string | null;
  question_type:
    | 'single_choice'
    | 'multiple_choice'
    | 'true_false'
    | 'drag_and_drop'
    | 'short_answer';
  content: string;
  options?: { id: string; text: string }[];
  sub_items?: RawSubItem[];
  drag_pool?: string[];
  input_type?: 'number' | 'text';
  unit?: string | null;
  correct_answer: string | string[] | Record<string, string>;
  accepted_answers?: string[];
  explanation?: string;
}

interface RawSection {
  section_id: string;
  section_name: string;
  duration_minutes: number;
  passages: {
    passage_id: string;
    title: string;
    content: string;
  }[];
  questions: RawQuestion[];
}

interface RawTsaExam {
  exam_id: string;
  title: string;
  total_duration_minutes: number;
  sections: RawSection[];
}

function mapRawTsaExam(raw: RawTsaExam): Exam {
  const sections: ExamSection[] = [];
  const passages: Passage[] = [];
  const questions: Question[] = [];

  for (const sec of raw.sections) {
    sections.push({
      id: sec.section_id,
      title: sec.section_name,
      duration_minutes: sec.duration_minutes,
    });

    for (const p of sec.passages ?? []) {
      passages.push({
        id: p.passage_id,
        title: p.title,
        section: sec.section_name,
        sectionId: sec.section_id,
        content: p.content,
      });
    }

    for (const q of sec.questions ?? []) {
      const base: Pick<
        Question,
        'id' | 'section' | 'sectionId' | 'passageId' | 'prompt' | 'explanation' | 'points'
      > = {
        id: q.question_id,
        section: sec.section_name,
        sectionId: sec.section_id,
        passageId: q.passage_id ?? undefined,
        prompt: q.content,
        explanation: q.explanation,
        points: 1,
      };

      switch (q.question_type) {
        case 'single_choice':
          questions.push({
            ...base,
            type: 'single_choice',
            options: q.options ?? [],
            correctOption: typeof q.correct_answer === 'string' ? q.correct_answer : 'A',
          });
          break;

        case 'multiple_choice':
          questions.push({
            ...base,
            type: 'multiple_choice_multi',
            options: q.options ?? [],
            correctAnswers: Array.isArray(q.correct_answer) ? q.correct_answer : [],
          });
          break;

        case 'true_false':
          questions.push({
            ...base,
            type: 'true_false',
            statements: (q.sub_items ?? []).map((item) => ({
              id: item.id,
              text: item.text,
              correct: Boolean(item.correct_answer),
            })),
          });
          break;

        case 'drag_and_drop': {
          const answerMap =
            q.correct_answer &&
            typeof q.correct_answer === 'object' &&
            !Array.isArray(q.correct_answer)
              ? q.correct_answer
              : {};
          questions.push({
            ...base,
            type: 'drag_drop',
            prompt: q.content.replace(/\[(blank_\d+)\]/g, '[[$1]]'),
            wordBank: q.drag_pool ?? [],
            blanks: Object.entries(answerMap).map(([id, correctWord]) => ({
              id,
              correctWord,
            })),
          });
          break;
        }

        case 'short_answer': {
          const fallbackAns = typeof q.correct_answer === 'string' ? [q.correct_answer] : [];
          const accepted =
            Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0
              ? q.accepted_answers
              : fallbackAns;
          questions.push({
            ...base,
            type: 'short_answer',
            correctAnswers: accepted,
            placeholder:
              q.input_type === 'text'
                ? 'Nhập cụm từ trả lời...'
                : q.unit
                  ? `Nhập số (${q.unit})...`
                  : 'Nhập đáp án...',
          });
          break;
        }
      }
    }
  }

  return {
    id: 'tsa-2026-sample-01',
    title: raw.title,
    description:
      'Đề thi mẫu Đánh giá tư duy (TSA - ĐHBK Hà Nội) đầy đủ 3 phần: Tư duy Toán học, Tư duy Đọc hiểu và Tư duy Khoa học với đủ 5 dạng câu hỏi chuẩn.',
    exam_type: 'TSA',
    section: 'Tổng hợp (Toán - Đọc - Khoa học)',
    duration_minutes: raw.total_duration_minutes,
    anti_cheat: false,
    is_sample: true,
    sections,
    passages,
    questions,
  };
}

export const TSA_SAMPLE_EXAM_2026: Exam = mapRawTsaExam(rawTsaSampleExam as RawTsaExam);
