import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES_PATH = process.env.FIRESTORE_RULES_PATH || resolve(__dirname, '../../../firestore.rules.proposed');
const PROJECT_ID = 'sadhya-rules-test';

let testEnv;

before(async () => {
  const rules = readFileSync(RULES_PATH, 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8085,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'student-a'), {
      uid: 'student-a',
      email: 'a@example.com',
      plan: 'free',
      isPro: false,
      subscription: { status: 'inactive', plan: 'free' },
      role: 'student',
      avatarUrl: 'https://example.com/old.jpg',
      avatarStoragePath: 'public/avatars/student-a/avatar.jpg',
      avatarUpdatedAt: 1000,
    });
    await setDoc(doc(db, 'notebooks', 'nb-1'), {
      owner: 'owner-u',
      userId: 'owner-u',
      title: 'Physics Notes',
      color: 'blue',
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      lastOpenedAt: 1000,
      learningGoals: [],
      updatedAt: 1000,
      editors: ['editor-u'],
      viewers: ['viewer-u'],
      stats: { docCount: 1 },
      auditLogs: [{ action: 'create' }],
    });
    await setDoc(doc(db, 'exams', 'jee-main'), { name: 'JEE Main' });
    await setDoc(doc(db, 'exam_official_sources', 'src-1'), { title: 'NTA' });
    await setDoc(doc(db, 'exam_syllabi', 'syl-1'), { examId: 'jee-main' });
    await setDoc(doc(db, 'payments', 'order-1'), { userId: 'student-a', amount: 100 });
    await setDoc(doc(db, 'runtime_secrets', 'GROQ_API_KEY'), { ciphertext: 'abc' });
    await setDoc(doc(db, 'cost_records', 'cost-1'), { userId: 'student-a', usd: 0.01 });
    await setDoc(doc(db, 'user_feedback', 'fb-1'), { userId: 'student-a', comment: 'hi' });
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

describe('firestore.rules.proposed — users/{userId}', () => {
  it('blocks user from modifying own plan', async () => {
    const db = testEnv.authenticatedContext('student-a').firestore();
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { plan: 'pro' }));
  });

  it('blocks user from modifying own subscription', async () => {
    const db = testEnv.authenticatedContext('student-a').firestore();
    await assertFails(
      updateDoc(doc(db, 'users', 'student-a'), { subscription: { status: 'active', plan: 'pro' } })
    );
  });

  it('blocks user from modifying payment, entitlement, referral, and role fields', async () => {
    const db = testEnv.authenticatedContext('student-a').firestore();
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { isPro: true }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { proSince: 12345 }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { role: 'super_admin' }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { entitlements: { ai: 'unlimited' } }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { referralReward: 999 }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { referredBy: 'other' }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { teacherStatus: 'approved' }));
    await assertFails(updateDoc(doc(db, 'users', 'student-a'), { isApproved: true }));
  });

  it('allows legitimate avatar update with matching storage path and blocks spoofed path', async () => {
    const db = testEnv.authenticatedContext('student-a').firestore();
    await assertSucceeds(
      updateDoc(doc(db, 'users', 'student-a'), {
        avatarUrl: 'https://example.com/new.jpg',
        avatarStoragePath: 'public/avatars/student-a/avatar.jpg',
        avatarUpdatedAt: 2000,
      })
    );
    await assertFails(
      updateDoc(doc(db, 'users', 'student-a'), {
        avatarUrl: 'https://example.com/new.jpg',
        avatarStoragePath: 'public/avatars/student-b/avatar.jpg',
        avatarUpdatedAt: 2001,
      })
    );
  });

  it('blocks reading another user profile', async () => {
    const db = testEnv.authenticatedContext('student-b').firestore();
    await assertFails(getDoc(doc(db, 'users', 'student-a')));
  });
});

