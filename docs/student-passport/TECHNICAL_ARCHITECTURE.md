# Sadhya Student Passport — Technical Architecture

Extends existing repository conventions in `D:\scholarly\backend-firestore` and `D:\scholarly\frontend` without duplicating working services.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  subgraph Sources["Existing Firestore & Auth Sources"]
    A["users / profile / goal"]
    B["chat_sessions / messages"]
    C["quiz_attempts / test_attempts"]
    D["notebooks / sources / assets / artifacts"]
    E["podcasts / events / bookmarks"]
    F["doubts / timetables / discussions / classes"]
    G["user_usage / cost_records / telemetry"]
    H["LearningStateService + MasteryEngine + SyllabusGraph"]
  end

  subgraph Backend["backend-firestore/src/modules/student-passport/"]
    AGG["StudentPassportAnalyticsService"]
    ACH["AchievementCalculationService"]
    NAR["PassportNarrativeService (Gemini + deterministic fallback)"]
    SNAP["AnnualSnapshotService"]
    SHARE["PassportShareService"]
  end

  subgraph Store["Compact Snapshot Collections"]
    P["studentPassports/{uid}_{year}"]
    S["passportShares/{tokenHash}"]
  end

  subgraph Frontend["frontend/src/features/student-passport/"]
    HOOK["useStudentPassport (one snapshot)"]
    MODE3D["Immersive 3D Mode (R3F v9 + Three.js + Drei + GSAP)"]
    MODELITE["Lightweight Edition (DOM/CSS + motion + Recharts)"]
    PDF["High-Res PDF (@react-pdf/renderer) + PNG (html-to-image)"]
  end

  Sources --> AGG
  AGG --> ACH
  AGG --> NAR
  ACH --> SNAP
  NAR --> SNAP
  SNAP --> P
  SNAP --> SHARE --> S
  P --> HOOK
  S --> HOOK
  HOOK --> MODE3D
  HOOK --> MODELITE
  HOOK --> PDF
```

---

## 2. Backend Module (`backend-firestore/src/modules/student-passport/`)

Replaces/expands the existing single-file `passport.service.ts` while keeping `/api/passport` and `/api/passport/:year` backward compatible during migration.

- **`services/studentPassportAnalytics.service.ts`**:
  - Composes existing services (`LearningStateService`, `masteryEngine.listConcepts`, `entitlementService.getUserPlan`, `syllabusGraph.service`) — **zero duplicate mastery/readiness algorithms**.
  - Fixes all 11 bugs documented in `DATA_GAPS.md` (`stats.documentCount`, all `READY` podcast durations, `podcasts/{id}/events` consumption, `user_usage.voiceSeconds`, bounded date-filtered `cost_records`, verified IST `currentStreak`, `degradedSources` per session).
  - Returns typed `Metric<T>` fields (`AVAILABLE | INSUFFICIENT_DATA | NOT_SET | STALE | UNAVAILABLE`) so missing data is never rendered as `0`.
  - Honors strict Firestore read-unit guardrails (learned from the Aug 2026 ₹770 billing incident): `.select()` projections, hard `limit()` caps, single-field equality/range filters, per-user refresh throttle (e.g., 1 rebuild / 10 min unless admin).
- **`services/achievementCalculation.service.ts`**:
  - Pure deterministic evaluator producing **rule-based 2026 Passport Medals** (each carrying `{ id, title, ruleDescription, earned, earnedAt?, progressValue, targetValue }`). Zero fabricated badges.
- **`services/passportNarrative.service.ts`**:
  - Uses existing `createGoogleGenAIClient()` + `runResilient()` (`src/services/ai/googleGenAIClient.ts`).
  - Prompt receives **only** minimal, verified aggregate numbers (NO chat messages, NO notebook text, NO email/phone/UID).
  - Output schema validated with `zod`; model may **never** output or alter numeric statistics (any prose referencing metrics is cross-checked or injected via deterministic template placeholders).
  - Deterministic fallback templates always run if AI is disabled, rate-limited, or fails validation.
- **`services/annualSnapshot.service.ts`**:
  - Reads/writes compact `studentPassports/{uid}_{year}` (`schemaVersion: 2`, `generatedAt`, `pledge`, `data`, `narratives`, `degradedSources`).
  - Handles idempotent rebuild lock via `passportGenerationJobs/{uid}_{year}`.
- **`services/passportShare.service.ts`**:
  - **Private by default.**
  - `POST /api/passport/:year/share`: generates opaque token (`crypto.randomBytes(24).toString('base64url')`), stores SHA-256 hash as doc ID in `passportShares/{tokenHash}` containing **strictly sanitized projection** (no raw chat text, no top chat title if user toggles off, no notebook titles, no private documents, no email, no internal `uid`, no assessment answers).
  - `DELETE /api/passport/:year/share/:shareId`: instant revocation (`revokedAt`).
  - `GET /api/passport/public/:token`: unauthenticated, rate-limited read returning public projection only (404 if revoked/expired).
- **`POST /api/passport/:year/pledge`**: persists student's 2027 pledge stamp timestamp on `studentPassports/{uid}_{year}`.

---

## 3. Frontend Feature (`frontend/src/features/student-passport/`)

Both viewing modes consume the **exact same `StudentPassportSnapshot`** from `useStudentPassport(year)`.

```
frontend/src/features/student-passport/
  components/    # Mode toggle, ViewerChrome, ShareDialog, SignaturePlaceholder, FounderSeal, Medals, CuttingMat
  chapters/      # Cover, Ch01..Ch13, BackCover, ClosingNextStepCard (single editorial source of truth)
  modes/
    ImmersiveBook3D.tsx      # R3F v9 Canvas, curved-page shader/mesh, camera rig, gatefold hinge, Web Audio foley
    LightweightEdition.tsx   # Crisp CSS/DOM spread viewer (mobile default + reduced-motion default + user toggle)
  scenes/        # CuttingMatPlane, FoliageShadowLight (drifting canopy gobo), PassportLightingRig
  models/        # LeatherCoverGeometry, SpineMesh, CurvedPageGeometry (vertex-bend + edge thickness), StickerTabMesh
  materials/     # Procedural PBR normal/roughness maps (pebbled leather, cotton cream paper, foil dot-matrix)
  services/      # passportApi.ts, passportPdfExport.tsx (@react-pdf/renderer), passportImageExport.ts (html-to-image)
  hooks/         # useStudentPassport.ts, usePassportAudio.ts, usePassportMode.ts
  types/         # studentPassport.types.ts (shared mirror of backend contract)
  assets/        # Vector Sadhya emblem, Founder Seal SVG, (pending authentic founder signature asset)
  tests/         # Unit + Playwright visual regression specs
