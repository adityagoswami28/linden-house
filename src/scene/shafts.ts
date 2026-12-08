// Sunbeams: for every window the sun shines through, a fan of soft additive slices runs from the window
// opening along the light direction down to the floor, with dust motes drifting inside it. They are built
// from the plan (window positions, sill and head heights) and the mood's sun, and stay inside the room the
// window lights. Pure atmosphere: they cast nothing and take no part in AO.
import * as THREE from 'three';
import type { Derived } from '../plan/derive';
import { planToWorld } from '../plan/axes';
import { along, bbox, dot, sub } from '../plan/geom';
import { inkUniforms } from './ink';
import { attrs } from './prism';

const NOISE = /* glsl */ `
float sh_hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sh_noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sh_hash(i), sh_hash(i + vec3(1,0,0)), f.x), mix(sh_hash(i + vec3(0,1,0)), sh_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sh_hash(i + vec3(0,0,1)), sh_hash(i + vec3(1,0,1)), f.x), mix(sh_hash(i + vec3(0,1,1)), sh_hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

export function makeShafts(d: Derived) {
  // uStrength: how bright; uCut: the section-cut height (nothing shows above it); uPx: dust size in pixels
  const uniforms = { uTime: inkUniforms.uTime, uStrength: { value: 0 }, uColor: { value: new THREE.Color('#ffd3a0') }, uCut: { value: 100 }, uPx: { value: 1 } };
  const common = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  // every window's slices in one mesh; aRoom is the world x/z box of the room a slice belongs to
  const slices = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    ...common, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aRoom; varying vec2 vUv; varying vec3 vWP; varying vec4 vRoom;
      void main(){ vUv = uv; vRoom = aRoom; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform float uTime, uStrength, uCut; uniform vec3 uColor;
      varying vec2 vUv; varying vec3 vWP; varying vec4 vRoom;
      void main(){
        if (vWP.y > uCut || vWP.x < vRoom.x || vWP.x > vRoom.z || vWP.z < vRoom.y || vWP.z > vRoom.w) discard;
        float across = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float along = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float n = sh_noise(vWP * 1.6 + vec3(0.0, uTime * 0.06, uTime * 0.04)) * 0.6 + sh_noise(vWP * 4.0 - vec3(uTime * 0.05)) * 0.4;
        float a = across * along * (0.45 + 0.9 * n) * uStrength;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  }));
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    ...common,
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uPx; varying float vTw; varying float vY;
      void main(){
        vec3 p = position;
        float t = uTime * 0.12 + aSeed * 40.0;
        p += vec3(sin(t * 1.3 + aSeed * 7.0), sin(t * 0.7 + aSeed * 3.0) * 0.6 - 0.15 * fract(uTime * 0.01 + aSeed), cos(t + aSeed * 5.0)) * 0.08;
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        vTw = 0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 60.0);
        vY = (modelMatrix * vec4(p, 1.0)).y;
        gl_PointSize = uPx * (1.2 + 2.2 * fract(aSeed * 13.7)) * 2.2 / max(0.35, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uStrength, uCut; uniform vec3 uColor; varying float vTw; varying float vY;
      void main(){
        if (vY > uCut) discard;
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, r) * (0.35 + 0.65 * vTw) * uStrength * 32.0;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  }));
  slices.renderOrder = 5; dust.renderOrder = 6;
  for (const o of [slices, dust]) { o.frustumCulled = false; o.userData.noAO = true; }

  /** rebuild the beams for a sun at this plan heading and elevation (degrees) */
  function rebuild(headingDeg: number, elevationDeg: number) {
    const h = (headingDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180;
    const toSun: [number, number] = [Math.cos(h), Math.sin(h)];
    // light travels away from the sun: per metre of path it moves (−toSun)·cos e across and drops sin e
    const across: [number, number] = [-toSun[0] * Math.cos(e), -toSun[1] * Math.cos(e)], drop = Math.sin(e);
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pos: number[] = [], uv: number[] = [], room: number[] = [], idx: number[] = [], dp: number[] = [], ds: number[] = [];
    for (const o of d.openings) {
      if (o.spec.type !== 'window' || -dot(o.inward, toSun) < 0.15) continue; // the sun is not on this side
      const t = d.wallById.get(o.wallId)!.thickness / 2, a = along(o.p0, o.inward, t), ab = sub(along(o.p1, o.inward, t), a);
      const rb = bbox(d.roomById.get(o.rooms[0])!.net), box = [rb.minX, -rb.maxY, rb.maxX, -rb.minY];
      // window point at fraction u across, height z, then t of the way along its path to the floor
      const point = (u: number, z: number, t: number) => planToWorld(...along(along(a, ab, u), across, (z / drop) * t), z * (1 - t));
      // slices: horizontal sheets at several heights and vertical curtains across the width
      const quad = (q: number[][]) => {
        const i0 = pos.length / 3;
        pos.push(...q.flat()); uv.push(0, 0, 1, 0, 1, 1, 0, 1); room.push(...box, ...box, ...box, ...box);
        idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      };
      const S = o.spec.sill, H = o.spec.head, N = 7, M = 4; // M is fixed: wide glazing must not stack more glow along the view
      for (let i = 0; i < N; i++) {
        const z = S + (H - S) * ((i + 0.5) / N);
        quad([point(0, z, 0), point(1, z, 0), point(1, z, 1), point(0, z, 1)]);
      }
      for (let j = 0; j < M; j++) {
        const u = (j + 0.5) / M, zs = Math.max(S, 0.02);
        quad([point(u, zs, 0), point(u, H, 0), point(u, H, 1), point(u, zs, 1)]);
      }
      // dust: points spread through the beam
      for (let k = Math.round(90 * o.spec.width * (H - S)); k > 0; k--) {
        const v = point(rnd(), S + (H - S) * rnd(), Math.pow(rnd(), 1.4) * 0.8);
        if (v[0] < box[0] || v[0] > box[2] || v[2] < box[1] || v[2] > box[3]) continue;
        dp.push(...v); ds.push(rnd());
      }
    }
    slices.geometry.dispose(); dust.geometry.dispose();
    slices.geometry = attrs({ position: pos, uv, aRoom: room }, idx);
    dust.geometry = attrs({ position: dp, aSeed: ds });
  }

  return { objects: [slices, dust], uniforms, rebuild };
}
