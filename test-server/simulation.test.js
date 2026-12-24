import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { createServer as createTCPServer } from 'node:net';
import { WebSocket } from 'ws';
import { Match, createGameServer, lanAddresses } from '../src/server.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { bases, height, points, vehicles as garages, bounds, solids } from '../src/map.js';
import { DT, RUN, RISE, HOLD, MATCH_TIME, MEDIC, stepPlayer, stepVehicle, clearVehicle, eyeHeight, inBase, seatCount, isQuad } from '../src/shared.js';

const setAt = (p, x, z) => Object.assign(p, { x, z, y: height(x, z), protect: 0, vy: 0, ground: true });
const mock = () => ({
  readyState: 1,
  bufferedAmount: 0,
  events: [],
  send(data) {
    this.events.push(typeof data === 'string' ? JSON.parse(data) : readMessage(new Uint8Array(data), new Map()));
  },
  close() {
    this.readyState = 3;
  },
});
const setup = (size = 2) => {
  const m = new Match();
  const clients = Array.from({ length: size }, (_, i) => m.join(mock(), 'Jugador ' + i));
  return [m, ...clients];
};
const controls = (m, c, input = {}) =>
  m.input(c, { seq: c.serial + 1, yaw: c.p.yaw, pitch: c.p.pitch, ...input });
// Deja terminar las animaciones de subir y bajar.
const settle = (m) => {
  for (let i = 0; i < 150 && [...m.clients.values()].some((c) => c.p.trip > 0); i++) m.tick();
};
function advance(m, count) {
  for (let i = 0; i < count; i++) m.tick();
}
function aim(a, b, dy = 0.9) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  return {
    fire: true,
    ads: true,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(b.y + dy - a.y - eyeHeight(a), Math.hypot(dx, dz)),
  };
}

test('La consola ofrece únicamente direcciones IPv4 privadas de las interfaces útiles', () => {
  const adapter = (address, internal = false) => [{ family: 'IPv4', internal, address }];
  const interfaces = {
    'Wi-Fi': adapter('192.168.1.23'),
    Ethernet: adapter('10.10.0.5'),
    Otro: adapter('172.20.1.2'),
    WSL: adapter('172.22.10.5'),
    Loopback: adapter('127.0.0.1', true),
    Autoconfig: adapter('169.254.17.85'),
    'vEthernet (Default Switch)': adapter('172.20.0.2'),
    Publica: adapter('203.0.113.7'),
  };
  assert.deepEqual(lanAddresses('0.0.0.0', interfaces), ['192.168.1.23', '10.10.0.5', '172.20.1.2']);
  assert.deepEqual(lanAddresses('127.0.0.1', interfaces), []);
  assert.deepEqual(lanAddresses('192.168.1.23', interfaces), ['192.168.1.23']);
});

test(
  'Inicio desde consola, diagnóstico en castellano si el puerto ya está ocupado',
  { timeout: 5000 },
  async (t) => {
    const tcp = createTCPServer();
    tcp.listen(0, '127.0.0.1');
    await once(tcp, 'listening');
    t.after(() => tcp.close());
    const child = spawn(process.execPath, ['src/server.js'], {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(tcp.address().port) },
      windowsHide: true,
    });
    t.after(() => {
      if (child.exitCode === null) child.kill();
    });
    let stderr = '';
    child.stderr.on('data', (buf) => {
      stderr += buf.toString();
    });
    const [exit] = await once(child, 'close');
    assert.equal(exit, 1);
    assert.match(stderr, /puerto .+ está ocupado/);
  },
);

test('Los cuatro jeeps pueden salir en línea recta los primeros 48 metros', () => {
  const [m] = setup();
  for (const v of m.vehicles.filter((v) => v.kind === 0)) {
    let maxSpeed = 0;
    for (let i = 0; i < 145; i++) {
      stepVehicle(v, { f: 1, s: 0 }, DT, m.vehicles);
      assert.ok(clearVehicle(v, v.x, v.z, v.yaw, m.vehicles));
      maxSpeed = Math.max(maxSpeed, Math.abs(v.speed));
      if (Math.abs(v.x - garages[v.id].x) > 48 && v.speed > 24) break;
    }
    assert.ok(Math.abs(v.x - garages[v.id].x) > 48, 'Bloqueo de salida en jeep ' + v.id);
    // El empuje cae con la velocidad: a los 48 m ya supera los 65 km/h.
    assert.ok(maxSpeed > 16.5, 'Velocidad baja en jeep ' + v.id + ': ' + maxSpeed);
  }
});

test('Asignación, límite, validación, reequilibrio y partida vacía', () => {
  const [m, ...players] = setup(32);
  assert.deepEqual(m.counts(), [16, 16]);
  assert.equal(m.join(mock(), 'Más'), undefined);
  assert.equal(m.clients.size, 32);
  assert.equal(new Set(players.map((c) => [c.p.x, c.p.z].join())).size, 32);
  const synced=decodeState(encodeState(m.state())).players;
  for(const team of [0,1])for(let squad=0;squad<4;squad++)
    assert.equal(synced.filter(p=>p.team===team&&p.squad===squad).length,4);
  const a = players[0];
  controls(m, a, { f: 5000, team: 1, hp: 999, kills: 120, vehicle: 2, ammo: 9, x: 250, z: -300, seq: 12 });
  controls(m, a, { seq: 11, yaw: 0 });
  controls(m, a, { seq: 13, yaw: NaN });
  m.tick();
  assert.equal(a.p.seq, 12);
  assert.ok(Math.abs(a.p.x - bases[0].x - 4.4 * DT) < 0.0001);
  assert.deepEqual([a.p.team, a.p.hp, a.p.kills, a.p.vehicle, a.p.ammo], [0, 100, 0, -1, 30]);
  for (const c of players.filter((c) => c.p.team === 1)) m.leave(c);
  assert.deepEqual(m.counts(), [8, 8]);
  for (const c of players) m.leave(c);
  assert.equal(m.phase, 'waiting');
  assert.deepEqual(m.state().players, []);
  assert.deepEqual(m.scores, [0, 0]);
});

test('Captura, disputa, pausa sin rivales, victoria y nueva partida', () => {
  const [m, a] = setup(1);
  setAt(a.p, 0, -30);
  advance(m, 300);
  assert.equal(m.points[1].progress, 0);
  const b = m.join(mock(), 'Segundo');
  assert.equal(m.phase, 'playing');
  assert.ok(inBase(a.p, 0));
  setAt(a.p, 0, -30);
  advance(m, 240);
  assert.equal(m.points[1].owner, 0);
  const initial = m.scores[0];
  setAt(b.p, 0, -32);
  advance(m, 90);
  assert.equal(m.scores[0], initial);
  assert.equal(m.points[1].contested, true);
  setAt(a.p, -135, 45);
  advance(m, 480);
  assert.equal(m.points[0].owner, 0);
  assert.equal(m.points[1].owner, 1);
  m.leave(b);
  assert.equal(m.phase, 'waiting');
  const score = [...m.scores];
  advance(m, 900);
  assert.deepEqual(m.scores, score);
  m.join(mock(), 'Otro');
  assert.equal(m.phase, 'playing');
  setAt(a.p, 135, 45);
  advance(m, 240);
  assert.equal(m.points[2].owner, 0);
  // La partida se define por tiempo.
  assert.ok(m.left > MATCH_TIME - 60 && m.left < MATCH_TIME);
  m.left = 2;
  for (let i = 0; m.phase === 'playing' && i < 200; i++) m.tick();
  assert.equal(m.phase, 'ended');
  assert.equal(m.winner, 0);
  assert.ok(m.scores[0] > m.scores[1]);
  advance(m, 300);
  assert.equal(m.phase, 'playing');
  assert.deepEqual(m.scores, [0, 0]);
  assert.ok(m.left > MATCH_TIME - 12, 'el reloj vuelve a empezar');
  assert.ok(m.points.every((pt) => pt.owner === -1));
  assert.ok(inBase(a.p, 0));
});

