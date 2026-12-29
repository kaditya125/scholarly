import type { CompanionEvent, FormErrorKind, FormField } from '../events';

/**
 * Tells the companions about a form from the browser's own validation. Only the kind of field and the
 * kind of problem are read (ValidityState); the value of a field is never read, kept or passed on.
 */
type Input = Pick<HTMLInputElement, 'type' | 'autocomplete' | 'validity' | 'name'>;

export function fieldOf(el: Input): FormField {
  if (el.type === 'password') return 'password';
  if (el.type === 'email' || el.autocomplete === 'email') return 'email';
  if (el.autocomplete === 'name') return 'name';
  return 'other';
}
export function problemOf(el: Input): 'format' | 'short' | 'missing' | null {
  const v = el.validity;
  if (v.valueMissing) return 'missing';
  if (v.tooShort) return 'short';
  return v.typeMismatch || v.patternMismatch || v.badInput ? 'format' : null;
}

/** Follows the fields of the page until the returned function is called. */
export function watchForms(doc: Document, emit: (e: CompanionEvent) => void): () => void {
  const wrong = new WeakSet<EventTarget>();
  let passwordSeen = false;
  const input = (e: Event) => (e.target instanceof HTMLInputElement && !['radio', 'checkbox', 'search', 'hidden', 'file'].includes(e.target.type) && !e.target.closest('[data-pair]') ? e.target : null);
  const check = (el: HTMLInputElement, submitting: boolean) => {
    const problem = problemOf(el);
    // An empty field someone only passed through is not a mistake yet
    if (!problem || (problem === 'missing' && !submitting) || wrong.has(el)) return;
    wrong.add(el);
    emit({ type: 'field_invalid', field: fieldOf(el), problem });
  };
  const onIn = (e: Event) => {
    const el = input(e);
    if (el?.type !== 'password' || passwordSeen) return;
    passwordSeen = true;
    emit({ type: 'password_focused' });
  };
  const onOut = (e: Event) => { const el = input(e); if (el) check(el, false); };
  const onInvalid = (e: Event) => { const el = input(e); if (el) check(el, true); };
  const onInput = (e: Event) => {
    const el = input(e);
    if (!el || !wrong.has(el) || problemOf(el)) return;
    wrong.delete(el);
    emit({ type: 'field_fixed', field: fieldOf(el) });
  };
  const all: [string, (e: Event) => void][] = [['focusin', onIn], ['focusout', onOut], ['invalid', onInvalid], ['input', onInput]];
  all.forEach(([n, f]) => doc.addEventListener(n, f, true));
  return () => all.forEach(([n, f]) => doc.removeEventListener(n, f, true));
}

const KINDS: [RegExp, FormErrorKind][] = [
  [/already registered as|cannot also be registered/i, 'role_conflict'],
  [/already exists with this email/i, 'email_taken'],
  [/incorrect email or password/i, 'wrong_credentials'],
  [/email address doesn|enter your email/i, 'bad_email'],
  [/at least 6 characters/i, 'weak_password'],
  [/enter your full name/i, 'name_missing'],
  [/verified yet/i, 'not_verified'],
  [/link (is invalid|has expired)/i, 'link_expired'],
  [/too many/i, 'too_many'],
  [/popup|window was closed/i, 'popup'],
  [/network|connection|could not reach/i, 'network'],
  [/^choose |please choose|pick |select /i, 'choice_missing'],
];
/** The kind of a message the page is showing. The message itself, which may name an email, goes no further. */
export const errorKind = (message: string): FormErrorKind => KINDS.find(([re]) => re.test(message))?.[1] ?? 'other';
