/**
 * Has a model solve every STET question without seeing the board's answer. BSEB's keys are the
 * provisional ones, and some are wrong: the first Computer Science question of 7 November 2026 marks
 * external fragmentation as internal. Where the model disagrees, a second, slower attempt is made.
 * If both attempts give the same other answer the question is marked disputed and isn't shown.
 * The board's answer is never changed.
 *
 *   npx tsx scripts/pyq/official/check-stet-keys.ts            # carries on where it stopped
 */
import * as fs from 'fs';
import * as path from 'path';
import { createGoogleGenAIClient } from '../../../src/services/ai/googleGenAIClient';

const DIR = path.join(__dirname, 'out', 'stet');
const OUT = path.join(DIR, 'key-check.json');
export const keyOf = (q: any) => `${q.year}|${q.paper}|${q.booklet}|${q.date}|${q.time}|${q.number}`;
const same = (q: any) => [q.text, ...q.options].join('|').toLowerCase().replace(/[^\p{L}\p{M}\p{N}|]/gu, '');
const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const within = <T>(ms: number, work: Promise<T>) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer in time')), ms))]);

async function main() {
  const all: any[] = JSON.parse(fs.readFileSync(path.join(DIR, 'extracted.json'), 'utf8'));
  const got: Record<string, { first?: string; second?: string }> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const ai = createGoogleGenAIClient();
  const unique = [...new Map(all.map((q) => [same(q), q])).values()];
  const run = async (which: 'first' | 'second', list: any[], size: number, thinking: number) => {
    const groups = chunk(list, size);
    let failed = 0;
    const worker = async () => {
      for (let g = groups.shift(); g; g = groups.shift()) {
        const text = g.map((q, i) => `${i + 1}. [${q.subject}] ${q.text}\n${q.options.map((o: string, k: number) => `${'ABCD'[k]}) ${o}`).join('\n')}`).join('\n\n');
        for (let tries = 0; tries < 5; tries++) {
          try {
            const res = await within(90_000, ai.models.generateContent({
              model: 'gemini-2.5-flash', contents: `Questions from a teacher eligibility exam in Bihar, India. Answer each with one option letter. Work out calculations first.\n\n${text}`,
              config: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 24000, thinkingConfig: { thinkingBudget: thinking }, responseSchema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, answer: { type: 'STRING' } }, required: ['n', 'answer'] } } as any },
            }));
            for (const a of JSON.parse(res.text || '[]')) if (g[a.n - 1] && /^[A-D]/.test(String(a.answer).trim())) (got[same(g[a.n - 1])] ??= {})[which] = String(a.answer).trim()[0];
            fs.writeFileSync(OUT, JSON.stringify(got));
            break;
          } catch (e: any) { await new Promise((r) => setTimeout(r, 8000 * (tries + 1))); if (tries === 4) { failed++; console.log('group failed', String(e?.message).slice(0, 100)); } }
        }
        if (groups.length % 20 === 0) console.log(which, groups.length, 'groups left');
      }
    };
    await Promise.all([worker(), worker()]);
    return failed;
  };
  const bad = await run('first', unique.filter((q) => !got[same(q)]?.first), 25, 4000);
  const worse = await run('second', unique.filter((q) => { const r = got[same(q)]; return r?.first && r.first !== q.answer && !r.second; }), 10, 8000);
  let agree = 0, disputed = 0, split = 0, none = 0;
  for (const q of all) { const r = got[same(q)]; if (!r?.first) none++; else if (r.first === q.answer) agree++; else if (r.second === r.first) disputed++; else split++; }
  console.log({ questions: all.length, unique: unique.length, agree, disputed, split, none, failedGroups: bad + worse });
  process.exit(0);
}
main();
