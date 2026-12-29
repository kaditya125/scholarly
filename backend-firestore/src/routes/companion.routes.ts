import { Router } from 'express';
import { companionController } from '../controllers/companion.controller';
import { requireAuth, requireCronSecret } from '../middlewares/auth';

const router = Router();

// Endpoint for Cloud Scheduler / CRON to hit nightly.
// Protected by a shared secret (env.CRON_SECRET) rather than a user token.
router.post('/evaluate', requireCronSecret, companionController.runNightlyEvaluation);

// What the companion knows about the signed-in student and suggests next. The student is always the
// one the token belongs to; there is no parameter to ask about somebody else.
router.get('/brief', requireAuth, companionController.getBrief);

export default router;
