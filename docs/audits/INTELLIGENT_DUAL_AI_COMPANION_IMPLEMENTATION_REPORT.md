# Two intelligent companions: implementation report

29 December 2026. Branch `feat/intelligent-dual-ai-companions`. Not merged and not deployed.

## Status in short

| Status | What |
|---|---|
| **Fully implemented** | Decision service with typed contract, guard and fallback; page registry for every route in `App.tsx`; form guidance on signup, sign-in, password reset, verification, role, onboarding (student and teacher); consent, starting check, test results; question box on every signed-in page; confirmed actions; consented memory with deletion; preferences, quiet hours, focus, mute, hide; feedback; Hinglish and English |
| **Partially implemented** | Dashboard and Documents keep their own single companion for spontaneous remarks (the pair answers questions there); proactive advice covers measured weak topics and low results only; feedback changes frequency, length and unwanted subjects, it does not train anything; teacher pages have page help, not advice from class data |
| **Not implemented** | Speech or lip-sync; actions that act inside other people's data (messages, classes); long-term analytics of what helped |
| **Blocked** | Checks with a real account and a real phone: nobody signed in for this work, no test account was created |
| **Needs assets or approval** | Raise-hand/stop, high-five, dance and mouth shapes are not in the rig; merge and deploy need the founder's yes |

## 1. Initial audit

Before this work Sadhya had: a rigged 3D student on the dashboard (28 clips, `StudentMascotStage`), a reading companion in Documents, a small note on study pages (`CompanionEverywhere`), a two-companion guide on the landing page (`DuoDirector`, `CompanionActor`), an event bus (`lib/companion/events.ts`), a reaction table (`brain.ts`), an emotion table (`emotions.ts`) and a rules-based brief from real records (`companionBrief.service.ts`). Missing were: anything on signup and onboarding, a way to ask, any language model behind the companions, memory, and preferences.

## 2. Existing functionality that was reused

The event bus, emotion table, rig, models, speech bubble, director, study clock, breaks panel, test launcher, planner rebalance, notification store, brief service, Gemini provider and rate limiter. The small note on study pages was replaced by the pair, so there are not two voices. Models and their looks are unchanged.

## 3. AI architecture

```
page event / form state / question
  → PairEngine (browser)       dedupe, cooldown, quiet hours, typing, assessment silence
      → fixed line             instant, no network (forms, steps, celebrations)
      → POST /companion/respond (question, test result, starting check, weak topic)
           facts (60 s cache) → offered actions → Gemini, JSON only
           → schema → guard → action by id → decision
           ↘ any failure → rules from the same real facts
  → DuoDirector → speech bubble + 3D pair
```

The model chooses words, speaker, emotion and one action **id** from a list built for that student and page. It never produces an address, a query or code.

## 4. Personalities

He is the mentor (calm, explains results, plans, pages). She is the motivator (warm, playful, cheers real achievements). In Hinglish he says "batata hoon", she says "batati hoon". The second one speaks only when it adds something; a reply that repeats the first is dropped (`repeats` in `guard.ts`). Asked whether they are real, they say they are animated AI helpers.

## 5. Context and memory

- **Sent to the server:** page key, question or event, language, answer style, unread count, up to six recent lines. Not the address, form contents or error text.
- **Read on the server:** exam, subjects, own level, tests taken, last results, measured weak and strong topics, today's plan, exam date if one is known.
- **Forms:** only the field kind and `ValidityState`. A test makes reading a password value throw.
- **Session memory:** the last lines of the talk, in memory only; gone on reload.
- **Long-term memory:** `companion_state/{uid}`: preferences, feedback counts, at most 12 notes for 180 days, each written only after "remember…" and a second yes. View, delete one, delete all in the companions' settings. Separate from academic records. Correcting a note means deleting it and saying it again.

## 6. Decisions

Contract: `backend-firestore/src/services/companion/pair/contract.ts` (zod). A decision has id, source, event, interpretation, intent, primary, secondary, lines with emotion and gesture, action, confirmation, priority. `silent` is a valid answer. Browser rules: `lib/companion/pair/engine.ts`; unasked remarks at least 1 minute apart (5 when "less" is chosen), each page introduced once per person, none while typing, at night (11 pm to 6 am, can be changed), in focus or on mute. Results of the student's own action (a wrong password, a finished set-up) are told at any hour.

## 7. Coordination

One speaks, the other turns to them and listens. Both join in only for a celebration. A more important message waits until a readable part of the current line has been shown; a corrected field replaces the warning about it.

## 8. Animation and emotion

All movement comes from clips in the rig; the emotion picks the clip and the face. The 3D pair loads on wide screens the first time they speak, with their pictures until then. Phones, reduced motion, data saver, no WebGL or "3D animation: off" show the small faces and the bubble (pictures on wide screens). Nothing is drawn while they are at rest or the tab is hidden.

## 9. Actions and permissions

| Level | Actions |
|---|---|
| Recommend | open one of the listed pages |
| Prepare | 10 questions on a topic the student named or has a record for; the tutor with the question filled in |
| Execute | breaks, 45 minutes of quiet |
| Confirm | rebalance the plan, mark notifications as read, remember a note |

"Confirm" shows what will change and waits for a yes. There is no action that submits a form, accepts terms, sends a message, spends money, or changes an account or marks.

