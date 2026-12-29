/**
 * Short, optional breaks. Everything is worked out in code or taken from the student's own chapters, so
 * every answer is right by construction. A game is three to five rounds and then over: no points, no
 * streaks, nothing to lose by stopping.
 */
export type ActivityId = 'brain' | 'memory' | 'quiz' | 'guess' | 'word' | 'math' | 'relax' | 'mood';
export interface Round {
  prompt: string;
  /** Shown first and then hidden, for the memory game. */
  memorise?: string;
  options: string[];
  answer: number;
  explain: string;
}
export interface ActivityInfo { id: ActivityId; title: string; line: string; minutes: number }

export const ACTIVITIES: Record<ActivityId, ActivityInfo> = {
  brain: { id: 'brain', title: 'Quick brain challenge', line: 'Find what comes next', minutes: 2 },
  memory: { id: 'memory', title: 'Memory challenge', line: 'Look, then remember', minutes: 2 },
  quiz: { id: 'quiz', title: 'Rapid quiz', line: '5 questions from your syllabus', minutes: 5 },
  guess: { id: 'guess', title: 'Guess the term', line: 'From a chapter in your library', minutes: 2 },
  word: { id: 'word', title: 'Word challenge', line: 'Which word means this?', minutes: 2 },
  math: { id: 'math', title: 'Mental maths', line: 'No pen, no calculator', minutes: 2 },
  relax: { id: 'relax', title: 'Breathing break', line: 'One quiet minute', minutes: 1 },
  mood: { id: 'mood', title: 'Read my face', line: 'Guess the expression', minutes: 1 },
};
export const ROUNDS = 4;

