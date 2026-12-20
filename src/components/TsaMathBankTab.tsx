import React, { useEffect, useMemo, useState } from 'react';
import {
  Database,
  PlusCircle,
  Shuffle,
  Search,
  Download,
  UploadCloud,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileText,
  Layers,
} from 'lucide-react';
import { MathText } from './MathText';
import { TSA_SAMPLE_EXAM_2026 } from '../data/tsaSampleExam2026';
import { upsertExam } from '../lib/examService';
import type { Exam } from '../types/exam';
import { loadBundledBankQuestions } from '../lib/bankJsonLoader';
import { supabase } from '../lib/supabase';
import { openTsaPdfExport } from '../lib/tsaPdfExport';
import {
  type MatrixExamResult,
  type TsaBankQuestion,
  type TsaDifficulty,
  type TsaSection,
  TSA_DIFFICULTY_LABELS,
  TSA_QTYPE_LABELS,
  TSA_SECTION_LABELS,
  TSA_TOPIC_LABELS,
  convertMatrixResultToExam,
  formatBankAnswer,
  formatBankAnswerForLatex,
  formatBankAsStandardExport,
  formatTopicLabel,
  generateMatrixExam,
  importQuestionsToBank,
  lookupQuestionsByIds,
  stripQuestionDisplayTags,
} from '../lib/tsaMathBank';

const BANK_STORAGE_KEY = 'parabol_tsa_math_bank_v1';

async function clearAllBankCaches(): Promise<void> {
  try {
    localStorage.removeItem(BANK_STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && /tsa_math_bank|parabol_tsa_bank/i.test(k)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      await Promise.all(
        dbs
          .map((d) => d.name)
          .filter((name): name is string => Boolean(name && /tsa|bank/i.test(name)))
          .map(
            (name) =>
              new Promise<void>((resolve) => {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              })
          )
      );
    }
  } catch {
    // ignore IndexedDB errors
  }
}

interface TsaMathBankTabProps {
  repoExams: Exam[];
  onExamPublished: () => Promise<void> | void;
  onTestExam?: (exam: Exam) => void;
}

