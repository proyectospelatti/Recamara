import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { findPath, blockedAt, ready } from '../src/nav.js';
import { bases, points, solids } from '../src/map.js';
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
