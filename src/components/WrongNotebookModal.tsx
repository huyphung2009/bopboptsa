import { BookOpen, CheckCircle2, X, XCircle, Zap } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { isValidAttempt } from '../lib/achievementService';
import { fetchUserAttempts } from '../lib/examService';
import type {
  AttemptRecord,
  Exam,
  Passage,
  Question,
  UserAnswerValue,
} from '../types/exam';
import { gradeQuestion } from '../utils/scoring';
import { QuestionRenderer } from './QuestionRenderer';
import { MATH_TOPIC_GROUPS, READING_SKILLS, SCIENCE_SKILLS } from '../constants/tsaTopics';
import {
  analyzeWeakestProfile,
  buildWeakPointPracticeExam,
  classifyMistake,
  getResolvedMistakeIds,
  MISTAKE_CATEGORY_META,
  type MistakeCategory,
} from '../utils/weakPointGenerator';
import { MathText } from './MathText';
import { EXAM_TRACKS } from '../constants/examTracks';

interface WrongNotebookModalProps {
  isOpen: boolean;
  inline?: boolean;
  userId?: string;
  exams: Exam[];
  track?: 'TSA' | 'HSA' | 'V-ACT' | 'THPT';
  refreshKey?: number;
  onClose: () => void;
  onRequireAuth?: () => void;
  onStartMistakePractice?: (virtualExam: Exam) => void;
}

interface WrongItem {
  key: string;
  examId: string;
  examTitle: string;
  attemptDate: string;
  wrongCount: number;
  skippedCount: number;
  question: Question;
  passage?: Passage;
  userAnswerLabel: string;
  userAnswer?: UserAnswerValue;
  correctAnswerLabel: string;
}

type MistakeSectionFilter =
  | 'ALL'
  | 'Tư duy Toán học'
  | 'Tư duy Đọc hiểu'
  | 'Tư duy Khoa học';

type MistakeCategoryFilter = 'ALL' | MistakeCategory;

const MISTAKE_CATEGORY_STORAGE_KEY = 'parabol-mistake-categories-v1';

const MISTAKE_FILTERS: MistakeSectionFilter[] = [
  'ALL',
  'Tư duy Toán học',
  'Tư duy Đọc hiểu',
  'Tư duy Khoa học',
];

function formatUserAnswer(q: Question, ans: UserAnswerValue | undefined): string {
  if (ans === undefined || ans === null || ans === '') return 'Chưa trả lời';
  if (q.type === 'single_choice' && typeof ans === 'string') {
    const opt = q.options?.find((o) => o.id === ans);
    return opt ? `${opt.id}. ${opt.text}` : ans;
  }
  if (Array.isArray(ans)) {
    return ans.length > 0 ? ans.join(', ') : 'Chưa trả lời';
  }
  if (typeof ans === 'string') {
    return ans.trim() || 'Chưa trả lời';
  }
  if (typeof ans === 'object') {
    const entries = Object.entries(ans as Record<string, string | boolean | null>);
    if (entries.length === 0) return 'Chưa trả lời';
    return entries
      .map(([k, v]) => {
        if (v === true) return `${k}: Đúng`;
        if (v === false) return `${k}: Sai`;
        return `${k}: ${v ?? 'Trống'}`;
      })
      .join(' | ');
  }
  return String(ans);
}

function formatCorrectAnswer(q: Question): string {
  switch (q.type) {
    case 'single_choice': {
      const opt = q.options?.find((o) => o.id === q.correctOption);
      return opt ? `${opt.id}. ${opt.text}` : q.correctOption || '';
    }
    case 'multiple_choice_multi':
      return (q.correctAnswers ?? []).join(', ');
    case 'short_answer':
      return (q.correctAnswers ?? []).join(' / ');
    case 'true_false':
      return (q.statements ?? [])
        .map((s) => `${s.id}: ${s.correct ? 'Đúng' : 'Sai'}`)
        .join(' | ');
    case 'drag_drop':
      return (q.blanks ?? [])
        .map((b) => `${b.id}: ${b.correctWord}`)
        .join(' | ');
    default:
      return '';
  }
}

