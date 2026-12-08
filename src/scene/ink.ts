// The ink look. Every surface is a fully lit MeshStandardMaterial from the first frame; one set of
// shared uniforms mixes it toward paper and ink. Moving those uniforms is the whole "coming alive"
// effect, so no material, light count or transparency flag ever changes during the scroll.
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

// Colours are sRGB (applied after tone mapping and colour-space conversion).
export const PAPER = new THREE.Vector3(0.953, 0.937, 0.902);
export const INK = new THREE.Vector3(0.11, 0.105, 0.095);
export const PAPER_CSS = '#f3efe6';
export const INK_CSS = '#1c1b18';

export const inkUniforms = {
  uScan: { value: -100 }, // x position of the sweep front (world x = plan x)
  uScanW: { value: 1.4 }, // half width of the soft front
  // pen progress against the strokes' pen times (0..1). The drawing is shown complete from the first frame,
  // so this stays past the last stroke; the per-stroke times remain only as build data.
  uPen: { value: 10 },
  uPaper: { value: PAPER },
  uInk: { value: INK },
  uCut: { value: new THREE.Vector3(0.16, 0.15, 0.14) }, // section-cut colour once materials are on
  uSky: { value: 0 }, // paper -> sky / outdoor materials
  uAnno: { value: 1 }, // annotations and sheet furniture visibility
  uEdges: { value: 1 }, // 3D edge line visibility multiplier
  uGlow: { value: 1 }, // warm glow on the scan front (0 with reduced motion)
  uExposure: { value: 1 }, // scene exposure before tone mapping
  // the building shell in world x/z and its ceiling height: image-based light is mostly blocked indoors
  uShellMin: { value: new THREE.Vector2(-1e4, -1e4) },
  uShellMax: { value: new THREE.Vector2(-1e4, -1e4) },
  uShellTop: { value: 0 },
  uIndoorEnv: { value: 1 },
  // the living layer: one clock for wind, water and clouds (frozen in captures), and the wind strength
  uTime: { value: 12 },
  uWind: { value: 1 },
};

/** Wind displacement in world space (geometry is merged in world coordinates). aWind per vertex:
 * sway: x = sway amplitude in metres (0 at the root), y = phase, z = flutter amplitude in metres,
 *   w = reveal threshold: with `reveal`, the vertex's card shows once uSky passes it (trees and grass grow
 *   in as the drawing comes alive and are absent from the plan)
 * cloth: x = amplitude weight (0 at the rail, 1 at the hem), y = metres along the curtain, zw = inward normal (world xz) */
export const WIND_GLSL = /* glsl */ `
attribute vec4 aWind;
uniform float uTime, uWind;
float inkGust(float t, float ph){ return 0.55 + 0.45 * sin(t * 0.37 + ph * 0.05) * sin(t * 0.23 + 1.7 + ph * 0.03); }
vec3 inkSway(vec3 p, vec4 w){
  float t = uTime; vec2 wd = vec2(0.94, 0.34);
  float g = inkGust(t, p.x * 0.3 + p.z * 0.2);
  float s = (sin(t * 1.15 + w.y) * 0.55 + sin(t * 1.93 + w.y * 1.7) * 0.25 + 0.4) * g;
  vec3 o = vec3(wd.x, 0.0, wd.y) * s * w.x;
  o += vec3(sin(t * 7.3 + w.y * 13.0), sin(t * 6.1 + w.y * 7.0) * 0.6, cos(t * 6.7 + w.y * 11.0)) * w.z * (0.4 + g);
  return p + o * uWind;
}
vec3 inkCloth(vec3 p, vec4 w){
  float t = uTime;
  float g = 0.5 + 0.5 * sin(t * 0.31) * sin(t * 0.17 + 1.0);
  float wave = sin(t * 1.3 - w.y * 2.2) * 0.6 + sin(t * 2.1 - w.y * 3.7 + 1.3) * 0.3 + 0.35;
  vec2 o = w.zw * w.x * w.x * (0.03 + 0.11 * g) * wave;
  float side = sin(t * 0.9 - w.y * 1.4) * 0.03 * w.x * g;
  return p + vec3(o.x + w.w * side, 0.0, o.y - w.z * side) * uWind;
}
`;


/** The scene is drawn into an off-screen buffer for post-processing. three.js turns tone mapping and sRGB
 * output off for render targets, but the ink look mixes paper and ink as final display colours, so every
 * scene material tone-maps (ACES, as three's ACESFilmicToneMapping) and sRGB-encodes itself. The buffer
 * therefore holds display colours whether it goes to the screen or through post. */
