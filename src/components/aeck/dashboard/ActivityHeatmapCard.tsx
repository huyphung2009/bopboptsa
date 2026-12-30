import { useMemo, useState } from 'react';
import type { AttemptRecord } from '../../../types/exam';

interface ActivityHeatmapCardProps {
  attempts: AttemptRecord[];
}

const COLORS = ['#fef2f2', '#fecaca', '#f87171', '#ef4444', '#b91c1c'];
const MONTHS = ['Th.1', 'Th.2', 'Th.3', 'Th.4', 'Th.5', 'Th.6', 'Th.7', 'Th.8', 'Th.9', 'Th.10', 'Th.11', 'Th.12'];
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function levelForCount(count: number): number {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  if (count <= 6) return 3;
  return 4;
}

function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function fmtViDate(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Pure React/CSS 52-week activity heatmap cherry-picked from AECK dashboard Overview.
 */
export function ActivityHeatmapCard({ attempts }: ActivityHeatmapCardProps) {
  const [currentYear] = useState(() => new Date().getFullYear());

  const { countsByDate, years } = useMemo(() => {
    const map: Record<string, number> = {};
    const yearSet = new Set<number>([currentYear]);
    for (const a of attempts) {
      if (!a.created_at) continue;
      const d = new Date(a.created_at);
      if (Number.isNaN(d.getTime())) continue;
      yearSet.add(d.getFullYear());
      const key = toDayKey(d);
      map[key] = (map[key] ?? 0) + 1;
    }
    return {
      countsByDate: map,
      years: Array.from(yearSet).sort((a, b) => b - a),
    };
  }, [attempts, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const activeYear = years.includes(selectedYear) ? selectedYear : currentYear;

  const { weeks, monthLabels, totalInYear } = useMemo(() => {
    const jan1 = new Date(activeYear, 0, 1);
    const dec31 = new Date(activeYear, 11, 31);
    const startOffset = jan1.getDay();
    const gridStart = new Date(activeYear, 0, 1 - startOffset);

    const cols: Array<Array<{ key: string; count: number; inYear: boolean }>> = [];
    const labels: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = -1;
    let total = 0;

    const cursor = new Date(gridStart);
    let colIdx = 0;
    while (cursor <= dec31 || cursor.getDay() !== 0) {
      const col: Array<{ key: string; count: number; inYear: boolean }> = [];
      for (let r = 0; r < 7; r += 1) {
        const inYear = cursor.getFullYear() === activeYear;
        const key = toDayKey(cursor);
        const count = inYear ? countsByDate[key] ?? 0 : 0;
        if (inYear) {
          total += count;
          if (cursor.getMonth() !== lastMonth && cursor.getDate() <= 7) {
            labels.push({ colIdx, label: MONTHS[cursor.getMonth()] });
            lastMonth = cursor.getMonth();
          }
        }
        col.push({ key, count, inYear });
        cursor.setDate(cursor.getDate() + 1);
      }
      cols.push(col);
      colIdx += 1;
      if (colIdx > 55) break;
    }

    return { weeks: cols, monthLabels: labels, totalInYear: total };
  }, [activeYear, countsByDate]);

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
      <div className="mb-4 flex flex-col items-start justify-between gap-2 border-b border-gray-100 pb-4 sm:flex-row sm:items-center">
        <h2 className="m-0 text-base md:text-lg font-black text-gray-800">
          Thống kê làm bài ({activeYear})
        </h2>
        <span className="text-xs md:text-sm font-medium text-gray-500">
          {totalInYear} bài thi trong năm {activeYear}
        </span>
      </div>

      {years.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {years.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setSelectedYear(yr)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                activeYear === yr
                  ? 'bg-[#cd1627] text-white shadow-xs'
                  : 'border border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'
              }`}
            >
              {yr}
            </button>
          ))}
        </div>
      )}

      <div className="custom-scrollbar w-full overflow-x-auto pb-2">
        <div className="inline-block min-w-fit">
          {/* Month headers */}
          <div className="ml-8 mb-1.5 relative h-4">
            {monthLabels.map((m) => (
              <span
                key={`${m.colIdx}-${m.label}`}
                className="absolute text-[10px] font-bold text-gray-400"
                style={{ left: m.colIdx * 17 }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1.5">
            {/* Weekday labels */}
            <div className="flex flex-col gap-[3px] pr-1 text-[10px] font-bold text-gray-400">
              {WEEKDAYS.map((day, idx) => (
                <span key={day} className="h-[14px] leading-[14px]">
                  {idx % 2 === 1 ? day : ''}
                </span>
              ))}
            </div>

            {/* Week columns */}
            <div className="flex gap-[3px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[3px]">
                  {week.map((cell) => {
                    if (!cell.inYear) {
                      return <span key={cell.key} className="h-[14px] w-[14px]" />;
                    }
                    const lvl = levelForCount(cell.count);
                    return (
                      <span
                        key={cell.key}
                        title={`${cell.count} bài thi vào ngày ${fmtViDate(cell.key)}`}
                        className="h-[14px] w-[14px] rounded-[3px] transition-transform hover:scale-110"
                        style={{
                          backgroundColor: COLORS[lvl],
                          border: lvl === 0 ? '1px solid #fee2e2' : 'none',
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] font-medium text-gray-500">
            <span>Ít</span>
            {COLORS.map((color, idx) => (
              <span
                key={color}
                className="h-3 w-3 rounded-[2px]"
                style={{
                  backgroundColor: color,
                  border: idx === 0 ? '1px solid #fee2e2' : 'none',
                }}
              />
            ))}
            <span>Nhiều</span>
          </div>
        </div>
      </div>
    </div>
  );
}
