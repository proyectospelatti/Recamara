import * as T from 'three';
import { glove, cloth, cuffAt, CUFF_L as CUFF, CUFF_L_OUT as CUFF_OUT } from './gloves.js';
import { sleeve } from './sleeve.js';
// Brazos en primera persona al arrastrar a un herido: las dos manos van a las correas del chaleco,
// del lado de la cabeza, y los brazos se estiran o se doblan según a dónde se mire.
const V = (...a) => new T.Vector3(...a);
let rig = null,
  mix = 0;
const at = V(), wrist = V(), out = V(), shoulder = V(), side = V(), inv = new T.Matrix4();
const [railCuff, railOut] = cuffAt('vertical', true);
function build(rail = false) {
  rig = new T.Group();
  rig.arms = [-1, 1].map((s) => {
    const hand = glove(rail ? 'vertical' : 'cargador', true, true),
      holder = new T.Group(),
      arm = sleeve(cloth(), 60, 22);
    // La mano derecha es la izquierda en espejo.
    hand.scale.x = s < 0 ? 1 : -1;
    holder.add(hand);
    rig.add(holder, arm);
    return { s, hand, holder, arm, rail };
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
    reachTo({ s, hand, holder, arm });
  }
}

// Estira un brazo hasta "at" (en el marco de la cámara), sin pasarse de su largo.
function reachTo({ s, holder, arm, rail }) {
  at.sub(shoulder);
  if (at.length() > 0.7) at.setLength(0.7);
  at.add(shoulder);
  holder.position.copy(at);
  // La muñeca apunta al hombro: la mano queda estirada en la línea del brazo.
  out.copy(shoulder).sub(at).normalize();
  wrist.copy(rail ? railOut : CUFF_OUT);
  if (s > 0) wrist.x *= -1;
  holder.quaternion.setFromUnitVectors(wrist, out);
  holder.updateMatrix();
  wrist.copy(rail ? railCuff : CUFF);
  if (s > 0) wrist.x *= -1;
  wrist.applyMatrix4(holder.matrix);
  out.copy(rail ? railOut : CUFF_OUT);
  if (s > 0) out.x *= -1;
  out.applyQuaternion(holder.quaternion);
  arm.userData.pose(wrist, out, shoulder, s);
}
// Subiendo o bajando de un vehículo: las manos van a la manija, al parante o al borde de la chapa.
// hands: { L, R } con su punto del mundo y su peso (ver handsAt en subida.js), o null.
let climb = null;
export function boardArms(scene, cam, hands, t) {
  if (!hands || !(hands.L.w > 0.01 || hands.R.w > 0.01)) {
    if (climb) climb.visible = false;
    return;
  }
  if (!climb) {
    const kept = rig;
    build(true);
    climb = rig;
    rig = kept;
  }
  if (climb.parent !== scene) scene.add(climb);
  climb.visible = true;
  climb.position.copy(cam.position);
  climb.quaternion.copy(cam.quaternion);
  climb.updateMatrix();
  inv.copy(climb.matrix).invert();
  for (const a of climb.arms) {
    const g = a.s < 0 ? hands.L : hands.R;
    a.holder.visible = a.arm.visible = g.w > 0.01;
    if (!(g.w > 0.01)) continue;
    shoulder.set(a.s * 0.24, -0.44, 0.1);
    at.set(g.x, g.y, g.z).applyMatrix4(inv);
    // Si lo que agarra queda detrás o debajo de la vista, la mano asoma igual por el borde de abajo; y
    // cada brazo se queda de su lado, para que no se crucen delante de los ojos.
    at.z = Math.min(at.z, -0.29);
    at.y = Math.min(0.22, Math.max(at.y, -0.36));
    at.x = a.s * Math.min(0.48, Math.max(0.06, at.x * a.s));
    // Sale desde abajo de la pantalla y vuelve.
    at.lerp(wrist.set(a.s * 0.2, -0.62, -0.2), 1 - g.w);
    reachTo(a);
  }
}
