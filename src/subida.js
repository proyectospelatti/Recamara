// Subir y bajar de un vehículo: el soldado camina hasta su puerta (o escotilla, o rampa), la abre,
// se mete y la cierra. Todo sale de cuatro datos que viajan por la red, así el servidor, el que sube
// y los demás ven exactamente el mismo recorrido:
//   trip: segundos que faltan · tripT: cuánto dura · tripOut: si está bajando
//   tripA: punto de afuera, en el marco del vehículo [x, y sobre v.y, z] · tripSide: lado (-1, 1)
//   tripWay: 0 trepa derecho desde donde está (no hay lugar al lado de la puerta), 1 va directo a la
//            puerta, 2 da la vuelta por adelante, 3 por atrás, 4 trepa por el medio del vehículo,
//            5 salta en marcha: abre de un golpe y se tira para afuera.
import { vehicles as fleet } from './map.js';
const { hypot, abs, sin, cos, max, min, sign, atan2 } = Math;
const smooth = (u) => ((u = max(0, min(1, u))), u * u * (3 - 2 * u));
export const WALK = 4.4; // trote hasta la puerta, m/s
export const tripping = (p) => p.trip > 0 && p.vehicle >= 0;
export const kindName = (v) => (v.id > 11 && fleet[v.id] ? kindName({ ...fleet[v.id], id: -1 }) : v.cargo ? 'cargo' : v.kind === 1 ? (v.id === 6 || v.id === 7 || v.light ? 'ifv' : 'tank') : v.id === 8 || v.id === 9 || v.quad ? 'quad' : v.id === 10 || v.id === 11 || v.truck ? 'truck' : 'jeep');

// ---------- Coreografías ----------
// Cada subida se anima como una toma: claves de la cadera, pasos con el pie clavado donde apoya y manos
// que toman y sueltan. Todo en el marco del vehículo y escrito para el lado derecho (x hacia afuera); el
// otro lado es el espejo. u va de 0 (parado afuera) a 1 (en su lugar); bajar es la misma toma al revés.
//   hip:   [u, x, y, z, rumbo, torso, ladeo]  rumbo 1,57 = de frente al vehículo; torso < 0 = adelante
//   steps: [pie, sale, llega, x, y, z, alza]  'o' el de afuera, 'n' el de adentro; y es la suela
//   hands: [mano, punto, llega0, llega1, suelta0, suelta1]  punto: [x, y, z] o de la puerta ('out', 'in')
//   door:  [pieza, abre0, abre1, cierra0, cierra1]
const STAND = 0.936, // cadera de pie, sobre el piso
  SEATED = 1.1, // cadera sentada, sobre el piso del vehículo
  ANKLE = 0.1;
