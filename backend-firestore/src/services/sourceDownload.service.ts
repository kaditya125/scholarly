import type { Readable } from 'stream';
import { firebaseApp } from '../config/firebase';
import { env } from '../config/env';
import { sourceRepository } from '../repositories/source.repository';
import { notebookService } from './notebook.service';

export class SourceDownloadError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'SourceDownloadError';
  }
}

export interface SourceFile {
  stream: Readable;
  filename: string;
  contentType: string;
  size?: number;
}

/**
 * The stored object for a source, or null when it is not inside this notebook's own upload folder.
 * The path on a source record is not always written by the server, so it is not trusted: without
 * this check a record could name another student's file.
 */
export function ownedStoragePath(
  source: { storagePath?: string; gcsPath?: string },
  notebookId: string,
): string | null {
  const path = (source.storagePath || source.gcsPath || '').replace(/^gs:\/\/[^/]+\//, '');
  // users/{uid}/{uploads|pipeline}/{notebookId}/original/{file}, or the older
  // users/{uid}/notebooks/{notebookId}/{sourceId}/{file}.
  const [root, uid, kind, folder, sub, ...file] = path.split('/');
  const knownLayout = kind === 'notebooks' ? !!sub : (kind === 'uploads' || kind === 'pipeline') && sub === 'original';
  const inside =
    root === 'users' && !!uid && knownLayout && folder === notebookId && file.length === 1 && !!file[0];
  return inside ? path : null;
}

class SourceDownloadService {
  /** Opens a source's original file for a member of the notebook (owner, editor or viewer). */
  async open(notebookId: string, sourceId: string, userId: string): Promise<SourceFile> {
    // One answer for "no access" and "no such notebook", so ids cannot be probed.
    if (!(await notebookService.hasAccess(notebookId, userId))) throw new SourceDownloadError(403, 'Forbidden');

    const source = await sourceRepository.getSource(notebookId, sourceId);
    if (!source) throw new SourceDownloadError(404, 'File not found');

    const path = ownedStoragePath(source, notebookId);
    if (!path || !env.FIREBASE_STORAGE_BUCKET) throw new SourceDownloadError(404, 'The original file is not available');

    const file = firebaseApp.storage().bucket(env.FIREBASE_STORAGE_BUCKET).file(path);
    const [exists] = await file.exists();
    if (!exists) throw new SourceDownloadError(404, 'The original file is not available');

    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size);
    return {
      stream: file.createReadStream(),
      filename: source.originalName || source.title || 'download',
      contentType: metadata.contentType || source.mimeType || 'application/octet-stream',
      size: Number.isFinite(size) && size > 0 ? size : undefined,
    };
  }
}

export const sourceDownloadService = new SourceDownloadService();