test('Disparos, bajas, reaparición, recarga y curación en base', () => {
  const [m, a, b] = setup();
  setAt(a.p, -3, -30);
  setAt(b.p, 3, -30);
  controls(m, a, aim(a.p, b.p));
  m.tick();
  assert.equal(b.p.hp, 66);
  advance(m, 2);
  assert.equal(b.p.hp, 66);
  advance(m, 4);
  assert.equal(b.p.hp, 0);
  // Queda caído y se desangra; sin médico reaparece en la base al terminar.
  assert.equal(b.p.respawn, MEDIC.bleed);
  assert.equal(b.p.down, true);
  assert.equal(a.p.ammo, 27);
  assert.deepEqual([a.p.kills, b.p.deaths, m.scores[0]], [1, 1, 2]);
  assert.ok(a.ws.events.some((e) => e.kind === 'hit' && e.kill));
  assert.ok(b.ws.events.some((e) => e.kind === 'hurt'));
  controls(m, a, { reload: true });
  m.tick();
  assert.equal(a.p.reload, 2.4);
  advance(m, 72);
  assert.deepEqual([a.p.ammo, a.p.reserve], [30, 117]);
  advance(m, 107 + Math.round((MEDIC.bleed - 6) * 30));
  assert.equal(b.p.hp, 100);
  assert.equal(b.p.protect, 5);
  assert.ok(inBase(b.p, 1));
  setAt(a.p, bases[0].x, 0);
  a.p.hp = 50;
  a.rest = 0;
  advance(m, 130);
  assert.equal(a.p.reserve, 120);
  assert.equal(a.p.hp, 100);
  assert.ok(a.p.protect > 0);
});

test('Disparo a la cabeza, protección, cobertura, munición y fuego amigo', () => {
  const [m, a, b, c] = setup(3);
  m.luck = () => 0.1; // el casco lo salva: queda noqueado en vez de morir
  setAt(a.p, -3, -30);
  setAt(b.p, 3, -30);
  b.p.protect = 4;
  controls(m, a, aim(a.p, b.p, eyeHeight(b.p)));
  m.tick();
  assert.equal(b.p.hp, 100);
  b.p.protect = 0;
  advance(m, 3);
  assert.ok(b.p.hp > 0 && b.p.hp <= 20 && b.p.ko > 0);
  b.p.ko = 0;
  b.p.hp = 37;
  setAt(c.p, 0, -30);
  controls(m, a, aim(a.p, c.p));
  advance(m, 3);
  assert.equal(c.p.hp, 100);
  assert.equal(b.p.hp, 37);
  setAt(a.p, 0, -15);
  setAt(b.p, 0, -1);
  controls(m, a, aim(a.p, b.p));
  advance(m, 3);
  assert.equal(b.p.hp, 37);
  assert.ok(a.ws.events.findLast((e) => e.kind === 'shot').tz < -9);
  a.p.ammo = 1;
  advance(m, 4);
  assert.equal(a.p.ammo, 0);
  assert.ok(a.p.reload > 0);
});

test('Plazas, conducción, salida, colisión, abandono y destrucción del vehículo', () => {
  const [m, a, b, c] = setup(3);
  const v = m.vehicles[0];
  for (const p of [a, b, c]) {
    setAt(p.p, v.x, v.z + 2.8);
    controls(m, p, { use: true });
  }
  m.tick();
  assert.deepEqual(v.seats, [a.p.id, c.p.id, null, null]);
  assert.equal(b.p.vehicle, -1);
  settle(m);
  controls(m, a, { f: 1, fire: true });
  controls(m, c, { fire: true });
  advance(m, 7);
  assert.ok(v.x > garages[0].x);
  assert.equal(a.p.ammo, 30);
  assert.equal(c.p.ammo, 27);
  assert.ok(Math.abs(Math.hypot(c.p.x - a.p.x, c.p.z - a.p.z) - 0.92) < 0.001);
  advance(m, 6);
  controls(m, a, { use: true });
  controls(m, c, { use: true });
  m.tick();
  settle(m);
  assert.deepEqual(v.seats, [null, null, null, null]);
  assert.equal(a.p.vehicle, -1);
  assert.equal(c.p.vehicle, -1);
  // Con alguien parado en el lugar de reaparición, el 4×4 abandonado espera.
  setAt(a.p, garages[0].x, garages[0].z);
  setAt(c.p, garages[0].x - 30, garages[0].z);
  advance(m, 1801);
  assert.notEqual(m.vehicles[0].x, garages[0].x, 'no aparece encima de un soldado');
  setAt(a.p, garages[0].x - 30, garages[0].z + 4);
  advance(m, 2);
  const car = m.vehicles[0];
  assert.equal(car.x, garages[0].x);
  assert.equal(car.z, garages[0].z);
  setAt(car, 0, -30);
  car.hp = 36;
  setAt(a.p, 0, -27);
  setAt(b.p, 0, -36);
  controls(m, a, { use: true });
  controls(m, b, aim(b.p, car, 0.75));
  advance(m, 4);
  assert.equal(car.hp, 0);
  assert.equal(car.respawn, 45);
  assert.equal(a.p.hp, 0);
  assert.equal(b.p.kills, 1);
  advance(m, 1360);
  assert.equal(m.vehicles[0].hp, 450);
});

test('Paridad de movimiento, salto, agacharse, colisión contra una pared y límite del mapa', () => {
  const [m, a] = setup(1);
  const p = { ...a.p };
  for (let i = 0; i < 110; i++) {
    const inp = {
      yaw: -Math.PI / 2,
      pitch: 0,
      f: 1,
      s: 0,
      jump: i === 10,
      crouch: i > 30 && i < 60,
      sprint: i >= 60,
    };
    controls(m, a, inp);
    stepPlayer(p, inp, DT, m.vehicles);
    m.tick();
    assert.equal(p.x, a.p.x);
    assert.equal(p.y, a.p.y);
    assert.equal(p.z, a.p.z);
    if (i === 13) assert.equal(p.ground, false);
    // Agacharse lleva tiempo: a los pocos pasos va por la mitad y recién después llega abajo.
    if (i === 34) assert.ok(eyeHeight(p) > 1.08 && eyeHeight(p) < 1.62);
    if (i === 58) assert.equal(eyeHeight(p), 1.08);
    if (i === 85) assert.equal(p.sprint, true);
  }
  setAt(p, 0, -30);
  for (let i = 0; i < 140; i++) stepPlayer(p, { f: 1, sprint: true, yaw: 0 }, DT);
  assert.ok(p.z > -40 && p.z < -37);
  setAt(p, -bounds.x + 1, 0);
  for (let i = 0; i < 12; i++) stepPlayer(p, { f: 1, sprint: true, yaw: Math.PI / 2 }, DT);
  assert.ok(p.x > -bounds.x);
  const v = m.vehicles[0];
  setAt(v, 0, -30);
  v.yaw = 0;
  for (let i = 0; i < 300; i++) stepVehicle(v, { f: 1, s: 0 }, DT, m.vehicles);
  assert.ok(v.z > -40 && v.z < -33);
  assert.ok(clearVehicle(v, v.x, v.z, v.yaw, m.vehicles));
  assert.ok(Math.abs(v.speed) < 0.1, 'quieto contra la pared: ' + v.speed);
  assert.ok(solids.length > 100 && points.length === 3);
});

