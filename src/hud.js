import { WEAPONS } from './shared.js';
import * as T from 'three';
import { $, touch, ctl } from './controls.js';
import { points, bases, height, bounds, objects, road, flank } from './map.js';
import { CAPTURE_RADIUS, GOAL, USE_RADIUS, JEEP_HP, kindOf, isQuad, ROLES } from './shared.js';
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
plate.width = 1200;
plate.height = 840;
function cartography() {
  let ctx = plate.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 600, 420);
  for (let z = -210; z < 210; z += 2)
    for (let x = -300; x < 300; x += 2) {
      let h = height(x, z),
        shade = Math.round(5 + 4 * h + 35 * (height(x - 2, z - 1) - h));
      if (h % 3 >= 0 && h % 3 < 0.25) shade += 20;
      ctx.fillStyle = 'rgb(' + (47 + shade) + ',' + (58 + shade) + ',' + (48 + 0.85 * shade) + ')';
      ctx.fillRect(x, z, 2, 2);
    }
  ctx.strokeStyle = '#a59e80';
  for (let f of [1, -1, 0]) {
    ctx.lineWidth = f ? 2.25 : 4;
    ctx.beginPath();
    for (let x = -265; x <= 265; x++) ctx.lineTo(x, f ? flank(x, f) : road(x));
    ctx.stroke();
  }
  for (let b of objects) {
    ctx.fillStyle = b.kind === 'house' ? '#b6af97' : b.kind === 'cqbhouse' ? '#e5dec6' : '#18251ec9';
    ctx.fillRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    if (b.kind === 'cqbhouse') {
      ctx.strokeStyle = '#5a503f';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    }
  }
  ctx.strokeStyle = '#f7eed135';
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  for (let x = -300; x <= 300; x += 50) {
    ctx.moveTo(x, -210);
    ctx.lineTo(x, 210);
  }
  for (let z = -200; z <= 200; z += 50) {
    ctx.moveTo(-300, z);
    ctx.lineTo(300, z);
  }
  ctx.stroke();
}
cartography();
function drawMap(state, p, big) {
  let c = big ? $('map') : $('mini'),
    x = c.getContext('2d'),
    k = big ? 2 : 1.13;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#161f1e';
  x.fillRect(0, 0, c.width, c.height);
  x.translate(c.width / 2, c.height / 2);
  x.scale(k, k);
  if (!big) {
    x.rotate(p.yaw);
    x.translate(-p.x, -p.z);
  }
  x.drawImage(plate, -300, -210, 600, 420);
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
    x.font = 'bold ' + size + 'px Narrow';
    x.fillStyle = color;
    x.fillText(s, 0, dy);
    x.restore();
  }
  points.forEach((pt, i) => {
    let col = color(state.points[i].owner);
    dot(pt, 16, col + '44');
    dot(pt, 10, col);
    text(pt, 'ABC'[i], 15, '#18201f', 5);
    if (big) text(pt, pt.name.toUpperCase(), 9, white, 24);
  });
  bases.forEach((b, i) => {
    dot(b, 20, color(i) + '44');
    text(b, 'BASE', 10, color(i), 3);
  });
  for (let v of state.vehicles)
    if (v.hp > 0 && v.team === p.team) {
      const big = v.kind === 1 ? 1.6 : 1;
      x.fillStyle = '#1b1d16';
      x.fillRect(v.x - 5 * big, v.z - 4 * big, 10 * big, 8 * big);
      x.fillStyle = tint[v.team];
      x.fillRect(v.x - 4 * big, v.z - 3 * big, 8 * big, 6 * big);
    }
  for (let other of state.players)
    if (other.team === p.team && other.id !== p.id && other.hp > 0) dot(other, squadMate(p,other)?4:3, squadMate(p,other)?'#a8ee91':tint[p.team]);
    else if (other.team !== p.team && isMarked(other, performance.now())) {
      // Marcado por el tirador: rombo rojo con un anillo que late.
      const k = 1 + 0.35 * Math.sin(performance.now() / 160);
      x.strokeStyle = '#ff6b4a';
      x.lineWidth = 1.4;
      x.beginPath();
      x.arc(other.x, other.z, 6.5 * k, 0, 6.2832);
      x.stroke();
      dot(other, 3.6, '#ff6b4a');
    }
  x.translate(p.x, p.z);
  x.rotate(-p.yaw);
  x.beginPath();
  x.moveTo(0, -10);
  x.lineTo(6, 6);
  x.lineTo(0, 3);
  x.lineTo(-6, 6);
  x.closePath();
  x.fillStyle = '#fff';
  x.fill();
  x.strokeStyle = '#19221f';
  x.lineWidth = 1;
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
let message = '',
  expires = 0,
  lastMap = 0,
  hitTime = -1,
  damage = -1,
  logs = [];
