import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, 'bank');
const GDRIVE_DIR = path.join(ROOT, 'pdf_inbox', 'gdrive');

let toan = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'toan.json'), 'utf8'));
let docHieu = JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'doc_hieu.json'), 'utf8'));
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
    .slice(0, 105);

const existingBySection = {
  TOAN: new Map(toan.map((q) => [normKey(q.content), q.id])),
  DOC_HIEU: new Map(docHieu.map((q) => [normKey(q.content), q.id])),
  KHOA_HOC: new Map(khoaHoc.map((q) => [normKey(q.content), q.id])),
};

// Hash processed_pdfs too so we detect exact file matches with already-processed PDFs
const knownFileHashes = new Map();
if (fs.existsSync(path.join(ROOT, 'processed_pdfs'))) {
  for (const f of fs.readdirSync(path.join(ROOT, 'processed_pdfs'))) {
    const fp = path.join(ROOT, 'processed_pdfs', f);
    if (fs.statSync(fp).isFile()) {
      const h = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex').slice(0, 16);
      knownFileHashes.set(h, `processed_pdfs/${f}`);
    }
  }
}

function walkPdfs(dir) {
  const res = [];
  if (!fs.existsSync(dir)) return res;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) res.push(...walkPdfs(full));
    else if (ent.name.toLowerCase().endsWith('.pdf')) res.push(full);
  }
  return res;
}

const SKIP_BOOK_FOLDERS = ['Sách TSA']; // Large textbooks/books can be handled separately if needed
const allPdfs = walkPdfs(GDRIVE_DIR).filter((fp) => {
  const rel = path.relative(GDRIVE_DIR, fp);
  return !SKIP_BOOK_FOLDERS.some((b) => rel.startsWith(b + path.sep));
});

function detectSectionFromPathAndText(relPath, text) {
  const p = relPath.toLowerCase();
  const t = text.toLowerCase();
  if (/đọc hiểu|doc hieu/.test(p)) return 'DOC_HIEU';
  if (/khoa học|khoa hoc|tư duy khoa học/.test(p)) return 'KHOA_HOC';
  if (/toán|toan|aecK|sstudy|bmc|ilp|bài toán/.test(p)) {
    if (/đoạn trích|bài đọc/.test(t) && !/hàm số|tích phân|tọa độ/.test(t)) return 'DOC_HIEU';
    return 'TOAN';
  }
  if (/thí nghiệm|vi khuẩn|phản ứng hóa|điện trở|quang hợp/.test(t)) return 'KHOA_HOC';
  if (/đoạn văn|ý chính|tác giả|ngữ liệu/.test(t)) return 'DOC_HIEU';
  return 'TOAN';
}

function classifyToanTopic(text) {
  const s = text.toLowerCase();
  if (/xác suất|tổ hợp|chỉnh hợp|hoán vị|nhị thức|biến cố|thống kê|trung vị/.test(s)) return 'To_hop_Xac_suat_Thong_ke';
  if (/oxyz|không gian|lăng trụ|hình chóp|tứ diện|nón|trụ|mặt cầu|mặt phẳng|vectơ|khoảng cách/.test(s)) return 'Hinh_hoc_Oxyz';
  if (/đạo hàm|tích phân|nguyên hàm|cực trị|đồng biến|nghịch biến|tiệm cận|lim|logarit|hàm số/.test(s)) return 'Giai_tich_Ham_so';
  return 'Dai_so_Day_so_So_hoc';
}

