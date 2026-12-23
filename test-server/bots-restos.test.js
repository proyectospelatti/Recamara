// Los choferes de la máquina no se quedan contra los vehículos destruidos que cortan el camino.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { DT, kindOf } from '../src/shared.js';
import { height } from '../src/map.js';
import * as map from '../src/map.js';
import { carFree } from '../src/nav.js';
const { hypot, sin, cos } = Math;
const ws = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
// Tramos largos y rectos sin nada: ahí se planta un resto en el medio.
function stretch(mode, n) {
  const out = [];
  for (let x = -map.bounds.x + 40; x < map.bounds.x - 90 && out.length < n; x += 17)
    for (let z = -map.bounds.z + 40; z < map.bounds.z - 40 && out.length < n; z += 23) {
      let ok = true;
      for (let i = 0; i <= 50 && ok; i += 1.5) for (const s of [-7, 0, 7]) if (!carFree(x + i, z + s, mode) || Math.abs(height(x + i, z + s) - height(x + i + 1.5, z + s)) > 0.5) ok = false;
      if (ok && map.bases.every((b) => hypot(b.x - x, b.z - z) > 70 && hypot(b.x - x - 50, b.z - z) > 70)) out.push([x, z]);
    }
  return out;
}
for (const [name, id, mode] of [['4×4', 0, 1], ['tanque', 4, 2], ['camioneta', 10, 1]])
  test('Bots al volante: rodean restos en el camino (' + name + ')', () => {
    const places = stretch(mode, 6);
    assert.ok(places.length >= 3, 'hay dónde probar');
    let slow = [];
    for (const [x, z] of places)
      for (const turn of [0, 0.8, 1.57]) {
        const m = new Match(),
          host = m.join(ws(), 'A', 0, {}, 0);
        m.phase = 'playing';
        m.practice = true;
        m.addBots({ allies: 1, enemies: 1, level: 1 }, host);
        const c = [...m.clients.values()].find((o) => o.bot && o.p.team === host.p.team),
          v = m.vehicles[id];
        m.vehicles.forEach((o, i) => o !== v && Object.assign(o, { x: -map.bounds.x + 12 + i * 6, z: -map.bounds.z + 12, y: 0 }));
        const w = m.vehicles[id === 1 ? 2 : 1];
        Object.assign(v, { x, z, y: height(x, z), yaw: -Math.PI / 2, speed: 0, team: c.p.team });
        // Dos restos: uno cruzado en la línea y otro pegado, como quedan después de un choque.
        Object.assign(w, { x: x + 24, z: z + 0.4, y: height(x + 24, z), yaw: turn, hp: 0, respawn: 200, speed: 0 });
        const w2 = m.vehicles[5];
        Object.assign(w2, { x: x + 26, z: z + 5.5, y: height(x + 26, z + 5), yaw: turn + 1, hp: 0, respawn: 200, speed: 0 });
        Object.assign(c.p, { hp: 100, vehicle: id, seat: 0, trip: 0 });
        v.seats[0] = c.p.id;
        const b = c.bot,
          goal = { x: x + 48, z };
        b.carStuckAt = 0; b.carX = v.x; b.carZ = v.z; b.carStuck = 0; b.revUntil = 0;
        m.bots.drive = (cc, bb, out) => (m.bots.steerCar(cc, bb, v, out, m.bots.carRoute(cc, bb, v, goal.x, goal.z, mode), hypot(goal.x - v.x, goal.z - v.z), mode, mode === 2 ? 11 : 17), out);
        let t = 0;
        for (; t < 25 && hypot(goal.x - v.x, goal.z - v.z) > 7; t += DT) m.tick();
        slow.push(+t.toFixed(1));
      }
    const lost = slow.filter((t) => t >= 25).length;
    console.log(name, slow.join(' '));
    assert.equal(lost, 0, 'ninguno se queda trabado');
  });
