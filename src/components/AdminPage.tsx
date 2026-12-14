import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  FileUp,
  Flag,
  FolderOpen,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateBulkPersonalAccessCodes,
  generateRandomAccessCode,
} from '../lib/accessCodeService';
import { deleteExam, fetchExams, updateExamAccessCode, upsertExam } from '../lib/examService';
import {
  DEFAULT_GEMINI_MODEL,
  extractExamFromPdf,
  fillMissingQuestionsFromPdf,
} from '../lib/pdfExamImporter';
import { fetchQuestionReports, type QuestionReportRecord } from '../lib/reportService';
import {
  addAppAdmin,
  fetchAppAdmins,
  removeAppAdmin,
  SUPER_ADMIN_EMAIL,
  type AppAdminRecord,
} from '../lib/profileService';
import { EXAM_FORMATS } from '../config/examFormats';
import type { Exam, ExamSection, ExamType, Passage, Question } from '../types/exam';
import { auditExamQuestions, type ExamAuditReport } from '../utils/examAudit';
import { mapVactSectionLabel, normalizeImportedExamJson } from '../utils/examJsonNormalizer';
import { EXAM_TYPES, getAdminSectionsForType, getExamTypeMeta, normalizeExamType } from '../utils/examTypes';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminSupportersTab } from './AdminSupportersTab';
import { BenchmarkAdminTab } from './BenchmarkAdminTab';
import { CloudBackdrop } from './CloudBackdrop';
import { ExamAnalyticsTab } from './ExamAnalyticsTab';
import { ParabolLogo } from './ParabolLogo';
import { MathText } from './MathText';
import { MergeExamsModal } from './MergeExamsModal';
import { QuestionEditorCard } from './QuestionEditorCard';
import { TsaMathBankTab } from './TsaMathBankTab';

interface AdminPageProps {
  userEmail?: string | null;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  onBackHome: () => void;
  onExamCreated: () => void;
  onTestExam?: (exam: Exam) => void;
}

const ADMIN_SESSION_KEY = 'bopbop-admin-unlocked';
const ADMIN_DRAFT_STORAGE_KEY = 'parabol-admin-exam-draft-v1';
const GEMINI_KEY_STORAGE = 'parabol-gemini-api-key';
const GEMINI_MODEL_STORAGE = 'parabol-gemini-model';
const GEMINI_MODEL_PRESETS = [
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-pro-preview',
];
const ADMIN_EMAILS = (
  (import.meta.env.VITE_ADMIN_EMAILS as string | undefined) || ''
)
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

function createEmptyQuestion(index: number): Question {
  return {
    id: `q_${Date.now().toString(36)}_${index}`,
    type: 'single_choice',
    section: 'Tư duy Toán học',
    prompt: '',
    options: [
      { id: 'A', text: '' },
      { id: 'B', text: '' },
      { id: 'C', text: '' },
      { id: 'D', text: '' },
    ],
    correctOption: 'A',
    explanation: '',
    points: 1,
  };
}

