// node faults.mjs <pilot.js> [flights per malfunction] [first flight number]
import { Sim, scenario, addFault, FAULTS } from './sim.js'; import { pathToFileURL } from 'url'; import { resolve } from 'path';
const { createPilot } = await import(pathToFileURL(resolve(process.argv[2]))), N = +(process.argv[3] || 50), S = +(process.argv[4] || 1); let all = 0;
for (const k in FAULTS) { let ok = 0; const why = {}, good = []; for (let i = 0; i < N; i++) { const r = new Sim(addFault(scenario(S + i), k), createPilot).run(); if (r.ok) { ok++; good.push(r.seed); } else why[r.why] = (why[r.why] || 0) + 1; } all += ok; console.log(k.padEnd(8), (100 * ok / N).toFixed(1).padStart(6) + '%', JSON.stringify(why)); }
console.log('total', (100 * all / N / Object.keys(FAULTS).length).toFixed(1) + '%');
