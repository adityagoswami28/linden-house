# Linden House: make it fast without losing any of its look (plan v9)

Repo: /Users/adityagoswami/Developer/sandbox-projects/floorplan-walkthrough (branch `landing-plan`, HEAD
186c4b0, the build deployed to GitHub Pages at https://adityagoswami28.github.io/linden-house/).

## The problem
A friend opened the Pages link and found it "painfully slow". Their device, browser, connection and symptom are
unknown: a slow first plan, a long wait for colour, colour that never arrives, a freeze, a choppy frame rate, or a
crash. Owner constraint: **no loss of quality or visual appeal.** Standing decisions: no features, checks or
generators are deleted; CC0 source assets stay in the repository; the owner has just finished a code-reduction
pass, so each item states its rough line cost and debug-only code is loaded only when asked for.

## What the work can and cannot deliver (forecasts until the pilot and the owner's threshold)
- A cold visit (golden mood) today downloads ≈ 152 MB of assets before colour (132.2 MB JPEGs as-is, 11.9 + 3.2 MB
  gzipped skies, 4.4 MB gzipped geometry), plus JS/CSS: ≈ 24 s at 50 Mbps, 61 s at 20, 135 s at 9 (transfer
  only). No progress is shown until the visitor reaches the gate. No diagnosis outcome makes this acceptable.
- A0 (lossless `-optimize`): −10.2 MB (−7.7 % of JPEG bytes) ≈ 142 MB. Progressive would save 12.9 MB (−9.7 %) but
  decodes ~2.6× slower in libjpeg-turbo, so it ships only if browsers decode it no slower.
- B (re-encode of the 54 q99 maps at the quality the owner approves; measured by a reviewer from the JPEGs): best
  case, if every one of the 54 maps qualifies under the coverage rule (B2), total ≈ 74 MB at q90, ≈ 80 MB at q92,
  ≈ 95 MB at q95 (all assets); ≈ 66-84 s at 9 Mbps. A0 for every map is also a
  valid outcome of B.
- E (smaller maps where level 0 is never sampled): first candidates are the two 0.27 m-tiled fabric sets (sofa
  weave, bed linen: 25.6 MB today; ≈ 100 MB of GPU memory at half size, calculated: about 7 % of texture memory,
  4 % of the total). Savings are reported incrementally against the accepted B output. Not a phone fix.
- GPU memory (calculated, at 1512×982 CSS, DPR 1.75): ≈ 1.43 GB textures + ≈ 0.65 GB render targets + ≈ 0.13 GB
  shadow + ≈ 0.15-0.18 GB antialiased canvas framebuffer + 67 MB sky + ≈ 25 MB PMREM ≈ 2.45 GB, plus ≈ 1.07 GB of
  retained decoded bitmaps on the CPU. On 8 GB or integrated-GPU laptops this can show up as freezes or low frame
  rate, not only as crashes.
- **Phone budget**: on a 393×852 phone at the 1.5 DPR cap, composer and post targets total ≈ 110 MB, so A1 saves
  ≈ 35 MB, A3 ≈ 25 MB per mood switch and the E fabric candidates ≈ 100 MB, while textures stay at 1.43 GB plus
  0.13 GB shadow and 67 MB sky. Only A2 (CPU side), D, or a smaller texture tier for phone-sized canvases moves
  the phone's GPU total. If phone-sized canvases never sample level 0 of most 2k maps (E audit per viewport class),
  that tier is an invisible E item; otherwise it is the F "1k tier" trade.
- GitHub Pages limits (as recalled; to confirm): 1 GB published site, 100 GB/month soft bandwidth; at ≈ 152 MB per
  cold visit that is ≈ 650 cold visits a month, and a carried-forward versioned asset directory doubles the published
  asset size for one release.
- On slow links only C (earlier colour) or F shortens the wait substantially beyond B; both are owner decisions.

## Facts (checked against the code and the live site)
- Assets: 122 files, 195.8 MB in `public/assets/ph`, all copied into `dist/`. 93 JPEGs: 54 at q99 (117.6 MB),
  37 at q85 (12.9 MB), 2 at q95 (1.7 MB); 84 are 4:2:0, 2 are 4:4:4, 7 greyscale; 15 non-square, 9 with a side
  not a multiple of 4; 11 carry an ICC profile (10 sRGB, 1 Greyscale D50: the plant pot roughness map).
- Live site: Pages gzips `.hdr`, `.bin`, `.gltf` (4k sky 11.92 MB, 2k sky 3.22 MB, 24 geometry files 4.39 MB of
  which the plant `.bin` is 2.81 MB); JPEGs as-is; `cache-control: max-age=600` on HTML, JS and assets; the HTML
  references Vite-hashed JS and CSS (same hash as local `dist`), asset URLs are stable names; each Pages deploy
  replaces the whole site.
- Boot: geometry (awaited at top level before `boot()` installs its error handler) → `buildScene` → placeholder
  2048×1024 PMREM → first `warmUp([0])`, which allocates the 4096² shadow map (colour + `DEPTH_COMPONENT24`
  depth; ≈ 128 MiB assuming 4 B per depth texel) and renders it → plan drawn under the loader, which then fades
  (`src/ui/story.ts:107-109`). Images stream after geometry; arrivals upload one per `requestIdleCallback` (fallback
  one per 40 ms). When the mood's HDRs arrive, the real PMREM runs and the 4k sky is installed; the sky mesh is
  never culled and samples it even at `uSky = 0`, so its 67 MB upload lands on the next plan frame. The gate opens
  after every image has arrived (one failed request rejects `Promise.all` and the gate never opens, silently;
  `pending` keeps the rejected promise; the only handler is `console.error`, `src/main.ts:476-508`; geometry and HDR
  requests throw on HTTP status via `FileLoader`, but `ImageBitmapLoader` discards status before decode and
  `ImageLoader` reports only an error event) and after a second `warmUp`, which in one synchronous task moves the
  live camera through four poses with every object visible and culling off, drawing to the canvas. Because three
  keys each program on the output colour space of its render target, `compileAsync` (run with the canvas bound)
  compiles only the canvas variants; every scene material's render-target variant, the post shaders, ≈ 0.65 GB of
  targets and any not-yet-uploaded maps are all created synchronously inside that first composer render. Every
  material that would get three's output conversion replaces `colorspace_fragment` itself (the standard materials,
  `src/scene/materials.ts:57`, `src/scene/models.ts:115`, and the line material); the sky, shafts, dust, birds,
  labels and top-view shaders never include it, so nothing relies on three's output conversion. HDR parsing is synchronous on
  the main thread (Node: 59 ms / 223 ms).
