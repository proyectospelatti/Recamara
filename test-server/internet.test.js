// Partidas por internet sin navegador: limpieza de lo que manda otro equipo, reglas del portero con basura, cuadros
// comprimidos, contraseña, ping estimado, y el servidor oficial con conexiones de verdad.
import './sin-pantalla.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
globalThis.document.documentElement ??= { dataset: { v: '0.1.0', red: 'abc' } };
globalThis.addEventListener ??= () => {};
const { sane, saneRoster } = await import('../src/sanear.js');
const { squeeze, unsqueeze, print } = await import('../src/enlace.js');
const { proof, plainOffer } = await import('../src/anfitrion.js');
const { zoneOf, guessPing } = await import('../src/salas.js');
const { Match } = await import('../src/match.js');
const { attend } = await import('../src/portero.js');
const { encodeState, readMessage } = await import('../src/codec.js');
const { start } = await import('../servidor/oficial.mjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const peer = () => ({ readyState: 1, bufferedAmount: 0, sent: [], send(d) { this.sent.push(d); }, close(c, w) { this.readyState = 3; this.why = w; } });

test('cuadros: comprimidos pesan menos, vuelven iguales, y una bomba no se infla', async () => {
  const m = new Match();
  m.setRoom({ n: 8, level: 1, together: true });
  const a = peer();
  attend(m, a).hear('{"t":"join","name":"Ana","kit":0}');
  for (let i = 0; i < 90; i++) m.tick();
  const raw = new Uint8Array(encodeState(m.state())),
    zip = await squeeze(raw);
  assert.equal(zip[0], 3);
  assert.ok(zip.length < 1150, 'entra en un paquete: ' + zip.length);
  assert.deepEqual(await unsqueeze(zip), raw);
  const bomb = await squeeze(new Uint8Array(3e6));
  assert.equal(await unsqueeze(bomb), undefined);
  assert.ok(sane(readMessage(raw, new Map()), true), 'un cuadro bueno pasa');
});
test('un anfitrión tocado no cuela HTML, índices falsos ni números absurdos', () => {
  const m = new Match(),
    a = peer();
  attend(m, a).hear('{"t":"join","name":"Ana","kit":0}');
  m.tick();
  const good = () => readMessage(new Uint8Array(encodeState(m.state())), new Map());
  assert.ok(sane(good(), true));
  for (const spoil of [(s) => (s.players[0].gun = 99), (s) => (s.players[0].vehicle = 120), (s) => (s.time = NaN), (s) => s.vehicles.pop(), (s) => (s.vehicles[0].id = 7), (s) => s.points.push(s.points[0]), (s) => (s.players = []), (s) => (s.players[0].x = 1e9)]) {
    const s = good();
    spoil(s);
    assert.equal(sane(s, true), null, String(spoil));
  }
  assert.equal(sane({ ...good() }, false), null, 'un texto no se hace pasar por cuadro');
  assert.equal(sane({ t: 'welcome', id: 1, map: 'constructor' }, false), null);
  const e = sane(JSON.parse('{"t":"event","kind":"x<img src=x onerror=1>","dur":1e999,"__proto__":{"a":1},"n":{"b":["<b>"]}}'), false);
  assert.deepEqual(e, { t: 'event', kind: 'ximg src=x onerror=1', dur: 0, n: { b: ['b'] } });
  const r = new Map([[1, 'Ana'], [2, '<img src=x>'], [3, { x: 1 }]]);
  saneRoster(r);
  assert.deepEqual([...r.values()].map((v) => /[<>]/.test(v)), [false, false, false]);
  assert.equal(r.get(1), 'Ana');
});
test('basura al azar de un jugador: la partida sigue para los demás', () => {
  const m = new Match();
  m.setRoom({ n: 4, level: 0, together: true });
  const a = peer(),
    sa = attend(m, a);
  sa.hear('{"t":"join","name":"Ana","kit":0}');
  let k = 7;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647,
    odd = () => [null, -1, 1e999, 1e308, NaN, '', 'x', '<b>', [], {}, true, [[]], { a: 1 }, 0.5, 2 ** 53][Math.floor(rnd() * 15)];
  for (let round = 0; round < 60; round++) {
    const b = peer(),
      s = attend(m, b);
    s.take({ t: 'join', name: odd(), kit: odd(), role: odd(), primary: odd(), secondary: odd(), squad: odd(), bots: odd() });
    for (let i = 0; i < 25; i++) {
      const t = ['input', 'weapon', 'spawn', 'squad', 'kit', 'ping', 'join', 'nada'][Math.floor(rnd() * 8)];
      s.take({ t, seq: rnd() < 0.7 ? i + 1 : odd(), yaw: rnd() < 0.7 ? 1 : odd(), pitch: odd(), f: odd(), s: odd(), gun: odd(), at: odd(), squad: odd(), kit: odd(), role: odd(), shell: odd(), vt: odd(), fire: odd(), use: true, toss: true, n: odd(), p: odd() });
      m.tick();
    }
    for (const bad of ['{no', 'x'.repeat(3000), 'null', '[]']) s.hear(bad);
    s.bye();
  }
  assert.equal(a.readyState, 1);
  assert.deepEqual([...m.clients.values()].filter((c) => !c.isBot).map((c) => c.p.name), ['Ana']);
  for (const c of m.clients.values()) for (const q of ['x', 'y', 'z', 'yaw', 'hp']) assert.ok(Number.isFinite(c.p[q]), q);
});
test('contraseña: la prueba sirve solo para esa sala y esa conexión; ofertas con otra cosa se rechazan', () => {
  const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 AA:BB\r\n';
  assert.equal(print(sdp), 'a=fingerprint:sha-256 AA:BB');
  const p = proof('hola', 'sala1', sdp);
  assert.notEqual(p, proof('hola', 'sala2', sdp));
  assert.notEqual(p, proof('hola', 'sala1', sdp.replace('AA', 'AC')));
  assert.notEqual(p, proof('chau', 'sala1', sdp));
  assert.ok(plainOffer(sdp));
  for (const bad of [null, '', 'x', sdp + 'm=audio 9 X 0\r\n', sdp.replace('application', 'video'), sdp + 'a'.repeat(7000)]) assert.ok(!plainOffer(bad));
});
test('ping estimado por país', () => {
  assert.deepEqual(['America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'America/New_York', 'Europe/Madrid', 'Asia/Tokyo', 'UTC', undefined].map(zoneOf), ['AR', 'BR', 'US-E', 'ES', 'AS', '', '']);
  assert.equal(guessPing('AR', 'AR'), 20);
  assert.ok(guessPing('BR', 'AR') < 70 && guessPing('ES', 'AR') > 180);
  assert.equal(guessPing('', 'AR'), null);
});
test('servidor oficial: entra gente, juega, respeta el tope, obedece, y cede el lugar sin cortar', { timeout: 60000 }, async (t) => {
  const s = start({ PUERTO: '0', SALAS: 'valle:4:0:2,istmo:0:0:4' }),
    port = await s.ready,
    [valle, istmo] = [...s.rooms.values()];
  t.after(() => s.stop());
  const dial = async (room) => {
    const ws = new WebSocket('ws://127.0.0.1:' + port + '/' + room);
    ws.texts = [];
    ws.frames = 0;
    ws.on('error', () => {});
    ws.on('message', (d, bin) => (bin ? ws.frames++ : ws.texts.push(JSON.parse(d))));
    await new Promise((r) => (ws.on('open', r), ws.on('close', r)));
    if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'join', name: 'Ana', kit: 0, e: 'cel', marca: 'ab'.repeat(16), bots: { n: 16 } }));
    return ws;
  };
  while (!valle.info || !istmo.info) await wait(100);
  const a = await dial('valle1'),
    b = await dial('istmo1');
  await wait(2500);
  assert.equal(a.texts.find((m) => m.t === 'welcome').map, 'valle');
  assert.equal(b.texts.find((m) => m.t === 'welcome').map, 'istmo', 'cada sala tiene su mapa');
  assert.ok(a.frames > 20);
  assert.equal(valle.info.soldados, 8, 'los bots los decide el servidor, no el primero que entra');
  assert.deepEqual(valle.info.ahora.j[0].slice(0, 2), ['Ana', 'cel']);
  assert.match(valle.info.ahora.j[0][6], /^[a-f0-9]{24}$/);
  const c = await dial('valle1'),
    d = await dial('valle1');
  await wait(600);
  assert.equal(c.readyState, 1);
  assert.match(d.texts.find((m) => m.t === 'fin')?.why || '', /llen/);
  assert.equal((await dial('noexiste')).readyState, 3);
  c.send('{basura');
  await wait(400);
  assert.equal(c.readyState, 3);
  assert.equal(a.readyState, 1, 'los demás siguen');
  // Una sala que se rompe vuelve sola, sin tocar a la otra.
  istmo.worker.terminate();
  await wait(300);
  for (let i = 0; i < 200 && !istmo.info; i++) await wait(100);
  assert.ok(istmo.info, 'volvió');
  assert.equal(a.readyState, 1);
  s.drain();
  assert.equal((await dial('istmo1')).readyState, 3, 'saliendo no recibe gente');
  assert.equal(a.readyState, 1, 'y no corta a nadie');
  await s.stop();
  await wait(100);
  assert.match(a.texts.find((m) => m.t === 'fin').why, /reiniciando/);
});
