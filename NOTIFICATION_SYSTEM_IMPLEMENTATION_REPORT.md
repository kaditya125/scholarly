# Sadhya Notification System — Implementation & Verification Report

## 1. Executive Summary

This report documents the full audit, repair, hardening, testing, and PR handover for Sadhya's notification system on branch `fix/notifications-production-ready` (branched cleanly from `origin/main` at `4e558694`, with prior work from `fix/notifications-functional` commit `1c60ac92` cherry-picked and hardened).

Key outcomes:
- Eliminated the browser-vs-backend Firestore database split and closed all direct client notification writes in Firestore security rules.
- Guaranteed server-authoritative creation, canonical schema fields, atomic deduplication (`docRef.create()`), cursor pagination, and full-inbox authoritative unread counts (`GET /api/notifications/unread-count` and `GET /api/notifications`).
- Hardened friend request and connection acceptance flows with Firestore transactions, bidirectional persistent edges, idempotent repeated accept handling, and authorization checks.
- Fixed DM notifications with deterministic deduplication keys (`dm-<msgId>`), sender/conversation metadata, resilient directory lookups, and zero self-notification.
- Repaired the frontend notification bell (`NotificationsMenu`), full page (`Notifications.tsx`), and `People.tsx` URL tab routing so clicking any notification opens its actual destination safely without open redirects, double-decrements, or broken routes.
- Verified with **51/51 backend Jest tests PASS**, **backend strict `tsc --noEmit` PASS**, **59/59 frontend unit tests PASS**, **frontend `tsc --noEmit` PASS**, and **Vite production build PASS**.

---

## 2. Original Problems Identified

1. **Database mismatch:** The browser Web SDK read/wrote notifications in the `(default)` Firestore database while the backend Admin SDK explicitly uses `databaseId: 'default'` (`backend-firestore/src/config/firebase.ts`).
2. **Missing Firestore security rules:** `firestore.rules` had no explicit rules for `users/{userId}/notifications` or `users/{userId}/notification_preferences`.
3. **Spoofable client-side creation:** The legacy `realtimeNotifications.ts` allowed browsers to write notifications directly to another user's inbox and create connections client-side.
4. **Inconsistent Firestore handle in backend:** `notifications.controller.ts` and `notification.service.ts` called `getFirestore()` rather than importing `db` from `config/firebase`.
5. **Non-atomic social graph transitions:** `connection.service.ts` `sendRequest()` and `respond()` ran without Firestore transactions, risking duplicate connections or duplicate notifications under concurrency; repeated accepts returned `404`.
6. **Duplicate DM notifications on retries & missing metadata:** `dm.service.ts` emitted `notification.created` without `dedupeKey`/`id`, `senderId`, `targetId`, `avatar`, or resilient directory error handling; `NotificationWorker.ts` ignored deterministic IDs on retries.
7. **Inaccurate unread counts & missing cursor pagination:** `unreadCount` only counted the fetched page of 20 items, `markAllAsRead` missed legacy `read: false` docs, and `cursor` query param was dropped.
8. **Silent `security` mute & unsafe `actionUrl`:** Users could theoretically mute `category: 'security'` via preferences; `NotificationValidator` did not reject non-relative `actionUrl`s; `Notifications.tsx` detail modal called `window.open(notification.actionUrl, '_blank')`.
9. **Broken notification bell navigation & missing type icons:** Clicking a card in `NotificationsMenu.tsx` always navigated to `/notifications` instead of its `actionUrl`. `TYPE_CONFIG` lacked `dm.received`, `study_group_added`, `class_announcement`, `class_reply`, `notebook.ready`, `automation.message`, `PROACTIVE_COMPANION`, and `podcast.failed`.
10. **Broken People requests deep-link & Study Group route:** `People.tsx` ignored URL params (`?sub=requests`), always opening Discover; `studyGroup.service.ts` routed to `/groups` instead of `/community?tab=chats&g=<groupId>`; `classPost.service.ts` bypassed preference checks and linked teacher replies to `/teach/classes/<id>` instead of `/teach/classes/<id>/discussion`.
11. **Missing loading/error/retry UX & `loadMore` button:** Neither `NotificationsMenu` nor `Notifications.tsx` displayed proper loading, error, retry, or cursor pagination controls.
12. **Quiet-hours scheduler crash (repaired in `1c60ac92` & preserved):** Settings stored `quietHours: true` with `quietFrom`/`quietTo` while `getQuietHoursDelay` expected `{ start, end }`.

