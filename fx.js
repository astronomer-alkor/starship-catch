// Дым, пар, огонь и обломки. Время берётся из полёта, поэтому пауза и замедление работают сами
const R = Math.random, sat = x => Math.max(0, Math.min(1, x));
export class FX {
  constructor() { this.clear(); }
  clear() { this.p = []; this.acc = {}; this.fire = 0; this.firePos = [0, 5, 0]; this.pool = null; this.wreck = null; this.torn = null; }
  add(x, y, z, vx, vy, vz, s, gs, a, life, c, o = {}) { if (this.p.length > 620) this.p.shift(); this.p.push({ x, y, z, vx, vy, vz, s, gs, a0: a, a: 0, life, age: 0, c, h: 0, h0: o.h || 0, hl: o.hl || 1, buoy: o.b || 0, drag: o.d ?? 1, add: o.add || 0, r: R() * 6.28, vr: (R() - .5) * .5, sd: R() * 9, w: o.w ?? 1, ty: o.ty || 0 }); }
  rate(k, n, dt, f) { let a = (this.acc[k] || 0) + n * dt; while (a >= 1) { a--; f(); } this.acc[k] = a; }
  // S: положение корабля, тяга; W: ветер
  ship(S, dt, W) {
    const T = S.eng.reduce((a, e) => a + e.thr, 0), up = S.up, b = [S.pos[0] - up[0] * 24, S.pos[1] - up[1] * 24, S.pos[2] - up[2] * 24];
    if (T > .05) {
      this.rate('trail', 30 + 8 * T, dt, () => { const k = 34 + R() * 26, j = () => (R() - .5) * 6; const l = -R() * dt; b[0] += S.vel[0] * l; b[1] += S.vel[1] * l; b[2] += S.vel[2] * l; this.add(b[0] - up[0] * k + j(), Math.max(1, b[1] - up[1] * k), b[2] - up[2] * k + j(), S.vel[0] * .3 - up[0] * 30, S.vel[1] * .3 - up[1] * 30, S.vel[2] * .3 - up[2] * 30, 6, 9, .036, 3.4, [.62, .60, .60], { d: 1.4, b: 1.5 }); });
      const h = up[1] > .3 ? b[1] / up[1] : 1e9, k = sat((175 - h) / 110) * Math.min(1.4, .35 + T);
      if (k > .02) { const gx = b[0] - up[0] * h, gz = b[2] - up[2] * h;
        this.rate('gnd', 58 * k, dt, () => { const a = R() * 6.283, v = 20 + 30 * R(), c = Math.cos(a), s = Math.sin(a), d = R() < .45, q = 4 + R() * 9; this.add(gx + c * q, 1.5 + R() * 2, gz + s * q, c * v, 1 + R() * 5, s * v, 3.5 + R() * 3, 6 + R() * 4, (d ? .30 : .36) * Math.min(1, .35 + k), 3.6 + R() * 2.6, d ? [.50, .44, .37] : [.80, .79, .78], { d: .95, b: 1.3 }); }); }
    }
    // струи малых двигателей
    const rc = S.rcs; if (rc) for (let i = 0; i < 3; i++) if (Math.abs(rc[i]) > .45) this.rate('rcs' + i, 22 * Math.abs(rc[i]), dt, () => { const s = Math.sign(rc[i]), X = S.X, Z = S.Z, n = i === 0 ? [Z, -s] : i === 2 ? [X, s] : [Z, s], y = i === 1 ? 6 : 22, d = n[0], e = n[1], o = i === 1 ? 3 : 0, v = 22; const p = [0, 1, 2].map(k => S.pos[k] + up[k] * y + d[k] * e * 3.6 + X[k] * o);
      this.add(p[0], p[1], p[2], S.vel[0] + d[0] * e * v, S.vel[1] + d[1] * e * v, S.vel[2] + d[2] * e * v, .7, 10, .10, .30, [.85, .85, .87], { d: 2.5 }); });
  }
  vent(S, dt, k) { const up = S.up; this.rate('vent', 9 * k, dt, () => { const s = R() < .5 ? 1 : -1; this.add(S.pos[0] + S.X[0] * 4.5 * s, S.pos[1] - 6 * up[1] + R() * 3, S.pos[2] + S.X[2] * 4.5 * s, S.X[0] * s * 5, -1.5, S.X[2] * s * 5, .8, 2.6, .20 * k, 2.6, [.9, .9, .9], { d: 1.2, b: -.6 }); });
    this.rate('skirt', 10 * k, dt, () => this.add(S.pos[0] + (R() - .5) * 5, S.pos[1] - 25, S.pos[2] + (R() - .5) * 5, (R() - .5) * 3, -4, (R() - .5) * 3, 1.6, 3, .16 * k, 3, [.62, .60, .58], { d: .8, b: 1 })); }
  // утечка: топливо вырывается из борта и сразу испаряется
  leak(S, dt) { const v = S.vel, X = S.X, up = S.up, Z = S.Z; this.rate('leak', 46, dt, () => { const l = R() * dt, o = [0, 1, 2].map(k => S.pos[k] - v[k] * l - up[k] * 9 + X[k] * 4.6 + Z[k] * 1.5), j = () => (R() - .5) * 5; this.add(o[0], o[1], o[2], v[0] * .75 + X[0] * 17 + j(), v[1] * .75 + X[1] * 17 + j(), v[2] * .75 + X[2] * 17 + j(), .9, 5.5, .42, 1.5, [.93, .95, .98], { d: 1.6 }); }); }
  // пыль, которую ветер гонит по площадке
  dust(W, dt) { const s = Math.hypot(W[0], W[2]); if (s < 8) return; this.rate('dust', Math.min(16, (s - 6) * .9), dt, () => { const a = (R() - .5) * 150, b = -70 - R() * 50, x = W[0] / s, z = W[2] / s; this.add(x * b - z * a, 2, z * b + x * a, W[0], .3, W[2], 4 + 4 * R(), 3.2, .16, 5.5, [.60, .52, .42], { d: 2, b: .25 }); }); }
  // оторванный закрылок отстаёт от корабля и кувыркается
  tear(i, S, c) { const s = c.x > 0 ? 1 : -1; this.torn = { i, c: [c.x, c.y], q: S.q.slice(), p: [0, 1, 2].map(k => S.pos[k] + S.X[k] * c.x + S.up[k] * c.y), v: [0, 1, 2].map(k => S.vel[k] * .93 + S.X[k] * s * 9 + S.Z[k] * 6), w: [2.6, 1.1 * s, 3.1 * s] };
    for (let n = 0; n < 16; n++) this.add(...this.torn.p, S.vel[0] + (R() - .5) * 26, S.vel[1] + R() * 24, S.vel[2] + (R() - .5) * 26, 1.2, 5, .5, 1.6, [.35, .33, .32], { d: 1.4, h: .5, hl: .5 }); }
  boom(p, k, vel = [0, 0, 0]) {
    this.fire = Math.max(this.fire, k); this.firePos = [p[0], Math.max(8, p[1] + 6), p[2]];
    for (let i = 0; i < 70 * k; i++) { const a = R() * 6.283, e = Math.asin(R() * (p[1] < 30 ? 1 : 2) - (p[1] < 30 ? 0 : 1)), v = (14 + 40 * R()) * (.5 + .5 * k), c = Math.cos(e); this.add(p[0] + (R() - .5) * 14 * k, Math.max(2, p[1] + R() * 8 * k), p[2] + (R() - .5) * 14 * k, Math.cos(a) * c * v + vel[0] * .3, Math.sin(e) * v + vel[1] * .15, Math.sin(a) * c * v + vel[2] * .3, (5 + 5 * R()) * k, 9 * k, .85, 3 + 4 * R(), [.066, .066, .072], { h: 1.15, hl: 1 + 1.5 * R(), d: 1.5, b: 6.5 }); }
    for (let i = 0; i < 34 * k; i++) { const a = R() * 6.283, v = 45 + 45 * R(); if (p[1] < 40) this.add(p[0], 2, p[2], Math.cos(a) * v, 1 + 3 * R(), Math.sin(a) * v, 5, 9, .34, 4 + 2 * R(), [.52, .46, .39], { d: 1, b: .8 }); }
  }
  smash(p, vel, q) { this.boom([p[0], 5, p[2]], 1.25, vel); this.pool = { p: [p[0], 1, p[2]], t: 0 };
    this.wreck = Array.from({ length: 11 }, (_, i) => { const a = R() * 6.283, v = 4 + 15 * R(); return { p: [p[0] + (R() - .5) * 16, 2 + R() * 10, p[2] + (R() - .5) * 16], v: [Math.cos(a) * v + vel[0] * .4, 5 + 14 * R(), Math.sin(a) * v + vel[2] * .4], q: norm([R() - .5, R() - .5, R() - .5, R() - .5]), w: [0, 1, 2].map(() => (R() - .5) * 5) }; }); }
  step(dt, W) {
    if (dt <= 0) return; this.fire *= Math.exp(-dt * (this.pool ? 1.1 : 2.6)); 
    if (this.pool) { const o = this.pool; o.t += dt; const k = Math.exp(-o.t / 40); this.fire = Math.max(this.fire, .085 * k * (1 + .25 * Math.sin(o.t * 17) * Math.sin(o.t * 7.3)));
      this.rate('pf', 26 * k, dt, () => this.add(o.p[0] + (R() - .5) * 26, 2, o.p[2] + (R() - .5) * 22, 0, 6 + 6 * R(), 0, 3.5 + 2 * R(), 3, .8, 1.5 + R(), [.05, .045, .04], { h: 1.05, hl: .9, d: .6, b: 7 }));
      this.rate('ps', 17 * k, dt, () => this.add(o.p[0] + (R() - .5) * 20, 9, o.p[2] + (R() - .5) * 18, 0, 11, 0, 6, 5, .5, 11, [.072, .072, .078], { d: .35, b: 5.2 })); }
    if (this.wreck) for (const w of this.wreck) { w.v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt; const g = 1.2; if (w.p[1] < g) { w.p[1] = g; if (w.v[1] < 0) w.v[1] *= -.25; const f = Math.exp(-dt * 3.5); w.v[0] *= f; w.v[2] *= f; w.w = w.w.map(x => x * f); } w.q = spin(w.q, w.w, dt); }
    if (this.torn) { const w = this.torn, f = Math.exp(-dt * .55); for (let i = 0; i < 3; i++) { w.v[i] = W[i] + (w.v[i] - W[i]) * f; } w.v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt; if (w.p[1] < 1) { w.p[1] = 1; w.v = [0, 0, 0]; w.w = [0, 0, 0]; } w.q = spin(w.q, w.w, dt); }
    const o = []; for (const p of this.p) { p.age += dt; if (p.age >= p.life) continue; const k = 1 - Math.exp(-p.drag * dt), g = sat(p.y / 25 + .35) * p.w; p.vx += (W[0] * g - p.vx) * k; p.vy += (p.buoy - p.vy) * k; p.vz += (W[2] * g - p.vz) * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.s * .25) p.y += (p.s * .25 - p.y) * .5; p.gs *= Math.exp(-dt * .45); p.s += p.gs * dt; p.r += p.vr * dt; const u = p.age / p.life; p.a = p.a0 * sat(p.age / .12) * Math.pow(1 - u, 1.25); p.h = p.h0 * sat(1 - p.age / p.hl); o.push(p); } this.p = o;
  }
}
const spin = ([a, b, c, d], [x, y, z], dt) => { const h = dt / 2; return norm([a - h * (b * x + c * y + d * z), b + h * (a * x + y * d - z * c), c + h * (a * y + z * b - x * d), d + h * (a * z + x * c - y * b)]); };
const norm = q => { const n = Math.hypot(...q); return q.map(x => x / n); };
