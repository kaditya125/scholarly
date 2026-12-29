import { ChevronDown, BookText, NotebookPen, Camera, Paperclip, ArrowUp } from 'lucide-react';
import { cn } from '../../lib/utils';
import { LogoMark } from '../brand/Logo';
import { HERO_DOUBTS, type HeroDoubt } from './heroDoubts';

/**
 * The hero product visual — a faithful recreation of the real /chat surface.
 *
 * Every element here mirrors something that actually ships:
 *   · the "N results" source list matches components/chat/AssistantReply.tsx
 *   · the composer modes are the real prompt modes in the backend's buildModeInstructions()
 *
 * Deliberately hand-built rather than a screenshot: no network request, nothing to
 * re-export whenever the product UI moves, crisp at any DPI, and correct in both themes.
 *
 * Which doubt is shown, and how much of its reply, comes from HeroDemo. On its own it renders the
 * first doubt complete, which is also what is on screen before anything starts to move.
 */

const MODES = ['Explain', 'Revise', 'Quiz', 'Essay', 'Research'];

/** The beats of a doubt after which each part of the reply is there; see HeroDemo. */
const THINKING = 1;
const ANSWERED = 2;
const COMPLETE = 3;

export default function ProductPreview({ doubt = 0, beat = COMPLETE }: { doubt?: number; beat?: number }) {
  return (
    <div className="relative">
      {/* A single soft wash behind the panel to lift it off the page. No blobs, no glow.
          The horizontal inset stays inside the page gutter on small screens — bleeding it
          the full -6 there pushed past the viewport and gave the whole page a scrollbar. */}
      <div
        aria-hidden
        className="absolute -inset-x-1 sm:-inset-x-6 -inset-y-6 sm:-inset-y-8 rounded-[32px] bg-[#c8e558]/[0.10] dark:bg-[#c8e558]/[0.05] blur-2xl"
      />

      <div className="relative rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#141416] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_40px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* ── Window bar ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2.5 px-4 sm:px-5 h-11 border-b border-slate-100 dark:border-white/[0.07]">
          <LogoMark className="w-[15px] h-[15px]" />
          {/* Chrome sits a step darker than the equivalent tokens in the real app: this is a
              marketing surface, and slate-400 on white lands under 3:1. */}
          <span className="text-[12px] font-medium text-slate-500 dark:text-gray-400">Sadhya — AI chat</span>
          <span className="ml-auto hidden sm:inline text-[11px] text-slate-500 dark:text-gray-400">{HERO_DOUBTS[doubt].exam}</span>
        </div>

        {/* Every doubt lies in the same grid cell, so the window is as tall as the longest and never jumps. */}
        <div className="grid px-4 sm:px-5 py-5">
          {HERO_DOUBTS.map((d, i) => (
            <Conversation key={d.question} doubt={d} beat={i === doubt ? beat : -1} />
          ))}
        </div>

        {/* ── Composer ────────────────────────────────────────────────────── */}
        <div className="border-t border-slate-100 dark:border-white/[0.07] px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.04]">
              <span className="text-[12.5px] text-slate-500 dark:text-gray-400 truncate">
                Ask a follow-up…
              </span>
              <span className="ml-auto flex items-center gap-2 text-slate-300 dark:text-gray-600">
                <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} />
                <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
              </span>
            </div>
            <span className="w-10 h-10 rounded-xl bg-[#c8e558] flex items-center justify-center shrink-0" aria-hidden>
              <ArrowUp className="w-4 h-4 text-slate-900" strokeWidth={2.5} />
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {MODES.map((m, i) => (
              <span
                key={m}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11.5px] font-medium border',
                  i === 0
                    ? 'border-slate-900 dark:border-white/70 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-gray-400'
                )}
              >
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One question and its reply. `beat` is how far it has got; -1 means another doubt is on. */
function Conversation({ doubt, beat }: { doubt: HeroDoubt; beat: number }) {
  // Parts appear one after another but leave together, at once, so two doubts never show through each other
  const from = (at: number) =>
    cn(beat >= at ? 'opacity-100 translate-y-0 transition duration-500 ease-out' : 'opacity-0 translate-y-1.5');

  return (
    <div aria-hidden={beat < 0} className={cn('[grid-area:1/1] space-y-4', beat < 0 && 'invisible')}>
      <div className={cn('flex justify-end', from(0))}>
        <p className="max-w-[86%] rounded-2xl rounded-tr-sm bg-slate-800 dark:bg-gray-200 px-4 py-2.5 text-[13px] leading-relaxed text-white dark:text-slate-900">
          {doubt.question}
        </p>
      </div>

      <div className={cn('flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-gray-400', from(THINKING))}>
        <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
        <span>{beat === THINKING ? 'Thinking…' : 'Thought for 6 steps'}</span>
      </div>

      <div className="relative">
        {/* The reply on its way */}
        {(beat === 0 || beat === THINKING) && (
          <div className="absolute inset-x-0 top-1.5 space-y-3 motion-safe:animate-pulse" aria-hidden>
            {['w-full', 'w-[92%]', 'w-[58%]'].map((w) => (
              <span key={w} className={cn('block h-2.5 rounded-full bg-slate-100 dark:bg-white/[0.07]', w)} />
            ))}
          </div>
        )}
        <div className={cn('space-y-2 text-[13px] leading-[1.65] text-slate-700 dark:text-gray-300', from(ANSWERED))}>
          <p>{doubt.answer}</p>
          <p className="font-medium text-slate-900 dark:text-white">{doubt.key}</p>
        </div>
      </div>

      <div className={cn('rounded-xl border border-amber-200/70 dark:border-amber-400/20 bg-amber-50/70 dark:bg-amber-400/[0.07] px-3.5 py-2.5', from(COMPLETE))}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-400/90">
          Common mistake
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-700 dark:text-gray-300">{doubt.mistake}</p>
      </div>

      {/* Source list — same treatment as AssistantReply's "N results". */}
      <div className={from(COMPLETE)}>
        <p className="text-[11.5px] text-slate-500 dark:text-gray-400 mb-1.5">{doubt.sources.length} results</p>
        <div className="space-y-1">
          {doubt.sources.map((s) => {
            const Icon = s.kind === 'notebook' ? NotebookPen : BookText;
            return (
              <div key={s.label} className="flex items-center gap-2 text-[12.5px] text-slate-600 dark:text-gray-300">
                <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-500" strokeWidth={1.75} />
                <span className="truncate underline decoration-slate-200 dark:decoration-white/15 underline-offset-[3px]">
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
