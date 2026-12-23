// Автопилот возврата Starship к башне. Видит только показания датчиков (50 раз в секунду).
// Фазы: glide (падение брюхом, закрылки) → flip (двигатели и переворот) → brake (торможение, 3→2→1 двигатель)
//       → approach (подвод к рукам) → catch (руки сомкнуты, медленное опускание на упоры).
// Размеры и массы корабля повторяют константы sim.js: это «паспорт корабля», который автопилот знает заранее.
const G = 9.81, D2R = Math.PI / 180;
const S = {
  thrust: 2.75e6, minThr: .4, gimbal: 15 * D2R, arm: 24, engR: 1.5, rcs: .6e6, pinY: 19, armY: 95,
  kI: [250, 16, 250], bodyCdA: .5 * 9 * 52, bodyCp: 2, axialCdA: 50, side: .25,
  flaps: [{ x: 7, y: 20, A: 25 }, { x: -7, y: 20, A: 25 }, { x: 7.5, y: -19, A: 45 }, { x: -7.5, y: -19, A: 45 }],
};
const ENG = [0, 1, 2].map(i => { const a = Math.PI / 2 + i * 2 * Math.PI / 3; return [S.engR * Math.cos(a), S.engR * Math.sin(a)]; });

export const TUNE = {
  wnG: .23, uMax: .375, yawReg: 3e11, tauW: 1.6, zG: 1.0, aGmax: 3.8, yawRate: .16, rollMax: .3, crossK: 2.2, preTilt: 40 * D2R, preH: 230, aimBack: 60,
  hIgn: 960, aBrake: 6.4, wnH: .42, zH: .95, brakeK: .22, tiltHi: 24 * D2R, tiltLo: 9 * D2R, kv: .9, wAtt: 1.9, zAtt: .85, wFlip: .9,
  lagT: .8, aLat: 3, gateE: 30, gateH: 102, gateProp: 6e3, xT: 1.5, xOut: 5, vPass: 7, kPass: .35, vEnd: 1.3, provenT: 9.1, rcsBias: .75, tiltEnd: 3.2 * D2R, tauD: .6,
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

export function createPilot(tune = {}) {
  const P = { ...TUNE, ...tune };
  let phase = 'glide', last = null, p = null, v = null, vSlow = null, wind = [0, 0, 0], dist = [0, 0, 0], tIgn = 0, closing = false, committed = false;
  const lit = [0, 0, 0], use = [true, true, true];         // когда двигатель загорелся; держим ли его включённым
  let failed = false, keep = -1, nose0 = [-1, 0, 0];

  // аэродинамическое ускорение для скорости относительно воздуха va (в мире)
  function aero(B, va, y, m, fl) {
    const b = toBody(B, va), s = Math.hypot(b[0], b[2]), r = .5 * rho(y);
    let fx = -r * S.bodyCdA * s * b[0], fz = -r * S.bodyCdA * s * b[2]; const fy = -r * S.axialCdA * Math.abs(b[1]) * b[1];
    S.flaps.forEach((f, i) => { const k = -r * f.A * fl[i] * Math.abs(b[2]) * b[2]; fz += k; fx -= Math.sign(f.x) * S.side * Math.abs(k); });
    return mul(toWorld(B, [fx, fy, fz]), 1 / m);
  }

  return function pilot(s) {
    const dt = last ? Math.max(1e-3, s.t - last.t) : .02, B = axes(s.q), X = B[0], Y = B[1], Z = B[2], m = s.mass, w = s.omega;
    const I = S.kI.map(k => k * m), E = s.engines, on = [0, 1, 2].filter(i => E[i].state === 'on'), run = on.filter(i => use[i]);
    // --- оценка состояния: тяга известна по датчикам, остальное воздух
    let Fb = [0, 0, 0];
    for (const i of on) { const T = E[i].throttle * S.thrust, a = Math.sin(E[i].gx), c = Math.sin(E[i].gz); Fb = add(Fb, [a * T, Math.sqrt(1 - a * a - c * c) * T, c * T]); }
    const aThr = mul(toWorld(B, Fb), 1 / m);
    if (!p) { p = s.pos.slice(); v = s.vel.slice(); }
    const vaE = add(v, wind, -1), aAir = aero(B, vaE, p[1], m, s.flaps);
    const aMod = add(add(aThr, [0, -G, 0]), phase === 'glide' ? aAir : dist);
    p = add(p, v, dt); v = add(v, aMod, dt);
    const ev = add(s.vel, v, -1); v = add(v, ev, .25); p = add(p, add(s.pos, p, -1), .12);
    if (last) {
      if (phase === 'glide') { // ветер по невязке ускорения: чувствительность da/dw ≈ (ρ/2)·CdA·|v|/m
        const k = .5 * rho(p[1]) * (S.bodyCdA + 60) * Math.max(40, len(vaE)) / m, g = .25 / dt / k * dt / P.tauW;
        wind[0] = cl(wind[0] + ev[0] * g, -45, 45); wind[2] = cl(wind[2] + ev[2] * g, -45, 45);
      } else dist = add(dist, ev, .25 / P.tauD);
    }
    last = s;
    
    const eng = [0, 1, 2].map(() => ({ on: false, throttle: .4, gx: 0, gz: 0 })), out = { flaps: [.5, .5, .57, .57], rcs: [0, 0, 0], engines: eng, closeArms: false };
    const nh = unit([Y[0], 0, Y[2]]);

    if (phase === 'glide') {
      const pre = p[1] < P.hIgn + P.preH;
      if (!pre) nose0 = nh;
      const aim = add([P.xT, 0, 0], nose0, -P.aimBack), eh = [aim[0] - p[0], 0, aim[2] - p[2]];
      const el = len(eh) || 1, vd = mul(eh, Math.min(P.wnG / 2 / P.zG, Math.sqrt(1.3 * P.aGmax / el))); let a = mul(add(vd, [v[0], 0, v[2]], -1), 2 * P.zG * P.wnG); const al = len(a); if (al > P.aGmax) a = mul(a, P.aGmax / al);
      const va = add(v, wind, -1), sp = Math.max(30, len(va)), vh = mul(va, 1 / sp), A = add(a, [0, G, 0]);
      const ap = add(A, vh, -dot(A, vh)), K = .5 * rho(p[1]) * (S.bodyCdA + 70) * sp * sp / m;
      // курс: ось корабля вдоль нужного ускорения, носом или хвостом
      let h = unit(add(Y, vh, -dot(Y, vh))); const c = cross(vh, h), along = dot(ap, h), side = dot(ap, c), sgn = along >= 0 ? 1 : -1;
      const yawErr = Math.atan2(side * sgn, Math.abs(along) + .8), wantYaw = pre ? 0 : cl(yawErr * .5, -P.yawRate, P.yawRate); // рад/с вокруг vh
      const u = cl(along / K, -P.uMax, P.uMax); let th = u; for (let i = 0; i < 6; i++) th = u / Math.cos(th) ** 2 && Math.asin(cl(u / Math.cos(th) ** 2, -.58, .58));
      if (pre) th = -P.preTilt * cl((P.hIgn + P.preH - p[1]) / P.preH * 2, 0, 1);
      const ph = pre ? 0 : cl(side / K * P.crossK, -P.rollMax, P.rollMax);
      // желаемые оси
      const yd = unit(add(mul(vh, Math.sin(th)), h, Math.cos(th))), n0 = unit(add(mul(vh, -Math.cos(th)), h, Math.sin(th))), zd = unit(add(mul(n0, Math.cos(ph)), c, Math.sin(ph))), xd = cross(yd, zd);
      const er = mul(add(add(cross(X, xd), cross(Y, yd)), cross(Z, zd)), .5), eb = toBody(B, er), wy = toBody(B, mul(vh, wantYaw));
      const kp = [.75, 1.6, 0], kd = [1.5, 2.2, .9];
      const M = [0, 1, 2].map(i => I[i] * (kp[i] * eb[i] + kd[i] * (wy[i] - w[i])));
      flapsFor(M, out, va, p[1], B);
      if (p[1] < P.hIgn) { phase = 'flip'; tIgn = s.t; dist = add(aAir, [0, 0, 0]); }
      out.phase = phase; out.wind = wind; return out;
    }

    // ---------- полёт на двигателях
    for (let i = 0; i < 3; i++) { if (E[i].state === 'on' && !lit[i]) lit[i] = s.t; if (E[i].state === 'dead') failed = true; }
    const aliveNow = () => [0, 1, 2].filter(i => use[i] && E[i].state !== 'dead' && E[i].state !== 'spent'), T0 = S.thrust;
    const up = Y[1], pin = add(p, Y, S.pinY), hP = pin[1] - S.armY, target = [P.xT + P.xOut * cl((hP - 25) / 25, 0, 1), 0, 0], e = [target[0] - pin[0], 0, target[2] - pin[2]];
    const vp = add(v, toWorld(B, cross(w, [0, S.pinY, 0]))), eH = Math.hypot(e[0], e[2]), vH = Math.hypot(v[0], v[2]);
    const tilt = Math.acos(cl(up, -1, 1)), rollOff = Math.atan2(X[0], X[2]); let rollErr = rollOff; if (rollErr > Math.PI / 2) rollErr -= Math.PI; if (rollErr < -Math.PI / 2) rollErr += Math.PI;
    if (phase === 'flip' && up > .9) phase = 'brake';
    if (phase === 'brake' && hP < 48) phase = 'approach';
    // вертикаль: профиль скорости; пока не выровнялись, ждём над руками, потом над упорами
    const okHigh = eH < 5 && vH < 2.5 && tilt < 12 * D2R, okLow = Math.abs(e[2]) < 1.3 && Math.abs(e[0]) < 4 && vH < 1.1 && Math.abs(rollErr) < 9 * D2R && tilt < 4.6 * D2R && len(w) < 3.5 * D2R;
    if (hP < 64 && okHigh) committed = true; else if (hP > 46 && (eH > 7 || vH > 4)) committed = false;
    if (committed && hP < 11 && Math.abs(e[2]) < 1.6) closing = true; if (closing && Math.abs(e[2]) > 2.6 && s.arm < .8) closing = false;
    if (closing && phase === 'approach') phase = 'catch';
    const ready = s.arm > .982 && okLow, // пока снос может привести в башню, низ корабля держим выше её вершины
      lag = v[0] < 0 ? -v[0] * P.lagT + v[0] ** 2 / (2 * P.aLat) : 0, clear = p[0] - lag > -3 && eH < P.gateE && Math.abs(v[2]) < 14,
      gate = !clear && hP > P.gateH - 12 && s.prop > P.gateProp,
      floor = gate ? P.gateH : !committed ? 46 : !ready && hP > .6 ? 2.2 : -30;
    const hh = hP - floor; let vr = hh > 0 ? -Math.min(Math.sqrt(2 * P.aBrake * hh), .55 * hh) : -.8 * hh; let aff = hh > 2 * P.aBrake / .55 ** 2 ? P.aBrake : -.55 * v[1] * (hh > 0 ? 1 : 0);
    if (floor < 0) { vr = -P.vEnd; aff = 0; } else if (committed && !gate) { vr = -cl(P.kPass * hh, hh > 0 ? 0 : -1.5, P.vPass); aff = P.kPass * hh < P.vPass ? -P.kPass * v[1] : 0; }
    let ay = aff * cl(v[1] / (vr || -1), 0, 1.3) + P.kv * (vr - v[1]);
    ay = cl(ay, -6, 40);
    // горизонталь
    const tlim = committed ? P.tiltLo : P.tiltHi, wn = P.wnH;
    // Управляем точкой на I/(m·24) выше центра масс: боковая сила от отклонения двигателей её не сдвигает
    const pc = add(p, Y, S.kI[0] / S.arm), vc = add(v, toWorld(B, cross(w, [0, S.kI[0] / S.arm, 0])));
    const ec = [target[0] - pc[0], 0, target[2] - pc[2]], ecl = len(ec) || 1, kv = 2 * P.zH * wn, tlim0 = Math.max(.8, Math.tan(tlim) * Math.max(8, G + ay) * P.brakeK - Math.max(0, (dist[0] * ec[0] + dist[2] * ec[2]) / ecl));
    let ah = mul(add(mul(ec, Math.min(wn * wn / kv, Math.sqrt(2 * tlim0 / ecl) )), [vc[0], 0, vc[2]], -1), kv);
    const acc = [ah[0] - dist[0], Math.max(2, ay + G - dist[1]), ah[2] - dist[2]], hx = Math.hypot(acc[0], acc[2]), aMin = Math.max(1, run.length) * S.minThr * T0 / m, lim = Math.max(acc[1] * Math.tan(tlim), aMin * Math.sin(tlim)); if (hx > lim) { acc[0] *= lim / hx; acc[2] *= lim / hx; }
    const Tneed = len(acc);
    // двигатели не дросселируются ниже 40%: лишнюю тягу отдаём вверх, а не вбок
    const h2 = acc[0] ** 2 + acc[2] ** 2; if (len(acc) < aMin) acc[1] = Math.sqrt(Math.max(acc[1] ** 2, aMin * aMin - h2));
    const dir = unit(acc);
    let Tw = m * Tneed; if (up < .9) Tw *= cl(dot(Y, dir) * 1.4 - .3, 0, 1);
    // выбор двигателей: после переворота оставляем столько, сколько нужно; последний должен быть проверен временем
    if (run.length > 1 && phase !== 'flip') {
      const n = run.length, needMin = n * S.minThr * T0, t1 = i => s.t - lit[i];
      if (Tw < needMin * 1.03 && Tw < (n - 1) * T0 * .93 && (n === 3 || failed || run.some(i => t1(i) > P.provenT))) {
        // какой двигатель оставить: тот, чей сдвиг от оси компенсирует наклон против ветра
        const need = toBody(B, [-dist[0], 0, -dist[2]]), cost = i => { const k = (1 - S.rcs * P.rcsBias / (S.engR * m * G)) / S.arm; return Math.hypot(need[0] / G - ENG[i][0] * k, need[2] / G - ENG[i][1] * k) + (n === 2 && !failed && t1(i) < P.provenT ? 9 : 0); };
        const ord = run.slice().sort((a, b) => cost(b) - cost(a)); use[ord[0]] = false;
      }
    }
    const alive = aliveNow();
    const act = on.filter(i => use[i]), n = act.length, thr = n ? cl(Tw / (n * T0), S.minThr, 1) : .4;
    // смещение тяги двигателей от оси: наклон, при котором тяга проходит через центр масс
    let cx = 0, cz = 0; for (const i of act) { cx += ENG[i][0] / n; cz += ENG[i][1] / n; }
    const Tt = n ? act.reduce((a, i) => a + E[i].throttle, 0) * T0 : 0, off = Math.hypot(cx, cz), bias = [0, 0];
    if (off > .1 && Tt) { const mm = Math.min(S.rcs * P.rcsBias, off * Tt); bias[0] = cz / off * mm; bias[1] = -cx / off * mm; } // M малых двигателей по X и Z против смещения
    const fx = n && Tt ? (-bias[1] - cx * Tt) / (S.arm * Tt) : 0, fz = n && Tt ? -(-bias[0] + cz * Tt) / (S.arm * Tt) : 0;
    // направление тяги в мире должно совпасть с dir: ось корпуса = dir − боковая часть
    let yd = unit(add(add(dir, X, -fx), Z, -fz));
    if (floor < 0 && hP < 3) { const h = Math.hypot(yd[0], yd[2]), mx = Math.sin(P.tiltEnd); if (h > mx) yd = unit([yd[0] * mx / h, Math.sqrt(1 - mx * mx), yd[2] * mx / h]); } // последние секунды: корпус почти вертикален, снос допустим
    const ax = toBody(B, cross(Y, yd)), sn = len(ax), an = Math.atan2(sn, dot(Y, yd)), k1 = sn > 1e-6 ? an / sn : 0;
    const alpha = Math.max(.1, .6 * (Tt || 3e6) * Math.sin(S.gimbal) * S.arm / I[0]), wd = Math.min(P.wAtt / (2 * P.zAtt) * an, P.wFlip * Math.sqrt(2 * alpha * an));
    const kr = 2 * P.zAtt * P.wAtt, wx = an > 1e-6 ? ax[0] * k1 / an * wd : 0, wz = an > 1e-6 ? ax[2] * k1 / an * wd : 0;
    const M = [I[0] * kr * (wx - w[0]), 0, I[2] * kr * (wz - w[2])];
    const rw = up > .8 ? cl(-rollErr * .8, -.5, .5) : 0; M[1] = I[1] * 2 * (rw - w[1]);
    // отклонение двигателей
    if (n && Tt) {
      const gx = (M[2] - bias[1] - cx * Tt) / (S.arm * Tt), gz = -(M[0] - bias[0] + cz * Tt) / (S.arm * Tt), mr = n > 1 ? cl(M[1], -3e6, 3e6) - cl(M[1], -S.rcs * .5, S.rcs * .5) : 0;
      let rr = 0; for (const i of act) rr += (ENG[i][0] - cx) ** 2 + (ENG[i][1] - cz) ** 2;
      for (const i of act) { const qx = (ENG[i][1] - cz) / (rr || 1) * mr / (Tt / n), qz = -(ENG[i][0] - cx) / (rr || 1) * mr / (Tt / n); eng[i].gx = Math.asin(cl(gx + qx, -.2588, .2588)); eng[i].gz = Math.asin(cl(gz + qz, -.2588, .2588)); }
    } else for (const i of alive) { eng[i].gz = -cl(M[0] / 5e6, -.26, .26); eng[i].gx = cl(M[2] / 5e6, -.26, .26); }
    let Me = [0, 0, 0]; for (const i of on) { const T = E[i].throttle * T0, a = Math.sin(E[i].gx), c = Math.sin(E[i].gz); Me = add(Me, cross([ENG[i][0], -S.arm, ENG[i][1]], [a * T, Math.sqrt(1 - a * a - c * c) * T, c * T])); }
    out.rcs = [0, 1, 2].map(i => cl((M[i] - Me[i]) / S.rcs, -1, 1));
    for (const i of alive) { eng[i].on = true; eng[i].throttle = thr; }
    // закрылки: помогают перевороту, потом сложены
    if (up < .75) { flapsFor([M[0], 0, 0], out, add(v, wind, -1), p[1], B); if (M[0] > 0) { out.flaps[2] = out.flaps[3] = 0; } } else out.flaps = [0, 0, 0, 0];
    out.closeArms = closing; out.phase = phase; out.dbg = { e, hP, vr, ay, floor, Tw, n, dist: dist.slice(), an, rollErr, okLow, committed };
    return out;
  };

  // раскладка моментов по закрылкам: M = B·f, минимальное отклонение от базового положения
  function flapsFor(M, out, va, y, B) {
    const vz = dot(va, B[2]), q = -.5 * rho(y) * Math.abs(vz) * vz; if (Math.abs(q) < 150) { out.rcs = [0, 1, 2].map(i => cl(M[i] / S.rcs, -1, 1)); return; }
    const aq = Math.abs(q), col = S.flaps.map(f => [f.y * f.A * q, -f.x * f.A * q, Math.sign(f.x) * f.y * S.side * f.A * aq]);
    const vx = dot(va, B[0]), s = Math.hypot(vx, vz), body = -.5 * rho(y) * S.bodyCdA * s * S.bodyCp; // момент корпуса: центр давления выше центра масс
    out.rcs[2] = cl(M[2] / S.rcs, -1, 1); const base = [.5, .5, .57, .57];
    const need = [M[0] - body * vz, M[1], M[2] - out.rcs[2] * S.rcs + body * vx].map((x, k) => x - col.reduce((a, c, i) => a + c[k] * base[i], 0));
    const W = [0, 1, 2].map(a => [0, 1, 2].map(b => col.reduce((t, c) => t + c[a] * c[b], 0) + (a === b ? (a === 2 ? P.yawReg : 1e8) : 0))), l = solve3(W, need);
    out.flaps = col.map((c, i) => cl(base[i] + dot(c, l), 0, 1));
    const got = [0, 1, 2].map(k => col.reduce((a, c, i) => a + c[k] * (out.flaps[i] - base[i]), 0));
    out.rcs[0] = cl((need[0] - got[0]) / S.rcs, -1, 1); out.rcs[1] = cl((need[1] - got[1]) / S.rcs, -1, 1);
  }
}
