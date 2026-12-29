import { Request, Response } from 'express';
import { FieldPath } from 'firebase-admin/firestore';
import { proactiveCompanion } from '../core/companion/ProactiveCompanion';
import { db } from '../config/firebase';
import { companionBriefService } from '../services/companion/companionBrief.service';
import { logger } from '../utils/logger';

export class CompanionController {
  /** GET /companion/brief */
  getBrief = async (req: Request, res: Response) => {
    const userId = req.user?.uid;
    if (!userId) return res.status(401).json({ error: 'unauthenticated' });
    try {
      const brief = await companionBriefService.getBrief(userId);
      res.set('Cache-Control', 'private, no-store'); // changes with every answered test
      return res.json(brief);
    } catch (error: any) {
      logger.error('[Companion] brief failed', { userId, error: error?.message });
      return res.status(500).json({ error: 'companion_brief_unavailable' });
    }
  };
  
  /**
   * POST /companion/evaluate?limit=100&after={uid} — sends today's reminders, one page of students a
   * call. Call again with `next` until it is null. Only the scheduler can reach this (cron secret),
   * and repeating a page the same day sends nothing twice.
   */
  async runNightlyEvaluation(req: Request, res: Response) {
    const limit = Math.min(Math.max(Math.trunc(Number(req.query.limit)) || 100, 1), 200);
    const after = typeof req.query.after === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.after) ? req.query.after : null;
    try {
      let page = db.collection('users').orderBy(FieldPath.documentId()).limit(limit);
      if (after) page = page.startAfter(after);
      const snap = await page.get();
      const users = snap.docs.filter((d) => d.data().productRole !== 'teacher').map((d) => d.id);
      let sent = 0;
      let failed = 0;
      // A few at a time: each student needs several reads.
      for (let i = 0; i < users.length; i += 5) {
        const results = await Promise.allSettled(users.slice(i, i + 5).map((uid) => proactiveCompanion.evaluateUser(uid)));
        for (const r of results) {
          if (r.status === 'rejected') { failed++; logger.warn('[Companion] reminder failed', { error: r.reason?.message }); }
          else if (r.value.triggered) sent++;
        }
      }
      return res.json({ evaluated: users.length, sent, failed, next: snap.size === limit ? snap.docs[snap.size - 1].id : null });
    } catch (error: any) {
      logger.error('[Companion] reminder run failed', { error: error?.message });
      return res.status(500).json({ error: 'reminders_failed' });
    }
  }
}

export const companionController = new CompanionController();
