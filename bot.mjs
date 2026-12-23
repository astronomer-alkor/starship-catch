// A simulated human player for testing the game. It sees what the player sees, reacts 0.3-0.5 s late, decides 5 times a second and makes mistakes.
// It plays through the same input object as the page.
// node bot.mjs [flights] [easy|hard|all] [weather|all] [malfunction|none|faults] [mid|good] [first flight number]
import { Sim, rng, qrot } from './sim.js'; import { createManual, createInput, speedLever, MANUAL } from './manual.js';
import { gameFlight, Forecast, stars, WEATHER, FAULT_KEYS, MODES } from './flight.js'; import { GameCam } from './gamecam.js'; import { pathToFileURL } from 'url';
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
export const SKILL = { mid: { delay: [.3, .5], err: 1, yawn: .03 }, good: { delay: [.3, .4], err: .5, yawn: .008 } };

export function play(sc, mode, skill = 'mid', log) {
  const K = SKILL[skill], g = rng(sc.seed * 31 + 7 + (mode === 'hard' ? 1 : 0)), N = s => g.n() * s * K.err, inp = createInput(mode), sim = new Sim(sc, createManual(inp)), cam = new GameCam(), mark = new Forecast();
  const delay = g.r(...K.delay), hIgn = 980 + N(190), hArm = 15 + N(5), vEnd = Math.max(.6, 1.5 + N(.35)), biasV = 1 + N(.14), biasHover = N(.05), hist = []; let next = 0, lazy = 0, trim = 0, lastCut = 0, back = false, flat = false, lev = .72, push = 1; const fk = sc.fault?.kind, haste = fk === 'leak' ? 2.6 : 1.7; // про утечку и слабую тягу игрок читает на экране
  if (fk === 'weak') push = .7;
  while (!sim.done) {
    if (sim.n % 5 === 0) { // кадр: камера, метка, приборы
      const up = qrot(sim.q, [0, 1, 0]), d = mark.run(sim, inp, inp.ignite && up[1] > .95 ? 0 : 60), p = sim.last?.pos || sim.pos, v = sim.last?.vel || sim.vel, c = cam.update({ pos: sim.pos, up }, .025, { powered: inp.ignite, held: Math.hypot(inp.x, inp.y) > .08, aspect: 1.2 }); inp.view = c.view;
      const pin = [p[0] + up[0] * 19, p[1] + up[1] * 19, p[2] + up[2] * 19]; hist.push({ t: sim.t, pin, p, v, up: up[1], mark: d && [p[0] + d[0], p[2] + d[1]], n: sim.eng.filter(e => e.st === 'on').length, prop: sim.prop, arm: sim.arm }); if (hist.length > 40) hist.shift();
    }
    if (sim.t >= next) { next = sim.t + .2; const o = hist.findLast(h => h.t <= sim.t - delay); if (o && sim.t > lazy) { if (g.u() < K.yawn) lazy = sim.t + g.r(.5, 1.2); else act(o); } }
    sim.step();
  }
  return { ...sim.done, stars: stars(sim.done, sim.pins()), inp };

  function cut(o, vy, vr) { if (o.n > 1 && sim.t - lastCut > 1.1 && (o.n === 3 ? vy > -50 : vy > -vr - 9 && vy > -36)) { inp.cut++; lastCut = sim.t; } }
  function act(o) {
    const [fx, fz] = inp.view, scr = (x, z) => [-fz * x + fx * z, fx * x + fz * z]; // мир → экран
    const stick = (a, b) => { const m = Math.hypot(a, b), k = m > 1 ? 1 / m : 1; inp.x = m < .1 ? 0 : a * k + N(.07); inp.y = m < .1 ? 0 : b * k + N(.07); };
    const soft = (a, b) => { const m = Math.hypot(a, b) || 1, k = Math.pow(Math.min(1, m), 1 / MANUAL.expo) / m; stick(a * k, b * k); }; // середина ручки мягкая, человек это чувствует
    const H = o.pin[1] - 95 + N(1 + Math.abs(o.pin[1] - 95) * .02), vy = o.v[1] + N(.25 + Math.abs(o.v[1]) * .04), look = (x, z) => { const s = Math.hypot(x, z) * .04 + .5; return scr(x + N(s), z + N(s)); };
    if (!inp.ignite) { // ведём метку к башне
      if (o.p[1] < hIgn - (fk === 'leak' ? 90 : 0)) { inp.ignite = true; inp.x = inp.y = 0; inp.lever = mode === 'easy' ? .72 : .2; return; }
      if (!o.mark) return; const [ex, ey] = look(10 - o.mark[0], -o.mark[1]), [vx, vz] = look(o.v[0], o.v[2]), e = Math.hypot(ex, ey);
      if (mode === 'easy') e < 14 ? stick(0, 0) : stick(ex / 70, ey / 70); else soft(ex / 55 - vx * .02, ey / 55 - vz * .02); return;
    }
    if (o.up < .9 || mode === 'hard' && !flat && Math.hypot(o.v[0], o.v[2]) > 6) { if (mode === 'hard') { if (o.up > .9) cut(o, o.v[1], 42); if (o.up > .5 && (o.n === 1 || o.n === 2 && push < .8) && vy < -40) inp.lever = 1; } return; } flat = true;
    // спуск: чем ближе к рукам, тем медленнее
    const [ex, ey] = look((H > 40 ? 8 : 2.5) - o.pin[0], -o.pin[2]), e = Math.hypot(ex, ey), [vx, vz] = look(o.v[0], o.v[2]), vh = Math.hypot(vx, vz), t = vEnd; let vr = cl(Math.sqrt(2 * haste * Math.max(0, H - 11)) * biasV, t, 42);
    const wait = H < 60 && e > 7 || H < 14 && o.arm < .7; if (wait) vr = H < 60 && e > 7 ? cl((H - 52) * .3, 0, 5) : Math.min(vr, inp.arms ? .9 : .6);
    if (H < -1.5) { inp.arms = false; back = true; } if (back) { vr = o.arm < .3 ? -3 : 0; if (H > 9) back = false; } // проскочил: открыть руки и подняться
    if (mode === 'easy') { // подбирает ползунок по прибору, на глаз
      lev += cl(speedLever(vr) - speedLever(-vy), -.25, .25) * .28; lev = cl(lev, speedLever(vr) - .1, speedLever(vr) + .1); inp.lever = cl(lev + N(.02), 0, 1); e > 24 ? stick(ex / 60, ey / 60) : stick(0, 0); }
    else {
      const a = 2.25, near = H < 60 && e < 12, kd = near ? H < 8 ? .34 : .42 : .5, kp = near ? .16 : .2, vm = H < 60 ? 5 : 8, l = Math.min(1, vm / (kp * e + .01)); soft(kd * (kp * l * ex - vx) / a, kd * (kp * l * ey - vz) / a);
      const m = 120e3 + o.prop, F = o.n * 2.75e6 * push, hov = (m * 9.81 / F - .4) / .6, dv = -vr - vy; trim = cl(trim + dv * .004, -.12, .12); inp.lever = cl(hov * (1 + biasHover) + trim + dv * (m / F / .6) * .8 + N(.03), 0, 1);
      cut(o, vy, vr);
    }
    if (!inp.arms && !back && H < hArm && H > -1 && Math.abs(o.pin[2] + N(.5)) < 1.7 && vh < 1.6) inp.arms = true;
    if (log) log(`${o.t.toFixed(1)} H${H.toFixed(0)} vy${vy.toFixed(1)} vr${vr.toFixed(1)} e${e.toFixed(1)} vh${vh.toFixed(1)} n${o.n} lev${inp.lever.toFixed(2)} arm${o.arm.toFixed(1)} fuel${(o.prop / 1e3).toFixed(1)} ${cam.kind}`);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [n = 100, M = 'all', W = 'all', F = 'none', K = 'mid', S = 1] = process.argv.slice(2), ms = M === 'all' ? MODES : [M], ws = W === 'all' ? WEATHER : [W], fs = F === 'faults' ? FAULT_KEYS : [F];
  for (const m of ms) for (const w of ws) for (const f of fs) { let ok = 0; const why = {}, st = [0, 0, 0, 0]; let pr = 0; for (let i = 0; i < +n; i++) { const r = play(gameFlight(+S + i, w, f), m, K); st[r.stars]++; if (r.ok) { ok++; pr += r.prop; } else why[r.why] = (why[r.why] || 0) + 1; }
    console.log(`${K} ${m} ${w.padEnd(6)} ${f.padEnd(7)} ${(100 * ok / n).toFixed(0).padStart(3)}%  stars ${st.slice(1).join('/')}  fuel ${ok ? (pr / ok / 1e3).toFixed(1) : '–'} t  ${JSON.stringify(why)}`); }
}
