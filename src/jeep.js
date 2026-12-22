import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { height } from './map.js';
const black = 0x1c201f,
  tire = 0x272826,
  grey = 0x555647,
  steel = 0x797d75,
  dark = 0x383930;
let cache = [],
  wheelGeo;
// Manos del conductor (primera persona). Los guantes agarran el aro del volante y los
// antebrazos y brazos se recalculan cada cuadro, del guante hasta el hombro (que queda detrás
// de la cámara), así nunca se ve el final de una manga flotando cuando se dobla.
const FORE = 0.3,
  UPPER = 0.31,
  GRIP = 1.0; // giro máximo de las manos; más allá el aro se desliza bajo los guantes
let driverRig;
function gloves() {
  let { rod, e, end } = parts();
  for (let s of [-1, 1]) {
    const x = s * 0.143,
      y = 0.098;
    // Guantes en el sistema de coordenadas del volante
    e(0x3e392c, [x, y, 0.032], [0.055, 0.052, 0.036], [0.02, 0, s * 0.58]);
    e(0x2b2922, [x + s * 0.014, y + 0.006, 0.053], [0.044, 0.034, 0.02], [0, 0.15, s * -0.88]);
    for (let i = 0; i < 4; i++) {
      let a = 0.42 + i * 0.137,
        u = 0.181 * Math.cos(a),
        v = 0.181 * Math.sin(a);
      rod(0x484336, [s * u, v, 0.042], [s * u * 1.135, v * 1.135, 0.006], 0.014, 0.013, 9);
      e(0x343128, [s * u * 1.1, v * 1.1, 0.027], [0.015, 0.014, 0.016]);
      rod(0x3b362c, [s * u * 1.135, v * 1.135, 0.006], [s * u * 1.04, v * 1.04, -0.033], 0.013, 0.011, 9);
    }
    rod(0x494131, [s * 0.132, 0.07, 0.054], [s * 0.087, 0.108, 0.027], 0.02, 0.016);
    e(0x3d382e, [s * 0.087, 0.108, 0.027], [0.016, 0.017, 0.017]);
    // Muñeca: tapa el corte entre el guante y el puño de la manga.
    e(0x33312b, [s * 0.158, 0.078, 0.048], [0.045, 0.045, 0.045]);
  }
  return end('polymer');
}
// Antebrazo a lo largo de +Y: de la muñeca (0) al codo (FORE).
export function forearm() {
  let { rod, end } = parts();
  rod(0x33312b, [0, -0.01, 0], [0, 0.1, 0], 0.042, 0.055);
  rod(0x2c302a, [0, 0.09, 0], [0, 0.135, 0], 0.056, 0.061);
  for (let j = 0; j < 6; j++)
    rod(j % 2 ? 0x626248 : 0x434536, [0, 0.13 + 0.02 * j, 0], [0, 0.152 + 0.02 * j, 0], 0.066 + 0.002 * j, 0.064 + 0.002 * j, 11);
  rod(0x51513e, [0, 0.25, 0], [0, FORE + 0.02, 0], 0.07, 0.078);
  return end('polymer');
}
// Brazo a lo largo de +Y: del codo (0) al hombro (UPPER), y sigue hacia el cuerpo.
export function upperArm() {
  let { rod, e, end } = parts();
  e(0x51513e, [0, 0, 0], [0.079, 0.079, 0.079]);
  rod(0x51513e, [0, 0, 0], [0, UPPER, 0], 0.079, 0.088);
  e(0x4a4a39, [0, UPPER, 0], [0.095, 0.095, 0.095]);
  rod(0x4a4a39, [0, UPPER, 0], [0, UPPER + 0.25, 0], 0.095, 0.11);
  return end('polymer');
}
export function drivingHands(helm) {
  if (!helm?.parent) return;
  if (!driverRig) {
    driverRig = group();
    const grip = gloves();
    grip.name = 'grip';
    driverRig.add(grip);
    for (let s of [-1, 1]) {
      const f = forearm(),
        u = upperArm();
      f.userData.side = u.userData.side = s;
      f.name = 'fore';
      u.name = 'upper';
      driverRig.add(f, u);
    }
  }
  if (driverRig.parent !== helm.parent) helm.parent.add(driverRig);
  poseHands(helm);
}
export function hideHands() {
  driverRig?.removeFromParent();
}
// En tercera persona se ve el soldado entero al volante: las manos de primera persona se ocultan.
export function handsShown(on) {
  if (driverRig) driverRig.visible = on;
}
const wrist = new T.Vector3(),
  shoulder = new T.Vector3(),
  elbow = new T.Vector3(),
  reach = new T.Vector3(),
  bend = new T.Vector3(),
  up = new T.Vector3(0, 1, 0);
