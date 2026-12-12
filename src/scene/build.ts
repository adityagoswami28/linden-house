// Builds the whole scene from the derived plan. Nothing is placed by eye: every position comes
// from data/plan.json through derive().
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { Derived, DerivedFurniture } from '../plan/derive';
import { cutWallPolygons, doorSwingPolygon, wallPieces } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, along, bbox, cross, dist, distToPolygonBoundary, dot, edgesOf, leftOf, norm, pointInPolygon, rect, rotate, scale, sub, type Box } from '../plan/geom';
import { planToWorld } from '../plan/axes';
import { merge, mesh, planUV1, prism } from './prism';
import { DISPLAY_GLSL, inkLineMaterial, inkUniforms, LINE_GROUP as G } from './ink';
import { LineSet, type P3 } from './lines';
import { buildLabels, type Label } from './labels';
import { buildFurniture, type MatKey } from './furniture';
import { buildBirds, buildLife, buildPool } from './life';
import { canvasTexture, rugTexture, std, worldUV } from './materials';
import { pbr } from './assets';
import { TIER } from '../tier';
import { ACCESSORY_MODELS, FURNITURE_MODELS, inkModelMaterial, mergeByMaterial, placeAccessory, placeModel, type Models } from './models';

const W3 = (p: Vec2, h: number): P3 => planToWorld(p[0], p[1], h);
type Bounds = Pick<Box, 'minX' | 'minY' | 'maxX' | 'maxY'>;

export interface BuiltScene {
  scene: THREE.Scene;
  cutPlane: THREE.Plane;
  /** one hidden mesh per wall: measured by the checks and drawn by ?view=top (the merged shell is what renders) */
  wallMeshes: THREE.Mesh[];
  frontDoor: { pivot: THREE.Object3D; openAngle: number };
  sun: THREE.DirectionalLight;
  /** everything drawn in ink (plan lines, pencil, 3D edges, tree symbols, text): hidden once the drawing is gone */
  ink: THREE.Object3D[];
  sky: THREE.Mesh;
  sheet: Bounds;
  core: Bounds;
  topMaterial: THREE.ShaderMaterial;
  /** furniture part positions for the built-scene check */
  furnitureParts: { id: string; accessory: boolean; positions: Float32Array }[];
  /** the lights a sky mood turns up and down (each keeps its built intensity in userData.base) */
  lights: { hemi: THREE.HemisphereLight; windows: THREE.RectAreaLight[]; lamps: THREE.PointLight[]; panels: THREE.RectAreaLight[]; shade: THREE.MeshStandardMaterial };
}

