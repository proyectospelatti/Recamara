import * as T from 'three';
import { aliviar } from './lod.js';
import { CARAS } from './lod-datos.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plate, loft, crown, wing } from './bodywork.js';
import { seeded } from './map.js';
import { fieldNames, isField, fieldMold } from './campo.js';
import { CIUDAD } from './ciudad-moldes.js';
// Muebles y objetos del mapa, esculpidos con superficies curvas (nada de cajas peladas).
// El origen de cada molde está en el piso, al centro; el frente mira a +z.
const { PI, sin, cos, abs, sign, max, min } = Math,
  tau = PI * 2,
  V = (...p) => new T.Vector3(...p);
// Terminaciones (las interpreta el material de props.js). TINT: toma el color de cada copia.
export const PAINT = 0,
  WOOD = 1,
  CLOTH = 2,
  CLAY = 3,
  RUST = 4,
  STEEL = 5,
  LEAF = 6,
  GLOW = 7;
const TINT = 10;

// lo: versión liviana para verla de lejos (cantos rectos y curvas con menos lados).
function builder(lo = false) {
  const few = (n, k = 0.55, least = 5) => (lo ? max(least, Math.round(n * k)) : n);
  const list = [];
  let kind = PAINT,
    tint = false;
  function add(geo, c, p = [0, 0, 0], r) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    // La veta sigue el lado más largo de la pieza.
    geo.computeBoundingBox();
    const s = geo.boundingBox.getSize(V()),
      dir = s.x >= s.y && s.x >= s.z ? V(1, 0, 0) : s.y >= s.z ? V(0, 1, 0) : V(0, 0, 1),
      q = r instanceof T.Quaternion ? r : r ? new T.Quaternion().setFromEuler(new T.Euler(...r)) : null;
    if (q) geo.applyQuaternion(q), dir.applyQuaternion(q);
    geo.translate(...p);
    const n = geo.attributes.position.count,
      col = new Float32Array(n * 3),
      surf = new Float32Array(n * 4),
      cc = new T.Color(c);
    for (let i = 0; i < n; i++) {
      cc.toArray(col, i * 3);
      surf.set([dir.x, dir.y, dir.z, kind + (tint ? TINT : 0)], i * 4);
    }
    geo.deleteAttribute('uv');
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSurf', new T.BufferAttribute(surf, 4));
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    list.push(geo);
  }
  const o = {
    add,
    as(k, t = false) {
      kind = k;
      tint = t;
      return o;
    },
    // Tabla o bloque con cantos redondeados.
    b(c, p, d, r, k = 0.012, n = 2) {
      if (lo) return add(new T.BoxGeometry(...d), c, p, r);
      const g = new RoundedBoxGeometry(...d, k > 0.025 ? n : 1, min(k, ...d.map((v) => v * 0.49)));
      g.deleteAttribute('uv');
      add(mergeVertices(g, 1e-4), c, p, r);
    },
    e: (c, p, d, r, n = 12) => add(new T.SphereGeometry(1, few(n), max(3, Math.round(few(n) * 0.6))).scale(...d), c, p, r),
    rod(c, a, z, r, t = r, n = 10) {
      const u = V(...a),
        v = V(...z),
        l = u.distanceTo(v);
      add(new T.CylinderGeometry(t, r, l, few(n, 0.5, 3), 1, r < 0.012), c, u.clone().lerp(v, 0.5).toArray(), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.sub(u).normalize()));
    },
    ring: (c, p, R, r, rot = [0, 0, 0], n = 22, arc = tau) => add(new T.TorusGeometry(R, r, lo ? 3 : 6, few(n, 0.6), arc), c, p, rot),
    // Caño doblado por una lista de puntos.
    tube(c, pts, r, n = 16, m = 7) {
      add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), few(n, 0.5, 3), r, lo ? 3 : m), c);
    },
    // Torneado: perfil de puntos [radio, altura].
    turn(c, prof, p = [0, 0, 0], n = 20, r) {
      add(new T.LatheGeometry(prof.map(([a, b]) => new T.Vector2(max(a, 0.0005), b)), few(n, 0.5, 6)), c, p, r);
    },
    // Volumen blando (almohadón, bolsa, colchón): elipsoide cuadrado; k: 1 redondo, 0,3 casi caja.
    soft(c, p, d, r, k = 0.5, n = 14, wobble = 0, seed = 1) {
      n = few(n, 0.6, 7);
      const g = new T.SphereGeometry(1, n, max(5, Math.round(n * 0.65))),
        a = g.attributes.position,
        f = (v) => sign(v) * abs(v) ** k;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          y = a.getY(i),
          z = a.getZ(i),
          w = 1 + wobble * (sin(x * 5 + seed) * 0.5 + sin(z * 7 + seed * 2.3) * 0.35 + sin(y * 6 + seed) * 0.3);
        a.setXYZ(i, f(x) * d[0] * 0.5 * w, f(y) * d[1] * 0.5 * w, f(z) * d[2] * 0.5 * w);
      }
      g.deleteAttribute('uv');
      const m = mergeVertices(g, 1e-4);
      m.computeVertexNormals();
      add(m, c, p, r);
    },
    // Hierro, piedra o cascote de forma irregular.
    lump(c, p, d, seed = 1, r) {
      const g = mergeVertices(new T.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal'), 1e-3),
        a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const k = 0.8 + 0.34 * abs(sin(a.getX(i) * 9.1 + a.getY(i) * 5.7 + a.getZ(i) * 7.3 + seed * 3.1));
        a.setXYZ(i, a.getX(i) * d[0] * 0.5 * k, max(-0.72, a.getY(i)) * d[1] * 0.5 * k, a.getZ(i) * d[2] * 0.5 * k);
      }
      const f = g.toNonIndexed();
      f.computeVertexNormals();
      add(f, c, p, r);
    },
    end() {
      const g = mergeGeometries(list.map((q) => (q.morphAttributes = {}, q)));
      list.forEach((q) => q.dispose());
      return g;
    },
  };
  return o;
}
const dark = 0x23211e,
  iron = 0x3a3b3a,
  oak = 0x8a623e,
  pine = 0xb48a5c,
  walnut = 0x5f4029,
  linen = 0xd9ccb0,
  clay = 0xb8693f;
// Pata torneada.
const leg = (o, c, x, z, h, r = 0.03) => o.turn(c, [[r * 0.7, 0], [r, 0.03], [r * 0.75, h * 0.12], [r * 1.25, h * 0.2], [r * 0.8, h * 0.32], [r, h * 0.7], [r * 1.4, h * 0.82], [r * 1.2, h]], [x, 0, z], 9);
function flowerbed(o, y, w, d, seed, n = 11) {
  const q = seeded(seed),
    petals = [0xc8402f, 0xe0b23c, 0xe8e0d0, 0xc46a92];
  o.as(LEAF);
  for (let i = 0; i < n * 2; i++) o.e([0x5f7d35, 0x6f8f3c, 0x4c6a2c][i % 3], [(q() - 0.5) * w, y + q() * 0.1, (q() - 0.5) * d], [0.055 + q() * 0.035, 0.02, 0.028], [q() * 1.4 - 0.7, q() * 6, q() * 1.4 - 0.7], 6);
  for (let i = 0; i < n; i++) {
    const x = (q() - 0.5) * w,
      z = (q() - 0.5) * d,
      h = y + 0.1 + q() * 0.11,
      c = petals[(q() * 4) | 0];
    o.rod(0x55702f, [x, y, z], [x, h, z], 0.004, 0.004, 4);
    for (let k = 0; k < 5; k++) o.e(c, [x + cos(k * 1.257) * 0.024, h, z + sin(k * 1.257) * 0.024], [0.02, 0.008, 0.014], [0, -k * 1.257, 0.3], 5);
    o.e(0xd9a52e, [x, h + 0.007, z], [0.01, 0.008, 0.01], null, 5);
  }
}