test(
  '32 clientes WS simultáneos, sala llena, mensajes no válidos y apertura de una plaza',
  { timeout: 12000 },
  async (t) => {
    const { server, wss, match } = createGameServer();
    const peers = [];
    t.after(async () => {
      for (const p of peers) p.ws.terminate();
      for (const socket of wss.clients) socket.terminate();
      wss.close();
      await new Promise((resolve) => server.close(resolve));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'ws://127.0.0.1:' + server.address().port + '/';
    async function join(name) {
      const ws = new WebSocket(url);
      const p = { ws, frames: 0, shots: 0, roster: new Map() };
      peers.push(p);
      ws.on('message', (raw, binary) => {
        const m = readMessage(binary ? raw : raw.toString(), p.roster);
        if (m.t === 'welcome') p.id = m.id;
        if (m.t === 'error') p.error = m.message;
        if (m.t === 'state') {
          p.state = m;
          p.frames++;
        }
        if (m.kind === 'shot') p.shots++;
      });
      await once(ws, 'open');
      ws.send(JSON.stringify({ t: 'join', name }));
      return p;
    }
    const clients = await Promise.all(Array.from({ length: 32 }, (_, i) => join('Prueba ' + i)));
    await pause(160);
    assert.equal(match.clients.size, 32);
    assert.deepEqual(match.counts(), [16, 16]);
    const extra = await join('Extra');
    await once(extra.ws, 'close');
    assert.match(extra.error, /llena/);
    assert.equal(match.clients.size, 32);
    let seq = 0;
    const sender = setInterval(() => {
      seq++;
      for (const p of clients)
        p.ws.send(
          JSON.stringify({
            t: 'input',
            seq,
            yaw: p.id % 2 ? 1.57 : -1.57,
            pitch: 0.08,
            fire: true,
            s: 0,
            f: 1,
            ads: true,
          }),
        );
    }, 33);
    try {
      for (let i = 0; i < 140; i++) {
        if (
          clients.every((p) => p.frames >= 16 && p.shots >= 120 && p.state.players.every((q) => q.seq > 15))
        )
          break;
        await pause(30);
      }
    } finally {
      clearInterval(sender);
    }
    for (const p of clients) {
      assert.equal(p.state.players.length, 32);
      assert.ok(p.frames >= 16);
      assert.ok(p.shots >= 120);
      assert.ok(p.state.players.every((q) => q.seq > 15 && q.ammo < 30 && q.hp > 0));
    }
    clients[0].ws.send('invalid');
    const [code] = await once(clients[0].ws, 'close');
    assert.equal(code, 1007);
    await pause(80);
    const replacement = await join('Reemplazo');
    await pause(140);
    assert.ok(replacement.id);
    assert.deepEqual(match.counts(), [16, 16]);
  },
);

test(
  'HTTP y WebSocket reales, dos clientes, entrada y salida de jeep, desconexión',
  { timeout: 12000 },
  async (t) => {
    const { server, wss } = createGameServer();
    const peers = [];
    t.after(async () => {
      for (const p of peers) p.ws.terminate();
      for (const socket of wss.clients) socket.terminate();
      wss.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = '127.0.0.1:' + server.address().port;
    const health = async () => (await fetch('http://' + addr + '/health')).json();
    assert.equal((await health()).players, 0);
    assert.equal((await fetch('http://' + addr + '/src/server.js')).status, 404);
    assert.equal((await fetch('http://' + addr + '/health', { method: 'POST' })).status, 405);
    const waitFor = async (pred) => {
      for (let i = 0; i < 150; i++) {
        if (pred()) return;
        await pause(20);
      }
      throw Error('No llegó el estado esperado');
    };
    async function connect(name) {
      const ws = new WebSocket('ws://' + addr + '/');
      const peer = { ws, events: [], seq: 0, roster: new Map(), send: (m) => ws.send(JSON.stringify(m)) };
      peers.push(peer);
      ws.on('message', (raw, binary) => {
        const m = readMessage(binary ? raw : raw.toString(), peer.roster);
        if (m.t === 'welcome') peer.id = m.id;
        if (m.t === 'state') {
          peer.state = m;
          peer.me = m.players.find((p) => p.id === peer.id);
        } else peer.events.push(m);
      });
      await once(ws, 'open');
      peer.send({ t: 'join', name });
      await waitFor(() => peer.me);
      peer.control = (input) =>
        peer.send({ t: 'input', seq: ++peer.seq, yaw: peer.me.yaw, pitch: 0, ...input });
      return peer;
    }
    const a = await connect('Ana!');
    assert.equal(a.me.name, 'Ana');
    assert.equal(a.state.phase, 'waiting');
    const b = await connect('Luis');
    await waitFor(() => a.state.phase === 'playing' && b.state.phase === 'playing');
    assert.notEqual(a.me.team, b.me.team);
    assert.equal((await health()).players, 2);
    a.send({ t: 'ping', n: 88 });
    a.control({ fire: true, ammo: 5000, x: 0, team: 1 });
    await waitFor(
      () =>
        a.events.some((e) => e.t === 'pong' && e.n === 88) &&
        b.events.some((e) => e.kind === 'shot' && e.id === a.id),
    );
    assert.equal(a.me.team, 0);
    assert.ok(a.me.ammo <= 30 && a.me.x < -260);
    const car = a.state.vehicles[0];
    const walking = setInterval(() => {
      const yaw = Math.atan2(a.me.x - car.x, a.me.z - car.z);
      a.control({ f: 1, yaw, sprint: true });
    }, DT * 1000);
    try {
      await waitFor(() => Math.hypot(a.me.x - car.x, a.me.z - car.z) < 3.8);
    } finally {
      clearInterval(walking);
    }
    a.control({ use: true });
    await waitFor(() => a.me.vehicle === 0 && b.state.vehicles[0].seats[0] === a.id && !(a.me.trip > 0));
    a.control({ f: 1 });
    await waitFor(() => b.state.vehicles[0].speed > 0);
    await pause(400);
    a.control({ use: true });
    await waitFor(() => a.me.vehicle === -1 && b.state.vehicles[0].seats[0] === null);
    b.ws.close();
    await waitFor(() => a.state.phase === 'waiting');
    assert.equal(a.state.players.length, 1);
    assert.equal((await health()).players, 1);
  },
);

test('Formato binario: el estado ida y vuelta conserva los datos y ocupa poco', () => {
  const m = new Match();
  const cs = Array.from({ length: 32 }, (_, i) => m.join(mock(), 'Jugador ' + i));
  advance(m, 40);
  const s = m.state(),
    bin = encodeState(s),
    json = JSON.stringify(s);
  const back = decodeState(new Uint8Array(bin), new Map(cs.map((c) => [c.p.id, c.p.name])));
  assert.ok(bin.byteLength * 5 < json.length, 'binario ' + bin.byteLength + ' vs JSON ' + json.length);
  for (const [i, p] of s.players.entries()) {
    const q = back.players[i];
    assert.equal(q.id, p.id);
    assert.equal(q.name, p.name);
    assert.equal(q.team, p.team);
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(q[k] - p[k]) <= 0.011, k);
    assert.ok(Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))) < 0.001);
    assert.deepEqual([q.hp, q.ammo, q.reserve, q.vehicle, q.seat, q.seq], [p.hp, p.ammo, p.reserve, p.vehicle, p.seat, p.seq]);
  }
  assert.deepEqual(back.vehicles.map((v) => v.seats), s.vehicles.map((v) => v.seats));
  assert.equal(back.phase, s.phase);
  assert.deepEqual(back.scores, s.scores);
});

test('Compensación de lag: se acierta donde el tirador veía al rival, con límite de 300 ms', () => {
  const [m, a, b] = setup();
  advance(m, 2);
  setAt(a.p, 86, -100);
  setAt(b.p, 86, -130);
  // b corre de costado a 7 m/s; a apunta adonde estaba hace 150 ms.
  for (let i = 0; i < 12; i++) {
    b.p.x += 7 * DT;
    b.p.z = -130;
    b.p.y = height(b.p.x, b.p.z);
    m.tick();
  }
  const seen = m.time - 0.15,
    old = m.history.findLast((h) => h.time <= seen).players.get(b.p.id);
  const aimAt = { ...b.p, x: old.x, y: old.y, z: old.z };
  b.p.protect = 0;
  const hp = b.p.hp;
  controls(m, a, { ...aimAt && aim(a.p, aimAt), vt: seen });
  m.tick();
  assert.equal(b.p.hp,hp,'en vuelo');
  controls(m,a,{});advance(m,6);
  assert.ok(b.p.hp < hp, 'con rebobinado el disparo debe acertar');
  // Sin el dato de tiempo, el mismo disparo pasa por detrás.
  advance(m, 4);
  const hp2 = b.p.hp;
  b.p.x += 1.2;
  controls(m, a, { ...aim(a.p, aimAt) });
  m.tick();
  assert.equal(b.p.hp, hp2, 'sin rebobinado no debe acertar');
  // Pedir un momento de hace 2 s no da más de 300 ms de ventaja.
  assert.ok(m.past(m.time - 2) !== null);
  const limit = m.past(m.time - 2).players.get(b.p.id);
  assert.ok(Math.abs(limit.x - b.p.x) < 7 * 0.35 + 1.3);
});

