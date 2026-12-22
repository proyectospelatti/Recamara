import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { height } from '../src/map.js';
import { DT, kindOf, isTruck, isQuad } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
// Un jugador al volante, parado, con compañeros bots cerca. Cuenta cuántas veces suben y bajan.
function ride(life, pick, seconds = 45) {
  const m = new Match();
  m.practice = true;
  const me = m.join(mock(), 'Yo', 0, {}, 0);
  m.addBots({ allies: 7, enemies: 0, level: 1 }, me);
  const v = m.vehicles.find((q) => q.team === me.p.team && pick(q));
  v.hp = kindOf(v).hp * life;
  v.seats[0] = me.p.id;
  Object.assign(me.p, { vehicle: v.id, seat: 0, hp: 100 });
  [...m.clients.values()].filter((c) => c.bot).forEach((c, i) => Object.assign(c.p, { x: v.x + 6 + i, z: v.z + 5, y: height(v.x + 6 + i, v.z + 5), vehicle: -1, seat: -1, hp: 100 }));
  let on = 0, off = 0, was = 0;
  for (let i = 0; i < seconds / DT; i++) {
    m.input(me, { seq: i + 1, yaw: 0, pitch: 0, f: 0, s: 0 });
    m.tick();
    const n = v.seats.filter((s, k) => k && s !== null).length;
    if (n > was) on += n - was;
    if (n < was) off += was - n;
    was = n;
  }
  assert.equal(me.p.vehicle, v.id, 'sigo arriba');
  return { on, off, was };
}
for (const [name, pick] of [['4×4', (v) => v.kind === 0 && !isTruck(v) && !isQuad(v)], ['camioneta', (v) => isTruck(v)]])
  for (const life of [1, 0.2])
    test(`Con una persona al volante de ${name} (${life * 100}% de vida) los bots suben y se quedan`, () => {
      const r = ride(life, pick);
      assert.ok(r.on >= 1, 'suben: ' + JSON.stringify(r));
      assert.equal(r.off, 0, 'nadie se baja: ' + JSON.stringify(r));
    });
