import { useFormSignal } from '../hooks/companion/useFormSignal';
import { emitCompanion } from '../lib/companion/events';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Mail, RefreshCw, LogOut, CheckCircle2 } from 'lucide-react';
import {
  auth,
  sendEmailVerification,
  applyActionCode,
  reload,
  signOut,
  authErrorMessage,
  buildActionCodeSettings,
} from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { api } from '../lib/api/client';
import { identityApi, type ProductRole } from '../lib/api/identity';
import {
  clearPendingAuthState,
  clearTransientOnboardingFlags,
  createInFlightGuard,
  getPendingAuthState,
  markAuthSessionHint,
  parseAuthActionParams,
  stripSensitiveAuthParamsFromSearch,
} from '../lib/authFlow';
import {
  AuthShell,
  SubmitButton,
  AuthError,
} from '../components/auth/AuthShell';
import { BrandedLoader } from '../components/brand/BrandedLoader';
import { Underline } from '../components/landing/Annotate';

function maskEmail(rawEmail?: string | null): string {
  if (!rawEmail) return 'your email';
  const parts = rawEmail.split('@');
  if (parts.length !== 2) return rawEmail;
  const [name, domain] = parts;
  if (name.length <= 2) {
    return `${name[0] || '*'}*@${domain}`;
  }
  const maskedName = `${name.slice(0, 2)}${'*'.repeat(Math.min(4, name.length - 2))}${name.slice(-1)}`;
  return `${maskedName}@${domain}`;
}

