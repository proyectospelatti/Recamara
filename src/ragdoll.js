// Cuerpo suelto (ragdoll) para los soldados que mueren por una explosión.
//
// Física de partículas (Verlet): 15 articulaciones del cuerpo más 2 del arma, unidas por varillas
// que respetan el largo de cada hueso. El torso es rígido; brazos y piernas se doblan solo hacia
// donde se dobla un codo o una rodilla de verdad. Choca contra el relieve y contra casas, muros,
// rocas y árboles. Cada cliente lo calcula con el mismo empujón y la misma semilla que manda el
// servidor y con paso fijo, así que todos ven al soldado volar y caer igual.
//
// Para no cargar el celular: como mucho MAX cuerpos se mueven a la vez (el más viejo se asienta de
// golpe), cada uno se duerme apenas queda quieto y nunca pasa más de LIFE segundos en vuelo.
import * as T from 'three';
import { height, solids } from './map.js';
import { segmentHit } from './collision.js';

const { min, max, abs, hypot, sqrt } = Math;
const STEP = 1 / 60,
  ITER = 6,
  GRAVITY = 9.81,
  MAX = 6,
  LIFE = 7,
  MAX_STEPS = 4;

// Partículas: 0 pelvis, 1 cuello, 2 cabeza, 3-4 hombros, 5-6 codos, 7-8 manos,
// 9-10 caderas, 11-12 rodillas, 13-14 pies, 15 culata y 16 boca del arma.
const PELVIS = 0,
  NECK = 1,
  HEAD = 2,
  SH = 3,
  EL = 5,
  HA = 7,
  HIP = 9,
  KN = 11,
  FT = 13,
  BUTT = 15,
  MUZZLE = 16,
  N = 17;
const RADIUS = [0.15, 0.17, 0.15, 0.12, 0.12, 0.06, 0.06, 0.05, 0.05, 0.12, 0.12, 0.08, 0.08, 0.085, 0.085, 0.04, 0.03];
// Partes con cuerpo propio (cápsulas): [de, a, radio]. Con ellas las piernas no se cruzan entre sí ni
// se meten en el torso, y los brazos quedan afuera del pecho, de la cabeza y de las piernas.
const PARTS = [
    [PELVIS, NECK, 0.165],
    [HEAD, HEAD, 0.145],
    [HIP, KN, 0.085], [HIP + 1, KN + 1, 0.085],
    [KN, FT, 0.075], [KN + 1, FT + 1, 0.075],
    [SH, EL, 0.055], [SH + 1, EL + 1, 0.055],
    [EL, HA, 0.05], [EL + 1, HA + 1, 0.05],
  ],
  TORSO = 0, HEADS = 1, THIGH = 2, SHIN = 4, UPPER = 6, FORE = 8;
const PAIRS = [
  [THIGH, THIGH + 1], [SHIN, SHIN + 1], [THIGH, SHIN + 1], [THIGH + 1, SHIN],
  [SHIN, TORSO], [SHIN + 1, TORSO], [SHIN, HEADS], [SHIN + 1, HEADS], [THIGH, HEADS], [THIGH + 1, HEADS],
  [FORE, TORSO], [FORE + 1, TORSO], [FORE, HEADS], [FORE + 1, HEADS], [FORE, FORE + 1],
  [FORE, THIGH], [FORE + 1, THIGH + 1], [FORE, THIGH + 1], [FORE + 1, THIGH], [FORE, SHIN], [FORE + 1, SHIN + 1],
];
// Mitad de los miembros largos: chocan con el piso y las paredes además de las articulaciones.
const MIDS = [[HIP, KN, 0.085], [HIP + 1, KN + 1, 0.085], [KN, FT, 0.075], [KN + 1, FT + 1, 0.075], [EL, HA, 0.05], [EL + 1, HA + 1, 0.05], [PELVIS, NECK, 0.165], [SH, EL, 0.055], [SH + 1, EL + 1, 0.055]];
const MASS = [3, 3, 1.3, 1.5, 1.5, 0.7, 0.7, 0.4, 0.4, 1.5, 1.5, 1, 1, 0.6, 0.6, 0.5, 0.5];
// Huesos del soldado (ver soldier.js).
const B = { pelvis: 0, torso: 1, head: 2, thigh: 3, shin: 5, boot: 7, arm: 9, sleeve: 11, hand: 13 };

// Índice de obstáculos por celdas, para chocar solo contra lo que hay cerca.
const cells = new Map(),
  cell = (v) => Math.floor(v / 8);
for (const b of solids) {
  if (b.kind === 'fence' || b.kind === 'lona') continue;
  for (let x = cell(b.x - b.w / 2 - 2); x <= cell(b.x + b.w / 2 + 2); x++)
    for (let z = cell(b.z - b.d / 2 - 2); z <= cell(b.z + b.d / 2 + 2); z++) {
      const key = x * 4096 + z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(b);
    }
}
const nearby = (x, z) => cells.get(cell(x) * 4096 + cell(z)) || [];

