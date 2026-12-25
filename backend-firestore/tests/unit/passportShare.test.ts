import {
  buildPublicPassportProjection,
  hashShareToken,
  PassportShareService,
} from '../../src/modules/student-passport/passportShare.service';
import { StudentPassportData } from '../../src/types/passport.types';

const mockSnapshot: StudentPassportData = {
  year: 2026,
  schemaVersion: 2,
  isDemo: false,
  timezone: 'Asia/Kolkata',
  identity: {
    userId: 'uid-secret-123',
    displayName: 'Aditya Kumar',
    firstName: 'Aditya',
    initials: 'AK',
    photoURL: 'https://example.com/private-photo.jpg',
    email: 'private@student.example',
    plan: 'pro',
    targetExam: 'UPSC CSE',
    targetYear: '2027',
    board: 'CBSE',
    classLevel: 'Graduate',
    preferredLanguage: 'English',
    preparationLevel: 'Intermediate',
    subjects: ['Indian Polity', 'Economy'],
    joinedAt: '2026-03-04T09:15:00.000Z',
    joinedMonthLabel: 'March 2026',
    passportNumber: 'SDY-26-REAL999',
    mrzLine1: 'P<SDYKUMAR<<ADITYA',
    mrzLine2: 'SDY2026<<REAL999',
  },
  yearActivity: {
    activeDays: 42,
    activeMonths: 5,
    firstActivityDate: '2026-03-04',
    startMonthLabel: 'March',
    peakMonthIndex: 9,
    peakMonthLabel: 'OCT',
    peakMonthDays: 14,
    narrative: 'You studied on 42 days.',
    months: [{ month: 9, label: 'OCT', activeDays: 14, sessionsCount: 20, status: 'peak' }],
    dailyHeatmap: [{ date: '2026-10-01', count: 3, level: 2 }],
  },
  creations: {
    totalMilestones: 12,
    heroLabel: 'study milestones.',
    notebooksCount: 3,
    sourcesCount: 9,
    quizzesCompleted: 5,
    podcastsCount: 2,
    doubtsSaved: 4,
    doubtsSolved: 3,
    plannerTasksCompleted: 11,
    discussionsCount: 2,
    featuredItems: [
      { id: 'nb-secret', kind: 'notebook', title: 'Private Diary Notes', subtitle: 'secret', initials: 'PD', accent: 'mint', href: '/notebooks/secret' },
    ],
  },
  studyEffort: {
    promptsSent: 88,
    promptsSource: 'messages',
    aiSessionsCount: 14,
    questionsAttempted: 200,
    questionsCorrect: 160,
    averageAccuracy: 80,
    mockTestsCount: 2,
    pyqPapersCount: 1,
    topicQuizzesCount: 2,
    bestAccuracy: 88,
    totalQuizMinutes: 120,
    avgPromptsPerSession: 6.3,
    totalActions: 310,
    totalActionsLabel: 'STUDY ACTIONS TOTAL',
    distanceMiles: 0.4,
    finishLineMiles: 2.0,
    finishLineLabel: '2 mi stroll',
    distanceCopy: '0.4 mi',
    bestModelUsed: 'Gemini 2.5 Pro',
    topConversation: {
      sessionId: 'chat-secret-999',
      title: 'Private AI Therapy Chat',
      topicType: 'study-guide',
      selectedModel: 'Gemini 2.5 Pro',
      messageCount: 32,
      userMessageCount: 16,
      dateLabel: 'OCT 12',
      href: '/chat/chat-secret-999',
    },
  },
  records: {
    recentTests: [{ id: 't-secret', title: 'Secret Mock', kind: 'mock-test', totalQuestions: 100, accuracy: 80, score: 80, maxMarks: 100, dateLabel: 'OCT 10', href: '/tests/secret' }],
    solvedDoubts: [{ id: 'd-secret', question: 'Why am I failing mock tests?', subject: 'Polity', chapter: 'Rights', status: 'reviewed', dateLabel: 'OCT 11' }],
    podcasts: [{ id: 'p-secret', title: 'Private Audio Brief', durationMin: 12, language: 'English', status: 'READY', dateLabel: 'OCT 12' }],
    totalPodcastMinutes: 24,
    openDoubtsCount: 1,
  },
  learning: {
    coursesCompletedCount: 1,
    coursesActiveCount: 1,
    courses: [{ classId: 'cls-secret', title: 'Private Batch', subject: 'Polity', state: 'active', statusLabel: 'ACTIVE' }],
    topicsLearnedCount: 5,
    learnedTopics: [{ id: 'real-topic-id', title: 'Fundamental Rights', subject: 'Polity', masteryPercent: 90, attempts: 20, trend: 'improving', source: 'quiz_accuracy' }],
  },
  knowledge: {
    totalTokens: 120000,
    promptTokens: 50000,
    completionTokens: 70000,
    tokenSource: 'measured',
    bookEquivalent: { title: 'Polity', author: 'Laxmikanth', tokensPerCopy: 260000, copies: 0.5, badgeLabel: '≈ 0.5×' },
    milestones: [{ id: 'ms-raw', label: 'AI Chat', shortLabel: 'CHAT', firstMonth: 2, firstDateLabel: 'MAR 04', count: 14, color: 'cobalt', kind: 'tool' }],
    strongTopics: ['Fundamental Rights'],
    weakTopics: ['Fiscal Policy'],
  },
  rhythm: {
    hasData: true,
    headline: 'Saturday nights.',
    postcardTitle: 'SATURDAY NIGHTS',
    peakWindowLabel: '8PM–12AM',
    hourlyCounts: Array(24).fill(1),
    peakHours: [20, 21],
    weekdayCounts: Array(7).fill(2),
    peakWeekdayIndex: 5,
    longestStreak: 7,
    currentStreak: 3,
    streakRangeLabel: 'OCT 10 – OCT 16',
    streakCalendarDays: [10, 11, 12],
    xp: 900,
    level: 10,
    rank: 'Silver',
  },
  summary: {
    toolsUsed: [{ id: 'chat', label: 'AI CHAT', count: 14, color: '#3f5ce0' }],
    interactions: [{ id: 'chat', label: 'AI Prompts', count: 88, sharePercent: 100, color: '#3b54d8' }],
    totalInteractions: 310,
    readinessScore: null,
    readinessStatus: 'INSUFFICIENT_DATA',
    completionPercentage: null,
    progressLabel: 'Building momentum',
    topStrength: 'Fundamental Rights',
    nextFocus: 'Fiscal Policy',
    targetGoalNote: 'Target UPSC CSE 2027',
    nextYearCta: 'CRACK UPSC\nIN 2027?',
  },
  meta: {
    generatedAt: '2026-12-25T10:00:00.000Z',
    hasAnyActivity: true,
    degradedSources: ['cost_records'],
    sampledChatSessions: 14,
    totalChatSessions: 14,
  },
};

