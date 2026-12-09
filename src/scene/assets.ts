// CC0 Poly Haven assets stored in the repo (public/assets/ph, fetched by scripts/fetch-assets.mjs).
// Loading comes in stages. The drawing needs only geometry: the furniture models' meshes (~8 MB), so the
// plan is on screen as soon as those are in. Every image (surface sets, the models' own maps, the skies)
// streams in behind it, starting once the geometry is in so the two never share the connection: first a
// small preview of every surface image, then the sky, then the full images in the order the story needs
// their detail. main.ts holds the scroll at the last point where every surface is shown at full detail
// (data/detail.json says which detail each pose needs). Each image is handed to `onImage` as it lands so it
// can be uploaded in idle time.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';

const BASE = `${import.meta.env.BASE_URL}assets/ph`;

/** the furniture models' glTF and binary geometry */
export const geometryManager = new THREE.LoadingManager();
/** the skies, and images decoded as <img> where image bitmaps are unreliable (streams fetch the rest) */
const imageManager = new THREE.LoadingManager();
/** progress 0..1 across everything a manager has been asked for */
export function onProgress(m: THREE.LoadingManager, cb: (f: number) => void) {
  m.onProgress = (_url, loaded, total) => cb(total ? loaded / total : 1);
}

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
const surfaceDecode: ImageBitmapOptions | null = bitmapsOK ? { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : null;
const imageLoader = new THREE.ImageLoader(imageManager);

const settings = { anisotropy: 8 };
export function setAnisotropy(a: number) { settings.anisotropy = a; }

const pending: Promise<void>[] = [];
/** resolves when every asset requested so far has loaded */
export const allLoaded = () => Promise.all(pending);
// keeps only completion, not the loaded value, so a sky's pixel array is not held here after it is freed
const track = <T>(p: Promise<T>) => { pending.push(p.then(() => undefined)); return p; };

/** Once a texture's pixels are on the GPU nothing reads them again, so the decoded copy (an ImageBitmap of
 * up to 16 MB; about 1 GB over every image) is freed at its first upload. The GPU copy is untouched. A lost
 * and restored GL context cannot re-upload from it, so main.ts reloads the page in that case. */
export function freeAfterUpload(t: THREE.Texture) {
  t.onUpdate = () => {
    t.onUpdate = null;
    const img = t.image as { close?: () => void; data?: unknown } | null;
    if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) img.close();
    else if (img && 'data' in img) img.data = null; // a DataTexture (sky): drop its pixel array
    if (keepsHalf(t)) halveQueue.push(t);
  };
}

const params = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
/** a phone, whichever way up (every iPhone, including the 440 × 956 Pro Max; not iPads, whose short side is 744+) */
const phone = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 700;
// ?half=1 / ?half=0 force the phone behaviour on or off (for checks on a desktop)
const half = params.get('half'), halving = half === null ? phone : half !== '0';
/** every loaded image (surfaces and model maps; not the sky, which has no url) is kept at half size on a phone */
const keepsHalf = (t: THREE.Texture) => halving && !!t.userData.url && !!t.userData.size;
const halveQueue: THREE.Texture[] = [];

/** On a phone, drop the full-size level of each image once it is on the GPU: levels 1 and below are copied bit
 * for bit into a texture half as wide and high (a quarter of the memory) and the original is deleted. Overhead
 * views look the same; close-up surfaces, mostly floors near the camera, are slightly softer. That trade was
 * chosen (2026-12-08) to stop iPhones running out of memory. Runs between frames, never inside a render. */
export function halveUploaded(renderer: THREE.WebGLRenderer) {
  if (!halveQueue.length) return;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const read = gl.createFramebuffer();
  for (const t of halveQueue.splice(0)) {
    const props = renderer.properties.get(t) as { __webglTexture?: WebGLTexture };
    const src = props.__webglTexture, [w, h] = (t.userData.size ?? [0, 0]) as [number, number];
    if (!src || !w) continue;
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    if (levels < 2) continue;
    gl.bindTexture(gl.TEXTURE_2D, src);
    const param = (k: number) => gl.getTexParameter(gl.TEXTURE_2D, k) as number;
    const keep = [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, ...(aniso ? [aniso.TEXTURE_MAX_ANISOTROPY_EXT] : [])].map((k) => [k, param(k)]);
    const dst = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, dst);
    gl.texStorage2D(gl.TEXTURE_2D, levels - 1, t.colorSpace === THREE.SRGBColorSpace ? gl.SRGB8_ALPHA8 : gl.RGBA8, Math.max(1, w >> 1), Math.max(1, h >> 1));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    for (let L = 1; L < levels; L++) {
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, L);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, L - 1, 0, 0, 0, 0, Math.max(1, w >> L), Math.max(1, h >> L));
    }
    for (const [k, v] of keep) if (k === aniso?.TEXTURE_MAX_ANISOTROPY_EXT) gl.texParameterf(gl.TEXTURE_2D, k, v); else gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.deleteTexture(src);
    props.__webglTexture = dst; // three binds this from now on (the texture's version is already uploaded)
  }
  gl.deleteFramebuffer(read);
  renderer.resetState(); // three's cache of GL bindings no longer matches what was bound above
}

