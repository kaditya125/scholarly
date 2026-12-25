/**
 * Client-side mirror of backend-firestore/src/types/passport.types.ts
 * for the Sadhya Study Passport (/passport, /wrapped, /passport/preview).
 */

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
}

export interface PassportInteractionSlice {
  id: string;
  label: string;
  count: number;
  sharePercent: number;
  color: string;
}

export interface StudentPassportData {
  year: number;
  isDemo: boolean;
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
    preferredLanguage: string | null;
    preparationLevel: string | null;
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
    aiSessionsCount: number;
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
    openDoubtsCount: number;
  };

  learning: {
    coursesCompletedCount: number;
    coursesActiveCount: number;
    courses: PassportCourseItem[];
    topicsLearnedCount: number;
    learnedTopics: PassportLearnedTopic[];
  };

  knowledge: {
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
    tokenSource: 'measured' | 'estimated' | 'mixed' | 'none';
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
    completionPercentage: number | null;
    progressLabel: string;
    topStrength: string | null;
    nextFocus: string | null;
    targetGoalNote: string | null;
    nextYearCta: string;
  };

  meta: {
    generatedAt: string;
    hasAnyActivity: boolean;
    degradedSources: string[];
    sampledChatSessions: number;
    totalChatSessions: number;
    cacheHit?: boolean;
  };
}