export const MOLDS = {
  // ---------- Auto quemado (la trompa a -z) ----------
  auto(o) {
    const { add, rod, ring, e, tube } = o,
      W = 0.8;
    o.as(RUST, true);
    const wheelF = -1.28,
      wheelR = 1.24,
      R = 0.35;
    for (const s of [-1, 1]) {
      plate(add, 0xffffff, s * (W - 0.02), 0.075, (p) => {
        p.moveTo(-1.98, 0.3);
        p.quadraticCurveTo(-2.07, 0.5, -1.97, 0.66);
        p.quadraticCurveTo(-1.86, 0.77, -1.5, 0.785);
        p.lineTo(-0.72, 0.83);
        p.quadraticCurveTo(0.4, 0.87, 1.2, 0.855);
        p.quadraticCurveTo(1.86, 0.84, 1.99, 0.72);
        p.quadraticCurveTo(2.06, 0.5, 1.96, 0.3);
        p.lineTo(wheelR + R, 0.24);
        p.absarc(wheelR, 0.24, R, 0, PI, false);
        p.lineTo(wheelF + R, 0.2);
        p.absarc(wheelF, 0.24, R, 0, PI, false);
        p.lineTo(-1.98, 0.3);
      }, 0.032);
      for (const c of [wheelF, wheelR]) wing(add, 0xffffff, s, [0.24, c], -1.62, 1.62, [[0.74, R + 0.07], [0.805, R + 0.065], [0.835, R + 0.035], [0.84, R - 0.005], [0.79, R - 0.01]], 14);
      // Zócalo, moldura, manijas y juntas de las puertas.
      rod(0xb0a498, [s * 0.77, 0.24, wheelF + R], [s * 0.77, 0.24, wheelR - R], 0.045, 0.045, 8);
      tube(0x8d8478, [[s * 0.828, 0.58, -0.88], [s * 0.832, 0.6, 0], [s * 0.828, 0.59, 0.84]], 0.012, 12, 5);
      for (const z of [-0.74, 0.13, 0.86]) tube(0x2a211b, [[s * 0.822, 0.83, z + 0.02], [s * 0.822, 0.55, z], [s * 0.818, 0.28, z + (z > 0.5 ? -0.12 : 0)]], 0.007, 8, 4);
      for (const z of [0.02, 0.74]) e(0x6b6258, [s * 0.835, 0.71, z], [0.014, 0.014, 0.065], null, 7);
      // Parantes y marco del techo.
      tube(0xffffff, [[s * 0.735, 0.82, -0.84], [s * 0.66, 1.08, -0.56], [s * 0.6, 1.27, -0.3], [s * 0.6, 1.315, 0.1], [s * 0.6, 1.3, 0.72], [s * 0.655, 1.12, 1.06], [s * 0.73, 0.84, 1.36]], 0.036, 26, 7);
      rod(0xe6e0d8, [s * 0.755, 0.83, 0.13], [s * 0.61, 1.3, 0.12], 0.034, 0.03, 7);
      // Llantas peladas, hundidas por el fuego.
      for (const c of [wheelF, wheelR]) {
        o.as(RUST);
        o.turn(0x6d5a4a, [[0.05, -0.085], [0.11, -0.05], [0.17, -0.07], [0.215, -0.1], [0.225, -0.085], [0.2, -0.03], [0.2, 0.04], [0.225, 0.085], [0.21, 0.1]], [s * 0.7, 0.215, c], 20, [0, 0, s * PI * 0.5]);
        for (let k = 0; k < 5; k++) e(0x2b211a, [s * 0.765, 0.215 + 0.12 * cos(k * 1.257), c + 0.12 * sin(k * 1.257)], [0.012, 0.024, 0.024], null, 7);
        o.e(0x201b17, [s * 0.68, 0.03, c], [0.1, 0.03, 0.21], null, 10); // goma derretida
        o.as(RUST, true);
      }
      // Cuencas de los faros con el aro.
      ring(0x9b9187, [s * 0.56, 0.59, -2.045], 0.095, 0.016, [0.1, 0, 0], 18);
      e(0x17130f, [s * 0.56, 0.59, -2.03], [0.09, 0.09, 0.03], null, 12);
      e(0x5a2018, [s * 0.62, 0.6, 2.03], [0.1, 0.055, 0.025], null, 10);
      // Espejo colgando.
      tube(0x3b332c, [[s * 0.76, 0.84, -0.66], [s * 0.86, 0.86, -0.67], [s * 0.88, 0.8, -0.66]], 0.01, 6, 5);
      e(0x2e2722, [s * 0.89, 0.76, -0.66], [0.02, 0.05, 0.075], [0.4, 0, s * 0.3], 9);
    }
    // Trompa, capó con nervios, tablero de techo y baúl: superficies continuas.
    loft(add, 0xffffff, [[-1.94, 0.3, 0.72], [-2.045, 0.46, 0.76], [-2.03, 0.62, 0.77], [-1.93, 0.735, 0.77], [-1.72, 0.795, 0.77], [-1.3, 0.835, 0.775], [-0.86, 0.862, 0.77]].map(([z, y, w], i) => ({ z, p: crown(w, y, i < 3 ? 0.05 : 0.1, i < 3 ? 0.01 : 0.055) })));
    loft(add, 0xffffff, [[1.3, 0.872, 0.77], [1.6, 0.865, 0.77], [1.86, 0.82, 0.77], [1.99, 0.7, 0.77], [2.045, 0.5, 0.76], [1.95, 0.3, 0.72]].map(([z, y, w], i) => ({ z, p: crown(w, y, i > 3 ? 0.05 : 0.1, i > 2 ? 0.01 : 0.04) })));
    // Techo vencido por el calor: se hunde en el medio.
    loft(add, 0xffffff, [-0.36, -0.2, 0.05, 0.3, 0.55, 0.78].map((z, i) => ({ z, p: crown(0.62, 1.315 - 0.012 * (i === 0 || i === 5 ? 2 : 0), 0.09, 0.035 - 0.1 * sin(((i + 0.3) / 5.6) * PI)) })));
    for (const x of [-0.3, 0.3]) tube(0xd8cfc4, [[x * 1.25, 0.8, -1.86], [x, 0.885, -1.35], [x * 0.9, 0.905, -0.9]], 0.014, 10, 5);
    // Parrilla y paragolpes doblados.
    e(0x14110f, [0, 0.58, -2.045], [0.42, 0.085, 0.03], null, 16);
    for (let i = 0; i < 4; i++) tube(0x857a6e, [[-0.38, 0.53 + i * 0.034, -2.068], [0, 0.53 + i * 0.034, -2.082], [0.38, 0.53 + i * 0.034, -2.068]], 0.006, 8, 4);
    o.as(STEEL);
    tube(0x6d665e, [[-0.86, 0.4, -1.86], [-0.74, 0.385, -2.08], [0, 0.35, -2.13], [0.72, 0.4, -2.09], [0.85, 0.42, -1.84]], 0.045, 22, 8);
    tube(0x6d665e, [[-0.86, 0.44, 1.86], [-0.74, 0.43, 2.07], [0, 0.43, 2.11], [0.74, 0.4, 2.08], [0.86, 0.38, 1.88]], 0.045, 22, 8);
    // Interior quemado: piso, tablero, volante sin forro y armazones de los asientos con resortes.
    o.as(RUST);
    o.soft(0x1c1815, [0, 0.27, 0.2], [1.46, 0.1, 2.3], null, 0.35, 12);
    o.soft(0x241d18, [0, 0.8, -0.74], [1.36, 0.2, 0.3], null, 0.5, 14, 0.06, 4);
    ring(0x3c332b, [-0.34, 0.86, -0.5], 0.16, 0.011, [-0.5, 0, 0], 20);
    for (const a of [0.5, 2.6, 4.7]) rod(0x3c332b, [-0.34, 0.86, -0.5], [-0.34 + 0.155 * cos(a), 0.86 + 0.135 * sin(a), -0.5 + 0.075 * sin(a)], 0.008, 0.008, 5);
    for (const [x, z] of [[-0.35, 0.1], [0.35, 0.16], [0, 0.98]]) {
      const w = z > 0.9 ? 0.6 : 0.24;
      tube(0x4b3a2d, [[x - w, 0.42, z], [x - w, 0.72, z + 0.12], [x - w * 0.8, 1.0, z + 0.2], [x + w * 0.8, 1.0, z + 0.2], [x + w, 0.72, z + 0.12], [x + w, 0.42, z]], 0.015, 22, 6);
      for (let i = 0; i < (z > 0.9 ? 7 : 4); i++) {
        const q = x - w * 0.8 + (1.6 * w * i) / (z > 0.9 ? 6 : 3);
        tube(0x57442f, Array.from({ length: 9 }, (_, k) => [q + 0.02 * cos(k * 2.2), 0.46 + k * 0.062, z + 0.02 + k * 0.02 + 0.02 * sin(k * 2.2)]), 0.005, 18, 4);
      }
      o.soft(0x2b231d, [x, 0.4, z - 0.16], [w * 2, 0.09, 0.42], null, 0.45, 10, 0.08, x + 2);
    }
    for (let i = 0; i < 6; i++) o.lump(0x1f1a16, [sin(i * 2.4) * 0.5, 0.33, cos(i * 1.7) * 0.7 + 0.2], [0.2, 0.09, 0.17], i);
  },
  // ---------- Muebles ----------
  mesa(o) {
    o.as(WOOD);
    for (let i = 0; i < 4; i++) o.b([oak, 0x93694a, 0x845c38, 0x8e6541][i], [0, 0.745, -0.3 + i * 0.2], [1.34, 0.045, 0.197], [0, (i % 2 ? 1 : -1) * 0.003, 0], 0.016);
    for (const s of [-1, 1]) {
      o.b(walnut, [0, 0.68, s * 0.33], [1.1, 0.08, 0.025]), o.b(walnut, [s * 0.56, 0.68, 0], [0.025, 0.08, 0.64]);
      for (const q of [-1, 1]) leg(o, walnut, s * 0.56, q * 0.33, 0.72, 0.034);
    }
    // Vajilla: jarra, dos platos, vaso y pan.
    o.as(CLAY);
    o.turn(0xe4dccb, [[0.05, 0], [0.085, 0.03], [0.09, 0.1], [0.06, 0.17], [0.045, 0.2], [0.06, 0.235], [0.052, 0.235], [0.038, 0.2]], [0.16, 0.768, -0.08], 16);
    o.ring(0xe4dccb, [0.245, 0.88, -0.08], 0.045, 0.01, [0, 0, 0], 12);
    for (const [x, z] of [[-0.35, -0.17], [0.38, 0.2]]) o.turn(0xdfe3e0, [[0, 0.006], [0.06, 0.006], [0.085, 0.012], [0.125, 0.026], [0.127, 0.03], [0.085, 0.018], [0, 0.012]], [x, 0.768, z], 20);
    o.turn(0x9fb6b4, [[0.026, 0], [0.034, 0.09], [0.03, 0.09], [0.023, 0.006]], [-0.12, 0.768, 0.18], 12);
    o.soft(0xb07a3e, [-0.33, 0.815, 0.16], [0.24, 0.085, 0.12], [0, 0.4, 0], 0.75, 12, 0.05, 3);
  },
  silla(o) {
    o.as(WOOD);
    for (const s of [-1, 1]) {
      leg(o, walnut, s * 0.17, -0.17, 0.45, 0.02);
      // Pata trasera y parante, arqueados en una sola pieza.
      o.tube(walnut, [[s * 0.17, 0, 0.2], [s * 0.175, 0.44, 0.17], [s * 0.18, 0.72, 0.2], [s * 0.165, 0.95, 0.26]], 0.018, 14, 7);
      o.rod(oak, [s * 0.17, 0.2, -0.16], [s * 0.17, 0.22, 0.18], 0.011, 0.011, 6);
    }
    o.rod(oak, [-0.17, 0.27, -0.17], [0.17, 0.27, -0.17], 0.011, 0.011, 6);
    for (const [y, z] of [[0.62, 0.187], [0.76, 0.21], [0.9, 0.243]]) o.tube(oak, [[-0.17, y, z], [0, y + 0.012, z + 0.03], [0.17, y, z]], 0.02, 10, 6);
    // Asiento de paja trenzada.
    o.as(CLOTH);
    o.soft(0xc7a565, [0, 0.462, 0], [0.42, 0.055, 0.4], null, 0.35, 14);
    for (let i = 0; i < 7; i++) o.rod(0xb18f50, [-0.17 + i * 0.057, 0.489, -0.17], [-0.17 + i * 0.057, 0.489, 0.17], 0.007, 0.007, 5);
  },
  volcada(o) {
    // Mesa pesada tirada de costado: la tapa hace de barricada (mira a -z) y las patas quedan al aire.
    o.as(WOOD);
    for (let i = 0; i < 4; i++) o.b([oak, 0x7c5636, 0x94694a, 0x80593a][i], [(i % 2 ? 1 : -1) * 0.006, 0.11 + i * 0.212, -0.09 + i * 0.006], [1.55, 0.206, 0.05], [0.028, 0, (i % 2 ? 1 : -1) * 0.004], 0.018);
    for (const s of [-1, 1]) {
      o.b(walnut, [s * 0.6, 0.43, -0.035], [0.07, 0.78, 0.045]);
      for (const y of [0.1, 0.76]) {
        o.rod(walnut, [s * 0.64, y, -0.02], [s * 0.66, y + 0.02, 0.52], 0.042, 0.028, 9);
        o.ring(oak, [s * 0.645, y + 0.004, 0.12], 0.038, 0.012, [0, 0, 0], 12);
      }
      o.rod(oak, [s * 0.655, 0.12, 0.34], [s * 0.655, 0.78, 0.34], 0.016, 0.016, 7);
    }
    o.as(PAINT);
    for (const [x, y] of [[-0.3, 0.52], [0.24, 0.31], [0.42, 0.66], [-0.5, 0.24]]) o.e(0x1d1712, [x, y, -0.119 + y * 0.028], [0.018, 0.018, 0.006], null, 8);
  },
  estante(o) {
    const q = seeded(77);
    o.as(WOOD);
    for (const s of [-1, 1]) o.b(walnut, [s * 0.62, 0.91, 0], [0.035, 1.82, 0.36], null, 0.01);
    o.b(0x4d3322, [0, 0.93, -0.165], [1.22, 1.72, 0.016]);
    for (const y of [0.09, 0.52, 0.95, 1.37]) o.b(oak, [0, y, 0.005], [1.215, 0.032, 0.35], null, 0.01);
    // Cornisa moldurada.
    o.rod(oak, [-0.66, 1.83, 0.14], [0.66, 1.83, 0.14], 0.035, 0.035, 8), o.b(oak, [0, 1.835, 0], [1.34, 0.035, 0.4], null, 0.016);
    // Frascos, ollas, libros y una canasta.
    let x = -0.54;
    while (x < 0.5) {
      const w = 0.028 + q() * 0.03,
        h = 0.2 + q() * 0.1;
      o.as(CLOTH).b([0x7d2f34, 0x2f4d63, 0x4d5b34, 0x8b6a35, 0x3a322c][(q() * 5) | 0], [x + w / 2, 0.968 + h / 2, 0.02 + q() * 0.02], [w - 0.003, h, 0.17 + q() * 0.04], [0, 0, q() > 0.85 ? 0.16 : 0], 0.006);
      x += w + (q() > 0.88 ? 0.09 : 0.001);
    }
    o.as(CLAY);
    for (let i = 0; i < 6; i++) {
      const r = 0.05 + q() * 0.03,
        h = 0.13 + q() * 0.1;
      o.turn([0xc9b48d, 0x9c5a36, 0x6d8a86, 0xe0d6bf][i % 4], [[r * 0.7, 0], [r, h * 0.2], [r, h * 0.62], [r * 0.6, h * 0.85], [r * 0.66, h], [r * 0.5, h]], [-0.48 + i * 0.19, 1.388, 0.01], 14);
      o.e(0x7a5a3a, [-0.48 + i * 0.19, 1.388 + h, 0.01], [r * 0.6, 0.014, r * 0.6], null, 10);
    }
    o.as(STEEL);
    for (const [a, r] of [[-0.36, 0.13], [-0.03, 0.1]]) {
      o.turn(0x4a4c4c, [[r * 0.85, 0], [r, 0.025], [r, r * 1.15], [r * 1.06, r * 1.2], [r * 0.94, r * 1.18], [r * 0.9, 0.03]], [a, 0.54, 0.02], 18);
      for (const s of [-1, 1]) o.ring(0x2f3030, [a + s * r * 1.08, 0.54 + r * 0.9, 0.02], 0.028, 0.007, [PI / 2, 0, 0], 10);
    }
    o.as(CLOTH);
    o.turn(0xb28d52, [[0.12, 0], [0.16, 0.1], [0.18, 0.2], [0.165, 0.2], [0.14, 0.02]], [0.35, 0.54, 0.02], 16);
    for (let i = 0; i < 4; i++) o.ring(0x967240, [0.35, 0.57 + i * 0.045, 0.02], 0.135 + i * 0.014, 0.009, [PI / 2, 0, 0], 18);
    for (const [a, c] of [[-0.3, 0xcdb387], [0.24, 0xb99c6f]]) o.soft(c, [a, 0.24, 0.02], [0.46, 0.27, 0.3], null, 0.6, 14, 0.06, a * 9);
  },
  aparador(o) {
    // Mueble de cocina: cajonera abajo, platos a la vista arriba.
    o.as(WOOD);
    o.b(pine, [0, 0.49, 0], [1.16, 0.78, 0.42], null, 0.02);
    o.b(oak, [0, 0.9, 0.01], [1.24, 0.045, 0.47], null, 0.02);
    for (const s of [-1, 1]) {
      for (const z of [-0.16, 0.16]) o.turn(walnut, [[0.02, 0], [0.04, 0.03], [0.03, 0.07], [0.045, 0.1]], [s * 0.5, 0, z], 10);
      // Puertas con panel y perilla.
      o.b(0xa37b50, [s * 0.28, 0.4, 0.213], [0.5, 0.52, 0.02], null, 0.01), o.b(0xbd9464, [s * 0.28, 0.4, 0.226], [0.36, 0.38, 0.014], null, 0.012);
      o.b(0xa37b50, [s * 0.28, 0.78, 0.213], [0.5, 0.15, 0.02], null, 0.01);
      o.as(STEEL), o.e(0xa98a4c, [s * 0.07, 0.46, 0.245], [0.018, 0.018, 0.018], null, 9);
      o.e(0xa98a4c, [s * 0.28, 0.78, 0.236], [0.018, 0.018, 0.018], null, 9);
      o.as(WOOD).b(pine, [s * 0.565, 1.38, -0.09], [0.03, 0.94, 0.22], null, 0.01);
    }
    o.b(0x8d6842, [0, 1.38, -0.19], [1.12, 0.94, 0.015]);
    for (const y of [1.24, 1.58]) o.b(pine, [0, y, -0.09], [1.11, 0.025, 0.2], null, 0.008);
    o.b(oak, [0, 1.85, -0.08], [1.22, 0.04, 0.27], null, 0.018), o.rod(oak, [-0.6, 1.82, 0.03], [0.6, 1.82, 0.03], 0.022, 0.022, 7);
    o.as(CLAY);
    for (let i = 0; i < 5; i++)
      for (const y of [1.255, 1.595]) o.turn(i % 2 ? 0xdfe3e0 : 0x7d9fb0, [[0, 0], [0.06, 0], [0.098, 0.018], [0.1, 0.024], [0.06, 0.01], [0, 0.008]], [-0.43 + i * 0.215, y + 0.1, -0.155], 18, [1.38, 0, 0]);
    for (let i = 0; i < 4; i++) o.turn([0xc9b48d, 0x9c5a36, 0xe0d6bf, 0x5f7f7a][i], [[0.04, 0], [0.058, 0.03], [0.058, 0.13], [0.035, 0.17], [0.045, 0.19], [0.03, 0.19]], [-0.42 + i * 0.17, 0.925, -0.06], 14);
    o.soft(0xb07a3e, [0.38, 0.965, 0.04], [0.26, 0.09, 0.13], [0, 0.3, 0], 0.75, 12, 0.05, 5);
  },
  cocina(o) {
    // Cocina a leña de hierro, con horno, tapas, caño y pava.
    o.as(STEEL);
    o.b(0x343634, [0, 0.47, 0], [0.92, 0.62, 0.56], null, 0.05, 3);
    o.b(0x4a4c4a, [0, 0.805, 0], [0.98, 0.05, 0.62], null, 0.022);
    for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) o.tube(0x2a2b2a, [[s * 0.36, 0.2, z], [s * 0.42, 0.1, z * 1.15], [s * 0.4, 0, z * 1.25]], 0.025, 8, 7);
    o.b(0x292b2a, [-0.2, 0.46, 0.285], [0.4, 0.4, 0.025], null, 0.03), o.b(0x292b2a, [0.27, 0.56, 0.285], [0.3, 0.22, 0.025], null, 0.03), o.b(0x292b2a, [0.27, 0.31, 0.285], [0.3, 0.14, 0.025], null, 0.03);
    o.as(GLOW);
    for (let i = 0; i < 4; i++) o.rod(0xff7a2a, [0.17 + i * 0.065, 0.51, 0.299], [0.17 + i * 0.065, 0.6, 0.299], 0.011, 0.011, 6);
    o.as(STEEL);
    o.rod(0xb99b5a, [-0.36, 0.62, 0.33], [-0.04, 0.62, 0.33], 0.013, 0.013, 8), o.rod(0xb99b5a, [-0.46, 0.76, 0.36], [0.46, 0.76, 0.36], 0.012, 0.012, 8);
    for (const x of [-0.46, 0.46]) o.rod(0xb99b5a, [x, 0.76, 0.3], [x, 0.76, 0.36], 0.012, 0.012, 6);
    for (const x of [-0.24, 0.2]) o.ring(0x232524, [x, 0.831, 0.08], 0.115, 0.007, [PI / 2, 0, 0], 22), o.ring(0x232524, [x, 0.832, 0.08], 0.06, 0.005, [PI / 2, 0, 0], 16);
    o.tube(0x3a3c3b, [[0.28, 0.82, -0.18], [0.28, 1.5, -0.18], [0.28, 2.1, -0.2], [0.28, 2.28, -0.34]], 0.062, 14, 12);
    for (const y of [1.2, 1.8]) o.ring(0x4d4f4e, [0.28, y, -0.185], 0.064, 0.01, [PI / 2, 0, 0], 16);
    // Pava y olla.
    o.turn(0x7d3a2c, [[0.075, 0], [0.105, 0.03], [0.1, 0.09], [0.055, 0.14], [0.03, 0.15], [0.014, 0.17], [0, 0.175]], [-0.24, 0.832, 0.08], 18);
    o.tube(0x7d3a2c, [[-0.15, 0.88, 0.08], [-0.1, 0.92, 0.08], [-0.085, 0.965, 0.08]], 0.013, 8, 6), o.tube(0x2b2b2a, [[-0.31, 0.95, 0.08], [-0.28, 1.05, 0.08], [-0.2, 1.05, 0.08], [-0.17, 0.95, 0.08]], 0.009, 12, 6);
    o.turn(0x55585a, [[0.1, 0], [0.12, 0.02], [0.12, 0.13], [0.126, 0.135], [0.11, 0.15], [0.02, 0.172], [0.018, 0.19], [0, 0.192]], [0.2, 0.832, 0.06], 18);
  },
  sillon(o) {
    // Sillón de dos cuerpos con almohadones; el respaldo mira a -z.
    o.as(CLOTH, false);
    const c = 0x77593c,
      d = 0x86663f;
    o.soft(c, [0, 0.25, 0], [1.56, 0.3, 0.76], null, 0.28, 18);
    o.soft(c, [0, 0.56, -0.29], [1.5, 0.62, 0.26], [-0.1, 0, 0], 0.36, 20);
    for (const s of [-1, 1]) {
      o.soft(c, [s * 0.72, 0.42, 0.03], [0.22, 0.42, 0.74], null, 0.42, 16);
      o.rod(c, [s * 0.72, 0.62, -0.28], [s * 0.72, 0.6, 0.38], 0.1, 0.105, 14);
      o.e(d, [s * 0.72, 0.6, 0.385], [0.095, 0.095, 0.02], null, 12);
      o.soft(d, [s * 0.31, 0.46, 0.05], [0.6, 0.19, 0.62], null, 0.45, 18), o.soft(d, [s * 0.31, 0.69, -0.16], [0.58, 0.44, 0.2], [-0.2, 0, 0], 0.5, 18);
      for (const z of [-0.28, 0.28]) o.as(WOOD).turn(walnut, [[0.018, 0], [0.032, 0.05], [0.026, 0.1]], [s * 0.66, 0, z], 9), o.as(CLOTH);
    }
    o.soft(0xa8432f, [-0.46, 0.68, 0.02], [0.4, 0.4, 0.15], [-0.35, 0.4, 0.2], 0.62, 16);
    // Manta caída sobre el respaldo.
    loft(o.add, 0x4f6b6a, [[-0.47, 0.42], [-0.45, 0.66], [-0.39, 0.86], [-0.27, 0.9], [-0.16, 0.84], [-0.07, 0.7]].map(([z, y], i) => ({ z, p: Array.from({ length: 9 }, (_, j) => [0.18 + j * 0.055, y + 0.012 * sin(j * 1.9 + i), 0.012 * cos(j * 2.3 + i)]) })));
  },
  cama(o) {
    // A lo largo de x; la cabecera en -x.
    o.as(WOOD);
    for (const [x, h] of [[-0.97, 1.02], [0.97, 0.66]]) {
      for (const z of [-0.45, 0.45]) o.turn(walnut, [[0.024, 0], [0.034, 0.05], [0.028, 0.2], [0.034, h - 0.12], [0.022, h - 0.06], [0.04, h - 0.02], [0.03, h + 0.03], [0, h + 0.05]], [x, 0, z], 10);
      o.b(walnut, [x, h * 0.62, 0], [0.03, h * 0.42, 0.88], null, 0.012), o.tube(oak, [[x, h * 0.84, -0.45], [x, h * 0.96, 0], [x, h * 0.84, 0.45]], 0.026, 12, 7);
    }
    for (const s of [-1, 1]) o.b(oak, [0, 0.25, s * 0.45], [1.9, 0.14, 0.03], null, 0.01);
    o.as(CLOTH);
    o.soft(linen, [0, 0.41, 0], [1.88, 0.24, 0.88], null, 0.26, 20);
    o.soft(0xeee7d6, [-0.7, 0.56, 0.02], [0.36, 0.15, 0.62], [0, 0.06, 0.12], 0.55, 16, 0.03, 2);
    o.as(CLOTH, true);
    // Frazada con arrugas, doblada arriba y cayendo a los costados.
    const row = (x, lift) => ({ z: x, p: Array.from({ length: 21 }, (_, j) => {
      const u = -1 + j / 10,
        a = abs(u);
      return [sign(u) * min(0.475, 0.475 * a * 1.55), (a < 0.62 ? 0.548 : 0.548 - (a - 0.62) * 0.75) + lift + 0.012 * sin(j * 1.7 + x * 9) * (a < 0.7 ? 1 : 0.4), 0.014 * sin(j * 2.1 + x * 4)];
    }) });
    const G = [];
    loft((g) => G.push(g), 0, [-0.42, -0.2, 0.05, 0.3, 0.55, 0.8, 0.95].map((x, i) => row(x, i ? 0 : 0.02)));
    o.add(G[0].rotateY(PI / 2), 0xffffff);
    o.as(CLOTH);
    o.rod(0xe6ddc8, [-0.42, 0.56, -0.44], [-0.42, 0.56, 0.44], 0.03, 0.03, 8);
  },
  catre(o) {
    // Catre de madera y soga con colchoneta y manta.
    o.as(WOOD);
    for (const s of [-1, 1]) {
      for (const z of [-0.4, 0.4]) o.turn(walnut, [[0.03, 0], [0.038, 0.06], [0.026, 0.2], [0.038, 0.32], [0.03, 0.4]], [s * 0.88, 0, z], 9);
      o.rod(oak, [-0.95, 0.33, s * 0.4], [0.95, 0.33, s * 0.4], 0.028, 0.028, 8), o.rod(oak, [s * 0.88, 0.33, -0.42], [s * 0.88, 0.33, 0.42], 0.026, 0.026, 8);
    }
    o.as(CLOTH);
    for (let i = 0; i < 9; i++) o.rod(0xb79a63, [-0.8 + i * 0.2, 0.335, -0.4], [-0.72 + i * 0.18, 0.335, 0.4], 0.008, 0.008, 5);
    o.soft(linen, [0, 0.4, 0], [1.76, 0.13, 0.78], null, 0.3, 18, 0.015, 3);
    o.soft(0xa8432f, [-0.7, 0.49, 0], [0.24, 0.16, 0.62], null, 0.7, 14);
    o.as(CLOTH, true).soft(0xffffff, [0.5, 0.47, 0], [0.72, 0.07, 0.84], [0, 0.05, 0], 0.32, 16, 0.02, 7);
    o.soft(0xe8e0d0, [0.2, 0.5, 0.02], [0.2, 0.07, 0.82], [0, 0.05, 0], 0.5, 14, 0.02, 8);
  },
  ropero(o) {
    o.as(WOOD);
    o.b(walnut, [0, 1.02, 0], [1.18, 1.86, 0.52], null, 0.03);
    o.b(oak, [0, 0.08, 0.01], [1.24, 0.1, 0.57], null, 0.03);
    // Cornisa curva.
    o.b(oak, [0, 1.96, 0.01], [1.28, 0.05, 0.6], null, 0.024);
    plate((g, c) => o.add(g.rotateY(PI / 2), c), oak, 0, 0.05, (p) => (p.moveTo(-0.6, 1.97), p.quadraticCurveTo(0, 2.2, 0.6, 1.97), p.lineTo(-0.6, 1.97)), 0.012);
    for (const s of [-1, 1]) {
      o.b(0x70492f, [s * 0.285, 1.05, 0.265], [0.55, 1.66, 0.022], null, 0.01);
      for (const [y, h] of [[1.42, 0.72], [0.6, 0.6]]) o.b(0x82593a, [s * 0.285, y, 0.28], [0.38, h, 0.018], null, 0.016), o.b(0x6a452c, [s * 0.285, y, 0.29], [0.28, h - 0.1, 0.014], null, 0.014);
      o.as(STEEL).tube(0xa98a4c, [[s * 0.05, 1.1, 0.285], [s * 0.05, 1.07, 0.31], [s * 0.05, 0.98, 0.31], [s * 0.05, 0.95, 0.285]], 0.008, 10, 6), o.as(WOOD);
    }
    o.as(CLOTH).soft(0x7a5a3a, [-0.2, 2.07, -0.08], [0.55, 0.2, 0.34], null, 0.4, 14);
  },
  alfombra(o) {
    // Tejido con bordes, rombos y flecos; apenas ondulada para que no parezca un cartón.
    const W = 2.1,
      D = 1.35,
      nx = 42,
      nz = 27,
      pos = [],
      col = [],
      surf = [],
      idx = [],
      a = new T.Color();
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / nz,
          x = (u - 0.5) * W,
          z = (v - 0.5) * D,
          e = min(u * W, (1 - u) * W, v * D, (1 - v) * D);
        const di = abs(((x * 2.6 + 50.5) % 1) - 0.5) + abs(((z * 2.6 + 50.5) % 1) - 0.5);
        a.set(e < 0.05 ? 0x5d4a3a : e < 0.12 ? 0xf2e2c0 : e < 0.17 ? 0x4a3a32 : di < 0.18 ? 0xf4e4c4 : di < 0.33 ? 0x6b5648 : 0xffffff);
        pos.push(x, e < 0.01 ? 0 : 0.012 + 0.004 * sin(x * 5 + z * 3), z), col.push(a.r, a.g, a.b), surf.push(1, 0, 0, CLOTH + 10);
        if (i < nx && j < nz) {
          const k = j * (nx + 1) + i;
          idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    o.as(CLOTH, true).add(g, 0xffffff);
    g.attributes.color.set(col);
    o.as(CLOTH);
    for (const s of [-1, 1]) for (let i = 0; i < 26; i++) o.rod(0xdccba4, [s * W * 0.5, 0.008, -D / 2 + 0.03 + (i * (D - 0.06)) / 25], [s * (W * 0.5 + 0.08), 0.005, -D / 2 + 0.03 + (i * (D - 0.06)) / 25 + 0.012 * sin(i * 3)], 0.006, 0.004, 4);
  },
  ratona(o) {
    o.as(WOOD);
    o.turn(oak, [[0, 0.25], [0.4, 0.25], [0.44, 0.265], [0.44, 0.285], [0.42, 0.295], [0, 0.295]], [0, 0, 0], 28);
    for (let i = 0; i < 3; i++) o.tube(walnut, [[0.12 * cos(i * 2.09), 0.25, 0.12 * sin(i * 2.09)], [0.2 * cos(i * 2.09), 0.13, 0.2 * sin(i * 2.09)], [0.34 * cos(i * 2.09), 0, 0.34 * sin(i * 2.09)]], 0.024, 10, 7);
    o.as(STEEL);
    o.turn(0xb08d4a, [[0, 0], [0.24, 0], [0.265, 0.018], [0.25, 0.014], [0, 0.008]], [0.03, 0.296, 0], 24);
    o.turn(0xc7c3b6, [[0.045, 0], [0.075, 0.04], [0.06, 0.1], [0.03, 0.13], [0.008, 0.16], [0, 0.165]], [0.05, 0.306, 0.02], 16);
    o.tube(0xc7c3b6, [[0.115, 0.35, 0.02], [0.16, 0.37, 0.02], [0.18, 0.42, 0.02]], 0.01, 8, 6), o.ring(0xc7c3b6, [-0.03, 0.375, 0.02], 0.035, 0.007, [0, 0, 0], 12);
    o.as(CLAY);
    for (const [x, z] of [[-0.12, 0.1], [0.07, -0.14], [-0.13, -0.08]]) o.turn(0x8fae9a, [[0.016, 0], [0.024, 0.045], [0.03, 0.055], [0.022, 0.05]], [x, 0.306, z], 10);
  },
  almohadon: (o) => (o.as(CLOTH, true), o.soft(0xffffff, [0, 0.085, 0], [0.5, 0.17, 0.5], null, 0.58, 16, 0.02, 2), o.as(CLOTH), o.ring(0xd8c08a, [0, 0.085, 0], 0.255, 0.008, [PI / 2, 0, PI / 4], 4), o.e(0xd8c08a, [0, 0.166, 0], [0.02, 0.012, 0.02], null, 8)),
  horno(o) {
    // Horno de barro: cúpula con boca, tapa de hierro al lado y brasas.
    o.as(CLAY);
    o.turn(0xa77a55, [[0.5, 0], [0.52, 0.08], [0.5, 0.34], [0.46, 0.4]], [0, 0, 0], 24);
    o.turn(0xc08c62, [[0.47, 0.38], [0.46, 0.55], [0.38, 0.76], [0.24, 0.9], [0.1, 0.96], [0.075, 1.02], [0.05, 1.02], [0.05, 0.94]], [0, 0, 0], 24);
    o.ring(0x8f6343, [0, 0.42, 0.43], 0.17, 0.045, [-0.12, 0, 0], 18, PI);
    o.e(0x120c08, [0, 0.45, 0.445], [0.155, 0.15, 0.05], null, 14);
    o.as(GLOW).e(0xd8501c, [0, 0.41, 0.485], [0.1, 0.022, 0.02], null, 8);
    o.as(CLAY);
    for (let i = 0; i < 9; i++) o.lump(0x9a8a74, [0.5 * cos(i * 0.7 + 0.3), 0.05, 0.5 * sin(i * 0.7 + 0.3)], [0.2, 0.17, 0.18], i);
  },
  bolsas(o) {
    // Dos bolsas paradas y una acostada, con la boca atada.
    o.as(CLOTH);
    for (const [x, z, h, c, a] of [[-0.2, -0.05, 0.62, 0xb59863, 0.1], [0.24, 0.02, 0.56, 0x9c7d4e, -0.16]]) {
      o.soft(c, [x, h * 0.46, z], [0.42, h * 0.95, 0.38], [0, a * 3, a], 0.62, 16, 0.05, x * 7);
      o.turn(c, [[0.15, -0.03], [0.055, 0.02], [0.13, 0.07], [0.07, 0.055], [0, 0.04]], [x - a * 0.5, h * 0.88, z], 9, [0, 0.4, a]);
      o.ring(0x6d5535, [x - a * 0.52, h * 0.88 + 0.02, z], 0.058, 0.009, [PI / 2, 0, 0], 12);
    }
    o.soft(0xbda26c, [0.03, 0.14, 0.31], [0.66, 0.26, 0.36], [0, 0.25, 0], 0.6, 16, 0.06, 5);
  },
  tinaja(o) {
    o.as(CLAY, true);
    o.turn(0xffffff, [[0.12, 0], [0.17, 0.05], [0.26, 0.24], [0.27, 0.38], [0.2, 0.55], [0.12, 0.63], [0.11, 0.67], [0.155, 0.72], [0.14, 0.72], [0.095, 0.66], [0.1, 0.6]], [0, 0, 0], 22);
    for (const y of [0.45, 0.485]) o.ring(0xd9b49a, [0, y, 0], y < 0.47 ? 0.247 : 0.232, 0.009, [PI / 2, 0, 0], 24);
    for (const s of [-1, 1]) o.tube(0xffffff, [[s * 0.12, 0.66, 0], [s * 0.21, 0.66, 0], [s * 0.235, 0.58, 0], [s * 0.2, 0.52, 0]], 0.018, 10, 7);
  },
  cuadro(o) {
    // Marco dorado con un paisaje modelado en capas.
    o.as(STEEL);
    for (const s of [-1, 1]) o.rod(0xa8843f, [-0.36, s * 0.24, 0.02], [0.36, s * 0.24, 0.02], 0.022, 0.022, 8), o.rod(0xa8843f, [s * 0.35, -0.25, 0.02], [s * 0.35, 0.25, 0.02], 0.022, 0.022, 8);
    o.as(CLOTH);
    o.b(0x9db8c4, [0, 0, 0.008], [0.68, 0.46, 0.012]);
    o.e(0xf0dca0, [0.15, 0.11, 0.015], [0.04, 0.04, 0.003], null, 12), o.soft(0x7f94a0, [-0.13, -0.02, 0.015], [0.4, 0.24, 0.006], null, 1, 12), o.soft(0x8aa05e, [0.1, -0.11, 0.018], [0.44, 0.18, 0.006], null, 0.8, 12), o.soft(0x6d8442, [-0.08, -0.17, 0.021], [0.5, 0.11, 0.006], null, 0.5, 12);
    o.soft(0xd9c5a0, [0.14, -0.05, 0.025], [0.09, 0.06, 0.006], null, 0.3, 8), o.soft(0xa84f34, [0.14, -0.012, 0.026], [0.11, 0.03, 0.006], null, 0.6, 8);
  },
  tapiz(o) {
    o.as(WOOD).rod(walnut, [-0.52, 1.25, 0.03], [0.52, 1.25, 0.03], 0.016, 0.016, 8);
    const rows = Array.from({ length: 15 }, (_, i) => ({ z: 0, p: Array.from({ length: 13 }, (_, j) => [-0.46 + j * 0.0767, 1.25 - i * 0.082, 0.024 + 0.012 * sin(j * 1.05) * (i / 14)]) }));
    o.as(CLOTH, true);
    const G = [];
    loft((g) => G.push(g), 0, rows);
    o.add(G[0], 0xffffff);
    const c = G[0].attributes.color;
    const a = new T.Color();
    for (let i = 0; i < 15; i++)
      for (let j = 0; j < 13; j++) {
        const m = abs(j - 6),
          d = (m + abs((i % 7) - 3)) % 7;
        a.set(m === 6 || i === 0 || i === 14 ? 0x4a3a32 : m === 5 ? 0xf0dcb4 : d < 2 ? 0xf0dcb4 : d === 3 ? 0x5a4638 : 0xffffff);
        c.setXYZ(i * 13 + j, a.r, a.g, a.b);
      }
    o.as(CLOTH);
    for (let j = 0; j < 16; j++) o.rod(0xd9c69c, [-0.45 + j * 0.06, 0.105, 0.028], [-0.45 + j * 0.06, 0.02, 0.03], 0.006, 0.004, 4);
  },
  lampara(o) {
    // Farol colgante: el origen es el techo.
    o.as(STEEL);
    o.rod(iron, [0, 0, 0], [0, -0.42, 0], 0.006, 0.006, 5), o.turn(iron, [[0.05, 0], [0.04, -0.03], [0.008, -0.045]], [0, 0, 0], 12);
    o.turn(0x4c5a52, [[0.012, -0.4], [0.05, -0.43], [0.17, -0.52], [0.18, -0.535], [0.16, -0.525], [0.04, -0.45]], [0, 0, 0], 20);
    o.as(GLOW).e(0xffd890, [0, -0.55, 0], [0.045, 0.06, 0.045], null, 12);
  },
  balde(o) {
    o.as(STEEL);
    o.turn(0x8a9294, [[0, 0.01], [0.115, 0.01], [0.12, 0], [0.155, 0.27], [0.163, 0.28], [0.15, 0.275], [0.112, 0.02]], [0, 0, 0], 20);
    for (const y of [0.09, 0.19]) o.ring(0x767e80, [0, y, 0], 0.12 + y * 0.125, 0.005, [PI / 2, 0, 0], 20);
    o.tube(0x5d6466, [[-0.155, 0.255, 0], [-0.13, 0.32, 0.09], [0, 0.345, 0.14], [0.13, 0.32, 0.09], [0.155, 0.255, 0]], 0.006, 14, 5);
  },
  // ---------- Afuera ----------
  maceta(o) {
    o.as(CLAY).turn(clay, [[0.11, 0], [0.13, 0.01], [0.175, 0.24], [0.2, 0.25], [0.2, 0.3], [0.17, 0.3], [0.155, 0.25]], [0, 0, 0], 18);
    o.as(PAINT).e(0x3b2c1e, [0, 0.25, 0], [0.16, 0.025, 0.16], null, 12);
    flowerbed(o, 0.3, 0.28, 0.28, 5, 9);
    o.as(LEAF);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        r = 0.07 + 0.1 * ((i * 7) % 10) * 0.1;
      o.e([0x55702f, 0x6b8a3a, 0x7d9a44][i % 3], [r * cos(a), 0.36 + 0.13 * ((i * 3) % 7) / 7, r * sin(a)], [0.075, 0.012, 0.03], [0, -a, 0.75], 6);
    }
  },
  cantero(o) {
    o.as(WOOD);
    for (const s of [-1, 1]) o.b([0x7b4a31, 0x84533a][s > 0 ? 1 : 0], [0, 0.1, s * 0.1], [1.02, 0.17, 0.024], [s * 0.12, 0, 0], 0.01), o.b(0x6d4029, [s * 0.5, 0.1, 0], [0.024, 0.17, 0.2], null, 0.01);
    o.as(PAINT).soft(0x3b2c1e, [0, 0.12, 0], [0.98, 0.1, 0.2], null, 0.4, 12);
    flowerbed(o, 0.18, 0.9, 0.17, 11, 13);
    o.as(LEAF);
    for (let i = 0; i < 14; i++) o.e([0x5f7d35, 0x4c6a2c][i % 2], [-0.46 + i * 0.07, 0.09 - 0.05 * (i % 3), 0.125 + 0.01 * (i % 2)], [0.035, 0.05, 0.012], [0.3, 0, (i % 2) * 0.6 - 0.3], 6);
  },
  barril(o) {
    o.as(WOOD);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * tau,
        prof = [[0.235, 0], [0.275, 0.2], [0.29, 0.42], [0.275, 0.64], [0.235, 0.84]];
      o.tube([0x7a5534, 0x86603c, 0x70492c][i % 3], prof.map(([r, y]) => [r * cos(a), y, r * sin(a)]), 0.056, 8, 5);
    }
    o.as(STEEL);
    for (const [y, r] of [[0.1, 0.308], [0.3, 0.338], [0.55, 0.34], [0.75, 0.306]]) o.turn(0x4a4745, [[r, -0.02], [r + 0.006, 0], [r, 0.02]], [0, y, 0], 24);
    o.as(STEEL).turn(0x4f6b70, [[0, 0.76], [0.23, 0.76]], [0, 0, 0], 20);
  },
  lena(o) {
    const q = seeded(33);
    o.as(WOOD);
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 8 - (r % 2); i++) {
        const x = -0.72 + i * 0.205 + (r % 2) * 0.1,
          y = 0.1 + r * 0.17,
          k = 0.082 + q() * 0.018;
        o.rod([0x7a6248, 0x6b5239, 0x87705a][(q() * 3) | 0], [x, y, -0.2], [x + (q() - 0.5) * 0.03, y, 0.2 + q() * 0.04], k, k * 0.95, 9);
        o.e(0xd2ab74, [x, y, 0.205], [k * 0.9, k * 0.9, 0.012 + q() * 0.03], null, 10);
      }
    for (const s of [-1, 1]) o.rod(walnut, [s * 0.87, 0, 0], [s * 0.9, 0.86, 0], 0.035, 0.03, 8);
  },
  bici(o) {
    // Apoyada contra la pared (que queda en +z).
    const tilt = 0.17,
      T3 = (x, y, z = 0) => [x, y * cos(tilt), y * sin(tilt) + z - 0.05];
    for (const s of [-0.52, 0.52]) {
      o.as(PAINT).add(new T.TorusGeometry(0.325, 0.017, 7, 30), 0x1e1f1f, T3(s, 0.34), [tilt, 0, 0]);
      o.as(STEEL).add(new T.TorusGeometry(0.303, 0.009, 5, 30), 0xa8acac, T3(s, 0.34), [tilt, 0, 0]);
      for (let i = 0; i < 12; i++) o.rod(0xb5b8b8, T3(s, 0.34), T3(s + 0.3 * cos(i * 0.524), 0.34 + 0.3 * sin(i * 0.524)), 0.002, 0.002, 3);
      o.rod(0x6d7070, T3(s, 0.34, -0.04), T3(s, 0.34, 0.04), 0.018, 0.018, 8);
    }
    o.as(PAINT, true);
    for (const [a, b, r] of [[[-0.1, 0.3], [-0.2, 0.74], 0.016], [[-0.1, 0.3], [0.37, 0.72], 0.019], [[-0.19, 0.7], [0.35, 0.76], 0.017], [[-0.52, 0.34], [-0.1, 0.3], 0.011], [[-0.52, 0.34], [-0.19, 0.7], 0.01]]) o.rod(0xffffff, T3(...a), T3(...b), r, r, 8);
    o.tube(0xffffff, [T3(0.34, 0.82), T3(0.4, 0.62), T3(0.46, 0.45), T3(0.52, 0.34)], 0.014, 10, 7);
    o.as(STEEL).tube(0xb5b8b8, [T3(0.24, 0.93, -0.24), T3(0.33, 0.95, -0.12), T3(0.34, 0.9), T3(0.33, 0.95, 0.12), T3(0.24, 0.93, 0.24)], 0.011, 18, 7);
    o.ring(0x8b8e8e, T3(-0.1, 0.3, -0.04), 0.09, 0.008, [tilt, 0, 0], 20), o.rod(0x8b8e8e, T3(-0.1, 0.3, -0.06), T3(-0.05, 0.16, -0.06), 0.009, 0.009, 6);
    o.as(CLOTH).soft(0x3a2a20, T3(-0.22, 0.8), [0.27, 0.07, 0.15], null, 0.7, 12);
    for (const s of [-1, 1]) o.rod(0x2a2523, T3(0.24, 0.93, s * 0.24), T3(0.15, 0.92, s * 0.25), 0.016, 0.016, 8);
  },
  tendedero(o) {
    o.as(WOOD);
    for (const s of [-1, 1]) o.rod(0x6b5239, [s * 1.75, 0, 0], [s * 1.8, 2.05, 0], 0.045, 0.035, 8), o.rod(0x6b5239, [s * 1.78, 1.92, -0.28], [s * 1.78, 1.92, 0.28], 0.025, 0.025, 7);
    o.as(CLOTH);
    for (const z of [-0.24, 0.24]) o.tube(0xd6d0c0, [[-1.78, 1.94, z], [-0.9, 1.86, z], [0, 1.83, z], [0.9, 1.86, z], [1.78, 1.94, z]], 0.005, 20, 4);
    // Ropa: sábana, camisas y un pantalón, con pliegues.
    const hang = (x, w, h, c, z, seed) => loft(o.add, c, Array.from({ length: 8 }, (_, i) => ({ z, p: Array.from({ length: 13 }, (_, j) => [x + (j / 12 - 0.5) * w, 1.85 - (i / 7) * h, 0.045 * sin(j * 1.25 + seed) * (0.2 + i / 7) + 0.02 * sin(i * 1.4 + seed)]) })));
    hang(-0.95, 1.2, 1.25, 0xe9e4d6, -0.24, 1), hang(0.45, 0.95, 1.05, 0x8fa9b5, -0.24, 4);
    for (const [x, c] of [[-1.2, 0xa8432f], [-0.1, 0xe6dcc2]]) {
      hang(x, 0.5, 0.68, c, 0.24, x * 5);
      for (const s of [-1, 1]) o.soft(c, [x + s * 0.31, 1.62, 0.24], [0.15, 0.42, 0.06], [0, 0, s * 0.28], 0.7, 10);
    }
    for (const s of [-1, 1]) o.soft(0x3f5a78, [1.0 + s * 0.11, 1.42, 0.24], [0.2, 0.82, 0.07], [0, 0, s * 0.03], 0.55, 12, 0.03, s);
  },
  tambor(o) {
    // Tambor de 200 litros abollado.
    o.as(RUST, true);
    o.turn(0xffffff, [[0, 0.02], [0.27, 0.02], [0.288, 0], [0.292, 0.012], [0.28, 0.03], [0.281, 0.27], [0.295, 0.29], [0.281, 0.31], [0.279, 0.56], [0.295, 0.585], [0.281, 0.61], [0.28, 0.85], [0.292, 0.868], [0.288, 0.88], [0.27, 0.858], [0, 0.856]], [0, 0, 0], 26);
    o.as(STEEL).turn(0x55565a, [[0, 0.02], [0.03, 0.02], [0.036, 0]], [0.16, 0.856, 0.05], 10), o.turn(0x55565a, [[0, 0.016], [0.018, 0.016], [0.022, 0]], [-0.18, 0.856, -0.06], 9);
  },
  cajon(o) {
    // Cajón de municiones de 1×1×1: tablas, refuerzos en los cantos, manijas de soga y herrajes.
    o.as(PAINT);
    const g = [0x5f6b42, 0x667247, 0x586340];
    o.as(WOOD);
    for (let i = 0; i < 4; i++) {
      const y = 0.125 + i * 0.245;
      for (const s of [-1, 1]) o.b(g[(i + 1) % 3], [0, y, s * 0.465], [0.95, 0.237, 0.04], null, 0.012), o.b(g[i % 3], [s * 0.465, y, 0], [0.04, 0.237, 0.92], null, 0.012);
    }
    for (let i = 0; i < 4; i++) o.b(g[i % 3], [0, 0.972, -0.366 + i * 0.244], [0.98, 0.04, 0.236], null, 0.012);
    for (const s of [-1, 1]) for (const q of [-1, 1]) o.b(0x4c5638, [s * 0.36, 0.49, q * 0.492], [0.09, 0.96, 0.03], null, 0.01), o.b(0x4c5638, [q * 0.492, 0.49, s * 0.34], [0.03, 0.96, 0.09], null, 0.01);
    o.b(0x2c2f22, [0, 0.02, 0], [0.88, 0.04, 0.88]);
    o.as(STEEL);
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) for (const y of [0.03, 0.965]) o.b(0x3b3e3a, [s * 0.462, y, q * 0.468], [0.078, 0.06, 0.078], null, 0.008);
      o.b(0x3b3e3a, [s * 0.2, 0.86, 0.5], [0.05, 0.14, 0.02], null, 0.008), o.ring(0x55585a, [s * 0.2, 0.83, 0.515], 0.026, 0.006, [0, 0, 0], 10);
    }
    o.as(CLOTH);
    for (const s of [-1, 1]) o.tube(0xb79a63, [[s * 0.515, 0.66, -0.2], [s * 0.56, 0.55, -0.12], [s * 0.57, 0.52, 0], [s * 0.56, 0.55, 0.12], [s * 0.515, 0.66, 0.2]], 0.017, 12, 6);
    // Marca pintada.
    o.as(PAINT);
    for (const s of [-1, 1]) o.b(0xd8c98a, [0, 0.5, s * 0.4865], [0.3, 0.07, 0.004]), o.b(0xd8c98a, [0, 0.4, s * 0.4865], [0.2, 0.03, 0.004]);
  },
  saco(o) {
    // Dos bolsas de arena a lo ancho: una fila de la trinchera.
    o.as(CLOTH);
    for (const s of [-1, 1]) {
      o.soft([0xa68c5c, 0xb29868][s > 0 ? 1 : 0], [0, 0.095, s * 0.17], [0.66, 0.21, 0.35], [0, 0, s * 0.02], 0.55, 10, 0.045, s * 3);
      o.rod(0x8f7c58, [-0.29, 0.1, s * 0.32], [0.29, 0.1, s * 0.32], 0.007, 0.007, 4);
    }
  },
  farol(o) {
    o.as(STEEL);
    o.turn(0x2f3431, [[0.17, 0], [0.18, 0.05], [0.12, 0.12], [0.1, 0.3], [0.07, 0.36], [0.052, 0.5], [0.048, 1.5], [0.066, 1.53], [0.048, 1.56], [0.036, 3.05], [0.08, 3.1], [0.05, 3.16]], [0, 0, 0], 16);
    for (const s of [-1, 1]) o.tube(0x2f3431, [[0, 2.85, 0], [s * 0.16, 2.92, 0], [s * 0.2, 3.03, 0], [s * 0.13, 3.06, 0]], 0.012, 12, 6);
    for (let i = 0; i < 6; i++) o.rod(0x2f3431, [0.09 * cos(i * 1.047), 3.16, 0.09 * sin(i * 1.047)], [0.155 * cos(i * 1.047), 3.56, 0.155 * sin(i * 1.047)], 0.009, 0.009, 5);
    o.turn(0x2f3431, [[0.18, 3.55], [0.19, 3.57], [0.1, 3.68], [0.05, 3.72], [0.04, 3.78], [0, 3.86]], [0, 0, 0], 18);
    o.as(GLOW).turn(0xffe2a0, [[0.08, 3.17], [0.145, 3.55]], [0, 0, 0], 12);
  },
  banco(o) {
    o.as(WOOD);
    for (let i = 0; i < 3; i++) o.b([oak, 0x7f5a3a, 0x94694a][i], [0, 0.435, -0.165 + i * 0.165], [1.8, 0.042, 0.15], null, 0.018);
    o.as(STEEL);
    for (const s of [-1, 1]) o.tube(iron, [[s * 0.68, 0, -0.24], [s * 0.68, 0.2, -0.13], [s * 0.68, 0.4, -0.2], [s * 0.68, 0.41, 0.2], [s * 0.68, 0.2, 0.13], [s * 0.68, 0, 0.24]], 0.021, 24, 7);
  },
  aljibe(o) {
    const q = seeded(9);
    o.as(CLAY);
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 15; i++) {
        const a = ((i + (r % 2) * 0.5) / 15) * tau;
        o.b([0x9a8f78, 0x857b67, 0xa89d85, 0x786f5d][(q() * 4) | 0], [0.9 * cos(a), 0.115 + r * 0.215, 0.9 * sin(a)], [0.28 + q() * 0.03, 0.208, 0.365], [0, -a, 0].map((v, k) => (k === 1 ? -a + PI / 2 : v)), 0.045);
      }
    for (let i = 0; i < 14; i++) o.b([0xada38c, 0x9d937c][i % 2], [0.9 * cos((i / 14) * tau), 0.9, 0.9 * sin((i / 14) * tau)], [0.4, 0.075, 0.44], [0, -(i / 14) * tau + PI / 2, 0], 0.03);
    o.as(STEEL).turn(0x243a3e, [[0, 0.34], [0.74, 0.34]], [0, 0, 0], 24);
    o.as(WOOD);
    for (const s of [-1, 1]) o.rod(0x6a4f35, [s * 0.92, 0.9, 0], [s * 0.9, 2.45, 0], 0.062, 0.055, 9), o.rod(0x6a4f35, [s * 0.9, 1.75, 0], [s * 0.9, 2.35, 0.55], 0.03, 0.03, 7), o.rod(0x6a4f35, [s * 0.9, 1.75, 0], [s * 0.9, 2.35, -0.55], 0.03, 0.03, 7);
    o.rod(0x7a5a3a, [-0.98, 1.78, 0], [0.98, 1.78, 0], 0.07, 0.07, 12), o.rod(0x5a422c, [-1.25, 2.86, 0], [1.25, 2.86, 0], 0.05, 0.05, 8);
    o.as(CLOTH);
    for (let i = 0; i < 6; i++) o.ring(0xb79a63, [-0.15 + i * 0.05, 1.78, 0], 0.082, 0.014, [0, PI / 2, 0], 14);
    o.rod(0xb79a63, [0.1, 1.72, 0.07], [0.1, 1.3, 0.07], 0.011, 0.011, 6);
    o.as(WOOD).turn(0x7a5534, [[0.1, 0], [0.13, 0.22], [0.12, 0.22], [0.09, 0.02]], [0.1, 1.06, 0.07], 14);
    o.as(STEEL).tube(iron, [[0.98, 1.78, 0], [1.1, 1.78, 0], [1.12, 1.62, 0.1], [1.24, 1.6, 0.11]], 0.014, 14, 6);
    // Tejas curvas a dos aguas.
    o.as(CLAY);
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 3; j++) {
          const x = -1.2 + i * 0.24,
            t = j * 0.31;
          o.add(new T.CylinderGeometry(0.115, 0.13, 0.36, 8, 1, true, 0, PI), [0xb5573a, 0xa34a30, 0xc26a45][(i * 3 + j * 5) % 3], [x, 2.83 - t * 0.62 - 0.08, s * (0.12 + t * 0.8)], new T.Quaternion().setFromEuler(new T.Euler(s * 0.91, 0, 0)).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, s > 0 ? -PI / 2 : PI / 2, 0))));
        }
  },
  fuente(o) {
    o.as(CLAY);
    const s = 0xd9c6a5;
    o.turn(s, [[1.72, 0.06], [1.72, 0.6], [1.68, 0.66], [1.74, 0.74], [2.1, 0.74], [2.16, 0.68], [2.08, 0.6], [2.04, 0.2], [2.14, 0.1], [2.16, 0]], [0, 0, 0], 40);
    for (let i = 0; i < 16; i++) o.soft(0xc9b592, [2.075 * cos(i * 0.3927), 0.4, 2.075 * sin(i * 0.3927)], [0.16, 0.36, 0.1], [0, -i * 0.3927 + PI / 2, 0], 0.5, 8);
    o.turn(s, [[0.42, 0], [0.44, 0.2], [0.3, 0.3], [0.2, 0.55], [0.26, 0.8], [0.18, 1.1], [0.24, 1.4], [0.5, 1.52], [0.76, 1.66], [0.78, 1.72], [0.7, 1.7], [0.4, 1.58], [0, 1.56]], [0, 0, 0], 28);
    o.turn(0xcdb894, [[0.16, 1.58], [0.1, 1.75], [0.15, 1.9], [0.08, 2.05], [0.12, 2.14], [0, 2.26]], [0, 0, 0], 18);
    o.as(STEEL).turn(0x3f7f86, [[0, 0.46], [1.73, 0.46]], [0, 0, 0], 36), o.turn(0x5a99a0, [[0, 1.68], [0.7, 1.68]], [0, 0, 0], 24);
  },
  puesto(o) {
    // Mostrador de tablas, toldo a rayas con caída y sogas.
    o.as(WOOD);
    for (let i = 0; i < 12; i++) o.b([0x86623f, 0x7a5636, 0x916c48][i % 3], [-1.32 + i * 0.24, 0.45, 0.9], [0.23, 0.86, 0.03], [0, 0, (i % 3) * 0.006 - 0.006], 0.012);
    for (let i = 0; i < 4; i++) o.b([0x9b7650, 0x8d6944][i % 2], [0, 0.905, 0.24 + i * 0.21], [3.0, 0.045, 0.203], null, 0.016);
    for (const s of [-1, 1]) {
      o.b(0x7a5636, [s * 1.4, 0.45, 0.55], [0.035, 0.86, 0.66], null, 0.012);
      o.rod(0x6a4d32, [s * 1.45, 0, -1], [s * 1.45, 2.7, -1], 0.05, 0.042, 9), o.rod(0x6a4d32, [s * 1.45, 0, 1.05], [s * 1.45, 2.32, 1.05], 0.05, 0.042, 9), o.rod(0x6a4d32, [s * 1.45, 2.66, -1.1], [s * 1.45, 2.26, 1.2], 0.03, 0.03, 7);
    }
    o.rod(0x6a4d32, [-1.55, 2.68, -1], [1.55, 2.68, -1], 0.03, 0.03, 7), o.rod(0x6a4d32, [-1.55, 2.3, 1.05], [1.55, 2.3, 1.05], 0.03, 0.03, 7);
    // Toldo: paños alternados que se comban entre los parantes.
    for (let k = 0; k < 8; k++) {
      o.as(CLOTH, k % 2 === 0);
      const x0 = -1.66 + k * 0.415;
      loft(o.add, k % 2 ? 0xe9dcc0 : 0xffffff, Array.from({ length: 9 }, (_, i) => {
        const u = min(1, i / 7);
        return { z: i < 8 ? -1.15 + u * 2.5 : 1.38, p: Array.from({ length: 5 }, (_, j) => {
          const x = x0 + (j * 0.415) / 4;
          return [x, i < 8 ? 2.76 - u * 0.42 - 0.13 * sin(u * PI) * cos((x / 1.66) * 1.4) : 2.1 + 0.05 * abs(sin(((j + 0) / 4) * PI)) * -1, 0];
        }) };
      }));
    }
  },
  frutas(o) {
    // Canasta con fruta apilada.
    o.as(CLOTH);
    o.turn(0xa8844c, [[0.2, 0], [0.27, 0.13], [0.29, 0.14], [0.26, 0.13], [0.18, 0.02]], [0, 0, 0], 18);
    for (let i = 0; i < 3; i++) o.ring(0x8f6d3a, [0, 0.03 + i * 0.045, 0], 0.215 + i * 0.024, 0.01, [PI / 2, 0, 0], 20);
    o.as(PAINT, true);
    for (const [n, r, y] of [[9, 0.185, 0.14], [6, 0.105, 0.16], [5, 0.1, 0.225], [1, 0, 0.29]]) for (let i = 0; i < n; i++) o.e([0xffffff, 0xeadfd0, 0xffeedd][i % 3], [r * cos((i / n) * tau + y * 9), y, r * sin((i / n) * tau + y * 9)], [0.058, 0.055, 0.058], null, 9);
  },
  carro(o) {
    // Carro de dos ruedas con rayos, cargado de paja (las varas a +z).
    o.as(WOOD);
    for (let i = 0; i < 6; i++) o.b([0x86623f, 0x7a5636][i % 2], [-0.6 + i * 0.24, 0.74, 0], [0.23, 0.04, 2.0], null, 0.012);
    for (const s of [-1, 1]) {
      for (const y of [0.9, 1.06]) o.b(0x7a5636, [s * 0.72, y, 0], [0.03, 0.13, 2.0], [0, 0, -s * 0.12], 0.012);
      for (const z of [-0.85, 0, 0.85]) o.rod(0x5e4531, [s * 0.74, 0.7, z], [s * 0.79, 1.16, z], 0.024, 0.02, 7);
      o.tube(0x6a4d32, [[s * 0.5, 0.66, -0.6], [s * 0.5, 0.67, 0.9], [s * 0.45, 0.72, 1.5], [s * 0.4, 0.86, 2.0]], 0.035, 16, 8);
      const x = s * 0.9;
      o.add(new T.TorusGeometry(0.5, 0.036, 7, 30), 0x5a422c, [x, 0.54, 0], [0, PI / 2, 0]);
      for (let i = 0; i < 12; i++) o.rod(0x6b4e33, [x, 0.54, 0], [x, 0.54 + 0.49 * cos(i * 0.5236), 0.49 * sin(i * 0.5236)], 0.018, 0.014, 6);
      o.as(STEEL).add(new T.TorusGeometry(0.53, 0.012, 5, 30), 0x4b4a48, [x, 0.54, 0], [0, PI / 2, 0]);
      o.as(WOOD).rod(0x4b3625, [x - 0.09, 0.54, 0], [x + 0.09, 0.54, 0], 0.08, 0.065, 12);
    }
    o.rod(0x4b3625, [-0.9, 0.54, 0], [0.9, 0.54, 0], 0.036, 0.036, 8);
    o.as(CLOTH);
    o.soft(0xcfae62, [0, 1.02, -0.05], [1.36, 0.6, 1.8], null, 0.6, 18, 0.09, 4);
    const q = seeded(8);
    for (let i = 0; i < 70; i++) {
      const a = q() * tau,
        r = Math.sqrt(q()),
        x = 0.6 * r * cos(a),
        z = 0.8 * r * sin(a) - 0.05,
        y = 1.24 - 0.2 * r * r;
      o.rod([0xe0c67e, 0xbf9a4c][i % 2], [x, y, z], [x + (q() - 0.5) * 0.3, y + 0.05 + q() * 0.07, z + (q() - 0.5) * 0.3], 0.005, 0.003, 3);
    }
  },
  escombros(o) {
    const q = seeded(21);
    o.as(CLAY, true);
    for (let i = 0; i < 15; i++) {
      const a = q() * tau,
        r = 0.72 * Math.sqrt(q()),
        k = 0.2 + (1 - r) * 0.42 * (0.5 + q());
      o.lump([0xffffff, 0xe4d8cc, 0xcabdb0][i % 3], [r * 1.15 * cos(a), k * 0.26, r * 0.8 * sin(a)], [k * 1.3, k * 0.8, k], i + 1, [q() - 0.5, q() * 6, q() - 0.5]);
    }
    o.as(CLAY);
    for (let i = 0; i < 12; i++) o.b([0xa8573c, 0xb8694a, 0x93482f][i % 3], [(q() - 0.5) * 1.8, 0.05 + q() * 0.16, (q() - 0.5) * 1.3], [0.23, 0.07, 0.11], [q() - 0.5, q() * 6, q() - 0.5], 0.014);
    o.as(WOOD).rod(0x5e4531, [-0.9, 0.1, -0.2], [0.85, 0.42, 0.25], 0.055, 0.05, 8), o.rod(0x54402e, [-0.4, 0.05, 0.5], [0.8, 0.2, -0.3], 0.04, 0.045, 7);
    o.as(RUST);
    for (let i = 0; i < 3; i++) o.tube(0x6d4a35, [[-0.2 + i * 0.2, 0.2, 0.1], [-0.1 + i * 0.24, 0.45, 0.16], [0.1 + i * 0.2, 0.56 + i * 0.05, 0.36]], 0.009, 8, 5);
  },
  tanque(o) {
    // Tanque de agua de plástico, nervado, con tapa y caño.
    o.as(PAINT);
    o.turn(0x33505a, [[0, 0.05], [0.5, 0.05], [0.54, 0.09], [0.545, 0.24], [0.525, 0.27], [0.545, 0.3], [0.55, 0.5], [0.53, 0.53], [0.55, 0.56], [0.545, 0.76], [0.525, 0.79], [0.54, 0.82], [0.52, 0.94], [0.4, 1.06], [0.24, 1.12], [0.235, 1.17], [0.2, 1.2], [0, 1.21]], [0, 0, 0], 28);
    for (let i = 0; i < 8; i++) o.b(0x9a8b74, [0.42 * cos(i * 0.785), 0.03, 0.42 * sin(i * 0.785)], [0.24, 0.07, 0.12], [0, -i * 0.785, 0], 0.015);
    o.as(STEEL).tube(0x8c8f8c, [[0.52, 0.14, 0], [0.66, 0.14, 0], [0.68, 0.1, 0], [0.68, -0.05, 0]], 0.022, 12, 7);
  },
  aire(o) {
    o.as(PAINT);
    o.b(0xd8d6cb, [0, 0.28, 0], [0.8, 0.54, 0.34], null, 0.045, 3);
    o.e(0x2a2d2c, [-0.13, 0.28, 0.17], [0.21, 0.21, 0.012], null, 20);
    for (const r of [0.07, 0.12, 0.17, 0.215]) o.ring(0xbdbbb0, [-0.13, 0.28, 0.182], r, 0.006, [0, 0, 0], 22);
    for (let i = 0; i < 3; i++) o.soft(0x55595a, [-0.13 + 0.09 * cos(i * 2.09), 0.28 + 0.09 * sin(i * 2.09), 0.174], [0.17, 0.09, 0.012], [0, 0, i * 2.09], 0.8, 8);
    for (let i = 0; i < 8; i++) o.b(0xb3b1a6, [0.27, 0.1 + i * 0.05, 0.172], [0.17, 0.018, 0.02], [0.4, 0, 0], 0.006);
    o.as(STEEL);
    for (const s of [-1, 1]) o.tube(iron, [[s * 0.3, -0.02, 0.14], [s * 0.3, -0.02, -0.2], [s * 0.3, -0.22, -0.2]], 0.014, 12, 6);
    o.tube(0x6d6a62, [[0.36, 0.1, -0.1], [0.46, 0.02, -0.18], [0.46, -0.6, -0.2], [0.44, -1.6, -0.2]], 0.018, 14, 6);
  },
  // Hoja de puerta de 1×1 (se estira): bisagra en x = 0, el frente a +z.
  hoja(o) {
    o.as(WOOD, true);
    for (let i = 0; i < 5; i++) o.b([0xffffff, 0xe8e4de, 0xf6f2ea][i % 3], [0.1 + i * 0.198, 0.5, 0], [0.192, 0.985, 0.036], null, 0.01);
    o.as(WOOD, true);
    for (const y of [0.12, 0.5, 0.86]) o.b(0xcfc8bc, [0.5, y, -0.026], [0.96, 0.05, 0.022], null, 0.008);
    o.as(STEEL);
    for (const y of [0.14, 0.84]) o.b(0x2f3130, [0.24, y, 0.024], [0.46, 0.018, 0.01], null, 0.004), o.rod(0x2f3130, [0, y - 0.02, 0.01], [0, y + 0.02, 0.01], 0.014, 0.014, 7);
    for (const s of [-1, 1]) o.e(0x9a7b40, [0.9, 0.47, s * 0.04], [0.045, 0.012, 0.02], null, 9);
  },
  // Restos de un vidrio roto (1×1, centrado en x): puntas agarradas al marco.
  roto(o) {
    const pos = [],
      q = seeded(14);
    const edge = (x0, y0, x1, y1, nx, ny) => {
      let a = 0;
      while (a < 1) {
        const b = min(1, a + 0.05 + q() * 0.22),
          m = a + (b - a) * (q() * 1.6 - 0.3),
          l = 0.02 + q() ** 2 * 0.42,
          skip = q() < 0.2;
        if (skip) {
          a = b;
          continue;
        }
        pos.push(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, 0, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, 0, x0 + (x1 - x0) * m + nx * l, y0 + (y1 - y0) * m + ny * l, 0);
        a = b;
      }
    };
    edge(-0.5, 0, 0.5, 0, 0, 1), edge(0.5, 0, 0.5, 1, -1, 0), edge(0.5, 1, -0.5, 1, 0, -1), edge(-0.5, 1, -0.5, 0, 1, 0);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    o.as(STEEL).add(g, 0xffffff);
  },
};
// El molde tal como se modela, con todas sus caras.
export function entero(name, lo = false) {
  const make = MOLDS[name] || CIUDAD[name];
  if (!make && isField(name)) return fieldMold(name, lo);
  const o = builder(lo);
  make(o);
  return o.end();
}
export const nombres = () => [...new Set([...Object.keys(MOLDS), ...Object.keys(CIUDAD), ...fieldNames()])];
// El que se dibuja: con los polígonos justos (lod.js).
export function mold(name, lo = false) {
  const c = name + (lo ? '-' : '');
  return aliviar(c, entero(name, lo && !CARAS[c]?.[2]));
}
