import type { QuestionResult } from '../types/exam';

export type AttemptReviewFilter = 'all' | 'correct' | 'incorrect' | 'skipped';

export function getAttemptReviewStatus(result: QuestionResult): Exclude<AttemptReviewFilter, 'all'> {
  if (!result.isAnswered) return 'skipped';
  return result.isFullCorrect ? 'correct' : 'incorrect';
}
