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
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { inkUniforms } from './ink';

/** GTAO that also leaves out fat ink lines (LineSegments2, which GTAO's own filter misses: drawn with its normal
 * material they become solid black quads), full-screen helpers and text (userData.noAO), and honours the cut.
 * It lays the AO over the frame in one pass (three copies the frame, then multiplies AO onto the copy).
 * `half` (?ao=half, a trade for the owner to judge): AO and its denoise run at half resolution, a quarter of the
 * pixels; normals and depth stay full size, and each pixel takes the AO of the neighbours that saw its depth. */
class SceneAOPass extends GTAOPass {
  private composite: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, private half: boolean) {
    super(scene, camera, 1, 1);
    this.output = GTAOPass.OUTPUT.Off;
    this.composite = new THREE.ShaderMaterial({
      defines: half ? { HALF: 1 } : {},
      uniforms: {
        tDiffuse: { value: null }, tAO: { value: this.pdRenderTarget.texture }, intensity: { value: 1 },
        tDepth: { value: this.depthTexture }, aoSize: { value: new THREE.Vector2(1, 1) }, cameraNear: { value: 1 }, cameraFar: { value: 2 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tDiffuse, tAO; uniform float intensity; varying vec2 vUv;
        #ifdef HALF
        uniform highp sampler2D tDepth; uniform vec2 aoSize; uniform float cameraNear, cameraFar;
        float viewZ(vec2 uv){ return perspectiveDepthToViewZ(textureLod(tDepth, uv, 0.0).r, cameraNear, cameraFar); }
        // one of the four AO texels around the pixel: its bilinear weight, cut down by how far its depth (read
        // where the AO pass read it) is from this pixel's, so AO never bleeds across an edge
        void tap(vec2 cell, vec2 w2, float z, inout vec3 sum, inout float wsum, inout vec3 best, inout float bestDz){
          vec2 uv = (cell + 0.5) / aoSize;
          vec3 a = textureLod(tAO, uv, 0.0).rgb;
          float dz = abs(viewZ(uv) - z) / max(-z, 1e-4);
          float w = w2.x * w2.y * exp(-dz * dz * 2000.0);
          sum += a * w; wsum += w;
          if (dz < bestDz) { bestDz = dz; best = a; }
        }
        vec3 aoAt(){
          vec2 st = vUv * aoSize - 0.5, f = fract(st), c = floor(st);
          float z = viewZ(vUv), wsum = 0.0, bestDz = 1e9; vec3 sum = vec3(0.0), best = vec3(1.0);
          tap(c, 1.0 - f, z, sum, wsum, best, bestDz);
          tap(c + vec2(1.0, 0.0), vec2(f.x, 1.0 - f.y), z, sum, wsum, best, bestDz);
          tap(c + vec2(0.0, 1.0), vec2(1.0 - f.x, f.y), z, sum, wsum, best, bestDz);
          tap(c + 1.0, f, z, sum, wsum, best, bestDz);
          return wsum > 1e-3 ? sum / wsum : best;
        }
        #else
        vec3 aoAt(){ return texture2D(tAO, vUv).rgb; }
        #endif
        void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(c.rgb * mix(vec3(1.0), aoAt(), intensity), c.a); }`,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    this.quad = new FullScreenQuad(this.composite);
  }
  setSize(w: number, h: number) {
    super.setSize(w, h);
    if (!this.half) return;
    const hw = Math.round(w / 2), hh = Math.round(h / 2);
    this.gtaoRenderTarget.setSize(hw, hh);
    this.pdRenderTarget.setSize(hw, hh);
    this.gtaoMaterial.uniforms.resolution.value.set(hw, hh);
    this.pdMaterial.uniforms.resolution.value.set(hw, hh);
    this.composite.uniforms.aoSize.value.set(hw, hh);
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, dt?: number, mask?: boolean) {
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if ((o.userData.noAO || (o as any).isLineSegments2) && o.visible) { o.visible = false; hidden.push(o); } });
    // @ts-expect-error three's typings omit the optional arguments
    super.render(renderer, writeBuffer, readBuffer, dt, mask);
    for (const o of hidden) o.visible = true;
    const u = this.composite.uniforms, cam = this.camera as THREE.PerspectiveCamera;
    u.tDiffuse.value = readBuffer.texture;
    u.intensity.value = this.blendIntensity;
    u.cameraNear.value = cam.near; u.cameraFar.value = cam.far;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

const FinishShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uAmount: { value: 0 }, uTime: inkUniforms.uTime, uRes: { value: new THREE.Vector2(1, 1) } },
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

export function makePost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, cutPlane: THREE.Plane, opts: { aoHalf?: boolean } = {}) {
  // Only the scene render needs antialiasing and depth. AO, bloom and finish draw full-screen quads, whose samples
  // would all be equal, so the buffer they write (renderTarget1) has one sample and no depth: about 43 MB less GPU
  // memory at phone size (645 × 1398) and 190 MB at desktop size (2520 × 1575) than a 4× one with depth.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  composer.renderTarget2.dispose();
  const sceneTarget = composer.renderTarget2 = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const ao = new SceneAOPass(scene, camera, !!opts.aoHalf);
  ao.normalMaterial.clippingPlanes = [cutPlane];
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 16 });
  // at half resolution the denoise radius is in half-size pixels: 3 covers the same part of the screen as 6
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: opts.aoHalf ? 3 : 6, rings: 2, samples: 16 });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.6, 0.94);
  const finish = new ShaderPass(FinishShader);
  for (const pass of [new RenderPass(scene, camera), ao, bloom, finish]) composer.addPass(pass);

  return {
    composer,
    setSize(w: number, h: number, pr: number) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      finish.uniforms.uRes.value.set(w, h);
    },
    /** returns false when the post layer is off and the caller should render directly */
    render() {
      const a = inkUniforms.uSky.value;
      if (a < 0.002) return false;
      ao.blendIntensity = a;
      bloom.strength = 0.3 * a;
      finish.uniforms.uAmount.value = a;
      // the AO pass swaps the buffers once a frame: start every frame with the scene in the antialiased one
      composer.readBuffer = sceneTarget;
      composer.writeBuffer = composer.renderTarget1;
      composer.render();
      return true;
    },
  };
}
