// Versiones livianas de los vehículos según la distancia. Cada pieza se simplifica una sola vez
// juntando los puntos que caen en la misma celda; de lejos no se nota y se dibuja mucho menos.
import * as T from 'three';
import { shadeOnly } from './ahorro.js';
import { soltar } from './memoria.js';

const NOTHING = new T.BufferGeometry();
NOTHING.setAttribute('position', new T.Float32BufferAttribute([], 3));
const cache = new WeakMap();
// Celda de cada punto como un solo número (hasta ±1024 celdas por eje).
const spotOf = (p, i, cell) => ((Math.round(p.getX(i) / cell) + 1024) * 2048 + Math.round(p.getY(i) / cell) + 1024) * 2048 + Math.round(p.getZ(i) / cell) + 1024;
export function simplify(geo, cell) {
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
      key = spotOf(pos, i, cell) * 27 + f;
    let at = cells.get(key);
    if (at === undefined) cells.set(key, (at = keep.push(i) - 1));
    remap[i] = at;
  }
  // Misma celda sin importar la cara: sirve para descartar los triángulos que quedaron en nada.
  const spot = keep.map((i) => spotOf(pos, i, cell)),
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
// Cada nivel se arma recién cuando hace falta (o al cargar, con prepare).
const levels = (geo, n) => {
  if (!n) return geo;
  let l = cache.get(geo);
  if (!l) cache.set(geo, (l = [geo]));
  if (!l[n]) {
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    // Las piezas chicas (una caja, un tornillo) ya son livianas.
    l[n] = tris < 60 ? geo : simplify(geo, n === 1 ? 0.022 : 0.08);
  }
  return l[n];
};
// La pieza cambió de forma (abolladuras): se vuelve a simplificar.
export function reshaped(o) {
  cache.delete(o.geometry);
  o.userData.fullGeo = o.geometry;
}
// Pone en una pieza recién cambiada la versión que le toca a su vehículo a la distancia a la que está.
export function relevel(root, o) {
  const n = root.userData.detailLevel ?? 0;
  if (n < 3 && o.geometry !== NOTHING) o.geometry = levels(o.userData.fullGeo ?? o.geometry, n);
}
// Muchas piezas chicas de materiales distintos (una rueda son siete, el interior quince) hechas una sola malla,
// con el color de cada una en los vértices. De lejos no se distingue y es un solo dibujo.
const slims = new WeakMap(),
  lamps = new WeakMap(),
  gloss = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.12 }),
  plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.12 }),
  tone = new T.Color();
const means = new WeakMap(),
  white = new T.Color(1, 1, 1);
