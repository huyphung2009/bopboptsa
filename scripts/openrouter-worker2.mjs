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
const OPENROUTER_API_KEY = ENV.OPENROUTER_API_KEY;
const MODELS = ['openrouter/free', 'nvidia/nemotron-3-super-vl:free'];

const origCode = fs.readFileSync(path.join(ROOT, 'scripts', 'gemini-solve-missing.mjs'), 'utf8');
const sysMatch = origCode.match(/text:\s*`([\s\S]*?)DỮ LIỆU CẦN GIẢI:/);
const SYSTEM_RULES = sysMatch ? sysMatch[1].trim() : 'Bạn là chuyên gia giải đề TSA. Trả về JSON array thuần túy gồm id, difficulty, answer, solution.';

const NEED_ANS = (q) =>
  !q.answer ||
  String(q.answer).includes('CHUA_CO_DAP_AN') ||
  String(q.answer).includes('CHƯA');

const NEED_SOL = (q) =>
  !q.solution ||
  q.solution.trim().length < 150 ||
  /chưa kèm lời giải chuẩn theo bảng đáp án gốc chưa kèm/i.test(q.solution);

function imgToDataUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const fp = path.join(ROOT, 'public', url.replace(/^\/+/, ''));
  if (!fs.existsSync(fp)) return null;
  const ext = path.extname(fp).toLowerCase();
  const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
  return `data:${mimeType};base64,${fs.readFileSync(fp).toString('base64')}`;
}

async function solveBatch(batch, batchIdx) {
  const endpoint = 'https://openrouter.ai/api/v1/chat/completions';
  const passageMap = new Map();
  const imgMap = new Map();

  for (const q of batch) {
    if (q.passage_id && q.passage_text && !passageMap.has(q.passage_id)) {
      passageMap.set(q.passage_id, q.passage_text.slice(0, 4500));
    }
    for (const u of [...(q.passage_figures || []), ...(q.figures || [])]) {
      if (u && !imgMap.has(u)) {
        const p = imgToDataUrl(u);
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

  const userContent = [
    {
      type: 'text',
      text: `${SYSTEM_RULES}\n\nDỮ LIỆU CẦN GIẢI:\n${JSON.stringify(promptObj)}`,
    },
  ];

  let imgCount = 0;
  for (const [u, dataUrl] of imgMap.entries()) {
    if (imgCount >= 8) break;
    userContent.push({ type: 'text', text: `[Hình ảnh: ${u}]` });
    userContent.push({ type: 'image_url', image_url: { url: dataUrl } });
    imgCount++;
  }

  for (let attempt = 1; attempt <= 6; attempt++) {
    const model = MODELS[(batchIdx + attempt - 1) % MODELS.length];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(120000),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'HTTP-Referer': 'https://bopboptsa.vercel.app',
          'X-Title': 'BopBop TSA Worker 2',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          messages: [{ role: 'user', content: userContent }],
        }),
      });

      if (!res.ok) {
        const errTxt = await res.text();
        console.warn(`  [Worker2 - ${model}] Attempt ${attempt} HTTP ${res.status}: ${errTxt.slice(0, 120)}`);
        await new Promise((r) => setTimeout(r, 2000 * attempt));
        continue;
      }

      const data = await res.json();
      let rawText = data?.choices?.[0]?.message?.content || '';
      rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const firstBracket = rawText.indexOf('[');
      const lastBracket = rawText.lastIndexOf(']');
      if (firstBracket !== -1 && lastBracket !== -1) {
        rawText = rawText.slice(firstBracket, lastBracket + 1);
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = JSON.parse(rawText.replace(/\\(?!["\\/bfnrtu])/g, '\\\\'));
      }
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      console.warn(`  [Worker2] Attempt ${attempt} error: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  return [];
}

const files = [
  path.join(BANK, 'doc_hieu.json'),
  path.join(BANK, 'khoa_hoc.json'),
];

let solvedCount = 0;
let batchIdx = 0;

for (const fp of files) {
  const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const byId = new Map(arr.map((q) => [Number(q.id), q]));

  const todo = [
    ...arr.filter((q) => NEED_ANS(q)),
    ...arr.filter((q) => !NEED_ANS(q) && NEED_SOL(q)),
  ];

  console.log(`\n[Worker 2] ${path.basename(fp)}: ${todo.length} items need answer/solution`);

  const BATCH_SIZE = 4;
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    const batch = todo.slice(i, i + BATCH_SIZE);
    batchIdx++;
    const results = await solveBatch(batch, batchIdx);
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
      `  [Worker 2 - ${path.basename(fp)}] batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(todo.length / BATCH_SIZE)} -> updated ${batchOk}/${batch.length} (total: ${solvedCount})`
    );
    await new Promise((r) => setTimeout(r, 1000));
  }
}

console.log(`\n[Worker 2] Done! Total updated: ${solvedCount}`);