// Azar con semilla: el mismo para todos los que ven la misma muerte.
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const active = [];
const v1 = new T.Vector3(),
  v2 = new T.Vector3(),
  v3 = new T.Vector3(),
  m4 = new T.Matrix4(),
  inv = new T.Matrix4(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion();

// Marco (origen y ejes) armado con tres puntos: arriba = b - a, derecha = r1 - r0.
function frame(out, a, b, r0, r1) {
  const up = v1.subVectors(b, a).normalize(),
    right = v2.subVectors(r1, r0);
  right.addScaledVector(up, -right.dot(up)).normalize();
  const back = v3.crossVectors(right, up);
  return out.setFromRotationMatrix(m4.makeBasis(right, up, back));
}

// Puntos más cercanos de dos tramos: u y v (0 a 1) y la distancia.
const near = { u: 0, v: 0, d: 0, x: 0, y: 0, z: 0 };
const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
function nearest(a, b, c, d) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z,
    vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z,
    wx = a.x - c.x, wy = a.y - c.y, wz = a.z - c.z,
    A = ux * ux + uy * uy + uz * uz,
    B = ux * vx + uy * vy + uz * vz,
    C = vx * vx + vy * vy + vz * vz,
    D = ux * wx + uy * wy + uz * wz,
    E = vx * wx + vy * wy + vz * wz,
    det = A * C - B * B;
  let u = det > 1e-9 ? c01((B * E - C * D) / det) : 0,
    v = C > 1e-9 ? c01((B * u + E) / C) : 0;
  u = A > 1e-9 ? c01((B * v - D) / A) : 0;
  near.u = u;
  near.v = v;
  near.x = wx + ux * u - vx * v;
  near.y = wy + uy * u - vy * v;
  near.z = wz + uz * u - vz * v;
  near.d = hypot(near.x, near.y, near.z);
  return near;
}
const inside = (v, q, r) => {
  const a = Math.cos(v.yaw), b = Math.sin(v.yaw), dx = q.x - v.x, dz = q.z - v.z;
  return abs(dx * a - dz * b) < v.w + r && abs(dx * b + dz * a) < v.d + r && q.y > v.y - 0.2 && q.y < v.y + v.h + r;
};
// Vehículos con los que chocan los cuerpos (updateRagdolls los recibe en cada cuadro).
let cars = [];

