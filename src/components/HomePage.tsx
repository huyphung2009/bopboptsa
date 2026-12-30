import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  ArrowRight,
  Award,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Flame,
  History,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Shield,
  Trophy,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import cardImage2 from '../../image/ảnh 2.png';
import { EXAM_GUIDES, type ExamGuide } from '../data/examGuides';
import type { TargetGoalPayload, UserProfile } from '../lib/profileService';
import {
  fetchSupporters,
  subscribeSupporters,
  type SupporterRecord,
} from '../lib/supportService';
import type { Exam } from '../types/exam';
import { resolveExamSections } from '../utils/examSections';
import type { StudySpaceTab } from './aeck/dashboard/StudySpacePage';
import {
  getExamTypeMeta,
  normalizeExamType,
  type ExamTabFilter,
} from '../utils/examTypes';
import { isMarqueeSupporter } from '../utils/marquee';
import { AdmissionCompareModal } from './AdmissionCompareModal';
import { ExamGuideModal } from './aeck/ExamGuideModal';
import { HeroShowcaseCarousel } from './aeck/HeroShowcaseCarousel';
import { RotatingTypewriter } from './aeck/RotatingTypewriter';
import { ScrollProgressBar } from './aeck/ScrollProgressBar';
import { ScrollReveal } from './aeck/ScrollReveal';
import { StatDigitRoller } from './aeck/StatDigitRoller';
import { TrongDongCanvas } from './aeck/TrongDongCanvas';
import { AuthModal } from './AuthModal';
import { ExamAccessLobbyModal } from './ExamAccessLobbyModal';
import { ExamModeModal } from './ExamModeModal';
import { LeaderboardModal } from './LeaderboardModal';
import { LegalModal, type LegalTab } from './LegalModal';
import { ParabolLogo } from './ParabolLogo';
import { RanksModal } from './RanksModal';
import { StudentIdLookupModal } from './StudentIdLookupModal';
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
  onOpenStudySpace: (tab?: StudySpaceTab, examType?: ExamTabFilter) => void;
  onOpenAdmin: () => void;
  onOpenBounty: () => void;
  onOpenWrongBook: () => void;
  onSignOut: () => void;
  onSaveTargetGoal: (goal: TargetGoalPayload) => Promise<void>;
  leaderboardRefreshKey: number;
}

const HERO_FLOATING_TAGS: Array<{ label: string; left: string; top: string; delay: string }> = [
  { label: 'Đánh giá Tư duy TSA', left: '11%', top: '12%', delay: '0.9s' },
  { label: 'Đánh giá năng lực HSA', left: '36%', top: '7%', delay: '0.97s' },
  { label: 'Tư duy Khoa học', left: '62%', top: '6%', delay: '1.04s' },
  { label: 'V-ACT ĐHQG-HCM', left: '87%', top: '11%', delay: '1.11s' },
  { label: 'Tốt nghiệp THPTQG', left: '14%', top: '89%', delay: '1.18s' },
  { label: 'Tư duy Toán học', left: '50%', top: '91%', delay: '1.25s' },
  { label: 'Thuật toán IRT', left: '86%', top: '89%', delay: '1.32s' },
];

const HERO_LINES: Array<{ x1: number; y1: number }> = [
  { x1: 11, y1: 12 },
  { x1: 36, y1: 7 },
  { x1: 62, y1: 6 },
  { x1: 87, y1: 11 },
  { x1: 14, y1: 89 },
  { x1: 50, y1: 91 },
  { x1: 86, y1: 89 },
];

