import type { LearningProfile } from './onboardingOptions';

export type ProductRole = 'student' | 'teacher';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PENDING_ROLE_KEY = 'pending_role';
export const PENDING_REF_KEY = 'pending_ref';
export const PENDING_OWNER_UID_KEY = 'pending_owner_uid';
export const AUTH_ACTIVE_HINT_KEY = 'sadhya_auth_active';
export const ONBOARDING_COMPLETED_KEY = 'onboarding_completed';
export const ONBOARDING_SKIPPED_LEGACY_KEY = 'onboarding_skipped';

export function onboardingSkippedKey(uid?: string | null): string {
  return uid ? `sadhya_onboarding_skipped_${uid}` : ONBOARDING_SKIPPED_LEGACY_KEY;
}

export function celebrationKey(uid: string): string {
  return `sadhya_celebrated_${uid}`;
}

export function getBrowserStorages(): {
  session: StorageLike | null;
  local: StorageLike | null;
} {
  if (typeof window === 'undefined') return { session: null, local: null };
  let session: StorageLike | null = null;
  let local: StorageLike | null = null;
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  return { session, local };
}

function safeGet(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: StorageLike | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Storage full or disabled — ignore gracefully.
  }
}

function safeRemove(storage: StorageLike | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors.
  }
}

export function parseProductRole(value: unknown): ProductRole | null {
  return value === 'student' || value === 'teacher' ? value : null;
}

/**
 * Persist pending signup role and/or referral code across redirects and tabs.
 * Scoped with `ownerUid` once a Firebase user exists so switching accounts on the
 * same browser never leaks User A's pending role/referral into User B's bootstrap.
 */
export function setPendingAuthState(
  input: { role?: ProductRole | null; ref?: string | null; ownerUid?: string | null },
  storages = getBrowserStorages(),
): void {
  const targets = [storages.session, storages.local];
  for (const s of targets) {
    if (input.role === 'student' || input.role === 'teacher') {
      safeSet(s, PENDING_ROLE_KEY, input.role);
    }
    if (typeof input.ref === 'string' && input.ref.trim().length > 0) {
      safeSet(s, PENDING_REF_KEY, input.ref.trim());
    }
    if (typeof input.ownerUid === 'string' && input.ownerUid.trim().length > 0) {
      safeSet(s, PENDING_OWNER_UID_KEY, input.ownerUid.trim());
    }
  }
}

export interface PendingAuthState {
  role: ProductRole | null;
  ref: string | null;
  ownerUid: string | null;
  mismatchCleared: boolean;
}

/**
 * Reads pending signup role/referral WITHOUT ever defaulting missing role to 'student'.
 * If `currentUid` is supplied and differs from `pending_owner_uid`, clears the stale
 * pending state belonging to the previous account and returns null values.
 */
export function getPendingAuthState(
  currentUid?: string | null,
  storages = getBrowserStorages(),
): PendingAuthState {
  const ownerUid =
    safeGet(storages.session, PENDING_OWNER_UID_KEY) ||
    safeGet(storages.local, PENDING_OWNER_UID_KEY);

  if (currentUid && ownerUid && ownerUid !== currentUid) {
    clearPendingAuthState(storages);
    return { role: null, ref: null, ownerUid: null, mismatchCleared: true };
  }

  const rawRole =
    safeGet(storages.session, PENDING_ROLE_KEY) ||
    safeGet(storages.local, PENDING_ROLE_KEY);
  const rawRef =
    safeGet(storages.session, PENDING_REF_KEY) ||
    safeGet(storages.local, PENDING_REF_KEY);

  return {
    role: parseProductRole(rawRole),
    ref: rawRef && rawRef.trim().length > 0 ? rawRef.trim() : null,
    ownerUid,
    mismatchCleared: false,
  };
}

/**
 * Deterministically clears pending role/referral/owner state from BOTH
 * sessionStorage and localStorage (e.g. sign-out, account switch, or after
 * successful bootstrap).
 */
export function clearPendingAuthState(storages = getBrowserStorages()): void {
  for (const s of [storages.session, storages.local]) {
    safeRemove(s, PENDING_ROLE_KEY);
    safeRemove(s, PENDING_REF_KEY);
    safeRemove(s, PENDING_OWNER_UID_KEY);
  }
}

