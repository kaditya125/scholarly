import { useCallback, useEffect, useState } from 'react';
import { buildDemoSnapshot, studentPassportApi } from '../services/passportApi';
import { StudentPassportSnapshot } from '../types/studentPassport.types';

export interface UseStudentPassportResult {
  snapshot: StudentPassportSnapshot | null;
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  isDemo: boolean;
  refresh: () => Promise<void>;
  switchToDemo: () => void;
  switchToLive: () => void;
}

export function useStudentPassport(params: {
  year: number;
  forceDemo?: boolean;
  userId?: string | null;
  userName?: string | null;
}): UseStudentPassportResult {
  const { year, forceDemo = false, userId, userName } = params;
  const [isDemo, setIsDemo] = useState(forceDemo);
  const [snapshot, setSnapshot] = useState<StudentPassportSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (doRefresh = false) => {
      if (isDemo) {
        setError(null);
        setLoading(false);
        setRefreshing(false);
        setSnapshot(buildDemoSnapshot(year, userName || 'Aditya Kumar'));
        return;
      }
      if (!userId) {
        setError('Please sign in to view your personal Student Passport.');
        setLoading(false);
        return;
      }
      if (doRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await studentPassportApi.get(year, doRefresh);
        setSnapshot(data);
      } catch (err: any) {
        setError(err?.response?.data?.message || err?.message || 'Unable to load your Student Passport.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isDemo, userId, userName, year],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return {
    snapshot,
    loading,
    error,
    refreshing,
    isDemo,
    refresh: () => load(true),
    switchToDemo: () => setIsDemo(true),
    switchToLive: () => setIsDemo(false),
  };
}
