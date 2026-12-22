// Coreografías del arma en primera persona: recargas por etapas, guardar y sacar, cuchillo y
// carácter del retroceso. Solo calcula poses; rifle.js las aplica.
//
// Todo está en el espacio del arma (cañón hacia -Z, metros y radianes). Los momentos de cada
// etapa coinciden con los golpes de las grabaciones, medidos como las reproduce sound.js
// (reload-el: 0,03 · 0,36 · 0,60 · 0,93 y pistol-el: 0 · 0,31 · 0,56 · 0,73 · 0,93), así lo que
// se oye es lo que se ve.
import * as T from 'three';
import { familyOf, isShort } from './shared.js';

// Dónde descansa la mano izquierda en el arma que se está usando y con qué guante.
export const REST = { pos: new T.Vector3(0, 0.027, -0.307), glove: 'rail' };
export function setRest(slot, grip) {
  const post = slot === 6 ? POST.tube : grip && !isShort(slot) && slot !== 5 ? POST.kit : null;
  REST.glove = isShort(slot) ? 'support' : post ? 'hold' : 'rail';
  if (post) REST.pos.copy(post);
  else if (isShort(slot)) REST.pos.copy(SUPPORT);
  else (REST.pos.copy(RAIL).y += RISE[slot] ?? 0);
  return REST;
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const smooth = (x) => ((x = clamp01(x)), x * x * (3 - 2 * x));
const smoother = (x) => ((x = clamp01(x)), x * x * x * (x * (x * 6 - 15) + 10));
const span = (u, a, b) => smoother((u - a) / (b - a));

// Pista de claves [u, x, y, z, rx, ry, rz] con curva de Hermite: pasa por cada clave sin
// frenarse en todas, así el movimiento es uno solo y no una suma de tramos.
export function track(keys, u, out) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && u >= keys[i + 1][0]) i++;
  const a = keys[i],
    b = keys[i + 1],
    p = keys[i - 1],
    q = keys[i + 2],
    h = b[0] - a[0],
    t = clamp01((u - a[0]) / h),
    t2 = t * t,
    t3 = t2 * t;
  for (let k = 1; k < a.length; k++) {
    const ma = p ? (b[k] - p[k]) / (b[0] - p[0]) : 0,
      mb = q ? (q[k] - a[k]) / (q[0] - a[0]) : 0;
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * mb;
  }
  return out;
}

const V = (x, y, z) => new T.Vector3(x, y, z),
  E = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
const RAIL = V(0, 0.027, -0.307),
  // Cuánto sube la mano de apoyo en cada arma: la palma tiene que tocar el guardamanos, y no
  // todos bajan hasta la misma altura (antes quedaba entre 7 y 30 mm por debajo).
  RISE = { 0: 0.02, 1: 0.014, 2: 0.015, 7: 0.006, 8: 0.009, 10: 0.013, 11: 0.017, 12: 0.013, 13: 0.02, 14: 0.014 },
  // Con empuñadura vertical (la del LC-90 o la que se monta en el riel) la mano la toma en puño.
  POST = { tube: V(-0.005, 0.03, -0.299), kit: V(-0.005, 0.012, -0.374) },
  SUPPORT = V(-0.025, -0.014, -0.024),
  LEVEL = new T.Quaternion(),
  POUCH = V(-0.2, -0.42, 0.04),
  POUCH_Q = E(0.5, 0.3, -0.5);
// Momentos: grab toma el cargador, out sale, pouch está en el portacargadores, meet llega con el
// nuevo a la boca, seat traba, last es el cierre del mecanismo.
const LONG = { grab: 0.22, out: 0.35, pouch: 0.45, meet: 0.545, seat: 0.604, last: 0.928 },
  SHORT = { grab: 0.18, out: 0.3, pouch: 0.4, meet: 0.5, seat: 0.73, last: 0.927 };
const PISTOL_AXIS = V(0, -0.961, 0.276);

