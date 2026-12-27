import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';

const toan = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'doc_hieu.json'), 'utf8'));
let khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), 'utf8'));
const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => q.id));

let nextId = 100001;
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

const normKey = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .slice(0, 110);

const existingKhMap = new Map();
for (const q of khoaHoc) {
  existingKhMap.set(normKey(q.content), q.id);
}

function classifySubject(text, forceSubj) {
  if (forceSubj) return forceSubj;
  const s = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|gen|adn|arn|quang hợp|hô hấp|sinh thái|động vật|thực vật|nấm|tiến hóa|chủng loại|đột biến|di truyền|sinh học|mammuthus/.test(s)) {
    return 'SINH';
  }
  if (/nguyên tử|phân tử|mol|dung dịch|axit|acid|bazơ|ph\b|phản ứng|kết tủa|oxi hóa|khử|este|polymer|kim loại|quặng|nhiệt phân|enthalpy|hóa học|ester|amin|peptit/.test(s)) {
    return 'HOA';
  }
  return 'LY';
}

function classifyTopic(text) {
  const s = text.toLowerCase();
  if (/quan điểm|học sinh\s*[12]|nhà khoa học\s*[12]|giả thuyết|tranh luận/.test(s)) {
    return 'Tranh_luan_Quan_diem';
  }
  if (/thí nghiệm|ống nghiệm|quy trình|đối chứng|đo được/.test(s)) {
    return 'Thi_nghiem_Nghien_cuu';
  }
  if (/tính|giá trị|tốc độ|năng lượng|công suất|bao nhiêu|phần trăm/.test(s)) {
    return 'Tinh_toan_Lien_mon';
  }
  return 'Bieu_do_So_lieu';
}

function classifyQuestionType(qText) {
  if (/Đúng\s+Sai/i.test(qText) && /(?:a\)|1\)|•)/.test(qText)) return 'Dung_Sai_4_y';
  if (/A\s*\.\s*/.test(qText) && /B\s*\.\s*/.test(qText)) {
    if (/chọn\s*(các|tất cả|những|2|3|nhiều)/i.test(qText)) return 'Chon_nhieu_dap_an';
    return 'Trac_nghiem_1_dap_an';
  }
  if (/kéo|thả|điền vào chỗ trống|hoàn thành/i.test(qText)) return 'Keo_tha';
  return 'Dien_dap_an_ngan';
}

