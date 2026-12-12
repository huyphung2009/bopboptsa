import type { Exam, ExamAttemptResult, Question } from '../types/exam';
import { resolveExamSections } from './examSections';

export interface SectionQuestionStatusItem {
  questionId: string;
  sectionQuestionNumber: number;
  globalQuestionNumber: number;
  status: 'correct' | 'wrong' | 'unanswered';
}

export interface SectionDetailedReport {
  sectionId: string;
  title: string;
  correctCount: number;
  totalQuestions: number;
  accuracyPct: number;
  scaledScore: number;
  sectionMaxScore: number;
  timeSpentSeconds: number;
  timeFormatted: string;
  tone: 'high' | 'mid' | 'low';
  currentAbility: string;
  quickAdvice: string[];
  questionStatuses: SectionQuestionStatusItem[];
}

export function formatHmsDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function detectQuestionTypeHint(q: Question): string {
  switch (q.type) {
    case 'true_false':
      return 'Đúng/Sai nhiều ý';
    case 'drag_drop':
      return 'Kéo thả/Điền từ';
    case 'short_answer':
      return 'Trả lời ngắn';
    case 'multiple_choice_multi':
      return 'Chọn nhiều đáp án';
    default:
      return 'Trắc nghiệm';
  }
}

export function buildSectionDetailedReports(
  exam: Exam,
  result: ExamAttemptResult
): SectionDetailedReport[] {
  const resolvedSections = resolveExamSections(exam, { ignoreContinuous: true });
  const totalExamQuestions = Math.max(
    1,
    resolvedSections.reduce((sum, s) => sum + s.questions.length, 0)
  );
  const globalIndexMap = new Map<string, number>();
  exam.questions.forEach((q, idx) => globalIndexMap.set(q.id, idx + 1));

  const sectionResultMap = new Map(
    (result.sectionResults ?? []).map((sr) => [sr.sectionId, sr])
  );

  return resolvedSections.map((sec) => {
    const sr = sectionResultMap.get(sec.id);
    const totalQuestions = sec.questions.length;
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let trackedSecSeconds = 0;
    let unansweredLastQuarter = 0;

    const wrongNums: number[] = [];
    const wrongTypes = new Set<string>();
    const lastQuarterStart = Math.floor(totalQuestions * 0.75);

    const questionStatuses: SectionQuestionStatusItem[] = sec.questions.map(
      (q, idx) => {
        const qRes = result.questionResults[q.id];
        const isCorrect = Boolean(qRes?.isFullCorrect);
        const isAnswered = Boolean(qRes?.isAnswered);
        const status: 'correct' | 'wrong' | 'unanswered' = isCorrect
          ? 'correct'
          : isAnswered
            ? 'wrong'
            : 'unanswered';

        if (status === 'correct') correctCount += 1;
        else if (status === 'wrong') {
          wrongCount += 1;
          wrongNums.push(idx + 1);
          wrongTypes.add(detectQuestionTypeHint(q));
        } else {
          unansweredCount += 1;
          wrongNums.push(idx + 1);
          if (idx >= lastQuarterStart) unansweredLastQuarter += 1;
        }

        const qTime = result.questionTimes?.[q.id];
        if (typeof qTime === 'number' && qTime > 0) {
          trackedSecSeconds += qTime;
        }

        return {
          questionId: q.id,
          sectionQuestionNumber: idx + 1,
          globalQuestionNumber: globalIndexMap.get(q.id) ?? idx + 1,
          status,
        };
      }
    );

    const finalCorrect = sr?.correctCount ?? correctCount;
    const accuracyPct =
      totalQuestions > 0 ? Math.round((finalCorrect / totalQuestions) * 100) : 0;

    const timeSpentSeconds =
      trackedSecSeconds > 0
        ? Math.round(trackedSecSeconds)
        : resolvedSections.length === 1
          ? result.timeSpentSeconds
          : Math.max(
              1,
              Math.round((totalQuestions / totalExamQuestions) * result.timeSpentSeconds)
            );

    const allowedSeconds = Math.max(60, (sec.duration_minutes || 40) * 60);
    const paceRatio = timeSpentSeconds / allowedSeconds;
    const tone: 'high' | 'mid' | 'low' =
      accuracyPct >= 75 ? 'high' : accuracyPct >= 55 ? 'mid' : 'low';

    let currentAbility = '';
    if (tone === 'high') {
      currentAbility = `Mức tư duy cao (M2–M3): Nền tảng kiến thức vững chắc, khả năng phân tích – suy luận và xử lý thông tin trong phần ${sec.title} đạt độ chính xác cao (${accuracyPct}%).`;
    } else if (tone === 'mid') {
      currentAbility = `Mức khá – vận dụng (M1–M2): Nắm tốt các câu hỏi nhận biết và thông hiểu, bước đầu xử lý được câu vận dụng nhưng còn vấp ở một số câu phân loại (${accuracyPct}%).`;
    } else {
      currentAbility = `Mức cơ bản (M1): Cần củng cố lại kiến thức nền tảng, kỹ năng đọc hiểu dữ kiện và phương pháp giải chuẩn cho phần ${sec.title} (${accuracyPct}%).`;
    }

    if (paceRatio < 0.45) {
      currentAbility += ' Tốc độ hoàn thành rất nhanh.';
    } else if (paceRatio > 0.95) {
      currentAbility += ' Thời gian làm bài sát ngưỡng tối đa của phần thi.';
    } else {
      currentAbility += ' Nhịp độ phân bổ thời gian tương đối ổn định.';
    }

    const quickAdvice: string[] = [];

    if (wrongNums.length > 0) {
      const sampleNums = wrongNums.slice(0, 6).map((n) => `Câu ${n}`).join(', ');
      const suffix = wrongNums.length > 6 ? ` và ${wrongNums.length - 6} câu khác` : '';
      const typeHint =
        wrongTypes.size > 0
          ? ` (chủ yếu ở dạng ${Array.from(wrongTypes).slice(0, 2).join(', ')})`
          : '';
      quickAdvice.push(
        `Rà soát lại ${wrongNums.length} câu chưa đạt điểm trọn vẹn (${sampleNums}${suffix})${typeHint} để khắc phục lỗ hổng kiến thức và bẫy đề.`
      );
    } else {
      quickAdvice.push(
        'Hoàn thành xuất sắc toàn bộ câu hỏi của phần thi; tiếp tục duy trì độ chính xác và rèn thêm câu vận dụng cao.'
      );
    }

    if (unansweredLastQuarter >= 2 || (unansweredCount > 0 && paceRatio >= 0.9)) {
      quickAdvice.push(
        `Còn bỏ trống ${unansweredCount} câu (nhiều câu ở cuối phần) do sát giờ — nên giới hạn tối đa ~90 giây/câu khó và đánh dấu quay lại sau để không mất điểm câu dễ.`
      );
    } else if (paceRatio < 0.45 && accuracyPct < 80) {
      quickAdvice.push(
        'Thời gian làm bài khá vội vàng dẫn đến sai sót đáng tiếc — hãy dành thêm thời gian kiểm tra lại điều kiện bài toán và đối chiếu phương án trước khi chuyển câu.'
      );
    } else {
      quickAdvice.push(
        'Tốc độ xử lý hiện tại phù hợp với cấu trúc đề; hãy ưu tiên làm chắc các câu mức M1–M2 trước khi đầu tư thời gian cho câu phân loại M3.'
      );
    }

    if (wrongCount > 0 || unansweredCount > 0) {
      quickAdvice.push(
        'Bấm "Xem câu đúng sai" ở góc phải để nhảy thẳng tới lời giải chi tiết của từng câu sai và lưu vào Sổ tay câu sai.'
      );
    }

    return {
      sectionId: sec.id,
      title: sec.title,
      correctCount: finalCorrect,
      totalQuestions,
      accuracyPct,
      scaledScore: sr?.scaledScore ?? 0,
      sectionMaxScore: sr?.sectionMaxScore ?? totalQuestions,
      timeSpentSeconds,
      timeFormatted: formatHmsDuration(timeSpentSeconds),
      tone,
      currentAbility,
      quickAdvice,
      questionStatuses,
    };
  });
}

