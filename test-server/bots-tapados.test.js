// Un bot con el tiro tapado por un aliado o un vehículo no le dispara al de adelante: se corre hasta
// tener ángulo y recién ahí tira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { height } from '../src/map.js';
import { kindOf } from '../src/shared.js';
import { field } from './subir-lugares.js';
const mock = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
function scene(seedling) {
  let s = 1000 + seedling;
  const real = Math.random;
  Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const m = new Match(),
    me = m.join(mock(), 'Yo', 0, {}, 0);
  m.tick();
  m.addBots({ allies: 1, enemies: 1, level: 2 }, me);
  m.tick();
  const list = [...m.clients.values()].filter((c) => c.bot),
    ally = list.find((c) => c.p.team === me.p.team),
    foe = list.find((c) => c.p.team !== me.p.team);
  return { m, me, ally, foe, done: () => (Math.random = real) };
}
const put = (p, x, z) => Object.assign(p, { x, z, y: height(x, z), protect: 0, hp: 100, vehicle: -1, seat: -1, trip: 0, down: false, respawn: 0 });
for (const what of ['tanque', '4×4', 'compañero'])
  test(`Con un ${what} aliado en el medio busca ángulo antes de tirar`, () => {
    let through = 0,
      shots = 0,
      hits = 0,
      moved = 0,
      runs = 0;
    for (let k = 0; k < 8; k++) {
      const { m, me, ally, foe, done } = scene(k);
      const [x, z] = field;
      m.vehicles.forEach((v, i) => Object.assign(v, { x: 190 - i * 8, z: 180 }));
      for (const v of m.vehicles) if (v.team !== me.p.team) v.absent = true;
      put(ally.p, x, z);
      put(foe.p, x, z - 34);
      foe.bot.off = true;
      const wall = what === 'tanque' ? m.vehicles.find((v) => v.kind === 1 && v.team === me.p.team) : what === '4×4' ? m.vehicles[0] : null;
      if (wall) (wall.team = me.p.team), (wall.absent = false), Object.assign(wall, { x, z: z - 9, y: height(x, z - 9), yaw: Math.PI / 2, speed: 0, hp: kindOf(wall).hp });
      put(me.p, wall ? x + 60 : x, wall ? z + 60 : z - 6);
      const think = m.bots.think.bind(m.bots);
      m.bots.think = (c, b) => (c === foe ? { f: 0, s: 0, yaw: 0, pitch: 0 } : think(c, b));
      Object.assign(ally.bot, { target: foe, vis: 'c', seenAt: m.time, lost: { id: foe.p.id, x, y: foe.p.y, z: z - 34, t: m.time }, yaw: 0 });
      const fire = m.fire.bind(m);
      let ammo = ally.p.ammo;
      const x0 = ally.p.x;
      m.fire = (c) => {
        const was = c.p.ammo;
        fire(c);
        if (c !== ally || c.p.ammo === was) return;
        shots++;
        const eye = c.p.y + 1.6,
          at = { x: foe.p.x, y: foe.p.y + 1.2, z: foe.p.z },
          d = Math.hypot(at.x - c.p.x, at.z - c.p.z);
        if (m.bots.carBetween(c.p, eye, at) || m.bots.allyInLine(c, at, d)) through++;
      };
      for (let i = 0; i < 30 * 9 && foe.p.hp > 0; i++) {
        me.p.hp = ally.p.hp = 100;
        me.lastInput = m.time;
        foe.p.x = x;
        foe.p.z = z - 34;
        m.tick();
      }
      if (foe.p.hp < 100) hits++;
      if (Math.abs(ally.p.x - x0) > 1) moved++;
      runs++;
      done();
    }
    if (process.env.VER) console.log(what, { shots, through, hits, moved, runs });
    assert.ok(shots > 0);
    assert.ok(through <= shots * 0.1, `${through} de ${shots} tiros al de adelante`);
    assert.ok(hits >= runs * 0.6, `le termina tirando al rival en ${hits} de ${runs}`);
  });
