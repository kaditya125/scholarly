import { Request, Response } from 'express';
import { db } from '../config/firebase';
import { referralService } from '../services/referral.service';
import { logger } from '../utils/logger';

export class ReferralController {
  /**
   * GET /api/users/referrals — self only.
   *
   * Returns caller's referral code (uid), enriched referral rows (friend display name
   * without exposing private email/phone), current reward rule, and accurate summary stats.
   */
  listMine = async (req: Request, res: Response) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    try {
      const [rawReferrals, rewardRule, userSnap] = await Promise.all([
        referralService.listMyReferrals(uid),
        referralService.getEffectiveRewardRule(),
        db.collection('users').doc(uid).get(),
      ]);

      // Resolve referred friend display names (never expose raw email addresses).
      const uniqueIds = Array.from(new Set(rawReferrals.map((r) => r.referredUid).filter(Boolean)));
      const nameMap = new Map<string, string>();
      if (uniqueIds.length > 0) {
        const docs = await Promise.all(uniqueIds.map((id) => db.collection('users').doc(id).get().catch(() => null)));
        docs.forEach((snap, idx) => {
          if (!snap?.exists) return;
          const d = snap.data() as any;
          const safeName = (d?.displayName || d?.name || '').trim();
          if (safeName) nameMap.set(uniqueIds[idx], safeName);
        });
      }

      const referrals = rawReferrals.map((r) => ({
        ...r,
        referredName: nameMap.get(r.referredUid) || 'Fellow Scholar',
      }));

      const daysEarned = rawReferrals.reduce(
        (sum, r) => sum + (Number((r as any).referrerRewardDays) || rewardRule.referrerRewardDays || 0),
        0,
      );
      const periodEnd = Number((userSnap.data() as any)?.subscription?.currentPeriodEnd || 0);
      const remainingProDays = periodEnd > Date.now()
        ? Math.ceil((periodEnd - Date.now()) / (24 * 60 * 60 * 1000))
        : 0;

      return res.status(200).json({
        referralCode: uid,
        referrals,
        rewardRule,
        summary: {
          totalReferred: referrals.length,
          daysEarned,
          remainingProDays,
        },
      });
    } catch (err: any) {
      logger.error('[Referral] Read failed', { uid, error: err?.message });
      return res.status(500).json({ error: 'Could not load your referrals.' });
    }
  };
}

export const referralController = new ReferralController();
