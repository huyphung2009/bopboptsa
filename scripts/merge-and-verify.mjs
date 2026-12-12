import fs from 'fs';
import path from 'path';

const bankDir = 'bank';
const files = ['toan.json', 'doc_hieu.json', 'khoa_hoc.json'];
const validDiffs = new Set(['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao']);

// 1. Đọc và kiểm tra toàn bộ file shard_*.json
const shardFiles = fs.readdirSync(bankDir).filter(f => f.startsWith('shard_') && f.endsWith('.json'));
const patch = {};
let badShards = 0;

for (const sf of shardFiles) {
  try {
    const raw = fs.readFileSync(path.join(bankDir, sf), 'utf8').trim();
    if (!raw) continue;
    const data = JSON.parse(raw);
    for (const [id, item] of Object.entries(data)) {
      if (!item || typeof item !== 'object') continue;
      // Ưu tiên bản ghi có lời giải dài và chi tiết hơn nếu trùng ID giữa các shard
      if (!patch[id] || (item.solution && item.solution.length > (patch[id].solution?.length || 0))) {
        patch[id] = item;
      }
    }
  } catch (err) {
    badShards++;
    console.warn(`[CANH BAO] Bo qua file shard loi JSON: ${sf} (${err.message})`);
  }
}

console.log(`Da doc ${shardFiles.length} file shard (loi: ${badShards}), thu duoc ${Object.keys(patch).length} cau giai moi.\n`);

// Hàm chuẩn hóa đáp án & lời giải
function cleanAnswer(ans, existingAns) {
  if (ans === undefined || ans === null) return existingAns;
  let s = String(ans).trim();
  if (!s || /CHUA|NULL|UNDEFINED|N\/A/i.test(s)) return existingAns;
  // Chuẩn hóa dạng "Đáp án A", "A.", "(A)" -> "A" nếu là trắc nghiệm 1 chữ cái
  const mcMatch = s.match(/^(?:Đáp án|Dap an|Chọn|Chon)?\s*[\(\[]?([A-D])[\)\]\.:]?\s*$/i);
  if (mcMatch) return mcMatch[1].toUpperCase();
  return s;
}

function cleanSolution(sol, existingSol) {
  if (!sol || typeof sol !== 'string') return existingSol;
  let s = sol
    .replace(/^```(?:markdown|text|json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .replace(/\\n/g, '\n')
    .trim();
  // Chỉ ghi đè nếu lời giải mới đủ chi tiết (>= 80 ký tự) và không bị cắt cụt
  if (s.length < 80) return existingSol;
  if (existingSol && existingSol.length > s.length + 100 && !/CHUA/i.test(existingSol)) {
    return existingSol;
  }
  return s;
}

// 2. Cập nhật và kiểm tra từng file ngân hàng đề
let totalUpdated = 0;
const mergedAll = [];

for (const f of files) {
  const filePath = path.join(bankDir, f);
  const arr = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  let updatedCount = 0;
  let missingAns = 0;
  let missingSol = 0;
  let shortSol = 0;

  for (const q of arr) {
    const p = patch[q.id];
    let changed = false;

    if (p) {
      const nextAns = cleanAnswer(p.answer, q.answer);
      const nextSol = cleanSolution(p.solution, q.solution);
      const nextDiff = validDiffs.has(p.difficulty) ? p.difficulty : q.difficulty;

      if (nextAns !== q.answer) { q.answer = nextAns; changed = true; }
      if (nextSol !== q.solution) { q.solution = nextSol; changed = true; }
      if (nextDiff && nextDiff !== q.difficulty) { q.difficulty = nextDiff; changed = true; }
    }

    // Dọn dẹp lại kể cả các câu cũ đã có sẵn trong file
    q.answer = cleanAnswer(q.answer, q.answer);
    if (typeof q.solution === 'string') {
      q.solution = q.solution.replace(/\\n/g, '\n').trim();
    }

    if (changed) updatedCount++;

    // Kiểm tra chất lượng sau khi gộp
    if (!q.answer || String(q.answer).trim() === '' || /CHUA/i.test(String(q.answer))) missingAns++;
    if (!q.solution || String(q.solution).trim() === '') {
      missingSol++;
    } else if (String(q.solution).trim().length < 100) {
      shortSol++;
    }
  }

  fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), 'utf8');
  mergedAll.push(...arr);
  totalUpdated += updatedCount;

  console.log(`=== ${f} (Tong: ${arr.length} cau) ===`);
  console.log(`  + Da cap nhat moi : ${updatedCount} cau`);
  console.log(`  - Con thieu dap an: ${missingAns} cau`);
  console.log(`  - Con thieu loi giai: ${missingSol} cau (ngan <100 ky tu: ${shortSol} cau)\n`);
}

// 3. Xuất file tổng hợp cho web & kiểm tra parse lại lần cuối
const outWeb = path.join('public', 'tsa-math-bank.json');
const serialized = JSON.stringify(mergedAll);
JSON.parse(serialized); // Đảm bảo 100% JSON hợp lệ trước khi ghi
fs.writeFileSync(outWeb, serialized, 'utf8');

console.log(`HOAN TAT! Da cap nhat tong cong ${totalUpdated} cau va xuat ${mergedAll.length} cau ra ${outWeb}.`);