/** the outer boundary of touching polygons: every edge that no neighbour runs back along */
type Edge = { a: Vec2; b: Vec2; owner: number };
function unionBoundary(polys: Vec2[][]): Edge[] {
  const key = (p: Vec2, q: Vec2) => [p, q].map((v) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)}`).join('>');
  const all = polys.flatMap((poly, owner) => edgesOf(poly).filter(([a, b]) => dist(a, b) >= 1e-6).map(([a, b]): Edge => ({ a, b, owner })));
  const seen = new Set(all.map((e) => key(e.a, e.b)));
  return all.filter((e) => !seen.has(key(e.b, e.a)));
}

// ---------------------------------------------------------------- materials
function makeMaterials(clip: THREE.Plane[], floorAO: THREE.Texture) {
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
  const oak = { clip, pbr: T.oakV, roughness: 0.75, clearcoat: 0.25, clearcoatRoughness: 0.35 };
  const garden = { roughness: 1, outdoor: true, plain: true };
  const furniture: Record<MatKey, THREE.MeshStandardMaterial> = {
    sofa: std({ clip, pbr: T.weave, recolour: true, color: '#9aa893', roughness: 1, sheen: 1, sheenRoughness: 0.55, sheenColor: '#e8efe2', normalScale: 1.2 }),
    armchair: std({ clip, pbr: T.velvet, recolour: true, color: '#b8643e', roughness: 1, sheen: 1, sheenRoughness: 0.35, sheenColor: '#f3b48c' }),
    oak: std(oak),
    walnut: std({ clip, pbr: T.walnutV, roughness: 0.7, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    white: std({ clip, color: '#f1eee8', roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
    sage: std({ clip, color: '#8d9c84', roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    stone: std({ clip, pbr: T.marble, roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    black: std({ clip, color: '#262422', roughness: 0.45, metalness: 0.5 }),
    steel: std({ clip, color: '#c9c8c4', roughness: 0.22, metalness: 1.0 }),
    brass: std({ clip, color: '#b8924f', roughness: 0.28, metalness: 1.0 }),
    ceramic: std({ clip, color: '#f7f5f0', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 }),
    linen: std({ clip, pbr: T.linen, recolour: true, color: '#efe9dd', roughness: 1, sheen: 0.8, sheenRoughness: 0.6, sheenColor: '#ffffff' }),
    duvet: std({ clip, pbr: T.waffle, recolour: true, color: '#e6ddcc', roughness: 1, sheen: 0.8, sheenRoughness: 0.6, sheenColor: '#ffffff' }),
    throw: std({ clip, pbr: T.fleece, recolour: true, color: '#a65838', roughness: 1, sheen: 1, sheenRoughness: 0.5, sheenColor: '#f0a07a', normalScale: 1.4 }),
    shade: std({ clip, color: '#f4e9d4', roughness: 0.9, emissive: '#ffcf8a', emissiveIntensity: 0.55 }),
    books: std({ clip, roughness: 0.7 }),
    rug: std({ clip, map: rugTexture(), roughness: 1, sheen: 0.7, sheenRoughness: 0.8, sheenColor: '#fff3e0' }),
    mirror: std({ clip, color: '#dfe6e8', roughness: 0.02, metalness: 1 }),
    glass: std({ clip, color: '#dbeaee', roughness: 0.03, opacity: 0.1, envMapIntensity: 1.2 }),
  };
  furniture.books.vertexColors = true;
  const wall = std({ clip, pbr: T.plaster, recolour: true, color: '#f1ede6', roughness: 1, normalScale: 0.6, side: THREE.DoubleSide, poche: true, wallAO: true });
  wall.shadowSide = THREE.BackSide;
  const ceiling = std({ clip, color: '#f6f3ee', roughness: 0.95 });
  ceiling.shadowSide = THREE.DoubleSide;
  return {
    furniture, wall, ceiling, bark: T.bark,
    oakFloor: std({ clip, pbr: T.parquet, aoMap: floorAO, roughness: 0.9, clearcoat: 0.3, clearcoatRoughness: 0.34 }),
    tileFloor: std({ clip, pbr: T.terrazzo, aoMap: floorAO, roughness: 0.8, clearcoat: 0.5, clearcoatRoughness: 0.12 }),
    wallTile: std({ clip, pbr: T.metro, roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.05 }),
    trim: std({ clip, color: '#f4f1ec', roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    doorLeaf: std(oak),
    frontDoorLeaf: std({ clip, color: '#2f4b46', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
    glass: std({ clip, color: '#cfe3ea', roughness: 0.02, opacity: 0.12, envMapIntensity: 1.6, polygonOffset: false }),
    grass: std({ ...garden, pbr: T.grass, recolour: true, color: '#7d9a4e', polygonOffset: false }),
    paving: std({ ...garden, pbr: T.patio }),
    hedge: std({ ...garden, color: '#4f6a3b', roughness: 0.85, sheen: 0.4, sheenColor: '#b9d08e', sheenRoughness: 0.6 }),
  };
}

/** displace a closed shape by smooth 3D value noise along a rounded-box normal (the hedges).
 * Works on welded vertices so the surface stays closed, then returns smooth-shaded, non-indexed. */
function lumpy(src: THREE.BufferGeometry, amp: number, freq: number): THREE.BufferGeometry {
  src.deleteAttribute('uv'); src.deleteAttribute('normal');
  const g = mergeVertices(src, 1e-4), p = g.getAttribute('position');
  g.computeBoundingBox();
  const bb = g.boundingBox!, half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5), c = bb.getCenter(new THREE.Vector3());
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
    v.fromBufferAttribute(p, i);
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
/** The visible sky is the same HDRI that lights the scene, sampled with the same rotation, then tone mapped
 * like every other material; below the horizon it fades to a warm hazy ground. uSky blends it in from paper.
 * uSkyMap holds only the upper hemisphere (equirect v 0.5..1 as 0..1), the only part this ever samples.
 * It sits on the far plane and is drawn after every other opaque object, so the depth test runs its shader only
 * where nothing else covers the screen (all of it is opaque and writes depth, so the picture is the same as
 * painting the sky first). */
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uInvVP: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
      uSkyMap: { value: null as THREE.Texture | null }, uSkyRot: { value: new THREE.Matrix3() }, uSkyExposure: { value: 1 },
      ...inkUniforms,
    },
    vertexShader: /* glsl */ `varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${DISPLAY_GLSL}
      uniform mat4 uInvVP; uniform vec3 uCamPos; uniform float uSky; uniform vec3 uPaper;
      uniform sampler2D uSkyMap; uniform mat3 uSkyRot; uniform float uSkyExposure;
      varying vec2 vNdc;
      void main(){
        vec4 w = uInvVP * vec4(vNdc, 1.0, 1.0); vec3 d = normalize(w.xyz / w.w - uCamPos);
        vec3 r = uSkyRot * vec3(d.x, max(d.y, 0.004), d.z);
        r = normalize(r);
        vec2 uv = vec2(atan(r.z, r.x) * 0.15915494 + 0.5, (asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5) * 2.0 - 1.0);
        vec3 hdr = texture2D(uSkyMap, uv).rgb * uSkyExposure;
        // haze toward the horizon so the garden edge melts into the sky
        vec3 haze = texture2D(uSkyMap, vec2(uv.x, 0.01)).rgb * uSkyExposure;
        hdr = mix(haze, hdr, smoothstep(0.0, 0.12, d.y));
        vec3 ground = mix(haze * vec3(0.30, 0.36, 0.22), haze * 0.8, exp(d.y * 40.0));
        hdr = mix(hdr, ground, smoothstep(0.0, -0.06, d.y));
        vec3 c = inkSRGB(inkACES(hdr));
        gl_FragColor = vec4(mix(uPaper, c, uSky), 1.0);
      }`,
    depthWrite: false,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 1000; // last of the opaque objects (see-through ones are sorted after all of them)
  m.userData.noAO = true;
  return m;
}

// ---------------------------------------------------------------- floor AO map (soft contact shading)
const RAISED = ['sofa', 'armchair', 'bed', 'wardrobe', 'counter', 'fridge', 'bookcase', 'bathtub', 'toilet', 'plant', 'dresser', 'island', 'shower'];
function floorAO(d: Derived) {
  const b = d.bounds, PX = 100;
  const t = canvasTexture(Math.ceil(b.w * PX), Math.ceil(b.h * PX), (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    const poly = (pts: Vec2[], fill: string, blur: number, grow: number) => {
      g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = g.strokeStyle = fill; g.lineWidth = grow * 2;
      g.beginPath(); for (const p of pts) g.lineTo((p[0] - b.minX) * PX, (b.maxY - p[1]) * PX);
      g.closePath(); g.fill(); g.stroke(); g.restore();
    };
    // wall contact: darken a band along every wall outline; then under the furniture, darker under solid pieces
    for (const w of d.walls) poly(w.outline, 'rgba(60,50,40,0.55)', 9, 4);
    for (const f of d.furniture) {
      if (f.spec.flat) continue;
      const raised = RAISED.includes(f.spec.type);
      poly(f.footprint, raised ? 'rgba(40,32,25,0.75)' : 'rgba(40,32,25,0.35)', raised ? 7 : 12, raised ? 3 : 6);
    }
  });
  t.channel = 1;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** the rug pattern spans the rug once: UVs from the piece's own frame */
function rugUV(g: THREE.BufferGeometry, f: DerivedFurniture) {
  const p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [lx, ly] = rotate(sub([p.getX(i), -p.getZ(i)], f.spec.at), -f.angle);
    uv.set([lx / f.spec.size[0] + 0.5, ly / f.spec.size[1] + 0.5], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------------------------------------------------------------- the builder
export function buildScene(d: Derived, models: Models = new Map()): BuiltScene {
  RectAreaLightUniformsLib.init();
  const H = d.wallHeight, bm = d.bounds;
  const scene = new THREE.Scene();
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), d.cutHeight);
  const clip = [cutPlane];
  const M = makeMaterials(clip, floorAO(d));
  const inkMat = inkLineMaterial(undefined, clip), pencilMat = inkLineMaterial('#77736b');
  const planLines = new LineSet(), pencil = new LineSet(), edges = new LineSet(), treeLines = new LineSet();
  const labels: Label[] = [], ink: THREE.Object3D[] = [];

  // ---- walls: one hidden mesh per wall for the checks, and one merged shell that renders
  const wallMeshes = d.walls.map((w) => {
    const m = mesh(worldUV(merge(wallPieces(d, w).map((pc) => prism(pc.polygon, pc.bottom, pc.top)))), M.wall, true);
    m.userData.wallId = w.spec.id;
    m.visible = false;
    return m;
  });
  scene.add(...wallMeshes, mesh(merge(wallMeshes.map((m) => m.geometry)), M.wall, true));

  // ---- plan outline strokes (cut at 1.2 m) and pencil underlay
  const cutBoundary = (h?: number) => {
    const cuts = cutWallPolygons(d, h);
    return unionBoundary(cuts.map((c) => c.polygon)).map((e) => {
      const w = d.wallById.get(cuts[e.owner].wallId)!;
      return { ...e, owner: d.walls.indexOf(w), exterior: w.spec.kind === 'exterior' };
    });
  };
  for (const e of cutBoundary()) {
    planLines.add([W3(e.a, 0.004), W3(e.b, 0.004)], G.plan, e.exterior ? 2.2 : 1.7, { wobble: 0.006, seed: e.owner * 13 + Math.round(e.a[0] * 7), taper: true });
    pencil.add([W3(e.a, 0.002), W3(e.b, 0.002)], G.pencil, 1);
  }

  // ---- analytic 3D wall edges: the top and floor outlines, a vertical wherever the outline turns
  const edge = (a: P3, b: P3) => edges.add([a, b], G.edge, 1.1);
  const fullEdges = unionBoundary(d.walls.map((w) => w.outline));
  for (const e of fullEdges) edge(W3(e.a, H), W3(e.b, H));
  for (const e of cutBoundary(0.01)) edge(W3(e.a, 0), W3(e.b, 0));
  {
    const corners = new Map<string, { p: Vec2; dirs: Vec2[] }>();
    for (const e of fullEdges) {
      const dir = norm(sub(e.b, e.a));
      for (const [p, dd] of [[e.a, dir], [e.b, scale(dir, -1)]]) {
        const k = `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`, v = corners.get(k) ?? { p, dirs: [] };
        v.dirs.push(dd); corners.set(k, v);
      }
    }
    for (const v of corners.values()) if (v.dirs.length !== 2 || Math.abs(cross(v.dirs[0], v.dirs[1])) >= 1e-6) edge(W3(v.p, 0), W3(v.p, H));
  }
  // opening edges: jambs, heads, sills
  for (const w of d.walls) for (const o of w.openings) {
    const { sill, head } = o.spec, faces = [scale(w.normal, w.thickness / 2), scale(w.normal, -w.thickness / 2)];
    const levels = sill > 0 ? [head, sill] : [head];
    for (const f of faces) {
      for (const p of [o.p0, o.p1]) edge(W3(add(p, f), sill), W3(add(p, f), head));
      for (const z of levels) edge(W3(add(o.p0, f), z), W3(add(o.p1, f), z));
    }
    for (const p of [o.p0, o.p1]) for (const z of levels) edge(W3(add(p, faces[0]), z), W3(add(p, faces[1]), z));
  }

  // ---- floors (+ thresholds under door openings) and ceilings
  const floorOf = (roomId: string) => (d.roomById.get(roomId)!.spec.floor === 'tile' ? M.tileFloor : M.oakFloor);
  const floors = [
    ...d.rooms.map((r) => ({ poly: r.net, mat: floorOf(r.spec.id) })),
    ...d.openings.filter((o) => o.spec.type !== 'window').map((o) => ({ poly: o.footprint, mat: floorOf(o.spec.swingInto ?? o.rooms[0]) })),
  ];
  for (const mat of [M.oakFloor, M.tileFloor]) {
    const geos = floors.filter((f) => f.mat === mat).map((f) => planUV1(prism(f.poly, 0, 0, 't'), bm));
    if (geos.length) scene.add(mesh(merge(geos, ['position', 'normal', 'uv', 'uv1']), mat));
  }
  scene.add(mesh(merge(d.rooms.map((r) => prism(r.net, H, H, 'b'))), M.ceiling, true));

  // ---- skirting boards along each room's net outline; tiled rooms get a glazed wainscot instead
  // (a finish layer, not wall). Both break at doors and floor-length windows, the wainscot at low windows too.
  const trimGeos: THREE.BufferGeometry[] = [], tileGeos: THREE.BufferGeometry[] = [];
  const TILE_H = 1.15;
  for (const r of d.rooms) {
    const tiled = r.spec.floor === 'tile';
    for (const [p, q] of edgesOf(r.net)) {
      const L = dist(p, q), dir = norm(sub(q, p)), inward = leftOf(dir);
      const gaps = d.openings
        .filter((o) => o.rooms.includes(r.spec.id) && Math.abs(dot(sub(o.centre, p), inward)) <= 0.3 && (o.spec.type !== 'window' || o.spec.sill <= 0 || (tiled && o.spec.sill < TILE_H)))
        .map((o) => [dot(sub(o.p0, p), dir), dot(sub(o.p1, p), dir)].sort((x, y) => x - y))
        .sort((x, y) => x[0] - y[0]);
      let cur = 0;
      for (const [a, b] of [...gaps, [L, L]]) {
        if (a - cur >= 0.02) {
          const p0 = along(p, dir, cur), p1 = along(p, dir, a), t = tiled ? 0.008 : 0.014;
          (tiled ? tileGeos : trimGeos).push(prism([p0, p1, along(p1, inward, t), along(p0, inward, t)], 0, tiled ? TILE_H : 0.08));
        }
        cur = Math.max(cur, b);
      }
    }
  }
  if (tileGeos.length) scene.add(mesh(merge(tileGeos.map(worldUV)), M.wallTile));

  // ---- doors and windows
  const frameGeos: THREE.BufferGeometry[] = [], glassGeos: THREE.BufferGeometry[] = [];
  let frontDoor!: BuiltScene['frontDoor'];
  for (const w of d.walls) for (const o of w.openings) {
    const s = o.spec, ht = w.thickness / 2;
    const at = (s0: number, off: number): Vec2 => along(along(w.a, w.dir, s0), w.normal, off);
    /** a box along the wall: from a0 to a1 along it, o0 to o1 across it, z0 to z1 up */
    const box = (a0: number, a1: number, o0: number, o1: number, z0: number, z1: number) => prism([at(a0, o0), at(a1, o0), at(a1, o1), at(a0, o1)], z0, z1);
    const planLine = (off: number, width: number, z = 0.004, a0 = o.s0, a1 = o.s1) => planLines.add([W3(at(a0, off), z), W3(at(a1, off), z)], G.plan, width);
    const parts: THREE.BufferGeometry[] = [];
    if (s.type !== 'window') {
      const LT = 0.02, CW = 0.065, CT = 0.012, R = ht + 0.003; // lining thickness, casing width and thickness
      // jamb linings and head lining (inside the reveal), then casings on both faces
      parts.push(box(o.s0, o.s0 + LT, -R, R, 0, s.head), box(o.s1 - LT, o.s1, -R, R, 0, s.head), box(o.s0, o.s1, -R, R, s.head - LT, s.head));
      for (const [o0, o1] of [[ht, ht + CT], [-ht - CT, -ht]]) {
        parts.push(box(o.s0 - CW + LT, o.s0 + LT, o0, o1, 0, s.head + CW - LT), box(o.s1 - LT, o.s1 + CW - LT, o0, o1, 0, s.head + CW - LT), box(o.s0 - CW + LT, o.s1 + CW - LT, o0, o1, s.head - LT, s.head + CW - LT));
      }
      if (s.type === 'door' && o.hinge && o.swingNormal && o.leafTip) {
        // leaf, built closed in the opening along the swing-side face, then rotated about the hinge
        const LW = s.width - 2 * LT - 0.006, LTk = 0.04, LH = s.head - LT - 0.008;
        const run = norm(sub(o.leafTip, o.hinge)), into = o.swingNormal; // run: hinge -> free edge when closed
        // pivot-local plan polygon (relative to the hinge): the leaf runs from the face line back into the reveal
        const leaf = worldUV(prism([[0, 0], scale(run, LW), along(scale(run, LW), into, -LTk), scale(into, -LTk)], 0.008, 0.008 + LH));
        const handle = (off: number) => prism(rect(-0.06, -0.01, 0.06, 0.01).map((p) => add(along(scale(run, LW - 0.07), into, off), rotate(p, Math.atan2(run[1], run[0])))), 0.98, 1.0);
        const pivot = new THREE.Object3D();
        pivot.position.set(...W3(along(o.hinge, run, LT + 0.003), 0));
        // the leaf's edges ride with the pivot
        const leafEdges = new LineSet();
        leafEdges.addEdges(leaf, G.edge);
        ink.push(leafEdges.build(inkMat));
        pivot.add(mesh(leaf, s.entrance ? M.frontDoorLeaf : M.doorLeaf, true), new THREE.Mesh(merge([handle(0.03), handle(-LTk - 0.03)]), M.furniture.brass), ink[ink.length - 1]);
        // open angle: rotate "run" onto "into" (plan CCW angle == world yaw)
        const openAngle = Math.atan2(cross(run, into), dot(run, into));
        pivot.rotation.y = s.entrance ? 0 : openAngle;
        scene.add(pivot);
        if (s.entrance) frontDoor = { pivot, openAngle };
        // plan symbol: open leaf and swing arc
        planLines.add([W3(o.hinge, 0.004), W3(o.openTip!, 0.004)], G.plan, 1.6, { wobble: 0.003, seed: 3 });
        const a0 = Math.atan2(run[1], run[0]);
        planLines.add(Array.from({ length: 25 }, (_, i) => { const a = a0 + (openAngle * i) / 24; return W3(add(o.hinge!, [Math.cos(a) * s.width, Math.sin(a) * s.width]), 0.004); }), G.plan, 0.9);
      } else {
        // cased opening: dashed overhead lines across the gap on both faces
        for (const off of [ht, -ht]) for (let i = 0; i < 8; i += 2) planLine(off, 0.8, 0.004, o.s0 + ((o.s1 - o.s0) * i) / 8, o.s0 + ((o.s1 - o.s0) * (i + 1)) / 8);
      }
    } else {
      // window: frame ring, mullions, glass, sills
      const FD = 0.07, FP = 0.05, span = o.s1 - o.s0, nPanes = Math.max(1, Math.round(span / 1.1));
      parts.push(box(o.s0, o.s0 + FP, -FD / 2, FD / 2, s.sill, s.head), box(o.s1 - FP, o.s1, -FD / 2, FD / 2, s.sill, s.head), box(o.s0, o.s1, -FD / 2, FD / 2, s.head - FP, s.head), box(o.s0, o.s1, -FD / 2, FD / 2, s.sill, s.sill + FP));
      for (let i = 1; i < nPanes; i++) {
        const c = o.s0 + (span * i) / nPanes;
        parts.push(box(c - FP / 2, c + FP / 2, -FD / 2, FD / 2, s.sill + FP, s.head - FP));
      }
      if (s.sill > 0) {
        // interior sill board and exterior sill
        const inSign = dot(o.inward, w.normal) > 0 ? 1 : -1;
        parts.push(box(o.s0 - 0.03, o.s1 + 0.03, inSign * FD / 2, inSign * (ht + 0.035), s.sill - 0.025, s.sill), box(o.s0 - 0.03, o.s1 + 0.03, -inSign * FD / 2, -inSign * (ht + 0.05), s.sill - 0.04, s.sill - 0.01));
      }
      glassGeos.push(box(o.s0 + FP, o.s1 - FP, -0.004, 0.004, s.sill + FP, s.head - FP));
      // plan symbol: lines across the gap on both faces and the glass, if the cut passes through the window
      if (s.sill <= d.cutHeight && d.cutHeight < s.head) for (const [off, width] of [[ht, 1.2], [-ht, 1.2], [0, 0.8], [FD / 2, 0.6]]) planLine(off, width, s.sill + 0.003);
    }
    for (const g of parts) { frameGeos.push(g); edges.addEdges(g, G.edge, 0.8); }
  }
  const glass = new THREE.Mesh(merge(glassGeos), M.glass);
  glass.renderOrder = 1;
  scene.add(mesh(merge(trimGeos.map(worldUV)), M.trim, true), mesh(merge(frameGeos.map(worldUV)), M.trim, true), glass);

  // ---- furniture, merged per material
  const byMat = new Map<MatKey, THREE.BufferGeometry[]>();
  const furnitureParts: BuiltScene['furnitureParts'] = [];
  const modelParts: { geo: THREE.BufferGeometry; mat: THREE.Material; noShadow?: boolean }[] = [];
  const BOOKS = ['#8c3b2e', '#2f4b5e', '#c9a24a', '#e8e1d3', '#4f6b4a', '#6d4c6b', '#1f1e1c', '#b5643f', '#9fb3b8'];
  for (const f of d.furniture) {
    const id = f.spec.id;
    const addModel = (geo: THREE.BufferGeometry, src: THREE.Material, accessory: boolean, noShadow?: boolean) => {
      modelParts.push({ geo, mat: inkModelMaterial(src, clip), noShadow });
      furnitureParts.push({ id, accessory, positions: geo.getAttribute('position').array as Float32Array });
    };
    let parts = buildFurniture(f);
    const spec = FURNITURE_MODELS[f.spec.type], src = spec && models.get(spec.id);
    if (src) {
      // the model replaces the code-built body; code-built accessories stay
      for (const pm of placeModel(src, spec, f)) {
        addModel(pm.geo, pm.src, false, spec.noShadow);
        if (!spec.proxyEdges) edges.addEdges(pm.geo, G.edge, 1, 40);
      }
      if (spec.proxyEdges) for (const pt of parts) if (!pt.accessory && pt.edges !== false) edges.addEdges(pt.geo, G.edge);
      parts = parts.filter((pt) => pt.accessory);
    }
    for (const a of ACCESSORY_MODELS) {
      const asrc = a.type === f.spec.type && (!a.when || a.when(...f.spec.size)) && models.get(a.id);
      if (!asrc) continue;
      // gap: free space between the piece's back edge and the room boundary (for things hung on the wall behind it)
      const gap = distToPolygonBoundary(add(f.spec.at, rotate([0, f.spec.size[1] / 2], f.angle)), d.roomById.get(f.spec.room)!.net);
      for (const pm of placeAccessory(asrc, a, f, { ceiling: H, gap })) {
        addModel(pm.geo, pm.src, true);
        edges.addEdges(pm.geo, G.edge, 0.8, 40);
      }
    }
    parts.forEach((pt, i) => {
      if (pt.edges !== false) edges.addEdges(pt.geo, G.edge, pt.mat === 'rug' ? 0.7 : 1);
      const g = pt.mat === 'rug' ? rugUV(pt.geo, f) : worldUV(pt.geo);
      if (pt.mat === 'books') {
        const c = new THREE.Color(BOOKS[(i * 7 + id.length) % BOOKS.length]), n = g.getAttribute('position').count;
        g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
      }
      byMat.set(pt.mat, [...(byMat.get(pt.mat) ?? []), g]);
      furnitureParts.push({ id, accessory: !!pt.accessory, positions: g.getAttribute('position').array as Float32Array });
    });
  }
  for (const [k, geos] of byMat) {
    const m = mesh(merge(geos, k === 'books' ? ['position', 'normal', 'uv', 'color'] : undefined), M.furniture[k], k !== 'rug' && k !== 'glass');
    if (k === 'glass') { m.userData.noAO = true; m.renderOrder = 2; } // see-through: no AO, no sun shadow
    scene.add(m);
  }
  for (const m of mergeByMaterial(modelParts)) scene.add(m); // none in ?view=top, which loads no models

  // ---- outdoor: ground (with the pool cut out), paths, terrace, deck, pool, hedges; trees and grass in life.ts
  const pool = [bm.minX + 2.1, bm.maxY + 2.25, bm.minX + 11.1, bm.maxY + 4.85]; // x0, y0, x1, y1
  const far = rect(-300, -300, 300, 300), hole = rect(pool[0], pool[1], pool[2], pool[3]);
  scene.add(mesh(merge(far.map((p, i) => prism([p, far[(i + 1) % 4], hole[(i + 1) % 4], hole[i]], -0.03, -0.03, 't'))), M.grass));
  const front = d.openings.find((o) => o.spec.entrance)!, fw = d.wallById.get(front.wallId)!;
  const outN = front.swingNormal ? scale(front.swingNormal, -1) : fw.normal; // away from the hall
  const p0 = along(front.p0, fw.dir, -0.25), p1 = along(front.p1, fw.dir, 0.25);
  const path = [p0, p1, along(p1, outN, 7), along(p0, outN, 7)];
  const terrace = rect(bm.minX - 2.8, bm.minY, bm.minX, bm.maxY + 1.9), deck = rect(bm.minX, bm.maxY, bm.maxX, bm.maxY + 1.9);
  scene.add(mesh(merge([path, terrace, deck].map((poly) => worldUV(prism(poly, -0.03, -0.004)))), M.paving), buildPool(pool, M.paving));
  const hy = bm.minY - 7.5, gapA = Math.min(p0[0], p1[0]) - 0.3, gapB = Math.max(p0[0], p1[0]) + 0.3;
  const hedge = (x: number, y: number, w: number, dd: number) => {
    const g = new THREE.BoxGeometry(w, 1.13, dd, Math.max(2, Math.round(w / 0.25)), 5, Math.max(2, Math.round(dd / 0.25)));
    g.translate(...planToWorld(x, y, 1.13 / 2 - 0.03));
    return worldUV(lumpy(g, 0.08, 2.7));
  };
  scene.add(mesh(merge([
    hedge((bm.minX - 6 + gapA) / 2, hy, gapA - (bm.minX - 6), 0.7), hedge((gapB + bm.maxX + 6) / 2, hy, bm.maxX + 6 - gapB, 0.7), hedge(bm.minX - 6.35, (hy + bm.maxY + 6) / 2, 0.7, bm.maxY + 6 - hy),
  ]), M.hedge, true));
  const life = buildLife(d, {
    clip, bark: M.bark,
    keepClear: [path, terrace, deck, rect(pool[0] - 0.5, pool[1] - 0.5, pool[2] + 0.5, pool[3] + 0.5), rect(bm.minX - 6.9, hy - 0.5, bm.maxX + 6.5, hy + 0.5), rect(bm.minX - 6.9, hy, bm.minX - 5.8, bm.maxY + 6.5)],
  });
  scene.add(life.outdoor, life.indoor, buildBirds([(bm.minX + bm.maxX) / 2, (bm.minY + bm.maxY) / 2]));

  // ---- sheet: dimensions, labels, border, title block, north arrow, scale bar
  const sheet = { minX: bm.minX - 2.5, minY: bm.minY - 4.3, maxX: bm.maxX + 2.5, maxY: bm.maxY + 2.4 };
  const core = { minX: bm.minX - 1.7, minY: bm.minY - 1.7, maxX: bm.maxX + 1.7, maxY: bm.maxY + 1.7 };
  drawDimensions(d, planLines, labels);
  drawRoomLabels(d, labels);
  drawCanopies(life.canopies, sheet, drawSheet(d, sheet, planLines, labels), treeLines);

  // ---- lights
  // the shell, inset 5 cm so exterior wall faces count as outside
  inkUniforms.uShellMin.value.set(bm.minX + 0.05, -bm.maxY + 0.05);
  inkUniforms.uShellMax.value.set(bm.maxX - 0.05, -bm.minY - 0.05);
  inkUniforms.uShellTop.value = H + 0.01;
  inkUniforms.uIndoorEnv.value = 0.3;
  const lit = <T extends THREE.Light>(light: T, at: Vec2, z: number) => {
    light.position.set(...W3(at, z));
    light.userData.base = light.intensity;
    scene.add(light);
    return light;
  };
  const centre: Vec2 = [(bm.minX + bm.maxX) / 2, (bm.minY + bm.maxY) / 2];
  // the sun: aimed at the middle of the house; its direction, colour and strength come from the mood (mood.ts)
  const sun = lit(new THREE.DirectionalLight('#ffd9ad', 3.4), add(centre, [-30, -20]), 16);
  sun.target.position.set(...W3(centre, 0));
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(TIER.shadowMap); // tier.ts: 2048 live, 4096 video
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 90 });
  // the filter radius counts shadow-map texels: the tier scales it with the map so edges blur the same distance
  Object.assign(sun.shadow, { bias: -0.0003, normalBias: 0.02, radius: TIER.shadowRadius });
  scene.add(sun.target);
  const hemi = new THREE.HemisphereLight('#d6e4f2', '#a08a6c', 0.25);
  scene.add(hemi);
  // soft sky light through each window (no shadows); luminance falls with glazing area so a wall of glass
  // does not light the room like a floodlight
  const windows = d.openings.filter((o) => o.spec.type === 'window').map((o) => {
    const wdt = o.spec.width, hgt = o.spec.head - o.spec.sill, mid = (o.spec.sill + o.spec.head) / 2;
    const c = along(o.centre, o.inward, d.wallById.get(o.wallId)!.thickness / 2 + 0.02);
    const ra = lit(new THREE.RectAreaLight('#fff1dc', (o.spec.id === 'win_bath' ? 3 : 2.2) * Math.min(1, Math.max(0.42, Math.sqrt(4.5 / (wdt * hgt)))), wdt, hgt), c, mid);
    ra.lookAt(...W3(add(c, o.inward), mid));
    return ra;
  });
  // lamps: the floor lamp, the bedside lamps (under their shades: furniture.ts bedside, shade centre at local
  // (0.06, 0.04), h + 0.33) and the pendant over the dining table (its globe hangs about 0.75 m below the ceiling)
  const lamps = d.furniture.flatMap((f) => {
    const h = f.spec.size[2];
    if (f.spec.type === 'floor_lamp') return [lit(new THREE.PointLight('#ffc98a', 1.6, 6, 2), f.spec.at, h - 0.2)];
    if (f.spec.type === 'bedside') return [lit(new THREE.PointLight('#ffc27a', 0.9, 4.5, 2), add(f.spec.at, rotate([0.06, 0.04], f.angle)), h + 0.33)];
    if (f.spec.type === 'table') return [lit(new THREE.PointLight('#ffcf8f', 2.2, 6, 2), f.spec.at, H - 0.8)];
    return [];
  });
  // ceiling panels in the rooms with little daylight
  const panels = ([['hall', 2.4], ['bath', 2.6], ['ensuite', 2.6]] as const).flatMap(([id, power]) => {
    const c = d.roomById.get(id)?.centroid;
    if (!c) return [];
    const hl = lit(new THREE.RectAreaLight('#ffe9cf', power, 0.6, 0.6), c, H - 0.01);
    hl.lookAt(...W3(c, 0));
    return [hl];
  });

  // ---- ink objects: plan lines over pencil and tree symbols (which sit behind the architecture), 3D edges on
  // top; dimension and sheet text is depth-tested (walls hide it like they hide its lines), room names draw on top
  ink.push(
    planLines.build(inkMat, 3), pencil.build(pencilMat, 2), edges.build(inkMat, 4), treeLines.build(pencilMat, 2),
    buildLabels(labels.filter((l) => !l.room)), buildLabels(labels.filter((l) => l.room), true),
  );
  const sky = makeSky();
  scene.add(...ink.filter((o) => !o.parent), sky);

  // ---- ?view=top: walls above the cut in white, the cut itself (back faces) in black
  const topMaterial = new THREE.ShaderMaterial({
    vertexShader: `#include <clipping_planes_pars_vertex>
