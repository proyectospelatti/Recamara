import { countdownTick } from './sound.js';
import { WEAPONS, isShort, weaponOf as built, WOUND, wrapTime } from './shared.js';
import * as T from 'three';
import { $, touch, ctl, handHeld } from './controls.js';
import { desert, lanes, pointLabels, points, bases, height, bounds, objects, road, flank, outer } from './map.js';
import { CAPTURE_RADIUS, MATCH_TIME, USE_RADIUS, JEEP_HP, kindOf, isQuad, isTruck, GUNNER, ROLES, MEDIC, DRAG } from './shared.js';
// Rivales marcados por un tirador del equipo: id -> hasta cuándo (ms).
const marks = new Map();
export const spotted = (id, dur) => marks.set(id, performance.now() + dur * 1000);
const glyph = (q) => ROLES[q.role ?? 0]?.glyph || '';
const isMarked = (q, t) => (marks.get(q.id) || 0) > t && q.hp > 0;
const tint = ['#84d5fa', '#ff9e71'],
  team = ['AZUL', 'ÁMBAR'],
  white = '#f4f2e8';
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const color = (i) => tint[i] || white;
function flag(i) {
  return '<div class="flag" style="--c:' + color(-1) + '"><span>' + 'ABC'[i] + '</span></div>';
}
const tags = [],
  labels = [],
  view = new T.Vector3();
