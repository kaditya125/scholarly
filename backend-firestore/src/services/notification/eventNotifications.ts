import { db } from '../../config/firebase';
import { connectionRepository } from '../../repositories/connection.repository';
import { notificationService, type InAppNotification } from './notification.service';
import { logger } from '../../utils/logger';

/**
 * The wording of everything the platform announces, in one place. Each function is called by the
 * service that has just completed the action, after it was saved, and uses an id made from that
 * action, so a retry cannot announce it twice.
 */

type Item = Omit<InAppNotification, 'userId' | 'dedupeKey'>;
const send = (userId: string, dedupeKey: string, item: Item) => notificationService.notifyInApp({ ...item, userId, dedupeKey });

/**
 * The person's name and picture. Someone who never opened People has no directory entry yet, so it
 * is made. Never throws: callers do not wait for a notification, so nothing would catch it.
 */
export const nameOf = async (uid: string) => {
  let entry: { displayName?: string; photoURL?: string } | null = null;
  try {
    // The second one is loaded here because that service itself sends notifications.
    entry = (await connectionRepository.getDirectory(uid)) ?? (await (await import('../connection.service')).connectionService.syncDirectory(uid));
  } catch (error: any) {
    logger.warn('[Notification] Could not look up a name', { error: error?.message });
  }
  return { senderId: uid, actorName: entry?.displayName || 'A learner', avatar: entry?.photoURL };
};

// ── Results ─────────────────────────────────────────────────────────────────────────────────────

/** Below this many questions a topic score is luck, not a weakness. */
const MIN_TOPIC_QUESTIONS = 3;
const VAGUE_TOPIC = /^(general|mixed|unknown|other)\b/i;

export function weakTopicNames(rows: { topic: string; correct: number; total: number }[], below = 60): string[] {
  return rows
    .filter((t) => t.total >= MIN_TOPIC_QUESTIONS && !VAGUE_TOPIC.test(t.topic) && (t.correct / t.total) * 100 < below)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)
    .slice(0, 3).map((t) => t.topic);
}

const number = (n: number) => String(Math.round(n * 100) / 100);

export function notifyResult(r: {
  userId: string; attemptId: string; kind: 'quiz' | 'test'; title: string; score: number; maxMarks: number; weakTopics: string[]; actionUrl: string;
}) {
  const percentage = r.maxMarks > 0 ? Math.round((r.score / r.maxMarks) * 100) : null;
  const marks = `You scored ${number(r.score)} out of ${number(r.maxMarks)}${percentage === null || percentage < 0 ? '' : ` (${percentage}%)`}.`;
  return send(r.userId, `result-${r.kind}-${r.attemptId}`, {
    category: 'learning', type: 'result.ready', priority: 'high', targetId: r.attemptId,
    title: `Result: ${r.title || 'Practice test'}`,
    body: r.weakTopics.length ? `${marks} Work on ${r.weakTopics.join(', ')}.` : marks,
    actionUrl: r.actionUrl,
    metadata: { testTitle: r.title, score: r.score, maxMarks: r.maxMarks, percentage, weakTopics: r.weakTopics },
  });
}

export async function notifyStartingCheck(userId: string, r: { attemptId: string; correct: number; asked: number; weakTopics: string[] }) {
  await notificationService.markDone(userId, ['starter-2']);
  return send(userId, `result-baseline-${r.attemptId}`, {
    category: 'learning', type: 'result.ready', priority: 'high', targetId: r.attemptId,
    title: 'Result: starting check',
    body: `You got ${r.correct} of ${r.asked} right.${r.weakTopics.length ? ` Start with ${r.weakTopics.slice(0, 3).join(', ')}.` : ''}`,
    actionUrl: '/baseline-assessment/report',
    metadata: { correct: r.correct, asked: r.asked, weakTopics: r.weakTopics.slice(0, 3) },
  });
}

// ── Learning and generated material ─────────────────────────────────────────────────────────────

export const notifyPlanReady = (userId: string, goalId: string, exam: string, tasks: number) =>
  send(userId, `plan-${goalId}`, {
    category: 'learning', type: 'plan.ready', priority: 'medium', targetId: goalId,
    title: 'Your study plan is ready', body: `${exam}: ${tasks} ${tasks === 1 ? 'task' : 'tasks'} planned for the coming week.`,
    actionUrl: '/planner',
  });

export const notifyDocument = (userId: string, doc: { sourceId: string; notebookId: string; title: string }, ready: boolean) =>
  send(userId, `source-${ready ? 'ready' : 'failed'}-${doc.sourceId}`, {
    category: 'learning', type: ready ? 'notebook.ready' : 'notebook.failed', priority: 'medium', targetId: doc.notebookId,
    title: ready ? 'Your document is ready' : 'We could not read a document',
    body: ready ? `You can now ask questions about “${doc.title}”.` : `“${doc.title}” was not processed. Please upload it again, or try another copy.`,
    actionUrl: `/notebooks?open=${doc.notebookId}`,
  });

/** Short tasks are watched to the end in the chat; only a long one is worth calling someone back for. */
const LONG_TASK_MS = 60_000;

export async function notifyAgentRun(run: { runId: string; userId: string; status: string; sessionId?: string | null; createdAt: number; completedAt?: number }) {
  if (!run.sessionId || !['completed', 'failed'].includes(run.status)) return false;
  if ((run.completedAt ?? Date.now()) - run.createdAt < LONG_TASK_MS) return false;
  const ok = run.status === 'completed';
  return send(run.userId, `agent-${run.runId}`, {
    category: 'ai', type: ok ? 'agent.completed' : 'agent.failed', priority: 'medium', targetId: run.runId,
    title: ok ? 'Your task is finished' : 'A task could not be finished',
    body: ok ? 'Open the chat to see the result.' : 'Open the chat to see how far it got.',
    actionUrl: `/chat?session=${encodeURIComponent(run.sessionId)}`,
  });
}

