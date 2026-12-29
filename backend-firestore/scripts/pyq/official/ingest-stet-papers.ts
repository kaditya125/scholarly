/**
 * Adds the Bihar STET questions of 2023 to 2026 to pyq_questions.
 *
 * BSEB publishes no STET papers. These come from candidates' response sheets that a coaching site
 * put online with the names removed, and the answers are the board's provisional ones. So nothing
 * here is labelled official: tier B, SECONDARY_CONFIRMED, and the answer source says whose key it is.
 *
 * Inputs: extracted.json (extract-stet-papers.py), key-check.json (check-stet-keys.ts),
 * topics.json (tag-teaching-topics.ts) and urls.txt (the addresses the sheets came from).
 * Left out: questions where neither of two blind attempts gave the board's answer, damaged options,
 * and repeats of a question inside one paper. Some sheets carry a badly wrong key (Physics, 16 November 2025,
 * marks binary 10101 as 12), so an answer nobody can reproduce isn't shown. Only new documents are created. The 6,300 older BIHAR_STET
 * records (machine-written, every answer "A") are not touched, and the past-paper screen refuses them.
 *
 *   npx tsx scripts/pyq/official/ingest-stet-papers.ts             # dry run, no database
 *   npx tsx scripts/pyq/official/ingest-stet-papers.ts --execute   # create the new questions
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { CanonicalPYQQuestion, PYQLanguage } from '../../../src/types/pyq.types';
import { stetPlace } from './tag-teaching-topics';

const DIR = path.join(__dirname, 'out', 'stet');
const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
export const sameQuestion = (q: any) => [q.text, ...q.options].join('|').toLowerCase().replace(/[^\p{L}\p{M}\p{N}|]/gu, '');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const LANGUAGE: Record<string, PYQLanguage> = { Sanskrit: 'sa', Maithili: 'mai' };

/** "03:00 PM - 05:30 PM", "2:00 PM - 4:30 PM" and "14:00" all mean when the paper began. */
export function startTime(time: string): { code: string; label: string } {
  const m = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/)!;
  const h = (Number(m[1]) % 12) + (m[3] === 'PM' || (!m[3] && Number(m[1]) >= 12) ? 12 : 0);
  return { code: `${String(h).padStart(2, '0')}${m[2]}`, label: `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}` };
}

export function paperOf(q: any) {
  const [d, m, y] = q.date.split('/');
  const t = startTime(q.time);
  return {
    sourceId: `src_stet_${y}_p${q.paper}_${slug(q.booklet)}_${m}${d}_${t.code}_provisional`,
    paper: `Paper ${q.paper === 1 ? 'I' : 'II'}: ${q.booklet}`,
    shift: `${q.booklet}, ${Number(d)} ${MONTHS[Number(m) - 1]}, ${t.label}`,
  };
}

