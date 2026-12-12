import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const PDF_PATH = path.join(ROOT, 'pdf_inbox/gdrive/ĐỀ LAB/ĐỀ LAB/120 câu hỏi Tư Duy Khoa Học.pdf');
const IMG_OUT = path.join(ROOT, 'public', 'exam-images', 'tsa-lab120');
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
  if (/^Trang$/i.test(s)) return true;
  if (/^\d+\s*Trang\|/i.test(s)) return true;
  if (/^\|KỲ THI ĐÁNH GIÁ TƯ DUY/i.test(s)) return true;
  if (/^LAB\s*[–-]\s*(Luyện Thi|Kì Thi)/i.test(s)) return true;
  if (/^120 câu hỏi tư duy khoa học$/i.test(s)) return true;
  if (/^Liên hệ fanpage/i.test(s)) return true;
  if (/^KHÓA CHUYÊN ĐỀ ĐÁNH GIÁ TƯ DUY/i.test(s)) return true;
  if (/^www\.study\.hethonglab\.com/i.test(s)) return true;
  if (/^https:\/\/www\.facebook\.com\/labluyenthitsa/i.test(s)) return true;
  return false;
}

function loadJson(fp) {
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : [];
}

const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(PDF_PATH)), verbosity: 0 }).promise;
const numPages = doc.numPages;

// Step 1: Collect lines and candidate image boxes across all pages
const pagesData = [];
const boxFreq = new Map();

