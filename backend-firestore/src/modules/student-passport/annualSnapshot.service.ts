import { db } from '../../config/firebase';
import { PASSPORT_SCHEMA_VERSION, PassportPledgeState, StudentPassportData } from '../../types/passport.types';
import { passportService } from '../../services/passport.service';
import { logger } from '../../utils/logger';

/**
 * AnnualSnapshotService — compact, versioned Firestore snapshots for Sadhya Student Passport.
 *
 * Cost & reliability guarantees:
 *   - Reads `studentPassports/{userId}_{year}` FIRST (1 single document read on repeat visits).
 *   - Uses an idempotent job lock (`passportGenerationJobs/{userId}_{year}`) with stale-lease
 *     recovery so concurrent requests do not fan out duplicate Firestore aggregations.
 *   - Throttles manual `?refresh=1` rebuilds (10-minute cooldown per student/year).
 *   - Never triggers LLM generation inside snapshot builds (AI narratives stay deferred to Phase 8).
 */

const PASSPORTS_COLLECTION = 'studentPassports';
const JOBS_COLLECTION = 'passportGenerationJobs';
const ACTIVE_YEAR_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for current/future year
const PAST_YEAR_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days for completed past years
const REFRESH_COOLDOWN_MS = 10 * 60 * 1000; // 10 min manual rebuild cooldown
const JOB_LEASE_MS = 2 * 60 * 1000; // 2 min stale-lock recovery

export interface PassportSnapshotDoc {
  schemaVersion: number;
  userId: string;
  year: number;
  generatedAt: string;
  generatedAtMs: number;
  updatedAtMs: number;
  pledge?: PassportPledgeState;
  data: StudentPassportData;
}

export function snapshotDocId(userId: string, year: number): string {
  return `${userId}_${year}`;
}

export function isSnapshotFresh(
  snap: Partial<PassportSnapshotDoc> | null,
  year: number,
  nowMs = Date.now(),
  currentYear = new Date().getUTCFullYear(),
): boolean {
  if (!snap || snap.schemaVersion !== PASSPORT_SCHEMA_VERSION || !snap.data) return false;
  if (typeof snap.generatedAtMs !== 'number' || !Number.isFinite(snap.generatedAtMs)) return false;
  const maxAge = year < currentYear ? PAST_YEAR_TTL_MS : ACTIVE_YEAR_TTL_MS;
  return nowMs - snap.generatedAtMs < maxAge;
}

export function isRefreshThrottled(
  snap: Partial<PassportSnapshotDoc> | null,
  nowMs = Date.now(),
): boolean {
  if (!snap || snap.schemaVersion !== PASSPORT_SCHEMA_VERSION || !snap.data) return false;
  if (typeof snap.generatedAtMs !== 'number' || !Number.isFinite(snap.generatedAtMs)) return false;
  return nowMs - snap.generatedAtMs < REFRESH_COOLDOWN_MS;
}

