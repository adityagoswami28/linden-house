# Linden House: a live tier and a video tier

Branch `live-and-video-mode`, from main at 8d9e4b0. Nothing here goes to `main` or Pages without Aditya's OK.

## Why
A friend found the Pages build "painfully slow". The clips that look as good as ours and feel fast are
recordings, not live pages. Meng To's floor-plan skill (`MengTo/Skills`, `3d-floorplan-intro/references/
relief-props-and-perf.md`) splits the two: the live page keeps assets under 10 MB, 1024² textures at JPEG q80-84
or WebP, 2048² PCF shadows and DPR ≤ 1.5, and only `?videoMode=1` (for offline recording) gets 4096² shadows and
DPR 2. We do the same: the live tier is the default, and `?videoMode=1` is exactly today's build, for clips.

`origin/speed-combined` is the same commit as `main` (8d9e4b0): its work (staged loading, half-size phone files,
previews, WebP skies, the service worker, the frame-cost changes) is already here, and the tiers build on it.

## Before: main at 8d9e4b0, measured
The brief's "140 to 150 MB before colour" is PERF-PLAN.md's figure from before the speed work. Today colour opens
once the page, the geometry, a 256 px preview of every image and the sky are in, and the scroll then follows the
full images; the whole story (and walking) waits for all of them.

Cold visit, golden mood, wire bytes as Pages serves them (gzip on JS, glTF, geometry; images as they are), from
`scripts/load-time.ts` (Pages-like server, service worker blocked, cache off):

| | page JS/CSS | geometry | previews | sky | full images | colour opens after | whole story |
|---|---|---|---|---|---|---|---|
| desktop | 0.40 MB | 4.42 MB | 2.20 MB | 2k 1.40 + 4k 3.10 MB | 80.5 MB (93 files) | 11.5 MB | 92.0 MB |
| phone | 0.40 MB | 4.42 MB | 2.20 MB | 2k 1.40 + 4k 3.10 MB | 34.1 MB (half size) | 11.5 MB | 45.6 MB |

Transfer time alone (bytes at the link rate): colour 1.8 s / whole story 14.7 s on 50 Mbit/s Wi-Fi; colour 7.7 s /
whole story 30.4 s on a 12 Mbit/s phone link. The full timings (with decode, upload and compile) are measured on the
Mac's GPU and added below; this Linux machine has no GPU access, so its software renderer (SwiftShader) inflates
every time that involves drawing (here: whole story at 425 s on desktop, 178 s on phone, against 14.7 s and 30.4 s
of transfer).

GPU memory today, as calculated in PERF-PLAN.md at 1512×982 CSS, DPR 1.75: textures ≈ 1.43 GB, render targets
≈ 0.46 GB after the frame-cost work, shadow map ≈ 128 MiB, visible 4k sky 32 MB, PMREM ≈ 25 MB.

## The two tiers
One switch, `src/tier.ts`, read by four places. Nothing is deleted: every file the video tier loads is still built
and deployed, and every check runs in both tiers.

| | live (default) | video (`?videoMode=1`) = today |
|---|---|---|
| surface and model images | `X.live.jpg` on every device: half width and height (2k maps → 1024, 1k maps → 512), filtered as today's phone `X.half.jpg` files, JPEG q82 4:4:4 (mozjpeg trellis) | `X.jpg` (`X.half.jpg` on a phone), as today |
| previews | the same 256 px previews first | same |
| visible sky | the upper half of the 2k lighting file (night already does this) | the 4k file (golden, day) |
| lighting (PMREM) | 2k, unchanged | 2k |
| sun shadow map | 2048², PCF radius 1.25 (the same blur in metres; added after the screenshot review) | 4096², radius 2.5 |
| pixel-ratio cap | 1.5 everywhere | 1.75, 1.5 on small screens |

Why JPEG and not WebP: on all 93 half-size maps, mozjpeg 4:4:4 gave 9.7 MB at 38.2 dB and WebP q84 6.4 MB at
36.2 dB; JPEG q70 gave 6.8 MB at 36.7 dB, so at equal error JPEG is no larger. Lossy WebP is always 4:2:0, which
smears the independent channels of the packed AO/roughness/metal and normal maps. JPEG also keeps every loader
path (bitmap, `<img>` fallback, glTF maps) unchanged.

Why not procedural textures: the JPEG copies already meet the budget; a procedural plaster or lawn would be new
shader code and a new look to approve, for about 0.4 MB (plaster) or 1.6 MB (lawn) of download. Left as an option.

Also considered and left for later: deferring the potted plant's mesh (2.8 of the 4.4 MB geometry) past the plan
(PERF-PLAN A9), meshopt geometry, KTX2. Shader programs are already shared (`customProgramCacheKey` on every
`onBeforeCompile` material) and other moods already load only when chosen.

## Expected live tier
- Before colour: 0.40 + 4.42 + 2.20 + 1.40 = **8.4 MB** (−27 %), about 5.6 s of transfer on the 12 Mbit/s phone link
  and 1.3 s on Wi-Fi.
- Whole story: 8.4 + 11.7 = **20.1 MB**, on phone and desktop alike (−78 % desktop, −56 % phone): about 13 s on the
  phone link and 3.2 s on Wi-Fi.
- GPU memory, desktop at DPR 2: textures ≈ 1.43 → ≈ 0.36 GB (a quarter), shadow 128 → 32 MiB, sky 32 → 8 MB,
  render targets −27 % (1.5 instead of 1.75). Phones already held half-size images: their textures stay ≈ 0.36 GB,
  shadow and sky savings as on desktop.

## What may look different in the live tier
- Desktop close-ups (the parquet at your feet, fabrics, the plaster beside you) as soft as phones show them today;
  overhead and mid-distance views barely change, since they sample smaller mip levels anyway.
- JPEG q82 noise and blocking in the finest detail of fabrics, grass and terrazzo.
- The golden and day skies at half resolution: softer clouds.
- Softer, slightly blockier shadow edges (1.7 cm per shadow texel instead of 0.8 cm), most visible in the leaf
  dapple on the terrace and floors.
- A little softer overall on high-DPI laptops (1.5 instead of 1.75 pixels per CSS pixel).

## How it is proved
1. `scripts/load-time.ts`: wire bytes and time to plan, colour and the whole story, phone and desktop profiles,
   before and after; times on the Mac's GPU.
2. `npm run verify` (video tier, writes `artifacts/`) and `npm run verify:live` (writes `artifacts/live/`): all
   9 rows in both, on a GPU.
3. Video tier against main: `scripts/compare.ts` captures the same poses from both builds with a pinned clock and
   seeded AO noise; 0 differing pixels expected.
4. Live tier against the video tier: the same compare for PSNR, and before/after screenshots in `artifacts/`
   (video) and `artifacts/live/` (live), looked at one by one for anything broken or cheap.

## After: measured (2026-12-11)
Cold visit, golden mood, `scripts/load-time.ts --runs 3` (medians) on the M4 Pro MacBook's GPU (system Chrome,
ANGLE Metal), served like Pages, service worker blocked. Seconds from navigation; MB = wire bytes finished by then
(at "colour" this can include some full images that landed in the same moment).

| | plan | colour opens | whole story (walking) |
|---|---|---|---|
| main, phone 12 Mbit/s | 5.7 s, 5.6 MB | 10.4 s, 11.5 MB | 33.6 s, 45.6 MB |
| **live, phone 12 Mbit/s** | 5.7 s, 5.6 MB | **8.3 s, 8.4 MB** | **16.8 s, 20.1 MB** |
| video, phone 12 Mbit/s | 5.7 s, 5.6 MB | 10.4 s, 11.5 MB | 33.5 s, 45.6 MB |
| main, desktop 50 Mbit/s | 2.8 s, 7.1 MB | 3.9 s, 11.5 MB | 16.7 s, 92.0 MB |
| **live, desktop 50 Mbit/s** | 3.0 s, 7.0 MB | **3.4 s, 10.2 MB** | **5.4 s, 20.1 MB** |
| video, desktop 50 Mbit/s | 2.8 s, 7.1 MB | 3.9 s, 11.5 MB | 16.7 s, 92.0 MB |

The same bytes were measured on this Linux machine (SwiftShader, so its times are not used).

Checks:
- `npm run verify` (video) and `npm run verify:live`: ALL 9 ROWS PASS each, on the Mac's GPU (219 draw calls,
  2.19 M triangles at most), run before the shadow-radius fix, which changes only the live tier's shadow filter.
- Video tier against main (`scripts/compare.ts dist-main 'dist?videoMode=1'`, 30 poses): 0 differing pixels in
  29 poses; phone p0.00 differs in 275 px by 1 level, and main compared with itself gives exactly the same 275 px,
  so that is the GPU's own run-to-run noise, not the change. On SwiftShader all 15 phone poses are 0 px.
- Live against video, PSNR per pose: phone 40.5-52.7 dB (p0.00 identical); desktop 25.8-38.0 dB. The desktop
  figures are mostly the pixel-ratio cap: the compare renders desktop at DPR 1.75, which the live tier draws at 1.5
  and scales up, so even the textureless ink plan (desktop p0.00) scores 28.8 dB, while on the phone, where both
  tiers draw at 1.5, the same plan is identical.

## Screenshot review (live against today)
Before: `artifacts/*.png` (today's look, the Mac GPU captures, which the video tier reproduces). After:
`artifacts/live/*.png`, captured on this Linux machine with SwiftShader (the Mac's live set passed verify there but
could not be uploaded: its link corrupts large pushes), room views with the clock pinned (`&t=12`) because
SwiftShader cannot finish a moving frame within the screenshot timeout. Every pair was viewed side by side.
- Found and fixed: the 2048² shadow map with the old filter radius turned the leaf dapple on the front wall into a
  smudge (p0.60); with the radius halved it matches today.
- The plan, the tip-up, the colour sweep, the facade, the garden and the living room (p0.00-p1.00), and the seven
  room views, desktop and phone, look the same at full frame: same light, colour, shadows and composition (the
  dust specks differ because the room captures pin the clock).
- Softer: surfaces within about a metre on a desktop screen. At p0.85 the plaster wall filling the left half loses
  its fine grain (checked against the video tier on the same renderer); it still reads as plaster. This is the
  softness phones have had since 2026-12-08.
- Option if that is too soft: keep the plaster and the parquet (the surfaces you walk past) at full size in the live
  tier: +2.7 MB (20.1 → 22.8 MB) and about +100 MB of texture memory.

## Safari: the start was the scene builder, not the download (2026-12-11)
Aditya timed the live tier on his iPhone over home Wi-Fi with `?timing=1`: plan 25-41 s, everything 28-49 s, for
23 MB that arrives in a few seconds. The readout's third line (page, models' geometry in, parsed, shaders compiled)
and Playwright WebKit on the M4 Pro found the same wait there: plan 17.7 s against 3.5 s in Chrome.
- Not the network, not the shaders: all 85 programs compile and link in about 1.3 s; leaving the 13 area lights and
  4 lamps out changed nothing. The main thread was blocked for 15 s after the models were parsed, running the
  scene builder (WebKit against Chrome, ms): room-label search 11,754 / 852, furniture 2,395 / 323 (placing the
  models 1,662, crease edges 552), garden 584 / 86.
- Fixed in the code both tiers share, with every geometry attribute in the scene (108 meshes and line sets, 43 MB,
  with their bounds) hashing the same before and after: the label search uses plain loops and drops cells that
  cannot beat the best (output byte-identical); model placement and crease edges are exact ports of three's
  `applyMatrix4` and `EdgesGeometry` without the per-vertex calls and string keys; large arrays are no longer
  spread into `push`.
- After (WebKit, M4 Pro, medians of 3): plan 4.0 s (from 17.7), everything 6.1 s; the builder's sections are now
  furniture 1,011 ms, garden 540, labels 500. Chrome on the same Mac: plan 1.9 s.
- On Aditya's iPhone (same preview server, home Wi-Fi, private tab): plan 8.7 s (from 25-41 s), colour 10.4 s,
  everything 18.3 s (from 28-49 s). Of the 8.7 s, 4.5 s is the models' geometry arriving uncompressed from the
  preview server (Pages gzips it, 7.7 → 4.4 MB) and 3.7 s building and compiling; about 2 s of the builder is left
  to cut (furniture, garden, labels).
- `npm run verify` and `npm run verify:live` at e0b6ebf: ALL 9 ROWS PASS on the M4 Pro.

## To ship
Aditya looks at the live screenshots side by side with today's and says yes; then merge to `main`, which deploys
Pages. The Pages site grows by the 11.7 MB of live copies; the service worker hashes them like every other file.
