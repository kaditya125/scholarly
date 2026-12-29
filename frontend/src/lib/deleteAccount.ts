import type { User } from 'firebase/auth';
import { SITE } from './siteConfig';

/** Deleting asks for a sign-in no older than this. The server allows a few minutes more. */
const RECENT_MS = 5 * 60_000;
/** What this app keeps in the browser for one student: their id is in the key. */
const OURS = /^sadhya_/;

export interface DeleteSteps {
  /** Removes the data and then the sign-in, on the server. Repeating it is safe. */
  remove: () => Promise<unknown>;
  signOut: () => Promise<unknown>;
  storage?: Pick<Storage, 'length' | 'key' | 'removeItem'>;
  wait?: (ms: number) => Promise<void>;
}

const MESSAGES: Record<string, string> = {
  recent_login_required: 'For security, sign in again, then retry deleting your account.',
  blocked_teaching: `You have classes on Sadhya, and your students depend on them. Write to ${SITE.email.privacy} and we will close them and delete your account.`,
  blocked_money_owed: `Some of your earnings have not been paid out yet. Write to ${SITE.email.privacy} and we will settle them, then delete your account.`,
};
const HELP = `This account needs our help to be deleted. Please write to ${SITE.email.privacy}.`;
const AGAIN = 'We could not finish deleting your account. Please try again.';

/** No answer, or one from the server in front of ours: the deletion may still be running. */
const unsure = (status?: number) => status === undefined || status === 502 || status === 504;

/**
 * Deletes the account and everything in it. An old sign-in is refused before anything is touched; both
 * times are the server's, so a wrong clock here does not matter. A large account can outlast one
 * request, so an unanswered one is asked again: the server joins the run that is already going.
 */
export async function deleteAccount(user: User, { remove, signOut, storage, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }: DeleteSteps): Promise<void> {
  const token = await user.getIdTokenResult(true);
  if (Date.parse(token.issuedAtTime) - Date.parse(token.authTime) >= RECENT_MS) throw new Error(MESSAGES.recent_login_required);

  for (let tries = 1; ; tries++) {
    try {
      await remove();
      break;
    } catch (e: any) {
      if (unsure(e?.response?.status) && tries < 3) {
        await wait(3000);
        continue;
      }
      const code: string = e?.response?.data?.code ?? '';
      throw new Error(MESSAGES[code] ?? (code.startsWith('blocked_') ? HELP : AGAIN));
    }
  }

  try {
    const keys = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage!.key(i));
    keys.forEach((k) => { if (k && OURS.test(k) && k.includes(user.uid)) storage!.removeItem(k); });
  } catch {
    // storage unavailable: nothing was kept here
  }
  // The account is gone whether or not this browser manages to forget it
  await signOut().catch(() => {});
}
