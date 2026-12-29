# Exam-aware onboarding and baseline assessment

Audit, rebuild and test report. 29 December 2026.

Status words used here: **PASS** means it ran and succeeded, **FAIL** means it ran and did not, **BLOCKED** means it could not be run here.

## 1. Executive summary

**What was wrong.** Every student got the same ten screens whatever the exam. An SSC, UPSC or CTET student was asked for a school board. The baseline was called adaptive but was not: the browser sent the answer as `userAnswer`, the server's adaptive step read `selectedOption`, so every answer counted as wrong. One wrong answer could mark a topic weak, the result overwrote what the student had said about their own level, and parts of the report were written by a language model instead of being measured.

**What changed.**

- One validated configuration on the server describes 23 goals: 21 exams or school tracks with a baseline, plus College and Other without one. Onboarding, Settings, profile validation, the baseline and the Test Center cards read it.
- Onboarding asks only what the chosen exam needs. No recruitment or entrance exam asks for a board.
- The baseline asks one question at a time, moves up or down a level per subject, saves each answer on the server, and resumes at the same question.
- Every question, past paper or AI-written, is solved again without its key and kept only if the two answers agree.
- The report states only what the answers show, says how much evidence there is, and keeps the student's own view of their level apart from the measured one.
- The result reaches the tutor, planner, learning state, dashboard, passport, practice and the study companion.

**What it does not do.** Fifteen exams have no past papers we can trust, so their questions are AI-written and labelled so. "Checked twice" lowers the chance of a wrong question; it does not remove it (section 16).

## 2. Existing workflow audit

This is the flow before the change (base commit `4e558694`).

```mermaid
flowchart TD
  A[Welcome] --> B[Goal: one of a fixed list]
  B --> C[Board: shown to everyone]
  C --> D{School-like goal?}
  D -- yes --> E[Stream]
  D -- no --> F[Subjects: one shared list]
  E --> F
  F --> G[Level]
  G --> H[Target: generic form]
  H --> I[Study time]
  I --> J[Learning style]
  J --> K[Language]
  K --> L[Loading screen with invented progress messages]
  L --> M[Pre-assessment screen]
  M --> N[Batches of questions, keys sent to the browser]
  N --> O[Submit]
  O --> P[Report, partly written by a language model]
```

Screen by screen. "Stored" means a field of `users/{uid}/profile/onboarding` unless another place is named.

| Screen | Asked | Why | Options came from | Relevant to the exam? | Required | Depended on the previous choice | Stored | Read by | Affected the baseline |
|---|---|---|---|---|---|---|---|---|---|
| Welcome | Nothing | Greeting | none | no | no | no | none | none | no |
| Goal | Exam or class | Decides everything | `GOAL_GROUPS` in the browser | yes | yes | no | `goal`, `targetExam` | Tutor, tests, planner, baseline | yes |
| Board | School board | "Ground answers in your curriculum" | `BOARDS` in the browser | **only for school** | no | **no, shown to all** | `board` | Prompt text, digital twin | no |
| Stream | School stream | Suggest subjects | `STREAMS` | school and some entrance exams | no | yes | `stream` | Subject suggestion | only through subjects |
| Subjects | Any subjects | Scope | One shared `SUBJECTS` list | **often not**: any exam could pick any subject | yes | suggestion only | `subjects` | Tutor, baseline | partly: NEET ignored a deselected subject |
| Level | Beginner to advanced | Explanation depth | `LEVELS` | yes | no | no | `preparationLevel` | Tutor | yes, and the result then **overwrote it** |
| Target | Score, rank, percentile | Planner goal | Generic form | often not, e.g. a percentile for UPSC | no | no | Student goal record | Goal gap, planner | no |
| Study time | Hours a day | Plan size | `STUDY_TIMES` | yes | no | no | `dailyStudyHours` | Planner | no |
| Learning style | Formats | Explanations | `LEARNING_STYLES` | yes | no | no | `learningStyles` | **Never reached the tutor**; the twin reused it as "strong areas" | no |
| Language | Language | Tutor language | `LANGUAGES` | yes | no | no | `preferredLanguage` | Tutor | yes, question language |

Defects found:

1. Adaptation never worked, because of the `userAnswer` / `selectedOption` mismatch.
2. Resuming lost the answers already given.
3. The baseline result overwrote the self-reported level.
4. `weakTopicDetails` was written in a shape nothing could read, and it replaced statistics gathered from practice.
5. Learning style, stage and target never reached the tutor.
6. One question decided "weak" or "strong". Stages and tiers were ignored.
7. The digital twin held values written by a language model, learning styles shown as strong areas, and default values such as CBSE, Class 10 and 95%.
8. The report page opened before the submission had finished.
9. An optional answer could not be cleared, and profile completion penalised exams that have no board.
10. The suggested SSC subject "Quantitative Aptitude" was not in the list it was chosen from.
11. The intro promised "20–25 questions" and "about 20 minutes" without support for either.
12. The browser received answer keys and explanations with each question.
13. The Profile page showed NEET, CBSE, Class 12 and Science to a student with no goal, and saved them. Settings had another exam menu (three Bihar TRE entries) that saved only in that browser.
14. Analytics showed "+N marks", computed from a language model's guess.
15. The Test Center gave CTET, IBPS PO, GATE and other students SSC CGL or JEE Main cards. JEE Main students saw an SSC IMD revision panel, because the check looked for the letters "je", and it always said "30 Days Left".

## 3. Examination configuration audit

The configuration is `backend-firestore/src/services/exam/onboardingConfig/` (`types.ts`, `topics.ts`, `catalog.ts`, `index.ts`), served by `GET /api/exam-config` and `GET /api/exam-config/:examId`. It is generated below from the code, not retyped.