function average(map) {
  if (!map) return white;
  if (means.has(map)) return means.get(map);
  const out = new T.Color(0.3, 0.3, 0.3);
  try {
    const img = map.image,
      c = document.createElement('canvas'),
      g = c.getContext('2d');
    c.width = c.height = 16;
    let data = img.data || map.userData?.puntos,
      step = 4;
    if (data) step = 4 * Math.max(1, Math.floor(data.length / 4 / 256));
    else g.drawImage(img, 0, 0, 16, 16), (data = g.getImageData(0, 0, 16, 16).data);
    let r = 0, gr = 0, b = 0, n = 0;
    for (let i = 0; i + 3 < data.length; i += step, n++) (r += data[i]), (gr += data[i + 1]), (b += data[i + 2]);
    out.setRGB(r / n / 255, gr / n / 255, b / n / 255, map.colorSpace || T.NoColorSpace);
  } catch {}
  means.set(map, out);
  return out;
}
const eased = new WeakMap(); // en el celular, las ruedas todavía más simples
// Las piezas pueden ser las mismas en los dos bandos, pero no la pintura.
function porMaterial(cache, key, list) {
  let of = cache.get(key);
  if (!of) cache.set(key, (of = new Map()));
  const paint = list.map((m) => [].concat(m.material).map((q) => q.uuid).join()).join('|');
  if (!of.has(paint)) of.set(paint, []);
  return of.get(paint);
}
function slim(list, level = 1) {
  const key = list[0].userData.fullGeo ?? list[0].geometry;
  const of = porMaterial(slims, key, list);
  return (of[level] ??= merge(list, level));
}
function merge(list, level, where) {
  const P = [], N = [], C = [];
  const at = new T.Vector3(), turn = new T.Matrix3();
  for (const m of list) {
    const geo = levels(m.userData.fullGeo ?? m.geometry, level),
      { position: p, normal: n, color: c } = geo.attributes,
      mats = [].concat(m.material),
      count = geo.index ? geo.index.count : p.count;
    if (!p || !n) continue;
    m.updateMatrix();
    const place = where?.get(m) ?? m.matrix;
    turn.getNormalMatrix(place);
    // Con textura, el color del material suele ser blanco: se usa el color medio de la imagen.
    const spans = geo.groups.length ? geo.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const g of spans) {
      const mat = mats[g.materialIndex] ?? mats[0];
      if (mat.transparent) continue;
      tone.copy(mat.color ?? tone.set(0x555555));
      tone.multiply(average(mat.map));
      if (level > 1 && mat.metalness > 0.4) tone.multiplyScalar(0.4); // el metal refleja: sin reflejos quedaría blanco
      for (let k = g.start; k < Math.min(count, g.start + g.count); k++) {
        const i = geo.index ? geo.index.getX(k) : k;
        at.fromBufferAttribute(p, i).applyMatrix4(place);
        P.push(at.x, at.y, at.z);
        at.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
        N.push(at.x, at.y, at.z);
        const own = c && mat.vertexColors;
        C.push(tone.r * (own ? c.getX(i) : 1), tone.g * (own ? c.getY(i) : 1), tone.b * (own ? c.getZ(i) : 1));
      }
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  return out;
}
// Conjuntos que se pueden juntar: cada rueda y el interior.
function bunches(root) {
  const out = [],
    add = (parent, list) => {
      if (list.length < 3) return;
      const one = slim(list),
        m = new T.Mesh(POCKET ? (eased.get(one) ?? eased.set(one, simplify(one, 0.035)).get(one)) : one, plain);
      m.name = 'slim';
      m.castShadow = !POCKET;
      m.receiveShadow = true;
      m.layers.mask = 0;
      m.userData.levels = [null, m.geometry, slim(list, 2)];
      // Fuera de las cuentas de vehicleDetail y de los restos quemados.
      m.userData.slim = true;
      parent.add(m);
      out.push({ m, list });
    };
  const solid = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.children.length && !o.material.transparent && o.geometry.attributes.normal;
  root.traverse((o) => o.name === 'wheel' && o.children.length && wheels.push(o));
  for (const w of wheels.splice(0)) add(w, w.children.filter(solid));
  sameMaterial(root, solid, out);
  add(root, root.children.filter((o) => o.name === 'inside' && solid(o)));
  // Faros, guiños y luces de cola: cuatro materiales lustrosos sin textura que de lejos son unos puntos de color. Una sola malla.
  const lit = root.children.filter((o) => o.name !== 'inside' && o.name !== 'loose' && solid(o) && !Array.isArray(o.material) && !o.material.map && o.material.roughness < 0.3 && o.material.metalness < 0.5);
  if (lit.length > 1) {
    const key = lit[0].userData.fullGeo ?? lit[0].geometry,
      sheets = porMaterial(lamps, key, lit);
    if (!sheets.length) sheets.push(null, merge(lit, 1), merge(lit, 2));
    const m = new T.Mesh(sheets[1], gloss);
    m.name = 'slim';
    m.layers.mask = 0;
    m.userData.levels = sheets;
    m.userData.slim = true;
    root.add(m);
    out.push({ m, list: lit });
  }
  return out;
}
// Puertas cerradas, bidones, valijas y carrocería que llevan el mismo material: de a uno eran seis u ocho dibujos por
// vehículo; juntas, con sus mismos puntos y su misma textura, son uno. En cuanto algo se abre o se suelta, vuelven a
// ser piezas aparte.
const welded = new Map();
function weld(list, where, level, key) {
  const id = key + '@' + level;
  if (welded.has(id)) return welded.get(id);
  const from = list.map((m) => levels(m.userData.fullGeo ?? m.geometry, level)),
    names = Object.keys(from[0].attributes),
    total = from.reduce((n, g) => n + g.attributes.position.count, 0),
    out = new T.BufferGeometry(),
    at = new T.Vector3(),
    turn = new T.Matrix3(),
    index = [];
  for (const name of names) {
    const size = from[0].attributes[name].itemSize,
      arr = new Float32Array(total * size);
    let k = 0;
    list.forEach((m, j) => {
      const a = from[j].attributes[name];
      turn.getNormalMatrix(where.get(m));
      for (let i = 0; i < a.count; i++, k += size) {
        if (name === 'position') at.fromBufferAttribute(a, i).applyMatrix4(where.get(m)).toArray(arr, k);
        else if (name === 'normal') at.fromBufferAttribute(a, i).applyMatrix3(turn).normalize().toArray(arr, k);
        else for (let q = 0; q < size; q++) arr[k + q] = a.getComponent(i, q);
      }
    });
    out.setAttribute(name, new T.BufferAttribute(arr, size));
  }
  let base = 0;
  for (const g of from) {
    const n = g.attributes.position.count;
    for (let i = 0, c = g.index ? g.index.count : n; i < c; i++) index.push(base + (g.index ? g.index.getX(i) : i));
    base += n;
  }
  out.setIndex(index);
  welded.set(id, soltar(out));
  return out;
}
function sameMaterial(root, solid, out) {
  root.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert(),
    where = new Map(),
    by = new Map(),
    loose = [];
  const take = (o) => {
    if (!solid(o) || Array.isArray(o.material) || !o.material.map || o.userData.slim) return;
    const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld),
      still = m.elements.every((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) < 1e-5);
    // El camuflaje se dibuja según la posición dentro de la pieza: solo se junta lo que no cambia de lugar.
    if (!still && String(o.material.customProgramCacheKey?.()).startsWith('camo')) return;
    const kind = o.material.uuid + Object.entries((o.userData.fullGeo ?? o.geometry).attributes).map(([k, a]) => k + a.itemSize).sort();
    where.set(o, m);
    by.has(kind) ? by.get(kind).push(o) : by.set(kind, [o]);
  };
  for (const o of root.children) {
    if (o.name === 'loose' || /^door/.test(o.name)) {
      loose.push({ o, x: o.rotation.x, y: o.rotation.y, z: o.rotation.z });
      o.isMesh ? take(o) : o.children.forEach(take);
    } else if (o.name === 'body' || o.name === 'tarp' || o.name === '') take(o);
  }
  root.userData.sueltos = null;
  Object.defineProperty(root.userData, 'sueltos', { value: loose, enumerable: false, writable: true, configurable: true });
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const key = sameAs(list, where),
      m = new T.Mesh(weld(list, where, 1, key), list[0].material);
    m.name = 'slim';
    m.castShadow = !POCKET;
    m.receiveShadow = true;
    m.layers.mask = 0;
    m.userData.levels = [null, m.geometry, weld(list, where, 2, key)];
    m.userData.slim = true;
    root.add(m);
    out.push({ m, list, whole: true });
  }
}
const wheels = [],
  POCKET = globalThis.matchMedia?.('(pointer: coarse)').matches,
  LEAST = POCKET ? 0.62 : 0.1;
