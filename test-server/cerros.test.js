// Los tiros pegan en los cerros de afuera del campo, donde se los ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ground, height } from '../src/map.js';
import { hillAt, hillPoint, landAt, AROUND, RINGS } from '../src/cerros.js';
import { obstacleDistance } from '../src/collision.js';
test('La altura calculada es la de la malla que se dibuja', () => {
  const p = [], ind = [];
  for (let k = 0; k <= RINGS; k++) for (let i = 0; i < AROUND; i++) {
    const q = hillPoint(k, i);
    p.push(q.x, q.y, q.z);
    if (k < RINGS) { const j = k * AROUND + i, b = k * AROUND + ((i + 1) % AROUND); ind.push(j, b, b + AROUND, j, b + AROUND, j + AROUND); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(ind);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })), ray = new T.Raycaster();
  let worst = 0, n = 0;
  for (let i = 0; i < 160; i++) {
    const a = i * 2.39996, d = 1.02 + (i % 40) / 60, x = Math.cos(a) * ground.x * d * 1.42, z = Math.sin(a) * ground.z * d * 1.42;
    if (Math.abs(x) < ground.x + 1 && Math.abs(z) < ground.z + 1) continue;
    ray.set(new T.Vector3(x, 900, z), new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit, 'hay cerro en ' + x + ',' + z);
    worst = Math.max(worst, Math.abs(hit.point.y - hillAt(x, z))); n++;
  }
  assert.ok(n > 90 && worst < 1.5, n + ' puntos, peor diferencia ' + worst);
});
test('Un tiro hacia los cerros pega en la ladera y no en el aire', () => {
  let hits = 0;
  for (let i = 0; i < 40; i++) {
    const s = i % 2 ? 1 : -1, x = s * (ground.x - 60), z = -200 + i * 10, y = height(x, z) + 14;
    const t = obstacleDistance(x, y, z, s * 0.9986, 0.02, Math.sqrt(1 - 0.9986 ** 2 - 0.0004), 500);
    if (t >= 500) continue;
    const px = x + s * 0.9986 * t, pz = z + Math.sqrt(1 - 0.9986 ** 2 - 0.0004) * t, py = y + 0.02 * t;
    if (Math.abs(px) > ground.x) hits++, assert.ok(Math.abs(landAt(px, pz) - py) < 0.4, 'a ' + (landAt(px, pz) - py) + ' m de la ladera');
  }
  assert.ok(hits > 10, 'pegaron ' + hits);
});
test('Tirando al cielo no pega en nada', () => {
  assert.equal(obstacleDistance(0, height(0, 0) + 30, 0, 0.6, 0.8, 0, 500), 500);
});
