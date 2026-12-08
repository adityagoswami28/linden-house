import * as THREE from 'three';
import { allLoaded, geometryManager, imageManager, MOODS, onImage, onProgress, setAnisotropy, startImages } from './scene/assets';
import { applyMood, placeholderEnvironment } from './scene/mood';
import { makePost } from './scene/post';
import { loadModels } from './scene/models';
import { makeShafts } from './scene/shafts';
import { cloudAt } from './scene/life';
import Lenis from 'lenis';
import gsap from 'gsap';
import 'lenis/dist/lenis.css';
import { makeStory } from './ui/story';
import planJson from '../data/plan.json';
import type { Plan } from './plan/types';
import { derive } from './plan/derive';
import { planHeadingToYaw, planToWorld, worldDirToPlan, worldToPlan } from './plan/axes';
import { topViewFrame } from './plan/svg';
import { buildScene } from './scene/build';
import { inkUniforms, PAPER_CSS } from './scene/ink';
import { beats, COLOUR_FROM, makeRig, ss, T, type CameraPose } from './rig';
import { WalkController, WALK } from './walk/controller';

// ---------------------------------------------------------------- errors first, so nothing is missed
let errorCount = 0;
const errors: string[] = [];
const origError = console.error.bind(console);
console.error = (...a: unknown[]) => { errorCount++; errors.push(a.map(String).join(' ')); origError(...a); };
window.addEventListener('error', (e) => { errorCount++; errors.push(String(e.message)); });
window.addEventListener('unhandledrejection', (e) => { errorCount++; errors.push(String(e.reason)); });

const params = new URLSearchParams(location.search);
const frozenP = params.has('p') ? Math.min(1, Math.max(0, Number(params.get('p')))) : null;
const topView = params.get('view') === 'top';
const walkParam = params.get('walk');
const hud = params.get('hud') !== '0';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('reduced') === '1';
const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
if (!hud) document.body.classList.add('hud-off');
if (touch) document.body.classList.add('touch');

const plan = planJson as unknown as Plan;
const d = derive(plan);
const H = d.wallHeight;

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// tone mapping and sRGB encoding happen inside every material (ink.ts), so the canvas and the post
// chain's render targets hold the same display colours
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false; // count every pass of a frame, not only the last
setAnisotropy(renderer.capabilities.getMaxAnisotropy());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(PAPER_CSS, 1);
const pixelRatio = () => topView ? 1 : Math.min(devicePixelRatio, Math.min(innerWidth, innerHeight) < 700 ? 1.5 : 1.75);

// the models' geometry is needed to build the scene (their maps are not), so the loader shows its progress
{
  const bar = document.querySelector('#loader .bar') as HTMLElement | null;
  onProgress(geometryManager, (f) => { if (bar) bar.style.transform = `scaleX(${f})`; });
}
const models = topView ? new Map() : await loadModels();
// the geometry is in: the images may have the connection now. Each is uploaded on arrival, one per idle
// moment, so they never pile up into one long upload when the colour stage opens.
{
  const queue: THREE.Texture[] = [];
  const idle = (cb: () => void) => { if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 400 }); else setTimeout(cb, 40); };
  let busy = false;
  const pump = () => { const t = queue.shift(); if (!t) { busy = false; return; } renderer.initTexture(t); idle(pump); };
  onImage((t) => { queue.push(t); if (!busy) { busy = true; idle(pump); } });
  if (!topView) startImages();
}
const built = buildScene(d, models);
const shafts = makeShafts(d);
built.scene.add(shafts.group);
const { scene } = built;

const camera = new THREE.PerspectiveCamera(2, innerWidth / innerHeight, 1, 1000);
camera.rotation.order = 'YXZ';
const post = makePost(renderer, scene, camera, built.cutPlane);
let moodKey = params.get('mood') && MOODS[params.get('mood')!] ? params.get('mood')! : 'golden';
let mood = { ...MOODS[moodKey] };
if (params.has('noshadow')) built.sun.castShadow = false;
if (params.has('sun')) { const [h, e] = params.get('sun')!.split(',').map(Number); mood.heading = h; mood.elevation = e; } // ?sun=heading,elevation (debug)
if (!topView) placeholderEnvironment(renderer, built);
const moodReady = topView ? Promise.resolve() : applyMood(renderer, built, mood).then(() => shafts.rebuild(mood.heading, mood.elevation));

