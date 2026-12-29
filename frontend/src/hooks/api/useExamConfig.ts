import { useQuery, useQueryClient } from '@tanstack/react-query';
import { examConfigApi } from '../../lib/api/examConfig';

const HOUR = 1000 * 60 * 60;
const examQuery = (examId: string) => ({ queryKey: ['examConfig', examId], queryFn: () => examConfigApi.exam(examId), staleTime: HOUR });

export const useExamCatalogue = () => useQuery({ queryKey: ['examCatalogue'], queryFn: examConfigApi.catalogue, staleTime: HOUR });

export const useExamConfig = (examId: string | undefined) => useQuery({ ...examQuery(examId ?? ''), enabled: Boolean(examId) });

/** For fetching a configuration the moment an exam is picked. */
export function useFetchExamConfig() {
  const queryClient = useQueryClient();
  return (examId: string) => queryClient.fetchQuery(examQuery(examId));
}
