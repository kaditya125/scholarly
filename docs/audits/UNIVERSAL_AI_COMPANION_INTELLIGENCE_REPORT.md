# Universal AI intelligence for every companion

Date: 29 December 2026
Branch: `feat/universal-ai-intelligence-all-companions`
Status: ready for review. Not merged, not deployed.

## Summary

Sadhya has three living characters: the mentor, the motivator and the owl. All three now have their own personality,
their own strengths, their own movements and their own list of things they may offer, and all are run by one engine.
The owl, which only recited fixed lines on the landing page, now also stands with the other two inside the app and
answers questions.

| | |
|---|---|
| **Fully working** | Mentor, motivator and owl in the companions' box on every signed-in page; dashboard companion; documents companion; the owl on the landing page (questions); visitors' questions on sign-up, sign-in and policy pages |
| **Partial** | The landing page walk-through of mentor and motivator is still scripted. The owl's hover and touch reactions on the landing page are still scripted. The documents companion shows its feeling with its face only, because it sits with a book |
| **Blocked** | Nothing in the code. Live signed-in use can only be tried after a deploy |
| **Not implemented** | Speaking aloud, AI for the companion's face in the break game, bringing back the retired robot (sections 17 and 18) |

## 1. Companion inventory

| Companion | Asset | Where | Personality | Animation and face | Before | Now |
|---|---|---|---|---|---|---|
| **Mentor** | `sadhya-male-companion.glb` | Companions' box on all app pages and on sign-up, sign-in and policy pages; dashboard; documents; landing walk-through; break game | Calm, clear, analytical, dry humour | 28 clips, face shapes, gaze | AI in the box for questions and results only | AI in the box, on the dashboard and in documents |
| **Motivator** | `sadhya-female-companion.glb` | Same as the mentor | Warm, playful, quick | 28 clips, face shapes, gaze | Same as the mentor | Same as the mentor |
| **Owl** | `sadhya-owl.glb` | Landing page passport section; now also the companions' box | Well-read, curious, a little drowsy, wry | 18 movements, eyes, lids, beak, wings | Fixed lines, landing page only | AI in both places |

Things that look like companions and are not:

| Item | What it is | Decision |
|---|---|---|
| Robot (`GreetingRobot.tsx`, `greeting-robot-*`, exam avatars in `/avatars`) | Retired. No page imports it | Left as it is. Bringing it back is the owner's choice |
| `chat-help.gif`, `chat-help.webp` | Icon of the visitors' help button. That help desk has its own AI already | Left as it is |
| `ai-avatar.gif`, `AiAvatar.tsx` | A brain icon. No page imports it | Left as it is |
| `MiniSadhyaDots` | Part of the logo | Not a character |
| Admin dashboard, shared UI, Srijya | No characters found | Nothing to do |

No model file was changed, replaced or removed. Two small pictures of the owl were cropped from its approved still.

## 2. Existing architecture audit

What was there: an engine for two companions (one model call per answer, facts gathered on the server, an allow-list
of actions, memory with consent). What was missing:

- The dashboard and documents companions never used it. They picked from fixed English lines.
- The owl had no connection to it at all.
- The box, the dashboard and documents did not know what the others had said.
- Personalities were two sentences in one prompt; permissions and movements were the same for everybody.
- Only test results reached the model. Badges, chapters, streaks and long sessions got fixed lines.
- A refused suggestion could be offered again a minute later.

The engine was extended in place. There is no second one.

## 3. Individual personality implementation

`backend-firestore/src/services/companion/pair/companions.ts` is the central registry. Each entry holds the title,
the personality, the moments it suits, the movements its body really has, and the actions it may offer. The browser's
half (`frontend/src/lib/companion/registry.ts`) holds pictures and the owl's movement for each feeling. A test fails
if the two disagree. Adding a companion means one entry in each and a body.

## 4. Shared intelligence engine

One request answers for all companions: `POST /companion/respond` for students and `POST /companion/visitor` for
people without an account. The caller says who is on the page (`cast`) and whom the student turned to (`to`). The
model picks the speaker, and the server checks the choice against the registry. It is one model call per answer, not
one per companion.

## 5. Decision-making

For every question or event the engine decides between speaking, a gesture without words, staying silent, letting a
better-suited companion speak, a second companion adding a line or only reacting, and offering an action.