// ---------------------------------------------------------------- the rig (pure function of p)
const front = d.openings.find((o) => o.spec.entrance)!;
const frontWall = d.wallById.get(front.wallId)!;
const intoHall = front.swingNormal!;
const outside: [number, number] = [front.centre[0] - intoHall[0] * 3.2, front.centre[1] - intoHall[1] * 3.2];
const living = d.roomById.get('living')!;
const hallOpening = d.openings.find((o) => o.spec.id === 'open_hall_living')!;
const hallW = d.wallById.get(hallOpening.wallId)!;
void frontWall;
// unit normal of the hall-to-living opening, pointing out of the hall
const hallC = d.roomById.get('hall')!.centroid;
const sgn = (hallOpening.centre[0] - hallC[0]) * hallW.normal[0] + (hallOpening.centre[1] - hallC[1]) * hallW.normal[1] > 0 ? 1 : -1;
const intoLiving: [number, number] = [hallW.normal[0] * sgn, hallW.normal[1] * sgn];
const pathPts: [number, number][] = [
  outside,
  [front.centre[0] - intoHall[0] * 1.3, front.centre[1] - intoHall[1] * 1.3],
  [front.centre[0] + intoHall[0] * 0.55, front.centre[1] + intoHall[1] * 0.55],
  [front.centre[0] - 0.05 + intoHall[0] * 1.45, front.centre[1] + intoHall[1] * 1.45],
  [hallOpening.centre[0] - intoLiving[0] * 0.25, hallOpening.centre[1] - intoLiving[1] * 0.25],
  [hallOpening.centre[0] + intoLiving[0] * 1.25, hallOpening.centre[1] + intoLiving[1] * 1.25],
];
function makeCtx(aspect: number) {
  return {
    aspect, wallHeight: H, eye: plan.meta.eyeHeight,
    sheet: built.sheet, core: built.core,
    apartmentCentre: [(d.bounds.minX + d.bounds.maxX) / 2, (d.bounds.minY + d.bounds.maxY) / 2] as [number, number],
    path: pathPts,
    headingKeys: [[0.477, 90], [0.739, 90], [0.935, 172], [1.0, 175]] as [number, number][],
    pitchKeys: [[0.477, -7], [0.739, -4], [1.0, -7]] as [number, number][],
    doorOutside: outside,
  };
}
let rig = makeRig(makeCtx(innerWidth / innerHeight));
void living;

