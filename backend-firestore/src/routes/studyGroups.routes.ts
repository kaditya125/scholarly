import { Router } from 'express';
import { studyGroupController as c } from '../controllers/studyGroup.controller';
import { GroupChannelController } from '../controllers/groupChannel.controller';
import { requireAuth } from '../middlewares/auth';
import { apiLimiter } from '../middleware/rateLimiter';

const router = Router();
const channels = new GroupChannelController();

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

// Group chat. Every call checks membership of the group in the service.
router.get('/:id/channels', channels.list);
router.post('/:id/channels', channels.create);
router.patch('/:id/channels/:channelId', channels.rename);
router.delete('/:id/channels/:channelId', channels.remove);
router.get('/:id/channels/:channelId/messages', channels.messages);
router.post('/:id/channels/:channelId/messages', channels.send);
router.patch('/:id/channels/:channelId/messages/:messageId', channels.edit);
router.delete('/:id/channels/:channelId/messages/:messageId', channels.removeMessage);
router.post('/:id/channels/:channelId/messages/:messageId/react', channels.react);
router.post('/:id/channels/:channelId/messages/:messageId/pin', channels.pin);
router.get('/:id/channels/:channelId/pins', channels.pins);
router.post('/:id/channels/:channelId/read', channels.markRead);

export default router;