const cabin = (X, Z, D, floor, post, roof = 0) => ({
  // Puerta con estribo: abre, pisa el estribo, se cuelga del parante, mete la pierna de adentro, se
  // sienta, recoge la otra y cierra.
  time: 1.75,
  door: ['door', 0.05, 0.22, 0.79, 0.94],
  hip: [
    [0, 1.46, STAND, D, 1.25, -0.12, 0], [0.12, 1.45, STAND - 0.03, D + 0.02, 1.2, -0.16, 0.03], [0.24, 1.36, STAND - 0.05, Z + 0.24, 0.85, -0.24, 0.05],
    [0.34, 1.2, 1.02, Z + 0.18, 0.64, -0.42, 0.1], [0.46, 0.96, 1.33 - 0.17 * roof, Z + 0.12, 0.42, -0.52 - 0.42 * roof, 0.16 + 0.12 * roof], [0.56, X + 0.17, 1.3 - 0.19 * roof, Z + 0.08, 0.26, -0.46 - 0.42 * roof, 0.14 + 0.14 * roof],
    [0.66, X + 0.02, 1.1 - 0.03 * roof, Z + 0.03, 0.12, -0.3 - 0.2 * roof, 0.02 + 0.06 * roof], [0.72, X, 1.055, Z + 0.02, 0.05, -0.2, -0.05], [0.82, X, SEATED, Z, 0, -0.16, -0.07], [1, X, SEATED, Z, 0, -0.16, 0],
  ],
  steps: [['o', 0.14, 0.27, 0.98, 0.49, Z + 0.16, 0.12], ['n', 0.31, 0.5, X - 0.12, floor, Z - 0.4, 0.16], ['o', 0.61, 0.79, X + 0.159, floor, Z - 0.481, 0.2]],
  hands: [['n', 'out', -0.12, 0.02, 0.25, 0.33], ['o', post, 0.24, 0.35, 0.6, 0.7], ['n', [X - 0.22, 1.22, Z - 0.42], 0.44, 0.54, 0.66, 0.78], ['o', 'in', 0.72, 0.8, 0.93, 1]],
});
const MOVES = {
  jeep: (seat) => (seat < 2 ? cabin(0.46, 0.1, 0.42, 0.764, [0.9, 1.5, -0.66]) : {
    // Atrás no hay puerta: estribo, guardabarros, y la pierna por arriba del costado.
    time: 1.95,
    hip: [
      [0, 1.46, STAND, 0.98, 1.4, -0.12, 0], [0.12, 1.4, STAND - 0.06, 0.96, 1.35, -0.24, 0], [0.24, 1.26, 1.08, 0.94, 1.15, -0.4, 0.04], [0.38, 1.12, 1.5, 1.04, 0.95, -0.66, 0.06],
      [0.5, 1.0, 1.66, 1.18, 0.8, -0.98, 0.12], [0.62, 0.8, 1.5, 1.3, 0.55, -0.92, 0.12], [0.75, 0.62, 1.18, 1.36, 0.2, -0.45, 0.02], [0.82, 0.6, 1.05, 1.36, 0.08, -0.2, -0.04], [0.91, 0.6, SEATED, 1.35, 0, -0.18, 0], [1, 0.6, SEATED, 1.35, 0, -0.18, 0],
    ],
    steps: [['n', 0.07, 0.2, 0.98, 0.49, 0.72, 0.1], ['o', 0.21, 0.36, 1.0, 0.94, 1.36, 0.12], ['n', 0.4, 0.6, 0.44, 0.78, 0.92, 0.42], ['o', 0.6, 0.84, 0.759, 0.764, 0.869, 0.38]],
    hands: [['o', [0.86, 1.5, 0.78], 0, 0.12, 0.52, 0.66], ['n', [0.88, 1.24, 1.55], 0.04, 0.16, 0.6, 0.72], ['o', [0.86, 1.3, 1.0], 0.66, 0.76, 0.86, 0.96]],
  }),
  truck: (seat) => (seat !== 1 ? cabin(0.41, -0.16, 0.12, 0.764, [0.9, 1.5, -0.8], 1) : {
    // A la caja: pie en la masa de la rueda, pie en la cubierta y salta el costado.
    time: 1.95,
    hip: [
      [0, 1.46, STAND, 1.78, 1.45, -0.12, 0], [0.12, 1.42, STAND - 0.06, 1.76, 1.45, -0.26, 0], [0.25, 1.3, 1.12, 1.74, 1.4, -0.4, 0], [0.39, 1.16, 1.62, 1.72, 1.35, -0.55, 0], [0.52, 0.98, 1.98, 1.78, 1.25, -0.62, 0.05],
      [0.66, 0.66, 1.98, 1.9, 0.95, -0.46, 0.03], [0.8, 0.3, 1.8, 1.98, 0.5, -0.34, 0], [0.9, 0.08, 1.87, 2, 0.15, -0.2, 0], 'end',
    ],
    steps: [['n', 0.07, 0.2, 1.05, 0.5, 1.92, 0.06], ['o', 0.22, 0.38, 1.0, 0.95, 1.55, 0.1], ['n', 0.43, 0.62, 0.52, 0.95, 1.98, 0.42], ['o', 0.62, 0.8, 0.3, 0.95, 1.82, 0.4], ['n', 0.8, 0.9, 'n'], ['o', 0.88, 0.97, 'o']],
    hands: [['n', [0.89, 1.3, 2.1], 0, 0.1, 0.56, 0.68], ['o', [0.89, 1.3, 1.45], 0.03, 0.13, 0.66, 0.78]],
  }),
  cargo: () => cabin(0.41, -0.16, 0.12, 0.764, [0.9, 1.5, -0.8], 1),
  quad: (seat) => {
    // Como a una moto: toma el manubrio, pisa el apoyapiés y revolea la pierna por atrás.
    const Z = seat ? 0.56 : 0.08, F = Z - (seat ? 0.24 : 0.11), S = seat ? 1.015 : 0.985;
    return {
      time: 1.2,
      hip: [
        [0, 1.12, STAND, Z + 0.12, 0.8, -0.14, 0], [0.15, 1.0, STAND - 0.05, Z + 0.1, 0.6, -0.28, 0], [0.31, 0.7, 0.98, Z + 0.05, 0.3, -0.36, 0.05], [0.46, 0.42, 1.22, Z + 0.02, 0.1, -0.5, 0.14],
        [0.6, 0.18, 1.26, Z, 0, -0.48, 0.12], [0.75, 0.02, 1.08, Z, 0, -0.36, 0.02], [0.84, 0, S - 0.035, Z, 0, -0.32, 0], [1, 0, S, Z, 0, -0.32, 0],
      ],
      steps: [['o', 0.1, 0.27, 0.33, 0.42, F, 0.08], ['n', 0.31, 0.78, -0.33, 0.42, F, seat ? 1.02 : 0.86, 0.34]],
      hands: [['o', [seat ? 0.2 : 0.38, seat ? 1.35 : 1.09, seat ? 0.1 : -0.37], -0.05, 0.12, 0.7, 0.85], ['n', seat ? [-0.16, 1.35, 0.12] : [-0.36, 1.09, -0.37], 0.22, 0.38, 0.8, 0.95]],
    };
  },
  tank: (seat) => (seat === 2 ? {
    // A la torreta: faldón, guardabarros, techo, y se deja caer en la escotilla hasta quedar parado.
    time: 2.75,
    hip: [
      [0, 2.0, STAND, 0.95, 1.57, -0.12, 0], [0.07, 1.96, STAND - 0.09, 0.95, 1.57, -0.3, 0], [0.18, 1.84, 1.34, 0.96, 1.57, -0.42, 0], [0.29, 1.66, 1.86, 0.98, 1.57, -0.72, 0], [0.38, 1.42, 2.34, 1.0, 1.5, -0.62, 0], [0.48, 1.16, 2.62, 0.98, 1.45, -0.72, 0],
      [0.59, 0.86, 3.0, 0.9, 1.35, -0.6, 0], [0.68, 0.4, 3.14, 0.75, 1.1, -0.36, 0], [0.77, -0.1, 3.08, 'z', 0.6, -0.36, 0], [0.87, 'x', 2.78, 'z', 0.15, -0.26, 0], 'end',
    ],
    steps: [['o', 0.05, 0.15, 1.64, 0.72, 1.12, 0.1], ['n', 0.19, 0.3, 1.45, 1.57, 0.72, 0.12], ['o', 0.31, 0.41, 1.36, 1.58, 1.24, 0.1], ['n', 0.42, 0.55, 0.95, 2.22, 0.78, 0.14], ['o', 0.55, 0.66, 0.55, 2.3, 1.02, 0.1], ['n', 0.66, 0.75, 0.05, 2.3, 0.72, 0.1], ['o', 0.76, 0.88, 'o', 0.95], ['n', 0.8, 0.92, 'n', 0.95]],
    hands: [['n', [1.5, 1.58, 1.3], 0, 0.07, 0.34, 0.42], ['o', [1.5, 1.58, 0.66], 0, 0.07, 0.34, 0.42], ['n', [1.05, 2.16, 1.25], 0.42, 0.48, 0.58, 0.65], ['o', [1.05, 2.18, 0.6], 0.42, 0.48, 0.58, 0.65]],
  } : {
    // A la escotilla del conductor, en la proa.
    time: 2.5, inside: 0.965,
    door: ['driverHatch', 0.5, 0.64, 0.95, 1],
    hip: [
      [0, 2.0, STAND, -2.0, 1.57, -0.12, 0], [0.08, 1.96, STAND - 0.09, -2.0, 1.57, -0.3, 0], [0.2, 1.84, 1.32, -2.0, 1.57, -0.42, 0], [0.32, 1.62, 1.8, -2.02, 1.57, -0.74, 0], [0.42, 1.36, 2.2, -2.05, 1.5, -0.62, 0], [0.54, 1.0, 2.16, -2.08, 1.4, -0.8, 0],
      [0.64, 0.68, 2.3, -2.1, 1.1, -0.5, 0], [0.74, 0.22, 2.26, -2.1, 0.5, -0.36, 0], [0.84, 0, 1.92, -2.1, 0.05, -0.2, 0], [0.92, 0, 1.25, -2.1, 0, -0.12, 0], [1, 0, 0.62, -2.1, 0, -0.1, 0],
    ],
    steps: [['o', 0.05, 0.16, 1.64, 0.72, -1.82, 0.1], ['n', 0.2, 0.33, 1.42, 1.4, -2.3, 0.12], ['o', 0.34, 0.45, 1.2, 1.5, -1.8, 0.1], ['n', 0.56, 0.65, 0.6, 1.47, -2.28, 0.08], ['o', 0.65, 0.77, 0.12, 1.02, -2.1, 0.62], ['n', 0.7, 0.83, -0.12, 1.02, -2.12, 0.62], ['o', 0.82, 1, 0.12, -0.2, -2.3, 0], ['n', 0.82, 1, -0.12, -0.2, -2.3, 0]],
    hands: [['n', [1.48, 1.46, -1.66], 0, 0.08, 0.38, 0.46], ['o', [1.48, 1.46, -2.34], 0, 0.08, 0.38, 0.46], ['o', [0.36, 1.62, -2.34], 0.48, 0.53, 0.6, 0.66], ['o', [0.4, 1.56, -2.1], 0.78, 0.84, 0.93, 0.98], ['n', [-0.4, 1.56, -2.1], 0.78, 0.84, 0.93, 0.98]],
  }),
  ifv: (seat, s) => (seat ? {
    // Rampa trasera: baja, sube agachado y se pierde adentro.
    time: 1.5, inside: 0.58,
    door: ['ramp', -0.06, 0.2, 0.74, 1],
    hip: [
      [0, 0, STAND, 3.65, 0, -0.14, 0], [0.2, 0, STAND - 0.05, 3.55, 0, -0.3, 0], [0.34, 0, 0.98, 3.22, 0, -0.8, 0.04], [0.47, 0, 1.02, 2.84, 0, -1.2, -0.04], [0.6, 0, 1.0, 2.35, 0, -1.4, 0], [1, 0, 1.0, 1.7, 0, -1.2, 0],
    ],
    steps: [['o', 0.16, 0.3, 0.12, 0.33, 3.12, 0.1], ['n', 0.32, 0.46, -0.12, 0.52, 2.72, 0.1], ['o', 0.46, 0.6, 0.12, 0.62, 2.25, 0.1], ['n', 0.6, 0.75, -0.12, 0.62, 1.9, 0.1], ['o', 0.75, 0.95, 0.12, 0.62, 1.5, 0.1]],
    hands: [['o', [0.7, 1.3, 2.68], 0.3, 0.42, 0.56, 0.66], ['n', [-0.7, 1.3, 2.68], 0.36, 0.48, 0.58, 0.68]],
  } : (() => {
    // Escotilla del conductor, siempre a la izquierda del blindado: desde ese lado queda a un paso.
    const X = -0.56 * s;
    return {
      time: 2.35, inside: 0.965,
      door: ['driverHatch', 0.48, 0.62, 0.95, 1],
      hip: [
        [0, 1.82, STAND, -1.05, 1.57, -0.12, 0], [0.09, 1.76, STAND - 0.09, -1.05, 1.57, -0.3, 0], [0.22, 1.6, 1.36, -1.05, 1.57, -0.44, 0], [0.35, 1.4, 1.84, -1.05, 1.57, -0.74, 0], [0.46, 1.14, 2.14, -1.05, 1.5, -0.7, 0], [0.58, (0.98 + X) / 2 + 0.16, 2.16, -1.04, 1.2, -0.72, 0],
        [0.7, X + 0.16, 2.28, -1.02, 0.6, -0.42, 0], [0.8, X, 2.02, -1.02, 0.1, -0.22, 0], [0.9, X, 1.4, -1.02, 0, -0.12, 0], [1, X, 0.64, -1.02, 0, -0.1, 0],
      ],
      steps: [['o', 0.05, 0.18, 1.43, 0.76, -0.88, 0.1], ['n', 0.23, 0.36, 1.24, 1.38, -1.3, 0.12], ['o', 0.37, 0.48, 1.0, 1.48, -0.86, 0.1], ['n', 0.49, 0.6, (1.0 + X) / 2 + 0.05, 1.5, -1.3, 0.1], ['o', 0.61, 0.74, X + 0.11, 1.06, -1.02, 0.6], ['n', 0.67, 0.8, X - 0.11, 1.06, -1.04, 0.6], ['o', 0.8, 1, X + 0.11, -0.2, -1.2, 0], ['n', 0.8, 1, X - 0.11, -0.2, -1.2, 0]],
      hands: [['n', [1.28, 1.44, -0.72], 0, 0.09, 0.4, 0.48], ['o', [1.28, 1.44, -1.38], 0, 0.09, 0.4, 0.48], ['o', [X + 0.36, 1.64, -1.2], 0.46, 0.51, 0.58, 0.64], ['o', [X + 0.36, 1.62, -1.02], 0.76, 0.82, 0.93, 0.98], ['n', [X - 0.36, 1.62, -1.02], 0.76, 0.82, 0.93, 0.98]],
    };
  })()),
};
const memo = new Map();
function plan(v, seat, side) {
  const key = kindName(v) + seat + side;
  if (!memo.has(key)) memo.set(key, MOVES[kindName(v)](seat, side));
  return memo.get(key);
}
// Punto final de cuerpo entero (en un blindado, adentro de su escotilla).
export const inner = (v, seat, spot) => {
  const q = plan(v, seat, 1);
  if (!q.inside) return spot;
  const [, x, , z] = q.hip.at(-1);
  return [x, 0.35, z];
};
// Dónde se para uno afuera, junto a su entrada.
export function doorstep(v, k, seat, side) {
  const [, x, , z] = plan(v, seat, side).hip[0];
  return [side * x, z];
}
// Esquinas que hay que doblar para llegar caminando a la puerta sin atravesar el vehículo. way: 1 directo,
// 2 por adelante, 3 por atrás; los bits de más arriba dicen a qué distancia de la chapa se pasa.
const BERTH = [0.45, 0.85, 1.3];
export const WAYS = [1, 2, 3, 10, 11, 18, 19];
export function corners(k, a, door, way) {
  const turn = way & 7;
  if (turn < 2 || turn > 3) return [];
  const m = BERTH[way >> 3] ?? BERTH[0],
    X = k.w + m,
    Z = (turn === 2 ? -1 : 1) * (k.d + m),
    from = abs(a[0]) > k.w ? sign(a[0]) : 0,
    to = abs(door[0]) > k.w ? sign(door[0]) : 0,
    out = [];
  // De una punta a la otra: por un costado, dos esquinas.
  if (!from && !to && a[2] * door[1] < 0) {
    const s = (a[0] < 0 ? -1 : 1) * (turn === 2 ? -1 : 1);
    return [[s * X, sign(a[2]) * (k.d + m)], [s * X, sign(door[1]) * (k.d + m)]];
  }
  if (from && abs(a[2]) < k.d + 0.3) out.push([from * max(X, min(abs(a[0]), k.w + 1.3)), Z]);
  if (to && to !== from) out.push([to * X, Z]);
  return out;
}
const long = (pts) => pts.reduce((n, p, i) => (i ? n + hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
// Arrancar y clavar los pies también lleva tiempo.
const stroll = (d) => d / WALK + 0.16 * min(1, d / 0.35);
const DECK = { jeep: 1.2, truck: 1.3, cargo: 1.3, quad: 0.35, tank: 1.6, ifv: 1.55 };
export const LEAP = { time: 0.42, from: 2.2, roll: 6 }; // desde qué velocidad salta y desde cuál rueda, m/s
const scales = (way) => way === 0 || way === 4 || way === 5;
// Saltando en marcha: de su lugar para afuera, por arriba de la chapa.
const over = (a, end) => [[(a[0] + end[0]) / 2, max(a[1], end[1]) + 0.35, (a[2] + end[2]) / 2]];
export function tripTime(v, k, seat, side, a, way) {
  const q = plan(v, seat, side);
  if (way === 5) return LEAP.time;
  if (scales(way)) return max(1.35, 0.7 + (hypot(a[0], a[2]) + (seat ? 1.6 : 0.8)) / 2.6);
  const door = doorstep(v, k, seat, side);
  return q.time + stroll(long([[a[0], a[2]], ...corners(k, a, door, way), door]));
}
export const toWorld = (v, x, z) => [v.x + x * cos(v.yaw) + z * sin(v.yaw), v.z - x * sin(v.yaw) + z * cos(v.yaw)];
export const toLocal = (v, x, z) => [(x - v.x) * cos(v.yaw) - (z - v.z) * sin(v.yaw), (x - v.x) * sin(v.yaw) + (z - v.z) * cos(v.yaw)];
const along = (pts, u) => {
  // Recorre la lista de puntos [x, y, z] a velocidad pareja; devuelve el punto y hacia dónde va.
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hypot(...pts[i].map((q, j) => q - pts[i - 1][j])));
  const d = u * L.at(-1);
  let i = 1;
  while (i < pts.length - 1 && L[i] < d) i++;
  const f = L[i] - L[i - 1] > 1e-6 ? min(1, (d - L[i - 1]) / (L[i] - L[i - 1])) : 1;
  return { at: pts[i].map((q, j) => pts[i - 1][j] + (q - pts[i - 1][j]) * f), dir: [pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]] };
};
// Camino a pie con las esquinas redondeadas: se dobla trotando, no en ángulo recto.
const curves = new Map();
function rounded(pts) {
  const key = pts.join(';');
  let out = curves.get(key);
  if (out) return out;
  out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]],
      A = hypot(a[0] - b[0], a[2] - b[2]) || 1,
      C = hypot(c[0] - b[0], c[2] - b[2]) || 1,
      r = min(0.55, A * 0.45, C * 0.45),
      p = b.map((q, j) => q + ((a[j] - q) * r) / A),
      n = b.map((q, j) => q + ((c[j] - q) * r) / C);
    for (let t = 0; t <= 1.001; t += 0.25) out.push(p.map((q, j) => q * (1 - t) ** 2 + 2 * b[j] * t * (1 - t) + n[j] * t * t));
  }
  if (pts.length > 1) out.push(pts.at(-1));
  if (curves.size > 200) curves.clear();
  curves.set(key, out);
  return out;
}
// Curva suave por las claves (Hermite, con la velocidad que sale de las vecinas).
function curve(keys, u) {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < u) i++;
  const a = keys[i - 1], b = keys[i], h = b[0] - a[0] || 1e-6, t = max(0, min(1, (u - a[0]) / h)),
    z = keys[i - 2], n = keys[i + 1], t2 = t * t, t3 = t2 * t;
  return a.slice(1).map((p, j) => {
    const q = b[j + 1],
      slope = (q - p) / h,
      // Frena en los topes: donde cambia de sentido, la velocidad es cero y no se pasa de largo.
      tangent = (s1, s2) => (s1 * s2 <= 0 ? 0 : (2 * s1 * s2) / (s1 + s2)),
      m0 = z ? tangent((p - z[j + 1]) / (a[0] - z[0]), slope) : 0,
      m1 = n ? tangent(slope, (n[j + 1] - q) / (n[0] - b[0])) : 0;
    return p * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + q * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2);
  });
}
// Trepar desde donde sea, sin puerta: manos al borde, un pie arriba de la chapa y a su lugar.
function vault(name, a, seat, sits) {
  const [w, d] = kindHalf[name],
    f = min(1, 1 / max(abs(a[0]) / w, abs(a[2]) / d, 1e-3)),
    B = [a[0] * f, a[2] * f],
    l = hypot(a[0], a[2]) || 1,
    H = DECK[name],
    yaw = atan2(a[0], a[2]),
    side = [a[2] / l, -a[0] / l],
    E = [seat[0], seat[1] + (sits ? SEATED : STAND), seat[2]],
    at = (x, z, k) => [x + side[0] * k, z + side[1] * k];
  return {
    hip: [
      [0, a[0], a[1] + STAND, a[2], yaw, -0.12, 0], [0.12, a[0], a[1] + STAND - 0.1, a[2], yaw, -0.32, 0], [0.36, B[0] + (a[0] - B[0]) * 0.4, max(a[1] + 1.1, H + 0.42), B[1] + (a[2] - B[1]) * 0.4, yaw, -0.72, 0],
      [0.52, B[0], max(a[1] + STAND, H + 0.74), B[1], yaw, -0.62, 0], [0.7, (B[0] + E[0]) / 2, max(E[1] + 0.3, H + 0.72), (B[1] + E[2]) / 2, yaw * 0.5, -0.45, 0], [0.88, E[0], E[1] - (sits ? 0.04 : 0.1), E[2], 0, -0.2, 0], [1, ...E, 0, -0.16, 0],
    ],
    steps: [['o', 0.2, 0.42, ...ins(at(B[0], B[1], 0.14), H), 0.12], ['n', 0.44, 0.76, 'n', 0.45], ['o', 0.64, 0.88, 'o', 0.4]],
    hands: [['n', ins(at(B[0], B[1], -0.26), H + 0.03), 0, 0.12, 0.5, 0.64], ['o', ins(at(B[0], B[1], 0.3), H + 0.03), 0, 0.12, 0.5, 0.64]],
  };
}
const ins = ([x, z], y) => [x, y, z];
// Dónde está el cuerpo en este momento. seat: su lugar final [x, y, z] en el marco del vehículo;
// ground(x, z): altura del piso. Devuelve posición del mundo, rumbo, si camina, cuánto está abierta su
// puerta y, mientras trepa, la postura completa (pose): cadera, pies y manos en el marco del vehículo.
export function tripAt(p, v, k, seat, ground) {
  const way = p.tripWay || 0;
  if (way === 5) return leapAt(p, v, seat, ground);
  const name = kindName(v),
    free = scales(way),
    real = plan(v, p.seat, p.tripSide),
    T = p.tripT || 1,
    e = p.tripOut ? p.trip : T - p.trip,
    a = p.tripA,
    sits = !real.inside && !(v.kind ? p.seat === 2 : name === 'truck' && p.seat === 1),
    s = free ? 1 : p.tripSide,
    q = free && !real.inside ? vault(name, a, seat, sits) : free ? { ...vault(name, a, inner(v, p.seat, seat), false), inside: 0.9 } : real,
    mount = free ? T : min(T, q.time),
    walkT = T - mount,
    door = free ? [a[0], a[2]] : doorstep(v, k, p.seat, p.tripSide),
    turn = p.tripOut ? Math.PI : 0,
    lift = a[1] + v.y - ground(...toWorld(v, a[0], a[2])), // por si arrancó arriba de algo
    face = (lx, lz) => v.yaw + atan2(-lx, -lz);
  if (e < walkT) {
    // Arranca con todo y afloja al llegar.
    const n = e / walkT,
      w = n + 0.3 * n * (1 - n),
      { at, dir } = along(rounded([[a[0], 0, a[2]], ...corners(k, a, door, way).map(([X, Z]) => [X, 0, Z]), [door[0], 0, door[1]]]), w),
      [x, z] = toWorld(v, at[0], at[2]),
      far = long([[a[0], a[2]], ...corners(k, a, door, way), door]),
      // Pegado a la puerta no da media vuelta para un paso: se acomoda de costado, mirando el vehículo.
      into = v.yaw + s * q.hip[0][4],
      near = 1 - smooth((far - 0.5) / 0.7);
    let yaw = face(...dir) + turn;
    yaw += atan2(sin(into - yaw), cos(into - yaw)) * max(near, smooth((e - walkT + 0.2) / 0.2) * 0.75);
    return { x, y: ground(x, z) + lift * (1 - w), z, yaw, walk: (far / walkT) * (1.3 - 0.6 * n), u: 0, sit: false, crouch: 0, part: partOf(q, s), open: opened(q, (e - walkT) / mount), near: smooth((e - walkT + 0.22) / 0.22), hidden: false, pose: null };
  }
  const u = max(0, min(1, (e - walkT) / mount)),
    base = free ? a[1] : ground(...toWorld(v, ...door)) - v.y,
    // Pararse detrás de un arma: el final sigue al afuste.
    stand = !sits && !q.inside,
    gun = stand ? (v.ty || 0) + (v.kind ? v.gy || 0 : 0) : 0,
    end = [s * seat[0], seat[1] + (sits ? SEATED : STAND), seat[2]],
    keys = q.hip.map((h) => (h === 'end' ? [1, ...end, s * gun, -0.1, 0] : h.includes('x') || h.includes('z') ? h.map((c) => (c === 'x' ? end[0] : c === 'z' ? end[2] : c)) : h)),
    [hx, hy, hz, yaw, lean, bank] = curve(keys, u),
    // Las claves suponen piso parejo; en una loma, el arranque se corrige y se funde al subir.
    settle = (free ? 0 : base) * (1 - smooth(u / 0.3)),
    hip = [s * hx, hy + settle, hz],
    feet = { o: null, n: null };
  for (const f of ['o', 'n']) {
    const m = f === 'o' ? 1 : -1,
      side = (free ? 1 : s) * m, // pie derecho 1, izquierdo -1
      plant = (x, y, z, w) => [x, y, z, w];
    // Parado al empezar: los pies al ancho de la cadera, según hacia dónde mira.
    const w0 = keys[0][4];
    let from = plant(keys[0][1] + 0.16 * m * cos(w0), (free ? a[1] : base), keys[0][3] - 0.16 * m * sin(w0), w0),
      at = from,
      air = 0;
    for (const st of q.steps) {
      if (st[0] !== f) continue;
      const last = typeof st[3] === 'string',
        up = last ? st[4] ?? 0.05 : st[6],
        to = last
          ? sits
            ? plant(end[0] + (name === 'quad' ? 0.33 : 0.159) * m, name === 'quad' ? 0.42 : seat[1] + 0.764, end[2] - (name === 'quad' ? 0.11 : 0.481), 0)
            : plant(end[0] + 0.17 * m * cos(s * gun), seat[1], end[2] - 0.17 * m * sin(s * gun), s * gun)
          : plant(st[3], st[4], st[5], curve(keys, st[2])[3]);
      if (u <= st[1]) break;
      const t = min(1, (u - st[1]) / (st[2] - st[1])),
        g = t * t * (3 - 2 * t),
        // Primero se despega y sube; recién arriba avanza, y baja a apoyar.
        rise = smooth(t / 0.6),
        arc = sin(Math.PI * min(1, t)) ** 0.8 * up;
      air = t < 1 ? sin(Math.PI * t) : 0;
      at = plant(from[0] + (to[0] - from[0]) * g, from[1] + (to[1] - from[1]) * (to[1] > from[1] ? rise : g) + arc, from[2] + (to[2] - from[2]) * g + (st[7] || 0) * sin(Math.PI * t), from[3] + (to[3] - from[3]) * g);
      from = to;
    }
    feet[f] = { x: s * at[0], y: at[1] + ANKLE, z: at[2], yaw: s * at[3], air, side };
  }
  const [x, z] = toWorld(v, hip[0], hip[2]),
    // La altura del cuerpo termina en la de su asiento (la cámara va 1,6 m más arriba).
    drop = (q.inside ? 0 : seat[1] + STAND - keys.at(-1)[2]) * smooth((u - 0.6) / 0.4);
  return {
    x, y: v.y + hip[1] - STAND + drop, z, yaw: v.yaw + s * yaw, walk: 0, u, sit: false, crouch: 0,
    part: partOf(q, s), open: opened(q, u), near: 1, hidden: !!q.inside && u > q.inside,
    // Los ojos siguen al torso: se agachan y se adelantan con él.
    eye: ((k, yw) => [-sin(yw) * 0.55 * sin(-lean) * k, 0.66 * (cos(lean) - 1) * k, -cos(yw) * 0.55 * sin(-lean) * k, s * bank * k])(smooth(u / 0.12) * (1 - smooth((u - 0.8) / 0.2)), v.yaw + s * yaw),
    pose: { hip, yaw: s * yaw, lean, bank: s * bank, look: s * (curve(keys, min(1, u + 0.09))[3] - yaw), e: (e - walkT), left: mount - (e - walkT), L: (free ? 1 : s) > 0 ? feet.n : feet.o, R: (free ? 1 : s) > 0 ? feet.o : feet.n, u, sits },
  };
}
const partOf = (q, s) => (q.door ? (q.door[0] === 'door' ? (s < 0 ? 'doorL' : 'doorR') : q.door[0]) : undefined);
const opened = (q, u) => {
  if (!q.door) return 0;
  const [, a, b, c, d] = q.door;
  // La puerta va con envión: se abre rápido y se cierra de un tirón.
  return smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)) ** 1.5);
};
// Salto en marcha: abre de un golpe y se tira para afuera.
function leapAt(p, v, seat, ground) {
  const T = p.tripT || 1,
    e = p.tripOut ? p.trip : T - p.trip,
    a = p.tripA,
    end = inner(v, p.seat, seat),
    u = max(0, min(1, e / T)),
    part = partOf(plan(v, p.seat, p.tripSide), p.tripSide),
    { at } = along([[a[0], a[1], a[2]], ...over(a, end), end], smooth(u / 0.92)),
    [x, z] = toWorld(v, at[0], at[2]);
  // Va de cara para afuera, no de espaldas.
  return { x, y: v.y + at[1], z, yaw: v.yaw + atan2(a[0] - end[0], a[2] - end[2]) + Math.PI, walk: 0, u, sit: u >= 0.82, crouch: smooth(u / 0.82) * 0.55, part, open: part ? 1 - smooth((u - 0.55) / 0.45) : 0, near: 1, hidden: false, pose: null };
}