export function buildRecords(questions: any[], check: Record<string, { first?: string; second?: string }>, urls: Map<string, string>, now: number, topics: Record<string, string> = {}) {
  const out: CanonicalPYQQuestion[] = [];
  const seen = new Set<string>();
  const left: Record<string, number> = {};
  const skip = (why: string) => { left[why] = (left[why] ?? 0) + 1; };
  for (const q of questions) {
    // An option printed as "3 3" has been doubled somewhere, and there is no telling what it was.
    if (q.options.some((o: string) => /^(\S{1,4}) \1$/.test(o.trim()))) { skip('damaged option'); continue; }
    const c = check[sameQuestion(q)];
    if (!c?.first) { skip('not checked'); continue; }
    if (c.first !== q.answer && !c.second) { skip('second attempt missing'); continue; }
    if (c.first !== q.answer && c.second !== q.answer) { skip('answer not reproduced'); continue; }
    if (!/^[A-D]$/.test(q.answer) || q.options.length !== 4) throw new Error(`Bad item ${q.file} ${q.number}`);
    const p = paperOf(q);
    if (seen.has(`${p.sourceId}|${sameQuestion(q)}`)) { skip('repeat inside the paper'); continue; }
    seen.add(`${p.sourceId}|${sameQuestion(q)}`);
    const url = urls.get(q.file);
    if (!url) throw new Error(`No address for ${q.file}`);
    const contentHash = crypto.createHash('sha256').update(`BIHAR_STET::${norm(q.text)}::${q.options.map(norm).sort().join('|')}`).digest('hex');
    const own = q.subject === q.booklet;
    const topic = topics[`${stetPlace(q).id}|${sameQuestion(q)}`];
    out.push({
      questionId: `pyq:${p.sourceId.slice(4)}:q${q.number}:${contentHash.slice(0, 8)}`,
      examId: 'BIHAR_STET', examName: 'Bihar Secondary Teacher Eligibility Test', year: q.year, session: `STET ${q.year}`, paper: p.paper, shift: p.shift, subject: q.subject, ...(topic ? { topic } : {}),
      questionNumber: q.number, questionText: q.text, questionType: 'MCQ_SINGLE' as any, options: q.options,
      correctAnswer: q.answer, correctAnswerSource: 'BSEB provisional answer key, as shown on a response sheet',
      language: q.lang === 'hi' ? (own && LANGUAGE[q.booklet]) || 'hi' : 'en', extractionQualityScore: 1,
      sourceId: p.sourceId, sourceUrl: url, sourceType: 'TIER_B_REPUTABLE_PLATFORM',
      provenanceRecords: [{
        sourceId: p.sourceId, sourceName: `Response sheet, ${p.paper}, ${p.shift} ${q.year}`, sourceUrl: url, sourceType: 'TIER_B_REPUTABLE_PLATFORM', isOfficial: false, contentHash: q.sha256, retrievedAt: now,
        notes: `Question ${q.number}, PDF page ${q.page}. Read from the PDF text. A coaching site's copy; BSEB doesn't publish the paper. ${q.copies} cop${q.copies === 1 ? 'y' : 'ies'} read.${topic ? ' The topic was chosen by a model from the syllabus list.' : ''}`,
      }] as any,
      verificationStatus: 'SECONDARY_CONFIRMED', rightsStatus: 'UNKNOWN', rightsSource: 'Bihar School Examination Board (BSEB)', redistributionAllowed: false,
      contentHash, origin: 'authentic_import' as any, corpusBucket: 'OFFICIAL_PYQ', ingestionState: 'VERIFIED', vectorIndexed: false, retrievalTested: false, createdAt: now, updatedAt: now,
    });
  }
  if (new Set(out.map((q) => q.questionId)).size !== out.length) throw new Error('Two questions share an id');
  return { records: out, left };
}

async function main() {
  const execute = process.argv.includes('--execute');
  const urls = new Map(read('urls.txt').split(/\s+/).filter(Boolean).map((u) => [decodeURIComponent(u.split('/').pop()!), u] as [string, string]));
  const { records, left } = buildRecords(JSON.parse(read('extracted.json')), JSON.parse(read('key-check.json')), urls, Date.now(), JSON.parse(read('topics.json')));
  const by = new Map<string, Record<string, number>>();
  for (const q of records) { const s = by.get(q.sourceId) ?? {}; s[q.correctAnswer] = (s[q.correctAnswer] ?? 0) + 1; by.set(q.sourceId, s); }
  for (const [id, key] of [...by].sort()) console.log(String(Object.values(key).reduce((a, b) => a + b, 0)).padStart(4), id, JSON.stringify(key));
  console.log(records.length, 'records,', new Set(records.map((q) => q.contentHash)).size, 'different questions,', by.size, 'papers. Left out:', left);
  // A handful can fail to get an answer; they are simply left out.
  const unfinished = (left['not checked'] ?? 0) + (left['second attempt missing'] ?? 0) > 20;
  if (unfinished) console.log('The key check is not finished.');
  if (execute) {
    if (unfinished) throw new Error('Finish check-stet-keys.ts first');
    const { db } = await import('../../../src/config/firebase');
    const col = db.collection('pyq_questions');
    let made = 0, kept = 0;
    for (let i = 0; i < records.length; i += 400) {
      const part = records.slice(i, i + 400);
      const found = await db.getAll(...part.map((q) => col.doc(q.questionId)));
      const batch = db.batch();
      part.forEach((q, n) => { if (found[n].exists) kept++; else { batch.create(col.doc(q.questionId), q as any); made++; } });
      await batch.commit();
      console.log(`written ${made}, already there ${kept}`);
    }
  }
  console.log(execute ? 'Done.' : 'Dry run. Nothing was written.');
  process.exit(0);
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
