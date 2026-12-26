// Regla del juego: todo con LOD y con los polígonos justos. Si un objeto nuevo se pasa, esta prueba no deja salir la
// versión: se corre  node --import ./test-server/binarios.mjs herramientas/armar_lod.mjs  y, si no alcanza, se remodela.
import test from 'node:test';
import assert from 'node:assert/strict';
import './sin-pantalla.js';
const { mold, entero, nombres } = await import('../src/molds.js'),
  { justos, caras } = await import('../src/lod.js'),
  { coarse } = await import('../src/props.js'),
  { GRIDS } = await import('../src/bultos-datos.js'),
  { CARAS } = await import('../src/lod-datos.js'),
  { props } = await import('../src/map.js'),
  { PROPS } = await import('../src/props-liberation.js');
test('Cada objeto tiene versión liviana y los polígonos justos', () => {
  const mal = [];
  for (const k of nombres()) {
    const g = mold(k),
      m = mold(k, true),
      a = caras(g),
      b = caras(m);
    if (a > justos(entero(k), false, k) * 2) mal.push(`${k} de cerca: ${a}`);
    if (b > justos(entero(k, true), true, k) * 2) mal.push(`${k} a media distancia: ${b}`);
    if (a > 700 && b > a * 0.75) mal.push(`${k}: la versión liviana pesa casi igual (${b} de ${a})`);
    // Lo que frena balas se ve hasta el fondo del mapa: ahí va en unas pocas caras.
    if (GRIDS[k] && k !== 'molino_agua') {
      const c = caras(coarse(m));
      if (c > 620) mal.push(`${k} de lejos: ${c}`);
    }
  }
  assert.deepEqual(mal, []);
});
test('Los datos de lod-datos.js corresponden a los moldes actuales', () => {
  for (const c in CARAS) {
    const lejos = c.endsWith('-'),
      k = lejos ? c.slice(0, -1) : c;
    assert.equal(entero(k, lejos && !CARAS[c][2]).attributes.position.count, CARAS[c][0], `${c}: cambió el molde; correr herramientas/armar_lod.mjs`);
  }
});
test('El mapa no usa objetos sin molde', () => {
  const hay = new Set(nombres());
  for (const p of props) assert.ok(hay.has(p.k), p.k);
});
test('Los objetos y las obras de Liberación también: de cerca, a media distancia y de lejos', () => {
  const mal = [];
  for (const [k, p] of Object.entries(PROPS)) {
    if (!p.tris) continue;
    const m = Math.hypot(...p.medidas),
      [a, b, c] = p.tris;
    if (a > 9200 || a > Math.max(1800, 1900 * m) * 2) mal.push(`${k} de cerca: ${a}`);
    if (b > 2300 || b > Math.max(260, 230 * m) * 2) mal.push(`${k} a media distancia: ${b}`);
    if (a > 700 && b > a * 0.75) mal.push(`${k}: la versión liviana pesa casi igual (${b} de ${a})`);
    if (c > 620) mal.push(`${k} de lejos: ${c}`);
  }
  assert.deepEqual(mal, []);
});
