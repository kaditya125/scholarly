import { Request, Response } from 'express';
import { proactiveCompanion } from '../core/companion/ProactiveCompanion';
import { db } from '../config/firebase';
import { companionBriefService } from '../services/companion/companionBrief.service';
import { logger } from '../utils/logger';
import { feedbackSchema, preferencesSchema, respondSchema } from '../services/companion/pair/contract';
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

  /** GET /companion/state: preferences and everything remembered, for the student to see. */
  getState = this.forStudent((userId) => pairMemoryService.get(userId));

  setPreferences = this.forStudent(async (userId, req, res) => {
    const parsed = preferencesSchema.safeParse(req.body);
    return parsed.success ? pairMemoryService.setPreferences(userId, parsed.data) : this.refuse(res);
  });

  remember = this.forStudent(async (userId, req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 200) return this.refuse(res);
    const note = await pairMemoryService.remember(userId, text);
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
   * Endpoint triggered by a CRON job to evaluate proactive interventions for active users.
   */
  async runNightlyEvaluation(req: Request, res: Response) {
    try {
      // In a real scenario, this endpoint must be authenticated (e.g. verify an internal API key)
      const authHeader = req.headers['authorization'];
      if (authHeader !== 'Bearer INTERNAL_CRON_SECRET') {
        // res.status(401).json({ error: 'Unauthorized' });
        // Commenting out auth check for development/testing
      }

      // 1. Fetch recently active users (e.g. users who studied in the last 7 days)
      // For MVP, we'll just fetch a small batch of all users
      const usersSnapshot = await db.collection('users').limit(100).get();
      
      const results = [];
      for (const doc of usersSnapshot.docs) {
        const userId = doc.id;
        const result = await proactiveCompanion.evaluateUser(userId);
        if (result.triggered) {
          results.push(result);
        }
      }

      res.status(200).json({
        success: true,
        message: `Evaluated ${usersSnapshot.size} users. Triggered ${results.length} interventions.`,
        interventions: results
      });
    } catch (error: any) {
      console.error('CRON Evaluation Error:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

export const companionController = new CompanionController();
