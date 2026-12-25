import test from 'node:test';
import assert from 'node:assert/strict';
const t = await import('../src/teclas.js');
test('Teclas a gusto: ninguna acción se queda sin tecla ni comparte la de otra', () => {
  const todas = () => new Set(t.DE_FABRICA.map(t.deAccion)).size === t.DE_FABRICA.length;
  assert.equal(t.traducir('KeyW'), 'KeyW');
  assert.ok(t.elegir('KeyW', 'ArrowUp'));
  assert.equal(t.traducir('ArrowUp'), 'KeyW');
  assert.equal(t.traducir('KeyW'), '', 'la de antes queda libre');
  assert.ok(t.elegir('KeyR', 'KeyG') && todas(), 'se intercambian');
  assert.equal(t.traducir('KeyR'), 'KeyG');
  assert.ok(t.elegir('KeyE', 'KeyW') && todas());
  assert.equal(t.elegir('KeyE', 'Escape'), false);
  assert.equal(t.traducir('F8'), 'F8');
  assert.ok(t.cambiada());
  t.deFabrica();
  assert.ok(!t.cambiada() && t.DE_FABRICA.every((k) => t.traducir(k) === k));
});
