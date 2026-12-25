# Sadhya Student Passport — Product Discovery

> **Edition:** Annual Student Learning Report — First Edition 2026  
> **Source of truth:** Actual repository at `D:\scholarly` (`frontend/`, `backend-firestore/`, `shared-ui/`, `srijya/`), audited 25 Dec 2026.  
> **Reference benchmark:** `https://aistudio.google.com/wrapped/b7ead499-8a60-4f5b-819b-1b1f9212cfac` (live Three.js 3D Builder Passport inspected directly + 9 supplied screenshots).

---

## 1. Verified Brand & Legal Identity

Verified directly from `frontend/src/lib/siteConfig.ts`:

| Field | Verified Value | Source |
|---|---|---|
| Product name | `Sadhya` (Sanskrit: साध्य — "that which is to be attained") | `SITE.name` (`siteConfig.ts:20`) |
| Tagline | `Every goal, attainable.` | `SITE.tagline` (`siteConfig.ts:26`) |
| Domain | `https://sadhya.app` | `SITE.url` (`siteConfig.ts:33`) |
| Parent brand | `Srijya` | `SITE.parentBrand` (`siteConfig.ts:59`) |
| Legal entity | `TechLoom Innovations` (sole proprietorship, Udyam `UDYAM-BR-26-0135079`, registered `30 June 2024`) | `SITE.legalEntity` (`siteConfig.ts:39-44,64`) |
| Jurisdiction | `Noida, Uttar Pradesh, India` | `SITE.jurisdiction` (`siteConfig.ts:70`) |
| Founder | `Aditya Kumar` | `SITE.founder.name` (`siteConfig.ts:106`) |
| Founder role | `Founder & Product Engineer` | `SITE.founder.role` (`siteConfig.ts:107`) |
| Founder email | `aditya@sadhya.app` | `SITE.founder.email` (`siteConfig.ts:108`) |
| Sadhya founded year | Comment notes `founded 2026` (LinkedIn company page verified 16 Sep 2026); **no exported `SITE.foundedYear` constant yet** | `siteConfig.ts:115` |
| Copyright notice | `© <year> TechLoom Innovations. All rights reserved.` (footer) / `© <year> Sadhya. All rights reserved.` (auth shell) | `SiteFooter.tsx:217`, `AuthShell.tsx:94` |
| Authentic founder signature asset | **MISSING** — zero handwritten signature PNG/SVG files exist in the repo | Confirmed across `frontend/`, `srijya/`, `pitch-deck/`, `social-kit/` |

> **Important distinction for the Founder's Seal:** TechLoom Innovations was Udyam-registered `30 June 2024`; Sadhya's LinkedIn company page cites `founded 2026`. Confirm which year (`2024` vs `2026`) should be engraved on `ESTABLISHED [YEAR]` before finalizing Chapter 13.

---

## 2. Public Website Discovery

Inspected from `frontend/src/App.tsx`:

| Route | Component | Audience | What It Presents | Historical Student Data? |
|---|---|---|---|---|
| `/` | `Landing.tsx` | Public | Core Sadhya positioning & live stats fallback (`GET /api/public/stats`) | No |
| `/about` | `About.tsx` | Public | Product mission & founder reference | No |
| `/our-team` | `OurTeam.tsx` | Public | Founder bio (`Aditya Kumar`), `founderPageData.ts` | No |
| `/how-it-works`, `/demo` | `HowItWorks.tsx` | Public | Product walkthrough | No |
| `/pricing` | `Pricing.tsx` | Public | Free / Pro plans | No |
| `/for-teachers` | `ForTeachers.tsx` | Teachers | Teaching classes, assignments, live sessions | No |
| `/exams/:slug` | `ExamLanding.tsx` | Public | 17 exam pages (`neet`, `jee-main`, `jee-advanced`, `upsc-cse`, `ssc-cgl`, `ssc-chsl`, `bpsc`, `bihar-tre`, `ctet-stet`, `cuet`, `ibps-po`, `sbi-po`, `rbi-grade-b`, `rrb-ntpc`, `ugc-net`, `state-pscs`, `cbse-icse`) | No |
| `/blog`, `/blog/:slug` | `Blog.tsx`, `BlogPost.tsx` | Public | 9 product/engineering articles (syllabus graph, voice mode, RAG, refusing fake metrics) | No |
| `/help` | `Help.tsx` | Public | Help & public AI assistant (`POST /help/ask`) | No |
| `/contact` | `Contact.tsx` | Public | Inquiry form (`POST /contact/send-inquiry`) | No |
| `/social`, `/community/social` | `SocialHub.tsx` | Public | Official social profiles (`LinkedIn`, `X`, `Instagram`, `Facebook`) | No |
| `/referral-program` | `ReferralProgram.tsx` | Public | Referral details (shadows protected duplicate at line 297) | No |
| `/join/:code` | `JoinClass.tsx` | Invited | Class invite preview (`GET /invitations/:code`) | Auth-gated accept only |
| `/terms`, `/privacy`, `/refunds`, `/security`, `/policies/:category` | `pages/legal/*` | Public | Legal & policy consent docs | No |
| `/passport/preview` | `StudyPassport.tsx` (`forceDemo`) | Public | Demo preview of existing 10-page passport | Demo seed only |

