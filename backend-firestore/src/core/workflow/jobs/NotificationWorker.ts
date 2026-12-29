import { Worker, Job } from 'bullmq';
import { env } from '../../../config/env';
import { logger } from '../../../utils/logger';
import { NotificationPayload, NotificationValidator, NotificationLogger, NotificationAnalytics } from '../../notifications/NotificationEngine';
import { notificationService } from '../../../services/notification/notification.service';
import { deviceService } from '../../../services/notification/device.service';
import { templateEngine } from '../../notifications/templates/TemplateEngine';
import { SchedulingEngine } from '../../notifications/SchedulingEngine';
import { deliveryOrchestrator } from '../../notifications/DeliveryOrchestrator';
import { createClient } from 'redis';
import { db } from '../../../config/firebase'; // 'admin' is not exported, we use getFirestore or admin messaging
import * as admin from 'firebase-admin';
import { isQueueBrokerEnabled, queueBrokerDisabledReason } from './BackgroundQueue';
import { noteRedisError, scheduleQuotaRecovery } from '../../../services/redisQuota';

/** How often to scan for jobs whose worker died mid-flight. See the note at the use site. */
const STALLED_INTERVAL_MS = Number(process.env.BULLMQ_STALLED_INTERVAL_MS || 300_000);

/**
 * Where a notification may go besides the inbox. A fixed rule, not a model: titles and bodies can be
 * private, and a fact must arrive as it was written.
 */
export function externalChannels(payload: Pick<NotificationPayload, 'priority'>): ('push' | 'email' | 'whatsapp' | 'sms')[] {
  return payload.priority === 'critical' ? ['push', 'email', 'whatsapp', 'sms'] : ['push'];
}

class NotificationWorker {
  private worker: Worker | null = null;
  private redisClient: ReturnType<typeof createClient> | null = null;

  /** True only when a BullMQ Worker is actually attached and draining the queue. */
  get isDraining(): boolean {
    return this.worker !== null;
  }

  constructor() {
    // When the broker is disabled we skip BOTH the BullMQ.Worker (job dispatcher)
    // and the standalone redis client (anti-spam rate limiter is co-located with
    // messages, so it makes no sense to keep one without the other). 'skipped'
    // notifications fall back to in-process EventBus paths in NotificationEngine.
    if (!isQueueBrokerEnabled()) {
      logger.info(
        `[NotificationWorker] Skipping BullMQ + redis anti-spam cache (${queueBrokerDisabledReason()}). ` +
        'Notifications will be processed via in-memory paths only.'
      );
      return;
    }

    const connection = { url: env.REDIS_URL! };
    this.redisClient = createClient({ url: connection.url });
    // Unconditional logging here produced most of the flood: this client emits on every
    // rejection, and while over quota that is every operation. The breaker de-duplicates.
    this.redisClient.on('error', (err: any) => {
      if (!noteRedisError(err, 'NotificationWorker.antiSpam')) {
        console.error('[NotificationWorker] Redis error:', err?.message ?? err);
      }
    });
    this.redisClient.connect().catch(e => logger.error('[NotificationWorker] Redis connect error', e));

    const worker: Worker = new Worker(
      process.env.NOTIFICATION_QUEUE_NAME || 'notification-jobs',
      async (job: Job) => {
        try {
          if (job.name === 'notification.process') {
            await this.handleProcessNotification(job.data as NotificationPayload, job.id);
          }
        } catch (error) {
          logger.error(`[NotificationWorker] Job ${job.id} failed`, { error });
          throw error;
        }
      },
      {
        connection,
        concurrency: 5,
        // ─── Upstash-friendly settings ───────────────────────────────────────
        // stalledInterval: how often (ms) to check for stalled jobs.
        // Default is 5 000 ms — far too aggressive for Upstash free tier.
        stalledInterval: STALLED_INTERVAL_MS,
        // ─── Upstash bills per REQUEST, and this check runs forever ─────────
        // Three workers checking every 30 s is ~8,600 checks/day, several Redis commands
        // each — on its own more than the 500k/month allowance this account has. The only
        // thing a shorter interval buys is faster recovery of a job whose worker died
        // mid-flight, which for notifications, media and background jobs is not worth
        // spending the entire budget on. Overridable for a plan with room.
        // lockDuration: how long (ms) a job lock is held before renewal.
        lockDuration: 60_000,      // 60 s lock → fewer EXPIRE calls
        // drainDelay: idle poll delay (ms) when the queue is empty.
        drainDelay: 300,
        // SECONDS, not milliseconds — BullMQ blocks this long on an empty queue and the
        // default is 5. The old comment here read "300 ms instead of the default 5 ms",
        // which had the unit wrong in both halves; the value is fine, the reasoning was not.
      }
    );
    this.worker = worker;

    this.redisClient.on('error', (err: any) => {
      // Same breaker as every other Redis consumer — see BackgroundWorker for why resume is
      // scheduled rather than left to a process restart.
      if (noteRedisError(err, 'NotificationWorker')) {
        worker.pause(true).catch(() => {});
        scheduleQuotaRecovery(() => { worker.resume(); }, 'NotificationWorker');
      }
    });

    worker.on('completed', (job) => {
      logger.debug(`[NotificationWorker] Job ${job.id} completed successfully`);
    });

    worker.on('failed', (job, err) => {
      logger.error(`[NotificationWorker] Job ${job?.id} completely failed`, { error: err.message });
    });

    worker.on('error', (err: any) => {
      // Third quota handler in this file; all of them now report through the one breaker so the
      // process says it once, and all of them schedule their own resume.
      if (noteRedisError(err, 'NotificationWorker.worker')) {
        worker.pause(true).catch(() => {});
        scheduleQuotaRecovery(() => { worker.resume(); }, 'NotificationWorker.worker');
        return;
      }
      logger.error(`[NotificationWorker] Worker error: ${err?.message || err}`);
    });
  }

