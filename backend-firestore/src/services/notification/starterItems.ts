import { db } from '../../config/firebase';
import { userProfileService } from '../userProfile.service';
import { notificationService, type InAppNotification } from './notification.service';
import { logger } from '../../utils/logger';

/** The first items in a new inbox. Only steps that are really still open, never an advert for a feature. */

type Starter = Omit<InAppNotification, 'userId'> & { id: string };

const WELCOME: Starter = {
  id: 'starter-0', category: 'system', type: 'welcome', priority: 'medium',
  title: 'Welcome to Sadhya', body: 'Your account is ready.', actionUrl: '/dashboard',
};
const PROFILE: Starter = {
  id: 'starter-1', category: 'learning', type: 'profile', priority: 'medium',
  title: 'Choose your exam or class', body: 'Your books, tests and plan are picked from it.', actionUrl: '/onboarding',
};
const BASELINE: Starter = {
  id: 'starter-2', category: 'learning', type: 'assessment', priority: 'medium',
  title: 'Take the short starting check', body: 'It shows which topics to begin with.', actionUrl: '/baseline-assessment',
};

export async function starterItems(userId: string): Promise<Starter[]> {
  const [user, profile] = await Promise.all([
    db.collection('users').doc(userId).get().then((d) => d.data()).catch(() => null),
    userProfileService.getProfile(userId),
  ]);
  if (user?.productRole === 'teacher') return [WELCOME];
  if (!profile?.targetExam) return [WELCOME, PROFILE];
  return (profile as any).baselineCompleted ? [WELCOME] : [WELCOME, BASELINE];
}

const RECHECK_MS = 10 * 60_000;
const lastChecked = new Map<string, number>();

/** Older inboxes hold starter items for steps long done. Marks those read; true if any changed. */
export async function settleStarters(userId: string, items: { id: string; isRead?: boolean; read?: boolean }[]): Promise<boolean> {
  const open = new Set(items.filter((i) => /^starter-[1-4]$/.test(i.id) && !i.isRead && !i.read).map((i) => i.id));
  if (!open.size || Date.now() - (lastChecked.get(userId) ?? 0) < RECHECK_MS) return false;
  if (lastChecked.size > 5000) lastChecked.clear();
  lastChecked.set(userId, Date.now());
  try {
    const has = async (collection: string) => !(await db.collection(collection).where('userId', '==', userId).limit(1).get()).empty;
    const profile: any = open.has('starter-1') || open.has('starter-2') ? await userProfileService.getProfile(userId) : null;
    const done: string[] = [];
    if (open.has('starter-1') && profile?.targetExam) done.push('starter-1');
    if (open.has('starter-2') && profile?.baselineCompleted) done.push('starter-2');
    if (open.has('starter-3') && await has('notebooks')) done.push('starter-3');
    if (open.has('starter-4') && await has('chat_sessions')) done.push('starter-4');
    if (done.length) await notificationService.markDone(userId, done);
    // Their exam is chosen now, so the next open step takes its place.
    if (done.includes('starter-1') && !profile?.baselineCompleted) await notificationService.createNotificationOnce({ ...BASELINE, userId }, BASELINE.id);
    return done.length > 0;
  } catch (error: any) {
    logger.warn('[Notification] Could not check the starter items', { error: error?.message });
    return false;
  }
}
