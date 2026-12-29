/**
 * Reads the scanned NEET 2020 booklet (English, set H6, from NTA's site) twice, with two models,
 * and keeps a question only where both readings agree. The models transcribe; they are never asked
 * for an answer. Answers are joined later from NTA's final key for set H6.
 *
 *   npx tsx scripts/pyq/official/read-neet2020.ts <folder of page PNGs> <output.json>
 */
import * as fs from 'fs';
import * as path from 'path';
import { createGoogleGenAIClient } from '../../../src/services/ai/googleGenAIClient';

const READERS = ['gemini-2.5-flash', 'gemini-2.5-pro'];
const PROMPT = `Transcribe every numbered question on this exam page exactly as printed. Do not solve, correct or complete anything.
- Two columns: read the left column first, then the right.
- options: the four printed options in order, without their (1) (2) (3) (4) markers.
- Write powers and subscripts with unicode (m², 10⁻³, H₂O, CO₃²⁻) and fractions as a/b with brackets where needed.
- needsVisual: true if the question or any option uses a figure, graph, circuit, structural formula, reaction scheme or two-column matching table.
- complete: false if part of the question or its options is not on this page.`;
const SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      number: { type: 'INTEGER' }, question: { type: 'STRING' }, options: { type: 'ARRAY', items: { type: 'STRING' } },
      needsVisual: { type: 'BOOLEAN' }, complete: { type: 'BOOLEAN' },
    },
    required: ['number', 'question', 'options', 'needsVisual', 'complete'],
  },
};

async function main() {
  const [dir, out] = process.argv.slice(2);
  const ai = createGoogleGenAIClient();
  const saved: Record<string, any[]> = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  const jobs = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
    .flatMap((f) => READERS.map((m) => ({ f, m, key: `${m}|${f}` }))).filter((j) => !saved[j.key]);
  const worker = async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      try {
        const res = await ai.models.generateContent({
          model: j.m,
          contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: fs.readFileSync(path.join(dir, j.f)).toString('base64') } }, { text: PROMPT }] }],
          config: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA as any, maxOutputTokens: 20000, thinkingConfig: { thinkingBudget: j.m.endsWith('pro') ? 512 : 0 } },
        });
        saved[j.key] = JSON.parse(res.text || '[]');
        console.log(j.key, saved[j.key].length);
      } catch (e: any) {
        console.log(j.key, 'FAILED', String(e?.message).slice(0, 160));
      }
      fs.writeFileSync(out, JSON.stringify(saved, null, 1));
    }
  };
  await Promise.all(Array.from({ length: 2 }, worker));
}
main();
