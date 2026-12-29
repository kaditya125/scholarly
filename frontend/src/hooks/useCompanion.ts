import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { MascotActionName, StudentMascotHandle } from '../components/dashboard/StudentMascotStage';
import { NAV_OPENED_EVENT, stepHint } from '../lib/companionMoments';
import {
  angryMs,
  calmDownReply,
  calmMood,
  guideKeyFor,
  guideText,
  lookPointFor,
  nextSurpriseHint,
  noticeableAt,
  notificationSpeech,
  OPEN_NOTIFICATIONS_EVENT,
  pointTowards,
  readSurprises,
  saveSurprises,
  STEP_SPEECH,
  SURPRISE_COUNT,
  touchReply,
  type CompanionSpeech,
  type SurpriseId,
  type TouchZone,
} from '../lib/companionGuide';
import { useNotificationStore } from '../lib/store/useNotificationStore';
import { adviceToGive, companionBrain, markAdviceGiven, PRIORITY } from '../lib/companion/brain';
import { EMOTIONS, type Emotion } from '../lib/companion/emotions';
import { onCompanionEvent, takeKeptEvent, type CompanionEvent } from '../lib/companion/events';
import { useCompanionBrief } from './ai/usePersonalLibrary';
import { openActivities, useCompanionAction } from './companion/useCompanionAction';
import { useOwnMind } from './companion/useOwnMind';
import type { PairAction, ServerDecision } from '../lib/api/companionPair';
import { thought } from '../lib/companion/talk';

/** Higher wins: a tip never talks over a message or a test result. */
const enum Priority { Tip, Reply, Alert, Result }

type Line = CompanionSpeech & { id: number; priority: Priority };

const TIP_REPEAT_MS = 25000;
const TIP_GAP_MS = 1500;
const HOVER_SETTLE_MS = 380;
/** Long enough to ignore a pointer passing over, short enough to feel attentive. */
const NOTICE_MS = 140;
/** Kept while the pointer crosses the gap between two cards. */
const LOOK_BACK_MS = 260;
const IDLE_MS = 60000;
const AWAY_MS = 60000;

/** Unread messages already announced, so returning to the dashboard does not repeat them. */
let announcedUnread = 0;
let firstSyncAt = 0;

const readingTime = (text: string) => Math.min(8000, 2600 + text.length * 55);

