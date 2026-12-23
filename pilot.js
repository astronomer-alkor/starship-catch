// Автопилот возврата Starship к башне. Видит только показания датчиков (50 раз в секунду).
// Фазы: glide (падение брюхом, закрылки) → flip (двигатели и переворот) → brake (торможение, 3→2→1 двигатель)
//       → approach (подвод к рукам) → catch (руки сомкнуты, медленное опускание на упоры).
// Размеры и массы корабля повторяют константы sim.js: это «паспорт корабля», который автопилот знает заранее.
const G = 9.81, D2R = Math.PI / 180;
const S = {
  dry: 120e3, thrust: 2.75e6, minThr: .4, gimbal: 15 * D2R, arm: 24, engR: 1.5, rcs: .6e6, pinY: 19, armY: 95,
  kI: [250, 16, 250], bodyCdA: .5 * 9 * 52, bodyCp: 2, axialCdA: 50, side: .25,
  flaps: [{ x: 7, y: 20, A: 25 }, { x: -7, y: 20, A: 25 }, { x: 7.5, y: -19, A: 45 }, { x: -7.5, y: -19, A: 45 }],
};
const ENG = [0, 1, 2].map(i => { const a = Math.PI / 2 + i * 2 * Math.PI / 3; return [S.engR * Math.cos(a), S.engR * Math.sin(a)]; });

// Настройки: углы, ускорения, высоты и частоты законов управления; подобраны прогонами на тысячах полётов.
export const TUNE = {
  wnG: .23, uMax: .375, yawReg: 3e11, tauW: 1.6, zG: 1.0, aGmax: 3.8, yawRate: .16, rollMax: .3, crossK: 2.2, preTilt: 40 * D2R, preH: 230,
  aimBack: 60, hIgn: 960, aBrake: 6.4, wnH: .42, zH: .95, brakeK: .22, tiltHi: 24 * D2R, tiltLo: 9 * D2R, kv: .9, wAtt: 1.9, zAtt: .85, wFlip: .9,
  lagT: .8, aLat: 3, gateE: 30, gateH: 102, gateProp: 6e3, xT: 1.5, xOut: 5, vPass: 7, kPass: .35, vEnd: 1.3, provenT: 9.1, rcsBias: .75,
  tiltEnd: 3.2 * D2R, tauD: .6, hIgnF: 940, hIgnR: 870, hYaw: 500, farN: 1.2, farM: 60, thr1: 1, aLF: 4, lTF: .8, tF: 3, tilt1: .2, wn1: .35,
  cT: .4 * D2R, cR: .1, kC: 2, pinM: -1, hCl: 100, up2: .9, vR: 8, eR: 8, wUp: 3, kYaw: .5, a1: 4, a2: 11, hs: 45, vE: 1.7, wnF: .5, tiltF: .6,
  armPad: .35, rollE: 4 * D2R, aR0: 6.8, aR1: 11, far0: 60, hTilt: 70, gateF: 50, gateV: 20, brakeF: .3, flapR: 2, farK: .9, xF: 3, gRoll: .1,
  kRoll: .4, vDrop: 3, aLate: .65, aLateL: .4, useN: 17e3, tN: 31, tiltL: .6, eB: 6, cB: .1, bxMin: -4, dropK: .65, hTiltL: 90, bxK: 3.5, tiltFar: .6,
  vUp: -1, kDrop: .9, hC: 220, cE: .12, cV: .07,
};

const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const rho = y => 1.225 * Math.exp(-y / 8500);
// столбцы матрицы поворота: оси тела в мире
const axes = q => { const [w, x, y, z] = q; return [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]]; };
const toBody = (B, v) => [dot(B[0], v), dot(B[1], v), dot(B[2], v)];
const toWorld = (B, v) => add(add(mul(B[0], v[0]), B[1], v[1]), B[2], v[2]);
// решение 3x3 методом Крамера
const solve3 = (A, b) => { const c = [0, 1, 2].map(j => [A[0][j], A[1][j], A[2][j]]), d = dot(c[0], cross(c[1], c[2])) || 1e-9;
  return [dot(b, cross(c[1], c[2])) / d, dot(c[0], cross(b, c[2])) / d, dot(c[0], cross(c[1], b)) / d]; };

