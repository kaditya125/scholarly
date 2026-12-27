# Sadhya Agentic AI — Proposed Architecture and Plan (Phase 0)

Builds on [current-state-audit.md](current-state-audit.md) and [gap-analysis.md](gap-analysis.md).
Principle: **chat answers questions; agents accomplish learning goals** — on one platform, through
one entry point, reusing the grounded retrieval that already works.

## 1. Shape of the system

```
                          Student (Chat.tsx composer: [ Chat ] [ Agent ] [ Auto ])
                                              │  POST /api/chat/stream  (one entry point, unchanged auth + quotas)
                                              ▼
                               chat.controller → chat.service (session ownership enforced)
                                              │
                                              ▼
                                   WorkflowEngine.executeStream
                                              │
                                   ┌──── Goal Router ────┐   deterministic rules → flash-lite for the ambiguous tail;
                                   │                     │   user choice always wins
                              CHAT strategy        AGENT strategy
                          (existing 11 stages,     creates AgentRun, yields {type:'agent_run', runId}
                           byte-for-byte)          + "Goal received. Planning…", returns in < 1 s
                                   │                     │
                                   │                     ▼
                                   │       AgentRunExecutor (in-process, leased, resumable)
                                   │            GoalParser → WorkflowTemplate | LLM plan
                                   │            → PlanValidator → Executor → Observer
                                   │            → Verifier (deterministic checks) → revise ≤ N
                                   │            → CompletionEvaluator
                                   │                     │  every action = a ToolRegistry call
                                   │                     ▼
                                   │   ToolRegistry ── knowledge: resolve_exam_id, lookup_canonical_pyq, search_pyq,
                                   │                   search_curriculum, search_reference_books, search_official_syllabus,
                                   │                   get_exam_syllabus, get_exam_pattern_analytics   (existing, wrapped)
                                   │                   + retrieveEducationalContext, retrieveKnowledgeGraph,
                                   │                     resolveCurriculumChapter, webResearch (with provenance)
                                   │               ── assets: KEY_FORMULAE, REVISION_NOTES, FLASHCARDS, … (existing specs)
                                   │               ── assessment: QuestionMixer, TestBlueprint, resultAnalysis (existing)
                                   │               ── student: StudentContextService slices, quiz attempts, weak areas
                                   │               ── artifact: createArtifact, renderPdf, storeArtifact
                                   │                     │
                                   └───────┬─────────────┘
                                           ▼
                   RetrievalOrchestrator / retrieval.service / graphRetrieval / Qdrant / Firestore (unchanged)
                                           ▼
                       Artifact store (Firestore `artifacts` + Firebase Storage) ──► agent.artifact.ready
                                           ▼
            GET /api/agent/runs/:id/events (SSE, replayable)  ──►  Chat thread: AgentRunCard (safe step labels)
                                                                   Right workspace: artifact renderer + actions
```

## 2. Key decisions

### 2.1 One entry point, two strategies
Agent Mode is a strategy branch in `WorkflowEngine`, like the existing PODCAST and AGENTIC branches.
`POST /chat/stream` keeps auth, quotas, session handling and message persistence for both modes.
The AGENT branch never runs the agent inside the request: it creates the run and returns its id.
The run's own event stream is a separate, replayable SSE endpoint, so a refresh or dropped
connection does not lose progress. When the run completes, its summary is written into the chat
session as an assistant message, so history stays coherent.

### 2.2 Execution substrate: Firestore state + in-process executor (not BullMQ, yet)
- **Why not BullMQ now:** Upstash is at its request ceiling, and BullMQ polling would compete with
  notifications and media jobs. Production is one API instance.
- **Design:** `agent_runs/{runId}` is the source of truth. The executor takes a lease
  (`leaseOwner`, `leaseExpiresAt`, heartbeat every 10 s) and runs with bounded concurrency
  (global and per user). On boot, non-terminal runs with an expired lease are marked
  `failed: interrupted`; resuming idempotent steps comes later.
