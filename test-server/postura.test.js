// Postura con inercia: agacharse, tirarse y pararse lleva tiempo, y cada una dispersa menos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepPlayer, eyeHeight, poseSpread, DT } from '../src/shared.js';
import { height } from '../src/map.js';
const soldier = () => ({ x: 20, z: 60, y: height(20, 60), hp: 100, team: 0, vehicle: -1, ground: true, yaw: 0, pitch: 0, pose: 0 });
const time = (p, input, done) => {
  let t = 0;
  while (!done(p) && t < 5) stepPlayer(p, input, DT), (t += DT);
  return t;
};
test('Agacharse, tirarse y levantarse no es instantáneo', () => {
  const p = soldier(),
    duck = time(p, { crouch: true }, (q) => q.pose === 1),
    drop = time(p, { prone: true }, (q) => q.pose === 2),
    lift = time(p, {}, (q) => q.pose === 0);
  assert.ok(duck > 0.35 && duck < 0.55, 'agacharse ' + duck);
  assert.ok(drop > 0.6 && drop < 0.85, 'tirarse ' + drop);
  assert.ok(lift > 1.2 && lift < 1.55, 'pararse del piso ' + lift);
  assert.equal(eyeHeight(p), 1.62);
});
test('La altura de los ojos baja sin saltos', () => {
  const p = soldier();
  let last = eyeHeight(p), most = 0;
  for (let i = 0; i < 60; i++) stepPlayer(p, { prone: true }, DT), (most = Math.max(most, last - eyeHeight(p))), (last = eyeHeight(p));
  assert.ok(most < 0.12, 'salto de ' + most);
  assert.ok(Math.abs(last - 0.42) < 1e-9);
});
test('Tirado dispersa menos que agachado, agachado menos que de pie, y cambiando de postura más', () => {
  const at = (pose) => poseSpread({ pose });
  assert.ok(at(2) < at(1) && at(1) < at(0));
  assert.ok(at(0.5) > at(0) && at(1.5) > at(0));
});

test('arrastrándose no se apunta; al quedarse quieto, sí', () => {
  const p = { x: 0, z: 60, y: 0, vy: 0, vx: 0, vz: 0, hp: 100, vehicle: -1, ground: true, yaw: 0, pose: 2, prone: true };
  const va = (f) => { for (let i = 0; i < 20; i++) stepPlayer(p, { f, s: 0, yaw: 0, pitch: 0, prone: true, ads: true }, 1 / 30, []); return p.ads; };
  assert.equal(va(0), true);
  assert.equal(va(1), false);
  assert.equal(va(0), true);
});

test('a pie se arranca y se frena con peso, y de costado se va más lento', () => {
  const p = { x: 0, z: 60, y: 0, vy: 0, vx: 0, vz: 0, hp: 100, vehicle: -1, ground: true, yaw: 0, pose: 0 },
    va = (o, n) => { for (let i = 0; i < n; i++) stepPlayer(p, { f: 0, s: 0, yaw: 0, pitch: 0, peso: true, ...o }, 1 / 30, []); return Math.hypot(p.vx, p.vz); };
  const uno = va({ f: 1 }, 2), frente = va({ f: 1 }, 20);
  assert.ok(uno < 1.5 && Math.abs(frente - 4.4) < 0.01);
  assert.ok(va({}, 1) > 3 && va({}, 10) === 0);
  assert.ok(va({ s: 1 }, 30) < frente * 0.8);
  // Las versiones viejas, que no lo piden, se mueven como antes.
  assert.ok(Math.abs(va({ s: 1, peso: false }, 1) - 4.4) < 0.01);
});
