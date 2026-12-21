import { SAMPLE_EXAM } from '../data/sampleExam';
import { TSA_SAMPLE_EXAM_2026 } from '../data/tsaSampleExam2026';
import type { AttemptRecord, Exam, ExamSection, Passage, Question } from '../types/exam';
import { normalizeImportedExamJson } from '../utils/examJsonNormalizer';
import { normalizeExamType } from '../utils/examTypes';
import { loadBundledBankExams } from './bankJsonLoader';
import { supabase } from './supabase';

const HIDDEN_EXAM_IDS_KEY = 'parabol_hidden_exam_ids_v1';

function getHiddenExamIds(): Set<string> {
  try {
    const raw = localStorage.getItem(HIDDEN_EXAM_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function hideExamIdLocally(examId: string) {
  try {
    const set = getHiddenExamIds();
    set.add(examId);
    localStorage.setItem(HIDDEN_EXAM_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

async function fetchLocalManifestExams(): Promise<Exam[]> {
  try {
    const res = await fetch('/exams/manifest.json', { cache: 'no-store' });
    if (!res.ok) return [];
    const manifest = (await res.json()) as Array<{
      id?: string;
      title?: string;
      file?: string;
      created_at?: string;
    }>;
    if (!Array.isArray(manifest) || manifest.length === 0) return [];

    const loaded = await Promise.all(
      manifest.map(async (item) => {
        if (!item?.file) return null;
        try {
          const examRes = await fetch(item.file, { cache: 'no-store' });
          if (!examRes.ok) return null;
          const rawJson = await examRes.json();
          const { exam } = normalizeImportedExamJson(rawJson, 'TSA');
          const built: Exam = {
            ...exam,
            id: item.id || String((rawJson as Record<string, unknown>).exam_id ?? crypto.randomUUID()),
            title: item.title || exam.title,
            created_at: item.created_at,
          };
          return built;
        } catch {
          return null;
        }
      })
    );
    return loaded.filter((e): e is Exam => e !== null && e.questions.length > 0);
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeExamRow(row: any): Exam {
  const payload =
    row.data && typeof row.data === 'object'
      ? row.data
      : row.content && typeof row.content === 'object'
        ? row.content
        : row;

  const rawPassages = Array.isArray(payload.passages)
    ? payload.passages
    : Array.isArray(row.passages)
      ? row.passages
      : [];

  const rawQuestions = Array.isArray(payload.questions)
    ? payload.questions
    : Array.isArray(row.questions)
      ? row.questions
      : [];

  const sections: ExamSection[] | undefined = Array.isArray(payload.sections)
    ? payload.sections
    : Array.isArray(row.sections)
      ? row.sections
      : undefined;

  const needsNormalization = rawQuestions.some(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (q: any) => q && typeof q === 'object' && (!q.prompt || !q.type)
  );

  let passages: Passage[] = rawPassages;
  let questions: Question[] = rawQuestions;
  if (needsNormalization && rawQuestions.length > 0) {
    const { exam: normalized } = normalizeImportedExamJson(
      {
        title: row.title ?? payload.title,
        description: row.description ?? payload.description,
        exam_type: row.exam_type ?? payload.exam_type,
        section: row.section ?? payload.section,
        duration_minutes: row.duration_minutes ?? payload.duration_minutes,
        sections,
        passages: rawPassages,
        questions: rawQuestions,
      },
      normalizeExamType(row.exam_type ?? payload.exam_type)
    );
    passages = normalized.passages;
    questions = normalized.questions;
  }

  return {
    id: String(row.id ?? payload.id ?? crypto.randomUUID()),
    title: String(row.title ?? payload.title ?? 'Đề thi chưa đặt tên'),
    description: String(
      row.description ?? payload.description ?? 'Đề luyện thi trực tuyến Parabol'
    ),
    exam_type: normalizeExamType(row.exam_type ?? payload.exam_type),
    section: row.section ?? payload.section ?? 'Tổng hợp',
    duration_minutes: Number(row.duration_minutes ?? payload.duration_minutes ?? 60),
    anti_cheat: row.anti_cheat ?? payload.anti_cheat ?? true,
    continuous_mode: Boolean(
      row.continuous_mode ??
        payload.continuous_mode ??
        row.continuousMode ??
        payload.continuousMode ??
        false
    ),
    irt_release_mode: row.irt_release_mode ?? payload.irt_release_mode,
    irt_release_at: row.irt_release_at ?? payload.irt_release_at ?? null,
    access_code: row.access_code ?? payload.access_code ?? null,
    access_expires_at:
      row.code_expires_at ??
      row.access_expires_at ??
      payload.code_expires_at ??
      payload.access_expires_at ??
      null,
    max_attempts_per_user:
      row.max_attempts_per_user !== undefined && row.max_attempts_per_user !== null
        ? Number(row.max_attempts_per_user)
        : payload.max_attempts_per_user !== undefined &&
            payload.max_attempts_per_user !== null
          ? Number(payload.max_attempts_per_user)
          : null,
    sections,
    passages,
    questions,
    created_at: row.created_at,
  };
}

export async function fetchExams(): Promise<{
  exams: Exam[];
  fromFallback: boolean;
  errorMessage?: string;
}> {
  const hiddenIds = getHiddenExamIds();
  const localExams = await fetchLocalManifestExams();
  const bankExams = loadBundledBankExams();

  const mergeWithLocal = (remote: Exam[]) => {
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const combined: Exam[] = [];
    for (const ex of [...remote, ...localExams, ...bankExams]) {
      if (hiddenIds.has(ex.id)) continue;
      const normTitle = ex.title.trim().toLowerCase();
      if (seenIds.has(ex.id) || seenTitles.has(normTitle)) continue;
      seenIds.add(ex.id);
      seenTitles.add(normTitle);
      combined.push(ex);
    }
    return combined;
  };

  try {
    const { data, error } = await supabase
      .from('exams')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[fetchExams] Supabase error:', error);
      return {
        exams: mergeWithLocal([TSA_SAMPLE_EXAM_2026, SAMPLE_EXAM]),
        fromFallback: true,
        errorMessage: error.message,
      };
    }

    if (!data || data.length === 0) {
      return {
        exams: mergeWithLocal([TSA_SAMPLE_EXAM_2026, SAMPLE_EXAM]),
        fromFallback: true,
      };
    }

    const normalized = data.map(normalizeExamRow).filter((e) => e.questions.length > 0);
    if (normalized.length === 0) {
      return {
        exams: mergeWithLocal([TSA_SAMPLE_EXAM_2026, SAMPLE_EXAM]),
        fromFallback: true,
      };
    }

    const merged = mergeWithLocal(normalized);
    const hasSample2026 =
      hiddenIds.has(TSA_SAMPLE_EXAM_2026.id) ||
      merged.some(
        (e) =>
          e.id === TSA_SAMPLE_EXAM_2026.id ||
          e.title.trim().toLowerCase() === TSA_SAMPLE_EXAM_2026.title.trim().toLowerCase()
      );

    return {
      exams: hasSample2026 ? merged : [TSA_SAMPLE_EXAM_2026, ...merged],
      fromFallback: false,
    };
  } catch (err) {
    console.error('[fetchExams] Unexpected error:', err);
    return {
      exams: mergeWithLocal([TSA_SAMPLE_EXAM_2026, SAMPLE_EXAM]),
      fromFallback: true,
      errorMessage: err instanceof Error ? err.message : 'Lỗi kết nối Supabase',
    };
  }
}

export async function getLeaderboard(examId: string): Promise<{
  attempts: AttemptRecord[];
  errorMessage?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('attempts')
      .select(
        'id, exam_id, student_name, score, correct_count, total_questions, time_spent_seconds, violation_count, is_flagged, user_answers, user_id, avatar_url, created_at'
      )
      .eq('exam_id', examId)
      .order('score', { ascending: false })
      .order('time_spent_seconds', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(50);

    if (error) {
      console.error('[getLeaderboard] Supabase error:', error);
      return { attempts: [], errorMessage: error.message };
    }

    return { attempts: (data ?? []) as AttemptRecord[] };
  } catch (err) {
    console.error('[getLeaderboard] Unexpected error:', err);
    return {
      attempts: [],
      errorMessage: err instanceof Error ? err.message : 'Không thể tải bảng xếp hạng',
    };
  }
}

export async function fetchExamAttemptsForAnalytics(examId: string): Promise<{
  attempts: AttemptRecord[];
  errorMessage?: string;
}> {
  try {
    let { data, error } = await supabase
      .from('attempts')
      .select(
        'id, exam_id, student_name, score, correct_count, total_questions, time_spent_seconds, violation_count, is_flagged, violation_logs, user_id, avatar_url, created_at'
      )
      .eq('exam_id', examId)
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error && error.message?.includes('violation_logs')) {
      const retry = await supabase
        .from('attempts')
        .select(
          'id, exam_id, student_name, score, correct_count, total_questions, time_spent_seconds, violation_count, is_flagged, user_id, avatar_url, created_at'
        )
        .eq('exam_id', examId)
        .order('created_at', { ascending: false })
        .limit(1000);
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      console.error('[fetchExamAttemptsForAnalytics] Supabase error:', error);
      return { attempts: [], errorMessage: error.message };
    }

    return { attempts: (data ?? []) as AttemptRecord[] };
  } catch (err) {
    console.error('[fetchExamAttemptsForAnalytics] Unexpected error:', err);
    return {
      attempts: [],
      errorMessage:
        err instanceof Error ? err.message : 'Không thể tải dữ liệu phổ điểm',
    };
  }
}

export async function fetchAttemptForReview(attemptId: string): Promise<{
  attempt?: AttemptRecord;
  errorMessage?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('attempts')
      .select('*')
      .eq('id', attemptId)
      .maybeSingle();
    if (error) return { errorMessage: error.message };
    if (!data) return { errorMessage: 'Không tìm thấy bài thi này.' };
    return { attempt: data as AttemptRecord };
  } catch (error) {
    return { errorMessage: error instanceof Error ? error.message : 'Không thể tải chi tiết bài thi.' };
  }
}

export async function fetchUserAttemptForReview(userId: string, attemptId: string): Promise<{
  attempt?: AttemptRecord;
  errorMessage?: string;
}> {
  try {
    const { data, error } = await supabase.from('attempts').select('*').eq('id', attemptId).eq('user_id', userId).maybeSingle();
    if (error) return { errorMessage: error.message };
    if (!data) return { errorMessage: 'Không tìm thấy lượt thi này trong tài khoản.' };
    return { attempt: data as AttemptRecord };
  } catch (error) {
    return { errorMessage: error instanceof Error ? error.message : 'Không thể tải lượt thi.' };
  }
}

export async function submitAttempt(attempt: AttemptRecord): Promise<{
  ok: boolean;
  data?: AttemptRecord;
  errorMessage?: string;
}> {
  const payload = {
    exam_id: attempt.exam_id,
    student_name: attempt.student_name,
    status: attempt.status ?? 'exam',
    score: Number(attempt.score),
    correct_count: Number(attempt.correct_count ?? 0),
    total_questions: Number(attempt.total_questions ?? 0),
    time_spent_seconds: Number(attempt.time_spent_seconds ?? 0),
    violation_count: Number(attempt.violation_count ?? 0),
    is_flagged: Boolean(attempt.is_flagged),
    user_answers: attempt.user_answers ?? {},
    ...(attempt.question_times ? { question_times: attempt.question_times } : {}),
    ...(attempt.violation_logs && attempt.violation_logs.length > 0
      ? { violation_logs: attempt.violation_logs }
      : {}),
    user_id: attempt.user_id ?? null,
    avatar_url: attempt.avatar_url ?? null,
  };

  try {
    let { data, error } = await supabase
      .from('attempts')
      .insert([payload])
      .select()
      .single();

    if (
      error &&
      (error.message?.includes('question_times') ||
        error.message?.includes('violation_logs'))
    ) {
      const {
        question_times: _omitQt,
        violation_logs: _omitVl,
        ...fallbackPayload
      } = payload;
      const retry = await supabase
        .from('attempts')
        .insert([fallbackPayload])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('[submitAttempt] Supabase error:', error, 'Payload:', payload);
      return { ok: false, errorMessage: error.message };
    }

    return { ok: true, data: data as AttemptRecord };
  } catch (err) {
    console.error('[submitAttempt] Unexpected error:', err);
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi lưu kết quả',
    };
  }
}

export async function fetchUserAttempts(userId: string): Promise<{
  attempts: AttemptRecord[];
  errorMessage?: string;
}> {
  try {
    const attempts: AttemptRecord[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase.from('attempts').select('*').eq('user_id', userId).order('created_at', { ascending: false }).range(from, from + pageSize - 1);
      if (error) {
        console.error('[fetchUserAttempts] Supabase error:', error);
        return { attempts: [], errorMessage: error.message };
      }
      const page = (data ?? []) as AttemptRecord[];
      attempts.push(...page);
      if (page.length < pageSize) break;
    }
    return { attempts };
  } catch (err) {
    console.error('[fetchUserAttempts] Unexpected error:', err);
    return {
      attempts: [],
      errorMessage: err instanceof Error ? err.message : 'Không thể tải lịch sử thi',
    };
  }
}

export async function upsertExam(
  exam: Omit<Exam, 'id' | 'created_at'> & { id?: string }
): Promise<{
  ok: boolean;
  id?: string;
  errorMessage?: string;
}> {
  try {
    const examId = exam.id && exam.id.trim() ? exam.id.trim() : crypto.randomUUID();
    const payload: Record<string, unknown> = {
      id: examId,
      title: exam.title,
      description: exam.description,
      exam_type: normalizeExamType(exam.exam_type),
      section: exam.section ?? 'Tổng hợp',
      duration_minutes: exam.duration_minutes,
      anti_cheat: exam.anti_cheat ?? true,
      continuous_mode: Boolean(exam.continuous_mode),
      access_code: exam.access_code ? exam.access_code.trim().toUpperCase() : null,
      code_expires_at: exam.access_expires_at || null,
      max_attempts_per_user:
        exam.max_attempts_per_user && exam.max_attempts_per_user > 0
          ? Number(exam.max_attempts_per_user)
          : null,
      sections: exam.sections && exam.sections.length > 0 ? exam.sections : [],
      passages: exam.passages,
      questions: exam.questions,
    };

    const optionalCols = [
      'continuous_mode',
      'code_expires_at',
      'max_attempts_per_user',
      'access_code',
    ];
    let error = null as { message?: string } | null;
    for (let attempt = 0; attempt <= optionalCols.length; attempt += 1) {
      const res = await supabase.from('exams').upsert([payload], { onConflict: 'id' });
      error = res.error;
      if (!error) break;
      const missingCol = optionalCols.find((col) => error?.message?.includes(col));
      if (!missingCol || !(missingCol in payload)) break;
      delete payload[missingCol];
    }

    if (error) {
      console.error('[upsertExam] Supabase error:', error);
      return { ok: false, errorMessage: error.message };
    }
    return { ok: true, id: examId };
  } catch (err) {
    console.error('[upsertExam] Unexpected error:', err);
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi lưu đề thi',
    };
  }
}

export async function updateExamAccessCode(params: {
  examId: string;
  accessCode: string | null;
  codeExpiresAt?: string | null;
  maxAttemptsPerUser?: number | null;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    const cleanCode = params.accessCode ? params.accessCode.trim().toUpperCase() : null;
    const updatePayload: Record<string, unknown> = {
      access_code: cleanCode,
    };
    if (params.codeExpiresAt !== undefined) {
      updatePayload.code_expires_at = params.codeExpiresAt || null;
    }
    if (params.maxAttemptsPerUser !== undefined) {
      updatePayload.max_attempts_per_user =
        params.maxAttemptsPerUser && params.maxAttemptsPerUser > 0
          ? Number(params.maxAttemptsPerUser)
          : null;
    }

    const optionalCols = ['code_expires_at', 'max_attempts_per_user'];
    let error = null as { message?: string } | null;
    for (let i = 0; i <= optionalCols.length; i += 1) {
      const res = await supabase
        .from('exams')
        .update(updatePayload)
        .eq('id', params.examId);
      error = res.error;
      if (!error) break;
      const missingCol = optionalCols.find((col) => error?.message?.includes(col));
      if (!missingCol || !(missingCol in updatePayload)) break;
      delete updatePayload[missingCol];
    }

    if (error) {
      console.error('[updateExamAccessCode] Supabase error:', error);
      return { ok: false, errorMessage: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi cập nhật mã dự thi',
    };
  }
}

export async function deleteExam(examId: string): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      examId
    );
    if (!isUuid) {
      hideExamIdLocally(examId);
    }

    // Remove from local public/exams/manifest.json when running on dev/preview server
    try {
      await fetch('/api/delete-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId }),
      });
    } catch {
      // ignore on static hosting (e.g. Vercel)
    }

    if (isUuid) {
      const { error } = await supabase.from('exams').delete().eq('id', examId);
      if (error) {
        console.error('[deleteExam] Supabase error:', error);
        return { ok: false, errorMessage: error.message };
      }
      hideExamIdLocally(examId);
    }
    return { ok: true };
  } catch (err) {
    console.error('[deleteExam] Unexpected error:', err);
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi xóa đề thi',
    };
  }
}

export async function createExam(
  exam: Omit<Exam, 'id' | 'created_at'> & { id?: string }
): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  const res = await upsertExam(exam);
  return { ok: res.ok, errorMessage: res.errorMessage };
}