function getJsonErrorDetails(raw: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Lỗi cú pháp JSON';
  const posMatch = msg.match(/position\s+(\d+)/i);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    const before = raw.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    return `Lỗi cú pháp JSON tại dòng ${line}, cột ${col}: ${msg}`;
  }
  return `Lỗi cú pháp JSON: ${msg}`;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  userEmail,
  isAdmin = false,
  isSuperAdmin = false,
  onBackHome,
  onExamCreated,
  onTestExam,
}) => {
  const isEmailAdmin =
    isAdmin ||
    isSuperAdmin ||
    (Boolean(userEmail) && ADMIN_EMAILS.includes(userEmail!.trim().toLowerCase()));

  const [unlocked, setUnlocked] = useState<boolean>(() => {
    if (isEmailAdmin) return true;
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  });
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (isEmailAdmin) {
      setUnlocked(true);
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    }
  }, [isEmailAdmin]);

  // Tabs: 'repo' | 'editor' | 'math_bank' | 'benchmarks' | 'analytics' | 'reports' | 'admins'
  const [activeTab, setActiveTab] = useState<
    'repo' | 'editor' | 'math_bank' | 'benchmarks' | 'analytics' | 'reports' | 'supporters' | 'admins'
  >('repo');
  const [analyticsExamId, setAnalyticsExamId] = useState<string>('');
  const [reports, setReports] = useState<QuestionReportRecord[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  // Super Admin state
  const [adminList, setAdminList] = useState<AppAdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminMsg, setAdminMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Repo state
  const [repoExams, setRepoExams] = useState<Exam[]>([]);
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [fromFallback, setFromFallback] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [repoBanner, setRepoBanner] = useState<{
    text: string;
    mergedExam?: Exam;
  } | null>(null);

  // Visual Editor state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [examType, setExamType] = useState<ExamType>('TSA');
  const [section, setSection] = useState('Tổng hợp');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [antiCheat, setAntiCheat] = useState(true);
  const [continuousMode, setContinuousMode] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [accessExpiresAt, setAccessExpiresAt] = useState('');
  const [maxAttemptsPerUser, setMaxAttemptsPerUser] = useState('1');
  const [bulkCodeCount, setBulkCodeCount] = useState('50');
  const [generatedBulkCodes, setGeneratedBulkCodes] = useState<string[]>([]);
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [copiedBulkCodes, setCopiedBulkCodes] = useState(false);
  const [quickCodeExam, setQuickCodeExam] = useState<Exam | null>(null);
  const [quickCodeInput, setQuickCodeInput] = useState('');
  const [quickCodeHideScore, setQuickCodeHideScore] = useState(true);
  const [quickCodeReleaseDate, setQuickCodeReleaseDate] = useState('');
  const [savingQuickCode, setSavingQuickCode] = useState(false);
  const [sections, setSections] = useState<ExamSection[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [questions, setQuestions] = useState<Question[]>([createEmptyQuestion(1)]);

  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Secondary JSON Import Modal
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  // AI PDF Importer state
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    const envKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ?? '';
    if (typeof window === 'undefined') return envKey;
    return localStorage.getItem(GEMINI_KEY_STORAGE) || envKey;
  });
  const [geminiModel, setGeminiModel] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_GEMINI_MODEL;
    const saved = localStorage.getItem(GEMINI_MODEL_STORAGE);
    if (
      !saved ||
      saved === 'gemini-2.5-pro' ||
      saved.includes('3.8-') ||
      saved.includes('3.5-')
    ) {
      return DEFAULT_GEMINI_MODEL;
    }
    return saved;
  });
  const [customModelMode, setCustomModelMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem(GEMINI_MODEL_STORAGE);
    return Boolean(
      saved &&
        saved !== 'gemini-2.5-pro' &&
        !saved.includes('3.8-') &&
        !saved.includes('3.5-') &&
        !GEMINI_MODEL_PRESETS.includes(saved)
    );
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [driveUrl, setDriveUrl] = useState<string>('');
  const [ingestingDrive, setIngestingDrive] = useState(false);
  const [expectedQuestionCount, setExpectedQuestionCount] = useState<string>('');
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [extractProgressText, setExtractProgressText] = useState<string>('');
  const pdfAbortControllerRef = useRef<AbortController | null>(null);
  const [auditReport, setAuditReport] = useState<ExamAuditReport | null>(null);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [bulkSectionChoice, setBulkSectionChoice] = useState<string>('');
  const [bulkPassageChoice, setBulkPassageChoice] = useState<string>('');
  const [draftState, setDraftState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [pendingDraft, setPendingDraft] = useState<{
    editingId?: string;
    title: string;
    description: string;
    examType: ExamType;
    section: string;
    durationMinutes: number;
    antiCheat: boolean;
    continuousMode: boolean;
    sections: ExamSection[];
    passages: Passage[];
    questions: Question[];
    expectedQuestionCount?: string;
    auditReport?: ExamAuditReport | null;
    savedAt: number;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const loadRepo = useCallback(async () => {
    setLoadingRepo(true);
    const res = await fetchExams();
    setRepoExams(res.exams);
    setFromFallback(res.fromFallback);
    setLoadingRepo(false);
  }, []);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    const list = await fetchQuestionReports();
    setReports(list);
    setLoadingReports(false);
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;

  const loadAdmins = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoadingAdmins(true);
    const res = await fetchAppAdmins();
    setAdminList(res.admins);
    if (res.errorMessage) {
      setAdminMsg({ type: 'error', text: res.errorMessage });
    }
    setLoadingAdmins(false);
  }, [isSuperAdmin]);

  useEffect(() => {
    if (unlocked) {
      loadRepo();
      if (isSuperAdmin) {
        loadAdmins();
      }
    }
  }, [unlocked, isSuperAdmin, loadRepo, loadAdmins]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    const res = await addAppAdmin(newAdminEmail, userEmail);
    if (res.ok) {
      setAdminMsg({
        type: 'success',
        text: `Đã cấp quyền Quản trị viên cho ${newAdminEmail.trim().toLowerCase()}.`,
      });
      setNewAdminEmail('');
      await loadAdmins();
    } else {
      setAdminMsg({ type: 'error', text: res.errorMessage ?? 'Không thể thêm QTV.' });
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    setAdminMsg(null);
    const res = await removeAppAdmin(email);
    if (res.ok) {
      setAdminMsg({ type: 'success', text: `Đã gỡ quyền Quản trị viên của ${email}.` });
      await loadAdmins();
    } else {
      setAdminMsg({ type: 'error', text: res.errorMessage ?? 'Không thể gỡ quyền.' });
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim() === '2009') {
      setUnlocked(true);
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      setAuthError('');
    } else {
      setAuthError('Mật khẩu quản trị không chính xác.');
    }
  };

  const resetEditorToNew = () => {
    setEditingId(undefined);
    setTitle('');
    setDescription('');
    setExamType('TSA');
    setSection('Tổng hợp');
    setDurationMinutes(60);
    setAntiCheat(true);
    setContinuousMode(false);
    setAccessCode('');
    setAccessExpiresAt('');
    setMaxAttemptsPerUser('1');
    setGeneratedBulkCodes([]);
    setSections([]);
    setPassages([]);
    setQuestions([createEmptyQuestion(1)]);
    setStatusBanner(null);
    setActiveTab('editor');
  };

  useEffect(() => {
    if (activeTab !== 'editor') return;
    const hasMeaningfulContent =
      title.trim().length > 0 ||
      questions.length > 1 ||
      (questions[0]?.prompt ?? '').trim().length > 0 ||
      passages.length > 0;
    if (!hasMeaningfulContent) return;

    setDraftState('saving');
    const timer = window.setTimeout(() => {
      try {
        const now = Date.now();
        localStorage.setItem(
          ADMIN_DRAFT_STORAGE_KEY,
          JSON.stringify({
            editingId,
            title,
            description,
            examType,
            section,
            durationMinutes,
            antiCheat,
            continuousMode,
            sections,
            passages,
            questions,
            expectedQuestionCount,
            auditReport,
            savedAt: now,
          })
        );
        setDraftSavedAt(now);
        setDraftState('saved');
      } catch {
        setDraftState('idle');
      }
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    editingId,
    title,
    description,
    examType,
    section,
    durationMinutes,
    antiCheat,
    continuousMode,
    sections,
    passages,
    questions,
    expectedQuestionCount,
    auditReport,
  ]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    setEditingId(pendingDraft.editingId);
    setTitle(pendingDraft.title);
    setDescription(pendingDraft.description);
    setExamType(normalizeExamType(pendingDraft.examType));
    setSection(pendingDraft.section || 'Tổng hợp');
    setDurationMinutes(pendingDraft.durationMinutes || 60);
    setAntiCheat(pendingDraft.antiCheat);
    setContinuousMode(pendingDraft.continuousMode);
    setSections(pendingDraft.sections ?? []);
    setPassages(pendingDraft.passages ?? []);
    setQuestions(
      pendingDraft.questions.length > 0
        ? pendingDraft.questions
        : [createEmptyQuestion(1)]
    );
    if (pendingDraft.expectedQuestionCount !== undefined) {
      setExpectedQuestionCount(pendingDraft.expectedQuestionCount);
    }
    setAuditReport(pendingDraft.auditReport ?? null);
    setSelectedQuestionIds([]);
    setPendingDraft(null);
    setStatusBanner({
      type: 'success',
      text: `Đã khôi phục bản nháp (${pendingDraft.questions.length} câu hỏi).`,
    });
  };

  const handleDismissDraft = () => {
    try {
      localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setPendingDraft(null);
  };

  const handleEditExam = (exam: Exam) => {
    setEditingId(exam.is_sample ? undefined : exam.id);
    setTitle(exam.title);
    setDescription(exam.description);
    setExamType(normalizeExamType(exam.exam_type));
    setSection(exam.section || 'Tổng hợp');
    setDurationMinutes(exam.duration_minutes || 60);
    setAntiCheat(exam.anti_cheat !== false);
    setContinuousMode(Boolean(exam.continuous_mode));
    setAccessCode(exam.access_code || '');
    setAccessExpiresAt(
      exam.access_expires_at ? exam.access_expires_at.slice(0, 16) : ''
    );
    setMaxAttemptsPerUser(
      exam.max_attempts_per_user ? String(exam.max_attempts_per_user) : ''
    );
    setGeneratedBulkCodes([]);
    setSections(exam.sections ?? []);
    setPassages(exam.passages ?? []);
    setQuestions(
      exam.questions.length > 0 ? exam.questions : [createEmptyQuestion(1)]
    );
    setSelectedQuestionIds([]);
    setAuditReport(null);
    setStatusBanner(null);
    setActiveTab('editor');
  };

  const handleCloneExam = (source?: Exam) => {
    const baseTitle = (source ? source.title : title).trim() || 'Đề thi mới';
    const clonedTitle = baseTitle.endsWith('(Bản sao)')
      ? baseTitle
      : `${baseTitle} (Bản sao)`;
    const srcPassages = source ? source.passages ?? [] : passages;
    const srcQuestions = source ? source.questions : questions;
    const srcSections = source ? source.sections ?? [] : sections;

    setEditingId(undefined);
    setTitle(clonedTitle);
    setDescription(source ? source.description : description);
    setExamType(normalizeExamType(source ? source.exam_type : examType));
    setSection(source ? source.section || 'Tổng hợp' : section);
    setDurationMinutes(source ? source.duration_minutes || 60 : durationMinutes);
    setAntiCheat(source ? source.anti_cheat !== false : antiCheat);
    setContinuousMode(source ? Boolean(source.continuous_mode) : continuousMode);
    setSections(JSON.parse(JSON.stringify(srcSections)));
    setPassages(JSON.parse(JSON.stringify(srcPassages)));
    setQuestions(JSON.parse(JSON.stringify(srcQuestions.length > 0 ? srcQuestions : [createEmptyQuestion(1)])));
    setSelectedQuestionIds([]);
    setAuditReport(null);
    setStatusBanner({
      type: 'success',
      text: `Đã nhân bản thành "${clonedTitle}". Bấm "Lưu đề lên hệ thống" để lưu thành đề mới.`,
    });
    setActiveTab('editor');
  };

  const buildCurrentEditorExam = (): Exam => {
    const totalSectionMinutes = sections.reduce(
      (sum, s) => sum + (Number(s.duration_minutes) || 0),
      0
    );
    return {
      id: editingId || `draft-${Date.now()}`,
      title: title.trim() || 'Đề thi chưa đặt tên',
      description: description.trim() || 'Đề luyện thi trực tuyến Parabol',
      exam_type: examType,
      section,
      duration_minutes:
        !continuousMode && sections.length > 0 && totalSectionMinutes > 0
          ? totalSectionMinutes
          : Math.max(5, Number(durationMinutes) || 60),
      anti_cheat: antiCheat,
      continuous_mode: continuousMode,
      access_code: accessCode.trim() ? accessCode.trim().toUpperCase() : null,
      access_expires_at: accessExpiresAt ? new Date(accessExpiresAt).toISOString() : null,
      max_attempts_per_user:
        Number(maxAttemptsPerUser) > 0 ? Number(maxAttemptsPerUser) : null,
      sections: sections.length > 0 ? sections : undefined,
      passages,
      questions,
    };
  };

  const handleExportJson = (exam: Exam) => {
    const clean = {
      title: exam.title,
      description: exam.description,
      exam_type: normalizeExamType(exam.exam_type),
      section: exam.section ?? 'Tổng hợp',
      duration_minutes: exam.duration_minutes,
      anti_cheat: exam.anti_cheat !== false,
      continuous_mode: Boolean(exam.continuous_mode),
      ...(exam.sections && exam.sections.length > 0 ? { sections: exam.sections } : {}),
      passages: exam.passages,
      questions: exam.questions,
    };
    const blob = new Blob([JSON.stringify(clean, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exam.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'tsa-exam'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteExam(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (res.ok) {
      await loadRepo();
      onExamCreated();
    } else {
      setStatusBanner({
        type: 'error',
        text: `Không thể xóa đề: ${res.errorMessage}`,
      });
    }
  };

  const handleAddPassage = () => {
    let idx = passages.length + 1;
    while (passages.some((p) => p.id === `p${idx}`)) {
      idx += 1;
    }
    setPassages((prev) => [
      ...prev,
      {
        id: `p${idx}`,
        section: 'Tư duy Đọc hiểu',
        title: `Ngữ liệu ${idx}`,
        content: '',
      },
    ]);
  };

  const handleSaveExam = async () => {
    setStatusBanner(null);
    if (!title.trim()) {
      setStatusBanner({ type: 'error', text: 'Vui lòng nhập Tên đề thi.' });
      return;
    }
    if (questions.length === 0) {
      setStatusBanner({
        type: 'error',
        text: 'Đề thi cần có ít nhất 1 câu hỏi.',
      });
      return;
    }

    setSaving(true);
    const totalSectionMinutes = sections.reduce(
      (sum, s) => sum + (Number(s.duration_minutes) || 0),
      0
    );
    const res = await upsertExam({
      id: editingId,
      title: title.trim(),
      description: description.trim() || 'Đề luyện thi trực tuyến Parabol',
      exam_type: examType,
      section,
      duration_minutes:
        !continuousMode && sections.length > 0 && totalSectionMinutes > 0
          ? totalSectionMinutes
          : Math.max(5, Number(durationMinutes) || 60),
      anti_cheat: antiCheat,
      continuous_mode: continuousMode,
      access_code: accessCode.trim() ? accessCode.trim().toUpperCase() : null,
      access_expires_at: accessExpiresAt ? new Date(accessExpiresAt).toISOString() : null,
      max_attempts_per_user:
        Number(maxAttemptsPerUser) > 0 ? Number(maxAttemptsPerUser) : null,
      sections: sections.length > 0 ? sections : undefined,
      passages,
      questions,
    });
    setSaving(false);

    if (res.ok) {
      setEditingId(res.id);
      try {
        localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setPendingDraft(null);
      setStatusBanner({
        type: 'success',
        text: `Đã lưu thành công đề "${title.trim()}" (${questions.length} câu hỏi) lên Supabase!`,
      });
      await loadRepo();
      onExamCreated();
    } else {
      setStatusBanner({
        type: 'error',
        text: `Không thể lưu lên Supabase: ${res.errorMessage}`,
      });
    }
  };

  const handleIngestDrive = async () => {
    setStatusBanner(null);
    if (!driveUrl.trim()) {
      setStatusBanner({ type: 'error', text: 'Vui lòng dán link Google Drive (folder hoặc file PDF công khai).' });
      return;
    }
    setIngestingDrive(true);
    try {
      const res = await fetch('/api/admin/ingest-drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driveUrl: driveUrl.trim() }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        output?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Không thể nạp đề từ Google Drive');
      }
      setDriveUrl('');
      await loadRepo();
      setStatusBanner({
        type: 'success',
        text: `Đã tải & nạp đề từ Google Drive thành công! ${data.output?.split('\n').filter((l) => l.includes('[SUMMARY]')).pop() ?? ''}`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? `Lỗi Google Drive ingest: ${err.message}` : 'Lỗi Google Drive ingest.',
      });
    } finally {
      setIngestingDrive(false);
    }
  };

  const handleBackendAutoImportPdf = async () => {
    setStatusBanner(null);
    if (!pdfFile) {
      setStatusBanner({ type: 'error', text: 'Vui lòng chọn file PDF đề thi trước.' });
      return;
    }

    setExtractingPdf(true);
    setExtractProgressText('Đang gửi PDF tới Backend 300 DPI Pipeline...');

    try {
      const arrayBuf = await pdfFile.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const pdfBase64 = btoa(binary);

      const res = await fetch('/api/import-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: pdfFile.name,
          pdfBase64,
          geminiKey: geminiApiKey.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        result?: {
          examId: string;
          publicJsonUrl: string;
          imagesCropped: number;
          totalQuestions: number;
          supabase?: { ok?: boolean; message?: string };
        };
      };

      if (!res.ok || !data.ok || !data.result) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setExtractProgressText('Đang tải lại danh sách đề thi...');
      await loadRepo();

      const examJsonRes = await fetch(data.result.publicJsonUrl, { cache: 'no-store' });
      if (examJsonRes.ok) {
        const rawJson = await examJsonRes.json();
        const { exam: normalizedExam } = normalizeImportedExamJson(rawJson, examType);
        setTitle(normalizedExam.title);
        setDescription(normalizedExam.description);
        setSection(normalizedExam.section || 'Tổng hợp');
        setDurationMinutes(normalizedExam.duration_minutes);
        if (normalizedExam.sections) setSections(normalizedExam.sections);
        setPassages(normalizedExam.passages);
        setQuestions(normalizedExam.questions);
      }

      setStatusBanner({
        type: 'success',
        text: `Đã tự động chuyển đổi PDF -> JSON chuẩn TSA (${data.result.totalQuestions} câu, cắt ${data.result.imagesCropped} ảnh 300 DPI) và nạp thẳng lên web!`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? `Lỗi Backend PDF Pipeline: ${err.message}`
            : 'Lỗi xử lý PDF trên backend.',
      });
    } finally {
      setExtractingPdf(false);
      setExtractProgressText('');
    }
  };

  const handleExtractPdf = async () => {
    setStatusBanner(null);
    if (!pdfFile) {
      setStatusBanner({ type: 'error', text: 'Vui lòng chọn file PDF đề thi trước.' });
      return;
    }
    if (!geminiApiKey.trim()) {
      setStatusBanner({
        type: 'error',
        text: 'Vui lòng nhập Gemini API Key để AI bóc tách file PDF.',
      });
      return;
    }

    setExtractingPdf(true);
    setExtractProgressText('Đang chuẩn bị bóc tách PDF...');
    const controller = new AbortController();
    pdfAbortControllerRef.current = controller;

    try {
      const parsedExpected = Number(expectedQuestionCount);
      const validExpected =
        Number.isFinite(parsedExpected) && parsedExpected > 0
          ? Math.floor(parsedExpected)
          : undefined;

      const extracted = await extractExamFromPdf({
        file: pdfFile,
        apiKey: geminiApiKey,
        targetExamType: examType,
        model: geminiModel,
        expectedQuestionCount: validExpected,
        signal: controller.signal,
        onProgress: setExtractProgressText,
        onBatchComplete: (partial) => {
          if (partial.title) setTitle(partial.title);
          if (partial.description) setDescription(partial.description);
          if (partial.section) setSection(partial.section);
          if (partial.duration_minutes) setDurationMinutes(Number(partial.duration_minutes));
          if (partial.sections) setSections(partial.sections);
          if (partial.passages) setPassages(partial.passages);
          if (partial.questions && partial.questions.length > 0) {
            setQuestions(partial.questions);
          }
        },
      });

      const finalPassages = extracted.passages ?? [];
      const finalQuestions =
        extracted.questions && extracted.questions.length > 0
          ? extracted.questions
          : [createEmptyQuestion(1)];

      setTitle(extracted.title ?? '');
      setDescription(extracted.description ?? '');
      setSection(extracted.section ?? 'Tổng hợp');
      setDurationMinutes(Number(extracted.duration_minutes ?? 60));
      setSections(extracted.sections ?? []);
      setPassages(finalPassages);
      setQuestions(finalQuestions);

      setAuditReport(
        auditExamQuestions({
          questions: finalQuestions,
          passages: finalPassages,
          expectedQuestionCount: validExpected,
        })
      );

      const extractedCount = extracted.questions?.length ?? 0;
      const imgCount = extracted.uploadedImagesCount ?? 0;
      const imgNote = imgCount > 0 ? ` và cắt/tải ${imgCount} hình ảnh` : '';

      if (extracted.aborted) {
        setStatusBanner({
          type: 'warning',
          text: `Đã dừng bóc tách sớm — giữ lại ${extractedCount} câu hỏi & ${finalPassages.length} ngữ liệu đã bóc được${imgNote}.`,
        });
      } else if (validExpected && extractedCount < validExpected) {
        const missing = validExpected - extractedCount;
        setStatusBanner({
          type: 'warning',
          text: `AI bóc tách được ${extractedCount}/${validExpected} câu${imgNote} — xem mục Cảnh báo rà soát bên dưới để bổ sung ${missing} câu còn thiếu.`,
        });
      } else {
        setStatusBanner({
          type: 'success',
          text: `AI đã bóc tách thành công ${extractedCount} câu hỏi, ${finalPassages.length} ngữ liệu${imgNote} từ PDF! Hãy kiểm tra lại bên dưới và bấm "Lưu đề lên hệ thống".`,
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi bóc tách đề từ PDF.',
      });
    } finally {
      pdfAbortControllerRef.current = null;
      setExtractingPdf(false);
      setExtractProgressText('');
    }
  };

  const handleFillMissingQuestions = async () => {
    if (!pdfFile) {
      setStatusBanner({
        type: 'error',
        text: 'Vui lòng giữ file PDF đề thi đã chọn để AI rà soát bù câu thiếu.',
      });
      return;
    }
    if (!geminiApiKey.trim()) {
      setStatusBanner({
        type: 'error',
        text: 'Vui lòng nhập Gemini API Key để AI rà soát câu thiếu.',
      });
      return;
    }

    const parsedExpected = Number(expectedQuestionCount);
    const validExpected =
      Number.isFinite(parsedExpected) && parsedExpected > 0
        ? Math.floor(parsedExpected)
        : undefined;

    setExtractingPdf(true);
    setExtractProgressText('AI đang rà soát lại PDF để tìm các câu hỏi còn thiếu...');
    try {
      const res = await fillMissingQuestionsFromPdf({
        file: pdfFile,
        apiKey: geminiApiKey,
        targetExamType: examType,
        model: geminiModel,
        expectedQuestionCount: validExpected,
        passages,
        existingQuestions: questions,
        onProgress: setExtractProgressText,
      });

      setQuestions(res.questions);

      const imgNote =
        res.uploadedImagesCount > 0
          ? ` và cắt/tải thêm ${res.uploadedImagesCount} hình ảnh`
          : '';

      if (res.addedCount === 0) {
        setStatusBanner({
          type: 'warning',
          text: `AI đã rà soát thêm nhưng chưa tìm thấy câu mới nào (hiện có ${res.questions.length}${validExpected ? `/${validExpected}` : ''} câu). Bạn có thể bấm thử lại hoặc bổ sung thủ công.`,
        });
      } else if (validExpected && res.questions.length < validExpected) {
        const missing = validExpected - res.questions.length;
        setStatusBanner({
          type: 'warning',
          text: `AI đã bù thêm ${res.addedCount} câu${imgNote} (hiện có ${res.questions.length}/${validExpected} câu) — còn thiếu ${missing} câu.`,
        });
      } else {
        setStatusBanner({
          type: 'success',
          text: `AI đã bù thêm ${res.addedCount} câu${imgNote}! Tổng cộng hiện có ${res.questions.length} câu hỏi.`,
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi rà soát bù câu thiếu từ PDF.',
      });
    } finally {
      setExtractingPdf(false);
      setExtractProgressText('');
    }
  };

  const handleImportJsonToEditor = () => {
    setJsonError(null);
    if (!jsonInput.trim()) {
      setJsonError('Vui lòng dán nội dung JSON trước khi nhập.');
      return;
    }

    try {
      let rawParsed: unknown;
      try {
        rawParsed = JSON.parse(jsonInput);
      } catch (err) {
        setJsonError(getJsonErrorDetails(jsonInput, err));
        return;
      }

      const result = normalizeImportedExamJson(rawParsed, examType);
      const normalized = result.exam;

      setTitle(normalized.title);
      setDescription(normalized.description);
      setExamType(normalizeExamType(normalized.exam_type));
      setSection(normalized.section ?? 'Tổng hợp');
      setDurationMinutes(normalized.duration_minutes);
      setAntiCheat(normalized.anti_cheat !== false);
      setContinuousMode(Boolean(normalized.continuous_mode));
      setSections(normalized.sections ?? []);
      setPassages(normalized.passages ?? []);
      setQuestions(normalized.questions);
      setJsonModalOpen(false);
      setJsonInput('');

      const splitSummary =
        result.autoSplitCount >= 2
          ? ` và tự động tách ${result.autoSplitCount} phần thi: ${(normalized.sections ?? []).map((s) => s.title).join(', ')}`
          : '';

      setStatusBanner({
        type: 'success',
        text: `Đã nhận diện kỳ thi ${result.examTypeLabel}${splitSummary} (${normalized.questions.length} câu hỏi). Hãy kiểm tra và bấm "Lưu đề lên hệ thống".`,
      });
    } catch (err) {
      setJsonError(
        err instanceof Error
          ? `Lỗi cấu trúc JSON: ${err.message}`
          : 'Không thể chuẩn hóa dữ liệu JSON. Vui lòng kiểm tra lại định dạng.'
      );
    }
  };

  if (!unlocked) {
    return (
      <div className="relative min-h-screen bg-white dark:bg-[#13090d] flex items-center justify-center p-4 overflow-hidden">
        <CloudBackdrop withBottomFade={false} subtle />
        <div className="relative glass-card w-full max-w-sm rounded-[26px] p-6">
          <button
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#876870] dark:text-[#c49ba3] hover:text-crimson mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại
          </button>

          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-[#ffeff1] dark:bg-[#dc263e]/20 border border-[#dc263e]/25 text-crimson dark:text-[#fbbac3] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-[#2a161b] dark:text-white">
                Quản trị viên
              </h1>
              <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                Nhập mật khẩu quản trị (hoặc dùng email Admin)
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu..."
                autoFocus
                className="w-full rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2.5 text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:ring-2 focus:ring-crimson/15 focus:outline-none"
              />
              {authError && (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-crimson w-full !py-2.5"
            >
              Mở khóa trang Quản trị
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fff7f8] dark:bg-[#13090d] text-[#2a161b] dark:text-[#fff2f4] pb-20">
      {/* Frosted Header */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-white/80 dark:bg-[#190c11]/85 border-b border-[var(--line)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ParabolLogo size={24} showText={false} className="shrink-0" />
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-crimson truncate">
              Quản trị Parabol
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex rounded-full bg-[#ffeff1]/80 dark:bg-[#241219] border border-[var(--line)] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('repo')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'repo'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Kho đề ({repoExams.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('editor')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'editor'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                {editingId ? 'Sửa đề' : 'Tạo đề mới'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('benchmarks')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'benchmarks'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                Điểm chuẩn
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'analytics'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Phổ điểm
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'reports'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                Báo lỗi
                {pendingReportsCount > 0 && (
                  <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.2 text-[10px] font-bold">
                    {pendingReportsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('supporters')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'supporters'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                💛 Vinh danh
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('math_bank')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'math_bank'
                    ? 'bg-crimson text-white shadow-xs'
                    : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ngân hàng Toán TSA
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admins')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    activeTab === 'admins'
                      ? 'bg-crimson text-white shadow-xs'
                      : 'text-[#5e4249] dark:text-[#ebc9cf] hover:text-crimson'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Quản lý QTV
                </button>
              )}
            </div>

            <button
              onClick={onBackHome}
              className="btn btn-pill btn-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-crimson" />
              Trang chủ
            </button>
          </div>
        </div>

        {/* Mobile Tabs */}
        <div
          className={`sm:hidden grid border-t border-[var(--line)] bg-white/90 dark:bg-[#190c11] ${
            isSuperAdmin ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('repo')}
            className={`py-2.5 text-xs font-semibold border-b-2 ${
              activeTab === 'repo'
                ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                : 'border-transparent text-[#876870]'
            }`}
          >
            Kho đề ({repoExams.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            className={`py-2.5 text-xs font-semibold border-b-2 ${
              activeTab === 'editor'
                ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                : 'border-transparent text-[#876870]'
            }`}
          >
            {editingId ? 'Sửa đề' : 'Tạo đề mới'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('benchmarks')}
            className={`py-2.5 text-xs font-semibold border-b-2 ${
              activeTab === 'benchmarks'
                ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                : 'border-transparent text-[#876870]'
            }`}
          >
            Điểm chuẩn
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`py-2.5 text-xs font-semibold border-b-2 ${
              activeTab === 'analytics'
                ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                : 'border-transparent text-[#876870]'
            }`}
          >
            Phổ điểm
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('math_bank')}
            className={`py-2.5 text-xs font-semibold border-b-2 ${
              activeTab === 'math_bank'
                ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                : 'border-transparent text-[#876870]'
            }`}
          >
            Ngân hàng Toán
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admins')}
              className={`py-2.5 text-xs font-semibold border-b-2 ${
                activeTab === 'admins'
                  ? 'border-crimson text-crimson dark:text-[#fbbac3]'
                  : 'border-transparent text-[#876870]'
              }`}
            >
              Quản lý QTV
            </button>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8">
        {/* TAB 1: REPO MANAGER */}
        {activeTab === 'repo' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-medium text-[#2a161b] dark:text-white">
                  Danh sách đề thi trên Supabase
                </h2>
                <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                  Quản lý, chỉnh sửa trực quan hoặc xuất bản sao lưu JSON.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedExamIds.length >= 2 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMergeModalOpen(true)}
                      className="btn btn-crimson btn-sm"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Gộp {selectedExamIds.length} đề đã chọn
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedExamIds([])}
                      className="btn btn-pill btn-sm"
                    >
                      Bỏ chọn
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={loadRepo}
                  disabled={loadingRepo}
                  className="btn btn-pill btn-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-crimson ${loadingRepo ? 'animate-spin' : ''}`} />
                  Làm mới
                </button>
                <button
                  type="button"
                  onClick={resetEditorToNew}
                  className="btn btn-crimson btn-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tạo đề mới
                </button>
              </div>
            </div>

            {repoBanner && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{repoBanner.text}</span>
                </div>
                {repoBanner.mergedExam && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = repoBanner.mergedExam;
                      setRepoBanner(null);
                      if (target) handleEditExam(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Mở chỉnh sửa đề vừa gộp
                  </button>
                )}
              </div>
            )}

            {fromFallback && (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                Bảng <code>exams</code> trên Supabase đang trống — đang hiển thị đề mẫu mặc định. Bạn có thể bấm <strong>Sửa đề</strong> để tùy chỉnh và lưu thành đề mới trên Supabase.
              </div>
            )}

            <div className="space-y-3">
              {repoExams.map((exam) => {
                const typeMeta = getExamTypeMeta(normalizeExamType(exam.exam_type));
                const isSelected = selectedExamIds.includes(exam.id);
                return (
                  <div
                    key={exam.id}
                    className={`lift-card glass-card rounded-[22px] p-4 sm:p-5 flex flex-col gap-3.5 transition-colors ${
                      isSelected
                        ? 'border-crimson/60 bg-[#ffeff1]/50 dark:bg-[#dc263e]/15'
                        : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          setSelectedExamIds((prev) =>
                            prev.includes(exam.id)
                              ? prev.filter((id) => id !== exam.id)
                              : [...prev, exam.id]
                          );
                        }}
                        aria-label={`Chọn đề ${exam.title} để gộp`}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-crimson text-crimson focus:ring-crimson cursor-pointer"
                      />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.shortLabel}
                          </span>
                          <span className="rounded-full border border-[var(--line)] bg-white/80 dark:bg-[#241219] px-2.5 py-0.5 text-[11px] font-medium text-[#5e4249] dark:text-[#ebc9cf]">
                            {exam.section || 'Tổng hợp'}
                          </span>
                          {exam.is_sample && (
                            <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              Đề mẫu
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-medium text-[#2a161b] dark:text-white truncate">
                          {exam.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#876870] dark:text-[#c49ba3] font-mono">
                          <span className="inline-flex items-center gap-1 whitespace-nowrap"><FileText className="w-3.5 h-3.5 text-crimson" />
                            {exam.questions.length} câu hỏi
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap"><Clock className="w-3.5 h-3.5 text-crimson" />
                            {exam.duration_minutes} phút
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--line)]/70">
                      <button
                        type="button"
                        onClick={() => {
                          setAnalyticsExamId(exam.id);
                          setActiveTab('analytics');
                        }}
                        className="btn btn-pill btn-sm"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-crimson" />
                        Phổ điểm
                      </button>
                      {(isAdmin || isSuperAdmin) && onTestExam && (
                        <button
                          type="button"
                          onClick={() => onTestExam(exam)}
                          className="btn btn-pill btn-sm border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                          title="Mở phòng thi ở chế độ Test đề (không lưu BXH/XP)"
                        >
                          🧪 Test đề
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setQuickCodeExam(exam);
                          setQuickCodeInput(exam.access_code || '');
const exp = exam.access_expires_at ? new Date(exam.access_expires_at).getTime() : NaN;
setQuickCodeHideScore(!(Boolean(exam.access_code) && Number.isFinite(exp) && exp <= Date.now()));
setQuickCodeReleaseDate(Number.isFinite(exp) && exp > Date.now() ? String(exam.access_expires_at).slice(0, 10) : '');
                        }}
                        className={`btn btn-pill btn-sm ${
                          exam.access_code
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : ''
                        }`}
                        title="Đặt hoặc xóa mã dự thi cho đề này"
                      >
                        {exam.access_code ? `🔑 Mã: ${exam.access_code}` : '🔑 Đặt mã thi'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditExam(exam)}
                        className="btn btn-pill btn-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-crimson" />
                        Sửa đề
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloneExam(exam)}
                        className="btn btn-pill btn-sm"
                        title="Tạo bản sao để chỉnh sửa nhanh"
                      >
                        📋 Nhân bản
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportJson(exam)}
                        className="btn btn-pill btn-sm"
                      >
                        <Download className="w-3.5 h-3.5 text-[#876870]" />
                        Xuất JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exam)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 dark:border-rose-900/70 bg-rose-50/80 dark:bg-rose-950/30 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2.5: ADMISSION BENCHMARKS */}
        {activeTab === 'benchmarks' && <BenchmarkAdminTab />}

        {/* TAB: TSA MATH BANK & MATRIX MIXER */}
        {activeTab === 'math_bank' && (
          <TsaMathBankTab repoExams={repoExams} onExamPublished={loadRepo} />
        )}

        {/* TAB 2.6: EXAM ANALYTICS */}
        {activeTab === 'analytics' && (
          <ExamAnalyticsTab
            exams={repoExams}
            initialExamId={analyticsExamId}
          />
        )}

        {/* TAB 2.8: SUPPORTERS */}
        {activeTab === 'supporters' && <AdminSupportersTab />}

        {/* TAB 2.7: QUESTION REPORTS */}
        {activeTab === 'reports' && (
          <AdminReportsTab
            reports={reports}
            loading={loadingReports}
            onRefresh={() => void loadReports()}
            onOpenEditQuestion={(examId, questionId) => {
              const found = repoExams.find((e) => e.id === examId);
              if (found) {
                handleEditExam(found);
                window.setTimeout(() => {
                  document
                    .getElementById(`editor-q-${questionId}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 150);
              }
            }}
          />
        )}

        {/* TAB 2: VISUAL EXAM BUILDER */}
        {activeTab === 'editor' && (
          <div className="space-y-6">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg sm:text-xl font-medium text-[#2a161b] dark:text-white">
                    {editingId ? 'Chỉnh sửa đề thi' : 'Soạn đề thi mới (Trực quan)'}
                  </h2>
                  {draftState === 'saving' && (
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                      Đang lưu nháp...
                    </span>
                  )}
                  {draftState === 'saved' && draftSavedAt && (
                    <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                      Đã lưu nháp lúc{' '}
                      {new Date(draftSavedAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                  Điền form trực quan, xem trước LaTeX trực tiếp và lưu thẳng lên Supabase.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setJsonError(null);
                    setJsonModalOpen(true);
                  }}
                  className="btn btn-pill btn-sm"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-crimson" />
                  Import từ JSON
                </button>

                <button
                  type="button"
                  onClick={() => handleCloneExam()}
                  className="btn btn-pill btn-sm"
                  title="Tạo bản sao đề đang soạn"
                >
                  📋 Nhân bản đề
                </button>

                <button
                  type="button"
                  onClick={() => handleExportJson(buildCurrentEditorExam())}
                  className="btn btn-pill btn-sm"
                  title="Xuất file JSON chuẩn hóa của đề hiện tại"
                >
                  ⬇️ Xuất JSON sạch
                </button>

                {(isAdmin || isSuperAdmin) && onTestExam && (
                  <button
                    type="button"
                    onClick={() =>
                      onTestExam({
                        id: editingId || `draft-${Date.now()}`,
                        title: title.trim() || 'Đề test nháp',
                        description: description.trim() || 'Đề kiểm thử QTV',
                        exam_type: examType,
                        section,
                        duration_minutes: Math.max(5, Number(durationMinutes) || 60),
                        anti_cheat: antiCheat,
                        continuous_mode: continuousMode,
                        sections: sections.length > 0 ? sections : undefined,
                        passages,
                        questions,
                      })
                    }
                    className="btn btn-pill btn-sm border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                  >
                    🧪 Test đề này
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveExam}
                  disabled={saving}
                  className="btn btn-crimson btn-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Đang lưu...' : 'Lưu đề lên hệ thống'}
                </button>
              </div>
            </div>

            {pendingDraft && (
              <div className="rounded-2xl border border-indigo-300 bg-indigo-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-900">
                <div>
                  <span className="font-bold">
                    ♻️ Có bản nháp tự động lúc{' '}
                    {new Date(pendingDraft.savedAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>{' '}
                  — &quot;{pendingDraft.title || 'Đề chưa đặt tên'}&quot; ({pendingDraft.questions.length} câu hỏi)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRestoreDraft}
                    className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    ♻️ Khôi phục bản nháp gần nhất
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissDraft}
                    className="rounded-full border border-indigo-300 bg-white hover:bg-indigo-100 px-3 py-1 text-[11px] font-semibold text-indigo-800 cursor-pointer"
                  >
                    Bỏ qua / Xóa nháp
                  </button>
                </div>
              </div>
            )}

            {statusBanner && (
              <div
                className={`rounded-2xl border p-3.5 text-xs sm:text-sm font-medium flex flex-wrap items-center justify-between gap-2.5 ${
                  statusBanner.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                    : statusBanner.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {statusBanner.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{statusBanner.text}</span>
                </div>
                {statusBanner.type === 'warning' && pdfFile && (
                  <button
                    type="button"
                    disabled={extractingPdf}
                    onClick={() => {
                      void handleFillMissingQuestions();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {extractingPdf ? 'Đang rà soát...' : 'Tìm & bù nốt câu thiếu'}
                  </button>
                )}
              </div>
            )}

            {/* AI PDF-to-Exam Importer Card */}
            <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-crimson" />
                  <h3 className="text-sm font-semibold text-[#2a161b] dark:text-white">
                    Nhập nhanh từ file PDF đề thi (Gemini AI)
                  </h3>
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-crimson hover:underline transition-colors"
                >
                  Lấy Gemini API Key miễn phí
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Gemini API Key Input */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Gemini API Key (lưu tại trình duyệt)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#876870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={geminiApiKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGeminiApiKey(val);
                        localStorage.setItem(GEMINI_KEY_STORAGE, val);
                      }}
                      placeholder="AIzaSy..."
                      className="w-full rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] pl-10 pr-10 py-2 text-xs sm:text-sm font-mono text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#876870] hover:text-crimson cursor-pointer"
                      aria-label={showApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                    >
                      {showApiKey ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Gemini Model Selector */}
                <div>
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Model Gemini AI
                  </label>
                  <select
                    value={customModelMode ? '__custom__' : geminiModel}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setCustomModelMode(true);
                      } else {
                        setCustomModelMode(false);
                        setGeminiModel(val);
                        localStorage.setItem(GEMINI_MODEL_STORAGE, val);
                      }
                    }}
                    className="w-full rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-xs sm:text-sm font-mono font-semibold text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                  >
                    {GEMINI_MODEL_PRESETS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__custom__">Tùy chỉnh model khác...</option>
                  </select>
                  {customModelMode && (
                    <input
                      type="text"
                      value={geminiModel}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGeminiModel(val);
                        localStorage.setItem(GEMINI_MODEL_STORAGE, val);
                      }}
                      placeholder="VD: gemini-3.8-flash"
                      className="mt-2 w-full rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-1.5 text-xs font-mono text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                    />
                  )}
                </div>
              </div>

              {/* PDF Drag & Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPdf(true);
                }}
                onDragLeave={() => setIsDraggingPdf(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPdf(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) setPdfFile(dropped);
                }}
                className={`flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-dashed p-4 transition-colors ${
                  isDraggingPdf
                    ? 'border-crimson bg-[#ffeff1]/75 dark:bg-[#dc263e]/20'
                    : 'border-[#ef6c7e]/70 dark:border-[#ef6c7e]/35 bg-[#fff6f7]/80 dark:bg-[#190c11]/70 hover:border-crimson'
                }`}
              >
                <label className="flex items-center gap-3 min-w-0 flex-1 w-full cursor-pointer">
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const selected = e.target.files?.[0] ?? null;
                      setPdfFile(selected);
                    }}
                  />
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#241219] border border-[var(--line)] flex items-center justify-center shrink-0">
                    <FileUp className="w-4 h-4 text-crimson" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] truncate">
                      {pdfFile
                        ? `${pdfFile.name} (${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB)`
                        : 'Kéo thả hoặc bấm để chọn file đề thi (.pdf, tối đa 20MB)'}
                    </p>
                    <p className="text-[11px] text-[#876870] dark:text-[#b88c95]">
                      Hỗ trợ đề Toán, Lý, Hóa, Sinh, Đọc hiểu với công thức LaTeX và bảng đáp án
                    </p>
                  </div>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 w-full sm:w-auto">
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="expected-question-count"
                      className="text-[11px] font-semibold text-[#5e4249] dark:text-[#ebc9cf] whitespace-nowrap"
                    >
                      Số câu dự kiến
                    </label>
                    <input
                      id="expected-question-count"
                      type="number"
                      min={1}
                      max={300}
                      value={expectedQuestionCount}
                      onChange={(e) => setExpectedQuestionCount(e.target.value)}
                      placeholder="VD: 40"
                      className="w-20 rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-3 py-1.5 text-xs font-mono text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleBackendAutoImportPdf();
                    }}
                    disabled={extractingPdf || !pdfFile}
                    className="btn btn-outline btn-sm shrink-0"
                    title="Chạy pipeline backend 300 DPI: cắt ảnh +20px padding, xuất JSON chuẩn TSA và nạp thẳng lên web"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import đề PDF (300 DPI)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleExtractPdf();
                    }}
                    disabled={extractingPdf || !pdfFile}
                    className="btn btn-crimson btn-sm shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {extractingPdf ? 'Đang bóc tách...' : 'Bóc tách đề từ PDF'}
                  </button>
                </div>
              </div>

              {/* Google Drive Folder / File Ingest */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#190c11]/70 p-3.5">
                <input
                  type="url"
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="Dán link Google Drive (folder hoặc file PDF công khai)..."
                  className="flex-1 rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-xs text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleIngestDrive();
                  }}
                  disabled={ingestingDrive || !driveUrl.trim()}
                  className="btn btn-crimson btn-sm shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {ingestingDrive ? 'Đang tải & nạp...' : 'Nạp từ Google Drive'}
                </button>
              </div>

              {extractingPdf && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#5e4249] dark:text-[#ebc9cf]">
                    <span>
                      {extractProgressText || 'AI đang đọc đề & định vị hình ảnh...'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-crimson dark:text-[#fbbac3]">
                        {geminiModel || DEFAULT_GEMINI_MODEL}
                      </span>
                      <button
                        type="button"
                        onClick={() => pdfAbortControllerRef.current?.abort()}
                        className="rounded-full border border-rose-300 bg-rose-50 hover:bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 cursor-pointer"
                      >
                        Dừng bóc
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#ffeff1] dark:bg-[#241219] overflow-hidden">
                    <div className="h-full w-2/3 rounded-full bg-crimson animate-pulse" />
                  </div>
                </div>
              )}
            </section>

            {/* General Info Card */}
            <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                1. Thông tin chung
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Tên đề thi *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Đề thi thử TSA HUST #02 — Tư duy Toán học & Khoa học"
                    className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:ring-2 focus:ring-crimson/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Kỳ thi (exam_type)
                  </label>
                  <select
                    value={examType}
                    onChange={(e) => {
                      const nextType = normalizeExamType(e.target.value);
                      setExamType(nextType);
                      const validSections = getAdminSectionsForType(nextType);
                      if (!validSections.includes(section)) {
                        setSection(validSections[0] ?? 'Tổng hợp');
                      }
                      if (nextType === 'VACT' && !editingId && sections.length === 0) {
                        setDurationMinutes(EXAM_FORMATS.VACT.totalDurationMinutes);
                      }
                    }}
                    className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-sm font-semibold text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                  >
                    {EXAM_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Phần thi / Môn thi
                  </label>
                  <select
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                  >
                    {getAdminSectionsForType(examType).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Thời gian làm bài (phút)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-sm font-mono text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                    Mô tả ngắn
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Mô tả nội dung hoặc đối tượng đề thi..."
                    className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3 pt-1">
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 px-4 py-3 cursor-pointer">
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                        Chế độ thi nghiêm túc (Chống chuyển tab, khóa copy &amp; bắt buộc toàn màn hình)
                      </div>
                      <div className="text-[11px] text-[#876870] dark:text-[#c49ba3] mt-0.5">
                        Kích hoạt giám sát 5 lớp và tự động nộp bài nếu vi phạm quá 3 lần.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={antiCheat}
                      onChange={(e) => setAntiCheat(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 rounded-full bg-[#ebc2c8] dark:bg-[#381823] peer-checked:bg-crimson relative transition-colors shrink-0 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
                  </label>
                </div>

                {/* Access Code Configuration */}
                <div className="md:col-span-3 rounded-2xl border border-[var(--line)] bg-[#fff9fa] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-crimson">
                        🔑 Cấu hình Mã dự thi (Ca thi kín / Thi thử chuẩn TSA)
                      </h4>
                      <p className="text-[11px] text-[#876870] mt-0.5">
                        Để trống nếu muốn đề thi mở công khai cho mọi thí sinh.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5e4249] mb-1">
                        Mã ca thi chung
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={accessCode}
                          onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                          placeholder="VD: TSA2026-CA1"
                          className="w-full rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-mono font-bold uppercase text-[#2a161b] focus:border-crimson focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAccessCode(generateRandomAccessCode(examType || 'TSA'))
                          }
                          className="btn btn-pill btn-sm shrink-0"
                          title="Tạo mã ngẫu nhiên"
                        >
                          🎲 Tạo mã
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#5e4249] mb-1">
                        Hạn sử dụng mã (tùy chọn)
                      </label>
                      <input
                        type="datetime-local"
                        value={accessExpiresAt}
                        onChange={(e) => setAccessExpiresAt(e.target.value)}
                        className="w-full rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-mono text-[#2a161b] focus:border-crimson focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#5e4249] mb-1">
                        Giới hạn lượt thi / thí sinh
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={maxAttemptsPerUser}
                        onChange={(e) => setMaxAttemptsPerUser(e.target.value)}
                        placeholder="VD: 1 (0 = không giới hạn)"
                        className="w-full rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-mono text-[#2a161b] focus:border-crimson focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Bulk Personal Access Codes */}
                  <div className="pt-2 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[#5e4249]">
                        Sinh mã cá nhân dùng 1 lần:
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={bulkCodeCount}
                        onChange={(e) => setBulkCodeCount(e.target.value)}
                        className="w-20 rounded-full border border-[var(--line)] bg-white px-3 py-1 text-xs font-mono text-[#2a161b]"
                      />
                      <button
                        type="button"
                        disabled={generatingCodes || !editingId}
                        onClick={async () => {
                          if (!editingId) return;
                          setGeneratingCodes(true);
                          setCopiedBulkCodes(false);
                          try {
                            const res = await generateBulkPersonalAccessCodes({
                              examId: editingId,
                              count: Number(bulkCodeCount) || 50,
                              prefix: examType || 'TSA',
                              expiresAt: accessExpiresAt
                                ? new Date(accessExpiresAt).toISOString()
                                : null,
                              maxAttemptsPerUser:
                                Number(maxAttemptsPerUser) > 0
                                  ? Number(maxAttemptsPerUser)
                                  : 1,
                            });
                            setGeneratedBulkCodes(res.codes);
                          } finally {
                            setGeneratingCodes(false);
                          }
                        }}
                        title={
                          editingId
                            ? 'Sinh hàng loạt mã cá nhân cho đề này'
                            : 'Hãy lưu đề lên hệ thống trước khi sinh mã cá nhân'
                        }
                        className="btn btn-pill btn-sm border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        ⚡ Sinh hàng loạt mã cá nhân
                      </button>
                      {!editingId && (
                        <span className="text-[11px] text-[#876870]">
                          (Lưu đề trước khi sinh mã cá nhân)
                        </span>
                      )}
                    </div>

                    {generatedBulkCodes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            generatedBulkCodes.join('\n')
                          );
                          setCopiedBulkCodes(true);
                        }}
                        className="btn btn-crimson btn-sm"
                      >
                        {copiedBulkCodes
                          ? `✓ Đã copy ${generatedBulkCodes.length} mã`
                          : `📋 Copy danh sách mã (${generatedBulkCodes.length})`}
                      </button>
                    )}
                  </div>

                  {generatedBulkCodes.length > 0 && (
                    <textarea
                      readOnly
                      rows={3}
                      value={generatedBulkCodes.join(', ')}
                      className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-[11px] font-mono text-[#2a161b]"
                    />
                  )}
                </div>
              </div>
            </section>

            {/* Sections Manager */}
            <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                    2. Cấu trúc Phần thi &amp; Chế độ làm bài
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      const totalDur =
                        sections.reduce((sum, s) => sum + (Number(s.duration_minutes) || 0), 0) ||
                        Math.max(5, Number(durationMinutes) || 60);
                      const nextSections: ExamSection[] = [
                        {
                          id: 'sec-1',
                          title: 'Toàn bộ đề thi',
                          duration_minutes: totalDur,
                        },
                      ];
                      const nextQuestions = questions.map((q) => ({
                        ...q,
                        sectionId: 'sec-1',
                      }));
                      setContinuousMode(true);
                      setSections(nextSections);
                      setQuestions(nextQuestions);
                      setDurationMinutes(totalDur);

                      if (editingId && title.trim()) {
                        setSaving(true);
                        const res = await upsertExam({
                          id: editingId,
                          title: title.trim(),
                          description: description.trim() || 'Đề luyện thi trực tuyến Parabol',
                          exam_type: examType,
                          section,
                          duration_minutes: totalDur,
                          anti_cheat: antiCheat,
                          continuous_mode: true,
                          sections: nextSections,
                          passages,
                          questions: nextQuestions,
                        });
                        setSaving(false);
                        if (res.ok) {
                          setStatusBanner({
                            type: 'success',
                            text: `Đã gộp đề "${title.trim()}" thành 1 phần liền mạch (${nextQuestions.length} câu · ${totalDur} phút) và lưu lên Supabase!`,
                          });
                          await loadRepo();
                          onExamCreated();
                        } else {
                          setStatusBanner({
                            type: 'error',
                            text: `Đã gộp trong trình soạn thảo nhưng chưa lưu được lên Supabase: ${res.errorMessage}`,
                          });
                        }
                      } else {
                        setStatusBanner({
                          type: 'success',
                          text: `Đã gộp thành 1 phần liền mạch (${nextQuestions.length} câu · ${totalDur} phút). Bấm "Lưu đề lên hệ thống" để hoàn tất.`,
                        });
                      }
                    }}
                    className="btn btn-pill btn-sm border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-700/50 dark:bg-teal-950/40 dark:text-teal-200"
                  >
                    Gộp thành 1 phần liền mạch
                  </button>
                  {examType === 'VACT' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        const canonicalSpecs = EXAM_FORMATS.VACT.sections;
                        const nextSections: ExamSection[] = canonicalSpecs.map((s) => ({
                          id: s.id,
                          title: s.title,
                          duration_minutes: s.duration_minutes,
                          max_score: s.max_score,
                        }));
                        const orderMap: Record<string, number> = {
                          'sec-vact-lang': 0,
                          'sec-vact-math': 1,
                          'sec-vact-science': 2,
                        };
                        const nextPassages = passages.map((p) => ({
                          ...p,
                          section: mapVactSectionLabel(p.section ?? ''),
                        }));
                        const mappedQuestions = questions.map((q) => {
                          const canonicalLabel = mapVactSectionLabel(q.section);
                          const matchedSpec = canonicalSpecs.find((spec) =>
                            spec.title.toLowerCase().includes(canonicalLabel.toLowerCase())
                          );
                          return {
                            ...q,
                            section: canonicalLabel,
                            sectionId: matchedSpec?.id ?? canonicalSpecs[0].id,
                          };
                        });
                        const nextQuestions = [...mappedQuestions].sort(
                          (a, b) =>
                            (orderMap[a.sectionId ?? ''] ?? 99) -
                            (orderMap[b.sectionId ?? ''] ?? 99)
                        );
                        const nextDuration = EXAM_FORMATS.VACT.totalDurationMinutes;

                        setContinuousMode(false);
                        setSections(nextSections);
                        setPassages(nextPassages);
                        setQuestions(nextQuestions);
                        setDurationMinutes(nextDuration);
                        setSection('Tổng hợp');

                        if (editingId && title.trim()) {
                          setSaving(true);
                          const res = await upsertExam({
                            id: editingId,
                            title: title.trim(),
                            description: description.trim() || 'Đề luyện thi trực tuyến Parabol',
                            exam_type: examType,
                            section: 'Tổng hợp',
                            duration_minutes: nextDuration,
                            anti_cheat: antiCheat,
                            continuous_mode: false,
                            sections: nextSections,
                            passages: nextPassages,
                            questions: nextQuestions,
                          });
                          setSaving(false);
                          if (res.ok) {
                            setStatusBanner({
                              type: 'success',
                              text: `Đã chuẩn hóa 3 phần V-ACT (Sử dụng ngôn ngữ, Toán học, Tư duy khoa học) và lưu cập nhật lên Supabase!`,
                            });
                            await loadRepo();
                            onExamCreated();
                          } else {
                            setStatusBanner({
                              type: 'error',
                              text: `Đã chuẩn hóa trong trình soạn thảo nhưng chưa lưu được lên Supabase: ${res.errorMessage}`,
                            });
                          }
                        } else {
                          setStatusBanner({
                            type: 'success',
                            text: 'Đã chuẩn hóa khung 3 phần V-ACT (70p / 40p / 40p). Bấm "Lưu đề lên hệ thống" để lưu.',
                          });
                        }
                      }}
                      className="btn btn-pill btn-sm border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      ⚡ Chuẩn hóa 3 phần V-ACT
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      let idx = sections.length + 1;
                      while (sections.some((s) => s.id === `sec-${idx}`)) {
                        idx += 1;
                      }
                      setContinuousMode(false);
                      setSections((prev) => [
                        ...prev,
                        {
                          id: `sec-${idx}`,
                          title: `Phần ${idx}`,
                          duration_minutes: 30,
                        },
                      ]);
                    }}
                    className="btn btn-pill btn-sm"
                  >
                    <Plus className="w-3.5 h-3.5 text-crimson" />
                    Thêm phần thi
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/75 dark:bg-[#241219]/60 px-4 py-2.5 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                    Chế độ làm bài liền mạch (không ngắt chuyển phần)
                  </div>
                  <div className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                    {continuousMode || sections.length <= 1
                      ? `Thí sinh làm liên tục ${questions.length} câu trong ${durationMinutes} phút với 1 đồng hồ duy nhất.`
                      : `Thí sinh làm nối tiếp ${sections.length} phần với đồng hồ riêng từng phần.`}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={continuousMode}
                  onChange={(e) => setContinuousMode(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 rounded-full bg-[#ebc2c8] dark:bg-[#381823] peer-checked:bg-crimson relative transition-colors shrink-0 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
              </label>

              {sections.length === 0 ? (
                <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                  Chưa chia phần riêng. Nếu đề có nhiều phần với đồng hồ đếm ngược riêng (VD: Tư duy Toán học 60p, Đọc hiểu 30p, Khoa học 60p), hãy bấm &quot;+ Thêm phần thi&quot;.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 p-3"
                    >
                      <span className="rounded-full bg-[#ffeff1] dark:bg-[#dc263e]/25 px-2.5 py-1 text-[11px] font-mono font-semibold text-crimson dark:text-[#fbbac3]">
                        {sec.id}
                      </span>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => {
                          const next = [...sections];
                          next[idx] = { ...sec, title: e.target.value };
                          setSections(next);
                        }}
                        placeholder="Tên phần thi (VD: Phần 1: Tư duy Toán học)"
                        className="flex-1 min-w-[200px] rounded-xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3 py-1.5 text-xs sm:text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={sec.duration_minutes}
                          onChange={(e) => {
                            const next = [...sections];
                            next[idx] = {
                              ...sec,
                              duration_minutes: Math.max(1, Number(e.target.value)),
                            };
                            setSections(next);
                          }}
                          className="w-20 rounded-xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-2.5 py-1.5 text-xs sm:text-sm font-mono text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                        />
                        <span className="text-xs text-[#876870]">phút</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSections((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 text-[#876870] hover:text-rose-600 cursor-pointer"
                        title="Xóa phần thi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Passages Manager */}
            <section className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                    3. Ngữ liệu / Đoạn văn (tùy chọn cho Đọc hiểu &amp; Khoa học)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleAddPassage}
                  className="btn btn-pill btn-sm"
                >
                  <Plus className="w-3.5 h-3.5 text-crimson" />
                  Thêm đoạn văn / ngữ liệu
                </button>
              </div>

              {passages.length === 0 ? (
                <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                  Chưa có ngữ liệu nào. Bấm &quot;+ Thêm đoạn văn / ngữ liệu&quot; nếu đề có bài Đọc hiểu hoặc Tư duy Khoa học.
                </p>
              ) : (
                <div className="space-y-4">
                  {passages.map((p, idx) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                          <span className="rounded-full bg-[#ffeff1] dark:bg-[#dc263e]/25 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-crimson dark:text-[#fbbac3]">
                            {p.id} · {questions.filter((q) => q.passageId === p.id).length} câu
                          </span>
                          <input
                            type="text"
                            value={p.title}
                            onChange={(e) => {
                              const next = [...passages];
                              next[idx] = { ...p, title: e.target.value };
                              setPassages(next);
                            }}
                            placeholder="Tiêu đề ngữ liệu..."
                            className="flex-1 rounded-xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3 py-1.5 text-xs sm:text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={p.section ?? 'Tư duy Đọc hiểu'}
                            onChange={(e) => {
                              const next = [...passages];
                              next[idx] = { ...p, section: e.target.value };
                              setPassages(next);
                            }}
                            className="rounded-xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-2.5 py-1.5 text-xs text-[#2a161b] dark:text-[#fff2f4]"
                          >
                            <option value="Tư duy Đọc hiểu">Tư duy Đọc hiểu</option>
                            <option value="Tư duy Khoa học">Tư duy Khoa học</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setPassages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-[#876870] hover:text-rose-600 cursor-pointer"
                            title="Xóa ngữ liệu"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={4}
                        value={p.content}
                        onChange={(e) => {
                          const next = [...passages];
                          next[idx] = { ...p, content: e.target.value };
                          setPassages(next);
                        }}
                        placeholder="Nội dung đoạn văn / ngữ liệu (hỗ trợ LaTeX $...$ và $$...$$)..."
                        className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] p-3 text-xs sm:text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                      />

                      {p.content.trim() && (
                        <div className="rounded-2xl border border-[var(--line)] bg-white/90 dark:bg-[#190c11]/80 p-3.5 text-xs sm:text-sm text-[#5e4249] dark:text-[#ebc9cf] leading-relaxed">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-crimson mb-1 flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            Xem trước LaTeX
                          </div>
                          <MathText text={p.content} />
                        </div>
                      )}

                      {p.images && p.images.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-semibold text-[#5e4249] dark:text-[#ebc9cf]">
                            Hình ảnh ngữ liệu ({p.images.length})
                          </div>
                          <div className="flex flex-wrap gap-3">
                            {p.images.map((imgUrl, imgIdx) => (
                              <div
                                key={`${imgUrl}-${imgIdx}`}
                                className="group relative rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-xs"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Ngữ liệu ${p.id} - hình ${imgIdx + 1}`}
                                  className="h-28 w-auto max-w-[220px] rounded-lg object-contain"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...passages];
                                    const filtered = (p.images ?? []).filter(
                                      (_, i) => i !== imgIdx
                                    );
                                    next[idx] = {
                                      ...p,
                                      images: filtered.length > 0 ? filtered : undefined,
                                    };
                                    setPassages(next);
                                  }}
                                  className="absolute -top-2 -right-2 rounded-full bg-rose-600 p-1 text-white shadow-sm opacity-90 hover:opacity-100 cursor-pointer"
                                  title="Xóa ảnh này"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Questions Builder */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-crimson">
                  4. Danh sách câu hỏi ({questions.length} câu)
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedQuestionIds.length === questions.length) {
                        setSelectedQuestionIds([]);
                      } else {
                        setSelectedQuestionIds(questions.map((q) => q.id));
                      }
                    }}
                    className="btn btn-pill btn-sm"
                  >
                    {selectedQuestionIds.length === questions.length && questions.length > 0
                      ? 'Bỏ chọn tất cả'
                      : 'Chọn tất cả'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const parsedExp = Number(expectedQuestionCount);
                      setAuditReport(
                        auditExamQuestions({
                          questions,
                          passages,
                          expectedQuestionCount:
                            Number.isFinite(parsedExp) && parsedExp > 0
                              ? Math.floor(parsedExp)
                              : undefined,
                        })
                      );
                    }}
                    className="btn btn-pill btn-sm"
                  >
                    🔍 Rà soát đề
                  </button>
                </div>
              </div>

              {selectedQuestionIds.length > 0 && (
                <div className="sticky top-16 z-20 rounded-2xl border border-crimson/35 bg-[#fff5f6]/95 backdrop-blur-md p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <span className="font-bold text-crimson">
                    Đã chọn {selectedQuestionIds.length} câu hỏi
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <select
                        value={bulkSectionChoice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBulkSectionChoice(val);
                          if (!val) return;
                          const matchedSec = sections.find(
                            (s) => s.id === val || s.title === val
                          );
                          const idSet = new Set(selectedQuestionIds);
                          setQuestions((prev) =>
                            prev.map((q) =>
                              idSet.has(q.id)
                                ? {
                                    ...q,
                                    section: matchedSec ? matchedSec.title : val,
                                    sectionId: matchedSec ? matchedSec.id : q.sectionId,
                                  }
                                : q
                            )
                          );
                          setBulkSectionChoice('');
                        }}
                        className="rounded-full border border-[var(--line)] bg-white px-3 py-1 text-[11px] font-semibold text-[#2a161b] focus:border-crimson focus:outline-none"
                      >
                        <option value="">Gán phần thi (Section)...</option>
                        {sections.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                        {getAdminSectionsForType(examType)
                          .filter((lbl) => lbl !== 'Tổng hợp')
                          .map((lbl) => (
                            <option key={lbl} value={lbl}>
                              {lbl}
                            </option>
                          ))}
                      </select>
                    </div>

                    {passages.length > 0 && (
                      <select
                        value={bulkPassageChoice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBulkPassageChoice(val);
                          if (!val) return;
                          const nextPassageId = val === '__CLEAR__' ? undefined : val;
                          const idSet = new Set(selectedQuestionIds);
                          setQuestions((prev) =>
                            prev.map((q) =>
                              idSet.has(q.id) ? { ...q, passageId: nextPassageId } : q
                            )
                          );
                          setBulkPassageChoice('');
                        }}
                        className="rounded-full border border-[var(--line)] bg-white px-3 py-1 text-[11px] font-semibold text-[#2a161b] focus:border-crimson focus:outline-none"
                      >
                        <option value="">Gán ngữ liệu (Passage)...</option>
                        <option value="__CLEAR__">(Bỏ gắn ngữ liệu)</option>
                        {passages.map((p, pIdx) => (
                          <option key={p.id} value={p.id}>
                            Ngữ liệu #{pIdx + 1}: {p.title}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Xóa ${selectedQuestionIds.length} câu hỏi đã chọn?`
                          )
                        ) {
                          return;
                        }
                        const idSet = new Set(selectedQuestionIds);
                        const remaining = questions.filter((q) => !idSet.has(q.id));
                        setQuestions(
                          remaining.length > 0 ? remaining : [createEmptyQuestion(1)]
                        );
                        setSelectedQuestionIds([]);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white px-3 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Xóa câu đã chọn
                    </button>
                  </div>
                </div>
              )}

              {auditReport && (
                <div
                  className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                    auditReport.countMismatchMessage ||
                    auditReport.flaggedQuestions.length > 0
                      ? 'border-amber-300 bg-amber-50/85 text-amber-900'
                      : 'border-teal-300 bg-teal-50/85 text-teal-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {auditReport.countMismatchMessage ||
                      auditReport.flaggedQuestions.length > 0
                        ? `⚠️ Kết quả rà soát đề: phát hiện ${auditReport.flaggedQuestions.length} câu nghi vấn`
                        : `✅ Rà soát đề đạt chuẩn (${auditReport.totalQuestions} câu hợp lệ)`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAuditReport(null)}
                      className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      Ẩn
                    </button>
                  </div>

                  {auditReport.countMismatchMessage && (
                    <p className="font-medium text-amber-800">
                      • {auditReport.countMismatchMessage}
                    </p>
                  )}

                  {auditReport.flaggedQuestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {auditReport.flaggedQuestions.map((issue) => (
                        <button
                          key={`${issue.questionId}-${issue.index}`}
                          type="button"
                          onClick={() => {
                            document
                              .getElementById(`question-card-${issue.questionId}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          title={issue.reasons.join(' • ')}
                          className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white hover:bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors cursor-pointer"
                        >
                          Câu #{issue.index + 1}
                          <span className="font-normal text-amber-700">
                            ({issue.reasons[0]})
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div key={q.id} id={`question-card-${q.id}`}>
                  <QuestionEditorCard
                    key={q.id}
                    question={q}
                    index={idx}
                    total={questions.length}
                    sections={sections}
                    passages={passages}
                    selected={selectedQuestionIds.includes(q.id)}
                    onToggleSelect={() => {
                      setSelectedQuestionIds((prev) =>
                        prev.includes(q.id)
                          ? prev.filter((id) => id !== q.id)
                          : [...prev, q.id]
                      );
                    }}
                    onChange={(updated) => {
                      const next = [...questions];
                      next[idx] = updated;
                      setQuestions(next);
                    }}
                    onMoveUp={() => {
                      if (idx === 0) return;
                      const next = [...questions];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setQuestions(next);
                    }}
                    onMoveDown={() => {
                      if (idx === questions.length - 1) return;
                      const next = [...questions];
                      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                      setQuestions(next);
                    }}
                    onDuplicate={() => {
                      const copy: Question = {
                        ...JSON.parse(JSON.stringify(q)),
                        id: `q_${Date.now().toString(36)}_${questions.length + 1}`,
                      };
                      const next = [...questions];
                      next.splice(idx + 1, 0, copy);
                      setQuestions(next);
                    }}
                    onDelete={() => {
                      if (questions.length <= 1) return;
                      setQuestions((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setQuestions((prev) => [...prev, createEmptyQuestion(prev.length + 1)])
                  }
                  className="btn btn-pill"
                >
                  <Plus className="w-4 h-4 text-crimson" />
                  Thêm câu hỏi
                </button>

                {(isAdmin || isSuperAdmin) && onTestExam && (
                  <button
                    type="button"
                    onClick={() =>
                      onTestExam({
                        id: editingId || `draft-${Date.now()}`,
                        title: title.trim() || 'Đề test nháp',
                        description: description.trim() || 'Đề kiểm thử QTV',
                        exam_type: examType,
                        section,
                        duration_minutes: Math.max(5, Number(durationMinutes) || 60),
                        anti_cheat: antiCheat,
                        continuous_mode: continuousMode,
                        sections: sections.length > 0 ? sections : undefined,
                        passages,
                        questions,
                      })
                    }
                    className="btn btn-pill btn-sm border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                  >
                    🧪 Test đề này
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveExam}
                  disabled={saving}
                  className="btn btn-crimson"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Đang lưu...' : 'Lưu đề lên hệ thống'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SUPER ADMIN MANAGEMENT */}
        {activeTab === 'admins' && isSuperAdmin && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg sm:text-xl font-medium text-[#2a161b] dark:text-white">
                Quản lý Quản trị viên (Super Admin)
              </h2>
              <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                Cấp hoặc gỡ quyền soạn/sửa đề thi cho Gmail cộng tác viên trên bảng{' '}
                <code>app_admins</code>.
              </p>
            </div>

            {/* Add Admin Form */}
            <form
              onSubmit={handleAddAdmin}
              className="glass-card rounded-[24px] p-5 space-y-3"
            >
              <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf]">
                Thêm Quản trị viên mới bằng Gmail
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="nhapemail@gmail.com"
                  className="flex-1 rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
                />
                <button
                  type="submit"
                  className="btn btn-crimson btn-sm shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  + Thêm QTV
                </button>
              </div>
              {adminMsg && (
                <div
                  className={`rounded-2xl border px-3.5 py-2 text-xs font-medium ${
                    adminMsg.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {adminMsg.text}
                </div>
              )}
            </form>

            {/* Current Admins Table */}
            <div className="glass-card rounded-[24px] overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--line)] bg-[#fff6f7]/70 dark:bg-[#241219]/60">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3]">
                  Danh sách QTV hiện tại
                </span>
                <button
                  type="button"
                  onClick={loadAdmins}
                  disabled={loadingAdmins}
                  className="inline-flex items-center gap-1 text-xs font-medium text-crimson hover:underline cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} />
                  Làm mới
                </button>
              </div>

              <div className="divide-y divide-[var(--line)]">
                {/* Root Super Admin Row */}
                <div className="px-5 py-3.5 flex items-center justify-between gap-3 bg-[#ffeff1]/55 dark:bg-[#dc263e]/15">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#2a161b] dark:text-white truncate">
                        {SUPER_ADMIN_EMAIL}
                      </span>
                      <span className="rounded-full bg-crimson px-2.5 py-0.5 text-[10px] font-bold text-white">
                        Super Admin gốc
                      </span>
                    </div>
                    <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                      Toàn quyền hệ thống (không thể gỡ)
                    </p>
                  </div>
                </div>

                {adminList
                  .filter((a) => a.email.toLowerCase() !== SUPER_ADMIN_EMAIL)
                  .map((admin) => (
                    <div
                      key={admin.email}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] truncate">
                          {admin.email}
                        </div>
                        <div className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
                          Cấp quyền:{' '}
                          {admin.created_at
                            ? new Date(admin.created_at).toLocaleDateString('vi-VN')
                            : 'Vừa thêm'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveAdmin(admin.email)}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Gỡ quyền
                      </button>
                    </div>
                  ))}

                {adminList.filter((a) => a.email.toLowerCase() !== SUPER_ADMIN_EMAIL)
                  .length === 0 && (
                  <div className="px-5 py-6 text-center text-xs text-[#876870] dark:text-[#b88c95]">
                    Chưa có cộng tác viên nào được cấp quyền QTV.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl p-6 shadow-2xl border border-[var(--line)]">
            <div className="flex items-center gap-2.5 mb-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <h3 className="text-base font-semibold text-[#2a161b] dark:text-white">
                Xác nhận xóa đề thi?
              </h3>
            </div>
            <p className="text-sm text-[#5e4249] dark:text-[#ebc9cf] leading-relaxed">
              Bạn có chắc chắn muốn xóa đề{' '}
              <span className="font-semibold text-[#2a161b] dark:text-white">
                &quot;{deleteTarget.title}&quot;
              </span>{' '}
              khỏi Supabase? Hành động này không thể hoàn tác.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn btn-pill btn-sm"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Exam Access Code Modal */}
      {quickCodeExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl shadow-2xl border border-[var(--line)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--line)] bg-[#fff6f7]/75">
              <h3 className="text-sm font-semibold text-[#2a161b]">
                🔑 Đặt mã dự thi nhanh
              </h3>
              <button
                type="button"
                onClick={() => setQuickCodeExam(null)}
                className="grid h-7 w-7 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs font-medium text-[#5e4249] truncate">
                Đề thi: <strong className="text-[#2a161b]">{quickCodeExam.title}</strong>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickCodeInput}
                  onChange={(e) => setQuickCodeInput(e.target.value.toUpperCase())}
                  placeholder="VD: TSA2026-CA1 (để trống = mở công khai)"
                  autoFocus
                  className="w-full rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs font-mono font-bold uppercase text-[#2a161b] focus:border-crimson focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQuickCodeInput(
                      generateRandomAccessCode(quickCodeExam.exam_type || 'TSA')
                    )
                  }
                  className="btn btn-pill btn-sm shrink-0"
                >
                  🎲 Tạo mã
                </button>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-[#fff9fa] dark:bg-white/[0.03] p-3 space-y-2"><label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" checked={quickCodeHideScore} onChange={(e) => setQuickCodeHideScore(e.target.checked)} className="mt-0.5 h-4 w-4 rounded text-crimson" /><span className="text-xs text-[#2a161b] dark:text-white"><strong>Ẩn điểm tổng &amp; đáp án (chờ công bố)</strong><span className="block text-[11px] text-[#876870]">Chỉ hiện số câu đúng từng phần; tổng điểm hiện ?? và TOP ?%.</span></span></label>{quickCodeHideScore && (<div className="flex items-center justify-between gap-2 pt-1"><span className="text-xs text-[#5e4249]">Ngày công bố:</span><input type="date" value={quickCodeReleaseDate} onChange={(e) => setQuickCodeReleaseDate(e.target.value)} className="rounded-lg border border-[var(--line)] px-2 py-1 text-xs" /></div>)}</div>
<div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {quickCodeExam.access_code && (
                  <button
                    type="button"
                    disabled={savingQuickCode}
                    onClick={async () => {
                      setSavingQuickCode(true);
                      try {
                        const res = await updateExamAccessCode({
                          examId: quickCodeExam.id,
                          accessCode: null, codeExpiresAt: null });
                        if (!res.ok) {
                          setStatusBanner({
                            type: 'error',
                            text: `Không thể xóa mã thi: ${res.errorMessage}`,
                          });
                          return;
                        }
                        setQuickCodeExam(null);
                        await loadRepo();
                        onExamCreated();
                      } finally {
                        setSavingQuickCode(false);
                      }
                    }}
                    className="btn btn-pill btn-sm border-rose-200 text-rose-700 hover:bg-rose-50 mr-auto"
                  >
                    Xóa mã (Mở công khai)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuickCodeExam(null)}
                  className="btn btn-pill btn-sm"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingQuickCode}
                  onClick={async () => {
                    setSavingQuickCode(true);
                    try {
                      const clean = quickCodeInput.trim().toUpperCase();
                      const codeExpiresAt = !clean ? null : quickCodeHideScore ? (quickCodeReleaseDate ? `${quickCodeReleaseDate}T23:59:59+07:00` : null) : '2000-01-01T00:00:00.000Z';
const res = await updateExamAccessCode({ examId: quickCodeExam.id, accessCode: clean || null, codeExpiresAt });
                      if (!res.ok) {
                        setStatusBanner({
                          type: 'error',
                          text: `Không thể lưu mã thi: ${res.errorMessage}`,
                        });
                        return;
                      }
                      setQuickCodeExam(null);
                      await loadRepo();
                      onExamCreated();
                    } finally {
                      setSavingQuickCode(false);
                    }
                  }}
                  className="btn btn-crimson btn-sm disabled:opacity-60"
                >
                  {savingQuickCode ? 'Đang lưu...' : 'Lưu mã thi'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secondary JSON Import Modal */}
      {jsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl shadow-2xl border border-[var(--line)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--line)] bg-[#fff6f7]/70 dark:bg-[#241219]/60">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-crimson" />
                <h3 className="text-sm font-semibold text-[#2a161b] dark:text-white">
                  Import nhanh từ mã JSON
                </h3>
              </div>
              <button
                onClick={() => setJsonModalOpen(false)}
                className="grid h-7 w-7 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                Dán mã JSON đề thi vào đây để nạp tự động vào trình soạn thảo trực quan.
              </p>
              <textarea
                rows={12}
                value={jsonInput}
                onChange={(e) => {
                  setJsonInput(e.target.value);
                  if (jsonError) setJsonError(null);
                }}
                placeholder='{"title": "...", "duration_minutes": 60, "questions": [...]}'
                className="w-full rounded-2xl border border-[var(--line)] bg-[#fff8f9] dark:bg-[#190c11] p-3.5 font-mono text-xs text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
              />
              {jsonError && (
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {jsonError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setJsonModalOpen(false)}
                  className="btn btn-pill btn-sm"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleImportJsonToEditor}
                  className="btn btn-crimson btn-sm"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Nạp vào trình soạn thảo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <MergeExamsModal
        isOpen={mergeModalOpen}
        initialExams={selectedExamIds
          .map((id) => repoExams.find((e) => e.id === id))
          .filter((e): e is Exam => Boolean(e))}
        onClose={() => setMergeModalOpen(false)}
        onMerged={(createdExam) => {
          setMergeModalOpen(false);
          setSelectedExamIds([]);
          setRepoBanner({
            text: `Đã gộp thành công đề "${createdExam.title}" (${createdExam.questions.length} câu, ${createdExam.duration_minutes} phút)!`,
            mergedExam: createdExam,
          });
          void loadRepo();
          onExamCreated();
        }}
      />
    </div>
  );
};
