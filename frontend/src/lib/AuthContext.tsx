import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, auth, signOut } from '../lib/firebase';
import { sharedTalk } from './companion/talk';
import type { User } from 'firebase/auth';
import {
  CLAIMS_LOAD_TIMEOUT_MS,
  clearPendingAuthState,
  clearTransientOnboardingFlags,
  hasIndexedDbAuthDatabase,
  hasLocalAuthHint,
  markAuthSessionHint,
  TimeoutError,
  withTimeout,
} from './authFlow';

/** Product roles, mirroring backend src/types/roles.ts. */
export type ProductRole = 'student' | 'teacher';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  refreshUser: () => void;

  // ── Role foundation (Phase 1) ───────────────────────────────────────────────
  /**
   * Product role from the Firebase ID token's custom claims, or null when the account has
   * none yet (every account created before Phase 1 is in this state).
   *
   * READ-ONLY and for UI purposes only. Every authorization decision is made server-side
   * from the verified token — a role read here can be tampered with in devtools and grants
   * nothing on its own.
   */
  role: ProductRole | null;
  /** Administrative role claim, if any. Same read-only caveat as `role`. */
  adminRole: string | null;
  /** True until the first claim read resolves, so consumers can avoid flashing wrong UI. */
  claimsLoading: boolean;
  /** Friendly error message when reading custom claims failed or timed out. */
  claimsError: string | null;
  /**
   * Re-reads claims, forcing a token refresh. Custom claims only appear in a newly minted
   * ID token, so this MUST be called after the bootstrap endpoint assigns a role —
   * otherwise the app keeps seeing the account as role-less until the token expires.
   */
  refreshClaims: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: async () => {},
  refreshUser: () => {},
  role: null,
  adminRole: null,
  claimsLoading: true,
  claimsError: null,
  refreshClaims: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<ProductRole | null>(null);
  const [adminRole, setAdminRole] = useState<string | null>(null);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [claimsError, setClaimsError] = useState<string | null>(null);
  const claimsReqIdRef = useRef(0);

  /** Reads custom claims off the ID token with a timeout. `force` mints a fresh token. */
  const readClaims = useCallback(async (u: User | null, force = false) => {
    const reqId = ++claimsReqIdRef.current;
    if (!u) {
      setRole(null);
      setAdminRole(null);
      setClaimsError(null);
      setClaimsLoading(false);
      return;
    }
    setClaimsError(null);
    try {
      const res = await withTimeout(
        u.getIdTokenResult(force),
        CLAIMS_LOAD_TIMEOUT_MS,
        'Timed out while loading your account permissions.',
      );
      if (reqId !== claimsReqIdRef.current) return;
      const productRole = res.claims?.productRole;
      setRole(productRole === 'student' || productRole === 'teacher' ? productRole : null);
      setAdminRole(typeof res.claims?.role === 'string' ? res.claims.role : null);
      setClaimsError(null);
    } catch (err) {
      if (reqId !== claimsReqIdRef.current) return;
      setRole(null);
      setAdminRole(null);
      setClaimsError(
        err instanceof TimeoutError
          ? 'Taking longer than expected to verify your account.'
          : 'Could not verify your account permissions.',
      );
    } finally {
      if (reqId === claimsReqIdRef.current) {
        setClaimsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let isCancelled = false;

    const initAuth = () => {
      if (isCancelled || unsubscribe) return;
      unsubscribe = onAuthStateChanged(auth, (u) => {
        markAuthSessionHint(Boolean(u));
        setUser(u);
        setLoading(false);
        setClaimsLoading(true);
        void readClaims(u);
      });
    };

    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const isPublicRoute =
      pathname === '/' ||
      pathname.startsWith('/about') ||
      pathname.startsWith('/team') ||
      pathname.startsWith('/pricing') ||
      pathname.startsWith('/how-it-works') ||
      pathname.startsWith('/legal') ||
      pathname.startsWith('/terms') ||
      pathname.startsWith('/privacy');

    // If browser holds either our local hint or Firebase's IndexedDB auth database,
    // initialize immediately so signed-in users never see logged-out UI for 5 seconds.
    const hasCachedAuth = hasLocalAuthHint();

    if (isPublicRoute && !hasCachedAuth && typeof window !== 'undefined') {
      const onInteraction = () => {
        initAuth();
        window.removeEventListener('pointerdown', onInteraction);
        window.removeEventListener('keydown', onInteraction);
        window.removeEventListener('scroll', onInteraction);
        window.removeEventListener('touchstart', onInteraction);
      };
      window.addEventListener('pointerdown', onInteraction, { passive: true, once: true });
      window.addEventListener('keydown', onInteraction, { passive: true, once: true });
      window.addEventListener('scroll', onInteraction, { passive: true, once: true });
      window.addEventListener('touchstart', onInteraction, { passive: true, once: true });

      void hasIndexedDbAuthDatabase().then((hasIdb) => {
        if (hasIdb && !isCancelled) {
          initAuth();
        }
      });

      const timer = setTimeout(initAuth, 5000);

      return () => {
        isCancelled = true;
        clearTimeout(timer);
        window.removeEventListener('pointerdown', onInteraction);
        window.removeEventListener('keydown', onInteraction);
        window.removeEventListener('scroll', onInteraction);
        window.removeEventListener('touchstart', onInteraction);
        if (unsubscribe) unsubscribe();
      };
    } else {
      initAuth();
      return () => {
        isCancelled = true;
        if (unsubscribe) unsubscribe();
      };
    }
  }, [readClaims]);

  const logout = async () => {
    const uid = auth.currentUser?.uid;
    clearPendingAuthState();
    clearTransientOnboardingFlags(uid);
    sharedTalk.clearOthers(undefined);
    markAuthSessionHint(false);
    await signOut(auth);
  };

  const refreshUser = () => {
    // Force a state update with a new reference to the user object
    if (auth.currentUser) {
      setUser({ ...auth.currentUser } as User);
    }
  };

  const refreshClaims = useCallback(async () => {
    setClaimsLoading(true);
    await readClaims(auth.currentUser, true);
  }, [readClaims]);

  return (
    <AuthContext.Provider
      value={{ user, loading, logout, refreshUser, role, adminRole, claimsLoading, claimsError, refreshClaims }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
