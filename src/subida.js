// Subir y bajar de un vehículo: el soldado camina hasta su puerta (o escotilla, o rampa), la abre,
// se mete y la cierra. Todo sale de cuatro datos que viajan por la red, así el servidor, el que sube
// y los demás ven exactamente el mismo recorrido:
//   trip: segundos que faltan · tripT: cuánto dura · tripOut: si está bajando
//   tripA: punto de afuera, en el marco del vehículo [x, y sobre v.y, z] · tripSide: lado (-1, 1)
//   tripWay: 0 trepa derecho desde donde está (no hay lugar al lado de la puerta), 1 va directo a la
//            puerta, 2 da la vuelta por adelante, 3 por atrás, 4 trepa por el medio del vehículo,
//            5 salta en marcha: abre de un golpe y se tira para afuera.
const { hypot, abs, sin, cos, max, min, sign, atan2 } = Math;
const smooth = (u) => ((u = max(0, min(1, u))), u * u * (3 - 2 * u));
export const WALK = 4.3; // paso apurado hasta la puerta, m/s
export const tripping = (p) => p.trip > 0 && p.vehicle >= 0;
export const kindName = (v) => (v.kind === 1 ? (v.id === 6 || v.id === 7 || v.light ? 'ifv' : 'tank') : v.id === 8 || v.id === 9 || v.quad ? 'quad' : v.id === 10 || v.id === 11 || v.truck ? 'truck' : 'jeep');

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
const DECK = { jeep: 1.2, truck: 1.3, quad: 0.35, tank: 1.6, ifv: 1.55 };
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
  return { x, y, z, yaw, walk, u, sit: u >= (p.tripWay === 5 ? 0.82 : q.at), crouch: q.duck ? smooth(u / 0.4) : smooth(u / max(0.3, q.at)) * 0.55, part: q.part, open, hidden: q.at === 1 && u > (q.gone || 0.96) };
}