test('Granadas: rebotan, explotan a los 3 s, dañan con la distancia y la pared cubre', () => {
  const [m, a, b, c] = setup(3);
  advance(m, 2);
  assert.equal(a.p.grenades, 2);
  // a (equipo 0) lanza hacia un rival a 12 m en campo abierto.
  setAt(a.p, 120, -150);
  setAt(b.p, 120, -162);
  setAt(c.p, 60, -150);
  for (const q of [a.p, b.p, c.p]) q.protect = 0;
  controls(m, a, { toss: true, yaw: 0, pitch: 0.05 });
  m.tick();
  assert.equal(a.p.grenades, 1);
  assert.equal(m.grenades.length, 0, 'sigue en la mano');
  while (!m.grenades.length && m.time < 9) m.tick();
  assert.equal(m.grenades.length, 1);
  const g = m.grenades[0];
  let rested = false;
  for (let i = 0; i < 100; i++) {
    m.tick();
    if (!m.grenades.length) break;
    rested ||= Math.hypot(g.vx, g.vz) < 0.5;
    assert.ok(g.y >= height(g.x, g.z) - 0.01, 'no atraviesa el suelo');
  }
  assert.equal(m.grenades.length, 0, 'explotó');
  assert.ok(m.time > 3, 'mecha de 3 s');
  assert.ok(b.p.team !== a.p.team);
  const blast = a.ws.events.findLast((e) => e.kind === 'blast');
  assert.ok(blast, 'evento de explosión');
  const near = Math.hypot(b.p.x - blast.x, b.p.z - blast.z) < 8.5;
  if (near) assert.ok(b.p.hp < 100, 'daña al rival cercano');
  assert.equal(c.p.hp, 100, 'no daña lejos');
  // Reabastecimiento en la base.
  setAt(a.p, bases[0].x, 0);
  advance(m, 70);
  assert.equal(a.p.grenades, 1, "ni en la base se reponen solas");
});

test('Granadas: la cobertura reduce el daño', () => {
  const [m, a, b] = setup();
  advance(m, 2);
  const wall = solids.find((s) => s.h > 2 && s.w > 6 && Math.abs(s.x) < 200);
  // granada pegada a un lado de la pared, rival del otro lado y otro rival al descubierto a la misma distancia.
  const gz = wall.z + wall.d / 2 + 0.6;
  m.grenades.push({ id: 99, owner: a.p.id, team: a.p.team, x: wall.x, y: height(wall.x, gz) + 0.05, z: gz, vx: 0, vy: 0, vz: 0, fuse: 0.01 });
  setAt(b.p, wall.x, wall.z - wall.d / 2 - 0.8);
  b.p.protect = 0;
  const behind = Math.hypot(b.p.z - gz, 0);
  m.tick();
  if (behind < 8.5) assert.ok(100 - b.p.hp <= 20, 'detrás de la pared recibe poco: ' + (100 - b.p.hp));
});

test('Blindado: sale de la base, gira en el lugar, la torreta sigue la mira y el cañón destruye un 4×4', () => {
  const [m, a, b] = setup();
  advance(m, 2);
  const apc = m.vehicles.find((v) => v.kind === 1 && v.team === a.p.team);
  assert.equal(apc.hp, 1800);
  // Subir y manejar
  setAt(a.p, apc.x, apc.z + 3.2);
  controls(m, a, { use: true });
  m.tick();
  settle(m);
  assert.equal(a.p.vehicle, apc.id);
  const x0 = apc.x;
  for (let i = 0; i < 130; i++) {
    controls(m, a, { f: 1, yaw: apc.yaw, pitch: 0 });
    m.tick();
  }
  assert.ok(Math.abs(apc.x - x0) > 25, 'avanza: ' + (apc.x - x0).toFixed(1));
  assert.ok(Math.abs(apc.speed) <= 13.001);
  // Frenar y girar en el lugar
  for (let i = 0; i < 90; i++) {
    controls(m, a, { f: apc.speed > 0.1 ? -1 : 0, yaw: apc.yaw, pitch: 0 });
    m.tick();
  }
  const yaw0 = apc.yaw;
  for (let i = 0; i < 30; i++) {
    controls(m, a, { s: 1, yaw: apc.yaw, pitch: 0 });
    m.tick();
  }
  assert.ok(Math.abs(apc.speed) < 0.35 && Math.abs(apc.yaw - yaw0) > 0.3, 'gira sobre su eje: ' + apc.speed + ' ' + (apc.yaw - yaw0));
  // Torreta: apunta a un 4×4 enemigo puesto en campo abierto
  const jeep = m.vehicles.find((v) => v.kind === 0 && v.team !== a.p.team);
  Object.assign(jeep, { x: apc.x, z: apc.z - 40, y: apc.y }); // a la misma altura: el cañón baja hasta 8°
  const want = Math.atan2(-(jeep.x - apc.x), -(jeep.z - apc.z));
  const pitch = Math.atan2(jeep.y + 0.8 - (apc.y + 2.12), 40);
  for (let i = 0; i < 120; i++) {
    controls(m, a, { yaw: want, pitch });
    m.tick();
  }
  const rel = Math.atan2(Math.sin(apc.yaw + apc.ty - want), Math.cos(apc.yaw + apc.ty - want));
  assert.ok(Math.abs(rel) < 0.02, 'torreta orientada');
  controls(m, a, { yaw: want, pitch, fire: true });
  m.tick();
  assert.ok(a.ws.events.some((e) => e.kind === 'cannon'));
  assert.ok(jeep.hp>0,'proyectil en vuelo');
  controls(m,a,{});advance(m,6);
  assert.equal(jeep.hp, 0, 'el cañón destruye el 4×4');
  assert.ok(a.ws.events.some((e) => e.kind === 'destroy' && e.vehicle === jeep.id), 'aviso de destrucción intacto');
  assert.ok(apc.cool > 1, 'recarga del cañón');
  // El fusil apenas raya el blindado
  setAt(b.p, apc.x + 25, apc.z);
  b.p.protect = 0;
  const hp = apc.hp;
  controls(m, b, aim(b.p, apc, 1));
  advance(m, 3);
  assert.ok(hp - apc.hp <= 3 * 3 && hp - apc.hp > 0, 'daño de fusil mínimo');
  // El conductor no recibe balas dentro
  assert.equal(a.p.hp, 100);
});

test('Choques: el 4×4 pierde vida según la velocidad y se abolla en la zona del golpe', () => {
  const [m, a] = setup();
  advance(m, 2);
  const jeep = m.vehicles.find((v) => v.kind === 0 && v.team === a.p.team);
  setAt(a.p, jeep.x, jeep.z + 2.8);
  controls(m, a, { use: true });
  m.tick();
  settle(m);
  assert.equal(a.p.vehicle, jeep.id);
  // Se lanza a toda velocidad contra una pared cercana al camino.
  const wall = solids.find((b) => b.h > 1.5 && Math.min(b.w, b.d) > 0.5 && Math.abs(b.x) < 150 && Math.abs(b.z) < 100);
  const z = wall.z + wall.d / 2 + 30;
  Object.assign(jeep, { x: wall.x, z, y: height(wall.x, z), yaw: 0, speed: 24 });
  let hit = false;
  for (let i = 0; i < 120 && !hit; i++) {
    controls(m, a, { f: 1 });
    m.tick();
    hit = jeep.dents[0] > 0;
  }
  assert.ok(hit, 'chocó de frente');
  assert.ok(jeep.hp < 450, 'perdió vida: ' + jeep.hp);
  assert.equal(jeep.dents[1], 0, 'la cola sigue sana');
  // Un roce lento no daña.
  for (let i = 0; i < 30; i++) controls(m, a, { f: 0 }), m.tick();
  const hp = jeep.hp;
  Object.assign(jeep, { speed: 3 });
  for (let i = 0; i < 20; i++) {
    controls(m, a, { f: 0.2 });
    m.tick();
  }
  assert.equal(jeep.hp, hp, 'un toque lento no quita vida');
});

test('Reaparición: el vehículo destruido espera su tiempo, deja restos sólidos y vuelve limpio', () => {
  const [m, a, b] = setup();
  advance(m, 2);
  const jeep = m.vehicles.find((v) => v.kind === 0 && v.team === b.p.team);
  Object.assign(jeep, { x: 0, z: -100, y: height(0, -100), yaw: 0 });
  // Abandonado casi un minuto y después destruido: igual espera su tiempo.
  advance(m, 1700);
  jeep.dents = [0.8, 0, 0.5, 0];
  m.hurtVehicle(jeep, 999, a.p);
  assert.equal(jeep.hp, 0);
  advance(m, 200);
  assert.equal(m.vehicles[jeep.id], jeep, 'no reaparece antes de tiempo');
  // Los restos frenan a un soldado que camina contra ellos.
  setAt(a.p, jeep.x, jeep.z + 4);
  for (let i = 0; i < 40; i++) {
    controls(m, a, { f: 1, yaw: 0 });
    m.tick();
  }
  assert.ok(a.p.z > jeep.z + 1.1, 'los restos son sólidos: ' + (a.p.z - jeep.z).toFixed(2));
  advance(m, 1180);
  const fresh = m.vehicles[jeep.id];
  assert.notEqual(fresh, jeep, 'reapareció');
  assert.equal(fresh.hp, 450);
  assert.deepEqual(fresh.dents, [0, 0, 0, 0]);
  assert.equal(fresh.x, garages[jeep.id].x);
});

