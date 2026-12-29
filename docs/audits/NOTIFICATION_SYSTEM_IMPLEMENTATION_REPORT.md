# Notification system: implementation report

Date: 29 December 2026. Branch: `feat/complete-notification-ecosystem`. The starting state is in
[NOTIFICATION_SYSTEM_AUDIT.md](NOTIFICATION_SYSTEM_AUDIT.md).

## 1. What was wrong

The storage, access control and API were sound and are kept. The main faults were:

- Queued notifications, private messages included, were sent to Gemini, which could reword or drop them.
- The fourth message in a minute was never announced. Messages at night appeared only in the morning.
- Results were announced by the browser: no marks, nothing if the tab closed, and a student could write any text into
  their own inbox.
- "Accepted" was stored without checking that anything had been accepted.
- The bell learned of changes once a minute. Mute and several settings did nothing.
- **Group chat had no API address at all**, so no group message could be sent or read. Found while testing.

## 2. How it works now

```
a service finishes an action and has saved it
   → services/notification/eventNotifications.ts or messageNotifications.ts   (wording, link, fixed id)
   → notificationService                                                       (preferences, mutes, duplicates)
   → users/{uid}/notifications
   → liveHub → open browsers get "notification changed", without content, and fetch the list through the API
```

- **One service.** Every writer, Automation Studio included, goes through `notificationService`.
- **No duplicates.** The id is made from the action (attempt, order, podcast, request), so a retry changes nothing.
- **Never blocks.** A notification that fails is logged without its text; the action itself still succeeds.
- **Conversations are one entry**, "3 new messages from …", removed from unread when the chat is read. Someone who has
  the chat open is not notified. An encrypted message is announced without its text, and a deleted one loses its preview.
- **No AI in the pipeline.** Facts are shown as stored.
- **Quiet hours and frequency** delay reminders, push and email, never the inbox entry of a message or a result.
- **Accept and Decline** run the real connection request. The screen shows "Accepted" only after the server confirms.
- **Expired reminders** are hidden, and carry `expiresAt` for automatic deletion (section 6).
- `POST /api/notifications` was removed: only the server creates notifications.

## 3. Coverage

"API" = run end to end over HTTP against a local database. "Unit" = unit test only.

| Category | Event source | Backend | Realtime | Navigation | Tests |
|---|---|---|---|---|---|
| Connection request, accepted, declined, withdrawn | connection service | Yes | Yes | People → Requests | API, browser |
| New follower | connection service | Yes | Yes | People | API, browser |
| Added to a study group | study group service | Yes | Yes | The group | API |
| Joined by code, removed, made admin | study group service | Yes | Yes | The group | Service tests only |
| Direct message | DM service | Yes | Yes | That chat | API, browser |
| Group message and reply | group channel service | Yes | Yes | That group chat | API |
| Discussion reply, best answer | discussion service | Yes | Yes | That discussion | API |
| Class request, acceptance, new test in class | class services | Yes | Yes | The class | API |
| Class announcement and reply | already worked, kept | Yes | Yes | The class | Existing tests |
| Practice quiz result: name, marks, %, weak topics | attempt grading | Yes | Yes | That exact result | API |
| Full test result, starting check result | result services | Yes | Yes | That result | Wording: unit |
| Study plan ready | planner service | Yes | Yes | Planner | API, with a fixed plan in place of the AI |
| Document could not be processed | source service | Yes | Yes | The notebook | API |
| Document ready | source service | Yes | Yes | The notebook | Not run: needs the paid embedding service |
| Podcast ready, failed | podcast events | Yes | Yes | That podcast | Failed: API. Ready: event test |
| Long agent task finished | agent runtime | Yes | Yes | The conversation | Unit |
| Payment succeeded | payment service | Yes | Yes | Billing | API |
| Payment failed, refunded | payment service | Yes | Yes | Billing | Not run end to end |
| Tasks due, exam date near, companion suggestion | `POST /api/companion/evaluate` | Yes, **needs a scheduler** | Yes | Planner or topic | API, unit |
| Welcome items | inbox service | Yes | Yes | Each step | Unit |

