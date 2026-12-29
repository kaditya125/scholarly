/**
 * Where the student is, and what the two companions can say about it without asking anybody.
 *
 * The keys are the same as in backend-firestore/src/services/companion/pair/pages.ts; a test compares
 * the two and checks that every route in App.tsx has an entry here. Only the key is ever sent to the
 * server, never the address.
 */
export type Lang = 'hi' | 'en';
export type Words = Record<Lang, string>;
const w = (hi: string, en: string): Words => ({ hi, en });

export interface PageGuide {
  /** What he says on the first visit. */
  he: Words;
  /** What she adds, where it helps. */
  she?: Words;
  /** Questions offered in the box. */
  ask?: Words[];
}

const HELP = w('Yahan kya karna hai?', 'What do I do here?');
const PROGRESS = w('Mera progress kaisa hai?', 'How am I doing?');
const NEXT = w('Aaj kya padhun?', 'What should I study today?');

const define = <K extends string>(g: Record<K, PageGuide>) => g;
export const PAGE_GUIDES = define({
  signup: { he: w('Pehle batayiye, aap student hain ya teacher. Phir naam, email aur password.', 'First choose student or teacher. Then your name, email and a password.'), she: w('Bas do step hain, main yahin hoon.', 'Just two steps. I’m right here.') },
  signin: { he: w('Wahi email aur password daaliye jisse account banaya tha. Google se banaya tha to neeche Google wala button.', 'Use the email and password you signed up with. If you used Google, press the Google button below.') },
  verify_email: { he: w('Aapke email par ek link gaya hai. Use khol kar wapas aaiye aur “I’ve verified” dabaiye.', 'We sent a link to your email. Open it, come back and press “I’ve verified”.'), she: w('Inbox mein nahi mila? Spam bhi dekh lena.', 'Not in your inbox? Check spam too.') },
  select_role: { he: w('Sahi wala chuniye. Baad mein yeh sirf support badal sakta hai.', 'Pick the one that fits. Only support can change it later.') },
  consent: { he: w('Yeh short summary hai. Poori baat links mein hai. Padh kar khud faisla kijiye.', 'This is a short summary; the links have the full text. Read it and decide for yourself.'), she: w('Koi jaldi nahi hai.', 'There’s no hurry.') },
  onboarding: { he: w('Kuch sawaal, taaki padhai aapke exam ke hisaab se ho. Baad mein Settings se badal sakte hain.', 'A few questions, so your study fits your exam. You can change them later in Settings.') },
  teacher_onboarding: { he: w('Yahan aapki teaching profile banti hai. Aap chaahein tabhi students ko dikhegi.', 'This builds your teaching profile. Students see it only if you publish it.') },
  terms: { he: w('Yeh Sadhya ke rules hain. Jo samajh na aaye, support se pooch sakte hain.', 'These are the rules for using Sadhya. If something isn’t clear, support can explain.') },
  privacy: { he: w('Yahan likha hai ki kaun sa data rakha jaata hai, kyun, aur kaise hatwa sakte hain.', 'This says what data is kept, why, and how to have it removed.') },
  refunds: { he: w('Paisa kab wapas hota hai, sab yahan likha hai.', 'This explains when a payment is refunded.') },
  security: { he: w('Account aur data kaise surakshit rehta hai, yeh yahan hai.', 'How your account and data are protected.') },
  policies: { he: w('Saari policies ek jagah.', 'All the policies in one place.') },
  baseline: { he: w('Ek sawaal ek baar mein. Time limit nahi, pass-fail nahi, aur har jawab save hota hai. Na aaye to “I don’t know this yet” chuniye.', 'One question at a time. No time limit, no pass or fail, and every answer is saved. If you don’t know, choose “I don’t know this yet”.'), she: w('Sawaalon ke waqt hum chup rahenge. All the best!', 'We’ll stay quiet during the questions. All the best!'), ask: [w('Yeh check kis liye hai?', 'What is this check for?')] },
  baseline_question: { he: w('Ek option chuniye, phir “Save and continue”. Beech mein rukna ho to “Save and leave”, jawab save rahenge.', 'Choose one option, then “Save and continue”. To stop, press “Save and leave”; your answers are kept.') },
  test: { he: w('', '') },
  baseline_report: { he: w('Yeh aapka shuruaati point hai. Upar wale topic se kaam shuru karte hain.', 'This is your starting point. Begin with the topic at the top.'), ask: [w('Is result ka matlab kya hai?', 'What does this result mean?'), NEXT] },
  attempt: { he: w('Galat wale sawaalon ke solution pehle padhiye. Sabse zyada wahin seekhte hain.', 'Read the solutions of the ones you missed first. That’s where most of the learning is.'), ask: [NEXT] },
  report: { he: w('Yahan dekhiye kaun sa topic baar baar atak raha hai.', 'Look here for the topic that keeps going wrong.'), ask: [PROGRESS, NEXT] },
  dashboard: { he: w('Yeh aapka home hai. Test, plan aur tutor yahin se khulte hain.', 'This is your home: tests, plan and tutor all start here.'), ask: [PROGRESS, NEXT] },
  welcome: { he: w('Set-up ho gaya. Ab dashboard par chalte hain.', 'Set-up is done. On to the dashboard.') },
  chat: { he: w('Yahan sawaal likhiye ya photo daaliye. Tutor poora solve karke samjhata hai.', 'Type a question or add a photo. The tutor works it out with you.'), ask: [NEXT] },
  research: { he: w('Kisi topic ki tah tak jaana ho to yahan. Mujhe yeh jagah pasand hai.', 'For getting to the bottom of a topic. My kind of place.'), ask: [HELP] },
  flashcards: { he: w('Palatne se pehle khud yaad kijiye. Dimaag mein baat tabhi baithti hai.', 'Try to recall it before you turn the card. That’s when it sticks.'), ask: [HELP] },
  tests: { he: w('Poora mock, ek topic, ya purane paper ke sawaal. Kam time ho to ek topic ke 10 sawaal.', 'A full mock, one topic, or past-paper questions. Short on time? Ten questions on one topic.'), she: w('Chhota set bhi set hota hai!', 'A short set still counts!'), ask: [w('Kaun sa test doon?', 'Which test should I take?'), PROGRESS] },
  analytics: { he: w('Yeh charts aapke apne jawabon se bante hain.', 'These charts come from your own answers.'), ask: [PROGRESS] },
  coverage: { he: w('Syllabus ka kaun sa hissa chhua hai aur kya baaki hai, yahan dikhta hai.', 'See which parts of the syllabus you’ve practised and what’s left.'), ask: [NEXT] },
  plan: { he: w('Aaj ke kaam yahan hain, aur har ek ke saath wajah bhi.', 'Today’s tasks, each with the reason it was chosen.'), ask: [NEXT] },
  planner: { he: w('Timetable yahan banta hai. Kaam ho jaaye to tick kar dijiye.', 'Your timetable lives here. Tick a task off when it’s done.'), ask: [w('Chhoote hue kaam ka kya karun?', 'What about the tasks I missed?'), NEXT] },
  documents: { he: w('Aapki kitaabein, purane paper aur apne notes, sab yahan.', 'Your books, past papers and own notes are here.'), ask: [w('Kaun si kitaab kholun?', 'Which book should I open?'), HELP] },
  reader: { he: w('Padhte hue koi line samajh na aaye to usi par sawaal pooch sakte hain.', 'If a line isn’t clear, you can ask about it.') },
  notebooks: { he: w('Apne notes daaliye, unse summary, cards aur quiz ban jaate hain.', 'Add your notes and get a summary, cards and a quiz from them.'), ask: [HELP] },
  podcasts: { he: w('Padhai ko sunna ho to yahan.', 'For listening to your study material.'), ask: [HELP] },
  video_lesson: { he: w('Topic batayiye, video lesson yahan banta hai.', 'Name a topic to get a video lesson.'), ask: [HELP] },
  workspace: { he: w('Yahan se tutor ko koi bhi kaam de sakte hain.', 'Start any task with the tutor from here.'), ask: [HELP] },
  explore: { he: w('Naye subjects aur material yahan dhoondhiye.', 'Find new subjects and material here.'), ask: [HELP] },
  doubts: { he: w('Aapke save kiye hue doubts yahan hain.', 'The doubts you saved are here.'), ask: [HELP] },
  my_classes: { he: w('Jin classes mein aap hain, woh yahan dikhti hain.', 'The classes you’ve joined are here.'), ask: [HELP] },
  groups: { he: w('Saath padhne ke liye group banaiye ya join kijiye.', 'Make or join a group to study together.'), ask: [HELP] },
  discussions: { he: w('Doosre students ke sawaal padhiye, ya apna poochhiye.', 'Read other students’ questions or ask your own.'), ask: [HELP] },
  community: { he: w('Yahan students aur teachers post karte hain.', 'Students and teachers post here.'), ask: [HELP] },
  chats: { he: w('Aapke private messages. Hum inhe nahi padhte.', 'Your private messages. We don’t read them.') },
  people: { he: w('Saath padhne wale log yahan dhoondh sakte hain.', 'Find people to study with.'), ask: [HELP] },
  leaderboard: { he: w('Yeh points ki ranking hai, exam ki rank nahi.', 'This ranks points, not exam ability.'), ask: [HELP] },
  passport: { he: w('Yeh aapke padhai ke safar ka passport hai. Panne palat kar dekhiye.', 'The passport of your study journey. Have a look through its pages.'), ask: [HELP] },
  notifications: { he: w('Zaroori cheez pehle dekhiye, baaki baad mein.', 'Look at what matters first; the rest can wait.'), ask: [HELP] },
  profile: { he: w('Yeh profile doosron ko dikhti hai.', 'This is the profile others see.'), ask: [HELP] },
  settings: { he: w('Exam, subjects aur notifications yahan badalte hain.', 'Change your exam, subjects and notifications here.'), ask: [HELP] },
  support: { he: w('Sadhya ke baare mein koi dikkat ho to yahan likhiye.', 'Any trouble with Sadhya? Write to us here.') },
  pricing: { he: w('Free aur Pro ka fark yahan hai. Aaraam se dekhiye.', 'The difference between Free and Pro. Take your time.') },
  checkout: { he: w('Pay karne se pehle plan aur amount ek baar dekh lijiye.', 'Check the plan and amount before you pay.') },
  refer: { he: w('Yeh link doston ko bhej sakte hain.', 'You can send this link to friends.') },
  trash: { he: w('Delete ki hui cheezein yahan se wapas la sakte hain.', 'You can restore deleted items here.') },
  teach: { he: w('Aapki classes, students aur earnings yahan hain.', 'Your classes, students and earnings.'), ask: [HELP] },
  teach_class: { he: w('Is class ke resources, assignments aur live session yahan se.', 'Resources, assignments and live sessions for this class.'), ask: [HELP] },
  /** The owl stands there by itself (landing/LiveOwlGuide); the pair has its own guide. */
  landing: { he: w('', '') },
  other: { he: w('', '') },
});
export type PageKey = keyof typeof PAGE_GUIDES;

