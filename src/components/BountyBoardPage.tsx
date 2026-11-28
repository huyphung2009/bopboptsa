import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Check,
  Clock,
  EyeOff,
  FileText,
  Flame,
  MessageSquare,
  Pin,
  Plus,
  Skull,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchBountyModerationLists,
  fetchPendingBountySolutions,
  moderateBountySolution,
  setBountyQuestionModerationStatus,
  toggleBountyPinQuestion,
  type BountyQuestionItem,
  type BountySolutionRecord,
} from '../lib/bountyService';
import type { UserProfile } from '../lib/profileService';
import type { Exam, Question } from '../types/exam';
import { BountyDetailModal } from './BountyDetailModal';
import { MathText } from './MathText';

interface BountyBoardPageProps {
  exams: Exam[];
  user: SupabaseUser | null;
  profile: UserProfile | null;
  isAdmin?: boolean;
  isSuperAdmin: boolean;
  onBackHome: () => void;
  onRequireAuth: (notice: string) => void;
}

type SectionFilter =
  | 'ALL'
  | 'Tư duy Toán học'
  | 'Tư duy Đọc hiểu'
  | 'Tư duy Khoa học';

type AdminModerationTab = 'approved' | 'pending_questions' | 'pending_solutions';

const SECTION_FILTERS: SectionFilter[] = [
  'ALL',
  'Tư duy Toán học',
  'Tư duy Đọc hiểu',
  'Tư duy Khoa học',
];

