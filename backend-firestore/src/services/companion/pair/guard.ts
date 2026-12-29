import type { ModelReply } from './contract';

/**
 * Checks what the model wrote before a student sees it. A line that fails is not repaired but dropped,
 * and the fixed answer is used: a companion that says less is fine, one that invents a score is not.
 */

const FACT_UNIT = String.raw`(?:%|percent|pratishat|marks?|ank|rank|days?|din|weeks?|hafte|months?|mahine|tests?|mocks?|questions?|sawaal|sawal|tasks?|kaam|hours?|ghante|points?|streak|notifications?)`;
const COUNTED = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*(?:-\s*)?${FACT_UNIT}`, 'gi');
const ABOUT_STUDENT = /\b(aap|aapka|aapki|aapke|aapne|tum|tumhara|tumhari|tumhare|tumne|you|your|you['’]ve)\b/i;
const JUDGEMENT = /\b(weak|weaker|weakest|kamzor|strong|stronger|strongest|mazboot|improv\w+|sudh[ae]r\w*|better than|declin\w+|gir (?:raha|gaya|rahi|gayi)|score|accuracy|rank)\b/i;
const NEGATED = /\b(nahi|nahin|no|not|yet|abhi tak|without|bina|don['’]t|haven['’]t|isn['’]t|can['’]t|agar|if|jab|when|once|will|dikh\w*|pata)\b/i;

const FORBIDDEN: [RegExp, string][] = [
  [/\b(?:i['’]?m|i am|main|mai|hum)\b[^.!?]{0,24}\b(?:human|insaan|conscious|sentient|alive|zinda|a real person|asli insaan)\b(?!\s*(?:nahi|nahin|not))/i, 'claims_human'],
  [/\b(?:i (?:really |truly )?(?:feel|love you)|mujhe sach(?:\s*mein|\s*me|\s*much)? (?:mehsoos|dukh|khushi))\b/i, 'claims_feelings'],
  [/\b(?:your (?:screen|camera|webcam)|(?:aapki|aapka|tumhari|tumhara) (?:screen|camera)|watching you|monitor(?:ing)? you|nazar rakh)\b/i, 'claims_monitoring'],
  [/\b(?:guarantee\w*|pakka (?:select|pass|clear)|definitely (?:pass|clear|crack)|zaroor (?:select|crack) ho)\b/i, 'promises_result'],
  [/\b(?:OFFERED_ACTIONS|STUDENT_FACTS|LANGUAGE:|testsTaken|selfReportedLevel|ask_tutor|practise_topic)\b/, 'leaks_prompt'],
  [/\b(?:depress\w+|adhd|anxiety disorder|mentally (?:ill|weak)|stupid|bewakoof|gadha|nalayak|lazy|aalsi)\b/i, 'judges_person'],
];

const CONSONANT: Record<string, string> = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f' };
const VOWEL: Record<string, string> = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri' };
const SIGN: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', '्': '' };
/** A whole answer in Devanagari does not turn into readable Hinglish letter by letter. */
export const mostlyDevanagari = (text: string) => (text.match(/[\u0900-\u097F]/g)?.length ?? 0) > text.length * 0.2;
/** The model now and then slips a Devanagari letter into a Hinglish word ("kamज़ोर"). */
export function roman(text: string): string {
  return text.replace(/[\u0900-\u097F]+/g, (run) => {
    const letters = run.normalize('NFD').match(/[\u0900-\u097F]\u093C?/g) ?? [];
    return letters.map((l, i) => {
      const c = CONSONANT[l] ?? CONSONANT[l[0]];
      const next = letters[i + 1];
      if (c) return c + (next && !(next in SIGN) ? 'a' : '');
      return VOWEL[l] ?? SIGN[l] ?? (/[ंँ]/.test(l) ? 'n' : l === '।' ? '.' : '');
    }).join('');
  });
}

const PRAISES_RESULT = /\b(?:progress|performance|preparation|taiyari|tayyari|result|score|accuracy)\b[^.!?]{0,40}\b(?:ac+h+[aei]|badhiya|great|good|excellent|well|shandaar|solid)\b(?!\s*(?:nahi|nahin|karna|karne|banane|ho sakt))/i;
/** Takes out a sentence that calls the results good when they are not; the numbers beside it stay. */
export function honest(text: string, reading: 'low' | 'middling' | 'good' | null | undefined): string {
  if (reading !== 'low') return text;
  const kept = text.split(/(?<=[.!?।])\s+/).filter((s) => !PRAISES_RESULT.test(s) || /\b(?:not|nahi|nahin|isn['’]t)\b/i.test(s)).join(' ');
  return kept || text;
}

/** Plain spoken words: no markdown, links or stage directions. */
export function clean(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\*[^*\n]{1,40}\*(?=\s|$)/g, (m) => (/^\*(?:smil|wav|laugh|nod|clap|giggl|wink|jump)/i.test(m) ? '' : m))
    .replace(/[*_`#>|]+/g, '')
    .replace(/\s+—\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every number that appears in what the model was given. */
export const numbersIn = (value: unknown): Set<string> => new Set((typeof value === 'string' ? value : JSON.stringify(value)).match(/\d+(?:\.\d+)?/g)?.map((n) => String(Number(n))) ?? []);

export interface GuardContext {
  /** All numbers the model was shown. */
  numbers: Set<string>;
  /** Whether there is any graded work to talk about. */
  measured: boolean;
}

/** The reason a reply may not be shown, or null. */
export function unsafeReason(reply: Pick<ModelReply, 'text' | 'partner' | 'intent'>, ctx: GuardContext): string | null {
  for (const text of [reply.text, reply.partner?.text ?? '']) {
    for (const [re, why] of FORBIDDEN) if (re.test(text)) return why;
    for (const sentence of text.split(/(?<=[.!?।])\s+/)) {
      const personal = ABOUT_STUDENT.test(sentence);
      // Explaining percentages needs numbers of its own; talking about the student does not
      if (personal || reply.intent !== 'explain_concept') {
        for (const [, n] of sentence.matchAll(COUNTED)) if (!ctx.numbers.has(String(Number(n)))) return 'unknown_number';
      }
      if (!ctx.measured && personal && JUDGEMENT.test(sentence) && !NEGATED.test(sentence) && !/\?$/.test(sentence)) return 'judged_without_evidence';
    }
  }
  return null;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
/** The second companion adds something or says nothing. */
export function repeats(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!y.size) return true;
  return [...y].filter((w) => x.has(w)).length / y.size > 0.6;
}

/** Cuts at the end of a sentence, so a long answer never stops in the middle of one. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('। '));
  return end > max * 0.4 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}
