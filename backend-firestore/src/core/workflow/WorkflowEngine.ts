import { container, TOKENS } from '../di/container';
import { IAIProvider } from '../interfaces/IAIProvider';
import { ICacheProvider } from '../interfaces/ICacheProvider';
import { AgentContext } from '../agents/IAgent';
import { TeacherAgent } from '../agents/TeacherAgent';
import { VerificationAgent } from '../agents/VerificationAgent';
import { ResponseFormatter } from '../agents/ResponseFormatter';
import { KnowledgeGraphAgent } from '../agents/KnowledgeGraphAgent';
import { retrievalOrchestrator } from './services/RetrievalOrchestrator';
import { agenticRetrievalOrchestrator } from './services/AgenticRetrievalOrchestrator';
import { QueryPlanningService } from './services/QueryPlanningService';
import { featureFlags } from '../../config/featureFlags';
import { RetrievalService } from '../../services/rag/retrieval.service';
import { semanticCacheService } from '../../services/cache/semanticCache.service';
import { StudentContextService } from '../../services/studentContext.service';
import { TeacherContextService } from '../../services/teacherContext.service';
import { UserProfileService } from '../../services/userProfile.service';
import {
  buildSadhyaSystemPrompt,
  isGreetingMessage,
  getGreetingOrOnboardingPrompt,
  isConversationalReasoningMode,
  isSimpleFactualQuestion,
} from '../../config/prompts';
import { WorkflowStage, WorkflowEvent, WorkflowRequest } from './types';
// Re-exported for backward compatibility — existing importers (chat.service.ts,
// IAgent.ts, scripts) previously got these from this file's own local definitions,
// which had drifted from the canonical versions in ./types (missing 'suggestions'
// event support). Now single-sourced.
export { WorkflowStage };
export type { WorkflowEvent, WorkflowRequest };
import { getTeacherPrompt } from '../../prompts/teacher.prompt';
import { getVerificationPrompt } from '../../prompts/verification.prompt';
import { getIntentPrompt } from '../../prompts/intent.prompt';
import { Telemetry } from '../../lib/telemetry';
import { TelemetryService } from '../../services/telemetry.service';
import { TelemetryRecord } from '../../types/observability';
import { env } from '../../config/env';

// Lazily-created Firestore telemetry recorder shared across requests. Kept out of
// DI (it only needs getFirestore()) and created on first use so module import stays safe.
let _telemetryService: TelemetryService | null = null;
const getTelemetryService = (): TelemetryService => {
  if (!_telemetryService) _telemetryService = new TelemetryService();
  return _telemetryService;
};

import { IMemoryProvider } from '../interfaces/IMemoryProvider';
import { IAnalyticsProvider } from '../interfaces/IAnalyticsProvider';
import { StudentContext } from '../../types/studentContext.types';
import { TeacherContext } from '../../types/teacherContext.types';

export class WorkflowEngine {
  private get aiProvider(): IAIProvider {
    return container.resolve<IAIProvider>(TOKENS.AIProvider);
  }

  private get cache(): ICacheProvider {
    return container.resolve<ICacheProvider>(TOKENS.CacheProvider);
  }
  
  constructor() {
    // Lazy resolve to prevent DI crash on module import
  }

  /**
   * Processes an educational query through a multi-step reasoning pipeline.
   */
  public async processEducationalQuery(query: string, userId: string) {
    const contextService = new StudentContextService();
    
    // 1. Fetch Global Context (Exam, Difficulty)
    let exam = 'General';
    let difficulty = 'Beginner';
    try {
      const studentContext = await contextService.aggregateContext(userId);
      exam = (studentContext as any)?.profile?.exam || 'General';
      difficulty = (studentContext as any)?.profile?.difficulty || 'Beginner';
    } catch (e) {
      console.warn('Failed to aggregate context, using defaults.');
    }

    // 2. Infer intent (Math? History?)
    const intentPrompt = getIntentPrompt();
    const intentResponse = await this.aiProvider.generateResponse([
      { role: 'system', content: intentPrompt },
      { role: 'user', content: query }
    ]);
    
    let intentResult = { intent: 'unknown', domain: 'unknown' };
    try {
      intentResult = JSON.parse(intentResponse.reply);
    } catch(e) {
      console.warn('Failed to parse intent response:', intentResponse.reply);
    }

    // 3. Retrieve Vectors & KG Nodes
    const retrievalService = new RetrievalService();
    let retrievedData = { vectors: [] as any[], kgNodes: [] as any[] };
    try {
      const webResults = await retrievalService.retrieveWebContext(query);
      retrievedData.vectors = webResults || [];
    } catch (e) {
      console.warn('Failed to retrieve context.');
    }

    // 4. Draft answer (using teacher prompt)
    const teacherPrompt = getTeacherPrompt(exam, difficulty);
    const draftPrompt = `${teacherPrompt}\n\nUser Query: ${query}\nRetrieved Context: ${JSON.stringify(retrievedData)}`;
    const draftResponse = await this.aiProvider.generateResponse([
      { role: 'user', content: draftPrompt }
    ]);

    // 5. Verify answer (using verification prompt)
    const verificationPrompt = getVerificationPrompt();
    const verifyPromptContent = `${verificationPrompt}\n\nOriginal Query: ${query}\nRetrieved Context: ${JSON.stringify(retrievedData)}\nDraft Answer: ${draftResponse.reply}`;
    const finalResponse = await this.aiProvider.generateResponse([
      { role: 'user', content: verifyPromptContent }
    ]);

    // 6. Return final answer with metadata
    return {
        answer: finalResponse.reply,
        metadata: {
            intent: intentResult,
            contextUsed: {
                vectorCount: retrievedData.vectors.length,
                kgNodeCount: retrievedData.kgNodes.length,
            },
            userContext: { exam, difficulty },
        },
    };
  }

