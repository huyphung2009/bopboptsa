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
    {onBack && <button onClick={onBack} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#746166] hover:text-[#cd1627]"><ArrowLeft size={16}/> Về trang chủ</button>}
    <header className="mb-4 rounded-2xl bg-gradient-to-r from-[var(--track-primary,#b91423)] to-[var(--track-hover,#cd1627)] p-4 text-white sm:p-5"><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1><p className="mt-1 text-sm text-white/80">{subtitle}</p></header>{children}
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
  const days = Array.from({ length: 365 }, (_, i) => { const date = new Date(summary.start); date.setDate(date.getDate() + i); const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`; return { date, count: summary.counts.get(key) ?? 0 }; });
  return <PageFrame title="Tổng quan học tập" subtitle="Theo dõi tiến độ và kết quả luyện thi của bạn." onBack={onBack}>
    {loading ? <ParabolLoader/> : error ? <p role="alert" className="rounded-2xl border border-red-200 bg-white p-5 text-red-700">Không thể tải dữ liệu: {error}</p> : <>
      <section className="grid gap-4 lg:grid-cols-12">
        <article className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5 lg:col-span-8"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Tiến bộ điểm</h2><p className="mt-1 text-sm text-gray-500">Các lượt thi gần nhất</p></div><div className="flex gap-3"><span className="rounded-xl bg-gray-50 px-4 py-2 text-xs text-gray-500">Gần nhất<strong className="mt-1 block text-lg text-gray-900">{summary.sorted.length ? pct(summary.sorted[0]).toFixed(1) : '—'}<span className={`ml-2 text-xs ${delta !== null && delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{delta === null ? '' : `${delta > 0 ? '+' : ''}${delta}`}</span></strong></span><span className="rounded-xl bg-gray-50 px-4 py-2 text-xs text-gray-500">Cao nhất<strong className="mt-1 block text-lg text-gray-900">{summary.best}</strong></span></div></div>{attempts.length ? <div className="mt-4 h-44"><svg viewBox="0 0 600 120" preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Biểu đồ điểm tiến bộ"><polyline points={summary.sorted.slice(0, 12).reverse().map((a, i, arr) => `${i * 600 / Math.max(1, arr.length - 1)},${110 - pct(a) * 1.02}`).join(' ')} fill="none" stroke={crimson} strokeWidth="3" vectorEffect="non-scaling-stroke" />{summary.sorted.slice(0, 12).reverse().map((a, i, arr) => <circle key={a.id ?? i} cx={i * 600 / Math.max(1, arr.length - 1)} cy={110 - pct(a) * 1.02} r="4" fill="white" stroke={crimson} strokeWidth="2"/>)}</svg></div> : <p className="py-14 text-center text-sm text-gray-500">Chưa có dữ liệu điểm số.</p>}</article><article className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5 lg:col-span-4"><h2 className="font-bold">Bài thi gần đây</h2><div className="mt-3 divide-y divide-gray-100">{summary.sorted.slice(0, 5).map(a => <div key={a.id ?? `${a.exam_id}-${a.created_at}`} className="flex justify-between gap-3 py-3 text-sm"><span className="truncate">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</span><strong className="text-[#cd1627]">{a.score}</strong></div>)}{!attempts.length && <p className="py-6 text-sm text-gray-500">Hãy hoàn thành bài thi đầu tiên để xem thống kê.</p>}</div><div className="mt-4 flex gap-2 border-t border-gray-100 pt-4"><button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold" onClick={onBack}>Phòng luyện</button><button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold" onClick={onBack}>Sổ tay câu sai</button></div></article>
      </section>
        <section style={{ '--track-primary': EXAM_TRACKS[track].primary, '--track-soft': EXAM_TRACKS[track].soft } as React.CSSProperties} className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5"><div className="flex items-center justify-between"><h2 className="font-bold">Kỳ thi {track}</h2><span className="rounded-full bg-[var(--track-primary)] px-3 py-1 text-xs font-bold text-white">{track}</span></div><p className="mt-1 text-sm text-gray-500">{EXAM_TRACKS[track].description}</p><div className="mt-2 flex gap-3 text-sm"><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 86400000))} ngày</span><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 3600000) % 24)} giờ</span><span className="rounded-lg bg-[var(--track-soft)] px-3 py-2">{Math.max(0, Math.floor((new Date(EXAM_TRACKS[track].targetDate).getTime() - Date.now()) / 60000) % 60)} phút</span></div></section>
       <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-150 hover:border-gray-300 hover:shadow-sm sm:p-5"><div className="flex items-center justify-between"><h2 className="font-bold">Thống kê làm bài ({new Date().getFullYear()})</h2><span className="rounded-full bg-[var(--track-primary)] px-3 py-1 text-xs font-bold text-white">{new Date().getFullYear()}</span></div><p className="mt-1 text-sm text-gray-500">{summary.total} lượt thi trong năm qua</p><div className="mt-4 grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-2" aria-label="Lịch hoạt động thi 365 ngày">{days.map(({ date, count }) => <span key={date.toISOString()} title={`${date.toLocaleDateString('vi-VN')}: ${count} lượt thi`} aria-label={`${date.toLocaleDateString('vi-VN')}: ${count} lượt thi`} className="relative z-10 h-3 w-3 rounded-[3px] transition-all duration-150 hover:scale-125" style={{ backgroundColor: count ? `color-mix(in srgb, var(--track-primary) ${Math.min(25 + count * 20, 100)}%, white)` : '#f3f4f6' }}/>)}</div></section>
      <section className="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]"><article className="rounded-2xl border border-[#f1dfe2] bg-white p-6"><h2 className="font-bold">Diễn biến điểm số</h2><p className="mt-1 text-sm text-[#806d72]">7 lượt thi gần nhất</p>{attempts.length ? <div className="mt-6 h-44"><svg viewBox="0 0 600 120" preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Biểu đồ điểm các lượt thi gần nhất"><polyline points={summary.sorted.slice(0, 7).reverse().map((a, i, arr) => `${i * 600 / Math.max(1, arr.length - 1)},${100 - pct(a) * .82}`).join(' ')} fill="none" stroke={crimson} strokeWidth="3" vectorEffect="non-scaling-stroke" />{summary.sorted.slice(0, 7).reverse().map((a, i, arr) => <circle key={a.id ?? i} cx={i * 600 / Math.max(1, arr.length - 1)} cy={100 - pct(a) * .82} r="4" fill={crimson}/>)}</svg></div> : <p className="py-14 text-center text-sm text-[#806d72]">Chưa có dữ liệu điểm số.</p>}</article>
      <article className="rounded-2xl border border-[#f1dfe2] bg-white p-6"><h2 className="font-bold">Bài thi gần đây</h2><div className="mt-4 divide-y divide-[#f3e7e9]">{summary.sorted.slice(0, 4).map(a => <div key={a.id ?? `${a.exam_id}-${a.created_at}`} className="flex justify-between gap-4 py-3 text-sm"><span className="truncate">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</span><strong className="shrink-0 text-[#cd1627]">{a.score}{a.max_score ? `/${a.max_score}` : ''}</strong></div>)}{!attempts.length && <p className="py-8 text-sm text-[#806d72]">Hãy hoàn thành bài thi đầu tiên để xem thống kê.</p>}</div></article></section>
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
    <header className="mb-4 rounded-2xl bg-gradient-to-r from-[var(--track-primary,#b91423)] to-[var(--track-hover,#cd1627)] p-4 text-white sm:p-5"><h1 className="text-xl font-bold">Chào bạn!</h1><p className="mt-1 text-sm text-white/80">Xem lại các bài đã làm và giữ nhịp luyện mỗi ngày.</p></header>
   <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {loading ? <p className="p-8 text-center text-[#806d72]">Đang tải lịch sử…</p> : error ? <p role="alert" className="p-6 text-red-700">Không thể tải lịch sử: {error}</p> : <>
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm theo tên bài thi" aria-label="Tìm theo tên bài thi" className="rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-[#cd1627]"/><div className="flex gap-2">{pills.map(([key, label]) => <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key} className={`rounded-full px-3 py-2 text-xs font-semibold ${filter === key ? 'bg-[#cd1627] text-white' : 'bg-gray-100 text-gray-700'}`}>{label}</button>)}</div></div>
        {filtered.length ? <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-[#fff1f3] text-[#694b51]"><tr>{['Bài thi','Ngày thi','Điểm','Số câu đúng','Thời gian'].map(x => <th key={x} className="px-5 py-4 font-semibold">{x}</th>)}</tr></thead><tbody className="divide-y divide-[#f3e7e9]">{filtered.map((a, i) => <tr key={a.id ?? `${a.exam_id}-${i}`} onClick={() => a.id && onOpenAttempt?.(a.id)} tabIndex={a.id && onOpenAttempt ? 0 : undefined} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && a.id) onOpenAttempt?.(a.id); }} className={a.id && onOpenAttempt ? 'cursor-pointer hover:bg-[#fffafb] focus:bg-[#fffafb]' : ''}><td className="px-5 py-4 font-medium">{exams.find(e => e.id === a.exam_id)?.title ?? 'Bài thi'}</td><td className="px-5 py-4"><span className="inline-flex items-center gap-2"><CalendarDays size={15} color={crimson}/>{dateLabel(a.created_at)}</span></td><td className="px-5 py-4 font-bold text-[#cd1627]">{a.score}{a.max_score ? `/${a.max_score}` : ''}</td><td className="px-5 py-4">{a.correct_count}/{a.total_questions}</td><td className="px-5 py-4">{minutes(a.time_spent_seconds)}</td></tr>)}</tbody></table></div> : <div className="p-12 text-center"><BookOpen className="mx-auto mb-3" color={crimson}/><p className="font-semibold">{attempts.length ? 'Không tìm thấy lượt thi phù hợp' : 'Chưa có lượt thi nào'}</p><p className="mt-1 text-sm text-[#806d72]">{attempts.length ? 'Thử đổi từ khóa hoặc bộ lọc.' : 'Kết quả sẽ xuất hiện tại đây sau khi bạn nộp bài.'}</p></div>}
      </>}
    </section>
  </PageFrame>;
};
