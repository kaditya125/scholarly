/**
 * Step 15 — publish verified book variants (book_variants.py verify → verified.jsonl) into
 * `question_bank` as REFERENCE_BOOK questions, which drills, topic tests and mocks already draw on
 * (drillTopics.service → questionMixer REFERENCE_BOOK slot). Also publishes the 'direct' seeds:
 * AI-written items (Lucent GK, English open-exercise MCQs) whose wording is already original.
 *
 * One row per exam the seed's chapter is mapped to (book_chapters syllabusMappings, phrase-verified
 * by 09-classify), with that exam's subject naming. Row ids are deterministic (re-runs update in
 * place); `provenance.kind = 'book_variant'` marks every row this step owns.
 *
 *   npx tsx scripts/reference/books/15-publish-book-variants.ts [--apply] [--exams SSC_CGL,SSC_CHSL,SSC_MTS]
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { db } from '../../../src/config/firebase';

const apply = process.argv.includes('--apply');
const examsArg = process.argv.includes('--exams') ? process.argv[process.argv.indexOf('--exams') + 1].split(',') : null;
const DIR = path.resolve(process.cwd(), '..', 'dataset_staging', 'book_variants');
/** The exam's own subject spelling family (drillTopics subjectGroup reads these). */
const SUBJECT: Record<string, string> = {
  QUANT: 'Quantitative Aptitude', REASONING: 'General Intelligence and Reasoning',
  ENGLISH: 'English Comprehension', GK: 'General Awareness', GS: 'General Awareness',
};
const lines = (f: string) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];

(async () => {
  const verified = lines(path.join(DIR, 'verified.jsonl'));
  const direct = lines(path.join(DIR, 'seeds.jsonl')).filter((s: any) => s.mode === 'direct').map((s: any) => ({
    seedId: s.id, bookId: s.bookId, subject: s.subject, chapterName: s.chapterName, chapterOrdinal: s.chapterOrdinal,
    archetype: s.archetype, mode: 'direct', question: s.stem, options: s.options, answerIndex: s.answerIndex,
    explanation: s.evidence ? `From the book: "${s.evidence}"` : (s.solution || ''), writer: 'ai-generated (see book_questions)',
  }));
  const items = [...verified, ...direct];

  // chapter → exams it maps to, and each book's title
  const chapterExams = new Map<string, { examId: string; syllabusNodeId?: string }[]>();
  const titles = new Map<string, string>();
  for (const bookId of new Set(items.map((v: any) => v.bookId))) {
    titles.set(bookId, ((await db.collection('books').doc(bookId).get()).data() as any)?.title || bookId);
    const chs = await db.collection('book_chapters').where('bookId', '==', bookId).get();
    for (const c of chs.docs) {
      const maps = (c.get('syllabusMappings') || {}) as Record<string, any>;
      chapterExams.set(c.id, Object.entries(maps)
        .filter(([examId, m]) => m?.syllabusNodeId && (!examsArg || examsArg.includes(examId)))
        .map(([examId, m]) => ({ examId, syllabusNodeId: m.syllabusNodeId })));
    }
  }

  const now = new Date().toISOString();
  const rows: { id: string; data: any }[] = [];
  const perExam: Record<string, Record<string, number>> = {};
  let unmapped = 0;
  for (const v of items) {
    const exams = chapterExams.get(`${v.bookId}:ch${v.chapterOrdinal}`) || [];
    if (!exams.length) { unmapped++; continue; }
    for (const { examId, syllabusNodeId } of exams) {
      const id = 'bv_' + createHash('sha256').update(`${v.seedId}|${examId}`).digest('hex').slice(0, 24);
      rows.push({ id, data: {
        examId, questionOrigin: 'REFERENCE_BOOK',
        text: v.question, options: v.options, correctAnswerIndex: v.answerIndex, explanation: v.explanation || '',
        subject: SUBJECT[v.subject] || v.subject, topic: v.chapterName, sourceShift: v.chapterName,
        sourcePaper: titles.get(v.bookId), difficulty: 'MEDIUM', syllabusNodeId,
        provenance: { kind: 'book_variant', bookId: v.bookId, seedId: v.seedId, mode: v.mode, archetype: v.archetype ?? null,
          writer: v.writer, verifiedBy: v.mode === 'direct' ? 'see book_questions' : 'qwen3-235b blind solve' + (v.computedBy ? ' + formula computed in code' : '') },
        createdAt: now, updatedAt: now,
      } });
      ((perExam[examId] ??= {})[SUBJECT[v.subject] || v.subject] = ((perExam[examId] ??= {})[SUBJECT[v.subject] || v.subject] || 0) + 1);
    }
  }
  console.log(`${apply ? '' : '[dry run] '}${items.length} questions (${verified.length} variants + ${direct.length} direct) → ${rows.length} question_bank rows; ${unmapped} in chapters with no exam mapping`);
  for (const [exam, subj] of Object.entries(perExam)) console.log(`   ${exam.padEnd(9)} ${JSON.stringify(subj)}`);
  if (apply) {
    for (let i = 0; i < rows.length; i += 400) {
      const b = db.batch();
      for (const r of rows.slice(i, i + 400)) b.set(db.collection('question_bank').doc(r.id), r.data, { merge: true });
      await b.commit();
    }
    console.log(`  wrote ${rows.length} rows`);
  }
  process.exit(0);
})().catch((e) => { console.error(e?.message || e); process.exit(1); });
