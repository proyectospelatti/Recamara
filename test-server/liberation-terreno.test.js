// Terreno de Liberation: igual para todos, con caminos transitables y reparto parejo entre los bandos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, height, slope, shore, lakeAt, forest, sectors, roadLines, HALF } from '../src/liberation/terreno.js';
build();
test('los caminos se pueden andar: secos, sin cortes y sin cuestas imposibles', () => {
  for (const r of roadLines)
    for (let i = 1; i < r.line.length; i++) {
      const [ax, az] = r.line[i - 1], [bx, bz] = r.line[i], d = Math.hypot(bx - ax, bz - az);
      assert.ok(height(bx, bz) > 1.5 && lakeAt(bx, bz) > 1, r.name + ' mojado');
      assert.ok(Math.abs(height(bx, bz) - height(ax, az)) / d < 0.3, r.name + ' muy empinado en ' + bx.toFixed(0) + ',' + bz.toFixed(0));
      assert.equal(forest(bx, bz) > 0.98 && r.w > 9, false);
    }
});
test('cada sector tiene suelo parejo, seco y un camino que llega', () => {
  for (const s of sectors) {
    for (let a = 0; a < 6.28; a += 0.5) assert.ok(slope(s.x + Math.cos(a) * s.r * 0.5, s.z + Math.sin(a) * s.r * 0.5) < 0.3, s.name);
    assert.ok(shore(s.x, s.z) > 90 && roadLines.some((r) => r.line.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 12)), s.name);
  }
});
test('los dos bandos están a la misma distancia de lugares equivalentes', () => {
  const [a, b] = sectors.filter((s) => s.kind === 'base');
  for (const s of sectors) {
    const p = sectors.find((q) => q.kind === s.kind && Math.hypot(q.x + s.x, q.z + s.z) < 35);
    assert.ok(p, s.name + ' sin par');
    assert.ok(Math.abs(Math.hypot(s.x - a.x, s.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z)) < 40, s.name);
  }
  assert.ok(Math.abs(a.x) < HALF);
});
