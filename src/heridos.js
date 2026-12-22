// Posturas de los heridos en el piso. Cada una da la cadera, el torso, la cabeza, las manos, los pies
// y el arma caída, en el sistema del soldado; soldier.js resuelve codos y rodillas y las mezcla con
// lo que estaba haciendo, así pasa de estar parado a caer sin saltos.
import * as T from 'three';
import { slopeOf, BACK, ELBOW, SIDE, SIT, CRAWL, LEG, kindOfFall, sideOfFall, wallOfFall, SEAT_BACK } from './caidos.js';
const { sin, cos, max } = Math;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  AX = V(1, 0, 0),
  AY = V(0, 1, 0),
  AZ = V(0, 0, 1),
  tmp = new T.Quaternion(),
  off = V();
// Giro del cuerpo: yaw en el mundo, pitch (90° boca arriba, -90° boca abajo), roll sobre el eje del
// cuerpo y lean hacia un costado.
const turn = (q, yaw, pitch, roll = 0, lean = 0) =>
  q.setFromAxisAngle(AY, yaw).multiply(tmp.setFromAxisAngle(AX, pitch)).multiply(tmp.setFromAxisAngle(AY, roll)).multiply(tmp.setFromAxisAngle(AZ, lean));
const limb = () => ({ pos: V(), q: new T.Quaternion(), pole: V() });
export const fallen = () => ({ hip: V(), hipQ: new T.Quaternion(), chest: V(), chestQ: new T.Quaternion(), faceQ: new T.Quaternion(), feet: [limb(), limb()], hands: [limb(), limb()], gun: V(), gunQ: new T.Quaternion(), noGrip: true });
const flip = (v) => ((v.x = -v.x), v),
  flipQ = (q) => ((q.y = -q.y), (q.z = -q.z), q);
