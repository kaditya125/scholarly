import { useEffect, useRef } from 'react';
import { emitCompanion } from '../../lib/companion/events';
import { errorKind } from '../../lib/companion/pair/forms';

/** Lets the companions know that the page is showing an error: only its kind, never the message. */
export function useFormSignal(error: string | null): void {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (error && error !== last.current) emitCompanion({ type: 'form_error', kind: errorKind(error) });
    last.current = error;
  }, [error]);
}
