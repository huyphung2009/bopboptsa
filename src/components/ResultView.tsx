import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudCheck,
  CloudOff,
  Flag,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchTopCommunitySolutionsMap,
  type BountySolutionRecord,
} from '../lib/bountyService';
import type { Exam, ExamAttemptResult } from '../types/exam';
import type { AttemptRecord } from '../types/exam';
import { fetchExamAttemptsForAnalytics, fetchUserAttempts } from '../lib/examService';
import { useIrtVisibility } from '../lib/irtVisibility';
import { analyzeTimeBlackHoles, formatShortMinSec } from '../utils/blackHole';
import { getRankByXp } from '../utils/ranks';
import { formatDuration, getExamMinValidSeconds, gradeQuestion } from '../utils/scoring';
import { getAttemptReviewStatus } from '../utils/attemptReview';
import {
  buildSectionDetailedReports,
  generateGeminiSectionAdvice,
} from '../utils/sectionReportAdvisor';
import { buildWeakPointPracticeExam } from '../utils/weakPointGenerator';
import { LeaderboardModal } from './LeaderboardModal';
import { MathText } from './MathText';
import { QuestionRenderer } from './QuestionRenderer';
import { RankBadge, XpProgressBar } from './RankBadge';
import { ReportQuestionModal } from './ReportQuestionModal';

export interface XpAwardSummary {
  earnedXp: number;
  previousXp: number;
  newXp: number;
  isGuest: boolean;
}

interface ResultViewProps {
  exam: Exam;
  exams?: Exam[];
  result: ExamAttemptResult;
  reviewAttemptId?: string;
  userId?: string | null;
  isAuthenticated: boolean;
  saveStatus: 'saving' | 'saved' | 'error';
  saveError?: string;
  xpAward: XpAwardSummary | null;
  isTestMode?: boolean;
  leaderboardRefreshKey: number;
  onBackHome: () => void;
  onRetry: () => void;
  onRequireAuth: (notice: string) => void;
  onStartWeakPointPractice?: (virtualExam: Exam) => void;
  onOpenWrongBook?: () => void;
}

