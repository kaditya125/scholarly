import { IAgent, AgentContext } from './IAgent';
import { IAIProvider } from '../interfaces/IAIProvider';
import { container, TOKENS } from '../di/container';
import {
  buildSadhyaSystemPrompt,
  buildReasoningSystemPrompt,
  buildRecommendationsBlock,
  hasNotebookContext as computeHasNotebookContext,
  isConversationalReasoningMode,
} from '../../config/prompts';

/**
 * TeacherAgent — Sadhya AI's Reasoning Stage
 *
 * On conversational modes (TEACHER/REVISION/RESEARCH/CURRENT_AFFAIRS), produces a
 * short private reasoning scratchpad — not the final answer — which streams to the
 * client as the "Thinking" panel. ResponseFormatter then composes the actual answer
 * using this scratchpad as its plan. Other modes keep the original behavior: this
 * agent drafts the full answer, which ResponseFormatter reformats.
 *
 * Key Design Decisions:
 * - Uses buildSadhyaSystemPrompt() which injects identity + exam knowledge + student context
 * - Branches its identity on viewerRole, so a teacher is addressed as a colleague
 *   preparing to teach rather than as a learner being taught
 * - Never refuses to answer — uses intelligent fallback behavior
 * - Each learning mode has deeply specialized instructions
 * - Teaching style adapts to student's comprehension depth
 */
export class TeacherAgent implements IAgent {
  name = 'TeacherAgent';
  description = 'Drafts personalized educational explanations as Sadhya AI — an expert mentor for competitive exam preparation.';

  async execute(context: AgentContext): Promise<void> {
    const aiProvider = container.resolve<IAIProvider>(TOKENS.AIProvider);

    const mode = context.request.mode || 'TEACHER';

    // Conversational modes get the lean reasoning-only prompt (identity + context +
    // scratchpad instructions, no exam-knowledge/teaching-standards bulk — see
    // buildReasoningSystemPrompt). Other modes keep drafting the full answer.
    const systemPrompt = isConversationalReasoningMode(mode)
      ? buildReasoningSystemPrompt({
          mode,
          viewerRole: context.request.productRole,
          studentContext: context.studentContext,
          teacherContext: context.teacherContext,
          retrievedContext: context.retrievedContext,
        })
      : buildSadhyaSystemPrompt({
          mode,
          viewerRole: context.request.productRole,
          studentContext: context.studentContext,
          teacherContext: context.teacherContext,
          retrievedContext: context.retrievedContext,
          hasNotebookContext: computeHasNotebookContext(context.retrievedContext),
          // Set by RetrievalOrchestrator from what the canonical lookup actually returned. When
          // present it decides the grounding instructions — in particular, a canonical request
          // that found nothing must be answered by saying so rather than from model memory.
          groundingState: context.sharedState?.['groundingState'] as any,
          groundingDetail: context.sharedState?.['groundingDetail'] as any,
        });

    const response = await aiProvider.generateResponse([
      ...context.request.history,
      { role: 'user', content: context.request.query }
    ], systemPrompt, { traceId: context.request.traceId });

    context.sharedState['teacherReasoning'] = response.reply;
  }

  /**
   * Streaming variant of execute(). On conversational modes, yields a genuine private
   * reasoning scratchpad token-by-token (redefined output contract — see
   * buildReasoningScratchpadInstructions) instead of a full draft answer; on other
   * modes it still yields a full draft, unchanged from before. Either way the complete
   * text lands on sharedState['teacherReasoning'] for ResponseFormatter to consume.
   *
   * Why streaming exists at all: the teacher call is the longest single step in the
   * pipeline, and awaiting it produced a multi-second window where the client had
   * nothing to show. Streaming turns that dead time into visible thinking. Falls back
   * to the non-streaming path for providers without generateStreamResponse.
   */
  async *executeStream(context: AgentContext): AsyncGenerator<string, void, unknown> {
    const aiProvider = container.resolve<IAIProvider>(TOKENS.AIProvider);

    const mode = context.request.mode || 'TEACHER';

    const basePrompt = isConversationalReasoningMode(mode)
      ? buildReasoningSystemPrompt({
          mode,
          viewerRole: context.request.productRole,
          studentContext: context.studentContext,
          teacherContext: context.teacherContext,
          retrievedContext: context.retrievedContext,
        })
      : buildSadhyaSystemPrompt({
          mode,
          viewerRole: context.request.productRole,
          studentContext: context.studentContext,
          teacherContext: context.teacherContext,
          retrievedContext: context.retrievedContext,
          hasNotebookContext: computeHasNotebookContext(context.retrievedContext),
          // Set by RetrievalOrchestrator from what the canonical lookup actually returned. When
          // present it decides the grounding instructions — in particular, a canonical request
          // that found nothing must be answered by saying so rather than from model memory.
          groundingState: context.sharedState?.['groundingState'] as any,
          groundingDetail: context.sharedState?.['groundingDetail'] as any,
        });

    // When this draft is shown as the final answer there is no formatter pass to append the
    // student's recommendations, so the same instruction the formatter used goes here.
    const recommendations = context.sharedState?.['draftIsAnswer'] ? buildRecommendationsBlock(context.studentContext) : '';
    const systemPrompt = recommendations
      ? `${basePrompt}\n\n## Provided Recommendations\n(Append these under an "## Appendix" heading ONLY IF the query was educational. Ignore them if it was a casual greeting.)\n${recommendations}`
      : basePrompt;

    const lastHistoryMsg = context.request.history[context.request.history.length - 1];
    const alreadyHasTrailingQuery =
      lastHistoryMsg?.role === 'user' &&
      String(lastHistoryMsg.content || '').trim() === String(context.request.query || '').trim();
    const messages = alreadyHasTrailingQuery
      ? [...context.request.history]
      : [...context.request.history, { role: 'user' as const, content: context.request.query }];

    const anyProvider = aiProvider as any;
    if (typeof anyProvider.generateStreamResponse === 'function') {
      let draft = '';
      for await (const chunk of anyProvider.generateStreamResponse(messages, systemPrompt, {
        traceId: context.request.traceId,
        // Conversational modes produce only a private plan here — the answer is written after it,
        // so every plan token delays the first answer word. Other modes' draft IS the content.
        ...(isConversationalReasoningMode(mode) ? { maxOutputTokens: 300 } : {}),
      })) {
        draft += chunk;
        yield chunk;
      }
      context.sharedState['teacherReasoning'] = draft;
      return;
    }

    const response = await aiProvider.generateResponse(messages, systemPrompt, {
      traceId: context.request.traceId,
    });
    context.sharedState['teacherReasoning'] = response.reply;
    yield response.reply;
  }
}
