import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenCheck, Pause, Play } from 'lucide-react';
import VoiceWaveform from '../chat/VoiceWaveform';
import type { VoiceState } from '../../hooks/useVoiceSession';
import { cn } from '../../lib/utils';
import { VOICE_CLIP, VOICE_ENTRIES, VOICE_MOMENTS, VOICE_PEAKS } from './voiceConversation';

/**
 * A recorded voice session, replayed with the product's own waveform and state wording.
 *
 * Everything shown is driven by the audio's clock: the state label, which line is being spoken,
 * the lookups and the interruption. There is no separate animation script to drift out of step.
 *
 * Playback starts on a click only. Browsers block sound without a gesture, and a clip that seems
 * to play but is muted is worse than one that waits. No microphone is requested here.
 */

/** Same words the voice screen uses for each state; see COPY in chat/VoiceMode.tsx. */
const TITLES: Partial<Record<VoiceState, string>> = {
  IDLE: 'Hear a real conversation',
  LISTENING: 'I’m listening',
  USER_SPEAKING: 'Listening to you…',
  SEARCHING: 'Searching syllabus & notes…',
  AI_SPEAKING: 'Sadhya is speaking',
  INTERRUPTED: 'Go ahead',
};

/** When the student cut in, and how long the "Go ahead" beat is held on screen. */
const INTERRUPTED_AT = VOICE_ENTRIES.find((e) => e.kind === 'line' && e.cutOff)!.end;
const INTERRUPTED_HOLD = 1.2;

