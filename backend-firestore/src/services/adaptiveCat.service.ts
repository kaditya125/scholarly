import { GeminiProvider } from './ai/gemini.provider';
import { logger } from '../utils/logger';
import type { ExamConfiguration, ExamSubject } from './exam/onboardingConfig';
import { LEVELS, type Level } from './assessment/baseline/adaptation';
import { bankCandidates, type BankCandidate } from './assessment/baseline/baselineBank';

export interface AdaptiveQuestion {
  id: string;
  subjectId: string;
  subject: string;
  /** One of the exam configuration's own topics for the subject. */
  topic: string;
  difficulty: Level;
  type: 'MCQ';
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  /**
   * Topic names come from the exam configuration, not from a published syllabus node, so these
   * questions can never support an exam-score prediction.
   */
  identityStatus: 'UNANCHORED';
  /** 'past_paper' or 'ai_written', and the words the student sees for it. */
  source: 'past_paper' | 'ai_written';
  sourceLabel: string;
  /** A second model pass solved the question without seeing the key, and agreed with it. */
  keyCheck: 'blind_solve_agreed';
  /** Provenance, on the question itself, so it can be answered later from the stored session. */
  generatedBy?: 'gemini';
  generatedAt?: number;
}

/** A retry budget, not a fallback: running out means "try again", never other questions. */
const MAX_GENERATION_ATTEMPTS = 2;

/** Thrown when no trustworthy question could be prepared. 503, so the student is told to retry. */
export class AdaptiveGenerationError extends Error {
  public readonly status = 503;
  public readonly code = 'QUESTION_GENERATION_FAILED';
  constructor(message: string, public readonly detail?: Record<string, unknown>) {
    super(message);
    this.name = 'AdaptiveGenerationError';
  }
}

export interface QuestionRequest {
  userId: string;
  config: ExamConfiguration;
  subject: ExamSubject;
  /** "Tier II · Most posts", so the writer knows which paper this is for. */
  examDetail?: string;
  language?: string;
  /** How many questions are wanted at each level. */
  want: Partial<Record<Level, number>>;
  /** Topics to write about first. */
  topics?: string[];
  /** Past papers are read once per subject; later top-ups are written. */
  useBank?: boolean;
  /** How many rounds of writing to try. Work done ahead of need tries once. */
  tries?: number;
  /** Called with each group of questions as it passes, so the student needn't wait for the last one. */
  onBatch?: (questions: AdaptiveQuestion[]) => Promise<void>;
  /** Text of questions the student has already been given. */
  avoid?: string[];
}

