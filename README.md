# Linden House: a plan you can walk into

A single static page. It opens on the finished ink floor plan of a three-bedroom, two-bath garden house (150 m², 3.0 m ceilings, floor-to-ceiling glazing to the garden): walls, doors, windows, furniture, dimension strings, room names and areas, and the garden trees as canopy symbols. As you scroll:

1. The camera tips the plan up and the walls stand up.
2. Materials and light sweep across the line drawing; the lawn and the trees grow in where their symbols were.
3. You arrive in the living room and can walk around.

Two quality tiers (`src/tier.ts`, measurements in LIVE-VIDEO-PLAN.md). The page a visitor opens is the **live tier**: every texture at half size and web quality (`X.live.jpg`, at most 1024 px), the sky from the 2k lighting file, a 2048² shadow map and a pixel ratio of at most 1.5, about 20 MB for the whole story. **`?videoMode=1`** is the full build for recording clips: full-size textures (half size on a phone), 4k skies, a 4096² shadow map, pixel ratio up to 1.75. The capture, verify and fallback-film scripts use the video tier; `npm run verify:live` checks the live tier.

Loading is staged. The plan needs only geometry (~5 MB with the page), so it is on screen in a few seconds; the images (surface sets, model maps and skies: ~15 MB live; ~87 MB in the video tier, or ~41 MB on a phone, which there loads every texture at half size) stream in behind it and are uploaded in idle time: first a 256 px preview of every surface image (`X.min.jpg`, made by the build), then the sky, then the full images in the order the story first needs their detail. The page ends at the last point where every surface is held at least as finely as the GPU samples it there once everything is loaded, with one mip level to spare (`data/detail.json`, measured by `scripts/mip-audit.ts` on phones and desktops and scaled to the actual screen); that end moves on as images arrive, with a small progress bar there. So no surface is ever shown without its texture or softer than it will be. Walking waits for everything.

Repeat visits load from the device: the built site registers a service worker (`src/sw.js`) that keeps every file under `assets/` on the phone, keyed by a hash of its content, so a new deploy never gets an old file and unchanged files stay cached. The page itself is always fetched fresh (the stored copy is used only offline). A device that cannot draw the model (no WebGL2, or the GPU context lost again after one reload) gets a still and a short film of the scroll story instead (`public/fallback/`); the film downloads only if played.

The plan on screen is the 3D model itself, seen from above through a long lens. Every wall, door, window and piece of furniture is generated from `data/plan.json` (in metres), so the model is to the scale of the drawing.

## Run

```sh
npm install
npm run dev       # http://localhost:5173
npm run build     # static site in dist/ (any static host works); textures re-encoded on the way, cached
npm run verify    # build, capture screenshots, print the 9-row check table; exits 0 only if every row passes
npm run verify:live  # the same checks on the live tier, screenshots in artifacts/live/
```

`npm run verify` uses the system Google Chrome through Playwright (headless). Screenshots go to `artifacts/` and the table goes to `artifacts/verify.txt`.

Debug URLs:
- `?videoMode=1` loads the video tier (full textures, 4k skies, 4096² shadows) for recording.
- `?p=0.42` jumps to a scroll position.
- `?view=top` shows the orthographic plan check.
- `?walk=x,y,yaw[,pitch]` stands you at a plan point.
- `?hud=0` hides the UI.
- `?t=12` freezes the wind, water and cloud clock at 12 s (`?p=` freezes it too).
- `?timing=1` shows the seconds from the tap on the link to the plan, to colour and to everything loaded, and the MB downloaded (use a private tab for a cold visit).
- `?fps=1` shows a small frame-rate readout (fps, median and 95th-percentile frame time, render pixel ratio).
- `?fallback=1` shows the no-WebGL fallback.
- `window.__app.state()` reports the camera and render stats.

Speed trades, off unless asked for (each changes the picture; see PROGRESS.md "Frame cost"):
- `?ao=half` computes ambient occlusion at half resolution.
- `?pr=1.25` caps the pixel ratio lower than the default 1.5 on phones and 1.75 elsewhere.

`npx tsx scripts/frame-cost.ts [--parts] dist dist?ao=half` times frames at phone and desktop size (needs a built `dist/`).
`npx tsx scripts/load-time.ts dist dist?videoMode=1` measures a cold visit (bytes and seconds to plan, colour and the whole story) on a throttled phone and desktop, served like Pages.
`npx tsx scripts/compare.ts dist-a dist-b?videoMode=1` compares two builds pixel by pixel over 15 poses at phone and desktop size.

## Walking

- Desktop: click "Walk inside" (this captures the mouse), then walk with WASD or the arrow keys and look with the mouse. Esc pauses, with "Resume" or "Back to plan" (back to plan replays the scroll in reverse).
- Phone: drag the on-screen stick to walk and drag anywhere else to look. The pause button gives the same menu.

You collide with walls, furniture and closed doors, and you pass through the open doorways.

## Layout
- `data/plan.json`: the single source of truth (nodes, walls, openings, rooms, furniture).
- `src/plan/`: plan types, `derive()` (wall outlines, mitres, openings, rooms) and the plan SVG.
- `src/scene/`: walls, floors, trim, furniture, lights, outdoor scene, ink shader and ink lines.
- `src/scene/assets.ts`, `models.ts`, `mood.ts`, `post.ts`: Poly Haven textures, HDRI skies and models, the sky mood, and the post chain (AO, bloom, grade).
- `src/scene/life.ts`: the moving layer: leaf-card trees and lawn tufts in the wind (their shadows move through the glazing), sheer curtains, the garden pool (ripples, caustics) and drifting cloud shadows that also dim the sun.
- `src/ui/story.ts`: chapter cards, the room card while walking and the opening title (GSAP).
- `src/ui/fallback.ts`, `src/ui/fps.ts`: the no-WebGL fallback (media in `public/fallback/`, rendered by `scripts/render-fallback.ts`) and the `?fps=1` readout.
- `src/sw.js`: the service worker; `scripts/sw-plugin.ts` writes it into `dist/` with the file hashes and registers it (build only).
- `src/rig.ts`: the scroll camera (long-lens aerial, tilt, descent, walk handoff) and the story-time warp.
- `src/walk/`: first-person controller and collision.
- `scripts/`: capture and verify; `scripts/textures.ts` is the build step that re-encodes the texture images and makes their half-size, preview and live copies; `scripts/make-plan.py` writes `data/plan.json` (geometry as numbers; the printed room sizes are filled from a first `derive()` run, then frozen).

## Stack
three.js 0.187.0 (WebGLRenderer), GSAP 3.15.1 (interface motion), Lenis 1.3.27 (smooth scrolling), TypeScript and Vite. No backend. Textures, skies and furniture models are CC0 from Poly Haven and stored in `public/assets/ph` (listed in ASSETS.md; `node scripts/fetch-assets.mjs` re-downloads them). The build re-encodes the textures with sharp; the originals stay the source. Everything else is generated in code. Fonts are system stacks.

## Credits
Two existing sites do the plan-to-eye-level scroll, and I studied both for how they work. I did not copy their code or their houses; this house, its plan and this code are original.
- **Casa Larga**: https://github.com/Sam1983Aing/casa-larga
- **The Alder House**: https://givemeprompts.com/walkthroughs/alder-house/
- **Poly Haven** (CC0 textures, HDRIs and models): https://polyhaven.com, full list in ASSETS.md.
