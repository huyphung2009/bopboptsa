import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
const IMG_DIR = path.join(ROOT, 'public', 'exam-images', 'bedu');
fs.mkdirSync(IMG_DIR, { recursive: true });

let toan = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), 'utf8'));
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
    .slice(0, 100);

const existingMap = new Map();
for (const q of toan) {
  existingMap.set(normKey(q.content), q.id);
}

const mapTopic = (text) => {
  const s = text.toLowerCase();
  if (/xác suất|tổ hợp|chỉnh hợp|hoán vị|nhị thức|biến cố|thống kê|trung vị|cách chọn|sắp xếp|gieo/.test(s)) {
    return 'To_hop_Xac_suat_Thong_ke';
  }
  if (/oxyz|không gian|lăng trụ|hình chóp|tứ diện|nón|trụ|mặt cầu|mặt phẳng|vectơ|khoảng cách|hình phẳng|elip|parabol/.test(s)) {
    return 'Hinh_hoc_Oxyz';
  }
  if (/đạo hàm|tích phân|nguyên hàm|cực trị|đồng biến|nghịch biến|tiệm cận|lim|logarit|hàm số|đồ thị/.test(s)) {
    return 'Giai_tich_Ham_so';
  }
  return 'Dai_so_Day_so_So_hoc';
};

const mapQType = (text) => {
  if (/xét tính đúng,?\s*sai|mệnh đề\s+đúng\s+sai/i.test(text)) return 'Dung_Sai_4_y';
  if (/kéo\s*thả|điền từ|ô trống/i.test(text)) return 'Keo_tha';
  if (/A\.\s+.*B\.\s+/s.test(text)) {
    if (/chọn\s*(các|nhiều|2|3)/i.test(text)) return 'Chon_nhieu_dap_an';
    return 'Trac_nghiem_1_dap_an';
  }
  return 'Dien_dap_an_ngan';
};

const beduFiles = fs
  .readdirSync(path.join(ROOT, 'pdf_inbox', 'tsa'))
  .filter((f) => /^BEDU \d+\.pdf$/i.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

let totalAdded = 0;
let totalDups = 0;
const SCALE_200 = 200 / 72; // crisp figure page capture

for (const fname of beduFiles) {
  const inPath = path.join(ROOT, 'pdf_inbox', 'tsa', fname);
  const procPath = path.join(ROOT, 'processed_pdfs', fname);
  const tag = fname.replace(/\.pdf$/i, '').toLowerCase().replace(/\s+/g, '_');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(inPath)), verbosity: 0 }).promise;

  let combined = '';
  const pageHasFig = new Set();
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const ops = await page.getOperatorList();
    for (const fn of ops.fnArray) {
      if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject) {
        pageHasFig.add(p);
        break;
      }
    }
    const tc = await page.getTextContent();
    const txt = tc.items
      .map((i) => i.str)
      .join(' ')
      .replace(/THẤT BẠI trong chuẩn bị là chuẩn bị cho một THẤT BẠI/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    combined += `\n[[PAGE_${p}]] ${txt}`;
  }

  const qMatches = [...combined.matchAll(/Câu\s+(\d+)\s*\.\s*(?:\([^)]+\)\s*)?/gi)];
  const renderedPages = new Map();

  // Remove any prior entries from this BEDU file
  toan = toan.filter((q) => q.source_pdf !== fname);

  for (let i = 0; i < qMatches.length; i++) {
    const start = qMatches[i].index;
    const end = i + 1 < qMatches.length ? qMatches[i + 1].index : combined.length;
    const rawSlice = combined.slice(start, end);
    const pMatch = rawSlice.match(/\[\[PAGE_(\d+)\]\]/);
    const qPage = pMatch ? Number(pMatch[1]) : 1;

    const content = rawSlice
      .replace(/\[\[PAGE_\d+\]\]/g, '')
      .replace(/^Câu\s+\d+\s*\.\s*(?:\([^)]+\)\s*)?/i, '')
      .replace(/…{5,}\s*HẾT\s*…{5,}/gi, '')
      .replace(/HƯỚNG DẪN GIẢI CHI TIẾT[\s\S]*$/i, '')
      .trim();
    if (!content) continue;

    const needsFig =
      pageHasFig.has(qPage) ||
      /hình vẽ|đồ thị|bảng biến thiên|hình bên|hình sau|chuỗi hình/i.test(content);
    let figures = [];
    if (needsFig) {
      if (!renderedPages.has(qPage)) {
        const outName = `${tag}_p${String(qPage).padStart(2, '0')}.png`;
        const outPath = path.join(IMG_DIR, outName);
        if (!fs.existsSync(outPath)) {
          const page = await doc.getPage(qPage);
          const vp = page.getViewport({ scale: SCALE_200 });
          const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
        }
        renderedPages.set(qPage, `/exam-images/bedu/${outName}`);
      }
      figures = [renderedPages.get(qPage)];
    }

    const qType = mapQType(content);
    const key = normKey(content);
    const dupOf = existingMap.get(key) || null;
    if (dupOf) totalDups++;
    const newId = allocId();
    if (!dupOf) existingMap.set(key, newId);

    toan.push({
      id: newId,
      section: 'TOAN',
      topic: mapTopic(content),
      difficulty: qType === 'Dung_Sai_4_y' || qType === 'Keo_tha' ? 'M2' : 'M1',
      question_type: qType,
      figures,
      content,
      options: null,
      answer: 'CHUA_CO_DAP_AN',
      format_note:
        qType === 'Dung_Sai_4_y' || qType === 'Chon_nhieu_dap_an' || qType === 'Keo_tha'
          ? 'Quy tắc All-or-Nothing. Đề gốc chưa kèm đáp án.'
          : 'Đề gốc chưa kèm đáp án.',
      solution: '',
      source_pdf: fname,
      ...(dupOf ? { duplicate_of: dupOf } : {}),
    });
    totalAdded++;
  }

  fs.renameSync(inPath, procPath);
}

fs.writeFileSync(path.join(BANK_DIR, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
console.log(`Processed ${beduFiles.length} BEDU PDFs -> Added: ${totalAdded} | Duplicates marked: ${totalDups} | Total toan.json: ${toan.length}`);
