import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height, solids } from '../src/map.js';
import { obstacleDistance } from '../src/collision.js';
import { soldierHit } from '../src/targets.js';
import { FINISH, MEDIC, DT, eyeHeight } from '../src/shared.js';
import { chooseFall, kindOfFall, wallOfFall, sideOfFall, PARTS, SIT, packFall } from '../src/caidos.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
const X = 86, Z = -100;
function scene() {
  const m = new Match();
  m.practice = true;
  m.luck = () => 0.99;
  const a = m.join(mock(), 'Tirador', 0, { role: 0 }, 0),
    b = m.join(mock(), 'Caido', 0, {}, 1),
    medic = m.join(mock(), 'Medico', 0, { role: 1 }, 1);
  m.phase = 'playing';
  const put = (c, x, z) => Object.assign(c.p, { x, z, y: height(x, z), protect: 0, vehicle: -1, seat: -1, yaw: 0 });
  put(a, X, Z), put(b, X, Z - 6), put(medic, 60, -90);
  const step = (c, s, input = {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) {
      m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: c.p.yaw, pitch: c.p.pitch, f: 0, s: 0, ...input });
      m.tick();
    }
  };
  // Apunta a una parte del cuerpo del caído.
  const aim = (part) => {
    const [px, py, pz] = PARTS[kindOfFall(b.p.fall)][part],
      sx = px * sideOfFall(b.p.fall),
      tx = b.p.x + sx, tz = b.p.z + pz, ty = b.p.y + py + height(tx, tz) - height(b.p.x, b.p.z);
    const dx = tx - a.p.x, dy = ty - a.p.y - eyeHeight(a.p), dz = tz - a.p.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), ads: true };
  };
  const kinds = (c, k) => c.ws.events.filter((e) => e.kind === k);
  return { m, a, b, medic, step, put, aim, kinds };
}
test('Un herido en el piso se puede rematar: no lo reanima nadie y no cuenta otra baja', () => {
  const { m, a, b, medic, step, put, aim, kinds } = scene();
  m.kill(b, a.p, 0);
  b.p.fall = packFall(0, 0);
  assert.deepEqual([a.p.kills, b.p.deaths, m.scores[0]], [1, 1, 2]);
  const shoot = (part, s) => step(a, s, { ...aim(part), fire: true });
  // La ráfaga que lo volteó sigue de largo.
  shoot(0, 0.3);
  assert.ok(b.p.down && !b.p.blown, 'recién caído no');
  step(a, FINISH.grace);
  a.p.ammo = 30;
  shoot(0, 0.5);
  assert.ok(!b.p.down && b.p.blown && b.p.hp === 0, 'rematado');
  assert.deepEqual([a.p.kills, b.p.deaths, m.scores[0]], [1, 1, 2 + FINISH.score], 'una sola baja y un punto más');
  const f = kinds(b, 'finish');
  assert.equal(f.length, 1);
  assert.ok(f[0].killer === a.p.id && f[0].victim === b.p.id && Number.isInteger(f[0].seed) && f[0].dz < -0.7, 'todos saben hacia dónde lo empujó');
  assert.deepEqual(kinds(medic, 'finish')[0], f[0]);
  assert.ok(kinds(a, 'hit').some((e) => e.kill && e.target === b.p.id));
  assert.equal(kinds(a, 'kill').length, 1);
  // Más tiros al cuerpo ya no suman, y el médico no lo levanta.
  a.p.ammo = 30;
  shoot(2, 0.5);
  assert.equal(m.scores[0], 2 + FINISH.score);
  put(medic, b.p.x + 0.8, b.p.z);
  step(medic, 1, { revive: true });
  assert.equal(b.p.hp, 0);
  assert.ok(b.p.respawn <= MEDIC.minRespawn);
});
test('Al cuerpo aguanta más de un tiro; el cuchillo y la granada lo terminan; al compañero no', () => {
  const { m, a, b, medic, step, put } = scene();
  m.kill(b, a.p, 0);
  step(a, FINISH.grace + 0.1);
  assert.ok(!m.finish(b, a.p, 0, 34) && b.p.down, 'un tiro de fusil al cuerpo no');
  assert.ok(m.finish(b, a.p, 0, 34) && b.p.blown);
  m.spawn(b);
  assert.ok(!b.p.blown && !b.p.down);
  put(b, X, Z - 6);
  m.kill(b, a.p, 0);
  assert.equal(b.last, FINISH.life, 'cada caída empieza de cero');
  step(a, FINISH.grace + 0.1);
  const score = m.scores[0];
  m.blast({ owner: medic.p.id, team: 1, x: b.p.x, y: b.p.y + 0.2, z: b.p.z + 0.5 });
  assert.ok(b.p.down, 'la granada de su equipo no lo mata');
  m.blast({ owner: a.p.id, team: 0, x: b.p.x, y: b.p.y + 0.2, z: b.p.z + 0.5 });
  assert.ok(b.p.blown && m.scores[0] === score + FINISH.score);
  assert.equal(b.ws.events.filter((e) => e.kind === 'fling').length, 1, 'y lo despide');
});
test('Un vehículo le pasa por arriba', () => {
  const { m, a, b, step } = scene();
  m.kill(b, a.p, 0);
  step(a, FINISH.grace + 0.1);
  const v = m.vehicles.find((v) => v.team === 0 && v.kind === 1);
  Object.assign(v, { x: b.p.x, z: b.p.z + 3.4, y: height(b.p.x, b.p.z + 3.4), yaw: 0, speed: 6 });
  m.runOver(v, a);
  assert.ok(b.p.blown && a.p.kills === 1);
});
test('Posturas: variadas, iguales para todos, viajan por la red y con una pared atrás se sienta', () => {
  const seen = new Set();
  for (let n = 0; n < 60; n++) {
    const p = { id: 3, x: X, z: Z, y: height(X, Z), yaw: 0.3 },
      f = chooseFall(p, n);
    assert.equal(f, chooseFall({ ...p }, n));
    seen.add(kindOfFall(f) + '/' + sideOfFall(f));
  }
  assert.ok(seen.size >= 10, 'distintas: ' + seen.size);
  const { m, a, b } = scene();
  m.kill(b, a.p, 0);
  const q = decodeState(encodeState(m.state()), new Map()).players.find((p) => p.id === b.p.id);
  assert.equal(q.fall, b.p.fall);
  // De espaldas a una casa.
  const h = solids.find((s) => s.kind !== 'fence' && s.w > 4 && s.d > 4 && s.h > 2.2 && Math.abs(height(s.x + s.w / 2 + 0.5, s.z) - s.y) < 0.4 && wallOfFall(chooseFall({ id: 1, x: s.x + s.w / 2 + 0.5, z: s.z, y: height(s.x + s.w / 2 + 0.5, s.z), yaw: -Math.PI / 2 }, 1)) > 0);
  assert.ok(h, 'hay una pared donde apoyarse');
  const f = chooseFall({ id: 1, x: h.x + h.w / 2 + 0.5, z: h.z, y: height(h.x + h.w / 2 + 0.5, h.z), yaw: -Math.PI / 2 }, 1);
  assert.equal(kindOfFall(f), SIT);
  const px = h.x + h.w / 2 + 0.5,
    free = obstacleDistance(px, height(px, h.z) + 0.35, h.z, -1, 0, 0, 2);
  assert.ok(Math.abs(wallOfFall(f) - free) < 0.03, wallOfFall(f) + ' vs ' + free);
});
test('El tiro pega donde se ve el cuerpo tendido, no donde estaba parado', () => {
  const y = height(X, Z);
  for (let k = 0; k < PARTS.length; k++)
    for (const side of [0, 1]) {
      const q = { hp: 0, down: true, vehicle: -1, x: X, y, z: Z, yaw: 0, fall: packFall(k, side) },
        [hx, hy, hz] = PARTS[k][0],
        cx = X + hx * (side ? -1 : 1), cz = Z + hz;
      const top = soldierHit(q, cx, y + 5, cz, 0, -1, 0, 0);
      assert.ok(top.face < top.body && Math.abs(5 - top.face - hy - 0.16 - (height(cx, cz) - y)) < 0.03, 'cabeza en la postura ' + k);
      assert.equal(soldierHit(q, X + 3, y + 1.5, Z, -1, 0, 0, 0).body, Infinity, 'a la altura del pecho de uno parado no hay nada');
    }
});
