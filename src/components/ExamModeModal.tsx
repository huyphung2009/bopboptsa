import {
  ArrowRight,
  BookOpenCheck,
  Clock,
  FileText,
  Layers,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { Exam } from '../types/exam';
import { resolveExamSections } from '../utils/examSections';
import { normalizeExamType } from '../utils/examTypes';
import { OmikujiModal } from './OmikujiModal';

interface ExamModeModalProps {
  exam: Exam | null;
  canTestMode?: boolean;
  onClose: () => void;
  onStartFullExam: (exam: Exam, mode: 'exam' | 'practice') => void;
  onStartSection: (exam: Exam, sectionId: string, mode: 'exam' | 'practice') => void;
  onStartTestMode?: (exam: Exam) => void;
}

export const ExamModeModal: React.FC<ExamModeModalProps> = ({
  exam,
  canTestMode = false,
  onClose,
  onStartFullExam,
  onStartSection,
  onStartTestMode,
}) => {
  const [selectedMode, setSelectedMode] = useState<'exam' | 'practice'>('exam');
  const [omikujiOpen, setOmikujiOpen] = useState(false);
  const [fullFlow, setFullFlow] = useState<'continuous' | 'staged'>('continuous');

  useEffect(() => {
    if (!exam) return;
    const isVact = normalizeExamType(exam.exam_type) === 'VACT';
    setFullFlow(isVact || exam.continuous_mode ? 'continuous' : 'staged');
  }, [exam]);

  if (!exam) return null;

  const isVact = normalizeExamType(exam.exam_type) === 'VACT';
  const sections = resolveExamSections(exam, { ignoreContinuous: true });
  const totalMinutes =
    sections.reduce((sum, s) => sum + s.duration_minutes, 0) ||
    Math.max(5, Number(exam.duration_minutes) || 60);
  const isPractice = selectedMode === 'practice';
  const hasMultipleSections = sections.length > 1;
  const effectiveContinuous = !hasMultipleSections || fullFlow === 'continuous';
  const launchFullExam = () =>
    onStartFullExam(
      { ...exam, continuous_mode: effectiveContinuous },
      selectedMode
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-[26px] bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-2xl shadow-[0_32px_90px_-28px_rgba(38,17,24,0.45)] border border-[var(--line)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--line)] bg-[#fff6f7]/75 dark:bg-[#241219]/65">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#2a161b] dark:text-[#fff2f4]">
              Chọn chế độ làm bài
            </h3>
            <p className="text-xs text-[#876870] dark:text-[#c49ba3] truncate mt-0.5">
              {exam.title}
            </p>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
          {/* Exam vs Practice Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedMode('exam')}
              className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                selectedMode === 'exam'
                  ? 'border-crimson bg-[#ffeff1]/90 dark:bg-[#dc263e]/20 shadow-xs'
                  : 'border-[var(--line)] bg-white/80 dark:bg-[#241219]/60 hover:border-crimson/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#2a161b] dark:text-white">
                <ShieldCheck className="w-4 h-4 text-crimson" />
                Thi thử (Tính giờ)
              </div>
              <p className="mt-1 text-[11px] text-[#876870] dark:text-[#c49ba3] leading-relaxed">
                Đếm ngược chuẩn phòng thi, bật chống gian lận &amp; ghi nhận bảng xếp hạng.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMode('practice')}
              className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                selectedMode === 'practice'
                  ? 'border-teal-600 dark:border-teal-500 bg-teal-50/80 dark:bg-teal-950/35 shadow-xs'
                  : 'border-[var(--line)] bg-white/80 dark:bg-[#241219]/60 hover:border-teal-500/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#2a161b] dark:text-white">
                <BookOpenCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Luyện tập (Tự do)
              </div>
              <p className="mt-1 text-[11px] text-[#876870] dark:text-[#c49ba3] leading-relaxed">
                Không giới hạn giờ, chọn đáp án xong hiện ngay đúng/sai &amp; lời giải KaTeX.
              </p>
            </button>
          </div>

          {/* Full Exam */}
          <div className="rounded-2xl border border-[#dc263e]/30 bg-gradient-to-br from-[#fff5f6] to-[#ffeff1]/80 dark:from-[#26131a] dark:to-[#2e151e] p-5 space-y-3.5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson dark:text-[#fbbac3] mb-1">
                <Layers className="w-3.5 h-3.5" />
                Toàn bộ đề thi
              </div>
              <h4 className="text-sm sm:text-base font-semibold text-[#2a161b] dark:text-white">
                {isPractice
                  ? 'Luyện tập toàn bộ câu hỏi'
                  : effectiveContinuous
                    ? `Làm liền mạch (${totalMinutes} phút · ${exam.questions.length} câu)`
                    : 'Thi theo từng chặng (có nghỉ 5s)'}
              </h4>
              <p className="text-xs text-[#5e4249] dark:text-[#ebc9cf] mt-1 leading-relaxed">
                {exam.questions.length} câu hỏi
                {!isPractice && ` · ${totalMinutes} phút`}
                {!isPractice && hasMultipleSections
                  ? effectiveContinuous
                    ? ' · 1 đồng hồ tổng xuyên suốt, tự do chuyển qua lại mọi câu/phần, không ngắt nghỉ 5 giây.'
                    : ' · Làm lần lượt từng phần với đồng hồ riêng và nghỉ 5 giây giữa các phần.'
                  : ''}
              </p>
            </div>

            {hasMultipleSections && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFullFlow('continuous')}
                  className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                    fullFlow === 'continuous'
                      ? 'border-crimson bg-white dark:bg-[#190c11] shadow-xs'
                      : 'border-[var(--line)] bg-white/60 dark:bg-[#190c11]/50 hover:border-crimson/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[#2a161b] dark:text-white">
                      Làm liền mạch ({totalMinutes}p · {exam.questions.length} câu)
                    </span>
                    {isVact && (
                      <span className="rounded-full bg-[#ffeff1] dark:bg-[#dc263e]/25 px-1.5 py-0.5 text-[10px] font-semibold text-crimson dark:text-[#fbbac3]">
                        Khuyên dùng
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#876870] dark:text-[#c49ba3]">
                    1 đồng hồ tổng, không nghỉ 5s, chuyển câu tự do.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setFullFlow('staged')}
                  className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                    fullFlow === 'staged'
                      ? 'border-crimson bg-white dark:bg-[#190c11] shadow-xs'
                      : 'border-[var(--line)] bg-white/60 dark:bg-[#190c11]/50 hover:border-crimson/40'
                  }`}
                >
                  <div className="text-xs font-bold text-[#2a161b] dark:text-white">
                    Thi theo từng chặng (có nghỉ 5s)
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#876870] dark:text-[#c49ba3]">
                    Đồng hồ riêng từng phần, nghỉ 5s khi chuyển phần.
                  </p>
                </button>
              </div>
            )}

            {hasMultipleSections && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5e4249] dark:text-[#f8d4da]">
                {sections.map((sec, idx) => (
                  <React.Fragment key={sec.id}>
                    <span className="rounded-full border border-[var(--line)] bg-white/95 dark:bg-[#190c11]/85 px-2.5 py-0.5 font-medium">
                      {sec.title}
                      {!isPractice && !effectiveContinuous ? ` (${sec.duration_minutes}p)` : ''}
                    </span>
                    {idx < sections.length - 1 && (
                      <span className="text-crimson">{effectiveContinuous ? '·' : '→'}</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={launchFullExam}
                className="btn btn-crimson flex-1 !py-2.5"
              >
                <Play className="w-4 h-4 fill-current" />
                {isPractice ? 'Bắt đầu Luyện tập' : 'Bắt đầu Thi thử'}
              </button>
              <button
                type="button"
                onClick={() => setOmikujiOpen(true)}
                className="btn btn-pill !py-2.5 !px-4 border-amber-300 bg-amber-50/90 text-amber-900 hover:bg-amber-100 font-semibold text-xs shrink-0"
              >
                🎋 Xin vía đỗ NV1
              </button>
            </div>
          </div>

          {/* Single Section Practice / Exam */}
          {sections.length > 1 && (
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#876870] dark:text-[#b88c95]">
                Hoặc chọn từng phần riêng lẻ
              </div>

              <div className="space-y-2.5">
                {sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onStartSection(exam, sec.id, selectedMode)}
                    className="lift-card w-full text-left rounded-2xl border border-[var(--line)] bg-white/85 dark:bg-[#241219]/65 hover:bg-[#fff5f6] dark:hover:bg-[#2e151e] p-4 transition-all flex items-center justify-between gap-3 group cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#2a161b] dark:text-[#fff2f4] group-hover:text-crimson transition-colors truncate">
                        {sec.title}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#876870] dark:text-[#c49ba3] mt-1 font-mono">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-crimson" />
                          {sec.questions.length} câu
                        </span>
                        {!isPractice && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-crimson" />
                            {sec.duration_minutes} phút
                          </span>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#876870] group-hover:text-crimson group-hover:translate-x-0.5 shrink-0 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {canTestMode && onStartTestMode && (
            <div className="rounded-2xl border border-indigo-300/80 dark:border-indigo-800/70 bg-indigo-50/75 dark:bg-indigo-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  🧪 Chế độ Test đề (QTV/Admin)
                </div>
                <p className="text-[11px] text-indigo-700/90 dark:text-indigo-300/90 mt-0.5">
                  Cô lập hoàn toàn: không lưu BXH, Phổ điểm hay cộng XP; có sẵn xem đáp án &amp; điền nhanh.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onStartTestMode({
                    ...exam,
                    continuous_mode: effectiveContinuous,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
              >
                🧪 Vào Test đề
              </button>
            </div>
          )}
        </div>
      </div>

      <OmikujiModal
        isOpen={omikujiOpen}
        onClose={() => setOmikujiOpen(false)}
        onProceedToExam={() => {
          setOmikujiOpen(false);
          launchFullExam();
        }}
      />
    </div>
  );
};
