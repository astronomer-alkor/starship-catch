// Ручное управление посадкой. Игрок ведёт корабль, стабилизация держит наклон, ветер и сдвинутый двигатель.
// createManual(input) → createPilot для Sim. Страница и бот пишут в один и тот же input, датчики те же, что у автопилота.
// Стабилизация взята из pilot.js, наведения здесь нет: когда запускать, куда лететь, с какой скоростью спускаться
// и когда закрывать руки, решает человек.
const G = 9.81, D2R = Math.PI / 180;
const S = {
  thrust: 2.75e6, minThr: .4, gimbal: 15 * D2R, gimRate: 30 * D2R, thrRate: .8, flapRate: 1.5, arm: 24, engR: 1.5, rcs: .6e6, pinY: 19, armY: 95,
  kI: [250, 16, 250], bodyCdA: .5 * 9 * 52, bodyCp: 2, axialCdA: 50, side: .25,
  flaps: [{ x: 7, y: 20, A: 25 }, { x: -7, y: 20, A: 25 }, { x: 7.5, y: -19, A: 45 }, { x: -7.5, y: -19, A: 45 }],
};
const ENG = [0, 1, 2].map(i => { const a = Math.PI / 2 + i * 2 * Math.PI / 3; return [S.engR * Math.cos(a), S.engR * Math.sin(a)]; });

export const MANUAL = {
  // падение брюхом
  glideV: 24, glideK: .55, glideA: 3.8, uMax: .375, rollMax: .3, crossK: 2.2, yawRate: .16, yawFar: 110, yawReg: 3e11, tauW: 1.6,
  // «Легко»: скорости по ручке и ползунку, автоподвод к рукам
  easyV: 13, easyVlow: 4.5, vFast: 45, vPow: 2, vUp: 4, hover: .12, kv: 1.3, aUp: 12, homeR: 42, homeH: 230, wnH: .32, zH: .95, brakeK: .22, tiltHi: 24 * D2R, tiltLo: 9 * D2R, xT: 1.5, xOut: 5, tiltEnd: 3.2 * D2R, easyTau: 20, // постоянный ветер помощник держит сам, порывы остаются игроку
 
  // «Сложно»: предельный наклон по ручке и доля ветра, которую берёт на себя стабилизация
  hardTilt: 13 * D2R, expo: 1.6, hardWind: 1,
  wAtt: 1.9, zAtt: .85, wFlip: .9, rcsBias: .75, tauD: .6, tauM: .8,
};

export const DEAD = .08; // мёртвая зона ручки
// Один и тот же объект ввода для страницы и бота. x, y: ручка по экрану (вправо, вглубь). view: куда смотрит камера, [x, z].
export const createInput = (mode = 'easy') => ({ mode, x: 0, y: 0, view: [-1, 0], lever: mode === 'easy' ? .8 : .5, ignite: false, arms: false, cut: 0 });
// «Легко»: ползунок → м/с вниз. Нижний край поднимает корабль, на отметке hover он висит
export const leverSpeed = l => l < MANUAL.hover ? -MANUAL.vUp * (1 - Math.max(0, l) / MANUAL.hover) : MANUAL.vFast * Math.pow(cl((l - MANUAL.hover) / (1 - MANUAL.hover), 0, 1), MANUAL.vPow);
export const speedLever = v => v < 0 ? MANUAL.hover * cl(1 + v / MANUAL.vUp, 0, 1) : MANUAL.hover + (1 - MANUAL.hover) * Math.pow(cl(v / MANUAL.vFast, 0, 1), 1 / MANUAL.vPow);
// ручка на экране → направление в мире [x, z], длина до 1
export function stickWorld(inp) {
  const m = Math.hypot(inp.x, inp.y); if (m < DEAD) return [0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m, [fx, fz] = inp.view; return [(-fz * inp.x + fx * inp.y) * k, (fx * inp.x + fz * inp.y) * k];
}
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const rho = y => 1.225 * Math.exp(-y / 8500);
const axes = q => { const [w, x, y, z] = q; return [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]]; };
const toBody = (B, v) => [dot(B[0], v), dot(B[1], v), dot(B[2], v)];
const toWorld = (B, v) => add(add(mul(B[0], v[0]), B[1], v[1]), B[2], v[2]);
const solve3 = (A, b) => { const c = [0, 1, 2].map(j => [A[0][j], A[1][j], A[2][j]]), d = dot(c[0], cross(c[1], c[2])) || 1e-9;
  return [dot(b, cross(c[1], c[2])) / d, dot(c[0], cross(b, c[2])) / d, dot(c[0], cross(c[1], b)) / d]; };
