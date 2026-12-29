import type { User } from 'firebase/auth';

/** Firebase refuses to delete a sign-in older than this. */
const RECENT_MS = 5 * 60_000;
/** What the companions keep in this browser, per student. */
const LOCAL = /^sadhya_(pair|companion|recent_chapters)_/;

export interface DeleteSteps {
  /** Notes, preferences and feedback counts on the server. */
  forget: () => Promise<void>;
  deleteUser: (user: User) => Promise<void>;
  storage?: Pick<Storage, 'length' | 'key' | 'removeItem'>;
}

/**
 * The companions' memory goes first, while the student is still signed in to ask for it. If that fails
 * the account stays, so nothing is left behind that nobody can reach. An old sign-in is refused before
 * anything is touched. Both times are the server's, so a wrong clock here does not matter.
 */
export async function deleteAccount(user: User, { forget, deleteUser, storage }: DeleteSteps): Promise<void> {
  const token = await user.getIdTokenResult(true);
  if (Date.parse(token.issuedAtTime) - Date.parse(token.authTime) >= RECENT_MS) {
    throw Object.assign(new Error('Sign in again first'), { code: 'auth/requires-recent-login' });
  }
  try {
    await forget();
  } catch {
    throw new Error('We couldn’t remove what the companions remember, so your account was not deleted. Please try again.');
  }
  await deleteUser(user);
  try {
    const keys = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage!.key(i));
    keys.forEach((k) => { if (k && LOCAL.test(k) && k.includes(user.uid)) storage!.removeItem(k); });
  } catch {
    // storage unavailable: nothing was kept here
  }
}
