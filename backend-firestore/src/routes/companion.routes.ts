import { Router } from 'express';
import { companionController } from '../controllers/companion.controller';
import { requireAuth, requireCronSecret } from '../middlewares/auth';
import { companionLimiter, companionVisitorLimiter } from '../middleware/rateLimiter';

const router = Router();

// Endpoint for Cloud Scheduler / CRON to hit nightly.
// Protected by a shared secret (env.CRON_SECRET) rather than a user token.
router.post('/evaluate', requireCronSecret, companionController.runNightlyEvaluation);

// What the companion knows about the signed-in student and suggests next. The student is always the
// one the token belongs to; there is no parameter to ask about somebody else.
router.get('/brief', requireAuth, companionController.getBrief);

// The pair of companions. Like /brief, always about the owner of the token.
// For the public pages. Nothing about a student can be read or changed through it.
router.post('/visitor', companionVisitorLimiter, companionController.respondVisitor);
router.post('/respond', requireAuth, companionLimiter, companionController.respond);
router.get('/state', requireAuth, companionController.getState);
router.patch('/preferences', requireAuth, companionLimiter, companionController.setPreferences);
router.post('/memory', requireAuth, companionLimiter, companionController.remember);
router.delete('/memory/:noteId', requireAuth, companionLimiter, companionController.forget);
router.delete('/memory', requireAuth, companionLimiter, companionController.forgetAll);
router.post('/feedback', requireAuth, companionLimiter, companionController.feedback);

export default router;
