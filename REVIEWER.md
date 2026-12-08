# Independent review against data/plan.json

Three reviewer agents, none of which wrote the code, compared the renders with `data/plan.json`. They projected the plan's walls, openings, door leaves and furniture boxes from the stated poses and compared those wireframes with the images. They made no edits.

- **Round 1** covered `top-model.png`, `p0.20-desktop.png` and all eight room views at the round-4 build.
- **Round 2** covered the four phone room views again after they were recaptured at a 24° downward pitch.
- **Round 3** (final) covered `top-model.png` and all eight room views from the final build.

## Round 1: top-down capture, drawn plan, eight room views

**top-model.png.** Compared pixel by pixel with an ideal mask built from plan.json (each wall at its thickness, with a gap for every opening whose sill is below the 1.2 m cut and whose head is above it): 0 extra and 0 missing pixels out of 1120×820.
- Exterior walls measure 20 px (0.20 m) and interior walls 10 px (0.10 m). Outside size is 1020×720 px, which is 10.2 × 7.2 m.
- Every opening is in place and the right width:
  - door_front: x 6.45–7.35
  - open_hall_living: y 1.2–2.6
  - door_bath: y 1.9–2.7
  - door_bed: x 6.5–7.3
  - win_living_west: y 0.8–5.2
  - win_living_south: x 1.2–2.8
  - win_kitchen: x 3.5–4.9
  - win_bed_north: x 7.8–9.4
  - win_bed_east: y 5.7–6.7
  - win_bath (sill 1.4 m) is above the cut and correctly shows as solid wall.
- Verdict: OK.

**p0.20-desktop.png** (the drawn plan, with a scale fitted to the outer walls):
- Walls, junctions and window positions: OK.
- Doors (hinge side and swing): OK for door_front, door_bath and door_bed.
- Furniture: all 23 pieces are in the right room, place, size (within about 0.1 m) and orientation.
- Room areas: Living/Dining/Kitchen 41.14, Bedroom 13.32, Hall 3.97, Bath 6.86 m². Net 65.29 and gross 73.44 m².
- Dimension chains: 10.20, 7.20, 6.05/3.65, 6.05/1.30/2.25, 6.80 and 3.65/3.05. All OK.

**Room views.** Each was checked against its projected wireframe:
- Desktop poses: living (1.10, 0.60) at 60°, hall (6.85, 2.90) at 255°, bath (7.95, 2.20) at 305°, bedroom (6.75, 4.15) at 15°.
- In every view the walls, windows (positions and sill heights), doors (hinge on the 'b' end, opening inward) and furniture fall on their projected boxes and face the right way.
- Pieces the plan puts outside the frame are correctly absent.
- The large wooden panel at the right of both bedroom views is door_bed's open leaf, as projected.

Round 1 summary: **wrong against plan: none.** Two items were uncertain:
1. *The plan's dimension chain at x = 6.9 is not drawn separately.* Resolved: the drawing places one chain per side (`src/scene/build.ts` drawDimensions), and the east side uses the x = 8.8 chain. Chain 3 is checked by the plan-data row but not drawn, and its figures (3.05 / 3.65) are the same as the drawn chain's. This is a drawing choice, not a plan error.
2. *A dark wall panel above the hall console is not in plan.json.* Resolved: it is a wall mirror that the `console` furniture type draws as an accessory (`src/scene/furniture.ts`, the console builder), like the vase on the coffee table. It is not a missing or extra plan piece.

The reviewer also noted that top-model.png is black walls on white, while my brief to them described it the other way round. That was my wording, not a fault in the render.

## Round 2: the four phone room views after recapture (pitch −24°)

The reviewer noted that opening offsets in plan.json are measured to the centre of the opening, which is how `derive.ts` reads them, and projected on that basis.

- **Living** (1.10, 0.60, 50°)
  - Walls: OK.
  - Kitchen window, counter (x 2.38–5.53, 0.9 m) and fridge (2.05 m tall): OK.
  - Table and four chairs: OK; two chairs face south and two face north.
  - Sofa: OK; it faces west.
  - Coffee table and rug: OK.
  - The wardrobe, dresser and bed are hidden behind the bedroom wall, which is correct.
- **Hall** (6.85, 2.90, 280°)
  - Front door opening: OK.
  - Front door leaf: OK; hinged at the east 'b' end, open into the hall.
  - Console: OK; at x 7.39, y 1.05–1.85, facing west. Its mirror and bowl are accessories.
  - Bath doorway jamb at the bottom left: OK.
- **Bath** (7.95, 2.20, 290°)
  - South wall: OK.
  - Bathtub: OK; footprint x 8.19–9.89, y 0.11–0.86, height 0.55 m.
  - The window, WC and vanity are correctly out of frame. The view is sparse but correct.
