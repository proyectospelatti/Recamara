// Manos con guante: una malla con huesos (herramientas/manos/armar.mjs) que se cierra sobre lo que agarra.
// La izquierda es la derecha espejada. Las posturas salen de agarres.js.
import * as T from 'three';
import data from './manos.bin';
import { ARMAS, COMUNES } from './agarres.js';
import { REST, solve, local, OFFSET, PARENT } from './huesos.js';
const MM = 0.001,
  levels = [];
function open(level) {
  if (levels[level]) return levels[level];
  const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    head = new Uint32Array(buf, 0, 4);
  let o = 16;
  for (let l = 0; l < 2; l++) {
    const n = head[l * 2],
      m = head[l * 2 + 1],
      take = (Kind, count) => {
        const a = new Kind(buf, o, count);
        o += a.byteLength;
        return a;
      },
      p = take(Int16Array, n * 4),
      u = take(Int16Array, n * 2),
      nn = take(Int8Array, n * 4),
      c = take(Uint8Array, n * 4),
      w = take(Uint8Array, n * 4),
      b = take(Uint8Array, n * 4),
      id = take(Uint16Array, m);
    if (m % 2) o += 2;
    const pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = (p[i * 4 + k] / 64) * MM;
        nor[i * 3 + k] = nn[i * 4 + k] / 127;
        col[i * 3 + k] = (c[i * 4 + k] / 255) ** 2;
      }
      uv[i * 2] = u[i * 2] / 4096;
      uv[i * 2 + 1] = u[i * 2 + 1] / 4096;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setAttribute('dye', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(b), 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(new Uint8Array(w), 4, true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(id), 1));
    levels[l] = g;
  }
  return levels[level];
}
const unpack = ([p, q, d, t]) => ({
  p: new T.Vector3(...p).multiplyScalar(MM),
  q: new T.Quaternion(...q).normalize(),
  bones: local({ dedos: [0, 1, 2, 3].map((i) => d.slice(i * 4, i * 4 + 4)), pulgar: t }),
});
const cache = new Map();
// name: 'suelta', 'cargador', 'vertical', 'cuchillo', o [arma, 'd' o 'i'].
export function gripOf(name) {
  const key = String(name);
  if (!cache.has(key)) cache.set(key, unpack(Array.isArray(name) ? (ARMAS[name[0]] || ARMAS[0])[name[1]] : COMUNES[name]));
  return cache.get(key);
}
const ONE = new T.Vector3(1, 1, 1);
let inverses = null;
const restInverses = () => {
  if (!inverses) {
    const { P, Q } = solve(REST);
    inverses = P.map((p, i) => new T.Matrix4().compose(p.multiplyScalar(MM), Q[i], ONE).invert());
  }
  return inverses.map((m) => m.clone());
};
// Fin del puño y hacia dónde sigue el antebrazo, en el espacio del agarre.
const END = 0.036;
export function cuffOf(grip, left, at, out) {
  out.set(0, 0, 1).applyQuaternion(grip.q);
  at.copy(grip.p).addScaledVector(out, END);
  if (left) (at.x *= -1), (out.x *= -1);
}
// Mano animada (primera persona). grab(postura, dt, rapidez) la lleva hacia esa postura.
export function makeHand(material, left) {
  const root = new T.Group(),
    wrist = new T.Group(),
    bones = OFFSET.map((o, i) => {
      const b = new T.Bone();
      b.position.copy(o).multiplyScalar(MM);
      return b;
    });
  bones.forEach((b, i) => PARENT[i] >= 0 && bones[PARENT[i]].add(b));
  const mesh = new T.SkinnedMesh(open(0), material);
  wrist.add(bones[0], mesh);
  root.add(wrist);
  if (left) root.scale.x = -1;
  mesh.frustumCulled = false;
  mesh.bind(new T.Skeleton(bones, restInverses()), new T.Matrix4());
  const now = { p: new T.Vector3(), q: new T.Quaternion(), bones: bones.map(() => new T.Quaternion()) };
  let fresh = true;
  root.userData.now = now;
  root.userData.grab = (grip, k = 1) => {
    if (fresh) (k = 1), (fresh = false);
    now.p.lerp(grip.p, k);
    now.q.slerp(grip.q, k);
    wrist.position.copy(now.p);
    wrist.quaternion.copy(now.q);
    for (let i = 1; i < 16; i++) bones[i].quaternion.copy(now.bones[i].slerp(grip.bones[i], k));
  };
  root.userData.cuff = (at, out) => cuffOf(now, left, at, out);
  // Un dedo más o menos doblado por encima de la postura (el índice en el gatillo).
  root.userData.flex = (bone, rad) => bones[bone].rotateX(-rad);
  return root;
}
// Mano quieta en una postura, ya horneada: para los soldados y los agarres fijos.
const baked = new Map();
export function stillHand(name, left, detail) {
  const key = name + '|' + left + '|' + detail;
  if (baked.has(key)) return baked.get(key);
  const from = open(detail ? 0 : 1),
    grip = gripOf(name),
    pose = OFFSET.map(() => new T.Matrix4()),
    inv = restInverses(),
    base = new T.Matrix4().compose(grip.p, grip.q, ONE),
    at = new T.Matrix4();
  OFFSET.forEach((o, i) => {
    at.compose(o.clone().multiplyScalar(MM), grip.bones[i], ONE);
    pose[i].multiplyMatrices(PARENT[i] < 0 ? base : pose[PARENT[i]], at);
  });
  const M = pose.map((m, i) => new T.Matrix4().multiplyMatrices(m, inv[i])),
    g = new T.BufferGeometry(),
    { position, normal, skinIndex, skinWeight } = from.attributes,
    n = position.count,
    P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    v = new T.Vector3(),
    t = new T.Vector3(),
    s = new T.Vector3();
  for (let i = 0; i < n; i++) {
    for (const [src, dst, dir] of [[position, P, 0], [normal, N, 1]]) {
      v.fromBufferAttribute(src, i);
      s.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w) s.addScaledVector(dir ? t.copy(v).transformDirection(M[skinIndex.getComponent(i, k)]) : t.copy(v).applyMatrix4(M[skinIndex.getComponent(i, k)]), w);
      }
      if (dir) s.normalize();
      dst[i * 3] = left ? -s.x : s.x;
      dst[i * 3 + 1] = s.y;
      dst[i * 3 + 2] = s.z;
    }
  }
  g.setAttribute('position', new T.BufferAttribute(P, 3));
  g.setAttribute('normal', new T.BufferAttribute(N, 3));
  for (const k of ['color', 'uv', 'dye']) g.setAttribute(k, from.attributes[k]);
  const id = from.index.array.slice();
  if (left) for (let i = 0; i < id.length; i += 3) [id[i + 1], id[i + 2]] = [id[i + 2], id[i + 1]];
  g.setIndex(new T.BufferAttribute(id, 1));
  baked.set(key, g);
  return g;
}
