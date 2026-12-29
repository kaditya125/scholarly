import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import VoiceWaveform from '../chat/VoiceWaveform';
import type { VoiceState } from '../../hooks/useVoiceSession';
import { VOICE_CLIP, VOICE_ENTRIES } from './voiceConversation';
import { tellDuo } from '../../lib/landingGuide/events';

/**
 * A recorded voice session, replayed with the product's own waveform and state wording.
 *
 * Everything shown is driven by the audio's clock: the state label and the one line being
 * spoken. Deliberately nothing else: a fuller version with a transcript and timeline was tried and
 * felt cluttered next to the orb.
 *
 * Playback starts on a click only. Browsers block sound without a gesture, and a clip that seems
 * to play but is muted is worse than one that waits. No microphone is requested here.
 */

/** Same words the voice screen uses for each state; see COPY in chat/VoiceMode.tsx. */
const TITLES: Partial<Record<VoiceState, string>> = {
  IDLE: 'Listening…',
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

export const VoiceOrbDemo: React.FC<{ className?: string }> = ({ className }) => {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playingRef = useRef(false);
  playingRef.current = playing;

  const state: VoiceState = playing ? stateAt(time) : 'IDLE';
  // The latest entry wins, so the student's line takes over the moment they cut in.
  const line = playing ? VOICE_ENTRIES.filter((e) => time >= e.start && time < e.end + 0.6).pop() : undefined;

  const play = useCallback(async () => {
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
      el.currentTime = 0;
      setTime(0);
      await el.play();
      setFailed(false);
    } catch (err: any) {
      // AbortError is a pause or seek landing before playback began, not a failure.
      if (err?.name !== 'AbortError') {
        setFailed(true);
        tellDuo({ type: 'voice-failed' });
      }
    }
  }, []);

  const toggle = () => (playing ? audioRef.current?.pause() : void play());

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

  return (
    <div className={className}>
      <div className="flex items-center justify-center gap-2 text-[12.5px] font-semibold text-slate-400 dark:text-slate-500">
        <span className="w-1.5 h-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558]" />
        Voice mode
      </div>

      <VoiceWaveform state={playing ? state : 'LISTENING'} readSpectrum={readSpectrum} className="w-full h-48 sm:h-56" />

      <div className="text-center">
        <p className="text-[14.5px] font-semibold text-slate-800 dark:text-slate-100">
          {failed ? 'The recording could not play. Please try again.' : TITLES[state]}
        </p>

        <button
          type="button"
          data-duo="voice-play"
          onClick={toggle}
          className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-200 dark:border-white/15
                     text-[13px] font-semibold text-slate-700 dark:text-slate-200
                     hover:bg-slate-100 dark:hover:bg-white/[0.06] active:scale-98 transition-all cursor-pointer shadow-2xs"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#186a52] dark:text-[#c8e558]" />}
          {playing ? 'Stop' : 'Hear a real conversation'}
        </button>

        {/* One slot, tall enough for the longest line, so nothing moves when playback starts. */}
        <p className={`mt-3 mx-auto max-w-[26rem] min-h-[4.5rem] leading-relaxed ${playing ? 'text-[14px] text-slate-600 dark:text-gray-300' : 'text-[12px] text-slate-500 dark:text-slate-400'}`}>
          {playing
            ? line && `${line.text}${line.kind === 'line' && line.cutOff ? ' —' : ''}`
            : 'Sadhya’s own replies, with waits shortened. The student is an AI voice.'}
        </p>
      </div>

      <audio
        ref={audioRef}
        src={VOICE_CLIP.src}
        preload="none"
        onPlay={() => {
          setPlaying(true);
          tellDuo({ type: 'voice-started' });
        }}
        onPause={(e) => {
          setPlaying(false);
          // Browsers also pause a clip that has just finished
          if (!e.currentTarget.ended) tellDuo({ type: 'voice-stopped' });
        }}
        onEnded={() => {
          setPlaying(false);
          tellDuo({ type: 'voice-ended' });
        }}
      />
    </div>
  );
};

export default VoiceOrbDemo;
