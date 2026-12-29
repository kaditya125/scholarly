/**
 * The learning profile's shape, the choices that are the same for every exam, and the completion
 * percentage. Anything that depends on the exam comes from the server's exam configuration
 * (lib/examConfig.ts). GOAL_GROUPS, BOARDS and SUBJECTS are the teacher screens' own lists.
 */

export type PreparationLevel = 'beginner' | 'intermediate' | 'advanced';

export interface LearningProfile {
  /** Primary goal — an exam ("NEET") or a class ("Class 10"). */
  goal?: string;
  /** The exam in the central configuration (/exam-config), and the student's answers about it. */
  examId?: string;
  examSelections?: Record<string, string>;
  /** Those answers in words, written by the server: "Tier II · Most posts". */
  examDetail?: string;
  /** Mirrored from goal by the backend for legacy checks. */
  targetExam?: string;
  board?: string;
  classLevel?: string;
  stream?: string;
  subjects?: string[];
  preparationLevel?: PreparationLevel;
  /** Concrete aspiration, e.g. "650+ marks", "AIR under 1000". */
  target?: string;
  targetKind?: string;
  /** Hours per day (0.5 = 30 min). */
  dailyStudyHours?: number;
  learningStyles?: string[];
  preferredLanguage?: string;
  targetYear?: string;
  weakAreas?: string[];
  onboardedAt?: string;
  isComplete?: boolean;
  /** The result of the starting check, written by the server. */
  baselineSummary?: {
    examId?: string; completedAt?: number; assessedLevel?: 'foundation' | 'developing' | 'strong' | null; evidence?: 'low' | 'moderate' | 'high'; accuracyPct?: number | null;
  };
  hasCelebratedOnboarding?: boolean;
}

// ─── Option lists ────────────────────────────────────────────────────────────

/** Grouped so the wizard can show classes and exams as visually distinct clusters. */
export const GOAL_GROUPS: { label: string; options: string[] }[] = [
  { label: 'School Boards', options: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'CBSE', 'ICSE', 'State Board'] },
  { label: 'Medical & Engineering', options: ['NEET', 'JEE Main', 'JEE Advanced'] },
  { label: 'Civil Services & State PSC', options: ['UPSC CSE', 'BPSC', 'State PSC'] },
  { label: 'SSC, Banking & Railways', options: ['SSC CGL', 'SSC CHSL', 'IBPS PO', 'SBI PO', 'RBI Grade B', 'RRB NTPC'] },
  { label: 'Teaching & University', options: ['CUET', 'Bihar TRE', 'Bihar STET', 'CTET / STET', 'UGC NET'] },
  { label: 'Other (Planned)', options: ['GATE', 'Olympiads', 'Foundation', 'College', 'Other'] },
];

export const GOALS: string[] = GOAL_GROUPS.flatMap((g) => g.options);

export const BOARDS = ['CBSE', 'ICSE', 'State Board', 'IB', 'Cambridge', 'Other'];

export const SUBJECTS = [
  'Physics', 'Chemistry', 'Biology', 'Mathematics',
  'English', 'Hindi', 'Computer Science',
  'History', 'Geography', 'Political Science', 'Economics',
  'Accountancy', 'Business Studies', 'General Knowledge', 'Reasoning',
];

export const LEVELS: { value: PreparationLevel; label: string; hint: string }[] = [
  { value: 'beginner', label: 'Beginner', hint: 'Most of this is new to me' },
  { value: 'intermediate', label: 'Intermediate', hint: 'I know the basics and need practice' },
  { value: 'advanced', label: 'Advanced', hint: 'I have covered most of it and want to sharpen' },
];

export const STUDY_TIMES: { value: number; label: string }[] = [
  { value: 0.5, label: '30 min' },
  { value: 1, label: '1 hour' },
  { value: 2, label: '2 hours' },
  { value: 3, label: '3 hours' },
  { value: 4, label: '4+ hours' },
];

/** Only choices that change how the tutor writes an explanation. */
export const LEARNING_STYLES = ['Step by step', 'Worked examples', 'Real-life examples', 'Diagrams and tables', 'Short summaries', 'Practice questions'];

export const LANGUAGES = ['English', 'Hindi', 'Bilingual'];

// ─── Completion ──────────────────────────────────────────────────────────────

/**
 * What makes a profile complete. Only things every student has: a board belongs to school students
 * and a target is optional, so neither can hold the number below 100.
 */
const COMPLETION_FIELDS: (keyof LearningProfile)[] = ['goal', 'subjects', 'preparationLevel', 'dailyStudyHours', 'learningStyles', 'preferredLanguage'];

function isFilled(value: unknown): boolean {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return value > 0;
  return true;
}

/** Percentage (0-100) of the core profile fields that are filled. */
export function profileCompletion(profile?: LearningProfile | null): number {
  if (!profile) return 0;
  const filled = COMPLETION_FIELDS.filter((f) => isFilled(profile[f])).length;
  return Math.round((filled / COMPLETION_FIELDS.length) * 100);
}

/** A short human summary of the goal for the dashboard card, e.g. "Preparing for NEET". */
export function goalHeadline(profile?: LearningProfile | null): string | null {
  if (!profile) return null;
  const goal = profile.goal || profile.targetExam || profile.classLevel;
  if (!goal && !profile.board && !profile.stream && !profile.target) return null;

  if (!goal) {
    if (profile.board) return `${profile.board} Student Profile`;
    if (profile.stream) return `${profile.stream} Learning Profile`;
    return 'Customized AI Learning Profile';
  }

  const year = profile.targetYear ? ` ${profile.targetYear}` : '';
  return /^Class\b/i.test(goal) ? `Studying ${goal}${year}` : `Preparing for ${goal}${year}`;
}
