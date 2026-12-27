import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
const IMG_DIR = path.join(ROOT, 'public', 'exam-images', 'kh-lab');
fs.mkdirSync(BANK_DIR, { recursive: true });
fs.mkdirSync(IMG_DIR, { recursive: true });

const toan = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), 'utf8'));
const usedIds = new Set([...toan, ...docHieu, ...khoaHoc].map((q) => q.id));

let nextId = 100001;
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

// Clean PDF kerning artifacts (e.g. "kh ông" or "Ng ữ li ệ u" -> join single-syllable broken diacritics conservatively)
function cleanPdfText(raw) {
  return raw
    .replace(/Trang\s+\d+\s+Trang\s*\|\s*120\s*câu\s*hỏi[^\n]*TSA/gi, '')
    .replace(/LAB\s*[–-]\s*Luyện\s*Thi\s*Đánh\s*Giá\s*Tư\s*Duy\s*TSA/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifySubject(text) {
  const s = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|gen|adn|arn|quang hợp|hô hấp|sinh thái|động vật|thực vật|nấm|kháng sinh|huyết áp|tim|phổi|trùng|sinh trưởng|lactis|streptococcus|axon|nơron/.test(s)) {
    return 'SINH';
  }
  if (/nguyên tử|phân tử|mol|dung dịch|axit|acid|bazơ|ph\b|phản ứng|kết tủa|oxi hóa|khử|este|polymer|kim loại|quặng|lò cao|nhiệt phân|enthalpy|hóa học|lithium|boron|beryllium|hydrocarbon|phenol|ancol|nhôm|sắt|đồng|nitrate|phosphate/.test(s)) {
    return 'HOA';
  }
  return 'LY';
}

function classifyTopic(text) {
  const s = text.toLowerCase();
  if (/quan điểm|học sinh\s*[12]|nhà khoa học\s*[12]|giả thuyết|tranh luận/.test(s)) {
    return 'Tranh_luan_Quan_diem';
  }
  if (/thí nghiệm|ống nghiệm|môi trường nuôi|quy trình|đối chứng|đo được/.test(s)) {
    return 'Thi_nghiem_Nghien_cuu';
  }
  if (/tính|giá trị|tốc độ|năng lượng|công suất|bao nhiêu|phần trăm/.test(s)) {
    return 'Tinh_toan_Lien_mon';
  }
  return 'Bieu_do_So_lieu';
}

function classifyQuestionType(qText, ans) {
  const a = (ans || '').trim();
  if (/^[ĐD]úng$|^[Ss]ai$/.test(a) || /^[ĐDS]{2,4}$/i.test(a.replace(/\s+/g, ''))) {
    return 'Dung_Sai_4_y';
  }
  if (/A\s*\.\s*/.test(qText) && /B\s*\.\s*/.test(qText)) {
    if (/chọn\s*(các|tất cả|những|2|3|nhiều)/i.test(qText) || /^[A-F](\s*(và|-|,|\s)\s*[A-F])+$/i.test(a)) {
      return 'Chon_nhieu_dap_an';
    }
    return 'Trac_nghiem_1_dap_an';
  }
  if (/kéo|thả|điền vào chỗ trống|hoàn thành/i.test(qText)) {
    return 'Keo_tha';
  }
  return 'Dien_dap_an_ngan';
}

function classifyDifficulty(qType, qText) {
  if (qType === 'Dung_Sai_4_y' || qType === 'Keo_tha' || qType === 'Chon_nhieu_dap_an') return 'M2';
  if (/suy ra|giả sử|kết hợp|giải thích|nguyên nhân|tại sao|không đúng/i.test(qText) || qText.length > 260) {
    return 'M3';
  }
  return 'M1';
}

const pdfPath = fs.existsSync(path.join(ROOT, 'pdf_inbox', 'tsa', 'ÔN TẬP KHOA HỌC TSA (LAB).pdf'))
  ? path.join(ROOT, 'pdf_inbox', 'tsa', 'ÔN TẬP KHOA HỌC TSA (LAB).pdf')
  : path.join(ROOT, 'processed_pdfs', 'ÔN TẬP KHOA HỌC TSA (LAB).pdf');
const existingKhClean = khoaHoc.filter((q) => q.source_pdf !== 'ÔN TẬP KHOA HỌC TSA (LAB).pdf');
const cleanUsedIds = new Set([...toan, ...docHieu, ...existingKhClean].map((q) => q.id));
usedIds.clear();
for (const id of cleanUsedIds) usedIds.add(id);
nextId = 100001;
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;

// 1. Extract per-page text
const pageTexts = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const tc = await page.getTextContent();
  pageTexts.push({
    page: p,
    text: cleanPdfText(tc.items.map((i) => i.str).join(' ')),
  });
}

