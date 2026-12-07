# Brief: a floor plan that sketches itself, stands up, and lets you walk in

## What we're making and why

A one-page website. It opens on a flat architect's floor plan of an apartment, ink on paper, seen from straight above. As the reader scrolls, a pen sketches the plan, the walls stand up out of the drawing, the camera swings smoothly from straight-down to eye level, real materials and afternoon light sweep across the line drawing, and the camera lands just inside the front door. From there the reader can walk around the apartment freely.

This is a capability test: I want to see how far a coding agent gets on its own, and I will publish the result with an honest note on what came out wrong. So two things matter more than anything else:

1. **It is true to scale.** Every wall, door, window and piece of furniture in 3D sits exactly where the plan says. If the 3D and the plan disagree anywhere, the whole thing falls apart.
2. **The transition feels like one continuous drawing coming alive.** No cut, no cross-fade from a picture to a 3D scene, no pop. Smooth in both scroll directions.

Be ambitious about how good it looks and feels. A grey-box demo that passes the checks is not the goal.

Work in this folder. It is not a git repo yet: run `git init` and commit after each milestone.

## Read these first

- `reports/Floor plan to walkable 3D.md` in this folder. It is research on how other people built this: two shipped sites that do the scroll transition, with their real constants, the plan data model, three.js version traps, walking, and the checks. The notes behind it are in `research_notes/`. Use it as your reference; the sections below only state the decisions.
- Two sites already do the plan-to-eye-level scroll, and their code is readable: Casa Larga (`github.com/Sam1983Aing/casa-larga`) and the Alder House (`givemeprompts.com/walkthroughs/alder-house/`). Study how they work. Write your own code and design your own apartment; do not copy theirs. Credit them in the README.

## The apartment

Design a believable one-bedroom apartment of about 60 to 75 m²: entry, living and dining room with an open kitchen, bedroom, bathroom, and a balcony or large window wall. Right angles are fine. Use real-world sizes (the report has a table of defaults).

If a file exists in `input/` (a plan image or PDF), use that plan instead: transcribe every printed dimension into the plan file, mark each number "printed" or "inferred", and never change a printed dimension to make things fit. If printed numbers conflict, record it and keep going.

## Decisions already made (each has a reason)

**One plan file is the only source of geometry.** `data/plan.json`, in metres. Walls are centre-line segments between shared corner points with a thickness. Doors and windows belong to a wall, positioned by distance in metres along it, with width, sill and head height. Rooms are loops of corner points and carry the sizes the plan prints (clear width, depth, net area). Furniture has a real size, a position, a rotation and a room. One pure function turns this file into derived geometry (mitred wall outlines, room polygons, opening positions), and both the 2D drawing and the 3D model are built only from that derived result. Reason: language models are good at writing down numbers and bad at spatial arithmetic, so code does all the geometry, and nothing is placed by eye.

**One axis rule, written once.** Plan x is east, plan y is north, 1 unit is 1 metre, three.js is y-up, and plan `[x, y]` maps to world `(x, 0, -y)`. One function does this mapping and one does the SVG flip. No other code touches axes.

**The plan on screen is the 3D model.** Do not show an image or SVG and swap to WebGL. The opening view is the real model, drawn in ink, cut at about 1.2 m above the floor (so door gaps and window sills read like a real plan), seen from almost straight above through a very long lens. Room names, dimension lines and door swings lie on the floor inside the scene. Reason: when the drawing and the building are the same object, nothing has to line up at the handoff.

**One perspective camera, never a camera swap.** Start with a field of view of about 2 degrees from far away, then widen the lens while moving in so the apartment keeps its size on screen: `distance = (frameHeight / 2) / tan(fov / 2)`. Interpolate the field of view and derive the distance. Start at a pitch of 89.5 degrees, not 90, and tilt on one fixed compass direction so the camera never flips. Re-fit near and far planes every frame. Reason: swapping orthographic for perspective causes a visible jump.

**Ink becomes material through one shared shader value.** Every surface is fully lit from the start and a single uniform mixes its colour toward paper and ink. Moving that uniform is the "coming alive" moment. Walls grow by raising the cut plane (or by scaling from the floor, if you can keep door gaps visible in plan). Reason: changing materials, light counts or transparency mid-scroll forces a shader recompile and the page stutters.

**Everything on screen is a pure function of one progress number from 0 to 1.** Scroll sets a target, one damped value follows it, and one `update(p)` draws the frame. Use one smoothing layer only. The canvas is fixed behind a tall scroll track. Reason: any frame can be reproduced exactly for checking, and scrolling backwards works for free.

**Stack.** `three@0.187.0` exactly, `WebGLRenderer`, plain TypeScript with Vite, static output, no backend, no React. Reason: the ink shader and thick lines only work on the WebGL renderer, and newer three.js versions change lighting. Your memory of three.js APIs is likely out of date for this version (the report lists the traps); when unsure, read `node_modules/three/src` and `node_modules/three/examples/jsm`. A scroll library is optional. Every asset is made in code or is CC0 and stored in the repo.

**Walking uses the plan as the collider.** After the scroll ends, a "Walk inside" button hands the camera to the reader: mouse look with pointer lock, WASD and arrow keys, eye height 1.6 m, about 1.4 m/s, no head-bob, no jumping. Collision is a circle of about 0.25 m against the plan's wall faces, with doors as gaps, sliding along walls. Furniture blocks too. Exactly one thing owns the camera at any moment (scroll or walking), and walking starts from the exact pose the scroll ended on. Esc pauses with "Resume" and "Back to the plan". On phones (no pointer lock): a thumb joystick and drag to look.

