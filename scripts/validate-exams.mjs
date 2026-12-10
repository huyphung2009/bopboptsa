import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/exams/manifest.json'), 'utf8'));

let errors = 0;
for (const entry of manifest) {
  const fp = path.join(ROOT, 'public', entry.file.replace(/^\//, ''));
  const ex = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const qs = ex.questions || [];
  const pMap = new Set((ex.passages || []).map((p) => p.id));

  const pImgMap = new Map((ex.passages || []).map((p) => [p.id, new Set(p.images || [])]));
  let missingImgs = 0;
  let missingAns = 0;
  let leakedDiff = 0;
  let dupPassageImg = 0;
  const types = new Set();

  for (const q of qs) {
    types.add(q.type);
    if (/\[M[123]\]/i.test(q.prompt)) leakedDiff++;
    const pImgs = q.passageId ? pImgMap.get(q.passageId) : null;
    for (const img of q.images || []) {
      if (pImgs && pImgs.has(img)) dupPassageImg++;
      const abs = path.join(ROOT, 'public', img.replace(/^\//, ''));
      if (!fs.existsSync(abs)) missingImgs++;
    }
    if (q.passageId && !pMap.has(q.passageId)) {
      console.error(`Missing passageId ${q.passageId} in ${entry.id}`);
      errors++;
    }
    const hasAns =
      (q.type === 'single_choice' && Boolean(q.correctOption)) ||
      (q.type === 'multiple_choice_multi' && Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0) ||
      (q.type === 'true_false' && Array.isArray(q.statements) && q.statements.length > 0) ||
      (q.type === 'drag_drop' && Array.isArray(q.blanks) && q.blanks.length > 0) ||
      (q.type === 'short_answer' && Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0);
    if (!hasAns) missingAns++;
  }

  console.log(
    `[VALIDATE] ${ex.title} -> Qs:${qs.length} | Passages:${pMap.size} | Types:[${[...types].join(',')}] | missingImgs:${missingImgs} | dupPassageImg:${dupPassageImg} | missingAns:${missingAns} | leakedDiff:${leakedDiff}`
  );
  if (qs.length !== 100 || missingImgs > 0 || leakedDiff > 0 || dupPassageImg > 0) errors++;
}

if (errors > 0) {
  console.error('VALIDATION FAILED with', errors, 'error(s)');
  process.exit(1);
}
console.log('ALL EXAMS VALIDATED PERFECTLY!');
