/**
 * Step 13 — export the usable book-bank questions as variant SEEDS for book_variants.py.
 *
 * Students never see a book's printed question (owner's rule). Each seed becomes a new, verified
 * question; AI-written items (Lucent GK, English open-exercise MCQs: optionsSource 'ai-generated')
 * are already original wording and pass straight through.
 * Picture rows are skipped — the code generators in services/books/figures serve those topics.
 * Long shared directions (puzzle sets, data tables) are skipped too: a variant would need a whole
 * new puzzle, which this step doesn't attempt.
 *
 *   npx tsx scripts/reference/books/13-export-variant-seeds.ts [bookKey…]  → dataset_staging/book_variants/seeds.jsonl
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { db } from '../../../src/config/firebase';

const BOOKS = process.argv.slice(2).length ? process.argv.slice(2)
  : ['schand_quant', 'schand_reasoning', 'ry_ssc_reasoning', 'lucent_english', 'lucent_science', 'lucent_gk'];
const MAX_DIRECTIONS = 400;

(async () => {
  const dir = path.resolve(process.cwd(), '..', 'dataset_staging', 'book_variants');
  fs.mkdirSync(dir, { recursive: true });
  const out = fs.createWriteStream(path.join(dir, 'seeds.jsonl'));
  const counts: Record<string, Record<string, number>> = {};
  for (const bookId of BOOKS) {
    const snap = await db.collection('book_questions').where('bookId', '==', bookId).where('status', '==', 'CLASSIFIED').get();
    const c = (counts[bookId] = { exported: 0, picture: 0, longDirections: 0, noAnswer: 0 });
    for (const d of snap.docs) {
      const q = d.data() as any;
      if (q.extractionSource === 'figure') { c.picture++; continue; }
      if (String(q.sharedDirections || '').length > MAX_DIRECTIONS) { c.longDirections++; continue; }
      const options: string[] = (q.options || []).map(String);
      // Lucent English fill-in-the-blank items carry their answer as text ("We ____ follow …" → must).
      const fill = !options.length && String(q.answerText || '').trim() && !/obscured|illegible/i.test(String(q.stem));
      if (!fill && (typeof q.answerIndex !== 'number' || q.answerIndex < 0 || q.answerIndex >= options.length)) { c.noAnswer++; continue; }
      out.write(JSON.stringify({
        id: d.id, bookId, subject: q.subject, chapterName: q.chapterName, chapterOrdinal: q.chapterOrdinal,
        archetype: q.archetype ?? null, directions: q.sharedDirections || '', stem: q.stem, options, answerIndex: fill ? -1 : q.answerIndex, answerText: fill ? String(q.answerText).trim() : undefined,
        solution: q.solution || '', answerSource: q.answerSource || 'book-key', optionsSource: q.optionsSource || 'book',
        evidence: q.evidence || '',
        mode: q.optionsSource === 'ai-generated' ? 'direct' : q.subject === 'QUANT' ? 'quant' : 'text',
      }) + '\n');
      c.exported++;
    }
  }
  await new Promise<void>((resolve) => out.end(resolve));   // flush before process.exit
  console.log(JSON.stringify(counts, null, 1));
  process.exit(0);
})().catch((e) => { console.error(e?.message || e); process.exit(1); });
