import { auth, db, firebaseApp } from '../../config/firebase';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { forgetFacts } from '../companion/pair/facts';
import { passportService } from '../passport.service';
import { pineconeService } from '../rag/pinecone.service';
import { AccountDeletionService } from './accountDeletion.service';

/** Pinecone's serverless indexes refuse to delete by filter; there the ids are worked out from the sources. */
async function deleteById(notebookIds: string[]): Promise<void> {
  for (const id of notebookIds) {
    for (const s of (await db.collection('notebooks').doc(id).collection('sources').get()).docs) {
      const count = Number(s.data().chunksExtracted) || 0;
      const ids = Array.from({ length: count }, (_, i) => `${s.id}_chunk_${i}`);
      for (let i = 0; i < ids.length; i += 500) await pineconeService.deleteVectors(ids.slice(i, i + 500), env.PINECONE_NAMESPACE);
    }
  }
}

export const accountDeletionService = new AccountDeletionService({
  db,
  deleteFolder: async (prefix) => {
    const bucket = env.FIREBASE_STORAGE_BUCKET ? firebaseApp.storage().bucket(env.FIREBASE_STORAGE_BUCKET) : firebaseApp.storage().bucket();
    await bucket.deleteFiles({ prefix });
  },
  deleteVectors: async (uid, notebookIds) => {
    if (env.VECTOR_STORE !== 'qdrant') {
      logger.warn('[AccountDeletion] vector store cannot delete by filter; deleting by id');
      return deleteById(notebookIds);
    }
    await pineconeService.deleteByFilter({ userId: uid }, env.PINECONE_NAMESPACE);
    for (const id of notebookIds) await pineconeService.deleteByFilter({ notebookId: id }, env.PINECONE_NAMESPACE);
  },
  deleteLogin: async (uid) => {
    try {
      await auth.deleteUser(uid);
    } catch (e: any) {
      if (e?.code !== 'auth/user-not-found') throw e;
    }
  },
  clearCaches: (uid) => {
    forgetFacts(uid);
    passportService.clearCache(uid);
  },
});
