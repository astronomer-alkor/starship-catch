// Полёт для игры: погода, отказ, полёт дня, оценка. Без страницы, поэтому им же пользуется bot.mjs
import { Sim, scenario, addFault, FAULTS, rng, qrot } from './sim.js';
import { createManual } from './manual.js';
export const WEATHER = ['calm', 'wind', 'gusts', 'storm', 'fog', 'night'], FAULT_KEYS = Object.keys(FAULTS), MODES = ['easy', 'hard'];
// ветер у земли, м/с, и доля порывов
const AIR = { calm: [0, 5, .1, .2], wind: [14, 19, .3, .4], gusts: [6, 10, .6, .8], storm: [18, 23, .3, .38], fog: [0, 4, .1, .2], night: [1, 6, .1, .2] };
export const faultOf = (seed, fault) => fault === 'random' ? FAULT_KEYS[Math.floor(rng(seed ^ 0x51ed27).u() * FAULT_KEYS.length)] : fault;
export function gameFlight(seed, weather = 'calm', fault = 'none') {
  const sc = scenario(seed), g = rng(seed ^ 0x7a11c3), [a, b, c, d] = AIR[weather], w = g.r(a, b), wa = g.r(0, 2 * Math.PI);
  // корабль приходит со стороны моря, башня впереди по носу
  Object.assign(sc, { kind: 'calm', label: weather, weather, pos: [g.r(190, 430), sc.pos[1], g.r(-170, 170)], prop: g.r(29e3, 33e3), wind: [w * Math.cos(wa), 0, w * Math.sin(wa)], gust: w * g.r(c, d) });
  const f = faultOf(seed, fault); return FAULT_KEYS.includes(f) ? addFault(sc, f) : sc;
}
export const newSeed = () => 1 + Math.floor(Math.random() * 999999);
export function daily(now = new Date()) {
  const day = now.toISOString().slice(0, 10), n = Math.floor(Date.parse(day) / 864e5), g = rng(n * 7919 ^ 0x2545f491); g.u();
  return { day, seed: 1 + Math.floor(g.u() * 999999), weather: WEATHER[Math.floor(g.u() * WEATHER.length)], fault: g.u() < .4 ? 'none' : FAULT_KEYS[Math.floor(g.u() * FAULT_KEYS.length)] };
}
// ---------- итог: звезда за ловлю, звезда за мягкость, звезда за запас топлива
export const STAR = { vDown: 2, vHor: .8, tilt: 3, prop: 10e3 };
export const soft = p => -p.v[1] <= STAR.vDown && Math.hypot(p.v[0], p.v[2]) <= STAR.vHor && p.tilt <= STAR.tilt;
export const stars = (done, pins) => done.ok ? 1 + soft(pins) + (done.prop >= STAR.prop) : 0;
// ---------- метка: куда корабль придёт, если перевернуться сейчас и отпустить ручку.
// Та же физика прогоняется вперёд от нынешнего положения, без порывов и без знания о будущих отказах. Считается по частям, чтобы не держать кадр
export class Forecast {
  constructor() { this.d = null; this.s = null; }
  start(sim, input) {
    const est = sim.cmd.est; if (!est) return; const inp = { ...input, x: 0, y: 0, ignite: true, arms: false }, sc = { ...sim.sc, gust: 0, fault: undefined };
    const s = this.s = new Sim(sc, createManual(inp, { homeR: 0, from: est })); Object.assign(s, { t: sim.t, pos: sim.pos.slice(), vel: sim.vel.slice(), q: sim.q.slice(), w: sim.w.slice(), prop: sim.prop, flap: sim.flap.slice(), eng: sim.eng.map(e => ({ ...e })) }); this.p0 = sim.pos.slice(); this.t0 = s.t;
  }
  // n шагов симулятора; возвращает [dx, dz] от нынешнего положения корабля до места прихода
  run(sim, input, n = 260) {
    if (!this.s) this.start(sim, input); const s = this.s; if (!s) return this.d;
    for (let i = 0; i < n; i++) { const vh = Math.hypot(s.vel[0], s.vel[2]), up = qrot(s.q, [0, 1, 0])[1];
      if (s.done || s.t - this.t0 > 12 || up > .95 && vh < 3.4 && s.t - this.t0 > 1) { const k = s.done ? 0 : 1.1; this.end = [s.pos[0] + s.vel[0] * k, s.pos[2] + s.vel[2] * k]; this.s = null; break; } s.step(); }
    if (this.end) this.d = [this.end[0] - sim.pos[0], this.end[1] - sim.pos[2]]; return this.d;
  }
}
