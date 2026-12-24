// Entorno: lo que frena, lo que tapa la vista y lo que se tumba.
import test from 'node:test';
import { PerspectiveCamera, DirectionalLight, Group } from 'three';
import { battleView, shadowInterval, poseTime } from '../src/render-budget.js';
import assert from 'node:assert/strict';
import { solids, props, crops, bases, points, roadDistance, height } from '../src/map.js';
import { obstacleDistance } from '../src/collision.js';
import { stepVehicle, stepPlayer, DT, clearVehicle } from '../src/shared.js';
import { snapshot, load } from '../src/openings.js';
import { Bots } from '../src/bots.js';

const fences = solids.filter((s) => s.kind === 'fence' && s.w > s.d && !solids.some((o) => o !== s && Math.abs(o.x - s.x) < o.w / 2 + 3 && Math.abs(o.z - s.z) < o.d / 2 + 9 && o.kind !== 'fence'));

test('El alambrado frena a pie, deja pasar balas y lo tumba un 4×4 sin clavarse', () => {
  const f = fences.find((s) => !fences.some((o) => o !== s && Math.abs(o.z - s.z) < 12 && Math.abs(o.x - s.x) < 1.6) && Math.abs(height(s.x, s.z + 6) - height(s.x, s.z - 6)) < 1.5);
  assert.ok(f, 'hay un tramo despejado');
  const y = height(f.x, f.z + 4) + 0.7;
  assert.ok(obstacleDistance(f.x, Math.max(y, f.y + 0.6), f.z + 2, 0, 0, -1, 4) >= 3.9, 'la bala pasa entre los hilos');
  const p = { x: f.x, y: height(f.x, f.z + 1.5), z: f.z + 1.5, yaw: 0, hp: 100, team: 0, vehicle: -1, ground: true };
  for (let i = 0; i < 90; i++) stepPlayer(p, { f: 1, s: 0, yaw: 0 }, DT);
  assert.ok(p.z > f.z, 'caminando no se cruza');
  const v = { id: 0, kind: 0, team: 0, x: f.x, z: f.z + 7, y: height(f.x, f.z + 7), yaw: 0, speed: 8, steer: 0, hp: 100 };
  for (let i = 0; i < 60; i++) stepVehicle(v, { f: 1, s: 0 }, DT);
  assert.ok(f.fallen && v.z < f.z - 1 && v.speed > 4, 'el 4×4 lo pasa por arriba');
  const down = snapshot().down;
  assert.ok(down.includes(solids.indexOf(f)));
  f.fallen = false;
  load({ down });
  assert.ok(f.fallen, 'el que entra tarde lo ve en el suelo');
  f.fallen = false;
});

test('Nada nuevo queda sobre los caminos ni encima de zonas y bases', () => {
  const own = new Set(['tractor', 'acoplado', 'pila_fardos', 'tanque_quemado', 'camion_quemado', 'helicoptero', 'carpa', 'toldo', 'ruina', 'molino_agua', 'chatarra', 'neumaticos', 'erizo']);
  const list = props.filter((p) => own.has(p.k));
  assert.ok(list.length > 40);
  for (const p of list) {
    assert.ok(roadDistance(p.x, p.z) > 2.4, p.k + ' en el camino');
    for (const q of points) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 9, p.k + ' en una zona');
    for (const b of bases) assert.ok(Math.hypot(p.x - b.x, p.z - b.z) > 18, p.k + ' en una base');
  }
});

test('Entre el maíz los bots no ven a través; en campo abierto sí', () => {
  const c = crops.find((q) => q.k === 'maiz');
  assert.ok(c);
  const hid = (x, z, X, Z) => Bots.prototype.hiddenBy(x, height(x, z) + 1.6, z, X, height(X, Z) + 1.5, Z);
  assert.ok(hid(c.x - c.w / 2 - 5, c.z, c.x + c.w / 2 - 2, c.z) > 3.5);
  assert.equal(hid(c.x, c.z + c.d / 2 + 2, c.x + 12, c.z + c.d / 2 + 2), 0);
});

