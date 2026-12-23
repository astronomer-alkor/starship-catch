// Математика и построение моделей. Вершина: позиция(3), нормаль(3), материал(1)
export const M4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, t, u) { const z = V.unit(V.sub(e, t)), x = V.unit(V.cross(u, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); },
  fromQ(q, p) { const [w, x, y, z] = q; return new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 0, 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 0, 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y), 0, p[0], p[1], p[2], 1]); },
  trans(p) { const m = M4.id(); m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; return m; },
  // поворот вокруг оси (единичной) через точку
  axis(o, d, a) { const h = Math.sin(a / 2), m = M4.fromQ([Math.cos(a / 2), d[0] * h, d[1] * h, d[2] * h], [0, 0, 0]); return M4.mul(M4.trans(o), M4.mul(m, M4.trans([-o[0], -o[1], -o[2]]))); },
  inv(m) { const a = m, b = new Float32Array(16); // обращение 4x4
    const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3], s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3];
    const c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10], c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9];
    const d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
    b[0] = (a[5] * c5 - a[6] * c4 + a[7] * c3) * d; b[1] = (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d; b[2] = (a[13] * s5 - a[14] * s4 + a[15] * s3) * d; b[3] = (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d;
    b[4] = (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d; b[5] = (a[0] * c5 - a[2] * c2 + a[3] * c1) * d; b[6] = (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d; b[7] = (a[8] * s5 - a[10] * s2 + a[11] * s1) * d;
    b[8] = (a[4] * c4 - a[5] * c2 + a[7] * c0) * d; b[9] = (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d; b[10] = (a[12] * s4 - a[13] * s2 + a[15] * s0) * d; b[11] = (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d;
    b[12] = (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d; b[13] = (a[0] * c3 - a[1] * c1 + a[2] * c0) * d; b[14] = (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d; b[15] = (a[8] * s3 - a[9] * s1 + a[10] * s0) * d; return b; },
};
export const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }, mix: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};
export const MAT = { hull: 0, dark: 1, steel: 2, concrete: 3, bell: 4, flap: 5, white: 6, black: 7, lamp: 8, crane: 9, bush: 10, pipe: 11, inner: 12, burnt: 13 };

class Mesh {
  constructor() { this.d = []; }
  tri(a, b, c, m, na, nb, nc) { const n = na ? null : V.unit(V.cross(V.sub(b, a), V.sub(c, a))); this.d.push(...a, ...(na || n), m, ...b, ...(nb || n), m, ...c, ...(nc || n), m); }
  quad(a, b, c, d, m) { this.tri(a, b, c, m); this.tri(a, c, d, m); }
  // балка прямоугольного сечения
  beam(a, b, w, m, h = w, caps = false) {
    const y = V.unit(V.sub(b, a)), u = Math.abs(y[1]) > .9 ? [1, 0, 0] : [0, 1, 0], x = V.unit(V.cross(u, y)), z = V.cross(x, y);
    const c = (p, i, j) => V.add(V.add(p, x, i * w / 2), z, j * h / 2), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const s = q[i], t = q[(i + 1) % 4]; this.quad(c(a, ...t), c(a, ...s), c(b, ...s), c(b, ...t), m); }
    if (caps) { this.quad(...q.map(s => c(b, ...s)).reverse(), m); this.quad(...q.map(s => c(a, ...s)), m); }
  }
  box(x0, y0, z0, x1, y1, z1, m) { const p = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    this.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), m); this.quad(p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), p(0, 0, 0), m); this.quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), m);
    this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), m); this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), m); this.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), m); }
  // тело вращения вдоль оси Y: профиль [[y,r],...]; inside выворачивает нормали
  lathe(pr, n, m, o = [0, 0, 0], inside = false) {
    const nr = pr.map((p, i) => { const a = pr[Math.max(0, i - 1)], b = pr[Math.min(pr.length - 1, i + 1)], dy = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dy, dr) || 1; return [dy / l, -dr / l]; });
    const P = (i, k) => { const a = k / n * 2 * Math.PI; return [o[0] + pr[i][1] * Math.cos(a), o[1] + pr[i][0], o[2] + pr[i][1] * Math.sin(a)]; }, s = inside ? -1 : 1;
    const N = (i, k) => { const a = k / n * 2 * Math.PI; return [s * nr[i][0] * Math.cos(a), s * nr[i][1], s * nr[i][0] * Math.sin(a)]; };
    for (let i = 0; i < pr.length - 1; i++) for (let k = 0; k < n; k++) {
      const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1), A = N(i, k), B = N(i + 1, k), C = N(i + 1, k + 1), D = N(i, k + 1);
      if (inside) { this.tri(a, d, c, m, A, D, C); this.tri(a, c, b, m, A, C, B); } else { this.tri(a, b, c, m, A, B, C); this.tri(a, c, d, m, A, C, D); } }
  }
  cylX(x0, x1, y, z, r, m, n = 14) { for (let k = 0; k < n; k++) { const f = i => { const a = i / n * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }, a = f(k), b = f(k + 1), p = (x, q) => [x, y + r * q[0], z + r * q[1]], N = q => [0, q[0], q[1]];
    this.tri(p(x0, a), p(x1, b), p(x1, a), m, N(a), N(b), N(a)); this.tri(p(x0, a), p(x0, b), p(x1, b), m, N(a), N(b), N(b)); this.tri(p(x1, a), p(x1, b), [x1, y, z], m); this.tri(p(x0, b), p(x0, a), [x0, y, z], m); } }
  tank(x, z, r, h, m) { this.lathe([[0, r], [h, r], [h + r * .22, r * .8], [h + r * .36, r * .4], [h + r * .4, .01]], 22, m, [x, 0, z]); }
  done() { return new Float32Array(this.d); }
}

