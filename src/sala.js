// La partida corre en esta página y el que la crea juega adentro (runHall). La usan el mismo wifi (openHall, acá
// abajo) y las partidas por internet (anfitrion.js).
import { Match } from './match.js';
import { DT } from './shared.js';
import { attend, card } from './portero.js';
import { normaPropia } from './reglas.js';
const enc = new TextEncoder(),
  dec = new TextDecoder();
// Con el juego en segundo plano (una llamada, un mensaje) los relojes de la página van a un paso por segundo
// y la partida se le frenaría a todos. El de un Worker sigue a su ritmo.
export function pulse(beat) {
  let worker = null,
    spare = 0;
  const plain = () => (spare ||= setInterval(beat, 10));
  try {
    const at = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),10)'], { type: 'text/javascript' }));
    worker = new Worker(at);
    worker.onmessage = beat;
    worker.onerror = () => (worker?.terminate(), (worker = null), plain());
    setTimeout(() => URL.revokeObjectURL(at), 5000);
  } catch {
    plain();
  }
  return () => (worker?.terminate(), (worker = null), clearInterval(spare));
}
// every: qué hacer en cada latido del reloj, además de la partida. shut: qué hacer al cerrar.
export function runHall({ bots, shut, every = () => {} }) {
  const match = new Match();
  match.setRoom(bots);
  match.setGarage(bots?.garage);
  if (bots?.norma) match.setNorma(normaPropia(bots.norma));
  // El anfitrión juega por la misma puerta que los demás, sin salir de la página.
  const mine = {
      readyState: 1,
      bufferedAmount: 0,
      send: (data) => queueMicrotask(() => socket.readyState === 1 && socket.onmessage?.({ data })),
      close: () => socket.close(),
    },
    seat = attend(match, mine),
    socket = {
      readyState: 0,
      bufferedAmount: 0,
      hall: true,
      match,
      send(text) {
        if (this.readyState === 1) seat.hear(text);
      },
      close() {
        if (this.readyState === 3) return;
        this.readyState = mine.readyState = 3;
        stopClock();
        seat.bye();
        shut();
      },
    };
  // Mismo reloj que el servidor: 30 pasos por segundo, y se manda uno de cada dos.
  let prev = performance.now(),
    acc = 0,
    ticks = 0;
  const stopClock = pulse(() => {
    const now = performance.now();
    acc = Math.min(DT * 4, acc + (now - prev) / 1000);
    prev = now;
    while (acc >= DT) {
      match.tick();
      if (++ticks % 2 === 0) match.publish();
      acc -= DT;
    }
    every(now);
  });
  return {
    match,
    socket,
    open() {
      if (socket.readyState) return;
      socket.readyState = 1;
      socket.onopen?.();
    },
    // Se cortó lo que sostenía la sala: se avisa al juego.
    fall(why) {
      if (socket.readyState === 3) return;
      const end = socket.onclose;
      socket.close();
      end?.(why);
    },
  };
}
// Anfitrión de una partida en el mismo wifi, en el celular: los demás llegan por el cartero nativo
// (android/src/Red.java), que junta a todos en una sola conexión. Cada mensaje lleva adelante
// [quién: 2 bytes][qué: 0 entró, 1 texto, 2 cuadro del juego, 8 se fue, 9 echarlo].
export function openHall({ link, bots, seal, onCard = () => {} }) {
  const guests = new Map(),
    wire = new WebSocket(link),
    hall = runHall({
      bots,
      shut() {
        clearInterval(news);
        for (const id of [...guests.keys()]) guests.get(id).ws.close();
        wire.onclose = null;
        // Un instante para que salgan los avisos de cierre.
        setTimeout(() => wire.close(), 60);
      },
    }),
    { match, socket } = hall,
    news = setInterval(() => onCard(card(match, seal)), 1000);
  wire.binaryType = 'arraybuffer';
  const post = (id, type, data) => {
    if (wire.readyState !== 1) return;
    const body = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength),
      f = new Uint8Array(body.length + 3);
    (f[0] = id & 255), (f[1] = id >> 8), (f[2] = type);
    f.set(body, 3);
    wire.send(f);
  };
  const enter = (id) => {
    const ws = {
      readyState: 1,
      get bufferedAmount() {
        return wire.bufferedAmount;
      },
      send: (d) => post(id, typeof d === 'string' ? 1 : 2, d),
      close() {
        if (this.readyState !== 1) return;
        this.readyState = 3;
        post(id, 9, '');
        out(id);
      },
    };
    guests.set(id, { ws, seat: attend(match, ws) });
  };
  const out = (id) => {
    const g = guests.get(id);
    if (!g) return;
    guests.delete(id);
    g.ws.readyState = 3;
    g.seat.bye();
  };
  wire.onopen = hall.open;
  wire.onerror = wire.onclose = () => hall.fall();
  wire.onmessage = ({ data }) => {
    const b = new Uint8Array(data),
      id = b[0] | (b[1] << 8);
    if (b[2] === 0) enter(id);
    else if (b[2] === 8) out(id);
    else if (b[2] === 1) guests.get(id)?.seat.hear(dec.decode(b.subarray(3)));
  };
  return socket;
}
