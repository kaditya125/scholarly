import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp, Minus, Settings2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { SpeechBubble } from '../../dashboard/AvatarThoughtBubble';
import { useAuth } from '../../../lib/AuthContext';
import { useTheme } from '../../../lib/ThemeContext';
import { useProfile } from '../../../hooks/api/useProfile';
import { useCompanionBrief } from '../../../hooks/ai/usePersonalLibrary';
import { usePairAction } from '../../../hooks/companion/usePairAction';
import { companionPairApi, type FeedbackKind, type PairAction, type RespondBody, type ServerDecision } from '../../../lib/api/companionPair';
import { adviceToGive, markAdviceGiven } from '../../../lib/companion/brain';
import { onCompanionEvent, Rank, takeKeptEvent, type CompanionEvent } from '../../../lib/companion/events';
import type { SpeechTone } from '../../../lib/companionGuide';
import type { Emotion } from '../../../lib/companion/emotions';
import { markPageSeen, pageSeen, pairEngine, type PairContext, type PairDecision } from '../../../lib/companion/pair/engine';
import { watchForms } from '../../../lib/companion/pair/forms';
import { FORM_PAGES, hasOwnCompanion, isSilent, OPEN_TO_VISITORS, PAGE_GUIDES, pageOf, type PageKey } from '../../../lib/companion/pair/pages';
import { usePlaceOverride } from '../../../lib/companion/pair/place';
import { DEFAULT_PREFS, keepPrefs, langOf, readPrefs, type PairPrefs } from '../../../lib/companion/pair/prefs';
import { unreachable, type PairLine } from '../../../lib/companion/pair/script';
import { askMind } from '../../../lib/companion/mind';
import { COMPANION_KEYS, COMPANIONS, OWLS_PAGES, type CompanionKey } from '../../../lib/companion/registry';
import { sharedTalk, verdict, type Turn } from '../../../lib/companion/talk';
import { DuoDirector, PRIORITY, type Beat } from '../../../lib/landingGuide/director';
import { useNotificationStore } from '../../../lib/store/useNotificationStore';
import { cn } from '../../../lib/utils';
import { headAt, PairFigures, pairWidth, type PairFiguresHandle } from './PairFigures';
import { PairSettings } from './PairSettings';

/**
 * The companions, on every page of the app: mentor, motivator and owl.
 *
 * At rest they are small faces in the corner. They stand up when there is something worth saying or
 * when the student asks, and go back to rest by themselves. What deserves a word is decided in
 * lib/companion/pair/engine.ts and, for questions and results, by the server (POST /companion/respond).
 * Pages with their own companion keep it: there the pair only answers.
 */

type PairBeat = Beat<CompanionKey> & { emotion?: Emotion; gesture?: string; decision?: PairDecision };

const INTRO_MS = 1500;
const ADVICE_MS = 5000;
const LINGER_MS = 1600;
const TYPING_MS = 2500;
const HAPPY: ReadonlySet<Emotion> = new Set<Emotion>(['happy', 'excited', 'celebrating', 'proud']);
const toneOf = (e?: Emotion): SpeechTone => (e && HAPPY.has(e) ? 'happy' : e === 'surprised' ? 'surprised' : 'friendly');
/** How long a wordless reaction stays; the first one of a visit waits up to three seconds for the models. */
const ACT_MS = 5200;
/** Room each face takes in the resting button. */
const FACE_STEP = 24;
/** Pages whose own controls sit where the pair would stand. */
const ON_THE_LEFT: ReadonlySet<PageKey> = new Set<PageKey>(['onboarding', 'teacher_onboarding']);
const RAISED: ReadonlySet<PageKey> = new Set<PageKey>(['chat', 'reader', 'onboarding', 'teacher_onboarding', 'baseline_question', 'welcome', 'consent', 'chats']);
const ADVICE_PAGES: ReadonlySet<PageKey> = new Set<PageKey>(['tests', 'plan', 'report', 'coverage', 'analytics']);

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 768px)');
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
};

