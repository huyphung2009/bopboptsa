import type { Exam, ExamAttemptResult, Passage, Question, QuestionType } from '../types/exam';

export type TsaDomain = 'TOAN' | 'DOC_HIEU' | 'KHOA_HOC';
export type ThinkingLevel = 'M1' | 'M2' | 'M3';

export interface TsaQuestionRubric {
  domain: TsaDomain;
  domainLabel: string;
  topicCode: string;
  topicLabel: string;
  level: ThinkingLevel;
  levelLabel: string;
  cognitiveVerbs: string;
  weight: number;
  trapHint: string;
}

export interface ThinkingLevelStat {
  level: ThinkingLevel;
  label: string;
  shortLabel: string;
  correct: number;
  total: number;
  accuracyPct: number;
  targetRatioPct: number; // Handbook 4:3:3 -> 40%, 30%, 30%
}

export interface TopicStat {
  domain: TsaDomain;
  topicCode: string;
  topicLabel: string;
  correct: number;
  total: number;
  accuracyPct: number;
}

export interface TsaPerformanceAnalysis {
  irtEstimatedScore: number;
  maxScale: number;
  percentileTop: number;
  tierLabel: string;
  tierBadgeClass: string;
  hustReadiness: string;
  levelStats: ThinkingLevelStat[];
  topicStats: TopicStat[];
  strengths: TopicStat[];
  weaknesses: TopicStat[];
  roadmap: string[];
  questionRubrics: Record<string, TsaQuestionRubric>;
}

const LEVEL_META: Record<
  ThinkingLevel,
  { label: string; shortLabel: string; verbs: string; weight: number; targetRatioPct: number }
> = {
  M1: {
    label: 'Cấp độ 1: Tư duy tái hiện',
    shortLabel: 'M1 · Tái hiện',
    verbs: 'Xác định, tìm kiếm, lựa chọn, ghép nối, nhận biết trực tiếp',
    weight: 1.0,
    targetRatioPct: 40,
  },
  M2: {
    label: 'Cấp độ 2: Tư duy suy luận',
    shortLabel: 'M2 · Suy luận',
    verbs: 'Phân loại, đối chiếu minh chứng, tổng hợp, vận dụng quy trình',
    weight: 1.3,
    targetRatioPct: 30,
  },
  M3: {
    label: 'Cấp độ 3: Tư duy bậc cao',
    shortLabel: 'M3 · Bậc cao',
    verbs: 'Thiết lập mô hình, lập luận nhiều bước, kiểm tra giả thuyết',
    weight: 1.65,
    targetRatioPct: 30,
  },
};

export interface RuntimeTsaRubricJson {
  cognitive_levels?: Array<{
    code?: ThinkingLevel;
    name?: string;
    ratio_pct?: number;
    irt_weight?: number;
    verbs?: string[];
  }>;
  percentile_benchmarks?: Array<{
    min_score?: number;
    percentile_top?: number;
    tier?: string;
    hust_readiness?: string;
  }>;
}

let runtimeBenchmarks: RuntimeTsaRubricJson['percentile_benchmarks'] | null = null;
let rubricLoaded = false;

export async function loadTsaRubricFromPublic(): Promise<boolean> {
  if (rubricLoaded || typeof fetch !== 'function') return rubricLoaded;
  try {
    const res = await fetch('/tsa_rubric.json');
    if (!res.ok) return false;
    const data = (await res.json()) as RuntimeTsaRubricJson;
    if (Array.isArray(data.cognitive_levels)) {
      for (const lvl of data.cognitive_levels) {
        if (lvl.code && LEVEL_META[lvl.code]) {
          if (typeof lvl.irt_weight === 'number' && lvl.irt_weight > 0) {
            LEVEL_META[lvl.code].weight = lvl.irt_weight;
          }
          if (typeof lvl.ratio_pct === 'number' && lvl.ratio_pct > 0) {
            LEVEL_META[lvl.code].targetRatioPct = lvl.ratio_pct;
          }
          if (Array.isArray(lvl.verbs) && lvl.verbs.length > 0) {
            LEVEL_META[lvl.code].verbs = lvl.verbs.join(', ');
          }
        }
      }
    }
    if (Array.isArray(data.percentile_benchmarks) && data.percentile_benchmarks.length > 0) {
      runtimeBenchmarks = [...data.percentile_benchmarks].sort(
        (a, b) => (b.min_score ?? 0) - (a.min_score ?? 0)
      );
    }
    rubricLoaded = true;
    return true;
  } catch {
    return false;
  }
}

