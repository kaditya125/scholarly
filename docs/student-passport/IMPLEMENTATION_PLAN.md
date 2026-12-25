# Sadhya Student Passport — Phased Implementation Plan

Follows the specification's Phases 0–12 with explicit test gates and the mandatory **Part 15 Visual Approval Gate**.

| Phase | Scope | Key Deliverables | Verification Gate | Status |
|---|---|---|---|---|
| **Phase 0** | Complete website, authenticated app, backend, Firestore & live reference discovery | Audited routes, nav, dead/stub modules, DB collections, indexes, rules, `LearningStateService`, Gemini client, AI Studio wrapped live behavior | Verified facts & file paths only; zero invented collections | **DONE** (25 Dec 2026) |
| **Phase 1** | Student data inventory, metric matrix, gaps & architecture docs | 8 docs in `docs/student-passport/` | All 8 docs written & cross-checked against real repo | **DONE** (25 Dec 2026) |
| **Phase 2** | Fix v1 data bugs & analytics foundation | Modular `backend-firestore/src/modules/student-passport/` fixing `BUG-01..BUG-10`, wiring `LearningStateService`, `podcasts/{id}/events`, `user_usage.voiceSeconds`, `test_attempts` dedup, date-bounded `cost_records`, `AchievementCalculationService` | Jest unit tests covering every metric + zero-vs-unavailable honesty | PENDING |
| **Phase 3** | Secure annual snapshot persistence & rules | `AnnualSnapshotService` (`studentPassports/{uid}_{year}`), `passportGenerationJobs`, pledge endpoint, `firestore.rules` + composite indexes (`cost_records (userId, timestamp)` if needed) | Auth/ownership tests, refresh throttle test, rule check | PENDING |
| **Phase 4** | **Visual Approval Gate (Cover + Ch.01 + Ch.02)** | Install `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei@^10`, `gsap` (lazy chunk). Build **ONLY** Cover (`00`), Ch.01 Identity (`01`), and Ch.02 Year Stamped + Interactive Gatefold (`02`) in both Immersive 3D and Lightweight modes | Real browser Playwright screenshots compared side-by-side against AI Studio references; **STOP for explicit user visual approval** | PENDING (next after user confirms assets/plan) |
| **Phase 5** | Remaining chapters (Ch.03–Ch.13, Back Cover, Closing Card) | Syllabus Expedition, Mastery Map, AI Journey, Practice Ground, Knowledge Library, Beyond the Screen, Learning Rhythm, Rule-Based Medals, Progress You Made, Next Chapter, Founder Note | Typecheck + screenshot pass across all 16 views (real + edge-case empty/sparse student states) | PENDING |
| **Phase 6** | Full 3D book polish | All 16 views textured crisply into curved Three.js pages, spine stack thickness, cover open/close animation, gatefold camera pan, drifting foliage shadow gobo, Web Audio foley | FPS/memory check + zero clipping + WebGL-lost fallback test | PENDING |
| **Phase 7** | Lightweight Edition polish | Mobile-first responsive 2D editorial spreads, mode toggle sharing exact snapshot, `prefers-reduced-motion` auto-fallback | Playwright mobile (`390×844`) + desktop verification | PENDING |
| **Phase 8** | Grounded AI narratives | `PassportNarrativeService` via existing Gemini resilient client, Zod validation, strict no-stat-invention guardrail, deterministic fallback | Unit test mocking Gemini failure + prompt-privacy inspection | PENDING |
| **Phase 9** | Founder signature, seal & closing card | Authentic signature asset (from Aditya!), official double-bordered SVG Founder's Seal (`ESTABLISHED [CONFIRMED YEAR]`), Back Cover + Closing Next-Step Card | Visual inspection + verify zero fake cursive signature used | PENDING (blocked on GAP-01 & GAP-02) |
| **Phase 10** | High-res PDF export & revocable sharing | `@react-pdf/renderer` multi-page vector PDF (with founder signature & seal), `html-to-image` chapter PNG/social cards, `passportShares` create/view/revoke API + QR code (`qrcode.react`) + shared-view banner | Verify exported PDF text sharpness, token revocation returns 404, zero private field leak | PENDING |
| **Phase 11** | Security, accuracy & performance QA | Full audit against Firestore cost limits, ownership isolation, XSS/HTML sanitization, accessibility (keyboard/ARIA/contrast), bundle size check (3D lazy chunk isolated) | `backend-firestore` Jest + `typecheck`, `frontend` `typecheck` + `vite build`, Playwright regression | PENDING |
| **Phase 12** | Production integration & rollout | Replace `/passport` & `/wrapped` routes cleanly, update dashboard/profile links, verify `STUDENT_FEATURE_INVENTORY` links, stage phased rollout | Production build passes; user approves git commit/push | PENDING |

---

## Immediate Decisions Required Before Phase 2 & Phase 4

1. **Founder Signature Asset (`GAP-01`)**: Please supply a transparent PNG or SVG of Aditya Kumar's authentic handwritten signature (otherwise Chapter 13 will display a clearly marked placeholder).
2. **Established Year on Founder's Seal (`GAP-02`)**: Confirm whether the seal should read **`ESTABLISHED 2026`** (Sadhya product founded year per LinkedIn comment) or **`ESTABLISHED 2024`** (TechLoom Innovations Udyam registration, `30 Jun 2024`).
3. **Package Installation Approval**: Confirm installing `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei@^10`, `gsap` (and `qrcode.react` later in Phase 10) into `frontend/package.json` for genuine WebGL 3D curved-page turning.
4. **Scope Confirmation**: Confirm starting with **Phase 2–3 (backend bug fixes + snapshot persistence)** and **Phase 4 (Visual Approval Gate: Cover + Ch.01 + Ch.02 only)** before expanding to all 13 chapters.
