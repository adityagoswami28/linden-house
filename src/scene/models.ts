// Poly Haven furniture models, fitted into their plan.json boxes. A model is turned so its front faces the
// plan's front (-y) and its width runs along x, then scaled per axis to exactly the plan size, so the
// furniture checks measure the same box the plan states. Materials are the model's own PBR maps, wrapped
// by the ink shader like every other surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DerivedFurniture } from '../plan/derive';
import { planToWorld } from '../plan/axes';
import { gltfModel } from './assets';
import { inkify } from './ink';

export interface ModelSpec {
  id: string;
  res: '1k' | '2k';
  /** degrees about up, applied in model space so the front faces +z (glTF) and the width runs along x */
  yaw?: number;
  /** draw the plan pen from the code-built stand-in instead of the model's own edges (foliage) */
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

/** Accessories: small models set on or above a piece of furniture, in its local frame (x across the width,
 * y toward the back, z up from the floor). They keep their own proportions (uniform scale) and are not
 * part of the furniture's plan box. */
export interface AccessorySpec {
  type: string;
  id: string;
  res: '1k' | '2k';
  /** local position of the model's bottom centre; gap = free space between the piece's back and the wall */
  at: (w: number, d: number, h: number, ctx: { ceiling: number; gap: number }) => [number, number, number];
  /** degrees about up in the furniture frame; 0 = the model's front faces the furniture's front */
  yaw?: number;
  /** degrees about the furniture's x axis (lean back) */
  tilt?: number;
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
  const want = new Map<string, '1k' | '2k'>();
  for (const s of Object.values(FURNITURE_MODELS)) want.set(s.id, s.res);
  for (const s of ACCESSORY_MODELS) want.set(s.id, s.res);
  const ids = [...want.keys()];
  const groups = await Promise.all(ids.map((id) => gltfModel(id, want.get(id)!)));
  return new Map(ids.map((id, i) => [id, groups[i]]));
}

function worldParts(src: THREE.Group, pre: THREE.Matrix4) {
  src.updateMatrixWorld(true);
  const out: PlacedPart[] = [];
  const box = new THREE.Box3();
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld).applyMatrix4(pre);
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    out.push({ geo: g, src: m.material as THREE.Material });
  });
  return { out, box };
}

/** an accessory in world space */
export function placeAccessory(src: THREE.Group, a: AccessorySpec, f: DerivedFurniture, ctx: { ceiling: number; gap: number }): PlacedPart[] {
  const { out, box } = worldParts(src, new THREE.Matrix4());
  const c = box.getCenter(new THREE.Vector3());
  const [w, d, h] = f.spec.size;
  const [lx, ly, z] = a.at(w, d, h, ctx);
  const p = [f.spec.at[0] + Math.cos(f.angle) * lx - Math.sin(f.angle) * ly, f.spec.at[1] + Math.sin(f.angle) * lx + Math.cos(f.angle) * ly];
  const s = a.scale ?? 1;
  const m = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)
    .premultiply(new THREE.Matrix4().makeScale(s, s, s))
    .premultiply(new THREE.Matrix4().makeRotationX((-(a.tilt ?? 0) * Math.PI) / 180))
    .premultiply(new THREE.Matrix4().makeRotationY(((a.yaw ?? 0) * Math.PI) / 180 + f.angle))
    .premultiply(new THREE.Matrix4().makeTranslation(...planToWorld(p[0], p[1], z)));
  for (const q of out) { q.geo.applyMatrix4(m); q.geo.computeBoundingBox(); q.geo.computeBoundingSphere(); }
  return out;
}


/** the model's meshes in world space, fitted to the furniture's plan box */
export function placeModel(src: THREE.Group, spec: ModelSpec, f: DerivedFurniture): PlacedPart[] {
  const { out, box } = worldParts(src, new THREE.Matrix4().makeRotationY(((spec.yaw ?? 0) * Math.PI) / 180));
  const [w, d, h] = f.spec.size;
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const fit = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)
    .premultiply(new THREE.Matrix4().makeScale(w / size.x, h / size.y, d / size.z))
    .premultiply(new THREE.Matrix4().makeRotationY(f.angle)) // plan CCW = world rotation about +y
    .premultiply(new THREE.Matrix4().makeTranslation(...planToWorld(f.spec.at[0], f.spec.at[1], 0)));
  for (const p of out) { p.geo.applyMatrix4(fit); p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); }
  return out;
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
    m = inkify(c, {});
    wrapped.set(src, m);
  }
  return m;
}

/** merge every placed copy that shares a material into one mesh */
export function mergeByMaterial(parts: { geo: THREE.BufferGeometry; mat: THREE.Material; noShadow?: boolean }[]) {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const noShadow = new Set<THREE.Material>();
  for (const p of parts) { const l = by.get(p.mat) ?? []; l.push(p.geo); by.set(p.mat, l); if (p.noShadow) noShadow.add(p.mat); }
  const meshes: THREE.Mesh[] = [];
  for (const [mat, geos] of by) {
    const g = geos.length === 1 ? geos[0] : mergeGeometries(geos.map((x) => (x.index ? x : x)), false)!;
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = !noShadow.has(mat); mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}
