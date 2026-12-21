import Chart from 'chart.js/auto';
import {
  ArrowUpDown,
  BarChart3,
  Download,
  RefreshCw,
  Search,
  Trophy,
  Users,
  ChevronDown,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchAttemptForReview, fetchExamAttemptsForAnalytics } from '../lib/examService';
import type { AttemptRecord, Exam } from '../types/exam';
import { getExamTypeMeta, normalizeExamType } from '../utils/examTypes';
import { formatDuration, getExamMaxScale, gradeQuestion, scaleScoreFrom100 } from '../utils/scoring';
import { getAttemptReviewStatus, type AttemptReviewFilter } from '../utils/attemptReview';
import { MathText } from './MathText';
import { QuestionRenderer } from './QuestionRenderer';

interface ExamAnalyticsTabProps {
  exams: Exam[];
  initialExamId?: string;
  isSuperAdmin?: boolean;
  irtHidden?: boolean;
  irtSaving?: boolean;
  irtError?: string | null;
  onToggleIrt?: () => void;
}

type BinStep = 10 | 5;
type SortField = 'score' | 'time' | 'date';
type SortDir = 'asc' | 'desc';
type AnalyticsAttempt = AttemptRecord & { exam_title?: string };

function computePercentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sortedAsc.length) - 1;
  const clamped = Math.max(0, Math.min(sortedAsc.length - 1, idx));
  return sortedAsc[clamped];
}