export function detectTsaDomain(q: Pick<Question, 'section' | 'sectionId'>, passage?: Passage): TsaDomain {
  const s = `${q.section ?? ''} ${q.sectionId ?? ''} ${passage?.section ?? ''}`.toLowerCase();
  if (s.includes('đọc') || s.includes('doc_hieu') || s.includes('doc-hieu') || s.includes('reading')) {
    return 'DOC_HIEU';
  }
  if (
    s.includes('khoa học') ||
    s.includes('khoa_hoc') ||
    s.includes('khoa-hoc') ||
    s.includes('vật lý') ||
    s.includes('hóa học') ||
    s.includes('sinh học') ||
    s.includes('scientific')
  ) {
    return 'KHOA_HOC';
  }
  return 'TOAN';
}

export function detectTsaTopic(
  q: Pick<Question, 'prompt' | 'section' | 'type' | 'images'>,
  domain: TsaDomain,
  passage?: Passage
): { topicCode: string; topicLabel: string } {
  const text = `${q.prompt ?? ''} ${q.section ?? ''} ${passage?.title ?? ''}`.toLowerCase();

  if (domain === 'TOAN') {
    if (
      text.includes('xác suất') ||
      text.includes('tổ hợp') ||
      text.includes('chỉnh hợp') ||
      text.includes('hoán vị') ||
      text.includes('thống kê') ||
      text.includes('trung vị') ||
      text.includes('phương sai') ||
      text.includes('độ lệch chuẩn')
    ) {
      return { topicCode: 'XAC_SUAT_THONG_KE', topicLabel: 'Xác suất & Thống kê' };
    }
    if (
      text.includes('hình học') ||
      text.includes('oxyz') ||
      text.includes('tam giác') ||
      text.includes('hình chóp') ||
      text.includes('lăng trụ') ||
      text.includes('mặt cầu') ||
      text.includes('mặt phẳng') ||
      text.includes('vectơ') ||
      text.includes('thể tích') ||
      text.includes('diện tích') ||
      text.includes('góc') ||
      text.includes('đường tròn')
    ) {
      return { topicCode: 'HINH_HOC_DO_LUONG', topicLabel: 'Hình học & Đo lường' };
    }
    if (
      text.includes('hàm số') ||
      text.includes('đạo hàm') ||
      text.includes('tích phân') ||
      text.includes('nguyên hàm') ||
      text.includes('cực trị') ||
      text.includes('tiệm cận') ||
      text.includes('giới hạn') ||
      text.includes('đồng biến') ||
      text.includes('nghịch biến') ||
      text.includes('đồ thị')
    ) {
      return { topicCode: 'GIAI_TICH', topicLabel: 'Giải tích & Hàm số' };
    }
    if (
      text.includes('chia hết') ||
      text.includes('ước') ||
      text.includes('bội') ||
      text.includes('nguyên tố') ||
      text.includes('đồng dư') ||
      text.includes('chữ số') ||
      text.includes('số tự nhiên') ||
      text.includes('số nguyên')
    ) {
      return { topicCode: 'SO_HOC', topicLabel: 'Số học' };
    }
    return { topicCode: 'DAI_SO', topicLabel: 'Đại số & Dãy số' };
  }

  if (domain === 'DOC_HIEU') {
    if (text.includes('ý chính') || text.includes('tiêu đề') || text.includes('nhan đề') || text.includes('mục đích chính')) {
      return { topicCode: 'Y_CHINH', topicLabel: 'Ý chính & Tiêu đề' };
    }
    if (text.includes('từ ') && (text.includes('nghĩa') || text.includes('đồng nghĩa') || text.includes('ngữ cảnh') || text.includes('ám chỉ'))) {
      return { topicCode: 'TU_VUNG_NGU_CANH', topicLabel: 'Từ vựng trong ngữ cảnh' };
    }
    if (text.includes('giọng điệu') || text.includes('thái độ') || text.includes('tác giả thể hiện')) {
      return { topicCode: 'GIONG_DIEU', topicLabel: 'Giọng điệu & Thái độ' };
    }
    if (text.includes('cấu trúc') || text.includes('chức năng') || text.includes('đoạn [') || text.includes('tác dụng')) {
      return { topicCode: 'CAU_TRUC', topicLabel: 'Cấu trúc & Liên kết đoạn' };
    }
    if (text.includes('suy ra') || text.includes('hàm ý') || text.includes('có thể kết luận') || text.includes('nếu ')) {
      return { topicCode: 'SUY_LUAN_HAM_Y', topicLabel: 'Suy luận & Hàm ý' };
    }
    if (text.includes('lập luận') || text.includes('bằng chứng') || text.includes('ủng hộ') || text.includes('phản bác')) {
      return { topicCode: 'DANH_GIA_LAP_LUAN', topicLabel: 'Đánh giá lập luận' };
    }
    return { topicCode: 'CHI_TIET', topicLabel: 'Chi tiết & Dẫn chứng' };
  }

  // KHOA_HOC
  if (text.includes('đồ thị') || text.includes('biểu đồ') || text.includes('bảng ') || (passage?.images?.length ?? 0) > 0) {
    return { topicCode: 'BIEU_DO_SO_LIEU', topicLabel: 'Bảng số liệu & Đồ thị' };
  }
  if (text.includes('thí nghiệm') || text.includes('mẫu đối chứng') || text.includes('biến độc lập') || text.includes('giả thuyết')) {
    return { topicCode: 'THI_NGHIEM', topicLabel: 'Phân tích Thí nghiệm' };
  }
  if (text.includes('nhà khoa học') || text.includes('quan điểm') || text.includes('học sinh 1') || text.includes('giả thuyết 1')) {
    return { topicCode: 'TRANH_LUAN', topicLabel: 'Tranh luận & Quan điểm' };
  }
  if (text.includes('đơn vị') || text.includes('sai số') || text.includes('thứ nguyên') || text.includes('tính ') || q.type === 'short_answer') {
    return { topicCode: 'TINH_TOAN_DON_VI', topicLabel: 'Thứ nguyên, Sai số & Tính toán' };
  }
  return { topicCode: 'NGUYEN_LY_KHOA_HOC', topicLabel: 'Nguyên lý & Quy luật khoa học' };
}