- **Bedroom** (6.75, 3.75, 45°)
  - Both windows: OK.
  - Dresser: OK; under the north window, facing south.
  - Bed: OK; headboard on the east wall.
  - North bedside: OK; faces west.
  - Door leaf: OK; open at the 'b' end into the room.

Round 2 summary: **wrong against plan: none.** Three items were uncertain:
- The plan gives no open angle for doors, so the reviewer assumed 90°, and the leaves match that. The open angle is my own assumption and is recorded in REPORT.md.
- Only a narrow strip of the bath doorway shows in the hall view.
- Parts of the dresser and bedside tops are hidden behind the bed.

None of these is a disagreement with the plan.

## Round 3 (final): all nine images from the final build
This section is my summary. The reviewer's full report, copied unedited, is in the appendix at the end of this file.

A third reviewer, fresh, checked `top-model.png` and all eight room views from the final `npm run verify` run. Those images were written 18:56–18:58 and verify.txt at 18:57:59. Nothing but Markdown changed after that run. The reviewer drew a wireframe of the plan over each view and compared it with the image.

- **top-model.png: OK.** 56,700 wall pixels were expected from the plan and 56,700 rendered, with **0 px different**. Exterior walls are 0.2 m and interior walls 0.1 m. All nine openings below the cut show as gaps, and win_bath (sill 1.4 m) correctly shows none.
- **room-living-desktop: OK.**
  - The walls, the west glazing, the kitchen window (sill 1.05 m, head 2.1 m) and the opening to the hall are correct.
  - The plant, armchair, counter, fridge, table and four chairs (two facing south, two facing north), sofa (facing west), coffee table and rug are correct.
- **room-hall-desktop: OK.** The front door leaf is open 90° and hinged at x = 7.35. The console faces west against the east wall, and the bookcase and sofa can be seen through the opening.
- **room-bath-desktop: OK.** The window (sill 1.4 m, head 2.1 m), the bathtub (facing north) and the WC (cistern on the east, facing west) are correct.
- **room-bedroom-desktop: OK.** Both windows, the bed with its headboard on the east wall, both bedside tables, the dresser (facing south) and the open door leaf are correct.
- **room-living-phone: OK.** The kitchen window, counter, fridge, table and chairs, sofa, coffee table and rug are correct.
- **room-hall-phone: OK.** The front door leaf, the console and the jamb are correct.
- **room-bath-phone: OK.** The bathtub and south wall are correct. The WC is about 50° off-axis, outside the 38° horizontal view, so it is correctly not shown.
- **room-bedroom-phone: OK.** The windows, dresser, north bedside table, bed and door leaf are correct.

Round 3 summary: **wrong against plan: none.** The uncertain items, none of which disagrees with the plan:
- The garden, trees and path outside the flat are not plan objects.
- The hall mirror is a wall-hung accessory that comes with the console.
- Door leaves are 0.754 m wide inside 2 cm linings, within the 0.8 m openings; the plan does not give a leaf width.
- The overlays are accurate to about 1–2 cm.

## Open items marked "wrong against plan"
None.

## Appendix: the round 3 reviewer's report, copied unedited
This is the reviewer's final message, copied from the agent transcript `subagents/agent-ab60b2ca1fb714fa4.jsonl`. The only change is that its `##` headings are demoted to `####`.

I found nothing that is wrong against the plan in any of the 9 images, and no plan element in view is missing. To check, I computed the wall outline from `plan.json` (pixel-exact for the top view) and drew a wireframe of the plan's walls, openings, open door leaves and furniture boxes over each room view, using the poses and fields of view you gave. I made no edits to the project.

#### Per image

**1. top-model.png: OK**
- I built the expected wall shape from the plan: each wall's rectangle at its plan thickness, with a gap wherever sill < 1.2 < head. It matches the render exactly: 56,700 black pixels expected, 56,700 rendered, 0 pixels different.
- Every exterior wall is 0.2 m and every interior wall is 0.1 m, at the plan position, with square corners and T-junctions.
- Gaps appear for `door_front`, `open_hall_living`, `door_bath`, `door_bed`, `win_living_west`, `win_living_south`, `win_kitchen`, `win_bed_north` and `win_bed_east`. `win_bath` (sill 1.4) correctly shows no gap. The edges match the plan, e.g. kitchen window 3.5–4.9 and front door 6.45–7.35.
- No door leaves appear in the cut. That fits a render of walls only.

**2. room-living-desktop: OK**
- The walls and three windows match: west glazing, kitchen window (sill 1.05 to head 2.1), and the opening to the hall with its lintel.
- These items match their boxes and facing: plant, armchair (faces south), counter and fridge (face south), dining table, chairs 1–2 (face south) and 3–4 (face north), sofa (faces west, back on the east), coffee table and rug.
- The bathroom door leaf can be seen through the hall opening, in the right place.
- Accessories: orange cushion on the sofa; vase and book on the coffee table; bowl on the dining table; sink, hob, jar and box on the counter.

