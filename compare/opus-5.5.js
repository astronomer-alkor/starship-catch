// Автопилот возврата корабля к башне. Получает только показания датчиков (sensors) и отдаёт команды.
// Экспорт: createPilot() → pilot(sensors) → { flaps, engines, rcs, closeArms }
// Константы ниже — это паспорт корабля и башни (то же, что в C из sim.js), сценарий полёта автопилоту неизвестен.
const G = 9.81, THR = 2.75e6, MIN = 0.4, GMAX = 15 * Math.PI / 180, COM = 24, PINY = 19, ARMY = 95, RCS = 0.6e6;
const ENG = [0, 1, 2].map(i => { const a = Math.PI / 2 + i * 2 * Math.PI / 3; return [1.5 * Math.cos(a), 1.5 * Math.sin(a)]; });
const D = Math.PI / 180;
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => scl(a, 1 / (len(a) || 1));
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qrot = (q, v) => { const u = [q[1], q[2], q[3]], t = scl(crs(u, v), 2), c = crs(u, t); return [v[0] + q[0] * t[0] + c[0], v[1] + q[0] * t[1] + c[1], v[2] + q[0] * t[2] + c[2]]; };
const qinv = q => [q[0], -q[1], -q[2], -q[3]];
// кватернион из столбцов матрицы поворота (оси тела в мире)
function qFromAxes(X, Y, Z) {
  const m00 = X[0], m11 = Y[1], m22 = Z[2], tr = m00 + m11 + m22; let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (Y[2] - Z[1]) / s; y = (Z[0] - X[2]) / s; z = (X[1] - Y[0]) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (Y[2] - Z[1]) / s; x = s / 4; y = (Y[0] + X[1]) / s; z = (Z[0] + X[2]) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (Z[0] - X[2]) / s; x = (Y[0] + X[1]) / s; y = s / 4; z = (Z[1] + Y[2]) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (X[1] - Y[0]) / s; x = (Z[0] + X[2]) / s; y = (Z[1] + Y[2]) / s; z = s / 4; }
  return [w, x, y, z];
}
// ошибка ориентации в осях тела (рад): поворот от текущей к желаемой
function attErr(q, qd) { let e = qmul(qinv(q), qd); if (e[0] < 0) e = e.map(v => -v); const s = Math.hypot(e[1], e[2], e[3]); if (s < 1e-9) return [0, 0, 0]; const ang = 2 * Math.atan2(s, e[0]); return [e[1] / s * ang, e[2] / s * ang, e[3] / s * ang]; }

function qFromTo(a, b) { const c = crs(a, b), w = 1 + dot(a, b); return nrmq([w, c[0], c[1], c[2]]); }
// куда сместится корабль вдоль носа от зажигания до остановки, м, по скорости вдоль носа в момент зажигания
const KICK = [[-45, -58], [-30, -14], [-15, 45], [0, 109], [15, 193], [30, 296], [45, 411]];
function kickF(v) { const k = KICK; if (v <= k[0][0]) return k[0][1] + (v - k[0][0]) * 3; if (v >= k[6][0]) return k[6][1] + (v - k[6][0]) * 7.7;
  for (let i = 0; i < 6; i++) if (v <= k[i + 1][0]) return k[i][1] + (k[i + 1][1] - k[i][1]) * (v - k[i][0]) / (k[i + 1][0] - k[i][0]); }
