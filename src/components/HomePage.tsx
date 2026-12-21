import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  Compass,
  FileText,
  Flame,
  Layers,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Shield,
  Trophy,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import cardImage2 from '../../image/ảnh 2.png';
import type { TargetGoalPayload, UserProfile } from '../lib/profileService';
import {
  fetchSupporters,
  subscribeSupporters,
  type SupporterRecord,
} from '../lib/supportService';
import type { Exam } from '../types/exam';
import { resolveExamSections } from '../utils/examSections';
import { isMarqueeSupporter } from '../utils/marquee';
import {
  getExamTypeMeta,
  getSubFiltersForExamType,
  MAIN_EXAM_TABS,
  normalizeExamType,
  type ExamTabFilter,
} from '../utils/examTypes';
import { AdmissionCompareModal } from './AdmissionCompareModal';
import { AuthModal } from './AuthModal';
import { CloudBackdrop } from './CloudBackdrop';
import { ExamAccessLobbyModal } from './ExamAccessLobbyModal';
import { ExamModeModal } from './ExamModeModal';
import { LeaderboardModal } from './LeaderboardModal';
import { LegalModal, type LegalTab } from './LegalModal';
import { MistTyper } from './MistTyper';
import { ParabolLogo } from './ParabolLogo';
import { StudentIdLookupModal } from './StudentIdLookupModal';
import { ParticleCanvas } from './ParticleCanvas';
import { RankBadge, XpProgressBar } from './RankBadge';
import { RanksModal } from './RanksModal';
import { SupportModal } from './SupportModal';
import { TargetGoalModal } from './TargetGoalModal';
import { TargetGoalWidget } from './TargetGoalWidget';

interface HomePageProps {
  exams: Exam[];
  loading: boolean;
  fromFallback: boolean;
  user: SupabaseUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  onStartExam: (
    exam: Exam,
    targetSectionId?: string,
    mode?: 'exam' | 'practice',
    isTestMode?: boolean
  ) => void;
  onStartWeakPointPractice?: (virtualExam: Exam) => void;
  onRefresh: () => void;
  onOpenAdmin: () => void;
  onOpenBounty: () => void;
  onOpenWrongBook: () => void;
  onOpenStudentDashboard?: () => void;
  onOpenExamHistory?: () => void;
  onSignOut: () => void;
  onSaveTargetGoal: (goal: TargetGoalPayload) => Promise<void>;
  leaderboardRefreshKey: number;
}

