import { tecla } from './teclas.js';
import { pantalla } from './pantalla.js';
import { carga } from './alivio.js';
import { countdownTick } from './sound.js';
import { WEAPONS, isShort, weaponOf as built, WOUND, wrapTime } from './shared.js';
import * as T from 'three';
import { settings } from './settings.js';
import { $, touch, ctl, handHeld } from './controls.js';
import { SUPPLY } from './liberation/suministros.js';
import { city, docks, piers, coast, LETTERS, bounds, desert, pointLabels, points, bases, height } from './map.js';
import { plate, SHEET } from './carto.js';
import { doorNear } from './openings.js';
import { placas } from './codec.js';
import { placaDe } from './progreso-ui.js';
import { overturned, BOARD_SPEED, zoneRadius, MATCH_TIME, USE_RADIUS, JEEP_HP, kindOf, isQuad, isTruck, isCargo, GUNNER, ROLES, MEDIC, DRAG, gunSeat, heavyArmor, mayBoard, ROCKET } from './shared.js';
// Rivales marcados por un tirador del equipo: id -> hasta cuándo (ms).
const marks = new Map();
let tipSaid = '',
  tipAt = 0;
export const spotted = (id, dur) => marks.set(id, performance.now() + dur * 1000);
const glyph = (q) => ROLES[q.role ?? 0]?.glyph || '';
const isMarked = (q, t) => (marks.get(q.id) || 0) > t && q.hp > 0;
const tint = ['#84d5fa', '#ff9e71'],
  team = ['AZUL', 'ÁMBAR'],
  white = '#f4f2e8';
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const color = (i) => tint[i] || white;
function flag(i) {
  return '<div class="flag" style="--c:' + color(-1) + '"><span>' + LETTERS[i] + '</span></div>';
}
// Letras de las zonas en el mundo: último tiro propio, para apagarlas en pleno combate.
let fullAt = 0;
let ammoSeen = 0,
  gunSeen = -1,
  shotAt = -1e9,
  zoneRem = 0;
const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
const tags = [],
  labels = [],
  view = new T.Vector3();
