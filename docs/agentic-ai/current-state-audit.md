# Sadhya Agentic AI — Current-State Audit (Phase 0)

**Audited:** 22 Sep 2026, against the working tree on `main` (HEAD `53a3f822` plus uncommitted edits
listed under "Working tree caution" below). Part of that in-flight work has since been committed as
`34e728a5` — see the updated section 6.
**Method:** read the code on every path a student's request can reach, traced importers to
separate *reachable* code from *present* code, and ran two read-only Firestore probes (notebook,
source and asset **counts and types only**) against the shared NCERT curriculum.
**No application code was changed for this audit.**

Status vocabulary, applied strictly:

| Status | Meaning |
|---|---|
| **WORKING** | A real user workflow reaches it today and it does what it claims |
| **PARTIAL** | Reachable, but covers only part of what its name or docs claim |
| **BROKEN** | Reachable and wrong (functionally or security-wise) |
| **MOCKED** | Returns fabricated/hard-coded data or simulated behaviour |
| **DISCONNECTED** | Real code, but no user workflow reaches it (no importer, flag off, or UI never sends the trigger) |
| **MISSING** | Does not exist |

A component is not WORKING just because the service exists. Where a claim was not exercised end
to end in this audit, the entry says so.

---

## 1. The one real AI request path

There is exactly one chat entry point. Everything "agentic" must hang off this path or it will not
reach a student.

```
frontend/src/pages/Chat.tsx  (single-column layout, no right panel)
  └─ hooks/ai/useWorkflowStream.ts        fetch POST /api/chat/stream, hand-rolled SSE parser
       └─ backend routes/chat.routes.ts          requireAuth (Firebase ID token)
            └─ controllers/chat.controller.ts    quota: usageService.consumeQuota('chatMessages'|'documentsUploaded')
                 └─ services/chat.service.ts     get-or-create session, load history, forward events as SSE
                      └─ core/workflow/WorkflowEngine.ts  executeStream()
                           1  INTENT_DETECTION     progress label only — no classifier runs
                           ·  PODCAST fast path    (mode=podcast) synthetic progress with setTimeout pauses
                           2  CONTEXT_ENRICHMENT   StudentContextService / TeacherContextService
                           ·  AGENTIC branch       ENABLE_AGENTIC_RETRIEVAL && req.agenticRetrieval
                           ·  greeting/onboarding
                           3  MEMORY_RETRIEVAL     FirestoreMemoryProvider (session = list of past queries)
                           4  GRAPH_RETRIEVAL      KnowledgeGraphAgent — only when a notebook is attached
                           5  RAG_RETRIEVAL        RetrievalOrchestrator (canonical PYQ → web → notebook | multi-corpus → KG fusion)
                           ·  CANONICAL_NOT_FOUND  backend emits the "not in verified corpus" notice itself
                           6  AGENT_EXECUTION      TeacherAgent streams a "reasoning scratchpad" → client "Thinking" panel
                           7  VERIFICATION         LLM claim check — only when a notebook is attached
                           8  ASSET_GENERATION     progress label only — nothing is generated
                           9  (format)             ResponseFormatter: second LLM pass, streamed as the answer
                          10  ANALYTICS            Firestore telemetry + cost records
                          11  MEMORY_UPDATE        + follow-up suggestions (gemini-2.5-flash-lite)
                           ·  done                 data.assets is always []
```

SSE wire format (from `chat.service.ts`): `data: {type, …}` for `progress{stage,message}`,
`chunk{content}`, `reasoning{content}`, `citation{citation}`, `warning{message}`,
`suggestions{suggestions}`, `done{data}`, then `data: [DONE]`.

---

## 2. Summary table

