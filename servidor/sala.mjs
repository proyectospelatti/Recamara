// Una sala oficial en su propio hilo. Cada hilo arma su mapa: puertas, vidrios y árboles caídos son de esa sala y nada más.
// Habla con oficial.mjs por mensajes: el que tiene las conexiones es él.
import { parentPort, workerData } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';
import { Match } from '../src/match.js';
import { attend, tally } from '../src/portero.js';
import { DT } from '../src/shared.js';
const { bots, tope, garage, norma } = workerData,
  match = new Match(),
  guests = new Map(); // conexión → { ws, seat, mark }
match.rewind = 0.4;
if (bots) match.defaultRoom = match.setRoom(bots);
if (garage) match.setGarage((match.defaultGarage = garage));
if (norma) match.setNorma(norma);
let last = { raw: null, zip: null },
  crowd = []; // los que reciben el mismo cuadro
const post = (...m) => parentPort.postMessage(m);
const squeeze = (raw) => {
  const body = deflateSync(new Uint8Array(raw), { level: 4 }),
    out = new Uint8Array(body.length + 1);
  out[0] = 3;
  out.set(body, 1);
  return out;
};
function enter(id, mark) {
  const g = { mark };
  g.ws = {
    readyState: 1,
    bufferedAmount: 0,
    send(d) {
      if (typeof d === 'string') return post('di', id, d);
      if (new Uint8Array(d, 0, 1)[0] !== 1) return post('di', id, new Uint8Array(d));
      if (last.raw !== d) last = { raw: d };
      crowd.push(id);
    },
    close(code, why) {
      if (this.readyState !== 1) return;
      this.readyState = 3;
      post('fuera', id, String(why || ''));
      out(id);
    },
  };
  guests.set(id, g);
  g.seat = attend(match, g.ws, { free: false });
  if (guests.size > tope) g.ws.close(1013, 'La partida se llenó.');
}
function out(id) {
  const g = guests.get(id);
  if (!g) return;
  guests.delete(id);
  g.ws.readyState = 3;
  g.seat?.bye();
}
const orders = {
  aviso: (t) => match.notice(t),
  reiniciar: () => match.reset(),
  expulsar: (who) => [...guests.values()].forEach((g) => g.mark === who && g.ws.close(1008, 'El dueño del juego te sacó de la partida.')),
};
parentPort.on('message', ([what, id, data]) => {
  if (what === 'entra') enter(id, data);
  else if (what === 'marca') guests.has(id) && (guests.get(id).mark = data);
  else if (what === 'dice') guests.get(id)?.seat.hear(data);
  else if (what === 'sale') out(id);
  else if (what === 'orden') orders[id]?.(data);
});
let prev = performance.now(),
  acc = 0,
  ticks = 0,
  cost = 0, // ms por paso, suavizado
  worst = 0,
  shown = prev;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(DT * 4, acc + (now - prev) / 1000);
  prev = now;
  // Sin nadie adentro la partida queda en pausa: el procesador es para las salas con gente.
  if (!guests.size) (acc = 0), (cost *= 0.99);
  while (acc >= DT) {
    const t = performance.now();
    match.tick();
    if (++ticks % 2 === 0) {
      crowd = [];
      match.publish();
      if (crowd.length) post('todos', crowd, squeeze(last.raw));
    }
    const ms = performance.now() - t;
    cost += (ms - cost) * 0.02;
    worst = Math.max(worst, ms);
    acc -= DT;
  }
  if (now - shown > 1000) {
    shown = now;
    for (const g of [...guests.values()]) if (g.seat?.client && match.time - g.seat.client.lastInput > 120) g.ws.close(1001, 'Pasó mucho tiempo sin señal de tu juego.');
    post('info', { gente: guests.size, soldados: match.clients.size, paso: cost, peor: worst, ahora: tally(match, (c) => [...guests.values()].find((g) => g.seat?.client === c)?.mark || '') });
    worst = 0;
  }
}, 10);
