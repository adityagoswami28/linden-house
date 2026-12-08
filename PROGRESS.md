# Progress

Living log for the build described in BRIEF.md. Newest entries at the top of each section.

## Status by step of the brief
1. Setup, debug hooks, capture, verify table — done
2. plan.json, derive(), plan-data / openings / furniture rows — done (pure checks pass; mutation test catches 9/9 seeded errors)
3. Plan SVG, wall shell, built-walls and plan-vs-model rows — done (worst wall deviation 0.000 mm; top render vs SVG 0.017 %)
4. Long-lens camera, scroll timeline, continuity row — done (story-time warp, see below)
5. Pen drawing, ink look, ink-to-material reveal — done, first look; polish in step 7
6. Walking, collision, handoff, phone controls, walk-test row — done (walk-test row passes through every door)
7. Furniture, light, materials, trim, outside view: done after four look rounds (plaster, wood, tile wainscot, lumpy hedges and trees, haze, area lights in hall and bath, labels drawn above furniture, wide-screen HUD column)
8. Review rounds and final report: done. REVIEW.md has one line per screenshot. Three independent reviewer rounds (REVIEWER.md), the last on the final build, found nothing wrong against the plan. README.md and REPORT.md are written.

`npm run verify`: all 9 rows PASS, exit 0, on the final build (run 2026-12-07T23:57:59Z; table in REPORT.md and artifacts/verify.txt).

## Assumptions
- No `input/` folder exists, so I designed the flat myself (see data/plan.json meta). Every dimension is the designer's own; rooms carry `expect` values marked "printed" because they are the numbers printed on the drawing.
- Walls: exterior 0.20 m, interior 0.10 m, ceiling 2.60 m, internal doors 0.80 × 2.10 m, front door 0.90 × 2.10 m, eye 1.6 m.
- Plan cut at 1.2 m. The bathroom window (sill 1.40 m) is above the cut, so it shows as solid wall in plan, as on a real drawing.
- Furniture local frame: width along x, depth along y, front faces −y; rotation is CCW degrees seen from above.
- Screenshots use the system Google Chrome (Playwright `channel: 'chrome'`, headless) because it renders through ANGLE/Metal on this Mac. Playwright's bundled Chromium is not installed and downloading it would write outside this folder.
- The front door is closed to walkers (an invisible barrier on its footprint) so walking stays inside the flat; the scroll camera passes through it while it is open.
- Story time vs scroll: the timeline windows in `src/rig.ts` (`T`) are authored in "story time" s. Scroll progress p maps to s through one monotone warp (`rig.story`) built so that no scroll step asks the camera for more than 80 % of the continuity budget (move vs height, turn, lens). The camera and every beat (pen, cut, sweep, sky, door, walk button) run on s, so they stay in step. The phone view starts ~870 m up (2° lens with the plan fitting across a narrow screen), and the descent alone needs ~80 of the 200 steps at 8 % of height per step, so the warp gives the descent more scroll and the pen drawing less on phones (pen done at p≈0.12 on phone, 0.17 on desktop).

## Decisions and corrections
- Three checks in `scripts/verify.ts` were wrong and are corrected (no limit changed):
  - Screenshots: `blankness()` called an image blank if it had fewer than 12 distinct colours. That failed the deliberately two-tone `?view=top` render. Blank now means flat: contrast σ < 2 or one colour covering > 99.5 % of the image.
  - Continuity, "never inside a wall": the eye was tested against each wall's whole outline, door gaps included, so walking in through the front door (which the brief requires) always failed. It now tests the wall pieces that exist at the eye's height (full wall, sills and lintels whose span covers the eye ±5 cm) plus window glass between sill and head. The 10 cm clearance limit is unchanged.
  - Walk test route planner: cells inside furniture counted as free (their distance to the nearest edge was large), so the "open spot" for the bedroom landed inside the bed and no route existed. Cells inside any blocker are now excluded. The walker, radius and reach limits are unchanged.
- Continuity: the first camera timeline moved up to 8.8 m per step at ~110 m height (limit 8 %). Hand-tuning the curves did not fit the descent into its window (two tries), so I changed approach to the story-time warp above, and reshaped the pitch: tip to 64° early while far away (a cheap turn), then the last tilt to 27° only once close in.
- Before the first commit the plan-data checks found two real layout defects in my own furniture: the east side of the bed had 0.50 m to the wall and the armchair pinched the path along the glazing to 0.70 m. I moved the bed to head-on-the-east-wall, moved the east bedroom window north so the headboard is not in front of it, and moved the armchair. These are design corrections made before the plan was committed, not edits to pass a check.

- Step 7 bug found by the room captures: a zero-length frame (dt = 0) made the walk velocity 0/0 = NaN, which reached the camera and clip plane and made three throw "toArray is not a function" now and then. The controller now skips frames with dt ≤ 1e-6.
- Room labels: depth-tested labels hid behind furniture, and turning depth testing off for every label let the north dimensions show through walls. Now only room names draw on top, at floor height and placed clear of furniture and door swings; dimensions stay depth-tested.