// ---------------------------------------------------------------- frame update: everything from p
const sunDir = new THREE.Vector3();
const invVP = new THREE.Matrix4();
let lastDoor = -1;
function applyPose(pose: CameraPose) {
  camera.position.set(...planToWorld(pose.pos[0], pose.pos[1], pose.pos[2]));
  const t = planToWorld(pose.pos[0] + pose.dir[0], pose.pos[1] + pose.dir[1], pose.pos[2] + pose.dir[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(t[0], t[1], t[2]);
  camera.fov = pose.fov;
  camera.near = pose.near;
  camera.far = pose.far;
  camera.updateProjectionMatrix();
}

function update(p: number, pose?: CameraPose) {
  const s = rig.story(p); // every beat runs on story time, the same clock as the camera
  const cam = pose ?? rig.rawCamera(s);
  applyPose(cam);
  applyBeats(s, cam.pos[2]);
}

function applyBeats(p: number, camH: number) {
  const b = beats(p, camH, H);
  inkUniforms.uAnno.value = b.anno;
  inkUniforms.uScan.value = b.scan;
  inkUniforms.uSky.value = b.sky;
  inkUniforms.uGlow.value = reduced ? 0 : b.glow;
  built.cutPlane.constant = b.cut;
  // once the sweep has passed the whole sheet and the annotations are gone, the ink lines draw nothing: skip them
  const inkGone = b.anno < 1e-3 && b.scan - inkUniforms.uScanW.value > built.sheet.maxX + 0.1;
  for (const o of [built.lines.plan, built.lines.pencil, built.lines.edges, built.lines.trees, built.labels]) o.visible = !inkGone;
  const ang = built.frontDoor.openAngle * b.door;
  if (Math.abs(ang - lastDoor) > 1e-5) { built.frontDoor.pivot.rotation.y = ang; lastDoor = ang; renderer.shadowMap.needsUpdate = true; }
}

const INDOOR_GAIN = 1.75;
const fixedTime: number | null = params.has('t') ? Number(params.get('t')) : frozenP !== null ? 12 : null;
const houseW = planToWorld((d.bounds.minX + d.bounds.maxX) / 2, (d.bounds.minY + d.bounds.maxY) / 2, 0);
const moodFade = { v: 1 };
let lastRender = 0;
function render() {
  camera.updateMatrixWorld();
  invVP.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld);
  const su = (built.sky.material as THREE.ShaderMaterial).uniforms;
  su.uInvVP.value.copy(invVP);
  su.uCamPos.value.copy(camera.position);
  sunDir.copy(built.sun.position).sub(built.sun.target.position).normalize();
  su.uSunDir.value.copy(sunDir);
  // eye adaptation: like a camera walking in from the garden, exposure opens up indoors (a pure function of
  // the camera position, so frozen captures are deterministic)
  const [px, py] = worldToPlan(camera.position.x, camera.position.y, camera.position.z);
  const depth = Math.min(px - d.bounds.minX, d.bounds.maxX - px, py - d.bounds.minY, d.bounds.maxY - py);
  const inside = ss(-0.3, 0.9, depth) * ss(H + 0.6, H - 0.2, camera.position.y);
  inkUniforms.uExposure.value = mood.exposure * (1 + (INDOOR_GAIN - 1) * inside) * moodFade.v;
  // sunbeams: only in colour, a little stronger seen from inside, never above the section cut
  shafts.uniforms.uStrength.value = mood.shafts * inkUniforms.uSky.value * moodFade.v * (0.5 + 0.5 * inside);
  shafts.uniforms.uTime.value = frozenP !== null ? 12 : performance.now() / 1000;
  // the living layer: wind, water and clouds on one clock (frozen in captures and with reduced motion)
  const t = fixedTime ?? (reduced ? 12 : performance.now() / 1000);
  inkUniforms.uTime.value = t;
  const alive = inkUniforms.uSky.value > 0.01;
  if (alive && fixedTime === null && !reduced) renderer.shadowMap.needsUpdate = true; // leaves and their shadows move
  // a passing cloud dims the sun (same cloud field the garden shows)
  built.sun.intensity = mood.sunIntensity * (1 - 0.55 * cloudAt(houseW[0], houseW[2], t));
  shafts.uniforms.uCut.value = built.cutPlane.constant;
  shafts.dustUniforms.uPx.value = renderer.getPixelRatio() * innerHeight / 900;
  renderer.info.reset();
  const now = performance.now();
  const dt = lastRender ? Math.min(0.1, (now - lastRender) / 1000) : 0;
  lastRender = now;
  if (!post.render(dt)) renderer.render(scene, camera);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h, false);
  post.setSize(w, h, pixelRatio());
  camera.aspect = w / h;
  for (const m of built.lines.materials) (m as any).resolution.set(w, h);
  rig = makeRig(makeCtx(w / h));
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
const story = makeStory(d, { reduced });

// ---------------------------------------------------------------- light moods
const moodButtons = [...document.querySelectorAll<HTMLButtonElement>('#moods button')];
const moodPill = document.querySelector<HTMLElement>('#moods .pill')!;
function markMood() {
  for (const b of moodButtons) b.setAttribute('aria-pressed', String(b.dataset.mood === moodKey));
  const on = moodButtons.find((b) => b.dataset.mood === moodKey);
  if (on) gsap.to(moodPill, { x: on.offsetLeft, width: on.offsetWidth, duration: reduced ? 0 : 0.6, ease: 'expo.out' });
}
let switching = false;
async function setMood(key: string) {
  if (switching || key === moodKey || !MOODS[key]) return;
  switching = true;
  moodKey = key; markMood();
  const next = { ...MOODS[key] };
  // dip the exposure while the new sky loads, swap, then open up again
  const dip = gsap.to(moodFade, { v: 0.02, duration: reduced ? 0 : 0.55, ease: 'power2.in', onUpdate: () => { needsRender = true; } });
  await applyMood(renderer, built, next, dip.then());
  mood = next;
  shafts.rebuild(mood.heading, mood.elevation);
  needsRender = true;
  await renderer.compileAsync(scene, camera);
  gsap.to(moodFade, { v: 1, duration: reduced ? 0 : 1.4, ease: 'power2.out', onUpdate: () => { needsRender = true; } });
  switching = false;
}
for (const b of moodButtons) b.addEventListener('click', () => setMood(b.dataset.mood!));
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || mode !== 'walk') return;
  const keysM = Object.keys(MOODS);
  setMood(keysM[(keysM.indexOf(moodKey) + 1) % keysM.length]);
});
requestAnimationFrame(markMood);
function readScroll() { target = Math.min(1, Math.max(0, scrollY / fullMax)); }

