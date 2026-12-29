/**
 * Adds the official CTET, Bihar TRE and NEET 2020 questions to pyq_questions, and brings the NEET
 * 2025 and 2026 (re-exam) answers in line with NTA's final keys.
 *
 * Inputs are the files written by extract-teaching-papers.py and build-neet.py. Subject, paper and
 * number come from the booklet. Difficulty and topic are left out, because the papers don't say.
 * Only new documents are created: a record that already exists is never overwritten. The one change
 * to existing records is the NEET key check, and it needs its own flag.
 *
 *   npx tsx scripts/pyq/official/ingest-teaching-neet.ts                 # dry run, no database
 *   npx tsx scripts/pyq/official/ingest-teaching-neet.ts --execute       # create the new questions
 *   npx tsx scripts/pyq/official/ingest-teaching-neet.ts --neet-keys     # list the key corrections
 *   npx tsx scripts/pyq/official/ingest-teaching-neet.ts --neet-keys --execute
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { CanonicalPYQQuestion, PYQLanguage } from '../../../src/types/pyq.types';

const DIR = path.join(__dirname, 'out', 'teaching-neet');
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, 'and');
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Subject names as the exam catalog spells them, so the baseline finds them without a mapping. */
const CTET_SUBJECTS: Record<string, string> = {
  '1|child development': 'Child Development and Pedagogy', '1|mathematics': 'Mathematics (Paper I)', '1|environmental studies': 'Environmental Studies',
  '2|child development': 'Child Development and Pedagogy', '2|mathematics': 'Mathematics (Paper II)', '2|science': 'Science', '2|social studies': 'Social Studies / Social Science',
};
const TRE_SUBJECTS: Record<string, string> = { 'maths-science': 'Mathematics and Science', language: 'English', computer: 'Computer Science' };
const SOCIAL = ['history', 'geography', 'economics', 'political science'];

interface Item {
  examId: string; examName: string; year: number; session: string; paper: string; paperCode: string; sourceId: string; subject: string; topic?: string;
  number: string; page: number; text: string; options: string[]; answer: string; authority: string; paperUrl: string; paperSha: string; keyUrl: string; keySha: string; retrievedAt: string;
  language?: PYQLanguage;
}

const LANGUAGES: Record<string, PYQLanguage> = { hi: 'hi', hindi: 'hi', sanskrit: 'sa', maithili: 'mai', bhojpuri: 'bho', magahi: 'mag', pali: 'pi', prakrit: 'pra' };

/** Directions or a passage go above the question, so it makes sense wherever it is shown. The booklet's question numbers and its notes on filling the answer sheet mean nothing there. */
const HOW_TO_MARK = /^Directions?[^:]*:\s*Choose the correct (?:option|alternative)(?: of the following questions)?\.?$|(?:हर|प्रत्येक) (?:प्रश्न|सवाल).*विकल्प/;
const withContext = (o: any): string => (o.context && !(o.context.length < 320 && HOW_TO_MARK.test(o.context)) ? `${o.context.replace(/\s*\([^()]*\d{1,3}\s*(?:to|and|से|और|एवं|तथा|[-–—])\s*(?:[HE]\s?[-–]\s?)?\d{1,3}[^()]*\)/, '').replace(/^(Directions?|निर्देश)\s*[:\-–—]*\s*/, '')}\n\n${o.text}` : o.text);

function treItem(o: any): Item {
  const social = o.booklet === 'social science' && SOCIAL.includes(o.subject);
  const part = o.subject === 'language part';
  const subject = social ? 'Social Science' : part ? 'Language' : o.subject === 'language' && o.lang ? 'Hindi' : TRE_SUBJECTS[o.subject] ?? title(o.subject);
  // TRE 1.0 held these papers in two sittings with different questions.
  const sitting = o.sitting ? `_s${o.sitting[0]}` : '';
  const stage = o.stage[0];
  const classes = o.cls.replace(/\b0/g, '');
  return {
    examId: 'BPSC_TRE', examName: 'Bihar School Teacher Recruitment Examination', year: o.year, session: `TRE ${o.stage}${o.sitting ? `, ${o.sitting} sitting` : ''}`,
    paper: `Classes ${classes.replace('-', ' to ')}: ${subject}`, paperCode: `Series ${o.series}`,
    sourceId: `src_bpsc_tre${stage}_c${slug(classes)}_${slug(subject)}${sitting}_official`, subject, topic: social ? title(o.subject) : part ? (o.lang ? 'Hindi' : 'English') : undefined,
    ...(o.lang ? { language: LANGUAGES[o.lang] } : {}),
    number: o.number, page: o.page, text: withContext(o), options: o.options, answer: o.answer, authority: 'Bihar Public Service Commission (BPSC)',
    paperUrl: o.paperUrl, paperSha: o.paperSha256, keyUrl: o.keyUrl, keySha: o.keySha256, retrievedAt: o.retrievedAt,
  };
}

