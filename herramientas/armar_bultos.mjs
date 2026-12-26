// Bultos: de qué forma frena las balas cada mueble, resto o máquina. Antes un helicóptero caído o
// una pila de chatarra eran tres o cuatro cajones grandes: el tiro pegaba en el aire, y lo que
// sobresalía (el rotor, la cama del catre) se atravesaba. Acá se toma el mismo molde que se dibuja,
// se lo parte en cubitos de 7 a 13 cm y se rellena lo macizo; la bala recorre esa grilla.
// El resultado (src/bultos-datos.js) lo usan igual el servidor y los clientes.
//
// Uso: node --import ./test-server/binarios.mjs herramientas/armar_bultos.mjs
import { writeFileSync } from 'node:fs';
import { entero } from '../src/molds.js';
import { cubitos, guardar } from './cubitos.mjs';

// Lo blando, lo finito y lo que se aplasta con el pie no frena: telas, alambrados, plantas, huesos.
// c: lado del cubito, para lo hecho de caños finos. tope: hasta qué altura cuenta (arriba hay hojas o toldo).
export const KINDS = {
  cocina: {}, mesa: {}, silla: {}, aparador: {}, sillon: {}, estante: {}, tinaja: {}, balde: {}, barril: {}, lena: {}, cama: {}, ropero: {},
  maceta: { tope: 0.26 }, cantero: { tope: 0.26 }, banco: {}, tambor: {}, farol: {}, aljibe: {}, cajon: {}, catre: {},
  volcada: {}, ratona: {}, bolsas: {}, horno: {}, tanque: {}, aire: {}, escombros: {}, puesto: { tope: 1.15 }, frutas: {}, auto: {}, carro: {},
  tractor: {}, acoplado: {}, pila_fardos: {}, arado: {}, molino_agua: {}, espantapajaros: {}, colmenas: {}, cartel: {}, garita: {},
  // La ciudad (src/ciudad-moldes.js).
  mostrador: {}, taburete: {}, heladera: {}, gondola: {}, vitrina: {}, vitrina_fria: {}, pupitre: {}, camilla: { c: 0.05 }, escritorio: {}, archivero: {}, lockers: {}, banco_iglesia: {}, altar: {},
  butacas: {}, lavarropas: {}, inodoro: {}, lavabo: {}, banadera: {}, horno_pan: { tope: 1.95 }, rack: {}, televisor: { tope: 1.05 }, litera: {}, cuna: {}, barricada: {}, mesa_larga: {}, bolsa_box: { tope: 1.06 }, pesas: {}, piano: {},
  cajas: {}, perchero: {}, maniqui: {}, proyector: {}, costura: {}, centralita: {}, canastos: {}, res: {}, radio: { tope: 0.96 }, carrito: { c: 0.045 }, viga: {},
  tanque_quemado: {}, camion_quemado: {}, helicoptero: {}, ruina: {}, bebedero: {}, erizo: {}, neumaticos: {}, chatarra: {}, cardon: {}, apacheta: {},
};
const { min, max } = Math;
export function triangulos(k) {
  const { tope = 1e9 } = KINDS[k],
    g = entero(k), // con todas sus caras: el alivio de polígonos no cambia por dónde pasa la bala
    p = g.attributes.position,
    ix = g.index,
    n = (ix ? ix.count : p.count) / 3,
    tri = [];
  for (let t = 0; t < n; t++) {
    const v = [0, 1, 2].map((j) => {
      const i = ix ? ix.getX(t * 3 + j) : t * 3 + j;
      return [p.getX(i), min(tope, p.getY(i)), p.getZ(i)];
    });
    if (v.every((q) => q[1] >= tope)) continue;
    tri.push(v);
  }
  return tri;
}
const out = {};
let total = 0;
for (const k of process.argv[1].endsWith('armar_bultos.mjs') ? Object.keys(KINDS) : []) {
  const tri = triangulos(k),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const v of tri) for (const q of v) for (let a = 0; a < 3; a++) (lo[a] = min(lo[a], q[a])), (hi[a] = max(hi[a], q[a]));
  const big = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]),
    c = KINDS[k].c ?? (big < 1.4 ? 0.07 : big < 2.6 ? 0.085 : big < 4 ? 0.1 : 0.13),
    g3 = cubitos(tri, c);
  out[k] = guardar(c, g3);
  total += out[k].length;
  console.log(k.padEnd(16), g3.M.join('x').padEnd(12), 'cubitos de', c, '·', out[k].length, 'letras');
}
if (total) {
const text = Object.entries(out).map(([k, v]) => `  ${k}: ${v},`).join('\n');
writeFileSync(new URL('../src/bultos-datos.js', import.meta.url), `// Generado por herramientas/armar_bultos.mjs a partir de los moldes: no editar a mano.\n// Por molde: lado del cubito, esquina (x, y, z), cantidad de cubitos en cada eje y las tiras\n// alternadas de vacío y lleno.\nexport const GRIDS = {\n${text}\n};\n`);
console.log(Math.round(text.length / 1024), 'kB');
}
