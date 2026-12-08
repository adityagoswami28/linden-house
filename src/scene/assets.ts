// CC0 Poly Haven assets stored in the repo (public/assets/ph, fetched by scripts/fetch-assets.mjs).
// Everything loads through one LoadingManager so the loader screen can show real progress and boot can
// wait for every texture before compiling and uploading.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = `${import.meta.env.BASE_URL}assets/ph`;

export const manager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(manager);
const hdrLoader = new HDRLoader(manager);
const gltfLoader = new GLTFLoader(manager);

let anisotropy = 8;
export function setAnisotropy(a: number) { anisotropy = a; }

const pending: Promise<unknown>[] = [];
/** resolves when every asset requested so far has loaded */
export function allLoaded() { return Promise.all(pending); }

/** progress 0..1 across everything requested */
export function onProgress(cb: (f: number) => void) {
  manager.onProgress = (_url, loaded, total) => cb(total ? loaded / total : 1);
}

function load(url: string, srgb: boolean, onLoad?: (t: THREE.Texture) => void): THREE.Texture {
  let done!: () => void, fail!: (e: unknown) => void;
  pending.push(new Promise<void>((res, rej) => { done = res; fail = rej; }));
  const t = texLoader.load(url, (tt) => { onLoad?.(tt); done(); }, undefined, (e) => fail(new Error(`failed to load ${url}: ${String(e)}`)));
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

export interface PBR {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  /** packed: R = ambient occlusion, G = roughness, B = metalness */
  arm: THREE.Texture;
  /** mean luminance of the diffuse map, for tinting (filled in once the image is in) */
  mean: { value: number };
}

const cache = new Map<string, PBR>();
/** a Poly Haven texture set, tiled so one repeat covers `metres` (UVs are world metres) */
export function pbr(id: string, res: '1k' | '2k', metres: number, rotate = 0): PBR {
  const key = `${id}:${res}:${metres}:${rotate}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dir = `${BASE}/tex/${id}/${id}`;
  const mean = { value: 0.5 };
  // mean linear luminance of the diffuse map, so fabrics can be re-coloured without changing brightness
  const measure = (t: THREE.Texture) => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d')!; g.drawImage(t.image as CanvasImageSource, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    mean.value = s / 256;
  };
  const set: PBR = {
    map: load(`${dir}_diff_${res}.jpg`, true, measure),
    normalMap: load(`${dir}_nor_gl_${res}.jpg`, false),
    arm: load(`${dir}_arm_${res}.jpg`, false),
    mean,
  };
  for (const t of [set.map, set.normalMap, set.arm]) { t.repeat.set(1 / metres, 1 / metres); t.rotation = rotate; }
  cache.set(key, set);
  return set;
}

/** an equirectangular sky HDRI (linear float) */
export function hdri(id: string, res: '2k' | '4k'): Promise<THREE.DataTexture> {
  const p = new Promise<THREE.DataTexture>((resolve, reject) => {
    hdrLoader.load(`${BASE}/hdri/${id}_${res}.hdr`, (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.LinearSRGBColorSpace;
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      resolve(t);
    }, undefined, reject);
  });
  pending.push(p);
  return p;
}

/** a Poly Haven glTF model (its own PBR textures come with it) */
export function gltfModel(id: string, res: '1k' | '2k'): Promise<THREE.Group> {
  const p = gltfLoader.loadAsync(`${BASE}/models/${id}/${id}_${res}.gltf`).then((g) => {
    g.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m) return;
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t) t.anisotropy = anisotropy;
    });
    return g.scene;
  });
  pending.push(p);
  return p;
}

/** Sky moods: the HDRI, where its sun is (measured from the file: u of the brightest texel), and how the
 * shadow-casting sun is set. The sun's height is artistic: low enough to throw long shafts through the
 * windows, high enough to clear the garden hedge. */
export interface Mood {
  label: string;
  id: string;
  /** resolution of the visible sky (lighting always uses 2k) */
  skyRes: '2k' | '4k';
  /** equirect u of the HDRI's sun (or moon), three.js equirect convention */
  sunU: number;
  /** where we want the sun, as a plan compass heading in degrees (0 = east, 90 = north) */
  heading: number;
  elevation: number;
  sunColor: string;
  sunIntensity: number;
  envIntensity: number;
  skyExposure: number;
  exposure: number;
  /** multipliers on the built light levels */
  windows: number;
  windowColor: string;
  lamps: number;
  hemi: number;
  /** strength of the visible sunbeams and dust */
  shafts: number;
}

export const MOODS: Record<string, Mood> = {
  golden: { label: 'Golden hour', id: 'table_mountain_2_puresky', skyRes: '4k', sunU: 0.6384, heading: 200, elevation: 26, sunColor: '#ffc78f', sunIntensity: 3.6, envIntensity: 0.7, skyExposure: 1.0, exposure: 0.78, windows: 1, windowColor: '#fff1dc', lamps: 0.35, hemi: 0.25, shafts: 0.03 },
  day: { label: 'Midday', id: 'kloofendal_48d_partly_cloudy_puresky', skyRes: '4k', sunU: 0.5950, heading: 205, elevation: 48, sunColor: '#fff4e6', sunIntensity: 3.4, envIntensity: 0.8, skyExposure: 1.0, exposure: 0.72, windows: 1.4, windowColor: '#f4f7ff', lamps: 0, hemi: 0.3, shafts: 0.016 },
  night: { label: 'Night', id: 'qwantani_night_puresky', skyRes: '2k', sunU: 0.7830, heading: 160, elevation: 38, sunColor: '#9fb6ff', sunIntensity: 0.22, envIntensity: 0.035, skyExposure: 0.05, exposure: 1.0, windows: 0.05, windowColor: '#9fb6ff', lamps: 1.6, hemi: 0.04, shafts: 0 },
};