// ── People ──────────────────────────────────────────────────────────────────────────────────────

/** The id names the pair, so following again after unfollowing does not announce it again. */
export async function notifyFollow(from: string, to: string) {
  const actor = await nameOf(from);
  return send(to, `follow-${from}-${to}`, {
    ...actor, category: 'social', type: 'follow', priority: 'low', targetId: from,
    title: `${actor.actorName} started following you`, body: 'You can find them under People.',
    actionUrl: `/community?tab=people&sub=discover&q=${encodeURIComponent(actor.actorName)}`,
  });
}

export async function notifyGroupChange(change: 'joined' | 'removed' | 'made_admin', group: { id: string; name: string }, actorUid: string, to: string, at: number) {
  if (actorUid === to) return false;
  const actor = await nameOf(actorUid);
  const title = change === 'joined' ? `${actor.actorName} joined ${group.name}`
    : change === 'removed' ? `You were removed from ${group.name}` : `You are now an admin of ${group.name}`;
  return send(to, `sg-${change}-${group.id}-${change === 'joined' ? actorUid : to}-${at}`, {
    ...actor, category: 'social', type: `study_group_${change}`, priority: 'low', targetId: group.id, title,
    body: change === 'joined' ? 'They joined with the invite code.' : change === 'removed' ? 'You can no longer see its messages.' : 'You can add people and manage channels.',
    actionUrl: change === 'removed' ? '/community?tab=chats' : `/community?tab=chats&g=${group.id}`,
  });
}

export async function notifyDiscussion(event: 'reply' | 'best_answer', to: string | undefined, from: string, d: { id: string; title: string; responseId: string; text?: string }) {
  if (!to || to === from) return false;
  const actor = await nameOf(from);
  return send(to, `disc-${event}-${d.responseId}`, {
    ...actor, category: 'social', type: `discussion.${event}`, priority: 'medium', targetId: d.id,
    title: event === 'reply' ? `${actor.actorName} replied to “${d.title}”` : `Your answer to “${d.title}” was marked best`,
    body: (event === 'reply' ? d.text : 'The person who asked chose your answer.')?.slice(0, 200) || '',
    actionUrl: `/community?tab=discussions&open=${encodeURIComponent(d.id)}`,
  });
}

// ── Classes ─────────────────────────────────────────────────────────────────────────────────────

export async function notifyEnrollment(event: 'requested' | 'accepted' | 'rejected' | 'removed', c: { classId: string; title: string; studentUid: string; teacherUid: string }, at: number) {
  const actor = await nameOf(event === 'requested' ? c.studentUid : c.teacherUid);
  const title = {
    requested: `${actor.actorName} asked to join ${c.title}`, accepted: `You are now in ${c.title}`,
    rejected: `${c.title} did not accept your request`, removed: `You were removed from ${c.title}`,
  }[event];
  return send(event === 'requested' ? c.teacherUid : c.studentUid, `class-${event}-${c.classId}-${c.studentUid}-${at}`, {
    ...actor, category: 'administrative', type: `class.${event}`, priority: event === 'removed' ? 'medium' : 'high', targetId: c.classId, title,
    body: { requested: 'Accept or decline it in the student list.', accepted: 'Your teacher accepted your request.', rejected: 'You can ask the teacher about it.', removed: 'You no longer have access to its material.' }[event],
    actionUrl: event === 'requested' ? `/teach/classes/${c.classId}/students` : '/my-classes',
  });
}

export async function notifyAssignment(a: { id: string; classId: string; title: string; ownerUid: string }) {
  try {
    const [roster, teacher] = await Promise.all([
      db.collection('classEnrollments').where('classId', '==', a.classId).where('state', '==', 'ACTIVE').get(),
      nameOf(a.ownerUid),
    ]);
    await Promise.all(roster.docs.map((d) => d.data().studentUid as string).filter((uid) => uid !== a.ownerUid).map((uid) =>
      send(uid, `assignment-${a.id}`, {
        ...teacher, category: 'learning', type: 'assignment.published', priority: 'high', targetId: a.classId,
        title: `New test: ${a.title}`, body: `${teacher.actorName} set this test for your class.`, actionUrl: '/my-classes',
      })));
  } catch (error: any) {
    logger.error('[Notification] Assignment not announced', { assignmentId: a.id, error: error?.message });
  }
}

// ── Payments ────────────────────────────────────────────────────────────────────────────────────

export function notifyPayment(event: 'succeeded' | 'failed' | 'refunded', userId: string, p: { orderId: string; planName?: string; amountRupees?: number; until?: number }) {
  const amount = p.amountRupees ? `₹${number(p.amountRupees)}` : 'Your payment';
  const until = p.until ? new Date(p.until).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;
  return send(userId, `payment-${event}-${p.orderId}`, {
    category: 'payment', type: `payment.${event}`, priority: 'high', targetId: p.orderId,
    title: { succeeded: 'Payment received', failed: 'Payment did not go through', refunded: 'Refund issued' }[event],
    body: event === 'succeeded' ? `${amount} received for ${p.planName || 'your order'}.${until ? ` Active until ${until}.` : ''}`
      : event === 'failed' ? 'Nothing was activated. You can try again from Billing.'
        : `${amount} is on its way back to your original payment method.`,
    actionUrl: '/settings?tab=billing',
  });
}
