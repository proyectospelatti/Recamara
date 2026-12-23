// Igual que armar_bultos.mjs, para los objetos de Liberation (src/liberation/*.bin): autos y colectivos
// quemados, paradas, torres, muelles... La bala frena en la chapa y pasa por las ventanas y los huecos.
// Vidrio, telas, hojas y rejas caladas no cuentan.
//
// Uso: node --import ./test-server/binarios.mjs herramientas/armar_bultos_liberation.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { cubitos, guardar } from './cubitos.mjs';
import { PROPS, GRUPOS } from '../src/props-liberation.js';
import { abrirGrupo, moldeLib } from '../src/props-liberation-mallas.js';
for (const g of GRUPOS) abrirGrupo(new Uint8Array(readFileSync(new URL(`../src/liberation/${g}.bin`, import.meta.url))));
// Todo tela, alambre o aspas: ahí no hay nada que frene.
export const SUELTOS = new Set(['carpa_grande', 'carpa_chica', 'red_camuflaje', 'concertina', 'redes_pesca', 'molino_aspas', 'alambrado', 'helipuerto']);
export const BLANDOS = new Set([2, 6, 7, 10, 14, 15, 22]); // terminaciones: tela, hoja, brillo, vidrio, calco, calado, lona
// La malla de alambre y la tela de un HESCO van llenas de tierra: cuentan enteras.
const MACIZOS = new Set(['hesco_recto', 'hesco_esquina']);
export function triangulos(k) {
  const g = moldeLib(k, 0),
    P = g.attributes.position,
    S = g.attributes.aVeta,
    I = g.index,
    todo = MACIZOS.has(k),
    out = [];
  for (const macizo of g.groups.filter((q) => todo || q.materialIndex === 0))
    for (let t = macizo.start; t < macizo.start + macizo.count; t += 3) {
      const v = [0, 1, 2].map((j) => I.getX(t + j));
      if (!todo && BLANDOS.has(S.array[v[0] * 4 + 3])) continue;
      out.push(v.map((i) => [P.getX(i), P.getY(i), P.getZ(i)]));
    }
  return out;
}
if (process.argv[1].endsWith('armar_bultos_liberation.mjs')) {
  const out = [];
  for (const [k, p] of Object.entries(PROPS)) {
    if (SUELTOS.has(k)) continue;
    const tri = triangulos(k),
      big = Math.max(...p.medidas),
      c = big < 1.4 ? 0.07 : big < 2.6 ? 0.085 : big < 4 ? 0.1 : big < 7 ? 0.12 : big < 11 ? 0.15 : 0.2;
    if (!tri.length) continue;
    const g = cubitos(tri, c),
      text = guardar(c, g);
    out.push(`  ${k}: ${text},`);
    console.log(k.padEnd(18), g.M.join('x').padEnd(12), c, text.length);
  }
  const text = out.join('\n');
  writeFileSync(new URL('../src/bultos-liberation.js', import.meta.url), `// Generado por herramientas/armar_bultos_liberation.mjs a partir de los modelos: no editar a mano.\n// Mismo formato que bultos-datos.js.\nexport const LIB_GRIDS = {\n${text}\n};\n`);
  console.log(Math.round(text.length / 1024), 'kB');
}
