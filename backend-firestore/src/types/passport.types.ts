/**
 * Shared contract for the Sadhya Student Passport (/api/passport/:year).
 *
 * Honesty contract (aligned with LearningStateService):
 *   - Every count and metric is derived from real persisted Firestore documents.
 *   - Absence of evidence is never silently coerced to zero.
 *   - Unavailable, truncated, or fallback sources are surfaced explicitly in `meta`.
 */

export const PASSPORT_SCHEMA_VERSION = 2;

export type PassportMetricStatus =
  | 'AVAILABLE'
  | 'INSUFFICIENT_DATA'
  | 'NOT_SET'
  | 'STALE'
  | 'UNAVAILABLE';

export interface PassportMonthStamp {
  /** 0-indexed month (0 = JAN .. 11 = DEC) */
  month: number;
  label: string;
  activeDays: number;
  sessionsCount: number;
  status: 'not_started' | 'off' | 'active' | 'peak';
}

export interface PassportDayActivity {
  /** YYYY-MM-DD in student's timezone (IST by default) */
  date: string;
  /** Raw combined activity count for that day */
  count: number;
  /** Discrete intensity 0..4 for square heatmap rendering */
  level: 0 | 1 | 2 | 3 | 4;
}

export interface PassportFeaturedItem {
  id: string;
  kind: 'notebook' | 'quiz' | 'podcast' | 'chat';
  title: string;
  subtitle: string;
  initials: string;
  accent: 'mint' | 'lavender' | 'sky' | 'amber' | 'rose';
  /** Internal Sadhya route to open this item in live mode */
  href: string;
  meta?: string;
  score?: number;
}

export interface PassportSkillMilestone {
  id: string;
  label: string;
  shortLabel: string;
  /** 0-indexed month first used (0 = JAN .. 11 = DEC) */
  firstMonth: number;
  /** Formatted short date e.g. "JUN 12" */
  firstDateLabel: string;
  count: number;
  color: 'terracotta' | 'cobalt' | 'mustard' | 'sage' | 'plum' | 'coral';
  kind: 'tool' | 'subject';
}

export interface PassportBookEquivalent {
  title: string;
  author: string;
  tokensPerCopy: number;
  copies: number;
  badgeLabel: string;
}

export interface PassportTestItem {
  id: string;
  title: string;
  kind: 'mock-test' | 'pyq-paper' | 'topic' | 'weak-areas' | 'notebook' | 'quiz';
  totalQuestions: number;
  accuracy: number | null;
  score: number | null;
  maxMarks: number | null;
  dateLabel: string;
  href: string;
}

export interface PassportDoubtItem {
  id: string;
  question: string;
  subject: string;
  chapter: string | null;
  status: 'reviewed' | 'open';
  dateLabel: string;
}

export interface PassportPodcastItem {
  id: string;
  title: string;
  durationMin: number | null;
  language: string;
  status: string;
  dateLabel: string;
  playsCount?: number;
  completed?: boolean;
}

export interface PassportTopConversation {
  sessionId: string;
  title: string;
  topicType: string;
  selectedModel: string | null;
  messageCount: number;
  userMessageCount: number;
  dateLabel: string;
  href: string;
}

export interface PassportCourseItem {
  classId: string;
  title: string;
  subject: string | null;
  state: 'completed' | 'active' | 'pending' | 'other';
  statusLabel: string;
}

export interface PassportLearnedTopic {
  id: string;
  title: string;
  subject: string | null;
  masteryPercent: number;
  attempts: number;
  trend: 'improving' | 'declining' | 'steady' | null;
  source?: 'mastery_engine' | 'quiz_accuracy';
}

export interface PassportInteractionSlice {
  id: string;
  label: string;
  count: number;
  sharePercent: number;
  color: string;
}

export interface PassportPledgeState {
  stamped: boolean;
  stampedAt: string | null;
  targetYear: number;
}

export interface StudentPassportData {
  year: number;
  /** Schema version of the snapshot payload */
  schemaVersion?: number;
  /** True only for explicit preview/demo mode; always false from /api/passport */
  isDemo: boolean;
  /** IANA timezone used to bucket hours/days */
  timezone: string;

  identity: {
    userId: string;
    displayName: string;
    firstName: string;
    initials: string;
    photoURL: string | null;
    email: string | null;
    plan: 'free' | 'pro' | string;
    targetExam: string;
    targetYear: string | null;
    board: string | null;
    classLevel: string | null;
    stream?: string | null;
    preferredLanguage: string | null;
    preparationLevel: string | null;
    learningStyles?: string[];
    subjects: string[];
    joinedAt: string | null;
    joinedMonthLabel: string | null;
    passportNumber: string;
    mrzLine1: string;
    mrzLine2: string;
  };

  yearActivity: {
    activeDays: number;
    activeMonths: number;
    firstActivityDate?: string | null;
    startMonthLabel: string | null;
    peakMonthIndex: number | null;
    peakMonthLabel: string | null;
    peakMonthDays: number;
    narrative: string;
    months: PassportMonthStamp[];
    dailyHeatmap: PassportDayActivity[];
  };