// mag: nombre de la pieza; seat: dónde queda puesta; hold: mano respecto de la pieza; axis: hacia
// dónde sale; tilt: giro con el que entra. gun/dry: pistas del arma; end: cómo se cierra.
const GUNS = {
  // AR-4: cargador recto; vacío, cae solo y se cierra con una palmada en el retén izquierdo.
  0: {
    time: LONG, mag: 'mag#', abs: true, seat: V(0, 0.026, -0.1), hold: V(-0.024, -0.091, -0.013), axis: V(0, -1, 0.12).normalize(),
    tilt: E(0.22, 0, 0.08), end: 'slap', at: V(-0.036, 0.06, -0.045), atQ: E(0.1, 0.1, -0.35),
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.04, 0.012, -0.02, 0.2, -0.16, -0.42], [0.32, -0.055, 0.02, -0.02, 0.28, -0.2, -0.62], [0.38, -0.05, 0.0, -0.01, 0.2, -0.2, -0.66], [0.53, -0.055, 0.03, 0, 0.36, -0.24, -0.54], [0.62, -0.05, 0.026, 0, 0.3, -0.2, -0.5], [0.8, -0.02, 0.0, 0, 0.09, -0.06, -0.16], [1, 0, 0, 0, 0, 0, 0]],
    dry: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.03, 0.03, -0.02, 0.3, -0.1, -0.3], [0.3, -0.045, 0.045, -0.02, 0.36, -0.16, -0.5], [0.4, -0.05, 0.02, -0.01, 0.24, -0.2, -0.62], [0.53, -0.055, 0.03, 0, 0.36, -0.24, -0.54], [0.62, -0.05, 0.026, 0, 0.3, -0.22, -0.5], [0.8, -0.03, 0.025, 0.01, 0.16, -0.34, -0.3], [0.92, -0.02, 0.02, 0.01, 0.12, -0.3, -0.2], [1, 0, 0, 0, 0, 0, 0]],
  },
  // FAL-7: cargador pesado que engancha adelante y se hamaca hacia atrás; palanca izquierda.
  1: {
    time: LONG, mag: 'mag#', abs: true, seat: V(0, 0.026, -0.1), hold: V(-0.018, -0.091, -0.007), axis: V(0, -0.94, -0.34).normalize(),
    tilt: E(-0.62, 0, 0), rock: true, end: 'pull', at: V(-0.052, 0.082, -0.215), atQ: E(0, 0.25, -0.5), pull: 0.075,
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.04, 0.0, 0, 0.14, -0.22, -0.5], [0.32, -0.055, 0.015, 0.01, 0.2, -0.3, -0.72], [0.39, -0.045, -0.015, 0.02, 0.1, -0.3, -0.78], [0.53, -0.06, 0.025, 0.02, 0.3, -0.32, -0.68], [0.63, -0.05, 0.02, 0.01, 0.2, -0.26, -0.6], [0.82, -0.02, -0.004, 0, 0.06, -0.08, -0.2], [1, 0, 0, 0, 0, 0, 0]],
    dry: [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.04, 0.0, 0, 0.14, -0.22, -0.5], [0.32, -0.055, 0.015, 0.01, 0.2, -0.3, -0.72], [0.39, -0.045, -0.015, 0.02, 0.1, -0.3, -0.78], [0.53, -0.06, 0.025, 0.02, 0.3, -0.32, -0.68], [0.63, -0.05, 0.02, 0.01, 0.2, -0.26, -0.5], [0.8, -0.03, 0.0, 0, 0.08, -0.32, -0.34], [0.9, -0.025, -0.004, 0.035, 0.13, -0.3, -0.3], [1, 0, 0, 0, 0, 0, 0]],
  },
  // C-9: vacía, primero se traba la palanca atrás; al final, manotazo hacia abajo y cierra.
  2: {
    time: LONG, mag: 'mag#', abs: true, seat: V(0, 0.026, -0.1), hold: V(-0.018, -0.091, -0.007), axis: V(0, -1, 0.05).normalize(),
    tilt: E(0.16, 0, -0.06), end: 'chop', at: V(-0.058, 0.1, -0.3), atQ: E(0, 0.2, -0.55), pull: 0.085,
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.03, 0.03, 0.02, 0.32, -0.1, -0.3], [0.32, -0.04, 0.045, 0.03, 0.42, -0.14, -0.44], [0.38, -0.04, 0.02, 0.03, 0.32, -0.16, -0.5], [0.53, -0.045, 0.05, 0.03, 0.46, -0.16, -0.4], [0.62, -0.04, 0.045, 0.02, 0.38, -0.14, -0.34], [0.8, -0.015, 0.008, 0.005, 0.1, -0.04, -0.1], [1, 0, 0, 0, 0, 0, 0]],
    dry: [[0, 0, 0, 0, 0, 0, 0], [0.09, -0.02, 0.0, 0, 0.06, -0.24, -0.1], [0.17, -0.02, 0.004, 0.03, 0.12, -0.26, -0.14], [0.33, -0.04, 0.045, 0.03, 0.42, -0.14, -0.44], [0.53, -0.045, 0.05, 0.03, 0.46, -0.16, -0.4], [0.62, -0.04, 0.045, 0.02, 0.36, -0.16, -0.32], [0.8, -0.02, 0.012, 0, 0.12, -0.26, 0.02], [0.92, -0.02, -0.004, 0, 0.04, -0.24, 0.06], [1, 0, 0, 0, 0, 0, 0]],
  },
  // P-9: arma adentro y arriba, cargador que cae, palma desde abajo; el pulgar suelta la corredera.
  3: {
    time: SHORT, mag: 'mag#', seat: V(0, 0, 0), hold: V(-0.014, -0.082, 0.026), axis: PISTOL_AXIS, tilt: E(-0.06, 0, 0.1), palm: true, end: 'thumb',
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.045, 0.045, 0.03, 0.42, 0.12, -0.24], [0.3, -0.06, 0.06, 0.045, 0.5, 0.2, -0.38], [0.5, -0.06, 0.065, 0.05, 0.46, 0.22, -0.4], [0.72, -0.055, 0.055, 0.045, 0.36, 0.18, -0.32], [0.9, -0.02, 0.018, 0.015, 0.1, 0.06, -0.08], [1, 0, 0, 0, 0, 0, 0]],
  },
  // P-45: más pesada; vacía, la mano toma la corredera por arriba y la suelta.
  4: {
    time: SHORT, mag: 'mag#', seat: V(0, 0, 0), hold: V(-0.014, -0.082, 0.026), axis: PISTOL_AXIS, tilt: E(-0.08, 0, 0.12), palm: true, end: 'rack',
    at: V(-0.03, 0.09, 0.012), atQ: E(0.1, 0.15, -0.38), pull: 0.034,
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.04, 0.035, 0.02, 0.32, 0.1, -0.34], [0.3, -0.06, 0.05, 0.035, 0.42, 0.18, -0.52], [0.5, -0.06, 0.06, 0.04, 0.4, 0.2, -0.5], [0.72, -0.055, 0.05, 0.04, 0.32, 0.16, -0.4], [0.9, -0.02, 0.018, 0.015, 0.1, 0.06, -0.1], [1, 0, 0, 0, 0, 0, 0]],
    dry: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.04, 0.035, 0.02, 0.32, 0.1, -0.34], [0.3, -0.06, 0.05, 0.035, 0.42, 0.18, -0.52], [0.5, -0.06, 0.06, 0.04, 0.4, 0.2, -0.5], [0.72, -0.055, 0.05, 0.04, 0.3, 0.16, -0.36], [0.83, -0.045, 0.02, 0.03, 0.08, 0.26, 0.12], [0.92, -0.04, 0.015, 0.05, 0.12, 0.26, 0.14], [1, 0, 0, 0, 0, 0, 0]],
  },
  // AL-100: sube la tapa, saca la caja, cuelga otra, acomoda la cinta, golpea la tapa y carga.
  7: {
    time: { grab: 0.24, out: 0.35, pouch: 0.47, meet: 0.56, seat: 0.604, last: 0.928 }, mag: 'ammoBox', seat: V(0, 0, 0), hold: V(-0.062, -0.055, -0.1),
    axis: V(-0.35, -0.93, 0).normalize(), tilt: E(0.05, 0, 0.28), end: 'cover', at: V(-0.045, 0.1, 0.0), atQ: E(0.15, 0.1, -0.3),
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.07, -0.03, -0.02, 0, 0.1, -0.05, -0.12], [0.2, -0.04, -0.05, -0.03, 0.12, -0.12, -0.3], [0.34, -0.03, -0.03, -0.03, 0.14, -0.18, -0.42], [0.41, -0.02, -0.045, -0.02, 0.08, -0.18, -0.4], [0.58, -0.035, -0.02, -0.03, 0.18, -0.18, -0.38], [0.7, -0.04, -0.05, -0.03, 0.06, -0.1, -0.24], [0.8, -0.04, -0.045, -0.02, 0.04, -0.06, -0.14], [0.9, -0.03, 0.0, 0.0, 0.06, 0.08, 0.1], [1, 0, 0, 0, 0, 0, 0]],
  },
  // TP-8: la derecha abre el cerrojo, la izquierda cambia el cargador y la derecha lo cierra.
  8: {
    time: LONG, mag: 'mag8', seat: V(0, 0, 0), hold: V(-0.018, -0.03, -0.08), axis: V(0, -1, 0.08).normalize(), tilt: E(0.2, 0, 0.05), end: 'bolt',
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.09, -0.04, 0.03, -0.05, 0.12, 0.14, 0.24], [0.17, -0.04, 0.03, -0.045, 0.14, 0.1, 0.16], [0.32, -0.05, 0.03, -0.03, 0.24, -0.1, -0.4], [0.39, -0.045, 0.01, -0.02, 0.18, -0.12, -0.46], [0.54, -0.05, 0.035, -0.02, 0.3, -0.14, -0.4], [0.63, -0.045, 0.03, -0.02, 0.22, -0.08, -0.28], [0.8, -0.04, 0.035, -0.05, 0.12, 0.14, 0.24], [0.91, -0.03, 0.025, -0.04, 0.09, 0.11, 0.2], [1, 0, 0, 0, 0, 0, 0]],
  },
};
// Armas nuevas: misma coreografía de su familia, con su cargador y su manera de cerrar.
// abs: el cargador se ubica en coordenadas del arma. reach: hasta dónde va la mano derecha para
// montarla (con el arma vacía); open: queda abierta sin balas.
const BOX = { seat: V(0, 0.026, -0.1), hold: V(-0.018, -0.091, -0.007), abs: true };
Object.assign(GUNS, {
  10: { ...GUNS[1], ...BOX, mag: 'mag10', hold: V(-0.025, -0.091, -0.016), end: 'right', at: null, dry: null, reach: [0.05, 0.066, -0.12], pull: 0.036 },
  11: { ...GUNS[1], ...BOX, mag: 'mag11', hold: V(-0.026, -0.091, -0.009), rock: false, axis: V(0, -1, 0.02).normalize(), tilt: E(0.16, 0, 0.06), end: 'right', at: null, dry: null, reach: [0.052, 0.064, -0.122], pull: 0.036, open: true },
  12: { ...GUNS[2], ...BOX, mag: 'mag12', at: V(-0.055, 0.103, -0.303) },
  13: { ...GUNS[1], ...BOX, mag: 'mag13', rock: false, axis: V(0, -1, 0.05).normalize(), tilt: E(0.18, 0, 0.05), at: V(-0.05, 0.083, -0.212) },
  14: { ...GUNS[1], ...BOX, mag: 'mag14', hold: V(-0.06, -0.088, 0.004), end: 'right', at: null, dry: null, reach: [0.05, 0.066, -0.12], pull: 0.036 },
  15: { ...GUNS[3], mag: 'mag15' },
  16: { ...GUNS[3], mag: 'mag16', abs: true, seat: V(-0.04, 0.046, -0.0265), hold: V(-0.02, -0.012, 0.03), axis: V(-0.12, -0.1, 1).normalize(), tilt: E(0.12, -0.25, 0.5), end: 'wheel',
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.03, 0.05, 0.02, 0.5, -0.1, 0.42], [0.24, -0.035, 0.08, 0.03, 1.0, -0.12, 0.5], [0.36, -0.05, 0.05, 0.04, 0.3, -0.18, 0.34], [0.5, -0.06, 0.03, 0.05, -0.12, -0.3, 0.2], [0.73, -0.055, 0.03, 0.045, -0.1, -0.28, 0.2], [0.86, -0.04, 0.03, 0.03, 0.16, -0.12, -0.24], [1, 0, 0, 0, 0, 0, 0]] },
  17: { ...GUNS[3], mag: 'mag17', hold: V(-0.014, -0.094, 0.03) },
});
for (const [slot, g] of Object.entries(GUNS)) {
  if (g.mag === 'mag#') g.mag = 'mag' + slot;
  g.quat = POUCH_Q;
  g.pouch = POUCH;
  g.ready = g.seat.clone().addScaledVector(g.axis, g.mag === 'ammoBox' ? 0.15 : 0.13);
}

