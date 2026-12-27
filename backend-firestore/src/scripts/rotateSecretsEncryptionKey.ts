/**
 * Safely re-encrypts Firestore `runtime_secrets` documents from OLD_SECRETS_ENCRYPTION_KEY
 * to NEW_SECRETS_ENCRYPTION_KEY (AES-256-GCM).
 *
 * Usage (run during an approved maintenance window, pausing admin secret edits):
 *   1. Dry-run (default, zero writes):
 *        OLD_SECRETS_ENCRYPTION_KEY=... NEW_SECRETS_ENCRYPTION_KEY=... \
 *          ./node_modules/.bin/tsx src/scripts/rotateSecretsEncryptionKey.ts
 *   2. Apply re-encryption:
 *        OLD_SECRETS_ENCRYPTION_KEY=... NEW_SECRETS_ENCRYPTION_KEY=... \
 *          ./node_modules/.bin/tsx src/scripts/rotateSecretsEncryptionKey.ts --apply
 *   3. Only after step 2 exits 0, update SECRETS_ENCRYPTION_KEY in .env to the NEW key
 *      and restart `sadhya-api`. Keep the OLD key backup offline until verified for 24-48h.
 *
 * Security: keys are read ONLY from environment variables (never CLI flags) and no
 * plaintext, ciphertext, key, IV, authTag, or `last4` value is ever printed.
 */
import { db } from '../config/firebase';
import { MANAGEABLE_SECRET_KEYS } from '../services/runtimeSecrets.service';
import { rotateRuntimeSecretsKey, StoredRuntimeSecret } from '../utils/secretsKeyRotation';

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const apply = args.has('--apply');
  if (args.has('--dry-run') && apply) {
    throw new Error('Pass either --dry-run (default) or --apply, not both.');
  }

  const col = db.collection('runtime_secrets');
  const pending: Array<{ id: string; next: StoredRuntimeSecret }> = [];
  const summary = await rotateRuntimeSecretsKey({
    store: {
      async listDocs() {
        const snap = await col.get();
        return snap.docs.map((doc) => ({
          id: doc.id,
          data: doc.data() as StoredRuntimeSecret,
        }));
      },
      async updateDoc(id, next) {
        pending.push({ id, next });
      },
    },
    oldKeyHex: process.env.OLD_SECRETS_ENCRYPTION_KEY,
    newKeyHex: process.env.NEW_SECRETS_ENCRYPTION_KEY,
    allowedKeys: MANAGEABLE_SECRET_KEYS,
    dryRun: !apply,
  });

  if (apply && pending.length > 0) {
    // At most MANAGEABLE_SECRET_KEYS.length (11) docs — commit atomically in one batch.
    const batch = db.batch();
    for (const item of pending) {
      batch.set(col.doc(item.id), item.next);
    }
    await batch.commit();
  }

  console.log(
    JSON.stringify(
      {
        mode: summary.dryRun ? 'dry-run' : 'apply',
        totalDocs: summary.totalDocs,
        rotated: summary.rotated,
        wouldRotate: summary.wouldRotate,
        skippedUnknown: summary.skippedUnknown,
        docs: summary.docs,
      },
      null,
      2
    )
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`[rotateSecretsEncryptionKey] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
