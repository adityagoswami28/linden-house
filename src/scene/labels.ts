// Text lying on the floor of the scene: one canvas atlas, one mesh, revealed left-to-right by the pen.
import * as THREE from 'three';
import { planToWorld } from '../plan/axes';
import { DISPLAY_GLSL, inkUniforms, INK_CSS } from './ink';

export interface Label {
  text: string;
  at: [number, number]; // plan anchor
  size: number; // cap height in metres (approx.)
  align?: 'center' | 'left' | 'right';
  rotation?: number; // radians CCW in plan
  weight?: number;
  spacing?: number; // letter spacing in em
  pen: [number, number];
  /** 1 = fades with annotations (uAnno); 0 = fades with the scan like plan lines */
  group?: number;
  italic?: boolean;
  color?: string;
  /** height above the floor (default: just above the paper) */
  z?: number;
  /** drawn without depth test, over the model (room names) */
  onTop?: boolean;
}

const FONT = '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", Arial, sans-serif';

export function buildLabels(labels: Label[], lift = 0.006, onTop = false): THREE.Mesh {
  const PX = 72; // canvas pixels per text-height unit
  const pad = 8;
  const meas = document.createElement('canvas').getContext('2d')!;
  const items = labels.map((l) => {
    const fontPx = Math.round(PX * 1.35);
    const font = `${l.italic ? 'italic ' : ''}${l.weight ?? 500} ${fontPx}px ${FONT}`;
    meas.font = font;
    const spacing = (l.spacing ?? 0.06) * fontPx;
    const w = Math.ceil(meas.measureText(l.text).width + spacing * l.text.length) + pad * 2;
    const h = Math.ceil(fontPx * 1.3) + pad * 2;
    return { l, font, fontPx, spacing, w, h, x: 0, y: 0 };
  });
  // shelf pack
  const W = 4096;
  let x = 0, y = 0, rowH = 0;
  for (const it of items) {
    if (x + it.w > W) { x = 0; y += rowH; rowH = 0; }
    it.x = x; it.y = y; x += it.w; rowH = Math.max(rowH, it.h);
  }
  const H = THREE.MathUtils.ceilPowerOfTwo(y + rowH);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.textBaseline = 'middle';
  for (const it of items) {
    g.font = it.font;
    g.fillStyle = it.l.color ?? INK_CSS;
    let cx = it.x + pad;
    for (const ch of it.l.text) { g.fillText(ch, cx, it.y + it.h / 2); cx += g.measureText(ch).width + it.spacing; }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  const pos: number[] = [], uv: number[] = [], pen: number[] = [], local: number[] = [];
  const idx: number[] = [];
  items.forEach((it, i) => {
    const l = it.l;
    const scale = l.size / (PX * 1.0); // metres per canvas pixel (cap height ~ PX px)
    const wm = it.w * scale, hm = it.h * scale;
    const ox = l.align === 'left' ? 0 : l.align === 'right' ? -wm : -wm / 2;
    const rot = l.rotation ?? 0, cs = Math.cos(rot), sn = Math.sin(rot);
    const corners: [number, number, number, number][] = [
      [ox, -hm / 2, it.x, it.y + it.h], [ox + wm, -hm / 2, it.x + it.w, it.y + it.h],
      [ox + wm, hm / 2, it.x + it.w, it.y], [ox, hm / 2, it.x, it.y],
    ];
    corners.forEach(([lx, ly, u, v], k) => {
      const px = l.at[0] + lx * cs - ly * sn, py = l.at[1] + lx * sn + ly * cs;
      pos.push(...planToWorld(px, py, l.z ?? lift));
      uv.push(u / W, 1 - v / H);
      pen.push(l.pen[0], l.pen[1]);
      local.push(k === 0 || k === 3 ? 0 : 1, l.group ?? 1);
    });
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aPen', new THREE.Float32BufferAttribute(pen, 2));
  geo.setAttribute('aLocal', new THREE.Float32BufferAttribute(local, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, ...inkUniforms },
    vertexShader: /* glsl */ `
      attribute vec2 aPen; attribute vec2 aLocal;
      varying vec2 vUv; varying vec2 vPen; varying vec2 vLocal; varying float vWX;
      void main(){ vUv = uv; vPen = aPen; vLocal = aLocal; vec4 wp = modelMatrix * vec4(position,1.0); vWX = wp.x;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      ${DISPLAY_GLSL}
      uniform sampler2D map; uniform float uPen, uAnno, uScan, uScanW;
      varying vec2 vUv; varying vec2 vPen; varying vec2 vLocal; varying float vWX;
      void main(){
        float r = clamp((uPen - vPen.x) / max(vPen.y - vPen.x, 1e-4), 0.0, 1.0);
        if (vLocal.x > r) discard;
        vec4 t = texture2D(map, vUv);
        float fade = vLocal.y > 0.5 ? uAnno : smoothstep(uScan - uScanW, uScan + uScanW, vWX) * uAnno;
        float a = t.a * fade;
        if (a < 0.01) discard;
        gl_FragColor = vec4(t.rgb, a);
        gl_FragColor.rgb = inkSRGB(gl_FragColor.rgb);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: !onTop,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = onTop ? 6 : 2;
  return mesh;
}
