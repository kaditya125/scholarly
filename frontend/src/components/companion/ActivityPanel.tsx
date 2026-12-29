import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, BookOpenCheck, Brain, Calculator, Languages, Lightbulb, Shapes, Smile, Wind, X, type LucideIcon } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { ACTIVITIES, roundsFor, suggestActivities, type ActivityId, type Round } from '../../lib/companion/activities';
import { emitCompanion } from '../../lib/companion/events';
import { studySession } from '../../lib/companion/studySession';
import { useCompanionBrief, usePersonalLibrary } from '../../hooks/ai/usePersonalLibrary';
import { useBookDetail } from '../../hooks/ai/useDocuments';
import { useLaunchTest } from '../../hooks/ai/useLaunchTest';
import { cn } from '../../lib/utils';
import { FaceGame } from './FaceGame';

const ICON: Record<ActivityId, LucideIcon> = {
  quiz: BookOpenCheck, math: Calculator, brain: Shapes, memory: Brain, word: Languages, guess: Lightbulb, relax: Wind, mood: Smile,
};
const button = 'cursor-pointer rounded-xl text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] dark:focus-visible:ring-[#c8e558]';
const PRIMARY = cn(button, 'h-10 bg-slate-900 px-4 text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-950 dark:hover:bg-[#d5ee70]');
const QUIET = cn(button, 'h-10 px-4 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5');