  private async handleProcessNotification(rawPayload: any, jobId?: string): Promise<void> {
    try {
      const payload = NotificationValidator.validate(rawPayload);
      const preferences = await notificationService.getPreferences(payload.userId);

      // Security notifications can never be muted
      if (payload.category !== 'security' && preferences[payload.category] === false) {
        logger.info(`[NotificationWorker] Dropped notification ${payload.type} for user ${payload.userId} (muted by preference)`);
        NotificationAnalytics.trackFailed(payload, 'Muted by Preferences');
        return;
      }

      // The inbox comes first and is never delayed, limited or rewritten: only interruptions are.
      if (!payload.inAppId) {
        if (payload.templateId) {
          const rendered = templateEngine.render(payload.templateId, payload.templateVariables || {}, 'inApp');
          if (rendered) {
            if (rendered.title) payload.title = rendered.title;
            payload.body = rendered.body;
          }
        }
        // Falls back to the job's own id, so a retried job cannot write twice.
        const { id, duplicate } = await notificationService.createNotificationOnce(
          payload,
          payload.dedupeKey || payload.id || (jobId ? `job-${jobId}` : undefined),
        );
        if (duplicate) {
          logger.info(`[NotificationWorker] Skipping duplicate notification ${payload.type} (${id})`);
          return;
        }
        payload.inAppId = id;
        NotificationLogger.logCreated(payload);
        NotificationAnalytics.trackDelivered(payload);
      }

      const channels = externalChannels(payload).filter((ch) => {
        if (ch === 'push') return preferences.channels.push;
        if (ch === 'email') return preferences.channels.email && notificationService.emailAllowed(preferences, payload.category);
        if (ch === 'whatsapp') return preferences.channels.whatsapp && preferences.whatsappNumber;
        return preferences.channels.sms && preferences.phoneNumber;
      });
      const tokens = channels.includes('push') ? await deviceService.getTokens(payload.userId) : [];
      const others = channels.filter((ch) => ch !== 'push');
      if (!tokens.length && !others.length) return;

      const delayMs = SchedulingEngine.calculateDelay(payload.priority || 'low', preferences.quietHours, preferences.timezone);
      if (delayMs > 0) {
        const { backgroundQueue } = require('./BackgroundQueue');
        await backgroundQueue.enqueueNotification(payload, 3, 1000, delayMs);
        logger.info(`[NotificationWorker] Held push for ${payload.type} (user ${payload.userId}) for ${delayMs}ms: quiet hours.`);
        return;
      }

      // At most three interruptions of one kind a minute. The inbox already has every one of them.
      if (this.redisClient) {
        const rateLimitKey = `notif:ratelimit:${payload.userId}:${payload.type}`;
        const recentCount = await this.redisClient.incr(rateLimitKey);
        if (recentCount === 1) await this.redisClient.expire(rateLimitKey, 60);
        else if (recentCount > 3) {
          NotificationAnalytics.trackFailed(payload, 'Push rate limited');
          return;
        }
      }

      if (tokens.length) await this.sendPush(payload, payload.inAppId, tokens);
      if (others.length) await deliveryOrchestrator.routeDelivery(payload, others, preferences);
    } catch (error: any) {
      // Never the payload: it may hold private text.
      NotificationLogger.logFailed(error, { type: rawPayload?.type, userId: rawPayload?.userId });
      throw error;
    }
  }