- **Seam:** the executor sits behind an `AgentRunScheduler` interface, so BullMQ or Cloud Tasks can
  replace it without touching the runtime.

### 2.3 Plans are validated data, not free-form model output
- Known goals (formula chart, notes, flashcards, quiz, mock test, study plan, weakness analysis) use
  **workflow templates**: code that builds an `AgentPlan` from the parsed goal. These are
  deterministic, testable and cheap.
- Only open-ended multi-step goals (Phase 7) let the LLM *propose* a plan, via `callStructuredLLM`
  with a zod schema. The proposal then passes `PlanValidator`: allowlisted tool names,
  schema-valid inputs, acyclic `dependsOn`, step and cost budgets, approval flags.
- The model never dispatches a tool directly. The executor dispatches validated steps, and
  independent steps (no shared dependencies) run concurrently.

### 2.4 Tool contract
```ts
interface ToolDefinition<I, O> {
  name: string;
  description: string;
  category: 'knowledge' | 'web' | 'document' | 'asset' | 'assessment' | 'student' | 'planning' | 'artifact';
  inputSchema: z.ZodType<I>;
  outputSchema: z.ZodType<O>;
  permissions: ToolPermission[];        // e.g. 'read:shared-corpus', 'read:own-notebook', 'write:own-artifact'
  costClass: 'free' | 'low' | 'medium' | 'high';
  timeoutMs: number;
  retry: { maxAttempts: number; backoffMs: number; retryOn: FailureClass[] };
  idempotent: boolean;
  requiresApproval: boolean | ((input: I) => boolean);
  execute(input: I, ctx: ToolContext): Promise<ToolResult<O>>;
}
// ToolContext: userId (from the verified token only), runId, cancel signal, budget meter,
// emit(safeLabel) — never a model-settable identity.
```
Every result carries **provenance**: `VERIFIED_CORPUS` (official syllabus, NCERT, verified PYQ,
reference books), `STUDENT_UPLOAD`, `WEB`, or `GENERATED`. These are never merged silently.

### 2.5 Artifacts
- `artifacts/{artifactId}`: `userId` owner, `type`, `title`, `status`, `mimeType`, `storagePath`,
  `version`, `sourceRunId`, `parentArtifactIds` (so "flashcards from this formula chart" reuses the
  chart), and `metadata` (exam, class, subject, chapter, source references, verification report).
- Files live in Firebase Storage at `artifacts/{uid}/{artifactId}/v{n}.{ext}`. They are served via
  short-lived signed URLs minted only after an ownership check. Artifacts are never public by default.
- Structured content (formula list, flashcard deck, quiz JSON) is stored beside the rendered file,
  so follow-ups transform data rather than re-parse a PDF.

### 2.6 PDF engine
`@react-pdf/renderer` rendered **server-side**. The frontend already uses it (`StudyGuidePDF`), it
is a pure-JS layout engine that is light enough for the single ARM VM, and it supports page
numbers, fixed headers and footers, tables and SVG. Formulas render as typeset text blocks.
If the KEY_FORMULAE data turns out to contain LaTeX, add LaTeX-to-SVG (`mathjax-full`) in Phase 5.
`pdf-lib` is too low-level for layout, and headless Chromium is too heavy for the VM.

