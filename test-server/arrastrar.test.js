import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height, solids } from '../src/map.js';
import { DRAG, MEDIC, DT } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
function scene() {
  const m = new Match();
  m.practice = true;
  const a = m.join(mock(), 'Asalto', 0, { role: 0 }, 0),
    b = m.join(mock(), 'Herido', 0, { role: 0 }, 0),
    foe = m.join(mock(), 'Rival', 0, {}, 1),
    medic = m.join(mock(), 'Medico', 0, { role: 1 }, 0);
  m.phase = 'playing';
  const put = (c, x, z) => Object.assign(c.p, { x, z, y: height(x, z), protect: 0, vehicle: -1, seat: -1 });
  put(a, 86, -100), put(b, 86, -101.2), put(foe, 150, -60), put(medic, 60, -90);
  m.kill(b, foe.p, 0);
  const step = (c, n, input = {}) => {
    for (let i = 0; i < n; i++) {
      m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: c.p.yaw, pitch: 0, f: 0, s: 0, ...input });
      m.tick();
    }
  };
  return { m, a, b, foe, medic, step, put };
}
test('Arrastrar: se agarra, el cuerpo sigue, no se dispara ni se corre, y se suelta', () => {
  const { m, a, b, step } = scene();
  a.p.yaw = 0;
  step(a, 1, { drag: true });
  assert.ok(a.p.drag && b.p.hauled);
  const d = decodeState(encodeState(m.state()), new Map()).players;
  assert.ok(d.find((p) => p.id === a.p.id).drag && d.find((p) => p.id === b.p.id).hauled, 'viaja por la red');
  assert.equal(d.find((p) => p.id === a.p.id).role, 0);
  const z0 = a.p.z,
    ammo = a.p.ammo;
  step(a, 90, { f: -1, fire: true, sprint: true, jump: true });
  assert.ok(a.p.z - z0 > 3 * DRAG.speed * 0.85 && a.p.z - z0 < 3 * DRAG.speed * 1.1, 'camina despacio: ' + (a.p.z - z0).toFixed(2));
  assert.equal(a.p.ammo, ammo, 'no dispara');
  const gap = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
  assert.ok(gap < DRAG.length + 0.25, 'el cuerpo lo sigue: ' + gap.toFixed(2));
  assert.ok(Math.abs(b.p.y - height(b.p.x, b.p.z)) < 0.3);
  step(a, 1, { drag: true });
  assert.ok(!a.p.drag && !b.p.hauled);
});
test('Arrastrado se desangra a mitad de ritmo, y al levantarlo o caer quien arrastra se suelta', () => {
  const { m, a, b, foe, medic, step, put } = scene();
  step(a, 1, { drag: true });
  const r = b.p.respawn;
  step(a, 60);
  assert.ok(Math.abs(r - b.p.respawn - 2 * DRAG.bleed) < 0.1, 'perdió ' + (r - b.p.respawn).toFixed(2) + ' s en 2 s');
  put(medic, b.p.x + 0.8, b.p.z);
  for (let i = 0; i < (MEDIC.revive + 0.4) / DT; i++) step(medic, 1, { revive: true });
  assert.ok(b.p.hp > 0 && !b.p.hauled && !a.p.drag, 'el médico lo levanta mientras lo sostienen');
  m.kill(b, foe.p, 0);
  put(a, b.p.x, b.p.z + 1);
  step(a, 1, { drag: true });
  assert.ok(a.p.drag);
  m.kill(a, foe.p, 0);
  m.tick();
  assert.ok(!a.p.drag && !b.p.hauled);
});
test('No se arrastra a rivales, ni a través de una pared, ni a quien voló por una explosión', () => {
  const { m, a, b, foe, step, put } = scene();
  put(foe, 86, -99);
  m.kill(foe, a.p, 0);
  put(b, 100, -100);
  step(a, 1, { drag: true });
  assert.ok(!a.p.drag);
  const wall = solids.find((s) => s.kind === 'wall' && s.w > 6 && s.h > 1.2);
  put(a, wall.x, wall.z + 1.1), put(b, wall.x, wall.z + 2.1);
  a.p.yaw = 0;
  step(a, 1, { drag: true });
  assert.ok(a.p.drag);
  step(a, 60, { s: 1 });
  assert.ok(b.p.z > wall.z + wall.d / 2, 'la pared frena al cuerpo');
});

test('Subir a un vehículo recargando: quien queda con las manos ocupadas corta la recarga; el acompañante la termina', () => {
  for (const [id, seat, keeps] of [[0, 0, false], [0, 1, true], [4, 0, false], [10, 1, false], [10, 2, true]]) {
    const m = new Match();
    m.practice = true;
    const c = m.join(mock(), 'Uno', 0, { role: 0 }, 0),
      v = m.vehicles[id],
      rest = Array.from({ length: seat }, (_, i) => {
        const o = m.join(mock(), 'Otro' + i, 0, {}, 0);
        v.seats[i] = o.p.id;
        Object.assign(o.p, { vehicle: v.id, seat: i });
        return o;
      });
    m.phase = 'playing';
    assert.equal(rest.length, seat);
    Object.assign(c.p, { x: v.x + 2.6, z: v.z, y: height(v.x + 2.6, v.z), ammo: 5, reserve: 60, reload: 0 });
    let k = 0;
    const step = (n, input = {}) => {
      for (let i = 0; i < n; i++) m.input(c, { seq: k++, yaw: 0, pitch: 0, f: 0, s: 0, ...input }), m.tick();
    };
    step(1, { reload: true });
    step(20);
    assert.ok(c.p.reload > 0.5);
    step(1, { use: true });
    assert.equal(c.p.seat, seat);
    assert.equal(c.p.vehicle, id);
    step(110);
    assert.equal(c.p.ammo, keeps ? 30 : 5, `vehículo ${id}, asiento ${seat}`);
  }
});