## Failing / open
- No failing verify rows.
- Fixed after review and confirmed in the final capture: the rail and readout have a soft dark backing over bright interiors, and the phone room views look 24° down, not 14°.
- Remaining look defects are listed worst-first in REPORT.md. None is wrong against the plan.

## Realism pass (after the brief): phase A, light and materials
Goal from the user: a "wow" experience, loading time no object. Plan: A light and materials, B real furniture
models, C GSAP + Lenis scroll direction and room chapters, D light moods.
- Poly Haven CC0 textures and HDRIs in `public/assets/ph` (ASSETS.md lists them), loaded through one
  LoadingManager; the loader shows real progress and boot waits for every file.
- Every surface is a PBR set (diffuse, normal, AO/rough/metal) at its real-world size; fabrics are
  re-coloured by luminance and use sheen, floors and counters clearcoat.
- The HDRI lights the scene and is the visible sky, rotated so its sun sits on the shadow sun's heading
  (maths in `src/scene/mood.ts`). Indoors, image light is cut to 30 % inside the shell, so rooms are lit by
  the windows and the sun; exposure opens 2.1× indoors (eye adaptation, a pure function of camera position).
- Post chain (AO, bloom, grade/vignette/grain/fringe) in `src/scene/post.ts`. Materials tone-map and encode
  themselves (ink.ts), so the buffer holds display colours with or without post and the paper stage is
  untouched; post ramps in with the sky and is skipped while the drawing is on paper.
- Bug found while tuning: the grade's S-curve went negative for bloom values above 1.5 and painted black-blue
  blobs; values are now rolled off above 0.8 before grading.
- Health row: `renderer.info` now counts every pass of a frame, not only the last, so the draw-call figure
  (161, budget 300) includes the AO and post passes.
- `npm run verify`: all 9 rows PASS (2026-12-08T00:52:58Z).

## Realism pass: phase B, furniture models
- Five furniture types now use Poly Haven models (armchair, dining chairs, coffee table, plant, bedside
  tables), turned to face the plan front and scaled per axis to exactly the plan box, so the Built-walls row
  still measures 0.000 mm. The sofa, bed, kitchen, bath, bookcase, dresser and wardrobe stay code-built: the
  available models were the wrong style (antique, leather chesterfield) or would need heavy stretching.
- Accessories (pillows, pendant lamp, pictures, vases, succulents) sit on their furniture in its local frame
  and replace the code-built cylinders and blobs. The picture over the bed is hung on the wall behind it
  using the measured gap to the room boundary.
- The plan pen draws each model's own edges (40° crease angle); the plant uses its code-built stand-in so
  the drawing is not a scribble of leaves.
- Bug: GTAO's own filter hides Line2 but not LineSegments2, so every fat ink line was drawn into the AO
  normal buffer as a solid quad, and an open door's outline painted the door black. The AO pass now hides
  LineSegments2 as well.
- `npm run verify`: all 9 rows PASS; 188 draw calls and 1.13 M triangles per frame across all passes
  (budgets 300 / 1.5 M).

## Realism pass: phase C, scroll feel and story
- Lenis smooths the page scroll and p follows the smoothed scroll directly; the render-loop damping is used
  only when Lenis is off (frozen `?p=` captures, deep-linked walks). One smoothing layer, as planned.
- GSAP drives the DOM only, never the camera (the camera stays a pure function of scroll, so the continuity
  row is unchanged): five chapter cards that rise in word by word when story time reaches them, a room card
  (name, area, clear size) that slides in as the walker enters each room, and the title reveal after loading.
  Every figure in the copy is read from the derived plan.
- Chapter windows are set in story time against the measured s(p) curve, so each card is on screen for a
  usable stretch of scroll.
- Fixes found on review: the deep-linked walk showed the scroll title under the room card (the scroll HUD is
  now hidden while walking), and on phones the "Walk inside" button covered the last chapter's text (phone
  chapters sit higher).
- `npm run verify`: all 9 rows PASS.

## Realism pass: phase D, light moods and sunbeams
- Three moods: golden hour (default), midday and night. Buttons top right appear once the model is in colour
  and while walking; `M` cycles them while walking. A switch dips the exposure to black with GSAP, loads the
  new sky behind it, swaps everything and opens up again.
- Each mood sets the sun (heading, elevation, colour, strength), the HDRI and its rotation, image-light and sky
  levels, the window lights, the lamps and the beams. Night measured first: Poly Haven normalises its night
  HDRIs (this one's median is brighter than the golden sky's), so night scales the image light to 3.5 %.
- Lamps are real lights now: floor lamp, both bedside lamps and the pendant over the table, with glowing
  shades; their levels come from the mood.
- Sunbeams: for each window the sun shines through, soft additive slices run from the opening along the light
  to the floor, clipped to the room and the section cut, with drifting dust. Built from the plan and the sun,
  rebuilt on a mood change. While they are visible the frame keeps rendering so the dust moves.
- `npm run verify`: all 9 rows PASS (192 draw calls, 1.13 M triangles).
