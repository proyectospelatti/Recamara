// Sangre: al entrar la bala salta una nube fina y un chorro de gotas en la dirección del tiro. Cada gota vuela con
// su propia caída y mancha exactamente donde llega (pared, piso, mueble o terreno). Lo que hay justo detrás recibe
// la salpicadura grande. Los charcos crecen debajo de los caídos. Se apaga desde Ajustes.
import * as T from 'three';
import { surfaceAt, obstacleDistance, lastHit } from './collision.js';
import { height } from './map.js';
const { sin, cos, min, max, random, abs } = Math;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  rnd = (a, b) => a + (b - a) * random(),
  UP = V(0, 1, 0),
  touch = matchMedia('(pointer: coarse)').matches;
const COLS = 3,
  ROWS = 2,
  CELL = 176;
// Dibujos: 0 y 1 salpicadura, 2 alargada (llega de refilón), 3 gotas sueltas, 4 charco, 5 chorreadura.
const SPLAT = [0, 1],
  SLANT = 2,
  SPOTS = 3,
  POOL = 4,
  RUN = 5;
// Cada dibujo es la suma de gotas; donde la suma pasa el umbral hay sangre, y el borde queda fino.
function paint() {
  let seed = 4711;
  const r = (a, b) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), a + ((b - a) * seed) / 4294967296);
  const W = CELL * COLS,
    H = CELL * ROWS,
    px = new Uint8ClampedArray(W * H * 4);
  for (let f = 0; f < COLS * ROWS; f++) {
    const blobs = []; // x, y, radio, largo, ángulo
    const ray = (a, d, s, l = 1) => blobs.push([0.5 + cos(a) * d, 0.5 + sin(a) * d, s, l, a]);
    if (f < 2) {
      for (let i = 0; i < 11; i++) ray(r(0, 6.28), r(0, 0.1), r(0.035, 0.085));
      for (let i = 0; i < 30; i++) ray(r(0, 6.28), 0.1 + 0.34 * r(0, 1) ** 1.3, r(0.006, 0.026), r(1, 3.4));
      for (let i = 0; i < 26; i++) ray(r(0, 6.28), r(0.2, 0.46), r(0.003, 0.009), r(1, 2));
    } else if (f === SLANT) {
      for (let i = 0; i < 9; i++) blobs.push([0.5 + r(-0.05, 0.05), 0.3 + r(-0.07, 0.12), r(0.03, 0.06), r(1.2, 2), 1.57]);
      for (let i = 0; i < 34; i++) {
        const d = r(0, 1);
        blobs.push([0.5 + r(-0.16, 0.16) * (0.3 + d), 0.36 + 0.56 * d, r(0.004, 0.022) * (1.2 - d * 0.7), r(1.8, 5), 1.57 + r(-0.25, 0.25)]);
      }
    } else if (f === SPOTS) for (let i = 0; i < 26; i++) ray(r(0, 6.28), 0.42 * r(0, 1) ** 0.6, r(0.006, 0.036), r(1, 1.5));
    else if (f === POOL) for (let i = 0; i < 26; i++) ray(r(0, 6.28), 0.29 * r(0, 1) ** 0.7, r(0.07, 0.13));
    else {
      // Chorreadura: baja desde arriba (v = 1) y termina en gota.
      for (const [x, l] of [[0.36, 0.5], [0.5, 0.86], [0.61, 0.66]]) {
        for (let i = 0; i <= 22; i++) blobs.push([x + 0.012 * sin(i * 0.7 + x * 9), 0.05 + (l * i) / 22, 0.017 * (1 - 0.35 * (i / 22)), 1.4, 1.57]);
        blobs.push([x, 0.05 + l, 0.024, 1.3, 1.57]);
      }
    }
    const field = new Float32Array(CELL * CELL);
    for (const [bx, by, s, l, a] of blobs) {
      const R = s * 2.4 * l,
        c = cos(a),
        n = sin(a),
        x0 = max(1, Math.floor((bx - R) * CELL)),
        x1 = min(CELL - 2, Math.ceil((bx + R) * CELL)),
        y0 = max(1, Math.floor((by - R) * CELL)),
        y1 = min(CELL - 2, Math.ceil((by + R) * CELL));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const dx = x / CELL - bx,
            dy = y / CELL - by,
            u = (dx * c + dy * n) / l,
            v = -dx * n + dy * c,
            q = 1 - (u * u + v * v) / (s * s * 5.76);
          if (q > 0) field[y * CELL + x] += q * q * q;
        }
    }
    const ox = (f % COLS) * CELL,
      oy = Math.floor(f / COLS) * CELL;
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const d = field[y * CELL + x],
          a = min(1, max(0, (d - 0.42) / 0.12)),
          // Fina en el borde (más clara y roja) y espesa en el medio (casi negra).
          thick = min(1, max(0, (d - 0.5) / 1.5)),
          i = ((oy + y) * W + ox + x) * 4;
        px[i] = 255 * (1 - 0.5 * thick);
        px[i + 1] = px[i + 2] = 255 * (1 - 0.72 * thick);
        px[i + 3] = 255 * a * (0.8 + 0.2 * thick);
      }
  }
  const t = new T.DataTexture(px, W, H);
  t.colorSpace = T.SRGBColorSpace;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const LIFE = touch ? 45 : 90; // segundos que queda una mancha antes de empezar a irse

