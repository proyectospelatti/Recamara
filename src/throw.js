// Lanzamiento de granada: la misma cuenta para el servidor y para la trayectoria que se dibuja
// al mantener apretado, así cae exactamente donde se ve.
import { obstacleDistance } from './collision.js';
import { GRENADE, stepGrenade } from './shared.js';
const { sin, cos, max, min } = Math;
// Cuánto tarda en salir de la mano, y en qué punto del gesto (0 a 1) empieza al soltar.
export const THROW = { total: 1.05, from: 0.78, leave: 0.2, soft: 7.6 };
// eye: {x, y, z} de los ojos; move: velocidad del que la tira {vx, vz}.
export function launch(eye, yaw, pitch, soft = false, move = null) {
  const dx = -sin(yaw) * cos(pitch),
    dy = sin(pitch),
    dz = -cos(yaw) * cos(pitch);
  // Sale de la mano izquierda, adelantada; si hay una pared pegada, más cerca del cuerpo.
  const sx = -cos(yaw),
    sz = sin(yaw),
    side = max(0, min(0.2, obstacleDistance(eye.x, eye.y, eye.z, sx, 0, sz, 0.3) - 0.1)),
    x = eye.x + sx * side,
    y = eye.y - (soft ? 0.32 : 0.06),
    z = eye.z + sz * side,
    reach = max(0, min(0.5, obstacleDistance(x, y, z, dx, dy, dz, 0.6) - 0.1)),
    v = soft ? THROW.soft : GRENADE.speed;
  return {
    x: x + dx * reach,
    y: y + dy * reach,
    z: z + dz * reach,
    // Se corrige hacia el centro: a unos metros pasa por la mira.
    vx: dx * v - sx * side * (soft ? 0.6 : 0.9) + (move?.vx || 0) * 0.6,
    vy: dy * v + (soft ? 2.2 : 2.6),
    vz: dz * v - sz * side * (soft ? 0.6 : 0.9) + (move?.vz || 0) * 0.6,
  };
}
// Recorrido hasta que explota o se queda quieta: puntos [x, y, z] cada tanto y dónde termina.
export function preview(g, out, every = 2) {
  out.length = 0;
  const q = { ...g, bounced: 0 };
  let first = null;
  for (let i = 0, n = GRENADE.fuse * 30; i < n; i++) {
    if (i % every === 0) out.push([q.x, q.y, q.z]);
    const b = q.bounced;
    stepGrenade(q, 1 / 30);
    if (q.bounced > b && !first) first = [q.x, q.y, q.z];
    if (q.bounced && q.vx * q.vx + q.vz * q.vz < 0.2) break;
  }
  out.end = [q.x, q.y, q.z];
  out.hit = first;
  return out;
}
