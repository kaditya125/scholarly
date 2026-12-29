# Official PYQ acquisition

Fetches previous year papers **from the examining body**, proves the bytes, and
emits candidate records for review. Nothing here writes to Firestore or Pinecone.

## Why this exists

Every PYQ currently in `pyq_questions` was typed into a corpus file or emitted by
a template generator. A large share carry `TIER_A_OFFICIAL` with a `sourceUrl`
that was built by string interpolation and never fetched. This directory is the
opposite discipline: start from the URL, hash what comes back, and refuse to
claim official status for anything that cannot be tied to a downloaded file.

## Run it

```
npx tsx scripts/pyq/official/fetch-verify-upsc-prelims.ts          # every configured year
npx tsx scripts/pyq/official/fetch-verify-upsc-prelims.ts 2024     # one year
npx tsx scripts/pyq/official/fetch-verify-upsc-prelims.ts --no-text # PDFs + receipts only
```

Output goes to `out/<paperKey>/` (git-ignored):

| file | what it is |
| --- | --- |
| `*.pdf` | the official question paper, as downloaded |
| `*-answer-key.pdf` | the official final answer key |
| `receipt.json` | URLs, byte counts, SHA-256, timestamp |
| `questions.txt` | question text as fetched from the OCR mirror |
| `candidates.json` | canonical records, ready for review |

## The two gates

**Key hash.** Answer keys are transcribed by hand into `keys/*.json` and pinned
to the SHA-256 of the PDF they were read from — UPSC publishes them as 1-bit
TIFFs with no text layer, and there is no OCR dependency in this repo. If UPSC
republishes the file, the hash stops matching and every answer is withheld.

**Numbering alignment.** The key maps question number to answer, so a parser that
drops a question would attach every subsequent answer to the wrong stem. If the
parsed numbering is not exactly `1..expectedQuestions`, the run keeps the text
and discards all answers. This is not theoretical: the first version of the
parser silently mis-keyed everything after Q73 of the 2024 paper.

Only records that clear **both** gates and parse without defects are marked
`OFFICIAL_CONFIRMED`. Everything else is written `QUARANTINED`.

## Coverage, 6 September 2026

| Year | Paper | Official key | Status |
| --- | --- | --- | --- |
| 2024 | published | published | **100 parsed, 93 confirmed, 3 dropped by UPSC** |
| 2025 | published | not yet | blocked — text keeps, answers withheld |
| 2026 | published | not yet | blocked — no OCR mirror either |

UPSC publishes final keys roughly a year after the cycle closes, and delists
older papers: its previous-papers index currently lists 2024–2026 only. The 2024
key is still served at its original URL despite being delisted, which is why it
is pinned here by hash rather than rediscovered each run.

## Adding a year

1. Add a `PaperSpec` entry with the official paper and key URLs.
2. Run with `--no-text` to download the key and record its SHA-256.
3. Transcribe the key into `keys/`, including that hash.
4. Re-run. Self-checks confirm the `X` count matches the sheet's declared
   dropped count before any answer is used.

## CTET, Bihar TRE and NEET 2020 (29 December 2026)

`teaching-neet-sources.json` lists every file fetched from ctet.nic.in, BPSC and NTA with its URL and SHA-256.
Put the files under `out/teaching-neet/<file>`, copy the list there as `receipts.json`, then run:

1. `python extract-teaching-papers.py` reads the CTET and TRE booklets and keys. They have a real text layer, so no model is involved.
2. `npx tsx read-neet2020.ts <pages> <out/teaching-neet/neet/readings.json>` reads the NEET 2020 scan with two models. They only transcribe.
3. `python build-neet.py <neet-benchmark folder>` keeps what both readings agree on, adds NTA's key, and compares the 2025 and 2026 keys with NTA's.
4. `npx tsx check-keys-blind.ts` solves a sample of every paper without the key. A key joined to the wrong series would agree about as often as guessing.
5. `npx tsx ingest-teaching-neet.ts` is a dry run. `--execute` creates new records and never overwrites one. `--neet-keys` handles the NEET corrections.

Things that went wrong once, and what stops them now:

- The file CTET lists as the July 2019 Paper I is booklet **MVD18, code I**. The July 2019 key has no code I, so the paper is left out.
- CTET prints a separate key table for each half of Paper II. Reading both under one name gave maths questions the social studies answers. The reader now stops if a heading repeats.
- TRE keys sit side by side, one column pair for each series. Only the booklet's own series is read, by position on the page.
- Provisional, second provisional, headmaster and re-exam keys are in the same archive. Only final keys with the right exam date are used.
- BPSC's Hindi is set in the legacy Shree-Dev fonts, so the PDF text looks like `Am¡a`. `shree.py` turns those codes into Unicode with a table. The 2023 booklets use the Mac numbering and the 2024 ones the Windows numbering. Any code outside the table drops the question.
- In the 2023 fonts the letter ण् is stored as a non-breaking space. Cleaning up spaces first turned खण्ड into "ख ड".
- BPSC's link for the TRE 3.0 Classes 11-12 **Sanskrit** booklet opens the Hindi one. Its key disagreed on 46 questions, so the file is left out.
- One set of directions can cover several passages. Each passage ends where the next heading or passage begins, and questions are dropped where that can't be seen.

## Bihar STET, 2023 to 2026 (not official copies)

BSEB doesn't publish STET papers. These are candidates' response sheets that a coaching site put online with
the names removed, carrying the board's **provisional** key. They are stored as `SECONDARY_CONFIRMED`, tier B, and
shown as "BSEB's provisional key", never as official. Steps, each safe to run again:

1. `extract-stet-papers.py <folder of PDFs> <out.json>` reads the text. Damaged questions are dropped, never repaired.
2. `check-stet-keys.ts` has a model answer every question blind, twice where it disagrees.
3. `tag-teaching-topics.ts` picks a syllabus topic for each question.
4. `ingest-stet-papers.ts` is a dry run; `--execute` creates new records and changes none.

Questions where neither blind attempt gave the board's answer are held back. Some sheets carry a badly wrong key:
about 40% of the answers looked wrong in Science (8 and 9 September 2023) and Physics (16 November 2025). The board's answer is never altered.