- Memory: decoded bitmaps ≈ 1.07 GB RGBA8-equivalent; GPU textures with mips ≈ 1.43 GB; the 4k sky also kept as a
  67 MB CPU array; the composer's MSAA×4 half-float target is cloned for both ping-pong buffers (≈ 509 MB at
  1512×982 CSS, DPR 1.75) although GTAO copies the resolved image into the write buffer, so MSAA beyond the scene
  pass does nothing; GTAO, denoise, normal/depth and bloom targets add ≈ 0.14 GB; PMREM targets leak on mood
  change; the night mood reuses its lighting HDR as the sky. (three invalidates MSAA attachments only on
  OculusBrowser; elsewhere contents persist.)
- Per frame in colour (`uSky > 0.01`): shadow map re-rendered every frame (leaves move; the front door and the
  tree wood, with its wind/reveal depth material, also cast); scene pass; GTAO normal/depth pass + GTAO 16 +
  denoise 16 at full resolution; bloom; finish; DPR capped at 1.75 (1.5 if either viewport side < 700 CSS px);
  rendering every rAF while colour is live. While the plan is stationary, frames are intentionally skipped.
- The colour sweep (`T.scan` 0.216-0.503) shows the roofless interior from above long before the front door.
- `scripts/verify.ts` expects exactly 9 rows; the 14 room captures use `?walk=` without `?t=`; GTAO's denoiser
  uses `Math.random`, called when the pass is constructed.

## Principle
Make the same picture cheaper. Anything that changes the picture or the experience on any device ships only with
the owner's explicit approval of that specific change, shown side by side.

## Phase 0: find out what is slow
### 0a. Today, before any build
1. **Ask the friend now** (no build needed): device, OS, browser, connection, and what they saw: how long until
   the plan, did colour ever appear, did it freeze, was it choppy, did the tab reload or crash. Time-boxed to
   2 days; the `?perf=1` JSON is requested once R0 is live.
2. **The owner opens the live URL on their own iPhone today** (and an Android phone and a laptop if available),
   noting how long until the plan, whether colour ever appears, and whether the tab reloads or crashes. No build is
   needed. These are real-device results and count as evidence immediately (see 0b.4). If the phone never reaches
   colour, D's codec pilot and the per-viewport E audit start at once, and D and the phone texture tier go to the
   owner in parallel with A2, not after A1, A3 and E (see the phone budget above).