test('Armería: el equipo se monta al entrar, en la base o al reaparecer; silenciador y láser llegan a todos', () => {
  const m = new Match();
  const a = m.join(mock(), 'Con equipo', 7),
    b = m.join(mock(), 'Sin equipo');
  assert.equal(a.p.kit, 7);
  assert.equal(b.p.kit, 0);
  // Láser: solo se prende si lo lleva montado.
  controls(m, a, { beam: true });
  controls(m, b, { beam: true });
  assert.equal(a.p.beam, true);
  assert.equal(b.p.beam, false);
  const st = decodeState(encodeState(m.state()), new Map());
  const pa = st.players.find((p) => p.id === a.p.id);
  assert.equal(pa.kit, 7);
  assert.equal(pa.beam, true);
  // Con silenciador el disparo viaja marcado; sin él, no.
  m.phase = 'playing';
  a.p.ammo = b.p.ammo = 30;
  advance(m, 2);
  controls(m, a, { fire: true, beam: true });
  controls(m, b, { fire: true });
  advance(m, 3);
  const shots = b.ws.events.filter((e) => e.kind === 'shot');
  assert.equal(shots.find((e) => e.id === a.p.id).quiet, true);
  assert.equal(shots.find((e) => e.id === b.p.id).quiet, false);
  // Fuera de la base el cambio espera; al volver se monta.
  setAt(b.p, 0, 0);
  m.setKit(b, 2);
  assert.equal(b.p.kit, 0);
  setAt(b.p, bases[b.p.team].x, bases[b.p.team].z);
  m.tick();
  assert.equal(b.p.kit, 2);
  // Al sacar el láser se apaga.
  m.setKit(b, 0);
  m.tick();
  assert.equal(b.p.kit, 0);
  assert.equal(b.p.beam, false);
});

test('Disparar corriendo: el tiro espera a que el arma salga del pique y sale adonde se apunta', () => {
  const [m, a, b] = setup();
  setAt(a.p, -3, -30);
  setAt(b.p, 3, -30);
  const look = aim(a.p, b.p);
  // Corriendo hacia adelante unos pasos.
  for (let i = 0; i < 6; i++) {
    controls(m, a, { f: 1, sprint: true, yaw: look.yaw, pitch: look.pitch });
    m.tick();
  }
  assert.equal(a.p.sprint, true);
  // Un toque de gatillo sin soltar el stick: deja de correr y no dispara todavía.
  controls(m, a, { f: 1, sprint: true, fire: true, yaw: look.yaw, pitch: look.pitch });
  m.tick();
  assert.equal(a.p.sprint, false);
  assert.equal(a.p.ammo, 30);
  const wait = Math.round(RISE / DT);
  let fired = 0;
  for (let i = 1; i <= wait + 2; i++) {
    controls(m, a, { f: 1, sprint: true, yaw: look.yaw, pitch: look.pitch });
    m.tick();
    // Mientras el arma vuelve al frente no se puede volver a correr.
    if (i < wait) assert.equal(a.p.sprint, false);
    if (!fired && a.p.ammo < 30) fired = i;
  }
  assert.ok(fired >= wait - 1 && fired <= wait, 'disparó en el paso ' + fired + ', se esperaba ' + wait);
  assert.equal(a.p.ammo, 29);
  assert.ok(b.p.hp < 100, 'el tiro va adonde apunta');
  // Caminando (sin correr) el disparo sale en el acto.
  controls(m, a, { fire: false });
  advance(m, 10);
  const before = a.p.ammo;
  controls(m, a, { f: 1, fire: true, yaw: look.yaw, pitch: look.pitch });
  m.tick();
  assert.equal(a.p.ammo, before - 1);
});

test('Blindado: la coaxial dispara al soldado que apunta la torreta y el cañón tarda 4 s en recargar', () => {
  const [m, a, b] = setup();
  advance(m, 2);
  const apc = m.vehicles.find((v) => v.kind === 1 && v.team === a.p.team);
  setAt(a.p, apc.x, apc.z + 3.2);
  controls(m, a, { use: true });
  m.tick();
  settle(m);
  assert.equal(a.p.vehicle, apc.id);
  // Un rival a pie, a 30 m al frente, en campo abierto
  setAt(b.p, apc.x, apc.z - 30);
  Object.assign(b.p, { y: apc.y, protect: 0, hp: 100 });
  const want = Math.atan2(-(b.p.x - apc.x), -(b.p.z - apc.z));
  const pitch = Math.atan2(b.p.y + 1 - (apc.y + 2.06), 30);
  for (let i = 0; i < 150; i++) {
    controls(m, a, { yaw: want, pitch });
    m.tick();
    setAt(b.p, apc.x, apc.z - 30);
    b.p.y = apc.y;
  }
  a.ws.events.length = 0;
  for (let i = 0; i < 30 && b.p.hp > 0; i++) {
    controls(m, a, { yaw: want, pitch, coax: true });
    m.tick();
    setAt(b.p, apc.x, apc.z - 30);
    b.p.y = apc.y;
  }
  const shots = a.ws.events.filter((e) => e.kind === 'shot');
  assert.ok(shots.length >= 2 && shots.every((e) => e.weapon === 1), 'ráfagas de la coaxial: ' + shots.length);
  assert.ok(shots.length <= 12, 'cadencia limitada');
  assert.ok(b.p.hp <= 0 || b.p.respawn > 0, 'la coaxial abate al soldado');
  // El cañón sigue disponible y su recarga viaja entera en el estado
  const before = a.ws.events.length;
  controls(m, a, { yaw: want, pitch, fire: true });
  m.tick();
  assert.ok(apc.cool > 3.9, 'recarga del cañón de 4 s');
  const enc = decodeState(encodeState(m.state()), new Map());
  assert.ok(Math.abs(enc.vehicles[apc.id].cool - apc.cool) < 0.03, 'la recarga viaja completa al cliente');
  assert.ok(a.ws.events.length > before);
});

import {vehicleHit,soldierHit} from '../src/server.js';
import {velocity,kindOf} from '../src/shared.js';
import {obstacleDistance} from '../src/collision.js';

test('Armas, cargadores individuales, cuchillo, postura y 4x viajan en estado',()=>{
  const [m,a]=setup();
  m.setKit(a,15);
  a.p.ammo=12;
  m.changeGun(a,4);
  assert.equal(a.p.ammo,10);
  assert.ok(velocity(4,false)<velocity(0,false));
  advance(m,11);
  m.changeGun(a,5);
  assert.equal(a.p.kit,0);
  advance(m,11);
  m.changeGun(a,0);
  assert.equal(a.p.ammo,12);
  for(let i=0;i<45;i++){controls(m,a,{prone:true,sprint:true,f:1});m.tick()}
  const q=decodeState(encodeState(m.state())).players[0];
  assert.equal(q.kit,15);assert.equal(q.prone,true);assert.equal(q.sprint,false);
  assert.ok(eyeHeight(q)<.5);
  assert.equal(soldierHit(q,q.x,q.y+1,q.z+3,0,0,-1,0).body,Infinity);
});
test('Blindados ligeros, ángulo, torre y espacio sin blindaje',()=>{
  const [m]=setup();
  assert.equal(m.vehicles.length,12);
  const v={...m.vehicles[4],x:0,y:0,z:0,yaw:0};
  assert.ok(kindOf(m.vehicles[6]).hp<kindOf(v).hp);
  const front=vehicleHit(v,0,1,-6,0,0,1);
  assert.equal(front.zone,'FRENTE');
  assert.equal(vehicleHit(v,0,2,-6,0,0,1).zone,'TORRE');
  assert.equal(vehicleHit(v,1.5,2,-6,0,0,1).t,Infinity);
  assert.ok(vehicleHit(v,-2,1,-6,.6,0,.8).effective>front.effective);
});
test('Colisión de tronco y hueco por encima del tronco',()=>{
  const t=solids.find(o=>o.kind==='tree' && o.h>5);
  const ray=h=>obstacleDistance(t.x,t.y+h,t.z-1,0,0,1,2);
  assert.ok(ray(1.5)<1);assert.equal(ray(t.h*.8),2);
});
test('El salto asistido permite superar una barrera baja',()=>{
 const [m,a]=setup();
 const b=solids.find(o=>o.kind==='bags'&&o.d>o.w&&o.x<0);
 setAt(a.p,b.x-.5*b.w-.38,b.z);
 const start=a.p.y;let peak=start;
 for(let i=0;i<36;i++){
   stepPlayer(a.p,{yaw:-Math.PI/2,f:1,jump:i===0},DT,[]);
   peak=Math.max(peak,a.p.y);
 }
 assert.ok(peak>=b.y+b.h);
 assert.ok(a.p.x>b.x+b.w*.5);
});

