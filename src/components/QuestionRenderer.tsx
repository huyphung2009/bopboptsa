import { Check, CheckCircle2, GripVertical, X, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import type { Question, UserAnswerValue } from '../types/exam';
import { ExamImageGallery } from './ExamImageGallery';
import { MathText } from './MathText';
import { stripQuestionDisplayTags } from '../lib/tsaMathBank';

interface QuestionRendererProps {
  question: Question;
  answer: UserAnswerValue | undefined;
  onChange?: (value: UserAnswerValue) => void;
  readOnly?: boolean;
  hideImages?: boolean;
  eliminatedOptions?: string[];
  onToggleEliminate?: (optionId: string) => void;
}

function stripOptionPrefix(text: string): string {
  return text.replace(/^[A-D]\.\s*/, '').trim();
}

export const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  question,
  answer,
  onChange,
  readOnly = false,
  hideImages = false,
  eliminatedOptions = [],
  onToggleEliminate,
}) => {
  const [selectedBankWord, setSelectedBankWord] = useState<string | null>(null);

  // 1. Trắc nghiệm 1 đáp án
  if (question.type === 'single_choice') {
    const selected = typeof answer === 'string' ? answer : '';
    return (
      <div className="space-y-5">
        <div className="text-[#2a161b] dark:text-[#fff2f4] leading-relaxed font-medium">
          <MathText text={stripQuestionDisplayTags(question.prompt)} />
        </div>
        {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}

        <div className="space-y-2.5">
          {(question.options ?? []).map((opt) => {
            const isSelected = selected === opt.id;
            const isCorrect = opt.id === question.correctOption;
            const isEliminated = !readOnly && eliminatedOptions.includes(opt.id);

            let cardStyle =
              'border-[var(--line)] bg-white/90 dark:bg-[#1d0f15]/80 hover:border-[#ef6c7e] dark:hover:border-[#ef6c7e]/60 hover:bg-[#fff5f6]/75 dark:hover:bg-[#2a141c]/80';
            if (readOnly) {
              if (isCorrect) {
                cardStyle =
                  'border-emerald-500/80 bg-emerald-50/75 dark:bg-emerald-950/35';
              } else if (isSelected && !isCorrect) {
                cardStyle = 'border-rose-500/80 bg-rose-50/75 dark:bg-rose-950/35';
              } else {
                cardStyle =
                  'border-[var(--line)] bg-[#fff9fa]/50 dark:bg-[#1b0d13]/40 opacity-75';
              }
            } else if (isSelected) {
              cardStyle =
                'border-crimson bg-[#ffeff1]/80 dark:bg-[#dc263e]/20 ring-1 ring-crimson/35 shadow-[0_10px_24px_-16px_rgba(220,38,62,0.4)]';
            }

            return (
              <div key={opt.id} className="relative group">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onChange?.(opt.id)}
                  onContextMenu={(e) => {
                    if (readOnly || !onToggleEliminate) return;
                    e.preventDefault();
                    onToggleEliminate(opt.id);
                  }}
                  className={`w-full text-left rounded-2xl border p-3.5 pr-10 transition-all flex items-start gap-3 ${
                    readOnly ? '' : 'cursor-pointer'
                  } ${cardStyle} ${isEliminated ? 'opacity-45 line-through' : ''}`}
                >
                  <span
                    className={`shrink-0 w-7 h-7 rounded-xl text-xs font-mono font-bold flex items-center justify-center border transition-colors ${
                      isSelected
                        ? 'bg-crimson text-white border-crimson'
                        : 'bg-[#fff5f6] dark:bg-[#2a141c] text-[#5e4249] dark:text-[#fbbac3] border-[var(--line)]'
                    }`}
                  >
                    {opt.id}
                  </span>
                  <span className="flex-1 text-sm sm:text-[15px] text-[#2a161b] dark:text-[#fff2f4] pt-0.5 leading-relaxed">
                    <MathText text={stripOptionPrefix(opt.text)} />
                  </span>
                  {readOnly && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  )}
                  {readOnly && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                  )}
                </button>
                {!readOnly && onToggleEliminate && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleEliminate(opt.id);
                    }}
                    title={isEliminated ? 'Bỏ gạch loại trừ' : 'Gạch loại trừ đáp án'}
                    aria-label="Gạch loại trừ đáp án"
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isEliminated
                        ? 'bg-rose-100 text-crimson opacity-100'
                        : 'text-[#876870]/60 opacity-60 sm:opacity-0 group-hover:opacity-100 hover:bg-[#ffeff1] hover:text-crimson'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 1b. Trắc nghiệm nhiều đáp án (Checkbox)
  if (question.type === 'multiple_choice_multi') {
    const selectedIds = Array.isArray(answer)
      ? answer.map((s) => String(s).trim().toUpperCase())
      : [];
    const expectedIds = (question.correctAnswers ?? []).map((s) =>
      s.trim().toUpperCase()
    );

    const toggleOption = (optId: string) => {
      if (readOnly) return;
      const upper = optId.trim().toUpperCase();
      const next = selectedIds.includes(upper)
        ? selectedIds.filter((id) => id !== upper)
        : [...selectedIds, upper];
      onChange?.(next);
    };

    return (
      <div className="space-y-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffeff1] dark:bg-[#2e151e] border border-crimson/25 px-3 py-1 text-[11px] font-semibold text-crimson dark:text-[#fbbac3] mb-2.5">
            ☑ Chọn nhiều đáp án đúng
          </span>
          <div className="text-[#2a161b] dark:text-[#fff2f4] leading-relaxed font-medium">
            <MathText text={stripQuestionDisplayTags(question.prompt)} />
          </div>
          {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}
        </div>

        <div className="space-y-2.5">
          {(question.options ?? []).map((opt) => {
            const upperId = opt.id.trim().toUpperCase();
            const isSelected = selectedIds.includes(upperId);
            const isCorrect = expectedIds.includes(upperId);
            const isEliminated = !readOnly && eliminatedOptions.includes(opt.id);

            let cardStyle =
              'border-[var(--line)] bg-white/90 dark:bg-[#1d0f15]/80 hover:border-[#ef6c7e] dark:hover:border-[#ef6c7e]/60 hover:bg-[#fff5f6]/75 dark:hover:bg-[#2a141c]/80';

            if (readOnly) {
              if (isSelected && isCorrect) {
                cardStyle =
                  'border-emerald-500/80 bg-emerald-50/75 dark:bg-emerald-950/35';
              } else if (isSelected && !isCorrect) {
                cardStyle = 'border-rose-500/80 bg-rose-50/75 dark:bg-rose-950/35';
              } else if (!isSelected && isCorrect) {
                cardStyle =
                  'border-dashed border-2 border-amber-500/90 bg-amber-50/70 dark:bg-amber-950/30';
              } else {
                cardStyle =
                  'border-[var(--line)] bg-[#fff9fa]/50 dark:bg-[#1b0d13]/40 opacity-75';
              }
            } else if (isSelected) {
              cardStyle =
                'border-crimson bg-[#ffeff1]/80 dark:bg-[#dc263e]/20 ring-1 ring-crimson/35 shadow-[0_10px_24px_-16px_rgba(220,38,62,0.4)]';
            }

            return (
              <div key={opt.id} className="relative group">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => toggleOption(opt.id)}
                  onContextMenu={(e) => {
                    if (readOnly || !onToggleEliminate) return;
                    e.preventDefault();
                    onToggleEliminate(opt.id);
                  }}
                  className={`w-full text-left rounded-2xl border p-3.5 pr-10 transition-all flex items-start gap-3 ${
                    readOnly ? '' : 'cursor-pointer'
                  } ${cardStyle} ${isEliminated ? 'opacity-45 line-through' : ''}`}
                >
                  <span
                    className={`shrink-0 w-6 h-6 mt-0.5 rounded-md border flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-crimson text-white border-crimson'
                        : 'bg-white dark:bg-[#2a141c] border-[var(--line)]'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold text-crimson pt-1">
                    {opt.id}.
                  </span>
                  <span className="flex-1 text-sm sm:text-[15px] text-[#2a161b] dark:text-[#fff2f4] pt-0.5 leading-relaxed">
                    <MathText text={stripOptionPrefix(opt.text)} />
                  </span>
                  {readOnly && isSelected && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  )}
                  {readOnly && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                  )}
                  {readOnly && !isSelected && isCorrect && (
                    <span className="shrink-0 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800 mt-0.5">
                      Bỏ sót
                    </span>
                  )}
                </button>
                {!readOnly && onToggleEliminate && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleEliminate(opt.id);
                    }}
                    title={isEliminated ? 'Bỏ gạch loại trừ' : 'Gạch loại trừ đáp án'}
                    aria-label="Gạch loại trừ đáp án"
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isEliminated
                        ? 'bg-rose-100 text-crimson opacity-100'
                        : 'text-[#876870]/60 opacity-60 sm:opacity-0 group-hover:opacity-100 hover:bg-[#ffeff1] hover:text-crimson'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. Đúng/Sai nhiều ý
  if (question.type === 'true_false') {
    const userMap =
      answer && typeof answer === 'object' ? (answer as Record<string, boolean | null>) : {};

    const toggleStatement = (stmtId: string, val: boolean) => {
      if (readOnly) return;
      onChange?.({
        ...userMap,
        [stmtId]: val,
      });
    };

    return (
      <div className="space-y-5">
        <div className="text-[#2a161b] dark:text-[#fff2f4] leading-relaxed font-medium">
          <MathText text={stripQuestionDisplayTags(question.prompt)} />
        </div>
        {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}

        <div className="rounded-2xl border border-[var(--line)] overflow-hidden bg-white/90 dark:bg-[#1d0f15]/80">
          <div className="grid grid-cols-[1fr_72px_72px] bg-[#fff5f6] dark:bg-[#241219] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3] border-b border-[var(--line)]">
            <span>Mệnh đề</span>
            <span className="text-center">Đúng</span>
            <span className="text-center">Sai</span>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {(question.statements ?? []).map((stmt, idx) => {
              const chosen = userMap[stmt.id];
              const letter = String.fromCharCode(97 + idx);
              const isRowCorrect = readOnly && chosen === stmt.correct;

              return (
                <div
                  key={stmt.id}
                  className={`grid grid-cols-[1fr_72px_72px] items-center px-4 py-3 gap-2 ${
                    readOnly
                      ? isRowCorrect
                        ? 'bg-emerald-50/55 dark:bg-emerald-950/20'
                        : 'bg-rose-50/45 dark:bg-rose-950/20'
                      : 'hover:bg-[#fff5f6]/60 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="text-sm sm:text-[15px] text-[#2a161b] dark:text-[#fff2f4] pr-2 leading-relaxed">
                    <span className="font-mono font-semibold text-crimson dark:text-[#ef6c7e] mr-1.5">
                      {letter})
                    </span>
                    <MathText text={stmt.text} />
                    {readOnly && (
                      <div className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Đáp án: {stmt.correct ? 'Đúng' : 'Sai'}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-center" role="radiogroup" aria-label={`Mệnh đề ${letter}`}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={chosen === true}
                      disabled={readOnly}
                      onClick={() => toggleStatement(stmt.id, true)}
                      className={`w-14 py-1.5 rounded-full text-xs font-semibold border transition-colors focus-visible:ring-2 focus-visible:ring-crimson ${
                        readOnly ? '' : 'cursor-pointer'
                      } ${
                        chosen === true
                          ? 'bg-crimson text-white border-crimson shadow-xs'
                          : 'bg-white dark:bg-[#190c11] text-[#5e4249] dark:text-[#ebc9cf] border-[var(--line)] hover:border-crimson/60'
                      }`}
                    >
                      Đúng
                    </button>
                  </div>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={chosen === false}
                      disabled={readOnly}
                      onClick={() => toggleStatement(stmt.id, false)}
                      className={`w-14 py-1.5 rounded-full text-xs font-semibold border transition-colors focus-visible:ring-2 focus-visible:ring-crimson ${
                        readOnly ? '' : 'cursor-pointer'
                      } ${
                        chosen === false
                          ? 'bg-wine dark:bg-[#dc263e]/40 text-white border-wine dark:border-[#ef6c7e] shadow-xs'
                          : 'bg-white dark:bg-[#190c11] text-[#5e4249] dark:text-[#ebc9cf] border-[var(--line)] hover:border-crimson/60'
                      }`}
                    >
                      Sai
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 3. Kéo thả / Chọn từ điền chỗ trống
  if (question.type === 'drag_drop') {
    const userMap =
      answer && typeof answer === 'object' ? (answer as Record<string, string>) : {};
    const blanks = question.blanks ?? [];
    const wordBank = question.wordBank ?? [];

    const wordBankCounts = wordBank.reduce<Record<string, number>>((acc, w) => {
      acc[w] = (acc[w] || 0) + 1;
      return acc;
    }, {});

    const usedWordCounts = Object.values(userMap).reduce<Record<string, number>>((acc, w) => {
      if (w) acc[w] = (acc[w] || 0) + 1;
      return acc;
    }, {});

    const setBlankWord = (blankId: string, word: string) => {
      if (readOnly) return;
      const next = { ...userMap };
      const maxAllowed = wordBankCounts[word] ?? 1;
      if (maxAllowed <= 1) {
        for (const key of Object.keys(next)) {
          if (next[key] === word) {
            delete next[key];
          }
        }
      }
      next[blankId] = word;
      onChange?.(next);
      setSelectedBankWord(null);
    };

    const clearBlank = (blankId: string) => {
      if (readOnly) return;
      const next = { ...userMap };
      delete next[blankId];
      onChange?.(next);
    };

    const cleanPrompt = stripQuestionDisplayTags(question.prompt);
    const isTrueFalseBank =
      wordBank.length === 2 &&
      new Set(wordBank.map((w) => w.trim().toLowerCase())).has('đúng') &&
      new Set(wordBank.map((w) => w.trim().toLowerCase())).has('sai');

    const hasTokenBlanks = /\[\[[a-zA-Z0-9_-]+\]\]/.test(cleanPrompt);
    const hasUnderscores = /_{3,}/.test(cleanPrompt);

    if (isTrueFalseBank) {
      const tfParts = hasTokenBlanks
        ? cleanPrompt.split(/(\[\[[a-zA-Z0-9_-]+\]\])/g)
        : hasUnderscores
          ? cleanPrompt.split(/(_{3,})/g)
          : [cleanPrompt];
      let tfIdx = 0;

      const renderTfPair = (blankId: string, key: React.Key) => {
        const blankDef = blanks.find((b) => b.id === blankId);
        const chosen = userMap[blankId];
        const isCorrect =
          readOnly && blankDef && chosen?.trim().toLowerCase() === blankDef.correctWord.trim().toLowerCase();

        return (
          <span
            key={key}
            role="radiogroup"
            aria-label={`Chọn Đúng hoặc Sai (${blankId})`}
            className="inline-flex items-center gap-1.5 mx-1.5 align-middle"
          >
            {(['Đúng', 'Sai'] as const).map((optLabel) => {
              const isSelected = chosen === optLabel;
              const isExpected = blankDef?.correctWord.trim() === optLabel;
              return (
                <button
                  key={optLabel}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={readOnly}
                  onClick={() => setBlankWord(blankId, optLabel)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors focus-visible:ring-2 focus-visible:ring-crimson ${
                    readOnly ? '' : 'cursor-pointer'
                  } ${
                    readOnly
                      ? isExpected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : isSelected
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white dark:bg-[#190c11] text-[#876870] border-[var(--line)] opacity-65'
                      : isSelected
                        ? optLabel === 'Đúng'
                          ? 'bg-crimson text-white border-crimson shadow-xs'
                          : 'bg-wine dark:bg-[#dc263e]/40 text-white border-wine dark:border-[#ef6c7e] shadow-xs'
                        : 'bg-white dark:bg-[#190c11] text-[#5e4249] dark:text-[#ebc9cf] border-[var(--line)] hover:border-crimson/60'
                  }`}
                >
                  {optLabel}
                </button>
              );
            })}
            {readOnly && !isCorrect && blankDef && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                (Đáp án: {blankDef.correctWord})
              </span>
            )}
          </span>
        );
      };

      const hasInlineSlots = hasTokenBlanks || hasUnderscores;
      const fallbackBlankId = blanks[0]?.id ?? 'blank_1';

      return (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#fff6f7]/85 dark:bg-[#1d0f15]/80 border border-[var(--line)] p-4 sm:p-5 text-[15px] leading-8 text-[#2a161b] dark:text-[#fff2f4]">
            {hasInlineSlots ? (
              tfParts.map((part, idx) => {
                let blankId: string | null = null;
                if (hasTokenBlanks) {
                  const match = part.match(/^\[\[([a-zA-Z0-9_-]+)\]\]$/);
                  if (match) blankId = match[1];
                } else if (/^_{3,}$/.test(part)) {
                  blankId = blanks[tfIdx]?.id ?? `blank_${tfIdx + 1}`;
                  tfIdx += 1;
                }
                if (!blankId) return <MathText key={idx} text={part} />;
                return renderTfPair(blankId, idx);
              })
            ) : (
              <MathText text={cleanPrompt} />
            )}
          </div>
          {!hasInlineSlots && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3]">
                Chọn đáp án:
              </span>
              {renderTfPair(fallbackBlankId, 'fallback')}
            </div>
          )}
          {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}
        </div>
      );
    }

    const parts = hasTokenBlanks
      ? cleanPrompt.split(/(\[\[[a-zA-Z0-9_-]+\]\])/g)
      : cleanPrompt.split(/(_{3,})/g);
    let underscoreIdx = 0;

    return (
      <div className="space-y-4">
        {!readOnly && wordBank.length > 0 && (
          <div className="rounded-2xl bg-white/90 dark:bg-[#1d0f15]/80 border border-[var(--line)] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3] mb-2.5">
              Ngân hàng từ (kéo thả hoặc bấm chọn)
            </p>
            <div className="flex flex-wrap gap-2">
              {(() => {
                const seenSoFar: Record<string, number> = {};
                return wordBank.map((word, wIdx) => {
                  seenSoFar[word] = (seenSoFar[word] || 0) + 1;
                  const usedCount = usedWordCounts[word] || 0;
                  const isUsed = seenSoFar[word] <= usedCount;
                  const isSelected = selectedBankWord === word && !isUsed;
                  return (
                    <button
                      key={`${word}-${wIdx}`}
                      type="button"
                      draggable={!isUsed}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', word);
                      }}
                      onClick={() => {
                        if (isUsed) return;
                        setSelectedBankWord((prev) => (prev === word ? null : word));
                      }}
                      disabled={isUsed}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-medium border transition-colors focus-visible:ring-2 focus-visible:ring-crimson ${
                        isUsed
                          ? 'bg-[#fff5f6] dark:bg-[#190c11] text-[#876870]/60 border-[var(--line)] cursor-not-allowed line-through'
                          : isSelected
                            ? 'bg-crimson text-white border-crimson shadow-xs cursor-pointer'
                            : 'bg-[#fff6f7] dark:bg-[#2a141c] text-[#2a161b] dark:text-[#fff2f4] border-[var(--line)] hover:border-crimson/60 cursor-grab active:cursor-grabbing'
                      }`}
                    >
                      <GripVertical className="w-3.5 h-3.5 opacity-45" aria-hidden="true" />
                      <MathText text={word} />
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-[#fff6f7]/85 dark:bg-[#1d0f15]/80 border border-[var(--line)] p-4 sm:p-5 text-[15px] leading-8 text-[#2a161b] dark:text-[#fff2f4]">
          {parts.map((part, idx) => {
            let blankId: string | null = null;
            if (hasTokenBlanks) {
              const match = part.match(/^\[\[([a-zA-Z0-9_-]+)\]\]$/);
              if (match) blankId = match[1];
            } else if (/^_{3,}$/.test(part)) {
              blankId = blanks[underscoreIdx]?.id ?? `blank_${underscoreIdx + 1}`;
              underscoreIdx += 1;
            }
            if (!blankId) {
              return <MathText key={idx} text={part} />;
            }
            const resolvedBlankId = blankId;
            const blankDef = blanks.find((b) => b.id === resolvedBlankId);
            const filledWord = userMap[resolvedBlankId];
            const isCorrect =
              readOnly && blankDef && filledWord?.trim() === blankDef.correctWord.trim();

            return (
              <span
                key={idx}
                onDragOver={(e) => {
                  if (!readOnly) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  const word = e.dataTransfer.getData('text/plain');
                  if (word) setBlankWord(resolvedBlankId, word);
                }}
                onClick={() => {
                  if (readOnly) return;
                  if (selectedBankWord) {
                    setBlankWord(resolvedBlankId, selectedBankWord);
                  } else if (filledWord) {
                    clearBlank(resolvedBlankId);
                  }
                }}
                title={
                  readOnly
                    ? undefined
                    : filledWord
                      ? 'Bấm để xóa từ đã chọn'
                      : 'Kéo từ vào đây hoặc chọn từ phía trên rồi bấm vào ô này'
                }
                className={`inline-flex items-center gap-1 mx-1 px-3 py-0.5 rounded-full border text-sm font-medium align-middle transition-colors ${
                  readOnly
                    ? isCorrect
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                    : filledWord
                      ? 'border-crimson bg-[#ffeff1] dark:bg-[#dc263e]/25 text-[#b91c30] dark:text-[#fbbac3] cursor-pointer'
                      : selectedBankWord
                        ? 'border-dashed border-crimson bg-[#ffeff1]/60 dark:bg-[#dc263e]/15 text-crimson cursor-pointer'
                        : 'border-dashed border-[#ef6c7e] dark:border-[#ef6c7e]/45 bg-white dark:bg-[#190c11] text-[#876870] min-w-[96px] justify-center'
                }`}
              >
                {filledWord ? <MathText text={filledWord} /> : 'Chỗ trống'}
                {readOnly && !isCorrect && blankDef && (
                  <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    (<MathText text={blankDef.correctWord} />)
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}
      </div>
    );
  }

  // 4. Điền số / Trả lời ngắn (nhúng ô input trực tiếp vào TẤT CẢ vị trí ___ / ____ / .....)
  const textVal = typeof answer === 'string' ? answer : '';
  const cleanShortPrompt = stripQuestionDisplayTags(question.prompt);
  const shortParts = cleanShortPrompt.split(/(_{3,}|\.{4,})/g);
  const blankPositions = shortParts.filter((p) => /^(?:_{3,}|\.{4,})$/.test(p)).length;

  if (blankPositions > 0) {
    const rawSlots =
      blankPositions > 1
        ? textVal.split(/\s*;\s*/)
        : [textVal];
    const slotValues = Array.from({ length: blankPositions }, (_, i) => rawSlots[i] ?? '');
    let slotIdx = 0;

    const handleSlotChange = (idx: number, val: string) => {
      if (blankPositions === 1) {
        onChange?.(val);
        return;
      }
      const next = [...slotValues];
      next[idx] = val.replace(/;/g, '');
      const hasAny = next.some((s) => s.trim().length > 0);
      onChange?.(hasAny ? next.join(' ; ') : '');
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-white/85 dark:bg-[#1d0f15]/80 border border-[var(--line)] p-4 sm:p-5 text-[#2a161b] dark:text-[#fff2f4] leading-8 font-medium">
          {shortParts.map((part, idx) => {
            if (!/^(?:_{3,}|\.{4,})$/.test(part)) {
              return <MathText key={idx} text={part} />;
            }
            const currentSlot = slotIdx;
            slotIdx += 1;
            const slotVal = slotValues[currentSlot] ?? '';
            return (
              <input
                key={idx}
                type="text"
                name={`sa-${question.id}-${currentSlot}`}
                aria-label={
                  blankPositions > 1
                    ? `Đáp án ô trống ${currentSlot + 1}`
                    : 'Đáp án của bạn'
                }
                autoComplete="off"
                disabled={readOnly}
                value={slotVal}
                onChange={(e) => handleSlotChange(currentSlot, e.target.value)}
                placeholder={blankPositions > 1 ? `Ô ${currentSlot + 1}…` : 'Nhập đáp án…'}
                className={`inline-block mx-1.5 min-w-[120px] max-w-[220px] rounded-xl border px-3 py-1 text-sm font-mono font-semibold align-baseline focus:outline-none transition-colors ${
                  readOnly
                    ? 'bg-[#fff6f7] dark:bg-[#241219] border-[var(--line)] text-[#5e4249] dark:text-[#ebc9cf]'
                    : 'bg-[#fff9fa] dark:bg-[#190c11] border-crimson/55 text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:ring-2 focus:ring-crimson/20'
                }`}
              />
            );
          })}
        </div>
        {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}
        {readOnly && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Đáp án đúng: {(question.correctAnswers ?? []).join(' hoặc ')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-[#2a161b] dark:text-[#fff2f4] leading-relaxed font-medium">
        <MathText text={cleanShortPrompt} />
      </div>
      {!hideImages && <ExamImageGallery images={question.images} altPrefix="Hình câu hỏi" />}

      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#876870] dark:text-[#c49ba3] mb-2">
          Đáp án của bạn
        </label>
        <input
          type="text"
          name={`sa-${question.id}`}
          aria-label="Đáp án của bạn"
          autoComplete="off"
          disabled={readOnly}
          value={textVal}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={question.placeholder || 'Nhập đáp án (số hoặc cụm từ ngắn)…'}
          className={`w-full max-w-md rounded-2xl border px-4 py-2.5 text-sm sm:text-base font-mono font-semibold focus:outline-none transition-colors ${
            readOnly
              ? 'bg-[#fff6f7] dark:bg-[#241219] border-[var(--line)] text-[#5e4249] dark:text-[#ebc9cf]'
              : 'bg-white dark:bg-[#190c11] border-[var(--line)] text-[#2a161b] dark:text-[#fff2f4] focus:border-crimson focus:ring-2 focus:ring-crimson/15'
          }`}
        />
        {readOnly && (
          <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Đáp án đúng: {(question.correctAnswers ?? []).join(' hoặc ')}
          </p>
        )}
      </div>
    </div>
  );
};
