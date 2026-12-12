import type {
  ChoiceOption,
  Exam,
  ExamSection,
  ExamType,
  Passage,
  Question,
  QuestionType,
} from '../types/exam';
import { EXAM_FORMATS } from '../config/examFormats';
import { getExamTypeMeta, normalizeExamType } from './examTypes';

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function mapVactSectionLabel(rawLabel: string): string {
  const norm = stripAccents(rawLabel).trim();
  if (!norm) return 'Sử dụng ngôn ngữ';
  if (
    norm.includes('tieng viet') ||
    norm.includes('tieng anh') ||
    norm.includes('ngon ngu') ||
    norm.includes('ngu van') ||
    norm.includes('doc hieu')
  ) {
    return 'Sử dụng ngôn ngữ';
  }
  if (norm.includes('toan')) {
    return 'Toán học';
  }
  if (
    norm.includes('logic') ||
    norm.includes('phan tich so lieu') ||
    norm.includes('suy luan khoa hoc') ||
    norm.includes('khoa hoc') ||
    norm.includes('vat li') ||
    norm.includes('vat ly') ||
    norm.includes('hoa hoc') ||
    norm.includes('sinh hoc') ||
    norm.includes('lich su') ||
    norm.includes('dia li') ||
    norm.includes('dia ly') ||
    norm.includes('gdcd') ||
    norm.includes('giao duc kinh te')
  ) {
    return 'Tư duy khoa học';
  }
  return rawLabel.trim();
}

export function detectExamTypeFromRaw(
  raw: Record<string, unknown>,
  fallbackType: ExamType = 'TSA'
): ExamType {
  const explicit = raw.exam_type ?? raw.examType ?? raw.ky_thi;
  if (explicit && String(explicit).trim()) {
    return normalizeExamType(explicit);
  }

  const textPool = stripAccents(
    [raw.title, raw.name, raw.description, raw.section]
      .filter((v) => typeof v === 'string' && v.trim())
      .join(' ')
  );

  if (
    textPool.includes('tsa') ||
    textPool.includes('bach khoa') ||
    textPool.includes('hust') ||
    textPool.includes('tu duy toan hoc') ||
    textPool.includes('tu duy doc hieu') ||
    textPool.includes('tu duy khoa hoc')
  ) {
    return 'TSA';
  }
  if (
    textPool.includes('hsa') ||
    textPool.includes('dhqghn') ||
    textPool.includes('ha noi')
  ) {
    return 'HSA';
  }
  if (
    textPool.includes('v-act') ||
    textPool.includes('vact') ||
    textPool.includes('dhqg-hcm') ||
    textPool.includes('ho chi minh')
  ) {
    return 'VACT';
  }
  if (textPool.includes('qda')) {
    return 'QDA';
  }
  if (textPool.includes('cong an') || textPool.includes('bca')) {
    return 'BCA';
  }
  if (textPool.includes('v-sat') || textPool.includes('vsat')) {
    return 'VSAT';
  }
  if (textPool.includes('thptqg') || textPool.includes('tot nghiep')) {
    return 'THPTQG';
  }

  return fallbackType;
}

function normalizeQuestionType(
  rawType: unknown,
  rawQuestion?: Record<string, unknown>
): QuestionType {
  const t = String(rawType ?? '')
    .trim()
    .toLowerCase();
  if (t === 'multiple_choice_multi' || t === 'multiple_select' || t === 'checkbox') {
    return 'multiple_choice_multi';
  }
  if (
    t === 'multiple_choice' &&
    rawQuestion &&
    (Array.isArray(rawQuestion.correct_answer) || Array.isArray(rawQuestion.correctAnswers))
  ) {
    return 'multiple_choice_multi';
  }
  if (t === 'true_false' || t === 'truefalse') {
    return 'true_false';
  }
  if (t === 'drag_drop' || t === 'dragdrop' || t === 'drag_and_drop') {
    return 'drag_drop';
  }
  if (t === 'short_answer' || t === 'shortanswer' || t === 'fill_in') {
    return 'short_answer';
  }
  return 'single_choice';
}

function normalizeOptions(rawOptions: unknown): ChoiceOption[] {
  if (Array.isArray(rawOptions)) {
    return rawOptions.map((item, idx) => {
      const fallbackId = String.fromCharCode(65 + idx);
      if (typeof item === 'string') {
        return { id: fallbackId, text: item };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return {
          id: String(obj.id ?? obj.label ?? fallbackId),
          text: String(obj.text ?? obj.content ?? obj.value ?? ''),
        };
      }
      return { id: fallbackId, text: String(item ?? '') };
    });
  }

  if (rawOptions && typeof rawOptions === 'object') {
    return Object.entries(rawOptions as Record<string, unknown>).map(([k, v]) => ({
      id: String(k),
      text: String(v ?? ''),
    }));
  }

  return [];
}

