import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { liveController } from '../controllers/live.controller';
import { requireAuth } from '../middlewares/auth';

const router = Router();

/** Per student, not per IP: a whole class can share one school connection. */
const typingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => (req as any).user.uid,
  message: { error: 'Too many typing signals.' },
});

router.use(requireAuth);

router.get('/stream', liveController.stream);
router.post('/typing', typingLimiter, liveController.typing);
router.get('/online', liveController.online);

export default router;