// ---------------------------------------------------------------- the colour gate
// The plan needs only geometry, so it is drawn first. Until every image (surfaces, the models' maps, the sky)
// is in and uploaded, the page ends just before the drawing turns to colour: the visitor can read the plan
// and tip it up, and never sees a surface without its texture. A small bar shows how far the images are.
const trackEl = document.getElementById('track')!;
const gateEl = document.getElementById('gate')!;
const gateBar = gateEl.querySelector<HTMLElement>('.bar')!;
let gated = true;
const gateP = () => rig.scroll(COLOUR_FROM - 0.004);
function measureScroll() {
  trackEl.style.maxHeight = '';
  fullMax = scrollMax();
  if (gated) {
    // cut the track so the page's scroll length ends at the gate
    const extra = fullMax + innerHeight - trackEl.offsetHeight;
    trackEl.style.maxHeight = `${Math.round(gateP() * fullMax + innerHeight - extra)}px`;
  }
  lenis?.resize();
}
function openGate() {
  gated = false;
  measureScroll();
  gateEl.classList.remove('show');
}
onProgress(imageManager, (f) => { gateBar.style.transform = `scaleX(${f})`; });
addEventListener('scroll', () => { if (mode === 'scroll' && frozenP === null) readScroll(); }, { passive: true });
addEventListener('resize', () => resize());