## How it should feel, top to bottom

Treat these as beats, not a spec. Tune the timing by looking at it.

1. **Paper.** Warm off-white sheet, dark ink, a title block, a north arrow, a scale bar. Nothing looks 3D.
2. **The pen.** The plan draws itself in a sensible order: outer walls, inner walls, doors and their swings, windows, furniture outlines, then dimensions and room names. Lines have a hand-drawn quality (slight wobble, varying weight, light hatching), not CAD-perfect strokes.
3. **Standing up.** The camera begins to tip early, so the reader sees the walls rising, still as an ink drawing in 3D.
4. **Coming alive.** As the lens opens and the camera comes down, colour, wood, plaster, fabric and warm late-afternoon sun sweep across the sketch. Paper turns into sky outside the windows. The ceiling appears only once the camera is below it.
5. **Arriving.** The camera lands at eye height just inside the front door and the last stretch of scroll carries it a few steps into the main room. Then the "Walk inside" button.

The interior should look lived in: tone mapping on, an environment map for fill, soft contact shading, one sun through the windows, skirting boards and door frames built from the same plan data, furniture built in code at real sizes, something bright outside each window instead of a void.

Also: honour reduced-motion settings, cap the pixel ratio, keep it smooth on a laptop and usable on a phone, and compile every shader and upload every texture before scrolling is enabled so the first scroll never stutters.

## Give yourself eyes before you build anything pretty

An agent that cannot see its own page will call it done when it only looks done in code. Build these in the first milestone:

- `?p=0.42` freezes the page at that progress with no smoothing and no intro. `?view=top` gives a true straight-down orthographic view of the walls only, cut at 1.2 m, at a known scale. `?walk=x,y,yaw` places the walking camera at a plan position. `?hud=0` hides the interface.
- `window.__app` with `ready` (a promise), `setProgress(p)`, and `state()` returning camera position and direction in plan coordinates, progress, draw calls, triangles and an error count.
- `npm run capture` uses Playwright to save screenshots to `artifacts/` at fixed progress values (0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1) and at one standing view per room, at 1440×900 and 390×844. It waits for `ready` and fails if an image is one flat colour.

Use a GPU-backed Chromium for this (the default headless shell renders on the CPU, so its frame rates mean nothing and it can produce blank frames). After every capture, open the images and look at them. Look at your first render early, not after the code is finished.

## The check that decides "done"

`npm run verify` runs everything below and prints one table with PASS or FAIL per row. Cheapest checks run first.

| Row | What it proves |
|---|---|
| Plan data | Ids resolve; no zero-length walls; corners are shared; every room is a closed loop; room areas add up to the outer outline; clear sizes and areas match the numbers printed in the plan file within 2 cm and 1%; widths plus wall thicknesses add up to the overall outside size on each axis |
| Openings | Every door and window lies inside its wall and clear of corners; none overlap; every room can be reached from the front door |
| Furniture | Every piece is inside its room, off the walls, clear of door swings and other pieces, and leaves at least 0.7 m to walk |
| Built walls | In the live scene, each wall mesh's footprint equals the plan's wall outline within 1 mm, and the scene's bounding box equals the plan's outside size |
| Plan vs model | The `?view=top` render and the plan drawn as SVG from the same data, both at 100 px per metre, differ in under 0.5% of pixels |
| Screenshots | Every capture exists and is not blank |
| Continuity | Stepping progress from 0 to 1 in 200 steps, the camera position and direction never jump more than a small set limit between steps, and the camera is never inside a wall |
| Walk test | A scripted walk goes from the front door into every room and back through the doors, never leaves the plan, and pushing into a wall never moves the eye closer than the collision radius |
| Health | No console errors; type check and build pass; draw calls and triangles within a budget you set and record (aim for a few hundred draw calls or fewer) |

The numeric rows are the gate. Then two things a script cannot do:

- **Your own review.** Open every image in `artifacts/` and write one line per image in `REVIEW.md`: what it shows and any defect (clipping, floating or sunken objects, gaps at wall corners, dark or flat lighting, text that tilts wrongly, a jump between neighbouring frames).
- **A fresh reviewer.** Have a reviewer that did not write the code (a subagent with fresh context, if your tool has them) compare the top-down capture and each room view against `data/plan.json`. It reports problems with numbers and does not edit code. Check each of its claims against the plan file before acting, because the plan wins over the reviewer's eye.

If a check itself is wrong, say so in `PROGRESS.md` and fix the check honestly. Do not delete a row, loosen a limit or edit the plan to get a pass.

## Order of work

1. Project setup, the debug hooks, `npm run capture`, and an empty `npm run verify` table.
2. `data/plan.json`, the derive function, and the plan-data, openings and furniture rows.
3. The plan as SVG, the wall shell in 3D, the built-walls and plan-vs-model rows.
4. The long-lens camera and the scroll timeline with plain materials. Continuity row.
5. The pen drawing, the ink look, and the ink-to-material reveal.
6. Walking, collision, the handoff both ways, phone controls. Walk-test row.
7. Furniture, light, materials, trim, the view outside.
8. Review rounds, fixes, and the final report.

Commit after each step and keep `PROGRESS.md` current (what is done, what is failing, what you assumed), so the work survives a long run. Fix a failing row before moving on. If something still fails after two rounds of fixes, change the approach instead of polishing.

## Finishing

Finish the whole job without checking in. Make reasonable assumptions and write them down. Stop only for something only I can provide.

End with `REPORT.md`: how to run it, the final verify table pasted as printed, what you assumed, what you could not check (for example frame rate on a real phone), and an honest list of what is still off, worst first. That list is as valuable to me as the site.