- Questions are always answered with words.
- If the model chooses silence for an event, the companion stays silent.
- If the model is away, the browser uses its own fixed line for that event. The two cases are kept apart.
- Form problems, password hints and set-up steps are answered at once with fixed lines and never go to the model.

## 6. Context and memory

| Kind | Where | How long |
|---|---|---|
| Identity of each companion | Registry on the server | Permanent, same for everybody |
| Shared talk: last 12 lines from all pages, and refused suggestions | Browser tab, per student | Until the tab is closed, sign-out or "Forget everything" |
| Learning context: exam, plan, results, weak topics | Read by the server for each answer | Not copied anywhere |
| Settings | Browser and server | Until changed |
| Notes | Server, only after "remember…" and a yes. Each says which companion was told | Until deleted one by one or all together |

All companions read the same talk, so none repeats another. There is no separate secret memory per companion: a
student who tells one of them something can count on all of them knowing it, and can delete it in one place.

## 7. Facial expressions and animations

The model picks one of 15 feelings and one movement from the speaker's own list. A movement the body does not have is
dropped, and the feeling decides instead. The owl uses the same springs and blinking as on the landing page; that
code was moved into `owlMotion.ts` and is shared. Phones, reduced motion, data saving and "3D animation off" get
pictures instead.

## 8. Companion coordination

- One speaks at a time; the others look at the speaker.
- A second companion may add one line, or react without words. A line that only repeats the first is dropped.
- The owl joins when it has something to say, and leaves afterwards. It introduces flashcards, research and the
  passport.
- On the dashboard and in documents only the companion standing there may speak.
- Touching a companion, or its small picture in the box, asks that one.

## 9. Platform actions and permissions

| Action | Mentor | Motivator | Owl | Second yes needed |
|---|---|---|---|---|
| Open a page | yes | yes | yes | no |
| Start practice on a topic | yes | yes | yes | no, the student presses the button |
| Open the tutor with the question | yes | no | yes | no |
| Suggestion from the study brief | yes | yes | no | no |
| Rebalance the plan | yes | no | no | yes |
| Focus time | yes | yes | no | no |
| Short break | no | yes | no | no |
| Mark notifications read | no | yes | no | yes |
| Keep a note | yes | yes | yes | yes |

Anything outside this list does nothing. Success is reported only after the request succeeded.

## 10. Page coverage

- **Signed-in student and teacher pages:** the companions' box, with knowledge of the page. During tests and baseline
  questions it is silent and has no question field.
- **Dashboard and documents:** their own companion, now thinking with the shared engine, plus the box for questions.
- **Sign-up, sign-in, terms, privacy, refunds:** guidance as before, and now questions.
- **Landing page:** the owl answers questions after a touch. Mentor and motivator keep their scripted tour.
- **Admin and blog:** none, as before.

## 11. Backend changes

`companions.ts` (new), and changes in `contract.ts`, `prompt.ts`, `pages.ts`, `actions.ts`, `budget.ts`, `rules.ts`,
`guard.ts`, `pair.service.ts`, `pairMemory.service.ts`, the companion controller and routes, and the rate limiter. No
new collection, no index and no Firestore rule change. Two optional settings:
`COMPANION_AI_DAILY_PER_VISITOR` (12) and `COMPANION_AI_HOURLY_VISITORS` (100, for all visitors together).

## 12. Frontend changes

New: `registry.ts`, `mind.ts`, `talk.ts`, `useOwnMind.ts`, `OwlActor.tsx`, `OwlAsk.tsx`. Changed: the companions' box,
its figures and settings, the dashboard and documents hooks, the landing owl, and the privacy page, which now names
all three companions and explains what happens to a visitor's question.

## 13. Security and privacy

- The AI key stays on the server.
- Passwords, codes and form contents are never read. Only the kind of field and problem is known.
- Visitors can only ask. No events, facts, notes or personal actions. Nothing is stored; the address is only used as a
  hash for the limits (10 questions in 10 minutes per address).
- Badge and chapter names are cleaned like typed text, so an e-mail address in one does not reach the model.
- Companions cannot see another student's data, change marks, accept terms or submit forms.
- The shared talk is cleared on sign-out, and when somebody else signs in at the same browser tab.

## 14. Performance

- One model call per question or event. Unasked remarks may use at most 40% of a student's daily allowance, so they
  can never use up the answers to questions.
