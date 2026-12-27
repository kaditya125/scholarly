import { Router, Request, Response } from 'express';
import { requireAuth } from '../middlewares/auth';
import { annualSnapshotService } from '../modules/student-passport/annualSnapshot.service';
import { passportShareService } from '../modules/student-passport/passportShare.service';
import { logger } from '../utils/logger';

/**
 * Sadhya Student Passport — compact versioned annual retrospective snapshots.
 *
 * Security:
 *   - Requires auth; uid is read exclusively from the verified token (req.user.uid).
 *   - No userId parameter is accepted in path or query, preventing horizontal data access.
 *   - Snapshot-first reads keep Firestore read costs strictly bounded.
 */
const router = Router();

const DEFAULT_PASSPORT_YEAR = new Date().getUTCFullYear();

function parsePassportYear(req: Request): number | null {
  const rawYear = req.params.year ?? req.query.year;
  const parsedYear = rawYear != null ? Number(rawYear) : DEFAULT_PASSPORT_YEAR;
  if (!Number.isInteger(parsedYear) || parsedYear < 2024 || parsedYear > DEFAULT_PASSPORT_YEAR + 1) {
    return null;
  }
  return parsedYear;
}

async function handleGetPassport(req: Request, res: Response) {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'unauthenticated' });

  const parsedYear = parsePassportYear(req);
  if (parsedYear == null) {
    return res.status(400).json({ error: 'invalid_year', message: 'Please supply a valid passport year.' });
  }

  try {
    const refresh = req.query.refresh === '1';
    const data = await annualSnapshotService.getOrBuildSnapshot(userId, parsedYear, { refresh });
    res.set('Cache-Control', 'private, max-age=120');
    return res.json(data);
  } catch (err: any) {
    logger.error('[Passport] failed to build student passport', {
      userId,
      year: parsedYear,
      error: err?.message,
    });
    return res.status(500).json({ error: 'passport_unavailable' });
  }
}

async function handleStampPledge(req: Request, res: Response) {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'unauthenticated' });

  const parsedYear = parsePassportYear(req);
  if (parsedYear == null) {
    return res.status(400).json({ error: 'invalid_year', message: 'Please supply a valid passport year.' });
  }

  try {
    const pledge = await annualSnapshotService.stampPledge(userId, parsedYear);
    return res.json({ pledge });
  } catch (err: any) {
    logger.error('[Passport] failed to stamp pledge', {
      userId,
      year: parsedYear,
      error: err?.message,
    });
    return res.status(500).json({ error: 'pledge_failed' });
  }
}

function resolvePublicOrigin(req: Request): string {
  const configured = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL;
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.split(',')[0].trim();
  }
  const host = req.get('x-forwarded-host') || req.get('host') || 'sadhya.app';
  const proto = req.get('x-forwarded-proto') || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

async function handleGetShareStatus(req: Request, res: Response) {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'unauthenticated' });
  const parsedYear = parsePassportYear(req);
  if (parsedYear == null) return res.status(400).json({ error: 'invalid_year' });
  try {
    const status = await passportShareService.getShareStatus(userId, parsedYear);
    return res.json(status);
  } catch (err: any) {
    logger.error('[Passport] failed to read share status', { userId, year: parsedYear, error: err?.message });
    return res.status(500).json({ error: 'share_status_failed' });
  }
}

async function handleCreateShare(req: Request, res: Response) {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'unauthenticated' });
  const parsedYear = parsePassportYear(req);
  if (parsedYear == null) return res.status(400).json({ error: 'invalid_year' });
  try {
    const created = await passportShareService.createOrRotateShare(userId, parsedYear, resolvePublicOrigin(req));
    return res.status(201).json(created);
  } catch (err: any) {
    logger.error('[Passport] failed to create share link', { userId, year: parsedYear, error: err?.message });
    return res.status(500).json({ error: 'share_create_failed' });
  }
}

async function handleRevokeShare(req: Request, res: Response) {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'unauthenticated' });
  const parsedYear = parsePassportYear(req);
  if (parsedYear == null) return res.status(400).json({ error: 'invalid_year' });
  try {
    const status = await passportShareService.revokeShare(userId, parsedYear);
    return res.json(status);
  } catch (err: any) {
    logger.error('[Passport] failed to revoke share link', { userId, year: parsedYear, error: err?.message });
    return res.status(500).json({ error: 'share_revoke_failed' });
  }
}

async function handleGetPublicPassport(req: Request, res: Response) {
  const rawToken = req.params.token;
  try {
    const projection = await passportShareService.getPublicProjectionByToken(rawToken);
    if (!projection) {
      return res.status(404).json({ error: 'share_not_found' });
    }
    // Revoked share links must stop resolving immediately without stale proxy caching.
    res.set('Cache-Control', 'no-store');
    return res.json(projection);
  } catch (err: any) {
    logger.error('[Passport] failed to load shared passport', { error: err?.message });
    return res.status(500).json({ error: 'share_unavailable' });
  }
}

// Public read-only token endpoint (explicitly registered before /:year!)
router.get('/public/:token', handleGetPublicPassport);

router.get('/', requireAuth, handleGetPassport);
router.get('/:year', requireAuth, handleGetPassport);
router.post('/:year/pledge', requireAuth, handleStampPledge);
router.get('/:year/share', requireAuth, handleGetShareStatus);
router.post('/:year/share', requireAuth, handleCreateShare);
router.delete('/:year/share', requireAuth, handleRevokeShare);

export default router;