/** One image of a surface set or a model. On a normal visit its preview (the same picture at 256 px on its
 * longer side, made at build time) arrives first and its full image later; captures load only the full one. */
export interface Stream {
  /** the full image's url, and its path under assets/ph (the key in data/detail.json) */
  readonly url: string;
  readonly key: string;
  readonly texture: THREE.Texture;
  /** decoding as the stock loaders do it (null: an <img>, where image bitmaps are unreliable) */
  readonly decode: ImageBitmapOptions | null;
  readonly then?: (t: THREE.Texture) => void;
  /** longer side of the image the texture holds (0: none yet), and whether that is the full image */
  size: number;
  final: boolean;
  /** bytes of the request in flight (total 0 while unknown) */
  loaded: number;
  total: number;
  arrived: () => void;
  failed: (e: Error) => void;
}
export const streams: Stream[] = [];
/** the sky files requested so far, with their progress */
export const skyLoads: { loaded: number; total: number; done: boolean }[] = [];

/** where an image's preview is (written next to it by the build) */
const previewUrl = (url: string) => url.replace(/\.jpg$/, '.min.jpg');
/** where an image's full version is (the one place to send a phone to a smaller copy) */
const fullUrl = (url: string) => url;
/** full images in flight at once: enough to keep the line busy, few enough that the first needed comes first */
const FULLS_AT_ONCE = 3;

export interface ImageStage {
  /** fetch the previews first (a normal visit) or only the full images (captures) */
  previews: boolean;
  /** sort key: full images are fetched in increasing order */
  order: (s: Stream) => number;
  /** full images wait for this (the sky), so they do not share the line with it */
  fullsAfter: Promise<unknown>;
}
let begin!: (o: ImageStage) => void;
const stage = new Promise<ImageStage>((r) => (begin = r));
/** let the image stage start (call once the geometry is in and the scene is built) */
export function startImages(o: ImageStage) { begin(o); }
/** resolves when every preview is in (or failed: that image then waits for its full version) */
export const previewsIn = stage.then(async (o) => {
  if (o.previews) await Promise.all(streams.map((s) => fetchInto(s, previewUrl(s.url), false).catch(() => {})));
});
stage.then(async (o) => {
  await Promise.all([previewsIn, o.fullsAfter]);
  const queue = streams.map((s, i) => ({ s, k: o.order(s), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((e) => e.s);
  const worker = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) await fetchInto(s, fullUrl(s.url), true).then(s.arrived, (e) => s.failed(new Error(`failed to load ${s.url}: ${String(e)}`)));
  };
  await Promise.all(Array.from({ length: FULLS_AT_ONCE }, worker));
});

/** fetch and decode an image as ImageBitmapLoader would, counting its bytes as they come */
async function fetchBitmap(url: string, options: ImageBitmapOptions, s: Stream) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  s.total = Number(res.headers.get('content-length')) || 0;
  const parts: Uint8Array[] = [], reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) { parts.push(r.value); s.loaded += r.value.length; }
  return createImageBitmap(new Blob(parts as BlobPart[], { type: res.headers.get('content-type') ?? '' }), { ...options, colorSpaceConversion: 'none' });
}

/** put a fetched image into its texture; a full image replaces the preview (a new GPU texture, its size differs) */
async function fetchInto(s: Stream, url: string, final: boolean) {
  s.loaded = s.total = 0;
  const img: ImageBitmap | HTMLImageElement = await (s.decode ? fetchBitmap(url, s.decode, s) : imageLoader.loadAsync(url));
  const t = s.texture;
  if (s.size) {
    (t.image as { close?: () => void }).close?.(); // the preview's pixels, if not already freed at upload
    t.dispose(); // frees the preview on the GPU; the next upload allocates at the new size
    t.source = new THREE.TextureSource(img);
  } else t.image = img;
  t.needsUpdate = true;
  s.size = Math.max(img.width, img.height);
  s.final = final;
  s.then?.(t);
  if (final) t.userData.size = [img.width, img.height]; // kept: the image itself is emptied after upload
  freeAfterUpload(t); imageArrived(t);
}

let imageArrived: (t: THREE.Texture) => void = () => {};
/** called with each texture whose pixels have just arrived */
export function onImage(cb: (t: THREE.Texture) => void) { imageArrived = cb; }

