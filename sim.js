// Симулятор возврата корабля Starship к башне. Общий для всех участников, менять нельзя. Версия 2: с неисправностями.
// Работает в node и в браузере: import { Sim, scenario, C } from './sim.js'
// СИ. Мир: x от башни наружу, y вверх, z вбок. Начало координат на земле под точкой ловли.
// Тело: X_b вправо (там закрылки и упоры для ловли), Y_b к носу, Z_b спина. Брюхо смотрит в -Z_b. X_b × Y_b = Z_b.
export const C = {
  g: 9.81, rho0: 1.225, H: 8500,
  L: 52, R: 4.5, dry: 120e3, com: 24,          // длина, радиус, сухая масса, высота центра масс от среза юбки
  thrust: 2.75e6, isp: 330, minThr: 0.4,       // один двигатель у земли
  gimbalMax: 15 * Math.PI / 180, gimbalRate: 30 * Math.PI / 180, thrRate: 0.8,
  engR: 1.5, engAng: [Math.PI / 2, Math.PI / 2 + 2 * Math.PI / 3, Math.PI / 2 + 4 * Math.PI / 3],
  bodyCd: 0.5, axialCdA: 50, flapRate: 1.5, flapSide: 0.25,
  // закрылки: перед-право, перед-лево, зад-право, зад-лево. y от центра масс
  flaps: [{ x: 7, y: 20, A: 25 }, { x: -7, y: 20, A: 25 }, { x: 7.5, y: -19, A: 45 }, { x: -7.5, y: -19, A: 45 }],
  rcs: 0.6e6,                                  // момент малых двигателей по каждой оси, Н·м
  pinY: 19,                                    // упоры на ±X_b, на 19 м выше центра масс
  armY: 95, armX0: -10, armLen: 22, armZ: 5, armOpen: 35 * Math.PI / 180, armTime: 3,
  tower: { x0: -22, x1: -10, z: 6, h: 146 },
  dt: 1 / 200, ctrlEvery: 4, tMax: 90,
  lim: { vDown: 2.5, vHor: 1.5, tilt: 5, rate: 5, roll: 12, xMin: -4, xMax: 7 },
};
const cl = (v, a, b) => v < a ? a : v > b ? b : v, num = v => Number.isFinite(v) ? v : 0;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
export const qrot = (q, v) => { const u = [q[1], q[2], q[3]], t = cross(u, v).map(x => 2 * x), c = cross(u, t); return [v[0] + q[0] * t[0] + c[0], v[1] + q[0] * t[1] + c[1], v[2] + q[0] * t[2] + c[2]]; };
export const qinv = q => [q[0], -q[1], -q[2], -q[3]];
const qnorm = q => { const n = Math.hypot(...q); return q.map(x => x / n); };
const axis = (x, y, z, a) => { const s = Math.sin(a / 2); return [Math.cos(a / 2), x * s, y * s, z * s]; };
export function rng(seed) { let a = seed >>> 0; const u = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return { u, r: (a, b) => a + (b - a) * u(), n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) }; }

