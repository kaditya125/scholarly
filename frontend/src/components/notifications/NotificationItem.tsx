import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { NotificationPayload } from '../../lib/api/notifications';
import { actionStateFor, safeInternalPath } from '../../lib/notificationActions';
import { notificationIcon, notificationTone, shortTime } from '../../lib/notificationMeta';
import { useNotificationStore } from '../../lib/store/useNotificationStore';
import { PeerAvatar } from '../social/PeerAvatar';

const ANSWERED = { accepted: 'Accepted', declined: 'Declined', ignored: 'No longer open' } as const;

const BUTTON = 'inline-flex h-8 min-w-20 items-center justify-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors disabled:cursor-default disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500';

/** One line in the inbox. The text is the link; replies and dismissing are separate buttons beside it. */
export function NotificationItem({ notification: n, onOpen }: { notification: NotificationPayload; onOpen?: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const busy = useNotificationStore((s) => !!s.inFlightIds[n.id]);
  const error = useNotificationStore((s) => s.itemErrors[n.id]);
  const { markAsRead, archive, handleAction } = useNotificationStore.getState();

  const text = useRef<HTMLButtonElement>(null);
  const Icon = notificationIcon(n);
  const unread = !n.isRead;
  const path = safeInternalPath(n.actionUrl);
  const replies = n.actionState ? [] : (n.actions ?? []).flatMap((label) => {
    const state = actionStateFor(label);
    return state ? [{ label, state }] : []; // the rest only repeated the link
  });

  const open = () => {
    if (unread) void markAsRead(n.id);
    if (!path) return;
    onOpen?.();
    navigate(path);
  };

  return (
    <li className={cn('group relative flex gap-3.5 rounded-xl px-3 py-3 transition-colors hover:bg-slate-100/80 dark:hover:bg-white/[0.05]', unread && 'bg-primary-50/60 dark:bg-[#c8e558]/[0.05]')}>
      {n.senderId ? (
        <PeerAvatar name={n.actorName} photoURL={n.avatar} seed={n.senderId} className="size-10 text-[13px]" />
      ) : (
        <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', notificationTone(n))}>
          <Icon className="size-[19px]" strokeWidth={1.75} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <button
          ref={text}
          type="button"
          onClick={open}
          className="block w-full cursor-pointer rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
        >
          <span className="flex items-start gap-3">
            <span className={cn('min-w-0 flex-1 text-[14px] leading-snug [overflow-wrap:anywhere] text-slate-900 dark:text-white', unread ? 'font-semibold' : 'font-medium')}>
              {unread && <span className="sr-only">Unread. </span>}
              {n.title}
            </span>
            <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString()} className="flex shrink-0 items-center gap-1.5 pt-0.5 text-[12px] tabular-nums text-slate-500 transition-opacity dark:text-slate-400 [@media(hover:hover)]:group-focus-within:opacity-0 [@media(hover:hover)]:group-hover:opacity-0">
              {shortTime(n.createdAt)}
              {unread && <span aria-hidden="true" className="size-2 rounded-full bg-primary-500 dark:bg-[#c8e558]" />}
            </time>
          </span>
          {n.body && <span className="mt-0.5 line-clamp-2 pr-7 text-[13px] leading-[1.45] [overflow-wrap:anywhere] text-slate-600 dark:text-slate-400">{n.body}</span>}
        </button>

        {replies.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {replies.map(({ label, state }) => (
              <button
                key={label}
                type="button"
                disabled={busy}
                onClick={async () => {
                  text.current?.focus({ preventScroll: true }); // this button is about to go away
                  if (await handleAction(n.id, state)) void queryClient.invalidateQueries({ queryKey: ['connections'] });
                }}
                className={cn(BUTTON, state === 'accepted'
                  ? 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-950 dark:hover:bg-[#d6ee7a]'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5')}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" aria-label={`${label}: working`} /> : label}
              </button>
            ))}
          </div>
        )}
        {n.actionState && <p className="mt-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400">{ANSWERED[n.actionState]}</p>}
        {error && <p role="alert" className="mt-1.5 text-[12px] text-rose-700 dark:text-rose-400">{error}</p>}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void archive(n.id)}
        aria-label={`Dismiss: ${n.title}`}
        title="Dismiss"
        className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 [@media(hover:hover)]:bottom-auto [@media(hover:hover)]:top-2 dark:hover:bg-white/10 dark:hover:text-white [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}
