// Камеры: режиссёр по событиям полёта, башня, корабль, свободная
import { V } from './geo.js';
const cl = (x, a, b) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, D = Math.PI / 180;
// угол обзора, чтобы предмет полуразмером hx × hy поместился в кадр
const fit = (d, hy, hx, asp) => cl(2 * Math.atan(Math.max(hy, hx / asp) / d), 1.6 * D, 75 * D);
const wob = (t, k) => [k * (Math.sin(t * .9) + .5 * Math.sin(t * 2.3 + 1)), k * (Math.sin(t * 1.1 + 2) + .5 * Math.sin(t * 2.7)), k * (Math.sin(t * .8 + 4) + .5 * Math.sin(t * 1.9 + 3))];
// половина видимого размера корабля при его наклоне
const ext = S => { const c = Math.abs(S.up[1]), s = Math.sqrt(Math.max(0, 1 - c * c)); return [27 * c + 6 * s, 27 * s + 7 * c]; };

const SHOTS = {
  chase: (S, t, u, a) => { const an = -2.15 + .34 * u, d = 104, e = [S.pos[0] + d * Math.cos(an), S.pos[1] + 44 - 12 * u, S.pos[2] + d * Math.sin(an)]; return { pos: e, at: V.add(S.pos, [0, -3, 0]), fov: fit(112, 34, 36, a), near: 5 }; },
  belly: (S, t, u, a) => { const e = V.add(S.pos, [-46 + 14 * u, -78, -50 + 16 * u]); return { pos: e, at: S.pos, fov: fit(104, 32, 36, a), near: 5 }; },
  board: (S) => onboard(S),
  far: (S, t, u, a) => { const e = [430, 3.2, -330], d = V.len(V.sub(S.pos, e)), [y, x] = ext(S), k = 2.0 - .5 * u; return { pos: e, at: V.add(S.pos, wob(t, d * .0009)), fov: fit(d, y * k, x * k, a), near: 20 }; },
  flip: (S, t, u, a) => { const an = 1.28 + .30 * u, d = 150, e = [S.pos[0] + d * Math.cos(an), Math.max(6, S.pos[1] - 16 + 22 * u), S.pos[2] - d * Math.sin(an)]; return { pos: e, at: V.add(S.pos, [0, -9, 0]), fov: fit(d, 56, 34, a), near: 5 }; },
  lagoon: (S, t, u, a) => { const e = [500, 5.5, 560], k = sm(430, 190, S.pos[1]), top = S.pos[1] + 36, bot = (S.pos[1] - 80) * (1 - k) - 10 * k, at = [S.pos[0] * (1 - .5 * k) - 5 * k, (top + bot) / 2, S.pos[2] * (1 - .5 * k)], d = V.len(V.sub(at, e)); return { pos: e, at: V.add(at, wob(t, .4)), fov: fit(d, (top - bot) * .52, 40, a), near: 20 }; },
  drone: (S, t, u, a) => { const an = -.80 - .16 * u, r = 168, m = V.mix(S.pos, [-2, 92, 0], .45), e = [m[0] + r * Math.cos(an), 104 + 6 * u, r * Math.sin(an)], sp = Math.abs(S.pos[1] - 80); return { pos: e, at: V.add(m, wob(t, .2)), fov: fit(r, 58 + sp * .5, 40, a), near: 5 }; },
  down: (S, t, u, a) => ({ pos: [-6.2, 134, 11.5], at: [3.2 + S.pos[0] * .3, 86, -1.2], fov: a < 1 ? 66 * D : 54 * D, near: 1 }),
  grip: (S, t, u, a) => { const e = [47 - 3 * u, 101.5 + 1.5 * u, -37]; return { pos: e, at: V.add([S.pos[0] * .5 - 1, 91, S.pos[2] * .5], wob(t, .05)), fov: fit(58, 24, 23, a), near: 3 }; },
  outro: (S, t, u, a) => { const an = -.86 - .034 * t, r = 150 + 95 * sm(0, 14, t), e = [r * Math.cos(an), 74 + 26 * sm(0, 12, t), r * Math.sin(an)]; return { pos: e, at: [-6, 77, 0], fov: fit(r, 78 - 12 * sm(10, 0, t), 46, a), near: 5 }; },
  wreck: (S, t, u, a) => { const c = S.crash || S.pos, w = S.wind, an = (w && w[0] * Math.cos(-.95) + w[2] * Math.sin(-.95) > w[0] * Math.cos(.75) + w[2] * Math.sin(.75) ? .75 : -.95) + .025 * t, r = 185 + 25 * sm(0, 10, t), y = Math.max(20, c[1]); return { pos: [c[0] + r * Math.cos(an), 34 + y * .3, c[2] + r * Math.sin(an)], at: [c[0] * .8 - 2, Math.max(36, y * .72), c[2] * .8], fov: fit(r, 62, 46, a), near: 5 }; },
};
export function onboard(S) { // камера на спинной стороне корпуса, смотрит вдоль корабля на хвост
  const b = (x, y, z) => [0, 1, 2].map(k => S.pos[k] + S.X[k] * x + S.up[k] * y + S.Z[k] * z); return { pos: b(8.4, 10.8, 4.6), at: b(4.6, -22, -1.6), up: S.Z, fov: 68 * D, near: .4 }; }
export function plan(E) { // список склеек по событиям
  const L = [], g = E.ign, v = E.vert, n = E.end, T = n - v; let a = 0; const cut = (k, t) => { if (t > a + .8) { L.push({ k, a, b: t }); a = t; } };
  cut('chase', g * .30); cut('belly', g * .52); cut('board', g * .74); cut('far', g - 2.6); cut('flip', Math.min(v + 2.2, n)); if (T > 9) { cut('lagoon', v + 2.2 + (T - 2.2) * .36); cut('drone', n - 4.4); } cut('down', n - 1.9); cut('grip', n + (E.ok ? 2.6 : .7)); L.push({ k: E.ok ? 'outro' : 'wreck', a, b: a + 14 }); return L;
}
export function director(L, S, t, asp) { let s = L[L.length - 1]; for (const q of L) if (t < q.b) { s = q; break; } const c = SHOTS[s.k](S, t - s.a, cl((t - s.a) / (s.b - s.a), 0, 1), asp); c.name = s.k; return c; }
export function towerCam(S, t, asp) { const e = [-5.4, 135, 11], at = V.add(S.pos, S.up, -4), d = V.len(V.sub(at, e)), [y, x] = ext(S), k = 1.35 + 1.2 * sm(200, 900, d); return { pos: e, at: V.add(at, wob(t, d * .0006)), fov: cl(fit(d, y * k, x * k, asp), 3 * D, (asp < 1 ? 66 : 58) * D), near: 1 }; }
export function freeCam(S, o) { const c = Math.cos(o.pi), p = [S.pos[0] + o.d * c * Math.cos(o.ya), S.pos[1] + o.d * Math.sin(o.pi), S.pos[2] + o.d * c * Math.sin(o.ya)]; p[1] = Math.max(1.6, p[1]); return { pos: p, at: V.add(S.pos, S.up || [0, 0, 0], -9 * (S.burn || 0)), fov: o.f, near: Math.max(.5, o.d * .03) }; }
export { SHOTS };
