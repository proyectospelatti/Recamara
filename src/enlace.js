// Conexión directa entre el anfitrión y cada jugador por internet (WebRTC, sin servidor en el medio). De los dos lados
// se maneja como un WebSocket, así la partida y el resto del juego no se enteran. Tres carriles:
//  juego   sin orden y sin repetir: los cuadros de la partida (anfitrión) y los movimientos (jugador). Si uno se pierde,
//          el siguiente trae todo; esperar al viejo daría un tirón.
//  tiros   sin orden, pero siempre llegan.
//  avisos  en orden y siempre llegan: entrar, bajas, armas, nombres.
import { STATE, SHOT } from './codec.js';
const LANES = [
    ['juego', { ordered: false, maxRetransmits: 0 }],
    ['tiros', { ordered: false }],
    ['avisos', { ordered: true }],
  ],
  ZIP = 3, // cuadro comprimido
  MAXFRAME = 16384, // un cuadro abierto, con 32 soldados en el istmo, ronda los 3 kB
  MAXTEXT = 65536,
  MAXPACK = 4096, // lo más grande que puede mandar un jugador
  STALE = 7000, // ms sin cuadros: el anfitrión se fue
  IDLE = 25000; // ms sin nada de un jugador: se fue o dejó el juego en segundo plano
export const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const online = () => typeof RTCPeerConnection === 'function';

// ---------- Cuadros comprimidos ----------
// Un cuadro de 8 contra 8 baja de 1,5 kB a 0,8: entra en un solo paquete y se pierde la mitad de veces.
export async function squeeze(bytes) {
  if (typeof CompressionStream !== 'function') return bytes;
  const body = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()),
    out = new Uint8Array(body.length + 1);
  out[0] = ZIP;
  out.set(body, 1);
  return out.length < bytes.byteLength ? out : bytes;
}
export async function unsqueeze(bytes) {
  const parts = [],
    r = new Blob([bytes.subarray(1)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    // Nada legítimo se infla más que esto.
    if ((n += value.length) > MAXFRAME) return void r.cancel().catch(() => {});
    parts.push(value);
  }
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) out.set(p, o), (o += p.length);
  return out;
}
const lanes = (pc) =>
  Object.fromEntries(
    LANES.map(([name, how], id) => {
      const ch = pc.createDataChannel(name, { ...how, negotiated: true, id });
      ch.binaryType = 'arraybuffer';
      return [name, ch];
    }),
  );
const whenOpen = (ways, go) => {
  let left = LANES.length;
  for (const ch of Object.values(ways)) ch.onopen = () => --left || go();
};
// Espera los caminos que se encuentran enseguida (así viajan con la oferta) y manda aparte los que tardan.
function paths(pc, late) {
  const spare = [];
  let sent = false,
    timer = 0,
    done;
  const ready = new Promise((r) => (done = r));
  const go = () => {
    if (sent) return;
    sent = true;
    clearTimeout(cap);
    done();
  };
  const cap = setTimeout(go, 1500);
  let soon = 0;
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate) return go();
    if (!sent) {
      // El camino por internet (srflx o relay) es el que importa: apenas aparece, sale.
      if (/ typ (srflx|relay)/.test(candidate.candidate)) soon ||= setTimeout(go, 120);
      return;
    }
    if (!candidate.candidate) return;
    spare.push(candidate.toJSON ? candidate.toJSON() : candidate);
    timer ||= setTimeout(() => ((timer = 0), pc.signalingState !== 'closed' && late(JSON.stringify(spare.splice(0)))), 200);
  };
  return ready;
}
async function takePaths(pc, text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return;
  }
  if (Array.isArray(list)) for (const c of list.slice(0, 20)) if (c && typeof c.candidate === 'string') await pc.addIceCandidate(c).catch(() => {});
}
// Lo que se firma con la contraseña es la huella del cifrado de esta conexión: no sirve para ninguna otra.
export const print = (sdp) => (String(sdp).match(/a=fingerprint:[^\r\n]+/g) || []).sort().join('|');

