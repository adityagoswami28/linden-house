// Builds the whole scene from the derived plan. Nothing is placed by eye: every position comes
// from data/plan.json through derive().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { Derived, DerivedOpening, DerivedWall } from '../plan/derive';
import { cutWallPolygons, doorSwingPolygon, wallPieces } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, cross, dist, distToPolygonBoundary, dot, leftOf, norm, pointInPolygon, rotate, scale, sub } from '../plan/geom';
import { planToWorld } from '../plan/axes';
import { flat, planBox, planUV1, prism } from './prism';
import { DISPLAY_GLSL, inkLineMaterial, inkUniforms, INK_CSS, LINE_GROUP } from './ink';
import { LineSet, PenSchedule, handDraw, type P3 } from './lines';
import { buildLabels, type Label } from './labels';
import { buildFurniture, mergeSimple, type MatKey } from './furniture';
import { buildBirds, buildLife, buildPool } from './life';
import { backdropTexture, rugTexture, std, worldUV } from './materials';
import { pbr } from './assets';
import { ACCESSORY_MODELS, FURNITURE_MODELS, inkModelMaterial, mergeByMaterial, placeAccessory, placeModel, type Models } from './models';

export const PEN = new PenSchedule({
  walls_ext: [0.01, 0.27],
  walls_int: [0.27, 0.38],
  doors: [0.38, 0.47],
  windows: [0.47, 0.55],
  furniture: [0.55, 0.8],
  dims: [0.8, 0.91],
  labels: [0.88, 1.0],
});

const W3 = (p: Vec2, h: number): P3 => planToWorld(p[0], p[1], h);

export interface BuiltScene {
  scene: THREE.Scene;
  cutPlane: THREE.Plane;
  wallMeshes: THREE.Mesh[];
  furnitureGroups: { id: string; meshes: THREE.Mesh[] }[];
  frontDoor: { pivot: THREE.Object3D; openAngle: number };
  sun: THREE.DirectionalLight;
  lines: { plan: THREE.Object3D; pencil: THREE.Object3D; edges: THREE.Object3D; trees: THREE.Object3D; materials: THREE.Material[] };
  labels: THREE.Mesh;
  sky: THREE.Mesh;
  outdoor: THREE.Object3D;
  ceilings: THREE.Object3D;
  sheet: { minX: number; minY: number; maxX: number; maxY: number };
  core: { minX: number; minY: number; maxX: number; maxY: number };
  topMaterial: THREE.ShaderMaterial;
  /** furniture part bounding data for the built-scene check */
  furnitureParts: { id: string; accessory: boolean; positions: Float32Array }[];
  /** the lights a sky mood turns up and down, each with its base intensity */
  lights: {
    hemi: THREE.HemisphereLight;
    windows: { light: THREE.RectAreaLight; base: number }[];
    lamps: { light: THREE.PointLight; base: number }[];
    panels: { light: THREE.RectAreaLight; base: number }[];
    shade: THREE.MeshStandardMaterial;
  };
}

// ---------------------------------------------------------------- union boundary of polygons
type Edge = { a: Vec2; b: Vec2; owner: number };
export function unionBoundary(polys: { poly: Vec2[]; owner: number }[]): Edge[] {
  const key = (p: Vec2) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const map = new Map<string, Edge[]>();
  const all: Edge[] = [];
  for (const { poly, owner } of polys) {
    for (let i = 0; i < poly.length; i++) {
      const e = { a: poly[i], b: poly[(i + 1) % poly.length], owner };
      if (dist(e.a, e.b) < 1e-6) continue;
      all.push(e);
      const k = `${key(e.a)}>${key(e.b)}`;
      const l = map.get(k) ?? []; l.push(e); map.set(k, l);
    }
  }
  return all.filter((e) => !map.has(`${key(e.b)}>${key(e.a)}`));
}

function wallAlong(w: DerivedWall, p: Vec2) { return Math.min(1, Math.max(0, dot(sub(p, w.a), w.dir) / w.length)); }

