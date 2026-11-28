import { supabase } from './supabase';

export interface QuestionReportRecord {
  id: string;
  exam_id: string;
  exam_title: string;
  question_id: string;
  question_number: number;
  user_id?: string | null;
  reporter_name?: string | null;
  reason: string;
  note?: string | null;
  status: 'pending' | 'resolved';
  created_at: string;
}

const LOCAL_REPORTS_KEY = 'parabol_question_reports_v1';

function readLocalReports(): QuestionReportRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPORTS_KEY);
    return raw ? (JSON.parse(raw) as QuestionReportRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReports(items: QuestionReportRecord[]): void {
  try {
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export async function submitQuestionReport(params: {
  examId: string;
  examTitle: string;
  questionId: string;
  questionNumber: number;
  userId?: string | null;
  reporterName?: string | null;
  reason: string;
  note?: string;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  const localItem: QuestionReportRecord = {
    id: crypto.randomUUID(),
    exam_id: params.examId,
    exam_title: params.examTitle,
    question_id: params.questionId,
    question_number: params.questionNumber,
    user_id: params.userId ?? null,
    reporter_name: params.reporterName ?? 'Thí sinh Parabol',
    reason: params.reason,
    note: params.note?.trim() || null,
    status: 'pending',
    created_at: new Date().toISOString(),
  };

  try {
    const { error } = await supabase.from('question_reports').insert([
      {
        exam_id: localItem.exam_id,
        exam_title: localItem.exam_title,
        question_id: localItem.question_id,
        question_number: localItem.question_number,
        user_id: localItem.user_id,
        reporter_name: localItem.reporter_name,
        reason: localItem.reason,
        note: localItem.note,
        status: 'pending',
      },
    ]);

    if (error) {
      writeLocalReports([localItem, ...readLocalReports()]);
      return { ok: true };
    }
    return { ok: true };
  } catch {
    writeLocalReports([localItem, ...readLocalReports()]);
    return { ok: true };
  }
}

export async function fetchQuestionReports(): Promise<QuestionReportRecord[]> {
  const local = readLocalReports();
  try {
    const { data, error } = await supabase
      .from('question_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (!error && data) {
      const merged = new Map<string, QuestionReportRecord>();
      for (const item of data as QuestionReportRecord[]) merged.set(item.id, item);
      for (const item of local) {
        if (!merged.has(item.id)) merged.set(item.id, item);
      }
      return Array.from(merged.values()).sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    }
  } catch {
    // fallback
  }
  return local.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export async function resolveQuestionReport(id: string): Promise<void> {
  const local = readLocalReports().map((r) =>
    r.id === id ? { ...r, status: 'resolved' as const } : r
  );
  writeLocalReports(local);

  try {
    await supabase
      .from('question_reports')
      .update({ status: 'resolved' })
      .eq('id', id);
  } catch {
    // ignore
  }
}
