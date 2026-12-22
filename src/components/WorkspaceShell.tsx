import React, { useState } from 'react';
import { Activity, BookOpen, ChartNoAxesCombined, ClipboardList, Menu, PanelLeftClose, PanelLeftOpen, Shield, Trophy, X } from 'lucide-react';
import { ParabolLogo } from './ParabolLogo';
import { EXAM_TRACKS, type ExamTrackId } from '../constants/examTracks';

export type WorkspacePage = 'dashboard' | 'practice' | 'history' | 'notebook' | 'leaderboard' | 'admin';
const entries: Array<{ id: WorkspacePage; label: string; Icon: typeof Activity }> = [
  { id: 'dashboard', label: 'Tổng quan', Icon: ChartNoAxesCombined },
  { id: 'practice', label: 'Phòng luyện TSA', Icon: BookOpen },
  { id: 'history', label: 'Lịch sử thi', Icon: ClipboardList },
  { id: 'notebook', label: 'Sổ tay câu sai', Icon: Activity },
  { id: 'leaderboard', label: 'Bảng xếp hạng', Icon: Trophy },
  { id: 'admin', label: 'Quản trị', Icon: Shield },
];

export const WorkspaceShell: React.FC<{
  page: WorkspacePage; title: string; userName: string; avatarUrl?: string | null;
  xp?: number; isAdmin?: boolean; onNavigate: (page: WorkspacePage) => void;
  track: ExamTrackId; onTrackChange: (track: ExamTrackId) => void;
  onHome: () => void; onSignOut: () => void; children: React.ReactNode;
}> = ({ page, title, userName, avatarUrl, xp, track, onTrackChange, isAdmin, onNavigate, onHome, onSignOut, children }) => {
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const nav = (mobile = false) => <nav className="space-y-1" aria-label="Không gian học tập">{entries.filter((entry) => entry.id !== 'admin' || isAdmin).map(({ id, label, Icon }) => <button key={id} title={label} onClick={() => { setDrawer(false); onNavigate(id); }} className={`relative z-10 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-all duration-150 ${page === id ? 'border-r-2 border-[var(--track-primary)] bg-[var(--track-soft)] font-semibold text-[var(--track-primary)]' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'} ${mobile ? 'min-h-11' : ''}`}><Icon size={18}/><span className={collapsed && !mobile ? 'hidden' : ''}>{label}</span></button>)}</nav>;
  const theme = EXAM_TRACKS[track];
   return <div style={{ '--track-primary': theme.primary, '--track-hover': theme.hover, '--track-soft': theme.soft } as React.CSSProperties} className="min-h-screen bg-[#f8f9fb] text-gray-900">
     <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-gray-200 bg-white px-3 py-5 transition-all duration-200 lg:flex ${collapsed ? 'w-16' : 'w-56 px-4'}`}><button className="mb-8 px-2 text-left" onClick={onHome}><ParabolLogo size={28} showText={!collapsed}/></button>{nav()}<div className="mt-auto border-t border-gray-100 pt-4"><button onClick={onSignOut} title="Đăng xuất" className="relative z-10 w-full rounded-lg px-3 py-2 text-left text-sm text-gray-500 hover:bg-gray-50 transition-all duration-150">{collapsed ? '↗' : 'Đăng xuất'}</button></div></aside>
     <header className={`sticky top-0 z-20 flex h-12 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 transition-all duration-200 ${collapsed ? 'lg:ml-16' : 'lg:ml-56'}`}><div className="flex items-center gap-3"><button className="relative z-10 hidden h-9 w-9 place-items-center rounded-lg border border-gray-200 lg:grid" aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} onClick={() => setCollapsed((value) => !value)}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button><button className="relative z-10 grid h-10 w-10 place-items-center rounded-lg border border-gray-200 lg:hidden" aria-label="Mở điều hướng" onClick={() => setDrawer(true)}><Menu size={18}/></button><span className="text-sm text-gray-500">Không gian học tập</span><span className="text-gray-300">/</span><strong className="text-sm">{title}</strong></div><div className="flex items-center gap-3"><select aria-label="Chọn kỳ thi" value={track} onChange={(event) => onTrackChange(event.target.value as ExamTrackId)} className="relative z-10 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold"><option value="TSA">TSA</option><option value="HSA">HSA</option><option value="V-ACT">V-ACT</option><option value="THPT">THPT</option></select>{typeof xp === 'number' && <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold">{xp.toLocaleString('vi-VN')} XP</span>}<button className="relative z-10 flex items-center gap-2 rounded-full p-1 hover:bg-gray-50 transition-all duration-150" onClick={onSignOut} title="Đăng xuất">{avatarUrl ? <img src={avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover"/> : <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--track-primary)] text-sm font-bold text-white">{userName[0]?.toUpperCase() ?? 'T'}</span>}<span className="hidden max-w-36 truncate text-sm font-medium sm:block">{userName}</span></button></div></header>
     <main key={page} className={`min-h-[calc(100vh-3rem)] animate-view-enter transition-all duration-200 ${collapsed ? 'lg:ml-16' : 'lg:ml-56'}`}>{children}</main>
    {drawer && <div className="fixed inset-0 z-50 animate-backdrop-enter lg:hidden"><button className="absolute inset-0 bg-gray-900/30" aria-label="Đóng menu" onClick={() => setDrawer(false)}/><aside className="animate-modal-enter absolute inset-y-0 left-0 w-72 bg-white p-5 shadow-xl"><div className="mb-8 flex items-center justify-between"><ParabolLogo size={28}/><button className="grid h-10 w-10 place-items-center rounded-lg transition-all duration-150 hover:bg-gray-100" aria-label="Đóng điều hướng" onClick={() => setDrawer(false)}><X size={18}/></button></div>{nav(true)}</aside></div>}
  </div>;
};
