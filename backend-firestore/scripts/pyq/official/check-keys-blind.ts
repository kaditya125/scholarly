/**
 * Has a model solve a sample from every paper without seeing the key, and prints how often it
 * agrees. A key joined to the wrong booklet series would agree about as often as guessing.
 * This only measures. It never changes an answer.
 *
 *   npx tsx scripts/pyq/official/check-keys-blind.ts [questions per paper] [output.json] [only sources matching]
 */
import * as fs from 'fs';
import { createGoogleGenAIClient } from '../../../src/services/ai/googleGenAIClient';
import { buildRecords } from './ingest-teaching-neet';

const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const within = <T>(ms: number, work: Promise<T>) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer in time')), ms))]);

async function main() {
  const per = Number(process.argv[2] ?? 8), out = process.argv[3], only = new RegExp(process.argv[4] ?? '.');
  const bySource = new Map<string, any[]>();
  for (const q of buildRecords()) if (only.test(q.sourceId)) bySource.set(q.sourceId, [...(bySource.get(q.sourceId) ?? []), q]);
  const sample = [...bySource.values()].flatMap((qs) => Array.from({ length: Math.min(per, qs.length) }, (_, i) => qs[Math.floor((i + 0.5) * qs.length / Math.min(per, qs.length))]));
  const ai = createGoogleGenAIClient();
  // Saved after every group, so a stopped run carries on where it was.
  const rows: any[] = out && fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : [];
  const done = new Set(rows.map((r) => r.id));
  const groups = chunk(sample.filter((q) => !done.has(q.questionId)), 10);
  const worker = async () => {
    for (let g = groups.shift(); g; g = groups.shift()) {
      const text = g.map((q, i) => `${i + 1}. ${q.questionText}\n${q.options.map((o: string, k: number) => `${'ABCDE'[k]}) ${o}`).join('\n')}`).join('\n\n');
      for (let tries = 0; tries < 4; tries++) {
        try {
          const res = await within(60_000, ai.models.generateContent({
            model: 'gemini-2.5-flash', contents: `Answer each question with one option letter. Work out calculations first.\n\n${text}`,
            config: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 16000, thinkingConfig: { thinkingBudget: 3000 }, responseSchema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, answer: { type: 'STRING' } }, required: ['n', 'answer'] } } as any },
          }));
          for (const a of JSON.parse(res.text || '[]')) if (g[a.n - 1]) rows.push({ s: g[a.n - 1].sourceId, id: g[a.n - 1].questionId, q: g[a.n - 1].questionText, options: g[a.n - 1].options, key: g[a.n - 1].correctAnswer, ai: String(a.answer).trim()[0] });
          if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 1));
          console.log(`${rows.length} of ${sample.length}`);
          break;
        } catch (e: any) { await new Promise((r) => setTimeout(r, 6000 * (tries + 1))); if (tries === 3) console.log('group failed', String(e?.message).slice(0, 90)); }
      }
    }
  };
  await Promise.all([worker(), worker()]);
  const tally = new Map<string, [number, number]>();
  for (const r of rows) { const t = tally.get(r.s) ?? [0, 0]; t[1]++; if (r.key === r.ai) t[0]++; tally.set(r.s, t); }
  for (const [s, [ok, n]] of [...tally].sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])) console.log(`${ok}/${n}  ${s}`);
  console.log('all papers', rows.filter((r) => r.key === r.ai).length, 'of', rows.length);
  process.exit(0);
}
main();