// Неисправности. Без sc.fault полёт точно такой же, как раньше. rt хранится отдельно, чтобы не сдвигать общий генератор.
export const FAULTS = {
  stuck: 'заклинил дроссель одного двигателя', weak: 'двигатели недодают тягу', gimbal: 'двигатель застрял в повороте', oneLeft: 'запустился только один двигатель', leak: 'утечка топлива',
  flap: 'закрылок оторвало', rcs: 'не работают малые двигатели', nav: 'навигация врёт скачками', blind: 'датчики пропадают на секунды', arm: 'руки башни смыкаются втрое медленнее',
};
export function addFault(sc, kind) {
  const g = rng(sc.seed ^ 0x3c6ef372), D = Math.PI / 180, f = { kind, i: Math.floor(g.u() * 3), a: g.u(), t: 0 };
  if (kind === 'stuck') Object.assign(f, { t: g.r(.5, 4), level: g.u() < .5 ? g.r(.4, .55) : g.r(.8, 1) });
  if (kind === 'weak') f.k = g.r(.6, .75);
  if (kind === 'gimbal') { const b = g.r(4, 9) * D, a = g.r(0, 6.283); Object.assign(f, { gx: b * Math.cos(a), gz: b * Math.sin(a) }); }
  if (kind === 'leak') Object.assign(f, { t: g.r(3, 18), rate: g.r(250, 450) });
  if (kind === 'flap') Object.assign(f, { i: Math.floor(g.u() * 4), t: g.r(2, 14) });
  if (kind === 'nav') f.s = g.r(15, 60);
  if (kind === 'blind') f.d = g.r(1, 2);
  return { ...sc, kind: 'calm', prop: sc.kind === 'lowFuel' ? 3e4 : sc.prop, fault: f };
}
// Условия полёта по номеру. kind: calm, wind, noStart (один двигатель не запустится), dies (один погаснет в полёте), lowFuel
export function scenario(seed) {
  const g = rng(seed), k = g.u(), D = Math.PI / 180;
  const kind = k < .35 ? 'calm' : k < .6 ? 'wind' : k < .78 ? 'noStart' : k < .9 ? 'dies' : 'lowFuel';
  const w = kind === 'wind' ? g.r(9, 16) : g.r(0, 8), wa = g.r(0, 2 * Math.PI);
  return { seed, kind, pos: [g.r(-250, 450), g.r(2600, 3200), g.r(-250, 250)], vel: [g.r(-12, 12), -g.r(80, 95), g.r(-12, 12)],
    pitch: g.r(-8, 8) * D, roll: g.r(-6, 6) * D, heading: g.r(-6, 6) * D,
    prop: kind === 'lowFuel' ? g.r(19e3, 22e3) : g.r(27e3, 33e3),
    wind: [w * Math.cos(wa), 0, w * Math.sin(wa)], gust: (kind === 'wind' ? g.r(.15, .3) : g.r(.05, .2)) * w,
    badEngine: Math.floor(g.u() * 3), dieAfter: g.r(1, 9), startDelay: [g.r(.5, 1), g.r(.5, 1), g.r(.5, 1)] };
}