// En el celular la sombra de un vehículo la tira una malla aparte: una por conjunto (casco con ruedas, torreta, arma), con
// pocos triángulos, en vez de sus cincuenta piezas enteras.
function silhouette(root) {
  const { of, where } = gather(root, (o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.slim || !o.castShadow) return false;
    o.castShadow = false;
    return !o.isInstancedMesh && !!o.geometry?.attributes.normal;
  });
  for (const [parent, list] of of) {
    const key = sameAs(list, where);
    let geo = shades.get(key);
    if (!geo) {
      shades.set(key, (geo = simplify(merge(list, 2, where), 0.1)));
      if (geo !== NOTHING) for (const n of ['normal', 'color']) geo.deleteAttribute(n);
    }
    if (geo === NOTHING) continue;
    const m = new T.Mesh(geo, plain);
    m.name = 'slim';
    m.userData.slim = true;
    m.castShadow = true;
    m.layers.mask = 0;
    parent.add(m);
    shadeOnly.add(m);
  }
}
// Muy lejos, donde un vehículo ocupa unos pocos puntos: cada conjunto que se mueve por su cuenta (el casco, la torreta,
// cada rueda) es una sola malla de celdas grandes, con el color medio de sus piezas. De cincuenta dibujos pasa a unos pocos.
const lumps = new Map(),
  shades = new Map();