export const DISPLAY_GLSL = /* glsl */ `
uniform float uExposure;
#define INK_NAN ${new URLSearchParams(location.search).has('nan') ? 'vec3(1.0, 0.0, 1.0)' : 'vec3(0.0)'}
vec3 inkRRT(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 inkACES(vec3 c){
  const mat3 I = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
  const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));
  if (any(isnan(c)) || any(isinf(c))) return INK_NAN; c = max(c, vec3(0.0)) * (uExposure / 0.6); c = I * c; c = inkRRT(c); c = O * c; return clamp(c, 0.0, 1.0); }
vec3 inkSRGB(vec3 c){ return mix(c * 12.92, pow(max(c, vec3(0.0)), vec3(0.41666)) * 1.055 - 0.055, step(vec3(0.0031308), c)); }
`;

export interface InkOptions {
  /** back faces render as the section cut (walls) */
  poche?: boolean;
  /** the poché is drawn by the pen along the wall axis (needs aPen, aAxis attributes) */
  penWall?: boolean;
  /** ink amount follows uSky instead of the scan (outdoor things) */
  outdoor?: boolean;
  /** draw as plain paper, no hatching (outdoor) */
  plain?: boolean;
  /** fake ambient occlusion near floor and ceiling (walls) */
  wallAO?: boolean;
  /** pen reveal for whole objects: reveal when uPen passes aPenObj (furniture etc.) via uniform */
  penAt?: number;
  /** re-colour a photographic diffuse map: keep its luminance pattern (normalised by its mean), take hue from .color */
  tint?: { value: number };
  /** displace vertices in the wind (needs an aWind attribute) */
  wind?: 'sway' | 'cloth';
  /** with wind 'sway': hidden until uSky passes aWind.w (see WIND_GLSL) */
  reveal?: boolean;
  /** both faces read as paper in the drawing (foliage, curtains) and keep their own normals when lit */
  twoSided?: boolean;
  /** animated water normals (a horizontal surface) */
  water?: boolean;
  /** animated light caustics (pool floor and walls) */
  caustics?: boolean;
}

const NOISE = /* glsl */ `
float inkHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float inkNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(inkHash(i),inkHash(i+vec2(1,0)),u.x), mix(inkHash(i+vec2(0,1)),inkHash(i+vec2(1,1)),u.x), u.y); }
float inkCloud(vec2 q, float t){
  vec2 o = t * vec2(0.055, 0.021);
  float n = inkNoise(q * 0.012 + o) * 0.65 + inkNoise(q * 0.031 + o * 1.7 + 3.0) * 0.35;
  return smoothstep(0.52, 0.78, n);
}
float inkLine(float x, float halfw){ float d = abs(fract(x + 0.5) - 0.5); float w = fwidth(x);
  return (1.0 - smoothstep(halfw, halfw + w, d)) * (1.0 - smoothstep(0.18, 0.45, w)); }
`;

