import katex from 'katex';
import type { TsaBankQuestion } from './tsaMathBank';
import { formatBankAnswer, stripQuestionDisplayTags } from './tsaMathBank';

export interface TsaPdfExportOptions {
  questions: TsaBankQuestion[];
  title?: string;
  subtitle?: string;
}

const esc = (value: unknown): string => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function renderText(input: string): string {
  const source = String(input || '').replace(/\r\n/g, '\n');
  const re = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([\s\S]+?\))/g;
  const prose = (value: string) => esc(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
  let output = '';
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    output += prose(source.slice(last, match.index));
    const token = match[0];
    const display = token.startsWith('$$') || token.startsWith('\\[');
    const body = display ? token.slice(2, -2).trim() : token.startsWith('$') ? token.slice(1, -1).trim() : token.slice(2, -2).trim();
    try { output += katex.renderToString(body, { displayMode: display, throwOnError: false, strict: false }); }
    catch { output += esc(body); }
    last = re.lastIndex;
  }
  return output + prose(source.slice(last));
}

function absoluteImage(src: string): string {
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(src)) return src;
  try { return new URL(src, window.location.origin + '/').href; } catch { return src; }
}

function imagesMarkup(images: string[] | undefined, alt: string): string {
  return (images || []).filter(Boolean).map((src) => `<img class="question-image" src="${esc(absoluteImage(src))}" alt="${esc(alt)}">`).join('');
}

const icon = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="parabol-icon"><path d="M 4.5 20.8 C 5.1 14.5, 8.0 3.5, 12.0 3.5 C 16.0 3.5, 18.9 14.5, 19.5 20.8" stroke="#cd1627" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

