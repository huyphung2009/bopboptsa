import { X } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';

type ExamKey = 'TSA' | 'HSA';

interface ExamWave {
  ten: string;
  thi: string;
  ngayThi: string;
  dkTu: string;
  dkDen: string;
  dangKy: string;
}

interface ExamScheduleConfig {
  key: ExamKey;
  badgeText: string;
  badgeClass: string;
  accentColor: string;
  accentSoftBg: string;
  accentBorder: string;
  shortTitlePrefix: string;
  fullTitlePrefix: string;
  modalTitle: string;
  notes?: Array<{ label: string; value: string }>;
  waves: ExamWave[];
}

const EXAM_SCHEDULES: ExamScheduleConfig[] = [
  {
    key: 'TSA',
    badgeText: 'TSA · ĐHBKHN',
    badgeClass: 'bg-red-50 text-[#cd1627] border-red-200',
    accentColor: '#cd1627',
    accentSoftBg: '#fff5f5',
    accentBorder: '#cd1627',
    shortTitlePrefix: 'TSA 2027 - ',
    fullTitlePrefix: 'Đánh giá tư duy ',
    modalTitle: 'Lịch thi Đánh giá tư duy TSA 2027',
    waves: [
      {
        ten: 'Đợt 1',
        thi: '2027-01-16T08:30:00+07:00',
        ngayThi: '16-17/01/2027',
        dkTu: '2026-12-05',
        dkDen: '2026-12-15',
        dangKy: '05-15/12/2026',
      },
      {
        ten: 'Đợt 2',
        thi: '2027-03-20T08:30:00+07:00',
        ngayThi: '20-21/03/2027',
        dkTu: '2027-02-05',
        dkDen: '2027-02-15',
        dangKy: '05-15/02/2027',
      },
      {
        ten: 'Đợt 3',
        thi: '2027-05-22T08:30:00+07:00',
        ngayThi: '22-23/05/2027',
        dkTu: '2027-04-05',
        dkDen: '2027-04-15',
        dangKy: '05-15/04/2027',
      },
    ],
  },
  {
    key: 'HSA',
    badgeText: 'HSA · ĐHQGHN',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentColor: '#15803d',
    accentSoftBg: '#ecfdf5',
    accentBorder: '#15803d',
    shortTitlePrefix: 'HSA 2027 - ',
    fullTitlePrefix: 'Đánh giá năng lực ',
    modalTitle: 'Lịch thi Đánh giá năng lực HSA 2027',
    notes: [
      { label: 'Lập tài khoản', value: '08/01 – 23/01/2027 (khaothi.vnu.edu.vn / hsa.edu.vn)' },
      { label: 'Đăng ký ca thi', value: '24/01 – 30/01/2027' },
      { label: 'Quy định', value: 'Tối đa 2 lượt/năm (cách nhau ≥ 28 ngày) · Lệ phí 520.000đ/lượt' },
      {
        label: 'Địa điểm (7 tỉnh/thành)',
        value: 'Hà Nội, Hưng Yên, Ninh Bình, Hải Phòng, Thái Nguyên, Thanh Hóa, Nghệ An',
      },
    ],
    waves: [
      {
        ten: 'Đợt 701',
        thi: '2027-03-13T07:30:00+07:00',
        ngayThi: '13-14/03/2027',
        dkTu: '2027-01-24',
        dkDen: '2027-01-30',
        dangKy: '24-30/01/2027 (Lập TK: 08-23/01)',
      },
      {
        ten: 'Đợt 702',
        thi: '2027-03-27T07:30:00+07:00',
        ngayThi: '27-28/03/2027',
        dkTu: '2027-01-24',
        dkDen: '2027-01-30',
        dangKy: '24-30/01/2027 (Lập TK: 08-23/01)',
      },
      {
        ten: 'Đợt 703',
        thi: '2027-04-10T07:30:00+07:00',
        ngayThi: '10-11/04/2027',
        dkTu: '2027-01-24',
        dkDen: '2027-01-30',
        dangKy: '24-30/01/2027 (Lập TK: 08-23/01)',
      },
      {
        ten: 'Đợt 704',
        thi: '2027-04-24T07:30:00+07:00',
        ngayThi: '24-25/04/2027',
        dkTu: '2027-01-24',
        dkDen: '2027-01-30',
        dangKy: '24-30/01/2027 (Lập TK: 08-23/01)',
      },
      {
        ten: 'Đợt 705',
        thi: '2027-05-08T07:30:00+07:00',
        ngayThi: '08-09/05/2027',
        dkTu: '2027-01-24',
        dkDen: '2027-01-30',
        dangKy: '24-30/01/2027 (Lập TK: 08-23/01)',
      },
    ],
  },
];

