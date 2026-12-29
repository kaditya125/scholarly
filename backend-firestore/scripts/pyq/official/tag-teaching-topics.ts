/**
 * Puts each STET and Bihar TRE question under a topic of its subject's syllabus, so papers can be
 * counted and practised by topic. The papers print no topic, so a model picks one from the
 * exam catalog's own list, or none. A topic is a label only: the question and answer are untouched.
 *
 *   npx tsx scripts/pyq/official/tag-teaching-topics.ts [workers]     # carries on where it stopped
 */
import * as fs from 'fs';
import * as path from 'path';
import { getExamConfig } from '../../../src/services/exam/onboardingConfig';
import { STET_PAPER_1, STET_PAPER_2 } from '../../../src/services/exam/onboardingConfig/stetTopics';
import { createGoogleGenAIClient } from '../../../src/services/ai/googleGenAIClient';

const DIR = path.join(__dirname, 'out');
const OUT = path.join(DIR, 'stet', 'topics.json');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const plain = (q: any): string => [q.text, ...q.options].join('|').toLowerCase().replace(/[^\p{L}\p{M}\p{N}|]/gu, '');

const topicsIn = (exam: string, id: string) => getExamConfig(exam)!.subjects.find((s) => s.id === id)?.topics ?? [];
/** The subject a question belongs to, and that subject's topics. */
export function stetPlace(q: any): { id: string; topics: string[] } {
  const id = q.subject === 'Art of Teaching' ? 'teaching' : q.subject === 'Other Skills' ? 'skills' : `${q.paper === 1 ? 'secondary' : 'senior'}-${slug(q.subject)}`;
  return { id: `STET ${id}`, topics: topicsIn('Bihar STET', id) };
}
/** Where BPSC's subject has no topic list, BSEB's list for the same subject is used, for counting only. */
/** Past papers go well past the catalog's short lists here, so BSEB's topics are added to them. */
const WIDER: Record<string, string[]> = { sanskrit: ['sanskrit'], hindi: ['hindi'], english: ['english'], psychology: ['psychology'], zoology: ['zoology'], geography: ['geography'], chemistry: ['chemistry'], 'home-science': ['homescience'], 'business-studies': ['commerce'], 'computer-science': ['computer'] };
const LIKE_STET: Record<string, string> = { urdu: 'urdu', bengali: 'bangla', maithili: 'maithili', bhojpuri: 'bhojpuri', magahi: 'magahi', pali: 'pali', prakrit: 'prakrit', arabic: 'arabic', persian: 'persian', music: 'music', 'physical-education': 'pe', 'fine-arts': 'arts', dance: 'dance' };
export function trePlace(q: any): { id: string; topics: string[] } | null {
  if (q.subject === 'language part') return null;
  if (q.subject === 'general studies') return { id: 'TRE general-studies', topics: topicsIn('Bihar TRE', q.cls === '01-05' ? 'gs-primary' : 'gs-mains') };
  const level = q.cls === '11-12' ? 'senior' : q.cls === '09-10' ? 'secondary' : 'middle';
  const social = q.booklet === 'social science';
  const name = social ? 'social-science' : q.subject === 'language' ? (q.lang ? 'hindi' : 'english') : q.subject === 'computer' ? 'computer-science' : q.subject === 'maths-science' ? 'mathematics-and-science' : slug(q.subject);
  const own = topicsIn('Bihar TRE', `${level}-${name}`);
  const topics = own.length ? own : name === 'computer-science' ? topicsIn('Bihar TRE', 'senior-computer-science') : ((level === 'senior' ? STET_PAPER_2 : STET_PAPER_1) as any)[LIKE_STET[name]] ?? topicsIn('Bihar TRE', `senior-${name}`);
  const more = q.cls === '11-12' && name === 'computer-science' ? [] : (WIDER[name] ?? []).flatMap((k) => (STET_PAPER_2 as any)[k]);
  return { id: `TRE ${q.cls} ${name}`, topics: [...new Set([...topics, ...more])] };
}

async function main() {
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const got: Record<string, string> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const places = new Map<string, { topics: string[]; list: Map<string, any> }>();
  const none = new Map<string, number>();
  const put = (place: { id: string; topics: string[] } | null, q: any) => {
    if (!place) return;
    if (!place.topics.length) { none.set(place.id, (none.get(place.id) ?? 0) + 1); return; }
    const p = places.get(place.id) ?? { topics: place.topics, list: new Map() };
    p.list.set(plain(q), q);
    places.set(place.id, p);
  };
  for (const q of read('stet/extracted.json')) put(stetPlace(q), q);
  for (const q of read('teaching-neet/extracted.json')) if (q.exam === 'BPSC_TRE') put(trePlace(q), q);
  const groups: Array<{ id: string; topics: string[]; list: any[] }> = [];
  for (const [id, p] of places) {
    const todo = [...p.list].filter(([k]) => got[`${id}|${k}`] === undefined).map(([, q]) => q);
    for (let i = 0; i < todo.length; i += 40) groups.push({ id, topics: p.topics, list: todo.slice(i, i + 40) });
  }
  console.log(places.size, 'subjects,', groups.length, 'groups. No topic list:', Object.fromEntries(none));
  if (process.argv.includes('--count')) process.exit(0);
  const ai = createGoogleGenAIClient();
  let failed = 0;
  const worker = async () => {
    for (let g = groups.shift(); g; g = groups.shift()) {
      const text = g.list.map((q, i) => `${i + 1}. ${String(q.text).slice(0, 500)} [${q.options.join(' / ').slice(0, 200)}]`).join('\n');
      for (let tries = 0; tries < 5; tries++) {
        try {
          const res = await Promise.race([ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Syllabus topics:\n0. None of these\n${g.topics.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nFor each exam question give the number of the topic it tests. Use 0 when no topic fits.\n\n${text}`,
            config: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 4000, thinkingConfig: { thinkingBudget: 0 }, responseSchema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, topic: { type: 'INTEGER' } }, required: ['n', 'topic'] } } as any },
          }), new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer in time')), 60_000))]);
          for (const a of JSON.parse(res.text || '[]')) if (g.list[a.n - 1] && a.topic >= 0 && a.topic <= g.topics.length) got[`${g.id}|${plain(g.list[a.n - 1])}`] = a.topic ? g.topics[a.topic - 1] : '';
          fs.writeFileSync(OUT, JSON.stringify(got));
          break;
        } catch (e: any) { if (tries === 4) { failed++; console.log('group failed', g.id, String(e?.message).slice(0, 100)); } else await new Promise((r) => setTimeout(r, 8000 * (tries + 1))); }
      }
      if (groups.length % 25 === 0) console.log(groups.length, 'groups left');
    }
  };
  await Promise.all(Array.from({ length: Number(process.argv[2]) || 1 }, worker));
  console.log({ tagged: Object.values(got).filter(Boolean).length, noTopic: Object.values(got).filter((t) => !t).length, failed });
  process.exit(0);
}
if (require.main === module) main();