export const ResultView: React.FC<ResultViewProps> = ({
  exam,
  exams = [],
  result,
  reviewAttemptId,
  userId,
  isAuthenticated,
  saveStatus,
  saveError,
  xpAward,
  isTestMode = false,
  leaderboardRefreshKey,
  onBackHome,
  onRetry,
  onRequireAuth,
  onStartWeakPointPractice,
  onOpenWrongBook,
}) => {
  const canSeeIrt = useIrtVisibility()(exam);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    examId: string;
    examTitle: string;
    questionId: string;
    questionNumber: number;
  } | null>(null);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});
  const [topSolutions, setTopSolutions] = useState<
    Record<string, BountySolutionRecord>
  >({});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [aiAdviceMap, setAiAdviceMap] = useState<
    Record<string, { currentAbility: string; quickAdvice: string[] }>
  >({});
  const [loadingAiAdvice, setLoadingAiAdvice] = useState(false);
  const [aiAdviceError, setAiAdviceError] = useState<string | null>(null);
  const [previousAttempts, setPreviousAttempts] = useState<AttemptRecord[]>([]);
  const [peerAttempts, setPeerAttempts] = useState<AttemptRecord[]>([]);
  const validPeerAttempts = peerAttempts.filter((attempt) => !attempt.is_flagged && !attempt.is_cheating && (attempt.violation_count ?? 0) <= 3);
  const peerScoreBasis = validPeerAttempts.length ? validPeerAttempts.map((attempt) => Number(attempt.score)).concat(Number(result.score100)) : [];
  const histogramBins = Array.from({ length: 10 }, (_, index) => {
    const start = index * 10;
    const count = peerScoreBasis.filter((score) => score >= start && (index === 9 ? score <= 100 : score < start + 10)).length;
    return { start, count };
  });
  const ownBin = Math.min(9, Math.max(0, Math.floor(result.score100 / 10)));

  useEffect(() => {
    const ids = exam.questions.map((q) => q.id);
    if (ids.length === 0) return;
    let cancelled = false;
    fetchTopCommunitySolutionsMap(ids).then((map) => {
      if (!cancelled) setTopSolutions(map);
    });
    return () => {
      cancelled = true;
    };
  }, [exam.questions]);

  useEffect(() => {
    if (isTestMode || !isAuthenticated) return;
    let cancelled = false;
    const load = async () => {
      const [peers, mine] = await Promise.all([
        fetchExamAttemptsForAnalytics(exam.id),
        userId ? fetchUserAttempts(userId) : Promise.resolve({ attempts: [] }),
      ]);
      if (!cancelled) {
        setPeerAttempts(peers.attempts);
        setPreviousAttempts(mine.attempts.filter((attempt) => attempt.exam_id === exam.id));
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [exam.id, isAuthenticated, isTestMode, userId]);

  const oldRank = xpAward ? getRankByXp(xpAward.previousXp) : null;
  const newRank = xpAward ? getRankByXp(xpAward.newXp) : null;
  const leveledUp =
    Boolean(oldRank && newRank && newRank.level > oldRank.level && !xpAward?.isGuest);

  const blackHoleAnalysis = useMemo(
    () => analyzeTimeBlackHoles(exam, result),
    [exam, result]
  );
  const sectionDetailedReports = useMemo(
    () => buildSectionDetailedReports(exam, result),
    [exam, result]
  );
  const hasTrackedTimes = Boolean(
    result.questionTimes && Object.keys(result.questionTimes).length > 0
  );
  const analytics = useMemo(() => exam.questions.map((question, index) => {
    const graded = gradeQuestion(question, result.answers[question.id]);
    return { question, number: index + 1, status: getAttemptReviewStatus(graded) };
  }), [exam.questions, result.answers]);
  const sectionAnalytics = useMemo(() => {
    const groups = new Map<string, typeof analytics>();
    for (const item of analytics) groups.set(item.question.section || 'Khác', [...(groups.get(item.question.section || 'Khác') ?? []), item]);
    return [...groups.entries()].map(([title, items]) => ({ title, items, correct: items.filter((x) => x.status === 'correct').length, wrong: items.filter((x) => x.status === 'incorrect').length, skipped: items.filter((x) => x.status === 'skipped').length }));
  }, [analytics]);
  const weakTopics = useMemo(() => {
    const groups = new Map<string, { total: number; wrong: number }>();
    analytics.forEach(({ question, status }) => {
      const topic = question.topic || question.domain || question.skill;
      if (!topic) return;
      const entry = groups.get(topic) ?? { total: 0, wrong: 0 };
      entry.total += 1;
      if (status !== 'correct') entry.wrong += 1;
      groups.set(topic, entry);
    });
    return [...groups.entries()].filter(([, value]) => value.wrong > 0).sort((a, b) => b[1].wrong / b[1].total - a[1].wrong / a[1].total).slice(0, 4);
  }, [analytics]);
  const topicAnalytics = useMemo(() => {
    const groups = new Map<string, { total: number; correct: number }>();
    analytics.forEach(({ question, status }) => {
      const topic = question.topic || question.domain || question.skill;
      if (!topic) return;
      const entry = groups.get(topic) ?? { total: 0, correct: 0 };
      entry.total += 1;
      if (status === 'correct') entry.correct += 1;
      groups.set(topic, entry);
    });
    return [...groups.entries()].map(([title, counts]) => ({ title, ...counts }));
  }, [analytics]);
  const cognitiveAnalytics = useMemo(() => (['M1', 'M2', 'M3'] as const).map((level) => {
    const items = analytics.filter(({ question }) => question.level === level);
    return { level, items, correct: items.filter(({ status }) => status === 'correct').length };
  }).filter(({ items }) => items.length > 0), [analytics]);
  const [analyticsSection, setAnalyticsSection] = useState('all');
  const [scienceGrouping, setScienceGrouping] = useState<'skill' | 'domain'>('skill');

  const jumpToQuestion = (questionId: string) => document.getElementById(`result-question-${questionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const handleRunGeminiAdvice = async () => {
    setAiAdviceError(null);
    let apiKey = '';
    try {
      apiKey = localStorage.getItem('parabol-gemini-api-key') || '';
    } catch {
      apiKey = '';
    }
    if (!apiKey.trim()) {
      const entered = window.prompt(
        'Nhập Gemini API Key để AI phân tích sâu từng phần thi:'
      );
      if (!entered || !entered.trim()) return;
      apiKey = entered.trim();
      try {
        localStorage.setItem('parabol-gemini-api-key', apiKey);
      } catch {
        // ignore
      }
    }

    setLoadingAiAdvice(true);
    try {
      const model =
        localStorage.getItem('parabol-gemini-model') || 'gemini-3.8-flash';
      const advice = await generateGeminiSectionAdvice({
        apiKey,
        model,
        exam,
        result,
        reports: sectionDetailedReports,
      });
      setAiAdviceMap(advice);
    } catch (err) {
      setAiAdviceError(
        err instanceof Error ? err.message : 'Không thể gọi Gemini AI.'
      );
    } finally {
      setLoadingAiAdvice(false);
    }
  };

  return (
      <div key={`${exam.id}-${reviewAttemptId ?? result.submittedAt}`} className="animate-view-enter relative min-h-screen bg-[#f8f9fb] text-gray-900 pb-16 overflow-x-hidden">
        <div className="relative">

        {/* Frosted Topbar */}
        <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
          <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
            <button
              onClick={onBackHome}
              className="btn btn-ghost btn-sm !px-2.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại lịch sử
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowLeaderboard(true)}
                className="btn btn-pill btn-sm"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                Bảng xếp hạng
              </button>
              <button
                onClick={onRetry}
                className="btn btn-crimson btn-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Làm lại
              </button>
            </div>
          </div>
        </header>

        <main className="relative mx-auto max-w-6xl space-y-4 px-4 pt-4 sm:px-5">
          {/* Test Mode Isolation Banner */}
          {isTestMode && (
            <section className="rounded-2xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50/90 dark:bg-indigo-950/40 p-4 sm:p-5 flex items-center gap-3">
              <span className="text-lg shrink-0">🧪</span>
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                  Chế độ Test đề — Đã cô lập, không lưu vào BXH, Phổ điểm hay XP
                </h2>
                <p className="text-xs text-indigo-700 dark:text-indigo-300">
                  Bạn có thể kiểm tra điểm quy đổi, thống kê từng phần và lời giải KaTeX bên dưới mà không ảnh hưởng dữ liệu hệ thống.
                </p>
              </div>
            </section>
          )}

          {/* Flagged Violation Notice */}
          {(result.isFlagged || (result.violationCount ?? 0) > 3) && (
            <section className="rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50/90 dark:bg-rose-950/40 p-4 sm:p-5 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-rose-800 dark:text-rose-300">
                  Bài thi bị đánh dấu Vi phạm quy chế ({result.violationCount ?? 4} lần vi phạm)
                </h2>
                <p className="text-xs text-rose-700 dark:text-rose-400 leading-relaxed">
                  Hệ thống đã tự động khóa và nộp bài do vượt quá 3 lần cảnh báo giám sát.
                  Bài thi này không được cộng điểm kinh nghiệm (XP) và không được xét vào
                  Top vinh danh trên Bảng xếp hạng.
                </p>
              </div>
            </section>
          )}

          {/* Level Up / +XP Banner */}
          {xpAward && (
            <section
              className={`glass-card rounded-[24px] p-5 transition-all ${
                leveledUp
                  ? 'border-[#dc263e]/45 bg-gradient-to-r from-[#ffeff1]/90 via-white/85 to-[#fff5f6]/90 dark:from-[#361621]/90 dark:to-[#1d0f15]/90'
                  : ''
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-2.5 py-0.5 text-xs font-mono font-bold text-teal-700 dark:text-teal-300">
                      <Sparkles className="w-3 h-3" />+{xpAward.earnedXp} XP
                    </span>
                    {!xpAward.isGuest && <RankBadge xp={xpAward.newXp} />}
                    {leveledUp && newRank && (
                      <span className="text-xs font-bold text-crimson dark:text-[#fbbac3] animate-pulse">
                        Chúc mừng bạn đã thăng cấp lên {newRank.name}!
                      </span>
                    )}
                  </div>
                  {xpAward.isGuest && (
                    <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                      Đăng nhập Google để tích lũy XP và thăng hạng Cấp bậc Parabol qua từng bài thi.
                    </p>
                  )}
                </div>

                {!xpAward.isGuest && (
                  <div className="w-full sm:w-64">
                    <XpProgressBar xp={xpAward.newXp} />
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Score Summary Card */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
            <div className="grid gap-7 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-crimson">
                  Kết quả bài thi
                </p>
                <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{result.examTitle || exam.title || 'Kết quả bài thi'}</h1>
                <p className="text-sm text-[#876870] dark:text-[#c49ba3]">
                  Thí sinh:{' '}
                  <span className="font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                    {result.studentName}
                  </span>
                </p>
                <p className="text-xs text-gray-500">{result.submittedAt && !Number.isNaN(new Date(result.submittedAt).getTime()) ? `Nộp lúc ${new Date(result.submittedAt).toLocaleString('vi-VN')}` : 'Chưa có thời điểm nộp'} · {isTestMode ? 'Luyện tập' : 'Thi chính thức'}</p>

                <div className="pt-2">
                  {isTestMode ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      🧪 Chế độ Test đề (Không lưu BXH / XP)
                    </span>
                  ) : saveStatus === 'saving' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#876870] dark:text-[#c49ba3]">
                      Đang lưu kết quả...
                    </span>
                  ) : saveStatus === 'saved' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-600 dark:text-teal-400">
                      <CloudCheck className="w-4 h-4" />
                      Đã lưu lên bảng xếp hạng
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <CloudOff className="w-4 h-4" />
                      Chưa lưu được{saveError ? `: ${saveError}` : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-5">
              <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => document.getElementById('answer-review')?.scrollIntoView({ behavior: 'smooth' })} className="btn btn-crimson">Xem chi tiết bài làm</button><button type="button" onClick={onRetry} className="btn border border-gray-200 bg-white text-gray-700">Làm lại đề</button><button type="button" onClick={onOpenWrongBook} className="btn border border-gray-200 bg-white text-gray-700">Mở Sổ tay</button></div>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500"><span>Điểm thô <strong className="text-slate-800">{result.rawScore}/{result.maxScore}</strong></span><span>Đúng <strong className="text-slate-800">{result.correctCount}/{result.totalQuestions}</strong></span><span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-[var(--track-primary,#cd1627)]"/>{formatDuration(result.timeSpentSeconds)}</span></div>
              <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs font-medium text-slate-500">Điểm bài thi</div><div className="mt-1 text-5xl font-bold tabular-nums text-[var(--track-primary,#cd1627)]">{canSeeIrt ? result.score100.toFixed(2) : '—'} <span className="text-sm font-medium text-slate-400">/ 100</span></div><div className="mt-2 text-xs text-slate-500">{canSeeIrt ? 'Điểm quy đổi IRT' : 'Điểm IRT hiện chưa được công bố'}</div></div>
              <div><h2 className="mb-3 text-sm font-semibold text-slate-800">Kết quả theo phần</h2><div className="space-y-3">{sectionAnalytics.length ? sectionAnalytics.map((section) => <div key={section.title}><div className="mb-1 flex items-center justify-between gap-3 text-xs"><strong className="truncate text-slate-700">{section.title || 'Phần thi'}</strong><span className="shrink-0 text-slate-500">{section.correct}/{section.items.length} câu đúng</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[var(--track-primary,#cd1627)]" style={{ width: `${section.items.length ? section.correct / section.items.length * 100 : 0}%` }}/></div></div>) : <p className="text-sm text-slate-500">Chưa có dữ liệu theo phần thi.</p>}</div></div>
              </div>
            </div>
            {(() => {
              const minValidSec = getExamMinValidSeconds(exam);
              if (minValidSec > 0 && result.timeSpentSeconds < minValidSec) {
                return (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 px-3 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    Bài làm dưới 1/3 thời gian quy định — không tính vào BXH
                  </div>
                );
              }
              return null;
            })()}
          </section>

          {!isTestMode && isAuthenticated && (
            <section className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
                <h2 className="font-semibold text-slate-900">Các lần làm bài</h2>
                {previousAttempts.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[500px] text-left text-xs"><thead className="text-slate-500"><tr><th className="py-2 font-medium">Lần làm</th><th className="py-2 font-medium">Ngày nộp</th><th className="py-2 font-medium">Điểm</th><th className="py-2 font-medium">Thời gian</th></tr></thead><tbody className="divide-y divide-slate-100">{previousAttempts.map((attempt, index) => <tr key={attempt.id ?? `${attempt.created_at}-${index}`} className="text-slate-700"><td className="py-2.5">{index + 1}{attempt.id === reviewAttemptId ? ' · Đang xem' : ''}</td><td className="py-2.5">{attempt.created_at ? new Date(attempt.created_at).toLocaleString('vi-VN') : '—'}</td><td className="py-2.5 font-semibold">{Number(attempt.score).toFixed(1)}</td><td className="py-2.5">{formatDuration(Number(attempt.time_spent_seconds ?? 0))}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-500">Chưa có dữ liệu lần làm bài trước.</p>}
              </div>
              <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
                <h2 className="font-semibold text-slate-900">Phổ điểm cộng đồng</h2>
                {validPeerAttempts.length ? <div className="mt-4 grid grid-cols-10 items-end gap-1.5" role="img" aria-label="Phổ điểm thí sinh cùng đề, đánh dấu vị trí điểm của bạn">{histogramBins.map((bin, index) => { const max = Math.max(1, ...histogramBins.map((item) => item.count)); return <div key={bin.start} className="relative flex min-w-0 flex-col items-center justify-end gap-1"><span className="text-[10px] text-slate-500">{bin.count || ''}</span><div className={`w-full rounded-t ${index === ownBin ? 'bg-[var(--track-primary,#cd1627)]' : 'bg-slate-200'}`} style={{ height: `${Math.max(4, bin.count / max * 96)}px` }} />{index === ownBin && <span className="absolute -top-4 rounded bg-[var(--track-primary,#cd1627)] px-1 text-[9px] font-bold text-white">Bạn</span>}<span className="text-[9px] text-slate-500">{bin.start}</span></div>; })}</div> : <p className="mt-3 text-sm text-slate-500">Chưa có đủ dữ liệu thí sinh cùng đề.</p>}
              </div>
            </section>
          )}

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
              <h2 className="font-semibold text-slate-900">Mức độ tư duy</h2>
              <p className="mt-1 text-xs text-slate-500">Tỷ lệ câu trả lời đúng theo từng cấp độ</p>
              {cognitiveAnalytics.length ? <div className="mt-5 space-y-4">{cognitiveAnalytics.map(({ level, items, correct }) => { const pct = correct / items.length * 100; const label = level === 'M1' ? 'Nhận biết / Tư duy cơ bản' : level === 'M2' ? 'Thông hiểu / Vận dụng' : 'Vận dụng cao'; return <div key={level}><div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium text-slate-700"><strong className="mr-2 text-[var(--track-primary,#cd1627)]">{level}</strong>{label}</span><span className="tabular-nums text-slate-500">{correct}/{items.length} đúng · {Math.round(pct)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[var(--track-primary,#cd1627)]" style={{ width: `${pct}%` }}/></div></div>; })}</div> : <p className="mt-5 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">Đề thi chưa có dữ liệu phân loại mức độ tư duy.</p>}
            </div>
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
              <h2 className="font-semibold text-slate-900">Nhận xét bài làm</h2>
              {sectionAnalytics.length ? <ul className="mt-3 space-y-2 text-sm text-slate-600"><li><strong className="text-slate-800">Điểm mạnh:</strong> {[...sectionAnalytics].sort((a, b) => b.correct / b.items.length - a.correct / a.items.length)[0].title}.</li><li><strong className="text-slate-800">Cần cải thiện:</strong> {[...sectionAnalytics].sort((a, b) => a.correct / a.items.length - b.correct / b.items.length)[0].title}.</li><li><strong className="text-slate-800">Nên làm tiếp:</strong> ôn {analytics.filter((item) => item.status === 'skipped').length} câu bỏ trống và {weakTopics.length ? weakTopics.map(([topic]) => topic).join(', ') : 'duy trì nhịp luyện tập'}.</li></ul> : <p className="mt-3 text-sm text-slate-500">Chưa có dữ liệu để nhận xét bài làm.</p>}
            </div>
          </section>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
            <div className="flex items-end justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Phân tích chuyên đề</h2><p className="mt-1 text-xs text-slate-500">Mức độ chính xác theo từng chủ đề</p></div>{topicAnalytics.length > 0 && <span className="text-xs text-slate-500">{topicAnalytics.length} chuyên đề</span>}</div>
            {topicAnalytics.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{topicAnalytics.map(({ title, correct, total }) => { const pct = correct / total * 100; const good = pct >= 70; return <article key={title} className="rounded-xl border border-[#e2e8f0] p-4"><div className="flex items-start justify-between gap-3"><h3 className="min-w-0 text-sm font-medium text-slate-800">{title}</h3><span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{good ? 'Tốt' : 'Cần cải thiện'}</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[var(--track-primary,#cd1627)]" style={{ width: `${pct}%` }}/></div><div className="mt-2 flex justify-between text-xs text-slate-500"><span>{correct}/{total} câu đúng</span><span>{Math.round(pct)}%</span></div></article>; })}</div> : <p className="mt-4 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">Đề thi chưa có dữ liệu chuyên đề. Bạn vẫn có thể xem kết quả từng câu bên dưới.</p>}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">Đúng</span><span className="rounded-full bg-rose-50 px-2.5 py-1 text-[#cd1627]">Sai</span><span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">Bỏ trống</span></div></div>
            {sectionAnalytics.map((section) => <div key={section.title} className="mt-3"><h3 className="mb-2 text-sm font-semibold">{section.title}</h3><div className="grid grid-cols-10 gap-1.5 sm:grid-cols-20">{section.items.map(({ question, number, status }) => <button key={question.id} type="button" aria-label={`Câu ${number}: ${status === 'correct' ? 'Đúng' : status === 'incorrect' ? 'Sai' : 'Bỏ trống'}`} onClick={() => jumpToQuestion(question.id)} className={`h-8 w-8 rounded-md border text-xs font-bold transition-all duration-150 hover:shadow-sm ${status === 'correct' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : status === 'incorrect' ? 'border-rose-300 bg-rose-50 text-[#cd1627]' : 'border-gray-300 bg-gray-100 text-gray-600'} hover:ring-1 hover:ring-[#cd1627]/30`}>{number}</button>)}</div></div>)}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-[#2a161b]">Kết quả theo chương / kĩ năng</h2><div className="flex gap-2"><select value={analyticsSection} onChange={(event) => setAnalyticsSection(event.target.value)} className="rounded-lg border border-[#ead4d8] bg-white px-3 py-2 text-sm"><option value="all">Mọi phần thi</option>{sectionAnalytics.map((section) => <option key={section.title} value={section.title}>{section.title}</option>)}</select>{exam.exam_type === 'TSA' && <select value={scienceGrouping} onChange={(event) => setScienceGrouping(event.target.value as 'skill' | 'domain')} className="rounded-lg border border-[#ead4d8] bg-white px-3 py-2 text-sm"><option value="skill">Theo kĩ năng</option><option value="domain">Theo lĩnh vực: Lý / Hóa / Sinh</option></select>}</div></div>
            {(() => {
              const selected = analytics.filter(({ question }) => analyticsSection === 'all' || question.section === analyticsSection);
              const groups = new Map<string, typeof selected>();
              selected.forEach((item) => { const key = scienceGrouping === 'domain' ? item.question.domain : item.question.topic || item.question.skill || item.question.domain; if (key) groups.set(key, [...(groups.get(key) ?? []), item]); });
              const rows = [...groups.entries()].map(([label, items]) => ({ label, items, correct: items.filter((item) => item.status === 'correct').length })).sort((a, b) => a.correct / a.items.length - b.correct / b.items.length);
              return rows.length ? <div className="mt-4 space-y-3">{rows.map((row) => <div key={row.label} className="rounded-xl border border-[#f0d7dc] p-3"><div className="flex justify-between gap-2 text-sm"><strong>{row.label}</strong><span>{row.correct}/{row.items.length}</span></div><div className="mt-2 h-2 rounded bg-gray-100"><div className="animate-progress h-2 rounded bg-[var(--track-primary,#cd1627)]" style={{ width: `${row.correct / row.items.length * 100}%` }} /></div><p className="mt-1 text-xs text-[#876870]">Chưa đúng: {row.items.filter((item) => item.status !== 'correct').map((item) => <button key={item.question.id} className="mr-1 underline" onClick={() => jumpToQuestion(item.question.id)}>Câu {item.number}</button>)}</p></div>)}</div> : <p className="mt-4 text-sm text-[#876870]">Đề chưa có dữ liệu chương/kĩ năng; các câu vẫn xem được trong phần kết quả từng câu.</p>;
            })()}
          </section>

          {/* Detailed Section Report & Advisory */}
          {canSeeIrt && sectionDetailedReports.length > 0 && (
            <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                    Nhận xét &amp; Tư vấn chi tiết từng phần thi
                  </h2>
                  <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                    Đánh giá năng lực hiện tại, tốc độ làm bài và gợi ý ôn tập theo từng phần
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingAiAdvice}
                  onClick={() => {
                    void handleRunGeminiAdvice();
                  }}
                  className="btn btn-pill btn-sm border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  {loadingAiAdvice
                    ? 'AI đang phân tích...'
                    : '✨ Phân tích sâu bằng Gemini AI'}
                </button>
              </div>

              {aiAdviceError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                  {aiAdviceError}
                </div>
              )}

              <div className="space-y-4">
                {(() => {
                  const lowestPct = Math.min(
                    ...sectionDetailedReports.map((s) => s.accuracyPct)
                  );
                  const lowestId = sectionDetailedReports.find(
                    (s) => s.accuracyPct === lowestPct
                  )?.sectionId;

                  return sectionDetailedReports.map((sec) => {
                  const isExpanded = Boolean(expandedSections[sec.sectionId]);
                  const showWeakAction =
                    Boolean(onStartWeakPointPractice) &&
                    sec.accuracyPct < 100 &&
                    (sec.accuracyPct < 65 || sec.sectionId === lowestId);
                  const aiOverride = aiAdviceMap[sec.sectionId];
                  const abilityText = aiOverride?.currentAbility || sec.currentAbility;
                  const adviceList =
                    aiOverride?.quickAdvice && aiOverride.quickAdvice.length > 0
                      ? aiOverride.quickAdvice
                      : sec.quickAdvice;

                  const pastelBadgeClass =
                    sec.tone === 'high'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                      : sec.tone === 'mid'
                        ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                        : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300';

                  const barColor =
                    sec.tone === 'high'
                      ? '#10b981'
                      : sec.tone === 'mid'
                        ? '#f59e0b'
                        : '#e11d48';

                  return (
                    <article
                      key={sec.sectionId}
                      className="rounded-xl border border-[var(--line)] bg-white dark:bg-[#241219]/80 shadow-sm p-4 sm:p-5 space-y-3"
                    >
                      {/* Row 1: Title Badge + Ratio & Progress Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span
                          className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-bold ${pastelBadgeClass}`}
                        >
                          {sec.title}
                        </span>

                        <div className="flex items-center gap-3 min-w-[180px] sm:min-w-[230px]">
                          <span className="rounded-full bg-[#fff5f6] dark:bg-[#190c11] border border-[var(--line)] px-2.5 py-0.5 text-xs font-mono font-bold text-[#2a161b] dark:text-white shrink-0">
                            {sec.correctCount} / {sec.totalQuestions}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-[#f4eaec] dark:bg-[#190c11] overflow-hidden">
                            <div
                              style={{
                                width: `${sec.accuracyPct}%`,
                                backgroundColor: barColor,
                              }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-[#876870] w-9 text-right">
                            {sec.accuracyPct}%
                          </span>
                        </div>
                      </div>

                      {/* Row 2: Time Spent + Toggle Question Status Grid */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)] text-xs">
                        <div className="inline-flex items-center gap-1.5 text-[#5e4249] dark:text-[#ebc9cf] font-mono">
                          <Clock className="w-3.5 h-3.5 text-crimson" />
                          <span>
                            Thời gian làm bài:{' '}
                            <strong className="text-[#2a161b] dark:text-white">
                              {sec.timeFormatted}
                            </strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {showWeakAction && onStartWeakPointPractice && (
                            <button
                              type="button"
                              onClick={() => {
                                const wrongSeeds = sec.questionStatuses
                                  .filter((st) => st.status !== 'correct')
                                  .map((st) => {
                                    const q = exam.questions.find(
                                      (item) => item.id === st.questionId
                                    );
                                    if (!q) return null;
                                    const p = q.passageId
                                      ? exam.passages.find((ps) => ps.id === q.passageId)
                                      : undefined;
                                    return { question: q, passage: p };
                                  })
                                  .filter(
                                    (
                                      x
                                    ): x is {
                                      question: (typeof exam.questions)[number];
                                      passage: (typeof exam.passages)[number] | undefined;
                                    } => x !== null
                                  );
                                const poolExams = exams.length > 0 ? exams : [exam];
                                const virtualExam = buildWeakPointPracticeExam({
                                  targetSection: sec.title,
                                  targetExamType: result.examType,
                                  questionCount: 15,
                                  exams: poolExams,
                                  seedWrongQuestions: wrongSeeds,
                                });
                                onStartWeakPointPractice(virtualExam);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-crimson/35 bg-[#ffeff1] hover:bg-crimson hover:text-white px-3 py-1 text-[11px] font-semibold text-crimson transition-colors cursor-pointer"
                            >
                              🎯 Luyện bù phần yếu này (15 câu)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSections((prev) => ({
                                ...prev,
                                [sec.sectionId]: !prev[sec.sectionId],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[#fff9fa] hover:bg-[#ffeff1] px-3 py-1 text-[11px] font-semibold text-crimson transition-colors cursor-pointer"
                          >
                            Xem câu đúng sai
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Expandable Question Status Grid */}
                      {isExpanded && (
                        <div className="rounded-xl border border-[var(--line)] bg-[#fff9fa] dark:bg-[#190c11]/70 p-3 space-y-2">
                          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[#876870]">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                              Đúng
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                              Sai
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                              Bỏ trống
                            </span>
                            <span className="ml-auto italic">
                              Bấm vào ô số câu để nhảy tới lời giải
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {sec.questionStatuses.map((item) => {
                              const pillStyle =
                                item.status === 'correct'
                                  ? 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600'
                                  : item.status === 'wrong'
                                    ? 'bg-rose-500 text-white border-rose-600 hover:bg-rose-600'
                                    : 'bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300';
                              return (
                                <button
                                  key={item.questionId}
                                  type="button"
                                  onClick={() => {
                                    document
                                      .getElementById(`result-question-${item.questionId}`)
                                      ?.scrollIntoView({
                                        behavior: 'smooth',
                                        block: 'center',
                                      });
                                  }}
                                  className={`w-8 h-7 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${pillStyle}`}
                                  title={`Câu ${item.globalQuestionNumber}`}
                                >
                                  {item.sectionQuestionNumber}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Row 3 & 4: Current Ability & Quick Advice */}
                      <div className="space-y-2 text-xs leading-relaxed text-[#4a3037] dark:text-[#ebc9cf]">
                        <div>
                          <span className="font-bold text-[#2a161b] dark:text-white">
                            Năng lực hiện tại:{' '}
                          </span>
                          <span>{abilityText}</span>
                        </div>
                        <div>
                          <div className="font-bold text-[#2a161b] dark:text-white mb-1">
                            Tư vấn nhanh:
                          </div>
                          <ul className="list-disc pl-5 space-y-1">
                            {adviceList.map((tip, tIdx) => (
                              <li key={tIdx}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </article>
                  );
                });
                })()}
              </div>
            </section>
          )}

          {/* Time Black Hole Detector Alert Card */}
          {hasTrackedTimes && (
            <section
              className={`rounded-[24px] border p-5 transition-all ${
                blackHoleAnalysis.items.length > 0
                  ? 'border-rose-300 bg-rose-50/75 dark:border-rose-800 dark:bg-rose-950/35'
                  : 'border-emerald-200 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/35'
              }`}
            >
              {blackHoleAnalysis.items.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5">
                    <span className="text-lg leading-none mt-0.5">🕳️</span>
                    <div className="space-y-1">
                      <h2 className="text-sm font-bold text-rose-800 dark:text-rose-200">
                        Phát hiện {blackHoleAnalysis.items.length} &apos;Hố đen thời gian&apos; — Bạn đã tiêu tốn tổng cộng{' '}
                        {Math.floor(blackHoleAnalysis.totalWastedSeconds / 60)} phút{' '}
                        {blackHoleAnalysis.totalWastedSeconds % 60} giây cho{' '}
                        {blackHoleAnalysis.items.length} câu này nhưng vẫn sai
                      </h2>
                      <p className="text-xs text-rose-700/85 dark:text-rose-300/85">
                        Bấm vào từng câu bên dưới để cuộn thẳng tới lời giải chi tiết:
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {blackHoleAnalysis.items.map((bh) => (
                      <button
                        key={bh.questionId}
                        type="button"
                        onClick={() => {
                          document
                            .getElementById(`result-question-${bh.questionId}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                      >
                        <span>
                          Câu {bh.questionNumber} ({formatShortMinSec(bh.secondsSpent)})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  <span>⚡ Phân bổ thời gian chuẩn — Không dính Hố đen nào!</span>
                </div>
              )}
            </section>
          )}

          {/* Detailed Review */}
          <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6" id="answer-review">
            <h2 className="rounded-2xl border border-gray-200 bg-white p-5 text-lg font-bold text-gray-900">
              Kết quả từng câu · Đáp án &amp; lời giải
            </h2>

            {!isAuthenticated ? (
              <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center space-y-3">
                <p className="text-sm font-medium text-[#2a161b] dark:text-[#fff2f4]">
                  Vui lòng đăng nhập tài khoản để làm bài và xem lời giải
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onRequireAuth('Vui lòng đăng nhập tài khoản để làm bài và xem lời giải')
                  }
                  className="btn btn-crimson btn-sm"
                >
                  Xem lời giải chi tiết
                </button>
              </div>
            ) : (
              exam.questions
                .filter((q) => Boolean(result.questionResults[q.id]))
                .map((q, idx) => {
                const qRes = result.questionResults[q.id];
                const spentSeconds = Number(result.questionTimes?.[q.id] ?? 0);
                const isBlackHole = blackHoleAnalysis.blackHoleIds.has(q.id);
                const passage = q.passageId
                  ? exam.passages.find((p) => p.id === q.passageId)
                  : undefined;

                return (
                  <article
                    id={`result-question-${q.id}`}
                    key={q.id}
                    className={`rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4 scroll-mt-20 ${
                      isBlackHole
                        ? '!border-rose-300 dark:!border-rose-800 bg-rose-50/35 dark:bg-rose-950/20'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-crimson px-2.5 py-0.5 text-xs font-mono font-semibold text-white">
                          Câu {idx + 1}
                        </span>
                        <span className="text-xs text-[#876870] dark:text-[#c49ba3]">
                          {q.section}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isBlackHole ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[11px] font-bold">
                            🕳️ Hố đen · {formatShortMinSec(spentSeconds)}
                          </span>
                        ) : hasTrackedTimes ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-white/80 px-2.5 py-0.5 text-[11px] font-mono text-[#876870]">
                            ⏱ {formatShortMinSec(spentSeconds)}
                          </span>
                        ) : null}

                    {qRes.isFullCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đúng ({qRes.earnedPoints}/{qRes.maxPoints})
                        </span>
                      ) : qRes.isPartialCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                          <HelpCircle className="w-3.5 h-3.5" />
                          Một phần ({qRes.earnedPoints}/{qRes.maxPoints})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                          <XCircle className="w-3.5 h-3.5" />
                          {qRes.isAnswered ? `Sai (0/${qRes.maxPoints})` : `Bỏ trống (0/${qRes.maxPoints})`}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            examId: exam.id,
                            examTitle: exam.title,
                            questionId: q.id,
                            questionNumber: idx + 1,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          reportedIds[q.id]
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-[var(--line)] bg-white/80 text-[#876870] hover:border-crimson/40 hover:text-crimson'
                        }`}
                        title="Báo lỗi câu hỏi này"
                      >
                        <Flag className="w-3 h-3" />
                        {reportedIds[q.id] ? 'Đã báo lỗi' : 'Báo lỗi'}
                      </button>
                      </div>
                    </div>

                    {passage && (
                      <details className="rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 px-4 py-2.5 text-sm">
                        <summary className="cursor-pointer text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] select-none">
                          Ngữ liệu: {passage.title}
                        </summary>
                        <div className="mt-3 pt-3 border-t border-[var(--line)] text-[#5e4249] dark:text-[#ebc9cf] leading-relaxed">
                          <MathText text={passage.content} />
                        </div>
                      </details>
                    )}

                    <QuestionRenderer
                      question={q}
                      answer={result.answers[q.id]}
                      readOnly
                    />

                    {q.explanation && (
                      <div className="rounded-2xl border border-[#dc263e]/20 bg-[#fff5f6]/85 dark:bg-[#241219]/80 p-4 text-sm text-[#2a161b] dark:text-[#fff2f4] leading-relaxed">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-crimson dark:text-[#ef6c7e] mb-1">
                          Lời giải
                        </div>
                        <MathText text={q.explanation} />
                      </div>
                    )}

                    {topSolutions[q.id] && (
                      <div className="rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 text-sm text-[#2a161b] leading-relaxed space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                            <Trophy className="w-3.5 h-3.5 text-amber-600" />
                            🏆 Lời giải ngắn gọn nhất (Cộng đồng)
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#2a161b]">
                              {topSolutions[q.id].author_name}
                            </span>
                            <RankBadge xp={topSolutions[q.id].author_xp} />
                          </div>
                        </div>
                        <MathText text={topSolutions[q.id].content} />
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        </main>
      </div>

      <LeaderboardModal
        isOpen={showLeaderboard}
        exams={[exam]}
        initialExam={exam}
        initialTab="exam"
        refreshKey={leaderboardRefreshKey}
        onClose={() => setShowLeaderboard(false)}
      />

      <ReportQuestionModal
        target={reportTarget}
        userId={userId}
        reporterName={result.studentName}
        onClose={() => setReportTarget(null)}
        onSuccess={() => {
          if (reportTarget) {
            setReportedIds((prev) => ({ ...prev, [reportTarget.questionId]: true }));
          }
        }}
      />
    </div>
  );
};