if (coast) {
  $('territory').classList.add('many');
  $('map').width = $('map').height = 1000;
}
for (let i = 0; i < points.length; i++) {
  $('territory').insertAdjacentHTML('beforeend', flag(i));
  tags[i] = document.createElement('div');
  tags[i].className = 'zone';
  tags[i].innerHTML = flag(i) + '<span></span>';
  $('tags').append(tags[i]);
}
const letters = new Map();
function letterOf(s, size, color) {
  const key = s + size + color;
  let c = letters.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  const g = c.getContext('2d'),
    font = '800 ' + size * 3 + 'px Narrow';
  g.font = font;
  c.width = Math.ceil(g.measureText(s).width) + 6;
  c.height = Math.ceil(size * 4);
  g.font = font;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.fillText(s, c.width / 2, size * 3);
  if (letters.size > 160) letters.clear();
  letters.set(key, c);
  return c;
}
function drawMap(state, p, big) {
  let c = big ? $('map') : $('mini'),
    x = c.getContext('2d'),
    k = big ? (coast ? Math.min(c.width, c.height) / (2.06 * bounds.x) : city ? Math.min(c.width / (2.14 * bounds.x), c.height / (2.14 * bounds.z)) : 1.4634) : coast ? 0.8 : city ? 1.6 : 1.13,
    em = big ? 1.25 : 1,
    // En el istmo el mapa abarca mucho más: los signos se agrandan para leerse igual.
    u = coast ? (big ? 2.6 : 1.35) : city ? (big ? 0.45 : 0.75) : 1, // en el mapa grande los carteles y las flechas se agrandan
    now = performance.now();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#121a18';
  x.fillRect(0, 0, c.width, c.height);
  x.translate(c.width / 2, c.height / 2);
  x.scale(k, k);
  if (!big) {
    x.rotate(p.yaw);
    x.translate(-p.x, -p.z);
  }
  x.drawImage(plate, -SHEET.x, -SHEET.z, 2 * SHEET.x, 2 * SHEET.z);
  function dot(pt, r, color) {
    x.beginPath();
    x.fillStyle = color;
    x.arc(pt.x, pt.z, r, 0, 6.2832);
    x.fill();
  }
  function text(pt, s, size, color, dy = 0) {
    if (!big) {
      // El radar repite siempre las mismas letras: se dibujan una vez y se pegan.
      const g = letterOf(s, size, color);
      x.save();
      x.translate(pt.x, pt.z);
      x.rotate(-p.yaw);
      x.scale(u, u);
      x.drawImage(g, -g.width / 6, dy - size, g.width / 3, g.height / 3);
      return void x.restore();
    }
    x.save();
    x.translate(pt.x, pt.z);
    if (!big) x.rotate(-p.yaw);
    x.scale(u, u);
    x.textAlign = 'center';
    x.font = '800 ' + size * em + 'px Narrow';
    x.fillStyle = color;
    x.fillText(s, 0, dy);
    x.restore();
  }
  // Zonas: rombo con el color del dueño y un anillo con el avance de la captura.
  points.forEach((pt, i) => {
    const a = state.points[i],
      col = color(a.owner),
      pulse = a.contested ? 0.5 + 0.5 * Math.sin(now / 120) : 0;
    x.save();
    x.translate(pt.x, pt.z);
    if (!big) x.rotate(-p.yaw);
    x.fillStyle = col + '30';
    x.beginPath();
    x.arc(0, 0, zoneRadius(pt), 0, 6.2832);
    x.fill();
    x.lineWidth = 2;
    x.strokeStyle = a.contested ? 'rgba(255,90,60,' + (0.4 + 0.6 * pulse) + ')' : col + '99';
    x.stroke();
    if (Math.abs(a.progress) > 0.01 && Math.abs(a.progress) < 1) {
      x.strokeStyle = tint[a.progress > 0 ? 1 : 0];
      x.lineWidth = 3;
      x.beginPath();
      x.arc(0, 0, zoneRadius(pt), -1.5708, -1.5708 + Math.abs(a.progress) * 6.2832);
      x.stroke();
    }
    x.scale(u, u);
    x.rotate(0.7854);
    x.fillStyle = '#10171a';
    x.fillRect(-8.5, -8.5, 17, 17);
    x.fillStyle = col;
    x.fillRect(-7, -7, 14, 14);
    x.restore();
    text(pt, LETTERS[i], 13 / em, '#10171a', 4.5);
    if (big) text(pt, pt.name.toUpperCase(), 9, white, coast && i === 9 ? -13 : coast && i === 10 ? 34 : 28);
  });
  if (coast && state.port) {
    points.forEach((pt, i) => {
      const a = state.points[i];
      if (a.owner === p.team) text(pt, '■ ' + Math.floor(a.supply || 0), 8.5, a.supply >= SUPPLY.spawn ? '#ffd98a' : '#8f978f', big ? (i === 9 ? -25 : i === 10 ? 45 : 39) : 25);
    });
    text({ x: bases[p.team].x, z: bases[p.team].z }, '■ ' + state.port[p.team], 9, '#ffd98a', 15);
  }
  bases.forEach((b, i) => {
    x.save();
    x.setLineDash([3, 3]);
    x.strokeStyle = color(i) + 'aa';
    x.lineWidth = 1.2;
    x.beginPath();
    x.arc(b.x, b.z, 20, 0, 6.2832);
    x.stroke();
    x.restore();
    text(b, 'BASE', 9, color(i), 3);
  });
  for (let v of state.vehicles)
    if (v.hp > 0 && v.team === p.team) {
      const big = (v.kind === 1 ? 1.6 : 1) * u * 0.9;
      x.fillStyle = '#1b1d16';
      x.fillRect(v.x - 5 * big, v.z - 4 * big, 10 * big, 8 * big);
      x.fillStyle = tint[v.team];
      x.fillRect(v.x - 4 * big, v.z - 3 * big, 8 * big, 6 * big);
    }
  // Compañeros: flecha con su rumbo; los de la escuadra en verde y un poco más grandes.
  for (let other of state.players)
    if (other.team === p.team && other.id !== p.id && other.hp > 0) {
      const mate = squadMate(p, other),
        r = (mate ? 4.6 : 3.4) * em * u;
      x.save();
      x.translate(other.x, other.z);
      x.rotate(-(other.yaw || 0));
      x.beginPath();
      x.moveTo(0, -r * 1.5);
      x.lineTo(r, r);
      x.lineTo(-r, r);
      x.closePath();
      x.fillStyle = mate ? '#a8ee91' : tint[p.team];
      x.strokeStyle = '#0d1412';
      x.lineWidth = 1;
      x.fill();
      x.stroke();
      x.restore();
    }
    else if (other.team !== p.team && isMarked(other, now)) {
      // Marcado por el tirador: rombo rojo con un anillo que late.
      const k = 1 + 0.35 * Math.sin(now / 160);
      x.strokeStyle = '#ff6b4a';
      x.lineWidth = 1.4;
      x.beginPath();
      x.arc(other.x, other.z, 6.5 * k, 0, 6.2832);
      x.stroke();
      dot(other, 3.6, '#ff6b4a');
    }
  for (const m of threats)
    if (now - m.t < 2600) {
      const a = 1 - (now - m.t) / 2600;
      x.save();
      x.translate(m.x, m.z);
      if (!big) x.rotate(-p.yaw);
      x.strokeStyle = 'rgba(255,80,60,' + a + ')';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(-4, -4);
      x.lineTo(4, 4);
      x.moveTo(4, -4);
      x.lineTo(-4, 4);
      x.stroke();
      x.restore();
    }
  x.translate(p.x, p.z);
  x.rotate(-p.yaw);
  x.scale(u, u);
  if (!big) {
    // Cono de visión propio.
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 60);
    g.addColorStop(0, 'rgba(244,242,232,.28)');
    g.addColorStop(1, 'rgba(244,242,232,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, 0);
    x.arc(0, 0, 60, -1.5708 - 0.55, -1.5708 + 0.55);
    x.closePath();
    x.fill();
  }
  x.beginPath();
  x.moveTo(0, -10);
  x.lineTo(6, 6);
  x.lineTo(0, 3);
  x.lineTo(-6, 6);
  x.closePath();
  x.fillStyle = '#efb85c';
  x.fill();
  x.strokeStyle = '#19221f';
  x.lineWidth = 1.3;
  x.stroke();
}
function project(el, target, cam, h) {
  view.set(target.x, target.y ?? height(target.x, target.z), target.z);
  view.y += h;
  view.project(cam);
  if (view.z > 1 || view.z < 0 || Math.abs(view.x) > 1.06 || Math.abs(view.y) > 1) return false;
  // Se corre con translate: moverlo así no vuelve a acomodar ni a pintar la página.
  const s = sign(el),
    x = ((view.x + 1) * pantalla.w) / 2,
    y = ((1 - view.y) * pantalla.h) / 2;
  if (Math.abs(x - s.x) > 0.25 || Math.abs(y - s.y) > 0.25) el.style.translate = (s.x = +x.toFixed(1)) + 'px ' + (s.y = +y.toFixed(1)) + 'px';
  return true;
}
// Lo último que se le puso a cada cartel del mundo: solo se escribe en la página lo que cambia.
const signs = new WeakMap();
function sign(el) {
  let s = signs.get(el);
  if (!s) signs.set(el, (s = { x: 1e9, y: 1e9, on: !el.hidden, op: -1, tint: '' }));
  return s;
}
function put(el, on) {
  const s = sign(el);
  if (s.on !== on) el.hidden = !(s.on = on);
}
function fade(el, v) {
  const s = sign(el);
  if (Math.abs(s.op - v) > 0.02 || (v === 0 && s.op)) el.style.opacity = s.op = +v.toFixed(2);
}
function dye(el, c) {
  const s = sign(el);
  if (s.tint !== c) el.style.color = s.tint = c;
}
const namesSQ=['Alfa','Bravo','Charlie','Delta'];
const squadMate=(p,q)=>p.squad!=null&&p.team===q.team&&p.squad===q.squad;
// Insignia al lado del nombre: el rango o, en Liberation, el grado de esta partida. Los bots no llevan.
const insigniaDe = (id) => {
  const q = placas.get(id);
  return q ? placaDe(q.rango, coast ? q.grado : 0) : '';
};
// Resumen al terminar: puntaje y los tres mejores de la partida.
let finalFor = '';
function finalBoard(state, me) {
  const top = [...state.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).slice(0, 3),
    esc = (s) => String(s).replace(/[<&>"]/g, (c) => '&#' + c.charCodeAt(0) + ';'),
    rank = [...state.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).findIndex((q) => q.id === me.id) + 1;
  $('final').innerHTML =
    '<div class="fs"><b style="color:var(--blue)">' + state.scores[0] + '</b><i></i><b style="color:var(--red)">' + state.scores[1] + '</b></div>' +
    '<div class="tops">' + top.map((q, i) => '<div class="t' + (q.id === me.id ? ' me' : '') + '" style="--c:' + color(q.team) + ';--i:' + i + '"><em>' + (insigniaDe(q.id) || i + 1) + '</em><b>' + glyph(q) + ' ' + esc(q.name) + '</b><span>' + q.kills + ' bajas · ' + q.deaths + ' muertes</span></div>').join('') + '</div>' +
    (rank > 3 ? '<p>Quedaste ' + rank + '.º de ' + state.players.length + ' · ' + me.kills + ' bajas · ' + me.deaths + ' muertes</p>' : '');
}
// Estado de la partida para el menú de pausa.
export function matchCard(state, me) {
  const secs = Math.ceil(state.left ?? 0),
    lead = state.scores[me.team] - state.scores[1 - me.team],
    best = Math.max(1, ...state.scores),
    names = pointLabels;
  return (
    '<div class="mcTime"><b>' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + '</b><span>' + (state.phase === 'waiting' ? 'ESPERANDO RIVALES' : lead > 0 ? 'VAN GANANDO POR ' + lead : lead < 0 ? 'VAN PERDIENDO POR ' + -lead : 'EMPATADOS') + '</span></div>' +
    [0, 1].map((i) => '<div class="mcBar" style="--c:' + color(i) + ';--v:' + state.scores[i] / best + '"><span>' + team[i] + (me.team === i ? ' · VOS' : '') + '</span><i><u></u></i><b>' + state.scores[i] + '</b></div>').join('') +
    '<div class="mcZones">' + state.points.map((pt, i) => '<div style="--c:' + (pt.owner < 0 ? '#9aa39b' : color(pt.owner)) + '"><b>' + LETTERS[i] + '</b><span>' + (names?.[i] ?? '') + '</span></div>').join('') + '</div>' +
    '<div class="mcMe"><div><b>' + me.kills + '</b>BAJAS</div><div><b>' + me.deaths + '</b>MUERTES</div><div><b>' + (me.kills / Math.max(1, me.deaths)).toFixed(1) + '</b>PROMEDIO</div></div>'
  );
}
function scoreboard(state, me) {
  const list = $('list');
  list.replaceChildren();
  for (let i = 0; i < 2; i++) {
    let rows = document.createElement('div');
    list.append(rows);
    const add = (s, type, accent) => {
      let x = document.createElement(type);
      x.textContent = s;
      if (accent) x.style.color = accent;
      rows.append(x);
    };
    for (let key of [team[i] + '   /   ' + state.scores[i] + ' PTS', 'B', 'M']) add(key, 'b', color(i));
    for (let p of state.players.filter((p) => p.team === i).sort((a, b) => a.squad-b.squad || b.kills-a.kills)) {
      const active = me.id === p.id ? '#efb85c' : p.hp === 0 ? '#969f9b' : '';
      add((me.id === p.id ? '▸ ' : '') + (p.squad==null?'':namesSQ[p.squad][0]+' · ') + glyph(p) + ' ' + p.name, 'span', active);
      const ins = insigniaDe(p.id);
      if (ins) rows.lastChild.insertAdjacentHTML('afterbegin', ins);
      add(p.kills, 'span', active);
      add(p.deaths, 'span', active);
    }
  }
  if (coast && placas.size) {
    const nota = document.createElement('div');
    nota.className = 'pgNota';
    nota.textContent = 'I a XII es el grado de esta partida: arranca de cero en cada una.';
    list.lastChild.append(nota);
  }
}
// ---------------------------------------------------------------------------------------------
// Estado de los avisos. Todo lo que anima se dispara con clases (CSS hace el trabajo) y solo
// se escribe en el DOM cuando el valor cambia.
let secsWas = -1;
let message = '',
  shown = '',
  tone = '',
  expires = 0,
  lastMap = 0,
  hitTime = -1,
  hitKind = '',
  headAt = -1,
  damage = -1,
  threats = [],
  dirs = [],
  spread = 0,
  last = null,
  lastT = 0,
  ghost = 100,
  ghostHold = 0,
  hpWas = 100,
  scoreWas = [-1, -1],
  flagFlash = points.map(() => 0),
  streak = 0,
  streakT = 0,
  fallen = null,
  respawnMax = 1;
const place = (i) => pointLabels[i] || points[i].name.toUpperCase(),
  cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
  streakName = ['', 'BAJA', 'DOBLE BAJA', 'TRIPLE BAJA'];
export function note(text, t = '') {
  message = text;
  tone = t;
  expires = performance.now() + 3300;
}
// Arma de una baja: ícono y nombre corto para la lista de bajas y la pantalla de caída.
function weaponOf(m, state) {
  if (m.weapon === 1) return ['grenadeIcon', 'GRANADA'];
  if (m.weapon === 2) return ['shellIcon', 'CAÑÓN'];
  if (m.weapon === 3) return ['coaxIcon', 'COAXIAL'];
  if (m.weapon === 4) return ['rocketIcon', 'LC-90'];
  if (m.weapon === 5) return ['heavyIcon', 'PESADA 12,7'];
  if (m.weapon === -1) return ['boomIcon', 'VEHÍCULO'];
  if (m.weapon === -2) return ['crashIcon', 'CHOQUE'];
  if (m.weapon === -3) return ['crashIcon', 'ATROPELLO'];
  if (m.weapon === -5) return ['fallIcon', 'CAÍDA'];
  if (m.weapon === -4) return ['dropIcon', 'DESANGRADO'];
  const g = state?.players.find((q) => q.id === m.killer)?.gun ?? 0;
  return [g === 5 ? 'knifeIcon' : isShort(g) ? 'pistolIcon' : 'rifleIcon', WEAPONS[g]?.name || ''];
}
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}
function feed(m, state, myId) {
  const who = (id) => state?.players.find((q) => q.id === id),
    k = who(m.killer),
    v = who(m.victim),
    [ic, name] = weaponOf(m, state),
    row = document.createElement('div'),
    part = (q, fallback) => {
      const b = document.createElement('b');
      b.textContent = q?.name || fallback;
      b.style.color = q ? (q.id === myId ? 'var(--gold)' : color(q.team)) : white;
      return b;
    };
  row.className = 'k';
  row.dataset.t = performance.now();
  if (m.killer === myId || m.victim === myId) row.classList.add('mine');
  const self = m.killer === m.victim || m.weapon === -2;
  if (!self) row.append(part(k, 'Soldado'));
  const w = document.createElement('span');
  w.append(icon(ic));
  if (name || m.note) {
    const small = document.createElement('small');
    small.textContent = m.note || name;
    w.append(small);
  }
  row.append(w, part(v, 'Soldado'));
  const log = $('log');
  log.prepend(row);
  while (log.children.length > 4) log.lastElementChild.remove();
}
// Reanimación en la lista de bajas: médico ✚ compañero.
function revived(m, state, myId) {
  const who = (id) => state?.players.find((q) => q.id === id),
    row = document.createElement('div'),
    name = (q) => {
      const b = document.createElement('b');
      b.textContent = q?.name || 'Soldado';
      b.style.color = q?.id === myId ? 'var(--gold)' : '#a8ee91';
      return b;
    },
    w = document.createElement('span'),
    small = document.createElement('small');
  row.className = 'k revive';
  row.dataset.t = performance.now();
  if (m.id === myId || m.to === myId) row.classList.add('mine');
  w.append(icon('medIcon'));
  small.textContent = 'REANIMÓ';
  w.append(small);
  row.append(name(who(m.id)), w, name(who(m.to)));
  const log = $('log');
  log.prepend(row);
  while (log.children.length > 4) log.lastElementChild.remove();
}
function replay(el, c) {
  el.classList.remove(c);
  void el.offsetWidth;
  el.classList.add(c);
}
// ---------- Suministros (istmo) ----------
// Elegir dónde reaparecer: la base o un sector propio con carga. Con número en PC, tocando en el celular.
let spawnAt = -1,
  spawnList = [],
  spawnKey = '',
  tellSpawn = () => {};
const choose = (n) => {
  const o = spawnList[n];
  if (!o || o.off) return;
  spawnAt = o.i;
  spawnKey = '';
  tellSpawn(spawnAt);
};
export const wireSpawn = (send) => ((tellSpawn = send), choose);
function spawnPanel(state, p, open) {
  const box = $('spawnPick');
  show(box, open);
  if (!open) return void (spawnKey = '');
  // Los propios que ahora no sirven (vacíos o en disputa) se muestran apagados, con el motivo.
  const mine = state.points.map((pt, i) => ({ i, pt, off: pt.contested ? 'EN DISPUTA' : pt.supply < SUPPLY.spawn ? 'SIN SUMINISTROS' : '' })).filter(({ pt }) => pt.owner === p.team),
    can = mine.filter((o) => !o.off);
  can.sort((a, b) => dist(points[a.i], p) - dist(points[b.i], p));
  const room = touch ? 4 : 6;
  spawnList = [{ i: -1 }, ...can.slice(0, room)];
  // El elegido se perdió: vuelve a la base.
  if (spawnAt >= 0 && !can.some((o) => o.i === spawnAt)) (spawnAt = -1), tellSpawn(-1);
  if (spawnAt >= 0 && !spawnList.some((o) => o.i === spawnAt)) spawnList[spawnList.length - 1] = can.find((o) => o.i === spawnAt);
  spawnList.push(...mine.filter((o) => o.off).slice(0, Math.max(0, room + 1 - spawnList.length)));
  const key = spawnAt + '|' + spawnList.map((o) => o.i + ':' + (o.off || (o.pt ? Math.floor(o.pt.supply / 10) : ''))).join();
  if (key === spawnKey) return;
  spawnKey = key;
  const row = box.lastElementChild;
  row.replaceChildren(
    ...spawnList.map((o, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = o.i === spawnAt ? 'on' : '';
      b.disabled = !!o.off;
      const far = Math.round(dist(o.i < 0 ? bases[p.team] : points[o.i], p));
      b.innerHTML = (touch ? '' : '<kbd>' + (n + 1) + '</kbd>') + '<b>' + (o.i < 0 ? 'BASE' : points[o.i].name.toUpperCase()) + '</b><small>' + (o.off || (o.pt ? '■ ' + Math.floor(o.pt.supply) + '  ·  ' : '') + far + ' m') + '</small>';
      b.onclick = () => choose(n);
      return b;
    }),
  );
}
// Cartel del muelle de carga y del barco, y caja de carga del camión.
const dockTag = document.createElement('div');
dockTag.className = 'dockTag';
dockTag.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5v9l-9 4-9-4zM3 8l9 4 9-4M12 12v9"/></svg><span></span>';
function supplyHud(state, p, vehicle, driver, cam, ads) {
  const bar = $('supplyBar');
  show(bar, !!state.port);
  if (!state.port) return;
  const wait = Math.ceil((SUPPLY.dock - state.seaTime + SUPPLY.every) % SUPPLY.every);
  txt(bar.children[1], state.port[p.team]);
  txt(bar.children[2], wait <= 32 ? 'BARCO LLEGANDO' : 'BARCO ' + Math.floor(wait / 60) + ':' + String(wait % 60).padStart(2, '0'));
  cls(bar, 'near', wait <= 32);
  const box = $('cargoBox'),
    mine = isCargo(vehicle) && p.seat === 0; // al acompañante se le pisaba con BAJAR
  show(box, mine);
  if (!dockTag.parentElement) $('tags').append(dockTag);
  if (!mine) return;
  const load = vehicle.load || 0,
    dock = docks[p.team],
    near = dist(dock, vehicle) < SUPPLY.reach,
    slow = Math.abs(vehicle.speed || 0) < 0.8,
    zone = points.findIndex((q, i) => state.points[i].owner === p.team && dist(q, vehicle) <= zoneRadius(q));
  txt(box.querySelector('b'), load);
  prop(box.querySelector('u'), '--w', (load / SUPPLY.truck).toFixed(3));
  cls(box, 'busy', !!vehicle.busy);
  txt(
    box.lastElementChild,
    vehicle.busy
      ? near
        ? 'CARGANDO'
        : 'DESCARGANDO'
      : near && load < SUPPLY.truck
        ? state.port[p.team] < 1
          ? 'PUERTO VACÍO · ESPERÁ AL BARCO'
          : slow
            ? 'CARGANDO'
            : 'FRENÁ PARA CARGAR'
        : zone >= 0 && load > 0
          ? state.points[zone].supply >= SUPPLY.sector
            ? 'DEPÓSITO LLENO · PROBÁ OTRO'
            : 'FRENÁ PARA DESCARGAR'
          : load > 0
            ? 'LLEVALO A UN SECTOR PROPIO'
            : 'VOLVÉ AL PUERTO A CARGAR',
  );
  if (load >= SUPPLY.truck || near) return;
  txt(dockTag.lastElementChild, 'CARGA  ·  ' + Math.round(dist(dock, p)) + ' m');
  return ads <= 0.4 && project(dockTag, dock, cam, 5);
}
export function events(m, state, myId) {
  let t = performance.now(),
    nick = (id) => state?.players.find((q) => q.id === id)?.name || 'Soldado',
    me = state?.players.find((q) => q.id === myId);
  if (m.kind === 'start') note('CONQUISTA  ·  ' + MATCH_TIME / 60 + ' MINUTOS');
  if (m.kind === 'capture') {
    const ours = me && me.team === m.team;
    note((ours ? 'TOMAMOS ' : team[m.team] + ' TOMÓ ') + place(m.point), m.team ? 'ambar' : 'azul');
    flagFlash[m.point] = t;
  }
  if (m.kind === 'shot' && m.id === myId) spread = Math.min(1, spread + (m.weapon === 1 ? 0.08 : 0.2));
  if (m.kind === 'hit') {
    hitTime = t;
    hitKind = m.kill ? 'kill' : m.head ? 'head' : '';
    if (m.head) headAt = t;
    replay($('hit'), 'on');
  }
  if (m.kind === 'hurt') {
    damage = t;
    if (m.id !== myId && Number.isFinite(m.x)) {
      dirs.push({ x: m.x, z: m.z, t, el: null, k: Math.min(1, 0.45 + (m.damage || 20) / 60) });
      threats.push({ x: m.x, z: m.z, t });
      if (threats.length > 6) threats.shift();
    }
  }
  if (m.kind === 'kill') {
    feed(m, state, myId);
    if (m.killer === myId && m.victim !== myId) {
      streak = t - streakT < 5000 ? streak + 1 : 1;
      streakT = t;
      const el = $('confirm'),
        head = t - headAt < 400;
      el.innerHTML =
        '<b>' + (streak < 4 ? streakName[streak] : 'RACHA ×' + streak) + '</b><small>' + (head ? 'A LA CABEZA  ·  ' : '') + '+2</small>';
      el.classList.toggle('head', head);
      replay(el, 'on');
    }
    if (m.victim === myId) {
      const [ic, name] = weaponOf(m, state);
      fallen = { name: m.killer === myId || m.weapon === -2 ? '' : nick(m.killer), weapon: name, ic };
    }
  }
  if (m.kind === 'revive') revived(m, state, myId);
  // Remate de un herido: la baja ya se contó, suma un punto.
  if (m.kind === 'finish') {
    if (m.killer !== m.victim) feed({ ...m, note: 'REMATÓ' }, state, myId);
    if (m.killer === myId && m.victim !== myId) {
      const el = $('confirm');
      el.innerHTML = '<b>REMATADO</b><small>+1</small>';
      el.classList.remove('head');
      replay(el, 'on');
    }
    if (m.victim === myId && m.killer !== myId) {
      const [ic, name] = weaponOf(m, state);
      fallen = { name: nick(m.killer), weapon: name, ic };
    }
  }
  if (m.kind === 'team' && m.id === myId) note('NUEVO EQUIPO  ·  ' + team[m.team], m.team ? 'ambar' : 'azul');
}
export function wipe() {
  marks.clear();
  message = shown = '';
  expires = 0;
  hitTime = damage = -1;
  threats = [];
  for (const d of dirs) d.el?.remove();
  dirs = [];
  fallen = null;
  streak = 0;
  last = null;
  $('log').replaceChildren();
}
function txt(el, val) {
  val = String(val);
  if (el.textContent !== val) el.textContent = val;
}
function html(id, val) {
  let el = $(id);
  if (el.dataset.html !== val) {
    el.innerHTML = val;
    el.dataset.html = val;
  }
}
const props = new WeakMap();
function prop(el, k, v) {
  let m = props.get(el);
  if (!m) props.set(el, (m = {}));
  if (m[k] !== v) {
    m[k] = v;
    el.style.setProperty(k, v);
  }
}
const cls = (el, c, on) => el.classList.contains(c) !== !!on && el.classList.toggle(c, !!on);
const show = (el, on) => el.hidden === !!on && (el.hidden = !on);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function hud(state, p, cam, ping, ads) {
  let t = performance.now(),
    dt = Math.min(0.1, (t - (lastT || t)) / 1000),
    live = p.hp > 0,
    driver = p.seat === 0,
    vehicle = state.vehicles.find((v) => v.id === p.vehicle);
  lastT = t;
  const game = $('game'),
    yaw = cam?.rotation?.y ?? p.yaw ?? 0;
  // Los números y textos se revisan unas veinte veces por segundo; la mira, los golpes y los carteles, en cada cuadro.
  const full = t - fullAt > (carga.flojo ? 80 : 45),
    step = Math.min(0.2, (t - fullAt) / 1000);
  if (full) {
  fullAt = t;
  prop(game, '--team', tint[p.team] || white);
  // Placa de identidad sobre la vida: equipo y clase (la escuadra va en su panel, arriba).
  html(
    'squad',
    (p.squad == null && p.role == null ? '' : '<i></i><span>' + team[p.team] + '</span>') +
      (p.role == null || !ROLES[p.role] ? '' : '<u>' + ROLES[p.role].glyph + '  ' + ROLES[p.role].name + '</u>'),
  );
  // Rumbo debajo del radar; el bisel gira para que la N marque el norte.
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  txt($('heading'), String(Math.round(deg) % 360).padStart(3, '0') + '°  ' + cardinal[Math.round(deg / 45) % 8]);
  prop($('radar'), '--yaw', (-deg).toFixed(1) + 'deg');
  // Reloj de la partida, con avisos y los últimos segundos en rojo.
  const left = state.left ?? 0,
    secs = Math.ceil(left - 0.05),
    over = state.phase === 'playing' && left <= 0;
  txt($('clock'), over ? 'TIEMPO EXTRA' : Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'));
  cls($('clock'), 'soon', state.phase === 'playing' && secs <= 60);
  cls($('clock'), 'over', over);
  cls($('clock'), 'held', state.phase === 'waiting');
  if (state.phase === 'playing' && secs !== secsWas) {
    if (secsWas > secs && secsWas - secs < 5) {
      const lead = state.scores[p.team] - state.scores[1 - p.team],
        how = lead > 0 ? 'VAMOS GANANDO' : lead < 0 ? 'VAMOS PERDIENDO' : 'EMPATADOS';
      for (const [at, text] of [[300, 'QUEDAN 5 MINUTOS'], [60, 'ÚLTIMO MINUTO'], [0, 'TIEMPO EXTRA  ·  DEFINE EL PRÓXIMO PUNTO']]) if (secsWas > at && secs <= at) note(at ? text + '  ·  ' + how : text);
      if (secs <= 10 && secs > 0) countdownTick(secs);
    }
    secsWas = secs;
  }
  const best = Math.max(100, state.scores[0], state.scores[1]);
  // Marcador: barras relativas al que va ganando, rombos con el avance de cada zona.
  for (let i = 0; i < 2; i++) {
    const side = $(i ? 'sideRed' : 'sideBlue'),
      sc = state.scores[i];
    txt($(i ? 'red' : 'blue'), sc);
    prop(side, '--fill', clamp(sc / best).toFixed(3));
    cls(side, 'mine', p.team === i);
    cls(side, 'lead', sc > state.scores[1 - i]);
    if (scoreWas[i] >= 0 && sc > scoreWas[i] && sc - scoreWas[i] >= 2) replay(side, 'bump');
    scoreWas[i] = sc;
  }
  const net = $('net');
  html(
    'net',
    state.practice
      ? '<b>LOCAL</b>'
      : '<i class="sig s' + (ping < 60 ? 4 : ping < 120 ? 3 : ping < 220 ? 2 : 1) + '"><u></u><u></u><u></u><u></u></i><b>' +
          state.players.length +
          '/32</b><small>' +
          ping +
          ' ms</small>',
  );
  }
  // Aviso central tipo sello: se vuelve a estampar cada vez que cambia.
  const want = state.phase === 'waiting' ? 'ESPERANDO RIVALES  ·  PUNTUACIÓN EN PAUSA' : t < expires ? message : state.practice && state.players.length < 2 ? 'PRÁCTICA EN SOLITARIO' : '',
    noticeEl = $('notice');
  if (want !== shown) {
    shown = want;
    txt(noticeEl, want);
    noticeEl.className = t < expires && want === message ? tone : 'calm';
    if (want) replay(noticeEl, 'stamp');
  }
  // Lista de bajas: cada fila se va sola.
  for (const row of [...$('log').children]) {
    const age = t - row.dataset.t;
    if (age > 5200) row.remove();
    else if (age > 4600) cls(row, 'out', true);
  }
  // Marca de impacto y de baja.
  const hitEl = $('hit');
  show(hitEl, hitTime > 0 && t - hitTime < (hitKind === 'kill' ? 420 : 220));
  cls(hitEl, 'kill', hitKind === 'kill');
  cls(hitEl, 'head', hitKind === 'head');
  // Daño: viñeta, flechas hacia el atacante y borde rojo con poca vida.
  $('damage').style.opacity = damage > 0 ? Math.max(0, 1 - (t - damage) / 650).toFixed(3) : 0;
  const ring = $('dirs');
  dirs = dirs.filter((d) => {
    const age = (t - d.t) / 1700;
    if (age >= 1 || !live) {
      d.el?.remove();
      return false;
    }
    if (!d.el) {
      d.el = document.createElement('i');
      ring.append(d.el);
    }
    const dx = d.x - p.x,
      dz = d.z - p.z,
      fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw),
      right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    d.el.style.transform = 'rotate(' + Math.atan2(right, fwd).toFixed(3) + 'rad)';
    d.el.style.opacity = ((1 - age * age) * d.k).toFixed(3);
    return true;
  });
  const hpFrac = clamp(p.hp / 100);
  cls(game, 'wounded', live && p.hp < 35);
  // Mira: se abre al moverse y al disparar, se cierra agachado o cuerpo a tierra.
  const mg = !!vehicle && p.seat === gunSeat(vehicle),
    armored = vehicle?.kind === 1 && !mg;
  if (last) {
    const speed = Math.hypot(p.x - last.x, p.z - last.z) / Math.max(dt, 0.001);
    const base = clamp(speed / 7) * (p.crouch ? 0.45 : p.prone ? 0.2 : 0.75);
    spread += (base - spread) * (1 - Math.exp(-dt * (base > spread ? 14 : 7)));
  }
  last = { x: p.x, z: p.z };
  prop($('aim'), '--spread', spread.toFixed(3));
  // El artillero apunta con el alza de la propia ametralladora.
  show($('aim'), !(mg || driver || armored || !live || ads > 0.48 || p.reload > 0 || p.sprint));
  if (full) {
  // Caída, victoria o derrota.
  const deathEl = $('death'),
    end = state.phase === 'ended';
  show(deathEl, !live || end);
  show($('final'), end);
  if (end && finalFor !== state.winner + ':' + state.scores) (finalFor = state.winner + ':' + state.scores), finalBoard(state, p);
  if (!end) finalFor = '';
  if (!deathEl.hidden) {
    const left = end ? state.reset : p.respawn;
    respawnMax = Math.max(respawnMax, left || 0);
    const won = end && p.team === state.winner;
    // Caído y desangrándose: pantalla abierta (se ve alrededor) en vez de la de muerte.
    const bleed = !end && p.down && left > 0.3,
      reviving = bleed && p.revive > 0;
    deathEl.className = end ? (won ? 'won' : 'lost') : bleed ? (reviving ? 'bleed reviving' : 'bleed') : 'down';
    txt(deathEl.firstElementChild, end ? (won ? 'VICTORIA' : 'DERROTA') : reviving ? 'TE ESTÁN REANIMANDO' : bleed ? 'HERIDO' : 'FUERA DE COMBATE');
    txt(
      deathEl.children[1],
      end
        ? won
          ? 'EL VALLE ES NUESTRO'
          : 'EL VALLE CAYÓ  ·  SE REAGRUPA'
        : fallen
          ? fallen.name
            ? 'TE BAJÓ  ' + fallen.name.toUpperCase() + '  ·  ' + fallen.weapon
            : fallen.weapon === 'DESANGRADO'
              ? 'TE DESANGRASTE'
            : fallen.weapon === 'CHOQUE'
              ? 'CHOCASTE A TODA VELOCIDAD'
              : fallen.weapon === 'CAÍDA'
                ? 'CAÍSTE DESDE MUY ALTO'
              : fallen.weapon === 'VEHÍCULO'
                ? 'TU VEHÍCULO VOLÓ'
                : 'TE ALCANZÓ TU PROPIA EXPLOSIÓN'
          : 'ESPERÁ AL PRÓXIMO DESPLIEGUE',
    );
    const count = deathEl.querySelector('.count');
    txt(count.firstElementChild, reviving ? Math.round(p.revive * 100) + '%' : Math.max(0, Math.ceil(left || 0)));
    txt(count.lastElementChild, end ? 'RONDA' : reviving ? 'REANIMANDO' : bleed ? 'TE DESANGRÁS' : 'REAPARICIÓN');
    prop(count, '--left', (reviving ? clamp(p.revive) : clamp((left || 0) / (bleed ? MEDIC.bleed : respawnMax || 1))).toFixed(3));
    if (bleed) {
      // Médico más cerca de su equipo y botón para rendirse (no antes de minRespawn).
      let medic = Infinity;
      for (const q of state.players)
        if (q.team === p.team && q.id !== p.id && q.hp > 0 && (q.role ?? 0) === 1) medic = Math.min(medic, dist(q, p));
      txt($('medicNear'), p.hauled ? 'TE LLEVAN A CUBIERTO' : reviving ? 'NO TE MUEVAS' : medic < 120 ? 'MÉDICO A ' + Math.round(medic) + ' m  ·  AGUANTÁ' : 'NINGÚN MÉDICO CERCA');
      cls($('medicNear'), 'far', !reviving && medic >= 120);
      const wait = Math.ceil(MEDIC.minRespawn - (MEDIC.bleed - left));
      const gu = $('giveup');
      gu.disabled = wait > 0 || reviving;
      txt(gu, wait > 0 ? 'REAPARECER EN ' + wait : (touch ? '' : tecla('KeyR') + '  ·  ') + 'REAPARECER EN ' + (spawnAt >= 0 ? points[spawnAt].name.toUpperCase() : 'LA BASE'));
    }
  } else {
    respawnMax = 1;
    if (live) fallen = null;
  }
  if (coast) spawnPanel(state, p, p.hp <= 0 && !end);
  // Vida: número, barra segmentada y un rastro que baja con retraso (cuánto te sacaron).
  txt($('hpNum'), Math.ceil(Math.max(0, p.hp)));
  if (p.hp < hpWas) ghostHold = t + 450;
  if (p.hp > ghost || t > ghostHold) ghost += (p.hp - ghost) * (1 - Math.exp(-step * 6));
  if (p.hp > hpWas + 1) replay($('health'), 'heal');
  hpWas = p.hp;
  prop($('hpBar'), '--hp', hpFrac.toFixed(3));
  // Energía para correr: siempre a la vista; se pone ámbar al bajar y titila sin aire.
  const air = 1 - (live ? p.tired || 0 : 0);
  prop($('air'), '--air', air.toFixed(3));
  cls($('air'), 'on', live && p.vehicle < 0);
  cls($('air'), 'low', air < 0.35);
  cls($('air'), 'spent', live && !!p.spent);
  prop($('hpBar'), '--ghost', clamp(ghost / 100).toFixed(3));
  const wound = live ? p.wound || 0 : 0;
  txt($('hpTag'), wound === 2 ? 'HEMORRAGIA' : wound ? 'SANGRANDO' : p.hp < 35 && live ? 'CRÍTICO' : team[p.team]);
  cls($('health'), 'bleeding', wound > 0);
  cls($('health'), 'gush', wound === 2);
  cls(game, 'bleeding', wound === 2);
  txt($('kits').lastElementChild, p.bandages ?? 0);
  cls($('kits'), 'none', !p.bandages);
  cls($('health'), 'low', live && p.hp < 35);
  // Munición o tablero del vehículo.
  const inCar = driver || armored || mg,
    quadV = isQuad(vehicle);
  // En el tanque todo esto va en su propia pantalla (tankhud.js).
  const tank = vehicle?.kind === 1;
  show($('ammo'), !tank);
  show($('gunBox'), !inCar);
  show($('carBox'), inCar);
  if (tank);
  else if (inCar) {
    const kmh = Math.round(Math.abs(vehicle?.speed || 0) * 3.6),
      top = quadV ? 95 : 110,
      hull = clamp((vehicle?.hp || 0) / kindOf(vehicle).hp);
    txt($('kmh'), kmh);
    prop($('gauge'), '--spd', clamp(kmh / top).toFixed(3));
    txt(
      $('carName'),
      quadV ? 'CUATRICICLO' : isTruck(vehicle) ? (mg ? 'PESADA 12,7' : 'CAMIONETA') : isCargo(vehicle) ? 'CAMIÓN' : '4×4',
    );
    prop($('hullBar'), '--hp', hull.toFixed(3));
    prop($('hullBar'), '--ghost', hull.toFixed(3));
    cls($('carBox'), 'low', hull < 0.3);
    // Testigo del freno de mano: el propio al instante; el de otro conductor, por la red.
    show($('handLamp'), !!(driver ? handHeld() : vehicle?.hand));
  } else {
    const w = built(p.gun || 0, p.kit),
      knife = p.gun === 5;
    txt($('gunName'), w.name);
    txt($('mag'), knife ? '—' : p.ammo);
    txt($('res'), knife ? '' : '/ ' + p.reserve);
    const box = $('gunBox');
    cls(box, 'knife', knife);
    cls(box, 'empty', !knife && !p.ammo);
    cls(box, 'lowammo', !knife && p.ammo > 0 && p.ammo <= Math.max(1, Math.floor(w.mag * 0.25)));
    prop($('pips'), '--n', Math.min(w.mag, 40));
    prop($('pips'), '--fill', knife ? '0' : clamp(p.ammo / w.mag).toFixed(3));
    const nades = $('nades');
    txt(nades.lastElementChild, p.grenades ?? 0);
    cls(nades, 'none', !p.grenades);
    cls(box, 'reloading', p.reload > 0 || p.bag > 0);
    if (p.bag > 0) prop($('reloadBar'), '--r', clamp(p.bag / ROCKET.stow).toFixed(3));
    if (p.reload > 0) prop($('reloadBar'), '--r', clamp(1 - p.reload / w.reload).toFixed(3));
  }
  let near = state.vehicles.find(
    (v) => mayBoard(p, v) && v.hp > 0 && v.seats.includes(null) && Math.abs(v.speed || 0) <= BOARD_SPEED && dist(v, p) < kindOf(v).use,
  );
  // Médico al lado de un compañero caído: REANIMAR se mantiene apretado (E en la PC).
  let fallenMate = null;
  if (live && !vehicle && (p.role ?? 0) === 1)
    for (const q of state.players)
      if (q.team === p.team && q.id !== p.id && q.hp <= 0 && q.down && q.respawn > 0.3 && dist(q, p) <= MEDIC.reach) {
        fallenMate = q;
        break;
      }
  // Cualquiera puede agarrar a un compañero caído y llevarlo a cubierto.
  let limp = null;
  if (live && !vehicle && !p.drag && !(p.reload > 0))
    for (const q of state.players)
      if (q.team === p.team && q.id !== p.id && q.hp <= 0 && q.down && !q.hauled && q.respawn > 0.3 && dist(q, p) <= DRAG.reach && (!limp || dist(q, p) < dist(limp, p))) limp = q;
  const db = $('dragBtn');
  if (db) {
    show(db, !!(live && (limp || p.drag)) && !(fallenMate?.revive > 0));
    cls(db, 'active', !!p.drag);
    txt(db.lastElementChild, (touch ? '' : tecla('KeyX') + '  ·  ') + (p.drag ? 'SOLTAR' : 'ARRASTRAR'));
  }
  // Puerta a mano: se abre o se cierra con F o con el botón.
  const gate = live && !vehicle && !p.drag && !fallenMate ? doorNear({ x: p.x, y: p.y, z: p.z, yaw }) : null;
  show($('doorBtn'), !!gate);
  if (gate) txt($('doorBtn').lastElementChild, (touch ? '' : tecla('KeyF') + '  ·  ') + (gate.solid.fallen ? 'CERRAR' : 'ABRIR'));
  // Vendarse (o cortar el vendaje) y vendar al compañero que sangra al lado.
  let bleeder = null;
  if (live && !wound && p.bandages && !vehicle && !p.drag && !(p.wrap > 0))
    for (const q of state.players)
      if (q.team === p.team && q.id !== p.id && q.hp > 0 && q.wound && !(q.wrap > 0) && q.vehicle < 0 && dist(q, p) <= WOUND.reach && (!bleeder || dist(q, p) < dist(bleeder, p))) bleeder = q;
  const wb = $('wrapBtn'),
    tying = live && p.wrap > 0,
    hands = !p.drag;
  show(wb, live && hands && (tying || (wound > 0 && p.bandages > 0) || !!bleeder));
  if (!wb.hidden) {
    const key = touch ? '' : tecla('KeyB') + '  ·  ';
    txt(wb.lastElementChild, tying ? key + 'CORTAR' : bleeder ? key + 'VENDAR A ' + bleeder.name.toUpperCase() : key + 'VENDARTE');
    prop(wb, '--r', tying ? clamp(1 - p.wrap / wrapTime(p.role ?? 0, p.wrapMate)).toFixed(3) : '0');
    cls(wb, 'busy', tying);
    cls(wb, 'urgent', wound === 2 && !tying);
  }
  ctl.canRevive = !!fallenMate;
  const rb = $('reviveBtn');
  if (rb) {
    show(rb, !!fallenMate);
    if (fallenMate) {
      txt(rb.lastElementChild, (touch ? '' : 'MANTENÉ E  ·  ') + (fallenMate.revive > 0 ? 'REANIMANDO  ' + Math.round(fallenMate.revive * 100) + '%' : 'REANIMAR A ' + fallenMate.name.toUpperCase()));
      prop(rb, '--r', clamp(fallenMate.revive || 0).toFixed(3));
      cls(rb, 'busy', fallenMate.revive > 0);
    }
  }
  const boardingNow = p.trip > 0 && !p.tripOut;
  // Uno volcado al lado: se lo puede dar vuelta.
  const flat = !vehicle && !near && state.vehicles.find((v) => v.hp > 0 && overturned(v) && !(v.raise > 0) && Math.abs(v.speed || 0) < 1.5 && dist(v, p) < kindOf(v).use + 0.6);
  show($('use'), live && (vehicle || near || flat) && !fallenMate && !p.tripOut);
  txt(
    $('use'),
    (touch ? '' : tecla('KeyE') + '  ·  ') +
      (boardingNow ? 'CANCELAR' : vehicle ? (overturned(vehicle) ? 'SALIR' : 'BAJAR') : flat ? 'DAR VUELTA EL ' + (flat.kind === 1 ? 'BLINDADO' : isQuad(flat) ? 'CUATRICICLO' : isTruck(flat) || isCargo(flat) ? 'CAMIÓN' : '4×4') : near?.team !== p.team ? 'ROBAR ' + (near?.kind === 1 ? (heavyArmor(near) ? 'TANQUE' : 'BLINDADO') : isQuad(near) ? 'CUATRICICLO' : isTruck(near) ? 'CAMIONETA' : isCargo(near) ? 'CAMIÓN' : '4×4') + ' ENEMIGO' : near?.seats[0] ? (gunSeat(near) > 0 && near.seats[gunSeat(near)] === null ? 'SUBIR · AMETRALLADORA' : 'SUBIR · PASAJERO') : near?.kind === 1 ? (heavyArmor(near) ? 'TOMAR EL TANQUE' : 'TOMAR EL BLINDADO') : isQuad(near) ? 'SUBIR AL CUATRICICLO' : isTruck(near) ? 'CONDUCIR LA CAMIONETA' : 'CONDUCIR 4×4'),
  );
  cls($('touch'), 'driving', driver);
  cls($('touch'), 'armor', armored && driver);
  cls(game, 'driver', driver || mg);
  cls(game, 'riding', !!vehicle && live);
  cls(game, 'enclosed', armored && live && p.seat === 1);
  cls(game, 'mounted', !!inCar);
  let tip = '';
  if (!touch && !document.pointerLockElement) tip = 'CLIC PARA TOMAR EL CONTROL';
  else if (armored && driver)
    tip = touch ? 'JOYSTICK CONDUCE  ·  CAÑÓN, COAXIAL Y MUNICIÓN A LA DERECHA' : tecla('KeyV') + (ctl.gunner ? ' SALIR DEL VISOR  ·  RUEDA AUMENTO' : ' VISOR') + '  ·  CLIC CAÑÓN  ·  DERECHO COAXIAL  ·  1 / 2 MUNICIÓN  ·  ESPACIO FRENO';
  else if (armored) tip = 'PASAJERO PROTEGIDO';
  else if (mg) tip = touch ? 'DISPARÁ EN RÁFAGAS CORTAS PARA NO RECALENTARLA' : 'CLIC DISPARA  ·  DERECHO APUNTA  ·  F CAMBIA DE ASIENTO  ·  E BAJA';
  else if (driver && isTruck(vehicle) && !touch) tip = 'WASD PARA CONDUCIR  ·  ESPACIO FRENO  ·  F PASAR A LA AMETRALLADORA';
  else if (driver) tip = touch ? 'JOYSTICK PARA CONDUCIR  ·  FRENO A LA DERECHA' : 'WASD PARA CONDUCIR  ·  ESPACIO FRENO DE MANO  ·  V CÁMARA';
  else if (ctl.nade) tip = ctl.soft ? 'TIRO CORTO · SOLTÁ PARA LANZAR' : touch ? 'SOLTÁ PARA LANZAR · MIRA: TIRO CORTO' : 'SOLTÁ G PARA LANZAR · CLIC DER.: TIRO CORTO';
  else if (tying) tip = p.wrapMate ? 'VENDANDO  ·  NO TE ALEJES' : driver && !armored ? 'VENDÁNDOTE  ·  SEGUÍ MANEJANDO CON UNA MANO' : 'VENDÁNDOTE  ·  DISPARAR LO CORTA';
  else if (p.wound && !p.bandages && !p.reload) tip = p.wound === 2 ? 'SIN VENDAS  ·  PEDÍ AYUDA O VOLVÉ A TU BASE' : 'SIN VENDAS  ·  VA A PARAR SOLO';
  else if (p.reload > 0) tip = '';
  else if (!p.ammo && p.gun !== 5) tip = p.reserve ? 'SIN BALAS  ·  RECARGÁ' : 'SIN MUNICIÓN  ·  VOLVÉ A TU BASE';
  else if (p.protect > 0) tip = 'PROTECCIÓN DE BASE';
  // Arriba de un vehículo la ayuda se lee una vez y se va: no queda tapando la mira.
  if (inCar && document.pointerLockElement ? true : inCar && touch) {
    if (tip !== tipSaid) (tipSaid = tip), (tipAt = t);
    if (t - tipAt > 6000) tip = '';
  } else tipSaid = '';
  txt($('tip'), live ? tip : '');
  cls($('tip'), 'warn', !p.ammo && p.gun !== 5 && !inCar);
  }
  if (coast) put(dockTag, !!supplyHud(state, p, vehicle, driver, cam, ads));
  // Zonas: rombo en el mundo, rombo en el marcador y cartel de captura.
  let inZone = -1;
  // Las letras acompañan sin tapar: chicas de lejos, casi transparentes cerca de la mira, apagadas mientras se tira o
  // se apunta. Resaltan solo la zona que más importa (la más cercana sin tomar) y las que están en disputa.
  if (p.ammo < ammoSeen && p.gun === gunSeen) shotAt = t;
  (ammoSeen = p.ammo), (gunSeen = p.gun);
  const calm = smooth((t - shotAt - 900) / 900) * 0.65 + 0.35,
    clear = 1 - smooth(ads / 0.4),
    wide = pantalla.w / pantalla.h,
    rem = pantalla.h / 2 / (zoneRem ||= parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
  let goal = -1;
  points.forEach((q, i) => {
    if (state.points[i].owner !== p.team && (goal < 0 || dist(q, p) < dist(points[goal], p))) goal = i;
  });
  const taken = [];
  // Con trece sectores, en el mundo se marcan solo los cuatro más cercanos.
  const reach = coast ? points.map((q) => dist(q, p)).sort((a, b) => a - b)[3] : 1e9;
  points.forEach((pt, i) => {
    const a = state.points[i],
      d = dist(pt, p),
      c = color(a.owner),
      el = tags[i],
      flagEl = $('territory').children[i],
      prog = Math.abs(a.progress);
    if (d <= zoneRadius(pt)) inZone = i;
    for (const f of [flagEl, el.firstElementChild]) {
      prop(f, '--c', c);
      prop(f, '--p', (prog < 1 ? prog : 0).toFixed(3));
      prop(f, '--pc', tint[a.progress > 0 ? 1 : 0]);
      cls(f, 'contested', !!a.contested);
    }
    if (t - flagFlash[i] < 50) {
      replay(flagEl, 'took');
      replay(el.firstElementChild, 'took');
      flagFlash[i] = 0;
    }
    txt(el.lastElementChild, Math.round(d) + ' m' + (coast && a.owner === p.team ? '  ■ ' + Math.floor(a.supply || 0) : ''));
    const seen = !(d < 13 || (d > reach && i !== goal) || !settings.marks || clear < 0.02) && project(el, pt, cam, 8.4);
    put(el, seen);
    if (seen) taken.push({ el, d, x: view.x * wide, y: view.y, hot: a.contested ? 2 : i === goal ? 1 : 0, mine: a.owner === p.team });
  });
  // Primero las importantes; la que cae encima de otra queda como una sombra, sin número.
  taken.sort((a, b) => b.hot - a.hot || a.d - b.d);
  taken.forEach((m, i) => {
    const off = Math.hypot(m.x, m.y),
      over = taken.some((o, j) => j < i && Math.abs(o.x - m.x) < 2.6 / rem && Math.abs(o.y - m.y) < 2.8 / rem),
      base = m.hot ? 0.9 : m.mine ? 0.45 : 0.6;
    prop(m.el, '--k', ((m.hot ? 1 : 0.8) * (1 - 0.24 * smooth((m.d - 40) / 220))).toFixed(2));
    fade(m.el, settings.marks * base * (0.14 + 0.86 * smooth((off - 0.1) / 0.32)) * calm * clear * (over ? 0.3 : 1));
    cls(m.el, 'lejana', over || !(m.hot || off < 0.5));
  });
  const cap = $('capture');
  show(cap, inZone >= 0 && live);
  if (inZone >= 0) {
    let a = state.points[inZone],
      frac = Math.round(Math.abs(a.progress) * 100);
    let state2 =
      state.phase === 'waiting'
        ? 'wait'
        : a.contested
          ? 'fight'
          : a.owner === p.team && frac === 100
            ? 'held'
            : a.progress * (p.team ? 1 : -1) < 0
              ? 'lose'
              : 'take';
    const label = { wait: 'EN ESPERA', fight: 'EN DISPUTA', held: 'BAJO CONTROL', lose: 'NEUTRALIZANDO', take: 'CAPTURANDO' }[state2];
    cap.className = state2;
    const f = cap.firstElementChild;
    txt(f.firstElementChild, LETTERS[inZone]);
    prop(f, '--c', color(a.owner));
    prop(f, '--p', (frac / 100).toFixed(3));
    prop(f, '--pc', tint[a.progress > 0 ? 1 : 0]);
    const info = cap.lastElementChild;
    txt(info.children[0], points[inZone].name.toUpperCase());
    txt(info.children[1], coast && state2 === 'held' ? 'SUMINISTROS  ' + Math.floor(a.supply || 0) : label + '  ' + frac + '%');
    prop(info.children[2], '--w', (frac / 100).toFixed(3));
    prop(info.children[2], '--bc', tint[a.progress > 0 ? 1 : 0]);
  }
  let n = 0;
  // Devuelve el cartel, o nada si queda fuera de la pantalla.
  function tag(pt, str, h, tone = color(p.team), k = 1, named = false) {
    if (!labels[n]) {
      labels[n] = document.createElement('div');
      labels[n].className = 'ally';
      $('tags').append(labels[n]);
    }
    const el = labels[n],
      s = sign(el);
    if (!project(el, pt, cam, h)) return;
    n++;
    const off = Math.hypot(view.x, view.y) * 50;
    if (typeof named === 'function') named = named(off);
    if (s.named !== !!named) el.classList.toggle('named', (s.named = !!named));
    if (named) str = named;
    if (s.str !== str) el.textContent = s.str = str;
    dye(el, tone);
    fade(el, k);
    put(el, true);
  }
  for (let q of state.players) {
    if (
      q.id !== p.id &&
      q.team === p.team &&
      q.hp > 0 &&
      !(p.vehicle >= 0 && q.vehicle === p.vehicle)
    ) {
      const mate = squadMate(p, q),
        d = dist(q, p),
        maxIcon = mate ? 80 : 55;
      if (d >= maxIcon) continue;
      const distFade = Math.max(0.28, Math.min(1, 1 - (d - 12) / Math.max(1, maxIcon - 12)));
      const adsFade = ads > 0.4 ? (mate ? 0.45 : 0.25) : 1;
      tag(q, mate ? '★' : glyph(q), q.crouch ? 1.62 : 2.14, mate ? '#a8ee91' : undefined, distFade * adsFade, (off) => ads < 0.4 && d < (mate ? 35 : 22) && (off < 11 || d < (mate ? 10 : 6)) && (mate ? '★ ' : '') + glyph(q) + '  ' + q.name);
    }
  }
  // Compañeros caídos (el médico los ve de lejos) y rivales marcados por un tirador.
  for (let q of state.players) {
    if (q.team === p.team && q.id !== p.id && q.hp <= 0 && !q.blown && q.respawn > 0.4 && state.phase === 'playing') {
      const d = dist(q, p);
      if (d < ((p.role ?? 0) === 1 ? 70 : 25)) {
        tag(q, '✚  ' + ((p.role ?? 0) === 1 ? 'REANIMAR' : 'CAÍDO') + '  ·  ' + Math.round(d) + ' m', 0.7, (p.role ?? 0) === 1 ? '#a8ee91' : '#ff8a6a');
      }
    } else if (q.team !== p.team && isMarked(q, t) && dist(q, p) < 300) {
      tag(q, '◆', q.crouch ? 1.75 : 2.3, '#ff6b4a');
    }
  }
  if (!vehicle && ads < 0.4)
    for (let v of state.vehicles)
      if (v.hp > 0 && !v.absent && !v.seats[0] && dist(v, p) < (v.team === p.team ? 32 : 24) && mayBoard(p, v)) {
        tag(
          v,
          (v.team === p.team ? '' : 'ENEMIGO VACÍO  ·  ') + (v.kind === 1 ? (!heavyArmor(v) ? (v.team ? 'B-2' : 'M-2') : 'BLINDADO') : isQuad(v) ? 'CUATRICICLO' : isTruck(v) ? 'CAMIONETA 12,7' : isCargo(v) ? 'CAMIÓN DE CARGA' + (v.load ? ' · ' + v.load : '') : '4×4') + '  ·  ' + Math.round(dist(v, p)) + ' m',
          v.kind === 1 ? 3.4 : isQuad(v) ? 1.85 : isTruck(v) ? 2.95 : isCargo(v) ? 3.15 : 2.48,
          v.team !== p.team ? '#ffb45a' : undefined,
        );
      }
  for (let i = n; i < labels.length; i++) put(labels[i], false);
  if (t - lastMap > (touch ? 130 : 90)) {
    drawMap(state, p, false);
    if (!$('mapPanel').hidden) {
      drawMap(state, p, true);
      scoreboard(state, p);
    }
    lastMap = t;
  }
}