class Body {
  constructor(root, seed) {
    this.root = root;
    this.rand = seeded(seed);
    this.p = Array.from({ length: N }, () => new T.Vector3());
    this.o = Array.from({ length: N }, () => new T.Vector3());
    this.w = MASS.map((m) => 1 / m);
    this.links = [];
    this.time = 0;
    this.still = 0;
    this.lying = 0;
    this.heave = 1; // cuánto se movió el torso en el último paso
    this.asleep = false;
    this.acc = 0;
    this.ground = new Uint8Array(N);
    this.capture();
    // Último lugar libre de cada articulación: el choque se busca desde ahí, así nada queda del otro
    // lado de una pared aunque un hueso tire de ella.
    this.safe = this.p.map((v) => v.clone());
    // Al soltarlo puede venir con una mano sobre el pecho o las piernas juntas: esa separación vale
    // al principio y se va abriendo hasta la real, sin un salto.
    this.gaps = PAIRS.map(([a, b]) => {
      const A = PARTS[a], B = PARTS[b], full = A[2] + B[2];
      return min(full, nearest(this.p[A[0]], this.p[A[1]], this.p[B[0]], this.p[B[1]]).d);
    });
    this.skip = null;
  }
  // Toma la pose actual del soldado (huesos en el espacio del modelo) como punto de partida.
  capture() {
    const { root } = this,
      bones = root.userData.bones,
      rifle = root.userData.gun;
    root.updateMatrixWorld(true);
    const world = root.matrixWorld,
      chest = bones[B.torso],
      face = bones[B.head],
      L = this.local = [];
    const at = (i, v) => (L[i] = v.clone());
    at(PELVIS, bones[B.pelvis].position);
    at(NECK, v1.set(0, 0.55, -0.02).applyQuaternion(chest.quaternion).add(chest.position));
    at(HEAD, v1.set(0, 0.1, 0).applyQuaternion(face.quaternion).add(face.position));
    for (let i = 0; i < 2; i++) {
      at(SH + i, bones[B.arm + i].position);
      at(EL + i, bones[B.sleeve + i].position);
      at(HA + i, bones[B.hand + i].position);
      at(HIP + i, bones[B.thigh + i].position);
      at(KN + i, bones[B.shin + i].position);
      at(FT + i, bones[B.boot + i].position);
    }
    if (rifle) {
      at(BUTT, v1.set(0, 0, 0.3).applyQuaternion(rifle.quaternion).add(rifle.position));
      at(MUZZLE, v1.set(0, 0.02, -0.55).applyQuaternion(rifle.quaternion).add(rifle.position));
    } else {
      at(BUTT, L[HA].clone());
      at(MUZZLE, L[HA + 1].clone().add(v1.set(0, 0, -0.5)));
    }
    for (let i = 0; i < N; i++) {
      this.p[i].copy(L[i]).applyMatrix4(world);
      this.o[i].copy(this.p[i]);
    }
    // Pose inicial de cada hueso y del arma, en el espacio del modelo.
    this.rest = bones.map((b) => ({ pos: b.position.clone(), quat: b.quaternion.clone() }));
    this.gunRest = rifle ? { pos: rifle.position.clone(), quat: rifle.quaternion.clone() } : null;
    this.rootQuat = root.quaternion.clone();
    // Marcos iniciales en el espacio del mundo.
    this.torso0 = frame(new T.Quaternion(), this.p[PELVIS], this.p[NECK], this.p[SH], this.p[SH + 1]);
    this.head0 = frame(new T.Quaternion(), this.p[NECK], this.p[HEAD], this.p[SH], this.p[SH + 1]);
    this.pelvis0 = this.p[PELVIS].clone();
    this.neck0 = this.p[NECK].clone();
    this.dirs0 = [];
    // Varillas: torso rígido, cabeza, brazos, piernas y arma.
    const torso = [PELVIS, NECK, SH, SH + 1, HIP, HIP + 1];
    for (let i = 0; i < torso.length; i++) for (let j = i + 1; j < torso.length; j++) this.rod(torso[i], torso[j]);
    this.rod(NECK, HEAD);
    // El cuello se dobla un poco, no se descuelga.
    this.rod(HEAD, SH, 0.3, 0.82, 1.12);
    this.rod(HEAD, SH + 1, 0.3, 0.82, 1.12);
    this.rod(HEAD, PELVIS, 0.5, 0.9, 1.04);
    for (let i = 0; i < 2; i++) {
      this.rod(SH + i, EL + i);
      this.rod(EL + i, HA + i);
      // El brazo no se pliega del todo ni la mano atraviesa el pecho.
      this.limit(SH + i, HA + i, 0.35, 1);
      this.limit(HA + i, NECK, 0.2, 9, true);
      this.limit(HA + i, PELVIS, 0.18, 9, true);
      this.rod(HIP + i, KN + i);
      this.rod(KN + i, FT + i);
      this.limit(HIP + i, FT + i, 0.45, 1);
      this.limit(FT + i, PELVIS, 0.3, 9, true);
    }
    this.limit(KN, KN + 1, 0.16, 9, true);
    this.limit(FT, FT + 1, 0.14, 9, true);
    this.limit(EL, EL + 1, 0.2, 9, true);
    this.rod(BUTT, MUZZLE);
    // La correa: el arma se suelta de las manos pero sigue colgada del cuerpo. Sin esto salía volando antes que él y por
    // un momento se la veía sola en el aire.
    for (const [a, b, mas] of [[BUTT, SH + 1, 0.12], [MUZZLE, PELVIS, 0.16], [MUZZLE, NECK, 0.16]]) this.links.push({ a, b, lo: 0, hi: this.p[a].distanceTo(this.p[b]) + mas, k: 1 });
    for (const [b, a, z] of this.limbs()) this.dirs0[b] = v1.subVectors(this.p[z], this.p[a]).clone();
  }
  // Segmentos que mueven un hueso de brazo o pierna: [hueso, articulación de arriba, de abajo].
  limbs() {
    return [0, 1].flatMap((i) => [
      [B.thigh + i, HIP + i, KN + i],
      [B.shin + i, KN + i, FT + i],
      [B.arm + i, SH + i, EL + i],
      [B.sleeve + i, EL + i, HA + i],
    ]);
  }
  rod(a, b, k = 1, lo = 1, hi = 1) {
    const d = this.p[a].distanceTo(this.p[b]);
    this.links.push({ a, b, lo: d * lo, hi: d * hi, k });
  }
  // Distancia mínima (y máxima relativa al largo total del miembro).
  limit(a, b, lo, hi, absolute = false) {
    if (absolute) return this.links.push({ a, b, lo, hi: Infinity, k: 0.6 });
    const d = this.p[a].distanceTo(this.p[b]);
    let full = d;
    // Largo del miembro estirado: suma de sus dos huesos.
    const mid = a === SH || a === SH + 1 ? (a === SH ? EL : EL + 1) : a === HIP || a === HIP + 1 ? (a === HIP ? KN : KN + 1) : -1;
    if (mid >= 0) full = this.p[a].distanceTo(this.p[mid]) + this.p[mid].distanceTo(this.p[b]);
    this.links.push({ a, b, lo: full * lo, hi: full * hi * 1.001, k: 0.8 });
  }
  // Empujón de la explosión: cada parte sale despedida desde el centro, más fuerte lo más cercano,
  // con algo de elevación y un giro propio (con la misma semilla para todos).
  push(ox, oy, oz, strength, spin) {
    const r = this.rand,
      c = this.p[PELVIS],
      dc = Math.max(0.6, hypot(c.x - ox, c.y + 0.3 - oy, c.z - oz));
    const base = 1.6 + 4.2 * strength;
    const axis = new T.Vector3(r() - 0.5, (r() - 0.5) * 0.4, r() - 0.5).normalize();
    for (let i = 0; i < N; i++) {
      const p = this.p[i],
        dx = p.x - ox,
        dy = p.y - oy,
        dz = p.z - oz,
        d = Math.max(0.35, hypot(dx, dy, dz));
      const near = min(1.6, dc / d);
      const lift = 0.35 + 0.15 * strength + 0.15 * r();
      v1.set(dx / d, max(dy / d, 0) + lift, dz / d).normalize();
      const speed = base * (0.75 + 0.25 * near) * (0.9 + 0.2 * r());
      v1.multiplyScalar(speed);
      // Giro: las partes lejos del centro de masa ganan velocidad tangencial.
      v2.subVectors(p, c);
      v3.crossVectors(axis, v2).multiplyScalar(spin * (1.5 + 3 * strength));
      v1.add(v3);
      this.o[i].copy(p).addScaledVector(v1, -STEP);
    }
  }
  // Sacudón del tiro de gracia: pecho y cabeza se llevan casi todo.
  nudge(dx, dy, dz) {
    const r = this.rand;
    for (let i = 0; i < N; i++) {
      const k = i <= HEAD || i === SH || i === SH + 1 ? 1 : i <= HA + 1 ? 0.5 : i < BUTT ? 0.25 : 0,
        v = k * (1.1 + 0.7 * r());
      this.o[i].copy(this.p[i]);
      this.o[i].x -= dx * v * STEP;
      this.o[i].y -= (max(dy, -0.2) * v + 0.35 * k) * STEP;
      this.o[i].z -= dz * v * STEP;
    }
  }
  floor(x, y, z) {
    return height(x, z);
  }
  step() {
    const { p, o, w } = this;
    let moved = 0;
    for (let i = 0; i < N; i++) {
      const a = p[i],
        b = o[i];
      // Roce con el aire y con el suelo.
      const drag = this.ground[i] ? 0.55 : 0.995;
      const vx = (a.x - b.x) * drag,
        vy = (a.y - b.y) * (this.ground[i] ? 0.9 : 0.999),
        vz = (a.z - b.z) * drag;
      b.copy(a);
      a.x += vx;
      a.y += vy - GRAVITY * STEP * STEP;
      a.z += vz;
    }
    for (let it = 0; it < ITER; it++) {
      // Topes de las articulaciones: antes de las varillas y a mitad de camino.
      if (it % 3 === 0) this.hinges();
      for (const l of this.links) {
        const A = p[l.a],
          Z = p[l.b];
        const dx = Z.x - A.x,
          dy = Z.y - A.y,
          dz = Z.z - A.z,
          d = hypot(dx, dy, dz) || 1e-6;
        const want = d < l.lo ? l.lo : d > l.hi ? l.hi : d;
        if (want === d) continue;
        const wa = w[l.a],
          wb = w[l.b],
          f = ((d - want) / d / (wa + wb)) * l.k;
        A.x += dx * f * wa;
        A.y += dy * f * wa;
        A.z += dz * f * wa;
        Z.x -= dx * f * wb;
        Z.y -= dy * f * wb;
        Z.z -= dz * f * wb;
      }
      // Partes contra partes, vuelta por medio: alcanza y cuesta la mitad.
      if (it & 1) this.apart();
      this.collide();
    }
    this.middles();
    this.vehicles();
    // Ya asentándose, ningún choque lo hace saltar de golpe.
    if (this.time > 2.2)
      for (let i = 0; i < N; i++) {
        const jump = p[i].distanceTo(o[i]);
        if (jump > 0.07 && this.ground[i]) p[i].lerp(o[i], 1 - 0.07 / jump);
      }
    let touching = 0;
    for (let i = 0; i < N; i++) {
      moved = max(moved, abs(p[i].x - o[i].x) + abs(p[i].y - o[i].y) + abs(p[i].z - o[i].z));
      touching += this.ground[i];
    }
    // Apoyado casi entero en el suelo: el cuerpo pierde energía rápido (no queda temblando).
    // Con el tiempo se frena todo: después de unos segundos no queda nada temblando.
    const down = touching > 1 && this.heave < 0.012;
    // Tiempo que lleva tirado: cuanto más, más se le va la fuerza a cada temblor.
    this.lying = down ? this.lying + STEP : max(0, this.lying - STEP * 2);
    const calm = max(down ? min(0.7, 0.25 + this.lying * 0.45) : 0, this.time > 2.5 ? min(0.6, (this.time - 2.5) * 0.3) : 0);
    if (calm > 0) for (let i = 0; i < N; i++) o[i].lerp(p[i], calm);
    this.time += STEP;
    // Quieto: nada se mueve, o (pasados 3 s) el torso ya no se mueve aunque un pie siga apoyado en
    // la esquina de un muro.
    let torso = 0;
    for (const i of [PELVIS, NECK, SH, SH + 1, HIP, HIP + 1]) torso = max(torso, abs(p[i].x - o[i].x) + abs(p[i].y - o[i].y) + abs(p[i].z - o[i].z));
    this.heave = torso;
    const quiet = moved < (this.time > 4 ? 0.012 : this.lying > 0.6 ? 0.007 : 0.004) || (this.time > 3 && torso < 0.006) || (this.lying > 0.8 && torso < 0.004);
    this.still = quiet ? this.still + STEP : 0;
    if (this.still > 0.6 || this.time > LIFE) this.asleep = true;
  }
  // Separa las cápsulas del cuerpo que se tocan, repartiendo el empujón según el peso.
  apart() {
    const { p, w, gaps } = this,
      open = min(1, 0.02 + this.time * 0.04);
    for (let k = 0; k < PAIRS.length; k++) {
      const A = PARTS[PAIRS[k][0]],
        B = PARTS[PAIRS[k][1]],
        a = p[A[0]], b = p[A[1]], c = p[B[0]], d = p[B[1]],
        full = A[2] + B[2],
        gap = (gaps[k] = min(full, gaps[k] + open * full * 0.05)),
        n = nearest(a, b, c, d);
      if (n.d >= gap || n.d < 1e-5) continue;
      const u = n.u, v = n.v,
        wa = w[A[0]] * (1 - u), wb = A[0] === A[1] ? 0 : w[A[1]] * u,
        wc = w[B[0]] * (1 - v), wd = B[0] === B[1] ? 0 : w[B[1]] * v,
        sum = wa * (1 - u) + wb * u + wc * (1 - v) + wd * v || 1,
        f = ((gap - n.d) / n.d / sum) * 0.8,
        X = n.x * f, Y = n.y * f, Z = n.z * f;
      a.x += X * wa; a.y += Y * wa; a.z += Z * wa;
      b.x += X * wb; b.y += Y * wb; b.z += Z * wb;
      c.x -= X * wc; c.y -= Y * wc; c.z -= Z * wc;
      d.x -= X * wd; d.y -= Y * wd; d.z -= Z * wd;
    }
  }
  // Topes de cadera, rodilla y codo, medidos contra el torso y contra el propio muslo.
  hinges() {
    const p = this.p,
      right = v1.subVectors(p[SH + 1], p[SH]).normalize().clone(),
      up = v2.subVectors(p[NECK], p[PELVIS]).normalize().clone(),
      ahead = v3.crossVectors(up, right).normalize().clone();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        hip = p[HIP + i], knee = p[KN + i], foot = p[FT + i],
        thigh = v1.subVectors(knee, hip),
        len = thigh.length() || 1;
      // Cadera: hacia atrás poco, hacia el costado hasta abrirse, hacia adentro apenas, y la rodilla
      // nunca más arriba de la mitad del pecho.
      const x = (thigh.dot(right) / len) * s, y = thigh.dot(up) / len, z = thigh.dot(ahead) / len;
      let X = min(0.82, max(-0.22, x)), Y = min(0.55, y), Z = max(-0.38, z);
      // Con el muslo hacia atrás tampoco puede quedar apuntando arriba.
      if (Z < 0.1) Y = min(Y, 0.1);
      if (X !== x || Y !== y || Z !== z) {
        const l = hypot(X, Y, Z) || 1;
        v2.copy(hip).addScaledVector(right, (X / l) * s * len).addScaledVector(up, (Y / l) * len).addScaledVector(ahead, (Z / l) * len).sub(knee).multiplyScalar(0.45);
        knee.add(v2);
        foot.addScaledVector(v2, 0.8);
        hip.addScaledVector(v2, -0.25);
      }
      // Rodilla: la canilla se pliega solo hacia atrás del muslo, y con un tope a los costados.
      thigh.subVectors(knee, hip).normalize();
      const front = v2.crossVectors(right, thigh);
      if (front.lengthSq() > 0.12) {
        front.normalize();
        const shin = v3.subVectors(foot, knee),
          over = shin.dot(front) - 0.02,
          across = shin.dot(right),
          // Doblada, la canilla puede girar un poco; estirada, nada.
          slack = 0.12;
        let fix = 0;
        if (over > 0) fix = over;
        if (fix) {
          foot.addScaledVector(front, -fix * 0.62);
          knee.addScaledVector(front, fix * 0.38);
        }
        const side = abs(across) - slack - abs(thigh.dot(right)) * 0.41;
        if (side > 0) foot.addScaledVector(right, -Math.sign(across) * side * 0.4);
      }
      // Codo: el brazo gira en el hombro, así que el tope es no quedar delante de la línea del brazo.
      // Con el codo apoyado manda el piso.
      if (!this.ground[EL + i]) this.hinge(SH + i, EL + i, HA + i, ahead, -1);
    }
    // Cuello: la cabeza no se va más de unos 50° de la línea de la espalda.
    const neck = v1.subVectors(p[HEAD], p[NECK]),
      l = neck.length() || 1,
      c = neck.dot(up) / l;
    if (c < 0.64) {
      const side = v2.copy(neck).addScaledVector(up, -neck.dot(up)).normalize();
      v3.copy(p[NECK]).addScaledVector(up, 0.64 * l).addScaledVector(side, 0.768 * l).sub(p[HEAD]);
      p[HEAD].addScaledVector(v3, 0.8);
      p[NECK].addScaledVector(v3, -0.2);
    }
  }
  hinge(a, m, z, ahead, sign) {
    const p = this.p,
      line = v2.subVectors(p[z], p[a]),
      len2 = line.lengthSq() || 1;
    const t = v3.subVectors(p[m], p[a]).dot(line) / len2;
    const off = v3.copy(p[m]).sub(p[a]).addScaledVector(line, -t);
    const side = off.dot(ahead) * sign;
    if (side < -0.04) p[m].addScaledVector(ahead, -off.dot(ahead) * 0.3);
  }
  collide() {
    const { p, o, safe } = this;
    for (let i = 0; i < N; i++) {
      const a = p[i],
        r = RADIUS[i];
      this.ground[i] = 0;
      // Casas, muros, rocas y árboles: el tramo desde el último lugar libre no puede atravesarlos.
      const list = nearby(a.x, a.z);
      if (list.length) {
        const b = o[i],
          from = safe[i];
        for (const s of list) {
          if (s.fallen || abs(a.x - s.x) > s.w / 2 + 1 || abs(a.z - s.z) > s.d / 2 + 1 || a.y > s.y + s.h + 1.5) continue;
          let hit = segmentHit(s, from.x, from.y, from.z, a.x, a.y, a.z);
          // Apoyado sobre un piso, una losa o un muro: el peso lo sostiene a su altura, sin hundirse
          // primero y saltar después.
          if (!hit && a.y > s.y) {
            hit = segmentHit(s, a.x, a.y, a.z, a.x, a.y - r, a.z);
            if (hit && hit.n[1] < 0.5) hit = null;
          }
          if (!hit) continue;
          const [nx, ny, nz] = hit.n;
          a.set(hit.x + nx * r, hit.y + ny * r, hit.z + nz * r);
          // Rebote corto y roce contra la superficie.
          const vx = a.x - b.x,
            vy = a.y - b.y,
            vz = a.z - b.z,
            vn = vx * nx + vy * ny + vz * nz;
          // Contra una pared o un techo no rebota (si no, tiembla apoyado): solo se frena.
          b.set(a.x - (vx - vn * nx) * 0.5, a.y - (vy - vn * ny) * 0.5, a.z - (vz - vn * nz) * 0.5);
          this.ground[i] = 1;
        }
      }
      const g = height(a.x, a.z) + r;
      if (a.y < g) {
        const b = o[i];
        const vy = a.y - b.y;
        a.y = g;
        // Toca el suelo: casi no rebota y se frena.
        b.y = a.y + vy * 0.2;
        b.x = a.x - (a.x - b.x) * 0.6;
        b.z = a.z - (a.z - b.z) * 0.6;
        this.ground[i] = 1;
      }
      safe[i].copy(a);
    }
  }
  // Mitad de muslos, canillas, antebrazos y torso: no se clavan en una loma ni en el filo de un muro.
  middles() {
    const { p, o, safe } = this;
    for (const [i, j, r] of MIDS) {
      const a = p[i], b = p[j],
        x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2;
      let lift = height(x, z) + r - y;
      for (const s of nearby(x, z)) {
        // Hueso atravesado en un canto o una pared fina: la punta vuelve del lado de donde viene.
        if (!s.fallen && abs(x - s.x) < s.w / 2 + 0.4 && abs(z - s.z) < s.d / 2 + 0.4 && y < s.y + s.h + 0.4) {
          const cut = segmentHit(s, a.x, a.y, a.z, b.x, b.y, b.z);
          if (cut) {
            const [nx, ny, nz] = cut.n;
            b.set(cut.x + nx * r, cut.y + ny * r, cut.z + nz * r);
            o[j].copy(b);
            safe[j].copy(b);
          }
        }
        if (s.fallen || abs(x - s.x) > s.w / 2 + r || abs(z - s.z) > s.d / 2 + r || y > s.y + s.h + r || y < s.y) continue;
        const hit = segmentHit(s, x, y + 0.35, z, x, y - r, z);
        if (hit && hit.n[1] > 0.5) lift = max(lift, hit.y + r - y);
      }
      if (lift <= 0) continue;
      lift = min(lift, 0.08);
      a.y += lift; b.y += lift;
      // El empujón no le da velocidad.
      o[i].y += lift; o[j].y += lift;
    }
  }
  // Vehículos: el cuerpo pega contra la carrocería y cae al costado o queda arriba.
  vehicles() {
    const { p, o } = this,
      c = p[PELVIS];
    if (!this.skip) {
      // Los que iban arriba salen de adentro: ese vehículo no los frena hasta que están afuera.
      this.skip = new Set();
      for (const v of cars) if (abs(c.x - v.x) < v.d && abs(c.z - v.z) < v.d && c.y < v.y + v.h + 0.6 && inside(v, c, 0.25)) this.skip.add(v.id);
    }
    for (const v of cars) {
      if (abs(c.x - v.x) > v.d + 1.6 || abs(c.z - v.z) > v.d + 1.6 || c.y > v.y + v.h + 1.8) continue;
      if (this.skip.has(v.id)) {
        if (!p.some((q) => inside(v, q, 0.05))) this.skip.delete(v.id);
        continue;
      }
      const a = Math.cos(v.yaw), b = Math.sin(v.yaw);
      for (let i = 0; i < N; i++) {
        const q = p[i], r = RADIUS[i],
          dx = q.x - v.x, dz = q.z - v.z,
          X = dx * a - dz * b, Z = dx * b + dz * a, Y = q.y - v.y,
          ex = v.w + r - abs(X), ez = v.d + r - abs(Z), ey = v.h + r - Y;
        if (ex <= 0 || ez <= 0 || ey <= 0 || Y < 0.1 - r) continue;
        let nx = 0, nz = 0;
        if (ey < ex && ey < ez) (q.y += ey), (o[i].y = q.y - (q.y - ey - o[i].y) * 0.15);
        else {
          if (ex < ez) nx = Math.sign(X) * ex;
          else nz = Math.sign(Z) * ez;
          q.x += nx * a + nz * b;
          q.z += -nx * b + nz * a;
        }
        // Roce con la chapa.
        o[i].x = q.x - (q.x - o[i].x) * 0.7;
        o[i].z = q.z - (q.z - o[i].z) * 0.7;
        this.ground[i] = 1;
      }
    }
  }
  update(dt) {
    if (this.asleep) return;
    this.acc = min(this.acc + dt, STEP * MAX_STEPS);
    while (this.acc >= STEP && !this.asleep) {
      this.acc -= STEP;
      this.step();
    }
  }
  settle() {
    for (let i = 0; i < 400 && !this.asleep; i++) this.step();
    this.asleep = true;
  }
  // Lleva las partículas a los huesos del soldado.
  apply() {
    const { root, p } = this,
      bones = root.userData.bones,
      rifle = root.userData.gun;
    // El modelo sigue al cuerpo, así no lo recorta la cámara ni el nivel de detalle.
    root.quaternion.copy(this.rootQuat);
    root.position.set(p[PELVIS].x, min(p[PELVIS].y, p[NECK].y) - 0.95, p[PELVIS].z);
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    const rootInv = q2.copy(this.rootQuat).invert();
    // Giro del torso y de la cabeza desde la pose de partida (en el espacio del modelo).
    const torso = frame(new T.Quaternion(), p[PELVIS], p[NECK], p[SH], p[SH + 1]).multiply(q1.copy(this.torso0).invert());
    const head = frame(new T.Quaternion(), p[NECK], p[HEAD], p[SH], p[SH + 1]).multiply(q1.copy(this.head0).invert());
    const local = (dq) => rootInv.clone().multiply(dq).multiply(this.rootQuat);
    const dT = local(torso),
      dH = local(head);
    const P = v1.copy(p[PELVIS]).applyMatrix4(inv).clone(),
      Nk = v1.copy(p[NECK]).applyMatrix4(inv).clone();
    const P0 = this.local[PELVIS],
      N0 = this.local[NECK];
    for (const k of [B.pelvis, B.torso]) {
      const r = this.rest[k];
      bones[k].quaternion.copy(dT).multiply(r.quat);
      bones[k].position.copy(v2.subVectors(r.pos, P0).applyQuaternion(dT)).add(P);
    }
    {
      const r = this.rest[B.head];
      bones[B.head].quaternion.copy(dH).multiply(r.quat);
      bones[B.head].position.copy(v2.subVectors(r.pos, N0).applyQuaternion(dH)).add(Nk);
    }
    // Brazos y piernas: el giro del torso y después el arco más corto hasta la dirección real.
    const deltas = [];
    for (const [b, a, z] of this.limbs()) {
      const r = this.rest[b];
      const d0 = v2.copy(this.dirs0[b]).applyQuaternion(torso).normalize();
      const d = v3.subVectors(p[z], p[a]).normalize();
      const arc = new T.Quaternion().setFromUnitVectors(d0, d).multiply(torso);
      const dl = local(arc);
      deltas[b] = dl;
      bones[b].quaternion.copy(dl).multiply(r.quat);
      bones[b].position.copy(p[a]).applyMatrix4(inv);
    }
    for (let i = 0; i < 2; i++) {
      const boot = this.rest[B.boot + i];
      bones[B.boot + i].quaternion.copy(deltas[B.shin + i]).multiply(boot.quat);
      bones[B.boot + i].position.copy(p[FT + i]).applyMatrix4(inv);
      this.level(bones[B.boot + i], p[FT + i]);
      const hand = this.rest[B.hand + i];
      bones[B.hand + i].quaternion.copy(deltas[B.sleeve + i]).multiply(hand.quat);
      bones[B.hand + i].position.copy(p[HA + i]).applyMatrix4(inv);
    }
    if (rifle && this.gunRest) {
      const a = this.local[BUTT],
        z = this.local[MUZZLE];
      const d0 = v2.subVectors(z, a).applyQuaternion(this.rootQuat).normalize();
      const d = v3.subVectors(p[MUZZLE], p[BUTT]).normalize();
      const arc = local(new T.Quaternion().setFromUnitVectors(d0, d));
      rifle.quaternion.copy(arc).multiply(this.gunRest.quat);
      rifle.position.copy(v2.subVectors(this.gunRest.pos, a).applyQuaternion(arc)).add(v1.copy(p[BUTT]).applyMatrix4(inv));
    }
  }
  // La punta de la bota no se entierra: el tobillo cede y el pie se acuesta sobre el piso.
  level(boot, at) {
    const toe = v1.set(0, -0.06, -0.2).applyQuaternion(boot.quaternion).applyQuaternion(this.rootQuat),
      floor = min(height(at.x + toe.x, at.z + toe.z), at.y) + 0.03 - at.y;
    if (toe.y >= floor) return;
    const l = toe.length();
    v2.copy(toe).setY(0);
    const flat = v2.length() || 1e-6;
    v2.multiplyScalar(sqrt(max(0, l * l - floor * floor)) / flat).setY(floor);
    q1.setFromUnitVectors(toe.normalize(), v2.normalize());
    q2.copy(this.rootQuat).invert();
    boot.quaternion.premultiply(q2.clone().multiply(q1).multiply(this.rootQuat));
  }
  // Punto de la cabeza y hacia dónde mira, para la cámara de quien murió.
  eye(out) {
    return out.copy(this.p[HEAD]);
  }
}

