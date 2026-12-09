// Applies a sky mood: the Poly Haven HDRI lights the scene (PMREM) and is the visible sky, both rotated so the
// HDRI's own sun sits at the mood's compass heading, and the shadow-casting sun is placed on that same heading.
import * as THREE from 'three';
import { freeAfterUpload, hdri, type Mood } from './assets';
import { inkUniforms } from './ink';
import { planToWorld } from '../plan/axes';
import type { BuiltScene } from './build';

let envTarget: THREE.WebGLRenderTarget | null = null;
/** the scene's image-based light from an equirect texture, replacing (and freeing) the one before; the PMREM
 * lives in a render target, which disposing its texture alone would leave allocated */
function setEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, equirect: THREE.Texture) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  envTarget?.dispose();
  envTarget = pmrem.fromEquirectangular(equirect);
  scene.environment = envTarget.texture;
  pmrem.dispose();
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
  const [env, skyTex] = await Promise.all([hdri(m.id, '2k'), m.skyRes === '2k' ? null : hdri(m.id, m.skyRes)]);
  await ready;
  // three.js samples the environment with transpose(R_y(θ)) · dir, and the equirect u of a direction is
  // atan2(z, x)/2π + 0.5. A plan heading h (CCW from east) is the world direction (cos h, 0, −sin h), whose
  // atan2(z, x) is −h. Rotating by R_y(−θ) adds θ to that angle, so the HDRI sun (angle (u − 0.5)·2π) lands
  // on heading h when θ = (u − 0.5)·2π + h.
  const h = (m.heading * Math.PI) / 180, e = (m.elevation * Math.PI) / 180, theta = (m.sunU - 0.5) * 2 * Math.PI + h;
  const { scene, sun, lights: L } = built;
  setEnvironment(renderer, scene, env);
  scene.environmentIntensity = m.envIntensity;
  scene.environmentRotation.set(0, theta, 0);

  const su = (built.sky.material as THREE.ShaderMaterial).uniforms;
  const prevSky = su.uSkyMap.value as THREE.Texture | null, sky = skyTex ?? env; // a 2k sky reuses the lighting file
  if (skyTex) env.dispose();
  sky.wrapS = THREE.RepeatWrapping; sky.needsUpdate = true;
  freeAfterUpload(sky); // the 4k sky's 67 MB array goes once it is on the GPU (the night sky is the lighting file, already used above)
  su.uSkyMap.value = sky;
  if (prevSky !== sky) prevSky?.dispose();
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
