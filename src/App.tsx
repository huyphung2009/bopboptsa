import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import { AchievementToast } from './components/AchievementToast';
import { AdminPage } from './components/AdminPage';
import { AuthModal } from './components/AuthModal';
import { BountyBoardPage } from './components/BountyBoardPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamRoom } from './components/ExamRoom';
import { HomePage } from './components/HomePage';
import { LoadingScreen } from './components/LoadingScreen';
import { LeaderboardModal } from './components/LeaderboardModal';
import { OmikujiModal } from './components/OmikujiModal';
import { ResultView, type XpAwardSummary } from './components/ResultView';
import { ExamHistory, StudentDashboard } from './components/StudentPages';
import { WrongNotebookModal } from './components/WrongNotebookModal';
import { WorkspaceShell, type WorkspacePage } from './components/WorkspaceShell';
import type { ExamTrackId } from './constants/examTracks';
import { EXAM_TRACKS } from './constants/examTracks';
import { evaluateAndUnlockAchievements } from './lib/achievementService';
import { recordQuestionStats } from './lib/bountyService';
import { IrtVisibilityContext } from './lib/irtVisibility';
import { fetchExams, fetchUserAttemptForReview, getLeaderboard, submitAttempt } from './lib/examService';
import {
  awardExamXp,
  checkAdminRole,
  fetchOrCreateProfile,
  updateUserTargetGoal,
  type TargetGoalPayload,
  type UserProfile,
} from './lib/profileService';
import { supabase } from './lib/supabase';
import type { Exam, ExamAttemptResult, UserAnswers } from './types/exam';
import type { AchievementDefinition } from './utils/achievements';
import { calculateEarnedXp } from './utils/ranks';
import { gradeExam } from './utils/scoring';
import { markMistakesResolved } from './utils/weakPointGenerator';

type ViewMode = 'home' | 'exam' | 'result' | 'admin' | 'bounty' | 'dashboard' | 'history' | 'workspace';

function getDisplayNameFromUser(user: User | null): string {
  if (!user) return '';
  return (
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split('@')[0] ||
    ''
  );
}

