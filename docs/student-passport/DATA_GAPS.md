# Sadhya Student Passport — Data Gaps, Bugs & Operational Risks

Verified directly from repository inspection (25 Dec 2026).

---

## 1. Critical Assets & Governance Decisions Needed (Blockers for Final Edition)

| ID | Gap | Impact | Required Action |
|---|---|---|---|
| **GAP-01** | **No authentic handwritten signature asset** anywhere in repo (`frontend/`, `srijya/`, `pitch-deck/`, `social-kit/`) | Part 5.3 explicitly forbids substituting a cursive webfont for Aditya Kumar's signature | Render a clearly labeled placeholder box (`[FOUNDER SIGNATURE ASSET PENDING]`) until Aditya supplies a transparent PNG or vector SVG |
| **GAP-02** | **Ambiguous "ESTABLISHED [YEAR]"** — TechLoom Innovations Udyam registered `30 Jun 2024`; Sadhya LinkedIn comment says `founded 2026`; no exported `SITE.foundedYear` constant | Affects Chapter 13 Founder's Seal engraving | Confirm `2026` (Sadhya) vs `2024` (TechLoom Innovations) and export `SITE.foundedYear` in `frontend/src/lib/siteConfig.ts` |
| **GAP-03** | **No public share token/revocation system** — existing `Share` button only copies `/passport`, which is auth-gated; generic `ShareModal.tsx` is a static mock | Blocks Part 12 public interactive sharing | Create `passportShares` collection with opaque random token, sanitized projection, privacy defaults (private-by-default), and revoke endpoint |

---

## 2. Concrete Bugs in Existing `passport.service.ts` (v1)

| ID | File / Line | Bug | Fix |
|---|---|---|---|
| **BUG-01** | `passport.service.ts:589,593,1031` | Selects top-level `documentCount`, `flashcardsCount`, `quizCount` on `notebooks`, whereas `types/notebook.ts:15-24` stores them under `stats.*` | Select `'stats'` and read `nb.stats?.documentCount`, etc. |
| **BUG-02** | `passport.service.ts:602-609,927-943` | `totalPodcastMinutes` only sums `podcastsInYear.slice(0, 6)` and ignores `podcasts/{id}/events` (real listening/completion logs) | Sum durations across ALL `READY` podcasts in year; aggregate `podcasts/{id}/events` separately as consumption |
| **BUG-03** | `passport.service.ts:956` | `else if (e.state === 'INVITED' || e.state === 'REQUESTED')` is dead code after the `L947` filter | Clean filter/branching logic |
| **BUG-04** | `passport.service.ts:1245` | Checks `canonicalUser?.plan === 'pro'` instead of `entitlementService.getUserPlan(userId)` | Call `entitlementService` (handles grants/subscriptions accurately) |
| **BUG-05** | `passport.service.ts:620-628,1107-1129` | `cost_records` query uses `.limit(1000)` with no date filter or `orderBy`; heavy users silently miss records for the target year; `tokenSource: 'mixed'` is never emitted | Query bounded by `timestamp` range + composite index or pre-aggregate into snapshot; emit `'measured' \| 'mixed' \| 'estimated'` honestly |
| **BUG-06** | `passport.service.ts:1196-1208` | Trusts `userStats.examReadiness` / `completionPercentage` directly, contradicting `LearningStateService` honesty rules (which withhold unverified composite readiness) | Reuse `LearningStateService.getLearningState(uid)` for readiness, priority, goal gap, and `Metric<T>` status |
| **BUG-07** | `passport.service.ts` `currentStreak` | Blindly reads `userStats.gamification.studyStreakDays` without verifying whether the student was active today/yesterday | Recompute `currentStreak` from the event date set in IST (`UTC+05:30`) |
| **BUG-08** | `passport.service.ts` cache | Unbounded per-process in-memory `Map` (5-min TTL, no max entries, lost on restart, not shared across instances) | Persist versioned compact snapshots in `studentPassports/{uid}_{year}` |
| **BUG-09** | `passport.service.ts` degradation | Per-session `chat_messages` errors are swallowed silently without adding to `meta.degradedSources` | Surface partial sampling/error counts transparently |
| **BUG-10** | `passport.service.ts:848` | `promptsSent` falls back to `chatSessionsInYear.length` when `userMessageEvents.length === 0` | Mark `PARTIAL` / fallback explicitly rather than blending session count into prompt count |
| **BUG-11** | `StudyPassport.tsx` / `PassportSpreads.tsx` | `Spread04WhatItTook`, `Spread05YourRhythm`, `Spread06ExitYear` misnumbered against `P 05`, `P 07`, `P 08`; `TOTAL_PAGES = 10` hardcoded; `STAMP 2027 PLEDGE` is `useState(false)` only | Refactor into modular `src/features/student-passport/chapters/` with persisted pledge state |