/** The companion's personality: what it says and does about everything that happens on the dashboard. */
export function useCompanion(
  uid: string | undefined,
  mascotRef: RefObject<StudentMascotHandle | null>,
  slotRef: RefObject<HTMLElement | null>,
) {
  const [speech, setSpeech] = useState<Line | null>(null);
  const [found, setFound] = useState<SurpriseId[]>([]);
  const lineRef = useRef<Line | null>(null);
  const waitingRef = useRef<Line | null>(null);
  const lineTimer = useRef<number | null>(null);
  const idRef = useRef(0);
  const moodRef = useRef(calmMood);
  const calmTimer = useRef<number | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const foundRef = useRef<SurpriseId[]>([]);
  const [isReady, setIsReady] = useState(false);
  const mind = useOwnMind(uid, 'dashboard');
  const offered = useRef<PairAction | null>(null);

  useEffect(() => {
    foundRef.current = uid ? readSurprises(uid) : [];
    setFound(foundRef.current);
  }, [uid]);

  const show = useCallback((line: Line | null) => {
    if (lineTimer.current != null) window.clearTimeout(lineTimer.current);
    lineRef.current = line;
    setSpeech(line);
    if (!line) return;
    const time = readingTime(line.text) + (line.action || line.note ? 2500 : 0);
    lineTimer.current = window.setTimeout(() => {
      const next = waitingRef.current;
      waitingRef.current = null;
      show(next);
    }, time);
  }, []);

  const say = useCallback((s: CompanionSpeech, priority: Priority) => {
    const line: Line = { ...s, priority, id: ++idRef.current };
    if (lineRef.current && lineRef.current.priority > priority) {
      // Tips can be skipped; anything else waits its turn
      if (priority > Priority.Tip && priority >= (waitingRef.current?.priority ?? 0)) waitingRef.current = line;
      return;
    }
    show(line);
  }, [show]);

  const act = useCallback((clips: MascotActionName[], opts?: { afterCurrent?: boolean; hint?: boolean }) => {
    mascotRef.current?.playReaction(clips, opts);
  }, [mascotRef]);

  /** Acts an emotion out, and keeps its face for a moment after the gesture. */
  const feel = useCallback((emotion: Emotion, opts?: { afterCurrent?: boolean }) => {
    act(EMOTIONS[emotion].clips, opts);
    mascotRef.current?.express(emotion);
  }, [act, mascotRef]);

  /** Says and does what the shared mind decided; without words it is only a gesture. */
  const voice = useCallback((d: ServerDecision, rank: Priority, keep?: CompanionSpeech['action']) => {
    const one = d.lines[0] ?? d.reactions?.[0];
    if (!one) return;
    act(one.gesture ? [one.gesture as MascotActionName] : EMOTIONS[one.emotion].clips, { afterCurrent: true });
    mascotRef.current?.express(one.emotion);
    if (!d.lines.length) return;
    const own = keep ? null : mind.offer(d.action);
    offered.current = own;
    say({ text: d.lines[0].text, tone: one.emotion === 'celebrating' || one.emotion === 'proud' || one.emotion === 'happy' || one.emotion === 'excited' ? 'happy' : 'friendly', action: keep ?? (own ? { label: own.label, id: 'offer' } : undefined) }, rank);
    mind.said(d.lines[0].text);
  }, [act, mascotRef, mind, say]);

  const react = useCallback((e: CompanionEvent): boolean => {
    // Asked to be quiet: only the result of a test they just took is worth a word
    if (e.type !== 'assessment_completed' && mind.hushed()) return false;
    const r = companionBrain.react(e, { now: Date.now(), inAssessment: false });
    if (!r) return false;
    const rank = r.priority >= PRIORITY.achievement ? Priority.Result : r.priority >= PRIORITY.advice ? Priority.Alert : Priority.Reply;
    const own = () => {
      feel(r.emotion, { afterCurrent: true });
      if (r.then) act(EMOTIONS[r.then].clips, { afterCurrent: true });
      if (!r.text) return;
      say({ text: r.text, tone: r.tone, ...(e.type === 'long_study_session' ? { action: { label: 'Take a break', id: 'break' as const } } : {}) }, rank);
      mind.said(r.text);
    };
    const about = thought(e);
    if (!about) own();
    else void mind.think(about).then((d) => (d === 'own_words' ? own() : d === 'quiet' ? undefined : voice(d, rank)));
    return true;
  }, [act, feel, mind, say, voice]);

  const pointAt = useCallback((el: Element | null): MascotActionName => {
    const me = slotRef.current?.querySelector('[data-companion]')?.getBoundingClientRect();
    return me && el ? pointTowards(me, el.getBoundingClientRect()) : 'Point_Right';
  }, [slotRef]);

  /** Records a surprise and returns the line that celebrates it, or nothing if it was already found. */
  const discover = useCallback((id: SurpriseId): string | undefined => {
    if (!uid || foundRef.current.includes(id)) return undefined;
    foundRef.current = [...foundRef.current, id];
    setFound(foundRef.current);
    saveSurprises(uid, foundRef.current);
    if (foundRef.current.length === SURPRISE_COUNT) {
      act(['Celebrate'], { afterCurrent: true });
      return 'You found all my surprises! Best friends now.';
    }
    return `Surprise found: ${foundRef.current.length} of ${SURPRISE_COUNT}`;
  }, [uid, act]);

  const onReady = useCallback(() => {
    setIsReady(true);
    const kept = takeKeptEvent();
    if (kept) react(kept);
  }, [react]);

  useEffect(() => (isReady ? onCompanionEvent(react) : undefined), [isReady, react]);

  // One piece of advice per visit, once the hello is over, and only if it has not been given lately
  const brief = useCompanionBrief().data;
  const runAction = useCompanionAction();
  const adviceRef = useRef<ReturnType<typeof adviceToGive<NonNullable<typeof brief>['recommendations'][number]>>>(null);
  useEffect(() => {
    if (!isReady || !uid || !brief || adviceRef.current) return;
    const timer = window.setTimeout(() => {
      const next = adviceToGive(uid, brief.recommendations);
      if (!next || lineRef.current || mind.hushed()) return;
      adviceRef.current = next;
      markAdviceGiven(uid, next.id);
      const exam = next.kind === 'EXAM_APPROACHING';
      const label = next.actions[0]?.label ?? '';
      const button = label && label.length <= 36 ? { label, id: 'advice' as const } : undefined;
      const own = () => {
        feel(exam ? 'focused' : next.kind === 'STRETCH' ? 'proud' : 'encouraging', { afterCurrent: true });
        const text = companionBrain.say(`advice:${next.kind}`, next.speech);
        say({ text, tone: exam ? 'alert' : 'friendly', action: button }, exam ? Priority.Alert : Priority.Reply);
        mind.said(text);
      };
      const kind = next.kind === 'WEAK_TOPIC' ? 'weak_topic' : next.kind === 'SMALLER_STEP' ? 'struggling' : null;
      if (!kind) return own();
      void mind.think({ event: kind, data: next.topic ? { topic: next.topic.slice(0, 80) } : {} }).then((d) => (d === 'own_words' ? own() : d === 'quiet' ? undefined : voice(d, Priority.Reply, button)));
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [isReady, uid, brief, feel, mind, say, voice]);

  const onTouch = useCallback((zone: TouchZone, walking: boolean) => {
    if (walking) {
      say({ text: 'Aaah! I was walking! You nearly made me fall.', tone: 'surprised', note: discover('walk-trip') }, Priority.Alert);
      return;
    }
    const { mood, reply } = touchReply(moodRef.current, zone, Date.now());
    moodRef.current = mood;
    if (!reply) return;
    act(reply.clips);
    mascotRef.current?.express(reply.feeling);
    say({ ...reply.speech, note: reply.surprise && discover(reply.surprise) }, Priority.Alert);
    if (mood.angryUntil) {
      if (calmTimer.current != null) window.clearTimeout(calmTimer.current);
      calmTimer.current = window.setTimeout(() => {
        const calm = calmDownReply();
        act(calm.clips, { afterCurrent: true });
        mascotRef.current?.express(calm.feeling);
        say(calm.speech, Priority.Reply);
      }, angryMs);
    }
  }, [act, discover, mascotRef, say]);

  const onSpin = useCallback((turns: number) => {
    if (turns >= 2) {
      act(['Dizzy']);
      say({ text: 'Everything is spinning… how many of you are there?', tone: 'surprised', note: discover('dizzy') }, Priority.Alert);
    } else if (turns >= 0.6) {
      say({ text: 'Wheee! Spin me again, faster!', tone: 'happy', note: discover('spin') }, Priority.Alert);
    }
  }, [act, discover, say]);

  // The side menu opens: on desktop it shoves the companion, on phones it slides over the page
  useEffect(() => {
    const onNavOpened = (e: Event) => {
      if ((e as CustomEvent).detail?.drawer) {
        act(['Point_Left'], { hint: true });
        return;
      }
      act(['Stumble']);
      say({ text: 'Whoa! That menu pushed me! Okay… where shall we go?', tone: 'surprised', note: discover('shove') }, Priority.Alert);
    };
    window.addEventListener(NAV_OPENED_EVENT, onNavOpened);
    return () => window.removeEventListener(NAV_OPENED_EVENT, onNavOpened);
  }, [act, discover, say]);

  // Point at and explain whatever the student rests the pointer (or keyboard focus) on
  useEffect(() => {
    const spokenAt = new Map<string, number>();
    let lastTipAt = 0;
    const explain = (el: Element | null) => {
      if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
      const hit = guideKeyFor(el);
      if (!hit) return;
      hoverTimer.current = window.setTimeout(() => {
        const now = Date.now();
        const text = guideText(hit.key);
        if (!text || !hit.target.isConnected || now - lastTipAt < TIP_GAP_MS) return;
        if (now - (spokenAt.get(hit.key) ?? -Infinity) < TIP_REPEAT_MS) return;
        if (moodRef.current.angryUntil > now) return;
        lastTipAt = now;
        spokenAt.set(hit.key, now);
        act([pointAt(hit.target)], { hint: true });
        say({ text, tone: 'friendly' }, Priority.Tip);
      }, HOVER_SETTLE_MS);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') explain(e.target as Element);
    };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (el?.matches?.(':focus-visible')) explain(el);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', focus);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
    };
  }, [act, pointAt, say]);

  // Look at the control or card under the pointer; over blank space keep to the natural idle
  useEffect(() => {
    let timer = 0;
    let noticed: Element | null = null;
    let scrollTimer = 0;
    let pointer: { x: number; y: number } | null = null;
    const notice = (el: Element | null, from: { x: number; y: number }, moved = false) => {
      if (el === noticed && !moved) return;
      noticed = el;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        mascotRef.current?.lookAt(el?.isConnected ? lookPointFor(el.getBoundingClientRect(), from) : null);
      }, el ? NOTICE_MS : LOOK_BACK_MS);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer = { x: e.clientX, y: e.clientY };
      notice(noticeableAt(e.target as Element), pointer);
    };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (!el?.matches?.(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      notice(noticeableAt(el), { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
    };
    const away = () => {
      pointer = null;
      notice(null, { x: 0, y: 0 });
    };
    // Scrolling moves things under a still pointer: look again once it stops
    const scrolled = () => {
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        if (pointer) notice(noticeableAt(document.elementFromPoint(pointer.x, pointer.y)), pointer, true);
      }, 140);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', focus);
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    document.documentElement.addEventListener('pointerleave', away);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(scrollTimer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('scroll', scrolled, { capture: true });
      document.documentElement.removeEventListener('pointerleave', away);
    };
  }, [mascotRef]);

  // Messages: a nudge for the ones waiting, a bigger reaction when one arrives live
  const unread = useNotificationStore((s) => s.unreadCount);
  const latestTitle = useNotificationStore((s) => s.notifications.find((n) => !n.isRead && !n.isArchived)?.title);
  useEffect(() => {
    if (!uid) return;
    if (!firstSyncAt) firstSyncAt = Date.now();
    if (unread <= announcedUnread) {
      announcedUnread = unread;
      return;
    }
    const fresh = Date.now() - firstSyncAt > 8000;
    // Give the entrance a moment first
    const timer = window.setTimeout(() => {
      announcedUnread = unread;
      const bell = document.querySelector('[data-guide="notifications"]');
      act(fresh ? ['Surprised', pointAt(bell)] : [pointAt(bell)], { afterCurrent: true });
      say(notificationSpeech(unread, latestTitle, fresh), Priority.Alert);
    }, fresh ? 300 : 3500);
    return () => window.clearTimeout(timer);
  }, [uid, unread, latestTitle, act, pointAt, say]);

  // Quiet for a while, or back from another tab
  useEffect(() => {
    let idle = 0;
    let nudged = false;
    let hiddenAt = 0;
    const restart = () => {
      window.clearTimeout(idle);
      if (nudged) return;
      idle = window.setTimeout(() => {
        if (document.hidden || mind.hushed()) return;
        nudged = true;
        act(['Wave_Greeting'], { hint: true });
        say({ text: 'Hey, I’m still here! Shall we solve one question together?', tone: 'friendly' }, Priority.Reply);
      }, IDLE_MS);
    };
    const visibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
        hiddenAt = 0;
        react({ type: 'student_returned', minutes: 1 });
      }
    };
    restart();
    window.addEventListener('pointermove', restart, { passive: true });
    window.addEventListener('keydown', restart);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearTimeout(idle);
      window.removeEventListener('pointermove', restart);
      window.removeEventListener('keydown', restart);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [act, mind, react, say]);

  useEffect(() => () => {
    [lineTimer, calmTimer, hoverTimer].forEach((t) => t.current != null && window.clearTimeout(t.current));
  }, []);

  /** Getting-started cards: point once the pointer settles, not while it sweeps across the row. */
  const onStepHint = useCallback(({ id, done, card }: { id: string; done: boolean; card: HTMLElement }) => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => {
      act(stepHint(id, done, pointAt(card)), { hint: true });
      const text = done ? 'You’ve already done this one. Nicely done!' : STEP_SPEECH[id];
      if (text) say({ text, tone: done ? 'happy' : 'friendly' }, Priority.Tip);
    }, 140);
  }, [act, pointAt, say]);

  const onSpeechAction = useCallback(() => {
    if (lineRef.current?.action?.id === 'open-notifications') {
      window.dispatchEvent(new Event(OPEN_NOTIFICATIONS_EVENT));
      act(['Nod_Yes'], { afterCurrent: true });
    }
    if (lineRef.current?.action?.id === 'break') openActivities();
    const advised = lineRef.current?.action?.id === 'advice' ? adviceRef.current?.actions[0] : undefined;
    const chosen = lineRef.current?.action?.id === 'offer' ? offered.current : null;
    show(null);
    if (advised) runAction(advised);
    if (chosen) void mind.run(chosen).catch(() => {});
  }, [act, mind, runAction, show]);

  /** Reacts to something the student did on the dashboard itself. */
  const reply = useCallback((clips: MascotActionName[], text: string, tone: CompanionSpeech['tone'] = 'friendly') => {
    act(clips);
    say({ text, tone }, Priority.Reply);
  }, [act, say]);

  const hintSurprise = useCallback(() => {
    reply(['Explain'], nextSurpriseHint(foundRef.current), 'happy');
  }, [reply]);

  return { speech, found, onReady, onTouch, onSpin, onStepHint, onSpeechAction, reply, hintSurprise };
}