// fall: byte del estado; t: reloj; quirk: desfase propio. out: lo que devuelve fallen().
// pack: cuánto levanta la espalda la mochila de la clase.
export function fallPose(fall, t, quirk, out, pack = 0) {
  const kind = kindOfFall(fall),
    side = sideOfFall(fall),
    { hip, hipQ, chest, chestQ, faceQ, feet, hands, gun, gunQ } = out,
    // Respira agitado, y cada tanto un quejido lo encoge.
    air = sin(t * 2.6 + quirk),
    ache = max(0, sin(t * 0.73 + quirk * 3)) ** 6,
    slow = sin(t * 0.9 + quirk);
  // near: la pierna y el brazo del lado izquierdo (0) y derecho (1) antes de espejar.
  const foot = (i, x, y, z, yaw, pitch, px, py, pz, roll = 0) => {
      feet[i].pos.set(x, y, z);
      turn(feet[i].q, yaw, pitch, 0, roll);
      feet[i].pole.set(px, py, pz);
    },
    // Mano en el piso o en el aire.
    hand = (i, x, y, z, yaw, pitch, px, py, pz, roll = 0) => {
      hands[i].pos.set(x, y, z);
      turn(hands[i].q, yaw, pitch, 0, roll);
      hands[i].pole.set(px, py, pz);
    },
    // Mano apoyada en el torso: el lugar y el giro son los del pecho.
    onChest = (i, x, y, z, yaw, pitch, roll, px, py, pz) => {
      hands[i].pos.set(x, y, z).applyQuaternion(chestQ).add(chest);
      turn(hands[i].q, yaw, pitch, 0, roll).premultiply(chestQ);
      hands[i].pole.set(px, py, pz);
    },
    spine = (lift = 0.03) => chest.copy(off.set(0, 0.021, 0).applyQuaternion(hipQ)).add(hip).add(off.set(0, lift, 0));
  if (kind === BACK) {
    hip.set(0, 0.165, 0.12);
    turn(hipQ, 0, 1.5, 0.05);
    spine(0.09);
    turn(chestQ, 0.1, 1.38 - 0.02 * air - 0.12 * ache, 0.06);
    turn(faceQ, 0.3 * slow, 1.2 - 0.25 * ache, 0.1);
    onChest(0, 0.03, 0.33, -0.235, -1.25, 0.5, 0.2, -1, -0.15, 0.2);
    onChest(1, -0.02, 0.25, -0.225, 1.2, 0.45, -0.2, 1, -0.15, 0.2);
    foot(0, -0.2, 0.1, -0.36 - 0.05 * ache, 0.15, 0, -0.3, 1, -0.2);
    foot(1, 0.25, 0.1, -0.68, -0.45, 1.36, 0.4, 1, 0);
    gun.set(0.62, 0.05, 0.25);
  } else if (kind === ELBOW) {
    hip.set(0, 0.16, 0.1);
    turn(hipQ, 0, 1.36, 0.1);
    spine(0.04);
    turn(chestQ, 0.16, 0.98 - 0.03 * air - 0.08 * ache, 0.12, -0.12);
    turn(faceQ, 0.25 + 0.35 * slow, 0.36 - 0.25 * ache, 0, -0.16);
    onChest(0, 0.03, 0.17, -0.225, -1.25, 0.5, 0.2, -1, -0.5, 0.1);
    hand(1, 0.33, 0.06, 0.18, -0.35, 0, 0.5, -1, 0.75);
    foot(0, -0.19, 0.1, -0.4 - 0.05 * ache, 0.12, 0, -0.25, 1, -0.2);
    foot(1, 0.24, 0.1, -0.7, -0.5, 1.36, 0.4, 1, 0);
    gun.set(0.66, 0.05, 0.1);
  } else if (kind === SIDE) {
    // Sobre el costado izquierdo, mirando a la izquierda, con las rodillas al pecho.
    hip.set(0.1, 0.19, 0.2);
    turn(hipQ, -0.12, 1.54, 1.36);
    spine(0);
    turn(chestQ, -0.42 - 0.08 * ache, 1.5, 1.3);
    turn(faceQ, -0.62 - 0.12 * ache, 1.5, 1.38, 0.1);
    onChest(0, 0.05, 0.2, -0.27, -1.1, 0.5, 0.1, -1, 0.1, 0.4);
    onChest(1, -0.03, 0.14, -0.25, 1.1, 0.4, -0.1, -1, 0.7, 0);
    foot(0, -0.12, 0.09, -0.32 + 0.06 * ache, 1.45, 1.5, -1, 0.05, -0.1);
    foot(1, -0.05, 0.2, -0.4 + 0.04 * ache, 1.45, 1.4, -1, 0.25, -0.35);
    gun.set(-0.62, 0.05, -0.05);
  } else if (kind === SIT) {
    const wall = wallOfFall(fall),
      back = wall ? wall - SEAT_BACK : 0;
    hip.set(0, 0.15, 0.06 + back);
    turn(hipQ, 0, 0.42);
    spine(0.02);
    if (wall) {
      turn(chestQ, 0.05, 0.2 - 0.03 * air + 0.03 * ache, 0, 0.1);
      turn(faceQ, 0.2 * slow, -0.38 - 0.12 * air * 0.3 + 0.55 * ache, 0, 0.16);
      onChest(1, 0.02, 0.14, -0.25, 1.15, 0.4, -0.2, 1, -0.6, 0.2);
      hand(0, -0.36, 0.07, 0.02 + back, 0.3, 0, -0.6, 0.1, 1);
    } else {
      turn(chestQ, -0.12, 0.5 - 0.03 * air - 0.06 * ache, 0, -0.1);
      turn(faceQ, 0.3 * slow, -0.12 + 0.4 * ache, 0, -0.1);
      onChest(0, 0.02, 0.15, -0.235, -1.2, 0.45, 0.2, -1, -0.6, 0.1);
      hand(1, 0.33, 0.06, 0.5, -0.6, 0, 1, 0.3, 0.7);
    }
    foot(0, -0.17, 0.1, -0.44 + back - 0.05 * ache, 0.1, 0, -0.25, 1, -0.3);
    foot(1, 0.2, 0.1, -0.76 + back, -0.4, 1.34, 0.3, 1, 0);
    gun.set(0.52, 0.05, -0.25);
  } else if (kind === CRAWL) {
    // El brazo se estira, clava los dedos y tira; no llega a mover el cuerpo.
    const pull = 0.5 - 0.5 * cos(t * 1.15 + quirk),
      try1 = pull * pull * (3 - 2 * pull);
    hip.set(0, 0.15, 0.22 - 0.03 * try1);
    turn(hipQ, 0.08 * (try1 - 0.5), -1.5, 0.08);
    spine(0);
    turn(chestQ, 0.1 * (0.5 - try1), -1.36 + 0.05 * try1, -0.1);
    turn(faceQ, 0.25 * slow, -0.75 + 0.35 * try1, 0, 0.12);
    hand(1, 0.27, 0.05 + 0.05 * try1 * (1 - try1) * 4, -0.86 + 0.24 * (1 - try1), -0.2, 0, 1, 0.25, 0.3);
    hand(0, -0.34, 0.05, -0.36, 0.7, 0, -1, 0.25, 0.5);
    foot(0, -0.2, 0.19, 1.04, 0, 0, -1, 0.1, -0.35);
    turn(feet[0].q, 0.35, -1.45);
    foot(1, 0.42, 0.19, 0.86 - 0.12 * try1, 0, 0, 1, 0.12, -0.7);
    turn(feet[1].q, -1.0, -1.35);
    gun.set(0.66, 0.05, -0.5);
  } else {
    // LEG: encogido boca arriba, con las dos manos en la canilla.
    const pain = 0.05 * slow + 0.07 * ache;
    hip.set(0.02, 0.165, 0.12);
    turn(hipQ, 0, 1.62, 0.12);
    spine(0.05);
    turn(chestQ, 0.05 + 0.08 * slow, 1.1 - 0.03 * air - 0.12 * ache, 0.14);
    turn(faceQ, 0.12 * slow, 0.62 - 0.3 * ache, 0.1);
    foot(0, -0.15 + pain, 0.36, -0.36, 0.1, 0.5, -0.12, 1, 0.75);
    foot(1, 0.25, 0.1, -0.68, -0.45, 1.36, 0.4, 1, 0);
    hand(0, -0.23 + pain, 0.45, -0.16, -0.5, 0.5, -1, -0.5, 0.4, 0.4);
    hand(1, -0.07 + pain, 0.42, -0.18, 0.7, 0.5, 0.9, -0.6, 0.3, -0.4);
    gun.set(0.64, 0.05, 0.1);
  }
  if (kind === BACK || kind === ELBOW || kind === LEG) {
    chest.y += pack;
    for (const h of hands) if (h.pos.y > 0.15) h.pos.y += pack;
  }
  // Una pierna o la otra más abierta, para que dos en la misma postura no se vean calcados.
  feet[1].pos.x += 0.06 * sin(quirk * 5);
  gunQ.setFromEuler(new T.Euler(-0.05, 0.4 + 0.9 * sin(quirk * 2.3), 1.5, 'YXZ'));
  if (side < 0) {
    for (const v of [hip, chest, gun]) flip(v);
    for (const q of [hipQ, chestQ, faceQ]) flipQ(q);
    for (const pair of [feet, hands]) {
      for (const l of pair) flip(l.pos), flip(l.pole), flipQ(l.q);
      pair.reverse();
    }
  }
  return out;
}
// Inclina un cuerpo tendido con la pendiente, así apoya entero en vez de quedar mitad enterrado.
const slopeN = V(),
  slopeQ = new T.Quaternion(),
  flatQ = new T.Quaternion(),
  UPWARD = V(0, 1, 0);
export function layDown(root, p, k) {
  if (!(k > 0)) return;
  const n = slopeOf(p);
  root.quaternion.premultiply(slopeQ.setFromUnitVectors(UPWARD, slopeN.set(n.x, n.y, n.z)).slerp(flatQ, 1 - k));
  root.position.y += k * n.up;
}