**3. room-hall-desktop: OK**
- The front door leaf is open 90° into the hall at the hinge x = 7.35.
- The console against the east wall faces west, as planned.
- The stub of wall below the hall–living opening, the bookcase (faces north) and the sofa match.
- Accessories: a 0.3 × 0.7 m mirror above the console. Back-projected, it spans plan y 1.47–1.77 and height 0.95–1.65, which matches the console code's mirror accessory. Also a dish on the console.
- The garden path and hedges outside the door are not in the plan (see uncertain items).

**4. room-bath-desktop: OK**
- The window's sill and head (1.4 / 2.1) match.
- The bathtub (faces north) and toilet (cistern on the east, faces west) match. The far inner corner and the bathtub corners land within a few pixels of the plan.
- Accessory: a bath tap. The vanity and the bathroom door are behind the camera.

**5. room-bedroom-desktop: OK**
- The north and east windows match.
- The bed (headboard on the east, faces west) and both bedside tables (face west) match. The dresser against the north wall faces south.
- The open bedroom door leaf on the right is in place. Its free edge measures at y ≈ 4.00 against 4.05 for a full-width leaf, because the code makes the leaf 0.754 m wide inside 2 cm linings. That is within the 0.8 m opening.
- Accessories: lamps on the bedside tables; pot plant and picture frame on the dresser. The wardrobe is outside the field of view.

**6. room-living-phone: OK**
- The counter, fridge, kitchen window, dining set, sofa, coffee table and rug all line up with their boxes.

**7. room-hall-phone: OK**
- The front door leaf (open 90°), console, mirror accessory and the door jamb on the right all match.

**8. room-bath-phone: OK**
- Only the bathtub and the south wall are in view, and both match. The toilet is about 50° off-axis and outside the 38° horizontal field of view, so its absence is correct.

**9. room-bedroom-phone: OK**
- The windows and the corner between them, the dresser, the north bedside table, the bed and the bedroom door leaf all match.
- The wardrobe falls outside the field of view, which is correct.

#### Wrong against plan
None.

#### Uncertain items
- **Outdoor scenery** (trees, lawn, hedges, a paved path at the front door) is large and not in the plan. It is outside the flat and only seen through windows and the door, so I did not count it as wrong.
- **Hall mirror**: about 0.3 × 0.7 m, mounted on the wall above the console. It is coded as a console accessory, so I treated it as decoration, but it hangs on the wall rather than sitting on the furniture.
- **Door leaves** are 0.754 m wide rather than the full 0.8 m opening, because of the 2 cm linings. The plan does not specify leaf width, so this is a modelling choice rather than a deviation.
- **Overlay accuracy**: my overlays used plain boxes and a rough hiding test, so the alignment checks are good to about 1–2 cm, not pixel-exact. Furniture shapes inside their boxes (rounded corners, legs) were checked only by eye.

The scripts and overlays are in `/private/tmp/claude-501/rv3/`. The ones to open are `ov2-<view>.png` (wireframe drawn over each view) and `ph-<room>.png` (each phone view next to its overlay).

## Round 4: Linden House (three bedrooms), commit f807dde

A fresh reviewer with no part in the code compared `top-model.png`, `top-diff.png`, `p0.20-desktop.png` and every
room view against `data/plan.json`, projecting plan corners through the recomputed camera poses.

**Result: 0 items wrong against plan, 6 suspect.**
- All 15 wall gaps (7 doors and openings, 8 windows below the cut) sit at their plan edges; the bath and en-suite
  windows (sill 1.5 m) correctly show no gap. Room labels and areas match the printed `expect` values.
- Living, hall, bed2, bed3, bath, en-suite and master views: every visible piece lands within ~20–50 px of its
  projected plan position, with the right facing.
- Suspect, and what I did with each:
  1. Sheet dimension text partly broken at p0.20: the pen is still drawing at that progress (dimensions ink last),
     so this is the animation. Not changed.
  2. Furniture placement on the perspective sheet can only be judged roughly: accepted; the room views cover it.
  3. Hall view mostly blank wall: plan-correct; the view picker's choice. Listed in REPORT.md as a look defect.
  4. Bath and en-suite terrazzo reads like carpet: look defect, listed.
  5. En-suite vanity mirror in front of `win_ensuite` (window y 1.4–2.4, vanity y 1.7–2.7): **real design clash.**
     Fixed by moving the vanity to y 3.2 (span 2.7–3.7); plan checks still pass.
  6. Stale `room-bedroom-*` captures from the old plan: capture now clears its own PNGs before shooting, and the
     top-walls shot is sized from the plan.
