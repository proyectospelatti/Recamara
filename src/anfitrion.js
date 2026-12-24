// Anfitrión de una partida por internet: la partida corre en este equipo (runHall), la sala se anuncia en la lista y
// cada jugador llega por una conexión directa (enlace.js) con las mismas reglas que en el wifi (portero.js).
import { runHall } from './sala.js';
import { attend, tally } from './portero.js';
import { receive, squeeze, print, STUN } from './enlace.js';
import { ask, tell, cleanIce, deviceMark, zone, VERSION } from './salas.js';
import { sha } from './huella.js';
import { mapId } from './map.js';
import { SHOT } from './codec.js';
export const phone = !!globalThis.C17Red || (globalThis.matchMedia?.('(pointer:coarse)').matches ?? false);
// Cuántas personas por partida. Medido con 8 contra 8: cada jugador le pide al anfitrión unos 100 kb/s de subida (180 en
// el istmo lleno). Un celular mueve además la partida y su propia pantalla.
export const PEOPLE = phone ? { max: 8, usual: 6 } : { max: 16, usual: 8 };
const BEAT = 2500, // ms entre latidos: es también lo que espera como mucho el que golpea la puerta
  RUSH = 600, // mientras alguien está entrando
  AWAY = 120000; // ms que un celular puede quedar en segundo plano antes de cerrar la partida
// La contraseña nunca viaja: viaja esta prueba, atada a la sala y al cifrado de esa conexión.
export const proof = (key, id, sdp) => sha('cota17|' + key + '|' + id + '|' + print(sdp));
// Una oferta de juego trae un solo canal de datos: nada de audio, video ni otra cosa.
export const plainOffer = (sdp) => typeof sdp === 'string' && sdp.length < 7000 && /^v=0\r?\n/.test(sdp) && (sdp.match(/^m=/gm) || []).length === 1 && /^m=application /m.test(sdp);

