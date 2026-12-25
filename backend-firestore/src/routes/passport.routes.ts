import { Router, Request, Response } from 'express';
import { requireAuth } from '../middlewares/auth';
import { annualSnapshotService } from '../modules/student-passport/annualSnapshot.service';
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

router.get('/', requireAuth, handleGetPassport);
router.get('/:year', requireAuth, handleGetPassport);
router.post('/:year/pledge', requireAuth, handleStampPledge);

export default router;
