import crypto from 'node:crypto';
import { db } from '../../config/firebase';
import { PASSPORT_SCHEMA_VERSION, StudentPassportData } from '../../types/passport.types';
import { annualSnapshotService, snapshotDocId } from './annualSnapshot.service';

const SHARES_COLLECTION = 'passportShares';
const PASSPORTS_COLLECTION = 'studentPassports';
const TOKEN_BYTES = 24; // 192-bit CSPRNG token

export interface PassportShareStatus {
  active: boolean;
  createdAt: string | null;
  revokedAt: string | null;
}

export interface CreatedPassportShare {
  token: string;
  sharePath: string;
  shareUrl: string;
  createdAt: string;
}

export interface PassportShareDoc {
  tokenHash: string;
  userId: string;
  year: number;
  createdAt: string;
  createdAtMs: number;
  revoked: boolean;
  revokedAt: string | null;
  schemaVersion: number;
  projection: StudentPassportData & { isPublicShare: true };
}

export function hashShareToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeMrzField(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14) || 'SCHOLAR';
}

/**
 * Produces an explicit privacy-safe public projection of a student's passport snapshot.
 * Never exposes: userId, email, photoURL, exact passportNumber, exact joinedAt,
 * private AI chat titles/sessionIds, personal doubt questions, notebook names/URLs,
 * private assessment titles/links, or private classroom IDs.
 */
