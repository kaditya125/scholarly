# Reference-books corpus ingestion

Ingests competitive-exam **reference books** — Lucent GK, Lucent General Science, S. Chand
Quantitative Aptitude, … — into Sadhya as a dedicated **reference** corpus, kept **completely
isolated** from the verified-PYQ, mock-reference and generated-mock corpora.

## Book registry

Books are defined in `contract.ts` → `BOOKS`. Each entry: `key` (the `--book=` value), title,
publisher, author, staging dir, category taxonomy, chapter-detection regex, exam relevance,
probe queries. Registered:

| `--book=` | Title | Publisher | Domain |
|---|---|---|---|
| `lucent_gk` (alias `gk`) | Lucent's General Knowledge | Lucent Publication | gk |
| `lucent_science` (alias `science`) | Lucent's General Science | Lucent Publication | science |
| `schand_quant` | Quantitative Aptitude for Competitive Examinations | S. Chand (R.S. Aggarwal) | aptitude |

Add a book by appending an entry to `BOOKS`.

## Isolation contract (non-negotiable)

| Property | Verified PYQ / practice | **Reference books (this pipeline)** |
|---|---|---|
| Pinecone namespace | `env.PINECONE_NAMESPACE` (`production`) | **`reference_books`** — a physically separate namespace |
| `content_type` | `pyq` | `reference_book` |
| `corpusBucket` | `OFFICIAL_PYQ` / `PRACTICE_MOCK` | `REFERENCE_BOOK` |
| `book` metadata | — | the registry key (`lucent_gk`, `schand_quant`, …) — separates books from each other |
| `is_pyq` / `is_generated` / `is_mock` | — | hard-coded `false` on every vector |
| Firestore | `pyq_questions`, `question_bank`, `practice_bank` | `reference_sources`, `reference_chunks`, `reference_concepts` |

Every existing retrieval path passes `namespace = env.PINECONE_NAMESPACE`, so **no existing query
can return a reference-book vector**. Stage 05 runs a hard invariant audit: `pyq_questions`,
`question_bank`, `practice_bank` counts and the `production` namespace vector count must be
**byte-for-byte unchanged** across the run, or it aborts.

## Source files & provenance

Source-agnostic — any PDF path works. Convention: `dataset_staging/<book.stagingDir>/source.pdf`
(`dataset_staging/` is gitignored). Pass `--orig-name=` when working from a renamed copy so
provenance keeps the true filename.

**Watermark handling — flag, don't block, don't hide.** Stage 01 keeps overlay text out of the
body and marks covered spans `[obscured-by-overlay]` (never guessed / reconstructed / cropped);
stage 02 flags those pages; stage 05 routes such chunks to `chunks.flagged.json` — excluded,
reported, never silently stripped or ingested. **Publisher / piracy-site ad pages**
(`thecsspoint.com`, "cash on delivery", phone numbers) are excluded as `boilerplate` via the
`AD_PATTERNS` filter. Provenance stays honest: `source_status` = `user-provided` (the pipeline
never sets `licensed`), `watermark_present`/`watermark_note`, `edition`/`publication_year` =
`UNSPECIFIED` until read off the copyright page.

## Relevance filter

Stage 04 classifies every chunk (`classifyRelevance`): only `content` gets a vector.
`navigation` / `front-matter` / `index` / `boilerplate` / `low` go to `chunks.excluded.json`
with a reason — kept for audit, never embedded.

## Run order

```bash
npx tsx scripts/reference/books/01-ocr-extract.ts --book=schand_quant --file=../dataset_staging/schand/quant/source.pdf
npx tsx scripts/reference/books/02-validate-ocr.ts --book=schand_quant
npx tsx scripts/reference/books/03-structure-and-chunk.ts --book=schand_quant
npx tsx scripts/reference/books/04-metadata-and-dedupe.ts --book=schand_quant
npx tsx scripts/reference/books/07-figure-assets.ts --book=schand_quant           # figure-dependent books only
npx tsx scripts/reference/books/07-figure-assets.ts --book=schand_quant --execute # rasterise + upload page images
npx tsx scripts/reference/books/05-embed-ingest.ts --book=schand_quant           # DRY-RUN report
npx tsx scripts/reference/books/05-embed-ingest.ts --book=schand_quant --execute # after CHECKS: PASS
npx tsx scripts/reference/books/06-retrieval-tests.ts --book=schand_quant
```

Use a local runner (`node_modules/.bin/tsx`) rather than `npx tsx` — a slow npm registry can make
`npx` hang re-resolving tsx.

## Figure assets (Option A)

Stage 03 marks chunks that lean on a figure/diagram/graph the text-OCR can't capture
(`has_figure`). Stage 07 rasterises each such chunk's PDF page range (PyMuPDF, stitched with
Pillow), uploads the PNG to `gs://<bucket>/reference-assets/<book>/pNNNN-pMMMM.png`, and writes
the storage path onto the chunk as `figure_asset` — the text then embeds normally and
`referenceBooksService` mints a 6-hour signed URL (`metadata.figureAssetUrl`) so the retrieval /
answer layer can show the page image beside the text. A figure chunk whose asset can't be
produced stays flagged (no image = incomplete). Run stage 07 **after 04, before 05**.

OCR knobs (env): `LUCENT_OCR_PACING_MS`, `LUCENT_OCR_RETRIES`, `LUCENT_OCR_MAX_TOKENS`,
`LUCENT_OCR_CONCURRENCY`; or `--concurrency=N --slice=N`. The Vertex quota is shared with the
live product — `--concurrency=1` with ~9s pacing is the gentle setting for a big book.

## Retrieval

`src/services/rag/referenceBooks.service.ts` → `retrieveReferenceContext(query, { book?, publisher?,
subject?, category?, examCode?, knowledgeType? })` queries the `reference_books` namespace only.
`retrieveLucentContext()` is a Lucent-only convenience wrapper. Wire into `RetrievalOrchestrator`
**below** verified PYQ and trusted reference (spec §19). Not yet wired into the live chat flow.

## Status

- [x] Generalised multi-book pipeline + `reference_books` namespace + ad-page filter
- [x] `lucent_gk` — full dry-run passes (1,877 ingestable chunks); not yet `--execute`'d
- [ ] `schand_quant` — OCR in progress
- [ ] `lucent_science`, `schand_reasoning` — await source files
- [ ] wire `referenceBooksService` into `RetrievalOrchestrator`
