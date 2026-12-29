import type { CompanionEvent } from '../events';
import type { Emotion } from '../emotions';
import type { Speaker } from '../../landingGuide/director';
import type { Lang, PageKey } from './pages';
import type { PairAction } from '../../api/companionPair';

/** Fixed lines for things that need no thinking: a form field, a step, a result while the server is away. */
export interface PairLine { who: Speaker; text: string; emotion: Emotion }
type Say = (hi: string, en: string) => string;
const M = (text: string, emotion: Emotion = 'encouraging'): PairLine => ({ who: 'male', text, emotion });
const F = (text: string, emotion: Emotion = 'happy'): PairLine => ({ who: 'female', text, emotion });

export interface Reply { lines: PairLine[]; intent: string; action?: PairAction }
const open = (page: PageKey, label: string): PairAction => ({ id: `open_${page}`, label, level: 'recommend', requiresConfirmation: false, run: { kind: 'page', page } });

const FORM_ERRORS: Record<Extract<CompanionEvent, { type: 'form_error' }>['kind'], (s: Say) => PairLine[]> = {
  email_taken: (s) => [M(s('Is email se account pehle se hai. Neeche “Sign in” se andar aa jaiye.', 'There’s already an account with this email. Use “Sign in” below.'))],
  wrong_credentials: (s) => [M(s('Email ya password match nahi hua. Caps Lock dekh lijiye, ya “Forgot password” se naya bana lijiye.', 'The email or password didn’t match. Check Caps Lock, or make a new one with “Forgot password”.'))],
  bad_email: (s) => [M(s('Email ek baar dekh lijiye, naam@gmail.com jaisa hona chahiye.', 'Have another look at the email. It should look like name@gmail.com.'))],
  weak_password: (s) => [M(s('Password kam se kam 6 characters ka rakhiye.', 'Make the password at least 6 characters long.'))],
  name_missing: (s) => [F(s('Aapka naam reh gaya!', 'You missed your name!'), 'curious')],
  network: (s) => [M(s('Internet atak gaya lagta hai. Connection dekh kar dobara try kijiye, aapka likha hua yahin hai.', 'The connection seems to have dropped. Check it and try again; what you typed is still here.'), 'thinking')],
  too_many: (s) => [M(s('Bahut baar try ho gaya. Thodi der ruk kar phir kijiye.', 'That’s a lot of tries. Wait a little, then go again.'))],
  popup: (s) => [M(s('Google wali window band ho gayi thi. Button dobara dabaiye.', 'The sign-in window closed early. Press the button again.'))],
  role_conflict: (s) => [M(s('Yeh email pehle se doosri tarah ke account mein hai. Usi mein aage badhiye, ya support se baat kijiye.', 'This email already belongs to the other kind of account. Continue with that one, or ask support.'), 'thinking')],
  link_expired: (s) => [M(s('Yeh link ab kaam nahi karega. Naya link mangwa lijiye.', 'This link no longer works. Ask for a new one.'))],
  not_verified: (s) => [M(s('Abhi verify nahi dikh raha. Email mein link khol kar phir dabaiye.', 'It isn’t verified yet. Open the link in your email, then press again.')), F(s('Spam folder bhi dekh lena.', 'Peek in the spam folder too.'), 'curious')],
  choice_missing: (s) => [M(s('Ek option chunna baaki hai, phir aage badh sakte hain.', 'One choice is still missing. Pick it and you can go on.'))],
  other: (s) => [M(s('Kuch atak gaya. Upar likha message dekhiye aur ek baar phir try kijiye.', 'Something got stuck. Read the message on the page and try once more.'), 'thinking')],
};

const STEPS: Record<string, (s: Say) => PairLine[]> = {
  details: (s) => [M(s('Apna paper ya post chuniye, taaki faltu syllabus na dikhe.', 'Choose your own paper or post, so you don’t see syllabus you don’t need.'), 'focused')],
  subjects: (s) => [M(s('Sirf wahi subjects rakhiye jo aapko padhne hain. Sawaal inhi se aayenge.', 'Keep only the subjects you’ll study. Questions come from these.'), 'focused')],
  level: (s) => [F(s('Jo sach lage wahi chuno. Yeh marks nahi hai, bas pehla sawaal kitna mushkil ho, itna hi.', 'Pick what feels true. It isn’t a mark; it only sets how hard the first question is.'), 'encouraging')],
  target: (s) => [M(s('Target pata ho to likh dijiye. Nahi pata to khaali chhod dijiye.', 'Fill in a target if you have one. If not, leave it empty.'), 'listening')],
  preferences: (s) => [F(s('Bas yeh aakhri step! Roz ka time wahi likhna jo sach mein nikal paao.', 'Last step! Put the time you can really manage each day.'), 'happy')],
};

const STREAKS = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

