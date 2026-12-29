import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import type { NotificationTab } from '../lib/notificationMeta';
import { useNotificationStore } from '../lib/store/useNotificationStore';
import { useNotificationsSync } from '../lib/hooks/useNotificationsSync';
import { MarkAllRead, NotificationList, NotificationTabs } from '../components/notifications/NotificationList';

export default function Notifications() {
  const [tab, setTab] = useState<NotificationTab>('all');
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  useNotificationsSync();

  return (
    <div className="mx-auto w-full max-w-3xl px-0 pb-16 pt-4 font-sans sm:px-6 sm:pt-8">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-4">
        <h1 className="mr-auto text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
          Notifications
          {unreadCount > 0 && <span className="ml-3 text-[13.5px] font-normal tracking-normal text-slate-500 dark:text-slate-400">{unreadCount} unread</span>}
        </h1>
        <MarkAllRead />
        <Link
          to="/settings?tab=notifications"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <Settings className="size-4" aria-hidden="true" /> Settings
        </Link>
      </header>
      <div className="overflow-hidden border-y border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#161619] sm:rounded-2xl sm:border">
        <div className="border-b border-slate-200/80 px-1 pt-2 dark:border-white/[0.08]">
          <NotificationTabs tab={tab} onChange={setTab} idPrefix="page" />
        </div>
        <NotificationList tab={tab} idPrefix="page" className="min-h-[320px]" />
      </div>
    </div>
  );
}
