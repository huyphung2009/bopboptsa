import type { Passage, Question } from '../types/exam';

export interface QuestionAuditIssue {
  index: number;
  questionId: string;
  reasons: string[];
}

export interface ExamAuditReport {
  checkedAt: number;
  totalQuestions: number;
  expectedQuestionCount?: number;
  countMismatchMessage: string | null;
  flaggedQuestions: QuestionAuditIssue[];
}

const PASSAGE_REF_KEYWORDS = [
  'dựa vào đoạn văn',
  'đoạn văn trên',
  'đoạn trích trên',
  'bài đọc',
  'ngữ liệu',
  'văn bản trên',
];

const VISUAL_REF_KEYWORDS = [
  'bảng số liệu',
  'bảng sau',
  'bảng dưới',
  'hình vẽ',
  'hình bên',
  'hình dưới',
  'đồ thị',
  'biểu đồ',
  'sơ đồ',
];

export function auditExamQuestions(params: {
  questions: Question[];
  passages: Passage[];
  expectedQuestionCount?: number;
}): ExamAuditReport {
  const { questions, passages, expectedQuestionCount } = params;
  const passageMap = new Map(passages.map((p) => [p.id, p]));

  let countMismatchMessage: string | null = null;
  if (
    expectedQuestionCount &&
    expectedQuestionCount > 0 &&
    questions.length !== expectedQuestionCount
  ) {
    const diff = expectedQuestionCount - questions.length;
    countMismatchMessage =
      diff > 0
        ? `Dự kiến ${expectedQuestionCount} câu nhưng mới có ${questions.length} câu (thiếu ${diff} câu).`
        : `Dự kiến ${expectedQuestionCount} câu nhưng hiện có ${questions.length} câu (dư ${Math.abs(diff)} câu).`;
  }

  const flaggedQuestions: QuestionAuditIssue[] = [];

  questions.forEach((q, idx) => {
    const reasons: string[] = [];
    const promptTrimmed = (q.prompt ?? '').trim();
    const promptLower = promptTrimmed.toLowerCase();

    if (promptTrimmed.length < 8) {
      reasons.push('Nội dung câu hỏi quá ngắn/trống');
    }

    const linkedPassage = q.passageId ? passageMap.get(q.passageId) : undefined;
    const hasOwnImages = Array.isArray(q.images) && q.images.length > 0;
    const passageHasImages = Boolean(
      linkedPassage?.images && linkedPassage.images.length > 0
    );

    if (
      PASSAGE_REF_KEYWORDS.some((kw) => promptLower.includes(kw)) &&
      !linkedPassage &&
      !hasOwnImages
    ) {
      reasons.push('Tham chiếu ngữ liệu nhưng chưa gắn passageId');
    }

    if (
      VISUAL_REF_KEYWORDS.some((kw) => promptLower.includes(kw)) &&
      !hasOwnImages &&
      !passageHasImages
    ) {
      reasons.push('Tham chiếu hình/bảng/đồ thị nhưng chưa có ảnh');
    }

    if (promptLower.includes('[[b') && (q.type !== 'drag_drop' || !(q.blanks && q.blanks.length > 0))) {
      reasons.push('Có placeholder [[b...]] nhưng thiếu cấu hình chỗ trống');
    }

    if (q.type === 'single_choice') {
      const opts = q.options ?? [];
      if (opts.length < 2 || opts.some((o) => !o.text.trim())) {
        reasons.push('Phương án trắc nghiệm bị trống');
      }
      if (!q.correctOption || !opts.some((o) => o.id === q.correctOption)) {
        reasons.push('Chưa chọn đáp án đúng');
      }
    } else if (q.type === 'multiple_choice_multi') {
      if (!q.correctAnswers || q.correctAnswers.length === 0) {
        reasons.push('Chưa chọn các đáp án đúng');
      }
    } else if (q.type === 'true_false') {
      if (!q.statements || q.statements.length === 0) {
        reasons.push('Chưa có mệnh đề Đúng/Sai');
      }
    } else if (q.type === 'drag_drop') {
      if (!q.blanks || q.blanks.length === 0 || q.blanks.some((b) => !b.correctWord.trim())) {
        reasons.push('Thiếu từ khóa đáp án kéo thả');
      }
    } else if (q.type === 'short_answer') {
      if (!q.correctAnswers || !q.correctAnswers.some((a) => a.trim())) {
        reasons.push('Chưa có đáp án trả lời ngắn');
      }
    }

    if (reasons.length > 0) {
      flaggedQuestions.push({
        index: idx,
        questionId: q.id,
        reasons,
      });
    }
  });

  return {
    checkedAt: Date.now(),
    totalQuestions: questions.length,
    expectedQuestionCount,
    countMismatchMessage,
    flaggedQuestions,
  };
}
