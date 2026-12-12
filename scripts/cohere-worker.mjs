import fs from 'fs';

const API_KEY = 'R52QZighsA0mW8xwzea4tnAs9G4cnkBjJClQfdHp1IIZQ5';
const shard = 'bank/shard_extra_cohere.json';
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
console.log('[cohere] Chay nguoc tu cuoi len:', todo.length, 'cau');

for (let i = 0; i < todo.length; i += 3) {
  const batch = todo.slice(i, i + 3).filter(q => !map[q.id]);
  if (!batch.length) continue;

  const res = await fetch('https://api.cohere.ai/compatibility/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'command-a-03-2025',
      temperature: 0.1,
      messages: [{
        role: 'user',
        content: 'Giải chi tiết các câu TSA sau. Chỉ trả về JSON array thuần túy gồm id, difficulty, answer, solution (escape \\\\ trong LaTeX):\n' +
          JSON.stringify(batch.map(q => ({ id: q.id, type: q.type, content: q.content, options: q.options })))
      }]
    })
  });

  if (!res.ok) {
    console.log('[cohere] Dung lai vi HTTP', res.status, await res.text());
    break;
  }

  const data = await res.json();
  let raw = (data?.choices?.[0]?.message?.content || '').trim();
  const s = raw.indexOf('['), e = raw.lastIndexOf(']');
  if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);

  try {
    for (const x of JSON.parse(raw)) {
      if (x?.id && x?.answer) map[x.id] = x;
    }
    fs.writeFileSync(shard, JSON.stringify(map, null, 2));
    console.log('[cohere] Batch', Math.floor(i / 3) + 1, '-> da luu:', Object.keys(map).length);
  } catch {
    console.log('[cohere] Bo qua batch loi parse JSON');
  }

  await new Promise(r => setTimeout(r, 3200));
}