void main(){ vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
#include <clipping_planes_vertex>
}`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
void main(){
#include <clipping_planes_fragment>
gl_FragColor = gl_FrontFacing ? vec4(1.0) : vec4(0.0, 0.0, 0.0, 1.0); }`,
    side: THREE.DoubleSide, clipping: true, clippingPlanes: clip,
  });

  return { scene, cutPlane, wallMeshes, frontDoor, sun, ink, sky, sheet, core, topMaterial, furnitureParts, lights: { hemi, windows, lamps, panels, shade: M.furniture.shade } };
}

// ---------------------------------------------------------------- annotation drawing
const fmt = (v: number) => v.toFixed(2);

function drawDimensions(d: Derived, lines: LineSet, labels: Label[]) {
  const b = d.bounds;
  for (const [chain, side] of [[0, 'S'], [1, 'N'], [2, 'W'], [4, 'E']] as const) {
    const c = d.plan.dimensionChains[chain];
    if (!c) continue;
    const alongX = c.axis === 'x', k = alongX ? 0 : 1, start = alongX ? b.minX : b.minY;
    const outward = side === 'S' || side === 'W' ? -1 : 1, wall = { S: b.minY, N: b.maxY, W: b.minX, E: b.maxX }[side];
    const base = wall + outward * 0.75, base2 = wall + outward * 1.3;
    const P = (s: number, o: number): Vec2 => (alongX ? [s, o] : [o, s]);
    const line = (a: Vec2, b: Vec2, width: number) => lines.add([W3(a, 0.004), W3(b, 0.004)], G.anno, width);
    const stops = [start], texts: { mid: number; text: string }[] = [];
    let cur = start;
    for (const it of c.items) {
      const [kind, id] = it.split(':'), room = d.roomById.get(id);
      const len = kind === 'wall' ? d.wallById.get(id)!.thickness : room!.clear[k];
      if (kind === 'room') texts.push({ mid: cur + len / 2, text: fmt(room!.spec.expect.clear[k]) });
      stops.push((cur += len));
    }
    // a dimension line with a tick at each stop and an extension line from near the wall to past the line
    const tier = (o: number, ts: number[]) => {
      line(P(start - 0.15, o), P(cur + 0.15, o), 0.8);
      for (const s of ts) {
        const [x, y] = P(s, o);
        line([x - 0.09, y - 0.09], [x + 0.09, y + 0.09], 1.4);
        line(P(s, wall + outward * 0.2), P(s, o + outward * 0.12), 0.6);
      }
    };
    tier(base, stops);
    tier(base2, [start, cur]);
    const rotation = alongX ? 0 : Math.PI / 2;
    for (const t of texts) labels.push({ text: t.text, at: P(t.mid, base - outward * 0.2), size: 0.16, rotation, weight: 500 });
    labels.push({ text: fmt(d.plan.overall.outside[k]), at: P((start + cur) / 2, base2 - outward * 0.2), size: 0.18, rotation, weight: 600 });
  }
}

