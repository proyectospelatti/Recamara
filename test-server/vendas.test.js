import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { WOUND, wrapTime, DT } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
function scene() {
  const m = new Match();
  m.practice = true;
  const a = m.join(mock(), 'Uno', 0, { role: 0 }, 0),
    b = m.join(mock(), 'Dos', 0, { role: 1 }, 0),
    foe = m.join(mock(), 'Rival', 0, {}, 1);
  m.phase = 'playing';
  const put = (c, x, z) => Object.assign(c.p, { x, z, y: height(x, z), protect: 0, vehicle: -1, seat: -1 });
  put(a, 86, -100), put(b, 60, -90), put(foe, 150, -60);
  const step = (c, s, input = {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) {
      m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: 0, pitch: 0, f: 0, s: 0, ...input });
      m.tick();
    }
  };
  const hit = (c, n) => ((c.p.hp -= n), (c.rest = 0), m.gash(c, n, foe.p));
  return { m, a, b, foe, step, put, hit };
}
test('Herida leve: baja hasta el piso sin matar, no recupera vida y para sola', () => {
  const { a, step, hit } = scene();
  hit(a, 30);
  assert.equal(a.p.wound, 1);
  step(a, 0.9);
  assert.equal(a.p.hp, 70, 'el primer segundo no sangra');
  step(a, 10);
  assert.ok(Math.abs(a.p.hp - (70 - 10 * WOUND.rate[1])) < 0.4, 'quedó en ' + a.p.hp);
  step(a, WOUND.clot);
  assert.equal(a.p.wound, 0);
  assert.ok(a.p.hp > 58, 'después se recupera');
  a.p.hp = 14;
  hit(a, 1), hit(a, 0.5), (a.p.wound = 1), (a.gash = 20);
  step(a, 8);
  assert.ok(a.p.hp > 0 && a.p.hp >= WOUND.floor - 0.01);
});
test('Hemorragia: mata si no se venda y la baja es del que hirió', () => {
  const { m, a, foe, step, hit } = scene();
  hit(a, 30), hit(a, 40);
  assert.equal(a.p.wound, 2);
  step(a, 30 / WOUND.rate[2] + 1.3);
  assert.ok(a.p.hp <= 0 && a.p.down);
  assert.equal(foe.p.kills, 1);
  assert.equal(m.scores[1], 2);
  assert.ok(a.ws.events.some((e) => e.kind === 'kill' && e.weapon === -4 && e.killer === foe.p.id));
  assert.equal(a.p.wound, 0);
});
test('Vendarse: camina despacio, gasta una venda, corta el sangrado y viaja por la red', () => {
  const { m, a, step, hit } = scene();
  hit(a, 60);
  const hp = a.p.hp;
  step(a, DT, { bandage: true });
  assert.ok(a.p.wrap > 0);
  const d = decodeState(encodeState(m.state()), new Map()).players.find((p) => p.id === a.p.id);
  assert.ok(d.wound === 2 && d.bandages === 3 && Math.abs(d.wrap - a.p.wrap) < 0.03 && !d.wrapMate);
  const z = a.p.z;
  step(a, 1, { f: 1, sprint: true, ads: true });
  assert.ok(Math.abs(z - a.p.z - 4.4 * WOUND.walk) < 0.25 && !a.p.sprint && !a.p.ads);
  step(a, wrapTime(0, false));
  assert.deepEqual([a.p.wound, a.p.bandages, a.p.wrap], [0, 2, 0]);
  assert.ok(a.p.hp > hp + WOUND.heal - 4);
  // Sin herida no hace nada.
  step(a, DT, { bandage: true });
  assert.ok(!a.wrap && a.p.bandages === 2);
});
test('Disparar o volver a tocar lo corta sin gastar la venda; sin vendas no se puede', () => {
  const { a, step, hit } = scene();
  hit(a, 60);
  a.p.ammo = 0;
  step(a, DT, { bandage: true });
  step(a, 0.5);
  assert.ok(a.p.wrap > 0 && !(a.p.reload > 0), 'no recarga sola mientras se venda');
  a.p.ammo = 30;
  step(a, DT, { fire: true });
  assert.ok(!a.wrap && a.p.wrap === 0 && a.p.bandages === 3);
  step(a, DT, { bandage: true }), step(a, 0.3), step(a, DT, { bandage: true });
  assert.ok(!a.wrap);
  a.p.bandages = 0;
  step(a, DT, { bandage: true });
  assert.ok(!a.wrap);
});
test('Vendar a un compañero: usa las vendas del que ayuda, el médico tarda menos y se corta al alejarse', () => {
  const { a, b, foe, step, put, hit } = scene();
  assert.equal(b.p.bandages, 6);
  hit(a, 60), hit(foe, 60);
  put(b, a.p.x + 1.2, a.p.z);
  step(b, DT, { bandage: true });
  assert.ok(b.wrap?.to === a && b.p.wrapMate);
  step(b, wrapTime(1, true) + 0.1);
  assert.deepEqual([a.p.wound, b.p.bandages, a.p.bandages], [0, 5, 3]);
  assert.ok(wrapTime(1, true) < wrapTime(0, true));
  a.p.hp = 100;
  hit(a, 60);
  step(b, DT, { bandage: true });
  put(b, a.p.x + 5, a.p.z);
  step(b, DT * 2);
  assert.ok(!b.wrap && a.p.wound === 2);
  put(b, foe.p.x + 1, foe.p.z);
  step(b, DT, { bandage: true });
  assert.ok(!b.wrap, 'al rival no');
});
