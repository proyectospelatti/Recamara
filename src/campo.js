// Objetos del entorno hechos en Blender (blender/campo.py): campo, guerra y desierto.
// Devuelve la malla con los mismos atributos que los moldes de molds.js, así props.js los
// dibuja con el mismo material y las mismas copias instanciadas.
import * as T from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import raw from './modelos/campo.bin';
import { gastar } from './memoria.js';

const SCALE = 2500;
let rows = null,
  data = null,
  tint = null;
function open() {
  if (rows) return;
  const bytes = unzlibSync(raw),
    n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  data = bytes.slice(4 + n).buffer;
  gastar(raw);
  rows = new Map(head.tabla.map((r) => [r[0], r]));
  tint = head.paleta.map(([r, g, b]) => new T.Color(r / 255, g / 255, b / 255).convertSRGBToLinear());
}
export const isField = (name) => (open(), rows.has(name));
export const fieldNames = () => (open(), [...rows.keys()].filter((k) => !k.endsWith('-')));
export function fieldMold(name, lo = false) {
  open();
  const [, off, nv, io, ni] = rows.get(name + (lo ? '-' : '')),
    p = new Int16Array(data, off, nv * 3),
    n = new Int8Array(data, off + nv * 6, nv * 6), // normal y veta, tres y tres
    e = new Uint8Array(data, off + nv * 12, nv * 3), // sombra propia, color, terminación
    pos = new Float32Array(nv * 3),
    nor = new Int8Array(nv * 3),
    col = new Float32Array(nv * 3),
    surf = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    const c = tint[e[i * 3 + 1]],
      ao = 0.32 + 0.68 * (e[i * 3] / 252);
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = p[i * 3 + k] / SCALE;
      nor[i * 3 + k] = n[i * 6 + k];
      surf[i * 4 + k] = n[i * 6 + 3 + k] / 127;
    }
    col[i * 3] = c.r * ao;
    col[i * 3 + 1] = c.g * ao;
    col[i * 3 + 2] = c.b * ao;
    surf[i * 4 + 3] = e[i * 3 + 2];
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3, true));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setAttribute('aSurf', new T.BufferAttribute(surf, 4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(data, io, ni).slice(), 1));
  return g;
}
