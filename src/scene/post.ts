// The photographic layer: ambient occlusion, bloom, then a finishing pass (grade, vignette, grain, a little
// lens fringe). Materials already write display colours (ink.ts), so every pass works in display space.
// All of it ramps in with uSky: while the drawing is on paper the composer is skipped entirely and the
// frame is rendered straight to the canvas, identical to the plain render.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { inkUniforms } from './ink';

/** GTAO that also leaves out fat ink lines (LineSegments2, which GTAO's own filter misses: drawn with its normal
 * material they become solid black quads), full-screen helpers and text (userData.noAO), and honours the cut */
class SceneAOPass extends GTAOPass {
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, dt?: number, mask?: boolean) {
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if ((o.userData.noAO || (o as any).isLineSegments2) && o.visible) { o.visible = false; hidden.push(o); } });
    // @ts-expect-error three's typings omit the optional arguments
    super.render(renderer, writeBuffer, readBuffer, dt, mask);
    for (const o of hidden) o.visible = true;
  }
}

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAmount: { value: 0 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uAmount; uniform float uTime; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      // lens fringe, only toward the corners
      vec2 off = c * r2 * 0.012 * uAmount;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      vec3 base = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0);
      // bloom adds on top of display colours, so roll values above 0.8 smoothly into 1 before grading
      vec3 g = max(col, vec3(0.0));
      g = mix(g, 0.8 + 0.2 * (1.0 - exp(-(g - 0.8) / 0.2)), step(0.8, g));
      // grade: gentle S-curve, warm highlights, cool-green shadows, a touch more saturation
      float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.22);
      g += vec3(0.020, 0.008, -0.018) * smoothstep(0.45, 1.0, l);
      g += vec3(-0.010, 0.004, 0.016) * (1.0 - smoothstep(0.0, 0.4, l));
      float l2 = dot(g, vec3(0.2126, 0.7152, 0.0722));
      g = mix(vec3(l2), g, 1.08);
      // vignette
      g *= mix(1.0, smoothstep(0.95, 0.18, length(c * vec2(uRes.x / uRes.y, 1.0)) * 0.95), 0.55);
      // film grain, stronger in the shadows
      float n = hash(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5;
      g += n * 0.028 * (1.0 - l * 0.6);
      gl_FragColor = vec4(mix(base, clamp(g, 0.0, 1.0), uAmount), 1.0);
    }`,
};

export function makePost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, cutPlane: THREE.Plane) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const ao = new SceneAOPass(scene, camera, 1, 1);
  ao.normalMaterial.clippingPlanes = [cutPlane];
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  const off = new URLSearchParams(location.search).get('post') ?? '';
  if (off.includes('aoonly')) ao.output = GTAOPass.OUTPUT.Denoise;
  if (off.includes('normals')) ao.output = GTAOPass.OUTPUT.Normal;
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.6, 0.94);
  const finish = new ShaderPass(FinishShader);
  composer.addPass(renderPass);
  if (!off.includes('noao')) composer.addPass(ao);
  if (!off.includes('nobloom')) composer.addPass(bloom);
  composer.addPass(finish);

  let t = 0;
  return {
    setSize(w: number, h: number, pr: number) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      finish.uniforms.uRes.value.set(w, h);
    },
    /** returns false when the post layer is off and the caller should render directly */
    render(dt: number) {
      const a = inkUniforms.uSky.value;
      if (a < 0.002) return false;
      t += dt;
      ao.blendIntensity = a;
      bloom.strength = 0.3 * a;
      finish.uniforms.uAmount.value = a;
      finish.uniforms.uTime.value = t;
      composer.render(dt);
      return true;
    },
  };
}