for (let p = 1; p <= numPages; p++) {
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const lines = [];
  let curY = null;
  let curLine = '';
  for (const it of tc.items) {
    const yTop = vp.height - it.transform[5];
    if (curY !== null && Math.abs(yTop - curY) > 4) {
      if (!isBoilerplate(curLine)) {
        lines.push({ text: curLine.trim(), yNorm: curY / vp.height, pageNum: p });
      }
      curLine = '';
    }
    curY = yTop;
    curLine += it.str;
  }
  if (!isBoilerplate(curLine)) {
    lines.push({ text: curLine.trim(), yNorm: (curY ?? 0) / vp.height, pageNum: p });
  }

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

// Filter out repeated watermark/logo boxes (>= 3 occurrences)
for (const pd of pagesData) {
  pd.imgs = pd.imgs.filter((im) => (boxFreq.get(im.sig) || 0) < 3);
}

// Step 2: Detect answer pages (pages >= 52 that have "Câu X ..." without "[LAB]")
const answerMap = new Map();
let answerStartPage = numPages + 1;
for (const pd of pagesData) {
  if (pd.pageNum >= 50) {
    const hasLab = pd.lines.some((l) => /\[LAB\]/.test(l.text));
    const hasAns = pd.lines.some((l) => /^Câu\s+\d+\s+[^.\[]/.test(l.text));
    if (!hasLab && hasAns) {
      answerStartPage = Math.min(answerStartPage, pd.pageNum);
    }
  }
}

let curAnsQ = null;
for (const pd of pagesData) {
  if (pd.pageNum < answerStartPage) continue;
  for (const l of pd.lines) {
    if (/^Ngữ liệu\s+\d+/i.test(l.text)) {
      curAnsQ = null;
      continue;
    }
    const m = l.text.match(/^Câu\s+(\d+)\s+(.+)$/);
    if (m) {
      curAnsQ = parseInt(m[1], 10);
      answerMap.set(curAnsQ, m[2].trim());
    } else if (curAnsQ !== null) {
      answerMap.set(curAnsQ, (answerMap.get(curAnsQ) + ' ' + l.text).trim());
    }
  }
}

// Step 3: Render and crop helper (300 DPI + 20px padding)
const pageCanvasCache = new Map();
async function cropBox300(pageNum, box, outName) {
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
  fs.writeFileSync(path.join(IMG_OUT, outName), crop.toBuffer('image/png'));
  return `/exam-images/tsa-lab120/${outName}`;
}

// Step 4: Parse passages & questions linearly from pages 2 .. answerStartPage - 1
// Every 5 questions (1-5, 6-10, ..., 116-120) form one passage group (Ngữ liệu 1..24).
const passages = [];
const questions = [];
let curPassage = null;
let curQuestion = null;

function ensurePassage(num, pageNum, yNorm, firstLine) {
  if (!curPassage || curPassage.num !== num) {
    curPassage = {
      num,
      title: firstLine || `Ngữ liệu ${num}`,
      lines: firstLine ? [firstLine] : [],
      startPage: pageNum,
      startY: yNorm,
      firstQPage: null,
      firstQY: null,
      figures: [],
    };
    passages.push(curPassage);
  } else if (firstLine) {
    curPassage.lines.push(firstLine);
  }
}

for (const pd of pagesData) {
  if (pd.pageNum < 2 || pd.pageNum >= answerStartPage) continue;
  for (const l of pd.lines) {
    const pm = l.text.match(/^Ngữ liệu\s+(\d+)\s*[:.\-]?\s*(.*)$/i);
    if (pm) {
      curQuestion = null;
      ensurePassage(parseInt(pm[1], 10), pd.pageNum, l.yNorm, l.text);
      continue;
    }
    const qm = l.text.match(/^Câu\s+(\d+)\.\s*(?:\[LAB\]\s*)?(.*)$/i);
    if (qm) {
      const qNum = parseInt(qm[1], 10);
      const pNum = Math.ceil(qNum / 5);
      ensurePassage(pNum, pd.pageNum, l.yNorm, '');
      if (curPassage.firstQPage === null) {
        curPassage.firstQPage = pd.pageNum;
        curPassage.firstQY = l.yNorm;
      }
      if (curQuestion) {
        curQuestion.endPage = pd.pageNum;
        curQuestion.endY = l.yNorm;
      }
      curQuestion = {
        qNum,
        passageNum: pNum,
        lines: [qm[2].trim()],
        startPage: pd.pageNum,
        startY: l.yNorm,
        endPage: answerStartPage - 1,
        endY: 1.0,
        figures: [],
      };
      questions.push(curQuestion);
      continue;
    }
    // Check if we finished a 5-question block (e.g. Q5, Q10, Q15...) and hit a new passage's text
    if (curQuestion && curQuestion.qNum % 5 === 0 && /^(Đọc đoạn|Dựa vào|Thí nghiệm|Trong một|Một nghiên cứu|BẢNG|Hình \d|Ngữ liệu)/i.test(l.text)) {
      curQuestion.endPage = pd.pageNum;
      curQuestion.endY = l.yNorm;
      curQuestion = null;
      ensurePassage(Math.floor(questions[questions.length - 1].qNum / 5) + 1, pd.pageNum, l.yNorm, l.text);
      continue;
    }
    if (curQuestion) {
      curQuestion.lines.push(l.text);
    } else if (curPassage) {
      curPassage.lines.push(l.text);
    }
  }
}

// Close last question
if (questions.length > 0 && passages.length > 0) {
  const lastQ = questions[questions.length - 1];
  lastQ.endPage = answerStartPage - 1;
  lastQ.endY = 1.0;
}

// Assign images to passages vs questions based on (pageNum, yCenter)
let figCounter = 1;
for (const pd of pagesData) {
  if (pd.pageNum < 2 || pd.pageNum >= answerStartPage) continue;
  for (const im of pd.imgs) {
    const yc = (im.y1 + im.y2) / 2;
    const pos = pd.pageNum + yc;
    let matched = false;
    // Check if inside a passage header (before firstQ)
    for (const p of passages) {
      const pStart = p.startPage + p.startY - 0.02;
      const pEnd = (p.firstQPage ?? answerStartPage) + (p.firstQY ?? 1.0);
      if (pos >= pStart && pos < pEnd) {
        const url = await cropBox300(pd.pageNum, im, `lab120_p${p.num}_${figCounter++}.png`);
        p.figures.push(url);
        matched = true;
        break;
      }
    }
    if (!matched) {
      // Find matching question
      for (const q of questions) {
        const qStart = q.startPage + q.startY - 0.02;
        const qEnd = q.endPage + q.endY;
        if (pos >= qStart && pos < qEnd) {
          const url = await cropBox300(pd.pageNum, im, `lab120_q${q.qNum}_${figCounter++}.png`);
          q.figures.push(url);
          matched = true;
          break;
        }
      }
    }
  }
}

function inferSubject(text) {
  const t = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|enzim|adn|arn|gen |di truyền|quang hợp|hô hấp|sinh trưởng|thực vật|động vật|quần thể|hệ sinh thái|tiêu hóa|tuần hoàn|thần kinh|kháng sinh|huyết/.test(t)) return 'SINH';
  if (/phản ứng|dung dịch|axit|acid|bazơ|kim loại|mol |nguyên tử|nguyên tố|alkane|methyl|este|chất béo|điện phân|pin điện|pH|nhiệt phân|xúc tác|hóa học|polime|polymer|khí lò cao|quặng/.test(t)) return 'HOA';
  return 'LY';
}

function inferTopic(text) {
  const t = text.toLowerCase();
  if (/bảng|đồ thị|biểu đồ|hình \d/.test(t)) return 'Bieu_do_So_lieu';
  if (/thí nghiệm|mẫu|ống nghiệm|đo được|quan sát/.test(t)) return 'Thi_nghiem_Nghien_cuu';
  return 'Tinh_toan_Lien_mon';
}

function parseQuestion(q, passage) {
  const rawText = q.lines.join('\n').trim();
  const ansRaw = (answerMap.get(q.qNum) || 'CHUA_CO_DAP_AN').trim();

  // Check Dung_Sai_4_y
  if (/Phát biểu\s+Đúng\s+Sai/i.test(rawText) || /\nĐúng\s+Sai\n/i.test(rawText)) {
    const parts = rawText.split(/(?:Phát biểu\s+)?Đúng\s+Sai/i);
    const stem = parts[0].trim();
    const stmtLines = (parts[1] || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const ids = ['a', 'b', 'c', 'd'];
    const statements = [];
    // Group wrapped statement lines heuristically: start new statement if previous ended with punctuation or length >= 4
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
    // Parse ansRaw like "DDDS" or "Đúng – Sai – Đúng"
    const ansChars = ansRaw.toUpperCase().replace(/[^DSĐ]/g, '');
    const ansObj = {};
    if (ansChars.length === statements.length) {
      for (let i = 0; i < statements.length; i++) {
        const isTrue = ansChars[i] === 'D' || ansChars[i] === 'Đ';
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

  // Check MCQ options A. ... B. ... C. ... D. ...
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
    const multiMatch = ansRaw.match(/^[A-F](?:\s*[-–,và]+\s*[A-F])+$/i) || /^[A-F]{2,5}$/.test(ansRaw.replace(/\s+/g, ''));
    if (multiMatch) {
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
    question_type: 'Dien_dap_an_ngan',
    content: rawText,
    options: null,
    answer: ansRaw,
  };
}

// Step 5: Merge into bank/khoa_hoc.json with dedup
const toan = loadJson(path.join(BANK, 'toan.json'));
const docHieu = loadJson(path.join(BANK, 'doc_hieu.json'));
const khoaHoc = loadJson(path.join(BANK, 'khoa_hoc.json')).filter(
  (q) => q.source_pdf !== 'ĐỀ LAB - 120 câu Tư Duy Khoa Học'
);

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

const passageMap = new Map(passages.map((p) => [p.num, p]));
let added = 0;
let skippedDup = 0;

for (const q of questions) {
  const p = passageMap.get(q.passageNum);
  const parsed = parseQuestion(q, p);
  const normKey = String(parsed.content || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 140);
  if (normKey.length > 20 && seenContent.has(normKey)) {
    skippedDup++;
    continue;
  }
  if (normKey.length > 20) seenContent.add(normKey);

  const passageText = p ? p.lines.join('\n').trim() : '';
  const subject = inferSubject(passageText + ' ' + parsed.content);
  const topic = inferTopic(passageText + ' ' + parsed.content);

  const item = {
    id: allocId(),
    section: 'KHOA_HOC',
    subject,
    ...(p
      ? {
          passage_id: `LAB120_KH_${p.num}`,
          passage_text: passageText,
          passage_figures: p.figures,
        }
      : {}),
    topic,
    difficulty: 'M2',
    question_type: parsed.question_type,
    figures: q.figures,
    content: parsed.content,
    options: parsed.options,
    answer: parsed.answer,
    format_note: '',
    solution: `**1. Nhận diện dạng bài & Cấp độ tư duy:** Tư duy Khoa học (${subject}) · ${topic} · **Cấp độ 2: Tư duy suy luận**.\n**2. Dữ kiện & Bẫy cần lưu ý:** Đối chiếu kỹ dữ kiện bài đọc/biểu đồ và lưu ý quy tắc All-or-Nothing.\n**3. Các bước suy luận chi tiết:**\nĐáp án chuẩn theo bảng đáp án LAB: **${typeof parsed.answer === 'string' ? parsed.answer : JSON.stringify(parsed.answer)}**.`,
    source_pdf: 'ĐỀ LAB - 120 câu Tư Duy Khoa Học',
  };
  khoaHoc.push(item);
  added++;
}

fs.writeFileSync(path.join(BANK, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
console.log(
  `LAB 120 Khoa Hoc -> Passages:${passages.length}, ParsedQ:${questions.length}, Answers:${answerMap.size}, +Added:${added}, SkippedDups:${skippedDup}, KHOA_HOC_TOTAL:${khoaHoc.length}`
);
