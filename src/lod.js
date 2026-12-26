// Regla del juego: nada se dibuja con más triángulos de los que hacen falta. Cuántos le tocan a un objeto según su
// tamaño, de cerca y a media distancia; más lejos va la versión de bulto (coarse, en props.js) o no se dibuja.
import * as T from 'three';
import { CARAS } from './lod-datos.js';
export const TOPE = 6000; // ni el objeto más grande pasa de acá, pegado a la cara
export const caras = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
// Los que están hechos de muchas cositas (flores, botellas, troncos) piden algo más.
const MIMO = { gondola: 2, maceta: 2.8, cantero: 2.6, frutas: 1.7, lena: 1.6 };
export function justos(g, lejos, k) {
  g.computeBoundingBox();
  const m = g.boundingBox.getSize(new T.Vector3()).length();
  return Math.round(lejos ? Math.min(1500, Math.max(260, 230 * m) * (MIMO[k] || 1)) : Math.min(TOPE, Math.max(1800, 1900 * m)));
}
// Deja solo las caras elegidas y los vértices que esas caras usan.
export function aliviar(clave, g) {
  const d = CARAS[clave];
  if (!d || d[0] !== g.attributes.position.count) return g;
  const s = atob(d[1]),
    ix = new Uint16Array(s.length / 2),
    va = new Map();
  for (let i = 0; i < ix.length; i++) {
    const v = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8);
    if (!va.has(v)) va.set(v, va.size);
    ix[i] = va.get(v);
  }
  const r = new T.BufferGeometry();
  for (const k in g.attributes) {
    const a = g.attributes[k],
      n = a.itemSize,
      b = new a.array.constructor(va.size * n);
    for (const [de, en] of va) for (let c = 0; c < n; c++) b[en * n + c] = a.array[de * n + c];
    r.setAttribute(k, new T.BufferAttribute(b, n, a.normalized));
  }
  r.setIndex(new T.BufferAttribute(ix, 1));
  g.dispose();
  return r;
}
