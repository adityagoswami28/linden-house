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

export async function applyMood(renderer: THREE.WebGLRenderer, built: BuiltScene, m: Mood) {
  const [env, skyTex] = await Promise.all([hdri(m.id, '2k'), hdri(m.id, '4k')]);
  const theta = moodRotation(m);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const prev = built.scene.environment;
  built.scene.environment = pmrem.fromEquirectangular(env).texture;
  pmrem.dispose();
  env.dispose();
  prev?.dispose();
  built.scene.environmentIntensity = m.envIntensity;
  built.scene.environmentRotation.set(0, theta, 0);

  skyTex.wrapS = THREE.RepeatWrapping;
  const su = (built.sky.material as THREE.ShaderMaterial).uniforms;
  su.uSkyMap.value = skyTex;
  // same matrix three.js builds for envMapRotation
  su.uSkyRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, theta, 0))).transpose();
  su.uSkyExposure.value = m.skyExposure;

  placeSun(built.sun, m.heading, m.elevation);
  built.sun.color.set(m.sunColor);
  built.sun.intensity = m.sunIntensity;
  inkUniforms.uExposure.value = m.exposure;
  renderer.shadowMap.needsUpdate = true;
}