test('El tanque aplasta lo chico, sube piedras bajas y no se clava; las casas lo frenan', () => {
  const tank = (x, z, yaw, speed = 0) => ({ id: 4, kind: 1, team: 0, x, z, y: height(x, z), yaw, speed, steer: 0, hp: 1000 });
  const free = (b) => solids.every((o) => o === b || o.soft === b.soft || Math.hypot(o.x - b.x, o.z - b.z) > 15 || ['tree', 'fence'].includes(o.kind));
  for (const kind of ['case', 'hay', 'bags', 'wall']) {
    const b = solids.find((s) => s.kind === kind && s.soft && Math.abs(s.x) < 330 && Math.abs(s.z) < 250 && free(s));
    if (!b) continue;
    const v = tank(b.x, b.z + 11, 0, 8);
    for (let i = 0; i < 90; i++) stepVehicle(v, { f: 1, s: 0 }, DT);
    assert.ok(b.fallen && v.z < b.z - 4, kind + ' no lo frena');
    b.fallen = false;
  }
  const house = solids.find((s) => s.kind === 'housewall' && s.w > 2 && s.h > 2);
  const v = tank(house.x, house.z + 14, 0, 8);
  for (let i = 0; i < 150; i++) stepVehicle(v, { f: 1, s: 0 }, DT);
  assert.ok(!house.fallen);
  // Recorridos largos a fondo, girando cuando algo firme lo para: casi nunca queda quieto.
  let still = 0,
    n = 0;
  for (let k = 0; k < 24; k++) {
    const w = tank(-300 + k * 25, -170 + ((k * 97) % 340), k * 0.9, 0);
    if (!clearVehicle(w, w.x, w.z, w.yaw)) continue;
    for (let i = 0; i < 600; i++) {
      stepVehicle(w, { f: 1, s: Math.sin(i / 45 + k) * 0.7 }, DT);
      if (i > 60) n++, (still += Math.abs(w.speed) < 0.6);
    }
  }
  console.log('# tanque quieto: ' + ((still / n) * 100).toFixed(1) + '%');
  assert.ok(still / n < 0.35);
  for (const s of solids) s.fallen = false;
});

test('la cámara conserva objetos en el borde y sombras desde fuera de cuadro', () => {
  const view = battleView(), cam = new PerspectiveCamera(60, 1, 0.1, 500);
  const sun = new DirectionalLight(), obj = new Group(), hidden = new Group();
  sun.castShadow = true;
  sun.position.set(0, 0, 30);
  hidden.visible = false;
  view.begin(cam, sun, true);
  obj.position.z = 12;
  view.check(obj, 2);
  assert.ok(obj.visible);
  view.begin(cam, sun, false);
  view.check(obj, 2);
  view.check(hidden, 2);
  assert.ok(!obj.visible);
  view.restore();
  assert.ok(obj.visible && !hidden.visible);
  obj.position.set(7, 0, -10);
  view.check(obj, 3);
  assert.ok(obj.visible);
  obj.position.x = 50;
  view.check(obj, 3);
  assert.ok(!obj.visible);
  view.restore();
  cam.lookAt(obj.position);
  view.begin(cam, sun, false);
  view.check(obj, 3);
  assert.ok(obj.visible);
});

test('sombras en alta se actualizan al girar, al moverse rápido o si baja el rendimiento', () => {
  const cam = new PerspectiveCamera(), step = shadowInterval();
  assert.deepEqual([0, 16, 32, 48, 64].map(t => step(t, cam, true)), [1, 0, 1, 0, 1]);
  cam.rotation.y = 1;
  assert.equal(step(75, cam, true), 1);
  cam.position.x = 4;
  assert.equal(step(86, cam, true), 1);
  assert.equal(step(112, cam, true), 1);
  assert.equal(step(119, cam, false), 1);
});

test('las poses lejanas conservan el tiempo y vuelven al instante al apuntar', () => {
  for (const [meters, count] of [[10, 60], [100, 60], [200, 30], [300, 30]]) {
    const o = {};
    poseTime(o, 1 / 60, meters, false);
    const poses = Array.from({ length: 60 }, () => poseTime(o, 1 / 60, meters, false));
    assert.equal(poses.filter(Boolean).length, count);
    assert.ok(Math.abs(poses.reduce((a, b) => a + b) - 1) < 1e-6);
    assert.ok(poseTime(o, 1 / 60, meters, true) > 0);
    assert.ok(poseTime(o, 1 / 30, meters, false) > 0);
  }
});