const kickSlope = v => (kickF(v + 2) - kickF(v - 2)) / 4;
const nrmq = q => { const n = Math.hypot(...q); return q.map(x => x / n); };
// поправки подвесов (синусы) с наименьшей суммой квадратов, дающие момент M по трём осям тела
function alloc(on, eng, TE, M) {
  const cols = [];
  on.forEach(i => { const T = eng[i].throttle * TE, [rx, rz] = ENG[i]; cols.push([0, T * rz, COM * T], [-COM * T, -T * rx, 0]); });
  const A = [0, 1, 2].map(r => [0, 1, 2].map(c => cols.reduce((acc, k) => acc + k[r] * k[c], 0)));
  const eps = 1e-6 * (A[0][0] + A[1][1] + A[2][2]); for (let k = 0; k < 3; k++) A[k][k] += eps;
  const det = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const inv = [[A[1][1] * A[2][2] - A[1][2] * A[2][1], A[0][2] * A[2][1] - A[0][1] * A[2][2], A[0][1] * A[1][2] - A[0][2] * A[1][1]],
    [A[1][2] * A[2][0] - A[1][0] * A[2][2], A[0][0] * A[2][2] - A[0][2] * A[2][0], A[0][2] * A[1][0] - A[0][0] * A[1][2]],
    [A[1][0] * A[2][1] - A[1][1] * A[2][0], A[0][1] * A[2][0] - A[0][0] * A[2][1], A[0][0] * A[1][1] - A[0][1] * A[1][0]]].map(r => r.map(x => x / det));
  const y = [0, 1, 2].map(r => inv[r][0] * M[0] + inv[r][1] * M[1] + inv[r][2] * M[2]);
  return cols.map(k => k[0] * y[0] + k[1] * y[1] + k[2] * y[2]);
}
function createCore(opt = {}, H) {
  const P = Object.assign({
    xT: 3, zT: 0,              // куда ставить центр масс (упоры окажутся в пределах ±1.2 м от него)
    aRef: 6.0,                 // торможение по профилю, м/с²
    aIgn: 7.4, tIgn: 1.6,      // когда зажигать
    kickLat: 2.7, kG: 1.5, aFwd: 3, aLatMax: 0.5, yawCost: 0.3,  // переворот толкает вперёд по носу: заранее стоим впереди и движемся назад
    fallTilt: 30, noseUp: 25, noseDown: 20, aPitch: 0.06, aYaw: 0.035, kAl: 1, kLat: 4, bankMax: 35,
    hoverPins: 99.5, kd: 1, chooseSide: false, kpT: 1.5, noseM: 30, xs0: 3, sideD: 0.05, tTwo: 9.3, kAtt: 1.2, kRate: 2.5, kh: 0.2, kv: 0.5, kvHi: 0.6, tiltMax: 30, tiltLow: 8, offK: 1, cone: 8, coneMax: 110, offR: 0.25, rcsOff: 0.35e6, armTilt: 3.5, tiltCap: 3.3, capPre: false, tiltCapPre: 4, vFin: 1.8, vApp: 2.5, armPins: 102, flipTilt: 40, aK: 0.75, tIgnHi: 3.5, propHi: 25e3, settleMax: 4, rollOk: 1, rateOk: 0.2, lateK: 1.5, lateM: 10, lateV: 8, vLin: 0.5, hurry: { xs0: 5.5, tiltLow: 15, tiltMax: 50, armDz: 1.5 }, hurryRcs: { noHi: true },
  }, opt);
  const S = { phase: opt.phase || 'fall', tIgn: 0, onAt: [null, null, null], shut: [false, false, false], keep: null, iy: 0, ix: 0, armT: null, tOne: null };
  // какой двигатель оставить последним: не заклинивший, лучше двигатель 0
  const kOne = (on, jammed) => { const free = on.filter(i => i !== jammed); return free.includes(0) ? 0 : free.length > 1 ? free.reduce((a, b) => S.onAt[a] < S.onAt[b] ? a : b) : free[0] ?? on[0]; };
  // у одного двигателя без малых двигателей крен меняется вместе с поворотами: не меняется только эта величина
  const rollInv = (v, k) => { const [rx, rz] = ENG[k]; return Math.abs(v[1] - 0.651 * (rz * v[2] + rx * v[0])); };
  const pilot = function (s) {
    // утечка: топливо уходит само, садимся быстрее (больше наклон для горизонтали, меньше запас от башни, раньше руки)
    if (H.leak && !S.hurry) { S.hurry = true; Object.assign(P, P.hurry); }
    // без малых двигателей зажигаем по обычному графику: раннее зажигание оставляет корабль высоко, а на одном двигателе крен уходит
    if (H.rcsFail && !S.hurryR) { S.hurryR = true; Object.assign(P, P.hurryRcs); }
    const TE = THR * H.kE;
    const m = s.mass, X = qrot(s.q, [1, 0, 0]), Y = qrot(s.q, [0, 1, 0]), Z = qrot(s.q, [0, 0, 1]), w = s.omega;
    const p = s.pos, v = s.vel, I = [m * 250, m * 16, m * 250];
    const pins = [p[0] + Y[0] * PINY, p[1] + Y[1] * PINY, p[2] + Y[2] * PINY];
    s.engines.forEach((e, i) => { if (e.state === 'on' && S.onAt[i] == null) S.onAt[i] = s.t; });
    const cmd = { flaps: [.5, .5, .57, .57], engines: [0, 1, 2].map(i => ({ on: false, throttle: MIN, gx: 0, gz: 0 })), rcs: [0, 0, 0], closeArms: S.arms || false };
    const yT = P.hoverPins - PINY;                 // высота центра масс при зависании
    if (S.phase === 'fall') {
      const h = p[1] - yT, vy = v[1];
      // Горизонтальное наведение брюхом вниз. Сила корпуса идёт поперёк оси: опущенный нос тянет вперёд по носу,
      // поднятый назад. Крен даёт слабую боковую силу (только от закрылков), поэтому вбок помогаем ещё и курсом.
      // Прогноз: где корабль остановится по горизонтали, если до зажигания лететь как сейчас, а дальше переворот
      // (толкает вперёд по носу) и торможение двигателями. Таблица KICK снята на этом же симуляторе без ветра.
      // при запасе топлива зажигаем раньше: тогда хватит высоты, даже если запустится только один двигатель
      const tIg = s.prop > P.propHi && !H.leak && !P.noHi ? P.tIgnHi : P.tIgn;
      const hIgn = vy * vy / (2 * P.aIgn) + Math.abs(vy) * tIg;
      const tgo = Math.max(2, (h - hIgn) / Math.max(30, -vy));
      const nH = nrm([Y[0], 0, Y[2]]), lat = [-nH[2], 0, nH[0]];
      const vf = v[0] * nH[0] + v[2] * nH[2], vl = v[0] * lat[0] + v[2] * lat[2];
      const stopF = kickF(vf), stopL = P.kickLat * vl;
      const Px = p[0] + v[0] * tgo + nH[0] * stopF + lat[0] * stopL, Pz = p[2] + v[2] * tgo + nH[2] * stopF + lat[2] * stopL;
      const E = [P.xT - Px, 0, P.zT - Pz];
      const Ef = E[0] * nH[0] + E[2] * nH[2], El = E[0] * lat[0] + E[2] * lat[2];
      const aAl = P.kG * Ef / (0.5 * tgo * tgo + kickSlope(vf) * tgo), aLat = P.kG * El / (0.5 * tgo * tgo + P.kickLat * tgo);
      // курс: раз в полсекунды перебираем курсы и берём тот, при котором остаток промаха лучше всего исправляется
      // тангажом (вдоль носа) и креном (вбок), с платой за поворот
      if (!S.head) S.head = nH;
      if (tgo > 4 && (S.nHead = (S.nHead || 0) + 1) % 25 === 1) {
        const capF = P.aFwd * (0.5 * tgo * tgo + 5 * tgo), capL = P.aLatMax * (0.5 * tgo * tgo + P.kickLat * tgo);
        const cost = n => { const l = [-n[2], 0, n[0]], f = v[0] * n[0] + v[2] * n[2], vl2 = v[0] * l[0] + v[2] * l[2], sf = kickF(f), sl = P.kickLat * vl2;
          const ex = P.xT - (p[0] + v[0] * tgo + n[0] * sf + l[0] * sl), ez = P.zT - (p[2] + v[2] * tgo + n[2] * sf + l[2] * sl);
          const ang = Math.acos(cl(dot(n, nH), -1, 1));
          return Math.abs(ex * n[0] + ez * n[2]) / capF + Math.abs(ex * l[0] + ez * l[2]) / capL + P.yawCost * ang * ang; };
        let best = S.head, bc = cost(S.head) * 0.9;
        for (let k = 0; k < 36; k++) { const a = k * Math.PI / 18, n = [Math.cos(a), 0, Math.sin(a)], c = cost(n); if (c < bc) { bc = c; best = n; } }
        S.head = best;
      }
      const ax = aAl * nH[0] + aLat * lat[0], az = aAl * nH[2] + aLat * lat[2];
      const tb = cl(aLat * P.kLat / G, -Math.tan(P.bankMax * D), Math.tan(P.bankMax * D));
      const tp = cl(aAl * P.kAl / G, -Math.tan(P.noseUp * D), Math.tan(P.noseDown * D));
      let Zd = nrm([nH[0] * tp + lat[0] * tb, 1, nH[2] * tp + lat[2] * tb]);
      let Yd = nrm(sub(S.head, scl(Zd, dot(S.head, Zd))));
      let Xd = crs(Yd, Zd);
      if (P.fixAtt) { const f = P.fixAtt, n = [-Math.cos(f.yaw), 0, Math.sin(f.yaw)], l = [-n[2], 0, n[0]];
        const Z0 = nrm([n[0] * Math.tan(f.pitch) + l[0] * Math.tan(f.bank), 1, n[2] * Math.tan(f.pitch) + l[2] * Math.tan(f.bank)]);
        Yd = nrm(sub(n, scl(Z0, dot(n, Z0)))); Xd = crs(Yd, Z0); Zd.splice(0, 3, ...Z0); }
      S.dbg = { tgo, ax, az, head: S.head, E: [Ef, El] };
      const e = attErr(s.q, qFromAxes(Xd, Yd, Zd));
      S.ix = cl(S.ix + e[0] * 0.02, -0.3, 0.3);
      const am = [P.aPitch, 0.2, P.aYaw], kk = [0.6, 2.5, 0.5];
      const M = [0, 1, 2].map(i => { const r = Math.abs(e[i]), wd = Math.sign(e[i]) * Math.min(Math.sqrt(2 * am[i] * r), kk[i] * r, 0.25); return I[i] * 2 * kk[i] * (wd - w[i]); });
      M[0] += I[0] * 0.15 * S.ix;
      const rho = 1.225 * Math.exp(-p[1] / 8500), vb = [dot(v, X), dot(v, Y), dot(v, Z)], q = Math.max(500, 0.5 * rho * vb[2] * vb[2]);
      const u = M[0] / q, rz = H.rcsFail ? 0 : cl(M[2] / RCS, -1, 1), mz = (M[2] - rz * RCS) / q;
      let F = .5 + u / 2000, R = .57 - u / 3420, dF = mz / 471.7, dR = -mz / 909.6;
      // малые двигатели не работают: крен тоже закрылками (правые против левых, спереди и сзади так, чтобы не было рыскания)
      // курс закрылками без упора в пределы: при упоре теряется соотношение перед/зад и появляется крен, который нечем гасить
      if (H.rcsFail) { const a = cl(-M[1] / (745 * q), -0.3, 0.3), aF = a, aR = 0.585 * a;
        F = cl(F, Math.abs(aF), 1 - Math.abs(aF)); R = cl(R, Math.abs(aR), 1 - Math.abs(aR));
        const room = (b, d, y) => { let k = 1; for (const sg of [1, -1]) { const v0 = b + sg * d, dv = sg * y; if (v0 < 0 || v0 > 1) return 0; if (dv > 0 && v0 + dv > 1) k = Math.min(k, (1 - v0) / dv); if (dv < 0 && v0 + dv < 0) k = Math.min(k, -v0 / dv); } return k; };
        const k = Math.min(room(F, aF, dF), room(R, aR, dR)); dF = aF + k * dF; dR = aR + k * dR; }
      cmd.flaps = [F + dF, F - dF, R + dR, R - dR].map(f => cl(f, 0, 1));
      cmd.rcs = [cl((M[0] - u * q) / RCS, -1, 1), cl(M[1] / RCS, -1, 1), rz];
      if (h <= hIgn) { S.phase = 'flip'; S.tIgn = s.t; }
      else return cmd;
    }
    // ---- двигатели ----
    const alive = [0, 1, 2].filter(i => s.engines[i].state === 'on' || s.engines[i].state === 'starting');
    const on = [0, 1, 2].filter(i => s.engines[i].state === 'on');
    const tilt = Math.acos(cl(Y[1], -1, 1)) / D;
    // 3 → 2 после переворота, 2 → 1 когда каждый оставшийся отработал больше 9.3 с (отказ «гаснет» к этому времени уже случился бы)
    if (S.phase === 'flip' && tilt < 12 && (on.length >= 2 || on.length === 1 && alive.length === 1)) S.phase = 'brake';
    // оставляем двигатель 0: он стоит на оси X тела, и наклон корпуса от несоосной тяги уходит вдоль x, а не к рукам
    const jammed = on.find(i => H.jam[i] != null);
    if (S.phase !== 'flip' && on.length === 3) S.shut[jammed ?? (S.onAt[1] > S.onAt[2] ? 1 : 2)] = true;
    // на один двигатель переходим, только если его хватит, чтобы остановиться над точкой зависания
    const aOne = TE * 0.9 / m - G, needOne = v[1] < 0 ? v[1] * v[1] / (2 * Math.max(1, p[1] - yT - 10)) : 0;
    if (on.length === 2 && S.phase !== 'flip' && on.every(i => s.t - S.onAt[i] > P.tTwo) && S.tOne == null && (aOne > 1.5 * needOne + 0.5 || jammed != null && H.jam[jammed] > 0.7)
      // без малых двигателей у одного двигателя крен связан с поворотом: уходим на один, только когда крен выставлен и вращения нет
      && (!H.rcsFail || (p[1] - yT < P.lateK * v[1] * v[1] / (2 * Math.max(1, 2 * MIN * TE / m - G)) + P.lateM || v[1] > -P.lateV) && (S.tSettle = S.tSettle ?? s.t) && (s.t - S.tSettle > P.settleMax || S.eLast && rollInv(S.eLast, kOne(on, jammed)) < P.rollOk * D && rollInv(w, kOne(on, jammed)) < P.rateOk * D))) {
      S.tOne = s.t; const k = on.find(i => i !== kOne(on, jammed)); S.shut[k] = true;
    }
    // двигатель с заклинившим подвесом не запускаем вовсе
    const want = [0, 1, 2].map(i => !S.shut[i] && !H.gStuck[i] && s.engines[i].state !== 'dead' && s.engines[i].state !== 'spent');
    // ---- наведение ----
    // тяга идёт через центр масс, а не вдоль оси: при одном-двух двигателях корпус наклонён относительно тяги
    let bT = [0, 0, 0];
    (on.length ? on : alive).forEach(i => { const [rx, rz] = ENG[i]; bT = [bT[0] - rx, bT[1] + COM, bT[2] - rz]; });
    const TnA = on.reduce((acc, i) => acc + s.engines[i].throttle * TE, 0);
    const offT = on.length === 1 && S.phase !== 'flip' && !H.rcsFail ? 1 - Math.min(P.offR, P.rcsOff / Math.max(1, TnA * 1.5)) : 1;
    S.offE = S.offE == null ? offT : S.offE + (offT - S.offE) * 0.02;
    const offE = S.offE * P.offK;
    bT = nrm(bT.map((v, k) => k === 1 ? v : v * offE));
    // смена числа двигателей меняет этот сдвиг: переходим плавно
    if (!S.bT) S.bT = bT; else S.bT = nrm(add3(S.bT, scl(sub(bT, S.bT), 0.02)));
    bT = S.bT;
    const Tdir = qrot(s.q, bT);
    // наблюдатель внешней силы (ветер и сопротивление): сравниваем измеренную скорость с той, что дала бы одна тяга
    let Fb = [0, 0, 0];
    on.forEach(i => { const en = s.engines[i], T = en.throttle * TE, sx = Math.sin(en.gx), sz = Math.sin(en.gz); Fb = add3(Fb, scl([sx, Math.sqrt(Math.max(0, 1 - sx * sx - sz * sz)), sz], T)); });
    const aF = scl(qrot(s.q, Fb), 1 / m); aF[1] -= G;
    if (!S.vh) { S.vh = v.slice(); S.d = [0, 0, 0]; S.tO = s.t; }
    { const dt = s.t - S.tO, wo = 0.8; S.tO = s.t;
      for (let k = 0; k < 3; k++) { const r = v[k] - S.vh[k]; S.vh[k] += (aF[k] + S.d[k] + 2 * wo * r) * dt; S.d[k] += wo * wo * r * dt; } }
    const dH = [cl(S.d[0], -1.5, 1.5), 0, cl(S.d[2], -1.5, 1.5)];
    // точка, которую ставим над целью: упоры при вертикальной тяге (сдвиг корпуса от несоосной тяги учтён)
    const cp = [p[0] + PINY * (Y[0] - Tdir[0]), 0, p[2] + PINY * (Y[2] - Tdir[2])];
    const nOn = Math.max(1, on.length || alive.length);
    const aTmin = nOn * MIN * TE / m, aTmax = nOn * TE / m;
    const dx = P.xT - cp[0], dz = P.zT - cp[2];
    // конус: чем дальше от точки сбоку, тем выше нижняя граница (к башне и вбок строже, чем от башни)
    const hErr = Math.hypot(dx > 0 ? dx * 1.5 : dx * 0.6, dz);
    let yGoal = yT + Math.min(P.coneMax, P.cone * Math.max(0, hErr - 1.5));
    // над башней не снижаемся: если корпус (с учётом наклона и скорости к башне) заходит за x≈-2, держим срез юбки выше верха башни
    const noseY = p[1] + (52 - COM) * Y[1], xs = Math.min(cp[0], p[0] - COM * Y[0], noseY < 146 + P.noseM ? p[0] + (52 - COM) * Y[0] : 1e9) + Math.min(0, v[0]) * P.kpT;
    const kT = cl((P.xT - P.xs0 - xs) / 4, 0, 1);
    if (S.phase !== 'catch' || xs < P.xT - P.xs0 - 4) yGoal = Math.max(yGoal, yT + kT * (146 + COM + 6 - yT));
    if (S.phase === 'catch') yGoal = Math.max(S.armsClosed ? ARMY - PINY - 3 : yT, yGoal * (S.armsClosed ? 0 : 1));
    const dy = p[1] - yGoal;
    // торможение по профилю не круче, чем позволяют оставшиеся двигатели
    const a = Math.min(P.aRef, Math.max(1, P.aK * (aTmax * 0.92 - G)));
    const vs = Math.sqrt(2 * a * Math.max(dy, 0)), vl = P.vLin * dy + 0.8;
    let vRef = dy > 0 ? -Math.min(vs, vl) : -0.6 * dy;
    if (S.phase === 'catch') vRef = S.armsClosed ? -P.vFin : S.arms ? -cl((pins[1] - 95.6) / (3 * (1 - s.arm) + 0.2), 0, P.vFin) : cl(-0.5 * (pins[1] - (P.hoverPins - 1.5)), -P.vApp, 0.6);
    let ff = 0; if (S.phase !== 'catch' && dy > 0 && vs < vl) ff = a * cl(-v[1] / Math.max(1, -vRef), 0, 1.5);
    const ay = 1.6 * (vRef - v[1]) + ff;
    const vmax = 20, kh = P.kh;
    let vxr = kh * dx, vzr = kh * dz;
    const vh = Math.hypot(vxr, vzr); if (vh > vmax) { vxr *= vmax / vh; vzr *= vmax / vh; }
    const kv = P.kv + (P.kvHi - P.kv) * cl((p[1] - 200) / 150, 0, 1);
    const ffd = P.kd * cl((s.t - S.tIgn - 4) / 3, 0, 1);
    let ax = kv * (vxr - v[0]) - ffd * dH[0], az = kv * (vzr - v[2]) - ffd * dH[2];
    if (P.noHoriz) { ax = -kv * v[0]; az = -kv * v[2]; }
    // нужная тяга: вертикаль по профилю, горизонталь сколько разрешает наклон
    const tmax = (S.phase === 'flip' ? P.flipTilt : P.tiltLow + (P.tiltMax - P.tiltLow) * cl((p[1] - 250) / 200, 0, 1)) * D;
    let Av = cl(ay + G, aTmin * Math.cos(tmax), aTmax * 0.92);
    let ah = Math.hypot(ax, az); const ahMax = Math.min(Av * Math.tan(tmax), aTmax * Math.sin(tmax));
    if (ah > ahMax) { ax *= ahMax / ah; az *= ahMax / ah; ah = ahMax; }
    // при ловле главное — наклон корпуса (≤5°): горизонталь ограничиваем так, чтобы корпус (тяга плюс сдвиг) стоял ровно
    if (S.phase === 'catch' && (S.arms || P.capPre)) {
      const r = Math.tan((S.arms ? P.tiltCap : P.tiltCapPre) * D), ox = Y[0] / Y[1] - Tdir[0] / Tdir[1], oz = Y[2] / Y[1] - Tdir[2] / Tdir[1];
      let tx = ax / Av + ox, tz = az / Av + oz; const tn = Math.hypot(tx, tz);
      if (tn > r) { tx *= r / tn; tz *= r / tn; ax = (tx - ox) * Av; az = (tz - oz) * Av; ah = Math.hypot(ax, az); }
    }
    let aT = Math.hypot(ah, Av);
    if (aT < aTmin) { aT = aTmin; Av = Math.sqrt(aT * aT - ah * ah); }   // меньше нельзя: лишнее уходит вверх
    const A = [ax, Av, az];
    S.dbg = { ph: S.phase, dx, dz, yGoal, vRef, ax, az, Av, dH, kT, xs };
    let Yd = nrm(A);
    // какой стороной стоять: наклон от несоосной тяги (вдоль Z_b) пусть будет против наклона от ветра
    if (S.sx == null) S.sx = X[2] >= 0 ? 1 : -1;
    if (P.chooseSide && S.phase !== 'flip' && !S.arms && s.t - S.tIgn > 6 && Math.abs(dH[0]) > P.sideD && on.length >= 1) {
      const want = dH[0] > 0 ? -1 : 1; if (want !== S.sx && (S.nSide = (S.nSide || 0) + 1) > 50) { S.sx = want; S.nSide = 0; } else if (want === S.sx) S.nSide = 0;
    }
    const sx = S.sx;
    let Xd = nrm(sub([0, 0, sx], scl(Yd, Yd[2] * sx)));
    if (H.rcsFail && on.length === 1 && S.phase !== 'flip') Xd = nrm(sub(X, scl(Yd, dot(X, Yd))));   // крен всё равно не управляется
    if (S.phase === 'flip' && tilt > 30) {
      // переворот: крутимся вокруг своей оси X, не трогая её
      Xd = nrm(sub(X, scl(Yd, dot(X, Yd))));
    }
    const Zd = crs(Xd, Yd);
    const qOff = qFromTo([0, 1, 0], bT);
    const e = attErr(s.q, qmul(qFromAxes(Xd, Yd, Zd), qinv(qOff))); S.eLast = e;
    // тяга по фактическому направлению
    const Tn = on.reduce((acc, i) => acc + s.engines[i].throttle * TE, 0);
    // заклинивший дроссель даёт свою тягу, остальные добирают
    const jamT = on.reduce((acc, i) => acc + (H.jam[i] != null ? H.jam[i] * TE : 0), 0), nFree = Math.max(1, on.filter(i => H.jam[i] == null).length || nOn);
    const thr = jamT > 0 && on.length > 1 ? cl((m * Math.max(0, aT * dot(nrm(A), Tdir)) - jamT) / (nFree * TE), MIN, 1) : cl(m * Math.max(0, aT * dot(nrm(A), Tdir)) / (nOn * TE), MIN, 1);
    // момент: желаемая угловая скорость из ошибки
    const alpha = Math.max(0.05, 24 * Math.max(Tn, nOn * MIN * TE) * Math.sin(GMAX - 4 * D) / I[0]);
    const wd = e.map((ei, i) => { if (i === 1) return cl(1.2 * ei, -0.3, 0.3); const am = alpha * 0.5; const r = Math.abs(ei); return Math.sign(ei) * Math.min(Math.sqrt(2 * am * r), P.kAtt * r, 0.8); });
    const M = [0, 1, 2].map(i => I[i] * (i === 1 ? 2.0 : P.kRate) * (wd[i] - w[i]));
    // без малых двигателей перед переходом на один двигатель выставляем не сам крен, а то, что от него останется
    if (H.rcsFail && on.length === 2 && S.phase === 'brake') {
      const [rx, rz] = ENG[kOne(on, jammed)], a = 0.651 * rz, b = 0.651 * rx;
      const ez = e[1] - a * e[2] - b * e[0], wz = w[1] - a * w[2] - b * w[0];
      M[1] = I[1] * 2.0 * (cl(1.2 * ez, -0.3, 0.3) - wz) + a * M[2] * I[1] / I[2] + b * M[0] * I[1] / I[0];
    }
    const Tg = Math.max(Tn, 1e5), sm = Math.sin(GMAX - 4 * D);
    const sgz = Tn > 1e5 ? cl(-M[0] / (24 * Tg), -sm, sm) : -sm * Math.sign(M[0]) * Math.min(1, Math.abs(M[0]) / 1e6);
    const sgx = Tn > 1e5 ? cl(M[2] / (24 * Tg), -sm, sm) : sm * Math.sign(M[2]) * Math.min(1, Math.abs(M[2]) / 1e6);
    // наведённый момент по крену от несимметричной тяги (по фактическим углам подвеса)
    let My = 0, Mxg = 0, Mzg = 0;
    on.forEach(i => { const en = s.engines[i], T = en.throttle * TE, [rx, rz] = ENG[i], sx = Math.sin(en.gx), sz = Math.sin(en.gz), cy = Math.sqrt(Math.max(0, 1 - sx * sx - sz * sz));
      Mxg += T * (-COM * sz - rz * cy); My += T * (rz * sx - rx * sz); Mzg += T * (rx * cy + COM * sx); });
    cmd.rcs = [cl((M[0] - Mxg) / RCS, -1, 1), cl((M[1] - My) / RCS, -1, 1), cl((M[2] - Mzg) / RCS, -1, 1)];
    cmd.engines = [0, 1, 2].map(i => { const [rx, rz] = ENG[i], r = Math.hypot(rx, COM, rz);
      return { on: want[i], throttle: thr, gx: Math.asin(cl(sgx - offE * rx / r, -1, 1)), gz: Math.asin(cl(sgz - offE * rz / r, -1, 1)) }; });
    // без малых двигателей весь момент, и крен тоже, дают подвесы: раскладываем его по двум-трём двигателям
    if (H.rcsFail && on.length >= 2 && Tn > 1e5) {
      // крен добавляем с таким множителем, чтобы подвесы не упёрлись в ограничение и не испортили тангаж и рыскание
      const d1 = alloc(on, s.engines, TE, [M[0], 0, M[2]]), d2 = alloc(on, s.engines, TE, [0, M[1], 0]), lim = Math.sin(GMAX - 0.5 * D);
      const base = on.flatMap(i => { const [rx, rz] = ENG[i], r = Math.hypot(rx, COM, rz); return [-offE * rx / r, -offE * rz / r]; });
      let kr = 1; base.forEach((b0, j) => { const u = b0 + d1[j]; if (Math.abs(u) >= lim) kr = 0; else if (Math.abs(u + kr * d2[j]) > lim) kr = Math.min(kr, (Math.sign(d2[j]) * lim - u) / d2[j]); });
      kr = cl(kr, 0, 1);
      on.forEach((i, j) => { cmd.engines[i].gx = Math.asin(cl(base[2 * j] + d1[2 * j] + kr * d2[2 * j], -lim, lim)); cmd.engines[i].gz = Math.asin(cl(base[2 * j + 1] + d1[2 * j + 1] + kr * d2[2 * j + 1], -lim, lim)); });
      cmd.rcs = [0, 0, 0];
    }
    // закрылки: при перевороте передние помогают поднять нос, потом убраны
    cmd.flaps = S.phase === 'flip' && tilt > 30 ? [1, 1, 0, 0] : [0, 0, 0, 0];
    // ---- ловля ----
    if (S.phase === 'brake' && on.length === 1 && Math.abs(p[1] - yT) < 12 && hErr < 3 && Math.abs(v[1]) < 4) S.phase = 'catch';
    if (S.phase === 'catch') {
      const vhp = Math.hypot(v[0], v[2]);
      if (!S.arms && pins[1] < P.armPins && Math.abs(dz) < (P.armDz ?? 1.0) && Math.abs(dx) < 2.5 && vhp < 0.8 && tilt < P.armTilt) S.arms = true;
      if (S.arms && s.arm > 0.985) S.armsClosed = true;
      cmd.closeArms = !!S.arms;
    }
    return cmd;
  };
  Object.defineProperty(pilot, 'phase', { get: () => S.phase }); Object.defineProperty(pilot, 'dbg', { get: () => S.dbg });
  return pilot;
}

