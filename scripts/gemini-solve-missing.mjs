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
const GEMINI_MODEL = ENV.GEMINI_MODEL || 'gemini-3.6-flash';

if (!GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY');
  process.exit(1);
}

const NEED_ANS = (q) =>
  !q.answer ||
  String(q.answer).includes('CHUA_CO_DAP_AN') ||
  String(q.answer).includes('CHÆ¯A');

const NEED_SOL = (q) =>
  !q.solution ||
  q.solution.trim().length < 150 ||
  /chÆ°a kÃ¨m lá»i giáº£i|ÄÃ¡p Ã¡n chuáº©n theo báº£ng Ä‘Ã¡p Ã¡n|Äá» gá»‘c chÆ°a kÃ¨m/i.test(q.solution);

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
      text: `Báº¡n lÃ  chuyÃªn gia giáº£i Ä‘á» ÄÃ¡nh giÃ¡ tÆ° duy TSA (ÄHBK HÃ  Ná»™i) theo chuáº©n Cáº©m nang TSA.
HÃ£y giáº£i CHÃNH XÃC tá»«ng cÃ¢u há»i trong JSON dÆ°á»›i Ä‘Ã¢y (dá»±a vÃ o Ä‘á» bÃ i, ngá»¯ liá»‡u chung trong "passages", vÃ  cÃ¡c hÃ¬nh áº£nh Ä‘Ã­nh kÃ¨m).

QUY Táº®C Báº®T BUá»˜C:
1. Chá»‰ tráº£ vá» má»™t JSON array thuáº§n tÃºy (khÃ´ng markdown fence), má»—i pháº§n tá»­ gá»“m:
   {
     "id": <sá»‘ nguyÃªn 6 chá»¯ sá»‘ khá»›p chÃ­nh xÃ¡c>,
     "difficulty": "M1" | "M2" | "M3",
     "answer": <Ä‘Ã¡p Ã¡n chuáº©n>,
     "solution": "<lá»i giáº£i chi tiáº¿t chuáº©n Cáº©m nang TSA báº±ng LaTeX $...$>"
   }
2. Náº¿u "existing_answer" Ä‘Ã£ cÃ³ giÃ¡ trá»‹ (khÃ¡c null), hÃ£y GIá»® NGUYÃŠN Ä‘Ã¡p Ã¡n Ä‘Ã³ (chá»‰ chuáº©n hÃ³a trÃ¬nh bÃ y náº¿u cáº§n) vÃ  viáº¿t lá»i giáº£i chi tiáº¿t chá»©ng minh cháº·t cháº½ dáº«n tá»›i Ä‘Ã¡p Ã¡n Ä‘Ã³. Náº¿u "existing_answer" lÃ  null, hÃ£y tá»± tÃ­nh toÃ¡n/suy luáº­n tháº­t chÃ­nh xÃ¡c Ä‘á»ƒ tÃ¬m Ä‘Ã¡p Ã¡n Ä‘Ãºng nháº¥t!
3. Äá»‹nh dáº¡ng "answer" theo loáº¡i cÃ¢u há»i:
   - Trac_nghiem_1_dap_an: "A" | "B" | "C" | "D"
   - Chon_nhieu_dap_an: ["A", "C"] (máº£ng chá»¯ cÃ¡i in hoa)
   - Dung_Sai_4_y: {"a": true, "b": false, "c": true, ...} (khá»›p Ä‘Ãºng id cÃ¡c Ã½ trong options)
   - Keo_tha / Dien_dap_an_ngan: chuá»—i Ä‘Ã¡p Ã¡n ngáº¯n gá»n, chÃ­nh xÃ¡c (vÃ­ dá»¥ "15" hoáº·c "0,36" hoáº·c "váº­t lÃ½ | nÄƒng lÆ°á»£ng")
4. Cáº¥u trÃºc "solution" (báº¯t buá»™c Ä‘á»§ 3 má»¥c, rÃµ rÃ ng, dá»… hiá»ƒu, cÃ³ cÃ´ng thá»©c LaTeX $...$):
   "**1. Nháº­n diá»‡n dáº¡ng bÃ i & Cáº¥p Ä‘á»™ tÆ° duy:** ...\\n**2. Dá»¯ kiá»‡n & Báº«y cáº§n lÆ°u Ã½:** ...\\n**3. CÃ¡c bÆ°á»›c suy luáº­n chi tiáº¿t:**\\n..."

Dá»® LIá»†U Cáº¦N GIáº¢I:
${JSON.stringify(promptObj)}`,
    },
  ];

  // Attach up to 8 images per batch so payload stays fast
  let imgCount = 0;
  for (const [u, part] of imgMap.entries()) {
    if (imgCount >= 8) break;
    parts.push({ text: `[HÃ¬nh áº£nh: ${u}]` });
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

