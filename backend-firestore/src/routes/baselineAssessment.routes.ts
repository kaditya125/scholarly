import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { baselineAssessmentController } from '../controllers/baselineAssessment.controller';
import { requireAuth, enforceSelf } from '../middlewares/auth';

const router = Router();

/**
 * SECURITY (Phase 0): every route here takes `:userId` straight from the URL and the
 * router previously had no authentication at all — so any caller could read or overwrite
 * any student's assessment, and read their Digital Twin (psychometric profile, predicted
 * scores, behavioural analysis). `submitAssessment` also regenerates the Digital Twin and
 * flips the profile to complete, so it was a write primitive too.
 *
 * requireAuth verifies the Firebase ID token; enforceSelf asserts the authenticated uid
 * matches the `:userId` in the path. Both already existed — nothing new is introduced and
 * no assessment behaviour, scoring or engine logic is touched.
 */
router.use(requireAuth);

// GET /api/baseline-assessment/plan/:userId
router.get('/plan/:userId', enforceSelf('userId'), baselineAssessmentController.getPlan);

// GET /api/baseline-assessment/start/:userId
router.get('/start/:userId', enforceSelf('userId'), baselineAssessmentController.startOrResume);

// POST /api/baseline-assessment/next-batch/:userId
router.post('/next-batch/:userId', enforceSelf('userId'), baselineAssessmentController.retiredNextBatch);

// POST /api/baseline-assessment/answer/:userId
router.post('/answer/:userId', enforceSelf('userId'), baselineAssessmentController.answer);

// GET /api/baseline-assessment/report/:userId
router.get('/report/:userId', enforceSelf('userId'), baselineAssessmentController.getReport);

// POST /api/baseline-assessment/submit/:userId
router.post('/submit/:userId', enforceSelf('userId'), baselineAssessmentController.submitAssessment);

/** Every restart writes a new set of questions, which costs money, so restarts are limited per student. */
const restartLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req: Request) => req.params.userId,
  message: { error: 'You have restarted this check a few times. Please wait an hour before trying again.', code: 'TOO_MANY_RESTARTS' },
});

// POST /api/baseline-assessment/reset/:userId
router.post('/reset/:userId', enforceSelf('userId'), restartLimiter, baselineAssessmentController.resetAssessment);

// GET /api/baseline-assessment/digital-twin/:userId
router.get('/digital-twin/:userId', enforceSelf('userId'), baselineAssessmentController.getDigitalTwin);

export default router;
