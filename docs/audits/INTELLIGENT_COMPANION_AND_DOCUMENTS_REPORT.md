# Intelligent companion and personalized Documents

Branch `feat/intelligent-study-companion`, from `main` at `4e558694`. Nothing has been merged or deployed, and no production data was changed.

## Status at a glance

| Area | Status |
|---|---|
| Documents filtered by exam, class and subjects on the server | Completed, verified on the live catalogue (read-only) |
| Hero, sections, filters, search | Completed; browser checks in item 20 |
| Emotions, pokes, breaks, recommendations | Completed; browser checks in item 20 |
| Exam reminders | Partially implemented: the rules work, but no verified exam date exists in the database |
| Notification preferences and quiet hours | Blocked on `fix/notifications-production-ready` (unmerged) |
| "Recently added", difficulty filter | Not implemented: the data does not exist |

## 1. Documents page audit

- The word "Documents" appeared in the top bar and again as a very large heading.
- Every student downloaded all 68 books and all 1,467 past papers, whatever their exam; the page filtered them in the browser.
- Notebook links used `/notebooks?id=`, which the Notebooks page does not read. They now use `?open=`.
- The book page showed an invented rating (4.8 from 148 reviews), a 24-hour study time when none was known, and ingestion state presented as progress. All removed.

## 2. Duplicate heading

The second heading is gone. The top bar names the page; the header now speaks to the student.

## 3. Hero

A short headline, one line of real counts for the student's exam, one main action, a short break, and the companion on a pile of the student's own books. The main action continues the last chapter, or follows the top recommendation. A day count appears only with an official date or one the student set. Copy rules: `frontend/src/lib/companion/heroCopy.ts`.

## 4. The 3D character

The same model, face, proportions and outfit; the model files are unchanged. It now blinks, breathes, follows the pointer while it moves, falls asleep after about three minutes without input, and wakes again.

## 5. Emotions

Fifteen: happy, excited, encouraging, thinking, curious, surprised, confused, sad, disappointed, angry, sleepy, focused, celebrating, proud, listening. Each sets the real face shapes (mouth, brows, eyelids), head tilt, posture and gaze. Table: `lib/companion/emotions.ts`.

## 6. Animation architecture

- `lib/companion/events.ts`: one typed event bus.
- `lib/companion/brain.ts`: event to reaction, with priorities, cooldowns and varied lines.
- `StudentMascotStage` (dashboard) and `libraryDirector` (Documents): play the reaction and blend the face over the running clip.
- Priority: active assessment (silent), exam 50, achievement 40, advice 30, reaction 20, idle 10. A lower priority cannot cut into a higher one.

## 7. Poking

Surprised, confused, playfully irritated, then comically angry; it then ignores pokes for a moment and returns to normal. Slow, occasional taps never make it angry. A sleeping companion wakes with its own reaction. Only poking can cause anger. Rules: `lib/companion/poke.ts`.

## 8. Events

| Event | Real source |
|---|---|
| book_opened, pyq_opened | Documents |
| chapter_started, chapter_completed | Reader progress |
| practice_started | Test launch |
| assessment_completed | Submitted test or first assessment |
| answer_correct, answer_incorrect | Short activities only: tests do not reveal answers while running |
| study_streak_updated, milestone_achieved | Stored streak and badges, compared with the last visit |
| long_study_session | 50 minutes of present, active study |
| student_returned | Return to the tab |
| exam_approaching, weak_topic_detected | Recommendations from the server, not bus events |
| dashboard_opened, mascot_poked | Handled directly by the dashboard greeting and the poke rules |

## 9. Student context

Exam, class, year and subjects from the profile; goal date from the student's goal; test results and topic accuracy from the progress report; books and papers from the live catalogue.

## 10. Weak and strong topics

Taken from answered questions with a minimum number of answers. Every suggestion shows its evidence, for example "35% on Percentage across 20 answered questions".

## 11. Recommendations

Deterministic rules in `backend-firestore/src/services/companion/companionBrain.ts`; no AI writes a fact. Each has a reason, trigger, subject, topic, actions, priority, confidence, cooldown and expiry. Actions only open existing pages or start a test the student chose. Situations: weak topic, exam near, two hard results, return after a break, consistently good, no evidence, no goal, nothing urgent.

## 12. Exam reminders