  private async sendPush(payload: NotificationPayload, inAppId: string, tokens: string[]): Promise<void> {
    try {
      const rendered = payload.templateId
        ? templateEngine.render(payload.templateId, payload.templateVariables || {}, 'push')
        : null;
      const start = Date.now();
      const response = await admin.messaging().sendEachForMulticast({
        notification: { title: rendered?.title || payload.title, body: rendered?.body || payload.body },
        data: {
          type: payload.type,
          actionUrl: payload.actionUrl && /^\/(?![/\\])/.test(payload.actionUrl) ? payload.actionUrl : '',
          id: inAppId,
        },
        tokens,
      });
      await NotificationAnalytics.trackSent(payload, 'push', Date.now() - start, 0.0);

      const stale = tokens.filter((_, i) => ['messaging/invalid-registration-token', 'messaging/registration-token-not-registered']
        .includes((response.responses[i]?.error as any)?.code));
      stale.forEach((token) => { deviceService.unregisterToken(payload.userId, token).catch(() => {}); });
      logger.info(`[NotificationWorker] FCM Push sent to ${tokens.length - stale.length} devices for ${payload.userId}`);
    } catch (fcmErr) {
      logger.error(`[NotificationWorker] FCM Push failed for ${payload.userId}`, fcmErr);
    }
  }

  async close(): Promise<void> {
    try {
      if (this.worker) await this.worker.close();
    } catch (e: any) {
      logger.warn('[NotificationWorker] Closed worker (suppressed Redis error during shutdown)');
    }
    try {
      if (this.redisClient) await this.redisClient.quit();
    } catch (e: any) {
      // ignore quit error on quota limit
    }
  }
}

// Singleton instance
export let notificationWorker: NotificationWorker | null = null;

/**
 * Idempotent. Reports whether a Worker is actually attached to the queue, so a caller — and the
 * boot log — can distinguish "draining" from "constructed but inert".
 *
 * The log previously announced "Started processing queue" unconditionally, including when the
 * constructor had just bailed out because the broker was unavailable. That is exactly the kind of
 * line that hides a consumer gap: this worker was missing from the server bootstrap entirely, and
 * reading the boot log for it is how anyone would have noticed. A log claiming the queue is being
 * processed when it is not makes that check worthless, so it now states which is actually true.
 */
export function startNotificationWorker(): { draining: boolean } {
  if (!notificationWorker) {
    const started = new NotificationWorker();
    notificationWorker = started;
    const queueName = process.env.NOTIFICATION_QUEUE_NAME || 'notification-jobs';
    if (started.isDraining) {
      logger.info(`[NotificationWorker] Started processing queue: ${queueName}`);
    } else {
      logger.warn(
        `[NotificationWorker] NOT draining ${queueName} (${queueBrokerDisabledReason()}). ` +
        'Enqueued notifications will accumulate unprocessed until a broker is configured.'
      );
    }
    return { draining: started.isDraining };
  }
  return { draining: notificationWorker.isDraining };
}
