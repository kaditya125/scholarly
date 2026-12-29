import type { ServerDecision } from '../../src/lib/api/companionPair';

export const decisionLike = (o: Partial<ServerDecision>): ServerDecision =>
  ({ source: 'ai', silent: false, primary: 'male', secondary: null, lines: [], reactions: [], action: null, intent: 'small_talk', ...o }) as ServerDecision;