/** a texture whose image loads after the geometry stage */
function deferred(url: string, decode: ImageBitmapOptions | null, then?: (t: THREE.Texture) => void) {
  const t = new THREE.Texture();
  t.userData.url = url; // which file it came from (debug tools read it)
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = settings.anisotropy;
  const key = url.slice(url.indexOf('assets/ph/') + 'assets/ph/'.length);
  track(new Promise<void>((arrived, failed) => streams.push({ url, key, texture: t, decode, then, size: 0, final: false, loaded: 0, total: 0, arrived, failed })));
  return t;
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
  private decode: ImageBitmapOptions | null;
  constructor(private parser: GLTFParser) {
    // GLTFLoader decodes with ImageBitmapLoader (default options) where the browser allows; follow its choice
    this.decode = (parser as any).textureLoader?.isImageBitmapLoader ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : null;
  }
  loadTexture(index: number): Promise<THREE.Texture> | null {
    const json = this.parser.json, def = json.textures[index], src = json.images?.[def.source];
    if (!src?.uri || def.extensions) return null; // embedded images and texture extensions: the loader's own path
    const key = `${src.uri}:${def.sampler}`;
    let t = this.cache.get(key);
    if (!t) {
      t = deferred(THREE.LoaderUtils.resolveURL(src.uri, this.parser.options.path), this.decode);
      const sm = json.samplers?.[def.sampler] ?? {};
      t.flipY = false;
      t.name = def.name || src.name || src.uri;
      t.magFilter = (GL_FILTERS[sm.magFilter] ?? THREE.LinearFilter) as THREE.MagnificationTextureFilter;
      t.minFilter = GL_FILTERS[sm.minFilter] ?? THREE.LinearMipmapLinearFilter;
      t.wrapS = GL_WRAPS[sm.wrapS] ?? THREE.RepeatWrapping;
      t.wrapT = GL_WRAPS[sm.wrapT] ?? THREE.RepeatWrapping;
      t.generateMipmaps = t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter;
      this.cache.set(key, t);
    }
    return Promise.resolve(t);
  }
}
const gltfLoader = new GLTFLoader(geometryManager).register((parser) => new DeferredTextures(parser));
const hdrLoader = new HDRLoader(imageManager);

export interface PBR {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  /** packed: R = ambient occlusion, G = roughness, B = metalness */
  arm: THREE.Texture;
  /** mean luminance of the diffuse map, for tinting (filled in once the image is in) */
  mean: { value: number };
}

/** a Poly Haven texture set, tiled so one repeat covers `metres` (UVs are world metres) */
export function pbr(id: string, res: '1k' | '2k', metres: number): PBR {
  const mean = { value: 0.5 };
  const load = (kind: string, then?: (t: THREE.Texture) => void) => {
    const t = deferred(`${BASE}/tex/${id}/${id}_${kind}_${res}.jpg`, surfaceDecode, then);
    if (surfaceDecode) t.flipY = false; // already flipped when decoded
    t.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.repeat.setScalar(1 / metres);
    return t;
  };
  // mean linear luminance of the diffuse map, so fabrics can be re-coloured without changing brightness
  const map = load('diff', (t) => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d')!; g.drawImage(t.image as CanvasImageSource, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    mean.value = s / 256;
  });
  return { map, normalMap: load('nor_gl'), arm: load('arm'), mean };
}

/** an equirectangular sky HDRI (linear float) */
export function hdri(id: string, res: '2k' | '4k'): Promise<THREE.DataTexture> {
  const load = { loaded: 0, total: 0, done: false };
  skyLoads.push(load);
  // after the previews, which are small and let the story start
  return track(previewsIn.then(() => hdrLoader.loadAsync(`${BASE}/hdri/${id}_${res}.hdr`, (e) => { load.loaded = e.loaded; load.total = e.total; })).then((t) => {
    load.done = true;
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.LinearSRGBColorSpace;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  }));
}

/** a Poly Haven glTF model: resolves with its geometry; its maps fill in later (DeferredTextures) */
export function gltfModel(id: string, res: '1k' | '2k'): Promise<THREE.Group> {
  return track(gltfLoader.loadAsync(`${BASE}/models/${id}/${id}_${res}.gltf`).then((g) => g.scene));
}

/** Sky moods: the HDRI, where its sun is (measured from the file: u of the brightest texel), and how the
 * shadow-casting sun is set. The sun's height is artistic: low enough to throw long shafts through the
 * windows, high enough to clear the garden hedge. */
export interface Mood {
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
  golden: { id: 'table_mountain_2_puresky', skyRes: '4k', sunU: 0.6384, heading: 200, elevation: 26, sunColor: '#ffc78f', sunIntensity: 2.9, envIntensity: 0.7, skyExposure: 1.0, exposure: 0.78, windows: 1, windowColor: '#fff1dc', lamps: 0.35, hemi: 0.25, shafts: 0.03 },
  day: { id: 'kloofendal_48d_partly_cloudy_puresky', skyRes: '4k', sunU: 0.5950, heading: 205, elevation: 48, sunColor: '#fff4e6', sunIntensity: 3.4, envIntensity: 0.8, skyExposure: 1.0, exposure: 0.72, windows: 1.4, windowColor: '#f4f7ff', lamps: 0, hemi: 0.3, shafts: 0.016 },
  night: { id: 'qwantani_night_puresky', skyRes: '2k', sunU: 0.7830, heading: 160, elevation: 38, sunColor: '#9fb6ff', sunIntensity: 0.22, envIntensity: 0.035, skyExposure: 0.05, exposure: 1.0, windows: 0.05, windowColor: '#9fb6ff', lamps: 1.6, hemi: 0.04, shafts: 0 },
};
