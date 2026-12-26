// Selector de tiro: automático, tiro a tiro y ráfaga de tres.
import test from 'node:test';
import assert from 'node:assert/strict';
const { Match, newVehicle } = await import('../src/match.js');
const { WEAPONS, MODOS, modosDe, SECONDARIES } = await import('../src/shared.js');
function tira(gun, modo, patron, apoyo = {}) {
  const m = new Match(),
    c = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Uno', 0, {}, 0);
  m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Dos', 0, {}, 1);
  m.practice = true;
  let seq = c.serial;
  const paso = (fire) => m.input(c, { t: 'input', seq: ++seq, f: 0, s: 0, yaw: 0, pitch: 0, fire, modo, ...apoyo });
  for (let i = 0; i < 30; i++) paso(false), m.tick();
  Object.assign(c.p, { gun, ammo: WEAPONS[gun].mag, reload: 0, protect: 0 });
  for (const f of patron) paso(!!f), m.tick();
  return WEAPONS[gun].mag - c.p.ammo;
}
const veces = (n, v) => Array(n).fill(v);
test('tiro a tiro: una bala por apretada aunque se mantenga', () => {
  assert.equal(tira(0, 1, veces(40, 1)), 1);
  assert.equal(tira(0, 1, [...veces(10, 1), ...veces(5, 0), ...veces(10, 1), 0]), 2);
});
test('ráfaga: salen tres aunque se suelte enseguida, y ninguna más aunque se mantenga', () => {
  assert.equal(tira(0, 2, [1, ...veces(30, 0)]), 3);
  assert.equal(tira(0, 2, veces(40, 1)), 3);
  assert.equal(tira(0, 2, [...veces(20, 1), ...veces(3, 0), ...veces(20, 1)]), 6);
});
test('automático como siempre, también para las versiones que no mandan el modo', () => {
  assert.ok(tira(0, 0, veces(30, 1)) >= 10);
  assert.ok(tira(0, undefined, veces(30, 1)) >= 10);
  // Un modo que esa arma no tiene no se acepta.
  assert.ok(tira(1, 2, veces(30, 1)) > 3);
});
test('pistolas, cerrojo, escopeta y lanzacohetes no tienen selector', () => {
  for (const g of [...SECONDARIES, 6, 8, 11, 13]) assert.equal(modosDe(g).length, 1, WEAPONS[g].name);
  for (const g of Object.keys(MODOS)) assert.ok(WEAPONS[g] && MODOS[g].length);
});