**Public pages requested in spec that do NOT exist as standalone routes:** `/features`, `/faq`, `/docs`.  
**Broken public nav link discovered:** `navData.ts:99` links `"Assessment Reports"` to `/assessment-report` (no route exists; real routes are `/baseline-assessment/report` and `/assessment/report`).

---

## 3. Core Platform Architecture Summary

| Layer | Actual Stack in Repo |
|---|---|
| Frontend | React `^19.0.1`, Vite `^6.2.3`, Tailwind CSS `^4.1.14`, React Router `^7.18.0`, TanStack Query `^5.101.2`, Zustand `^4.5.7`, `motion` `^12.23.24`, Recharts `^3.9.2`, D3 `^7.9.0`, Dagre, `@xyflow/react`, `lucide-react` `^0.546.0`, `html-to-image` `^1.11.13`, `@react-pdf/renderer` `^4.5.1`, `pdfjs-dist` `^5.6.205`, Firebase Web SDK `^12.15.0` |
| Missing 3D/animation/QR packages | `three`, `@react-three/fiber` (must be **v9** for React 19), `@react-three/drei` (must be **v10** for React 19), `gsap`, `qrcode` / `qrcode.react` |
| Backend | Node.js + Express `^4.19.2` + TypeScript `^5.4.5` (`backend-firestore/`), Firebase Admin SDK `^12.1.0`, BullMQ `^6.1.1` + Redis/ioredis, `ws`, `pdf-lib`, `zod`, `jest` `^30.4.2` |
| Database | Cloud Firestore (`databaseId: 'default'` in `src/config/firebase.ts:53`, `ignoreUndefinedProperties: true`, `preferRest: true`) |
| AI Services | `@google/genai` `^2.10.0` with Vertex AI / Developer API resilient failover (`googleGenAIClient.ts`), Gemini Live voice (`gemini-live-2.5-flash-native-audio`), Vertex/Groq reasoning provider option, Qdrant vector DB, Cohere reranker |
| Existing Honesty Architecture | `LearningStateService` (`backend-firestore/src/services/learningState.service.ts`) enforces `EVIDENCE -> OBSERVATIONS -> ANALYSIS -> DECISIONS -> COMMUNICATION` with explicit `Metric<T>` status (`AVAILABLE | INSUFFICIENT_DATA | NOT_SET | STALE | UNAVAILABLE`) — absence of evidence is never zero. |

---

## 4. Live Reference Inspection Findings (`aistudio.google.com/wrapped/...`)

Direct browser inspection confirmed how the Google AI Studio Builder Passport actually works (not just static images):

1. **True Three.js WebGL 3D Book** (5 `<canvas>` layers + transparent DOM hit-overlay for CTAs):
   - Cover opening hinges physically with foreshortening and spine groove lighting.
   - Inner pages curl as real curved meshes with dynamic self-shadowing across the opposite page.
   - Specular sheen catches foil / dot-matrix cover graphics.
2. **Interactive Gatefold (Spread 2)**:
   - A hinged 3rd panel (`THE WALL / OPEN ME ->`) unfolds rightwards while the 3D camera smoothly zooms out and pans left to re-center the 3-panel width.
3. **Cutting Mat & Drifting Foliage Shadows**:
   - Sage/forest-green self-healing mat with fine gridlines, center-dot crosshairs, 45° diagonal dashed guidelines, numbered perimeter units (`1`–`18` × `1`–`10` in narrow view; `1`–`25` × `1`–`10` in widescreen screenshot), and 10 minor sub-ticks per unit.
   - Soft dappled botanical/foliage shadows drift gently across **both** the mat and the 3D passport surface.
4. **Optional Spread Omission**:
   - Navigating from page 5 skips to page 7 when a dataset has no qualifying data for page 6 (clean omission rather than empty filler).
5. **Back Cover + Closing Next-Step Card (`?page=8`, matches uploaded screenshot)**:
   - Left: closed navy pebbled leather back cover with debossed emblem and subtle peeking tabs.
   - Right: sharp-cornered warm cream paper card (`Your Next Chapter / Sadhya 2027`) with a `25×18` black dot-matrix emblem and clean action button(s).
6. **Responsive Mobile Fallback**:
   - Below desktop breakpoint, the 3D scene collapses gracefully into a flat 2D editorial card edition — aligning directly with our `IMMERSIVE 3D` vs `LIGHTWEIGHT EDITION` dual-mode architecture.
7. **Minimal Viewer Chrome**:
   - Top-left circular `←`, top-right `Share` pill (plus discreet Sound / PDF / Mode switch), mid-left/right circular `<` / `>` chevrons, shared-view banner when opened via public share token.
