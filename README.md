# Flat 3, Linden Court: a plan you can walk into

A single static page. It opens on an ink floor plan of a one-bedroom garden flat. As you scroll:

1. A pen draws the plan.
2. The walls stand up.
3. The camera swings from straight down to eye level while materials and light sweep across the line drawing.
4. You arrive in the living room and can walk around.

The plan on screen is the 3D model itself, seen from above through a long lens. Every wall, door, window and piece of furniture is generated from `data/plan.json` (in metres), so the model is to the scale of the drawing.

## Run

```sh
npm install
npm run dev       # http://localhost:5173
npm run build     # static site in dist/ (any static host works)
npm run verify    # build, capture screenshots, print the 9-row check table; exits 0 only if every row passes
```

`npm run verify` uses the system Google Chrome through Playwright (headless). Screenshots go to `artifacts/` and the table goes to `artifacts/verify.txt`.

Debug URLs:
- `?p=0.42` jumps to a scroll position.
- `?view=top` shows the orthographic plan check.
- `?walk=x,y,yaw[,pitch]` stands you at a plan point.
- `?hud=0` hides the UI.
- `window.__app.state()` reports the camera and render stats.

## Walking

- Desktop: click "Walk inside" (this captures the mouse), then walk with WASD or the arrow keys and look with the mouse. Esc pauses, with "Resume" or "Back to plan" (back to plan replays the scroll in reverse).
- Phone: drag the on-screen stick to walk and drag anywhere else to look. The pause button gives the same menu.

You collide with walls, furniture and closed doors, and you pass through the open doorways.

## Layout
- `data/plan.json`: the single source of truth (nodes, walls, openings, rooms, furniture).
- `src/plan/`: plan types, `derive()` (wall outlines, mitres, openings, rooms) and the plan SVG.
- `src/scene/`: walls, floors, trim, furniture, lights, outdoor scene, ink shader and pen lines.
- `src/scene/assets.ts`, `models.ts`, `mood.ts`, `post.ts`: Poly Haven textures, HDRI skies and models, the sky mood, and the post chain (AO, bloom, grade).
- `src/ui/story.ts`: chapter cards, the room card while walking and the opening title (GSAP).
- `src/rig.ts`: the scroll camera (long-lens aerial, tilt, descent, walk handoff) and the story-time warp.
- `src/walk/`: first-person controller and collision.
- `scripts/`: capture and verify.

## Stack
three.js 0.187.0 (WebGLRenderer), GSAP 3.15.1 (interface motion), Lenis 1.3.27 (smooth scrolling), TypeScript and Vite. No backend. Textures, skies and furniture models are CC0 from Poly Haven and stored in `public/assets/ph` (listed in ASSETS.md; `node scripts/fetch-assets.mjs` re-downloads them). Everything else is generated in code. Fonts are system stacks.

## Credits
Two existing sites do the plan-to-eye-level scroll, and I studied both for how they work. I did not copy their code or their apartments; this flat, its plan and this code are original.
- **Casa Larga**: https://github.com/Sam1983Aing/casa-larga
- **The Alder House**: https://givemeprompts.com/walkthroughs/alder-house/
- **Poly Haven** (CC0 textures, HDRIs and models): https://polyhaven.com, full list in ASSETS.md.
