import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Settings, X } from 'lucide-react';
import { cn } from '../lib/utils';
import type { NotificationTab } from '../lib/notificationMeta';
import { useNotificationStore } from '../lib/store/useNotificationStore';
import { useNotificationsSync } from '../lib/hooks/useNotificationsSync';
import { OPEN_NOTIFICATIONS_EVENT } from '../lib/companionGuide';
import { MarkAllRead, NotificationList, NotificationTabs } from './notifications/NotificationList';
import { SeeAllStrip } from './notifications/SeeAllStrip';

const ICON_BUTTON = 'flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white';

/** The bell in the header. On phones its panel fills the screen. */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<NotificationTab>('all');
  const [place, setPlace] = useState<CSSProperties>({});
  const bell = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const hasLoaded = useNotificationStore((s) => s.hasLoaded);
  useNotificationsSync();

  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) bell.current?.focus();
  }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, show);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, show);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    // Drawn over the whole app, so nothing in the header can clip it; it only borrows the bell's position.
    const update = () => {
      const rect = bell.current?.getBoundingClientRect();
      if (rect) setPlace({ '--top': `${Math.round(rect.bottom + 8)}px`, '--right': `${Math.max(12, Math.round(window.innerWidth - rect.right - 8))}px` } as CSSProperties);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !bell.current?.contains(target)) close();
    };
    // On the document, not the panel: focus can leave the panel when a pressed button goes away.
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') close(true); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, close]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const stops = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]):not([tabindex="-1"])')];
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };

  return (
    <>
      <button
        ref={bell}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        title={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'relative flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-primary-500',
          open
            ? 'bg-slate-200/70 text-slate-900 dark:bg-white/10 dark:text-white'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white',
        )}
      >
        <Bell className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-slate-50 dark:bg-[#c8e558] dark:text-slate-950 dark:ring-[#131314]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panel}
              role="dialog"
              aria-label="Notifications"
              tabIndex={-1}
              onKeyDown={onKeyDown}
              style={place}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className={cn(
                'fixed inset-0 z-[100] flex flex-col bg-white font-sans outline-none dark:bg-[#161619]',
                'sm:inset-auto sm:right-[var(--right)] sm:top-[var(--top)] sm:h-[min(660px,calc(100dvh-var(--top)-16px))] sm:w-[432px]',
                'sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-lg dark:sm:border-white/10',
              )}
            >
              <header className="flex shrink-0 items-center gap-1 pb-2 pl-5 pr-3 pt-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[18px] font-semibold leading-6 tracking-[-0.01em] text-slate-900 dark:text-white">Notifications</h2>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{unreadCount > 0 ? `${unreadCount} unread` : hasLoaded ? 'You’re all caught up' : 'Your messages and study updates'}</p>
                </div>
                <MarkAllRead />
                <Link to="/settings?tab=notifications" onClick={() => close()} aria-label="Notification settings" title="Notification settings" className={ICON_BUTTON}>
                  <Settings className="size-4" aria-hidden="true" />
                </Link>
                <button type="button" onClick={() => close(true)} aria-label="Close notifications" className={cn(ICON_BUTTON, 'sm:hidden')}>
                  <X className="size-[18px]" aria-hidden="true" />
                </button>
              </header>
              <div className="shrink-0 border-b border-slate-200/80 px-1 pt-1 dark:border-white/[0.08]">
                <NotificationTabs tab={tab} onChange={setTab} idPrefix="bell" />
              </div>
              <NotificationList tab={tab} idPrefix="bell" onOpen={() => close()} className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain" />
              <SeeAllStrip onOpen={() => close()} />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
