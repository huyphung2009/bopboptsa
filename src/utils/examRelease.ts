import type { Exam } from '../types/exam';

export type IrtReleaseMode = 'immediate' | 'scheduled' | 'hidden';

export function getIrtReleaseMode(exam: Exam, now = Date.now()): IrtReleaseMode {
  if (exam.irt_release_mode) return exam.irt_release_mode;
  if (!exam.access_code?.trim()) return 'immediate';
  if (exam.access_expires_at) {
    const expiry = new Date(exam.access_expires_at).getTime();
    if (Number.isFinite(expiry) && expiry <= Date.parse('2001-01-01T00:00:00Z')) return 'hidden';
    return Number.isFinite(expiry) && expiry <= now ? 'immediate' : 'scheduled';
  }
  return 'hidden';
}

export function isIrtScoreReleased(exam: Exam, isSuperAdmin = false, now = Date.now(), globallyHidden = false): boolean {
  // HSA uses simple raw scoring (no IRT), so results are always visible immediately.
  if (exam.exam_type === 'HSA' || exam.track?.toLowerCase() === 'hsa') return true;
  if (isSuperAdmin) return true;
  if (globallyHidden) return false;
  const mode = getIrtReleaseMode(exam, now);
  if (mode === 'immediate') return true;
  if (mode === 'hidden') return false;
  const releaseDate = exam.irt_release_at ?? (!exam.irt_release_mode ? exam.access_expires_at : null);
  const releaseAt = releaseDate ? new Date(releaseDate).getTime() : NaN;
  return Number.isFinite(releaseAt) && releaseAt <= now;
}

export function isExpiryValid(value?: string | null, now = Date.now()): boolean {
  if (!value) return true;
  const normalized = normalizeUtcTimestamp(value);
  return Boolean(normalized && new Date(normalized).getTime() >= now);
}

export function normalizeUtcTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
