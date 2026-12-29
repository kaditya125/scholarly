import type { MascotActionName } from '../../components/dashboard/StudentMascotStage';
import { HERO_DOUBTS } from '../../components/landing/heroDoubts';
import { SYLLABUS_LIVE, EXAM_CHIPS } from '../examChips';
import { PRO_MONTHLY_INR, PRO_YEARLY_TOTAL_INR } from '../siteConfig';
import { PRIORITY, type Beat, type Scene, type Speaker } from './director';
import type { DuoEvent } from './events';

/**
 * Everything the two companions say on the landing page.
 *
 * He leads: welcomes, explains, points. She plays along: teases, tries things out, cheers, and is the
 * one who says "wait". They speak Hinglish, the way students here talk; he says "batata hoon", she
 * says "batati hoon".
 *
 * The page's rule holds here too: only what the product does today, and no invented numbers. A warning
 * needs a real rule behind it, named in the comment beside it.
 */

export type SpotId = 'hero' | 'how' | 'voice' | 'capabilities' | 'profile' | 'help' | 'teachers' | 'pricing' | 'start';

type Acts = Partial<Record<Speaker, MascotActionName[]>>;
const him = (text: string, more: Partial<Beat> = {}): Beat => ({ who: 'male', text, ...more });
const her = (text: string, more: Partial<Beat> = {}): Beat => ({ who: 'female', text, ...more });

/* ── Coming together ────────────────────────────────────────────────────────── */

/** Cues the stage acts on: 'enter-female' lets her walk in. */
export const WELCOME: Scene = {
  id: 'welcome', priority: PRIORITY.section, cooldownMs: Infinity, resumes: true,
  beats: [
    him('Hi! Sadhya mein swagat hai.', { look: 'student', ms: 3000 }),
    him('Ek second, meri partner aati hi hogi…', { look: 'student', acts: { male: ['Look_Around'] }, ms: 3000 }),
    her('Aa gayi, aa gayi!', { cue: 'enter-female', tone: 'happy', acts: { male: ['Smile'] }, ms: 4600 }),
    him('Hamesha last minute par!', { tone: 'happy', acts: { male: ['Laugh'], female: ['Laugh'] }, ms: 3200 }),
    her('Entry to dhamakedar thi na? Chalo, shuru karte hain!', { look: 'student', tone: 'happy', acts: { male: ['Clap'], female: ['Wave_Greeting'] }, ms: 3600 }),
  ],
};

/** The hero loop: one doubt after another, played out next to the chat. */
export const DOUBTS: Scene = {
  id: 'doubts', priority: PRIORITY.play, loop: true, resumes: true,
  beats: HERO_DOUBTS.flatMap((d, i): Beat[] => {
    const asker = d.asker;
    const helper: Speaker = asker === 'male' ? 'female' : 'male';
    const one = (who: Speaker, clip: MascotActionName): Acts => ({ [who]: [clip] });
    return [
      { who: asker, text: d.says[0], acts: one(asker, d.gestures[0]), cue: `doubt:${i}:0`, ms: 2600 },
      { who: helper, text: d.says[1], acts: one(helper, 'Thinking'), cue: `doubt:${i}:1`, ms: 2000 },
      { who: helper, text: d.says[2], acts: one(helper, 'Explain'), cue: `doubt:${i}:2`, ms: 4400 },
      { who: asker, text: d.says[3], tone: 'happy', acts: { [asker]: [d.gestures[1]], [helper]: ['Smile'] }, cue: `doubt:${i}:3`, holdable: true, ms: 5200 },
    ];
  }),
};

/* ── Sections: what it is, what it is good for, what to try ─────────────────── */

const section = (id: SpotId, beats: Beat[]): Scene => ({ id: `section:${id}`, priority: PRIORITY.section, cooldownMs: Infinity, resumes: true, beats });