const P = {
  gun: [0, 0, 0, 0, 0, 0], magPos: new T.Vector3(), magQ: new T.Quaternion(), magOn: true, falling: 0,
  hand: new T.Vector3(), handQ: new T.Quaternion(), glove: 'mag', back: 0, lift: 0, grab: 0, travel: 0, cover: 0, belt: true, mag: 'mag', abs: false, reach: null, crane: 0, loaded: true,
};
const _p = new T.Vector3(),
  _q = new T.Quaternion(),
  _p2 = new T.Vector3(),
  _q2 = new T.Quaternion();
const holding = (g, pos, q, outP, outQ) => {
  outP.copy(g.hold).applyQuaternion(q).add(pos);
  outQ.copy(q);
};
// Lleva la mano de donde está (hand/handQ) hasta p2/q2 en arco.
function reachTo(k, p2, q2, dx = 0, dy = 0, dz = 0) {
  const arc = Math.sin(Math.PI * k);
  P.hand.lerp(p2, k);
  P.hand.x += dx * arc;
  P.hand.y += dy * arc;
  P.hand.z += dz * arc;
  P.handQ.slerp(q2, k);
}

const LIFT = { 0: [-0.035, 0.085, -0.07], 1: [-0.03, 0.09, -0.08], 2: [-0.035, 0.07, -0.07], 3: [-0.055, 0.085, -0.11], 4: [-0.055, 0.09, -0.11], 7: [-0.03, 0.1, -0.12], 8: [-0.03, 0.075, -0.06] };
export const magName = (slot) => GUNS[slot]?.mag ?? 'mag';
export const hasReload = (slot) => !!GUNS[slot];
// Pose completa de la recarga en u (0 a 1). dry: con el arma vacía.
export function reloadPose(slot, u, dry) {
  const g = GUNS[slot],
    kind = familyOf(slot),
    wheel = g.end === 'wheel',
    t = g.time,
    short = t === SHORT,
    rest = REST.pos,
    restGlove = REST.glove;
  track(dry && g.dry ? g.dry : g.gun, u, P.gun);
  // Durante la recarga el arma sube y se aleja: la boca del cargador queda a la vista.
  const up = smoother(u / 0.17) * smoother((1 - u) / 0.2),
    lift = LIFT[slot] ?? LIFT[kind];
  P.gun[0] += lift[0] * up;
  P.gun[1] += lift[1] * up;
  P.gun[2] += lift[2] * up;
  P.mag = g.mag;
  P.back = P.lift = P.grab = P.cover = 0;
  P.travel = 0;
  P.falling = 0;
  P.belt = true;
  P.abs = !!g.abs;
  P.reach = null;
  // Revólver: el tambor sale, el arma apunta arriba para que caigan las vainas y el cargador rápido
  // mete los seis juntos; después se cierra con un golpe de muñeca.
  P.crane = wheel ? smooth((u - 0.03) / 0.07) * (1 - clamp01((u - 0.83) / 0.055) ** 2) : 0;
  P.loaded = !wheel || u < 0.2 || u > t.seat;
  // Vacía y con retén, el cargador cae por su peso y la mano ya va a buscar el otro.
  const drops = wheel || (dry && (kind === 0 || kind === 2 || short)),
    release = t.out - 0.05;

  // --- Cargador ---
  if (u < (drops ? release : t.out)) {
    P.magPos.copy(g.seat);
    P.magQ.identity();
    P.magOn = true;
  } else if (u < t.pouch) {
    P.magOn = true;
    if (drops) {
      P.magPos.copy(g.seat);
      P.magQ.identity();
      P.falling = u - release; // rifle.js lo deja caer con la gravedad del mundo
    } else {
      const k = (u - t.out) / (t.pouch - t.out),
        pull = smooth(k / 0.38),
        away = smoother((k - 0.22) / 0.78);
      if (g.rock) P.magQ.slerpQuaternions(LEVEL, g.tilt, pull);
      else P.magQ.identity();
      P.magPos.copy(g.seat).addScaledVector(g.axis, 0.1 * pull);
      _p.copy(g.pouch).sub(_p2.copy(g.hold).applyQuaternion(g.quat));
      P.magPos.lerp(_p, away);
      P.magQ.slerp(g.quat, away);
    }
  } else if (u < t.meet) {
    const k = span(u, t.pouch, t.meet);
    _p.copy(g.pouch).sub(_p2.copy(g.hold).applyQuaternion(g.quat));
    P.magPos.copy(_p).lerp(g.ready, k);
    P.magPos.x -= 0.03 * Math.sin(Math.PI * k);
    P.magQ.slerpQuaternions(g.quat, g.tilt, k);
    P.magOn = true;
  } else if (u < t.seat) {
    const k = (u - t.meet) / (t.seat - t.meet);
    // Pistolas: entra casi todo de un viaje, espera y la palma lo termina de meter.
    const near = 1 - 0.022 / 0.13,
      go = g.palm ? (k < 0.32 ? smooth(k / 0.32) * near : k < 0.82 ? near : near + (1 - near) * ((k - 0.82) / 0.18) ** 2) : k * k * (1.6 - 0.6 * k);
    P.magPos.copy(g.ready).lerp(g.seat, go);
    // El del FAL engancha adelante y recién al final se hamaca a su lugar.
    P.magQ.slerpQuaternions(g.tilt, LEVEL, g.rock ? smooth((k - 0.35) / 0.65) : smooth(k * 1.4));
    P.magOn = true;
  } else {
    P.magPos.copy(g.seat);
    P.magQ.identity();
    P.magOn = true;
  }
  // El cargador rápido solo existe en la mano: aparece en el bolsillo y cae cuando ya soltó.
  if (wheel) {
    P.falling = 0;
    P.magOn = u > t.pouch && u < t.seat + 0.1;
    if (u > t.seat + 0.02) P.falling = u - t.seat - 0.02;
  }

  // --- Mano izquierda ---
  const start = slot === 7 ? 0.17 : kind === 2 && dry ? 0.2 : 0.02;
  P.hand.copy(rest);
  P.handQ.identity();
  P.glove = restGlove;
  if (u < t.pouch) {
    if (kind === 2 && dry && u < 0.2) {
      // C-9 vacía: trae la palanca atrás y la calza en su muesca.
      const go = span(u, 0, 0.09),
        pull = smooth((u - 0.095) / 0.065);
      reachTo(go, g.at, g.atQ, -0.03, -0.02, 0);
      P.hand.z += g.pull * pull;
      P.glove = go > 0.45 ? 'mag' : restGlove;
    } else if (slot === 7 && u < 0.2) {
      // AL-100: levanta la tapa por atrás.
      const go = span(u, 0, 0.055),
        up = smooth((u - 0.05) / 0.09);
      reachTo(go, g.at, g.atQ, -0.07, 0.02, 0.02);
      P.hand.y += 0.2 * up;
      P.hand.z -= 0.05 * up;
      P.hand.x -= 0.04 * up;
      P.glove = go > 0.4 ? 'mag' : restGlove;
    } else {
      if (kind === 2 && dry) {
        P.hand.copy(g.at).z += g.pull;
        P.handQ.copy(g.atQ);
        P.glove = 'mag';
      } else if (slot === 7) {
        P.hand.set(g.at.x - 0.04, g.at.y + 0.2, g.at.z - 0.05);
        P.handQ.copy(g.atQ);
        P.glove = 'mag';
      }
      if (drops) {
        const k = span(u, start, t.pouch - 0.02);
        reachTo(k, g.pouch, g.quat, -0.05, -0.02, 0.04);
        if (k > 0.2) P.glove = 'mag';
      } else {
        const k = span(u, start, t.grab);
        holding(g, P.magPos, P.magQ, _p, _q);
        reachTo(k, _p, _q, -0.05, -0.035, 0.02);
        if (k > 0.42) P.glove = 'mag';
      }
    }
  } else if (u < t.seat + 0.015) {
    holding(g, P.magPos, P.magQ, P.hand, P.handQ);
    P.glove = 'mag';
    if (g.palm && u > t.meet) {
      // La palma se retira un poco y golpea la base.
      const k = (u - t.meet) / (t.seat - t.meet),
        wind = Math.sin(Math.PI * clamp01((k - 0.36) / 0.6)) * 0.03;
      P.hand.addScaledVector(g.axis, k < 0.94 ? wind : 0);
    }
  } else {
    holding(g, g.seat, LEVEL, P.hand, P.handQ);
    P.glove = 'mag';
    const from = t.seat + 0.015;
    if (g.end === 'cover') {
      // Acomoda la cinta sobre la bandeja, baja la tapa de un golpe y vuelve adelante.
      const lay = span(u, from, 0.7),
        slapAt = 0.8;
      _p.set(-0.05, 0.075, -0.09);
      reachTo(lay, _p, g.atQ, -0.05, 0, 0.02);
      if (u > 0.7) {
        const over = span(u, 0.7, 0.755),
          fall = clamp01((u - 0.755) / (slapAt - 0.755)) ** 2;
        _p.set(g.at.x - 0.03, g.at.y + 0.17, g.at.z - 0.05);
        reachTo(over, _p, g.atQ, -0.05, 0, 0.03);
        P.hand.y -= 0.165 * fall;
        P.hand.z += 0.05 * fall;
        P.hand.x += 0.03 * fall;
      }
      if (u > 0.82) {
        const k = span(u, 0.82, 0.93);
        reachTo(k, rest, LEVEL, -0.09, -0.03, 0);
        if (k > 0.5) P.glove = restGlove;
      }
    } else if (dry && g.at) {
      const pullFrom = g.end === 'rack' ? 0.855 : 0.81,
        go = span(u, from, pullFrom - 0.01);
      reachTo(go, g.at, g.atQ, -0.05, g.end === 'rack' ? 0.03 : 0.01, 0.02);
      if (g.end === 'slap') {
        // Se separa y pega en el retén.
        const k = clamp01((u - 0.8) / (t.last - 0.8)),
          wind = Math.sin(Math.PI * Math.pow(k, 0.62)) * 0.055;
        P.hand.x -= wind;
      } else if (g.end === 'chop') {
        // C-9: parte de arriba de la palanca (trabada atrás) y baja de un manotazo.
        const k = clamp01((u - 0.8) / (t.last - 0.8));
        P.hand.z += g.pull * go;
        P.hand.y += 0.06 * go * (1 - k * k * k);
        P.hand.x -= 0.02 * go * (1 - k);
      } else P.hand.z += g.pull * smooth((u - pullFrom) / (t.last - 0.02 - pullFrom));
      if (u > t.last) {
        const k = span(u, t.last, 1);
        reachTo(k, rest, LEVEL, -0.035, g.end === 'chop' ? -0.05 : -0.01, 0);
        if (k > 0.45) P.glove = restGlove;
      }
    } else {
      // Con bala en recámara: un golpecito a la base para asegurar y vuelve adelante.
      const tap = short ? 0 : Math.sin(Math.PI * clamp01((u - from) / 0.1)) * 0.028;
      P.hand.addScaledVector(g.axis, tap);
      const k = span(u, short ? from : 0.7, 0.88);
      reachTo(k, rest, LEVEL, -0.05, -0.03, 0);
      if (k > 0.5) P.glove = restGlove;
    }
  }

  // --- Mecanismo ---
  const close = (len) => (u < t.last ? 1 : Math.max(0, 1 - ((u - t.last) / len) ** 2));
  if (slot === 8) {
    P.lift = smooth((u - 0.045) / 0.035) * (1 - smooth((u - 0.885) / 0.035));
    P.back = smooth((u - 0.08) / 0.055) * (1 - smooth((u - 0.815) / 0.06));
    P.grab = Math.max(smooth((u - 0.005) / 0.035) * (1 - smooth((u - 0.15) / 0.06)), smooth((u - 0.72) / 0.07) * (1 - smooth((u - 0.93) / 0.055)));
  } else if (slot === 7) {
    // Tapa: sube con la mano y cae de golpe. La cinta falta entre que sale una caja y se acomoda otra.
    P.cover = -1.05 * smooth((u - 0.05) / 0.09) * (1 - clamp01((u - 0.755) / 0.045) ** 2);
    P.belt = u < 0.13 ? !dry : u > 0.665;
    if (dry) {
      // La derecha tira de la palanca de carga y la deja ir.
      P.grab = smooth((u - 0.81) / 0.045) * (1 - smooth((u - 0.93) / 0.055));
      P.back = u < t.last ? smooth((u - 0.855) / 0.055) : close(0.012);
      P.travel = 0.06;
    }
  } else if (dry && !wheel) {
    if (g.end === 'right') {
      // La mano derecha suelta la empuñadura, tira de la manija y la deja ir.
      P.grab = smooth((u - 0.76) / 0.07) * (1 - smooth((u - 0.94) / 0.055));
      P.reach = g.reach;
      const from = g.open ? 0.9 : 0;
      P.back = u < 0.84 ? from : u < t.last ? from + (1 - from) * smooth((u - 0.84) / 0.07) : close(0.014);
      P.travel = g.pull;
    } else if (g.end === 'chop') {
      P.back = u < 0.6 ? smooth((u - 0.095) / 0.065) : close(0.016);
      P.travel = g.pull;
    } else if (g.end === 'pull') {
      P.back = u < 0.81 ? 0.48 : u < t.last ? 0.48 + 0.52 * smooth((u - 0.81) / 0.09) : close(0.016);
      P.travel = g.pull;
    } else P.back = close(0.02);
  }
  return P;
}
// Golpes que siente el arma en cada etapa: [u, empuje z, cabeceo, desvío, giro].
const HITS = {
  0: { wet: [[0.361, 0, -0.5, 0.2, -0.5], [0.604, 0, 1.3, -0.2, 0.7], [0.675, 0, 0.5, 0, 0.3]], dry: [[0.31, 0, 0.6, 0, 0.9], [0.604, 0, 1.3, -0.2, 0.7], [0.928, 0.25, -0.7, -0.9, 1.2]] },
  1: { wet: [[0.361, 0, -0.8, 0.3, -0.8], [0.604, 0.15, 1.7, 0, 1.1], [0.675, 0, 0.6, 0, 0.4]], dry: [[0.361, 0, -0.8, 0.3, -0.8], [0.604, 0.15, 1.7, 0, 1.1], [0.93, -0.7, -1.1, 0.3, 0.5]] },
  2: { wet: [[0.361, 0, -0.4, 0.2, -0.4], [0.604, 0, 1.1, 0, 0.6]], dry: [[0.16, 0.35, 0.4, 0, 0], [0.31, 0, 0.5, 0, 0.6], [0.604, 0, 1.1, 0, 0.6], [0.928, -0.5, -1.4, 0.2, 1.1]] },
  3: { wet: [[0.31, 0, 0.6, 0, 0.6], [0.565, 0, 0.7, 0, 0.3], [0.73, 0, 1.5, 0, 0.5]], dry: [[0.26, 0, 0.7, 0, 0.7], [0.565, 0, 0.7, 0, 0.3], [0.73, 0, 1.5, 0, 0.5], [0.927, -0.4, -1.3, 0, 0]] },
  4: { wet: [[0.31, 0, 0.6, 0, 0.6], [0.565, 0, 0.8, 0, 0.3], [0.73, 0, 1.9, 0, 0.6]], dry: [[0.26, 0, 0.7, 0, 0.7], [0.565, 0, 0.8, 0, 0.3], [0.73, 0, 1.9, 0, 0.6], [0.93, -0.7, -1.8, 0, -0.5]] },
  7: { wet: [[0.13, 0, 0.6, 0, 0.3], [0.361, 0, 0.9, 0, 0.9], [0.604, 0, -0.9, 0, -1.1], [0.8, 0, -1.7, 0, 0.4]], dry: [[0.13, 0, 0.6, 0, 0.3], [0.361, 0, 0.9, 0, 0.9], [0.604, 0, -0.9, 0, -1.1], [0.8, 0, -1.7, 0, 0.4], [0.928, -0.8, -0.8, 0, 0.4]] },
  8: { wet: [[0.13, 0.35, 0.3, 0, 0.4], [0.361, 0, -0.5, 0, -0.5], [0.604, 0, 1.2, 0, 0.7], [0.875, -0.4, -0.5, 0, 0], [0.928, 0, 0, 0, 0.9]] },
};
HITS[16] = { wet: [[0.1, 0, 0.3, 0.4, 0.8], [0.22, 0, 1.6, 0, 0.3], [0.73, -0.1, -0.7, 0, -0.3], [0.885, 0, 0.4, -0.5, -1.7]] };
export function reloadHits(slot, dry, from, to, apply) {
  const h = HITS[slot] ?? HITS[familyOf(slot)];
  if (h) for (const e of (dry && h.dry) || h.wet) if (e[0] > from && e[0] <= to) apply(e[1], e[2], e[3], e[4], e[0]);
}