Only for the student's own exam. Official, tentative and student-set dates are worded differently. `exam_notifications` is empty at present, so today only dates set by students can lead to a reminder.

## 13. Activities

Quick brain challenge, memory, rapid quiz, guess the answer, word challenge, mental math, relaxation break and "Read my face". They are optional, short, never open during a test, and give no points or streaks.

## 14. Books

`GET /api/documents/library` returns only books that fit the student's exam or class and subjects. NCERT books that support an exam's foundation are labelled with the part they serve.

## 15. Study material

The student's own notebooks, plus chapter search limited to the student's own books (`GET /api/documents/library/chapters`).

## 16. Past papers

`GET /api/documents/library/papers`: the student's exam only, 20 per page, with year, subject, language and text filters. Checked on live data:

| Student | Books | Papers |
|---|---|---|
| SSC CGL | 8 | 24 |
| NEET | 6 | 26 |
| UGC NET, Computer Science | 0 | 84 (818 of other subjects held back) |
| Class 10 | 9 | 0 |
| Nothing chosen | 0 | 0 |

## 17. API changes

Four new signed-in GET endpoints: `/documents/library`, `/documents/library/papers`, `/documents/library/chapters`, `/companion/brief`. The student is always taken from the token and responses are `private, no-store`. Existing endpoints are unchanged.

## 18. Performance work

Filtering and paging on the server, shared catalogue caching, search debounced, one cached request per resource, activities and 3D loaded only when needed, 3D paused off screen, reduced motion respected. No new Firestore subscriptions.

## 19. Files

Created:

- `backend-firestore/src/controllers/personalLibrary.controller.ts`
- `backend-firestore/src/services/companion/companionBrain.ts`
- `backend-firestore/src/services/companion/companionBrief.service.ts`
- `backend-firestore/src/services/exam/examDate.ts`
- `backend-firestore/src/services/library/libraryScope.ts`
- `backend-firestore/src/services/library/personalLibrary.service.ts`
- `backend-firestore/tests/unit/companionBrain.test.ts`
- `backend-firestore/tests/unit/companionBrief.test.ts`
- `backend-firestore/tests/unit/libraryScope.test.ts`
- `frontend/public/images/companion-female.webp`
- `frontend/public/images/companion-male.webp`
- `frontend/src/components/companion/ActivityPanel.tsx`
- `frontend/src/components/companion/CompanionEverywhere.tsx`
- `frontend/src/components/companion/CompanionFace.tsx`
- `frontend/src/components/companion/FaceGame.tsx`
- `frontend/src/components/documents/PaperShelf.tsx`
- `frontend/src/hooks/ai/usePersonalLibrary.ts`
- `frontend/src/hooks/companion/useCompanionAction.ts`
- `frontend/src/hooks/companion/useLibraryCompanion.ts`
- `frontend/src/hooks/companion/useReadingProgress.ts`
- `frontend/src/hooks/companion/useStudentMilestones.ts`
- `frontend/src/lib/api/library.ts`
- `frontend/src/lib/companion/activities.ts`
- `frontend/src/lib/companion/brain.ts`
- `frontend/src/lib/companion/chosen.ts`
- `frontend/src/lib/companion/emotions.ts`
- `frontend/src/lib/companion/events.ts`
- `frontend/src/lib/companion/heroCopy.ts`
- `frontend/src/lib/companion/poke.ts`
- `frontend/src/lib/companion/recents.ts`
- `frontend/src/lib/companion/studySession.ts`
- `frontend/tests/unit/companionBrain.test.ts`
- `frontend/tests/unit/heroCopy.test.ts`

Modified:

- `backend-firestore/src/controllers/companion.controller.ts`
- `backend-firestore/src/core/companion/ProactiveCompanion.ts`
- `backend-firestore/src/routes/companion.routes.ts`
- `backend-firestore/src/routes/documents.routes.ts`
- `frontend/src/App.tsx`
- `frontend/src/components/dashboard/AvatarThoughtBubble.tsx`
- `frontend/src/components/dashboard/StudentMascot3D.tsx`
- `frontend/src/components/dashboard/StudentMascotStage.tsx`
- `frontend/src/components/documents/BookDetailView.tsx`
- `frontend/src/components/documents/DocumentTypeRail.tsx`
- `frontend/src/components/documents/LibraryCompanion.tsx`
- `frontend/src/components/documents/LibraryCompanionStage.tsx`
- `frontend/src/components/documents/SubjectBooksView.tsx`
- `frontend/src/components/reader/ChapterReader.tsx`
- `frontend/src/hooks/ai/useLaunchTest.ts`
- `frontend/src/hooks/api/useProfile.ts`
- `frontend/src/hooks/useCompanion.ts`
- `frontend/src/lib/api/quiz.ts`
- `frontend/src/lib/api/studentDigitalTwin.ts`
- `frontend/src/lib/companionGuide.ts`
- `frontend/src/lib/companionMoments.ts`
- `frontend/src/lib/library3d/libraryDirector.ts`
- `frontend/src/pages/Documents.tsx`
- `frontend/src/pages/Reader.tsx`
- `frontend/src/pages/StudentDashboard.tsx`
- `frontend/tests/unit/companionGuide.test.ts`
- `frontend/tests/unit/companionMoments.test.ts`

## 20. Test results

| Check | Result |
|---|---|
| Backend type check | 0 errors |
| Backend tests | 236 suites, 3,277 passed, 36 skipped |
| Frontend type check | 0 errors |
| Frontend unit tests | 70 passed |
| Production builds | Frontend and backend both build |
| End to end, `our-team.spec.ts` | 13 passed, 7 failed. The failures look for wording the page no longer has on `main` (page rewritten 16 Sep, spec from 27 Aug) |
| End to end, `workspace.spec.ts`, `pipeline.spec.ts` | Not run: they need a real sign-in and a server on port 5173 |

Browser checks used the built app, a made-up signed-in student and the real services on the live catalogue, with every write blocked.

| Checked in the browser | Result |
|---|---|
| Documents for SSC CGL, NEET, UGC NET and Class 10 students | Correct headline, counts and sections |
| Light and dark; 1536 px at 1.25 scale and a 390 px phone | Good; a speech bubble running off the phone screen was found and fixed |
| Six pokes in a row, boy and girl | Surprised, confused, irritated, angry, then forgiving |
| Advice bubble on Documents and the dashboard | Shown once, with its reason and button |
| Break list, "Read my face" | Open, playable, close with Escape |
| Study-break note | Appears at 50 studied minutes (simulated clock) |
| Search and year filter | Only the student's own exam; searching "NEET" as an SSC CGL student shows no NEET papers |
| Dashboard, Tests, Chat, Profile, Notebooks, Settings, Leaderboard, Passport preview, Plan, Reader, Baseline assessment | Load without a crash |

Not checked in a browser: a real signed-in account, a real phone, the finish of a real chapter or test, waking from sleep, and the exam-date countdown. The rules behind the last two have unit tests.


## 21. Performance comparison

Measured on 29 Dec 2026 from a development machine against live data. Sizes are exact; times include the distance to the database and will differ in production.

| | Before | After (SSC CGL) |
|---|---|---|
| Data fetched on opening the page | 1,339 KB (145 KB compressed) | 3.8 KB (1.3 KB compressed) |
| First request after a server start | 24.8 s books, 10.6 s papers | 15.7 s library, 4.2 s recommendations |
| Repeat, books | 11 ms | 16 ms for the whole library |

The 3D scene ran at about 23 frames a second on the test laptop, which was busy at the time. The old page's frame rate was not measured.

Papers are now fetched only when the student opens them (7 KB per page). The old paper list took 8.8 s on repeat, but that was read through the test harness without any cache the live endpoint may have, so it is not a fair speed comparison.

## 22. Known limitations

- "Continue learning" is stored on the device, so it does not follow the student to another one.
- Most exams' papers have no subject, so a subject filter appears only where the data has it.
- There are no exam-specific books, only NCERT.
- There is no trustworthy "added" date or difficulty for books.
- `LearningStateService` reads `completedCount`, which the progress report never returns. This was so before; not changed here.
- The command palette still loads the full book list.

## 23. Remaining work

- Enter verified exam dates from official notices.
- Merge the notification fixes, then check reminders against preferences and quiet hours.
- `PyqExamView.tsx` is no longer used and can be deleted.

## 24. Branch, commit, PR

Branch `feat/intelligent-study-companion`. The commit and pull request are the ones that carry this file.
