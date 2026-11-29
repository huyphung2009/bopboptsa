import type { Exam, ExamAccessCodeRecord } from '../types/exam';
import { supabase } from './supabase';

const LOCAL_ACCESS_CODES_KEY = 'parabol-local-access-codes-v1';

export function generateRandomAccessCode(prefix = 'TSA'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix.toUpperCase()}-${suffix}`;
}

function readLocalAccessCodes(): ExamAccessCodeRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCESS_CODES_KEY);
    return raw ? (JSON.parse(raw) as ExamAccessCodeRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAccessCodes(list: ExamAccessCodeRecord[]) {
  try {
    localStorage.setItem(LOCAL_ACCESS_CODES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

async function countUserAttemptsForExam(
  userId: string,
  examId: string
): Promise<number> {
  try {
    const { count, error } = await supabase
      .from('attempts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('exam_id', examId);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export interface VerifyAccessCodeResult {
  ok: boolean;
  errorMessage?: string;
  exam?: Exam;
  personalCode?: string;
}

export async function verifyExamAccessCode(params: {
  rawCode: string;
  exams: Exam[];
  userId?: string | null;
  expectedExamId?: string;
}): Promise<VerifyAccessCodeResult> {
  const code = params.rawCode.trim().toUpperCase();
  if (!code) {
    return {
      ok: false,
      errorMessage: 'Vui lòng nhập mã dự thi.',
    };
  }

  // 1. Check shared exam access_code on exams list
  const matchedSharedExam = params.exams.find(
    (ex) =>
      (ex.access_code ?? '').trim().toUpperCase() === code &&
      (!params.expectedExamId || ex.id === params.expectedExamId)
  );

  if (matchedSharedExam) {
    if (
      matchedSharedExam.access_expires_at &&
      new Date(matchedSharedExam.access_expires_at).getTime() < Date.now()
    ) {
      return { ok: false, errorMessage: 'Mã dự thi đã hết hiệu lực' };
    }

    const maxAttempts = Number(matchedSharedExam.max_attempts_per_user ?? 0);
    if (maxAttempts > 0 && params.userId) {
      const used = await countUserAttemptsForExam(params.userId, matchedSharedExam.id);
      if (used >= maxAttempts) {
        return { ok: false, errorMessage: 'Mã dự thi này đã được sử dụng' };
      }
    }

    return { ok: true, exam: matchedSharedExam };
  }

  // 2. Check personal codes in Supabase `exam_access_codes` (with localStorage fallback)
  let record: ExamAccessCodeRecord | null = null;
  try {
    const { data, error } = await supabase
      .from('exam_access_codes')
      .select('*')
      .eq('code', code)
      .maybeSingle();
    if (!error && data) {
      record = data as ExamAccessCodeRecord;
    }
  } catch {
    // ignore and fallback
  }

  if (!record) {
    const localMatch = readLocalAccessCodes().find(
      (item) => item.code.trim().toUpperCase() === code
    );
    if (localMatch) record = localMatch;
  }

  if (!record || (params.expectedExamId && record.exam_id !== params.expectedExamId)) {
    return {
      ok: false,
      errorMessage: 'Mã dự thi không hợp lệ, vui lòng kiểm tra lại',
    };
  }

  if (record.expires_at && new Date(record.expires_at).getTime() < Date.now()) {
    return { ok: false, errorMessage: 'Mã dự thi đã hết hiệu lực' };
  }

  if (record.is_used) {
    return { ok: false, errorMessage: 'Mã dự thi này đã được sử dụng' };
  }

  const linkedExam = params.exams.find((e) => e.id === record?.exam_id);
  if (!linkedExam) {
    return {
      ok: false,
      errorMessage: 'Mã dự thi không hợp lệ, vui lòng kiểm tra lại',
    };
  }

  const maxAttempts = Number(
    record.max_attempts_per_user ?? linkedExam.max_attempts_per_user ?? 0
  );
  if (maxAttempts > 0 && params.userId) {
    const used = await countUserAttemptsForExam(params.userId, linkedExam.id);
    if (used >= maxAttempts) {
      return { ok: false, errorMessage: 'Mã dự thi này đã được sử dụng' };
    }
  }

  return { ok: true, exam: linkedExam, personalCode: code };
}

export async function markPersonalAccessCodeUsed(params: {
  code: string;
  userId?: string | null;
}): Promise<void> {
  const clean = params.code.trim().toUpperCase();
  const nowIso = new Date().toISOString();

  const localList = readLocalAccessCodes();
  const updatedLocal = localList.map((item) =>
    item.code.toUpperCase() === clean
      ? { ...item, is_used: true, used_by: params.userId ?? null, used_at: nowIso }
      : item
  );
  writeLocalAccessCodes(updatedLocal);

  try {
    await supabase
      .from('exam_access_codes')
      .update({
        is_used: true,
        used_by: params.userId ?? null,
        used_at: nowIso,
      })
      .eq('code', clean);
  } catch {
    // ignore if table not present
  }
}

export async function generateBulkPersonalAccessCodes(params: {
  examId: string;
  count: number;
  prefix?: string;
  expiresAt?: string | null;
  maxAttemptsPerUser?: number | null;
}): Promise<{ codes: string[]; savedToSupabase: boolean }> {
  const safeCount = Math.min(200, Math.max(1, Math.floor(params.count)));
  const prefix = (params.prefix || 'TSA').trim().toUpperCase();
  const uniqueSet = new Set<string>();
  while (uniqueSet.size < safeCount) {
    uniqueSet.add(generateRandomAccessCode(prefix));
  }
  const codes = Array.from(uniqueSet);

  const rows: ExamAccessCodeRecord[] = codes.map((code) => ({
    exam_id: params.examId,
    code,
    is_used: false,
    expires_at: params.expiresAt || null,
    max_attempts_per_user: params.maxAttemptsPerUser ?? 1,
  }));

  const localList = readLocalAccessCodes();
  writeLocalAccessCodes([...rows, ...localList]);

  try {
    const { error } = await supabase.from('exam_access_codes').insert(rows);
    if (!error) {
      return { codes, savedToSupabase: true };
    }
  } catch {
    // fallback already saved to localStorage
  }

  return { codes, savedToSupabase: false };
}
