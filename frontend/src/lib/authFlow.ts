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
 * Without an `ownerUid`, state stays tab-local (`sessionStorage` only) so an
 * abandoned signup URL on a shared computer never persists across sessions.
 */
export function setPendingAuthState(
  input: { role?: ProductRole | null; ref?: string | null; ownerUid?: string | null },
  storages = getBrowserStorages(),
): void {
  const normalizedOwner =
    typeof input.ownerUid === 'string' && input.ownerUid.trim().length > 0
      ? input.ownerUid.trim()
      : null;
  const targets = normalizedOwner ? [storages.session, storages.local] : [storages.session];

  for (const s of targets) {
    if (normalizedOwner) {
      const existingOwner = safeGet(s, PENDING_OWNER_UID_KEY);
      if (existingOwner !== normalizedOwner) {
        safeRemove(s, PENDING_ROLE_KEY);
        safeRemove(s, PENDING_REF_KEY);
      }
      safeSet(s, PENDING_OWNER_UID_KEY, normalizedOwner);
    }
    if (input.role === 'student' || input.role === 'teacher') {
      safeSet(s, PENDING_ROLE_KEY, input.role);
    }
    if (typeof input.ref === 'string' && input.ref.trim().length > 0) {
      safeSet(s, PENDING_REF_KEY, input.ref.trim());
    }
  }
}

export interface PendingAuthState {
  role: ProductRole | null;
  ref: string | null;
  ownerUid: string | null;
  mismatchCleared: boolean;
}

function clearPendingSlot(storage: StorageLike | null): void {
  safeRemove(storage, PENDING_ROLE_KEY);
  safeRemove(storage, PENDING_REF_KEY);
  safeRemove(storage, PENDING_OWNER_UID_KEY);
}

/**
 * Reads pending signup role/referral WITHOUT ever defaulting missing role to 'student'.
 *
 * When `currentUid` is supplied, each populated storage slot is validated independently:
 * any slot with missing (legacy/unowned) or mismatched `pending_owner_uid` is cleared
 * WITHOUT wiping a different slot that legitimately belongs to `currentUid` (e.g. Tab 2
 * opening `/signup?ref=Y` while Tab 1 already has an owner-scoped email verification
 * pending in `localStorage`).
 *
 * When `currentUid` is omitted (pre-auth `/signup`), reads only tab-local `sessionStorage`
 * so abandoned unowned `localStorage` entries never carry across sessions.
 */
export function getPendingAuthState(
  currentUid?: string | null,
  storages = getBrowserStorages(),
): PendingAuthState {
  const readSlot = (s: StorageLike | null) => {
    const rawOwner = safeGet(s, PENDING_OWNER_UID_KEY);
    const ownerUid = rawOwner && rawOwner.trim().length > 0 ? rawOwner.trim() : null;
    const rawRole = safeGet(s, PENDING_ROLE_KEY);
    const rawRef = safeGet(s, PENDING_REF_KEY);
    const ref = rawRef && rawRef.trim().length > 0 ? rawRef.trim() : null;
    const hasAny = Boolean(ownerUid || rawRole || ref);
    return { ownerUid, role: parseProductRole(rawRole), ref, hasAny };
  };

  const sessionSlot = readSlot(storages.session);
  const localSlot = readSlot(storages.local);

  if (currentUid) {
    let clearedInvalid = false;
    const sessionValid = sessionSlot.hasAny && sessionSlot.ownerUid === currentUid;
    const localValid = localSlot.hasAny && localSlot.ownerUid === currentUid;

    if (sessionSlot.hasAny && !sessionValid) {
      clearPendingSlot(storages.session);
      clearedInvalid = true;
    }
    if (localSlot.hasAny && !localValid) {
      clearPendingSlot(storages.local);
      clearedInvalid = true;
    }

    if (!sessionValid && !localValid) {
      return { role: null, ref: null, ownerUid: null, mismatchCleared: clearedInvalid };
    }

    const role = (sessionValid ? sessionSlot.role : null) ?? (localValid ? localSlot.role : null) ?? null;
    const ref = (sessionValid ? sessionSlot.ref : null) ?? (localValid ? localSlot.ref : null) ?? null;
    return { role, ref, ownerUid: currentUid, mismatchCleared: false };
  }

  return {
    role: sessionSlot.role,
    ref: sessionSlot.ref,
    ownerUid: sessionSlot.ownerUid,
    mismatchCleared: false,
  };
}

/**
 * Binds a tab-local pre-auth referral code (captured on `/signup?ref=...` in
 * `sessionStorage`) to a newly created OAuth account's uid before navigating to
 * `/select-role`. Never promotes unowned `localStorage` entries.
 */
export function bindSessionReferralToNewUser(
  newUid: string | null | undefined,
  storages = getBrowserStorages(),
): string | null {
  const uid = typeof newUid === 'string' ? newUid.trim() : '';
  if (!uid) return null;
  const sessionPending = getPendingAuthState(undefined, storages);
  if (!sessionPending.ref) return null;
  if (sessionPending.ownerUid && sessionPending.ownerUid !== uid) {
    clearPendingSlot(storages.session);
    return null;
  }
  setPendingAuthState({ ref: sessionPending.ref, ownerUid: uid }, storages);
  return sessionPending.ref;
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

export const CLAIMS_LOAD_TIMEOUT_MS = 10_000;

export class TimeoutError extends Error {
  constructor(message = 'Request timed out.') {
    super(message);
    this.name = 'TimeoutError';
  }
}

/**
 * Bounds an async operation so callers never hang on an indefinite spinner when a token
 * refresh or network call stalls. Always clears its timer on settlement.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message = 'Request timed out.',
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

const SENSITIVE_AUTH_QUERY_PARAMS = new Set(['oobcode', 'apikey', 'continueurl']);

/**
 * Strips one-time Firebase action secrets (`oobCode`, `apiKey`, `continueUrl`,
 * case-insensitive) from a URL search string while preserving non-sensitive params.
 */
export function stripSensitiveAuthParamsFromSearch(search: string): string {
  if (!search) return '';
  const hasLeadingQ = search.startsWith('?');
  const params = new URLSearchParams(hasLeadingQ ? search.slice(1) : search);
  let mutated = false;
  for (const key of Array.from(params.keys())) {
    if (SENSITIVE_AUTH_QUERY_PARAMS.has(key.toLowerCase())) {
      params.delete(key);
      mutated = true;
    }
  }
  if (!mutated) return search;
  const next = params.toString();
  return next ? `?${next}` : '';
}

/**
 * Removes sensitive Firebase action query params from either an absolute URL or a
 * relative path+search+hash before sending URLs to analytics providers.
 */
export function redactSensitiveUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  try {
    const isAbsolute = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl);
    const parsed = new URL(rawUrl, 'https://sadhya.invalid');
    const cleanSearch = stripSensitiveAuthParamsFromSearch(parsed.search);
    if (isAbsolute) {
      return `${parsed.origin}${parsed.pathname}${cleanSearch}${parsed.hash}`;
    }
    return `${parsed.pathname}${cleanSearch}${parsed.hash}`;
  } catch {
    return rawUrl;
  }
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
