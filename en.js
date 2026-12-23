/* English version: ?lang=ru|en, otherwise the browser language. app.js writes Russian text, this file translates it before it is painted. */
(() => {
const LANG = new URLSearchParams(location.search).get('lang') || (/^(ru|be|uk|kk)/i.test(navigator.language) ? 'ru' : 'en');
if (LANG === 'ru') return;
document.documentElement.lang = 'en';
const EN = {
'Посадка Starship на башню': 'Starship tower catch', 'Посадка Starship': 'Starship catch', 'Трёхмерная сцена посадки корабля Starship на башню': '3D scene of Starship landing on the tower',
'День': 'Day', 'Закат': 'Sunset', 'Звук': 'Sound', 'О модели': 'About', 'Закрыть': 'Close', 'Приборы и управление': 'Instruments and controls',
'Скорость': 'Speed', 'Высота': 'Altitude', 'Ветер': 'Wind', 'Наклон': 'Tilt', 'Топливо': 'Propellant', 'Двигатели': 'Engines', 'км/ч': 'km/h', 'м': 'm', 'Время полёта': 'Flight time',
'Пауза': 'Pause', 'Продолжить': 'Play', 'Повторить': 'Replay', 'Скорость показа': 'Playback speed', 'Камера': 'Camera', 'Условия полёта': 'Flight conditions', 'Новый полёт': 'New flight',
'Любые условия': 'Any conditions', 'Спокойно': 'Calm', 'Отказ двигателя': 'Engine failure', 'Мало топлива': 'Low propellant', 'За пределом': 'Beyond limits',
'Трансляция': 'Broadcast', 'С башни': 'Tower', 'С корабля': 'Onboard', 'Свободная': 'Free',
'Падает брюхом вниз': 'Belly-down fall', 'Переворот': 'Flip', 'Торможение': 'Braking', 'Подход к рукам': 'Approach', 'Руки смыкаются': 'Arms closing', 'Пойман': 'Caught', 'Корабль потерян': 'Ship lost', 'Падает': 'Falling',
'Запуск двигателей': 'Ignition', 'Вертикально': 'Vertical', 'Руки': 'Arms', 'Ловля': 'Catch', 'Неудача': 'Failure',
'Дальше на двух двигателях': 'Continuing on two engines', 'Дальше на одном двигателе': 'Continuing on one engine', 'Руки башни смыкаются': 'The tower arms are closing',
'Скорость вниз': 'Speed down', 'Скорость вбок': 'Speed sideways', 'Топлива осталось': 'Propellant left', 'предел 2,5': 'limit 2.5', 'предел 1,5': 'limit 1.5', 'предел 5°': 'limit 5°',
'Топливо кончилось раньше, чем корабль дошёл до рук. Без тяги он упал на площадку.': 'The propellant ran out before the ship reached the arms. With no thrust it fell on the pad.',
'Корабль не успел погасить скорость и ударился о землю.': 'The ship could not slow down in time and hit the ground.',
'Корабль снесло к башне, корпус задел её конструкцию.': 'The ship drifted into the tower and the hull hit it.',
'Корпус задел руку башни: корабль подошёл мимо просвета между руками.': 'The hull hit an arm: the ship missed the gap between the arms.',
'Корабль слишком быстро вращался в момент касания.': 'The ship was rotating too fast at contact.',
'Корабль слишком долго висел рядом с башней и не решился на ловлю.': 'The ship hovered near the tower for too long and never committed to the catch.',
'Корабль висит на упорах между руками башни.': 'The ship hangs on its catch pins between the tower arms.',
'Не поймал: упал на землю': 'Missed: hit the ground', 'Не поймал: задел башню': 'Missed: hit the tower', 'Не поймал: задел руку': 'Missed: hit an arm', 'Не поймал: мимо рук': 'Missed the arms',
'Не поймал: слишком быстро': 'Missed: too fast', 'Не поймал: снесло вбок': 'Missed: drifting sideways', 'Не поймал: большой наклон': 'Missed: too much tilt', 'Не поймал: вращение': 'Missed: rotating',
'Не поймал: развернуло': 'Missed: wrong heading', 'Не поймал: не хватило времени': 'Missed: out of time',
'Собираю корабль и башню…': 'Building the ship and the tower…', 'Файлы страницы не загрузились. Обновите страницу.': 'The page files did not load. Please refresh.',
'Браузер не поддерживает WebGL2. Откройте страницу в свежем Safari или Chrome.': 'This browser does not support WebGL2. Open the page in a recent Safari or Chrome.',
'Что здесь настоящее, а что допущение': 'What is real here and what is assumed',
'Полёт не записан заранее. Симулятор считает силы 200 раз в секунду, автопилот 50 раз в секунду читает датчики с шумом и командует двигателями, закрылками и руками башни. Номер и тип полёта он не знает.': 'The flight is not recorded in advance. The simulator computes the forces 200 times a second. The autopilot reads noisy sensors 50 times a second and commands the engines, flaps and tower arms. It does not know the number or type of the flight.',
'Из открытых данных': 'From public data',
'Корабль: длина около 52 м, диаметр 9 м, три обычных двигателя Raptor и три вакуумных. Вакуумные при посадке не работают.': 'Ship: about 52 m long, 9 m in diameter, three sea-level Raptor engines and three vacuum ones. The vacuum engines are not used for landing.',
'Башня высотой 146 м, руки смыкаются вокруг корабля, и он повисает на упорах.': 'The tower is 146 m tall. Its arms close around the ship, which then hangs on its catch pins.',
'Порядок посадки: падение брюхом вниз, запуск трёх двигателей, переворот, затем два двигателя, потом один.': 'Landing sequence: belly-down fall, three engines start, flip, then two engines, then one.',
'Корабль впервые поймали 14 ноября 2026 года в 15-м полёте (Ship 42). 22 декабря 2026 года в 16-м полёте поймали Ship 43.': 'A ship was first caught on 14 November 2026, on Flight 15 (Ship 42). Ship 43 was caught on 22 December 2026, on Flight 16.',
'Допущения модели': 'Assumptions',
'Сухая масса 120 т, запас топлива 19–33 т, тяга и дросселирование двигателей, аэродинамика корпуса и закрылков.': 'Dry mass of 120 t, 19–33 t of propellant, engine thrust and throttling, aerodynamics of the hull and flaps.',
'Размеры рук, высота ловли 95 м и пределы: вниз до 2,5 м/с, вбок до 1,5 м/с, наклон до 5°.': 'Arm dimensions, the 95 m catch height and the limits: 2.5 m/s down, 1.5 m/s sideways, 5° of tilt.',
'Ветер, порывы, отказы двигателей и стартовая точка на высоте около 3 км.': 'Wind, gusts, engine failures and the starting point about 3 km up.',
'Берег, лагуна, постройки, погода, дым и форма факела нарисованы по фотографиям площадки, без точных размеров.': 'The shore, lagoon, buildings, weather, smoke and plume shape are drawn from photos of the site, without exact dimensions.',
'После касания упоров и после неудачи движение и взрыв показаны условно: симулятор на этом заканчивается.': 'The motion after the catch and the crash with its explosion are only illustrative: the simulator stops at that point.',
'Условие «За пределом»': 'The “Beyond limits” condition',
'Автопилот настроен на условия симулятора и почти не промахивается. Чтобы увидеть неудачу, выберите «За пределом»: там ураганный ветер или почти пустые баки, которых в обычных полётах нет.': 'The autopilot is tuned for the simulator’s conditions and almost never misses. To see a failure, choose “Beyond limits”: hurricane wind or nearly empty tanks, which normal flights do not have.',
'Источник': 'Source', 'Википедия: статьи о 15-м и 16-м полётах Starship, о корабле и о площадке Starbase. Это не проект SpaceX.': 'Wikipedia articles on Starship flights 15 and 16, the ship and Starbase. This is not a SpaceX project.'
};
const RX = [
[/Полёт № (\d+), /, 'Flight $1, '], [/сильный ветер/, 'strong wind'], [/ураган ([\d,]+ м\/с), вне расчёта/, 'hurricane $1, outside the design range'], [/баки почти пусты, вне расчёта/, 'tanks nearly empty, outside the design range'],
[/спокойно/, 'calm'], [/отказ двигателя/, 'engine failure'], [/мало топлива/, 'low propellant'], [/, ветер/, ', wind'],
[/Двигатель (\d) /, 'Engine $1 '], [/не запустился/, 'did not start'], [/погас/, 'shut down'], [/, но корабль сел на упоры\./, ', but the ship landed on its catch pins.'], [/: тяги нет/, ': no thrust'], [/: остаётся один/, ': one left'], [/: остаются два/, ': two left'],
[/Топливо кончилось перед самой ловлей\./, 'The propellant ran out just before the catch.'], [/^Топливо кончилось/, 'Out of propellant'], [/тяги нет/, 'no thrust'],
[/Упоры прошли мимо рук: корабль сместился на (\S+) м вдоль рук\./, 'The pins missed the arms: the ship was $1 m off along the arms.'],
[/Корабль опускался со скоростью (\S+) м\/с\. Руки выдерживают до 2,5 м\/с\./, 'The ship was descending at $1 m/s. The arms can take up to 2.5 m/s.'],
[/Корабль сносило вбок со скоростью (\S+) м\/с\. Допустимо до 1,5 м\/с\./, 'The ship was drifting sideways at $1 m/s. The limit is 1.5 m/s.'],
[/Наклон при касании (\S+)°, допустимо до 5°\. Упоры не легли на руки ровно\./, 'Tilt at contact was $1°, the limit is 5°. The pins did not settle evenly on the arms.'],
[/Корабль развернуло на (\S+)° вокруг оси, упоры не попали на руки\./, 'The ship was turned $1° about its axis and the pins missed the arms.'],
[/Не получилось запустить сцену: /, 'Could not start the scene: '], [/м([\u2060]?\/[\u2060]?)с/g, 'm$1s'], [/ из 3/, ' of 3'], [/([\d])([ \u00a0])т$/, '$1$2t'], [/(\d),(\d)/g, '$1.$2']
];
const cyr = /[а-яё]|\d,\d/i, norm = s => s.replace(/\u00a0/g, ' ').trim();
const tx = s => { if (!cyr.test(s)) return s; const k = norm(s); if (EN[k] !== undefined) return s.replace(s.trim(), () => EN[k]); for (const [a, b] of RX) s = s.replace(a, b); return s; };
const node = n => {
  if (n.nodeType === 3) { if (/^(STYLE|SCRIPT)$/.test(n.parentNode?.nodeName)) return; const v = tx(n.data); if (v !== n.data) n.data = v; return; }
  if (n.nodeType !== 1) return;
  const a = n.getAttribute('aria-label'); if (a) { const v = tx(a); if (v !== a) n.setAttribute('aria-label', v); }
  n.childNodes.forEach(node);
};
document.title = tx(document.title); node(document.body);
new MutationObserver(L => { for (const m of L) if (m.type === 'childList') m.addedNodes.forEach(node); else node(m.target); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
window.__tx = tx;
})();