export function buildPublicPassportProjection(
  snapshot: StudentPassportData,
): StudentPassportData & { isPublicShare: true } {
  const safeFirst = sanitizeMrzField(snapshot.identity.firstName || 'Scholar');
  const yr = String(snapshot.year);
  const mrz1 = `P<SDYSHARED<<${safeFirst}<<${sanitizeMrzField(snapshot.identity.targetExam)}`.padEnd(44, '<').slice(0, 44);
  const mrz2 = `SDY${yr}<<${snapshot.yearActivity.activeDays}D<<${snapshot.yearActivity.activeMonths}M12<<SHARED<<${yr.slice(-2)}`.padEnd(44, '<').slice(0, 44);

  return {
    year: snapshot.year,
    schemaVersion: snapshot.schemaVersion ?? PASSPORT_SCHEMA_VERSION,
    isDemo: false,
    isPublicShare: true,
    timezone: snapshot.timezone,
    identity: {
      userId: 'shared',
      displayName: snapshot.identity.displayName,
      firstName: snapshot.identity.firstName,
      initials: snapshot.identity.initials,
      photoURL: null,
      email: null,
      plan: snapshot.identity.plan,
      targetExam: snapshot.identity.targetExam,
      targetYear: snapshot.identity.targetYear,
      board: null,
      classLevel: snapshot.identity.classLevel,
      stream: snapshot.identity.stream ?? null,
      preferredLanguage: snapshot.identity.preferredLanguage,
      preparationLevel: snapshot.identity.preparationLevel,
      learningStyles: [...(snapshot.identity.learningStyles || [])].slice(0, 4),
      subjects: [...(snapshot.identity.subjects || [])].slice(0, 6),
      joinedAt: null,
      joinedMonthLabel: snapshot.identity.joinedMonthLabel,
      passportNumber: `SDY-${yr.slice(-2)}-SHARED`,
      mrzLine1: mrz1,
      mrzLine2: mrz2,
    },
    yearActivity: {
      activeDays: snapshot.yearActivity.activeDays,
      activeMonths: snapshot.yearActivity.activeMonths,
      firstActivityDate: null,
      startMonthLabel: snapshot.yearActivity.startMonthLabel,
      peakMonthIndex: snapshot.yearActivity.peakMonthIndex,
      peakMonthLabel: snapshot.yearActivity.peakMonthLabel,
      peakMonthDays: snapshot.yearActivity.peakMonthDays,
      narrative: snapshot.yearActivity.narrative,
      months: snapshot.yearActivity.months.map((m) => ({ ...m })),
      dailyHeatmap: snapshot.yearActivity.dailyHeatmap.map((d) => ({ ...d })),
    },
    creations: {
      totalMilestones: snapshot.creations.totalMilestones,
      heroLabel: snapshot.creations.heroLabel,
      notebooksCount: snapshot.creations.notebooksCount,
      sourcesCount: snapshot.creations.sourcesCount,
      quizzesCompleted: snapshot.creations.quizzesCompleted,
      podcastsCount: snapshot.creations.podcastsCount,
      doubtsSaved: snapshot.creations.doubtsSaved,
      doubtsSolved: snapshot.creations.doubtsSolved,
      plannerTasksCompleted: snapshot.creations.plannerTasksCompleted,
      discussionsCount: snapshot.creations.discussionsCount,
      // Redact private notebook / quiz / podcast links & titles
      featuredItems: [],
    },
    studyEffort: {
      promptsSent: snapshot.studyEffort.promptsSent,
      promptsSource: snapshot.studyEffort.promptsSource,
      aiSessionsCount: snapshot.studyEffort.aiSessionsCount,
      voiceMinutes: snapshot.studyEffort.voiceMinutes,
      questionsAttempted: snapshot.studyEffort.questionsAttempted,
      questionsCorrect: snapshot.studyEffort.questionsCorrect,
      averageAccuracy: snapshot.studyEffort.averageAccuracy,
      mockTestsCount: snapshot.studyEffort.mockTestsCount,
      pyqPapersCount: snapshot.studyEffort.pyqPapersCount,
      topicQuizzesCount: snapshot.studyEffort.topicQuizzesCount,
      bestAccuracy: snapshot.studyEffort.bestAccuracy,
      totalQuizMinutes: snapshot.studyEffort.totalQuizMinutes,
      avgPromptsPerSession: snapshot.studyEffort.avgPromptsPerSession,
      totalActions: snapshot.studyEffort.totalActions,
      totalActionsLabel: snapshot.studyEffort.totalActionsLabel,
      distanceMiles: snapshot.studyEffort.distanceMiles,
      finishLineMiles: snapshot.studyEffort.finishLineMiles,
      finishLineLabel: snapshot.studyEffort.finishLineLabel,
      distanceCopy: snapshot.studyEffort.distanceCopy,
      bestModelUsed: snapshot.studyEffort.bestModelUsed,
      // Never expose private AI chat titles, sessionIds, or deep links
      topConversation: null,
    },
    records: {
      // Never expose raw test lists, doubt questions, or podcast titles in public shares
      recentTests: [],
      solvedDoubts: [],
      podcasts: [],
      totalPodcastMinutes: snapshot.records.totalPodcastMinutes,
      podcastsReadyCount: snapshot.records.podcastsReadyCount,
      podcastsPlayedCount: snapshot.records.podcastsPlayedCount,
      podcastsCompletedCount: snapshot.records.podcastsCompletedCount,
      podcastsReplayedCount: snapshot.records.podcastsReplayedCount,
      podcastBookmarksCount: snapshot.records.podcastBookmarksCount,
      podcastLiveQuestionsCount: snapshot.records.podcastLiveQuestionsCount,
      openDoubtsCount: snapshot.records.openDoubtsCount,
    },
    learning: {
      coursesCompletedCount: snapshot.learning.coursesCompletedCount,
      coursesActiveCount: snapshot.learning.coursesActiveCount,
      coursesPendingCount: snapshot.learning.coursesPendingCount,
      // Redact private classroom IDs & names
      courses: [],
      topicsLearnedCount: snapshot.learning.topicsLearnedCount,
      learnedTopics: (snapshot.learning.learnedTopics || []).slice(0, 8).map((t, i) => ({
        id: `topic-${i + 1}`,
        title: t.title,
        subject: t.subject,
        masteryPercent: t.masteryPercent,
        attempts: t.attempts,
        trend: t.trend,
        source: t.source,
      })),
      syllabusCoverageStatus: snapshot.learning.syllabusCoverageStatus,
      baselineReadinessScore: snapshot.learning.baselineReadinessScore ?? null,
    },
    knowledge: {
      totalTokens: snapshot.knowledge.totalTokens,
      promptTokens: snapshot.knowledge.promptTokens,
      completionTokens: snapshot.knowledge.completionTokens,
      tokenSource: snapshot.knowledge.tokenSource,
      costRecordsTruncated: false,
      bookEquivalent: { ...snapshot.knowledge.bookEquivalent },
      milestones: (snapshot.knowledge.milestones || []).map((m, i) => ({
        ...m,
        id: `milestone-${i + 1}`,
      })),
      strongTopics: [...(snapshot.knowledge.strongTopics || [])].slice(0, 5),
      weakTopics: [...(snapshot.knowledge.weakTopics || [])].slice(0, 5),
    },
    rhythm: {
      ...snapshot.rhythm,
      hourlyCounts: [...snapshot.rhythm.hourlyCounts],
      peakHours: [...snapshot.rhythm.peakHours],
      weekdayCounts: [...snapshot.rhythm.weekdayCounts],
      streakCalendarDays: [...snapshot.rhythm.streakCalendarDays],
    },
    summary: {
      ...snapshot.summary,
      toolsUsed: snapshot.summary.toolsUsed.map((t) => ({ ...t })),
      interactions: snapshot.summary.interactions.map((s) => ({ ...s })),
    },
    pledge: snapshot.pledge ? { ...snapshot.pledge } : undefined,
    meta: {
      generatedAt: snapshot.meta.generatedAt,
      hasAnyActivity: snapshot.meta.hasAnyActivity,
      degradedSources: [],
      sampledChatSessions: 0,
      totalChatSessions: 0,
      snapshotHit: true,
    },
  };
}

