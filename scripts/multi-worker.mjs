import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const envTxt = fs.existsSync(path.join(ROOT, '.env')) ? fs.readFileSync(path.join(ROOT, '.env'), 'utf8') : '';
const getEnv = (k) => (envTxt.match(new RegExp(`^${k}=(.+)`, 'm'))?.[1] || process.env[k] || '').trim();

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const PROVIDER = args.provider || 'github';
const TARGET_FILE = args.file || 'khoa_hoc.json';
const OFFSET = Number(args.offset || 0);
const LIMIT = Number(args.limit || 9999);

const CONFIGS = {
  cf_llama: {
    url: 'https://api.cloudflare.com/client/v4/accounts/' + getEnv('CF_ACCOUNT_ID') + '/ai/v1/chat/completions',
    key: getEnv('CF_API_TOKEN'),
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  cf_qwen: {
    url: 'https://api.cloudflare.com/client/v4/accounts/' + getEnv('CF_ACCOUNT_ID') + '/ai/v1/chat/completions',
    key: getEnv('CF_API_TOKEN'),
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  cf_deepseek: {
    url: 'https://api.cloudflare.com/client/v4/accounts/' + getEnv('CF_ACCOUNT_ID') + '/ai/v1/chat/completions',
    key: getEnv('CF_API_TOKEN'),
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  cohere: {
    url: 'https://api.cohere.ai/compatibility/v1/chat/completions',
    key: getEnv('COHERE_API_KEY'),
    model: 'command-a-03-2025',
  },
  mistral3:{url:'https://api.mistral.ai/v1/chat/completions',key:getEnv('MISTRAL_API_KEY'),model:'ministral-8b-latest'},
  mistral2:{url:'https://api.mistral.ai/v1/chat/completions',key:getEnv('MISTRAL_API_KEY'),model:'open-mistral-nemo'},
  mistral: {
    url: 'https://api.mistral.ai/v1/chat/completions',
    key: getEnv('MISTRAL_API_KEY'),
    model: 'mistral-small-latest',
  },
  sambanova: {
    url: 'https://api.sambanova.ai/v1/chat/completions',
    key: getEnv('SAMBANOVA_API_KEY'),
    model: 'Meta-Llama-3.3-70B-Instruct',
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    key: getEnv('GEMINI_API_KEY'),
    model: 'gemini-2.5-flash',
  },
  github: {
    url: 'https://models.github.ai/inference/chat/completions',
    key: getEnv('GITHUB_TOKEN'),
    model: 'openai/gpt-4o-mini',
  },
};

const cfg = CONFIGS[PROVIDER];
if (!cfg || !cfg.key) {
  console.error(`Thieu API key trong .env cho: ${PROVIDER}`);
  process.exit(1);
}

const NEED_ANS = (q) => !q.answer || String(q.answer).includes('CHUA_CO_DAP_AN') || String(q.answer).includes('CHƯA');
const NEED_SOL = (q) => !q.solution || q.solution.trim().length < 150 || /chưa kèm lời giải chuẩn/i.test(q.solution);

const origCode = fs.existsSync(path.join(ROOT, 'scripts', 'gemini-solve-missing.mjs'))
  ? fs.readFileSync(path.join(ROOT, 'scripts', 'gemini-solve-missing.mjs'), 'utf8') : '';
const sysMatch = origCode.match(/text:\s*`([\s\S]*?)DỮ LIỆU CẦN GIẢI:/);
const SYSTEM_RULES = sysMatch ? sysMatch[1].trim() : 'Bạn là chuyên gia giải đề TSA Bách khoa. Trả về JSON array thuần túy gồm id, difficulty, answer, solution chuẩn LaTeX.';

async function callAI(batch) {
  const promptObj = batch.map(q => ({
    id: q.id, section: q.section, subject: q.subject, topic: q.topic,
    question_type: q.question_type, passage_text: q.passage_text?.slice(0, 3500) || null,
    content: q.content, options: q.options || null,
    existing_answer: NEED_ANS(q) ? null : q.answer,
  }));

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(cfg.url, {
        method: 'POST',
        signal: AbortSignal.timeout(90000),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.key}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.15,
          messages: [{ role: 'user', content: `${SYSTEM_RULES}\n\nDỮ LIỆU CẦN GIẢI:\n${JSON.stringify(promptObj)}` }],
        }),
      });
      if (!res.ok) {
        console.warn(`[${PROVIDER}] HTTP ${res.status}: ${(await res.text()).slice(0, 100)}`);
        await new Promise(r => setTimeout(r, 3000 * attempt));
        continue;
      }
      const data = await res.json();
      let raw = (data?.choices?.[0]?.message?.content || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      try { return JSON.parse(raw); } catch { return JSON.parse(raw.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
    } catch (err) {
      console.warn(`[${PROVIDER}] Retry ${attempt}: ${err.message}`);
      await new Promise(r => setTimeout(r, 2500 * attempt));
    }
  }
  return [];
}

const srcPath = path.join(BANK, TARGET_FILE);
const shardPath = path.join(BANK, `shard_${PROVIDER}_${TARGET_FILE}`);
const allItems = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const todo = allItems.filter(q => NEED_ANS(q) || NEED_SOL(q)).slice(OFFSET, OFFSET + LIMIT);

const solvedMap = fs.existsSync(shardPath) ? JSON.parse(fs.readFileSync(shardPath, 'utf8')) : {};
console.log(`[${PROVIDER.toUpperCase()} - ${cfg.model}] Bat dau xu ly ${TARGET_FILE} (offset=${OFFSET}, tong=${todo.length} cau)`);

for (let i = 0; i < todo.length; i += 4) {
  const batch = todo.slice(i, i + 4).filter(q => !solvedMap[q.id]);
  if (batch.length === 0) continue;
  const res = await callAI(batch);
  for (const r of res) {
    if (r?.id && r?.solution) solvedMap[r.id] = r;
  }
  fs.writeFileSync(shardPath, JSON.stringify(solvedMap, null, 2), 'utf8');
  console.log(`  [${PROVIDER}] batch ${Math.floor(i / 4) + 1}/${Math.ceil(todo.length / 4)} -> xong +${res.length} (tong: ${Object.keys(solvedMap).length})`);
  await new Promise(r => setTimeout(r, 1500));
}
console.log(`[${PROVIDER}] HOAN TAT! Da luu tai ${shardPath}`);







