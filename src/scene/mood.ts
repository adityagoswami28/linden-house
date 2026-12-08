// Applies a sky mood: the Poly Haven HDRI lights the scene (PMREM) and is the visible sky, both rotated so the
// HDRI's own sun sits at the mood's compass heading, and the shadow-casting sun is placed on that same heading.
import * as THREE from 'three';
import { hdri, type Mood } from './assets';
import { inkUniforms } from './ink';
import { planToWorld } from '../plan/axes';
import type { BuiltScene } from './build';

/**
 * three.js samples the environment with transpose(R_y(θ)) · dir, and the equirect u of a direction is
 * atan2(z, x)/2π + 0.5. A plan heading h (CCW from east) is the world direction (cos h, 0, −sin h), whose
 * atan2(z, x) is −h. Rotating by R_y(−θ) adds θ to that angle, so the HDRI sun (angle (u − 0.5)·2π) lands
 * on heading h when θ = (u − 0.5)·2π + h.
 */
export function moodRotation(m: Mood) {
  return (m.sunU - 0.5) * 2 * Math.PI + (m.heading * Math.PI) / 180;
}

export function placeSun(sun: THREE.DirectionalLight, headingDeg: number, elevationDeg: number) {
  const h = (headingDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180;
  const t = sun.target.position;
  const [dx, dy, dz] = planToWorld(Math.cos(h) * Math.cos(e) * 40, Math.sin(h) * Math.cos(e) * 40, Math.sin(e) * 40);
  sun.position.set(t.x + dx, t.y + dy, t.z + dz);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
}

/** A black stand-in for the sky light, the size of the real one (every mood lights with a 2048 × 1024 HDRI).
 * Materials compile against the environment's presence and its PMREM size, so with this in place before the
 * first frame, the real sky swaps in later without recompiling a single program. */
export function placeholderEnvironment(renderer: THREE.WebGLRenderer, built: BuiltScene) {
  const w = 2048, h = 1024;
  const blank = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  blank.mapping = THREE.EquirectangularReflectionMapping;
  blank.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  built.scene.environment = pmrem.fromEquirectangular(blank).texture;
  pmrem.dispose();
  blank.dispose();
}

/** load a mood's skies, wait for `ready` (e.g. a fade to black), then switch everything over */
export async function applyMood(renderer: THREE.WebGLRenderer, built: BuiltScene, m: Mood, ready?: Promise<unknown>) {
  const [env, skyTex] = await Promise.all([hdri(m.id, '2k'), m.skyRes === '2k' ? null : hdri(m.id, m.skyRes)]);
  await ready;
  const theta = moodRotation(m);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const prev = built.scene.environment;
  built.scene.environment = pmrem.fromEquirectangular(env).texture;
  pmrem.dispose();
  prev?.dispose();
  built.scene.environmentIntensity = m.envIntensity;
  built.scene.environmentRotation.set(0, theta, 0);

  const su = (built.sky.material as THREE.ShaderMaterial).uniforms;
  const prevSky = su.uSkyMap.value as THREE.Texture | null;
  let sky: THREE.Texture;
  if (skyTex) { sky = skyTex; env.dispose(); } else { sky = env; } // a 2k sky reuses the lighting file
  sky.wrapS = THREE.RepeatWrapping; sky.needsUpdate = true;
  su.uSkyMap.value = sky;
  if (prevSky && prevSky !== sky) prevSky.dispose();
  // same matrix three.js builds for envMapRotation
  su.uSkyRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, theta, 0))).transpose();
  su.uSkyExposure.value = m.skyExposure;

  placeSun(built.sun, m.heading, m.elevation);
  built.sun.color.set(m.sunColor);
  built.sun.intensity = m.sunIntensity;
  inkUniforms.uExposure.value = m.exposure;
  const L = built.lights;
  L.hemi.intensity = m.hemi;
  for (const w of L.windows) { w.light.intensity = w.base * m.windows; w.light.color.set(m.windowColor); }
  for (const l of L.lamps) l.light.intensity = l.base * m.lamps;
  for (const p of L.panels) p.light.intensity = p.base * Math.max(0.6, Math.min(1.4, m.lamps));
  L.shade.emissiveIntensity = 0.25 + 0.9 * m.lamps;
  // the pendant's glass and bulb glow with the lamps
  built.scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (mat && /ceiling_globe|ceiling_lamp_01_glass/.test(mat.name)) { mat.emissive.set('#ffd59a'); mat.emissiveIntensity = 1.8 * m.lamps; }
  });
  renderer.shadowMap.needsUpdate = true;
}