---

## 3. Product-Level Historical Data Gaps (Affecting 2026 Report Honesty)

| Priority | Gap | Root Cause in Codebase | Short-Term Handling | Long-Term Fix (Phase 2) |
|---|---|---|---|---|
| **P0** | **Mastery writes off by default** | `ENABLE_MASTERY` defaults `false` (`src/config/featureFlags.ts:107`) | Show `quiz_attempts.topicBreakdown` (`MIN_TOPIC_EVIDENCE = 3`) alongside honest `FLAG_GATED` notice when `mastery` empty | Enable `ENABLE_MASTERY` gradually + backfill from historical `quiz_attempts` |
| **P0** | **No pre-existing badges or certificates** | `user_stats.gamification.badges` always `[]`; no `certificates` collection | Rule-based **2026 Passport Medals** with exact threshold printed on card | Wire server-side achievement evaluator on canonical events |
| **P1** | **No voice session/transcript docs** | `voiceQuota.ts` keeps live sessions in memory; only `user_usage.voiceSeconds` is stored | Show verified voice tutoring minutes from `user_usage` | Persist lightweight `voice_sessions` summary doc (duration, topic, timestamp — no audio) |
| **P1** | **No textbook/Reader chapter completion tracking** | `/documents` & `/read` only fetch PDFs; no read log stored | Omit reading metrics honestly | Emit `reader.chapter_opened` / `reader.chapter_completed` events |
| **P1** | **No notebook/asset revision or study-time tracking** | `notebooks/*/assets` store creation only; `timetables` has `completed` boolean without `completedAt` | Count created resources only; label planner dates as scheduled date | Record `completedAt` on timetable tasks & revision events on assets |
| **P1** | **Baseline assessment erased on profile edit** | `userProfile.service.ts:57-63` deletes `baselineSession` on profile update | Use earliest comparable `quiz_attempts` if baseline missing | Archive baseline snapshots in `baselineHistory` subcollection |
| **P1** | **Manual-only class completion** | `types/class.ts:38-40` requires teacher setting `active -> completed`; no per-student completion flag | Label accurately as `"Teacher-completed class"` | Track per-student syllabus/assignment completion % |
| **P2** | **Flashcards, Research, Explore, Group Channels unbacked** | Listed in `unsupportedEndpoints.ts` or static mock UI | Exclude completely from passport | Out of scope for passport |

---

## 4. Firestore Cost, Index, Rule & Consistency Risks

1. **Billing incident risk (`81.7M` read units / ₹770 of ₹773 bill in Aug 2026)** — documented in `analytics.controller.ts:17-18`.Passport generation MUST **never** run unbounded collection scans on page load. Always:
   - Read from compact `studentPassports/{uid}_{year}` snapshot first.
   - Use `.select()` projections + single-field equality/range filters + hard `limit()` caps when computing a snapshot.
   - Rate-limit `?refresh=1` (e.g., max 1 rebuild / 10 min per student).
2. **`cost_records` TTL is not enabled in code** — `expiresAt` field is written, but `gcloud firestore fields ttls update` must be confirmed manually in GCP.
3. **Missing composite indexes** in `backend-firestore/firestore.indexes.json` for `test_attempts` (`userId+status+startedAt`, `userId+status+completedAt`), `classes` (`ownerUid+createdAt`), and `classAssignments/Posts/Resources/Sessions` (`classId+createdAt`).
4. **DB ID mismatch**: `src/config/firebase.ts:53` targets `'default'`, while `src/services/admin/backup.service.ts:22` targets `'(default)'`.
5. **Security bug spotted outside passport**: `/test` in `App.tsx` is not wrapped in `ProtectedRoute`; `components/notebook/ShareModal.tsx` uses raw `fetch` with `localStorage.getItem('token')`; `CRON_SECRET` unset in `requireCronSecret` logs warning and allows unauthenticated calls.
6. **Notebook typo mismatches in automation nodes**: `StudentNodes.ts` references `userStats` instead of `user_stats`; `AssessmentNodes.ts` references `quizAttempts` instead of `quiz_attempts`.
