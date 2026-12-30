import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Flame,
  History,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Shield,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EXAM_GUIDES, type ExamGuide } from '../../../data/examGuides';
import { fetchUserAttempts } from '../../../lib/examService';
import type { TargetGoalPayload, UserProfile } from '../../../lib/profileService';
import type { AttemptRecord, Exam } from '../../../types/exam';
import { resolveExamSections } from '../../../utils/examSections';
import {
  getExamTypeMeta,
  getSubFiltersForExamType,
  MAIN_EXAM_TABS,
  normalizeExamType,
  type ExamTabFilter,
} from '../../../utils/examTypes';
import { AdmissionCompareModal } from '../../AdmissionCompareModal';
import { AuthModal } from '../../AuthModal';
import { ExamAccessLobbyModal } from '../../ExamAccessLobbyModal';
import { ExamModeModal } from '../../ExamModeModal';
import { LeaderboardModal } from '../../LeaderboardModal';
import { ParabolLogo } from '../../ParabolLogo';
import { RankBadge, XpProgressBar } from '../../RankBadge';
import { RanksModal } from '../../RanksModal';
import { StudentIdLookupModal } from '../../StudentIdLookupModal';
import { SupportModal } from '../../SupportModal';
import { TargetGoalModal } from '../../TargetGoalModal';
import { TargetGoalWidget } from '../../TargetGoalWidget';
import { ExamGuideModal } from '../ExamGuideModal';
import { TrongDongCanvas } from '../TrongDongCanvas';
import { ActivityHeatmapCard } from './ActivityHeatmapCard';
import { ExamCountdownCard } from './ExamCountdownCard';
import { ScoreProgressChart } from './ScoreProgressChart';
import { WaveBanner } from './WaveBanner';

export type StudySpaceTab = 'overview' | 'practice' | 'history' | 'guides';

interface StudySpacePageProps {
  exams: Exam[];
  loading: boolean;
  fromFallback: boolean;
  user: SupabaseUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  initialTab?: StudySpaceTab;
  initialExamType?: ExamTabFilter;
  onStartExam: (
    exam: Exam,
    targetSectionId?: string,
    mode?: 'exam' | 'practice',
    isTestMode?: boolean
  ) => void;
  onStartWeakPointPractice?: (virtualExam: Exam) => void;
  onRefresh: () => void;
  onBackHome: () => void;
  onOpenAdmin: () => void;
  onOpenBounty: () => void;
  onOpenWrongBook: () => void;
  onSignOut: () => void;
  onSaveTargetGoal: (goal: TargetGoalPayload) => Promise<void>;
  leaderboardRefreshKey: number;
}

function fmtViDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear()}`;
}

function fmtDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}p ${String(secs).padStart(2, '0')}s`;
}