function classifyDocTopic(text) {
  const s = text.toLowerCase();
  if (/ý chính|tiêu đề|nhan đề/.test(s)) return 'Y_chinh_Tieu_de';
  if (/từ\s*"|cụm từ|nghĩa là|ám chỉ/.test(s)) return 'Tu_vung_Ngu_canh';
  if (/cấu trúc|chức năng của đoạn/.test(s)) return 'Cau_truc_Doan';
  if (/giọng điệu|thái độ/.test(s)) return 'Giong_dieu_Thai_do';
  if (/suy ra|hàm ý|ngụ ý/.test(s)) return 'Suy_luan_Ham_y';
  if (/lập luận|bằng chứng/.test(s)) return 'Danh_gia_Lap_luan';
  return 'Chi_tiet';
}

function classifyKhoaHocSubj(text) {
  const s = text.toLowerCase();
  if (/vi khuẩn|tế bào|enzyme|gen|adn|arn|quang hợp|hô hấp|sinh thái|tiến hóa/.test(s)) return 'SINH';
  if (/nguyên tử|mol|dung dịch|axit|bazơ|phản ứng|kết tủa|oxi hóa|kim loại|ester/.test(s)) return 'HOA';
  return 'LY';
}

function classifyKhoaHocTopic(text) {
  const s = text.toLowerCase();
  if (/quan điểm|tranh luận|học sinh\s*[12]|nhà khoa học/.test(s)) return 'Tranh_luan_Quan_diem';
  if (/thí nghiệm|ống nghiệm|quy trình/.test(s)) return 'Thi_nghiem_Nghien_cuu';
  return 'Bieu_do_So_lieu';
}

function classifyQType(text) {
  if (/đúng\s*\/?\s*sai|mệnh đề.*đúng.*sai/i.test(text)) return 'Dung_Sai_4_y';
  if (/kéo\s*thả|điền từ|ô trống/i.test(text)) return 'Keo_tha';
  if (/A\.\s+.*B\.\s+/s.test(text)) {
    if (/chọn\s*(các|nhiều|2|3)/i.test(text)) return 'Chon_nhieu_dap_an';
    return 'Trac_nghiem_1_dap_an';
  }
  return 'Dien_dap_an_ngan';
}

const stats = {
  filesScanned: allPdfs.length,
  filesParsed: 0,
  filesFailed: [],
  exactFileDuplicates: [],
  added: { TOAN: 0, DOC_HIEU: 0, KHOA_HOC: 0 },
  dupQuestionsMarked: { TOAN: 0, DOC_HIEU: 0, KHOA_HOC: 0 },
};

const alreadySources = new Set([
  ...toan.map((q) => q.source_pdf),
  ...docHieu.map((q) => q.source_pdf),
  ...khoaHoc.map((q) => q.source_pdf),
]);

let clusterSeq = 100;

for (const fp of allPdfs) {
  const rel = `gdrive/${path.relative(GDRIVE_DIR, fp).replace(/\\/g, '/')}`;
  if (alreadySources.has(rel)) continue;

  try {
    const buf = fs.readFileSync(fp);
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const dupFileOf = knownFileHashes.get(hash) || null;
    if (dupFileOf) {
      stats.exactFileDuplicates.push({ file: rel, duplicate_of: dupFileOf, sha256_prefix: hash });
    } else {
      knownFileHashes.set(hash, rel);
    }

    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
    let combined = '';
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const txt = tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
      combined += `\n[[PAGE_${p}]] ${txt}`;
    }

    const qMatches = [...combined.matchAll(/C\s*â\s*u\s+(\d+)\s*[.:]/gi)];
    if (qMatches.length === 0) continue;

    stats.filesParsed++;
    const fileSec = detectSectionFromPathAndText(rel, combined.slice(0, 3000));
    const pid = `${fileSec === 'DOC_HIEU' ? 'DL' : 'KH'}_GD_${clusterSeq++}`;

    for (let i = 0; i < qMatches.length; i++) {
      const start = qMatches[i].index;
      const end = i + 1 < qMatches.length ? qMatches[i + 1].index : combined.length;
      const content = combined
        .slice(start, end)
        .replace(/\[\[PAGE_\d+\]\]/g, '')
        .replace(/^C\s*â\s*u\s+\d+\s*[.:]\s*/i, '')
        .trim();
      if (content.length < 12) continue;

      const sec = detectSectionFromPathAndText(rel, content);
      const qType = classifyQType(content);
      const key = normKey(content);
      const dupOf = existingBySection[sec].get(key) || null;
      const newId = allocId();
      if (!dupOf) existingBySection[sec].set(key, newId);
      else stats.dupQuestionsMarked[sec]++;

      const base = {
        id: newId,
        section: sec,
        difficulty: qType === 'Dung_Sai_4_y' || qType === 'Keo_tha' ? 'M2' : 'M1',
        question_type: qType,
        content,
        options: null,
        answer: 'CHUA_CO_DAP_AN',
        format_note: dupFileOf ? `File trùng SHA256 với ${dupFileOf}` : '',
        solution: '',
        source_pdf: rel,
        ...(dupOf ? { duplicate_of: dupOf } : {}),
        ...(dupFileOf ? { duplicate_file_of: dupFileOf } : {}),
      };

      if (sec === 'TOAN') {
        toan.push({ ...base, topic: classifyToanTopic(content), figures: [] });
        stats.added.TOAN++;
      } else if (sec === 'DOC_HIEU') {
        docHieu.push({
          ...base,
          passage_id: pid,
          passage_text: '',
          topic: classifyDocTopic(content),
        });
        stats.added.DOC_HIEU++;
      } else {
        khoaHoc.push({
          ...base,
          subject: classifyKhoaHocSubj(content),
          passage_id: pid,
          passage_text: '',
          figures: [],
          topic: classifyKhoaHocTopic(content),
        });
        stats.added.KHOA_HOC++;
      }
    }
  } catch (err) {
    stats.filesFailed.push({ file: rel, error: err.message });
  }
}

