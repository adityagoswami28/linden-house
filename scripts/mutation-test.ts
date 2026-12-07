// Mutation tests for the plan checks: each mutation must make at least one row fail.
import { readFileSync } from 'node:fs';
import { checkAll } from '../src/plan/validate';
const base = JSON.parse(readFileSync('data/plan.json', 'utf8'));
const muts: [string, (p: any) => void][] = [
  ['room expect off by 5 cm', (p) => { p.rooms[0].expect.clear[0] += 0.05; }],
  ['node moved 3 cm', (p) => { p.nodes.n9[0] += 0.03; }],
  ['door into corner', (p) => { p.openings[2].offset = 2.9; }],
  ['two windows overlap', (p) => { p.openings.push({ ...p.openings[4], id: 'x', offset: 3.0, width: 1 }); }],
  ['sofa into wall', (p) => { p.furniture.find((f: any) => f.id === 'sofa').at = [3.35, 0.3]; }],
  ['wardrobe in door swing', (p) => { p.furniture.find((f: any) => f.id === 'wardrobe').at = [6.56, 4.1]; }],
  ['door removed (room unreachable)', (p) => { p.openings = p.openings.filter((o: any) => o.id !== 'door_bath'); }],
  ['chain thickness wrong', (p) => { p.walls[0].thickness = 0.25; }],
  ['wall thickness changed (overall size)', (p) => { p.walls[3].thickness = 0.3; }],
];
let bad = 0;
for (const [name, fn] of muts) {
  const p = structuredClone(base); fn(p);
  let failed: string[] = [];
  try { const r = checkAll(p); failed = Object.entries(r).filter(([, v]) => !v.pass).map(([k, v]) => `${k}: ${v.failures[0]}`); } catch (e) { failed = ['threw ' + (e as Error).message]; }
  console.log(failed.length ? 'caught ' : 'MISSED ', name, '→', failed[0] ?? '');
  if (!failed.length) bad++;
}
process.exit(bad ? 1 : 0);
