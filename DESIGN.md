# Design direction

## Design read
A full-stack student journey web app for Nigerian secondary-school leavers and admission candidates, designed to turn "I don't know what or where to study" into a saved, verified plan, using the owner's Obsidian Green direction grounded in the supplied CampusPath cap-and-road mark and the owner's dashboard/auth boards.

## Goal and audience
- Subject: CampusPath — course & institution discovery, admission preparation, checklists, budgets, tech planning and first-year transition.
- Audience: 15–22 year-old students (mostly on mid-range Android phones, often on slow mobile data) plus parents; trust comes from official sources, dates and honest "not verified" states.
- Single job: create an account and build a personal, persisted admission plan (course → institution → requirements → checklist/budget/timeline).
- Real assets and proof: owner-supplied icon (image1) and transparent wordmark (image2) — used as-is (cropped, alpha-keyed icon background, never redrawn). Owner boards (image3/4/5/7) and mobile Course Intelligence screenshot (image6) are layout references only.
- Missing material and draft placeholders: no photography supplied → no stock students/campus photos; no testimonials, user counts or ratings (boards' "Trusted by 100K+" is NOT reproduced). The original 148-item checklist brief is missing → a clearly labelled editable starter set.

## Dials
- Design variance: 4/10 (trust-first product UI)
- Motion intensity: 3/10 (160–240ms, state feedback only)
- Visual density: 6/10 (dashboard cards, compact lists)

## Visual system
- Color (Template A — Obsidian Green, default): canvas #0F1512, surface #151D19 / raised #1B2620, border #26332C, primary text #F4F7F5, secondary text #A9B5AE, emerald #115E3A, action green #16A765 (text on it #04140B), mint accent #B7F7D2, warning #F2C14E, danger #F08A7E, info #8CC8FF.
  Light (Template B — Academic Minimal): canvas #F4F7F5, surface #FFFFFF, text #0F1512, secondary #4A5A51, action #0E7A47, border #D8E2DC.
- Typography: Plus Jakarta Sans (board-specified) 700/800 for display + headings, 400/500/600 for body; scale 13/14/16/18/22/28/36/48; body line-height 1.55.
- Layout and responsive behavior: app shell = 248px sidebar (≥1024px) + content max 1200px; tablet collapses sidebar to drawer; phone (≤720px) = compact header with icon mark + bottom nav (Home, Explore, Checklist, Timeline, More). Cards 14px radius, 1px border, no heavy glow. Tables become stacked cards under 720px.
- Signature: the "Path" — the admission journey rendered as a road-like stepper (Discover → Prepare → Apply → Secure admission → Get ready → Start university) that mirrors the logo's winding road and is driven by the student's saved stage.
- Imagery and motion: logo assets only. Motion: auth tab slide/crossfade (200ms), onboarding step slide (220ms), first-load card rise (180ms, once), progress bar/ring transitions (240ms), checklist tick pop (160ms), skeletons. All removed under prefers-reduced-motion or the in-app "Reduce motion" preference.
- Image production plan: none generated — owner assets cover branding; no fake photography.

## Content structure
Landing (wordmark hero, value props tied to real features, verification promise) → Auth (two-panel desktop / single column mobile) → Onboarding wizard (8 steps) → App: Overview, Explore (institutions/courses), Course hub, Requirements + Compatibility checker, JAMB & O'Level prep, Checklist, Roadmaps, Tech planner, Budget, University life, Timeline, Shortlist/compare, Settings, Help, Admin CMS.
