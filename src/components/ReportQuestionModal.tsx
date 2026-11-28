import { Flag, Send, X } from 'lucide-react';
import React, { useState } from 'react';
import { submitQuestionReport } from '../lib/reportService';

interface ReportQuestionModalProps {
  target: {
    examId: string;
    examTitle: string;
    questionId: string;
    questionNumber: number;
  } | null;
  userId?: string | null;
  reporterName?: string | null;
  onClose: () => void;
  onSuccess?: () => void;
}

const REPORT_REASONS = [
  'Sai đáp án',
  'Lỗi công thức LaTeX',
  'Ảnh cắt thiếu/mờ',
  'Lỗi chính tả',
  'Khác',
];

export const ReportQuestionModal: React.FC<ReportQuestionModalProps> = ({
  target,
  userId,
  reporterName,
  onClose,
  onSuccess,
}) => {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await submitQuestionReport({
      examId: target.examId,
      examTitle: target.examTitle,
      questionId: target.questionId,
      questionNumber: target.questionNumber,
      userId,
      reporterName,
      reason,
      note,
    });
    setSubmitting(false);
    setNote('');
    onSuccess?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#261118]/45 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-[24px] border border-[var(--line)] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--line)] bg-[#fff6f7]">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-crimson" />
            <h3 className="text-sm font-bold text-[#2a161b]">
              Báo lỗi Câu {target.questionNumber}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#876870] hover:text-crimson cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#5e4249]">
              Chọn lý do báo lỗi
            </label>
            <div className="flex flex-wrap gap-2">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                    reason === r
                      ? 'bg-crimson text-white border-crimson'
                      : 'bg-[#fff9fa] text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5e4249] mb-1.5">
              Ghi chú ngắn (tùy chọn)
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mô tả nhanh lỗi bạn phát hiện (VD: Đáp án đúng phải là B do...)"
              className="w-full rounded-2xl border border-[var(--line)] p-3 text-xs text-[#2a161b] focus:border-crimson focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn btn-pill btn-sm">
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-crimson btn-sm"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Đang gửi...' : 'Gửi báo lỗi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