/** Four rounds, each answer explained. No score is kept anywhere. */
function Game({ rounds, onDone }: { rounds: Round[]; onDone: (right: number) => void }) {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [hidden, setHidden] = useState(false);
  const round = rounds[at];
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setHidden(!round.memorise);
    if (!round.memorise) return;
    const t = window.setTimeout(() => setHidden(true), 1800 + round.memorise.length * 130);
    return () => window.clearTimeout(t);
  }, [round]);
  useEffect(() => { if (picked !== null) next.current?.focus(); }, [picked]);

  if (!hidden) {
    return (
      <div className="flex min-h-[220px] flex-col items-center justify-center text-center" role="status">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Remember this</p>
        <p className="mt-3 text-[34px] font-semibold tabular-nums tracking-[0.08em]">{round.memorise}</p>
      </div>
    );
  }
  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    const ok = i === round.answer;
    if (ok) setRight((n) => n + 1);
    emitCompanion({ type: ok ? 'answer_correct' : 'answer_incorrect' });
  };
  return (
    <div>
      <p className="text-[12.5px] tabular-nums text-slate-500 dark:text-slate-400">{at + 1} of {rounds.length}</p>
      <p className="mt-1.5 text-[17px] font-medium leading-snug">{round.prompt}</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {round.options.map((o, i) => (
          <button
            key={o}
            type="button"
            onClick={() => pick(i)}
            aria-disabled={picked !== null}
            className={cn(
              button, 'min-h-[44px] border px-3.5 py-2 text-left font-medium',
              picked === null ? 'border-slate-200 hover:border-slate-400 dark:border-white/12 dark:hover:border-white/35'
                : i === round.answer ? 'cursor-default border-[#6f8a1f] bg-[#8ba32b]/12 dark:border-[#c8e558] dark:bg-[#c8e558]/12'
                : i === picked ? 'cursor-default border-[#c4574a] bg-[#c4574a]/8 dark:border-[#ff9f92]' : 'cursor-default border-slate-200 opacity-55 dark:border-white/10',
            )}
          >
            {o}
          </button>
        ))}
      </div>
      <div className="mt-4 flex min-h-[44px] items-center justify-between gap-3" aria-live="polite">
        {picked !== null && (
          <>
            <p className="text-[13.5px] text-slate-600 dark:text-slate-300">{picked === round.answer ? 'Right. ' : 'Not quite. '}{round.explain}</p>
            <button
              ref={next}
              type="button"
              className={cn(PRIMARY, 'shrink-0')}
              onClick={() => {
                if (at + 1 === rounds.length) return onDone(right);
                setPicked(null);
                setAt(at + 1);
              }}
            >
              {at + 1 === rounds.length ? 'Finish' : 'Next'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Breathe with the circle for a minute: in for 4 seconds, hold for 2, out for 6. */
const BREATH = 12;
function Breathing({ onDone }: { onDone: () => void }) {
  const [t, setT] = useState(0);
  const still = useReducedMotion();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const since = Date.now();
    const timer = window.setInterval(() => {
      const s = (Date.now() - since) / 1000;
      setT(s);
      if (s >= BREATH * 5) { window.clearInterval(timer); done.current(); }
    }, 200);
    return () => window.clearInterval(timer);
  }, []);
  const at = t % BREATH;
  const phase = at < 4 ? 'Breathe in' : at < 6 ? 'Hold' : 'Breathe out';
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
      <div className="flex h-[150px] items-center justify-center" aria-hidden>
        <div
          className="h-[76px] w-[76px] rounded-full border-2 border-[#6f8a1f] bg-[#8ba32b]/20 dark:border-[#c8e558] dark:bg-[#c8e558]/15"
          style={still ? undefined : { transform: `scale(${at < 6 ? 1.85 : 1})`, transition: `transform ${at < 4 ? 4 : at < 6 ? 0 : 6}s ease-in-out` }}
        />
      </div>
      <p className="text-[18px] font-semibold" aria-live="polite">{phase}</p>
      <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">Look at something far away while you do. {Math.max(0, Math.ceil(BREATH * 5 - t))} s left</p>
    </div>
  );
}

/** Real terms from the first chapters of one of the student's own books. */
function useTerms(wanted: boolean) {
  const books = usePersonalLibrary().data?.books;
  const [pick] = useState(Math.random);
  const id = wanted && books?.length ? books[Math.floor(pick * books.length)].notebookId : null;
  const { book, isLoading } = useBookDetail(id);
  return { terms: useMemo(() => (book?.chapters ?? []).flatMap((c) => c.keyConcepts ?? []), [book]), title: book?.bookName || book?.title, isLoading: wanted && isLoading };
}

export function ActivityPanel({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<ActivityId | null>(null);
  const [turn, setTurn] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const brief = useCompanionBrief().data;
  const library = usePersonalLibrary().data;
  const launch = useLaunchTest();
  const guess = useTerms(open === 'guess');
  const examId = brief?.scope.examId ?? null;
  const weak = brief?.recommendations.find((r) => r.kind === 'WEAK_TOPIC');
  const choices = suggestActivities({
    minutesStudied: studySession.minutes,
    overwhelmed: !!brief?.recommendations.some((r) => r.kind === 'SMALLER_STEP'),
    examId,
    hasBooks: !!library?.books.length,
  });
  const rounds = useMemo(() => (open ? roundsFor(open, Math.random, guess.terms) : []), [open, turn, guess.terms]);

  // Keeps the keyboard inside, closes on Escape, and gives the focus back
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (e.key !== 'Tab' || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
      const [first, last] = [all[0], all[all.length - 1]];
      const on = document.activeElement;
      if (e.shiftKey && (on === first || on === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && on === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = (id: ActivityId) => {
    if (id === 'quiz') {
      onClose();
      launch({ mode: 'study', count: 5, examId: examId ?? undefined, topic: weak?.topic ?? undefined, subject: weak?.subject ?? undefined, testMode: 'SMART_MIXED' });
      return;
    }
    setResult(null);
    setTurn((n) => n + 1);
    setOpen(id);
  };
  const info = open && ACTIVITIES[open];
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6 dark:bg-black/60" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={info ? info.title : 'Take a short break'}
        tabIndex={-1}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 text-slate-900 shadow-xl outline-none sm:max-w-[480px] sm:rounded-2xl sm:p-6 dark:bg-[#1c1c1f] dark:text-white"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            {open && (
              <button type="button" onClick={() => setOpen(null)} aria-label="Back to all breaks" className={cn(button, '-ml-1.5 p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white')}>
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-[18px] font-semibold tracking-tight">{info ? info.title : 'Take a short break'}</h2>
              {!info && <p className="mt-0.5 text-[13.5px] text-slate-500 dark:text-slate-400">A few minutes, then back to your books.</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={cn(button, '-mr-1.5 p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white')}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {!open ? (
          <ul className="grid gap-1.5">
            {choices.map((id) => {
              const a = ACTIVITIES[id];
              const Icon = ICON[id];
              return (
                <li key={id}>
                  <button type="button" data-activity={id} onClick={() => start(id)} className={cn(button, 'flex w-full items-center gap-3 px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-white/5')}>
                    <Icon className="h-[18px] w-[18px] shrink-0 text-[#6f8a1f] dark:text-[#c8e558]" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px]">{a.title}</span>
                      <span className="block text-[12.5px] font-normal text-slate-500 dark:text-slate-400">{a.line}</span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-normal tabular-nums text-slate-500 dark:text-slate-400">{a.minutes} min</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : result ? (
          <div className="py-4">
            <p className="text-[16px] font-medium">{result}</p>
            <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">That was the break. Your books are where you left them.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className={PRIMARY} onClick={onClose}>Back to studying</button>
              <button type="button" className={QUIET} onClick={() => start(open)}>Once more</button>
            </div>
          </div>
        ) : open === 'relax' ? (
          <Breathing onDone={() => setResult('A minute of quiet, done.')} />
        ) : open === 'mood' ? (
          <FaceGame key={turn} onDone={(n, of) => setResult(`You read ${n} of ${of} faces.`)} />
        ) : guess.isLoading ? (
          <p className="py-10 text-center text-[13.5px] text-slate-500 dark:text-slate-400" role="status">Opening one of your books…</p>
        ) : rounds.length === 0 ? (
          <div className="py-6">
            <p className="text-[14px]">This book has no terms to guess yet. Try another break.</p>
            <button type="button" className={cn(PRIMARY, 'mt-4')} onClick={() => setOpen(null)}>See the others</button>
          </div>
        ) : (
          <>
            {open === 'guess' && guess.title && <p className="-mt-2 mb-3 text-[13px] text-slate-500 dark:text-slate-400">From {guess.title}</p>}
            <Game key={turn} rounds={rounds} onDone={(n) => setResult(`${n} of ${rounds.length} right.`)} />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
