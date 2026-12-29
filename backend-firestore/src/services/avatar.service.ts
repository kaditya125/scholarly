import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { auth, db, firebaseApp } from '../config/firebase';
import { env } from '../config/env';
import { connectionService } from './connection.service';
import { logger } from '../utils/logger';

export class AvatarError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'AvatarError';
  }
}

const SIZE = 512;

function bucket() {
  return env.FIREBASE_STORAGE_BUCKET ? firebaseApp.storage().bucket(env.FIREBASE_STORAGE_BUCKET) : firebaseApp.storage().bucket();
}

/** Re-encodes to a small JPEG, which proves it is an image and drops metadata such as GPS location. */
export async function toAvatarJpeg(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(SIZE, SIZE, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    throw new AvatarError(400, 'That file could not be read as an image.');
  }
}

/** Stores the photo and points every place that shows it at the new one. */
export async function saveAvatar(uid: string, input: Buffer): Promise<string> {
  const jpeg = await toAvatarJpeg(input);
  const store = bucket();
  const path = `public/avatars/${uid}/avatar.jpg`;
  const file = store.file(path);

  // Reusing the token keeps copies of the old link (e.g. on past posts) working.
  const existing = await file.getMetadata().then(([m]) => m.metadata?.firebaseStorageDownloadTokens, () => undefined);
  const token = (typeof existing === 'string' && existing.split(',')[0]) || randomUUID();
  await file.save(jpeg, {
    resumable: false,
    contentType: 'image/jpeg',
    metadata: { cacheControl: 'public, max-age=3600', metadata: { firebaseStorageDownloadTokens: token } },
  });
  const url = `https://firebasestorage.googleapis.com/v0/b/${store.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}&v=${Date.now()}`;

  await auth.updateUser(uid, { photoURL: url });
  await db.collection('users').doc(uid).set({ photoURL: url, updatedAt: new Date().toISOString() }, { merge: true });
  // The directory is a copy for other people's screens and is rebuilt at startup anyway.
  await connectionService.syncDirectory(uid).catch((e: any) => logger.warn('[Avatar] directory sync failed', { error: e?.message }));
  return url;
}