### 2.7 Events (additive to chat SSE)
Chat event types are unchanged. Agent events are persisted as `agent_runs/{runId}/events/{seq}`
with a monotonic `seq`, and replayed with `Last-Event-ID`:
`agent.started, agent.planning, agent.plan_ready, agent.step.started, agent.tool.started,
agent.tool.completed, agent.tool.failed, agent.artifact.started, agent.artifact.ready,
agent.verification.started, agent.verification.completed, agent.waiting_for_user, agent.completed,
agent.failed, agent.cancelled`.
Payloads carry **user-facing labels** ("Searching the NCERT chapter", "Checking formulas against
the textbook"), counts and ids — never prompts or model reasoning.

### 2.8 Budgets and model policy
Per run: `maxSteps`, `maxToolCalls`, `maxTokens`, `maxExecutionMs`, `maxCostUsd`, enforced by the
runtime before each step. Initial defaults (configurable): 12 steps, 25 tool calls, 120k tokens,
180 s, $0.05. Classification, extraction and formatting use `gemini-2.5-flash-lite`; synthesis and
fact-checking use `gemini-2.5-flash`; nothing uses a Pro model by default. The GCP free credit is
exhausted, so this is real money on every run.

### 2.9 Security
Every tool resolves ownership from `ctx.userId` (the existing `ensureCollectionAccess`,
`requireNotebookAccess` and self checks), never from arguments. Artifacts and runs are owner-scoped
and served only through backend endpoints. Tool inputs are schema-validated and size-capped.
Approval-required actions (overwrite, delete, external send, heavy spend) pause the run with
`agent.waiting_for_user`.

### 2.10 Entitlements and flags
- **Entitlements:** add `agentRuns` and `artifactGenerations` to `PLAN_LIMITS`, and meter them
  through `usageService.consumeQuota` like every other feature.
- **Flags:** add `AGENT_MODE_ENABLED`, `AGENT_ARTIFACTS_ENABLED`, `AGENT_WEB_SEARCH_ENABLED`,
  `AGENT_MULTI_STEP_ENABLED`, `AGENT_STUDY_PLAN_ENABLED` and `AGENT_TEST_GENERATION_ENABLED`, all
  defaulting OFF, to `config/featureFlags.ts`. The frontend learns them through the capabilities
  API, not a build-time variable.

## 3. Exact integration points

| Where | Change | Phase |
|---|---|---|
| `backend-firestore/src/repositories/chat.repository.ts` `getOrCreateSession` + `services/chat.service.ts` | Reject foreign sessions (security fix) | 1 (first) |
| `backend-firestore/src/controllers/chat.controller.ts`, `services/chat.service.ts` | Typed `error` events; stop generation on client disconnect; forward `detail` | 1 |
| `backend-firestore/src/core/workflow/types.ts` | `executionMode?: 'chat' \| 'agent' \| 'auto'`; `agent_run` event type | 1 |
| `backend-firestore/src/core/workflow/WorkflowEngine.ts` | Goal router + AGENT strategy branch (flag-gated) | 1 |
| `backend-firestore/src/config/featureFlags.ts` | `AGENT_*` flags | 1 |
| `backend-firestore/src/services/entitlement.service.ts`, `services/usage.service.ts` | Agent meters | 1 |
| `backend-firestore/src/routes/index.ts` | Mount `/agent`, `/artifacts` | 1 / 3 |
| **new** `backend-firestore/src/agents/runtime/*` | AgentRuntime, State, Planner, PlanValidator, Executor, Observer, Verifier, Policy, Scheduler, Events, GoalParser, GoalRouter, CompletionEvaluator | 1 |
| **new** `backend-firestore/src/agents/tools/*` | ToolRegistry, ToolExecutor, adapters over `core/tools/retrievalTools.ts` (wrapped, not edited) | 1–2 |
| **new** `backend-firestore/src/agents/workflows/*` | Workflow templates (formula chart first) | 5–6 |
| **new** `backend-firestore/src/services/artifacts/*`, `services/pdf/*` | Artifact store, PDF service and templates | 3 |
| **new** `backend-firestore/src/controllers/agent.controller.ts`, `routes/agent.routes.ts`, `routes/artifacts.routes.ts`, `types/agent.types.ts` | Run, event, cancel and artifact endpoints | 1 / 3 |
| `frontend/src/pages/Chat.tsx` | Mode toggle; agent message card; workspace slot | 4 |
| **new** `frontend/src/hooks/ai/useAgentRun.ts`, `components/agent/*` | Replayable SSE client, AgentRunCard, AgentWorkspacePanel, renderer registry | 4 |
| `frontend/src/hooks/ai/useWorkflowStream.ts` | Handle untyped `{error}` and the new `agent_run` event | 1 / 4 |

## 4. Phase plan

Every phase ends with: backend `tsc --noEmit` plus the Jest suite, frontend typecheck and build, the
existing grounding suite (`scripts/pyq/audit/test-chat-grounding.ts`) and isolation tests, the new
phase's integration tests, and an end-to-end run where a UI exists. A phase is complete only after
its user workflow has actually been exercised.

| Phase | Deliverable | Done when |
|---|---|---|
| **1 Foundation** | Session ownership fix, SSE fixes, flags, meters, `agent_runs` persistence, ToolRegistry with the 8 existing tools, PlanValidator, executor with budgets, cancellation and retries, `agent.*` events, run endpoints | A flag-on test run executes a validated two-step plan of real retrieval tools, streams and replays events, is cancellable, stays within budget, and rejects a foreign session and an unregistered tool |
| **2 Integration** | `retrieveEducationalContext`, `resolveCurriculumChapter`, `retrieveKnowledgeGraph` (curriculum), `webResearch` with provenance, student-context slices, asset-spec tools | "Laws of Motion, Class 11" resolves to its chapter with sources, KG neighbours and existing assets through tools only |
| **3 Artifacts** | Artifact store, versioning, storage, signed URLs, server PDF service with a branded template | A structured document renders to a PDF, is stored, and is fetchable only by its owner |
| **4 Workspace** | Mode toggle, AgentRunCard, right workspace, PDF renderer, download, cancel, retry | A run started from Chat shows live steps and opens its artifact on the right |
| **5 Flagship** | Formula Chart workflow: parse → resolve chapter → gather (parallel) → extract → verify against chapter text → structure → render → preview → follow-up actions | The brief's §60 acceptance test passes, including "create flashcards from this chart" reusing the artifact |
| **6 Learning agents** | Revision notes, flashcards, quiz, PYQ practice, mock test (a real paper — not the QuestionMixer, which does not screen provenance), study plan (validated), weakness analysis | Golden cases 2–4 pass |
| **7 Personal agent** | "Prepare me for X": LLM-proposed plans under validation, selective memory, a computed week-by-week plan | Golden case 5 passes within budget |
| **8 Observability + evals** | Per-step traces, agent dashboards, eval harness over golden and regression sets | Evals run in CI or on demand with pass/fail thresholds |

**Status.** Phases 1–7 delivered 23 Sep – 7 Oct 2026, each verified against real Firestore, real Cloud
Storage and the real tools by `tests/integration/agentRuntime.live.test.ts` (opt-in,
`AGENT_LIVE_TEST=1`, run with `jest.live.config.js` under `node --experimental-vm-modules`, which
pdf.js needs to load its worker inside Jest). Phase 1's done-when was met by an SSC CGL
overview run (3 real tool calls, replay, cancellation, budget and boundary refusals); Phase 2's by
"Brief me on Laws of Motion, Class 11 Physics" resolving to NCERT Class 11 Physics (Part 1)
Chapter 4 at full confidence with 25 graph concepts and 11 existing assets, through tools only;
Phase 3's by an agent run whose artifact title was `$ref`'d from that resolver, rendered to a real
PDF, stored at `artifacts/{uid}/{artifactId}/v1.pdf`, and served to its owner alone; Phase 4's by
"Make a PDF on Laws of Motion, Class 11 Physics" sent through the real chat service in Agent mode,
which handed off to a `chapter_handout` run of five real tool calls and produced the student's own
PDF, announced live by `agent.artifact.ready`; Phase 5's by the brief's acceptance test itself:
"Prepare a formula chart for Class 11 Physics Laws of Motion." sent through the real chat service
in Agent mode produced a verified four-page chart, and "Create flashcards from this formula chart."
then built a 40-card deck from that chart's stored content in three tool calls, retrieving nothing
again. Phase 6's done-when was met by golden cases 2–4 and the rest of the §60 chain (quiz →
mistakes → revision plan), live; see "Phase 6 as built" below. Phase 7's was met by golden case 5,
"Prepare me for SSC CGL in 90 days.", through the real chat service in Agent mode, within budget;
see "Phase 7 as built". The code through Phase 7 was committed on 2 Oct 2026 by another session
(`79c75f8e`, "production-readiness pass") and merged in PR #27; the Phase 7 fixes made after that
date are not committed. Every `AGENT_*` flag defaults off; production's values were not checked
from here.

