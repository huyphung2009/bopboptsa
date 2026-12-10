import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BANK = path.join(ROOT, 'bank');
const EXAMS_DIR = path.join(ROOT, 'public', 'exams');
fs.mkdirSync(EXAMS_DIR, { recursive: true });

const toan = JSON.parse(fs.readFileSync(path.join(BANK, 'toan.json'), 'utf8'));
const docHieu = JSON.parse(fs.readFileSync(path.join(BANK, 'doc_hieu.json'), 'utf8'));
const khoaHoc = JSON.parse(fs.readFileSync(path.join(BANK, 'khoa_hoc.json'), 'utf8'));

function mapAppType(qt) {
  if (qt === 'Chon_nhieu_dap_an') return 'multiple_choice_multi';
  if (qt === 'Dung_Sai_4_y') return 'true_false';
  if (qt === 'Keo_tha') return 'drag_drop';
  if (qt === 'Dien_dap_an_ngan') return 'short_answer';
  return 'single_choice';
}

function toAppQuestion(q, sectionTitle, sectionId, passageId, passageImageSet = new Set()) {
  const type = mapAppType(q.question_type);
  const distinctImages = (q.figures || []).filter((img) => !passageImageSet.has(img));
  const out = {
    id: `q-${q.id}`,
    type,
    section: sectionTitle,
    sectionId,
    ...(passageId ? { passageId } : {}),
    prompt: `[ID: ${q.id}] ${q.content}`,
    ...(distinctImages.length > 0 ? { images: distinctImages } : {}),
    ...(q.solution ? { explanation: q.solution } : {}),
  };

  if (type === 'single_choice') {
    out.options = Array.isArray(q.options) ? q.options : [];
    out.correctOption = typeof q.answer === 'string' ? q.answer : 'A';
  } else if (type === 'multiple_choice_multi') {
    out.options = Array.isArray(q.options) ? q.options : [];
    out.correctAnswers = Array.isArray(q.answer)
      ? q.answer
      : String(q.answer || '')
          .split(/[\s,;và]+/)
          .filter((x) => /^[A-F]$/i.test(x))
          .map((x) => x.toUpperCase());
  } else if (type === 'true_false') {
    const rawStmts = Array.isArray(q.options) ? q.options : [];
    out.statements = rawStmts.map((st) => ({
      id: st.id,
      text: st.text,
      correct:
        typeof st.correct === 'boolean'
          ? st.correct
          : typeof q.answer === 'object' && q.answer !== null
          ? Boolean(q.answer[st.id])
          : false,
    }));
  } else if (type === 'drag_drop') {
    const wb = q.options?.wordBank || [];
    const bl = q.options?.blanks || [];
    out.wordBank = wb;
    out.blanks = bl.map((b) => ({
      id: b.id,
      correctWord:
        b.correctWord ||
        (typeof q.answer === 'object' && q.answer !== null ? String(q.answer[b.id] || '') : ''),
    }));
  } else {
    // short_answer
    if (Array.isArray(q.answer)) {
      out.correctAnswers = q.answer.map(String);
    } else if (typeof q.answer === 'object' && q.answer !== null) {
      out.correctAnswers = [
        Object.entries(q.answer)
          .map(([k, v]) => `${k}: ${v}`)
          .join('; '),
      ];
    } else {
      const s = String(q.answer || '');
      const variants = [s];
      if (s.includes(',')) variants.push(s.replace(/,/g, '.'));
      out.correctAnswers = variants;
    }
  }
  return out;
}