// ---------- Guardar y sacar ----------
// Pose guardada de cada arma [x, y, z, rx, ry, rz] y cuánto se pasa al llegar arriba.
const CARRY = {
  long: { off: [0.08, -0.36, 0.06, -0.72, 0.18, -0.42], on: [0.03, -0.38, 0.05, 0.5, 0.3, 0.38], over: 1.25 },
  heavy: { off: [0.1, -0.4, 0.08, -0.5, 0.25, -0.55], on: [-0.02, -0.42, 0.1, -0.42, 0.42, -0.3], over: 1.9 },
  scoped: { off: [0.07, -0.38, 0.04, 0.5, 0.2, -0.3], on: [0.05, -0.4, 0.06, 0.62, 0.22, 0.3], over: 1.1 },
  pistol: { off: [0.07, -0.3, 0.12, -1, 0.1, -0.12], on: [0.09, -0.3, 0.14, -1.15, -0.12, 0.25], over: 1.7 },
  tube: { off: [0.12, -0.36, 0.18, 0.35, 0.2, -0.5], on: [0.16, -0.34, 0.26, 0.5, 0.3, -0.55], over: 1.3 },
  knife: { off: [0.12, -0.3, 0.12, -0.6, -0.2, 0.4], on: [0.1, -0.28, 0.14, 0.9, -0.7, 1.1], over: 2.1 },
};
const CLASS = { 3: 'pistol', 4: 'pistol', 5: 'knife', 6: 'tube', 7: 'heavy', 8: 'scoped', 13: 'scoped', 14: 'heavy', 15: 'pistol', 16: 'pistol', 17: 'pistol' };
const carried = [0, 0, 0, 0, 0, 0];
// swap de 0 a 1: hasta la mitad guarda, después saca con un leve pasarse y asentarse.
export function carryPose(slot, swap) {
  const c = CARRY[CLASS[slot] || 'long'];
  let k;
  if (swap < 0.5) k = (swap * 2) ** 2;
  else {
    const v = (swap - 0.5) * 2 - 1,
      s = c.over;
    k = -(v * v * ((s + 1) * v + s));
  }
  const pose = swap < 0.5 ? c.off : c.on;
  for (let i = 0; i < 6; i++) carried[i] = pose[i] * k;
  return carried;
}

