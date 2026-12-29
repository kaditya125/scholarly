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
  bindSessionReferralToNewUser,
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
  redactSensitiveUrl,
  resolvePostAuthDestination,
  sanitizeReturnTo,
  setPendingAuthState,
  shouldResetBaselineOnOnboardingFinish,
  shouldShowOnboardingCelebration,
  stripSensitiveAuthParamsFromSearch,
  TimeoutError,
  validateOnboardingCompletion,
  validateOnboardingStep,
  withTimeout,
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
  // Saves run in order, so an older answer never overwrites a newer one.
  assert.match(onboardingSrc, /queue\.current\.catch\(\(\) => \{\}\)\.then\(\(\) => updateProfile\(/);
  // The page is left only after the server confirms completion.
  assert.match(onboardingSrc, /if\s*\(!isOnboardingComplete\(updated[^)]*\)\)/);

  const baselineSrc = readSrc('pages/BaselineAssessmentEngine.tsx');
  // Opening the page only reads the plan. Questions are prepared when the student presses Start.
  assert.match(baselineSrc, /onStart=\{\(\) => void start\(\)\}/);
  assert.equal(/useEffect\([^\n]*start\(/.test(baselineSrc), false);

  const useProfileSrc = readSrc('hooks/api/useProfile.ts');
  assert.match(useProfileSrc, /isOnboardingSkipped/);

  const teacherSrc = readSrc('pages/TeacherOnboarding.tsx');
  assert.equal(/indigo-/.test(teacherSrc), false);

  const welcomeSrc = readSrc('pages/WelcomeBriefing.tsx');
  assert.equal(/indigo-/.test(welcomeSrc), false);
});

test('legacy pending referral/role without ownerUid cannot leak to a signed-in user on a shared browser', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  // Simulate pre-ownerUid abandoned state left in localStorage.
  storages.local.setItem(PENDING_REF_KEY, 'referrer-uid-a');
  storages.local.setItem(PENDING_ROLE_KEY, 'teacher');

  // Pre-auth /signup ignores unowned localStorage state.
  const preAuth = getPendingAuthState(undefined, storages);
  assert.equal(preAuth.ref, null);
  assert.equal(preAuth.role, null);

  // Signed-in User B clears and rejects legacy unowned state.
  const userB = getPendingAuthState('uid-b', storages);
  assert.equal(userB.ref, null);
  assert.equal(userB.role, null);
  assert.equal(userB.ownerUid, null);
  assert.equal(userB.mismatchCleared, true);
  assert.equal(storages.local.getItem(PENDING_REF_KEY), null);
  assert.equal(storages.local.getItem(PENDING_ROLE_KEY), null);
  assert.equal(storages.local.getItem(PENDING_OWNER_UID_KEY), null);

  // Also test unowned state in sessionStorage when currentUid is known.
  storages.session.setItem(PENDING_REF_KEY, 'referrer-uid-x');
  const userC = getPendingAuthState('uid-c', storages);
  assert.equal(userC.ref, null);
  assert.equal(userC.mismatchCleared, true);
  assert.equal(storages.session.getItem(PENDING_REF_KEY), null);
});

test('setPendingAuthState keeps unowned refs tab-local and clears stale slot keys when binding ownerUid', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  setPendingAuthState({ ref: 'ref-tab-local' }, storages);
  assert.equal(storages.session.getItem(PENDING_REF_KEY), 'ref-tab-local');
  assert.equal(storages.local.getItem(PENDING_REF_KEY), null);
  assert.equal(getPendingAuthState(undefined, storages).ref, 'ref-tab-local');

  // Binding ownerUid without ref must not keep stale unowned ref in localStorage.
  storages.local.setItem(PENDING_REF_KEY, 'stale-ref');
  setPendingAuthState({ role: 'student', ownerUid: 'uid-new' }, storages);
  assert.equal(storages.local.getItem(PENDING_OWNER_UID_KEY), 'uid-new');
  assert.equal(storages.local.getItem(PENDING_REF_KEY), null);
  assert.equal(storages.session.getItem(PENDING_OWNER_UID_KEY), 'uid-new');
  assert.equal(storages.session.getItem(PENDING_REF_KEY), null);

  // Same ownerUid across tabs (session empty, local populated) still reads cleanly.
  storages.session.removeItem(PENDING_OWNER_UID_KEY);
  storages.session.removeItem(PENDING_ROLE_KEY);
  const crossTab = getPendingAuthState('uid-new', storages);
  assert.equal(crossTab.role, 'student');
  assert.equal(crossTab.ownerUid, 'uid-new');
  assert.equal(crossTab.mismatchCleared, false);
});

