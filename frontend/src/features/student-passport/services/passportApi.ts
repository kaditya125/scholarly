import { api } from '../../../lib/api/client';
import {
  PASSPORT_SCHEMA_VERSION,
  PassportDayActivity,
  PassportMonthStamp,
  PassportPledgeState,
  StudentPassportSnapshot,
} from '../types/studentPassport.types';

export interface PassportShareStatusResponse {
  active: boolean;
  createdAt: string | null;
  revokedAt: string | null;
}

export interface PassportShareCreatedResponse {
  token: string;
  sharePath: string;
  shareUrl: string;
  createdAt: string;
}

export const studentPassportApi = {
  async get(year = 2026, refresh = false): Promise<StudentPassportSnapshot> {
    const qs = refresh ? '?refresh=1' : '';
    const { data } = await api.get<StudentPassportSnapshot>(`/passport/${year}${qs}`);
    return data;
  },

  async stampPledge(year = 2026): Promise<PassportPledgeState> {
    const { data } = await api.post<{ pledge: PassportPledgeState }>(`/passport/${year}/pledge`);
    return data.pledge;
  },

  async getShareStatus(year = 2026): Promise<PassportShareStatusResponse> {
    const { data } = await api.get<PassportShareStatusResponse>(`/passport/${year}/share`);
    return data;
  },

  async createShare(year = 2026): Promise<PassportShareCreatedResponse> {
    const { data } = await api.post<PassportShareCreatedResponse>(`/passport/${year}/share`);
    return data;
  },

  async revokeShare(year = 2026): Promise<PassportShareStatusResponse> {
    const { data } = await api.delete<PassportShareStatusResponse>(`/passport/${year}/share`);
    return data;
  },

  async getPublicShared(token: string): Promise<StudentPassportSnapshot> {
    const { data } = await api.get<StudentPassportSnapshot>(`/passport/public/${encodeURIComponent(token)}`);
    return data;
  },
};

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Deterministic preview snapshot used ONLY on /passport/preview or ?preview=demo (never on live accounts). */
export function buildDemoSnapshot(year = 2026, customName = 'Aditya Kumar'): StudentPassportSnapshot {
  const rand = seededRandom(year * 131 + 2026);
  const monthLabels = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const monthDayTargets = [0, 0, 7, 10, 12, 17, 14, 16, 19, 24, 18, 11];
  const peakIdx = 9; // OCT

  const months: PassportMonthStamp[] = monthLabels.map((label, month) => {
    const activeDays = monthDayTargets[month];
    return {
      month,
      label,
      activeDays,
      sessionsCount: activeDays > 0 ? Math.max(activeDays, Math.round(activeDays * 1.9)) : 0,
      status: month < 2 ? 'not_started' : month === peakIdx ? 'peak' : activeDays > 0 ? 'active' : 'off',
    };
  });

  const activeDayDates = new Set<string>();
  const dailyHeatmap: PassportDayActivity[] = [];
  const startUtc = Date.UTC(year, 0, 1);
  const endUtc = Date.UTC(year + 1, 0, 1);

  for (let m = 0; m < 12; m += 1) {
    const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const target = monthDayTargets[m];
    const picked = new Set<number>();
    while (picked.size < target) {
      picked.add(1 + Math.floor(rand() * daysInMonth));
    }
    for (const d of picked) {
      activeDayDates.add(`${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }

  for (let ms = startUtc; ms < endUtc; ms += 86400000) {
    const d = new Date(ms);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    if (activeDayDates.has(date)) {
      const m = d.getUTCMonth();
      const base = m === peakIdx ? 0.55 : 0.2;
      const r = Math.min(1, base + rand() * 0.65);
      const level: 0 | 1 | 2 | 3 | 4 = r > 0.8 ? 4 : r > 0.55 ? 3 : r > 0.32 ? 2 : 1;
      dailyHeatmap.push({ date, count: level * 3, level });
    } else {
      dailyHeatmap.push({ date, count: 0, level: 0 });
    }
  }

  const parts = customName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] || 'Scholar';
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : firstName.slice(0, 2).toUpperCase();
  const surname = (parts.length > 1 ? parts[parts.length - 1] : firstName).toUpperCase().replace(/[^A-Z]/g, '');
  const given = (parts.length > 1 ? parts.slice(0, -1).join('<') : 'STUDENT').toUpperCase().replace(/[^A-Z<]/g, '');

  const activeDays = monthDayTargets.reduce((a, b) => a + b, 0);
  const mrz1 = `P<SDY${surname}<<${given}<<UPSC`.padEnd(44, '<').slice(0, 44);
  const mrz2 = `SDY${year}<<${activeDays}D<<10M12<<PEAK<OCT<<A84<<${String(year).slice(-2)}`.padEnd(44, '<').slice(0, 44);

  return {
    year,
    schemaVersion: PASSPORT_SCHEMA_VERSION,
    isDemo: true,
    timezone: 'Asia/Kolkata',
    identity: {
      userId: 'demo-preview',
      displayName: customName,
      firstName,
      initials,
      photoURL: null,
      email: null,
      plan: 'pro',
      targetExam: 'UPSC CSE',
      targetYear: String(year + 1),
      board: null,
      classLevel: 'Graduate',
      stream: 'General Studies',
      preferredLanguage: 'English',
      preparationLevel: 'Intermediate',
      learningStyles: ['Visual Maps', 'Mock Sprints', 'Audio Briefs'],
      subjects: ['Indian Polity', 'Modern History', 'Economy', 'Geography', 'Environment'],
      joinedAt: `${year}-03-04T09:15:00.000Z`,
      joinedMonthLabel: `March ${year}`,
      passportNumber: `SDY-${String(year).slice(-2)}-002026`,
      mrzLine1: mrz1,
      mrzLine2: mrz2,
    },
    yearActivity: {
      activeDays,
      activeMonths: 10,
      firstActivityDate: `${year}-03-04`,
      startMonthLabel: 'March',
      peakMonthIndex: peakIdx,
      peakMonthLabel: 'OCT',
      peakMonthDays: 24,
      narrative: `You started in March and studied on ${activeDays} days. October was your busiest month.`,
      months,
      dailyHeatmap,
    },
    creations: {
      totalMilestones: 42,
      heroLabel: 'study milestones.',
      notebooksCount: 8,
      sourcesCount: 29,
      quizzesCompleted: 19,
      podcastsCount: 6,
      doubtsSaved: 9,
      doubtsSolved: 7,
      plannerTasksCompleted: 64,
      discussionsCount: 12,
      featuredItems: [
        { id: 'nb-1', kind: 'notebook', title: 'Indian Polity Notes', subtitle: '12 sources', initials: 'IP', accent: 'mint', href: '/notebooks', meta: 'Polity' },
        { id: 'qz-1', kind: 'quiz', title: 'UPSC Prelims Mock #07', subtitle: '84% · 100 Qs', initials: 'PM', accent: 'lavender', href: '/tests', meta: 'Mock Test', score: 84 },
        { id: 'pd-1', kind: 'podcast', title: 'Monetary Policy Brief', subtitle: '14 min audio', initials: 'MP', accent: 'amber', href: '/podcasts', meta: 'Podcast' },
      ],
    },
    studyEffort: {
      promptsSent: 412,
      promptsSource: 'messages',
      aiSessionsCount: 54,
      voiceMinutes: 46,
      questionsAttempted: 1640,
      questionsCorrect: 1378,
      averageAccuracy: 84,
      mockTestsCount: 8,
      pyqPapersCount: 3,
      topicQuizzesCount: 8,
      bestAccuracy: 92,
      totalQuizMinutes: 640,
      avgPromptsPerSession: 7.6,
      totalActions: 2180,
      totalActionsLabel: 'STUDY ACTIONS TOTAL',
      distanceMiles: 1.0,
      finishLineMiles: 2.0,
      finishLineLabel: '2 mi stroll',
      distanceCopy: "That's 1.0 mi, with the 2 mi stroll finish line in sight!",
      bestModelUsed: 'Gemini 2.5 Pro',
      topConversation: {
        sessionId: 'demo-session',
        title: 'Federalism & Centre-State Fiscal Relations',
        topicType: 'study-guide',
        selectedModel: 'Gemini 2.5 Pro',
        messageCount: 68,
        userMessageCount: 31,
        dateLabel: 'OCT 18',
        href: '/chat',
      },
    },
    records: {
      recentTests: [
        { id: 't1', title: 'UPSC Prelims Mock #07', kind: 'mock-test', totalQuestions: 100, accuracy: 84, score: 138.5, maxMarks: 200, dateLabel: 'OCT 21', href: '/tests' },
        { id: 't2', title: '2024 Prelims GS Paper I', kind: 'pyq-paper', totalQuestions: 100, accuracy: 79, score: 121.0, maxMarks: 200, dateLabel: 'OCT 09', href: '/tests' },
        { id: 't3', title: 'Indian Polity Sprint', kind: 'topic', totalQuestions: 25, accuracy: 92, score: 22.5, maxMarks: 25, dateLabel: 'SEP 27', href: '/tests' },
        { id: 't4', title: 'Fiscal Policy Weak Drill', kind: 'weak-areas', totalQuestions: 20, accuracy: 75, score: 13.8, maxMarks: 20, dateLabel: 'SEP 12', href: '/tests' },
        { id: 't5', title: 'Modern History Checkpoint', kind: 'topic', totalQuestions: 30, accuracy: 67, score: 19.0, maxMarks: 30, dateLabel: 'MAY 19', href: '/tests' },
      ],
      solvedDoubts: [
        { id: 'd1', question: 'Difference between Article 32 and Article 226 writ jurisdiction?', subject: 'Polity', chapter: 'Fundamental Rights', status: 'reviewed', dateLabel: 'OCT 14' },
        { id: 'd2', question: 'Why does a repo rate hike dampen headline inflation slowly?', subject: 'Economy', chapter: 'Monetary Policy', status: 'reviewed', dateLabel: 'OCT 03' },
        { id: 'd3', question: 'Compare El Nino Modoki vs classic El Nino on Indian monsoon', subject: 'Geography', chapter: 'Climatology', status: 'reviewed', dateLabel: 'SEP 19' },
        { id: 'd4', question: 'Key provisions of the 106th Constitutional Amendment Act', subject: 'Polity', chapter: 'Amendments', status: 'open', dateLabel: 'NOV 02' },
      ],
      podcasts: [
        { id: 'p1', title: 'Monetary Policy Brief', durationMin: 14, language: 'English', status: 'READY', dateLabel: 'OCT 15', playsCount: 3, completed: true },
        { id: 'p2', title: 'Constitutional Amendments', durationMin: 18, language: 'Hinglish', status: 'READY', dateLabel: 'SEP 22', playsCount: 2, completed: true },
        { id: 'p3', title: '1857 Revolt Revision', durationMin: 11, language: 'English', status: 'READY', dateLabel: 'AUG 19', playsCount: 1, completed: true },
        { id: 'p4', title: 'Monsoon Dynamics Deep Dive', durationMin: 16, language: 'English', status: 'READY', dateLabel: 'JUL 10', playsCount: 1, completed: false },
      ],
      totalPodcastMinutes: 74,
      podcastsReadyCount: 6,
      podcastsPlayedCount: 5,
      podcastsCompletedCount: 4,
      podcastsReplayedCount: 2,
      podcastBookmarksCount: 7,
      podcastLiveQuestionsCount: 3,
      openDoubtsCount: 2,
    },
    learning: {
      coursesCompletedCount: 1,
      coursesActiveCount: 2,
      coursesPendingCount: 0,
      courses: [
        { classId: 'c1', title: 'Indian Polity Foundation', subject: 'Polity', state: 'completed', statusLabel: 'COMPLETED (BY TEACHER)' },
        { classId: 'c2', title: 'Modern History GS Batch', subject: 'History', state: 'active', statusLabel: 'IN PROGRESS' },
        { classId: 'c3', title: 'Economy Current Affairs', subject: 'Economy', state: 'active', statusLabel: 'IN PROGRESS' },
      ],
      topicsLearnedCount: 18,
      learnedTopics: [
        { id: 'lt1', title: 'Fundamental Rights', subject: 'Polity', masteryPercent: 92, attempts: 48, trend: 'improving', source: 'quiz_accuracy' },
        { id: 'lt2', title: 'Parliamentary Procedures', subject: 'Polity', masteryPercent: 86, attempts: 36, trend: 'improving', source: 'quiz_accuracy' },
        { id: 'lt3', title: 'Modern History 1905–47', subject: 'History', masteryPercent: 81, attempts: 42, trend: 'steady', source: 'quiz_accuracy' },
        { id: 'lt4', title: 'Indian Monsoon', subject: 'Geography', masteryPercent: 74, attempts: 24, trend: 'improving', source: 'quiz_accuracy' },
        { id: 'lt5', title: 'Monetary Policy Tools', subject: 'Economy', masteryPercent: 62, attempts: 18, trend: 'steady', source: 'quiz_accuracy' },
        { id: 'lt6', title: 'Fiscal Policy & FRBM', subject: 'Economy', masteryPercent: 54, attempts: 14, trend: 'declining', source: 'quiz_accuracy' },
      ],
      syllabusCoverageStatus: 'INSUFFICIENT_DATA',
      baselineReadinessScore: 54,
    },
    knowledge: {
      totalTokens: 1_420_000,
      promptTokens: 580_000,
      completionTokens: 840_000,
      tokenSource: 'measured',
      costRecordsTruncated: false,
      bookEquivalent: {
        title: 'Indian Polity',
        author: 'M. Laxmikanth',
        tokensPerCopy: 260_000,
        copies: 5.5,
        badgeLabel: '≈ 5.5× INDIAN POLITY',
      },
      milestones: [
        { id: 'ai-chat', label: 'AI Tutor Chat', shortLabel: 'AI CHAT', firstMonth: 2, firstDateLabel: 'MAR 04', count: 54, color: 'cobalt', kind: 'tool' },
        { id: 'quizzes', label: 'Mock Tests & Quizzes', shortLabel: 'MOCK TESTS', firstMonth: 3, firstDateLabel: 'APR 11', count: 19, color: 'terracotta', kind: 'tool' },
        { id: 'notebooks', label: 'Smart Notebooks', shortLabel: 'NOTEBOOKS', firstMonth: 4, firstDateLabel: 'MAY 06', count: 8, color: 'mustard', kind: 'tool' },
        { id: 'podcasts', label: 'AI Podcasts', shortLabel: 'PODCASTS', firstMonth: 6, firstDateLabel: 'JUL 10', count: 6, color: 'sage', kind: 'tool' },
      ],
      strongTopics: ['Fundamental Rights', 'Modern History'],
      weakTopics: ['Fiscal Policy', 'Monetary Tools'],
    },
    rhythm: {
      hasData: true,
      headline: 'Saturday nights.',
      postcardTitle: 'SATURDAY NIGHTS',
      peakWindowLabel: '8PM–12AM',
      hourlyCounts: [4, 2, 1, 0, 0, 2, 5, 9, 10, 7, 6, 8, 9, 11, 13, 12, 10, 14, 16, 20, 26, 31, 28, 17],
      peakHours: [20, 21, 22, 23],
      weekdayCounts: [12, 16, 14, 15, 19, 34, 24],
      peakWeekdayIndex: 5,
      longestStreak: 14,
      storedLongestStreak: 14,
      currentStreak: 5,
      streakRangeLabel: 'OCT 11 – OCT 24',
      streakCalendarDays: [18, 19, 20, 21, 22, 23, 24],
      xp: 3840,
      level: 39,
      rank: 'Platinum',
    },
    summary: {
      toolsUsed: [
        { id: 'chat', label: 'AI CHAT', count: 54, color: '#3f5ce0' },
        { id: 'tests', label: 'QUIZZES', count: 19, color: '#f26f6c' },
        { id: 'notebooks', label: 'NOTEBOOKS', count: 8, color: '#e4b730' },
        { id: 'podcasts', label: 'PODCASTS', count: 6, color: '#4c9e78' },
        { id: 'doubts', label: 'DOUBTS', count: 9, color: '#c2574f' },
        { id: 'planner', label: 'PLANNER', count: 64, color: '#6457a6' },
      ],
      interactions: [
        { id: 'questions', label: 'Questions Solved', count: 1640, sharePercent: 75, color: '#ed6b76' },
        { id: 'chat', label: 'AI Tutor Prompts', count: 412, sharePercent: 19, color: '#3b54d8' },
        { id: 'planner', label: 'Planner Tasks Done', count: 64, sharePercent: 3, color: '#6457a6' },
        { id: 'notebooks', label: 'Notebooks & Sources', count: 37, sharePercent: 2, color: '#ebcb62' },
        { id: 'community', label: 'Community Threads', count: 12, sharePercent: 1, color: '#b5651d' },
        { id: 'doubts', label: 'Doubts Saved', count: 9, sharePercent: 1, color: '#c2574f' },
        { id: 'podcasts', label: 'Podcasts Created', count: 6, sharePercent: 1, color: '#65b99b' },
      ],
      totalInteractions: 2180,
      readinessScore: null,
      readinessStatus: 'INSUFFICIENT_DATA',
      readinessReason: '2 of 6 readiness dimensions measured (SAMPLE)',
      measuredDimensionsCount: 2,
      completionPercentage: null,
      progressLabel: 'Exam-Ready Momentum',
      topStrength: 'Fundamental Rights',
      nextFocus: 'Fiscal Policy',
      targetGoalNote: `Target cycle: UPSC CSE ${year + 1}`,
      nextYearCta: `CRACK UPSC\nIN ${year + 1}?`,
    },
    pledge: {
      stamped: false,
      stampedAt: null,
      targetYear: year + 1,
    },
    meta: {
      generatedAt: new Date().toISOString(),
      hasAnyActivity: true,
      degradedSources: [],
      sampledChatSessions: 54,
      totalChatSessions: 54,
      failedChatSessions: 0,
      failedClassesCount: 0,
      snapshotHit: true,
    },
  };
}
