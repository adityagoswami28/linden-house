// CC0 Poly Haven assets stored in the repo (public/assets/ph, fetched by scripts/fetch-assets.mjs).
// Loading comes in two stages. The drawing needs only geometry: the furniture models' meshes (~8 MB), so the
// plan is on screen as soon as those are in. Every image (surface sets, the models' own maps, the skies,
// ~150 MB) streams in behind it through a second manager, starting once the geometry is in so the two never
// share the connection; nothing shows those until the drawing turns to colour, and boot holds the scroll
// short of that point until they have all arrived (main.ts). Images decode off the main thread where the
// browser allows, and each one is handed to `onImage` as it lands so it can be uploaded in idle time.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';

const BASE = `${import.meta.env.BASE_URL}assets/ph`;

/** the furniture models' glTF and binary geometry */
export const geometryManager = new THREE.LoadingManager();
/** every image: surface sets, the models' maps, the skies */
export const imageManager = new THREE.LoadingManager();
const hdrLoader = new HDRLoader(imageManager);
// createImageBitmap where it is reliable (GLTFLoader's own test); elsewhere decoded on upload as usual
const bitmapsOK = (() => {
  if (typeof createImageBitmap === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const safari = /^((?!chrome|android).)*safari/i.test(ua), sv = Number(ua.match(/Version\/(\d+)/)?.[1] ?? -1);
  const firefox = ua.includes('Firefox'), fv = Number(ua.match(/Firefox\/([0-9]+)\./)?.[1] ?? -1);
  return !(safari && sv < 17) && !(firefox && fv < 98);
})();
// surface sets: decoded exactly as TextureLoader would upload them (flipped, not premultiplied, no colour
// conversion; three uploads these sets with conversion off), because WebGL ignores those flags for bitmaps
const surfaceBitmaps = bitmapsOK ? new THREE.ImageBitmapLoader(imageManager).setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null;
const surfaceImages = new THREE.ImageLoader(imageManager);
const gltfLoader = new GLTFLoader(geometryManager);
gltfLoader.register((parser) => new DeferredTextures(parser));

let anisotropy = 8;
export function setAnisotropy(a: number) { anisotropy = a; }

const pending: Promise<unknown>[] = [];
/** resolves when every asset requested so far has loaded */
export function allLoaded() { return Promise.all(pending); }

let releaseImages!: () => void;
const imagesMayLoad = new Promise<void>((r) => (releaseImages = r));
/** let the image stage start (call once the geometry is in) */
export function startImages() { releaseImages(); }

let imageArrived: (t: THREE.Texture) => void = () => {};
/** called with each texture whose pixels have just arrived */
export function onImage(cb: (t: THREE.Texture) => void) { imageArrived = cb; }

/** load an image after the geometry stage, then fill it into `t` */
function fetchImage(t: THREE.Texture, url: string, bitmaps: THREE.ImageBitmapLoader | null, then?: (t: THREE.Texture) => void) {
  pending.push(new Promise<void>((resolve, reject) => {
    const fill = (img: TexImageSource) => { t.image = img; t.needsUpdate = true; then?.(t); imageArrived(t); resolve(); };
    const fail = (e: unknown) => reject(new Error(`failed to load ${url}: ${String(e)}`));
    imagesMayLoad.then(() => {
      if (bitmaps) bitmaps.load(url, fill, undefined, fail);
      else surfaceImages.load(url, fill, undefined, fail);
    });
  }));
}

/** progress 0..1 across everything a manager has been asked for */
export function onProgress(m: THREE.LoadingManager, cb: (f: number) => void) {
  m.onProgress = (_url, loaded, total) => cb(total ? loaded / total : 1);
}

const GL_FILTERS: Record<number, THREE.TextureFilter> = {
  9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter, 9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter,
};
const GL_WRAPS: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

/** glTF plugin: hand the parser each external image as a texture at once and fill its pixels in when they
 * arrive, so a model resolves with its geometry alone. Configured as GLTFLoader configures its own textures
 * (same image decoder, flipY off, the file's sampler), so the finished model is the same. */
class DeferredTextures {
  readonly name = 'deferred_textures';
  private cache = new Map<string, THREE.Texture>();
  private bitmaps: THREE.ImageBitmapLoader | null;
  constructor(private parser: GLTFParser) {
    // GLTFLoader decodes with ImageBitmapLoader (default options) where the browser allows; follow its choice
    this.bitmaps = (parser as any).textureLoader?.isImageBitmapLoader ? new THREE.ImageBitmapLoader(imageManager) : null;
  }
  loadTexture(index: number): Promise<THREE.Texture> | null {
    const json = this.parser.json;
    const def = json.textures[index];
    const src = json.images?.[def.source];
    if (!src?.uri || def.extensions) return null; // embedded images and texture extensions: the loader's own path
    const key = `${src.uri}:${def.sampler}`;
    let tex = this.cache.get(key);
    if (!tex) {
      const t = new THREE.Texture();
      t.flipY = false;
      t.name = def.name || src.name || src.uri;
      const sm = json.samplers?.[def.sampler] ?? {};
      t.magFilter = (GL_FILTERS[sm.magFilter] ?? THREE.LinearFilter) as THREE.MagnificationTextureFilter;
      t.minFilter = GL_FILTERS[sm.minFilter] ?? THREE.LinearMipmapLinearFilter;
      t.wrapS = GL_WRAPS[sm.wrapS] ?? THREE.RepeatWrapping;
      t.wrapT = GL_WRAPS[sm.wrapT] ?? THREE.RepeatWrapping;
      t.generateMipmaps = t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter;
      t.anisotropy = anisotropy;
      fetchImage(t, THREE.LoaderUtils.resolveURL(src.uri, this.parser.options.path), this.bitmaps);
      this.cache.set(key, t);
      tex = t;
    }
    return Promise.resolve(tex);
  }
}

function load(url: string, srgb: boolean, onLoad?: (t: THREE.Texture) => void): THREE.Texture {
  const t = new THREE.Texture();
  if (surfaceBitmaps) t.flipY = false; // already flipped when decoded
  fetchImage(t, url, surfaceBitmaps, onLoad);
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
  const p = imagesMayLoad.then(() => new Promise<THREE.DataTexture>((resolve, reject) => {
    hdrLoader.load(`${BASE}/hdri/${id}_${res}.hdr`, (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.LinearSRGBColorSpace;
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      resolve(t);
    }, undefined, reject);
  }));
  pending.push(p);
  return p;
}

/** a Poly Haven glTF model: resolves with its geometry; its maps fill in later (DeferredTextures) */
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
  golden: { label: 'Golden hour', id: 'table_mountain_2_puresky', skyRes: '4k', sunU: 0.6384, heading: 200, elevation: 26, sunColor: '#ffc78f', sunIntensity: 2.9, envIntensity: 0.7, skyExposure: 1.0, exposure: 0.78, windows: 1, windowColor: '#fff1dc', lamps: 0.35, hemi: 0.25, shafts: 0.03 },
  day: { label: 'Midday', id: 'kloofendal_48d_partly_cloudy_puresky', skyRes: '4k', sunU: 0.5950, heading: 205, elevation: 48, sunColor: '#fff4e6', sunIntensity: 3.4, envIntensity: 0.8, skyExposure: 1.0, exposure: 0.72, windows: 1.4, windowColor: '#f4f7ff', lamps: 0, hemi: 0.3, shafts: 0.016 },
  night: { label: 'Night', id: 'qwantani_night_puresky', skyRes: '2k', sunU: 0.7830, heading: 160, elevation: 38, sunColor: '#9fb6ff', sunIntensity: 0.22, envIntensity: 0.035, skyExposure: 0.05, exposure: 1.0, windows: 0.05, windowColor: '#9fb6ff', lamps: 1.6, hemi: 0.04, shafts: 0 },
};