export const ExamAnalyticsTab: React.FC<ExamAnalyticsTabProps> = ({
  exams,
  initialExamId,
  isSuperAdmin,
  irtHidden,
  irtSaving,
  irtError,
  onToggleIrt,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => initialExamId || 'all'
  );
  const [attempts, setAttempts] = useState<AnalyticsAttempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Smart filters (default ON)
  const [onlyValidDuration, setOnlyValidDuration] = useState(true);
  const [hideUnderTwoMinutes, setHideUnderTwoMinutes] = useState(true);
  const [onlyBestPerUser, setOnlyBestPerUser] = useState(true);
  const [binStep, setBinStep] = useState<BinStep>(10);

  // Table search & sort
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [examFilter, setExamFilter] = useState('all');
  const [reviewAttempt, setReviewAttempt] = useState<AnalyticsAttempt | null>(null);
  const [reviewData, setReviewData] = useState<AttemptRecord | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<AttemptReviewFilter>('all');
  const [reviewMode, setReviewMode] = useState<'single' | 'all'>('single');
  const [reviewIndex, setReviewIndex] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const closeReview = useCallback(() => {
    setReviewAttempt(null);
    setReviewData(null);
    setReviewError(null);
    setReviewFilter('all');
    setReviewMode('single');
    setReviewIndex(0);
  }, []);

  const openReview = useCallback(async (attempt: AnalyticsAttempt) => {
    if (!attempt.id) { setReviewAttempt(attempt); setReviewData(attempt); setReviewError('Bài thi này không có mã lượt thi để tải câu trả lời.'); return; }
    setReviewAttempt(attempt);
    setReviewData(null);
    setReviewError(null);
    setReviewFilter('all');
    setReviewMode('single');
    setReviewIndex(0);
    setReviewLoading(true);
    const result = await fetchAttemptForReview(attempt.id);
    setReviewData(result.attempt ?? null);
    setReviewError(result.errorMessage ?? null);
    setReviewLoading(false);
  }, []);

  useEffect(() => {
    if (!reviewAttempt) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeReview(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviewAttempt, closeReview]);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
    } else if (!selectedExamId) {
      setSelectedExamId('all');
    }
  }, [initialExamId, exams, selectedExamId]);

  const selectedExam = useMemo(
    () => selectedExamId === 'all' ? null : exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId]
  );

  const examMaxScale = useMemo(
    () => selectedExam ? getExamMaxScale(selectedExam) : 100,
    [selectedExam]
  );
  const examTypeLabel = useMemo(
    () => selectedExam ? getExamTypeMeta(normalizeExamType(selectedExam.exam_type)).shortLabel : 'Tất cả đề thi',
    [selectedExam]
  );
  const coarseStep =
    examMaxScale === 1200 ? 100 : examMaxScale === 150 ? 15 : examMaxScale === 10 ? 1 : 10;
  const fineStep =
    examMaxScale === 1200 ? 50 : examMaxScale === 150 ? 10 : examMaxScale === 10 ? 0.5 : 5;
  const effectiveBinStep = binStep === 10 ? coarseStep : fineStep;

  const loadAttempts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (selectedExamId === 'all') {
        const results = await Promise.all(exams.map(async (exam) => {
          const res = await fetchExamAttemptsForAnalytics(exam.id);
          return { exam, res };
        }));
        setAttempts(results.flatMap(({ exam, res }) => res.attempts.map((attempt) => ({ ...attempt, exam_title: exam.title }))));
        const failed = results.find(({ res }) => res.errorMessage);
        if (failed) setErrorMsg(`Một số đề không tải được: ${failed.res.errorMessage}`);
      } else {
        const exam = exams.find((item) => item.id === selectedExamId);
        if (!exam) { setAttempts([]); return; }
        const res = await fetchExamAttemptsForAnalytics(exam.id);
        setAttempts(res.attempts.map((attempt) => ({ ...attempt, exam_title: exam.title })));
        if (res.errorMessage) setErrorMsg(res.errorMessage);
      }
    } finally { setLoading(false); }
  }, [selectedExamId, exams]);

  useEffect(() => {
    void loadAttempts();
  }, [loadAttempts]);

  const allowedDurationSeconds = useMemo(() => {
    if (!selectedExam) return 3600;
    const mins =
      selectedExam.sections && selectedExam.sections.length > 0
        ? selectedExam.sections.reduce((s, sec) => s + (sec.duration_minutes || 0), 0) ||
          selectedExam.duration_minutes
        : selectedExam.duration_minutes;
    return Math.max(60, Number(mins || 60) * 60);
  }, [selectedExam]);

  const filteredAttempts = useMemo(() => {
    let list = examFilter === 'all' ? [...attempts] : attempts.filter((attempt) => attempt.exam_id === examFilter);

    if (onlyValidDuration) {
      list = list.filter(
        (a) =>
          !a.is_flagged &&
          !a.is_cheating &&
          a.status !== 'violated' &&
          (a.violation_count ?? 0) <= 3 &&
          Number(a.time_spent_seconds ?? 0) >= ((selectedExam ? allowedDurationSeconds : (() => {
            const exam = exams.find((item) => item.id === a.exam_id);
            const duration = exam?.sections?.reduce((sum, section) => sum + (section.duration_minutes || 0), 0) || exam?.duration_minutes || 60;
            return Math.max(60, Number(duration) * 60);
          })()) / 3)
      );
    }

    if (hideUnderTwoMinutes) {
      list = list.filter((a) => Number(a.time_spent_seconds ?? 0) >= 120);
    }

    if (onlyBestPerUser) {
      const bestMap = new Map<string, AttemptRecord>();
      for (const a of list) {
        const key = a.user_id
          ? `u:${a.user_id}`
          : `n:${(a.student_name || 'ẩn danh').trim().toLowerCase()}`;
        const prev = bestMap.get(key);
        if (!prev) {
          bestMap.set(key, a);
        } else {
          const curScore = Number(a.score ?? 0);
          const prevScore = Number(prev.score ?? 0);
          if (
            curScore > prevScore ||
            (curScore === prevScore &&
              Number(a.time_spent_seconds ?? 0) <
                Number(prev.time_spent_seconds ?? 0))
          ) {
            bestMap.set(key, a);
          }
        }
      }
      list = Array.from(bestMap.values());
    }

    return list;
  }, [attempts, onlyValidDuration, hideUnderTwoMinutes, onlyBestPerUser, allowedDurationSeconds, selectedExam, exams]);

  // KPI metrics
  const kpis = useMemo(() => {
    if (filteredAttempts.length === 0) {
      return {
        count: 0,
        mean: 0,
        median: 0,
        max: 0,
        min: 0,
        p90: 0,
      };
    }

    const scores = filteredAttempts
      .map((a) => scaleScoreFrom100(Number(a.score ?? 0), getExamMaxScale(exams.find((exam) => exam.id === a.exam_id) ?? selectedExam)))
      .sort((a, b) => a - b);
    const sum = scores.reduce((acc, s) => acc + s, 0);
    const mean = sum / scores.length;
    const mid = Math.floor(scores.length / 2);
    const median =
      scores.length % 2 === 0
        ? (scores[mid - 1] + scores[mid]) / 2
        : scores[mid];

    return {
      count: scores.length,
      mean: Number(mean.toFixed(2)),
      median: Number(median.toFixed(2)),
      max: Number(scores[scores.length - 1].toFixed(2)),
      min: Number(scores[0].toFixed(2)),
      p90: Number(computePercentile(scores, 90).toFixed(2)),
    };
  }, [filteredAttempts, examMaxScale, exams, selectedExam]);

  // Histogram bins
  const histogram = useMemo(() => {
    const binCount = Math.max(1, Math.round(examMaxScale / effectiveBinStep));
    const bins = Array.from({ length: binCount }, (_, i) => {
      const start = Math.round(i * effectiveBinStep * 10) / 10;
      const end = Math.round((i + 1) * effectiveBinStep * 10) / 10;
      return {
        label: `${start}–${end}`,
        count: 0,
      };
    });

    for (const a of filteredAttempts) {
      const score = Math.min(100, Math.max(0, scaleScoreFrom100(Number(a.score ?? 0), getExamMaxScale(exams.find((exam) => exam.id === a.exam_id) ?? selectedExam))));
      const idx =
        score >= examMaxScale
          ? binCount - 1
          : Math.floor(score / effectiveBinStep);
      if (bins[idx]) bins[idx].count += 1;
    }

    return bins;
  }, [filteredAttempts, examMaxScale, effectiveBinStep, exams, selectedExam]);

  // Render Bar Chart with Chart.js
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    if (filteredAttempts.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const total = filteredAttempts.length;

    chartRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: histogram.map((b) => b.label),
        datasets: [
          {
            label: 'Số thí sinh',
            data: histogram.map((b) => b.count),
            backgroundColor: 'rgba(220, 38, 62, 0.82)',
            hoverBackgroundColor: '#b91c30',
            borderRadius: 6,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(38, 17, 24, 0.94)',
            titleColor: '#fff2f4',
            bodyColor: '#fde8eb',
            padding: 10,
            cornerRadius: 10,
            displayColors: false,
            callbacks: {
              title: (items) => `Khoảng điểm: ${items[0]?.label ?? ''}`,
              label: (item) => {
                const count = Number(item.raw ?? 0);
                const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
                return [`Số lượng thí sinh: ${count}`, `Tỷ lệ: ${pct}%`];
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#876870', font: { size: 10.5 } },
          },
          y: {
            beginAtZero: true,
            ticks: {
              precision: 0,
              color: '#876870',
              font: { size: 11 },
            },
            grid: { color: 'rgba(135, 104, 112, 0.14)' },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [histogram, filteredAttempts.length]);

  // Sorted & searched table rows
  const tableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? filteredAttempts.filter((a) =>
          `${a.student_name ?? ''} ${a.user_id ?? ''} ${a.exam_title ?? ''}`.toLowerCase().includes(q)
        )
      : filteredAttempts;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'score') {
        cmp = Number(a.score ?? 0) - Number(b.score ?? 0);
        if (cmp === 0) {
          cmp =
            Number(b.time_spent_seconds ?? 0) -
            Number(a.time_spent_seconds ?? 0);
        }
      } else if (sortField === 'time') {
        cmp =
          Number(a.time_spent_seconds ?? 0) - Number(b.time_spent_seconds ?? 0);
      } else {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        cmp = ta - tb;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredAttempts, searchQuery, sortField, sortDir]);

  const handleSortToggle = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'time' ? 'asc' : 'desc');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Hạng',
      ...(selectedExamId === 'all' ? ['Đề thi'] : []),
      'Thí sinh',
      'User ID',
      'Điểm (/100)',
      'Số câu đúng',
      'Tổng số câu',
      'Thời gian làm (giây)',
      'Thời điểm nộp',
    ];
    const rows = tableRows.map((a, idx) => [
      idx + 1,
      ...(selectedExamId === 'all' ? [`"${(a.exam_title || '').replace(/"/g, '""')}"`] : []),
      `"${(a.student_name || 'Thí sinh ẩn danh').replace(/"/g, '""')}"`,
      `"${a.user_id || ''}"`,
      scaleScoreFrom100(Number(a.score ?? 0), getExamMaxScale(exams.find((exam) => exam.id === a.exam_id) ?? selectedExam)).toFixed(2),
      Number(a.correct_count ?? 0),
      Number(a.total_questions ?? exams.find((exam) => exam.id === a.exam_id)?.questions.length ?? 0),
      Number(a.time_spent_seconds ?? 0),
      a.created_at ? `"${new Date(a.created_at).toLocaleString('vi-VN')}"` : '""',
    ]);

    const csv = `\uFEFF${[header.join(','), ...rows.map((r) => r.join(','))].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pho-diem-${selectedExam?.id ?? 'tat-ca-de'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getAttemptScale = (attempt: AnalyticsAttempt) => getExamMaxScale(exams.find((exam) => exam.id === attempt.exam_id) ?? selectedExam);
  const hasUnfilteredStatuses = !onlyValidDuration || !hideUnderTwoMinutes || !onlyBestPerUser;

  return (
    <div className="space-y-6">
      {/* Top Bar: Exam Selector & Smart Toggles */}
      <div className="glass-card rounded-2xl border border-[var(--line)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-crimson shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#2a161b]">
                Xem điểm &amp; Phổ điểm bài thi
              </h2>
              <p className="text-xs text-[#876870]">
                Phân tích phân bố điểm số và xuất bảng điểm chi tiết cho từng đề thi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isSuperAdmin && <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs">
              <span className="font-semibold text-[#5e4249]" title="Ẩn điểm IRT toàn hệ thống">Trạng thái IRT</span>
              <button type="button" role="switch" aria-label="Ẩn điểm IRT toàn hệ thống" aria-checked={irtHidden} disabled={irtSaving} onClick={onToggleIrt} className={`rounded-full px-2.5 py-1 font-semibold ${irtHidden ? 'bg-crimson text-white' : 'bg-gray-100 text-gray-700'}`}>{irtSaving ? 'Đang lưu...' : irtHidden ? 'Đang ẩn' : 'Đang hiện'}</button>
              {irtError && <span role="alert" className="text-rose-600">{irtError}</span>}
            </div>}
            <button
              type="button"
              onClick={loadAttempts}
              disabled={loading}
              className="btn btn-pill btn-sm"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-crimson ${loading ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={tableRows.length === 0}
              className="btn btn-crimson btn-sm disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất CSV
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-1">
          <div className="relative self-start min-w-[260px]">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="h-10 w-full appearance-none rounded-xl border border-[var(--line)] bg-white pl-4 pr-10 text-sm font-medium text-[#2a161b] focus:border-crimson focus:outline-none"
          >
            <option value="all">Tất cả đề thi (Toàn bộ lượt thi)</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                [{normalizeExamType(ex.exam_type)}] {ex.title}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#876870]" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input type="checkbox" checked={hideUnderTwoMinutes} onChange={(e) => setHideUnderTwoMinutes(e.target.checked)} className="h-3.5 w-3.5 accent-crimson cursor-pointer" />
              Ẩn bài nộp bất thường (&lt; 2 phút)
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input type="checkbox" checked={onlyValidDuration} onChange={(e) => setOnlyValidDuration(e.target.checked)} className="h-3.5 w-3.5 accent-crimson cursor-pointer" />
              Chỉ tính bài hợp lệ (&ge; 1/3 thời gian)
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input type="checkbox" checked={onlyBestPerUser} onChange={(e) => setOnlyBestPerUser(e.target.checked)} className="h-3.5 w-3.5 accent-crimson cursor-pointer" />
              Chỉ tính điểm cao nhất mỗi thí sinh
            </label>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          Lỗi tải dữ liệu: {errorMsg}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-card rounded-2xl border border-[var(--line)] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-crimson" />
            Số thí sinh / Lượt thi
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#2a161b]">
            {kpis.count}
          </div>
        </div>

        <div className="glass-card rounded-2xl border border-[var(--line)] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870]">
            Trung bình (Mean) / Trung vị
          </div>
          <div className="text-2xl font-bold tabular-nums text-crimson">
            {kpis.mean}{' '}
            <span className="text-sm font-normal text-[#876870]">
              / {kpis.median}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-2xl border border-[var(--line)] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870]">
            Cao nhất (Max) / Thấp nhất
          </div>
          <div className="text-2xl font-bold tabular-nums text-emerald-700">
            {kpis.max}{' '}
            <span className="text-sm font-normal text-[#876870]">
              / {kpis.min}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-2xl border border-[var(--line)] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            Mốc Top 10% (P90)
          </div>
          <div className="text-2xl font-bold tabular-nums text-amber-600">
            {kpis.p90}
          </div>
        </div>
      </div>

      {/* Score Distribution Bar Chart */}
      <section className="glass-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#2a161b]">
              Biểu đồ Phổ điểm {examTypeLabel} (Thang {examMaxScale})
            </h3>
              <p className="text-xs text-[#876870]">
                {selectedExamId === 'all' ? 'Điểm quy đổi theo thang 100; mỗi lượt thi theo đề gốc.' : 'Rê chuột vào từng cột để xem khoảng điểm, số lượng thí sinh và tỷ lệ %'}
              </p>
          </div>

          <div className="inline-flex rounded-full bg-[#fff5f6] border border-[var(--line)] p-1">
            <button
              type="button"
              onClick={() => setBinStep(10)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                binStep === 10
                  ? 'bg-crimson text-white shadow-xs'
                  : 'text-[#876870] hover:text-crimson'
              }`}
            >
              Bước {coarseStep} điểm
            </button>
            <button
              type="button"
              onClick={() => setBinStep(5)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                binStep === 5
                  ? 'bg-crimson text-white shadow-xs'
                  : 'text-[#876870] hover:text-crimson'
              }`}
            >
              Bước {fineStep} điểm
            </button>
          </div>
        </div>

        {loading ? (
          <div className="h-[240px] flex items-center justify-center text-xs text-[#876870]">
            Đang vẽ phổ điểm...
          </div>
        ) : filteredAttempts.length === 0 ? (
          <div className="h-[200px] rounded-2xl border border-dashed border-[var(--line)] bg-[#fff9fa] flex items-center justify-center text-xs text-[#876870]">
            Chưa có lượt thi nào thỏa mãn bộ lọc hiện tại.
          </div>
        ) : (
          <div className="relative h-[260px] w-full">
            <canvas ref={canvasRef} />
          </div>
        )}
      </section>

      {/* Detailed Score Table */}
      <section className="glass-card rounded-[24px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] bg-[#fff6f7]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#876870] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên, User ID hoặc đề thi..."
              className="w-full rounded-full border border-[var(--line)] bg-white pl-9 pr-4 py-1.5 text-xs text-[#2a161b] focus:border-crimson focus:outline-none"
            />
          </div>
          {selectedExamId === 'all' && <select aria-label="Lọc nhanh theo đề thi" value={examFilter} onChange={(event) => setExamFilter(event.target.value)} className="h-9 rounded-xl border border-[var(--line)] bg-white px-3 text-xs text-[#5e4249]">
            <option value="all">Lọc nhanh: tất cả đề</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
          </select>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => handleSortToggle('score')}
              className={`btn btn-sm ${sortField === 'score' ? 'btn-crimson' : 'btn-pill'}`}
            >
              <ArrowUpDown className="w-3 h-3" />
              Điểm
            </button>
            <button
              type="button"
              onClick={() => handleSortToggle('time')}
              className={`btn btn-sm ${sortField === 'time' ? 'btn-crimson' : 'btn-pill'}`}
            >
              <ArrowUpDown className="w-3 h-3" />
              Thời gian
            </button>
            <button
              type="button"
              onClick={() => handleSortToggle('date')}
              className={`btn btn-sm ${sortField === 'date' ? 'btn-crimson' : 'btn-pill'}`}
            >
              <ArrowUpDown className="w-3 h-3" />
              Ngày nộp
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#76545c] border-b border-[var(--line)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Hạng</th>
                {selectedExamId === 'all' && <th className="px-4 py-3 font-semibold">ĐỀ THI</th>}
                <th className="px-4 py-3 font-semibold">Thí sinh</th>
                <th className="px-4 py-3 font-semibold">ĐIỂM (/100)</th>
                <th className="px-4 py-3 font-semibold">Số câu đúng</th>
                <th className="px-4 py-3 font-semibold">Thời gian làm</th>
                <th className="px-4 py-3 font-semibold">Thời điểm nộp</th>
                {hasUnfilteredStatuses && <th className="px-4 py-3 font-semibold">TRẠNG THÁI</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={6 + (selectedExamId === 'all' ? 1 : 0) + (hasUnfilteredStatuses ? 1 : 0)} className="px-4 py-8 text-center text-[#876870]">
                    Không có dữ liệu phù hợp.
                  </td>
                </tr>
              ) : (
                tableRows.map((a, idx) => {
                  const attemptExam = exams.find((exam) => exam.id === a.exam_id) ?? selectedExam;
                  const totalQ = a.total_questions || attemptExam?.questions.length || 0;
                  return (
                    <tr
                      key={a.id ?? `${a.user_id}-${idx}`}
                      onClick={() => void openReview(a)}
                      className="odd:bg-white even:bg-[#fffafb] hover:bg-[#fff1f3] transition-colors align-middle cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-crimson">
                        #{idx + 1}
                      </td>
                      {selectedExamId === 'all' && <td className="px-4 py-3"><span className="inline-flex max-w-[220px] rounded-lg border border-[#f0d7dc] bg-[#fff5f6] px-2 py-1 text-[10px] font-semibold text-crimson">{a.exam_title || 'Không rõ đề'}</span></td>}
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#2a161b]">
                          {a.student_name || 'Thí sinh ẩn danh'}
                        </div>
                        {a.user_id && (
                          <div className="text-[10.5px] font-mono text-[#876870] truncate max-w-[180px]">
                            ID: {a.user_id}
                          </div>
                        )}
                        {((a.violation_logs && a.violation_logs.length > 0) ||
                          (a.violation_count ?? 0) > 0) && (
                          <div
                            className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700"
                            title={
                              a.violation_logs && a.violation_logs.length > 0
                                ? a.violation_logs
                                    .map(
                                      (v) =>
                                        `Câu ${v.question_number} (${formatDuration(v.elapsed_seconds)}): ${v.reason}`
                                    )
                                    .join('\n')
                                : `${a.violation_count} lần vi phạm`
                            }
                          >
                            ⚠️ {a.violation_logs?.length || a.violation_count} vi phạm
                            {a.violation_logs && a.violation_logs.length > 0 && (
                              <span className="font-normal">
                                (Câu {a.violation_logs.map((v) => v.question_number).join(', ')})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold tabular-nums text-[#2a161b]">
                        {scaleScoreFrom100(Number(a.score ?? 0), getAttemptScale(a)).toFixed(2)}
                        {totalQ > 0 && (
                          <span className="ml-1.5 text-[10.5px] font-normal text-[#876870]">
                            (Thô: {a.correct_count ?? 0}/{totalQ})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#5e4249]">
                        {a.correct_count ?? 0}/{totalQ}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#5e4249]">
                        {formatDuration(Number(a.time_spent_seconds ?? 0))}
                      </td>
                      <td className="px-4 py-3 text-[#876870] tabular-nums">
                        {a.created_at
                          ? new Date(a.created_at).toLocaleString('vi-VN')
                          : '--'}
                      </td>
                      {hasUnfilteredStatuses && <td className="px-4 py-3">{Number(a.time_spent_seconds ?? 0) < 120 ? <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">&lt; 2 phút</span> : !a.is_flagged && !a.is_cheating && a.status !== 'violated' && (a.violation_count ?? 0) <= 3 ? <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Hợp lệ</span> : <span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700">Bất thường</span>}</td>}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {reviewAttempt && (() => {
        const exam = exams.find((item) => item.id === reviewAttempt.exam_id) ?? selectedExam;
        const answerMap = reviewData?.user_answers ?? {};
        const questions = exam?.questions ?? [];
        const graded = questions.map((question) => ({
          question,
          answer: answerMap[question.id],
          result: gradeQuestion(question, answerMap[question.id]),
        }));
        const counts = {
          all: graded.length,
          correct: graded.filter((item) => item.result.isFullCorrect).length,
          incorrect: graded.filter((item) => getAttemptReviewStatus(item.result) === 'incorrect').length,
          skipped: graded.filter((item) => getAttemptReviewStatus(item.result) === 'skipped').length,
        };
        const visible = reviewFilter === 'all' ? graded : graded.filter((item) => getAttemptReviewStatus(item.result) === reviewFilter);
        const activeIndex = Math.min(reviewIndex, Math.max(0, visible.length - 1));
        const rawScale = exam ? getExamMaxScale(exam) : 100;
        const score100 = scaleScoreFrom100(Number(reviewAttempt.score ?? 0), rawScale);
        return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1b0b10]/65 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReview(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="attempt-review-title" className="flex max-h-[92vh] w-[95vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#f0d7dc] bg-[#fffafb] shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[var(--line)] bg-[#fff2f4] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 id="attempt-review-title" className="text-lg font-bold text-[#2a161b]">Xem chi tiết bài thi</h2>
                <p className="mt-1 truncate text-sm font-semibold text-crimson">{reviewAttempt.student_name || 'Thí sinh ẩn danh'} · {reviewAttempt.user_id || 'Không có User ID'}</p>
                <p className="truncate text-xs text-[#76545c]">{exam?.title ?? reviewAttempt.exam_title ?? 'Không rõ đề thi'}</p>
              </div>
              <button type="button" onClick={closeReview} aria-label="Đóng chi tiết bài thi" className="rounded-xl p-2 text-[#76545c] hover:bg-white hover:text-crimson focus-visible:outline-2 focus-visible:outline-crimson"><X className="h-5 w-5" /></button>
            </header>
            <div className="grid grid-cols-2 gap-2 border-b border-[var(--line)] bg-white px-5 py-3 text-xs sm:grid-cols-4 sm:px-6">
              <div><div className="text-[#876870]">Điểm</div><strong className="tabular-nums text-[#2a161b]">{score100.toFixed(2)} / 100 <span className="font-normal text-[#876870]">(Thô: {reviewAttempt.correct_count ?? 0}/{reviewAttempt.total_questions ?? questions.length})</span></strong></div>
              <div><div className="text-[#876870]">Thời gian</div><strong className="tabular-nums text-[#2a161b]">{formatDuration(Number(reviewAttempt.time_spent_seconds ?? 0))}</strong></div>
              <div className="col-span-2"><div className="text-[#876870]">Ngày nộp</div><strong className="tabular-nums text-[#2a161b]">{reviewAttempt.created_at ? new Date(reviewAttempt.created_at).toLocaleString('vi-VN') : '--'}</strong></div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-white px-5 py-3 sm:px-6">
              {(['all', 'correct', 'incorrect', 'skipped'] as const).map((filter) => <button key={filter} type="button" onClick={() => setReviewFilter(filter)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${reviewFilter === filter ? 'border-crimson bg-crimson text-white' : 'border-[var(--line)] bg-white text-[#76545c] hover:border-crimson/40'}`}>
                {{ all: 'Tất cả', correct: 'Đúng', incorrect: 'Sai', skipped: 'Bỏ qua' }[filter]} <span className="ml-1 tabular-nums opacity-80">{counts[filter]}</span>
              </button>)}
              <div className="ml-auto flex rounded-xl border border-[var(--line)] bg-[#fffafb] p-1">
                <button type="button" onClick={() => { setReviewMode('single'); setReviewIndex(0); }} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${reviewMode === 'single' ? 'bg-crimson text-white' : 'text-[#76545c]'}`}>Xem từng câu</button>
                <button type="button" onClick={() => setReviewMode('all')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${reviewMode === 'all' ? 'bg-crimson text-white' : 'text-[#76545c]'}`}>Xem tất cả</button>
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
              {reviewLoading ? <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-[#76545c]"><RefreshCw className="h-5 w-5 animate-spin text-crimson" />Đang tải câu trả lời...</div>
                : reviewError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">Không thể tải chi tiết bài thi: {reviewError}</div>
                : !reviewData?.user_answers ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Bài thi này không lưu câu trả lời chi tiết.</div>
                : questions.length === 0 ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Không tìm thấy nội dung đề thi để đối chiếu.</div>
                : visible.length === 0 ? <div className="py-10 text-center text-sm text-[#876870]">Không có câu hỏi thuộc bộ lọc này.</div>
                : visible.map(({ question, answer, result }, visibleIndex) => {
                  if (reviewMode === 'single' && visibleIndex !== activeIndex) return null;
                  const status = getAttemptReviewStatus(result);
                  const number = questions.findIndex((item) => item.id === question.id) + 1;
                  const passage = question.passageId ? exam?.passages.find((item) => item.id === question.passageId) : undefined;
                  return <article key={question.id} className="space-y-3 rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="rounded-lg bg-[#fff1f3] px-2.5 py-1 text-xs font-bold text-crimson">Câu {number}</span><span className="text-xs text-[#876870]">{question.section}</span></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${status === 'correct' ? 'bg-emerald-50 text-emerald-700' : status === 'incorrect' ? 'bg-rose-50 text-rose-700' : 'bg-gray-100 text-gray-600'}`}>{status === 'correct' ? 'Đúng' : status === 'incorrect' ? 'Sai' : 'Bỏ qua'} · {result.earnedPoints}/{result.maxPoints}</span></div>
                    {passage && <details className="rounded-lg border border-[var(--line)] bg-[#fffafb] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#5e4249]">Ngữ liệu: {passage.title}</summary><div className="mt-2 text-sm"><MathText text={passage.content} /></div>{passage.images?.map((image, index) => <img key={index} src={image} alt={`Hình ngữ liệu ${index + 1}`} className="mt-2 max-h-64 rounded-lg" />)}</details>}
                    <div className="text-sm leading-relaxed text-[#2a161b]"><MathText text={question.prompt} /></div>
                    {question.images?.map((image, index) => <img key={index} src={image} alt={`Hình câu ${number} - ${index + 1}`} className="max-h-72 rounded-lg border border-[var(--line)]" />)}
                    <div className="border-t border-[var(--line)] pt-3"><QuestionRenderer question={question} answer={answer} readOnly /></div>
                    {question.explanation && <details className="rounded-lg border border-[#f0d7dc] bg-[#fff5f6] p-3"><summary className="cursor-pointer text-xs font-bold text-crimson">Lời giải</summary><div className="mt-2 text-sm leading-relaxed"><MathText text={question.explanation} /></div></details>}
                  </article>;
                })}
              {reviewData?.user_answers && visible.length > 0 && reviewMode === 'single' && <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                <button type="button" disabled={reviewIndex <= 0} onClick={() => setReviewIndex((index) => Math.max(0, index - 1))} className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[#76545c] disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Câu trước</button>
                <span className="text-xs tabular-nums text-[#876870]">{activeIndex + 1} / {visible.length}</span>
                <button type="button" disabled={activeIndex >= visible.length - 1} onClick={() => setReviewIndex((index) => Math.min(visible.length - 1, index + 1))} className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[#76545c] disabled:opacity-40">Câu sau<ChevronRight className="h-4 w-4" /></button>
              </div>}
            </div>
            {reviewData?.user_answers && questions.length > 0 && <nav aria-label="Điều hướng câu hỏi" className="border-t border-[var(--line)] bg-white px-4 py-3 sm:px-6">
              <div className="mb-2 text-[11px] font-semibold text-[#76545c]">Danh sách câu hỏi</div>
              <div className="flex flex-wrap gap-1.5">
                {graded.map(({ question, result }, index) => {
                  const status = getAttemptReviewStatus(result);
                  const targetIndex = visible.findIndex((item) => item.question.id === question.id);
                  const filteredOut = targetIndex < 0;
                  return <button key={question.id} type="button" disabled={filteredOut} onClick={() => { setReviewIndex(targetIndex); setReviewMode('single'); }} aria-label={`Câu ${index + 1}: ${status === 'correct' ? 'Đúng' : status === 'incorrect' ? 'Sai' : 'Bỏ qua'}`} className={`grid h-8 w-8 place-items-center rounded-lg text-[11px] font-bold tabular-nums disabled:opacity-25 ${status === 'correct' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : status === 'incorrect' ? 'bg-rose-100 text-rose-800 hover:bg-rose-200' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'} ${visible[activeIndex]?.question.id === question.id ? 'ring-2 ring-crimson ring-offset-1' : ''}`}>{index + 1}</button>;
                })}
              </div>
            </nav>}
          </section>
        </div>;
      })()}
    </div>
  );
};
