import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FilePlus2,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { TSA_SAMPLE_EXAM_2026 } from '../data/tsaSampleExam2026';
import { upsertExam } from '../lib/examService';
import {
  convertMatrixResultToExam,
  formatCorrectAnswerText,
  generateMatrixExam,
  importQuestionsToBank,
  lookupQuestionsByIds,
  TSA_DIFFICULTY_LABELS,
  TSA_TOPIC_LABELS,
  TSA_TYPE_LABELS,
  type MatrixExamResult,
  type TsaBankQuestion,
  type TsaMathDifficulty,
  type TsaMathTopic,
} from '../lib/tsaMathBank';
import type { Exam } from '../types/exam';
import { MathText } from './MathText';

const BANK_STORAGE_KEY = 'parabol_tsa_math_bank_v1';

interface TsaMathBankTabProps {
  repoExams: Exam[];
  onExamPublished: () => Promise<void> | void;
}

export const TsaMathBankTab: React.FC<TsaMathBankTabProps> = ({
  repoExams,
  onExamPublished,
}) => {
  const [bank, setBank] = useState<TsaBankQuestion[]>(() => {
    try {
      const saved = localStorage.getItem(BANK_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [rawImportText, setRawImportText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('Đề nhập mới');
  const [mixCount, setMixCount] = useState(40);
  const [mixResult, setMixResult] = useState<MatrixExamResult | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<ReturnType<typeof lookupQuestionsByIds> | null>(
    null
  );
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Persist bank to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(bank));
    } catch {
      // ignore
    }
  }, [bank]);

  // Auto-seed & merge pre-built TSA Math Bank (/tsa-math-bank.json) + fallback sample/SHIBA
  useEffect(() => {
    let cancelled = false;
    const syncInitial = async () => {
      let prebuilt: TsaBankQuestion[] = [];
      try {
        const res = await fetch('/tsa-math-bank.json', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            prebuilt = data as TsaBankQuestion[];
          }
        }
      } catch {
        // ignore
      }

      if (prebuilt.length > 0) {
        if (cancelled) return;
        setBank((prev) => {
          if (prev.length === 0) return prebuilt;
          const existingIds = new Set(prev.map((q) => q.id));
          const existingKeys = new Set(prev.map((q) => `${q.sourceExam || ''}::${q.prompt.slice(0, 120)}`));
          const additions: TsaBankQuestion[] = [];
          for (const q of prebuilt) {
            const key = `${q.sourceExam || ''}::${q.prompt.slice(0, 120)}`;
            if (!existingIds.has(q.id) && !existingKeys.has(key)) {
              existingIds.add(q.id);
              existingKeys.add(key);
              additions.push(q);
            }
          }
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        return;
      }

      // Fallback seed only if bank is empty and /tsa-math-bank.json is absent
      setBank((prev) => {
        if (prev.length > 0) return prev;
        return importQuestionsToBank(TSA_SAMPLE_EXAM_2026, [], 'TSA Sample 2026').bank;
      });
    };
    void syncInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleResetToPrebuiltBank = async () => {
    setBanner(null);
    try {
      const res = await fetch('/tsa-math-bank.json', { cache: 'no-store' });
      if (!res.ok) {
        setBanner({ type: 'error', text: 'Không tìm thấy file /tsa-math-bank.json.' });
        return;
      }
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setBanner({ type: 'error', text: 'Kho mặc định trống.' });
        return;
      }
      setBank(data as TsaBankQuestion[]);
      setBanner({ type: 'success', text: `Đã đồng bộ lại toàn bộ ${data.length} câu hỏi từ kho chuẩn TSA.` });
    } catch {
      setBanner({ type: 'error', text: 'Lỗi khi tải /tsa-math-bank.json.' });
    }
  };

  const handleImportSubmit = () => {
    setBanner(null);
    if (!rawImportText.trim()) {
      setBanner({ type: 'error', text: 'Vui lòng dán JSON hoặc nội dung câu hỏi vào ô nhập.' });
      return;
    }
    try {
      const res = importQuestionsToBank(rawImportText, bank, sourceLabel.trim() || 'Nhập thủ công');
      if (res.added.length === 0) {
        setBanner({ type: 'error', text: 'Không nhận diện được câu hỏi hợp lệ nào.' });
        return;
      }
      setBank(res.bank);
      setRawImportText('');
      setBanner({
        type: 'success',
        text: `Đã nhập ${res.added.length} câu hỏi và gán mã ID 6 chữ số duy nhất (VD: ${res.added
          .slice(0, 3)
          .map((q) => q.id)
          .join(', ')}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi phân tích dữ liệu nhập.',
      });
    }
  };

  const handleImportFromRepoExam = (examId: string) => {
    const target = repoExams.find((e) => e.id === examId);
    if (!target) return;
    const res = importQuestionsToBank(target, bank, target.title);
    setBank(res.bank);
    setBanner({
      type: 'success',
      text: `Đã nạp ${res.added.length} câu Toán từ "${target.title}" vào Ngân hàng (gán ID 6 chữ số tự động).`,
    });
  };

  const handleGenerateMatrix = () => {
    setBanner(null);
    if (bank.length === 0) {
      setBanner({ type: 'error', text: 'Ngân hàng đề đang trống.' });
      return;
    }
    const result = generateMatrixExam(bank, mixCount);
    setMixResult(result);
    setBanner({
      type: 'success',
      text: `Đã trộn thành công đề ${result.totalQuestions} câu chuẩn Ma trận TSA (thang IRT / All-or-Nothing).`,
    });
  };

  const handlePublishMixedExam = async () => {
    if (!mixResult) return;
    setPublishing(true);
    const examPayload = convertMatrixResultToExam(mixResult);
    const res = await upsertExam(examPayload);
    setPublishing(false);
    if (res.ok) {
      await onExamPublished();
      setBanner({
        type: 'success',
        text: `Đã nạp thẳng "${examPayload.title}" lên Supabase & Trang chủ!`,
      });
    } else {
      setBanner({
        type: 'error',
        text: `Lỗi lưu đề trộn lên Supabase: ${res.errorMessage}`,
      });
    }
  };

  const handleExportBankJson = () => {
    const blob = new Blob([JSON.stringify(bank, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tsa-math-bank-${bank.length}-cau.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLookup = () => {
    if (!lookupQuery.trim()) return;
    const res = lookupQuestionsByIds(bank, lookupQuery);
    setLookupResult(res);
  };

  const topicStats = (['GT', 'THXS', 'HH', 'DS'] as TsaMathTopic[]).map((t) => ({
    topic: t,
    label: TSA_TOPIC_LABELS[t],
    count: bank.filter((q) => q.topic === t).length,
  }));

  const diffStats = (['M1', 'M2', 'M3'] as TsaMathDifficulty[]).map((d) => ({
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
              Ngân hàng câu hỏi Tư duy Toán học TSA ({bank.length} câu)
            </h2>
            <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf] mt-1">
              Mỗi câu có mã ID 6 chữ số duy nhất (100000–999999), phân loại chuẩn Chuyên đề & Mức độ tư duy.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleResetToPrebuiltBank()}
              className="btn btn-outline btn-sm"
            >
              <Database className="w-3.5 h-3.5" />
              Đồng bộ kho chuẩn
            </button>
            <button
              type="button"
              onClick={handleExportBankJson}
              disabled={bank.length === 0}
              className="btn btn-outline btn-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất JSON Ngân hàng
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm('Xóa toàn bộ câu hỏi trong Ngân hàng local?')) {
                  setBank([]);
                  setMixResult(null);
                  setLookupResult(null);
                }
              }}
              className="btn btn-sm rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa kho
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {topicStats.map((s) => (
            <div
              key={s.topic}
              className="rounded-2xl border border-[var(--line)] bg-[#fff6f7]/70 dark:bg-[#241219]/70 p-3"
            >
              <div className="text-xs font-mono font-bold text-crimson">{s.topic}</div>
              <div className="text-xs text-[#5e4249] dark:text-[#d9b8bf] truncate">{s.label}</div>
              <div className="text-lg font-bold text-[#2a161b] dark:text-[#fff2f4] mt-1">
                {s.count} câu
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          {diffStats.map((d) => (
            <span
              key={d.diff}
              className="rounded-full border border-[var(--line)] bg-white dark:bg-[#241219] px-3 py-1 font-medium text-[#5e4249] dark:text-[#ebc9cf]"
            >
              <strong className="text-crimson font-mono">{d.diff}:</strong> {d.count} câu
            </span>
          ))}
        </div>
      </div>

      {/* CHỨC NĂNG 3: TRA CỨU CÂU HỎI BẰNG ID 6 CHỮ SỐ */}
      <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 shadow-xs space-y-4">
        <h3 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4] flex items-center gap-2">
          <Search className="w-4 h-4 text-crimson" />
          Chức năng 3: Tra cứu câu hỏi bằng ID 6 chữ số
        </h3>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleLookup();
            }}
            placeholder='VD: "Tra cứu 100015" hoặc "Xem 284910, 519204"...'
            className="flex-1 rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
          />
          <button type="button" onClick={handleLookup} className="btn btn-crimson btn-sm shrink-0">
            <Search className="w-3.5 h-3.5" />
            Tra cứu ID
          </button>
        </div>

        {bank.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6f4b54] dark:text-[#c49ba3]">
            <span>ID mẫu trong kho:</span>
            {bank.slice(0, 6).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  const qStr = `Tra cứu ${q.id}`;
                  setLookupQuery(qStr);
                  setLookupResult(lookupQuestionsByIds(bank, qStr));
                }}
                className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-mono hover:border-crimson hover:text-crimson cursor-pointer"
              >
                {q.id}
              </button>
            ))}
          </div>
        )}

        {lookupResult && (
          <div className="space-y-3 pt-2">
            {lookupResult.notFoundIds.length > 0 && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                Không tìm thấy ID: {lookupResult.notFoundIds.join(', ')}
              </p>
            )}
            {lookupResult.found.map((q) => (
              <div
                key={q.id}
                className="rounded-2xl border border-[var(--line)] bg-[#fff9fa] dark:bg-[#221017] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-crimson text-white px-2.5 py-0.5 font-mono font-bold">
                    ID: {q.id}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                    {q.topic} — {TSA_TOPIC_LABELS[q.topic]}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                    {q.difficulty} — {TSA_DIFFICULTY_LABELS[q.difficulty]}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5">
                    {TSA_TYPE_LABELS[q.question_type]}
                  </span>
                </div>
                <div className="text-sm text-[#2a161b] dark:text-[#fff2f4] leading-relaxed">
                  <MathText text={q.prompt} />
                </div>
                {q.images && q.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {q.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`ID ${q.id}`}
                        className="max-h-52 rounded-xl border border-[var(--line)] bg-white p-1"
                      />
                    ))}
                  </div>
                )}
                <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs space-y-1">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300">
                    Đáp án chuẩn: <MathText text={formatCorrectAnswerText(q)} />
                  </div>
                  {q.explanation && (
                    <div className="text-emerald-900 dark:text-emerald-200">
                      <strong>Lời giải:</strong> <MathText text={q.explanation} />
                    </div>
                  )}
                  {q.roundingNote && (
                    <div className="text-amber-700 dark:text-amber-300 font-medium">
                      ⚠ {q.roundingNote}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CHỨC NĂNG 2: TRỘN ĐỀ CHUẨN MA TRẬN TSA */}
      <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4] flex items-center gap-2">
              <Shuffle className="w-4 h-4 text-crimson" />
              Chức năng 2: Trộn đề ngẫu nhiên chuẩn Ma trận TSA
            </h3>
            <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf] mt-0.5">
              Phân bổ chuẩn GT (~40%), THXS (~22.5%), HH (~22.5%), DS (~15%) và M1 (25%), M2 (45%), M3 (30%).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-medium text-[#5e4249] dark:text-[#ebc9cf]">
              Số câu:
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, bank.length)}
              value={mixCount}
              onChange={(e) => setMixCount(Math.max(1, Number(e.target.value) || 40))}
              className="w-20 rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-3 py-1.5 text-xs font-mono text-center"
            />
            <button type="button" onClick={handleGenerateMatrix} className="btn btn-crimson btn-sm">
              <Sparkles className="w-3.5 h-3.5" />
              Trộn đề Ma trận TSA
            </button>
          </div>
        </div>

        {mixResult && (
          <div className="space-y-5 pt-2">
            {mixResult.shortageNotes.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <div className="font-bold">Ghi chú bù câu từ nhóm gần nhất:</div>
                {mixResult.shortageNotes.map((note, idx) => (
                  <div key={idx}>• {note}</div>
                ))}
              </div>
            )}

            {/* 1. Bảng ma trận đối chiếu */}
            <div className="overflow-x-auto rounded-2xl border border-[var(--line)]">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#fff3f5] dark:bg-[#2a141c]">
                    <th className="border border-[var(--line)] p-2.5 text-left">Chuyên đề</th>
                    <th className="border border-[var(--line)] p-2.5 text-left">M1 (Tái hiện)</th>
                    <th className="border border-[var(--line)] p-2.5 text-left">M2 (Suy luận)</th>
                    <th className="border border-[var(--line)] p-2.5 text-left">M3 (Bậc cao)</th>
                    <th className="border border-[var(--line)] p-2.5 text-center">Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {(['GT', 'THXS', 'HH', 'DS'] as TsaMathTopic[]).map((t) => {
                    const rowCells = (['M1', 'M2', 'M3'] as TsaMathDifficulty[]).map((d) =>
                      mixResult.matrixCells.find((c) => c.topic === t && c.difficulty === d)
                    );
                    const total = mixResult.topicTotals[t];
                    return (
                      <tr key={t}>
                        <td className="border border-[var(--line)] p-2.5 font-semibold">
                          {t} ({TSA_TOPIC_LABELS[t]})
                        </td>
                        {rowCells.map((cell, cIdx) => (
                          <td key={cIdx} className="border border-[var(--line)] p-2.5 font-mono">
                            <div className="font-bold text-crimson">
                              {cell?.actualCount ?? 0}/{cell?.targetCount ?? 0} câu
                            </div>
                            <div className="text-[11px] text-[#6f4b54] dark:text-[#c49ba3]">
                              {cell?.selectedIds.join(', ') || '—'}
                            </div>
                          </td>
                        ))}
                        <td className="border border-[var(--line)] p-2.5 text-center font-bold">
                          {total.actual}/{total.target}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishMixedExam()}
                className="btn btn-crimson btn-sm"
              >
                <Upload className="w-3.5 h-3.5" />
                {publishing ? 'Đang nạp lên Web...' : 'Nạp thẳng đề trộn lên Web (Supabase)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = convertMatrixResultToExam(mixResult);
                  const blob = new Blob([JSON.stringify(payload, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `tsa-mixed-${mixResult.totalQuestions}-cau.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="btn btn-outline btn-sm"
              >
                <Download className="w-3.5 h-3.5" />
                Tải JSON đề trộn
              </button>
            </div>

            {/* 2. Nội dung đề thi hoàn chỉnh (ẩn đáp án) */}
            <details className="rounded-2xl border border-[var(--line)] p-4">
              <summary className="cursor-pointer font-semibold text-sm text-[#2a161b] dark:text-[#fff2f4]">
                Xem nội dung đề thi hoàn chỉnh ({mixResult.totalQuestions} câu — ẩn đáp án)
              </summary>
              <div className="mt-4 space-y-4 max-h-[420px] overflow-y-auto pr-2">
                {mixResult.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[var(--line)] bg-[#fff9fa]/70 dark:bg-[#221017]/70 p-3 text-sm space-y-2"
                  >
                    <div className="font-bold text-crimson text-xs font-mono">
                      Câu {idx + 1} [ID: {q.id}] · {q.topic} · {q.difficulty}
                    </div>
                    <MathText text={q.prompt} />
                  </div>
                ))}
              </div>
            </details>

            {/* 3. Bảng đáp án nhanh */}
            <details className="rounded-2xl border border-[var(--line)] p-4">
              <summary className="cursor-pointer font-semibold text-sm text-[#2a161b] dark:text-[#fff2f4]">
                Xem bảng đáp án nhanh đối chiếu Câu ↔ ID 6 chữ số
              </summary>
              <div className="mt-3 overflow-x-auto max-h-[320px] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#fff3f5] dark:bg-[#2a141c]">
                      <th className="border border-[var(--line)] p-2">Câu</th>
                      <th className="border border-[var(--line)] p-2">ID 6 chữ số</th>
                      <th className="border border-[var(--line)] p-2">Chuyên đề / Mức</th>
                      <th className="border border-[var(--line)] p-2 text-left">Đáp án chuẩn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mixResult.quickAnswerKey.map((row) => (
                      <tr key={row.id}>
                        <td className="border border-[var(--line)] p-2 text-center font-bold">
                          {row.order}
                        </td>
                        <td className="border border-[var(--line)] p-2 text-center font-mono">
                          {row.id}
                        </td>
                        <td className="border border-[var(--line)] p-2 text-center">
                          {row.topic} / {row.difficulty}
                        </td>
                        <td className="border border-[var(--line)] p-2">
                          <MathText text={row.answerText} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </div>

      {/* CHỨC NĂNG 1: NHẬP ĐỀ & GÁN ID 6 CHỮ SỐ TỰ ĐỘNG */}
      <div className="rounded-3xl border border-[var(--line)] bg-white/90 dark:bg-[#1a0d12]/85 p-6 shadow-xs space-y-4">
        <h3 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4] flex items-center gap-2">
          <FilePlus2 className="w-4 h-4 text-crimson" />
          Chức năng 1: Nhập đề mới & Gán ID 6 chữ số tự động
        </h3>

        {repoExams.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#6f4b54] dark:text-[#d9b8bf]">Nạp nhanh từ đề trên Web:</span>
            {repoExams.slice(0, 5).map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleImportFromRepoExam(ex.id)}
                className="rounded-full border border-[var(--line)] bg-white dark:bg-[#241219] px-3 py-1 hover:border-crimson hover:text-crimson cursor-pointer"
              >
                + {ex.title.slice(0, 38)}
              </button>
            ))}
          </div>
        )}

        <div className="grid sm:grid-cols-[220px_1fr] gap-3 items-start">
          <input
            type="text"
            value={sourceLabel}
            onChange={(e) => setSourceLabel(e.target.value)}
            placeholder="Nguồn đề (VD: SHIBA 03)"
            className="rounded-full border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-xs"
          />
          <textarea
            rows={5}
            value={rawImportText}
            onChange={(e) => setRawImportText(e.target.value)}
            placeholder='Dán mảng JSON câu hỏi, JSON đề TSA hoặc danh sách "Câu 1. ..." (hỗ trợ LaTeX $...$)'
            className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] p-3 text-xs font-mono"
          />
        </div>
        <button type="button" onClick={handleImportSubmit} className="btn btn-crimson btn-sm">
          <FilePlus2 className="w-3.5 h-3.5" />
          Phân loại & Gán ID 6 chữ số vào Ngân hàng
        </button>
      </div>
    </div>
  );
};
