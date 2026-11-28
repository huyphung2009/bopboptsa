import { Eraser } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MathText } from './MathText';

export interface PassageHighlight {
  id: string;
  text: string;
  color: '#FEF08A' | '#BBF7D0';
}

interface HighlightablePassageProps {
  passageId: string;
  content: string;
  highlights: PassageHighlight[];
  onAddHighlight: (hl: PassageHighlight) => void;
  onRemoveHighlightsByText: (selectedText: string) => void;
}

function unwrapAllHighlights(root: HTMLElement) {
  const marks = root.querySelectorAll('mark[data-parabol-hl]');
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

function applyHighlightsToDom(root: HTMLElement, highlights: PassageHighlight[]) {
  unwrapAllHighlights(root);
  if (highlights.length === 0) return;

  for (const hl of highlights) {
    const needle = hl.text.trim();
    if (!needle) continue;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parentEl = node.parentElement;
        if (!parentEl) return NodeFilter.FILTER_REJECT;
        if (parentEl.closest('.katex, mark[data-parabol-hl]')) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue && node.nodeValue.includes(needle)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    });

    const matchNode = walker.nextNode() as Text | null;
    if (!matchNode || !matchNode.nodeValue) continue;

    const idx = matchNode.nodeValue.indexOf(needle);
    if (idx < 0) continue;

    const range = document.createRange();
    range.setStart(matchNode, idx);
    range.setEnd(matchNode, idx + needle.length);

    const mark = document.createElement('mark');
    mark.setAttribute('data-parabol-hl', hl.id);
    mark.style.backgroundColor = hl.color;
    mark.style.color = '#1f2937';
    mark.style.borderRadius = '3px';
    mark.style.padding = '0 2px';

    try {
      range.surroundContents(mark);
    } catch {
      // ignore cross-element selection edge cases
    }
  }
}

export const HighlightablePassage: React.FC<HighlightablePassageProps> = ({
  passageId,
  content,
  highlights,
  onAddHighlight,
  onRemoveHighlightsByText,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [toolbar, setToolbar] = useState<{
    top: number;
    left: number;
    selectedText: string;
  } | null>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    applyHighlightsToDom(root, highlights);
  }, [passageId, content, highlights]);

  const handleSelectionEnd = useCallback(() => {
    const sel = window.getSelection();
    const root = containerRef.current;
    if (!sel || sel.isCollapsed || !root) {
      setToolbar(null);
      return;
    }

    const text = sel.toString().trim();
    if (text.length < 2) {
      setToolbar(null);
      return;
    }

    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) {
      setToolbar(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    setToolbar({
      top: Math.max(12, rect.top - 46),
      left: Math.min(window.innerWidth - 180, Math.max(12, rect.left + rect.width / 2 - 80)),
      selectedText: text,
    });
  }, []);

  const handleApplyColor = (color: '#FEF08A' | '#BBF7D0') => {
    if (!toolbar) return;
    onAddHighlight({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: toolbar.selectedText,
      color,
    });
    window.getSelection()?.removeAllRanges();
    setToolbar(null);
  };

  const handleClearSelectionHighlight = () => {
    if (!toolbar) return;
    onRemoveHighlightsByText(toolbar.selectedText);
    window.getSelection()?.removeAllRanges();
    setToolbar(null);
  };

  return (
    <div
      ref={containerRef}
      onMouseUp={handleSelectionEnd}
      onTouchEnd={handleSelectionEnd}
      className="relative select-text"
    >
      <MathText text={content} />

      {toolbar && (
        <div
          style={{ top: toolbar.top, left: toolbar.left }}
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-50 flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-2.5 py-1.5 shadow-xl"
        >
          <button
            type="button"
            onClick={() => handleApplyColor('#FEF08A')}
            className="w-6 h-6 rounded-full border border-amber-300 bg-[#FEF08A] hover:scale-110 transition-transform cursor-pointer"
            title="Tô vàng"
            aria-label="Tô vàng"
          />
          <button
            type="button"
            onClick={() => handleApplyColor('#BBF7D0')}
            className="w-6 h-6 rounded-full border border-emerald-300 bg-[#BBF7D0] hover:scale-110 transition-transform cursor-pointer"
            title="Tô xanh lá"
            aria-label="Tô xanh lá"
          />
          <button
            type="button"
            onClick={handleClearSelectionHighlight}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[#5e4249] hover:bg-neutral-100 hover:text-crimson transition-colors cursor-pointer"
            title="Xóa highlight"
          >
            <Eraser className="w-3 h-3" />
            Xóa
          </button>
        </div>
      )}
    </div>
  );
};