function drawRoomLabels(d: Derived, labels: Label[]) {
  for (const r of d.rooms) {
    // size: as large as the room allows (long names shrink to fit 70 % of the clear width)
    const EM = 0.76; // average advance per character, in ems, including letter spacing
    const size = Math.min(r.clear[0] > 2 ? 0.24 : 0.17, (Math.min(r.clear[0], r.clear[1]) * 0.7) / (r.spec.label.length * EM));
    const halfW = (r.spec.label.length * EM * size) / 2 + 0.08;
    const top = size * 1.45, bottom = size * 1.15; // name above the anchor, area below
    // obstacles: furniture and the door swings into this room
    const obstacles = [
      ...d.furniture.filter((f) => f.spec.room === r.spec.id && !f.spec.flat).map((f) => f.footprint),
      ...d.openings.filter((o) => o.spec.type === 'door' && o.hinge && (o.spec.swingInto ?? o.rooms[0]) === r.spec.id).map((o) => doorSwingPolygon(o)),
    ];
    // best anchor: the whole text box clear of walls and obstacles, then close to the room centre. The score is
    // min(clearance, 0.6) less a centre penalty, so a cell (or a cell part-way through its samples) whose bound
    // cannot beat the best so far is dropped at once; ties keep the first, so the result is unchanged
    let best: Vec2 = r.centroid, bestScore = -Infinity;
    const { minX, minY, maxX, maxY } = bbox(r.net), boxes = obstacles.map(bbox);
    for (let x = minX; x <= maxX; x += 0.05) cell: for (let y = minY; y <= maxY; y += 0.05) {
      const penalty = dist([x, y], r.centroid) * 0.04;
      if (0.6 - penalty <= bestScore) continue;
      let m = Infinity;
      for (let u = -1; u <= 1.0001 && m > -1; u += 0.25) for (let v = 0; v <= 1.0001; v += 0.5) {
        const q: Vec2 = [x + u * halfW, y - bottom + v * (top + bottom)];
        if (!pointInPolygon(q, r.net)) { m = -1; break; }
        m = Math.min(m, distToPolygonBoundary(q, r.net));
        for (let i = 0; i < obstacles.length; i++) {
          // an obstacle whose box is already farther than m cannot lower it (the margin covers rounding)
          const b = boxes[i], gx = Math.max(b.minX - q[0], 0, q[0] - b.maxX), gy = Math.max(b.minY - q[1], 0, q[1] - b.maxY);
          if (Math.hypot(gx, gy) > m + 1e-9) continue;
          m = Math.min(m, pointInPolygon(q, obstacles[i]) ? -1 : distToPolygonBoundary(q, obstacles[i]));
        }
        if (Math.min(m, 0.6) - penalty <= bestScore) continue cell;
      }
      const score = Math.min(m, 0.6) - penalty;
      if (score > bestScore) { bestScore = score; best = [x, y]; }
    }
    // room names belong to the drawing layer: drawn on top so a table top never hides half a word
    labels.push({ text: r.spec.label, at: [best[0], best[1] + size * 0.75], size, weight: 600, spacing: 0.14, room: true });
    labels.push({ text: `${fmt(r.spec.expect.netArea)} m²`, at: [best[0], best[1] - size * 0.55], size: size * 0.72, weight: 400, italic: true, room: true });
  }
}