// ---------- Del lado del anfitrión: uno por jugador ----------
// Devuelve un objeto como los WebSocket del servidor: { readyState, bufferedAmount, send, close }.
export function receive({ offer, ice, late, onOpen, onText, onInputs, onEnd }) {
  const pc = new RTCPeerConnection({ iceServers: ice }),
    way = lanes(pc),
    stat = { bytes: 0, frames: 0, skipped: 0 };
  let heard = performance.now(),
    since = heard,
    count = 0,
    lastSeq = -1;
  const ws = {
    readyState: 0,
    pc,
    stat,
    get bufferedAmount() {
      return way.avisos.bufferedAmount + way.tiros.bufferedAmount;
    },
    send(data) {
      if (this.readyState !== 1) return;
      try {
        if (typeof data === 'string') {
          stat.bytes += data.length;
          return (data.startsWith('{"t":"pong"') ? way.juego : way.avisos).send(data);
        }
        const kind = data[0] ?? new Uint8Array(data)[0];
        stat.bytes += data.byteLength;
        if (kind === SHOT) return way.tiros.send(data);
        // Con el camino tapado se saltea este cuadro: el próximo trae todo, y encolarlo solo sumaría demora.
        if (way.juego.bufferedAmount > 3500) return void stat.skipped++;
        stat.frames++;
        way.juego.send(data);
      } catch {
        this.close();
      }
    },
    // why: lo que se le dice al jugador antes de cortar.
    close(code, why) {
      if (this.readyState === 3) return;
      const was = this.readyState;
      this.readyState = 3;
      clearTimeout(timer);
      if (was === 1 && way.avisos.readyState === 'open') {
        try {
          way.avisos.send(JSON.stringify({ t: 'fin', why: String(why || '').slice(0, 160) }));
        } catch {}
        setTimeout(() => pc.close(), 250);
      } else pc.close();
      onEnd();
    },
    // El anfitrión la llama cada tanto: ¿sigue ahí?
    check(now) {
      if (this.readyState === 1 && now - heard > IDLE) this.close(1001, 'Pasó mucho tiempo sin señal de tu juego.');
    },
  };
  const timer = setTimeout(() => ws.close(), 20000);
  const hear = (go) => ({ data }) => {
    if (ws.readyState !== 1) return;
    heard = performance.now();
    if (heard - since > 1000) (since = heard), (count = 0);
    // Un juego normal manda unos 35 mensajes por segundo.
    if (++count > 200 || typeof data !== 'string' || data.length > MAXPACK) return ws.close(1008, 'Mensaje fuera de protocolo');
    go(data);
  };
  way.avisos.onmessage = hear(onText);
  way.tiros.onmessage = hear(() => ws.close(1008, 'Mensaje fuera de protocolo'));
  // Cada paquete repite los dos movimientos anteriores, por si alguno se perdió.
  way.juego.onmessage = hear((data) => {
    if (data[0] === '{') return onText(data);
    let list;
    try {
      list = JSON.parse(data);
    } catch {
      return ws.close(1007, 'JSON incorrecto');
    }
    if (!Array.isArray(list) || list.length > 4) return ws.close(1008, 'Mensaje fuera de protocolo');
    for (const m of list) if (m && m.t === 'input' && m.seq > lastSeq) (lastSeq = m.seq), onInputs(m);
  });
  for (const ch of Object.values(way)) ch.onclose = ch.onerror = () => ws.close();
  pc.onconnectionstatechange = () => /failed|closed/.test(pc.connectionState) && ws.close();
  whenOpen(way, () => {
    if (ws.readyState) return;
    clearTimeout(timer);
    ws.readyState = 1;
    heard = performance.now();
    onOpen();
  });
  const known = pc.setRemoteDescription({ type: 'offer', sdp: offer });
  const answer = (async () => {
    await known;
    const ready = paths(pc, late);
    await pc.setLocalDescription(await pc.createAnswer());
    await ready;
    return pc.localDescription.sdp;
  })();
  answer.catch(() => ws.close());
  return { ws, answer, paths: (text) => known.then(() => takePaths(pc, text), () => {}) };
}

