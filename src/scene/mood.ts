// Applies a sky mood: the Poly Haven HDRI lights the scene (PMREM) and is the visible sky, both rotated so the
// HDRI's own sun sits at the mood's compass heading, and the shadow-casting sun is placed on that same heading.
import * as THREE from 'three';
import { hdri, type Mood, type SkyPlanes } from './assets';
import { TIER } from '../tier';
import { inkUniforms } from './ink';
import { planToWorld } from '../plan/axes';
import type { BuiltScene } from './build';

let envTarget: THREE.WebGLRenderTarget | null = null, skyTarget: THREE.WebGLRenderTarget | null = null;
/** the scene's image-based light from an equirect texture, replacing (and freeing) the one before; the PMREM
 * lives in a render target, which disposing its texture alone would leave allocated */
function setEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, equirect: THREE.Texture) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  envTarget?.dispose();
  envTarget = pmrem.fromEquirectangular(equirect);
  scene.environment = envTarget.texture;
  pmrem.dispose();
}

/** Rebuilds a sky HDRI (or with `upper`, its upper hemisphere) from its planes (assets.ts hdri) into a half-float
 * target (sampler settings fixed here: three applies a render target's only when it is created), bit for bit what three's HDRLoader makes of the .hdr: each channel m · 2^(e − 128) / 255, clamped to 65504 and
 * truncated to half precision as DataUtils.toHalfFloat does. The float maths here may round differently from
 * the loader's doubles, but never across a half step: such a value's bits past the half's last one repeat m's
 * 8, so it sits at least 1/255 of a step from the next one, and a nudge up of 2⁻²⁰ of itself (under 1/500 of a
 * step) restores the exact cases (m = 255) without crossing any other. */
function decodeSky(renderer: THREE.WebGLRenderer, planes: SkyPlanes, { upper = false, wrapS = THREE.ClampToEdgeWrapping as THREE.Wrapping } = {}) {
  const img = planes.rgb.image as { width: number; height: number }, rows = upper ? img.height / 2 : img.height;
  const target = new THREE.WebGLRenderTarget(img.width, rows, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, wrapS,
  });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRGB: { value: planes.rgb }, uE: { value: planes.e }, uRow0: { value: img.height - rows } },
    vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRGB, uE; uniform int uRow0;
      float toHalf(float m, float e){
        if (m == 0.0 || e < 2.0) return 0.0;
        float v = min(m / 255.0 * uintBitsToFloat(uint(e - 1.0) << 23) * (1.0 + 9.5367431640625e-7), 65504.0);
        uint b = floatBitsToUint(v); int x = int(b >> 23) - 127;
        if (x < -24) return 0.0;
        if (x < -14) return float((0x400u >> uint(-x - 14)) + ((b & 0x7fffffu) >> uint(-x - 1))) * 5.9604644775390625e-8;
        return uintBitsToFloat(b & 0xffffe000u);
      }
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy) + ivec2(0, uRow0);
        vec3 m = floor(texelFetch(uRGB, p, 0).rgb * 255.0 + 0.5);
        float e = floor(texelFetch(uE, p, 0).r * 255.0 + 0.5);
        gl_FragColor = vec4(toHalf(m.r, e), toHalf(m.g, e), toHalf(m.b, e), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(g, mat);
  quad.frustumCulled = false;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(prev);
  g.dispose(); mat.dispose();
  return target;
}

/** frees a sky's planes from the GPU and the decoded images behind them */
function freePlanes(planes: SkyPlanes) {
  for (const t of [planes.rgb, planes.e]) {
    t.dispose();
    if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close();
  }
}

/** A black stand-in for the sky light, the size of the real one (every mood lights with a 2048 × 1024 HDRI).
 * Materials compile against the environment's presence and its PMREM size, so with this in place before the
 * first frame, the real sky swaps in later without recompiling a single program. */
export function placeholderEnvironment(renderer: THREE.WebGLRenderer, built: BuiltScene) {
  const w = 2048, h = 1024;
  const blank = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  blank.mapping = THREE.EquirectangularReflectionMapping;
  blank.needsUpdate = true;
  setEnvironment(renderer, built.scene, blank);
  blank.dispose();
}

/** load a mood's skies, wait for `ready` (e.g. a fade to black), then switch everything over */
export async function applyMood(renderer: THREE.WebGLRenderer, built: BuiltScene, m: Mood, ready?: Promise<unknown>) {
  // the live tier (tier.ts) shows every sky from the top of the 2k lighting file, as night always does
  const skyRes = TIER.sky4k ? m.skyRes : '2k';
  const [light, skyPlanes] = await Promise.all([hdri(m.id, '2k'), skyRes === '2k' ? null : hdri(m.id, skyRes)]);
  await ready;
  // three.js samples the environment with transpose(R_y(θ)) · dir, and the equirect u of a direction is
  // atan2(z, x)/2π + 0.5. A plan heading h (CCW from east) is the world direction (cos h, 0, −sin h), whose
  // atan2(z, x) is −h. Rotating by R_y(−θ) adds θ to that angle, so the HDRI sun (angle (u − 0.5)·2π) lands
  // on heading h when θ = (u − 0.5)·2π + h.
  const h = (m.heading * Math.PI) / 180, e = (m.elevation * Math.PI) / 180, theta = (m.sunU - 0.5) * 2 * Math.PI + h;
  const { scene, sun, lights: L } = built;
  const env = decodeSky(renderer, light);
  setEnvironment(renderer, scene, env.texture);
  env.dispose();
  scene.environmentIntensity = m.envIntensity;
  scene.environmentRotation.set(0, theta, 0);

  // the visible sky is only ever the upper hemisphere: all of the 4k file (stored without its lower half), or
  // the top of the lighting file
  skyTarget?.dispose();
  const wrapS = THREE.RepeatWrapping;
  skyTarget = skyPlanes ? decodeSky(renderer, skyPlanes, { wrapS }) : decodeSky(renderer, light, { upper: true, wrapS });
  freePlanes(light);
  if (skyPlanes) freePlanes(skyPlanes);
  const su = (built.sky.material as THREE.ShaderMaterial).uniforms;
  su.uSkyMap.value = skyTarget.texture;
  // same matrix three.js builds for envMapRotation
  su.uSkyRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(theta)).transpose();
  su.uSkyExposure.value = m.skyExposure;

  const t = sun.target.position;
  const [dx, dy, dz] = planToWorld(Math.cos(h) * Math.cos(e) * 40, Math.sin(h) * Math.cos(e) * 40, Math.sin(e) * 40);
  sun.position.set(t.x + dx, t.y + dy, t.z + dz);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.color.set(m.sunColor);
  sun.intensity = m.sunIntensity;
  inkUniforms.uExposure.value = m.exposure;
  L.hemi.intensity = m.hemi;
  for (const w of L.windows) { w.intensity = w.userData.base * m.windows; w.color.set(m.windowColor); }
  for (const l of L.lamps) l.intensity = l.userData.base * m.lamps;
  for (const p of L.panels) p.intensity = p.userData.base * Math.max(0.6, Math.min(1.4, m.lamps));
  L.shade.emissiveIntensity = 0.25 + 0.9 * m.lamps;
  // the pendant's glass and bulb glow with the lamps
  scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (mat && /ceiling_globe|ceiling_lamp_01_glass/.test(mat.name)) { mat.emissive.set('#ffd59a'); mat.emissiveIntensity = 1.8 * m.lamps; }
  });
  renderer.shadowMap.needsUpdate = true;
}
