// The one axis rule. Plan: x east, y north, metres. three.js: y up.
// Plan [x, y] at height h  ->  world (x, h, -y).
// Nothing else in the code base converts between plan and world or plan and SVG.

export function planToWorld(x: number, y: number, h = 0): [number, number, number] {
  return [x, h, -y];
}

export function worldToPlan(wx: number, _wy: number, wz: number): [number, number] {
  return [wx, -wz];
}

/** Plan direction (dx, dy) -> world direction (dx, 0, -dy). */
export function planDirToWorld(dx: number, dy: number): [number, number, number] {
  return [dx, 0, -dy];
}

/** Heading in plan (radians, CCW from east) -> three.js yaw about +y (0 = looking down -z = north). */
export function planHeadingToYaw(heading: number): number {
  return heading - Math.PI / 2;
}

export function yawToPlanHeading(yaw: number): number {
  return yaw + Math.PI / 2;
}

/** Plan -> SVG pixel coordinates (y flips: SVG y grows downward). */
export function planToSvg(
  x: number,
  y: number,
  view: { minX: number; maxY: number; pxPerM: number },
): [number, number] {
  return [(x - view.minX) * view.pxPerM, (view.maxY - y) * view.pxPerM];
}

/** world direction -> plan direction [east, north, up] */
export function worldDirToPlan(wx: number, wy: number, wz: number): [number, number, number] {
  return [wx, -wz, wy];
}
