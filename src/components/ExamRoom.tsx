import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  ImagePlus,
  HelpCircle,
  LayoutGrid,
  LogOut,
  Maximize2,
  PenLine,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Exam,
  Question,
  UserAnswers,
  UserAnswerValue,
  ViolationLogEntry,
} from '../types/exam';
import { formatPassageText, isInternalPassageCode } from '../lib/tsaMathBank';
import {
  isFullScreenMathOrStandalone,
  resolveExamSections,
} from '../utils/examSections';
import { formatDuration, gradeQuestion, isQuestionAnswered } from '../utils/scoring';
import { CalculatorModal } from './CalculatorModal';
import { CloudBackdrop } from './CloudBackdrop';
import { ExamImageGallery } from './ExamImageGallery';
import { HighlightablePassage, type PassageHighlight } from './HighlightablePassage';
import { MathText } from './MathText';
import { PacingBarTimer } from './PacingBarTimer';
import { QuestionRenderer } from './QuestionRenderer';
import { ScratchpadModal } from './ScratchpadModal';

interface ExamRoomProps {
  exam: Exam;
  studentName: string;
  targetSectionId?: string;
  mode?: 'exam' | 'practice';
  isTestMode?: boolean;
  onSubmit: (
    answers: UserAnswers,
    timeSpentSeconds: number,
    targetSectionId?: string,
    proctoring?: {
      violationCount: number;
      isFlagged: boolean;
      violationLogs?: ViolationLogEntry[];
    },
    questionTimes?: Record<string, number>
  ) => void;
  onExit: () => void;
}

interface SavedExamSnapshot {
  answers: UserAnswers;
  flagged: Record<string, boolean>;
  remainingSeconds: number;
  elapsedSeconds: number;
  activeSectionIdx: number;
  accumulatedSeconds: number;
  currentIndex: number;
  questionTimes?: Record<string, number>;
}

function readSavedSnapshot(key: string): SavedExamSnapshot | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedExamSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      answers: parsed.answers ?? {},
      flagged: parsed.flagged ?? {},
      remainingSeconds: Number(parsed.remainingSeconds ?? 0),
      elapsedSeconds: Number(parsed.elapsedSeconds ?? 0),
      activeSectionIdx: Number(parsed.activeSectionIdx ?? 0),
      accumulatedSeconds: Number(parsed.accumulatedSeconds ?? 0),
      currentIndex: Number(parsed.currentIndex ?? 0),
    };
  } catch {
    return null;
  }
}

const QUESTION_TYPE_LABEL: Record<string, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multiple_choice_multi: 'Trắc nghiệm nhiều đáp án',
  true_false: 'Đúng / Sai nhiều ý',
  drag_drop: 'Kéo thả / Điền từ',
  short_answer: 'Điền số / Trả lời ngắn',
};

function isTrueFalseWordBank(wordBank?: string[]): boolean {
  if (!wordBank || wordBank.length !== 2) return false;
  const normalized = new Set(wordBank.map((w) => w.trim().toLowerCase()));
  return normalized.has('đúng') && normalized.has('sai');
}

function getQuestionTypeBadgeLabel(q: Question): string {
  if (q.type === 'true_false') {
    return (q.statements?.length ?? 0) <= 1 ? 'Đúng / Sai' : 'Đúng / Sai nhiều ý';
  }
  if (q.type === 'drag_drop') {
    if (isTrueFalseWordBank(q.wordBank)) {
      return (q.blanks?.length ?? 0) <= 1 ? 'Đúng / Sai' : 'Đúng / Sai nhiều ý';
    }
    return (q.wordBank?.length ?? 0) > 0 ? 'Kéo thả' : 'Điền từ';
  }
  return QUESTION_TYPE_LABEL[q.type] ?? q.type;
}

function formatTestModeAnswer(q: Question): string {
  const anyQ = q as unknown as { answer?: unknown; correctAnswer?: unknown };
  const raw = anyQ.answer ?? anyQ.correctAnswer;
  const rawFallback = (() => {
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((item) => String(item).trim()).filter(Boolean).join(', ');
    }
    if (raw && typeof raw === 'object') {
      const entries = Object.entries(raw as Record<string, unknown>)
        .map(([k, v]) => `${k}: ${typeof v === 'boolean' ? (v ? 'Đúng' : 'Sai') : String(v)}`)
        .filter(Boolean);
      if (entries.length > 0) return entries.join(' · ');
    }
    return '';
  })();

  if (q.type === 'single_choice') {
    return q.correctOption?.trim() || (q.correctAnswers ?? []).join(', ').trim() || rawFallback || '(Chưa đặt)';
  }

  if (q.type === 'multiple_choice_multi' || q.type === 'short_answer') {
    const joined = (q.correctAnswers ?? []).map((s) => s.trim()).filter(Boolean).join(', ');
    return joined || q.correctOption?.trim() || rawFallback || '(Chưa đặt)';
  }

  if (q.type === 'true_false') {
    const stmts = q.statements ?? [];
    if (stmts.length === 1) {
      return stmts[0].correct ? 'Đúng' : 'Sai';
    }
    if (stmts.length > 1) {
      return stmts
        .map((s, idx) => `${String.fromCharCode(97 + idx)}) ${s.correct ? 'Đúng' : 'Sai'}`)
        .join(' · ');
    }
    return (q.correctAnswers ?? []).join(', ').trim() || rawFallback || '(Chưa đặt)';
  }

  if (q.type === 'drag_drop') {
    const blanks = q.blanks ?? [];
    if (isTrueFalseWordBank(q.wordBank) && blanks.length === 1 && blanks[0].correctWord?.trim()) {
      const w = blanks[0].correctWord.trim().toLowerCase();
      return w === 'đúng' || w === 'true' ? 'Đúng' : w === 'sai' || w === 'false' ? 'Sai' : blanks[0].correctWord.trim();
    }
    if (blanks.length === 1 && blanks[0].correctWord?.trim()) {
      return blanks[0].correctWord.trim();
    }
    if (blanks.length > 1) {
      const filled = blanks
        .map((b, idx) => `[${idx + 1}] ${b.correctWord?.trim() || '?'}`)
        .join(' · ');
      if (filled) return filled;
    }
    const fallbackArr = (q.correctAnswers ?? []).map((s) => s.trim()).filter(Boolean);
    if (fallbackArr.length > 0) {
      return fallbackArr.length === 1
        ? fallbackArr[0]
        : fallbackArr.map((val, idx) => `[${idx + 1}] ${val}`).join(' · ');
    }
    return rawFallback || '(Chưa đặt)';
  }

  return rawFallback || '(Chưa đặt)';
}