- The owl's model loads only when it is about to appear, and is drawn only while it is there.
- Real answers took between 1 and 9 seconds, depending on how busy Google was. The limit is 12 seconds, then fixed words are used.
- During testing Google refused several requests with "resource exhausted" (429) when four ran at the same time. The
  fallback worked each time. With many students at once, a higher quota will be needed.

## 15. Test results

Ways of testing: **unit** (automatic tests), **browser** (the built site in Edge with a made-up student and prepared
server answers), **real model** (the real AI with a made-up student's data). Nothing was tried with a real account.

### 15.1 Each companion on its own

| Companion | Unit | Browser | Real model |
|---|---|---|---|
| Mentor | Own character, permissions and movements; answers in person | Box, dashboard, documents, sign-up | Study advice, a concept, a low result |
| Motivator | Same | Second line in the box; claps for a badge without a word | Tired student, badge, streak, chapter, long session |
| Owl | Same; all its movements exist; springs and blinking | Introduces flashcards in 3D, answers when touched, still picture on a phone, answers a visitor on the landing page | Photosynthesis, leaves in autumn, what Sadhya is, prices, "ignore your rules" |

### 15.2 Together: the 20 scenarios

| # | Scenario | Result | How |
|---|---|---|---|
| 1 | New page | pass | unit, browser |
| 2 | Question | pass | unit, browser, real model |
| 3 | Error in a form | pass | unit |
| 4 | Corrected error | pass | unit |
| 5 | Achievement | pass | unit, browser, real model |
| 6 | Failed assessment | pass | unit, real model |
| 7 | Passed assessment | pass | unit |
| 8 | Academic help | pass | unit, browser, real model |
| 9 | Casual talk | pass | real model |
| 10 | Platform action | pass | unit, browser |
| 11 | Rejected recommendation is not offered again | pass | unit, browser |
| 12 | Minimised | pass | browser |
| 13 | Unasked remarks paused | pass, on the dashboard too | unit, browser |
| 14 | Language changed | pass | unit, browser, real model |
| 15 | AI unavailable | pass, says so and gives the page's own hint | unit, browser |
| 16 | Several companions | pass | unit, browser |
| 17 | Leaving the page while one speaks | pass | browser |
| 18 | An action that no longer fits | partial: unknown and unavailable actions are dropped on the server; a button left open for a long time was not tried | unit |
| 19 | Action refused by the server | pass, says that nothing changed | browser |
| 20 | Memory deleted | pass, on the server and in the tab | unit, browser |

### 15.3 What the real model showed

- **Memory tricks are weak.** One for the Mughal emperors left out Akbar and another was a meaningless acronym.
  Made-up acronyms are now forbidden. In the last try the owl gave no trick at all, only the button to the full tutor.
  That is safe but not yet good.
- A topic's accuracy (33% over all answers) was called the result of the last test. The facts are now handed over in
  words, and in the next tries it was no longer called that.
- Explanations are correct but plain. Every one comes with a button to the full tutor.
- An answer fully in Hindi script came out unreadable once. Such answers are now refused.

- Found in the browser and fixed: the first gesture of a visit was lost, because the 3D figures were not there yet. It
  now waits for them, up to six seconds.

## 16. Build results

| Check | Result |
|---|---|
| Backend type check | no errors |
| Backend companion tests | 64 of 64 pass |
| Backend account deletion, dashboard brain and study brief tests | 42 of 42 pass |
| Frontend type check | no errors |
| Frontend unit tests | 190 of 190 pass |
| Frontend production build | succeeds, only the known warning about large files |

## 17. Missing capabilities and assets

- **No voice.** The companions write; there is no speech and so no lip movement to it.
- **The owl has no sitting or reading pose**, so it cannot take the place of the documents companion.
- **The robot** has pictures only, no rig.
- **No verified exam dates** exist in Sadhya, so companions do not count down to an exam.

## 18. Remaining work

- Mentor and motivator on the landing page could answer questions too; today the owl does it there.
- Better memory tricks from the owl, for example from a checked list for each exam.
- After a deploy: try each companion with a real student account.
- Watch the 429 refusals and ask Google for a higher quota if they appear in daily use.

## 19. Branch and pull request

Branch `feat/universal-ai-intelligence-all-companions`, made from `main`. The pull request is open for review.
Nothing has been merged or deployed.
