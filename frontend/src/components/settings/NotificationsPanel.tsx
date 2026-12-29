import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import type { NotificationPreferences } from '../../lib/api/notifications';
import { useNotificationStore } from '../../lib/store/useNotificationStore';

/** Notification settings. Every control here changes what the server really sends. */

const GROUPS: { keys: string[]; title: string; text: string }[] = [
  { keys: ['social'], title: 'Messages and people', text: 'Messages, replies, requests, followers and study groups.' },
  { keys: ['learning', 'ai'], title: 'Learning and results', text: 'Test results, your plan, documents, podcasts and finished tasks.' },
  { keys: ['administrative'], title: 'Classes', text: 'Announcements and requests in your classes.' },
  { keys: ['recommendation'], title: 'Companion suggestions', text: 'At most one a week, based on your own results.' },
];

const REMINDERS = [
  { value: 'Daily', label: 'Up to once a day' },
  { value: 'Weekly', label: 'Up to once a week' },
  { value: 'off', label: 'Off' },
];

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const SELECT = 'h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-800 focus-visible:outline-2 focus-visible:outline-primary-500 dark:border-white/15 dark:bg-[#1c1c1f] dark:text-slate-100';

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-[14px] font-medium text-slate-900 dark:text-white">{title}</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn('relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500', on ? 'bg-primary-600 dark:bg-[#c8e558]' : 'bg-slate-300 dark:bg-white/20')}
    >
      <span className={cn('absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform', on && 'translate-x-4 dark:bg-slate-950')} />
    </button>
  );
}

const zoneOfDevice = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function NotificationsPanel() {
  const prefs = useNotificationStore((s) => s.preferences);
  const error = useNotificationStore((s) => s.preferencesError);
  const muted: string[] = useNotificationStore((s) => s.preferences.mutedConversations) ?? [];
  const save = useNotificationStore((s) => s.updatePreferences);
  // Reminders and quiet hours follow the clock the student is living by.
  const set = (changes: NotificationPreferences) => void save({ timezone: zoneOfDevice(), ...changes });

  const reminder = prefs.reminder === false || prefs.frequency === 'off' ? 'off' : /weekly/i.test(prefs.frequency ?? '') ? 'Weekly' : 'Daily';
  const quiet = prefs.quietHours === true;

  return (
    <div>
      <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Notifications</h2>
      <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
        Choose what reaches your inbox in Sadhya. Changes are saved at once.
      </p>
      {error && <p role="alert" className="mt-3 text-[13px] text-rose-700 dark:text-rose-400">{error}</p>}

      <div className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.06]">
        {GROUPS.map((g) => (
          <Row key={g.title} title={g.title} text={g.text}>
            <Toggle label={g.title} on={g.keys.some((k) => prefs[k] !== false)} onChange={(on) => set(Object.fromEntries(g.keys.map((k) => [k, on])))} />
          </Row>
        ))}
        <Row title="Study reminders" text="Tasks waiting in your plan, and your exam date coming close.">
          <select aria-label="Study reminders" className={SELECT} value={reminder} onChange={(e) => set({ frequency: e.target.value, reminder: e.target.value !== 'off' })}>
            {REMINDERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </Row>
        <Row title="Quiet hours" text={`No reminders during these hours. Messages still wait in your inbox. Time zone: ${(prefs.timezone || zoneOfDevice()).replace(/_/g, ' ')}.`}>
          <Toggle label="Quiet hours" on={quiet} onChange={(on) => set({ quietHours: on, quietWeekdays: true, quietWeekends: true })} />
          {quiet && (
            <div className="flex basis-full items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400">
              <select aria-label="Quiet hours start" className={SELECT} value={prefs.quietFrom ?? '22:00'} onChange={(e) => set({ quietFrom: e.target.value })}>{HOURS.map((h) => <option key={h}>{h}</option>)}</select>
              to
              <select aria-label="Quiet hours end" className={SELECT} value={prefs.quietTo ?? '07:00'} onChange={(e) => set({ quietTo: e.target.value })}>{HOURS.map((h) => <option key={h}>{h}</option>)}</select>
            </div>
          )}
        </Row>
      </div>

      <p className="mt-4 border-t border-slate-100 pt-4 text-[12.5px] leading-relaxed text-slate-600 dark:border-white/[0.06] dark:text-slate-400">
        Security, payment and account notifications are always on.
        {' '}{muted.length ? `You have muted ${muted.length} ${muted.length === 1 ? 'chat' : 'chats'}.` : 'You can also mute a single chat.'} Open a chat’s details to change that.
      </p>
    </div>
  );
}