function addCalendarMonths(base: Date, months: number): Date {
  const next = new Date(base.getTime());
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(day, lastDay));
  return next;
}

function diffMonthsDaysHours(from: Date, to: Date) {
  if (to <= from) return { thang: 0, ngay: 0, gio: 0 };
  let months = 0;
  let cursor = new Date(from.getTime());
  while (months < 120) {
    const step = addCalendarMonths(cursor, 1);
    if (step <= to) {
      months += 1;
      cursor = step;
    } else {
      break;
    }
  }
  const remainMs = to.getTime() - cursor.getTime();
  return {
    thang: months,
    ngay: Math.floor(remainMs / 86_400_000),
    gio: Math.floor((remainMs % 86_400_000) / 3_600_000),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getRegStatus(wave: ExamWave, now: Date): { label: string; isOpen: boolean } {
  const vnDate = new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  if (vnDate < wave.dkTu) return { label: `Đăng ký: ${wave.dangKy}`, isOpen: false };
  if (vnDate <= wave.dkDen) return { label: `Đang mở đăng ký: ${wave.dangKy}`, isOpen: true };
  return { label: `Đã đóng đăng ký (${wave.dangKy})`, isOpen: false };
}

/**
 * Displays AECK-style countdown cards for both TSA 2027 and HSA 2027
 * with a tabbed detail modal covering all official exam waves.
 */
export function ExamCountdownCard() {
  const [now, setNow] = useState(() => new Date());
  const [activeModalExam, setActiveModalExam] = useState<ExamKey | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeModalExam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModalExam(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModalExam]);

  const activeItems = EXAM_SCHEDULES.map((schedule) => ({
    schedule,
    upcoming: schedule.waves.find((w) => new Date(w.thi) > now) ?? null,
  })).filter(
    (item): item is { schedule: ExamScheduleConfig; upcoming: ExamWave } =>
      item.upcoming !== null
  );

  if (activeItems.length === 0) return null;

  const modalSchedule = activeModalExam
    ? EXAM_SCHEDULES.find((s) => s.key === activeModalExam) ?? null
    : null;
  const modalUpcoming = modalSchedule
    ? modalSchedule.waves.find((w) => new Date(w.thi) > now) ?? null
    : null;

  return (
    <>
      <div className="space-y-3.5">
        {activeItems.map(({ schedule, upcoming }) => {
          const { thang, ngay, gio } = diffMonthsDaysHours(now, new Date(upcoming.thi));
          return (
            <div
              key={schedule.key}
              className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:gap-6 md:p-6"
              style={{ '--dem-nguoc-mau': schedule.accentColor } as CSSProperties}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-gray-400 md:text-xs">
                    Đếm ngược kỳ thi
                  </p>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wide ${schedule.badgeClass}`}
                  >
                    {schedule.badgeText}
                  </span>
                  <span className="hidden sm:inline text-[11px] font-semibold text-gray-400 tabular-nums">
                    {upcoming.ngayThi}
                  </span>
                </div>
                <h2 className="m-0 mt-1 text-[15px] font-black leading-snug text-gray-800 md:mt-1.5 md:text-xl">
                  <span className="hidden md:inline">{schedule.fullTitlePrefix}</span>
                  {schedule.shortTitlePrefix}
                  <span
                    className="whitespace-nowrap"
                    style={{ color: schedule.accentColor }}
                  >
                    {upcoming.ten}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveModalExam(schedule.key)}
                  className="mt-1 text-xs font-bold underline-offset-2 hover:underline md:mt-1.5 md:text-sm cursor-pointer"
                  style={{ color: schedule.accentColor }}
                >
                  Chi tiết lịch thi ›
                </button>
              </div>

              <div className="flex shrink-0 items-start gap-2 md:gap-4">
                {[
                  { value: thang, label: 'THÁNG' },
                  { value: ngay, label: 'NGÀY' },
                  { value: gio, label: 'GIỜ' },
                ].map((unit) => (
                  <div key={unit.label} className="flex flex-col items-center">
                    <div className="dem-nguoc-so tabular-nums">{pad2(unit.value)}</div>
                    <div className="dem-nguoc-nhan">{unit.label}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {modalSchedule && (
        <div
          className="teacher-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-[#0a1330]/55 p-4 backdrop-blur-xs"
          onClick={() => setActiveModalExam(null)}
          role="dialog"
          aria-modal="true"
          aria-label={modalSchedule.modalTitle}
        >
          <div
            className="teacher-modal-panel flex max-h-[88vh] w-full max-w-[480px] flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-gray-100">
              <div>
                <h3 className="m-0 text-base font-black text-gray-900">
                  {modalSchedule.modalTitle}
                </h3>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {EXAM_SCHEDULES.map((tab) => {
                    const isActive = tab.key === modalSchedule.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveModalExam(tab.key)}
                        className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors cursor-pointer ${
                          isActive
                            ? 'text-white'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                        style={
                          isActive
                            ? {
                                backgroundColor: tab.accentColor,
                                borderColor: tab.accentBorder,
                              }
                            : undefined
                        }
                      >
                        {tab.key} 2027
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalExam(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto pt-3.5 space-y-2.5 pr-0.5">
              {modalSchedule.notes && modalSchedule.notes.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-gray-700 space-y-1">
                  {modalSchedule.notes.map((note) => (
                    <div key={note.label}>
                      <span className="font-bold text-emerald-800">{note.label}:</span>{' '}
                      <span>{note.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {modalSchedule.waves.map((wave) => {
                const isPast = new Date(wave.thi) <= now;
                const isNext = wave === modalUpcoming;
                const reg = getRegStatus(wave, now);
                return (
                  <div
                    key={wave.ten}
                    className={`rounded-xl border p-3.5 ${
                      isNext ? '' : 'border-gray-100 bg-gray-50/40'
                    }`}
                    style={
                      isNext
                        ? {
                            borderColor: modalSchedule.accentBorder,
                            backgroundColor: modalSchedule.accentSoftBg,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-black ${isPast ? 'text-gray-400' : ''}`}
                        style={isPast ? undefined : { color: modalSchedule.accentColor }}
                      >
                        {wave.ten}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isPast
                            ? 'bg-gray-100 text-gray-500'
                            : isNext
                              ? 'text-white'
                              : 'bg-gray-100 text-gray-600'
                        }`}
                        style={
                          !isPast && isNext
                            ? { backgroundColor: modalSchedule.accentColor }
                            : undefined
                        }
                      >
                        {isPast ? 'Đã thi' : isNext ? 'Đợt gần nhất' : 'Sắp tới'}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-[76px_1fr] gap-y-1 text-sm">
                      <span className="text-gray-500">Ngày thi</span>
                      <span
                        className={`font-bold ${
                          isPast ? 'text-gray-400' : 'text-gray-800'
                        }`}
                      >
                        {wave.ngayThi}
                      </span>
                      <span className="text-gray-500">Đăng ký</span>
                      <span
                        className={
                          isPast
                            ? 'text-gray-400'
                            : reg.isOpen
                              ? 'font-bold text-emerald-700'
                              : 'text-gray-700'
                        }
                      >
                        {wave.dangKy}
                        {!isPast && reg.isOpen ? ' (đang mở)' : ''}
                      </span>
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