export default function CompanionPair() {
  const { user } = useAuth();
  const uid = user && !user.isAnonymous ? user.uid : undefined;
  const { pathname } = useLocation();
  const override = usePlaceOverride();
  const page = override ?? pageOf(pathname);
  // Nothing at all beside a test; what happens in it is kept for the page after (see events.ts)
  if (!page || page === 'test' || (!uid && !OPEN_TO_VISITORS.has(page))) return null;
  // A new person starts with nothing of the last one
  return <Pair key={uid ?? 'visitor'} uid={uid} page={page} />;
}

function Pair({ uid, page }: { uid?: string; page: PageKey }) {
  const isDark = useTheme().theme === 'dark';
  const wide = useWide();
  const { profile } = useProfile();
  const [prefs, setPrefs] = useState<PairPrefs>(() => readPrefs(uid));
  const lang = langOf(prefs, (profile as { preferredLanguage?: string } | undefined)?.preferredLanguage);
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en);

  const [beat, setBeat] = useState<PairBeat | null>(null);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [turns, setTurns] = useState<Turn[]>(() => sharedTalk.turns(uid));
  /** The one the student turned to by touching it. */
  const [to, setTo] = useState<CompanionKey | undefined>();
  /** The owl joins only the talks it has a part in. */
  const [owlHere, setOwlHere] = useState(false);
  const [answer, setAnswer] = useState<PairDecision | null>(null);
  const [thinking, setThinking] = useState(false);
  const [pendingYes, setPendingYes] = useState<PairAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [rated, setRated] = useState<FeedbackKind | null>(null);
  const [text, setText] = useState('');
  const [lingering, setLingering] = useState(false);
  const [everUp, setEverUp] = useState(false);

  const figures = useRef<PairFiguresHandle>(null);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const typedAt = useRef(-Infinity);
  const asking = useRef<AbortController | null>(null);
  const current = useRef<PairDecision | null>(null);
  /** Good news that may still be said after the page has changed, even if it is only next in line. */
  const carried = useRef(false);
  const run = usePairAction(uid);
  /** Into the open talk, and into what every companion knows of it. */
  const addTurns = useCallback((more: Turn[]) => {
    sharedTalk.add(uid, more);
    setTurns((all) => [...all, ...more].slice(-12));
  }, [uid]);
  // Signing out clears it too (AuthContext); no account yet may only mean that it is still loading
  useEffect(() => { if (uid) sharedTalk.clearOthers(uid); }, [uid]);

  const silent = isSilent(page);
  const live = useRef({ page, lang, prefs, open });
  live.current = { page, lang, prefs, open };
  const context = useCallback((): PairContext => ({
    now: Date.now(), hour: new Date().getHours(), page: live.current.page, lang: live.current.lang, prefs: live.current.prefs,
    typing: Date.now() - typedAt.current < TYPING_MS, online: navigator.onLine, signedIn: !!uid,
  }), [uid]);

  /* ── Preferences ── */

  const change = useCallback((p: Partial<PairPrefs>) => {
    setPrefs((old) => {
      const next = { ...old, ...p };
      keepPrefs(uid, next);
      return next;
    });
    if (uid) void companionPairApi.savePreferences(JSON.parse(JSON.stringify(p))).catch(() => {});
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    let on = true;
    // Their choices from another device
    const timer = window.setTimeout(() => companionPairApi.state().then(({ preferences }) => {
      if (!on || !Object.keys(preferences).length) return;
      setPrefs((old) => {
        const next = { ...DEFAULT_PREFS, ...old, ...preferences };
        keepPrefs(uid, next);
        return next;
      });
    }, () => {}), 3000);
    return () => {
      on = false;
      window.clearTimeout(timer);
    };
  }, [uid]);

  /* ── Saying something unasked ── */

  const introduce = useRef<() => void>(() => {});
  const actRef = useRef((_d: { who: CompanionKey; emotion: Emotion; gesture?: string }, _others?: PairDecision['reactions']) => {});
  actRef.current = (one, others = []) => {
    if (one.who === 'owl' || others.some((o) => o.who === 'owl')) setOwlHere(true);
    // The owl may only just have been put on the page
    const now = () => {
      figures.current?.act(one.who, one.emotion, one.gesture);
      others.forEach((o) => figures.current?.react(o.who, o.emotion, o.gesture));
    };
    window.setTimeout(() => {
      if (figures.current) now();
      else whenThere.current = { at: Date.now(), now };
    }, 0);
  };
  /** Their code comes only with the first words of a visit; what they were to do then waits for it. */
  const whenThere = useRef<{ at: number; now: () => void } | null>(null);
  const arrive = useCallback((h: PairFiguresHandle | null) => {
    figures.current = h;
    const waiting = whenThere.current;
    if (!h) return;
    whenThere.current = null;
    if (waiting && Date.now() - waiting.at < 6000) waiting.now();
  }, []);
  const director = useMemo(() => new DuoDirector<CompanionKey>((b) => {
    const next = b as PairBeat | null;
    setBeat(next);
    current.current = next?.decision ?? null;
    if (next) actRef.current({ who: next.who, emotion: next.emotion ?? 'happy', gesture: next.gesture }, next.decision?.reactions);
    else {
      carried.current = false;
      figures.current?.rest();
      window.setTimeout(() => introduce.current(), 400);
    }
  }), []);
  useEffect(() => () => director.stop(), [director]);

  const play = useCallback((d: PairDecision) => {
    if (live.current.open) {
      // They are in the middle of a talk: it belongs there
      if (d.lines.length) {
        setAnswer(d);
        addTurns(d.lines.map((l) => ({ who: l.who, text: l.text })));
        setRated(null);
      }
      const first = d.lines[0] ?? d.reactions[0];
      actRef.current(first, d.reactions.filter((x) => x !== first));
      return true;
    }
    const on = director.play({
      id: `${d.event}:${d.id}`, priority: d.priority, about: d.about, resumes: false,
      beats: d.lines.length
        ? d.lines.map((l): PairBeat => ({ who: l.who, text: l.text, emotion: l.emotion, gesture: (l as { gesture?: string }).gesture, tone: toneOf(l.emotion), decision: d, holdable: true }))
        : [{ who: d.primary, emotion: d.emotion, gesture: d.reactions[0]?.gesture, decision: { ...d, reactions: d.reactions.slice(1) }, ms: ACT_MS } as PairBeat],
    });
    if (on) {
      carried.current = d.travels;
      sharedTalk.add(uid, d.lines.map((l) => ({ who: l.who, text: l.text })));
    }
    return on;
  }, [addTurns, director, uid]);

  const fromServer = useCallback((r: ServerDecision): PairDecision => {
    const d = pairEngine.decision(r.id, r.event, r.source, r.intent, r.lines, r.action, r.priority, false, false, r.reactions ?? []);
    return d;
  }, []);
  const request = useCallback((trigger: RespondBody['trigger'], recent: Turn[] | undefined, signal: AbortSignal, style = live.current.prefs.style, whom?: CompanionKey) =>
    askMind(trigger, { uid: uid!, page: live.current.page, lang: live.current.lang, style, to: whom, recent, unread: Math.min(999, useNotificationStore.getState().unreadCount || 0) }, signal), [uid]);

  const handle = useCallback((e: CompanionEvent): boolean => {
    // The check is being marked: its result is spoken about on the page that shows it
    if (e.type === 'assessment_completed' && live.current.page === 'baseline') return false;
    const ctx = context();
    const out = pairEngine.decide(pairEngine.observe(e, ctx), ctx);
    // Not heard: kept for the next page, or for the companion of this one
    if ('silent' in out) return out.silent !== 'assessment' && out.silent !== 'own_companion';
    if (!out.think) {
      play(out.say);
      return true;
    }
    const at = live.current.page;
    const stop = new AbortController();
    request({ type: 'event', ...out.think }, undefined, stop.signal)
      .then((r) => {
        const v = verdict(r);
        return v === 'quiet' ? null : v === 'use' ? { ...fromServer(r), travels: out.say.travels } : out.say;
      }, () => out.say)
      // The page it was about is gone, or a test has started
      .then((d) => { if (d && (live.current.page === at || (d.travels && !isSilent(live.current.page)))) play(d); });
    return true;
  }, [context, fromServer, play, request]);

  useEffect(() => onCompanionEvent(handle, Rank.Note), [handle]);

  useEffect(() => {
    if (!FORM_PAGES.has(page) || prefs.hidden || prefs.muted) return;
    return watchForms(document, handle);
  }, [handle, page, prefs.hidden, prefs.muted]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.('input, textarea, [contenteditable="true"]') && !el.closest('[data-pair]')) typedAt.current = Date.now();
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);

  useEffect(() => {
    if (!uid) return;
    let known = useNotificationStore.getState();
    return useNotificationStore.subscribe((s) => {
      const more = known.hasLoaded ? s.unreadCount - known.unreadCount : 0;
      known = s;
      if (more > 0) handle({ type: 'notifications_arrived', count: more });
    });
  }, [handle, uid]);

  /* ── Coming to a page ── */

  useEffect(() => {
    if (!carried.current) director.stop();
    asking.current?.abort();
    setPendingYes(null);
    if (isSilent(page)) {
      setOpen(false);
      setSettings(false);
      director.stop();
    }
    // Not before what happened on the page they come from has had its turn
    let done = true;
    introduce.current = () => {
      if (done || director.current || live.current.open) return;
      const out = pairEngine.introduce(context(), pageSeen(uid, page));
      if ('silent' in out || !play(out.say)) return;
      done = true;
      markPageSeen(uid, page);
    };
    const timer = window.setTimeout(() => {
      const kept = isSilent(page) || hasOwnCompanion(page) || page === 'baseline' ? null : takeKeptEvent();
      if (kept && handle(kept)) return;
      done = false;
      introduce.current();
    }, INTRO_MS);
    return () => {
      window.clearTimeout(timer);
      introduce.current = () => {};
    };
  }, [context, director, handle, page, play, uid]);

  /* ── Asking ── */

  const ask = useCallback(async (question: string, style?: PairPrefs['style']) => {
    const q = question.trim().slice(0, 500);
    if (!q) return;
    asking.current?.abort();
    director.stop();
    const stop = new AbortController();
    asking.current = stop;
    const before = turns.slice(-5).map((x) => ({ who: x.who, text: x.text.slice(0, 400) }));
    const whom = to;
    setText('');
    setAnswer(null);
    setPendingYes(null);
    setRated(null);
    setThinking(true);
    addTurns([{ who: 'student', text: q }]);
    figures.current?.think();
    let d: PairDecision;
    try {
      if (!navigator.onLine) throw new Error('offline');
      const trigger = { type: 'question' as const, text: q };
      d = fromServer(uid ? await request(trigger, before, stop.signal, style, whom)
        : await companionPairApi.askAsVisitor({ trigger, page: live.current.page, lang: live.current.lang, recent: before, ...(whom ? { to: whom } : {}) }, stop.signal));
    } catch {
      if (stop.signal.aborted) return void setThinking(false);
      const { page: p, lang: l } = live.current;
      d = pairEngine.decision(`offline-${Date.now()}`, 'question', 'script', 'cannot_help', unreachable(l, PAGE_GUIDES[p].he[l]), null, PRIORITY.asked, false, false);
    }
    if (asking.current !== stop) return;
    setThinking(false);
    if (!d.lines.length) return;
    setAnswer(d);
    addTurns(d.lines.map((x) => ({ who: x.who, text: x.text })));
    actRef.current(d.lines[0] as PairLine & { gesture?: string }, d.reactions);
  }, [addTurns, director, fromServer, request, to, turns, uid]);
  useEffect(() => () => asking.current?.abort(), []);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [turns, thinking, pendingYes, open]);

  const perform = useCallback(async (a: PairAction) => {
    setBusy(true);
    let lines: PairLine[] | null = null;
    try {
      await run(a);
      if (a.requiresConfirmation) lines = [{ who: 'female', emotion: 'happy', text: live.current.lang === 'hi' ? 'Ho gaya!' : 'Done!' }];
    } catch {
      lines = [{ who: 'male', emotion: 'thinking', text: live.current.lang === 'hi' ? 'Yeh abhi nahi ho paya. Kuch badla nahi hai, thodi der mein phir try kijiye.' : 'That didn’t work just now. Try again in a bit.' }];
    }
    setBusy(false);
    setPendingYes(null);
    setAnswer(null);
    if (lines) play(pairEngine.decision(`done-${Date.now()}`, 'action', 'script', 'platform_help', lines, null, PRIORITY.asked, false, false));
    else if (a.id === 'focus') close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, run]);
  const refuse = (a: PairAction) => {
    sharedTalk.decline(uid, a.id);
    setPendingYes(null);
    setAnswer((d) => (d?.action?.id === a.id ? { ...d, action: null } : d));
  };
  const press = (a: PairAction) => {
    if (!a.requiresConfirmation) {
      director.stop();
      return void perform(a);
    }
    // Anything that changes their data is asked about first, in the open card
    setOpen(true);
    setPendingYes(a);
  };

  const rate = (kind: FeedbackKind) => {
    setRated(kind);
    void companionPairApi.feedback(kind, answer?.intent, answer?.source).catch(() => {});
    if (kind === 'simpler') {
      const last = [...turns].reverse().find((x) => x.who === 'student');
      if (last) void ask(last.text, 'simple');
    }
  };

  /* ── Opening and closing ── */

  const show = (whom?: CompanionKey) => {
    setTo(whom);
    // What was just being said moves into the card, where it can be answered or turned down
    const d = current.current;
    if (d && d.event !== 'action') {
      // What was said is in the shared talk already
      setAnswer(d.lines.length ? d : null);
      setRated(null);
    }
    setTurns((all) => (uid ? sharedTalk.turns(uid) : d?.lines.length && d.event !== 'action' ? [...all, ...d.lines.map((l) => ({ who: l.who, text: l.text }))].slice(-12) : all));
    director.stop();
    setOpen(true);
    window.setTimeout(() => (field.current ?? card.current)?.focus({ preventScroll: true }), 60);
  };
  const close = useCallback(() => {
    asking.current?.abort();
    setThinking(false);
    setOpen(false);
    setSettings(false);
    setPendingYes(null);
    window.setTimeout(() => opener.current?.focus({ preventScroll: true }), 60);
  }, []);
  const bodies = wide && !silent && !hasOwnCompanion(page) && !prefs.hidden;
  const speaking = !!beat;
  useEffect(() => {
    if (speaking || open) {
      setEverUp(true);
      setLingering(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setLingering(false);
      setOwlHere(false);
    }, LINGER_MS);
    return () => window.clearTimeout(timer);
  }, [speaking, open]);
  const up = bodies && (speaking || open || lingering);
  const height = open ? 118 : 146;

  const left = ON_THE_LEFT.has(page) && wide;
  const position = cn(
    'fixed flex flex-col pointer-events-none',
    page === 'consent' ? 'z-[110]' : 'z-[55]',
    left ? 'left-5 items-start' : cn('items-end', uid ? 'right-4 sm:right-5' : 'right-[84px] sm:right-[92px]'),
    RAISED.has(page) && !(left && wide) ? 'bottom-24' : 'bottom-4 sm:bottom-5',
    // The dashboard's companion stands in this corner once the page is scrolled
    page === 'dashboard' && '[body:has([data-companion-place=corner])_&]:right-[124px] sm:[body:has([data-companion-place=corner])_&]:right-[176px]',
  );

  if (prefs.hidden) {
    return (
      <div data-pair="hidden" className={position}>
        <button type="button" onClick={() => change({ hidden: false })} aria-label={t('Companions wapas dikhao', 'Show the companions')} title={t('Companions wapas dikhao', 'Show the companions')}
          className="pointer-events-auto h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-slate-200 bg-white opacity-60 hover:opacity-100 focus-visible:opacity-100 dark:border-white/15 dark:bg-[#1c1c1f]">
          <img src={COMPANIONS.female.face} alt="" className="h-full w-full object-cover" />
        </button>
      </div>
    );
  }

  const speech = beat?.text && !open ? beat : null;
  const x = speech ? (bodies ? headAt(speech.who, height, left) : 21 + COMPANION_KEYS.indexOf(speech.who) * FACE_STEP) : 0;
  const width = bodies ? pairWidth(height) : 44 + FACE_STEP * (COMPANION_KEYS.length - 1);
  return (
    <div data-pair={open ? 'open' : speaking ? 'speaking' : 'rest'} data-pair-page={page} className={position}>
      {speech && (
        <div
          className="relative mb-3 w-full"
          onPointerEnter={() => { director.holding = true; }}
          onPointerLeave={() => { director.holding = false; }}
        >
          <div className="absolute bottom-0 w-max" style={left ? { left: Math.max(0, x - 44) } : { right: Math.max(0, width - x - 44) }}>
            <SpeechBubble
              speech={{ text: speech.text!, tone: speech.tone ?? 'friendly', ...(speech.decision?.action ? { action: { label: speech.decision.action.label, id: 'advice' as const } } : {}) }}
              isDarkMode={isDark} align={left ? 'left' : 'right'} maxWidth={wide ? 280 : 250}
              onAction={() => speech.decision?.action && press(speech.decision.action)}
            />
          </div>
        </div>
      )}
      <p className="sr-only" role="status">{speech ? speech.text : ''}</p>

      {bodies && everUp && (
        <div className={cn(up ? 'pointer-events-auto' : 'absolute bottom-0 [&_*]:!pointer-events-none', open && 'mr-2')} style={up ? undefined : left ? { left: 0 } : { right: 0 }} onClick={() => { if (up && !open) show(); }}>
          <PairFigures ref={arrive} up={up} height={height} animated={prefs.animation} isDark={isDark} owl={owlHere || (open && (to === 'owl' || OWLS_PAGES.has(page)))} owlRight={left} onTouch={(who) => { if (live.current.open) setTo((old) => (old === who ? undefined : who)); else show(who); }} />
        </div>
      )}

      {open ? (
        <section
          ref={card} tabIndex={-1} role="dialog" aria-label={t('Aapke companions', 'Your companions')}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
          className="outline-none pointer-events-auto relative w-[min(328px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-[0_10px_30px_rgba(30,41,80,0.14)] dark:border-white/12 dark:bg-[#1c1c1f] dark:text-slate-100"
        >
          <div className="flex items-center gap-0.5 px-1.5 pt-1.5">
            {!settings && !silent && (
              <span role="group" aria-label={t('Kisse poochhna hai', 'Who to ask')} className="mr-auto flex gap-1 pl-1.5">
                {COMPANION_KEYS.map((k) => (
                  <button key={k} type="button" aria-pressed={to === k} aria-label={COMPANIONS[k].title} title={COMPANIONS[k].title} onClick={() => { setTo(to === k ? undefined : k); field.current?.focus({ preventScroll: true }); }}
                    className={cn('h-7 w-7 cursor-pointer overflow-hidden rounded-full bg-[#e6ecd2] transition-opacity dark:bg-[#2a2f1c]', to === k ? 'ring-2 ring-[#8FAE2B] dark:ring-[#c8e558]' : to ? 'opacity-45 hover:opacity-100' : 'opacity-90 hover:opacity-100')}>
                    <img src={COMPANIONS[k].face} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </span>
            )}
            {(settings || silent) && <span className="mr-auto" />}
            <IconButton label="Settings" pressed={settings} onClick={() => setSettings((v) => !v)}><Settings2 className="h-4 w-4" /></IconButton>
            <IconButton label={t('Chhota karo', 'Minimise')} onClick={close}><Minus className="h-4 w-4" /></IconButton>
          </div>
          {settings ? (
            <PairSettings onForgotten={() => { setTurns([]); setAnswer(null); }}
              uid={uid} prefs={prefs} lang={lang} focusing={pairEngine.focusing(Date.now())} onChange={change}
              onFocus={() => {
                const now = Date.now();
                if (pairEngine.focusing(now)) pairEngine.unfocus();
                else {
                  pairEngine.focus(now);
                  if (uid) void companionPairApi.feedback('focus').catch(() => {});
                }
                close();
              }}
              onHide={() => { close(); change({ hidden: true }); }}
            />
          ) : (
            <>
              <div ref={log} aria-live="polite" className="max-h-[38vh] space-y-2.5 overflow-y-auto px-3.5 pb-1 text-[14px] leading-[1.45]">
                {!turns.length && <Line who={OWLS_PAGES.has(page) ? 'owl' : 'male'} text={silent || !uid ? PAGE_GUIDES[page].he[lang] : t('Poochhiye, padhai ya Sadhya ke baare mein.', 'Ask us about your studies or about Sadhya.')} />}
                {turns.map((turn, i) => <Line key={`${i}:${turn.text.slice(0, 12)}`} who={turn.who} text={turn.text} />)}
                {thinking && <p className="flex items-center gap-1 pl-8 text-slate-400" aria-label={t('Soch rahe hain', 'Thinking')}>{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" style={{ animationDelay: `${i * 180}ms` }} />)}</p>}
              </div>

              {pendingYes ? (
                <div className="px-3.5 pb-3 pt-2">
                  <p className="text-[13.5px] leading-snug">{pendingYes.confirm}</p>
                  <div className="mt-2 flex gap-2">
                    <Button primary disabled={busy} onClick={() => void perform(pendingYes)}>{busy ? t('Ho raha hai', 'Working') : t('Haan', 'Yes')}</Button>
                    <Button disabled={busy} onClick={() => refuse(pendingYes)}>{t('Nahi', 'No')}</Button>
                  </div>
                </div>
              ) : answer && (
                <div className="flex items-center justify-between gap-2 px-3.5 pb-1 pt-2">
                  {answer.action ? <Button primary onClick={() => press(answer.action!)}>{answer.action.label}</Button> : <span />}
                  {uid && answer.event !== 'action' && (
                    <span className="flex items-center gap-0.5 text-slate-400">
                      <IconButton label={t('Kaam aaya', 'Helpful')} pressed={rated === 'helpful'} onClick={() => rate('helpful')}><ThumbsUp className="h-3.5 w-3.5" /></IconButton>
                      <IconButton label={t('Kaam nahi aaya', 'Not helpful')} pressed={rated === 'not_helpful'} onClick={() => rate('not_helpful')}><ThumbsDown className="h-3.5 w-3.5" /></IconButton>
                    </span>
                  )}
                </div>
              )}
              {rated === 'not_helpful' && (
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-1 pt-1">
                  {answer?.event === 'question'
                    ? <Chip onClick={() => rate('simpler')}>{t('Aur aasaan karke', 'Explain more simply')}</Chip>
                    : <Chip onClick={() => { rate('too_frequent'); change({ frequency: 'quiet' }); }}>{t('Kam bola karo', 'Too often')}</Chip>}
                  <Chip onClick={() => { rate('too_long'); change({ style: 'short' }); }}>{t('Lamba tha', 'Too long')}</Chip>
                  <Chip onClick={() => { rate('not_relevant'); if (answer) pairEngine.notRelevant(answer.event, Date.now()); if (answer?.action) sharedTalk.decline(uid, answer.action.id); }}>{t('Kaam ka nahi', 'Not relevant')}</Chip>
                </div>
              )}

              {!silent && (
                <>
                  {uid && !turns.length && (
                    <div className="flex flex-wrap gap-1.5 px-3.5 pt-2.5">
                      {(PAGE_GUIDES[page].ask ?? [{ hi: 'Aaj kya padhun?', en: 'What should I study today?' }]).map((q) => <Chip key={q.en} onClick={() => void ask(q[lang])}>{q[lang]}</Chip>)}
                    </div>
                  )}
                  <form className="m-2.5 flex items-center gap-1.5 rounded-xl border border-slate-200 pl-3 pr-1 focus-within:border-[#8FAE2B] dark:border-white/15 dark:focus-within:border-[#c8e558]" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
                    <input
                      ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={uid ? 500 : 300} autoComplete="off"
                      aria-label={t('Apna sawaal likhiye', 'Type your question')} placeholder={to ? t(`${COMPANIONS[to].title} se poochhiye`, `Ask the ${COMPANIONS[to].title.toLowerCase()}`) : t('Kuch bhi poochhiye', 'Ask anything')}
                      className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-slate-400 sm:text-[14px]"
                    />
                    <button type="submit" disabled={!text.trim() || thinking} aria-label={t('Bhejo', 'Send')} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-900 text-white disabled:cursor-default disabled:opacity-30 dark:bg-[#c8e558] dark:text-slate-900">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  </form>
                </>
              )}
              {silent && <div className="h-3" />}
            </>
          )}
        </section>
      ) : !up && (
        <button
          ref={opener} type="button" onClick={() => show()} aria-label={t('Companions se poochho', 'Ask the companions')} title={t('Companions se poochho', 'Ask the companions')}
          className="pointer-events-auto flex cursor-pointer items-center rounded-full border border-slate-200 bg-white p-1 shadow-[0_4px_14px_rgba(30,41,80,0.12)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8FAE2B] motion-reduce:transition-none dark:border-white/15 dark:bg-[#1c1c1f]"
        >
          {COMPANION_KEYS.map((k, i) => (
            <img key={k} src={COMPANIONS[k].face} alt="" width={34} height={34} className={cn('h-[34px] w-[34px] rounded-full bg-[#e6ecd2] object-cover dark:bg-[#2a2f1c]', i > 0 && '-ml-2.5 ring-2 ring-white dark:ring-[#1c1c1f]')} />
          ))}
        </button>
      )}
      {uid && ADVICE_PAGES.has(page) && <Advice key={page} uid={uid} page={page} live={live} context={context} request={request} onAdvice={(r) => play(fromServer(r))} />}
    </div>
  );
}

/** One suggestion about a measured weak spot, on the pages where something can be done about it. */
function Advice({ uid, page, live, context, request, onAdvice }: {
  uid: string; page: PageKey; live: React.RefObject<{ page: PageKey; open: boolean }>; context: () => PairContext;
  request: (t: RespondBody['trigger'], recent: Turn[] | undefined, s: AbortSignal) => Promise<ServerDecision>; onAdvice: (r: ServerDecision) => boolean;
}) {
  const brief = useCompanionBrief().data;
  const latest = useRef({ context, request, onAdvice });
  latest.current = { context, request, onAdvice };
  useEffect(() => {
    if (!brief) return;
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      const next = adviceToGive(uid, (brief.recommendations ?? []).filter((r) => r.kind === 'WEAK_TOPIC' || r.kind === 'SMALLER_STEP'));
      if (!next || live.current.open || !pairEngine.mayAdvise(latest.current.context())) return;
      latest.current.request({ type: 'event', event: next.kind === 'WEAK_TOPIC' ? 'weak_topic' : 'struggling', data: next.topic ? { topic: next.topic.slice(0, 80) } : {} }, undefined, stop.signal).then((r) => {
        if (r.silent || !r.lines.length || live.current.page !== page) return;
        if (latest.current.onAdvice({ ...r, event: 'advice' })) markAdviceGiven(uid, next.id);
      }, () => {});
    }, ADVICE_MS);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [brief, live, page, uid]);
  return null;
}

/* ── Pieces ── */

function Line({ who, text }: Turn) {
  if (who === 'student') return <p className="ml-8 w-fit max-w-[calc(100%-2rem)] justify-self-end rounded-xl bg-slate-100 px-3 py-1.5 text-slate-700 break-words dark:bg-white/[0.08] dark:text-slate-200" style={{ marginLeft: 'auto' }}>{text}</p>;
  return (
    <div className="flex items-start gap-2">
      <img src={COMPANIONS[who].face} alt={COMPANIONS[who].title} width={24} height={24} className="mt-px h-6 w-6 shrink-0 rounded-full bg-[#e6ecd2] object-cover dark:bg-[#2a2f1c]" />
      <p className="min-w-0 break-words pt-px">{text}</p>
    </div>
  );
}
function IconButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}
      className={cn('flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white', pressed ? 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white' : 'text-slate-400')}>
      {children}
    </button>
  );
}
function Button({ primary, disabled, onClick, children }: { primary?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cn('h-8 cursor-pointer truncate rounded-full px-3.5 text-[12.5px] font-semibold disabled:opacity-60', primary ? 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-900 dark:hover:bg-[#d5ee70]' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10')}>
      {children}
    </button>
  );
}
const Chip = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-1 text-[12.5px] text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:border-white/15 dark:text-slate-300 dark:hover:border-white/40 dark:hover:text-white">{children}</button>
);
