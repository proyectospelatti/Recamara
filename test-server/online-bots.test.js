import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Match, MAX_PLAYERS } from '../src/match.js';
import { createGameServer } from '../src/server.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() { this.closed = true; } });
const sides = (m) => m.counts().join('-');
const open = (o) => { const m = new Match(); m.setRoom(o); return m; };

test('Los bots completan los dos bandos y cada persona reemplaza a uno', () => {
  const m = open({ n: 6, level: 1, together: true });
  const a = m.join(mock(), 'Ana', 0, {});
  assert.equal(sides(m), '6-6');
  assert.equal(m.phase, 'playing');
  assert.deepEqual(a.ws.events.find((e) => e.t === 'welcome').room, { n: 6, level: 1, together: true });
  const b = m.join(mock(), 'Beto', 0, {});
  assert.equal(b.p.team, a.p.team, 'mismo bando');
  assert.equal(sides(m), '6-6');
  assert.deepEqual(m.humans(), [2, 0]);
  for (let i = 0; i < 90; i++) m.tick();
  m.leave(b);
  assert.equal(sides(m), '6-6', 'al irse vuelve un bot');
  for (let i = 0; i < 90; i++) m.tick();
  m.leave(a);
  assert.equal(m.clients.size, 0, 'sin personas no quedan bots gastando');
  assert.ok(!m.room && !m.bots);
});
test('Repartidas en los dos bandos, y si entran más que las tropas la sala crece pareja', () => {
  const m = open({ n: 2, level: 0, together: false });
  const all = Array.from({ length: 7 }, (_, i) => m.join(mock(), 'P' + i, 0, {}));
  assert.deepEqual(m.humans(), [4, 3]);
  assert.equal(sides(m), '4-4');
  for (const c of all) m.leave(c);
  assert.equal(m.clients.size, 0);
});
test('Sala llena de bots: siempre entra otra persona, hasta 32 personas', () => {
  const m = open({ n: 16, level: 2, together: true });
  const all = Array.from({ length: MAX_PLAYERS }, (_, i) => m.join(mock(), 'P' + i, 0, {}));
  assert.ok(all.every(Boolean));
  assert.deepEqual(m.humans(), [16, 16]);
  assert.equal(m.clients.size, MAX_PLAYERS);
  const w = mock();
  assert.ok(!m.join(w, 'Tarde', 0, {}) && w.closed);
});
test('Nadie se hace pasar por bot ni manda datos raros en las opciones de la sala', () => {
  const m = new Match();
  assert.equal(m.setRoom({ n: 'x' }), null);
  assert.deepEqual(m.setRoom({ n: 999, level: 9 }), { n: 16, level: 2, together: true });
});
test('Por la red: el primero elige los bots, el segundo entra a la misma sala', async () => {
  const { server, match, wss } = createGameServer({ servePage: false });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = 'ws://127.0.0.1:' + server.address().port;
  const enter = (name, extra) => new Promise((ok, bad) => {
    const ws = new WebSocket(url);
    ws.on('error', bad);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name, kit: 0, role: 0, ...extra })));
    ws.on('message', (d, bin) => { if (!bin) { const m = JSON.parse(d); if (m.t === 'welcome') ok({ ws, m }); } });
  });
  const one = await enter('Uno', { bots: { n: 4, level: 1, together: true } }),
    two = await enter('Dos', { bots: { n: 16, level: 2 } });
  assert.deepEqual(two.m.room, { n: 4, level: 1, together: true }, 'manda la elección del primero');
  assert.equal(sides(match), '4-4');
  one.ws.close(), two.ws.close();
  await new Promise((ok) => setTimeout(ok, 250));
  assert.equal(match.clients.size, 0);
  wss.close(), server.close(), server.closeAllConnections();
});
