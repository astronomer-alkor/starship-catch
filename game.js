// Игра: корабль ведёт человек. Экран запуска, ручка, ползунок, клавиши, приборы, вид сверху, подсказки, итог, рекорды
import { Sim, C, qrot } from './sim.js';
import { createPilot } from './pilot.js';
import { createManual, createInput, leverSpeed, speedLever } from './manual.js';
import { gameFlight, newSeed, daily, stars, Forecast, WEATHER, FAULT_KEYS, MODES } from './flight.js';
import { GameCam } from './gamecam.js';
import { T, num, nb, day } from './i18n.js';

const $ = id => document.getElementById(id), cl = (x, a, b) => x < a ? a : x > b ? b : x, g = T.g, DEG = 180 / Math.PI, KEY = 'starship-game';
const txt = (e, s) => { if (e._s !== s) e.textContent = e._s = s; }, cls = (e, c, on) => { on = !!on; const k = '_' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } };
const WIN = [1000, 700]; // высота до рук, на которой пора запускать двигатели
const store = { read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} } };

export function createGame(A) { // A: связь со страницей { F, play(sc, pilot), show(sc), home(), get S, get t, setPlay, project, layout }
  const inp = createInput('easy'), F = A.F, touch0 = matchMedia('(pointer:coarse)').matches, saved = store.read(), cfg = { seed: 0, w: 'calm', f: 'none', m: saved.m === 'hard' ? 'hard' : 'easy' };
  const G = { on: false, ended: false, sheet: false, cam: null, mark: null, sens: null, rival: null, keys: !touch0, cfg }, held = new Set();
  const pilot = () => { const p = createManual(inp)(); return s => { G.sens = s; return p(s); }; };
  const el = Object.fromEntries(['home', 'hud', 'strip', 'map', 'lever', 'stick', 'acts', 'bIgn', 'bCut', 'bArm', 'gtag', 'mark', 'spot', 'end', 'cap', 'gwind', 'gname'].map(k => [k, $(k)]));

  // ---------- экран запуска, он же меню на паузе
  const bGo = $('hGo'), bAgain = $('hAgain'), sW = $('hW'), sF = $('hF'); WEATHER.forEach(k => sW.add(new Option(g.w[k], k))); [['none', g.none], ['random', g.random], ...FAULT_KEYS.map(k => [k, g.f[k]])].forEach(([k, n]) => sF.add(new Option(n, k)));
  MODES.forEach(k => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = k; b.textContent = g[k]; b.onclick = () => { cfg.m = k; dirty(); }; $('hM').append(b); });
  sW.onchange = () => { cfg.w = sW.value; dirty(); }; sF.onchange = () => { cfg.f = sF.value; dirty(); };
  const dirty = () => { G.dirty = true; if (!G.linked) cfg.seed = 0; fill(); };
  function fill() {
    const d = store.read(), dd = G.day = daily(), live = G.on && !G.ended && !G.dirty; sW.value = cfg.w; sF.value = cfg.f; $('hM').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === cfg.m)); $('hHelp').textContent = g.modeHelp[cfg.m];
    bGo.textContent = live ? T.resume : g.start; bAgain.hidden = !live; $('hLead').textContent = live ? g.paused : g.lead; $('hSub').hidden = live; $('hSub').textContent = G.linked && !G.on ? g.linked(cfg.seed) + '. ' + g.sub : g.sub;
    const b = d.day?.[dd.day]; $('hDay').firstElementChild.textContent = g.daily(day(dd.day)); $('hDay').lastElementChild.textContent = `${g.w[dd.weather]}, ${(dd.fault === 'none' ? g.none : g.f[dd.fault]).toLowerCase()}` + (b ? '. ' + g.dailyDone(b) : '');
    $('hTally').textContent = d.n ? g.tally(d.c || 0, d.n) : ''; const on = hintsOn(); $('hHint').textContent = `${g.hints}: ${on ? g.on : g.off}`; $('hHint').setAttribute('aria-pressed', on);
  }
  const hintsOn = () => { const d = store.read(); return d.h ?? !d.c; }; // пока ни разу не поймал, подсказки включены сами
  $('hHint').onclick = () => { const on = !hintsOn(), d = store.read(); d.h = on; store.write(d); G.learn = on; fill(); };
  bGo.onclick = () => G.on && !G.ended && !G.dirty ? resume() : start(); bAgain.onclick = () => start(); $('hDay').onclick = () => { const d = G.day; Object.assign(cfg, { seed: d.seed, w: d.weather, f: d.fault }); start(d.day); }; $('hAuto').onclick = () => { const s = G.on || G.linked ? gameFlight(...flight()) : null; stop(); A.show(s); };
  const flight = () => { cfg.seed ||= newSeed(); return [cfg.seed, cfg.w, cfg.f]; };
  function sheet(on) { G.sheet = on; el.home.hidden = !on; if (on) { fill(); if (G.on) bGo.focus({ preventScroll: true }); } A.layout(); }
  function pause() { if (!G.on || G.ended || G.sheet) return; G.dirty = false; held.clear(); A.setPlay(false); sheet(true); }
  function resume() { sheet(false); document.activeElement?.blur(); A.setPlay(true); }

  // ---------- полёт
  function start(dayKey = null) {
    const again = G.last && cfg.seed && G.last.join() === flight().join(), fl = flight(); if (!again) { G.rival = { s: new Sim(gameFlight(...fl), createPilot) }; G.last = fl; } G.day1 = dayKey || (again ? G.day1 : null);
    const d = store.read(); d.m = cfg.m; store.write(d); G.on = true; G.ended = G.dirty = G.linked = false; G.sc = gameFlight(...fl); Object.assign(inp, createInput(cfg.m)); G.cam = new GameCam(); G.mark = new Forecast(); G.sens = null; G.arr = null; G.ign = false; G.learn = hintsOn(); G.msg = null; G.said = {}; G.kick = 0; G.mv = null; held.clear(); hudT = 0; lastLever = -1;
    document.body.dataset.m = cfg.m; el.end.hidden = true; el.hud.hidden = false; el.gtag.hidden = true; txt(el.gname, T.flightNo(cfg.seed) + '. ' + g.w[cfg.w] + (cfg.f === 'none' ? '' : ', ' + (cfg.f === 'random' ? g.random : g.f[cfg.f]).toLowerCase())); scale(); document.activeElement?.blur();
    A.play(G.sc, pilot, link('')); sheet(false); A.setPlay(true);
  }
  function stop() { G.on = false; el.hud.hidden = el.end.hidden = el.mark.hidden = el.spot.hidden = true; sheet(false); }
  const link = base => base + '#' + new URLSearchParams({ game: cfg.seed, w: cfg.w, f: cfg.f, m: cfg.m });

  // ---------- ввод: клавиши (по месту на клавиатуре, раскладка не важна), палец, мышь
  const AX = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1] }, UP = ['ShiftLeft', 'ShiftRight', 'KeyE'], DN = ['ControlLeft', 'ControlRight', 'KeyQ'];
  const act = { ign() { if (!inp.ignite && G.on && !G.ended) { inp.ignite = true; inp.x = inp.y = 0; stick.id = null; } }, arm() { if (inp.ignite) inp.arms = !inp.arms; }, cut() { if (inp.ignite && cfg.m === 'hard') inp.cut++; } };
  addEventListener('keydown', e => {
    if (!G.on || $('dlg').open || e.metaKey || e.altKey) return; const c = e.code; if (G.sheet) { if (c === 'Escape' && !G.ended) { e.preventDefault(); resume(); } return; }
    if (G.ended) { if (c === 'KeyR' && !e.ctrlKey) start(); else if (c === 'KeyN' && !e.ctrlKey) { cfg.seed = 0; start(); } return; }
    if (AX[c] || UP.includes(c) || DN.includes(c)) { held.add(c); e.preventDefault(); setKeys(true); return; } if (e.repeat) { if (c === 'Space') e.preventDefault(); return; }
    if (c === 'Space') { e.preventDefault(); act.ign(); } else if (c === 'KeyF') { e.preventDefault(); act.arm(); } else if (c === 'KeyX') { e.preventDefault(); act.cut(); } else if (c === 'KeyR') { e.preventDefault(); start(); } else if (c === 'Escape' || c === 'KeyP') { e.preventDefault(); pause(); } else return; setKeys(true);
  });
  addEventListener('keyup', e => { held.delete(e.code); if (/Shift|Control/.test(e.code)) UP.concat(DN).forEach(c => { if (/Shift|Control/.test(c) && c.slice(0, 5) === e.code.slice(0, 5)) held.delete(c); }); }); addEventListener('blur', () => { held.clear(); });
  addEventListener('beforeunload', e => { if (G.on && !G.ended && (held.has('ControlLeft') || held.has('ControlRight'))) e.preventDefault(); }); // Ctrl+W во время полёта
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  const setKeys = k => { if (G.keys !== k) { G.keys = k; document.body.classList.toggle('keys', k); } }; document.body.classList.toggle('keys', G.keys);
  for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => { if (G.on) e.preventDefault(); }, { passive: false }); document.addEventListener('touchmove', e => { if (G.on && !e.target.closest('#home,#end,dialog')) e.preventDefault(); }, { passive: false }); el.hud.addEventListener('contextmenu', e => e.preventDefault());
  const grab = (e, o) => { if (o.id !== null) return false; e.preventDefault(); if (e.pointerType === 'touch') setKeys(false); o.id = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} return true; };
  const stick = { id: null, x: 0, y: 0 }, lever = { id: null, off: 0 };
  el.stick.addEventListener('pointerdown', e => { if (!grab(e, stick)) return; const b = el.stick.getBoundingClientRect(), r = b.width / 2, dx = e.clientX - b.left - r, dy = e.clientY - b.top - r, m = Math.hypot(dx, dy), k = m > r * .5 ? r * .5 / m : 1; stick.x = b.left + r + dx * k; stick.y = b.top + r + dy * k; stick.r = r * .62; stickTo(e); });
  const stickTo = e => { const dx = (e.clientX - stick.x) / stick.r, dy = (stick.y - e.clientY) / stick.r, m = Math.max(1, Math.hypot(dx, dy)); inp.x = dx / m; inp.y = dy / m; };
  el.stick.addEventListener('pointermove', e => { if (e.pointerId === stick.id) stickTo(e); });
  const leverY = v => inp.mode === 'easy' ? v : 1 - v, track = () => el.lever.querySelector('.trk2').getBoundingClientRect();
  el.lever.addEventListener('pointerdown', e => { if (!grab(e, lever)) return; const b = track(), y = b.top + leverY(inp.lever) * b.height; lever.off = Math.abs(e.clientY - y) < 40 ? y - e.clientY : 0; leverTo(e); });
  const leverTo = e => { const b = track(); inp.lever = leverY(cl((e.clientY + lever.off - b.top) / b.height, 0, 1)); };
  el.lever.addEventListener('pointermove', e => { if (e.pointerId === lever.id) leverTo(e); });
  for (const [box, o, end] of [[el.stick, stick, () => { inp.x = inp.y = 0; }], [el.lever, lever, () => {}]]) for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(n, e => { if (e.pointerId === o.id) { o.id = null; end(); } });
  for (const [b, f] of [[el.bIgn, act.ign], [el.bArm, act.arm], [el.bCut, act.cut]]) { b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'touch') setKeys(false); b._t = e.timeStamp; f(); }); b.addEventListener('click', e => { if (e.detail === 0 && !(e.timeStamp - b._t < 900)) f(); }); }
  $('bPause').onclick = pause;
  function control(dt) { // клавиши: ручка и ползунок плавно едут, пока клавиша нажата
    if (stick.id === null) { let x = 0, y = 0; for (const c of held) if (AX[c]) { x += AX[c][0]; y += AX[c][1]; } x = cl(x, -1, 1); y = cl(y, -1, 1); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } const to = (a, b) => { const r = (b === 0 || a * b < 0 ? 7 : 3.2) * dt; return a + cl(b - a, -r, r); }; inp.x = to(inp.x, x); inp.y = to(inp.y, y); }
    const u = UP.some(c => held.has(c)) - DN.some(c => held.has(c)); if (u) { G.kick = Math.min(1, G.kick + dt * 1.6); inp.lever = cl(inp.lever + u * (inp.mode === 'easy' ? -1 : 1) * dt * (.16 + .55 * G.kick), 0, 1); } else G.kick = 0;
  }

  // ---------- приборы
  const cell = {}; for (const [k, n] of [['dn', g.down], ['sd', g.side], ['ti', T.tilt], ['h', g.toArms], ['fu', T.fuel], ['en', T.engines]]) { const d = document.createElement('div'); d.className = 'c-' + k; d.innerHTML = '<div class="k"></div><div class="v"></div><div class="l"></div>'; d.children[0].textContent = n; el.strip.append(d); cell[k] = { d, k: d.children[0], v: d.children[1], l: d.children[2] }; }
  cell.dn.l.textContent = nb(g.max(num(2.5, 1) + ' ' + T.ms)); cell.sd.l.textContent = nb(g.max(num(1.5, 1) + ' ' + T.ms)); cell.ti.l.textContent = g.max('5°'); cell.fu.l.className = 'bar'; cell.fu.l.innerHTML = '<i></i>'; const fuI = cell.fu.l.firstChild;
  cell.en.v.innerHTML = '<svg width="34" height="34" viewBox="-11 -11 22 22" aria-hidden="true">' + [0, 1, 2].map(i => `<circle cx="${(5.4 * Math.cos(C.engAng[i])).toFixed(2)}" cy="${(-5.4 * Math.sin(C.engAng[i])).toFixed(2)}" r="4.3" fill="transparent" stroke="currentColor" stroke-width="1"/>`).join('') + '</svg>'; const dots = [...cell.en.v.querySelectorAll('circle')];
  el.bIgn.innerHTML = el.bCut.innerHTML = el.bArm.innerHTML = '<i></i><b></b><span></span>'; const lab = (b, a, s) => { txt(b.children[1], a); txt(b.children[2], s); };
  let hudT = 0, lastLever = -1; const ticks = el.lever.querySelector('.ticks'), knob = el.lever.querySelector('.knob'), nowM = el.lever.querySelector('.now'), zone = el.lever.querySelector('.zone');
  function scale() { const easy = cfg.m === 'easy', L = easy ? [[0, g.hang], [2.5, g.catch], [10, '10'], [25, '25'], [45, '45 ' + T.ms]].map(([v, s]) => [speedLever(v), s, v === 2.5]) : [[1, '100%'], [.5, '70%'], [0, '40%']]; txt($('levT'), g.lever[cfg.m]); ticks.innerHTML = ''; for (const [v, s, ok] of L) { const e = document.createElement('span'); e.textContent = nb(s); if (ok) e.className = 'ok'; e.style.top = (easy ? v : 1 - v) * 100 + '%'; ticks.append(e); }
    zone.hidden = !easy; if (easy) { const a = speedLever(.8), b = speedLever(2.5); zone.style.top = a * 100 + '%'; zone.style.height = (b - a) * 100 + '%'; } el.bCut.hidden = easy; nowM.title = easy ? '' : g.hold; }
  function hud(dt) {
    const s = F.sim, q = G.sens || s.clean(), up = qrot(q.q, [0, 1, 0]), v = q.vel, H = q.pos[1] + up[1] * C.pinY - C.armY, dn = -v[1], sd = Math.hypot(v[0], v[2]), tl = Math.acos(cl(up[1], -1, 1)) * DEG, near = inp.ignite && H < 80; G.H = H;
    if (lastLever !== inp.lever) { lastLever = inp.lever; knob.style.top = leverY(inp.lever) * 100 + '%'; el.lever.setAttribute('aria-valuenow', Math.round(inp.lever * 100)); }
    const kx = el.stick.firstElementChild; kx.style.transform = `translate(${(inp.x * 62).toFixed(1)}%,${(-inp.y * 62).toFixed(1)}%)`; el.bArm.firstElementChild.style.transform = `scaleX(${s.arm.toFixed(3)})`;
    hudT -= dt; if (hudT > 0) return; hudT = .1; const ms = ' ' + T.ms, c = (k, val, bad) => { txt(cell[k].v, val); cls(cell[k].d, 'bad', near && bad); cls(cell[k].d, 'ok', near && !bad); };
    txt(cell.dn.k, dn < -.05 ? g.up : g.down); c('dn', num(Math.abs(dn), dn < 20 ? 1 : 0), dn > 2.5); c('sd', num(sd, sd < 20 ? 1 : 0), sd > 1.5); c('ti', num(tl, near ? 1 : 0) + '°', tl > 5); txt(cell.h.v, num(H, Math.abs(H) < 20 ? 1 : 0) + ' ' + T.m); cls(cell.h.d, 'bad', !inp.ignite && H < WIN[1]);
    txt(cell.fu.v, num(q.prop / 1e3, 1) + ' ' + T.t); fuI.style.transform = `scaleX(${cl(q.prop / 33e3, 0, 1)})`; cls(cell.fu.d, 'bad', q.prop < 4e3); let n = 0; s.eng.forEach((e, i) => { const on = e.st === 'on'; n += on; const f = on ? `rgba(255,179,104,${(.3 + .7 * e.thr).toFixed(2)})` : e.st === 'dead' ? '#ff7a5c' : 'transparent'; if (dots[i]._f !== f) dots[i].setAttribute('fill', dots[i]._f = f); }); txt(cell.en.l, T.of3(n));
    const pos = H > WIN[0] ? 'early' : H > WIN[1] ? 'now' : 'late'; cls(el.bIgn, 'used', inp.ignite); cls(el.bIgn, 'hot', !inp.ignite && pos === 'now' && (cfg.m === 'easy' || G.learn)); cls(el.bIgn, 'alarm', !inp.ignite && pos === 'late'); lab(el.bIgn, g.ign, inp.ignite ? '' : pos === 'early' ? `${num(WIN[0])}–${num(WIN[1])} ${T.m}` : g[pos]);
    lab(el.bArm, inp.arms ? g.open : g.close, ''); cls(el.bArm, 'dim', !inp.ignite); const ready = inp.ignite && !inp.arms && H < 22 && H > 0 && G.between; cls(el.bArm, 'hot', ready && (cfg.m === 'easy' || G.learn)); lab(el.bCut, g.cut, g.cutSub); cls(el.bCut, 'dim', !inp.ignite || n < 2);
    const m = q.mass, hov = n ? (m * C.g / (n * C.thrust) - C.minThr) / (1 - C.minThr) : -1; nowM.hidden = cfg.m === 'hard' && (hov < 0 || hov > 1); nowM.style.top = (cfg.m === 'easy' ? speedLever(cl(dn, -4, 45)) : 1 - hov) * 100 + '%'; const w = s.windAt(Math.max(5, s.pos[1])); G.w = w; txt(el.gwind, nb(T.wind + ' ' + num(Math.hypot(w[0], w[2])) + ms)); G.between = Math.abs(q.pos[2]) < 1.8 && q.pos[0] > -3 && q.pos[0] < 6 && sd < 1.6 && tl < 8;
  }
  // ---------- вид сверху: повёрнут так же, как камера, вверх на нём и вверх на ручке одно и то же
  const cx = el.map.getContext('2d'); let mw = 0, mp = 1;
  function map(dt) {
    const s = F.sim, p = (G.sens || s).pos, v = (G.sens || s).vel, a = G.arr, [fx, fz] = inp.view, P = (x, z) => [-fz * x + fx * z, -(fx * x + fz * z)]; if (!mw) return; const W = mw * mp; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, W);
    const pt = [[-16, 0], [4, 0], [p[0], p[2]], ...(a ? [a] : [])].map(q => P(...q)), X = pt.map(q => q[0]), Y = pt.map(q => q[1]), to = [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2, Math.max(27, Math.hypot(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) / 2 * 1.3 + 9)];
    const m = G.mv = G.mv ? G.mv.map((o, i) => o + (to[i] - o) * (1 - Math.exp(-dt * 4))) : to, k = W / 2 / m[2], M = (x, z) => { const q = P(x, z); return [W / 2 + (q[0] - m[0]) * k, W / 2 + (q[1] - m[1]) * k]; }, line = (A0, B0, c, w, d) => { cx.strokeStyle = c; cx.lineWidth = w * mp; cx.setLineDash(d ? d.map(x => x * mp) : []); cx.beginPath(); cx.moveTo(...A0); cx.lineTo(...B0); cx.stroke(); }, disc = (c, r, f, st) => { cx.beginPath(); cx.arc(c[0], c[1], r, 0, 7); if (f) { cx.fillStyle = f; cx.fill(); } if (st) { cx.setLineDash([]); cx.strokeStyle = st; cx.lineWidth = 1.6 * mp; cx.stroke(); } };
    cx.save(); cx.beginPath(); cx.arc(W / 2, W / 2, W / 2 - mp, 0, 7); cx.fillStyle = '#17131ab8'; cx.fill(); cx.clip(); const mn = 4.5 * mp;
    disc(M(1.5, 0), Math.max(6 * mp, 5.5 * k), '#a5e3cd2e'); cx.fillStyle = '#c9bcb4'; cx.beginPath(); for (const [x, z] of [[-22, -6], [-10, -6], [-10, 6], [-22, 6]]) cx.lineTo(...M(x, z)); cx.fill(); if (k * 12 < 7 * mp) disc(M(-16, 0), 3.5 * mp, '#c9bcb4');
    const an = (1 - s.arm) * C.armOpen; for (const g2 of [1, -1]) line(M(-10, g2 * 5), M(-10 + 22 * Math.cos(an), g2 * (5 + 22 * Math.sin(an))), '#f5ece2', Math.max(1.5, 1.6 * k / mp));
    const S0 = M(p[0], p[2]); if (a) { const b = M(...a); line(S0, b, '#ffb368', 1.4, [4, 4]); disc(b, Math.max(mn, 4.5 * k), null, '#ffb368'); line([b[0] - 3 * mp, b[1]], [b[0] + 3 * mp, b[1]], '#ffb368', 1.6); line([b[0], b[1] - 3 * mp], [b[0], b[1] + 3 * mp], '#ffb368', 1.6); }
    else { const h = Math.hypot(v[0], v[2]); if (h > .4) { const u = Math.min(W * .3, h * 3.2 * k), d = M(p[0] + v[0] / h, p[2] + v[2] / h), e = [d[0] - S0[0], d[1] - S0[1]], l = Math.hypot(...e) || 1, r = Math.max(mn, 4.5 * k); line(S0, [S0[0] + e[0] / l * (r + u), S0[1] + e[1] / l * (r + u)], h > 1.5 && G.H < 80 ? '#ff7a5c' : '#f5ece2', 2); } }
    const up = qrot((G.sens || s).q, [0, 1, 0]); if (Math.abs(up[1]) < .8) line(M(p[0] - up[0] * 24, p[2] - up[2] * 24), M(p[0] + up[0] * 28, p[2] + up[2] * 28), '#f5ece2', Math.max(3, 8 * k / mp)); disc(S0, Math.max(mn, 4.5 * k), '#f5ece2'); cx.restore();
    if (G.w) { const w = P(G.w[0], G.w[2]), l = Math.hypot(...w); if (l > 2) { const e = [w[0] / l, w[1] / l], r = W / 2 - 3 * mp, b = [W / 2 - e[0] * r, W / 2 - e[1] * r], L = (5 + Math.min(14, l * .7)) * mp, c = [b[0] + e[0] * L, b[1] + e[1] * L], t = 4 * mp; line(b, c, '#8ec7e8', 2); line(c, [c[0] - (e[0] + e[1]) * t, c[1] - (e[1] - e[0]) * t], '#8ec7e8', 2); line(c, [c[0] - (e[0] - e[1]) * t, c[1] - (e[1] + e[0]) * t], '#8ec7e8', 2); } }
  }
  // метка на сцене: куда корабль придёт после переворота, и место между руками
  function marks() {
    const put = (e, p, on) => { const q = on && A.project(p); e.hidden = !q; if (q) e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; }; put(el.mark, G.arr && [G.arr[0], C.armY, G.arr[1]], !!G.arr); put(el.spot, [2, C.armY, 0], !G.ended && G.H > 170 && (cfg.w !== 'fog' || G.H < 330));
  }
  // ---------- отказ: что и когда сломалось
  function fault() {
    const s = F.sim, f = s.f, k = f.kind; if (!k || G.said.f) { if (k === 'nav' || k === 'blind') cls(el.strip, 'out', k === 'nav' ? s.jump.some(x => x) : !!s.hold); return; } const e = s.eng[f.i], say = g.say[k]; let m = '';
    if (k === 'stuck' && e.st === 'on' && s.t - e.t1 > f.t) m = say(f.i + 1, Math.round(f.level * 100)); else if (k === 'weak' && s.eng.some(x => x.st === 'on')) m = say(Math.round(f.k * 100)); else if (k === 'gimbal' && e.st === 'on') m = say(f.i + 1); else if (k === 'oneLeft' && s.eng.filter(x => x.st === 'dead').length > 1) m = say; else if (k === 'leak' && s.t > f.t) m = say(Math.round(f.rate / 10) * 10); else if (k === 'flap' && s.t > f.t) m = say(f.i); else if ((k === 'rcs' || k === 'arm') && s.t > 1.2) m = say; else if (k === 'nav' && s.jump.some(x => x)) m = say; else if (k === 'blind' && s.hold) m = say;
    if (m) { G.said.f = true; G.msg = { s: m, t: A.t + 4.2, bad: true }; txt(el.gtag, g.f[k]); el.gtag.hidden = false; }
  }
  function hint() {
    const m = G.msg; let s = '', bad = false; if (m && A.t < m.t) { s = m.s; bad = m.bad; } else if (G.learn && !G.ended) { const h = g.hint, H = G.H, ph = F.sim.cmd.phase, W = G.keys ? 'keys' : 'touch'; s = !inp.ignite ? (H < WIN[0] ? h.ign[W] : A.t > .6 ? h.steer[W] : '') : ph === 'flip' ? '' : H < 24 && H > 0 && !inp.arms && G.between ? h.arms[W] : H > 14 && !(inp.arms) ? h[cfg.m === 'easy' ? 'slowEasy' : 'slowHard'][W] : ''; }
    if (!s && F.sim.prop < 3e3 && inp.ignite && !G.ended) { s = g.lowFuel; bad = true; } if (s) txt(el.cap, s); cls(el.cap, 'on', !!s); cls(el.cap, 'alarm', bad);
  }
  function rival(n) { const r = G.rival; if (!r || r.d) return; for (let i = 0; i < n && !r.s.done; i++) r.s.step(); if (r.s.done) { r.d = r.s.done; r.p = r.s.pins(); r.s = null; } }
  function tick(dt) {
    if (!G.on) return; if (!G.ended && !G.sheet) { const s = F.sim, up = qrot(s.q, [0, 1, 0])[1], p = s.pos; if (inp.ignite && up > .95) G.arr = null; else { const d = G.mark.run(s, inp, touch0 ? 170 : 260); if (d) { const to = [p[0] + d[0], p[2] + d[1]]; G.arr = G.arr ? G.arr.map((o, i) => o + (to[i] - o) * (1 - Math.exp(-dt * 7))) : to; } }
      hud(dt); map(dt); fault(); if (s.done) finish(); }
    marks(); hint(); rival(touch0 ? 60 : 130); if (G.ended && el.end.hidden && !G.sheet && F.aft && F.aft.t > (F.aft.ok ? 2.6 : F.aft.gone ? 2 : 3.4)) result();
  }

  // ---------- итог
  function finish() {
    const s = F.sim, d = s.done, p = s.pins(), n = stars(d, p); G.ended = true; G.arr = null; stick.id = lever.id = null; held.clear(); el.hud.hidden = true; const D = store.read(), k = [cfg.m, cfg.w, F.sc.fault?.kind || 'none'].join('|'); D.n = (D.n || 0) + 1; D.c = (D.c || 0) + (d.ok ? 1 : 0); D.best ||= {}; const b = D.best[k]; G.rec = false;
    if (d.ok && (!b || n > b[0] || n === b[0] && d.prop > b[1])) { G.rec = true; D.best[k] = [n, Math.round(d.prop)]; } G.best = D.best[k]; if (G.day1 && d.ok) { D.day ||= {}; D.day = { [G.day1]: Math.max(n, D.day[G.day1] || 0) }; } store.write(D); G.res = { d, p, n };
  }
  function result() {
    rival(1e6); const { d, p, n } = G.res, r = G.rival, e = el.end, dry = d.prop <= 0, $e = q => e.querySelector(q); e.classList.toggle('bad', !d.ok); $e('h2').textContent = d.ok ? T.caught : T.head[d.why]; const st = $e('.stars'); st.innerHTML = [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join(''); st.setAttribute('aria-label', g.starsLabel(n)); st.title = g.starFor;
    const tip = d.ok ? '' : dry ? g.tip.dry : d.why === 'ground' && !inp.ignite ? g.tip.neverLit : g.tip[d.why] || ''; $e('.why').textContent = nb(d.ok ? T.caughtText : d.why === 'timeout' ? tip : T.why[d.why](p, dry) + (dry ? '' : ' ' + tip));
    const far = x => x.d.why === 'ground' || x.d.why === 'tower', me = { d, p }, au = { d: r.d, p: r.p }, V = [[T.vDown, x => num(Math.max(0, -x.p.v[1]), far(x) ? 0 : 1) + ' ' + T.ms, x => -x.p.v[1] > 2.5], [T.vSide, x => num(Math.hypot(x.p.v[0], x.p.v[2]), 1) + ' ' + T.ms, x => Math.hypot(x.p.v[0], x.p.v[2]) > 1.5], [T.tilt, x => num(x.p.tilt, 1) + '°', x => x.p.tilt > 5], [T.fuelLeft, x => num(x.d.prop / 1e3, 1) + ' ' + T.t, x => x.d.prop <= 0]];
    $e('table').innerHTML = `<thead><tr><th></th><th>${g.you}</th><th>${g.auto}</th></tr></thead><tbody>` + V.map(([a, f, b]) => `<tr><td>${a}</td><td class="${b(me) ? 'x' : ''}">${nb(f(me))}</td><td class="${b(au) ? 'x' : ''}">${nb(f(au))}</td></tr>`).join('') + '</tbody>';
    const ra = au.d.ok ? '★'.repeat(stars(au.d, au.p)) : ''; $e('.auto').textContent = (au.d.ok ? g.autoRow.ok + ' ' + ra : g.autoRow.bad) + (G.best ? '. ' + (G.rec ? g.record : g.best(G.best[0], num(G.best[1] / 1e3, 1))) : '') + (G.best || !ra ? '.' : ''); $('eShare').textContent = g.share; $('eLink').hidden = true; e.hidden = false; A.layout(); if (G.keys) $('eAgain').focus({ preventScroll: true });
  }
  $('eAgain').onclick = () => start(); $('eNew').onclick = () => { cfg.seed = 0; G.day1 = null; start(); }; $('eMenu').onclick = () => { el.end.hidden = true; A.home(); }; $('eAuto').onclick = () => { const s = G.sc; stop(); A.show(s, link('') + '&auto=1'); };
  $('eShare').onclick = async () => { const u = link(location.origin + location.pathname); let ok = false; try { await navigator.clipboard.writeText(u); ok = true; } catch { const i = $('eLink'); i.hidden = false; i.value = u; i.select(); try { ok = document.execCommand('copy'); } catch {} if (ok) i.hidden = true; } $('eShare').textContent = ok ? g.copied : g.copyFail; };

  return Object.assign(G, { inp, control, tick, start, stop, pause, sheet, link,
    set(c) { if (WEATHER.includes(c.w)) cfg.w = c.w; if (c.f === 'none' || c.f === 'random' || FAULT_KEYS.includes(c.f)) cfg.f = c.f; if (MODES.includes(c.m)) cfg.m = c.m; if (c.seed > 0 && c.seed < 4294967296) { cfg.seed = Math.floor(c.seed); G.linked = true; } },
    home() { G.on = false; G.dirty = false; if (!G.linked) cfg.seed = 0; el.hud.hidden = el.end.hidden = el.mark.hidden = el.spot.hidden = true; cls(el.cap, 'on', false); sheet(true); },
    camera(S, dt, asp) { const c = G.cam.update({ pos: S.pos, up: S.up }, dt, { powered: inp.ignite, held: Math.hypot(inp.x, inp.y) > .08, aspect: asp, mark: G.arr }); inp.view = c.view; return c; },
    layout() { mw = el.map.clientWidth; mp = Math.min(2, devicePixelRatio || 1); if (mw && el.map.width !== Math.round(mw * mp)) el.map.width = el.map.height = Math.round(mw * mp); const H = innerHeight, port = innerWidth < H; if (!el.end.hidden) { const b = el.end.getBoundingClientRect(); return b.top > H * .3 ? [0, H - b.top] : [0, 0]; } if (G.sheet && !G.on) { const b = el.home.getBoundingClientRect(); return b.top > H * .3 ? [0, H - b.top] : [0, 0]; } if (el.hud.hidden) return [0, 0]; const s = el.strip.getBoundingClientRect(); const pad = H < 480 ? 16 : 10; return port ? [s.bottom, H - el.lever.getBoundingClientRect().top + (G.learn ? 76 : 0)] : s.top < H / 2 ? [s.bottom, 40] : [0, H - s.top + pad]; } });
}