---

## 3. Existing Worktree Audit

- **Main repository (`D:\scholarly`):** Checked out on `fix/audit-2026-12-26` with unrelated uncommitted changes. Left completely untouched.
- **Existing worktree (`D:\scholarly\.claude\worktrees\notifications-and-snow`):** Checked out on `fix/notifications-functional` at commit `1c60ac92` (1 commit ahead, 8 behind `origin/main` at the time of inspection). Only untracked folder was `previews/` (`c-drive-scan.ps1`, `snow-space/`). Left completely untouched; nothing inside `previews/` was copied or committed.
- **Review of `1c60ac92` (27 files, +798 / -623):**
  - **Reused as-is (verified good):** `notificationPreferences.ts`, `notificationActions.ts`, `useNotificationsSync.ts` (shared poller with visibility/auth guards), `realtimeNotifications.ts` (API-only self-notifications), `BackgroundQueue.ts` (in-app fallback when queue missing/rejected), `NotificationWorker.ts` email category guard, `subscribers.ts` podcast link fix, `ProactiveCompanion.ts` inbox routing, client-side removals in `People.tsx`, `InviteMembersModal.tsx`, `PodcastStudioV2.tsx`, and dedupe keys in `Onboarding.tsx`, `QuizAttempt.tsx`, `BaselineAssessmentEngine.tsx`.
  - **Gaps repaired in this branch:** `firestore.rules` missing, `getFirestore()` instead of `db`, non-atomic transactions in `connection.service.ts`, missing `dedupeKey`/`senderId`/`targetId` in DM/connections/studyGroup/classPost, no `create()` atomic dedupe in `notification.service.ts`, missing `cursor` pagination and full-inbox `unreadCount`, missing `security` mute immunity, open `window.open` in `Notifications.tsx`, bell dropdown ignoring `actionUrl`, missing `TYPE_CONFIG` entries, missing `?sub=requests` in `People.tsx`, missing loading/error/retry/loadMore UI states.

---

## 4. Root Cause Analysis

1. **Dual-database split:** Frontend web SDK defaulted to `(default)` Firestore database while Admin SDK explicitly targets `databaseId: 'default'`. Routing client reads/writes through the authenticated REST API eliminates the split completely.
2. **Missing authorization boundary:** Client-side `setDoc` writes to `users/{peerUid}/notifications` allowed spoofing and bypassed server invariants. All cross-user notifications are now produced exclusively by backend services.
3. **Lack of atomicity & idempotency:** Read-then-write patterns in `createForSelf`, `connection.service.ts`, and `NotificationWorker.ts` created duplicate-event windows under concurrent requests and BullMQ retries.

---

## 5. Architecture and Implementation

- **Single authoritative write path:** Backend services invoke `notificationService.notifyInApp()` or publish `notification.created` to `EventBus` (which enqueues to BullMQ or falls back to `notifyInApp()`). All writes land in `users/{recipientId}/notifications/{id}` inside the configured `default` database.
- **Canonical schema:** Every stored and returned notification supports `id`, `userId`, `recipientId`, `senderId`, `category`, `type`, `title`, `body`, `message`, `priority`, `isRead`, `read`, `isArchived`, `archived`, `actionState`, `targetId`, `actionUrl`, `actions`, `avatar`, `metadata`, `createdAt` (server UTC ISO string), and `updatedAt`.
- **Single read/sync path:** `useNotificationsSync` shares one 60-second poller across `NotificationsMenu` and `Notifications.tsx`, refreshes on tab visibility focus and local self-notification dispatch (`sadhya:notifications-changed`), and resets on auth account changes.
- **Atomic deduplication:** `createNotificationOnce()` uses Firestore `docRef.create()` when a deterministic `id`/`dedupeKey` is supplied, catching `ALREADY_EXISTS` (code `6`) cleanly.

---

## 6. Backend Changes

