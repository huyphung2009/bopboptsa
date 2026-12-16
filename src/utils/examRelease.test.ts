import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getIrtReleaseMode, isIrtScoreReleased, isExpiryValid, normalizeUtcTimestamp } from './examRelease.ts';
import type { Exam } from '../types/exam';

const exam = (overrides: Partial<Exam> = {}): Exam => ({
  id: 'exam-1', title: 'Test', description: '', duration_minutes: 60,
  passages: [], questions: [], ...overrides,
});

test('immediate release ignores a future scheduled time', () => {
  const value = exam({ irt_release_mode: 'immediate', irt_release_at: '2099-01-01T00:00:00.000Z' });
  assert.equal(getIrtReleaseMode(value), 'immediate');
  assert.equal(isIrtScoreReleased(value, false, 0), true);
});

test('scheduled release remains hidden until its UTC time', () => {
  const value = exam({ irt_release_mode: 'scheduled', irt_release_at: '2026-01-01T00:00:00.000Z' });
  assert.equal(isIrtScoreReleased(value, false, Date.parse('2025-12-31T23:59:59Z')), false);
  assert.equal(isIrtScoreReleased(value, false, Date.parse('2026-01-01T00:00:00Z')), true);
});

test('global hide overrides exam release except for super admin', () => {
  const value = exam({ irt_release_mode: 'immediate' });
  assert.equal(isIrtScoreReleased(value, false, 0, true), false);
  assert.equal(isIrtScoreReleased(value, true, 0, true), true);
});

test('hidden mode never releases IRT score', () => {
  assert.equal(isIrtScoreReleased(exam({ irt_release_mode: 'hidden' })), false);
});

test('legacy scheduled access expiry maps to scheduled release', () => {
  assert.equal(getIrtReleaseMode(exam({ access_code: 'ABC', access_expires_at: '2099-01-01T00:00:00Z' })), 'scheduled');
});

test('legacy scheduled release uses access expiry when no explicit release time exists', () => {
  const value = exam({ access_code: 'ABC', access_expires_at: '2099-01-01T00:00:00Z' });
  assert.equal(isIrtScoreReleased(value, false, Date.parse('2099-01-02T00:00:00Z')), true);
});

test('legacy release uses the supplied current time', () => {
  const value = exam({ access_code: 'ABC', access_expires_at: '2026-01-01T00:00:00Z' });
  assert.equal(isIrtScoreReleased(value, false, Date.parse('2025-12-31T23:59:59Z')), false);
  assert.equal(isIrtScoreReleased(value, false, Date.parse('2026-01-01T00:00:00Z')), true);
});

test('legacy sentinel release date stays hidden', () => {
  assert.equal(getIrtReleaseMode(exam({ access_code: 'ABC', access_expires_at: '2000-01-01T00:00:00.000Z' })), 'hidden');
});

test('invalid timestamp does not release scheduled score', () => {
  assert.equal(isIrtScoreReleased(exam({ irt_release_mode: 'scheduled', irt_release_at: 'invalid' })), false);
});

test('expiry accepts future timestamps and rejects expired or invalid timestamps', () => {
  assert.equal(isExpiryValid('2026-01-01T23:59:59+07:00', Date.parse('2026-01-01T16:00:00Z')), true);
  assert.equal(isExpiryValid('2026-01-01T23:59:59+07:00', Date.parse('2026-01-01T17:00:00Z')), false);
  assert.equal(isExpiryValid('not-a-date'), false);
});

test('local timestamp with +07 offset normalizes to UTC without changing its instant', () => {
  assert.equal(normalizeUtcTimestamp('2026-01-01T23:59:59+07:00'), '2026-01-01T16:59:59.000Z');
});