/** border, title block, scale bar and north arrow; returns the boxes they occupy (kept clear of tree symbols) */
function drawSheet(d: Derived, s: Bounds, lines: LineSet, labels: Label[]): Bounds[] {
  // above the pool coping (top at +0.03), which the top border crosses
  const line = (width: number, ...pts: Vec2[]) => lines.add(pts.map((p) => W3(p, 0.04)), G.anno, width);
  const frame = (x0: number, y0: number, x1: number, y1: number, w: number) => line(w, ...rect(x0, y0, x1, y1), [x0, y0]);
  const text = (text: string, x: number, y: number, size: number, weight = 500, align: Label['align'] = 'left', italic = false, spacing = 0.06) => labels.push({ text, at: [x, y], size, weight, align, italic, spacing });
  frame(s.minX, s.minY, s.maxX, s.maxY, 1.6);
  frame(s.minX + 0.12, s.minY + 0.12, s.maxX - 0.12, s.maxY - 0.12, 0.7);
  // title block, bottom right
  const tx = s.maxX - 5.6, ty = s.minY + 0.35, tx1 = s.maxX - 0.35;
  frame(tx, ty, tx1, s.minY + 2.35, 1.2);
  for (const y of [ty + 1.25, ty + 0.6]) line(0.7, [tx, y], [tx1, y]);
  line(0.7, [tx + 3.4, ty], [tx + 3.4, ty + 0.6]);
  const netTotal = d.rooms.reduce((a, r) => a + r.spec.expect.netArea, 0), out = d.plan.overall.outside;
  text(d.plan.meta.name.toUpperCase(), tx + 0.2, ty + 1.62, 0.26, 700, 'left', false, 0.1);
  text('Three-bedroom garden house  ·  ground-floor plan', tx + 0.2, ty + 0.92, 0.15, 400, 'left', true);
  text(`Net internal ${fmt(netTotal)} m²  ·  gross ${fmt(out[0] * out[1])} m²  ·  metres`, tx + 0.2, ty + 0.3, 0.12, 400);
  text('A-101', tx + 4.35, ty + 0.3, 0.17, 700, 'center');
  // scale bar, bottom left: 0-5 m, alternate metres hatched
  const bx = s.minX + 0.6, by = s.minY + 0.75;
  for (let i = 0; i <= 5; i++) {
    line(1, [bx + i, by], [bx + i, by + 0.14]);
    text(`${i}`, bx + i, by + 0.36, 0.13, 500, 'center');
    if (i === 5) break;
    line(1, [bx + i, by], [bx + i + 1, by]);
    line(1, [bx + i, by + 0.14], [bx + i + 1, by + 0.14]);
    if (i % 2 === 0) for (let k = 0; k < 10; k++) line(0.8, [bx + i + k * 0.1, by], [bx + i + k * 0.1 + 0.1, by + 0.14]);
  }
  text('m', bx + 5.3, by + 0.07, 0.13, 500, 'left');
  // north arrow, left of the title block: a circle, an arrowhead outline, its west half hatched
  const nx = tx - 1.1, ny = s.minY + 1.35;
  line(1, ...Array.from({ length: 41 }, (_, i): Vec2 => { const a = (i / 40) * Math.PI * 2; return [nx + Math.cos(a) * 0.5, ny + Math.sin(a) * 0.5]; }));
  line(1.2, [nx, ny - 0.62], [nx + 0.2, ny - 0.3], [nx, ny + 0.62], [nx - 0.2, ny - 0.3], [nx, ny - 0.62]);
  for (let k = 1; k < 8; k++) { const t = k / 8, y = ny - 0.62 + 1.24 * t; line(0.8, [nx, y], [nx - 0.2 * (t < 0.26 ? t / 0.26 : (1 - t) / 0.74), y - 0.02]); }
  text('N', nx, ny + 0.86, 0.22, 700, 'center');
  return [
    { minX: tx, minY: ty, maxX: tx1, maxY: s.minY + 2.35 },
    { minX: bx - 0.3, minY: by - 0.15, maxX: bx + 5.6, maxY: by + 0.55 },
    { minX: nx - 0.6, minY: ny - 0.75, maxX: nx + 0.6, maxY: ny + 1.05 },
  ];
}