type Random = () => number;
const int = (r: Random, from: number, to: number) => from + Math.floor(r() * (to - from + 1));
export function shuffle<T>(list: readonly T[], r: Random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function ask(prompt: string, right: string, wrong: string[], explain: string, r: Random, extra: Partial<Round> = {}): Round {
  const options = shuffle([right, ...[...new Set(wrong)].filter((w) => w !== right).slice(0, 3)], r);
  return { prompt, options, answer: options.indexOf(right), explain, ...extra };
}
const near = (n: number, r: Random) => shuffle([n + 1, n - 1, n + 10, n - 10, n + 2, n - 2].filter((x) => x > 0 && x !== n), r).map(String);

function mathRound(r: Random): Round {
  const kind = int(r, 0, 3);
  if (kind === 0) {
    const [a, b] = [int(r, 12, 29), int(r, 3, 9)];
    return ask(`${a} × ${b} = ?`, String(a * b), near(a * b, r), `${a} × ${b} = ${a * b}`, r);
  }
  if (kind === 1) {
    const [p, n] = [[5, 10, 15, 20, 25, 30, 40, 75][int(r, 0, 7)], int(r, 2, 12) * 20];
    return ask(`${p}% of ${n} = ?`, String((p * n) / 100), near((p * n) / 100, r), `${n} × ${p} ÷ 100 = ${(p * n) / 100}`, r);
  }
  if (kind === 2) {
    const [a, b] = [int(r, 120, 480), int(r, 35, 99)];
    return ask(`${a} − ${b} = ?`, String(a - b), near(a - b, r), `${a} − ${b} = ${a - b}`, r);
  }
  const n = int(r, 11, 25);
  return ask(`${n}² = ?`, String(n * n), near(n * n, r), `${n} × ${n} = ${n * n}`, r);
}

function seriesRound(r: Random): Round {
  const kind = int(r, 0, 2);
  const start = int(r, 2, 9);
  let s: number[];
  let rule: string;
  if (kind === 0) {
    const d = int(r, 3, 9);
    s = [0, 1, 2, 3, 4].map((i) => start + i * d);
    rule = `add ${d} each time`;
  } else if (kind === 1) {
    s = [0, 1, 2, 3, 4].map((i) => start * 2 ** i);
    rule = 'double it each time';
  } else {
    s = [start];
    for (let i = 1; i < 5; i++) s.push(s[i - 1] + 2 * i);
    rule = 'add 2, then 4, then 6, then 8';
  }
  return ask(`${s.slice(0, 4).join(', ')}, …?`, String(s[4]), near(s[4], r), `The rule: ${rule}.`, r);
}

function memoryRound(r: Random, i: number): Round {
  const digits = Array.from({ length: 5 + i }, () => int(r, 1, 9));
  const right = digits.join(' ');
  const wrong = new Set<string>();
  // Two neighbours that differ, swapped, or one digit changed: near enough to need remembering
  for (let k = 0; wrong.size < 3 && k < 40; k++) {
    const d = [...digits];
    const at = int(r, 0, d.length - 2);
    if (k % 2) [d[at], d[at + 1]] = [d[at + 1], d[at]];
    else d[at] = (d[at] % 9) + 1;
    if (d.join(' ') !== right) wrong.add(d.join(' '));
  }
  return ask('Which number did you see?', right, [...wrong], `It was ${right}.`, r, { memorise: right });
}

/** Words that turn up in English sections, with one plain meaning each. */
export const WORDS: [string, string][] = [
  ['Abundant', 'more than enough'], ['Brief', 'lasting a short time'], ['Candid', 'open and honest'], ['Diligent', 'careful and hard-working'],
  ['Eloquent', 'speaking well and clearly'], ['Frugal', 'careful with money'], ['Gullible', 'easily fooled'], ['Hostile', 'unfriendly, like an enemy'],
  ['Imminent', 'about to happen'], ['Jubilant', 'full of joy after a success'], ['Lucid', 'easy to understand'], ['Meticulous', 'giving attention to every detail'],
  ['Novice', 'a person new to something'], ['Obsolete', 'no longer in use'], ['Prudent', 'wise and careful about the future'], ['Reluctant', 'not wanting to do something'],
  ['Scarce', 'hard to find'], ['Tranquil', 'calm and peaceful'], ['Unanimous', 'agreed by everyone'], ['Vivid', 'bright and very clear'],
  ['Weary', 'very tired'], ['Zealous', 'full of energy for a cause'], ['Benevolent', 'kind and generous'], ['Mitigate', 'to make less severe'],
];

export type Term = { term: string; definition: string };
/** Terms whose meaning does not give the term away. */
export const usableTerms = (terms: Term[]): Term[] => {
  const seen = new Set<string>();
  return terms.filter(({ term, definition }) => {
    const t = term?.trim().toLowerCase();
    if (!t || t.length > 40 || !definition || definition.length < 20 || definition.length > 220 || definition.toLowerCase().includes(t) || seen.has(t)) return false;
    return !!seen.add(t);
  });
};

function pairs(list: [string, string][], ask1: (meaning: string) => string, r: Random): Round[] {
  const all = shuffle(list, r);
  return all.slice(0, ROUNDS).map(([word, meaning]) =>
    ask(ask1(meaning), word, shuffle(all.filter(([w]) => w !== word), r).map(([w]) => w), `${word}: ${meaning}`, r));
}

export function roundsFor(id: ActivityId, r: Random = Math.random, terms: Term[] = []): Round[] {
  const times = (make: (i: number) => Round) => Array.from({ length: ROUNDS }, (_, i) => make(i));
  switch (id) {
    case 'math': return times(() => mathRound(r));
    case 'brain': return times(() => seriesRound(r));
    case 'memory': return times((i) => memoryRound(r, i));
    case 'word': return pairs(WORDS, (m) => `Which word means “${m}”?`, r);
    case 'guess': {
      const ok = usableTerms(terms);
      return ok.length >= 4 ? pairs(ok.map((t) => [t.term, t.definition]), (m) => m, r) : [];
    }
    default: return [];
  }
}

/** The best fit first. After a long stretch: rest, not more questions. */
export function suggestActivities(ctx: { minutesStudied: number; overwhelmed: boolean; examId: string | null; hasBooks: boolean }): ActivityId[] {
  const all: ActivityId[] = ctx.minutesStudied >= 45 ? ['relax', 'mood', 'memory', 'word', 'math', 'brain']
    : ctx.overwhelmed ? ['relax', 'mood', 'word', 'memory', 'brain', 'math']
    : ['quiz', 'math', 'guess', 'brain', 'word', 'memory', 'mood', 'relax'];
  for (const id of ['quiz', 'guess'] as const) if (!all.includes(id)) all.push(id);
  return all.filter((id) => (id !== 'quiz' || !!ctx.examId) && (id !== 'guess' || ctx.hasBooks));
}