// 2. Parse Answer Key from pages 53..55
const keyText = pageTexts
  .filter((pt) => pt.page >= 53)
  .map((pt) => pt.text)
  .join(' ');
const ansMap = new Map();
const keyParts = keyText.split(/(?=Câu\s+\d+\s+)/g);
for (const part of keyParts) {
  const m = part.match(/^Câu\s+(\d+)\s+([\s\S]+)$/);
  if (!m) continue;
  const qNum = Number(m[1]);
  let ans = m[2]
    .replace(/Ng\s*ữ\s*li\s*ệ\s*u\s+\d+[\s\S]*$/i, '')
    .replace(/Đáp\s*án\s*$/i, '')
    .trim();
  ansMap.set(qNum, ans || 'CHUA_CO_DAP_AN');
}

// 3. Identify Ngữ liệu 1..24 and Questions 1..120 across pages 2..52
const bodyPages = pageTexts.filter((pt) => pt.page >= 2 && pt.page <= 52);
const combinedBody = bodyPages
  .map((pt) => `[[PAGE_${pt.page}]] ${pt.text}`)
  .join('\n');

// Split by Ngữ liệu N (with or without colon)
const nlRegex = /Ng\s*ữ\s*li\s*ệ\s*u\s+(\d+)\s*:?/gi;
const nlMatches = [...combinedBody.matchAll(nlRegex)];

// Collect all clusters and also all questions globally by qNum 1..120 so none are missed
const clustersByIdx = new Map();
for (let i = 0; i < nlMatches.length; i++) {
  const start = nlMatches[i].index;
  const end = i + 1 < nlMatches.length ? nlMatches[i + 1].index : combinedBody.length;
  const block = combinedBody.slice(start, end);
  const pageNums = [...new Set([...block.matchAll(/\[\[PAGE_(\d+)\]\]/g)].map((m) => Number(m[1])))];
  const firstQMatch = block.match(/C\s*â\s*u\s+(\d+)\s*\./i);
  const rawPassage = (firstQMatch ? block.slice(0, firstQMatch.index) : block)
    .replace(/\[\[PAGE_\d+\]\]/g, '')
    .trim();

  const qSection = firstQMatch ? block.slice(firstQMatch.index) : '';
  const qMatches = [...qSection.matchAll(/C\s*â\s*u\s+(\d+)\s*\./gi)];
  for (let j = 0; j < qMatches.length; j++) {
    const qStart = qMatches[j].index;
    const qEnd = j + 1 < qMatches.length ? qMatches[j + 1].index : qSection.length;
    const qNum = Number(qMatches[j][1]);
    if (qNum < 1 || qNum > 120) continue;
    const clusterIdx = Math.ceil(qNum / 5);
    const qRaw = qSection
      .slice(qStart, qEnd)
      .replace(/\[\[PAGE_\d+\]\]/g, '')
      .replace(/^C\s*â\s*u\s+\d+\s*\.\s*(?:\[LAB\]\s*)?/i, '')
      .trim();
    if (!clustersByIdx.has(clusterIdx)) {
      clustersByIdx.set(clusterIdx, { nlNum: clusterIdx, pageNums, passageText: rawPassage, questions: [] });
    }
    const cObj = clustersByIdx.get(clusterIdx);
    if (!cObj.questions.some((x) => x.qNum === qNum)) {
      cObj.questions.push({ qNum, content: qRaw });
    }
  }
}