// Двойник корабля: та же физика, что у настоящего, считается по отданным командам. Каждый отсчёт датчиков сверяется с ним:
// если показания замерли, летим по двойнику, скачки координат отбрасываем, а устойчивое расхождение называет неисправность.
function observer(P) {
  const K = { k: 1, leak: 0, rcs: 1, jamT: [null, null, null], jamG: [null, null, null], flap: [0, 0, 0, 0], arm: 1, blind: 0, blindT: 0, nav: 0, log: [] };
  let x = null, cmd = {}, raw = null, wind = [0, 0, 0], res = [0, 0, 0], rej = 0, flow = 0, flowN = 0, s11 = 0, s12 = 0, rcsKnown = false, fresh = 0, back = 0;
  const note = (k, t) => { if (!K.log.some(l => l[0] === k)) K.log.push([k, t]); };
  const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const qn = q => { const n = Math.hypot(q[0], q[1], q[2], q[3]); return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; };
  // силы и моменты воздуха в осях тела
  function air(B, vel, w, y, fl) {
    const va = toBody(B, add(vel, wind, -1)), r = .5 * rho(y); let F = [0, -r * S.axialCdA * Math.abs(va[1]) * va[1], 0], M = [0, 0, 0];
    for (let i = 0; i < 8; i++) { const h = (i + .5) / 8 * 52 - 24, a = va[0] + -w[2] * h, c = va[2] + w[0] * h, k = -r * S.bodyCdA / 8 * Math.hypot(a, c); F[0] += k * a; F[2] += k * c; M[0] += h * k * c; M[2] -= h * k * a; }
    S.flaps.forEach((f, i) => { const vz = va[2] + w[0] * f.y - w[1] * f.x, k = -r * f.A * fl[i] * Math.abs(vz) * vz, sx = -Math.sign(f.x) * S.side * Math.abs(k); F[0] += sx; F[2] += k; M[0] += f.y * k; M[1] -= f.x * k; M[2] -= f.y * sx; });
    return { F, M };
  }
  function step(dt) { // один шаг физики
    const c = cmd, rate = (v, to, r) => v + cl(to - v, -r * dt, r * dt); x.t += dt;
    for (let i = 0; i < 4; i++) x.flaps[i] = K.flap[i] ? 0 : rate(x.flaps[i], cl(c.flaps?.[i] ?? .5, 0, 1), 1.5);
    x.arm = cl(x.arm + (c.closeArms ? 1 : -1) * dt / 3 * K.arm, 0, 1); x.prop = Math.max(0, x.prop - K.leak * dt);
    let F = [0, 0, 0], M = [0, 0, 0];
    x.engines.forEach((e, i) => { const k = c.engines?.[i] || {};
      if (e.state === 'off' && k.on) { e.state = 'starting'; e.t0 = x.t; }
      if (e.state === 'starting' && K.blind && x.t - e.t0 > .75) { e.state = 'on'; e.throttle = S.minThr; }
      if (e.state === 'on' && !k.on) e.state = 'spent'; if (x.prop <= 0 && e.state === 'on') e.state = 'dead';
      e.throttle = e.state === 'on' ? K.jamT[i] ?? rate(e.throttle, cl(k.throttle || 0, S.minThr, 1), .8) : 0;
      for (const a of ['gx', 'gz']) e[a] = rate(e[a], cl(k[a] || 0, -S.gimbal, S.gimbal), Math.PI / 6);
      if (K.jamG[i]) [e.gx, e.gz] = K.jamG[i];
      if (!e.throttle) return; const T = e.throttle * S.thrust * K.k, a = Math.sin(e.gx), b = Math.sin(e.gz), f = [a * T, Math.sqrt(1 - a * a - b * b) * T, b * T];
      F = add(F, f); M = add(M, cross([ENG[i][0], -S.arm, ENG[i][1]], f)); x.prop = Math.max(0, x.prop - T / 3237.3 * dt); });
    const m = x.mass = S.dry + x.prop, B = axes(x.q), a = air(B, x.vel, x.omega, x.pos[1], x.flaps); F = add(F, a.F); M = add(M, a.M);
    for (let i = 0; i < 3; i++) M[i] += cl(c.rcs?.[i] || 0, -1, 1) * S.rcs * K.rcs;
    const w = x.omega, Iw = w.map((v, i) => v * S.kI[i] * m), gy = cross(w, Iw); x.omega = w.map((v, i) => v + (M[i] - gy[i]) / (S.kI[i] * m) * dt);
    const ac = add(add(mul(toWorld(B, F), 1 / m), res), [0, -G, 0]); x.vel = add(x.vel, ac, dt); x.pos = add(x.pos, x.vel, dt);
    const d = qmul(x.q, [0, ...x.omega]); x.q = qn(x.q.map((v, i) => v + .5 * dt * d[i]));
  }
  const copy = s => ({ t: s.t, pos: s.pos.slice(), vel: s.vel.slice(), q: s.q.slice(), omega: s.omega.slice(), prop: s.prop, mass: s.mass, arm: s.arm, flaps: s.flaps.slice(), engines: s.engines.map(e => ({ ...e, t0: s.t })) });
  function judge(s, y0, prev) { // сверка точных датчиков: приводы, тяга, расход. y0 — состояние до шага, x — прогноз двойника
    const dt = s.t - prev.t; let same = true;
    s.engines.forEach((e, i) => { const h = x.engines[i], was = prev.engines[i];
      if (e.state !== was.state || h.state !== e.state) same = false;
      else if (e.state === 'on' && K.jamT[i] === null && Math.abs(e.throttle - h.throttle) > .002) { K.jamT[i] = e.throttle; note('stuck', s.t); same = false; }
      if (!K.jamG[i] && Math.hypot(e.gx - h.gx, e.gz - h.gz) > .01) { K.jamG[i] = [e.gx, e.gz]; note('gimbal', s.t); }
      if (e.state === 'dead' && was.state !== 'dead' && s.prop > 0) note(was.state === 'on' ? 'dies' : 'noStart', s.t); });
    s.flaps.forEach((f, i) => { if (!K.flap[i] && f === 0 && x.flaps[i] > .03) { K.flap[i] = 1; note('flap', s.t); } });
    if (K.arm === 1 && s.arm > 0 && s.arm < 1 && Math.abs(s.arm - x.arm) > .003) { K.arm = cl(Math.abs(s.arm - prev.arm) / (dt / 3), .1, 1); note('arm', s.t); }
    if (same && s.prop > 0) { const r = (x.prop - s.prop) / dt; // кг/с сверх расчётного расхода
      if (Math.abs(r) > 12 && Math.abs(r - flow) < 6) { if (++flowN > 1) { const burn = (y0.prop - x.prop) / dt - K.leak;
        if (r > 0 && K.k === 1) { K.leak += r; note('leak', s.t); } else if (burn > 0) { K.k *= cl(1 - Math.abs(r) / burn, .3, 1); note('weak', s.t); } flowN = 0; } } else flowN = 0; flow = r; }
  }
  return { K,
    sent(c) { cmd = c; },
    see(s, powered) {
      if (!x) { x = copy(s); s.engines.forEach((e, i) => { if (Math.hypot(e.gx, e.gz) > .01) { K.jamG[i] = [e.gx, e.gz]; note('gimbal', s.t); } }); raw = s; }
      else {
        const y0 = { prop: x.prop, pos: x.pos, omega: x.omega }, wy = x.pos[1]; for (let i = 0; i < 4; i++) step(.005);
        const kw = Math.pow(cl(x.pos[1], 5, 3000) / cl(wy, 5, 3000), .14); wind = [wind[0] * kw, 0, wind[2] * kw];
        if (s.t === raw.t) { if (!K.blind) K.blindT = 0; K.blind += .02; note('blind', x.t); fresh = 0; }
        else {
          const gap = K.blind > 0; if (gap) { K.blindT = K.blind; K.blind = 0; back = s.t; }
          if (!gap) judge(s, y0, raw);
          const ev = add(s.vel, x.vel, -1), ep = add(s.pos, x.pos, -1), ew = add(s.omega, x.omega, -1), dt = s.t - raw.t;
          // малые двигатели: отвечает ли корабль на их команду
          if (!gap && !rcsKnown) for (let i = 0; i < 3; i++) { const u = cl(cmd.rcs?.[i] || 0, -1, 1) * S.rcs / (S.kI[i] * s.mass) * dt; s11 += u * u; s12 += u * ew[i] / .5; }
          if (!rcsKnown && s11 > 1.6e-4) { rcsKnown = true; if (s12 / s11 < -.5) { K.rcs = 0; note('rcs', s.t); } }
          x.prop = s.prop; x.mass = s.mass; x.arm = s.arm; x.flaps = s.flaps.slice(); s.engines.forEach((e, i) => { const t0 = x.engines[i].t0; x.engines[i] = { ...e, t0 }; });
          const gate = gap ? 40 : 1.2 + rej * 1.5; // скачок координат: скорость и двойник говорят, что корабль там быть не может
          if (Math.max(Math.abs(ep[0]), Math.abs(ep[1]), Math.abs(ep[2])) < gate || rej > 1.2) { x.pos = add(x.pos, ep, gap || rej > 1.2 ? 1 : .12); rej = 0; } else { rej += dt; K.nav++; note('nav', s.t); }
          if (gap) { x.vel = s.vel.slice(); x.omega = s.omega.slice(); x.q = s.q.slice(); }
          else {
            x.vel = add(x.vel, ev, .25); x.omega = add(x.omega, ew, .5);
            const sg = x.q[0] * s.q[0] + x.q[1] * s.q[1] + x.q[2] * s.q[2] + x.q[3] * s.q[3] < 0 ? -1 : 1; x.q = qn(x.q.map((v, i) => v + .4 * (sg * s.q[i] - v)));
            if (!powered) { const sp = Math.max(40, len(add(x.vel, wind, -1))), k = .5 * rho(x.pos[1]) * (S.bodyCdA + 60) * sp / s.mass, g = .25 / k / P.tauW; wind[0] = cl(wind[0] + ev[0] * g, -45, 45); wind[2] = cl(wind[2] + ev[2] * g, -45, 45); }
            else res = add(res, ev, .25 / P.tauD);
          }
          fresh = s.t - back; raw = s;
        }
      }
      const B = axes(x.q), a = air(B, x.vel, x.omega, x.pos[1], x.flaps);
      return { ...copy(x), wind, dist: add(mul(toWorld(B, a.F), 1 / x.mass), res), blind: K.blind, fresh };
    },
  };
}

