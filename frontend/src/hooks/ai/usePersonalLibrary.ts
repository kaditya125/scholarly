import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../lib/AuthContext';
import { libraryApi, type PaperFilter } from '../../lib/api/library';

// Saving the profile clears these (useProfile), so a new exam brings its own library at once
export function usePersonalLibrary() {
  const uid = useAuth().user?.uid;
  return useQuery({
    queryKey: ['personal_library', uid],
    queryFn: libraryApi.overview,
    enabled: !!uid,
    staleTime: 5 * 60000,
    gcTime: 30 * 60000,
    retry: 1,
  });
}

const PAGE = 20;
export function useLibraryPapers(filter: PaperFilter, enabled: boolean) {
  const uid = useAuth().user?.uid;
  return useInfiniteQuery({
    queryKey: ['library_papers', uid, filter],
    queryFn: ({ pageParam }) => libraryApi.papers(filter, pageParam, PAGE),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !!uid && enabled,
    staleTime: 10 * 60000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}

export function useLibraryChapters(q: string) {
  const uid = useAuth().user?.uid;
  return useQuery({
    queryKey: ['library_chapters', uid, q],
    queryFn: () => libraryApi.chapters(q),
    enabled: !!uid && q.length > 1,
    staleTime: 10 * 60000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}

/** What the companion knows and suggests. Changes with every graded test, so it is not kept for long. */
export function useCompanionBrief() {
  const uid = useAuth().user?.uid;
  return useQuery({
    queryKey: ['companion_brief', uid],
    queryFn: libraryApi.brief,
    enabled: !!uid,
    staleTime: 60000,
    gcTime: 10 * 60000,
    retry: 1,
  });
}
