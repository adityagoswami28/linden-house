import * as THREE from 'three';
import Lenis from 'lenis';
import gsap from 'gsap';
import 'lenis/dist/lenis.css';
import planJson from '../data/plan.json';
import type { Plan, Vec2 } from './plan/types';
import { derive } from './plan/derive';
import { along, dot, scale, sub } from './plan/geom';
import { planHeadingToYaw, planToWorld, worldDirToPlan, worldToPlan } from './plan/axes';
import { topViewFrame } from './plan/svg';
import { allLoaded, geometryManager, MOODS, onImage, onProgress, previewsIn, setAnisotropy, skyLoads, startImages, streams } from './scene/assets';
import { buildScene } from './scene/build';
import { enoughUntil, PLAN_END } from './scene/detail';
import { inkUniforms, PAPER_CSS } from './scene/ink';
import { cloudAt } from './scene/life';
import { loadModels } from './scene/models';
import { applyMood, placeholderEnvironment } from './scene/mood';
import { makePost } from './scene/post';
import { makeShafts } from './scene/shafts';
import { makeStory } from './ui/story';
import { fallbackShown, showFallback } from './ui/fallback';
import { fpsMeter } from './ui/fps';
import { timingReadout } from './ui/timing';
import { beats, clamp01, COLOUR_FROM, makeRig, ss, T, walkFov, type CameraPose } from './rig';
import { WalkController, WALK } from './walk/controller';
import { TIER } from './tier';

// ---------------------------------------------------------------- errors first, so nothing is missed
const errors: string[] = [];
const origError = console.error.bind(console);
console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ')); origError(...a); };
addEventListener('error', (e) => errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

const $ = <E extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<E>(sel)!;
const params = new URLSearchParams(location.search);
const frozenP = params.has('p') ? clamp01(Number(params.get('p'))) : null;
const topView = params.get('view') === 'top';
const walkParam = params.get('walk');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('reduced') === '1';
const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
document.body.classList.toggle('hud-off', params.get('hud') === '0');
document.body.classList.toggle('touch', touch);

const plan = planJson as unknown as Plan;
const d = derive(plan);
const H = d.wallHeight, EYE = plan.meta.eyeHeight;

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('#c');
function makeRenderer() {
  if (params.get('fallback') === '1') return null; // shows the fallback anywhere, for checks
  try { return new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
}
const made = makeRenderer();
if (!made) {
  // no WebGL2: the film instead (ui/fallback.ts), and nothing below runs
  showFallback();
  await new Promise(() => {});
}
const renderer = made!;
renderer.localClippingEnabled = true;
// tone mapping and sRGB encoding happen inside every material (ink.ts), so the canvas and the post
// chain's render targets hold the same display colours
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false; // count every pass of a frame, not only the last
setAnisotropy(renderer.capabilities.getMaxAnisotropy());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(PAPER_CSS, 1);
// images keep no CPU copy after upload (assets.ts freeAfterUpload), so a restored context cannot rebuild them:
// reload instead, at most once per session so a device short of memory never loops. After that (or with
// storage blocked, where a reload could loop) the film takes over (ui/fallback.ts).
const RELOADED = 'gl-restore-reload';
const reloaded = () => { try { return sessionStorage.getItem(RELOADED) === '1'; } catch { return true; } };
function recover() {
  if (!reloaded()) try { sessionStorage.setItem(RELOADED, '1'); location.reload(); return; } catch { /* cannot mark it: no reload */ }
  showFallback(() => { try { sessionStorage.removeItem(RELOADED); } catch { /* blocked */ } location.reload(); });
}
canvas.addEventListener('webglcontextrestored', recover);
// a context that does not come back (some phones never restore it) is treated the same, a moment later
canvas.addEventListener('webglcontextlost', () => setTimeout(() => { if (renderer.getContext().isContextLost()) recover(); }, reloaded() ? 0 : 3000));
/** ?pr=1.25 (a trade for the owner to judge): a lower cap than the tier's (tier.ts), fewer pixels to shade */
const prCap = Number(params.get('pr')) || 0;
const pixelRatio = () => topView ? 1 : Math.min(devicePixelRatio, prCap || TIER.pixelRatio(Math.min(innerWidth, innerHeight) < 700));

// the models' geometry is needed to build the scene (their maps are not), so the loader shows its progress
onProgress(geometryManager, (f) => { $('#loader .bar').style.transform = `scaleX(${f})`; });
const models = topView ? new Map() : await loadModels();
performance.mark('geometry'); // for ?timing=1
// Each image is uploaded on arrival, one per idle moment, so they never pile up into one long upload.
{
  const queue: THREE.Texture[] = [];
  const idle = (cb: () => void) => { if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 400 }); else setTimeout(cb, 40); };
  let busy = false;
  const pump = () => { const t = queue.shift(); if (!t) { busy = false; return; } renderer.initTexture(t); idle(pump); };
  onImage((t) => { queue.push(t); if (!busy) { busy = true; idle(pump); } });
}
const built = buildScene(d, models), { scene } = built;
const shafts = makeShafts(d);
scene.add(...shafts.objects);

