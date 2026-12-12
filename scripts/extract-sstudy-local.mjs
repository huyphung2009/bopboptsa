import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-sstudy');
fs.mkdirSync(IMG_OUT, { recursive: true });

const OPS = pdfjs.OPS;
const SCALE_300 = 300 / 72;

const PUA_MAP = {
  0xf022: '∀', 0xf028: '(', 0xf029: ')', 0xf02b: '+', 0xf02d: '-',
  0xf03c: '<', 0xf03d: '=', 0xf03e: '>', 0xf044: 'Δ', 0xf04c: 'Λ',
  0xf04e: 'N', 0xf052: 'ℝ', 0xf057: 'Ω', 0xf05a: 'ℤ', 0xf05b: '[',
  0xf05d: ']', 0xf05e: '⊥', 0xf061: 'α', 0xf06a: 'φ', 0xf06c: 'λ',
  0xf06f: 'o', 0xf070: 'π', 0xf072: 'ρ', 0xf075: 'υ', 0xf07b: '{',
  0xf07d: '}', 0xf083: ' ', 0xf0a1: 'ϒ', 0xf0a2: "'", 0xf0a3: '≤',
  0xf0a5: '∞', 0xf0ae: '→', 0xf0b1: '±', 0xf0b3: '≥', 0xf0b9: '≠',
  0xf0bb: '≈', 0xf0bc: '…', 0xf0be: '−', 0xf0c6: '∅', 0xf0ce: '∈',
  0xf0cf: '∉', 0xf0d7: '×', 0xf0db: '⇔', 0xf0de: '⇒',
  0xf0e6: '(', 0xf0e7: '|', 0xf0e8: '(', 0xf0e9: '[', 0xf0ea: '|',
  0xf0eb: '[', 0xf0ec: '{', 0xf0ed: '{', 0xf0ee: '{', 0xf0ef: '|',
  0xf0f2: '∫', 0xf0f6: ')', 0xf0f7: '|', 0xf0f8: ')', 0xf0f9: ']',
  0xf0fa: '|', 0xf0fb: ']', 0xf0fe: '}',
};

function cleanText(s) {
  let out = '';
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (code >= 0xf000 && code <= 0xf0ff) {
      out += PUA_MAP[code] ?? ' ';
    } else {
      out += ch;
    }
  }
  return out.replace(/\uF0A1|\u00A1/g, '').replace(/[ \t]+/g, ' ').trim();
}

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
  if (/^KHÓA LUYỆN THI ĐÁNH GIÁ TƯ DUY/i.test(s)) return true;
  if (/^ĐẠI HỌC BÁCH KHOA HÀ NỘI/i.test(s)) return true;
  if (/^Học tương tác S-REAL|^Xem lại bài giảng|^TSA$/i.test(s)) return true;
  if (/Trên bước đường thành công/i.test(s)) return true;
  return false;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

function inferSubject(text) {
  const t = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|adn|arn|gen |di truyền|quang hợp|hô hấp|sinh trưởng|thực vật|động vật|quần thể|kháng sinh|huyết/.test(t)) return 'SINH';
  if (/phản ứng|dung dịch|axit|acid|bazơ|kim loại|mol |nguyên tử|nguyên tố|este|chất béo|điện phân|ph |nhiệt phân|xúc tác|hóa học|polime|trùng hợp/.test(t)) return 'HOA';
  return 'LY';
}

function parseAnswerPdf(ansText) {
  const sections = { TOAN: new Map(), DOC_HIEU: new Map(), KHOA_HOC: new Map() };
  const idxToan = ansText.search(/PHẦN TƯ DUY TOÁN HỌC/i);
  const idxDh = ansText.search(/PHẦN TƯ DUY ĐỌC HIỂU/i);
  const idxKh = ansText.search(/PHẦN TƯ DUY KHOA HỌC/i);

  function fillMap(slice, map) {
    const parts = slice.split(/(?=\b\d{1,2}\.\s+)/);
    for (const p of parts) {
      const m = p.trim().match(/^(\d{1,2})\.\s*(.+)$/);
      if (m) map.set(parseInt(m[1], 10), m[2].trim());
    }
  }

  if (idxToan >= 0 && idxDh > idxToan) fillMap(ansText.slice(idxToan, idxDh), sections.TOAN);
  if (idxDh >= 0 && idxKh > idxDh) fillMap(ansText.slice(idxDh, idxKh), sections.DOC_HIEU);
  if (idxKh >= 0) fillMap(ansText.slice(idxKh), sections.KHOA_HOC);
  return sections;
}

