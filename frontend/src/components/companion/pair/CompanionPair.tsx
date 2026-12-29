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
import { DuoDirector, PRIORITY, type Beat } from '../../../lib/landingGuide/director';
import { useNotificationStore } from '../../../lib/store/useNotificationStore';
import { cn } from '../../../lib/utils';
import { headAt, PairFigures, pairWidth, type PairFiguresHandle } from './PairFigures';
import { PairSettings } from './PairSettings';

/**
 * The two companions, on every page of the app.
 *
 * At rest they are two small faces in the corner. They stand up when there is something worth saying or
 * when the student asks, and go back to rest by themselves. What deserves a word is decided in
 * lib/companion/pair/engine.ts and, for questions and results, by the server (POST /companion/respond).
 * Pages with their own companion keep it: there the pair only answers.
 */

type PairBeat = Beat & { emotion?: Emotion; decision?: PairDecision };
interface Turn { who: 'student' | 'male' | 'female'; text: string }

const INTRO_MS = 1500;
const ADVICE_MS = 5000;
const LINGER_MS = 1600;
const TYPING_MS = 2500;
const HAPPY: ReadonlySet<Emotion> = new Set<Emotion>(['happy', 'excited', 'celebrating', 'proud']);
const toneOf = (e?: Emotion): SpeechTone => (e && HAPPY.has(e) ? 'happy' : e === 'surprised' ? 'surprised' : 'friendly');
const FACE = { male: '/images/companion-male.webp', female: '/images/companion-female.webp' } as const;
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
  const [turns, setTurns] = useState<Turn[]>([]);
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
  const director = useMemo(() => new DuoDirector((b) => {
    const next = b as PairBeat | null;
    setBeat(next);
    current.current = next?.decision ?? null;
    if (next) figures.current?.act(next.who, next.emotion ?? 'happy');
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
      setAnswer(d);
      setTurns((all) => [...all, ...d.lines.map((l) => ({ who: l.who, text: l.text }))].slice(-12));
      setRated(null);
      figures.current?.act(d.primary, d.emotion);
      return true;
    }
    const on = director.play({
      id: `${d.event}:${d.id}`, priority: d.priority, about: d.about, resumes: false,
      beats: d.lines.map((l): PairBeat => ({ who: l.who, text: l.text, emotion: l.emotion, tone: toneOf(l.emotion), decision: d, holdable: true })),
    });
    if (on) carried.current = d.travels;
    return on;
  }, [director]);

  const fromServer = useCallback((r: ServerDecision): PairDecision => {
    const d = pairEngine.decision(r.id, r.event, r.source, r.intent, r.lines, r.action, r.priority, false, false);
    return d;
  }, []);
  const request = useCallback((trigger: RespondBody['trigger'], recent: RespondBody['recent'], signal: AbortSignal, style = live.current.prefs.style) =>
    companionPairApi.respond({ trigger, page: live.current.page, lang: live.current.lang, style, unread: Math.min(999, useNotificationStore.getState().unreadCount || 0), recent }, signal), []);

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
    request({ type: 'event', event: out.think.event, data: out.think.data }, [], stop.signal)
      .then((r) => (r.silent || !r.lines.length ? out.say : fromServer(r)), () => out.say)
      // The page it was about is gone, or a test has started
      .then((d) => { if (live.current.page === at) play(d); });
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
    if (!q || !uid) return;
    asking.current?.abort();
    director.stop();
    const stop = new AbortController();
    asking.current = stop;
    const before = turns.slice(-5).map((x) => ({ who: x.who, text: x.text.slice(0, 400) }));
    setText('');
    setAnswer(null);
    setPendingYes(null);
    setRated(null);
    setThinking(true);
    setTurns((all) => [...all, { who: 'student' as const, text: q }].slice(-12));
    figures.current?.think();
    let d: PairDecision;
    try {
      if (!navigator.onLine) throw new Error('offline');
      d = fromServer(await request({ type: 'question', text: q }, before, stop.signal, style));
    } catch {
      if (stop.signal.aborted) return void setThinking(false);
      const { page: p, lang: l } = live.current;
      d = pairEngine.decision(`offline-${Date.now()}`, 'question', 'script', 'cannot_help', unreachable(l, PAGE_GUIDES[p].he[l]), null, PRIORITY.asked, false, false);
    }
    if (asking.current !== stop) return;
    setThinking(false);
    if (!d.lines.length) return;
    setAnswer(d);
    setTurns((all) => [...all, ...d.lines.map((x) => ({ who: x.who, text: x.text }))].slice(-12));
    const first = d.lines[0] as PairLine & { gesture?: string };
    figures.current?.act(first.who, first.emotion, first.gesture);
  }, [director, fromServer, request, turns, uid]);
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

  const show = () => {
    // What was just being said moves into the card, where it can be answered or turned down
    const d = current.current;
    if (d && d.event !== 'action') {
      setAnswer(d);
      setTurns((all) => [...all, ...d.lines.map((l) => ({ who: l.who, text: l.text }))].slice(-12));
      setRated(null);
    }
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
  const speaking = !!beat?.text;
  useEffect(() => {
    if (speaking || open) {
      setEverUp(true);
      setLingering(true);
      return;
    }
    const timer = window.setTimeout(() => setLingering(false), LINGER_MS);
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
          <img src={FACE.female} alt="" className="h-full w-full object-cover" />
        </button>
      </div>
    );
  }

  const speech = beat?.text && !open ? beat : null;
  const x = speech ? (bodies ? headAt(speech.who, height) : 30) : 0;
  const width = bodies ? pairWidth(height) : 66;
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
          <PairFigures ref={figures} up={up} height={height} animated={prefs.animation} isDark={isDark} onTouch={() => { if (!live.current.open) show(); }} />
        </div>
      )}

      {open ? (
        <section
          ref={card} tabIndex={-1} role="dialog" aria-label={t('Aapke companions', 'Your companions')}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
          className="outline-none pointer-events-auto relative w-[min(328px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-[0_10px_30px_rgba(30,41,80,0.14)] dark:border-white/12 dark:bg-[#1c1c1f] dark:text-slate-100"
        >
          <div className="flex items-center justify-end gap-0.5 px-1.5 pt-1.5">
            <IconButton label="Settings" pressed={settings} onClick={() => setSettings((v) => !v)}><Settings2 className="h-4 w-4" /></IconButton>
            <IconButton label={t('Chhota karo', 'Minimise')} onClick={close}><Minus className="h-4 w-4" /></IconButton>
          </div>
          {settings ? (
            <PairSettings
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
                {!turns.length && <Line who="male" text={silent || !uid ? PAGE_GUIDES[page].he[lang] : t('Poochhiye, padhai ya Sadhya ke baare mein.', 'Ask us about your studies or about Sadhya.')} />}
                {turns.map((turn, i) => <Line key={`${i}:${turn.text.slice(0, 12)}`} who={turn.who} text={turn.text} />)}
                {thinking && <p className="flex items-center gap-1 pl-8 text-slate-400" aria-label={t('Soch rahe hain', 'Thinking')}>{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" style={{ animationDelay: `${i * 180}ms` }} />)}</p>}
              </div>

              {pendingYes ? (
                <div className="px-3.5 pb-3 pt-2">
                  <p className="text-[13.5px] leading-snug">{pendingYes.confirm}</p>
                  <div className="mt-2 flex gap-2">
                    <Button primary disabled={busy} onClick={() => void perform(pendingYes)}>{busy ? t('Ho raha hai', 'Working') : t('Haan', 'Yes')}</Button>
                    <Button disabled={busy} onClick={() => setPendingYes(null)}>{t('Nahi', 'No')}</Button>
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
                  <Chip onClick={() => { rate('not_relevant'); if (answer) pairEngine.notRelevant(answer.event, Date.now()); }}>{t('Kaam ka nahi', 'Not relevant')}</Chip>
                </div>
              )}

              {uid && !silent && (
                <>
                  {!turns.length && (
                    <div className="flex flex-wrap gap-1.5 px-3.5 pt-2.5">
                      {(PAGE_GUIDES[page].ask ?? [{ hi: 'Aaj kya padhun?', en: 'What should I study today?' }]).map((q) => <Chip key={q.en} onClick={() => void ask(q[lang])}>{q[lang]}</Chip>)}
                    </div>
                  )}
                  <form className="m-2.5 flex items-center gap-1.5 rounded-xl border border-slate-200 pl-3 pr-1 focus-within:border-[#8FAE2B] dark:border-white/15 dark:focus-within:border-[#c8e558]" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
                    <input
                      ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off"
                      aria-label={t('Apna sawaal likhiye', 'Type your question')} placeholder={t('Kuch bhi poochhiye', 'Ask anything')}
                      className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-slate-400 sm:text-[14px]"
                    />
                    <button type="submit" disabled={!text.trim() || thinking} aria-label={t('Bhejo', 'Send')} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-900 text-white disabled:cursor-default disabled:opacity-30 dark:bg-[#c8e558] dark:text-slate-900">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  </form>
                </>
              )}
              {(!uid || silent) && <div className="h-3" />}
            </>
          )}
        </section>
      ) : !up && (
        <button
          ref={opener} type="button" onClick={show} aria-label={t('Companions se poochho', 'Ask the companions')} title={t('Companions se poochho', 'Ask the companions')}
          className="pointer-events-auto flex cursor-pointer items-center rounded-full border border-slate-200 bg-white p-1 shadow-[0_4px_14px_rgba(30,41,80,0.12)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8FAE2B] motion-reduce:transition-none dark:border-white/15 dark:bg-[#1c1c1f]"
        >
          <img src={FACE.male} alt="" width={34} height={34} className="h-[34px] w-[34px] rounded-full bg-[#e6ecd2] object-cover dark:bg-[#2a2f1c]" />
          <img src={FACE.female} alt="" width={34} height={34} className="-ml-2.5 h-[34px] w-[34px] rounded-full bg-[#e6ecd2] object-cover ring-2 ring-white dark:bg-[#2a2f1c] dark:ring-[#1c1c1f]" />
        </button>
      )}
      {uid && ADVICE_PAGES.has(page) && <Advice key={page} uid={uid} page={page} live={live} context={context} request={request} onAdvice={(r) => play(fromServer(r))} />}
    </div>
  );
}

/** One suggestion about a measured weak spot, on the pages where something can be done about it. */
function Advice({ uid, page, live, context, request, onAdvice }: {
  uid: string; page: PageKey; live: React.RefObject<{ page: PageKey; open: boolean }>; context: () => PairContext;
  request: (t: RespondBody['trigger'], recent: RespondBody['recent'], s: AbortSignal) => Promise<ServerDecision>; onAdvice: (r: ServerDecision) => boolean;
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
      latest.current.request({ type: 'event', event: next.kind === 'WEAK_TOPIC' ? 'weak_topic' : 'struggling', data: next.topic ? { topic: next.topic.slice(0, 80) } : {} }, [], stop.signal).then((r) => {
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
      <img src={FACE[who]} alt={who === 'male' ? 'Mentor' : 'Motivator'} width={24} height={24} className="mt-px h-6 w-6 shrink-0 rounded-full bg-[#e6ecd2] object-cover dark:bg-[#2a2f1c]" />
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
