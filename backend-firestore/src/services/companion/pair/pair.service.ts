import { randomUUID } from 'crypto';
import { GeminiProvider } from '../../ai/gemini.provider';
import { isAIDisabled } from '../../../config/env';
import { safeJsonParse } from '../../../utils/safeJson';
import { logger } from '../../../utils/logger';
import { offeredActions, resolveAction, visitorActions } from './actions';
import { pairBudget, visitorBudget } from './budget';
import { gestureOf, mayOffer } from './companions';
import { modelReplySchema, type ModelReply, type PairAction, type PairDecision, type PairLine, type PairReaction, type RespondRequest, type Speaker } from './contract';
import { loadFacts, type PairFacts } from './facts';
import { clean, honest, mostlyDevanagari, numbersIn, repeats, roman, shorten, unsafeReason } from './guard';
import { pairMemoryService } from './pairMemory.service';
import { SILENT_PAGES } from './pages';
import { SYSTEM, userPrompt } from './prompt';
import { ruleReply } from './rules';
import { redact } from './sanitize';

/** Long enough for a normal answer; after that the fixed answer is better than a wait. */
const TIMEOUT_MS = 12_000;
const MAX_CHARS = { short: 170, normal: 330, simple: 360 } as const;
const PRIORITY = { question: 60, event: 40 } as const;
const enabled = () => !/^(0|false|no|off)$/i.test((process.env.ENABLE_COMPANION_AI ?? 'true').trim()) && !isAIDisabled();
/** The smaller model was tried: it answered in English and put questions off instead of answering. */
const model = () => process.env.COMPANION_MODEL || 'gemini-2.5-flash';

const NO_FACTS: PairFacts = {
  goal: null, targetYear: null, subjects: [], selfReportedLevel: null, examDate: { status: 'NONE', date: null, daysRemaining: null },
  weak: [], strong: [], practice: null, plan: null, suggestions: [], unavailable: ['progress', 'profile', 'plan'], language: null,
};

type Fallback = NonNullable<PairDecision['fallback']>;

/** Whose turn it is: a student, or someone without an account (known only by a hashed address). */
export type Asker = string | { visitor: string };

/** The one mind of all companions: decides who of them says and does what. The model proposes; the rules here have the last word. */
export class PairService {
  constructor(private provider: Pick<GeminiProvider, 'generateResponse'> = new GeminiProvider()) {}