// ---------- Cuchillo ----------
// Tres golpes que se encadenan: tajo cruzado, revés y puntazo.
const CUTS = [
  [[0, 0, 0, 0, 0, 0, 0], [0.13, 0.05, 0.07, 0.03, 0.3, -0.4, 0.35], [0.36, -0.24, -0.02, -0.2, -0.2, 0.75, -0.6], [0.56, -0.32, -0.13, -0.1, -0.3, 1.05, -0.75], [1, 0, 0, 0, 0, 0, 0]],
  [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.26, 0.04, -0.02, 0.1, 0.95, -0.95], [0.38, -0.02, 0.02, -0.22, 0.05, 0.1, -1.25], [0.56, 0.12, -0.03, -0.1, 0.1, -0.5, -1.1], [1, 0, 0, 0, 0, 0, 0]],
  [[0, 0, 0, 0, 0, 0, 0], [0.17, 0.02, 0.01, 0.12, 0.08, 0.06, -0.2], [0.34, -0.12, 0.07, -0.29, 0.1, 0.24, -0.7], [0.5, -0.11, 0.05, -0.24, 0.06, 0.24, -0.72], [1, 0, 0, 0, 0, 0, 0]],
];
const cutting = [0, 0, 0, 0, 0, 0];
export const cutPose = (n, u) => track(CUTS[n % CUTS.length], u, cutting);

