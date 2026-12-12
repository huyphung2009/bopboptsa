import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const acc = env.match(/^CF_ACCOUNT_ID=(.+)/m)[1].trim();
const key = env.match(/^CF_API_TOKEN=(.+)/m)[1].trim();
const url = `https://api.cloudflare.com/client/v4/accounts/${acc}/ai/v1/chat/completions`;
const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const shard = 'bank/shard_cf_reverse.json';
const map = fs.existsSync(shard) ? JSON.parse(fs.readFileSync(shard, 'utf8')) : {};
const todo = [];

for (const f of ['toan.json', 'khoa_hoc.json', 'doc_hieu.json']) {
  for (const q of JSON.parse(fs.readFileSync('bank/' + f, 'utf8'))) {
    if (!q.answer || String(q.answer).trim() === '' || /CHUA|NULL/i.test(String(q.answer))) {
      todo.push(q);
    }
  }
}

todo.reverse();
console.log('[cf_reverse] Chay nguoc tu cuoi len:', todo.length, 'cau');

for (let i = 0; i < todo.length; i += 3) {
  const batch = todo.slice(i, i + 3).filter(q => !map[q.id]);
  if (!batch.length) continue;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 4000,
        messages: [{
          role: 'user',
          content: 'Giải chi tiết các câu TSA sau. Chỉ trả về JSON array thuần túy gồm id, difficulty, answer, solution (escape \\\\ trong LaTeX):\n' +
            JSON.stringify(batch.map(q => ({ id: q.id, type: q.type, content: q.content, options: q.options })))
        }]
      })
    });

    if (!res.ok) {
      console.log('[cf_reverse] Dung lai vi HTTP', res.status);
      break;
    }

    const data = await res.json();
    let raw = (data?.choices?.[0]?.message?.content || '').trim();
    const s = raw.indexOf('['), e = raw.lastIndexOf(']');
    if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);

    for (const x of JSON.parse(raw)) {
      if (x?.id && x?.answer) map[x.id] = x;
    }
    fs.writeFileSync(shard, JSON.stringify(map, null, 2));
    console.log('[cf_reverse] Batch', Math.floor(i / 3) + 1, '-> da luu:', Object.keys(map).length);
  } catch (err) {
    console.log('[cf_reverse] Thu lai batch:', err.message);
  }
}