/** First match wins. */
const ROUTES: [RegExp, PageKey][] = [
  [/^\/(signup|register)$/, 'signup'], [/^\/(signin|login)$/, 'signin'], [/^\/verify-email$/, 'verify_email'], [/^\/select-role$/, 'select_role'],
  [/^\/onboarding$/, 'onboarding'], [/^\/teacher\/onboarding$/, 'teacher_onboarding'],
  [/^\/terms$/, 'terms'], [/^\/privacy$/, 'privacy'], [/^\/refunds$/, 'refunds'], [/^\/security$/, 'security'], [/^\/policies(\/|$)/, 'policies'],
  [/^\/(baseline-assessment|assessment)\/report$/, 'baseline_report'], [/^\/(baseline-assessment|assessment)$/, 'baseline'],
  // A finished attempt says so itself (useCompanionPlace); until then it is a test
  [/^\/(test|quiz)(\/|$)/, 'test'],
  [/^\/dashboard$/, 'dashboard'], [/^\/welcome$/, 'welcome'], [/^\/read$/, 'reader'],
  [/^\/teach\/classes\/.+/, 'teach_class'], [/^\/teach\/chat$/, 'chat'], [/^\/teach\/notebooks$/, 'notebooks'], [/^\/teach\/tests$/, 'tests'], [/^\/teach\/podcasts$/, 'podcasts'], [/^\/teach\/settings$/, 'settings'],
  [/^\/teach(\/|$)/, 'teach'], [/^\/classes\/.+\/join$/, 'my_classes'],
  [/^\/(tests|exam-center)$/, 'tests'], [/^\/podcasts(\/|$)/, 'podcasts'], [/^\/video-lesson$/, 'video_lesson'], [/^\/my-classes$/, 'my_classes'],
  [/^\/(support|help-center)$/, 'support'], [/^\/(checkout|payment-success)$/, 'checkout'], [/^\/(passport|wrapped)$/, 'passport'],
  [/^\/pricing$/, 'pricing'],
];
const SAME_NAME: ReadonlySet<string> = new Set(['chat', 'research', 'flashcards', 'analytics', 'coverage', 'plan', 'planner', 'report', 'discussions', 'notebooks', 'groups', 'explore', 'profile', 'leaderboard', 'workspace', 'community', 'chats', 'people', 'documents', 'settings', 'notifications', 'doubts', 'refer', 'trash']);