| # | Component | Status | One line |
|---|---|---|---|
| 1 | Authentication (Firebase ID token, `requireAuth`) | WORKING | Identity comes from the verified token on every chat route |
| 2 | Chat session persistence | **BROKEN (security)** | `getOrCreateSession` never checks the session owner — see §4.1 |
| 3 | Chat SSE streaming | PARTIAL | Works; drops mid-stream errors and `detail` progress, ignores client disconnect |
| 4 | WorkflowEngine (deterministic pipeline) | WORKING | Carries dead code (`processEducationalQuery`) and an unused `VerificationAgent` import |
| 5 | RetrievalOrchestrator (RAG) | WORKING | Canonical PYQ lookup, notebook (ownership-checked), curriculum, reference books, syllabus, PYQ, KG fusion |
| 6 | Canonical PYQ retrieval + grounding states | WORKING | Exact papers from Firestore by `canonicalPaperId`; backend states absence |
| 7 | Web search (Tavily) | PARTIAL | Runs when the query plan asks; results reach the prompt but **no citation event** — provenance is lost in the UI |
| 8 | Reranking (Cohere) | WORKING (notebook path) | Registered in DI; spans recorded; not re-verified live in this audit |
| 9 | Citations | WORKING | `citation` events → `AssistantReply` / `OfficialSourceCarousel` |
| 10 | Knowledge graph | PARTIAL | Real data (NCERT C11 Physics: 2,162 nodes / 8,019 edges) but **only read when a notebook is attached** |
| 11 | Syllabus graph / exam master | WORKING (via tools) | `examMasterService.getCurrentSyllabus`, `syllabusGraph.service` |
| 12 | Tool calling (Gemini function calling) | DISCONNECTED (committed `34e728a5`, 22 Sep) | 8 retrieval tools + bounded loop are now in `main`; still unreachable in practice — the flag is off by default and the UI never sends `agenticRetrieval` |
| 13 | MCP server | WORKING locally (committed `34e728a5`, 22 Sep) | `scripts/mcp/server.ts` exposes the same 8 retrieval tools to external clients |
| 14 | "Agents" (TeacherAgent, ResponseFormatter, KnowledgeGraphAgent) | WORKING | They are pipeline stages, not autonomous agents |
| 15 | VerificationAgent | DISCONNECTED | Imported by WorkflowEngine, never instantiated |
| 16 | AICoachAgent / aiCoach.service | MOCKED + DISCONNECTED | Hard-coded strings / "85"; service has no importers |
| 17 | AIProviderFactory (multi-provider fallback) | MOCKED + DISCONNECTED | `setTimeout` fakes; no importers |
| 18 | Model routing (ModelRouter / ModelOptimizer) | DISCONNECTED | Behind `ENABLE_INTELLIGENCE_MODEL` / `ENABLE_MODEL_OPT` (off); not called by chat |
| 19 | Intelligence layer (intent, complexity, Bloom, hybrid classifier) | DISCONNECTED (from chat) | `IntelligenceService.plan` is called only by `PodcastPlanner` |
| 20 | GenerationOrchestrator | DISCONNECTED | Only referenced in comments; chat uses TeacherAgent + ResponseFormatter |
| 21 | Semantic cache | DISCONNECTED | `ENABLE_SEMANTIC_CACHE` off; not on the chat path |
| 22 | Prompt library / dynamic prompt | DISCONNECTED | `PromptLibrary`/`PromptBuilder` behind `ENABLE_DYNAMIC_PROMPT` (off) |
| 23 | Feature flags | WORKING | ~25 env flags in `config/featureFlags.ts`; frontend has one (`aiWorkspace`) |
| 24 | Event bus | WORKING | `core/events/EventBus.ts` used by quizzes, goals, podcasts, DMs; a second 8-line `core/workflow/EventBus.ts` serves only the dead AI-coach service |
| 25 | Background jobs | WORKING (with a cost constraint) | BullMQ on Redis (`REDIS_URL`); Upstash is at its request ceiling, so polling workers spend scarce quota |
| 26 | Student context | WORKING | `StudentContextService.aggregateContext` — loaded wholesale per turn |
| 27 | Memory | PARTIAL | Session memory is a list of past queries; mastery engine flag off |
| 28 | Learning assets (ingestion-time) | WORKING | 12 asset types per chapter, generated at ingestion; regenerate endpoint exists |
| 29 | Learning assets from chat | MISSING | Stage 8 is a label; `done.data.assets` always empty |
| 30 | Test generation (QuestionMixer + TestBlueprint) | PARTIAL (**uncommitted WIP**) | Real blueprint/mixer/dedupe/validation wired to `/quiz/generate`, but the mixer, blueprint and types files are untracked and not deployed; not exercised end to end here |
| 31 | Study planner | PARTIAL | `PlannerAgent` asks an LLM for raw JSON with no schema validation |
| 32 | Morning briefing | PARTIAL | Route + agent + hook exist; output not verified in this audit |
| 33 | Conversational planner / AI Workspace page | WORKING (podcast only) | `/planning` + `/workspace` plan **podcasts**; page behind `VITE_USE_AI_WORKSPACE` (off) |
| 34 | Voice (Gemini Live) | WORKING | Has its own tool declarations (`voiceTools.ts`) |
| 35 | Artifact system | MISSING | No generic artifact entity; `LearningAsset` is notebook-scoped |
| 36 | Server-side PDF generation | MISSING | `pdf-lib` used only by the book library; no math layout |
| 37 | Client-side PDF export | WORKING | `@react-pdf/renderer` `StudyGuidePDF` from the Notebooks page |
| 38 | PDF viewing | WORKING (reader) | `pdfjs-dist` in `ChapterReader` |
| 39 | Right-side workspace in Chat | MISSING | `Chat.tsx` is single-column; `Notebooks.tsx` already has a 3-pane layout with a right panel |
| 40 | Chat / Agent mode switch | MISSING | — |
| 41 | Agent runtime, plan, state, run persistence | MISSING | — |
| 42 | Cancellation | PARTIAL | Client aborts the fetch; the server keeps generating (no `close` handling) |
| 43 | Entitlements / quotas | WORKING | `PLAN_LIMITS` + `usageService.consumeQuota`; no agent meters |
| 44 | Telemetry / cost | WORKING | Per-request Firestore telemetry + cost records; no per-step traces |
| 45 | Evaluation harness | PARTIAL | 6-case grounding suite + isolation tests as scripts; 171 Jest suites (1,747 tests) in the backend, of which 56 fail on `main` before any agent work: 12 with real test failures (24 tests) and 44 that never run (33 TypeScript compile errors, 9 ESM-only dependencies such as `uuid`, 2 other). No agent eval harness |
| 46 | Podcast "reasoning" progress | MOCKED | Stage events emitted on timers while no such work runs |
| 47 | Private reasoning shown to students | Design conflict | TeacherAgent's scratchpad streams to the client as "Thinking" (see §4.5) |