function parseQuestionBody(rawText, ansRaw) {
  if (/Phát biểu\s+Đúng\s+Sai/i.test(rawText) && !/\b[]?A\.\s+/.test(rawText)) {
    const parts = rawText.split(/Phát biểu\s+Đúng\s+Sai/i);
    const stem = parts[0].trim();
    const stmtLines = (parts[1] || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const ids = ['a', 'b', 'c', 'd'];
    const statements = [];
    for (const sl of stmtLines) {
      const m = sl.match(/^(?:\d+\.|[a-d][.)])\s*(.+)$/i);
      if (m && statements.length < 4) {
        statements.push({ id: ids[statements.length], text: m[1].trim(), correct: null });
      } else if (statements.length > 0) {
        statements[statements.length - 1].text += ' ' + sl;
      }
    }
    const ansParts = ansRaw.split(/\s*[-–;]\s*/).map((s) => s.trim().toLowerCase());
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

  const cleaned = rawText.replace(/\s*/g, '');
  const optMatch = cleaned.match(/(?:^|\n|\s)A\.\s+([\s\S]+?)(?:\n|\s)B\.\s+([\s\S]+?)(?:\n|\s)C\.\s+([\s\S]+?)(?:\n|\s)D\.\s+([\s\S]+)$/);
  if (optMatch) {
    const idxA = cleaned.search(/(?:^|\n|\s)A\.\s+/);
    const stem = cleaned.slice(0, idxA).trim();
    const options = [
      { id: 'A', text: optMatch[1].trim() },
      { id: 'B', text: optMatch[2].trim() },
      { id: 'C', text: optMatch[3].trim() },
      { id: 'D', text: optMatch[4].trim() },
    ];
    if (/^[A-F](?:\s*[\/,;]+\s*[A-F])+$/i.test(ansRaw)) {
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
    question_type: /kéo|thả/i.test(rawText) ? 'Keo_tha' : 'Dien_dap_an_ngan',
    content: rawText,
    options: null,
    answer: ansRaw,
  };
}

async function extractSstudyExam(examPdf, ansPdf, tag, srcLabel) {
  const ansDoc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(ansPdf)), verbosity: 0 }).promise;
  let ansPage1Text = '';
  for (let p = 1; p <= Math.min(2, ansDoc.numPages); p++) {
    const pg = await ansDoc.getPage(p);
    const tc = await pg.getTextContent();
    ansPage1Text += ' ' + cleanText(tc.items.map((i) => i.str).join(' '));
  }
  const ansSections = parseAnswerPdf(ansPage1Text);

  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(examPdf)), verbosity: 0 }).promise;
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
        const cl = cleanText(curLine);
        if (!isBoilerplate(cl)) lines.push({ text: cl, yNorm: curY / vp.height, pageNum: p });
        curLine = '';
      }
      curY = yTop;
      curLine += it.str;
    }
    const cl = cleanText(curLine);
    if (!isBoilerplate(cl)) lines.push({ text: cl, yNorm: (curY ?? 0) / vp.height, pageNum: p });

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
    return `/exam-images/tsa-sstudy/${outName}`;
  }

  let curSec = 'TOAN';
  let passageCounter = 0;
  let curPassage = null;
  let curQ = null;
  const passages = [];
  const questions = [];

  for (const pd of pagesData) {
    for (const l of pd.lines) {
      if (/^TƯ DUY TOÁN HỌC/i.test(l.text)) { curSec = 'TOAN'; curPassage = null; curQ = null; continue; }
      if (/^TƯ DUY ĐỌC HIỂU/i.test(l.text)) { curSec = 'DOC_HIEU'; curPassage = null; curQ = null; continue; }
      if (/^TƯ DUY KHOA HỌC/i.test(l.text)) { curSec = 'KHOA_HOC'; curPassage = null; curQ = null; continue; }

      if (curSec !== 'TOAN' && /^(Đọc văn bản|Đọc đoạn|Dựa vào thông tin)/i.test(l.text)) {
        curQ = null;
        passageCounter++;
        curPassage = {
          id: `${tag.toUpperCase()}_${curSec}_P${passageCounter}`,
          section: curSec,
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

      const qm = l.text.match(/^Câu\s+(\d+)\s*[:.]\s*(.*)$/i);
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
          section: curSec,
          passageId: curPassage && curPassage.section === curSec ? curPassage.id : null,
          lines: [qm[2].trim()],
          startPage: pd.pageNum,
          startY: l.yNorm,
          endPage: doc.numPages,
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
    for (const im of pd.imgs) {
      const pos = pd.pageNum + (im.y1 + im.y2) / 2;
      let matched = false;
      for (const p of passages) {
        const pStart = p.startPage + p.startY - 0.02;
        const pEnd = (p.firstQPage ?? doc.numPages) + (p.firstQY ?? 1.0);
        if (pos >= pStart && pos < pEnd) {
          p.figures.push(await cropBox300(pd.pageNum, im, p.id.toLowerCase()));
          matched = true;
          break;
        }
      }
      if (!matched) {
        for (const q of questions) {
          if (pos >= q.startPage + q.startY - 0.02 && pos < q.endPage + q.endY) {
            q.figures.push(await cropBox300(pd.pageNum, im, `${q.section.toLowerCase()}_q${q.qNum}`));
            break;
          }
        }
      }
    }
  }

  const pMap = new Map(passages.map((p) => [p.id, p]));
  return questions.map((q) => {
    const p = q.passageId ? pMap.get(q.passageId) : null;
    const ansRaw = (ansSections[q.section]?.get(q.qNum) || 'CHUA_CO_DAP_AN').trim();
    const parsed = parseQuestionBody(q.lines.join('\n').trim(), ansRaw);
    const passageText = p ? p.lines.join('\n').trim() : '';
    return {
      section: q.section,
      ...(q.section === 'KHOA_HOC' ? { subject: inferSubject(passageText + ' ' + parsed.content) } : {}),
      ...(p
        ? {
            passage_id: p.id,
            passage_text: passageText,
            passage_figures: p.figures,
          }
        : {}),
      topic: q.section === 'TOAN' ? 'Dai_so_Day_so_So_hoc' : q.section === 'DOC_HIEU' ? 'Chi_tiet' : 'Thi_nghiem_Nghien_cuu',
      difficulty: 'M2',
      question_type: parsed.question_type,
      figures: q.figures,
      content: parsed.content,
      options: parsed.options,
      answer: parsed.answer,
      format_note: '',
      solution: `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${q.section} · **Cấp độ 2: Tư duy suy luận**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện đề bài và quy tắc All-or-Nothing.\n**3. Các bước suy luận chi tiết:**\nĐáp án chuẩn theo bảng đáp án SSTUDY: **${typeof parsed.answer === 'string' ? parsed.answer : JSON.stringify(parsed.answer)}**.`,
      source_pdf: srcLabel,
    };
  });
}

const SPECS = [
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 1/ĐỀ 1_.pdf', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 1/ĐÁP ÁN ĐỀ 1.pdf', 'sstudy1', 'ĐỀ SSTUDY - Đề 1'],
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 2/ĐỀ 2.pdf', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 2/ĐÁP ÁN ĐỀ 2.pdf', 'sstudy2', 'ĐỀ SSTUDY - Đề 2'],
  ['pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 3/ĐỀ 3.pdf', 'pdf_inbox/gdrive/ĐỀ SSTUDY/ĐỀ SSTUDY/ĐỀ 3/ĐÁP ÁN ĐỀ 3.pdf', 'sstudy3', 'ĐỀ SSTUDY - Đề 3'],
];

