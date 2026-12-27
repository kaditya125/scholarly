import * as crypto from 'crypto';
import {
  decryptWithKey,
  encryptWithKey,
  parseEncryptionKeyHex,
  rotateRuntimeSecretsKey,
  SecretDocSnapshot,
  StoredRuntimeSecret,
} from '../../src/utils/secretsKeyRotation';

describe('secretsKeyRotation', () => {
  const oldHex = crypto.randomBytes(32).toString('hex');
  const newHex = crypto.randomBytes(32).toString('hex');
  const oldKey = Buffer.from(oldHex, 'hex');
  const newKey = Buffer.from(newHex, 'hex');

  function makeStore(initial: SecretDocSnapshot[]) {
    const map = new Map<string, StoredRuntimeSecret>();
    for (const s of initial) map.set(s.id, { ...s.data });
    const writes: string[] = [];
    return {
      map,
      writes,
      store: {
        async listDocs() {
          return Array.from(map.entries()).map(([id, data]) => ({ id, data: { ...data } }));
        },
        async updateDoc(id: string, next: StoredRuntimeSecret) {
          writes.push(id);
          map.set(id, { ...next });
        },
      },
    };
  }

  function encryptSample(value: string, key = oldKey): StoredRuntimeSecret {
    const enc = encryptWithKey(value, key);
    return {
      ...enc,
      last4: value.slice(-4),
      updatedAt: 1700000000000,
      updatedByUid: 'admin-uid',
      updatedByEmail: 'admin@sadhya.app',
    };
  }

  it('validates 64-character hex keys and rejects invalid formats', () => {
    expect(parseEncryptionKeyHex(oldHex, 'KEY')).toHaveLength(32);
    expect(() => parseEncryptionKeyHex(undefined, 'KEY')).toThrow('64-character');
    expect(() => parseEncryptionKeyHex('abcd', 'KEY')).toThrow('64-character');
    expect(() => parseEncryptionKeyHex('z'.repeat(64), 'KEY')).toThrow('64-character');
  });

  it('rejects identical old and new keys', async () => {
    const { store } = makeStore([]);
    await expect(
      rotateRuntimeSecretsKey({
        store,
        oldKeyHex: oldHex,
        newKeyHex: oldHex,
        allowedKeys: ['GROQ_API_KEY'],
        dryRun: true,
      })
    ).rejects.toThrow('must differ');
  });

  it('dry-run verifies decryption with zero writes', async () => {
    const { store, writes, map } = makeStore([
      { id: 'GROQ_API_KEY', data: encryptSample('dummy-value-one') },
      { id: 'UNKNOWN_DOC', data: encryptSample('dummy-value-two') },
    ]);
    const originalCipher = map.get('GROQ_API_KEY')!.ciphertext;

    const summary = await rotateRuntimeSecretsKey({
      store,
      oldKeyHex: oldHex,
      newKeyHex: newHex,
      allowedKeys: ['GROQ_API_KEY'],
      dryRun: true,
      now: 1798300000000,
    });

    expect(summary).toEqual({
      dryRun: true,
      totalDocs: 2,
      rotated: 0,
      wouldRotate: 1,
      skippedUnknown: 1,
      docs: [
        { id: 'GROQ_API_KEY', status: 'would_rotate' },
        { id: 'UNKNOWN_DOC', status: 'skipped_unknown_key' },
      ],
    });
    expect(writes).toHaveLength(0);
    expect(map.get('GROQ_API_KEY')!.ciphertext).toBe(originalCipher);
  });

  it('apply re-encrypts all manageable docs cleanly with fresh IVs and preserves metadata', async () => {
    const { store, writes, map } = makeStore([
      { id: 'GROQ_API_KEY', data: encryptSample('sample-groq-1234') },
      { id: 'COHERE_API_KEY', data: encryptSample('sample-cohere-5678') },
    ]);
    const oldIv = map.get('GROQ_API_KEY')!.iv;

    const summary = await rotateRuntimeSecretsKey({
      store,
      oldKeyHex: oldHex,
      newKeyHex: newHex,
      allowedKeys: ['GROQ_API_KEY', 'COHERE_API_KEY'],
      dryRun: false,
      now: 1798300000000,
    });

    expect(summary.rotated).toBe(2);
    expect(summary.wouldRotate).toBe(0);
    expect(writes).toEqual(['GROQ_API_KEY', 'COHERE_API_KEY']);

    const groqNext = map.get('GROQ_API_KEY')!;
    expect(groqNext.iv).not.toBe(oldIv);
    expect(groqNext.last4).toBe('1234');
    expect(groqNext.updatedByUid).toBe('admin-uid');
    expect(groqNext.updatedByEmail).toBe('admin@sadhya.app');
    expect(groqNext.keyRotatedAt).toBe(1798300000000);
    expect(decryptWithKey(groqNext, newKey)).toBe('sample-groq-1234');
    expect(() => decryptWithKey(groqNext, oldKey)).toThrow();
    expect(decryptWithKey(map.get('COHERE_API_KEY')!, newKey)).toBe('sample-cohere-5678');
  });

  it('aborts with zero writes when any single document fails decryption with old key', async () => {
    const wrongOldHex = crypto.randomBytes(32).toString('hex');
    const { store, writes, map } = makeStore([
      { id: 'GROQ_API_KEY', data: encryptSample('good-doc', Buffer.from(wrongOldHex, 'hex')) },
      { id: 'COHERE_API_KEY', data: encryptSample('mismatched-doc', oldKey) },
    ]);
    const origGroqCipher = map.get('GROQ_API_KEY')!.ciphertext;

    await expect(
      rotateRuntimeSecretsKey({
        store,
        oldKeyHex: wrongOldHex,
        newKeyHex: newHex,
        allowedKeys: ['GROQ_API_KEY', 'COHERE_API_KEY'],
        dryRun: false,
      })
    ).rejects.toThrow('Aborting before any write: failed to decrypt runtime_secrets/COHERE_API_KEY');

    expect(writes).toHaveLength(0);
    expect(map.get('GROQ_API_KEY')!.ciphertext).toBe(origGroqCipher);
  });
});