const camera = new THREE.PerspectiveCamera(2, innerWidth / innerHeight, 1, 1000);
camera.rotation.order = 'YXZ';
const post = makePost(renderer, scene, camera, built.cutPlane, { aoHalf: params.get('ao') === 'half' });
let moodKey = MOODS[params.get('mood') ?? ''] ? params.get('mood')! : 'golden';
let mood = MOODS[moodKey];
if (!topView) placeholderEnvironment(renderer, built);
const moodReady = topView ? Promise.resolve() : applyMood(renderer, built, mood).then(() => shafts.rebuild(mood.heading, mood.elevation));
// captures and walk links show a finished frame at once, so they wait for everything
const still = frozenP !== null || !!walkParam;
/** the drawing buffer's longer side, which sets how much of each image a pose needs */
const screenSide = () => Math.floor(Math.max(innerWidth, innerHeight) * pixelRatio());
// the geometry is in and the scene built: the images may have the connection now. Full images come in the
// order the story first needs more than their preview.
if (!topView) startImages({ previews: !still, order: (s) => Math.min(2, enoughUntil(s, screenSide(), 256)), fullsAfter: still ? Promise.resolve() : moodReady });
/** every image at full size and the sky: what walking (and every capture) needs */
let allIn = false;
const imagesIn = Promise.all([allLoaded(), moodReady]).then(() => { allIn = true; needsRender = true; });

// ---------------------------------------------------------------- the rig (pure function of p)
const front = d.openings.find((o) => o.spec.entrance)!, intoHall = front.swingNormal!;
const hallOpening = d.openings.find((o) => o.spec.id === 'open_hall_living')!, hallN = d.wallById.get(hallOpening.wallId)!.normal;
// unit normal of the hall-to-living opening, pointing out of the hall
const intoLiving = scale(hallN, dot(sub(hallOpening.centre, d.roomById.get('hall')!.centroid), hallN) > 0 ? 1 : -1);
const outside = along(front.centre, intoHall, -3.2);
// the walk-in: up the path, through the front door and the hall, into the living room
const path = [
  outside, along(front.centre, intoHall, -1.3), along(front.centre, intoHall, 0.55), along([front.centre[0] - 0.05, front.centre[1]], intoHall, 1.45),
  along(hallOpening.centre, intoLiving, -0.25), along(hallOpening.centre, intoLiving, 1.25),
];
const centre: Vec2 = [(d.bounds.minX + d.bounds.maxX) / 2, (d.bounds.minY + d.bounds.maxY) / 2];
const rigFor = (aspect: number) => makeRig({ aspect, eye: EYE, sheet: built.sheet, core: built.core, apartmentCentre: centre, path, doorOutside: outside });
let rig = rigFor(innerWidth / innerHeight);

// ---------------------------------------------------------------- frame update: everything from p
function applyPose(pose: CameraPose) {
  const [x, y, z] = pose.pos, [dx, dy, dz] = pose.dir;
  camera.position.set(...planToWorld(x, y, z));
  camera.up.set(0, 1, 0);
  camera.lookAt(...planToWorld(x + dx, y + dy, z + dz));
  Object.assign(camera, { fov: pose.fov, near: pose.near, far: pose.far });
  camera.updateProjectionMatrix();
}

/** scroll progress p: every beat runs on story time, the same clock as the camera */
function update(p: number) {
  const s = rig.story(p), cam = rig.rawCamera(s);
  applyPose(cam);
  applyBeats(s, cam.pos[2]);
}

