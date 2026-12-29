import type React from 'react';
import {
  AlertCircle, Bell, BookOpen, Bot, CalendarDays, ClipboardCheck, CreditCard, FileText, GraduationCap, Headphones,
  Lightbulb, Megaphone, MessageCircle, MessagesSquare, Shield, Sparkles, UserCheck, UserPlus, Users,
} from 'lucide-react';
import type { NotificationPayload } from './api/notifications';

type Kind = Pick<NotificationPayload, 'type' | 'category'>;

export const NOTIFICATION_TABS = [
  { id: 'all', label: 'All', empty: 'Nothing here yet', hint: 'Messages, results and study updates will show up here.' },
  { id: 'unread', label: 'Unread', empty: 'You’re all caught up', hint: 'New notifications will show up here.' },
  { id: 'messages', label: 'Messages', empty: 'No messages', hint: 'New messages from people and study groups will show up here.' },
  { id: 'connections', label: 'Connections', empty: 'No connection updates', hint: 'Requests, followers and group changes will show up here.' },
  { id: 'learning', label: 'Learning', empty: 'No learning updates', hint: 'Your plan, documents, podcasts and class updates will show up here.' },
  { id: 'results', label: 'Tests & results', empty: 'No results yet', hint: 'Your marks will show up here after a test.' },
  { id: 'system', label: 'System', empty: 'No system updates', hint: 'Account and payment updates will show up here.' },
] as const;

export type NotificationTab = (typeof NOTIFICATION_TABS)[number]['id'];

/** The one tab a notification belongs to, besides All and Unread. */
export function tabOf({ type, category }: Kind): NotificationTab {
  if (/^(dm\.|group\.)|^chat$/.test(type)) return 'messages';
  if (/^(result|assignment)\.|^(quiz_completed|assessment)$/.test(type)) return 'results';
  if (['system', 'security', 'payment', 'subscription'].includes(category)) return 'system';
  if (/^class[._]/.test(type)) return 'learning';
  return category === 'social' ? 'connections' : 'learning';
}

export function filterByTab(items: NotificationPayload[], tab: NotificationTab): NotificationPayload[] {
  return items.filter((n) => !n.isArchived && (tab === 'all' || (tab === 'unread' ? !n.isRead : tabOf(n) === tab)));
}

const ICONS: [RegExp, React.ElementType][] = [
  [/failed$/, AlertCircle],
  [/^group\./, MessagesSquare],
  [/^(dm\.|chat$|class_reply|discussion\.)/, MessageCircle],
  [/^(friend_request|follow$|class\.requested)/, UserPlus],
  [/^(friend_accepted|class\.accepted)/, UserCheck],
  [/^study_group/, Users],
  [/^class/, Megaphone],
  [/^(result|assignment)\.|^(quiz_completed|assessment)$/, ClipboardCheck],
  [/^(plan\.|exam\.|test_scheduled)/, CalendarDays],
  [/^podcast/, Headphones],
  [/^notebook/, FileText],
  [/^agent\./, Bot],
  [/^companion\./, Lightbulb],
  [/^payment\./, CreditCard],
  [/^profile$/, GraduationCap],
  [/^welcome$|^user\.welcome$/, Sparkles],
  [/^ai_message$/, MessageCircle],
  [/^security/, Shield],
];

export function notificationIcon({ type, category }: Kind): React.ElementType {
  return ICONS.find(([pattern]) => pattern.test(type))?.[1] ?? (category === 'learning' ? BookOpen : Bell);
}

const TONES: Record<string, string> = {
  messages: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  connections: 'bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
  learning: 'bg-primary-100 text-primary-600 dark:bg-[#c8e558]/15 dark:text-[#c8e558]',
  results: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  system: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
};

/** One colour per tab, so a row says what it is about before it is read. Red only for a failure. */
export function notificationTone(n: Kind): string {
  return /failed$/.test(n.type) ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300' : TONES[tabOf(n)];
}

const DAY = 86400000;

export function groupNotificationsByDate(items: NotificationPayload[], now = new Date()): [string, NotificationPayload[]][] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups: [string, NotificationPayload[]][] = [['Today', []], ['Yesterday', []], ['This week', []], ['Earlier', []]];
  for (const item of items) {
    const at = Date.parse(item.createdAt) || 0;
    groups[at >= today ? 0 : at >= today - DAY ? 1 : at >= today - 6 * DAY ? 2 : 3][1].push(item);
  }
  return groups.filter(([, list]) => list.length > 0);
}

/** "now", "5 min", "3 h", "Mon", "12 Dec". */
export function shortTime(createdAt: string, now = Date.now()): string {
  const at = Date.parse(createdAt);
  if (!at) return '';
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
  const date = new Date(at);
  if (now - at < 6 * DAY) return date.toLocaleDateString(undefined, { weekday: 'short' });
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
