import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// buscar.js necesita una página: se prueba solo la regla que elige servidor.
const src = readFileSync(new URL('../src/buscar.js', import.meta.url), 'utf8'),
  best = new Function('return ' + src.match(/export const best = ([\s\S]*?);\nlet freshAt/)[1])(),
  room = (i, o) => ({ i, id: 'r' + i, url: 'wss://x', mode: 'bandos', people: 0, full: false, key: false, ...o });
test('JUGAR AHORA: donde hay más gente; vacíos, todos al primero con bots; nunca llena ni con clave', () => {
  const l = [room(0, { mode: 'personas' }), room(1), room(2)];
  assert.equal(best(l).i, 1);
  assert.equal(best([...l].reverse()).i, 1, 'no depende del orden en pantalla');
  assert.equal(best([...l, room(3, { people: 2 })]).i, 3);
  assert.equal(best([...l, room(3, { people: 32, full: true }), room(4, { people: 9, key: true })]).i, 1);
  assert.equal(best([]), null);
});
