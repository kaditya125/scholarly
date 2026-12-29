/**
 * Past-paper questions for the baseline, each exam under its own rule for what may be shown.
 *
 * Whole papers are loaded, never loose questions, because a paper can only be trusted as a whole:
 * machine-written sets carry official labels but answer "A" almost every time. What passes here is
 * a candidate. adaptiveCat then solves it blind, and it reaches a student only if the two agree.
 */
import { db } from '../../../config/firebase';
import { logger } from '../../../utils/logger';
import { isProvisionalKey, needsFigure, plainText, provenanceRefusal, textKey } from '../../../agents/tools/adapters/pastPapers';
import type { BankPolicy, ExamConfiguration, ExamSubject } from '../../exam/onboardingConfig';
import { baselineSources } from './baselineSources';

export interface BankCandidate {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  /** What the student is told about where it came from. */
  sourceLabel: string;
}

const base = (q: any) => q?.origin !== 'template' && q?.corpusBucket !== undefined && q?.ingestionState !== 'QUARANTINED' && q?.ingestionState !== 'ARCHIVED_DUPLICATE';

const POLICIES: Record<Exclude<BankPolicy, 'none'>, { accepts: (q: any) => boolean; label: string | ((q: any) => string) }> = {
  // Real papers whose key is the transcriber's, not one published by SSC, so the label doesn't say "official".
  'ssc-transcribed': { accepts: (q) => provenanceRefusal(q) === null || (base(q) && q.origin === 'authentic_import' && q.verificationStatus === 'SECONDARY_CONFIRMED'), label: 'Past paper, transcribed' },
  'jee-main-official': { accepts: (q) => provenanceRefusal(q) === null, label: 'Past paper' },
  // NTA published final keys for 2020, 2025 and the 2026 re-exam. The May 2026 paper has only a coaching site's key.
  neet: {
    accepts: (q) => base(q) && ['OFFICIAL_CONFIRMED', 'SECONDARY_CONFIRMED'].includes(q.verificationStatus),
    label: (q) => (q.verificationStatus === 'OFFICIAL_CONFIRMED' ? 'Past paper, official key' : 'Past paper, key from a coaching site'),
  },
  // Questions the exam body withdrew are left out: BPSC CCE marks them WITHDRAWN_BY_COMMISSION, and the others were never added.
  'official-key': { accepts: (q) => base(q) && q.verificationStatus === 'OFFICIAL_CONFIRMED', label: 'Past paper, official key' },
  'stet-provisional': { accepts: (q) => base(q) && isProvisionalKey(q), label: 'Past paper, BSEB’s provisional key' },
  'upsc-mirror': {
    accepts: (q) => q?.origin !== 'template' && q?.ingestionState !== 'QUARANTINED' && ['UNVERIFIED', 'OFFICIAL_CONFIRMED'].includes(q?.verificationStatus),
    label: 'Past paper, unofficial key',
  },
};

const MARKER = /^\s*(?:\(\s*([1-5]|[a-e])\s*\)|([a-e])[.)])\s*/i;

/** Drops "(1)", "(2)"… only when every option carries its own. "(A) and (B) only" is an answer, not a marker. */
function stripMarkers(options: string[]): string[] {
  const numbered = options.every((o, i) => {
    const m = o.match(MARKER);
    const mark = (m?.[1] ?? m?.[2] ?? '').toLowerCase();
    return mark === String(i + 1) || mark === 'abcde'[i];
  });
  return options.map((o) => (numbered ? o.replace(MARKER, '') : o).trim());
}

/** The paper's own question number, and markdown bold, which the app shows as asterisks. */
const tidy = (text: string) => text.replace(/^\s*(?:question\s*|q\.?\s*)?\d{1,3}\s*[.:)]\s+(?=\S)/i, '').replace(/\*\*([^*]+)\*\*/g, '$1').trim();

/** The key as an option index, or -1. Accepts five options, because BPSC papers have an (E). */
export function keyIndex(q: any): number {
  const a = String(q?.correctAnswer ?? '').trim();
  const n = Array.isArray(q?.options) ? q.options.length : 0;
  if (/^[A-E]$/i.test(a)) {
    const i = a.toUpperCase().charCodeAt(0) - 65;
    return i < n ? i : -1;
  }
  return (q?.options ?? []).findIndex((o: unknown) => String(o).trim().toLowerCase() === a.toLowerCase());
}