export function detectThinkingLevel(
  q: Question & { difficulty?: string },
  domain: TsaDomain
): ThinkingLevel {
  const rawDiff = (q.difficulty ?? '').toUpperCase().trim();
  if (rawDiff === 'M1' || rawDiff === 'M2' || rawDiff === 'M3') return rawDiff;

  const p = (q.prompt ?? '').toLowerCase();
  if (p.includes('[m3]') || p.includes('mức 3')) return 'M3';
  if (p.includes('[m2]') || p.includes('mức 2')) return 'M2';
  if (p.includes('[m1]') || p.includes('mức 1')) return 'M1';

  // Heuristic grounded in TSA Handbook p.8-9
  const m3Signals = [
    'giả thuyết',
    'mô hình',
    'tối ưu',
    'lớn nhất',
    'nhỏ nhất',
    'biện luận',
    'xác suất có điều kiện',
    'tổng quát',
    'suy ra',
    'phản bác',
    'ủng hộ quan điểm',
    'sai số',
    'không phù hợp với',
    'nhận định nào sau đây không',
  ];
  if (
    m3Signals.some((k) => p.includes(k)) ||
    (q.type === 'short_answer' && p.length > 140) ||
    (q.type === 'true_false' && (q.statements?.length ?? 0) >= 4) ||
    (q.type === 'multiple_choice_multi' && p.length > 120)
  ) {
    return 'M3';
  }

  const m2Signals = [
    'so sánh',
    'giải thích',
    'nguyên nhân',
    'mục đích',
    'tại sao',
    'vì sao',
    'tổng hợp',
    'dựa vào',
    'tính ',
    'tìm giá trị',
    'mối quan hệ',
    'tỉ lệ',
    'phần trăm',
  ];
  if (
    m2Signals.some((k) => p.includes(k)) ||
    q.type === 'drag_drop' ||
    q.type === 'short_answer' ||
    q.type === 'multiple_choice_multi' ||
    (domain !== 'DOC_HIEU' && p.length > 110)
  ) {
    return 'M2';
  }

  return 'M1';
}