test('withTimeout resolves fast promises and rejects stalled promises with TimeoutError', async () => {
  const ok = await withTimeout(Promise.resolve('done'), 200);
  assert.equal(ok, 'done');

  await assert.rejects(
    withTimeout(new Promise(() => {}), 25, 'Claims timed out.'),
    (err: unknown) => err instanceof TimeoutError && /Claims timed out/.test(err.message),
  );
});

test('follow-up fixes stay wired across pricing, branded splash, claims error recovery, action codes, and email links', () => {
  const pricingSrc = readSrc('components/landing/PricingSection.tsx');
  assert.match(pricingSrc, /to=\{`\/checkout\?plan=pro&billing=\$\{billing\}`\}/);
  assert.equal(/Claim ₹149\/mo pass/.test(pricingSrc), false);
  assert.match(pricingSrc, /PRO_MONTHLY_INR/);
  assert.match(pricingSrc, /PRO_YEARLY_PER_MONTH_INR/);

  const appSrc = readSrc('App.tsx');
  assert.match(appSrc, /<BrandedLoader/);

  const guardSrc = readSrc('components/auth/ProtectedRoute.tsx');
  assert.match(guardSrc, /<BrandedLoader/);
  assert.match(guardSrc, /claimsError/);
  assert.match(guardSrc, /refreshClaims\(\)/);

  const authCtxSrc = readSrc('lib/AuthContext.tsx');
  assert.match(authCtxSrc, /withTimeout\(/);
  assert.match(authCtxSrc, /CLAIMS_LOAD_TIMEOUT_MS/);
  assert.match(authCtxSrc, /claimsError/);

  const firebaseSrc = readSrc('lib/firebase.ts');
  assert.match(firebaseSrc, /auth\/invalid-action-code/);
  assert.match(firebaseSrc, /auth\/expired-action-code/);
  assert.match(firebaseSrc, /export function buildActionCodeSettings/);

  for (const rel of ['pages/Signup.tsx', 'pages/VerifyEmail.tsx', 'pages/Signin.tsx', 'pages/Profile.tsx', 'pages/Settings.tsx']) {
    assert.match(readSrc(rel), /buildActionCodeSettings\(/);
  }
});

test('Option B prevents /community nginx 403 by skipping /community/social prerender and cleaning stale dist/community', () => {
  const seoRoutesSrc = fs.readFileSync(path.resolve(here, '../../scripts/seo-routes.ts'), 'utf8');
  assert.equal(/path:\s*'\/community\/social'/.test(seoRoutesSrc), false);

  const seoStaticBodySrc = fs.readFileSync(path.resolve(here, '../../scripts/seo-static-body.ts'), 'utf8');
  assert.equal(/'\/community\/social':/.test(seoStaticBodySrc), false);

  const seoPrerenderSrc = fs.readFileSync(path.resolve(here, '../../scripts/seo-prerender.ts'), 'utf8');
  assert.match(seoPrerenderSrc, /rmSync\(join\(DIST,\s*'community'\),\s*\{\s*recursive:\s*true,\s*force:\s*true\s*\}\)/);

  const redeploySrc = fs.readFileSync(path.resolve(here, '../../../backend-firestore/deploy/redeploy.sh'), 'utf8');
  assert.match(redeploySrc, /rm -rf dist-next\/community/);
  assert.match(redeploySrc, /test ! -e dist-next\/community/);
});

test('stripSensitiveAuthParamsFromSearch and redactSensitiveUrl scrub oobCode, apiKey, and continueUrl', () => {
  assert.equal(
    stripSensitiveAuthParamsFromSearch('?mode=resetPassword&oobCode=SECRET123&apiKey=KEY&continueUrl=https%3A%2F%2Fsadhya.app'),
    '?mode=resetPassword',
  );
  assert.equal(
    stripSensitiveAuthParamsFromSearch('?OOBCODE=UPPER&ref=abc'),
    '?ref=abc',
  );
  assert.equal(stripSensitiveAuthParamsFromSearch('?oobCode=ONLY'), '');
  assert.equal(
    redactSensitiveUrl('https://sadhya.app/signin?mode=resetPassword&oobCode=SECRET#top'),
    'https://sadhya.app/signin?mode=resetPassword#top',
  );
  assert.equal(
    redactSensitiveUrl('/verify-email?mode=verifyEmail&oobCode=SECRET&apiKey=K'),
    '/verify-email?mode=verifyEmail',
  );
  assert.equal(redactSensitiveUrl('/pricing?plan=pro&billing=monthly'), '/pricing?plan=pro&billing=monthly');
});

test('bindSessionReferralToNewUser preserves /signup?ref=X across Signin new OAuth account flow without leaking localStorage', () => {
  // Happy path: /signup?ref=X (sessionStorage only) -> /signin -> new Google/GitHub uid -> /select-role.
  const storages = { session: makeStorage(), local: makeStorage() };
  setPendingAuthState({ ref: 'REF_X' }, storages);
  assert.equal(bindSessionReferralToNewUser('new-oauth-uid', storages), 'REF_X');

  const onSelectRole = getPendingAuthState('new-oauth-uid', storages);
  assert.equal(onSelectRole.ref, 'REF_X');
  assert.equal(onSelectRole.ownerUid, 'new-oauth-uid');
  assert.equal(onSelectRole.mismatchCleared, false);

  // Security: must never promote unowned legacy localStorage ref.
  const legacy = { session: makeStorage(), local: makeStorage() };
  legacy.local.setItem(PENDING_REF_KEY, 'LEGACY_SHARED_REF');
  assert.equal(bindSessionReferralToNewUser('new-uid-2', legacy), null);
  assert.equal(getPendingAuthState('new-uid-2', legacy).ref, null);

  // Security: must never steal a session ref already bound to another uid.
  const other = { session: makeStorage(), local: makeStorage() };
  setPendingAuthState({ ref: 'UID_A_REF', ownerUid: 'uid-a' }, other);
  assert.equal(bindSessionReferralToNewUser('uid-b', other), null);
  assert.equal(other.session.getItem(PENDING_REF_KEY), null);
});

test('email verify pending in localStorage survives opening /signup?ref=Y in a new tab', () => {
  const storages = { session: makeStorage(), local: makeStorage() };
  // Tab 1: uid-a completes email signup with role=teacher and ref=REF_1.
  setPendingAuthState({ role: 'teacher', ref: 'REF_1', ownerUid: 'uid-a' }, storages);
  // Tab 2 starts with empty sessionStorage and opens /signup?ref=REF_2 (unowned tab-local ref).
  storages.session.removeItem(PENDING_OWNER_UID_KEY);
  storages.session.removeItem(PENDING_ROLE_KEY);
  storages.session.removeItem(PENDING_REF_KEY);
  setPendingAuthState({ ref: 'REF_2' }, storages);

  // Tab 2 redirects to /verify-email and reads pending state for uid-a:
  // unowned session slot (REF_2) must be cleared, while valid local slot (teacher + REF_1) survives.
  const state = getPendingAuthState('uid-a', storages);
  assert.equal(state.role, 'teacher');
  assert.equal(state.ref, 'REF_1');
  assert.equal(state.ownerUid, 'uid-a');
  assert.equal(state.mismatchCleared, false);
  assert.equal(storages.session.getItem(PENDING_REF_KEY), null);
  assert.equal(storages.local.getItem(PENDING_REF_KEY), 'REF_1');
});

test('analytics redaction, oobCode URL stripping, and Signin referral binding invariants stay wired', () => {
  const analyticsSrc = readSrc('lib/analytics.ts');
  assert.match(analyticsSrc, /redactSensitiveUrl\(path\)/);
  assert.match(analyticsSrc, /redactSensitiveUrl\(window\.location\.href\)/);
  assert.match(analyticsSrc, /cancelIdleCallback\(id\)/);

  const signinSrc = readSrc('pages/Signin.tsx');
  assert.match(signinSrc, /const \[resetOobCode,\s*setResetOobCode\] = useState/);
  assert.match(signinSrc, /stripSensitiveAuthParamsFromSearch\(location\.search\)/);
  assert.match(signinSrc, /window\.history\.replaceState/);
  assert.match(signinSrc, /setResetOobCode\(null\)/);
  assert.match(signinSrc, /bindSessionReferralToNewUser\(result\.user\.uid\)/);

  const verifySrc = readSrc('pages/VerifyEmail.tsx');
  assert.match(verifySrc, /const \[verifyOobCode,\s*setVerifyOobCode\] = useState/);
  assert.match(verifySrc, /stripSensitiveAuthParamsFromSearch\(location\.search\)/);
  assert.match(verifySrc, /window\.history\.replaceState/);

  const signupSrc = readSrc('pages/Signup.tsx');
  assert.match(signupSrc, /if\s*\(!authLoading\s*&&\s*!user\s*&&\s*refFromUrl\)/);
});
