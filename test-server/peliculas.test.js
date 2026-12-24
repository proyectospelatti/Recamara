import test from 'node:test';
import assert from 'node:assert/strict';
import { FILMS, frameAt } from '../src/peliculas.js';

test('cada explosión simulada recorre sus 36 cuadros en orden y termina en el último', () => {
  for (const [name, f] of Object.entries(FILMS)) {
    let was = -1;
    for (let t = 0; t < f.end * 2; t += 0.01) {
      const q = frameAt(t, f.end);
      assert.ok(q >= was && q <= 35, name + ' a los ' + t.toFixed(2) + ' s: cuadro ' + q);
      was = q;
    }
    assert.equal(was, 35, name);
  }
});
test('las imágenes de las tres películas están y son webp', () => {
  for (const [name, f] of Object.entries(FILMS))
    for (const b of f.files) assert.ok(b.length > 40000 && String.fromCharCode(...b.slice(8, 12)) === 'WEBP', name);
});
