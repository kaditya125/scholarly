/** What is announced, to whom, and with which facts. The inbox itself is covered in notificationsInbox. */
const sent: any[] = [];
jest.mock('../../src/services/notification/notification.service', () => ({
  notificationService: {
    notifyInApp: jest.fn(async (n: any) => { sent.push(n); return true; }),
    markDone: jest.fn(async () => {}),
    getPreferences: jest.fn(async () => prefs),
  },
}));
jest.mock('../../src/config/firebase', () => ({ db: { collection: () => ({}) } }));
jest.mock('../../src/repositories/connection.repository', () => ({
  connectionRepository: { getDirectory: jest.fn(async (uid: string) => ({ uid, displayName: `Name ${uid}` })) },
}));
jest.mock('../../src/services/companion/companionBrief.service', () => ({ companionBriefService: { getBrief: jest.fn(async () => brief) } }));
jest.mock('../../src/repositories/planner.repository', () => ({ PlannerRepository: class { getTimetableByUserId = async () => ({ schedule }); } }));

let prefs: any;
let brief: any;
let schedule: any;

import { notifyAgentRun, notifyDiscussion, notifyGroupChange, notifyPayment, notifyResult, weakTopicNames } from '../../src/services/notification/eventNotifications';
import { messagePreview } from '../../src/services/notification/messageNotifications';
import { chooseReminder, proactiveCompanion, reminderGapDays } from '../../src/core/companion/ProactiveCompanion';
import { externalChannels } from '../../src/core/workflow/jobs/NotificationWorker';

jest.mock('../../src/core/notifications/EmailNotificationService', () => ({ emailNotificationService: {} }));
jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

const NONE = { status: 'NONE', date: null, stage: null, daysRemaining: null, sourceUrl: null } as any;
const facts = (o: any = {}) => ({ examName: 'GATE', examDate: NONE, today: '2026-12-29', schedule: {}, recommendations: [], ...o });

beforeEach(() => {
  sent.length = 0;
  prefs = { timezone: 'Asia/Kolkata', quietHours: undefined };
  brief = { scope: { label: 'GATE' }, examDate: NONE, recommendations: [] };
  schedule = {};
});

describe('results', () => {
  it('gives the test name, marks, percentage, weak topics and the exact result', async () => {
    await notifyResult({ userId: 'u', attemptId: 'a1', kind: 'quiz', title: 'Algebra', score: 7.333, maxMarks: 10, weakTopics: ['Sets'], actionUrl: '/quiz/attempts/a1' });
    expect(sent[0]).toMatchObject({
      dedupeKey: 'result-quiz-a1', title: 'Result: Algebra', body: 'You scored 7.33 out of 10 (73%). Work on Sets.',
      actionUrl: '/quiz/attempts/a1', metadata: { score: 7.333, maxMarks: 10, percentage: 73 },
    });
  });
  it('a negative score is shown as marks, without a negative percentage', async () => {
    await notifyResult({ userId: 'u', attemptId: 'a', kind: 'quiz', title: 'T', score: -2, maxMarks: 10, weakTopics: [], actionUrl: '/x' });
    expect(sent[0].body).toBe('You scored -2 out of 10.');
  });
  it('names a weak topic only when enough questions were asked', () => {
    expect(weakTopicNames([
      { topic: 'Sets', correct: 1, total: 4 }, { topic: 'Logic', correct: 0, total: 1 },
      { topic: 'Graphs', correct: 4, total: 4 }, { topic: 'General', correct: 0, total: 9 },
    ])).toEqual(['Sets']);
  });
});

describe('people', () => {
  it('nobody is told about their own action', async () => {
    await notifyDiscussion('reply', 'me', 'me', { id: 'd', title: 'T', responseId: 'r' });
    await notifyGroupChange('joined', { id: 'g', name: 'G' }, 'me', 'me', 1);
    expect(sent).toHaveLength(0);
  });
  it('attachments and encrypted messages have a readable preview', () => {
    expect(messagePreview('', 2)).toBe('Sent an attachment');
    expect(messagePreview('e2ee:v1:abc')).toBe('Open the chat to read it.');
  });
});

describe('payments and agent tasks', () => {
  it('states what was paid and until when, once per order', async () => {
    await notifyPayment('succeeded', 'u', { orderId: 'o1', planName: 'Pro', amountRupees: 499, until: Date.parse('2027-01-29T00:00:00Z') });
    expect(sent[0]).toMatchObject({ dedupeKey: 'payment-succeeded-o1', category: 'payment', body: '₹499 received for Pro. Active until 29 January 2027.' });
  });
  it('announces only a long task that ended by itself', async () => {
    const run = { runId: 'r', userId: 'u', sessionId: 's', createdAt: 0, completedAt: 90_000 };
    await notifyAgentRun({ ...run, status: 'cancelled' });
    await notifyAgentRun({ ...run, status: 'completed', completedAt: 5_000 });
    expect(sent).toHaveLength(0);
    await notifyAgentRun({ ...run, status: 'completed' });
    expect(sent[0].actionUrl).toBe('/chat?session=s');
  });
});

describe('reminders', () => {
  const date = (status: string, daysRemaining: number) => ({ ...NONE, status, date: '2027-01-05', daysRemaining });

  it('says whether an exam date is official, tentative or the student\'s own', () => {
    expect(chooseReminder(facts({ examDate: date('OFFICIAL', 7) }))!.title).toBe('GATE is in 7 days');
    expect(chooseReminder(facts({ examDate: date('TENTATIVE', 7) }))!).toMatchObject({ title: 'GATE may be in 7 days', body: expect.stringContaining('tentative') });
    expect(chooseReminder(facts({ examDate: date('STUDENT', 7) }))!.title).toBe('Your target date is in 7 days');
  });
  it('counts only real open tasks', () => {
    const r = chooseReminder(facts({ schedule: {
      '2026-12-28': [{ title: 'Old', completed: false }, { title: 'Done', completed: true }],
      '2026-12-29': [{ title: 'Graphs' }, { title: 'Rest', type: 'break' }],
    } }))!;
    expect(r).toMatchObject({ title: '1 task in your plan today', body: 'First: Graphs. 1 from earlier is still open.' });
  });
  it('says nothing when there is nothing to say', () => {
    expect(chooseReminder(facts())).toBeNull();
    expect(chooseReminder(facts({ recommendations: [{ id: 'x', kind: 'NEXT_STEP', reason: '', speech: ['x'], actions: [] }] }))).toBeNull();
  });
  it('respects the frequency, the switch and quiet hours', async () => {
    expect(reminderGapDays({})).toBe(1);
    expect(reminderGapDays({ frequency: 'Weekly' })).toBe(7);
    expect(reminderGapDays({ frequency: 'off' })).toBeNull();
    expect(reminderGapDays({ reminder: false })).toBeNull();
    schedule = { '2026-12-29': [{ title: 'Graphs' }] };
    const noon = new Date('2026-12-29T06:30:00Z');
    prefs.quietHours = { start: '00:00', end: '23:59' };
    expect((await proactiveCompanion.evaluateUser('u', noon)).triggered).toBe(false);
    prefs.quietHours = undefined;
    expect((await proactiveCompanion.evaluateUser('u', noon)).triggered).toBe(true);
    expect(sent[0]).toMatchObject({ dedupeKey: 'reminder-2026-12-29', actionUrl: '/planner' });
  });
});

it('only critical notifications go further than push', () => {
  expect(externalChannels({ priority: 'high' } as any)).toEqual(['push']);
  expect(externalChannels({ priority: 'critical' } as any)).toContain('email');
});