export function createPilot(tune = {}) {
  const P = { ...TUNE, ...tune };
  let phase = 'glide', wind = [0, 0, 0], dist = [0, 0, 0], tIgn = 0, closing = false, committed = false, holding = false, aRun = 8, fast = false;
  const lit = [0, 0, 0], use = [true, true, true];         // когда двигатель загорелся; держим ли его включённым
  let failed = false, nose0 = [-1, 0, 0];
  const own = observer(P), K = own.K;                      // двойник корабля и найденные неисправности

  return function pilot(raw) {
    const s = own.see(raw, phase !== 'glide'), out = fly(s); own.sent(out); out.known = K; return out;
  };

  function fly(s) {
    const B = axes(s.q), X = B[0], Y = B[1], Z = B[2], m = s.mass, w = s.omega, p = s.pos, v = s.vel; wind = s.wind; dist = s.dist;
    const I = S.kI.map(k => k * m), E = s.engines, on = [0, 1, 2].filter(i => E[i].state === 'on'), T0 = S.thrust * K.k;
    for (let i = 0; i < 3; i++) if (K.jamG[i]) { use[i] = false; failed = true; }                                    // двигатель не поворачивается: не запускаем или гасим
    for (let i = 0; i < 3; i++) if (K.jamT[i] !== null && use[i] && on.some(j => j !== i && use[j])) { use[i] = false; failed = true; }
    const run = on.filter(i => use[i]);
    const eng = [0, 1, 2].map(() => ({ on: false, throttle: .4, gx: 0, gz: 0 })), out = { flaps: [.5, .5, .57, .57], rcs: [0, 0, 0], engines: eng, closeArms: false };
    const nh = unit([Y[0], 0, Y[2]]);

    const far = Math.hypot(p[0] - P.xT - P.aimBack, p[2]), hIgn = () => K.leak ? P.hIgnF : K.rcs ? P.hIgn + (s.prop > 25e3 ? cl(far - P.farM, 0, 150) * P.farN : 0) : P.hIgnR + cl(far - P.far0, 0, 150) * P.farK; // высота запуска
    if (phase === 'glide') {
      const hI = hIgn(), pre = p[1] < hI + P.preH;
      if (!pre) nose0 = nh;
      const aim = add([P.xT, 0, 0], nose0, -P.aimBack), eh = [aim[0] - p[0], 0, aim[2] - p[2]];
      const el = len(eh) || 1, vd = mul(eh, Math.min(P.wnG / 2 / P.zG, Math.sqrt(1.3 * P.aGmax / el))); let a = mul(add(vd, [v[0], 0, v[2]], -1), 2 * P.zG * P.wnG); const al = len(a); if (al > P.aGmax) a = mul(a, P.aGmax / al);
      const va = add(v, wind, -1), sp = Math.max(30, len(va)), vh = mul(va, 1 / sp), A = add(a, [0, G, 0]);
      const ap = add(A, vh, -dot(A, vh)), Kg = .5 * rho(p[1]) * (S.bodyCdA + 70) * sp * sp / m;
      // курс: ось корабля вдоль нужного ускорения, носом или хвостом
      let h = unit(add(Y, vh, -dot(Y, vh))); const c = cross(vh, h), along = dot(ap, h), side = dot(ap, c), sgn = along >= 0 ? 1 : -1;
      const yawErr = Math.atan2(side * sgn, Math.abs(along) + .8), turn = !K.rcs && p[1] < hI + P.hYaw, toX = Math.atan2(dot(cross(h, [Math.sign(h[0]) || 1, 0, 0]), vh), Math.abs(h[0])), wantYaw = turn ? cl(toX * P.kYaw, -P.yawRate, P.yawRate) : pre ? 0 : cl(yawErr * .5, -P.yawRate, P.yawRate); // рад/с вокруг vh
      const u = cl(along / Kg, -P.uMax, P.uMax); let th = u; for (let i = 0; i < 6; i++) th = u / Math.cos(th) ** 2 && Math.asin(cl(u / Math.cos(th) ** 2, -.58, .58));
      if (pre) th = -P.preTilt * cl((hI + P.preH - p[1]) / P.preH * 2, 0, 1);
      const ph = pre ? 0 : cl(side / Kg * P.crossK, -P.rollMax, P.rollMax);
      // желаемые оси
      const yd = unit(add(mul(vh, Math.sin(th)), h, Math.cos(th))), n0 = unit(add(mul(vh, -Math.cos(th)), h, Math.sin(th))), zd = unit(add(mul(n0, Math.cos(ph)), c, Math.sin(ph))), xd = cross(yd, zd);
      const er = mul(add(add(cross(X, xd), cross(Y, yd)), cross(Z, zd)), .5), eb = toBody(B, er), wy = toBody(B, mul(vh, wantYaw));
      const kp = [.75, 1.6, 0], kd = [1.5, 2.2, .9];
      const M = [0, 1, 2].map(i => I[i] * (kp[i] * eb[i] + kd[i] * (wy[i] - w[i])));
      flapsFor(M, out, va, p[1], B);
      if (p[1] < hIgn()) { phase = 'flip'; tIgn = s.t; }
      out.phase = phase; out.wind = wind; return out;
    }

    // ---------- полёт на двигателях
    for (let i = 0; i < 3; i++) { if (E[i].state === 'on' && !lit[i]) lit[i] = s.t; if (E[i].state === 'dead') failed = true; }
    const aliveNow = () => [0, 1, 2].filter(i => use[i] && E[i].state !== 'dead' && E[i].state !== 'spent');
    if (!K.rcs) fast = true; else if (K.leak && phase === 'flip' && s.prop < P.useN + (K.leak + 20) * P.tN - (s.t - tIgn) * (K.leak + 550)) fast = true; if (K.leak || fast) failed = true;  // топливо утекает или нечем держать крен: садимся без зависаний
    const rcs = S.rcs * K.rcs, up = Y[1], pin = add(p, Y, S.pinY), hP = pin[1] - S.armY, target = [fast ? P.xF : P.xT + P.xOut * cl((hP - 25) / 25, 0, 1), 0, 0], e = [target[0] - pin[0], 0, target[2] - pin[2]];
    const vp = add(v, toWorld(B, cross(w, [0, S.pinY, 0]))), eH = Math.hypot(e[0], e[2]), vH = Math.hypot(v[0], v[2]);
    const tilt = Math.acos(cl(up, -1, 1)), rollOff = Math.atan2(X[0], X[2]); let rollErr = rollOff; if (rollErr > Math.PI / 2) rollErr -= Math.PI; if (rollErr < -Math.PI / 2) rollErr += Math.PI;
    if (phase === 'flip' && up > .9) phase = 'brake';
    if (phase === 'brake' && hP < 48) phase = 'approach';
    const can = k => k * T0 / m - G, nUse = aliveNow().length, aB = Math.min(P.aBrake, .8 * can(nUse)), armLeft = (1 - s.arm) * 3 / K.arm;
    const bx = p[0] - S.arm * Y[0], bz = p[2] - S.arm * Y[2], eB = Math.hypot(bx - target[0], bz); // низ корабля: он первым проходит мимо башни и между рук
    // вертикаль: профиль скорости; пока не выровнялись, ждём над руками, потом над упорами
    const okHigh = eH < 5 && vH < 2.5 && tilt < 12 * D2R, okLow = Math.abs(e[2]) < 1.3 && Math.abs(e[0]) < 4 && vH < 1.1 && Math.abs(rollErr) < 9 * D2R && tilt < 4.6 * D2R && len(w) < 3.5 * D2R;
    if (hP < 64 && okHigh || fast && hP < P.hC && hP > 30 && eB < P.eB + (hP - 50) * P.cB && eH < 5 + (hP - 50) * P.cE && vH < 2.5 + (hP - 50) * P.cV) committed = true; else if (hP > 46 && (fast && eB > P.eB + 2 + Math.max(0, hP - 50) * P.cB * 1.3 || eH > 7 + (fast ? Math.max(0, hP - 50) * P.cE * 1.3 : 0) || vH > 4 + (fast ? Math.max(0, hP - 50) * P.cV * 1.3 : 0))) committed = false;
    const tgo = 2 * hP / (Math.max(0, -v[1]) + P.vE); if (committed && (hP < 11 || fast && hP < 70 && tgo < armLeft + P.armPad) && Math.abs(e[2]) < (fast ? 1.4 + 5 * (1 - s.arm) : 1.6)) closing = true; if (closing && (Math.abs(e[2]) > (fast ? 2.4 + 6 * (1 - s.arm) : 2.6) && s.arm < .8 || hP < -.3 && hP > -20)) closing = false;
    if (closing && phase === 'approach') phase = 'catch';
    const ready = s.arm > .982 && okLow, // пока снос может привести в башню, низ корабля держим выше её вершины
      lag = v[0] < 0 ? -v[0] * (fast ? P.lTF : P.lagT) + v[0] ** 2 / (2 * (fast ? P.aLF : P.aLat)) : 0, clear = p[0] - lag > -3 && (!fast || pin[0] > P.pinM) && (!fast || bx - lag > P.bxMin) && eH < (fast ? P.gateF : P.gateE) && Math.abs(v[2]) < (fast ? P.gateV : 14),
      gate = !clear && hP > P.gateH - 12 && s.prop > P.gateProp && !(fast && v[1] < 0 && v[1] ** 2 > 2 * .9 * can(nUse) * (hP - P.gateH + 12)),
      floor = gate ? P.gateH : !committed ? 46 : !ready && hP > .6 && !(K.leak && s.prop < (K.leak + 420) * P.tF) ? 2.2 : -30;
    const hh = hP - floor; let vr = hh > 0 ? -Math.min(Math.sqrt(2 * aB * hh), .55 * hh) : -.8 * hh; let aff = hh > 2 * aB / .55 ** 2 ? aB : -.55 * v[1] * (hh > 0 ? 1 : 0);
    if (floor < 0) { vr = -P.vEnd; aff = 0; } else if (committed && !gate) { vr = -cl(P.kPass * hh, hh > 0 ? 0 : -1.5, P.vPass); aff = P.kPass * hh < P.vPass ? -P.kPass * v[1] : 0; }
    if (fast) { // спуск без зависаний: сразу целимся в упоры, а тормозить у башни решаем в последний момент, если не успели выровняться
      const F = !clear ? P.gateH : 46, wait = !clear && hP > P.gateH - 12 || !committed && hP > 20, aL = (K.rcs ? P.aLateL : P.aLate) * can(nUse);
      if (!wait) holding = false; else if (hP < F || v[1] ** 2 > 2 * aL * (hP - F) || v[1] > -P.vDrop) holding = true;
      const late = (armLeft > tgo + .15 || hP < 4 && !okLow && !(!K.rcs && Math.abs(rollErr) < 11 * D2R && Math.abs(rollErr + w[1] * 3) > 11 * D2R)) && (K.rcs || nUse < 2), low = holding ? F : late && (hP > .3 || s.arm < P.up2) && hP < 25 && s.prop > (K.leak ? (K.leak + 420) * P.tF : 900) ? 2.2 : 0, h = Math.max(0, hP - low), vE = low ? 0 : P.vE;
      const two = !K.rcs && nUse > 1; if (two && hP > 60 && phase !== 'flip') aRun = cl(v[1] ** 2 / (2 * hP), P.aR0, P.aR1); const a1 = two ? aRun : Math.min(P.a1, .7 * can(1)), a2 = two ? aRun : Math.min(P.a2, .8 * can(nUse)), al = holding ? aL : a1, au = holding ? aL : a2;
      const vs2 = vE * vE + 2 * al * Math.min(h, P.hs), v2 = vs2 + 2 * au * Math.max(0, h - P.hs);
      vr = hP < low ? Math.min(3, .8 * (low - hP)) : -Math.sqrt(v2); aff = hP < low ? 0 : h > P.hs ? au : h > 0 && v2 > vE * vE + .1 ? al : 0; if (low) { aff = Math.min(aff, 1.2 * -v[1]); vr = Math.max(vr, -1.2 * h); }
    }
    let ay = aff * cl(v[1] / (vr || -1), 0, 1.3) + P.kv * (vr - v[1]);
    ay = cl(ay, -6, 40);
    // горизонталь
    const tlim = committed && !(fast && hP > (K.rcs ? P.hTiltL : P.hTilt)) ? P.tiltLo : fast ? K.rcs ? P.tiltL : nUse < 2 ? P.tilt1 : P.tiltF + (P.tiltFar - P.tiltF) * cl((eH - 30) / 80, 0, 1) : P.tiltHi, wn = fast ? !K.rcs && nUse < 2 ? P.wn1 : P.wnF : P.wnH;
    // Управляем точкой на I/(m·24) выше центра масс: боковая сила от отклонения двигателей её не сдвигает
    const pc = add(p, Y, S.kI[0] / S.arm), vc = add(v, toWorld(B, cross(w, [0, S.kI[0] / S.arm, 0])));
    const ec = [target[0] - pc[0], 0, target[2] - pc[2]], ecl = len(ec) || 1, kv = 2 * P.zH * wn, tlim0 = Math.max(.8, Math.tan(tlim) * Math.max(8, G + ay) * (fast ? P.brakeF : P.brakeK) - Math.max(0, (dist[0] * ec[0] + dist[2] * ec[2]) / ecl));
    let ah = mul(add(mul(ec, Math.min(wn * wn / kv, Math.sqrt(2 * tlim0 / ecl) )), [vc[0], 0, vc[2]], -1), kv);
    const acc = [ah[0] - dist[0], Math.max(2, ay + G - dist[1]), ah[2] - dist[2]], hx = Math.hypot(acc[0], acc[2]), aMin = Math.max(1, run.length) * S.minThr * T0 / m, lim = Math.max(acc[1] * Math.tan(tlim), aMin * Math.sin(tlim)); if (hx > lim) { acc[0] *= lim / hx; acc[2] *= lim / hx; }
    const Tneed = len(acc);
    // двигатели не дросселируются ниже 40%: лишнюю тягу отдаём вверх, а не вбок
    const h2 = acc[0] ** 2 + acc[2] ** 2; if (len(acc) < aMin) acc[1] = Math.sqrt(Math.max(acc[1] ** 2, aMin * aMin - h2));
    const dir = unit(acc);
    let Tw = m * Tneed; if (up < .9) Tw *= cl(dot(Y, dir) * 1.4 - .3, 0, 1);
    // На одном двигателе крен и наклон связаны: его боковая сила крутит корабль вокруг оси и наклоняет сразу. Не меняется только их разность,
    // поэтому перед уходом на один двигатель сводим её к нулю (с поправкой на оставшийся крен).
    const link = i => w[1] - S.kI[0] / (S.arm * S.kI[1]) * (ENG[i][1] * w[2] + ENG[i][0] * w[0]) + P.cR * rollErr, keep = run.reduce((a, i) => a < 0 || Math.abs(link(i)) < Math.abs(link(a)) ? i : a, -1);
    // выбор двигателей: после переворота оставляем столько, сколько нужно; последний должен быть проверен временем
    if (run.length > 1 && phase !== 'flip') {
      const calm = Math.abs(link(keep)) < P.cT;
      const n = run.length, needMin = n * S.minThr * T0, t1 = i => s.t - lit[i];
      const vNeed = v[1] < 0 ? Math.max(0, (v[1] ** 2 - 4) / (2 * Math.max(5, hP - Math.min(46, Math.max(0, floor))))) : 0; // торможение, которое ещё предстоит
      if (Tw < needMin * 1.03 && Tw < (n - 1) * T0 * .93 && vNeed < (fast ? P.dropK : .85) * can(n - 1) && (K.rcs || n > 2 || v[1] > (hP > 60 ? P.vUp : -1) + (calm ? 0 : P.wUp) || (v[1] > -P.vDrop && hP > 8 || v[1] ** 2 < 2 * P.kDrop * (2 * S.minThr * T0 / m - G) * hP && hP > 30) && calm && Math.abs(rollErr) < P.rollE) && (n === 3 || failed || run.some(i => t1(i) > P.provenT))) {
        // какой двигатель оставить: тот, чей сдвиг от оси компенсирует наклон против ветра
        const need = toBody(B, [-dist[0], 0, -dist[2]]), cost = i => { const k = (1 - rcs * P.rcsBias / (S.engR * m * G)) / S.arm; return Math.hypot(need[0] / G - ENG[i][0] * k, need[2] / G - ENG[i][1] * k) + (n === 2 && !failed && t1(i) < P.provenT ? 9 : 0); };
        const ord = run.slice().sort((a, b) => K.rcs || n > 2 ? cost(b) - cost(a) : (a === keep) - (b === keep)); use[ord[0]] = false;
      }
    }
    const alive = aliveNow();
    const act = on.filter(i => use[i]), n = act.length, free = act.filter(i => K.jamT[i] === null), thr = free.length ? cl((Tw / T0 - act.reduce((a, i) => a + (K.jamT[i] || 0), 0)) / free.length, S.minThr, 1) : .4;
    // смещение тяги двигателей от оси: наклон, при котором тяга проходит через центр масс
    let cx = 0, cz = 0; const sumT = act.reduce((a, i) => a + E[i].throttle, 0); for (const i of act) { cx += ENG[i][0] * E[i].throttle / sumT; cz += ENG[i][1] * E[i].throttle / sumT; }
    const Tt = sumT * T0, off = Math.hypot(cx, cz), bias = [0, 0];
    if (off > .1 && Tt) { const mm = Math.min(rcs * P.rcsBias, off * Tt); bias[0] = cz / off * mm; bias[1] = -cx / off * mm; } // M малых двигателей по X и Z против смещения
    const fx = n && Tt ? (-bias[1] - cx * Tt) / (S.arm * Tt) : 0, fz = n && Tt ? -(-bias[0] + cz * Tt) / (S.arm * Tt) : 0;
    // направление тяги в мире должно совпасть с dir: ось корпуса = dir − боковая часть
    let yd = unit(add(add(dir, X, -fx), Z, -fz));
    if (floor < 0 && hP < 3) { const h = Math.hypot(yd[0], yd[2]), mx = Math.sin(P.tiltEnd); if (h > mx) yd = unit([yd[0] * mx / h, Math.sqrt(1 - mx * mx), yd[2] * mx / h]); } // последние секунды: корпус почти вертикален, снос допустим
    if (fast && hP < P.hCl && hP > 3) { const mx = Math.max(.02, (pin[0] + P.bxK) / 43); if (yd[0] > mx) { const k = Math.sqrt((1 - mx * mx) / (1 - yd[0] ** 2)); yd = [mx, yd[1] * k, yd[2] * k]; } } // не заводим низ корабля в башню
    const ax = toBody(B, cross(Y, yd)), sn = len(ax), an = Math.atan2(sn, dot(Y, yd)), k1 = sn > 1e-6 ? an / sn : 0;
    const alpha = Math.max(.1, .6 * (Tt || 3e6) * Math.sin(S.gimbal) * S.arm / I[0]), wd = Math.min(P.wAtt / (2 * P.zAtt) * an, P.wFlip * Math.sqrt(2 * alpha * an));
    const kr = 2 * P.zAtt * P.wAtt, wx = an > 1e-6 ? ax[0] * k1 / an * wd : 0, wz = an > 1e-6 ? ax[2] * k1 / an * wd : 0;
    const M = [I[0] * kr * (wx - w[0]), 0, I[2] * kr * (wz - w[2])];
    const rw = up > .8 ? cl(-rollErr * .8, -.5, .5) * (K.rcs ? 1 : P.kRoll) : 0; M[1] = I[1] * 2 * (rw - w[1]); if (!K.rcs && up > .8 && (run.length === 1 || run.length === 2 && v[1] > -P.vR && Math.abs(rollErr) < P.eR * D2R)) M[1] = -I[1] * P.kC * link(keep);
    // отклонение двигателей
    if (n && Tt) {
      const gx = (M[2] - bias[1] - cx * Tt) / (S.arm * Tt), gz = -(M[0] - bias[0] + cz * Tt) / (S.arm * Tt), mr = n > 1 ? cl(M[1], -3e6, 3e6) - cl(M[1], -rcs * .5, rcs * .5) : 0;
      const room = K.rcs ? 9 : cl(.2588 - Math.hypot(gx, gz), .03, P.gRoll); let rr = 0; for (const i of act) rr += (ENG[i][0] - cx) ** 2 + (ENG[i][1] - cz) ** 2;
      for (const i of act) { let qx = (ENG[i][1] - cz) / (rr || 1) * mr / (Tt / n), qz = -(ENG[i][0] - cx) / (rr || 1) * mr / (Tt / n); const qq = Math.hypot(qx, qz); if (qq > room) { qx *= room / qq; qz *= room / qq; } // крен не отнимает ход у наклона
         eng[i].gx = Math.asin(cl(gx + qx, -.2588, .2588)); eng[i].gz = Math.asin(cl(gz + qz, -.2588, .2588)); }
    } else for (const i of alive) { eng[i].gz = -cl(M[0] / 5e6, -.26, .26); eng[i].gx = cl(M[2] / 5e6, -.26, .26); }
    let Me = [0, 0, 0]; for (const i of on) { const T = E[i].throttle * T0, a = Math.sin(E[i].gx), c = Math.sin(E[i].gz); Me = add(Me, cross([ENG[i][0], -S.arm, ENG[i][1]], [a * T, Math.sqrt(1 - a * a - c * c) * T, c * T])); }
    out.rcs = [0, 1, 2].map(i => cl((M[i] - Me[i]) / S.rcs, -1, 1));
    for (const i of alive) { eng[i].on = true; eng[i].throttle = P.thr1 && nUse === 1 && phase === 'flip' && !fast ? 1 : thr; }
    // закрылки: помогают перевороту, потом сложены
    if (up < .75) { flapsFor([M[0], 0, 0], out, add(v, wind, -1), p[1], B); if (M[0] > 0) { out.flaps[2] = out.flaps[3] = 0; } } else { out.flaps = [0, 0, 0, 0]; // без малых двигателей крен помогают держать закрылки, пока есть поток
      if (!K.rcs) { const vz = dot(add(v, wind, -1), Z), r = .5 * rho(p[1]) * Math.abs(vz) * vz; S.flaps.forEach((f, i) => { const q = f.x * r * f.A; if (q * M[1] > 0) out.flaps[i] = cl(P.flapR * Math.abs(M[1] / q) / 2, 0, f.y > 0 ? 1 : .585); }); } }
    out.closeArms = closing; out.phase = phase; out.dbg = { e, hP, vr, ay, floor, Tw, n, dist: dist.slice(), an, rollErr, okLow, committed, holding };
    return out;
  }

  // раскладка моментов по закрылкам: M = B·f, минимальное отклонение от базового положения
  function flapsFor(M, out, va, y, B) {
    const vz = dot(va, B[2]), q = -.5 * rho(y) * Math.abs(vz) * vz; if (Math.abs(q) < 150) { out.rcs = [0, 1, 2].map(i => cl(M[i] / S.rcs, -1, 1)); return; }
    const aq = Math.abs(q), col = S.flaps.map((f, i) => K.flap[i] ? [0, 0, 0] : [f.y * f.A * q, -f.x * f.A * q, Math.sign(f.x) * f.y * S.side * f.A * aq]);
    const vx = dot(va, B[0]), s = Math.hypot(vx, vz), body = -.5 * rho(y) * S.bodyCdA * s * S.bodyCp; // момент корпуса: центр давления выше центра масс
    out.rcs[2] = cl(M[2] / S.rcs, -1, 1) * K.rcs; const base = [.5, .5, .57, .57];
    const need = [M[0] - body * vz, M[1], M[2] - out.rcs[2] * S.rcs + body * vx].map((x, k) => x - col.reduce((a, c, i) => a + c[k] * base[i], 0));
    const W = [0, 1, 2].map(a => [0, 1, 2].map(b => col.reduce((t, c) => t + c[a] * c[b], 0) + (a === b ? (a === 2 ? P.yawReg : 1e8) : 0))), l = solve3(W, need);
    out.flaps = col.map((c, i) => cl(base[i] + dot(c, l), 0, 1));
    const got = [0, 1, 2].map(k => col.reduce((a, c, i) => a + c[k] * (out.flaps[i] - base[i]), 0));
    out.rcs[0] = cl((need[0] - got[0]) / S.rcs, -1, 1); out.rcs[1] = cl((need[1] - got[1]) / S.rcs, -1, 1);
  }
}