export function makeBlood(scene, { dust, pending, many }) {
  const size = touch ? 110 : 340,
    mat = new T.MeshStandardMaterial({ map: paint(), color: 0x6b0f0a, roughness: 0.34, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, envMapIntensity: 0.7 }),
    geo = new T.PlaneGeometry(1, 1),
    spot = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('spot', spot); // columna, fila, cuánto se ve
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 spot;varying float vSeen;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=(uv+spot.xy)/vec2(${COLS}.,${ROWS}.);vSeen=spot.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSeen;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vSeen;');
  };
  mat.customProgramCacheKey = () => 'sangre';
  const mesh = new T.InstancedMesh(geo, mat, size);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  scene.add(mesh);
  const list = Array.from({ length: size }, () => null),
    grows = new Set();
  let next = 0,
    clock = 0,
    sweep = 0,
    on = true;
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    basis = new T.Matrix4(),
    ax = V(),
    ay = V(),
    sc = V();
  function write(i) {
    const d = list[i];
    basis.makeBasis(d.x, d.y, d.n);
    q.setFromRotationMatrix(basis);
    // Las chorreaduras crecen para abajo desde el borde de arriba.
    ax.copy(d.p);
    if (d.frame === RUN) ax.addScaledVector(d.y, -d.h * d.k * 0.5);
    m.compose(ax, q, sc.set(d.w * (d.frame === RUN ? 1 : d.k), max(1e-3, d.h * d.k), 1));
    mesh.setMatrixAt(i, m);
    mesh.instanceMatrix.needsUpdate = true;
  }
  // along: hacia dónde estira (la proyección del vuelo sobre la superficie). grow: segundos que tarda en llegar a su tamaño.
  function add(p, n, w, h, frame, { along = null, grow = 0, seen = 1, life = LIFE } = {}) {
    const i = next;
    next = (next + 1) % size;
    grows.delete(i);
    ay.copy(along || (abs(n.y) > 0.8 ? V(rnd(-1, 1), 0, rnd(-1, 1)) : UP)).addScaledVector(n, -(along || UP).dot(n));
    if (abs(n.y) > 0.8 && !along) ay.addScaledVector(n, -ay.dot(n));
    if (ay.lengthSq() < 1e-5) ay.set(1, 0, 0).addScaledVector(n, -n.x);
    ay.normalize();
    if (!along && frame !== RUN && frame !== SLANT) ay.applyAxisAngle(n, rnd(0, 6.28));
    const d = (list[i] = { p: p.clone().addScaledVector(n, 0.006 + 0.004 * random()), n: n.clone(), y: ay.clone(), x: ay.clone().cross(n).normalize(), w, h, frame, k: grow ? 0.12 : 1, grow, born: clock, life, seen });
    spot.setXYZ(i, frame % COLS, Math.floor(frame / COLS), seen);
    spot.needsUpdate = true;
    if (grow) grows.add(i);
    mesh.count = max(mesh.count, i + 1);
    write(i);
    return d;
  }
  // Que la mancha no quede volando en una esquina: se achica hasta que sus cuatro puntas apoyan.
  function fits(p, n, s) {
    const a = V(n.y > 0.8 || n.y < -0.8 ? 1 : 0, n.y > 0.8 || n.y < -0.8 ? 0 : 1, 0),
      b = a.clone().cross(n).normalize();
    a.crossVectors(n, b);
    for (let k = 0; k < 4; k++) {
      const r = s * 0.36;
      let ok = true;
      for (const [u, v] of [[r, r], [-r, r], [r, -r], [-r, -r]]) {
        const d = obstacleDistance(p.x + a.x * u + b.x * v + n.x * 0.06, p.y + a.y * u + b.y * v + n.y * 0.06, p.z + a.z * u + b.z * v + n.z * 0.06, -n.x, -n.y, -n.z, 0.2);
        if (d >= 0.12 || d < 0.01) {
          ok = false;
          break;
        }
      }
      if (ok) return s;
      s *= 0.62;
    }
    return s < 0.05 ? 0 : s;
  }
  // Dónde pega lo que sale de o hacia d a esa velocidad: punto, normal y tiempo; null si se pierde lejos.
  function land(o, d, speed, far) {
    const drop = 9.81 / (2 * speed * speed),
      t = obstacleDistance(o.x, o.y, o.z, d.x, d.y, d.z, far, drop);
    if (t >= far || t < 0.02) return null;
    const p = V(o.x + d.x * t, o.y + d.y * t - drop * t * t, o.z + d.z * t),
      v = V(d.x, d.y - 2 * drop * t, d.z).normalize();
    if (lastHit.shape) {
      const s = surfaceAt(p.x, p.y, p.z, v.x, v.y, v.z);
      if (!s) return null;
      return { p: V(s.x, s.y, s.z), n: V(...s.n), v, t: t / speed, d: t };
    }
    const k = 0.3;
    p.y = height(p.x, p.z);
    return { p, n: V(height(p.x - k, p.z) - height(p.x + k, p.z), 2 * k, height(p.x, p.z - k) - height(p.x, p.z + k)).normalize(), v, t: t / speed, d: t, soil: true };
  }
  const cone = (dir, spread) => dir.clone().add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(spread * random() ** 0.6)).normalize();
  function stain(hit, s, frame) {
    const steep = abs(hit.v.dot(hit.n)),
      slant = steep < 0.55 && frame !== SPOTS;
    s = s > 0.12 && !hit.soil ? fits(hit.p, hit.n, s) : s;
    if (!s) return;
    const wall = abs(hit.n.y) < 0.5;
    if (slant) add(hit.p, hit.n, s * 0.8, s * min(2.1, 0.75 / max(0.25, steep)), SLANT, { along: hit.v.clone().negate() });
    else add(hit.p, hit.n, s, s, frame);
    // En una pared, lo que cargó mucho chorrea.
    if (wall && s > 0.24) for (let i = 0; i < 1 + (s > 0.4); i++) add(hit.p.clone().add(V(-hit.n.z, 0, hit.n.x).multiplyScalar(rnd(-0.2, 0.2) * s)), hit.n, s * rnd(0.26, 0.4), rnd(0.5, 1.1) * s, RUN, { grow: rnd(3, 7) });
  }
  return {
    set on(v) {
      if (on === !!v) return;
      on = !!v;
      if (!on) this.clear();
    },
    get on() {
      return on;
    },
    // Impacto de bala en un cuerpo. p: punto; dir: hacia dónde iba.
    hit(p, dir, { head = false, dist = 0, soft = false } = {}) {
      if (!on) return;
      const near = dist < 90,
        k = head ? 1.35 : soft ? 0.6 : 1,
        out = p.clone().addScaledVector(dir, 0.16);
      // Nube: poca para el lado del tirador, larga por donde sale.
      for (let i = 0; i < (near ? 3 : 1); i++)
        dust.add({ pos: p.clone().addScaledVector(dir, -0.08), vel: cone(dir.clone().negate(), 0.5).multiplyScalar(rnd(0.7, 1.9)).add(V(0, 0.25, 0)), life: rnd(0.26, 0.44), size: [0.06, rnd(0.24, 0.36) * k], color: i ? 0x3d0a06 : 0x520d08, alpha: 0.7, frame: 1, drag: 5, grav: 0.8 });
      for (let i = 0; i < (near ? 4 : 2); i++)
        dust.add({ pos: out.clone(), vel: cone(dir, 0.3).multiplyScalar(rnd(1.4, 4.2)), life: rnd(0.32, 0.62), size: [0.07, rnd(0.3, 0.55) * k], color: i % 2 ? 0x360805 : 0x4c0d08, alpha: 0.66, frame: 1, drag: 4.5, grav: 1.6, fadeIn: 0.02 });
      if (!near) return;
      // Gotas que se ven volar.
      for (let i = 0; i < many(head ? 20 : 13); i++) {
        const back = i % 5 === 0,
          v = cone(back ? dir.clone().negate() : dir, back ? 0.7 : 0.42).multiplyScalar(rnd(1.6, back ? 3 : 7.5)).add(V(0, rnd(0, 1.4), 0));
        dust.add({ pos: back ? p.clone() : out.clone(), vel: v, life: rnd(0.3, 0.62), size: [rnd(0.009, 0.024), 0.008], stretch: rnd(0.02, 0.05), color: 0x4c0a06, alpha: 0.95, frame: 2, grav: 9.8, curve: 0.25 });
      }
      // Y las que manchan: cada una se calcula hasta donde cae.
      const drops = many(head ? 13 : 9);
      for (let i = 0; i < drops; i++) {
        const main = i === 0,
          speed = main ? 9 : rnd(2, 7),
          d = main ? dir.clone() : cone(dir, i < 4 ? 0.22 : 0.6).add(V(0, rnd(0, 0.25), 0)).normalize(),
          h = land(out, d, speed, main ? 3.4 : 5);
        if (!h) continue;
        const s = main ? (head ? 0.62 : 0.46) * (1 - 0.13 * h.d) * k : rnd(0.05, 0.19) * (i < 4 ? 1.3 : 1);
        pending.push({ at: min(0.9, h.t), run: () => on && stain(h, s, main ? SPLAT[(random() * 2) | 0] : random() < 0.5 ? SPOTS : SPLAT[(random() * 2) | 0]) });
      }
      // Debajo del cuerpo siempre caen algunas.
      const under = land(p, V(rnd(-0.12, 0.12), -1, rnd(-0.12, 0.12)).normalize(), 3, 3);
      if (under) pending.push({ at: rnd(0.2, 0.4), run: () => on && stain(under, rnd(0.16, 0.3) * k, SPOTS) });
    },
    // Gotas de un herido que camina.
    drip(p, heavy) {
      if (!on) return;
      const h = land(V(p.x + rnd(-0.16, 0.16), p.y + 0.6, p.z + rnd(-0.16, 0.16)), V(0, -1, 0), 3, 2.5);
      if (h) stain(h, heavy ? rnd(0.12, 0.26) : rnd(0.06, 0.12), heavy && random() < 0.4 ? SPLAT[0] : SPOTS);
    },
    // Charco que se agranda debajo de un caído.
    pool(p, s = 0.9) {
      if (!on) return;
      const h = land(V(p.x, p.y + 0.5, p.z), V(0, -1, 0), 3, 2);
      if (!h || h.n.y < 0.7) return;
      const w = h.soil ? s : fits(h.p, h.n, s);
      if (w) add(h.p, h.n, w * rnd(0.85, 1.1), w, POOL, { grow: 14, life: LIFE + 20 });
    },
    update(dt) {
      clock += dt;
      for (const i of grows) {
        const d = list[i],
          u = min(1, (clock - d.born) / d.grow);
        d.k = 0.12 + 0.88 * (1 - (1 - u) ** 2.2);
        write(i);
        if (u >= 1) grows.delete(i);
      }
      if ((sweep += dt) < 0.25) return;
      sweep = 0;
      let moved = false;
      for (let i = 0; i < mesh.count; i++) {
        const d = list[i];
        if (!d) continue;
        const left = 1 - (clock - d.born - d.life) / 8;
        if (left >= 1) continue;
        spot.setZ(i, max(0, left) * d.seen);
        moved = true;
        if (left <= 0) (list[i] = null), mesh.setMatrixAt(i, m.makeScale(0, 0, 0)), (mesh.instanceMatrix.needsUpdate = true);
      }
      if (moved) spot.needsUpdate = true;
    },
    clear() {
      list.fill(null);
      grows.clear();
      mesh.count = next = 0;
    },
    mesh,
    count: () => list.filter(Boolean).length,
  };
}