export const StudySpacePage: React.FC<StudySpacePageProps> = ({
  exams,
  loading,
  fromFallback,
  user,
  profile,
  isAdmin,
  isSuperAdmin,
  initialTab = 'overview',
  initialExamType = 'ALL',
  onStartExam,
  onStartWeakPointPractice,
  onRefresh,
  onBackHome,
  onOpenAdmin,
  onOpenBounty,
  onOpenWrongBook,
  onSignOut,
  onSaveTargetGoal,
  leaderboardRefreshKey,
}) => {
  const [activeTab, setActiveTab] = useState<StudySpaceTab>(initialTab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // Exam filters inside Phòng Luyện
  const [selectedExamType, setSelectedExamType] = useState<ExamTabFilter>(initialExamType);
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyProctored, setOnlyProctored] = useState(false);
  const [onlyMultiSection, setOnlyMultiSection] = useState(false);

  // Attempts fetched from Supabase for the logged-in user
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);

  // Modals
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardInitialTab, setLeaderboardInitialTab] = useState<'xp' | 'exam'>('xp');
  const [leaderboardExam, setLeaderboardExam] = useState<Exam | null>(null);
  const [ranksModalOpen, setRanksModalOpen] = useState(false);
  const [targetGoalOpen, setTargetGoalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [pendingExam, setPendingExam] = useState<Exam | null>(null);
  const [modeSelectExam, setModeSelectExam] = useState<Exam | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [idLookupOpen, setIdLookupOpen] = useState(false);
  const [activeGuide, setActiveGuide] = useState<ExamGuide | null>(null);
  const [lobbyModalState, setLobbyModalState] = useState<{
    open: boolean;
    lockedExam?: Exam | null;
  }>({ open: false });

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const load = async () => {
      setLoadingAttempts(true);
      const res = await fetchUserAttempts(user.id);
      if (!cancelled) {
        setAttempts(res.attempts);
        setLoadingAttempts(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, leaderboardRefreshKey]);

  const effectiveAttempts = useMemo(
    () => (user?.id ? attempts : []),
    [user?.id, attempts]
  );

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  const [currentYear] = useState(() => new Date().getFullYear());
  const totalAttemptsCount = effectiveAttempts.length || (profile?.exams_completed ?? 0);
  const attemptsThisYear = useMemo(
    () =>
      effectiveAttempts.filter((a) => {
        if (!a.created_at) return false;
        return new Date(a.created_at).getFullYear() === currentYear;
      }).length,
    [effectiveAttempts, currentYear]
  );

  const recentAttempts = useMemo(
    () =>
      [...effectiveAttempts]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        )
        .slice(0, 5),
    [effectiveAttempts]
  );

  const examById = useMemo(() => {
    const map = new Map<string, Exam>();
    for (const ex of exams) map.set(ex.id, ex);
    return map;
  }, [exams]);

  const dynamicSubFilters = useMemo(
    () => getSubFiltersForExamType(selectedExamType),
    [selectedExamType]
  );

  const totalQuestions = useMemo(
    () => exams.reduce((sum, ex) => sum + (ex.questions?.length ?? 0), 0),
    [exams]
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
      if (onlyProctored && exam.anti_cheat === false) return false;
      if (onlyMultiSection && (exam.continuous_mode || resolveExamSections(exam).length <= 1)) {
        return false;
      }
      if (query) {
        const hay = `${exam.title} ${exam.description} ${exam.section ?? ''} ${normalizedType}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    });
  }, [exams, selectedExamType, selectedSection, searchQuery, onlyProctored, onlyMultiSection]);

  const userAvatar = user?.user_metadata?.avatar_url as string | undefined;
  const userDisplayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Thí sinh';
  const userEmail = user?.email || 'Chưa đăng nhập — chế độ xem trước';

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

  const switchTab = (tab: StudySpaceTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPracticeForType = (examType: ExamTabFilter) => {
    setSelectedExamType(examType);
    setSelectedSection('ALL');
    switchTab('practice');
  };

  const openXpLeaderboard = () => {
    setMobileMenuOpen(false);
    setLeaderboardExam(null);
    setLeaderboardInitialTab('xp');
    setLeaderboardOpen(true);
  };

  const sidebarItems: Array<{
    key: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active?: boolean;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      key: 'overview',
      label: 'Tổng quan',
      icon: LayoutGrid,
      active: activeTab === 'overview',
      onClick: () => switchTab('overview'),
    },
    {
      key: 'practice',
      label: 'Phòng Luyện',
      icon: BookOpen,
      active: activeTab === 'practice',
      badge: exams.length > 0 ? String(exams.length) : undefined,
      onClick: () => switchTab('practice'),
    },
    {
      key: 'history',
      label: 'Lịch sử thi',
      icon: History,
      active: activeTab === 'history',
      onClick: () => switchTab('history'),
    },
    {
      key: 'leaderboard',
      label: 'Bảng xếp hạng',
      icon: Trophy,
      onClick: openXpLeaderboard,
    },
    {
      key: 'ranks',
      label: 'Cấp bậc & XP',
      icon: Award,
      onClick: () => {
        setMobileMenuOpen(false);
        setRanksModalOpen(true);
      },
    },
    {
      key: 'bounty',
      label: 'Truy nã câu khó',
      icon: Flame,
      onClick: () => {
        setMobileMenuOpen(false);
        onOpenBounty();
      },
    },
    {
      key: 'wrongbook',
      label: 'Sổ tay câu sai',
      icon: BookMarked,
      onClick: () => {
        setMobileMenuOpen(false);
        onOpenWrongBook();
      },
    },
    {
      key: 'lookup',
      label: 'Tra ID câu hỏi',
      icon: Search,
      onClick: () => {
        setMobileMenuOpen(false);
        setIdLookupOpen(true);
      },
    },
    {
      key: 'compare',
      label: 'So kè cửa đỗ',
      icon: Compass,
      onClick: () => {
        setMobileMenuOpen(false);
        setCompareModalOpen(true);
      },
    },
    {
      key: 'guides',
      label: 'Cẩm nang kỳ thi',
      icon: FileText,
      active: activeTab === 'guides',
      onClick: () => switchTab('guides'),
    },
  ];

  const sidebarWidthClass = sidebarCollapsed ? 'md:w-[72px]' : 'md:w-[244px]';

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-[#0a1330] flex flex-col">
      <TrongDongCanvas />

      {/* ============================================================
          TOP STICKY HEADER (MATCHING AECK DASHBOARD SCREENSHOT)
         ============================================================ */}
      <header className="sticky top-0 z-40 h-16 w-full border-b border-gray-200/70 bg-white/90 backdrop-blur-md flex items-center">
        {/* Left Logo block synced with sidebar width */}
        <div
          className={`flex h-full shrink-0 items-center justify-between px-4 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:border-r md:border-gray-200/70 ${sidebarWidthClass}`}
        >
          <button
            type="button"
            onClick={onBackHome}
            title="Về trang chủ Parabol"
            className="flex items-center overflow-hidden cursor-pointer"
          >
            <ParabolLogo size={26} showText={!sidebarCollapsed} />
          </button>
        </div>

        {/* Right Header Area */}
        <div className="flex flex-1 items-center justify-between gap-2 px-3 sm:px-6 min-w-0">
          <div className="flex items-center gap-2">
            {/* Desktop sidebar collapse toggle */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
              className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-[#cd1627] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile drawer toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu Không gian học tập"
              className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="hidden sm:inline-block text-sm font-bold text-gray-400">
              Không gian học tập
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Streak / Completed counter */}
            <button
              type="button"
              onClick={() => switchTab('practice')}
              title="Số bài thi đã hoàn thành"
              className="inline-flex items-center gap-1 rounded-full bg-gray-50 border border-gray-200 px-2.5 py-1 text-xs font-bold text-gray-700 hover:border-[#cd1627]/40 hover:text-[#cd1627] transition-colors cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-[#cd1627]" />
              <span className="tabular-nums">{totalAttemptsCount}</span>
            </button>

            {(isAdmin || isSuperAdmin) && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#cd1627]/30 bg-red-50 px-3 py-1.5 text-xs font-bold text-[#cd1627] hover:bg-red-100 transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                {isSuperAdmin ? 'Super Admin' : 'Quản trị'}
              </button>
            )}

            {user ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 hover:bg-gray-50 transition-colors cursor-pointer"
                  aria-expanded={userMenuOpen}
                >
                  <span className="max-w-[140px] sm:max-w-[200px] truncate text-sm font-bold text-[#cd1627]">
                    {userDisplayName}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#cd1627] transition-transform ${
                      userMenuOpen ? 'rotate-180' : ''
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
                        onBackHome();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" /> Về trang chủ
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
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPendingExam(null);
                  setAuthNotice(null);
                  setAuthModalOpen(true);
                }}
                className="rounded-full bg-black px-4 py-1.5 text-xs sm:text-sm font-bold text-white hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ============================================================
          MOBILE DRAWER
         ============================================================ */}
      <div
        className={`md:hidden fixed inset-0 z-[65] bg-black/40 transition-opacity duration-300 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside
        aria-hidden={!mobileMenuOpen}
        className={`md:hidden fixed inset-y-0 left-0 z-[70] flex w-[84%] max-w-[300px] flex-col bg-white shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-gray-100 px-4">
          <ParabolLogo size={24} />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors cursor-pointer ${
                  item.active
                    ? 'bg-[#fef2f2] font-bold text-[#cd1627]'
                    : 'font-medium text-gray-700 hover:bg-gray-50 hover:text-[#cd1627]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-[#cd1627]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-gray-100 p-3 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSupportModalOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <span>🧋</span> Tiếp sức Parabol
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onBackHome();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-[#cd1627] hover:bg-red-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Về trang chủ
          </button>
        </div>
      </aside>

      {/* ============================================================
          BODY: COLLAPSIBLE LEFT SIDEBAR + MAIN CONTENT
         ============================================================ */}
      <div className="flex flex-1 relative z-10">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-gray-200/70 bg-white sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${sidebarWidthClass}`}
        >
          <nav className="flex-1 overflow-y-auto py-3 space-y-0.5 custom-scrollbar">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`relative flex w-full items-center gap-3 py-2.5 text-[14px] transition-colors cursor-pointer focus:outline-none ${
                    sidebarCollapsed ? 'justify-center px-0' : 'px-4'
                  } ${
                    item.active
                      ? 'bg-[#fef2f2] font-bold text-[#cd1627] border-r-[3px] border-[#cd1627]'
                      : 'font-medium text-gray-600 hover:bg-gray-50 hover:text-[#cd1627]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!sidebarCollapsed && (
                    <>
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-gray-100 py-3 space-y-0.5">
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              title={sidebarCollapsed ? 'Tiếp sức Parabol' : undefined}
              className={`flex w-full items-center gap-3 py-2 text-[13.5px] font-medium text-gray-600 hover:bg-gray-50 hover:text-[#cd1627] transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-4'
              }`}
            >
              <span className="text-base leading-none">🧋</span>
              {!sidebarCollapsed && <span className="truncate">Tiếp sức Parabol</span>}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              title={sidebarCollapsed ? 'Về trang chủ' : undefined}
              className={`flex w-full items-center gap-3 py-2 text-[13.5px] font-bold text-[#cd1627] hover:bg-red-50 transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-4'
              }`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Về trang chủ</span>}
            </button>
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 md:px-8 md:py-6">
          <div className="mx-auto max-w-[1220px]">
            {/* ── TAB: TỔNG QUAN ─────────────────────────────── */}
            {activeTab === 'overview' && (
              <div className="space-y-5 text-left">
                <ExamCountdownCard />

                <WaveBanner
                  over="Xin chào,"
                  title={userDisplayName}
                  lead={
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/40 bg-white/20 md:h-16 md:w-16">
                      {userAvatar ? (
                        <img
                          src={userAvatar}
                          alt={userDisplayName}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <UserIcon className="w-7 h-7 text-white" />
                      )}
                    </div>
                  }
                  subtitle={
                    <>
                      <span className="block truncate">{userEmail}</span>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Học sinh · {exams.length} đề sẵn sàng
                        </span>
                        {user && (
                          <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px]">
                            <RankBadge xp={profile?.xp ?? 0} compact />
                          </span>
                        )}
                      </div>
                    </>
                  }
                  side={
                    <div className="grid grid-cols-2 divide-x divide-[var(--wb-line)]">
                      <div className="pr-3">
                        <div className="text-xs text-white/75">Tổng bài đã làm</div>
                        <div className="mt-1 text-[26px] font-black leading-tight text-white">
                          {totalAttemptsCount}
                        </div>
                      </div>
                      <div className="pl-4">
                        <div className="text-xs text-white/75">Trong năm {currentYear}</div>
                        <div className="mt-1 text-[26px] font-black leading-tight text-white">
                          {attemptsThisYear}
                        </div>
                      </div>
                    </div>
                  }
                />

                {/* Daily Practice Bar */}
                <button
                  type="button"
                  onClick={() => switchTab('practice')}
                  className="group flex w-full items-center gap-4 rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#f3c3c8] md:p-5 cursor-pointer"
                >
                  <div className="daily-flame-idle flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50">
                    <Flame className="w-6 h-6 text-[#cd1627]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-black uppercase tracking-wide leading-none">
                      <span className="text-gray-900">PARABOL</span>{' '}
                      <span className="text-[#cd1627]">DAILY</span>
                    </div>
                    <div className="mt-1 text-sm text-gray-500">
                      Mỗi ngày một bài trong Phòng Luyện, giữ chuỗi thật dài
                    </div>
                  </div>
                  <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#cd1627] px-4 text-sm font-bold text-white transition-colors group-hover:bg-[#a8111f]">
                    Làm ngay
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>

                {/* Score Progress Line Chart */}
                <ScoreProgressChart
                  attempts={effectiveAttempts}
                  exams={exams}
                  onGoPractice={() => switchTab('practice')}
                />

                {/* 2-col row: Mục tiêu & Lộ trình + Bài thi gần đây */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {user ? (
                    <TargetGoalWidget
                      userId={user.id}
                      profile={profile}
                      exams={exams}
                      refreshKey={leaderboardRefreshKey}
                      onOpenModal={() => setTargetGoalOpen(true)}
                      onOpenCompare={() => setCompareModalOpen(true)}
                    />
                  ) : (
                    <div className="flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
                      <div>
                        <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3.5">
                          <h2 className="m-0 text-base font-black text-gray-800">
                            Đề nổi bật nên làm
                          </h2>
                          <button
                            type="button"
                            onClick={() => switchTab('practice')}
                            className="text-xs font-bold text-[#cd1627] hover:underline cursor-pointer"
                          >
                            Xem tất cả
                          </button>
                        </div>
                        <ul className="m-0 list-none space-y-1 p-0">
                          {exams.slice(0, 5).map((ex) => (
                            <li key={ex.id}>
                              <button
                                type="button"
                                onClick={() => handleEnterExam(ex)}
                                className="flex w-full items-center justify-between gap-3 py-2 text-left group cursor-pointer"
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                                  <span className="truncate text-sm font-medium text-gray-800 group-hover:text-[#cd1627]">
                                    {ex.title}
                                  </span>
                                </span>
                                <span className="shrink-0 text-xs font-mono text-gray-400">
                                  {ex.duration_minutes}p
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
                    <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3.5">
                      <h2 className="m-0 text-base font-black text-gray-800">Bài thi gần đây</h2>
                      <button
                        type="button"
                        onClick={() => switchTab('history')}
                        className="text-xs font-bold text-[#cd1627] hover:underline cursor-pointer"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    {loadingAttempts ? (
                      <div className="py-8 text-center text-xs text-gray-400">
                        Đang tải lịch sử...
                      </div>
                    ) : recentAttempts.length === 0 ? (
                      <div className="py-6 text-center">
                        <p className="m-0 text-xs text-gray-400">
                          {user
                            ? 'Bạn chưa hoàn thành bài thi nào.'
                            : 'Đăng nhập để lưu lại lịch sử làm bài và điểm số.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => switchTab('practice')}
                          className="mt-3 inline-flex items-center gap-1 rounded-full bg-red-50 px-3.5 py-1.5 text-xs font-bold text-[#cd1627] hover:bg-red-100 cursor-pointer"
                        >
                          Vào Phòng Luyện ngay
                        </button>
                      </div>
                    ) : (
                      <ul className="m-0 list-none space-y-1 p-0">
                        {recentAttempts.map((a, idx) => (
                          <li
                            key={a.id ?? `${a.exam_id}-${idx}`}
                            className="flex items-center justify-between gap-3 border-b border-gray-50 py-2 last:border-0"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300" />
                              <span className="truncate text-sm text-gray-700">
                                {examById.get(a.exam_id)?.title || a.exam_id}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2.5">
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-[#cd1627] tabular-nums">
                                {Number(a.score).toFixed(1)}
                              </span>
                              <span className="text-xs text-gray-400 tabular-nums">
                                {fmtViDate(a.created_at)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* 3-col Quick Access Row */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm flex flex-col">
                    <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-3">
                      <span className="text-sm font-black text-gray-800">Phòng Luyện</span>
                      <button
                        type="button"
                        onClick={() => switchTab('practice')}
                        className="text-xs font-bold text-[#cd1627] hover:underline cursor-pointer"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    {exams.length === 0 ? (
                      <p className="m-0 py-4 text-center text-xs text-gray-400">
                        Chưa có đề thi nào
                      </p>
                    ) : (
                      <ul className="m-0 list-none space-y-1.5 p-0 flex-1">
                        {exams.slice(0, 5).map((ex) => (
                          <li key={ex.id}>
                            <button
                              type="button"
                              onClick={() => handleEnterExam(ex)}
                              className="group flex w-full items-center gap-2 py-1 text-left cursor-pointer"
                            >
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                              <span className="truncate text-sm text-gray-700 group-hover:text-[#cd1627] transition-colors">
                                {ex.title}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm flex flex-col">
                    <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-3">
                      <span className="text-sm font-black text-gray-800">Cẩm nang kỳ thi</span>
                      <button
                        type="button"
                        onClick={() => switchTab('guides')}
                        className="text-xs font-bold text-[#cd1627] hover:underline cursor-pointer"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    <ul className="m-0 list-none space-y-1.5 p-0 flex-1">
                      {EXAM_GUIDES.slice(0, 5).map((guide) => (
                        <li key={guide.slug}>
                          <button
                            type="button"
                            onClick={() => setActiveGuide(guide)}
                            className="group flex w-full items-center gap-2 py-1 text-left cursor-pointer"
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span className="truncate text-sm text-gray-700 group-hover:text-[#cd1627] transition-colors">
                              {guide.title}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm flex flex-col">
                    <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-3">
                      <span className="text-sm font-black text-gray-800">Công cụ nhanh</span>
                    </div>
                    <div className="space-y-1.5 flex-1">
                      {[
                        { label: 'Truy nã câu khó', icon: Flame, onClick: onOpenBounty },
                        { label: 'Bảng xếp hạng XP', icon: Trophy, onClick: openXpLeaderboard },
                        { label: 'Tra ID câu hỏi', icon: Search, onClick: () => setIdLookupOpen(true) },
                        { label: 'So kè cửa đỗ', icon: Compass, onClick: () => setCompareModalOpen(true) },
                        { label: 'Sổ tay câu sai', icon: BookMarked, onClick: onOpenWrongBook },
                      ].map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <button
                            key={tool.label}
                            type="button"
                            onClick={tool.onClick}
                            className="group flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm font-medium text-gray-700 hover:bg-red-50 hover:text-[#cd1627] transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Icon className="w-4 h-4 text-[#cd1627]" />
                              {tool.label}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#cd1627]" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Activity Heatmap */}
                <ActivityHeatmapCard attempts={effectiveAttempts} />
              </div>
            )}

            {/* ── TAB: PHÒNG LUYỆN (FULL KHO ĐỀ THI) ────────────── */}
            {activeTab === 'practice' && (
              <div className="space-y-5 text-left">
                <WaveBanner
                  compact
                  over="Kho đề trực tuyến"
                  title="Phòng Luyện"
                  subtitle={
                    <>
                      Hiển thị <strong className="text-white">{filteredExams.length}</strong> /{' '}
                      {exams.length} đề thi ({totalQuestions.toLocaleString('vi-VN')} câu hỏi) —
                      TSA, HSA, V-ACT &amp; THPTQG.
                    </>
                  }
                  actions={
                    <>
                      {fromFallback && (
                        <span className="rounded-full bg-[#fbbf24] px-3 py-1 text-xs font-black text-[#0a1330]">
                          Đề mẫu mặc định
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={onRefresh}
                        disabled={loading}
                        className="wave-banner-solid wave-banner-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                        />
                        Làm mới kho đề
                      </button>
                    </>
                  }
                />

                {/* Filter Card */}
                <div className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2">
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
                          className={`rounded-full px-4 py-2 text-xs sm:text-[13px] font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#cd1627] text-white border-[#cd1627] shadow-xs'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-[#cd1627]/40 hover:text-[#cd1627]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5" role="tablist">
                    {dynamicSubFilters.map((item) => {
                      const active = selectedSection === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedSection(item.value)}
                          className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0a1330] text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-1">
                    <div className="flex flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 focus-within:border-[#cd1627] focus-within:bg-white transition-colors">
                      <Search className="w-4 h-4 text-gray-400 shrink-0" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm đề thi TSA, HSA, V-ACT, THPTQG..."
                        aria-label="Tìm kiếm đề thi"
                        className="w-full bg-transparent text-sm text-gray-800 placeholder:text-gray-400 outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Xóa tìm kiếm"
                          className="rounded-full p-0.5 text-gray-400 hover:text-[#cd1627] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOnlyProctored((v) => !v)}
                        className={`mode-pill !py-2 !px-3 !text-xs ${onlyProctored ? 'is-active' : ''}`}
                      >
                        <Shield className="w-3 h-3" /> Giám sát nghiêm túc
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyMultiSection((v) => !v)}
                        className={`mode-pill !py-2 !px-3 !text-xs ${onlyMultiSection ? 'is-active' : ''}`}
                      >
                        <Layers className="w-3 h-3" /> Nhiều phần thi
                      </button>
                    </div>
                  </div>
                </div>

                {/* Exam Grid */}
                {loading ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-48 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredExams.length === 0 ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center shadow-sm">
                    <p className="m-0 text-sm font-bold text-gray-800">
                      {exams.length === 0
                        ? 'Chưa có đề thi nào trong hệ thống.'
                        : 'Không tìm thấy đề thi phù hợp với bộ lọc hiện tại.'}
                    </p>
                    {exams.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedExamType('ALL');
                          setSelectedSection('ALL');
                          setSearchQuery('');
                          setOnlyProctored(false);
                          setOnlyMultiSection(false);
                        }}
                        className="mt-4 rounded-full bg-[#cd1627] px-5 py-2 text-xs font-bold text-white hover:bg-[#a8111f] cursor-pointer"
                      >
                        Đặt lại bộ lọc
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {filteredExams.map((exam) => {
                      const typeMeta = getExamTypeMeta(normalizeExamType(exam.exam_type));
                      const sectionsCount = resolveExamSections(exam).length;
                      const isSequentialMulti = !exam.continuous_mode && sectionsCount > 1;
                      return (
                        <article
                          key={exam.id}
                          className="group flex flex-col justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-[#cd1627]/40 hover:shadow-md"
                        >
                          <div>
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.shortLabel}
                                </span>
                                <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700 truncate">
                                  {exam.section || 'Tổng hợp'}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2.5 text-xs font-bold text-gray-500 font-mono">
                                <span className="inline-flex items-center gap-1">
                                  <FileText className="w-3.5 h-3.5 text-[#cd1627]" />
                                  {exam.questions.length}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-[#cd1627]" />
                                  {exam.duration_minutes}p
                                </span>
                              </div>
                            </div>

                            <h3 className="m-0 text-[16px] font-black text-gray-900 leading-snug line-clamp-2 group-hover:text-[#cd1627] transition-colors">
                              {exam.title}
                            </h3>

                            {exam.description && (
                              <p className="m-0 mt-1.5 text-[13px] text-gray-500 line-clamp-2 leading-relaxed">
                                {exam.description}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                              {Boolean(exam.access_code) && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                  🔒 Ca thi có mã
                                </span>
                              )}
                              {exam.anti_cheat !== false && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#cd1627]">
                                  <Shield className="w-3 h-3" /> Giám sát 5 lớp
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                                <Layers className="w-3 h-3 text-[#cd1627]" />
                                {isSequentialMulti
                                  ? `${sectionsCount} phần nối tiếp`
                                  : `Liền mạch ${exam.questions.length} câu`}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                            <button
                              type="button"
                              onClick={() => {
                                setLeaderboardExam(exam);
                                setLeaderboardInitialTab('exam');
                                setLeaderboardOpen(true);
                              }}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 hover:text-[#cd1627] transition-colors cursor-pointer"
                            >
                              <Trophy className="w-3.5 h-3.5 text-amber-500" />
                              BXH
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEnterExam(exam)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#cd1627] px-4 py-2 text-xs sm:text-[13px] font-bold text-white hover:bg-[#a8111f] transition-colors cursor-pointer"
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
            )}

            {/* ── TAB: LỊCH SỬ THI ──────────────────────────────── */}
            {activeTab === 'history' && (
              <div className="space-y-5 text-left">
                <WaveBanner
                  compact
                  over="Hồ sơ luyện tập"
                  title="Lịch sử thi"
                  subtitle={`Tổng cộng ${effectiveAttempts.length} lượt thi đã ghi nhận trong tài khoản của bạn.`}
                />

                {!user ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
                    <p className="m-0 text-sm font-bold text-gray-800">
                      Vui lòng đăng nhập để xem lịch sử làm bài cá nhân.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingExam(null);
                        setAuthNotice(null);
                        setAuthModalOpen(true);
                      }}
                      className="mt-4 rounded-full bg-[#cd1627] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#a8111f] cursor-pointer"
                    >
                      Đăng nhập ngay
                    </button>
                  </div>
                ) : loadingAttempts ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-400 shadow-sm">
                    Đang tải lịch sử thi...
                  </div>
                ) : effectiveAttempts.length === 0 ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center shadow-sm">
                    <p className="m-0 text-sm font-bold text-gray-800">
                      Chưa có lượt thi nào được lưu.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchTab('practice')}
                      className="mt-4 rounded-full bg-[#cd1627] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#a8111f] cursor-pointer"
                    >
                      Vào Phòng Luyện
                    </button>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                          <tr>
                            <th className="px-4 py-3">Đề thi</th>
                            <th className="px-4 py-3 text-center">Điểm</th>
                            <th className="px-4 py-3 text-center">Số câu đúng</th>
                            <th className="px-4 py-3 text-center">Thời gian</th>
                            <th className="px-4 py-3 text-center">Ngày nộp</th>
                            <th className="px-4 py-3 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {effectiveAttempts.map((attempt, idx) => {
                            const exam = examById.get(attempt.exam_id);
                            return (
                              <tr
                                key={attempt.id ?? `${attempt.exam_id}-${idx}`}
                                className="hover:bg-gray-50/70"
                              >
                                <td className="px-4 py-3 font-bold text-gray-800 max-w-[300px] truncate">
                                  {exam?.title || attempt.exam_id}
                                </td>
                                <td className="px-4 py-3 text-center font-black text-[#cd1627] tabular-nums">
                                  {Number(attempt.score).toFixed(2)}
                                </td>
                                <td className="px-4 py-3 text-center text-gray-600 tabular-nums">
                                  {attempt.correct_count}/{attempt.total_questions}
                                </td>
                                <td className="px-4 py-3 text-center text-gray-600 tabular-nums">
                                  {fmtDuration(attempt.time_spent_seconds)}
                                </td>
                                <td className="px-4 py-3 text-center text-gray-500 tabular-nums">
                                  {fmtViDate(attempt.created_at)}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {exam && (
                                    <button
                                      type="button"
                                      onClick={() => handleEnterExam(exam)}
                                      className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-[#cd1627] hover:bg-[#cd1627] hover:text-white transition-colors cursor-pointer"
                                    >
                                      Làm lại
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB: CẨM NANG KỲ THI ──────────────────────────── */}
            {activeTab === 'guides' && (
              <div className="space-y-5 text-left">
                <WaveBanner
                  compact
                  over="Tài liệu tham khảo"
                  title="Cẩm nang kỳ thi"
                  subtitle="Lịch thi, cấu trúc đề, cách tính điểm IRT và quy trình đăng ký TSA & HSA."
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {EXAM_GUIDES.map((guide) => (
                    <button
                      key={guide.slug}
                      type="button"
                      onClick={() => setActiveGuide(guide)}
                      className="group flex h-full flex-col rounded-2xl border border-gray-100 bg-white p-5 text-left shadow-sm transition-all hover:border-[#cd1627]/40 hover:shadow-md cursor-pointer"
                    >
                      <span className="self-start rounded-full bg-[#fff1cc] border border-amber-300 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#0a1330]">
                        {guide.eyebrow}
                      </span>
                      <span className="mt-3 text-[15.5px] font-black leading-snug text-gray-900 group-hover:text-[#cd1627] transition-colors">
                        {guide.title}
                      </span>
                      <span className="mt-2 text-xs leading-relaxed text-gray-500 line-clamp-3">
                        {guide.description}
                      </span>
                      <span className="mt-auto pt-4 inline-flex items-center gap-1 text-xs font-bold text-[#cd1627]">
                        Đọc chi tiết
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* User XP bar hidden helper if needed on mobile */}
      {user && (
        <div className="sr-only">
          <XpProgressBar xp={profile?.xp ?? 0} showLabel={false} />
        </div>
      )}

      {/* ============================================================
          MODALS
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
        onStartExamType={openPracticeForType}
      />
    </div>
  );
};