---

## 3. Component detail

Each entry: implementation · status · reusable? · missing integration · agentic relevance ·
recommended change · files · dependencies · risk · complexity (S/M/L/XL).

### 3.1 WorkflowEngine
- **Implementation:** 11-stage async generator; two early-return branches (PODCAST, AGENTIC) already
  prove the "strategy branch" pattern Agent Mode needs.
- **Status:** WORKING. `processEducationalQuery` (a second, older pipeline) has no callers;
  `VerificationAgent` is imported but never used.
- **Reusable:** Yes — the branch pattern, telemetry helpers (`deriveGenCost`, `persistTelemetry`),
  context loading.
- **Missing integration:** no intent/goal router; Stage 1 is a label.
- **Agentic relevance:** very high — the Agent Mode entry point belongs here as a third strategy branch.
- **Recommended change:** add a goal router + `AGENT` strategy that *creates an AgentRun and returns
  its id*; never run a long agent inside this generator. Delete the dead pipeline later (separately).
- **Files:** `backend-firestore/src/core/workflow/WorkflowEngine.ts`, `core/workflow/types.ts`
- **Dependencies:** StudentContextService, RetrievalOrchestrator, providers.
- **Risk:** regressions in the only chat path. Mitigate with flag-gated branch + existing grounding suite.
- **Complexity:** M.

### 3.2 RetrievalOrchestrator + canonical PYQ grounding
- **Implementation:** `parsePyqQuery` → canonical lookup (Firestore, ordered) → optional web →
  ownership-checked notebook search **or** parallel curriculum + reference-books + official-syllabus +
  official-PYQ search → KG fusion → `groundingState` + `RetrievalTrace`.
- **Status:** WORKING.
- **Reusable:** Yes — it becomes the implementation behind several knowledge tools.
- **Missing integration:** no exam/subject/chapter/syllabusNode/difficulty/year filter surface for an
  agent (filters are inferred from the query text); returns a context *string* plus citations rather
  than typed chunks.
- **Agentic relevance:** very high.
- **Recommended change:** expose a typed `retrieveEducationalContext(filters)` wrapper returning
  chunks + sources + scores + authority, without changing the orchestrator's chat behaviour.
