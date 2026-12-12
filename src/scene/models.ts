// Poly Haven furniture models, fitted into their plan.json boxes. A model is turned so its front faces the
// plan's front (-y) and its width runs along x, then scaled per axis to exactly the plan size, so the
// furniture checks measure the same box the plan states. Materials are the model's own PBR maps, wrapped
// by the ink shader like every other surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DerivedFurniture } from '../plan/derive';
import { add, rotate } from '../plan/geom';
import { planToWorld } from '../plan/axes';
import { gltfModel } from './assets';
import { inkify } from './ink';
import { mesh } from './prism';

export interface ModelSpec {
  id: string;
  res: '1k' | '2k';
  /** degrees about up, applied in model space so the front faces +z (glTF) and the width runs along x */
  yaw?: number;
  /** take the ink edges from the code-built stand-in instead of the model's own (foliage) */
  proxyEdges?: boolean;
  /** skip the sun's shadow pass (very dense models; their shadow is a small soft blot anyway) */
  noShadow?: boolean;
}

/** furniture types drawn with a model; every other type stays code-built (furniture.ts) */
export const FURNITURE_MODELS: Record<string, ModelSpec> = {
  armchair: { id: 'modern_arm_chair_01', res: '2k' },
  chair: { id: 'dining_chair_02', res: '2k' },
  coffee_table: { id: 'modern_coffee_table_01', res: '2k', yaw: 90 },
  plant: { id: 'potted_plant_01', res: '2k', proxyEdges: true, noShadow: true },
  bedside: { id: 'side_table_01', res: '2k' },
};

/** what an accessory may place itself by: the ceiling height and the free space behind the piece */
type Ctx = { ceiling: number; gap: number };
/** Accessories: small models set on or above a piece of furniture, in its local frame (x across the width,
 * y toward the back, z up from the floor). They keep their own proportions (uniform scale) and are not
 * part of the furniture's plan box. */
export interface AccessorySpec {
  type: string;
  id: string;
  res: '1k' | '2k';
  /** local position of the model's bottom centre */
  at: (w: number, d: number, h: number, ctx: Ctx) => [number, number, number];
  /** degrees about up in the furniture frame; 0 = the model's front faces the furniture's front */
  yaw?: number;
  scale?: number;
  /** only on pieces this test accepts (width, depth, height) */
  when?: (w: number, d: number, h: number) => boolean;
}

export const ACCESSORY_MODELS: AccessorySpec[] = [
  { type: 'sofa', id: 'throw_pillows_01', res: '2k', at: (w, d) => [-w / 2 + 0.62, d / 2 - 0.36, 0.5], scale: 0.85 },
  { type: 'bed', id: 'throw_pillows_01', res: '2k', at: (_w, d) => [0, d / 2 - 0.62, 0.55], scale: 0.85, when: (w) => w >= 1.3 },
  { type: 'bed', id: 'hanging_picture_frame_02', res: '1k', at: (_w, d, _h, c) => [0, d / 2 + c.gap - 0.04, 1.22], scale: 1.25 },
  { type: 'table', id: 'modern_ceiling_lamp_01', res: '1k', at: (_w, _d, _h, c) => [0, 0, c.ceiling - 1.173] },
  { type: 'table', id: 'ceramic_vase_01', res: '1k', at: (_w, _d, h) => [0.1, 0.05, h], scale: 0.8 },
  { type: 'coffee_table', id: 'ceramic_vase_03', res: '1k', at: (w, _d, h) => [w / 2 - 0.2, 0.08, h], scale: 0.7 },
  { type: 'console', id: 'ceramic_vase_03', res: '1k', at: (_w, _d, h) => [0.25, 0.02, h] },
  { type: 'dresser', id: 'potted_plant_04', res: '1k', at: (w, _d, h) => [-w / 2 + 0.25, 0.04, h], scale: 1.3 },
  { type: 'dresser', id: 'standing_picture_frame_01', res: '1k', at: (_w, _d, h) => [0.3, 0.1, h], yaw: -90 + 12 },
  { type: 'counter', id: 'potted_plant_04', res: '1k', at: (_w, d, h) => [-1.2, d / 2 - 0.15, h] },
  { type: 'vanity', id: 'potted_plant_04', res: '1k', at: (w, d, h) => [w / 2 - 0.1, d / 2 - 0.1, h], scale: 0.8 },
];

export interface PlacedPart { geo: THREE.BufferGeometry; src: THREE.Material }
export type Models = Map<string, THREE.Group>;

export async function loadModels(): Promise<Models> {
  const want = new Map([...Object.values(FURNITURE_MODELS), ...ACCESSORY_MODELS].map((s) => [s.id, s.res]));
  return new Map(await Promise.all([...want].map(async ([id, res]) => [id, await gltfModel(id, res)] as const)));
}