**Phase 4 as built.** Agent mode is one more option in the chat's existing source menu (next to
Deep search), not a new segmented control — the composer is pixel-matched to a reference the founder
chose — and it appears only when `GET /api/agent/workflows` answers 200, so it can never disagree
with the server flag. A run card under the reply follows the run over a fetch-based SSE reader
(EventSource cannot send the auth header), resumes from `Last-Event-ID` after a drop, and offers
Stop and Try again. Documents open in a right-hand panel from a blob fetched with the student's
token. The visual check used a temporary harness page (real components, replayed events, the real
handout PDF), because an authenticated click-through needs a signed-in session.

**Phase 5 as built.** The formula chart is a fixed seven-step workflow (`formula_chart`) with no
model call at any step. It gathers candidate formulae from the chapter's knowledge-graph FORMULA
nodes and from Sadhya's KEY_FORMULAE study notes, then keeps only those it can find in the text of
the chapter's own NCERT PDF, the most trusted source Sadhya holds for a chapter. The PDF is parsed
with the existing `FileParserService` and cached in-process for an hour (`chapterText.ts`), and
only for curriculum books. Matching (`formulaVerify.ts`) is deterministic string work that
tolerates what extraction does to notation: vanished spaces, `mv2/r` for mv²/r, `fs` for f_s, and
the √ and ≤ spellings. Where a fraction's layout is scrambled, it falls back to the book's own
equation number, "(4.16)", with every symbol of the formula just before it. Worked-example
arithmetic and example-specific statements are dropped. A law the chapter states only to overturn
it (§4.2, Aristotle's fallacy) is never presented as a law. Every formula carries its section,
equation number and page. The §13 structure is filled from verified material only; common
mistakes, tips and exam relevance come from the study notes and are labelled as such. On the
acceptance run, 27 of 54 candidates were verified: 16 could not be found in the text and 11 were
lines from worked examples. The run's summary tells the student this.

Flashcards are an artifact kind of their own, `flashcards`: the cards live in the stored spec and
there is no file. The `flashcards_from_artifact` workflow finds the student's latest formula chart
(an owner-scoped read) and composes formula, symbol-and-unit and definition cards from its stored
spec. It saves the deck with `sourceArtifactId` pointing at the chart. That is how "reuse, don't
rebuild" is enforced: a deck cannot contain anything the verified chart did not. The workspace
panel shows a deck as flip cards (Space or Enter to flip, ← and → to move). Formulae are drawn with
the PDF's rules, so a card matches the chart it came from.

The chart's quiz follow-up was built in Phase 6 (`quiz_from_artifact`). Its other follow-up actions
(Regenerate, Edit, Add more formulae, Simplify, Translate) are not built yet. Known limits:
- "This formula chart" means the student's most recent one. The panel does not yet pass the chart
  on screen.
- A formula whose PDF text is both scrambled and unnumbered, such as (f_s)max or the dp/dt forms, is
  left out rather than guessed.
- The symbol table is built in and covers mechanics only. A symbol is listed only when the chapter's
  text bears it out.

**Phase 6 as built (26–27 Sep 2026).** Eleven workflows now run as learning agents. Each was
verified by the live suite against real Firestore, the real grader and, where it writes, the real
model:

| Workflow | What it does | Verified by |
|---|---|---|
| `quiz_from_artifact` | A quiz composed from the student's own chart, deterministically, with no model call | §60 chain: "Create a 20-question quiz from it." → 20 questions from 68 candidates, saved as a real quiz attempt |
| `quiz_mistake_analysis` | Weak and strong areas from a graded quiz; declines while the quiz is unsubmitted | the chain, after the existing grader scored the attempt |
| `revision_plan` | A dated plan for those weak areas (check-quiz reserved, spaced reviews), validated | the chain: 7-day plan |
| `weak_area_quiz` | A quiz on the weak topics only, from the same chart | the chain |
| `tests_analysis` | Last N quizzes and tests → weakness analysis → syllabus mapping → plan | golden 3: exact NEET path from the questions' own syllabus nodes. A name match is shown, never stamped as identity |
| `question_set` | Syllabus → NCERT chapter → sections → blueprint → grounded generation → validation → dedupe | golden 2: 30 questions (49 written, 46 passed), every quote re-found in the chapter, $0.026 |
| `document_study_pack` | The student's attached PDF → notes, cards and quiz written in parallel | golden 4 through the real chat stream: 19-page PDF → 47-point notes PDF, 20 cards, 10 questions, $0.030 |
| `pyq_practice` | Real past-year questions through the past-paper screen | JEE Main 2023 Physics → 20 real questions, each traced to its source record. NEET 2022 Biology and SSC CGL 2023 → honest refusals |
| `mock_test` | One real paper's multiple-choice part, in paper order, that the student hasn't taken | JEE Main 2022 · 25 June Shift 1 → 52 questions from one source. NEET → honest refusal |
| `chapter_revision_notes` | Notes on a named NCERT chapter under its numbered sections, each point quoted from the chapter with its page | Laws of Motion → 42 points in 11 sections, every quote re-found on its page, $0.013 |

Generated items are grounded, never free-written. The model writes each question, note or card
from a passage and copies the sentence that supports it word for word. Code keeps an item only when:
- that sentence is really in the source;
- it states the item;
- options don't overlap;
- the stem isn't lazy or negative.

An independent solver that never sees the key must also reach the same answer. `pastPapers.ts` is
the one gate for anything shown as a past-year question:
- labels allowing it (authentic import, official bucket, officially confirmed answer, tier-A source);
- an official answer in A–D;
- no figure the quiz can't show;
- a source whose answer key is plausibly a real paper's (≥ 12 lettered answers, refused when one
  letter reaches 75%);