- `backend-firestore/src/core/notifications/NotificationEngine.ts`: Added optional `id`, `recipientId`, `senderId`, `targetId`, `dedupeKey`, `avatar`, `actions` to `NotificationPayload` & Zod schema; enforced safe relative `actionUrl` regex (`/^\/(?![/\\])/`).
- `backend-firestore/src/services/notification/notification.service.ts`: Switched from `getFirestore()` to `db` (`config/firebase`); added `sanitizeActionUrl()`, `createNotificationOnce()`, `getUnreadCount()` (handles legacy `read: false`, excludes archived), canonical dual-alias document shape, and hard `security` mute immunity.
- `backend-firestore/src/controllers/notifications.controller.ts`: Switched to `db`; added `:id` validation (`400` on malformed IDs), real `cursor` pagination (`startAfter`), full-inbox `unreadCount` in list/mutation responses, `GET /unread-count`, atomic `createForSelf` forcing `userId = recipientId = req.user.uid` and `senderId = null`, legacy `read: false` inclusion in `markAllAsRead` (400-doc batches), and strict preference payload object check.
- `backend-firestore/src/routes/notifications.routes.ts`: Added `GET /unread-count` under `requireAuth` (plus per-uid rate limiter on `POST /` from `1c60ac92`).
- `backend-firestore/src/core/workflow/jobs/NotificationWorker.ts`: Enforced `security` mute immunity, idempotent `createNotificationOnce(payload, payload.dedupeKey || payload.id)`, and safe relative `actionUrl` forwarding for FCM push.
- `backend-firestore/src/core/automation/registry/nodes/MessagingNodes.ts`: Populated canonical fields (`recipientId`, `senderId: null`, `targetId`, `message`, `read`, `archived`) and sanitized `actionUrl`.

---

## 7. Frontend Changes

- `frontend/src/lib/api/notifications.ts`: Added canonical optional fields, `NotificationsPageResponse` (`unreadCount`, `nextCursor`, `hasMore`), `getUnreadCount()`, cursor param support, and `encodeURIComponent(id)` for mutating routes.
- `frontend/src/lib/notificationMeta.ts` *(new)*: Centralized `NOTIFICATION_TYPE_CONFIG`, `getNotificationVisual()`, and `groupNotificationsByDate()` with icons for `dm.received`, `friend_accepted`, `study_group_added`, `class_announcement`, `class_reply`, `notebook.ready`, `automation.message`, `PROACTIVE_COMPANION`, `podcast.failed`, and legacy starter types.
- `frontend/src/lib/store/useNotificationStore.ts`: Added `isLoading`, `isLoadingMore`, `hasLoaded`, `error`, `nextCursor`, `inFlightIds` double-submit guard, authoritative server `unreadCount` tracking, no-op guard on re-reading already-read notifications (prevents double-decrement), rollback on error, and cursor-based `loadMore()`.
- `frontend/src/components/notifications/NotificationItem.tsx`: Uses shared `getNotificationVisual()`.
- `frontend/src/components/NotificationsMenu.tsx`: Fixed click navigation to follow `safeInternalPath(notif.actionUrl)` (falling back to `/notifications`); added loading, error+retry, and proper empty states; expanded `mentions` and `system` tabs to cover `dm.received`, `friend_accepted`, `study_group_added`, `class_reply`, `class_announcement`, and `security`.
- `frontend/src/pages/Notifications.tsx`: Removed unsafe `window.open(notification.actionUrl, '_blank')`; reused shared `notificationMeta.ts`; added loading, error+retry, cursor `Load more notifications` button, and mark-read on detail open; updated `social`/`system` tab filters.
- `frontend/src/pages/People.tsx`: Synced `?sub=discover|requests|network` URL parameter so friend request notifications open the Requests tab directly.

---

## 8. Firestore Security Changes

Updated `backend-firestore/firestore.rules`:
- `/users/{userId}/notifications/{notificationId}`:
  - `allow read: if isSelf(userId);`
  - `allow create, delete: if false;` (server Admin SDK only)
  - `allow update: if isSelf(userId)` restricted strictly via `affectedKeys().hasOnly(['isRead', 'read', 'isArchived', 'archived', 'updatedAt'])` with runtime type checks (`bool` for status flags; `string`/`timestamp` for `updatedAt`). `recipientId`, `userId`, `senderId`, `type`, `title`, `body`, `message`, `actionUrl`, `actionState`, `metadata`, `targetId`, and `createdAt` are completely immutable to clients.
