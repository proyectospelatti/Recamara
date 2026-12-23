// Vuelo de la torreta cuando detona la munición: la misma cuenta, a paso fijo, en el servidor y en cada
// cliente, para que todos la vean caer en el mismo lugar y las balas peguen en ella donde quedó.
//
// Lo que le falta a un vehículo destruido viaja en v.lost: en los blindados el primer bit dice que voló
// la torreta y los otros siete son la semilla del vuelo; en los livianos, un bit por rueda arrancada.
import { height } from './map.js';
import { axesOf, lightArmor } from './shared.js';
const { sin, cos, hypot, abs, min, max, round, PI } = Math;
export const popped = (v) => v.kind === 1 && v.hp <= 0 && ((v.lost || 0) & 1) === 1;
export const wheelGone = (v, i) => !v.kind && v.hp <= 0 && (((v.lost || 0) >> i) & 1) === 1;
// Ruedas que pierde un liviano al explotar: de una a tres.
export function lostWheels(count, rand = Math.random) {
  let mask = 0;
  for (let k = min(count, 1 + ((rand() * 3) | 0)); k > 0; ) {
    const i = (rand() * count) | 0;
    if (!((mask >> i) & 1)) (mask |= 1 << i), k--;
  }
  return mask;
}
export const STEP = 1 / 60;
const RING = 1.62;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function seeded(s) {
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Hundimiento e inclinación de los restos, igual que se los dibuja.
export function settle(v, f) {
  if (v.hp > 0) return f;
  const [down, roll] = v.kind ? [0.15, 0] : v.quad ? [0.14, 0.08] : [0.22, 0.05],
    c = cos(roll),
    s = sin(roll),
    X = f.X.map((q, i) => q * c + f.Y[i] * s),
    Y = f.Y.map((q, i) => q * c - f.X[i] * s);
  return { X, Y, Z: f.Z, s: f.s, o: [f.o[0], f.o[1] - down, f.o[2]] };
}
// El cañón apunta en el mundo: en una ladera, cuánto gira la torreta y cuánto sube el caño medidos sobre
// el piso inclinado del vehículo. Destruido, quedan como estaban.
export function gunOnDeck(v, f) {
  if (v.hp <= 0) return [v.ty || 0, v.tp || 0];
  const yaw = v.yaw + (v.ty || 0),
    tp = v.tp || 0,
    d = [-sin(yaw) * cos(tp), sin(tp), -cos(yaw) * cos(tp)];
  return [Math.atan2(-dot(d, f.X), -dot(d, f.Z)), Math.asin(max(-1, min(1, dot(d, f.Y))))];
}
// Marco de la torreta puesta en su lugar.
export function turretAxes(v, f, a = v.ty || 0) {
  const c = cos(a),
    s = sin(a);
  return { X: f.X.map((q, i) => q * c - f.Z[i] * s), Y: f.Y, Z: f.Z.map((q, i) => q * c + f.X[i] * s), s: f.s, o: f.o.map((q, i) => q + f.Y[i] * RING) };
}
const near = (q) => round(q * 20) / 20;
export function launch(v) {
  const rnd = seeded(((v.lost || 0) >> 1) * 7919 + v.id * 104729 + 17),
    at = { ...v, x: near(v.x), y: near(v.y), z: near(v.z), yaw: near(v.yaw), ty: near(v.ty || 0) },
    f = turretAxes(at, settle(at, axesOf(at))),
    a = rnd() * PI * 2,
    side = 1.8 + rnd() * 3;
  return { X: f.X, Y: f.Y, Z: f.Z, o: f.o.slice(), vel: [sin(a) * side, 11 + rnd() * 5, cos(a) * side], spin: [rnd() * 5 - 2.5, rnd() * 4 - 2, rnd() * 5 - 2.5], t: 0, hits: 0, rest: 0, tall: lightArmor(v) ? 0.78 : 1.08 };
}
function turn(A, w, ang) {
  const c = cos(ang),
    s = sin(ang);
  for (const k of ['X', 'Y', 'Z']) {
    const v = A[k],
      d = dot(v, w) * (1 - c);
    A[k] = [v[0] * c + (w[1] * v[2] - w[2] * v[1]) * s + w[0] * d, v[1] * c + (w[2] * v[0] - w[0] * v[2]) * s + w[1] * d, v[2] * c + (w[0] * v[1] - w[1] * v[0]) * s + w[2] * d];
  }
}
// Un paso del vuelo. Devuelve 1 en el momento de un golpe contra el piso.
export function advance(q) {
  if (q.rest >= 1) return 0;
  q.t += STEP;
  if (q.hits >= 2) {
    // Se acuesta sobre lo que tenía más cerca: parada, de cabeza o de costado.
    const g = height(q.o[0], q.o[2]),
      n = [height(q.o[0] - 1, q.o[2]) - height(q.o[0] + 1, q.o[2]), 2, height(q.o[0], q.o[2] - 1) - height(q.o[0], q.o[2] + 1)],
      l = hypot(...n);
    for (let i = 0; i < 3; i++) n[i] /= l;
    const up = dot(q.Y, n),
      right = dot(q.X, n),
      [axis, dir, lift] = up > 0.45 ? ['Y', 1, 0.05] : up < -0.3 ? ['Y', -1, q.tall] : ['X', right < 0 ? -1 : 1, q.tall > 1 ? 1.18 : 0.98],
      v = q[axis].map((c) => c * dir),
      w = [v[1] * n[2] - v[2] * n[1], v[2] * n[0] - v[0] * n[2], v[0] * n[1] - v[1] * n[0]],
      s = hypot(...w),
      ang = Math.atan2(s, dot(v, n)),
      k = min(1, STEP / max(STEP, 0.42 * (1 - q.rest)));
    if (s > 1e-5) turn(q, w.map((c) => c / s), ang * k);
    q.o[1] += (g + lift - q.o[1]) * k;
    q.rest = min(1, q.rest + STEP / 0.42);
    return 0;
  }
  q.vel[1] -= 9.81 * STEP;
  for (let i = 0; i < 3; i++) q.o[i] += q.vel[i] * STEP;
  const w = hypot(...q.spin);
  if (w > 1e-4) turn(q, q.spin.map((c) => c / w), w * STEP);
  const g = height(q.o[0], q.o[2]) + 0.55;
  if (q.o[1] < g && q.vel[1] < 0) {
    q.o[1] = g;
    q.hits++;
    q.vel = [q.vel[0] * 0.3, abs(q.vel[1]) * 0.18 + 1.2, q.vel[2] * 0.3];
    q.spin = q.spin.map((c) => c * 0.35);
    return 1;
  }
  return 0;
}
// Dónde queda. Se calcula una sola vez por vuelo.
const done = new Map();
export function resting(v) {
  const key = v.lost * 1e4 + near(v.x) * 100 + near(v.z),
    was = done.get(v.id);
  if (was?.key === key) return was.f;
  const q = launch(v);
  for (let i = 0; i < 900 && q.rest < 1; i++) advance(q);
  const f = { X: q.X, Y: q.Y, Z: q.Z, s: [1, 1, 1], o: q.o };
  done.set(v.id, { key, f });
  return f;
}
