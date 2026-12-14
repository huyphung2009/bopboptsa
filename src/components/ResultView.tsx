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
import { analyzeTimeBlackHoles, formatShortMinSec } from '../utils/blackHole';
import { getRankByXp } from '../utils/ranks';
import { formatDuration, getExamMinValidSeconds } from '../utils/scoring';
import {
  buildSectionDetailedReports,
  generateGeminiSectionAdvice,
} from '../utils/sectionReportAdvisor';
import {
  analyzeTsaPerformance,
  formatHandbookExplanation,
  loadTsaRubricFromPublic,
} from '../utils/tsaRubricEngine';
import { buildWeakPointPracticeExam } from '../utils/weakPointGenerator';
import { CloudBackdrop } from './CloudBackdrop';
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
}

export const ResultView: React.FC<ResultViewProps> = ({
  exam,
  exams = [],
  result,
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
}) => {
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

  const [rubricTick, setRubricTick] = useState(0);

  useEffect(() => {
    void loadTsaRubricFromPublic().then((ok) => {
      if (ok) setRubricTick((t) => t + 1);
    });
  }, []);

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
  const isScoreUnreleased = useMemo(() => {
    if (isTestMode || !exam.access_code?.trim()) return false;
    if (!exam.access_expires_at) return true;
    const t = new Date(exam.access_expires_at).getTime();
    return !Number.isFinite(t) || t > Date.now();
  }, [exam.access_code, exam.access_expires_at, isTestMode]);

  const scoreReleaseNotice = useMemo(() => {
    const d = exam.access_expires_at ? new Date(exam.access_expires_at) : null;
    if (d && Number.isFinite(d.getTime()) && d.getTime() > Date.now()) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return 'K\u1ebft qu\u1ea3 thi th\u1eed s\u1ebd \u0111\u01b0\u1ee3c c\u1eadp nh\u1eadt v\u00e0o ng\u00e0y ' + dd + '/' + mm + '/' + d.getFullYear();
    }
    return 'K\u1ebft qu\u1ea3 thi th\u1eed s\u1ebd \u0111\u01b0\u1ee3c c\u1eadp nh\u1eadt khi qu\u1ea3n tr\u1ecb vi\u00ean c\u00f4ng b\u1ed1 \u0111i\u1ec3m';
  }, [exam.access_expires_at]);

  const rankingBreakdownRows = useMemo(() => {
    const pal = ['#2563eb', '#16a34a', '#f59e0b', '#8b5cf6'];
    if (!sectionDetailedReports.length) {
      return [{ key: 'all', label: exam.section || 'T\u1ed5ng h\u1ee3p', count: result.correctCount, dot: '#2563eb' }];
    }
    return sectionDetailedReports.map((sec, i) => {
      const lo = (sec.title || '').toLowerCase();
      const [label, dot] = lo.includes('to\u00e1n')
        ? ['T\u01b0 duy to\u00e1n h\u1ecdc', '#2563eb']
        : lo.includes('\u0111\u1ecdc')
          ? ['T\u01b0 duy \u0111\u1ecdc hi\u1ec3u', '#16a34a']
          : (lo.includes('khoa h\u1ecdc') || lo.includes('gi\u1ea3i quy\u1ebft'))
            ? ['T\u01b0 duy khoa h\u1ecdc', '#f59e0b']
            : [sec.title, pal[i % pal.length]];
      return { key: sec.sectionId || String(i), label, count: sec.correctCount, dot };
    });
  }, [sectionDetailedReports, exam.section, result.correctCount]);

  const tsaAnalysis = useMemo(
    () => analyzeTsaPerformance(exam, result),
    [exam, result, rubricTick]
  );
  const hasTrackedTimes = Boolean(
    result.questionTimes && Object.keys(result.questionTimes).length > 0
  );

  const handleRunGeminiAdvice = async () => {
    setAiAdviceError(null);
    let apiKey = '';
    try {
      apiKey =
        localStorage.getItem('parabol-gemini-api-key') ||
        (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ||
        '';
    } catch {
      apiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '';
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
        localStorage.getItem('parabol-gemini-model') || 'gemini-flash-latest';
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
    <div className="relative min-h-screen bg-white dark:bg-[#13090d] text-[#2a161b] dark:text-[#fff2f4] pb-16 overflow-x-hidden">
      <div className="relative">
        <CloudBackdrop subtle className="!h-[420px]" />

        {/* Frosted Topbar */}
        <header className="sticky top-0 z-20 backdrop-blur-xl bg-white/85 dark:bg-[#190c11]/85 border-b border-[var(--line)]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
            <button
              onClick={onBackHome}
              className="btn btn-ghost btn-sm !px-2.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Kho đề thi
            </button>

            <div className="flex items-center gap-2">
              {!isScoreUnreleased && (<button
                onClick={() => setShowLeaderboard(true)}
                className="btn btn-pill btn-sm"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                Bảng xếp hạng
              </button>)}
              <button
                onClick={onRetry}
                className="btn btn-crimson btn-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Thi lại
              </button>
            </div>
          </div>
        </header>

        <main className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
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

          {isScoreUnreleased ? (<div className="space-y-5">
<section className="glass-card rounded-[22px] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
  <div className="min-w-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">\u0110\u00e3 ghi nh\u1eadn b\u00e0i l\u00e0m</p>
    <h1 className="text-base sm:text-lg font-semibold text-[#2a161b] dark:text-white truncate">{result.examTitle}</h1>
    <p className="text-xs text-[#876870]">Th\u00ed sinh: <strong className="text-[#2a161b] dark:text-white">{result.studentName}</strong></p>
  </div>
  <div className="text-xs">
    {saveStatus === 'saving' ? <span className="inline-flex items-center gap-1.5 text-[#876870]"><Clock className="w-3.5 h-3.5 animate-spin" /> \u0110ang l\u01b0u...</span>
    : saveStatus === 'saved' ? <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-medium text-emerald-700"><CloudCheck className="w-3.5 h-3.5" /> \u0110\u00e3 l\u01b0u k\u1ebft qu\u1ea3</span>
    : <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 font-medium text-rose-700"><CloudOff className="w-3.5 h-3.5" /> {saveError || 'Ch\u01b0a \u0111\u1ed3ng b\u1ed9'}</span>}
  </div>
</section>
<section className="rounded-[22px] border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#1a0f14] p-5 sm:p-7 shadow-sm space-y-5">
  <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-[#1f2937] dark:text-white">D\u1eee LI\u1ec6U X\u1ebeP H\u1ea0NG \u0110I\u1ec2M THI</h2>
    <p className="text-xs sm:text-sm font-medium text-[#6b7280] dark:text-[#c49ba5]">{scoreReleaseNotice}</p>
  </div>
  <div className="rounded-2xl bg-[#f8f9fb] dark:bg-white/[0.03] border border-black/[0.04] p-4 sm:p-6">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-sm font-bold text-[#1f2937] dark:text-white">S\u1ed1 c\u00e2u \u0111\u00fang:</span>
          <span className="text-sm font-bold text-[#e11d48]">{result.correctCount} / {result.totalQuestions} c\u00e2u</span>
        </div>
        <div className="space-y-2">{rankingBreakdownRows.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-white/[0.05] border border-black/[0.04] px-3.5 py-2.5 shadow-sm">
            <span className="inline-flex items-center gap-2.5 text-sm text-[#374151] dark:text-[#f3e5e8] min-w-0">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.dot }} /><span className="truncate">{r.label}</span>
            </span>
            <span className="text-sm font-bold text-[#1f2937] dark:text-white tabular-nums shrink-0">{r.count}</span>
          </div>
        ))}</div>
      </div>
      <div className="flex flex-col items-center justify-center py-2 text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-[#6b7280]">T\u1ed4NG \u0110I\u1ec2M</span>
        <div className="mt-1 text-5xl sm:text-6xl font-extrabold text-[#e11d48] leading-none">??</div>
        <span className="mt-3 inline-flex items-center rounded-full bg-[#e5e7eb] dark:bg-white/10 px-4 py-1 text-xs font-bold text-[#4b5563] dark:text-[#f3e5e8]">TOP ?%</span>
      </div>
      <div className="space-y-2">{['Kho\u1ea3ng \u0111i\u1ec3m c\u1ee7a b\u1ea1n','C\u00f9ng kho\u1ea3ng \u0111i\u1ec3m','Th\u1ea5p h\u01a1n b\u1ea1n','Cao h\u01a1n b\u1ea1n'].map((lb) => (
        <div key={lb} className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-white/[0.05] border border-black/[0.04] px-4 py-2.5 shadow-sm">
          <span className="text-sm text-[#374151] dark:text-[#f3e5e8]">{lb}</span>
          <span className="text-sm font-bold text-[#1f2937] dark:text-white">?</span>
        </div>
      ))}</div>
    </div>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#6b7280] dark:text-[#c49ba5]">
    <span>B\u00e0i l\u00e0m \u0111\u00e3 \u0111\u01b0\u1ee3c kh\u00f3a theo m\u00e3 thi. \u0110i\u1ec3m quy \u0111\u1ed5i, ph\u1ed5 \u0111i\u1ec3m v\u00e0 \u0111\u00e1p \u00e1n s\u1ebd m\u1edf khi c\u00f4ng b\u1ed1.</span>
    <button type="button" onClick={onBackHome} className="btn btn-crimson btn-sm shrink-0"><ArrowLeft className="w-3.5 h-3.5" /> Quay v\u1ec1 Kho \u0111\u1ec1 thi</button>
  </div>
</section></div>) : (<>{/* Level Up / +XP Banner */}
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
          <section className="glass-card rounded-[26px] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-crimson">
                  Kết quả bài thi
                </p>
                <h1 className="text-lg sm:text-2xl font-medium text-[#2a161b] dark:text-white">
                  {result.examTitle}
                </h1>
                <p className="text-sm text-[#876870] dark:text-[#c49ba3]">
                  Thí sinh:{' '}
                  <span className="font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                    {result.studentName}
                  </span>
                </p>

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

              <div className="flex items-center gap-6 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/90 dark:bg-[#241219]/85 px-6 py-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3]">
                    Điểm {result.examType} (/{result.displayMaxScore})
                  </div>
                  <div className="text-3xl sm:text-4xl font-bold font-mono text-crimson dark:text-[#fbbac3] mt-0.5">
                    {result.displayScore.toFixed(2)}
                  </div>
                </div>
                <div className="h-12 w-px bg-[var(--line)]" />
                <div className="space-y-1 text-xs text-[#5e4249] dark:text-[#ebc9cf] font-mono">
                  <div>
                    Đúng trọn:{' '}
                    <span className="font-semibold text-[#2a161b] dark:text-white">
                      {result.correctCount}/{result.totalQuestions}
                    </span>
                  </div>
                  <div>
                    Điểm thô:{' '}
                    <span className="font-semibold text-[#2a161b] dark:text-white">
                      {result.rawScore}/{result.maxScore}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-crimson" />
                    {formatDuration(result.timeSpentSeconds)}
                  </div>
                </div>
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

          {/* TSA Handbook Rubric & IRT Ranking Engine */}
          <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                  Xếp hạng Năng lực &amp; Phân tích Chuẩn Cẩm nang TSA
                </h2>
                <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                  Ước lượng năng lực theo trọng số IRT (M1:M2:M3 = 4:3:3) &amp; chuẩn xét tuyển ĐHBK Hà Nội
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${tsaAnalysis.tierBadgeClass}`}
              >
                {tsaAnalysis.tierLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/75 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3]">
                  Điểm IRT ước lượng
                </div>
                <div className="text-2xl font-bold font-mono text-crimson dark:text-[#fbbac3] mt-1">
                  {tsaAnalysis.irtEstimatedScore.toFixed(2)}
                  <span className="text-xs font-normal text-[#876870]">
                    /{tsaAnalysis.maxScale}
                  </span>
                </div>
                <div className="text-[11px] text-[#5e4249] dark:text-[#ebc9cf] mt-0.5">
                  Top {tsaAnalysis.percentileTop}% thí sinh
                </div>
              </div>

              {tsaAnalysis.levelStats.map((lv) => (
                <div
                  key={lv.level}
                  className="rounded-2xl border border-[var(--line)] bg-white/80 dark:bg-[#1d0f15]/75 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                    <span>{lv.shortLabel}</span>
                    <span className="font-mono text-crimson dark:text-[#fbbac3]">
                      {lv.correct}/{lv.total}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#f5e3e6] dark:bg-[#311922] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-crimson transition-all"
                      style={{ width: `${lv.accuracyPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#876870] dark:text-[#c49ba3]">
                    <span>Đạt {lv.accuracyPct}%</span>
                    <span>Chuẩn đề {lv.targetRatioPct}%</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--line)] bg-white/75 dark:bg-[#1d0f15]/70 p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5e4249] dark:text-[#ebc9cf]">
                  Điểm mạnh &amp; Điểm cần cải thiện theo Dạng bài
                </div>
                <div className="space-y-1.5">
                  {tsaAnalysis.topicStats.slice(0, 6).map((t) => (
                    <div
                      key={`${t.domain}:${t.topicCode}`}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-[#2a161b] dark:text-[#fff2f4] truncate">
                        {t.topicLabel}
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-mono">
                        <span className="text-[#876870]">
                          {t.correct}/{t.total}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                            t.accuracyPct >= 75
                              ? 'bg-emerald-50 text-emerald-700'
                              : t.accuracyPct >= 50
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {t.accuracyPct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--line)] bg-[#fff9fa]/90 dark:bg-[#241219]/70 p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-crimson dark:text-[#fbbac3]">
                  Lộ trình bứt phá theo Cẩm nang TSA
                </div>
                <p className="text-xs font-medium text-[#2a161b] dark:text-[#fff2f4]">
                  {tsaAnalysis.hustReadiness}
                </p>
                <ul className="space-y-1.5 text-xs text-[#5e4249] dark:text-[#ebc9cf] list-disc pl-4">
                  {tsaAnalysis.roadmap.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Detailed Section Report & Advisory */}
          {sectionDetailedReports.length > 0 && (
            <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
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
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#876870] dark:text-[#b88c95]">
              Chi tiết bài làm &amp; Lời giải
            </h2>

            {!isAuthenticated ? (
              <div className="glass-card rounded-[24px] p-6 text-center space-y-3">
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
                    className={`glass-card rounded-[24px] p-5 sm:p-6 space-y-4 scroll-mt-20 ${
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
                        {tsaAnalysis.questionRubrics[q.id] && (
                          <>
                            <span className="rounded-full border border-[var(--line)] bg-[#fff5f6] dark:bg-[#2a141c] px-2 py-0.5 text-[11px] font-medium text-[#5e4249] dark:text-[#ebc9cf]">
                              {tsaAnalysis.questionRubrics[q.id].topicLabel}
                            </span>
                            <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-mono font-semibold text-amber-800">
                              {tsaAnalysis.questionRubrics[q.id].level}
                            </span>
                          </>
                        )}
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
                          Sai (0/{qRes.maxPoints})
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
                      question={(() => {
                        if (!passage || (!q.passageId && !q.passage_id)) return q;
                        const pSet = new Set([
                          ...(passage.images ?? []),
                          ...(passage.media_url ? [passage.media_url] : []),
                        ]);
                        if (pSet.size === 0) return q;
                        return {
                          ...q,
                          images: (q.images ?? []).filter((img) => !pSet.has(img)),
                          media_url:
                            q.media_url && pSet.has(q.media_url) ? null : q.media_url,
                        };
                      })()}
                      answer={result.answers[q.id]}
                      readOnly
                    />

                    {(q.explanation || tsaAnalysis.questionRubrics[q.id]) && (
                      <div className="rounded-2xl border border-[#dc263e]/20 bg-[#fff5f6]/85 dark:bg-[#241219]/80 p-4 text-sm text-[#2a161b] dark:text-[#fff2f4] leading-relaxed">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-crimson dark:text-[#ef6c7e] mb-1">
                          Lời giải chuẩn Cẩm nang TSA
                        </div>
                        <MathText
                          text={formatHandbookExplanation(
                            q,
                            q.explanation,
                            passage
                          )}
                        />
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
        </>)}</main>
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
