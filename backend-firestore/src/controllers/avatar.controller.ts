import { Request, Response } from 'express';
import { AvatarError, saveAvatar } from '../services/avatar.service';
import { logger } from '../utils/logger';

/** POST /users/:userId/avatar (multipart `file`) — replaces the caller's own profile photo. */
export async function uploadAvatar(req: Request, res: Response) {
  const file = (req as any).file as { buffer: Buffer } | undefined;
  if (!file?.buffer?.length) return res.status(400).json({ error: 'Choose an image to upload.' });
  try {
    return res.json({ avatarUrl: await saveAvatar((req as any).user.uid, file.buffer) });
  } catch (error: any) {
    if (error instanceof AvatarError) return res.status(error.status).json({ error: error.message });
    logger.error('[Avatar] upload failed', { error: error?.message });
    return res.status(500).json({ error: 'Could not save the photo. Please try again.' });
  }
}
