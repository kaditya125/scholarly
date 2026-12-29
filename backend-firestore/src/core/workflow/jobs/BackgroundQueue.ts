import { Queue } from 'bullmq';
import { redactUrlCredentials } from '../../../utils/redactUrl';
import { env } from '../../../config/env';
import { logger } from '../../../utils/logger';
import { NotificationPayload } from '../../notifications/NotificationEngine';

// Job Payload Interfaces
export interface WorkflowPostExecutionPayload {
  userId: string;
  traceId?: string;
  executionTime: number;
  shouldBypassMemory: boolean;
  req: any; // Serialized WorkflowRequest
  finalReply: string;
}

export interface SessionGenerateTitlePayload {
  sessionId: string;
  messages: any[]; // Serialized messages
}

export interface GenericJobPayload {
  [key: string]: any;
}

// Guard helpers shared with the worker classes — kept inline here so a stale
// edit in one file can't drift from the others. The two rules:
//   1) REDIS_URL must be set (no silent localhost fallback — it lies about
//      whether a broker is reachable and burns 30 minutes the first time a
//      dev box has Memurai 3.x answering on :6379, which is what was happening
//      in the boot log: "Redis version needs to be greater or equal than 5.0.0
//      Current: 3.0.504" / "ERR unknown command 'HELLO'" on every retry).
//   2) DISABLE_WORKERS=true short-circuits everything (test runs, smoke tests,
//      CI without a Redis sidecar, dev boxes that don't need queue traffic).
export const isQueueBrokerEnabled = (): boolean =>
  Boolean(env.REDIS_URL) && process.env.DISABLE_WORKERS !== 'true';

const queueBrokerDisabledReason = (): string =>
  !env.REDIS_URL
    ? 'REDIS_URL not set'
    : process.env.DISABLE_WORKERS === 'true'
      ? 'DISABLE_WORKERS=true'
      : 'unknown';

export class BackgroundQueue {
  public queue: Queue | null;
  public mediaQueue: Queue | null;
  public notificationQueue: Queue | null;
  public scheduledNotificationQueue: Queue | null;

  constructor() {
    if (!isQueueBrokerEnabled()) {
      // All enqueue* methods already null-check `this.queue` etc., so safe to
      // leave null and turn every enqueue call into a silent no-op until a
      // broker is configured.
      this.queue = null;
      this.mediaQueue = null;
      this.notificationQueue = null;
      this.scheduledNotificationQueue = null;
      logger.info(
        `[BackgroundQueue] Skipping Redis connection (${queueBrokerDisabledReason()}). ` +
        'All enqueue* calls become no-ops. To enable workers, set REDIS_URL to a Redis ≥ 6.0 ' +
        'instance (BullMQ uses HELLO at init and fails on 3.x/5.x).'
      );
      return;
    }
    const connection = { url: env.REDIS_URL! };
    this.queue = new Queue('background-jobs', { connection });
    this.mediaQueue = new Queue('media-jobs', { connection });
    this.notificationQueue = new Queue(process.env.NOTIFICATION_QUEUE_NAME || 'notification-jobs', { connection });
    this.scheduledNotificationQueue = new Queue('scheduled-notifications', { connection });
    logger.info(`[BackgroundQueue] Initialized. Queue name: ${process.env.NOTIFICATION_QUEUE_NAME || 'notification-jobs'}. Connecting to ${redactUrlCredentials(env.REDIS_URL)}`);
  }

  async enqueueWorkflowPostExecution(payload: WorkflowPostExecutionPayload, retries = 3, backoffMs = 1000): Promise<void> {
    if (!this.queue) return;
    await this.queue.add('workflow.post_execution', payload, {
      attempts: retries,
      backoff: { type: 'exponential', delay: backoffMs },
      removeOnComplete: true,
      removeOnFail: 100
    });
  }

  async enqueueSessionGenerateTitle(payload: SessionGenerateTitlePayload, retries = 3, backoffMs = 1000): Promise<void> {
    if (!this.queue) return;
    await this.queue.add('session.generateTitle', payload, {
      attempts: retries,
      backoff: { type: 'exponential', delay: backoffMs },
      removeOnComplete: true,
      removeOnFail: 100
    });
  }

  async enqueueGeneric(jobName: string, payload: GenericJobPayload, retries = 3, backoffMs = 5000, delayMs = 0): Promise<void> {
    if (!this.queue) return;
    await this.queue.add(jobName, payload, {
      attempts: retries,
      backoff: { type: 'exponential', delay: backoffMs },
      removeOnComplete: true,
      removeOnFail: 100,
      delay: delayMs
    });
  }

  async enqueueMediaJob(jobName: string, payload: GenericJobPayload, retries = 3, backoffMs = 5000): Promise<void> {
    if (!this.mediaQueue) return;
    await this.mediaQueue.add(jobName, payload, {
      attempts: retries,
      backoff: { type: 'exponential', delay: backoffMs },
      removeOnComplete: true,
      removeOnFail: 100
    });
  }

  async enqueueNotification(payload: NotificationPayload, retries = 3, backoffMs = 1000, delayMs = 0): Promise<void> {
    if (!this.notificationQueue) return this.deliverInApp(payload, queueBrokerDisabledReason());
    try {
      await this.notificationQueue.add('notification.process', payload, {
        attempts: retries,
        backoff: { type: 'exponential', delay: backoffMs },
        removeOnComplete: true,
        removeOnFail: 100,
        delay: delayMs
      });
    } catch (error: any) {
      await this.deliverInApp(payload, error?.message || 'enqueue failed');
    }
  }

  /** No broker, or it refused the job (e.g. quota): the inbox needs neither, so the student still gets it. */
  private async deliverInApp(payload: NotificationPayload, reason: string): Promise<void> {
    if (payload.inAppId) return; // only its push or email was waiting
    logger.warn(`[BackgroundQueue] Notification ${payload.type} delivered in-app only (${reason})`);
    // Required lazily: the service reaches Firestore, which importing the queue must not do.
    const { notificationService } = require('../../../services/notification/notification.service');
    await notificationService.notifyInApp(payload);
  }

  async close(): Promise<void> {
    try {
      if (this.queue) await this.queue.close();
      if (this.mediaQueue) await this.mediaQueue.close();
      if (this.notificationQueue) await this.notificationQueue.close();
      if (this.scheduledNotificationQueue) await this.scheduledNotificationQueue.close();
    } catch (e: any) {
      logger.warn('[BackgroundQueue] Closed queues (suppressed Redis error during shutdown)');
    }
  }
}

// Re-export the guard helpers so the worker classes can import them with
// zero risk of drift between queue and worker behavior.
export { queueBrokerDisabledReason };

export const backgroundQueue = new BackgroundQueue();