/** Trees as a site plan draws them: a scalloped canopy outline and a small trunk circle, inside the sheet
 * border and clear of the sheet furniture. They fade out as the real trees grow in (LINE_GROUP.canopy). */
function drawCanopies(canopies: { at: Vec2; r: number }[], sheet: Bounds, keepOut: Bounds[], lines: LineSet) {
  const within = (p: Vec2, b: Bounds, m: number) => p[0] > b.minX + m && p[0] < b.maxX - m && p[1] > b.minY + m && p[1] < b.maxY - m;
  const inside = (p: Vec2) => within(p, sheet, 0.2) && !keepOut.some((b) => within(p, b, -0.12)); // clear of the inner border line
  // a circle of n steps; with lobes, rounded scallops with notches between
  const ring = (c: Vec2, r: number, n: number, lobes = 0) => Array.from({ length: n + 1 }, (_, i): Vec2 => {
    const a = (i / n) * Math.PI * 2, rr = lobes ? r * (0.93 + 0.07 * Math.abs(Math.sin((lobes * a) / 2))) : r;
    return [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr];
  });
  const draw = (pts: Vec2[], width: number) => lines.add(pts.map((p) => W3(p, 0.004)), G.canopy, width);
  for (const c of canopies) {
    // the outline, kept to the runs that lie on the sheet; a scrap shorter than 2 m reads as a stray mark
    let run: Vec2[] = [];
    for (const p of [...ring(c.at, c.r, 360, Math.max(7, Math.round((2 * Math.PI * c.r) / 1.3))), null]) {
      if (p && inside(p)) { run.push(p); continue; }
      if (run.reduce((L, q, i) => L + (i ? dist(run[i - 1], q) : 0), 0) >= 2) draw(run, 1.1);
      run = [];
    }
    // the trunk, only where it is wholly on the sheet
    const trunk = ring(c.at, 0.14, 24);
    if (trunk.every(inside)) draw(trunk, 1);
  }
}
