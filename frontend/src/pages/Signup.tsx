import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Github, GraduationCap, Presentation, ArrowLeft } from 'lucide-react';
import {
  auth,
  googleProvider,
  githubProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  authErrorMessage,
  buildActionCodeSettings,
} from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { useFormSignal } from '../hooks/companion/useFormSignal';
import { emitCompanion } from '../lib/companion/events';
import { api } from '../lib/api/client';
import { identityApi, type ProductRole } from '../lib/api/identity';
import {
  clearPendingAuthState,
  createInFlightGuard,
  getPendingAuthState,
  resolvePostAuthDestination,
  setPendingAuthState,
} from '../lib/authFlow';
import {
  AuthShell,
  Field,
  SubmitButton,
  ProviderButton,
  GoogleMark,
  AuthError,
  FlourishLink,
  LegalLink,
  RoleCard,
} from '../components/auth/AuthShell';
import { Underline } from '../components/landing/Annotate';
import { useSeo } from '../lib/useSeo';
import { SITE } from '../lib/siteConfig';

/**
 * Two-step signup, matching the reference: choose who you are, then create the account.
 *
 * The role is collected BEFORE authentication (it is only held in component state), but it
 * is never trusted as an assertion — after the Firebase account exists we call
 * POST /api/users/bootstrap, which derives identity from the verified token and refuses to
 * change a role that already exists. Selecting "teacher" here grants nothing on its own.
 */
/**
 * Maps a bootstrap failure to language a student or teacher can act on.
 *
 * 409 is the important one: the account already holds a different product role, and the server
 * correctly refused to change it. Firebase allows exactly one account per email, so this is not
 * recoverable by retrying or by signing up again — it needs support. Note it is only reachable
 * through the OAuth paths; email/password signup fails earlier with auth/email-already-exists.
 *
 * Raw backend/Firebase text is never surfaced.
 */
function bootstrapErrorMessage(err: any, chosen: ProductRole): string {
  const status = err?.response?.status;

  if (status === 409) {
    const existing = err?.response?.data?.currentRole === 'teacher' ? 'Teacher' : 'Student';
    const wanted = chosen === 'teacher' ? 'Teacher' : 'Student';
    return `This email is already registered as a ${existing} account, and you are now signed in to it. The same email cannot also be registered as a ${wanted} account. Contact support if you need your account type changed.`;
  }
  if (status === 401 || status === 403) {
    return 'We could not verify your account permissions. Please sign in again.';
  }
  if (typeof status === 'number' && status >= 500) {
    return 'Something went wrong on our side while setting up your account. Please try again in a moment.';
  }
  if (!err?.response) {
    return 'We could not reach Sadhya. Check your internet connection and try again.';
  }
  return 'We could not finish setting up your account. Please try again.';
}