// ---------------------------------------------------------------- materials
function makeMaterials(clip: THREE.Plane[]) {
  // Poly Haven CC0 sets (public/assets/ph); sizes are the scans' real-world sizes in metres
  const T = {
    parquet: pbr('herringbone_parquet', '2k', 3.4),
    plaster: pbr('painted_plaster_wall', '2k', 2.0),
    metro: pbr('long_white_tiles', '2k', 1.27),
    terrazzo: pbr('terrazzo_tiles', '2k', 2.0),
    marble: pbr('marble_01', '2k', 1.5),
    weave: pbr('poly_wool_herringbone', '2k', 0.27),
    velvet: pbr('velour_velvet', '1k', 0.3),
    linen: pbr('rough_linen', '2k', 0.27),
    waffle: pbr('waffle_pique_cotton', '1k', 0.28),
    fleece: pbr('knitted_fleece', '1k', 0.27),
    oakV: pbr('oak_veneer_01', '2k', 1.83),
    walnutV: pbr('walnut_veneer', '1k', 1.8),
    grass: pbr('leafy_grass', '2k', 2.6),
    patio: pbr('patio_tiles', '2k', 2.15),
    bark: pbr('bark_willow', '1k', 1.0),
  };
  const base = { clip };
  const furniture: Record<MatKey, THREE.MeshStandardMaterial> = {
    sofa: std({ ...base, pbr: T.weave, recolour: true, color: '#9aa893', roughness: 1, sheen: 1, sheenRoughness: 0.55, sheenColor: '#e8efe2', normalScale: 1.2 }),
    armchair: std({ ...base, pbr: T.velvet, recolour: true, color: '#b8643e', roughness: 1, sheen: 1, sheenRoughness: 0.35, sheenColor: '#f3b48c' }),
    cushion: std({ ...base, pbr: T.velvet, recolour: true, color: '#c99a55', roughness: 1, sheen: 1, sheenRoughness: 0.4, sheenColor: '#f6d9a8' }),
    oak: std({ ...base, pbr: T.oakV, roughness: 0.75, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
    walnut: std({ ...base, pbr: T.walnutV, roughness: 0.7, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    white: std({ ...base, color: '#f1eee8', roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
    sage: std({ ...base, color: '#8d9c84', roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    stone: std({ ...base, pbr: T.marble, roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    black: std({ ...base, color: '#262422', roughness: 0.45, metalness: 0.5 }),
    steel: std({ ...base, color: '#c9c8c4', roughness: 0.22, metalness: 1.0 }),
    brass: std({ ...base, color: '#b8924f', roughness: 0.28, metalness: 1.0 }),
    ceramic: std({ ...base, color: '#f7f5f0', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 }),
    linen: std({ ...base, pbr: T.linen, recolour: true, color: '#efe9dd', roughness: 1, sheen: 0.8, sheenRoughness: 0.6, sheenColor: '#ffffff' }),
    duvet: std({ ...base, pbr: T.waffle, recolour: true, color: '#e6ddcc', roughness: 1, sheen: 0.8, sheenRoughness: 0.6, sheenColor: '#ffffff' }),
    throw: std({ ...base, pbr: T.fleece, recolour: true, color: '#a65838', roughness: 1, sheen: 1, sheenRoughness: 0.5, sheenColor: '#f0a07a', normalScale: 1.4 }),
    leaf: std({ ...base, color: '#4c6a38', roughness: 0.6, sheen: 0.4, sheenColor: '#b9d79a', sheenRoughness: 0.4 }),
    pot: std({ ...base, color: '#b4694b', roughness: 0.75 }),
    shade: std({ ...base, color: '#f4e9d4', roughness: 0.9, emissive: '#ffcf8a', emissiveIntensity: 0.55 }),
    books: std({ ...base, color: '#ffffff', roughness: 0.7 }),
    rug: std({ ...base, map: rugTexture(), roughness: 1, sheen: 0.7, sheenRoughness: 0.8, sheenColor: '#fff3e0' }),
    mirror: std({ ...base, color: '#dfe6e8', roughness: 0.02, metalness: 1 }),
    glass: std({ ...base, color: '#dbeaee', roughness: 0.03, transparent: true, opacity: 0.1, envMapIntensity: 1.2 }),
  };
  furniture.glass.depthWrite = false;
  furniture.books.vertexColors = true;
  const oakFloor = std({ ...base, pbr: T.parquet, noTexAO: true, roughness: 0.9, clearcoat: 0.3, clearcoatRoughness: 0.34 });
  const tileFloor = std({ ...base, pbr: T.terrazzo, noTexAO: true, roughness: 0.8, clearcoat: 0.5, clearcoatRoughness: 0.12 });
  const wallTile = std({ ...base, pbr: T.metro, roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.05 });
  const wall = std({ clip, pbr: T.plaster, recolour: true, color: '#f1ede6', roughness: 1, normalScale: 0.6, side: THREE.DoubleSide, poche: true, penWall: true, wallAO: true });
  wall.shadowSide = THREE.BackSide;
  const ceiling = std({ clip, color: '#f6f3ee', roughness: 0.95, wallAO: false });
  ceiling.shadowSide = THREE.DoubleSide;
  const trim = std({ clip, color: '#f4f1ec', roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  const frame = std({ clip, color: '#2b2a28', roughness: 0.5, metalness: 0.3 });
  const doorLeaf = std({ clip, pbr: T.oakV, roughness: 0.75, clearcoat: 0.25, clearcoatRoughness: 0.35 });
  const frontDoorLeaf = std({ clip, color: '#2f4b46', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const glass = std({ clip, color: '#cfe3ea', roughness: 0.02, transparent: true, opacity: 0.12, envMapIntensity: 1.6, polygonOffset: false });
  glass.depthWrite = false;
  const grass = std({ pbr: T.grass, recolour: true, color: '#7d9a4e', roughness: 1, outdoor: true, plain: true, polygonOffset: false });
  const paving = std({ pbr: T.patio, roughness: 1, outdoor: true, plain: true });
  const bark = std({ pbr: T.bark, roughness: 1, outdoor: true, plain: true });
  const foliage = std({ color: '#5d7a42', roughness: 0.75, outdoor: true, plain: true, sheen: 0.5, sheenColor: '#cfe3a0', sheenRoughness: 0.5 });
  const foliage2 = std({ color: '#7a8f4c', roughness: 0.75, outdoor: true, plain: true, sheen: 0.5, sheenColor: '#dfeaa8', sheenRoughness: 0.5 });
  const hedge = std({ color: '#4f6a3b', roughness: 0.85, outdoor: true, plain: true, sheen: 0.4, sheenColor: '#b9d08e', sheenRoughness: 0.6 });
  return { furniture, oakFloor, tileFloor, wallTile, wall, ceiling, trim, frame, doorLeaf, frontDoorLeaf, glass, grass, paving, bark, foliage, foliage2, hedge, barkPBR: T.bark };
}

/** displace a closed shape by smooth 3D value noise along a rounded-box normal (hedges, tree crowns).
 * Works on welded vertices so the surface stays closed, then returns smooth-shaded, non-indexed. */
function lumpy(src: THREE.BufferGeometry, amp: number, freq: number): THREE.BufferGeometry {
  const s0 = src.clone(); s0.deleteAttribute('uv'); s0.deleteAttribute('normal');
  const g = mergeVertices(s0, 1e-4);
  const p = g.getAttribute('position');
  g.computeBoundingBox();
  const bb = g.boundingBox!, half = new THREE.Vector3(), c = new THREE.Vector3();
  bb.getSize(half).multiplyScalar(0.5); bb.getCenter(c);
  const r = Math.min(half.x, half.y, half.z) * 0.999;
  const inner = new THREE.Box3(c.clone().sub(half).addScalar(r), c.clone().add(half).subScalar(r));
  const h = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const sm = (t: number) => t * t * (3 - 2 * t);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  const noise = (x: number, y: number, z: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
    return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), xf), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
      L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf);
  };
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    const dir = v.clone().sub(inner.clampPoint(v, q));
    if (dir.lengthSq() < 1e-12) dir.set(0, 1, 0); else dir.normalize();
    const n = noise(v.x * freq, v.y * freq, v.z * freq) * 0.7 + noise(v.x * freq * 2.3 + 5, v.y * freq * 2.3, v.z * freq * 2.3) * 0.3;
    v.addScaledVector(dir, (n - 0.5) * 2 * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// ---------------------------------------------------------------- sky
function makeSky() {
  // the visible sky is the same HDRI that lights the scene, sampled with the same rotation, then tone mapped
  // like every other material; below the horizon it fades to a warm hazy ground. uSky blends it in from paper.
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uInvVP: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
      uSkyMap: { value: null as THREE.Texture | null }, uSkyRot: { value: new THREE.Matrix3() }, uSkyExposure: { value: 1 },
      ...inkUniforms,
    },
    vertexShader: /* glsl */ `varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${DISPLAY_GLSL}
      uniform mat4 uInvVP; uniform vec3 uCamPos; uniform vec3 uSunDir; uniform float uSky; uniform vec3 uPaper;
      uniform sampler2D uSkyMap; uniform mat3 uSkyRot; uniform float uSkyExposure;
      varying vec2 vNdc;
      void main(){
        vec4 w = uInvVP * vec4(vNdc, 1.0, 1.0); vec3 d = normalize(w.xyz / w.w - uCamPos);
        vec3 r = uSkyRot * vec3(d.x, max(d.y, 0.004), d.z);
        r = normalize(r);
        vec2 uv = vec2(atan(r.z, r.x) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 hdr = texture2D(uSkyMap, uv).rgb * uSkyExposure;
        // haze toward the horizon so the garden edge melts into the sky
        vec3 haze = texture2D(uSkyMap, vec2(uv.x, 0.505)).rgb * uSkyExposure;
        hdr = mix(haze, hdr, smoothstep(0.0, 0.12, d.y));
        vec3 ground = mix(haze * vec3(0.30, 0.36, 0.22), haze * 0.8, exp(d.y * 40.0));
        hdr = mix(hdr, ground, smoothstep(0.0, -0.06, d.y));
        vec3 c = inkSRGB(inkACES(hdr));
        gl_FragColor = vec4(mix(uPaper, c, uSky), 1.0);
      }`,
    depthWrite: false,
    depthTest: false,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = -1000;
  m.userData.noAO = true;
  return m;
}

// ---------------------------------------------------------------- floor AO map (soft contact shading)
function floorAO(d: Derived) {
  const b = d.bounds, PX = 100;
  const c = document.createElement('canvas');
  c.width = Math.ceil(b.w * PX); c.height = Math.ceil(b.h * PX);
  const g = c.getContext('2d')!;
  const tp = (p: Vec2): [number, number] => [(p[0] - b.minX) * PX, (b.maxY - p[1]) * PX];
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  const poly = (pts: Vec2[], fill: string, blur: number, grow = 0) => {
    g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = fill; g.strokeStyle = fill; g.lineWidth = grow * 2;
    g.beginPath(); pts.forEach((p, i) => { const [x, y] = tp(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); if (grow) g.stroke(); g.restore();
  };
  // wall contact: darken a band along every wall outline
  for (const w of d.walls) poly(w.outline, 'rgba(60,50,40,0.55)', 9, 4);
  for (const f of d.furniture) {
    if (f.spec.flat) continue;
    const h = f.spec.size[2];
    const raised = ['sofa', 'armchair', 'bed', 'wardrobe', 'counter', 'fridge', 'bookcase', 'bathtub', 'toilet', 'plant', 'dresser', 'island', 'shower'].includes(f.spec.type);
    poly(f.footprint, raised ? 'rgba(40,32,25,0.75)' : 'rgba(40,32,25,0.35)', raised ? 7 : 12, raised ? 3 : 6);
    void h;
  }
  const t = new THREE.CanvasTexture(c);
  t.channel = 1;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------------------------------------------------------- the builder
export function buildScene(d: Derived, models: Models = new Map()): BuiltScene {
  RectAreaLightUniformsLib.init();
  const H = d.wallHeight;
  const scene = new THREE.Scene();
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), d.cutHeight);
  const clip = [cutPlane];
  const M = makeMaterials(clip);
  const aoMap = floorAO(d);
  M.oakFloor.aoMap = aoMap; M.oakFloor.aoMapIntensity = 1;
  M.tileFloor.aoMap = aoMap; M.tileFloor.aoMapIntensity = 1;

  const lineMat = inkLineMaterial({ linewidth: 1, clip });
  const pencilMat = inkLineMaterial({ linewidth: 1, color: '#77736b' });
  const edgeMat = inkLineMaterial({ linewidth: 1, clip });
  const treeMat = inkLineMaterial({ linewidth: 1, color: '#77736b' }); // canopies sit behind the architecture
  const planLines = new LineSet();
  const pencil = new LineSet();
  const edges = new LineSet();
  const treeLines = new LineSet();
  const labels: Label[] = [];

  // ---- wall pen windows: exterior walls in plan order, then interior, proportional to length
  const wallPen = new Map<string, [number, number]>();
  for (const [phase, kind] of [['walls_ext', 'exterior'], ['walls_int', 'interior']] as const) {
    const ws = d.walls.filter((w) => w.spec.kind === kind);
    const total = ws.reduce((s, w) => s + w.length, 0);
    const [t0, t1] = PEN.window(phase);
    let acc = 0;
    for (const w of ws) { wallPen.set(w.spec.id, [t0 + (acc / total) * (t1 - t0), t0 + ((acc + w.length) / total) * (t1 - t0)]); acc += w.length; }
  }
  const penAt = (w: DerivedWall, p: Vec2) => { const [a, b] = wallPen.get(w.spec.id)!; return a + wallAlong(w, p) * (b - a); };

  // ---- walls: one mesh per wall, merged pieces, with pen attributes for the poché
  const wallMeshes: THREE.Mesh[] = [];
  for (const w of d.walls) {
    const geos = wallPieces(d, w).map((pc) => prism(pc.polygon, pc.bottom, pc.top));
    const g = mergeSimple(geos);
    const n = g.getAttribute('position').count;
    const pen = new Float32Array(n * 2), axis = new Float32Array(n * 4);
    const [pa, pb] = wallPen.get(w.spec.id)!;
    for (let i = 0; i < n; i++) {
      pen[i * 2] = pa; pen[i * 2 + 1] = pb;
      axis.set([w.a[0], w.a[1], w.dir[0] / w.length, w.dir[1] / w.length], i * 4);
    }
    g.setAttribute('aPen', new THREE.BufferAttribute(pen, 2));
    g.setAttribute('aAxis', new THREE.BufferAttribute(axis, 4));
    worldUV(g);
    const mesh = new THREE.Mesh(g, M.wall);
    mesh.name = `wall:${w.spec.id}`;
    mesh.userData.wallId = w.spec.id;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.visible = false; // measured by the checks and drawn by ?view=top; the merged shell below is what renders
    scene.add(mesh);
    wallMeshes.push(mesh);
  }
  {
    // one draw call for the whole shell (it is drawn in the colour, AO and shadow passes)
    const shell = new THREE.Mesh(mergeGeometries(wallMeshes.map((m) => m.geometry), false)!, M.wall);
    shell.name = 'walls:merged';
    shell.castShadow = true; shell.receiveShadow = true;
    scene.add(shell);
  }

  // ---- plan outline strokes (cut at 1.2 m) and pencil underlay
  const cutPolys = cutWallPolygons(d);
  const owners = d.walls.map((w) => w.spec.id);
  const cutEdges = unionBoundary(cutPolys.map((c) => ({ poly: c.polygon, owner: owners.indexOf(c.wallId) })));
  for (const e of cutEdges) {
    const w = d.walls[e.owner];
    const phase = w.spec.kind === 'exterior' ? 'walls_ext' : 'walls_int';
    const ta = penAt(w, e.a), tb = penAt(w, e.b);
    const pts: P3[] = [W3(e.a, 0.004), W3(e.b, 0.004)];
    planLines.add({ pts, phase, group: LINE_GROUP.plan, width: w.spec.kind === 'exterior' ? 2.2 : 1.7, wobble: 0.006, seed: e.owner * 13 + Math.round(e.a[0] * 7), taper: true, times: [ta, tb] });
    pencil.add({ pts: [W3(e.a, 0.002), W3(e.b, 0.002)], phase: 'walls_ext', group: LINE_GROUP.pencil, width: 1, at: 0 });
  }

  // ---- analytic 3D wall edges
  const fullEdges = unionBoundary(d.walls.map((w, i) => ({ poly: w.outline, owner: i })));
  const floorEdges = unionBoundary(cutWallPolygons(d, 0.01).map((c) => ({ poly: c.polygon, owner: owners.indexOf(c.wallId) })));
  const edgeTimes = (owner: number, a: Vec2, b: Vec2) => { const w = d.walls[owner]; return [penAt(w, a), penAt(w, b)] as [number, number]; };
  const addEdge = (a: P3, b: P3, times: [number, number], width = 1.1) => edges.add({ pts: [a, b], phase: 'walls_ext', group: LINE_GROUP.edge, width, times });
  for (const e of fullEdges) addEdge(W3(e.a, H), W3(e.b, H), edgeTimes(e.owner, e.a, e.b));
  for (const e of floorEdges) addEdge(W3(e.a, 0), W3(e.b, 0), edgeTimes(e.owner, e.a, e.b));
  // vertical edges where the full outline turns
  {
    const outV = new Map<string, { p: Vec2; dirs: Vec2[]; owner: number }>();
    const k = (p: Vec2) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
    for (const e of fullEdges) {
      const dvec = norm(sub(e.b, e.a));
      for (const [p, dd] of [[e.a, dvec], [e.b, scale(dvec, -1)]] as [Vec2, Vec2][]) {
        const v = outV.get(k(p)) ?? { p, dirs: [], owner: e.owner };
        v.dirs.push(dd); outV.set(k(p), v);
      }
    }
    for (const v of outV.values()) {
      if (v.dirs.length === 2 && Math.abs(cross(v.dirs[0], v.dirs[1])) < 1e-6) continue; // straight
      const t = penAt(d.walls[v.owner], v.p);
      addEdge(W3(v.p, 0), W3(v.p, H), [t, t]);
    }
  }
  // opening edges: jambs, heads, sills
  for (const w of d.walls) for (const o of w.openings) {
    const ht = w.thickness / 2;
    const s = o.spec;
    const t = penAt(w, o.centre);
    const faces = [scale(w.normal, ht), scale(w.normal, -ht)];
    const bottom = s.sill;
    for (const f of faces) {
      for (const p of [o.p0, o.p1]) addEdge(W3(add(p, f), bottom), W3(add(p, f), s.head), [t, t]);
      addEdge(W3(add(o.p0, f), s.head), W3(add(o.p1, f), s.head), [t, t]);
      if (bottom > 0) addEdge(W3(add(o.p0, f), bottom), W3(add(o.p1, f), bottom), [t, t]);
    }
    for (const p of [o.p0, o.p1]) {
      addEdge(W3(add(p, faces[0]), s.head), W3(add(p, faces[1]), s.head), [t, t]);
      if (bottom > 0) addEdge(W3(add(p, faces[0]), bottom), W3(add(p, faces[1]), bottom), [t, t]);
    }
  }

  // ---- floors (+ thresholds under door openings), ceilings, skirting
  const floors = new THREE.Group();
  for (const r of d.rooms) {
    const g = planUV1(flat(r.net, 0), d.bounds);
    const m = new THREE.Mesh(g, r.spec.floor === 'tile' ? M.tileFloor : M.oakFloor);
    m.receiveShadow = true;
    m.name = `floor:${r.spec.id}`;
    floors.add(m);
  }
  for (const o of d.openings) {
    if (o.spec.type === 'window') continue;
    const room = d.roomById.get(o.spec.swingInto ?? o.rooms[0])!;
    const g = planUV1(flat(o.footprint, 0), d.bounds);
    const m = new THREE.Mesh(g, room.spec.floor === 'tile' ? M.tileFloor : M.oakFloor);
    m.receiveShadow = true;
    floors.add(m);
  }
  scene.add(floors);
  const ceilings = new THREE.Group();
  for (const r of d.rooms) {
    const m = new THREE.Mesh(flat(r.net, H, 'down'), M.ceiling);
    m.castShadow = true; m.receiveShadow = true;
    ceilings.add(m);
  }
  scene.add(ceilings);

  // skirting boards along each room's net outline, broken at door openings
  const trimGeos: THREE.BufferGeometry[] = [];
  const SK_T = 0.014, SK_H = 0.08;
  const tileGeos: THREE.BufferGeometry[] = [];
  const TILE_T = 0.008, TILE_H = 1.15; // glazed wall tiles in tiled rooms (finish layer, not wall)
  for (const r of d.rooms) {
    const net = r.net;
    for (let i = 0; i < net.length; i++) {
      const p = net[i], q = net[(i + 1) % net.length];
      const L = dist(p, q), dir = norm(sub(q, p)), inward = leftOf(dir);
      const gaps: [number, number][] = [];
      for (const o of d.openings) {
        if (o.spec.type === 'window' && o.spec.sill > 0) continue;
        if (!o.rooms.includes(r.spec.id)) continue;
        const a = dot(sub(o.p0, p), dir), b = dot(sub(o.p1, p), dir);
        const off = Math.abs(dot(sub(o.centre, p), inward));
        if (off > 0.3) continue;
        gaps.push([Math.min(a, b), Math.max(a, b)]);
      }
      const tiled = r.spec.floor === 'tile';
      if (tiled) {
        // tiled rooms get a glazed wainscot instead of skirting; it also breaks at low windows
        for (const o of d.openings) {
          if (o.spec.type !== 'window' || o.spec.sill <= 0 || o.spec.sill >= TILE_H || !o.rooms.includes(r.spec.id)) continue;
          const a = dot(sub(o.p0, p), dir), b = dot(sub(o.p1, p), dir);
          if (Math.abs(dot(sub(o.centre, p), inward)) > 0.3) continue;
          gaps.push([Math.min(a, b), Math.max(a, b)]);
        }
      }
      gaps.sort((x, y) => x[0] - y[0]);
      let cur = 0;
      const runs: [number, number][] = [];
      for (const [a, b] of gaps) { if (a > cur) runs.push([cur, a]); cur = Math.max(cur, b); }
      if (cur < L) runs.push([cur, L]);
      for (const [a, b] of runs) {
        if (b - a < 0.02) continue;
        const p0 = add(p, scale(dir, a)), p1 = add(p, scale(dir, b));
        if (tiled) tileGeos.push(worldUV(prism([p0, p1, add(p1, scale(inward, TILE_T)), add(p0, scale(inward, TILE_T))], 0, TILE_H)));
        else trimGeos.push(prism([p0, p1, add(p1, scale(inward, SK_T)), add(p0, scale(inward, SK_T))], 0, SK_H));
      }
    }
  }

  if (tileGeos.length) {
    const tm = new THREE.Mesh(mergeSimple(tileGeos), M.wallTile);
    tm.receiveShadow = true; tm.castShadow = false;
    scene.add(tm);
  }

  // ---- doors and windows
  const frameGeos: THREE.BufferGeometry[] = [];
  const glassGeos: THREE.BufferGeometry[] = [];
  const leafGeos: THREE.BufferGeometry[] = [];
  let frontDoor: BuiltScene['frontDoor'] | null = null;
  const addObjEdges = (g: THREE.BufferGeometry, phase: string, width = 1, lift = 0.004, angle = 25) => {
    const eg = new THREE.EdgesGeometry(g, angle);
    const p = eg.getAttribute('position');
    for (let i = 0; i < p.count; i += 2) edges.add({ pts: [[p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]], phase, group: LINE_GROUP.edge, width, lift });
  };
  for (const w of d.walls) for (const o of w.openings) {
    const s = o.spec;
    const ht = w.thickness / 2;
    const n = w.normal, dir = w.dir;
    const at = (along: number, off: number): Vec2 => add(add(w.a, scale(dir, along)), scale(n, off));
    const rect = (a0: number, a1: number, o0: number, o1: number): Vec2[] => [at(a0, o0), at(a1, o0), at(a1, o1), at(a0, o1)];
    if (s.type === 'door' || s.type === 'opening') {
      const LT = 0.02; // lining thickness
      // jamb linings and head lining (inside the reveal)
      const parts = [
        prism(rect(o.s0, o.s0 + LT, -ht - 0.003, ht + 0.003), 0, s.head),
        prism(rect(o.s1 - LT, o.s1, -ht - 0.003, ht + 0.003), 0, s.head),
        prism(rect(o.s0, o.s1, -ht - 0.003, ht + 0.003), s.head - LT, s.head),
      ];
      // casings on both faces (exterior face of the front door too)
      const CW = 0.065, CT = 0.012;
      for (const sg of [1, -1]) {
        const o0 = sg * ht, o1 = sg * (ht + CT);
        parts.push(prism(rect(o.s0 - CW + LT, o.s0 + LT, Math.min(o0, o1), Math.max(o0, o1)), 0, s.head + CW - LT));
        parts.push(prism(rect(o.s1 - LT, o.s1 + CW - LT, Math.min(o0, o1), Math.max(o0, o1)), 0, s.head + CW - LT));
        parts.push(prism(rect(o.s0 - CW + LT, o.s1 + CW - LT, Math.min(o0, o1), Math.max(o0, o1)), s.head - LT, s.head + CW - LT));
      }
      for (const g of parts) { frameGeos.push(g); addObjEdges(g, 'doors', 0.8); }
      if (s.type === 'door' && o.hinge && o.swingNormal && o.leafTip) {
        // leaf, built closed in the opening along the swing-side face, then rotated about the hinge
        const LW = s.width - 2 * LT - 0.006, LTk = 0.04, LH = s.head - LT - 0.008;
        const along = norm(sub(o.leafTip, o.hinge)); // hinge -> free edge when closed
        const into = o.swingNormal;
        const hingeIn = add(o.hinge, scale(along, LT + 0.003));
        // pivot-local plan polygon (relative to hinge point): leaf occupies from the face line back into the reveal
        const poly: Vec2[] = [[0, 0], scale(along, LW), add(scale(along, LW), scale(into, -LTk)), scale(into, -LTk)];
        const leafGeo = prism(poly, 0.008, 0.008 + LH);
        const handle = planBox(...add(scale(along, LW - 0.07), scale(into, 0.03)), 0.12, 0.02, 0.98, 1.0, Math.atan2(along[1], along[0]));
        const handle2 = planBox(...add(scale(along, LW - 0.07), scale(into, -LTk - 0.03)), 0.12, 0.02, 0.98, 1.0, Math.atan2(along[1], along[0]));
        const g = mergeSimple([worldUV(leafGeo)]); // UVs: the oak veneer normal map needs them
        const pivot = new THREE.Object3D();
        pivot.position.set(...planToWorld(hingeIn[0], hingeIn[1], 0));
        const leafMesh = new THREE.Mesh(g, s.entrance ? M.frontDoorLeaf : M.doorLeaf);
        leafMesh.castShadow = true; leafMesh.receiveShadow = true;
        const handleMesh = new THREE.Mesh(mergeSimple([handle, handle2]), M.furniture.brass);
        pivot.add(leafMesh, handleMesh);
        // edges of the leaf ride with the pivot
        const leafEdges = new LineSet();
        const eg = new THREE.EdgesGeometry(g, 25);
        const ep = eg.getAttribute('position');
        for (let i = 0; i < ep.count; i += 2) leafEdges.add({ pts: [[ep.getX(i), ep.getY(i), ep.getZ(i)], [ep.getX(i + 1), ep.getY(i + 1), ep.getZ(i + 1)]], phase: 'doors', group: LINE_GROUP.edge, width: 1 });
        pivot.add(leafEdges.build(PEN, edgeMat));
        // open angle: rotate "along" onto "into" (plan CCW angle == world yaw)
        const openAngle = Math.atan2(cross(along, into), dot(along, into));
        pivot.rotation.y = s.entrance ? 0 : openAngle;
        scene.add(pivot);
        if (s.entrance) frontDoor = { pivot, openAngle };
        // plan symbol: open leaf and swing arc
        const hinge = o.hinge;
        planLines.add({ pts: [W3(hinge, 0.004), W3(o.openTip!, 0.004)], phase: 'doors', group: LINE_GROUP.plan, width: 1.6, wobble: 0.003, seed: 3 });
        const arc: P3[] = [];
        const a0 = Math.atan2(along[1], along[0]);
        for (let i = 0; i <= 24; i++) { const a = a0 + (openAngle * i) / 24; arc.push(W3(add(hinge, [Math.cos(a) * s.width, Math.sin(a) * s.width]), 0.004)); }
        planLines.add({ pts: arc, phase: 'doors', group: LINE_GROUP.plan, width: 0.9 });
      } else {
        // cased opening: dashed overhead lines across the gap on both faces
        for (const sg of [1, -1]) {
          const y = sg * ht;
          const n0 = 8;
          for (let i = 0; i < n0; i += 2) {
            const a0 = o.s0 + ((o.s1 - o.s0) * i) / n0, a1 = o.s0 + ((o.s1 - o.s0) * (i + 1)) / n0;
            planLines.add({ pts: [W3(at(a0, y), 0.004), W3(at(a1, y), 0.004)], phase: 'doors', group: LINE_GROUP.plan, width: 0.8 });
          }
        }
      }
      continue;
    }
    // window: frame ring, mullions, glass, sills
    const FD = 0.07, FP = 0.05;
    const span = o.s1 - o.s0;
    const nPanes = Math.max(1, Math.round(span / 1.1));
    const parts: THREE.BufferGeometry[] = [
      prism(rect(o.s0, o.s0 + FP, -FD / 2, FD / 2), s.sill, s.head),
      prism(rect(o.s1 - FP, o.s1, -FD / 2, FD / 2), s.sill, s.head),
      prism(rect(o.s0, o.s1, -FD / 2, FD / 2), s.head - FP, s.head),
      prism(rect(o.s0, o.s1, -FD / 2, FD / 2), s.sill, s.sill + FP),
    ];
    for (let i = 1; i < nPanes; i++) {
      const c = o.s0 + (span * i) / nPanes;
      parts.push(prism(rect(c - FP / 2, c + FP / 2, -FD / 2, FD / 2), s.sill + FP, s.head - FP));
    }
    if (s.sill > 0) {
      // interior sill board and exterior sill (which side is outside: away from the room)
      const room = d.roomById.get(o.rooms[0])!;
      const inSign = pointInPolygon(add(o.centre, scale(n, ht + 0.05)), room.net) ? 1 : -1;
      parts.push(prism(rect(o.s0 - 0.03, o.s1 + 0.03, inSign * FD / 2, inSign * (ht + 0.035)).map((p) => p) as Vec2[], s.sill - 0.025, s.sill));
      parts.push(prism(rect(o.s0 - 0.03, o.s1 + 0.03, -inSign * FD / 2, -inSign * (ht + 0.05)), s.sill - 0.04, s.sill - 0.01));
    }
    for (const g of parts) { frameGeos.push(g); addObjEdges(g, 'windows', 0.8); }
    glassGeos.push(prism(rect(o.s0 + FP, o.s1 - FP, -0.004, 0.004), s.sill + FP, s.head - FP));
    // plan symbol: lines across the gap on both faces and the glass, if the cut passes through the window
    if (s.sill <= d.cutHeight && d.cutHeight < s.head) {
      const y0 = s.sill + 0.003;
      for (const off of [ht, -ht]) planLines.add({ pts: [W3(at(o.s0, off), y0), W3(at(o.s1, off), y0)], phase: 'windows', group: LINE_GROUP.plan, width: 1.2 });
      planLines.add({ pts: [W3(at(o.s0, 0), y0), W3(at(o.s1, 0), y0)], phase: 'windows', group: LINE_GROUP.plan, width: 0.8 });
      planLines.add({ pts: [W3(at(o.s0, FD / 2), y0), W3(at(o.s1, FD / 2), y0)], phase: 'windows', group: LINE_GROUP.plan, width: 0.6 });
    }
  }
  const trimMesh = new THREE.Mesh(mergeSimple(trimGeos.map(worldUV)), M.trim);
  trimMesh.castShadow = true; trimMesh.receiveShadow = true;
  const frameMesh = new THREE.Mesh(mergeSimple(frameGeos.map(worldUV)), M.trim);
  frameMesh.castShadow = true; frameMesh.receiveShadow = true;
  const glassMesh = new THREE.Mesh(mergeSimple(glassGeos), M.glass);
  glassMesh.renderOrder = 1;
  scene.add(trimMesh, frameMesh, glassMesh);
  void leafGeos;

  // ---- furniture, merged per material
  const byMat = new Map<MatKey, THREE.BufferGeometry[]>();
  const furnitureParts: BuiltScene['furnitureParts'] = [];
  const modelParts: { geo: THREE.BufferGeometry; mat: THREE.Material; noShadow?: boolean }[] = [];
  for (const f of d.furniture) {
    let parts = buildFurniture(f);
    const spec = FURNITURE_MODELS[f.spec.type];
    const src = spec && models.get(spec.id);
    if (spec && src) {
      // the model replaces the code-built body; code-built accessories stay
      for (const pm of placeModel(src, spec, f)) {
        modelParts.push({ geo: pm.geo, mat: inkModelMaterial(pm.src, clip), noShadow: spec.noShadow });
        furnitureParts.push({ id: f.spec.id, accessory: false, positions: pm.geo.getAttribute('position').array as Float32Array });
        if (!spec.proxyEdges) addObjEdges(pm.geo, 'furniture', 1, 0.004, 40);
      }
      if (spec.proxyEdges) for (const pt of parts) if (!pt.accessory && pt.edges !== false) addObjEdges(pt.geo, 'furniture');
      parts = parts.filter((pt) => pt.accessory);
    }
    for (const a of ACCESSORY_MODELS) {
      const asrc = a.type === f.spec.type && (!a.when || a.when(...f.spec.size)) && models.get(a.id);
      if (!asrc) continue;
      // free space between the piece's back edge and the room boundary (for things hung on the wall behind it)
      const room = d.roomById.get(f.spec.room)!;
      const back = add(f.spec.at, rotate([0, f.spec.size[1] / 2], f.angle));
      const ctx = { ceiling: H, gap: distToPolygonBoundary(back, room.net) };
      for (const pm of placeAccessory(asrc, a, f, ctx)) {
        modelParts.push({ geo: pm.geo, mat: inkModelMaterial(pm.src, clip) });
        furnitureParts.push({ id: f.spec.id, accessory: true, positions: pm.geo.getAttribute('position').array as Float32Array });
        addObjEdges(pm.geo, 'furniture', 0.8, 0.004, 40);
      }
    }
    parts.forEach((pt, i) => {
      let g = pt.mat === 'rug' ? rugUV(pt.geo, f) : worldUV(pt.geo);
      if (pt.mat === 'books') {
        const n = g.getAttribute('position').count;
        const col = new Float32Array(n * 3);
        const palette = ['#8c3b2e', '#2f4b5e', '#c9a24a', '#e8e1d3', '#4f6b4a', '#6d4c6b', '#1f1e1c', '#b5643f', '#9fb3b8'];
        const c = new THREE.Color(palette[(i * 7 + f.spec.id.length) % palette.length]);
        for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      const l = byMat.get(pt.mat) ?? []; l.push(g); byMat.set(pt.mat, l);
      furnitureParts.push({ id: f.spec.id, accessory: !!pt.accessory, positions: g.getAttribute('position').array as Float32Array });
      if (pt.edges !== false) addObjEdges(pt.geo, 'furniture', pt.mat === 'rug' ? 0.7 : 1);
    });
  }
  const furnitureGroups: BuiltScene['furnitureGroups'] = [];
  const furnRoot = new THREE.Group();
  for (const [k, geos] of byMat) {
    const g = mergeSimple(geos);
    if (k === 'books') {
      const cols = geos.map((x) => x.getAttribute('color').array as Float32Array);
      const total = cols.reduce((s, a) => s + a.length, 0);
      const buf = new Float32Array(total); let o2 = 0; for (const a of cols) { buf.set(a, o2); o2 += a.length; }
      g.setAttribute('color', new THREE.BufferAttribute(buf, 3));
    }
    const m = new THREE.Mesh(g, M.furniture[k]);
    m.castShadow = k !== 'rug' && k !== 'glass'; m.receiveShadow = true;
    if (k === 'glass') { m.userData.noAO = true; m.renderOrder = 2; } // see-through: no AO, no sun shadow
    m.name = `furniture:${k}`;
    furnRoot.add(m);
  }
  for (const m of mergeByMaterial(modelParts)) { m.name = 'furniture:model'; furnRoot.add(m); }
  scene.add(furnRoot);
  furnitureGroups.push({ id: 'all', meshes: furnRoot.children as THREE.Mesh[] });

  // ---- outdoor: ground (with the pool cut out), paths, terrace, deck, pool, hedges; trees and grass in life.ts
  const outdoor = new THREE.Group();
  const bm = d.bounds;
  const pool = { x0: bm.minX + 2.1, x1: bm.minX + 11.1, y0: bm.maxY + 2.25, y1: bm.maxY + 4.85 };
  {
    const shape = new THREE.Shape([new THREE.Vector2(-300, -300), new THREE.Vector2(300, -300), new THREE.Vector2(300, 300), new THREE.Vector2(-300, 300)]);
    shape.holes.push(new THREE.Path([new THREE.Vector2(pool.x0, pool.y0), new THREE.Vector2(pool.x0, pool.y1), new THREE.Vector2(pool.x1, pool.y1), new THREE.Vector2(pool.x1, pool.y0)]));
    const gg = new THREE.ShapeGeometry(shape);
    // shape is in plan x/y: map every vertex through the one axis rule
    const gp = gg.getAttribute('position');
    for (let i = 0; i < gp.count; i++) { const w = planToWorld(gp.getX(i), gp.getY(i), -0.03); gp.setXYZ(i, w[0], w[1], w[2]); }
    gg.computeVertexNormals();
    const nn = gg.getAttribute('normal'); if (nn.getY(0) < 0) { gg.index && gg.setIndex(Array.from(gg.index.array).reverse()); gg.computeVertexNormals(); }
    const ground = new THREE.Mesh(worldUV(gg), M.grass);
    ground.receiveShadow = true;
    outdoor.add(ground);
  }
  const front = d.openings.find((o) => o.spec.entrance)!;
  const fw = d.wallById.get(front.wallId)!;
  const outN = front.swingNormal ? scale(front.swingNormal, -1) : fw.normal; // away from the hall
  const pathPoly: Vec2[] = [add(front.p0, scale(fw.dir, -0.25)), add(front.p1, scale(fw.dir, 0.25))];
  const pathPoly2: Vec2[] = [...pathPoly, add(pathPoly[1], scale(outN, 7)), add(pathPoly[0], scale(outN, 7))];
  const pave = (poly: Vec2[]) => worldUV(prism(poly, -0.03, -0.004));
  const terrace: Vec2[] = [[bm.minX - 2.8, bm.minY], [bm.minX, bm.minY], [bm.minX, bm.maxY + 1.9], [bm.minX - 2.8, bm.maxY + 1.9]];
  const deck: Vec2[] = [[bm.minX, bm.maxY], [bm.maxX, bm.maxY], [bm.maxX, bm.maxY + 1.9], [bm.minX, bm.maxY + 1.9]];
  const paving = new THREE.Mesh(mergeSimple([pave(pathPoly2), pave(terrace), pave(deck)]), M.paving);
  paving.receiveShadow = true;
  outdoor.add(paving);
  outdoor.add(buildPool(pool, M.paving));
  const poolClear: Vec2[] = [[pool.x0 - 0.5, pool.y0 - 0.5], [pool.x1 + 0.5, pool.y0 - 0.5], [pool.x1 + 0.5, pool.y1 + 0.5], [pool.x0 - 0.5, pool.y1 + 0.5]];
  let canopies: { at: Vec2; r: number }[] = [];
  {
    const hedges: THREE.BufferGeometry[] = [];
    const hy = bm.minY - 7.5;
    const gapA = Math.min(pathPoly[0][0], pathPoly[1][0]) - 0.3, gapB = Math.max(pathPoly[0][0], pathPoly[1][0]) + 0.3;
    const hedgeBox = (x: number, y: number, w: number, dd: number) => {
      const g = new THREE.BoxGeometry(w, 1.13, dd, Math.max(2, Math.round(w / 0.25)), 5, Math.max(2, Math.round(dd / 0.25)));
      g.translate(...planToWorld(x, y, 1.13 / 2 - 0.03));
      return worldUV(lumpy(g, 0.08, 2.7));
    };
    hedges.push(hedgeBox((bm.minX - 6 + gapA) / 2, hy, gapA - (bm.minX - 6), 0.7));
    hedges.push(hedgeBox((gapB + bm.maxX + 6) / 2, hy, bm.maxX + 6 - gapB, 0.7));
    hedges.push(hedgeBox(bm.minX - 6.35, (hy + bm.maxY + 6) / 2, 0.7, bm.maxY + 6 - hy));
    const hm = new THREE.Mesh(mergeSimple(hedges), M.hedge); hm.castShadow = true; hm.receiveShadow = true;
    outdoor.add(hm);
    const hedgeClear: Vec2[][] = [
      [[bm.minX - 6.9, hy - 0.5], [bm.maxX + 6.5, hy - 0.5], [bm.maxX + 6.5, hy + 0.5], [bm.minX - 6.9, hy + 0.5]],
      [[bm.minX - 6.9, hy], [bm.minX - 5.8, hy], [bm.minX - 5.8, bm.maxY + 6.5], [bm.minX - 6.9, bm.maxY + 6.5]],
    ];
    const life = buildLife(d, { clip, bark: M.barkPBR, keepClear: [pathPoly2, terrace, deck, poolClear, ...hedgeClear] });
    outdoor.add(life.outdoor);
    canopies = life.canopies;
    outdoor.add(buildBirds([(bm.minX + bm.maxX) / 2, (bm.minY + bm.maxY) / 2]));
    scene.add(life.indoor);
  }
  scene.add(outdoor);

  // ---- sheet: dimensions, labels, border, title block, north arrow, scale bar
  const sheet = { minX: bm.minX - 2.5, minY: bm.minY - 4.3, maxX: bm.maxX + 2.5, maxY: bm.maxY + 2.4 };
  const core = { minX: bm.minX - 1.7, minY: bm.minY - 1.7, maxX: bm.maxX + 1.7, maxY: bm.maxY + 1.7 };
  drawDimensions(d, planLines, labels);
  drawRoomLabels(d, labels);
  const sheetFurniture = drawSheet(d, sheet, planLines, labels);
  drawCanopies(canopies, sheet, sheetFurniture, treeLines);

  // ---- lights
  // the shell, inset 5 cm so exterior wall faces count as outside
  inkUniforms.uShellMin.value.set(bm.minX + 0.05, -bm.maxY + 0.05);
  inkUniforms.uShellMax.value.set(bm.maxX - 0.05, -bm.minY - 0.05);
  inkUniforms.uShellTop.value = H + 0.01;
  inkUniforms.uIndoorEnv.value = 0.3;
  const sunDirPlan = norm([-0.86, -0.5]);
  const elev = 24 * (Math.PI / 180);
  const target = planToWorld((bm.minX + bm.maxX) / 2, (bm.minY + bm.maxY) / 2, 0);
  const sun = new THREE.DirectionalLight('#ffd9ad', 3.4);
  const sp = planToWorld(sunDirPlan[0] * Math.cos(elev) * 40, sunDirPlan[1] * Math.cos(elev) * 40, Math.sin(elev) * 40);
  sun.position.set(target[0] + sp[0], sp[1], target[2] + sp[2]);
  sun.target.position.set(...target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 5; sc.far = 90;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#d6e4f2', '#a08a6c', 0.25);
  scene.add(hemi);
  const lights: BuiltScene['lights'] = { hemi, windows: [], lamps: [], panels: [], shade: M.furniture.shade };
  // soft sky light through each window (no shadows), plus two lamps
  for (const o of d.openings) {
    if (o.spec.type !== 'window') continue;
    const w = d.wallById.get(o.wallId)!;
    const room = d.roomById.get(o.rooms[0])!;
    const inN = pointInPolygon(add(o.centre, scale(w.normal, w.thickness / 2 + 0.05)), room.net) ? w.normal : scale(w.normal, -1);
    const wdt = o.spec.width, hgt = o.spec.head - o.spec.sill;
    // luminance falls with glazing area so a wall of glass does not light the room like a floodlight
    const ra = new THREE.RectAreaLight('#fff1dc', (o.spec.id === 'win_bath' ? 3 : 2.2) * Math.min(1, Math.max(0.42, Math.sqrt(4.5 / (wdt * hgt)))), wdt, hgt);
    const c = add(o.centre, scale(inN, w.thickness / 2 + 0.02));
    ra.position.set(...planToWorld(c[0], c[1], (o.spec.sill + o.spec.head) / 2));
    const look = add(c, inN);
    ra.lookAt(...planToWorld(look[0], look[1], (o.spec.sill + o.spec.head) / 2));
    scene.add(ra);
    lights.windows.push({ light: ra, base: ra.intensity });
  }
  const lampF = d.furniture.find((f) => f.spec.type === 'floor_lamp');
  if (lampF) {
    const pl = new THREE.PointLight('#ffc98a', 1.6, 6, 2);
    pl.position.set(...planToWorld(lampF.spec.at[0], lampF.spec.at[1], lampF.spec.size[2] - 0.2));
    scene.add(pl);
    lights.lamps.push({ light: pl, base: pl.intensity });
  }
  // bedside lamps (under their shades: furniture.ts bedside, shade centre at local (0.06, 0.04), h + 0.33)
  for (const f of d.furniture.filter((q) => q.spec.type === 'bedside')) {
    const c = add(f.spec.at, rotate([0.06, 0.04], f.angle));
    const bl = new THREE.PointLight('#ffc27a', 0.9, 4.5, 2);
    bl.position.set(...planToWorld(c[0], c[1], f.spec.size[2] + 0.33));
    scene.add(bl);
    lights.lamps.push({ light: bl, base: bl.intensity });
  }
  // the pendant over the dining table (models.ts hangs its globe about 0.75 m below the ceiling)
  for (const f of d.furniture.filter((q) => q.spec.type === 'table')) {
    const pd = new THREE.PointLight('#ffcf8f', 2.2, 6, 2);
    pd.position.set(...planToWorld(f.spec.at[0], f.spec.at[1], H - 0.8));
    scene.add(pd);
    lights.lamps.push({ light: pd, base: pd.intensity });
  }
  // ceiling panels in the two rooms with little daylight
  for (const [id, power] of [['hall', 2.4], ['bath', 2.6], ['ensuite', 2.6]] as const) {
    const c = d.roomById.get(id)?.centroid;
    if (!c) continue;
    const hl = new THREE.RectAreaLight('#ffe9cf', power, 0.6, 0.6);
    hl.position.set(...planToWorld(c[0], c[1], H - 0.01));
    hl.lookAt(...planToWorld(c[0], c[1], 0));
    scene.add(hl);
    lights.panels.push({ light: hl, base: hl.intensity });
  }

  // ---- line objects
  const planObj = buildTimed(planLines, lineMat);
  planObj.renderOrder = 3;
  const pencilObj = pencil.build(PEN, pencilMat);
  pencilObj.renderOrder = 2;
  const edgeObj = buildTimed(edges, edgeMat);
  edgeObj.renderOrder = 4;
  const treeObj = treeLines.build(PEN, treeMat);
  treeObj.renderOrder = 2;
  scene.add(planObj, pencilObj, edgeObj, treeObj);
  // dimension and sheet text is depth-tested (walls hide it like they hide its lines); room names draw on top
  const labelMesh = buildLabels(labels.filter((l) => !l.onTop));
  const roomLabelMesh = buildLabels(labels.filter((l) => l.onTop), 0.006, true);
  labelMesh.userData.noAO = roomLabelMesh.userData.noAO = true;
  scene.add(labelMesh, roomLabelMesh);
  const sky = makeSky();
  scene.add(sky);

  // ---- environment
  const topMaterial = new THREE.ShaderMaterial({
    vertexShader: `#include <clipping_planes_pars_vertex>
void main(){ vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
#include <clipping_planes_vertex>
}`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
void main(){
#include <clipping_planes_fragment>
gl_FragColor = gl_FrontFacing ? vec4(1.0) : vec4(0.0, 0.0, 0.0, 1.0); }`,
    side: THREE.DoubleSide,
    clipping: true,
  });
  topMaterial.clippingPlanes = clip;
  void backdropTexture; void distToPolygonBoundary; void INK_CSS;

  return {
    scene, cutPlane, wallMeshes, furnitureGroups, frontDoor: frontDoor!, sun,
    lines: { plan: planObj, pencil: pencilObj, edges: edgeObj, trees: treeObj, materials: [lineMat, pencilMat, edgeMat, treeMat] },
    labels: labelMesh, sky, outdoor, ceilings, sheet, core, topMaterial, furnitureParts, lights,
  };
}

/** like LineSet.build, but honours explicit per-stroke `times` (along-wall timing) */
function buildTimed(set: LineSet, mat: ReturnType<typeof inkLineMaterial>) {
  const rest = new LineSet();
  const fixed = new LineSet();
  for (const s of set.strokes) {
    if (!s.times) { rest.add(s); continue; }
    const [ta, tb] = s.times;
    const pts = s.wobble ? handDraw(s.pts, s.wobble, s.seed ?? 0) : subdivide(s.pts, 6);
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / n;
      const wf = s.taper ? s.width * (0.7 + 0.3 * Math.sin(Math.PI * (i + 0.5) / n)) : s.width;
      fixed.add({ ...s, pts: [pts[i], pts[i + 1]], at: ta + (tb - ta) * u, wobble: 0, taper: false, width: wf, times: undefined });
    }
  }
  const group = new THREE.Group();
  group.add(rest.build(PEN, mat), fixed.build(PEN, mat));
  return group;
}

function subdivide(pts: P3[], n: number): P3[] {
  const out: P3[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    for (let i = 0; i < n; i++) { const u = i / n; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function rugUV(g: THREE.BufferGeometry, f: { spec: { at: Vec2; size: [number, number, number] }; angle: number }) {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const c = Math.cos(-f.angle), s = Math.sin(-f.angle);
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), -p.getZ(i)];
    const lx = (x - f.spec.at[0]) * c - (y - f.spec.at[1]) * s, ly = (x - f.spec.at[0]) * s + (y - f.spec.at[1]) * c;
    uv[i * 2] = lx / f.spec.size[0] + 0.5; uv[i * 2 + 1] = ly / f.spec.size[1] + 0.5;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------------------------------------------------------------- annotation drawing
const fmt = (v: number) => v.toFixed(2);

function drawDimensions(d: Derived, lines: LineSet, labels: Label[]) {
  const b = d.bounds;
  const sides: { chain: number; side: 'S' | 'N' | 'W' | 'E' }[] = [
    { chain: 0, side: 'S' }, { chain: 1, side: 'N' }, { chain: 2, side: 'W' }, { chain: 4, side: 'E' },
  ];
  const tick = (p: Vec2, _axisX: boolean): P3[] => {
    const s = 0.09;
    return [W3([p[0] - s, p[1] - s], 0.004), W3([p[0] + s, p[1] + s], 0.004)];
  };
  for (const { chain, side } of sides) {
    const c = d.plan.dimensionChains[chain];
    if (!c) continue;
    const alongX = c.axis === 'x';
    const start = alongX ? b.minX : b.minY;
    const off1 = 0.75, off2 = 1.3;
    const base = side === 'S' ? b.minY - off1 : side === 'N' ? b.maxY + off1 : side === 'W' ? b.minX - off1 : b.maxX + off1;
    const base2 = side === 'S' ? b.minY - off2 : side === 'N' ? b.maxY + off2 : side === 'W' ? b.minX - off2 : b.maxX + off2;
    const outward = side === 'S' || side === 'W' ? -1 : 1;
    const P = (s: number, o: number): Vec2 => (alongX ? [s, o] : [o, s]);
    const stops: number[] = [start];
    const texts: { mid: number; text: string }[] = [];
    let cur = start;
    for (const it of c.items) {
      const [kind, id] = it.split(':');
      const len = kind === 'wall' ? d.wallById.get(id)!.thickness : d.roomById.get(id)!.clear[alongX ? 0 : 1];
      const printed = kind === 'wall' ? len : d.roomById.get(id)!.spec.expect.clear[alongX ? 0 : 1];
      if (kind === 'room') texts.push({ mid: cur + len / 2, text: fmt(printed) });
      cur += len;
      stops.push(cur);
    }
    const end = cur;
    const tier = (o: number, from: number, to: number, ts: number[]) => {
      lines.add({ pts: [W3(P(from - 0.15, o), 0.004), W3(P(to + 0.15, o), 0.004)], phase: 'dims', group: LINE_GROUP.anno, width: 0.8 });
      for (const s of ts) {
        lines.add({ pts: tick(P(s, o), alongX), phase: 'dims', group: LINE_GROUP.anno, width: 1.4 });
        // extension line from near the wall to past the dimension line
        const near = alongX ? (side === 'S' ? b.minY - 0.2 : b.maxY + 0.2) : (side === 'W' ? b.minX - 0.2 : b.maxX + 0.2);
        lines.add({ pts: [W3(P(s, near), 0.004), W3(P(s, o + outward * 0.12), 0.004)], phase: 'dims', group: LINE_GROUP.anno, width: 0.6 });
      }
    };
    tier(base, start, end, stops);
    tier(base2, start, end, [start, end]);
    const rot = alongX ? 0 : Math.PI / 2;
    const [t0, t1] = PEN.window('dims');
    texts.forEach((t, i) => labels.push({ text: t.text, at: P(t.mid, base - outward * 0.2), size: 0.16, rotation: rot, pen: [t0 + ((t1 - t0) * i) / 6, t0 + ((t1 - t0) * (i + 1)) / 6], weight: 500 }));
    const overall = d.plan.overall.outside[alongX ? 0 : 1];
    labels.push({ text: fmt(overall), at: P((start + end) / 2, base2 - outward * 0.2), size: 0.18, rotation: rot, pen: [t1 - 0.02, t1], weight: 600 });
  }
}

function drawRoomLabels(d: Derived, labels: Label[]) {
  const [t0, t1] = PEN.window('labels');
  const n = d.rooms.length;
  d.rooms.forEach((r, i) => {
    // most open spot in the room: maximise clearance from walls and furniture
    const pieces = d.furniture.filter((f) => f.spec.room === r.spec.id && !f.spec.flat);
    const big = r.clear[0] > 2;
    // size: as large as the room allows (long names shrink to fit 70 % of the clear width)
    const EM = 0.76; // average advance per character, in ems, including letter spacing
    const size = Math.min(big ? 0.24 : 0.17, (Math.min(r.clear[0], r.clear[1]) * 0.7) / (r.spec.label.length * EM));
    const halfW = (r.spec.label.length * EM * size) / 2 + 0.08;
    const top = size * 1.45, bottom = size * 1.15; // name above the anchor, area below
    // obstacles: furniture, door swings into this room
    const swings = d.openings.filter((o) => o.spec.type === 'door' && o.hinge && (o.spec.swingInto ?? o.rooms[0]) === r.spec.id).map((o) => doorSwingPolygon(o));
    const obstacles = [...pieces.map((f) => f.footprint), ...swings];
    // best anchor: the whole text box clear of walls and obstacles, then close to the room centre
    let best: Vec2 = r.centroid, bestScore = -Infinity;
    const xs = r.net.map((p) => p[0]), ys = r.net.map((p) => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.05) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.05) {
      let m = Infinity;
      for (let u = -1; u <= 1.0001 && m > -1; u += 0.25) for (let v = 0; v <= 1.0001; v += 0.5) {
        const q: Vec2 = [x + u * halfW, y - bottom + v * (top + bottom)];
        if (!pointInPolygon(q, r.net)) { m = -1; break; }
        m = Math.min(m, distToPolygonBoundary(q, r.net));
        for (const ob of obstacles) m = Math.min(m, pointInPolygon(q, ob) ? -1 : distToPolygonBoundary(q, ob));
      }
      const score = Math.min(m, 0.6) - dist([x, y], r.centroid) * 0.04;
      if (score > bestScore) { bestScore = score; best = [x, y]; }
    }
    const ta = t0 + ((t1 - t0) * i) / n, tb = t0 + ((t1 - t0) * (i + 0.8)) / n;
    // room names belong to the drawing layer: drawn on top so a table top never hides half a word
    const z = undefined, onTop = true;
    labels.push({ text: r.spec.label, at: [best[0], best[1] + size * 0.75], size, pen: [ta, ta + (tb - ta) * 0.7], weight: 600, spacing: 0.14, group: 0, z, onTop });
    labels.push({ text: `${fmt(r.spec.expect.netArea)} m²`, at: [best[0], best[1] - size * 0.55], size: size * 0.72, pen: [ta + (tb - ta) * 0.7, tb], weight: 400, group: 0, italic: true, z, onTop });
  });
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** border, title block, scale bar and north arrow; returns the boxes they occupy (kept clear of tree symbols) */
function drawSheet(d: Derived, s: Box, lines: LineSet, labels: Label[]): Box[] {
  const SHEET_Z = 0.04; // above the pool coping (top at +0.03), which the top border crosses
  const A = LINE_GROUP.anno;
  const rect = (x0: number, y0: number, x1: number, y1: number, w: number) => lines.add({ pts: [W3([x0, y0], SHEET_Z), W3([x1, y0], SHEET_Z), W3([x1, y1], SHEET_Z), W3([x0, y1], SHEET_Z), W3([x0, y0], SHEET_Z)], phase: 'dims', group: A, width: w, at: 0 });
  rect(s.minX, s.minY, s.maxX, s.maxY, 1.6);
  rect(s.minX + 0.12, s.minY + 0.12, s.maxX - 0.12, s.maxY - 0.12, 0.7);
  // title block, bottom right
  const tb = { x0: s.maxX - 5.6, y0: s.minY + 0.35, x1: s.maxX - 0.35, y1: s.minY + 2.35 };
  rect(tb.x0, tb.y0, tb.x1, tb.y1, 1.2);
  const hl = (y: number) => lines.add({ pts: [W3([tb.x0, y], SHEET_Z), W3([tb.x1, y], SHEET_Z)], phase: 'dims', group: A, width: 0.7, at: 0 });
  hl(tb.y0 + 1.25); hl(tb.y0 + 0.6);
  lines.add({ pts: [W3([tb.x0 + 3.4, tb.y0], SHEET_Z), W3([tb.x0 + 3.4, tb.y0 + 0.6], SHEET_Z)], phase: 'dims', group: A, width: 0.7, at: 0 });
  const netTotal = d.rooms.reduce((a, r) => a + r.spec.expect.netArea, 0);
  const T = (text: string, x: number, y: number, size: number, weight = 500, align: Label['align'] = 'left', italic = false, spacing = 0.06) =>
    labels.push({ text, at: [x, y], size, weight, align, pen: [0, 0], italic, spacing });
  T(d.plan.meta.name.toUpperCase(), tb.x0 + 0.2, tb.y0 + 1.62, 0.26, 700, 'left', false, 0.1);
  T('Three-bedroom garden house  ·  ground-floor plan', tb.x0 + 0.2, tb.y0 + 0.92, 0.15, 400, 'left', true);
  T(`Net internal ${fmt(netTotal)} m²  ·  gross ${fmt(d.plan.overall.outside[0] * d.plan.overall.outside[1])} m²  ·  metres`, tb.x0 + 0.2, tb.y0 + 0.3, 0.12, 400);
  T('A-101', tb.x0 + 4.35, tb.y0 + 0.3, 0.17, 700, 'center');
  // scale bar, bottom left: 0-5 m
  const sb = { x: s.minX + 0.6, y: s.minY + 0.75 };
  for (let i = 0; i <= 5; i++) {
    lines.add({ pts: [W3([sb.x + i, sb.y], SHEET_Z), W3([sb.x + i, sb.y + 0.14], SHEET_Z)], phase: 'dims', group: A, width: 1, at: 0 });
    T(`${i}`, sb.x + i, sb.y + 0.36, 0.13, 500, 'center');
    if (i < 5) {
      lines.add({ pts: [W3([sb.x + i, sb.y], SHEET_Z), W3([sb.x + i + 1, sb.y], SHEET_Z)], phase: 'dims', group: A, width: 1, at: 0 });
      lines.add({ pts: [W3([sb.x + i, sb.y + 0.14], SHEET_Z), W3([sb.x + i + 1, sb.y + 0.14], SHEET_Z)], phase: 'dims', group: A, width: 1, at: 0 });
      if (i % 2 === 0) for (let k = 0; k < 10; k++) lines.add({ pts: [W3([sb.x + i + k * 0.1, sb.y], SHEET_Z), W3([sb.x + i + k * 0.1 + 0.1, sb.y + 0.14], SHEET_Z)], phase: 'dims', group: A, width: 0.8, at: 0 });
    }
  }
  T('m', sb.x + 5.3, sb.y + 0.07, 0.13, 500, 'left');
  // north arrow, left of the title block
  const na: Vec2 = [tb.x0 - 1.1, s.minY + 1.35];
  const circ: P3[] = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; circ.push(W3([na[0] + Math.cos(a) * 0.5, na[1] + Math.sin(a) * 0.5], SHEET_Z)); }
  lines.add({ pts: circ, phase: 'dims', group: A, width: 1, at: 0 });
  lines.add({ pts: [W3([na[0], na[1] - 0.62], SHEET_Z), W3([na[0] + 0.2, na[1] - 0.3], SHEET_Z), W3([na[0], na[1] + 0.62], SHEET_Z), W3([na[0] - 0.2, na[1] - 0.3], SHEET_Z), W3([na[0], na[1] - 0.62], SHEET_Z)], phase: 'dims', group: A, width: 1.2, at: 0 });
  for (let k = 1; k < 8; k++) { const t = k / 8; lines.add({ pts: [W3([na[0], na[1] - 0.62 + 1.24 * t], SHEET_Z), W3([na[0] - 0.2 * (t < 0.26 ? t / 0.26 : (1 - t) / 0.74), na[1] - 0.62 + 1.24 * t - 0.02], SHEET_Z)], phase: 'dims', group: A, width: 0.8, at: 0 }); }
  T('N', na[0], na[1] + 0.86, 0.22, 700, 'center');
  return [
    { minX: tb.x0, minY: tb.y0, maxX: tb.x1, maxY: tb.y1 },
    { minX: sb.x - 0.3, minY: sb.y - 0.15, maxX: sb.x + 5.6, maxY: sb.y + 0.55 },
    { minX: na[0] - 0.6, minY: na[1] - 0.75, maxX: na[0] + 0.6, maxY: na[1] + 1.05 },
  ];
}

/** Trees as a site plan draws them: a scalloped canopy outline and a small trunk circle, inside the sheet
 * border and clear of the sheet furniture. They fade out as the real trees grow in (LINE_GROUP.canopy). */
function drawCanopies(canopies: { at: Vec2; r: number }[], sheet: Box, keepOut: Box[], lines: LineSet) {
  const m = 0.2; // clear of the inner border line
  const pad = 0.12;
  const inside = (p: Vec2) => p[0] > sheet.minX + m && p[0] < sheet.maxX - m && p[1] > sheet.minY + m && p[1] < sheet.maxY - m
    && !keepOut.some((b) => p[0] > b.minX - pad && p[0] < b.maxX + pad && p[1] > b.minY - pad && p[1] < b.maxY + pad);
  const ring = (c: Vec2, r: number, n: number, lobes = 0): Vec2[] => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = lobes ? r * (0.93 + 0.07 * Math.abs(Math.sin((lobes * a) / 2))) : r; // rounded lobes, notches between
      pts.push([c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr]);
    }
    return pts;
  };
  const add = (pts: P3[], width: number) => lines.add({ pts, phase: 'dims', group: LINE_GROUP.canopy, width, at: 0 });
  for (const c of canopies) {
    // the outline, kept to the runs that lie on the sheet; a scrap shorter than 2 m reads as a stray mark
    const lobes = Math.max(7, Math.round((2 * Math.PI * c.r) / 1.3));
    let run: Vec2[] = [];
    const flush = () => {
      let L = 0; for (let i = 1; i < run.length; i++) L += dist(run[i - 1], run[i]);
      if (L >= 2) add(run.map((p) => W3(p, 0.004)), 1.1);
      run = [];
    };
    for (const p of ring(c.at, c.r, 360, lobes)) { if (inside(p)) run.push(p); else flush(); }
    flush();
    // the trunk, only where it is wholly on the sheet
    const trunk = ring(c.at, 0.14, 24);
    if (trunk.every(inside)) add(trunk.map((p) => W3(p, 0.004)), 1);
  }
}