test('Ambas pistolas solo admiten silenciador, incluso si se cambia el equipo en base',()=>{
  const [m,a]=setup();
  m.setKit(a,15);
  for(const gun of [3,4]){
    m.setKit(a,15,gun===3?{role:1,primary:3}:{role:0,primary:0,secondary:4});
    if(a.p.gun!==gun){m.changeGun(a,gun);advance(m,11);}
    assert.equal(a.p.kit,1);assert.equal(a.p.beam,false);
    m.setKit(a,14);assert.equal(a.p.kit,0);
    m.setKit(a,15);assert.equal(a.p.kit,1);
    controls(m,a,{beam:true});advance(m,12);
    assert.equal(a.p.beam,false);
  }
  m.changeGun(a,0);
  assert.equal(a.p.kit,15);
});

test('El blindaje frontal del pesado rechaza al ligero y la trasera recibe daño',()=>{
 const [m,a]=setup(), light=m.vehicles[6],heavy=m.vehicles[5];
 Object.assign(light,{x:0,z:0,y:45,yaw:0,ty:0,tp:0,cool:0});
 Object.assign(heavy,{x:0,z:-12,y:46,yaw:Math.PI});
 const hp=heavy.hp;
 m.cannon(a,light);
 // Sin perforar solo queda el golpe en la chapa (o un raspón si rebota).
 assert.ok(heavy.hp>=hp-20,'sin perforar: '+(hp-heavy.hp));
 assert.ok(a.ws.events.some(e=>e.kind==='plate' && !e.penetrated && ['GLACIS','FRENTE BAJO'].includes(e.zone)));
 heavy.yaw=0;light.cool=0;
 m.cannon(a,light);
 assert.ok(heavy.hp<hp);
 assert.ok(a.ws.events.some(e=>e.kind==='plate' && e.penetrated && e.zone==='TRASERA'));
});

import {practice} from '../src/practice.js';
test('Práctica local sin servidor, disparo y cierre sin más frames',async()=>{
 const socket=practice(), events=[], roster=new Map();
 socket.onmessage=({data})=>events.push(readMessage(data,roster));
 await Promise.resolve();
 const send=m=>socket.send(JSON.stringify(m));
 send({t:'join',name:'Local',kit:24});
 send({t:'input',seq:1,yaw:0,pitch:0,fire:true});
 await Promise.resolve();
 const state=events.findLast(m=>m.t==='state');
 assert.equal(state.phase,'playing');
 assert.equal(state.players.length,1);
 assert.equal(state.players[0].kit,24);
 assert.equal(state.players[0].ammo,29);
 const n=events.length;
 socket.close();send({t:'input',seq:2,yaw:0,pitch:0});await Promise.resolve();
 assert.equal(events.length,n);
});
test('Ópticas, sin pérdida de los bits de postura y accesorios',()=>{
 const [m,c]=setup();
 for(const optic of [0,4,12,16,24]){
  m.setKit(c,optic|3);
  c.p.prone=true;
  const q=decodeState(encodeState(m.state())).players[0];
  assert.equal(q.kit,optic|3);
  assert.equal(q.prone,true);
 }
 m.setKit(c,24|3,{secondary:4});
 m.changeGun(c,4);
 assert.equal(c.p.kit,1);
});

test('Solo una primaria y una secundaria activas según lo elegido en la armería',async()=>{
 const [m,a]=setup();
 // P-9 es primaria del médico (subfusil) y P-45 la secundaria.
 m.setKit(a,1,{role:1,primary:3,secondary:4});
 assert.equal(a.p.gun,3);
 assert.equal(a.p.ammo,17);
 assert.equal(a.p.reserve,68);
 m.changeGun(a,0);assert.equal(a.p.gun,3);
 m.changeGun(a,1);assert.equal(a.p.gun,3);
 m.changeGun(a,2);assert.equal(a.p.gun,3);
 // Cambiar a FAL-7 y P-45 en base: aplica enseguida y rechaza armas no equipadas.
 m.setKit(a,1,{role:0,primary:1,secondary:4});
 assert.equal(a.p.gun,1);
 assert.equal(a.p.ammo,20);
 assert.equal(a.p.reserve,100);
 m.changeGun(a,0);assert.equal(a.p.gun,1);
 m.changeGun(a,2);assert.equal(a.p.gun,1);
 m.changeGun(a,3);assert.equal(a.p.gun,1);
 m.changeGun(a,4);assert.equal(a.p.gun,4);
 assert.equal(a.p.ammo,10);
 advance(m,11);
 m.changeGun(a,5);assert.equal(a.p.gun,5);
 advance(m,11);
 a.p.ammo=1;
 m.changeGun(a,1);assert.equal(a.p.gun,1);
 assert.equal(a.p.ammo,20);
 a.p.ammo=13;
 // Fuera de base, cambiar en la armería no cambia las armas hasta volver o reaparecer.
 setAt(a.p,0,0);
 m.setKit(a,0,{role:1,primary:2,secondary:4});
 assert.equal(a.p.gun,1);
 assert.equal(a.p.ammo,13);
 advance(m,11);
 m.changeGun(a,2);assert.equal(a.p.gun,1);
 m.changeGun(a,3);assert.equal(a.p.gun,1);
 // Al volver a la base, se monta el nuevo loadout y se descartan las armas anteriores.
 setAt(a.p,bases[a.p.team].x,bases[a.p.team].z);
 m.tick();
 assert.equal(a.p.gun,2);
 assert.equal(a.p.ammo,32);
 assert.equal(a.p.reserve,128);
 advance(m,11);
 m.changeGun(a,1);assert.equal(a.p.gun,2);
 m.changeGun(a,4);assert.equal(a.p.gun,4);
 // Práctica local reenvía primaria/secundaria y avisa loadout activo.
 const socket=practice(), events=[], roster=new Map();
 socket.onmessage=({data})=>events.push(readMessage(data,roster));
 await Promise.resolve();
 const send=msg=>socket.send(JSON.stringify(msg));
 send({t:'join',name:'Local',kit:16,primary:1,secondary:4});
 send({t:'input',seq:1,yaw:0,pitch:0});
 await Promise.resolve();
 const lo=events.findLast(e=>e.t==='loadout');
 assert.deepEqual({primary:lo.primary,secondary:lo.secondary},{primary:1,secondary:4});
 const st=events.findLast(e=>e.t==='state');
 assert.equal(st.players[0].gun,1);
 assert.equal(st.players[0].ammo,20);
 send({t:'weapon',gun:0});
 send({t:'input',seq:2,yaw:0,pitch:0});
 await Promise.resolve();
 assert.equal(events.findLast(e=>e.t==='state').players[0].gun,1);
 socket.close();
});