- `/users/{userId}/notification_preferences/{docId}`: Owner `read`, `write: if false` (validated via REST API).
- `/notifications/{doc}` and `/notification_analytics/{doc}`: Explicitly `allow read, write: if false;`.

---

## 9. Friend Request and Connection Fixes

- Wrapped `ConnectionService.sendRequest()` and `ConnectionService.respond()` in `db.runTransaction(...)`.
- Verified `connections/{pairId}` stores a single canonical bidirectional edge (`users: [uid, targetId].sort()`, `status: 'accepted'`), queried via `array-contains` for both users.
- Concurrent duplicate `sendRequest(A, B)` calls produce 1 connection and 1 `friend_request` notification.
- Reverse pending request auto-accepts atomically and notifies once with `friend_accepted`.
- Unauthorized `respond()` calls fail closed (`404` for non-parties to avoid user enumeration, `403` for the requester trying to accept their own request).
- Repeated `respond(recipient, requester, true)` on an already-accepted connection returns idempotently with zero duplicate connections or notifications.
- `friend_request` navigates to `/community?tab=people&sub=requests`; `friend_accepted` navigates to `/community?tab=chats&dm=<peerUid>`. (There is no `/profile/:uid` route in `App.tsx`; `/community?tab=chats&dm=<peerUid>` is the verified peer route.)

---

## 10. DM Notification Fixes

- Explicitly checks `conversation.users.includes(uid) && conversation.users.includes(otherId)` before persisting.
- Guarded `otherId !== uid` (never notifies sender) and wrapped directory lookup in `.catch(() => null)`.
- Attaches `id: dm-${msg.id}`, `dedupeKey: dm-${msg.id}`, `recipientId: otherId`, `senderId: uid`, `targetId: conversationId`, `avatar`, `actionUrl: /community?tab=chats&dm=${uid}`, and `metadata: { senderId: uid, conversationId, messageId: msg.id }`.
- Publishes with deterministic `{ eventId: dm.received:${msg.id} }`. Worker retries hit atomic `create()` and never duplicate.
- Note on active-conversation suppression: `dmConversations.lastReadAt` has no live heartbeat, so suppressing based on stale `lastReadAt` risks dropping real mobile notifications; deferred until an explicit active-thread presence signal exists.

---

## 11. Additional Notification Types

- **Study groups (`studyGroup.service.ts`):** Sends `study_group_added` with `senderId`, `recipientId`, `targetId: groupId`, `dedupeKey`, and fixed `actionUrl: /community?tab=chats&g=${groupId}`.
- **Classes (`classPost.service.ts`):** Switched announcements and replies to `notificationService.notifyInApp()` (honors user preferences), added `senderId`, `recipientId`, `targetId: classId`, `dedupeKey`, self-reply guard, and fixed teacher reply URL to `/teach/classes/${classId}/discussion`.
- **Automations (`MessagingNodes.ts`):** Canonicalized inbox document fields and sanitized `actionUrl`.
- **Proactive companion & EventBus subscribers:** Preserved verified fixes from `1c60ac92`.

---

## 12. Files Created

- `backend-firestore/src/services/notification/notificationPreferences.ts` (from `1c60ac92`)
- `backend-firestore/tests/unit/notificationsInbox.test.ts` (from `1c60ac92`, expanded)
- `backend-firestore/tests/unit/firestoreNotificationRules.test.ts` *(new)*
- `frontend/src/lib/notificationActions.ts` (from `1c60ac92`)
- `frontend/src/lib/notificationMeta.ts` *(new)*
- `frontend/tests/unit/notificationActions.test.ts` (from `1c60ac92`, expanded)
- `NOTIFICATION_SYSTEM_IMPLEMENTATION_REPORT.md` *(this report)*

---

## 13. Files Modified

*(All changes relative to `origin/main` `4e558694`)*

