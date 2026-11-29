import { KeyRound, Lock, Play, ShieldCheck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  markPersonalAccessCodeUsed,
  verifyExamAccessCode,
} from '../lib/accessCodeService';
import type { Exam } from '../types/exam';
import { getExamTypeMeta, normalizeExamType } from '../utils/examTypes';

interface ExamAccessLobbyModalProps {
  isOpen: boolean;
  /** When provided without verifiedCode, prompts for access code for this locked exam */
  lockedExam?: Exam | null;
  /** When already verified from HomePage bar, opens straight to Lobby confirmation */
  verifiedExam?: Exam | null;
  verifiedPersonalCode?: string;
  exams: Exam[];
  studentName: string;
  studentEmail?: string | null;
  userId?: string | null;
  canBypassCode?: boolean;
  onClose: () => void;
  onStartExam: (exam: Exam) => void;
  onTestBypass?: (exam: Exam) => void;
}

export const ExamAccessLobbyModal: React.FC<ExamAccessLobbyModalProps> = ({
  isOpen,
  lockedExam = null,
  verifiedExam = null,
  verifiedPersonalCode,
  exams,
  studentName,
  studentEmail,
  userId,
  canBypassCode = false,
  onClose,
  onStartExam,
  onTestBypass,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lobbyExam, setLobbyExam] = useState<Exam | null>(verifiedExam);
  const [personalCode, setPersonalCode] = useState<string | undefined>(
    verifiedPersonalCode
  );
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCodeInput('');
    setErrorMsg(null);
    setLobbyExam(verifiedExam);
    setPersonalCode(verifiedPersonalCode);
  }, [isOpen, verifiedExam, verifiedPersonalCode, lockedExam]);

  if (!isOpen) return null;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setChecking(true);
    try {
      const res = await verifyExamAccessCode({
        rawCode: codeInput,
        exams,
        userId,
        expectedExamId: lockedExam?.id,
      });
      if (!res.ok || !res.exam) {
        setErrorMsg(res.errorMessage || 'Mã dự thi không hợp lệ, vui lòng kiểm tra lại');
        return;
      }
      if (res.personalCode) {
        await markPersonalAccessCodeUsed({ code: res.personalCode, userId });
      }
      onClose();
      onStartExam(res.exam);
    } finally {
      setChecking(false);
    }
  };

  const handleConfirmStart = async () => {
    if (!lobbyExam) return;
    setStarting(true);
    try {
      if (personalCode) {
        await markPersonalAccessCodeUsed({ code: personalCode, userId });
      }
      onClose();
      onStartExam(lobbyExam);
    } finally {
      setStarting(false);
    }
  };

  const typeMeta = lobbyExam
    ? getExamTypeMeta(normalizeExamType(lobbyExam.exam_type))
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/45 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-[26px] border border-[var(--line)] bg-white/95 dark:bg-[#1b0d13]/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--line)] bg-[#fff6f7]/80 dark:bg-[#241219]/75">
          <div className="flex items-center gap-2">
            {lobbyExam ? (
              <ShieldCheck className="w-5 h-5 text-crimson" />
            ) : (
              <Lock className="w-5 h-5 text-crimson" />
            )}
            <h3 className="text-base font-semibold text-[#2a161b] dark:text-[#fff2f4]">
              {lobbyExam
                ? 'Xác nhận thông tin thí sinh & Phòng chờ ca thi'
                : 'Nhập Mã dự thi để mở khóa'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {!lobbyExam ? (
            <form onSubmit={handleVerify} className="space-y-4">
              {lockedExam && (
                <div className="rounded-2xl border border-[var(--line)] bg-[#fff9fa] p-3.5 text-xs space-y-1">
                  <div className="font-bold text-[#2a161b]">{lockedExam.title}</div>
                  <div className="text-[#876870]">
                    {lockedExam.questions.length} câu · {lockedExam.duration_minutes} phút · 🔒 Ca thi có mã
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#5e4249] mb-1.5">
                  Mã dự thi / Mã ca thi
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#876870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase());
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="VD: TSA2026-CA1"
                    autoFocus
                    className="w-full rounded-full border border-[var(--line)] bg-white pl-10 pr-4 py-2.5 text-sm font-mono font-bold uppercase tracking-wider text-[#2a161b] focus:border-crimson focus:outline-none"
                  />
                </div>
                {errorMsg && (
                  <p className="mt-2 text-xs font-semibold text-rose-600">{errorMsg}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {canBypassCode && lockedExam && onTestBypass && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onTestBypass(lockedExam);
                    }}
                    className="btn btn-pill btn-sm border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 mr-auto"
                  >
                    🧪 Test đề (Bỏ qua mã)
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-pill btn-sm"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={checking || !codeInput.trim()}
                  className="btn btn-crimson btn-sm disabled:opacity-60"
                >
                  {checking ? 'Đang kiểm tra...' : 'Xác nhận mã & Vào thi'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#dc263e]/25 bg-[#fff6f7]/90 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-crimson">
                    Thông tin thí sinh
                  </span>
                  {typeMeta && (
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}>
                      {typeMeta.shortLabel}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#2a161b]">
                  <div>
                    <span className="text-[#876870]">Họ tên: </span>
                    <strong>{studentName}</strong>
                  </div>
                  {studentEmail && (
                    <div className="truncate">
                      <span className="text-[#876870]">Email: </span>
                      <strong className="font-mono">{studentEmail}</strong>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--line)] bg-white p-4 space-y-2 text-xs">
                <div className="text-sm font-bold text-[#2a161b]">{lobbyExam.title}</div>
                <div className="flex flex-wrap gap-3 text-[#5e4249] font-mono">
                  <span>Số câu: <strong>{lobbyExam.questions.length}</strong></span>
                  <span>Thời gian: <strong>{lobbyExam.duration_minutes} phút</strong></span>
                </div>
                <div className="pt-2 border-t border-[var(--line)] text-[11px] text-amber-800 bg-amber-50/75 rounded-xl p-2.5 leading-relaxed">
                  ⚠️ <strong>Lưu ý giám sát nghiêm túc:</strong> Hệ thống kích hoạt giám sát 5 lớp (toàn màn hình, chống chuyển tab, chống sao chép). Vượt quá 3 lần vi phạm sẽ tự động khóa và nộp bài.
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-pill btn-sm"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleConfirmStart()}
                  className="btn btn-crimson flex-1 !py-2.5"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {starting ? 'Đang vào phòng...' : 'Bắt đầu làm bài'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
