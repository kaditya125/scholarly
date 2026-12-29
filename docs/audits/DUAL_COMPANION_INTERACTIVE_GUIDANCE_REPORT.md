# Two interactive 3D companions on the landing page

Date: 29 December 2026
Branch: `feat/dual-interactive-virtual-guides`
Status: ready for review. Not merged, not deployed.

## What a visitor gets

- **He** (the lead guide) walks in from the left, waves and says his partner is on her way. **She** walks in from the
  right, he follows her with his eyes, they tease each other, and then turn to the visitor.
- In the hero they talk through four different doubts, and the chat card next to them changes with each one.
- In eight further sections one of them introduces the section and the other adds what to try first. The thing they
  talk about gets a thin outline, and whoever stands nearer to it points at it or walks a few steps towards it.
- Resting the pointer on a feature, or reaching it with the keyboard, gets a short explanation.
- Clicking has a reaction when something really happened: choosing a billing period, the voice sample starting,
  finishing or failing, and the help panel opening.
- An x next to the speech bubble hides them. "Show the guides" brings them back. The choice is remembered.

Their lines are in Hinglish. The page's own text is unchanged.

## Existing capabilities (rig audit)

The two approved models are used as they are. No model file was changed, added or replaced.

| | He | She |
|---|---|---|
| Joints | 56 | 59 (three more for hair) |
| Eyes, eyelids | separate eye joints, blink per eye | same |
| Mouth | open, smile, broad smile, frown, O | same |
| Brows | up (left, right, both), furrow, sad | same |
| Fingers | three joints each | same |
| Clips | 28 | 28 |
| File | 4,076 KB | 4,225 KB |

Clips cover idle, look around, wave, pointing in four directions, thinking, celebrate, walk in from both sides, walk
away, nod, shake head, thumbs up, clap, explain, shrug, sad, surprised, laugh, stumble, trip, angry, dizzy and fall.

## Rig limitations

- There is no dance clip.
- There is no clip in which the two touch, such as a high five.
- Nothing is lip-synced, because there is no voice. The jaw moves only in the Explain clip.

Adding any of these needs new animation in Blender and approval, so none of them was imitated.

## New animation states

No new clips. Three additions to the existing player (`StudentMascotStage.tsx`):

- `walkFrom`: a short walk between two places using the real walking clips. Whole step cycles are repeated and the
  picture moves by exactly the ground the clip covers.
- `lookAt(..., { whileActing })`: keeps eye contact with the partner during a gesture, except in gestures made with the head.
- `enter(..., { quiet })`: walks in without waving again.

The signed-in dashboard uses the same player. These paths are opt-in and the dashboard does not call them.

## Architecture

| Part | Job |
|---|---|
| `lib/landingGuide/director.ts` | Turn-taking, priorities, cooldowns, interruption, pausing. No DOM, unit-tested |
| `lib/landingGuide/script.ts` | Every line, per section, per control and per event |
| `lib/landingGuide/events.ts` | How the page reports what the visitor did |
| `lib/landingGuide/heroScene.ts` | Which doubt the hero card shows |
| `components/landing/guide/DuoSpot.tsx` | An empty place in a section where they may stand |
| `components/landing/guide/LandingGuide.tsx` | One pair for the whole page: placing, scroll, hover, keyboard, hiding |
| `components/landing/guide/CompanionActor.tsx` | One companion, 3D or still picture |

Priorities, highest first: warning, help that was asked for, feature explanation, feedback, section introduction, play,
idle. A line stays at least 1.3 s before anything may cut in. An interrupted introduction continues with its next line.

## Scroll and hover

- They stand only in reserved empty places, never pinned over the page.
- A section is introduced once per visit, and only after scrolling has come to rest.
- They speak only while there is room for the bubble below the page header.
- A hover explanation needs a short rest of the pointer and is not repeated for a while.

## Feature coverage

Sections: hero, how it works, voice, capabilities, profile, help, teachers, pricing, final call to action. The passport
section keeps its owl. The exam chips are explained from the hero.

Warnings appear only for these real conditions, and never block a click:

- Pro while signed out: checkout sends signed-out visitors to sign-up first.
- Teacher workspace and payouts: live classes, enrolment and payouts are not available yet.

An exam chip says "official syllabus loaded" only for exams listed as loaded. For the others it says that it is not.

## Performance

Measured on this development laptop (Intel Iris Xe, Edge headless, 1520 x 694, development build), one run each.

| | Guides hidden | Guides on |
|---|---|---|
| Frame rate in the hero | 60 | 60 |
| 95th percentile frame | 17 ms | 20 ms |
| Memory after garbage collection | 38 MB | 54 MB (after visiting four sections) |
| Long tasks while running | none | none |
| Longest task while loading | 1.4 s | 1.8 s |

- Each model was downloaded once in a visit through several sections. There are two canvases for the whole page.
- Out of view they draw nothing (0 draw calls in 3 s).
- Below 1024 px, with reduced motion, with data saver or without WebGL, still pictures are used and the companion
  models are not downloaded.

Loading costs about 8 MB on a desktop. It starts after the page has loaded.

## Accessibility

- Everything they say is text. The page is complete without them.
- Explanations also come on keyboard focus, and only those requested are announced to screen readers.
- After hiding, keyboard focus moves to "Show the guides", and Enter brings them back.
- With reduced motion they do not move, and the hero conversation does not play.

## Tests executed

| Check | Result |
|---|---|
| Type check | no errors |
| Unit tests | 92 of 92 pass, 13 of them new |
| Production build | the site itself builds without errors (`vite build`). The prerender and server steps after it were not run |
| 1520 x 694, light | all nine places |
| 1520 x 694, dark | hero |
| 1280 x 720 | light: how, pricing, start. Dark: voice, capabilities, help |
| 1024 x 768 | light: how, pricing, start. Dark: voice, profile, teachers |
| 768 x 1024 and 375 x 812 (emulated phone) | hero, how, capabilities |
| Reduced motion, dark | hero, how, pricing |
| Hover, warning, billing, voice start and end, keyboard, hide, reload, show | as described |

Problems found by looking and fixed: they were invisible until the first scroll; bubbles covered text in pricing and
the last section; a warning blocked the answer to the next click; keyboard focus was lost after hiding.

## Remaining limitations

- Landing page only. The signed-in app keeps its own single companion.
- Not tried on a real phone, on Safari or Firefox, or with a real screen reader.
- The page was tested in a light preview without the backend, so the help panel reaction and the signed-in lines were
  not seen running. The dashboard was checked by reading the change, not by opening it.
- There is no quiz on this page, so there is no activity in which they respond to a wrong answer.
- They stand in three places on phones and tablets, not nine.

## Branch, commits, PR

- `b0470b1b`: both companions beside the hero chat, with changing doubts.
- The commit that adds this report: the guide for the whole page.
- Pull request: opened from `feat/dual-interactive-virtual-guides` to `main`.