function buildExam({ id, title, description, toanSrc, dhSrc, khSrc }) {
  const tQs = toan.filter((q) => q.source_pdf === toanSrc);
  const dQs = docHieu.filter((q) => q.source_pdf === dhSrc);
  const kQs = khoaHoc.filter((q) => q.source_pdf === khSrc);

  const passages = [];
  const seenPassages = new Set();
  const questions = [];

  const secMath = 'Phần 1: Tư duy Toán học';
  const secRead = 'Phần 2: Tư duy Đọc hiểu';
  const secSci = 'Phần 3: Tư duy Khoa học';

  for (const q of tQs) {
    questions.push(toAppQuestion(q, secMath, 'MATH_THINKING'));
  }

  for (const q of dQs) {
    const pid = `p-${q.passage_id}`;
    if (!seenPassages.has(pid)) {
      seenPassages.add(pid);
      passages.push({
        id: pid,
        title: `Ngữ liệu Đọc hiểu (${q.passage_id})`,
        section: secRead,
        sectionId: 'READING_COMP',
        content: q.passage_text || '',
      });
    }
    questions.push(toAppQuestion(q, secRead, 'READING_COMP', pid));
  }

  for (const q of kQs) {
    const pid = `p-${q.passage_id}`;
    if (!seenPassages.has(pid)) {
      seenPassages.add(pid);
      // Collect shared figures of this passage cluster (any figure appearing in >= 2 questions of the cluster, or the first figure if all share it)
      const clusterQs = kQs.filter((x) => x.passage_id === q.passage_id);
      const figCounts = new Map();
      for (const cq of clusterQs) {
        for (const f of cq.figures || []) {
          figCounts.set(f, (figCounts.get(f) || 0) + 1);
        }
      }
      const sharedImgs = [...figCounts.entries()]
        .filter(([, cnt]) => cnt >= 2 || clusterQs.length === 1)
        .map(([f]) => f);
      passages.push({
        id: pid,
        title: `Chủ đề Khoa học (${q.subject} · ${q.passage_id})`,
        section: secSci,
        sectionId: 'SCIENTIFIC_THINKING',
        content: q.passage_text || '',
        ...(sharedImgs.length > 0 ? { images: sharedImgs } : {}),
      });
    }
    const pObj = passages.find((p) => p.id === pid);
    const pImgSet = new Set(pObj?.images || []);
    questions.push(toAppQuestion(q, secSci, 'SCIENTIFIC_THINKING', pid, pImgSet));
  }

  return {
    id,
    title,
    description,
    exam_type: 'TSA',
    section: 'Tổng hợp',
    duration_minutes: 150,
    anti_cheat: true,
    sections: [
      { id: 'MATH_THINKING', title: secMath, duration_minutes: 60 },
      { id: 'READING_COMP', title: secRead, duration_minutes: 30 },
      { id: 'SCIENTIFIC_THINKING', title: secSci, duration_minutes: 60 },
    ],
    passages,
    questions,
    created_at: new Date().toISOString(),
  };
}

const examSpecs = [1, 2, 3, 4, 5].map((n) => {
  const pad = String(n).padStart(2, '0');
  return buildExam({
    id: `tsa-2025-chuan-${pad}`,
    title: `Thi thử TSA Chuẩn 2025 - Đề số ${pad} (100 câu)`,
    description:
      'Đề thi thử TSA chuẩn 3 phần (Toán 40 · Đọc hiểu 20 · Khoa học 40), đủ 5 dạng câu hỏi, hình 300 DPI.',
    toanSrc: `AECK 1.pdf (Đề ${pad})`,
    dhSrc: `Đề ${n} - Tư duy Đọc hiểu (TSA 2025)`,
    khSrc: `Đề ${n} - Tư duy Khoa học (TSA 2025)`,
  });
});

for (const ex of examSpecs) {
  fs.writeFileSync(path.join(EXAMS_DIR, `${ex.id}.json`), JSON.stringify(ex, null, 2), 'utf8');
}

const manifest = examSpecs.map((ex) => ({
  id: ex.id,
  title: ex.title,
  file: `/exams/${ex.id}.json`,
  exam_type: 'TSA',
  duration_minutes: ex.duration_minutes,
  question_count: ex.questions.length,
  created_at: ex.created_at,
}));
fs.writeFileSync(path.join(EXAMS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

// Push exams to Supabase if .env exists
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  const env = Object.fromEntries(
    fs
      .readFileSync(envPath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')];
      })
  );
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
    for (const ex of examSpecs) {
      const checkRes = await fetch(
        `${env.VITE_SUPABASE_URL}/rest/v1/exams?select=id&title=eq.${encodeURIComponent(ex.title)}`,
        { headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` } }
      );
      const existing = await checkRes.json();
      if (Array.isArray(existing) && existing.length > 0) {
        await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/exams?id=eq.${existing[0].id}`, {
          method: 'DELETE',
          headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` },
        });
      }
      const insRes = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/exams`, {
        method: 'POST',
        headers: {
          apikey: env.VITE_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          title: ex.title,
          description: ex.description,
          exam_type: ex.exam_type,
          section: ex.section,
          duration_minutes: ex.duration_minutes,
          anti_cheat: ex.anti_cheat,
          sections: ex.sections,
          passages: ex.passages,
          questions: ex.questions,
        }),
      });
      console.log('Supabase upsert', ex.title, '-> status:', insRes.status);
    }
  }
}

console.log('Published', examSpecs.length, 'exams:', examSpecs.map((e) => `${e.id}:${e.questions.length}`).join(', '));
process.exit(0);