export function clearTransientOnboardingFlags(
  uid?: string | null,
  storages = getBrowserStorages(),
): void {
  safeRemove(storages.session, ONBOARDING_COMPLETED_KEY);
  safeRemove(storages.session, ONBOARDING_SKIPPED_LEGACY_KEY);
  if (uid) {
    safeRemove(storages.local, onboardingSkippedKey(uid));
  }
}

export function markOnboardingSkipped(
  uid?: string | null,
  storages = getBrowserStorages(),
): void {
  safeSet(storages.session, ONBOARDING_SKIPPED_LEGACY_KEY, 'true');
  if (uid) {
    safeSet(storages.local, onboardingSkippedKey(uid), 'true');
  }
}

export function isOnboardingSkipped(
  uid?: string | null,
  storages = getBrowserStorages(),
): boolean {
  if (uid && safeGet(storages.local, onboardingSkippedKey(uid)) === 'true') return true;
  return safeGet(storages.session, ONBOARDING_SKIPPED_LEGACY_KEY) === 'true';
}

export function clearOnboardingSkipped(
  uid?: string | null,
  storages = getBrowserStorages(),
): void {
  safeRemove(storages.session, ONBOARDING_SKIPPED_LEGACY_KEY);
  if (uid) safeRemove(storages.local, onboardingSkippedKey(uid));
}

export function markAuthSessionHint(active: boolean, storages = getBrowserStorages()): void {
  if (active) {
    safeSet(storages.local, AUTH_ACTIVE_HINT_KEY, '1');
  } else {
    safeRemove(storages.local, AUTH_ACTIVE_HINT_KEY);
  }
}

export function hasLocalAuthHint(storages = getBrowserStorages()): boolean {
  const local = storages.local;
  if (!local) return false;
  if (safeGet(local, AUTH_ACTIVE_HINT_KEY) === '1') return true;
  try {
    const anyLocal = local as unknown as Record<string, unknown>;
    for (const k of Object.keys(anyLocal)) {
      if (k.startsWith('firebase:authUser:')) return true;
    }
  } catch {
    // Ignore enumeration errors.
  }
  return false;
}

/**
 * Checks whether Firebase's default IndexedDB auth database exists.
 * Falls back cleanly to `false` when `indexedDB.databases` is unavailable.
 */
export async function hasIndexedDbAuthDatabase(
  idb: { databases?: () => Promise<Array<{ name?: string }>> } | undefined =
    typeof indexedDB !== 'undefined' ? (indexedDB as any) : undefined,
): Promise<boolean> {
  if (!idb || typeof idb.databases !== 'function') return false;
  try {
    const dbs = await idb.databases();
    return Array.isArray(dbs) && dbs.some((d) => d?.name === 'firebaseLocalStorageDb');
  } catch {
    return false;
  }
}

/**
 * Prevents duplicate concurrent execution of an async action (e.g. account bootstrap).
 */
export function createInFlightGuard() {
  let active = false;
  return {
    isRunning(): boolean {
      return active;
    },
    async run<T>(fn: () => Promise<T>): Promise<{ executed: boolean; value?: T }> {
      if (active) return { executed: false };
      active = true;
      try {
        const value = await fn();
        return { executed: true, value };
      } finally {
        active = false;
      }
    },
  };
}

export interface LocationLike {
  pathname?: string;
  search?: string;
  hash?: string;
}

const AUTH_LOOP_PREFIXES = ['/signin', '/login', '/signup', '/register', '/verify-email'];

/**
 * Builds a safe internal return URL preserving pathname + search + hash.
 * Rejects external URLs, protocol-relative URLs, and auth-page loops.
 */
export function sanitizeReturnTo(from: unknown, fallback: string): string {
  let candidate = '';
  if (typeof from === 'string') {
    candidate = from;
  } else if (from && typeof from === 'object') {
    const loc = from as LocationLike;
    if (typeof loc.pathname === 'string') {
      candidate = `${loc.pathname}${typeof loc.search === 'string' ? loc.search : ''}${typeof loc.hash === 'string' ? loc.hash : ''}`;
    }
  }

  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback;
  }

  const pathname = candidate.split('?')[0].split('#')[0];
  if (AUTH_LOOP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return fallback;
  }

  return candidate;
}