  creations: {
    /** Total milestones shown as hero number */
    totalMilestones: number;
    heroLabel: string;
    notebooksCount: number;
    sourcesCount: number;
    quizzesCompleted: number;
    podcastsCount: number;
    doubtsSaved: number;
    doubtsSolved: number;
    plannerTasksCompleted: number;
    discussionsCount: number;
    featuredItems: PassportFeaturedItem[];
  };

  studyEffort: {
    promptsSent: number;
    /** Explicit honesty marker: true message rows vs fallback session count */
    promptsSource?: 'messages' | 'sessions_fallback' | 'none';
    aiSessionsCount: number;
    voiceMinutes?: number;
    questionsAttempted: number;
    questionsCorrect: number;
    averageAccuracy: number | null;
    mockTestsCount: number;
    pyqPapersCount: number;
    topicQuizzesCount: number;
    bestAccuracy: number | null;
    totalQuizMinutes: number;
    avgPromptsPerSession: number;
    /** Combined tangible interactions displayed on the marathon bib */
    totalActions: number;
    totalActionsLabel: string;
    /** Footstep-to-mile playful metric for the marathon track */
    distanceMiles: number;
    finishLineMiles: number;
    finishLineLabel: string;
    distanceCopy: string;
    bestModelUsed: string | null;
    topConversation: PassportTopConversation | null;
  };

  /** Dedicated Tests, Doubts & Podcasts detail lists (100% real records) */
  records: {
    recentTests: PassportTestItem[];
    solvedDoubts: PassportDoubtItem[];
    podcasts: PassportPodcastItem[];
    /** Sum across ALL READY podcasts in year (never truncated to slice) */
    totalPodcastMinutes: number;
    podcastsReadyCount?: number;
    podcastsPlayedCount?: number;
    podcastsCompletedCount?: number;
    podcastsReplayedCount?: number;
    podcastBookmarksCount?: number;
    podcastLiveQuestionsCount?: number;
    openDoubtsCount: number;
  };

  /** Courses completed/enrolled & real concepts learned */
  learning: {
    coursesCompletedCount: number;
    coursesActiveCount: number;
    coursesPendingCount?: number;
    courses: PassportCourseItem[];
    topicsLearnedCount: number;
    learnedTopics: PassportLearnedTopic[];
    syllabusCoverageStatus?: PassportMetricStatus;
    baselineReadinessScore?: number | null;
    /** Level from the starting check, with how much evidence is behind it. */
    baselineLevel?: { level: string; evidence: string } | null;
  };

  knowledge: {
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
    /** Exact source so the UI labels estimates honestly */
    tokenSource: 'measured' | 'estimated' | 'mixed' | 'none';
    costRecordsTruncated?: boolean;
    bookEquivalent: PassportBookEquivalent;
    milestones: PassportSkillMilestone[];
    strongTopics: string[];
    weakTopics: string[];
  };

  rhythm: {
    hasData: boolean;
    /** e.g. "Saturday nights." */
    headline: string;
    /** e.g. "SATURDAY NIGHTS" */
    postcardTitle: string;
    /** e.g. "8PM–12AM" */
    peakWindowLabel: string;
    /** 24 buckets indexed 0..23 in local IST time */
    hourlyCounts: number[];
    /** Indices of peak hours highlighted gold on the radial dial */
    peakHours: number[];
    /** 7 buckets indexed 0 (MON) .. 6 (SUN) */
    weekdayCounts: number[];
    peakWeekdayIndex: number | null;
    longestStreak: number;
    storedLongestStreak?: number;
    currentStreak: number;
    streakRangeLabel: string | null;
    /** Day numbers for mini streak calendar squares (max 7) */
    streakCalendarDays: number[];
    xp: number;
    level: number;
    rank: string;
  };

  summary: {
    /** Feature badges stamped in the "Your 2026 Toolkit" postal block */
    toolsUsed: { id: string; label: string; count: number; color: string }[];
    /** Detailed per-feature interaction counts & shares */
    interactions: PassportInteractionSlice[];
    totalInteractions: number;
    /** Authoritative LearningStateService score — null when insufficient/deferred */
    readinessScore: number | null;
    readinessStatus?: PassportMetricStatus;
    readinessReason?: string | null;
    measuredDimensionsCount?: number;
    completionPercentage: number | null;
    progressLabel: string;
    topStrength: string | null;
    nextFocus: string | null;
    targetGoalNote: string | null;
    nextYearCta: string;
  };

  pledge?: PassportPledgeState;

  meta: {
    generatedAt: string;
    hasAnyActivity: boolean;
    degradedSources: string[];
    sampledChatSessions: number;
    totalChatSessions: number;
    failedChatSessions?: number;
    failedClassesCount?: number;
    snapshotHit?: boolean;
    cacheHit?: boolean;
    refreshThrottled?: boolean;
  };
}
