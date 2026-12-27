import { Router } from 'express';
import { studyGroupController as c } from '../controllers/studyGroup.controller';
import { requireAuth } from '../middlewares/auth';
import { apiLimiter } from '../middleware/rateLimiter';

const router = Router();

router.use(requireAuth);

router.get('/', c.getGroups);
router.post('/', c.createGroup);
// Static path before '/:id' so "join" is never read as a group id. Rate limited: invite codes are
// short, so unlimited guessing must not be possible.
router.post('/join', apiLimiter, c.join);

router.get('/:id', c.getGroup);
router.patch('/:id', c.updateGroup);
router.delete('/:id', c.deleteGroup);
router.post('/:id/invite', c.invite);
router.post('/:id/leave', c.leave);
router.post('/:id/members', c.addMember);
router.patch('/:id/members/:memberId', c.setRole);
router.delete('/:id/members/:memberId', c.removeMember);

export default router;
