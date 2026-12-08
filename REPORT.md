# Report: scroll-to-walk floor plan

## How to run
```sh
npm install
npm run dev        # open http://localhost:5173 and scroll
npm run build      # static site in dist/; serve with any static host (npm run preview serves it on :4173)
npm run verify     # builds, captures 33 screenshots with system Chrome, prints the table; exit 0 only if every row passes
```
Debug URLs:
- `?p=0.5` jumps to a scroll position.
- `?view=top` shows the orthographic plan check.
- `?walk=x,y,yaw[,pitch]` stands you at a plan point.
- `?hud=0` hides the UI.
- `?mood=golden|day|night` picks the light (the buttons top right switch it live; `M` cycles it while walking).

`window.__app.state()` reports the camera, draw calls and errors.

## Final verify table (exit code 0)
```
npm run verify — 2026-12-08T01:22:04Z — 201 s
 Row           │ Res. │ Detail
───────────────┼──────┼────────────────────────────────────────────────────────────────────────────────────────────────────
 Plan data     │ PASS │ 13 walls, 4 rooms; areas tile 70.00 m²; sizes match print; 5 chains add up
 Openings      │ PASS │ 10 openings inside their walls, ≥0.1 m from corners, no overlaps; all 4 rooms reachable from hall
 Furniture     │ PASS │ 23 pieces inside rooms, off walls, clear of 3 door swings and each other; 0.7 m paths to all
 Built walls   │ PASS │ 13 wall meshes match plan outlines (worst 0.000 mm); scene 10.200 × 7.200 m = plan; 23 furniture pieces match size (worst 0.000 mm)
 Plan vs model │ PASS │ 0.017% of 1120×820 px differ (limit 0.5%); wall ink 6.17% model vs 6.17% SVG at 100 px/m
 Screenshots   │ PASS │ 33 captures saved and non-blank (min contrast σ 17.6)
 Continuity    │ PASS │ 200 steps × 2 sizes, no jumps; desktop: max turn 2.01°, lens 1.06°, screen 3.9%; phone: max turn 2.02°, lens 0.80°, screen 2.8%; never inside a wall
 Walk test     │ PASS │ 27.3 m from the front door through open_hall_living, door_bath, door_bed into hall, living, bath, bedroom and back; closest approach 32.0 cm; 7 wall pushes held ≥ 25 cm; slides along walls
 Health        │ PASS │ 0 console errors; tsc and vite build pass; max 192 draw calls / 1,129,073 triangles (budget 300 / 1,500,000); Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version
───────────────┼──────┼────────────────────────────────────────────────────────────────────────────────────────────────────
 ALL 9 ROWS PASS
```
Three independent reviewer rounds (REVIEWER.md) found **no item wrong against the plan** on the build before the realism pass. Round 3 checked the top-down capture and all eight room views from that build. REVIEW.md has one line per screenshot of that build. The realism pass changed materials, light, models and UI but no geometry. The plan checks above still pass to 0.000 mm, but no reviewer round has been run on it yet.

## Assumptions
- **The flat.** There was no `input/` plan, so I designed the flat: a one-bedroom garden flat, 10.2 × 7.2 m outside, 65.29 m² net.
- **Dimensions:**
  - Exterior walls 0.20 m and interior walls 0.10 m.
  - Ceiling 2.60 m.
  - Internal doors 0.80 × 2.10 m; front door 0.90 × 2.10 m.
  - Eye height 1.6 m.
  - Plan cut at 1.2 m, so the bath window (sill 1.4 m) shows as solid wall, as on a real drawing.