export const BountyBoardPage: React.FC<BountyBoardPageProps> = ({
  exams,
  user,
  profile,
  isAdmin = false,
  isSuperAdmin,
  onBackHome,
  onRequireAuth,
}) => {
  const canModerate = isAdmin || isSuperAdmin;
  const [adminTab, setAdminTab] = useState<AdminModerationTab>('approved');
  const [approvedItems, setApprovedItems] = useState<BountyQuestionItem[]>([]);
  const [pendingItems, setPendingItems] = useState<BountyQuestionItem[]>([]);
  const [pendingSolutions, setPendingSolutions] = useState<BountySolutionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('ALL');
  const [selectedItem, setSelectedItem] = useState<BountyQuestionItem | null>(null);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);

  const loadBounties = useCallback(async () => {
    setLoading(true);
    const [modLists, pendingSols] = await Promise.all([
      fetchBountyModerationLists(exams),
      canModerate ? fetchPendingBountySolutions() : Promise.resolve([]),
    ]);
    setApprovedItems(modLists.approvedItems);
    setPendingItems(modLists.pendingItems);
    setPendingSolutions(pendingSols);
    setLoading(false);
  }, [exams, canModerate]);

  useEffect(() => {
    void loadBounties();
  }, [loadBounties]);

  const questionLookup = useMemo(() => {
    const map = new Map<string, { examTitle: string; question: Question }>();
    for (const ex of exams) {
      for (const q of ex.questions) {
        map.set(q.id, { examTitle: ex.title, question: q });
      }
    }
    return map;
  }, [exams]);

  const activeQuestionList =
    canModerate && adminTab === 'pending_questions' ? pendingItems : approvedItems;

  const filteredItems = useMemo(() => {
    if (sectionFilter === 'ALL') return activeQuestionList;
    return activeQuestionList.filter((item) =>
      item.question.section.toLowerCase().includes(sectionFilter.toLowerCase())
    );
  }, [activeQuestionList, sectionFilter]);

  return (
    <div className="min-h-screen bg-[#fffafb] text-[#2a161b]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="btn btn-pill btn-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-crimson" />
            Quay lại Trang chủ
          </button>

          <div className="flex items-center gap-2">
            {canModerate && (
              <button
                type="button"
                onClick={() => setPinPickerOpen(true)}
                className="btn btn-crimson btn-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Ghim câu khó thủ công
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Wanted Board Banner */}
        <section className="rounded-[28px] border-2 border-crimson/25 bg-gradient-to-br from-[#fff5f6] via-white to-[#ffeff1] p-6 sm:p-8 shadow-[0_24px_60px_-28px_rgba(220,38,62,0.3)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-crimson text-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest">
                <Skull className="w-3.5 h-3.5" />
                LỆNH TRUY NÃ CÂU KHÓ · COMMUNITY BOUNTY
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2a161b]">
                Bảng Truy Nã Câu Hỏi Tỷ Lệ Sai Cao (&ge; 70%)
              </h1>
              <p className="text-sm text-[#5e4249] leading-relaxed">
                Tuyển chọn các câu hỏi khó đã qua kiểm duyệt khiến trên 70% thí sinh gục ngã. Đóng góp lời giải súc tích kèm công thức KaTeX để nhận{' '}
                <strong className="text-crimson">+200 XP &amp; Danh hiệu Thợ Săn Câu Khó</strong> sau khi QTV duyệt!
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="rounded-2xl border border-crimson/20 bg-white px-5 py-3 text-center shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#876870]">
                  Đang truy nã
                </div>
                <div className="text-2xl font-bold font-mono text-crimson mt-0.5">
                  {approvedItems.length} câu
                </div>
              </div>
            </div>
          </div>

          {/* Admin / Super Admin Moderation Tabs */}
          {canModerate && (
            <div className="mt-6 flex flex-wrap gap-2 border-b border-crimson/15 pb-4">
              <button
                type="button"
                onClick={() => setAdminTab('approved')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold border transition-all cursor-pointer ${
                  adminTab === 'approved'
                    ? 'bg-crimson text-white border-crimson shadow-xs'
                    : 'bg-white text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                🔥 Đang công khai ({approvedItems.length})
              </button>

              <button
                type="button"
                onClick={() => setAdminTab('pending_questions')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold border transition-all cursor-pointer ${
                  adminTab === 'pending_questions'
                    ? 'bg-crimson text-white border-crimson shadow-xs'
                    : 'bg-white text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                ⏳ Chờ duyệt ({pendingItems.length})
              </button>

              <button
                type="button"
                onClick={() => setAdminTab('pending_solutions')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold border transition-all cursor-pointer ${
                  adminTab === 'pending_solutions'
                    ? 'bg-crimson text-white border-crimson shadow-xs'
                    : 'bg-white text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                📝 Duyệt lời giải ({pendingSolutions.length})
              </button>
            </div>
          )}

          {/* Section Filter Pills (for question tabs) */}
          {adminTab !== 'pending_solutions' && (
            <div className="mt-5 flex flex-wrap gap-2">
              {SECTION_FILTERS.map((sec) => {
                const active = sectionFilter === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSectionFilter(sec)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? 'bg-crimson text-white border-crimson shadow-xs'
                        : 'bg-white text-[#5e4249] border-[var(--line)] hover:border-crimson/40 hover:text-crimson'
                    }`}
                  >
                    {sec === 'ALL' ? 'Tất cả phần thi' : sec}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Tab 3 (Admin): Pending Community Solutions */}
        {canModerate && adminTab === 'pending_solutions' ? (
          pendingSolutions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--line)] bg-white p-12 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-crimson mx-auto" />
              <h3 className="text-base font-bold text-[#2a161b]">
                Không có lời giải nào đang chờ duyệt
              </h3>
              <p className="text-xs text-[#876870]">
                Các lời giải thí sinh gửi lên sẽ xuất hiện tại đây để QTV kiểm tra trước khi công khai.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingSolutions.map((sol) => {
                const qInfo = questionLookup.get(sol.question_id);
                return (
                  <div
                    key={sol.id}
                    className="rounded-[24px] border-2 border-amber-300/70 bg-white p-5 sm:p-6 space-y-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-crimson">
                          {qInfo?.examTitle || 'Đề thi Parabol'}
                        </div>
                        <div className="text-xs text-[#876870]">
                          Tác giả: <strong className="text-[#2a161b]">{sol.author_name}</strong> ·{' '}
                          {new Date(sol.created_at).toLocaleString('vi-VN')}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateBountySolution({
                              solution: sol,
                              action: 'approve',
                            });
                            await loadBounties();
                          }}
                          className="btn btn-crimson btn-sm"
                        >
                          <Check className="w-3.5 h-3.5" />
                          ✅ Duyệt &amp; Cộng +200 XP
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateBountySolution({
                              solution: sol,
                              action: 'reject',
                            });
                            await loadBounties();
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          ✕ Từ chối
                        </button>
                      </div>
                    </div>

                    {qInfo && (
                      <div className="rounded-2xl bg-[#fff9fa] border border-[var(--line)] p-3.5 text-xs text-[#5e4249]">
                        <div className="font-bold text-crimson uppercase tracking-wider mb-1">
                          Đề câu hỏi
                        </div>
                        <MathText text={qInfo.question.prompt} />
                      </div>
                    )}

                    <div className="rounded-2xl bg-amber-50/50 border border-amber-200 p-4 text-sm text-[#2a161b]">
                      <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-1">
                        Lời giải KaTeX thí sinh gửi
                      </div>
                      <MathText text={sol.content} />
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : loading ? (
          <div className="py-16 text-center text-sm text-[#876870]">
            Đang quét dữ liệu truy nã câu khó...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--line)] bg-white p-12 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-crimson mx-auto" />
            <h3 className="text-base font-bold text-[#2a161b]">
              {adminTab === 'pending_questions'
                ? 'Không có câu hỏi nào đang chờ duyệt'
                : 'Chưa có câu hỏi nào được công khai trên Bảng Truy Nã'}
            </h3>
            <p className="text-xs text-[#876870] max-w-md mx-auto">
              Các câu hỏi có tỷ lệ sai &ge; 70% cần được Super Admin / QTV duyệt trước khi hiển thị cho thí sinh.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredItems.map((item) => {
              const isRankS = item.wrongRate >= 80;
              return (
                <article
                  key={item.question.id}
                  onClick={() => setSelectedItem(item)}
                  className="group rounded-[24px] border-2 border-crimson/20 bg-white hover:border-crimson/55 hover:shadow-[0_20px_45px_-20px_rgba(220,38,62,0.3)] transition-all p-5 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-crimson/20">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                          isRankS
                            ? 'bg-crimson text-white'
                            : 'bg-[#ffeff1] text-crimson border border-crimson/25'
                        }`}
                      >
                        {isRankS ? (
                          <>
                            <Skull className="w-3.5 h-3.5" />
                            ☠️ Truy nã cấp S · {item.wrongRate}% sai
                          </>
                        ) : (
                          <>
                            <Flame className="w-3.5 h-3.5" />
                            🔥 {item.wrongRate}% thí sinh gục ngã
                          </>
                        )}
                      </span>

                      <span className="rounded-full bg-[#fff5f6] border border-[var(--line)] px-2.5 py-0.5 text-[11px] font-medium text-[#5e4249]">
                        {item.question.section}
                      </span>
                    </div>

                    <div className="text-[11px] font-medium text-[#876870] truncate">
                      Đề: {item.examTitle}
                    </div>

                    <div className="text-sm text-[#2a161b] leading-relaxed line-clamp-4">
                      <MathText text={item.question.prompt} />
                    </div>
                  </div>

                  {/* Moderation Actions or Student Footer */}
                  <div className="pt-3 border-t border-[var(--line)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-1 text-[11px]">
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                        +200 XP &amp; Thợ Săn Câu Khó
                      </span>

                      <span className="inline-flex items-center gap-1.5 font-semibold text-crimson group-hover:underline">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {item.solutionsCount} lời giải cộng đồng
                      </span>
                    </div>

                    {canModerate && (
                      <div
                        className="flex flex-wrap items-center gap-2 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {adminTab === 'pending_questions' ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await setBountyQuestionModerationStatus({
                                  questionId: item.question.id,
                                  examId: item.examId,
                                  status: 'approved',
                                });
                                await loadBounties();
                              }}
                              className="btn btn-crimson btn-sm flex-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              ✅ Duyệt cho lên
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await setBountyQuestionModerationStatus({
                                  questionId: item.question.id,
                                  examId: item.examId,
                                  status: 'hidden',
                                });
                                await loadBounties();
                              }}
                              className="btn btn-pill btn-sm"
                            >
                              <X className="w-3.5 h-3.5" />
                              ✕ Bỏ qua
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await setBountyQuestionModerationStatus({
                                questionId: item.question.id,
                                examId: item.examId,
                                status: 'hidden',
                              });
                              await loadBounties();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                            Gỡ khỏi bảng
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Detail & Community Solutions Modal */}
      <BountyDetailModal
        item={selectedItem}
        user={user}
        profile={profile}
        isSuperAdmin={canModerate}
        onClose={() => setSelectedItem(null)}
        onRequireAuth={onRequireAuth}
        onSolutionChanged={() => void loadBounties()}
      />

      {/* Super Admin / QTV Manual Pin Picker */}
      {canModerate && pinPickerOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-[#261118]/45 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinPickerOpen(false);
          }}
        >
          <div className="w-full max-w-2xl rounded-[26px] border border-[var(--line)] bg-white shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--line)] bg-[#fff5f6]">
              <h3 className="text-base font-bold text-[#2a161b]">
                Ghim câu hỏi lên Bảng Truy Nã (QTV)
              </h3>
              <button
                type="button"
                onClick={() => setPinPickerOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-[#876870] hover:text-crimson cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              {exams.map((ex) => (
                <div key={ex.id} className="space-y-2">
                  <div className="text-xs font-bold text-crimson uppercase tracking-wider">
                    {ex.title}
                  </div>
                  {ex.questions.slice(0, 10).map((q, idx) => {
                    const pinned = approvedItems.some(
                      (it) => it.question.id === q.id && it.isPinned
                    );
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-[var(--line)] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs text-[#2a161b] line-clamp-2 flex-1">
                          <span className="font-bold mr-1">Câu {idx + 1}:</span>
                          {q.prompt}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleBountyPinQuestion({
                              questionId: q.id,
                              examId: ex.id,
                              pinned: !pinned,
                            });
                            await loadBounties();
                          }}
                          className={`btn btn-sm shrink-0 ${
                            pinned ? 'btn-crimson' : 'btn-pill'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                          {pinned ? 'Bỏ ghim' : 'Ghim truy nã'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