export async function generateGeminiSectionAdvice(params: {
  apiKey: string;
  model?: string;
  exam: Exam;
  result: ExamAttemptResult;
  reports: SectionDetailedReport[];
}): Promise<Record<string, { currentAbility: string; quickAdvice: string[] }>> {
  const { apiKey, model = 'gemini-flash-latest', exam, result, reports } = params;
  const cleanModel = model.replace(/^models\//, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;

  const summaryInput = reports.map((r) => {
    const wrongIds = new Set(
      r.questionStatuses
        .filter((s) => s.status !== 'correct')
        .map((s) => s.questionId)
    );
    const wrongSnippets = exam.questions
      .filter((q) => wrongIds.has(q.id))
      .slice(0, 6)
      .map((q) => q.prompt.replace(/\s+/g, ' ').slice(0, 120));

    return {
      sectionId: r.sectionId,
      title: r.title,
      correct: `${r.correctCount}/${r.totalQuestions} (${r.accuracyPct}%)`,
      time: r.timeFormatted,
      wrongSamples: wrongSnippets,
    };
  });

  const prompt = `Bạn là chuyên gia khảo thí phân tích phiếu báo điểm kỳ thi ${exam.exam_type || 'TSA'} (${result.examTitle}).
Dựa trên kết quả từng phần dưới đây, hãy viết nhận xét học thuật ngắn gọn, súc tích bằng tiếng Việt cho từng sectionId.
DỮ LIỆU:
${JSON.stringify(summaryInput, null, 2)}

Trả về JSON thuần theo đúng dạng object map theo sectionId:
{
  "<sectionId>": {
    "currentAbility": "1-2 câu nhận xét năng lực hiện tại (Mức cơ bản / khá / tư duy cao M2-M3) và tốc độ làm bài.",
    "quickAdvice": ["Gạch đầu dòng tư vấn 1 cụ thể theo câu sai", "Gạch đầu dòng tư vấn 2 về chiến lược thời gian"]
  }
}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.25,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API lỗi HTTP ${res.status}`);
  }
  const data = await res.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini không trả về nội dung.');

  return JSON.parse(
    text
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim()
  );
}
