import { ArrowRight, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AttemptRecord, Exam } from '../../../types/exam';

interface ScoreProgressChartProps {
  attempts: AttemptRecord[];
  exams: Exam[];
  onGoPractice: () => void;
}

const LINE_COLOR = '#cd1627';
const PAD = { left: 36, right: 16, top: 14, bottom: 26 };

function fmtScore(val: number): string {
  return Number.isFinite(val) ? val.toFixed(2) : '-';
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function fmtFullDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${fmtShortDate(iso)}/${d.getFullYear()}`;
}

function computeNiceTicks(minVal: number, maxVal: number): number[] {
  const span = Math.max(maxVal - minVal, 10) / 3;
  const pow = 10 ** Math.floor(Math.log10(span));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= span) ?? 10 * pow;
  const start = Math.max(0, Math.floor(minVal / step) * step);
  const end = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + 1e-9; v += step) {
    ticks.push(Number(v.toFixed(2)));
  }
  return ticks.length >= 2 ? ticks : [0, 50, 100];
}

/**
 * Cherry-picked responsive SVG score progress chart from AECK dashboard Overview.
 * Uses real bopboptsa AttemptRecord[] data with no fake hardcoded points.
 */
export function ScoreProgressChart({
  attempts,
  exams,
  onGoPractice,
}: ScoreProgressChartProps) {
  const chartBoxRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const examTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of exams) map.set(ex.id, ex.title);
    return map;
  }, [exams]);

  const points = useMemo(() => {
    return [...attempts]
      .filter((a) => typeof a.score === 'number' && Number.isFinite(a.score))
      .sort(
        (a, b) =>
          new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
      );
  }, [attempts]);

  useEffect(() => {
    const el = chartBoxRef.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [points.length]);

  useEffect(() => {
    if (!historyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [historyOpen]);

  const chartHeight = width > 0 && width < 480 ? 160 : 200;

  const geometry = useMemo(() => {
    if (!points.length || !width) return null;
    const scores = points.map((p) => Number(p.score));
    const ticks = computeNiceTicks(Math.min(...scores, 0), Math.max(...scores, 100));
    const minT = ticks[0];
    const maxT = ticks[ticks.length - 1];
    const innerW = Math.max(1, width - PAD.left - PAD.right);
    const innerH = Math.max(1, chartHeight - PAD.top - PAD.bottom);
    const xAt = (idx: number) =>
      PAD.left + (points.length === 1 ? innerW / 2 : (idx * innerW) / (points.length - 1));
    const yAt = (score: number) =>
      PAD.top + innerH - ((score - minT) / (maxT - minT || 1)) * innerH;
    return { ticks, scores, innerW, xAt, yAt };
  }, [points, width, chartHeight]);

  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="m-0 text-base font-black text-gray-800">Tiến bộ điểm thi</h2>
            <p className="m-0 mt-0.5 text-xs text-gray-500">0 lượt thi đã lưu</p>
          </div>
          <button
            type="button"
            onClick={onGoPractice}
            className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-[#cd1627] hover:bg-red-100 transition-colors cursor-pointer"
          >
            Vào Phòng Luyện
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-10 text-center">
          <p className="m-0 text-sm font-bold text-gray-700">
            Chưa có dữ liệu điểm thi để vẽ biểu đồ tiến bộ
          </p>
          <p className="m-0 mt-1 text-xs text-gray-500 max-w-md">
            Hoàn thành bài thi đầu tiên trong <strong>Phòng Luyện</strong> (đã đăng nhập) để hệ
            thống tự động ghi nhận điểm số và đường cong tiến bộ.
          </p>
        </div>
      </div>
    );
  }

  const latest = points[points.length - 1];
  const prev = points.length > 1 ? points[points.length - 2] : null;
  const delta = prev ? Number(latest.score) - Number(prev.score) : null;
  const highest = Math.max(...points.map((p) => Number(p.score)));
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const labelStep = geometry
    ? Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(geometry.innerW / 50))))
    : 1;

  const updateHover = (clientX: number) => {
    if (!geometry || !chartBoxRef.current) return;
    const relX = clientX - chartBoxRef.current.getBoundingClientRect().left;
    let best = 0;
    let bestDist = Infinity;
    points.forEach((_, idx) => {
      const dist = Math.abs(geometry.xAt(idx) - relX);
      if (dist < bestDist) {
        bestDist = dist;
        best = idx;
      }
    });
    setHoverIdx(best);
  };

  return (
    <>
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-base font-black text-gray-800">Tiến bộ điểm thi</h2>
            <p className="m-0 mt-0.5 text-xs text-gray-500">
              {points.length} lượt thi đã ghi nhận
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="shrink-0 pt-0.5 text-sm font-bold text-[#cd1627] hover:underline cursor-pointer"
          >
            Lịch sử điểm ›
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 md:flex md:gap-3">
          <div className="rounded-xl bg-gray-50 px-3.5 py-2.5 md:min-w-[170px]">
            <p className="m-0 text-xs text-gray-500">Gần nhất</p>
            <p className="m-0 mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-xl font-black leading-tight text-gray-900 tabular-nums md:text-2xl">
                {fmtScore(Number(latest.score))}
              </span>
              {delta !== null && (
                <span
                  className={`text-xs font-bold tabular-nums ${
                    delta > 0
                      ? 'text-emerald-700'
                      : delta < 0
                        ? 'text-red-700'
                        : 'text-gray-500'
                  }`}
                >
                  {delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : ''}
                  {fmtScore(delta)}
                </span>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 px-3.5 py-2.5 md:min-w-[170px]">
            <p className="m-0 text-xs text-gray-500">Cao nhất</p>
            <p className="m-0 mt-0.5 text-xl font-black leading-tight text-gray-900 tabular-nums md:text-2xl">
              {fmtScore(highest)}
            </p>
          </div>
        </div>

        <div
          ref={chartBoxRef}
          className="relative mt-4 select-none"
          style={{ height: chartHeight }}
          onMouseMove={(e) => updateHover(e.clientX)}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchStart={(e) => updateHover(e.touches[0].clientX)}
          onTouchMove={(e) => updateHover(e.touches[0].clientX)}
        >
          {geometry && (
            <svg
              width={width}
              height={chartHeight}
              role="img"
              aria-label="Biểu đồ tiến bộ điểm thi"
            >
              {geometry.ticks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={geometry.yAt(tick)}
                    y2={geometry.yAt(tick)}
                    stroke="#f0f1f3"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD.left - 8}
                    y={geometry.yAt(tick) + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#9ca3af"
                  >
                    {Number.isInteger(tick) ? tick : tick.toFixed(1)}
                  </text>
                </g>
              ))}

              {points.map((pt, idx) =>
                idx % labelStep === 0 || idx === points.length - 1 ? (
                  <text
                    key={`${pt.id ?? idx}-lbl`}
                    x={geometry.xAt(idx)}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#9ca3af"
                  >
                    {fmtShortDate(pt.created_at)}
                  </text>
                ) : null
              )}

              {hoverIdx !== null && (
                <line
                  x1={geometry.xAt(hoverIdx)}
                  x2={geometry.xAt(hoverIdx)}
                  y1={PAD.top}
                  y2={chartHeight - PAD.bottom}
                  stroke="#d1d5db"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke={LINE_COLOR}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={geometry.scores
                    .map((s, idx) => `${geometry.xAt(idx)},${geometry.yAt(s)}`)
                    .join(' ')}
                />
              )}

              {geometry.scores.map((s, idx) => (
                <circle
                  key={`${points[idx].id ?? idx}-dot`}
                  cx={geometry.xAt(idx)}
                  cy={geometry.yAt(s)}
                  r={hoverIdx === idx ? 6 : 4}
                  fill={LINE_COLOR}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              ))}
            </svg>
          )}

          {activePoint && geometry && hoverIdx !== null && (
            <div
              className="pointer-events-none absolute z-10 w-52 rounded-xl border border-gray-200 bg-white p-2.5 text-xs shadow-lg"
              style={{
                left: Math.min(
                  Math.max(geometry.xAt(hoverIdx) - 104, 0),
                  Math.max(0, width - 208)
                ),
                top: Math.max(0, geometry.yAt(geometry.scores[hoverIdx]) - 92),
              }}
            >
              <p className="m-0 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                {activePoint.exam_type || 'Phòng Luyện'}
              </p>
              <p className="m-0 mt-0.5 line-clamp-2 font-bold text-gray-800">
                {examTitleMap.get(activePoint.exam_id) || activePoint.exam_id}
              </p>
              <p className="m-0 mt-0.5 text-gray-500">{fmtFullDate(activePoint.created_at)}</p>
              <p className="m-0 mt-1 text-gray-700">
                Điểm:{' '}
                <strong className="text-[#cd1627]">
                  {fmtScore(Number(activePoint.score))}
                </strong>
                {activePoint.total_questions > 0
                  ? ` · ${activePoint.correct_count}/${activePoint.total_questions} câu`
                  : ''}
              </p>
            </div>
          )}
        </div>
      </div>

      {historyOpen && (
        <div
          className="teacher-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-[#0a1330]/55 p-4 backdrop-blur-xs"
          onClick={() => setHistoryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Lịch sử điểm thi"
        >
          <div
            className="teacher-modal-panel flex max-h-[82vh] w-full max-w-[540px] flex-col rounded-2xl border border-gray-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
              <h3 className="m-0 text-base font-black text-gray-900">Lịch sử điểm thi</h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-2">
              {points
                .map((item, idx) => ({
                  item,
                  previous: idx > 0 ? points[idx - 1] : null,
                }))
                .reverse()
                .map(({ item, previous }, idx) => {
                  const diff = previous ? Number(item.score) - Number(previous.score) : null;
                  return (
                    <div
                      key={item.id ?? `${item.exam_id}-${idx}`}
                      className="flex items-start gap-3 border-b border-gray-100 py-3 last:border-b-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          <span className="tabular-nums">{fmtFullDate(item.created_at)}</span>
                          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10.5px] font-bold text-[#cd1627]">
                            {item.exam_type || 'Phòng Luyện'}
                          </span>
                        </div>
                        <p className="m-0 mt-0.5 line-clamp-2 text-sm font-bold text-gray-800">
                          {examTitleMap.get(item.exam_id) || item.exam_id}
                        </p>
                        <p className="m-0 mt-0.5 text-xs text-gray-500">
                          Đúng {item.correct_count}/{item.total_questions} câu
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="m-0 text-lg font-black leading-tight text-gray-900 tabular-nums">
                          {fmtScore(Number(item.score))}
                        </p>
                        {diff !== null && (
                          <p
                            className={`m-0 text-xs font-bold tabular-nums ${
                              diff > 0
                                ? 'text-emerald-700'
                                : diff < 0
                                  ? 'text-red-700'
                                  : 'text-gray-500'
                            }`}
                          >
                            {diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : ''}
                            {fmtScore(diff)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
