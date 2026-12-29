import { Request, Response } from 'express';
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
