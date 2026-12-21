export type ExamType = 'TSA' | 'HSA' | 'VACT' | 'THPTQG' | 'QDA' | 'VSAT' | 'BCA';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice_multi'
  | 'true_false'
  | 'drag_drop'
  | 'short_answer';

export interface ExamSection {
  id: string;
  title: string;
  duration_minutes: number;
  max_score?: number;
}

export interface Passage {
  id: string;
  title: string;
  section?: string;
  sectionId?: string;
  content: string;
  images?: string[];
}

export interface ChoiceOption {
  id: string;
  text: string;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  correct: boolean;
}

export interface DragDropBlank {
  id: string;
  correctWord: string;
}

export interface AnswerMeta {
  source?: string;
  is_ai_answer?: boolean;
  badge_label?: string;
  key_conflict?: boolean;
}

export interface Question {
  id: string;
  type: QuestionType;
  section: string;
  sectionId?: string;
  passageId?: string;
  prompt: string;
  images?: string[];
  // single_choice
  options?: ChoiceOption[];
  correctOption?: string;
  // true_false
  statements?: TrueFalseStatement[];
  // drag_drop
  wordBank?: string[];
  blanks?: DragDropBlank[];
  // short_answer
  correctAnswers?: string[];
  placeholder?: string;
  // explanation
  explanation?: string;
  points?: number;
  answer_meta?: AnswerMeta;
  source?: string;
  source_pdf?: string;
  source_file?: string;
  sourceExam?: string;
  filename?: string;
  pdf?: string;
  file?: string;
  origin?: string;
  page?: number | string;
  page_number?: number | string;
  source_page?: number | string;
  domain?: string;
  topic?: string;
  skill?: string;
  level?: string;
  meta?: { source?: string; page?: number | string; [key: string]: unknown };
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  exam_type?: ExamType;
  section?: string;
  duration_minutes: number;
  anti_cheat?: boolean;
  continuous_mode?: boolean;
  access_code?: string | null;
  access_expires_at?: string | null;
  irt_release_mode?: 'immediate' | 'scheduled' | 'hidden';
  irt_release_at?: string | null;
  max_attempts_per_user?: number | null;
  sections?: ExamSection[];
  passages: Passage[];
  questions: Question[];
  created_at?: string;
  is_sample?: boolean;
}

export type UserAnswerValue =
  | string // single_choice or short_answer
  | string[] // multiple_choice_multi: selected option IDs
  | Record<string, boolean | null> // true_false: statementId -> true/false/null
  | Record<string, string>; // drag_drop: blankId -> word

export type UserAnswers = Record<string, UserAnswerValue>;

export interface QuestionResult {
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  isFullCorrect: boolean;
  isPartialCorrect: boolean;
  isAnswered: boolean;
}

export interface SectionResultSummary {
  sectionId: string;
  title: string;
  correctCount: number;
  totalQuestions: number;
  rawScore: number;
  maxScore: number;
  scaledScore: number;
  sectionMaxScore: number;
  accuracyPct: number;
}

export interface ViolationLogEntry {
  question_number: number;
  section_title?: string;
  elapsed_seconds: number;
  reason: string;
  timestamp?: string;
}

export interface ExamAttemptResult {
  examId: string;
  examTitle: string;
  examType: ExamType;
  studentName: string;
  avatarUrl?: string | null;
  score100: number;
  displayScore: number;
  displayMaxScore: number;
  rawScore: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  violationCount?: number;
  isFlagged?: boolean;
  violationLogs?: ViolationLogEntry[];
  sectionResults?: SectionResultSummary[];
  questionResults: Record<string, QuestionResult>;
  questionTimes?: Record<string, number>;
  answers: UserAnswers;
  submittedAt: string;
}

export interface AttemptRecord {
  id?: string;
  exam_id: string;
  exam_type?: ExamType;
  student_name: string;
  score: number;
  max_score?: number;
  correct_count: number;
  total_questions: number;
  time_spent_seconds: number;
  violation_count?: number;
  is_flagged?: boolean;
  is_cheating?: boolean;
  status?: string;
  violation_logs?: ViolationLogEntry[] | null;
  section_scores?: SectionResultSummary[] | null;
  user_answers?: UserAnswers | null;
  question_times?: Record<string, number> | null;
  user_id?: string | null;
  avatar_url?: string | null;
  created_at?: string;
}

export interface ExamAccessCodeRecord {
  id?: string;
  exam_id: string;
  code: string;
  is_used?: boolean;
  used_by?: string | null;
  used_at?: string | null;
  expires_at?: string | null;
  max_attempts_per_user?: number | null;
  created_at?: string;
}