// ---------- корабль (начало в центре масс: юбка на −24 м, нос на +28 м)
export const noseR = y => { if (y < 13.5) return 4.5; const t = Math.min(1, (y - 13.5) / 14.5); return 4.5 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), .75); };
export function shipHull() {
  const m = new Mesh(), pr = []; for (let y = -24; y < 13.5; y += 3.75) pr.push([y, 4.5]); for (let i = 0; i <= 26; i++) { const t = 1 - Math.pow(1 - i / 26, 1.6), y = 13.5 + 14.5 * t; pr.push([y, Math.max(.001, noseR(y))]); }
  m.lathe(pr, 72, MAT.hull);
  m.lathe([[-24, 4.42], [-19.5, 4.42]], 40, MAT.inner, [0, 0, 0], true); m.lathe([[-24, 4.42], [-24, 4.5]], 40, MAT.steel);
  for (let k = 0; k < 40; k++) { const a = k / 40 * 6.28319, b = (k + 1) / 40 * 6.28319; m.tri([0, -20, 0], [4.42 * Math.cos(a), -19.5, 4.42 * Math.sin(a)], [4.42 * Math.cos(b), -19.5, 4.42 * Math.sin(b)], MAT.inner); }
  // три вакуумных двигателя неподвижны и при посадке не работают
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 3, o = [2.95 * Math.cos(a), 0, 2.95 * Math.sin(a)]; bell(m, o, -20, -23.9, .32, 1.15); }
  // кабельный канал на спине, упоры для ловли, обтекатели петель
  m.box(-.42, -21, 4.35, .42, 3.5, 4.85, MAT.pipe); m.box(-.65, 3.2, 4.3, .65, 5, 5.05, MAT.steel);
  for (const s of [1, -1]) { m.cylX(s > 0 ? 3.4 : -6.1, s > 0 ? 6.1 : -3.4, 19, 0, .38, MAT.steel);
    const h0 = FLAP.front.a, h1 = FLAP.front.b, r0 = FLAP.rear.a, r1 = FLAP.rear.b; for (const [p, q, w] of [[h0, h1, .95], [r0, r1, 1.05]]) hinge(m, [s * (p[0] - .15), p[1], .1], [s * (q[0] - .15), q[1], .1], w); }
  return m.done();
}
function hinge(m, a, b, w) { const n = 10, y = V.unit(V.sub(b, a)), x = V.unit(V.cross([0, 0, 1], y)), z = V.cross(x, y), tip = V.add(b, y, 2.2);
  const P = (p, k, r) => { const t = k / n * 2 * Math.PI; return V.add(V.add(p, x, Math.cos(t) * r), z, Math.sin(t) * r); }, N = k => V.unit(V.sub(P([0, 0, 0], k, 1), [0, 0, 0]));
  for (let k = 0; k < n; k++) { const r = w / 2; m.tri(P(a, k, r), P(b, k, r), P(b, k + 1, r), MAT.black, N(k), N(k), N(k + 1)); m.tri(P(a, k, r), P(b, k + 1, r), P(a, k + 1, r), MAT.black, N(k), N(k + 1), N(k + 1)); m.tri(P(b, k, r), V.add(tip, x, (a[0] > 0 ? 1 : -1) * 0), P(b, k + 1, r), MAT.black, N(k), N(k), N(k + 1)); } }