Backend:
- `backend-firestore/firestore.rules`
- `backend-firestore/src/controllers/notifications.controller.ts`
- `backend-firestore/src/core/automation/registry/nodes/MessagingNodes.ts`
- `backend-firestore/src/core/companion/ProactiveCompanion.ts`
- `backend-firestore/src/core/events/subscribers.ts`
- `backend-firestore/src/core/notifications/NotificationEngine.ts`
- `backend-firestore/src/core/workflow/jobs/BackgroundQueue.ts`
- `backend-firestore/src/core/workflow/jobs/NotificationWorker.ts`
- `backend-firestore/src/routes/notifications.routes.ts`
- `backend-firestore/src/services/classPost.service.ts`
- `backend-firestore/src/services/connection.service.ts`
- `backend-firestore/src/services/dm.service.ts`
- `backend-firestore/src/services/notification/notification.service.ts`
- `backend-firestore/src/services/studyGroup.service.ts`

Frontend:
- `frontend/src/components/NotificationsMenu.tsx`
- `frontend/src/components/notifications/NotificationItem.tsx`
- `frontend/src/components/study-groups/InviteMembersModal.tsx`
- `frontend/src/lib/api/notifications.ts`
- `frontend/src/lib/api/realtimeNotifications.ts`
- `frontend/src/lib/hooks/useNotificationsSync.ts`
- `frontend/src/lib/store/useNotificationStore.ts`
- `frontend/src/pages/BaselineAssessmentEngine.tsx`
- `frontend/src/pages/Notifications.tsx`
- `frontend/src/pages/Onboarding.tsx`
- `frontend/src/pages/People.tsx`
- `frontend/src/pages/PodcastStudioV2.tsx`
- `frontend/src/pages/QuizAttempt.tsx`

---

## 14. Tests Executed