function getTrapHintByType(type: QuestionType, domain: TsaDomain): string {
  switch (type) {
    case 'true_false':
      return 'Quy tắc All-or-Nothing: Phải kiểm tra độc lập từng mệnh đề (a, b, c, d); sai 1 ý sẽ mất toàn bộ điểm câu.';
    case 'multiple_choice_multi':
      return 'Quy tắc All-or-Nothing: Chọn đủ và đúng tất cả các phương án đúng; tránh chọn thừa hoặc sót phương án biên.';
    case 'drag_drop':
      return 'Kiểm tra ngữ pháp/đơn vị và mối liên hệ logic trước-sau ngay tại vị trí ô trống [[blank]].';
    case 'short_answer':
      return 'Lưu ý đơn vị đo, quy tắc làm tròn số thập phân và dấu âm/dương khi nhập đáp án ngắn.';
    default:
      if (domain === 'DOC_HIEU') {
        return 'Đối chiếu từ khóa trực tiếp trong ngữ liệu (scanning), cảnh giác bẫy suy diễn ngoài văn bản.';
      }
      if (domain === 'KHOA_HOC') {
        return 'Đọc kỹ đơn vị trục tọa độ, chú thích bảng/biểu đồ và điều kiện kiểm soát biến của thí nghiệm.';
      }
      return 'Kiểm tra điều kiện xác định và thử lại bằng giá trị đặc biệt để loại trừ đáp án nhiễu.';
  }
}

export function classifyQuestionTsaRubric(
  q: Question & { difficulty?: string; topic?: string },
  passage?: Passage
): TsaQuestionRubric {
  const domain = detectTsaDomain(q, passage);
  const domainLabel =
    domain === 'TOAN'
      ? 'Tư duy Toán học'
      : domain === 'DOC_HIEU'
        ? 'Tư duy Đọc hiểu'
        : 'Tư duy Khoa học';
  const { topicCode, topicLabel } = detectTsaTopic(q, domain, passage);
  const level = detectThinkingLevel(q, domain);
  const meta = LEVEL_META[level];

  return {
    domain,
    domainLabel,
    topicCode,
    topicLabel,
    level,
    levelLabel: meta.label,
    cognitiveVerbs: meta.verbs,
    weight: meta.weight,
    trapHint: getTrapHintByType(q.type, domain),
  };
}

export function formatHandbookExplanation(
  q: Question & { difficulty?: string },
  rawExplanation?: string,
  passage?: Passage
): string {
  const rubric = classifyQuestionTsaRubric(q, passage);
  const cleanRaw = (rawExplanation ?? q.explanation ?? '').trim();

  if (cleanRaw.includes('Nhận diện dạng bài & Cấp độ tư duy')) {
    return cleanRaw;
  }

  const header = `**1. Nhận diện dạng bài & Cấp độ tư duy:** ${rubric.domainLabel} · ${rubric.topicLabel} · **${rubric.levelLabel}** (${rubric.cognitiveVerbs}).\n**2. Dữ kiện & Bẫy cần lưu ý:** ${rubric.trapHint}`;

  if (!cleanRaw) {
    let ansSummary = '';
    if (q.type === 'single_choice' && q.correctOption) {
      ansSummary = `Đáp án chuẩn là **${q.correctOption}**.`;
    } else if (q.type === 'short_answer' && q.correctAnswers?.length) {
      ansSummary = `Đáp án chuẩn: **${q.correctAnswers.join(' / ')}**.`;
    } else if (q.type === 'true_false' && q.statements?.length) {
      ansSummary = q.statements.map((s) => `${s.id.toUpperCase()}: ${s.correct ? 'Đúng' : 'Sai'}`).join(' · ');
    } else if (q.type === 'drag_drop' && q.blanks?.length) {
      ansSummary = q.blanks.map((b, i) => `Ô ${i + 1}: **${b.correctWord}**`).join(' · ');
    }
    return `${header}\n**3. Các bước suy luận:** Đối chiếu trực tiếp dữ kiện đề bài và áp dụng quy trình giải chuẩn TSA.\n**4. Kết luận:** ${ansSummary || 'Kiểm tra lại đáp án chuẩn đã đánh dấu.'}`;
  }

  return `${header}\n**3. Các bước suy luận chi tiết:**\n${cleanRaw}`;
}

