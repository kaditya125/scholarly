import { useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api/client';
import { companionPairApi, type PairAction } from '../../lib/api/companionPair';
import { addressOf } from '../../lib/companion/pair/pages';
import { pairEngine } from '../../lib/companion/pair/engine';
import { useNotificationStore } from '../../lib/store/useNotificationStore';
import { useLaunchTest } from '../ai/useLaunchTest';
import { openActivities } from './useCompanionAction';

/**
 * Carries out what a button of the companions says, always on the student's own click. An action that
 * changes their data arrives here only after a second, explicit yes (see CompanionPair). Anything that
 * is not in this list does nothing.
 */
export function usePairAction(uid: string | undefined) {
  const navigate = useNavigate();
  const launch = useLaunchTest();
  const queryClient = useQueryClient();
  const now = useRef({ navigate, launch });
  now.current = { navigate, launch };

  return useCallback(async ({ run }: PairAction): Promise<void> => {
    switch (run.kind) {
      case 'page': {
        const to = addressOf(run.page);
        if (to) now.current.navigate(to);
        return;
      }
      case 'link':
        // Only inside the app
        if (/^\/(?!\/)/.test(run.to)) now.current.navigate(run.to);
        return;
      case 'test':
        return void now.current.launch(run.test);
      case 'tutor':
        return now.current.navigate(`${window.location.pathname.startsWith('/teach') ? '/teach' : ''}/chat?prompt=${encodeURIComponent(run.prompt)}`);
      case 'remember':
        await companionPairApi.remember(run.note, run.by);
        return void queryClient.invalidateQueries({ queryKey: ['pair_state', uid] });
      case 'local':
        if (run.what === 'break') return void openActivities();
        if (run.what === 'focus') return void pairEngine.focus(Date.now());
        if (!uid) return;
        if (run.what === 'rebalance_plan') {
          const { data } = await api.post(`/planner/${uid}/timetable/adapt`, {});
          return void queryClient.setQueryData(['timetable', uid], data);
        }
        await useNotificationStore.getState().markAllAsRead();
        if (useNotificationStore.getState().unreadCount > 0) throw new Error('still unread');
    }
  }, [queryClient, uid]);
}