export class PassportShareService {
  async getShareStatus(userId: string, year: number): Promise<PassportShareStatus> {
    const snapRef = db.collection(PASSPORTS_COLLECTION).doc(snapshotDocId(userId, year));
    const snap = await snapRef.get();
    const activeShare = snap.exists ? (snap.data() as any)?.activeShare : null;
    if (!activeShare || !activeShare.tokenHash) {
      return { active: false, createdAt: null, revokedAt: null };
    }
    const shareSnap = await db.collection(SHARES_COLLECTION).doc(activeShare.tokenHash).get();
    if (!shareSnap.exists) {
      return { active: false, createdAt: null, revokedAt: null };
    }
    const share = shareSnap.data() as PassportShareDoc;
    if (share.userId !== userId || share.year !== year || share.revoked) {
      return {
        active: false,
        createdAt: share.createdAt ?? null,
        revokedAt: share.revokedAt ?? null,
      };
    }
    return {
      active: true,
      createdAt: share.createdAt,
      revokedAt: null,
    };
  }

  async createOrRotateShare(
    userId: string,
    year: number,
    publicOrigin: string,
  ): Promise<CreatedPassportShare> {
    const snapshot = await annualSnapshotService.getOrBuildSnapshot(userId, year);
    const projection = buildPublicPassportProjection(snapshot);
    const docId = snapshotDocId(userId, year);
    const snapRef = db.collection(PASSPORTS_COLLECTION).doc(docId);

    // Revoke any previously active share for this student/year before issuing a new token
    const existingSnap = await snapRef.get();
    const prevHash = existingSnap.exists ? (existingSnap.data() as any)?.activeShare?.tokenHash : null;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    const token = crypto.randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = hashShareToken(token);

    const shareDoc: PassportShareDoc = {
      tokenHash,
      userId,
      year,
      createdAt: nowIso,
      createdAtMs: nowMs,
      revoked: false,
      revokedAt: null,
      schemaVersion: PASSPORT_SCHEMA_VERSION,
      projection,
    };

    const batch = db.batch();
    batch.set(db.collection(SHARES_COLLECTION).doc(tokenHash), shareDoc);
    if (prevHash && typeof prevHash === 'string' && prevHash !== tokenHash) {
      batch.set(
        db.collection(SHARES_COLLECTION).doc(prevHash),
        { revoked: true, revokedAt: nowIso },
        { merge: true },
      );
    }
    batch.set(
      snapRef,
      {
        userId,
        year,
        activeShare: { tokenHash, createdAt: nowIso },
        updatedAtMs: nowMs,
      },
      { merge: true },
    );
    await batch.commit();

    const cleanOrigin = publicOrigin.replace(/\/+$/, '');
    const sharePath = `/passport/shared/${token}`;
    return {
      token,
      sharePath,
      shareUrl: `${cleanOrigin}${sharePath}`,
      createdAt: nowIso,
    };
  }

  async revokeShare(userId: string, year: number): Promise<PassportShareStatus> {
    const snapRef = db.collection(PASSPORTS_COLLECTION).doc(snapshotDocId(userId, year));
    const snap = await snapRef.get();
    const activeShare = snap.exists ? (snap.data() as any)?.activeShare : null;
    const nowIso = new Date().toISOString();
    if (!activeShare?.tokenHash) {
      return { active: false, createdAt: null, revokedAt: nowIso };
    }
    const shareRef = db.collection(SHARES_COLLECTION).doc(activeShare.tokenHash);
    const shareSnap = await shareRef.get();
    const batch = db.batch();
    if (shareSnap.exists && (shareSnap.data() as PassportShareDoc).userId === userId) {
      batch.set(shareRef, { revoked: true, revokedAt: nowIso }, { merge: true });
    }
    batch.set(snapRef, { activeShare: null, updatedAtMs: Date.now() }, { merge: true });
    await batch.commit();
    return {
      active: false,
      createdAt: activeShare.createdAt ?? null,
      revokedAt: nowIso,
    };
  }

  async getPublicProjectionByToken(rawToken: string): Promise<(StudentPassportData & { isPublicShare: true }) | null> {
    if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 20 || rawToken.length > 96) {
      return null;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(rawToken)) {
      return null;
    }
    const tokenHash = hashShareToken(rawToken);
    const docSnap = await db.collection(SHARES_COLLECTION).doc(tokenHash).get();
    if (!docSnap.exists) return null;
    const doc = docSnap.data() as PassportShareDoc;
    if (doc.revoked || !doc.projection) return null;
    return doc.projection;
  }
}

export const passportShareService = new PassportShareService();
