import { useCallback, useEffect, useRef, useState } from 'react';
import type { LibraryCompanionHandle } from '../../components/documents/LibraryCompanionStage';
import type { CompanionSpeech } from '../../lib/companionGuide';
import type { Recommendation } from '../../lib/api/library';
import { adviceToGive, companionBrain, markAdviceGiven, PRIORITY } from '../../lib/companion/brain';
import type { Emotion } from '../../lib/companion/emotions';
import { onCompanionEvent, takeKeptEvent, type CompanionEvent } from '../../lib/companion/events';
import { thought } from '../../lib/companion/talk';
import type { PairAction, ServerDecision } from '../../lib/api/companionPair';
import { useOwnMind } from './useOwnMind';
import { ANGRY_MS, calmMood, poke, POKE_FEELING, POKE_LINES } from '../../lib/companion/poke';

export type LibraryLine = CompanionSpeech & { id: number; priority: number };
const SLEEP_AFTER_MS = 3 * 60000;
const AWAY_MS = 60000;
const REST_MS = 2600;
const readingTime = (text: string, action: boolean) => Math.min(8000, 2600 + text.length * 55) + (action ? 3500 : 0);

/** The companion reading on the Documents page: what it says, and how it answers the student. */
export function useLibraryCompanion(uid: string | undefined, advice: Recommendation[]) {
  const handle = useRef<LibraryCompanionHandle | null>(null);
  const [line, setLine] = useState<LibraryLine | null>(null);
  const [reading, setReading] = useState(false);
  const lineRef = useRef<LibraryLine | null>(null);
  const timers = useRef<{ line?: number; then?: number; calm?: number }>({});
  const mood = useRef(calmMood);
  const asleep = useRef(false);
  const ids = useRef(0);
  const readingRef = useRef(false);
  const mind = useOwnMind(uid, 'documents');
  const offered = useRef<PairAction | null>(null);
  readingRef.current = reading;

  const say = useCallback((speech: CompanionSpeech, priority: number) => {
    if (lineRef.current && lineRef.current.priority > priority) return false;
    window.clearTimeout(timers.current.line);
    const next = { ...speech, priority, id: ++ids.current };
    lineRef.current = next;
    setLine(next);
    timers.current.line = window.setTimeout(() => {
      lineRef.current = null;
      setLine(null);
    }, readingTime(speech.text, !!speech.action));
    return true;
  }, []);
  const hush = useCallback(() => {
    window.clearTimeout(timers.current.line);
    lineRef.current = null;
    setLine(null);
  }, []);
  const feel = useCallback((emotion: Emotion, then?: Emotion) => {
    window.clearTimeout(timers.current.then);
    handle.current?.feel(emotion);
    if (then) timers.current.then = window.setTimeout(() => handle.current?.feel(then), 2100);
  }, []);
  const wake = useCallback(() => {
    if (!asleep.current) return;
    asleep.current = false;
    handle.current?.sleep(false);
  }, []);

  /** Says and shows what the shared mind decided. Sitting with a book it has no gestures, only its face. */
  const voice = useCallback((d: ServerDecision, priority: number, keep?: CompanionSpeech['action']) => {
    const one = d.lines[0] ?? d.reactions?.[0];
    if (!one || !readingRef.current) return false;
    const own = keep ? null : mind.offer(d.action);
    if (d.lines.length) {
      if (!say({ text: d.lines[0].text, tone: ['celebrating', 'proud', 'happy', 'excited'].includes(one.emotion) ? 'happy' : 'friendly', action: keep ?? (own ? { label: own.label, id: 'offer' } : undefined) }, priority)) return false;
      offered.current = own;
      mind.said(d.lines[0].text);
    }
    wake();
    feel(one.emotion);
    return true;
  }, [feel, mind, say, wake]);

  const react = useCallback((e: CompanionEvent) => {
    if (e.type !== 'assessment_completed' && mind.hushed()) return false;
    const r = companionBrain.react(e, { now: Date.now(), inAssessment: false });
    if (!r) return false;
    const own = () => {
      // Something more important is being said: neither the face nor the words may cut in
      if (r.text && !say({ text: r.text, tone: r.tone, ...(e.type === 'long_study_session' ? { action: { label: 'Take a break', id: 'break' as const } } : {}) }, r.priority)) return;
      if (r.text) mind.said(r.text);
      wake();
      feel(r.emotion, r.then);
    };
    const about = thought(e);
    if (!about) own();
    else void mind.think(about).then((d) => (d === 'own_words' ? own() : d === 'quiet' ? undefined : voice(d, r.priority)));
    return true;
  }, [feel, mind, say, voice, wake]);

  useEffect(() => onCompanionEvent((e) => (readingRef.current ? react(e) : false)), [react]);

  // Sat down with its book: first what the student just did, else one piece of advice
  const adviceRef = useRef(advice);
  adviceRef.current = advice;
  const greeted = useRef(false);
  const ready = reading && advice.length > 0;
  useEffect(() => {
    if (!reading || !uid || greeted.current) return;
    const timer = window.setTimeout(() => {
      const kept = takeKeptEvent();
      if (kept && react(kept)) {
        greeted.current = true;
        return;
      }
      const next = adviceToGive(uid, adviceRef.current);
      if (!next || mind.hushed()) return;
      greeted.current = true;
      markAdviceGiven(uid, next.id);
      const exam = next.kind === 'EXAM_APPROACHING';
      const label = next.actions[0]?.label ?? '';
      const button = label && label.length <= 36 ? { label, id: 'advice' as const } : undefined;
      const rank = exam ? PRIORITY.exam : PRIORITY.advice;
      const own = () => {
        const text = companionBrain.say(`advice:${next.kind}`, next.speech);
        if (!say({ text, tone: exam ? 'alert' : 'friendly', action: button }, rank)) return;
        spoken.current = next;
        mind.said(text);
        feel(exam ? 'focused' : next.kind === 'STRETCH' ? 'proud' : 'encouraging');
      };
      const kind = next.kind === 'WEAK_TOPIC' ? 'weak_topic' : next.kind === 'SMALLER_STEP' ? 'struggling' : null;
      if (!kind) return own();
      void mind.think({ event: kind, data: next.topic ? { topic: next.topic.slice(0, 80) } : {} }).then((d) => {
        if (d === 'own_words') own();
        else if (d !== 'quiet' && voice(d, rank, button)) spoken.current = next;
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [reading, ready, uid, feel, mind, react, say, voice]);
  const spoken = useRef<Recommendation | null>(null);

  const onPoke = useCallback(() => {
    if (!readingRef.current) return;
    const { mood: next, stage } = poke(mood.current, Date.now(), asleep.current);
    mood.current = next;
    wake();
    if (!stage) return;
    feel(POKE_FEELING[stage]);
    hush(); // a poke is answered at once
    say({ text: companionBrain.say(`poke:${stage}`, POKE_LINES[stage]), tone: stage === 'angry' ? 'angry' : 'surprised' }, PRIORITY.reaction);
    if (stage !== 'angry') return;
    window.clearTimeout(timers.current.calm);
    timers.current.calm = window.setTimeout(() => {
      feel('happy');
      say({ text: companionBrain.say('poke:calm', POKE_LINES.calm), tone: 'friendly' }, PRIORITY.reaction);
    }, ANGRY_MS);
  }, [feel, hush, say, wake]);

  // Eyes follow the pointer while it moves; nobody there for a while, and it nods off
  useEffect(() => {
    let rest = 0;
    let sleep = 0;
    let frame = 0;
    let hiddenAt = 0;
    const settle = () => {
      window.clearTimeout(sleep);
      sleep = window.setTimeout(() => {
        if (!readingRef.current || document.hidden || lineRef.current) return settle();
        asleep.current = true;
        handle.current?.notice(null);
        handle.current?.sleep(true);
      }, SLEEP_AFTER_MS);
    };
    const active = () => {
      wake();
      settle();
    };
    const move = (e: PointerEvent) => {
      active();
      if (e.pointerType !== 'mouse' || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        handle.current?.notice({ x: e.clientX, y: e.clientY });
        window.clearTimeout(rest);
        rest = window.setTimeout(() => handle.current?.notice(null), REST_MS);
      });
    };
    const visibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS && readingRef.current) {
        wake();
        react({ type: 'student_returned', minutes: Math.round((Date.now() - hiddenAt) / 60000) });
      }
    };
    settle();
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('keydown', active);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      [rest, sleep].forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('keydown', active);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [react, wake]);

  useEffect(() => () => Object.values(timers.current).forEach((t) => window.clearTimeout(t)), []);

  return { handle, line, hush, onPoke, onReading: useCallback(() => setReading(true), []), reading, spoken, runOffer: useCallback(() => { if (offered.current) void mind.run(offered.current).catch(() => {}); }, [mind]) };
}
