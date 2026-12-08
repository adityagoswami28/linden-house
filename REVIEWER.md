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
