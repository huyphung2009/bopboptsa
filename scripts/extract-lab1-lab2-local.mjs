import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-lab-full');
fs.mkdirSync(IMG_OUT, { recursive: true });

const OPS = pdfjs.OPS;
const SCALE_300 = 300 / 72;

function mulMat(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function isBoilerplate(line) {
  const s = line.trim();
  if (!s) return true;
  if (/^(TSA 2027|Luyện Thi Đánh Giá Tư Duy TSA|Làm chủ tri thức bứt phá tư duy|Hệ Thống LABSTUDY|Đánh Giá Tư Duy TSA)$/i.test(s)) return true;
  if (/^\d+\s*Trang|Trang\s*\d+/i.test(s)) return true;
  if (/^P H Ầ N$/i.test(s)) return true;
  if (/^Đề trải nghiệm TSA|^Đề Thi Có:/i.test(s)) return true;
  return false;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

function parseAnswerTable(lines) {
  const map = new Map();
  let curQ = null;
  for (const l of lines) {
    if (/^Bảng Đáp Án|^P H Ầ N|^\d+$/i.test(l.text)) continue;
    // Match multiple "1. A  2. B" on same line or single "1. ..."
    const tokens = l.text.split(/(?=\b\d{1,2}\.\s+)/);
    if (tokens.some((t) => /^\d{1,2}\.\s+/.test(t.trim()))) {
      for (const tok of tokens) {
        const m = tok.trim().match(/^(\d{1,2})\.\s*(.*)$/);
        if (m) {
          curQ = parseInt(m[1], 10);
          map.set(curQ, m[2].trim());
        }
      }
    } else if (curQ !== null) {
      map.set(curQ, (map.get(curQ) + ' ' + l.text).trim());
    }
  }
  return map;
}

function inferSubject(text) {
  const t = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|adn|arn|gen |di truyền|quang hợp|hô hấp|sinh trưởng|thực vật|cải bó xôi|động vật|quần thể|kháng sinh|huyết/.test(t)) return 'SINH';
  if (/phản ứng|dung dịch|axit|acid|bazơ|kim loại|mol |nguyên tử|nguyên tố|na2co3|caco3|este|chất béo|điện phân|ph |nhiệt phân|xúc tác|hóa học|polime/.test(t)) return 'HOA';
  return 'LY';
}

function parseQuestionBody(rawText, ansRaw, section) {
  if (/Đúng\s+Sai/i.test(rawText) && !/\bA\.\s+/.test(rawText)) {
    const parts = rawText.split(/(?:Phát biểu\s+|Mệnh đề\s+)?Đúng\s+Sai/i);
    const stem = parts[0].trim();
    const stmtLines = (parts[1] || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const ids = ['a', 'b', 'c', 'd'];
    const statements = [];
    let buf = '';
    for (const sl of stmtLines) {
      buf = buf ? `${buf} ${sl}` : sl;
      if (/[.?!]$/.test(sl) && statements.length < 4) {
        statements.push({ id: ids[statements.length], text: buf, correct: null });
        buf = '';
      }
    }
    if (buf && statements.length < 4) {
      statements.push({ id: ids[statements.length], text: buf, correct: null });
    }
    const ansParts = ansRaw.split(/\s*;\s*/).map((s) => s.trim().toLowerCase());
    const ansObj = {};
    if (ansParts.length === statements.length && statements.length > 0) {
      for (let i = 0; i < statements.length; i++) {
        const isTrue = ansParts[i].startsWith('đ') || ansParts[i] === 'd';
        statements[i].correct = isTrue;
        ansObj[statements[i].id] = isTrue;
      }
    }
    return {
      question_type: 'Dung_Sai_4_y',
      content: stem || rawText,
      options: statements.length ? statements : null,
      answer: Object.keys(ansObj).length ? ansObj : ansRaw,
    };
  }

  const optMatch = rawText.match(/(?:^|\n|\s)A\.\s+([\s\S]+?)(?:\n|\s)B\.\s+([\s\S]+?)(?:\n|\s)C\.\s+([\s\S]+?)(?:\n|\s)D\.\s+([\s\S]+)$/);
  if (optMatch) {
    const idxA = rawText.search(/(?:^|\n|\s)A\.\s+/);
    const stem = rawText.slice(0, idxA).trim();
    const options = [
      { id: 'A', text: optMatch[1].trim() },
      { id: 'B', text: optMatch[2].trim() },
      { id: 'C', text: optMatch[3].trim() },
      { id: 'D', text: optMatch[4].trim() },
    ];
    if (/^[A-F](?:\s*[,;và]+\s*[A-F])+$/i.test(ansRaw)) {
      const letters = ansRaw.toUpperCase().match(/[A-F]/g) || [];
      return {
        question_type: 'Chon_nhieu_dap_an',
        content: stem,
        options,
        answer: letters.length > 1 ? letters : ansRaw,
      };
    }
    return {
      question_type: 'Trac_nghiem_1_dap_an',
      content: stem,
      options,
      answer: /^[A-D]$/i.test(ansRaw) ? ansRaw.toUpperCase() : ansRaw,
    };
  }

  return {
    question_type: /kéo thả/i.test(rawText) ? 'Keo_tha' : 'Dien_dap_an_ngan',
    content: rawText,
    options: null,
    answer: ansRaw,
  };
}

async function extractSectionsFromPdf(pdfPath, tag, srcLabel, sectionSpecs) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
  const pagesData = [];
  const boxFreq = new Map();

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const lines = [];
    let curY = null;
    let curLine = '';
    for (const it of tc.items) {
      const yTop = vp.height - it.transform[5];
      if (curY !== null && Math.abs(yTop - curY) > 4) {
        if (!isBoilerplate(curLine)) lines.push({ text: curLine.trim(), yNorm: curY / vp.height, pageNum: p });
        curLine = '';
      }
      curY = yTop;
      curLine += it.str;
    }
    if (!isBoilerplate(curLine)) lines.push({ text: curLine.trim(), yNorm: (curY ?? 0) / vp.height, pageNum: p });

    const opList = await page.getOperatorList();
    const stack = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    const imgs = [];
    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];
      if (fn === OPS.save) stack.push([...ctm]);
      else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      else if (fn === OPS.transform) ctm = mulMat(ctm, args);
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const pts = [
          [ctm[4], ctm[5]],
          [ctm[0] + ctm[4], ctm[1] + ctm[5]],
          [ctm[2] + ctm[4], ctm[3] + ctm[5]],
          [ctm[0] + ctm[2] + ctm[4], ctm[1] + ctm[3] + ctm[5]],
        ];
        const xs = pts.map((pt) => pt[0]);
        const ys = pts.map((pt) => vp.height - pt[1]);
        const x1 = Math.min(...xs) / vp.width;
        const x2 = Math.max(...xs) / vp.width;
        const y1 = Math.min(...ys) / vp.height;
        const y2 = Math.max(...ys) / vp.height;
        const w = (x2 - x1) * vp.width;
        const h = (y2 - y1) * vp.height;
        if (w > 50 && h > 35 && w < vp.width * 0.95 && h < vp.height * 0.85) {
          const sig = `${x1.toFixed(2)}_${y1.toFixed(2)}_${x2.toFixed(2)}_${y2.toFixed(2)}`;
          boxFreq.set(sig, (boxFreq.get(sig) || 0) + 1);
          imgs.push({ x1, y1, x2, y2, sig, pageNum: p });
        }
      }
    }
    pagesData.push({ pageNum: p, lines, imgs });
  }

  for (const pd of pagesData) {
    pd.imgs = pd.imgs.filter((im) => (boxFreq.get(im.sig) || 0) < 3);
  }

  const pageCanvasCache = new Map();
  let figCounter = 1;
  async function cropBox300(pageNum, box, prefix) {
    let full = pageCanvasCache.get(pageNum);
    if (!full) {
      const page = await doc.getPage(pageNum);
      const vp = page.getViewport({ scale: SCALE_300 });
      full = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = full.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, full.width, full.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      pageCanvasCache.set(pageNum, full);
    }
    const pad = 20;
    const x1 = Math.max(0, Math.floor(box.x1 * full.width) - pad);
    const y1 = Math.max(0, Math.floor(box.y1 * full.height) - pad);
    const x2 = Math.min(full.width, Math.ceil(box.x2 * full.width) + pad);
    const y2 = Math.min(full.height, Math.ceil(box.y2 * full.height) + pad);
    const w = Math.max(10, x2 - x1);
    const h = Math.max(10, y2 - y1);
    const crop = createCanvas(w, h);
    crop.getContext('2d').drawImage(full, x1, y1, w, h, 0, 0, w, h);
    const outName = `${tag}_${prefix}_${figCounter++}.png`;
    fs.writeFileSync(path.join(IMG_OUT, outName), crop.toBuffer('image/png'));
    return `/exam-images/tsa-lab-full/${outName}`;
  }

  const results = [];
  for (const spec of sectionSpecs) {
    const ansLines = pagesData
      .filter((pd) => pd.pageNum >= spec.ansStart && pd.pageNum <= spec.ansEnd)
      .flatMap((pd) => pd.lines);
    const ansMap = parseAnswerTable(ansLines);

    const passages = [];
    const questions = [];
    let curPassage = null;
    let curQ = null;

    for (const pd of pagesData) {
      if (pd.pageNum < spec.startPage || pd.pageNum > spec.endPage) continue;
      for (const l of pd.lines) {
        const pm = l.text.match(/^Ngữ liệu\s+(\d+)\s*[.:-]?\s*(?:\[LAB\]\s*)?(.*)$/i);
        if (pm && spec.section !== 'TOAN') {
          curQ = null;
          curPassage = {
            num: parseInt(pm[1], 10),
            lines: [l.text],
            startPage: pd.pageNum,
            startY: l.yNorm,
            firstQPage: null,
            firstQY: null,
            figures: [],
          };
          passages.push(curPassage);
          continue;
        }
        const qm = l.text.match(/^Câu\s+(\d+)\.\s*(?:\[LAB\]\s*)?(.*)$/i);
        if (qm) {
          const qNum = parseInt(qm[1], 10);
          if (curPassage && curPassage.firstQPage === null) {
            curPassage.firstQPage = pd.pageNum;
            curPassage.firstQY = l.yNorm;
          }
          if (curQ) {
            curQ.endPage = pd.pageNum;
            curQ.endY = l.yNorm;
          }
          curQ = {
            qNum,
            passageNum: curPassage ? curPassage.num : null,
            lines: [qm[2].trim()],
            startPage: pd.pageNum,
            startY: l.yNorm,
            endPage: spec.endPage,
            endY: 1.0,
            figures: [],
          };
          questions.push(curQ);
          continue;
        }
        if (curQ) curQ.lines.push(l.text);
        else if (curPassage) curPassage.lines.push(l.text);
      }
    }

    for (const pd of pagesData) {
      if (pd.pageNum < spec.startPage || pd.pageNum > spec.endPage) continue;
      for (const im of pd.imgs) {
        const pos = pd.pageNum + (im.y1 + im.y2) / 2;
        let matched = false;
        for (const p of passages) {
          const pStart = p.startPage + p.startY - 0.02;
          const pEnd = (p.firstQPage ?? spec.endPage) + (p.firstQY ?? 1.0);
          if (pos >= pStart && pos < pEnd) {
            p.figures.push(await cropBox300(pd.pageNum, im, `${spec.section.toLowerCase()}_p${p.num}`));
            matched = true;
            break;
          }
        }
        if (!matched) {
          for (const q of questions) {
            if (pos >= q.startPage + q.startY - 0.02 && pos < q.endPage + q.endY) {
              q.figures.push(await cropBox300(pd.pageNum, im, `${spec.section.toLowerCase()}_q${q.qNum}`));
              break;
            }
          }
        }
      }
    }

    const pMap = new Map(passages.map((p) => [p.num, p]));
    for (const q of questions) {
      const p = pMap.get(q.passageNum);
      const ansRaw = (ansMap.get(q.qNum) || 'CHUA_CO_DAP_AN').trim();
      const parsed = parseQuestionBody(q.lines.join('\n').trim(), ansRaw, spec.section);
      const passageText = p ? p.lines.join('\n').trim() : '';
      results.push({
        section: spec.section,
        ...(spec.section === 'KHOA_HOC' ? { subject: inferSubject(passageText + ' ' + parsed.content) } : {}),
        ...(p
          ? {
              passage_id: `${tag.toUpperCase()}_${spec.section}_P${p.num}`,
              passage_text: passageText,
              passage_figures: p.figures,
            }
          : {}),
        topic: spec.section === 'TOAN' ? 'Dai_so_Day_so_So_hoc' : spec.section === 'DOC_HIEU' ? 'Chi_tiet' : 'Thi_nghiem_Nghien_cuu',
        difficulty: 'M2',
        question_type: parsed.question_type,
        figures: q.figures,
        content: parsed.content,
        options: parsed.options,
        answer: parsed.answer,
        format_note: '',
        solution: `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${spec.section} · **Cấp độ 2: Tư duy suy luận**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện đề bài và quy tắc All-or-Nothing.\n**3. Các bước suy luận chi tiết:**\nĐáp án chuẩn theo bảng đáp án: **${typeof parsed.answer === 'string' ? parsed.answer : JSON.stringify(parsed.answer)}**.`,
        source_pdf: srcLabel,
      });
    }
  }
  return results;
}