function ctetItem(o: any): Item {
  const when = slug(o.session);
  return {
    examId: 'CTET', examName: 'Central Teacher Eligibility Test', year: o.year, session: o.session, paper: o.paper === 1 ? 'Paper I' : 'Paper II', paperCode: `Set ${o.series}`,
    sourceId: `src_ctet_${when}_paper${o.paper}_official`, subject: CTET_SUBJECTS[`${o.paper}|${o.subject}`], number: o.number, page: o.page, text: o.text, options: o.options, answer: o.answer,
    authority: 'Central Board of Secondary Education (CBSE)', paperUrl: o.paperUrl, paperSha: o.paperSha256, keyUrl: o.keyUrl, keySha: o.keySha256, retrievedAt: o.retrievedAt,
  };
}

function neetItems(): Item[] {
  const receipts: any[] = read('receipts.json');
  const paper = receipts.find((r) => r.file === 'neet/neet2020_h6_paper.pdf');
  const key = receipts.find((r) => r.file === 'neet/neet2020_key.pdf');
  return read('neet2020.json').map((o: any): Item => ({
    examId: 'NEET_UG', examName: 'National Eligibility cum Entrance Test (UG)', year: 2020, session: 'NEET UG 2020', paper: 'NEET UG 2020', paperCode: 'Set H6',
    sourceId: 'src_neet_ug_2020_h6_official', subject: o.subject, number: String(o.number), page: o.page, text: o.text, options: o.options, answer: o.answer,
    authority: 'National Testing Agency (NTA)', paperUrl: paper.url, paperSha: paper.sha256, keyUrl: key.url, keySha: key.sha256, retrievedAt: paper.retrievedAt,
  }));
}

function record(i: Item, now: number): CanonicalPYQQuestion {
  const contentHash = crypto.createHash('sha256').update(`${i.examId}::${norm(i.text)}::${i.options.map(norm).sort().join('|')}`).digest('hex');
  const scanned = i.examId === 'NEET_UG';
  const q: CanonicalPYQQuestion = {
    questionId: `pyq:${i.sourceId.replace(/^src_|_official$/g, '')}:q${slug(i.number)}:${contentHash.slice(0, 8)}`,
    examId: i.examId, examName: i.examName, year: i.year, session: i.session, paper: i.paper, subject: i.subject, ...(i.topic ? { topic: i.topic } : {}),
    questionNumber: Number(i.number.replace(/\D/g, '')), questionText: i.text, questionType: 'MCQ_SINGLE' as any, options: i.options,
    correctAnswer: i.answer, correctAnswerSource: `${i.authority}, final answer key, ${i.paperCode}`,
    language: i.language ?? 'en', extractionQualityScore: scanned ? 0.95 : 1,
    sourceId: i.sourceId, sourceUrl: i.paperUrl, sourceType: 'TIER_A_OFFICIAL',
    provenanceRecords: [
      { sourceId: i.sourceId, sourceName: `${i.authority}, question booklet, ${i.paperCode}`, sourceUrl: i.paperUrl, sourceType: 'TIER_A_OFFICIAL', isOfficial: true, contentHash: i.paperSha, retrievedAt: Date.parse(i.retrievedAt) || now, notes: `Question ${i.number}, PDF page ${i.page}. ${scanned ? 'Scan, read by two models that agreed.' : 'Read from the PDF text.'}` },
      { sourceId: i.sourceId, sourceName: `${i.authority}, final answer key, ${i.paperCode}`, sourceUrl: i.keyUrl, sourceType: 'TIER_A_OFFICIAL', isOfficial: true, contentHash: i.keySha, retrievedAt: Date.parse(i.retrievedAt) || now },
    ] as any,
    verificationStatus: 'OFFICIAL_CONFIRMED', rightsStatus: 'UNKNOWN', rightsSource: i.authority, redistributionAllowed: false,
    contentHash, origin: 'authentic_import' as any, corpusBucket: 'OFFICIAL_PYQ', ingestionState: 'VERIFIED',
    vectorIndexed: false, retrievalTested: false, createdAt: now, updatedAt: now,
  };
  return q;
}

export function buildRecords(now = Date.now()): CanonicalPYQQuestion[] {
  const items = [...read('extracted.json').map((o: any) => (o.exam === 'CTET' ? ctetItem(o) : treItem(o))), ...(fs.existsSync(path.join(DIR, 'neet2020.json')) ? neetItems() : [])];
  const seen = new Set<string>();
  const general = new Set<string>();
  const out: CanonicalPYQQuestion[] = [];
  for (const i of items) {
    if (!i.subject || !/^[A-E]$/.test(i.answer) || i.answer.charCodeAt(0) - 65 >= i.options.length) throw new Error(`Bad item ${i.sourceId} ${i.number}`);
    // Print from the booklet itself, such as the rough-work label that once ended up in 34 CTET options.
    if (/ROUGH\s+WORK|P\.\s?T\.\s?O\b|SPACE FOR|Test Booklet/.test([i.text, ...i.options].join('\n'))) throw new Error(`Booklet print inside ${i.sourceId} ${i.number}`);
    // Options printed so wide that their second line fell outside the column.
    if (i.options.slice(3).some((o) => /(?:^|\s)(?:More than one|None)(?: of)?(?: the)?$/i.test(o.trim()))) throw new Error(`Cut option in ${i.sourceId} ${i.number}`);
    const q = record(i, now);
    // The same General Studies part is printed in every subject's booklet.
    const same = `${q.sourceId}|${q.contentHash}`;
    if (seen.has(same)) continue;
    seen.add(same);
    const again = `${q.sourceId}|${i.number}|${i.language ?? 'en'}`;
    if (['General Studies', 'Language'].includes(i.subject) && general.has(again)) continue;
    general.add(again);
    out.push(q);
  }
  if (new Set(out.map((q) => q.questionId)).size !== out.length) throw new Error('Two questions share an id');
  return out;
}