| Exam | Structure questions asked | Subjects (config) | Syllabus source | Targets offered | Past papers used |
|---|---|---|---|---|---|
| School (Class 6–12) (`SCHOOL`) | Which class are you in?; Which board?; Which stream? (conditional) | Mathematics, Science, Social Science, Mathematics, Science, Social Science, Physics, Chemistry, Mathematics, Biology, Accountancy, Business Studies and 10 more | broad, broad-areas-2026 | score | none, AI-written |
| JEE Main (`JEE_MAIN`) | Which paper are you taking? | Physics, Chemistry, Mathematics, Aptitude Test (not assessed), Drawing Test (not assessed), Planning | official, 2026 | percentile, score, rank | jee-main-official, 124 papers |
| JEE Advanced (`JEE_ADVANCED`) | none | Physics, Chemistry, Mathematics | secondary, 2026-areas | rank, score | none, AI-written |
| NEET UG (`NEET_UG`) | none | Biology, Physics, Chemistry | official, 2026 | score, rank | neet, 4 papers |
| UPSC CSE (`UPSC_CSE`) | What are you preparing for first?; Your optional subject (conditional) | History and National Movement, Geography, Polity and Governance, Economy and Social Development, Environment and Ecology, General Science, Current Events (not assessed), CSAT (qualifying), Ethics, Integrity and Aptitude (not assessed), Essay (not assessed), Optional Subject (not assessed), Language Papers (qualifying) (not assessed) | official, 2026 | qualify, rank | upsc-mirror, 15 papers |
| BPSC CCE (`BPSC_CCE`) | What are you preparing for first? | History of India and Bihar, Geography of India and Bihar, Polity and Economy, General Science, General Mental Ability, Current Affairs (not assessed), Essay (not assessed), General Hindi (qualifying) (not assessed) | secondary, 72nd-cce | qualify, rank | official-key, 6 papers |
| State PSC (`STATE_PSC`) | Which state’s commission? | History, Geography, Polity and Governance, Economy, General Science, Environment and Ecology, Reasoning and Aptitude, State-specific General Knowledge (not assessed), Current Affairs (not assessed) | broad, common-gs-areas | qualify, rank | none, AI-written |
| SSC CGL (`SSC_CGL`) | Which tier are you preparing for?; Which posts are you aiming for? (conditional) | General Intelligence and Reasoning, General Awareness, Quantitative Aptitude, English Comprehension, Computer Knowledge (qualifying), Statistics, Finance and Economics | official, 2026 | qualify, score, rank | ssc-transcribed, 68 papers |
| SSC CHSL (`SSC_CHSL`) | Which tier are you preparing for? | General Intelligence and Reasoning, General Awareness, Quantitative Aptitude, English Comprehension, Computer Knowledge (qualifying) | official, 2026 | qualify, score, rank | ssc-transcribed, 207 papers |
| RRB NTPC (`RRB_NTPC`) | Which posts?; Which test are you preparing for? | Mathematics, General Intelligence and Reasoning, General Awareness | secondary, cen-2025-pattern | qualify, score | none, AI-written |
| IBPS PO (`IBPS_PO`) | What are you preparing for first? | English Language, Quantitative Aptitude, Reasoning Ability, Data Analysis and Interpretation, General, Economy and Banking Awareness, Descriptive Paper (not assessed) | official, 2026 | qualify, score | none, AI-written |
| SBI PO (`SBI_PO`) | What are you preparing for first? | English Language, Quantitative Aptitude, Reasoning Ability, Computer Aptitude, Data Analysis and Interpretation, General, Economy and Banking Awareness, Descriptive Paper (not assessed) | secondary, 2026-pattern | qualify, score | none, AI-written |
| RBI Grade B (`RBI_GRADE_B`) | What are you preparing for first? | General Awareness, Quantitative Aptitude, Reasoning, English Language, Economic and Social Issues, Finance and Management, English (Writing Skills) (not assessed) | secondary, 2026-pattern | qualify, score | none, AI-written |
| CTET (`CTET`) | Which paper are you taking?; Your Paper II subject group (conditional); Language I; Language II | Child Development and Pedagogy, Mathematics (Paper I), Environmental Studies, Mathematics (Paper II), Science, Social Studies / Social Science, Language I: English, Language I: Hindi, Language I (not assessed), Language II: English, Language II: Hindi, Language II (not assessed) | official, 2026-september | qualify, score | official-key, 4 papers |
| Bihar STET (`BIHAR_STET`) | Which paper are you taking?; Your subject (conditional); Your subject (conditional) | Mathematics, Science, Social Science, English, Hindi, Sanskrit, Urdu (not assessed), Bengali (not assessed), Maithili (not assessed), Arabic (not assessed), Persian (not assessed), Physical Education (not assessed) and 35 more | secondary, 2025-26-pattern | qualify, score | none, AI-written |
| Bihar TRE (`BPSC_TRE`) | Which classes do you want to teach?; Your subject (conditional); Your subject (conditional); Your subject (conditional) | Mathematics and Science, Social Science, English, Hindi, Sanskrit, Urdu (not assessed), Mathematics, Science, Social Science, English, Hindi, Sanskrit and 44 more | official, tre-4.0-advt-15-2026 | qualify, score | official-key, 3 papers per subject at most |
| UGC NET (`UGC_NET`) | Your Paper 2 subject | Paper 1: Teaching and Research Aptitude, Paper 2: Your subject (not assessed) | secondary, paper-1-ten-units | qualify, percentile | none, AI-written |
| CUET UG (`CUET`) | none | English, Hindi, Assamese (not assessed), Bengali (not assessed), Gujarati (not assessed), Kannada (not assessed), Malayalam (not assessed), Marathi (not assessed), Odia (not assessed), Punjabi (not assessed), Tamil (not assessed), Telugu (not assessed) and 25 more | official, 2026 | score, percentile | none, AI-written |
| GATE (`GATE`) | Which paper are you taking? | General Aptitude, Engineering Mathematics, Computer Science and Information Technology core, Mechanical Engineering core, Electrical Engineering core, Electronics and Communication Engineering core, Civil Engineering core, Your paper’s core subjects (not assessed) | official, 2027 | rank, score, qualify | none, AI-written |
| Olympiads (`OLYMPIADS`) | Which classes are you in? | Mathematics, Science, Mathematics, Science, Physics, Chemistry, Biology | broad, broad-areas | qualify, rank | none, AI-written |
| Foundation (Class 8–10) (`FOUNDATION`) | Which class are you in? | Mathematics, Science, Mathematics, Science, Mental Ability | broad, broad-areas | score | none, AI-written |
| College (`COLLEGE`) | none | none | broad, none |  | no baseline |
| Other (`OTHER`) | none | none | broad, none |  | no baseline |

"Official" means the structure was read from the conducting body's own document. "Secondary" means published sources agree but the body's own document could not be read. "Broad" means only general areas are listed, because the real syllabus varies. The product shows a note where this matters.

CTET, Bihar STET and Bihar TRE are three separate exams with separate papers. Qualifying parts, such as SSC CGL Computer Knowledge and UPSC CSAT, are labelled as qualifying and are not preselected. TRE 4.0 follows Advertisement 15/2026 (22 September 2026): one objective paper of 150 questions in 2 hours 30 minutes and no Prelims. It replaced 14/2026, which the first version of this work used.

## 4. Conditional rendering

The order is: Exam → Your paper (only when the exam has structure questions) → Subjects → Level → Target (only the kinds this exam uses) → Preferences → Intro to the check.

