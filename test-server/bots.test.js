import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { findPath, blockedAt, ready } from '../src/nav.js';
import { bases, points, solids, height } from '../src/map.js';
import { rockTop } from '../src/collision.js';

// Azar con semilla: las partidas de prueba salen siempre iguales.
function seed(n) {
  const old = Math.random;
  let s = n >>> 0;
  Math.random = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
  return () => (Math.random = old);
}
const human = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
function practice(n, level) {
  const m = new Match();
  m.practice = true;
  const me = m.join(human(), 'Jugador', 0, { role: 0 });
  m.addBots({ allies: n - 1, enemies: n, level }, me);
  return { m, me };
}

test('Bots: caminos del valle sin atravesar nada', () => {
  ready();
  for (const team of [0, 1])
    for (const p of points) {
      const path = findPath(bases[team].x, bases[team].z, p.x, p.z, team);
      assert.ok(path && path.length > 10, 'hay camino a ' + p.name);
      const end = path.at(-1);
      assert.ok(Math.hypot(end.x - p.x, end.z - p.z) < 3, 'llega a ' + p.name);
      for (const w of path) assert.equal(blockedAt(w.x, w.z, false) && !w.low ? 'bloqueado' : 'libre', 'libre');
    }
});

test('Bots: se suman a los dos bandos con clases y escuadrones', () => {
  const restore = seed(7);
  try {
    const { m, me } = practice(8, 1);
    const all = [...m.clients.values()];
    assert.equal(all.length, 16);
    assert.equal(all.filter((c) => c.p.team === 0).length, 8);
    assert.equal(all.filter((c) => c.p.team === 1).length, 8);
    assert.equal(all.filter((c) => c.bot).length, 15);
    assert.ok(new Set(all.filter((c) => c.bot).map((c) => c.role)).size >= 3, 'varias clases');
    assert.equal(new Set(all.map((c) => c.p.name)).size, 16, 'nombres únicos');
    for (const c of all) assert.ok(c.p.squad >= 0 && c.p.squad < 4);
    // El jugador puede pasarse a un escuadrón lleno de bots: un bot le cede el lugar.
    const full = [0, 1, 2, 3].find((s) => s !== me.p.squad && all.filter((c) => c.p.team === 0 && c.p.squad === s).length === 4);
    if (full !== undefined) {
      const before = me.p.squad,
        count = (s) => all.filter((c) => c.p.team === 0 && c.p.squad === s).length,
        was = count(before);
      assert.ok(m.setSquad(me, full));
      assert.equal(me.p.squad, full);
      assert.equal(count(full), 4);
      assert.equal(count(before), was, 'el bot ocupa el lugar que dejó el jugador');
    }
  } finally {
    restore();
  }
});

test('Bots: toman zonas, pelean y no se meten en las paredes', () => {
  const restore = seed(20261221);
  try {
    const { m, me } = practice(6, 1);
    const seen = { capture: 0, kill: 0 };
    const event = m.event.bind(m);
    m.event = (kind, info) => {
      if (kind in seen) seen[kind]++;
      return event(kind, info);
    };
    let seq = 0,
      inside = 0,
      bad = 0;
    for (let i = 0; i < 30 * 150; i++) {
      m.input(me, { seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0 });
      m.tick();
      if (i % 10) continue;
      for (const c of m.clients.values()) {
        const p = c.p;
        if (![p.x, p.y, p.z, p.yaw, p.pitch].every(Number.isFinite)) bad++;
        if (!c.bot || p.hp <= 0) continue;
        for (const b of solids)
          if (!b.fallen && b.kind !== 'housefloor' && Math.abs(p.x - b.x) < b.w / 2 - 0.1 && Math.abs(p.z - b.z) < b.d / 2 - 0.1 && p.y + 0.5 > b.y && p.y < b.y + b.h - 0.4) {
            // Las rocas no son cajas: cuenta solo si está de verdad dentro de la piedra.
            if (b.kind === 'rock') {
              const top = rockTop(b, p.x, p.z);
              if (top === null || p.y >= top - 0.15) continue;
            }
            inside++;
          }
      }
    }
    assert.equal(bad, 0, 'posiciones válidas');
    assert.ok(seen.capture >= 2, 'capturan zonas (' + seen.capture + ')');
    assert.ok(seen.kill >= 3, 'hay combates (' + seen.kill + ')');
    assert.ok(inside <= 2, 'no atraviesan sólidos (' + inside + ')');
  } finally {
    restore();
  }
});