// ================= Неисправности =================
// Автопилот сам ищет неисправности по датчикам: сравнивает показания с тем, что должна была дать его же команда,
// и с моделью корабля (паспорт ниже, ветер неизвестен: его заменяет поправка, выученная по прошлым показаниям).
const ISP = 330, CL = 52, CR = 4.5, BODYCD = 0.5, AXCDA = 50, FLAPRATE = 1.5, FLAPSIDE = 0.25, THRRATE = 0.8, GRATE = 30 * D;
const FLAPS = [{ x: 7, y: 20, A: 25 }, { x: -7, y: 20, A: 25 }, { x: 7.5, y: -19, A: 45 }, { x: -7.5, y: -19, A: 45 }];
const DT = 1 / 200, DTC = 4 / 200;
const ENGA = [0, 1, 2].map(i => Math.PI / 2 + i * 2 * Math.PI / 3);
const copyState = s => ({ t: s.t, pos: s.pos.slice(), vel: s.vel.slice(), q: s.q.slice(), w: s.omega ? s.omega.slice() : s.w.slice(), prop: s.prop, arm: s.arm,
  flap: (s.flaps || s.flap).slice(), eng: (s.engines || s.eng).map(e => ({ st: e.state || e.st, thr: e.throttle ?? e.thr, gx: e.gx, gz: e.gz, ts: e.ts ?? 0 })) });