const TYPEWRITER_PHRASES = [
  'KHO ĐỀ PHONG PHÚ',
  'HỆ THỐNG CHẤM ĐIỂM IRT',
  'PHÒNG LUYỆN CHẤT LƯỢNG',
  'NGUỒN ĐỀ SÁT CẤU TRÚC',
];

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
  onOpenStudySpace,
  onOpenAdmin,
  onOpenBounty,
  onOpenWrongBook,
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
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [pendingExam, setPendingExam] = useState<Exam | null>(null);
  const [modeSelectExam, setModeSelectExam] = useState<Exam | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [activeGuide, setActiveGuide] = useState<ExamGuide | null>(null);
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

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [idLookupOpen, setIdLookupOpen] = useState(false);
  const [studyMenuOpen, setStudyMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const studyMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!studyMenuOpen && !userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (studyMenuRef.current && !studyMenuRef.current.contains(target)) {
        setStudyMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStudyMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [studyMenuOpen, userMenuOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const examCountsByType = useMemo(() => {
    const counts: Record<string, number> = { TSA: 0, HSA: 0, VACT: 0, THPTQG: 0 };
    for (const exam of exams) {
      const t = normalizeExamType(exam.exam_type);
      counts[t] = (counts[t] ?? 0) + 1;
    }
    return counts;
  }, [exams]);

  const totalQuestions = useMemo(
    () => exams.reduce((sum, exam) => sum + (exam.questions?.length ?? 0), 0),
    [exams]
  );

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

  const selectExamTypeAndScroll = (examType: ExamTabFilter) => {
    setDrawerOpen(false);
    onOpenStudySpace('practice', examType);
  };

  const openXpLeaderboard = () => {
    setDrawerOpen(false);
    setLeaderboardExam(null);
    setLeaderboardInitialTab('xp');
    setLeaderboardOpen(true);
  };

  const openAuthModal = (tab: 'login' | 'register' = 'login') => {
    setDrawerOpen(false);
    setPendingExam(null);
    setAuthNotice(null);
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  };

  const formattedExamsCount = `${exams.length.toLocaleString('vi-VN')}`;
  const formattedQuestionsCount = `${totalQuestions.toLocaleString('vi-VN')}+`;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-white text-[#0a1330] [overflow-x:clip]">
      {/* AECK Trống Đồng deferred canvas + subtle fixed dot grid */}
      <TrongDongCanvas />
      <div
        className="fixed inset-0 pointer-events-none z-0"
        aria-hidden="true"
        style={{
          backgroundImage: 'radial-gradient(circle, rgb(200, 200, 204) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          opacity: 0.35,
        }}
      />

      {/* ============================================================
          AECK STICKY TOPNAV HEADER WITH SCROLL PROGRESS BAR
         ============================================================ */}
      <header className="bg-white sm:bg-white/85 sm:backdrop-blur-md border-b border-gray-200/70 sticky top-0 z-50 w-full shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
        <ScrollProgressBar />

        <div className="mx-auto flex items-center justify-between gap-2 px-3 sm:px-6 py-3 sm:py-3.5 max-w-[1560px]">
          {/* Left: Brand mark + Desktop navigation */}
          <div className="flex shrink-0 items-center gap-2">
            <a
              href="#top"
              aria-label="Parabol × AECK UI - Trang chủ"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex flex-shrink-0 items-center gap-2 sm:gap-2.5 mx-1 sm:mx-0"
            >
              <ParabolLogo size={28} />
              <span aria-hidden="true" className="h-5 sm:h-6 w-px bg-[#cd1627]/70" />
              <span className="hidden sm:inline-block rounded-md border border-[#cd1627]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#cd1627]">
                TSA · HSA
              </span>
            </a>

            <nav
              className="hidden md:flex items-center gap-1 ml-2 whitespace-nowrap"
              aria-label="Điều hướng chính"
            >
              <button
                type="button"
                onClick={() =>
                  user ? onOpenStudySpace('practice') : scrollToSection('exam-library')
                }
                className="px-3 py-2 rounded-lg text-[13.5px] font-bold transition-colors text-gray-700 hover:text-[#cd1627] hover:bg-red-50/70 cursor-pointer"
              >
                Phòng Luyện
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('tim-hieu-ky-thi')}
                className="px-3 py-2 rounded-lg text-[13.5px] font-bold transition-colors text-gray-700 hover:text-[#cd1627] hover:bg-red-50/70 cursor-pointer"
              >
                Tìm hiểu kỳ thi
              </button>
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex min-w-0 items-center justify-end gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-[13.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${isAdmin || isSuperAdmin
                  ? 'bg-[#fef2f2] border border-[#cd1627]/30 text-[#cd1627] hover:bg-red-100'
                  : 'text-gray-700 hover:text-[#cd1627] hover:bg-gray-100'
                }`}
            >
              <Shield className="w-4 h-4 text-[#cd1627]" />
              <span>{isSuperAdmin ? 'Super Admin' : 'Quản trị'}</span>
            </button>

            {user ? (
              <>
                <div ref={studyMenuRef} className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setStudyMenuOpen((v) => !v);
                    }}
                    aria-expanded={studyMenuOpen}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-gray-200/90 bg-white px-4 py-2 text-[13.5px] font-semibold text-[#1e293b] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-gray-300 hover:bg-gray-50/70 transition-all cursor-pointer"
                  >
                    <span className="whitespace-nowrap">Không gian học tập</span>
                    <ChevronDown
                      className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${studyMenuOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {studyMenuOpen && (
                    <div className="teacher-modal-panel absolute right-0 top-full mt-2 w-60 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl z-50">
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          onOpenStudySpace('overview');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4" /> Tổng quan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          onOpenStudySpace('practice');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" /> Phòng luyện đề
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          onOpenStudySpace('history');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <History className="w-4 h-4" /> Lịch sử thi
                      </button>
                      <div className="my-1 border-t border-gray-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          openXpLeaderboard();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <Trophy className="w-4 h-4" /> Bảng xếp hạng
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          onOpenBounty();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <Flame className="w-4 h-4" /> Truy nã câu khó
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          setIdLookupOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <Search className="w-4 h-4" /> Tra ID câu hỏi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          setCompareModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <Compass className="w-4 h-4" /> So kè cửa đỗ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudyMenuOpen(false);
                          onOpenWrongBook();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <BookMarked className="w-4 h-4" /> Sổ tay câu sai
                      </button>
                    </div>
                  )}
                </div>

                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setStudyMenuOpen(false);
                      setUserMenuOpen((v) => !v);
                    }}
                    aria-expanded={userMenuOpen}
                    className="flex items-center gap-1.5 rounded-xl px-2 py-2 hover:bg-red-50/50 transition-colors cursor-pointer"
                  >
                    <span className="max-w-[140px] sm:max-w-[200px] truncate text-[14px] font-semibold text-[#cd1627]">
                      {userDisplayName}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#cd1627] transition-transform duration-200 ${userMenuOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {userMenuOpen && (
                    <div className="teacher-modal-panel absolute right-0 top-full mt-2 w-56 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl z-50">
                      <div className="px-3 py-2 border-b border-gray-100 mb-1">
                        <div className="truncate text-sm font-bold text-gray-900">
                          {userDisplayName}
                        </div>
                        <div className="truncate text-xs text-gray-500">{user.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setRanksModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <Award className="w-4 h-4" /> Hồ sơ &amp; Cấp bậc
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenWrongBook();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <BookMarked className="w-4 h-4" /> Sổ tay câu sai
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenStudySpace('overview');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4" /> Không gian học tập
                      </button>
                      <div className="my-1 border-t border-gray-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onSignOut();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-bold text-[#cd1627] hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" /> Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-3.5 py-1.5 sm:px-5 sm:py-2 text-xs sm:text-sm font-bold rounded-full bg-black text-white hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="hidden sm:inline-flex px-5 py-2 text-sm font-bold rounded-full border border-gray-300 text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Đăng ký
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden -mr-0.5 ml-0.5 rounded-xl border border-gray-200 p-2 text-gray-700 hover:bg-gray-100 cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================
          AECK SLIDE-OVER MOBILE DRAWER
         ============================================================ */}
      <div
        className={`md:hidden fixed inset-0 z-[65] bg-black/40 transition-opacity duration-300 ${drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        aria-hidden={!drawerOpen}
        className={`md:hidden fixed inset-y-0 right-0 z-[70] flex w-[86%] max-w-[360px] flex-col bg-white shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${drawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        style={{ height: '100dvh' }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3.5">
          <ParabolLogo size={24} />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Đóng menu"
            className="-mr-1 rounded-lg p-2 text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {user && (
            <>
              <div className="px-2 pt-3 pb-1 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenStudySpace('overview');
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#cd1627] text-[15px] font-bold text-white shadow-sm active:bg-[#a8111f] cursor-pointer"
                >
                  Không gian học tập
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenStudySpace('practice');
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-gray-300 text-sm font-bold text-gray-900 hover:bg-gray-50 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#cd1627]" />
                  Vào Phòng Luyện
                </button>
              </div>

              <div className="px-3 pt-4 pb-1.5 text-[11px] font-black uppercase tracking-wider text-gray-400">
                Không gian học tập
              </div>
              <button
                type="button"
                onClick={openXpLeaderboard}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <Trophy className="w-[18px] h-[18px] text-amber-500" />
                Bảng xếp hạng
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setRanksModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <Award className="w-[18px] h-[18px] text-[#cd1627]" />
                Cấp bậc &amp; XP
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenBounty();
                }}
                className="flex w-full items-center gap-3 rounded-xl bg-red-50/70 px-3 py-2.5 text-[15px] font-bold text-[#cd1627] hover:bg-red-100/70 cursor-pointer"
              >
                <Flame className="w-[18px] h-[18px]" />
                Truy nã câu khó
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setIdLookupOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <Search className="w-[18px] h-[18px] text-[#cd1627]" />
                Tra ID câu hỏi
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setCompareModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <Compass className="w-[18px] h-[18px] text-[#cd1627]" />
                So kè cửa đỗ
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenWrongBook();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <span className="text-[16px] leading-none">📕</span>
                Sổ tay câu sai
              </button>
            </>
          )}

          <div className="px-3 pt-4 pb-1.5 text-[11px] font-black uppercase tracking-wider text-gray-400">
            Khám phá
          </div>
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-bold text-[#cd1627] bg-red-50 cursor-pointer"
          >
            <Home className="w-[18px] h-[18px]" />
            Trang chủ
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('exam-library')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <BookOpen className="w-[18px] h-[18px] text-gray-400" />
            Kho đề thi ({exams.length})
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('tim-hieu-ky-thi')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <FileText className="w-[18px] h-[18px] text-gray-400" />
            Tìm hiểu kỳ thi
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onOpenAdmin();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <Shield className="w-[18px] h-[18px] text-gray-400" />
            {isSuperAdmin ? 'Super Admin' : 'Quản trị đề thi'}
          </button>

          <div className="px-3 pt-5 pb-1.5 text-[11px] font-black uppercase tracking-wider text-gray-400">
            Các kỳ thi
          </div>
          {[
            {
              type: 'TSA' as ExamTabFilter,
              badge: 'TSA',
              color: '#cd1627',
              title: 'Đánh giá tư duy TSA',
              sub: 'ĐH Bách khoa Hà Nội',
            },
            {
              type: 'HSA' as ExamTabFilter,
              badge: 'HSA',
              color: '#15803d',
              title: 'Đánh giá năng lực HSA',
              sub: 'ĐHQG Hà Nội',
            },
            {
              type: 'VACT' as ExamTabFilter,
              badge: 'VACT',
              color: '#4f46e5',
              title: 'Đánh giá năng lực V-ACT',
              sub: 'ĐHQG TP.HCM',
            },
            {
              type: 'THPTQG' as ExamTabFilter,
              badge: 'THPT',
              color: '#1d4ed8',
              title: 'Tốt nghiệp THPT',
              sub: 'Thi tốt nghiệp THPT quốc gia',
            },
          ].map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => selectExamTypeAndScroll(item.type)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-gray-50 transition-colors cursor-pointer"
            >
              <span
                className="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg text-[10.5px] font-black text-white"
                style={{ backgroundColor: item.color }}
              >
                {item.badge}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-bold text-gray-800">
                  {item.title}
                </span>
                <span className="block truncate text-xs text-gray-500">{item.sub}</span>
              </span>
            </button>
          ))}
        </div>

        <div
          className="shrink-0 border-t border-gray-100 px-4 py-3"
          style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
        >
          {user ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenWrongBook();
                }}
                className="flex h-11 items-center justify-center rounded-xl border border-gray-300 text-sm font-bold text-gray-900 cursor-pointer"
              >
                📕 Sổ tay sai
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onSignOut();
                }}
                className="flex h-11 items-center justify-center rounded-xl bg-[#cd1627] text-sm font-bold text-white cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          ) : (
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="flex h-11 items-center justify-center rounded-xl border border-gray-300 text-[15px] font-bold text-gray-900 cursor-pointer"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="flex h-11 items-center justify-center rounded-xl bg-[#cd1627] text-[15px] font-bold text-white cursor-pointer"
              >
                Đăng ký miễn phí
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ============================================================
          MAIN CONTENT
         ============================================================ */}
      <main className="flex-1 relative z-10">
        {/* Top White Wrapper: Hero + Stats Strip */}
        <div className="relative overflow-hidden pb-12 sm:pb-16">
          {/* ── 1. AECK SPLIT HERO ───────────────────────────────── */}
          <section className="relative z-10 flex items-center overflow-hidden bg-white lg:min-h-[calc(100svh-68px)]">
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(24, 24, 27, 0.18) 1.3px, transparent 1.5px)',
                  backgroundSize: '26px 26px',
                  maskImage:
                    'radial-gradient(80% 75% at 50% 45%, rgb(0, 0, 0) 40%, transparent 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(38% 45% at 72% 52%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 70%)',
                }}
              />
              <div className="absolute inset-0 hidden lg:block">
                <svg
                  className="lp-fade absolute inset-0 h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  style={{ '--d': '0.8s' } as React.CSSProperties}
                >
                  {HERO_LINES.map((line, i) => (
                    <line
                      key={i}
                      x1={line.x1}
                      y1={line.y1}
                      x2={56}
                      y2={50}
                      stroke="#cd1627"
                      strokeOpacity="0.16"
                      strokeWidth="1"
                      strokeDasharray="3 5"
                      vectorEffect="non-scaling-stroke"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from="16"
                        to="0"
                        dur="2.6s"
                        repeatCount="indefinite"
                      />
                    </line>
                  ))}
                </svg>
                {HERO_FLOATING_TAGS.map((tag) => (
                  <span
                    key={tag.label}
                    className="lp-pop-in absolute flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-white/85 px-2.5 py-1 text-[11px] font-bold text-gray-600 shadow-sm backdrop-blur"
                    style={
                      {
                        left: tag.left,
                        top: tag.top,
                        '--d': tag.delay,
                      } as React.CSSProperties
                    }
                  >
                    <i className="h-1.5 w-1.5 rounded-full bg-[#cd1627]/75" />
                    {tag.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative mx-auto grid w-full items-center gap-8 px-4 py-12 sm:max-w-[640px] md:max-w-[768px] lg:max-w-[1024px] lg:grid-cols-[1fr_1.15fr] lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-12 lg:gap-y-0 lg:py-0 xl:max-w-[1280px]">
              <div className="lp-copy text-center lg:col-start-1 lg:row-start-2 lg:text-left">
                <h1 className="m-0 text-[32px] font-black leading-[1.28] tracking-tight text-gray-900 sm:text-5xl sm:leading-[1.25] lg:text-[44px] xl:text-[50px] xl:leading-[1.24]">
                  {['GIẢI', 'PHÁP', 'LUYỆN', 'THI'].map((word, idx) => (
                    <React.Fragment key={word}>
                      <span className="lp-word">
                        <span style={{ '--d': `${0.18 + idx * 0.06}s` } as React.CSSProperties}>
                          {word}
                        </span>
                      </span>{' '}
                    </React.Fragment>
                  ))}
                  <br />
                  {['TOÀN', 'DIỆN'].map((word, idx) => (
                    <React.Fragment key={word}>
                      <span className="lp-word">
                        <span
                          className="text-[#cd1627]"
                          style={{ '--d': `${0.42 + idx * 0.06}s` } as React.CSSProperties}
                        >
                          {word}
                        </span>
                      </span>{' '}
                    </React.Fragment>
                  ))}
                </h1>
              </div>

              <div className="lp-copy text-center lg:col-start-1 lg:row-start-3 lg:text-left">
                <p className="mx-auto -mt-2 lg:mt-5 mb-0 max-w-lg text-base leading-relaxed text-gray-600 md:text-lg lg:mx-0">
                  Kho đề sát cấu trúc và Phòng luyện thi trực tuyến miễn phí cho kì thi{' '}
                  <strong className="text-gray-900">Đánh giá Tư duy TSA</strong>,{' '}
                  <strong className="text-gray-900">Đánh giá năng lực (HSA, V-ACT)</strong> và{' '}
                  <strong className="text-gray-900">Tốt nghiệp THPTQG</strong>.
                </p>
              </div>

              <div className="lp-device lg:col-start-2 lg:row-span-5 lg:row-start-1 lg:pl-6">
                <HeroShowcaseCarousel
                  examCount={exams.length}
                  totalQuestions={totalQuestions}
                  onJumpToExams={() => scrollToSection('exam-library')}
                  onOpenLeaderboard={openXpLeaderboard}
                  onOpenRanks={() => setRanksModalOpen(true)}
                  onOpenBounty={onOpenBounty}
                  onOpenIdLookup={() => setIdLookupOpen(true)}
                />
              </div>

              <div className="lp-copy text-center lg:col-start-1 lg:row-start-4 lg:text-left">
                <div className="flex flex-wrap justify-center gap-3 lg:mt-8 lg:justify-start">
                  <button
                    type="button"
                    onClick={() => scrollToSection('exam-library')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#cd1627] px-6 text-[15px] font-bold text-white shadow-sm transition-colors hover:bg-[#a8111f] cursor-pointer"
                  >
                    Vào kho đề thi
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={openXpLeaderboard}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-gray-300 bg-white px-6 text-[15px] font-bold text-gray-900 transition-colors hover:bg-gray-50 cursor-pointer"
                  >
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Bảng xếp hạng
                  </button>
                </div>
              </div>
            </div>

            <a
              href="#thong-so-he-thong"
              aria-label="Cuộn xuống"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('thong-so-he-thong');
              }}
              className="absolute inset-x-0 bottom-5 hidden justify-center text-gray-400 transition-colors hover:text-[#cd1627] lg:flex"
            >
              <ChevronDown className="w-5 h-5 animate-bounce" />
            </a>
          </section>

          {/* ── 2. AECK BANNER SHAPES + TYPEWRITER + ODOMETER STATS ── */}
          <div id="thong-so-he-thong" className="relative z-10 scroll-mt-16">
            <div className="pointer-events-none absolute inset-x-0 top-10 hidden lg:block" aria-hidden="true">
              <div className="absolute top-0 scale-[0.7] left-0 origin-top-left">
                <img
                  src="/banner/banner-regular-left-shape.webp"
                  alt=""
                  className="absolute top-0 left-0 max-h-[480px] w-auto max-w-none"
                />
                <img
                  src="/banner/banner-solid-left-shape.webp"
                  alt=""
                  className="absolute top-0 left-0 max-h-[480px] w-auto max-w-none"
                />
              </div>
              <div className="absolute top-0 scale-[0.7] right-0 origin-top-right">
                <img
                  src="/banner/banner-regular-left-shape.webp"
                  alt=""
                  className="absolute top-0 right-0 max-h-[480px] w-auto max-w-none"
                  style={{ transform: 'scaleX(-1)' }}
                />
                <img
                  src="/banner/banner-solid-left-shape.webp"
                  alt=""
                  className="absolute top-0 right-0 max-h-[480px] w-auto max-w-none"
                  style={{ transform: 'scaleX(-1)' }}
                />
                <img src="/banner/banner-right-line1.webp" alt="" className="absolute right-0 max-w-none" style={{ top: '55px' }} />
                <img src="/banner/banner-right-line2.webp" alt="" className="absolute right-0 max-w-none" style={{ top: '105px' }} />
                <img src="/banner/banner-right-line3.webp" alt="" className="absolute right-0 max-w-none" style={{ top: '155px' }} />
                <img src="/banner/banner-right-line4.webp" alt="" className="absolute right-0 max-w-none" style={{ top: '205px' }} />
              </div>
            </div>

            <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-8 text-center">
              <div className="h-8 mb-6 flex flex-wrap items-center justify-center gap-2">
                <span className="text-sm sm:text-base md:text-lg font-medium text-gray-600">
                  Bạn sẽ được trải nghiệm
                </span>
                <RotatingTypewriter
                  words={TYPEWRITER_PHRASES}
                  className="text-sm sm:text-base md:text-lg font-black text-[#cd1627]"
                />
              </div>

              <div className="inline-flex flex-wrap sm:flex-nowrap items-stretch justify-center divide-y sm:divide-y-0 sm:divide-x divide-gray-200 rounded-2xl border border-gray-200/80 bg-white/90 shadow-xs mb-8">
                <div className="flex flex-col items-center px-7 sm:px-10 py-4 min-w-[140px]">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    Kho đề live
                  </span>
                  <span className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight font-mono">
                    <StatDigitRoller value={formattedExamsCount} />
                  </span>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                    Bộ đề sẵn sàng
                  </span>
                </div>
                <div className="flex flex-col items-center px-7 sm:px-10 py-4 min-w-[160px]">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    Ngân hàng câu hỏi
                  </span>
                  <span className="text-2xl sm:text-3xl font-black text-[#cd1627] tracking-tight font-mono">
                    <StatDigitRoller value={formattedQuestionsCount} />
                  </span>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                    Chuẩn hóa LaTeX
                  </span>
                </div>
                <div className="flex flex-col items-center px-7 sm:px-10 py-4 min-w-[140px]">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    Hệ sinh thái
                  </span>
                  <span className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                    4 KỲ THI
                  </span>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                    TSA · HSA · V-ACT · THPT
                  </span>
                </div>
              </div>

              {/* Preserved Top Supporters Marquee Ticker */}
              {marqueeSupporters.length > 0 && (
                <div className="mx-auto max-w-[1180px] mb-6 text-left">
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="w-full overflow-hidden rounded-full border-2 border-[#0a1330] bg-[#fff8eb] py-2 px-4 shadow-[0_3px_0_#0a1330] hover:-translate-y-0.5 transition-transform cursor-pointer text-left"
                    title="Bấm để xem Bảng Vàng Tiếp Sức & ủng hộ Parabol"
                  >
                    <div className="animate-parabol-marquee gap-8 text-xs text-gray-700">
                      {[...marqueeSupporters, ...marqueeSupporters].map((sup, idx) => (
                        <span
                          key={`${sup.id}-top-${idx}`}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>{sup.is_pinned ? '📌' : '🧋'}</span>
                          <strong className="text-[#0a1330]">{sup.display_name}</strong>
                          {sup.badge && (
                            <span className="rounded-full bg-red-50 border border-[#cd1627]/25 px-2 py-0.5 text-[10px] font-bold text-[#cd1627]">
                              {sup.badge}
                            </span>
                          )}
                          <span className="text-gray-600">— &quot;{sup.message}&quot;</span>
                        </span>
                      ))}
                    </div>
                  </button>
                </div>
              )}

              {/* Preserved Target Goal Widget (logged-in users) */}
              {user && (
                <div className="mx-auto max-w-[1180px] text-left mt-4">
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
            </div>
          </div>
        </div>

        {/* ── 3. WARM CREAM CURVED SECTION: PHÒNG LUYỆN PREVIEW ─── */}
        <section
          id="exam-library"
          className="aeck-grid-cream relative z-10 overflow-hidden scroll-mt-16 rounded-t-[40px] sm:rounded-t-[64px] border-2 border-b-0 border-[#0a1330] -mx-0.5 -mt-6 sm:-mt-8 pb-20 sm:pb-28"
        >
          <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-8 text-[#0a1330]">
            <ScrollReveal>
              <div className="mb-8 sm:mb-10 flex flex-col items-center gap-6 text-center lg:flex-row lg:items-end lg:justify-between lg:text-left">
                <div>
                  <h2 className="m-0 font-black uppercase leading-[1.15] tracking-tight text-4xl sm:text-5xl">
                    Phòng{' '}
                    <span className="inline-block -rotate-2 px-[0.42em] pt-[0.2em] pb-[0.12em] rounded-xl border-2 border-[#0a1330] shadow-[0_4px_0_#0a1330] bg-[#cd1627] text-white">
                      luyện
                    </span>
                  </h2>
                  <p className="mt-5 mb-0 max-w-xl text-base sm:text-lg leading-relaxed text-[#0a1330]/80">
                    Toàn bộ kho đề <strong>{exams.length}</strong> bộ đề ({totalQuestions.toLocaleString('vi-VN')}{' '}
                    câu hỏi) nay đã tích hợp gọn trong <strong>Không gian học tập</strong> để bạn
                    luyện tập và theo dõi biểu đồ tiến bộ.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
                  {fromFallback && (
                    <span className="rounded-full border-2 border-[#0a1330] bg-[#fbbf24] px-3 py-1.5 text-xs font-black text-[#0a1330]">
                      Đề mẫu mặc định
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenStudySpace('practice')}
                    className="aeck-pill-btn bg-[#cd1627] px-6 py-3 text-sm sm:text-[15px] text-white hover:bg-[#a8111f]"
                  >
                    {user
                      ? 'Mở Phòng Luyện trong Không gian học tập'
                      : 'Đăng nhập để vào Phòng Luyện'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </ScrollReveal>

            {/* 4 Exam Track Shortcut Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 mb-8">
              {[
                {
                  type: 'TSA' as ExamTabFilter,
                  code: 'TSA',
                  title: 'Đánh giá tư duy',
                  sub: 'ĐH Bách khoa Hà Nội',
                  color: '#cd1627',
                },
                {
                  type: 'HSA' as ExamTabFilter,
                  code: 'HSA',
                  title: 'Đánh giá năng lực',
                  sub: 'ĐHQG Hà Nội',
                  color: '#15803d',
                },
                {
                  type: 'VACT' as ExamTabFilter,
                  code: 'V-ACT',
                  title: 'Đánh giá năng lực',
                  sub: 'ĐHQG TP.HCM',
                  color: '#4f46e5',
                },
                {
                  type: 'THPTQG' as ExamTabFilter,
                  code: 'THPTQG',
                  title: 'Tốt nghiệp THPT',
                  sub: 'Thi quốc gia',
                  color: '#1d4ed8',
                },
              ].map((track) => (
                <button
                  key={track.type}
                  type="button"
                  onClick={() => onOpenStudySpace('practice', track.type)}
                  className="aeck-card group flex flex-col items-start rounded-[20px] bg-white p-4 sm:p-5 text-left cursor-pointer"
                >
                  <span
                    className="rounded-lg px-2.5 py-1 text-xs font-black text-white"
                    style={{ backgroundColor: track.color }}
                  >
                    {track.code}
                  </span>
                  <div className="mt-3 text-[16px] font-black text-[#0a1330] group-hover:text-[#cd1627] transition-colors">
                    {track.title}
                  </div>
                  <div className="text-xs text-gray-500">{track.sub}</div>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#0a1330]">
                    <span className="font-mono text-[#cd1627]">
                      {examCountsByType[track.type] ?? 0}
                    </span>{' '}
                    đề thi →
                  </div>
                </button>
              ))}
            </div>

            {/* Featured Exams Preview (up to 4) */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-44 rounded-[22px] border-2 border-[#0a1330] bg-white p-6 shadow-[0_4px_0_#0a1330] animate-pulse"
                  />
                ))}
              </div>
            ) : exams.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {exams.slice(0, 4).map((exam) => {
                  const typeMeta = getExamTypeMeta(normalizeExamType(exam.exam_type));
                  const sectionsCount = resolveExamSections(exam).length;
                  const isSequentialMulti = !exam.continuous_mode && sectionsCount > 1;
                  return (
                    <article
                      key={exam.id}
                      className="aeck-card group rounded-[22px] bg-white p-5 sm:p-6 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-black shrink-0 ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.shortLabel}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-bold text-gray-700 truncate">
                              {exam.section || 'Tổng hợp'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs font-bold text-gray-600 shrink-0 font-mono">
                            <span className="inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-[#cd1627]" />
                              {exam.questions.length} câu
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#cd1627]" />
                              {exam.duration_minutes}p
                            </span>
                          </div>
                        </div>

                        <h3 className="m-0 text-[18px] font-black text-[#0a1330] leading-snug line-clamp-2 group-hover:text-[#cd1627] transition-colors">
                          {exam.title}
                        </h3>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {exam.anti_cheat !== false && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#cd1627]/25 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-[#cd1627]">
                              <Shield className="w-3 h-3" /> Giám sát 5 lớp
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-bold text-gray-700">
                            <Layers className="w-3 h-3 text-[#cd1627]" />
                            {isSequentialMulti
                              ? `${sectionsCount} phần nối tiếp`
                              : `Liền mạch ${exam.questions.length} câu`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-3.5 border-t-2 border-dashed border-gray-200">
                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardExam(exam);
                            setLeaderboardInitialTab('exam');
                            setLeaderboardOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#0a1330] bg-white px-4 py-2 text-xs font-bold text-[#0a1330] hover:bg-[#fbbf24] transition-colors cursor-pointer"
                        >
                          <Trophy className="w-3.5 h-3.5 text-amber-500" />
                          BXH
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEnterExam(exam)}
                          className="aeck-pill-btn bg-[#cd1627] px-5 py-2 text-xs sm:text-[13px] text-white hover:bg-[#a8111f] flex-1"
                        >
                          Vào thi ngay
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}

            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => onOpenStudySpace('practice')}
                className="aeck-pill-btn bg-white px-7 py-3 text-sm sm:text-base text-[#0a1330] hover:bg-[#fbbf24]"
              >
                Xem toàn bộ {exams.length} đề thi trong Phòng Luyện
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* ── 4. CRIMSON RED CURVED SECTION: ĐẠI LỘ DANH VỌNG & ECOSYSTEM ── */}
        <section className="aeck-grid-red relative z-10 rounded-t-[40px] sm:rounded-t-[64px] border-2 border-b-0 border-[#0a1330] -mx-0.5 -mt-10 sm:-mt-16 pb-20 sm:pb-28">
          <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-6">
            <div className="grid items-center gap-10 lg:gap-12 lg:grid-cols-[5fr_7fr]">
              <ScrollReveal>
                <div className="text-white text-center lg:text-left">
                  <h2 className="m-0 font-black uppercase leading-[1.15] tracking-tight text-[40px] sm:text-6xl">
                    Đại lộ
                    <br />
                    <span className="inline-block -rotate-2 px-[0.42em] pt-[0.2em] pb-[0.12em] rounded-xl border-2 border-[#0a1330] shadow-[0_4px_0_#0a1330] mt-3 bg-[#fbbf24] text-[#0a1330]">
                      danh vọng
                    </span>
                  </h2>
                  <p className="mt-7 mb-0 mx-auto lg:mx-0 max-w-md text-base sm:text-lg leading-relaxed text-white/90">
                    Chinh phục <strong className="text-white">6 cấp bậc hội tụ</strong> từ Khởi
                    điểm đến Huyền thoại Parabol, săn câu khó trên Bảng Truy Nã và so kè điểm chuẩn
                    các trường đại học.
                  </p>
                  <div className="mt-8 flex flex-wrap justify-center lg:justify-start gap-3">
                    <button
                      type="button"
                      onClick={openXpLeaderboard}
                      className="aeck-pill-btn bg-white px-6 py-3 text-sm sm:text-base text-[#0a1330]"
                    >
                      <Trophy className="w-4 h-4 text-amber-500" />
                      Xem bảng xếp hạng
                    </button>
                    <button
                      type="button"
                      onClick={() => setRanksModalOpen(true)}
                      className="aeck-pill-btn bg-[#fbbf24] px-6 py-3 text-sm sm:text-base text-[#0a1330]"
                    >
                      Lộ trình 6 Cấp bậc
                    </button>
                  </div>
                </div>
              </ScrollReveal>

              <ScrollReveal delayMs={100}>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {[
                    {
                      badge: 'XẾP HẠNG XP',
                      title: 'Bảng xếp hạng',
                      desc: 'Đua top điểm thi & tổng XP toàn hệ thống',
                      accent: '#cd1627',
                      icon: <Trophy className="w-5 h-5 text-amber-500" />,
                      onClick: openXpLeaderboard,
                    },
                    {
                      badge: 'TRUY NÃ',
                      title: 'Truy nã câu khó',
                      desc: 'Chinh phục các câu tỉ lệ đúng thấp nhất',
                      accent: '#cd1627',
                      icon: <Flame className="w-5 h-5 text-[#cd1627]" />,
                      onClick: onOpenBounty,
                    },
                    {
                      badge: 'ĐIỂM CHUẨN',
                      title: 'So kè cửa đỗ',
                      desc: 'Đối chiếu điểm thi với ngành mục tiêu',
                      accent: '#15803d',
                      icon: <Compass className="w-5 h-5 text-emerald-700" />,
                      onClick: () => setCompareModalOpen(true),
                    },
                    {
                      badge: 'ÔN LỖI SAI',
                      title: 'Sổ tay câu sai',
                      desc: 'Tự động gom câu sai để luyện lại nhanh',
                      accent: '#1d4ed8',
                      icon: <BookOpen className="w-5 h-5 text-blue-700" />,
                      onClick: onOpenWrongBook,
                    },
                    {
                      badge: 'TRA CỨU 6 SỐ',
                      title: 'Tra ID câu hỏi',
                      desc: 'Mở nhanh câu hỏi theo mã ID duy nhất',
                      accent: '#7c3aed',
                      icon: <Search className="w-5 h-5 text-violet-700" />,
                      onClick: () => setIdLookupOpen(true),
                    },
                    {
                      badge: 'ĐỒNG HÀNH',
                      title: 'Tiếp sức Parabol',
                      desc: 'Ủng hộ duy trì kho đề & server miễn phí',
                      accent: '#b45309',
                      icon: <span className="text-lg leading-none">🧋</span>,
                      onClick: () => setSupportModalOpen(true),
                    },
                  ].map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      onClick={card.onClick}
                      className="aeck-card flex flex-col items-start rounded-[20px] bg-white p-4 text-left cursor-pointer"
                    >
                      <div className="flex w-full items-center justify-between gap-2 mb-2.5">
                        <span
                          className="text-[10px] font-black uppercase tracking-wider"
                          style={{ color: card.accent }}
                        >
                          {card.badge}
                        </span>
                        {card.icon}
                      </div>
                      <div className="text-[15px] font-black text-[#0a1330] leading-snug">
                        {card.title}
                      </div>
                      <p className="mt-1 mb-0 text-xs text-gray-600 leading-relaxed">
                        {card.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </ScrollReveal>
            </div>

            {/* Preserved Supporters Honor Wall inside the Red Honor Section */}
            {supporters.length > 0 && (
              <div
                id="supporters-wall"
                className="mt-12 rounded-[24px] border-2 border-[#0a1330] bg-white p-5 sm:p-7 shadow-[0_6px_0_#0a1330]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-widest text-[#cd1627]">
                      Cộng đồng đồng hành
                    </div>
                    <h3 className="m-0 text-lg sm:text-xl font-black text-[#0a1330] mt-0.5">
                      💛 Bảng Vàng Tiếp Sức Parabol
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="aeck-pill-btn bg-[#fbbf24] px-4 py-2 text-xs sm:text-sm text-[#0a1330]"
                  >
                    🧋 Tiếp sức Parabol
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {supporters.slice(0, 9).map((sup) => (
                    <div
                      key={sup.id}
                      className={`rounded-2xl border-2 p-4 space-y-1.5 ${sup.is_pinned
                          ? 'border-amber-500 bg-amber-50'
                          : 'border-gray-200 bg-gray-50/70'
                        }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sup.is_pinned && <span title="Được ghim">📌</span>}
                        <span className="text-sm font-black text-[#0a1330] truncate">
                          {sup.display_name}
                        </span>
                        {sup.badge && (
                          <span className="rounded-full bg-red-50 border border-[#cd1627]/25 px-2 py-0.5 text-[10px] font-bold text-[#cd1627]">
                            {sup.badge}
                          </span>
                        )}
                      </div>
                      <p className="m-0 text-xs text-gray-600 leading-relaxed line-clamp-2">
                        &quot;{sup.message}&quot;
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── 5. DEEP NAVY CURVED SECTION: EXAM SIMULATION SHOWCASE ── */}
        <section className="aeck-grid-navy relative z-10 rounded-t-[40px] sm:rounded-t-[64px] border-2 border-b-0 border-[#0a1330] -mx-0.5 -mt-10 sm:-mt-16 pb-20 sm:pb-28">
          <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-6 text-white">
            <ScrollReveal>
              <div className="mb-10 flex flex-col items-center gap-5 text-center lg:flex-row lg:items-end lg:justify-between lg:text-left">
                <div>
                  <h2 className="m-0 font-black uppercase leading-[1.15] tracking-tight text-3xl sm:text-5xl">
                    Mô phỏng áp lực{' '}
                    <span className="inline-block -rotate-1 px-[0.36em] pt-[0.14em] pb-[0.1em] rounded-xl border-2 border-white/25 bg-[#cd1627] text-white">
                      thi thật
                    </span>
                  </h2>
                  <p className="mt-4 mb-0 mx-auto lg:mx-0 max-w-xl text-base sm:text-lg leading-relaxed text-white/80">
                    Giao diện làm bài chuẩn máy tính: tập trung tuyệt đối, đồng hồ đếm ngược độc
                    lập theo từng phần thi và công cụ giải toán tích hợp.
                  </p>
                </div>

                <ul className="m-0 p-0 list-none flex flex-wrap justify-center gap-2 shrink-0">
                  <li className="rounded-full border-2 border-white px-3 py-1 text-xs font-black uppercase tracking-wide bg-white text-[#0a1330]">
                    #TSA2027
                  </li>
                  <li className="rounded-full border-2 border-white px-3 py-1 text-xs font-black uppercase tracking-wide bg-white text-[#0a1330]">
                    #HSA
                  </li>
                  <li className="rounded-full border-2 border-white px-3 py-1 text-xs font-black uppercase tracking-wide bg-[#cd1627] text-white">
                    #VACT
                  </li>
                </ul>
              </div>
            </ScrollReveal>

            <div className="grid gap-8 lg:gap-10 lg:grid-cols-2 items-center">
              <ScrollReveal>
                <div className="overflow-hidden rounded-[22px] border-2 border-white/25 bg-black shadow-2xl">
                  <img
                    src={cardImage2}
                    alt="Tòa nhà C1 Đại học Bách khoa Hà Nội"
                    loading="lazy"
                    decoding="async"
                    className="h-[280px] sm:h-[360px] w-full object-cover object-[center_26%]"
                  />
                </div>
              </ScrollReveal>

              <ScrollReveal delayMs={100}>
                <div className="space-y-4">
                  {[
                    'Hiển thị công thức Toán & Khoa học bằng LaTeX (KaTeX) sắc nét',
                    'Đầy đủ 4+ dạng câu hỏi: Trắc nghiệm, Đúng/Sai 4 ý, Kéo thả, Điền đáp án ngắn',
                    'Khung ngữ liệu chia đôi kéo giãn linh hoạt kèm máy tính & bảng nháp tích hợp',
                    'Giám sát chống gian lận 5 lớp & khóa sao chép khi thi nghiêm túc',
                    'Chấm điểm tự động kèm lời giải chi tiết & phân tích hố đen thời gian',
                  ].map((text) => (
                    <div
                      key={text}
                      className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fbbf24] text-[#0a1330] mt-0.5">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                      <span className="text-sm sm:text-[15px] font-medium text-white/95 leading-snug">
                        {text}
                      </span>
                    </div>
                  ))}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => scrollToSection('exam-library')}
                      className="aeck-pill-btn bg-[#fbbf24] px-7 py-3 text-sm sm:text-base text-[#0a1330]"
                    >
                      Chọn đề thi ngay
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* ── 6. GOLD CURVED SECTION: EXAM GUIDES (FROM AECK) ────── */}
        <section
          id="tim-hieu-ky-thi"
          className="aeck-grid-gold relative z-10 scroll-mt-16 rounded-t-[40px] sm:rounded-t-[64px] border-2 border-b-0 border-[#0a1330] -mx-0.5 -mt-10 sm:-mt-16 pb-16 sm:pb-24"
        >
          <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-4">
            <ScrollReveal>
              <div className="mb-10 sm:mb-12 text-center lg:text-left text-[#0a1330]">
                <h2 className="m-0 font-black uppercase leading-[1.15] tracking-tight text-4xl sm:text-5xl">
                  Tìm hiểu{' '}
                  <span className="inline-block -rotate-2 px-[0.42em] pt-[0.2em] pb-[0.12em] rounded-xl border-2 border-[#0a1330] shadow-[0_4px_0_#0a1330] bg-white text-[#cd1627]">
                    kỳ thi
                  </span>
                </h2>
                <p className="mt-5 mb-0 mx-auto lg:mx-0 max-w-xl text-base sm:text-lg leading-relaxed text-[#0a1330]/85">
                  Lịch thi, cấu trúc đề, cách tính điểm IRT, quy trình đăng ký: nắm rõ luật chơi
                  trước khi bước vào phòng thi.
                </p>
              </div>
            </ScrollReveal>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {EXAM_GUIDES.map((guide, idx) => (
                <ScrollReveal key={guide.slug} delayMs={(idx % 3) * 60}>
                  <button
                    type="button"
                    onClick={() => setActiveGuide(guide)}
                    className="aeck-card group flex h-full w-full flex-col rounded-[22px] bg-white p-6 text-left cursor-pointer"
                  >
                    <span className="self-start rounded-full border-2 border-[#0a1330] bg-[#fff1cc] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#0a1330]">
                      {guide.eyebrow}
                    </span>
                    <span className="mt-3.5 text-[17px] font-black leading-snug text-[#0a1330] transition-colors group-hover:text-[#cd1627]">
                      {guide.title}
                    </span>
                    <span className="mt-2.5 text-[14px] leading-relaxed text-gray-600 line-clamp-3">
                      {guide.description}
                    </span>
                    <span className="mt-auto pt-4 inline-flex items-center gap-1 text-[13px] font-black text-[#cd1627]">
                      Đọc tiếp
                      <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ============================================================
          AECK DARK CRIMSON GRADIENT FOOTER
         ============================================================ */}
      <footer className="relative z-10 overflow-hidden text-white" style={{ background: '#1d0c0c' }}>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(270.07deg, #472125 0.07%, #00060c 99.95%)',
          }}
        />
        <div className="hidden sm:block absolute left-0 pointer-events-none z-[1]" style={{ top: 30 }}>
          <img src="/footer-shapes/footer-regular-left.webp" alt="" loading="lazy" decoding="async" />
        </div>
        <div className="hidden sm:block absolute left-0 pointer-events-none z-[1]" style={{ top: 0 }}>
          <img
            src="/footer-shapes/footer-solid-left.webp"
            alt=""
            loading="lazy"
            decoding="async"
            className="aeck-footer-bob"
          />
        </div>
        <div className="hidden sm:block absolute right-0 pointer-events-none z-[1]" style={{ top: 0 }}>
          <img
            src="/footer-shapes/footer-regular-right.webp"
            alt=""
            loading="lazy"
            decoding="async"
            className="aeck-footer-bob"
          />
        </div>
        <div className="hidden sm:block absolute right-0 pointer-events-none z-[1]" style={{ top: 30 }}>
          <img src="/footer-shapes/footer-solid-right.webp" alt="" loading="lazy" decoding="async" />
        </div>
        <div
          className="hidden sm:block absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none z-[1]"
          aria-hidden="true"
        >
          <img src="/footer-shapes/footer-shadow-shape.webp" alt="" loading="lazy" decoding="async" />
        </div>

        <div className="relative z-[2] max-w-[1280px] mx-auto px-5 sm:px-8 pt-14 pb-10">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:gap-x-8 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div className="col-span-2 lg:col-span-1">
              <ParabolLogo size={30} variant="light" />
              <p className="mt-4 max-w-[320px] text-sm leading-relaxed text-white/80">
                Nền tảng luyện thi trực tuyến đa kỳ thi — TSA · HSA · V-ACT · THPT Quốc gia. Giao
                diện tích hợp phong cách AECK, giữ trọn sức mạnh luyện thi của Parabol.
              </p>
            </div>

            <div>
              <h3 className="m-0 mb-4 text-sm font-black uppercase tracking-wider text-white">
                Các kỳ thi
              </h3>
              <ul className="m-0 list-none space-y-2.5 p-0 text-sm">
                {[
                  { value: 'TSA' as ExamTabFilter, label: 'Đánh giá tư duy (TSA)' },
                  { value: 'HSA' as ExamTabFilter, label: 'Đánh giá năng lực (HSA)' },
                  { value: 'VACT' as ExamTabFilter, label: 'Đánh giá năng lực (V-ACT)' },
                  { value: 'THPTQG' as ExamTabFilter, label: 'Tốt nghiệp THPTQG' },
                ].map((item) => (
                  <li key={item.value}>
                    <button
                      type="button"
                      onClick={() => selectExamTypeAndScroll(item.value)}
                      className="text-white/80 hover:text-white hover:underline cursor-pointer text-left"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="m-0 mb-4 text-sm font-black uppercase tracking-wider text-white">
                Tính năng
              </h3>
              <ul className="m-0 list-none space-y-2.5 p-0 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={openXpLeaderboard}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Bảng xếp hạng XP
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setRanksModalOpen(true)}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Lộ trình 6 Cấp bậc
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenBounty}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Truy nã câu khó
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setIdLookupOpen(true)}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Tra ID câu hỏi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Quản trị kho đề
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 lg:col-span-1">
              <h3 className="m-0 mb-4 text-sm font-black uppercase tracking-wider text-white">
                Pháp lý &amp; Hỗ trợ
              </h3>
              <ul className="m-0 list-none space-y-2.5 p-0 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTab('terms')}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Điều khoản sử dụng
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTab('privacy')}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Chính sách bảo mật
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTab('disclaimer')}
                    className="text-white/80 hover:text-white hover:underline cursor-pointer"
                  >
                    Miễn trừ trách nhiệm
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="text-[#fbbf24] font-bold hover:underline cursor-pointer"
                  >
                    🧋 Tiếp sức server &amp; đề thi
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {marqueeSupporters.length > 0 && (
            <div className="mt-10 overflow-hidden rounded-2xl border border-white/15 bg-white/5 py-2.5 px-3">
              <button
                type="button"
                onClick={() => setSupportModalOpen(true)}
                className="w-full text-left overflow-hidden cursor-pointer"
                title="Xem Bảng Vàng Tiếp Sức Parabol"
              >
                <div className="animate-parabol-marquee gap-8 text-xs text-white/85">
                  {[...marqueeSupporters, ...marqueeSupporters].map((sup, idx) => (
                    <span
                      key={`${sup.id}-footer-${idx}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>{sup.is_pinned ? '📌' : '🧋'}</span>
                      <strong className="text-white">{sup.display_name}</strong>
                      {sup.badge && (
                        <span className="rounded-full bg-[#fbbf24] px-2 py-0.5 text-[10px] font-black text-[#0a1330]">
                          {sup.badge}
                        </span>
                      )}
                      <span className="text-white/75">— &quot;{sup.message}&quot;</span>
                    </span>
                  ))}
                </div>
              </button>
            </div>
          )}
        </div>

        <div className="relative z-[2] border-t border-white/15">
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-white/70">
            <p className="m-0">
              © 2026 Parabol — Nền tảng luyện thi đánh giá năng lực &amp; tư duy trực tuyến.
            </p>
            <span className="font-mono text-xs text-white/55">AECK UI Integration Edition</span>
          </div>
        </div>
      </footer>

      {/* ============================================================
          ALL EXISTING BOPBOPTSA MODALS + NEW EXAM GUIDE MODAL
         ============================================================ */}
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
        initialTab={authInitialTab}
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

      <ExamGuideModal
        guide={activeGuide}
        onClose={() => setActiveGuide(null)}
        onSelectGuide={(nextGuide) => setActiveGuide(nextGuide)}
        onStartExamType={selectExamTypeAndScroll}
      />
    </div>
  );
};
