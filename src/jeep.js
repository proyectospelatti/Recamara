import { reshaped } from './lejos.js';
import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { height } from './map.js';
import { sleeve } from './sleeve.js';
import { plate, loft, can } from './bodywork.js';
import { cloth } from './gloves.js';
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
const GRIP = 1.0; // giro máximo de las manos; más allá el aro se desliza bajo los guantes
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
export function drivingHands(helm) {
  if (!helm?.parent) return;
  if (!driverRig) {
    driverRig = group();
    const grip = gloves();
    grip.name = 'grip';
    driverRig.add(grip);
    for (let s of [-1, 1]) {
      const arm = sleeve(cloth(), 44, 20);
      arm.userData.side = s;
      driverRig.add(arm);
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
  bend = new T.Vector3();
// Todo en el sistema de la carrocería. El hombro queda un poco detrás y debajo del ojo del
// conductor (la cámara va en -0.46, 1.63, 0.1).
function poseHands(helm) {
  if (!helm || !driverRig) return;
  const grip = driverRig.children[0];
  grip.position.copy(helm.position);
  grip.rotation.set(helm.rotation.x, 0, T.MathUtils.clamp(helm.rotation.z, -GRIP, GRIP));
  grip.updateMatrix();
  for (let i = 1; i < driverRig.children.length; i++) {
    const arm = driverRig.children[i],
      s = arm.userData.side;
    wrist.set(s * 0.166, 0.066, 0.052).applyMatrix4(grip.matrix);
    shoulder.set(helm.position.x + s * 0.205, 1.38, helm.position.z + 0.42);
    // El antebrazo sale de la muñeca hacia atrás, abajo y un poco afuera.
    bend.set(s * 0.32, -0.42, 0.85).normalize();
    arm.userData.pose(wrist, bend, shoulder, s);
  }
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
    { b, rod, ring, e, end, add, split } = parts(1),
    olive = team ? 0x907b56 : 0x535844,
    lit = team ? 0xa8936a : 0x666c55,
    shade = team ? 0x6a5a3e : 0x3b4032,
    canvas = team ? 0xa39270 : 0x5f604a,
    flag = team ? 0xdb7d36 : 0x509cb6;
  const AX = 1.4;
  v.add(shadow(3.4, 6.9));
  // Chasis de largueros, ejes con diferencial, elásticos, amortiguadores y transmisión
  for (const s of [-1, 1]) b(black, [s * 0.4, 0.6, 0.03], [0.08, 0.14, 4.2]);
  for (const z of [-1.9, -0.8, 0.5, 1.9]) b(black, [0, 0.6, z], [0.8, 0.08, 0.1]);
  for (const z of [-AX, AX]) {
    rod(black, [-0.78, 0.46, z], [0.78, 0.46, z], 0.05);
    e(black, [z < 0 ? 0.16 : 0, 0.46, z], [0.16, 0.14, 0.14]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) b(dark, [s * 0.52, 0.55 + i * 0.017, z], [0.06, 0.011, 0.95 - i * 0.2]);
      rod(z < 0 ? 0x8f3b2b : 0x3f5140, [s * 0.58, 0.47, z + 0.1], [s * 0.52, 0.9, z + 0.14], 0.028, 0.028, 9);
    }
  }
  rod(steel, [0.14, 0.5, -1.25], [0.02, 0.56, 1.3], 0.03, 0.03, 10);
  rod(0x5d4a3a, [-0.32, 0.54, 0.3], [-0.55, 0.52, 2.12], 0.032, 0.032, 10);
  // Costados: guardabarros delantero, puerta baja y caja, cada uno con su pasarrueda y su junta
  const arch = (q, z, r) => (q.lineTo(z + r, 0.6), q.absarc(z, 0.47, r, 0.25, Math.PI - 0.25, false));
  for (const s of [-1, 1]) {
    plate(add, olive, s * 0.88, 0.075, (q) => {
      q.moveTo(-0.665, 0.62);
      arch(q, -AX, 0.555);
      q.lineTo(-2.06, 0.64);
      q.lineTo(-2.1, 0.74);
      q.lineTo(-2.1, 1.05);
      q.quadraticCurveTo(-2.09, 1.105, -2.02, 1.112);
      q.lineTo(-0.665, 1.15);
    }, 0.014);
    plate(add, olive, s * 0.888, 0.075, (q) => {
      q.moveTo(0.41, 0.63);
      q.lineTo(-0.645, 0.63);
      q.lineTo(-0.645, 1.2);
      q.lineTo(0.41, 1.2);
    }, 0.014);
    plate(add, olive, s * 0.88, 0.075, (q) => {
      q.moveTo(2.14, 0.66);
      arch(q, AX, 0.555);
      q.lineTo(0.43, 0.62);
      q.lineTo(0.43, 1.2);
      q.lineTo(2.14, 1.2);
    }, 0.014);
    // Estampado de la puerta en X, nervios de la caja, tapa de nafta y ventilación del guardabarros
    for (const [a, c] of [[[-0.55, 0.72], [0.3, 1.1]], [[-0.55, 1.1], [0.3, 0.72]]]) rod(lit, [s * 0.924, a[1], a[0]], [s * 0.924, c[1], c[0]], 0.013, 0.013, 7);
    ring(lit, [s * 0.925, 0.91, -0.125], 0.085, 0.011, [0, rad, 0], 22);
    for (const z of [0.62, 0.78]) b(lit, [s * 0.92, 1.03, z], [0.014, 0.24, 0.03], null, 0.005);
    b(lit, [s * 0.92, 1.13, 1.42], [0.014, 0.024, 1.3], null, 0.005);
    for (let i = 0; i < 5; i++) b(black, [s * 0.921, 0.94 + i * 0.028, -0.79], [0.012, 0.012, 0.14], [0, 0, s * 0.5], 0.003);
    if (s > 0) {
      ring(black, [0.92, 1.02, 1.99], 0.055, 0.008, [0, rad, 0], 18);
      rod(shade, [0.915, 1.02, 1.99], [0.928, 1.02, 1.99], 0.047, 0.044, 16);
    }
    // Bisagras con sus bulones, manija embutida, burlete y tirante de cuero
    for (const y of [0.78, 1.08]) {
      b(shade, [s * 0.93, y, -0.655], [0.022, 0.06, 0.09], null, 0.006);
      rod(black, [s * 0.945, y - 0.034, -0.655], [s * 0.945, y + 0.034, -0.655], 0.011, 0.011, 8);
    }
    b(black, [s * 0.924, 1.115, 0.27], [0.012, 0.05, 0.15], null, 0.005);
    b(steel, [s * 0.936, 1.12, 0.27], [0.014, 0.018, 0.11], null, 0.005);
    b(black, [s * 0.885, 1.212, -0.12], [0.06, 0.022, 1.04], null, 0.009);
    b(shade, [s * 0.885, 1.212, 1.29], [0.085, 0.028, 1.7], null, 0.01);
    for (const z of [0.55, 1.0, 1.75, 2.05]) rod(steel, [s * 0.922, 1.17, z], [s * 0.94, 1.17, z], 0.01, 0.014, 8);
    // Estribo tubular con chapa antideslizante
    rod(black, [s * 0.95, 0.52, -0.74], [s * 0.95, 0.52, 0.76], 0.031, 0.031, 12);
    b(dark, [s * 0.9, 0.56, 0.0], [0.13, 0.016, 1.1], null, 0.005);
    for (const z of [-0.6, 0.62]) rod(black, [s * 0.8, 0.58, z], [s * 0.95, 0.52, z], 0.022, 0.022, 8);
    // Pasarruedas por dentro, aletines de goma con bulones y barreros
    for (const z of [-AX, AX]) {
      b(black, [s * 0.75, 1.04, z], [0.22, 0.02, 0.9]);
      b(black, [s * 0.645, 0.82, z], [0.03, 0.44, 1.08]);
      for (const d of [-1, 1]) b(black, [s * 0.75, 0.91, z + d * 0.49], [0.22, 0.32, 0.02], [d * 0.45, 0, 0]);
      const t = new T.TorusGeometry(0.572, 0.036, 8, 30, Math.PI - 0.36);
      t.scale(1, 1, 1.8);
      t.rotateZ(0.18);
      t.rotateY(-rad);
      add(t, black, [s * 0.93, 0.47, z]);
      for (let i = 0; i < 7; i++) {
        const a = 0.36 + (i * (Math.PI - 0.72)) / 6;
        rod(steel, [s * 0.975, 0.47 + 0.572 * Math.sin(a), z + 0.572 * Math.cos(a)], [s * 0.997, 0.47 + 0.572 * Math.sin(a), z + 0.572 * Math.cos(a)], 0.011, 0.009, 6);
      }
      b(black, [s * 0.86, 0.38, z + 0.61], [0.25, 0.34, 0.018], [0.05, 0, 0]);
    }
    // Banderín del bando y espejos
    b(flag, [s * 0.931, 1.03, 1.0], [0.008, 0.1, 0.16], null, 0.002);
    rod(black, [s * 0.9, 1.2, -0.62], [s * 1.06, 1.38, -0.6], 0.012);
    b(black, [s * 1.08, 1.42, -0.6], [0.13, 0.17, 0.05], [0, -s * 0.12, 0], 0.02);
    b(0x9fb2ba, [s * 1.083, 1.42, -0.573], [0.105, 0.14, 0.005], [0, -s * 0.12, 0]);
    // Faro con carcasa, reflector, vidrio tallado y reja; giro arriba y posición abajo
    ring(black, [s * 0.655, 0.93, -2.118], 0.115, 0.02, [0, 0, 0], 28);
    rod(steel, [s * 0.655, 0.93, -2.09], [s * 0.655, 0.93, -2.115], 0.1, 0.108, 24);
    rod(0xece7cc, [s * 0.655, 0.93, -2.112], [s * 0.655, 0.93, -2.128], 0.095, 0.088, 24);
    for (let i = -3; i <= 3; i++) b(0xc9c5ad, [s * 0.655 + i * 0.024, 0.93, -2.1295], [0.004, 0.16 - Math.abs(i) * 0.022, 0.003]);
    for (const q of [-1, 1]) {
      rod(black, [s * 0.655 + q * 0.04, 0.825, -2.15], [s * 0.655 + q * 0.04, 1.035, -2.15], 0.0065, 0.0065, 6);
      rod(black, [s * 0.55, 0.93 + q * 0.04, -2.153], [s * 0.76, 0.93 + q * 0.04, -2.153], 0.0065, 0.0065, 6);
    }
    rod(black, [s * 0.83, 0.98, -2.09], [s * 0.83, 0.98, -2.125], 0.043, 0.043, 16);
    rod(0xf29635, [s * 0.83, 0.98, -2.12], [s * 0.83, 0.98, -2.137], 0.035, 0.028, 16);
    rod(0xe6e2cb, [s * 0.83, 0.875, -2.1], [s * 0.83, 0.875, -2.128], 0.026, 0.022, 14);
    // Asientos de atrás sobre los cajones, con respaldo y agarradera
    b(shade, [s * 0.6, 0.95, 1.4], [0.42, 0.3, 0.98], null, 0.03);
    b(0x45443a, [s * 0.6, 1.14, 1.36], [0.4, 0.09, 0.62], null, 0.04);
    for (let i = -1; i <= 1; i++) b(0x34342c, [s * 0.6 + i * 0.1, 1.187, 1.36], [0.006, 0.005, 0.56]);
    b(0x45443a, [s * 0.6, 1.42, 1.72], [0.4, 0.46, 0.1], [0.12, 0, 0], 0.05);
    // Asientos delanteros con costuras y cabezal
    b(0x45443a, [s * 0.46, 1.02, 0.14], [0.56, 0.13, 0.6], null, 0.05);
    b(0x45443a, [s * 0.46, 1.34, 0.42], [0.54, 0.58, 0.12], [0.14, 0, 0], 0.055);
    for (let i = -2; i <= 2; i++) b(0x34342c, [s * 0.46 + i * 0.09, 1.36, 0.353], [0.006, 0.44, 0.006], [0.14, 0, 0]);
    b(dark, [s * 0.46, 1.36, 0.486], [0.4, 0.4, 0.012], [0.14, 0, 0], 0.005);
    for (const q of [-1, 1]) rod(steel, [s * 0.46 + q * 0.08, 1.6, 0.455], [s * 0.46 + q * 0.08, 1.7, 0.47], 0.008, 0.008, 7);
    b(0x3c3b32, [s * 0.46, 1.73, 0.475], [0.32, 0.15, 0.1], [0.14, 0, 0], 0.045);
    // Jaula antivuelco: arco con codos, largueros al parabrisas y riostras
    rod(black, [s * 0.84, 1.2, 0.72], [s * 0.84, 1.86, 0.7], 0.034, 0.034, 12);
    rod(black, [s * 0.84, 1.86, 0.7], [s * 0.74, 1.965, 0.7], 0.034, 0.034, 12);
    e(black, [s * 0.84, 1.86, 0.7], [0.035, 0.035, 0.035]);
    rod(black, [s * 0.8, 1.9, 0.69], [s * 0.85, 1.79, -0.67], 0.027, 0.027, 12);
    rod(black, [s * 0.82, 1.7, 0.71], [s * 0.8, 1.22, 1.3], 0.025, 0.025, 10);
    b(black, [s * 0.84, 1.225, 0.72], [0.1, 0.02, 0.12], null, 0.005);
    // Parantes del parabrisas con su burlete
    rod(olive, [s * 0.88, 1.2, -0.72], [s * 0.87, 1.78, -0.68], 0.033, 0.03, 10);
    // Luces traseras redondas con aro, gancho de remolque y cadena de la compuerta
    for (const [y, c] of [[1.06, 0xa43a26], [0.93, 0xf29635], [0.82, 0xe6e2cb]]) {
      const r = y > 1 ? 0.052 : 0.038;
      rod(black, [s * 0.8, y, 2.13], [s * 0.8, y, 2.165], r * 1.22, r * 1.22, 16);
      rod(c, [s * 0.8, y, 2.16], [s * 0.8, y, 2.182], r, r * 0.8, 16);
    }
    for (let i = 0; i < 7; i++) ring(steel, [s * (0.84 - i * 0.012), 1.18 - i * 0.03, 2.19], 0.013, 0.0036, [i % 2 ? rad : 0, 0.4, 0], 8);
    ring(0x9c3b28, [s * 0.72, 0.6, 2.3], 0.048, 0.013, [rad, 0, 0], 12);
  }
  rod(black, [-0.745, 1.965, 0.7], [0.745, 1.965, 0.7], 0.034, 0.034, 12);
  // Frente: panel, parrilla hundida con malla y barras, y escudo del radiador
  b(olive, [0, 0.72, -2.075], [1.74, 0.16, 0.06], null, 0.02);
  for (const s of [-1, 1]) b(olive, [s * 0.665, 0.94, -2.07], [0.42, 0.34, 0.05], null, 0.02);
  b(0x0c0e0d, [0, 0.94, -2.05], [0.94, 0.32, 0.04]);
  for (let i = 0; i < 9; i++) b(dark, [0, 0.805 + i * 0.034, -2.085], [0.9, 0.013, 0.036], [0.3, 0, 0], 0.003);
  for (let i = -6; i <= 6; i++) b(black, [i * 0.069, 0.94, -2.078], [0.01, 0.3, 0.02]);
  for (const y of [0.782, 1.098]) b(lit, [0, y, -2.098], [0.96, 0.028, 0.03], null, 0.008);
  for (const s of [-1, 1]) b(lit, [s * 0.47, 0.94, -2.098], [0.028, 0.34, 0.03], null, 0.008);
  // Capó: guardabarros chatos y lomo central más alto, en una sola superficie
  const top = (yf, yh, w = 1) => {
    const half = [[0, yh + 0.018], [0.2, yh + 0.013], [0.4, yh], [0.452, yh - 0.012], [0.468, yf + 0.03], [0.5, yf + 0.012], [0.8, yf + 0.004], [0.87, yf - 0.006], [0.9, yf - 0.035], [0.905, yf - 0.08]];
    return [...half.slice(1).reverse().map(([x, y]) => [-x * w, y]), ...half.map(([x, y]) => [x * w, y])];
  };
  loft(add, olive, [
    { z: -2.125, p: top(1.075, 1.09, 0.985) },
    { z: -2.11, p: top(1.105, 1.135, 0.995) },
    { z: -2.05, p: top(1.122, 1.165) },
    { z: -1.6, p: top(1.13, 1.18) },
    { z: -1.1, p: top(1.138, 1.19) },
    { z: -0.71, p: top(1.144, 1.198) },
  ]);
  for (const s of [-1, 1]) {
    // Trabas de goma del capó, bisagras, rejillas y pisaderas antideslizantes sobre los guardabarros
    for (const z of [-1.95, -1.0]) {
      b(black, [s * 0.462, 1.18, z], [0.03, 0.055, 0.06], null, 0.01);
      rod(steel, [s * 0.445, 1.212, z], [s * 0.482, 1.212, z], 0.008, 0.008, 8);
    }
    b(shade, [s * 0.68, 1.146, -1.32], [0.3, 0.008, 0.85], null, 0.003);
    for (let i = 0; i < 13; i++) b(black, [s * 0.68, 1.152, -1.7 + i * 0.063], [0.27, 0.005, 0.014], [0, s * 0.5, 0]);
    for (let i = 0; i < 5; i++) b(black, [s * 0.24, 1.205, -0.92 + i * 0.03], [0.2, 0.007, 0.011]);
    b(shade, [s * 0.3, 1.213, -0.745], [0.1, 0.022, 0.05], null, 0.006);
  }
  // Pala y hacha con sus soportes y correas
  rod(0x6b5236, [-0.32, 1.232, -1.92], [-0.32, 1.232, -1.05], 0.017);
  loft(add, steel, [{ z: -2.05, p: [[-0.33, 1.226], [-0.32, 1.222], [-0.31, 1.226]] }, { z: -1.98, p: [[-0.4, 1.238], [-0.32, 1.222], [-0.24, 1.238]] }, { z: -1.85, p: [[-0.4, 1.242], [-0.32, 1.226], [-0.24, 1.242]] }, { z: -1.8, p: [[-0.34, 1.245], [-0.32, 1.246], [-0.3, 1.245]] }]);
  rod(0x6b5236, [0.32, 1.23, -1.85], [0.32, 1.23, -1.12], 0.015);
  b(0x8c2f22, [0.33, 1.23, -1.87], [0.09, 0.022, 0.07], null, 0.006);
  b(steel, [0.395, 1.23, -1.87], [0.05, 0.014, 0.12], null, 0.004);
  for (const x of [-0.32, 0.32]) for (const z of [-1.68, -1.25]) {
    b(black, [x, 1.225, z], [0.07, 0.05, 0.03], null, 0.012);
    b(steel, [x, 1.253, z], [0.026, 0.006, 0.034], null, 0.002);
  }
  // Paragolpes con malacate de cable, guía de rodillos, gancho y defensa curva
  b(black, [0, 0.62, -2.2], [1.86, 0.19, 0.17], null, 0.035);
  b(dark, [0, 0.5, -2.1], [1.1, 0.02, 0.3], [-0.5, 0, 0]);
  b(dark, [0, 0.775, -2.225], [0.46, 0.13, 0.17], null, 0.02);
  for (const s of [-1, 1]) {
    rod(grey, [s * 0.15, 0.785, -2.25], [s * 0.21, 0.785, -2.25], 0.066, 0.066, 18);
    rod(steel, [s * 0.075, 0.67, -2.315], [s * 0.075, 0.76, -2.315], 0.016, 0.016, 10);
    ring(0x9c3b28, [s * 0.72, 0.58, -2.315], 0.05, 0.014, [rad, 0, 0], 14);
    b(black, [s * 0.72, 0.62, -2.285], [0.06, 0.1, 0.03], null, 0.006);
    rod(black, [s * 0.4, 0.68, -2.27], [s * 0.4, 1.12, -2.26], 0.029, 0.029, 12);
    rod(black, [s * 0.4, 1.12, -2.26], [s * 0.35, 1.17, -2.245], 0.029, 0.029, 12);
    e(black, [s * 0.4, 1.12, -2.26], [0.03, 0.03, 0.03]);
    rod(black, [s * 0.4, 1.02, -2.265], [s * 0.84, 0.86, -2.23], 0.022, 0.022, 10);
    rod(black, [s * 0.84, 0.86, -2.23], [s * 0.84, 0.68, -2.22], 0.022, 0.022, 10);
    // Faros auxiliares sobre la defensa
    rod(black, [s * 0.21, 1.235, -2.2], [s * 0.21, 1.235, -2.265], 0.055, 0.07, 18);
    rod(0xe9e2bd, [s * 0.21, 1.235, -2.262], [s * 0.21, 1.235, -2.276], 0.062, 0.058, 18);
    rod(black, [s * 0.21, 1.17, -2.245], [s * 0.21, 1.2, -2.235], 0.01, 0.01, 7);
  }
  rod(black, [-0.36, 1.17, -2.245], [0.36, 1.17, -2.245], 0.029, 0.029, 12);
  rod(black, [-0.4, 0.92, -2.268], [0.4, 0.92, -2.268], 0.02, 0.02, 10);
  rod(steel, [-0.14, 0.785, -2.25], [0.14, 0.785, -2.25], 0.042, 0.042, 16);
  for (let i = 0; i < 13; i++) ring(0x8c8f88, [-0.12 + i * 0.02, 0.785, -2.25], 0.05, 0.0075, [0, rad, 0], 14);
  rod(0x8c8f88, [0.02, 0.76, -2.3], [0, 0.715, -2.33], 0.007, 0.007, 7);
  ring(0x9c3b28, [0, 0.685, -2.335], 0.028, 0.009, [0, 0, 0], 12);
  // Marco del parabrisas rebatible, división central y limpiaparabrisas articulados
  b(olive, [0, 1.2, -0.72], [1.78, 0.08, 0.1], null, 0.014);
  b(olive, [0, 1.77, -0.685], [1.76, 0.06, 0.07], null, 0.014);
  b(olive, [0, 1.48, -0.7], [0.04, 0.52, 0.04], null, 0.008);
  for (const s of [-1, 1]) {
    rod(steel, [s * 0.45, 1.245, -0.765], [s * 0.45, 1.245, -0.74], 0.016, 0.016, 10);
    rod(black, [s * 0.45, 1.25, -0.755], [s * 0.3, 1.45, -0.735], 0.007, 0.006, 6);
    b(black, [s * 0.3, 1.45, -0.728], [0.011, 0.28, 0.016], [0, 0, s * 0.62], 0.003);
  }
  // Mampara y tablero (el detalle del interior propio lo suma cabin.js)
  b(shade, [0, 1.0, -0.66], [1.68, 0.36, 0.08]);
  b(black, [0, 1.18, -0.56], [1.62, 0.06, 0.26], null, 0.02);
  b(dark, [-0.46, 1.2, -0.48], [0.4, 0.12, 0.04]);
  for (let i = 0; i < 3; i++) rod(0xd8d2b4, [-0.6 + i * 0.14, 1.2, -0.458], [-0.6 + i * 0.14, 1.2, -0.455], 0.035, 0.035, 10);
  rod(black, [-0.46, 1.158, -0.51], [-0.46, 1.27, -0.295], 0.035);
  // Toma de aire elevada por el parante derecho, con sus abrazaderas
  rod(black, [0.93, 1.08, -1.25], [0.965, 1.12, -0.92], 0.047, 0.047, 14);
  rod(black, [0.965, 1.12, -0.92], [0.965, 1.24, -0.79], 0.047, 0.047, 14);
  rod(black, [0.965, 1.24, -0.79], [0.945, 1.86, -0.735], 0.047, 0.047, 14);
  for (const [y, z] of [[1.36, -0.78], [1.68, -0.752]]) b(steel, [0.94, y, z], [0.12, 0.022, 0.11], null, 0.004);
  rod(black, [0.945, 1.85, -0.735], [0.945, 1.97, -0.735], 0.058, 0.07, 14);
  e(black, [0.945, 1.97, -0.735], [0.07, 0.03, 0.07]);
  for (let i = 0; i < 5; i++) b(dark, [0.945, 1.89 + i * 0.016, -0.805], [0.07, 0.006, 0.008]);
  // Piso acanalado, compuerta estampada, paragolpes trasero y enganche
  b(dark, [0, 0.82, 0.8], [1.66, 0.06, 2.6]);
  for (let i = -6; i <= 6; i++) b(0x33352f, [i * 0.11, 0.853, 1.1], [0.05, 0.01, 1.9]);
  b(olive, [0, 0.95, 2.13], [1.72, 0.5, 0.06], null, 0.018);
  for (const s of [-1, 1]) for (const [a, c] of [[0.76, 1.13], [1.13, 0.76]]) rod(lit, [s * 0.06 + s * 0.02, a, 2.163], [s * 0.62, c, 2.163], 0.012, 0.012, 7);
  b(black, [0, 0.62, 2.2], [1.82, 0.16, 0.15], null, 0.03);
  b(steel, [0, 0.704, 2.2], [0.7, 0.006, 0.12]);
  b(black, [0, 0.52, 2.24], [0.12, 0.1, 0.12], null, 0.01);
  ring(steel, [0, 0.52, 2.33], 0.04, 0.012, [rad, 0, 0], 14);
  b(black, [0, 1.06, 2.2], [0.26, 0.28, 0.12], null, 0.03);
  // Bidones atrás en su canasto y antena látigo con resorte
  b(black, [0.62, 1.22, 2.24], [0.42, 0.03, 0.22], null, 0.006);
  for (const x of [0.42, 0.82]) rod(black, [x, 1.22, 2.33], [x, 1.42, 2.33], 0.009, 0.009, 7);
  rod(black, [0.42, 1.42, 2.33], [0.82, 1.42, 2.33], 0.009, 0.009, 7);
  can({ b, rod }, team ? 0x7d6b47 : 0x474e36, [0.62, 1.47, 2.245], 0.34, 0.46, 0.16);
  rod(black, [-0.86, 1.2, 2.0], [-0.86, 1.3, 2.0], 0.024, 0.018, 10);
  for (let i = 0; i < 6; i++) ring(steel, [-0.86, 1.31 + i * 0.014, 2.0], 0.014, 0.005, [rad, 0, 0], 10);
  rod(black, [-0.86, 1.38, 2.0], [-0.89, 3.0, 2.1], 0.0075, 0.003, 6);
  // Planchas para arena del lado izquierdo, sujetas a la jaula
  b(steel, [-0.945, 1.4, 1.42], [0.022, 0.29, 1.24], null, 0.008);
  for (let i = 0; i < 9; i++) for (const y of [1.335, 1.465]) {
    rod(black, [-0.955, y, 0.9 + i * 0.13], [-0.959, y, 0.9 + i * 0.13], 0.034, 0.034, 12);
    ring(0x8c8f88, [-0.957, y, 0.9 + i * 0.13], 0.036, 0.004, [0, rad, 0], 12);
  }
  for (const z of [1.02, 1.82]) {
    b(black, [-0.955, 1.4, z], [0.026, 0.33, 0.035], null, 0.006);
    b(steel, [-0.972, 1.4, z], [0.01, 0.045, 0.05], null, 0.003);
  }
  // Rueda de auxilio con su traba
  let spare = rubber();
  spare.position.set(-0.18, 1.1, 2.36);
  spare.rotation.y = rad;
  v.add(spare);
  rod(black, [-0.18, 1.1, 2.2], [-0.18, 1.1, 2.54], 0.03, 0.03, 10);
  for (const a of [0.5, 2.6, 4.7]) rod(steel, [-0.18, 1.1, 2.545], [-0.18 + 0.1 * Math.cos(a), 1.1 + 0.1 * Math.sin(a), 2.545], 0.014, 0.014, 8);
  for (const s of [-1, 1]) {
    for (const z of [-AX, AX]) {
      let wheel = rubber();
      wheel.position.set(0.878 * s, 0.43, z);
      wheel.name = 'wheel';
      v.add(wheel);
    }
  }
  for (let z of [2.2, -2.2]) {
    let tag = label(team ? 'V2 • 174' : 'V1 • 172');
    tag.scale.set(0.42, 0.088, 1);
    tag.position.set(z > 0 ? 0.42 : 0.4, 0.62, z > 0 ? 2.278 : -2.289);
    if (z < 0) tag.rotation.y = Math.PI;
    v.add(tag);
  }
  const [body, fine] = split('paint');
  for (const m of [body, fine]) {
    weather(m.geometry);
    m.material = camoFor('paint', team);
  }
  body.name = 'body';
  v.add(body, fine);
  // Capota de lona sobre arcos, con los costados y la parte de atrás enrollados: los de atrás ven y
  // tiran para afuera. Se hunde entre arco y arco y tiene costuras.
  {
    const { b: cb, rod: cr, ring: co, end: ce, add: ca } = parts(1),
      rib = [0.74, 1.42, 2.1],
      half = [[0, 2.0], [0.3, 1.992], [0.56, 1.965], [0.72, 1.915], [0.82, 1.83], [0.86, 1.74], [0.872, 1.66]],
      sec = (z) => {
        const near = Math.min(...rib.map((r) => Math.abs(z - r))),
          sag = Math.min(1, near / 0.34) ** 1.4 * 0.026;
        const pts = half.map(([x, y], i) => {
          const w = 0.006 * Math.sin(z * 21 + i * 1.9) * Math.min(1, near * 6);
          return [x * (1 - sag * 0.5) + w, y - sag * (1.2 - i * 0.12) + w * 0.6];
        });
        return [...pts.slice(1).reverse().map(([x, y]) => [-x, y]), ...pts];
      },
      rows = [];
    for (let i = 0; i <= 28; i++) rows.push({ z: 0.68 + (i / 28) * 1.48, p: sec(0.68 + (i / 28) * 1.48) });
    loft(ca, canvas, rows);
    const hem = team ? 0x8d7d5c : 0x4c4e3b;
    for (const s of [-1, 1]) {
      // Costado enrollado con correas y hebillas
      for (let i = 0; i < 10; i++) cr(i % 2 ? canvas : hem, [s * 0.885, 1.645 + 0.006 * Math.sin(i * 1.7), 0.69 + i * 0.147], [s * 0.885, 1.645 + 0.006 * Math.sin(i * 1.7 + 1), 0.69 + (i + 1) * 0.147], 0.048 + 0.004 * Math.sin(i * 2.7), 0.05, 10);
      for (const z of [0.86, 1.3, 1.75, 2.06]) {
        co(black, [s * 0.885, 1.645, z], 0.053, 0.008, [0, 0, 0], 14);
        cb(steel, [s * 0.94, 1.645, z], [0.012, 0.036, 0.03], null, 0.003);
      }
      // Costuras longitudinales
      cr(hem, [s * 0.565, 1.968, 0.7], [s * 0.565, 1.968, 2.14], 0.0045, 0.0045, 5);
    }
    for (let i = 0; i < 12; i++) cr(i % 2 ? canvas : hem, [-0.8 + i * 0.133, 1.78 + 0.007 * Math.sin(i * 2), 2.17], [-0.8 + (i + 1) * 0.133, 1.78 + 0.007 * Math.sin(i * 2 + 1), 2.17], 0.05, 0.052, 10);
    for (const x of [-0.55, 0, 0.55]) co(black, [x, 1.78, 2.17], 0.055, 0.008, [0, rad, 0], 14);
    // Arcos de caño por dentro
    for (const z of rib) {
      const pts = half.slice().reverse().map(([x, y]) => [-x * 0.985, y - 0.022]).concat(half.slice(1).map(([x, y]) => [x * 0.985, y - 0.022]));
      for (let i = 0; i < pts.length - 1; i++) cr(black, [...pts[i], z], [...pts[i + 1], z], 0.013, 0.013, 7);
      for (const s of [-1, 1]) cr(black, [s * 0.86, 1.2, z], [s * 0.86, 1.65, z], 0.015, 0.015, 8);
    }
    // Red enrollada y bolso atados al techo
    for (let i = 0; i < 11; i++)
      cr(i % 3 ? (team ? 0x85754f : 0x4b5238) : team ? 0x6a5c40 : 0x363c2a, [-0.52 + i * 0.1, 2.085 + 0.012 * Math.sin(i * 2.3), 1.16 + 0.012 * Math.cos(i * 1.7)], [-0.41 + i * 0.1, 2.085 + 0.012 * Math.sin(i * 2.3 + 1), 1.16], 0.092 + 0.01 * Math.sin(i * 3.1), 0.098, 11);
    for (const x of [-0.32, 0.36]) co(black, [x, 2.085, 1.16], 0.105, 0.01, [0, rad, 0], 16);
    cb(team ? 0x7d6a48 : 0x4a4d38, [-0.1, 2.085, 1.72], [0.72, 0.2, 0.36], null, 0.085);
    cb(team ? 0x6d5c3d : 0x3e4130, [-0.1, 2.075, 1.535], [0.34, 0.13, 0.05], null, 0.022);
    for (const x of [-0.32, 0.12]) cb(black, [x, 2.09, 1.72], [0.032, 0.208, 0.37], null, 0.07);
    const tarp = ce('canvas');
    weather(tarp.geometry);
    tarp.material = tarp.material.clone();
    tarp.material.side = T.DoubleSide;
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
  // La carrocería y sus piezas chicas se hunden juntas.
  for (const name of ['body', 'detail']) dent(obj.getObjectByName(name), dents);
  obj.userData.detailNow = -1;
}
function dent(body, dents) {
  if (body?.userData.fullGeo) body.geometry = body.userData.fullGeo;
  if (!body?.geometry?.attributes?.position || !body?.geometry?.attributes?.color) return;
  if (!body.userData.base) {
    // Cada vehículo necesita su propia copia para deformarse por separado.
    body.geometry = body.geometry.clone();
    body.userData.base = {
      pos: Float32Array.from(body.geometry.attributes.position.array),
      col: Float32Array.from(body.geometry.attributes.color.array),
    };
  }
  const P = body.geometry.attributes.position,
    C = body.geometry.attributes.color,
    { pos, col } = body.userData.base,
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
  reshaped(body);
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

// De lejos no se dibujan los bulones, costuras y nervios de los vehículos.
export function trimDetail(obj, distance, limit) {
  const fine = (obj.userData.fine ??= (() => {
    const list = [];
    obj.traverse((m) => m.name === 'detail' && list.push(m));
    return list;
  })());
  for (const m of fine) m.visible = distance < limit;
}