1. Backend Jest (`notificationsInbox.test.ts`, `firestoreNotificationRules.test.ts`, `routeAuthGuards.test.ts`, `auth.middleware.test.ts`) using full installed dependencies from `d:\scholarly\backend-firestore\node_modules` via scratch config (needed because `jest.config.js` ignores paths containing `worktrees` and the worktree's tracked `node_modules` subset omits `winston`/`bullmq`/`redis`).
2. Backend strict TypeScript check (`tsc --noEmit`) with full type roots.
3. Frontend TypeScript check (`npm run typecheck`).
4. Frontend unit tests (`npm run test:unit`, 59 tests across all suites including `notificationActions.test.ts`).
5. Frontend Vite production build (`vite build`).

---

## 15. Test Results — PASS / FAIL / BLOCKED

| Check | Status | Details |
|---|---|---|
| `notificationsInbox.test.ts` (inbox, pagination, unreadCount, self-POST security, XSS/open-redirect, ID validation, mark-all-read batching, preferences, quiet hours, friend request/accept/connection flow, DM notification dedupe, queue fallback) | **PASS** | 28 / 28 passed |
| `firestoreNotificationRules.test.ts` (static security rule assertions) | **PASS** | Passed (included in 51/51 backend total) |
| `routeAuthGuards.test.ts` | **PASS** | Passed |
| `auth.middleware.test.ts` | **PASS** | Passed |
| Backend `tsc --noEmit` (full deps) | **PASS** | 0 errors |
| Frontend `tsc --noEmit` | **PASS** | 0 errors |
| Frontend `npm run test:unit` | **PASS** | 59 / 59 passed |
| Frontend `vite build` | **PASS** | 18,818 modules transformed, exit 0 |
| Live Firestore Emulator rules execution (`@firebase/rules-unit-testing`) | **BLOCKED** | `@firebase/rules-unit-testing` is not installed in the repository |
| Live end-to-end browser test against real Firebase Auth + API + Redis | **BLOCKED** | Not run in this isolated PR task (no test credentials/production writes permitted) |

*(Initial test run caught 1 TS narrowing issue in `useNotificationStore.ts` line 76 and 1 assertion expectation for stranger `respond()` returning `404` instead of `403`. Both were resolved and re-verified green.)*

---

## 16. Build Results

- **Backend `tsc --noEmit`:** PASS (0 errors). Note: compiled `backend-firestore/dist/` was intentionally not generated/committed.
- **Frontend `vite build`:** PASS (`18,818` modules transformed; pre-existing chunk size warning >500 kB for `Notebooks`/`firestore`/`index` chunks unchanged). Temporary `frontend/dist/` was deleted after verification.

---

## 17. Security Verification

- Direct client notification creation/deletion blocked in `firestore.rules` (`allow create, delete: if false;`).
- Client updates restricted to `['isRead', 'read', 'isArchived', 'archived', 'updatedAt']` for `request.auth.uid == userId` with strict type validation.
- Legacy root `/notifications` and `/notification_analytics` closed (`allow read, write: if false;`).
- `POST /api/notifications` rejects server-only types (`friend_request`, `friend_accepted`, `dm.received`, `study_group_added`, `class_announcement`), forces `userId = recipientId = req.user.uid` and `senderId = null`, validates internal-only paths, and enforces per-uid rate limit (`20/min`).
- `NotificationValidator` and `sanitizeActionUrl()` block `https://`, `//`, `/\`, and `javascript:` URLs.
- `Notifications.tsx` no longer executes `window.open()` on notification URLs.
- `security` category cannot be muted via in-app preferences or email category preferences.
- `markAsRead` / `archive` / `setAction` scope to `inboxOf(req.user.uid)`, reject invalid IDs (`400`), and never leak internal errors (`500` returns generic message).
- `ConnectionService.respond` enforces recipient ownership (`403` for requester, `404` for strangers).

---

## 18. Known Issues

- **Active DM conversation suppression:** Not yet implemented because there is no reliable live active-conversation heartbeat in `dmConversations` or `presence`.
- **Single-instance EventBus note:** Existing comment in `server.ts` remains valid: before enabling PM2 cluster mode (`instances > 1`), EventBus subscriber enqueueing should be guarded by a leader or deterministic BullMQ `jobId` (deterministic Firestore doc IDs now prevent duplicate inbox documents, though external push/email would still need jobId dedupe).
- **Tracked `backend-firestore/node_modules`:** Legacy repo setup tracks a partial `backend-firestore/node_modules` subset; running `jest` / `tsc` in a clean worktree required referencing full `node_modules` from the main checkout.

---

## 19. Remaining Work

- Install `@firebase/rules-unit-testing` in devDependencies (optional) to run automated Firestore emulator rule tests in CI.
- Add React component rendering tests (e.g. Testing Library / Playwright E2E) once a staging Firebase Auth + API environment is available.
- Deploy updated `backend-firestore/firestore.rules` to the `default` Firestore database alongside the backend deploy (requires explicit approval).
- Optional: add lightweight active-DM heartbeat so notifications are skipped while the recipient actively views that exact thread.

---

## 20. Git Branch and Commit Details

- **Worktree:** `D:\scholarly\.claude\worktrees\notifications-production-ready`
- **Branch:** `fix/notifications-production-ready` (based on `origin/main` `4e558694`)
- **Base Cherry-Pick Commit:** `2c0a2ac3` (from `fix/notifications-functional` `1c60ac92`)
- **Production Hardening Commit:** Recorded on `fix/notifications-production-ready` and reported in the final handover message (along with the exact PR URL).
- **Untouched branches/worktrees:** `main`, `fix/audit-2026-12-26`, and `fix/notifications-functional` (`notifications-and-snow`, including untracked `previews/`).

---

## 21. Pull Request URL

Reported in the final handover message after pushing `fix/notifications-production-ready` and opening the PR against `main` (unmerged, no production deploy).

---

## 22. Deployment Checklist

- [ ] Review and approve PR against `main`.
- [ ] Verify staging/production backend runs with `databaseId: 'default'` and `REDIS_URL` configured (or acknowledge in-app fallback if Redis is absent).
- [ ] Deploy `backend-firestore/firestore.rules` specifically to the `default` Firestore database (`firebase deploy --only firestore:rules`).
- [ ] Deploy backend API and confirm startup logs show `[NotificationWorker]` status cleanly.
- [ ] Deploy frontend bundle.
- [ ] Smoke-test live flows on staging:
  - Flow 1: User A sends friend request → User B sees bell badge + opens `/community?tab=people&sub=requests` → accepts → both connected → User A receives `friend_accepted`.
  - Flow 2: User A sends DM → User B sees badge → clicks notification → opens `/community?tab=chats&dm=<A>` → marks read → badge decrements once.
  - Flow 3: Verify direct Web SDK write to `users/{otherUid}/notifications` is denied.
  - Flow 4: Repeat accept/send quickly and verify zero duplicate connections or notifications.
