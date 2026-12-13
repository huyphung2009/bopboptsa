import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const key = env.match(/^GEMINI_API_KEY=(.+)/m)?.[1]?.trim();
const models = ['gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-3.1-flash-lite-preview', 'gemini-4-argon'];

const shard = 'bank/shard_gemma_pro.json';
const map = fs.existsSync(shard) ? JSON.parse(fs.readFileSync(shard, 'utf8')) : {};
const report = JSON.parse(fs.readFileSync('audit-report.json', 'utf8'));
const targetIds = new Set(report.missingAnswerIds || report.missingAnswers || []);

const todo = [];
for (const f of ['toan.json', 'khoa_hoc.json', 'doc_hieu.json']) {
  for (const q of JSON.parse(fs.readFileSync('bank/' + f, 'utf8'))) {
    if (targetIds.has(q.id) || !q.answer || String(q.answer).trim() === '' || /CHUA|NULL/i.test(String(q.answer))) {
      todo.push(q);
    }
  }
}

todo.reverse();
console.log('[gemma_pro] Chay nguoc tu cuoi len:', todo.length, 'cau');

for (const model of models) {
  const remaining = todo.filter(q => !map[q.id]);
  if (!remaining.length) break;
  console.log(`\n--- Thu model: ${model} (con lai ${remaining.length} cau) ---`);

  for (let i = 0; i < remaining.length; i += 4) {
    const batch = remaining.slice(i, i + 4);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: 'Giải chi tiết từng câu TSA sau. Chỉ trả về JSON array thuần túy gồm: id, difficulty, answer, solution (escape \\\\ trong LaTeX):\n' +
                JSON.stringify(batch.map(q => ({ id: q.id, type: q.type, content: q.content, options: q.options })))
            }]
          }]
        })
      });

      if (!res.ok) {
        console.log(`[${model}] Chuyen model vi HTTP ${res.status}`);
        break;
      }

      const data = await res.json();
      let raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);

      for (const x of JSON.parse(raw)) {
        if (x?.id && x?.answer) map[x.id] = x;
      }
      fs.writeFileSync(shard, JSON.stringify(map, null, 2));
      console.log(`[${model}] Batch ${Math.floor(i / 4) + 1} -> da luu: ${Object.keys(map).length}`);
    } catch (err) {
      console.log(`[${model}] Bo qua batch loi:`, err.message);
    }
    await new Promise(r => setTimeout(r, 3500));
  }
}
console.log('[gemma_pro] HOAN TAT!');