3. **Start the B codec pilot and the owner's calibration set** (B5, B6), the visual baseline (0b.2) and the A0
   equivalence check, none of which depend on the diagnosis.
### 0b. Release R0 and baselines
1. **R0 = 186c4b0 + a `?perf=1` overlay** loaded by dynamic import only when the flag is present (no cost
   otherwise), loaded before renderer creation. It records:
   - boot milestones: navigation, geometry in, scene built, plan revealed through the loader fade, first scroll
     response, real PMREM done, gate opened yes/no, first colour frame;
   - **direct timings**, labelled as main-thread submission time: wall time of each `warmUp` call and of each
     `compileAsync`, with the program count (`renderer.info.programs`) after each; the second `warmUp`'s duration is
     a lower bound on the gate freeze;
   - **GPU completion times**: a `gl.fenceSync` after each warm-up render and each upload, polled with
     `clientWaitSync(…, 0)` every frame, recording the time to GPU completion (uploads, mip generation, target
     allocation and draws finish later in the GPU process than their calls return);
   - per request: URL, bytes, duration, and HTTP status where Resource Timing exposes it; failures;
   - the submission time and GPU completion time of each `renderer.initTexture` call in the upload pump
     (`src/main.ts:68`);
   - rAF callback gaps **labelled as submission proxies**; dropped-frame ratio in colour and walking;
   - effective and device DPR, GPU string, context-loss events, memory **as calculated** (labelled; no browser API
     exposes GPU or bitmap memory to the page, and Pages cannot serve the cross-origin-isolation headers Chrome's
     page memory API needs).
   Milestones persist in `localStorage` across reloads. **`?perf=report`** shows the stored milestones and timings
   from the previous visit **without creating the renderer**, so a tab that crashed can still be read on a device
   that would crash again; because `src/main.ts` creates the renderer at module top level, this needs a small entry
   shim that reads the flag and dynamically imports the app. Overhead is checked against untouched 186c4b0 in
   paired local runs.
2. **Visual baseline** from 186c4b0: pinned clock (`?t=`) for all stills including the 14 room views; GTAO noise
   seeded by replacing `Math.random` through Playwright `addInitScript`; all three moods; close-up and grazing poses
   at DPR 1.75 on a 2560-wide viewport and at phone DPR; pose replays with an advancing clock and live shadows at
   identical animation times. Captured twice for each visual metric's noise floor.
3. **Performance baseline** from 186c4b0 (`scripts/perf.ts`): first-batch scope is the owner's Mac and one
   throttled profile, local production build under the Pages subpath with real cache headers; the full matrix
   (50 / 20 / custom 9 Mbps-150 ms; local and live; cold and warm) comes before anything beyond B. Runs are
   **interleaved and paired** (baseline, candidate, baseline, …, ≥ 5 pairs); the statistic compared is the median
   plus p90; a change counts as an improvement when the candidate median beats the baseline median by more than
   the baseline's interquartile range and by at least 5 %. Memory instruments: Chromium renderer and GPU process
   memory via CDP memory-infra; on iPhone, Safari Web Inspector / Xcode Instruments where available, otherwise the
   repeated-cold-start survival test. iPhone cold runs are manual, website data cleared between runs.
4. **The friend opens `?perf=1`** and pastes the JSON (or `?perf=report` after a crash). **If there is no answer
   in 2 days**, the owner runs the same URLs on their own iPhone (and an Android phone if available) and a
   throttled laptop the same day. Results on the owner's real devices count as evidence and can start any item,
   including D or F proposals; results from emulated or throttled profiles alone never start D or F.
5. **During the wait**, the diagnosis-independent owner decisions are put to the owner: B's quality threshold (from
   the calibration set), C (earlier colour), showing load progress before the gate, and the E fabric candidates
   (with side-by-side close-ups).
### 0c. By symptom
- Slow first plan: geometry transfer and decode, `buildScene`, placeholder PMREM, first warm-up including the
  shadow-map allocation and render, loader reveal.
- Freeze at or around the gate: the R0 `warmUp` / `compileAsync` timings and program counts; a compositor trace
  (Chrome Performance "Frames") during **scripted scrolling** (so intentional idle frames do not count) or a
  frame-resolved on-device screen recording; an upload trace; real PMREM and the sky upload attributed to the first
  draw after installation; input-to-visible-scroll latency from a scripted input.