// ---------- Retroceso ----------
// Carácter de cada arma desde la cadera: empuje, cabeceo, desvío, giro, y resorte (k, d).
export const KICK = {
  0: { z: 0.75, p: 1.65, y: 1.1, r: 0.9, k: 260, d: 22 },
  1: { z: 1.1, p: 2.5, y: 1.3, r: 1.5, k: 205, d: 19 },
  2: { z: 0.55, p: 1.05, y: 1.2, r: 0.7, k: 330, d: 25 },
  3: { z: 0.6, p: 2.7, y: 0.9, r: 0.9, k: 300, d: 21 },
  4: { z: 0.95, p: 4.2, y: 1.1, r: 1.6, k: 215, d: 18 },
  5: { z: 0, p: 0, y: 0, r: 0, k: 260, d: 22 },
  6: { z: 1.65, p: 3.2, y: 2.7, r: 1.2, k: 260, d: 22 },
  7: { z: 0.95, p: 1.15, y: 1.6, r: 1.3, k: 240, d: 21 },
  8: { z: 2.05, p: 4.6, y: 1, r: 1.8, k: 165, d: 17 },
  10: { z: 1.0, p: 2.3, y: 1.7, r: 1.6, k: 215, d: 19 },
  11: { z: 2.3, p: 5.2, y: 1.5, r: 2, k: 150, d: 16 },
  12: { z: 0.42, p: 0.8, y: 0.8, r: 0.5, k: 350, d: 27 },
  13: { z: 1.55, p: 3.2, y: 1.1, r: 1.4, k: 185, d: 18 },
  14: { z: 0.9, p: 1.5, y: 1.7, r: 1.4, k: 230, d: 20 },
  15: { z: 0.55, p: 2.5, y: 0.8, r: 0.8, k: 310, d: 22 },
  16: { z: 1.3, p: 6.2, y: 1.3, r: 2.2, k: 150, d: 14.5 },
  17: { z: 0.5, p: 1.7, y: 1.9, r: 1.1, k: 300, d: 22 },
};