let lastDoor = -1;
function applyBeats(s: number, camH: number) {
  const b = beats(s, camH, H);
  inkUniforms.uAnno.value = b.anno;
  inkUniforms.uScan.value = b.scan;
  inkUniforms.uSky.value = b.sky;
  inkUniforms.uGlow.value = reduced ? 0 : b.glow;
  built.cutPlane.constant = b.cut;
  // once the sweep has passed the whole sheet and the annotations are gone, the ink draws nothing: skip it
  const inkGone = b.anno < 1e-3 && b.scan - inkUniforms.uScanW.value > built.sheet.maxX + 0.1;
  for (const o of built.ink) o.visible = !inkGone;
  const ang = built.frontDoor.openAngle * b.door;
  if (Math.abs(ang - lastDoor) > 1e-5) { built.frontDoor.pivot.rotation.y = ang; lastDoor = ang; renderer.shadowMap.needsUpdate = true; }
}

const INDOOR_GAIN = 1.75;
/** the clock stands still in captures (?p, or ?t=seconds) and with reduced motion */
const fixedTime = params.has('t') ? Number(params.get('t')) : frozenP !== null || reduced ? 12 : null;
const houseW = planToWorld(...centre, 0);
const moodFade = { v: 1 };
function render() {
  camera.updateMatrixWorld();
  const su = (built.sky.material as THREE.ShaderMaterial).uniforms, sky = inkUniforms.uSky.value;
  su.uInvVP.value.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld);
  su.uCamPos.value.copy(camera.position);
  // eye adaptation: like a camera walking in from the garden, exposure opens up indoors (a pure function of
  // the camera position, so frozen captures are deterministic)
  const [px, py] = worldToPlan(camera.position.x, camera.position.y, camera.position.z);
  const depth = Math.min(px - d.bounds.minX, d.bounds.maxX - px, py - d.bounds.minY, d.bounds.maxY - py);
  const inside = ss(-0.3, 0.9, depth) * ss(H + 0.6, H - 0.2, camera.position.y);
  inkUniforms.uExposure.value = mood.exposure * (1 + (INDOOR_GAIN - 1) * inside) * moodFade.v;
  // the living layer: wind, water, clouds, dust and grain on one clock
  const t = inkUniforms.uTime.value = fixedTime ?? performance.now() / 1000;
  if (sky > 0.01 && fixedTime === null) renderer.shadowMap.needsUpdate = true; // leaves and their shadows move
  // a passing cloud dims the sun (same cloud field the garden shows)
  built.sun.intensity = mood.sunIntensity * (1 - 0.55 * cloudAt(houseW[0], houseW[2], t));
  // sunbeams: only in colour, a little stronger seen from inside, never above the section cut
  shafts.uniforms.uStrength.value = mood.shafts * sky * moodFade.v * (0.5 + 0.5 * inside);
  shafts.uniforms.uCut.value = built.cutPlane.constant;
  shafts.uniforms.uPx.value = renderer.getPixelRatio() * innerHeight / 900;
  renderer.info.reset();
  if (!post.render()) renderer.render(scene, camera);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h, false);
  post.setSize(w, h, pixelRatio());
  camera.aspect = w / h;
  rig = rigFor(w / h);
  measureScroll();
  needsRender = true;
}

// ---------------------------------------------------------------- scroll state
type Mode = 'scroll' | 'walk' | 'paused' | 'toScroll';
let mode: Mode = 'scroll';
let p = frozenP ?? 0;
let target = p;
let needsRender = true;
let lastP = -1;
const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
/** the scroll length of the whole story (the page may be cut shorter by the colour gate) */
let fullMax = 1;
// Lenis is the one smoothing layer: it eases the page scroll, and p follows the eased scroll directly
const lenis = frozenP === null && !topView && !walkParam ? new Lenis({ lerp: reduced ? 1 : 0.075, wheelMultiplier: 0.85, touchMultiplier: 1.3 }) : null;
lenis?.stop();
function setScroll(y: number) { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); }
// never past the gate, even by the part of a pixel the cut track rounds off
function readScroll() { target = Math.min(gateP(), clamp01(scrollY / fullMax)); }
const story = makeStory(d, { reduced });