export class AnnualSnapshotService {
  async getOrBuildSnapshot(
    userId: string,
    year: number,
    options: { refresh?: boolean } = {},
  ): Promise<StudentPassportData> {
    const docId = snapshotDocId(userId, year);
    const snapRef = db.collection(PASSPORTS_COLLECTION).doc(docId);
    const jobRef = db.collection(JOBS_COLLECTION).doc(docId);
    const now = Date.now();

    // 1. Snapshot-first read (1 read unit)
    let existing: PassportSnapshotDoc | null = null;
    try {
      const snap = await snapRef.get();
      if (snap.exists) {
        const raw = snap.data() as PassportSnapshotDoc;
        if (raw.userId === userId && raw.year === year && raw.data) {
          existing = raw;
        }
      }
    } catch (err: any) {
      logger.warn('[PassportSnapshot] failed reading existing snapshot; falling back to rebuild', {
        userId,
        year,
        error: err?.message,
      });
    }

    if (existing) {
      if (!options.refresh && isSnapshotFresh(existing, year, now)) {
        return {
          ...existing.data,
          schemaVersion: existing.schemaVersion,
          pledge: existing.pledge ?? existing.data.pledge,
          meta: {
            ...existing.data.meta,
            snapshotHit: true,
            cacheHit: false,
            refreshThrottled: false,
          },
        };
      }
      if (options.refresh && isRefreshThrottled(existing, now)) {
        return {
          ...existing.data,
          schemaVersion: existing.schemaVersion,
          pledge: existing.pledge ?? existing.data.pledge,
          meta: {
            ...existing.data.meta,
            snapshotHit: true,
            cacheHit: false,
            refreshThrottled: true,
          },
        };
      }
    }

    // 2. Idempotent generation lock so simultaneous opens don't double-scan Firestore
    let lockAcquired = false;
    try {
      lockAcquired = await db.runTransaction(async (tx) => {
        const jobSnap = await tx.get(jobRef);
        const job = jobSnap.exists ? (jobSnap.data() as Record<string, any>) : null;
        if (job && job.status === 'RUNNING' && typeof job.leaseUntilMs === 'number' && job.leaseUntilMs > now) {
          return false;
        }
        tx.set(jobRef, {
          userId,
          year,
          status: 'RUNNING',
          startedAtMs: now,
          leaseUntilMs: now + JOB_LEASE_MS,
          schemaVersion: PASSPORT_SCHEMA_VERSION,
        });
        return true;
      });
    } catch (err: any) {
      logger.warn('[PassportSnapshot] job lock transaction unavailable; proceeding carefully', {
        userId,
        year,
        error: err?.message,
      });
      // If we already have a usable snapshot, serve it instead of risking uncoordinated fan-out
      if (existing && existing.schemaVersion === PASSPORT_SCHEMA_VERSION) {
        return {
          ...existing.data,
          pledge: existing.pledge ?? existing.data.pledge,
          meta: { ...existing.data.meta, snapshotHit: true },
        };
      }
      lockAcquired = true;
    }

    if (!lockAcquired && existing) {
      return {
        ...existing.data,
        schemaVersion: existing.schemaVersion,
        pledge: existing.pledge ?? existing.data.pledge,
        meta: { ...existing.data.meta, snapshotHit: true },
      };
    }

    // 3. Build verified snapshot & persist compactly
    try {
      if (options.refresh) passportService.clearCache(userId);
      const fresh = await passportService.getStudentPassport(userId, year);
      const pledge: PassportPledgeState = existing?.pledge ?? {
        stamped: false,
        stampedAt: null,
        targetYear: year + 1,
      };
      const payload: StudentPassportData = {
        ...fresh,
        schemaVersion: PASSPORT_SCHEMA_VERSION,
        pledge,
        meta: {
          ...fresh.meta,
          snapshotHit: false,
          refreshThrottled: false,
        },
      };

      const builtAtMs = Date.now();
      const record: PassportSnapshotDoc = {
        schemaVersion: PASSPORT_SCHEMA_VERSION,
        userId,
        year,
        generatedAt: payload.meta.generatedAt,
        generatedAtMs: builtAtMs,
        updatedAtMs: builtAtMs,
        pledge,
        data: payload,
      };

      // Avoid poisoning cache if major sources were unavailable
      const isCriticallyDegraded = payload.meta.degradedSources.length >= 4;
      if (!isCriticallyDegraded) {
        await snapRef.set(record);
      }
      await jobRef.set({
        userId,
        year,
        status: isCriticallyDegraded ? 'PARTIAL' : 'READY',
        finishedAtMs: builtAtMs,
        degradedCount: payload.meta.degradedSources.length,
        schemaVersion: PASSPORT_SCHEMA_VERSION,
      }).catch(() => {});

      return payload;
    } catch (err: any) {
      await jobRef.set({
        userId,
        year,
        status: 'FAILED',
        finishedAtMs: Date.now(),
        error: String(err?.message || 'unknown').slice(0, 240),
        schemaVersion: PASSPORT_SCHEMA_VERSION,
      }).catch(() => {});

      if (existing) {
        logger.warn('[PassportSnapshot] rebuild failed; returning previous snapshot', {
          userId,
          year,
          error: err?.message,
        });
        return {
          ...existing.data,
          pledge: existing.pledge ?? existing.data.pledge,
          meta: {
            ...existing.data.meta,
            snapshotHit: true,
            degradedSources: Array.from(new Set([...(existing.data.meta?.degradedSources || []), 'snapshot_refresh'])),
          },
        };
      }
      throw err;
    }
  }

  async stampPledge(userId: string, year: number): Promise<PassportPledgeState> {
    const docId = snapshotDocId(userId, year);
    const snapRef = db.collection(PASSPORTS_COLLECTION).doc(docId);
    const existingSnap = await snapRef.get();
    const existingData = existingSnap.exists ? (existingSnap.data() as Partial<PassportSnapshotDoc>) : null;
    if (existingData?.pledge?.stamped && existingData.pledge.stampedAt) {
      return existingData.pledge;
    }

    const pledge: PassportPledgeState = {
      stamped: true,
      stampedAt: new Date().toISOString(),
      targetYear: year + 1,
    };

    if (existingSnap.exists && existingData?.userId === userId) {
      const patch: Record<string, any> = {
        pledge,
        updatedAtMs: Date.now(),
      };
      if (existingData.data) {
        patch.data = { ...existingData.data, pledge };
      }
      await snapRef.set(patch, { merge: true });
    } else {
      await snapRef.set(
        {
          userId,
          year,
          pledge,
          updatedAtMs: Date.now(),
        },
        { merge: true },
      );
    }

    return pledge;
  }
}

export const annualSnapshotService = new AnnualSnapshotService();