/** Null: nothing worth saying. */
export function replyTo(e: CompanionEvent, lang: Lang): Reply | null {
  const s: Say = (hi, en) => (lang === 'hi' ? hi : en);
  switch (e.type) {
    case 'role_chosen':
      return { intent: 'page_help', lines: [e.role === 'student' ? F(s('Badhiya, student! “Continue” dabao.', 'A student, great! Press “Continue”.'), 'excited') : M(s('Swagat hai. Aap classes aur assignments bana payenge.', 'Welcome. You’ll be able to run classes and assignments.'), 'happy')] };
    case 'password_focused':
      return { intent: 'page_help', lines: [F(s('Password hum nahi dekhte. Kam se kam 6 characters rakhna.', 'We don’t see your password. Use at least 6 characters.'), 'happy')] };
    case 'field_invalid':
      if (e.problem === 'missing') return { intent: 'page_help', lines: [M(s('Yeh field khaali hai. Bhar dijiye, phir aage.', 'This field is empty. Fill it in to go on.'))] };
      if (e.field === 'email') return { intent: 'page_help', lines: [M(s('Email mein kuch chhoot gaya. @ aur .com dekh lijiye.', 'Something’s missing in the email. Check the @ and the .com.'))] };
      if (e.field === 'password') return { intent: 'page_help', lines: [M(s('Thoda lamba password. Kam se kam 6 characters.', 'A slightly longer password, please: at least 6 characters.'))] };
      return { intent: 'page_help', lines: [M(s('Isse ek baar phir dekh lijiye.', 'Have another look at this one.'))] };
    case 'field_fixed':
      return { intent: 'encourage', lines: [F(s('Haan, ab sahi hai!', 'Yes, that’s right now!'), 'happy')] };
    case 'form_error':
      return { intent: 'page_help', lines: FORM_ERRORS[e.kind](s) };
    case 'account_created':
      return { intent: 'celebrate', lines: [F(s('Account ban gaya!', 'Your account is ready!'), 'celebrating'), M(s('Ab bas email verify karna hai. Link aapke inbox mein hai.', 'Now just verify your email. The link is in your inbox.'), 'happy')] };
    case 'email_verified':
      return { intent: 'celebrate', lines: [F(s('Email verify ho gaya, welcome!', 'Email verified. Welcome!'), 'celebrating')] };
    case 'exam_chosen':
      return { intent: 'encourage', lines: [F(s(`${e.exam}, theek hai! Ab sab kuch isi ke hisaab se.`, `${e.exam} it is! Everything follows from that now.`), 'happy'), ...((e.step && STEPS[e.step]?.(s)) || [])] };
    case 'setup_step':
      return STEPS[e.step] ? { intent: 'page_help', lines: STEPS[e.step](s) } : null;
    case 'setup_finished':
      return { intent: 'celebrate', lines: [F(s('Set-up poora! Ho gaya.', 'Set-up done!'), 'celebrating'), ...(!e.check ? [] : [M(s('Aage ek chhota check hai jo batata hai kahan se shuru karna hai.', 'Next is a short check that finds where to begin.'), 'happy')])] };
    case 'assessment_completed': {
      if (e.baseline) return { intent: 'explain_result', lines: [F(s('Poora kar liya, shaabash!', 'You finished it, well done!'), 'celebrating'), M(s('Yeh pass ya fail nahi, shuruaati point hai. Sabse upar wale topic se chalte hain.', 'It’s a starting point, not a pass or fail. Begin with the topic at the top.'), 'focused')] };
      if (typeof e.accuracy !== 'number') return null;
      const score = `${Math.round(e.accuracy)}%`;
      return e.accuracy >= 70
        ? { intent: 'celebrate', action: open('report', s('Report dekho', 'See the report')), lines: [F(s(`${score}! Mehnat dikh rahi hai.`, `${score}! Your work is showing.`), 'celebrating'), M(s('Chhoote hue sawaal bhi ek baar dekh lijiye.', 'Look over the ones you missed too.'), 'proud')] }
        : { intent: 'explain_result', action: open('report', s('Report dekho', 'See the report')), lines: [M(s(`${score}. Report mein dekhte hain kaun sa topic atka.`, `${score}. Let’s see in the report which topic got stuck.`), 'encouraging')] };
    }
    case 'chapter_completed':
      return { intent: 'encourage', action: open('tests', s('Sawaal lagao', 'Practise')), lines: [F(s('Chapter poora! Ab kuch sawaal lagao to yaad rahega.', 'Chapter done! A few questions now will help it stick.'), 'proud')] };
    case 'milestone_achieved':
      return { intent: 'celebrate', lines: [F(s(`Naya badge: ${e.title}!`, `New badge: ${e.title}!`), 'celebrating')] };
    case 'study_streak_updated':
      return STREAKS.includes(e.days) ? { intent: 'celebrate', lines: [F(s(`${e.days} din lagaataar! Aise hi.`, `${e.days} days in a row! Keep it up.`), 'proud')] } : null;
    case 'plan_task_done':
      return { intent: 'encourage', lines: [F(s('Ek kaam khatam!', 'One task done!'), 'happy')] };
    case 'long_study_session':
      return { intent: 'encourage', action: { id: 'take_break', label: s('Chhota break', 'Take a break'), level: 'execute', requiresConfirmation: false, run: { kind: 'local', what: 'break' } }, lines: [F(s(`${e.minutes} minute se padh rahe ho. Aankhon ko thoda aaraam?`, `You’ve studied for ${e.minutes} minutes. Rest your eyes a moment?`), 'encouraging')] };
    case 'notifications_arrived':
      return { intent: 'platform_help', action: open('notifications', s('Dekho', 'Open')), lines: [F(e.count === 1 ? s('Ek nayi notification aayi hai.', 'You have a new notification.') : s(`${e.count} nayi notifications aayi hain.`, `You have ${e.count} new notifications.`), 'curious')] };
    default:
      return null;
  }
}

/** Shown when a question could not reach the server at all. */
export const unreachable = (lang: Lang, page: string): PairLine[] => [
  M(lang === 'hi' ? `Abhi server tak baat nahi pahunch rahi. Thodi der mein phir poochhiye.${page ? ` Tab tak: ${page}` : ''}` : `I can’t reach the server right now. Ask me again in a bit.${page ? ` Meanwhile: ${page}` : ''}`, 'thinking'),
];