- Low frame rate: per-pass GPU timing (timer queries; pass-toggle timing where missing, e.g. iOS) for shadow,
  scene, GTAO normal pass, GTAO, denoise, bloom, finish; at 60 and 120 Hz; a 2560×1440 CSS, DPR 1.75 profile.
- **Memory A/B for freezes and low frame rate**, before any F option is offered: a debug flag that decodes every
  surface and model map at half size (`createImageBitmap` `resizeWidth`/`resizeHeight`, Safari 17+), no extra asset
  set; if the symptom recovers, the case is routed to the memory list.
- Crash / memory: full memory audit with the 0b.3 instruments, repeated cold starts, mood switches and walks.
- Resolution audit before E; codec pilot for D before D.
### 0d. Report
Ranked causes for the affected device class and numeric targets (device and network specific) for first visible
plan, first scroll response, gate-open time, dropped-frame ratio and peak memory. The owner approves the targets,
any trade between them, when a slower cold gate is acceptable in exchange for D letting a phone complete the story,
and the remaining owner decisions, before anything after B starts.

## Decision rule
| Phase 0 outcome | Triggers |
|---|---|
| Colour never arrives (failed requests) | A6b (A6a already shipped) |
| Slow first plan | largest measured contributor first: A4, A9, preload hints, placeholder PMREM |
| Long wait for colour | (A0, B already shipped) A5, E; C as decided by the owner |
| Freeze at or after the gate | A5, then A1; memory A/B → memory list if it recovers |
| Low frame rate | memory A/B first; then A1, A8, A7; F offered to the owner |
| Crash / memory on desktop | A2, A1, A3, then E, then D (owner told D's download cost) |
| Phone never reaches colour / crashes | A2 in parallel with D and the phone texture tier (per-viewport E audit; F 1k tier if not invisible), both put to the owner at once |
Several outcomes can apply; each triggers its own list.

## The work (each item states its rough line cost in its PR)
Rough line budget, to be confirmed in each PR: R0 overlay + entry shim ≈ 250; `scripts/perf.ts` ≈ 300 (script, not
shipped); A6a ≈ 60; A6b ≈ 200; A10 ≈ 120; A1 ≈ 40; A3 ≈ 15; A5 ≈ 150. Debug-only code is dynamically imported.
### A. Invisible by construction (pixel-identical on every device)
0. **Lossless JPEG optimisation**: `jpegtran -copy icc -optimize` (progressive only if it decodes no slower in the
   browsers). Equivalence is checked through the app's own decode paths in Chrome and Safari: the surface-map
   `ImageBitmapLoader` (flipY, no premultiply, no colour conversion), three's `ImageBitmapLoader` as GLTFLoader
   configures it for model maps (`colorSpaceConversion: 'none'`), and the `ImageLoader` fallback. Any file not
   smaller or not identical keeps its original (e.g. the two marble maps). Same names. `djpeg | cmp` on all 93 files
   proves the decoded coefficients are unchanged; the browser check additionally confirms the ICC-bearing files. Per-asset URLs, sizes and
   decode results are recorded with the baseline.
1. **Composer targets**: an explicit MSAA half-float target for the scene pass only; GTAO / bloom / finish on as
   few plain, depth-less buffers as the chain needs (one: bloom composites onto the buffer the AO pass wrote).
   Saving at 1512×982, DPR 1.75: one MSAA scene target (≈ 255 MB) plus one plain half-float buffer (≈ 36 MB)
   instead of ≈ 509 MB, i.e. ≈ −0.22 GB. The resolve is traced through every pass and recorded on the
   affected phone. Pixel-identical on every device (phones checked with the on-device frame check, A10); any
   difference is an A1 defect.
2. **Release CPU copies** (≈ 1.07 GB): decided from the first-batch memory baseline; only after every live texture
   using the data is initialized; never for data uploaded again (the night sky); any later `needsUpdate` on a
   texture whose bitmap was closed is guarded against. On `webglcontextrestored`, reload the page keeping scroll
   position and mood, with a per-session reload counter: after one restore-reload, show the A6a message instead, so a
   memory-starved phone never reloads in a loop.
3. **Fix the PMREM render-target leak**; stop `pending` retaining loaded HDRs; repeated mood switches tested.
4. **Model geometry**: meshopt only if it beats today's gzip wire size including the decoder's download and run
   time; lossless; triangle order and material names kept; any quantization dequantized before `place()` and
   checked (positions, normals, UVs, bounds, ink edges).
5. **Gate and boot stalls**:
   - First try a **single program variant**: since every scene material applies its own colour conversion, set
     `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` so canvas and render-target variants share one cache
     key; accept only if the pixel baseline is unchanged (the clear colour is the other consumer; the always-drawn
     sky covers it) and no program is created at the first composer render (each scene material then has one
     program instead of two; depth, GTAO, bloom and finish programs exist once either way). If accepted,
     `compileAsync` before the gate covers every scene program.
   - Move the remaining image-independent gate work into the download wait: compile the post shaders, allocate the
     composer and post targets (≈ 0.65 GB at the desktop reference; allocated early only if every device that shows
     the plan today still shows it, otherwise allocated at the gate), compile (and, if the single-variant step was rejected, every scene material's
     render-target variant via `compileAsync` with the scene target bound, restoring the canvas target before the
     next plain plan render), all before the images are in.
   - Warm-up rendering that must wait for images goes to explicit offscreen destinations on **both** paths (plain
     render and composer, whose final pass is set not to render to screen during warm-up); the camera, door,
     visibility, culling, cut plane and ink uniforms are saved before and restored after every slice; warm-up shadow
     renders force a live shadow refresh afterwards; every presented frame shows the visitor's real pose.
   - Uploads and remaining warm-up slices are spread across frames against a measured per-frame budget; HDR parsing
     moves to a worker; the 4k sky is uploaded in row strips if its upload measures as the longest gap. Stated
     floor: one `initTexture` of a 2k map with mip generation cannot be split.
   - Pass criteria: (a) zero new programs and zero texture uploads from gate-open through a full scroll to p = 1
     and walk entry; (b) worst presented-frame gap, measured by compositor trace during scripted scrolling, across
     loading, gate-open and that full scroll; (c) no warm-up flash: in the test harness, the canvas is read back and
     hashed at the end of every rAF during the stationary and scrolling loading intervals and each hash equals the
     live-pose render (no flash is possible today, since the four poses render in one task; this guards the sliced
     warm-up, it does not fix an existing bug); (d) on phones, the A10 frame check unchanged and the R0 GPU completion times for the gate improved.
6. **Recovery**, in two steps:
   - **A6a (first batch, minimal)**: geometry moves inside the handled boot path; a rejected image stage or
     geometry stage shows a visible message with a "reload" action that keeps scroll position and mood, instead of
     a silent gate that never opens. No automatic retries yet (a reload is a full reset, so no attempt ownership is
     needed). Tests: an injected 404 and a 503 serving HTML on each decode path and on geometry each produce the
     message; a slow but healthy 9 Mbps transfer does not.
   - **A6b (only when R0 or later telemetry shows failed requests)**: every asset request
     goes through a status-aware fetch (fetch → blob → the same `createImageBitmap` options or `ImageLoader` via
     object URL, so both decode paths are preserved); timeouts on **stalled progress**, not total time; bounded
     retries for network errors, 5xx and stalls; each attempt is owned (superseded attempts are aborted, late
     results are discarded and disposed, already-successful assets are kept); replaceable stage attempts (geometry,
     image set, mood) instead of retained promises; partial mood failure (one of two HDRs) rolls back exposure and
     switching; a 404 shows the A6a reload message. Tests: 404 on both decode paths, a 503 serving HTML, a stalled attempt
     that completes after a successful retry (must not overwrite it), a slow but healthy 9 Mbps transfer, an
     initial geometry failure, manual retry after exhaustion, partial mood failure.
7. **GTAO's extra geometry pass**: investigate feeding GTAO from the scene pass; ships only if the AO input is
   identical.
8. **Shadow pass**: if it ranks high, keep a cached depth map of truly static casters and each frame copy it and
   draw only the moving casters (foliage, tree wood with its custom depth material, the front door) on top; rebuilt
   on any mood or sun change; compared in motion, door opening and closing, canopy reveal and a mood switch; the
   copy cost is measured on the affected GPU before it counts as a win.
9. **First-paint and request hygiene**: defer the plant's mesh (2.81 of 4.39 MB gzipped geometry) to the image
   stage if pre-gate frames are identical without it (its ink edges come from a stand-in); defer the shadow-map
   allocation and first shadow render out of the first warm-up if pre-gate frames are identical without them;
   preload hints for geometry files; stop requesting maps that no visible mesh samples (audit, e.g. the velvet set
   where a loaded model replaces the code-built body), keeping the source, generator and fallback path. The audit
   runs alongside B.
10. **On-device frame check** (added to the `?perf=1` module together with A1/A5, which are the first items that
   need it): with `?perf=1&p=…&t=…&mood=…`, the module replaces `Math.random` with a seeded generator before the post
   chain is built, reads the frame back at that pinned position, clock and mood, and shows per-tile hashes over a
   grid (so a mismatch says where) plus a differing-pixel count against a stored reference. It counts as a gate only
   after two baseline runs on the same device match each other.

### B. Transport size (lossy; owner approves the threshold; ships as the second release)
1. Only the 54 q99 maps are candidates; q85/q95 sources are never re-compressed. Per map the candidates are the
   A0 file and JPEG re-encodes from libjpeg-turbo, mozjpeg and jpegli (from Poly Haven's PNG source where
   available); the smallest that passes the threshold ships; the A0 file wins whenever nothing smaller passes.
   JPEG only, same names, same loader path and decoders (no WebP: it would need renamed files or content sniffing,
   and three's `EXT_texture_webp` handler bypasses the deferred loader).
2. **Coverage rule**: a re-encoded map ships only if at least one close-up and one grazing capture at the walker's
   minimum distance show that map filling a local region, and that region passes the threshold; otherwise it keeps
   its A0 file. The qualifying capture pose for every one of the 54 maps is listed before the owner picks a
   threshold. A network assertion, run for B, D and E, checks the geometry stage requests no texture payloads.
3. Same loader path and runtime mean-luminance computation as today; the 16×16 mean is part of the visual checks.
4. **Skies**: UltraHDR or half-float EXR only if smaller than today's gzipped wire size and passing the threshold
   at the sun's peak, the PMREM result and the visible sky; 4k kept.
5. **Codec pilot**, started in 0a (parquet diffuse, a fabric normal, a packed ARM map, the grass normal, a
   non-multiple-of-4 map, both golden HDRs): wire bytes vs today's, FLIP and SSIM in rendered captures (whole frame
   and local regions), decode time. Iterations happen outside git; only the final generated set is committed.
6. **Threshold**: during the 2-day wait the owner views a calibration set of the final combined render (same poses
   and animation times, wipe and toggle, stills and motion) at several quality levels and picks the level
   indistinguishable to them; that becomes the automated whole-frame, local-region and motion limit. The owner
   reviews the combined candidate again before release.
7. B does not depend on the diagnosis (no outcome makes 152 MB acceptable). Its release criterion is its own:
   wire bytes and gate-open time at the first-batch profiles, paired against the last accepted build, plus the
   visual gate.

### D. GPU memory (only if a crash or memory problem remains after A and E)
KTX2 / Basis where it measures indistinguishable, accepting its larger download; `KHR_texture_basisu` through the
deferred loader with the geometry-stage assertion; orientation checked separately for surface maps (flipped on
decode today) and model maps (`flipY = false`); means from a manifest generated by the current path; maps whose
size breaks block compression keep JPEG; every transcode target the loader may pick (BC7, BC1/BC3, ASTC, ETC2,
ETC1, PVRTC, RGBA fallback) is validated, or unvalidated targets are routed to the JPEG path.

### E. Resolution audit
Solid-colour mip debug textures at real size and anisotropy, over the scroll path and walk poses down to the
walker's minimum distance, nominate maps whose level 0 is never sampled (first candidates: the 0.27 m-tiled fabric
sets). The audit runs per viewport class (desktop wide, laptop, phone), so a phone-only smaller tier can qualify on
its own. Candidates include Poly Haven's 1k file and a linear-light 2×2 box downsample of the accepted level 0 (the
closest match to the mip the driver generates today). A smaller map ships only if close-up and motion comparisons, including the fabric tint from the 16×16 mean,
pass the owner's threshold.