export function isPasswordAccountUnverified(user: {
  email?: string | null;
  emailVerified?: boolean;
  providerData?: Array<{ providerId?: string }>;
} | null | undefined): boolean {
  if (!user || user.emailVerified) return false;
  const providers = user.providerData ?? [];
  const isGoogle = providers.some((p) => p.providerId === 'google.com');
  const isGithub = providers.some((p) => p.providerId === 'github.com');
  const isPassword = providers.some((p) => p.providerId === 'password') || (providers.length === 0 && !!user.email);
  return isPassword && !isGoogle && !isGithub;
}

export interface PostAuthRouteInput {
  user: {
    email?: string | null;
    emailVerified?: boolean;
    providerData?: Array<{ providerId?: string }>;
  } | null;
  role: ProductRole | null;
  claimsLoading: boolean;
  isNewOAuthUser?: boolean;
  from?: unknown;
}

/**
 * Single deterministic destination resolver for Signup, Signin, and post-auth redirects.
 * Returns `null` while `claimsLoading` is true so callers wait instead of flashing wrong routes.
 */
export function resolvePostAuthDestination(input: PostAuthRouteInput): string | null {
  if (!input.user) return '/signin';
  if (isPasswordAccountUnverified(input.user)) return '/verify-email';
  if (input.isNewOAuthUser) return '/select-role';
  if (input.claimsLoading) return null;
  if (!input.role) return '/select-role';

  const fallback = input.role === 'teacher' ? '/teach' : '/dashboard';
  const target = sanitizeReturnTo(input.from, fallback);

  if (input.role === 'teacher' && (target === '/dashboard' || target.startsWith('/dashboard?') || target.startsWith('/baseline-assessment') || target.startsWith('/welcome'))) {
    return '/teach';
  }
  return target;
}

/**
 * Mirrors backend `userProfile.service.ts` completion criteria so frontend and backend
 * never disagree on whether onboarding is complete.
 */
export function isOnboardingComplete(profile?: Partial<LearningProfile> | null): boolean {
  if (!profile?.isComplete) return false;
  const primaryGoal = (profile.goal || profile.targetExam || '').trim();
  return primaryGoal.length > 0;
}

export function validateOnboardingStep(
  stepKey: string,
  profile: Partial<LearningProfile>,
): string | null {
  if (stepKey === 'goal') {
    if (!((profile.goal || profile.targetExam || '').trim())) {
      return 'Please pick what you are preparing for before continuing.';
    }
  }
  if (stepKey === 'subjects') {
    if (!Array.isArray(profile.subjects) || profile.subjects.length === 0) {
      return 'Select at least one subject so we can personalize your study plan.';
    }
  }
  return null;
}

export function validateOnboardingCompletion(profile: Partial<LearningProfile>): string | null {
  if (!((profile.goal || profile.targetExam || '').trim())) {
    return 'Please select your primary exam or goal before finishing setup.';
  }
  if (!Array.isArray(profile.subjects) || profile.subjects.length === 0) {
    return 'Please select at least one subject before finishing setup.';
  }
  return null;
}

/**
 * Baseline assessment must NEVER be reset while profile loading is incomplete or when
 * an assessment is already completed or in progress.
 */
export function shouldResetBaselineOnOnboardingFinish(input: {
  profileLoaded: boolean;
  savedBaselineCompleted: boolean;
  hasInProgressBaseline: boolean;
}): boolean {
  return (
    input.profileLoaded &&
    !input.savedBaselineCompleted &&
    !input.hasInProgressBaseline
  );
}

/**
 * Celebration confetti only fires immediately after the student actually finishes onboarding
 * in this flow — never for returning users signing in on a new browser/device.
 */
export function shouldShowOnboardingCelebration(input: {
  justOnboarded: boolean;
  hasCelebratedLocal: boolean;
  hasCelebratedProfile: boolean;
  manualOverride?: boolean;
}): boolean {
  if (input.manualOverride) return true;
  if (input.hasCelebratedLocal || input.hasCelebratedProfile) return false;
  return input.justOnboarded;
}

export function parseAuthActionParams(search: string): {
  mode: string | null;
  oobCode: string | null;
} {
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  const oobCode = params.get('oobCode');
  return {
    mode: mode && mode.trim() ? mode.trim() : null,
    oobCode: oobCode && oobCode.trim() ? oobCode.trim() : null,
  };
}