interface Draft {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicHint?: string;
  source: AdaptiveQuestion['source'];
  sourceLabel: string;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const FILLER = new Set('a an and are be find following for given if in is it of that the then this to value what which will'.split(' '));
const telling = (s: string) => (s.match(/[\p{L}\p{M}\p{N}]+|[-+*/=<>^]/gu) ?? []).filter((t) => !FILLER.has(t)).join(' ');

/** The same question again, or reworded only with small words such as "then". */
export const sameQuestion = (a: string, b: string): boolean => a === b || (telling(a).length > 12 && telling(a) === telling(b));

/**
 * Doubles the backslashes the model forgot to escape. "\\frac" and "\\times" with one backslash are
 * valid JSON escapes (form feed, tab), so without this the formula is silently damaged.
 */
const escapeLatex = (json: string) => json.replace(
  /\\(?:(["\\/]|u[0-9a-fA-F]{4}|n(?!(?:u|eq?|abla|otin|eg|ot|i)(?![a-zA-Z]))|[bfrt](?![a-zA-Z])))?/g,
  (whole, valid) => (valid ? whole : '\\\\'),
);

/** The reply's objects. One broken object, or a reply cut short, costs that object and not the rest. */
export function parseArray(reply: string): any[] {
  const raw = escapeLatex(String(reply || '').replace(/```json/gi, '').replace(/```/g, '').trim());
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  try {
    const parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);
    if (Array.isArray(parsed)) return parsed;
  } catch { /* read it object by object below */ }
  const found: any[] = [];
  for (const [text] of raw.matchAll(/\{(?:[^{}"]|"(?:[^"\\]|\\.)*")*\}/g)) {
    try { found.push(JSON.parse(text)); } catch { /* dropped */ }
  }
  if (!found.length) throw new Error('model did not return a JSON array');
  return found;
}

/** Strict: a malformed question is dropped, never repaired into a real-looking one. */
export function validDraft(q: any): Pick<Draft, 'question' | 'options' | 'correctIndex' | 'explanation' | 'topicHint'> | null {
  const options = Array.isArray(q?.options) ? q.options.map((o: any) => String(o).trim()) : [];
  const question = String(q?.question || '').trim();
  const correctIndex = options.indexOf(String(q?.correctAnswer ?? '').trim());
  if (!question || options.length !== 4 || options.some((o: string) => !o) || correctIndex < 0) return null;
  if (new Set(options.map(squash)).size !== 4) return null;
  if (options.some((o: string) => /^(all|none|both)\b.*\b(above|these|of the)\b/i.test(o))) return null;
  // The prompt's own example, copied back instead of filled in.
  if (options.every((o: string, i: number) => o === `Option ${String.fromCharCode(65 + i)}`)) return null;
  return { question, options, correctIndex, explanation: String(q.explanation || '').trim(), topicHint: String(q.topic || '').trim() };
}

/** Options that point at each other, or at a lettered part of the question, only work in their written order. */
const FIXED_ORDER = /^\s*\(?[a-e1-5][).]\s|\b(both|neither|only|all|none) (of|[a-d1-4]\b|\([a-d1-4]\))|\b[1-4] and [1-4]\b|\bno (error|improvement)/i;

/**
 * Puts the options in a random order. The model tends to write the right answer first, and a check
 * that "A" passes measures nothing.
 */
export function mixOptions(d: Pick<Draft, 'options' | 'correctIndex' | 'explanation'>): Pick<Draft, 'options' | 'correctIndex'> {
  const { options, correctIndex } = d;
  if (options.some((o) => FIXED_ORDER.test(o)) || /\boption\s*\(?[a-d1-4]\b/i.test(d.explanation)) return { options, correctIndex };
  const order = options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { options: order.map((i) => options[i]), correctIndex: order.indexOf(correctIndex) };
}

/** What the writer aims for. The level a question gets comes from the checker's count, below. */
const DIFFICULTY_MEANING = 'Easy: one step or one well-known fact. Medium: two to four steps, or two or three facts to weigh. Hard: five or more steps, or several precise facts or statements to judge.';

/**
 * Asked for a level, the checker calls nearly everything Medium. Asked to count what a candidate
 * must work out, it separates questions far better, so it counts and this decides.
 */
export function levelFromSteps(steps: unknown): Level | null {
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1) return null;
  return steps === 1 ? 'Easy' : steps <= 4 ? 'Medium' : 'Hard';
}

/**
 * Words turned into codes. Models miscount letters, and the checker passed a code its own example
 * contradicts, so these come only from past papers.
 */
const LETTER_CODE = /\bcod(?:e|ed|es|ing)\b[^]*\b[A-Z]{3,}\b|\b[A-Z]{3,}\b[^]*\b(?:coded|written as|related to)\b/;

function languageRule(language: string | undefined): string {
  const l = String(language || 'English');
  if (/bilingual|hinglish/i.test(l)) return 'Write each question, option and explanation in English, then the same in Hindi after " / ".';
  if (/^hindi$/i.test(l)) return 'Write each question, option and explanation in Hindi (Devanagari). Keep standard symbols and units.';
  return 'Write in clear English.';
}

/** Papers and sections that test a language are written in that language, whatever the student prefers. */
function subjectLanguage(subject: ExamSubject, preferred: string | undefined): string {
  if (/english/i.test(subject.name)) return 'English';
  if (/hindi/i.test(subject.name)) return 'Hindi';
  if (/sanskrit/i.test(subject.name)) return 'English';
  return preferred || 'English';
}

/** A model call normally answers in 5 to 30 seconds. One that hangs must not leave a student waiting. */
const ANSWER_LIMIT_MS = 45_000;

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`no answer from the model in ${ms / 1000}s`)), ms); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export class AdaptiveCatService {
  private llm = new GeminiProvider();

  /**
   * Checked questions for one subject. Past papers first, where the exam has papers we can trust,
   * then written ones for whatever is still missing. Throws when none survive the checks.
   */
  async prepareQuestions(req: QuestionRequest): Promise<AdaptiveQuestion[]> {
    const accepted: AdaptiveQuestion[] = [];
    const avoid = new Set((req.avoid ?? []).map(squash));
    const missing = (): Array<[Level, number]> => LEVELS
      .map((l): [Level, number] => [l, (req.want[l] ?? 0) - accepted.filter((q) => q.difficulty === l).length])
      .filter(([, n]) => n > 0);
    const add = async (questions: AdaptiveQuestion[]) => {
      const fresh = questions.filter((q) => {
        if ([...avoid].some((asked) => sameQuestion(asked, squash(q.question)))) return false;
        avoid.add(squash(q.question));
        return true;
      });
      accepted.push(...fresh);
      if (fresh.length) await req.onBatch?.(fresh);
    };

    // Past papers are in English, so a student who asked for Hindi gets written questions instead.
    const inEnglish = subjectLanguage(req.subject, req.language) === 'English';
    if (req.useBank && inEnglish) {
      const drafts = (await bankCandidates(req.config, req.subject, req.config.assessment.bank === 'upsc-mirror' ? 24 : 14)).map((c: BankCandidate): Draft => ({
        ...c, explanation: '', source: 'past_paper',
      }));
      if (drafts.length) await this.check(req, drafts, add);
    }

    for (let attempt = 1; attempt <= (req.tries ?? MAX_GENERATION_ATTEMPTS) && missing().length > 0; attempt++) {
      try {
        const drafts = await this.write(req, missing());
        await this.check(req, drafts, add);
      } catch (e: any) {
        this.note(req, `writing attempt ${attempt} failed`, e);
      }
    }

    if (!accepted.length) {
      throw new AdaptiveGenerationError('We could not prepare your questions just now. Please try again in a moment.', {
        examId: req.config.examId, subject: req.subject.name, attempts: MAX_GENERATION_ATTEMPTS,
      });
    }
    return accepted;
  }

  private note(req: QuestionRequest, what: string, e: any): AdaptiveQuestion[] {
    logger.warn(`[AdaptiveCat] ${what}`, { examId: req.config.examId, subject: req.subject.id, error: String(e?.message || e) });
    return [];
  }

  /** The AI service refuses bursts for a few seconds (429). Waiting briefly beats losing a whole subject. */
  private async ask(prompt: string, system: string, opts: Record<string, unknown>) {
    for (let wait = 1500; ; wait *= 2) {
      try {
        return await within(ANSWER_LIMIT_MS, this.llm.generateResponse([{ role: 'user', content: prompt, timestamp: Date.now() } as any], system, opts as any));
      } catch (e: any) {
        if (wait > 3000 || !/\b429\b|RESOURCE_EXHAUSTED|\b503\b|UNAVAILABLE/.test(String(e?.message || e))) throw e;
        await new Promise((done) => setTimeout(done, wait + Math.random() * 1000));
      }
    }
  }

  private async write(req: QuestionRequest, want: Array<[Level, number]>): Promise<Draft[]> {
    const { config, subject } = req;
    const topics = req.topics?.length ? req.topics : subject.topics;
    const total = want.reduce((n, [, c]) => n + c, 0);
    const prompt = `Write ${total} multiple-choice questions for a diagnostic check.

Exam: ${config.examName}${req.examDetail ? ` (${req.examDetail})` : ''}
Subject: ${subject.name}${subject.description ? ` (${subject.description})` : ''}
Difficulty mix, judged against this exam: ${want.map(([l, n]) => `${n} ${l}`).join(', ')}
What the levels mean: ${DIFFICULTY_MEANING}
Topics to use, spread evenly, with names copied exactly: ${topics.join('; ')}
${config.assessment.style ? `Style: ${config.assessment.style}` : ''}

Rules:
- Stay inside this exam, subject and topic list.
- Each question has exactly 4 different options and exactly one correct answer.
- "correctAnswer" repeats one option word for word.
- Solve each question yourself before you set the answer.
- A question that needs one formula, one definition or one famous fact is never Hard.
- Each question must make sense alone: no figure, long passage, table or earlier question. Text has no underline or bold, so put the words you mean in quotes.
- Don't use facts that change, such as office holders, current rates or recent events.
- Don't write coding questions that turn words into numbers or other letters.
- Don't use "All of the above" or "None of the above".
- Write maths as LaTeX between single dollar signs.
- "explanation" is one or two sentences saying why the answer is right. Name the answer itself, never an option letter or number.
- ${languageRule(subjectLanguage(subject, req.language))}

Return only a JSON array:
[{"topic": "Topic name", "question": "Question text", "options": ["Option A", "Option B", "Option C", "Option D"], "correctAnswer": "Option A", "explanation": "Why it is right"}]`;
    const res = await this.ask(
      prompt,
      'You write accurate exam questions. Return valid JSON only.',
      { userId: req.userId, operation: 'baseline_question_writing', temperature: 0.6, responseJson: true },
    );
    const stamp = Date.now();
    return parseArray(res.reply).map((q, i): Draft | null => {
      const d = validDraft(q);
      if (!d || LETTER_CODE.test(d.question)) return null;
      return { ...d, ...mixOptions(d), id: `cat_ai_${subject.id}_${stamp}_${i}`, source: 'ai_written', sourceLabel: 'Written by AI, answer checked twice' };
    }).filter((d): d is Draft => d !== null);
  }

  /**
   * Solves every draft without showing the key. A question is kept only when that answer matches the
   * key, it stands on its own, and it belongs to one of the subject's topics. The same pass rates
   * difficulty, because past papers here are nearly all stored as "Medium".
   */
  private async check(req: QuestionRequest, drafts: Draft[], pass: (questions: AdaptiveQuestion[]) => Promise<void>): Promise<void> {
    const groups: Draft[][] = [];
    for (let i = 0; i < drafts.length; i += 6) groups.push(drafts.slice(i, i + 6));
    // Each group is passed on by itself, so a slow one holds up nobody else.
    await Promise.all(groups.map(async (g) => pass(await this.checkGroup(req, g).catch((e) => this.note(req, 'answer check failed', e)))));
  }

  private async checkGroup(req: QuestionRequest, drafts: Draft[]): Promise<AdaptiveQuestion[]> {
    const { subject, config } = req;
    const listed = drafts.map((d, i) => `Question ${i + 1}: ${d.question}\n${d.options.map((o, k) => `${k + 1}) ${o}`).join('\n')}`).join('\n\n');
    const topics = subject.topics.map((t, i) => `${i + 1}. ${t}`).join('\n');
    const prompt = `Solve each question below on your own. Work it out before you choose.

Exam: ${config.examName}. Subject: ${subject.name}.

${listed}

Topic list:
${topics}
${subject.dropped?.length ? `\nNo longer in this syllabus: ${subject.dropped.join('; ')}\n` : ''}
For each question return:
- "n": the question number
- "answer": the number of the one correct option, or 0 if none or more than one is correct
- "clear": false if it is ambiguous, damaged (a missing symbol or fraction, or stray text), out of date, gives facts that contradict each other, gives an example, code or pattern that its own rule doesn't reproduce exactly (test every letter and number), or needs a figure, passage, table or underlined words that aren't shown
- "topic": the number of the best matching topic, or 0 if it belongs to none or to a unit no longer in the syllabus
- "steps": a whole number, how many separate results or facts a candidate must work out or recall to be sure of the answer. Recalling one fact is 1. Judging three statements is 3
- "why": one or two sentences saying why the answer is right, without option letters or numbers${languageRule(subjectLanguage(subject, req.language)).startsWith('Write in clear') ? '' : `. ${languageRule(subjectLanguage(subject, req.language))}`}

Return only a JSON array of these objects.`;
    const res = await this.ask(
      prompt,
      'You check exam questions carefully. Return valid JSON only.',
      { userId: req.userId, operation: 'baseline_answer_check', temperature: 0, responseJson: true, thinkingBudget: 4096 },
    );
    const out: AdaptiveQuestion[] = [];
    const used = new Set<number>();
    for (const v of parseArray(res.reply)) {
      const n = Number(v?.n) - 1;
      const d = drafts[n];
      const topic = subject.topics[Number(v?.topic) - 1];
      const difficulty = levelFromSteps(v?.steps);
      if (!d || used.has(n) || !topic || v?.clear !== true || Number(v?.answer) !== d.correctIndex + 1 || !difficulty) continue;
      used.add(n);
      out.push({
        id: d.id, subjectId: subject.id, subject: subject.name, topic, difficulty, type: 'MCQ',
        question: d.question, options: d.options, correctAnswer: d.options[d.correctIndex], explanation: d.explanation || String(v.why || '').trim(),
        identityStatus: 'UNANCHORED', source: d.source, sourceLabel: d.sourceLabel, keyCheck: 'blind_solve_agreed',
        ...(d.source === 'ai_written' ? { generatedBy: 'gemini' as const, generatedAt: Date.now() } : {}),
      });
    }
    return out;
  }
}

export const adaptiveCatService = new AdaptiveCatService();
