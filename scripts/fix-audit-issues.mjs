import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const acc = env.match(/^CF_ACCOUNT_ID=(.+)/m)[1].trim();
const key = env.match(/^CF_API_TOKEN=(.+)/m)[1].trim();
const url = `https://api.cloudflare.com/client/v4/accounts/${acc}/ai/v1/chat/completions`;
const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const files = ['toan.json', 'khoa_hoc.json', 'doc_hieu.json'];
const report = fs.existsSync('audit-report.json') ? JSON.parse(fs.readFileSync('audit-report.json', 'utf8')) : {};
const auditIds = new Set(JSON.stringify(report).match(/[a-zA-Z0-9_-]{6,}/g) || []);

let fixedDollar = 0;
function fixOddDollar(str) {
  if (typeof str !== 'string') return str;
  const count = (str.match(/(?<!\\)\$/g) || []).length;
  if (count % 2 === 1) {
    fixedDollar++;
    return str.replace(/\$([^$]*)$/, '$1');
  }
  return str;
}

const todo = [];
const shardPath = 'bank/shard_fix_audit_287.json';
const map = fs.existsSync(shardPath) ? JSON.parse(fs.readFileSync(shardPath, 'utf8')) : {};

for (const f of files) {
  const arr = JSON.parse(fs.readFileSync('bank/' + f, 'utf8'));
  for (const q of arr) {
    q.content = fixOddDollar(q.content);
    q.solution = fixOddDollar(q.solution);
    if (Array.isArray(q.options)) q.options = q.options.map(o => typeof o === 'string' ? fixOddDollar(o) : o);

    const noAns = !q.answer || String(q.answer).trim() === '' || /CHUA|NULL/i.test(String(q.answer));
    const badMc = (!q.type || q.type === 'trac_nghiem' || q.type === 'single_choice') && (!Array.isArray(q.options) || q.options.length < 2);
    if ((noAns || badMc || auditIds.has(q.id)) && !map[q.id]) {
      if (noAns || badMc || !q.solution || q.solution.length < 80) {
        todo.push({ file: f, q });
      }
    }
  }
  fs.writeFileSync('bank/' + f, JSON.stringify(arr, null, 2), 'utf8');
}

console.log(`Da tu dong va ${fixedDollar} cho le dau $ LaTeX.`);
console.log(`Tim thay ${todo.length} cau can bo sung dap an / lua chon / loi giai chi tiet.`);

for (let i = 0; i < todo.length; i += 3) {
  const batch = todo.slice(i, i + 3);
  const payload = batch.map(({ q }) => ({
    id: q.id,
    type: q.type || 'trac_nghiem',
    content: q.content,
    options: q.options || [],
    current_answer: q.answer || '',
    existing_solution: q.solution || ''
  }));

  const prompt = `Bạn là chuyên gia giải đề Đánh giá tư duy (TSA - Bách khoa Hà Nội). Hãy giải thật chính xác và hoàn thiện dữ liệu cho các câu hỏi sau.
YÊU CẦU BẮT BUỘC:
1. Chỉ trả về JSON Array thuần túy (không bọc markdown, không lời dẫn).
2. Mỗi phần tử gồm:
   - "id": giữ nguyên id
   - "difficulty": "Nhận biết" | "Thông hiểu" | "Vận dụng" | "Vận dụng cao"
   - "answer": đáp án chính xác (chữ cái A/B/C/D nếu là trắc nghiệm 1 đáp án; mảng/chuỗi các đáp án đúng nếu chọn nhiều; "Đúng"/"Sai" từng ý nếu đúng-sai; hoặc giá trị số ngắn gọn nếu điền khuyết)
   - "solution": lời giải chi tiết từng bước (escape \\\\ trong LaTeX để hợp lệ JSON).
Dữ liệu:\n` + JSON.stringify(payload);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, temperature: 0.1, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      let raw = (data?.choices?.[0]?.message?.content || '').trim()
        .replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const s = raw.indexOf('['), e = raw.lastIndexOf(']');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      const parsed = JSON.parse(raw);
      let ok = 0;
      for (const item of parsed) {
        if (item?.id && item?.answer !== undefined && String(item.answer).trim() !== '') {
          map[item.id] = item;
          ok++;
        }
      }
      fs.writeFileSync(shardPath, JSON.stringify(map, null, 2), 'utf8');
      console.log(`Batch ${Math.floor(i / 3) + 1}/${Math.ceil(todo.length / 3)} -> xong +${ok} (da luu: ${Object.keys(map).length})`);
      break;
    } catch (err) {
      console.log(`Retry ${attempt} batch ${Math.floor(i / 3) + 1}: ${err.message}`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}
console.log('HOAN TAT! Chay tiep: node scripts/merge-and-verify.mjs; node scripts/audit-bank.mjs');