export const WrongNotebookModal: React.FC<WrongNotebookModalProps> = ({
  isOpen,
  inline = false,
  userId,
  exams,
  track = 'TSA',
  refreshKey = 0,
  onClose,
  onRequireAuth,
  onStartMistakePractice,
}) => {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [sectionFilter, setSectionFilter] = useState<MistakeSectionFilter>('ALL');
  const [categoryFilter, setCategoryFilter] =
    useState<MistakeCategoryFilter>('ALL');
  const [weakPracticeCount, setWeakPracticeCount] = useState<10 | 15 | 20>(15);
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const [reviewTab, setReviewTab] = useState<'todo' | 'done'>('todo');
  const [includeSkipped, setIncludeSkipped] = useState(true);
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [practiceItems, setPracticeItems] = useState<WrongItem[]>([]);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, UserAnswerValue>>({});
  const resolvedMap = useMemo(
    () => (isOpen ? getResolvedMistakeIds() : {}),
    [isOpen, refreshKey]
  );
  const weakProfile = useMemo(
    () => analyzeWeakestProfile({ attempts, exams }),
    [attempts, exams]
  );
  const [manualCategories, setManualCategories] = useState<
    Record<string, MistakeCategory>
  >(() => {
    try {
      const raw = localStorage.getItem(MISTAKE_CATEGORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!userId) { setReviewed({}); return; }
    try { setReviewed(JSON.parse(localStorage.getItem(`parabol-reviewed-${userId}`) || '{}')); } catch { setReviewed({}); }
  }, [userId]);

  const toggleReviewed = (key: string) => setReviewed((prev) => {
    const next = { ...prev, [key]: !prev[key] };
    try { localStorage.setItem(`parabol-reviewed-${userId}`, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });

  const handleChangeCategory = (itemKey: string, cat: MistakeCategory) => {
    setManualCategories((prev) => {
      const next = { ...prev, [itemKey]: cat };
      try {
        localStorage.setItem(MISTAKE_CATEGORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isOpen || !userId) return;
    let cancelled = false;
    setLoading(true);
    fetchUserAttempts(userId)
      .then((res) => {
        if (!cancelled) setAttempts(res.attempts);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, refreshKey]);

  const wrongItems = useMemo<WrongItem[]>(() => {
    if (!userId) return [];
    const examMap = new Map<string, Exam>();
    for (const ex of exams) examMap.set(ex.id, ex);

    const grouped = new Map<string, WrongItem>();
    const validAttempts = attempts.filter(isValidAttempt);

    for (const attempt of validAttempts) {
      const exam = examMap.get(attempt.exam_id);
      if (!exam || !attempt.user_answers) continue;
      const answers = attempt.user_answers;
      const dateStr = attempt.created_at
        ? new Date(attempt.created_at).toLocaleDateString('vi-VN')
        : '';

      for (const q of exam.questions) {
        const userAns = answers[q.id];
        const graded = gradeQuestion(q, userAns);
        if (!graded.isFullCorrect) {
          const groupKey = `${exam.id}::${q.id}`;
          const existing = grouped.get(groupKey);
          if (existing) {
            if (graded.isAnswered) existing.wrongCount += 1;
            else existing.skippedCount += 1;
          } else {
            const passage = q.passageId
              ? exam.passages.find((p) => p.id === q.passageId)
              : undefined;
            grouped.set(groupKey, {
              key: groupKey,
              examId: exam.id,
              examTitle: exam.title,
              attemptDate: dateStr,
              wrongCount: graded.isAnswered ? 1 : 0,
              skippedCount: graded.isAnswered ? 0 : 1,
              question: q,
              passage,
              userAnswerLabel: formatUserAnswer(q, userAns),
              userAnswer: userAns,
              correctAnswerLabel: formatCorrectAnswer(q),
            });
          }
        }
      }
    }

    return Array.from(grouped.values()).sort((a, b) => b.wrongCount - a.wrongCount);
  }, [attempts, exams, userId]);

  const categorizedItems = useMemo(() => {
    return wrongItems.map((item) => ({
      ...item,
      category:
        manualCategories[item.key] ?? classifyMistake(item.question, item.passage),
    }));
  }, [wrongItems, manualCategories]);

  const categorySummary = useMemo(() => {
    const counts: Record<MistakeCategory, number> = {
      missing_data: 0,
      calculation: 0,
      concept_trap: 0,
    };
    for (const item of categorizedItems) {
      counts[item.category] += 1;
    }
    const total = categorizedItems.length;
    const topCategory = (Object.keys(counts) as MistakeCategory[]).sort(
      (a, b) => counts[b] - counts[a]
    )[0];
    return { counts, total, topCategory };
  }, [categorizedItems]);

  const filteredItems = useMemo(() => {
    return categorizedItems.filter((item) => {
      if (!includeSkipped && item.wrongCount === 0) return false;
      if (
        sectionFilter !== 'ALL' &&
        !item.question.section.toLowerCase().includes(sectionFilter.toLowerCase())
      ) {
        return false;
      }
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (topicFilter !== 'ALL' && item.question.topic !== topicFilter && item.question.domain !== topicFilter) return false;
      if (Boolean(reviewed[item.key]) !== (reviewTab === 'done')) return false;
      return true;
    });
  }, [categorizedItems, sectionFilter, categoryFilter, topicFilter, reviewed, reviewTab, includeSkipped]);

  const handleCreatePracticeExam = () => {
    const prioritized = categorizedItems.filter((item) => item.wrongCount > 0).sort((a, b) => b.wrongCount - a.wrongCount);
    if (!onStartMistakePractice || prioritized.length === 0) return;
    const picked = prioritized.slice(0, 10);
    const passageMap = new Map<string, Passage>();
    const questions: Question[] = picked.map((item) => {
      if (item.passage && !passageMap.has(item.passage.id)) {
        passageMap.set(item.passage.id, item.passage);
      }
      return { ...item.question };
    });

    const virtualExam: Exam = {
      id: `mistake-review-${Date.now()}`,
      title: `Đề ôn lại câu sai (${questions.length} câu)`,
      description: 'Phiên luyện tập tổng hợp từ Sổ tay câu sai cá nhân.',
      exam_type: 'TSA',
      section: sectionFilter === 'ALL' ? 'Tổng hợp' : sectionFilter,
      duration_minutes: Math.max(15, questions.length * 2),
      anti_cheat: false,
      passages: Array.from(passageMap.values()),
      questions,
    };

    onClose();
    onStartMistakePractice(virtualExam);
  };

  if (!isOpen) return null;

  if (inline) {
    return <div className="animate-view-enter space-y-3">
      <section className="relative flex flex-col gap-4 overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-r from-[var(--track-primary,#cd1627)] to-slate-700 p-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-xl font-bold">Ôn hôm nay: {Math.min(10, wrongItems.length)} câu</h1>
        <p className="mt-1 text-sm text-slate-600">Ưu tiên câu bạn thường sai nhất trong lịch sử thi.</p>
        </div><button type="button" onClick={() => { setPracticeItems([...categorizedItems].filter((item) => item.wrongCount > 0).sort((a, b) => b.wrongCount - a.wrongCount).slice(0, 10)); setPracticeIndex(0); setPracticeAnswers({}); }} className="relative z-10 shrink-0 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[var(--track-primary,#cd1627)] shadow-sm">Bắt đầu</button>
      </section>
      {practiceItems.length > 0 && <section className="rounded-2xl border border-gray-200 bg-white p-4" aria-label="Luyện tập câu sai"><div className="mb-3 flex items-center justify-between"><strong className="text-sm text-[#cd1627]">Luyện câu {practiceIndex + 1}/{practiceItems.length}</strong><button type="button" onClick={() => setPracticeItems([])} className="text-xs underline">Thoát</button></div><QuestionRenderer question={practiceItems[practiceIndex].question} answer={practiceAnswers[practiceItems[practiceIndex].question.id]} onChange={(answer) => setPracticeAnswers((prev) => ({ ...prev, [practiceItems[practiceIndex].question.id]: answer }))} /><div className="mt-4 flex justify-end"><button type="button" className="btn btn-crimson btn-sm" onClick={() => practiceIndex + 1 < practiceItems.length ? setPracticeIndex((index) => index + 1) : setPracticeItems([])}>{practiceIndex + 1 < practiceItems.length ? 'Câu tiếp theo' : 'Hoàn thành'}</button></div></section>}
      <section className="rounded-xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 p-4"><div className="flex gap-5"><button onClick={() => setReviewTab('todo')} className={`relative z-10 border-b-2 px-1 py-2 text-sm font-semibold ${reviewTab === 'todo' ? 'border-[var(--track-primary,#cd1627)] text-[var(--track-primary,#cd1627)]' : 'border-transparent text-slate-500'}`}>Chưa ôn ({wrongItems.filter((item) => !reviewed[item.key]).length})</button><button onClick={() => setReviewTab('done')} className={`relative z-10 border-b-2 px-1 py-2 text-sm font-semibold ${reviewTab === 'done' ? 'border-[var(--track-primary,#cd1627)] text-[var(--track-primary,#cd1627)]' : 'border-transparent text-slate-500'}`}>Đã ôn ({wrongItems.filter((item) => reviewed[item.key]).length})</button></div><label className="relative z-10 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={includeSkipped} onChange={(event) => setIncludeSkipped(event.target.checked)} />Gồm câu bỏ trống</label></div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-300 p-4"><select value={sectionFilter} onChange={(event) => setSectionFilter(event.target.value as MistakeSectionFilter)} className="relative z-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"><option value="ALL">Mọi phần thi</option>{MISTAKE_FILTERS.filter((item) => item !== 'ALL').map((item) => <option key={item} value={item}>{item}</option>)}</select><select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)} className="relative z-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"><option value="ALL">Mọi chương</option>{[...Object.keys(MATH_TOPIC_GROUPS), ...READING_SKILLS, ...SCIENCE_SKILLS].map((topic) => <option key={topic} value={topic}>{topic}</option>)}</select>{MISTAKE_FILTERS.map((filter) => <button key={filter} type="button" onClick={() => setSectionFilter(filter)} className={`relative z-10 rounded-full border px-3 py-2 text-xs font-semibold transition-all duration-150 ${sectionFilter === filter ? 'border-[#cd1627] bg-[#cd1627] text-white' : 'border-slate-300 text-slate-900 hover:border-slate-500'}`}>{filter === 'ALL' ? 'Tất cả phần' : filter}</button>)}</div>
        <div className="space-y-2 p-3 sm:p-4">{filteredItems.length ? filteredItems.map((item, index) => <article key={item.key} className="relative z-10 rounded-xl border border-slate-200/80 bg-white p-3 transition-all duration-150 hover:border-slate-300 hover:shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><strong className="text-slate-900">Câu {index + 1} · {item.examTitle}</strong><span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">Sai {item.wrongCount} lần</span></div><div className="mt-2 text-sm leading-6 text-slate-700"><MathText text={item.question.prompt}/></div><div className="mt-2 flex flex-wrap items-center gap-2"><button type="button" onClick={() => setOpenItem(openItem === item.key ? null : item.key)} className="relative z-10 text-xs font-semibold text-slate-700 underline underline-offset-2 hover:text-[#cd1627]">{openItem === item.key ? 'Ẩn câu trả lời' : 'Xem lại câu'}</button><button type="button" onClick={() => toggleReviewed(item.key)} className="relative z-10 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">{reviewed[item.key] ? 'Đánh dấu chưa ôn' : 'Đánh dấu đã ôn'}</button>{item.question.topic && <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">{item.question.topic}</span>}</div>{openItem === item.key && <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3"><QuestionRenderer question={item.question} answer={item.userAnswer} readOnly/>{item.question.explanation && <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold text-slate-700">Lời giải</summary><MathText text={item.question.explanation}/></details>}</div>}</article>) : <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">{loading ? 'Đang tải sổ tay câu sai…' : reviewTab === 'todo' ? 'Chưa có câu nào cần ôn trong mục này.' : 'Chưa có câu nào được đánh dấu đã ôn.'}</p>}</div>
      </section>
    </div>;
  }

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-[55] flex items-center justify-center bg-gray-900/35 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="animate-modal-enter w-full max-w-3xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-crimson" />
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                Sổ tay câu sai
              </h3>
              <p className="text-xs text-gray-500">
                Tự động gom câu sai từ lịch sử thi ({wrongItems.length} câu cần ôn)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div style={{ '--track-primary': EXAM_TRACKS[track].primary } as React.CSSProperties} className="mx-4 mt-3 flex items-center justify-between rounded-xl bg-[var(--track-primary)] px-4 py-3 text-white">
          <div><strong className="text-sm">Ôn hôm nay: {Math.min(10, wrongItems.length)} câu</strong><p className="text-xs text-white/80">Ưu tiên câu bạn thường sai nhất</p></div>
          {onStartMistakePractice && <button type="button" onClick={() => { setPracticeItems([...categorizedItems].filter((item) => item.wrongCount > 0).sort((a, b) => b.wrongCount - a.wrongCount).slice(0, 10)); setPracticeIndex(0); setPracticeAnswers({}); }} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#cd1627]">Bắt đầu</button>}
        </div>
         {practiceItems.length > 0 && <section className="animate-view-enter mx-4 my-3 rounded-2xl border border-gray-200 bg-white p-4" aria-label="Luyện tập câu sai">
          <div className="mb-3 flex items-center justify-between"><strong className="text-sm text-[#cd1627]">Luyện câu {practiceIndex + 1}/{practiceItems.length}</strong><button type="button" onClick={() => setPracticeItems([])} className="text-xs underline">Thoát</button></div>
          <QuestionRenderer question={practiceItems[practiceIndex].question} answer={practiceAnswers[practiceItems[practiceIndex].question.id]} onChange={(answer) => setPracticeAnswers((prev) => ({ ...prev, [practiceItems[practiceIndex].question.id]: answer }))} />
          {practiceAnswers[practiceItems[practiceIndex].question.id] !== undefined && <div className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${gradeQuestion(practiceItems[practiceIndex].question, practiceAnswers[practiceItems[practiceIndex].question.id]).isFullCorrect ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-[#cd1627]'}`}>{gradeQuestion(practiceItems[practiceIndex].question, practiceAnswers[practiceItems[practiceIndex].question.id]).isFullCorrect ? 'Chính xác!' : 'Chưa đúng — xem đáp án bên dưới.'}<div className="mt-2 text-xs text-[#5e4249]">Đáp án: {practiceItems[practiceIndex].correctAnswerLabel}</div>{practiceItems[practiceIndex].question.explanation && <div className="mt-2 font-normal"><MathText text={practiceItems[practiceIndex].question.explanation} /></div>}</div>}
          <div className="mt-4 flex justify-end"><button type="button" className="btn btn-crimson btn-sm" onClick={() => practiceIndex + 1 < practiceItems.length ? setPracticeIndex((index) => index + 1) : setPracticeItems([])}>{practiceIndex + 1 < practiceItems.length ? 'Câu tiếp theo' : 'Hoàn thành'}</button></div>
        </section>}
        {/* Filter & Practice Generator Bar */}
        {userId && (
          <div className="px-6 py-3 border-b border-[var(--line)] bg-white space-y-2.5">
            <div className="flex gap-2"><button onClick={() => setReviewTab('todo')} className={`rounded-full px-3 py-1 text-xs font-bold ${reviewTab === 'todo' ? 'bg-[#cd1627] text-white' : 'bg-gray-100'}`}>Chưa ôn ({wrongItems.filter((x) => !reviewed[x.key]).length})</button><button onClick={() => setReviewTab('done')} className={`rounded-full px-3 py-1 text-xs font-bold ${reviewTab === 'done' ? 'bg-[#cd1627] text-white' : 'bg-gray-100'}`}>Đã ôn ({wrongItems.filter((x) => reviewed[x.key]).length})</button></div>
          <div className="flex flex-wrap items-center gap-3 text-xs"><label className="flex items-center gap-1.5 text-slate-900"><input type="checkbox" checked={includeSkipped} onChange={(event) => setIncludeSkipped(event.target.checked)} />Gồm câu bỏ trống</label><select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900"><option value="ALL">Mọi chương</option>{[...Object.keys(MATH_TOPIC_GROUPS), ...READING_SKILLS, ...SCIENCE_SKILLS].map((topic) => (<option key={topic} value={topic}>{topic}</option>))}</select></div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-nowrap gap-1.5 overflow-x-auto">
                {MISTAKE_FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSectionFilter(f)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold border transition-all cursor-pointer ${
                      sectionFilter === f
                        ? 'bg-crimson text-white border-crimson'
                        : 'bg-[#fff9fa] text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                    }`}
                  >
                    {f === 'ALL' ? 'Tất cả phần' : f}
                  </button>
                ))}
              </div>

              {onStartMistakePractice && filteredItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleCreatePracticeExam}
                  className="btn btn-crimson btn-sm shrink-0"
                >
                  <Zap className="w-3.5 h-3.5" />
                  ⚡ Tạo đề ôn lại ({Math.min(20, filteredItems.length)} câu)
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-700 mr-1">
                Dạng lỗi:
              </span>
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-all cursor-pointer ${
                  categoryFilter === 'ALL'
                    ? 'bg-[#2a161b] text-white border-[#2a161b]'
                    : 'bg-white text-[#5e4249] border-[var(--line)]'
                }`}
              >
                Tất cả ({categorySummary.total})
              </button>
              {(Object.keys(MISTAKE_CATEGORY_META) as MistakeCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-all cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-crimson text-white border-crimson'
                      : 'bg-white text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                  }`}
                >
                  {MISTAKE_CATEGORY_META[cat].label} ({categorySummary.counts[cat]})
                </button>
              ))}
            </div>

            {categorySummary.total > 0 && (
              <div className="rounded-xl border border-[var(--line)] bg-[#fff9fa] px-3.5 py-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#2a161b]">
                    ⚠️ Dạng lỗi chiếm tỷ trọng cao nhất:{' '}
                    <span className="text-crimson">
                      {MISTAKE_CATEGORY_META[categorySummary.topCategory].label}
                    </span>{' '}
                    (
                    {Math.round(
                      (categorySummary.counts[categorySummary.topCategory] /
                        categorySummary.total) *
                        100
                    )}
                    %)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white border border-[var(--line)] overflow-hidden flex">
                  {(Object.keys(MISTAKE_CATEGORY_META) as MistakeCategory[]).map((cat) => {
                    const pct =
                      (categorySummary.counts[cat] / categorySummary.total) * 100;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={cat}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: MISTAKE_CATEGORY_META[cat].barColor,
                        }}
                        title={`${MISTAKE_CATEGORY_META[cat].label}: ${categorySummary.counts[cat]} câu (${Math.round(pct)}%)`}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="p-5 sm:p-6 max-h-[68vh] overflow-y-auto custom-scrollbar space-y-4">
          {userId && weakProfile && onStartMistakePractice && (
            <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50/90 via-white to-[#fff6f7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-600" />
                  Gói ôn tập khắc phục điểm yếu hôm nay
                </div>
                <p className="text-[11px] text-[#5e4249]">
                  Phần yếu nhất:{' '}
                  <strong className="text-crimson">
                    {weakProfile.weakestSection} ({weakProfile.weakestSectionAccuracy}%)
                  </strong>{' '}
                  · Dạng lỗi hay gặp:{' '}
                  <strong>
                    {MISTAKE_CATEGORY_META[weakProfile.topMistakeCategory].label}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={weakPracticeCount}
                  onChange={(e) =>
                    setWeakPracticeCount(Number(e.target.value) as 10 | 15 | 20)
                  }
                  className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[#2a161b]"
                >
                  <option value={10}>10 câu</option>
                  <option value={15}>15 câu</option>
                  <option value={20}>20 câu</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const virtualExam = buildWeakPointPracticeExam({
                      targetSection: weakProfile.weakestSection,
                      targetExamType: weakProfile.weakestExamType,
                      questionCount: weakPracticeCount,
                      exams,
                      attempts,
                      targetCategory: weakProfile.topMistakeCategory,
                    });
                    onClose();
                    onStartMistakePractice(virtualExam);
                  }}
                  className="btn btn-crimson btn-sm"
                >
                  ⚡ Tạo đề luyện tập cá nhân hóa
                </button>
              </div>
            </div>
          )}

          {!userId ? (
            <div className="rounded-2xl border border-[var(--line)] bg-[#fff9fa] p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#2a161b]">
                Bạn cần đăng nhập để xem Sổ tay câu sai cá nhân.
              </p>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="btn btn-crimson btn-sm"
                >
                  Đăng nhập ngay
                </button>
              )}
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-xs text-[#876870]">
              Đang tổng hợp các câu sai từ lịch sử thi...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-400 bg-[#fff9fa] p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-[#2a161b]">
                Tuyệt vời! Chưa ghi nhận câu sai nào ở mục này.
              </p>
              <p className="text-xs text-slate-700">
                Hãy hoàn thành thêm đề thi để hệ thống tự động lưu các câu cần ôn lại tại đây.
              </p>
            </div>
          ) : (
            filteredItems.map((item, idx) => (
              <div
                key={item.key}
                className="rounded-2xl border border-[var(--line)] bg-white p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#876870]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-crimson">
                      Câu {idx + 1} · {item.examTitle}
                    </span>
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      Sai {item.wrongCount} lần
                    </span>
                    {item.skippedCount > 0 && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">Bỏ trống {item.skippedCount} lần</span>}
                    {Boolean(resolvedMap[item.question.id] || resolvedMap[item.key]) && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        ✓ Đã khắc phục
                      </span>
                    )}
                    <select
                      value={item.category}
                      onChange={(e) =>
                        handleChangeCategory(
                          item.key,
                          e.target.value as MistakeCategory
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold cursor-pointer focus:outline-none ${
                        MISTAKE_CATEGORY_META[item.category].badgeClass
                      }`}
                    >
                      {(Object.keys(MISTAKE_CATEGORY_META) as MistakeCategory[]).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {MISTAKE_CATEGORY_META[cat].label}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  {item.attemptDate && <span className="font-mono">{item.attemptDate}</span>}
                </div>

                <div className="text-sm text-[#2a161b] leading-relaxed">
                  <MathText text={item.question.prompt} />
                </div>
                <button type="button" onClick={() => setOpenItem(openItem === item.key ? null : item.key)} className="text-xs font-semibold text-[#cd1627] underline">{openItem === item.key ? 'Ẩn câu hỏi' : 'Xem câu hỏi và đáp án'}</button>
                {openItem === item.key && <div className="rounded-xl border border-[#f0d7dc] p-3"><QuestionRenderer question={item.question} answer={item.userAnswer} readOnly />{item.question.explanation && <details className="mt-3 rounded-lg bg-[#fff5f6] p-3"><summary className="cursor-pointer text-xs font-bold text-[#cd1627]">Lời giải</summary><div className="mt-2 text-sm"><MathText text={item.question.explanation} /></div></details>}</div>}
                {item.question.topic && <span className="inline-flex rounded-full bg-[#fff1f3] px-2 py-1 text-[10px] font-semibold text-[#cd1627]">{item.question.topic}</span>}
                <button type="button" onClick={() => toggleReviewed(item.key)} className="ml-2 rounded-full border border-[#ead4d8] px-2.5 py-1 text-[10px] font-semibold">{reviewed[item.key] ? 'Đánh dấu chưa ôn' : 'Đánh dấu đã ôn'}</button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-800 flex items-start gap-1.5">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <div>
                      <span className="font-semibold">Gần nhất chọn: </span>
                      {item.userAnswerLabel}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-800 flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <div>
                      <span className="font-semibold">Đáp án đúng: </span>
                      {item.correctAnswerLabel}
                    </div>
                  </div>
                </div>

                {item.question.explanation && (
                  <div className="rounded-xl bg-[#fff8f9] border border-[var(--line)] px-3.5 py-2.5 text-xs text-[#4a3037] leading-relaxed">
                    <span className="font-semibold text-crimson">Lời giải: </span>
                    <MathText text={item.question.explanation} />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