```

### Key 3D Engineering Decisions (Matching Reference Benchmark)
1. **Package versions for React 19 (`^19.0.1`)**: install `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei@^10`, `gsap` (lazy-loaded ONLY inside `ImmersiveBook3D.tsx` chunk so Lightweight/mobile users pay zero 3D bundle cost!).
2. **Crisp typography inside 3D pages**: render each visible chapter spread from the actual DOM/React components into high-DPI canvas textures (`pixelRatio >= 2`, `1024×1280`+ per page, `anisotropy = max`, `SRGBColorSpace`) **with** transparent accessible DOM hit overlays for interactive CTAs (links, gatefold button, pledge stamp) — mirroring the live Google AI Studio architecture.
3. **Curved page deformation**: custom vertex-bending mesh (`PlaneGeometry(w, h, 32, 16)`) hinged on the spine edge with dynamic curl amplitude driven by GSAP timeline (`0 -> 1` flip progress), casting real self-shadows onto the opposite page; no clipping through book stack thickness.
4. **Interactive Ch.02 Gatefold**: 3rd hinged mesh (`THE WALL`) unfolding rightwards while the camera smoothly dollies back and pans left to frame all 3 panels.
5. **Mode switch & auto-fallback**: visible `IMMERSIVE 3D` | `LIGHTWEIGHT EDITION` toggle. Auto-defaults to Lightweight on viewports `< 900px`, WebGL unavailable/lost, or `prefers-reduced-motion: reduce`.

---

## 4. Export & Sharing Pipeline

1. **High-resolution PDF** (`@react-pdf/renderer`, already installed): renders vector typography + SVG charts/medals + Founder Seal + Signature directly (never blurry WebGL canvas screenshots).
2. **Individual chapter PNG / Social cards** (`html-to-image` `toPng` at `2×`/`3×`): captures actual DOM chapter layout (`1:1`, `9:16`, or spread aspect) with generous padding so peeking tabs never clip.
3. **Public Share Links**: private by default; toggleable visibility for display name (full name / first name / anonymous learner) and chat/doubt title privacy; revocable anytime; QR code (`qrcode.react`) on share card.

---

## 5. Firestore Security Rules Additions (`backend-firestore/firestore.rules`)

```
match /studentPassports/{docId} {
  // docId = "{uid}_{year}"
  allow read: if isSignedIn() && resource.data.userId == request.auth.uid;
  allow write: if false; // Admin SDK only
}
match /passportShares/{tokenHash} {
  allow read, write: if false; // Served exclusively through sanitized backend API
}
match /passportGenerationJobs/{jobId} {
  allow read, write: if false; // Admin SDK only
}
```

---

## 6. Performance, Privacy & Security Guarantees

- **Zero private leaks**: Public shares strip email, raw `uid`, chat message bodies, notebook document text, uploaded files, and raw quiz answers.
- **Zero unbounded scans**: All Firestore reads bounded with `.select()`, date filters, `limit()`, and snapshot caching.
- **Lazy bundle isolation**: Three.js / R3F / Drei / GSAP load ONLY when Immersive 3D mode mounts.
- **WebGL fallback**: Graceful ErrorBoundary + `webglcontextlost` listener switching seamlessly to Lightweight Edition.
- **Existing tests preserved**: `backend-firestore` Jest unit tests + `frontend` `tsc --noEmit` + Playwright visual checks after each phase.
