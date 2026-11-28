import Chart from 'chart.js/auto';
import {
  ArrowUpDown,
  BarChart3,
  Download,
  RefreshCw,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchExamAttemptsForAnalytics } from '../lib/examService';
import type { AttemptRecord, Exam } from '../types/exam';
import { getExamTypeMeta, normalizeExamType } from '../utils/examTypes';
import { formatDuration, getExamMaxScale, scaleScoreFrom100 } from '../utils/scoring';

interface ExamAnalyticsTabProps {
  exams: Exam[];
  initialExamId?: string;
}

type BinStep = 10 | 5;
type SortField = 'score' | 'time' | 'date';
type SortDir = 'asc' | 'desc';

function computePercentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sortedAsc.length) - 1;
  const clamped = Math.max(0, Math.min(sortedAsc.length - 1, idx));
  return sortedAsc[clamped];
}

export const ExamAnalyticsTab: React.FC<ExamAnalyticsTabProps> = ({
  exams,
  initialExamId,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => initialExamId || exams[0]?.id || ''
  );
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
    } else if (!selectedExamId && exams.length > 0) {
      setSelectedExamId(exams[0].id);
    }
  }, [initialExamId, exams, selectedExamId]);

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null,
    [exams, selectedExamId]
  );

  const examMaxScale = useMemo(
    () => getExamMaxScale(selectedExam),
    [selectedExam]
  );
  const examTypeLabel = useMemo(
    () => getExamTypeMeta(normalizeExamType(selectedExam?.exam_type)).shortLabel,
    [selectedExam]
  );
  const coarseStep =
    examMaxScale === 1200 ? 100 : examMaxScale === 150 ? 15 : examMaxScale === 10 ? 1 : 10;
  const fineStep =
    examMaxScale === 1200 ? 50 : examMaxScale === 150 ? 10 : examMaxScale === 10 ? 0.5 : 5;
  const effectiveBinStep = binStep === 10 ? coarseStep : fineStep;

  const loadAttempts = useCallback(async () => {
    if (!selectedExam?.id) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchExamAttemptsForAnalytics(selectedExam.id);
    setAttempts(res.attempts);
    if (res.errorMessage) setErrorMsg(res.errorMessage);
    setLoading(false);
  }, [selectedExam?.id]);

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
    let list = [...attempts];

    if (onlyValidDuration) {
      const minSeconds = allowedDurationSeconds / 3;
      list = list.filter(
        (a) =>
          !a.is_flagged &&
          !a.is_cheating &&
          a.status !== 'violated' &&
          (a.violation_count ?? 0) <= 3 &&
          Number(a.time_spent_seconds ?? 0) >= minSeconds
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
  }, [attempts, onlyValidDuration, hideUnderTwoMinutes, onlyBestPerUser, allowedDurationSeconds]);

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
      .map((a) => scaleScoreFrom100(Number(a.score ?? 0), examMaxScale))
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
  }, [filteredAttempts, examMaxScale]);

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
      const score = Math.min(
        examMaxScale,
        Math.max(0, scaleScoreFrom100(Number(a.score ?? 0), examMaxScale))
      );
      const idx =
        score >= examMaxScale
          ? binCount - 1
          : Math.floor(score / effectiveBinStep);
      if (bins[idx]) bins[idx].count += 1;
    }

    return bins;
  }, [filteredAttempts, examMaxScale, effectiveBinStep]);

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
          `${a.student_name ?? ''} ${a.user_id ?? ''}`.toLowerCase().includes(q)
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
      `"${(a.student_name || 'Thí sinh ẩn danh').replace(/"/g, '""')}"`,
      `"${a.user_id || ''}"`,
      Number(a.score ?? 0).toFixed(2),
      Number(a.correct_count ?? 0),
      Number(a.total_questions ?? selectedExam?.questions.length ?? 0),
      Number(a.time_spent_seconds ?? 0),
      a.created_at ? `"${new Date(a.created_at).toLocaleString('vi-VN')}"` : '""',
    ]);

    const csv = `\uFEFF${[header.join(','), ...rows.map((r) => r.join(','))].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pho-diem-${selectedExam?.id ?? 'exam'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const isTsaExam =
    selectedExam && normalizeExamType(selectedExam.exam_type) === 'TSA';

  return (
    <div className="space-y-6">
      {/* Top Bar: Exam Selector & Smart Toggles */}
      <div className="glass-card rounded-[24px] p-5 space-y-4">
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

          <div className="flex items-center gap-2">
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          <select
            value={selectedExam?.id ?? ''}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#2a161b] focus:border-crimson focus:outline-none"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                [{normalizeExamType(ex.exam_type)}] {ex.title}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideUnderTwoMinutes}
                onChange={(e) => setHideUnderTwoMinutes(e.target.checked)}
                className="h-3.5 w-3.5 accent-crimson cursor-pointer"
              />
              Ẩn bài nộp bất thường (&lt; 2 phút)
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyValidDuration}
                onChange={(e) => setOnlyValidDuration(e.target.checked)}
                className="h-3.5 w-3.5 accent-crimson cursor-pointer"
              />
              Chỉ tính bài hợp lệ (&ge; 1/3 thời gian)
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideUnderTwoMinutes}
                onChange={(e) => setHideUnderTwoMinutes(e.target.checked)}
                className="h-3.5 w-3.5 accent-crimson cursor-pointer"
              />
              Ẩn bài nộp bất thường (&lt; 2 phút)
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2a161b] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyBestPerUser}
                onChange={(e) => setOnlyBestPerUser(e.target.checked)}
                className="h-3.5 w-3.5 accent-crimson cursor-pointer"
              />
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
        <div className="glass-card rounded-[22px] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-crimson" />
            Số thí sinh / Lượt thi
          </div>
          <div className="text-2xl font-bold font-mono text-[#2a161b]">
            {kpis.count}
          </div>
        </div>

        <div className="glass-card rounded-[22px] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870]">
            Trung bình (Mean) / Trung vị
          </div>
          <div className="text-2xl font-bold font-mono text-crimson">
            {kpis.mean}{' '}
            <span className="text-sm font-normal text-[#876870]">
              / {kpis.median}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-[22px] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870]">
            Cao nhất (Max) / Thấp nhất
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-700">
            {kpis.max}{' '}
            <span className="text-sm font-normal text-[#876870]">
              / {kpis.min}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-[22px] p-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            Mốc Top 10% (P90)
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600">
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
              Rê chuột vào từng cột để xem khoảng điểm, số lượng thí sinh và tỷ lệ %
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
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#876870] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm thí sinh theo tên hoặc User ID..."
              className="w-full rounded-full border border-[var(--line)] bg-white pl-9 pr-4 py-1.5 text-xs text-[#2a161b] focus:border-crimson focus:outline-none"
            />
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
            <thead className="bg-[#fff9fa] text-[11px] uppercase tracking-wider text-[#876870] border-b border-[var(--line)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Hạng</th>
                <th className="px-4 py-3 font-semibold">Thí sinh</th>
                <th className="px-4 py-3 font-semibold">Điểm (/{examMaxScale})</th>
                <th className="px-4 py-3 font-semibold">Số câu đúng</th>
                <th className="px-4 py-3 font-semibold">Thời gian làm</th>
                <th className="px-4 py-3 font-semibold">Thời điểm nộp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#876870]">
                    Không có dữ liệu phù hợp.
                  </td>
                </tr>
              ) : (
                tableRows.map((a, idx) => {
                  const totalQ =
                    a.total_questions || selectedExam?.questions.length || 0;
                  return (
                    <tr
                      key={a.id ?? `${a.user_id}-${idx}`}
                      className="hover:bg-[#fff9fa]/70 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-crimson">
                        #{idx + 1}
                      </td>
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
                      <td className="px-4 py-3 font-mono font-bold text-[#2a161b]">
                        {scaleScoreFrom100(Number(a.score ?? 0), examMaxScale).toFixed(2)}
                        {isTsaExam && totalQ > 0 && (
                          <span className="ml-1.5 text-[10.5px] font-normal text-[#876870]">
                            (Thô: {a.correct_count ?? 0}/{totalQ})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#5e4249]">
                        {a.correct_count ?? 0}/{totalQ}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#5e4249]">
                        {formatDuration(Number(a.time_spent_seconds ?? 0))}
                      </td>
                      <td className="px-4 py-3 text-[#876870]">
                        {a.created_at
                          ? new Date(a.created_at).toLocaleString('vi-VN')
                          : '--'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
