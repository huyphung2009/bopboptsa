import type { Exam } from '../types/exam';
import {
  convertMatrixResultToExam,
  importQuestionsToBank,
  type TsaBankQuestion,
} from './tsaMathBank';

/** Vite glob: any new file in bank/*.json is bundled without a manual import list. */
const bankJsonModules = import.meta.glob('../../bank/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

function isReport(file: string): boolean {
  return /report.*\.json$/i.test(file) || /^(missing_answers|study_guides).*\.json$/i.test(file);
}

function basename(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || path;
}

function stem(fileName: string): string {
  return fileName.replace(/\.json$/i, '');
}

function looksLikeQuestion(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const o = item as Record<string, unknown>;
  const text = o.prompt ?? o.content ?? o.question;
  return typeof text === 'string' && text.trim().length > 0;
}

function extractQuestionPayload(data: unknown): unknown | null {
  if (Array.isArray(data)) {
    return data.some(looksLikeQuestion) ? data : null;
  }
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>;
    if (Array.isArray(o.questions) && o.questions.length > 0) return data;
    if (looksLikeQuestion(data)) return data;
  }
  return null;
}

function sourceLabelFromPath(path: string): string {
  return `bank/${stem(basename(path))}`;
}

export function loadBundledBankQuestions(): TsaBankQuestion[] {
  let bank: TsaBankQuestion[] = [];
  const paths = Object.keys(bankJsonModules).sort();
  for (const path of paths) {
    const file = basename(path);
    if (isReport(file)) continue;
    try {
      const payload = extractQuestionPayload(JSON.parse(bankJsonModules[path]));
      if (!payload) continue;
      bank = importQuestionsToBank(payload, bank, sourceLabelFromPath(path)).bank;
    } catch (error) {
      console.warn(`[bank] Không thể nạp ${file}:`, error);
    }
  }
  return bank;
}

export function loadBundledBankExams(): Exam[] {
  const exams: Exam[] = [];
  const paths = Object.keys(bankJsonModules).sort();
  for (const path of paths) {
    const file = basename(path);
    if (isReport(file)) continue;
    try {
      const payload = extractQuestionPayload(JSON.parse(bankJsonModules[path]));
      if (!payload) continue;
      const { added } = importQuestionsToBank(payload, [], sourceLabelFromPath(path));
      if (added.length === 0) continue;
      const title = `Kho bank — ${stem(file)}`;
      const exam = convertMatrixResultToExam(
        {
          mode: 'FULL_100',
          questions: added,
          matrix: [],
          notes: [],
          generatedAt: new Date().toISOString(),
        },
        title
      );
      exam.id = `bank-${stem(file)}`;
      exams.push(exam);
    } catch (error) {
      console.warn(`[bank] Không thể nạp ${file}:`, error);
    }
  }
  return exams;
}