function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item) => item !== null && item !== undefined)
    .map((item) => String(item));
}

function defaultDurationForSection(title: string, fallbackPerSection: number): number {
  const norm = stripAccents(title);
  if (norm.includes('toan hoc') || norm.includes('khoa hoc')) return 60;
  if (norm.includes('doc hieu')) return 30;
  return fallbackPerSection;
}

export interface NormalizedImportResult {
  exam: Omit<Exam, 'id'>;
  examTypeLabel: string;
  autoSplitCount: number;
}

export function normalizeImportedExamJson(
  rawData: unknown,
  fallbackExamType: ExamType = 'TSA'
): NormalizedImportResult {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Dữ liệu JSON phải là một Object hợp lệ.');
  }

  const raw = rawData as Record<string, unknown>;
  const rawSectionsList = Array.isArray(raw.sections)
    ? raw.sections.filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    : [];

  let rawQuestions: unknown[] = Array.isArray(raw.questions) ? raw.questions : [];
  const nestedPassages: Record<string, unknown>[] = [];

  if (rawQuestions.length === 0 && rawSectionsList.length > 0) {
    const flattenedQuestions: Record<string, unknown>[] = [];
    rawSectionsList.forEach((sec, secIdx) => {
      const secId = String(sec.section_id ?? sec.id ?? `sec-${secIdx + 1}`);
      const secTitle = String(
        sec.section_name ?? sec.title ?? sec.name ?? `Phần ${secIdx + 1}`
      ).trim();

      if (Array.isArray(sec.passages)) {
        for (const p of sec.passages) {
          if (p && typeof p === 'object') {
            const pObj = p as Record<string, unknown>;
            nestedPassages.push({
              ...pObj,
              id: pObj.id ?? pObj.passage_id,
              section: pObj.section ?? secTitle,
              sectionId: pObj.sectionId ?? pObj.section_id ?? secId,
            });
          }
        }
      }

      if (Array.isArray(sec.questions)) {
        for (const q of sec.questions) {
          if (q && typeof q === 'object') {
            const qObj = q as Record<string, unknown>;
            flattenedQuestions.push({
              ...qObj,
              section: qObj.section ?? qObj.section_name ?? secTitle,
              sectionId: qObj.sectionId ?? qObj.section_id ?? secId,
            });
          }
        }
      }
    });
    rawQuestions = flattenedQuestions;
  }

  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error(
      'JSON thiếu mảng "questions" hoặc mảng "questions" đang rỗng (cần ít nhất 1 câu hỏi).'
    );
  }

  const title = String(raw.title ?? raw.name ?? 'Đề thi mới').trim() || 'Đề thi mới';
  const description = String(raw.description ?? '').trim();
  const exam_type = detectExamTypeFromRaw(raw, fallbackExamType);
  let section = String(raw.section ?? 'Tổng hợp').trim() || 'Tổng hợp';
  const hasExplicitDuration =
    raw.total_duration_minutes !== undefined ||
    raw.duration_minutes !== undefined ||
    raw.duration !== undefined;
  const rawDuration = Number(
    raw.total_duration_minutes ??
      raw.duration_minutes ??
      raw.duration ??
      (exam_type === 'VACT' ? 150 : 60)
  );
  let duration_minutes =
    Number.isFinite(rawDuration) && rawDuration > 0
      ? rawDuration
      : exam_type === 'VACT'
        ? 150
        : 60;
  const anti_cheat = raw.anti_cheat !== false;

  const rawPassagesSource =
    Array.isArray(raw.passages) && raw.passages.length > 0 ? raw.passages : nestedPassages;

  const passages: Passage[] = Array.isArray(rawPassagesSource)
    ? rawPassagesSource
        .filter((p) => p && typeof p === 'object')
        .map((p, idx) => {
          const obj = p as Record<string, unknown>;
          const pMediaUrl =
            typeof obj.media_url === 'string' && obj.media_url.trim()
              ? obj.media_url.trim()
              : null;
          const pImages = normalizeStringArray(obj.images);
          return {
            id: String(obj.id ?? obj.passage_id ?? `p${idx + 1}`),
            title: String(obj.title ?? `Ngữ liệu ${idx + 1}`),
            section: String(obj.section ?? obj.subject ?? 'Tư duy Đọc hiểu'),
            sectionId: obj.sectionId ? String(obj.sectionId) : undefined,
            content: String(obj.content ?? obj.text ?? ''),
            images: pImages.length > 0 ? pImages : pMediaUrl ? [pMediaUrl] : [],
            media_url: pMediaUrl ?? (pImages[0] ?? null),
          };
        })
    : [];

  const passageMap = new Map<string, Passage>();
  for (const p of passages) passageMap.set(p.id, p);

  let sections: ExamSection[] = rawSectionsList.map((obj, idx) => {
    const d = Number(obj.duration_minutes ?? obj.duration ?? 30);
    return {
      id: String(obj.id ?? obj.section_id ?? `sec-${idx + 1}`),
      title: String(obj.title ?? obj.section_name ?? obj.name ?? `Phần ${idx + 1}`),
      duration_minutes: Number.isFinite(d) && d > 0 ? d : 30,
    };
  });

  const seed = Date.now().toString(36);
  const questions: Question[] = rawQuestions.map((qItem, idx) => {
    const q =
      qItem && typeof qItem === 'object'
        ? (qItem as Record<string, unknown>)
        : {};
    const type = normalizeQuestionType(q.type ?? q.question_type, q);
    let prompt = String(q.prompt ?? q.question ?? q.content ?? '');
    if (type === 'drag_drop') {
      prompt = prompt.replace(/(?<!\[)\[(blank_[a-zA-Z0-9_-]+|b\d+)\](?!\])/g, '[[$1]]');
    }
    const options = normalizeOptions(q.options);
    const safeOptions =
      (type === 'single_choice' || type === 'multiple_choice_multi') &&
      options.length === 0
        ? [
            { id: 'A', text: '' },
            { id: 'B', text: '' },
            { id: 'C', text: '' },
            { id: 'D', text: '' },
          ]
        : options;

    const passageId = q.passageId
      ? String(q.passageId)
      : q.passage_id
        ? String(q.passage_id)
        : undefined;
    const matchedPassage = passageId ? passageMap.get(passageId) : undefined;

    const rawSecLabel = String(
      q.section ??
        q.section_name ??
        q.part ??
        q.subject ??
        q.mon ??
        q.category ??
        q.domain ??
        matchedPassage?.section ??
        'Tư duy Toán học'
    ).trim();

    const rawSecId = q.sectionId
      ? String(q.sectionId)
      : q.section_id
        ? String(q.section_id)
        : undefined;

    const correctAnswers = Array.isArray(q.correctAnswers)
      ? q.correctAnswers.map(String)
      : Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0
        ? q.accepted_answers.map(String)
        : Array.isArray(q.correct_answer)
          ? q.correct_answer.map(String)
          : type === 'short_answer' && typeof q.correct_answer === 'string'
            ? [q.correct_answer]
            : undefined;

    const rawStatements = Array.isArray(q.statements)
      ? q.statements
      : Array.isArray(q.sub_items)
        ? q.sub_items
        : undefined;

    const statements = rawStatements
      ? rawStatements
          .filter((s) => s && typeof s === 'object')
          .map((s, sIdx) => {
            const st = s as Record<string, unknown>;
            return {
              id: String(st.id ?? `s${sIdx + 1}`),
              text: String(st.text ?? st.content ?? ''),
              correct: Boolean(st.correct ?? st.correct_answer),
            };
          })
      : undefined;

    const blanks = Array.isArray(q.blanks)
      ? q.blanks
          .filter((b) => b && typeof b === 'object')
          .map((b, bIdx) => {
            const bl = b as Record<string, unknown>;
            return {
              id: String(bl.id ?? `b${bIdx + 1}`),
              correctWord: String(bl.correctWord ?? bl.answer ?? ''),
            };
          })
      : type === 'drag_drop' &&
          q.correct_answer &&
          typeof q.correct_answer === 'object' &&
          !Array.isArray(q.correct_answer)
        ? Object.entries(q.correct_answer as Record<string, unknown>).map(([id, val]) => ({
            id,
            correctWord: String(val ?? ''),
          }))
        : undefined;

    const rawWordBank = Array.isArray(q.wordBank)
      ? q.wordBank
      : Array.isArray(q.drag_pool)
        ? q.drag_pool
        : undefined;

    const rawQImages = normalizeStringArray(q.images);
    const rawQMediaUrl =
      typeof q.media_url === 'string' && q.media_url.trim() ? q.media_url.trim() : null;
    const combinedQImages =
      rawQImages.length > 0 ? rawQImages : rawQMediaUrl ? [rawQMediaUrl] : [];
    const passageImgSet = new Set([
      ...(matchedPassage?.images ?? []),
      ...(matchedPassage?.media_url ? [matchedPassage.media_url] : []),
    ]);
    const dedupedQImages =
      passageId && passageImgSet.size > 0
        ? combinedQImages.filter((img) => !passageImgSet.has(img))
        : combinedQImages;
    const dedupedQMediaUrl =
      rawQMediaUrl && (!passageId || !passageImgSet.has(rawQMediaUrl))
        ? rawQMediaUrl
        : dedupedQImages[0] ?? null;

    return {
      id: String(q.id ?? q.question_id ?? `q_${seed}_${idx + 1}`),
      type,
      section: rawSecLabel || 'Tư duy Toán học',
      sectionId: rawSecId,
      passageId,
      passage_id: passageId ?? null,
      prompt,
      images: dedupedQImages,
      media_url: dedupedQMediaUrl,
      options: safeOptions.length > 0 ? safeOptions : undefined,
      correctOption: q.correctOption
        ? String(q.correctOption)
        : q.correct_answer && typeof q.correct_answer === 'string'
          ? q.correct_answer
          : safeOptions[0]?.id,
      statements,
      wordBank: rawWordBank ? rawWordBank.map(String) : undefined,
      blanks,
      correctAnswers,
      placeholder:
        q.input_type === 'text'
          ? 'Nhập cụm từ trả lời...'
          : q.unit
            ? `Nhập số (${String(q.unit)})...`
            : undefined,
      explanation: String(q.explanation ?? ''),
      points:
        Number.isFinite(Number(q.points)) && Number(q.points) > 0
          ? Number(q.points)
          : 1,
    };
  });

  // When VACT is detected, collapse/merge sub-sections (e.g. Tiếng Việt, Tiếng Anh, Logic...) into the 3 canonical V-ACT sections
  if (exam_type === 'VACT') {
    const rawSecTitleById = new Map<string, string>();
    for (const s of sections) {
      rawSecTitleById.set(s.id, s.title);
    }

    for (const p of passages) {
      p.section = mapVactSectionLabel(p.section ?? '');
    }

    const canonicalSpecs = EXAM_FORMATS.VACT.sections;
    const activeCanonicalIds = new Set<string>();

    for (const q of questions) {
      const sourceLabel =
        (q.sectionId && rawSecTitleById.get(q.sectionId)) || q.section;
      const canonicalTitle = mapVactSectionLabel(sourceLabel);
      q.section = canonicalTitle;

      const matchedSpec = canonicalSpecs.find(
        (spec) =>
          stripAccents(spec.title).includes(stripAccents(canonicalTitle)) ||
          stripAccents(canonicalTitle).includes(
            stripAccents(spec.title.replace(/^Phần \d+:\s*/i, ''))
          )
      );
      if (matchedSpec) {
        q.sectionId = matchedSpec.id;
        activeCanonicalIds.add(matchedSpec.id);
      }
    }

    const mergedVactSections: ExamSection[] = canonicalSpecs
      .filter((spec) => activeCanonicalIds.has(spec.id))
      .map((spec) => ({
        id: spec.id,
        title: spec.title,
        duration_minutes: spec.duration_minutes,
        max_score: spec.max_score,
      }));

    if (mergedVactSections.length > 0) {
      sections = mergedVactSections;
      section = mergedVactSections.length >= 2 ? 'Tổng hợp' : mergedVactSections[0].title;
      if (!hasExplicitDuration) {
        duration_minutes = sections.reduce((sum, s) => sum + s.duration_minutes, 0);
      }
    }
  } else if (sections.length > 0) {
    // Case A: sections already provided -> match missing sectionId on questions by title
    for (const q of questions) {
      if (!q.sectionId) {
        const qNorm = stripAccents(q.section);
        const found = sections.find(
          (s) =>
            stripAccents(s.title) === qNorm ||
            stripAccents(s.title).includes(qNorm) ||
            qNorm.includes(stripAccents(s.title))
        );
        if (found) {
          q.sectionId = found.id;
        }
      }
    }
  } else {
    // Case B: No sections provided -> auto-detect distinct section groups in order of appearance
    const distinctLabels: string[] = [];
    for (const q of questions) {
      const lbl = q.section.trim();
      if (lbl && !distinctLabels.includes(lbl)) {
        distinctLabels.push(lbl);
      }
    }

    if (distinctLabels.length >= 2) {
      const perSecFallback = Math.max(
        15,
        Math.round(duration_minutes / distinctLabels.length)
      );
      sections = distinctLabels.map((lbl, idx) => ({
        id: `sec-${idx + 1}`,
        title: lbl,
        duration_minutes: defaultDurationForSection(lbl, perSecFallback),
      }));

      const titleToId = new Map<string, string>();
      for (const s of sections) titleToId.set(s.title, s.id);

      for (const q of questions) {
        const matchedId = titleToId.get(q.section.trim());
        if (matchedId) q.sectionId = matchedId;
      }

      section = 'Tổng hợp';
      duration_minutes = sections.reduce((sum, s) => sum + s.duration_minutes, 0);
    }
  }

  const meta = getExamTypeMeta(exam_type);

  return {
    exam: {
      title,
      description,
      exam_type,
      section,
      duration_minutes,
      anti_cheat,
      sections,
      passages,
      questions,
    },
    examTypeLabel: meta.shortLabel,
    autoSplitCount: sections.length,
  };
}
