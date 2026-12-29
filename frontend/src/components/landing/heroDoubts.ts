import type { MascotActionName } from '../dashboard/StudentMascot3D';

export type Speaker = 'male' | 'female';

/** One doubt played out in the hero: a companion asks, the other explains, and the chat shows it. */
export interface HeroDoubt {
  exam: string;
  asker: Speaker;
  question: string;
  answer: string;
  /** Shown after the answer, in bold. */
  key: string;
  mistake: string;
  sources: { label: string; kind: 'book' | 'notebook' }[];
  /** What the companions say, in order: asking, looking it up, explaining, getting it. */
  says: [string, string, string, string];
  /** What the asker does while asking and at the end. */
  gestures: [MascotActionName, MascotActionName];
}

/** Public claims about real syllabus facts: check any change. Keep them short, the card is sized to the longest. */
export const HERO_DOUBTS: HeroDoubt[] = [
  {
    exam: 'NEET · Class 12',
    asker: 'male',
    question: 'Why does the resistance of a metal go up when it heats up?',
    answer: 'Heat makes the metal’s ions vibrate harder, so drifting electrons collide more often and the time between collisions, τ, gets shorter.',
    key: 'ρ = m / (n e² τ), so the resistance rises.',
    mistake: 'Semiconductors do the opposite. Heating frees many more carriers, so their resistance falls.',
    sources: [
      { label: 'NCERT Physics XII — Current Electricity', kind: 'book' },
      { label: 'Your notebook — Class 12 revision', kind: 'notebook' },
    ],
    says: ['Garam taar mein resistance zyada? Kyun?', 'Ruko, dekhti hoon.', 'Ions hilte hain, electrons takraate hain.', 'Ohh, ab samjha!'],
    gestures: ['Confused_Shrug', 'Thumbs_Up'],
  },
  {
    exam: 'UPSC · Polity',
    asker: 'female',
    question: 'Can the Rajya Sabha reject a Money Bill?',
    answer: 'No. It can only suggest changes, and it must return the bill within 14 days. The Lok Sabha is free to accept or ignore them.',
    key: 'Article 109 sets this procedure.',
    mistake: 'Not every financial bill is a Money Bill. The Speaker’s certificate under Article 110 settles it.',
    sources: [
      { label: 'Constitution of India — Articles 109 and 110', kind: 'book' },
      { label: 'NCERT Political Science XI — Legislature', kind: 'book' },
    ],
    says: ['Rajya Sabha isse rok sakti hai kya?', 'Ek second, dekhta hoon.', '14 din milte hain, rokne ka haq nahi.', 'Ab clear hai!'],
    gestures: ['Thinking', 'Nod_Yes'],
  },
  {
    exam: 'SSC CGL · Maths',
    asker: 'male',
    question: 'Why is sin²θ + cos²θ always equal to 1?',
    answer: 'Take a right triangle with hypotenuse 1. Its other two sides are sin θ and cos θ, and Pythagoras says their squares add up to 1².',
    key: 'sin²θ + cos²θ = 1, for every angle.',
    mistake: 'sin²θ means (sin θ)². It is not the sine of θ².',
    sources: [
      { label: 'SSC CGL official syllabus — Trigonometry', kind: 'book' },
      { label: 'NCERT Maths X — Trigonometry', kind: 'book' },
    ],
    says: ['Hamesha 1? Har angle par?', 'Achha sawaal! Dekhti hoon.', 'Ye to bas Pythagoras hai, bhes badalkar!', 'Itna simple!'],
    gestures: ['Surprised', 'Clap'],
  },
  {
    exam: 'JEE · Chemistry',
    asker: 'female',
    question: 'Why does ice float on water?',
    answer: 'In ice, hydrogen bonds hold the water molecules in an open cage. The same mass takes up more room than it does as a liquid.',
    key: 'Lower density, so ice floats.',
    mistake: 'Water is densest at about 4 °C, not at 0 °C.',
    sources: [
      { label: 'NCERT Chemistry XI — Chemical Bonding', kind: 'book' },
      { label: 'NCERT Physics XI — Thermal Properties of Matter', kind: 'book' },
    ],
    says: ['Barf solid hai, phir tairti kyun hai?', 'Hmm, dekhta hoon.', 'Uske molecules door-door baithte hain.', 'Wah, mast!'],
    gestures: ['Confused_Shrug', 'Laugh'],
  },
];
