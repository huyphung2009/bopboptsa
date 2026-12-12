import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const envPath = path.join(ROOT, '.env');
let OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('OPENROUTER_API_KEY=')) {
      OPENROUTER_API_KEY = line.split('=')[1].trim();
    }
  }
}

const TOPICS = [
  { id: 'toan-ham-so', section: 'Toán học', title: 'Ứng dụng đạo hàm & Khảo sát hàm số TSA' },
  { id: 'toan-mu-log', section: 'Toán học', title: 'Hàm số mũ, Logarit & Lãi suất thực tế' },
  { id: 'toan-tich-phan', section: 'Toán học', title: 'Nguyên hàm, Tích phân & Ứng dụng diện tích/thể tích' },
  { id: 'toan-oxyz', section: 'Toán học', title: 'Hình học không gian Oxyz & Góc, Khoảng cách' },
  { id: 'toan-xac-suat', section: 'Toán học', title: 'Tổ hợp, Xác suất & Tư duy đếm' },
  { id: 'doc-hieu-chien-thuat', section: 'Đọc hiểu', title: 'Kỹ thuật đọc lướt (Skimming/Scanning) & Suy luận ngữ cảnh TSA' },
  { id: 'khoa-hoc-phan-tich', section: 'Khoa học', title: 'Đọc hiểu biểu đồ số liệu, Bảng thực nghiệm & Suy luận logic' },
];

const guides = [];

for (const t of TOPICS) {
  console.log(`Đang biên soạn cẩm nang: ${t.title}...`);
  const prompt = `Bạn là chuyên gia luyện thi Đánh giá tư duy (TSA - Đại học Bách khoa Hà Nội).
Hãy viết một tài liệu ôn tập cô đọng, thực chiến cho chuyên đề: "${t.title}" (${t.section}).
Trả về DUY NHẤT một JSON object hợp lệ (không markdown) theo cấu trúc:
{
  "id": "${t.id}",
  "section": "${t.section}",
  "title": "${t.title}",
  "core_formulas": ["Công thức / nguyên lý cốt lõi dùng LaTeX $...$"],
  "tsa_tricks": ["Mẹo giải nhanh, loại trừ đáp án, bấm máy Casio đặc trưng cho đề TSA"],
  "common_traps": ["Bẫy đề thi TSA hay lừa thí sinh"],
  "worked_example": {
    "question": "1 bài toán mẫu chuẩn phong cách TSA",
    "solution_steps": "Lời giải 4 bước ngắn gọn, sắc bén"
  }
}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(90000),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'openrouter/free',
          temperature: 0.3,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      let raw = data?.choices?.[0]?.message?.content || '';
      raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const s = raw.indexOf('{');
      const e = raw.lastIndexOf('}');
      if (s !== -1 && e !== -1) raw = raw.slice(s, e + 1);
      let obj;
      try { obj = JSON.parse(raw); } catch { obj = JSON.parse(raw.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
      guides.push(obj);
      fs.writeFileSync(path.join(ROOT, 'bank', 'study_guides.json'), JSON.stringify(guides, null, 2), 'utf8');
      console.log(`  -> Xong (${guides.length}/${TOPICS.length})`);
      break;
    } catch (err) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
console.log('Hoàn tất bộ Cẩm nang TSA tại bank/study_guides.json!');
