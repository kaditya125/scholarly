/**
 * Regression suite for Auth & Onboarding Audit Addendum (main 7e6f9df2).
 * Run: npm run test:unit
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AUTH_ACTIVE_HINT_KEY,
  clearOnboardingSkipped,
  clearPendingAuthState,
  createInFlightGuard,
  getPendingAuthState,
  hasIndexedDbAuthDatabase,
  hasLocalAuthHint,
  isOnboardingComplete,
  isOnboardingSkipped,
  isPasswordAccountUnverified,
  markAuthSessionHint,
  markOnboardingSkipped,
  parseAuthActionParams,
  PENDING_OWNER_UID_KEY,
  PENDING_REF_KEY,
  PENDING_ROLE_KEY,
  resolvePostAuthDestination,
  sanitizeReturnTo,
  setPendingAuthState,
  shouldResetBaselineOnOnboardingFinish,
  shouldShowOnboardingCelebration,
  validateOnboardingCompletion,
  validateOnboardingStep,
  type StorageLike,
} from '../../src/lib/authFlow';

function makeStorage(): StorageLike & Record<string, any> {
  const map = new Map<string, string>();
  const api: any = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
      api[k] = String(v);
    },
    removeItem: (k: string) => {
      map.delete(k);
      delete api[k];
    },
  };
  return api;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) =>
  fs.readFileSync(path.resolve(here, '../../src', rel), 'utf8');

test('missing pending_role never defaults to student (cross-device teacher safety)', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  const state = getPendingAuthState('teacher-uid-1', storages);
  assert.equal(state.role, null);
  assert.equal(state.ref, null);
  assert.equal(state.mismatchCleared, false);
});

test('pending role/ref scoped to ownerUid clears on account switch (no cross-user leakage)', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  setPendingAuthState({ role: 'teacher', ref: 'ref-user-a', ownerUid: 'uid-a' }, storages);

  // Same user retains role and referral.
  const sameUser = getPendingAuthState('uid-a', storages);
  assert.equal(sameUser.role, 'teacher');
  assert.equal(sameUser.ref, 'ref-user-a');
  assert.equal(sameUser.mismatchCleared, false);

  // Different user triggers cleanup and sees null.
  const otherUser = getPendingAuthState('uid-b', storages);
  assert.equal(otherUser.role, null);
  assert.equal(otherUser.ref, null);
  assert.equal(otherUser.mismatchCleared, true);
  assert.equal(storages.local.getItem(PENDING_ROLE_KEY), null);
  assert.equal(storages.local.getItem(PENDING_REF_KEY), null);
  assert.equal(storages.local.getItem(PENDING_OWNER_UID_KEY), null);
  assert.equal(storages.session.getItem(PENDING_ROLE_KEY), null);
});

test('clearPendingAuthState removes pending keys from both sessionStorage and localStorage', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  setPendingAuthState({ role: 'teacher', ref: 'inv-1', ownerUid: 'uid-1' }, storages);
  clearPendingAuthState(storages);

  for (const s of [storages.session, storages.local]) {
    assert.equal(s.getItem(PENDING_ROLE_KEY), null);
    assert.equal(s.getItem(PENDING_REF_KEY), null);
    assert.equal(s.getItem(PENDING_OWNER_UID_KEY), null);
  }
});

test('in-flight guard blocks duplicate concurrent bootstrap calls and allows retry after error', async () => {
  const guard = createInFlightGuard();
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((res) => { release = res; });

  const first = guard.run(async () => {
    calls += 1;
    await gate;
    throw new Error('temporary network error');
  });
  const second = await guard.run(async () => {
    calls += 1;
    return 'should-not-run';
  });

  assert.equal(second.executed, false);
  assert.equal(calls, 1);
  release();

  await assert.rejects(first, /temporary network error/);
  assert.equal(guard.isRunning(), false);

  // Retry succeeds once previous run released the guard.
  const retry = await guard.run(async () => {
    calls += 1;
    return 'ok';
  });
  assert.equal(retry.executed, true);
  assert.equal(retry.value, 'ok');
  assert.equal(calls, 2);
});

test('resolvePostAuthDestination handles unverified, new OAuth, claimsLoading, role-less, and teacher routes', () => {
  const unverifiedPassword = {
    email: 'a@example.com',
    emailVerified: false,
    providerData: [{ providerId: 'password' }],
  };
  const verifiedUser = {
    email: 'a@example.com',
    emailVerified: true,
    providerData: [{ providerId: 'password' }],
  };
  const githubUser = {
    email: 'g@example.com',
    emailVerified: false,
    providerData: [{ providerId: 'github.com' }],
  };

  assert.equal(isPasswordAccountUnverified(unverifiedPassword), true);
  assert.equal(isPasswordAccountUnverified(githubUser), false);
  assert.equal(resolvePostAuthDestination({ user: unverifiedPassword, role: null, claimsLoading: true }), '/verify-email');
  assert.equal(resolvePostAuthDestination({ user: verifiedUser, role: null, claimsLoading: false, isNewOAuthUser: true }), '/select-role');
  assert.equal(resolvePostAuthDestination({ user: verifiedUser, role: null, claimsLoading: true }), null);
  assert.equal(resolvePostAuthDestination({ user: verifiedUser, role: null, claimsLoading: false }), '/select-role');
  assert.equal(
    resolvePostAuthDestination({
      user: verifiedUser,
      role: 'teacher',
      claimsLoading: false,
      from: { pathname: '/dashboard', search: '?tab=home' },
    }),
    '/teach',
  );
  assert.equal(
    resolvePostAuthDestination({
      user: verifiedUser,
      role: 'student',
      claimsLoading: false,
      from: { pathname: '/checkout', search: '?plan=pro&billing=yearly', hash: '#summary' },
    }),
    '/checkout?plan=pro&billing=yearly#summary',
  );
});

test('sanitizeReturnTo preserves pathname, query, and hash while blocking open redirects and auth loops', () => {
  assert.equal(
    sanitizeReturnTo({ pathname: '/chat', search: '?prompt=ohm%27s+law', hash: '#latest' }, '/dashboard'),
    '/chat?prompt=ohm%27s+law#latest',
  );
  assert.equal(sanitizeReturnTo('//evil.example/phish', '/dashboard'), '/dashboard');
  assert.equal(sanitizeReturnTo('https://evil.example', '/dashboard'), '/dashboard');
  assert.equal(sanitizeReturnTo('/\\evil.example', '/dashboard'), '/dashboard');
  assert.equal(sanitizeReturnTo({ pathname: '/signin', search: '?next=/x' }, '/dashboard'), '/dashboard');
  assert.equal(sanitizeReturnTo({ pathname: '/verify-email' }, '/dashboard'), '/dashboard');
});

test('onboarding completion and step validation match backend criteria', () => {
  assert.equal(isOnboardingComplete({ isComplete: true }), false);
  assert.equal(isOnboardingComplete({ isComplete: true, goal: '   ' }), false);
  assert.equal(isOnboardingComplete({ isComplete: true, goal: 'NEET' }), true);
  assert.equal(isOnboardingComplete({ isComplete: true, targetExam: 'SSC CGL' }), true);

  assert.ok(validateOnboardingStep('goal', {}));
  assert.equal(validateOnboardingStep('goal', { goal: 'JEE Main' }), null);
  assert.ok(validateOnboardingStep('subjects', { subjects: [] }));
  assert.equal(validateOnboardingStep('subjects', { subjects: ['Physics'] }), null);
  assert.ok(validateOnboardingCompletion({ goal: 'NEET', subjects: [] }));
  assert.equal(validateOnboardingCompletion({ goal: 'NEET', subjects: ['Biology'] }), null);
});

test('baseline reset is blocked whenever profile is unloaded, completed, or in progress', () => {
  assert.equal(shouldResetBaselineOnOnboardingFinish({ profileLoaded: false, savedBaselineCompleted: false, hasInProgressBaseline: false }), false);
  assert.equal(shouldResetBaselineOnOnboardingFinish({ profileLoaded: true, savedBaselineCompleted: true, hasInProgressBaseline: false }), false);
  assert.equal(shouldResetBaselineOnOnboardingFinish({ profileLoaded: true, savedBaselineCompleted: false, hasInProgressBaseline: true }), false);
  assert.equal(shouldResetBaselineOnOnboardingFinish({ profileLoaded: true, savedBaselineCompleted: false, hasInProgressBaseline: false }), true);
});

test('onboarding celebration does not fire on new devices for existing completed users', () => {
  assert.equal(shouldShowOnboardingCelebration({ justOnboarded: false, hasCelebratedLocal: false, hasCelebratedProfile: false }), false);
  assert.equal(shouldShowOnboardingCelebration({ justOnboarded: true, hasCelebratedLocal: true, hasCelebratedProfile: false }), false);
  assert.equal(shouldShowOnboardingCelebration({ justOnboarded: true, hasCelebratedLocal: false, hasCelebratedProfile: true }), false);
  assert.equal(shouldShowOnboardingCelebration({ justOnboarded: true, hasCelebratedLocal: false, hasCelebratedProfile: false }), true);
  assert.equal(shouldShowOnboardingCelebration({ justOnboarded: false, hasCelebratedLocal: true, hasCelebratedProfile: true, manualOverride: true }), true);
});

test('skip state persists per-uid and auth hint + IndexedDB probe behave safely', async () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  markOnboardingSkipped('u1', storages);
  assert.equal(isOnboardingSkipped('u1', storages), true);
  clearOnboardingSkipped('u1', storages);
  assert.equal(isOnboardingSkipped('u1', storages), false);

  markAuthSessionHint(true, storages);
  assert.equal(storages.local.getItem(AUTH_ACTIVE_HINT_KEY), '1');
  assert.equal(hasLocalAuthHint(storages), true);
  markAuthSessionHint(false, storages);
  assert.equal(hasLocalAuthHint(storages), false);

  assert.equal(await hasIndexedDbAuthDatabase({ databases: async () => [{ name: 'firebaseLocalStorageDb' }] }), true);
  assert.equal(await hasIndexedDbAuthDatabase({ databases: async () => [{ name: 'otherDb' }] }), false);
  assert.equal(await hasIndexedDbAuthDatabase({}), false);
});

test('parseAuthActionParams reads mode and oobCode safely', () => {
  assert.deepEqual(parseAuthActionParams('?mode=verifyEmail&oobCode=abc123'), {
    mode: 'verifyEmail',
    oobCode: 'abc123',
  });
  assert.deepEqual(parseAuthActionParams('?mode=resetPassword&oobCode=xyz'), {
    mode: 'resetPassword',
    oobCode: 'xyz',
  });
  assert.deepEqual(parseAuthActionParams(''), { mode: null, oobCode: null });
});

test('static invariants across auth and onboarding pages remain intact', () => {
  const verifySrc = readSrc('pages/VerifyEmail.tsx');
  assert.equal(/\|\|\s*'student'|\?\?\s*'student'/.test(verifySrc), false);
  assert.match(verifySrc, /applyActionCode/);
  assert.match(verifySrc, /clearPendingAuthState/);
  assert.match(verifySrc, /createInFlightGuard/);

  const signupSrc = readSrc('pages/Signup.tsx');
  assert.match(signupSrc, /handlingAuthRef/);
  assert.match(signupSrc, /roleConflictDestination/);
  assert.match(signupSrc, /ownerUid:\s*cred\.user\.uid/);

  const signinSrc = readSrc('pages/Signin.tsx');
  assert.match(signinSrc, /handlingAuthRef/);
  assert.match(signinSrc, /setPersistence/);
  assert.match(signinSrc, /browserLocalPersistence/);
  assert.match(signinSrc, /browserSessionPersistence/);
  assert.match(signinSrc, /confirmPasswordReset/);
  assert.match(signinSrc, /verifyPasswordResetCode/);

  const guardSrc = readSrc('components/auth/ProtectedRoute.tsx');
  assert.match(guardSrc, /if\s*\(!isVerificationFlow\s*&&\s*claimsLoading\)/);
  const roleSetupBlock = guardSrc.match(/roleSetupAllowedPaths\s*=\s*\[([\s\S]*?)\];/)?.[1] ?? '';
  assert.ok(roleSetupBlock.includes('/select-role'));
  assert.equal(roleSetupBlock.includes("'/onboarding'"), false);
  assert.equal(roleSetupBlock.includes("'/teacher/onboarding'"), false);

  const onboardingSrc = readSrc('pages/Onboarding.tsx');
  assert.equal(/resetAssessment/.test(onboardingSrc), false);
  assert.match(onboardingSrc, /step\.key\s*!==\s*'target'/);
  assert.match(onboardingSrc, /profileRef\.current/);
  assert.match(onboardingSrc, /if\s*\(!isOnboardingComplete\(updated\)\)/);

  const baselineSrc = readSrc('pages/BaselineAssessmentEngine.tsx');
  assert.match(baselineSrc, /autoStart:\s*false/);

  const useProfileSrc = readSrc('hooks/api/useProfile.ts');
  assert.match(useProfileSrc, /isOnboardingSkipped/);

  const teacherSrc = readSrc('pages/TeacherOnboarding.tsx');
  assert.equal(/indigo-/.test(teacherSrc), false);

  const welcomeSrc = readSrc('pages/WelcomeBriefing.tsx');
  assert.equal(/indigo-/.test(welcomeSrc), false);
});
