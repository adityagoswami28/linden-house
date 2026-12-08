# Screenshot review

I opened every image in `artifacts/` after the three-bedroom capture (commit f807dde, all 9 verify rows pass). This covers the 150 m² Linden House plan and the life layer (wind trees, lawn tufts, curtains, pool, clouds). Each line says what the image shows, then any defect. "OK" means I found no defect.

## Scroll sequence, desktop (1440 × 900)
- p0.00-desktop.png: blank paper sheet with faint embossed wall relief and gaps at the openings. Defect: the sheet border is broken along the right and bottom edges. (minor)
- p0.10-desktop.png: the pen is mid-draw. Walls are inked, furniture is in outline and the title block is half drawn. The plan sits right of centre, which leaves room for the intro. OK.
- p0.20-desktop.png: full ink plan with room labels and dimensions. Defects:
  - The sheet is cropped: the top border is cut, and the title block and north arrow fall off the bottom.
  - The "9.05" and "5.05" north dimensions sit on the glazing mullion lines.
  - BEDROOM 2 overlaps the wardrobe, BEDROOM 3 overlaps the bed, and EN-SUITE is clipped at its wall.
  - The bottom dimension text is partly erased.
- p0.30-desktop.png: the walls stand up in ink with the plan tipping. Defect: the label overlaps are the same as p0.20, and "9.05" shows through the north glazing. (minor)
- p0.40-desktop.png: the colour sweep is crossing the west side while the interiors are still paper. OK.
- p0.50-desktop.png: the south facade in colour, with leaf-shadow dapple moving on the wall. Defect: the lawn tufts read as a blocky camouflage of dark square clumps, not grass.
- p0.60-desktop.png: eye level near the front path, with trees over the wall top. Defects:
  - The same blocky lawn.
  - The house reads as roofless, because the cut wall tops are visible from outside.
- p0.70-desktop.png: close-up of the dark green front door opening. Defect: a flat, dull frame; nothing to look at for a whole chapter. (minor)
- p0.85-desktop.png: from the hall toward the kitchen. Defect: the hall's west wall fills the left half of the frame, so the composition is poor. The parquet reflection is too mirror-like.
- p1.00-desktop.png: living/dining toward the west glazing, with moving trees, the pendant, curtains and floor reflections. This is the best frame. Defects:
  - The curtains are pale glowing strips with no folds.
  - The pendant's glass globe reads as a big transparent bubble.
  - The grass at the glazing base is blocky.

## Scroll sequence, phone (390 × 844 @2x)
- p0.00-phone.png: the sheet is centred with the same faint relief. OK.
- p0.10-phone.png: the plan is already fully inked (the pen runs ahead of desktop). Defects:
  - The sheet is cropped at both sides.
  - The label text is tiny, and BEDROOM 3 overlaps the bed.
- p0.20-phone.png: the plan is tipped and fits the width. OK.
- p0.30-phone.png: the walls are standing and the pool is visible to the north. Defects:
  - The house is wider than the screen and clipped on both sides.
  - The lawn is a pale camouflage pattern.
- p0.40-phone.png: the facade in colour, with the pool seen through the north glazing. Defect: lumpy hedges and blocky grass.
- p0.50-phone.png: the facade from lower down. Defect: blocky grass.
- p0.60-phone.png: eye level on the path, with trees and sky. Defects:
  - The wall top reads as roofless.
  - Blocky grass.
- p0.70-phone.png: the door fills the frame. Defect: dull. (minor)
- p0.85-phone.png: Defect: half the frame is plain wall, with the kitchen to the right.
- p1.00-phone.png: living toward the west glazing. Defects:
  - The ceiling fills the top third.
  - The pendant globe crops at the top left.

## Room views (scripted poses from the walk camera)
- room-living-desktop.png: lounge (sofa, armchair, coffee table, rug), kitchen, dining and bookcase, with the pool through the glazing. Good. Defect: the floor near the glazing is slightly blown out. (minor)
- room-living-phone.png: sofa and coffee table in the foreground, with the kitchen island, fridge, dining table and pendant behind. Defects:
  - The camera stands almost on the coffee table, which fills the lower half.
  - The fridge is a plain white box.
  - Dust motes read as noise. (minor)
- room-hall-desktop.png: Defects:
  - A door leaf or wall fills about two thirds of the frame.
  - The console mirror reads as a thin dark slab.
  - Poor view overall.