// Empieza el vuelo de un soldado desde la pose que tiene ahora.
// (ox, oy, oz) centro de la explosión; strength 0 a 1.2; seed la misma para todos.
export function fling(root, ox, oy, oz, strength, seed) {
  if (!root?.userData?.bones) return null;
  drop(root);
  const body = new Body(root, seed);
  body.push(ox, oy, oz, strength, body.rand() * 2 - 1);
  return launch(root, body);
}
function launch(root, body) {
  root.userData.ragdoll = body;
  active.push(body);
  // Tope de cuerpos en movimiento: el más viejo se asienta de una vez.
  const moving = active.filter((b) => !b.asleep);
  if (moving.length > MAX) moving[0].settle();
  return body;
}

// Se afloja desde la postura en que está (herido rematado en el piso): un empujón corto hacia donde
// iba el tiro y el resto lo hace el peso.
export function slump(root, dx, dy, dz, seed) {
  if (!root?.userData?.bones) return null;
  drop(root);
  const body = new Body(root, seed);
  body.nudge(dx, dy, dz);
  return launch(root, body);
}

// El cuerpo ya quedó quieto y nadie lo va a mover más: conserva la postura y deja de calcularse.
export function freeze(root) {
  const body = root?.userData?.ragdoll;
  if (!body) return;
  if (!body.asleep) body.settle();
  body.apply();
  const i = active.indexOf(body);
  if (i >= 0) active.splice(i, 1);
}

// Suelta el cuerpo (al reaparecer o al reanimarlo): el soldado vuelve a su animación.
export function drop(root) {
  const body = root?.userData?.ragdoll;
  if (!body) return;
  const i = active.indexOf(body);
  if (i >= 0) active.splice(i, 1);
  root.userData.ragdoll = null;
  const bones = root.userData.bones;
  body.rest.forEach((r, k) => {
    bones[k].position.copy(r.pos);
    bones[k].quaternion.copy(r.quat);
  });
}

// Paso de todos los cuerpos y pose de los que se ven.
// vehicles: [{ id, x, y, z, yaw, w, h, d }] con las medidas a la mitad (w y d).
export function updateRagdolls(dt, vehicles = []) {
  cars = vehicles;
  for (const body of active) {
    body.update(dt);
    if (body.root.visible) body.apply();
  }
}

export const ragdollOf = (root) => root?.userData?.ragdoll || null;
export const activeRagdolls = () => active.filter((b) => !b.asleep).length;
export { Body as RagdollBody };