- **Files:** `core/workflow/services/RetrievalOrchestrator.ts`, `services/rag/retrieval.service.ts`,
  `services/rag/referenceBooks.service.ts`, `services/pyq/*`
- **Risk:** the fabrication failure this code was built to stop. Tools must keep the
  "backend states absence" rule and the exam-filter requirement.
- **Complexity:** M.

### 3.3 Tool calling (retrievalTools + AgenticRetrievalOrchestrator)
- **Implementation:** 8 tools with Gemini declarations **and** zod shapes (`resolve_exam_id`,
  `lookup_canonical_pyq`, `search_pyq`, `search_curriculum`, `search_reference_books`,
  `search_official_syllabus`, `get_exam_syllabus`, `get_exam_pattern_analytics`);
  `GeminiProvider.generateWithTools` bounded loop (max 5); caller identity injected from context,
  never from model arguments; unknown tool names refused.
- **Status:** DISCONNECTED from students (flag off; `Chat.tsx` never sends `agenticRetrieval`).
  Reachable externally via the MCP script.
- **Reusable:** Yes — this is the seed of the ToolRegistry. The safety conventions are the right ones.
- **Missing integration:** no registry metadata (category, permissions, cost class, timeout, retry,
  idempotency, approval), no output schemas, no per-call telemetry.
- **Recommended change:** lift these into `ToolRegistry` definitions; keep `executeRetrievalTool` as
  the implementation.
- **Files:** `core/tools/retrievalTools.ts`, `core/workflow/services/AgenticRetrievalOrchestrator.ts`,
  `services/ai/gemini.provider.ts`, `scripts/mcp/server.ts`
- **Complexity:** M.

### 3.4 Knowledge graph
- **Implementation:** per-notebook `kg_nodes` / `kg_edges` subcollections written at ingestion
  (two-layer linker); `graphRetrievalService.getGraphContext(notebookId, query)` does zero-LLM
  concept match + neighbourhood expansion (PREREQUISITE_OF, PART_OF, OPPOSITE_OF, RELATED_TO), cached
  10 minutes.
- **Data (probed):** `ncert-c11-physics` holds 2,162 nodes / 8,019 edges; `ncert-c12-physics`
  2,746 / 15,945; `ncert-c9-physics` 492 / 1,154.
