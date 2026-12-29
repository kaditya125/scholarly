import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../lib/AuthContext';
import { baselineAssessmentApi } from '../../lib/api/studentDigitalTwin';

/** What is known about the student from their starting check. Null until they finish one. */
export function useDigitalTwin() {
  const { user } = useAuth();
  const uid = user?.uid;
  const { data } = useQuery({ queryKey: ['studentDigitalTwin', uid], queryFn: () => baselineAssessmentApi.getDigitalTwin(uid!), enabled: Boolean(uid) });
  return data ?? null;
}

export function useBaselinePlan() {
  const { user } = useAuth();
  const uid = user?.uid;
  return useQuery({ queryKey: ['baselinePlan', uid], queryFn: () => baselineAssessmentApi.plan(uid!), enabled: Boolean(uid), staleTime: 0, retry: 1 });
}

export function useBaselineReport() {
  const { user } = useAuth();
  const uid = user?.uid;
  return useQuery({ queryKey: ['baselineReport', uid], queryFn: () => baselineAssessmentApi.report(uid!), enabled: Boolean(uid), retry: 1 });
}