// ---------- Las manos ----------
// Bisagra [x, z], manija de afuera [x, y, z], tirador de adentro [x, y, z] y cuánto gira.
const DOOR = {
  jeep: { hinge: [0.872, -0.57], out: [0.95, 1.02, 0.4], in: [0.8, 1.02, 0.2], swing: 1.2 },
  truck: { hinge: [0.872, -0.855], out: [0.95, 1.05, 0.02], in: [0.76, 1.05, -0.2], swing: 1.2 },
};
DOOR.cargo = DOOR.truck;
const window_ = (u, a, b, c, d) => smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)));
// Un punto de la puerta cuando está abierta: gira con ella sobre la bisagra.
const onDoor = (d, [x, y, z], open) => {
  const a = d.swing * open,
    dx = x - d.hinge[0],
    dz = z - d.hinge[1];
  return [d.hinge[0] + dx * cos(a) + dz * sin(a), y, d.hinge[1] - dx * sin(a) + dz * cos(a)];
};
// De dónde se agarra cada mano: punto del mundo y w, cuánto está tomada (0 suelta, 1 en la manija).
export function handsAt(p, v, trip) {
  const none = [0, 1, 0],
    L = { at: none, w: 0 },
    R = { at: none, w: 0 },
    put = (h, at, w) => w > h.w && ((h.at = at), (h.w = w)),
    name = kindName(v),
    way = p.tripWay || 0;
  if (way === 5) {
    // Salta: empuja la puerta (o el borde) con las dos manos.
    const x = (p.tripSide || 1) * (name === 'quad' ? 0.4 : 0.85),
      w = window_(trip.u, 0.45, 0.6, 0.92, 1.01);
    put(L, [x, 1.05, -0.15], w);
    put(R, [x, 1.05, 0.35], w);
  } else {
    const free = scales(way),
      s = free ? 1 : p.tripSide || 1,
      q = free ? vault(name, p.tripA, [0, 0, 0], true) : plan(v, p.seat, p.tripSide),
      T = p.tripT || 1,
      e = p.tripOut ? p.trip : T - p.trip,
      mount = free ? T : min(T, q.time),
      u = (e - (T - mount)) / mount;
    for (const [h, at, a, b, c, d] of q.hands) {
      const pt = typeof at === 'string' ? onDoor(DOOR[name], DOOR[name][at], trip.open) : at;
      put((h === 'o') === (s > 0) ? R : L, [s * pt[0], pt[1], pt[2]], window_(u, a, b, c, d));
    }
  }
  const world = (h) => {
    const [x, z] = toWorld(v, h.at[0], h.at[2]);
    return { x, y: v.y + h.at[1], z, w: h.w };
  };
  return { L: world(L), R: world(R) };
}
const kindHalf = { jeep: [0.92, 2.1], truck: [0.92, 2.3], cargo: [0.98, 2.6], quad: [0.5, 0.9], tank: [1.5, 3.2], ifv: [1.3, 2.6] };
