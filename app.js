// Страница: живой полёт из sim.js с автопилотом pilot.js, камеры, приборы, управление
import { Sim, scenario, C, rng, qrot, qinv, qmul } from './sim.js';
import { createPilot } from './pilot.js';
import { Renderer } from './render.js';
import { FX } from './fx.js';
import { V } from './geo.js';
import { plan, director, onboard, towerCam, freeCam } from './director.js';

const $ = id => document.getElementById(id), cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k, DEG = 180 / Math.PI;
const ru = (x, n = 0) => (Math.abs(x) < .5 * 10 ** -n ? 0 : x).toFixed(n).replace('.', ',').replace('-', '−');
const TAIL = 14, hash = new URLSearchParams(location.hash.slice(1));
const COND = [['any', 'Любые условия'], ['calm', 'Спокойно'], ['wind', 'Ветер'], ['fail', 'Отказ двигателя'], ['fuel', 'Мало топлива'], ['over', 'За пределом']];
const KIND = { calm: 'спокойно', noStart: 'отказ двигателя', dies: 'отказ двигателя', lowFuel: 'мало топлива', dry: 'баки почти пусты, вне расчёта' };
const PHASE = { glide: 'Падает брюхом вниз', flip: 'Переворот', brake: 'Торможение', approach: 'Подход к рукам', catch: 'Руки смыкаются' };

// ---------- условия
function make(cond, seed) { // «За пределом» берёт обычный полёт и меняет в нём ветер или топливо
  const sc = scenario(seed); sc.label = sc.kind; if (cond !== 'over') return sc;
  const g = rng(seed ^ 0x2f6e2b1), a = g.r(0, 6.283); if (g.u() < .75) { const w = g.r(30, 42); sc.wind = [w * Math.cos(a), 0, w * Math.sin(a)]; sc.gust = w * g.r(.28, .38); sc.kind = 'wind'; sc.label = 'storm'; } else { sc.prop = g.r(9e3, 14e3); sc.kind = 'lowFuel'; sc.label = 'dry'; } return sc;
}
function pick(cond) { for (;;) { const s = 1 + Math.floor(Math.random() * 999999), k = scenario(s).kind; if (cond === 'any' || cond === 'over' || (cond === 'fail' ? k === 'noStart' || k === 'dies' : cond === 'fuel' ? k === 'lowFuel' : k === cond)) return s; } }

// ---------- полёт
const F = { cond: hash.get('cond') || 'any', seed: +hash.get('seed') || 0 }; let fx = new FX(), S = null, t = 0, playing = true, speed = 1;
function snap(s) { return { pos: s.pos.slice(), vel: s.vel.slice(), q: s.q.slice(), w: s.w.slice(), flap: s.flap.slice(), eng: s.eng.map(e => ({ thr: e.thr, gx: e.gx, gz: e.gz, st: e.st })), arm: s.arm, prop: s.prop }; }
function mix(a, b, k) { const d = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1, q = a.q.map((x, i) => lerp(x, d * b.q[i], k)), n = Math.hypot(...q), m = (x, y) => x.map((v, i) => lerp(v, y[i], k)); return { pos: m(a.pos, b.pos), vel: m(a.vel, b.vel), q: q.map(x => x / n), w: m(a.w, b.w), flap: m(a.flap, b.flap), eng: a.eng.map((e, i) => ({ thr: lerp(e.thr, b.eng[i].thr, k), gx: lerp(e.gx, b.eng[i].gx, k), gz: lerp(e.gz, b.eng[i].gz, k), st: b.eng[i].st })), arm: lerp(a.arm, b.arm, k), prop: lerp(a.prop, b.prop, k) }; }
function axes(s) { const T = s.eng.reduce((a, e) => a + e.thr, 0); s.burn = Math.min(1, T * 1.6); s.X = qrot(s.q, [1, 0, 0]); s.up = qrot(s.q, [0, 1, 0]); s.Z = qrot(s.q, [0, 0, 1]); return s; }

