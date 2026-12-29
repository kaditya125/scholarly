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