export function note(text) {
  message = text;
  expires = performance.now() + 3300;
}
export function events(m, state, myId) {
  let t = performance.now(),
    nick = (id) => state?.players.find((q) => q.id === id)?.name || 'Soldado';
  if (m.kind === 'start') note('CONQUISTA  /  PRIMERO EN SUMAR ' + GOAL);
  if (m.kind === 'capture') note(team[m.team] + ' CONTROLA ' + points[m.point].name.toUpperCase());
  if (m.kind === 'hit') hitTime = t;
  if (m.kind === 'hurt') damage = t;
  if (m.kind === 'kill') logs.push([t, nick(m.killer) + '   ›   ' + nick(m.victim)]);
  if (m.kind === 'revive') logs.push([t, '✚  ' + nick(m.id) + '   ›   ' + nick(m.to)]);
  if (m.kind === 'team' && m.id === myId) note('NUEVO EQUIPO  /  ' + team[m.team]);
}
export function wipe() {
  marks.clear();
  logs = [];
  message = '';
  expires = 0;
  hitTime = -1;
  damage = -1;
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
export function hud(state, p, cam, ping, ads) {
  let t = performance.now(),
    live = p.hp > 0,
    driver = p.seat === 0,
    vehicle = state.vehicles.find((v) => v.id === p.vehicle);
  txt($('squad'),p.squad==null?'':namesSQ[p.squad]+' · '+state.players.filter(q=>squadMate(p,q)).length+'/4  ·  '+glyph(p)+' '+(ROLES[p.role??0]?.name||''));
  txt($('blue'), state.scores[0]);
  txt($('red'), state.scores[1]);
  txt($('net'), state.practice?'LOCAL':state.players.length + '/32   ·   ' + ping + ' ms');
  txt(
    $('notice'),
    state.phase === 'waiting' ? 'ESPERANDO RIVALES  ·  PUNTUACIÓN EN PAUSA' : t < expires ? message : state.practice?'PRÁCTICA EN SOLITARIO':'',
  );
  logs = logs.filter((it) => it[0] > t - 3600).slice(-3);
  txt($('log'), logs.map((e) => e[1]).join('\n'));
  $('log').style.whiteSpace = 'pre';
  $('hit').hidden = hitTime <= 0 || t - hitTime > 175;
  $('damage').style.opacity = damage > 0 ? Math.max(0, 1 - (t - damage) / 650) : 0;
  const armored = vehicle?.kind === 1;
  $('aim').hidden = driver || armored || !live || ads > 0.48 || p.reload > 0 || p.sprint;
  $('death').hidden = live && state.phase !== 'ended';
  if (!$('death').hidden) {
    let end = state.phase === 'ended';
    txt(
      $('death').firstElementChild,
      end ? (p.team === state.winner ? 'VICTORIA' : 'DERROTA') : 'FUERA DE COMBATE',
    );
    txt(
      $('death').lastElementChild,
      (end ? 'NUEVA RONDA EN ' : 'REAPARICIÓN EN ') + Math.ceil(end ? state.reset : p.respawn) + ' s',
    );
  }
  html('health', '<small style="color:' + tint[p.team] + '">' + team[p.team] + '</small> ' + Math.ceil(p.hp));
  const quadV = isQuad(vehicle);
  html(
    'ammo',
    driver || armored
      ? Math.round(Math.abs(vehicle?.speed || 0) * 3.6) +
          ' <small>KM/H · ' +
          (armored ? 'BLINDAJE ' : quadV ? 'ATV ' : '4×4 ') +
          Math.ceil(((vehicle?.hp || 0) / kindOf(vehicle).hp) * 100) +
          '%' +
          (armored && driver ? ' · ' + (vehicle.cool > 0.05 ? 'CARGANDO' : 'CAÑÓN LISTO') : '') +
          '</small>'
      : p.gun===5?'CUCHILLO': '<small>'+WEAPONS[p.gun||0].name+'</small> ' + p.ammo + ' <small>/ ' + p.reserve + '</small><small class="grenades">◆ ' + (p.grenades ?? 0) + '</small>',
  );
  let near = state.vehicles.find(
    (v) => v.team === p.team && v.hp > 0 && v.seats.includes(null) && dist(v, p) < kindOf(v).use,
  );
  $('use').hidden = !live || (!vehicle && !near);
  txt(
    $('use'),
    (touch ? '' : '[E]  ') +
      (vehicle ? 'BAJAR' : near?.seats[0] ? 'SUBIR · PASAJERO' : near?.kind === 1 ? 'TOMAR EL BLINDADO' : isQuad(near) ? 'SUBIR AL CUATRICICLO' : 'CONDUCIR 4×4'),
  );
  $('touch').classList.toggle('driving', driver);
  $('touch').classList.toggle('armor', armored && driver);
  $('game').classList.toggle('driver', driver);
  let tip = '';
  if (!touch && !document.pointerLockElement) tip = 'CLIC PARA TOMAR EL CONTROL';
  else if (armored && driver)
    tip = touch ? 'JOYSTICK CONDUCE · CAÑÓN Y AMETRALLADORA A LA DERECHA' : 'V VISOR · CLIC CAÑÓN · DERECHO COAXIAL';
  else if (armored) tip = 'PASAJERO PROTEGIDO';
  else if (driver) tip = touch ? 'JOYSTICK PARA CONDUCIR · CÁMARA' : 'WASD PARA CONDUCIR · V CÁMARA';
  else if (p.reload > 0) tip = 'RECARGANDO  ' + p.reload.toFixed(1) + ' s';
  else if (!p.ammo) tip = p.reserve ? 'RECARGÁ EL ARMA' : 'VOLVÉ A TU BASE PARA REABASTECERTE';
  else if (p.protect > 0) tip = 'PROTECCIÓN DE BASE';
  txt($('tip'), tip);
  let inZone = -1;
  points.forEach((pt, i) => {
    const a = state.points[i],
      d = dist(pt, p),
      c = color(a.owner),
      el = tags[i];
    if (d <= CAPTURE_RADIUS) inZone = i;
    $('territory').children[i].style.setProperty('--c', c);
    el.firstElementChild.style.setProperty('--c', c);
    txt(el.lastElementChild, Math.round(d) + ' m');
    project(el, pt, cam, 8.4);
    if (d < 13) el.hidden = true;
    el.style.opacity = ads > 0.4 ? 0 : 0.92;
    if (Math.abs(view.x) < 0.078 && Math.abs(view.y) < 0.14) el.hidden = true;
  });
  $('capture').hidden = inZone < 0 || !live;
  if (inZone >= 0) {
    let a = state.points[inZone],
      frac = Math.round(Math.abs(a.progress) * 100);
    let tag =
      state.phase === 'waiting'
        ? 'EN ESPERA'
        : a.contested
          ? 'EN DISPUTA'
          : a.owner === p.team && frac === 100
            ? 'BAJO CONTROL'
            : a.progress * (p.team ? 1 : -1) < 0
              ? 'NEUTRALIZANDO'
              : 'CAPTURANDO';
    txt(
      $('capture').firstElementChild,
      points[inZone].name.toUpperCase() + '  ·  ' + tag + '  ' + frac + '%',
    );
    let bar = $('capture').lastElementChild.firstElementChild;
    bar.style.width = frac + '%';
    bar.style.background = tint[a.progress > 0 ? 1 : 0];
  }
  let n = 0;
  function tag(pt, str, h) {
    if (!labels[n]) {
      labels[n] = document.createElement('div');
      $('tags').append(labels[n]);
    }
    let el = labels[n++];
    el.style.color = color(p.team);
    txt(el, str);
    project(el, pt, cam, h);
  }
  for (let q of state.players)
    if (
      q.id !== p.id &&
      q.team === p.team &&
      q.hp > 0 &&
      dist(q, p) < 100 &&
      !(p.vehicle >= 0 && q.vehicle === p.vehicle)
    ) {
      tag(q, (squadMate(p,q)?'★ ':'') + glyph(q) + '  ' + q.name, q.crouch ? 1.62 : 2.14);
      const ally = labels[n - 1]; if(squadMate(p,q)) ally.style.color='#a8ee91';
      if (!ally.hidden)
        for (let el of tags) {
          if (el.hidden) continue;
          let x = Math.abs(parseFloat(ally.style.left) - parseFloat(el.style.left)),
            y = Math.abs(parseFloat(ally.style.top) - parseFloat(el.style.top));
          if (x < 5.6 && y < 8.5) el.hidden = true;
        }
    }
  // Compañeros caídos (el médico los ve de lejos) y rivales marcados por un tirador.
  for (let q of state.players) {
    if (q.team === p.team && q.id !== p.id && q.hp <= 0 && q.respawn > 0.4 && state.phase === 'playing') {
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
  if (!vehicle && ads<.4)
    for (let v of state.vehicles)
      if (v.team === p.team && v.hp > 0 && dist(v, p) < 32 && !v.seats[0])
        tag(v, (v.kind === 1 ? (v.id>=6?(v.team?'B-2':'M-2'):'BLINDADO') : isQuad(v) ? 'CUATRICICLO' : '4×4') + '  ·  ' + Math.round(dist(v, p)) + ' m', v.kind === 1 ? 3.4 : isQuad(v) ? 1.85 : 2.48);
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
