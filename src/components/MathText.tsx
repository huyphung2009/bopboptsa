import katex from 'katex';
import React from 'react';

interface MathTextProps {
  text: string;
  className?: string;
}

type MathSegment =
  | { type: 'text'; content: string }
  | { type: 'inline'; content: string }
  | { type: 'block'; content: string };

type BlockSegment =
  | { type: 'prose'; content: string }
  | { type: 'html_table'; html: string }
  | { type: 'md_table'; headers: string[]; rows: string[][] };

function renderBoldText(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={index}>{part.replace(/\*\*/g, '')}</React.Fragment>;
  });
}

/**
 * Splits text into plain text, inline math ($...$ or \(...\)),
 * and block math ($$...$$ or \[...\]).
 */
function parseMathSegments(input: string): MathSegment[] {
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([\s\S]+?\\\))/g;
  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }

    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'block', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ type: 'block', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({ type: 'inline', content: token.slice(1, -1).trim() });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'inline', content: token.slice(2, -2).trim() });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', content: input.slice(lastIndex) });
  }

  return segments;
}

function renderKatex(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

function renderInlineMathSpan(text: string): React.ReactNode {
  if (!text) return null;
  const segments = parseMathSegments(text);
  return segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <React.Fragment key={idx}>{renderBoldText(seg.content)}</React.Fragment>;
    }
    const html = renderKatex(seg.content, seg.type === 'block');
    if (seg.type === 'block') {
      return (
        <span
          key={idx}
          className="block my-2 overflow-x-auto py-1"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <span
        key={idx}
        className="inline-block align-middle mx-0.5"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  });
}

function parseMarkdownTableRows(block: string): { headers: string[]; rows: string[][] } | null {
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  if (!lines[0].includes('|') || !/^\|?[\s:|-]+\|?$/.test(lines[1]) || !lines[1].includes('-')) {
    return null;
  }
  const splitRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const headers = splitRow(lines[0]);
  const rows = lines.slice(2).map(splitRow);
  return { headers, rows };
}

function splitBlocks(input: string): BlockSegment[] {
  // First split by HTML <table...>...</table>
  const htmlTableRegex = /(<table\b[^>]*>[\s\S]*?<\/table>)/gi;
  const rawParts = input.split(htmlTableRegex);
  const blocks: BlockSegment[] = [];

  for (const part of rawParts) {
    if (!part) continue;
    if (/^<table\b[^>]*>[\s\S]*<\/table>$/i.test(part.trim())) {
      blocks.push({ type: 'html_table', html: part.trim() });
      continue;
    }

    // Check for markdown tables inside this prose part
    const lines = part.split(/\r?\n/);
    let buf: string[] = [];
    let i = 0;
    while (i < lines.length) {
      if (
        i + 1 < lines.length &&
        lines[i].includes('|') &&
        /^\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1].trim()) &&
        lines[i + 1].includes('-')
      ) {
        if (buf.length > 0) {
          blocks.push({ type: 'prose', content: buf.join('\n') });
          buf = [];
        }
        const tableLines = [lines[i], lines[i + 1]];
        i += 2;
        while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
          tableLines.push(lines[i]);
          i++;
        }
        const parsed = parseMarkdownTableRows(tableLines.join('\n'));
        if (parsed) {
          blocks.push({ type: 'md_table', ...parsed });
        } else {
          buf.push(...tableLines);
        }
      } else {
        buf.push(lines[i]);
        i++;
      }
    }
    if (buf.length > 0) {
      blocks.push({ type: 'prose', content: buf.join('\n') });
    }
  }

  return blocks;
}

function renderHtmlTableWithMath(html: string): React.ReactNode {
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  const rows: { cells: { tag: string; colspan?: number; rowspan?: number; content: string }[] }[] = [];

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const cells: { tag: string; colspan?: number; rowspan?: number; content: string }[] = [];
    let cellMatch: RegExpExecArray | null;
    cellRegex.lastIndex = 0;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      const attrs = cellMatch[2] || '';
      const colspanMatch = attrs.match(/colspan\s*=\s*["']?(\d+)/i);
      const rowspanMatch = attrs.match(/rowspan\s*=\s*["']?(\d+)/i);
      const rawInner = cellMatch[3]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&')
        .trim();
      cells.push({
        tag: cellMatch[1].toLowerCase(),
        colspan: colspanMatch ? Number(colspanMatch[1]) : undefined,
        rowspan: rowspanMatch ? Number(rowspanMatch[1]) : undefined,
        content: rawInner,
      });
    }
    if (cells.length > 0) rows.push({ cells });
  }

  if (rows.length === 0) return null;

  return (
    <div className="my-3 overflow-x-auto rounded-xl border border-[var(--line)] bg-white/95 dark:bg-[#190c11]/90 shadow-xs">
      <table className="w-full border-collapse text-sm">
        <tbody>
          {rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className={
                rIdx === 0 && row.cells.some((c) => c.tag === 'th')
                  ? 'bg-[#fff3f5] dark:bg-[#2a141c] font-semibold'
                  : 'even:bg-[#fff9fa]/60 dark:even:bg-white/[0.02]'
              }
            >
              {row.cells.map((cell, cIdx) => {
                const CellTag = cell.tag === 'th' ? 'th' : 'td';
                return (
                  <CellTag
                    key={cIdx}
                    colSpan={cell.colspan}
                    rowSpan={cell.rowspan}
                    className="border border-[var(--line)] px-3 py-2 text-center align-middle text-[#2a161b] dark:text-[#fff2f4]"
                  >
                    {renderInlineMathSpan(cell.content)}
                  </CellTag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  if (!text) return null;
  const blocks = splitBlocks(text);

  return (
    <span className={`whitespace-pre-line break-words ${className}`}>
      {blocks.map((blk, bIdx) => {
        if (blk.type === 'prose') {
          return <React.Fragment key={bIdx}>{renderInlineMathSpan(blk.content)}</React.Fragment>;
        }
        if (blk.type === 'html_table') {
          return <React.Fragment key={bIdx}>{renderHtmlTableWithMath(blk.html)}</React.Fragment>;
        }
        return (
          <div
            key={bIdx}
            className="my-3 overflow-x-auto rounded-xl border border-[var(--line)] bg-white/95 dark:bg-[#190c11]/90 shadow-xs"
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#fff3f5] dark:bg-[#2a141c]">
                  {blk.headers.map((h, hIdx) => (
                    <th
                      key={hIdx}
                      className="border border-[var(--line)] px-3 py-2 text-center font-semibold text-[#2a161b] dark:text-[#fff2f4]"
                    >
                      {renderInlineMathSpan(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {blk.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="even:bg-[#fff9fa]/60 dark:even:bg-white/[0.02]"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="border border-[var(--line)] px-3 py-2 text-center text-[#2a161b] dark:text-[#fff2f4]"
                      >
                        {renderInlineMathSpan(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </span>
  );
};