// ---------- Servidor oficial ----------
// Va por WebSocket (con TLS). Se envuelve para que se porte igual que la conexión directa: abre los cuadros comprimidos
// y avisa en palabras cuando se corta.
export function dial(url) {
  const ws = new WebSocket(url),
    socket = {
      readyState: 0,
      online: true,
      official: true,
      get bufferedAmount() {
        return ws.bufferedAmount;
      },
      send(text) {
        if (this.readyState === 1) ws.send(text);
      },
      close() {
        if (this.readyState === 3) return;
        this.readyState = 3;
        ws.close();
      },
    };
  let newest = -Infinity,
    why = '';
  const end = (text) => {
    if (socket.readyState === 3) return;
    const tell = socket.onclose;
    socket.close();
    tell?.(text);
  };
  const state = (b) => {
    if (socket.readyState !== 1 || b.byteLength < 20) return;
    const t = new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat64(1);
    if (t > newest) (newest = t), socket.onmessage?.({ data: b });
  };
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => ((socket.readyState = 1), socket.onopen?.());
  ws.onmessage = ({ data }) => {
    if (typeof data === 'string') {
      if (data.startsWith('{"t":"fin"')) return void (why = plainWhy(data));
      return socket.onmessage?.({ data });
    }
    const b = new Uint8Array(data);
    if (b[0] === ZIP) unsqueeze(b).then((q) => q && state(q), () => {});
    else if (b[0] === STATE) state(b);
    else socket.onmessage?.({ data: b });
  };
  ws.onclose = () => end(why || (socket.readyState ? 'Se cortó la conexión con el servidor.' : 'El servidor no contesta. Probá en un rato.'));
  return socket;
}
const plainWhy = (data) => {
  try {
    return String(JSON.parse(data).why || '').replace(/[<>&"]/g, '').slice(0, 160);
  } catch {
    return '';
  }
};

// ---------- Del lado del que entra ----------
// begin(oferta) la deja en el buzón de la sala y devuelve { send, listen, stop } para seguir la correspondencia.
// Devuelve algo que se usa como un WebSocket; onclose recibe el motivo en palabras.
export function reach({ ice, begin, onStage = () => {} }) {
  const pc = new RTCPeerConnection({ iceServers: ice }),
    way = lanes(pc),
    queue = [],
    stat = { frames: 0, late: 0, bytes: 0, gap: 0 };
  let newest = -Infinity,
    heard = 0,
    watch = 0,
    mail = null,
    why = '';
  const socket = {
    readyState: 0,
    online: true,
    pc,
    stat,
    get bufferedAmount() {
      return way.juego.bufferedAmount * 8 + way.avisos.bufferedAmount;
    },
    send(text) {
      if (this.readyState !== 1) return;
      try {
        if (text.startsWith('{"t":"input"')) return sendInput(text);
        (text.startsWith('{"t":"ping"') ? way.juego : way.avisos).send(text);
      } catch {}
    },
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      clearInterval(watch);
      clearTimeout(deadline);
      mail?.stop();
      pc.close();
    },
  };
  // Lo que está en falso o en cero no viaja: del otro lado vale lo mismo.
  const sendInput = (text) => {
    const m = JSON.parse(text);
    for (const k in m) if (m[k] === false || m[k] === null || ((k === 'f' || k === 's') && !m[k])) delete m[k];
    for (const k of ['yaw', 'pitch', 'f', 's']) if (m[k]) m[k] = Math.round(m[k] * 1e5) / 1e5;
    queue.push(JSON.stringify(m));
    if (queue.length > 3) queue.shift();
    way.juego.send('[' + queue.join(',') + ']');
  };
  const end = (reason) => {
    if (socket.readyState === 3) return;
    const tell = socket.onclose;
    socket.close();
    tell?.(why || reason);
  };
  const state = (bytes) => {
    if (socket.readyState !== 1 || bytes.byteLength < 20) return;
    // Llegan sin orden garantizado: uno más viejo que el último ya no sirve.
    const t = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(1);
    if (!(t > newest) || !(t < 1e9)) return void stat.late++;
    newest = t;
    const now = performance.now();
    if (heard) stat.gap += (Math.min(1000, now - heard) - stat.gap) * 0.05;
    heard = now;
    stat.frames++;
    socket.onmessage?.({ data: bytes });
  };
  way.juego.onmessage = ({ data }) => {
    if (typeof data === 'string') return void (data.length < 200 && !data.includes('-') && socket.onmessage?.({ data }));
    if (data.byteLength > MAXFRAME) return;
    stat.bytes += data.byteLength;
    const b = new Uint8Array(data);
    if (b[0] === STATE) state(b);
    else if (b[0] === ZIP) unsqueeze(b).then((q) => q && q[0] === STATE && state(q), () => {});
  };
  way.tiros.onmessage = ({ data }) => typeof data !== 'string' && data.byteLength <= 32 && socket.onmessage?.({ data: new Uint8Array(data) });
  way.avisos.onmessage = ({ data }) => {
    if (typeof data !== 'string' || data.length > MAXTEXT) return;
    if (data.startsWith('{"t":"fin"')) {
      why = plainWhy(data);
      return end('El anfitrión cerró la partida.');
    }
    socket.onmessage?.({ data });
  };
  const gone = 'Se cortó la conexión con el anfitrión.';
  for (const ch of Object.values(way)) ch.onclose = ch.onerror = () => end(gone);
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') end(socket.readyState ? gone : BLOCKED);
    else if (pc.connectionState === 'closed') end(gone);
  };
  whenOpen(way, () => {
    if (socket.readyState) return;
    clearTimeout(deadline);
    mail?.stop();
    socket.readyState = 1;
    heard = performance.now();
    let was = heard,
      beat = 0;
    watch = setInterval(() => {
      const now = performance.now();
      // La página estuvo frenada (otra aplicación adelante): no se culpa al anfitrión por ese rato.
      if (now - was > 2500) heard = now;
      was = now;
      if (now - heard > STALE) return end(gone);
      // Señal de vida, por si el juego está minimizado y no manda movimientos.
      if (++beat % 10 === 0) socket.send('{"t":"ping","n":-1}');
    }, 500);
    onStage(3);
    socket.onopen?.();
  });
  let answered = false;
  // Desde que se manda la oferta: el anfitrión mira su buzón cada 2,5 s y después hay que abrir el camino.
  let deadline = setTimeout(() => end('Los servidores de encuentro no contestan. Revisá tu conexión.'), 15000);
  (async () => {
    let late = null;
    const early = [],
      ready = paths(pc, (t) => (late ? late(t) : early.push(t)));
    onStage(0);
    await pc.setLocalDescription(await pc.createOffer());
    await ready;
    if (socket.readyState === 3) return;
    const box = await begin(pc.localDescription.sdp);
    if (socket.readyState === 3) return void box.stop();
    mail = box;
    late = box.send;
    early.splice(0).forEach(late);
    onStage(1);
    clearTimeout(deadline);
    deadline = setTimeout(() => end(answered ? BLOCKED : 'El anfitrión no contesta. Puede que haya cerrado el juego.'), 13000);
    const spare = [];
    box.listen(async (kind, data) => {
      if (kind === 'no') return end(NO[data] || 'El anfitrión no te dejó entrar.');
      if (kind === 'respuesta' && !answered) {
        answered = true;
        onStage(2);
        await pc.setRemoteDescription({ type: 'answer', sdp: data }).catch(() => end('El anfitrión contestó algo que no se entiende.'));
        for (const c of spare) await takePaths(pc, c);
      } else if (kind === 'hielo') answered ? await takePaths(pc, data) : spare.push(data);
    });
  })().catch((e) => end(e.message || 'No se pudo conectar.'));
  return socket;
}
export const BLOCKED = 'No se pudo abrir un camino directo hasta el anfitrión. Suele pasar con datos móviles: probá con wifi, o entrá a otra partida.';
export const NO = { cerrada: 'El anfitrión cerró la partida.', clave: 'La contraseña no es correcta.', llena: 'La partida se llenó.', ocupado: 'El anfitrión está atendiendo a otros. Probá de nuevo en unos segundos.' };
