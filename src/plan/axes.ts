// The one axis rule. Plan: x east, y north, metres. three.js: y up.
// Plan [x, y] at height h  ->  world (x, h, -y).
// Nothing else in the code base converts between plan and world or plan and SVG.
export const planToWorld = (x: number, y: number, h = 0): [number, number, number] => [x, h, -y];
export const worldToPlan = (wx: number, _wy: number, wz: number): [number, number] => [wx, -wz];
/** world direction -> plan direction [east, north, up] */
export const worldDirToPlan = (wx: number, wy: number, wz: number): [number, number, number] => [wx, -wz, wy];
/** Heading in plan (radians, CCW from east) -> three.js yaw about +y (0 = looking down -z = north). */
export const planHeadingToYaw = (heading: number) => heading - Math.PI / 2;
/** Plan -> SVG pixel coordinates (y flips: SVG y grows downward). */
export const planToSvg = (x: number, y: number, view: { minX: number; maxY: number; pxPerM: number }): [number, number] =>
  [(x - view.minX) * view.pxPerM, (view.maxY - y) * view.pxPerM];