export function analyzeTsaPerformance(
  exam: Exam,
  result: ExamAttemptResult
): TsaPerformanceAnalysis {
  const passageMap = new Map(exam.passages.map((p) => [p.id, p]));
  const questionRubrics: Record<string, TsaQuestionRubric> = {};

  const levelBuckets: Record<ThinkingLevel, { correct: number; total: number }> = {
    M1: { correct: 0, total: 0 },
    M2: { correct: 0, total: 0 },
    M3: { correct: 0, total: 0 },
  };

  const topicMap = new Map<string, TopicStat>();

  let weightedEarned = 0;
  let weightedTotal = 0;

  for (const q of exam.questions) {
    const qRes = result.questionResults[q.id];
    if (!qRes) continue;
    const passage = q.passageId ? passageMap.get(q.passageId) : undefined;
    const rubric = classifyQuestionTsaRubric(q, passage);
    questionRubrics[q.id] = rubric;

    const isCorrect = qRes.isFullCorrect;
    levelBuckets[rubric.level].total += 1;
    if (isCorrect) levelBuckets[rubric.level].correct += 1;

    weightedTotal += rubric.weight;
    if (isCorrect) weightedEarned += rubric.weight;

    const tKey = `${rubric.domain}:${rubric.topicCode}`;
    const existing = topicMap.get(tKey) ?? {
      domain: rubric.domain,
      topicCode: rubric.topicCode,
      topicLabel: rubric.topicLabel,
      correct: 0,
      total: 0,
      accuracyPct: 0,
    };
    existing.total += 1;
    if (isCorrect) existing.correct += 1;
    existing.accuracyPct = Math.round((existing.correct / existing.total) * 100);
    topicMap.set(tKey, existing);
  }

  const maxScale = result.displayMaxScore || 100;
  const irtEstimatedScore =
    weightedTotal > 0
      ? Math.round((weightedEarned / weightedTotal) * maxScale * 100) / 100
      : result.displayScore;

  const score100 = maxScale > 0 ? (irtEstimatedScore / maxScale) * 100 : result.score100;

  let percentileTop = 75;
  let tierLabel = 'Cần củng cố nền tảng';
  let tierBadgeClass = 'bg-rose-50 border-rose-200 text-rose-800';
  let hustReadiness = 'Ưu tiên làm chắc câu M1 (40% đề) và rà soát kỹ dữ kiện trước khi làm câu M3.';

  if (score100 >= 85) {
    percentileTop = 1;
    tierLabel = 'Top 1% · Xuất sắc (Chuẩn ĐHBK Top ngành IT1/IT2/CE)';
    tierBadgeClass = 'bg-emerald-50 border-emerald-200 text-emerald-800';
    hustReadiness = 'Năng lực tư duy bậc cao rất vững. Duy trì tốc độ và tránh sai sót All-or-Nothing.';
  } else if (score100 >= 75) {
    percentileTop = 5;
    tierLabel = 'Top 5% · Rất tốt (Cạnh tranh mạnh ngành Kỹ thuật mũi nhọn)';
    tierBadgeClass = 'bg-teal-50 border-teal-200 text-teal-800';
    hustReadiness = 'Nền tảng M1–M2 chắc. Tập trung tối ưu câu M3 (trọng số IRT cao) để chạm mốc 85+.';
  } else if (score100 >= 65) {
    percentileTop = 15;
    tierLabel = 'Top 15% · Khá giỏi (An toàn đa số ngành ĐHBK Hà Nội)';
    tierBadgeClass = 'bg-sky-50 border-sky-200 text-sky-800';
    hustReadiness = 'Đủ khả năng bứt phá lên Top 5% nếu cải thiện thêm các dạng Đúng/Sai & Kéo thả ở mức M2–M3.';
  } else if (score100 >= 55) {
    percentileTop = 35;
    tierLabel = 'Top 35% · Trung bình khá';
    tierBadgeClass = 'bg-amber-50 border-amber-200 text-amber-800';
    hustReadiness = 'Cần nâng độ chính xác ở mức M2 (suy luận) và rút ngắn thời gian đọc bảng/biểu đồ.';
  } else if (score100 >= 45) {
    percentileTop = 60;
    tierLabel = 'Top 60% · Trung bình';
    tierBadgeClass = 'bg-orange-50 border-orange-200 text-orange-800';
    hustReadiness = 'Tập trung tối đa vào nhóm câu M1 (chiếm 40% đề) để không mất điểm nền tảng.';
  }

  if (runtimeBenchmarks && runtimeBenchmarks.length > 0) {
    const matched = runtimeBenchmarks.find((b) => score100 >= (b.min_score ?? 0));
    if (matched) {
      if (typeof matched.percentile_top === 'number') percentileTop = matched.percentile_top;
      if (matched.tier) tierLabel = matched.tier;
      if (matched.hust_readiness) hustReadiness = matched.hust_readiness;
    }
  }

  const levelStats: ThinkingLevelStat[] = (['M1', 'M2', 'M3'] as ThinkingLevel[]).map((lvl) => {
    const b = levelBuckets[lvl];
    return {
      level: lvl,
      label: LEVEL_META[lvl].label,
      shortLabel: LEVEL_META[lvl].shortLabel,
      correct: b.correct,
      total: b.total,
      accuracyPct: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
      targetRatioPct: LEVEL_META[lvl].targetRatioPct,
    };
  });

  const topicStats = Array.from(topicMap.values()).sort((a, b) => b.total - a.total);
  const strengths = topicStats.filter((t) => t.accuracyPct >= 75).slice(0, 3);
  const weaknesses = [...topicStats]
    .filter((t) => t.accuracyPct < 70)
    .sort((a, b) => a.accuracyPct - b.accuracyPct)
    .slice(0, 3);

  const roadmap: string[] = [];
  const m1 = levelStats[0];
  const m2 = levelStats[1];
  const m3 = levelStats[2];

  if (m1.total > 0 && m1.accuracyPct < 80) {
    roadmap.push(
      `Củng cố Cấp độ 1 (Tái hiện — đang đạt ${m1.accuracyPct}%): Áp dụng kỹ thuật đọc quét từ khóa (scanning) và kiểm tra công thức cơ bản để lấy trọn 40% điểm nền.`
    );
  }
  if (m2.total > 0 && m2.accuracyPct < 70) {
    roadmap.push(
      `Nâng cấp Cấp độ 2 (Suy luận — đang đạt ${m2.accuracyPct}%): Rèn kỹ năng đối chiếu minh chứng, tách biến thí nghiệm và kiểm tra đủ 4 ý ở câu Đúng/Sai.`
    );
  }
  if (m3.total > 0 && m3.accuracyPct < 60) {
    roadmap.push(
      `Bứt phá Cấp độ 3 (Bậc cao — đang đạt ${m3.accuracyPct}%): Câu M3 có trọng số IRT cao nhất (${LEVEL_META.M3.weight}x). Luyện mô hình hóa bài toán thực tế, kiểm tra thứ nguyên/đơn vị và làm tròn số.`
    );
  }
  if (weaknesses.length > 0) {
    roadmap.push(
      `Chuyên đề cần ưu tiên ôn lại theo Cẩm nang: ${weaknesses.map((w) => `${w.topicLabel} (${w.correct}/${w.total})`).join(', ')}.`
    );
  }
  if (roadmap.length === 0) {
    roadmap.push('Phong độ các mức độ tư duy M1–M3 rất cân bằng. Tiếp tục luyện đề full 100 câu bấm giờ 150 phút để giữ nhịp thi thật.');
  }

  return {
    irtEstimatedScore,
    maxScale,
    percentileTop,
    tierLabel,
    tierBadgeClass,
    hustReadiness,
    levelStats,
    topicStats,
    strengths,
    weaknesses,
    roadmap,
    questionRubrics,
  };
}
