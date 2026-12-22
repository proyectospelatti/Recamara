// Toda casa de dos pisos o con terraza se puede subir y también bajar caminando.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solids, objects } from '../src/map.js';
import { stepPlayer } from '../src/shared.js';

// Camina en línea recta hacia (x, z) y devuelve dónde quedó.
function walk(p, x, z, secs = 6) {
  for (let t = 0; t < secs && Math.hypot(x - p.x, z - p.z) > 0.18; t += 1 / 30) {
    p.yaw = Math.atan2(-(x - p.x), -(z - p.z));
    stepPlayer(p, { f: 1, s: 0, yaw: p.yaw, pitch: 0 }, 1 / 30);
  }
  return p;
}
const at = (x, y, z) => ({ id: 1, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, hp: 100, ground: true, gun: 0, ads: false, crouch: false, prone: false });

test('las escaleras se suben y se bajan en todas las casas', () => {
  // Los tramos son columnas de escalones pegados: se agrupan por casa.
  const runs = new Map();
  for (const s of solids) {
    if (s.kind !== 'housefloor' || !s.house || !(Math.abs(s.d - 0.304) < 0.003 || Math.abs(s.d - 0.37) < 0.003)) continue;
    const key = s.x.toFixed(2) + '/' + s.w.toFixed(2);
    const list = runs.get(s.house) ?? runs.set(s.house, new Map()).get(s.house);
    (list.get(key) ?? list.set(key, []).get(key)).push(s);
  }
  let seen = 0;
  for (const groups of runs.values())
    for (const steps of groups.values()) {
      if (steps.length < 6) continue;
      seen++;
      steps.sort((a, b) => a.y + a.h - b.y - b.h);
      const low = steps[0], high = steps.at(-1),
        dir = Math.sign(high.z - low.z),
        inner = Math.abs(low.d - 0.304) < 0.003,
        where = `(${low.x.toFixed(1)}, ${low.z.toFixed(1)})`,
        top = high.y + high.h;
      const p = at(low.x, low.y + (inner ? 0.02 : 1), low.z - dir * 0.75);
      walk(p, high.x, high.z + dir * (inner ? 0.9 : 0.75));
      assert.ok(p.y > top - 0.05, `no se puede subir en ${where}: quedó a ${p.y.toFixed(2)} de ${top.toFixed(2)}`);
      walk(p, low.x, low.z - dir * 0.75);
      assert.ok(p.y < low.y + low.h + 0.4 && Math.abs(p.z - low.z) < 1.2, `no se puede bajar en ${where}: quedó a ${p.y.toFixed(2)}, z ${p.z.toFixed(2)}`);
    }
  assert.ok(seen > 5, 'se probaron ' + seen);
  console.log('escaleras probadas:', seen);
});
test('ningún piso dibujado tapa el hueco de una escalera', () => {
  for (const o of objects) {
    const rails = o.parts?.filter((p) => p.m === 'baranda') ?? [];
    if (rails.length < 2) continue;
    const side = rails.find((r) => r.d > r.w), back = rails.find((r) => r.w > r.d),
      x = back.x, z = side.z, y = back.y;
    const covering = o.parts.filter((p) => p !== side && p !== back && Math.abs(p.x - x) < p.w / 2 && Math.abs(p.z - z) < p.d / 2 && p.y < y + 0.1 && p.y + p.h > y - 0.24);
    assert.equal(covering.length, 0, `hueco tapado en (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
});