function stateAt(t: number): VoiceState {
  if (t >= INTERRUPTED_AT && t < INTERRUPTED_AT + INTERRUPTED_HOLD) return 'INTERRUPTED';
  const now = VOICE_ENTRIES.find((e) => t >= e.start && t < e.end);
  if (!now) return 'LISTENING';
  if (now.kind === 'lookup') return 'SEARCHING';
  return now.who === 'you' ? 'USER_SPEAKING' : 'AI_SPEAKING';
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const VoiceOrbDemo: React.FC<{ className?: string; children?: React.ReactNode }> = ({ className, children }) => {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playingRef = useRef(false);
  playingRef.current = playing;

  const started = playing || time > 0;
  const state: VoiceState = started ? stateAt(time) : 'IDLE';

  const playFrom = useCallback(async (at?: number) => {
    const el = audioRef.current;
    if (!el) return;
    if (!ctxRef.current) {
      try {
        const Ctor = window.AudioContext || (window as any).webkitAudioContext;
        const ctx: AudioContext = new Ctor();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        ctx.createMediaElementSource(el).connect(analyser);
        analyser.connect(ctx.destination);
        ctxRef.current = ctx;
        analyserRef.current = analyser;
      } catch {
        // The clip still plays without an analyser; only the waveform goes quiet.
      }
    }
    try {
      if (ctxRef.current?.state === 'suspended') await ctxRef.current.resume();
      if (at !== undefined) { el.currentTime = at; setTime(at); }
      await el.play();
      setFailed(false);
    } catch (err: any) {
      // AbortError is a pause or seek landing before playback began, not a failure.
      if (err?.name !== 'AbortError') setFailed(true);
    }
  }, []);

  const toggle = () => (playing ? audioRef.current?.pause() : void playFrom());

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setTime(audioRef.current?.currentTime ?? 0), 60);
    return () => window.clearInterval(id);
  }, [playing]);

  useEffect(() => () => { void ctxRef.current?.close().catch(() => {}); }, []);

  const readSpectrum = useCallback((out: Uint8Array): boolean => {
    if (!playingRef.current || !analyserRef.current) return false;
    analyserRef.current.getByteFrequencyData(out as Uint8Array<ArrayBuffer>);
    return true;
  }, []);

  const bars = useMemo(() => VOICE_PEAKS.map((peak, i) => {
    const at = ((i + 0.5) / VOICE_PEAKS.length) * VOICE_CLIP.duration;
    const you = VOICE_ENTRIES.some((e) => e.kind === 'line' && e.who === 'you' && at >= e.start - 0.3 && at < e.end + 0.3);
    return { peak, at, you };
  }), []);

  return (
    <div className={cn('grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-10 lg:gap-16', className)}>
      <div className="order-2 lg:order-1">
      <ol className="border-t border-slate-200 dark:border-white/10">
        {VOICE_MOMENTS.map((m) => {
          const active = started && time >= m.at && time < m.until;
          return (
            <li key={m.title} className="border-b border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => void playFrom(m.at)}
                aria-label={`Play from ${clock(m.at)}: ${m.title}`}
                className="group w-full py-5 grid grid-cols-[3rem_1fr] text-left cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#186a52] dark:focus-visible:outline-[#c8e558]"
              >
                <span className={cn('pt-0.5 text-[13px] tabular-nums transition-colors',
                  active ? 'font-semibold text-[#186a52] dark:text-[#c8e558]' : 'text-slate-500 dark:text-gray-400')}>
                  {clock(m.at)}
                </span>
                <span>
                  <span className={cn('block text-[16px] font-semibold transition-colors group-hover:text-[#186a52] dark:group-hover:text-[#c8e558]',
                    active ? 'text-[#186a52] dark:text-[#c8e558]' : 'text-slate-900 dark:text-white')}>
                    {m.title}
                  </span>
                  <span className="mt-1 block text-[14.5px] leading-relaxed text-slate-500 dark:text-gray-400">{m.body}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {children && <div className="mt-8">{children}</div>}
      </div>

      <div className="order-1 lg:order-2 min-w-0">
        <VoiceWaveform state={playing ? state : 'LISTENING'} readSpectrum={readSpectrum} className="w-full h-36 sm:h-44" />
        <p className="mt-1 text-center text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">
          {failed ? 'The recording could not play. Please try again.' : TITLES[state]}
        </p>

        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? 'Pause the conversation' : 'Play the conversation'}
            className="shrink-0 w-12 h-12 rounded-full grid place-items-center bg-slate-900 text-white dark:bg-[#c8e558] dark:text-slate-950 hover:opacity-90 active:scale-95 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#186a52] dark:focus-visible:outline-white"
          >
            {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 translate-x-px" />}
          </button>

          {/* You above the line, Sadhya below it. The range input on top carries mouse, touch and keys. */}
          <div className="relative flex-1 min-w-0 h-14 rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[#186a52] dark:has-[:focus-visible]:outline-[#c8e558]">
            <div className="absolute inset-0 flex items-stretch gap-px sm:gap-0.5" aria-hidden="true">
              {bars.map((b) => (
                <span key={b.at} className="relative flex-1">
                  <span
                    className={cn('absolute inset-x-0 rounded-full transition-colors', b.you ? 'bottom-1/2' : 'top-1/2',
                      started && b.at <= time
                        ? b.you ? 'bg-slate-900 dark:bg-white' : 'bg-[#8ba32b] dark:bg-[#c8e558]'
                        : b.you ? 'bg-slate-300 dark:bg-white/25' : 'bg-[#8ba32b]/35 dark:bg-[#c8e558]/30')}
                    style={{ height: `${Math.max(3, b.peak * 0.48)}%` }}
                  />
                </span>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={VOICE_CLIP.duration}
              step={0.1}
              value={Math.min(time, VOICE_CLIP.duration)}
              onChange={(e) => {
                const at = Number(e.target.value);
                setTime(at);
                if (audioRef.current) audioRef.current.currentTime = at;
              }}
              aria-label="Position in the conversation"
              aria-valuetext={`${clock(time)} of ${clock(VOICE_CLIP.duration)}`}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          <span className="shrink-0 w-9 text-right text-[13px] tabular-nums text-slate-500 dark:text-gray-400">
            {clock(started ? time : VOICE_CLIP.duration)}
          </span>
        </div>

        <ol className="mt-7 space-y-3">
          {VOICE_ENTRIES.map((e) => {
            const reached = !started || time >= e.start;
            const speaking = playing && time >= e.start && time < e.end;
            if (e.kind === 'lookup') {
              return (
                <li key={e.start} className={cn('flex items-center gap-2 pl-[4.25rem] text-[13px] text-slate-500 dark:text-gray-400 transition-opacity', !reached && 'opacity-40')}>
                  <BookOpenCheck className="w-3.5 h-3.5 shrink-0 text-[#186a52] dark:text-[#c8e558]" aria-hidden="true" />
                  {e.text}
                </li>
              );
            }
            const words = e.text.split(' ');
            // Words are lit evenly across the line's measured start and end.
            const lit = speaking ? Math.ceil(((time - e.start) / (e.end - e.start)) * words.length) : words.length;
            return (
              <li key={e.start} className={cn('grid grid-cols-[3.75rem_1fr] gap-x-2 text-[14.5px] leading-relaxed transition-opacity', !reached && 'opacity-40')}>
                <span className={cn('font-semibold', e.who === 'you' ? 'text-slate-900 dark:text-white' : 'text-[#647a12] dark:text-[#c8e558]')}>
                  {e.who === 'you' ? 'You' : 'Sadhya'}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  <span className={cn(speaking && 'text-slate-900 dark:text-white')}>{words.slice(0, lit).join(' ')}</span>
                  {lit < words.length && <span className="opacity-40"> {words.slice(lit).join(' ')}</span>}
                  {e.cutOff && <span className="text-slate-500 dark:text-gray-400"> — stops, because you spoke</span>}
                </span>
              </li>
            );
          })}
        </ol>

        <p className="mt-6 text-[12.5px] leading-relaxed text-slate-500 dark:text-gray-400">
          Recorded with the voice students talk to. The student here is an AI voice asking our questions.
          Sadhya’s replies are unedited; the greeting is left out and the wait during lookups is shortened.
        </p>
      </div>

      <audio
        ref={audioRef}
        src={VOICE_CLIP.src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setTime(0); if (audioRef.current) audioRef.current.currentTime = 0; }}
      />
    </div>
  );
};

export default VoiceOrbDemo;
