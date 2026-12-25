import { api } from './client';
import type { PassportDayActivity, StudentPassportData } from '../../types/passport.types';

export const passportApi = {
  async get(year = 2026, refresh = false): Promise<StudentPassportData> {
    const query = refresh ? '?refresh=1' : '';
    const { data } = await api.get<StudentPassportData>(`/passport/${year}${query}`);
    return data;
  },
};

function generateDemoHeatmap(year: number): PassportDayActivity[] {
  const days: PassportDayActivity[] = [];
  const startUtc = Date.UTC(year, 0, 1);
  const endUtc = Date.UTC(year + 1, 0, 1);
  let seed = 42026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let ms = startUtc; ms < endUtc; ms += 86400000) {
    const d = new Date(ms);
    const m = d.getUTCMonth();
    const dow = d.getUTCDay();
    const date = `${d.getUTCFullYear()}-${String(m + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;

    let prob = 0;
    if (m === 0 || m === 1) prob = 0;
    else if (m === 2) prob = 0.25;
    else if (m === 3) prob = 0.35;
    else if (m === 4) prob = 0.45;
    else if (m === 5) prob = 0.65;
    else if (m === 6) prob = 0.55;
    else if (m === 7) prob = 0.6;
    else if (m === 8) prob = 0.72;
    else if (m === 9) prob = 0.88;
    else if (m === 10) prob = 0.78;
    else prob = 0.62;

    if (dow === 6) prob += 0.14;
    const hit = rand() < prob;
    if (!hit) {
      days.push({ date, count: 0, level: 0 });
    } else {
      const r = rand();
      const level: 1 | 2 | 3 | 4 = r > 0.8 ? 4 : r > 0.55 ? 3 : r > 0.28 ? 2 : 1;
      days.push({ date, count: level * 4, level });
    }
  }
  return days;
}

/**
 * Sample showcase passport ONLY for explicit /passport/preview or ?preview=demo mode.
 * Clearly flagged `isDemo: true` so the UI always displays a SAMPLE PREVIEW badge.
 */
export function buildDemoPassport(year = 2026, customName?: string): StudentPassportData {
  const displayName = (customName || '').trim() || 'Aditya Kumar';
  const parts = displayName.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || 'Aditya';
  const initials =
    parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : firstName.slice(0, 2).toUpperCase();
  const surnameMrz = (parts.length > 1 ? parts[parts.length - 1] : firstName)
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const givenMrz = (parts.length > 1 ? parts.slice(0, -1).join('<') : 'STUDENT')
    .toUpperCase()
    .replace(/[^A-Z<]/g, '');

  const mrzLine1 = `P<SDY${surnameMrz}<<${givenMrz}<<UPSC`.padEnd(44, '<').slice(0, 44);
  const mrzLine2 = `SDY${year}<<148D<<10M12<<PEAK<OCT<<A84<<${String(year).slice(-2)}`
    .padEnd(44, '<')
    .slice(0, 44);

  return {
    year,
    isDemo: true,
    timezone: 'Asia/Kolkata',
    identity: {
      userId: 'demo-preview',
      displayName,
      firstName,
      initials,
      photoURL: null,
      email: 'preview@sadhya.app',
      plan: 'pro',
      targetExam: 'UPSC CSE',
      targetYear: String(year + 1),
      board: 'Civil Services',
      classLevel: 'Graduate',
      preferredLanguage: 'English',
      preparationLevel: 'intermediate',
      subjects: ['Polity', 'Economy', 'Modern History', 'Geography', 'Environment', 'CSAT'],
      joinedAt: `${year}-03-04T06:00:00.000Z`,
      joinedMonthLabel: `March ${year}`,
      passportNumber: `SDY-${String(year).slice(-2)}-001024`,
      mrzLine1,
      mrzLine2,
    },
    yearActivity: {
      activeDays: 148,
      activeMonths: 10,
      startMonthLabel: 'March',
      peakMonthIndex: 9,
      peakMonthLabel: 'OCT',
      peakMonthDays: 24,
      narrative: `You started in March and studied on 148 days. October was your busiest month.`,
      months: [
        { month: 0, label: 'JAN', activeDays: 0, sessionsCount: 0, status: 'not_started' },
        { month: 1, label: 'FEB', activeDays: 0, sessionsCount: 0, status: 'not_started' },
        { month: 2, label: 'MAR', activeDays: 7, sessionsCount: 14, status: 'active' },
        { month: 3, label: 'APR', activeDays: 10, sessionsCount: 22, status: 'active' },
        { month: 4, label: 'MAY', activeDays: 12, sessionsCount: 27, status: 'active' },
        { month: 5, label: 'JUN', activeDays: 17, sessionsCount: 38, status: 'active' },
        { month: 6, label: 'JUL', activeDays: 14, sessionsCount: 31, status: 'active' },
        { month: 7, label: 'AUG', activeDays: 16, sessionsCount: 34, status: 'active' },
        { month: 8, label: 'SEP', activeDays: 19, sessionsCount: 41, status: 'active' },
        { month: 9, label: 'OCT', activeDays: 24, sessionsCount: 59, status: 'peak' },
        { month: 10, label: 'NOV', activeDays: 18, sessionsCount: 43, status: 'active' },
        { month: 11, label: 'DEC', activeDays: 11, sessionsCount: 25, status: 'active' },
      ],
      dailyHeatmap: generateDemoHeatmap(year),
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
        { id: 'demo-nb-1', kind: 'notebook', title: 'Indian Polity Notes', subtitle: '9 sources · Laxmikanth', initials: 'IP', accent: 'mint', href: '/notebooks', meta: 'Notebook' },
        { id: 'demo-quiz-1', kind: 'quiz', title: 'Prelims Mock #07', subtitle: '84% · 100 Qs', initials: 'PM', accent: 'lavender', href: '/tests', meta: 'Mock Test', score: 84 },
        { id: 'demo-pod-1', kind: 'podcast', title: 'Monetary Policy Brief', subtitle: '14 min audio', initials: 'MP', accent: 'amber', href: '/podcasts', meta: 'Podcast' },
      ],
    },
    studyEffort: {
      promptsSent: 412,
      aiSessionsCount: 68,
      questionsAttempted: 1640,
      questionsCorrect: 1378,
      averageAccuracy: 84,
      mockTestsCount: 8,
      pyqPapersCount: 3,
      topicQuizzesCount: 8,
      bestAccuracy: 92,
      totalQuizMinutes: 640,
      avgPromptsPerSession: 6.1,
      totalActions: 2166,
      totalActionsLabel: 'STUDY ACTIONS TOTAL',
      distanceMiles: 1.0,
      finishLineMiles: 2.0,
      finishLineLabel: '2 mi stroll',
      distanceCopy: `That's 1.0 mi, with the 2 mi stroll finish line in sight!`,
      bestModelUsed: 'gemini-2.5-pro',
      topConversation: {
        sessionId: 'demo-chat-1',
        title: 'Fundamental Rights vs DPSP',
        topicType: 'study-guide',
        selectedModel: 'gemini-2.5-pro',
        messageCount: 38,
        userMessageCount: 19,
        dateLabel: 'OCT 14',
        href: '/chat',
      },
    },
    records: {
      recentTests: [
        { id: 't1', title: 'UPSC Prelims Mock #07', kind: 'mock-test', totalQuestions: 100, accuracy: 84, score: 138.5, maxMarks: 200, dateLabel: 'OCT 21', href: '/tests' },
        { id: 't2', title: '2024 Prelims GS Paper I', kind: 'pyq-paper', totalQuestions: 100, accuracy: 79, score: 121.0, maxMarks: 200, dateLabel: 'OCT 09', href: '/tests' },
        { id: 't3', title: 'Indian Polity Sprint', kind: 'topic', totalQuestions: 25, accuracy: 92, score: 22.5, maxMarks: 25, dateLabel: 'SEP 27', href: '/tests' },
        { id: 't4', title: 'Fiscal Policy Weak Drill', kind: 'weak-areas', totalQuestions: 20, accuracy: 75, score: 13.8, maxMarks: 20, dateLabel: 'SEP 12', href: '/tests' },
      ],
      solvedDoubts: [
        { id: 'd1', question: 'Difference between Article 32 and Article 226 writ jurisdiction?', subject: 'Polity', chapter: 'Fundamental Rights', status: 'reviewed', dateLabel: 'OCT 18' },
        { id: 'd2', question: 'Why does repo rate hike dampen headline inflation slowly?', subject: 'Economy', chapter: 'Monetary Policy', status: 'reviewed', dateLabel: 'OCT 11' },
        { id: 'd3', question: 'Compare El Nino Modoki vs classic El Nino on Indian monsoon', subject: 'Geography', chapter: 'Climatology', status: 'reviewed', dateLabel: 'SEP 29' },
        { id: 'd4', question: 'Role of Anti-Defection Law in Tenth Schedule exceptions', subject: 'Polity', chapter: 'Parliament', status: 'open', dateLabel: 'NOV 03' },
      ],
      podcasts: [
        { id: 'p1', title: 'Monetary Policy Brief', durationMin: 14, language: 'English', status: 'READY', dateLabel: 'OCT 15' },
        { id: 'p2', title: 'Constitutional Amendments', durationMin: 18, language: 'Hinglish', status: 'READY', dateLabel: 'SEP 22' },
        { id: 'p3', title: '1857 Revolt Revision', durationMin: 11, language: 'English', status: 'READY', dateLabel: 'AUG 19' },
      ],
      totalPodcastMinutes: 74,
      openDoubtsCount: 2,
    },
    learning: {
      coursesCompletedCount: 2,
      coursesActiveCount: 2,
      courses: [
        { classId: 'c1', title: 'Indian Polity Foundation', subject: 'Polity', state: 'completed', statusLabel: 'COMPLETED' },
        { classId: 'c2', title: 'Modern History Crash Batch', subject: 'History', state: 'completed', statusLabel: 'COMPLETED' },
        { classId: 'c3', title: 'Indian Economy Prelims Lab', subject: 'Economy', state: 'active', statusLabel: 'IN PROGRESS' },
        { classId: 'c4', title: 'CSAT Reasoning Sprint', subject: 'CSAT', state: 'active', statusLabel: 'IN PROGRESS' },
      ],
      topicsLearnedCount: 18,
      learnedTopics: [
        { id: 'lt1', title: 'Fundamental Rights', subject: 'Polity', masteryPercent: 92, attempts: 24, trend: 'improving' },
        { id: 'lt2', title: 'Constitutional Bodies', subject: 'Polity', masteryPercent: 86, attempts: 18, trend: 'improving' },
        { id: 'lt3', title: 'Modern History (1905–47)', subject: 'History', masteryPercent: 83, attempts: 21, trend: 'steady' },
        { id: 'lt4', title: 'Inflation & RBI Tools', subject: 'Economy', masteryPercent: 74, attempts: 14, trend: 'improving' },
        { id: 'lt5', title: 'Indian Monsoon System', subject: 'Geography', masteryPercent: 68, attempts: 11, trend: 'steady' },
      ],
    },
    knowledge: {
      totalTokens: 1_840_000,
      promptTokens: 620_000,
      completionTokens: 1_220_000,
      tokenSource: 'measured',
      bookEquivalent: { title: 'Indian Polity', author: 'M. Laxmikanth', tokensPerCopy: 260_000, copies: 7.1, badgeLabel: '≈ 7.1× INDIAN POLITY' },
      milestones: [
        { id: 'ai-chat', label: 'AI Tutor Chat', shortLabel: 'AI CHAT', firstMonth: 2, firstDateLabel: 'MAR 04', count: 68, color: 'cobalt', kind: 'tool' },
        { id: 'quizzes', label: 'Mock Tests & Quizzes', shortLabel: 'MOCK TESTS', firstMonth: 3, firstDateLabel: 'APR 11', count: 19, color: 'terracotta', kind: 'tool' },
        { id: 'notebooks', label: 'Smart Notebooks', shortLabel: 'NOTEBOOKS', firstMonth: 4, firstDateLabel: 'MAY 19', count: 8, color: 'mustard', kind: 'tool' },
        { id: 'podcasts', label: 'AI Podcasts', shortLabel: 'PODCASTS', firstMonth: 6, firstDateLabel: 'JUL 08', count: 6, color: 'sage', kind: 'tool' },
      ],
      strongTopics: ['Fundamental Rights', 'Modern History', 'Constitutional Bodies'],
      weakTopics: ['Fiscal Policy', 'Monsoon Climatology'],
    },
    rhythm: {
      hasData: true,
      headline: 'Saturday nights.',
      postcardTitle: 'SATURDAY NIGHTS',
      peakWindowLabel: '8PM–12AM',
      hourlyCounts: [8, 3, 1, 0, 0, 2, 6, 11, 14, 10, 8, 9, 12, 11, 9, 13, 17, 19, 24, 32, 46, 54, 49, 28],
      peakHours: [20, 21, 22, 23],
      weekdayCounts: [28, 34, 30, 39, 36, 72, 48],
      peakWeekdayIndex: 5,
      longestStreak: 14,
      currentStreak: 5,
      streakRangeLabel: 'OCT 09 – OCT 22',
      streakCalendarDays: [16, 17, 18, 19, 20, 21, 22],
      xp: 3840,
      level: 39,
      rank: 'Platinum',
    },
    summary: {
      toolsUsed: [
        { id: 'chat', label: 'AI CHAT', count: 68, color: '#3f5ce0' },
        { id: 'tests', label: 'QUIZZES', count: 19, color: '#f26f6c' },
        { id: 'notebooks', label: 'NOTEBOOKS', count: 8, color: '#e4b730' },
        { id: 'podcasts', label: 'PODCASTS', count: 6, color: '#4c9e78' },
        { id: 'doubts', label: 'DOUBTS', count: 9, color: '#c2574f' },
        { id: 'planner', label: 'PLANNER', count: 64, color: '#6457a6' },
      ],
      interactions: [
        { id: 'questions', label: 'Questions Solved', count: 1640, sharePercent: 75, color: '#f26c69' },
        { id: 'chat', label: 'AI Tutor Prompts', count: 412, sharePercent: 19, color: '#3a57db' },
        { id: 'planner', label: 'Planner Tasks Done', count: 64, sharePercent: 3, color: '#6457a6' },
        { id: 'notebooks', label: 'Notebooks & Sources', count: 37, sharePercent: 2, color: '#e4b730' },
        { id: 'community', label: 'Community Threads', count: 12, sharePercent: 1, color: '#b5651d' },
        { id: 'doubts', label: 'Doubts Saved & Solved', count: 9, sharePercent: 1, color: '#c2574f' },
        { id: 'podcasts', label: 'Podcasts Created', count: 6, sharePercent: 1, color: '#4c9e78' },
      ],
      totalInteractions: 2180,
      readinessScore: 76,
      completionPercentage: 68,
      progressLabel: 'Strong Intermediate',
      topStrength: 'Fundamental Rights',
      nextFocus: 'Fiscal Policy',
      targetGoalNote: `Target cycle: UPSC CSE ${year + 1}`,
      nextYearCta: `CRACK UPSC\nIN ${year + 1}?`,
    },
    meta: {
      generatedAt: new Date().toISOString(),
      hasAnyActivity: true,
      degradedSources: [],
      sampledChatSessions: 40,
      totalChatSessions: 68,
    },
  };
}