- no duplicate.

Answers are described as "recorded from the official key", never "verified": Sadhya holds no key
file hashes. The workspace panel renders quizzes (taken in place, scored by the existing grader),
reports and study plans. `Notation` typesets `$…$` LaTeX with the already-bundled KaTeX, so real
JEE questions and their worked solutions read as maths.

Known limits:
- The quiz takes four-option multiple choice only. Numerical-answer questions (a third of a JEE
  paper) and questions needing a figure are counted and left out, and the summary says so.
- PYQ practice and the mock read at most 1,000 officially confirmed records per query, in Firestore
  order. "Newest paper" means the newest among those read.
- A mock's timing is Sadhya's pacing (2 minutes a question) and its marking is the app's quiz marking
  (+1/−0.25): no exam's duration or marking is recorded in Sadhya's exam data, and the attempt service
  fixes the marks. Both are stated in the summary.
- Chapter notes cover up to 60,000 characters of teaching text and say where they stop.
- "This chart" or "it" still means the student's latest artifact of that kind.

**Findings for the owner (Phase 6).** Measured read-only; nothing below was changed in the data.
1. 2,815 JEE Main records labelled authentic, tier-A and officially confirmed (`sourceId` ending
   `_nta`, mostly 2023–24) answer (A) to 2,239 of their 2,241 lettered questions. They are
   machine-written. They are vector-indexed, so chat retrieval can reach them. The real import
   (`_official`, 8,220) spreads its answers evenly.