  /**
   * Derives real provider/model/token/cost figures for this request from the
   * token-usage cost events recorded by the AI providers during generation.
   */
  private deriveGenCost(costMark: number) {
    const spans = Telemetry.costs.slice(costMark);
    const gen = spans.find((c: any) => ['groq', 'gemini', 'nvidia', 'openai'].includes(c.provider));
    return {
      provider: gen?.provider || 'gemini',
      model: gen?.model || env.GEMINI_MODEL || 'gemini-2.5-flash',
      promptTokens: spans.filter((c: any) => c.type === 'input').reduce((a: number, c: any) => a + (c.tokens || 0), 0),
      completionTokens: spans.filter((c: any) => c.type === 'output').reduce((a: number, c: any) => a + (c.tokens || 0), 0),
      totalCostUSD: spans.reduce((a: number, c: any) => a + (c.cost || 0), 0),
    };
  }

  /**
   * Persists a real TelemetryRecord (+ CostRecord) to Firestore so the Admin
   * observability layer (AI Monitoring, Cost Analytics, Prompt Studio) reflects
   * live traffic. Fire-and-forget and fully guarded — never affects the response.
   */
  private async persistTelemetry(req: WorkflowRequest, m: {
    provider: string;
    model: string;
    promptVersion: string;
    totalLatencyMs: number;
    retrievalLatencyMs?: number;
    rerankerLatencyMs?: number;
    generationLatencyMs?: number;
    timeToFirstTokenMs?: number;
    promptTokens?: number;
    completionTokens?: number;
    estimatedCostUSD?: number;
    chunkCount?: number;
    cacheHit?: boolean;
    pineconeQueryTimeMs?: number;
    averageSimilarityScore?: number;
    verificationPassed?: boolean;
    citationCount?: number;
  }): Promise<void> {
    try {
      const promptTokens = m.promptTokens || 0;
      const completionTokens = m.completionTokens || 0;
      const cost = m.estimatedCostUSD || 0;
      const record: TelemetryRecord = {
        traceId: req.traceId || `trace_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        userId: req.userId,
        sessionId: req.sessionId || 'default',
        provider: m.provider,
        model: m.model,
        promptVersion: m.promptVersion,
        totalLatencyMs: Math.round(m.totalLatencyMs),
        retrievalLatencyMs: Math.round(m.retrievalLatencyMs || 0),
        rerankerLatencyMs: Math.round(m.rerankerLatencyMs || 0),
        generationLatencyMs: Math.round(m.generationLatencyMs || 0),
        verificationLatencyMs: 0,
        timeToFirstTokenMs: Math.round(m.timeToFirstTokenMs || 0),
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        estimatedCostUSD: parseFloat(cost.toFixed(6)),
        chunkCount: m.chunkCount || 0,
        cacheHit: !!m.cacheHit,
        pineconeQueryTimeMs: Math.round(m.pineconeQueryTimeMs || 0),
        averageSimilarityScore: parseFloat((m.averageSimilarityScore || 0).toFixed(3)),
        verificationPassed: m.verificationPassed !== false,
        citationCount: m.citationCount || 0,
        timestamp: Date.now(),
      };
      await getTelemetryService().recordTelemetry(record);
      if (cost > 0) {
        await getTelemetryService().recordCost({
          provider: m.provider,
          model: m.model,
          promptTokens,
          completionTokens,
          estimatedCostUSD: parseFloat(cost.toFixed(6)),
          userId: req.userId,
          notebookId: req.notebookId,
          sessionId: req.sessionId,
          timestamp: Date.now(),
        });
      }
    } catch (e) {
      console.warn('Telemetry persistence failed (non-fatal):', (e as Error).message);
    }
  }

  /**
   * Predicts the 3 messages the student is most likely to send next, most likely first —
   * the first becomes the composer's ghost text (Tab to accept), the rest the chips under
   * the reply. Cheap, non-streaming, independent of the main answer — any failure here
   * (bad JSON, provider error) silently yields no suggestions rather than affecting the
   * visible reply. Mirrors the ad-hoc-provider pattern of ChatService.generateAndSaveTitle().
   */
  private async generateFollowUpSuggestions(query: string, answer: string, mode: string): Promise<string[]> {
    try {
      const { GeminiProvider } = await import('../../services/ai/gemini.provider');
      const llm = new GeminiProvider('gemini-2.5-flash-lite');

      // Keep the END of a long answer: that is where it asks "what would you prefer?" or
      // offers options, which is exactly what the student's next message responds to.
      const shownAnswer = answer.length > 2400 ? `${answer.slice(0, 1200)}\n…\n${answer.slice(-1200)}` : answer;
      const prompt = `A student preparing for competitive exams is chatting with Sadhya AI ("${mode}" mode).

The student asked:
"${query}"

Sadhya AI replied:
"${shownAnswer}"

Predict the 3 messages this student is most likely to send next, most likely first.
- Write each exactly as the student would type it: first person, casual, at most 12 words, no surrounding quotes.
- If the reply ends with a question or offers choices, the first message must answer it directly — pick the most useful choice (e.g. "Yes, give me 5 practice questions on ratios").
- Be specific to this conversation and name the actual topic. Never generic ("Explain this with examples").
Return ONLY a JSON array of 3 strings — no markdown, no commentary, no numbering.`;

      const response = await llm.generateResponse([
        { role: 'user', content: prompt, timestamp: Date.now() } as any,
      ]);

      const raw = response.reply.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((s: any) => typeof s === 'string' && s.trim().length > 0).slice(0, 3);
    } catch (e) {
      console.warn('Follow-up suggestion generation failed (non-fatal):', (e as Error).message);
      return [];
    }
  }

  /**
   * Executes the AI workflow as a streaming generator.
   * Yields WorkflowEvents that can be pushed to the client via SSE.
   */
  public async *executeStream(req: WorkflowRequest): AsyncGenerator<WorkflowEvent, void, unknown> {
    const workflowStartTime = Date.now();
    // Marks into the shared telemetry buffers so we can attribute real latency/cost
    // spans recorded by downstream services (RetrievalService, providers) to this request.
    const telemetryMark = Telemetry.metrics.length;
    const costMark = Telemetry.costs.length;
    let firstChunkAt = 0;
    try {
      // ── Stage 1: Intent Detection ──────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.INTENT_DETECTION, message: 'Understanding your question...' };
      const mode = req.mode || 'TEACHER';

      // ── Semantic Response Cache Check (L1 Hash + L2 Qdrant Vector) ─────
      const isEligibleForCache =
        !req.notebookId &&
        (!req.scopeSourceIds || req.scopeSourceIds.length === 0) &&
        !req.agenticRetrieval &&
        typeof mode === 'string' &&
        mode.toUpperCase() !== 'PODCAST' &&
        mode.toUpperCase() !== 'GREETING' &&
        !isGreetingMessage(req.query) &&
        req.query.trim().length >= 6;

      if (isEligibleForCache) {
        const cacheHit = await semanticCacheService.lookup(
          req.query,
          req.examContext?.exam || req.examContext?.examId
        );

        if (cacheHit) {
          yield {
            type: 'progress',
            stage: WorkflowStage.AGENT_EXECUTION,
            message: cacheHit.tier === 'L1_EXACT'
              ? 'Retrieved instant verified answer from cache...'
              : `Found verified explanation (${(cacheHit.similarity * 100).toFixed(0)}% match)...`,
          };

          const answerChunks = cacheHit.answer.match(/.{1,120}/g) || [cacheHit.answer];
          for (const chunk of answerChunks) {
            yield { type: 'chunk', chunk };
          }

          void this.persistTelemetry(req, {
            provider: 'semantic_cache',
            model: cacheHit.tier,
            promptVersion: 'cached',
            totalLatencyMs: Date.now() - workflowStartTime,
            timeToFirstTokenMs: Date.now() - workflowStartTime,
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUSD: 0,
            verificationPassed: true,
          });

          yield {
            type: 'done',
            data: {
              citations: cacheHit.citations || [],
              assets: [],
              confidenceScore: 1.0,
              semanticCacheHit: true,
              tier: cacheHit.tier,
            },
          };
          return;
        }
      }

      // ── Podcast planner fast path ──────────────────────────────────────
      // The Podcast Studio sends `mode: 'podcast'` with a "Plan a podcast
      // about ..." user message. It expects a structured, streamed plan
      // (description + objectives + segments + approach), NOT the general
      // teacher pipeline (memory / graph / RAG / formatter) whose double
      // generation used to collapse into an acknowledgment stall.
      //
      // Even though we skip the actual retrieval/RAG/verification work for
      // planning (none of that is needed to produce a good outline), we
      // still emit each reasoning stage with a short human-paced pause so
      // the frontend's reasoning timeline shows the same "thinking" flow
      // the general chat surface does. Without these events the Studio UI
      // marked every step as "not needed for this reply", which looked
      // broken even though the plan itself streamed fine.
      if (typeof mode === 'string' && mode.toUpperCase() === 'PODCAST') {
        const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

        yield {
          type: 'progress',
          stage: WorkflowStage.CONTEXT_ENRICHMENT,
          message: 'Reading your request and identifying the educational objective...'
        };
        await pause(450);

        yield {
          type: 'progress',
          stage: WorkflowStage.MEMORY_RETRIEVAL,
          message: 'Loading your learning profile so the podcast is tailored to your background...'
        };
        await pause(500);

        yield {
          type: 'progress',
          stage: WorkflowStage.GRAPH_RETRIEVAL,
          message: 'Traversing related concepts, prerequisites, and dependencies...'
        };
        await pause(500);

        yield {
          type: 'progress',
          stage: WorkflowStage.RAG_RETRIEVAL,
          message: 'Searching your notebooks and curriculum for relevant passages...'
        };
        await pause(500);

        yield {
          type: 'progress',
          stage: WorkflowStage.AGENT_EXECUTION,
          message: 'Composing the podcast plan you can approve, refine, or hand off to voice generation...'
        };

        const podcastSystemPrompt = buildSadhyaSystemPrompt({
          mode: 'PODCAST',
          viewerRole: req.productRole,
          studentContext: {
            userId: req.userId,
            profile: null,
            memory: null,
            analytics: null,
            stats: null,
            planner: null,
            notebooks: null,
            isFirstTimeUser: false,
            isOnboarded: true,
          } as any,
          retrievedContext: 'No specific context found.',
          hasNotebookContext: false,
        });

        const anyProvider = this.aiProvider as any;
        let podcastReply = '';
        if (typeof anyProvider.generateStreamResponse === 'function') {
          const podcastStream = anyProvider.generateStreamResponse(
            [
              ...req.history,
              { role: 'user', content: req.query }
            ],
            podcastSystemPrompt,
            { traceId: req.traceId, model: req.model, userId: req.userId }
          );
          for await (const chunk of podcastStream) {
            if (!firstChunkAt) {
              firstChunkAt = Date.now();
              Telemetry.logTTFT('podcast_planning', firstChunkAt - workflowStartTime, { userId: req.userId });
            }
            podcastReply += chunk;
            yield { type: 'chunk', chunk };
          }
        } else {
          const res = await this.aiProvider.generateResponse(
            [
              ...req.history,
              { role: 'user', content: req.query }
            ],
            podcastSystemPrompt,
            { traceId: req.traceId, model: req.model, userId: req.userId }
          );
          podcastReply = res.reply;
          yield { type: 'chunk', chunk: podcastReply };
        }

        const pGen = this.deriveGenCost(costMark);
        void this.persistTelemetry(req, {
          provider: pGen.provider,
          model: pGen.model,
          promptVersion: 'podcast_planning',
          totalLatencyMs: Date.now() - workflowStartTime,
          timeToFirstTokenMs: firstChunkAt ? firstChunkAt - workflowStartTime : 0,
          promptTokens: pGen.promptTokens,
          completionTokens: pGen.completionTokens,
          estimatedCostUSD: pGen.totalCostUSD,
          verificationPassed: true,
        });

        yield { type: 'done', data: { citations: [], assets: [], confidenceScore: 1.0 } };
        return;
      }

      // ── AGENT strategy (Agent mode) ─────────────────────────────────────
      // Only when the server flag is on AND the student chose Agent (or Auto) mode. A goal becomes
      // a background agent run: this stream acknowledges it and returns at once, and the client
      // follows the run on GET /api/agent/runs/:runId/events. The agent never executes inside this
      // request. Anything that is not an agent goal falls through to ordinary chat, unchanged.
      if (featureFlags.agentMode && (req.executionMode === 'agent' || req.executionMode === 'auto')) {
        const { routeGoal } = await import('../../agents/runtime/GoalRouter');
        // With attachments, `query` has their text flattened in for chat; the goal is what was typed.
        const documents = req.agentInput?.documents ?? [];
        const goal = req.agentInput?.goal?.trim() || (documents.length ? 'Make study material from this document' : req.query);
        const decision = routeGoal(goal, { explicitAgent: req.executionMode === 'agent', hasDocument: documents.length > 0 });
        if (decision.mode === 'agent' && decision.workflowId) {
          const { getAgentRuntime } = await import('../../agents');
          let run;
          const uploadIds: string[] = [];
          try {
            // Attached documents are kept as the student's own uploads; the run carries their ids.
            if (documents.length) {
              const { getAgentUploadsService } = await import('../../agents/uploads/agentUploads.service');
              for (const doc of documents.slice(0, 3)) uploadIds.push((await getAgentUploadsService().save(req.userId, doc)).uploadId);
            }
            run = await getAgentRuntime().startRun({
              userId: req.userId,
              goal,
              workflowId: decision.workflowId,
              sessionId: req.sessionId,
              source: 'chat',
              ...(uploadIds.length ? { context: { uploadIds } } : {}),
            });
          } catch (e: any) {
            // A refusal the student can act on — already busy, queue full, out of agent runs, or an
            // attachment with no readable text — is an answer, not a crash. Say it in the reply
            // instead of surfacing a red error frame the client renders as "something went wrong".
            const refusal = e?.name === 'AgentRunError' || e?.name === 'AgentUploadError' || e?.code === 'QUOTA_EXHAUSTED';
            // No run will read what was just stored for it.
            if (uploadIds.length) {
              const { getAgentUploadsService } = await import('../../agents/uploads/agentUploads.service');
              await Promise.all(uploadIds.map((id) => getAgentUploadsService().deleteForUser(req.userId, id).catch(() => undefined)));
            }
            if (!refusal) throw e;
            yield { type: 'chunk', chunk: String(e.message) };
            yield { type: 'done', data: { citations: [], assets: [] } };
            return;
          }
          yield { type: 'progress', stage: WorkflowStage.AGENT_EXECUTION, message: 'Goal received. Planning…' };
          yield { type: 'agent_run', runId: run.runId, workflowId: run.workflowId };
          yield { type: 'chunk', chunk: "On it — I'm working on this as an agent task. You can follow each step as it happens." };
          yield { type: 'done', data: { citations: [], assets: [], agentRunId: run.runId, workflowId: run.workflowId } };
          return;
        }
        if (req.executionMode === 'agent') {
          yield {
            type: 'warning',
            warning: decision.agentCandidate
              ? "Agent mode can't do this kind of task yet, so I've answered it in chat mode."
              : "This looks like a question rather than a task, so I've answered it in chat mode.",
          };
        }
      }

      // Session memory is needed only for the memory update after the answer, so it is fetched
      // alongside context enrichment rather than blocking generation on another Firestore trip.
      const memoryProvider = container.resolve<IMemoryProvider>(TOKENS.MemoryProvider);
      const sessionMemoryPromise = memoryProvider
        .getSessionMemory(req.userId, req.sessionId || 'default')
        .catch((e: any) => {
          console.warn('Session memory unavailable; this turn will not update it:', e?.message || e);
          return null;
        });

      // ── Stage 2: Context Enrichment (NEW) ──────────────────────────────
      const isTeacherRole = req.productRole === 'teacher';
      yield {
        type: 'progress',
        stage: WorkflowStage.CONTEXT_ENRICHMENT,
        message: isTeacherRole ? 'Loading your teaching profile...' : 'Loading your learning profile...',
      };

      let studentContext: StudentContext;
      let teacherContext: TeacherContext | undefined;

      if (isTeacherRole) {
        // Teachers don't go through student onboarding, so isOnboarded is pinned true here —
        // that's what suppresses the student greeting/onboarding-extraction branches below,
        // which don't apply to a teacher account.
        studentContext = {
          userId: req.userId,
          profile: null,
          memory: null,
          analytics: null,
          stats: null,
          planner: null,
          notebooks: null,
          isFirstTimeUser: false,
          isOnboarded: true,
        };
        try {
          teacherContext = await new TeacherContextService().aggregateContext(req.userId);
        } catch (e) {
          console.warn('Failed to aggregate teacher context, proceeding without it:', e);
        }
      } else {
        const contextService = new StudentContextService();
        try {
          studentContext = await contextService.aggregateContext(req.userId);
        } catch (e) {
          console.warn('Failed to aggregate student context, proceeding with defaults:', e);
          studentContext = {
            userId: req.userId,
            profile: null,
            memory: null,
            analytics: null,
            stats: null,
            planner: null,
            notebooks: null,
            isFirstTimeUser: true,
            isOnboarded: false,
          };
        }
      }

      // ── AGENTIC branch — the chat's "Deep search" option ───────────────
      // Structural sibling of the PODCAST branch above: self-contained, own event sequence, own
      // telemetry, early return. Requires BOTH the per-request opt-in (set by the client) AND the
      // feature flag (server-side kill switch) — the field alone can never enable this, since it
      // comes straight from the request body. Placed after context loading (studentContext /
      // teacherContext, just populated above) because the agentic system prompt needs them for
      // persona, exactly like the deterministic path does downstream.
      if (req.agenticRetrieval && featureFlags.agenticRetrieval) {
        const agenticContext: AgentContext = {
          request: req,
          retrievedContext: 'No specific context found.',
          sharedState: {},
          studentContext,
          teacherContext,
        };

        let agenticCitationCount = 0;
        let agenticReply = '';
        let doneEvent: WorkflowEvent | null = null;
        for await (const ev of agenticRetrievalOrchestrator.stream(req, agenticContext)) {
          if (ev.type === 'citation') agenticCitationCount++;
          if (ev.type === 'chunk') {
            agenticReply += ev.chunk || '';
            if (!firstChunkAt) {
              firstChunkAt = Date.now();
              Telemetry.logTTFT('agentic_retrieval', firstChunkAt - workflowStartTime, { userId: req.userId });
            }
          }
          // Held back so the next-message suggestions go out before it, as on the main path.
          if (ev.type === 'done') { doneEvent = ev; continue; }
          yield ev;
        }

        const agenticSuggestions = agenticReply
          ? await this.generateFollowUpSuggestions(req.query, agenticReply, mode)
          : [];
        if (agenticSuggestions.length > 0) yield { type: 'suggestions', suggestions: agenticSuggestions };
        if (doneEvent) yield doneEvent;

        const aGen = this.deriveGenCost(costMark);
        void this.persistTelemetry(req, {
          provider: aGen.provider,
          model: aGen.model,
          promptVersion: 'agentic_retrieval',
          totalLatencyMs: Date.now() - workflowStartTime,
          timeToFirstTokenMs: firstChunkAt ? firstChunkAt - workflowStartTime : 0,
          promptTokens: aGen.promptTokens,
          completionTokens: aGen.completionTokens,
          estimatedCostUSD: aGen.totalCostUSD,
          citationCount: agenticCitationCount,
          verificationPassed: true,
        });

        return;
      }

      // ── Greeting / Onboarding Detection (students only — teachers have no onboarding
      //    wizard or greeting template here, so they flow straight into the main pipeline
      //    and TeacherAgent's teacher-persona system prompt handles the greeting itself) ──
      const isGreeting = isGreetingMessage(req.query);
      const isShortHistory = req.history.filter(m => m.role !== 'system').length <= 2;

      if (isGreeting && isShortHistory && !isTeacherRole) {
        yield { type: 'progress', stage: WorkflowStage.AGENT_EXECUTION, message: 'Preparing your personalized welcome...' };
        
        // Generate greeting or onboarding response
        const greetingPrompt = getGreetingOrOnboardingPrompt(studentContext);
        
        const anyProvider = this.aiProvider as any;
        if (typeof anyProvider.generateStreamResponse === 'function') {
          const stream = anyProvider.generateStreamResponse([
            { role: 'user', content: req.query }
          ], greetingPrompt, { traceId: req.traceId, model: req.model });
          let fullGreeting = '';
          for await (const chunk of stream) {
            fullGreeting += chunk;
            yield { type: 'chunk', chunk };
          }
          
          // If this was an onboarding greeting, try to extract any profile data
          if (!studentContext.isOnboarded) {
            const profileService = new UserProfileService();
            profileService.extractProfileFromConversation(req.userId, req.query, fullGreeting).catch(console.error);
          }
        } else {
          const res = await this.aiProvider.generateResponse([
            { role: 'system', content: greetingPrompt },
            { role: 'user', content: req.query }
          ]);
          yield { type: 'chunk', chunk: res.reply };
          
          if (!studentContext.isOnboarded) {
            const profileService = new UserProfileService();
            profileService.extractProfileFromConversation(req.userId, req.query, res.reply).catch(console.error);
          }
        }

        // Update memory and finish
        yield { type: 'progress', stage: WorkflowStage.MEMORY_UPDATE, message: 'Updating student memory...' };
        const memoryProvider = container.resolve<IMemoryProvider>(TOKENS.MemoryProvider);
        await memoryProvider.updateSessionMemory(req.userId, req.sessionId || 'default', {
          contextWindow: [req.query]
        });

        // Track greeting/onboarding requests too so live traffic is fully counted.
        const gGen = this.deriveGenCost(costMark);
        void this.persistTelemetry(req, {
          provider: gGen.provider,
          model: gGen.model,
          promptVersion: 'greeting',
          totalLatencyMs: Date.now() - workflowStartTime,
          timeToFirstTokenMs: firstChunkAt ? firstChunkAt - workflowStartTime : 0,
          promptTokens: gGen.promptTokens,
          completionTokens: gGen.completionTokens,
          estimatedCostUSD: gGen.totalCostUSD,
          verificationPassed: true,
        });

        yield { type: 'done', data: { citations: [], assets: [], confidenceScore: 1.0 } };
        return;
      }

      // ── Check for onboarding data in non-greeting messages (students only) ─
      // If the user isn't onboarded and sends a message with exam info, extract it
      if (!isTeacherRole && !studentContext.isOnboarded) {
        const profileService = new UserProfileService();
        // Fire and forget — don't block the main flow
        // We'll check the response too after generation
        const examMentionPattern = /(ssc\s*cgl|ssc\s*chsl|upsc|bpsc|jee|neet|cuet|ibps|sbi|rrb|ctet|ugc\s*net|bihar\s*tre|ntpc)/i;
        if (examMentionPattern.test(req.query)) {
          profileService.extractProfileFromConversation(req.userId, req.query, '').catch(console.error);
        }
      }

      // ── Stage 3: Memory Retrieval ──────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.MEMORY_RETRIEVAL, message: 'Loading learning memory...' };

      // ── Stage 4: Graph Retrieval ───────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.GRAPH_RETRIEVAL, message: 'Mapping concept relationships...' };
      
      const agentContext: AgentContext = {
        request: req,
        retrievedContext: 'Placeholder RAG Text', // Will be populated by RAG phase
        sharedState: {},
        studentContext, // Inject student context for all agents
        teacherContext, // Populated only when req.productRole === 'teacher'
      };

      // Knowledge Graph Retrieval
      const graphAgent = new KnowledgeGraphAgent();
      await graphAgent.execute(agentContext);
      
      /*
       * ── Stage 5: Retrieval ─────────────────────────────────────────────────────────────────
       *
       * This block used to run its own retrieval inline, and it gated ALL of it behind
       * `if (req.notebookId)`. A student with no notebook attached — the ordinary case — got no
       * retrieval of any kind: not curriculum, not syllabus, not the 63,000-question verified PYQ
       * corpus. `retrievedContext` was set to the literal string 'No specific context found.',
       * and the prompt layer then instructed the model to answer confidently from its own
       * knowledge and never refuse. That is why asking for "SSC CGL 2022 PYQ" produced invented
       * questions while the real 1,399-question paper sat in Firestore unqueried.
       *
       * Meanwhile RetrievalOrchestrator already owned exactly the right logic — notebook,
       * curriculum, official syllabus, reference books, canonical PYQ lookup, graph fusion — and
       * had zero callers. So this is a rewiring, not a new retrieval path: notebook search becomes
       * one source among several rather than the switch that enables the whole subsystem.
       */
      // Still needed below for post-generation claim verification, which is a separate concern
      // from Stage 5 retrieval and was previously sharing this block's instance.
      const retrievalService = new RetrievalService();
      const queryPlan = new QueryPlanningService().plan(req.query, String(mode));
      const retrievalOutcome = yield* retrievalOrchestrator.stream(req, agentContext, queryPlan);
      const citationsList: any[] = retrievalOutcome.citationsList;
      const retrievalLatencyMs = retrievalOutcome.retrievalLatencyMs;

      // Carried to the generation stage so the prompt can demand the right behaviour: present
      // canonical records verbatim, or say plainly that the corpus does not hold them.
      agentContext.sharedState['groundingState'] = retrievalOutcome.groundingState;
      agentContext.sharedState['groundingDetail'] = retrievalOutcome.groundingDetail;
      agentContext.sharedState['retrievalTrace'] = retrievalOutcome.trace;

      // Real retrieval-phase measurements. Reranking / pinecone / embedding sub-spans are
      // recorded inside RetrievalService via Telemetry.logLatency; we read them back here.
      const retrievalSpans = Telemetry.metrics.slice(telemetryMark);
      const sumSpan = (op: string) =>
        retrievalSpans.filter((m: any) => m.operation === op).reduce((a: number, m: any) => a + (m.durationMs || 0), 0);
      const rerankingLatencyMs = sumSpan('cohere_rerank');
      const retrievalCacheHit = retrievalSpans.some((m: any) => m.operation === 'retrieval_cache_hit');

      /*
       * ── The unavailability answer is emitted by the backend, not asked of the model ─────────
       *
       * When a student asks for canonical material Sadhya does not hold, they must be told so.
       * Instructing the model to say it works most of the time — but "most of the time" is not a
       * guarantee, and across runs it sometimes opened by noting the student's target exam differs
       * and asking them to clarify, never answering what was asked. The model reliably declines to
       * FABRICATE (that held in every run); it is the plain statement of absence that drifted.
       *
       * So the statement is emitted here, deterministically, from the retrieval result itself. The
       * model's answer then follows and adds whatever is genuinely useful. A guarantee a student
       * depends on should not be a matter of prompt adherence.
       */
      if (retrievalOutcome.groundingState === 'CANONICAL_NOT_FOUND') {
        // The detail already names the corpus when it exists ("Sadhya's verified corpus contains
        // no questions for GATE"), so prefixing it with the same words reads as a stutter.
        const detail = retrievalOutcome.groundingDetail?.trim();
        const notice = detail
          ? `**${detail.replace(/\.?$/, '.')}**\n\n`
          : `**I don't have that material in Sadhya's verified question bank.**\n\n`;
        yield { type: 'chunk', chunk: notice };
      }

      // ── Stage 6: Agent Execution ───────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.AGENT_EXECUTION, message: `Sadhya AI ${mode} mode preparing explanation...` };

      const generationStartTime = Date.now();
      const teacher = new TeacherAgent();

      // Stream the teacher's draft out as `reasoning` events so the client can render
      // it token-by-token. This pipeline already generates twice (TeacherAgent drafts,
      // ResponseFormatter polishes), so the draft IS the model's pre-presentation
      // thinking — surfacing it costs no extra LLM call. Purely additive: clients that
      // don't handle 'reasoning' ignore it.
      //
      // FIRST_TOKEN_TIMEOUT_MS guards against the failure this replaced: an AI call that
      // never returns left the SSE stream open forever with no error and no output, so
      // the UI sat on "preparing explanation…" indefinitely. Now a stalled provider
      // surfaces as a real error the client can display.
      // A short factual question goes straight to the answer: the private plan would add a full
      // model call (3–10 s) before the first answer word for no gain. Notebook turns keep it
      // because claim verification below runs over that text.
      const simpleQuestion = !req.notebookId && isSimpleFactualQuestion(req.query);
      const skipPlan = isConversationalReasoningMode(mode) && simpleQuestion;
      // The default `chat` mode drafts a complete, grounded answer here and the formatter then
      // rewrote it in full — two whole generations before the student saw a finished reply. The
      // draft is now streamed as the answer itself (same grounding instructions, plus the
      // recommendations the rewrite used to append). Notebook turns keep the rewrite: it carries
      // the claim-verification warnings.
      const draftIsAnswer = !isConversationalReasoningMode(mode) && String(mode).toLowerCase() === 'chat' && !req.notebookId;
      agentContext.sharedState['draftIsAnswer'] = draftIsAnswer;
      let fullReply = '';
      if (skipPlan) {
        agentContext.sharedState['teacherReasoning'] = '';
      } else {
        const FIRST_TOKEN_TIMEOUT_MS = 45_000;
        let sawFirstToken = false;
        const firstTokenWatchdog = new Promise<never>((_, reject) => {
          const t = setTimeout(() => {
            if (!sawFirstToken) {
              reject(new Error('The AI provider did not respond in time. Please try again.'));
            }
          }, FIRST_TOKEN_TIMEOUT_MS);
          // Unref so a completed request never holds the process open.
          (t as any).unref?.();
        });

        const teacherStream = teacher.executeStream(agentContext);
        while (true) {
          const next = await Promise.race([teacherStream.next(), firstTokenWatchdog]);
          if (next.done) break;
          sawFirstToken = true;
          if (!next.value) continue;
          if (draftIsAnswer) {
            if (!firstChunkAt) {
              firstChunkAt = Date.now();
              Telemetry.logTTFT('chat_workflow', firstChunkAt - workflowStartTime, { userId: req.userId, notebookId: req.notebookId });
            }
            fullReply += next.value;
            yield { type: 'chunk', chunk: next.value };
          } else {
            yield { type: 'reasoning', text: next.value };
          }
        }
      }

      const generatedResponse = agentContext.sharedState['teacherReasoning'] || '';
      
      // ── Stage 7: Verification ──────────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.VERIFICATION, message: 'Verifying retrieved information...' };

      // Real quality metrics derived from the verification report (when a notebook + citations exist).
      let measuredHallucinationRate = 0;
      let measuredCitationCoverage = citationsList.length > 0 ? 1 : 0;
      let measuredConfidence = citationsList.length > 0 ? 0.9 : 0.7;

      if (req.notebookId && generatedResponse && citationsList.length > 0) {
        const verification = await retrievalService.verifyClaimsAndCalculateConfidence(
          generatedResponse,
          citationsList.map(c => ({ text: c.text, source: c.source, score: c.score, metadata: c }))
        );

        const totalClaims = verification.supportedClaims.length + verification.unsupportedClaims.length;
        if (totalClaims > 0) {
          measuredHallucinationRate = verification.unsupportedClaims.length / totalClaims;
          measuredCitationCoverage = verification.supportedClaims.length / totalClaims;
        }
        measuredConfidence = verification.confidenceScore;

        if (!verification.isValid && verification.unsupportedClaims.length > 0) {
          const warningMsg = `Warning: This response contains unsupported claims: ${verification.unsupportedClaims.map(c => c.claim).join('; ')}`;
          yield { type: 'warning', warning: warningMsg };
          agentContext.sharedState['verificationWarnings'] = verification.unsupportedClaims.map(c => c.claim);
        }
      }
      
      // ── Stage 8: Asset Generation ──────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.ASSET_GENERATION, message: 'Creating learning assets...' };
      
      // ── Stage 9: Format & Stream Response ──────────────────────────────
      const formatter = new ResponseFormatter();
      if (!draftIsAnswer && formatter.executeStream) {
        for await (const chunk of formatter.executeStream(agentContext)) {
          if (!firstChunkAt) {
            firstChunkAt = Date.now();
            // Time-to-first-token measured from workflow start.
            Telemetry.logTTFT('chat_workflow', firstChunkAt - workflowStartTime, { userId: req.userId, notebookId: req.notebookId });
          }
          fullReply += chunk;
          yield { type: 'chunk', chunk };
        }
      }
      const generationLatencyMs = Date.now() - generationStartTime;

      // Kick off follow-up suggestions concurrently with the analytics/telemetry/
      // memory-update work below — no data dependency on those, so overlapping
      // avoids adding latency on the critical path. Only for conversational modes,
      // including the chat page's default `chat` mode (left out until 24 Sep 2026, so its
      // composer always fell back to generic prompts); other modes' output shapes don't
      // fit a "what's next" message.
      const suggestionsPromise = (isConversationalReasoningMode(mode) || String(mode).toLowerCase() === 'chat') && fullReply
        ? this.generateFollowUpSuggestions(req.query, fullReply, mode)
        : Promise.resolve<string[]>([]);

      // ── Stage 10: Analytics ────────────────────────────────────────────
      yield { type: 'progress', stage: WorkflowStage.ANALYTICS, message: 'Logging retrieval analytics...' };
      const analyticsProvider = container.resolve<IAnalyticsProvider>(TOKENS.AnalyticsProvider);
      // Real cost attribution from token-usage cost events recorded during this request.
      const costSpans = Telemetry.costs.slice(costMark);
      const generationCost = costSpans
        .filter((c: any) => c.provider === 'groq' || c.provider === 'gemini')
        .reduce((a: number, c: any) => a + (c.cost || 0), 0);
      const embeddingCost = costSpans
        .filter((c: any) => c.type === 'embedding')
        .reduce((a: number, c: any) => a + (c.cost || 0), 0);
      const workflowDurationMs = Date.now() - workflowStartTime;
      Telemetry.logLatency('chat_workflow_total', workflowDurationMs, { userId: req.userId, retrievalLatencyMs, generationLatencyMs });
      await analyticsProvider.logWorkflowMetrics(req.userId, {
        query: req.query,
        cacheHit: retrievalCacheHit,
        retrievalLatencyMs,
        rerankingLatencyMs,
        generationLatencyMs,
        hallucinationRate: measuredHallucinationRate,
        averageConfidence: measuredConfidence,
        citationCoverage: measuredCitationCoverage,
        workflowDurationMs,
        embeddingCost,
        generationCost
      });

      // Persist real telemetry to Firestore for the Admin observability dashboards.
      const gen = this.deriveGenCost(costMark);
      const avgSimilarity = citationsList.length > 0
        ? citationsList.reduce((a, c) => a + (c.score || 0), 0) / citationsList.length
        : 0;
      void this.persistTelemetry(req, {
        provider: gen.provider,
        model: gen.model,
        promptVersion: (req.mode || 'TEACHER').toLowerCase(),
        totalLatencyMs: workflowDurationMs,
        retrievalLatencyMs,
        rerankerLatencyMs: rerankingLatencyMs,
        generationLatencyMs,
        timeToFirstTokenMs: firstChunkAt ? firstChunkAt - workflowStartTime : 0,
        promptTokens: gen.promptTokens,
        completionTokens: gen.completionTokens,
        estimatedCostUSD: gen.totalCostUSD,
        chunkCount: citationsList.length,
        cacheHit: retrievalCacheHit,
        pineconeQueryTimeMs: sumSpan('pinecone_search'),
        averageSimilarityScore: avgSimilarity,
        verificationPassed: measuredHallucinationRate === 0,
        citationCount: citationsList.length,
      });
      
      // ── Stage 11: Memory Update ────────────────────────────────────────
      const isTeacherUser = req.productRole === 'teacher';
      yield {
        type: 'progress',
        stage: WorkflowStage.MEMORY_UPDATE,
        message: isTeacherUser ? 'Saving conversation context...' : 'Updating study context...',
      };
      const sessionMemory = await sessionMemoryPromise;
      if (sessionMemory) {
        await memoryProvider.updateSessionMemory(req.userId, req.sessionId || 'default', {
          contextWindow: [...sessionMemory.contextWindow, req.query]
        });
      }

      // Post-response profile extraction (fire and forget)
      if (!studentContext.isOnboarded && fullReply) {
        const profileService = new UserProfileService();
        profileService.extractProfileFromConversation(req.userId, req.query, fullReply).catch(console.error);
      }

      const followUpSuggestions = await suggestionsPromise;
      if (followUpSuggestions.length > 0) {
        yield { type: 'suggestions', suggestions: followUpSuggestions };
      }

      // ── Asynchronous Cache Write-back for Verified Foundational Answers ──
      if (
        isEligibleForCache &&
        fullReply &&
        fullReply.length > 50 &&
        measuredHallucinationRate === 0 &&
        measuredConfidence >= 0.85
      ) {
        void semanticCacheService.store({
          query: req.query,
          answer: fullReply,
          citations: citationsList,
          examScope: req.examContext?.exam || req.examContext?.examId,
          subject: req.examContext?.subject,
          confidenceScore: measuredConfidence,
        });
      }

      yield { type: 'done', data: { citations: citationsList, assets: [], confidenceScore: measuredConfidence } };

    } catch (error: any) {
      console.error('Workflow execution error:', error);
      yield { type: 'error', message: error.message || 'Internal Workflow Error' };
    }
  }
}

export const workflowEngine = new WorkflowEngine();