- Board appears only for School. Class appears for School, Olympiads and Foundation. Stream appears only for School Classes 11 and 12.
- Changing an answer clears only the picks that no longer fit, and the page says which.
- The server applies the same rules when it saves. It refuses missing structure answers, subjects from another exam, too many subjects, and the same language twice for CTET.
- A test compares the browser rules with the server rules for every exam and structure combination it generates (only four options are tried for the second CTET language).
- Profiles saved earlier keep working. The exam is worked out from the old goal text, and a goal the configuration does not know is left as it is.

## 5. Syllabus and subject mapping

| Exam | Source |
|---|---|
| SCHOOL | NCERT subject areas for Classes 6 to 12 |
| JEE_MAIN | https://jeemain.nta.nic.in |
| JEE_ADVANCED | https://jeeadv.ac.in |
| NEET_UG | https://neet.nta.nic.in |
| UPSC_CSE | https://www.upsc.gov.in |
| BPSC_CCE | https://bpsc.bihar.gov.in |
| STATE_PSC | General Studies areas common to state commissions |
| SSC_CGL | https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf |
| SSC_CHSL | https://ssc.gov.in/home/notice-board |
| RRB_NTPC | https://www.rrbcdg.gov.in |
| IBPS_PO | https://www.ibps.in |
| SBI_PO | https://sbi.bank.in/web/careers |
| RBI_GRADE_B | https://opportunities.rbi.org.in |
| CTET | https://ctet.nic.in/information-bulletin/ |
| BIHAR_STET | https://bsebstet.org |
| BPSC_TRE | https://bpsc.bihar.gov.in (Advertisement 15/2026) |
| UGC_NET | https://www.ugcnetonline.in/syllabus-new.php |
| CUET | https://cuet.nta.nic.in |
| GATE | https://gate2027.iitm.ac.in/exam_papers_and_syllabus |
| OLYMPIADS | School subject areas at Olympiad depth |
| FOUNDATION | NCERT subject areas for Classes 8 to 10 |
| COLLEGE | none |
| OTHER | none |

Subjects are selected automatically from the exam and its structure answers, and each can be unticked. The topic count on screen is the length of that subject's topic list. JEE Main and NEET also list units that have left the syllabus, checked against the stored 2026 syllabus text, and a question on one is refused.

`syllabus.version` is saved with the profile and with each result. A target year is saved, but no exam has two syllabus versions side by side yet: a revision means editing the configuration.

## 6. Target and learning preferences

- Target is optional. Each exam offers only the kinds in the section 3 table. A new target replaces the old one, and changing exam closes a target that belonged to the previous exam.
- Study hours are used by the planner. Language decides the tutor's fallback language and the question language. Explanation preferences now reach the tutor prompt.
- The self-reported level sets only the first question's difficulty and is never overwritten.

## 7. Baseline assessment architecture

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Baseline service
  participant Q as Question service
  participant F as Firestore
  B->>S: GET /plan
  S-->>B: subjects, question count, sources
  B->>S: GET /start
  S->>Q: prepare the first subject
  Q->>F: read past papers
  Q->>Q: solve each question without the key
  Q-->>S: checked questions
  S->>F: save the session
  S-->>B: one question, no key
  B->>S: POST /answer
  S->>F: save the answer first
  S->>S: choose the level and topic
  S-->>B: next question
  B->>S: POST /submit, no answers in it
  S->>F: mark the stored answers, save the result
  S-->>B: report with keys and explanations