function bell(m, o, yt, ye, rt, re) { const pr = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pr.push([ye + (yt - ye) * t, re + (rt - re) * Math.pow(t, 1.7)]); } m.lathe(pr, 22, MAT.bell, o); m.lathe(pr.map(p => [p[0], p[1] - .035]), 22, MAT.inner, o, true); m.lathe([[yt, rt], [yt + .25, .5], [yt + 1, .5], [yt + 1.1, .02]], 10, MAT.dark, o); }
// маршевый двигатель: точка подвеса в начале координат
export function engine() { const m = new Mesh(); bell(m, [0, 0, 0], 2.35, -.35, .24, .66); return m.done(); }
export const FLAP = {
  front: { a: [4.5, 12.4], b: [3.05, 21.9], pts: [[4.5, 12.4], [8.1, 12.6], [8.1, 17.2], [3.05, 21.9]] },
  rear: { a: [4.5, -23.6], b: [4.5, -7.6], pts: [[4.5, -23.6], [8.4, -23.6], [8.4, -14.2], [4.5, -7.6]] },
};
export function flap(kind, s) { // пластина в плоскости XY, толщина по Z
  const m = new Mesh(), P = FLAP[kind].pts.map(p => [s * p[0], p[1]]), t = .24, c = P.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), n = P.length;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], f = (p, z) => [p[0], p[1], z];
    const T = (x, y, z) => s > 0 ? m.tri(x, y, z, MAT.flap) : m.tri(x, z, y, MAT.flap);
    T(f(c, t), f(a, t), f(b, t)); T(f(c, -t), f(b, -t), f(a, -t)); T(f(a, -t), f(b, -t), f(b, t)); T(f(a, -t), f(b, t), f(a, t)); }
  return m.done();
}
// ---------- башня
export function tower() {
  const m = new Mesh(), X = [-22, -10], Z = [-6, 6], H = 146, n = 20, dh = (H - 8) / n, y = i => 8 + i * dh;
  for (const x of X) for (const z of Z) { m.beam([x + (x < -15 ? .8 : -.8), 0, z + (z < 0 ? .8 : -.8)], [x + (x < -15 ? .8 : -.8), H, z + (z < 0 ? .8 : -.8)], 1.6, MAT.steel, 1.6, true); }
  const faces = [[[-21.2, -5.2], [-10.8, -5.2]], [[-21.2, 5.2], [-10.8, 5.2]], [[-21.2, -5.2], [-21.2, 5.2]], [[-10.8, -5.2], [-10.8, 5.2]]];
  for (let i = 0; i <= n; i++) for (const [a, b] of faces) { m.beam([a[0], y(i), a[1]], [b[0], y(i), b[1]], .7, MAT.steel, .9);
    if (i < n) { const mid = [(a[0] + b[0]) / 2, y(i) + .3, (a[1] + b[1]) / 2], up = .82; for (const e of [a, b]) m.beam(mid, [e[0], y(i) + dh * up, e[1]], .5, MAT.dark); m.beam([mid[0], y(i), mid[2]], [mid[0], y(i) - dh * .001 + .9, mid[2]], 1.6, MAT.dark, .5); } }
  m.box(-19.5, 0, -2, -15.5, H - 4, 2, MAT.dark); for (const z of [-3.6, -3, 3.2]) m.beam([-13, 4, z], [-13, 128, z], .4, MAT.steel); m.beam([-22.6, 4, 3], [-22.6, 140, 3], .5, MAT.white);
  for (let i = 1; i < n; i += 2) m.box(-20.5, y(i) - .12, -4.6, -11.5, y(i) + .06, 4.6, MAT.dark);
  // вершина: козырёк с блоками лебёдки, мачта
  m.box(-22.6, H, -6.6, -9.4, H + .5, 6.6, MAT.dark); for (const z of [-5.5, 5.5]) { m.beam([-10, H - .4, z], [-4.2, H - 3.2, z], .7, MAT.dark); m.beam([-10, H - 12, z], [-4.2, H - 7, z], .7, MAT.dark); m.beam([-4.2, H - 3.2, z], [-4.2, H - 7, z], .6, MAT.dark); m.beam([-10, H - 7, z], [-4.2, H - 7, z], .6, MAT.dark); }
  m.beam([-4.2, H - 3.2, -5.5], [-4.2, H - 3.2, 5.5], .7, MAT.dark); m.beam([-4.2, H - 7, -5.5], [-4.2, H - 7, 5.5], .7, MAT.dark); for (const z of [-2, -1, 1, 2]) m.beam([-7.6, 101, z], [-7.6, H - 7, z], .16, MAT.black);
  m.beam([-16, H, 0], [-16, H + 8, 0], .5, MAT.steel); m.beam([-16, H + 8, 0], [-16, H + 15, 0], .22, MAT.steel); m.beam([-17.4, H + 7, 0], [-14.6, H + 7, 0], .2, MAT.steel); m.box(-16.3, H + 14.8, -.3, -15.7, H + 15.4, .3, MAT.lamp);
  for (const z of Z) for (const x of X) m.box(x - .3, 73, z * 1.12 - .3, x + .3, 73.6, z * 1.12 + .3, MAT.lamp);
  // основание
  m.box(-25, 0, -9, -8.5, 9, 9, MAT.concrete); m.box(-25.4, 9, -9.4, -8.1, 9.7, 9.4, MAT.dark);
  // каретка рук
  for (const yy of [99.4, 92.5, 85.4]) { for (const z of [-7.3, 7.3]) m.beam([-23, yy, z], [-8.8, yy, z], .9, MAT.black, 1.1); for (const x of [-23, -8.8]) m.beam([x, yy, -7.3], [x, yy, 7.3], .9, MAT.black, 1.1); }
  for (const z of [-7.3, -5, 5, 7.3]) m.beam([-8.8, 85, z], [-8.8, 100, z], .9, MAT.black); for (const z of [-7.3, 7.3]) { m.beam([-23, 85.4, z], [-16, 99.4, z], .55, MAT.black); m.beam([-16, 99.4, z], [-8.8, 85.4, z], .55, MAT.black); m.beam([-23, 85, z], [-23, 100, z], .7, MAT.black); }
  // рука подачи топлива, отведена в сторону
  for (const s of [0, 3]) for (const q of [0, 1.8]) m.beam([-12 + q, 62 + s, 6], [-9 + q, 62 + s * .7, 24], .45, MAT.black); for (let i = 0; i < 6; i++) { const t = i / 6, u = (i + 1) / 6, f = (k, s) => [-12 + 3 * k, 62 + s * (1 - .3 * k), 6 + 18 * k]; m.beam(f(t, 0), f(u, 3), .3, MAT.black); m.beam(f(t, 3), f(t, 0), .3, MAT.black); } m.box(-11, 60.5, 22, -6.5, 65.5, 26, MAT.black);
  return m.done();
}
// рука: петля в начале координат, тянется по +X, корабль со стороны −s по Z; высота рельса 0
export function arm(s) {
  const m = new Mesh(), L = 22.6, n = 8, wo = t => 4.6 - 2.6 * t, lo = t => -9.2 + 5.2 * t, hi = t => t < .3 ? 4.2 * (1 - t / .3) : 0, IN = .75, B = MAT.black;
  m.beam([.2, -.45, s * .55], [L, -.45, s * .55], 1.1, MAT.dark, .9, true); m.beam([1, .08, s * .4], [L, .08, s * .4], .7, MAT.steel, .22, true);
  m.beam([.2, -.6, s * wo(0)], [L, -.6, s * wo(1)], .7, B, .7, true); m.beam([0, lo(0), s * IN], [L, lo(1), s * IN], .7, B, .7, true); m.beam([0, lo(0), s * wo(0)], [L, lo(1), s * wo(1)], .7, B, .7, true);
  for (let i = 0; i <= n; i++) { const t = i / n, x = L * t, a = [x, -.6, s * IN], b = [x, -.6, s * wo(t)], c = [x, lo(t), s * IN], d = [x, lo(t), s * wo(t)]; m.beam(a, b, .4, B); m.beam(c, d, .4, B); m.beam(a, c, .42, B); m.beam(b, d, .42, B);
    if (i < n) { const u = (i + 1) / n, X = L * u, k = i % 2; m.beam(k ? a : c, k ? [X, lo(u), s * IN] : [X, -.6, s * IN], .42, B); m.beam(k ? b : d, k ? [X, lo(u), s * wo(u)] : [X, -.6, s * wo(u)], .42, B); m.beam(a, [X, -.6, s * wo(u)], .32, B); } }
  for (const z of [IN, 4.6]) { m.beam([0, 4.4, s * z], [L * .32, -.4, s * wo(.32) * (z > 1 ? 1 : .3)], .6, B); m.beam([0, -9.2, s * z], [0, 4.4, s * z], .8, B); } m.beam([0, 4.4, s * IN], [0, 4.4, s * 4.6], .6, B);
  return m.done();
}
// ветроуказатель: полосатый рукав вдоль +X, крепление в начале координат
export function sock() { const m = new Mesh(), n = 5, L = 9; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, r = t => 1.5 - .8 * t, k = 12, M = i % 2 ? MAT.white : MAT.crane; for (let j = 0; j < k; j++) { const p = (t, q) => [L * t, r(t) * Math.cos(q / k * 6.2832), r(t) * Math.sin(q / k * 6.2832)]; m.quad(p(a, j), p(b, j), p(b, j + 1), p(a, j + 1), M); } } return m.done(); }
// ---------- площадка вокруг
export function site(rnd, wet = () => false) {
  const m = new Mesh();
  // стартовый стол вровень с землёй и газоход
  m.box(-6, 0, -14, 14, .9, -5.5, MAT.concrete); m.box(-6, 0, 5.5, 14, .9, 14, MAT.concrete); for (let x = -5; x < 14; x += 2.2) m.box(x, .3, -5.5, x + .7, .7, 5.5, MAT.dark);
  // резервуары
  for (let i = 0; i < 4; i++) { m.tank(-95 - i * 17, 62, 6.2, 27, i % 2 ? MAT.steel : MAT.white); m.tank(-95 - i * 17, 82, 6.2, 27, MAT.white); } for (let i = 0; i < 2; i++) m.tank(-165, 60 + i * 24, 8, 21, MAT.steel);
  for (let i = 0; i < 5; i++) { m.cylX(-130, -96, 3.6, 18 - i * 9, 2.6, MAT.white, 18); for (const x of [-126, -113, -100]) m.box(x, 0, 16 - i * 9, x + 1.2, 2, 20 - i * 9, MAT.concrete); }
  m.box(-62, 0, -60, -36, 7, -44, MAT.white); m.box(-100, 0, -72, -72, 5, -58, MAT.concrete); m.box(-150, 0, -66, -118, 9, -46, MAT.steel); m.box(-60, 0, 34, -44, 5, 50, MAT.concrete); m.beam([-90, 5, 40], [-26, 5, 6], 1.1, MAT.steel); m.beam([-90, 6.3, 40], [-26, 6.3, 6], .7, MAT.white); for (let i = 0; i <= 8; i++) { const t = i / 8; m.beam([-90 + 64 * t, 0, 40 - 34 * t], [-90 + 64 * t, 6, 40 - 34 * t], .5, MAT.dark); }
  // мачты освещения и молниеотводы
  for (const [x, z, h] of [[70, -66, 38], [70, 66, 38], [-70, -86, 38], [-180, 100, 34], [-190, -70, 34]]) { m.beam([x, 0, z], [x, h, z], .7, MAT.steel); m.box(x - 1.6, h, z - .4, x + 1.6, h + 1.7, z + .4, MAT.lamp); }
  // кран
  const cr = (b, e, w, k) => { const n = k, u = V.unit(V.sub(e, b)), x = V.unit(V.cross(u, [0, .3, 1])), z = V.cross(x, u), P = (i, a, c) => V.add(V.add(V.mix(b, e, i / n), x, a * w), z, c * w); for (const a of [-1, 1]) for (const c of [-1, 1]) m.beam(P(0, a, c), P(n, a, c), .32, MAT.crane); for (let i = 0; i < n; i++) { m.beam(P(i, -1, -1), P(i + 1, 1, -1), .18, MAT.crane); m.beam(P(i, 1, 1), P(i + 1, -1, 1), .18, MAT.crane); m.beam(P(i, 1, -1), P(i + 1, 1, 1), .18, MAT.crane); m.beam(P(i, -1, 1), P(i + 1, -1, -1), .18, MAT.crane); } };
  cr([-215, 3, 150], [-196, 112, 128], 1.5, 26); m.box(-222, 0, 144, -208, 4, 157, MAT.crane); m.beam([-196, 112, 128], [-196, 30, 128], .16, MAT.black);
  // кусты вдоль лагуны и дюн
  for (let i = 0; i < 1500; i++) { let x, z; const k = rnd(); if (k < .55) { const a = rnd() * 6.283, r = 1.12 + rnd() * .3; x = 330 + 215 * r * Math.cos(a); z = 330 + 170 * r * Math.sin(a); } else if (k < .8) { x = 455 + rnd() * 45; z = -900 + rnd() * 2000; } else { x = -250 - rnd() * 290; z = -540 + rnd() * 1080; }
    if (x > 480 && k < .55 || Math.abs(x) < 110 && Math.abs(z) < 110 || Math.abs(z + 190) < 9 || Math.hypot(x + 40, z + 420) < 110 || wet(x, z) || wet(x + 3, z) || wet(x - 3, z)) continue; const r = 1 + rnd() * 2.2, h = r * (.7 + rnd() * .8), s = 6, o = [x, -.2, z], ph = rnd() * 6; const pr = [[0, r * .8], [h * .45, r], [h * .8, r * .65], [h, .05]];
    m.lathe(pr.map(p => [p[0], p[1] * (.85 + .3 * rnd())]), s, MAT.bush, o); }
  return m.done();
}
// старый стартовый стол на ножках (первая площадка)
export function mount() { const m = new Mesh(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, c = Math.cos(a), s = Math.sin(a); m.beam([c * 13, 0, s * 13], [c * 9.5, 17, s * 9.5], 3.4, MAT.concrete); } m.lathe([[17, 7], [17, 12.5], [22, 12.5], [22, 7]], 26, MAT.dark); return m.done(); }
export function debris(rnd) { const m = new Mesh(), n = 9, h = 7; for (let k = 0; k < n; k++) { const a = k / n * 3.6, b = (k + 1) / n * 3.6, y = h * (.5 + .5 * rnd()), f = (t, yy) => [4.5 * Math.cos(t), yy, 4.5 * Math.sin(t)], N = t => [Math.cos(t), 0, Math.sin(t)], I = t => [-Math.cos(t), 0, -Math.sin(t)];
  m.tri(f(a, 0), f(a, y), f(b, y), MAT.burnt, N(a), N(a), N(b)); m.tri(f(a, 0), f(b, y), f(b, 0), MAT.burnt, N(a), N(b), N(b)); m.tri(f(a, 0), f(b, y), f(a, y), MAT.inner, I(a), I(b), I(a)); m.tri(f(a, 0), f(b, 0), f(b, y), MAT.inner, I(a), I(b), I(b)); } return m.done(); }
