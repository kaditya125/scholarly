import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CompanionAction } from '../../lib/api/library';
import { useLaunchTest } from '../ai/useLaunchTest';

/** Does what a suggestion's button says. Only ever on the student's own click. */
export function useCompanionAction() {
  const navigate = useNavigate();
  const launch = useLaunchTest();
  return useCallback((a: CompanionAction) => {
    if (a.kind === 'link') return navigate(a.to);
    const { label: _label, kind: _kind, ...test } = a;
    launch(test);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);
}

/** Opens the little menu of breaks and games, from anywhere in the app. */
export const OPEN_ACTIVITIES_EVENT = 'sadhya:open-activities';
export const openActivities = () => window.dispatchEvent(new Event(OPEN_ACTIVITIES_EVENT));