2. SSC CGL's "authentic" questions are a community GitHub transcription whose own records say the
   answers were never checked against an SSC key. NEET has no real past-year questions in the bank:
   NEET 2022 Biology is 101 templates.
3. The Test Center's `questionMixer.service.ts` filters only `origin !== 'template'`, so it serves
   findings 1 and 2 as canonical PYQs (flagged as a separate task).
4. `testBlueprint.service.ts` labels as OFFICIAL a structure that merges JEE Main Papers 1, 2A and 2B
   (and SSC CGL Tiers 1 and 2). Its observed difficulty comes from `pyqAnalytics`, which counts
   templates and finding 1 (JEE 49 easy / 3 hard; NEET 71 easy / 0 hard).
5. No exam *record* carries duration, marking or section sizes. Corrected in Phase 7: the SSC CGL
   2026 *syllabus graph* does, from the official notice (Tier-I: 100 questions, 200 marks, 60
   minutes; each subject 25 questions, 50 marks, 15 minutes; Tier-II sections likewise). JEE Main's
   and NEET's syllabus graphs have papers and topics but no counts.
6. Subject labels are sometimes wrong: JEE Main 2022 vector-algebra questions are tagged Physics
   inside the Mathematics block.
7. NCERT Class 11 Biology chapters 4, 6, 8 and 12 have no chapter metadata. The resolver now reads
   their PDFs.
