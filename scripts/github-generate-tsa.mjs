import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const envTxt = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
const tokenMatch = envTxt.match(/GITHUB_TOKEN=(.+)/);
const GITHUB_TOKEN = tokenMatch ? tokenMatch[1].trim() : process.env.GITHUB_TOKEN;

const toan = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'toan.json'), 'utf8'));
const samples = toan.filter((q) => q.difficulty === 'M3' && (!q.figures || q.figures.length === 0)).slice(0, 20);
const outPath = path.join(ROOT, 'bank', 'generated_practice.json');
const generated = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : [];

console.log(`GitHub Models (openai/gpt-4o-mini) bắt đầu nhân bản ${samples.length} câu Toán TSA vận dụng cao...`);

for (let i = 0; i < samples.length; i += 2) {
  const pair = samples.slice(i, i + 2);
  const prompt = `Bạn là chuyên gia ra đề thi Đánh giá tư duy (TSA - Bách khoa Hà Nội).
Dựa trên phong cách và cấu trúc tư duy của ${pair.length} câu mẫu dưới đây, hãy sáng tạo ${pair.length} câu hỏi MỚI HOÀN TOÀN (thay đổi bối cảnh, hàm số, số liệu để không trùng lặp, giữ nguyên question_type và độ khó M3).
Trả về DUY NHẤT một JSON array thuần túy gồm các object đầy đủ trường: id (bắt đầu từ ${9000 + i + 1}), section: "Toán học", topic, difficulty: "M3", question_type, content, options (nếu là trắc nghiệm), answer, solution (lời giải 4 bước chi tiết dùng LaTeX $...$).

CÂU MẪU:
${JSON.stringify(pair.map((q) => ({ topic: q.topic, question_type: q.question_type, content: q.content, options: q.options })))}`;

  try {
    const res = await fetch('https://models.github.ai/inference/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-4o-mini',
        temperature: 0.5,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      console.warn(`HTTP ${res.status}:`, (await res.text()).slice(0, 150));
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }
    const data = await res.json();
    let raw = data?.choices?.[0]?.message?.content || '';
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const s = raw.indexOf('[');
    const e = raw.lastIndexOf(']');
    if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
    let arr;
    try { arr = JSON.parse(raw); } catch { arr = JSON.parse(raw.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
    if (Array.isArray(arr)) {
      generated.push(...arr);
      fs.writeFileSync(outPath, JSON.stringify(generated, null, 2), 'utf8');
      console.log(`  -> [gpt-4o-mini] Đã đẻ thêm ${arr.length} câu Toán mới (Tổng: ${generated.length}/${samples.length})`);
    }
  } catch (e) {
    console.warn('Lỗi batch:', e.message);
  }
  await new Promise((r) => setTimeout(r, 2000));
}
console.log('Hoàn tất sinh bộ đề Toán AI tại bank/generated_practice.json!');