export function inkify<T extends THREE.Material>(mat: T, opts: InkOptions = {}): T {
  const key = `ink:${opts.wind ?? ''}${opts.reveal ? 'r' : ''}${opts.twoSided ? 1 : 0}${opts.water ? 1 : 0}${opts.caustics ? 1 : 0}${opts.poche ? 1 : 0}${opts.penWall ? 1 : 0}${opts.outdoor ? 1 : 0}${opts.plain ? 1 : 0}${opts.wallAO ? 1 : 0}${opts.penAt !== undefined ? 1 : 0}${opts.tint ? 1 : 0}:${mat.type}`;
  const penAt = { value: opts.penAt ?? 0 };
  const tintMean = opts.tint ?? { value: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, inkUniforms, { uPenAt: penAt, uTintMean: tintMean });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vInkWP; varying vec3 vInkWN;
${opts.penWall ? 'attribute vec2 aPen; attribute vec4 aAxis; varying vec2 vPen; varying vec4 vAxis;' : ''}
${opts.wind ? WIND_GLSL : ''}
${opts.reveal ? 'varying float vReveal;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${opts.reveal ? 'vReveal = aWind.w;' : ''}
${opts.wind === 'sway' ? 'transformed = inkSway(transformed, aWind);' : opts.wind === 'cloth' ? 'transformed = inkCloth(transformed, aWind);' : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{ vec4 iwp = vec4(transformed, 1.0); vec3 iwn = objectNormal;
#ifdef USE_INSTANCING
  iwp = instanceMatrix * iwp; iwn = mat3(instanceMatrix) * iwn;
#endif
  iwp = modelMatrix * iwp; vInkWP = iwp.xyz; vInkWN = normalize(mat3(modelMatrix) * iwn); }
${opts.penWall ? 'vPen = aPen; vAxis = aAxis;' : ''}`);
    if (opts.tint) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  float tl = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb *= vec3(tl / max(uTintMean, 1e-3));
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vInkWP; varying vec3 vInkWN;
uniform float uScan, uScanW, uPen, uSky, uGlow, uPenAt, uTintMean; uniform vec3 uPaper, uInk, uCut;
uniform vec2 uShellMin, uShellMax; uniform float uShellTop, uIndoorEnv, uTime;
${opts.penWall ? 'varying vec2 vPen; varying vec4 vAxis;' : ''}
${opts.reveal ? 'varying float vReveal;' : ''}
${NOISE}
${DISPLAY_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${opts.twoSided ? `
#ifdef DOUBLE_SIDED
  normal *= faceDirection; // keep the authored (rounded) normal on both faces
#endif` : ''}
${opts.water ? `{ // sum of travelling ripples, world xz; slope -> normal
  vec2 q = vInkWP.xz; float t = uTime; vec2 g = vec2(0.0);
  vec2 d1 = vec2(0.8, 0.6), d2 = vec2(-0.5, 0.86), d3 = vec2(0.2, -0.98), d4 = vec2(-0.9, -0.3), d5 = vec2(0.6, -0.8);
  g += 0.050 * d1 * cos(dot(q, d1) * 2.6 + t * 1.5);
  g += 0.036 * d2 * cos(dot(q, d2) * 4.9 + t * 2.2);
  g += 0.026 * d3 * cos(dot(q, d3) * 8.7 + t * 2.9);
  g += 0.018 * d4 * cos(dot(q, d4) * 15.0 + t * 3.9);
  g += 0.012 * d5 * cos(dot(q, d5) * 23.0 + t * 4.8);
  vec3 wn = normalize(vec3(-g.x, 1.0, -g.y));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}` : ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
{ // indoors the sky is seen only through the windows: scale image-based light down inside the shell
  vec2 q = vInkWP.xz;
  float inShell = step(uShellMin.x, q.x) * step(q.x, uShellMax.x) * step(uShellMin.y, q.y) * step(q.y, uShellMax.y) * step(vInkWP.y, uShellTop);
  float envK = mix(1.0, uIndoorEnv, inShell);
  iblIrradiance *= envK; radiance *= envK;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= envK;
  #endif
}`)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = inkACES(gl_FragColor.rgb);')
      .replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = inkSRGB(gl_FragColor.rgb);')
      .replace('#include <dithering_fragment>', `
{
  vec3 lit = gl_FragColor.rgb;
  ${opts.outdoor ? `{ // outdoor: large-scale colour drift so lawns and crowns are not one flat swatch, then
    // aerial haze toward the sky's horizon colour with distance from the flat (soft horizon)
    float macro = inkNoise(vInkWP.xz * 0.09) * 0.6 + inkNoise(vInkWP.xz * 0.31 + 7.0) * 0.4;
    lit *= 0.86 + 0.26 * macro;
    lit *= 1.0 - 0.3 * inkCloud(vInkWP.xz, uTime); // cloud shadows drifting over the garden
    float far = smoothstep(25.0, 160.0, length(vInkWP.xz - (uShellMin + uShellMax) * 0.5));
    lit = mix(lit, vec3(0.93, 0.86, 0.74), far * 0.85); }` : ''}
  ${opts.penWall ? `{ vec2 pp = vec2(vInkWP.x, -vInkWP.z); float along = clamp(dot(pp - vAxis.xy, vAxis.zw), 0.0, 1.0);
    if (mix(vPen.x, vPen.y, along) > uPen) discard; }` : ''}
  ${opts.penAt !== undefined ? 'if (uPenAt > uPen) discard;' : ''}
  ${opts.reveal ? 'if (vReveal >= uSky) discard;' : ''}
  vec3 N = normalize(vInkWN) * (gl_FrontFacing ? 1.0 : -1.0);
  float k = ${opts.outdoor ? '1.0 - uSky' : 'smoothstep(uScan - uScanW, uScan + uScanW, vInkWP.x)'};
  float grain = (inkNoise(vInkWP.xz * 31.0 + vInkWP.y * 17.0) - 0.5) * 0.03;
  vec3 paperLook = uPaper + grain;
  ${opts.plain ? '' : `
  float shade = dot(N, normalize(vec3(-0.5, 0.62, 0.6)));
  float vert = 1.0 - smoothstep(0.5, 0.8, abs(N.y));
  float h1 = inkLine((vInkWP.x * 0.7 + vInkWP.y + vInkWP.z * 0.7) * 16.0, 0.09);
  float h2 = inkLine((vInkWP.x * 0.7 - vInkWP.y - vInkWP.z * 0.7) * 16.0, 0.08);
  float hatch = vert * (h1 * smoothstep(0.45, 0.0, shade) + h2 * smoothstep(0.05, -0.45, shade));
  paperLook = mix(paperLook, uInk, clamp(hatch, 0.0, 1.0) * 0.55);`}
  ${opts.caustics ? `{ vec2 q = vInkWP.xz * 2.2; float t = uTime * 0.55;
    float c1 = 1.0 - abs(inkNoise(q + vec2(t, t * 0.6)) - inkNoise(q * 1.3 - vec2(t * 0.7, -t * 0.4) + 5.0));
    lit += vec3(0.55, 0.75, 0.75) * pow(c1, 9.0) * 0.5 * (1.0 - inkCloud(vInkWP.xz, uTime) * 0.6); }` : ''}
  vec3 inkLook = ${opts.twoSided ? 'paperLook' : 'gl_FrontFacing ? paperLook : uInk'};
  vec3 col = mix(lit, inkLook, k);
  ${opts.poche ? 'if (!gl_FrontFacing) col = mix(uCut, uInk, k);' : ''}
  ${opts.wallAO ? `if (gl_FrontFacing) { float ao = 0.72 + 0.28 * smoothstep(0.0, 0.35, vInkWP.y) * (0.85 + 0.15 * smoothstep(0.0, 0.25, uShellTop - 0.01 - vInkWP.y));
    col *= mix(ao, 1.0, k); }` : ''}
  ${opts.outdoor ? '' : `float edge = 1.0 - abs(k * 2.0 - 1.0); edge = edge * edge * edge * edge;
  col += vec3(0.95, 0.6, 0.35) * edge * 0.14 * uGlow;`}
  gl_FragColor.rgb = col;
}
#include <dithering_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Patch a LineMaterial: per-segment pen times, width factor and fade group. */
export function inkLineMaterial(params: { color?: THREE.ColorRepresentation; linewidth: number; depthTest?: boolean; clip?: THREE.Plane[] }) {
  const m = new LineMaterial({
    color: params.color ?? INK_CSS,
    linewidth: params.linewidth,
    transparent: true,
    depthWrite: false,
    depthTest: params.depthTest ?? true,
    worldUnits: false,
  });
  m.toneMapped = false;
  if (params.clip) m.clippingPlanes = params.clip;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, inkUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('attribute vec3 instanceEnd;', `attribute vec3 instanceEnd;
attribute vec2 instancePen; attribute vec2 instanceMeta;
varying float vPenT; varying float vWX; varying vec2 vMeta;`)
      .replace('float aspect = resolution.x / resolution.y;', `float aspect = resolution.x / resolution.y;
vPenT = position.y < 0.5 ? instancePen.x : instancePen.y;
vWX = (modelMatrix * vec4(position.y < 0.5 ? instanceStart : instanceEnd, 1.0)).x;
vMeta = instanceMeta;`)
      .replace('offset *= linewidth;', 'offset *= linewidth * instanceMeta.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = inkSRGB(gl_FragColor.rgb);')
      .replace('uniform float linewidth;', `uniform float linewidth;
${DISPLAY_GLSL}
uniform float uPen, uScan, uScanW, uAnno, uEdges, uSky;
varying float vPenT; varying float vWX; varying vec2 vMeta;`)
      .replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', `
if (vPenT > uPen) discard;
float kk = smoothstep(uScan - uScanW, uScan + uScanW, vWX);
float g = vMeta.y;
// plan lines fade with the sweep, annotations with uAnno, tree canopies as the real trees grow in
float fade = g < 0.5 ? kk : (g < 1.5 ? uAnno : (g < 2.5 ? kk * uEdges : (g < 3.5 ? uAnno * 0.8 : 1.0 - smoothstep(0.02, 0.6, uSky))));
alpha *= fade;
if (alpha < 0.004) discard;
gl_FragColor = vec4( diffuseColor.rgb, alpha );`);
  };
  m.customProgramCacheKey = () => 'inkline';
  return m;
}

export const LINE_GROUP = { plan: 0, anno: 1, edge: 2, pencil: 3, canopy: 4 } as const;

/** shadow-pass material that moves with the wind like its visible twin (and honours an alpha-tested map) */
export function windDepthMaterial(kind: 'sway' | 'cloth', map: THREE.Texture | null, alphaTest: number, reveal = false) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: inkUniforms.uTime, uWind: inkUniforms.uWind, uSky: inkUniforms.uSky });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_GLSL}\nvarying float vReveal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvReveal = aWind.w;\ntransformed = ${kind === 'sway' ? 'inkSway' : 'inkCloth'}(transformed, aWind);`);
    // a tree that has not grown in yet casts no shadow either
    if (reveal) sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSky; varying float vReveal;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vReveal >= uSky) discard;');
  };
  m.customProgramCacheKey = () => `winddepth:${kind}${reveal ? ':r' : ''}`;
  return m;
}
