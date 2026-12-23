// Forma con la que los vehículos frenan las balas: el mismo modelo que se dibuja, partido en cubitos
// (igual que los muebles, ver armar_bultos.mjs). Donde se ve aire, la bala pasa. Las ruedas van aparte
// porque se pueden perder; la torreta también, porque gira y a veces sale volando.
//
// Uso: node --import ./test-server/binarios.mjs herramientas/armar_vehiculos.mjs
import { writeFileSync } from 'node:fs';
import { cubitos, guardar } from './cubitos.mjs';
const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => ctx }), createElementNS: () => ({ style: {}, getContext: () => ctx, addEventListener() {}, removeEventListener() {} }) };
globalThis.ImageData ??= class { constructor(d, w, h) { Object.assign(this, { data: d, width: w, height: h }); } };
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const T = await import('three');
const { quad } = await import('../src/quad.js'),
  { jeep } = await import('../src/jeep.js'),
  { truck } = await import('../src/truck.js'),
  { camion } = await import('../src/camion.js'),
  { armor } = await import('../src/armor.js');
// Lo que no frena: sombra, vidrios, antena, lona, carteles, piezas sueltas (tienen su propia caja) y el
// arma de arriba. El caño del cañón va como cilindro, porque sube y baja.
const SKIP = /shade|shadow|glass|vidrio|loose|flash|mount|glow|light|label|dust|tarp|tube|rampDark|carga/i;
const forms = {},
  wheels = {},
  tubes = {};
const named = (m, name) => {
  for (let o = m; o; o = o.parent) if (o.name === name) return o;
};
function triangles(root, top, from = root, keep = () => true) {
  const tri = [],
    v = new T.Vector3(),
    inv = from.matrixWorld.clone().invert(),
    M = new T.Matrix4(),
    I = new T.Matrix4();
  root.traverse((m) => {
    if (!m.isMesh || !keep(m)) return;
    for (let o = m; o; o = o.parent) if (SKIP.test(o.name) || !o.visible) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mat.transparent || mat.isMeshBasicMaterial) return;
    const p = m.geometry.attributes.position,
      ix = m.geometry.index,
      n = (ix ? ix.count : p.count) / 3;
    for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
      M.multiplyMatrices(inv, m.matrixWorld);
      if (m.isInstancedMesh) m.getMatrixAt(c, I), M.multiply(I);
      for (let t = 0; t < n; t++) {
        const f = [0, 1, 2].map((j) => v.fromBufferAttribute(p, ix ? ix.getX(t * 3 + j) : t * 3 + j).applyMatrix4(M).toArray());
        if (!f.some((q) => q[1] > top)) tri.push(f);
      }
    }
  });
  return tri;
}
function save(k, tri, c) {
  const g = cubitos(tri, c);
  forms[k] = guardar(c, g);
  console.log(k.padEnd(12), 'de', g.lo.map((q) => q.toFixed(2)).join(' '), g.M.join('x'), 'lleno', ((100 * g.solid.reduce((a, b) => a + b, 0)) / g.solid.length).toFixed(0) + '%', forms[k].length, 'letras');
}
const size = (o) => new T.Box3().setFromObject(o, true);
// El último número: de ahí para arriba solo hay antena.
for (const [k, make, c, top] of [['quad', quad, 0.045, 1.33], ['jeep', jeep, 0.07, 2.3], ['truck', truck, 0.07, 2.3], ['cargo', camion, 0.09, 2.75]]) {
  const root = make(0);
  root.updateMatrixWorld(true);
  save(k, triangles(root, top, root, (m) => !named(m, 'wheel')), c);
  wheels[k] = root.children
    .filter((m) => m.name === 'wheel')
    .map((m) => {
      const b = size(m),
        s = b.getSize(new T.Vector3());
      return [...m.position.toArray(), Math.max(s.y, s.z) / 2, s.x / 2].map((q) => +q.toFixed(3));
    });
}
for (const [k, light, c] of [['tank', false, 0.11], ['ifv', true, 0.1]]) {
  const root = armor(0, light),
    turret = root.getObjectByName('turret'),
    tube = root.getObjectByName('tube');
  root.updateMatrixWorld(true);
  save(k, triangles(root, 9, root, (m) => !named(m, 'turret')), c);
  save(k + 'Turret', triangles(turret, light ? 0.92 : 1.02, turret), c);
  const b = size(tube),
    p = root.getObjectByName('gun').getWorldPosition(new T.Vector3());
  // Eje del cañón (altura y adelanto respecto de la torreta), dónde empieza y termina el caño y su radio.
  tubes[k] = [p.y - turret.position.y, p.z - turret.position.z, p.z - b.max.z, p.z - b.min.z, (b.max.x - b.min.x) / 2, turret.position.y].map((q) => +q.toFixed(3));
}
const dump = (o) => Object.entries(o).map(([k, v]) => `  ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)},`).join('\n');
writeFileSync(new URL('../src/vehiculos-datos.js', import.meta.url), `// Generado por herramientas/armar_vehiculos.mjs a partir de los modelos: no editar a mano.\n// Mismo formato que bultos-datos.js.\nexport const SHAPES = {\n${dump(forms)}\n};\n// Ruedas: centro (x, y, z), radio y medio ancho, en el orden del modelo.\nexport const WHEELS = {\n${dump(wheels)}\n};\n// Cañón: alto y adelanto del eje, comienzo y final del caño, radio y altura de la torreta.\nexport const TUBES = {\n${dump(tubes)}\n};\n`);
