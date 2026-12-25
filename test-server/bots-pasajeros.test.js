import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { height } from '../src/map.js';
import { decodeShot } from '../src/codec.js';
import { DT, kindOf, isTruck, isQuad, seatEye } from '../src/shared.js';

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
test('El acompañante le pega a lo que tiene en la mira, con el vehículo inclinado y en movimiento', () => {
  for (const [pitch, roll, vx] of [[0, 0, 0], [0.18, 0, 0], [0, 0.22, 0], [0.12, -0.15, 14]]) {
    const m = new Match();
    const me = m.join(mock(), 'Yo', 0, {}, 0),
      foe = m.join(mock(), 'Otro', 0, {}, 1),
      v = m.vehicles.find((q) => q.kind === 0 && !isTruck(q) && !isQuad(q) && q.team === 0);
    m.phase = 'playing';
    const at = { x: 0, z: 40, y: 60 }; // en el aire: nada se cruza
    for (let i = 0; i < 12; i++) {
      Object.assign(v, { ...at, x: at.x + vx * i * DT, yaw: 0.4, pitch, roll });
      Object.assign(foe.p, { x: at.x - 6, z: at.z - 45, y: 59, hp: 100, protect: 0 });
      m.time += DT;
      m.remember();
    }
    v.seats[1] = me.p.id;
    Object.assign(me.p, { vehicle: v.id, seat: 1, hp: 100, ads: true, trip: 0, x: v.x, y: v.y, z: v.z });
    // Lo que se ve en pantalla viene atrasado: los demás en vt, el vehículo propio apenas más nuevo.
    const vt = m.time - 0.12,
      eye = seatEye(1, { ...v, ...m.past(vt + 0.04).vehicles[v.id] }),
      d = { x: foe.p.x - eye.x, y: foe.p.y + 1.1 - eye.y, z: foe.p.z - eye.z },
      far = Math.hypot(d.x, d.y, d.z);
    me.p.yaw = Math.atan2(-d.x, -d.z);
    me.p.pitch = Math.asin(d.y / far);
    let hit = null;
    const ray = m.ray;
    m.ray = function (...a) {
      const seen = m.flight;
      m.flight = () => {};
      const spy = m.clients.get(me.p.id).ws;
      spy.send = (b) => { if (typeof b !== 'string') hit = b; };
      ray.call(m, a[0], a[1], a[2], a[3], me.p.pitch, me.p.yaw, 0, ...a.slice(7));
      m.flight = seen;
      hit = { ...decodeShot(hit) };
    };
    me.input = { ...me.input, vt };
    me.shot = 0;
    me.p.ammo = 30;
    m.fire(me);
    const off = Math.hypot(hit.tx - foe.p.x, hit.tz - foe.p.z);
    assert.ok(off < 0.7, `inclinado ${pitch}/${roll}, a ${vx} m/s: la bala terminó a ${off.toFixed(2)} m`);
  }
});