const targetSources = new Set(SPECS.map((s) => s[3]));
const toan = loadJson(path.join(BANK, 'toan.json')).filter((q) => !targetSources.has(q.source_pdf));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json')).filter((q) => !targetSources.has(q.source_pdf));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter((q) => !targetSources.has(q.source_pdf));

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
for (const [ep, ap, tag, lbl] of SPECS) {
  const items = await extractSstudyExam(path.join(ROOT, ep), path.join(ROOT, ap), tag, lbl);
  for (const raw of items) {
    if (!raw.content || raw.content.length < 5) continue;
    const k = raw.content.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
    if (k.length > 20 && seenContent.has(k)) { sk++; continue; }
    if (k.length > 20) seenContent.add(k);
    const item = { id: allocId(), ...raw };
    if (item.section === 'TOAN') { toan.push(item); aT++; }
    else if (item.section === 'DOC_HIEU') { docHieu.push(item); aD++; }
    else { khoaHoc.push(item); aK++; }
  }
}

fs.writeFileSync(path.join(BANK, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
console.log(`SSTUDY 1-3 -> +TOAN:${aT}, +DOC_HIEU:${aD}, +KHOA_HOC:${aK}, SkippedDups:${sk} | Totals: TOAN=${toan.length}, DOC_HIEU=${docHieu.length}, KHOA_HOC=${khoaHoc.length}, ALL=${toan.length + docHieu.length + khoaHoc.length}`);