const allExtracted = [
  ...(await extractSectionsFromPdf(
    path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ LAB/ĐỀ LAB/ĐỀ 1.pdf'),
    'lab1',
    'ĐỀ LAB - Đề 1',
    [
      { section: 'TOAN', startPage: 2, endPage: 9, ansStart: 10, ansEnd: 10 },
      { section: 'DOC_HIEU', startPage: 12, endPage: 17, ansStart: 18, ansEnd: 18 },
      { section: 'KHOA_HOC', startPage: 20, endPage: 39, ansStart: 40, ansEnd: 40 },
    ]
  )),
  ...(await extractSectionsFromPdf(
    path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ LAB/ĐỀ LAB/ĐỀ 2.pdf'),
    'lab2',
    'ĐỀ LAB - Đề 2',
    [
      { section: 'TOAN', startPage: 2, endPage: 10, ansStart: 11, ansEnd: 11 },
      { section: 'DOC_HIEU', startPage: 13, endPage: 18, ansStart: 19, ansEnd: 19 },
    ]
  )),
];

const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => q.source_pdf !== 'ĐỀ LAB - Đề 1');
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter(
  (q) => q.source_pdf !== 'ĐỀ LAB - Đề 1' && !(q.source_pdf === 'ĐỀ LAB - Đề 2' && q.section === 'DOC_HIEU')
);
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => q.source_pdf !== 'ĐỀ LAB - Đề 1');

const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => Number(q.id)));
const seenContent = new Set(
  [...toan, ...docHieu, ...khoaHoc]
    .map((q) => String(q.content || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140))
    .filter((k) => k.length > 20)
);

let nextId = 100000;
function allocId() {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
}

let aT = 0, aD = 0, aK = 0, sk = 0;
for (const raw of allExtracted) {
  if (!raw.content || raw.content.length < 5) continue;
  const k = raw.content.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
  if (k.length > 20 && seenContent.has(k)) {
    sk++;
    continue;
  }
  if (k.length > 20) seenContent.add(k);
  const item = { id: allocId(), ...raw };
  if (item.section === 'TOAN') { toan.push(item); aT++; }
  else if (item.section === 'DOC_HIEU') { docHieu.push(item); aD++; }
  else { khoaHoc.push(item); aK++; }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
console.log(`LAB 1 + LAB 2 (Toan+DH) -> +TOAN:${aT}, +DOC_HIEU:${aD}, +KHOA_HOC:${aK}, SkippedDups:${sk} | Totals: TOAN=${toan.length}, DOC_HIEU=${docHieu.length}, KHOA_HOC=${khoaHoc.length}`);
