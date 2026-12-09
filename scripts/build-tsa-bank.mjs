import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const SCRATCH =
  'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/scratch';
const PDF_MAP = {
  aeck1:
    'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/.user_uploaded/media_1796828524986_efdf939a.pdf',
  aeck3:
    'C:/Users/HTPC/.gemini/antigravity/brain/dd1285b7-50d3-4b24-b7c1-5b85ff54d628/.user_uploaded/media_1796828524978_f732a00f.pdf',
};
const IMG_OUT_DIR = path.join(ROOT, 'public', 'exam-images', 'tsa-ptk');
fs.mkdirSync(IMG_OUT_DIR, { recursive: true });

let nextId = 100001;
const usedIds = new Set();
const allocId = () => {
  while (usedIds.has(nextId)) nextId++;
  usedIds.add(nextId);
  return nextId++;
};

const mapToanTopic = (t, text = '') => {
  if (t === 'GT' || t === 'Giai_tich_Ham_so') return 'Giai_tich_Ham_so';
  if (t === 'THXS' || t === 'To_hop_Xac_suat_Thong_ke') return 'To_hop_Xac_suat_Thong_ke';
  if (t === 'HH' || t === 'Hinh_hoc_Oxyz') return 'Hinh_hoc_Oxyz';
  if (t === 'DS' || t === 'Dai_so_Day_so_So_hoc') return 'Dai_so_Day_so_So_hoc';
  const s = text.toLowerCase();
  if (/xác suất|tổ hợp|chỉnh hợp|hoán vị|nhị thức|biến cố|thống kê|trung vị/.test(s)) {
    return 'To_hop_Xac_suat_Thong_ke';
  }
  if (/oxyz|không gian|lăng trụ|hình chóp|tứ diện|nón|trụ|mặt cầu|mặt phẳng|vectơ|khoảng cách/.test(s)) {
    return 'Hinh_hoc_Oxyz';
  }
  if (/đạo hàm|tích phân|nguyên hàm|cực trị|đồng biến|nghịch biến|tiệm cận|lim|logarit|hàm số/.test(s)) {
    return 'Giai_tich_Ham_so';
  }
  return 'Dai_so_Day_so_So_hoc';
};