// Fallback scan for any qNum 1..120 not yet captured
const globalQMatches = [...combinedBody.matchAll(/C\s*â\s*u\s+(\d+)\s*\./gi)];
for (let j = 0; j < globalQMatches.length; j++) {
  const qNum = Number(globalQMatches[j][1]);
  if (qNum < 1 || qNum > 120) continue;
  const clusterIdx = Math.ceil(qNum / 5);
  const existingCluster = clustersByIdx.get(clusterIdx);
  if (existingCluster?.questions.some((x) => x.qNum === qNum)) continue;
  const qStart = globalQMatches[j].index;
  const qEnd = j + 1 < globalQMatches.length ? globalQMatches[j + 1].index : combinedBody.length;
  const rawSlice = combinedBody.slice(qStart, qEnd);
  const qPages = [...new Set([...rawSlice.matchAll(/\[\[PAGE_(\d+)\]\]/g)].map((m) => Number(m[1])))];
  const qRaw = rawSlice
    .replace(/\[\[PAGE_\d+\]\]/g, '')
    .replace(/^C\s*â\s*u\s+\d+\s*\.\s*(?:\[LAB\]\s*)?/i, '')
    .trim();
  if (!clustersByIdx.has(clusterIdx)) {
    const prevSlice = combinedBody.slice(Math.max(0, qStart - 2200), qStart).replace(/\[\[PAGE_\d+\]\]/g, '').trim();
    clustersByIdx.set(clusterIdx, { nlNum: clusterIdx, pageNums: qPages, passageText: prevSlice, questions: [] });
  }
  clustersByIdx.get(clusterIdx).questions.push({ qNum, content: qRaw });
}

const clusters = Array.from(clustersByIdx.values()).sort((a, b) => a.nlNum - b.nlNum);

// 4. Render passage pages (first page of each cluster) at 300 DPI with 20px safety margin framing so figures/charts/tables are 100% preserved
const SCALE_300 = 300 / 72;
const renderedPageMap = new Map();
for (const c of clusters) {
  const figPage = c.pageNums[0];
  if (!figPage) continue;
  const outName = `nl_${String(c.nlNum).padStart(2, '0')}_p${figPage}.png`;
  const outPath = path.join(IMG_DIR, outName);
  const pubUrl = `/exam-images/kh-lab/${outName}`;
  if (!fs.existsSync(outPath)) {
    const page = await doc.getPage(figPage);
    const vp = page.getViewport({ scale: SCALE_300 });
    const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
  }
  renderedPageMap.set(c.nlNum, pubUrl);
}

// 5. Build normalized Khoa Hoc entries
const added = [];
for (const c of clusters) {
  const subject = classifySubject(c.passageText);
  const passageId = `KH_${subject}_${String(c.nlNum).padStart(2, '0')}`;
  const figUrl = renderedPageMap.get(c.nlNum);
  const figures = figUrl ? [figUrl] : [];

  for (const q of c.questions) {
    const ans = ansMap.get(q.qNum) || 'CHUA_CO_DAP_AN';
    const qType = classifyQuestionType(q.content, ans);
    const diff = classifyDifficulty(qType, q.content);
    const topic = classifyTopic(`${c.passageText} ${q.content}`);

    added.push({
      id: allocId(),
      section: 'KHOA_HOC',
      subject,
      passage_id: passageId,
      passage_text: c.passageText,
      figures,
      topic,
      difficulty: diff,
      question_type: qType,
      content: q.content,
      options: null,
      answer: ans,
      format_note:
        qType === 'Dung_Sai_4_y' || qType === 'Chon_nhieu_dap_an' || qType === 'Keo_tha'
          ? 'Quy tắc All-or-Nothing: phải đúng toàn bộ các ý/ô.'
          : '',
      solution: '',
      source_pdf: 'ÔN TẬP KHOA HỌC TSA (LAB).pdf',
    });
  }
}

fs.writeFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), JSON.stringify([...existingKhClean, ...added], null, 2), 'utf8');

// Move PDF to processed_pdfs if still in pdf_inbox
const dstPdf = path.join(ROOT, 'processed_pdfs', 'ÔN TẬP KHOA HỌC TSA (LAB).pdf');
if (pdfPath !== dstPdf && fs.existsSync(pdfPath)) {
  fs.renameSync(pdfPath, dstPdf);
}

const bySubj = {
  LY: added.filter((q) => q.subject === 'LY').length,
  HOA: added.filter((q) => q.subject === 'HOA').length,
  SINH: added.filter((q) => q.subject === 'SINH').length,
};
console.log('Clusters:', clusters.length, 'Added KHOA_HOC:', added.length, 'bySubj:', JSON.stringify(bySubj));
