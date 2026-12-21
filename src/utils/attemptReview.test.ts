import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuestionResult } from '../types/exam';
import { getAttemptReviewStatus } from './attemptReview.ts';

const result = (isAnswered: boolean, isFullCorrect: boolean): QuestionResult => ({
  questionId: 'q1', earnedPoints: 0, maxPoints: 1, isFullCorrect,
  isPartialCorrect: isAnswered && !isFullCorrect, isAnswered,
});

test('attempt review status distinguishes correct, incorrect, and skipped answers', () => {
  assert.equal(getAttemptReviewStatus(result(true, true)), 'correct');
  assert.equal(getAttemptReviewStatus(result(true, false)), 'incorrect');
  assert.equal(getAttemptReviewStatus(result(false, false)), 'skipped');
});