for (let i = 0; i < 3; i++) {
  $('territory').insertAdjacentHTML('beforeend', flag(i));
  tags[i] = document.createElement('div');
  tags[i].innerHTML = flag(i) + '<span></span>';
  $('tags').append(tags[i]);
}
const plate = document.createElement('canvas');
plate.width = 1640;
plate.height = 1148;
function cartography() {
  let ctx = plate.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 820, 574);
  for (let z = -287; z < 287; z += 2)
    for (let x = -410; x < 410; x += 2) {
      let h = height(x, z),
        shade = Math.round(5 + 4 * h + 35 * (height(x - 2, z - 1) - h));
      if (h % 3 >= 0 && h % 3 < 0.25) shade += 20;
      ctx.fillStyle = desert ? 'rgb(' + (92 + shade) + ',' + (76 + shade) + ',' + (54 + 0.8 * shade) + ')' : 'rgb(' + (47 + shade) + ',' + (58 + shade) + ',' + (48 + 0.85 * shade) + ')';
      ctx.fillRect(x, z, 2, 2);
    }
  ctx.strokeStyle = '#a59e80';
  for (let f of [2, -2, 1, -1, 0]) {
    ctx.lineWidth = f ? (f % 2 ? 2.25 : 1.9) : 4;
    ctx.beginPath();
    for (let x = -bases[1].x; x <= bases[1].x; x++) ctx.lineTo(x, !f ? road(x) : f % 2 ? flank(x, f) : outer(x, f / 2));
    ctx.stroke();
  }
  for (const l of lanes) {
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(l, -74);
    ctx.lineTo(l, 74);
    ctx.stroke();
  }
  for (let b of objects) {
    if (b.kind === 'adobe') {
      // Planta de la casa: gris si es ruina, clara si tiene techo, con la escalera marcada.
      ctx.fillStyle = b.variant === 9 ? '#2b2118' : b.variant === 0 ? '#8d7759' : b.variant === 2 ? '#f0dcb6' : '#dcc398';
      ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
      if (b.variant === 1 || b.variant === 2) {
        ctx.strokeStyle = '#5c4630';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
      }
      continue;
    }
    ctx.fillStyle = b.kind === 'villa' ? (b.floors > 1 ? '#efe6cb' : '#d8cfb4') : '#18251ec9';
    ctx.fillRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    if (b.kind === 'villa') {
      ctx.strokeStyle = '#5a503f';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    }
  }
  ctx.strokeStyle = '#f7eed135';
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  for (let x = -400; x <= 400; x += 50) {
    ctx.moveTo(x, -287);
    ctx.lineTo(x, 287);
  }
  for (let z = -250; z <= 250; z += 50) {
    ctx.moveTo(-410, z);
    ctx.lineTo(410, z);
  }
  ctx.stroke();
}
cartography();
function drawMap(state, p, big) {
  let c = big ? $('map') : $('mini'),
    x = c.getContext('2d'),
    k = big ? 1.4634 : 1.13,
    em = big ? 1.25 : 1, // en el mapa grande los carteles y las flechas se agrandan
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
  x.drawImage(plate, -410, -287, 820, 574);
  function dot(pt, r, color) {
    x.beginPath();
    x.fillStyle = color;
    x.arc(pt.x, pt.z, r, 0, 6.2832);
    x.fill();
  }
  function text(pt, s, size, color, dy = 0) {
    x.save();
    x.translate(pt.x, pt.z);
    if (!big) x.rotate(-p.yaw);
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
    x.arc(0, 0, CAPTURE_RADIUS, 0, 6.2832);
    x.fill();
    x.lineWidth = 2;
    x.strokeStyle = a.contested ? 'rgba(255,90,60,' + (0.4 + 0.6 * pulse) + ')' : col + '99';
    x.stroke();
    if (Math.abs(a.progress) > 0.01 && Math.abs(a.progress) < 1) {
      x.strokeStyle = tint[a.progress > 0 ? 1 : 0];
      x.lineWidth = 3;
      x.beginPath();
      x.arc(0, 0, CAPTURE_RADIUS, -1.5708, -1.5708 + Math.abs(a.progress) * 6.2832);
      x.stroke();
    }
    x.rotate(0.7854);
    x.fillStyle = '#10171a';
    x.fillRect(-8.5, -8.5, 17, 17);
    x.fillStyle = col;
    x.fillRect(-7, -7, 14, 14);
    x.restore();
    text(pt, 'ABC'[i], 13 / em, '#10171a', 4.5);
    if (big) text(pt, pt.name.toUpperCase(), 9, white, 28);
  });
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
      const big = v.kind === 1 ? 1.6 : 1;
      x.fillStyle = '#1b1d16';
      x.fillRect(v.x - 5 * big, v.z - 4 * big, 10 * big, 8 * big);
      x.fillStyle = tint[v.team];
      x.fillRect(v.x - 4 * big, v.z - 3 * big, 8 * big, 6 * big);
    }
  // Compañeros: flecha con su rumbo; los de la escuadra en verde y un poco más grandes.
  for (let other of state.players)
    if (other.team === p.team && other.id !== p.id && other.hp > 0) {
      const mate = squadMate(p, other),
        r = (mate ? 4.6 : 3.4) * em;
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
  el.hidden = view.z > 1 || view.z < 0 || Math.abs(view.x) > 1.06 || Math.abs(view.y) > 1;
  if (!el.hidden) {
    el.style.left = (view.x + 1) * 50 + '%';
    el.style.top = (1 - view.y) * 50 + '%';
  }
}
const namesSQ=['Alfa','Bravo','Charlie','Delta'];
const squadMate=(p,q)=>p.squad!=null&&p.team===q.team&&p.squad===q.squad;
// Resumen al terminar: puntaje y los tres mejores de la partida.
let finalFor = '';
function finalBoard(state, me) {
  const top = [...state.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).slice(0, 3),
    esc = (s) => String(s).replace(/[<&>"]/g, (c) => '&#' + c.charCodeAt(0) + ';'),
    rank = [...state.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).findIndex((q) => q.id === me.id) + 1;
  $('final').innerHTML =
    '<div class="fs"><b style="color:var(--blue)">' + state.scores[0] + '</b><i></i><b style="color:var(--red)">' + state.scores[1] + '</b></div>' +
    '<div class="tops">' + top.map((q, i) => '<div class="t' + (q.id === me.id ? ' me' : '') + '" style="--c:' + color(q.team) + ';--i:' + i + '"><em>' + (i + 1) + '</em><b>' + glyph(q) + ' ' + esc(q.name) + '</b><span>' + q.kills + ' bajas · ' + q.deaths + ' muertes</span></div>').join('') + '</div>' +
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
    '<div class="mcZones">' + state.points.map((pt, i) => '<div style="--c:' + (pt.owner < 0 ? '#9aa39b' : color(pt.owner)) + '"><b>' + 'ABC'[i] + '</b><span>' + (names?.[i] ?? '') + '</span></div>').join('') + '</div>' +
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
      add(p.kills, 'span', active);
      add(p.deaths, 'span', active);
    }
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
  flagFlash = [0, 0, 0],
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
  if (name) {
    const small = document.createElement('small');
    small.textContent = name;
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
  // Aviso central tipo sello: se vuelve a estampar cada vez que cambia.
  const want = state.phase === 'waiting' ? 'ESPERANDO RIVALES  ·  PUNTUACIÓN EN PAUSA' : t < expires ? message : state.practice ? 'PRÁCTICA EN SOLITARIO' : '',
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
  const armored = vehicle?.kind === 1;
  if (last) {
    const speed = Math.hypot(p.x - last.x, p.z - last.z) / Math.max(dt, 0.001);
    const base = clamp(speed / 7) * (p.crouch ? 0.45 : p.prone ? 0.2 : 0.75);
    spread += (base - spread) * (1 - Math.exp(-dt * (base > spread ? 14 : 7)));
  }
  last = { x: p.x, z: p.z };
  prop($('aim'), '--spread', spread.toFixed(3));
  // El artillero de la camioneta apunta con el alza de la propia ametralladora.
  const mg = isTruck(vehicle) && p.seat === GUNNER;
  show($('aim'), !(mg || driver || armored || !live || ads > 0.48 || p.reload > 0 || p.sprint));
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
    // Caído y desangrándose: pantalla abierta (se ve y se arrastra) en vez de la de muerte.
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
      txt($('medicNear'), p.hauled ? 'TE LLEVAN A CUBIERTO' : reviving ? 'NO TE MUEVAS' : medic < 120 ? 'MÉDICO A ' + Math.round(medic) + ' m  ·  ARRASTRATE A CUBIERTO' : 'NINGÚN MÉDICO CERCA');
      cls($('medicNear'), 'far', !reviving && medic >= 120);
      const wait = Math.ceil(MEDIC.minRespawn - (MEDIC.bleed - left));
      const gu = $('giveup');
      gu.disabled = wait > 0 || reviving;
      txt(gu, wait > 0 ? 'REAPARECER EN ' + wait : (touch ? '' : 'R  ·  ') + 'REAPARECER EN LA BASE');
    }
  } else {
    respawnMax = 1;
    if (live) fallen = null;
  }
  // Vida: número, barra segmentada y un rastro que baja con retraso (cuánto te sacaron).
  txt($('hpNum'), Math.ceil(Math.max(0, p.hp)));
  if (p.hp < hpWas) ghostHold = t + 450;
  if (p.hp > ghost || t > ghostHold) ghost += (p.hp - ghost) * (1 - Math.exp(-dt * 6));
  if (p.hp > hpWas + 1) replay($('health'), 'heal');
  hpWas = p.hp;
  prop($('hpBar'), '--hp', hpFrac.toFixed(3));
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
  show($('gunBox'), !inCar);
  show($('carBox'), inCar);
  if (inCar) {
    const kmh = Math.round(Math.abs(vehicle?.speed || 0) * 3.6),
      top = armored ? 65 : quadV ? 95 : 110,
      hull = clamp((vehicle?.hp || 0) / kindOf(vehicle).hp);
    txt($('kmh'), kmh);
    prop($('gauge'), '--spd', clamp(kmh / top).toFixed(3));
    txt(
      $('carName'),
      armored ? (vehicle.id >= 6 ? (vehicle.team ? 'B-2  ·  IFV' : 'M-2  ·  IFV') : 'BLINDADO') + (driver ? '' : '  ·  PASAJERO') : quadV ? 'CUATRICICLO' : isTruck(vehicle) ? (mg ? 'PESADA 12,7' : 'CAMIONETA') : '4×4',
    );
    prop($('hullBar'), '--hp', hull.toFixed(3));
    prop($('hullBar'), '--ghost', hull.toFixed(3));
    cls($('carBox'), 'low', hull < 0.3);
    const ready = !(vehicle?.cool > 0.05),
      cannon = $('cannon');
    show(cannon, armored && driver);
    // Testigo del freno de mano: el propio al instante; el de otro conductor, por la red.
    show($('handLamp'), !!(driver ? handHeld() : vehicle?.hand));
    txt(cannon, ready ? 'CAÑÓN LISTO' : 'CARGANDO');
    cls(cannon, 'ready', ready);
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
    cls(box, 'reloading', p.reload > 0);
    if (p.reload > 0) prop($('reloadBar'), '--r', clamp(1 - p.reload / w.reload).toFixed(3));
  }
  let near = state.vehicles.find(
    (v) => v.team === p.team && v.hp > 0 && v.seats.includes(null) && dist(v, p) < kindOf(v).use,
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
    txt(db.lastElementChild, (touch ? '' : 'X  ·  ') + (p.drag ? 'SOLTAR' : 'ARRASTRAR'));
  }
  // Vendarse (o cortar el vendaje) y vendar al compañero que sangra al lado.
  let bleeder = null;
  if (live && !wound && p.bandages && !vehicle && !p.drag && !(p.wrap > 0))
    for (const q of state.players)
      if (q.team === p.team && q.id !== p.id && q.hp > 0 && q.wound && !(q.wrap > 0) && q.vehicle < 0 && dist(q, p) <= WOUND.reach && (!bleeder || dist(q, p) < dist(bleeder, p))) bleeder = q;
  const wb = $('wrapBtn'),
    tying = live && p.wrap > 0,
    hands = !driver && !armored && !mg && !p.drag;
  show(wb, live && hands && (tying || (wound > 0 && p.bandages > 0) || !!bleeder));
  if (!wb.hidden) {
    const key = touch ? '' : 'B  ·  ';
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
  show($('use'), live && (vehicle || near) && !fallenMate);
  txt(
    $('use'),
    (touch ? '' : 'E  ·  ') +
      (vehicle ? 'BAJAR' : near?.seats[0] ? (isTruck(near) && near.seats[GUNNER] === null ? 'SUBIR · AMETRALLADORA' : 'SUBIR · PASAJERO') : near?.kind === 1 ? 'TOMAR EL BLINDADO' : isQuad(near) ? 'SUBIR AL CUATRICICLO' : isTruck(near) ? 'CONDUCIR LA CAMIONETA' : 'CONDUCIR 4×4'),
  );
  cls($('touch'), 'driving', driver);
  cls($('touch'), 'armor', armored && driver);
  cls(game, 'driver', driver || mg);
  cls(game, 'mounted', !!inCar);
  let tip = '';
  if (!touch && !document.pointerLockElement) tip = 'CLIC PARA TOMAR EL CONTROL';
  else if (armored && driver)
    tip = touch ? 'JOYSTICK CONDUCE  ·  CAÑÓN Y AMETRALLADORA A LA DERECHA' : 'V VISOR  ·  CLIC CAÑÓN  ·  DERECHO COAXIAL  ·  ESPACIO FRENO';
  else if (armored) tip = 'PASAJERO PROTEGIDO';
  else if (mg) tip = touch ? 'DISPARÁ EN RÁFAGAS CORTAS PARA NO RECALENTARLA' : 'CLIC DISPARA  ·  DERECHO APUNTA  ·  F CAMBIA DE ASIENTO  ·  E BAJA';
  else if (driver && isTruck(vehicle) && !touch) tip = 'WASD PARA CONDUCIR  ·  ESPACIO FRENO  ·  F PASAR A LA AMETRALLADORA';
  else if (driver) tip = touch ? 'JOYSTICK PARA CONDUCIR  ·  FRENO A LA DERECHA' : 'WASD PARA CONDUCIR  ·  ESPACIO FRENO DE MANO  ·  V CÁMARA';
  else if (ctl.nade) tip = ctl.soft ? 'TIRO CORTO · SOLTÁ PARA LANZAR' : touch ? 'SOLTÁ PARA LANZAR · MIRA: TIRO CORTO' : 'SOLTÁ G PARA LANZAR · CLIC DER.: TIRO CORTO';
  else if (tying) tip = p.wrapMate ? 'VENDANDO  ·  NO TE ALEJES' : 'VENDÁNDOTE  ·  DISPARAR LO CORTA';
  else if (p.wound && !p.bandages && !p.reload) tip = p.wound === 2 ? 'SIN VENDAS  ·  PEDÍ AYUDA O VOLVÉ A TU BASE' : 'SIN VENDAS  ·  VA A PARAR SOLO';
  else if (p.reload > 0) tip = '';
  else if (!p.ammo && p.gun !== 5) tip = p.reserve ? 'SIN BALAS  ·  RECARGÁ' : 'SIN MUNICIÓN  ·  VOLVÉ A TU BASE';
  else if (p.protect > 0) tip = 'PROTECCIÓN DE BASE';
  txt($('tip'), live ? tip : '');
  cls($('tip'), 'warn', !p.ammo && p.gun !== 5 && !inCar);
  // Zonas: rombo en el mundo, rombo en el marcador y cartel de captura.
  let inZone = -1;
  points.forEach((pt, i) => {
    const a = state.points[i],
      d = dist(pt, p),
      c = color(a.owner),
      el = tags[i],
      flagEl = $('territory').children[i],
      prog = Math.abs(a.progress);
    if (d <= CAPTURE_RADIUS) inZone = i;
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
    txt(el.lastElementChild, Math.round(d) + ' m');
    project(el, pt, cam, 8.4);
    if (d < 13) el.hidden = true;
    el.style.opacity = ads > 0.4 ? 0 : 0.95;
    if (Math.abs(view.x) < 0.078 && Math.abs(view.y) < 0.14) el.hidden = true;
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
    txt(f.firstElementChild, 'ABC'[inZone]);
    prop(f, '--c', color(a.owner));
    prop(f, '--p', (frac / 100).toFixed(3));
    prop(f, '--pc', tint[a.progress > 0 ? 1 : 0]);
    const info = cap.lastElementChild;
    txt(info.children[0], points[inZone].name.toUpperCase());
    txt(info.children[1], label + '  ' + frac + '%');
    prop(info.children[2], '--w', (frac / 100).toFixed(3));
    prop(info.children[2], '--bc', tint[a.progress > 0 ? 1 : 0]);
  }
  let n = 0;
  function tag(pt, str, h) {
    if (!labels[n]) {
      labels[n] = document.createElement('div');
      labels[n].className = 'ally';
      $('tags').append(labels[n]);
    }
    let el = labels[n++];
    el.style.color = color(p.team);
    el.style.opacity = '';
    el.classList.remove('named');
    txt(el, str);
    project(el, pt, cam, h);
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
      tag(q, mate ? '★' : glyph(q), q.crouch ? 1.62 : 2.14);
      const ally = labels[n - 1];
      if (ally.hidden) continue;
      if (mate) ally.style.color = '#a8ee91';
      const off = Math.hypot(parseFloat(ally.style.left) - 50, parseFloat(ally.style.top) - 50);
      const showName = ads < 0.4 && d < (mate ? 35 : 22) && (off < 11 || d < (mate ? 10 : 6));
      if (showName) {
        ally.classList.add('named');
        txt(ally, (mate ? '★ ' : '') + glyph(q) + '  ' + q.name);
      }
      const distFade = Math.max(0.28, Math.min(1, 1 - (d - 12) / Math.max(1, maxIcon - 12)));
      const adsFade = ads > 0.4 ? (mate ? 0.45 : 0.25) : 1;
      ally.style.opacity = (distFade * adsFade).toFixed(2);
    }
  }
  // Compañeros caídos (el médico los ve de lejos) y rivales marcados por un tirador.
  for (let q of state.players) {
    if (q.team === p.team && q.id !== p.id && q.hp <= 0 && !q.blown && q.respawn > 0.4 && state.phase === 'playing') {
      const d = dist(q, p);
      if (d < ((p.role ?? 0) === 1 ? 70 : 25)) {
        tag(q, '✚  ' + ((p.role ?? 0) === 1 ? 'REANIMAR' : 'CAÍDO') + '  ·  ' + Math.round(d) + ' m', 0.7);
        labels[n - 1].style.color = (p.role ?? 0) === 1 ? '#a8ee91' : '#ff8a6a';
      }
    } else if (q.team !== p.team && isMarked(q, t) && dist(q, p) < 300) {
      tag(q, '◆', q.crouch ? 1.75 : 2.3);
      labels[n - 1].style.color = '#ff6b4a';
    }
  }
  if (!vehicle && ads < 0.4)
    for (let v of state.vehicles)
      if (v.team === p.team && v.hp > 0 && dist(v, p) < 32 && !v.seats[0])
        tag(
          v,
          (v.kind === 1 ? (v.id >= 6 ? (v.team ? 'B-2' : 'M-2') : 'BLINDADO') : isQuad(v) ? 'CUATRICICLO' : isTruck(v) ? 'CAMIONETA 12,7' : '4×4') + '  ·  ' + Math.round(dist(v, p)) + ' m',
          v.kind === 1 ? 3.4 : isQuad(v) ? 1.85 : isTruck(v) ? 2.95 : 2.48,
        );
  for (let i = n; i < labels.length; i++) labels[i].hidden = true;
  if (t - lastMap > 90) {
    drawMap(state, p, false);
    if (!$('mapPanel').hidden) {
      drawMap(state, p, true);
      scoreboard(state, p);
    }
    lastMap = t;
  }
}