export const ExamRoom: React.FC<ExamRoomProps> = ({
  exam,
  studentName,
  targetSectionId,
  mode = 'exam',
  isTestMode = false,
  onSubmit,
  onExit,
}) => {
  const isPractice = mode === 'practice';
  const autosaveKey = isTestMode
    ? ''
    : `parabol_autosave_${exam.id}_${targetSectionId || 'full'}_${mode}`;
  const [initialSnapshot] = useState<SavedExamSnapshot | null>(() =>
    isTestMode ? null : readSavedSnapshot(autosaveKey)
  );
  const [restoredNotice, setRestoredNotice] = useState<boolean>(() =>
    Boolean(initialSnapshot)
  );

  useEffect(() => {
    if (!restoredNotice) return;
    const t = window.setTimeout(() => setRestoredNotice(false), 3500);
    return () => window.clearTimeout(t);
  }, [restoredNotice]);

  const activeSections = useMemo(() => {
    const all = resolveExamSections(exam);
    if (targetSectionId) {
      const filtered = all.filter((s) => s.id === targetSectionId);
      return filtered.length > 0 ? filtered : all;
    }
    return all;
  }, [exam, targetSectionId]);

  const [activeSectionIdx, setActiveSectionIdx] = useState(() => {
    const idx = initialSnapshot?.activeSectionIdx ?? 0;
    return idx >= 0 && idx < activeSections.length ? idx : 0;
  });
  const currentSection = activeSections[activeSectionIdx];
  const isLastSection = activeSectionIdx >= activeSections.length - 1;
  const sectionQuestions = useMemo(
    () => currentSection?.questions ?? [],
    [currentSection]
  );
  const sectionTotalSeconds = Math.max(
    60,
    (currentSection?.duration_minutes ?? exam.duration_minutes) * 60
  );

  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    initialSnapshot && initialSnapshot.remainingSeconds > 0
      ? initialSnapshot.remainingSeconds
      : sectionTotalSeconds
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(
    () => initialSnapshot?.elapsedSeconds ?? 0
  );
  const [accumulatedSeconds, setAccumulatedSeconds] = useState(
    () => initialSnapshot?.accumulatedSeconds ?? 0
  );
  const [intermissionSeconds, setIntermissionSeconds] = useState<number | null>(null);

  const [currentIndex, setCurrentIndex] = useState(() => {
    const idx = initialSnapshot?.currentIndex ?? 0;
    return idx >= 0 && idx < sectionQuestions.length ? idx : 0;
  });
  const [answers, setAnswers] = useState<UserAnswers>(
    () => initialSnapshot?.answers ?? {}
  );
  const [flagged, setFlagged] = useState<Record<string, boolean>>(
    () => initialSnapshot?.flagged ?? {}
  );
  const [navFilter, setNavFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
  const [practiceChecked, setPracticeChecked] = useState<Record<string, boolean>>({});
  const [showCalc, setShowCalc] = useState(false);
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [highlightsByPassage, setHighlightsByPassage] = useState<
    Record<string, PassageHighlight[]>
  >({});
  const [eliminatedByQuestion, setEliminatedByQuestion] = useState<
    Record<string, string[]>
  >({});

  // Anti-Cheat Proctoring state (Strict / Real Exam mode; disabled in Practice or Test Mode)
  const antiCheatEnabled = !isTestMode && exam.anti_cheat !== false && !isPractice;
  const strictMode = antiCheatEnabled;
  const [showTestAnswers, setShowTestAnswers] = useState(true);
  const [violationCount, setViolationCount] = useState(0);
  const [violationModal, setViolationModal] = useState<{
    reason: string;
    count: number;
    needsFullscreen: boolean;
  } | null>(null);
  const violationCountRef = useRef(0);
  const violationLogsRef = useRef<ViolationLogEntry[]>([]);
  const lastViolationAtRef = useRef(0);
  const answersRef = useRef(answers);
  const remainingRef = useRef(remainingSeconds);
  const accumulatedRef = useRef(accumulatedSeconds);
  const questionTimesRef = useRef<Record<string, number>>(
    initialSnapshot?.questionTimes ?? {}
  );
  const currentQuestionIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    remainingRef.current = remainingSeconds;
  }, [remainingSeconds]);

  useEffect(() => {
    accumulatedRef.current = accumulatedSeconds;
  }, [accumulatedSeconds]);

  // Resizable split-screen state (52% left / 48% right default)
  const [leftWidthPct, setLeftWidthPct] = useState(52);
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);
  const [showPaletteDrawer, setShowPaletteDrawer] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const currentQuestion = sectionQuestions[currentIndex];
  const [imageToolsOpen, setImageToolsOpen] = useState(false);
  const [imagePosition, setImagePosition] = useState<'passage' | 'question'>('passage');
  const [imageDraft, setImageDraft] = useState<string | null>(null);
  const [imageNotice, setImageNotice] = useState('');
  const imageFileRef = useRef<HTMLInputElement>(null);
  const sourceMeta = currentQuestion;
  const sourceName = sourceMeta?.source || sourceMeta?.source_pdf || sourceMeta?.source_file || sourceMeta?.sourceExam || sourceMeta?.filename || sourceMeta?.pdf || sourceMeta?.file || sourceMeta?.origin || sourceMeta?.meta?.source || sourceMeta?.answer_meta?.source;
  const sourcePage = sourceMeta?.page ?? sourceMeta?.page_number ?? sourceMeta?.source_page ?? sourceMeta?.meta?.page;
  const imageStorageKey = currentQuestion ? `parabol_qtv_images_${exam.id}_${currentQuestion.id}` : '';
  const [savedImage, setSavedImage] = useState<{ passage?: string; question?: string }>(() => {
    if (!imageStorageKey) return {};
    try { return JSON.parse(localStorage.getItem(imageStorageKey) || '{}'); } catch { return {}; }
  });
  useEffect(() => {
    try { setSavedImage(JSON.parse(localStorage.getItem(imageStorageKey) || '{}')); }
    catch { setSavedImage({}); }
    setImageDraft(null);
  }, [imageStorageKey]);
  useEffect(() => {
    if (!isTestMode || !imageToolsOpen) return;
    const onPaste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find((entry) => entry.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) { event.preventDefault(); readImageFile(file); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isTestMode, imageToolsOpen, imagePosition]);

  function readImageFile(file: File) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setImageNotice('Chỉ nhận ảnh PNG, JPG hoặc WebP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setImageDraft(String(reader.result)); setImageNotice(''); };
    reader.onerror = () => setImageNotice('Không đọc được ảnh.');
    reader.readAsDataURL(file);
  }

  function saveImage() {
    if (!imageDraft || !imageStorageKey) return;
    const next = { ...savedImage, [imagePosition]: imageDraft };
    try {
      localStorage.setItem(imageStorageKey, JSON.stringify(next));
      setSavedImage(next); setImageDraft(null); setImageNotice('Đã lưu ảnh trong trình duyệt.');
    } catch { setImageNotice('Ảnh quá lớn để lưu trong localStorage. Hãy dùng ảnh nhỏ hơn.'); }
  }

  function deleteImage() {
    const next = { ...savedImage, [imagePosition]: undefined };
    try { localStorage.setItem(imageStorageKey, JSON.stringify(next)); setSavedImage(next); setImageNotice('Đã xóa ảnh đã lưu.'); }
    catch { setImageNotice('Không thể cập nhật ảnh đã lưu.'); }
  }

  async function downloadImageSnippet() {
    const data = savedImage[imagePosition];
    if (!data || !currentQuestion) return;
    const path = `public/images/questions/${currentQuestion.id}.png`;
    const imageBlob = await (await fetch(data)).blob();
    const imageUrl = URL.createObjectURL(imageBlob);
    const imageLink = document.createElement('a'); imageLink.href = imageUrl; imageLink.download = `${currentQuestion.id}.png`; imageLink.click(); URL.revokeObjectURL(imageUrl);
    const snippet = imagePosition === 'question'
      ? { id: currentQuestion.id, images: [path.replace(/^public/, '')] }
      : { id: currentQuestion.passageId, images: [path.replace(/^public/, '')] };
    const jsonUrl = URL.createObjectURL(new Blob([JSON.stringify(snippet, null, 2)], { type: 'application/json' }));
    const jsonLink = document.createElement('a'); jsonLink.href = jsonUrl; jsonLink.download = `${currentQuestion.id}-image-snippet.json`; jsonLink.click(); URL.revokeObjectURL(jsonUrl);
  }
  useEffect(() => {
    currentQuestionIdRef.current = currentQuestion?.id;
  }, [currentQuestion?.id]);
  const currentPassage = useMemo(() => {
    if (!currentQuestion?.passageId) return null;
    return exam.passages.find((p) => p.id === currentQuestion.passageId) ?? null;
  }, [exam.passages, currentQuestion]);

  const showSplitScreen = !isFullScreenMathOrStandalone(
    currentQuestion,
    Boolean(currentPassage)
  );

  const leftPaneImages = useMemo(() => {
    const imgs: string[] = [];
    for (const im of currentPassage?.images ?? []) {
      if (im && !imgs.includes(im)) imgs.push(im);
    }
    if (showSplitScreen) {
      for (const im of currentQuestion?.images ?? []) {
        if (im && !imgs.includes(im)) imgs.push(im);
      }
    }
    return imgs;
  }, [currentPassage?.images, currentQuestion?.images, showSplitScreen]);

  const advanceToNextSection = useCallback(() => {
    const nextIdx = activeSectionIdx + 1;
    const nextSec = activeSections[nextIdx];
    if (!nextSec) return;
    setIntermissionSeconds(null);
    setActiveSectionIdx(nextIdx);
    setCurrentIndex(0);
    setRemainingSeconds(Math.max(60, nextSec.duration_minutes * 60));
  }, [activeSectionIdx, activeSections]);

  const completeCurrentSection = useCallback(
    (timedOut = false) => {
      if (isSubmitting) return;
      const spentInSection = isPractice
        ? Math.max(1, elapsedSeconds)
        : timedOut
          ? sectionTotalSeconds
          : Math.max(1, sectionTotalSeconds - remainingSeconds);
      const nextTotalSpent = accumulatedSeconds + spentInSection;
      setAccumulatedSeconds(nextTotalSpent);
      setConfirmSubmitOpen(false);

      if (isLastSection) {
        setIsSubmitting(true);
        try {
          localStorage.removeItem(autosaveKey);
        } catch {
          // ignore storage errors
        }
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        onSubmit(
          answers,
          nextTotalSpent,
          targetSectionId,
          {
            violationCount: violationCountRef.current,
            isFlagged: violationCountRef.current > 3,
            violationLogs: [...violationLogsRef.current],
          },
          { ...questionTimesRef.current }
        );
      } else {
        setIntermissionSeconds(5);
      }
    },
    [
      isSubmitting,
      isPractice,
      elapsedSeconds,
      sectionTotalSeconds,
      remainingSeconds,
      accumulatedSeconds,
      isLastSection,
      autosaveKey,
      onSubmit,
      answers,
      targetSectionId,
    ]
  );

  // Auto-save to localStorage
  useEffect(() => {
    if (isSubmitting) return;
    try {
      if (!autosaveKey) return;
      const payload: SavedExamSnapshot = {
        answers,
        flagged,
        remainingSeconds,
        elapsedSeconds,
        activeSectionIdx,
        accumulatedSeconds,
        currentIndex,
        questionTimes: questionTimesRef.current,
      };
      localStorage.setItem(autosaveKey, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    autosaveKey,
    answers,
    flagged,
    remainingSeconds,
    elapsedSeconds,
    activeSectionIdx,
    accumulatedSeconds,
    currentIndex,
    isSubmitting,
  ]);

  // Section timer: countdown in Exam Mode, count-up in Practice Mode
  useEffect(() => {
    if (intermissionSeconds !== null || isSubmitting) return;
    const timer = window.setInterval(() => {
      const activeQId = currentQuestionIdRef.current;
      if (activeQId) {
        questionTimesRef.current[activeQId] =
          (questionTimesRef.current[activeQId] ?? 0) + 1;
      }
      if (isPractice) {
        setElapsedSeconds((prev) => prev + 1);
      } else {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [intermissionSeconds, isSubmitting, activeSectionIdx, isPractice]);

  // Auto-submit / advance when section timer hits 0 (Exam Mode only)
  useEffect(() => {
    if (
      !isPractice &&
      remainingSeconds === 0 &&
      intermissionSeconds === null &&
      !isSubmitting
    ) {
      const t = window.setTimeout(() => completeCurrentSection(true), 0);
      return () => window.clearTimeout(t);
    }
  }, [isPractice, remainingSeconds, intermissionSeconds, isSubmitting, completeCurrentSection]);

  // 5-second intermission countdown
  useEffect(() => {
    if (intermissionSeconds === null) return;
    if (intermissionSeconds <= 0) {
      const t = window.setTimeout(() => advanceToNextSection(), 0);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => {
      setIntermissionSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [intermissionSeconds, advanceToNextSection]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (confirmSubmitOpen || intermissionSeconds !== null) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(sectionQuestions.length - 1, i + 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sectionQuestions.length, confirmSubmitOpen, intermissionSeconds]);

  // Resizable divider pointer handlers
  useEffect(() => {
    if (!isDraggingDivider) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(65, Math.max(35, rawPct));
      setLeftWidthPct(clamped);
    };

    const handlePointerUp = () => {
      setIsDraggingDivider(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDraggingDivider]);

  // 5-Layer Anti-Cheat Proctoring
  const requestFullscreenSafe = useCallback(() => {
    if (!antiCheatEnabled) return;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, [antiCheatEnabled]);

  const recordViolation = useCallback(
    (reason: string, needsFullscreen = false) => {
      if (!antiCheatEnabled || isSubmitting || intermissionSeconds !== null) return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      setViolationCount(nextCount);

      const spentInSec = isPractice
        ? elapsedSeconds
        : Math.max(0, sectionTotalSeconds - remainingRef.current);
      violationLogsRef.current.push({
        question_number: currentIndex + 1,
        section_title: currentSection?.title,
        elapsed_seconds: accumulatedRef.current + spentInSec,
        reason,
        timestamp: new Date().toISOString(),
      });

      if (nextCount > 3) {
        setViolationModal(null);
        setIsSubmitting(true);
        try {
          localStorage.removeItem(autosaveKey);
        } catch {
          // ignore
        }
        const spent = Math.max(1, sectionTotalSeconds - remainingRef.current);
        const totalSpent = accumulatedRef.current + spent;
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        onSubmit(answersRef.current, totalSpent, targetSectionId, {
          violationCount: nextCount,
          isFlagged: true,
          violationLogs: [...violationLogsRef.current],
        });
      } else {
        setViolationModal({
          reason,
          count: nextCount,
          needsFullscreen: needsFullscreen || !document.fullscreenElement,
        });
      }
    },
    [
      antiCheatEnabled,
      isSubmitting,
      intermissionSeconds,
      sectionTotalSeconds,
      onSubmit,
      targetSectionId,
    ]
  );

  // Layer 1: Fullscreen
  useEffect(() => {
    if (!antiCheatEnabled) return;
    requestFullscreenSafe();
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [antiCheatEnabled, requestFullscreenSafe]);

  // Layer 1 & 2: Fullscreen exit, visibilitychange, window blur
  useEffect(() => {
    if (!antiCheatEnabled) return;

    const handleVisibility = () => {
      if (document.hidden) {
        recordViolation('Phát hiện rời khỏi tab phòng thi');
      }
    };

    const handleBlur = () => {
      recordViolation('Cửa sổ phòng thi mất tiêu điểm (chuyển sang ứng dụng/cửa sổ khác)');
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && !isSubmitting && intermissionSeconds === null) {
        recordViolation('Thoát chế độ toàn màn hình', true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [antiCheatEnabled, isSubmitting, intermissionSeconds, recordViolation]);

  // Layer 3: Lock contextmenu, copy/cut/selectstart, and DevTools/Copy shortcuts
  useEffect(() => {
    if (!antiCheatEnabled) return;

    const isEditableTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      return Boolean(
        el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      );
    };

    const preventContext = (e: MouseEvent) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const preventCopyCutSelect = (e: Event) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const blockShortcuts = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && (key === 'I' || key === 'J')) ||
        (ctrlOrMeta && key === 'U') ||
        (ctrlOrMeta && key === 'C' && !isEditableTarget(e.target))
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', preventContext);
    document.addEventListener('copy', preventCopyCutSelect);
    document.addEventListener('cut', preventCopyCutSelect);
    document.addEventListener('selectstart', preventCopyCutSelect);
    window.addEventListener('keydown', blockShortcuts);

    return () => {
      document.removeEventListener('contextmenu', preventContext);
      document.removeEventListener('copy', preventCopyCutSelect);
      document.removeEventListener('cut', preventCopyCutSelect);
      document.removeEventListener('selectstart', preventCopyCutSelect);
      window.removeEventListener('keydown', blockShortcuts);
    };
  }, [antiCheatEnabled]);

  const handleAnswerChange = (qId: string, val: UserAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [qId]: val }));
    if (isPractice && currentQuestion?.type === 'single_choice') {
      setPracticeChecked((prev) => ({ ...prev, [qId]: true }));
    }
  };

  const toggleFlag = (qId: string) => {
    setFlagged((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const answeredInSection = useMemo(() => {
    return sectionQuestions.filter((q) => isQuestionAnswered(q, answers[q.id])).length;
  }, [sectionQuestions, answers]);

  const isTimeLow = remainingSeconds <= 300;

  // Intermission Screen
  if (intermissionSeconds !== null) {
    const nextSec = activeSections[activeSectionIdx + 1];
    return (
      <div className="relative min-h-screen bg-white dark:bg-[#13090d] text-[#2a161b] dark:text-[#fff2f4] flex items-center justify-center p-4 overflow-hidden">
        <CloudBackdrop withBottomFade={false} subtle />
        <div className="relative glass-card w-full max-w-md rounded-[28px] p-8 text-center space-y-5">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#ffeff1] dark:bg-[#dc263e]/25 border border-[#dc263e]/35 text-2xl font-mono font-bold text-crimson dark:text-[#fbbac3] shadow-[0_12px_28px_-12px_rgba(220,38,62,0.42)]">
            {intermissionSeconds}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-600 dark:text-teal-400">
              Đã hoàn thành {currentSection?.title}
            </p>
            <h2 className="text-lg font-semibold text-[#2a161b] dark:text-white">
              Chuẩn bị chuyển sang Phần {activeSectionIdx + 2}/{activeSections.length}
            </h2>
            {nextSec && (
              <p className="text-sm text-[#876870] dark:text-[#c49ba3]">
                <strong className="text-[#2a161b] dark:text-[#fff2f4]">
                  {nextSec.title}
                </strong>{' '}
                · {nextSec.questions.length} câu · {nextSec.duration_minutes} phút
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={advanceToNextSection}
            className="btn btn-crimson w-full !py-2.5"
          >
            Bắt đầu ngay
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`h-screen flex flex-col bg-[#fff7f8] dark:bg-[#13090d] text-[#2a161b] dark:text-[#fff2f4] overflow-hidden ${
        isDraggingDivider ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {/* Frosted Topbar */}
      <header className="shrink-0 h-14 bg-white/85 dark:bg-[#190c11]/90 backdrop-blur-xl px-4 flex items-center justify-between border-b border-[var(--line)]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onExit}
            className="btn btn-pill btn-sm"
            title="Thoát phòng thi"
          >
            <LogOut className="w-3.5 h-3.5 text-[#5e4249] dark:text-[#fbbac3]" />
            <span className="hidden sm:inline">Thoát</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-[#2a161b] dark:text-[#fff2f4] truncate">
              {activeSections.length > 1
                ? `Phần ${activeSectionIdx + 1}/${activeSections.length}: ${currentSection?.title}`
                : currentSection?.title || exam.title}
            </h1>
            <p className="text-[11px] text-[#876870] dark:text-[#c49ba3] truncate">
              {exam.title} · Thí sinh:{' '}
              <span className="font-medium text-crimson dark:text-[#fbbac3]">
                {studentName}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {restoredNotice && (
            <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-teal-300/60 dark:border-teal-800/70 bg-teal-50/90 dark:bg-teal-950/40 px-2.5 py-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              Đã khôi phục bài làm
            </span>
          )}

          {isTestMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/70 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 shrink-0">
              🧪 ĐANG TEST ĐỀ (KHÔNG LƯU ĐIỂM/XP)
            </span>
          )}

          {isPractice && (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-teal-300/60 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/35 px-3 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
              <BookOpenCheck className="w-3.5 h-3.5" />
              Luyện tập
            </span>
          )}

          {antiCheatEnabled && (
            <div
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                violationCount === 0
                  ? 'border-teal-300/60 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/35 text-teal-700 dark:text-teal-300'
                  : violationCount < 3
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    : 'border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
              }`}
              title="Trạng thái giám sát chống gian lận"
            >
              {violationCount === 0 ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              Giám sát: {violationCount}/3 vi phạm
            </div>
          )}

          {!strictMode && (
            <>
              <button
                type="button"
                onClick={() => setShowScratchpad((v) => !v)}
                className={`btn btn-sm ${
                  showScratchpad
                    ? 'bg-[#ffeff1] dark:bg-[#dc263e]/25 border border-crimson/40 text-crimson dark:text-[#fbbac3]'
                    : 'btn-pill'
                }`}
                title="Mở bảng nháp nhanh"
              >
                <PenLine className="w-3.5 h-3.5 text-crimson" />
                <span className="hidden sm:inline">Nháp</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCalc((v) => !v)}
                className={`btn btn-sm ${
                  showCalc
                    ? 'bg-[#ffeff1] dark:bg-[#dc263e]/25 border border-crimson/40 text-crimson dark:text-[#fbbac3]'
                    : 'btn-pill'
                }`}
              >
                <Calculator className="w-3.5 h-3.5 text-crimson" />
                <span className="hidden sm:inline">Máy tính</span>
              </button>
            </>
          )}

          {isPractice ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/60 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/35 px-3 py-1.5 text-xs sm:text-sm font-mono font-semibold text-teal-700 dark:text-teal-300">
              <Clock className="w-3.5 h-3.5" />
              {formatDuration(elapsedSeconds)}
            </div>
          ) : (
            <PacingBarTimer
              answeredCount={answeredInSection}
              totalQuestions={sectionQuestions.length}
              remainingSeconds={remainingSeconds}
              totalSeconds={sectionTotalSeconds}
              isTimeLow={isTimeLow}
            />
          )}

          <button
            onClick={() => setConfirmSubmitOpen(true)}
            className="btn btn-crimson btn-sm"
          >
            <Send className="w-3.5 h-3.5" />
            {isLastSection ? 'Nộp bài' : 'Nộp phần này'}
          </button>
        </div>
      </header>

      {/* QTV / Super Admin Test Mode Toolbar */}
      {isTestMode && (
        <div className="shrink-0 bg-indigo-50/95 dark:bg-indigo-950/50 border-b border-indigo-200 dark:border-indigo-800/70 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-medium">
            <span>🧪 Công cụ kiểm thử QTV:</span>
            {currentQuestion && (
              <span className="rounded-md bg-white/80 dark:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-700 px-2 py-0.5 font-mono text-[11px]">
                ID: {currentQuestion.id.replace(/^q-/, '')}
              </span>
            )}
            <span className="max-w-[260px] truncate" title={sourceName || 'Không rõ nguồn'}>
              {sourceName ? `${sourceName}${sourcePage != null ? ` · trang ${sourcePage}` : ''}` : 'Không rõ nguồn'}
            </span>
            <button type="button" className="rounded border border-indigo-300 px-2 py-1 hover:bg-white" onClick={() => void navigator.clipboard?.writeText(sourceName || 'Không rõ nguồn')}>
              Copy
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-700 px-2.5 py-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showTestAnswers}
                onChange={(e) => setShowTestAnswers(e.target.checked)}
                className="accent-indigo-600"
              />
              <span className="text-[11px] font-semibold">Xem đáp án đúng</span>
            </label>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              const filled: UserAnswers = { ...answersRef.current };
              for (const sec of activeSections) {
                for (const q of sec.questions) {
                  if (q.type === 'single_choice') {
                    const opts = q.options ?? [];
                    if (opts.length > 0) {
                      const pick = opts[Math.floor(Math.random() * opts.length)];
                      filled[q.id] = pick.id;
                    }
                  } else if (q.type === 'multiple_choice_multi') {
                    const opts = q.options ?? [];
                    if (opts.length > 0) {
                      const pick = opts[Math.floor(Math.random() * opts.length)];
                      filled[q.id] = [pick.id];
                    }
                  } else if (q.type === 'true_false') {
                    const map: Record<string, boolean | null> = {};
                    for (const st of q.statements ?? []) {
                      map[st.id] = Math.random() >= 0.5;
                    }
                    filled[q.id] = map;
                  } else if (q.type === 'drag_drop') {
                    const bank = q.wordBank ?? [];
                    const map: Record<string, string> = {};
                    for (const bl of q.blanks ?? []) {
                      map[bl.id] =
                        bank.length > 0
                          ? bank[Math.floor(Math.random() * bank.length)]
                          : bl.correctWord;
                    }
                    filled[q.id] = map;
                  } else if (q.type === 'short_answer') {
                    filled[q.id] = q.correctAnswers?.[0] ?? '1';
                  }
                }
              }
              setAnswers(filled);
              setIsSubmitting(true);
              onSubmit(
                filled,
                Math.max(10, accumulatedRef.current + elapsedSeconds),
                targetSectionId,
                { violationCount: 0, isFlagged: false },
                questionTimesRef.current
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            ⚡ Tự động điền ngẫu nhiên &amp; Nộp test nhanh
          </button>
          {currentQuestion && /KHOA[_ ]?HỌC|KHOA_HOC/i.test(`${currentQuestion.section} ${currentQuestion.sectionId ?? ''}`) && (
            <button type="button" onClick={() => setImageToolsOpen((open) => !open)} className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-indigo-900/60 border border-indigo-300 dark:border-indigo-700 px-3 py-1.5 font-semibold text-indigo-800 dark:text-indigo-200">
              <ImagePlus className="h-3.5 w-3.5" /> Thêm / Dán ảnh
            </button>
          )}
        </div>
      )}
        {isTestMode && imageToolsOpen && currentQuestion && /KHOA[_ ]?HỌC|KHOA_HOC/i.test(`${currentQuestion.section} ${currentQuestion.sectionId ?? ''}`) && (
          <div className="shrink-0 border-b border-indigo-200 bg-white px-4 py-3 text-xs dark:border-indigo-800 dark:bg-[#1b0d13]">
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-semibold" htmlFor="qtv-image-position">Vị trí ảnh</label>
              <select id="qtv-image-position" value={imagePosition} onChange={(event) => setImagePosition(event.target.value as 'passage' | 'question')} className="rounded border px-2 py-1 text-slate-900">
                <option value="passage">Ngữ liệu</option><option value="question">Câu hỏi</option>
              </select>
              <input ref={imageFileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) readImageFile(file); event.currentTarget.value = ''; }} />
              <button type="button" className="btn btn-sm" onClick={() => imageFileRef.current?.click()}>Chọn ảnh</button>
              <span className="text-slate-500">hoặc Ctrl+V sau khi sao chép ảnh</span>
              {imageDraft && <button type="button" className="btn btn-sm btn-crimson" onClick={saveImage}>Lưu / thay ảnh</button>}
              {savedImage[imagePosition] && <button type="button" className="btn btn-sm" onClick={deleteImage}>Xóa ảnh</button>}
              {savedImage[imagePosition] && <button type="button" className="btn btn-sm" onClick={() => void downloadImageSnippet()}>Tải ảnh + snippet JSON</button>}
              {imageNotice && <span role="status" className="text-indigo-700 dark:text-indigo-300">{imageNotice}</span>}
            </div>
            {(imageDraft || savedImage[imagePosition]) && <img src={imageDraft || savedImage[imagePosition]} alt="Xem trước ảnh QTV" className="mt-2 max-h-40 max-w-full rounded border border-indigo-200 object-contain" />}
          </div>
        )}

      {/* Main Content + Question Navigator */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Smart Workspace */}
        <div
          ref={splitContainerRef}
          className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden"
        >
          {/* Left Pane: Ngữ liệu & Hình ảnh */}
          {showSplitScreen && (currentPassage || leftPaneImages.length > 0) && (
            <>
              <section
                style={{ '--left-w': `${leftWidthPct}%` } as React.CSSProperties}
                className="w-full lg:w-[var(--left-w)] h-[45%] lg:h-full shrink-0 bg-white/90 dark:bg-[#1b0d13]/90 border-b lg:border-b-0 border-[var(--line)] overflow-y-auto custom-scrollbar p-5 sm:p-7"
              >
                <div className="max-w-2xl mx-auto">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#dc263e]/25 bg-[#ffeff1]/85 dark:bg-[#dc263e]/20 px-3 py-1 text-[11px] font-medium text-[#b91c30] dark:text-[#fbbac3] mb-3">
                    <FileText className="w-3 h-3" aria-hidden="true" />
                    Ngữ liệu &amp; Hình ảnh
                  </div>
                  {currentPassage?.title && !isInternalPassageCode(currentPassage.title) && (
                    <h2 className="text-lg font-semibold text-[#2a161b] dark:text-white mb-4 pb-3 border-b border-[var(--line)]">
                      <MathText text={currentPassage.title} />
                    </h2>
                  )}
                  {currentPassage?.content && (
                    <div className="text-[15px] leading-relaxed text-[#5e4249] dark:text-[#ebc9cf]">
                      <HighlightablePassage
                        passageId={currentPassage.id}
                        content={formatPassageText(currentPassage.content)}
                        highlights={highlightsByPassage[currentPassage.id] ?? []}
                        onAddHighlight={(hl) =>
                          setHighlightsByPassage((prev) => ({
                            ...prev,
                            [currentPassage.id]: [
                              ...(prev[currentPassage.id] ?? []),
                              hl,
                            ],
                          }))
                        }
                        onRemoveHighlightsByText={(selectedText) =>
                          setHighlightsByPassage((prev) => ({
                            ...prev,
                            [currentPassage.id]: (prev[currentPassage.id] ?? []).filter(
                              (item) =>
                                !item.text.includes(selectedText) &&
                                !selectedText.includes(item.text)
                            ),
                          }))
                        }
                      />
                    </div>
                  )}
                  <ExamImageGallery
                    images={leftPaneImages}
                    altPrefix="Hình ngữ liệu và thí nghiệm"
                  />
                </div>
              </section>

              <div
                role="separator"
                aria-orientation="vertical"
                onPointerDown={() => setIsDraggingDivider(true)}
                title="Kéo để thay đổi kích thước khung ngữ liệu"
                className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-[#f4d5da]/70 dark:bg-[#381823] hover:bg-crimson/40 transition-colors group"
              >
                <div className="w-0.5 h-8 rounded-full bg-[#ef6c7e]/60 group-hover:bg-crimson" />
              </div>
            </>
          )}

          {/* Question & Answer Pane */}
          <section
            className={`relative flex-1 min-w-0 bg-[#fff7f8] dark:bg-[#13090d] overflow-y-auto custom-scrollbar flex flex-col justify-between ${
              showSplitScreen ? 'p-5 sm:p-7' : 'p-4 sm:p-8 lg:p-10'
            }`}
          >
            {!showSplitScreen && <div className="grid-mist pointer-events-none absolute inset-0 opacity-60" />}

            {currentQuestion && (
              <div
                className={
                  showSplitScreen
                    ? 'relative w-full max-w-2xl mx-auto'
                    : 'relative glass-card max-w-4xl mx-auto w-full rounded-[26px] p-6 sm:p-9'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6 pb-3.5 border-b border-[var(--line)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-crimson px-3 py-1 text-xs font-semibold text-white font-mono">
                      Câu {currentIndex + 1}/{sectionQuestions.length}
                    </span>
                    <span className="rounded-full border border-[var(--line)] bg-white/85 dark:bg-[#241219] px-3 py-1 text-xs font-medium text-[#5e4249] dark:text-[#ebc9cf]">
                      {currentQuestion.section}
                    </span>
                    <span className="text-xs text-[#876870] dark:text-[#c49ba3]">
                      • {getQuestionTypeBadgeLabel(currentQuestion)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {showSplitScreen && (
                      <button
                        type="button"
                        onClick={() => setShowPaletteDrawer((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border bg-white/90 dark:bg-[#241219] border-[var(--line)] text-[#5e4249] dark:text-[#ebc9cf] hover:border-crimson/50 transition-colors cursor-pointer"
                        title="Mở bảng danh sách câu hỏi"
                      >
                        <LayoutGrid className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                        <span>
                          Câu hỏi ({answeredInSection}/{sectionQuestions.length})
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleFlag(currentQuestion.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                        flagged[currentQuestion.id]
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 text-amber-800 dark:text-amber-300'
                          : 'bg-white/90 dark:bg-[#241219] border-[var(--line)] text-[#5e4249] dark:text-[#ebc9cf] hover:border-amber-400'
                      }`}
                    >
                      <Flag
                        className={`w-3.5 h-3.5 ${
                          flagged[currentQuestion.id]
                            ? 'fill-amber-500 text-amber-500'
                            : ''
                        }`}
                      />
                      {flagged[currentQuestion.id] ? 'Đã gắn cờ' : 'Gắn cờ'}
                    </button>
                  </div>
                </div>

                <div
                  className={`${
                    showSplitScreen ? 'text-[15px]' : 'text-base sm:text-[17px]'
                  } ${strictMode ? 'select-none' : ''}`}
                >
                  <QuestionRenderer
                    question={
                      isPractice || isTestMode
                        ? currentQuestion
                        : ({
                            ...currentQuestion,
                            correctOption: undefined,
                            correctAnswers: undefined,
                            explanation: undefined,
                            statements: currentQuestion.statements?.map((s) => ({
                              id: s.id,
                              text: s.text,
                              correct: false,
                            })),
                            blanks: currentQuestion.blanks?.map((b) => ({
                              id: b.id,
                              correctWord: '',
                            })),
                          } satisfies Question)
                    }
                    answer={answers[currentQuestion.id]}
                    readOnly={isPractice && Boolean(practiceChecked[currentQuestion.id])}
                    hideImages={showSplitScreen}
                    onChange={(val) => handleAnswerChange(currentQuestion.id, val)}
                    eliminatedOptions={eliminatedByQuestion[currentQuestion.id] ?? []}
                    onToggleEliminate={(optId) =>
                      setEliminatedByQuestion((prev) => {
                        const list = prev[currentQuestion.id] ?? [];
                        const next = list.includes(optId)
                          ? list.filter((id) => id !== optId)
                          : [...list, optId];
                        return { ...prev, [currentQuestion.id]: next };
                      })
                    }
                  />
                </div>

                {/* Test Mode Inline Answer Key */}
                {isTestMode && showTestAnswers && (
                  <div className="mt-4 rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/75 dark:bg-indigo-950/35 p-3.5 text-xs space-y-1.5">
                    <div className="font-bold text-indigo-900 dark:text-indigo-200">
                      🧪 Đáp án đúng (Test Mode):{' '}
                      <span className="font-mono">
                        {formatTestModeAnswer(currentQuestion)}
                      </span>
                    </div>
                    {currentQuestion.explanation && (
                      <div className="text-indigo-800/90 dark:text-indigo-300 leading-relaxed">
                        <MathText text={currentQuestion.explanation} />
                      </div>
                    )}
                  </div>
                )}

                {/* Practice Mode Instant Feedback & Explanation */}
                {isTestMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/70 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 shrink-0">
              🧪 ĐANG TEST ĐỀ (KHÔNG LƯU ĐIỂM/XP)
            </span>
          )}

          {isPractice && (
                  <div className="mt-5 pt-4 border-t border-[var(--line)] space-y-3">
                    {!practiceChecked[currentQuestion.id] ? (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setPracticeChecked((prev) => ({
                              ...prev,
                              [currentQuestion.id]: true,
                            }))
                          }
                          className="btn btn-crimson btn-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Kiểm tra đáp án &amp; Xem lời giải
                        </button>
                      </div>
                    ) : (
                      (() => {
                        const qRes = gradeQuestion(
                          currentQuestion,
                          answers[currentQuestion.id]
                        );
                        return (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {qRes.isFullCorrect ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Chính xác ({qRes.earnedPoints}/{qRes.maxPoints} điểm)
                                </span>
                              ) : qRes.isPartialCorrect ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                  <HelpCircle className="w-4 h-4" />
                                  Đúng một phần ({qRes.earnedPoints}/{qRes.maxPoints} điểm)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                                  <XCircle className="w-4 h-4" />
                                  Chưa chính xác (0/{qRes.maxPoints} điểm)
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setPracticeChecked((prev) => ({
                                    ...prev,
                                    [currentQuestion.id]: false,
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#876870] hover:text-crimson cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Làm lại câu này
                              </button>
                            </div>

                            {currentQuestion.explanation && (
                              <div className="rounded-2xl border border-[#dc263e]/20 bg-[#fff5f6]/85 dark:bg-[#241219]/80 p-4 text-sm text-[#2a161b] dark:text-[#fff2f4] leading-relaxed">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-crimson dark:text-[#ef6c7e] mb-1">
                                  Lời giải chi tiết
                                </div>
                                <MathText text={currentQuestion.explanation} />
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Prev / Next */}
            <div
              className={`relative mt-6 pt-4 border-t border-[var(--line)] flex items-center justify-between ${
                showSplitScreen ? 'max-w-2xl mx-auto w-full' : 'max-w-4xl mx-auto w-full'
              }`}
            >
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="btn btn-pill btn-sm"
              >
                <ChevronLeft className="w-4 h-4" />
                Câu trước
              </button>

              <span className="hidden sm:inline text-[11px] text-[#876870] dark:text-[#b88c95]">
                Phím tắt: ← / → để chuyển câu
              </span>

              <button
                type="button"
                disabled={currentIndex === sectionQuestions.length - 1}
                onClick={() =>
                  setCurrentIndex((i) => Math.min(sectionQuestions.length - 1, i + 1))
                }
                className="btn btn-crimson btn-sm"
              >
                Câu tiếp
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        </div>

        {/* Question Navigator Sidebar (always visible on TOAN; collapsible Drawer on Split-Screen) */}
        {(!showSplitScreen || showPaletteDrawer) && (
          <>
            {showSplitScreen && (
              <div
                onClick={() => setShowPaletteDrawer(false)}
                className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                showSplitScreen
                  ? 'fixed top-14 right-0 bottom-0 z-50 w-72 border-l border-[var(--line)] bg-white dark:bg-[#190c11] shadow-2xl p-4 overflow-y-auto custom-scrollbar'
                  : 'shrink-0 lg:w-64 border-t lg:border-t-0 lg:border-l border-[var(--line)] bg-white/90 dark:bg-[#190c11]/90 backdrop-blur-md p-4 overflow-y-auto custom-scrollbar'
              }
            >
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#876870] dark:text-[#b88c95]">
                  {activeSections.length <= 1 ? 'Danh sách câu hỏi' : 'Câu hỏi phần này'}
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-crimson dark:text-[#fbbac3]">
                    {answeredInSection}/{sectionQuestions.length}
                  </span>
                  {showSplitScreen && (
                    <button
                      type="button"
                      onClick={() => setShowPaletteDrawer(false)}
                      aria-label="Đóng bảng câu hỏi"
                      className="rounded-lg p-1 text-[#876870] hover:bg-[#ffeff1] hover:text-crimson cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

          {/* Quick Filter Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#fff5f6] dark:bg-[#241219] p-1 mb-3 border border-[var(--line)]">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'unanswered', label: 'Chưa làm' },
                { id: 'flagged', label: 'Gắn cờ' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setNavFilter(f.id)}
                className={`rounded-lg py-1 text-[10px] font-semibold transition-all cursor-pointer ${
                  navFilter === f.id
                    ? 'bg-white dark:bg-[#1b0d13] text-crimson dark:text-[#fff2f4] shadow-xs'
                    : 'text-[#876870] dark:text-[#c49ba3] hover:text-[#2a161b]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {(() => {
            const visibleItems = sectionQuestions
              .map((q, idx) => ({ q, idx }))
              .filter(({ q }) => {
                if (navFilter === 'unanswered') {
                  return !isQuestionAnswered(q, answers[q.id]);
                }
                if (navFilter === 'flagged') {
                  return Boolean(flagged[q.id]);
                }
                return true;
              });

            if (visibleItems.length === 0) {
              return (
                <div className="rounded-xl border border-dashed border-[var(--line)] py-6 px-3 text-center text-[11px] text-[#876870] dark:text-[#b88c95]">
                  {navFilter === 'flagged'
                    ? 'Chưa có câu nào được gắn cờ.'
                    : 'Bạn đã trả lời tất cả câu hỏi!'}
                </div>
              );
            }

            const groups: { label: string; items: typeof visibleItems }[] = [];
            for (const item of visibleItems) {
              const lbl = (item.q.section || '').trim() || 'Phần chung';
              const last = groups[groups.length - 1];
              if (last && last.label === lbl) {
                last.items.push(item);
              } else {
                groups.push({ label: lbl, items: [item] });
              }
            }

            const renderButton = ({ q, idx }: { q: (typeof sectionQuestions)[number]; idx: number }) => {
              const isCurrent = idx === currentIndex;
              const isDone = isQuestionAnswered(q, answers[q.id]);
              const isFlag = !!flagged[q.id];

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative h-9 rounded-xl border text-xs font-mono font-semibold transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-crimson bg-[#ffeff1] dark:bg-[#dc263e]/30 text-crimson dark:text-white shadow-xs'
                      : isFlag
                        ? 'border-amber-400 dark:border-amber-600 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                        : isDone
                          ? 'border-[#fbbac3] dark:border-[#ef6c7e]/40 bg-[#fff5f6] dark:bg-[#241219] text-[#2a161b] dark:text-[#fff2f4]'
                          : 'border-[var(--line)] bg-white dark:bg-[#1b0d13] text-[#876870] dark:text-[#b88c95] hover:border-crimson/50'
                  }`}
                >
                  {idx + 1}
                  {isFlag ? (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                  ) : isDone ? (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-teal-500" />
                  ) : null}
                </button>
              );
            };

            if (groups.length > 1 && exam.continuous_mode) {
              return (
                <div className="space-y-3.5">
                  {groups.map((grp, gIdx) => (
                    <div key={`${grp.label}-${gIdx}`} className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-crimson/90 dark:text-[#fbbac3] px-0.5 truncate">
                        {grp.label}
                      </div>
                      <div className="grid grid-cols-6 sm:grid-cols-10 lg:grid-cols-4 gap-1.5">
                        {grp.items.map(renderButton)}
                      </div>
                    </div>
                  ))}
                </div>
              );
            }

            return (
              <div className="grid grid-cols-6 sm:grid-cols-10 lg:grid-cols-4 gap-1.5">
                {visibleItems.map(renderButton)}
              </div>
            );
          })()}

          <div className="mt-4 pt-3 border-t border-[var(--line)] space-y-1.5 text-[11px] text-[#876870] dark:text-[#b88c95]">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-teal-500" />
              Đã làm
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Đánh dấu xem lại
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full border border-[#ef6c7e]" />
              Chưa làm
            </div>
          </div>
        </aside>
          </>
        )}
      </div>

      {/* Calculator & Scratchpad */}
      <CalculatorModal isOpen={showCalc} onClose={() => setShowCalc(false)} />
      <ScratchpadModal
        isOpen={showScratchpad}
        onClose={() => setShowScratchpad(false)}
      />

      {/* Submit Section / Exam Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl p-6 shadow-[0_32px_90px_-28px_rgba(38,17,24,0.45)] border border-[var(--line)]">
            <div className="flex items-center gap-2.5 mb-3">
              <AlertTriangle className="w-5 h-5 text-crimson shrink-0" />
              <h3 className="text-base font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                {isLastSection
                  ? 'Xác nhận nộp bài & Xem kết quả'
                  : `Xác nhận nộp ${currentSection?.title}?`}
              </h3>
            </div>
            <p className="text-sm text-[#5e4249] dark:text-[#ebc9cf] leading-relaxed">
              Bạn đã làm{' '}
              <span className="font-semibold text-[#2a161b] dark:text-white font-mono">
                {answeredInSection}/{sectionQuestions.length}
              </span>{' '}
              câu trong phần này. Thời gian còn lại:{' '}
              <span className="font-semibold text-crimson dark:text-[#fbbac3] font-mono">
                {formatDuration(remainingSeconds)}
              </span>
              .
              {!isLastSection &&
                ' Sau khi nộp, đáp án phần này sẽ được khóa và chuyển sang phần tiếp theo.'}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="btn btn-pill btn-sm"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                onClick={() => completeCurrentSection(false)}
                disabled={isSubmitting}
                className="btn btn-crimson btn-sm"
              >
                {isLastSection ? 'Nộp bài & Xem kết quả' : 'Nộp phần này'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Anti-Cheat Violation Warning Modal */}
      {violationModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#261118]/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl p-6 shadow-2xl border-2 border-rose-500">
            <div className="flex items-center gap-2.5 mb-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">
                Cảnh báo vi phạm quy chế ({violationModal.count}/3)
              </h3>
            </div>
            <p className="text-sm text-[#5e4249] dark:text-[#ebc9cf] leading-relaxed">
              Lý do:{' '}
              <span className="font-semibold text-[#2a161b] dark:text-white">
                {violationModal.reason}
              </span>
              .
            </p>
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              Còn {Math.max(0, 3 - violationModal.count)} lần cảnh báo. Nếu vượt quá 3 lần
              vi phạm, hệ thống sẽ tự động khóa bài và nộp bài ngay lập tức!
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  requestFullscreenSafe();
                  setViolationModal(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                {violationModal.needsFullscreen
                  ? 'Quay lại Toàn màn hình & Tiếp tục'
                  : 'Đã hiểu & Tiếp tục làm bài'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
