import { useEffect, useRef, useState } from 'react';
import { BellOff, CheckCheck, Loader2, WifiOff } from 'lucide-react';
import { cn } from '../../lib/utils';
import { filterByTab, groupNotificationsByDate, NOTIFICATION_TABS, type NotificationTab } from '../../lib/notificationMeta';
import { useNotificationStore } from '../../lib/store/useNotificationStore';
import { NotificationItem } from './NotificationItem';

/** Filters apply to what is loaded, so a sparse one looks further back, but not through the whole inbox. */
const ENOUGH = 8;
const LOOK_BACK_PAGES = 4;

export function NotificationTabs({ tab, onChange, idPrefix }: { tab: NotificationTab; onChange: (t: NotificationTab) => void; idPrefix: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const select = (index: number) => {
    const next = NOTIFICATION_TABS[(index + NOTIFICATION_TABS.length) % NOTIFICATION_TABS.length];
    onChange(next.id);
    const button = bar.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${next.id}`);
    button?.focus();
    button?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };
  return (
    <div
      ref={bar}
      role="tablist"
      aria-label="Filter notifications"
      className="scrollbar-none flex gap-0.5 overflow-x-auto px-2 [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-28px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {NOTIFICATION_TABS.map((t, i) => (
        <button
          key={t.id}
          id={`${idPrefix}-tab-${t.id}`}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={tab === t.id ? 0 : -1}
          onClick={(e) => { onChange(t.id); e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }}
          onKeyDown={(e) => {
            const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: NOTIFICATION_TABS.length - 1 }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            select(to);
          }}
          className={cn(
            'relative shrink-0 cursor-pointer px-2.5 pb-3 pt-1.5 text-[13px] font-medium transition-colors after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500',
            tab === t.id
              ? 'text-slate-900 after:bg-primary-600 dark:text-white dark:after:bg-[#c8e558]'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function MarkAllRead({ className }: { className?: string }) {
  const unread = useNotificationStore((s) => s.unreadCount);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  if (!unread) return null;
  return (
    <button
      type="button"
      onClick={() => void markAllAsRead()}
      className={cn('inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white', className)}
    >
      <CheckCheck className="size-4" aria-hidden="true" /> Mark all read
    </button>
  );
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return online;
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading notifications">
      {[70, 55, 80, 60, 65].map((width, i) => (
        <div key={i} className="flex animate-pulse gap-3 px-4 py-3.5 motion-reduce:animate-none">
          <div className="size-9 shrink-0 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 rounded bg-slate-100 dark:bg-white/[0.06]" style={{ width: `${width}%` }} />
            <div className="h-2.5 w-[88%] rounded bg-slate-100 dark:bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Message({ icon: Icon, title, text, onRetry }: { icon: typeof BellOff; title: string; text: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <Icon className="size-6 text-slate-400 dark:text-slate-500" strokeWidth={1.5} aria-hidden="true" />
      <p className="mt-3 text-[14px] font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mt-1 max-w-[34ch] text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-4 h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-[12.5px] font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary-500 dark:border-white/15 dark:text-white dark:hover:bg-white/5">
          Try again
        </button>
      )}
    </div>
  );
}

/** The inbox itself, shared by the bell and the full page. */
export function NotificationList({ tab, idPrefix, onOpen, className }: { tab: NotificationTab; idPrefix: string; onOpen?: () => void; className?: string }) {
  const { notifications, hasLoaded, isLoading, isLoadingMore, hasMore, error, refresh, loadMore } = useNotificationStore();
  const online = useOnline();
  const items = filterByTab(notifications, tab);
  const { empty, hint } = NOTIFICATION_TABS.find((t) => t.id === tab)!;

  const lookedBack = useRef({ tab, pages: 0 });
  if (lookedBack.current.tab !== tab) lookedBack.current = { tab, pages: 0 };
  const searching = hasLoaded && hasMore && items.length < ENOUGH && lookedBack.current.pages < LOOK_BACK_PAGES;
  useEffect(() => {
    if (!searching || isLoadingMore || error) return;
    lookedBack.current.pages++;
    void loadMore();
  }, [searching, isLoadingMore, error, loadMore, notifications.length]);

  let content;
  if (!hasLoaded && (isLoading || !error)) content = <Skeleton />;
  else if (!notifications.length && (error || !online)) {
    content = online
      ? <Message icon={BellOff} title="We couldn’t load your notifications" text="Nothing is lost. Please try again in a moment." onRetry={() => void refresh()} />
      : <Message icon={WifiOff} title="You’re offline" text="Your notifications will load when you’re connected again." />;
  } else if (!items.length) content = searching || isLoadingMore ? <Skeleton /> : <Message icon={BellOff} title={empty} text={hint} />;
  else {
    content = groupNotificationsByDate(items).map(([label, group]) => (
      <section key={label} aria-label={label}>
        <h3 className="px-5 pb-1.5 pt-4 text-[12px] font-semibold text-slate-500 dark:text-slate-400">{label}</h3>
        <ul className="space-y-0.5 px-2 pb-1">
          {group.map((n) => <NotificationItem key={n.id} notification={n} onOpen={onOpen} />)}
        </ul>
      </section>
    ));
  }

  return (
    <div id={`${idPrefix}-panel`} role="tabpanel" aria-labelledby={`${idPrefix}-tab-${tab}`} className={className}>
      {notifications.length > 0 && (error || !online) && (
        <p role="status" className="flex items-center justify-between gap-3 border-b border-slate-100 bg-amber-50 px-4 py-2 text-[12.5px] text-amber-900 dark:border-white/5 dark:bg-amber-400/10 dark:text-amber-200">
          {online ? error : 'You’re offline. Showing what was loaded before.'}
          {online && <button type="button" onClick={() => void refresh()} className="shrink-0 cursor-pointer font-semibold underline underline-offset-2">Try again</button>}
        </p>
      )}
      {content}
      {items.length > 0 && hasMore && (
        <div className="flex justify-center px-4 py-4">
          <button type="button" disabled={isLoadingMore} onClick={() => void loadMore()} className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-slate-300 dark:hover:bg-white/10">
            {isLoadingMore && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {isLoadingMore ? 'Loading' : 'Show older'}
          </button>
        </div>
      )}
    </div>
  );
}