- **Doors** open 90° (the plan has no angle). The front door is closed to walkers by an invisible barrier, so walking stays indoors; the scroll camera passes through it while it is open.
- **Furniture frame:** width along x, depth along y, front faces −y, rotation in degrees counter-clockwise. Small accessories (vases, books, cushions, the hall mirror over the console, lamps' shades) belong to their furniture type and are not separate plan items.
- **Dimension chains:** the drawing shows one chain per side. The plan's fifth chain (x = 6.9) is checked by the plan-data row but not drawn, because its figures repeat the east chain.
- **Story-time warp:** scroll p maps to story time s through one monotone warp (`rig.story`). It is built so that no scroll step asks for more than 80 % of the continuity limits. Every beat (pen, cut, sweep, sky, door, walk button) runs on s, so the beats stay in step with the camera. On phones the long descent takes more of the scroll and the pen less.
- **Screenshots** use the system Google Chrome (ANGLE / Metal) through Playwright. Playwright's bundled Chromium is not installed, and downloading it would write outside this folder.
- **Corrected checks.** Three checks were wrong and are corrected, with no limit loosened; the details are in PROGRESS.md:
  - Blankness now means flat contrast, not a low colour count.
  - The "inside a wall" test now uses wall pieces at eye height, so doorways no longer count as wall.
  - The route planner no longer treats furniture interiors as free floor.

## Realism pass (after the brief)
Asked for a "wow" experience with loading time no object, I added four layers, each committed separately:
- **A. Light and materials.**
  - Poly Haven CC0 PBR textures at real-world scale.
  - An HDRI sky that both lights the scene and is the visible sky, aligned with the shadow sun.
  - Image light cut indoors, so rooms are lit by windows and sun.
  - Eye adaptation (exposure opens up indoors).
  - AO, bloom, grade, vignette and grain.
  - A real loading bar.
- **B. Furniture models.** Poly Haven models fitted exactly into the plan's boxes, plus accessories (pillows, pendant, pictures, vases, succulents).
- **C. Scroll and story.**
  - Lenis smooth scroll as the only smoothing layer.
  - GSAP chapter cards with plan-derived figures.
  - Room cards while walking.
  - The title reveal.
- **D. Light moods.**
  - Golden hour, midday and night, switched live behind an exposure dip.
  - At night the lamps (floor lamp, bedside lamps, pendant) carry the light.
  - Sunbeams with drifting dust through the sunlit windows.

## What was not checked
- Real phones and tablets. Phone shots are a 390×844 @2x viewport in desktop Chrome, and touch controls (the stick and drag-to-look) were exercised only by code paths, not by a finger.
- Browsers other than Chrome (Safari/WebKit, Firefox) and GPUs other than the Apple M4 Pro. Frame rate was not measured on low-end hardware; the budget row counts draw calls and triangles only.
- `prefers-reduced-motion` (or `?reduced=1`). It is wired up: no sweep glow, the camera follows scroll without easing, walking is slower and the back-to-plan replay is shorter. No capture covers it.
- The pointer-lock walking UI with a real mouse. The walk test drives the controller directly.
- The pause menu, the "Back to plan" reverse tween and keyboard focus order have no automated check.
- Accessibility beyond focusable buttons and readable text (screen-reader narration of the plan).
- Visual polish is judged only by my own review and the reviewers' plan checks, not against a design reference.
- Frame rate with the post chain, four point lights and the beams has not been measured; only draw calls and triangles are budgeted. Lower-end GPUs may struggle.
- The mood switch and the GSAP motion were checked by screenshots at a few moments, not by watching them run.

## What is still off (worst first)
0. **Realism pass:**
   - The garden trees and hedges are still code-built blobs. The Poly Haven trees are 1.7 to 4.8 million triangles each, past the 1.5 M budget.
   - The sofa, bed, kitchen, bath, bookcase, dresser and wardrobe are still code-built boxes with PBR fabrics and woods.
   - The night sky shows a pale band at the horizon.
1. **Phone p0.40:** the camera pushes in on the front door early, so the west third of the living room leaves the frame before the descent. The whole-flat view is short on phones.
2. **Phone bath view:** the tub is the only fixture in frame. The 2.25 m room is too narrow for a portrait lens to show the tub and WC together.
3. **p0.30:** the north dimension "3.65" shows through the bedroom north window opening during the tip.
4. **p0.50 desktop:** a faint glow streak on the east part of the south wall while the sweep passes.
5. **p0.70 (both sizes):** a plain close-up of the front door before it opens, a dull frame in the sequence.
6. **p0.85 phone:** a door jamb fills most of the frame, with faint dotted lines on the wall arris.
7. **p1.00 desktop:** a thin dark seam on the left wall near the west glazing. On phone the ceiling fills the top third, because the 74° portrait lens is tall.
8. **Before the pen starts (p0.00):** the paper-on-paper wall relief already has gaps at the windows. The kitchen counter outline is drawn ahead of the other furniture at p0.10.
9. **Hall view:** a pale sun streak on the floor at the lower right.
10. **Phone p0.10/p0.20:** annotation text is small.