// Lo que se mueve por su cuenta de verdad; lo demás (ruedas, puertas, interior) de lejos va quieto con el casco.
const MOVERS = new Set(['turret', 'gun', 'tube', 'topmount', 'topgun', 'mount']);
function gather(root, wanted) {
  root.updateMatrixWorld(true);
  const of = new Map(),
    where = new Map();
  root.traverse((o) => {
    if (!wanted(o)) return;
    let q = o.parent;
    while (q !== root && !MOVERS.has(q.name)) q = q.parent;
    where.set(o, new T.Matrix4().copy(q.matrixWorld).invert().multiply(o.matrixWorld));
    const l = of.get(q) || [];
    l.push(o), of.set(q, l);
  });
  return { of, where };
}
const sameAs = (list, where) => list.map((m) => (m.userData.fullGeo ?? m.geometry).uuid.slice(0, 8) + [].concat(m.material).map((q) => q.uuid.slice(0, 8)) + where.get(m).elements.map((v) => Math.round(v * 50))).join();
function lump(list, where) {
  const key = sameAs(list, where);
  let out = lumps.get(key);
  if (!out) lumps.set(key, (out = simplify(merge(list, 2, where), 0.13)));
  return out;
}
function remote(root) {
  const out = { lumps: [], all: [] },
    { of, where } = gather(root, (o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.slim) return false;
      out.all.push(o);
      return !(o.isInstancedMesh || !o.geometry?.attributes.normal || [].concat(o.material).every((m) => m.transparent));
    });
  for (const [parent, list] of of) {
    const geo = lump(list, where);
    if (geo === NOTHING) continue;
    const m = new T.Mesh(geo, plain);
    m.name = 'slim';
    m.userData.slim = true;
    m.layers.mask = 0;
    parent.add(m);
    out.lumps.push(m);
  }
  return out;
}
// Los vehículos de cada bando y tipo se arman por separado, pero casi todas sus piezas son iguales punto por punto: se
// comparten. Es la mitad de la memoria de la flota, y las versiones livianas se calculan una sola vez.
const iguales = new Map();
function comun(geo) {
  const parts = Object.entries(geo.attributes);
  if (parts.some(([, a]) => a.isInterleavedBufferAttribute || !a.array)) return geo;
  let key = parts.map(([k, a]) => k + a.itemSize + a.array.constructor.name + a.count).join() + '|' + (geo.index?.count ?? 0) + JSON.stringify(geo.groups);
  // Una suma de control por lista; si coinciden, se comparan enteras.
  const all = parts.map(([, a]) => a.array);
  if (geo.index) all.push(geo.index.array);
  for (const a of all) {
    let h = 0;
    const w = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < w.length; i += 7) h = (Math.imul(h, 31) + w[i]) | 0;
    key += '|' + h;
  }
  const same = iguales.get(key);
  if (!same) return iguales.set(key, geo), geo;
  const other = [...Object.values(same.attributes).map((a) => a.array), ...(same.index ? [same.index.array] : [])];
  return all.every((a, k) => a.length === other[k].length && a.every((v, i) => v === other[k][i])) ? same : geo;
}
// Deja listo al cargar lo que si no se armaría en plena partida, con un tirón.
export function prepare(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
    if (!o.userData.fullGeo || o.userData.fullGeo === o.geometry) o.geometry = o.userData.fullGeo = comun(o.geometry);
    const full = (o.userData.fullGeo ??= o.geometry);
    levels(full, 1);
    levels(full, 2);
    // Tornillos, manijas y espejos no hacen una sombra que se note, y cada uno era un dibujo más.
    full.boundingSphere ?? full.computeBoundingSphere();
    if (full.boundingSphere.radius < LEAST) o.castShadow = false;
  });
  root.userData.bunches ??= bunches(root);
  root.userData.remote ??= remote(root);
  if (POCKET) silhouette(root);
}
// Elige el nivel de cada pieza. far: distancia a la cámara; k: cuánto detalle pide la calidad.
export function vehicleDetail(root, far, k, intact = true) {
  // Un margen para volver al detalle: sin él, justo en el límite cambiaría a cada paso.
  const was = root.userData.detailLevel ?? 0,
    m1 = 26 * k * (was > 0 ? 0.92 : 1),
    m2 = 85 * k * (was > 1 ? 0.92 : 1),
    m3 = 190 * k * (was > 2 ? 0.92 : 1),
    level = far < m1 ? 0 : far < m2 ? 1 : far < m3 || !intact ? 2 : 3,
    faint = far > 26 ? Math.floor(Math.log2(far)) : 0,
    shut = intact && level > 0 && level < 3 && (root.userData.sueltos ?? []).every(({ o, x, y, z }) => o.visible && Math.abs(o.rotation.y - y) + Math.abs(o.rotation.x - x) + Math.abs(o.rotation.z - z) < 1e-3),
    now = level * 100 + faint + (intact ? 0 : 50) + (shut ? 0 : 0.5);
  if (root.userData.detailNow === now) return;
  root.userData.detailNow = now;
  root.userData.detailLevel = level;
  if (level === 3 || was === 3) {
    const far3 = (root.userData.remote ??= remote(root));
    for (const m of far3.lumps) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      // Una rueda a 400 m no llega a dos puntos: queda solo el casco.
      m.layers.mask = level === 3 && m.geometry.boundingSphere.radius * 2 > far * (k < 0.5 ? 0.0045 : 0.002) ? 1 : 0;
    }
    for (const o of far3.all) o.layers.mask = level === 3 ? 0 : 1;
    if (level === 3) return void (root.userData.bunches ??= bunches(root)).forEach(({ m }) => (m.layers.mask = 0));
  }
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.slim || !o.geometry?.attributes.position) return;
    const full = (o.userData.fullGeo ??= o.geometry);
    if (full.boundingSphere === null) full.computeBoundingSphere();
    // Menos de un par de píxeles en pantalla: no se dibuja.
    const tiny = level && full.boundingSphere.radius * 2 < far * (k < 0.5 ? 0.0045 : 0.0016) && !o.isInstancedMesh;
    o.geometry = tiny ? NOTHING : levels(full, level);
    // Vacía igual pasaba por todo el trabajo previo al dibujo.
    o.layers.mask = o.geometry === NOTHING ? 0 : 1;
  });
  // Abollado o quemado cada pieza tiene lo suyo: ahí no se juntan.
  const join = level > 0 && intact;
  for (const { m, list, whole } of (root.userData.bunches ??= bunches(root))) {
    const one = join && (!whole || shut);
    m.layers.mask = one ? 1 : 0;
    if (one) m.geometry = m.userData.levels[level];
    for (const o of list) o.layers.mask = one || o.geometry === NOTHING ? 0 : 1;
  }
}