```

- Length: 12 questions for one subject, 8 each for two, otherwise 20 divided by the number of subjects, at least 3 each.
- An answer is saved before the next question is prepared, and sending it twice changes nothing.
- A request never waits more than 25 seconds. After that the server says `preparing` and the browser asks again, because proxies commonly cut a request at 60 seconds.
- If the question service is down the student sees that and can retry. General questions are never used as filler.
- Restarts are limited to five an hour per student, because each one writes new questions.

## 8. Question sources

Read-only census of the live database, 28 December 2026: `pyq_questions` 98,235, `question_bank` 5,306, `book_questions` 28,770.

| Exam | Records | Used | Label shown |
|---|---|---|---|
| SSC CGL | 14,009 | 68 papers | Past paper, transcribed |
| SSC CHSL | 21,098 | 207 papers | Past paper, transcribed |
| JEE Main | 13,640 | 124 papers | Past paper |
| NEET UG | 3,276 | 4 papers | Past paper, official key (2020). Past paper, key from a coaching site (2025, 2026) |
| UPSC CSE | 2,048 | 15 papers | Past paper, unofficial key |
| BPSC CCE | 1,155 | 6 papers | Past paper, official key |
| UGC NET | 34,738 | none: numeric answers and scan damage | AI-written |
| Bihar TRE | 11,585 | 9,725 questions from BPSC's official booklets. The other 1,860 all answer "A" and are not used | Past paper, official key |
| CTET | 417 | 4 papers. Language sections are AI-written | Past paper, official key |
| Bihar STET | 6,300 | none: every answer is "A" | AI-written |
| GATE CS | 100 | none: suspicious | AI-written |
| JEE Advanced, IBPS PO, RRB NTPC | 42, 9, 10 | none: too few | AI-written |
| CUET, SBI PO, RBI Grade B, State PSC, school boards | 0 | none | AI-written |

- The papers came from samples of up to 5,000 records per exam, so a good paper outside the sample is not used yet.
- A paper is refused as a whole if one letter holds 60% or more of its answers. Single questions are refused if they need a figure, table, passage or underlining, are damaged, are in Hindi, or were withdrawn.
- **Qdrant is not used by the baseline**, and neither are `question_bank` or `book_questions`. Papers are read from Firestore by paper id.
- AI questions come from the app's existing Gemini provider. Each is solved again without its key. Word-to-code questions are never AI-written, because the checker passed one that was wrong. Papers are used only where the check is in English; a student who chose Hindi or bilingual gets AI-written questions, except in English papers.

## 9. Difficulty selection

- Start: beginner → Easy, intermediate → Medium, advanced → Hard.
- Up one level after a right answer, down one after a wrong answer or "I don't know this yet". A right answer marked as a guess does not move it. Speed is recorded but never scored.
- Up to a third of a subject's questions may return to the last topic, wrong answers first.
- The level of a question comes from the number of steps the checker counts: 1 is Easy, 2 to 4 Medium, 5 or more Hard. Stored difficulty was not usable: nearly all "Medium" for SSC and NEET, and missing for UPSC.
- This is a staircase, not an IRT model, which would need calibrated questions Sadhya does not have.

Two faults were found by answering everything right at a student's pace. Before the fixes, a run of 12 right answers met 2 Hard questions. After them, a run of 12 met 5.

## 10. Student level analysis

| Measure | Rule |
|---|---|
| Estimate, 0–100 | Average over answers. Right: Easy 40, Medium 70, Hard 100. Wrong or not known: Easy 0, Medium 25, Hard 50. A guessed right answer counts half. At least two answers are needed. |
| Level | Below 40 Building foundations. Strong needs 70 or more **and** two Hard questions right without guessing. Otherwise Developing. |
| Evidence | 8 or more answers high, 4 to 7 moderate, fewer low |
| Topic | Weak: at least two answers, under half right. Strong: at least two, all right, none guessed, not all Easy. One answer is shown as "asked once". The rest are "not tested". |
| What to do first | Weak topics, then single misses, easiest first. The page shows five. |

These numbers are design choices, not calibrated statistics. The page says how sure each result is (a hint, fair or good indication). The raw estimate is not shown to the student.

## 11. Data persistence

| Data | Where |
|---|---|
| Exam, structure answers, subjects, level, preferences | `users/{uid}/profile/onboarding` |
| Target | the existing student goal record |
| Session, questions, answers, analysis | `users/{uid}/assessments/baselineSession` |
| An earlier exam's finished result | the same collection, under its attempt id |
| Summary for other features | `baselineSummary` in the profile |
| Topic statistics | `user_stats/{uid}`, merged, counted once per attempt |
| Digital twin | `users/{uid}/profile/studentDigitalTwin`, measured values only |

There are no new collections and no Firebase rule changes. The current rules already stop browsers reading these subcollections, so stored keys are not exposed. If saving to one of the later places fails, opening the report finishes the job.

## 12. Downstream integration

"Tested" means an automated test or the browser run covers it. "Code read" means the path was traced but not run end to end.

| Feature | What it now receives | Checked |
|---|---|---|
| AI tutor | Stage, target, preferences, self-reported and assessed level, weak topics, topics to check | Tested at prompt level |
| Agent tools | The same facts in the student context | Tested |
| Learning state | Baseline as its own evidence; first priority until there is practice | Tested |
| Planner | Baseline gaps first, only for the same exam | Tested |
| Dashboard | Level "from your starting check", drills | Code read |
| Student passport | Level and evidence in the private view. The shared view leaves it out. | Code read |
| Test Center | Subjects from the exam configuration | Tested, and seen in the browser |
| Documents library and study companion (merged from `main` during this work) | Subject names that find their books; the new result format | Tested |
| Revision, future assessments | Topic statistics and learning state | Code read |

## 13. UX/UI improvements

| Before | After |
|---|---|
| Ten screens for everyone | Five or six, only what the exam needs |
| One long shared subject list | The exam's own subjects, ticked, with topics to open |
| Loading screen with invented steps | Removed |
| Free choice of any target | Only the targets this exam uses, optional |
| Intro with unsupported claims | What it covers, how many questions, where they come from, what it cannot tell |
| Batches with a clock | One question, no time limit, "I don't know this yet", save and leave |
| Report with invented numbers | Result, evidence, what to do first, subject, difficulty, topic, full review |

Lime on black, Inter, and the existing controls are kept. Seen at 390, 820 and 1366 pixels wide, in light and dark. No page scrolled sideways.

## 14. Files created and modified

Created, backend: `routes/examConfig.routes.ts`; `services/exam/onboardingConfig/*` (configuration); `services/assessment/baseline/adaptation.ts` (next question), `analysis.ts` (report), `baselineBank.ts` and `baselineSources.ts` (past papers), `weakTopics.ts` (statistics).

Rewritten, backend: `services/adaptiveCat.service.ts` (writing and checking questions), `services/baselineAssessment.service.ts` (session), `services/studentDigitalTwin.service.ts` (measured values).

Modified, backend: baseline controller and routes, profile controller and service, `config/prompts.ts`, `learningState`, `passport`, `planner`, `studentGoal`, `companionBrief` and `libraryScope` services, `agents/memory/studentContext.ts`, three type files.

Created, frontend: `components/onboarding/ExamFields.tsx`, `components/assessment/QuestionText.tsx`, `hooks/useExamDraft.ts`, `hooks/useExamPersonalization.ts`, `hooks/api/useBaseline.ts`, `hooks/api/useExamConfig.ts`, `lib/examConfig.ts`, `lib/api/examConfig.ts`.

Rewritten, frontend: `Onboarding.tsx`, `BaselineAssessmentEngine.tsx`, `AssessmentReportDashboard.tsx`, `LearningProfileSettings.tsx`.

Modified, frontend: `Settings.tsx`, `Profile.tsx`, `Analytics.tsx`, `StudentDashboard.tsx`, four Test Center components, two dashboard components, passport chapter and type, `examPersonalization.ts`, `onboardingOptions.ts`, `studentDigitalTwin.ts`.

Deleted, no longer used: `CustomizeProfileModal.tsx`, `GoalCapture.tsx`, `PreAssessmentScreen.tsx`, `StudentDigitalTwinCard.tsx`, `useAdaptiveAssessment.ts`.

Tests: `onboardingExamConfig`, `baselineAdaptation`, `baselineFlow`, `onboardingLibraryScope` and frontend `examConfig` are new; seven existing test files were updated.

## 15. Test results

**Automated checks**

| Check | Result |
|---|---|
| Backend type-check | PASS, 0 errors |
| Frontend type-check | PASS, 0 errors |
| Backend tests, whole suite | 3,593 passed, 36 skipped, 3 stopped at the 20-second limit. Those 3 (`learningState` 1, `subscriberRegistration` 2) PASS with a 90-second limit. `subscriberRegistration` also times out on plain `main` on this computer; `learningState` was not compared there. |
| Frontend unit tests | PASS, 110 of 110 |
| Backend production build | PASS |
| Frontend production build | PASS, 43 routes prerendered |

The builds and the whole test suite ran before the last small merge from `main` (notebook file downloads, no shared files). Both type-checks were repeated after it.

**Browser journeys.** The real pages and server code, with real AI calls and past papers read from the live database. Sign-in was simulated and everything was saved in memory, so no real student data was touched. A script answered in about a second per question. Each journey went from onboarding to the report and reloaded at question 4; the 3 saved answers were kept every time.

| Exam | Screen | Result | Questions | Past papers | Off-syllabus topics | First question | Longest later wait |
|---|---|---|---|---|---|---|---|
| SSC CGL | Desktop, dark | PASS | 20 | 18 | 0 | 43 s | 32 s |
| JEE Main | Phone, light | PASS | 18 | 14 | 0 | 29 s | not noted |
| NEET UG, Physics unticked | Desktop, light | PASS | 16, none from Physics | 15 | 0 | 24 s | 50 s |
| UPSC CSE | Desktop | PASS | 17 | 13 | 0 | 66 s | 92 s |
| BPSC CCE | Desktop | PASS | 20 | 15 | 0 | 39 s | not noted |
| CTET | Phone, light | PASS | 20 | 0 | 0 | 52 s | 26 s |
| IBPS PO | Tablet, light | PASS | 20 | 0 | 0 | 26 s | 43 s |

SSC CGL, NEET, CTET and IBPS PO were run on the near-final code. JEE Main, UPSC and BPSC ran earlier the same day and were not repeated after the later changes. "Off-syllabus" means a topic that is not in the exam's configuration.

**Other checks**

| Check | Result |
|---|---|
| Settings, Test Center, report, onboarding on phone and desktop; the last three also on tablet | PASS, no sideways scrolling |
| No result yet; question service down at the start and during an answer, then retry | PASS |
| Right answers only, 25 seconds each, SSC CGL Quantitative Aptitude | PASS: first question 14 to 24 s, no later wait, 5 Hard of 12 |
| Rendering rules for every exam and structure combination | PASS |
| Old profiles, exam change, double submission, interrupted saving | PASS (automated) |
| Real sign-in with a real account and live database writes | BLOCKED: not attempted, to avoid writing to production |
| Tutor, planner, dashboard and passport in the browser after a baseline | BLOCKED here: covered by tests or code reading only (section 12) |
| Screen reader | BLOCKED: not run |

## 16. Remaining issues

1. **AI questions can still be wrong.** The writer and the checker use the same model, so they can share a mistake. The checker accepted a faulty letter-code question four times out of four; that kind is now blocked, but others may exist. A teacher should review samples before this is relied on.
2. **Past papers can still be damaged.** Known patterns are refused. Others may get through in small numbers.
3. **Fifteen exams have no trusted past papers** (section 8). This needs a verified corpus, not code.
4. **Difficulty is judged, not measured.** Real answer data would allow calibration.
5. **Waiting time.** The first question took 14 to 81 seconds in the test runs on this computer, and a change of subject up to 92 seconds in the worst run, where the script answered in about a second. A student reading the questions gives the next subject time to prepare.
6. **Secondary sources.** BPSC CCE, SBI PO, RBI Grade B, RRB NTPC, Bihar STET, UGC NET and JEE Advanced need checking against official documents.
7. **Not tested by the check:** current affairs, essays, descriptive papers, drawing, several languages, UGC NET Paper 2, UPSC optionals, and GATE papers other than CS, ME, EE, EC and CE. The student sees the reason.
8. A College student's Test Center still shows UPSC cards, as before.
9. Question preparation is tracked in the server's memory. That suits today's single process; with several, the same subject could be prepared twice.
10. Changing exam repeatedly starts new checks, which costs AI calls. Restarts are limited, exam changes are not.

## 17. Git and PR details

- Branch: `fix/exam-aware-onboarding-assessment`, from `origin/main`, with later `main` changes merged in.
- Main commit: `a2e8f25e`. Follow-up commits are listed in the pull request.
- Pull request: https://github.com/kaditya125/scholarly/pull/67
- Not merged and not deployed.

## 18. Deployment checklist

- [ ] The owner approves the merge and the deployment.
- [ ] A teacher reviews sample questions for at least SSC CGL, NEET and one AI-only exam.
- [ ] Deploy the backend before the frontend. An already open old page that asks for its next batch is told to reload.
- [ ] No new environment variables, Firebase rules or indexes are needed. Confirm the paper query works with the live indexes.
- [ ] Check that the proxy timeout is above 30 seconds. Marking and answering normally take less, and long preparation now replies at 25.
- [ ] Watch Gemini use and 429 errors on the first day. Seven exams started together reached the limit in testing.
- [ ] With a real test account, finish onboarding, reload during the check, submit, then look at the tutor, planner, dashboard and passport.
- [ ] Check one older account that already has a baseline: its old result should open with the "older result" message.
- [ ] Roll back by redeploying the previous build. No stored data needs to be changed back.

## Added on 29 December 2026: official CTET, Bihar TRE and NEET 2020 papers

5,756 questions were added to the bank: 417 for CTET, 5,203 for Bihar TRE and 136 for NEET 2020. Every answer comes from the examining body's final key for that booklet's series. All 5,756 were read back from the bank and matched what was prepared.

| Check | Result |
|---|---|
| Same question printed in two TRE booklets | the two keys agree on all 2,165 |
| A model solving a sample without the key | 558 of 624 agree. CTET 32 of 32 |
| NEET 2025 against NTA's final key | 177 of 180 the same. Q140 and Q153 were wrong, and NTA accepts two answers for Q40 |
| NEET 2026 re-exam against NTA's final key | 177 of 180 the same. Q38, Q157 and Q159 differ |

The NEET corrections have not been written yet. They mark those papers as officially confirmed, which the code live today would refuse, so they go in right after this version is deployed: `ingest-teaching-neet.ts --neet-keys --execute`.

Not covered then: CTET language sections, TRE Hindi, Sanskrit and other language subjects (added below), and CTET papers after January 2021, which were not found on the official site. Two TRE papers with under 20 usable questions are in the bank but not used by the baseline. The method is in `backend-firestore/scripts/pyq/official/README.md`.

## Added on 29 December 2026: the rest of the Bihar TRE papers

BPSC's site holds 152 TRE booklets (TRE 1.0 and 2.0 from 2023, TRE 3.0 from 2024). 76 were used the first time. This round added 4,522 questions: Hindi, Sanskrit, Maithili, Bhojpuri, Magahi, Pali, Prakrit, the Language part, both TRE 1.0 primary papers, passages, and Home Science, Philosophy, Entrepreneurship, Music, Dance, Fine Arts and Physical Education. The bank now holds 9,725 official TRE questions.

| Check | Result |
|---|---|
| Same question printed in two booklets | the two keys agree on all 6,987 |
| Answers from the first round, read again | 0 changed |
| Read back from the bank | all new questions match what was prepared |
| A model solving 568 new questions without the key | 473 agree. The weakest paper (TRE 2.0 Maithili) agrees on 13 of 30, where guessing gives 6 |

A question is dropped, never repaired, when it needs a figure, a table or a passage that can't be tied to it, or when BPSC cancelled it. Not covered: Urdu, Bangla, Arabic and Persian, which are not readable as text here, the TRE 3.0 Classes 11-12 Sanskrit paper, where BPSC's link opens the Hindi booklet, and the headmaster paper, which is another post.

Two things kept TRE papers out of practice drills and the tutor, and both are fixed: they accepted only four options, and they could not check a paper that has no shift. Different Hindi questions also looked like repeats of each other. The baseline check still uses English questions only, so Hindi and Sanskrit there are written by the AI.

## Added on 29 December 2026: Bihar STET pattern, syllabus and past papers

**Pattern** (BSEB notice PR 183/2026): 150 questions in 150 minutes, 100 on the subject, 30 on Art of Teaching and 20 on Other Skills, with no negative marking. STET 2026 finished on 22 November 2026. BSEB has announced no date for the next one, so the pattern must be checked again when its notice comes out.

**Syllabus:** BSEB's STET 2023 lists for all 45 subjects, read from a coaching site's copies because BSEB no longer serves them.

**Past papers:** BSEB doesn't publish them. 7,870 questions from 55 papers (2023 to 2026) were read from response sheets that a coaching site put online with the names removed. They carry the board's provisional key, so the app never calls them official.

| Check | Result |
|---|---|
| A model answering every question without the key | 6,820 of 7,870 agree at the first attempt |
| Board's answer not given in either attempt | 797, left out |
| Damaged option, repeat or not checked | 83, left out |
| Added | 6,990, of which 6,338 are different questions |

Three papers have a badly wrong key on the sheet itself, with 35% to 42% of answers disputed: Science of 8 and 9 September 2023, and Physics of 16 November 2025. The reading is right: the Physics sheet marks binary 10101 as 12. Answers were never corrected.

**No papers were found** for Chemistry, Philosophy, Psychology, Home Science, Agriculture, Physical Education, Dance, Bangla, Arabic, Persian, Bhojpuri, Magahi, Pali and Prakrit. Urdu has only the common part.

**In the bank since 29 December 2026:** all 6,990 were created and read back, and every one matches. The 6,300 older STET records (every answer "A") are unused and unchanged. The version live today refuses the new ones, so students see them only after this release. Against the real bank, a Computer Science mock test gives 133 of the paper's 150 questions, and practice by topic works. The rights to these copies are recorded as unknown.
