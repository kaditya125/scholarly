/** Things the student did on the landing page that the companions react to. Sent only once they really happened. */
export type DuoEvent =
  | { type: 'voice-started' } | { type: 'voice-ended' } | { type: 'voice-stopped' } | { type: 'voice-failed' }
  | { type: 'billing-chosen'; billing: 'monthly' | 'yearly' }
  | { type: 'help-asked' };

const NAME = 'sadhya:landing-duo';

export const tellDuo = (event: DuoEvent) => window.dispatchEvent(new CustomEvent(NAME, { detail: event }));

export function onDuoEvent(listener: (event: DuoEvent) => void): () => void {
  const handle = (e: Event) => listener((e as CustomEvent<DuoEvent>).detail);
  window.addEventListener(NAME, handle);
  return () => window.removeEventListener(NAME, handle);
}