// ---------------------------------------------------------------- light moods
const moodButtons = [...document.querySelectorAll<HTMLButtonElement>('#moods button')];
function markMood() {
  for (const b of moodButtons) b.setAttribute('aria-pressed', String(b.dataset.mood === moodKey));
  const on = moodButtons.find((b) => b.dataset.mood === moodKey);
  if (on) gsap.to('#moods .pill', { x: on.offsetLeft, width: on.offsetWidth, duration: reduced ? 0 : 0.6, ease: 'expo.out' });
}
let switching = false;
async function setMood(key: string) {
  if (switching || key === moodKey || !MOODS[key]) return;
  switching = true;
  moodKey = key; markMood();
  // dip the exposure while the new sky loads, swap, then open up again
  const fade = (v: number, duration: number, ease: string) => gsap.to(moodFade, { v, duration: reduced ? 0 : duration, ease, onUpdate: () => { needsRender = true; } });
  await applyMood(renderer, built, MOODS[key], fade(0.02, 0.55, 'power2.in').then());
  mood = MOODS[key];
  shafts.rebuild(mood.heading, mood.elevation);
  needsRender = true;
  await renderer.compileAsync(scene, camera);
  fade(1, 1.4, 'power2.out');
  switching = false;
}
for (const b of moodButtons) b.addEventListener('click', () => setMood(b.dataset.mood!));
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || mode !== 'walk') return;
  const all = Object.keys(MOODS);
  setMood(all[(all.indexOf(moodKey) + 1) % all.length]);
});
requestAnimationFrame(markMood);

// ---------------------------------------------------------------- the colour gate
// The plan needs only geometry, so it is drawn first, and the page ends just before the drawing turns to
// colour until the sky and every image's preview are in. From there the end of the page follows the images:
// it always sits at the last point where every image is held at least as finely as that stretch of the
// story samples it (detail.ts), so the visitor never sees a surface without its texture or softer than it is
// once everything has loaded. Walking needs everything. A small bar shows how far the loads holding the gate are.
const trackEl = $('#track'), gateEl = $('#gate');
/** story time the scroll may reach (1: the whole story) */
let gateAt = PLAN_END;
/** the previews and the sky are in and every program is warm: the gate may follow the images */
let colourReady = false;
const gateP = () => (gateAt >= 1 ? 1 : rig.scroll(gateAt));
function measureScroll() {
  trackEl.style.maxHeight = '';
  fullMax = scrollMax();
  // short of the end, cut the track so the page's scroll length ends at the gate
  if (gateAt < 1) trackEl.style.maxHeight = `${Math.round(gateP() * fullMax + trackEl.offsetHeight - fullMax)}px`;
  lenis?.resize();
}
let opened!: () => void;
/** resolves when the colour story first opens */
const colourOpen = new Promise<void>((r) => (opened = r));
let barAt = 0;
/** move the gate on as far as the images in allow, and show the progress of those it waits for */
function moveGate() {
  const side = screenSide();
  let s = 1;
  if (colourReady) for (const st of streams) s = Math.min(s, enoughUntil(st, side));
  s = colourReady ? Math.max(PLAN_END, s) : PLAN_END;
  if (s !== gateAt) {
    gateAt = s; measureScroll(); needsRender = true;
    barAt = 0; $('#gate .bar').style.transform = 'scaleX(0)';
    if (s > PLAN_END) opened();
  }
  if (!gateEl.classList.contains('show')) return;
  const waits = !colourReady ? [...streams.filter((st) => !st.size && !st.final), ...skyLoads.filter((l) => !l.done)]
    : gateAt < 1 ? streams.filter((st) => enoughUntil(st, side) <= gateAt) : streams.filter((st) => !st.final);
  const f = waits.reduce((a, l) => a + (l.total ? Math.min(1, l.loaded / l.total) : 0), 0) / Math.max(1, waits.length);
  if (f > barAt) { barAt = f; $('#gate .bar').style.transform = `scaleX(${f})`; }
}
addEventListener('scroll', () => { if (mode === 'scroll' && frozenP === null) readScroll(); }, { passive: true });
addEventListener('resize', resize);