function scout(sc) { // тот же полёт целиком за доли секунды: режиссёру и шкале нужны моменты событий
  const s = new Sim(sc, createPilot), E = { notes: [] }, st = ['off', 'off', 'off']; let dry = false;
  while (!s.done) { s.step(); if (E.ign === undefined && s.eng.some(e => e.thr)) E.ign = s.t; if (E.ign !== undefined && E.vert === undefined && qrot(s.q, [0, 1, 0])[1] > .94) E.vert = s.t; if (E.arms === undefined && s.cmd.closeArms) E.arms = s.t;
    if (!dry && s.prop <= 0) { dry = true; E.dry = s.t; E.notes.push([s.t, 'Топливо кончилось']); }
    s.eng.forEach((e, i) => { if (e.st === st[i]) return; if (e.st === 'dead' && !dry) { const left = s.eng.filter(x => x.st === 'on' || x.st === 'starting').length, w = ['тяги нет', 'остаётся один', 'остаются два'][left]; E.bad = [i, st[i] === 'on' ? 'погас' : 'не запустился', s.t]; E.notes.push([s.t, `Двигатель ${i + 1} ${E.bad[1]}: ${w}`]); }
      if (e.st === 'spent' && s.t - (E.off || -9) > .3) { E.off = s.t; const n = s.eng.filter(x => x.st === 'on').length; if (n) E.notes.push([s.t, n === 2 ? 'Дальше на двух двигателях' : 'Дальше на одном двигателе']); } st[i] = e.st; }); }
  E.end = s.t; E.ok = s.done.ok; E.ign ??= s.t * .8; E.vert ??= Math.min(s.t, E.ign + 4); if (E.arms !== undefined) E.notes.push([E.arms, 'Руки башни смыкаются']); return E;
}
function load(seed, cond = F.cond, at = 0) {
  F.seed = seed; F.cond = cond; F.sc = make(cond, seed); F.ev = scout(F.sc); F.shots = plan(F.ev); reset(); if (at) seek(at); ui.flight();
}
function reset() { F.sim = new Sim(F.sc, createPilot); F.a = F.b = snap(F.sim); F.aft = null; fx.clear(); t = 0; F.soot = 0; state(0); ui.res(false); }
function seek(to) { const p = Math.max(0, to - 5); if (to < t || to > t + 8) { reset(); while (F.sim.t < p && !F.sim.done) F.sim.step(); F.a = F.b = snap(F.sim); t = Math.min(p, F.sim.t); } while (t < to - 1e-6) advance(Math.min(1 / 30, to - t)); }
const wind = y => { const w = F.sim.windAt(y); return [w[0], w[1], w[2]]; };
function state() { if (F.aft) S = F.aft.S; else { const k = cl((t - (F.sim.t - C.dt)) / C.dt, 0, 1); S = mix(F.a, F.b, k); S.rcs = F.sim.cmd.rcs; } axes(S); S.crash = F.aft?.crash; S.wind = F.sc.wind; }
function advance(dt) {
  if (dt <= 0) return; t += dt; if (!F.aft) { while (F.sim.t < t && !F.sim.done) { F.a = snap(F.sim); F.sim.step(); F.b = snap(F.sim); } if (F.sim.done && t >= F.sim.t) begin(); } else after(dt);
  state(); const W = wind(S.pos[1]); if (!F.aft?.gone) fx.ship(S, dt, W); fx.step(dt, wind(60)); F.soot = Math.min(.55, F.soot + dt * .03 * S.eng.reduce((a, e) => a + e.thr, 0));
}
// ---------- после конца симуляции: корабль висит или падает (показ, не расчёт)
function begin() {
  const d = F.sim.done, s = axes(snap(F.sim)); F.aft = { t: 0, S: s, ok: d.ok, q0: s.q.slice(), p0: V.add(s.pos, s.up, C.pinY), v0: F.sim.pins().v }; s.eng.forEach(e => { if (!d.ok) e.st = 'dead'; });
  if (d.why === 'ground') hit(s); else if (d.why === 'tower' || d.why === 'arms') { const p = d.why === 'tower' ? [-8, cl(s.pos[1], 20, 140), 0] : [s.pos[0] - 2, C.armY, s.pos[2]]; F.aft.crash = p; fx.boom(p, .55, s.vel); s.w = s.w.map((x, i) => x + [.12, .02, -.25][i]); s.vel = [Math.max(s.vel[0], 0) * .3 + 4, s.vel[1] * .5, s.vel[2] * .4]; }
}
function hit(s) { F.aft.gone = true; F.aft.crash = [s.pos[0], 3, s.pos[2]]; s.eng.forEach(e => e.thr = 0); fx.smash([s.pos[0], 0, s.pos[2]], s.vel, s.q); }
function after(dt) {
  const A = F.aft, s = A.S; A.t += dt; const u = A.t;
  if (A.ok) { // упоры легли на руки: просадка, качание, двигатель гаснет
    s.eng.forEach(e => { e.thr = u > .35 ? Math.max(0, e.thr - dt * 1.1) : e.thr; if (e.thr < .15) { e.thr = 0; if (e.st === 'on') e.st = 'spent'; } }); const up0 = qrot(A.q0, [0, 1, 0]), ax = V.cross(up0, [0, 1, 0]), an = Math.asin(cl(V.len(ax), 0, 1)) * (1 - Math.exp(-u * .55) * Math.cos(u * 1.5)), x = V.unit(ax), h = Math.sin(an / 2); s.q = qmul([Math.cos(an / 2), x[0] * h, x[1] * h, x[2] * h], A.q0);
    const k = u * Math.exp(-u * 2.6), up = qrot(s.q, [0, 1, 0]), pin = V.add(A.p0, A.v0, k); s.pos = V.add(pin, up, -C.pinY); s.vel = V.mul(A.v0, Math.exp(-u * 2.6) * (1 - 2.6 * u)); s.w = [0, 0, 0]; s.rcs = null; axes(s); if (u > .8) fx.vent(s, dt, Math.exp(-u / 9)); return; }
  if (A.gone) return; s.eng.forEach(e => e.thr = Math.max(0, e.thr - dt * 3)); s.rcs = null; s.vel[1] -= C.g * dt; const f = Math.exp(-dt * .02); s.vel = s.vel.map(v => v * f); s.pos = V.add(s.pos, s.vel, dt); const h = dt / 2, dq = qmul(s.q, [0, ...s.w]), q = s.q.map((v, i) => v + h * dq[i]), n = Math.hypot(...q); s.q = q.map(v => v / n); axes(s);
  if (Math.min(s.pos[1] - 24 * s.up[1], s.pos[1] + 28 * s.up[1]) < 1) hit(s);
}
// ---------- приборы
const ICON = { pause: '<svg width="16" height="18" viewBox="0 0 16 18"><path d="M2 1h4v16H2zM10 1h4v16h-4z" fill="currentColor"/></svg>', play: '<svg width="16" height="18" viewBox="0 0 16 18"><path d="M2 1v16L15 9z" fill="currentColor"/></svg>' };
const txt = (e, s) => { if (e._s !== s) e.textContent = e._s = s; }, SP = [.25, .5, 1, 2], CAMS = [['dir', 'Трансляция'], ['tower', 'С башни'], ['ship', 'С корабля'], ['free', 'Свободная']];
const el = { spd: $('spd').firstElementChild, alt: $('alt').firstElementChild, til: $('til'), ti: $('ti'), fue: $('fue'), fub: $('fub'), fu: $('fub').firstElementChild, enn: $('enn'), win: $('win'), wa: $('wa'), ph: $('phase'), cap: $('cap'), tr: $('trk').firstElementChild, seek: $('seek') };
let cam = hash.get('cam') || 'dir'; const orb = { ya: -.9, pi: .12, d: 150, f: .8 }; if (hash.has('orb')) [orb.ya, orb.pi, orb.d] = hash.get('orb').split(',').map(Number);
const engEl = (() => { let h = ''; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.0944, c = Math.cos(a), s = Math.sin(a); h += `<circle cx="${(11 * c).toFixed(2)}" cy="${(-11 * s).toFixed(2)}" r="6" fill="none" stroke="currentColor" stroke-opacity=".28"/>`; } for (let i = 0; i < 3; i++) { const a = C.engAng[i]; h += `<circle class="e" cx="${(5.4 * Math.cos(a)).toFixed(2)}" cy="${(-5.4 * Math.sin(a)).toFixed(2)}" r="4" stroke="currentColor" stroke-width="1.1"/>`; } $('eng').innerHTML = h; return [...$('eng').querySelectorAll('.e')]; })();
const WHY = {
  ground: (p, d) => F.ev.dry !== undefined ? 'Топливо кончилось раньше, чем корабль дошёл до рук. Без тяги он упал на площадку.' : 'Корабль не успел погасить скорость и ударился о землю.',
  tower: () => 'Корабль снесло к башне, корпус задел её конструкцию.', arms: () => 'Корпус задел руку башни: корабль подошёл мимо просвета между руками.',
  'missed pins': p => `Упоры прошли мимо рук: корабль сместился на ${ru(Math.abs(p.p[0]), 1)} м вдоль рук.`, 'too fast': p => (F.ev.dry !== undefined ? 'Топливо кончилось перед самой ловлей. ' : '') + `Корабль опускался со скоростью ${ru(-p.v[1], 1)} м/с. Руки выдерживают до 2,5 м/с.`, drifting: p => `Корабль сносило вбок со скоростью ${ru(Math.hypot(p.v[0], p.v[2]), 1)} м/с. Допустимо до 1,5 м/с.`,
  tilted: p => `Наклон при касании ${ru(p.tilt, 1)}°, допустимо до 5°. Упоры не легли на руки ровно.`, rotating: () => 'Корабль слишком быстро вращался в момент касания.', rolled: p => `Корабль развернуло на ${ru(p.roll)}° вокруг оси, упоры не попали на руки.`, timeout: () => 'Корабль слишком долго висел рядом с башней и не решился на ловлю.' };