## Owner decisions
- During the 2-day wait: **B's quality threshold** (also governs E), **C**, **load progress before the gate**,
  **the E fabric candidates**.
- With the 0d report: **performance targets** and allowed trades, **F**, **D's download cost**, **shipped assets**.
- **C. Resolution-tiered gate** (earlier colour on slow links). Changes the experience: low-mip frames differ from
  today's driver-generated mips, possible pop at the swap, full-resolution uploads during colour, possibly a second
  hold. If approved: final state exactly today's level 0 + `generateMipmap`; low-tier frames and the swap compared
  with the baseline at matched poses and times; a pacing criterion while streaming; resize, restored scroll, fast
  forward and reverse scrolling tested; runtime fallback to today's single gate outside the validated viewport range
  and on any failure; real lighting and sky ready before early colour.
- **F. Weak-device options**: 30 Hz shadow updates, half-resolution AO, a one-way dynamic-resolution governor, a
  60 fps cap on 120 Hz displays, a 1k texture tier for low-memory phones. Each shown side by side on the affected
  device; only approved ones are built; defaults stay today's settings.
- **Shipped assets**: the git pack is already ≈ 680 MiB and each committed generation adds roughly 70-90 MB (B, then
  E, then D's larger KTX2 files). Lossy encoders (mozjpeg, jpegli) are not guaranteed to reproduce the owner-approved
  bytes on CI's x86 runners, and B's PNG sources are not in the repo, so the approved bytes are stored, not
  regenerated. Recommended: commit each approved set once with a sha256 manifest (iterations stay outside git).
  Alternative: keep each approved set as a GitHub release asset that CI fetches and checks against the committed
  manifest. CI generation is used only for A0 (jpegtran is deterministic). Either
  way originals move out of `public/` (e.g. `assets-src/ph`) and `fetch-assets.mjs` writes there.

## Release gate (every candidate)
- **Per-change criterion**: each change states its own pass criterion (A6a: the injected-failure tests; A5: its
  four criteria; A1/A2/A3: measured memory; B: wire bytes and gate-open time; and so on), checked against the last
  accepted build and, cumulatively, against 186c4b0, using the 0b.3 statistic. No other metric may regress beyond
  that statistic against the last accepted build unless the owner approved the trade.
- **Symptom-solving release**: must meet the owner-approved 0d targets on the affected device class and network
  profile (real Safari on iPhone where relevant). If the baseline cannot load on a device, that device's target
  includes "loads and completes the story", with repeated successful cold starts, mood switches and walks.
- **Visual**: `npm run verify` passes with all 9 existing checks kept; new checks (geometry-stage assertion,
  failure message, loading-frame hash check, zero-compile-after-gate check, staged loading if C) go into existing
  rows or the expected count is updated. A: within the baseline noise floor on every device tested (phones via the
  A10 frame check). B/D/E: within the owner's threshold, whole frame, local regions and motion. All three moods,
  desktop and phone DPR. Owner side-by-side approval before `main`.
- **Deployment**: from R0 (the first release that changes JS), the Pages workflow carries the previous live HTML's
  JS/CSS forward for one release (a few lines of workflow YAML): before uploading it fetches the live `index.html` and the files it references and
  adds any missing ones to the artifact; if the live site cannot be fetched, the deploy proceeds with a warning
  (today's behaviour), so no deploy depends on it. Assets keep stable names while compatible (A0, B: same names; an
  old tab mixing an A0 and a B map of the same texture is harmless). A release that renames or pairs files (A4, D,
  E) publishes its assets under a new versioned directory (`assets/v<n>/`), and the workflow carries the previous
  versioned directory forward for one release the same way (listed in a small published file list). If an asset
  still returns 404, the page shows the A6 reload message. Tested: a cached old HTML with a fresh navigation, a warm
  visit across two releases, and an already-open tab requesting a mood it never fetched after a deploy; the
  published file list is checked from a clean checkout.
- Fails → re-encode at higher quality or revert; never "close enough".

## Shipping
1. Today: ask the friend; the owner tries the live URL on their own iPhone; start the codec pilot, calibration set,
   visual baseline and A0 equivalence check.
2. R0 (diagnostic build, JS/CSS carry-forward) → the friend's `?perf=1` JSON; owner decisions on B's threshold,
   C, early progress and E fabrics during the wait.
3. First batch, invisible and diagnosis-independent: A0, A3, A6a; A2 decided from the first-batch memory baseline.
4. B, as soon as the threshold is approved.
5. 0c for the symptom (or the owner's own devices), full baseline matrix, 0d report and owner decisions; then the
   decision rule (A1 and A5 after 0c, since they need the affected device to confirm).
Each release goes to `main` (redeploys Pages); the friend re-tests with `?perf=1`; README, ASSETS and PROGRESS
record the measured before/after numbers.