export default function Signup() {
  useSeo({
    title: `Create account — ${SITE.name}`,
    description: 'Create your free Sadhya student or teacher account.',
    url: `${SITE.url}/signup`,
  });
  const navigate = useNavigate();
  const { refreshClaims, user, role: currentRole, loading: authLoading, claimsLoading } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const handlingAuthRef = useRef(false);
  const bootstrapGuardRef = useRef(createInFlightGuard());
  const [roleConflictDestination, setRoleConflictDestination] = useState<string | null>(null);

  const refFromUrl = searchParams.get('ref');
  useEffect(() => {
    if (!authLoading && !user && refFromUrl) {
      setPendingAuthState({ ref: refFromUrl });
    }
  }, [authLoading, user, refFromUrl]);
  const referredBy = refFromUrl || getPendingAuthState().ref;
  const roleFromUrl = searchParams.get('role');
  const suggestedRole = (location.state as { role?: unknown } | null)?.role ?? roleFromUrl;
  const initialRole: ProductRole | null =
    suggestedRole === 'teacher' || suggestedRole === 'student' ? suggestedRole : null;

  const [step, setStep] = useState<'role' | 'details'>(initialRole ? 'details' : 'role');
  const [role, setRole] = useState<ProductRole | null>(initialRole);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  useFormSignal(error);
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'github'>(null);

  useEffect(() => {
    if (authLoading || !user || handlingAuthRef.current || roleConflictDestination || error) return;
    const dest = resolvePostAuthDestination({
      user,
      role: currentRole,
      claimsLoading,
    });
    if (dest) {
      navigate(dest, { replace: true });
    }
  }, [user, currentRole, authLoading, claimsLoading, navigate, roleConflictDestination, error]);

  /**
   * Runs once the Firebase account exists for OAuth signup paths.
   * Retains pending role/referral state when bootstrap fails so retry remains possible.
   * On 409 role conflict, keeps the user on this page long enough to read the explanation.
   */
  const assignRoleAndContinue = async (chosen: ProductRole, ownerUid?: string | null) => {
    setPendingAuthState({ role: chosen, ref: referredBy, ownerUid });
    const run = await bootstrapGuardRef.current.run(async () => {
      await identityApi.bootstrap(chosen, referredBy);
      await refreshClaims();
    });
    if (!run.executed) return;

    clearPendingAuthState();
    setRoleConflictDestination(null);
    handlingAuthRef.current = false;
    navigate(chosen === 'teacher' ? '/teacher/onboarding' : '/onboarding', { replace: true });
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return setStep('role');
    if (!fullName.trim()) return setError('Please enter your full name.');
    if (!email.trim()) return setError('Please enter your email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');

    setError(null);
    setRoleConflictDestination(null);
    setBusy('email');
    handlingAuthRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim() });

      // Scope pending role and referral to this specific newly created uid BEFORE navigating
      // so account switches on the same browser cannot leak into another user's bootstrap.
      setPendingAuthState({ role, ref: referredBy, ownerUid: cred.user.uid });

      // Trigger mandatory email verification via ZeptoMail before leaving this page.
      try {
        const token = await cred.user.getIdToken();
        await api.post('/auth/send-verification-email', { name: fullName.trim() }, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        await sendEmailVerification(cred.user, buildActionCodeSettings('/verify-email'));
      }

      emitCompanion({ type: 'account_created' });
      navigate('/verify-email', { replace: true, state: { email: email.trim() } });
    } catch (err: any) {
      handlingAuthRef.current = false;
      setError(authErrorMessage(err));
      setBusy(null);
    }
  };

  const handleProvider = async (which: 'google' | 'github') => {
    if (!role) return setStep('role');
    setError(null);
    setRoleConflictDestination(null);
    setBusy(which);
    handlingAuthRef.current = true;
    try {
      // IMPORTANT: signInWithPopup() keeps this component mounted while OAuth completes.
      const result = await signInWithPopup(auth, which === 'google' ? googleProvider : githubProvider);
      await assignRoleAndContinue(role, result.user?.uid);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409) {
        const existingRole = err?.response?.data?.currentRole;
        clearPendingAuthState();
        await refreshClaims().catch(() => {});
        setRoleConflictDestination(existingRole === 'teacher' ? '/teach' : '/dashboard');
        setError(bootstrapErrorMessage(err, role));
      } else if (status) {
        // Bootstrap HTTP error: keep pending role/ref so retry works cleanly.
        setError(bootstrapErrorMessage(err, role));
      } else {
        setError(authErrorMessage(err));
      }
      handlingAuthRef.current = false;
      setBusy(null);
    }
  };

  // ── Step 1: who are you? ───────────────────────────────────────────────────
  if (step === 'role') {
    return (
      <AuthShell
        title={<>Create your <Underline>account</Underline></>}
        subtitle="First — tell us how you'll be using Sadhya."
        footer={
          <>
            Already have an account? <FlourishLink to="/signin">Sign in</FlourishLink>
          </>
        }
      >
        {referredBy && (
          <div className="mb-4 rounded-xl border border-[#8ba32b]/30 bg-[#c8e558]/15 px-3.5 py-2.5 text-[12.5px] leading-snug text-slate-800 dark:text-[#e5f5a3]">
            You&rsquo;ve been invited by a friend! Finish signing up to receive <strong className="font-semibold">7 days of Sadhya Pro</strong> (free, non-renewing).
          </div>
        )}
        <fieldset className="space-y-3">
          <legend className="sr-only">Choose your account type</legend>

          <RoleCard
            name="account-type"
            value="student"
            icon={GraduationCap}
            title="I'm a student"
            description="Learn with an AI tutor built around your exam and syllabus."
            selected={role === 'student'}
            onSelect={() => { setRole('student'); emitCompanion({ type: 'role_chosen', role: 'student' }); }}
          />

          <RoleCard
            name="account-type"
            value="teacher"
            icon={Presentation}
            title="I'm a teacher"
            description="Create content and support your students alongside the AI."
            selected={role === 'teacher'}
            onSelect={() => { setRole('teacher'); emitCompanion({ type: 'role_chosen', role: 'teacher' }); }}
          />
        </fieldset>

        <div className="mt-6">
          <SubmitButton type="button" onClick={() => setStep('details')} disabled={!role}>
            Continue
          </SubmitButton>
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-slate-400 dark:text-gray-600 text-center">
          You can't change this later without help from support, so pick the one that fits.
        </p>
      </AuthShell>
    );
  }

  // ── Step 2: account details ────────────────────────────────────────────────
  return (
    <AuthShell
      title="Create new account"
      subtitle={
        role === 'teacher'
          ? 'Set up your teacher account.'
          : 'Start learning with an AI tutor built around your exam.'
      }
      footer={
        <>
          Already have an account? <FlourishLink to="/signin">Sign in</FlourishLink>
        </>
      }
    >
      <button
        type="button"
        onClick={() => { setStep('role'); setError(null); }}
        disabled={!!busy}
        className="inline-flex items-center gap-1.5 mb-5 text-[13px] font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-60"
      >
        <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
        Signing up as {role === 'teacher' ? 'a teacher' : 'a student'} — change
      </button>

      <AuthError message={error} />
      {roleConflictDestination && (
        <div className="mb-4">
          <SubmitButton
            type="button"
            onClick={() => navigate(roleConflictDestination, { replace: true })}
          >
            Continue to my existing account
          </SubmitButton>
        </div>
      )}

      <form onSubmit={handleSignUp} className="space-y-4">
        <Field
          label="Full Name"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={!!busy}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={!!busy}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          placeholder="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={!!busy}
        />

        <div className="pt-1.5">
          <SubmitButton type="submit" loading={busy === 'email'}>
            Create Account
          </SubmitButton>
        </div>
      </form>

      <div className="mt-3 space-y-2.5">
        <ProviderButton onClick={() => handleProvider('google')} disabled={!!busy}>
          <GoogleMark />
          Sign up with Google
        </ProviderButton>
        <ProviderButton onClick={() => handleProvider('github')} disabled={!!busy}>
          <Github className="w-[18px] h-[18px]" strokeWidth={1.9} />
          Sign up with GitHub
        </ProviderButton>
      </div>

      <p className="mt-5 text-[12px] leading-relaxed text-slate-400 dark:text-gray-600 text-center">
        By creating an account you agree to our{' '}
        <LegalLink href="/terms">Terms of Service</LegalLink> and{' '}
        <LegalLink href="/privacy">Privacy Policy</LegalLink>.
      </p>
    </AuthShell>
  );
}
