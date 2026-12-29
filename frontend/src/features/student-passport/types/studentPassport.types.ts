/**
 * Frontend mirror of the Sadhya Student Passport v2 backend contract.
 * Single snapshot consumed identically by both Immersive 3D and Lightweight editions.
 */

export const PASSPORT_SCHEMA_VERSION = 2;

export type PassportMetricStatus =
  | 'AVAILABLE'
  | 'INSUFFICIENT_DATA'
  | 'NOT_SET'
  | 'STALE'
  | 'UNAVAILABLE';

export interface PassportMonthStamp {
  month: number;
  label: string;
  activeDays: number;
  sessionsCount: number;
  status: 'not_started' | 'off' | 'active' | 'peak';
}

export interface PassportDayActivity {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface PassportFeaturedItem {
  id: string;
  kind: 'notebook' | 'quiz' | 'podcast' | 'chat';
  title: string;
  subtitle: string;
  initials: string;
  accent: 'mint' | 'lavender' | 'sky' | 'amber' | 'rose';
  href: string;
  meta?: string;
  score?: number;
}

export interface PassportSkillMilestone {
  id: string;
  label: string;
  shortLabel: string;
  firstMonth: number;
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

export interface StudentPassportSnapshot {
  year: number;
  schemaVersion?: number;
  isDemo: boolean;
  isPublicShare?: boolean;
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
    totalActions: number;
    totalActionsLabel: string;
    distanceMiles: number;
    finishLineMiles: number;
    finishLineLabel: string;
    distanceCopy: string;
    bestModelUsed: string | null;
    topConversation: PassportTopConversation | null;
  };
  records: {
    recentTests: PassportTestItem[];
    solvedDoubts: PassportDoubtItem[];
    podcasts: PassportPodcastItem[];
    totalPodcastMinutes: number;
    podcastsReadyCount?: number;
    podcastsPlayedCount?: number;
    podcastsCompletedCount?: number;
    podcastsReplayedCount?: number;
    podcastBookmarksCount?: number;
    podcastLiveQuestionsCount?: number;
    openDoubtsCount: number;
  };
  learning: {
    coursesCompletedCount: number;
    coursesActiveCount: number;
    coursesPendingCount?: number;
    courses: PassportCourseItem[];
    topicsLearnedCount: number;
    learnedTopics: PassportLearnedTopic[];
    syllabusCoverageStatus?: PassportMetricStatus;
    baselineReadinessScore?: number | null;
    /** From the starting check for the current exam. */
    baselineLevel?: { level: string; evidence: string } | null;
  };
  knowledge: {
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
    tokenSource: 'measured' | 'estimated' | 'mixed' | 'none';
    costRecordsTruncated?: boolean;
    bookEquivalent: PassportBookEquivalent;
    milestones: PassportSkillMilestone[];
    strongTopics: string[];
    weakTopics: string[];
  };
  rhythm: {
    hasData: boolean;
    headline: string;
    postcardTitle: string;
    peakWindowLabel: string;
    hourlyCounts: number[];
    peakHours: number[];
    weekdayCounts: number[];
    peakWeekdayIndex: number | null;
    longestStreak: number;
    storedLongestStreak?: number;
    currentStreak: number;
    streakRangeLabel: string | null;
    streakCalendarDays: number[];
    xp: number;
    level: number;
    rank: string;
  };
  summary: {
    toolsUsed: { id: string; label: string; count: number; color: string }[];
    interactions: PassportInteractionSlice[];
    totalInteractions: number;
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

/** Complete 16-view Sadhya Student Passport sequence (Cover + 13 Chapters + Back Cover + Closing Card). */
export type GatePageId =
  | 'cover'
  | 'ch01'
  | 'ch02'
  | 'ch03'
  | 'ch04'
  | 'ch05'
  | 'ch06'
  | 'ch07'
  | 'ch08'
  | 'ch09'
  | 'ch10'
  | 'ch11'
  | 'ch12'
  | 'ch13'
  | 'back'
  | 'end';

export const GATE_PAGES: readonly GatePageId[] = [
  'cover',
  'ch01',
  'ch02',
  'ch03',
  'ch04',
  'ch05',
  'ch06',
  'ch07',
  'ch08',
  'ch09',
  'ch10',
  'ch11',
  'ch12',
  'ch13',
  'back',
  'end',
] as const;

export const GATE_PAGE_LABELS: Record<GatePageId, string> = {
  cover: 'Cover',
  ch01: '01',
  ch02: '02',
  ch03: '03',
  ch04: '04',
  ch05: '05',
  ch06: '06',
  ch07: '07',
  ch08: '08',
  ch09: '09',
  ch10: '10',
  ch11: '11',
  ch12: '12',
  ch13: '13',
  back: 'Back',
  end: '2027',
};

export const GATE_PAGE_TITLES: Record<GatePageId, string> = {
  cover: 'Cover',
  ch01: 'Meet the Learner',
  ch02: 'Your Year, Stamped',
  ch03: 'Syllabus Expedition',
  ch04: 'Mastery Map',
  ch05: 'AI Learning Journey',
  ch06: 'The Practice Ground',
  ch07: 'Knowledge Library',
  ch08: 'Beyond the Screen',
  ch09: 'Learning Rhythm',
  ch10: 'Achievements',
  ch11: 'Progress You Made',
  ch12: 'Your Next Chapter',
  ch13: 'Note from the Founder',
  back: 'Back Cover',
  end: 'Start 2027',
};

export type PassportViewMode = '3d' | 'lightweight';
