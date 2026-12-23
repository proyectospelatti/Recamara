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
export const WALK = 4.3; // paso apurado hasta la puerta, m/s
export const tripping = (p) => p.trip > 0 && p.vehicle >= 0;
export const kindName = (v) => (v.id > 11 && fleet[v.id] ? kindName({ ...fleet[v.id], id: -1 }) : v.cargo ? 'cargo' : v.kind === 1 ? (v.id === 6 || v.id === 7 || v.light ? 'ifv' : 'tank') : v.id === 8 || v.id === 9 || v.quad ? 'quad' : v.id === 10 || v.id === 11 || v.truck ? 'truck' : 'jeep');

// Cómo se sube a cada lugar. door: dónde se para afuera [z]; climb: puntos por los que pasa el cuerpo
// [x, y, z] (x multiplicada por el lado si side); part: pieza que se abre; at: desde qué punto del
// trayecto va sentado (1 = nunca: queda adentro de un blindado).
function plan(v, seat, side) {
  const s = side;
  switch (kindName(v)) {
    case 'jeep':
      return seat < 2 ? { z: 0.42, climb: [], part: s < 0 ? 'doorL' : 'doorR', at: 0.5, time: 0.85 } : { z: 1.25, climb: [[s * 0.86, 0.62, 1.3]], at: 0.62, time: 0.95 };
    case 'truck':
      return seat === 1 ? { z: 1.95, climb: [[s * 0.84, 0.75, 1.95], [s * 0.45, 0.96, 1.98]], at: 0.85, time: 1.25 } : { z: 0.12, climb: [], part: s < 0 ? 'doorL' : 'doorR', at: 0.5, time: 0.9 };
    case 'cargo':
      return { z: 0.12, climb: [], part: s < 0 ? 'doorL' : 'doorR', at: 0.5, time: 0.9 };
    case 'quad':
      return { z: seat ? 0.6 : 0.2, climb: [], at: 0.45, time: 0.65 };
    case 'tank':
      return seat === 2
        ? { z: 1.0, climb: [[s * 1.35, 1.35, 0.95], [s * 0.85, 1.9, 0.75]], at: 0.9, time: 1.6 }
        : { z: -2.0, climb: [[s * 1.25, 1.15, -2.05], [s * 0.3, 1.5, -2.1], [0, 1.45, -2.1]], end: [0, 0.35, -2.1], part: 'driverHatch', at: 1, time: 1.7 };
    default:
      return seat
        ? { back: 0.95, climb: [[0, 0.42, 2.8]], end: [0, 0.42, 1.7], part: 'ramp', at: 1, time: 1.2, duck: 1, gone: 0.62 }
        : { z: -1.05, climb: [[s * 1.1, 1.1, -1.05], [-0.4, 1.5, -1.03], [-0.56, 1.45, -1.02]], end: [-0.56, 0.35, -1.02], part: 'driverHatch', at: 1, time: 1.6 };
  }
}
// Dónde se para uno afuera, junto a su entrada.
// Punto final de cuerpo entero (en un blindado, adentro de su escotilla).
export const inner = (v, seat, spot) => plan(v, seat, 1).end || spot;
export function doorstep(v, k, seat, side) {
  const q = plan(v, seat, side);
  return q.back ? [0, k.d + q.back] : [side * (k.w + 0.45), q.z];
}
// Esquinas que hay que doblar para llegar caminando a la puerta sin atravesar el vehículo.
export function corners(k, a, door, way) {
  if (way < 2 || way > 3) return [];
  const X = k.w + 0.45,
    Z = (way === 2 ? -1 : 1) * (k.d + 0.45),
    from = abs(a[0]) > k.w ? sign(a[0]) : 0,
    to = abs(door[0]) > k.w ? sign(door[0]) : 0,
    out = [];
  if (from && abs(a[2]) < k.d + 0.3) out.push([from * X, Z]);
  if (to && to !== from) out.push([to * X, Z]);
  return out;
}
const long = (pts) => pts.reduce((n, p, i) => (i ? n + hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
const DECK = { jeep: 1.2, truck: 1.3, cargo: 1.3, quad: 0.35, tank: 1.6, ifv: 1.55 };
export const LEAP = { time: 0.42, from: 2.2, roll: 6 }; // desde qué velocidad salta y desde cuál rueda, m/s
const scales = (way) => way === 0 || way >= 4;
// Trepando sin pasar por la puerta: por arriba de la chapa, derecho a su lugar.
const over = (v, a, end, way) => {
  if (way === 5) return [[(a[0] + end[0]) / 2, max(a[1], end[1]) + 0.35, (a[2] + end[2]) / 2]];
  const h = DECK[kindName(v)];
  return [way ? [0, h, 0] : [(a[0] + end[0]) / 2, h, (a[2] + end[2]) / 2]];
};
export function tripTime(v, k, seat, side, a, way) {
  const q = plan(v, seat, side);
  if (way === 5) return LEAP.time;
  if (scales(way)) return max(q.time + 0.25, 0.45 + (hypot(a[0], a[2]) + (seat ? 1.6 : 0.8)) / 2.6);
  const door = doorstep(v, k, seat, side);
  return q.time + long([[a[0], a[2]], ...corners(k, a, door, way), door]) / WALK;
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
// Dónde está el cuerpo en este momento. seat: su lugar final [x, y, z] en el marco del vehículo;
// ground(x, z): altura del piso. Devuelve posición del mundo, rumbo, si camina, si ya va sentado,
// cuánto está agachado y cuánto está abierta su puerta.
export function tripAt(p, v, k, seat, ground) {
  const q = plan(v, p.seat, p.tripSide),
    T = p.tripT || 1,
    e = p.tripOut ? p.trip : T - p.trip,
    free = scales(p.tripWay),
    mount = free ? T : min(T, q.time),
    walkT = T - mount,
    a = p.tripA,
    door = free ? [a[0], a[2]] : doorstep(v, k, p.seat, p.tripSide),
    [dx, dz] = toWorld(v, ...door),
    end = q.end || seat,
    turn = p.tripOut ? Math.PI : 0;
  let x,
    y,
    z,
    yaw,
    walk = 0,
    u = 0;
  const lift = a[1] + v.y - ground(...toWorld(v, a[0], a[2])), // por si arrancó arriba de algo
    face = (lx, lz) => v.yaw + atan2(-lx, -lz);
  if (e < walkT) {
    const w = e / walkT,
      { at, dir } = along([[a[0], 0, a[2]], ...corners(k, a, door, p.tripWay).map(([X, Z]) => [X, 0, Z]), [door[0], 0, door[1]]], w);
    [x, z] = toWorld(v, at[0], at[2]);
    y = ground(x, z) + lift * (1 - w);
    yaw = face(...dir) + turn;
    walk = WALK;
  } else {
    u = max(0, min(1, (e - walkT) / mount));
    // Primero abre; recién con la puerta abierta se mete.
    const go = p.tripWay === 5 ? smooth(u / 0.92) : smooth((u - (q.part ? 0.2 : 0.05)) / (q.part ? 0.68 : 0.95)),
      base = (free ? a[1] + v.y : ground(dx, dz)) - v.y,
      { at } = along([[door[0], base, door[1]], ...(free ? over(v, a, end, p.tripWay) : q.climb), end], go);
    [x, z] = toWorld(v, at[0], at[2]);
    y = v.y + at[1];
    yaw = face(end[0] - door[0], end[2] - door[1]);
  }
  // La puerta empieza a abrirse al llegar y se cierra apenas entró; al bajar, la cierra ya parado.
  const near = max(0, e - walkT + 0.25),
    open = !q.part ? 0 : p.tripWay === 5 ? 1 - smooth((u - 0.55) / 0.45) : smooth(near / 0.38) * (1 - smooth((u - 0.8) / 0.2));
    // Saltando va de cara para afuera, no de espaldas.
  if (p.tripWay === 5) yaw += Math.PI;
  return { x, y, z, yaw, walk, u, sit: u >= (p.tripWay === 5 ? 0.82 : q.at), crouch: q.duck ? smooth(u / 0.4) : smooth(u / max(0.3, q.at)) * 0.55, part: q.part, open, near: smooth(near / 0.22), hidden: q.at === 1 && u > (q.gone || 0.96) };
}

// ---------- Las manos ----------
// De dónde se agarra mientras abre, trepa y cierra. Puntos en el marco del vehículo; w: cuánto está
// tomada la mano (0 suelta, 1 en la manija). Izquierda primero. bring: el arma va colgada al pecho.
const DOOR = {
  // bisagra [x, z], manija de afuera [x, y, z], tirador de adentro [x, y, z] y marco de donde se cuelga.
  jeep: { hinge: [0.872, -0.57], out: [0.95, 1.02, 0.4], in: [0.8, 1.02, 0.2], frame: [0.82, 1.52, -0.42], swing: 1.2 },
  truck: { hinge: [0.872, -0.855], out: [0.95, 1.05, 0.02], in: [0.76, 1.05, -0.2], frame: [0.82, 1.58, -0.66], swing: 1.2 },
};
DOOR.cargo = DOOR.truck;
const window_ = (u, a, b, c, d) => smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)));
// Un punto de la puerta cuando está abierta: gira con ella sobre la bisagra.
const onDoor = (d, s, [x, y, z], open) => {
  const a = d.swing * open,
    dx = x - d.hinge[0],
    dz = z - d.hinge[1];
  return [s * (d.hinge[0] + dx * cos(a) + dz * sin(a)), y, d.hinge[1] - dx * sin(a) + dz * cos(a)];
};
export function handsAt(p, v, trip) {
  const s = p.tripSide || 1,
    u = trip.u,
    name = kindName(v),
    none = [0, 1, 0],
    L = { at: none, w: 0 },
    R = { at: none, w: 0 },
    put = (h, at, w) => w > h.w && ((h.at = at), (h.w = w)),
    walkIn = trip.near; // 0 lejos, 1 ya junto a la entrada
  if (p.tripWay === 5) {
    // Salta: empuja la puerta (o el borde) con las dos manos.
    const x = s * (kindName(v) === 'quad' ? 0.4 : 0.85);
    put(L, [x, 1.05, -0.15], window_(u, 0.45, 0.6, 0.92, 1.01));
    put(R, [x, 1.05, 0.35], window_(u, 0.45, 0.6, 0.92, 1.01));
  } else if (p.tripWay === 0 || p.tripWay === 4) {
    // Trepando por la chapa: las dos manos en el borde, y después en su lugar.
    const h = DECK[name],
      a = p.tripA,
      l = hypot(a[0], a[2]) || 1,
      k = kindHalf[name],
      // Borde del casco hacia donde está parado.
      f = min(1, 1 / max(abs(a[0]) / k[0], abs(a[2]) / k[1], 1e-3)),
      x = a[0] * f,
      z = a[2] * f,
      w = window_(u, 0, 0.12, 0.42, 0.6);
    put(L, [x + (0.24 * a[2]) / l, h, z - (0.24 * a[0]) / l], w);
    put(R, [x - (0.24 * a[2]) / l, h, z + (0.24 * a[0]) / l], w);
  } else if (DOOR[name] && trip.part) {
    const d = DOOR[name],
      // De frente a la puerta, la manija queda del lado contrario a la bisagra.
      far = s < 0 ? R : L,
      other = s < 0 ? L : R;
    put(far, onDoor(d, s, d.out, trip.open), walkIn * (1 - smooth((u - 0.26) / 0.12)));
    // Con la otra se cuelga del parante para entrar; después cierra tirando de adentro.
    put(other, [s * d.frame[0], d.frame[1], d.frame[2]], window_(u, 0.16, 0.32, 0.56, 0.72));
    put(other, onDoor(d, s, d.in, trip.open), window_(u, 0.68, 0.8, 0.96, 1.02));
  } else if (name === 'jeep') {
    put(L, [s * 0.86, 1.2, 1.0 + s * 0.28], window_(u, 0, 0.14, 0.6, 0.8));
    put(R, [s * 0.86, 1.2, 1.0 - s * 0.28 + 0.4], window_(u, 0, 0.14, 0.6, 0.8));
  } else if (name === 'truck') {
    put(L, [s * 0.9, 1.22, 1.95 + s * 0.3], window_(u, 0, 0.14, 0.62, 0.8));
    put(R, [s * 0.9, 1.22, 1.95 - s * 0.3], window_(u, 0, 0.14, 0.62, 0.8));
  } else if (name === 'quad') {
    // Una mano en el manubrio y la otra en la parrilla (o en el hombro del que maneja).
    const front = s < 0 ? L : R,
      back = s < 0 ? R : L,
      dz = p.seat ? 0.45 : 0;
    put(front, [s * (p.seat ? 0.2 : 0.4), p.seat ? 1.15 : 1.08, -0.3 + dz], window_(u, 0, 0.18, 0.6, 0.85) || walkIn * 0.5 * (u <= 0));
    put(back, [s * 0.3, 0.98, 0.55 + dz], window_(u, 0, 0.18, 0.5, 0.75));
  } else if (trip.part === 'ramp') {
    put(s < 0 ? L : R, [s * 0.66, 1.42, 2.62], window_(u, 0.12, 0.3, 0.6, 0.8));
    put(s < 0 ? R : L, [-s * 0.3, 1.3, 2.7], walkIn * (1 - smooth((u - 0.1) / 0.14)));
  } else {
    // Blindados: borde del casco para subir; después, el borde de la escotilla para dejarse caer.
    const tank = name === 'tank',
      seat = p.seat,
      z = tank ? (seat === 2 ? 0.95 : -2.0) : -1.05,
      edge = [s * (tank ? 1.5 : 1.3), tank ? 1.72 : 1.6, z],
      hatch = tank ? (seat === 2 ? [0.42, 2.45, 0.6] : [0, 1.62, -2.1]) : [-0.56, 1.66, -1.02],
      r = tank && seat === 2 ? 0.34 : 0.36;
    put(L, [edge[0], edge[1], z + s * 0.26], window_(u, 0, 0.1, 0.32, 0.46));
    put(R, [edge[0], edge[1], z - s * 0.26], window_(u, 0, 0.1, 0.32, 0.46));
    put(L, [hatch[0] - r, hatch[1], hatch[2]], window_(u, 0.42, 0.58, 0.9, 1.02));
    put(R, [hatch[0] + r, hatch[1], hatch[2]], window_(u, 0.42, 0.58, 0.9, 1.02));
  }
  const world = (h) => {
    const [x, z] = toWorld(v, h.at[0], h.at[2]);
    return { x, y: v.y + h.at[1], z, w: h.w };
  };
  return { L: world(L), R: world(R) };
}
const kindHalf = { jeep: [0.92, 2.1], truck: [0.92, 2.3], cargo: [0.98, 2.6], quad: [0.5, 0.9], tank: [1.5, 3.2], ifv: [1.3, 2.6] };
