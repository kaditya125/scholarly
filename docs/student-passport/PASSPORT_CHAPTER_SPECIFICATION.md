# Sadhya Student Passport — 13-Chapter Editorial Specification

Adapted strictly from the 13-chapter editorial framework to **real Sadhya product data** and benchmarked directly against the live Google AI Studio Builder Passport (`aistudio.google.com/wrapped/...`) and 9 uploaded reference screenshots.

## Physical Format & Visual System

- **Environment**: Full-bleed sage/forest-green architectural self-healing cutting mat (`1`–`25` × `1`–`10` widescreen; `1`–`18` × `1`–`10` compact), fine white gridlines with center-dot crosshairs, 45° diagonal dashed guidelines, 10 minor sub-ticks per unit, subtle `SADHYA.APP` imprint.
- **Lighting**: Drifting dappled botanical/foliage canopy shadow overlay cast across **both** the cutting mat and the passport book (`3D` lighting/shader in Immersive mode; `mix-blend-multiply` overlay in Lightweight mode).
- **Book Material**: Minimal pebbled cobalt/deep-navy leather (`#17264B` / royal `#2E4499`), subtle stitched left spine groove, curved thick cream paper pages (`#F4F0E6` / `#FCFAF4`), peeking stickers/postcard tabs, silver/gold foil dot-matrix emblem.
- **Accents**: Coral `#ED6B76`, Mustard `#EBCB62`, Emerald `#65B99B`, Lavender `#A8A1E6`, Royal `#414CCB`.
- **Typography** (rendered HTML/CSS/SVG only — zero AI-baked text):
  - Display condensed: `Anton` / `Oswald`
  - Editorial serif: `Cormorant Garamond` / `Instrument Serif`
  - UI sans: `Inter` / `Manrope`
  - Technical / MRZ / stamps: `IBM Plex Mono`
- **Icons**: `lucide-react` + bespoke Sadhya SVG emblems, medals, stamps, diagrams (no emoji as primary icons).
- **Optional spread rule**: Mirroring AI Studio's `?page=6` skip behavior, if a student has **zero** qualifying records for a data-driven chapter (e.g., 0 podcasts created/listened), display a crisp honest empty state inside the spread OR mark it gently skipped in the chapter scrubber (keep all 13 chapters navigable in `SAMPLE` preview).

---

## Page-by-Page Breakdown (16 Views: Cover + 13 Chapters + Back Cover + Closing Card)