// ---------------------------------------------------------------- walking
const walker = new WalkController(d);
if (reduced) walker.speed = WALK.reducedSpeed;
const keys = new Set<string>();
addEventListener('keydown', (e) => { if (mode === 'walk') { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
const stick = { x: 0, y: 0 };
function walkInput() {
  const k = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
  return { forward: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, right: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x };
}
function applyWalkCamera() {
  camera.position.set(...planToWorld(walker.x, walker.y, EYE));
  camera.rotation.set(walker.pitch, planHeadingToYaw(walker.heading), 0, 'YXZ');
  Object.assign(camera, { fov: walkFov(innerWidth / innerHeight), near: 0.05, far: 400 });
  camera.updateProjectionMatrix();
  applyBeats(1, EYE);
}
const walkUI = $('#walkUI'), pauseEl = $('#pause'), walkBtn = $('#walkBtn');
/** the camera's place and view direction in plan terms */
function cameraInPlan() {
  const dir = worldDirToPlan(...camera.getWorldDirection(new THREE.Vector3()).toArray());
  return { pos: [...worldToPlan(...camera.position.toArray()), camera.position.y], dir };
}
/** hand-off: the walker starts from the given pose, or from the exact pose the camera is in now */
function enterWalk(pose?: { x: number; y: number; heading: number; pitch: number }) {
  const { pos, dir } = cameraInPlan();
  pose ??= { x: pos[0], y: pos[1], heading: Math.atan2(dir[1], dir[0]), pitch: Math.asin(Math.max(-1, Math.min(1, dir[2]))) };
  walker.place(pose.x, pose.y, pose.heading, pose.pitch);
  lenis?.stop();
  story.hideAll();
  mode = 'walk';
  document.body.classList.add('locked', 'walking');
  walkUI.hidden = false;
  pauseEl.hidden = true;
  walkBtn.classList.remove('show');
  needsRender = true;
}
function lock() {
  if (touch || !canvas.requestPointerLock) return;
  const plain = () => { try { canvas.requestPointerLock(); } catch { /* stay in walk mode with drag-to-look */ } };
  try { (canvas.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void> | undefined)?.catch?.(plain); } catch { plain(); }
}
function pause() { mode = 'paused'; pauseEl.hidden = false; keys.clear(); $('#resumeBtn').focus(); }
walkBtn.addEventListener('click', () => { enterWalk(); lock(); });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && mode === 'walk') pause(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && mode === 'walk' && touch) pause(); });
$('#pauseBtn').addEventListener('click', pause);
$('#resumeBtn').addEventListener('click', () => { mode = 'walk'; pauseEl.hidden = true; lock(); });
$('#backBtn').addEventListener('click', backToPlan);
canvas.addEventListener('mousemove', (e) => { if (mode === 'walk' && document.pointerLockElement === canvas) walker.look(e.movementX, e.movementY); });
// drag to look (touch, or when pointer lock is unavailable)
let drag: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { if (mode === 'walk' && document.pointerLockElement !== canvas) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) { walker.look((e.clientX - drag.x) * 2.2, (e.clientY - drag.y) * 2.2); drag.x = e.clientX; drag.y = e.clientY; } });
canvas.addEventListener('pointerup', (e) => { if (drag?.id === e.pointerId) drag = null; });
{
  // the touch stick: a dead zone in the middle, full speed at the rim
  const el = $('#stick'), knob = $('#knob');
  let id = -1;
  const set = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const r = el.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.max(1, Math.hypot(x, y)); x /= m; y /= m;
    stick.x = Math.abs(x) < 0.12 ? 0 : x; stick.y = Math.abs(y) < 0.12 ? 0 : y;
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const end = () => { id = -1; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); set(e); });
  el.addEventListener('pointermove', set);
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

