import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Hash,
} from 'lucide-react';
import { MathText } from './MathText';
import type { Exam } from '../types/exam';
import {
  type TsaBankQuestion,
  TSA_DIFFICULTY_LABELS,
  TSA_QTYPE_LABELS,
  TSA_TOPIC_LABELS,
  formatBankAnswer,
  importQuestionsToBank,
  lookupQuestionsByIds,
} from '../lib/tsaMathBank';

const BANK_STORAGE_KEY = 'parabol_tsa_math_bank_v1';

interface StudentIdLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  exams: Exam[];
}

export const StudentIdLookupModal: React.FC<StudentIdLookupModalProps> = ({
  isOpen,
  onClose,
  exams,
}) => {
  const [query, setQuery] = useState('');
  const [bankItems, setBankItems] = useState<TsaBankQuestion[]>([]);
  const [showAnswers, setShowAnswers] = useState(true);
  const [result, setResult] = useState<ReturnType<typeof lookupQuestionsByIds> | null>(null);

  // Merge localStorage bank + /tsa-math-bank.json + any [ID: 123456] questions in published exams
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadAllSources = async () => {
      const mergedMap = new Map<number, TsaBankQuestion>();

      // 1. localStorage bank
      try {
        const raw = localStorage.getItem(BANK_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const q of parsed as TsaBankQuestion[]) {
              if (q?.id) mergedMap.set(q.id, q);
            }
          }
        }
      } catch {
        // ignore
      }

      // 2. /tsa-math-bank.json
      try {
        const res = await fetch('/tsa-math-bank.json', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            for (const q of data as TsaBankQuestion[]) {
              if (q?.id && !mergedMap.has(q.id)) mergedMap.set(q.id, q);
            }
          }
        }
      } catch {
        // ignore
      }

      // 3. Questions inside published exams that carry [ID: 123456] or q-123456
      for (const ex of exams) {
        const taggedQuestions = (ex.questions || []).filter(
          (q) => /\[ID:\s*\d{6}\]/.test(q.prompt) || /^q-\d{6}$/.test(q.id)
        );
        if (taggedQuestions.length === 0) continue;
        const normalizedExam: Exam = { ...ex, questions: taggedQuestions };
        const extracted = importQuestionsToBank(normalizedExam, [], ex.title);
        for (const item of extracted.added) {
          const match = item.prompt.match(/\[ID:\s*(\d{6})\]/) || ex.questions.find((q) => q.prompt.includes(item.prompt))?.id.match(/^q-(\d{6})$/);
          const explicitId = match ? Number(match[1]) : item.id;
          const cleanPrompt = item.prompt.replace(/\[ID:\s*\d{6}\]\s*/g, '').replace(/^\[(M[123])\]\s*/i, '');
          if (!mergedMap.has(explicitId)) {
            mergedMap.set(explicitId, { ...item, id: explicitId, prompt: cleanPrompt });
          }
        }
      }

      if (!cancelled) {
        setBankItems(Array.from(mergedMap.values()));
      }
    };

    void loadAllSources();
    return () => {
      cancelled = true;
    };
  }, [isOpen, exams]);

  const sampleIds = useMemo(() => bankItems.slice(0, 8).map((q) => q.id), [bankItems]);

  if (!isOpen) return null;

  const handleSearch = (customQuery?: string) => {
    const q = (customQuery ?? query).trim();
    if (!q) {
      setResult(null);
      return;
    }
    setResult(lookupQuestionsByIds(bankItems, q));
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-3xl border border-[var(--line)] bg-white dark:bg-[#1a0d12] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--line)] bg-[#fff8f9] dark:bg-[#231016]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-crimson/10 text-crimson flex items-center justify-center">
              <Hash className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#2a161b] dark:text-[#fff2f4]">
                Tra cứu câu hỏi theo ID 6 chữ số
              </h2>
              <p className="text-xs text-[#6f4b54] dark:text-[#d9b8bf]">
                Nhập mã ID 6 chữ số trên đề thi (vd: 100015, 284910) để xem đề bài, đáp án và lời giải chi tiết ({bankItems.length} câu sẵn sàng).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--line)] flex items-center justify-center hover:bg-[#ffe8ec] transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-5 border-b border-[var(--line)] space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Nhập 1 hoặc nhiều mã ID 6 chữ số (vd: 100001, 204512)..."
              className="flex-1 min-w-[220px] rounded-xl border border-[var(--line)] bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crimson/30"
              autoFocus
            />
            <button
              type="button"
              onClick={() => handleSearch()}
              className="btn btn-primary btn-sm px-4"
            >
              <Search className="w-4 h-4" />
              Tra cứu
            </button>
            <button
              type="button"
              onClick={() => setShowAnswers((v) => !v)}
              className="btn btn-outline btn-sm"
            >
              {showAnswers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {showAnswers ? 'Ẩn đáp án' : 'Hiện đáp án'}
            </button>
          </div>

          {sampleIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6f4b54] dark:text-[#d9b8bf]">
              <span>ID gợi ý:</span>
              {sampleIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    const s = String(id);
                    setQuery(s);
                    handleSearch(s);
                  }}
                  className="font-mono rounded-lg border border-[var(--line)] px-2 py-0.5 hover:bg-[#fff2f4] hover:text-crimson transition-colors"
                >
                  {id}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {!result && (
            <div className="text-center py-10 text-sm text-[#6f4b54] dark:text-[#d9b8bf]">
              {bankItems.length === 0
                ? 'Hiện chưa có câu hỏi nào gắn mã ID 6 chữ số trong kho.'
                : 'Nhập mã ID 6 chữ số vào ô phía trên và nhấn Tra cứu.'}
            </div>
          )}

          {result && result.notFound.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Không tìm thấy ID: {result.notFound.join(', ')}</span>
            </div>
          )}

          {result &&
            result.found.map((q) => (
              <div
                key={q.id}
                className="rounded-2xl border border-[var(--line)] bg-[#fffafb] dark:bg-[#14090d] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold rounded-lg bg-crimson text-white px-2.5 py-1">
                    ID: {q.id}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                    {q.section}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                    {TSA_TOPIC_LABELS[q.topic]}
                  </span>
                  <span className="rounded-full border border-[var(--line)] px-2.5 py-0.5 font-semibold">
                    {TSA_DIFFICULTY_LABELS[q.difficulty]}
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
                  <details open className="rounded-xl border border-[var(--line)] bg-white/80 dark:bg-[#1c0f14] p-3 text-xs">
                    <summary className="cursor-pointer font-bold text-[#2a161b] dark:text-[#fff2f4]">
                      Xem ngữ liệu cụm {q.group_id} {q.group_title ? `— ${q.group_title}` : ''}
                    </summary>
                    <div className="mt-2">
                      <MathText text={q.group_content} />
                    </div>
                  </details>
                )}

                <div className="text-sm leading-relaxed">
                  <MathText text={q.prompt} />
                </div>

                {q.images && q.images.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {q.images.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt={`Hình câu ${q.id}`}
                        className="max-h-60 rounded-xl border border-[var(--line)]"
                      />
                    ))}
                  </div>
                )}

                {q.options && q.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    {q.options.map((opt) => (
                      <div key={opt.id} className="rounded-xl border border-[var(--line)] p-2.5">
                        <strong>{opt.id}.</strong> <MathText text={opt.text} />
                      </div>
                    ))}
                  </div>
                )}

                {q.statements && q.statements.length > 0 && (
                  <div className="space-y-1.5 text-sm">
                    {q.statements.map((st) => (
                      <div key={st.id} className="rounded-xl border border-[var(--line)] p-2.5">
                        <strong>{st.id})</strong> <MathText text={st.text} />
                      </div>
                    ))}
                  </div>
                )}

                {q.wordBank && q.wordBank.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-[#6f4b54]">Thẻ kéo thả:</span>
                    {q.wordBank.map((w, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-[var(--line)] bg-white dark:bg-[#1c0f14] px-2.5 py-1 font-medium"
                      >
                        <MathText text={w} />
                      </span>
                    ))}
                  </div>
                )}

                {showAnswers && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30 p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Đáp án chuẩn:</strong>{' '}
                        <strong className="text-sm">{formatBankAnswer(q)}</strong>
                      </span>
                    </div>
                    {q.roundingNote && (
                      <div className="text-amber-700 dark:text-amber-300">
                        <strong>Lưu ý định dạng / bẫy:</strong> {q.roundingNote}
                      </div>
                    )}
                    {q.explanation && (
                      <div className="pt-1 border-t border-emerald-200/60 dark:border-emerald-800/60">
                        <strong>Lời giải chi tiết:</strong> <MathText text={q.explanation} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