export default function VerifyEmail() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshUser, refreshClaims, loading: authLoading } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useFormSignal(error);
  const [notice, setNotice] = useState<string | null>(null);
  const [bootstrapFailed, setBootstrapFailed] = useState(false);
  const [applyingActionCode, setApplyingActionCode] = useState(false);

  const bootstrapGuardRef = useRef(createInFlightGuard());
  const actionCodeHandledRef = useRef(false);

  // Capture verifyEmail oobCode in state once so stripping it from the URL
  // (preventing leaks via analytics/Referrer/history) never interrupts verification.
  const [verifyOobCode, setVerifyOobCode] = useState<string | null>(() => {
    const parsed = parseAuthActionParams(location.search);
    return parsed.mode === 'verifyEmail' ? parsed.oobCode : null;
  });
  const hasVerifyOobCode = Boolean(verifyOobCode);

  // Sync any newly navigated verifyEmail oobCode into state and strip sensitive
  // action query params from both window.location and router location immediately.
  useEffect(() => {
    const parsed = parseAuthActionParams(location.search);
    if (parsed.mode === 'verifyEmail' && parsed.oobCode && parsed.oobCode !== verifyOobCode) {
      actionCodeHandledRef.current = false;
      setVerifyOobCode(parsed.oobCode);
    }
    const cleanSearch = stripSensitiveAuthParamsFromSearch(location.search);
    if (cleanSearch !== location.search) {
      const cleanUrl = `${location.pathname}${cleanSearch}${location.hash}`;
      if (typeof window !== 'undefined') {
        window.history.replaceState(window.history.state, '', cleanUrl);
      }
      navigate(cleanUrl, { replace: true, state: location.state });
    }
  }, [location.pathname, location.search, location.hash, location.state, navigate, verifyOobCode]);

  // Cooldown countdown effect
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleFinishVerification = useCallback(
    async (explicitRole?: ProductRole | null) => {
      const uid = auth.currentUser?.uid || user?.uid;
      const pending = getPendingAuthState(uid);
      const roleToAssign = explicitRole ?? pending.role;

      // Never default a missing pending_role to 'student' — send cross-device or
      // storage-cleared accounts to explicit role confirmation (/select-role).
      if (!roleToAssign) {
        navigate('/select-role', { replace: true });
        return;
      }

      const run = await bootstrapGuardRef.current.run(async () => {
        setBootstrapFailed(false);
        setError(null);
        if (auth.currentUser) {
          await reload(auth.currentUser).catch(() => {});
          await auth.currentUser.getIdToken(true).catch(() => {});
        }
        try {
          await identityApi.bootstrap(roleToAssign, pending.ref);
          await refreshClaims();
          clearPendingAuthState();
          emitCompanion({ type: 'email_verified' });
          navigate(roleToAssign === 'teacher' ? '/teacher/onboarding' : '/onboarding', {
            replace: true,
          });
        } catch (err: any) {
          const status = err?.response?.status;
          if (status === 409) {
            clearPendingAuthState();
            await refreshClaims().catch(() => {});
            const existingRole = err?.response?.data?.currentRole;
            navigate(existingRole === 'teacher' ? '/teach' : '/dashboard', { replace: true });
            return;
          }
          // Retain pending_role and pending_ref so the user can retry without losing state.
          setBootstrapFailed(true);
          setError(
            err?.response?.data?.error ||
              'Your email is verified, but we could not finish setting up your account. Please retry.'
          );
        }
      });

      if (!run.executed) return;
    },
    [navigate, refreshClaims, user?.uid]
  );

  // Handle Firebase in-app email verification action code (?mode=verifyEmail&oobCode=...)
  useEffect(() => {
    if (!verifyOobCode || actionCodeHandledRef.current) return;
    actionCodeHandledRef.current = true;
    setApplyingActionCode(true);
    setError(null);
    applyActionCode(auth, verifyOobCode)
      .then(async () => {
        setNotice('Email verified successfully! Finishing your account setup…');
        if (auth.currentUser) {
          await reload(auth.currentUser).catch(() => {});
          refreshUser();
          if (auth.currentUser.emailVerified) {
            await handleFinishVerification();
            return;
          }
        }
        setNotice('Email verified! Sign in to finish setting up your account.');
      })
      .catch((err) => {
        setError(authErrorMessage(err));
      })
      .finally(() => {
        setApplyingActionCode(false);
      });
  }, [verifyOobCode, handleFinishVerification, refreshUser]);

  // If user is already verified when arriving (and no bootstrap error awaiting retry), continue
  useEffect(() => {
    if (authLoading || applyingActionCode || hasVerifyOobCode || bootstrapFailed) return;
    if (!user) {
      navigate('/signin', { replace: true });
      return;
    }

    if (user.emailVerified) {
      void handleFinishVerification();
    }
  }, [user, authLoading, applyingActionCode, hasVerifyOobCode, bootstrapFailed, navigate, handleFinishVerification]);

  // Primary Check: "I've verified my email" (or retry setup if bootstrap failed)
  const handleCheckVerified = async () => {
    if (!auth.currentUser) {
      navigate('/signin', { replace: true });
      return;
    }
    if (bootstrapGuardRef.current.isRunning()) return;
    setError(null);
    setNotice(null);
    setChecking(true);

    try {
      await reload(auth.currentUser);
      refreshUser();

      if (auth.currentUser.emailVerified) {
        setNotice('Email verified successfully! Setting up your workspace...');
        await handleFinishVerification();
      } else {
        setError("Your email hasn't been verified yet. Please check your inbox, click the verification link, and click below to continue.");
      }
    } catch (err: any) {
      setError(authErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  // Secondary Action: Resend verification email via ZeptoMail
  const handleResend = async () => {
    if (!auth.currentUser || cooldown > 0 || resending) return;
    setError(null);
    setNotice(null);
    setResending(true);

    try {
      try {
        const token = await auth.currentUser.getIdToken();
        const { data } = await api.post('/auth/send-verification-email', {}, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setNotice(data.message || `Verification link sent again to ${auth.currentUser.email}. Please check your inbox.`);
      } catch {
        await sendEmailVerification(auth.currentUser, buildActionCodeSettings('/verify-email'));
        setNotice(`Verification link sent again to ${auth.currentUser.email}. Please check your inbox and spam folder.`);
      }
      setCooldown(60);
    } catch (err: any) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  // Switch account / Sign out — clears BOTH sessionStorage and localStorage pending state
  const handleSignOut = async () => {
    const uid = auth.currentUser?.uid || user?.uid;
    clearPendingAuthState();
    clearTransientOnboardingFlags(uid);
    markAuthSessionHint(false);
    await signOut(auth);
    navigate('/signup', { replace: true });
  };

  if (authLoading || applyingActionCode) {
    return (
      <BrandedLoader
        label={applyingActionCode ? 'Verifying your email…' : 'Checking your session…'}
      />
    );
  }

  const userEmail = user?.email || (location.state as { email?: string } | null)?.email;
  const pendingRole = getPendingAuthState(user?.uid).role;

  return (
    <AuthShell
      title={<>Verify your <Underline>email</Underline></>}
      subtitle="One quick step to activate your account."
      footer={
        <div className="flex items-center justify-between w-full text-[13px]">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Use a different email
          </button>

          <button
            type="button"
            onClick={() => navigate('/signin')}
            className="text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white underline underline-offset-2 transition-colors cursor-pointer"
          >
            Back to login
          </button>
        </div>
      }
    >
      <AuthError message={error} />

      {notice && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#c8e558]/10 border border-[#c8e558]/30 flex items-start gap-2.5 text-[13px] text-slate-800 dark:text-gray-200">
          <CheckCircle2 className="w-4 h-4 text-[#728c1c] dark:text-[#c8e558] shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      <div className="text-center py-4 space-y-3">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[#c8e558]/15 border border-[#c8e558]/30 flex items-center justify-center text-slate-900 dark:text-[#c8e558]">
          <Mail className="w-6 h-6" />
        </div>

        <p className="text-[14px] text-slate-600 dark:text-gray-300">
          {user ? "We’ve sent a verification link to:" : "If you verified your email on this device:"}
        </p>
        {userEmail && (
          <p className="text-[15px] font-semibold text-slate-900 dark:text-white font-mono bg-slate-100 dark:bg-white/[0.05] py-1.5 px-3 rounded-lg inline-block border border-slate-200 dark:border-white/10">
            {maskEmail(userEmail)}
          </p>
        )}

        <p className="text-[13px] text-slate-500 dark:text-gray-400 pt-1 max-w-[22rem] mx-auto leading-relaxed">
          Please check your inbox (and spam/junk folder) and click the link to confirm your email.
          {pendingRole ? '' : ' If you opened this link on a new device, you’ll be asked to confirm whether you are a student or teacher.'}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <SubmitButton
          loading={checking}
          onClick={handleCheckVerified}
        >
          {bootstrapFailed
            ? 'Retry account setup'
            : checking
              ? 'Checking verification status...'
              : user
                ? "I've verified my email"
                : 'Sign in to continue'}
        </SubmitButton>

        {user && !bootstrapFailed && (
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={handleResend}
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-white/10 text-[13.5px] font-medium text-slate-700 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-white/[0.04] active:bg-slate-100 dark:active:bg-white/[0.07] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend verification email'}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