const slew = (x, to, r) => x + cl(to - x, -r, r);
// сила одного двигателя в осях корпуса
const thrustOf = (e, T) => { const a = Math.sin(e.gx), c = Math.sin(e.gz); return [a * T, Math.sqrt(1 - a * a - c * c) * T, c * T]; };

export const createManual = (input, tune = {}) => () => {
  const P = { ...MANUAL, ...tune };
  const from = tune.from || {}; // начать с середины полёта: этим пользуется прогноз прихода
  let phase = from.phase || 'glide', last = null, cmd = null, p = null, v = null, wind = (from.wind || [0, 0, 0]).slice(), dist = [0, 0, 0], slow = [0, 0, 0];
  let wP = null, Mk = [0, 0, 0], Md = [0, 0, 0];             // прогноз вращения и лишний момент, который его портит
  let kT = from.kT || 1, lostT = 0, tFlip = 0, cuts = input.cut, blindT = 0, home = false;
  const use = (from.use || [true, true, true]).slice(), jamT = [0, 0, 0], thrT = [0, 0, 0], jam = [false, false, false], stuck = [false, false, false], flapT = [0, 0, 0, 0], flapLost = [false, false, false, false];
  let rcsDead = false, tCut = 0, rxx = 0, rxy = 0; // малые двигатели: команда есть, момента нет

  function aero(B, va, y, m, fl) {
    const b = toBody(B, va), s = Math.hypot(b[0], b[2]), r = .5 * rho(y);
    let fx = -r * S.bodyCdA * s * b[0], fz = -r * S.bodyCdA * s * b[2]; const fy = -r * S.axialCdA * Math.abs(b[1]) * b[1];
    S.flaps.forEach((f, i) => { const k = -r * f.A * fl[i] * Math.abs(b[2]) * b[2]; fz += k; fx -= Math.sign(f.x) * S.side * Math.abs(k); });
    return mul(toWorld(B, [fx, fy, fz]), 1 / m);
  }
  // момент воздуха: закрылки как стоят и центр давления корпуса
  function airM(B, va, y, fl) {
    const b = toBody(B, va), r = -.5 * rho(y), n = r * S.bodyCdA * Math.hypot(b[0], b[2]) * S.bodyCp; const M = [n * b[2], 0, -n * b[0]];
    S.flaps.forEach((f, i) => { const k = r * f.A * fl[i] * Math.abs(b[2]) * b[2], fx = -Math.sign(f.x) * S.side * Math.abs(k); M[0] += f.y * k; M[1] -= f.x * k; M[2] -= f.y * fx; }); return M;
  }
  // датчики замерли: ведём корабль по модели, пока показания не вернутся
  function guess(s) {
    const dt = .02, I = S.kI.map(k => k * s.mass), w = s.omega.map((x, i) => x + (Mk[i] + Md[i]) / I[i] * dt), q = s.q, h = dt / 2, [a, b, c, d] = q, [x, y, z] = w;
    const n = [a - h * (b * x + c * y + d * z), b + h * (a * x + c * z - d * y), c + h * (a * y + d * x - b * z), d + h * (a * z + b * y - c * x)], l = Math.hypot(...n);
    let T = 0; const engines = s.engines.map((e, i) => { const k = cmd.engines[i]; T += e.throttle; return e.state !== 'on' ? e : { state: k.on ? 'on' : 'spent', throttle: k.on ? slew(e.throttle, k.throttle, S.thrRate * dt) : 0, gx: slew(e.gx, k.gx, S.gimRate * dt), gz: slew(e.gz, k.gz, S.gimRate * dt) }; });
    const burn = T * S.thrust * kT / (330 * G) * dt;
    return { ...s, t: s.t + dt, q: n.map(k => k / l), omega: w, engines, flaps: s.flaps.map((f, i) => slew(f, cmd.flaps[i], S.flapRate * dt)), prop: Math.max(0, s.prop - burn), mass: s.mass - Math.min(burn, s.prop), arm: cl(s.arm + (cmd.closeArms ? 1 : -1) * dt / 3, 0, 1), pos: null, vel: null };
  }

  return function pilot(raw) {
    let s = raw; const blind = last && raw.t <= last.rawT; if (blind) { s = guess(last); blindT += .02; } else blindT = 0;
    const rawT = raw.t, dt = last ? cl(s.t - last.t, 1e-3, .04) : .02, B = axes(s.q), X = B[0], Y = B[1], Z = B[2], m = s.mass, w = s.omega, T0 = S.thrust * kT;
    const I = S.kI.map(k => k * m), E = s.engines, on = [0, 1, 2].filter(i => E[i].state === 'on');
    // --- положение и скорость: прогноз по тяге плюс поправка по датчикам, скачки навигации отбрасываются
    let Fb = [0, 0, 0]; for (const i of on) Fb = add(Fb, thrustOf(E[i], E[i].throttle * T0));
    const aThr = mul(toWorld(B, Fb), 1 / m); if (!p) { p = s.pos.slice(); v = s.vel.slice(); }
    const va = add(v, wind, -1), aAir = aero(B, va, p[1], m, s.flaps), aMod = add(add(aThr, [0, -G, 0]), phase === 'glide' ? aAir : dist);
    p = add(p, v, dt); v = add(v, aMod, dt);
    if (phase === 'glide' && input.ignite) dist = aAir.slice();
    if (!blind) {
      const ev = add(s.vel, v, -1), ep = add(s.pos, p, -1), okV = len(ev) < 12; if (okV) v = add(v, ev, .25); else v = s.vel.slice();
      if (len(ep) < 7 || lostT > 1.2) { p = add(p, ep, lostT > 1.2 ? 1 : .12); lostT = 0; } else lostT += dt;
      if (last && okV) {
        if (phase === 'glide') { const k = .5 * rho(p[1]) * (S.bodyCdA + 60) * Math.max(40, len(va)) / m, g = .25 / k / P.tauW; wind[0] = cl(wind[0] + ev[0] * g, -45, 45); wind[2] = cl(wind[2] + ev[2] * g, -45, 45); }
        else { // вдоль корпуса невязку даёт недобор тяги, поперёк ветер
          const Th = on.reduce((a, i) => a + E[i].throttle, 0) * S.thrust / m; if (Th > 4) kT = cl(kT + (dot(ev, Y) + dot(add(dist, aAir, -1), Y) * dt) * .25 / dt * dt / 1.2 / Th, .5, 1.05);
          dist = add(dist, ev, .25 / P.tauD); }
      }
      // лишний момент: оторванный закрылок, неработающие малые двигатели, недобор тяги
      if (wP) { const pr = wP.map((x, i) => x + (Mk[i] + Md[i]) / I[i] * dt), e = w.map((x, i) => x - pr[i]); wP = pr.map((x, i) => x + e[i] * .35); Md = Md.map((x, i) => cl(x + I[i] * e[i] * .35 / P.tauM, -4e6, 4e6)); } else wP = w.slice();
    } else wP = w.slice();
    if (cmd && !blind) { // что не слушается команд
      for (let i = 0; i < 3; i++) if (E[i].state === 'on') { const c = cmd.engines[i];
        jamT[i] = Math.abs(slew(E[i].gx, c.gx, .06) - c.gx) + Math.abs(slew(E[i].gz, c.gz, .06) - c.gz) > .002 && last.engines[i].gx === E[i].gx && last.engines[i].gz === E[i].gz ? jamT[i] + dt : 0; if (jamT[i] > .12) jam[i] = true;
        const same = last.engines[i].throttle === E[i].throttle; thrT[i] = same && Math.abs(cl(c.throttle, S.minThr, 1) - E[i].throttle) > .015 ? thrT[i] + dt : 0; if (thrT[i] > .12) stuck[i] = true; }
      if (last && !rcsDead) { const u = cmd.rcs[1] * S.rcs, e = I[1] * (w[1] - last.omega[1]) / dt - Mk[1]; rxx = rxx * .995 + u * u; rxy = rxy * .995 + e * u; if (rxx > 2.5e12 && rxy / rxx < -.65) { rcsDead = true; Md = [0, 0, 0]; } }
      for (let i = 0; i < 4; i++) { flapT[i] = s.flaps[i] === 0 && cmd.flaps[i] > .05 ? flapT[i] + dt : 0; if (flapT[i] > .12) flapLost[i] = true; }
    }
    s.rawT = rawT; last = s;

    const eng = [0, 1, 2].map(() => ({ on: false, throttle: .4, gx: 0, gz: 0 })), out = { flaps: [.5, .5, .57, .57], rcs: [0, 0, 0], engines: eng, closeArms: !!input.arms };
    const c2 = stickWorld(input), c2l = Math.hypot(c2[0], c2[1]), held = c2l > 0, hard = input.mode === 'hard', ex = hard ? Math.pow(c2l, P.expo - 1) : 1, cs = [c2[0] * ex, 0, c2[1] * ex]; // в «Сложно» середина ручки мягче

    if (phase === 'glide') {
      if (input.ignite) { phase = 'flip'; } else {
        const nh = unit([Y[0], 0, Y[2]]); let a = hard ? mul(cs, P.glideA) : mul(add(mul(cs, P.glideV), [v[0], 0, v[2]], -1), P.glideK); const al = len(a); if (al > P.glideA) a = mul(a, P.glideA / al);
        const sp = Math.max(30, len(va)), vh = mul(va, 1 / sp), A = add(a, [0, G, 0]), ap = add(A, vh, -dot(A, vh)), K = .5 * rho(p[1]) * (S.bodyCdA + 70) * sp * sp / m;
        // нос сам смотрит на башню, пока до неё далеко
        const h = unit(add(Y, vh, -dot(Y, vh))), c = cross(vh, h), along = dot(ap, h), side = dot(ap, c), tw = [P.xT - p[0], 0, -p[2]], tl = len(tw), far = cl((tl - P.yawFar) / 60, 0, 1) * (tw[0] < 0 ? 1 : 0), hd = unit(add(nh, mul(tw, 1 / (tl || 1)), far * 4));
        const wantYaw = cl(Math.atan2(dot(hd, c), dot(hd, h)) * .5, -P.yawRate, P.yawRate), u = cl(along / K, -P.uMax, P.uMax); let th = u; for (let i = 0; i < 6; i++) th = Math.asin(cl(u / Math.cos(th) ** 2, -.58, .58));
        const ph = cl(side / K * P.crossK, -P.rollMax, P.rollMax);
        const yd = unit(add(mul(vh, Math.sin(th)), h, Math.cos(th))), n0 = unit(add(mul(vh, -Math.cos(th)), h, Math.sin(th))), zd = unit(add(mul(n0, Math.cos(ph)), c, Math.sin(ph))), xd = cross(yd, zd);
        const er = mul(add(add(cross(X, xd), cross(Y, yd)), cross(Z, zd)), .5), eb = toBody(B, er), wy = toBody(B, mul(vh, wantYaw)), kp = [.75, 1.6, 0], kd = [1.5, 2.2, .9];
        const M = [0, 1, 2].map(i => I[i] * (kp[i] * eb[i] + kd[i] * (wy[i] - w[i])) - Md[i]);
        flapsFor(M, out, va, p[1], B); cuts = input.cut; return finish(out);
      }
    }

    // ---------- полёт на двигателях
    const up = Y[1], pin = add(p, Y, S.pinY), hP = pin[1] - S.armY; const vH = Math.hypot(v[0], v[2]); tFlip += dt; slow = phase === 'flip' || hP > 110 ? dist.slice() : add(slow, add(dist, slow, -1), Math.min(1, dt / P.easyTau));
    if (phase === 'flip' && up > .9 && (vH < 3.5 || held && !hard || tFlip > 9)) phase = 'land'; // переворот закончен, когда погашен снос от него
    const alive = () => [0, 1, 2].filter(i => use[i] && E[i].state !== 'dead' && E[i].state !== 'spent');
    let act = on.filter(i => use[i]); const n0 = act.length, cap = act.reduce((a, i) => a + (stuck[i] ? E[i].throttle : 1), 0) * T0;
    // --- чего хочет игрок
    let acc, Tw, lowTilt = false; const flipping = phase === 'flip';
    if (hard) {
      const all = act.reduce((a, i) => a + (stuck[i] ? E[i].throttle : S.minThr + (1 - S.minThr) * cl(input.lever, 0, 1)), 0) * T0; Tw = all || S.minThr * T0;
      const aT = Tw / m, k = Math.tan(P.hardTilt); // во время переворота снос гасит стабилизация, дальше игрок
      const f = flipping ? mul([v[0], 0, v[2]], -.5) : [0, 0, 0];
      acc = [cs[0] * k * aT + f[0] - dist[0] * P.hardWind, Math.max(4, aT), cs[2] * k * aT + f[2] - dist[2] * P.hardWind];
    } else {
      const vr = -leverSpeed(input.lever); let ay = cl(P.kv * (vr - v[1]), -7, P.aUp); acc = [0, Math.max(2, ay + G - dist[1]), 0];
      const target = [P.xT + P.xOut * cl((hP - 25) / 25, 0, 1), 0, 0], pc = add(p, Y, S.kI[0] / S.arm), vc = add(v, toWorld(B, cross(w, [0, S.kI[0] / S.arm, 0]))), ec = [target[0] - pc[0], 0, target[2] - pc[2]], el = len(ec) || 1;
      home = !held && !flipping && hP < P.homeH && el < P.homeR * (home ? 1.3 : 1);
      const low = cl(1 - (hP - 15) / 60, 0, 1), tlim = home && el < 7 && hP < 60 ? P.tiltLo : P.tiltHi, kv = 2 * P.zH * P.wnH; let vd;
      if (home) { const a0 = Math.max(.8, Math.tan(tlim) * Math.max(8, G + ay) * P.brakeK - Math.max(0, dot(dist, ec) / el)); vd = mul(ec, Math.min(P.wnH ** 2 / kv, Math.sqrt(2 * a0 / el))); } else vd = mul(cs, P.easyV + (P.easyVlow - P.easyV) * low);
      const ah = mul(add(vd, [vc[0], 0, vc[2]], -1), kv); acc[0] = ah[0] - slow[0]; acc[2] = ah[2] - slow[2];
      const hx = Math.hypot(acc[0], acc[2]), aMin = Math.max(1, n0) * S.minThr * T0 / m, lim = Math.max(acc[1] * Math.tan(tlim), aMin * Math.sin(tlim)); if (hx > lim) { acc[0] *= lim / hx; acc[2] *= lim / hx; }
      const h2 = acc[0] ** 2 + acc[2] ** 2; if (len(acc) < aMin) acc[1] = Math.sqrt(Math.max(acc[1] ** 2, aMin * aMin - h2)); // ниже 40% тяги нет: лишнее вверх, а не вбок
      Tw = m * len(acc); lowTilt = home && hP < 3 && s.arm > .9;
    }
    const dir = unit(acc); if (!hard && up < .9) Tw = Math.max(Tw, 1.25 * m * G) * cl(dot(Y, dir) * 1.4 - .3, .05, 1);
    let rollErr = Math.atan2(X[0], X[2]); if (rollErr > Math.PI / 2) rollErr -= Math.PI; if (rollErr < -Math.PI / 2) rollErr += Math.PI;
    // без малых двигателей разворот на одном двигателе связан с наклоном: эта сумма сохраняется, её надо обнулить, пока работают два
    const link = i => w[1] - S.kI[0] / (S.arm * S.kI[1]) * (ENG[i][1] * w[2] + ENG[i][0] * w[0]) + .1 * rollErr, keep = act.reduce((a, i) => a < 0 || Math.abs(link(i)) < Math.abs(link(a)) ? i : a, -1);
    // --- лишние двигатели: в «Легко» гаснут сами, в «Сложно» по кнопке. Первым уходит неисправный, последним остаётся тот, чей сдвиг спорит с ветром
    const drop = () => { const need = toBody(B, [-dist[0], 0, -dist[2]]), k = (1 - S.rcs * P.rcsBias / (S.engR * m * G)) / S.arm, cost = i => (jam[i] || stuck[i] ? 5 : 0) + Math.hypot(need[0] / G - ENG[i][0] * k, need[2] / G - ENG[i][1] * k); use[act.slice().sort((a, b) => rcsDead && n0 === 2 ? (a === keep) - (b === keep) : cost(b) - cost(a))[0]] = false; };
    if (hard) { if (cuts !== input.cut && (!rcsDead || n0 !== 2 || Math.abs(link(keep)) < .01 && Math.abs(rollErr) < .15 || (tCut += dt) > 1.5)) { tCut = 0; cuts = input.cut; if (act.length > 1) drop(); } }
    else if (n0 > 1 && Tw < n0 * S.minThr * T0 * 1.03 && Tw < (n0 - 1) * T0 * .93 && up > .9 && !([0, 1, 2].some(i => use[i] && E[i].state === 'starting')) && !(rcsDead && n0 === 2 && v[1] < -leverSpeed(input.lever) + 4 && (Math.abs(link(keep)) > .006 || Math.abs(rollErr) > .1))) drop();
    act = on.filter(i => use[i]); const n = act.length;
    // --- тяга: заклинивший двигатель даёт сколько даёт, остальные добирают
    const free = act.filter(i => !stuck[i]), fixT = act.filter(i => stuck[i]).reduce((a, i) => a + E[i].throttle * T0, 0), thr = hard ? S.minThr + (1 - S.minThr) * cl(input.lever, 0, 1) : free.length ? cl((Tw - fixT) / (free.length * T0), S.minThr, 1) : .4;
    // --- наклон: тяга сдвинутых двигателей должна проходить через центр масс
    const Tt = act.reduce((a, i) => a + E[i].throttle, 0) * T0; let ox = 0, oz = 0; for (const i of act) { ox += ENG[i][0] * E[i].throttle * T0; oz += ENG[i][1] * E[i].throttle * T0; }
    const off = Math.hypot(ox, oz), bias = [0, 0]; if (off > 1e5) { const mm = rcsDead ? 0 : Math.min(S.rcs * P.rcsBias, off); bias[0] = oz / off * mm; bias[1] = -ox / off * mm; }
    const fx = Tt ? (-bias[1] - ox) / (S.arm * Tt) : 0, fz = Tt ? (bias[0] - oz) / (S.arm * Tt) : 0;
    let yd = unit(add(add(dir, X, -fx), Z, -fz)); if (lowTilt) { const h = Math.hypot(yd[0], yd[2]), mx = Math.sin(P.tiltEnd); if (h > mx) yd = unit([yd[0] * mx / h, Math.sqrt(1 - mx * mx), yd[2] * mx / h]); }
    const ax = toBody(B, cross(Y, yd)), sn = len(ax), an = Math.atan2(sn, dot(Y, yd)), k1 = sn > 1e-6 ? 1 / sn : 0, alpha = Math.max(.1, .6 * (Tt || 3e6) * Math.sin(S.gimbal) * S.arm / I[0]), wd = Math.min(P.wAtt / (2 * P.zAtt) * an, P.wFlip * Math.sqrt(2 * alpha * an));
    const kr = 2 * P.zAtt * P.wAtt, M = [I[0] * kr * (ax[0] * k1 * wd - w[0]), 0, I[2] * kr * (ax[2] * k1 * wd - w[2])];
    M[1] = I[1] * 2 * ((up > .8 ? cl(-rollErr * .8, -.5, .5) : 0) - w[1]); if (rcsDead && n0 === 2 && Math.abs(rollErr) < .1) M[1] = -I[1] * 2 * link(keep); for (let i = 0; i < 3; i++) M[i] -= Md[i] * (i === 1 ? .5 : 1);
    // --- отклонение: момент делят двигатели, которые поворачиваются
    if (n && Tt) {
      const mv = act.filter(i => !jam[i]), Tm = mv.reduce((a, i) => a + E[i].throttle, 0) * T0; let sx = (M[2] - bias[1] - ox) / S.arm, sz = -(M[0] - bias[0] + oz) / S.arm, my = M[1];
      for (const i of act) if (jam[i]) { const T = E[i].throttle * T0, a = Math.sin(E[i].gx) * T, c = Math.sin(E[i].gz) * T; sx -= a; sz -= c; my -= ENG[i][1] * a - ENG[i][0] * c; }
      const mr = mv.length > 1 ? cl(my, -3e6, 3e6) - (rcsDead ? 0 : cl(my, -S.rcs * .5, S.rcs * .5)) : 0; let cx = 0, cz = 0, rr = 0; for (const i of mv) { cx += ENG[i][0] / mv.length; cz += ENG[i][1] / mv.length; } for (const i of mv) rr += (ENG[i][0] - cx) ** 2 + (ENG[i][1] - cz) ** 2;
      for (const i of mv) { const T = Math.max(1, E[i].throttle * T0), qx = (ENG[i][1] - cz) / (rr || 1) * mr / T, qz = -(ENG[i][0] - cx) / (rr || 1) * mr / T; eng[i].gx = Math.asin(cl(sx / Math.max(1, Tm) + qx, -.2588, .2588)); eng[i].gz = Math.asin(cl(sz / Math.max(1, Tm) + qz, -.2588, .2588)); }
    } else for (const i of alive()) { eng[i].gz = -cl(M[0] / 5e6, -.26, .26); eng[i].gx = cl(M[2] / 5e6, -.26, .26); }
    const Me = engM(E, on, T0); out.rcs = [0, 1, 2].map(i => cl((M[i] - Me[i]) / S.rcs, -1, 1));
    for (const i of alive()) { eng[i].on = true; eng[i].throttle = thr; }
    if (up < .75) { const r = out.rcs; flapsFor([M[0], 0, 0], out, va, p[1], B); if (M[0] > 0) out.flaps[2] = out.flaps[3] = 0; out.rcs = r; } else out.flaps = [0, 0, 0, 0];
    return finish(out, { hP, n, Tw, home, an, dist, kT });

    // общий конец: запомнить команду и моменты, которые мы от неё ждём
    function finish(o, dbg) {
      cmd = o; const e = engM(E, on, T0), a = airM(B, va, p[1], s.flaps), k = phase === 'glide' || up < .75 ? 1 : .4; Mk = [0, 1, 2].map(i => e[i] + a[i] * k + (rcsDead ? 0 : o.rcs[i] * S.rcs));
      o.phase = phase !== 'land' ? phase : hP > 48 ? 'brake' : input.arms ? 'catch' : 'approach'; o.est = { p: p.slice(), v: v.slice(), wind: wind.slice(), kT, use: use.slice(), phase }; o.home = home; o.dbg = dbg; o.blind = blindT; o.rcsDead = rcsDead; return o;
    }
  };
  function engM(E, on, T0) { let M = [0, 0, 0]; for (const i of on) M = add(M, cross([ENG[i][0], -S.arm, ENG[i][1]], thrustOf(E[i], E[i].throttle * T0))); return M; }

  // раскладка моментов по закрылкам: наименьшее отклонение от базового положения, оторванный закрылок не считается
  function flapsFor(M, out, va, y, B) {
    const vz = dot(va, B[2]), q = -.5 * rho(y) * Math.abs(vz) * vz; if (Math.abs(q) < 150) { out.rcs = M.map(x => cl(x / S.rcs, -1, 1)); return; }
    const aq = Math.abs(q), col = S.flaps.map((f, i) => flapLost[i] ? [0, 0, 0] : [f.y * f.A * q, -f.x * f.A * q, Math.sign(f.x) * f.y * S.side * f.A * aq]), vx = dot(va, B[0]), body = -.5 * rho(y) * S.bodyCdA * Math.hypot(vx, vz) * S.bodyCp, base = [.5, .5, .57, .57];
    out.rcs[2] = rcsDead ? 0 : cl(M[2] / S.rcs, -1, 1);
    const need = [M[0] - body * vz, M[1], M[2] - out.rcs[2] * S.rcs + body * vx].map((x, k) => x - col.reduce((a, c, i) => a + c[k] * base[i], 0));
    const W = [0, 1, 2].map(a => [0, 1, 2].map(b => col.reduce((t, c) => t + c[a] * c[b], 0) + (a === b ? (a === 2 && !rcsDead ? P.yawReg : 1e8) : 0))), l = solve3(W, need);
    out.flaps = col.map((c, i) => cl(base[i] + dot(c, l), 0, 1)); const got = [0, 1, 2].map(k => col.reduce((a, c, i) => a + c[k] * (out.flaps[i] - base[i]), 0));
    out.rcs[0] = cl((need[0] - got[0]) / S.rcs, -1, 1); out.rcs[1] = cl((need[1] - got[1]) / S.rcs, -1, 1);
  }
};