const mapDocTopic = (text = '') => {
  const s = text.toLowerCase();
  if (/ý chính|tiêu đề|nhan đề|nội dung chính/.test(s)) return 'Y_chinh_Tieu_de';
  if (/từ\s*"|cụm từ|nghĩa là|ám chỉ/.test(s)) return 'Tu_vung_Ngu_canh';
  if (/cấu trúc|chức năng của đoạn|mục đích/.test(s)) return 'Cau_truc_Doan';
  if (/giọng điệu|thái độ|quan điểm của tác giả/.test(s)) return 'Giong_dieu_Thai_do';
  if (/suy ra|hàm ý|ngụ ý/.test(s)) return 'Suy_luan_Ham_y';
  if (/lập luận|bằng chứng|phản bác/.test(s)) return 'Danh_gia_Lap_luan';
  return 'Chi_tiet';
};

const mapKhoaHocTopic = (text = '') => {
  const s = text.toLowerCase();
  if (/quan điểm|tranh luận|học sinh\s*[12]|nhà khoa học\s*[12]/.test(s)) return 'Tranh_luan_Quan_diem';
  if (/thí nghiệm|ống nghiệm|quy trình|đối chứng/.test(s)) return 'Thi_nghiem_Nghien_cuu';
  return 'Bieu_do_So_lieu';
};

const mapQType = (t) => {
  if (t === 'multiple_choice_multi' || t === 'multi_choice' || t === 'Chon_nhieu_dap_an') {
    return 'Chon_nhieu_dap_an';
  }
  if (t === 'true_false' || t === 'Dung_Sai_4_y') return 'Dung_Sai_4_y';
  if (t === 'drag_drop' || t === 'Keo_tha') return 'Keo_tha';
  if (t === 'short_answer' || t === 'Dien_dap_an_ngan') return 'Dien_dap_an_ngan';
  return 'Trac_nghiem_1_dap_an';
};

const bank = [];

// 1. Ingest SHIBA 02 (100 questions across TOAN, DOC_HIEU, KHOA_HOC)
const shibaPath = path.join(ROOT, 'public', 'exams', 'tsa-2027-shiba-02.json');
if (fs.existsSync(shibaPath)) {
  const shiba = JSON.parse(fs.readFileSync(shibaPath, 'utf8'));
  let dlIdx = 1;
  let khIdx = 1;

  for (const sec of shiba.sections || []) {
    const secKey = sec.section_id || sec.type || '';
    const section =
      secKey === 'MATH_THINKING'
        ? 'TOAN'
        : secKey === 'READING_COMP'
        ? 'DOC_HIEU'
        : 'KHOA_HOC';

    const pMap = new Map();
    for (const p of sec.passages || []) {
      const code =
        section === 'DOC_HIEU'
          ? `DL_${String(dlIdx++).padStart(2, '0')}`
          : /biểu đồ/i.test(p.title || '')
          ? `BH_${String(khIdx++).padStart(2, '0')}`
          : `TN_${String(khIdx++).padStart(2, '0')}`;
      pMap.set(p.id || p.passage_id, { code, p });
    }

    for (const q of sec.questions || []) {
      const pid = q.passageId || q.passage_id;
      const pInfo = pid ? pMap.get(pid) : null;
      const qType = mapQType(q.type || q.question_type);
      const topic =
        section === 'TOAN'
          ? mapToanTopic('', q.prompt || q.question_text || '')
          : section === 'DOC_HIEU'
          ? mapDocTopic(q.prompt || q.question_text || '')
          : mapKhoaHocTopic(`${q.prompt || q.question_text || ''} ${pInfo?.p?.title || ''}`);

      let correctAnswer = q.correctAnswer ?? q.correctOption ?? 'CHƯA CÓ ĐÁP ÁN GỐC';
      if (qType === 'Chon_nhieu_dap_an' || qType === 'Dien_dap_an_ngan') {
        const arr = q.correctAnswers || (Array.isArray(q.correctAnswer) ? q.correctAnswer : null);
        if (arr && arr.length > 0) {
          correctAnswer = qType === 'Dien_dap_an_ngan' ? arr[0] : arr;
        }
      } else if (qType === 'Dung_Sai_4_y' && Array.isArray(q.statements)) {
        const m = {};
        for (const st of q.statements) m[st.id] = Boolean(st.correct);
        correctAnswer = m;
      } else if (qType === 'Keo_tha' && Array.isArray(q.blanks)) {
        const m = {};
        for (const b of q.blanks) m[b.id] = b.correctWord;
        correctAnswer = m;
      }

      bank.push({
        id: allocId(),
        section,
        topic,
        difficulty: qType === 'Dung_Sai_4_y' || qType === 'Keo_tha' ? 'M2' : 'M1',
        question_type: qType,
        ...(pInfo
          ? {
              group_id: pInfo.code,
              group_title: pInfo.p.title,
              group_content: pInfo.p.content,
              group_images: pInfo.p.images,
            }
          : {}),
        prompt: q.prompt || q.question_text || '',
        images: q.images,
        options: q.options,
        statements: q.statements,
        wordBank: q.wordBank,
        blanks: q.blanks,
        correctAnswer,
        acceptedAnswers: q.acceptedAnswers || q.correctAnswers,
        roundingNote:
          qType === 'Dung_Sai_4_y' || qType === 'Chon_nhieu_dap_an' || qType === 'Keo_tha'
            ? 'Quy tắc All-or-Nothing: phải đúng toàn bộ các ý/ô.'
            : '',
        explanation: q.explanation,
        sourceExam: shiba.title || 'SHIBA 02 - TSA 2027',
      });
    }
  }
}

// 2. Render 300-DPI cropped figures for PTK batches & ingest scratch/de_04_05.json + de_14_15.json
const pdfDocs = {};
const pageCache = new Map();
const SCALE_300 = 300 / 72;

async function cropFigure300Dpi(pageFile, boxNorm, outName) {
  const m = pageFile.match(/^(aeck\d)_p(\d+)\.png$/);
  if (!m) return null;
  const [, tag, pStr] = m;
  const pageNum = Number(pStr);
  const outPath = path.join(IMG_OUT_DIR, outName);
  const publicUrl = `/exam-images/tsa-ptk/${outName}`;
  if (fs.existsSync(outPath)) return publicUrl;

  if (!pdfDocs[tag] && PDF_MAP[tag]) {
    const data = new Uint8Array(fs.readFileSync(PDF_MAP[tag]));
    pdfDocs[tag] = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  }
  const doc = pdfDocs[tag];
  if (!doc) return null;

  const cacheKey = `${tag}_${pageNum}`;
  let fullCanvas = pageCache.get(cacheKey);
  if (!fullCanvas) {
    const page = await doc.getPage(pageNum);
    const vp = page.getViewport({ scale: SCALE_300 });
    fullCanvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = fullCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pageCache.set(cacheKey, fullCanvas);
  }

  const [x0, y0, x1, y1] = boxNorm;
  const pad = 20;
  const sx = Math.max(0, Math.floor(x0 * fullCanvas.width) - pad);
  const sy = Math.max(0, Math.floor(y0 * fullCanvas.height) - pad);
  const ex = Math.min(fullCanvas.width, Math.ceil(x1 * fullCanvas.width) + pad);
  const ey = Math.min(fullCanvas.height, Math.ceil(y1 * fullCanvas.height) + pad);
  const cw = Math.max(10, ex - sx);
  const ch = Math.max(10, ey - sy);

  const cropCanvas = createCanvas(cw, ch);
  const cropCtx = cropCanvas.getContext('2d');
  cropCtx.drawImage(fullCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
  fs.writeFileSync(outPath, cropCanvas.toBuffer('image/png'));
  return publicUrl;
}

const ptkFiles = ['de_04_05.json', 'de_14_15.json'];
for (const fname of ptkFiles) {
  const fp = path.join(SCRATCH, fname);
  if (!fs.existsSync(fp)) continue;
  const items = JSON.parse(fs.readFileSync(fp, 'utf8'));
  for (const raw of items) {
    let images;
    if (raw.figure?.pageFile && Array.isArray(raw.figure?.boxNorm)) {
      const imgName = `de${String(raw.examNum).padStart(2, '0')}_q${String(raw.qNum).padStart(2, '0')}.png`;
      const url = await cropFigure300Dpi(raw.figure.pageFile, raw.figure.boxNorm, imgName);
      if (url) images = [url];
    }
    const qType = mapQType(raw.question_type);
    bank.push({
      id: allocId(),
      section: 'TOAN',
      topic: mapToanTopic(raw.topic, raw.prompt),
      difficulty: ['M1', 'M2', 'M3'].includes(raw.difficulty) ? raw.difficulty : 'M2',
      question_type: qType,
      prompt: raw.prompt,
      ...(images ? { images } : {}),
      ...(raw.options ? { options: raw.options } : {}),
      ...(raw.statements ? { statements: raw.statements } : {}),
      ...(raw.wordBank ? { wordBank: raw.wordBank } : {}),
      ...(raw.blanks ? { blanks: raw.blanks } : {}),
      correctAnswer: raw.correctAnswer ?? 'CHƯA CÓ ĐÁP ÁN GỐC',
      ...(raw.acceptedAnswers ? { acceptedAnswers: raw.acceptedAnswers } : {}),
      roundingNote: raw.roundingNote || '',
      ...(raw.explanation ? { explanation: raw.explanation } : {}),
      sourceExam: `40 Đề TSA Phạm Tú Khanh - Đề ${String(raw.examNum).padStart(2, '0')}`,
    });
  }
}

const outPath = path.join(ROOT, 'public', 'tsa-math-bank.json');
fs.writeFileSync(outPath, JSON.stringify(bank, null, 2), 'utf8');

const counts = {
  total: bank.length,
  TOAN: bank.filter((q) => q.section === 'TOAN').length,
  DOC_HIEU: bank.filter((q) => q.section === 'DOC_HIEU').length,
  KHOA_HOC: bank.filter((q) => q.section === 'KHOA_HOC').length,
};
console.log('Built public/tsa-math-bank.json:', JSON.stringify(counts));