import {roofOf,roofTopAt} from '../src/map.js';
import {stepGrenade} from '../src/shared.js';
import {rockTop,surfaceAt} from '../src/collision.js';
test('Los techos de todas las casas frenan balas, jugadores y granadas',()=>{
 const houses=solids.filter(b=>b.kind==='houseroof');
 assert.ok(houses.length>10);
 for(const h of houses){
  const rf=roofOf(h);
  const midY=rf.base+(rf.top-rf.base)*0.45;
  // Bala horizontal a través de la buhardilla/techo debe impactar antes de cruzar la casa.
  const d=obstacleDistance(h.x,midY,h.z-rf.hd-3,0,0,1,rf.hd*2+6);
  assert.ok(d<rf.hd+3,'bala traspasó el techo de una casa');
  // Bala vertical desde arriba debe golpear la altura del techo real (cumbrera).
  const vd=obstacleDistance(h.x,rf.top+4,h.z,0,-1,0,10);
  assert.ok(Math.abs((rf.top+4-vd)-rf.top)<0.05,'bala vertical traspasó la cumbrera');
 }
 // Granada sobre el techo inclinado rebota sobre la pendiente y no cae adentro.
 const h=houses[0], rf=roofOf(h), rz=h.z+rf.hd*0.4;
 const expected=roofTopAt(h,h.x,rz);
 const g={x:h.x,y:expected+0.02,z:rz,vx:0,vy:-4,vz:0};
 stepGrenade(g,DT);
 assert.ok(g.y>=expected,'granada traspasó el techo');
 assert.ok(g.bounced>=1);
 // Jugador cayendo sobre la cumbrera queda apoyado arriba del techo, no adentro.
 const p={x:h.x,y:rf.top+0.02,z:h.z,vy:-1,team:0,hp:100,vehicle:-1,seat:-1,ground:false};
 stepPlayer(p,{yaw:0,f:0,s:0},DT,[]);
 assert.ok(p.y>=rf.top-0.02,'jugador atravesó el techo de la casa');
 // Silo, molino, granero, hangar y campanario también frenan balas en el techo.
 for(const k of ['barn','hangar','silo','mill','steeple']){
  const b=solids.find(o=>o.kind===k);
  const r=roofOf(b), y=(r.base+r.top)*0.5;
  const dist=obstacleDistance(b.x,y,b.z-(r.hd??r.r)-4,0,0,1,(r.hd??r.r)*2+8);
  assert.ok(dist<(r.hd??r.r)+4,'bala traspasó el techo de '+k);
 }
});
test('Las colisiones coinciden con lo que se ve: rocas, troncos, antena, fardos y postes',()=>{
 const pick=(k)=>solids.filter(b=>b.kind===k);
 // Rocas: la esquina de la caja es aire y la bala sigue; al medio pega en la cara real.
 const rocks=pick('rock').sort((a,b)=>b.w*b.d-a.w*a.d).slice(0,12);
 for(const r of rocks){
  // Rayo diagonal que solo roza la esquina superior de la caja vieja.
  const cx=r.x+r.w*0.46, cz=r.z+r.d*0.46;
  assert.equal(rockTop(r,cx,cz),null,'la esquina de la caja no tiene roca');
  const back=obstacleDistance(r.x,r.y+r.h+3,r.z,0,-1,0,r.h+4);
  const top=rockTop(r,r.x,r.z);
  assert.ok(Math.abs((r.y+r.h+3-back)-top)<0.02,'la bala vertical pega en la cara de arriba');
  const s=surfaceAt(r.x,top,r.z,0,-1,0);
  assert.ok(s && s.n[1]>0.5,'la marca se apoya mirando hacia arriba');
 }
 // Árbol: la copa no frena, el tronco sí y la marca queda en la corteza.
 const t=pick('tree')[0];
 assert.equal(obstacleDistance(t.x,t.y+t.h*0.85,t.z-6,0,0,1,12),12);
 const d=obstacleDistance(t.x,t.y+1,t.z-6,0,0,1,12);
 assert.ok(d>5 && d<6-0.3*t.w,'el tronco frena al ancho de la corteza');
 const bark=surfaceAt(t.x,t.y+1,t.z-6+d,0,0,1);
 assert.ok(bark.n[2]<-0.9 && bark.of===t);
 // Antena: la celosía deja huecos; arriba de la base no es un bloque macizo.
 const radio=pick('radio')[0];
 let through=0;
 for(let i=0;i<20;i++){
  const y=radio.y+6+i*1.2;
  if(obstacleDistance(radio.x+0.3,y,radio.z-8,0,0,1,16)>=16)through++;
 }
 assert.ok(through>5,'las balas pasan entre los caños de la antena');
 assert.ok(obstacleDistance(radio.x,radio.y+1.5,radio.z-8,0,0,1,16)<8,'la base de la antena es maciza');
 // Fardo redondo: la esquina de arriba es aire, el centro frena.
 const hay=pick('hay')[0], H=hay.y+hay.h;
 assert.ok(obstacleDistance(hay.x,H+2,hay.z+0.86,0,-1,0,4)>2.8,'la esquina del fardo es aire');
 assert.ok(obstacleDistance(hay.x,H-hay.w/2,hay.z-4,0,0,1,8)<4);
 // Jugador que camina contra una roca grande queda pegado a su cara, no a la caja.
 const big=rocks[0];
 const p={x:big.x-big.w*0.5-1.6,y:0,z:big.z,vy:0,team:0,hp:100,vehicle:-1,seat:-1,ground:true,yaw:-Math.PI/2};
 p.y=height(p.x,p.z);
 for(let i=0;i<120;i++)stepPlayer(p,{yaw:-Math.PI/2,f:1},DT,[]);
 const face=rockTop(big,p.x+0.37,p.z);
 assert.ok(face===null || face<=p.y+0.34,'el jugador no se mete en la roca');
 const ahead=rockTop(big,p.x+0.55,p.z);
 assert.ok(ahead!==null && ahead>p.y+0.34,'el jugador queda pegado a la piedra, sin hueco');
 // Granada contra un poste rebota en el poste.
 const pole=pick('pole')[0];
 const g={x:pole.x-0.6,y:pole.y+3,z:pole.z,vx:12,vy:0,vz:0};
 for(let i=0;i<3;i++)stepGrenade(g,DT);
 assert.ok(g.vx<0 && g.x<pole.x,'la granada rebota en el poste');
});

test('Disparar corriendo: después del tiro se queda en posición de tiro antes de volver a correr', () => {
  const [m, a, b] = setup();
  setAt(a.p, -3, -30);
  setAt(b.p, 40, -30);
  const run = { f: 1, sprint: true, yaw: a.p.yaw, pitch: 0 };
  for (let i = 0; i < 6; i++) {
    controls(m, a, run);
    m.tick();
  }
  assert.equal(a.p.sprint, true);
  // Un solo toque de gatillo y el jugador sigue empujando para correr.
  controls(m, a, { ...run, fire: true });
  m.tick();
  let shot = 0,
    back = 0;
  for (let i = 1; i <= 60 && !back; i++) {
    controls(m, a, run);
    m.tick();
    if (!shot && a.p.ammo < 30) shot = i;
    if (a.p.sprint) back = i;
  }
  assert.ok(shot > 0, 'disparó');
  const hold = Math.round(HOLD / DT);
  assert.ok(back - shot >= hold - 1 && back - shot <= hold + 1, 'volvió a correr ' + (back - shot) + ' pasos después del tiro, se esperaba ~' + hold);
  // Sin disparar, dejar de correr y volver a correr no tiene esa espera.
  for (let i = 0; i < 3; i++) {
    controls(m, a, { f: 1, yaw: a.p.yaw, pitch: 0 });
    m.tick();
  }
  let again = 0;
  for (let i = 1; i <= 20 && !again; i++) {
    controls(m, a, run);
    m.tick();
    if (a.p.sprint) again = i;
  }
  assert.ok(again <= Math.round(RISE / DT) + 1, 'volvió a correr en ' + again + ' pasos');
});

test('Paso al caminar: con el teclado a media marcha el soldado avanza a esa velocidad', () => {
  const [m, a] = setup();
  const speedAt = (f, extra = {}) => {
    setAt(a.p, -3, -30);
    a.p.calm = a.p.rise = 0;
    const x0 = a.p.x,
      z0 = a.p.z;
    for (let i = 0; i < 30; i++) {
      controls(m, a, { f, yaw: a.p.yaw, pitch: 0, ...extra });
      m.tick();
    }
    return Math.hypot(a.p.x - x0, a.p.z - z0);
  };
  const full = speedAt(1),
    slow = speedAt(0.22),
    half = speedAt(0.48);
  assert.ok(Math.abs(full - 4.4) < 0.3, 'normal ' + full);
  assert.ok(Math.abs(slow - 4.4 * 0.22) < 0.15, 'muy lento ' + slow);
  assert.ok(Math.abs(half - 4.4 * 0.48) < 0.2, 'medio ' + half);
  // Correr va siempre a fondo.
  assert.ok(Math.abs(speedAt(1, { sprint: true }) - RUN) < 0.4, 'corriendo');
});

