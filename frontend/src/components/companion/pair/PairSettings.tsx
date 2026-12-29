import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { companionPairApi } from '../../../lib/api/companionPair';
import type { PairPrefs } from '../../../lib/companion/pair/prefs';
import { COMPANIONS } from '../../../lib/companion/registry';
import { sharedTalk } from '../../../lib/companion/talk';
import type { Lang } from '../../../lib/companion/pair/pages';
import { cn } from '../../../lib/utils';

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-[13px] text-slate-600 dark:text-slate-300">{label}</span>
      <span className="flex gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-white/[0.07]">
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}
            className={cn('h-6 cursor-pointer rounded-md px-2 text-[12px] font-medium', v === value ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white')}>
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}
const Link = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="cursor-pointer text-[12.5px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">{children}</button>
);

export function PairSettings({ uid, prefs, lang, focusing, onChange, onFocus, onHide, onForgotten }: {
  uid?: string; prefs: PairPrefs; lang: Lang; focusing: boolean; onChange: (p: Partial<PairPrefs>) => void; onFocus: () => void; onHide: () => void; onForgotten: () => void;
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ['pair_state', uid], queryFn: companionPairApi.state, enabled: !!uid, staleTime: 60_000, retry: 1 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['pair_state', uid] });
  const notes = state.data?.notes ?? [];
  return (
    <div className="px-3.5 pb-3">
      <Choice label={t('Bhasha', 'Language')} value={lang} options={[['hi', 'Hinglish'], ['en', 'English']]} onPick={(v) => onChange({ lang: v })} />
      <Choice label={t('Khud se bolna', 'Speak on their own')} value={prefs.muted ? 'never' : prefs.frequency} options={[['normal', t('Haan', 'Yes')], ['quiet', t('Kam', 'Less')], ['never', t('Nahi', 'No')]]}
        onPick={(v) => onChange(v === 'never' ? { muted: true } : { muted: false, frequency: v })} />
      {uid && <Choice label={t('Jawab', 'Answers')} value={prefs.style} options={[['normal', 'Normal'], ['short', t('Chhote', 'Short')], ['simple', t('Aasaan', 'Simple')]]} onPick={(v) => onChange({ style: v })} />}
      <Choice label="3D animation" value={prefs.animation ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onChange({ animation: v === 'on' })} />
      <Choice label={t('Raat 11 se 6 chup', 'Quiet 11 pm to 6 am')} value={prefs.quietHours ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onChange({ quietHours: v === 'on' ? { from: 23, to: 6 } : null })} />

      {uid && (
        <section className="mt-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
          <h3 className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">{t('Hum kya yaad rakhte hain', 'What we remember')}</h3>
          {state.isError ? <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">{t('Abhi load nahi hua.', 'It didn’t load just now.')}</p>
            : notes.length ? (
              <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
                {notes.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-2 text-[12.5px] text-slate-600 dark:text-slate-300">
                    <span className="min-w-0 break-words">{n.text}{n.by && COMPANIONS[n.by] && <span className="text-slate-400 dark:text-slate-500"> · {COMPANIONS[n.by].title}</span>}</span>
                    <button type="button" aria-label={t(`Mitao: ${n.text}`, `Delete: ${n.text}`)} onClick={() => void companionPairApi.forget(n.id).then(refresh, () => {})} className="shrink-0 cursor-pointer p-0.5 text-slate-400 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{t('Kuch nahi. “Yaad rakhna…” bolenge aur haan karenge, tabhi rakhenge. Baatcheet save nahi hoti.', 'Nothing. We keep something only when you say “remember…” and confirm. Conversations are not saved.')}</p>}
        </section>
      )}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        <Link onClick={onFocus}>{focusing ? t('Focus khatam', 'End focus') : t('45 min focus', 'Focus for 45 min')}</Link>
        <Link onClick={onHide}>{t('Companions chhupao', 'Hide companions')}</Link>
        {uid && <Link onClick={() => void companionPairApi.forgetAll().then(() => { sharedTalk.clear(uid); onForgotten(); onChange({ lang: undefined, frequency: 'normal', style: 'normal', muted: false }); return refresh(); }, () => {})}>{t('Sab bhool jao', 'Forget everything')}</Link>}
      </div>
    </div>
  );
}
