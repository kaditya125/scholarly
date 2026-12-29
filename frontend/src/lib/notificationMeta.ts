import type React from 'react';
import {
  Sparkles,
  UserCheck,
  GraduationCap,
  Brain,
  UserPlus,
  Users,
  Briefcase,
  Bot,
  MessageCircle,
  AtSign,
  Award,
  Clock,
  Shield,
  Headphones,
  Calendar,
  CheckCircle2,
  BookOpen,
  Megaphone,
  AlertCircle,
} from 'lucide-react';
import type { NotificationPayload } from './api/notifications';

export interface NotificationTypeVisual {
  icon: React.ElementType;
  bg: string;
  text: string;
  label: string;
}

export const NOTIFICATION_TYPE_CONFIG: Record<string, NotificationTypeVisual> = {
  welcome: { icon: Sparkles, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'Onboarding' },
  success: { icon: Sparkles, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'Update' },
  info: { icon: GraduationCap, bg: 'bg-indigo-500/10 dark:bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-400', label: 'Info' },
  education: { icon: BookOpen, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Learning' },
  assistant: { icon: Bot, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'AI Tutor' },
  account: { icon: UserCheck, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Account' },
  profile: { icon: GraduationCap, bg: 'bg-indigo-500/10 dark:bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-400', label: 'Academic Profile' },
  assessment: { icon: Brain, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Assessment' },
  friend_request: { icon: UserPlus, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'Peer Request' },
  friend_accepted: { icon: UserCheck, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Connected' },
  'dm.received': { icon: MessageCircle, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Direct Message' },
  chat: { icon: MessageCircle, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Chat Message' },
  study_group_invitation: { icon: Users, bg: 'bg-indigo-500/10 dark:bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-400', label: 'Study Circle' },
  study_group_added: { icon: Users, bg: 'bg-indigo-500/10 dark:bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-400', label: 'Study Group' },
  class_announcement: { icon: Megaphone, bg: 'bg-amber-500/10 dark:bg-amber-500/20', text: 'text-amber-600 dark:text-amber-400', label: 'Class Update' },
  class_reply: { icon: MessageCircle, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Class Reply' },
  team_invitation: { icon: Briefcase, bg: 'bg-amber-500/10 dark:bg-amber-500/20', text: 'text-amber-600 dark:text-amber-400', label: 'Team Invite' },
  podcast_ready: { icon: Headphones, bg: 'bg-purple-500/10 dark:bg-purple-500/20', text: 'text-purple-600 dark:text-purple-400', label: 'Podcast Ready' },
  'podcast.failed': { icon: AlertCircle, bg: 'bg-rose-500/10 dark:bg-rose-500/20', text: 'text-rose-600 dark:text-rose-400', label: 'Podcast Issue' },
  'notebook.ready': { icon: BookOpen, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Notebook Ready' },
  'automation.message': { icon: Sparkles, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Study Update' },
  PROACTIVE_COMPANION: { icon: Bot, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'Study Companion' },
  test_scheduled: { icon: Calendar, bg: 'bg-amber-500/10 dark:bg-amber-500/20', text: 'text-amber-600 dark:text-amber-400', label: 'Scheduled Test' },
  quiz_completed: { icon: CheckCircle2, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Quiz Completed' },
  ai_message: { icon: Bot, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'AI Tutor' },
  mention: { icon: AtSign, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Mention' },
  achievement: { icon: Award, bg: 'bg-amber-500/10 dark:bg-amber-500/20', text: 'text-amber-600 dark:text-amber-400', label: 'Milestone' },
  reminder: { icon: Clock, bg: 'bg-orange-500/10 dark:bg-orange-500/20', text: 'text-orange-600 dark:text-orange-400', label: 'Study Reminder' },
  social: { icon: MessageCircle, bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-400', label: 'Social' },
  learning: { icon: BookOpen, bg: 'bg-blue-500/10 dark:bg-blue-500/20', text: 'text-blue-600 dark:text-blue-400', label: 'Learning' },
  ai: { icon: Bot, bg: 'bg-[#8ba32b]/10 dark:bg-[#c8e558]/10', text: 'text-[#8ba32b] dark:text-[#c8e558]', label: 'AI' },
  security: { icon: Shield, bg: 'bg-rose-500/10 dark:bg-rose-500/20', text: 'text-rose-600 dark:text-rose-400', label: 'Security' },
  system: { icon: Shield, bg: 'bg-slate-500/10 dark:bg-slate-500/20', text: 'text-slate-600 dark:text-slate-400', label: 'System' },
};

export function getNotificationVisual(n: Pick<NotificationPayload, 'type' | 'category'>): NotificationTypeVisual {
  return NOTIFICATION_TYPE_CONFIG[n.type] || NOTIFICATION_TYPE_CONFIG[n.category] || NOTIFICATION_TYPE_CONFIG.system;
}

export function groupNotificationsByDate(
  items: NotificationPayload[],
  thisWeekLabel = 'EARLIER THIS WEEK',
): Array<[string, NotificationPayload[]]> {
  const groups: Record<string, NotificationPayload[]> = {
    TODAY: [],
    YESTERDAY: [],
    [thisWeekLabel]: [],
    'LAST WEEK': [],
    OLDER: [],
  };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const weekStart = todayStart - 6 * 86400000;
  const lastWeekStart = todayStart - 13 * 86400000;

  items.forEach((item) => {
    const d = item.createdAt ? new Date(item.createdAt).getTime() : now.getTime();
    if (d >= todayStart) groups.TODAY.push(item);
    else if (d >= yesterdayStart) groups.YESTERDAY.push(item);
    else if (d >= weekStart) groups[thisWeekLabel].push(item);
    else if (d >= lastWeekStart) groups['LAST WEEK'].push(item);
    else groups.OLDER.push(item);
  });

  return Object.entries(groups).filter(([, list]) => list.length > 0);
}
