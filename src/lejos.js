// Versiones livianas de los vehículos según la distancia. Cada pieza se simplifica una sola vez
// juntando los puntos que caen en la misma celda; de lejos no se nota y se dibuja mucho menos.
import * as T from 'three';

const NOTHING = new T.BufferGeometry();
NOTHING.setAttribute('position', new T.Float32BufferAttribute([], 3));
const cache = new WeakMap();
function simplify(geo, cell) {
  const src = geo.attributes,
    pos = src.position,
    nor = src.normal,
    n = pos.count,
    cells = new Map(),
    remap = new Uint32Array(n),
    keep = [];
  // Junta por posición y también por cara (hacia dónde mira), así las aristas no se redondean.
  for (let i = 0; i < n; i++) {
    const f = nor ? (Math.round(nor.getX(i)) + 1) * 9 + (Math.round(nor.getY(i)) + 1) * 3 + Math.round(nor.getZ(i)) + 1 : 0,
      key = Math.round(pos.getX(i) / cell) + ',' + Math.round(pos.getY(i) / cell) + ',' + Math.round(pos.getZ(i) / cell) + ',' + f;
    let at = cells.get(key);
    if (at === undefined) cells.set(key, (at = keep.push(i) - 1));
    remap[i] = at;
  }
  // Misma celda sin importar la cara: sirve para descartar los triángulos que quedaron en nada.
  const spot = keep.map((i) => Math.round(pos.getX(i) / cell) + ',' + Math.round(pos.getY(i) / cell) + ',' + Math.round(pos.getZ(i) / cell)),
    count = geo.index ? geo.index.count : n,
    at = (k) => remap[geo.index ? geo.index.getX(k) : k],
    index = [],
    out = new T.BufferGeometry(),
    tris = (from, to) => {
      for (let k = from; k + 2 < to; k += 3) {
        const a = at(k),
          b = at(k + 1),
          c = at(k + 2);
        if (spot[a] !== spot[b] && spot[b] !== spot[c] && spot[a] !== spot[c]) index.push(a, b, c);
      }
    };
  if (geo.groups.length)
    for (const g of geo.groups) {
      const from = index.length;
      tris(g.start, Math.min(count, g.start + g.count));
      out.addGroup(from, index.length - from, g.materialIndex);
    }
  else tris(0, count);
  if (!index.length) return NOTHING;
  for (const [name, a] of Object.entries(src)) {
    const arr = new a.array.constructor(keep.length * a.itemSize);
    if (a.isInterleavedBufferAttribute) return geo;
    for (let i = 0; i < keep.length; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.array[keep[i] * a.itemSize + k];
    out.setAttribute(name, new T.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  out.setIndex(index);
  return out;
}
const levels = (geo) => {
  let l = cache.get(geo);
  if (!l) {
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3,
      // Las piezas chicas (una caja, un tornillo) ya son livianas.
      make = (cell) => (tris < 60 ? geo : simplify(geo, cell));
    cache.set(geo, (l = [geo, make(0.022), make(0.08)]));
    for (const g of l) if (g !== geo) cache.set(g, l);
  }
  return l;
};
// La pieza cambió de forma (abolladuras): se vuelve a simplificar.
export function reshaped(o) {
  cache.delete(o.geometry);
  o.userData.fullGeo = o.geometry;
}
// Elige el nivel de cada pieza. far: distancia a la cámara; k: cuánto detalle pide la calidad.
export function vehicleDetail(root, far, k) {
  const level = far < 26 * k ? 0 : far < 85 * k ? 1 : 2,
    faint = far > 26 ? Math.floor(Math.log2(far)) : 0,
    now = level * 100 + faint;
  if (root.userData.detailNow === now) return;
  root.userData.detailNow = now;
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
    const full = (o.userData.fullGeo ??= o.geometry);
    if (full.boundingSphere === null) full.computeBoundingSphere();
    // Menos de un par de píxeles en pantalla: no se dibuja.
    const tiny = level && full.boundingSphere.radius * 2 < far * 0.0016 && !o.isInstancedMesh;
    o.geometry = tiny ? NOTHING : level ? levels(full)[level] : full;
  });
}
