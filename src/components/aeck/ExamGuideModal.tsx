import { ArrowRight, ChevronDown, ExternalLink, Info, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  getExamGuideBySlug,
  type ExamGuide,
  type ExamGuideBlock,
} from '../../data/examGuides';
import type { ExamTabFilter } from '../../utils/examTypes';

interface ExamGuideModalProps {
  guide: ExamGuide | null;
  onClose: () => void;
  onSelectGuide: (guide: ExamGuide) => void;
  onStartExamType: (examType: ExamTabFilter) => void;
}

/**
 * Safe inline markdown renderer for **bold** and [label](url) links.
 * Returns React elements directly without using dangerouslySetInnerHTML.
 */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[#0a1330]">
          {part.slice(2, -2)}
        </strong>
      );
    }

    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, rawUrl] = linkMatch;
      const isSafeExternal =
        rawUrl.startsWith('https://') || rawUrl.startsWith('http://');
      if (isSafeExternal) {
        return (
          <a
            key={idx}
            href={rawUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#cd1627] underline decoration-[#cd1627]/40 hover:decoration-[#cd1627]"
          >
            {label}
          </a>
        );
      }
      return (
        <span key={idx} className="font-semibold text-[#cd1627]">
          {label}
        </span>
      );
    }

    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function renderBlock(block: ExamGuideBlock, idx: number) {
  switch (block.type) {
    case 'p':
      return (
        <p key={idx} className="m-0 text-[15px] leading-relaxed text-gray-700">
          {renderInlineMarkdown(block.text)}
        </p>
      );
    case 'note':
      return (
        <div
          key={idx}
          className="flex gap-3 rounded-xl border-2 border-[#0a1330] bg-[#fff8eb] p-4 text-[14px] leading-relaxed text-[#0a1330] shadow-[0_3px_0_#0a1330]"
        >
          <Info className="w-4 h-4 text-[#cd1627] shrink-0 mt-0.5" />
          <div>{renderInlineMarkdown(block.text)}</div>
        </div>
      );
    case 'ul':
      return (
        <ul key={idx} className="m-0 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-gray-700">
          {block.items.map((item, i) => (
            <li key={i}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={idx} className="m-0 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-gray-700">
          {block.items.map((item, i) => (
            <li key={i}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <div
          key={idx}
          className="overflow-x-auto rounded-xl border-2 border-[#0a1330] bg-white shadow-[0_3px_0_#0a1330]"
        >
          <table className="w-full border-collapse text-left text-[13.5px] sm:text-[14px]">
            <thead>
              <tr className="bg-[#0a1330] text-white">
                {block.head.map((col, cIdx) => (
                  <th key={cIdx} className="px-3.5 py-2.5 font-bold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-gray-50/70' : 'bg-white'}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 text-gray-700 align-top">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function ExamGuideModal({
  guide,
  onClose,
  onSelectGuide,
  onStartExamType,
}: ExamGuideModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [faqState, setFaqState] = useState<{ slug: string; idx: number | null }>({
    slug: guide?.slug ?? '',
    idx: 0,
  });

  useEffect(() => {
    if (!guide) return;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [guide]);

  const openFaq = guide && faqState.slug === guide.slug ? faqState.idx : 0;

  useEffect(() => {
    if (!guide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [guide, onClose]);

  if (!guide) return null;

  const isHsa = guide.eyebrow.toUpperCase().includes('HSA') || guide.slug.includes('hsa');
  const targetExamType: ExamTabFilter = isHsa ? 'HSA' : 'TSA';

  const scrollToSection = (sectionId: string) => {
    const el = scrollRef.current?.querySelector(`#guide-sec-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="teacher-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-[#0a1330]/60 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-guide-modal-title"
    >
      <div
        className="teacher-modal-panel relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border-2 border-[#0a1330] bg-white shadow-[0_12px_0_#0a1330]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="aeck-grid-gold shrink-0 border-b-2 border-[#0a1330] px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-block rounded-full border-2 border-[#0a1330] bg-[#fff1cc] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#0a1330]">
                {guide.eyebrow}
              </span>
              <h2
                id="exam-guide-modal-title"
                className="mt-2 mb-0 text-xl sm:text-2xl font-black leading-snug text-[#0a1330]"
              >
                {guide.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cẩm nang kỳ thi"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-[#0a1330] bg-white text-[#0a1330] shadow-[0_2px_0_#0a1330] hover:bg-[#cd1627] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {guide.sections.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {guide.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="rounded-full border border-[#0a1330]/40 bg-white/90 px-2.5 py-1 text-[11.5px] font-bold text-[#0a1330] hover:bg-[#0a1330] hover:text-white transition-colors cursor-pointer"
                >
                  {sec.heading}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable body */}
        <div
          ref={scrollRef}
          className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7 space-y-7"
        >
          <p className="m-0 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-[15px] leading-relaxed text-gray-800">
            {renderInlineMarkdown(guide.intro)}
          </p>

          {guide.sections.map((sec) => (
            <section key={sec.id} id={`guide-sec-${sec.id}`} className="space-y-3.5 scroll-mt-4">
              <h3 className="m-0 flex items-center gap-2.5 text-lg sm:text-xl font-black text-[#0a1330]">
                <span className="h-5 w-1.5 rounded-full bg-[#cd1627] shrink-0" />
                {sec.heading}
              </h3>
              <div className="space-y-3">
                {sec.blocks.map((block, bIdx) => renderBlock(block, bIdx))}
              </div>
            </section>
          ))}

          {/* FAQs */}
          {guide.faqs && guide.faqs.length > 0 && (
            <section className="space-y-3 border-t-2 border-dashed border-gray-200 pt-6">
              <h3 className="m-0 text-lg font-black text-[#0a1330]">Câu hỏi thường gặp</h3>
              <div className="space-y-2.5">
                {guide.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-xl border-2 border-[#0a1330] bg-white"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setFaqState({ slug: guide.slug, idx: isOpen ? null : idx })
                        }
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left font-bold text-[#0a1330] hover:bg-[#fff8eb] transition-colors cursor-pointer"
                        aria-expanded={isOpen}
                      >
                        <span className="text-[14.5px]">{faq.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[#cd1627] transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-gray-200 bg-gray-50/70 px-4 py-3 text-[14px] leading-relaxed text-gray-700">
                          {renderInlineMarkdown(faq.a)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Sources */}
          {guide.sources && guide.sources.length > 0 && (
            <section className="space-y-2 border-t border-gray-200 pt-5">
              <h4 className="m-0 text-xs font-black uppercase tracking-wider text-gray-500">
                Nguồn tham khảo chính thức
              </h4>
              <ul className="m-0 list-none space-y-1.5 p-0">
                {guide.sources.map((src, idx) => (
                  <li key={idx}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#cd1627] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      {src.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Related Guides */}
          {guide.related && guide.related.length > 0 && (
            <section className="space-y-2.5 border-t border-gray-200 pt-5">
              <h4 className="m-0 text-xs font-black uppercase tracking-wider text-gray-500">
                Bài viết liên quan
              </h4>
              <div className="flex flex-wrap gap-2">
                {guide.related.map((slug) => {
                  const target = getExamGuideBySlug(slug);
                  if (!target) return null;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => onSelectGuide(target)}
                      className="rounded-full border-2 border-[#0a1330] bg-[#fff8eb] px-3.5 py-1.5 text-xs font-bold text-[#0a1330] shadow-[0_2px_0_#0a1330] hover:bg-[#fbbf24] transition-colors cursor-pointer"
                    >
                      {target.title}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#0a1330] bg-[#fff8eb] px-5 py-3.5 sm:px-7">
          <span className="text-xs sm:text-sm font-bold text-[#0a1330]">
            Sẵn sàng áp dụng kiến thức vào đề thi thật?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border-2 border-[#0a1330] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0a1330] hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartExamType(targetExamType);
              }}
              className="aeck-pill-btn bg-[#cd1627] px-5 py-2 text-xs sm:text-sm text-white hover:bg-[#a8111f]"
            >
              Luyện đề {targetExamType} ngay
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
