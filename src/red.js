// Jugar con gente del mismo wifi, juntos contra los bots y sin servidor. En el celular hace de anfitrión quien
// crea la sala (sala.js y Red.java); en la PC, el programa que abre el juego (server.js).
import { MAPS, mapId } from './map.js';
import { openHall } from './sala.js';
const native = window.C17Red,
  seal = document.documentElement.dataset.red || '';
let pc = null; // en la PC: lo que contesta el programa local
const LEVEL = ['RECLUTA', 'SOLDADO', 'VETERANO'];
const CSS = `
#lan{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse 70% 65% at 50% 45%,#0b1415d0,#060a0bf4);animation:psVeil .3s ease-out}
#lan[hidden]{display:none}
#lan .box{position:relative;width:min(46rem,95vw);max-height:95dvh;overflow:auto;display:grid;gap:.8rem;padding:1.1rem 1.5rem 1.2rem;background:linear-gradient(180deg,#141e1ff2,#0b1213f7);border:1px solid #ffffff1c;
 clip-path:polygon(0 0,calc(100% - 1.5rem) 0,100% 1.5rem,100% 100%,1.5rem 100%,0 calc(100% - 1.5rem));animation:lanIn .4s cubic-bezier(.2,.9,.25,1.1)}
#lan .box:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;background:linear-gradient(90deg,#84d5fa,#efb85c 50%,#ff9e71)}
#lan h2{margin:0;font:800 2.3rem/.95 Narrow;letter-spacing:.03em;color:#f6f5ec}
#lan h2 span{display:block;margin-top:.35rem;font:600 .86rem Barlow,sans-serif;letter-spacing:.04em;color:#b9c0b7}
#lan button{font:800 1.05rem Narrow;letter-spacing:.1em;color:#e9ebe1;background:#141f20;border:1px solid #ffffff2e;padding:.7rem 1rem;min-height:3rem;cursor:pointer;transition:border-color .2s,transform .15s,background .2s}
#lan button:active{transform:scale(.97)}
#lan .make{display:flex;align-items:center;gap:.9rem;text-align:left;color:#14100a;border:0;background:linear-gradient(100deg,#ffd98a,var(--gold));clip-path:polygon(0 0,100% 0,100% calc(100% - .8rem),calc(100% - .8rem) 100%,0 100%);font-size:1.3rem}
#lan .make[hidden],#lan .cap[hidden]{display:none}
#lan .make small{display:block;font:600 .78rem Barlow,sans-serif;letter-spacing:.02em;opacity:.78}
#lan .make svg{width:2.1rem;height:2.1rem;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
#lan .cap{display:flex;align-items:center;gap:.6rem;font:700 .8rem Narrow;letter-spacing:.22em;color:#a9b2a8}
#lan .cap:after{content:'';flex:1;height:1px;background:#ffffff14}
#lan .dot{flex:none;width:.55rem;height:.55rem;border-radius:50%;background:#7fe07f;box-shadow:0 0 0 0 #7fe07f88}
#lan .busy .dot{animation:lanPing 1.1s ease-out infinite}
#lan .list{display:grid;gap:.45rem;min-height:4.2rem;align-content:start}
#lan .none{padding:1rem;font:600 .9rem/1.45 Barlow,sans-serif;color:#a9b2a8;border:1px dashed #ffffff22}
#lan .room{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:.2rem 1rem;text-align:left;border-left:3px solid var(--gold);animation:lanRow .35s cubic-bezier(.2,.9,.25,1.1) backwards}
#lan .room b{font:800 1.25rem Narrow;letter-spacing:.04em}
#lan .room small{grid-column:1;font:600 .8rem Barlow,sans-serif;letter-spacing:.01em;color:#b9c0b7}
#lan .room .who{grid-row:1/3;grid-column:2;font:800 1.05rem Narrow;letter-spacing:.06em;color:#84d5fa}
#lan .room em{grid-row:1/3;grid-column:3;font:800 1rem Narrow;letter-spacing:.12em;color:var(--gold);font-style:normal}
#lan .room:disabled{opacity:.5;border-left-color:#ffffff44}
#lan .foot{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}
#lan .foot input{flex:1;min-width:9rem;min-height:3rem;padding:.5rem .8rem;background:#0b1213;border:1px solid #ffffff2e;color:#fff;font:600 1rem Barlow,sans-serif}
#lan .say{font:600 .85rem Barlow,sans-serif;color:#ff9e71;min-height:1.1rem}
@keyframes lanIn{from{opacity:0;transform:translateY(1.4rem) scale(.98)}}
@keyframes lanRow{from{opacity:0;transform:translateX(-1rem)}}
@keyframes lanPing{to{box-shadow:0 0 0 .8rem #7fe07f00}}
@media(max-height:520px){#lan .box{gap:.5rem;padding:.8rem 1.1rem}#lan h2{font-size:1.7rem}#lan .list{min-height:3.4rem}#lan .none{padding:.6rem .8rem}}
`;
const WIFI = '<svg viewBox="0 0 24 24"><path d="M2.5 9a14 14 0 0 1 19 0M5.8 12.600a9 9 0 0 1 12.400 0M9 16.100a4.500 4.500 0 0 1 6 0"/><circle cx="12" cy="19.300" r=".9" fill="currentColor"/></svg>';
let root, timer, acts;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
function build() {
  const style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  root = el('section');
  root.id = 'lan';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Jugar en el mismo wifi');
  root.innerHTML =
    '<div class="box"><h2>MISMO WIFI<span>Vos y tus amigos juntos contra los bots. Todos tienen que estar conectados a la misma red.</span></h2>' +
    '<button type="button" class="make">' + WIFI + '<span>CREAR PARTIDA<small>Elegís mapa, tropas y dificultad. Los demás la ven acá abajo.</small></span></button>' +
    '<div class="cap"><b class="dot"></b><span></span></div><div class="list"></div><div class="say" aria-live="polite"></div>' +
    '<div class="foot"><input class="ip" placeholder="¿No aparece? Escribí la dirección del anfitrión" maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="url"><button type="button" class="go">ENTRAR</button><button type="button" class="back">VOLVER</button></div></div>';
  document.body.append(root);
  root.querySelector('.make').onclick = () => (close(), acts.create());
  root.querySelector('.back').onclick = close;
  root.onclick = (e) => e.target === root && close();
  root.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Escape' && close()));
  const go = () => {
    const raw = root.querySelector('.ip').value.trim().replace(/^(ws|http):\/\//i, '').replace(/\/$/, '');
    if (!/^[\w.-]+(:\d{2,5})?$/.test(raw)) return void say('Escribí la dirección que ve el anfitrión en su pausa, por ejemplo 192.168.0.15');
    enter(raw.includes(':') ? raw : raw + ':47817');
  };
  root.querySelector('.go').onclick = go;
  root.querySelector('.ip').onkeydown = (e) => e.key === 'Enter' && go();
}
const say = (t) => (root.querySelector('.say').textContent = t);
const enter = (at) => (close(), acts.join('ws://' + at + '/'));
function close() {
  root.hidden = true;
  clearTimeout(timer);
}
let shown = '';
function paint(busy, net, rooms) {
  const cap = root.querySelector('.cap'),
    list = root.querySelector('.list');
  cap.classList.toggle('busy', busy);
  cap.lastElementChild.textContent = busy ? 'BUSCANDO PARTIDAS EN TU WIFI' : 'PARTIDAS EN TU WIFI';
  const key = JSON.stringify([busy && !rooms.length, net, rooms]);
  if (key === shown) return;
  shown = key;
  list.replaceChildren();
  if (!rooms.length) return void list.append(el('div', 'none', !net ? 'No estás conectado a un wifi. Conectate, o prendé la zona compartida de un celular y que los demás entren ahí.' : busy ? 'Buscando…' : 'Todavía no hay ninguna. Creá una, o pedile a un amigo que la cree: aparece sola.'));
  rooms.forEach(({ at, room }, i) => {
    const b = el('button', 'room'),
      old = room.v !== seal,
      full = room.players >= room.max;
    b.type = 'button';
    b.style.animationDelay = i * 0.05 + 's';
    b.disabled = old || full;
    b.append(el('b', '', 'PARTIDA DE ' + (String(room.name || '').toUpperCase() || at)), el('small', '', (MAPS[room.map]?.title || 'MAPA') + (room.n ? '  ·  ' + room.n + ' VS ' + room.n + '  ·  BOTS ' + (LEVEL[room.level] || '') : '')), el('span', 'who', room.players + (room.players === 1 ? ' JUGADOR' : ' JUGADORES')), el('em', '', old ? 'OTRA VERSIÓN' : full ? 'LLENA' : 'ENTRAR'));
    b.onclick = () => enter(at);
    list.append(b);
  });
}
const parse = (list) =>
  list.flatMap(({ at, room }) => {
    try {
      const r = JSON.parse(room);
      return r.cota17 === 1 && r.players > 0 ? [{ at, room: r }] : [];
    } catch {
      return [];
    }
  });
let last = [];
async function look() {
  if (root.hidden) return;
  let wait = 3500;
  if (native) {
    const s = JSON.parse(native.salas());
    last = parse(s.rooms);
    paint(s.busy, s.net, last);
    if (s.busy) wait = 350;
    else if (performance.now() - asked > 3000) (asked = performance.now()), native.buscar(), (wait = 200);
  } else if (from === 'suelto') {
    // ¿El programa está abierto y esta es otra pestaña? Se sigue en la buena.
    try {
      if ((await (await fetch(HOMEPC + 'sala')).json()).cota17 === 1) return void (location.href = HOMEPC);
    } catch {}
    root.querySelector('.make').hidden = true;
    root.querySelector('.cap').hidden = true;
    root.querySelector('.list').replaceChildren(el('div', 'none', 'Abriste el juego sin su programa. Para crear o buscar partidas, cerrá esta ventana y abrí Jugar-Cota17.cmd, en la carpeta del juego. Si ya sabés la dirección del anfitrión, escribila acá abajo.'));
  } else if (from === 'visita') {
    root.querySelector('.make').hidden = true;
    try {
      const room = await (await fetch('/sala')).json();
      paint(false, true, parse([{ at: location.host, room: JSON.stringify(room) }]));
    } catch {
      paint(false, true, []);
    }
  } else {
    paint(true, true, last);
    try {
      const s = await (await fetch('/red?buscar')).json();
      last = parse(s.rooms);
      paint(false, s.ip.length > 0, last);
    } catch {
      say('El programa del juego no contesta. Cerralo y volvé a abrirlo.');
    }
  }
  clearTimeout(timer);
  timer = setTimeout(look, wait);
}
let asked = -1e4;
export function openLan(a) {
  if (!root) build();
  acts = a;
  shown = '';
  say('');
  root.hidden = false;
  asked = -1e4;
  look();
}
// Desde dónde se abrió el juego: la app, el programa de la PC ('casa'), el navegador de un invitado que
// entró a la dirección del anfitrión ('visita') o el archivo suelto, sin el programa ('suelto').
let from = native ? 'app' : 'suelto';
const HOMEPC = 'http://127.0.0.1:8787/';
export async function lanReady() {
  if (native) return true;
  if (location.protocol === 'file:') return true;
  if (location.protocol !== 'http:') return false;
  try {
    if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)) (pc = await (await fetch('/red')).json()), (from = 'casa');
    else if ((await (await fetch('/sala')).json()).cota17 === 1) from = 'visita';
    else return false;
    return true;
  } catch {
    return false;
  }
}
// En la PC el mapa lo tiene el programa: antes de crear la partida se le pide el elegido.
export async function readyMap() {
  if (from !== 'casa') return;
  const ask = async (q) => (await fetch('/red' + q)).json(),
    r = await ask('?mapa=' + mapId);
  if (r.map === mapId) return;
  if (r.busy) throw Error('Ya hay una partida abierta en esta PC. Entrá a esa, o cerrala primero.');
  if (!r.turn) return;
  for (let i = 0; i < 60; i++) {
    await new Promise((ok) => setTimeout(ok, 250));
    try {
      if ((await ask('')).room.map === mapId) return;
    } catch {}
  }
  throw Error('El programa del juego no pudo cambiar de mapa. Cerralo y volvé a abrirlo.');
}
// Abre la sala y devuelve la conexión del anfitrión, o lanza el motivo por el que no se pudo.
export function hostRoom(name, bots) {
  const sheet = { cota17: 1, v: seal, name, map: mapId, players: 1, max: 32, n: bots.n, level: bots.level };
  if (!native) return { socket: new WebSocket('ws://' + location.host + '/'), at: pc?.ip?.[0] ? pc.ip[0] + ':' + location.port : '' };
  const r = JSON.parse(native.abrir(JSON.stringify(sheet)));
  if (r.error) throw Error(r.error);
  const socket = openHall({ link: 'ws://127.0.0.1:' + r.port + '/host?' + r.key, bots, seal, onCard: (c) => native.info(JSON.stringify(c)) }),
    shut = socket.close.bind(socket);
  socket.close = () => {
    shut();
    setTimeout(() => native.cerrar(), 200);
  };
  return { socket, at: r.ip };
}