const M4 = () => new THREE.Matrix4(), DEG = Math.PI / 180;
/** geo.applyMatrix4(m) for plain float positions and normals: the same arithmetic as three's Vector3, so the same
 * floats, without its per-vertex method calls or its bounds recomputed after every step (the caller computes the
 * bounds it needs). WebKit runs three's version slowly: placing the models took 1.7 s of an M4 Pro's start. */
function transform(geo: THREE.BufferGeometry, m: THREE.Matrix4) {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const plain = (a: unknown) => a instanceof THREE.BufferAttribute && a.itemSize === 3 && !a.normalized && a.array instanceof Float32Array;
  if (!plain(pos) || (nor && !plain(nor)) || geo.getAttribute('tangent')) { geo.applyMatrix4(m); return; }
  const e = m.elements, p = pos.array as Float32Array;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    p[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    p[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    p[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  if (nor) {
    const k = new THREE.Matrix3().getNormalMatrix(m).elements, n = nor.array as Float32Array;
    for (let i = 0; i < n.length; i += 3) {
      const x = n[i], y = n[i + 1], z = n[i + 2];
      const tx = k[0] * x + k[3] * y + k[6] * z, ty = k[1] * x + k[4] * y + k[7] * z, tz = k[2] * x + k[5] * y + k[8] * z;
      const s = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1);
      n[i] = tx * s; n[i + 1] = ty * s; n[i + 2] = tz * s;
    }
  }
}
/** The model's meshes in world space: turned by `yaw` in model space, moved so the bottom centre of its
 * bounding box is the origin, then taken through `steps` (which may read that box's size) in order. */
function place(src: THREE.Group, yaw: number, steps: (size: THREE.Vector3) => THREE.Matrix4[]): PlacedPart[] {
  src.updateMatrixWorld(true);
  const out: PlacedPart[] = [], box = new THREE.Box3(), pre = M4().makeRotationY(yaw * DEG);
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry.clone();
    transform(geo, m.matrixWorld); transform(geo, pre);
    geo.computeBoundingBox();
    box.union(geo.boundingBox!);
    out.push({ geo, src: m.material as THREE.Material });
  });
  const c = box.getCenter(new THREE.Vector3());
  const fit = steps(box.getSize(new THREE.Vector3())).reduce((m, s) => m.premultiply(s), M4().makeTranslation(-c.x, -box.min.y, -c.z));
  for (const p of out) {
    transform(p.geo, fit);
    p.geo.computeBoundingBox();
    if (p.geo.boundingSphere) p.geo.computeBoundingSphere();
  }
  return out;
}

/** the model's meshes, fitted to the furniture's plan box (plan CCW = world rotation about +y) */
export function placeModel(src: THREE.Group, spec: ModelSpec, f: DerivedFurniture): PlacedPart[] {
  const [w, d, h] = f.spec.size;
  return place(src, spec.yaw ?? 0, (size) => [M4().makeScale(w / size.x, h / size.y, d / size.z), M4().makeRotationY(f.angle), M4().makeTranslation(...planToWorld(...f.spec.at, 0))]);
}

/** an accessory in world space */
export function placeAccessory(src: THREE.Group, a: AccessorySpec, f: DerivedFurniture, ctx: Ctx): PlacedPart[] {
  const [lx, ly, z] = a.at(...f.spec.size, ctx), s = a.scale ?? 1;
  return place(src, 0, () => [M4().makeScale(s, s, s), M4().makeRotationY((a.yaw ?? 0) * DEG + f.angle), M4().makeTranslation(...planToWorld(...add(f.spec.at, rotate([lx, ly], f.angle)), z))]);
}

const wrapped = new Map<THREE.Material, THREE.Material>();
/** the model's material with the cut plane and the ink look (shared across every copy of a model) */
export function inkModelMaterial(src: THREE.Material, clip: THREE.Plane[]): THREE.Material {
  let m = wrapped.get(src);
  if (!m) {
    const c = src.clone() as THREE.MeshStandardMaterial;
    c.clippingPlanes = clip;
    if (/glass/i.test(src.name)) { c.transparent = true; c.opacity = 0.12; c.depthWrite = false; c.roughness = 0.03; c.metalness = 0; }
    c.polygonOffset = true; c.polygonOffsetFactor = 1; c.polygonOffsetUnits = 1;
    wrapped.set(src, (m = inkify(c)));
  }
  return m;
}

/** merge every placed copy that shares a material into one mesh */
export function mergeByMaterial(parts: { geo: THREE.BufferGeometry; mat: THREE.Material; noShadow?: boolean }[]) {
  const by = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  for (const p of parts) {
    const e = by.get(p.mat) ?? { geos: [], cast: true };
    e.geos.push(p.geo); e.cast &&= !p.noShadow;
    by.set(p.mat, e);
  }
  return [...by].map(([mat, e]) => mesh(e.geos.length === 1 ? e.geos[0] : mergeGeometries(e.geos, false)!, mat, e.cast));
}