- **Status:** PARTIAL — reaches a student **only** when a notebook is attached. General chat and the
  whole shared curriculum never touch the curriculum graphs, so "KG context inside normal chat" is
  still missing. (The old audit's claim is confirmed.)
- **Recommended change:** a `retrieveKnowledgeGraph` tool that resolves the curriculum notebook for
  the chapter first, then calls the existing service.
- **Files:** `services/rag/graphRetrieval.service.ts`, `core/agents/KnowledgeGraphAgent.ts`,
  `repositories/notebook.repository.ts`
- **Complexity:** S–M.

### 3.5 Shared NCERT curriculum (data finding)
- 68 notebooks owned by `ncert-curriculum`. Class 11 Physics has 13 chapter PDFs, all `READY`.
- **Chapter titles carry only part and number** ("NCERT Class 11 Physics (Part 1) - Chapter 4.pdf").
  Nothing maps "Laws of Motion" to that file, so an agent cannot resolve a chapter by name today.
  Part 1 Chapter 1 is absent from the notebook.
- 163 assets in that notebook: FLASHCARDS 14, QUIZ 14, SUMMARY 14, KEY_FORMULAE 16,
  REVISION_NOTES 11, COMMON_MISTAKES 15, EXAM_TIPS 16, EXAM_QUESTIONS 13, LEARNING_OBJECTIVES 16,
  HIGH_YIELD_FACTS 16, DOCUMENTARY_ARTICLE 15, YOUTUBE_LINKS 3.
- The 16 KEY_FORMULAE assets hold 8–56 `{formula, meaning}` items each. They are **LLM-extracted at
  ingestion and not independently verified**. `sourceDocIds` came back empty in a projection query,
  so the asset→chapter link must be re-checked before relying on it.
- **Implication for the flagship workflow:** it needs a chapter resolver (by retrieval majority vote
  or a small curated chapter index) and a verification step that checks each formula against the
  chapter's own text. The raw material is there.

### 3.6 Learning assets
- **Implementation:** `assetSpecs.ts` (zod-validated specs), generation in `source.service.ts` /
  `notebook.service.ts` at ingestion; CRUD, duplicate, regenerate and podcast endpoints in
  `routes/assets.routes.ts` (all behind `requireNotebookAccess`); viewers in
  `frontend/src/components/assets/*`.
- **Status:** WORKING for notebooks. No caller from chat (MISSING there).
- **Recommended change:** wrap per-type generation as tools that write to the new artifact system;
  reuse specs and zod validators. Keep notebook assets as they are.
- **Complexity:** M.

### 3.7 Test generation
- **Implementation:** `testBlueprint.service.ts` (distributions tagged OFFICIAL / OBSERVED / INFERRED
  / UNKNOWN), `questionMixer.service.ts` (canonical + pattern + reference candidates, ranking, exact
  and shingle-Jaccard near-duplicate removal, gap-filling generation, validation, trace),
  `quizGenerator.service.ts`, `resultAnalysis.service.ts`, weak-areas route.
- **Status:** PARTIAL — the old audit said QuestionMixer and blueprints were missing; they now exist
  and are wired to `/quiz/generate`. Not exercised end to end here, and several of these files carry
  **uncommitted in-flight edits**.
- **Recommended change:** wrap as `generateQuestionSet` / `generateMockTest` tools. No new test engine.
- **Complexity:** S–M (wrapping), after the in-flight work lands.

### 3.8 Streaming and client handling
- **Defects found:**
  1. Mid-stream server errors are written as `{error: …}` **without** `type`, and
     `useWorkflowStream` only handles `type === 'error'`, so the error is silently dropped.
  2. `chat.service` forwards only `type/stage/message` for progress; the `detail: true` flag the
     engine sets is lost.
  3. No `req/res 'close'` handling: a cancelled request keeps generating and spending tokens.
- **Complexity:** S each.

### 3.9 Background execution
- BullMQ `Queue`/`Worker` on `REDIS_URL`; `DISABLE_WORKERS=true` short-circuits. Upstash is at its
  request ceiling and every polling worker spends it; production runs one API instance, and two
  instances with `REDIS_URL` duplicate events.
- **Recommendation for agent runs:** persist run state in Firestore and execute in-process on the
  single API instance, with a lease/heartbeat so an interrupted run is marked resumable. Keep the
  interface queue-agnostic so BullMQ (or Cloud Tasks) can replace the executor later.

### 3.10 Entitlements
- `PLAN_LIMITS` (free / pro) and `usageService.consumeQuota` meter `chatMessages`, `voiceSeconds`,
  `documentsUploaded`, `podcastsGenerated`, `mockTestsGenerated`. Agent Mode must add meters here
  (agent runs, artifact generations) rather than build a second mechanism.

### 3.11 Frontend surfaces
- `Chat.tsx` (1,803 lines): single column; `AssistantReply` renders reasoning, citations and sources.
- `Notebooks.tsx`: left sources (280px) · centre "Sadhya AI Studio" (assets) · right panel (320px,
  `CitationViewerPanel`). This is the layout precedent for the agent workspace.
- `AIWorkspace.tsx` + `components/ai-workspace/*`: podcast planning conversation, flag-gated off.
- Existing renderers: `AssetViewer`, `MindMapViewer`, flashcards, quiz and test engine
  (`TestEngine.tsx`, `QuizAttempt.tsx`), PDF viewing via `pdfjs-dist`, PDF export via
  `@react-pdf/renderer`.
- `LearningPane.tsx` has no importers.

---

## 4. Defects found (outside the agentic scope, but relevant)

### 4.1 Chat session ownership is not checked (security, BROKEN)
`ChatRepository.getOrCreateSession(sessionId, userId, …)` returns any existing session regardless
of its `userId`. `processChatStream` then loads that session's full history into the model context
and appends the caller's message to it. A caller who obtains another user's `sessionId` can write
into their conversation and have the model read it. `getSessionHistory` checks ownership; the
write/stream path does not. **Fix first in Phase 1** (reject when `session.userId !== userId`).

### 4.2 Web results are uncited
Web search results are concatenated into the prompt, but no `citation` events are emitted, so the
student cannot see which statements came from the web. The agent brief requires URL, title, domain,
retrieval time and excerpt for every external source.

### 4.3 Mid-stream errors disappear in the UI — §3.8.1.
### 4.4 Cancelled requests keep spending — §3.8.3.

### 4.5 Private reasoning is streamed to students
For conversational modes, TeacherAgent is prompted to write a *private reasoning scratchpad*, and
the engine streams it to the client as "Thinking". The Agent Mode brief forbids exposing hidden
reasoning. Agent Mode will show step labels only; whether chat keeps its "Thinking" panel is a
product decision for the owner.

### 4.6 Simulated progress
The PODCAST branch emits graph/RAG/memory progress events on timers while none of that work runs.
Agent Mode events must correspond to real tool calls.

---

## 5. Reconciliation with the earlier audit

| Earlier claim | Verdict now | Evidence |
|---|---|---|
| Auth, notebook CRUD, source upload, OCR/chunk/embed, RAG, reranking, citations, SSE, WorkflowEngine, telemetry — working | **Confirmed**, with the SSE defects in §3.8 and the session defect in §4.1 | §1, §3 |
| KG partial | **Confirmed** — real data, notebook-only | §3.4 |
| Planner partial | **Confirmed** — unvalidated LLM JSON | `PlannerAgent.ts` |
| Multi-agent routing partial | **Worse than stated** — the factory is a mock with no importers | `AIProviderFactory.ts` |
| Verification partial | **Confirmed** — notebook-only; `VerificationAgent` unused | §2 #15 |
| KG context missing from normal chat | **Confirmed** | §3.4 |
| No real learning-asset caller | **Confirmed for chat**; ingestion generates 12 types | §3.6 |
| AI Coach / EventBus disconnected | **Coach confirmed** (mock, no importers); the main EventBus is live | §2 #16, #24 |
| Feature flags missing | **Incorrect** — ~25 env flags exist | `config/featureFlags.ts` |
| Prompt experiments missing | **Partially incorrect** — the library exists, disconnected | §2 #22 |
| No true multi-provider routing | **Confirmed** — routers exist but are off and not called | §2 #18 |
| QuestionMixer / declarative blueprint missing | **Outdated** — both exist and are wired | §3.7 |
| Distinct mock-test blueprint missing | **Outdated** — the blueprint resolver handles full mocks | `testBlueprint.service.ts` |
| Curriculum-driven behaviour partial | **Confirmed** — no chapter-name index | §3.5 |
| No LLM tool calling (memory note, 14 Sep) | **Outdated** — 8 tools + bounded loop + MCP exist, disconnected | §3.3 |

---

## 6. Working tree caution

**Correction added at the start of Phase 1, updated 23 Sep 2026.** Several capabilities credited
above existed only as uncommitted work when this audit was written. Their status now:

- **Committed and pushed** as `34e728a5` (22 Sep): `core/tools/retrievalTools.ts`,
  `core/workflow/services/AgenticRetrievalOrchestrator.ts`, `scripts/mcp/`, the agentic flag in
  `config/featureFlags.ts`, `generateWithTools` in `gemini.provider.ts`, the AGENTIC branch in
  `WorkflowEngine.ts` and its request plumbing. Being in `main` is not the same as being live:
  whether the Oracle VM has been redeployed since is a separate step, and the agentic path stays
  off by default regardless.
- **Still untracked** (not in `HEAD`, not deployed): `services/tests/questionMixer.service.ts`,
  `services/tests/testBlueprint.service.ts`, `types/questionMixer.types.ts` — the test-generation
  work behind row 30, which Phase 6 wraps.

Agent Mode builds on the committed retrieval layer (Phase 1 wraps those 8 tools through
`agents/tools/adapters/retrievalTools.adapter.ts`); the test-generation files must be committed
before Phase 6 lands on them.

`git status` also shows uncommitted edits in files Agent Mode will touch or wrap, including
`services/tests/quizGenerator.service.ts`, `services/tests/quizAttempts.service.ts`,
`controllers/quiz.controller.ts`, `routes/quiz.routes.ts`, `routes/exam.routes.ts`,
`services/exam/examMaster.service.ts`, `services/rag/referenceBooks.service.ts`, and frontend test
components. Agent work must not overwrite them; wrap these services through their public methods and
land after the in-flight changes are committed.