export const HomePage: React.FC<HomePageProps> = ({
  exams,
  loading,
  fromFallback,
  user,
  profile,
  isAdmin,
  isSuperAdmin,
  onStartExam,
  onStartWeakPointPractice,
  onRefresh,
  onOpenAdmin,
  onOpenBounty,
  onOpenWrongBook,
  onOpenStudentDashboard,
  onOpenExamHistory,
  onSignOut,
  onSaveTargetGoal,
  leaderboardRefreshKey,
}) => {
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardInitialTab, setLeaderboardInitialTab] = useState<'xp' | 'exam'>('xp');
  const [leaderboardExam, setLeaderboardExam] = useState<Exam | null>(null);
  const [ranksModalOpen, setRanksModalOpen] = useState(false);
  const [targetGoalOpen, setTargetGoalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [pendingExam, setPendingExam] = useState<Exam | null>(null);
  const [modeSelectExam, setModeSelectExam] = useState<Exam | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [supporters, setSupporters] = useState<SupporterRecord[]>([]);
  const marqueeSupporters = supporters.filter(isMarqueeSupporter);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchSupporters(30).then((res) => {
        if (!cancelled) setSupporters(res.supporters);
      });
    };
    load();
    const unsubscribe = subscribeSupporters(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const [lobbyModalState, setLobbyModalState] = useState<{
    open: boolean;
    lockedExam?: Exam | null;
  }>({ open: false });

  const [selectedExamType, setSelectedExamType] = useState<ExamTabFilter>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyProctored, setOnlyProctored] = useState(false);
  const [onlyMultiSection, setOnlyMultiSection] = useState(false);

  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [idLookupOpen, setIdLookupOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const dynamicSubFilters = useMemo(
    () => getSubFiltersForExamType(selectedExamType),
    [selectedExamType]
  );

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const normalizedType = normalizeExamType(exam.exam_type);
      if (selectedExamType !== 'ALL' && normalizedType !== selectedExamType) {
        return false;
      }
      if (selectedSection !== 'ALL') {
        const secLower = (exam.section ?? '').toLowerCase();
        if (selectedSection === 'Tổng hợp') {
          if (!secLower.includes('tổng hợp') && resolveExamSections(exam).length <= 1) {
            return false;
          }
        } else {
          const keyword = selectedSection.toLowerCase();
          const hasSectionMatch =
            secLower.includes(keyword) ||
            exam.questions.some((q) => q.section.toLowerCase().includes(keyword));
          if (!hasSectionMatch) return false;
        }
      }
      if (onlyProctored && exam.anti_cheat === false) {
        return false;
      }
      if (onlyMultiSection && (exam.continuous_mode || resolveExamSections(exam).length <= 1)) {
        return false;
      }
      if (query) {
        const haystack = `${exam.title} ${exam.description} ${exam.section ?? ''} ${normalizedType}`.toLowerCase();
        return haystack.includes(query);
      }
      return true;
    });
  }, [exams, selectedExamType, selectedSection, searchQuery, onlyProctored, onlyMultiSection]);

  const userAvatar = user?.user_metadata?.avatar_url as string | undefined;
  const userDisplayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email?.split('@')[0] ||
    '';

  const proceedWithExam = (exam: Exam) => {
    if (exam.access_code && exam.access_code.trim().length > 0) {
      setLobbyModalState({ open: true, lockedExam: exam });
      return;
    }
    setModeSelectExam(exam);
  };

  const handleEnterExam = (exam: Exam) => {
    if (user) {
      setAuthNotice(null);
      proceedWithExam(exam);
      return;
    }
    setPendingExam(exam);
    setAuthNotice('Vui lòng đăng nhập tài khoản để làm bài và xem lời giải');
    setAuthModalOpen(true);
  };

  const scrollToSection = (id: string) => {
    setDrawerOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-white dark:bg-[#13090d] text-[#2a161b] dark:text-[#fff2f4]">
      {/* ============================================================
          FLOATING CAPSULE HEADER (LIKE IMAGE 2)
         ============================================================ */}
      <header
        className={`site-header fixed top-0 inset-x-0 z-40 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none ${
          scrolled ? 'is-scrolled' : ''
        }`}
      >
        <div className="pointer-events-auto mx-auto flex h-[54px] sm:h-[58px] max-w-[1500px] items-center justify-between gap-3 rounded-full site-nav-pill pl-4 sm:pl-6 pr-2 sm:pr-2.5">
          {/* Left: Brand + Desktop Navigation */}
          <div className="flex items-center gap-5 lg:gap-7 min-w-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 rounded-full py-1 pr-1 shrink-0 group"
            >
              <ParabolLogo size={26} />
            </a>

            <nav className="hidden min-[1400px]:flex items-center gap-0.5 shrink-0 whitespace-nowrap" aria-label="Điều hướng chính">
              {onOpenStudentDashboard && <button type="button" onClick={onOpenStudentDashboard} className="rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer">Tổng quan</button>}
              {onOpenExamHistory && <button type="button" onClick={onOpenExamHistory} className="rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer">Lịch sử thi</button>}
              <button
                type="button"
                onClick={() => scrollToSection('exam-library')}
                className="rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                Kho đề thi
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaderboardExam(null);
                  setLeaderboardInitialTab('xp');
                  setLeaderboardOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                Bảng xếp hạng
              </button>
              <button
                type="button"
                onClick={() => setRanksModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-crimson shrink-0" />
                Cấp bậc &amp; Danh hiệu
              </button>
              <button
                type="button"
                onClick={onOpenBounty}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 font-medium text-crimson bg-[#fff5f6] hover:bg-[#ffe8ec] transition-all cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-crimson shrink-0" />
                Truy nã câu khó
              </button>
              <button
                type="button"
                onClick={() => setIdLookupOpen(true)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 font-medium text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-crimson shrink-0" />
                Tra ID câu hỏi
              </button>
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-crimson shrink-0" />
                So kè cửa đỗ
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('manifesto')}
                className="rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition-all cursor-pointer"
              >
                Giới thiệu
              </button>
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 font-medium transition-all cursor-pointer ${
                isAdmin || isSuperAdmin
                  ? 'bg-[#ffeff1] text-[#b91c30] hover:bg-[#ffe0e4]'
                  : 'text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-crimson" />
              <span>{isSuperAdmin ? 'Super Admin' : 'Quản trị'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[#fff6f7]/90 pl-1.5 pr-2 py-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setRanksModalOpen(true)}
                  className="flex items-center gap-2 text-left hover:opacity-85 transition-opacity cursor-pointer"
                  title="Xem Hồ sơ Cấp bậc & XP"
                >
                  {userAvatar ? (
                    <img
                      src={userAvatar}
                      alt={userDisplayName}
                      className="w-7 h-7 rounded-full object-cover border border-[var(--line)] shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-crimson text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {(userDisplayName[0] || 'U').toUpperCase()}
                    </div>
                  )}
                  <div className="hidden md:flex flex-col w-[130px] gap-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-[#2a161b] truncate min-w-0">
                        {userDisplayName}
                      </span>
                      <RankBadge xp={profile?.xp ?? 0} compact />
                    </div>
                    <XpProgressBar xp={profile?.xp ?? 0} showLabel={false} />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={onOpenWrongBook}
                  className="rounded-full px-2 py-1 text-xs font-medium text-crimson hover:bg-[#ffeff1] transition-colors cursor-pointer shrink-0"
                  title="Mở Sổ tay câu sai"
                >
                  📕
                </button>
                <button
                  onClick={onSignOut}
                  className="rounded-full p-1.5 text-[#876870] hover:text-crimson hover:bg-[#ffeff1] transition-colors cursor-pointer"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setPendingExam(null);
                  setAuthModalOpen(true);
                }}
                className="btn btn-crimson !py-2.5 !px-4 !text-[13px]"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#ffffff"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span className="hidden sm:inline">Đăng nhập Google</span>
                <span className="sm:hidden">Đăng nhập</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-[1400px]:hidden grid h-9 w-9 place-items-center rounded-full bg-[#fff5f6] border border-[var(--line)] text-[#2a161b] hover:border-crimson/50 transition cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[#261118]/35 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute right-0 top-0 h-full w-[86%] max-w-[360px] bg-white/95 dark:bg-[#190c11]/95 backdrop-blur-2xl px-6 pb-10 pt-5 shadow-2xl border-l border-[var(--line)] flex flex-col">
            <div className="flex items-center justify-between">
              <ParabolLogo size={24} />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-[#fff5f6] dark:hover:bg-white/10 text-[#5e4249] dark:text-[#ebc9cf]"
                aria-label="Đóng menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="mt-7 space-y-1.5 flex-1">
              {onOpenStudentDashboard && <button type="button" onClick={() => { setDrawerOpen(false); onOpenStudentDashboard(); }} className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition">Tổng quan</button>}
              {onOpenExamHistory && <button type="button" onClick={() => { setDrawerOpen(false); onOpenExamHistory(); }} className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition">Lịch sử thi</button>}
              <button
                type="button"
                onClick={() => scrollToSection('exam-library')}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] dark:text-[#ebc9cf] hover:bg-[#fff5f6] dark:hover:bg-white/5 hover:text-crimson transition"
              >
                Kho đề thi
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setLeaderboardExam(null);
                  setLeaderboardInitialTab('xp');
                  setLeaderboardOpen(true);
                }}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] dark:text-[#ebc9cf] hover:bg-[#fff5f6] dark:hover:bg-white/5 hover:text-crimson transition"
              >
                Bảng xếp hạng
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setRanksModalOpen(true);
                }}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] dark:text-[#ebc9cf] hover:bg-[#fff5f6] dark:hover:bg-white/5 hover:text-crimson transition"
              >
                Cấp bậc &amp; Danh hiệu
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenBounty();
                }}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] font-medium text-crimson hover:bg-[#fff5f6] transition flex items-center gap-2"
              >
                <Flame className="w-4 h-4" />
                Truy nã câu khó
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setIdLookupOpen(true);
                }}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] font-medium text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition flex items-center gap-2"
              >
                <Search className="w-4 h-4 text-crimson" />
                Tra ID câu hỏi
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenAdmin();
                }}
                className="w-full text-left rounded-2xl px-3.5 py-3 text-[15px] text-[#5e4249] hover:bg-[#fff5f6] hover:text-crimson transition"
              >
                {isSuperAdmin ? 'Super Admin' : 'Quản trị đề thi'}
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* ============================================================
          HERO — WHITE-ROSE CLOUD ATMOSPHERE + PARTICLES + PILLS
         ============================================================ */}
      <section className="relative overflow-hidden pt-28 pb-16 sm:pt-36 sm:pb-24">
        <CloudBackdrop />
        <ParticleCanvas />

        <div className="relative mx-auto max-w-[1040px] px-4 sm:px-6">
          <div className="mx-auto max-w-[780px] text-center">
            {/* Typing Display Headline with Crimson-Mist Cursor */}
            <h1 className="mx-auto mt-2 max-w-[820px] text-[clamp(2rem,5vw,3.55rem)] font-normal leading-[1.12] tracking-[-0.032em] text-[#2a161b]">
              <MistTyper
                text="Chinh phục mọi kỳ thi tuyển sinh Đại học"
                baseDelay={42}
                jitter={20}
                startDelay={180}
              />
            </h1>

            <p className="mx-auto mt-4 max-w-[600px] text-[13.5px] sm:text-[15px] font-medium tracking-wide text-[#876870] dark:text-[#c49ba3]">
              TSA HUST · HSA ĐHQGHN · V-ACT ĐHQG-HCM · THPT Quốc gia
            </p>

            {/* THREE FROSTED ACTION PILLS */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => scrollToSection('exam-library')}
                className="btn btn-pill !py-2.5 !px-4.5 !text-[13px]"
              >
                <BookOpen className="w-4 h-4 text-crimson" />
                Kho đề thi ({exams.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaderboardExam(null);
                  setLeaderboardInitialTab('xp');
                  setLeaderboardOpen(true);
                }}
                className="btn btn-pill !py-2.5 !px-4.5 !text-[13px]"
              >
                <Trophy className="w-4 h-4 text-amber-500" />
                Bảng xếp hạng
              </button>
              <button
                type="button"
                onClick={() => setRanksModalOpen(true)}
                className="btn btn-pill !py-2.5 !px-4.5 !text-[13px]"
              >
                <Award className="w-4 h-4 text-crimson" />
                Lộ trình Cấp bậc
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          TARGET GOAL MILESTONE & EXAM LIBRARY
         ============================================================ */}
      <main className="flex-1">
        {/* Top Supporters Marquee Ticker (directly below Hero) */}
        {marqueeSupporters.length > 0 && (
          <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 mb-8">
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              className="w-full overflow-hidden rounded-full border border-[#dc263e]/20 bg-gradient-to-r from-[#fff5f7] via-white to-[#fff5f7] py-2 px-4 shadow-2xs hover:border-crimson/40 transition-colors cursor-pointer text-left"
              title="Bấm để xem Bảng Vàng Tiếp Sức & ủng hộ Parabol"
            >
              <div className="animate-parabol-marquee gap-8 text-xs text-[#5e4249]">
                {[...marqueeSupporters, ...marqueeSupporters].map((sup, idx) => (
                  <span
                    key={`${sup.id}-top-${idx}`}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{sup.is_pinned ? '📌' : '🧋'}</span>
                    <strong className="text-[#2a161b]">{sup.display_name}</strong>
                    {sup.badge && (
                      <span className="rounded-full bg-[#ffeff1] border border-[#dc263e]/20 px-2 py-0.5 text-[10px] font-semibold text-crimson">
                        {sup.badge}
                      </span>
                    )}
                    <span className="text-[#876870]">— &quot;{sup.message}&quot;</span>
                  </span>
                ))}
              </div>
            </button>
          </div>
        )}

        {/* Milestone / Target Goal Block (for logged-in users) */}
        {user && (
          <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 mb-10 sm:mb-14">
            <TargetGoalWidget
              userId={user.id}
              profile={profile}
              exams={exams}
              refreshKey={leaderboardRefreshKey}
              onOpenModal={() => setTargetGoalOpen(true)}
              onOpenCompare={() => setCompareModalOpen(true)}
            />
          </div>
        )}

        <section id="exam-library" className="relative mx-auto max-w-[1200px] px-4 sm:px-6 pb-20 sm:pb-28 scroll-mt-24">
          {/* Prominent Exam Type Switcher Tabs */}
          <div className="mb-7 flex flex-wrap items-center gap-2">
            {MAIN_EXAM_TABS.map((tab) => {
              const active = selectedExamType === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    setSelectedExamType(tab.value);
                    setSelectedSection('ALL');
                  }}
                  className={`rounded-full px-4 py-2 text-xs sm:text-[13px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-crimson text-white border-crimson shadow-[0_8px_20px_-8px_rgba(220,38,62,0.55)]'
                      : 'bg-white/90 dark:bg-[#1d0f15] text-[#5e4249] dark:text-[#ebc9cf] border-[var(--line)] hover:border-crimson/40 hover:text-crimson'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span
                  className="h-px w-8"
                  style={{ background: 'linear-gradient(90deg, #dc263e, #f799a6)' }}
                />
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-crimson">
                  Kho đề trực tuyến
                </span>
              </div>
              <h2 className="mt-3 text-[clamp(1.65rem,3.4vw,2.35rem)] font-normal leading-[1.15] tracking-[-0.03em] text-[#2a161b] dark:text-[#fff2f4]">
                Chọn đề thi để bắt đầu
              </h2>
              <p className="mt-2 text-[14.5px] text-[#876870] dark:text-[#c49ba3]">
                Hiển thị{' '}
                <span className="font-mono font-semibold text-crimson">
                  {filteredExams.length}
                </span>{' '}
                đề thi phù hợp trên hệ thống.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {fromFallback && (
                <span className="rounded-full border border-[var(--line)] bg-[#fff5f6] dark:bg-[#241219] px-3 py-1.5 text-xs text-[#5e4249] dark:text-[#fbbac3]">
                  Đề mẫu mặc định
                </span>
              )}
              <button
                onClick={onRefresh}
                disabled={loading}
                className="btn btn-pill btn-sm"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-crimson ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            </div>
          </div>

          {/* Frosted Dynamic Sub-filters */}
          <div
            className="mt-7 inline-flex max-w-full flex-wrap gap-1.5 rounded-3xl sm:rounded-full border border-[var(--line)] bg-[#fff5f6]/85 dark:bg-[#1d0f15]/85 p-1.5 backdrop-blur-md"
            role="tablist"
            aria-label="Lọc theo phân môn"
          >
            {dynamicSubFilters.map((item) => {
              const active = selectedSection === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedSection(item.value)}
                  className={`tab-btn ${active ? 'is-active' : ''}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Compact Search & Quick Filters inside Exam Library */}
          <div className="prompt-box mt-4 rounded-2xl sm:rounded-full px-3.5 py-2 flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="flex items-center gap-2 flex-1 min-w-0 px-1">
              <Search className="w-4 h-4 text-[#876870] dark:text-[#b88c95] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm đề thi TSA, HSA, V-ACT, THPTQG..."
                aria-label="Tìm kiếm đề thi"
                className="w-full bg-transparent text-[13.5px] text-[#2a161b] dark:text-[#fff2f4] placeholder:text-[#876870]/75 dark:placeholder:text-[#b88c95]/70 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="rounded-full p-1 text-[#876870] hover:text-crimson hover:bg-[#ffeff1] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setOnlyProctored((v) => !v)}
                className={`mode-pill !py-1.5 !px-3 !text-[12px] ${onlyProctored ? 'is-active' : ''}`}
                aria-pressed={onlyProctored}
              >
                <Shield className="w-3 h-3" />
                Giám sát nghiêm túc
              </button>
              <button
                type="button"
                onClick={() => setOnlyMultiSection((v) => !v)}
                className={`mode-pill !py-1.5 !px-3 !text-[12px] ${onlyMultiSection ? 'is-active' : ''}`}
                aria-pressed={onlyMultiSection}
              >
                <Layers className="w-3 h-3" />
                Nhiều phần thi
              </button>
            </div>
          </div>

          {/* Exam Cards Grid */}
          <div className="mt-7">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="glass-card h-52 rounded-[24px] p-6 animate-pulse flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="h-5 w-28 bg-[#f4d5da]/70 dark:bg-white/10 rounded-full" />
                      <div className="h-6 w-3/4 bg-[#f4d5da]/70 dark:bg-white/10 rounded-lg" />
                    </div>
                    <div className="h-10 w-full bg-[#f4d5da]/60 dark:bg-white/10 rounded-full" />
                  </div>
                ))}
              </div>
            ) : filteredExams.length === 0 ? (
              <div className="glass-card rounded-[26px] p-12 text-center">
                <p className="text-sm font-medium text-[#2a161b] dark:text-[#fff2f4]">
                  Không tìm thấy đề thi phù hợp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSection('ALL');
                    setSearchQuery('');
                    setOnlyProctored(false);
                    setOnlyMultiSection(false);
                  }}
                  className="btn btn-pill btn-sm mt-4"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredExams.map((exam) => {
                  const typeMeta = getExamTypeMeta(normalizeExamType(exam.exam_type));
                  const resolvedSecs = resolveExamSections(exam);
                  const sectionsCount = resolvedSecs.length;
                  const isSequentialMulti = !exam.continuous_mode && sectionsCount > 1;
                  return (
                    <article
                      key={exam.id}
                      className="aura-border lift-card glass-card group rounded-[24px] p-6 flex flex-col justify-between gap-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.shortLabel}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-[var(--line)] bg-white/85 dark:bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-[#5e4249] dark:text-[#ebc9cf] truncate">
                              {exam.section || 'Tổng hợp'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-[#876870] dark:text-[#c49ba3] shrink-0 font-mono">
                            <span className="inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-crimson" />
                              {exam.questions.length} câu
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-crimson" />
                              {exam.duration_minutes}p
                            </span>
                          </div>
                        </div>

                        <h3 className="text-[17px] font-medium text-[#2a161b] dark:text-[#fff2f4] leading-snug line-clamp-2 group-hover:text-crimson transition-colors">
                          {exam.title}
                        </h3>

                        {exam.description && (
                          <p className="mt-1.5 text-[13px] text-[#876870] dark:text-[#c49ba3] line-clamp-2 leading-relaxed">
                            {exam.description}
                          </p>
                        )}

                        <div className="mt-3.5 flex flex-wrap items-center gap-2">
                          {Boolean(exam.access_code) && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              🔒 Ca thi có mã
                            </span>
                          )}
                          {exam.anti_cheat !== false && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dc263e]/20 bg-[#ffeff1]/85 dark:bg-[#dc263e]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#b91c30] dark:text-[#fbbac3]">
                              <Shield className="w-3 h-3 text-crimson" />
                              Giám sát 5 lớp
                            </span>
                          )}
                          {isSequentialMulti ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-white/80 dark:bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-[#5e4249] dark:text-[#ebc9cf]">
                              <Layers className="w-3 h-3 text-roseAccent" />
                              {sectionsCount} phần thi nối tiếp
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 dark:border-teal-800/50 bg-teal-50/80 dark:bg-teal-950/30 px-2.5 py-0.5 text-[11px] font-medium text-teal-800 dark:text-teal-300">
                              <Layers className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                              Làm liền mạch {exam.questions.length} câu
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-4 border-t border-[var(--line)]">
                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardExam(exam);
                            setLeaderboardInitialTab('exam');
                            setLeaderboardOpen(true);
                          }}
                          className="btn btn-pill btn-sm"
                        >
                          <Trophy className="w-3.5 h-3.5 text-amber-500" />
                          Bảng xếp hạng
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEnterExam(exam)}
                          className="btn btn-crimson btn-sm flex-1"
                        >
                          Vào thi ngay
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ============================================================
            SUPPORTERS HONOR WALL (BẢNG VÀNG TIẾP SỨC)
           ============================================================ */}
        {supporters.length > 0 && (
          <section
            id="supporters-wall"
            className="relative mx-auto max-w-[1200px] px-4 sm:px-6 pb-16 sm:pb-20"
          >
            <div className="glass-card rounded-[26px] p-6 sm:p-8 border border-[#dc263e]/20 bg-gradient-to-br from-[#fff7f8]/95 via-white to-[#fff5f6]/95 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-crimson">
                    Cộng đồng đồng hành
                  </div>
                  <h2 className="text-lg sm:text-xl font-semibold text-[#2a161b] dark:text-white mt-0.5">
                    💛 Bảng Vàng Tiếp Sức Parabol
                  </h2>
                  <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                    Cảm ơn các sĩ tử &amp; bạn bè đã tiếp sức server và kho đề thi miễn phí
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSupportModalOpen(true)}
                  className="btn btn-crimson btn-sm shrink-0"
                >
                  🧋 Tiếp sức Parabol
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {supporters.slice(0, 9).map((sup) => (
                  <div
                    key={sup.id}
                    className={`rounded-2xl border p-4 space-y-1.5 transition-all ${
                      sup.is_pinned
                        ? 'border-amber-300 bg-amber-50/65 shadow-2xs'
                        : 'border-[var(--line)] bg-white/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sup.is_pinned && <span title="Được ghim">📌</span>}
                      <span className="text-sm font-bold text-[#2a161b] truncate">
                        {sup.display_name}
                      </span>
                      {sup.badge && (
                        <span className="rounded-full bg-[#ffeff1] border border-[#dc263e]/20 px-2 py-0.5 text-[10px] font-semibold text-crimson">
                          {sup.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5e4249] leading-relaxed line-clamp-2">
                      &quot;{sup.message}&quot;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            SHOWCASE SPLIT — OPEN EDITORIAL ELEMENTS + FULL-BLEED CARD 2
           ============================================================ */}
        <section className="relative mx-auto max-w-[1200px] px-4 sm:px-6 pb-20 sm:pb-28">
          <div className="grid gap-10 lg:gap-12 lg:grid-cols-2 items-center">
            {/* Left Side: Unboxed Open Elements (giống ảnh 2) */}
            <div className="flex flex-col items-start py-2 lg:pr-4">
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.18em] text-crimson">
                Miễn phí cho mọi thí sinh
              </span>

              <h3 className="mt-3 text-[clamp(1.75rem,3.4vw,2.45rem)] font-semibold leading-[1.15] tracking-[-0.025em] text-[#2a161b]">
                Luyện tập &amp;{' '}
                <span className="text-crimson">Tích lũy XP</span>
              </h3>

              <p className="mt-4 max-w-[460px] text-[15px] leading-relaxed text-[#5e4249]">
                Chinh phục bảng vàng với hệ thống 6 cấp bậc hội tụ từ Khởi điểm đến Huyền thoại Parabol.
              </p>

              <ul className="mt-6 space-y-3.5 text-[14px] text-[#3b2229]">
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#dc263e]/20 bg-[#ffeff1] text-crimson">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  Hiển thị công thức Toán &amp; Khoa học bằng LaTeX sắc nét
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#dc263e]/20 bg-[#ffeff1] text-crimson">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  Đầy đủ 4 dạng câu hỏi: Trắc nghiệm, Đúng/Sai, Kéo thả, Điền số
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#dc263e]/20 bg-[#ffeff1] text-crimson">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  Chấm điểm tự động chuẩn từng kỳ thi kèm lời giải chi tiết ngay sau khi nộp bài
                </li>
              </ul>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => setRanksModalOpen(true)}
                  className="btn btn-crimson"
                >
                  Xem lộ trình Cấp bậc
                </button>
              </div>
            </div>

            {/* Card 2: Full-Bleed Ảnh 2 + Chữ trắng nổi trực tiếp trên ảnh + Hiệu ứng đổi bóng */}
            <div className="card-shadow-shift group relative flex flex-col justify-between overflow-hidden rounded-[26px] sm:rounded-[32px] border border-[var(--line)] bg-wine p-7 sm:p-10 min-h-[380px] sm:min-h-[410px] text-white">
              <img
                src={cardImage2}
                alt="Tòa nhà C1 Đại học Bách khoa Hà Nội"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_26%] transition-transform duration-700 group-hover:scale-[1.04]"
              />

              <div className="relative z-10 flex flex-1 flex-col justify-center">
                <h3 className="text-[clamp(1.45rem,2.8vw,2rem)] font-medium leading-[1.15] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
                  Mô phỏng áp lực thi thật
                </h3>
                <p className="mt-3 max-w-[420px] text-[14.5px] leading-relaxed text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
                  Môi trường làm bài tập trung tuyệt đối, chia đôi khung ngữ liệu kéo giãn linh hoạt và máy tính cầm tay tích hợp.
                </p>

                <ul className="mt-6 space-y-2.5 text-[13.5px] text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)]">
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#ff8fa0] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]" />
                    Đồng hồ đếm ngược độc lập cho từng phần thi nối tiếp
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#ff8fa0] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]" />
                    Phòng chống gian lận 5 lớp &amp; khóa sao chép khi thi nghiêm túc
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#ff8fa0] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]" />
                    Hỗ trợ phím tắt chuyển câu nhanh &amp; đánh dấu xem lại
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            MANIFESTO SECTION WITH MISTTYPER + GRID MIST
           ============================================================ */}
        <section id="manifesto" className="relative overflow-hidden py-20 sm:py-28 scroll-mt-20">
          <div className="grid-mist pointer-events-none absolute inset-0" />
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[320px] w-[580px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-45 blur-[110px]"
            style={{
              background: 'radial-gradient(circle, rgba(244, 140, 154, 0.45) 0%, rgba(255,255,255,0) 72%)',
            }}
          />

          <div className="relative mx-auto max-w-[980px] px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span
                className="h-px w-8"
                style={{ background: 'linear-gradient(90deg, #dc263e, #f799a6)' }}
              />
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-crimson">
                Tầm nhìn Parabol
              </span>
            </div>

            <h2 className="mt-6 text-[clamp(1.5rem,3.6vw,2.65rem)] font-normal leading-[1.24] tracking-[-0.028em] text-[#2a161b] dark:text-[#fff2f4]">
              <MistTyper
                text="Parabol là không gian luyện thi thế hệ mới — giúp mọi sĩ tử rèn luyện tư duy sắc bén và tự tin bước vào phòng thi."
                baseDelay={24}
                jitter={14}
                startDelay={160}
                startOnVisible
              />
            </h2>

            <p className="mt-6 text-[12px] text-[#876870]">
              Phùng Huy · 2026
            </p>
          </div>
        </section>
      </main>

      {/* ============================================================
          FOOTER WITH OVERSIZED TRANSLUCENT WATERMARK
         ============================================================ */}
      <footer className="relative overflow-hidden border-t border-[var(--line)] bg-gradient-to-b from-white to-[#fff5f6] dark:from-[#13090d] dark:to-[#0d0508] px-4 pt-14 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-10 pb-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
            <div>
              <ParabolLogo size={28} />
              <p className="mt-3.5 max-w-[320px] text-[13px] leading-relaxed text-[#876870] dark:text-[#b88c95]">
                Nền tảng luyện thi trực tuyến đa kỳ thi — TSA · HSA · V-ACT · THPT Quốc gia.
              </p>
            </div>

            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#876870] dark:text-[#b88c95]">
                Các kỳ thi hỗ trợ
              </h4>
              <ul className="mt-3.5 space-y-2 text-[13px] text-[#5e4249] dark:text-[#ebc9cf]">
                {[
                  { value: 'TSA' as ExamTabFilter, label: 'Đánh giá tư duy (TSA)' },
                  { value: 'HSA' as ExamTabFilter, label: 'Đánh giá năng lực HN (HSA)' },
                  { value: 'VACT' as ExamTabFilter, label: 'Đánh giá năng lực HCM (V-ACT)' },
                  { value: 'THPTQG' as ExamTabFilter, label: 'Tốt nghiệp THPT (THPTQG)' },
                ].map((item) => (
                  <li key={item.value}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamType(item.value);
                        setSelectedSection('ALL');
                        scrollToSection('exam-library');
                      }}
                      className="transition hover:text-crimson cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#876870] dark:text-[#b88c95]">
                Tính năng
              </h4>
              <ul className="mt-3.5 space-y-2 text-[13px] text-[#5e4249] dark:text-[#ebc9cf]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaderboardExam(null);
                      setLeaderboardInitialTab('xp');
                      setLeaderboardOpen(true);
                    }}
                    className="transition hover:text-crimson cursor-pointer"
                  >
                    Bảng xếp hạng XP
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setRanksModalOpen(true)}
                    className="transition hover:text-crimson cursor-pointer"
                  >
                    Lộ trình 6 Cấp bậc
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="transition hover:text-crimson cursor-pointer"
                  >
                    Quản trị kho đề
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="transition hover:text-crimson cursor-pointer"
                  >
                    🧋 Tiếp sức server &amp; đề thi
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="select-none pt-1" aria-hidden="true">
            <div className="footer-display text-center text-[clamp(3.6rem,18vw,14rem)] font-normal">
              Parabol
            </div>
          </div>

          {marqueeSupporters.length > 0 && (
            <div className="mb-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-[#fff9fa] py-2 px-3">
              <button
                type="button"
                onClick={() => setSupportModalOpen(true)}
                className="w-full text-left overflow-hidden cursor-pointer"
                title="Xem Bảng Vàng Tiếp Sức Parabol"
              >
                <div className="animate-parabol-marquee gap-8 text-xs text-[#5e4249]">
                  {[...marqueeSupporters, ...marqueeSupporters].map((sup, idx) => (
                    <span
                      key={`${sup.id}-footer-${idx}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>{sup.is_pinned ? '📌' : '🧋'}</span>
                      <strong className="text-[#2a161b]">{sup.display_name}</strong>
                      {sup.badge && (
                        <span className="rounded-full bg-[#ffeff1] border border-[#dc263e]/20 px-2 py-0.5 text-[10px] font-semibold text-crimson">
                          {sup.badge}
                        </span>
                      )}
                      <span className="text-[#876870]">— &quot;{sup.message}&quot;</span>
                    </span>
                  ))}
                </div>
              </button>
            </div>
          )}

          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--line)] py-6 sm:flex-row">
            <p className="text-[11.5px] text-[#876870] dark:text-[#b88c95]">
              © 2026 Parabol — Nền tảng luyện thi đánh giá năng lực &amp; tư duy trực tuyến.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] text-[#876870] dark:text-[#b88c95]">
              <button
                type="button"
                onClick={() => setLegalTab('terms')}
                className="transition hover:text-crimson hover:underline cursor-pointer"
              >
                Điều khoản sử dụng
              </button>
              <button
                type="button"
                onClick={() => setLegalTab('privacy')}
                className="transition hover:text-crimson hover:underline cursor-pointer"
              >
                Chính sách bảo mật
              </button>
              <button
                type="button"
                onClick={() => setLegalTab('disclaimer')}
                className="transition hover:text-crimson hover:underline cursor-pointer"
              >
                Miễn trừ trách nhiệm
              </button>
              <span className="font-mono text-[11px] opacity-80">
                Crimson Mist Edition
              </span>
            </div>
          </div>
        </div>
      </footer>

      <LeaderboardModal
        isOpen={leaderboardOpen}
        exams={exams}
        initialExam={leaderboardExam}
        initialTab={leaderboardInitialTab}
        currentUserId={user?.id}
        refreshKey={leaderboardRefreshKey}
        onClose={() => setLeaderboardOpen(false)}
      />

      <RanksModal
        isOpen={ranksModalOpen}
        user={user}
        profile={profile}
        exams={exams}
        refreshKey={leaderboardRefreshKey}
        onClose={() => setRanksModalOpen(false)}
        onOpenAuth={() => {
          setPendingExam(null);
          setAuthModalOpen(true);
        }}
        onOpenGoalModal={() => {
          setRanksModalOpen(false);
          setTargetGoalOpen(true);
        }}
        onSaveGoal={onSaveTargetGoal}
        onOpenWrongBook={onOpenWrongBook}
        onStartWeakPointPractice={onStartWeakPointPractice}
      />

      <TargetGoalModal
        isOpen={targetGoalOpen}
        profile={profile}
        onClose={() => setTargetGoalOpen(false)}
        onSave={onSaveTargetGoal}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthNotice(null);
          setPendingExam(null);
        }}
        pendingExamTitle={pendingExam?.title}
        notice={authNotice}
      />

      <ExamModeModal
        exam={modeSelectExam}
        canTestMode={isAdmin || isSuperAdmin}
        onClose={() => setModeSelectExam(null)}
        onStartFullExam={(ex, mode) => {
          setModeSelectExam(null);
          onStartExam(ex, undefined, mode, false);
        }}
        onStartSection={(ex, sectionId, mode) => {
          setModeSelectExam(null);
          onStartExam(ex, sectionId, mode, false);
        }}
        onStartTestMode={(ex) => {
          setModeSelectExam(null);
          onStartExam(ex, undefined, 'exam', true);
        }}
      />

      <ExamAccessLobbyModal
        isOpen={lobbyModalState.open}
        lockedExam={lobbyModalState.lockedExam}
        exams={exams}
        studentName={userDisplayName}
        studentEmail={user?.email}
        userId={user?.id}
        canBypassCode={isAdmin || isSuperAdmin}
        onClose={() => setLobbyModalState({ open: false })}
        onStartExam={(ex) => {
          setLobbyModalState({ open: false });
          setModeSelectExam(ex);
        }}
        onTestBypass={(ex) => {
          setLobbyModalState({ open: false });
          onStartExam(ex, undefined, 'exam', true);
        }}
      />

      <SupportModal
        isOpen={supportModalOpen}
        studentName={userDisplayName}
        onClose={() => setSupportModalOpen(false)}
      />

      <LegalModal
        isOpen={legalTab !== null}
        initialTab={legalTab ?? 'terms'}
        onClose={() => setLegalTab(null)}
      />

      <AdmissionCompareModal
        isOpen={compareModalOpen}
        userId={user?.id}
        profile={profile}
        exams={exams}
        onClose={() => setCompareModalOpen(false)}
        onSetAsGoal={onSaveTargetGoal}
        onRequireAuth={(notice) => {
          setCompareModalOpen(false);
          setAuthNotice(notice);
          setAuthModalOpen(true);
        }}
      />

      <StudentIdLookupModal
        isOpen={idLookupOpen}
        onClose={() => setIdLookupOpen(false)}
        exams={exams}
      />
    </div>
  );
};
