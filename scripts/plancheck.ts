import { readFileSync } from 'node:fs';
import { checkAll } from '../src/plan/validate';
const plan = JSON.parse(readFileSync('data/plan.json', 'utf8'));
const r = checkAll(plan);
for (const [k, v] of Object.entries(r)) { console.log(k, v.pass ? 'PASS' : 'FAIL', v.summary); for (const x of v.failures) console.log('  F', x); for (const x of v.notes) console.log('  ·', x); }
