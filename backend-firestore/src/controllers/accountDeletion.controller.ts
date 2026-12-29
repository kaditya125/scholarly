import type { Request, Response } from 'express';
import { isAdmin } from '../middlewares/auth';
import { accountDeletionService } from '../services/accountDeletion';
import { DeletionBlockedError } from '../services/accountDeletion/accountDeletion.service';

/** A little longer than the app's own five minutes, so a slow phone is not refused after confirming. */
const RECENT_SECONDS = 10 * 60;

/** DELETE /users/me. Always the owner of the token; there is no way to name somebody else. */
export async function deleteMyAccount(req: Request, res: Response): Promise<void> {
  const { uid, auth_time: signedInAt } = req.user as unknown as { uid: string; auth_time?: number };
  if (!signedInAt || Date.now() / 1000 - signedInAt > RECENT_SECONDS) {
    res.status(403).json({ code: 'recent_login_required', error: 'For security, sign in again, then retry deleting your account.' });
    return;
  }
  try {
    await accountDeletionService.delete(uid, isAdmin(req));
    res.json({ deleted: true });
  } catch (e) {
    if (e instanceof DeletionBlockedError) res.status(409).json({ code: `blocked_${e.reason}`, error: 'This account needs our help to be deleted.' });
    else res.status(500).json({ code: 'incomplete', error: 'We could not finish deleting your account. Please try again.' });
  }
}
