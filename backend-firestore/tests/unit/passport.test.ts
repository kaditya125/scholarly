import {
  aggregatePodcastMinutes,
  BoundedLruCache,
  buildBookEquivalent,
  buildDailyHeatmap,
  buildInteractionBreakdown,
  buildMonthlyStamps,
  buildMrzLines,
  buildPassportNumber,
  buildProgressStageLabel,
  classifyCourseEnrollment,
  computeCurrentStreak,
  computeFinishLine,
  computeLongestStreak,
  computeRhythm,
  estimateTokensFromChars,
  extractNotebookDocumentCount,
  formatIstDateKey,
  getInitials,
  getIstHour,
  resolveTokenUsage,
} from '../../src/services/passport.service';
import {
  isRefreshThrottled,
  isSnapshotFresh,
  snapshotDocId,
} from '../../src/modules/student-passport/annualSnapshot.service';
import { PASSPORT_SCHEMA_VERSION } from '../../src/types/passport.types';

describe('passport.service pure helpers', () => {
  it('converts UTC epoch timestamps accurately to IST (UTC+05:30)', () => {
    const ts = Date.parse('2026-06-20T14:00:00Z');
    expect(formatIstDateKey(ts)).toBe('2026-06-20');
    expect(getIstHour(ts)).toBe(19);

    const lateUtc = Date.parse('2026-06-20T20:00:00Z');
    expect(formatIstDateKey(lateUtc)).toBe('2026-06-21');
    expect(getIstHour(lateUtc)).toBe(1);
  });

  it('formats two 44-character ICAO-style MRZ lines', () => {
    const { mrzLine1, mrzLine2 } = buildMrzLines({
      displayName: 'Aditya Kumar',
      targetExam: 'UPSC CSE',
      year: 2026,
      activeDays: 42,
      activeMonths: 8,
      peakMonthLabel: 'OCT',
      accuracy: 84.4,
    });
    expect(mrzLine1).toHaveLength(44);
    expect(mrzLine2).toHaveLength(44);
    expect(mrzLine1.startsWith('P<SDYKUMAR<<ADITYA<<UPSC')).toBe(true);
    expect(mrzLine2.startsWith('SDY2026<<42D<<8M12<<PEAK<OCT<<A84<<26')).toBe(true);
  });

  it('computes monthly stamps with not_started, off, active, and peak states', () => {
    const dayCounts = new Map<string, number>([
      ['2026-03-10', 2],
      ['2026-06-01', 3],
      ['2026-06-02', 5],
      ['2026-06-03', 1],
    ]);
    const daySessions = new Map<string, number>([
      ['2026-03-10', 1],
      ['2026-06-01', 2],
      ['2026-06-02', 3],
      ['2026-06-03', 1],
    ]);
    const res = buildMonthlyStamps({
      year: 2026,
      dayCounts,
      daySessions,
      joinedAtMs: Date.parse('2026-03-01T00:00:00Z'),
    });

    expect(res.activeDays).toBe(4);
    expect(res.activeMonths).toBe(2);
    expect(res.startMonthLabel).toBe('March');
    expect(res.peakMonthLabel).toBe('JUN');
    expect(res.peakMonthDays).toBe(3);
    expect(res.months[0].status).toBe('not_started');
    expect(res.months[2].status).toBe('active');
    expect(res.months[3].status).toBe('off');
    expect(res.months[5].status).toBe('peak');
  });

  it('builds a full 365-day heatmap for 2026 with discrete levels 0..4', () => {
    const heatmap = buildDailyHeatmap(
      2026,
      new Map([
        ['2026-01-01', 1],
        ['2026-06-15', 10],
      ]),
    );
    expect(heatmap).toHaveLength(365);
    expect(heatmap.find((d) => d.date === '2026-01-01')?.level).toBe(1);
    expect(heatmap.find((d) => d.date === '2026-06-15')?.level).toBe(4);
    expect(heatmap.find((d) => d.date === '2026-02-02')?.level).toBe(0);
  });

  it('computes longest consecutive streak accurately and caps display tiles at 7', () => {
    const res = computeLongestStreak([
      '2026-05-01', '2026-05-02',
      '2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13',
      '2026-06-14', '2026-06-15', '2026-06-16', '2026-06-17',
    ]);
    expect(res.longestStreak).toBe(8);
    expect(res.streakRangeLabel).toBe('JUN 10 – JUN 17');
    expect(res.streakCalendarDays).toHaveLength(7);
  });

  it('computes IST study rhythm headline and peak 4-hour window', () => {
    const satAft = [
      Date.parse('2026-06-20T09:30:00Z'),
      Date.parse('2026-06-20T10:15:00Z'),
      Date.parse('2026-06-27T09:45:00Z'),
    ];
    const r = computeRhythm(satAft);
    expect(r.hasData).toBe(true);
    expect(r.peakWeekdayIndex).toBe(5);
    expect(r.headline).toMatch(/Saturday/i);
    expect(r.peakHours).toHaveLength(4);
  });

  it('handles empty rhythm honestly without inventing peak days', () => {
    const r = computeRhythm([]);
    expect(r.hasData).toBe(false);
    expect(r.peakWeekdayIndex).toBeNull();
    expect(r.peakHours).toHaveLength(0);
  });

  it('maps target exam to an authentic book equivalent and milestone track', () => {
    expect(buildBookEquivalent(520_000, 'UPSC CSE').title).toBe('Indian Polity');
    expect(buildBookEquivalent(520_000, 'UPSC CSE').copies).toBe(2);
    expect(buildBookEquivalent(220_000, 'JEE Main').title).toBe('Concepts of Physics');
    expect(buildBookEquivalent(0, 'NEET UG').copies).toBe(0);
    expect(computeFinishLine(0).distanceMiles).toBe(0);
    expect(computeFinishLine(4278).distanceMiles).toBe(2);
    expect(estimateTokensFromChars(4000)).toBe(1000);
    expect(getInitials('Aditya Kumar')).toBe('AK');
    expect(buildPassportNumber('uid-123', 2026)).toMatch(/^SDY-26-\d{6}$/);
  });

  it('builds sorted per-feature interaction breakdown and honest progress stage label', () => {
    const { interactions, totalInteractions } = buildInteractionBreakdown([
      { id: 'chat', label: 'AI Tutor Prompts', count: 100, color: '#3a57db' },
      { id: 'questions', label: 'Questions Solved', count: 300, color: '#f26c69' },
      { id: 'podcasts', label: 'Podcasts', count: 0, color: '#4c9e78' },
    ]);
    expect(totalInteractions).toBe(400);
    expect(interactions).toHaveLength(2);
    expect(interactions[0].id).toBe('questions');
    expect(interactions[0].sharePercent).toBe(75);
    expect(interactions[1].sharePercent).toBe(25);

    expect(buildProgressStageLabel(82, null, 5)).toBe('Exam-Ready Momentum');
    expect(buildProgressStageLabel(null, 68, 3)).toBe('Strong Intermediate');
    expect(buildProgressStageLabel(null, null, 2)).toBe('Diagnostic Pending');
    expect(buildProgressStageLabel(null, null, 0)).toBe('Journey Ready');
  });
});