/** Pages with a guide or a mood of their own, where the pair does not appear at all. */
export const WITHOUT_PAIR = /^\/($|admin(\/|$)|pipeline|content-pipeline|how-it-works|demo|referral-program|help$|about|our-team|blog|for-teachers|exams\/|join\/|contact|social|community\/social|passport\/)/;

export function pageOf(path: string): PageKey | null {
  const p = path.replace(/\/+$/, '') || '/';
  if (WITHOUT_PAIR.test(p)) return null;
  const hit = ROUTES.find(([re]) => re.test(p));
  if (hit) return hit[1];
  const name = p.slice(1);
  return SAME_NAME.has(name) ? (name as PageKey) : 'other';
}

/** Where "open X" goes. */
const ADDRESS: Partial<Record<PageKey, string>> = { baseline: '/baseline-assessment', doubts: '/doubts', my_classes: '/my-classes', video_lesson: '/video-lesson' };
export const addressOf = (key: string): string | null => (key in PAGE_GUIDES ? ADDRESS[key as PageKey] ?? `/${key}` : null);

/** Visitors see the pair only here. Everything about them is decided in the browser; nothing is sent. */
export const OPEN_TO_VISITORS: ReadonlySet<PageKey> = new Set<PageKey>(['signup', 'signin', 'verify_email', 'terms', 'privacy', 'refunds', 'security', 'policies']);
/** Graded work: no words, no movement. The one thing left is a button that explains the controls. */
export const isSilent = (page: PageKey) => page === 'test' || page === 'baseline_question';
/** Has its own companion on the page, who does the talking there (hooks/useCompanion, LibraryCompanion). */
export const hasOwnCompanion = (page: PageKey) => page === 'dashboard' || page === 'documents';
export const FORM_PAGES: ReadonlySet<PageKey> = new Set<PageKey>(['signup', 'signin', 'verify_email', 'select_role', 'onboarding', 'teacher_onboarding', 'profile', 'settings', 'consent']);