fs.writeFileSync(path.join(BANK_DIR, 'toan.json'), JSON.stringify(toan, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK_DIR, 'doc_hieu.json'), JSON.stringify(docHieu, null, 2), 'utf8');
fs.writeFileSync(path.join(BANK_DIR, 'khoa_hoc.json'), JSON.stringify(khoaHoc, null, 2), 'utf8');

// Update duplicates_report.json
const prevDupReport = fs.existsSync(path.join(BANK_DIR, 'duplicates_report.json'))
  ? JSON.parse(fs.readFileSync(path.join(BANK_DIR, 'duplicates_report.json'), 'utf8'))
  : { exact_pdf_duplicates: [], duplicate_questions: [] };

const allDupQs = [...toan, ...docHieu, ...khoaHoc]
  .filter((q) => q.duplicate_of)
  .map((q) => ({
    id: q.id,
    section: q.section,
    duplicate_of: q.duplicate_of,
    source_pdf: q.source_pdf,
    preview: q.content.slice(0, 100),
  }));

fs.writeFileSync(
  path.join(BANK_DIR, 'duplicates_report.json'),
  JSON.stringify(
    {
      exact_pdf_duplicates: [
        ...(prevDupReport.exact_pdf_duplicates || []),
        ...stats.exactFileDuplicates,
      ],
      duplicate_question_count: allDupQs.length,
      duplicate_questions: allDupQs,
    },
    null,
    2
  ),
  'utf8'
);

// Sync unified public/tsa-math-bank.json
const webBank = [...toan, ...docHieu, ...khoaHoc].map((q) => ({
  id: q.id,
  section: q.section,
  topic: q.topic,
  difficulty: q.difficulty,
  question_type: q.question_type,
  group_id: q.passage_id || undefined,
  group_content: q.passage_text || undefined,
  group_images: q.figures?.length ? q.figures : undefined,
  prompt: q.content,
  images: q.figures?.length ? q.figures : undefined,
  correctAnswer: q.answer === 'CHUA_CO_DAP_AN' ? 'CHƯA CÓ ĐÁP ÁN GỐC' : q.answer,
  roundingNote: q.format_note || undefined,
  explanation: q.solution || undefined,
  sourceExam: q.source_pdf,
}));
fs.writeFileSync(path.join(ROOT, 'public', 'tsa-math-bank.json'), JSON.stringify(webBank, null, 2), 'utf8');

console.log('Drive ingest stats:', JSON.stringify(stats, null, 2));
console.log('Bank totals -> TOAN:', toan.length, '| DOC_HIEU:', docHieu.length, '| KHOA_HOC:', khoaHoc.length, '| TOTAL:', webBank.length);