- room-hall-phone.png: the console table and mirror on the left, with a doorway through to bed 3's desk and window. Defects:
  - The near wall fills the right 40%.
  - The mirror is a narrow dark-blue slab.
  - A white glare patch sits on the parquet.
- room-bed2-desktop.png: the wardrobe fills the left third as a blank white panel. The bed, picture and open door are fine. OK otherwise.
- room-bed2-phone.png: Defects:
  - A blank glowing white wardrobe side fills the left 60%.
  - The bed is cut at the right edge.
  - The only content is the doorway view to the living room. This is the worst room view.
- room-bed3-desktop.png: single bed, desk, swivel chair, and a window with a tree. Defects:
  - Two throw pillows, a double-bed accessory, crowd the single bed.
  - The picture hangs on the side wall and is cut at the frame edge.
- room-bed3-phone.png: wardrobe, desk with lamp and laptop, chair, and a window onto the lawn and hedge. Good composition. Defects:
  - The lawn through the window is blocky.
  - A glare patch sits on the parquet. (minor)
- room-master-desktop.png: bed, bedside lamps, picture, wardrobe, dresser, and the door to the en-suite. Good. Defect: the camera is very close to the bed. (minor)
- room-master-phone.png: bed with headboard, both bedside lamps, picture and rug. Good. Defect: the bottom half is empty parquet. (minor)
- room-bath-desktop.png: vanity, WC, tub edge and tile wainscot. Defect: the mirror shows a flat white and blue square, not a reflection.
- room-bath-phone.png: WC and vanity against the tiles. Defects:
  - The mirror is a flat navy panel with a white rectangle.
  - The WC is a crude cylinder-and-box.
  - The floor is dark and noisy.
- room-ensuite-desktop.png: shower, WC and vanity. Defects:
  - The shower glass renders as an opaque white box.
  - The vanity mirror shows sky.
- room-ensuite-phone.png: vanity with a plant, the window, and the shower tray. Defects:
  - The mirror shows sky and clouds, not the room.
  - The shower has no visible glass at all from this side.
- room-bedroom-desktop.png: STALE. This is from the old one-bedroom build (blob trees, old layout, captured 20:20). The room id `bedroom` no longer exists in the plan, and capture does not clear `artifacts/`. Delete it.
- room-bedroom-phone.png: STALE, same as above (blob trees, old bedroom). Delete it.

## UI captures
- ui-start-desktop.png: the title, intro, chapter rail, SCROLL cue and HUD over the paper sheet. OK.
- ui-start-phone.png: title and intro above the centred sheet. Defect: the SCROLL cue line runs down through the HUD text "1264 M · CUT". (minor)
- ui-end-desktop.png: living-room card, "Walk inside" button, mood switch and chapter rail on a backed panel. Defects:
  - The pendant globe is a big pale disc behind the lamp.
  - The tree canopies outside look pixelated at the edges.
- ui-end-phone.png: card, button and mood switch over the living view. Defects:
  - The ceiling fills the top 30%.
  - The pendant is cropped at the left.
  - The card text runs over the busy dining table. It is legible, but only just.

## Top-down checks
- top-plan.png: SVG wall ink for the 14.6 × 10.6 m plan. OK.
- top-model.png: the orthographic model render, which matches the plan. OK.
- top-diff.png: the only differences are hairline mitre slivers at the wall junctions (0.014%). OK.
- top-walls.png: Defect: cropped. Only the north-west 11.2 × 8.2 m of the house is visible, because `scripts/capture.ts` still shoots it at the old apartment's 1120 × 820 viewport.

## Worst defects
1. Lawn tufts read as a blocky camouflage of dark squares in every exterior and window view (p0.50–p1.00, bed3-phone). This is the main thing making it look less real than the demos.
2. Some room views are mostly a blank wall, wardrobe side or door leaf: bed2-phone, hall-desktop, hall-phone, and p0.85 on both sizes.
3. Mirrors and glass are fake. The bath mirror is a flat panel, the en-suite mirror shows sky, the shower glass is an opaque white box, and the pendant globe is a large pale bubble.
4. Stale `room-bedroom-*` captures remain from the old build, and top-walls.png is cropped to the old 11.2 × 8.2 m viewport.
5. Plan sheet framing (p0.20 desktop) crops the title block and north arrow. The labels overlap furniture (BEDROOM 2/3, EN-SUITE), and the dimensions sit on the mullions.
6. Curtains are flat glowing strips, and the exterior reads as roofless at eye level.
7. A double bed's pair of throw pillows sits on bed 3's single bed.
8. Phone p0.30 clips the house at both sides.
