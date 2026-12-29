/**
 * Has a model solve a sample from every paper without seeing the key, and prints how often it
 * agrees. A key joined to the wrong booklet series would agree about as often as guessing.
 * This only measures. It never changes an answer.
 *
 *   npx tsx scripts/pyq/official/check-keys-blind.ts [questions per paper] [output.json]
 */
import * as fs from 'fs';
import { createGoogleGenAIClient } from '../../../src/services/ai/googleGenAIClient';
import { buildRecords } from './ingest-teaching-neet';

async function main() {
  const per = Number(process.argv[2] ?? 8), out = process.argv[3];
  const bySource = new Map<string, any[]>();
  for (const q of buildRecords()) bySource.set(q.sourceId, [...(bySource.get(q.sourceId) ?? []), q]);
  const sample = [...bySource.values()].flatMap((qs) => Array.from({ length: Math.min(per, qs.length) }, (_, i) => qs[Math.floor((i + 0.5) * qs.length / Math.min(per, qs.length))]));
  const groups = Array.from({ length: Math.ceil(sample.length / 16) }, (_, i) => sample.slice(i * 16, i * 16 + 16));
  const ai = createGoogleGenAIClient();
  const rows: any[] = [];
  const worker = async () => {
    for (let g = groups.shift(); g; g = groups.shift()) {
      const text = g.map((q, i) => `${i + 1}. ${q.questionText}\n${q.options.map((o: string, k: number) => `${'ABCDE'[k]}) ${o}`).join('\n')}`).join('\n\n');
      for (let tries = 0; tries < 4; tries++) {
        try {
          const res = await ai.models.generateContent({
            model: 'gemini-2.5-flash', contents: `Answer each question with one option letter. Work out calculations first.\n\n${text}`,
            config: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 16000, thinkingConfig: { thinkingBudget: 6000 }, responseSchema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, answer: { type: 'STRING' } }, required: ['n', 'answer'] } } as any },
          });
          for (const a of JSON.parse(res.text || '[]')) if (g[a.n - 1]) rows.push({ s: g[a.n - 1].sourceId, id: g[a.n - 1].questionId, q: g[a.n - 1].questionText, options: g[a.n - 1].options, key: g[a.n - 1].correctAnswer, ai: String(a.answer).trim()[0] });
          break;
        } catch (e: any) { await new Promise((r) => setTimeout(r, 6000 * (tries + 1))); if (tries === 3) console.log('group failed', String(e?.message).slice(0, 90)); }
      }
    }
  };
  await Promise.all([worker(), worker()]);
  if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  const tally = new Map<string, [number, number]>();
  for (const r of rows) { const t = tally.get(r.s) ?? [0, 0]; t[1]++; if (r.key === r.ai) t[0]++; tally.set(r.s, t); }
  for (const [s, [ok, n]] of [...tally].sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])) console.log(`${ok}/${n}  ${s}`);
  console.log('all papers', rows.filter((r) => r.key === r.ai).length, 'of', rows.length);
  process.exit(0);
}
main();
