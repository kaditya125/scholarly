/**
 * The central examination configuration: one validated description per exam, read by the onboarding
 * wizard, Settings, profile validation and the baseline assessment. Nothing exam-specific about
 * onboarding belongs anywhere else.
 */

export type ExamCategory = 'school' | 'engineering-medical' | 'civil-services' | 'ssc-railways' | 'banking' | 'teaching' | 'university' | 'other';

/** Which past-paper policy the baseline may use for this exam. See services/assessment/baselineBank. */
export type BankPolicy = 'none' | 'ssc-transcribed' | 'jee-main-official' | 'neet' | 'official-key' | 'upsc-mirror' | 'stet-provisional';

/**
 * How far the structure and syllabus have been checked.
 *   official  — read from the conducting body's own document
 *   secondary — agrees across published sources, but the body's own document could not be read
 *   broad     — broad areas only: the real syllabus varies (school boards, state commissions)
 */
export type SyllabusStatus = 'official' | 'secondary' | 'broad';

/** answers a student gave to the structure questions, e.g. { stage: 'tier-1', postGroup: 'jso' } */
export type ExamSelections = Record<string, string>;

/** Every key must match one of its values. */
export type When = Record<string, readonly string[]>;

export interface StructureOption {
  id: string;
  label: string;
  description?: string;
  when?: When;
}

export interface StructureField {
  /** Stored in profile.examSelections under this key. */
  key: string;
  label: string;
  help?: string;
  options: StructureOption[];
  /** Preselected, for when one answer is right for most students. */
  defaultOption?: string;
  when?: When;
}

export interface ExamComponent {
  name: string;
  /** scored: counts toward merit · qualifying: only has to be cleared · screening: decides who goes on */
  role: 'scored' | 'qualifying' | 'screening' | 'interview' | 'skill';
  detail?: string;
  when?: When;
}

export interface ExamStage {
  id: string;
  name: string;
  note?: string;
  components: ExamComponent[];
  when?: When;
}

export interface ExamSubject {
  id: string;
  name: string;
  description: string;
  topics: string[];
  /** Qualifying components are labelled as such and are not preselected. */
  role?: 'scored' | 'qualifying';
  when?: When;
  /** Off = offered but not preselected. */
  preselect?: boolean;
  /** Set when the baseline cannot fairly test it; the student sees this reason. */
  notAssessed?: string;
  /** Subject names this exam's past papers use, for the question bank. */
  bankSubjects?: string[];
  /** Units older papers still test but the current syllabus has dropped. A question on one is refused. */
  dropped?: string[];
}

export type TargetKind = 'qualify' | 'score' | 'rank' | 'percentile';

export interface ExamConfiguration {
  examId: string;
  /** Stored in profile.goal / targetExam. Must stay resolvable by detectExamId where a corpus exists. */
  goal: string;
  examName: string;
  shortName: string;
  /** Older profile.goal values and other names that mean this exam. */
  aliases: string[];
  category: ExamCategory;
  conductingAuthority: string;
  educationLevel: string;
  syllabus: {
    version: string;
    status: SyllabusStatus;
    source: string;
    checkedOn: string;
    /** Id of the stored canonical syllabus, when one exists. */
    canonicalSyllabusId?: string;
    /** Shown to the student whenever it matters to them. */
    note?: string;
  };
  structure: { fields: StructureField[]; stages: ExamStage[] };
  subjects: ExamSubject[];
  maxSubjects?: number;
  onboarding: {
    showBoardSelection: boolean;
    showClassSelection: boolean;
    showStreamSelection: boolean;
    showTargetSelection: boolean;
    showLearningPreferences: boolean;
  };
  target: { kinds: TargetKind[]; maxMarks?: number; cycleLabel: string };
  assessment: {
    enabled: boolean;
    /** Why there is no baseline, when enabled is false. */
    reason?: string;
    questionTypes: string[];
    difficultyLevels: string[];
    bank: BankPolicy;
    /** Corpus examId in pyq_questions, when it differs from examId. */
    bankExamId?: string;
    /** Extra line for the question writer about this exam's real style. */
    style?: string;
  };
}

/** What the student sees and what validation accepts, once their structure answers are known. */
export interface ResolvedSubject {
  id: string;
  name: string;
  description: string;
  topics: string[];
  topicCount: number;
  role: 'scored' | 'qualifying';
  preselect: boolean;
  assessable: boolean;
  notAssessed?: string;
}
