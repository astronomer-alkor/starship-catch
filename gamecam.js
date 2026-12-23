// Камера игрока: за кораблём и чуть сбоку, в кадре всегда и корабль, и руки башни. Ручка вправо = вправо на экране, вверх = вглубь кадра.
// Отсюда же берётся направление ручки (view), поэтому то, что видно, и то, куда летит корабль, не расходятся.
import { V } from './geo.js';
const cl = (x, a, b) => x < a ? a : x > b ? b : x, D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const EL = [[0, 15], [60, 18], [160, 25], [320, 36], [600, 48], [1000, 56], [2200, 62]]; // высота над руками → подъём камеры над кораблём
const curve = (T, x) => { for (let i = 1; i < T.length; i++) if (x < T[i][0]) { const a = T[i - 1], b = T[i], k = Math.max(0, (x - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * k; } return T[T.length - 1][1]; };
const BACK = Math.PI - 22 * D, SIDE = Math.PI - 64 * D, ARMS = [0, 95, 0];

export class GameCam {
  constructor() { this.az = null; this.el = 62 * D; this.d = 120; this.kind = 'glide'; this.fov = 60 * D; this.wait = 0; }
  // S: { pos, up }, o: { powered, held, aspect: ширина/высота свободной части кадра, stick: сила ручки }
  update(S, dt, o) {
    const x = S.pos[0], z = S.pos[2], H = Math.max(0, S.pos[1] - 95), far = Math.hypot(x, z); let want;
    if (!o.powered) want = far > 100 && x > 0 ? Math.atan2(-z, -x) : this.az ?? Math.PI;            // падение: вид по носу, башня впереди
    else { // на двигателях: сбоку, когда ошибка в основном вдоль рук, иначе сзади. Пока ручка отклонена, вид не переключается
      const ex = Math.abs(x - 3), ez = Math.abs(z); let k = this.kind; if (k === 'glide') k = 'back';
      if (H > 45 && H < 330 && ex > 26 && ex > ez * 2.2) k = 'side'; else if (ex < 14 || ez > ex || H < 40) k = 'back';
      if (k !== this.kind) { this.wait += dt; if (!o.held || this.wait > 1.6 || this.kind === 'glide') { this.kind = k; this.wait = 0; } } else this.wait = 0;
      want = this.kind === 'side' ? SIDE : BACK;
    }
    if (this.az === null) this.az = want; const e = wrap(want - this.az), rate = o.powered ? .55 : .35; this.az = wrap(this.az + cl(e * Math.min(1, dt * 1.8), -rate * dt, rate * dt));
    const k = 1 - Math.exp(-dt * 1.1); this.el += (curve(EL, H) * D - this.el) * k;
    const f = this.view = [Math.cos(this.az), Math.sin(this.az)], c = Math.cos(this.el), s = Math.sin(this.el), pos = V.add(S.pos, [-f[0] * c, s, -f[1] * c], this.d), up = S.up;
    // точки, которые должны попасть в кадр: нос, хвост и руки
    const P = [V.add(S.pos, up, 31), V.add(S.pos, up, H < 60 ? -30 : -42), [ARMS[0], ARMS[1] + (H < 200 ? 12 : 0), ARMS[2]], ...(H < 260 ? [[-16, 88, 0], [12, 90, 11], [12, 90, -11]] : []), ...(o.mark ? [[cl(o.mark[0], ARMS[0] - 160, ARMS[0] + 420), 80, cl(o.mark[1], -260, 260)]] : [])], r = [-f[1], 0, f[0]];
    let lo = 9, hi = -9, l = 9, h = -9; for (const p of P) { const q = V.sub(p, pos), dz = q[0] * f[0] + q[2] * f[1], a = Math.atan2(q[1], Math.max(.01, dz)), b = Math.atan2(V.dot(q, r), Math.hypot(dz, q[1])); lo = Math.min(lo, a); hi = Math.max(hi, a); l = Math.min(l, b); h = Math.max(h, b); }
    const pitch = (lo + hi) / 2, side = cl((l + h) / 2, -.5, .5), ny = Math.tan((hi - lo) / 2) * 1.14, nx = Math.tan(Math.min(1.3, (h - l) / 2)) * 1.18 / o.aspect, need = Math.max(ny, nx, .2), max = Math.tan(37 * D);
    const base = o.powered ? 165 : 115; this.d += (base * cl(this.d / base * Math.pow(need / max, .8), 1, 2.6) - this.d) * k;
    this.fov += (2 * Math.atan(Math.min(need, max)) - this.fov) * (1 - Math.exp(-dt * 2.2)); this.pitch = this.pitch === undefined ? pitch : this.pitch + (pitch - this.pitch) * (1 - Math.exp(-dt * 5)); this.side = (this.side || 0) + (side - (this.side || 0)) * (1 - Math.exp(-dt * 2));
    const cp = Math.cos(this.pitch), dir = V.unit([f[0] * cp + r[0] * Math.tan(this.side), Math.sin(this.pitch), f[1] * cp + r[2] * Math.tan(this.side)]);
    return { pos, at: V.add(pos, dir, 100), fov: this.fov, near: Math.max(1, this.d * .03), view: this.view, name: this.kind };
  }
}
