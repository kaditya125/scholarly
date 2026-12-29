import { Request, Response } from 'express';
import { FieldPath } from 'firebase-admin/firestore';
import { proactiveCompanion } from '../core/companion/ProactiveCompanion';
import { db } from '../config/firebase';
import { companionBriefService } from '../services/companion/companionBrief.service';
import { logger } from '../utils/logger';
import { createHash } from 'crypto';
import { feedbackSchema, preferencesSchema, respondSchema, SPEAKERS } from '../services/companion/pair/contract';
import { pairMemoryService } from '../services/companion/pair/pairMemory.service';
import { pairService } from '../services/companion/pair/pair.service';
import { forgetFacts } from '../services/companion/pair/facts';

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

  /** Runs `work` for the signed-in student; a refused request is 400, a failure never carries its cause. */
  private forStudent = (work: (userId: string, req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
    const userId = req.user?.uid;
    if (!userId) return res.status(401).json({ error: 'unauthenticated' });
    try {
      res.set('Cache-Control', 'private, no-store');
      const body = await work(userId, req, res);
      return res.headersSent ? undefined : res.json(body ?? { ok: true });
    } catch (error: any) {
      logger.error('[CompanionPair] request failed', { path: req.path, error: error?.message });
      return res.headersSent ? undefined : res.status(500).json({ error: 'companion_unavailable' });
    }
  };
  private refuse = (res: Response) => void res.status(400).json({ error: 'invalid_request' });

  /** POST /companion/respond: what the two companions say to a question or an event. */
  respond = this.forStudent(async (userId, req, res) => {
    const parsed = respondSchema.safeParse(req.body);
    if (!parsed.success) return this.refuse(res);
    const { trigger } = parsed.data;
    if (trigger.type === 'event' && /_result$/.test(trigger.event)) forgetFacts(userId);
    // The student asked something else or left: stop paying for this answer
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableEnded) gone.abort(); });
    return pairService.respond(userId, parsed.data, gone.signal);
  });

  /** POST /companion/visitor: the same mind for someone without an account. It knows nothing about them and keeps nothing. */
  respondVisitor = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const parsed = respondSchema.safeParse(req.body);
    // Only what somebody types; there are no events, facts or actions of a stranger
    if (!parsed.success || parsed.data.trigger.type !== 'question' || parsed.data.trigger.text.length > 300) return this.refuse(res);
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableEnded) gone.abort(); });
    try {
      const visitor = createHash('sha256').update(req.ip ?? 'unknown').digest('hex').slice(0, 24);
      const answer = await pairService.respond({ visitor }, { ...parsed.data, unread: undefined, style: 'normal' }, gone.signal);
      return res.headersSent ? undefined : res.json(answer);
    } catch (error: any) {
      logger.error('[CompanionPair] visitor request failed', { error: error?.message });
      return res.headersSent ? undefined : res.status(500).json({ error: 'companion_unavailable' });
    }
  };

  /** GET /companion/state: preferences and everything remembered, for the student to see. */
  getState = this.forStudent((userId) => pairMemoryService.get(userId));

  setPreferences = this.forStudent(async (userId, req, res) => {
    const parsed = preferencesSchema.safeParse(req.body);
    return parsed.success ? pairMemoryService.setPreferences(userId, parsed.data) : this.refuse(res);
  });

  remember = this.forStudent(async (userId, req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 200) return this.refuse(res);
    const by = SPEAKERS.find((s) => s === req.body?.by);
    const note = await pairMemoryService.remember(userId, text, Date.now(), by);
    return note ? { note } : void res.status(422).json({ error: 'not_kept' });
  });

  forget = this.forStudent((userId, req) => pairMemoryService.forget(userId, String(req.params.noteId)));
  forgetAll = this.forStudent((userId) => pairMemoryService.forgetAll(userId));

  feedback = this.forStudent(async (userId, req, res) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) return this.refuse(res);
    logger.info('[CompanionPair] feedback', parsed.data);
    return pairMemoryService.feedback(userId, parsed.data.kind);
  });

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