/** True when a paper's key is spread the way a real one is. */
export function keyLooksReal(rows: any[]): boolean {
  const counts = new Map<number, number>();
  for (const q of rows) {
    const k = keyIndex(q);
    if (k >= 0) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const n = [...counts.values()].reduce((a, b) => a + b, 0);
  return n >= 20 && Math.max(...counts.values()) / n < 0.6;
}

/** A question's text only makes sense if it doesn't lean on something we can't show. */
const LEANS_ELSEWHERE = /\b(passage|paragraph|table below|given table|following chart|pie chart|bar graph|above information|directions?\s*\(|dice|underlined|blank no|question id)|\|\s*:?-{2,}/i;
/** Options stored as picture files, and powers whose minus sign was lost in its own maths marks. */
const UNSHOWABLE = /\.(?:png|jpe?g|gif|svg|webp)\b|\uFFFD|\^\(\$\$/i;

/** Import damage: a fraction that lost its parts ("ab = ,", "…? 2 1"), or the solution run into the question. */
const DAMAGED = /=\s*,|\bif\s*,|\bratio\s*(?:of\s*)?[:\u2236]|[:\u2236]\s+[:\u2236]|\u200b|\?\s+\d+(?:\s+\d+)*\s*$|\b(?:is|of|=)\s+(?:cm|mm|km|m)\s?[23²³]?\b|:\s*\d+[\s\u200b]+\d+\s*$|→\s*true|\bhence\b.*\bcorrect answer\b/i;
/** Some sets hold the Hindi version of a question. Papers are used only where the check is in English. */
const HINDI = /[\u0900-\u097F]/;
/** Asked before an event as news. The key may stand, but nobody would ask it now. */
const DATED = /\bwill (?:host|be held|be hosting|take place)\b/i;

export function toCandidate(q: any, id: string, policy: BankPolicy): BankCandidate | null {
  if (policy === 'none' || !POLICIES[policy].accepts(q) || needsFigure(q)) return null;
  const question = tidy(plainText(q.questionText));
  const options = stripMarkers((Array.isArray(q.options) ? q.options : []).map((o: unknown) => plainText(o)));
  const correctIndex = keyIndex(q);
  if (question.length < 12 || options.length < 4 || options.length > 5 || correctIndex < 0) return null;
  if (options.some((o: string) => !o) || new Set(options.map((o: string) => o.toLowerCase().replace(/\s+/g, ' '))).size !== options.length) return null;
  if (LEANS_ELSEWHERE.test(question) || DAMAGED.test(question) || DATED.test(question) || [UNSHOWABLE, HINDI].some((r) => r.test([question, ...options].join('\n')))) return null;
  const { label } = POLICIES[policy];
  return { id: `pyq_${id}`, question, options, correctIndex, sourceLabel: `${typeof label === 'string' ? label : label(q)}${q.year ? `, ${q.year}` : ''}` };
}

interface Paper { rows: Array<{ id: string; data: any }>; at: number }
const TTL_MS = 60 * 60 * 1000;
const PAPERS_AT_ONCE = 3;
const cache = new Map<string, Promise<Paper>>();

export function clearBankCache(): void {
  cache.clear();
}

const shuffle = <T>(list: readonly T[]): T[] => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** A few random papers for the exam (or for one subject of it), shared by every student for an hour. */
async function loadPapers(examId: string, subjectId: string): Promise<Paper> {
  const { key, sources } = baselineSources(examId, subjectId);
  const hit = cache.get(key);
  if (hit) {
    const paper = await hit.catch(() => null);
    if (paper && Date.now() - paper.at < TTL_MS) return paper;
    if (cache.get(key) !== hit) return loadPapers(examId, subjectId);
  }
  const load = (async (): Promise<Paper> => {
    const picked = shuffle(sources).slice(0, PAPERS_AT_ONCE);
    const papers = await Promise.all(picked.map(async (sourceId) => {
      const snap = await db.collection('pyq_questions').where('sourceId', '==', sourceId).limit(200).get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    }));
    return { rows: papers.filter((p) => keyLooksReal(p.map((r) => r.data))).flat(), at: Date.now() };
  })();
  cache.set(key, load);
  load.catch(() => cache.delete(key));
  return load;
}

/** Up to `limit` past-paper candidates for a subject. Empty when the exam has no usable bank. */
export async function bankCandidates(config: ExamConfiguration, subject: ExamSubject, limit: number): Promise<BankCandidate[]> {
  const policy = config.assessment.bank;
  if (policy === 'none') return [];
  try {
    const { rows } = await loadPapers(config.assessment.bankExamId ?? config.examId, subject.id);
    // UPSC papers aren't tagged by subject; the check that follows sorts them by topic.
    const wanted = new Set((subject.bankSubjects ?? [subject.name]).map((s) => s.toLowerCase()));
    const seen = new Set<string>();
    const out: BankCandidate[] = [];
    for (const r of shuffle(rows)) {
      if (policy !== 'upsc-mirror' && !wanted.has(String(r.data.subject ?? '').toLowerCase())) continue;
      const c = toCandidate(r.data, r.id, policy);
      if (!c || seen.has(textKey(c.question))) continue;
      seen.add(textKey(c.question));
      out.push(c);
      if (out.length >= limit) break;
    }
    return out;
  } catch (e: any) {
    logger.warn('[BaselineBank] past papers unavailable, questions will be written instead', { examId: config.examId, subject: subject.id, error: e?.message });
    return [];
  }
}
