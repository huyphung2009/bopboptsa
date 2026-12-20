import katex from 'katex';
import type { TsaBankQuestion } from './tsaMathBank';
import { formatBankAnswer, formatTopicLabel, stripQuestionDisplayTags } from './tsaMathBank';

export interface TsaPdfExportOptions {
  questions: TsaBankQuestion[];
  title?: string;
  subtitle?: string;
}

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function latex(latexText: string, displayMode = false): string {
  try {
    return katex.renderToString(latexText, { displayMode, throwOnError: false, strict: false });
  } catch {
    return esc(latexText);
  }
}

function richText(input: string): string {
  const source = String(input || '').replace(/\r\n/g, '\n');
  const tokenRe = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([\s\S]+?\\\))/g;
  let result = '';
  let last = 0;
  let match: RegExpExecArray | null;
  const prose = (text: string) =>
    esc(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
  while ((match = tokenRe.exec(source))) {
    result += prose(source.slice(last, match.index));
    const token = match[0];
    const display = token.startsWith('$$') || token.startsWith('\\[');
    const body = display ? token.slice(2, -2).trim() : token.startsWith('$') ? token.slice(1, -1).trim() : token.slice(2, -2).trim();
    result += latex(body, display);
    last = tokenRe.lastIndex;
  }
  result += prose(source.slice(last));
  return result;
}

function imageMarkup(images: string[] | undefined, alt: string): string {
  return (images || [])
    .filter(Boolean)
    .map((src) => `<img class="question-image" src="${esc(src)}" alt="${esc(alt)}">`)
    .join('');
}

