import { CheckCircle2, Edit3, Flag, RefreshCw } from 'lucide-react';
import React from 'react';
import {
  resolveQuestionReport,
  type QuestionReportRecord,
} from '../lib/reportService';

interface AdminReportsTabProps {
  reports: QuestionReportRecord[];
  loading: boolean;
  onRefresh: () => void;
  onOpenEditQuestion: (examId: string, questionId: string) => void;
}

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({
  reports,
  loading,
  onRefresh,
  onOpenEditQuestion,
}) => {
  const handleResolve = async (id: string) => {
    await resolveQuestionReport(id);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-medium text-[#2a161b] dark:text-white">
            🚩 Báo lỗi câu hỏi từ Thí sinh
          </h2>
          <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
            Kiểm tra nhanh câu hỏi bị báo lỗi và mở trình sửa đề ngay lập tức.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="btn btn-pill btn-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-crimson ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {reports.length === 0 ? (
        <div className="glass-card rounded-[24px] p-10 text-center space-y-2">
          <Flag className="w-7 h-7 text-[#876870]/60 mx-auto" />
          <p className="text-sm font-medium text-[#2a161b]">
            Chưa có báo lỗi nào được gửi lên.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => {
            const isPending = r.status === 'pending';
            return (
              <div
                key={r.id}
                className={`glass-card rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isPending ? 'border-crimson/35 bg-[#fff9fa]' : 'opacity-75'
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                        isPending
                          ? 'bg-rose-50 text-crimson border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isPending ? 'Chờ xử lý' : 'Đã xử lý'}
                    </span>
                    <span className="rounded-full bg-[#ffeff1] border border-crimson/20 px-2.5 py-0.5 text-[11px] font-semibold text-crimson">
                      Câu {r.question_number}
                    </span>
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      {r.reason}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-[#2a161b] truncate">
                    {r.exam_title}
                  </div>

                  {r.note && (
                    <p className="text-xs text-[#5e4249] bg-white rounded-xl border border-[var(--line)] px-3 py-2">
                      “{r.note}”
                    </p>
                  )}

                  <div className="text-[11px] text-[#876870]">
                    Người báo: {r.reporter_name || 'Thí sinh'} ·{' '}
                    {new Date(r.created_at).toLocaleString('vi-VN')}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenEditQuestion(r.exam_id, r.question_id)}
                    className="btn btn-pill btn-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-crimson" />
                    ✏️ Mở sửa câu này
                  </button>

                  {isPending && (
                    <button
                      type="button"
                      onClick={() => void handleResolve(r.id)}
                      className="btn btn-crimson btn-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ✅ Đã xử lý
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
