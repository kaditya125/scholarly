import { randomUUID } from 'crypto';
import { GeminiProvider } from '../../ai/gemini.provider';
import { isAIDisabled } from '../../../config/env';
import { safeJsonParse } from '../../../utils/safeJson';
import { logger } from '../../../utils/logger';
import { offeredActions, resolveAction } from './actions';
import { pairBudget } from './budget';
import { modelReplySchema, type ModelReply, type PairAction, type PairDecision, type PairLine, type RespondRequest } from './contract';
import { loadFacts, type PairFacts } from './facts';
import { clean, honest, numbersIn, repeats, roman, shorten, unsafeReason } from './guard';
import { pairMemoryService } from './pairMemory.service';
import { SILENT_PAGES } from './pages';
import { SYSTEM, userPrompt } from './prompt';
import { ruleReply } from './rules';
import { redact } from './sanitize';

/** Long enough for a normal answer; after that the fixed answer is better than a wait. */
const TIMEOUT_MS = 9000;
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

/** Decides which companion says what. The model proposes; the rules here have the last word. */
export class PairService {
  constructor(private provider: Pick<GeminiProvider, 'generateResponse'> = new GeminiProvider()) {}

  async respond(userId: string, req: RespondRequest, signal?: AbortSignal): Promise<PairDecision> {
    const started = Date.now();
    const event = req.trigger.type === 'question' ? 'question' : req.trigger.event;
    const base = { id: randomUUID(), event, priority: PRIORITY[req.trigger.type] };
    const silence = (fallback?: Fallback): PairDecision => ({
      ...base, source: 'rules', ...(fallback ? { fallback } : {}), silent: true, interpretation: '', intent: 'small_talk', primary: 'male', secondary: null, lines: [], action: null,
    });
    // An assessment is never helped with or talked over, whatever the browser asks for
    if (SILENT_PAGES.has(req.page)) return silence('silent_page');

    const question = req.trigger.type === 'question' ? redact(req.trigger.text) : null;
    const [facts, memory] = await Promise.all([
      req.page.startsWith('teach') ? { ...NO_FACTS, unavailable: [] } : loadFacts(userId).catch(() => NO_FACTS),
      pairMemoryService.get(userId).catch(() => null),
    ]);
    const known = { question, facts, topic: req.trigger.type === 'event' ? req.trigger.data.topic : undefined };
    const offered = offeredActions({ facts, page: req.page, lang: req.lang, question, unread: req.unread });
    const log = (d: PairDecision, extra: object = {}) => {
      // What kind of moment it was, never what was said
      logger.info('[CompanionPair] decision', { event: d.event, page: req.page, source: d.source, fallback: d.fallback, intent: d.intent, silent: d.silent, action: d.action?.id, ms: Date.now() - started, ...extra });
      return d;
    };
    const byRules = (fallback: Fallback, extra?: object): PairDecision => {
      const r = ruleReply(req, question, facts);
      return log({
        ...base, source: 'rules', fallback, silent: false, interpretation: 'fixed answer', intent: r.intent, primary: r.lines[0].who, secondary: r.lines[1]?.who ?? null,
        lines: r.lines, action: resolveAction(r.actionId, r.topic, offered, known, req.lang),
      }, extra);
    };

    if (!enabled()) return byRules('ai_off');
    if (!pairBudget.take(userId)) return byRules('budget');

    const recent = req.recent.map((r) => ({ ...r, text: redact(r.text) }));
    const prompt = userPrompt({ ...req, recent }, question, facts, offered, (memory?.notes ?? []).map((n) => n.text));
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

    reply.text = roman(clean(reply.text));
    if (reply.partner) reply.partner.text = roman(clean(reply.partner.text));
    reply.text = honest(reply.text, facts.practice?.reading);
    if (!reply.text) return byRules('invalid');
    const why = unsafeReason(reply, { numbers: numbersIn(prompt), measured: Boolean(facts.practice?.testsTaken || facts.weak.length || facts.strong.length || req.trigger.type === 'event') });
    if (why) return byRules('unsafe', { why });

    const remember = this.rememberAction(reply, question, req.lang);
    if (remember) {
      // Nothing is remembered until they press the button, so nothing may sound as if it were
      reply.text = req.lang === 'hi' ? 'Achha. Neeche haan kar dijiye, phir hum yeh yaad rakhenge.' : 'Okay. Say yes below and we’ll remember it.';
      reply.partner = null;
    }

    const lines: PairLine[] = [{ who: reply.speaker, text: shorten(reply.text, MAX_CHARS[req.style]), emotion: reply.emotion, ...(reply.gesture ? { gesture: reply.gesture } : {}) }];
    const other = reply.speaker === 'male' ? 'female' : 'male';
    if (reply.partner && req.style !== 'short' && !repeats(reply.text, reply.partner.text)) lines.push({ who: other, text: shorten(reply.partner.text, 130), emotion: reply.partner.emotion });

    return log({
      ...base, source: 'ai', silent: false, interpretation: reply.interpretation, intent: reply.intent,
      primary: reply.speaker, secondary: lines[1]?.who ?? null, lines,
      action: remember ?? resolveAction(reply.action, reply.topic, offered, known, req.lang),
    });
  }

  /** Remembering is something the student confirms, like any other change. */
  private rememberAction(reply: ModelReply, question: string | null, lang: 'hi' | 'en'): PairAction | null {
    const asked = question && /\b(yaad|remember|note kar|dhyan rakh|keep in mind|don['’]t forget|bhool\w* mat)\b/i.test(question);
    if (!asked || !reply.remember) return null;
    const note = roman(clean(redact(reply.remember))).replace(/[.\s]+$/, '');
    if (!note) return null;
    return {
      id: 'remember', label: lang === 'hi' ? 'Yaad rakho' : 'Remember this', level: 'confirm', requiresConfirmation: true, run: { kind: 'remember', note },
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
