// node bench.mjs <pilot.js> [flights] [first flight number]
import { Sim, scenario } from './sim.js'; import { pathToFileURL } from 'url'; import { resolve } from 'path';
const { createPilot } = await import(pathToFileURL(resolve(process.argv[2]))), N = +(process.argv[3] || 100), S = +(process.argv[4] || 1), by = {}, why = {}, bad = []; let ok = 0;
for (let i = 0; i < N; i++) { const r = new Sim(scenario(S + i), createPilot).run(); const b = by[r.kind] ??= [0, 0]; b[1]++; if (r.ok) { ok++; b[0]++; } else { why[r.why] = (why[r.why] || 0) + 1; bad.push(`${r.seed}:${r.kind}:${r.why}`); } }
console.log(`caught ${ok} of ${N}`, by, why); if (bad.length) console.log(bad.slice(0, 40).join(' '));
