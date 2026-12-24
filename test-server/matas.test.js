// Las matas delatan al que se mueve adentro y se quedan quietas con el que espera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bushes } from '../src/matorrales.js';
import { rustle, rustleUpdate, stir, bushShape } from '../src/matas.js';
const DT = 1 / 60,
  b = bushes.find((q) => q.r > 1.2),
  cam = { x: b.x + 20, z: b.z };
const run = (n, p) => {
  for (let i = 0; i < n; i++) rustleUpdate(DT, cam, p ? [p] : []);
  return rustle.value.find((v) => v.z > 0)?.z ?? 0;
};
test('El que se queda quieto adentro no mueve la mata; el que camina, sí, y corriendo más que gateando', () => {
  const p = { id: 7, x: b.x + 0.3, z: b.z, moving: false };
  assert.equal(run(120, p), 0);
  const walk = run(40, { ...p, moving: true });
  assert.ok(walk > 0.6, 'caminando ' + walk);
  const v = rustle.value[0];
  assert.ok(Math.hypot(v.x - b.x, v.y - b.z) < 0.01 && v.w > b.r, 'se sacude la mata entera');
  const crawl = run(120, { ...p, moving: true, prone: true }),
    dash = run(60, { ...p, moving: true, sprint: true });
  assert.ok(crawl > 0.2 && crawl < walk && dash > walk, crawl + ' < ' + walk + ' < ' + dash);
  // Frena: en un segundo y medio ya no se nota.
  assert.ok(run(20, p) > 0.2, 'no se corta de golpe');
  assert.ok(run(90, p) < 0.02);
});
test('Afuera de la mata nadie la mueve, y al irse deja de moverse', () => {
  run(200, null);
  assert.equal(run(60, { id: 7, x: b.x + b.r + 3, z: b.z, moving: true, away: true }) > 0 && !bushes.some((q) => q !== b && Math.hypot(q.x - b.x - b.r - 3, q.z - b.z) < q.r + 0.3), false);
  run(200, null);
  assert.equal(run(1, null), 0);
});
test('Una bala o una explosión la sacuden un rato, y nunca hay más sacudones que lugares', () => {
  stir(b.x, b.z, 0.55, b.r, 5);
  assert.ok(run(1, null) > 0.4);
  assert.equal(run(120, null), 0);
  for (let i = 0; i < 60; i++) stir(b.x + i, b.z, 1.6, 4, 2.6);
  run(1, null);
  assert.equal(rustle.value.length, 8);
  assert.ok(rustle.value.every((v) => v.z > 0 && Math.hypot(v.x - cam.x, v.y - cam.z) < 30), 'quedan las de más cerca');
  assert.equal(run(400, null), 0);
});
test('La forma: liviana en el celular, sin números rotos y adentro de su medida', () => {
  for (const [cards, most] of [[112, 1400], [230, 2900]]) {
    const { leaves, wood } = bushShape(411, cards);
    assert.ok((leaves.index.count + wood.index.count) / 3 < most, 'triángulos ' + (leaves.index.count + wood.index.count) / 3);
    for (const g of [leaves, wood]) for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v) && Math.abs(v) < 1.4);
  }
});