// ---------------------------------------------------------------- walking
const walker = new WalkController(d);
if (reduced) walker.speed = WALK.reducedSpeed;
const keys = new Set<string>();
addEventListener('keydown', (e) => { if (mode === 'walk') { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
const stick = { x: 0, y: 0 };
function walkInput() {
  const k = (c: string[]) => (c.some((x) => keys.has(x)) ? 1 : 0);
  let forward = k(['KeyW', 'ArrowUp']) - k(['KeyS', 'ArrowDown']);
  let right = k(['KeyD', 'ArrowRight']) - k(['KeyA', 'ArrowLeft']);
  forward += -stick.y; right += stick.x;
  return { forward, right };
}
function applyWalkCamera() {
  camera.position.set(...planToWorld(walker.x, walker.y, plan.meta.eyeHeight));
  camera.rotation.set(walker.pitch, planHeadingToYaw(walker.heading), 0, 'YXZ');
  camera.fov = innerWidth / innerHeight < 1 ? 74 : 60;
  camera.near = 0.05; camera.far = 400;
  camera.updateProjectionMatrix();
  applyBeats(1, plan.meta.eyeHeight);
}
const walkUI = document.getElementById('walkUI')!;
const pauseEl = document.getElementById('pause')!;
const walkBtn = document.getElementById('walkBtn') as HTMLButtonElement;
let savedScroll = 0;
function enterWalk(fromPose?: { x: number; y: number; heading: number; pitch: number }) {
  // hand-off: the walker starts from the exact pose the camera is in now
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const pd = worldDirToPlan(dir.x, dir.y, dir.z);
  const [cx, cy] = worldToPlan(camera.position.x, camera.position.y, camera.position.z);
  const pose = fromPose ?? { x: cx, y: cy, heading: Math.atan2(pd[1], pd[0]), pitch: Math.asin(Math.max(-1, Math.min(1, pd[2]))) };
  walker.place(pose.x, pose.y, pose.heading, pose.pitch);
  savedScroll = scrollY;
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
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: true } as any) as unknown as Promise<void> | undefined;
    r?.catch?.(() => { try { canvas.requestPointerLock(); } catch { /* ignore */ } });
  } catch { try { canvas.requestPointerLock(); } catch { /* ignore */ } }
}
walkBtn.addEventListener('click', () => { enterWalk(); lock(); });
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && mode === 'walk') pause();
});
document.addEventListener('pointerlockerror', () => { /* stay in walk mode with drag-to-look */ });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && mode === 'walk' && touch) pause(); });
document.getElementById('pauseBtn')!.addEventListener('click', () => pause());
function pause() { mode = 'paused'; pauseEl.hidden = false; keys.clear(); (document.getElementById('resumeBtn') as HTMLButtonElement).focus(); }
document.getElementById('resumeBtn')!.addEventListener('click', () => { mode = 'walk'; pauseEl.hidden = true; lock(); });
document.getElementById('backBtn')!.addEventListener('click', () => backToPlan());
canvas.addEventListener('mousemove', (e) => { if (mode === 'walk' && document.pointerLockElement === canvas) { walker.look(e.movementX, e.movementY); needsRender = true; } });
// drag to look (touch, or when pointer lock is unavailable)
let drag: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { if (mode === 'walk' && document.pointerLockElement !== canvas) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { walker.look((e.clientX - drag.x) * 2.2, (e.clientY - drag.y) * 2.2); drag.x = e.clientX; drag.y = e.clientY; needsRender = true; } });
canvas.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
{
  const el = document.getElementById('stick')!, knob = document.getElementById('knob')!;
  let id = -1;
  const set = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    stick.x = Math.abs(x) < 0.12 ? 0 : x; stick.y = Math.abs(y) < 0.12 ? 0 : y;
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); set(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  const end = () => { id = -1; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

// back to the plan: tween to the scroll pose at p = 1, then hand the camera to scroll and run the timeline backwards
let tween: { t: number; from: { pos: THREE.Vector3; q: THREE.Quaternion; fov: number } } | null = null;
let autoScroll: { t: number; from: number } | null = null;
function backToPlan() {
  story.leaveWalk();
  pauseEl.hidden = true;
  walkUI.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  tween = { t: 0, from: { pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov } };
  mode = 'toScroll';
}

// ---------------------------------------------------------------- HUD
const introEl = document.getElementById('intro')!, hintEl = document.getElementById('hint')!, readout = document.getElementById('readout')!;
const railItems = [...document.querySelectorAll<HTMLLIElement>('#rail li')];
const railBar = document.querySelector<HTMLElement>('#rail .bar b')!;
function updateHUD(p: number) {
  const s = rig.story(p);
  introEl.style.opacity = String(1 - ss(0.015, 0.07, p));
  hintEl.style.opacity = String(1 - ss(0.0, 0.03, p));
  let on = 0;
  railItems.forEach((li, i) => { if (s >= Number(li.dataset.at)) on = i; });
  railItems.forEach((li, i) => li.classList.toggle('on', i === on));
  railBar.style.height = `${(p * 100).toFixed(1)}%`;
  const b = beats(s, camera.position.y, H);
  const cut = b.cut > 50 ? 'none' : `${b.cut.toFixed(2)} m`;
  readout.textContent = `lens ${camera.fov.toFixed(1)}°  ·  height ${camera.position.y.toFixed(camera.position.y < 10 ? 2 : 0)} m  ·  cut ${cut}`;
  document.body.classList.toggle('dark-ui', s > 0.373);
  // the gate note shows once the visitor reaches the end of what is loaded
  gateEl.classList.toggle('show', gated && mode === 'scroll' && frozenP === null && p >= gateP() - 0.012);
  walkBtn.classList.toggle('show', mode === 'scroll' && s >= T.walkButton);
  story.update(s, frozenP !== null);
}

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();
timer.connect(document);
function frame(ts?: number) {
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  lenis?.raf(ts ?? performance.now());
  if (mode === 'scroll') {
    if (lenis) p = target;
    else if (frozenP === null) {
      const lambda = reduced ? 30 : 4.5;
      p += (target - p) * (1 - Math.exp(-lambda * dt));
      if (Math.abs(target - p) < 1e-5) p = target;
    }
    if ((shafts.uniforms.uStrength.value > 1e-3 || inkUniforms.uSky.value > 0.01) && !reduced && fixedTime === null) needsRender = true; // dust, wind and water move
    if (p !== lastP || needsRender) {
      update(p);
      updateHUD(p);
      render();
      lastP = p; needsRender = false;
    }
  } else if (mode === 'walk') {
    walker.step(dt, walkInput());
    story.walkAt(walker.x, walker.y);
    applyWalkCamera();
    render();
  } else if (mode === 'toScroll' && tween) {
    tween.t = Math.min(1, tween.t + dt / 1.2);
    const e = ss(0, 1, tween.t);
    const pose = rig.camera(1);
    applyPose(pose);
    const toPos = camera.position.clone(), toQ = camera.quaternion.clone(), toFov = camera.fov;
    camera.position.lerpVectors(tween.from.pos, toPos, e);
    camera.quaternion.slerpQuaternions(tween.from.q, toQ, e);
    camera.fov = tween.from.fov + (toFov - tween.from.fov) * e;
    camera.updateProjectionMatrix();
    render();
    if (tween.t >= 1) {
      tween = null;
      mode = 'scroll';
      document.body.classList.remove('locked', 'walking');
      p = 1; target = 1; lastP = -1;
      lenis?.start();
      setScroll(scrollMax());
      autoScroll = { t: 0, from: 1 };
    }
  } else if (mode === 'paused') {
    if (needsRender) { render(); needsRender = false; } // a light change while paused
  }
  if (autoScroll && mode === 'scroll') {
    autoScroll.t = Math.min(1, autoScroll.t + dt / (reduced ? 0.8 : 4.0));
    const v = 1 - ss(0, 1, autoScroll.t);
    setScroll(v * scrollMax());
    target = v;
    if (autoScroll.t >= 1) autoScroll = null;
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- debug hooks for capture and verify
const info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
function state() {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const [x, y] = worldToPlan(camera.position.x, camera.position.y, camera.position.z);
  return {
    progress: p, story: rig.story(p), mode,
    camera: { pos: [x, y, camera.position.y], dir: worldDirToPlan(dir.x, dir.y, dir.z), fov: camera.fov, near: camera.near, far: camera.far },
    drawCalls: info().calls, triangles: info().triangles, errors: errorCount, errorMessages: errors.slice(-5),
  };
}

function renderTop() {
  const f = topViewFrame(d);
  renderer.setPixelRatio(1);
  renderer.setSize(f.widthPx, f.heightPx, false);
  canvas.style.width = `${f.widthPx}px`; canvas.style.height = `${f.heightPx}px`;
  const ortho = new THREE.OrthographicCamera(f.minX, f.maxX, f.maxY, f.minY, 0.1, 100);
  // straight down, north up on screen
  ortho.position.set(...planToWorld(0, 0, 50));
  ortho.up.set(...planToWorld(0, 1, 0));
  ortho.lookAt(...planToWorld(0, 0, 0));
  ortho.updateProjectionMatrix();
  built.cutPlane.constant = d.cutHeight;
  const vis = new Map<THREE.Object3D, boolean>();
  scene.traverse((o) => vis.set(o, o.visible));
  scene.traverse((o) => { if (o !== scene) o.visible = false; });
  for (const m of built.wallMeshes) { m.visible = true; m.material = built.topMaterial; let q = m.parent; while (q) { q.visible = true; q = q.parent; } }
  renderer.setClearColor('#ffffff', 1);
  scene.environment = null;
  renderer.render(scene, ortho);
  void vis;
}

let resolveReady!: () => void;
const ready = new Promise<void>((r) => (resolveReady = r));
(window as any).__app = {
  ready,
  setProgress(v: number) {
    if (mode !== 'scroll') { mode = 'scroll'; walkUI.hidden = true; }
    p = target = Math.min(1, Math.max(0, v));
    update(p); updateHUD(p); render(); lastP = p;
    return state();
  },
  state,
  plan: () => plan,
  debug: {
    /** visible drawables, by kind, for draw-call budgeting */
    drawables: () => { const out: Record<string, number> = {}; scene.traverse((o) => { if (!(o as any).isMesh && !(o as any).isLine && !(o as any).isPoints) return; let v = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) v = v && q.visible; if (!v) return; const k = `${o.type}${o.castShadow ? ':cast' : ''}${o.userData.noAO ? ':noAO' : ''}`; out[k] = (out[k] ?? 0) + 1; }); return out; },
    wallMeshes: () => built.wallMeshes.map((m) => ({ id: m.userData.wallId as string, positions: Array.from((m.geometry.getAttribute('position').array as Float32Array)) })),
    furniture: () => {
      const out: Record<string, { main: number[]; acc: number[] }> = {};
      for (const part of built.furnitureParts) {
        const e = (out[part.id] ??= { main: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], acc: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
        const bb = part.accessory ? e.acc : e.main;
        const a = part.positions;
        for (let i = 0; i < a.length; i += 3) {
          const [x, y] = worldToPlan(a[i], a[i + 1], a[i + 2]);
          const hgt = a[i + 1];
          bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], y); bb[2] = Math.min(bb[2], hgt);
          bb[3] = Math.max(bb[3], x); bb[4] = Math.max(bb[4], y); bb[5] = Math.max(bb[5], hgt);
        }
      }
      return out;
    },
    walkStart(x: number, y: number, headingDeg: number) {
      enterWalk({ x, y, heading: (headingDeg * Math.PI) / 180, pitch: 0 });
      applyWalkCamera(); render();
      return { x: walker.x, y: walker.y };
    },
    walkStep(dt: number, forward: number, right: number, turn = 0) { walker.step(dt, { forward, right, turn }); return { x: walker.x, y: walker.y, heading: walker.heading }; },
    walkFace(headingDeg: number) { walker.heading = (headingDeg * Math.PI) / 180; },
    walkPose: () => ({ x: walker.x, y: walker.y, heading: walker.heading, pitch: walker.pitch, clearance: walker.clearance() }),
    walkRender() { applyWalkCamera(); render(); return state(); },
    enterWalkFromCamera() { enterWalk(); applyWalkCamera(); render(); return { x: walker.x, y: walker.y, heading: walker.heading, pitch: walker.pitch }; },
    radius: WALK.radius,
    info,
    /** compiled shader programs (stays flat when the real sky replaces the stand-in) */
    programs: () => renderer.info.programs?.length ?? 0,
    /** true once every image is in and the whole story is open */
    imagesIn: () => !gated,
    /** meshes whose material samples textures but whose geometry has no UVs (renders NaN/black) */
    missingUV: () => { const out: string[] = []; scene.traverse((o) => { const m = o as THREE.Mesh; const mat = m.material as THREE.MeshStandardMaterial; if (m.isMesh && mat && (mat.map || mat.normalMap) && !m.geometry.getAttribute('uv')) out.push(m.name || mat.name || m.uuid); }); return out; },
    errors: () => errors.slice(),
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
    document.getElementById('loader')!.style.display = 'none';
    document.getElementById('hud')!.style.display = 'none';
    resolveReady();
    return;
  }
  document.body.classList.add('locked');
  // everything requested so far: surface sets (buildScene), the models' maps (loadModels), the sky (applyMood)
  const imagesIn = Promise.all([allLoaded(), moodReady]);
  // captures and walk links show a finished frame at once, so they wait for everything
  const still = frozenP !== null || !!walkParam;
  if (still) await imagesIn;
  // the plan: one pass uploads every buffer; the colour poses (shadows, lit surfaces) wait for the images
  await warmUp(still ? [0, 0.5, 0.75, 1] : [0]);
  if (still) openGate();
  if (walkParam) {
    const [x, y, yaw, pitch = 0] = walkParam.split(',').map(Number); // ?walk=x,y,yaw[,pitch] in plan metres / degrees
    update(1);
    enterWalk({ x, y, heading: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 });
    applyWalkCamera();
    render();
  } else {
    p = frozenP ?? 0; target = p;
    update(p); updateHUD(p); render(); lastP = p;
    if (frozenP === null) {
      document.body.classList.remove('locked');
      lenis?.start();
      readScroll(); p = target;
    }
  }
  story.intro(still);
  if (still) document.getElementById('loader')!.style.display = 'none';
  requestAnimationFrame(frame);
  if (!still) {
    // the plan is up; finish the images behind it, upload them, then open the rest of the story
    await imagesIn;
    await warmUp([0, 0.5, 0.75, 1]);
    needsRender = true;
    openGate();
  }
  resolveReady();
}
boot().catch((e) => { console.error(e); });