export const SECTIONS: Partial<Record<SpotId, Scene>> = {
  how: section('how', [
    him('Ruko, main tumhe is section ke baare mein batata hoon!', { look: 'student', acts: { male: ['Wave_Greeting'] } }),
    him('Jawab likhne se pehle Sadhya ye chhe steps karta hai.', { target: 'steps', walk: true, acts: { male: ['Explain'] } }),
    her('Matlab sirf jawab nahi, poora raasta dikhta hai.', { target: 'steps', acts: { female: ['Nod_Yes'] } }),
    her('Pehla step padh ke dekho: sawaal ko samajhna!', { target: 'steps', look: 'student', tone: 'happy', acts: { female: ['Smile'] } }),
  ]),
  voice: section('voice', [
    her('Ab meri favourite cheez: bolkar poochho!', { look: 'student', tone: 'happy', acts: { female: ['Clap'] } }),
    him('Hindi, English ya dono mix. Beech mein tok bhi sakte ho.', { acts: { male: ['Explain'] } }),
    her('Ye button dabao, asli baatcheet suno.', { target: 'voice-play', walk: true, acts: { male: ['Smile'] } }),
  ]),
  capabilities: section('capabilities', [
    him('Yahan padhne ke alag-alag tareeke hain.', { look: 'student', acts: { male: ['Explain'] } }),
    her('Kitaab ka sawaal? Bas photo kheench lo!', { target: 'cap-photo', walk: true, tone: 'happy' }),
    him('Apne notes daalo, phir unhi se sawaal poochho.', { target: 'cap-notes' }),
    her('Kisi bhi card par mouse le jao, main batati hoon.', { look: 'student', acts: { female: ['Wave_Greeting'] } }),
  ]),
  profile: section('profile', [
    him('Ek baar apna exam aur level batao…', { target: 'profile-card', walk: true }),
    him('…phir har jawab tumhare hisaab se aata hai.', { look: 'student', acts: { male: ['Explain'] } }),
    her('Level nahi pata? Ek chhota test khud dhoondh leta hai.', { target: 'profile-level', acts: { male: ['Nod_Yes'] } }),
  ]),
  help: section('help', [
    her('Koi sawaal mann mein hai? Sharmao mat!', { look: 'student', acts: { female: ['Confused_Shrug'] } }),
    him('In mein se ek dabao, AI guide turant jawab dega.', { target: 'help-queries', walk: true }),
    him('Insaan se baat karni ho to woh bhi hai.', { target: 'help-human' }),
  ]),
  teachers: section('teachers', [
    him('Padhate ho? Ye hissa tumhare liye hai.', { look: 'student', acts: { male: ['Explain'] } }),
    her('Sach bataun? Live classes abhi shuru nahi hui hain.', { look: 'student', acts: { female: ['Shake_No'] } }),
    him('Kya chalu hai aur kya aane wala hai, yahan likha hai.', { target: 'teachers-more', walk: true }),
  ]),
  pricing: section('pricing', [
    him('Dono plan mein wahi tutor hai. Farak sirf limit ka hai.', { look: 'student', acts: { male: ['Explain'] } }),
    her('Free se shuru karo. Card bhi nahi maangte!', { target: 'plan-free', walk: true, tone: 'happy' }),
    him('Zyada chahiye? Mahina ya saal, chun ke dekho.', { target: 'plan-billing' }),
  ]),
  start: section('start', [
    her('Itna saath ghoom liye! Ab tumhari baari.', { look: 'student', tone: 'happy', acts: { male: ['Clap'], female: ['Clap'] } }),
    him('Jo aaj atka hua hai, usi sawaal se shuru karo.', { target: 'start-now', acts: { female: ['Smile'] } }),
  ]),
};

/* ── Things under the pointer ───────────────────────────────────────────────── */

export interface Visitor { signedIn: boolean }

const tip = (key: string, beats: Beat[], kind: 'explain' | 'warning' = 'explain'): Scene => ({
  id: `tip:${key}`, about: key, priority: PRIORITY[kind], cooldownMs: 45_000, beats: beats.map((b) => ({ target: key, ...b })),
});

const yes: Acts = { female: ['Thumbs_Up'] };
const wait: Acts = { female: ['Shake_No'], male: ['Confused_Shrug'] };

/** What they say about a control, or null when there is nothing to say. */
export function tipFor(key: string, visitor: Visitor): Scene | null {
  if (key.startsWith('exam:')) return examTip(key);
  switch (key) {
    case 'hero-start':
      return tip(key, visitor.signedIn
        ? [him('Isse seedha apne dashboard par pahunchoge.')]
        : [him('Haan, yahin se shuru hota hai. Free account banta hai.', { acts: yes })]);
    case 'hero-how': return tip(key, [her('Pehle samajhna hai? Ye page sab dikhata hai.')]);
    case 'hero-help': return tip(key, [him('Sadhya ke baare mein kuch bhi, yahan poochho.')]);
    case 'steps': return tip(key, [him('Har step padho: sawaal se jawab tak ka poora raasta.')]);
    case 'voice-play': return tip(key, [her('Dabao aur suno! Student ki awaaz AI ki hai, jawab Sadhya ke.', { acts: yes })]);
    case 'voice-syllabus': return tip(key, [him('In exams ka official syllabus loaded hai. Jo nahi hai, woh saaf bata dega.')]);
    case 'cap-photo': return tip(key, [her('Photo kheencho, chapter woh khud pehchaan leta hai.', { acts: yes })]);
    case 'cap-notes': return tip(key, [him('PDF ya notes daalo. Jawab ke saath source bhi milega.')]);
    // The workspace drafts classes only; classes, enrolment and grading are not built (card copy)
    case 'cap-teacher': return tip(key, [her('Ruko, ye abhi ban raha hai. Live classes abhi nahi hain.', { acts: wait, tone: 'surprised' })], 'warning');
    case 'cap-listen': return tip(key, [her('Bus mein ho? Topic ko podcast bana ke suno!', { acts: yes })]);
    case 'cap-modes': return tip(key, [him('Samjhao, revise karao, quiz lo: kaam tum chuno.')]);
    case 'cap-tests': return tip(key, [him('Test do, phir dekho kahan mehnat chahiye.')]);
    case 'profile-card': return tip(key, [him('Setup mein yahi poochha jaata hai. Ye bas ek udaharan hai.')]);
    case 'profile-level': return tip(key, [him('Sahi jawab par sawaal mushkil, galat par aasaan.')]);
    case 'profile-language': return tip(key, [her('Jaise main bolti hoon, waise hi likho. Chalega!', { acts: yes })]);
    case 'help-ask': return tip(key, [him('Isse AI guide khulega, kisi bhi waqt.')]);
    case 'help-human': return tip(key, [him('Support team se baat, unke kaam ke ghanton mein.')]);
    case 'help-queries': return tip(key, [her('Koi ek dabao, jawab wahin khul jaayega.', { acts: yes })]);
    // Live classes and payouts are not live (teachers section, /for-teachers)
    case 'help-payouts': return tip(key, [her('Ek baat pehle: live classes aur payouts abhi chalu nahi hain.', { acts: wait, tone: 'surprised' })], 'warning');
    case 'teachers-more': return tip(key, [him('Aaj kya chalta hai aur kya baaki hai, sab yahan hai.')]);
    case 'teachers-join': return tip(key, [him('Account ban jaayega. Abhi classes sirf draft kar paoge.')]);
    case 'plan-free': return tip(key, [her('Sahi shuruaat! Zero rupaye, hamesha.', { acts: yes, tone: 'happy' })]);
    case 'plan-billing': return tip(key, [him('Ek baar payment. Apne aap renew nahi hota.')]);
    case 'plan-pro':
      // Checkout sends a signed-out visitor to sign up before it takes a payment (pages/Checkout.tsx)
      return visitor.signedIn
        ? tip(key, [him('Yahan se checkout khulega: UPI, card ya netbanking.')])
        : tip(key, [
            her('Ruko! Payment se pehle account banana hoga.', { acts: wait, tone: 'surprised' }),
            him('Pehle ye wala. Uske baad Pro le sakte ho.', { target: 'plan-free', walk: true }),
          ], 'warning');
    case 'start-now': return tip(key, [her('Haan, yahi! Hum andar milte hain.', { acts: yes, tone: 'happy' })]);
    default: return null;
  }
}

