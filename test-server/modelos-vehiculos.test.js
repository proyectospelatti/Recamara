// Los modelos de los vehículos: nada roto que en pantalla se vea negro o blanco, puertas en su lugar y
// abolladuras que no dejan la chapa sin normales.
import test from 'node:test';
import assert from 'node:assert/strict';
import './sin-pantalla.js';
const { jeep, deformJeep: golpe, golpear } = await import('../src/jeep.js'),
  { truck } = await import('../src/truck.js'),
  { quad } = await import('../src/quad.js'),
  { armor } = await import('../src/armor.js');
const MAKE = { jeep: () => jeep(0), truck: () => truck(1), quad: () => quad(0), tank: () => armor(1), ifv: () => armor(0, true) };
function check(o, label) {
  let n = 0;
  o.traverse((m) => {
    const g = m.isMesh && m.geometry.attributes;
    if (!g?.normal) return;
    n++;
    for (let i = 0; i < g.position.count; i++) {
      assert.ok(Number.isFinite(g.position.getX(i) + g.position.getY(i) + g.position.getZ(i)), label + ': posición');
      const l = Math.hypot(g.normal.getX(i), g.normal.getY(i), g.normal.getZ(i));
      assert.ok(l > 0.5 && l < 1.5, `${label} ${m.name}: normal de largo ${l}`);
      if (g.color) assert.ok(g.color.getX(i) >= 0 && g.color.getX(i) <= 1.001, label + ': color');
    }
  });
  assert.ok(n > 3, label);
}
test('Todos los vehículos tienen normales y colores válidos', () => {
  for (const k in MAKE) check(MAKE[k](), k);
});
// En el juego la chapa se deforma de a poco, unos milisegundos por cuadro: acá, hasta terminar.
const deformJeep = (v, d) => (golpe(v, d), golpear(1e9));
test('Abollado, muy abollado y reparado: la chapa nunca queda sin normales', () => {
  for (const k of ['jeep', 'truck']) {
    const v = MAKE[k](),
      body = v.children.find((m) => m.name === 'body'),
      whole = body.geometry;
    deformJeep(v, [0, 0, 0, 0]);
    check(v, k + ' sano');
    assert.equal(body.geometry, whole, 'sano usa la pieza original');
    for (const d of [[0.3, 0, 0, 0], [1, 1, 1, 1], [0, 0.5, 0.2, 0]]) deformJeep(v, d), check(v, k + ' ' + d);
    assert.notEqual(body.geometry, whole);
    deformJeep(v, [0, 0, 0, 0]);
    assert.equal(body.geometry, whole, 'reparado vuelve a la original');
    // Un golpe tras otro, sin que llegue a terminar el primero: queda el último, entero.
    golpe(v, [1, 0, 0, 0]);
    for (let i = 0; i < 4; i++) golpear(0), check(v, k + ' a medio golpe');
    deformJeep(v, [0, 0.6, 0, 0]);
    check(v, k + ' segundo golpe');
    assert.notEqual(body.geometry, whole);
  }
});
test('Cada vehículo tiene las piezas que se abren', () => {
  const parts = { jeep: ['doorL', 'doorR'], truck: ['doorL', 'doorR', 'gun', 'mount'], tank: ['driverHatch', 'topmount', 'topgun', 'turret', 'gun', 'tube'], ifv: ['driverHatch', 'ramp', 'turret', 'gun', 'tube'], quad: ['handlebar'] };
  for (const k in parts) for (const n of parts[k]) assert.ok(MAKE[k]().getObjectByName(n), k + ' ' + n);
});