test('El 4×4 lleva cuatro: chofer, acompañante y dos atrás', () => {
  const m = new Match();
  const mockWs = () => ({ readyState: 1, bufferedAmount: 0, events: [], send() {}, close() {} });
  const crew = [0, 1, 2, 3, 4].map((i) => m.join(mockWs(), 'Soldado ' + i, 0, {}, 0));
  m.tick();
  const v = m.vehicles.find((w) => w.team === 0 && seatCount(w) === 4);
  assert.ok(v, 'hay un 4×4 del equipo');
  assert.equal(v.seats.length, 4);
  for (const c of crew) {
    Object.assign(c.p, { x: v.x + 2.2 * Math.cos(v.yaw), z: v.z - 2.2 * Math.sin(v.yaw), y: v.y, vehicle: -1, seat: -1, protect: 0 });
    c.use = 0;
    m.useJeep(c);
  }
  assert.deepEqual(v.seats, crew.slice(0, 4).map((c) => c.p.id));
  assert.notEqual(crew[4].p.vehicle, v.id, 'el quinto no entra en ese 4×4');
  settle(m);
  // Los de atrás van más atrás que los de adelante, del lado de su asiento.
  const back = (p) => (p.x - v.x) * Math.sin(v.yaw) + (p.z - v.z) * Math.cos(v.yaw);
  assert.ok(back(crew[2].p) > back(crew[0].p) + 1);
  assert.ok(back(crew[3].p) > back(crew[1].p) + 1);
  // El estado lleva los cuatro asientos y el cuatriciclo sigue con dos.
  const d = decodeState(encodeState(m.state()), new Map());
  assert.deepEqual(d.vehicles.find((w) => w.id === v.id).seats, crew.slice(0, 4).map((c) => c.p.id));
  const quad = d.vehicles.find((w) => isQuad(w));
  if (quad) assert.equal(quad.seats.length, 2);
});

test('el CSS del juego tiene todas las llaves cerradas', async () => {
  // Una llave perdida al juntar ramas dejó sin efecto todo lo que venía después.
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/game.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/^(=======|<<<<<<<|>>>>>>>)/m.test(css), 'quedó un conflicto de Git sin resolver');
  let depth = 0;
  for (const c of css) {
    if (c === '{') depth++;
    else if (c === '}') depth--;
    assert.ok(depth >= 0, 'llave de cierre de más');
  }
  assert.equal(depth, 0);
});
test('reanimado en altura se levanta donde cayó, sin atravesar el piso', async () => {
  const { solids, height: ground } = await import('../src/map.js');
  const box = solids.find((b) => b.kind === 'container');
  const m = new Match();
  m.practice = true;
  const sock = () => ({ readyState: 1, bufferedAmount: 0, send() {} });
  const medic = m.join(sock(), 'Medico', 0, { role: 1 }, 0),
    hurt = m.join(sock(), 'Herido', 0, { role: 0 }, 0),
    enemy = m.join(sock(), 'Rival', 0, { role: 0 }, 1);
  const top = box.y + box.h;
  Object.assign(hurt.p, { x: box.x, z: box.z, y: top + 0.05, vy: 0 });
  Object.assign(medic.p, { x: box.x + 0.5, z: box.z, y: top + 0.05, vy: 0 });
  let seq = 0;
  const run = (n, extra = {}) => {
    for (let i = 0; i < n; i++) {
      m.input(medic, { seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0, ...extra });
      m.input(hurt, { seq, f: 0, s: 0, yaw: 0, pitch: 0 });
      m.tick();
    }
  };
  run(10);
  m.kill(hurt, enemy.p, 0);
  run(10);
  const y = hurt.p.y;
  assert.ok(y > ground(box.x, box.z) + 1);
  run(100, { revive: true });
  assert.ok(hurt.p.hp > 0, 'lo reanimó');
  run(20);
  assert.ok(Math.abs(hurt.p.y - y) < 0.3, 'sigue sobre el contenedor');
});
test('ningún id repetido en la página (dejaba el contador de balas clavado en 30)', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('Atropello: mata a velocidad, lastima despacio, y no toca a compañeros ni a protegidos', () => {
  const run = (id, speed, { team = 1, protect = 0 } = {}) => {
    const m = new Match();
    m.practice = true;
    const peer = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
    const a = m.join(peer(), 'Chofer', 0, {}, 0),
      b = m.join(peer(), 'Peatón', 0, {}, team);
    m.phase = 'playing';
    const v = m.vehicles[id];
    Object.assign(v, { x: 60, z: -60, y: 0, yaw: 0, speed });
    v.seats[0] = a.p.id;
    a.p.vehicle = id;
    a.p.seat = 0;
    Object.assign(b.p, { hp: 100, x: 60, z: -60 - kindOf(v).d - 0.5, y: v.y, protect, vehicle: -1 });
    m.runOver(v, a);
    return b.p.hp;
  };
  const jeep = 0,
    tank = new Match().vehicles.find((v) => v.kind === 1 && v.team === 0 && !v.light).id;
  assert.equal(run(jeep, 12), 0, '4×4 rápido mata');
  assert.ok(run(jeep, 5) > 40 && run(jeep, 5) < 100, '4×4 lento lastima');
  assert.equal(run(jeep, 2), 100, 'casi parado no hace nada');
  assert.equal(run(tank, 5), 0, 'el tanque aplasta');
  assert.equal(run(jeep, 12, { team: 0 }), 100, 'no lastima a compañeros');
  assert.equal(run(jeep, 12, { protect: 3 }), 100, 'no lastima al recién aparecido');
});

test('Editor de controles: los botones del editor existen en la página', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'),
    code = readFileSync(new URL('../src/layout.js', import.meta.url), 'utf8');
  const sets = code.slice(code.indexOf('const SETS'), code.indexOf('};', code.indexOf('const SETS')));
  const ids = new Set([...sets.matchAll(/'(\w+)'/g)].map((m) => m[1]));
  assert.ok(ids.size >= 14);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id);
});

test('Quebrada Roja: los dos bandos llegan a las zonas, es simétrica y se sube a las terrazas', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const code = `
    const m = await import('./src/map.js'), n = await import('./src/nav.js'), sh = await import('./src/shared.js');
    const out = { map: m.mapId, far: 0, uneven: 0, homes: 0, climbs: 0, tries: 0, cars: 0 };
    for (const t of [0, 1]) for (const p of m.points) for (const mode of [0, 1, 2]) {
      const e = n.findPath(m.bases[t].x, m.bases[t].z, p.x, p.z, t, 20000, mode)?.at(-1);
      if (!e || Math.hypot(e.x - p.x, e.z - p.z) > 4) out.far++;
    }
    for (const v of m.vehicles) if (!sh.clearVehicle({ ...v, id: 0 }, v.x, v.z, v.yaw, [])) out.cars++;
    const homes = m.objects.filter((o) => o.kind === 'adobe' && o.variant < 3);
    for (const o of homes) {
      out.homes++;
      if (!homes.some((q) => Math.abs(q.x + o.x) < 0.01 && Math.abs(q.z + o.z) < 0.01)) out.uneven++;
      if (o.variant !== 1) continue;
      // Sube la escalera de afuera caminando derecho, como un jugador.
      const steps = o.parts.filter((p) => p.m === 17 && Math.abs(p.w - 1.25) < 0.01).sort((a, b) => a.y + a.h - b.y - b.h);
      const a = steps[0], b = steps.at(-1), s = Math.sign(b.z - a.z);
      const p = { x: a.x, z: a.z - s * 1.4, vy: 0, vx: 0, vz: 0, hp: 100, vehicle: -1, ground: true, yaw: 0 };
      p.y = m.height(p.x, p.z);
      for (let i = 0; i < 150; i++) sh.stepPlayer(p, { f: 1, s: 0, yaw: s > 0 ? Math.PI : 0, pitch: 0 }, 1 / 30, []);
      out.tries++;
      if (p.y > b.y + b.h - 0.1) out.climbs++;
    }
    console.log(JSON.stringify(out));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, env: { ...process.env, C17_MAPA: 'quebrada' } }).toString());
  assert.equal(out.map, 'quebrada');
  assert.equal(out.far, 0, 'hay camino a todas las zonas, a pie y en vehículo');
  assert.equal(out.cars, 0, 'los vehículos arrancan sin tocar nada');
  assert.equal(out.uneven, 0, 'cada casa tiene su par en el otro bando');
  assert.ok(out.homes >= 40, 'casas: ' + out.homes);
  assert.ok(out.tries > 10 && out.climbs === out.tries, 'terrazas alcanzables: ' + out.climbs + '/' + out.tries);
});
