import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  FileText,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  computeMergedDuration,
  countMergedSections,
  mergeExams,
} from '../lib/examMerger';
import { upsertExam } from '../lib/examService';
import type { Exam, ExamType } from '../types/exam';
import { EXAM_TYPES, normalizeExamType } from '../utils/examTypes';

interface MergeExamsModalProps {
  isOpen: boolean;
  initialExams: Exam[];
  onClose: () => void;
  onMerged: (createdExam: Exam) => void;
}

export const MergeExamsModal: React.FC<MergeExamsModalProps> = ({
  isOpen,
  initialExams,
  onClose,
  onMerged,
}) => {
  const [orderedExams, setOrderedExams] = useState<Exam[]>([]);
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('TSA');
  const [section, setSection] = useState('Tổng hợp');
  const [description, setDescription] = useState('');
  const [antiCheat, setAntiCheat] = useState(true);
  const [merging, setMerging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setOrderedExams(initialExams);
    const baseType = normalizeExamType(initialExams[0]?.exam_type);
    setExamType(baseType);
    setSection('Tổng hợp');
    const shortNames = initialExams
      .map((e) => (e.section && e.section !== 'Tổng hợp' ? e.section : e.title))
      .slice(0, 3)
      .join(' + ');
    setTitle(
      shortNames
        ? `Đề tổng hợp ${baseType} (${shortNames})`
        : `Đề tổng hợp ${baseType}`
    );
    setDescription(
      `Đề thi tổng hợp gồm ${initialExams.length} đề thành phần: ${initialExams
        .map((e) => e.title)
        .join('; ')}.`
    );
    setAntiCheat(true);
    setErrorMsg(null);
  }, [isOpen, initialExams]);

  if (!isOpen) return null;

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedExams.length) return;
    setOrderedExams((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const totalSections = countMergedSections(orderedExams);
  const totalQuestions = orderedExams.reduce(
    (sum, e) => sum + (e.questions?.length ?? 0),
    0
  );
  const totalDuration = computeMergedDuration(orderedExams);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập Tên đề mới.');
      return;
    }
    if (orderedExams.length < 2) {
      setErrorMsg('Cần ít nhất 2 đề thi để gộp.');
      return;
    }

    setMerging(true);
    const mergedPayload = mergeExams({
      orderedExams,
      title,
      description,
      exam_type: examType,
      section,
      anti_cheat: antiCheat,
    });

    const res = await upsertExam(mergedPayload);
    setMerging(false);

    if (res.ok && res.id) {
      onMerged({
        id: res.id,
        ...mergedPayload,
      });
    } else {
      setErrorMsg(res.errorMessage ?? 'Không thể lưu đề gộp lên Supabase.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="glass-card w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[28px] bg-white dark:bg-[#190c11] border border-[var(--line)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/75">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-crimson text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#2a161b] dark:text-white">
                Gộp thành đề thi tổng hợp
              </h3>
              <p className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                Sắp xếp thứ tự phần thi và tạo bản ghi đề tổng hợp mới trên Supabase.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng modal"
            className="rounded-full p-1.5 text-[#876870] hover:text-crimson hover:bg-[#ffeff1] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Ordered sub-exams list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-crimson">
                Thứ tự các đề thành phần ({orderedExams.length})
              </label>
              <span className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                Dùng mũi tên ↑ ↓ để sắp xếp
              </span>
            </div>

            <div className="space-y-2">
              {orderedExams.map((exam, idx) => (
                <div
                  key={exam.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-crimson text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-[#2a161b] dark:text-white truncate">
                        {exam.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#876870] dark:text-[#c49ba3] font-mono">
                        <span>{exam.section || 'Tổng hợp'}</span>
                        <span>• {exam.questions.length} câu</span>
                        <span>• {exam.duration_minutes} phút</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      className="rounded-full p-1.5 text-[#876870] hover:text-crimson hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      title="Đưa lên trước"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedExams.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      className="rounded-full p-1.5 text-[#876870] hover:text-crimson hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      title="Đưa xuống sau"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary Bar */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[var(--line)] bg-white dark:bg-[#241219]/70 p-3 text-center">
              <div className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                Tổng phần thi
              </div>
              <div className="mt-0.5 text-base font-bold font-mono text-crimson dark:text-[#fbbac3] flex items-center justify-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                {totalSections}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-white dark:bg-[#241219]/70 p-3 text-center">
              <div className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                Tổng số câu
              </div>
              <div className="mt-0.5 text-base font-bold font-mono text-[#2a161b] dark:text-white flex items-center justify-center gap-1">
                <FileText className="w-3.5 h-3.5 text-crimson" />
                {totalQuestions}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-white dark:bg-[#241219]/70 p-3 text-center">
              <div className="text-[11px] text-[#876870] dark:text-[#c49ba3]">
                Tổng thời gian
              </div>
              <div className="mt-0.5 text-base font-bold font-mono text-[#2a161b] dark:text-white flex items-center justify-center gap-1">
                <Clock className="w-3.5 h-3.5 text-crimson" />
                {totalDuration}p
              </div>
            </div>
          </div>

          {/* Metadata inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                Tên đề mới *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Đề tổng hợp TSA #01"
                className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-4 py-2 text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                Kỳ thi (exam_type)
              </label>
              <select
                value={examType}
                onChange={(e) => setExamType(normalizeExamType(e.target.value))}
                className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-sm font-semibold text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
              >
                {EXAM_TYPES.slice(0, 4).map((t) => (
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
              <input
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder="Tổng hợp"
                className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] px-3.5 py-2 text-sm font-medium text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#5e4249] dark:text-[#ebc9cf] mb-1.5">
                Mô tả ngắn
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl border border-[var(--line)] bg-white dark:bg-[#190c11] p-3 text-xs sm:text-sm text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/65 px-4 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={antiCheat}
                  onChange={(e) => setAntiCheat(e.target.checked)}
                  className="h-4 w-4 rounded border-crimson text-crimson focus:ring-crimson"
                />
                <ShieldCheck className="w-4 h-4 text-crimson shrink-0" />
                <span className="text-xs sm:text-sm font-medium text-[#2a161b] dark:text-[#fff2f4]">
                  Bật chế độ thi nghiêm túc (Anti-Cheat / Toàn màn hình)
                </span>
              </label>
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={onClose}
              disabled={merging}
              className="btn btn-pill btn-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={merging}
              className="btn btn-crimson btn-sm"
            >
              <Layers className="w-3.5 h-3.5" />
              {merging ? 'Đang tạo đề gộp...' : 'Tạo đề gộp'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
