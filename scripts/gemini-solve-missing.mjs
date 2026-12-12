import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');

function loadEnv() {
  const env = {};
  const envPath = path.join(ROOT, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx > 0 && !line.trim().startsWith('#')) {
        env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }
  }
  return { ...env, ...process.env };
}

const ENV = loadEnv();
const GEMINI_API_KEY = ENV.GEMINI_API_KEY || ENV.VITE_GEMINI_API_KEY;
const GEMINI_MODEL = ENV.GEMINI_MODEL || 'gemini-flash-latest';

if (!GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY');
  process.exit(1);
}

const NEED_ANS = (q) =>
  !q.answer ||
  String(q.answer).includes('CHUA_CO_DAP_AN') ||
  String(q.answer).includes('CHƯA');

const NEED_SOL = (q) =>
  !q.solution ||
  q.solution.trim().length < 150 ||
  /chưa kèm lời giải|Đáp án chuẩn theo bảng đáp án|Đề gốc chưa kèm/i.test(q.solution);

function imgToPart(url) {
  if (!url || typeof url !== 'string') return null;
  const fp = path.join(ROOT, 'public', url.replace(/^\//, ''));
  if (!fs.existsSync(fp)) return null;
  const ext = path.extname(fp).toLowerCase();
  const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
  return {
    inlineData: {
      mimeType,
      data: fs.readFileSync(fp).toString('base64'),
    },
  };
}

async function solveBatch(batch) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  // Group shared passages & images once per batch to keep payload compact
  const passageMap = new Map();
  const imgMap = new Map();
  for (const q of batch) {
    if (q.passage_id && q.passage_text && !passageMap.has(q.passage_id)) {
      passageMap.set(q.passage_id, q.passage_text.slice(0, 4500));
    }
    for (const u of [...(q.passage_figures || []), ...(q.figures || [])]) {
      if (u && !imgMap.has(u)) {
        const p = imgToPart(u);
        if (p) imgMap.set(u, p);
      }
    }
  }

  const promptObj = {
    passages: Object.fromEntries(passageMap),
    questions: batch.map((q) => ({
      id: q.id,
      section: q.section,
      subject: q.subject || null,
      topic: q.topic || null,
      difficulty: q.difficulty || 'M2',
      question_type: q.question_type,
      passage_id: q.passage_id || null,
      figures: [...(q.passage_figures || []), ...(q.figures || [])],
      content: q.content,
      options: q.options || null,
      existing_answer: NEED_ANS(q) ? null : q.answer,
    })),
  };

  const parts = [
    {
      text: `Bạn là chuyên gia giải đề Đánh giá tư duy TSA (ĐHBK Hà Nội) theo chuẩn Cẩm nang TSA.
Hãy giải CHÍNH XÁC từng câu hỏi trong JSON dưới đây (dựa vào đề bài, ngữ liệu chung trong "passages", và các hình ảnh đính kèm).

QUY TẮC BẮT BUỘC:
1. Chỉ trả về một JSON array thuần túy (không markdown fence), mỗi phần tử gồm:
   {
     "id": <số nguyên 6 chữ số khớp chính xác>,
     "difficulty": "M1" | "M2" | "M3",
     "answer": <đáp án chuẩn>,
     "solution": "<lời giải chi tiết chuẩn Cẩm nang TSA bằng LaTeX $...$>"
   }
2. Nếu "existing_answer" đã có giá trị (khác null), hãy GIỮ NGUYÊN đáp án đó (chỉ chuẩn hóa trình bày nếu cần) và viết lời giải chi tiết chứng minh chặt chẽ dẫn tới đáp án đó. Nếu "existing_answer" là null, hãy tự tính toán/suy luận thật chính xác để tìm đáp án đúng nhất!
3. Định dạng "answer" theo loại câu hỏi:
   - Trac_nghiem_1_dap_an: "A" | "B" | "C" | "D"
   - Chon_nhieu_dap_an: ["A", "C"] (mảng chữ cái in hoa)
   - Dung_Sai_4_y: {"a": true, "b": false, "c": true, ...} (khớp đúng id các ý trong options)
   - Keo_tha / Dien_dap_an_ngan: chuỗi đáp án ngắn gọn, chính xác (ví dụ "15" hoặc "0,36" hoặc "vật lý | năng lượng")
4. Cấu trúc "solution" (bắt buộc đủ 3 mục, rõ ràng, dễ hiểu, có công thức LaTeX $...$):
   "**1. Nhận diện dạng bài & Cấp độ tư duy:** ...\\n**2. Dữ kiện & Bẫy cần lưu ý:** ...\\n**3. Các bước suy luận chi tiết:**\\n..."

DỮ LIỆU CẦN GIẢI:
${JSON.stringify(promptObj)}`,
    },
  ];

  // Attach up to 8 images per batch so payload stays fast
  let imgCount = 0;
  for (const [u, part] of imgMap.entries()) {
    if (imgCount >= 8) break;
    parts.push({ text: `[Hình ảnh: ${u}]` });
    parts.push(part);
    imgCount++;
  }

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(40000),
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      });
      if (!res.ok) {
        const errTxt = await res.text();
        if (res.status === 429 || res.status >= 500) {
          console.warn(`  Attempt ${attempt} HTTP ${res.status}: ${errTxt.slice(0, 120)}`);
          await new Promise((r) => setTimeout(r, 4000 * attempt));
          continue;
        }
        throw new Error(`HTTP ${res.status}: ${errTxt.slice(0, 200)}`);
      }
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      if (attempt === 4) {
        console.error('  Batch failed:', e.message);
        return [];
      }
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  return [];
}

const files = [
  path.join(BANK, 'toan.json'),
  path.join(BANK, 'doc_hieu.json'),
  path.join(BANK, 'khoa_hoc.json'),
];

const maxBatchesArg = parseInt(process.argv[2] || '9999', 10);
let totalBatches = 0;
let solvedCount = 0;

for (const fp of files) {
  const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const byId = new Map(arr.map((q) => [Number(q.id), q]));

  // Prioritize items missing answer first, then weak solutions
  const todo = [
    ...arr.filter((q) => NEED_ANS(q)),
    ...arr.filter((q) => !NEED_ANS(q) && NEED_SOL(q)),
  ];

  console.log(`\n${path.basename(fp)}: ${todo.length} items need answer/solution`);

  const BATCH_SIZE = 4;
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    if (totalBatches >= maxBatchesArg) break;
    const batch = todo.slice(i, i + BATCH_SIZE);
    totalBatches++;
    const results = await solveBatch(batch);
    let batchOk = 0;
    for (const r of results) {
      const target = byId.get(Number(r.id));
      if (!target) continue;
      if (NEED_ANS(target) && r.answer !== undefined && r.answer !== null && String(r.answer).trim() !== '') {
        target.answer = r.answer;
      }
      if (r.solution && String(r.solution).trim().length > 40) {
        target.solution = String(r.solution).trim();
        batchOk++;
        solvedCount++;
      }
      if (r.difficulty && ['M1', 'M2', 'M3'].includes(r.difficulty)) {
        target.difficulty = r.difficulty;
      }
    }
    fs.writeFileSync(fp, JSON.stringify(arr, null, 2), 'utf8');
    console.log(
      `  [${path.basename(fp)}] batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(todo.length / BATCH_SIZE)} -> updated ${batchOk}/${batch.length} (total solved: ${solvedCount})`
    );
    await new Promise((r) => setTimeout(r, 800));
  }
  if (totalBatches >= maxBatchesArg) break;
}

console.log(`\nDone! Total updated with detailed solutions/answers: ${solvedCount}`);
