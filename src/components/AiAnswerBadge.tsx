import { Sparkles } from 'lucide-react';
import React from 'react';
import type { AnswerMeta } from '../types/exam';

export const DEFAULT_AI_ANSWER_BADGE = 'Đáp án & lời giải do AI biên soạn';

export function shouldShowAiAnswerBadge(meta?: AnswerMeta | null): boolean {
  if (!meta) return false;
  return meta.is_ai_answer === true || Boolean(meta.badge_label?.trim());
}

export const AiAnswerBadge: React.FC<{ meta?: AnswerMeta | null }> = ({ meta }) => {
  if (!shouldShowAiAnswerBadge(meta)) return null;
  const label = meta?.badge_label?.trim() || DEFAULT_AI_ANSWER_BADGE;

  return (
    <span
      className="inline-flex max-w-full items-center gap-1 rounded-full border border-violet-200/90 bg-violet-50/90 px-2 py-0.5 text-[10px] font-semibold leading-tight text-violet-800 dark:border-violet-700/70 dark:bg-violet-950/55 dark:text-violet-200"
      title={label}
    >
      <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
};
