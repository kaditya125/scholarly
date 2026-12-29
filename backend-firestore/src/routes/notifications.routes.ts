import { Router } from 'express';
import { NotificationsController } from '../controllers/notifications.controller';
import { requireAuth } from '../middlewares/auth';
import rateLimit from 'express-rate-limit';

const router = Router();
const controller = new NotificationsController();

/** Per student, not per IP: a whole class can share one school connection. */
const createLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => (req as any).user.uid,
  message: { error: 'Too many notifications. Please wait a minute.' },
});

router.use(requireAuth);

router.get('/', (req, res) => controller.getNotifications(req, res));
router.get('/unread-count', (req, res) => controller.getUnreadCount(req, res));
router.post('/', createLimiter, (req, res) => controller.createForSelf(req, res));
router.get('/preferences', (req, res) => controller.getPreferences(req, res));
router.post('/mark-all-read', (req, res) => controller.markAllAsRead(req, res));
router.post('/:id/read', (req, res) => controller.markAsRead(req, res));
router.post('/:id/action', (req, res) => controller.setAction(req, res));
router.post('/:id/archive', (req, res) => controller.archive(req, res));
router.put('/preferences', (req, res) => controller.updatePreferences(req, res));

export default router;