function optionsMarkup(q: TsaBankQuestion): string {
  if (q.question_type === 'Dung_Sai_4_y' && q.statements?.length) {
    return `<table class="tf-table"><thead><tr><th style="text-align:left;">Nhận định</th><th style="width:48pt;">Đúng</th><th style="width:48pt;">Sai</th></tr></thead><tbody>${q.statements.map((s) => `<tr><td>${renderText(s.text)}</td><td class="tf-col"><span class="tf-box"></span></td><td class="tf-col"><span class="tf-box"></span></td></tr>`).join('')}</tbody></table>`;
  }
  if (q.question_type === 'Keo_tha' && q.wordBank?.length) {
    return `<div class="chip-bank">${q.wordBank.map((word) => `<span class="drag-chip">${renderText(word)}</span>`).join('')}</div>`;
  }
  if (q.options?.length) {
    const multiple = q.question_type === 'Chon_nhieu_dap_an';
    const rows = q.options.map((o) => `<td><span class="${multiple ? 'opt-square' : 'opt-circle'}"></span>${renderText(o.text)}</td>`).join('');
    return `<table class="${q.options.length <= 4 ? 'opt-row-4' : 'opt-grid-2'}"><tr>${rows}</tr></table>`;
  }
  if (q.question_type === 'Dien_dap_an_ngan' || /___|\[\[blank_/i.test(q.prompt)) return '<span class="fill-blank" style="width:90pt;"></span>';
  return '';
}

function questionMarkup(q: TsaBankQuestion, number: number): string {
  const rawPrompt = stripQuestionDisplayTags(q.prompt);
  const shortAnswer = q.question_type === 'Dien_dap_an_ngan';
  const prompt = shortAnswer && /(?:___|…|\.{3})\s*$/.test(rawPrompt)
    ? renderText(rawPrompt.replace(/(?:___|…|\.{3})\s*$/, ' [[INLINE_BLANK]]')).replace(/\[\[INLINE_BLANK\]\]/g, '<span class="fill-blank" style="width:90pt;"></span>')
    : renderText(rawPrompt);
  const extraBlank = shortAnswer && !/(?:___|…|\.{3})\s*$/.test(rawPrompt) ? '<span class="fill-blank" style="width:90pt;"></span>' : '';
  return `<div class="q-block"><p class="q-stem"><span class="q-badge">${icon}<span class="q-num">Câu ${number}.</span></span> ${prompt}</p>${imagesMarkup(q.images, `Hình câu ${number}`)}${q.question_type === 'Dien_dap_an_ngan' ? extraBlank : optionsMarkup(q)}</div>`;
}

function passageMarkup(q: TsaBankQuestion): string {
  if (!q.group_content) return '';
  return `<section class="passage-block"><div class="passage-intro">Dựa vào thông tin dưới đây và trả lời các câu hỏi trong cụm:</div>${q.group_title ? `<div class="passage-title">${renderText(q.group_title)}</div>` : ''}<div class="passage-body">${renderText(q.group_content)}</div>${imagesMarkup(q.group_images, 'Hình ngữ liệu')}<div class="passage-source">Ngữ liệu từ ngân hàng đề TSA</div></section>`;
}

const runningHeader = `<div class="running-header"><svg viewBox="0 0 595.28 42" width="595.28pt" height="42pt" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="595.28" height="15.7" fill="#cd1627"/><polygon points="0,15.7 318,15.7 292.5,41.2 0,41.2" fill="#cd1627"/><polygon points="318,15.7 335,15.7 309.5,41.2 292.5,41.2" fill="#e1737d"/><polygon points="335,15.7 352,15.7 326.5,41.2 309.5,41.2" fill="#f0b9be"/><polygon points="352,15.7 357.7,21.3 340.7,38.4 335,38.4" fill="#ffffff"/><polygon points="357.7,21.3 595.28,21.3 595.28,38.4 340.7,38.4" fill="#f7dcde"/><g transform="translate(20,9.0) scale(0.96)"><path d="M 4.5 20.8 C 5.1 14.5, 8.0 3.5, 12.0 3.5 C 16.0 3.5, 18.9 14.5, 19.5 20.8" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g><line x1="54" y1="10.2" x2="54" y2="30.2" stroke="#ffffff" stroke-width="1.05" opacity="0.92"/><text x="65" y="25.2" fill="#ffffff" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="13.2" letter-spacing="0.15">parabolvn</text><text x="577" y="34.1" text-anchor="end" fill="#cd1627" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="12.0" letter-spacing="0.35">ĐÁNH GIÁ TƯ DUY TSA</text></svg></div>`;

function runningFooter(page: number): string {
  return `<div class="running-footer"><svg viewBox="0 0 595.28 38.2" width="595.28pt" height="38.2pt" xmlns="http://www.w3.org/2000/svg"><polygon points="0,2.8 255.6,2.8 238.6,19.8 0,19.8" fill="#f7dcde"/><polygon points="255.6,2.8 261.3,2.8 244.3,19.8 238.6,19.8" fill="#ffffff"/><polygon points="269.8,0 286.8,0 261.3,25.5 244.3,25.5" fill="#f0b9be"/><polygon points="286.8,0 303.8,0 278.3,25.5 261.3,25.5" fill="#e1737d"/><polygon points="303.8,0 595.28,0 595.28,25.5 278.3,25.5" fill="#cd1627"/><rect x="0" y="25.5" width="595.28" height="13" fill="#cd1627"/><text x="17" y="14.7" fill="#cd1627" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="9.2" letter-spacing="0.25">KÌ THI ĐÁNH GIÁ TƯ DUY TSA</text><text x="512" y="16.2" text-anchor="end" fill="#ffffff" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="9.2" letter-spacing="0.2">PARABOLVN TSA 2027 - ĐỀ THI THỬ CHUẨN</text><text x="577" y="16.2" text-anchor="end" fill="#ffffff" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="9.2">Trang ${page}</text></svg></div>`;
}

const examBox = `<div class="exam-box-wrap"><svg id="examBoxSvg" viewBox="0 0 520 84" width="520pt" height="84pt" xmlns="http://www.w3.org/2000/svg" style="display:block;"><path d="M 6.5,0 H 513.5 L 520,6.5 V 75.2 L 513.5,81.7 H 6.5 L 0,75.2 V 6.5 Z" fill="#cd1627"/><path d="M 7.0,1.6 H 513.0 L 518.4,7.0 V 74.7 L 513.0,80.1 H 7.0 L 1.6,74.7 V 7.0 Z" fill="#ffffff"/><line x1="136" y1="0.8" x2="136" y2="80.9" stroke="#cd1627" stroke-width="0.8"/><g transform="translate(47.5,12.0) scale(1.72)"><path d="M 4.5 20.8 C 5.1 14.5, 8.0 3.5, 12.0 3.5 C 16.0 3.5, 18.9 14.5, 19.5 20.8" stroke="#e53c61" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g><text x="68" y="63.5" text-anchor="middle" fill="#cd1627" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="600" font-size="9.8" letter-spacing="0.2">parabolvn</text><text id="svgTitle" x="327" y="27" text-anchor="middle" fill="#cd1627" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="12.5" letter-spacing="0.2"></text><text id="svgSubtitle" x="327" y="46.2" text-anchor="middle" fill="#cd1627" font-family="Be Vietnam Pro, Noto Sans, sans-serif" font-weight="700" font-size="10.8"></text><text id="svgTime" x="327" y="64" text-anchor="middle" fill="#111111" font-family="Noto Serif, Palatino Linotype, serif" font-style="italic" font-size="10.0"></text></svg></div>`;

function answerMarkup(questions: TsaBankQuestion[]): string {
  return `<div class="answer-source"><h2>ĐÁP ÁN &amp; LỜI GIẢI</h2><table class="answer-table"><thead><tr><th>Câu</th><th>Đáp án</th><th>Lời giải</th></tr></thead><tbody>${questions.map((q, i) => `<tr><td>${i + 1}</td><td>${renderText(formatBankAnswer(q))}</td><td>${renderText(q.explanation || '')}</td></tr>`).join('')}</tbody></table></div>`;
}

function htmlDocument({ questions, title = 'THI THỬ TSA 2027 - PARABOLVN 01', subtitle = 'Phần thi: TƯ DUY TOÁN HỌC', }: TsaPdfExportOptions): string {
  const groups = new Set<string>();
  const blocks = questions.flatMap((q, i) => {
    const passage = q.group_id && !groups.has(q.group_id) ? (groups.add(q.group_id), passageMarkup(q)) : '';
    return [...(passage ? [passage] : []), questionMarkup(q, i + 1)];
  });
  const stagingMarkup = blocks.join('');
  const pageMarkup = `<section class="page" data-page="1">${runningHeader}<div class="content" data-content="1">${examBox}<div id="pageBlocks"></div></div>${runningFooter(1)}</section>`;
  const pageScript = `
  const staging=document.createElement('div');
  staging.id='paginationStaging';
  staging.innerHTML=${JSON.stringify(stagingMarkup)};
  staging.style.cssText='position:absolute;left:-100000px;top:0;width:520pt;visibility:hidden;';
  document.body.appendChild(staging);
  const blocks=[...staging.children];
  const sheetWrap=document.getElementById('sheetWrap');
  const firstPage=document.querySelector('.page');
  const waitForAssets=async()=>{if(document.fonts?.ready) await document.fonts.ready; await Promise.all([...document.images].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=resolve;img.onerror=resolve;})));};
  function footerNumber(page,index){const text=page.querySelector('.running-footer text:last-child');if(text) text.textContent='Trang '+index;}
  function makePage(index){const page=document.createElement('section');page.className='page';page.dataset.page=String(index);page.innerHTML=${JSON.stringify(runningHeader)}+'<div class="content content-sub" data-content="'+index+'"></div>'+${JSON.stringify(runningFooter(0))};return page;}
  function paginate(){
    sheetWrap.querySelectorAll('.page:not(:first-child)').forEach(page=>page.remove());
    const firstContent=firstPage.querySelector('[data-content="1"]');
    const blockHost=document.getElementById('pageBlocks');
    blockHost.replaceChildren();
    let page=firstPage; let content=firstContent; let host=blockHost; let hasBlock=false; let pageIndex=1;
    const place=(block)=>{
      host.appendChild(block);
      const overflows = content.scrollHeight > content.clientHeight + 2;
      if(overflows && hasBlock){
        host.removeChild(block);
        pageIndex+=1;
        page=makePage(pageIndex);
        sheetWrap.insertBefore(page,document.getElementById('answerKey'));
        content=page.querySelector('[data-content]');
        host=content;
        host.appendChild(block);
      }
      hasBlock=true;
      content.dataset.debugHeight=content.scrollHeight+'/'+content.clientHeight;
    };
    blocks.forEach(place);
    const answerKey=document.getElementById('answerKey');
    answerKey.replaceChildren();
    if(document.getElementById('answerToggle').checked){
      const source=document.createElement('div');
      source.innerHTML=${JSON.stringify(answerMarkup(questions))};
      const sourceTable=source.querySelector('table');
      const rows=[...sourceTable.querySelectorAll('tbody tr')];
      let answerPage;
      let answerContent;
      let answerTable;
      let answerBody;
      let hasAnswerRow=false;
      const makeAnswerPage=(heading)=>{
        answerPage=makePage(++pageIndex);
        answerPage.classList.add('answer-page');
        answerPage.querySelector('.content').classList.add('answer-content');
        answerContent=answerPage.querySelector('.content');
        if(heading) answerContent.insertAdjacentHTML('beforeend','<h2>ĐÁP ÁN &amp; LỜI GIẢI</h2>');
        answerTable=sourceTable.cloneNode(false);
        answerTable.appendChild(sourceTable.querySelector('thead').cloneNode(true));
        answerBody=document.createElement('tbody');
        answerTable.appendChild(answerBody);
        answerContent.appendChild(answerTable);
        answerKey.appendChild(answerPage);
        hasAnswerRow=false;
      };
      makeAnswerPage(true);
      rows.forEach(row=>{
        answerBody.appendChild(row);
        const overflows = answerContent.scrollHeight > answerContent.clientHeight - 4;
        if(overflows && hasAnswerRow){
          answerBody.removeChild(row);
          makeAnswerPage(false);
          answerBody.appendChild(row);
        }
        hasAnswerRow=true;
        answerContent.dataset.debugHeight=answerContent.scrollHeight+'/'+answerContent.clientHeight;
      });
    }
    sheetWrap.querySelectorAll('.page').forEach((p,i)=>footerNumber(p,i+1));
  }
  const repaginate=async()=>{await waitForAssets();paginate();};
  window.__tsaRepaginate=repaginate;
  repaginate();`;
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><base href="${esc(window.location.origin)}/"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@500;600;700&family=Noto+Sans:wght@400;600;700&family=Noto+Serif:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css"><style>
@page{size:210mm 297mm;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}html,body{margin:0;padding:0;background:#e5e7eb;font-family:'Noto Serif','Palatino Linotype','Book Antiqua',Palatino,'DejaVu Serif',serif;color:#000;font-size:10.6pt;line-height:1.48}.print-toolbar{position:sticky;top:0;z-index:999;display:flex;align-items:center;gap:10pt;padding:8pt 16pt;background:#18181b;color:#fff;font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-size:9.2pt;box-shadow:0 2px 10px rgba(0,0,0,.22);flex-wrap:wrap}.print-toolbar label{display:flex;align-items:center;gap:4pt}.print-toolbar input[type=text]{width:190pt;padding:4.5pt;border-radius:4pt;border:1px solid #3f3f46}.print-toolbar button{background:#27272a;color:#f4f4f5;border:1px solid #3f3f46;border-radius:5pt;padding:4.5pt 10pt;font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-size:8.6pt;font-weight:600;cursor:pointer}.print-toolbar .btn-primary{background:#cd1627;border-color:#cd1627}.sheet-wrap{display:flex;flex-direction:column;align-items:center;gap:14pt;padding:16pt 0 32pt}.page{width:595.28pt;height:841.89pt;min-height:841.89pt;position:relative;page-break-after:always;break-after:page;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.16);overflow:hidden}.page:last-child{page-break-after:auto;break-after:auto}.content{position:absolute;top:54pt;left:37.5pt;right:37.5pt;bottom:48pt}.content-sub{top:60pt}.running-header{position:absolute;top:0;left:0;width:595.28pt;height:42pt}.running-footer{position:absolute;bottom:0;left:0;width:595.28pt;height:38.2pt}.exam-box-wrap{width:520pt;height:84pt;margin-bottom:10pt}.q-block{margin-top:13pt;margin-bottom:11pt;break-inside:avoid}.cluster-block{break-inside:avoid}.q-block img,.q-block svg{max-width:100%;max-height:220pt;height:auto}.answer-content{position:absolute!important;top:60pt!important;left:37.5pt!important;right:37.5pt!important;bottom:48pt!important}.answer-table tbody tr{break-inside:avoid;page-break-inside:avoid}.q-stem{text-align:justify;margin:0 0 6pt}.q-badge{display:inline-block;white-space:nowrap;margin-right:4pt;vertical-align:baseline}.parabol-icon{display:inline-block;vertical-align:-1.8pt;margin-right:2.5pt}.q-num{font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-weight:700;font-size:10.4pt;color:#cd1627}.opt-row-4,.opt-grid-2,.opt-table-1{border-collapse:collapse;margin:6pt 0 2pt 14pt}.opt-row-4{width:506pt}.opt-grid-2{width:506pt}.opt-table-1{width:500pt}.opt-row-4 td{width:25%;padding:3pt 6pt 3pt 0;vertical-align:middle}.opt-grid-2 td{width:50%;padding:4.5pt 10pt 4.5pt 0;vertical-align:middle}.opt-table-1 td{padding:3.2pt 2pt;vertical-align:top;text-align:justify}.opt-circle{display:inline-block;width:11.2pt;height:11.2pt;border-radius:50%;background:#d9d9d9;border:.45pt solid #8c8c8c;vertical-align:-1.6pt;margin-right:5pt}.opt-square{display:inline-block;width:10.4pt;height:10.4pt;border-radius:1.5pt;background:#fff;border:.85pt solid #333;vertical-align:-1.5pt;margin-right:4pt}.tf-table{width:520pt;border-collapse:collapse;margin-top:6pt;font-size:10.2pt}.tf-table th{font-family:'Noto Serif',serif;font-weight:700;padding:4.5pt 7pt;border:.6pt solid #1f2937;text-align:center;background:#fafafa}.tf-table td{border:.6pt solid #1f2937;padding:6.2pt 8pt;vertical-align:middle}.tf-col{width:48pt;text-align:center}.tf-box{display:inline-block;width:14.5pt;height:14.5pt;border-radius:2.6pt;background:#d4d4d4;border:.4pt solid #a3a3a3}.chip-bank{text-align:center;margin:9pt 0 10pt}.drag-chip{display:inline-block;background:#f0b9be;color:#000;padding:3.5pt 12pt;margin:2.5pt 4.5pt;border-radius:4pt;font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-size:9.5pt;min-width:38pt;text-align:center}.fill-blank{display:inline-block;height:16.5pt;border:.65pt solid #4b5563;border-radius:2pt;vertical-align:-3.5pt;margin:0 2.5pt;background:#fff}.passage-intro{font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-weight:700;font-size:10.3pt;margin:6pt 0 10pt}.passage-title{font-family:'Be Vietnam Pro','Noto Sans',sans-serif;font-weight:700;font-size:12.6pt;color:#cd1627;text-align:center;margin:4pt 0 10pt;text-transform:uppercase}.passage-body{break-inside:avoid}.passage-body p{margin:0 0 8.5pt;text-align:justify;font-size:10.3pt;line-height:1.5}.passage-source{text-align:right;font-style:italic;font-size:9.2pt;color:#374151;margin-top:8pt}.question-image{display:block;max-width:100%;max-height:220pt;height:auto;margin:7pt auto;object-fit:contain}.answer-page h2{font-family:'Be Vietnam Pro','Noto Sans',sans-serif;color:#cd1627;text-align:center;font-size:16pt}.answer-table{width:100%;border-collapse:collapse;font-size:9.5pt}.answer-table th,.answer-table td{border:.6pt solid #1f2937;padding:5pt;vertical-align:top}.answer-table th{background:#fdf2f3;font-family:'Be Vietnam Pro','Noto Sans',sans-serif}.with-wm .page::before{content:"";position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cg transform='rotate(-28 90 90)' opacity='0.055'%3E%3Cpath d='M 64 112 C 66 93, 76 62, 90 62 C 104 62, 114 93, 116 112' stroke='%23cd1627' stroke-width='9' stroke-linecap='round' fill='none'/%3E%3C/g%3E%3C/svg%3E");background-repeat:repeat;z-index:0}@media print{html,body{background:#fff!important}.print-toolbar{display:none!important}.sheet-wrap{display:block!important;padding:0!important}.page{box-shadow:none!important;margin:0!important}.content{z-index:1}}
</style></head><body><div class="print-toolbar"><label>Tiêu đề đề <input id="titleInput" type="text" value="${esc(title)}"></label><label>Phụ đề / Thời gian <input id="subtitleInput" type="text" value="${esc(subtitle)}"></label><label><input id="answerToggle" type="checkbox"> Kèm key đáp án &amp; lời giải</label><button type="button" onclick="setZoom(-0.1)">−</button><button type="button" onclick="setZoom(0.1)">+</button><button type="button" onclick="document.body.classList.toggle('with-wm')">Watermark</button><button type="button" class="btn-primary" onclick="window.print()">In / Lưu PDF (Ctrl+P)</button></div><div class="sheet-wrap" id="sheetWrap">${pageMarkup}<div id="answerKey"></div></div><script>let zoomLevel=1;function setZoom(delta){zoomLevel=Math.min(1.5,Math.max(.6,+(zoomLevel+delta).toFixed(2)));document.getElementById('sheetWrap').style.transform='scale('+zoomLevel+')';}const titleInput=document.getElementById('titleInput');const subtitleInput=document.getElementById('subtitleInput');titleInput.addEventListener('input',e=>document.querySelectorAll('#svgTitle').forEach(n=>n.textContent=e.target.value));subtitleInput.addEventListener('input',e=>document.querySelectorAll('#svgSubtitle').forEach(n=>n.textContent=e.target.value));document.querySelectorAll('#svgTitle').forEach(n=>n.textContent=${JSON.stringify(title)});document.querySelectorAll('#svgSubtitle').forEach(n=>n.textContent=${JSON.stringify(subtitle)});document.querySelectorAll('#svgTime').forEach(n=>n.textContent='Thời gian làm bài: 60 phút (không tính thời gian giao đề)');document.getElementById('answerToggle').addEventListener('change',e=>{document.getElementById('answerKey').innerHTML=e.target.checked?${JSON.stringify(answerMarkup(questions))}:'';window.__tsaRepaginate?.()});${pageScript}window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p'){e.preventDefault();window.print()}});</script></body></html>`;
}

export function openTsaPdfExport(options: TsaPdfExportOptions): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([htmlDocument(options)], { type: 'text/html;charset=utf-8' });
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
