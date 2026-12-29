import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLibraryPapers } from '../../hooks/ai/usePersonalLibrary';
import type { LibraryOverview, PaperFilter } from '../../lib/api/library';
import { documentTypeLabel, paperVariant, type PyqSource } from '../../lib/api/pyq';
import { paperBooklet } from '../../lib/library3d/bookSpec';
import { CARD_GRID, LeatherCard } from './LeatherCard';

const LANGUAGE: Record<string, string> = { en: 'English', hi: 'Hindi', bilingual: 'English and Hindi' };
export const languageName = (l?: string) => (l ? LANGUAGE[l.toLowerCase()] ?? l : undefined);

export const PaperCard: React.FC<{ paper: PyqSource; index: number; onOpen: (p: PyqSource) => void }> = ({ paper: p, index, onOpen }) => {
  const label = paperVariant(p);
  return (
    <LeatherCard
      index={index % 20}
      spec={paperBooklet({ sourceId: p.sourceId, label, overline: documentTypeLabel(p.documentType), year: p.year, examName: p.examName })}
      title={[p.year, label].filter(Boolean).join(' · ')}
      subtitle={documentTypeLabel(p.documentType) || p.authority}
      facts={[languageName(p.language), p.documentType ? p.authority : null]}
      status={p.availabilityStatus === 'PARTIAL' ? { label: 'Partial', tone: 'pending' } : undefined}
      onClick={() => onOpen(p)}
    />
  );
};

const Select = ({ label, all, value, options, onChange }: { label: string; all: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) => (
  <label className="flex min-w-0 flex-col gap-1 text-[12.5px] text-slate-600 dark:text-slate-400">
    {label}
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 max-w-full cursor-pointer truncate rounded-xl border border-slate-300 bg-white px-3 text-[13.5px] text-slate-900 hover:border-slate-400 focus:border-[#8ba32b] focus:outline-none focus:ring-4 focus:ring-[#8ba32b]/15 dark:border-white/15 dark:bg-[#1a1a1e] dark:text-white dark:hover:border-white/25"
    >
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </label>
);

/** Past papers of the student's exam: filtered and paged by the server, never the whole registry. */
export function PaperShelf({ papers, filter, onFilter, onOpen, q }: {
  papers: LibraryOverview['papers'];
  filter: PaperFilter;
  onFilter: (f: PaperFilter) => void;
  onOpen: (p: PyqSource) => void;
  /** Words from the search box. */
  q?: string;
}) {
  const query = useLibraryPapers({ ...filter, q: q || undefined }, papers.total + papers.otherSubjects > 0);
  const found = query.data?.pages.flatMap((p) => p.papers) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  const facets = [
    papers.years.length > 1 && { key: 'year' as const, label: 'Year', all: 'All years', options: papers.years.map((y) => ({ value: String(y.value), label: `${y.value} (${y.count})` })) },
    papers.subjects.length > 1 && { key: 'subject' as const, label: 'Subject', all: papers.otherSubjects ? 'Your subjects' : 'All subjects', options: papers.subjects.map((s) => ({ value: s.value, label: `${s.value} (${s.count})` })) },
    papers.languages.length > 1 && { key: 'language' as const, label: 'Language', all: 'All languages', options: papers.languages.map((l) => ({ value: l.value, label: languageName(l.value)! })) },
  ].filter((f) => !!f);
  return (
    <div>
      {!q && facets.length > 0 && (
        <div className="mb-5 flex flex-wrap items-end gap-3">
          {facets.map((f) => (
            <Select
              key={f.key}
              label={f.label}
              all={f.all}
              value={String(filter[f.key] ?? '')}
              options={f.options}
              onChange={(v) => onFilter({ ...filter, [f.key]: v ? (f.key === 'year' ? Number(v) : v) : undefined })}
            />
          ))}
          <p className="pb-2.5 text-[13px] tabular-nums text-slate-600 dark:text-slate-400" role="status">{total} paper{total === 1 ? '' : 's'}</p>
        </div>
      )}
      {query.isError ? (
        <Problem line="The papers could not be loaded." onRetry={() => query.refetch()} />
      ) : query.isLoading ? (
        <CardSkeletons count={5} />
      ) : found.length === 0 ? (
        <p className="py-6 text-[14px] text-slate-600 dark:text-slate-400">{q ? `No past paper matches “${q}”.` : 'No paper matches these filters.'}</p>
      ) : (
        <div className={CARD_GRID}>{found.map((p, i) => <PaperCard key={p.sourceId} paper={p} index={i} onOpen={onOpen} />)}</div>
      )}
      {query.hasNextPage && (
        <button
          type="button"
          onClick={() => query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
          className="mx-auto mt-6 flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-5 text-[13.5px] font-medium hover:border-slate-400 disabled:opacity-60 dark:border-white/15 dark:hover:border-white/30"
        >
          {query.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />} Show more papers
        </button>
      )}
    </div>
  );
}

export const Problem = ({ line, onRetry }: { line: string; onRetry: () => void }) => (
  <div className="flex flex-wrap items-center gap-3 py-6 text-[14px] text-slate-700 dark:text-slate-300" role="alert">
    {line}
    <button type="button" onClick={onRetry} className="h-9 cursor-pointer rounded-xl border border-slate-300 px-3.5 text-[13px] font-medium hover:border-slate-400 dark:border-white/15 dark:hover:border-white/30">Try again</button>
  </div>
);
/** Only after a moment, so a quick answer does not flash grey boxes. */
export const CardSkeletons = ({ count }: { count: number }) => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 200);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className={CARD_GRID} role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => <div key={i} className={`aspect-[16/12] rounded-xl bg-slate-200/70 dark:bg-white/5 ${shown ? 'animate-pulse' : 'opacity-0'}`} />)}
    </div>
  );
};