function optionMarkup(question: TsaBankQuestion): string {
  if (question.question_type === 'Dung_Sai_4_y' && question.statements?.length) {
    return `<table class="tf-table"><thead><tr><th>Ý</th><th>Nội dung</th><th>Đúng</th><th>Sai</th></tr></thead><tbody>${question.statements
      .map((s) => `<tr><th>${esc(s.id)}</th><td>${richText(s.text)}</td><td class="radio-cell">○</td><td class="radio-cell">○</td></tr>`)
      .join('')}</tbody></table>`;
  }
  if ((question.question_type === 'Keo_tha' || question.wordBank?.length) && question.wordBank?.length) {
    const bank = question.wordBank.map((word) => `<span class="drag-chip">${richText(word)}</span>`).join('');
    return `<div class="chip-bank">${bank}</div>`;
  }
  if (question.options?.length) {
    const shape = question.question_type === 'Chon_nhieu_dap_an' ? 'opt-square' : 'opt-circle';
    return `<div class="options ${shape}">${question.options
      .map((option) => `<div class="option"><span class="option-mark">${esc(option.id)}</span><span>${richText(option.text)}</span></div>`)
      .join('')}</div>`;
  }
  if (question.question_type === 'Dien_dap_an_ngan' || /___|\[\[blank_/i.test(question.prompt)) {
    return '<div class="fill-blank" aria-label="Ô trả lời"></div>';
  }
  return '';
}

function questionMarkup(question: TsaBankQuestion, number: number): string {
  const section = question.section === 'TOAN' ? 'TOÁN' : question.section === 'DOC_HIEU' ? 'ĐỌC HIỂU' : 'KHOA HỌC';
  return `<article class="question" data-section="${esc(question.section)}">
    <div class="question-heading"><span class="parabola-badge">${section}</span><strong>Câu ${number}.</strong><span class="question-meta">${esc(formatTopicLabel(question.topic))}</span></div>
    <div class="question-prompt">${richText(stripQuestionDisplayTags(question.prompt))}</div>
    ${imageMarkup(question.images, `Hình câu ${number}`)}
    ${optionMarkup(question)}
  </article>`;
}

function passageMarkup(question: TsaBankQuestion): string {
  if (!question.group_content) return '';
  return `<section class="passage" data-group="${esc(question.group_id || '')}"><div class="passage-label">NGỮ LIỆU${question.group_title ? ` — ${richText(question.group_title)}` : ''}</div><div>${richText(question.group_content)}</div>${imageMarkup(question.group_images, 'Hình ngữ liệu')}</section>`;
}

const runningSvg = `<svg class="running-svg" viewBox="0 0 595.28 28" aria-hidden="true"><path fill="#cd1627" d="M0 0h595.28v5H0z"/><path fill="#e1737d" d="M0 5h595.28v3H0z"/><circle cx="18" cy="20" r="5" fill="#f0b9be"/><path fill="#f7dcde" d="M30 18h530v2H30z"/></svg>`;
const footerSvg = `<svg class="footer-svg" viewBox="0 0 595.28 24" aria-hidden="true"><path fill="#f7dcde" d="M0 5h595.28v2H0z"/><path fill="#e1737d" d="M0 8h595.28v3H0z"/><path fill="#cd1627" d="M0 11h595.28v4H0z"/></svg>`;

function answerMarkup(questions: TsaBankQuestion[]): string {
  return `<section class="answer-key page-break"><h2>ĐÁP ÁN &amp; LỜI GIẢI</h2><div class="answer-grid">${questions
    .map((q, index) => `<article class="answer-item"><strong>Câu ${index + 1}:</strong> ${richText(formatBankAnswer(q))}${q.explanation ? `<div class="explanation">${richText(q.explanation)}</div>` : ''}</article>`)
    .join('')}</div></section>`;
}

function htmlDocument({ questions, title = 'ĐỀ THI TSA', subtitle = 'Tư duy Toán học · Đọc hiểu · Khoa học' }: TsaPdfExportOptions): string {
  const seen = new Set<string>();
  const body = questions
    .map((question, index) => {
      const key = question.group_id || '';
      const passage = key && !seen.has(key) ? (seen.add(key), passageMarkup(question)) : '';
      return passage + questionMarkup(question, index + 1);
    })
    .join('');
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700;800&amp;family=Noto+Serif:wght@400;600;700&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css">
<style>
@page{size:210mm 297mm;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#eee;color:#24151a}body{font-family:'DejaVu Serif','Noto Serif','Times New Roman',serif;font-size:10.5pt;line-height:1.42;print-color-adjust:exact;-webkit-print-color-adjust:exact}.print-toolbar{position:sticky;top:0;z-index:20;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 16px;background:#fff;border-bottom:1px solid #e1737d;font-family:'Be Vietnam Pro','DejaVu Sans','Noto Sans',Arial,sans-serif}.print-toolbar label{font-size:12px;font-weight:600}.print-toolbar input[type=text]{width:210px;padding:7px 9px;border:1px solid #d99aa2;border-radius:6px}.print-toolbar button{border:0;border-radius:6px;padding:8px 11px;background:#cd1627;color:#fff;font-weight:700;cursor:pointer}.print-toolbar .secondary{background:#f7dcde;color:#7c1724}.sheet{width:595.28pt;min-height:841.89pt;margin:18px auto;background:#fff;position:relative;padding:42pt 43pt 39pt;box-shadow:0 1px 8px #999}.running-svg{position:absolute;top:12pt;left:43pt;width:509pt;height:24pt}.footer-svg{position:absolute;bottom:10pt;left:43pt;width:509pt;height:21pt}.exam-title{border:1.5pt solid #cd1627;border-radius:9pt;padding:17pt 20pt 14pt;margin-bottom:18pt;text-align:center;position:relative}.exam-title h1{font-family:'Be Vietnam Pro','DejaVu Sans','Noto Sans',Arial,sans-serif;color:#cd1627;font-size:20pt;margin:0 0 5pt}.exam-title p{font-family:'Be Vietnam Pro','DejaVu Sans',Arial,sans-serif;margin:0;color:#711521;font-size:10.5pt}.question,.passage,.answer-item{break-inside:avoid}.question{margin:0 0 13pt}.question-heading{display:flex;gap:7pt;align-items:center;font-family:'Be Vietnam Pro','DejaVu Sans',Arial,sans-serif;font-size:10pt;margin-bottom:4pt}.parabola-badge{background:#cd1627;color:#fff;border-radius:5pt;padding:2pt 6pt;font-size:7.5pt;font-weight:800}.question-meta{color:#8a4851;font-size:8pt;margin-left:auto}.question-prompt{margin-bottom:6pt}.question-image{display:block;max-width:90%;max-height:220pt;object-fit:contain;margin:6pt auto;border:1px solid #f0b9be}.options{display:grid;grid-template-columns:1fr 1fr;gap:5pt 12pt;margin-top:5pt}.option{display:flex;gap:5pt;align-items:flex-start}.option-mark{width:17pt;height:17pt;flex:none;border:1pt solid #cd1627;display:grid;place-items:center;font-family:'Be Vietnam Pro','DejaVu Sans',Arial,sans-serif;font-size:8pt}.opt-circle .option-mark{border-radius:50%}.opt-square .option-mark{border-radius:2pt}.tf-table{width:100%;border-collapse:collapse;margin-top:6pt;font-size:9pt}.tf-table th,.tf-table td{border:.6pt solid #d58d96;padding:4pt}.tf-table th{font-family:'Be Vietnam Pro','DejaVu Sans',Arial,sans-serif;background:#f7dcde}.radio-cell{text-align:center;font-size:15pt}.chip-bank{display:flex;flex-wrap:wrap;gap:5pt;margin-top:6pt;padding:6pt;background:#f7dcde;border-radius:5pt}.drag-chip{background:#f0b9be;border:1pt solid #d88791;border-radius:4pt;padding:3pt 7pt}.fill-blank{display:inline-block;min-width:120pt;height:17pt;border-bottom:1pt solid #cd1627;margin-top:8pt}.passage{border-left:3pt solid #e1737d;background:#fff6f7;padding:9pt 11pt;margin:12pt 0 14pt}.passage-label,.answer-key h2{font-family:'Be Vietnam Pro','DejaVu Sans',Arial,sans-serif;color:#cd1627;font-weight:800;letter-spacing:.03em;font-size:9pt;margin-bottom:5pt}.page-break{break-before:page}.answer-key h2{text-align:center;font-size:16pt;border-bottom:2pt solid #cd1627;padding-bottom:8pt}.answer-grid{display:grid;grid-template-columns:1fr 1fr;gap:8pt 16pt}.answer-item{font-size:9pt;border-bottom:.5pt solid #f0b9be;padding-bottom:6pt}.explanation{margin-top:3pt;color:#5f3b42}.watermark{display:none}.with-wm .watermark{display:block;position:fixed;inset:40%;transform:rotate(-28deg);font-family:'Be Vietnam Pro',sans-serif;font-size:36pt;font-weight:800;color:rgba(205,22,39,.08);z-index:0;pointer-events:none}.zoom-90 .sheet{transform:scale(.9);transform-origin:top center;margin-bottom:-80pt}.zoom-110 .sheet{transform:scale(1.1);transform-origin:top center;margin-bottom:80pt}@media print{body{background:#fff}.print-toolbar{display:none!important}.sheet{margin:0;box-shadow:none}.watermark{position:fixed!important}}
</style></head><body><div class="print-toolbar"><label>Tiêu đề <input id="titleInput" type="text" value="${esc(title)}"></label><label>Phụ đề / Thời gian <input id="subtitleInput" type="text" value="${esc(subtitle)}"></label><label><input id="answerToggle" type="checkbox"> Kèm key đáp án &amp; lời giải</label><label><input id="wmToggle" type="checkbox"> Watermark</label><button class="secondary" id="zoomOut">−</button><button class="secondary" id="zoomIn">+</button><button id="printButton">In / Lưu PDF (Ctrl+P)</button></div><div class="watermark">PARABOLVN</div><main id="document"><section class="sheet"><div class="exam-title"><h1 id="liveTitle">${esc(title)}</h1><p id="liveSubtitle">${esc(subtitle)}</p></div>${runningSvg}${body}${footerSvg}</section><div id="answerKey"></div></main>
<script>(function(){const $=id=>document.getElementById(id);$('titleInput').addEventListener('input',e=>$('liveTitle').textContent=e.target.value);$('subtitleInput').addEventListener('input',e=>$('liveSubtitle').textContent=e.target.value);$('wmToggle').addEventListener('change',e=>document.body.classList.toggle('with-wm',e.target.checked));$('zoomOut').onclick=()=>{document.body.classList.remove('zoom-110');document.body.classList.add('zoom-90')};$('zoomIn').onclick=()=>{document.body.classList.remove('zoom-90');document.body.classList.add('zoom-110')};$('answerToggle').addEventListener('change',e=>{const key=$('answerKey');if(e.target.checked){key.innerHTML=${JSON.stringify(answerMarkup(questions))}}else key.innerHTML=''});$('printButton').onclick=()=>window.print();window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p'){e.preventDefault();window.print()}})})()</script></body></html>`;
}

export function openTsaPdfExport(options: TsaPdfExportOptions): void {
  if (typeof window === 'undefined') return;
  const html = htmlDocument(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const printWindow = window.open(url, '_blank');

  if (!printWindow) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.click();
  }

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
