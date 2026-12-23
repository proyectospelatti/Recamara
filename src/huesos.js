// Esqueleto de la mano derecha, en milímetros. Origen en la muñeca; los dedos van hacia -Z, el dorso mira a +Y,
// la palma a -Y y el pulgar queda en -X. La izquierda es la misma, espejada en X.
import * as T from 'three';
const V = (...a) => new T.Vector3(...a);
export const RAD = Math.PI / 180;
// base: nudillo; len: falanges; r: radio en cada articulación y en la punta; splay: abertura natural.
export const FINGERS = [
  { name: 'indice', base: V(-27, 3, -90), len: [43, 27, 19], r: [11, 10.3, 9.6, 8.2], splay: 5 },
  { name: 'medio', base: V(-8.5, 5.5, -95), len: [47, 31, 20], r: [11.3, 10.6, 9.8, 8.4], splay: 1 },
  { name: 'anular', base: V(10.5, 3.5, -90), len: [43, 29, 20], r: [10.9, 10.2, 9.5, 8.1], splay: -4 },
  { name: 'menique', base: V(27.5, -1.5, -80), len: [34, 22, 18], r: [10, 9.3, 8.6, 7.4], splay: -10 },
];
export const THUMB = { base: V(-22, -8, -20), len: [44, 34, 22], r: [15.5, 13, 11.6, 9.4], dir: V(-0.66, -0.3, -0.69), pad: V(0.72, -0.62, -0.32) };
// Marco del pulgar: -Z a lo largo, -Y hacia la yema.
export const thumbFrame = (() => {
  const z = THUMB.dir.clone().normalize().negate(),
    y = THUMB.pad.clone().addScaledVector(z, -THUMB.pad.dot(z)).normalize().negate(),
    x = y.clone().cross(z);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
})();
// Postura: por dedo [abrir, doblar nudillo, medio, punta] y pulgar [doblar, abrir, girar, medio, punta], en grados.
export const REST = { dedos: [[0, 32, 42, 26], [0, 32, 42, 26], [0, 32, 42, 26], [0, 32, 42, 26]], pulgar: [6, 0, 0, 16, 18] };
export const OPEN = { dedos: [[0, 8, 12, 8], [0, 8, 12, 8], [0, 10, 14, 8], [0, 12, 16, 10]], pulgar: [0, 0, 0, 6, 6] };
const e = new T.Euler(),
  X = V(1, 0, 0);
// 16 huesos: 0 la palma, 1-3 índice, 4-6 medio, 7-9 anular, 10-12 meñique, 13-15 pulgar. Devuelve rotaciones locales.
export function local(pose) {
  const out = [new T.Quaternion()];
  FINGERS.forEach((f, i) => {
    const [a, m, p, d] = pose.dedos[i];
    out.push(new T.Quaternion().setFromEuler(e.set(-m * RAD, (f.splay + a) * RAD, 0, 'YXZ')));
    out.push(new T.Quaternion().setFromAxisAngle(X, -p * RAD), new T.Quaternion().setFromAxisAngle(X, -d * RAD));
  });
  const [f, a, g, m, d] = pose.pulgar;
  out.push(thumbFrame.clone().multiply(new T.Quaternion().setFromEuler(e.set(-f * RAD, a * RAD, g * RAD, 'YXZ'))));
  out.push(new T.Quaternion().setFromAxisAngle(X, -m * RAD), new T.Quaternion().setFromAxisAngle(X, -d * RAD));
  return out;
}
export const PARENT = [-1, 0, 1, 2, 0, 4, 5, 0, 7, 8, 0, 10, 11, 0, 13, 14];
export const OFFSET = [V(0, 0, 0)];
for (const f of [...FINGERS, THUMB]) OFFSET.push(f.base.clone(), V(0, 0, -f.len[0]), V(0, 0, -f.len[1]));
export const chainOf = (i) => (i < 4 ? FINGERS[i] : THUMB);
// Posición y giro de cada hueso en el espacio de la mano.
export function solve(pose) {
  const q = local(pose),
    P = [],
    Q = [];
  for (let i = 0; i < 16; i++) {
    const k = PARENT[i];
    if (k < 0) P.push(OFFSET[i].clone()), Q.push(q[i]);
    else P.push(OFFSET[i].clone().applyQuaternion(Q[k]).add(P[k])), Q.push(Q[k].clone().multiply(q[i]));
  }
  return { P, Q };
}
// Eje de cada dedo como lista de tramos [desde, hasta, radio, radio].
export function axes(pose) {
  const { P, Q } = solve(pose);
  return [0, 1, 2, 3, 4].map((i) => {
    const c = chainOf(i),
      b = 1 + i * 3,
      tip = V(0, 0, -c.len[2]).applyQuaternion(Q[b + 2]).add(P[b + 2]);
    return [
      [P[b], P[b + 1], c.r[0], c.r[1]],
      [P[b + 1], P[b + 2], c.r[1], c.r[2]],
      [P[b + 2], tip, c.r[2], c.r[3]],
    ];
  });
}