export function openRoom({ name, bots, mode = 'juntos', people = PEOPLE.usual, key = '', seal }) {
  const max = Math.max(2, Math.min(PEOPLE.max, people | 0)),
    sheet = { nombre: name, mapa: mapId, modo: mode, tropas: bots?.n || 0, nivel: bots?.level ?? 1, tope: max, clave: key ? 1 : 0, zona: zone, equipo: phone ? 'cel' : 'pc', version: VERSION, sello: seal, marca: deviceMark },
    peers = new Map(); // visita → { peer, seat, link }
  let room = null, // { id, ficha } que dio la lista
    ice = STUN,
    seen = 0,
    next = Infinity,
    asking = false,
    fails = 0,
    hiddenAt = 0,
    done = [], // órdenes del dueño del juego ya cumplidas
    last = { raw: null, zip: null };
  const hall = runHall({
      bots,
      every(now) {
        if (now >= next && !asking) beat(now);
        for (const q of peers.values()) q.peer.ws.check(now);
        if (hiddenAt && now - hiddenAt > AWAY) hall.fall('Tu partida se cerró porque el juego quedó mucho tiempo en segundo plano.');
      },
      shut() {
        next = Infinity;
        removeEventListener('pagehide', bye);
        document.removeEventListener('visibilitychange', away);
        for (const q of [...peers.values()]) q.peer.ws.close(1001, 'El anfitrión cerró la partida.');
        if (room) ask('cerrar', { id: room.id, ficha: room.ficha }).catch(() => {});
        globalThis.C17Red?.anfitrion?.(false);
      },
    }),
    { match, socket } = hall;
  // Con más demora que en el wifi, se revisa un poco más atrás lo que el tirador veía.
  match.rewind = 0.45;
  const crowd = () => 1 + [...peers.values()].filter((q) => q.seat).length;
  const bye = () => {
    if (room) tell('cerrar', { id: room.id, ficha: room.ficha });
    for (const q of peers.values()) q.peer.ws.close(1001, 'El anfitrión cerró la partida.');
  };
  const away = () => (hiddenAt = document.hidden && phone ? performance.now() : 0);
  addEventListener('pagehide', bye);
  document.addEventListener('visibilitychange', away);
  // Todos reciben el mismo cuadro: se comprime una sola vez.
  const zip = (raw) => (last.raw === raw ? last.zip : (last = { raw, zip: squeeze(new Uint8Array(raw)).catch(() => new Uint8Array(raw)) }).zip);
  function admit(visit, letter) {
    const no = (why) => ask('carta', { id: room.id, ficha: room.ficha, visita: visit, tipo: 'no', dato: why }).catch(() => {});
    let o;
    try {
      o = JSON.parse(letter);
    } catch {
      return no('formato');
    }
    if (peers.has(visit) || !plainOffer(o?.sdp)) return no('formato');
    if (key && o.llave !== proof(key, room.id, o.sdp)) return no('clave');
    if (peers.size + 1 >= max) return no('llena');
    if ([...peers.values()].filter((q) => !q.seat).length >= 5) return no('ocupado');
    const home = room,
      post = (tipo, dato) => ask('carta', { id: home.id, ficha: home.ficha, visita: visit, tipo, dato }).catch(() => {});
    const q = { seat: null, peer: null };
    q.peer = receive({
      offer: o.sdp,
      ice,
      late: (t) => post('hielo', t),
      onOpen() {
        q.seat = attend(match, link);
        next = 0; // que la lista muestre enseguida cuántos hay
      },
      onText: (t) => q.seat?.hear(t),
      onInputs: (m) => q.seat?.take(m),
      onEnd() {
        if (peers.get(visit) !== q) return;
        peers.delete(visit);
        q.seat?.bye();
        q.seat = null;
        if (next !== Infinity) next = 0;
      },
    });
    const { ws } = q.peer,
      link = {
        get readyState() {
          return ws.readyState;
        },
        get bufferedAmount() {
          return ws.bufferedAmount;
        },
        send(d) {
          if (typeof d === 'string' || new Uint8Array(d, 0, 1)[0] === SHOT) ws.send(d);
          else zip(d).then((z) => ws.send(z));
        },
        close: (code, why) => ws.close(code, why),
      };
    peers.set(visit, q);
    q.peer.answer.then((sdp) => post('respuesta', sdp), () => no('formato'));
  }
  // Quién es quién para el panel: el código de la visita (no dice nada fuera de esta sala).
  const who = (c) => [...peers].find(([, q]) => q.seat?.client === c)?.[0] || '';
  // Órdenes del dueño del juego, desde su panel.
  function obey({ n, tipo, dato }) {
    done.push(n);
    if (tipo === 'aviso') match.notice(String(dato).slice(0, 160));
    else if (tipo === 'expulsar') peers.get(dato)?.peer.ws.close(1008, 'El dueño del juego te sacó de la partida.');
    else if (tipo === 'reiniciar') match.reset();
    else if (tipo === 'cerrar') {
      ask('latido', { id: room.id, ficha: room.ficha, hechas: done }).catch(() => {}).finally(() => hall.fall('El dueño del juego cerró tu partida.'));
    }
  }
  async function beat(now) {
    asking = true;
    try {
      const r = await ask('latido', { id: room.id, ficha: room.ficha, gente: crowd(), hasta: seen, ahora: tally(match, who), hechas: done });
      fails = 0;
      done = [];
      for (const o of r.ordenes || []) obey(o);
      if (socket.readyState !== 1) return void (asking = false);
      for (const c of r.cartas || []) {
        seen = c.n;
        if (socket.readyState !== 1) break;
        if (c.tipo === 'oferta') admit(c.de, c.dato);
        else if (c.tipo === 'hielo') peers.get(c.de)?.peer.paths(c.dato);
      }
    } catch (e) {
      fails++;
      // La lista la dio por muerta (se cortó internet un rato): se anuncia de nuevo. Los que están adentro ni se enteran.
      if (e.code === 'cerrada' || e.code === 'ficha') await list().catch(() => {});
    }
    asking = false;
    if (next === Infinity) return;
    const pending = [...peers.values()].some((q) => !q.seat);
    next = performance.now() + (fails ? Math.min(15000, BEAT * fails) : pending ? RUSH : BEAT);
  }
  async function list() {
    const r = await ask('crear', { ...sheet, gente: crowd() });
    room = { id: r.id, ficha: r.ficha };
    seen = 0;
    ice = cleanIce(r.hielo);
    if (!ice.length) ice = STUN;
    socket.room = { id: r.id, name: r.nombre, changed: r.cambio, max, key: !!key };
  }
  socket.online = true;
  socket.peers = peers;
  list().then(
    () => {
      if (socket.readyState) return void ask('cerrar', { id: room.id, ficha: room.ficha }).catch(() => {});
      next = performance.now() + 800;
      globalThis.C17Red?.anfitrion?.(true);
      hall.open();
    },
    (e) => hall.fall(e.message),
  );
  return socket;
}
