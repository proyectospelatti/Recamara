import { carga } from './alivio.js';
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';

// Solo para el pase principal. El visor y las cámaras auxiliares conservan la escena completa.
export function battleView() {
  const view = new Frustum(), projection = new Matrix4(), ball = new Sphere(), hidden = [];
  let shadow = null;
  function begin(camera, sun, refresh) {
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    shadow = null;
    if (refresh && sun.castShadow && sun.visible) {
      sun.updateWorldMatrix(true, false);
      sun.target.updateWorldMatrix(true, false);
      sun.shadow.updateMatrices(sun);
      shadow = sun.shadow.getFrustum();
    }
  }
  function check(root, radius) {
    if (!root?.visible) return;
    ball.center.copy(root.position);
    ball.radius = radius;
    if (view.intersectsSphere(ball) || shadow?.intersectsSphere(ball)) return;
    hidden.push(root);
    root.visible = false;
  }
  function restore() {
    for (const root of hidden) root.visible = true;
    hidden.length = 0;
  }
  return { begin, check, restore };
}

// Solo los equipos rápidos pueden saltar un cuadro de sombras en alta.
// Un giro, salto de cámara o cambio de mapa de sombras fuerza un cálculo inmediato.
export function shadowInterval() {
  const pos = new Vector3(), dir = new Vector3(), next = new Vector3();
  let last = -Infinity, skipped = false;
  return (now, camera, ready) => {
    camera.getWorldDirection(next);
    if (ready && !skipped && now - last < 18 && pos.distanceToSquared(camera.position) < 0.25 && next.dot(dir) > 0.998) {
      skipped = true;
      return 0;
    }
    skipped = false;
    last = now;
    pos.copy(camera.position);
    dir.copy(next);
    return 1;
  };
}

// El desplazamiento sigue interpolado cada cuadro. La pose consume todo el tiempo
// transcurrido, con un límite de 50 ms entre poses para no frenar la marcha.
const POCKET = globalThis.matchMedia?.('(pointer: coarse)').matches;
export function poseTime(o, dt, distance, urgent, id = 0) {
  const elapsed = (o.poseWait || 0) + dt;
  const interval = urgent ? 0 : POCKET ? (distance < (carga.flojo ? 22 : 45) ? 0 : distance < 110 ? 1 / 30 : 1 / 20) : distance < 130 ? 0 : distance < 230 ? 1 / 40 : 1 / 30;
  // Escalonar la primera espera para que un escuadrón no caiga entero en el mismo cuadro.
  if (interval !== o.poseInterval) {
    o.poseInterval = interval;
    o.nextPose = interval * (1 - (id % 6) / 6);
  }
  if (o.poseReady && interval && elapsed < o.nextPose && elapsed + dt <= 0.051) {
    o.poseWait = elapsed;
    return 0;
  }
  if (o.poseReady) o.nextPose = interval;
  o.poseReady = true;
  o.poseWait = 0;
  return elapsed;
}