function examTip(key: string): Scene | null {
  const chip = EXAM_CHIPS.find((e) => `exam:${e.slug}` === key);
  if (!chip) return null;
  const live = SYLLABUS_LIVE.filter((s) => s.chip === chip.slug);
  if (live.some((s) => s.whole)) return tip(key, [him(`${chip.name}: official syllabus loaded hai. Kholo aur dekho!`, { acts: yes })]);
  if (live.length) return tip(key, [him(`${chip.name}: in papers ka syllabus loaded hai: ${live.map((s) => s.name.replace(`${chip.name} `, '')).join(', ')}.`)]);
  return tip(key, [her(`${chip.name} ka page dekh lo. Iska official syllabus abhi loaded nahi hai.`)]);
}

/* ── Things the student did ─────────────────────────────────────────────────── */

const both = (clip: MascotActionName): Acts => ({ male: [clip], female: [clip] });
const feedback = (about: string, beats: Beat[]): Scene => ({ id: `did:${about}`, about, priority: PRIORITY.feedback, cooldownMs: 1500, beats });
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function reactionTo(event: DuoEvent): Scene | null {
  switch (event.type) {
    case 'voice-ended':
      return feedback('voice-play', [
        her('Poora sun liya! Dekha, beech mein toka bhi tha?', { look: 'student', tone: 'happy', acts: both('Clap') }),
        him('Apne sawaal ke saath bhi aise hi baat hoti hai.', { look: 'student', acts: { male: ['Smile'] } }),
      ]);
    case 'voice-failed':
      return { ...feedback('voice-play', [him('Awaaz nahi chali. Internet dekh kar dobara dabao.', { target: 'voice-play', tone: 'surprised', acts: { female: ['Confused_Shrug'] } })]), priority: PRIORITY.warning };
    case 'billing-chosen':
      return feedback('plan-billing', [event.billing === 'yearly'
        ? him(`12 mahine ke ${rupees(PRO_YEARLY_TOTAL_INR)}, ek hi baar.`, { target: 'plan-billing', acts: { female: ['Nod_Yes'] } })
        : him(`Ek mahine ke ${rupees(PRO_MONTHLY_INR)}. Exam paas ho to kaafi hai.`, { target: 'plan-billing', acts: { female: ['Nod_Yes'] } })]);
    case 'help-asked':
      return feedback('help-queries', [her('Khul gaya! Jawab wahan aa raha hai.', { look: 'student', tone: 'happy', acts: both('Thumbs_Up') })]);
    default: return null;
  }
}

/** Tapped on: the other one finds it funny. */
export const tickled = (who: Speaker): Scene => ({
  id: 'tickled', priority: PRIORITY.play, cooldownMs: 6000,
  beats: [{ who, text: who === 'male' ? 'Arre! Gudgudi hoti hai!' : 'Hehe! Phir se mat karna!', tone: 'surprised', acts: { [who]: ['Surprised', 'Laugh'], [who === 'male' ? 'female' : 'male']: ['Laugh'] }, ms: 3400 }],
});
