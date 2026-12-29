import { useFormSignal } from '../hooks/companion/useFormSignal';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Github } from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import {
  auth,
  googleProvider,
  githubProvider,
  signInWithPopup,
  getAdditionalUserInfo,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  verifyPasswordResetCode,
  confirmPasswordReset,
  authErrorMessage,
  buildActionCodeSettings,
} from '../lib/firebase';
import { api } from '../lib/api/client';
import {
  bindSessionReferralToNewUser,
  isPasswordAccountUnverified,
  parseAuthActionParams,
  resolvePostAuthDestination,
  sanitizeReturnTo,
  stripSensitiveAuthParamsFromSearch,
} from '../lib/authFlow';
import {
  AuthShell,
  Field,
  SubmitButton,
  ProviderButton,
  GoogleMark,
  AuthError,
  FlourishLink,
} from '../components/auth/AuthShell';
import { Underline } from '../components/landing/Annotate';
import { useSeo } from '../lib/useSeo';
import { SITE } from '../lib/siteConfig';

export default function Signin() {
  useSeo({
    title: `Sign in — ${SITE.name}`,
    description: 'Sign in to your Sadhya account to continue preparing for NEET, JEE, UPSC, SSC, and board exams.',
    url: `${SITE.url}/signin`,
  });
  const navigate = useNavigate();
  const location = useLocation() as any;
  const [searchParams] = useSearchParams();
  const { user, role, loading: authLoading, claimsLoading, refreshClaims } = useAuth();
  const handlingAuthRef = useRef(false);

  // Capture resetPassword oobCode in state once so stripping it from the URL
  // (preventing leaks via analytics/Referrer/history) never closes the reset form.
  const [resetOobCode, setResetOobCode] = useState<string | null>(() => {
    const parsed = parseAuthActionParams(location.search);
    return parsed.mode === 'resetPassword' ? parsed.oobCode : null;
  });
  const isResetCodeMode = Boolean(resetOobCode);

  // Full destination preserving pathname + query string + hash (safe relative path only).
  const fallbackRoute = role === 'teacher' ? '/teach' : '/dashboard';
  const returnTo = sanitizeReturnTo(location.state?.from, fallbackRoute);

  useEffect(() => {
    if (isResetCodeMode) return;
    if (authLoading || !user || handlingAuthRef.current) return;
    const dest = resolvePostAuthDestination({
      user,
      role,
      claimsLoading,
      from: location.state?.from,
    });
    if (dest) {
      navigate(dest, { replace: true });
    }
  }, [user, role, authLoading, claimsLoading, navigate, location.state?.from, isResetCodeMode]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useFormSignal(error);
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'github' | 'reset' | 'confirm-reset'>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Firebase action-code password reset state (?mode=resetPassword&oobCode=...)
  const [resetEmail, setResetEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetChecking, setResetChecking] = useState(isResetCodeMode);

  // Sync any newly navigated resetPassword oobCode into state and strip sensitive
  // action query params from both window.location and router location immediately.
  useEffect(() => {
    const parsed = parseAuthActionParams(location.search);
    if (parsed.mode === 'resetPassword' && parsed.oobCode && parsed.oobCode !== resetOobCode) {
      setResetOobCode(parsed.oobCode);
    }
    const cleanSearch = stripSensitiveAuthParamsFromSearch(location.search);
    if (cleanSearch !== location.search) {
      const cleanUrl = `${location.pathname}${cleanSearch}${location.hash}`;
      if (typeof window !== 'undefined') {
        window.history.replaceState(window.history.state, '', cleanUrl);
      }
      navigate(cleanUrl, { replace: true, state: location.state });
    }
  }, [location.pathname, location.search, location.hash, location.state, navigate, resetOobCode]);

  useEffect(() => {
    if (!resetOobCode) return;
    let alive = true;
    setResetChecking(true);
    setError(null);
    verifyPasswordResetCode(auth, resetOobCode)
      .then((verifiedEmail) => {
        if (!alive) return;
        setResetEmail(verifiedEmail);
        setEmail(verifiedEmail);
      })
      .catch((err) => {
        if (!alive) return;
        setError(authErrorMessage(err));
      })
      .finally(() => {
        if (alive) setResetChecking(false);
      });
    return () => { alive = false; };
  }, [resetOobCode]);

  const applyPersistence = async () => {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOobCode) return;
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError(null);
    setBusy('confirm-reset');
    try {
      await confirmPasswordReset(auth, resetOobCode, newPassword);
      setNotice('Password updated! You can now sign in with your new password.');
      setNewPassword('');
      setResetEmail(null);
      setResetOobCode(null);
      navigate('/signin', { replace: true });
    } catch (err: any) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password to continue.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy('email');
    handlingAuthRef.current = true;
    try {
      await applyPersistence();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (isPasswordAccountUnverified(cred.user)) {
        handlingAuthRef.current = false;
        navigate('/verify-email', { replace: true, state: { email: email.trim() } });
        return;
      }
      await refreshClaims().catch(() => {});
      const tokenRes = await cred.user.getIdTokenResult().catch(() => null);
      const claimRole = tokenRes?.claims?.productRole === 'teacher' || tokenRes?.claims?.productRole === 'student'
        ? tokenRes.claims.productRole
        : null;
      const dest = resolvePostAuthDestination({
        user: cred.user,
        role: claimRole,
        claimsLoading: false,
        from: location.state?.from,
      }) || returnTo;
      handlingAuthRef.current = false;
      navigate(dest, { replace: true });
    } catch (err: any) {
      handlingAuthRef.current = false;
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleProvider = async (which: 'google' | 'github') => {
    setError(null);
    setNotice(null);
    setBusy(which);
    handlingAuthRef.current = true;
    try {
      await applyPersistence();
      const result = await signInWithPopup(auth, which === 'google' ? googleProvider : githubProvider);
      const isNewAccount = getAdditionalUserInfo(result)?.isNewUser ?? false;
      if (isNewAccount) {
        // Bind any tab-local referral from /signup?ref=... to this new uid before /select-role
        // reads pending state with uid scoping (otherwise unowned ref would be cleared).
        bindSessionReferralToNewUser(result.user.uid);
        handlingAuthRef.current = false;
        navigate('/select-role', { replace: true, state: location.state });
        return;
      }
      await refreshClaims().catch(() => {});
      const tokenRes = await result.user.getIdTokenResult().catch(() => null);
      const claimRole = tokenRes?.claims?.productRole === 'teacher' || tokenRes?.claims?.productRole === 'student'
        ? tokenRes.claims.productRole
        : null;
      const dest = resolvePostAuthDestination({
        user: result.user,
        role: claimRole,
        claimsLoading: false,
        isNewOAuthUser: false,
        from: location.state?.from,
      }) || returnTo;
      handlingAuthRef.current = false;
      navigate(dest, { replace: true });
    } catch (err: any) {
      handlingAuthRef.current = false;
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      setError('Enter your email address first, then choose “Forgot password”.');
      return;
    }
    setError(null);
    setBusy('reset');
    try {
      try {
        const { data } = await api.post('/auth/send-password-reset', { email: email.trim() });
        setNotice(data.message || `Password reset link sent to ${email.trim()}.`);
      } catch {
        await sendPasswordResetEmail(auth, email.trim(), buildActionCodeSettings('/signin'));
        setNotice(`Password reset link sent to ${email.trim()}.`);
      }
    } catch (err: any) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (isResetCodeMode) {
    return (
      <AuthShell
        title={<>Set a new <Underline>password</Underline></>}
        subtitle={resetEmail ? `Resetting password for ${resetEmail}` : 'Validating your reset link…'}
        footer={
          <button
            type="button"
            onClick={() => {
              setResetOobCode(null);
              setResetEmail(null);
              setError(null);
              navigate('/signin', { replace: true });
            }}
            className="font-medium text-[#6b801f] dark:text-[#c8e558] hover:underline underline-offset-2 cursor-pointer"
          >
            Back to sign in
          </button>
        }
      >
        <AuthError message={error} />
        {resetChecking ? (
          <p className="text-[13.5px] text-slate-500 dark:text-gray-400">Checking reset link…</p>
        ) : resetEmail ? (
          <form onSubmit={handleConfirmPasswordReset} className="space-y-4">
            <Field
              label="New Password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              placeholder="At least 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={!!busy}
            />
            <SubmitButton type="submit" loading={busy === 'confirm-reset'}>
              Update password
            </SubmitButton>
          </form>
        ) : (
          <p className="text-[13px] text-slate-500 dark:text-gray-400">
            This password reset link is invalid or expired. Request a new one from the sign-in screen.
          </p>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={<>Welcome <Underline>back</Underline></>}
      subtitle="Welcome back! Please enter your details."
      footer={
        <>
          Don’t have an account?{' '}
          <FlourishLink to="/signup">Sign up for free</FlourishLink>
        </>
      }
    >
      <AuthError message={error} />
      {notice && (
        <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-[13px] text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      )}

      {searchParams.get('reset') === 'ok' && (
        <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#c8e558]/15 border border-[#8ba32b]/30 text-[13px] text-slate-800 dark:text-[#e5f5a3]">
          Your password was updated. Sign in below.
        </div>
      )}

      <form onSubmit={handleEmailSignIn} className="space-y-4">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={!!busy}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={!!busy}
        />

        <div className="flex items-center justify-between pt-0.5">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-[#8ba32b] focus:ring-[#c8e558]/40 focus:ring-2"
            />
            <span className="text-[13px] text-slate-600 dark:text-gray-400">Keep me signed in</span>
          </label>
          <button
            type="button"
            onClick={handleReset}
            disabled={!!busy}
            className="text-[13px] font-medium text-slate-700 dark:text-gray-300 hover:text-[#6b801f] dark:hover:text-[#c8e558] transition-colors disabled:opacity-60"
          >
            Forgot password
          </button>
        </div>

        <div className="pt-1.5">
          <SubmitButton type="submit" loading={busy === 'email'}>
            Sign in
          </SubmitButton>
        </div>
      </form>

      <div className="mt-3 space-y-2.5">
        <ProviderButton onClick={() => handleProvider('google')} disabled={!!busy}>
          <GoogleMark />
          Sign in with Google
        </ProviderButton>
        <ProviderButton onClick={() => handleProvider('github')} disabled={!!busy}>
          <Github className="w-[18px] h-[18px]" strokeWidth={1.9} />
          Sign in with GitHub
        </ProviderButton>
      </div>
    </AuthShell>
  );
}
