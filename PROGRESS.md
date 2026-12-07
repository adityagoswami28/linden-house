# Progress

Living log for the build described in BRIEF.md. Newest entries at the top of each section.

## Status by step of the brief
1. Setup, debug hooks, capture, verify table — in progress (hooks and capture work; verify being written)
2. plan.json, derive(), plan-data / openings / furniture rows — done (pure checks pass; mutation test catches 9/9 seeded errors)
3. Plan SVG, wall shell, built-walls and plan-vs-model rows — geometry done, rows pending
4. Long-lens camera, scroll timeline, continuity row — first version renders
5. Pen drawing, ink look, ink-to-material reveal — first version renders
6. Walking, collision, handoff, phone controls, walk-test row — code written, untested
7. Furniture, light, materials, trim, outside view — first pass
8. Review rounds and final report — not started

## Assumptions
- No `input/` folder exists, so I designed the flat myself (see data/plan.json meta). Every dimension is the designer's own; rooms carry `expect` values marked "printed" because they are the numbers printed on the drawing.
- Walls: exterior 0.20 m, interior 0.10 m, ceiling 2.60 m, internal doors 0.80 × 2.10 m, front door 0.90 × 2.10 m, eye 1.6 m.
- Plan cut at 1.2 m. The bathroom window (sill 1.40 m) is above the cut, so it shows as solid wall in plan, as on a real drawing.
- Furniture local frame: width along x, depth along y, front faces −y; rotation is CCW degrees seen from above.
- Screenshots use the system Google Chrome (Playwright `channel: 'chrome'`, headless) because it renders through ANGLE/Metal on this Mac. Playwright's bundled Chromium is not installed and downloading it would write outside this folder.
- The front door is closed to walkers (an invisible barrier on its footprint) so walking stays inside the flat; the scroll camera passes through it while it is open.

## Decisions and corrections
- Before the first commit the plan-data checks found two real layout defects in my own furniture: the east side of the bed had 0.50 m to the wall and the armchair pinched the path along the glazing to 0.70 m. I moved the bed to head-on-the-east-wall, moved the east bedroom window north so the headboard is not in front of it, and moved the armchair. These are design corrections made before the plan was committed, not edits to pass a check.

## Failing / open
- verify.ts not yet written.