async function processKhoaHocPdf({ pdfName, imgFolder, forceSubj, clusterPrefix }) {
  const inPath = path.join(ROOT, 'pdf_inbox', 'tsa', pdfName);
  const procPath = path.join(ROOT, 'processed_pdfs', pdfName);
  const srcPath = fs.existsSync(inPath) ? inPath : procPath;
  if (!fs.existsSync(srcPath)) return { added: 0, dups: 0 };

  const outImgDir = path.join(ROOT, 'public', 'exam-images', imgFolder);
  fs.mkdirSync(outImgDir, { recursive: true });

  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(srcPath)), verbosity: 0 }).promise;
  let combined = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const txt = tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
    combined += `\n[[PAGE_${p}]] ${txt}`;
  }

  // Split by Câu <n>.
  const qMatches = [...combined.matchAll(/C\s*â\s*u\s+(\d+)\s*[.:]/gi)];
  const parsed = [];
  let clusterIdx = 0;
  let lastPassage = '';
  let lastPage = 1;

  for (let i = 0; i < qMatches.length; i++) {
    const qNum = Number(qMatches[i][1]);
    const start = qMatches[i].index;
    const end = i + 1 < qMatches.length ? qMatches[i + 1].index : combined.length;
    const rawSlice = combined.slice(start, end);
    const pMatch = rawSlice.match(/\[\[PAGE_(\d+)\]\]/);
    const qPage = pMatch ? Number(pMatch[1]) : lastPage;

    // Detect cluster reset (qNum === 1) or context before Câu 1
    if (qNum === 1 || i === 0) {
      clusterIdx++;
      const preStart = i === 0 ? 0 : qMatches[i - 1].index + 200;
      const preRaw = combined.slice(Math.max(0, start - 2000), start).replace(/\[\[PAGE_\d+\]\]/g, '').trim();
      lastPassage = preRaw.slice(-1500);
      lastPage = qPage;
    }

    // Check if an embedded "Đáp án: ..." appears inside rawSlice
    const ansMatch = rawSlice.match(/(?:Đáp\s*án|ĐA|Chọn)\s*[:\-]?\s*([A-D](?:\s*,\s*[A-D])*|[ĐDS]{2,4}|-?\d+(?:[.,]\d+)?)/i);
    const answer = ansMatch ? ansMatch[1].trim() : 'CHUA_CO_DAP_AN';

    const content = rawSlice
      .replace(/\[\[PAGE_\d+\]\]/g, '')
      .replace(/^C\s*â\s*u\s+\d+\s*[.:]\s*/i, '')
      .trim();

    parsed.push({
      clusterIdx,
      qPage,
      passagePage: lastPage,
      passageText: lastPassage,
      content,
      answer,
    });
  }

  // Render pages that start a cluster at 300 DPI so diagrams/charts are preserved 100%
  const SCALE_300 = 300 / 72;
  const pageUrlCache = new Map();
  for (const item of parsed) {
    if (!pageUrlCache.has(item.qPage)) {
      const outName = `p${String(item.qPage).padStart(2, '0')}.png`;
      const outPath = path.join(outImgDir, outName);
      if (!fs.existsSync(outPath)) {
        const page = await doc.getPage(item.qPage);
        const vp = page.getViewport({ scale: SCALE_300 });
        const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
      }
      pageUrlCache.set(item.qPage, `/exam-images/${imgFolder}/${outName}`);
    }
  }

  // Clean previous entries from same source_pdf so re-runs are idempotent
  khoaHoc = khoaHoc.filter((q) => q.source_pdf !== pdfName);

  let addedCount = 0;
  let dupCount = 0;
  for (const item of parsed) {
    const subject = classifySubject(`${item.passageText} ${item.content}`, forceSubj);
    const qType = classifyQuestionType(item.content);
    const key = normKey(item.content);
    const dupOf = existingKhMap.get(key) || null;
    if (dupOf) dupCount++;

    const newId = allocId();
    if (!dupOf) existingKhMap.set(key, newId);

    khoaHoc.push({
      id: newId,
      section: 'KHOA_HOC',
      subject,
      passage_id: `${clusterPrefix}_${subject}_${String(item.clusterIdx).padStart(2, '0')}`,
      passage_text: item.passageText,
      figures: [pageUrlCache.get(item.qPage)],
      topic: classifyTopic(`${item.passageText} ${item.content}`),
      difficulty: qType === 'Dung_Sai_4_y' || qType === 'Keo_tha' ? 'M2' : 'M1',
      question_type: qType,
      content: item.content,
      options: null,
      answer: item.answer,
      format_note:
        qType === 'Dung_Sai_4_y' || qType === 'Chon_nhieu_dap_an' || qType === 'Keo_tha'
          ? 'Quy tắc All-or-Nothing: phải đúng toàn bộ các ý/ô.'
          : '',
      solution: '',
      source_pdf: pdfName,
      ...(dupOf ? { duplicate_of: dupOf } : {}),
    });
    addedCount++;
  }

  if (srcPath === inPath && fs.existsSync(inPath)) {
    fs.renameSync(inPath, procPath);
  }
  return { added: addedCount, dups: dupCount };
}

const r1 = await processKhoaHocPdf({
  pdfName: 'TSA2026 TỔNG HỢP 3 ĐỢT - KHOA HỌC.pdf',
  imgFolder: 'kh-2026',
  forceSubj: null,
  clusterPrefix: 'KH26',
});
const r2 = await processKhoaHocPdf({
  pdfName: 'tsa-chu-de-3-dong-luc-hoc-chat-diem-hs.pdf',
  imgFolder: 'kh-aeck-ly',
  forceSubj: 'LY',
  clusterPrefix: 'KH_DLH',
});

fs.writeFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');
console.log('TSA2026 KH:', r1, '| AECK Ly:', r2, '| Total khoa_hoc.json:', khoaHoc.length);