const HEAD = { ground: 'Не поймал: упал на землю', tower: 'Не поймал: задел башню', arms: 'Не поймал: задел руку', 'missed pins': 'Не поймал: мимо рук', 'too fast': 'Не поймал: слишком быстро', drifting: 'Не поймал: снесло вбок', tilted: 'Не поймал: большой наклон', rotating: 'Не поймал: вращение', rolled: 'Не поймал: развернуло', timeout: 'Не поймал: не хватило времени' };
const ui = {
  shown: false,
  flight() {
    const sc = F.sc, w = Math.hypot(sc.wind[0], sc.wind[2]); const wt = ru(w) + ' м/с'; txt($('sub'), `Полёт № ${sc.seed}, ` + (sc.label === 'wind' ? `сильный ветер ${wt}` : sc.label === 'storm' ? `ураган ${wt}, вне расчёта` : `${KIND[sc.label]}, ветер ${wt}`)); const D = this.D = F.ev.end + TAIL, E = F.ev, m = [[E.ign, 'Запуск двигателей', '']]; if (E.vert - E.ign > D * .02) m.push([E.vert, 'Вертикально', 'opt']); if (E.arms && E.arms > E.vert + 2) m.push([E.arms, 'Руки', 'opt']); m.push([E.end, E.ok ? 'Ловля' : 'Неудача', 'end' + (E.ok ? '' : ' bad')]);
    const tr = $('trk'); tr.querySelectorAll('em').forEach(e => e.remove()); m.forEach(([x, s, c]) => { const e = document.createElement('em'); e.className = c; e.style.left = x / D * 100 + '%'; const b = document.createElement('span'); b.textContent = s; e.append(b); tr.append(e); }); $('cond').value = F.cond; this.labels(); const h = new URLSearchParams({ seed: sc.seed, cond: F.cond }); try { history.replaceState(null, '', '#' + h); } catch {} },
  labels() { const E = [...$('trk').querySelectorAll('em')]; const ok = []; for (const e of [...E.filter(e => e.className !== 'opt').reverse(), ...E.filter(e => e.className === 'opt').reverse()]) { const s = e.firstChild, b = s.getBoundingClientRect(), hit = ok.some(o => b.left < o.right + 10 && b.right > o.left - 10); s.style.visibility = hit ? 'hidden' : ''; if (!hit) ok.push(b); } },
  res(on) { this.shown = on; const b = $('res'); if (!on) { b.hidden = true; return; } const d = F.sim.done, p = F.sim.pins(), hv = Math.hypot(p.v[0], p.v[2]); b.className = d.ok ? '' : 'bad'; b.querySelector('h2').textContent = d.ok ? 'Пойман' : HEAD[d.why]; const bad = F.ev.bad ? `Двигатель ${F.ev.bad[0] + 1} ${F.ev.bad[1]}, но ` : ''; b.querySelector('p').textContent = d.ok ? (bad ? bad + 'корабль сел на упоры.' : 'Корабль висит на упорах между руками башни.') : WHY[d.why](p, d).replace(/ м\/с/g, '\u00a0м\u2060/\u2060с');
    const far = d.why === 'ground' || d.why === 'tower', R = [['Скорость вниз', ru(Math.max(0, -p.v[1]), far ? 0 : 1) + ' м/с', far ? '' : 'предел 2,5', -p.v[1] > 2.5], ['Скорость вбок', ru(hv, 1) + ' м/с', far ? '' : 'предел 1,5', hv > 1.5], ['Наклон', ru(p.tilt, 1) + '°', far ? '' : 'предел 5°', p.tilt > 5], ['Топлива осталось', ru(d.prop / 1e3, 1) + ' т', '', d.prop <= 0]]; b.querySelector('tbody').innerHTML = R.map(r => `<tr class="${r[3] ? 'x' : ''}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join(''); b.hidden = false; },
  tick() {
    const up = S.up[1], v = V.len(S.vel), gone = F.aft?.gone, h = gone ? 0 : Math.max(0, Math.min(S.pos[1] - 24 * up, S.pos[1] + 28 * up) - 4.5 * Math.sqrt(Math.max(0, 1 - up * up))), til = Math.acos(cl(up, -1, 1)) * DEG; txt(el.spd, ru(gone ? 0 : v * 3.6)); txt(el.alt, ru(h)); txt(el.til, gone ? '–' : ru(til) + '°'); el.ti.setAttribute('transform', `rotate(${(-(Math.atan2(-S.up[0], up)) * DEG).toFixed(1)})`);
    txt(el.fue, ru(S.prop / 1e3, 1) + ' т'); el.fu.style.transform = `scaleX(${cl(S.prop / 33e3, 0, 1)})`; el.fub.classList.toggle('low', S.prop < 6e3); let n = 0; S.eng.forEach((e, i) => { const on = e.thr > .05; n += on; const q = engEl[i], f = on ? `rgba(255,179,104,${(.35 + .65 * e.thr).toFixed(2)})` : e.st === 'dead' ? '#ff7a5c' : 'transparent'; if (q._f !== f) { q._f = f; q.setAttribute('fill', f); } }); txt(el.enn, n + ' из 3');
    const w = F.sim.windAt(Math.max(5, S.pos[1])); txt(el.win, ru(Math.hypot(w[0], w[2])) + ' м/с'); el.wa.setAttribute('transform', `rotate(${(Math.atan2(w[0], -w[2]) * DEG).toFixed(0)})`); const A = F.aft; txt(el.ph, A ? (A.ok ? 'Пойман' : A.gone ? 'Корабль потерян' : 'Падает') : PHASE[F.sim.cmd.phase] || PHASE.glide);
    let c = ''; for (const [a, s] of F.ev.notes) if (t >= a && t < a + 3.2) c = s; if (c) el.cap.textContent = c; el.cap.classList.toggle('on', !!c && !this.shown); const k = cl(t / this.D, 0, 1); el.tr.style.width = k * 100 + '%'; if (!this.drag) el.seek.value = k * 1000; if (A && !this.shown && !this.closed && A.t > (A.ok ? 2.8 : 2.4) && (A.ok || A.gone)) this.res(true);
  } };
function setPlay(p) { playing = p; $('play').innerHTML = p ? ICON.pause : ICON.play; $('play').setAttribute('aria-label', p ? 'Пауза' : 'Продолжить'); }
function press(box, v) { box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v))); }
function setSpeed(v) { speed = v; press($('spds'), v); } function setCam(v) { if (v === 'free' && cam !== 'free' && last) from(last); cam = v; press($('cams'), v); }
SP.forEach(v => { const b = document.createElement('button'); b.dataset.v = v; b.textContent = '×' + ru(v, v < 1 ? (v === .25 ? 2 : 1) : 0); b.onclick = () => setSpeed(v); $('spds').append(b); }); CAMS.forEach(([v, n]) => { const b = document.createElement('button'); b.dataset.v = v; b.textContent = n; b.onclick = () => setCam(v); $('cams').append(b); }); COND.forEach(([v, n]) => $('cond').add(new Option(n, v)));
const again = () => { ui.closed = false; reset(); setPlay(true); }, fresh = () => { ui.closed = false; load(pick($('cond').value), $('cond').value); setPlay(true); };
$('play').onclick = () => setPlay(!playing); $('rep').onclick = again; $('new').onclick = fresh; $('cond').onchange = fresh; $('resx').onclick = () => { ui.closed = true; ui.res(false); };
$('seek').oninput = e => { ui.drag = true; ui.closed = false; seek(e.target.value / 1000 * ui.D); if (!F.aft) ui.res(false); }; $('seek').onchange = () => ui.drag = false;
$('info').onclick = () => $('dlg').showModal(); $('dlgx').onclick = () => $('dlg').close(); $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };
let light = 'sunset'; function setLight(n) { light = n; R.setLight(n); $('light').textContent = n === 'day' ? 'Закат' : 'День'; } $('light').onclick = () => setLight(light === 'day' ? 'sunset' : 'day');
addEventListener('keydown', e => { if ($('dlg').open || e.metaKey || e.ctrlKey || e.altKey || /SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), b = e.target.tagName === 'BUTTON'; if (k === ' ' && !b) { e.preventDefault(); setPlay(!playing); } else if (k === 'r' || k === 'к') again(); else if (k === 'n' || k === 'т') fresh(); else if ('1234'.includes(k)) setCam(CAMS[k - 1][0]); });
// ---------- свободная камера: палец, мышь, щипок, колесо
const pts = new Map(); let last = null, pinch = 0;
function from(c) { const d = V.sub(c.pos, S.pos), L = V.len(d); orb.d = cl(L, 28, 900); orb.f = L > 900 ? .8 : cl(c.fov, .3, 1.2); if (L < 28) { orb.d = 90; orb.f = .8; } orb.ya = Math.atan2(d[2], d[0]); orb.pi = cl(Math.asin(cl(d[1] / L, -1, 1)), -1.45, 1.45); }
const cv = $('c'); cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; }); const drop = e => { pts.delete(e.pointerId); pinch = 0; }; cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (cam !== 'free') { if (Math.hypot(dx, dy) < 7) return; setCam('free'); } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orb.d = cl(orb.d * pinch / L, 28, 900); pinch = L; return; } if (pts.size > 2) return; const k = 3.4 / Math.min(innerWidth, innerHeight); orb.ya += dx * k; orb.pi = cl(orb.pi + dy * k, -1.45, 1.45); });
cv.addEventListener('wheel', e => { e.preventDefault(); if (cam !== 'free') setCam('free'); orb.d = cl(orb.d * Math.exp(cl(e.deltaY, -80, 80) * .003), 28, 900); }, { passive: false });
// ---------- звук: шум двигателей и воздуха, выключен по умолчанию
let au = null; $('snd').onclick = () => { if (!au) { const A = new (window.AudioContext || window.webkitAudioContext)(), n = A.sampleRate * 3, b = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < n; i++) { q = q * .985 + (Math.random() * 2 - 1) * .1; d[i] = q + (Math.random() - .5) * .22; } const mk = (type, f, Q) => { const s = A.createBufferSource(), l = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = Q; g.gain.value = 0; s.connect(l); l.connect(g); g.connect(A.destination); s.start(0, Math.random() * 2); return { l, g }; }; au = { A, on: false, e: mk('lowpass', 260, .4), c: mk('bandpass', 900, .5), w: mk('bandpass', 520, .7) }; } au.on = !au.on; au.on ? au.A.resume() : au.A.suspend(); $('snd').setAttribute('aria-pressed', au.on); $('snd').style.color = au.on ? 'var(--flame)' : ''; };
function sound(c) { if (!au?.on) return; const T = S.eng.reduce((a, e) => a + e.thr, 0), d = V.len(V.sub(c.pos, S.pos)), k = playing ? 1 / (1 + d / 260) : 0, n = au.A.currentTime, s = (p, v) => p.setTargetAtTime(v, n, .08); s(au.e.g.gain, k * (Math.sqrt(T) * 1.5 + fx.fire * 3)); s(au.c.g.gain, k * T * .22 + k * fx.fire * .6); s(au.w.g.gain, playing && !F.aft ? Math.min(.35, V.len(S.vel) / 300) : .02); s(au.e.l.frequency, 170 + 130 * T); }

// ---------- цикл
let R; const mobile = matchMedia('(pointer:coarse)').matches; const dpr = () => Math.min(devicePixelRatio || 1, mobile ? 2 : 1.75);
function layout() { const p = $('panel').getBoundingClientRect(); document.documentElement.style.setProperty('--panel', innerHeight - p.top + 'px'); F.ph = innerHeight - p.top; if (R) R.resize(innerWidth, innerHeight, dpr()); if (F.ev) ui.labels(); }
function camera() { const r = ui.shown && innerWidth < innerHeight ? $('res').getBoundingClientRect().bottom - 20 : 0, sy = cl((F.ph - r) / innerHeight * .62, -.2, .34); F.sy = F.sy === undefined || fix ? sy : F.sy + (sy - F.sy) * .06; const a = innerWidth / innerHeight, free = 1 - (F.sy + (r ? .3 : 0)) * .55, ha = a / free; let c = cam === 'dir' ? director(F.shots, S, t, ha) : cam === 'tower' ? towerCam(S, t, ha) : cam === 'ship' ? (F.aft?.gone ? director(F.shots, S, t, ha) : onboard(S)) : freeCam(F.aft?.gone ? { pos: V.add(S.crash, [0, 20, 0]) } : S, orb); if (cam !== 'free') c.fov = 2 * Math.atan(Math.tan(c.fov / 2) / free); c.pos[1] = Math.max(1.4, c.pos[1]); c.sy = F.sy; return c; }
function draw(time) { const c = last = camera(), va = qrot(qinv(S.q), V.add(S.vel, wind(S.pos[1]), -1)); R.render({ pos: S.pos, q: S.q, flap: S.flap, eng: S.eng, arm: S.arm, wind: Math.hypot(...F.sc.wind), airB: va, soot: F.soot, fire: fx.fire, firePos: fx.firePos, wreck: F.aft?.gone ? fx.wreck : null, parts: fx.p }, c, time); return c; }
let prev = 0, acc = 0, cnt = 0, calm = 0; const fix = hash.has('t');
function frame(n) {
  requestAnimationFrame(frame); const raw = (n - prev) / 1000; prev = n; if (document.hidden) return; const dt = cl(raw, 0, .1); if (playing && !ui.drag) advance(dt * speed); const c = draw(n / 1000); ui.tick(); sound(c);
  if (raw < .25 && !fix) { acc += raw; if (++cnt >= 40) { const f = acc / cnt; acc = cnt = 0; if (f > 1 / 47 && R.scale > .5) { R.scale = Math.max(.5, R.scale * (f > 1 / 32 ? .8 : .9)); calm = 0; layout(); } else if (f < 1 / 57 && R.scale < 1 && ++calm > 9 && calm < 99) { R.scale = Math.min(1, R.scale * 1.07); calm = 0; layout(); } window.__fps = 1 / f; } }
}
try {
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); R = new Renderer(cv, mobile); R.quality = mobile ? 1 : 2; if (hash.get('light') === 'day') setLight('day');
  setSpeed(+hash.get('speed') || 1); setCam(cam); setPlay(!hash.has('pause')); const c0 = COND.some(c => c[0] === F.cond) ? F.cond : 'any'; load(F.seed || pick(c0), c0, +hash.get('t') || 0); layout(); addEventListener('resize', layout); document.fonts?.ready.then(layout); $('load').classList.add('off'); try { delete sessionStorage.r; } catch {} requestAnimationFrame(n => { prev = n; frame(n); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); }); window.__app = { F, R, seek, load, setCam, setPlay, setLight, get t() { return t; }, get S() { return S; }, get cam() { return last; }, orb };
} catch (e) { console.error(e); $('load').firstElementChild.textContent = e.message === 'webgl2' ? 'Браузер не поддерживает WebGL2. Откройте страницу в свежем Safari или Chrome.' : 'Не получилось запустить сцену: ' + String(e.message).slice(0, 200); }
