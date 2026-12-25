// Modelos hechos en Blender (blender/armas.py): los lee del archivo compacto y arma las mallas
// con los mismos materiales del resto del juego.
import * as T from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import raw from './modelos/armas.bin';
import { gastar } from './memoria.js';
import { materialFor } from './parts.js';

let head = null,
  data = null,
  tint = null;
function open(file = raw) {
  if (head) return;
  const bytes = unzlibSync(file),
    d = new DataView(bytes.buffer, bytes.byteOffset),
    n = d.getUint32(0, true);
  head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  // slice: así los datos arrancan alineados y se pueden leer como enteros de 16 bits.
  data = bytes.slice(4 + n).buffer;
  gastar(file); // blenderParts guarda lo suyo ya abierto
  tint = head.paleta.map(([r, g, b]) => new T.Color(r / 255, g / 255, b / 255).convertSRGBToLinear());
}
// Repetición de la textura por metro, según el material.
const REPEAT = 7;
// La veta de la madera corre a lo largo del arma, estirada.
const GRAIN = [2.6, 5.2];
function geometry([, , mat, off, nv, io, ni]) {
  const p = new Int16Array(data, off, nv * 3),
    n = new Int8Array(data, off + nv * 6, nv * 3),
    e = new Uint8Array(data, off + nv * 9, nv * 2),
    pos = new Float32Array(nv * 3),
    col = new Float32Array(nv * 3),
    uv = new Float32Array(nv * 2),
    [ru, rv] = mat === 'wood' ? GRAIN : [REPEAT, REPEAT];
  for (let i = 0; i < nv; i++) {
    const x = (pos[i * 3] = p[i * 3] / 32767),
      y = (pos[i * 3 + 1] = p[i * 3 + 1] / 32767),
      z = (pos[i * 3 + 2] = p[i * 3 + 2] / 32767),
      axis = e[i * 2],
      c = tint[e[i * 2 + 1]];
    uv[i * 2] = (axis === 0 ? z : axis === 1 ? z : x) * ru;
    uv[i * 2 + 1] = (axis === 0 ? y : axis === 1 ? x : y) * rv;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(new Int8Array(n), 3, true));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setIndex(new T.BufferAttribute(new Uint16Array(data, io, ni), 1));
  return g;
}
const built = {},
  POCKET = globalThis.matchMedia?.('(pointer: coarse)').matches;
// Grupos del modelo: { body: Group, action: Group, 'mag/std': Group… }. Se construye una sola vez.
export function blenderModel(name, detail = true) {
  const key = name + (detail ? '' : '-');
  if (built[key]) return built[key];
  open();
  const out = {};
  for (const row of head.tabla) {
    if (row[0] !== key) continue;
    const m = new T.Mesh(geometry(row), materialFor(row[2]));
    m.castShadow = !POCKET; // la sombra de un fusil no se distingue de la del soldado
    (out[row[1]] ??= new T.Group()).add(m);
  }
  return (built[key] = out);
}

// Otro archivo del mismo formato (cuatri.bin). Devuelve sus piezas sueltas: [{ of, node, mat, geo }], ya en
// metros (scale deshace el achique con que se guardó).
export function blenderParts(file, scale = 1) {
  const kept = [head, data, tint];
  head = null;
  open(file);
  const out = head.tabla.map((row) => ({ of: row[0], node: row[1], mat: row[2], geo: geometry(row).scale(scale, scale, scale) }));
  [head, data, tint] = kept;
  return out;
}