A topic is called weak only with at least 3 questions and under 60%. An exam date is always labelled official,
tentative or "the date you set". Sadhya holds no verified exam dates today, so "official" does not appear yet.

**Not built, because Sadhya has no such event:** mentions, badges and streaks, team invitations, sign-in and password
alerts (Firebase handles sign-in), announcements to all students, weekly reports.

## 4. Screens

- **Bell:** count in a small badge, "99+" above 99, nothing at 0; changes by itself.
- **Panel:** flat rows with thin lines, day groups, filters, footer that covers nothing. It fills the screen on a phone.
  Escape, outside click, arrow keys and returning focus work.
- **Page:** the same rows and filters, older entries on demand; loading, empty, error with retry, and offline states.
- **Settings:** only switches that do something: four categories, reminder frequency, quiet hours. Security, payment and
  account notices cannot be turned off. A chat is muted from its details.
- **Removed:** sound, banner and email choices that nothing used, and two unused files.

## 5. Checks run

| Check | Result |
|---|---|
| Backend type check | Passed |
| Frontend type check (also the `lint` script) | Passed |
| Backend unit tests, whole suite | 3,632 passed, 1 timed out, 36 skipped. The one that timed out passes with a longer limit (below) |
| Frontend unit tests, whole suite | 127 passed, 0 failed |
| Backend build | Same compiler run as the type check, without writing files. CI runs the real build |
| Frontend production build | Passed |
| API scenarios on a local Firestore emulator, real routes and access checks | 52 passed, 0 failed |
| Browser scenarios on the built app | 24 passed, 0 failed, no page errors |

Browser sizes: 1440, 1024, 900, 768 and 375 px. Dark mode was checked at 1024 and 375 px. In the browser a new event
reached the bell in about 0.5 s without a reload. All of this ran locally: sign-in was replaced by a test identity, and
nothing was tested against production.

The first full backend run had 10 failures in two files. Eight came from a test stand-in without a method now used; the
name lookup was also hardened so it cannot fail an action. Two came from a test that tried to reach the real cloud and
ran out of time; it no longer does.

In the final full run one test in `learningState.test.ts` hit its 20 s limit. This change does not touch it: since PR #67
the service reads the student's profile, the test has no stand-in for that, and each read waits about 8 s for cloud
credentials that this computer does not have. Run alone with a longer limit, all 13 tests in the file pass. It was left
as it is, because it belongs to another module.

## 6. Needs your decision or configuration

Nothing here was changed.

1. **Scheduler for reminders.** Call `POST /api/companion/evaluate` once a day with the `x-cron-secret` header
   (`CRON_SECRET`). Repeat with `after` set to the returned `next` until it is empty. Until then no reminder is sent.
2. **Automatic deletion.** Turn on a Firestore TTL policy for `expiresAt` on `notifications`, database `default`.
3. **Push.** The server can send, but no screen asks for permission or registers a device.
4. **WhatsApp and SMS** stay off until a provider is configured.
5. **Old load-test entries.** More than 300 inbox entries in production are leftovers of a load test. Not deleted.

Known limits: live updates are held in one server process, so a second process would need a shared channel; the bell
also refreshes every minute as a safety net.

## 7. Delivery

- Group chat's 12 routes are a separate commit. They make an existing but unreachable feature reachable, so please look
  at that commit on its own. Membership is checked for every one of them.
- Pull request: https://github.com/kaditya125/scholarly/pull/68, from `feat/complete-notification-ecosystem` to `main`.
- Commits: `e739ab00` group chat, `3c7d3f61` pipeline, `13539592` events, `70e6adf2` screens, `3495aad3` reports.
- **Not merged and not deployed.**