  async respond(asker: Asker, req: RespondRequest, signal?: AbortSignal): Promise<PairDecision> {
    const visitor = typeof asker === 'object';
    const userId = visitor ? 'visitor' : asker;
    const cast = new Set<Speaker>(req.cast);
    const first: Speaker = req.to && cast.has(req.to) ? req.to : req.cast[0];
    const started = Date.now();
    const event = req.trigger.type === 'question' ? 'question' : req.trigger.event;
    const base = { id: randomUUID(), event, priority: PRIORITY[req.trigger.type] };
    const silence = (fallback?: Fallback): PairDecision => ({
      ...base, source: 'rules', ...(fallback ? { fallback } : {}), silent: true, interpretation: '', intent: 'small_talk', primary: first, secondary: null, lines: [], reactions: [], action: null,
    });
    // An assessment is never helped with or talked over, whatever the browser asks for
    if (SILENT_PAGES.has(req.page)) return silence('silent_page');

    const question = req.trigger.type === 'question' ? redact(req.trigger.text) : null;
    const [facts, memory] = await Promise.all([
      visitor || req.page.startsWith('teach') ? { ...NO_FACTS, unavailable: [] } : loadFacts(userId).catch(() => NO_FACTS),
      visitor ? null : pairMemoryService.get(userId).catch(() => null),
    ]);
    if (req.trigger.type === 'event') for (const k of ['topic', 'title'] as const) if (req.trigger.data[k]) req.trigger.data[k] = redact(req.trigger.data[k]!);
    const known = { question, facts, topic: req.trigger.type === 'event' ? req.trigger.data.topic : undefined };
    const offered = visitor ? visitorActions(req.page, req.lang) : offeredActions({ facts, page: req.page, lang: req.lang, question, unread: req.unread, declined: req.declined });
    /** An action only counts when the one who speaks may offer it. */
    const allowed = (who: Speaker, a: PairAction | null) => (a && mayOffer(who, a.id) ? a : null);
    const log = (d: PairDecision, extra: object = {}) => {
      // What kind of moment it was, never what was said
      logger.info('[CompanionPair] decision', { event: d.event, page: req.page, source: d.source, fallback: d.fallback, intent: d.intent, silent: d.silent, who: d.primary, with: d.secondary, visitor, action: d.action?.id, ms: Date.now() - started, ...extra });
      return d;
    };
    const byRules = (fallback: Fallback, extra?: object): PairDecision => {
      const r = ruleReply(req, question, facts, visitor);
      if (!r) return log(silence(fallback), extra);
      // Fixed words are written so that any of them can say them
      const [one, two] = r.lines;
      const lines = [{ ...one, who: cast.has(one.who) ? one.who : first }];
      if (two && cast.has(two.who) && two.who !== lines[0].who) lines.push(two);
      return log({
        ...base, source: 'rules', fallback, silent: false, interpretation: 'fixed answer', intent: r.intent, primary: lines[0].who, secondary: lines[1]?.who ?? null,
        lines, reactions: [], action: allowed(lines[0].who, resolveAction(r.actionId, r.topic, offered, known, req.lang)),
      }, extra);
    };

    if (!enabled()) return byRules('ai_off');
    if (visitor ? !visitorBudget.take(asker.visitor) : !pairBudget.take(userId, Date.now(), req.trigger.type === 'event')) return byRules('budget');

    const recent = req.recent.map((r) => ({ ...r, text: redact(r.text) }));
    const prompt = userPrompt({ ...req, recent }, question, facts, offered, (memory?.notes ?? []).map((n) => (n.by ? `told to ${n.by}: ${n.text}` : n.text)), visitor);
    let reply: ModelReply;
    try {
      const raw = await this.ask(userId, prompt, signal);
      const json = safeJsonParse<unknown>(raw);
      const parsed = modelReplySchema.safeParse(json.ok ? json.data : null);
      if (!parsed.success) return byRules('invalid');
      reply = parsed.data;
    } catch (e: any) {
      return byRules(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'error', { error: String(e?.message ?? e).slice(0, 160) });
    }
    if (reply.silent && req.trigger.type === 'event') return log({ ...silence(), source: 'ai', interpretation: reply.interpretation });

    // Somebody who is not on this page cannot speak on it
    if (!cast.has(reply.speaker)) reply.speaker = first;
    if (mostlyDevanagari(reply.text)) return byRules('invalid');
    if (reply.partner && mostlyDevanagari(reply.partner.text)) reply.partner = null;
    reply.text = roman(clean(reply.text));
    if (reply.partner) reply.partner.text = roman(clean(reply.partner.text));
    reply.text = honest(reply.text, facts.practice?.reading);
    const other = reply.partner && reply.partner.who !== reply.speaker ? reply.partner.who ?? req.cast.find((c) => c !== reply.speaker) : undefined;
    const partner = other && cast.has(other) ? reply.partner! : null;
    reply.partner = partner;
    const acting = (who: Speaker, emotion: PairReaction['emotion'], gesture?: string | null): PairReaction => {
      const g = gestureOf(who, gesture);
      return { who, emotion, ...(g ? { gesture: g } : {}) };
    };
    // A look or a gesture is a whole answer to something that happened, never to a question
    if (!reply.text && req.trigger.type === 'event') {
      return log({
        ...base, source: 'ai', silent: false, interpretation: reply.interpretation, intent: reply.intent, primary: reply.speaker, secondary: other && partner ? other : null, lines: [], action: null,
        reactions: [acting(reply.speaker, reply.emotion, reply.gesture), ...(other && partner ? [acting(other, partner.emotion, partner.gesture)] : [])],
      });
    }
    if (!reply.text) return byRules('invalid');
    const why = unsafeReason(reply, { numbers: numbersIn(prompt), measured: Boolean(facts.practice?.testsTaken || facts.weak.length || facts.strong.length || req.trigger.type === 'event') });
    if (why) return byRules('unsafe', { why });

    const remember = visitor ? null : this.rememberAction(reply, question, req.lang);
    if (remember) {
      // Nothing is remembered until they press the button, so nothing may sound as if it were
      reply.text = req.lang === 'hi' ? 'Achha. Neeche haan kar dijiye, phir hum yeh yaad rakhenge.' : 'Okay. Say yes below and we’ll remember it.';
      reply.partner = null;
    }

    const lines: PairLine[] = [{ ...acting(reply.speaker, reply.emotion, reply.gesture), text: shorten(reply.text, MAX_CHARS[req.style]) }];
    const reactions: PairReaction[] = [];
    if (reply.partner && other) {
      const act = acting(other, reply.partner.emotion, reply.partner.gesture);
      if (reply.partner.text && req.style !== 'short' && !repeats(reply.text, reply.partner.text)) lines.push({ ...act, text: shorten(reply.partner.text, 130) });
      else reactions.push(act);
    }

    return log({
      ...base, source: 'ai', silent: false, interpretation: reply.interpretation, intent: reply.intent,
      primary: reply.speaker, secondary: lines[1]?.who ?? null, lines, reactions,
      action: remember ?? allowed(reply.speaker, resolveAction(reply.action, reply.topic, offered, known, req.lang) ?? (reply.intent === 'explain_concept' ? resolveAction('ask_tutor', null, offered, known, req.lang) : null)),
    });
  }

  /** Remembering is something the student confirms, like any other change. */
  private rememberAction(reply: ModelReply, question: string | null, lang: 'hi' | 'en'): PairAction | null {
    const asked = question && /\b(yaad|remember|note kar|dhyan rakh|keep in mind|don['’]t forget|bhool\w* mat)\b/i.test(question);
    if (!asked || !reply.remember) return null;
    const note = roman(clean(redact(reply.remember))).replace(/[.\s]+$/, '');
    if (!note) return null;
    return {
      id: 'remember', label: lang === 'hi' ? 'Yaad rakho' : 'Remember this', level: 'confirm', requiresConfirmation: true, run: { kind: 'remember', note, by: reply.speaker },
      confirm: lang === 'hi' ? `Hum yaad rakhenge: “${note}”. Settings se kabhi bhi mita sakte hain.` : `We will remember: “${note}”. You can delete it any time in the companions’ settings.`,
    };
  }

  private async ask(userId: string, prompt: string, outer?: AbortSignal): Promise<string> {
    const stop = new AbortController();
    const cancel = () => stop.abort();
    outer?.addEventListener('abort', cancel, { once: true });
    let timer: NodeJS.Timeout | undefined;
    try {
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          stop.abort();
          reject(Object.assign(new Error('companion answer timed out'), { name: 'TimeoutError' }));
        }, TIMEOUT_MS);
      });
      const answer = this.provider.generateResponse([{ role: 'user', content: prompt, timestamp: Date.now() }], SYSTEM, {
        model: model(), userId, operation: 'companion_pair', temperature: 0.8, responseJson: true, maxOutputTokens: 500, signal: stop.signal,
      });
      answer.catch(() => {}); // it may still fail after the time was up
      return (await Promise.race([answer, late])).reply;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', cancel);
    }
  }
}
export const pairService = new PairService();
