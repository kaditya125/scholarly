import { useFormSignal } from '../hooks/companion/useFormSignal';
import { emitCompanion } from '../lib/companion/events';
import { useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, Presentation } from 'lucide-react';
import { auth, reload } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { identityApi, type ProductRole } from '../lib/api/identity';
import {
  clearPendingAuthState,
  createInFlightGuard,
  getPendingAuthState,
  isPasswordAccountUnverified,
} from '../lib/authFlow';
import { AuthShell, SubmitButton, AuthError, RoleCard } from '../components/auth/AuthShell';

/**
 * /select-role — recovery path for an authenticated account that has no productRole.
 *
 * Reached by: interrupted registration, cross-device email verification where localStorage
 * lacks pending_role, accounts created before the role foundation existed, or a failed
 * bootstrap call.
 *
 * Deliberately NOT a place where a role is assumed. A missing productRole means "not yet
 * established", never "probably a student".
 */
export default function SelectRole() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, refreshClaims } = useAuth();
  const bootstrapGuardRef = useRef(createInFlightGuard());

  const [selected, setSelected] = useState<ProductRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useFormSignal(error);

  if (isPasswordAccountUnverified(user)) {
    return <Navigate to="/verify-email" replace />;
  }

  // Already resolved (e.g. a second tab finished bootstrap, or the token just refreshed) —
  // don't offer a choice that the backend would reject with 409.
  if (role) {
    return <Navigate to={role === 'teacher' ? '/teach' : '/dashboard'} replace />;
  }

  const handleConfirm = async () => {
    if (!selected) return;
    setError(null);
    setBusy(true);
    try {
      const result = await bootstrapGuardRef.current.run(async () => {
        if (auth.currentUser) {
          await reload(auth.currentUser).catch(() => {});
          await auth.currentUser.getIdToken(true).catch(() => {});
        }
        const savedRef = getPendingAuthState(auth.currentUser?.uid || user?.uid).ref;
        await identityApi.bootstrap(selected, savedRef);
        clearPendingAuthState();
        // Custom claims only exist in a newly minted token — without this the app keeps
        // seeing the account as role-less and would bounce straight back here.
        await refreshClaims();
      });
      if (!result.executed) return;
      navigate(selected === 'teacher' ? '/teacher/onboarding' : '/onboarding', {
        replace: true,
        state: location.state,
      });
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      if (status === 409) {
        // The account already has a role; the local token is simply stale.
        clearPendingAuthState();
        await refreshClaims();
        const existingRole = err?.response?.data?.currentRole;
        navigate(existingRole === 'teacher' ? '/teach' : '/dashboard', { replace: true });
        return;
      }
      if (status === 403 && code === 'auth/unverified-email') {
        navigate('/verify-email', { replace: true });
        return;
      }
      setError(
        err?.response?.data?.error || 'Could not set up your account. Please try again.'
      );
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="One quick thing"
      subtitle={
        user?.displayName
          ? `Welcome back, ${user.displayName.split(' ')[0]} — tell us how you use Sadhya.`
          : 'Tell us how you use Sadhya so we can set things up correctly.'
      }
      footer={
        <span className="text-slate-400 dark:text-gray-600">
          Signed in as {user?.email || 'your account'}
        </span>
      }
    >
      <AuthError message={error} />

      <fieldset className="space-y-3" disabled={busy}>
        <legend className="sr-only">Choose your account type</legend>

        <RoleCard
          name="select-role"
          value="student"
          icon={GraduationCap}
          title="I'm a student"
          description="Learn with an AI tutor built around your exam and syllabus."
          selected={selected === 'student'}
          onSelect={() => setSelected('student')}
        />

        <RoleCard
          name="select-role"
          value="teacher"
          icon={Presentation}
          title="I'm a teacher"
          description="Create content and support your students alongside the AI."
          selected={selected === 'teacher'}
          onSelect={() => setSelected('teacher')}
        />
      </fieldset>

      <div className="mt-6">
        <SubmitButton onClick={handleConfirm} disabled={!selected} loading={busy}>
          Continue
        </SubmitButton>
      </div>

      <p className="mt-4 text-[12px] leading-relaxed text-slate-400 dark:text-gray-600 text-center">
        You can't change this later without help from support, so pick the one that fits.
      </p>
    </AuthShell>
  );
}
