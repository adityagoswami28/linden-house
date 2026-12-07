// Plan schema. Units: metres. Axes: x east, y north (see axes.ts, the only code that maps axes).

export type Vec2 = [number, number];

export interface PlanMeta {
  name: string;
  description?: string;
  units: 'm';
  axes: string;
  source: string;
  wallHeight: number;
  cutHeight: number;
  eyeHeight: number;
}

export interface WallSpec {
  id: string;
  a: string;
  b: string;
  thickness: number;
  kind: 'exterior' | 'interior';
}

export type OpeningType = 'door' | 'window' | 'opening';

export interface OpeningSpec {
  id: string;
  type: OpeningType;
  wall: string;
  /** metres from node a to the opening centre, along the wall centre-line */
  offset: number;
  width: number;
  sill: number;
  head: number;
  /** door only: which end of the opening the hinge is at ('a' = side nearer node a) */
  hinge?: 'a' | 'b';
  /** door only: room the leaf swings into */
  swingInto?: string;
  entrance?: boolean;
}

export interface RoomSpec {
  id: string;
  name: string;
  label: string;
  loop: string[];
  floor: 'oak' | 'tile';
  expect: { clear: Vec2; netArea: number; source: 'printed' | 'inferred' };
}

export interface FurnitureSpec {
  id: string;
  type: string;
  room: string;
  /** [width along local x, depth along local y, height]; local front faces -y */
  size: [number, number, number];
  /** centre of the footprint, plan metres */
  at: Vec2;
  /** degrees, counter-clockwise seen from above */
  rotation: number;
  /** flat items (rugs) are walkable and excluded from overlap checks */
  flat?: boolean;
}

export interface DimensionChain {
  axis: 'x' | 'y';
  at: number;
  items: string[];
}

export interface Plan {
  meta: PlanMeta;
  nodes: Record<string, Vec2>;
  walls: WallSpec[];
  openings: OpeningSpec[];
  rooms: RoomSpec[];
  overall: { outside: Vec2; source: string };
  dimensionChains: DimensionChain[];
  furniture: FurnitureSpec[];
}