test('Bots: la práctica sin bots sigue igual', () => {
  const m = new Match();
  m.practice = true;
  const me = m.join(human(), 'Solo', 0, {});
  assert.equal(m.bots, undefined);
  m.tick();
  assert.equal(m.clients.size, 1);
  assert.equal(m.phase, 'playing');
  assert.equal(me.p.team, 0);
});

test('Bots: sacan los vehículos, manejan y pelean desde el blindado', () => {
  const restore = seed(4242);
  try {
    const { m, me } = practice(8, 1);
    const start = m.vehicles.map((v) => ({ x: v.x, z: v.z }));
    let seq = 0,
      crewed = 0;
    for (let i = 0; i < 30 * 90; i++) {
      m.input(me, { seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0 });
      m.tick();
      if (i % 30 === 0) crewed = Math.max(crewed, [...m.clients.values()].filter((c) => c.bot && c.p.vehicle >= 0 && c.p.seat === 0).length);
    }
    assert.ok(crewed >= 3, 'choferes y comandantes (' + crewed + ')');
    const moved = m.vehicles.filter((v, i) => Math.hypot(v.x - start[i].x, v.z - start[i].z) > 60).length;
    assert.ok(moved >= 2, 'los vehículos salen de la base (' + moved + ')');
  } finally {
    restore();
  }
});

test('Bots: con el jugador en un vehículo rival no se cae la práctica', () => {
  const restore = seed(99);
  try {
    const { m, me } = practice(4, 1);
    const v = m.vehicles.find((w) => w.team === 0 && w.kind === 1);
    Object.assign(v, { x: 20, z: -20, y: height(20, -20) });
    me.p.vehicle = v.id;
    me.p.seat = 0;
    v.seats[0] = me.p.id;
    let seq = 0;
    assert.doesNotThrow(() => {
      for (let i = 0; i < 30 * 40; i++) {
        m.input(me, { seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0 });
        m.tick();
      }
    });
  } finally {
    restore();
  }
});

test('Bots: si el jugador sube de acompañante, un bot maneja', () => {
  const restore = seed(5);
  try {
    const { m, me } = practice(4, 1);
    let seq = 0;
    const run = (n) => {
      for (let i = 0; i < n; i++) {
        m.input(me, { seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0 });
        m.tick();
      }
    };
    run(30);
    const v = m.vehicles.find((w) => w.team === 0 && w.kind === 0 && w.id < 2);
    me.p.vehicle = v.id;
    me.p.seat = 1;
    v.seats[1] = me.p.id;
    const x = v.x;
    run(30 * 30);
    const driver = m.clients.get(v.seats[0]);
    assert.ok(driver?.bot, 'un bot al volante');
    assert.ok(Math.abs(v.x - x) > 40, 'lo lleva hacia una zona');
  } finally {
    restore();
  }
});

test('Bots: el blindado tocado busca un lugar tapado del que le tiró', () => {
  const restore = seed(31);
  try {
    const { m } = practice(8, 2);
    const run = (n) => {
      for (let i = 0; i < n; i++) m.tick();
    };
    const tank = m.vehicles.find((v) => v.kind === 1 && v.team === 1 && !v.light),
      c = [...m.clients.values()].find((o) => o.bot && o.p.team === 1);
    m.unseat(c.p);
    Object.assign(tank, { x: 60, z: 10, y: height(60, 10), hp: 1700, seats: [c.p.id, null] });
    Object.assign(c.p, { vehicle: tank.id, seat: 0 });
    run(2);
    tank.hp -= 300;
    let found = null;
    for (let i = 0; i < 90 && !found; i++) {
      m.tick();
      if (c.bot.nest && !c.bot.nest.open) found = c.bot.nest;
    }
    assert.ok(found, 'encontró reparo');
    assert.ok(!m.bots.clearTo(found.from.x, height(found.from.x, found.from.z) + 2.1, found.from.z, found.x, height(found.x, found.z) + 0.9, found.z), 'el casco queda tapado');
  } finally {
    restore();
  }
});