function report(records: CanonicalPYQQuestion[]) {
  const by = new Map<string, { n: number; key: Record<string, number> }>();
  for (const q of records) {
    const s = by.get(q.sourceId) ?? { n: 0, key: {} };
    s.n++; s.key[q.correctAnswer] = (s.key[q.correctAnswer] ?? 0) + 1;
    by.set(q.sourceId, s);
  }
  for (const [id, s] of [...by].sort()) console.log(`${String(s.n).padStart(4)}  ${id}  ${JSON.stringify(s.key)}`);
  for (const e of ['CTET', 'BPSC_TRE', 'NEET_UG']) console.log(e, records.filter((q) => q.examId === e).length, 'records,', new Set(records.filter((q) => q.examId === e).map((q) => q.contentHash)).size, 'different questions');
}

async function writeNew(records: CanonicalPYQQuestion[]) {
  const { db } = await import('../../../src/config/firebase');
  const col = db.collection('pyq_questions');
  let made = 0, kept = 0;
  // A better reading of a question we already hold, such as "pro-democracy" for "prodemocracy" or one that now has its directions, would get a new id.
  const letters = (q: any) => `${q.sourceId}|${[q.questionText.split('\n\n').pop(), ...q.options].join('|').toLowerCase().replace(/[^a-z0-9\u0900-\u097f|]/g, '')}`;
  const held = new Set<string>();
  const sources = [...new Set(records.map((q) => q.sourceId))];
  for (let i = 0; i < sources.length; i += 30) (await col.where('sourceId', 'in', sources.slice(i, i + 30)).select('sourceId', 'questionText', 'options').get()).forEach((d) => held.add(letters(d.data())));
  for (let i = 0; i < records.length; i += 400) {
    const part = records.slice(i, i + 400);
    const found = await db.getAll(...part.map((q) => col.doc(q.questionId)));
    const batch = db.batch();
    part.forEach((q, n) => { if (found[n].exists || held.has(letters(q))) kept++; else { batch.create(col.doc(q.questionId), q as any); made++; } });
    await batch.commit();
    console.log(`written ${made}, already there ${kept}`);
  }
}

const PAPERS: Record<string, string> = { 'neet2025-code45': 'src_neet_ug_2025_benchmark_neet2025-code45', 'reneet2026-code50': 'src_neet_ug_2026_benchmark_reneet2026-code50' };
const letters = (a: string) => (a === 'Drop' ? 'DROPPED' : a.split(',').map((n) => 'ABCD'[Number(n) - 1]).join(','));

async function neetKeys(execute: boolean) {
  const { db } = await import('../../../src/config/firebase');
  for (const [paper, sourceId] of Object.entries(PAPERS)) {
    const checks = new Map<number, any>(read('neet-key-check.json').filter((c: any) => c.paper === paper).map((c: any) => [c.number, c]));
    const snap = await db.collection('pyq_questions').where('sourceId', '==', sourceId).get();
    const batch = db.batch();
    let confirmed = 0;
    for (const d of snap.docs) {
      const q = d.data();
      const c = checks.get(Number(q.questionNumber));
      if (!c) { console.log('no check for', d.id); continue; }
      const official = letters(c.official);
      if (official !== q.correctAnswer) console.log(`${paper} Q${q.questionNumber}: stored ${q.correctAnswer}, NTA ${official} (${q.ingestionState})`);
      else confirmed++;
      batch.update(d.ref, {
        correctAnswer: official, correctAnswerSource: 'National Testing Agency (NTA), final answer key', verificationStatus: 'OFFICIAL_CONFIRMED', updatedAt: Date.now(),
        verificationEvidence: { officialAnswer: official, secondaryAnswers: { [sourceId]: String(q.correctAnswer) }, resolvedAt: Date.now() },
        officialKey: { url: c.keyUrl, sha256: c.keySha256 },
      });
    }
    console.log(`${paper}: ${snap.size} records, ${confirmed} answers already match NTA`);
    if (execute) await batch.commit();
  }
}

async function main() {
  const execute = process.argv.includes('--execute');
  if (process.argv.includes('--neet-keys')) await neetKeys(execute);
  else {
    const records = buildRecords();
    report(records);
    if (execute) await writeNew(records);
  }
  console.log(execute ? 'Done.' : 'Dry run. Nothing was written.');
  process.exit(0);
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
