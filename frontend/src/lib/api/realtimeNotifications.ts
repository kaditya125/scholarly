import { auth } from "../firebase";
import { notificationsApi, type SelfNotification } from "./notifications";

/**
 * Adds a notification to the signed-in student's OWN inbox, through the API.
 *
 * The browser must not write notifications to Firestore itself: the security rules deny it, and
 * the backend stores them in a different Firestore database than the web SDK opens. Notifications
 * for somebody else (requests, group adds, replies) are sent by the backend service that performs
 * the action, so nobody can put words in another student's inbox.
 */
export async function sendRealNotification({ userId, ...payload }: SelfNotification & { userId: string }): Promise<void> {
  if (auth.currentUser?.uid !== userId) return;
  try {
    await notificationsApi.create(payload);
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
  } catch (err) {
    console.warn("Failed to save notification:", err);
  }
}

/** Fired after this tab adds a notification, so the bell refreshes without waiting for its timer. */
export const NOTIFICATIONS_CHANGED_EVENT = "sadhya:notifications-changed";
