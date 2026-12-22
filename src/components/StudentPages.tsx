import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CalendarDays } from 'lucide-react';
import { fetchUserAttempts } from '../lib/examService';
import type { AttemptRecord, Exam } from '../types/exam';
import type { ExamTrackId } from '../constants/examTracks';
import { EXAM_TRACKS } from '../constants/examTracks';
import { ParabolLoader } from './ParabolLoader';

interface StudentPageProps {
  userId: string;
  exams: Exam[];
  onBack?: () => void;
  onOpenAttempt?: (attemptId: string) => void;
  track?: ExamTrackId;
}

const crimson = '#cd1627';
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('vi-VN') : '—';
const minutes = (seconds: number) => `${Math.round((seconds || 0) / 60)} phút`;
const pct = (a: AttemptRecord) => a.max_score ? a.score / a.max_score * 100 : a.score;

function useAttempts(userId: string) {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchUserAttempts(userId).then((result) => {
      if (!active) return;
      setAttempts(result.attempts);
      setError(result.errorMessage ?? '');
      setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);
  return { attempts, loading, error };
}

function PageFrame({ title, subtitle, onBack, children }: React.PropsWithChildren<{
  title: string; subtitle: string; onBack?: () => void;
}>) {
  return <main className="animate-view-enter min-h-screen bg-[#f8f9fb] px-4 pb-16 pt-6 text-gray-900 sm:px-6"><div className="mx-auto max-w-6xl space-y-4">
    {onBack && title !== 'Lịch sử thi' && <button onClick={onBack} className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900"><ArrowLeft size={16}/> Về trang chủ</button>}
    <header className="mb-4 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5"><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1><p className="mt-1 text-sm text-slate-600">{subtitle}</p></header>{children}
  </div></main>;
}

export const StudentDashboard: React.FC<StudentPageProps> = ({ userId, exams, onBack, track = 'TSA' }) => {
  const { attempts, loading, error } = useAttempts(userId);
  const summary = useMemo(() => {
    const scores = attempts.map(pct).filter(Number.isFinite);
    const sorted = [...attempts].sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime());
    const today = new Date(); today.setHours(23, 59, 59, 999);
    const start = new Date(today); start.setDate(start.getDate() - 364); start.setHours(0, 0, 0, 0);
    const counts = new Map<string, number>();
    attempts.forEach(a => { if (!a.created_at) return; const d = new Date(a.created_at); if (d >= start && d <= today) { const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; counts.set(key, (counts.get(key) ?? 0) + 1); } });
    return { average: scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : 0, best: scores.length ? Math.round(Math.max(...scores)) : 0, sorted, counts, start, total: [...counts.values()].reduce((x, y) => x + y, 0) };
  }, [attempts]);
  const delta = summary.sorted.length > 1 ? Math.round(pct(summary.sorted[0]) - pct(summary.sorted[1])) : null;
  const days = attempts.length ? Array.from({ length: 365 }, (_, i) => { const date = new Date(summary.start); date.setDate(date.getDate() + i); const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`; return { date, count: summary.counts.get(key) ?? 0 }; }) : [];
  return <PageFrame title="Tổng quan học tập" subtitle="Theo dõi tiến độ và kết quả luyện thi của bạn." onBack={onBack}>
    {loading ? <ParabolLoader/> : error ? <p role="alert" className="rounded-xl border border-rose-200 bg-white p-4 text-sm font-medium text-rose-800">Không thể tải dữ liệu: {error}</p> : <>
       <section style={{ '--track-primary': EXAM_TRACKS[track].primary, '--track-soft': EXAM_TRACKS[track].soft } as React.CSSProperties} className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"><div><h2 className="text-lg font-bold text-slate-900">Kỳ thi {track}</h2><p className="text-sm text-slate-500">{EXAM_TRACKS[track].description}</p></div><div className="flex gap-2">{[{label:'THÁNG', value:Math.max(0,Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime()-Date.now())/(30*86400000)))},{label:'NGÀY',value:Math.max(0,Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime()-Date.now())/86400000)%30)},{label:'GIỜ',value:Math.max(0,Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime()-Date.now())/3600000)%24)}].map(({label,value})=><div key={label} className="min-w-16 rounded-xl bg-[var(--track-soft)] px-3 py-2 text-center"><strong className="block text-2xl font-extrabold text-[var(--track-primary)]">{value}</strong><span className="text-[9px] font-bold tracking-wide text-slate-500">{label}</span></div>)}</div></section>
       <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[var(--track-primary)] to-slate-700 p-5 text-white" style={{ '--track-primary': EXAM_TRACKS[track].primary } as React.CSSProperties}><div><h2 className="text-xl font-bold">Chào mừng trở lại!</h2><p className="mt-1 text-sm text-white/80">Tiếp tục xây dựng nhịp luyện tập của bạn.</p></div><div className="flex gap-2"><div className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 backdrop-blur"><span className="block text-xs text-white/75">Tổng bài đã làm</span><strong className="text-lg">{attempts.length}</strong></div><div className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 backdrop-blur"><span className="block text-xs text-white/75">Trong năm 2026</span><strong className="text-lg">{attempts.filter(a => a.created_at && new Date(a.created_at).getFullYear() === 2026).length}</strong></div></div></section>
       <section className="mb-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3"><div><strong className="text-sm">Giữ nhịp luyện tập mỗi ngày</strong><p className="text-xs text-slate-500">Mỗi lượt làm bài đưa bạn gần hơn tới mục tiêu.</p></div><a href="#exam-library" className="rounded-lg bg-[var(--track-primary)] px-4 py-2 text-sm font-semibold text-white" style={{ '--track-primary': EXAM_TRACKS[track].primary } as React.CSSProperties}>Làm ngay →</a></section>
      <section style={{ '--track-primary': EXAM_TRACKS[track].primary } as React.CSSProperties} className="grid gap-4 lg:grid-cols-12">
        <article className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5 lg:col-span-8"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Tiến bộ điểm</h2><p className="mt-1 text-sm text-gray-500">Các lượt thi gần nhất</p></div><div className="flex gap-3"><span className="rounded-xl bg-gray-50 px-4 py-2 text-xs text-gray-500">Gần nhất<strong className="mt-1 block text-lg text-gray-900">{summary.sorted.length ? pct(summary.sorted[0]).toFixed(1) : '—'}<span className={`ml-2 text-xs ${delta !== null && delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{delta === null ? '' : `${delta > 0 ? '+' : ''}${delta}`}</span></strong></span><span className="rounded-xl bg-gray-50 px-4 py-2 text-xs text-gray-500">Cao nhất<strong className="mt-1 block text-lg text-gray-900">{summary.best}</strong></span></div></div>{attempts.length ? <div className="mt-4 h-44"><svg viewBox="0 0 600 120" preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Biểu đồ điểm tiến bộ"><polyline points={summary.sorted.slice(0, 12).reverse().map((a, i, arr) => `${i * 600 / Math.max(1, arr.length - 1)},${110 - pct(a) * 1.02}`).join(' ')} fill="none" stroke="var(--track-primary)" strokeWidth="3" vectorEffect="non-scaling-stroke" />{summary.sorted.slice(0, 12).reverse().map((a, i, arr) => <circle key={a.id ?? i} cx={i * 600 / Math.max(1, arr.length - 1)} cy={110 - pct(a) * 1.02} r="4" fill="white" stroke={crimson} strokeWidth="2"/>)}</svg></div> : <p className="py-14 text-center text-sm text-gray-500">Chưa có dữ liệu điểm số.</p>}</article><article className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5 lg:col-span-4"><h2 className="font-bold">Bài thi gần đây</h2><div className="mt-3 divide-y divide-gray-100">{summary.sorted.slice(0, 5).map(a => <div key={a.id ?? `${a.exam_id}-${a.created_at}`} className="flex justify-between gap-3 py-3 text-sm"><span className="truncate">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</span><strong className="text-[#cd1627]">{a.score}</strong></div>)}{!attempts.length && <p className="py-6 text-sm text-gray-500">Hãy hoàn thành bài thi đầu tiên để xem thống kê.</p>}</div><div className="mt-4 flex gap-2 border-t border-gray-100 pt-4"><button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold" onClick={onBack}>Phòng luyện</button><button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold" onClick={onBack}>Sổ tay câu sai</button></div></article>
      </section>
        <section style={{ '--track-primary': EXAM_TRACKS[track].primary, '--track-soft': EXAM_TRACKS[track].soft } as React.CSSProperties} className="mt-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">Kỳ thi {track}</h2><span className="rounded-lg px-2.5 py-1 text-xs font-semibold text-white" style={{ backgroundColor: EXAM_TRACKS[track].primary }}>{track}</span></div><p className="mt-1 text-sm text-slate-600">{EXAM_TRACKS[track].description}</p><div className="mt-2 flex gap-2 text-sm"><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2 text-slate-700">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 86400000))} ngày</span><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2 text-slate-700">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 3600000) % 24)} giờ</span><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2 text-slate-700">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 60000) % 60)} phút</span></div></section>
        <section className="mt-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">Thống kê làm bài ({new Date().getFullYear()})</h2><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{new Date().getFullYear()}</span></div><p className="mt-1 text-sm text-slate-600">{summary.total} lượt thi trong năm qua</p>{days.length ? <div className="mt-3 grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-2" aria-label="Lịch hoạt động thi 365 ngày">{days.map(({ date, count }) => <span key={date.toISOString()} title={`${date.toLocaleDateString('vi-VN')}: ${count} lượt thi`} aria-label={`${date.toLocaleDateString('vi-VN')}: ${count} lượt thi`} className="relative z-10 h-3 w-3 rounded-[3px] transition-all duration-150 hover:scale-125" style={{ backgroundColor: count ? `color-mix(in srgb, var(--track-primary) ${Math.min(25 + count * 20, 100)}%, white)` : '#f1f5f9' }}/>)}</div> : <p className="mt-3 rounded-lg bg-slate-50 px-3 py-5 text-sm text-slate-600">Chưa có hoạt động trong năm qua. Lượt thi hàng ngày sẽ hiện tại đây.</p>}</section>
       <section style={{ '--track-primary': EXAM_TRACKS[track].primary } as React.CSSProperties} className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]"><article className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"><h2 className="font-semibold text-slate-900">Diễn biến điểm số</h2><p className="mt-1 text-sm text-slate-600">7 lượt thi gần nhất</p>{attempts.length ? <div className="mt-3 h-36"><svg viewBox="0 0 600 120" preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Biểu đồ điểm các lượt thi gần nhất"><polyline points={summary.sorted.slice(0, 7).reverse().map((a, i, arr) => `${i * 600 / Math.max(1, arr.length - 1)},${100 - pct(a) * .82}`).join(' ')} fill="none" stroke="var(--track-primary)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />{summary.sorted.slice(0, 7).reverse().map((a, i, arr) => <circle key={a.id ?? i} cx={i * 600 / Math.max(1, arr.length - 1)} cy={100 - pct(a) * .82} r="3.5" fill="white" stroke="var(--track-primary)" strokeWidth="2"><title>{dateLabel(a.created_at)}: {pct(a).toFixed(1)} điểm</title></circle>)}</svg></div> : <p className="rounded-lg bg-slate-50 py-8 text-center text-sm text-slate-600">Chưa có lượt thi. Biểu đồ sẽ xuất hiện sau khi bạn hoàn thành bài thi.</p>}</article>
       <article className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"><h2 className="font-semibold text-slate-900">Bài thi gần đây</h2><div className="mt-3 divide-y divide-slate-100">{summary.sorted.slice(0, 4).map(a => <div key={a.id ?? `${a.exam_id}-${a.created_at}`} className="flex justify-between gap-4 py-2.5 text-sm"><span className="truncate text-slate-700">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</span><strong className="shrink-0 text-slate-900">{a.score}{a.max_score ? `/${a.max_score}` : ''}</strong></div>)}{!attempts.length && <p className="rounded-lg bg-slate-50 px-3 py-5 text-sm text-slate-600">Chưa có bài thi gần đây. Hãy bắt đầu từ Phòng luyện.</p>}</div></article></section>
    </>}
  </PageFrame>;
};