// один шаг модели корабля (как в симуляторе, но без ветра и шума)
function mstep(st, c, H) {
  st.t += DT;
  for (let i = 0; i < 4; i++) { const d = cl(c.flaps?.[i] ?? .5, 0, 1) - st.flap[i]; st.flap[i] += cl(d, -FLAPRATE * DT, FLAPRATE * DT); if (H.flapDead[i]) st.flap[i] = 0; }
  st.prop = Math.max(0, st.prop - H.leak * DT);
  st.arm = cl(st.arm + (c.closeArms ? 1 : -1) * DT / H.armT, 0, 1);
  let F = [0, 0, 0], M = [0, 0, 0];
  st.eng.forEach((e, i) => {
    const k = c.engines?.[i] || {};
    if (e.st === 'off' && k.on) { e.st = 'starting'; e.ts = st.t; }
    if (e.st === 'starting' && st.t - e.ts > 0.75) { e.st = 'on'; e.thr = MIN; }
    if (e.st === 'on' && !k.on) e.st = 'spent';
    if (st.prop <= 0 && e.st === 'on') e.st = 'dead';
    if (e.st === 'on') e.thr += cl(cl(k.throttle ?? MIN, MIN, 1) - e.thr, -THRRATE * DT, THRRATE * DT); else e.thr = 0;
    if (H.jam[i] != null && e.st === 'on') e.thr = H.jam[i];
    for (const a of ['gx', 'gz']) e[a] += cl(cl(k[a] || 0, -GMAX, GMAX) - e[a], -GRATE * DT, GRATE * DT);
    if (H.gStuck[i]) { e.gx = H.gStuck[i][0]; e.gz = H.gStuck[i][1]; }
    if (!e.thr) return;
    const T = e.thr * THR * H.kE, dd = [Math.sin(e.gx), 0, Math.sin(e.gz)]; dd[1] = Math.sqrt(Math.max(0, 1 - dd[0] ** 2 - dd[2] ** 2));
    const f = scl(dd, T), r = [1.5 * Math.cos(ENGA[i]), -COM, 1.5 * Math.sin(ENGA[i])];
    F = add3(F, f); M = add3(M, crs(r, f)); st.prop = Math.max(0, st.prop - T / (ISP * G) * DT);
  });
  const rho = 1.225 * Math.exp(-st.pos[1] / 8500), va = qrot(qinv(st.q), st.vel);
  for (let i = 0; i < 8; i++) {
    const y = (i + .5) / 8 * CL - COM, vl = add3(va, crs(st.w, [0, y, 0])), sp = Math.hypot(vl[0], vl[2]), k = -.5 * rho * BODYCD * 2 * CR * CL / 8 * sp;
    const f = [k * vl[0], 0, k * vl[2]]; F = add3(F, f); M = add3(M, crs([0, y, 0], f));
  }
  F[1] -= .5 * rho * AXCDA * Math.abs(va[1]) * va[1];
  FLAPS.forEach((p, i) => { const r = [p.x, p.y, 0], vl = add3(va, crs(st.w, r)), k = -.5 * rho * p.A * st.flap[i] * Math.abs(vl[2]) * vl[2];
    const f = [-Math.sign(p.x) * FLAPSIDE * Math.abs(k), 0, k]; F = add3(F, f); M = add3(M, crs(r, f)); });
  for (let i = 0; i < 3; i++) M[i] += cl(c.rcs?.[i] || 0, -1, 1) * RCS * H.rcsK;
  const m = 120e3 + st.prop, I = [m * 250, m * 16, m * 250], Iw = st.w.map((x, i) => x * I[i]), gy = crs(st.w, Iw);
  st.w = st.w.map((x, i) => x + ((M[i] - gy[i]) / I[i] + (H.bw ? H.bw[i] : 0)) * DT);
  const a = scl(qrot(st.q, F), 1 / m); a[1] -= G; if (H.ba) for (let i = 0; i < 3; i++) a[i] += H.ba[i];
  st.vel = add3(st.vel, scl(a, DT)); st.pos = add3(st.pos, scl(st.vel, DT));
  st.q = nrmq(st.q.map((v, i) => v + .5 * DT * qmul(st.q, [0, ...st.w])[i]));
  return st;
}
const toSensors = st => ({ t: st.t, pos: st.pos.slice(), vel: st.vel.slice(), q: st.q.slice(), omega: st.w.slice(), prop: st.prop, mass: 120e3 + st.prop, arm: st.arm,
  flaps: st.flap.slice(), engines: st.eng.map(e => ({ state: e.st, throttle: e.thr, gx: e.gx, gz: e.gz, ts: e.ts })) });