export function App() {
  const [isPreloading, setIsPreloading] = useState(true);
  const [view, setView] = useState<ViewMode>('home');
  const [workspacePage, setWorkspacePage] = useState<WorkspacePage>('practice');
  const [activeTrack, setActiveTrack] = useState<ExamTrackId>('TSA');
  const [workspaceReturnPage, setWorkspaceReturnPage] = useState<WorkspacePage>('practice');
  const [exams, setExams] = useState<Exam[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [fromFallback, setFromFallback] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [irtHidden, setIrtHidden] = useState(true);
  const [irtSettingsError, setIrtSettingsError] = useState<string | null>(null);

  const loadIrtSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('app_settings').select('hide_irt').eq('id', 1).single();
      if (error || typeof data?.hide_irt !== 'boolean') throw error ?? new Error('Thiếu cấu hình IRT');
      setIrtHidden(data.hide_irt);
      setIrtSettingsError(null);
    } catch {
      setIrtHidden(true);
      setIrtSettingsError('Không tải được cấu hình IRT. Điểm đang được ẩn.');
    }
  }, []);

  useEffect(() => {
    void loadIrtSettings();
    const onFocus = () => void loadIrtSettings();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(onFocus, 30000);
    return () => { window.removeEventListener('focus', onFocus); window.clearInterval(timer); };
  }, [loadIrtSettings]);

  const updateIrtHidden = async (hidden: boolean) => {
    const { error } = await supabase.from('app_settings').update({ hide_irt: hidden }).eq('id', 1).select().single();
    if (error) throw new Error(error.message);
    setIrtHidden(hidden);
    setIrtSettingsError(null);
  };

  const [studentName, setStudentName] = useState('');
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string | undefined>(undefined);
  const [examMode, setExamMode] = useState<'exam' | 'practice'>('exam');
  const [attemptResult, setAttemptResult] = useState<ExamAttemptResult | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState<import('./types/exam').AttemptRecord | null>(null);
  const [xpAward, setXpAward] = useState<XpAwardSummary | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>('saving');
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);
  const [globalAuthOpen, setGlobalAuthOpen] = useState(false);
  const [globalAuthNotice, setGlobalAuthNotice] = useState<string | null>(null);
  const [unlockedToasts, setUnlockedToasts] = useState<AchievementDefinition[]>([]);
  const [wrongBookOpen, setWrongBookOpen] = useState(false);
  const [omikujiOpen, setOmikujiOpen] = useState(false);
  const [isMistakePractice, setIsMistakePractice] = useState(false);
  const [isTestMode, setIsTestMode] = useState(false);

  // Enforce crisp light theme
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('bopbop-theme');
  }, []);

  const syncUserProfileAndRole = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      return;
    }

    const displayName = getDisplayNameFromUser(currentUser);
    if (displayName) setStudentName(displayName);
    const avatarUrl = (currentUser.user_metadata?.avatar_url as string | undefined) ?? null;

    const [prof, role] = await Promise.all([
      fetchOrCreateProfile({
        userId: currentUser.id,
        fullName: displayName || null,
        avatarUrl,
      }),
      checkAdminRole(currentUser.email),
    ]);

    setProfile(prof);
    setIsAdmin(role.isAdmin);
    setIsSuperAdmin(role.isSuperAdmin);
  }, []);

  // Sync Supabase Auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      void syncUserProfileAndRole(currentUser);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      void syncUserProfileAndRole(currentUser);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [syncUserProfileAndRole]);

  const loadExams = useCallback(async () => {
    setLoadingExams(true);
    const res = await fetchExams();
    setExams(res.exams);
    setFromFallback(res.fromFallback);
    setLoadingExams(false);
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setStudentName('');
  };

  const handleSaveTargetGoal = async (goal: TargetGoalPayload) => {
    if (!user) return;
    await updateUserTargetGoal(user.id, goal);
    setProfile((prev) =>
      prev
        ? { ...prev, ...goal }
        : {
            id: user.id,
            xp: 0,
            exams_completed: 0,
            full_name: getDisplayNameFromUser(user) || null,
            avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
            ...goal,
          }
    );
  };

  const handleStartExam = (
    exam: Exam,
    targetSectionId?: string,
    mode: 'exam' | 'practice' = 'exam',
    testMode = false
  ) => {
    if (!user) {
      setGlobalAuthNotice('Vui lòng đăng nhập tài khoản để làm bài và xem lời giải');
      setGlobalAuthOpen(true);
      return;
    }
    const allowedTestMode = Boolean(testMode && (isAdmin || isSuperAdmin));
    setActiveExam(exam);
    setActiveSectionId(targetSectionId);
    setExamMode(mode);
    setIsMistakePractice(false);
    setIsTestMode(allowedTestMode);
    setAttemptResult(null);
    setXpAward(null);
    setView('exam');
  };

  const handleSubmitExam = async (
    answers: UserAnswers,
    timeSpentSeconds: number,
    targetSectionId?: string,
    proctoring?: {
      violationCount: number;
      isFlagged: boolean;
      violationLogs?: import('./types/exam').ViolationLogEntry[];
    },
    questionTimes?: Record<string, number>
  ) => {
    if (!activeExam) return;
    const resolvedName =
      studentName.trim() || getDisplayNameFromUser(user) || 'Thí sinh ẩn danh';
    const violationCount = proctoring?.violationCount ?? 0;
    const isFlagged = Boolean(proctoring?.isFlagged || violationCount > 3);

    const graded = gradeExam(
      activeExam,
      resolvedName,
      answers,
      timeSpentSeconds,
      targetSectionId
    );
    const result: ExamAttemptResult = {
      ...graded,
      questionTimes,
      violationCount,
      isFlagged,
      violationLogs: proctoring?.violationLogs,
    };

    const sectionDuration = targetSectionId
      ? activeExam.sections?.find((s) => s.id === targetSectionId)?.duration_minutes
      : activeExam.sections && activeExam.sections.length > 0
        ? activeExam.sections.reduce((sum, s) => sum + (s.duration_minutes || 0), 0)
        : undefined;
    const allowedDurationSeconds =
      Number(sectionDuration || activeExam.duration_minutes || 60) * 60;

    const earnedXp = calculateEarnedXp(
      result.score100,
      result.correctCount,
      result.timeSpentSeconds,
      allowedDurationSeconds
    );
    setAttemptResult(result);
    setSaveStatus('saving');
    setSaveError(undefined);
    setView('result');

    const avatarUrl = (user?.user_metadata?.avatar_url as string | undefined) ?? null;

    if (isMistakePractice || isTestMode) {
      if (isMistakePractice) {
        const resolvedIds = Object.entries(result.questionResults)
          .filter(([, qr]) => qr.isFullCorrect)
          .map(([qId]) => qId);
        markMistakesResolved(resolvedIds);
      }
      setXpAward(null);
      setSaveStatus('saved');
      return;
    }

    if (isFlagged) {
      // Flagged attempt: do NOT award XP
      setXpAward(null);
    } else if (user) {
      const xpRes = await awardExamXp({
        userId: user.id,
        earnedXp,
        fullName: resolvedName,
        avatarUrl,
      });
      setXpAward({
        earnedXp,
        previousXp: xpRes.previousXp,
        newXp: xpRes.newXp,
        isGuest: false,
      });
      setProfile((prev) => ({
        id: user.id,
        xp: xpRes.newXp,
        exams_completed: xpRes.examsCompleted,
        full_name: resolvedName,
        avatar_url: avatarUrl ?? prev?.avatar_url,
      }));
    } else {
      setXpAward({
        earnedXp,
        previousXp: 0,
        newXp: earnedXp,
        isGuest: true,
      });
    }

    const res = await submitAttempt({
      exam_id: result.examId,
      student_name: result.studentName,
      status: examMode === 'practice' || isMistakePractice ? 'practice' : 'exam',
      score: result.score100,
      correct_count: result.correctCount,
      total_questions: result.totalQuestions,
      time_spent_seconds: result.timeSpentSeconds,
      violation_count: violationCount,
      is_flagged: isFlagged,
      violation_logs: proctoring?.violationLogs ?? null,
      user_answers: answers,
      question_times: questionTimes,
      user_id: user?.id ?? null,
      avatar_url: avatarUrl,
    });

    if (res.ok) {
      setSaveStatus('saved');
      setLeaderboardRefreshKey((k) => k + 1);
      void getLeaderboard(result.examId);

      if (!isFlagged) {
        void recordQuestionStats({
          exam: activeExam,
          answers,
          targetSectionId,
        });
      }

      if (!isFlagged && user) {
        const sectionDuration = targetSectionId
          ? activeExam.sections?.find((s) => s.id === targetSectionId)?.duration_minutes
          : undefined;
        const allowedDurationSeconds =
          Number(sectionDuration ?? activeExam.duration_minutes ?? 60) * 60;

        void evaluateAndUnlockAchievements({
          userId: user.id,
          score100: result.score100,
          timeSpentSeconds: result.timeSpentSeconds,
          allowedDurationSeconds,
          submittedAt: new Date(),
          examsCompletedFallback: (profile?.exams_completed ?? 0) + 1,
        }).then((newlyUnlocked) => {
          if (newlyUnlocked.length > 0) {
            setUnlockedToasts((prev) => [...prev, ...newlyUnlocked]);
            setTimeout(() => {
              const ids = new Set(newlyUnlocked.map((a) => a.id));
              setUnlockedToasts((prev) => prev.filter((a) => !ids.has(a.id)));
            }, 7000);
          }
        });
      }
    } else {
      setSaveStatus('error');
      setSaveError(res.errorMessage);
    }
  };

  const startCustomPracticeExam = (virtualExam: Exam) => {
    setActiveExam(virtualExam);
    setActiveSectionId(undefined);
    setExamMode('practice');
    setIsMistakePractice(true);
    setIsTestMode(false);
    setAttemptResult(null);
    setXpAward(null);
    setView('exam');
  };

  const openSavedAttempt = async (attemptId: string) => {
    if (!user) { setGlobalAuthOpen(true); return; }
    const response = await fetchUserAttemptForReview(user.id, attemptId);
    const record = response.attempt;
    const exam = record ? exams.find((item) => item.id === record.exam_id) : undefined;
    if (!record || !exam) {
      setGlobalAuthNotice(response.errorMessage ?? 'Không tìm thấy đề thi để xem lại.');
      setGlobalAuthOpen(true);
      return;
    }
    const result = gradeExam(exam, record.student_name, record.user_answers ?? {}, record.time_spent_seconds);
    setActiveExam(exam);
    setAttemptResult({ ...result, submittedAt: record.created_at ?? new Date().toISOString(), avatarUrl: record.avatar_url, violationCount: record.violation_count, isFlagged: record.is_flagged, questionTimes: record.question_times ?? undefined });
    setReviewAttempt(record);
    setWorkspaceReturnPage(view === 'workspace' ? workspacePage : 'history');
    setSaveStatus('saved');
    setSaveError(undefined);
    setXpAward(null);
    setIsTestMode(false);
    setView('result');
  };

  if (isPreloading) {
    return (
      <LoadingScreen
        delayMs={1700}
        fadeMs={400}
        onComplete={() => setIsPreloading(false)}
      />
    );
  }

  if (view === 'bounty') {
    return (
      <>
        <BountyBoardPage
          exams={exams}
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          isSuperAdmin={isSuperAdmin}
        onBackHome={() => { setView(user ? 'workspace' : 'home'); setWorkspacePage(workspaceReturnPage); }}
          onRequireAuth={(notice) => {
            setGlobalAuthNotice(notice);
            setGlobalAuthOpen(true);
          }}
        />
        <AuthModal
          isOpen={globalAuthOpen}
          onClose={() => {
            setGlobalAuthOpen(false);
            setGlobalAuthNotice(null);
          }}
          notice={globalAuthNotice}
        />
        <WrongNotebookModal
          isOpen={wrongBookOpen}
          userId={user?.id}
          exams={exams}
          refreshKey={leaderboardRefreshKey}
          onClose={() => setWrongBookOpen(false)}
          onRequireAuth={() => {
            setGlobalAuthNotice('Vui lòng đăng nhập tài khoản để xem Sổ tay câu sai');
            setGlobalAuthOpen(true);
          }}
        />
        <OmikujiModal
          isOpen={omikujiOpen}
          onClose={() => setOmikujiOpen(false)}
          onProceedToExam={() => {
            setOmikujiOpen(false);
            setView('home');
          }}
        />
      </>
    );
  }

  if (view === 'admin') {
    return (
      <ErrorBoundary onReset={() => setView('home')}>
        <AdminPage
          userEmail={user?.email}
          isAdmin={isAdmin}
          isSuperAdmin={isSuperAdmin}
          irtHidden={irtHidden}
          irtSettingsError={irtSettingsError}
          onUpdateIrtHidden={updateIrtHidden}
          onBackHome={() => setView('home')}
          onTestExam={(exam) => handleStartExam(exam, undefined, 'exam', true)}
          onExamCreated={() => {
            loadExams();
          }}
        />
      </ErrorBoundary>
    );
  }

  if (view === 'workspace' && user) {
    const pageTitle = ({ dashboard: 'Tổng quan', practice: 'Phòng luyện TSA', history: 'Lịch sử thi', notebook: 'Sổ tay câu sai', leaderboard: 'Bảng xếp hạng', admin: 'Quản trị' } as Record<WorkspacePage, string>)[workspacePage];
    const move = (page: WorkspacePage) => {
      setWorkspacePage(page);
      if (page === 'admin') setView('admin');
    };
    return <WorkspaceShell key={`${workspacePage}-${activeTrack}`} page={workspacePage} title={pageTitle} userName={getDisplayNameFromUser(user) || 'Thí sinh'} avatarUrl={user.user_metadata?.avatar_url as string | undefined} xp={profile?.xp} track={activeTrack} onTrackChange={(track) => setActiveTrack(track)} isAdmin={isAdmin || isSuperAdmin} onHome={() => setView('home')} onNavigate={move} onSignOut={handleSignOut}>
       {workspacePage === 'dashboard' ? <StudentDashboard userId={user.id} exams={exams} track={activeTrack} onBack={() => setWorkspacePage('practice')} /> : workspacePage === 'history' ? <ExamHistory userId={user.id} exams={exams} onBack={() => setWorkspacePage('practice')} onOpenAttempt={openSavedAttempt} /> : workspacePage === 'leaderboard' ? <div className="mx-auto max-w-6xl p-4 lg:p-5"><LeaderboardModal isOpen exams={exams} currentUserId={user.id} refreshKey={leaderboardRefreshKey} onClose={() => setWorkspacePage('practice')} /></div> : workspacePage === 'notebook' ? <div className="mx-auto max-w-6xl p-4 lg:p-5"><WrongNotebookModal isOpen inline userId={user.id} exams={exams} refreshKey={leaderboardRefreshKey} onClose={() => setWorkspacePage('practice')} onStartMistakePractice={startCustomPracticeExam} /></div> : <HomePage presentation="workspace" track={activeTrack} onTrackChange={setActiveTrack} exams={exams} loading={loadingExams} fromFallback={fromFallback} user={user} profile={profile} isAdmin={isAdmin} isSuperAdmin={isSuperAdmin} onStartExam={handleStartExam} onStartWeakPointPractice={startCustomPracticeExam} onRefresh={loadExams} onOpenAdmin={() => setView('admin')} onOpenBounty={() => setView('bounty')} onOpenStudentDashboard={() => setWorkspacePage('dashboard')} onOpenExamHistory={() => setWorkspacePage('history')} onEnterWorkspace={() => setWorkspacePage('practice')} onOpenWrongBook={() => setWorkspacePage('notebook')} onSignOut={handleSignOut} onSaveTargetGoal={handleSaveTargetGoal} leaderboardRefreshKey={leaderboardRefreshKey} />}
    </WorkspaceShell>;
  }

  if ((view === 'dashboard' || view === 'history') && user) {
    const onBack = () => setView('home');
    return <div key={view} className="animate-view-enter">{view === 'dashboard'
      ? <StudentDashboard userId={user.id} exams={exams} onBack={onBack} />
      : <ExamHistory userId={user.id} exams={exams} onBack={() => { setWorkspacePage('history'); setView('workspace'); }} onOpenAttempt={openSavedAttempt} />}</div>;
  }

  if (view === 'exam' && activeExam) {
    const resolvedName =
      studentName.trim() || getDisplayNameFromUser(user) || 'Thí sinh';
    return (
      <ExamRoom
        exam={activeExam}
        studentName={resolvedName}
        targetSectionId={activeSectionId}
        mode={examMode}
        isTestMode={isTestMode}
        onSubmit={handleSubmitExam}
        onExit={() => setView('home')}
      />
    );
  }

  if (view === 'result' && activeExam && attemptResult) {
    return (
      <>
          <IrtVisibilityContext.Provider value={{ hidden: irtHidden, isSuperAdmin }}><div style={{ '--track-primary': EXAM_TRACKS[activeTrack].primary, '--track-hover': EXAM_TRACKS[activeTrack].hover, '--track-soft': EXAM_TRACKS[activeTrack].soft } as React.CSSProperties}><ResultView
          exam={activeExam}
          exams={exams}
          result={attemptResult}
          reviewAttemptId={reviewAttempt?.id}
          userId={user?.id}
          isAuthenticated={Boolean(user)}
          saveStatus={saveStatus}
          saveError={saveError}
          xpAward={xpAward}
          isTestMode={isTestMode}
          leaderboardRefreshKey={leaderboardRefreshKey}
          onBackHome={() => setView('home')}
          onRetry={() => { setReviewAttempt(null); handleStartExam(activeExam, activeSectionId, examMode, isTestMode); }}
          onStartWeakPointPractice={startCustomPracticeExam}
           onOpenWrongBook={() => { setWrongBookOpen(false); if (user) { setWorkspacePage('notebook'); setView('workspace'); } else { setGlobalAuthOpen(true); } }}
          onRequireAuth={(notice) => {
            setGlobalAuthNotice(notice);
            setGlobalAuthOpen(true);
          }}
        /></div></IrtVisibilityContext.Provider>
        <AuthModal
          isOpen={globalAuthOpen}
          onClose={() => {
            setGlobalAuthOpen(false);
            setGlobalAuthNotice(null);
          }}
          notice={globalAuthNotice}
        />
        <AchievementToast
          achievements={unlockedToasts}
          onDismiss={(id) =>
            setUnlockedToasts((prev) => prev.filter((item) => item.id !== id))
          }
        />
        <WrongNotebookModal
          isOpen={wrongBookOpen}
          userId={user?.id}
          exams={exams}
          refreshKey={leaderboardRefreshKey}
          onClose={() => setWrongBookOpen(false)}
          onRequireAuth={() => {
            setGlobalAuthNotice('Vui lòng đăng nhập tài khoản để xem Sổ tay câu sai');
            setGlobalAuthOpen(true);
          }}
        />
        <OmikujiModal
          isOpen={omikujiOpen}
          onClose={() => setOmikujiOpen(false)}
          onProceedToExam={() => {
            setOmikujiOpen(false);
            handleStartExam(activeExam, activeSectionId, examMode);
          }}
        />
      </>
    );
  }

  return (
    <>
      <IrtVisibilityContext.Provider value={{ hidden: irtHidden, isSuperAdmin }}><div key={view} className="animate-view-enter"><HomePage
        exams={exams}
        loading={loadingExams}
        fromFallback={fromFallback}
        user={user}
        profile={profile}
        isAdmin={isAdmin}
        isSuperAdmin={isSuperAdmin}
        onStartExam={handleStartExam}
        onStartWeakPointPractice={startCustomPracticeExam}
        onRefresh={loadExams}
        onOpenAdmin={() => setView('admin')}
        onOpenBounty={() => setView('bounty')}
        onOpenStudentDashboard={() => user ? setView('dashboard') : setGlobalAuthOpen(true)}
        onOpenExamHistory={() => user ? setView('history') : setGlobalAuthOpen(true)}
        onEnterWorkspace={() => { if (user) { setWorkspacePage('practice'); setView('workspace'); } else { setGlobalAuthOpen(true); } }}
        onOpenWrongBook={() => { setWrongBookOpen(false); if (user) { setWorkspacePage('notebook'); setView('workspace'); } else { setGlobalAuthOpen(true); } }}
        onSignOut={handleSignOut}
        onSaveTargetGoal={handleSaveTargetGoal}
        leaderboardRefreshKey={leaderboardRefreshKey}
         track={activeTrack}
         onTrackChange={(track) => { setActiveTrack(track); setWorkspacePage('practice'); setView('workspace'); }}
       /></div></IrtVisibilityContext.Provider>
      <AuthModal
        isOpen={globalAuthOpen}
        onClose={() => {
          setGlobalAuthOpen(false);
          setGlobalAuthNotice(null);
        }}
        notice={globalAuthNotice}
      />
      <AchievementToast
        achievements={unlockedToasts}
        onDismiss={(id) =>
          setUnlockedToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />
      <WrongNotebookModal
        isOpen={wrongBookOpen}
        userId={user?.id}
        exams={exams}
        refreshKey={leaderboardRefreshKey}
        onClose={() => setWrongBookOpen(false)}
        onRequireAuth={() => {
          setGlobalAuthNotice('Vui lòng đăng nhập tài khoản để xem Sổ tay câu sai');
          setGlobalAuthOpen(true);
        }}
        onStartMistakePractice={(virtualExam) => {
          setActiveExam(virtualExam);
          setActiveSectionId(undefined);
          setExamMode('practice');
          setIsMistakePractice(true);
          setAttemptResult(null);
          setXpAward(null);
          setView('exam');
        }}
      />
      <OmikujiModal
        isOpen={omikujiOpen}
        onClose={() => setOmikujiOpen(false)}
        onProceedToExam={() => {
          setOmikujiOpen(false);
          document.getElementById('exam-library')?.scrollIntoView({ behavior: 'smooth' });
        }}
      />
    </>
  );
}

export default App;
