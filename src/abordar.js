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
