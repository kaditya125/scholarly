export type NotificationActionState = 'accepted' | 'declined' | 'joined' | 'ignored';

/**
 * What a notification button means. `null` means it is a link ("View Results", "Listen Now"),
 * which used to be recorded as "ignored" and go nowhere.
 */
export function actionStateFor(label: string): NotificationActionState | null {
  const l = label.toLowerCase();
  if (l.includes('accept')) return 'accepted';
  if (l.includes('decline')) return 'declined';
  if (l.includes('join')) return 'joined';
  if (l.includes('later') || l.includes('ignore') || l.includes('dismiss')) return 'ignored';
  return null;
}

/** In-app paths only. `//host` and `/\host` are other sites to a browser. */
export function safeInternalPath(url?: string): string | null {
  return url && /^\/(?![/\\])/.test(url) ? url : null;
}