// back to the plan: tween to the scroll pose at p = 1, then hand the camera to scroll and run the timeline backwards
let tween: { t: number; pos: THREE.Vector3; q: THREE.Quaternion; fov: number } | null = null;
let autoScroll: { t: number } | null = null;
function backToPlan() {
  story.leaveWalk();
  pauseEl.hidden = true;
  walkUI.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  tween = { t: 0, pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
  mode = 'toScroll';
}

// ---------------------------------------------------------------- HUD
const railItems = [...document.querySelectorAll<HTMLLIElement>('#rail li')];
function updateHUD(p: number) {
  const s = rig.story(p), y = camera.position.y, cut = built.cutPlane.constant;
  $('#intro').style.opacity = String(1 - ss(0.015, 0.07, p));
  $('#hint').style.opacity = String(1 - ss(0.0, 0.03, p));
  const on = Math.max(0, railItems.filter((li) => s >= Number(li.dataset.at)).length - 1); // the items are in story order
  railItems.forEach((li, i) => li.classList.toggle('on', i === on));
  $('#rail .bar b').style.height = `${(p * 100).toFixed(1)}%`;
  $('#readout').textContent = `lens ${camera.fov.toFixed(1)}°  ·  height ${y.toFixed(y < 10 ? 2 : 0)} m  ·  cut ${cut > 50 ? 'none' : `${cut.toFixed(2)} m`}`;
  document.body.classList.toggle('dark-ui', s > 0.373);
  // the gate note shows once the visitor reaches the end of what is loaded
  gateEl.classList.toggle('show', !allIn && mode === 'scroll' && frozenP === null && p >= gateP() - 0.012);
  walkBtn.classList.toggle('show', allIn && mode === 'scroll' && s >= T.walkButton);
  story.update(s, frozenP !== null);
}
/** draw the frame for scroll progress v */
function show(v: number) {
  p = lastP = v;
  update(p); updateHUD(p); render();
  needsRender = false;
}

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();
const lastWalkView = new THREE.Matrix4();
timer.connect(document);
function frame(ts?: number) {
  if (fallbackShown()) return; // the film is up: stop drawing
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  lenis?.raf(ts ?? performance.now());
  if (!allIn || gateAt < 1) moveGate();
  if (mode === 'scroll') {
    if (lenis) p = target;
    else if (frozenP === null) {
      p += (target - p) * (1 - Math.exp(-(reduced ? 30 : 4.5) * dt));
      if (Math.abs(target - p) < 1e-5) p = target;
    }
    if (inkUniforms.uSky.value > 0.01 && fixedTime === null) needsRender = true; // dust, wind and water move
    if (p !== lastP || needsRender) show(p);
  } else if (mode === 'walk') {
    walker.step(dt, walkInput());
    story.walkAt(walker.x, walker.y);
    applyWalkCamera();
    camera.updateMatrixWorld();
    // with the clock stopped (reduced motion) a still camera sees a still picture
    if (fixedTime === null || needsRender || !camera.matrixWorld.equals(lastWalkView)) { render(); lastWalkView.copy(camera.matrixWorld); needsRender = false; }
  } else if (mode === 'toScroll' && tween) {
    tween.t = Math.min(1, tween.t + dt / 1.2);
    const e = ss(0, 1, tween.t);
    applyPose(rig.camera(1));
    camera.position.lerpVectors(tween.pos, camera.position, e);
    camera.quaternion.slerpQuaternions(tween.q, camera.quaternion.clone(), e);
    camera.fov = tween.fov + (camera.fov - tween.fov) * e;
    camera.updateProjectionMatrix();
    render();
    if (tween.t >= 1) {
      tween = null;
      mode = 'scroll';
      document.body.classList.remove('locked', 'walking');
      p = target = 1; lastP = -1;
      lenis?.start();
      setScroll(scrollMax());
      autoScroll = { t: 0 };
    }
  } else if (mode === 'paused' && needsRender) { render(); needsRender = false; } // a light change while paused
  if (autoScroll && mode === 'scroll') {
    autoScroll.t = Math.min(1, autoScroll.t + dt / (reduced ? 0.8 : 4.0));
    target = 1 - ss(0, 1, autoScroll.t);
    setScroll(target * scrollMax());
    if (autoScroll.t >= 1) autoScroll = null;
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- hooks for capture and verify
const state = () => ({
  progress: p, story: rig.story(p), mode, gate: gateP(), loaded: allIn,
  camera: { ...cameraInPlan(), fov: camera.fov, near: camera.near, far: camera.far },
  drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, errors: errors.length, errorMessages: errors.slice(-5),
});

/** ?view=top: only the walls, straight down, north up, at the plan's cut height (the plan-vs-model check) */
function renderTop() {
  const f = topViewFrame(d);
  renderer.setPixelRatio(1);
  renderer.setSize(f.widthPx, f.heightPx, false);
  canvas.style.width = `${f.widthPx}px`; canvas.style.height = `${f.heightPx}px`;
  const ortho = new THREE.OrthographicCamera(f.minX, f.maxX, f.maxY, f.minY, 0.1, 100);
  ortho.position.set(...planToWorld(0, 0, 50));
  ortho.up.set(...planToWorld(0, 1, 0));
  ortho.lookAt(0, 0, 0);
  built.cutPlane.constant = d.cutHeight;
  for (const o of scene.children) o.visible = false;
  for (const m of built.wallMeshes) { m.visible = true; m.material = built.topMaterial; }
  renderer.setClearColor('#ffffff', 1);
  scene.environment = null;
  renderer.render(scene, ortho);
}

let resolveReady!: () => void;
(window as any).__app = {
  ready: new Promise<void>((r) => (resolveReady = r)),
  setProgress(v: number) {
    if (mode !== 'scroll') { mode = 'scroll'; walkUI.hidden = true; }
    show((target = clamp01(v)));
    return state();
  },
  state,
  debug: {
    wallMeshes: () => built.wallMeshes.map((m) => ({ id: m.userData.wallId as string, positions: Array.from(m.geometry.getAttribute('position').array) })),
    /** per piece, the plan-space bounding box [minX, minY, minZ, maxX, maxY, maxZ] of its body and of its accessories */
    furniture: () => {
      const out: Record<string, { main: number[]; acc: number[] }> = {}, none = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const part of built.furnitureParts) {
        const e = (out[part.id] ??= { main: none(), acc: none() }), bb = part.accessory ? e.acc : e.main, a = part.positions;
        for (let i = 0; i < a.length; i += 3) [...worldToPlan(a[i], a[i + 1], a[i + 2]), a[i + 1]].forEach((v, k) => { bb[k] = Math.min(bb[k], v); bb[k + 3] = Math.max(bb[k + 3], v); });
      }
      return out;
    },
    walkStart(x: number, y: number, headingDeg: number, pitchDeg = 0) {
      enterWalk({ x, y, heading: (headingDeg * Math.PI) / 180, pitch: (pitchDeg * Math.PI) / 180 });
      applyWalkCamera(); render();
    },
    walkStep(dt: number, forward: number, right: number) { walker.step(dt, { forward, right }); },
    walkFace(headingDeg: number) { walker.heading = (headingDeg * Math.PI) / 180; },
    walkPose: () => ({ x: walker.x, y: walker.y, clearance: walker.clearance() }),
    /** the live scene objects, for measuring tools (scripts/mip-audit.ts, scripts/frame-cost.ts) */
    internals: () => ({ THREE, scene, camera, renderer, inkUniforms, composer: post.composer }),
  },
};

// ---------------------------------------------------------------- boot
/** compile every program, then draw every object once from a few poses (uploads buffers and whatever
 * textures have arrived, and fills the shadow map), so scrolling never stalls on first use */
async function warmUp(poses: number[]) {
  update(0);
  await renderer.compileAsync(scene, camera);
  const flags: [THREE.Object3D, boolean, boolean][] = [];
  scene.traverse((o) => { flags.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  renderer.shadowMap.needsUpdate = true;
  for (const q of poses) { update(q); render(); }
  for (const [o, v, f] of flags) { o.visible = v; o.frustumCulled = f; }
  lastDoor = -1;
}

async function boot() {
  resize();
  if (topView) {
    renderTop();
    $('#loader').style.display = $('#hud').style.display = 'none';
    return;
  }
  document.body.classList.add('locked');
  if (still) await imagesIn;
  // the plan: one pass uploads every buffer; the colour poses (shadows, lit surfaces) wait for the images
  await warmUp(still ? [0, 0.5, 0.75, 1] : [0]);
  performance.mark('compiled'); // for ?timing=1
  if (still) { colourReady = true; moveGate(); }
  if (walkParam) {
    const [x, y, yaw, pitch = 0] = walkParam.split(',').map(Number); // ?walk=x,y,yaw[,pitch] in plan metres / degrees
    update(1);
    enterWalk({ x, y, heading: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 });
    applyWalkCamera();
    render();
  } else {
    show((target = frozenP ?? 0));
    if (frozenP === null) {
      document.body.classList.remove('locked');
      lenis?.start();
      readScroll(); p = target;
    }
  }
  story.intro(still);
  if (still) $('#loader').style.display = 'none';
  requestAnimationFrame(frame);
  if (!still) {
    // the plan is up; bring the previews and the sky in behind it, upload them, then let the gate follow the images
    await Promise.all([previewsIn, moodReady]);
    await warmUp([0, 0.5, 0.75, 1]);
    needsRender = true;
    colourReady = true;
    await colourOpen;
  }
}
boot().then(resolveReady, (e) => console.error(e));
if (params.get('fps') === '1') fpsMeter(renderer);
if (params.get('timing') === '1') timingReadout(state);