export function createPilot(opt = {}) {
  // H: что известно о неисправностях (заполняется по датчикам)
  const H = { kE: 1, leak: 0, armT: 3, rcsK: 1, flapDead: [false, false, false, false], gStuck: [null, null, null], jam: [null, null, null],
    nav: false, blind: false, rcsFail: false, weak: false, oneLeft: false, ba: null, bw: null, log: [] };
  const core = createCore(opt, H);
  const E = { lastT: null, clock: 0, pred: null, est: null, cmd: null, real: null, ba: [0, 0, 0], bw: [0, 0, 0], posE: null, bad: 0, wasReal: false,
    probe: [0, 0], rcsN: 0, rcsD: 0, jamN: [0, 0, 0], flapN: [0, 0, 0, 0], frozenN: 0, flowK: [], armSeen: false };
  const note = (k, t) => { if (!H.log.some(l => l.k === k)) H.log.push({ k, t }); };
  const pilot = function (s) {
    const real = E.lastT === null || s.t !== E.lastT;
    let est;
    if (real) {
      E.lastT = s.t; E.clock = s.t;
      const st = copyState(s);
      // ---- навигация: положение по скорости, скачки отбрасываем ----
      if (!E.posE) E.posE = s.pos.slice();
      else {
        const v0 = E.est ? E.est.vel : s.vel, dtp = E.est ? s.t - E.est.t : 0;
        const pp = E.est ? E.est.pos.map((x, i) => x + (v0[i] + s.vel[i]) / 2 * dtp) : s.pos;
        if (!E.wasReal && !H.nav) E.posE = s.pos.slice();
        else {
          const inn = sub(s.pos, pp), d = len(inn);
          if (d < 2) { E.posE = add3(pp, scl(inn, 0.1)); E.bad = 0; }
          else { E.posE = pp; E.bad++; if (d > 6 && E.wasReal) { H.nav = true; note('nav', s.t); } if (E.bad > 75) { E.posE = s.pos.slice(); E.bad = 0; } }
        }
      }
      st.pos = E.posE.slice();
      // ---- сравнение с прогнозом на прошлом шаге ----
      if (E.pred && E.wasReal && E.cmd) {
        const p = E.pred, c = E.cmd, a = 0.05;
        const rv = sub(s.vel, p.vel).map(x => x / DTC), rw = sub(s.omega, p.w).map(x => x / DTC);
        for (let i = 0; i < 3; i++) { E.ba[i] += a * (rv[i] - E.ba[i]); E.bw[i] += a * (rw[i] - E.bw[i]); }
        // малые двигатели: отклик по крену на свою команду (в начале полёта даём короткий пробный импульс)
        if (!H.rcsFail && H.rcsK === 1 && s.t < 3) {
          const u = cl(c.rcs?.[1] || 0, -1, 1) * RCS / (s.mass * 16);
          if (s.t > 0.05) { E.rcsN += (rw[1] - E.bw[1] * 0) * u; E.rcsD += u * u; }
          if (s.t > 0.7 && E.rcsD > 0.2) { const k = 1 + E.rcsN / E.rcsD; if (k < 0.4) { H.rcsFail = true; H.rcsK = 0; note('rcs', s.t); } else H.rcsK = 1; E.rcsDone = true; }
        }
        // закрылки: показания должны идти за командой
        for (let i = 0; i < 4; i++) {
          const pr = E.real.flaps[i], want = cl(c.flaps?.[i] ?? .5, 0, 1), exp = pr + cl(want - pr, -FLAPRATE * DTC, FLAPRATE * DTC);
          if (!H.flapDead[i] && s.flaps[i] === 0 && exp > 0.02) { if (++E.flapN[i] > 2) { H.flapDead[i] = true; note('flap' + i, s.t); } } else E.flapN[i] = 0;
        }
        // двигатели: подвес и дроссель
        s.engines.forEach((e, i) => {
          const pe = E.real.engines[i], k = c.engines?.[i] || {};
          const gw = a => cl(Number.isFinite(k[a]) ? k[a] : 0, -GMAX, GMAX);
          if (!H.gStuck[i] && s.t < 2 && (Math.abs(e.gx - (pe.gx + cl(gw('gx') - pe.gx, -GRATE * DTC, GRATE * DTC))) > 0.3 * D || Math.abs(e.gz - (pe.gz + cl(gw('gz') - pe.gz, -GRATE * DTC, GRATE * DTC))) > 0.3 * D))
            { H.gStuck[i] = [e.gx, e.gz]; note('gimbal' + i, s.t); }
          if (e.state === 'on' && pe.state === 'on' && H.jam[i] == null) {
            const exp = pe.throttle + cl(cl(k.throttle ?? MIN, MIN, 1) - pe.throttle, -THRRATE * DTC, THRRATE * DTC);
            if (Math.abs(e.throttle - exp) > 0.01) { if (++E.jamN[i] >= 2) { H.jam[i] = e.throttle; note('stuck' + i, s.t); } } else E.jamN[i] = 0;
          }
          if (H.jam[i] != null && e.state === 'on') H.jam[i] = e.throttle;
        });
        // топливо: расход сверх двигателей — утечка, меньше расчётного — двигатели недодают тягу
        const same = s.engines.every((e, i) => e.state === E.real.engines[i].state && Math.abs(e.throttle - E.real.engines[i].throttle) <= THRRATE * DTC + 1e-9) && E.jamN.every(n => n === 0);
        if (same) {
          const flow = (E.real.prop - s.prop) / DTC;
          const burn = s.engines.reduce((acc, e, i) => acc + (e.state === 'on' ? (e.throttle + E.real.engines[i].throttle) / 2 * THR / (ISP * G) : 0), 0);
          if (s.prop > 0) {
            if (burn === 0) { if (flow > 20) { H.leak = H.leak ? H.leak + 0.2 * (flow - H.leak) : flow; if (!H.leakT) { H.leakT = s.t; note('leak', s.t); } } }
            else {
              const ex = flow - burn * H.kE - H.leak;
              if (!H.weak && ex > 20) { H.leak += 0.3 * ex; if (!H.leakT) { H.leakT = s.t; note('leak', s.t); } }
              else if (!H.leak && flow < burn * 0.95) { const k = flow / burn; H.kE = H.weak ? H.kE + 0.2 * (k - H.kE) : k; if (!H.weak) { H.weak = true; note('weak', s.t); } }
            }
          }
        }
        // руки башни
        if (c.closeArms && s.arm > E.real.arm && s.arm < 0.99 && E.real.arm > 0) { const r = (s.arm - E.real.arm) / DTC; H.armT = r < 0.25 ? 9 : 3; if (H.armT > 3) note('arm', s.t); }
      }
      if (s.engines.some(e => e.state === 'dead') && s.engines.filter(e => e.state === 'dead').length >= 2 && s.engines.every(e => e.state !== 'spent')) { if (!H.oneLeft) { H.oneLeft = true; note('oneLeft', s.t); } }
      E.wasReal = true; E.real = s; E.frozenN = 0;
      est = st;
    } else {
      // датчики замолчали: летим по своему прогнозу
      if (!H.blind) { H.blind = true; note('blind', s.t); }
      E.wasReal = false; E.frozenN++;
      est = E.pred;
    }
    H.dark = !real;
    const sens = toSensors(est);
    if (s.engines) sens.engines.forEach((e, i) => { if (real) e.state = s.engines[i].state; });
    const cmd = core(sens);
    // пробный импульс по крену в начале полёта: проверяем малые двигатели
    if (s.t < 0.5 && real) { const pr = s.t < 0.1 ? 0 : s.t < 0.3 ? 0.6 : -0.6; cmd.rcs[1] = cl(cmd.rcs[1] + pr, -1, 1); }
    E.cmd = JSON.parse(JSON.stringify(cmd));
    // прогноз на следующий вызов
    const p = copyState(sens); p.eng.forEach((e, i) => { e.ts = est.eng ? est.eng[i].ts ?? 0 : 0; if (real && s.engines[i].state === 'starting' && E.startT?.[i] != null) e.ts = E.startT[i]; });
    E.startT = E.startT || [null, null, null]; s.engines.forEach((e, i) => { if (real && e.state === 'starting' && E.startT[i] == null) E.startT[i] = s.t - 0.01; });
    p.eng.forEach((e, i) => { if (e.st === 'starting' && E.startT[i] != null) e.ts = E.startT[i]; });
    const Hp = Object.assign({}, H, { ba: real ? null : E.ba, bw: real ? null : E.bw });
    if (!real) { Hp.ba = E.ba; Hp.bw = E.bw; }
    for (let k = 0; k < 4; k++) mstep(p, cmd, Hp);
    E.pred = p; E.est = { t: est.t, pos: est.pos.slice(), vel: est.vel.slice() };
    return cmd;
  };
  Object.defineProperty(pilot, 'phase', { get: () => core.phase }); Object.defineProperty(pilot, 'dbg', { get: () => core.dbg });
  Object.defineProperty(pilot, 'faults', { get: () => H.log });
  return pilot;
}
