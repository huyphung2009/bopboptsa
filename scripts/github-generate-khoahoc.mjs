import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const envTxt = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
const tokenMatch = envTxt.match(/GITHUB_TOKEN=(.+)/);
const GITHUB_TOKEN = tokenMatch ? tokenMatch[1].trim() : process.env.GITHUB_TOKEN;

const kh = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'khoa_hoc.json'), 'utf8'));
const samples = kh.filter((q) => (!q.figures || q.figures.length === 0) && (!q.passage_figures || q.passage_figures.length === 0)).slice(0, 30);
const outPath = path.join(ROOT, 'bank', 'generated_khoa_hoc.json');
const generated = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : [];

console.log(`GitHub Models (Llama-3.3-70B) bắt đầu sinh ${samples.length} câu Tư duy Khoa học TSA mới...`);

for (let i = 0; i < samples.length; i += 3) {
  const batch = samples.slice(i, i + 3);
  const prompt = `Bạn là chuyên gia ra đề thi Đánh giá tư duy (TSA - Đại học Bách khoa Hà Nội), phần Tư duy Khoa học / Giải quyết vấn đề.
Dựa trên phong cách tư duy thực nghiệm, suy luận logic của ${batch.length} câu mẫu dưới đây, hãy sáng tạo ${batch.length} câu hỏi MỚI HOÀN TOÀN (thay đổi hiện tượng vật lý, phản ứng hóa học, cơ chế sinh học hoặc bảng số liệu giả định dưới dạng văn bản để không trùng lặp).
Trả về DUY NHẤT một JSON array thuần túy gồm các object đầy đủ trường: id (bắt đầu từ ${9500 + i + 1}), section: "Khoa học", topic, difficulty: "M2", question_type, content, options (nếu là trắc nghiệm), answer, solution (lời giải 4 bước chi tiết, rõ bản chất khoa học).

CÂU MẪU:
${JSON.stringify(batch.map((q) => ({ topic: q.topic, question_type: q.question_type, passage_text: (q.passage_text || '').slice(0, 1200), content: q.content, options: q.options })))}`;

  try {
    const res = await fetch('https://models.github.ai/inference/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
      },
      body: JSON.stringify({
        model: 'meta/Llama-3.3-70B-Instruct',
        temperature: 0.5,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      console.warn(`HTTP ${res.status}:`, (await res.text()).slice(0, 150));
      await new Promise((r) => setTimeout(r, 5000));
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
      console.log(`  -> [Llama-3.3-70B] Đã đẻ thêm ${arr.length} câu Khoa học mới (Tổng: ${generated.length}/${samples.length})`);
    }
  } catch (e) {
    console.warn('Lỗi batch:', e.message);
  }
  await new Promise((r) => setTimeout(r, 2500));
}
console.log('Hoàn tất sinh bộ đề Khoa học AI tại bank/generated_khoa_hoc.json!');