describe('passport bug-fix regressions (BUG-01..BUG-08) & snapshot helpers', () => {
  it('BUG-01: reads nested stats.documentCount and falls back to legacy top-level field', () => {
    expect(extractNotebookDocumentCount({ stats: { documentCount: 14 }, documentCount: 2 })).toBe(14);
    expect(extractNotebookDocumentCount({ stats: { documentCount: 0 } })).toBe(0);
    expect(extractNotebookDocumentCount({ documentCount: 5 })).toBe(5);
    expect(extractNotebookDocumentCount({})).toBe(0);
  });

  it('BUG-02: sums duration across ALL READY podcasts without truncating at 6 and skips FAILED', () => {
    const pods = Array.from({ length: 10 }, (_, idx) => ({
      id: `p-${idx}`,
      status: idx === 9 ? 'FAILED' : 'READY',
      durationMs: 10 * 60_000,
    }));
    const res = aggregatePodcastMinutes(pods);
    expect(res.readyCount).toBe(9);
    expect(res.totalMinutes).toBe(90);
  });

  it('BUG-03: classifies ACTIVE, teacher-completed, INVITED, and REQUESTED enrollments cleanly', () => {
    expect(classifyCourseEnrollment({ classId: 'c1', state: 'ACTIVE', classInfo: { title: 'Polity' } })?.state).toBe('active');
    const done = classifyCourseEnrollment({ classId: 'c2', state: 'ACTIVE', classInfo: { title: 'History', status: 'completed' } });
    expect(done?.state).toBe('completed');
    expect(done?.statusLabel).toBe('COMPLETED (BY TEACHER)');
    expect(classifyCourseEnrollment({ classId: 'c3', state: 'INVITED', classInfo: { title: 'Geo' } })?.state).toBe('pending');
    expect(classifyCourseEnrollment({ classId: 'c4', state: 'REQUESTED', classInfo: { title: 'Econ' } })?.statusLabel).toBe('REQUESTED');
    expect(classifyCourseEnrollment({ classId: 'c5', state: 'LEFT', classInfo: { title: 'Old' } })).toBeNull();
  });

  it('BUG-05: resolves tokenSource honestly as measured, mixed, estimated, or none', () => {
    expect(
      resolveTokenUsage({
        measuredPromptTokens: 1000,
        measuredCompletionTokens: 500,
        measuredRecordCount: 5,
        costRecordsTruncated: false,
        estimatedPromptTokens: 2000,
        estimatedCompletionTokens: 1000,
        hasChatMessages: true,
      }).tokenSource,
    ).toBe('measured');

    expect(
      resolveTokenUsage({
        measuredPromptTokens: 1000,
        measuredCompletionTokens: 500,
        measuredRecordCount: 1000,
        costRecordsTruncated: true,
        estimatedPromptTokens: 3000,
        estimatedCompletionTokens: 2000,
        hasChatMessages: true,
      }),
    ).toMatchObject({ tokenSource: 'mixed', totalTokens: 5000 });

    expect(
      resolveTokenUsage({
        measuredPromptTokens: 0,
        measuredCompletionTokens: 0,
        measuredRecordCount: 0,
        costRecordsTruncated: false,
        estimatedPromptTokens: 400,
        estimatedCompletionTokens: 600,
        hasChatMessages: true,
      }),
    ).toMatchObject({ tokenSource: 'estimated', totalTokens: 1000 });

    expect(
      resolveTokenUsage({
        measuredPromptTokens: 0,
        measuredCompletionTokens: 0,
        measuredRecordCount: 0,
        costRecordsTruncated: false,
        estimatedPromptTokens: 0,
        estimatedCompletionTokens: 0,
        hasChatMessages: false,
      }),
    ).toMatchObject({ tokenSource: 'none', totalTokens: 0 });
  });

  it('BUG-07: verifies currentStreak recency in IST instead of trusting stale stored streaks', () => {
    expect(computeCurrentStreak(['2026-12-23', '2026-12-24', '2026-12-25'], '2026-12-25')).toBe(3);
    expect(computeCurrentStreak(['2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-25')).toBe(3);
    expect(computeCurrentStreak(['2026-12-20', '2026-12-21', '2026-12-22'], '2026-12-25')).toBe(0);
    expect(computeCurrentStreak([], '2026-12-25')).toBe(0);
  });

  it('BUG-08: evicts oldest entries when BoundedLruCache hits capacity and respects TTL', () => {
    const cache = new BoundedLruCache<string>(2, 1000);
    cache.set('a', '1', 0);
    cache.set('b', '2', 10);
    // Touch 'a' so 'b' becomes LRU
    expect(cache.get('a', 20)).toBe('1');
    cache.set('c', '3', 30);
    expect(cache.size).toBe(2);
    expect(cache.get('b', 40)).toBeNull();
    expect(cache.get('a', 40)).toBe('1');
    expect(cache.get('a', 1500)).toBeNull();
    cache.set('u1:2026', 'x', 1600);
    cache.set('u2:2026', 'y', 1600);
    cache.deleteByPrefix('u1:');
    expect(cache.get('u1:2026', 1650)).toBeNull();
    expect(cache.get('u2:2026', 1650)).toBe('y');
  });

  it('checks annual snapshot doc ID, versioned freshness TTL, and refresh cooldown', () => {
    expect(snapshotDocId('uid-abc', 2026)).toBe('uid-abc_2026');
    const now = Date.parse('2026-12-25T12:00:00Z');
    const freshSnap = {
      schemaVersion: PASSPORT_SCHEMA_VERSION,
      generatedAtMs: now - 5 * 60 * 1000,
      data: {} as any,
    };
    const staleVersion = { ...freshSnap, schemaVersion: 1 };
    const oldCurrentYear = { ...freshSnap, generatedAtMs: now - 7 * 60 * 60 * 1000 };
    const oldPastYear = { ...freshSnap, generatedAtMs: now - 2 * 24 * 60 * 60 * 1000 };

    expect(isSnapshotFresh(freshSnap, 2026, now, 2026)).toBe(true);
    expect(isSnapshotFresh(staleVersion, 2026, now, 2026)).toBe(false);
    expect(isSnapshotFresh(oldCurrentYear, 2026, now, 2026)).toBe(false);
    expect(isSnapshotFresh(oldPastYear, 2025, now, 2026)).toBe(true);

    expect(isRefreshThrottled(freshSnap, now)).toBe(true);
    expect(isRefreshThrottled(oldCurrentYear, now)).toBe(false);
  });
});