type AttemptFilter = 'all' | 'exam' | 'practice';
export const ExamHistory: React.FC<StudentPageProps> = ({ userId, exams, onBack, onOpenAttempt }) => {
  const { attempts, loading, error } = useAttempts(userId);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AttemptFilter>('all');
  const filtered = attempts.filter(a => {
    const exam = exams.find(e => e.id === a.exam_id);
    const title = exam?.title ?? 'Bài thi';
    const matchesTitle = title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
    const mode = (a.status ?? '').toLowerCase();
    const practice = mode.includes('practice') || mode.includes('luyện');
    return matchesTitle && (filter === 'all' || (filter === 'practice' ? practice : !practice));
  });
  const pills: [AttemptFilter, string][] = [['all', 'Tất cả'], ['exam', 'Thi chính thức'], ['practice', 'Luyện tập']];
  return <PageFrame title="Lịch sử thi" subtitle="Danh sách các lượt thi đã ghi nhận trên tài khoản." onBack={onBack}>
    
   <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {loading ? <p className="p-8 text-center text-[#806d72]">Đang tải lịch sử…</p> : error ? <p role="alert" className="p-6 text-red-700">Không thể tải lịch sử: {error}</p> : <>
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm theo tên bài thi" aria-label="Tìm theo tên bài thi" className="rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-[#cd1627]"/><div className="flex gap-2">{pills.map(([key, label]) => <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key} className={`rounded-full px-3 py-2 text-xs font-semibold ${filter === key ? 'bg-[#cd1627] text-white' : 'bg-gray-100 text-gray-700'}`}>{label}</button>)}</div></div>
        {filtered.length ? <div className="space-y-5 p-4">{Object.entries(filtered.reduce<Record<string, AttemptRecord[]>>((groups, attempt) => { const label = dateLabel(attempt.created_at); (groups[label] ??= []).push(attempt); return groups; }, {})).map(([date, group]) => <section key={date}><h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700"><CalendarDays size={15} className="text-[var(--track-primary)]"/>{date}</h2><div className="overflow-hidden rounded-xl border border-slate-200 divide-y divide-slate-100">{group.map((a, i) => <div key={a.id ?? `${a.exam_id}-${i}`} onClick={() => a.id && onOpenAttempt?.(a.id)} tabIndex={a.id && onOpenAttempt ? 0 : undefined} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && a.id) onOpenAttempt?.(a.id); }} className={`grid gap-2 px-4 py-3 sm:grid-cols-[1.5fr_1fr_1fr_auto] sm:items-center ${a.id && onOpenAttempt ? 'cursor-pointer hover:bg-slate-50 focus:bg-slate-50' : ''}`}><div><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Kỳ thi / Đề thi</span><strong className="text-sm text-slate-800">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</strong></div><div><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Thời gian nộp</span><span className="text-sm text-slate-600">{a.created_at ? new Date(a.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'} · {minutes(a.time_spent_seconds)}</span></div><div><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Số câu đúng</span><strong className="text-sm text-slate-800">{a.correct_count}/{a.total_questions}</strong></div><span className="w-fit rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Hoàn thành</span></div>)}</div></section>)}</div> : <div className="p-12 text-center"><BookOpen className="mx-auto mb-3" color={crimson}/><p className="font-semibold">{attempts.length ? 'Không tìm thấy lượt thi phù hợp' : 'Chưa có lượt thi nào'}</p><p className="mt-1 text-sm text-[#806d72]">{attempts.length ? 'Thử đổi từ khóa hoặc bộ lọc.' : 'Kết quả sẽ xuất hiện tại đây sau khi bạn nộp bài.'}</p></div>}
      </>}
    </section>
  </PageFrame>;
};
