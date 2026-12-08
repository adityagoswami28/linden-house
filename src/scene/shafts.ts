// Sunbeams: for every window the sun shines through, a fan of soft additive slices runs from the window
// opening along the light direction down to the floor, with dust motes drifting inside it. They are built
// from the plan (window positions, sill and head heights) and the mood's sun, and stay inside the room the
// window lights. Pure atmosphere: they cast nothing and take no part in AO.
import * as THREE from 'three';
import type { Derived } from '../plan/derive';
import { planToWorld } from '../plan/axes';
import { add, scale, pointInPolygon } from '../plan/geom';

const NOISE = /* glsl */ `
float sh_hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sh_noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sh_hash(i), sh_hash(i + vec3(1,0,0)), f.x), mix(sh_hash(i + vec3(0,1,0)), sh_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sh_hash(i + vec3(0,0,1)), sh_hash(i + vec3(1,0,1)), f.x), mix(sh_hash(i + vec3(0,1,1)), sh_hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

export function makeShafts(d: Derived) {
  const group = new THREE.Group();
  group.userData.noAO = true;
  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uColor: { value: new THREE.Color('#ffd3a0') },
    uCut: { value: 100 },
  };
  const sliceMat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uRoom: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWP;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform float uTime, uStrength, uCut; uniform vec3 uColor; uniform vec4 uRoom;
      varying vec2 vUv; varying vec3 vWP;
      void main(){
        if (vWP.y > uCut || vWP.x < uRoom.x || vWP.x > uRoom.z || vWP.z < uRoom.y || vWP.z > uRoom.w) discard;
        float across = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float along = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float n = sh_noise(vWP * 1.6 + vec3(0.0, uTime * 0.06, uTime * 0.04)) * 0.6 + sh_noise(vWP * 4.0 - vec3(uTime * 0.05)) * 0.4;
        float a = across * along * (0.45 + 0.9 * n) * uStrength;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uPx: { value: 1 } },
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
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  /** rebuild the beams for a sun at this plan heading and elevation (degrees) */
  function rebuild(headingDeg: number, elevationDeg: number) {
    for (const c of [...group.children]) { group.remove(c); (c as THREE.Mesh).geometry.dispose(); if ((c as THREE.Mesh).material !== sliceMat && (c as THREE.Mesh).material !== dustMat) ((c as THREE.Mesh).material as THREE.Material).dispose(); }
    const h = (headingDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180;
    const toSun: [number, number] = [Math.cos(h), Math.sin(h)];
    // light travels away from the sun: per metre of path it moves (−toSun)·cos e across and drops sin e
    const across: [number, number] = [-toSun[0] * Math.cos(e), -toSun[1] * Math.cos(e)];
    const drop = Math.sin(e);
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const o of d.openings) {
      if (o.spec.type !== 'window') continue;
      const w = d.wallById.get(o.wallId)!;
      const room = d.roomById.get(o.rooms[0])!;
      const inN = pointInPolygon(add(o.centre, scale(w.normal, w.thickness / 2 + 0.05)), room.net) ? w.normal : scale(w.normal, -1);
      if (-(inN[0] * toSun[0] + inN[1] * toSun[1]) < 0.15) continue; // the sun is not on this side
      const a = add(o.p0, scale(inN, w.thickness / 2)), b = add(o.p1, scale(inN, w.thickness / 2));
      const xs = room.net.map((p) => p[0]), ys = room.net.map((p) => p[1]);
      const roomBox = new THREE.Vector4(Math.min(...xs), -Math.max(...ys), Math.max(...xs), -Math.min(...ys));
      const point = (u: number, z: number, t: number) => {
        // window point at fraction u across, height z, then t of the way along its path to the floor
        const len = z / drop;
        const p = add(add(a, scale([b[0] - a[0], b[1] - a[1]], u)), scale(across, len * t));
        return new THREE.Vector3(...planToWorld(p[0], p[1], z * (1 - t)));
      };
      // slices: horizontal sheets at several heights and vertical curtains across the width
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const quad = (q: THREE.Vector3[], uvs: number[][]) => {
        const i0 = pos.length / 3;
        q.forEach((v, k) => { pos.push(v.x, v.y, v.z); uv.push(uvs[k][0], uvs[k][1]); });
        idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      };
      const S = o.spec.sill, Hh = o.spec.head, N = 7;
      for (let i = 0; i < N; i++) {
        const z = S + (Hh - S) * ((i + 0.5) / N);
        quad([point(0, z, 0), point(1, z, 0), point(1, z, 1), point(0, z, 1)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      const M = 4; // a fixed count: wide glazing must not stack more glow along the view
      for (let j = 0; j < M; j++) {
        const u = (j + 0.5) / M;
        const zs = Math.max(S, 0.02);
        quad([point(u, zs, 0), point(u, Hh, 0), point(u, Hh, 1), point(u, zs, 1)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mat = sliceMat.clone();
      mat.uniforms = { ...uniforms, uRoom: { value: roomBox } };
      const mesh = new THREE.Mesh(g, mat);
      mesh.renderOrder = 5; mesh.frustumCulled = false; mesh.userData.noAO = true;
      group.add(mesh);
      // dust: points spread through the beam
      const n = Math.round(90 * o.spec.width * (Hh - S));
      const dp: number[] = [], ds: number[] = [];
      for (let k = 0; k < n; k++) {
        const v = point(rnd(), S + (Hh - S) * rnd(), Math.pow(rnd(), 1.4) * 0.8);
        const [px, py] = [v.x, -v.z];
        if (px < roomBox.x || px > roomBox.z || -py < roomBox.y || -py > roomBox.w) continue;
        dp.push(v.x, v.y, v.z); ds.push(rnd());
      }
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
      dg.setAttribute('aSeed', new THREE.Float32BufferAttribute(ds, 1));
      const pts = new THREE.Points(dg, dustMat);
      pts.renderOrder = 6; pts.frustumCulled = false;
      group.add(pts);
    }
  }

  return { group, uniforms, dustUniforms: dustMat.uniforms, rebuild };
}