8. The NTA site refused TLS from this machine, so the records' answer-key URLs could not be checked.

**Phase 7 as built (30 Sep – 7 Oct 2026).** "Prepare me for X" is the `exam_prep` workflow:

| Step | Tool | What it does |
|---|---|---|
| context | `get_student_context` | Selective memory: only the slices asked for (profile, saved goal, practice history, weak topics, earlier plans) |
| goal | `resolve_exam_goal` | Exam identification; days from the student's words, else their saved exam date, else a stated 4-week default; minutes a day from their words, profile or saved hours, else a stated 60 |
| structure | `get_exam_structure` | The official syllabus: stages and papers covered (other papers listed as not included), each subject's recorded marks, questions and minutes, and study topics in the notice's own words |
| readiness | `get_exam_readiness` | The student's coverage of that syllabus and the grader's weak topics for that exam |
| papers | `check_past_papers` | Which real past papers pass the Phase 6 screen, for the practice strategy |
| plan | `build_exam_prep_plan` | The plan, built by code (below) |
| save | `create_studyplan_artifact` | Saved as a study plan the student owns |

Structure, readiness and papers run in parallel.

**Model-proposed plans, under validation.** For this open-ended goal a model *proposes* the steps
(`PlanProposer`). It sees the goal, a few lines about the student from selective memory (never the
record), the seven allowed tools with their input and output fields, and the template plan as a
worked example. Its JSON must pass `PlanValidator` (registered tools, strict literal inputs,
references along declared edges, acyclic, budget) and the workflow's policy (the core tools, wired
goal → structure → plan → save). Any failure — an invalid plan, a timeout, a busy model — falls back
to the template, and the run records `planSource` and why. On the golden runs the model's plan
passed and kept the default steps.

**The plan is computed, never written by a model** (as the existing `studyPlanner.service` argues):
- Days split 60% learning, 25% timed practice, 15% full tests and revision.
- Learning time follows the official marks when the syllabus records them, else subjects share it
  equally (said so). Weak topics come first, then untouched ones.
- Each week holds only what its days can: learning days × minutes, less 20% for review.
- Week 1 is listed day by day. The time model is the existing planner's: 25 minutes to learn a
  topic, 20 to practise it.
