// The plan drawn as SVG from the same derived geometry. Used by the plan-vs-model check.
import { cutWallPolygons, type Derived } from './derive';
import { planToSvg } from './axes';

export const TOP_VIEW = { pxPerM: 100, margin: 0.5 };

export function topViewFrame(d: Derived) {
  const m = TOP_VIEW.margin;
  const minX = d.bounds.minX - m, maxX = d.bounds.maxX + m, minY = d.bounds.minY - m, maxY = d.bounds.maxY + m;
  return {
    minX, maxX, minY, maxY,
    widthPx: Math.round((maxX - minX) * TOP_VIEW.pxPerM),
    heightPx: Math.round((maxY - minY) * TOP_VIEW.pxPerM),
    pxPerM: TOP_VIEW.pxPerM,
  };
}

/** walls cut at the plan cut height, solid black on white, at 100 px per metre */
export function wallsSvg(d: Derived): string {
  const f = topViewFrame(d);
  const view = { minX: f.minX, maxY: f.maxY, pxPerM: f.pxPerM };
  const paths = cutWallPolygons(d).map(({ wallId, polygon }) => {
    const dd = polygon.map((p, i) => { const [x, y] = planToSvg(p[0], p[1], view); return `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`; }).join(' ');
    return `<path data-wall="${wallId}" d="${dd} Z"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f.widthPx}" height="${f.heightPx}" viewBox="0 0 ${f.widthPx} ${f.heightPx}">
<rect width="100%" height="100%" fill="#ffffff"/>
<g fill="#000000" stroke="none">
${paths.join('\n')}
</g>
</svg>`;
}
