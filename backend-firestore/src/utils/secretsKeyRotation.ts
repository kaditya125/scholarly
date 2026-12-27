import * as crypto from 'crypto';

const ENCRYPTION_ALGO = 'aes-256-gcm';
const HEX_64_RE = /^[0-9a-fA-F]{64}$/;

export interface StoredRuntimeSecret {
  ciphertext: string; // base64
  iv: string; // base64
  authTag: string; // base64
  last4?: string;
  updatedAt?: number;
  updatedByUid?: string;
  updatedByEmail?: string | null;
  keyRotatedAt?: number;
}

export interface SecretDocSnapshot {
  id: string;
  data: StoredRuntimeSecret;
}

export interface SecretRotationStore {
  listDocs(): Promise<SecretDocSnapshot[]>;
  updateDoc(id: string, next: StoredRuntimeSecret): Promise<void>;
}

export interface RotationDocReport {
  id: string;
  status: 'rotated' | 'would_rotate' | 'skipped_unknown_key';
}

export interface RotationSummary {
  dryRun: boolean;
  totalDocs: number;
  rotated: number;
  wouldRotate: number;
  skippedUnknown: number;
  docs: RotationDocReport[];
}

export function parseEncryptionKeyHex(rawHex: string | undefined, label: string): Buffer {
  const trimmed = (rawHex || '').trim();
  if (!trimmed || !HEX_64_RE.test(trimmed)) {
    throw new Error(`${label} must be a 64-character hexadecimal string (32 bytes).`);
  }
  const key = Buffer.from(trimmed, 'hex');
  if (key.length !== 32) {
    throw new Error(`${label} must decode to exactly 32 bytes.`);
  }
  return key;
}

export function decryptWithKey(
  stored: Pick<StoredRuntimeSecret, 'ciphertext' | 'iv' | 'authTag'>,
  key: Buffer
): string {
  if (!stored?.ciphertext || !stored?.iv || !stored?.authTag) {
    throw new Error('Stored secret document is missing ciphertext, iv, or authTag.');
  }
  const iv = Buffer.from(stored.iv, 'base64');
  if (iv.length !== 12) {
    throw new Error(`Unexpected IV length (${iv.length} bytes; expected 12 bytes for AES-256-GCM).`);
  }
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGO, key, iv);
  decipher.setAuthTag(Buffer.from(stored.authTag, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(stored.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

export function encryptWithKey(
  plaintext: string,
  key: Buffer
): { ciphertext: string; iv: string; authTag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

/**
 * Safely re-encrypts every manageable document in `runtime_secrets` from OLD key to NEW key.
 *
 * Safety invariants:
 * 1. Validates both keys as 64-char hex (32 bytes) and rejects identical keys.
 * 2. Phase 1 decrypts ALL documents in memory and verifies every single one BEFORE writing ANY doc.
 *    A single bad ciphertext or wrong OLD key aborts with zero partial writes.
 * 3. Phase 2 re-encrypts with a fresh random 12-byte IV, verifies round-trip decryption with NEW key,
 *    and only writes when `dryRun === false`.
 * 4. Never returns or logs plaintext, ciphertexts, keys, IVs, auth tags, or `last4`.
 */
export async function rotateRuntimeSecretsKey(options: {
  store: SecretRotationStore;
  oldKeyHex: string | undefined;
  newKeyHex: string | undefined;
  allowedKeys: readonly string[];
  dryRun: boolean;
  now?: number;
}): Promise<RotationSummary> {
  const oldKey = parseEncryptionKeyHex(options.oldKeyHex, 'OLD_SECRETS_ENCRYPTION_KEY');
  const newKey = parseEncryptionKeyHex(options.newKeyHex, 'NEW_SECRETS_ENCRYPTION_KEY');

  if (crypto.timingSafeEqual(oldKey, newKey)) {
    throw new Error('NEW_SECRETS_ENCRYPTION_KEY must differ from OLD_SECRETS_ENCRYPTION_KEY.');
  }

  const allowedSet = new Set(options.allowedKeys);
  const snapshots = await options.store.listDocs();
  const timestamp = options.now ?? Date.now();

  const docs: RotationDocReport[] = [];
  const preparedWrites: Array<{ id: string; next: StoredRuntimeSecret }> = [];
  let skippedUnknown = 0;

  // Phase 1: Decrypt ALL manageable docs & verify re-encryption BEFORE any Firestore write.
  for (const snap of snapshots) {
    if (!allowedSet.has(snap.id)) {
      skippedUnknown++;
      docs.push({ id: snap.id, status: 'skipped_unknown_key' });
      continue;
    }

    let plaintext: string;
    try {
      plaintext = decryptWithKey(snap.data, oldKey);
    } catch (err) {
      throw new Error(
        `Aborting before any write: failed to decrypt runtime_secrets/${snap.id} with OLD_SECRETS_ENCRYPTION_KEY (${(err as Error).message}).`
      );
    }

    const encrypted = encryptWithKey(plaintext, newKey);
    const roundTrip = decryptWithKey(encrypted, newKey);
    if (roundTrip !== plaintext) {
      throw new Error(`Aborting before any write: round-trip verification failed for runtime_secrets/${snap.id}.`);
    }

    const nextDoc: StoredRuntimeSecret = {
      ...snap.data,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      keyRotatedAt: timestamp,
    };
    preparedWrites.push({ id: snap.id, next: nextDoc });
    docs.push({ id: snap.id, status: options.dryRun ? 'would_rotate' : 'rotated' });
  }

  // Phase 2: Commit only when explicitly invoked with dryRun = false.
  if (!options.dryRun) {
    for (const item of preparedWrites) {
      await options.store.updateDoc(item.id, item.next);
    }
  }

  return {
    dryRun: options.dryRun,
    totalDocs: snapshots.length,
    rotated: options.dryRun ? 0 : preparedWrites.length,
    wouldRotate: options.dryRun ? preparedWrites.length : 0,
    skippedUnknown,
    docs,
  };
}