- Milestones and the practice strategy use the recorded pattern ("25 questions in 15 minutes per
  subject, as in Tier-I").
- The outlook does honest arithmetic: on golden case 5 at the default 60 minutes, 54 of 128 topics
  fit, and it says about 135 minutes a day would cover all of them.
- Topics are fragments of the notice's own text. Where splitting a list would give over 60 per
  subject (JEE, NEET), the syllabus's own leaves are used, named by their unit.

Golden case 5 verified live through the real chat service: 7 tool calls, $0.0015, 66 s. The live
test checks that the plan runs exactly 90 days, that every one of its topics appears in the stored
official syllabus, and that none of the placeholder notification dates (finding 1 below) appear.
The workspace renders the plan: scope, time and fit, a phase timeline, this week day by day, every
week's milestone, the practice strategy and the sources.

Known limits:
- Dates come only from the student. A saved goal's exam date is used, but the notification record
  is not (finding 1).
- The plan is not yet re-planned automatically as the student progresses. "Plan again" rebuilds it
  from their state on request.
- A chapter-sized goal ("Prepare me for NEET Biology chapter 5") is not this workflow's job and
  still goes to chat.

**Findings for the owner (Phase 7).**
1. The SSC CGL 2026 "official notification" record (`notif_ssc_cgl_2026_adv1`) is placeholder data:
   - its `sourceDocumentHash` is the SHA-256 of an empty file (`e3b0c442…b855`);
   - its `createdAt` is exactly 2024-01-01;
   - its `sourceUrl` is the SSC homepage.

   Its exam dates (Tier I 15–26 Sep, Tier II 10–13 Dec 2026) and vacancies are unverified, and
   the agent does not use them.
2. Commit `79c75f8e` (2 Oct) also carried two temporary harness files of mine
   (`frontend/src/__planharness__/`). They are inert, since the build uses `index.html` only. They
   are deleted in the working tree; the deletion is not committed.

**Phase 3 deviation from this plan.** PDFs are rendered with `pdf-lib`, not `@react-pdf/renderer`.
The latter is not installed, and adding a React reconciler plus layout engine to a shared branch —
to run on a 2 vCPU / 3.8 GB VM — buys layout convenience this document shape does not need.
`pdf-lib` is already a production dependency here (chapter covers). The cost is that wrapping,
pagination and symbol handling are hand-written, and that the standard PDF fonts are WinAnsi-only.
Phase 5 closed that gap without embedding a font. A shaper splits each line into runs by glyph
coverage and sets Greek letters and maths operators in the standard Symbol font. It draws the
tools' `F_x` / `v^2` markup as real subscripts and superscripts, like a textbook: italic variables,
upright units and function names.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Regressing the only chat path | Agent branch flag-gated and additive; CHAT strategy unchanged; grounding and isolation suites run every phase |
| Fabricated content (the PYQ failure class) | Grounding rules kept inside tools; provenance on every result; backend states absence; verification before render |
| Cost blow-up on a card-billed Vertex account | Per-run budgets, cheap-model policy, templates before free-form planning, meters in `PLAN_LIMITS` |
| Redis quota exhaustion | No BullMQ for agent runs in v1 |
| VM resource limits during PDF rendering | Pure-JS renderer, concurrency cap, size caps |
| Curriculum data gaps (no chapter names; C11 Physics Part 1 Ch 1 absent) | Retrieval-based chapter resolver with confidence and a clarification path; a curated chapter index as follow-up data work |
| Conflicting in-flight edits in test-generation files | Wrap via public methods; land Phase 6 after those edits are committed |
| A third of the existing Jest suites already fail (56 of 171; 44 never load), so "the suite is red" proves nothing | Each phase is judged by a before/after diff of failing suites against a baseline taken before its first edit, plus its own Jest and integration tests |

## 6. Decisions the owner should make (non-blocking for Phase 1)

1. **Chat's "Thinking" panel** streams TeacherAgent's private scratchpad. Agent Mode will not expose
   reasoning. Should chat keep this panel, or switch to step labels too?
2. **Who gets Agent Mode and how often:** initial meter values for free and pro.
3. **Per-run spend ceiling** while the GCP credit is exhausted (default proposed: $0.05 per run).
