# Screenshot review

I opened every image in `artifacts/` after the round-4 capture (commit 1671e1a). After two fixes from this review (a rail backing and the phone room-view pitch) I recaptured, then reopened every image those fixes changed: the four phone room views and ui-end-desktop. Their lines below describe the final images. Each line says what the image shows, then any defect. "OK" means I found no defect.

## Scroll sequence, desktop (1440 × 900)
- p0.00-desktop.png: Title and intro on the left, empty drawing sheet on the right (border, scale bar, north arrow, title-block frame); the walls show only as faint paper-on-paper relief before the pen starts. Defect: the faint relief has gaps where windows will be, so the plan reads as broken before the pen draws it (minor).
- p0.10-desktop.png: The pen is part-way through, with walls drawn in black poché and some of the door swings and dimensions in. Defect: the kitchen counter outline appears before the other furniture (minor ordering quirk).
- p0.20-desktop.png: The finished ink plan seen from straight down, with room names, areas, dimensions, door swings, window triple lines and furniture outlines. OK.
- p0.30-desktop.png: The plan has tipped to about 64° and the walls are standing up in ink and hatching. Defect: the north dimension "3.65" shows through the bedroom north window opening (minor).
- p0.40-desktop.png: Isometric-ish view, with the sweep front crossing from west to east and materials replacing the ink behind it. OK.
- p0.50-desktop.png: The flat in full colour from a low aerial angle, with the garden, hedges, trees and sky coming in. Defect: a faint light sheen or glow streak on the east part of the south wall (minor).
- p0.60-desktop.png: The camera is descending to the front path, with the open plan beyond the cut walls. OK.
- p0.70-desktop.png: Eye level at the front door from the path. Defect: plain close-up of a closed door, a dull frame (minor; composition, not geometry).
- p0.85-desktop.png: Through the front door into the hall, looking toward living and kitchen. OK.
- p1.00-desktop.png: Living room at eye level facing the south glazing, with the sofa, coffee table, armchair and garden. Defect: a thin dark seam line on the left wall near the west glazing (minor).

## Scroll sequence, phone (390 × 844 @2x)
- p0.00-phone.png: Title on top, with the sheet below fitting the width. Same faint pre-pen relief as on desktop (minor).
- p0.10-phone.png: The pen is drawing. Defect: the sheet edges are slightly cropped and the annotation text is small at this width (minor).
- p0.20-phone.png: The full ink plan. Defect: the dimension and room text is small on a phone (minor, readable at 2x).
- p0.30-phone.png: Tipped ink model with standing walls and furniture outlines, whole flat in frame. Defect: the flat sits slightly right of centre and its east wall touches the screen edge (minor).
- p0.40-phone.png: Sweep done on this half, with colour model, garden path and hedges. Defect: the camera is closing on the front door, so the west third of the living room is off-screen (minor; deliberate push-in, but it loses the whole-flat read early).
- p0.50-phone.png: Colour aerial view. Defect: hedge blobs fill the foreground (minor).
- p0.60-phone.png: Above the front path, with the south wall, green front door, cut rooms behind and a tree. OK.
- p0.70-phone.png: Eye level at the closed front door with the paving and sky. Same dull frame as on desktop (minor). The door leaf shows two tones, which is the reveal shadow and correct.
- p0.85-phone.png: Inside the hall between door jambs, with the kitchen and dining area seen through the opening. Defect: the jamb fills most of the frame and there are faint dotted edge lines on the wall arris (minor).
- p1.00-phone.png: Living room facing the glazing, with the armchair, coffee table and sofa back. Defect: the ceiling fills the upper third (minor; the 74° lens is tall).

## Room views (scripted poses from the walk camera)
- room-living-desktop.png: From the SW corner looking NE, with the armchair, sofa, coffee table on a rug, dining table with four chairs, kitchen run with the window over the sink, fridge and plant. OK.
- room-living-phone.png: The same room at portrait width, looking 24° down, with the kitchen window, counter, fridge, table and chairs, sofa, and coffee table on the rug. OK.
- room-hall-desktop.png: From the hall looking west, with the open front door to the path and hedges, console table, mirror on the wall and bookcase in the living room. Defect: a pale sun streak on the floor at the bottom right (lighting artefact, minor).
- room-hall-phone.png: The console and mirror in the foreground, the front door open onto the path and hedges, and the floor filling the lower half. OK.
- room-bath-desktop.png: Bath along the south wall, WC against the east wall under the high window, metro tiles to 1.15 m and floor tiles. OK.
- room-bath-phone.png: Bath against the south wall, metro tiles and floor tiles. Defect: still only one fixture in view and the upper third is plain wall. At a portrait lens (about 30° across) the 2.25 m room cannot show the bath and WC together from any clear standing spot (minor; framing, not geometry).
- room-bedroom-desktop.png: Bed with its headboard on the east wall, two bedside tables and lamps, chest of drawers under the north window, east window, and the open bedroom door leaf in the right foreground. OK.
- room-bedroom-phone.png: Both windows, the chest of drawers, the bed with its headboard, the north bedside and lamp, and the open bedroom door leaf on the right edge. OK.

## UI captures
- ui-start-desktop.png: Intro text and rail in the left column clear of the sheet, with lens, height and cut readout. OK; the pre-pen relief note above applies.
- ui-start-phone.png: Intro on top, sheet in the middle, "SCROLL" cue and readout at the bottom. OK.
- ui-end-desktop.png: End state in the living room, with the "Walk inside" button. The rail and readout now sit on a soft dark backing and are legible over the bright west wall. OK (fixed; before the fix the white labels washed out).
- ui-end-phone.png: End state with the "Walk inside" button and readout. OK.

## Top-down checks
- top-model.png: The `?view=top` orthographic render of the built walls at the 1.2 m cut, black on white. OK.
- top-plan.svg: The plan drawn as SVG straight from data/plan.json (wall outlines with mitres and opening gaps); the source of top-plan.png. OK.
- top-plan.png: The plan SVG rasterised by resvg. OK; hairline mitre seams at the joints come from rasteriser antialiasing.
- top-diff.png: Pixel diff with the matching walls in grey; red appears only as hairlines at the mitred corners and tee joints. OK (0.017 %).
- top-walls.png: The plan wall outlines filled from data, used by the blank and plan checks. OK.