| # | View / Chapter | Surface Palette | Real Data Shown | Key Visual / Interactive Signature |
|---|---|---|---|---|
| **00** | **Cover — Sadhya Student Passport** | Pebbled deep-navy leather | `SADHYA`, `STUDENT PASSPORT`, `2026 EDITION`, `[STUDENT NAME]` | Silver foil dense dot-matrix Sadhya peak emblem catching light, peeking `"Greetings from"` postcard + die-cut sticker tabs |
| **01** | **Ch.01 — Meet the Learner** | Cream paper | Name, halftone avatar, target exam, target year, subjects, class/stream, join date, preferred language, deterministic passport ID & 2-line MRZ | Passport identity spread: cobalt halftone portrait inside corner brackets w/ coral offset shadow + horizontal ruled identity ledger + MRZ strip |
| **02** | **Ch.02 — Your Year, Stamped** | Cream paper + **Interactive Gatefold** | Active days (IST), first activity date, peak month, longest streak, monthly stamp status (`not_started / off / active / peak`), 365/366-day heatmap | 4×3 circular ink-stamp grid (peak circled in coral) + **hinged fold-out panel (`THE WALL / OPEN ME ->`)** that opens rightwards revealing the full 2026 square-marker heatmap while the 3D camera pans to frame all 3 panels |
| **03** | **Ch.03 — Your Syllabus Expedition** | Sage/Emerald-accented cream | Selected exam, syllabus version, total nodes, subject-wise progress, explored vs practised vs mastered (honest split!) | Illustrated academic expedition map (branching route along subjects/papers from `exam_syllabi_graphs` — distinct markers for `Practised`, `Mastered`, `Remaining`) |
| **04** | **Ch.04 — Your Mastery Map** | Royal-blue + cream | Strongest concepts, weak concepts (`MIN_TOPIC_EVIDENCE = 3`), MasteryEngine EMA (when enabled), prerequisite edges | Structured knowledge-graph SVG (`@xyflow`/D3-computed layout) with subject clusters, dependency links, and annotated strong/focus pills |
| **05** | **Ch.05 — Your AI Learning Journey** | Cream + Mint | AI tutoring sessions, student prompts (`role='user'`), follow-ups, models used, cited/source-backed count, voice minutes (`user_usage.voiceSeconds`), token volume & book equivalent | Tilted race-bib card for total AI actions, spanning footstep track across spine, `"MOST ACTIVE CHAT"` ticket (metadata only — **no private content**), golden-accent token sub-block |
| **06** | **Ch.06 — The Practice Ground** | Exam-paper cream + Coral | Mock tests, PYQs, topic/weak-area quizzes, correct/incorrect/skipped, average accuracy, best score, subject-wise scores, quiz timer time | Printed examination-sheet layout: giant numeral, perforated score badge, ruled attempt ledger, mini accuracy breakdown bar |
| **07** | **Ch.07 — Your Personal Knowledge Library** | Mustard `#EBCB62` + Cream | Notebooks created, PDFs/docs uploaded (successful only), indexed pages & concepts, generated notes/mind maps/summaries/timelines/artifacts | Die-cut stacked notebook & document cards, postage-stamp tool adoption timeline (`J–D` showing first month used per feature) |
| **08** | **Ch.08 — Learning Beyond the Screen** | Dark ink/vinyl card + Cream | Podcasts generated (`READY`), total generated minutes, languages, topics, **PLUS real consumption** from `podcasts/{id}/events` (played, completed, replays, bookmarks, live Q&As) | Editorial audio publication spread: vinyl/cassette sleeve cards, waveform motif, clear `Generated` vs `Listened` split |
| **09** | **Ch.09 — Your Learning Rhythm** | Royal blue `#414CCB` + Cream | Longest streak + calendar tiles, active days, 24h IST radial clock, peak window, Mon–Sun bar chart, monthly distribution | Cobalt left page w/ yellow radial bar clock (moon/sun/sunrise/sunset glyphs); cream right page w/ crossed-out streak tiles, weekly bars, tilted vintage postcard sticker |
| **10** | **Ch.10 — Your Achievements** | Cream + metallic accents | Rule-based **2026 Passport Medals** (each w/ exact printed condition!), XP/level/rank (`Bronze`–`Diamond`), personal bests, teacher-completed classes, community helpful replies | Original SVG embossed achievement medals grid (earned vs locked clearly separated; **zero fabricated badges/certificates**) |
| **11** | **Ch.11 — The Progress You Made** | Cream + Lavender/Emerald | Initial vs latest comparable assessment, score trend line, accuracy progression, subject-wise delta, mastery `revisionHistory` delta (when `>= 2`) | Clean before/after comparison chart (Recharts SVG) with explicit `INSUFFICIENT_DATA` editorial note when `< 2` comparable assessments |
| **12** | **Ch.12 — Your Next Chapter** | Cream + travel-journal ink | Remaining syllabus summary, top weak/priority topics (`LearningStateService`), student goal & target date, upcoming planner tasks, AI-written next-year note (grounded strictly in verified stats) | Travel-journal itinerary spread + interactive `"STAMP 2027 PLEDGE"` button (persisted in `studentPassports`) + `EXIT 2026` ink stamp + gold scalloped `RENEWED 2027` seal |
| **13** | **Ch.13 — A Note From the Founder** | Archival cotton cream | Closing message copy, `Aditya Kumar / Founder & Product Engineer / Sadhya`, authentic signature PNG/SVG (or clearly marked placeholder!), double-bordered official SVG Founder's Seal (`ESTABLISHED [CONFIRMED YEAR]`), edition & colophon | Expensive annual-publication colophon: left page emotional headline + founder message; right page attribution + signature + embossed vector seal + `2026 First Edition` |
| **Back** | **Back Cover** | Pebbled deep-navy leather | Blind-debossed Sadhya peak emblem, `Best wishes for 2027, <FirstName>.`, `SADHYA STUDENT PASSPORT` | Dark vertical spine groove on right edge, peeking tabs on left/top |
| **End** | **Closing Next-Step Card** *(matches uploaded screenshot)* | Warm tan/cream sharp-cornered card beside Back Cover | `"What Will You / Learn Next?"` + `"Sadhya / 2027"`, dot-matrix gift/peak icon (`25×18` black dots), `"Open your 2027 Study Plan ->"`, `"Share your 2026 Passport ->"` | Flat sharp-cornered card resting beside the closed back cover on the cutting mat |

---

## Visual Approval Gate (Part 15)

Before building Chapters 03–13 or wiring the full multi-page 3D book:
1. Build and visually approve **only**:
   - **Cover** (`00`)
   - **Ch.01 — Meet the Learner** (`01`)
   - **Ch.02 — Your Year, Stamped** (`02`, including the interactive gatefold heatmap!)
2. Capture live browser screenshots (both **Immersive 3D** and **Lightweight Edition**) and compare side-by-side against the supplied Google AI Studio references.
3. Refine typography, leather PBR pebble/foil sheen, cutting-mat ticks/crosshairs, paper curvature, shadow softness, and information density until explicitly approved.
