import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const key = env.match(/^GEMINI_API_KEY=(.+)/m)?.[1]?.trim();
if (!key) { console.log('Khong tim thay GEMINI_API_KEY trong .env'); process.exit(1); }

const models = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash'
];

const shard = 'bank/shard_gemini_final284.json';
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

console.log('[gemini_rotate] Tong cau thieu dap an:', todo.length);

for (const model of models) {
  const remaining = todo.filter(q => !map[q.id]);
  if (!remaining.length) break;
  console.log(`\n--- Thu model: ${model} (con lai ${remaining.length} cau) ---`);

  for (let i = 0; i < remaining.length; i += 5) {
    const batch = remaining.slice(i, i + 5);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: 'Bạn là chuyên gia giải đề Đánh giá tư duy (TSA - Bách khoa Hà Nội). Giải chi tiết từng câu sau. Chỉ trả về JSON array thuần túy gồm: id (nguyên bản), difficulty ("Nhận biết" | "Thông hiểu" | "Vận dụng" | "Vận dụng cao"), answer (đáp án chuẩn xác), solution (lời giải chi tiết từng bước, escape \\\\ trong LaTeX):\n' +
                JSON.stringify(batch.map(q => ({ id: q.id, type: q.type, content: q.content, options: q.options })))
            }]
          }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
        })
      });

      if (!res.ok) {
        console.log(`[${model}] Chuyen model vi HTTP ${res.status}`);
        break;
      }

      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      for (const x of JSON.parse(raw)) {
        if (x?.id && x?.answer) map[x.id] = x;
      }
      fs.writeFileSync(shard, JSON.stringify(map, null, 2));
      console.log(`[${model}] Batch ${Math.floor(i / 5) + 1} -> da luu tong: ${Object.keys(map).length}/${todo.length}`);
    } catch (err) {
      console.log(`[${model}] Bo qua batch loi:`, err.message);
    }
    await new Promise(r => setTimeout(r, 4200));
  }
}

console.log('\n[gemini_rotate] HOAN TAT! Tong so cau da giai:', Object.keys(map).length);
