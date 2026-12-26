// Polígonos justos: a los objetos pasados de triángulos les busca una versión más liviana que se vea igual a la
// distancia en que se usa, y guarda qué vértices quedan (src/lod-datos.js). Correrlo cada vez que se agrega o cambia un
// molde:  node --import ./test-server/binarios.mjs herramientas/armar_lod.mjs
// test-server/poligonos.test.js no deja salir una versión con un objeto pasado.
import '../test-server/sin-pantalla.js';
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
const { entero, nombres } = await import('../src/molds.js'),
  { justos } = await import('../src/lod.js');
await S.ready;
const out = [];
let falta = false;
for (const k of nombres())
  for (const [lo, de] of [[false, false], [true, true], [true, false]]) {
    // El de lejos sale del liviano y, si ese no se deja reducir, del detallado.
    if (lo && !de && !falta) continue;
    if (lo && de) falta = false;
    const g = entero(k, de),
      P = g.attributes.position,
      n = P.count,
      ix = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i),
      top = justos(g, lo, k);
    if (ix.length / 3 <= top * 1.25) continue; // con tan poco de más no vale la pena
    const pos = new Float32Array(n * 3),
      att = new Float32Array(n * 6);
    for (let i = 0; i < n; i++)
      for (let a = 0; a < 3; a++) (pos[i * 3 + a] = P.getComponent(i, a)), (att[i * 6 + a] = g.attributes.normal.getComponent(i, a)), (att[i * 6 + 3 + a] = g.attributes.color.getComponent(i, a));
    // Se busca el tope; si el objeto se deforma, se le deja algo más, nunca más del doble.
    let r, e = 9;
    for (const q of [1, 1.25, 1.6, 2])
      for (const modo of [['Prune'], [], ['Permissive', 'Prune'], ['Permissive']]) {
        const [a, b] = S.simplifyWithAttributes(ix, pos, 3, att, 6, lo ? [0.15, 0.15, 0.15, 0.5, 0.5, 0.5] : [0.4, 0.4, 0.4, 0.8, 0.8, 0.8], null, Math.min(ix.length, Math.floor(top * 0.98 * q) * 3), 1, modo);
        if (a.length / 3 > top * q * 1.02 || a.length / 3 < top * 0.4 || e < 0.05 || b > e * 0.7) continue;
        (r = a), (e = b);
      }
    if (!r || r.length > ix.length * 0.9) {
      if (lo && de) falta = true;
      else console.log('NO SE PUDO', k, lo ? 'lejos' : 'cerca', ix.length / 3, 'tope', top);
      continue;
    }
    console.log(k, lo ? 'lejos' : 'cerca', ix.length / 3, '→', r.length / 3, 'error', e.toFixed(3));
    out.push(`  ${JSON.stringify(k + (lo ? '-' : ''))}: [${n}, '${Buffer.from(Uint16Array.from(r).buffer).toString('base64')}'${lo && !de ? ', 1' : ''}],`);
  }
writeFileSync(new URL('../src/lod-datos.js', import.meta.url), '// Hecho por herramientas/armar_lod.mjs. No editar a mano.\nexport const CARAS = {\n' + out.join('\n') + '\n};\n');
