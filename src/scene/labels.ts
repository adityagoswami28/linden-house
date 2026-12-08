// Text lying on the floor of the scene: one canvas atlas and one mesh per call.
import * as THREE from 'three';
import { planToWorld } from '../plan/axes';
import { DISPLAY_GLSL, inkUniforms, INK_CSS } from './ink';
import { attrs } from './prism';

export interface Label {
  text: string;
  at: [number, number]; // plan anchor
  size: number; // cap height in metres (approx.)
  align?: 'center' | 'left';
  rotation?: number; // radians CCW in plan
  weight?: number;
  spacing?: number; // letter spacing in em
  italic?: boolean;
  /** a room name: fades with the sweep like the plan lines, and is drawn over the model without a depth test */
  room?: boolean;
}

const FONT = '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", Arial, sans-serif';
const PX = 72, PAD = 8, W = 4096; // canvas pixels per text-height unit, padding, atlas width

export function buildLabels(labels: Label[], onTop = false): THREE.Mesh {
  const fontPx = Math.round(PX * 1.35), h = Math.ceil(fontPx * 1.3) + PAD * 2;
  const meas = document.createElement('canvas').getContext('2d')!;
  // shelf pack
  let x = 0, y = 0;
  const items = labels.map((l) => {
    const font = `${l.italic ? 'italic ' : ''}${l.weight ?? 500} ${fontPx}px ${FONT}`, spacing = (l.spacing ?? 0.06) * fontPx;
    meas.font = font;
    const w = Math.ceil(meas.measureText(l.text).width + spacing * l.text.length) + PAD * 2;
    if (x + w > W) { x = 0; y += h; }
    x += w;
    return { l, font, spacing, w, x: x - w, y };
  });
  const H = THREE.MathUtils.ceilPowerOfTwo(y + h);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.textBaseline = 'middle';
  g.fillStyle = INK_CSS;
  for (const it of items) {
    g.font = it.font;
    let cx = it.x + PAD;
    for (const ch of it.l.text) { g.fillText(ch, cx, it.y + h / 2); cx += g.measureText(ch).width + it.spacing; }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const pos: number[] = [], uv: number[] = [], group: number[] = [], idx: number[] = [];
  items.forEach((it, i) => {
    const l = it.l, s = l.size / PX; // metres per canvas pixel (cap height ~ PX px)
    const wm = it.w * s, hm = h * s, ox = l.align === 'left' ? 0 : -wm / 2;
    const cs = Math.cos(l.rotation ?? 0), sn = Math.sin(l.rotation ?? 0);
    for (const [lx, ly, u, v] of [[ox, -hm / 2, it.x, it.y + h], [ox + wm, -hm / 2, it.x + it.w, it.y + h], [ox + wm, hm / 2, it.x + it.w, it.y], [ox, hm / 2, it.x, it.y]]) {
      pos.push(...planToWorld(l.at[0] + lx * cs - ly * sn, l.at[1] + lx * sn + ly * cs, 0.006));
      uv.push(u / W, 1 - v / H);
      group.push(l.room ? 0 : 1);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, ...inkUniforms },
    vertexShader: /* glsl */ `
      attribute float aGroup; varying vec2 vUv; varying float vGroup; varying float vWX;
      void main(){ vUv = uv; vGroup = aGroup; vec4 wp = modelMatrix * vec4(position,1.0); vWX = wp.x;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${DISPLAY_GLSL}
      uniform sampler2D map; uniform float uAnno, uScan, uScanW;
      varying vec2 vUv; varying float vGroup; varying float vWX;
      void main(){
        vec4 t = texture2D(map, vUv);
        // 1 = fades with the annotations; 0 = also fades with the sweep, like the plan lines
        float a = t.a * (vGroup > 0.5 ? uAnno : smoothstep(uScan - uScanW, uScan + uScanW, vWX) * uAnno);
        if (a < 0.01) discard;
        gl_FragColor = vec4(inkSRGB(t.rgb), a);
      }`,
    transparent: true, depthWrite: false, depthTest: !onTop,
  });
  const mesh = new THREE.Mesh(attrs({ position: pos, uv, aGroup: group }, idx), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = onTop ? 6 : 2;
  mesh.userData.noAO = true;
  return mesh;
}