export const TsaMathBankTab: React.FC<TsaMathBankTabProps> = ({
  repoExams,
  onExamPublished,
  onTestExam,
}) => {
  const [subTab, setSubTab] = useState<'import' | 'mix' | 'lookup'>('import');
  const [mixSubMode, setMixSubMode] = useState<'matrix' | 'custom'>('matrix');
  const [bank, setBank] = useState<TsaBankQuestion[]>(() => {
    try {
      const raw = localStorage.getItem(BANK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return importQuestionsToBank(parsed, [], 'Ngân hàng đã lưu').bank;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [rawImportText, setRawImportText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('Đề nhập mới');
  const [lastImported, setLastImported] = useState<TsaBankQuestion[]>([]);
  const [mixMode, setMixMode] = useState<MatrixExamResult['mode']>('FULL_100');
  const [mixResult, setMixResult] = useState<MatrixExamResult | null>(null);
  const [customSections, setCustomSections] = useState<TsaSection[]>(['TOAN']);
  const [customDifficulties, setCustomDifficulties] = useState<TsaDifficulty[]>(['M1', 'M2', 'M3']);
  const [customTopics, setCustomTopics] = useState<string[]>([]);
  const [customCount, setCustomCount] = useState(40);
  const [customResult, setCustomResult] = useState<MatrixExamResult | null>(null);
  const [customSelectedIds, setCustomSelectedIds] = useState<number[]>([]);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<ReturnType<typeof lookupQuestionsByIds> | null>(
    null
  );
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Persist bank to localStorage only when within browser ~3.5MB quota
  useEffect(() => {
    try {
      const serialized = JSON.stringify(bank);
      if (serialized.length < 3_500_000) {
        localStorage.setItem(BANK_STORAGE_KEY, serialized);
      } else {
        localStorage.removeItem(BANK_STORAGE_KEY);
      }
    } catch {
      // ignore QuotaExceededError
    }
  }, [bank]);

  // Auto-seed from bank/*.json (import.meta.glob) + /tsa-math-bank.json + sample/SHIBA
  useEffect(() => {
    let cancelled = false;
    const mergeIntoBank = (incoming: TsaBankQuestion[]) => {
      if (incoming.length === 0) return;
      setBank((prev) => {
        if (prev.length === 0) return incoming;
        const existingIds = new Set(prev.map((q) => q.id));
        const existingKeys = new Set(
          prev.map((q) => `${q.prompt}\u0000${q.group_id || ''}\u0000${JSON.stringify(q.correctAnswer)}`)
        );
        const additions: TsaBankQuestion[] = [];
        for (const q of incoming) {
          const key = `${q.prompt}\u0000${q.group_id || ''}\u0000${JSON.stringify(q.correctAnswer)}`;
          if (!existingIds.has(q.id) && !existingKeys.has(key)) {
            existingIds.add(q.id);
            existingKeys.add(key);
            additions.push(q);
          }
        }
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    };

    const syncInitial = async () => {
      const bundled = loadBundledBankQuestions();
      if (!cancelled && bundled.length > 0) mergeIntoBank(bundled);

      let prebuilt: TsaBankQuestion[] = [];
      try {
        const res = await fetch('/tsa-math-bank.json?t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) prebuilt = importQuestionsToBank(data, [], 'Ngân hàng dựng sẵn', { trustedPrebuilt: true }).bank;
        }
      } catch {
        // ignore
      }
      if (!cancelled && prebuilt.length > 0) {
        setBank((prev) => {
          const onlyAutoSeeded =
            prev.length === 0 ||
            prev.every(
              (q) =>
                q.sourceExam === 'Ngân hàng dựng sẵn' ||
                q.sourceExam === 'Ngân hàng đã lưu'
            );
          return onlyAutoSeeded ? prebuilt : prev;
        });
        if (bundled.length > 0) mergeIntoBank(prebuilt);
      }

      if (bundled.length > 0 || prebuilt.length > 0) return;

      let current: TsaBankQuestion[] = [];
      current = importQuestionsToBank(TSA_SAMPLE_EXAM_2026, current, 'TSA Sample 2026').bank;
      try {
        const shibaRes = await fetch('/exams/tsa-2027-shiba-02.json', { cache: 'no-store' });
        if (shibaRes.ok) {
          const shibaJson = await shibaRes.json();
          current = importQuestionsToBank(shibaJson, current, 'SHIBA 02 - TSA 2027').bank;
        }
      } catch {
        // ignore
      }
      if (!cancelled && current.length > 0) {
        setBank((prev) => (prev.length > 0 ? prev : current));
      }
    };
    void syncInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const sectionCounts = {
    TOAN: bank.filter((q) => q.section === 'TOAN').length,
    DOC_HIEU: bank.filter((q) => q.section === 'DOC_HIEU').length,
    KHOA_HOC: bank.filter((q) => q.section === 'KHOA_HOC').length,
  };

  const customTopicsAvailable = useMemo(
    () => [...new Set(bank.filter((q) => customSections.includes(q.section)).map((q) => q.topic))].sort(),
    [bank, customSections]
  );
  const customMatches = useMemo(
    () => bank.filter((q) =>
      customSections.includes(q.section) &&
      customDifficulties.includes(q.difficulty) &&
      (customTopics.length === 0 || customTopics.includes(q.topic))
    ),
    [bank, customSections, customDifficulties, customTopics]
  );

  const handleImportSubmit = () => {
    setBanner(null);
    if (!rawImportText.trim()) {
      setBanner({ type: 'error', text: 'Vui lòng dán danh sách câu hỏi (text/Markdown/JSON) vào ô nhập.' });
      return;
    }
    try {
      const res = importQuestionsToBank(rawImportText, bank, sourceLabel.trim() || 'Nhập thủ công');
      if (res.added.length === 0) {
        setBanner({ type: 'error', text: 'Không nhận diện được câu hỏi hợp lệ nào.' });
        return;
      }
      setBank(res.bank);
      setLastImported(res.added);
      setRawImportText('');
      const t = res.added.filter((q) => q.section === 'TOAN').length;
      const d = res.added.filter((q) => q.section === 'DOC_HIEU').length;
      const k = res.added.filter((q) => q.section === 'KHOA_HOC').length;
      setBanner({
        type: 'success',
        text: `Tổng số câu đã nạp vào kho: ${res.bank.length} câu (Vừa nạp +${res.added.length}: Toán ${t}, Đọc hiểu ${d}, Khoa học ${k}).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: `Lỗi nạp đề: ${(err as Error).message}` });
    }
  };

  const handleImportFromRepoExam = (exam: Exam) => {
    setBanner(null);
    const res = importQuestionsToBank(exam, bank, exam.title);
    setBank(res.bank);
    setLastImported(res.added);
    const t = res.added.filter((q) => q.section === 'TOAN').length;
    const d = res.added.filter((q) => q.section === 'DOC_HIEU').length;
    const k = res.added.filter((q) => q.section === 'KHOA_HOC').length;
    setBanner({
      type: 'success',
      text: `Đã nạp ${res.added.length} câu từ "${exam.title}" (Toán: ${t}, Đọc hiểu: ${d}, Khoa học: ${k}). Kho hiện có ${res.bank.length} câu.`,
    });
  };

  const handleSyncPrebuilt = async () => {
    setBanner(null);
    setBank([]);
    setLastImported([]);
    setMixResult(null);
    setLookupResult(null);
    await clearAllBankCaches();
    try {
      const res = await fetch('/tsa-math-bank.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) {
        setBanner({ type: 'error', text: 'Chưa có file /tsa-math-bank.json, hãy nạp từ đề trên web hoặc dán câu hỏi.' });
        return;
      }
      const imported = importQuestionsToBank(await res.json(), [], 'Ngân hàng dựng sẵn', { trustedPrebuilt: true });
      const data = imported.bank;
      const { error } = await supabase.from('tsa_question_bank').upsert(
        data.map((q) => ({ id: q.id, section: q.section, topic: q.topic, difficulty: q.difficulty, question_type: q.question_type, group_id: q.group_id ?? null, group_title: q.group_title ?? null, group_content: q.group_content ?? null, group_images: q.group_images ?? [], prompt: q.prompt, images: q.images ?? [], options: q.options ?? [], statements: q.statements ?? [], word_bank: q.wordBank ?? [], blanks: q.blanks ?? [], correct_answer: q.correctAnswer, accepted_answers: q.acceptedAnswers ?? [], explanation: q.explanation, source_exam: q.sourceExam ?? null })),
        { onConflict: 'id' }
      );
      if (error) throw error;
      setBank(data);
      const t = data.filter((q) => q.section === 'TOAN').length;
      const d = data.filter((q) => q.section === 'DOC_HIEU').length;
      const k = data.filter((q) => q.section === 'KHOA_HOC').length;
      const rejectedText = imported.rejected > 0 ? ` Loại ${imported.rejected} câu (${Object.entries(imported.rejectionReasons).map(([reason, count]) => `${reason}: ${count}`).join(', ')}).` : '';
      setBanner({
        type: 'success',
        text: `Đã đồng bộ ${data.length} câu lên Supabase (Toán: ${t}, Đọc hiểu: ${d}, Khoa học: ${k}).${rejectedText}`,
      });
    } catch {
      setBanner({ type: 'error', text: 'Lỗi khi tải kho chuẩn.' });
    }
  };

  const handleMixExam = () => {
    setBanner(null);
    if (bank.length === 0) {
      setBanner({ type: 'error', text: 'Ngân hàng đề đang trống.' });
      return;
    }
    const result = generateMatrixExam(bank, mixMode);
    setMixResult(result);
    setBanner({
      type: 'success',
      text: `Đã trộn đề ${result.questions.length} câu (không trùng ID 6 chữ số, giữ nguyên cụm ngữ liệu).`,
    });
  };

  const handleGenerateCustomExam = () => {
    const grouped = new Map<string, TsaBankQuestion[]>();
    for (const question of customMatches) {
      const key = question.group_id || `single-${question.id}`;
      grouped.set(key, [...(grouped.get(key) || []), question]);
    }
    const picked: TsaBankQuestion[] = [];
    const groups = [...grouped.values()].sort(() => Math.random() - 0.5);
    for (const group of groups) {
      if (picked.length >= customCount) break;
      if (picked.length + group.length <= customCount || picked.length === 0) picked.push(...group);
    }
    const questions = picked.slice(0, customCount);
    const result: MatrixExamResult = {
      mode: 'FULL_100',
      questions,
      matrix: [],
      notes: [],
      generatedAt: new Date().toISOString(),
    };
    setCustomResult(result);
    setCustomSelectedIds(questions.map((q) => q.id));
  };

  const handleStartCustomExam = () => {
    if (!customResult || customSelectedQuestions.length === 0 || !onTestExam) return;
    const selected = customSelectedQuestions;
    if (selected.length === 0) return;
    const scaledResult: MatrixExamResult = { ...customResult, questions: selected };
    const exam = convertMatrixResultToExam(scaledResult, `Đề tùy chỉnh TSA (${selected.length} câu)`);
    const scale = selected.length / Math.max(1, customResult.questions.length);
    exam.sections = exam.sections?.map((section) => ({
      ...section,
      duration_minutes: Math.max(1, Math.round(section.duration_minutes * scale)),
    }));
    onTestExam(exam);
  };

  const customSelectedQuestions = customResult?.questions.filter((q) => customSelectedIds.includes(q.id)) ?? [];
  const createCustomExam = () => {
    if (customSelectedQuestions.length === 0) return null;
    const result: MatrixExamResult = { mode: 'FULL_100', questions: customSelectedQuestions, matrix: [], notes: [], generatedAt: new Date().toISOString() };
    const exam = convertMatrixResultToExam(result, `Đề tùy chỉnh TSA (${customSelectedQuestions.length} câu)`);
    const scale = customSelectedQuestions.length / Math.max(1, customResult?.questions.length ?? customSelectedQuestions.length);
    exam.sections = exam.sections?.map((section) => ({ ...section, duration_minutes: Math.max(1, Math.round(section.duration_minutes * scale)) }));
    return exam;
  };

  const exportCustomJson = () => {
    const questions = customSelectedQuestions;
    if (questions.length === 0) return;
    const sections = [...new Set(questions.map((q) => q.section.toLowerCase()))].join('-');
    downloadFile(JSON.stringify(questions, null, 2), `de-tuy-chinh-${sections}-${questions.length}-cau.json`, 'application/json;charset=utf-8');
  };

  const exportCustomMarkdown = () => {
    const questions = customSelectedQuestions;
    if (questions.length === 0) return;
    const passageSeen = new Set<string>();
    const markdown = questions.map((q, i) => {
      const groupKey = q.group_id || `single-${q.id}`;
      const passage = q.group_content && !passageSeen.has(groupKey)
        ? (passageSeen.add(groupKey), `\n> **Ngữ liệu${q.group_title ? `: ${q.group_title}` : ''}**\n> ${q.group_content.replace(/\r?\n/g, '\n> ')}\n`)
        : '';
      return `## Câu ${i + 1} · ${q.section} · ${q.difficulty} · ${formatTopicLabel(q.topic)}\n${passage}\n${stripQuestionDisplayTags(q.prompt)}\n${(q.options ?? []).map((o) => `- **${o.id}.** ${o.text}`).join('\n')}`;
    }).join('\n\n');
    const answers = questions.map((q, i) => `- Câu ${i + 1}: ${formatBankAnswer(q)}${q.explanation ? `\n  - Giải thích: ${q.explanation}` : ''}`).join('\n');
    downloadFile(`# Đề tùy chỉnh TSA (${questions.length} câu)\n\n${markdown}\n\n## Đáp án và giải thích\n${answers}\n`, `de-tuy-chinh-${questions[0].section.toLowerCase()}-${questions.length}-cau.md`, 'text/markdown;charset=utf-8');
  };

  const exportCustomPdf = () => {
    if (customSelectedQuestions.length === 0) return;
    openTsaPdfExport({
      questions: customSelectedQuestions,
      title: `ĐỀ TÙY CHỈNH TSA (${customSelectedQuestions.length} CÂU)`,
      subtitle: 'Tư duy Toán học · Đọc hiểu · Khoa học',
    });
  };

  const handleSaveCustomExam = async () => {
    const exam = createCustomExam();
    if (!exam) return;
    setPublishing(true);
    setBanner(null);
    try {
      await upsertExam(exam);
      await onExamPublished();
      setBanner({ type: 'success', text: `Đã lưu "${exam.title}" vào Kho đề.` });
    } catch (err) {
      setBanner({ type: 'error', text: `Lỗi lưu đề: ${(err as Error).message}` });
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishMixedExam = async () => {
    if (!mixResult || mixResult.questions.length === 0) return;
    setPublishing(true);
    setBanner(null);
    try {
      const examObj = convertMatrixResultToExam(mixResult);
      await upsertExam(examObj);
      await onExamPublished();
      setBanner({
        type: 'success',
        text: `Đã xuất bản "${examObj.title}" lên Supabase & trang chủ!`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: `Lỗi xuất bản: ${(err as Error).message}` });
    } finally {
      setPublishing(false);
    }
  };

  const handleLookup = () => {
    setBanner(null);
    if (!lookupQuery.trim()) {
      setBanner({ type: 'error', text: 'Nhập một hoặc nhiều mã ID 6 chữ số (vd: 100001, 284910).' });
      return;
    }
    const res = lookupQuestionsByIds(bank, lookupQuery);
    setLookupResult(res);
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const diffStats = (['M1', 'M2', 'M3'] as TsaDifficulty[]).map((d) => ({
    diff: d,
    count: bank.filter((q) => q.difficulty === d).length,
  }));

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`rounded-2xl border p-4 text-sm flex items-center gap-2.5 ${
            banner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50/80 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-rose-300 bg-rose-50/80 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Bank Summary Header */}
      <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#2a161b] dark:text-[#fff2f4] flex items-center gap-2">
              <Database className="w-5 h-5 text-crimson" />
              Ngân hàng đề TSA chuẩn hóa ({bank.length} câu)
            </h2>
            <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf] mt-1">
              ID 6 chữ số duy nhất (100000–999999) · Toán (40c/60p) · Đọc hiểu (20c/30p) · Khoa học (40c/60p) · All-or-Nothing & IRT.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncPrebuilt()}
              className="btn btn-outline btn-sm"
            >
              <Database className="w-3.5 h-3.5" />
              Đồng bộ kho chuẩn
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  formatBankAsStandardExport(bank),
                  `tsa-bank-standard-${new Date().toISOString().slice(0, 10)}.md`,
                  'text/markdown;charset=utf-8'
                )
              }
              disabled={bank.length === 0}
              className="btn btn-outline btn-sm"
            >
              <FileText className="w-3.5 h-3.5" />
              Xuất bảng chuẩn (.md)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  JSON.stringify(bank, null, 2),
                  `tsa-bank-${new Date().toISOString().slice(0, 10)}.json`,
                  'application/json'
                )
              }
              disabled={bank.length === 0}
              className="btn btn-outline btn-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm('Xóa toàn bộ câu hỏi trong Ngân hàng đề cục bộ?')) {
                  setBank([]);
                  setLastImported([]);
                  setMixResult(null);
                  setLookupResult(null);
                }
              }}
              className="btn btn-outline btn-sm text-rose-600"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Làm trống kho
            </button>
          </div>
        </div>

        {/* Section + Difficulty stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['TOAN', 'DOC_HIEU', 'KHOA_HOC'] as TsaSection[]).map((sec) => (
            <div
              key={sec}
              className="rounded-2xl border border-[var(--line)] bg-[#fff8f9] dark:bg-[#231016] p-3"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6f4b54] dark:text-[#d9b8bf]">
                {sec}
              </div>
              <div className="text-xs text-[#2a161b] dark:text-[#fff2f4] mt-0.5">
                {TSA_SECTION_LABELS[sec]}
              </div>
              <div className="text-2xl font-display font-bold text-crimson mt-1">
                {sectionCounts[sec]} <span className="text-xs font-normal text-[#6f4b54]">câu</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[#6f4b54] dark:text-[#d9b8bf]">Độ khó:</span>
          {diffStats.map((d) => (
            <span
              key={d.diff}
              className="rounded-full border border-[var(--line)] px-3 py-1 font-medium text-[#2a161b] dark:text-[#fff2f4]"
            >
              {TSA_DIFFICULTY_LABELS[d.diff]}: <strong>{d.count}</strong>
            </span>
          ))}
        </div>

        {/* Sub-function Switcher */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={() => setSubTab('import')}
            className={`btn btn-sm ${subTab === 'import' ? 'btn-primary' : 'btn-outline'}`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            1. Nạp đề & Gán ID 6 chữ số
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mix')}
            className={`btn btn-sm ${subTab === 'mix' ? 'btn-primary' : 'btn-outline'}`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            2. Trộn đề chuẩn ma trận TSA
          </button>
          <button
            type="button"
            onClick={() => setSubTab('lookup')}
            className={`btn btn-sm ${subTab === 'lookup' ? 'btn-primary' : 'btn-outline'}`}
          >
            <Search className="w-3.5 h-3.5" />
            3. Tra cứu bằng ID 6 chữ số
          </button>
        </div>
      </div>

      {/* CHỨC NĂNG 1: NHẬP ĐỀ */}
      {subTab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4]">
              Dán danh sách câu hỏi (Toán / Đọc hiểu / Khoa học)
            </h3>
            <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf]">
              Giữ nguyên 100% nội dung, LaTeX, bảng biểu và cụm ngữ liệu. Nếu đề gốc chưa có đáp án sẽ tự đánh dấu{' '}
              <code>CHƯA CÓ ĐÁP ÁN GỐC</code>.
            </p>
            <input
              type="text"
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              placeholder="Tên nguồn đề (vd: Đề TSA số 01 - AECK)"
              className="w-full rounded-xl border border-[var(--line)] bg-transparent px-3 py-2 text-sm"
            />
            <textarea
              rows={10}
              value={rawImportText}
              onChange={(e) => setRawImportText(e.target.value)}
              placeholder="Dán văn bản câu hỏi (Câu 1. [Mức 1] ... A. ... Đáp án: C) hoặc mảng JSON..."
              className="w-full rounded-2xl border border-[var(--line)] bg-[#fffafb] dark:bg-[#14090d] p-3 text-sm font-mono"
            />
            <button type="button" onClick={handleImportSubmit} className="btn btn-primary btn-sm">
              <Sparkles className="w-3.5 h-3.5" />
              Gán ID 6 chữ số & Nạp vào Ngân hàng
            </button>

            {lastImported.length > 0 && (
              <div className="pt-4 border-t border-[var(--line)] space-y-2">
                <div className="text-xs font-bold text-[#2a161b] dark:text-[#fff2f4]">
                  Vừa nạp {lastImported.length} câu (Bảng chuẩn):
                </div>
                <div className="overflow-x-auto max-h-80 rounded-xl border border-[var(--line)]">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead className="bg-[#fff2f4] dark:bg-[#2a141b] sticky top-0">
                      <tr>
                        <th className="p-2 border-b border-[var(--line)]">ID (6 số)</th>
                        <th className="p-2 border-b border-[var(--line)]">Phần</th>
                        <th className="p-2 border-b border-[var(--line)]">Dạng</th>
                        <th className="p-2 border-b border-[var(--line)]">Độ khó</th>
                        <th className="p-2 border-b border-[var(--line)]">Loại câu</th>
                        <th className="p-2 border-b border-[var(--line)]">Cụm</th>
                        <th className="p-2 border-b border-[var(--line)]">Nội dung</th>
                        <th className="p-2 border-b border-[var(--line)]">Đáp án</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lastImported.slice(0, 50).map((q) => (
                        <tr key={q.id} className="border-b border-[var(--line)]/50">
                          <td className="p-2 font-mono font-bold text-crimson">{q.id}</td>
                          <td className="p-2">{q.section}</td>
                          <td className="p-2">{formatTopicLabel(q.topic)}</td>
                          <td className="p-2 font-bold">{q.difficulty}</td>
                          <td className="p-2">{q.question_type}</td>
                          <td className="p-2 font-mono">{q.group_id || '—'}</td>
                          <td className="p-2 max-w-xs truncate">{stripQuestionDisplayTags(q.prompt).replace(/\[\[blank_(\d+)\]\]/gi, '[ Ô trống $1 ]')}</td>
                          <td className="p-2 font-semibold">{formatBankAnswer(q)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4]">
              Nạp nhanh từ đề trên hệ thống
            </h3>
            <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf]">
              Trích xuất đủ 3 phần Toán, Đọc hiểu (kèm cụm DL_xx) và Khoa học (kèm cụm TN_xx/BH_xx).
            </p>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {repoExams.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-xl border border-[var(--line)] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#2a161b] dark:text-[#fff2f4] truncate">
                      {ex.title}
                    </div>
                    <div className="text-[11px] text-[#6f4b54] dark:text-[#d9b8bf]">
                      {ex.questions?.length || 0} câu · {ex.sections?.length || 0} phần
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImportFromRepoExam(ex)}
                    className="btn btn-outline btn-sm shrink-0"
                  >
                    Nạp
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CHỨC NĂNG 2: TRỘN ĐỀ */}
      {subTab === 'mix' && (
        <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
            <button type="button" className={`btn btn-sm ${mixSubMode === 'matrix' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMixSubMode('matrix')}>
              Trộn đề chuẩn ma trận TSA
            </button>
            <button type="button" className={`btn btn-sm ${mixSubMode === 'custom' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMixSubMode('custom')}>
              Tùy chỉnh theo mức độ & chuyên đề
            </button>
          </div>
          {mixSubMode === 'custom' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-bold">Phần thi</legend>
                  {(['TOAN', 'DOC_HIEU', 'KHOA_HOC'] as TsaSection[]).map((section) => (
                    <label key={section} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={customSections.includes(section)} onChange={(e) => setCustomSections((prev) => e.target.checked ? [...prev, section] : prev.filter((s) => s !== section))} />
                      {TSA_SECTION_LABELS[section].split(' (')[0]} ({bank.filter((q) => q.section === section).length})
                    </label>
                  ))}
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-bold">Mức độ</legend>
                  {(['M1', 'M2', 'M3'] as TsaDifficulty[]).map((difficulty) => (
                    <label key={difficulty} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={customDifficulties.includes(difficulty)} onChange={(e) => setCustomDifficulties((prev) => e.target.checked ? [...prev, difficulty] : prev.filter((d) => d !== difficulty))} />
                      {TSA_DIFFICULTY_LABELS[difficulty]} ({bank.filter((q) => customSections.includes(q.section) && q.difficulty === difficulty && (customTopics.length === 0 || customTopics.includes(q.topic))).length})
                    </label>
                  ))}
                </fieldset>
                <label className="space-y-2 text-sm font-bold">
                  Chuyên đề
                  <select multiple value={customTopics} onChange={(e) => setCustomTopics(Array.from(e.target.selectedOptions, (o) => o.value))} className="block h-32 w-full rounded-xl border border-[var(--line)] bg-transparent px-3 py-2 text-sm font-normal">
                    {customTopicsAvailable.map((topic) => <option key={topic} value={topic}>{formatTopicLabel(topic)}</option>)}
                  </select>
                  <span className="block text-xs font-normal text-[#6f4b54] dark:text-[#d9b8bf]">Không chọn chuyên đề nào = Tất cả</span>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm font-bold">Số câu <input type="number" min={1} max={200} value={customCount} onChange={(e) => setCustomCount(Math.max(1, Number(e.target.value) || 1))} className="ml-2 w-20 rounded-lg border border-[var(--line)] bg-transparent px-2 py-1" /></label>
                {[10, 20, 40, 60].map((n) => <button key={n} type="button" className="btn btn-outline btn-sm" onClick={() => setCustomCount(n)}>{n}</button>)}
                <span className="text-sm">Có <strong>{customMatches.length}</strong> câu phù hợp</span>
                <button type="button" disabled={customMatches.length === 0} onClick={handleGenerateCustomExam} className="btn btn-primary btn-sm">Chọn ngẫu nhiên đủ {Math.min(customCount, customMatches.length)} câu</button>
              </div>
              {customMatches.length < customCount && customMatches.length > 0 && (
                <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                  Chỉ có {customMatches.length} câu phù hợp, ít hơn {customCount} câu yêu cầu. Bạn có thể bắt đầu với số câu hiện có.
                </div>
              )}
              {customResult && (
                <div className="space-y-3 border-t border-[var(--line)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>Đề tùy chỉnh: {customSelectedQuestions.length}/{customCount} câu được chọn</strong>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={!customSelectedQuestions.length} onClick={exportCustomJson} className="btn btn-outline btn-sm">Xuất JSON</button>
                      <button type="button" disabled={!customSelectedQuestions.length} onClick={exportCustomMarkdown} className="btn btn-outline btn-sm">Xuất Markdown (.md)</button>
                      <button type="button" disabled={!customSelectedQuestions.length} onClick={exportCustomPdf} className="btn btn-outline btn-sm">Xuất PDF</button>
                      <button type="button" disabled={!customSelectedQuestions.length || publishing} onClick={() => void handleSaveCustomExam()} className="btn btn-outline btn-sm">Lưu vào Kho đề</button>
                      <button type="button" disabled={!customSelectedQuestions.length || !onTestExam} onClick={handleStartCustomExam} className="btn btn-primary btn-sm border-[#b91c32] bg-[#b91c32] text-white hover:bg-[#9f1730]">Bắt đầu làm đề</button>
                    </div>
                  </div>
                  {customResult.questions.map((q) => (
                    <label key={q.id} className="flex items-start gap-3 rounded-xl border border-[var(--line)] p-3 text-sm">
                      <input type="checkbox" checked={customSelectedIds.includes(q.id)} onChange={(e) => setCustomSelectedIds((prev) => e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id))} className="mt-1" />
                      <span className="min-w-0 flex-1"><strong>{q.section} · {q.difficulty} · {formatTopicLabel(q.topic)} · {q.group_id || 'Câu lẻ'}</strong><br /><MathText text={stripQuestionDisplayTags(q.prompt).slice(0, 180)} /></span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-[#6f4b54] dark:text-[#d9b8bf]">
                Chế độ trộn đề chuẩn TSA
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={mixMode}
                  onChange={(e) => setMixMode(e.target.value as MatrixExamResult['mode'])}
                  className="rounded-xl border border-[var(--line)] bg-transparent px-3 py-2 text-sm font-semibold"
                >
                  <option value="FULL_100">Đề TSA Chuẩn 100 câu (Toán 40 + Đọc hiểu 20 + Khoa học 40 · 150p)</option>
                  <option value="TOAN_40">Chỉ Toán TSA 40 câu / 60 phút (Chuẩn ma trận)</option>
                  <option value="DOC_HIEU_20">Chỉ Đọc hiểu 20 câu / 30 phút (Giữ cụm DL)</option>
                  <option value="KHOA_HOC_40">Chỉ Khoa học 40 câu / 60 phút (Giữ cụm TN/BH)</option>
                </select>
                <button type="button" onClick={handleMixExam} className="btn btn-primary btn-sm">
                  <Shuffle className="w-3.5 h-3.5" />
                  Trộn đề ngay
                </button>
              </div>
            </div>

            {mixResult && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePublishMixedExam()}
                  disabled={publishing}
                  className="btn btn-primary btn-sm"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  {publishing ? 'Đang xuất bản...' : 'Đẩy đề trộn lên Web'}
                </button>
              </div>
            )}
          </div>

          {mixResult && (
            <div className="space-y-5 pt-3 border-t border-[var(--line)]">
              {mixResult.notes.length > 0 && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                  <div className="font-bold">Ghi chú bù ma trận / số lượng kho:</div>
                  {mixResult.notes.map((n, i) => (
                    <div key={i}>• {n}</div>
                  ))}
                </div>
              )}

              {mixResult.matrix.length > 0 && (
                <div>
                  <h4 className="text-sm font-bold text-[#2a161b] dark:text-[#fff2f4] mb-2">
                    1. Bảng ma trận Toán (ID 6 chữ số)
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse border border-[var(--line)]">
                      <thead>
                        <tr className="bg-[#fff2f4] dark:bg-[#2a141b]">
                          <th className="border border-[var(--line)] p-2 text-left">Chuyên đề</th>
                          <th className="border border-[var(--line)] p-2">Mức độ</th>
                          <th className="border border-[var(--line)] p-2">Chỉ tiêu</th>
                          <th className="border border-[var(--line)] p-2">Thực tế</th>
                          <th className="border border-[var(--line)] p-2 text-left">Danh sách ID 6 số</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mixResult.matrix.map((row, idx) => (
                          <tr key={idx}>
                            <td className="border border-[var(--line)] p-2 font-medium">
                              {TSA_TOPIC_LABELS[row.topic]}
                            </td>
                            <td className="border border-[var(--line)] p-2 text-center font-bold">
                              {row.difficulty}
                            </td>
                            <td className="border border-[var(--line)] p-2 text-center">{row.target}</td>
                            <td className="border border-[var(--line)] p-2 text-center font-bold text-crimson">
                              {row.actual}
                            </td>
                            <td className="border border-[var(--line)] p-2 font-mono text-[11px]">
                              {row.ids.join(', ') || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-sm font-bold text-[#2a161b] dark:text-[#fff2f4] mb-2">
                  2. Đề thi xem trước ({mixResult.questions.length} câu, ẩn đáp án)
                </h4>
                <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                  {mixResult.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-[var(--line)] p-4 bg-[#fffafb] dark:bg-[#14090d] space-y-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-crimson">Câu {idx + 1}</span>
                        <span className="font-mono rounded bg-[#ffe8ec] dark:bg-[#33131d] px-2 py-0.5 text-crimson font-bold">
                          ID: {q.id}
                        </span>
                        <span className="rounded border border-[var(--line)] px-2 py-0.5">{q.section}</span>
                        <span className="rounded border border-[var(--line)] px-2 py-0.5">{formatTopicLabel(q.topic)}</span>
                        {q.group_id && (
                          <span className="rounded bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-blue-700 dark:text-blue-300 font-mono">
                            Cụm: {q.group_id}
                          </span>
                        )}
                      </div>
                      <MathText text={stripQuestionDisplayTags(q.prompt).replace(/\[\[blank_(\d+)\]\]/gi, '[ Ô trống $1 ]')} />
                      {q.images && q.images.length > 0 && (
                        <div className="flex flex-wrap gap-3">
                          {q.images.map((src, i) => (
                            <img
                              key={i}
                              src={src}
                              alt={`Hình câu ${q.id}`}
                              className="max-h-48 rounded-xl border border-[var(--line)]"
                            />
                          ))}
                        </div>
                      )}
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                          {q.options.map((opt) => (
                            <div
                              key={opt.id}
                              className="rounded-xl border border-[var(--line)] bg-white/70 dark:bg-[#1c0f14] px-3 py-2 flex items-start gap-1.5"
                            >
                              <strong className="text-crimson shrink-0">{opt.id}.</strong>
                              <MathText text={stripQuestionDisplayTags(opt.text)} />
                            </div>
                          ))}
                        </div>
                      )}
                      {q.statements && q.statements.length > 0 && (
                        <div className="space-y-1 pt-1 text-xs">
                          {q.statements.map((st) => (
                            <div
                              key={st.id}
                              className="rounded-xl border border-[var(--line)] bg-white/70 dark:bg-[#1c0f14] px-3 py-1.5 flex items-start gap-1.5"
                            >
                              <strong className="text-crimson shrink-0">{st.id})</strong>
                              <MathText text={st.text} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#2a161b] dark:text-[#fff2f4] mb-2">
                  3. Bảng đáp án nhanh đối chiếu
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 text-xs">
                  {mixResult.questions.map((q, idx) => (
                    <div key={q.id} className="rounded-xl border border-[var(--line)] p-2">
                      <span className="font-bold">Câu {idx + 1}</span>{' '}
                      <span className="font-mono text-[#6f4b54]">({q.id})</span>:{' '}
                      <strong className="text-crimson inline-block">
                        <MathText text={formatBankAnswerForLatex(q)} />
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          </>
          )}
        </div>
      )}

      {/* CHỨC NĂNG 3: TRA CỨU */}
      {subTab === 'lookup' && (
        <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
              placeholder="Nhập mã ID 6 chữ số (vd: 100015, 284910)..."
              className="flex-1 min-w-[240px] rounded-xl border border-[var(--line)] bg-transparent px-3 py-2 text-sm"
            />
            <button type="button" onClick={handleLookup} className="btn btn-primary btn-sm">
              <Search className="w-3.5 h-3.5" />
              Tra cứu
            </button>
          </div>

          {!lookupResult && bank.length > 0 && (
            <div className="text-xs text-[#6f4b54] dark:text-[#d9b8bf] flex flex-wrap items-center gap-2">
              <span>Gợi ý ID hiện có:</span>
              {bank.slice(0, 10).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setLookupQuery(String(q.id));
                    setLookupResult(lookupQuestionsByIds(bank, String(q.id)));
                  }}
                  className="font-mono rounded-lg border border-[var(--line)] px-2 py-0.5 hover:bg-[#fff2f4]"
                >
                  {q.id} ({q.section})
                </button>
              ))}
            </div>
          )}

          {lookupResult && (
            <div className="space-y-4 pt-2">
              {lookupResult.notFound.length > 0 && (
                <div className="text-xs text-rose-600 font-medium">
                  Không tìm thấy ID: {lookupResult.notFound.join(', ')}
                </div>
              )}

              {lookupResult.found.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-[var(--line)] p-5 bg-[#fffafb] dark:bg-[#14090d] space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold rounded-lg bg-crimson text-white px-2.5 py-1">
                      ID: {q.id}
                    </span>
                    <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                      {q.section}
                    </span>
                    <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                      {formatTopicLabel(q.topic)}
                    </span>
                    <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5">
                      {TSA_QTYPE_LABELS[q.question_type]}
                    </span>
                    {q.group_id && (
                      <span className="rounded-full bg-blue-50 dark:bg-blue-950/40 px-2.5 py-0.5 font-mono text-blue-700 dark:text-blue-300">
                        <Layers className="w-3 h-3 inline mr-1" />
                        Cụm: {q.group_id}
                      </span>
                    )}
                  </div>

                  {q.group_content && (
                    <details className="rounded-xl border border-[var(--line)] bg-white/70 dark:bg-[#1c0f14] p-3 text-xs">
                      <summary className="cursor-pointer font-bold text-[#2a161b] dark:text-[#fff2f4]">
                        Ngữ liệu {q.group_id ? `cụm ${q.group_id}` : ''} {q.group_title ? `— ${q.group_title}` : ''}
                      </summary>
                      <div className="mt-2">
                        <MathText text={q.group_content} />
                        {q.group_images?.map((src, i) => (
                          <img key={i} src={src} alt={`Hình ngữ liệu câu ${q.id}`} className="max-h-56 rounded-xl border border-[var(--line)]" />
                        ))}
                      </div>
                    </details>
                  )}

                  <div className="text-sm">
                    <MathText text={stripQuestionDisplayTags(q.prompt)} />
                  </div>

                  {q.images && q.images.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {q.images.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt={`Hình câu ${q.id}`}
                          className="max-h-56 rounded-xl border border-[var(--line)]"
                        />
                      ))}
                    </div>
                  )}

                  {q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                      {q.options.map((opt) => (
                        <div key={opt.id} className="rounded-xl border border-[var(--line)] p-2.5">
                          <strong>{opt.id}.</strong> <MathText text={opt.text} />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
                    {formatBankAnswer(q) !== 'Chưa có đáp án' && (
                      <div>
                        <strong>Đáp án chuẩn:</strong>{' '}
                        <MathText className="font-bold text-emerald-700 dark:text-emerald-300" text={formatBankAnswer(q)} />
                      </div>
                    )}
                    {q.roundingNote && (
                      <div className="text-amber-700 dark:text-amber-300">
                        <strong>Lưu ý định dạng / bẫy:</strong> {q.roundingNote}
                      </div>
                    )}
                    {q.explanation && (
                      <div>
                        <strong>Lời giải chi tiết:</strong> <MathText text={q.explanation} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
