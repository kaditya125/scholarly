# Sadhya Agentic AI — Gap Analysis (Phase 0)

Companion to [current-state-audit.md](current-state-audit.md). For each capability in the Agent Mode
brief: what exists, what is missing, how big the gap is, and which phase closes it.
Gap size: **S** ≈ under a day, **M** ≈ 1–3 days, **L** ≈ 3–7 days, **XL** ≈ more than a week.

## Summary

Sadhya already has most of the *ingredients* an agent needs: grounded retrieval with honest absence
handling, eight typed retrieval tools, a bounded tool-calling loop, a real test blueprint and question
mixer, twelve per-chapter learning-asset generators with zod validation, a live curriculum knowledge
graph, entitlements and telemetry. What it lacks is the *runtime* that turns a goal into a validated
plan of real tool calls, persists that run, and produces artifacts a student can open. The largest
gaps are the agent runtime, the artifact and PDF pipeline, and the workspace UI. None of them needs
a new AI architecture; each wraps something that already works.

## Capability-by-capability

| Area (brief §) | What exists | Gap | Size | Phase |
|---|---|---|---|---|
| Goal / intent routing (§19, §53) | Stage 1 label; `pyqQueryParser` (deterministic); disconnected `HybridIntentClassifier` | A cheap router that picks CHAT vs AGENT with user override; deterministic rules first, flash-lite for the ambiguous tail | M | 1 |
| Agent runtime loop (§4) | Bounded tool loop inside `generateWithTools` (model-driven, max 5) | Backend-owned UNDERSTAND→PLAN→EXECUTE→OBSERVE→VERIFY→COMPLETE loop where every action is a registered tool call | L | 1 |
| Execution state + persistence (§5, §31) | None | `agent_runs/{runId}` with steps, tool calls, observations, artifacts, errors, cost; lease/heartbeat so an interrupted run is resumable | M | 1 |
| Declarative plans (§6) | Retrieval `QueryPlan`; blueprint for tests | Typed `AgentPlan`/`AgentStep` validated against the tool registry (allowlist, schemas, DAG, budget) before execution | M | 1 |
| Tool registry (§7) | `RETRIEVAL_TOOL_SPECS` (name, description, zod shape) | Category, permissions, cost class, timeout, retry, idempotency, approval, output schema, telemetry | M | 1 |
| Knowledge tools (§8) | 8 retrieval tools; KG service (notebook-scoped) | Typed `retrieveEducationalContext` with filters; `retrieveKnowledgeGraph` over curriculum notebooks; chapter resolver | M | 2 |
| Web research tool (§9, §26) | Tavily search, uncited | Structured provenance (URL, title, domain, time, excerpt); routing policy; separate labelling from verified corpus | S | 2 |
| Document tools (§10) | Ingestion pipeline, notebook retrieval with ownership checks, reader | Read/search/summarise/extract-structure/tables/formulas over *one* document as tools | M | 2 |
| Learning-asset tools (§11) | 12 ingestion-time specs + regenerate | On-demand generation into artifacts; reuse specs and validators | M | 2 / 6 |
| Test tools (§12) | TestBlueprint, QuestionMixer, dedupe, validation, result analysis | Wrap as tools; add syllabus-coverage and answer re-check steps where missing | S–M | 6 |
| Artifact system (§14, §46) | Notebook-scoped `LearningAsset` | Generic owner-scoped `artifacts` collection with versions, storage, preview/download URLs, lineage to runs | M | 3 |
| PDF service (§28) | Client `@react-pdf/renderer`; server `pdf-lib` (book library only) | Server-side renderer with sections, tables, formula blocks, page numbers, header/footer, citations, branding | M–L | 3 |
| Artifact verification (§29, §36) | QuestionMixer validation; LLM claim check (notebook only) | Deterministic checks per artifact type (formula source match, units, duplicates, chapter alignment) + bounded revise loop | M | 5 |
| Agent events + SSE (§32, §33) | Chat SSE protocol | Typed `agent.*` events persisted per run; resumable SSE stream by `runId`; chat events untouched | M | 1 |
| Cancellation (§34) | Client abort only | `cancelAgentRun(runId)`; tools check a cancel token; server honours client disconnect for chat too | S | 1 |
| Retries (§35) | `withRetry`, `cockatiel`, `callStructuredLLM` | Per-tool policy with failure classification and caps | S | 1 |
| Cost control (§37) | Per-request cost telemetry | Per-run budget (steps, tool calls, tokens, time, USD) enforced by the runtime; model policy by step type | S–M | 1 |
| Observability (§38) | Firestore telemetry + cost records | Per-step trace (tool, model, latency, tokens, cost, retries, verification) without storing reasoning | S–M | 1 / 8 |
| Memory (§22, §23) | Session query list; StudentContext loaded wholesale | Selective `StudentContextService` slices for planning; task memory = run state | M | 7 |
| KG operational (§25) | Notebook-only graph fusion | KG + vector + student state fusion for curriculum chapters | M | 2 / 7 |
| Source authority (§52) | Authority scores on citations (1.5 syllabus/NCERT, 1.4 PYQ, 1.1 reference, 0.8 notebook) | Formalise as an explicit provenance enum carried by every tool result | S | 2 |
| Workspace UI (§15) | Right panel precedent in `Notebooks.tsx`; viewers for assets, PDF, quiz | Right workspace in Chat with typed renderers and actions | L | 4 |
| Progress UI (§16, §17) | `ReasoningTimeline` (stage rows) | Step list driven by real `agent.*` events; no reasoning text | M | 4 |
| Mode switch (§18) | None | `[ Chat ] [ Agent ]` in the composer + auto-suggestion | S | 4 |
| Flagship formula chart (§13) | Curriculum chapters, KEY_FORMULAE assets, KG, vectors | Chapter resolver, formula verification, PDF template, workspace preview | L | 5 |
| Learning agents (§20) | Planner (unvalidated JSON), quiz/mock generation, weak areas, briefing | Workflow templates wrapping each; validated outputs as artifacts | L | 6 |
| Personal learning agent (§49, §48) | Pieces above | Multi-step "prepare me for X" combining all tools | XL | 7 |
| Evals (§39, §40) | 6-case grounding suite, isolation tests, 171 Jest suites (56 already failing, 44 of them unable to load) | Agent eval harness + the five golden cases | M | 8 |
| Security (§43) | Token identity; notebook ownership check in retrieval; tool identity injected | **Chat session ownership fix**; ownership checks inside every new tool; artifacts owner-scoped | S (fix) + per-tool | 1 |
| Entitlements (§44) | `PLAN_LIMITS` + `consumeQuota` | Meters for agent runs and artifact generations in the same system | S | 1 |
| Feature flags (§55) | Env flag module | Add the six `AGENT_*` flags, default off; expose to the frontend via the existing capabilities path | S | 1 |

## Dependencies and ordering constraints

1. **Session ownership fix before anything else.** Agent runs will reference sessions; the hole
   should not be inherited.
2. **Tool registry before any workflow.** Workflows must be unable to call anything unregistered.
3. **Artifact store before the PDF service**, and the PDF service before the formula chart.
4. **Chapter resolution before the flagship.** Curriculum titles carry only chapter numbers.
5. **In-flight test-generation edits must land first** (see the audit's working-tree caution) before
   Phase 6 wraps those services.

## External constraints

- **Model spend.** The GCP free credit is exhausted, so Vertex calls now bill the card, and AWS
  Bedrock is blocked pending account verification. Agent runs multiply LLM calls per request;
  per-run budgets and a cheap-model policy are requirements, not refinements.
- **Redis quota.** Upstash is at its request ceiling, so a BullMQ-polling agent queue would compete
  with notifications and media jobs. Hence the Firestore-backed in-process executor in the architecture.
- **Single production VM** (Oracle A1, 2 OCPU / 12 GB). Server-side PDF rendering has to be light;
  no headless Chromium.