describe('firestore.rules.proposed — notebooks/{notebookId}', () => {
  it('allows legitimate content metadata update by owner and editor', async () => {
    const ownerDb = testEnv.authenticatedContext('owner-u').firestore();
    await assertSucceeds(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { title: 'Updated Physics', updatedAt: 2000 }));
    const editorDb = testEnv.authenticatedContext('editor-u').firestore();
    await assertSucceeds(updateDoc(doc(editorDb, 'notebooks', 'nb-1'), { isPinned: true, updatedAt: 2001 }));
  });

  it('blocks notebook owner from changing editors, viewers, stats, auditLogs, or owner', async () => {
    const ownerDb = testEnv.authenticatedContext('owner-u').firestore();
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { editors: ['hacker'] }));
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { viewers: ['hacker'] }));
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { stats: { docCount: 999 } }));
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { auditLogs: [] }));
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { owner: 'other-u' }));
    await assertFails(updateDoc(doc(ownerDb, 'notebooks', 'nb-1'), { userId: 'other-u' }));
  });

  it('blocks notebook editor from changing ownership or ACLs', async () => {
    const editorDb = testEnv.authenticatedContext('editor-u').firestore();
    await assertFails(updateDoc(doc(editorDb, 'notebooks', 'nb-1'), { owner: 'editor-u' }));
    await assertFails(updateDoc(doc(editorDb, 'notebooks', 'nb-1'), { userId: 'editor-u' }));
    await assertFails(updateDoc(doc(editorDb, 'notebooks', 'nb-1'), { editors: ['editor-u', 'x'] }));
    await assertFails(updateDoc(doc(editorDb, 'notebooks', 'nb-1'), { viewers: ['x'] }));
  });

  it('blocks spoofed ACLs/userId on client notebook create', async () => {
    const db = testEnv.authenticatedContext('creator-u').firestore();
    await assertFails(
      setDoc(doc(db, 'notebooks', 'nb-spoof'), {
        owner: 'creator-u',
        userId: 'other-u',
        title: 'Bad',
        editors: [],
        viewers: [],
      })
    );
    await assertFails(
      setDoc(doc(db, 'notebooks', 'nb-acl'), {
        owner: 'creator-u',
        title: 'Bad',
        editors: ['someone'],
        viewers: [],
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'notebooks', 'nb-ok'), {
        owner: 'creator-u',
        userId: 'creator-u',
        title: 'Good',
        editors: [],
        viewers: [],
      })
    );
  });
});

describe('firestore.rules.proposed — exams RBAC & backend-only collections', () => {
  it('blocks support, analytics_viewer, and moderator from writing exams/sources/syllabi', async () => {
    for (const role of ['support', 'analytics_viewer', 'moderator', 'student']) {
      const db = testEnv.authenticatedContext(`u-${role}`, { role }).firestore();
      await assertFails(setDoc(doc(db, 'exams', 'jee-adv'), { name: 'Nope' }));
      await assertFails(setDoc(doc(db, 'exam_official_sources', 'src-2'), { title: 'Nope' }));
      await assertFails(setDoc(doc(db, 'exam_syllabi', 'syl-2'), { examId: 'jee-main' }));
    }
  });

  it('allows super_admin, admin, and content_manager to write exams/sources/syllabi', async () => {
    for (const role of ['super_admin', 'admin', 'content_manager']) {
      const db = testEnv.authenticatedContext(`u-${role}`, { role }).firestore();
      await assertSucceeds(setDoc(doc(db, 'exams', `exam-${role}`), { name: role }));
      await assertSucceeds(setDoc(doc(db, 'exam_official_sources', `src-${role}`), { title: role }));
      await assertSucceeds(setDoc(doc(db, 'exam_syllabi', `syl-${role}`), { examId: 'jee-main' }));
    }
  });

  it('denies client writes to payments and all access to runtime_secrets, cost_records, and user_feedback', async () => {
    const ownerDb = testEnv.authenticatedContext('student-a').firestore();
    await assertSucceeds(getDoc(doc(ownerDb, 'payments', 'order-1')));
    await assertFails(setDoc(doc(ownerDb, 'payments', 'order-2'), { userId: 'student-a', amount: 1 }));
    await assertFails(getDoc(doc(ownerDb, 'runtime_secrets', 'GROQ_API_KEY')));
    await assertFails(setDoc(doc(ownerDb, 'runtime_secrets', 'GROQ_API_KEY'), { ciphertext: 'x' }));
    await assertFails(getDoc(doc(ownerDb, 'cost_records', 'cost-1')));
    await assertFails(setDoc(doc(ownerDb, 'cost_records', 'cost-2'), { usd: 0 }));
    await assertFails(getDoc(doc(ownerDb, 'user_feedback', 'fb-1')));
    await assertFails(setDoc(doc(ownerDb, 'user_feedback', 'fb-2'), { comment: 'spam' }));
  });
});
