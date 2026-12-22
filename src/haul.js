import * as T from 'three';
import { glove, cloth, CUFF, CUFF_OUT } from './gloves.js';
import { sleeve } from './sleeve.js';
// Brazos en primera persona al arrastrar a un herido: las dos manos van a las correas del chaleco,
// del lado de la cabeza, y los brazos se estiran o se doblan según a dónde se mire.
const V = (...a) => new T.Vector3(...a);
let rig = null,
  mix = 0;
const at = V(), wrist = V(), out = V(), shoulder = V(), side = V(), inv = new T.Matrix4();
function build() {
  rig = new T.Group();
  rig.arms = [-1, 1].map((s) => {
    const hand = glove('support', true),
      holder = new T.Group(),
      arm = sleeve(cloth(), 60, 22);
    // La mano derecha es la izquierda en espejo.
    hand.scale.x = s < 0 ? 1 : -1;
    holder.add(hand);
    rig.add(holder, arm);
    return { s, hand, holder, arm };
  });
  rig.traverse((o) => (o.frustumCulled = false));
}
// cam: cámara; body: {x, y, z} del herido o null; k: balanceo del paso.
export function haulArms(scene, cam, body, dt, t, moving) {
  mix += ((body ? 1 : 0) - mix) * (1 - Math.exp(-dt * 9));
  if (mix < 0.02 || !body) {
    if (rig) rig.visible = false;
    return;
  }
  if (!rig) build();
  if (rig.parent !== scene) scene.add(rig);
  rig.visible = true;
  rig.position.copy(cam.position);
  rig.quaternion.copy(cam.quaternion);
  rig.updateMatrix();
  inv.copy(rig.matrix).invert();
  const dx = cam.position.x - body.x,
    dz = cam.position.z - body.z,
    l = Math.hypot(dx, dz) || 1,
    pull = moving ? 0.025 * Math.sin(t * 7) : 0;
  side.set(-dz / l, 0, dx / l);
  for (const { s, hand, holder, arm } of rig.arms) {
    // Correas de los hombros, a medio metro del centro del cuerpo hacia quien arrastra.
    at.set(body.x + (dx / l) * (0.62 + pull), body.y + 0.42 + Math.abs(pull), body.z + (dz / l) * (0.62 + pull)).addScaledVector(side, -s * 0.17).applyMatrix4(inv);
    shoulder.set(s * 0.21, -0.27 - 0.25 * (1 - mix), 0.06);
    // Un poco más arriba y adelante de lo real, para que los brazos se vean sin mirar al piso.
    if (at.z < 0) at.lerp(wrist.set(s * (0.12 + 0.015 * Math.sin(t * 3.5)), -0.205 + pull * 0.6, -0.64), 0.88);
    at.sub(shoulder);
    if (at.length() > 0.7) at.setLength(0.7);
    at.add(shoulder);
    holder.position.copy(at);
    // La muñeca apunta al hombro: la mano queda estirada en la línea del brazo.
    out.copy(shoulder).sub(at).normalize();
    wrist.copy(CUFF_OUT);
    if (s > 0) wrist.x *= -1;
    holder.quaternion.setFromUnitVectors(wrist, out);
    holder.updateMatrix();
    wrist.copy(CUFF);
    if (s > 0) wrist.x *= -1;
    wrist.applyMatrix4(holder.matrix);
    out.copy(CUFF_OUT);
    if (s > 0) out.x *= -1;
    out.applyQuaternion(holder.quaternion);
    arm.userData.pose(wrist, out, shoulder, s);
  }
}
