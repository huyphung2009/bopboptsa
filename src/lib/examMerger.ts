import type { Exam, ExamSection, ExamType, Passage, Question } from '../types/exam';

export interface MergeExamsInput {
  orderedExams: Exam[];
  title: string;
  description: string;
  exam_type: ExamType;
  section: string;
  anti_cheat: boolean;
}

/**
 * Counts how many sections the merged exam will have.
 */
export function countMergedSections(orderedExams: Exam[]): number {
  return orderedExams.reduce(
    (sum, exam) =>
      sum + (Array.isArray(exam.sections) && exam.sections.length > 0 ? exam.sections.length : 1),
    0
  );
}

/**
 * Computes total duration (in minutes) across all sub-exams/sections.
 */
export function computeMergedDuration(orderedExams: Exam[]): number {
  return orderedExams.reduce((sum, exam) => {
    if (Array.isArray(exam.sections) && exam.sections.length > 0) {
      return (
        sum +
        exam.sections.reduce(
          (sSum, sec) => sSum + Math.max(1, Number(sec.duration_minutes) || 30),
          0
        )
      );
    }
    return sum + Math.max(5, Number(exam.duration_minutes) || 60);
  }, 0);
}

/**
 * Merges multiple exams into a single composite exam while remapping all
 * section, passage, and question IDs to avoid collisions.
 */
export function mergeExams(
  input: MergeExamsInput
): Omit<Exam, 'id' | 'created_at'> {
  const { orderedExams, title, description, exam_type, section, anti_cheat } = input;

  const mergedSections: ExamSection[] = [];
  const mergedPassages: Passage[] = [];
  const mergedQuestions: Question[] = [];

  let secCounter = 1;
  let passageCounter = 1;
  let questionCounter = 1;
  const batchPrefix = Date.now().toString(36);

  for (const exam of orderedExams) {
    const sectionIdMap = new Map<string, string>();
    const subExamSections: ExamSection[] = [];
    let defaultSectionId: string | undefined;

    if (Array.isArray(exam.sections) && exam.sections.length > 0) {
      for (const sec of exam.sections) {
        const newSecId = `sec-${secCounter++}`;
        sectionIdMap.set(sec.id, newSecId);
        const mappedSec: ExamSection = {
          ...sec,
          id: newSecId,
          duration_minutes: Math.max(1, Number(sec.duration_minutes) || 30),
        };
        subExamSections.push(mappedSec);
        mergedSections.push(mappedSec);
      }
      defaultSectionId = subExamSections[0]?.id;
    } else {
      const newSecId = `sec-${secCounter++}`;
      const secTitle =
        exam.section && exam.section !== 'Tổng hợp'
          ? exam.section
          : exam.title || `Phần ${secCounter - 1}`;
      const secDuration = Math.max(5, Number(exam.duration_minutes) || 60);
      const createdSec: ExamSection = {
        id: newSecId,
        title: secTitle,
        duration_minutes: secDuration,
      };
      subExamSections.push(createdSec);
      mergedSections.push(createdSec);
      defaultSectionId = newSecId;
    }

    const resolveSectionId = (
      rawSectionId?: string,
      rawSectionLabel?: string
    ): string | undefined => {
      if (rawSectionId && sectionIdMap.has(rawSectionId)) {
        return sectionIdMap.get(rawSectionId);
      }
      if (rawSectionLabel) {
        const matched = subExamSections.find(
          (s) =>
            s.title.toLowerCase().includes(rawSectionLabel.toLowerCase()) ||
            rawSectionLabel.toLowerCase().includes(s.title.toLowerCase())
        );
        if (matched) return matched.id;
      }
      return defaultSectionId;
    };

    const passageIdMap = new Map<string, string>();
    for (const p of exam.passages ?? []) {
      const newPassageId = `p${passageCounter++}`;
      passageIdMap.set(p.id, newPassageId);
      mergedPassages.push({
        ...p,
        id: newPassageId,
        sectionId: resolveSectionId(p.sectionId, p.section),
      });
    }

    for (const q of exam.questions ?? []) {
      const newQuestionId = `q_${batchPrefix}_${questionCounter++}`;
      const mappedSectionId = resolveSectionId(q.sectionId, q.section);
      const mappedPassageId =
        q.passageId && passageIdMap.has(q.passageId)
          ? passageIdMap.get(q.passageId)
          : undefined;

      mergedQuestions.push({
        ...q,
        id: newQuestionId,
        sectionId: mappedSectionId,
        passageId: mappedPassageId,
      });
    }
  }

  const totalDuration = mergedSections.reduce(
    (sum, s) => sum + (Number(s.duration_minutes) || 0),
    0
  );

  return {
    title: title.trim() || 'Đề thi tổng hợp',
    description: description.trim() || 'Đề thi tổng hợp được gộp từ nhiều đề thành phần.',
    exam_type,
    section: section.trim() || 'Tổng hợp',
    duration_minutes: Math.max(5, totalDuration || 60),
    anti_cheat,
    sections: mergedSections,
    passages: mergedPassages,
    questions: mergedQuestions,
  };
}
