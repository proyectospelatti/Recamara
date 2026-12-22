// Entorno: lo que frena, lo que tapa la vista y lo que se tumba.
import test from 'node:test';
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