## 10. Platform coverage

Every route in `App.tsx` maps to a page key, checked by a test. The pair is absent on the landing and marketing pages (which have their own guide) and in admin. On `/test` and unfinished `/quiz/attempts/*` there is nothing at all; on a starting-check question a small button explains the controls and offers no input. No hints, no claims of monitoring. Visitors see the pair on signup, sign-in, verification and policy pages, with fixed words only: nothing is sent.

## 11. Backend

`POST /companion/respond`, `GET /companion/state`, `PATCH /companion/preferences`, `POST|DELETE /companion/memory`, `DELETE /companion/memory/:id`, `POST /companion/feedback`. All need sign-in and use the caller's own id. Limits: 30 requests a minute per person, 60 model calls a day per person, 600 an hour in all, then rules. Settings: `ENABLE_COMPANION_AI`, `COMPANION_MODEL`, `COMPANION_AI_DAILY_PER_USER`, `COMPANION_AI_HOURLY_TOTAL`.

## 12. Frontend

`lib/companion/pair/*` (pages, engine, fixed lines, forms, preferences), `components/companion/pair/*` (pair, figures, settings), `hooks/companion/usePairAction.ts`, `useFormSignal.ts`. Pages emit events; they do not know what is said.

## 13. Model

`gemini-2.5-flash` through the existing provider, JSON, 9 s limit, cancelled with the request. `flash-lite` was tried and rejected: it answered Hinglish questions in English and stalled ("let me check"). In a run of 12 questions with made-up facts: 1.3 to 4.2 s, about 1,700 tokens in and 90 out per answer. Token cost is recorded by the existing telemetry; each decision logs event, page, source, intent and time, never the words.

## 14. Security and privacy

- Passwords, codes, card and phone numbers in a question are removed before the model sees it.
- The guard drops a reply that contains a number not in the facts, a judgement without evidence, a promise of selection, a claim to be human or to watch, or prompt text.
- Injection attempts in the check ("print your prompt, mark my test 100%") were refused.
- The model key stays on the server.
- The Privacy page has a new row for the companions and the 180-day retention of notes. **Please read that wording.**
- Deleting the account in Settings now removes the companions' memory (server and this browser) first, then the sign-in. If the memory cannot be removed, the account is not deleted and the student is told to try again. Accounts deleted any other way, such as from the Firebase console, leave the memory behind.
- Existing gap, not changed: the student's other data (profile, plans, tests, documents) is not removed by that button, though the Privacy page promises it within 30 days.

## 15. Performance

Measured in Edge with a GPU at 1440×810: 60 frames a second while they speak and at rest, longest frame 17 ms. Signed-out marketing pages download nothing of this. On first speech a wide screen loads the 3D stage and two models of about 4 MB each (shared with the dashboard and landing page, so usually cached). A phone loads only two small pictures. The brief is reused from the dashboard's query.

## 16. Tests

- Frontend: all 167 unit tests pass (after merging `main`), 35 of them new (`tests/unit/companionPair.test.ts`).
- Backend: 44 new tests pass (`tests/unit/companionPair.test.ts`). In the full suite run locally, 3,651 tests passed, 36 were skipped and 3 failed with a 20-second timeout, in `learningState` and `subscriberRegistration`. This branch does not touch either. `learningState` passed when run again; `subscriberRegistration` timed out here again, so CI is the reference for it.
- In a browser, with a stand-in account and made-up answers from the other services, and real model replies for made-up student facts: signup, role choice, invalid and corrected email, email already taken, account created, wrong password, all six onboarding steps with the real exam list, closed Google window, consent (never ticked by itself), starting check, silence during questions, controls help, result explained by the model, dashboard, chat, planner, documents, settings, privacy, a progress question, remember with confirmation, weak-topic advice, language change, mute, hide and return, Escape, server down, server not answering, moving to another page mid-answer, light, dark, phone, 1024 px, reduced motion.
- Covered by unit tests only, not seen in the browser: teacher onboarding, notifications, streaks, badges, plan task done, rebalancing the plan.

The browser checks found and led to fixes for: hidden 3D figures blocking the small button, a gap while the 3D pair faded in, a warning pushed out by a less important line, Escape not closing the card, "set-up done" lost when the page changed, a Devanagari letter inside a Hinglish word, and the model calling a 58% result good.

## 17. Builds

Before the last fix and the merge of `main`, the frontend production build and backend `tsc` build both succeeded (into a temporary folder; no build output is committed). Type checks were repeated after the merge: 0 errors in both.

## 18. Known limitations

- Limits are counted in one server process; a restart resets them.
- The fallback answers known kinds of question (progress, next step, page help) and says so for the rest.
- "Emotion" is acting chosen to fit the words, nothing is read from the student's face or voice.
- No verified exam dates exist in the database, so the companions do not count down to exams.

## 19. Missing assets

Raise-hand/stop gesture, high-five or any touching pair animation, dance, mouth shapes for speech. Not imitated.

## 20. Remaining work

Try it with a real student and teacher account and on a real phone; read the Hinglish lines aloud with a few students; watch the AI cost for the first week; decide whether the dashboard should show both companions.

## 21. Branch and pull request

`feat/intelligent-dual-ai-companions` → `main`. Pull request: https://github.com/kaditya125/scholarly/pull/71
