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
const RADIUS = [0.13, 0.12, 0.12, 0.09, 0.09, 0.06, 0.06, 0.05, 0.05, 0.1, 0.1, 0.07, 0.07, 0.07, 0.07, 0.04, 0.03];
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
    this.asleep = false;
    this.acc = 0;
    this.ground = new Uint8Array(N);
    this.capture();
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
    // Codos y rodillas una vez por paso, antes de las varillas (si no, pelean y tiemblan).
    this.hinges();
    for (let it = 0; it < ITER; it++) {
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
      this.collide();
    }
    let touching = 0;
    for (let i = 0; i < N; i++) {
      moved = max(moved, abs(p[i].x - o[i].x) + abs(p[i].y - o[i].y) + abs(p[i].z - o[i].z));
      touching += this.ground[i];
    }
    // Apoyado casi entero en el suelo: el cuerpo pierde energía rápido (no queda temblando).
    // Con el tiempo se frena todo: después de unos segundos no queda nada temblando.
    const calm = max(touching > N * 0.4 ? 0.25 : 0, this.time > 2.5 ? min(0.6, (this.time - 2.5) * 0.3) : 0);
    if (calm > 0) for (let i = 0; i < N; i++) o[i].lerp(p[i], calm);
    this.time += STEP;
    // Quieto: nada se mueve, o (pasados 3 s) el torso ya no se mueve aunque un pie siga apoyado en
    // la esquina de un muro.
    let torso = 0;
    for (const i of [PELVIS, NECK, SH, SH + 1, HIP, HIP + 1]) torso = max(torso, abs(p[i].x - o[i].x) + abs(p[i].y - o[i].y) + abs(p[i].z - o[i].z));
    const quiet = moved < (this.time > 4 ? 0.012 : 0.004) || (this.time > 3 && torso < 0.006);
    this.still = quiet ? this.still + STEP : 0;
    if (this.still > 0.6 || this.time > LIFE) this.asleep = true;
  }
  // Rodillas hacia adelante y codos hacia atrás: si la articulación quedó del lado imposible, se
  // la refleja sobre la línea del miembro.
  hinges() {
    const p = this.p;
    const fwd = frame(q1, p[PELVIS], p[NECK], p[SH], p[SH + 1]);
    const ahead = v1.set(0, 0, -1).applyQuaternion(fwd).clone();
    for (let i = 0; i < 2; i++) {
      this.hinge(HIP + i, KN + i, FT + i, ahead, 1);
      this.hinge(SH + i, EL + i, HA + i, ahead, -1);
    }
  }
  hinge(a, m, z, ahead, sign) {
    const p = this.p,
      line = v2.subVectors(p[z], p[a]),
      len2 = line.lengthSq() || 1;
    const t = v3.subVectors(p[m], p[a]).dot(line) / len2;
    const foot = new T.Vector3().copy(p[a]).addScaledVector(line, t);
    const off = v3.subVectors(p[m], foot);
    const side = off.dot(ahead) * sign;
    if (side < -0.03) p[m].addScaledVector(ahead, -off.dot(ahead) * 0.6);
  }
  collide() {
    const { p, o } = this;
    for (let i = 0; i < N; i++) {
      const a = p[i],
        r = RADIUS[i];
      this.ground[i] = 0;
      // Casas, muros, rocas y árboles: el tramo recorrido no puede atravesarlos.
      const list = nearby(a.x, a.z);
      if (list.length) {
        const b = o[i];
        for (const s of list) {
          if (abs(a.x - s.x) > s.w / 2 + 1 || abs(a.z - s.z) > s.d / 2 + 1 || a.y > s.y + s.h + 1.5) continue;
          const hit = segmentHit(s, b.x, b.y, b.z, a.x, a.y, a.z);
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
  root.userData.ragdoll = body;
  active.push(body);
  // Tope de cuerpos en movimiento: el más viejo se asienta de una vez.
  const moving = active.filter((b) => !b.asleep);
  if (moving.length > MAX) moving[0].settle();
  return body;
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
export function updateRagdolls(dt) {
  for (const body of active) {
    body.update(dt);
    if (body.root.visible) body.apply();
  }
}

export const ragdollOf = (root) => root?.userData?.ragdoll || null;
export const activeRagdolls = () => active.filter((b) => !b.asleep).length;
export { Body as RagdollBody };
