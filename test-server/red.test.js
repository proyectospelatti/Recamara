// Mismo wifi: la sala del celular (sala.js) con el cartero simulado, y la ficha que se ve en la red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createGameServer } from '../src/server.js';
import { openHall } from '../src/sala.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let wire;
globalThis.WebSocket = class {
  constructor() {
    wire = this;
    this.readyState = 0;
    this.bufferedAmount = 0;
    this.sent = [];
    setTimeout(() => ((this.readyState = 1), this.onopen()), 5);
  }
  send(f) {
    this.sent.push({ id: f[0] | (f[1] << 8), type: f[2], body: f.slice(3) });
  }
  close() {
    this.readyState = 3;
  }
};
const from = (id, type, text = '') => {
  const b = new TextEncoder().encode(text);
  wire.onmessage({ data: new Uint8Array([id & 255, id >> 8, type, ...b]).buffer });
};
const text = (m) => JSON.parse(new TextDecoder().decode(m.body));
test('Sala en el celular: entran amigos del mismo lado contra los bots, se mueven, se van y al cerrar se corta para todos', async () => {
  let sheet;
  const s = openHall({ link: 'ws://x', bots: { n: 4, level: 1, together: true }, seal: 'abc', onCard: (c) => (sheet = c) }),
    heard = [];
  s.onmessage = ({ data }) => heard.push(data);
  await new Promise((r) => (s.onopen = r));
  s.send(JSON.stringify({ t: 'join', name: 'Lucas', kit: 0 }));
  for (const [id, name] of [[2, 'Ana'], [300, 'Beto']]) from(id, 0), from(id, 1, JSON.stringify({ t: 'join', name, kit: 0 }));
  await wait(300);
  const m = s.match,
    people = [...m.clients.values()].filter((c) => !c.isBot);
  assert.deepEqual(people.map((c) => c.p.name), ['Lucas', 'Ana', 'Beto']);
  assert.equal(new Set(people.map((c) => c.p.team)).size, 1, 'todos juntos');
  assert.equal(m.clients.size, 8, 'los bots completan');
  assert.ok(heard.some((d) => typeof d === 'string' && JSON.parse(d).t === 'welcome'));
  for (const id of [2, 300]) {
    assert.ok(wire.sent.some((q) => q.id === id && q.type === 1 && text(q).t === 'welcome'));
    assert.ok(wire.sent.filter((q) => q.id === id && q.type === 2).length > 2, 'le llegan cuadros del juego');
  }
  const ana = people[1].p,
    [x, z] = [ana.x, ana.z];
  for (let i = 1; i < 25; i++) from(2, 1, JSON.stringify({ t: 'input', seq: i, yaw: ana.yaw, pitch: 0, f: 1, s: 0 })), await wait(33);
  assert.ok(Math.hypot(ana.x - x, ana.z - z) > 1, 'camina');
  // Basura por la red: se echa a ese y sigue la partida.
  from(9, 0);
  from(9, 1, '{no');
  assert.ok(wire.sent.some((q) => q.id === 9 && q.type === 9));
  from(300, 8);
  await wait(1300);
  assert.equal([...m.clients.values()].filter((c) => !c.isBot).length, 2);
  assert.equal(sheet.players, 2);
  assert.equal(sheet.v, 'abc');
  s.close();
  assert.ok(wire.sent.some((q) => q.id === 2 && q.type === 9), 'avisa a los que quedaban');
});
test('Ficha de la sala en la PC: visible para la red; la búsqueda, solo desde la propia PC', async () => {
  const { server, wss } = createGameServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const at = 'http://127.0.0.1:' + server.address().port,
    a = await (await fetch(at + '/sala')).json(),
    b = await (await fetch(at + '/red')).json();
  assert.equal(a.cota17, 1);
  assert.equal(a.players, 0);
  assert.ok(Array.isArray(b.ip) && Array.isArray(b.rooms));
  wss.close();
  server.close();
  server.closeAllConnections();
});
