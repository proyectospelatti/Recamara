// Pasa la postura de la subida (subida.js, en el marco del vehículo) al soldado que se dibuja: lo ubica
// por la cadera y deja los pies clavados donde apoyan, incline como incline el vehículo.
import * as T from 'three';
const { sin, cos } = Math,
  smooth = (u) => ((u = Math.max(0, Math.min(1, u))), u * u * (3 - 2 * u)),
  UP = new T.Vector3(0, 1, 0),
  turn = new T.Quaternion(),
  level = new T.Quaternion(),
  at = new T.Vector3(),
  HIP = 0.936;
export function boardRoot(root, pos, quat, carYaw, pose) {
  // Afuera está parado derecho en el piso; a medida que sube toma la inclinación de la chapa.
  level.setFromAxisAngle(UP, carYaw).slerp(quat, smooth(pose.u / 0.35));
  root.position.copy(at.set(pose.hip[0], pose.hip[1] - HIP, pose.hip[2]).applyQuaternion(level)).add(pos);
  root.quaternion.copy(level).multiply(turn.setFromAxisAngle(UP, pose.yaw));
  const c = cos(pose.yaw),
    s = sin(pose.yaw),
    foot = (f) => {
      const x = f.x - pose.hip[0], z = f.z - pose.hip[2];
      return { x: x * c - z * s, y: f.y - pose.hip[1] + HIP, z: x * s + z * c, yaw: f.yaw - pose.yaw, air: f.air };
    };
  return { w: smooth(pose.e / 0.16), lean: pose.lean, bank: pose.bank, look: pose.look, u: pose.u, feet: [foot(pose.L), foot(pose.R)] };
}

// Puertas, escotillas y rampas: eje y giro de cada pieza. La rueda de auxilio del 4×4 va en un brazo que
// se abre para el lado del que sube (gate): así queda libre la entrada de atrás.
const SWING = { doorL: ['y', -1.2], doorR: ['y', 1.2], driverHatch: ['x', 1.9], ramp: ['x', 2.0] },
  GATE = { x: 0.5, z: 2.36, swing: 1.9 };
export function swingPart(obj, part, open) {
  if (!obj) return;
  if (part.startsWith('gate')) {
    const o = obj.children.find((m) => m.name === 'loose' && m.userData.loose === 1);
    if (!o) return;
    const home = (o.userData.home ??= o.position.clone()),
      side = part === 'gateL' ? -1 : 1,
      a = side * GATE.swing * open,
      x = home.x - side * GATE.x,
      z = home.z - GATE.z;
    // La rueda va de costado contra la cola: gira desde ahí y ahí vuelve (antes quedaba cruzada al cerrarse).
    o.rotation.y = (o.userData.rest ??= o.rotation.y) + a;
    o.position.set(side * GATE.x + x * cos(a) + z * sin(a), home.y, GATE.z - x * sin(a) + z * cos(a));
    return;
  }
  const door = obj.getObjectByName(part);
  if (door) door.rotation[SWING[part][0]] = SWING[part][1] * open;
  if (part === 'ramp') {
    const dark = obj.getObjectByName('rampDark');
    if (dark) dark.visible = open > 0.03;
  }
}