export class Sim {
  // createPilot() возвращает функцию pilot(sensors) → команды. Вызывается 50 раз в секунду.
  constructor(sc, createPilot) {
    this.sc = sc; this.g = rng(sc.seed ^ 0x5bd1e995); this.pilot = createPilot();
    this.t = 0; this.n = 0; this.pos = sc.pos.slice(); this.vel = sc.vel.slice(); this.w = [0, 0, 0]; this.prop = sc.prop;
    // брюхом вниз, нос к башне (-x)
    const base = qmul(axis(0, 1, 0, Math.PI / 2), axis(1, 0, 0, -Math.PI / 2));
    this.q = qnorm(qmul(axis(0, 1, 0, sc.heading), qmul(base, qmul(axis(1, 0, 0, sc.pitch), axis(0, 1, 0, sc.roll)))));
    this.eng = [0, 1, 2].map(() => ({ st: 'off', thr: 0, gx: 0, gz: 0, t0: 0 }));
    this.flap = [.5, .5, .57, .57]; this.arm = 0; this.gv = [0, 0, 0]; this.done = null; this.cmd = {}; this.f = sc.fault || {}; this.fg = rng(sc.seed ^ 0x1b873593); this.jump = [0, 0, 0]; this.jt = 0; this.hold = null; this.ht = 8 + 4 * this.fg.u();
  }
  get mass() { return C.dry + this.prop; }
  windAt(y) { const k = Math.pow(cl(y, 5, 3000) / 100, .14); return [this.sc.wind[0] * k + this.gv[0], this.gv[1], this.sc.wind[2] * k + this.gv[2]]; }
  sensors() {
    const s = this.clean(), f = this.f, g = this.fg;
    if (f.kind === 'nav') { if (this.t > this.jt) { const on = this.jump[0] === 0; this.jump = on ? [g.n() * f.s, g.n() * f.s * .5, g.n() * f.s] : [0, 0, 0]; this.jt = this.t + (on ? g.r(.1, .5) : g.r(.3, 1.5)); } s.pos = s.pos.map((v, i) => v + this.jump[i]); }
    if (f.kind === 'blind') { if (this.t > this.ht) { if (this.hold) { this.hold = null; this.ht = this.t + g.r(2, 5); } else { this.hold = s; this.ht = this.t + f.d; } } if (this.hold) return JSON.parse(JSON.stringify(this.hold)); }
    return s;
  }
  clean() {
    const n = s => this.g.n() * s, D = Math.PI / 180;
    return { t: this.t, pos: this.pos.map(v => v + n(.15)), vel: this.vel.map(v => v + n(.05)),
      q: qnorm(qmul(this.q, [1, n(.05 * D), n(.05 * D), n(.05 * D)])), omega: this.w.map(v => v + n(.05 * D)),   // omega в осях тела
      prop: this.prop, mass: this.mass, arm: this.arm, flaps: this.flap.slice(),
      engines: this.eng.map(e => ({ state: e.st === 'dead' ? 'dead' : e.st, throttle: e.thr, gx: e.gx, gz: e.gz })) };
  }
  // высота упоров, наклон, отклонение разворота, скорость упоров
  pins() {
    const up = qrot(this.q, [0, 1, 0]), X = qrot(this.q, [1, 0, 0]), p = add(this.pos, up, C.pinY), D = 180 / Math.PI;
    const v = add(this.vel, qrot(this.q, cross(this.w, [0, C.pinY, 0])));
    return { p, v, up, tilt: Math.acos(cl(up[1], -1, 1)) * D, roll: Math.acos(cl(Math.abs(X[2]) / Math.hypot(X[0], X[2]), 0, 1)) * D };
  }
  step() {
    if (this.done) return this.done;
    const dt = C.dt, sc = this.sc, f0 = this.f;
    if (this.n % C.ctrlEvery === 0) { const c = this.pilot(this.sensors()) || {}; this.cmd = JSON.parse(JSON.stringify(c)); }
    const c = this.cmd; this.n++; this.t += dt;
    // ветер с порывами
    for (let i = 0; i < 3; i++) this.gv[i] += (-this.gv[i] / 2.5) * dt + (i === 1 ? .4 : 1) * sc.gust * Math.sqrt(2 * dt / 2.5) * this.g.n();
    // приводы
    for (let i = 0; i < 4; i++) { const d = cl(num(c.flaps?.[i] ?? .5), 0, 1) - this.flap[i]; this.flap[i] += cl(d, -C.flapRate * dt, C.flapRate * dt); if (f0.kind === 'flap' && f0.i === i && this.t > f0.t) this.flap[i] = 0; }
    if (f0.kind === 'leak' && this.t > f0.t) this.prop = Math.max(0, this.prop - f0.rate * dt);
    this.arm = cl(this.arm + (c.closeArms ? 1 : -1) * dt / (f0.kind === 'arm' ? C.armTime * 3 : C.armTime), 0, 1);
    let F = [0, 0, 0], M = [0, 0, 0];
    this.eng.forEach((e, i) => {
      const k = c.engines?.[i] || {};
      if (e.st === 'off' && k.on) { e.st = 'starting'; e.t0 = this.t; }
      if (e.st === 'starting' && this.t - e.t0 > sc.startDelay[i]) { if (sc.kind === 'noStart' && i === sc.badEngine || f0.kind === 'oneLeft' && i !== f0.i) e.st = 'dead'; else { e.st = 'on'; e.thr = C.minThr; e.t1 = this.t; } }
      if (e.st === 'on' && !k.on) e.st = 'spent';                                             // выключенный заново не запускается
      if (e.st === 'on' && sc.kind === 'dies' && i === sc.badEngine && this.t - e.t1 > sc.dieAfter) e.st = 'dead';
      if (this.prop <= 0 && e.st === 'on') e.st = 'dead';
      if (e.st === 'on') e.thr += cl(cl(num(k.throttle), C.minThr, 1) - e.thr, -C.thrRate * dt, C.thrRate * dt); else e.thr = 0;
      const jam = f0.kind === 'stuck' && i === f0.i && e.st === 'on' && this.t - e.t1 > f0.t; if (jam) e.thr = f0.level;
      for (const a of ['gx', 'gz']) e[a] += cl(cl(num(k[a]), -C.gimbalMax, C.gimbalMax) - e[a], -C.gimbalRate * dt, C.gimbalRate * dt);
      if (f0.kind === 'gimbal' && i === f0.i) { e.gx = f0.gx; e.gz = f0.gz; }
      if (!e.thr) return;
      // gx > 0 толкает хвост в +X_b, gz > 0 толкает хвост в +Z_b
      const T = e.thr * C.thrust * (f0.kind === 'weak' ? f0.k : 1), d = [Math.sin(e.gx), 0, Math.sin(e.gz)]; d[1] = Math.sqrt(1 - d[0] ** 2 - d[2] ** 2);
      const f = d.map(x => x * T), r = [C.engR * Math.cos(C.engAng[i]), -C.com, C.engR * Math.sin(C.engAng[i])];
      F = add(F, f); M = add(M, cross(r, f)); this.prop = Math.max(0, this.prop - T / (C.isp * C.g) * dt);
    });
    // воздух: обтекание поперёк корпуса по 8 сечениям, вдоль оси, закрылки
    const rho = C.rho0 * Math.exp(-this.pos[1] / C.H), va = qrot(qinv(this.q), add(this.vel, this.windAt(this.pos[1]), -1));
    for (let i = 0; i < 8; i++) {
      const y = (i + .5) / 8 * C.L - C.com, vl = add(va, cross(this.w, [0, y, 0])), s = Math.hypot(vl[0], vl[2]), k = -.5 * rho * C.bodyCd * 2 * C.R * C.L / 8 * s;
      const f = [k * vl[0], 0, k * vl[2]]; F = add(F, f); M = add(M, cross([0, y, 0], f));
    }
    F[1] -= .5 * rho * C.axialCdA * Math.abs(va[1]) * va[1];
    C.flaps.forEach((p, i) => { const r = [p.x, p.y, 0], vl = add(va, cross(this.w, r)), k = -.5 * rho * p.A * this.flap[i] * Math.abs(vl[2]) * vl[2];
      const f = [-Math.sign(p.x) * C.flapSide * Math.abs(k), 0, k]; F = add(F, f); M = add(M, cross(r, f)); });
    for (let i = 0; i < 3; i++) M[i] += cl(num(c.rcs?.[i]), -1, 1) * (f0.kind === 'rcs' ? 0 : C.rcs);
    // движение
    const m = this.mass, I = [m * 250, m * 16, m * 250], Iw = this.w.map((x, i) => x * I[i]), gy = cross(this.w, Iw);
    this.w = this.w.map((x, i) => x + (M[i] - gy[i]) / I[i] * dt);
    const a = qrot(this.q, F).map(x => x / m); a[1] -= C.g; this.acc = a;
    const p0 = this.pins(); this.vel = add(this.vel, a, dt); this.pos = add(this.pos, this.vel, dt);
    this.q = qnorm(this.q.map((v, i) => v + .5 * dt * qmul(this.q, [0, ...this.w])[i]));
    return this.check(p0);
  }
  end(ok, why, extra) { const p = this.pins(); return this.done = { ok, why, t: this.t, prop: this.prop, kind: this.sc.kind, seed: this.sc.seed, speed: Math.hypot(...p.v), tilt: p.tilt, off: Math.hypot(p.p[0], p.p[2]), ...extra }; }
  check(p0) {
    const { p, v, up, tilt, roll } = this.pins(), L = C.lim, base = add(this.pos, up, -C.com), nose = add(this.pos, up, C.L - C.com);
    if (Math.min(base[1], nose[1]) <= 0) return this.end(false, 'ground');
    for (let i = 0; i <= 12; i++) { const s = add(base, add(nose, base, -1), i / 12), T = C.tower; if (s[1] < T.h && s[0] - C.R < T.x1 && s[0] + C.R > T.x0 && Math.abs(s[2]) < T.z + C.R) return this.end(false, 'tower'); }
    // руки: отрезки от башни, корпус может прижаться к руке не больше чем на 1.5 м
    if (up[1] > .5 && base[1] < C.armY && nose[1] > C.armY) {
      const s = add(base, up, (C.armY - base[1]) / up[1]), a = (1 - this.arm) * C.armOpen;
      for (const sg of [1, -1]) { const d = [Math.cos(a), sg * Math.sin(a)], q = [s[0] - C.armX0, s[2] - sg * C.armZ], u = cl(q[0] * d[0] + q[1] * d[1], 0, C.armLen);
        if (Math.hypot(q[0] - d[0] * u, q[1] - d[1] * u) < C.R - 1.5) return this.end(false, 'arms'); }
      if (this.arm > .98 && p0.p[1] < C.armY && p[1] >= C.armY) return this.end(false, 'arms');
      if (this.arm > .98 && p0.p[1] >= C.armY && p[1] < C.armY) {
        const rate = Math.hypot(...this.w) * 180 / Math.PI;
        const why = p[0] < L.xMin || p[0] > L.xMax ? 'missed pins' : -v[1] > L.vDown ? 'too fast' : Math.hypot(v[0], v[2]) > L.vHor ? 'drifting' : tilt > L.tilt ? 'tilted' : rate > L.rate ? 'rotating' : roll > L.roll ? 'rolled' : null;
        return this.end(!why, why || 'caught');
      }
    }
    if (this.t > C.tMax) return this.end(false, 'timeout');
    return null;
  }
  run() { while (!this.done) this.step(); return this.done; }
}
