import { Request, Response } from 'express';
import { studyGroupService, StudyGroupError } from '../services/studyGroup.service';
import { logger } from '../utils/logger';

/**
 * Study-group HTTP layer. Identity is always the authenticated uid; any user id in the body is a
 * TARGET (who to add / change), never "who is asking". Authorization lives in studyGroupService.
 */
type Handler = (userId: string, req: Request) => Promise<unknown>;

function handle(fn: Handler, successStatus = 200) {
  return async (req: Request, res: Response) => {
    const userId = req.user?.uid;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    try {
      const out = await fn(userId, req);
      if (out === undefined) return res.status(204).end();
      return res.status(successStatus).json(out);
    } catch (err: any) {
      if (err instanceof StudyGroupError) {
        return res.status(err.status).json({ error: err.message, code: err.code, ...(err.details ?? {}) });
      }
      logger.error('[StudyGroups] request failed', { path: req.path, method: req.method, error: err?.message });
      return res.status(500).json({ error: 'Something went wrong with the study group request.' });
    }
  };
}

export class StudyGroupController {
  getGroups = handle((uid) => studyGroupService.getGroups(uid));
  createGroup = handle((uid, req) => studyGroupService.createGroup(uid, req.body?.name, req.body?.description, req.body?.subject), 201);
  getGroup = handle((uid, req) => studyGroupService.getDetail(req.params.id, uid));
  updateGroup = handle((uid, req) => studyGroupService.updateGroup(req.params.id, uid, {
    name: req.body?.name, description: req.body?.description, subject: req.body?.subject,
  }));
  deleteGroup = handle(async (uid, req) => { await studyGroupService.deleteGroup(req.params.id, uid); });
  join = handle((uid, req) => studyGroupService.joinByCode(uid, req.body?.code));
  invite = handle((uid, req) => studyGroupService.invite(req.params.id, uid, req.body?.targetIds));
  addMember = handle(async (uid, req) => {
    await studyGroupService.addMember(req.params.id, uid, req.body?.targetUserId, req.body?.role);
    return { success: true };
  });
  removeMember = handle((uid, req) => studyGroupService.removeMember(req.params.id, uid, req.params.memberId));
  setRole = handle((uid, req) => studyGroupService.setRole(req.params.id, uid, req.params.memberId, req.body?.role));
  leave = handle(async (uid, req) => { await studyGroupService.leave(req.params.id, uid); });
}

export const studyGroupController = new StudyGroupController();
