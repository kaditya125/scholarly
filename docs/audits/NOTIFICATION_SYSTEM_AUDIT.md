# Notification system audit

Date: 29 December 2026. Base: `main` at `4bbc8422`. Method: read every writer, reader and route in the code, and count
(read-only, no personal text) what is stored in the real database.

## Verdict

There is one real inbox (`users/{uid}/notifications`), one service, one API and one bell, and access control is sound.
The gaps are in what feeds it. Most events never create a notification, some that do go through an AI step that may
rewrite or drop them, and the screen is updated only once a minute.

What the live database holds: 344 notifications in 323 inboxes. More than 300 of those are leftovers from an old load
test (`/podcast/pod_load_…`). The genuine rest is mainly 17 direct messages, whose `/messages/…` link opens a page that
does not exist. No device has ever registered for push.

## How it worked

```
service → notificationService.notifyInApp ────────────────→ inbox  (requests, groups, classes)
service → EventBus "notification.created" → BullMQ → worker
             → preferences → Redis anti-spam → Gemini → quiet hours → inbox → push / email
browser → POST /api/notifications ────────────────────────→ own inbox (quiz, plan, first assessment)
bell    ← GET /api/notifications every 60 s
```

## Serious problems

| # | Problem | Effect |
|---|---|---|
| 1 | The worker sent every queued title and body to Gemini, **including private messages**, which could replace the text | Private chat text left the app; facts could be reworded |
| 2 | Gemini could mark any notification "silent", and it was then dropped | Notifications lost at random |
| 3 | More than 3 of the same type in 60 s were dropped, messages included | The 4th message in a minute was never announced |
| 4 | Quiet hours held back the inbox entry itself, not only push | A message sent at 23:00 appeared at 07:00 |
| 5 | The **browser** wrote "quiz completed" and "assessment marked" notifications | None if the tab closed; no marks; a student could write any result text into their own inbox |
| 6 | `POST /:id/action` stored "accepted" without checking that anything was accepted | An item could say "accepted" when it was not |
| 7 | A failed podcast showed the raw internal error to the student | Leaks internals |
| 8 | One entry per message; reading the chat did not clear them | Long lists of already-read messages |

## Every flow

States: **Works** · **Partial** · **UI only** · **Not connected** (backend exists, nothing triggers it) · **Missing** · **Broken** · **Needs configuration**

| Flow | State | Finding |
|---|---|---|
| Connection request, accept, decline | Partial | Created once, buttons call the real API. Cancelled or answered elsewhere: the entry kept its buttons |
| Connection accepted | Works | |
| New follower | Missing | `follow()` told nobody |
| Added to a study group | Works | Join by code, removal and role change told nobody |
| Direct message | Broken | Problems 1, 2, 3, 4, 8 |
| Group message, reply in a group | Broken | Worse than missing: group chat itself had no API address, so a message could not be sent or loaded at all. The screens and the server code both existed and were never connected. Found while testing |
| Mentions | Missing | The app has no mention feature, so nothing to announce |
| Mute a conversation | UI only | The Mute button changed only its own colour |
| Discussion reply, best answer | Missing | |
| Class announcement, class reply | Works | |
| Class join request and answer, assignment published | Missing | |
| Practice quiz result | Partial | Problem 5. No marks, although the server had them |
| Full test result (`/api/tests`) | Missing | Used by no current screen |
| First assessment result | Partial | Problem 5 |
| Study plan ready | Partial | Problem 5; no protection against duplicates |
| Podcast ready, failed | Partial | No duplicate protection; problem 7; the link's `?id=` is ignored by the page |
| Uploaded document ready, failed | Not connected | `notebook.ingested` has a listener and no publisher. Its link was a page that does not exist |
| Agent task finished | Missing | |
| Tasks due, overdue | Missing | |
| Companion suggestions, exam countdown | Needs configuration | Only the first 100 accounts, no frequency limit or quiet hours, some claims without evidence, no scheduler set up |
| Payment succeeded, failed, refunded | Missing | Email receipts exist |
| Security alerts | Missing | Sign-in and password are handled by Firebase; the server receives no such event |
| Announcements to all students | Missing | `system.maintenance` has no publisher and there is no admin screen |
| Welcome items | Partial | "Take the assessment" stayed unread after it was taken |
| Automation Studio messages | Partial | Wrote to the inbox directly, ignoring mutes |

## Delivery, storage, security, screens

| Area | State | Finding |
|---|---|---|
| Storage, ids, paging | Works | Cursor paging; fixed ids prevent duplicates where a caller supplies one |
| Unread count | Partial | Correct, but reads every unread document with no ceiling |
| Realtime | Missing | A live connection exists for chat but carried no notifications |
| Push | Not connected | The server can send; no screen asks for permission or registers a device |
| Email | Partial | Channel was chosen by Gemini |
| WhatsApp, SMS | Needs configuration | Off by default |
| Reading, changing another student's inbox | Works | The user id comes only from the token; the browser cannot reach Firestore |
| Links | Works | Only paths inside the app, checked on both sides |
| Preferences | UI only | Frequency, sound, banner style and "app-specific" were saved and read by nothing. Category mutes existed with no switch. Quiet hours and email choices were real |
| Expiry | Missing | A reminder for an old day stayed forever |
| Bell panel | Partial | Heavy cards, clipped tabs, no Escape key, no focus handling, a footer over the list |
| Full page | Partial | Opening an item showed a pop-up instead of the content; tabs named after features that do not exist |

## Plan

Keep the service, storage, API and routes. Fix the pipeline first, then connect real events at the place on the server
where they succeed, then live updates and actions, then the screens. What will not be built, because the event does not
exist in Sadhya: mentions, sign-in alerts, team invitations, badges, streak alerts.