describe('passportShare.service', () => {
  it('strips all private PII, AI chats, notebook titles, doubts, and classroom IDs', () => {
    const pub = buildPublicPassportProjection(mockSnapshot);

    expect(pub.isPublicShare).toBe(true);
    expect(pub.isDemo).toBe(false);
    expect(pub.identity.userId).toBe('shared');
    expect(pub.identity.email).toBeNull();
    expect(pub.identity.photoURL).toBeNull();
    expect(pub.identity.joinedAt).toBeNull();
    expect(pub.identity.passportNumber).toBe('SDY-26-SHARED');
    expect(pub.yearActivity.firstActivityDate).toBeNull();

    // Private lists must be redacted to empty / null
    expect(pub.creations.featuredItems).toEqual([]);
    expect(pub.studyEffort.topConversation).toBeNull();
    expect(pub.records.recentTests).toEqual([]);
    expect(pub.records.solvedDoubts).toEqual([]);
    expect(pub.records.podcasts).toEqual([]);
    expect(pub.learning.courses).toEqual([]);

    // Non-PII aggregate stats remain intact
    expect(pub.yearActivity.activeDays).toBe(42);
    expect(pub.studyEffort.promptsSent).toBe(88);
    expect(pub.records.totalPodcastMinutes).toBe(24);
    expect(pub.learning.learnedTopics[0].id).toBe('topic-1');
    expect(pub.knowledge.milestones[0].id).toBe('milestone-1');

    const serialized = JSON.stringify(pub);
    expect(serialized).not.toContain('uid-secret-123');
    expect(serialized).not.toContain('private@student.example');
    expect(serialized).not.toContain('Private AI Therapy Chat');
    expect(serialized).not.toContain('Why am I failing mock tests?');
    expect(serialized).not.toContain('Private Diary Notes');
    expect(serialized).not.toContain('cls-secret');
    expect(serialized).not.toContain('SDY-26-REAL999');
  });

  it('produces deterministic SHA-256 hashes and rejects malformed tokens safely', async () => {
    const h1 = hashShareToken('abc123');
    expect(h1).toBe(hashShareToken('abc123'));
    expect(h1).not.toBe('abc123');
    expect(h1).toHaveLength(64);

    const svc = new PassportShareService();
    expect(await svc.getPublicProjectionByToken('')).toBeNull();
    expect(await svc.getPublicProjectionByToken('short')).toBeNull();
    expect(await svc.getPublicProjectionByToken('invalid/path/../token!!123456')).toBeNull();
  });
});