// Todo en el sistema de la carrocería. El hombro queda un poco detrás y debajo del ojo del
// conductor (la cámara va en -0.46, 1.63, 0.1).
function poseHands(helm) {
  if (!helm || !driverRig) return;
  const grip = driverRig.children[0];
  grip.position.copy(helm.position);
  grip.rotation.set(helm.rotation.x, 0, T.MathUtils.clamp(helm.rotation.z, -GRIP, GRIP));
  grip.updateMatrix();
  for (let i = 1; i < driverRig.children.length; i += 2) {
    const fore = driverRig.children[i],
      upper = driverRig.children[i + 1],
      s = fore.userData.side;
    wrist.set(s * 0.162, 0.074, 0.05).applyMatrix4(grip.matrix);
    shoulder.set(helm.position.x + s * 0.205, 1.4, helm.position.z + 0.466);
    // Codo por IK de dos huesos, abierto hacia afuera y abajo.
    reach.subVectors(wrist, shoulder);
    const d = T.MathUtils.clamp(reach.length(), 0.05, FORE + UPPER - 0.002);
    reach.normalize();
    const along = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d),
      h = Math.sqrt(Math.max(UPPER * UPPER - along * along, 0));
    bend.set(s * 0.7, -0.7, 0.05);
    bend.addScaledVector(reach, -bend.dot(reach)).normalize();
    elbow.copy(shoulder).addScaledVector(reach, along).addScaledVector(bend, h);
    place(fore, wrist, elbow, FORE);
    place(upper, elbow, shoulder, UPPER);
  }
}
// Ubica un tramo que va de a hacia b; se estira apenas si el volante queda fuera de alcance.
export function place(m, a, b, len) {
  reach.subVectors(b, a);
  const l = reach.length();
  m.position.copy(a);
  m.quaternion.setFromUnitVectors(up, reach.divideScalar(l || 1));
  m.scale.set(1, l / len, 1);
}
// Cubierta de barro con tacos alternados y llanta de acero reforzada con agujeros de ventilación.
// El molde nunca se agrega a la escena: cada rueda es una copia limpia, sin la rotación de otra.
export function rubber() {
  if (!wheelGeo) wheelGeo = wheelMold();
  return wheelGeo.clone();
}
function wheelMold() {
  const { b, rod, ring, end } = parts();
  rod(tire, [-0.17, 0, 0], [0.17, 0, 0], 0.41, 0.41, 32);
  for (let s of [-1, 1]) ring(tire, [s * 0.16, 0, 0], 0.355, 0.07, [0, rad, 0], 32); // flanco abultado
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2,
      o = k % 2 ? 0.075 : -0.075;
    b(black, [o, 0.416 * Math.cos(a), 0.416 * Math.sin(a)], [0.15, 0.018, 0.068], [a, 0, 0]);
    for (let s of [-1, 1]) b(black, [s * 0.17, 0.39 * Math.cos(a + 0.1), 0.39 * Math.sin(a + 0.1)], [0.03, 0.016, 0.055], [a, 0, 0]);
  }
  for (let s of [-1, 1]) {
    const x = 0.12 * s;
    rod(dark, [x * 0.8, 0, 0], [x * 1.42, 0, 0], 0.255, 0.255, 22); // llanta al ras del flanco
    ring(grey, [x * 1.42, 0, 0], 0.245, 0.018, [0, rad, 0], 22);
    rod(grey, [x * 1.4, 0, 0], [x * 1.6, 0, 0], 0.09, 0.075, 12); // maza
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      rod(black, [x * 1.42, 0.165 * Math.cos(a + 0.5), 0.165 * Math.sin(a + 0.5)], [x * 1.44, 0.165 * Math.cos(a + 0.5), 0.165 * Math.sin(a + 0.5)], 0.035, 0.035, 8);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      rod(steel, [x * 1.58, 0.055 * Math.cos(a), 0.055 * Math.sin(a)], [x * 1.66, 0.055 * Math.cos(a), 0.055 * Math.sin(a)], 0.013, 0.013, 6);
    }
  }
  const mold = end('tread');
  // Cubiertas con tierra seca pegada
  const c = mold.geometry.attributes.color,
    dirt = new T.Color(0x7a6a50),
    col = new T.Color();
  for (let i = 0; i < c.count; i++) {
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(dirt, 0.3);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  return mold;
}
export function weather(geo, base = 0) {
  const p = geo.attributes.position,
    c = geo.attributes.color,
    n = geo.attributes.normal,
    mud = new T.Color(0x4a3c2c),
    dry = new T.Color(0x9a845f),
    dust = new T.Color(0xb3a079),
    col = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i) + base,
      z = p.getZ(i);
    const splash = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 4.3) * Math.cos(z * 7.7 - x * 3.1);
    const low = Math.min(1, Math.max(0, (1.02 - y) / 0.55)) * (0.55 + 0.45 * splash);
    const top = n ? Math.max(0, n.getY(i)) ** 3 * 0.22 : 0;
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    const fleck = Math.sin(x * 31 + y * 17) * Math.sin(z * 23 - y * 29) > 0.55 ? 1 : 0;
    col.lerp(dry, 0.55 * low).lerp(mud, 0.5 * low * fleck).lerp(dust, top);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  c.needsUpdate = true;
}
// Utilitario militar 4×4 de chasis largo: guardabarros chatos con faros redondos embutidos,
// parrilla de barras, parabrisas rebatible, puertas bajas, snorkel y capota de lona atrás.
export function jeep(team) {
  if (cache[team]) return cache[team].clone();
  let v = group(),
    { b, rod, ring, e, end } = parts(1),
    olive = team ? 0x907b56 : 0x535844,
    lit = team ? 0xa8936a : 0x666c55,
    canvas = team ? 0xa39270 : 0x5f604a,
    flag = team ? 0xdb7d36 : 0x509cb6;
  v.add(shadow(3.4, 6.9));
  // Chasis, ejes y diferenciales
  b(black, [0, 0.56, 0.05], [0.82, 0.17, 4.15]);
  for (const z of [-1.4, 1.4]) {
    rod(black, [-0.78, 0.46, z], [0.78, 0.46, z], 0.05);
    e(black, [0.12, 0.46, z], [0.16, 0.13, 0.13]);
  }
  // Paragolpes delantero con ganchos y faldón
  b(black, [0, 0.64, -2.2], [1.9, 0.2, 0.16], null, 0.02);
  for (const s of [-1, 1]) rod(steel, [s * 0.55, 0.64, -2.29], [s * 0.55, 0.64, -2.33], 0.035);
  b(olive, [0, 0.82, -2.065], [1.72, 0.2, 0.07]);
  // Parrilla: marco negro, radiador interior y barras horizontales
  b(0x111312, [0, 0.98, -2.055], [0.8, 0.34, 0.04]);
  b(black, [0, 0.98, -2.075], [0.84, 0.36, 0.05]);
  for (let i = 0; i < 6; i++) b(dark, [0, 0.84 + i * 0.056, -2.105], [0.78, 0.018, 0.02]);
  for (const s of [-1, 1]) {
    // Guardabarros delanteros chatos, con faro redondo, giro y luz de posición
    b(olive, [s * 0.675, 0.94, -1.39], [0.45, 0.37, 1.36], null, 0.022);
    b(lit, [s * 0.675, 1.127, -1.45], [0.4, 0.012, 1.0]);
    rod(steel, [s * 0.675, 0.99, -2.07], [s * 0.675, 0.99, -2.1], 0.1, 0.1, 18);
    rod(0xe8e3c6, [s * 0.675, 0.99, -2.1], [s * 0.675, 0.99, -2.108], 0.084, 0.084, 18);
    b(0xf29635, [s * 0.84, 0.86, -2.078], [0.07, 0.05, 0.025]);
    rod(0xf0ead0, [s * 0.52, 0.86, -2.072], [s * 0.52, 0.86, -2.085], 0.028, 0.028, 10);
    // Ensanches negros más anchos para cubrir las ruedas y guardabarros trasero (mudflap)
    for (const z of [-1.4, 1.4])
      for (let k = 0; k < 9; k++) {
        const a = -1.24 + k * 0.31;
        b(black, [s * 0.955, 0.43 + 0.55 * Math.cos(a), z + 0.55 * Math.sin(a)], [0.13, 0.045, 0.2], [a, 0, 0], 0.012);
        if (k % 2) rod(grey, [s * 1.02, 0.43 + 0.55 * Math.cos(a), z + 0.55 * Math.sin(a)], [s * 1.026, 0.43 + 0.55 * Math.cos(a), z + 0.55 * Math.sin(a)], 0.012, 0.012, 6);
      }
    b(black, [s * 0.93, 0.46, 1.98], [0.24, 0.34, 0.03]);
    // Laterales con puertas, bisagras, manijas y estribo
    b(olive, [s * 0.885, 0.95, 0.7], [0.07, 0.5, 2.8], null, 0.015);
    b(lit, [s * 0.89, 1.205, 0.7], [0.095, 0.035, 2.82]);
    for (const z of [0.42, 1.18]) b(black, [s * 0.922, 0.93, z], [0.01, 0.44, 0.012]);
    for (const y of [0.82, 1.08]) b(dark, [s * 0.925, y, -0.62], [0.03, 0.07, 0.05]);
    b(dark, [s * 0.927, 1.1, 0.32], [0.02, 0.025, 0.1]);
    b(black, [s * 0.87, 0.67, 0.38], [0.13, 0.09, 2.2]);
    b(flag, [s * 0.924, 1.0, -0.12], [0.01, 0.2, 0.09]);
    // Espejos
    rod(black, [s * 0.9, 1.2, -0.62], [s * 1.06, 1.38, -0.6], 0.012);
    b(black, [s * 1.08, 1.42, -0.6], [0.06, 0.16, 0.12], [0, -s * 0.25, 0], 0.012);
    b(0x8fa9b2, [s * 1.08, 1.42, -0.535], [0.04, 0.13, 0.008], [0, -s * 0.25, 0]);
    // Cajones de las ruedas traseras dentro de la caja
    b(olive, [s * 0.6, 0.95, 1.4], [0.42, 0.3, 0.98], null, 0.02);
    // Asientos de atrás sobre los cajones, con respaldo y agarradera al arco antivuelco
    b(dark, [s * 0.6, 1.14, 1.36], [0.4, 0.09, 0.62], null, 0.04);
    b(dark, [s * 0.6, 1.42, 1.72], [0.4, 0.46, 0.1], [0.12, 0, 0], 0.05);
    rod(black, [s * 0.86, 1.62, 0.95], [s * 0.86, 1.62, 1.85], 0.016);
    // Luces traseras verticales con marco negro (evita z-fighting)
    b(black, [s * 0.79, 0.97, 2.169], [0.095, 0.27, 0.024]);
    b(0xa43a26, [s * 0.79, 1.01, 2.18], [0.07, 0.15, 0.024]);
    b(0xf29635, [s * 0.79, 0.89, 2.18], [0.07, 0.065, 0.024]);
    // Asientos delanteros con cabezal
    b(dark, [s * 0.46, 1.02, 0.14], [0.56, 0.13, 0.6], null, 0.05);
    b(dark, [s * 0.46, 1.34, 0.42], [0.56, 0.58, 0.13], [0.14, 0, 0], 0.06);
    b(grey, [s * 0.46, 1.72, 0.47], [0.34, 0.16, 0.12], [0.14, 0, 0], 0.04);
    // Arco antivuelco detrás de los asientos y largueros hasta el parabrisas
    rod(olive, [s * 0.86, 1.2, 0.72], [s * 0.86, 1.98, 0.7], 0.035);
    rod(olive, [s * 0.86, 1.98, 0.7], [s * 0.86, 1.79, -0.68], 0.03);
    // Parantes del parabrisas
    rod(olive, [s * 0.88, 1.2, -0.72], [s * 0.87, 1.78, -0.68], 0.035);
  }
  rod(olive, [-0.86, 1.98, 0.7], [0.86, 1.98, 0.7], 0.035);
  // Defensa tubular con malacate, protección de faros y ganchos.
  for (const s of [-1, 1]) {
    rod(black, [s * 0.46, 0.66, -2.3], [s * 0.42, 1.16, -2.24], 0.028);
    rod(black, [s * 0.42, 1.16, -2.24], [s * 0.36, 1.2, -2.12], 0.024);
    rod(black, [s * 0.44, 0.92, -2.27], [s * 0.82, 0.9, -2.2], 0.02);
    for (const y of [0.94, 1.04]) rod(black, [s * 0.575, y, -2.13], [s * 0.775, y, -2.13], 0.007, 0.007, 6);
    for (const x of [0.64, 0.71]) rod(black, [s * x, 0.89, -2.13], [s * x, 1.09, -2.13], 0.007, 0.007, 6);
    ring(0x9c3b28, [s * 0.75, 0.58, -2.3], 0.05, 0.014, [rad, 0, 0], 12);
  }
  rod(black, [-0.42, 1.16, -2.24], [0.42, 1.16, -2.24], 0.026);
  b(dark, [0, 0.8, -2.25], [0.44, 0.13, 0.13], null, 0.02);
  rod(steel, [-0.13, 0.8, -2.26], [0.13, 0.8, -2.26], 0.058, 0.058, 14);
  for (let i = 0; i < 7; i++) ring(0x8c8f88, [-0.105 + i * 0.035, 0.8, -2.26], 0.06, 0.007, [0, rad, 0], 12);
  // Planchas para arena a la izquierda, contra la caja, con sus agujeros.
  b(steel, [-0.93, 1.42, 1.42], [0.028, 0.3, 1.24], null, 0.008);
  for (let i = 0; i < 9; i++) for (const y of [1.35, 1.49]) rod(black, [-0.943, y, 0.9 + i * 0.13], [-0.949, y, 0.9 + i * 0.13], 0.036, 0.036, 10);
  for (const z of [1.02, 1.82]) b(black, [-0.95, 1.42, z], [0.02, 0.36, 0.035]);
  // Capó con nervio central y bisagras
  b(olive, [0, 1.1, -1.41], [0.9, 0.16, 1.32], null, 0.04);
  b(lit, [0, 1.186, -1.41], [0.5, 0.02, 1.2], null, 0.01);
  for (const s of [-1, 1]) b(dark, [s * 0.3, 1.19, -0.79], [0.1, 0.03, 0.05]);
  // Pala y hacha sobre el capó con correas de sujeción
  rod(0x6b5236, [-0.32, 1.205, -1.95], [-0.32, 1.205, -1.05], 0.018);
  b(steel, [-0.32, 1.205, -2.0], [0.16, 0.012, 0.2]);
  rod(0x6b5236, [0.32, 1.205, -1.85], [0.32, 1.205, -1.15], 0.016);
  b(steel, [0.32, 1.205, -1.88], [0.12, 0.012, 0.1]);
  for (const sx of [-0.32, 0.32])
    for (const sz of [-1.72, -1.25]) b(black, [sx, 1.205, sz], [0.06, 0.038, 0.03]);
  // Marco del parabrisas, división central, limpiaparabrisas
  b(olive, [0, 1.2, -0.72], [1.78, 0.08, 0.1], null, 0.01);
  b(olive, [0, 1.77, -0.685], [1.76, 0.06, 0.08], null, 0.01);
  b(olive, [0, 1.48, -0.7], [0.04, 0.52, 0.04]);
  for (const s of [-1, 1]) rod(black, [s * 0.45, 1.25, -0.74], [s * 0.2, 1.52, -0.73], 0.008);
  // Mampara y tablero con instrumentos
  b(olive, [0, 1.0, -0.66], [1.7, 0.36, 0.08]);
  b(black, [0, 1.18, -0.56], [1.62, 0.06, 0.26], null, 0.02);
  b(dark, [-0.46, 1.2, -0.48], [0.4, 0.12, 0.04]);
  for (let i = 0; i < 3; i++) rod(0xd8d2b4, [-0.6 + i * 0.14, 1.2, -0.458], [-0.6 + i * 0.14, 1.2, -0.455], 0.035, 0.035, 10);
  rod(black, [-0.46, 1.158, -0.51], [-0.46, 1.27, -0.295], 0.035);
  // Snorkel por el parante derecho
  rod(black, [0.97, 1.0, -0.95], [0.97, 1.1, -0.8], 0.05, 0.05, 10);
  rod(black, [0.97, 1.1, -0.8], [0.95, 1.86, -0.74], 0.05, 0.05, 10);
  b(black, [0.95, 1.92, -0.76], [0.12, 0.14, 0.2], null, 0.03);
  // Piso de la caja, compuerta trasera, paragolpes ancho y soporte de auxilio
  b(dark, [0, 0.82, 0.8], [1.66, 0.06, 2.6]);
  b(olive, [0, 0.95, 2.13], [1.78, 0.5, 0.07], null, 0.015);
  b(black, [0, 0.63, 2.2], [1.86, 0.16, 0.14], null, 0.02);
  for (const s of [-1, 1]) {
    b(dark, [s * 0.86, 1.1, 2.17], [0.05, 0.1, 0.03]);
    rod(steel, [s * 0.6, 0.63, 2.27], [s * 0.6, 0.63, 2.32], 0.032);
  }
  b(black, [0, 1.06, 2.22], [0.22, 0.24, 0.18], null, 0.02);
  // Bidones atrás con soporte metálico
  b(black, [0.6, 1.38, 2.19], [0.38, 0.44, 0.04]);
  b(olive, [0.6, 1.42, 2.25], [0.34, 0.5, 0.16], null, 0.03);
  b(grey, [0.6, 1.7, 2.25], [0.2, 0.06, 0.06]);
  rod(black, [-0.86, 1.35, 2.0], [-0.88, 3.0, 2.05], 0.015, 0.006, 6);
  // Rueda de auxilio en la compuerta
  let spare = rubber();
  spare.position.set(0, 1.08, 2.33);
  spare.rotation.y = rad;
  v.add(spare);
  for (const s of [-1, 1]) {
    for (const z of [-1.4, 1.4]) {
      let wheel = rubber();
      wheel.position.set(0.878 * s, 0.43, z);
      wheel.name = 'wheel';
      v.add(wheel);
    }
  }
  for (let z of [2.2, -2.2]) {
    let plate = label(team ? 'V2 • 174' : 'V1 • 172');
    plate.scale.set(0.45, 0.094, 1);
    plate.position.set(z > 0 ? -0.55 : 0, z > 0 ? 0.95 : 0.64, z > 0 ? 2.172 : -2.285);
    if (z < 0) plate.rotation.y = Math.PI;
    v.add(plate);
  }
  const body = end('paint');
  weather(body.geometry);
  body.material = camoFor('paint', team);
  body.name = 'body';
  v.add(body);
  // Capota de lona en malla aparte ('canvas' mate tejida, sin remaches ni reflejos metálicos).
  {
    const { b: cb, rod: cr, end: ce } = parts(1);
    cb(canvas, [0, 1.56, 1.42], [1.74, 0.72, 1.5], null, 0.14);
    cb(canvas, [0, 1.94, 1.42], [1.34, 0.12, 1.46], null, 0.08);
    for (const z of [0.76, 1.42, 2.08]) {
      cb(canvas, [0, 1.56, z], [1.77, 0.74, 0.055], null, 0.14);
      cb(canvas, [0, 1.95, z], [1.36, 0.13, 0.055], null, 0.08);
    }
    // Red de camuflaje enrollada y atada sobre el techo, con un bolso al lado.
    for (let i = 0; i < 11; i++)
      cr(i % 3 ? (team ? 0x85754f : 0x4b5238) : team ? 0x6a5c40 : 0x363c2a, [-0.52 + i * 0.1, 2.075 + 0.012 * Math.sin(i * 2.3), 1.16 + 0.012 * Math.cos(i * 1.7)], [-0.41 + i * 0.1, 2.075 + 0.012 * Math.sin(i * 2.3 + 1), 1.16], 0.092 + 0.01 * Math.sin(i * 3.1), 0.098, 9);
    for (const x of [-0.32, 0.36]) cb(black, [x, 2.075, 1.16], [0.03, 0.215, 0.215], null, 0.05);
    cb(team ? 0x7d6a48 : 0x4a4d38, [-0.12, 2.09, 1.66], [0.72, 0.19, 0.34], null, 0.07);
    for (const x of [-0.32, 0.08]) cb(black, [x, 2.09, 1.66], [0.03, 0.2, 0.35], null, 0.05);
    // Rollo de lona recogida atrás y correas laterales con hebilla.
    cr(dark, [-0.74, 1.28, 2.185], [0.74, 1.28, 2.185], 0.042, 0.042, 10);
    for (const s of [-1, 1]) {
      for (const z of [0.98, 1.85]) {
        cb(black, [s * 0.885, 1.29, z], [0.02, 0.18, 0.04]);
        cb(steel, [s * 0.892, 1.24, z], [0.015, 0.035, 0.045]);
      }
      cb(dark, [s * 0.65, 1.52, 2.175], [0.04, 0.44, 0.02]);
    }
    const tarp = ce('canvas');
    weather(tarp.geometry);
    tarp.name = 'tarp';
    v.add(tarp);
  }
  // Vidrios del parabrisas: malla aparte, transparente.
  const glass = new T.Mesh(
    new T.BoxGeometry(0.82, 0.5, 0.008),
    new T.MeshStandardMaterial({ color: 0x9fb4b9, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false }),
  );
  for (const s of [-1, 1]) {
    const pane = glass.clone();
    pane.position.set(s * 0.43, 1.485, -0.705);
    pane.rotation.x = -0.06;
    pane.name = 'glass';
    v.add(pane);
  }
  ring(black, [0, 0, 0], 0.177, 0.019);
  for (let i = 0; i < 3; i++)
    rod(dark, [0, 0, 0], [0.17 * Math.sin(i * 2.094), -0.17 * Math.cos(i * 2.094), 0], 0.018);
  rod(black, [0, 0, -0.028], [0, 0, 0.025], 0.054);
  let helm = end('rubber');
  helm.name = 'helm';
  helm.position.set(-0.46, 1.265, -0.296);
  v.add(helm);
  // El molde queda guardado aparte: cada 4×4 del juego es una copia limpia.
  cache[team] = v;
  return v.clone();
}
export function tilt(v, half = 1.4) {
  let { x, z, yaw } = v,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    Math.atan((height(x - s * half, z - c * half) - height(x + s * half, z + c * half)) / (half * 2)),
    Math.atan((height(x + c, z - s) - height(x - c, z + s)) / 2),
  ];
}
export function updateJeep(obj, v, dt, steer = 0) {
  obj.visible = true;
  char(obj, v.hp <= 0);
  let [pitch, roll] = tilt(v),
    u = obj.userData;
  // Suspensión: la carrocería sigue al terreno con algo de retardo, se hunde al acelerar o
  // frenar y se inclina hacia afuera en las curvas.
  const speed = v.speed || 0,
    accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00042, -0.07, 0.07);
  const squat = T.MathUtils.clamp(accel * 0.0045, -0.05, 0.05);
  if (u.pitch === undefined) Object.assign(u, { pitch, roll, y: v.y });
  const k = 1 - Math.exp(-dt * 7);
  u.pitch += (pitch + squat - u.pitch) * k;
  u.roll += (roll + lean - u.roll) * k;
  u.y += (v.y - u.y) * (1 - Math.exp(-dt * 16));
  obj.position.set(v.x, u.y + 0.018 - (v.hp <= 0 ? 0.22 : 0), v.z);
  obj.rotation.set(u.pitch, v.yaw, u.roll + (v.hp <= 0 ? 0.05 : 0), 'YXZ');
  for (let m of obj.children) {
    if (m.name === 'wheel') {
      m.rotation.order = 'YXZ';
      // Con el freno de mano las traseras (z positivo) quedan trabadas y patinan.
      if (!(v.hand && m.position.z > 0)) m.rotation.x -= (speed * dt) / 0.46;
      // Las ruedas delanteras (z negativo) doblan con el volante.
      if (m.position.z < 0) m.rotation.y = -steer * 0.5;
    }
    if (m.name === 'helm')
      m.rotation.set(-0.39, 0, T.MathUtils.lerp(m.rotation.z, -steer * 1.9, 1 - Math.exp(-dt * 14)));
  }
  if (driverRig && driverRig.parent === obj) poseHands(obj.getObjectByName('helm'));
}

