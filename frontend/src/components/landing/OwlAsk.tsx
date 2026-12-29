import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, X } from 'lucide-react';
import { companionPairApi, type ServerDecision } from '../../lib/api/companionPair';
import { OWL_FEELS, OWL_GESTURES } from '../../lib/companion/registry';
import type { Turn } from '../../lib/companion/talk';
import { addressOf } from '../../lib/companion/pair/pages';
import type { OwlGesture } from '../../lib/owlMotion';

/**
 * Asking the owl on the landing page. Only the typed question leaves the browser: a visitor has no
 * account here, and nothing is kept.
 */
export default function OwlAsk({ hello, onAct, onClose }: { hello: string | null; onAct: (g: OwlGesture) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [answer, setAnswer] = useState<Pick<ServerDecision, 'action'> & { text: string } | null>(null);
  const turns = useRef<Turn[]>([]);
  const stop = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    return () => stop.current?.abort();
  }, []);

  const ask = async () => {
    const q = text.trim();
    if (!q || waiting) return;
    const mine = new AbortController();
    stop.current = mine;
    setText('');
    setWaiting(true);
    onAct('tilt');
    try {
      const d = await companionPairApi.askAsVisitor({ trigger: { type: 'question', text: q }, page: 'landing', lang: 'en', cast: ['owl'], recent: turns.current.slice(-5) }, mine.signal);
      if (mine.signal.aborted) return;
      const line = d.lines[0];
      setAnswer({ text: line.text, action: d.action });
      turns.current.push({ who: 'student', text: q }, { who: 'owl', text: line.text });
      onAct(OWL_GESTURES.includes(line.gesture as OwlGesture) ? (line.gesture as OwlGesture) : OWL_FEELS[line.emotion]);
    } catch (e: any) {
      if (mine.signal.aborted) return;
      setText(q);
      setAnswer({ text: e?.response?.status === 429 ? 'That was a lot of questions! Try again in a few minutes.' : 'I couldn’t reach my books just now. Try once more in a bit.', action: null });
    } finally {
      if (!mine.signal.aborted) setWaiting(false);
    }
  };
  const to = answer?.action?.run.kind === 'page' ? addressOf(answer.action.run.page) : null;

  return (
    <div role="group" aria-label="Ask the owl" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      className="w-[248px] rounded-2xl border border-slate-200/90 bg-white p-2.5 text-left shadow-sm dark:border-white/15 dark:bg-[#1a1c1f]">
      <div className="flex items-start gap-1.5">
        <p aria-live="polite" className="max-h-36 min-w-0 flex-1 overflow-y-auto pl-1 text-[12.5px] leading-snug text-slate-700 dark:text-slate-200">
          {waiting ? 'Let me look that up…' : answer?.text ?? hello ?? 'Ask me about Sadhya, or anything you’re studying.'}
        </p>
        <button type="button" aria-label="Close" onClick={onClose} className="shrink-0 cursor-pointer rounded-full p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="h-3 w-3" /></button>
      </div>
      {to && !waiting && <Link to={to} className="ml-1 mt-1.5 inline-block text-[12px] font-semibold text-[#5f7a14] underline underline-offset-2 dark:text-[#c8e558]">{answer!.action!.label}</Link>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(); }} className="mt-2 flex items-center gap-1 rounded-full bg-slate-100 pl-3 pr-1 dark:bg-white/[0.07]">
        <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Your question for the owl" placeholder="Ask the owl" className="h-8 min-w-0 flex-1 bg-transparent text-[16px] text-slate-900 outline-none placeholder:text-slate-400 dark:text-white sm:text-[12.5px]" />
        <button type="submit" disabled={!text.trim() || waiting} aria-label="Ask" className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-900 text-white disabled:cursor-default disabled:opacity-30 dark:bg-white dark:text-slate-900"><ArrowUp className="h-3.5 w-3.5" /></button>
      </form>
    </div>
  );
}