// Abolladuras: hunde y arruga la carrocería en la zona del golpe y deja el metal raspado.
// dents = [frente, cola, izquierda, derecha], de 0 a 1.
const scratch = new T.Color(0x2e2c27),
  bare = new T.Color(0x8d8c84);
export function deformJeep(obj, dents) {
  if (!obj || !dents) return;
  const key = dents.map((d) => Math.round(d * 24)).join(',');
  if (obj.userData.dentKey === key) return;
  obj.userData.dentKey = key;
  const body = obj.getObjectByName('body');
  if (!body?.geometry?.attributes?.position || !body?.geometry?.attributes?.color) return;
  if (!obj.userData.base) {
    // Cada 4×4 necesita su propia copia para deformarse por separado.
    body.geometry = body.geometry.clone();
    obj.userData.base = {
      pos: Float32Array.from(body.geometry.attributes.position.array),
      col: Float32Array.from(body.geometry.attributes.color.array),
    };
  }
  const P = body.geometry.attributes.position,
    C = body.geometry.attributes.color,
    { pos, col } = obj.userData.base,
    c = new T.Color();
  const [front, rear, left, right] = dents;
  const sat = (x) => Math.max(0, Math.min(1, x));
  for (let i = 0; i < P.count; i++) {
    let x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    // Ruido fijo por posición: arrugas irregulares, no un hundimiento liso.
    const n = Math.sin(x * 23.1 + y * 17.3) * Math.cos(z * 19.7 - y * 11.2),
      n2 = Math.sin(x * 7.3 - z * 5.1 + y * 9.7);
    const tf = sat((-z - 1.15) / 1.05) ** 1.4 * front,
      tr = sat((z - 1.35) / 0.85) ** 1.4 * rear,
      tl = sat((-x - 0.62) / 0.38) * left * (0.55 + 0.45 * Math.sin(z * 2.3 + 1)),
      tg = sat((x - 0.62) / 0.38) * right * (0.55 + 0.45 * Math.sin(z * 2.1 - 0.7));
    // Frente y cola se acortan; la chapa se pliega en acordeón y el capó se levanta en pico.
    const fold = Math.sin(z * 14 + x * 3) * 0.5 + 0.5;
    z += 0.72 * tf - 0.6 * tr;
    y += (n * 0.08 + n2 * 0.04) * (tf + tr) + 0.16 * tf * fold * sat((y - 0.85) / 0.5) - 0.06 * tr * sat((y - 0.9) / 0.5);
    // Costados: cuenco hundido con arrugas.
    x += 0.34 * tl - 0.34 * tg;
    y += n * 0.05 * (tl + tg);
    x *= 1 - 0.08 * (tf + tr);
    P.setXYZ(i, x, y, z);
    // Raspones: chapa clara donde se pelo la pintura y pliegues oscuros.
    const wear = Math.min(1, tf + tr + tl + tg);
    c.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
    if (n2 > 0.35) c.lerp(bare, 0.7 * wear);
    else if (n < -0.3) c.lerp(scratch, 0.8 * wear);
    else c.lerp(scratch, 0.3 * wear);
    C.setXYZ(i, c.r, c.g, c.b);
  }
  P.needsUpdate = C.needsUpdate = true;
  body.geometry.computeVertexNormals();
}

// Restos quemados: oscurece el material de cada pieza (sin tocar los colores de las abolladuras),
// esconde los vidrios y apoya el casco sobre las llantas reventadas.
export function char(obj, on) {
  if (!!obj.userData.burnt === on) return;
  obj.userData.burnt = on;
  obj.traverse((m) => {
    if (!m.isMesh) return;
    if (m.name === 'glass') {
      m.visible = !on;
      return;
    }
    if (!m.material?.color) return;
    if (!m.userData.ownMat) {
      const from = m.material;
      m.material = from.clone();
      // clone() no copia el camuflaje, que vive en el sombreador.
      m.material.onBeforeCompile = from.onBeforeCompile;
      m.material.customProgramCacheKey = from.customProgramCacheKey;
      m.userData.ownMat = true;
      m.userData.tint = m.material.color.getHex();
    }
    m.material.color.setHex(on ? 0x2b2723 : m.userData.tint);
    if (on && m.material.roughness !== undefined) m.material.roughness = 1;
  });
}
