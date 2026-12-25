// Física de los vehículos: un cuerpo rígido apoyado en sus ruedas. Cada rueda tiene su resorte y su amortiguador
// contra el terreno, y agarra según el peso que lleva encima y el suelo que pisa. De ahí salen solas la carrocería
// que se hunde al frenar y se inclina en las curvas, el motor que se esfuerza en las subidas, los saltos, los
// trompos con el freno de mano y los vuelcos. La misma cuenta corre en el servidor y en el teléfono del que maneja.
//
// Todo va por unidad de masa: las fuerzas son aceleraciones. La masa cuenta en los choques entre vehículos.
// Marco del vehículo: X derecha, Y arriba, Z atrás; el origen (v.x, v.y, v.z) está en el piso, en el medio.
import { height, coast, desert, bounds, bases, points, depthAt, road, flank, laneDistance } from './map.js';
import { paved, roadNear, waterAt, forest } from './liberation/terreno.js';
import { DT, FORD, BASE_RADIUS, kindOf, isQuad, isTruck, isCargo, lightArmor, nearby, knockTrees, rockBlocks } from './shared.js';
const { abs, min, max, sin, cos, tan, sign, hypot, sqrt, asin, atan2, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => atan2(sin(a), cos(a));

const G = 9.81,
  SUB = 4; // pasos de cálculo por cada paso del juego
// Qué es cada vehículo por dentro.
// m: kilos. push: empuje máximo (m/s²). power: potencia por kilo. top: velocidad en llano, m/s. back: marcha atrás.
// brake: freno de pie (m/s²). sag: cuánto se hunden los resortes con su propio peso; travel: tope del recorrido.
// zeta: amortiguación. cg: alto del centro de gravedad. gyr: qué tanto cuesta cabecearlo, girarlo y volcarlo.
// turn: ángulo máximo del volante. wheels: [costado, atrás] de cada rueda, de a pares y de adelante para atrás.
// lo, hi: alto de la panza y del techo, para cuando la carrocería toca el piso.
export const CHASSIS = {
  jeep: { m: 2300, push: 6.4, power: 66, top: 26, back: 7.5, brake: 10, sag: 0.1, travel: 0.15, zeta: 0.34, cg: 0.62, gyr: [1.7, 1.8, 0.6], turn: 0.6, wheels: pairs(0.86, -1.4, 1.4), lo: 0.42, hi: 1.75, roll: 0.35 },
  quad: { m: 420, push: 7.8, power: 92, top: 31, back: 8, brake: 11, sag: 0.09, travel: 0.17, zeta: 0.4, cg: 0.33, gyr: [0.55, 0.6, 0.34], turn: 0.66, wheels: pairs(0.5, -0.71, 0.71), lo: 0.34, hi: 1.12, roll: 0.45 },
  truck: { m: 3100, push: 5.9, power: 62, top: 27, back: 7.5, brake: 9.5, sag: 0.1, travel: 0.15, zeta: 0.36, cg: 0.7, gyr: [2.5, 2.6, 0.65], turn: 0.6, wheels: pairs(0.86, -1.575, 1.575), lo: 0.42, hi: 1.95, roll: 0.45 },
  cargo: { m: 7200, push: 4, power: 36, top: 22, back: 6, brake: 8, sag: 0.085, travel: 0.13, zeta: 0.42, cg: 0.88, gyr: [3, 3.1, 0.8], turn: 0.58, wheels: pairs(0.88, -1.575, 1.575, 2.62), lo: 0.5, hi: 2.4, roll: 0.6 },
  ifv: { m: 14000, push: 4.4, power: 34, top: 18, back: 5, brake: 9, sag: 0.09, travel: 0.13, zeta: 0.5, cg: 0.7, gyr: [2.9, 3.1, 1.05], tracks: 0.95, wheels: pairs(1.12, -1.85, -0.2, 1.7), lo: 0.4, hi: 2, roll: 0.3 },
  tank: { m: 54000, push: 3.4, power: 25, top: 13, back: 5, brake: 8, sag: 0.1, travel: 0.13, zeta: 0.55, cg: 1.05, gyr: [4.6, 5, 1.5], tracks: 0.82, wheels: pairs(1.32, -2.3, 0, 2.3), lo: 0.45, hi: 2.3, roll: 0.3 },
};
function pairs(x, ...zs) {
  return zs.flatMap((z) => [[-x, z], [x, z]]);
}
for (const s of Object.values(CHASSIS)) {
  const n = s.wheels.length;
  s.cz = s.wheels.reduce((a, w) => a + w[1], 0) / n;
  s.front = s.wheels[0][1];
  s.base = s.cz + (s.wheels.at(-1)[1] - s.cz) * 0.5 - s.front;
  if (n === 4) s.base = s.wheels.at(-1)[1] - s.front;
  s.K = G / s.sag / n; // resorte de cada rueda
  s.D = (2 * s.zeta * sqrt(G / s.sag)) / n; // y su amortiguador
  // Resistencia del aire: la que deja la velocidad máxima en su lugar.
  s.drag = max(0, s.power / s.top - 0.35) / s.top ** 2;
  s.tip = s.wheels[1][0] / s.cg; // cuánto costado aguanta antes de volcar, en g
}
export const chassisOf = (v) => (v.kind === 1 ? (lightArmor(v) ? CHASSIS.ifv : CHASSIS.tank) : isQuad(v) ? CHASSIS.quad : isTruck(v) ? CHASSIS.truck : isCargo(v) ? CHASSIS.cargo : CHASSIS.jeep);

// Suelo: mu, cuánto agarra; roll, cuánto frena al rodar (m/s²); peak, cuánto resbala la goma antes de soltarse.
export const SOIL = {
  asfalto: { mu: 1.08, roll: 0.15, peak: 0.13 },
  piedra: { mu: 0.94, roll: 0.25, peak: 0.17 },
  tierra: { mu: 0.9, roll: 0.35, peak: 0.19 },
  cesped: { mu: 0.8, roll: 0.55, peak: 0.21 },
  arena: { mu: 0.72, roll: 0.95, peak: 0.26 },
  barro: { mu: 0.6, roll: 1.2, peak: 0.28 },
};
export function soilAt(x, z) {
  if (coast) {
    const r = roadNear(x, z);
    if (r < 0.3 && paved(x, z)) return SOIL.asfalto;
    if (r < 0.6) return SOIL.piedra;
    if (height(x, z) < waterAt(x, z) + 1.2) return SOIL.barro;
    return forest(x, z) > 0.5 ? SOIL.tierra : SOIL.cesped;
  }
  const s = abs(z - road(x));
  if (desert) return s < 3.4 || laneDistance(x, z) < 3 || hypot(x * 0.8, z * 1.25) < 60 ? SOIL.tierra : SOIL.arena;
  if (s < 2.9) return SOIL.piedra;
  if (abs(z - flank(x, -1)) < 1.9 || abs(z - flank(x, 1)) < 1.9) return SOIL.tierra;
  for (const b of bases) if (hypot(x - b.x, z - b.z) < 16) return SOIL.tierra;
  for (const p of points) if (hypot(x - p.x, z - p.z) < 10) return SOIL.tierra;
  return SOIL.cesped;
}

export const upOf = (v) => cos(v.pitch || 0) * cos(v.roll || 0);
export const overturned = (v) => upOf(v) < 0.4;
export const RIGHT = 1.5; // segundos que tarda en quedar otra vez sobre las ruedas

// Lo apoya quieto sobre el terreno donde está.
export function settle(v) {
  const s = chassisOf(v),
    c = cos(v.yaw),
    n = sin(v.yaw),
    w = s.wheels,
    at = (x, z) => height(v.x + x * c + z * n, v.z - x * n + z * c);
  const x = w[1][0],
    a = w[0][1],
    b = w.at(-1)[1],
    fl = at(-x, a),
    fr = at(x, a),
    rl = at(-x, b),
    rr = at(x, b);
  v.pitch = Math.atan2((fl + fr - rl - rr) / 2, b - a);
  v.roll = Math.atan2((fr + rr - fl - rl) / 2, 2 * x);
  const mid = (fl + fr + rl + rr) / 4 + (tan(v.pitch) * (a + b)) / 2;
  v.y = mid;
  v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0;
  v.awake = false;
  return v;
}
// speed y slip salen de la velocidad de verdad: speed a lo largo del rumbo, slip entre el rumbo y la trompa.
function gauge(v) {
  const c = cos(v.yaw),
    s = sin(v.yaw),
    ahead = -v.vx * s - v.vz * c,
    total = hypot(v.vx, v.vz),
    back = ahead < -0.05;
  v.speed = back ? -total : total;
  if (total < 0.002) v.speed = 0;
  v.slip = total < 0.6 ? 0 : wrap((back ? atan2(v.vx, v.vz) : atan2(-v.vx, -v.vz)) - v.yaw);
  if (abs(v.slip) < 0.045) v.slip = 0;
}
// Alguien cambió la velocidad por afuera (un árbol que se llevó puesto, un cañonazo): se respeta.
function obey(v) {
  const total = hypot(v.vx, v.vz),
    want = v.speed || 0;
  if (total > 0.3 && sign(want || 1) === sign(v.spd || 1)) {
    const k = abs(want) / total;
    v.vx *= k;
    v.vz *= k;
  } else {
    const a = v.yaw + (v.slip || 0);
    v.vx = -sin(a) * want;
    v.vz = -cos(a) * want;
  }
  if (want) v.awake = true;
}
// Pone de nuevo sobre las ruedas a uno que quedó volcado.
export function rightUp(v) {
  if (v.raise > 0 || !overturned(v)) return false;
  v.raise = RIGHT;
  v.awake = true;
  return true;
}
function lifting(v, dt) {
  const k = min(1, dt / v.raise),
    { pitch, roll, y } = settle({ ...v });
  v.raise = max(0, v.raise - dt);
  if (v.raise < 1e-6) v.raise = 0;
  v.pitch += wrap(pitch - v.pitch) * k;
  v.roll += wrap(roll - v.roll) * k;
  // Sube un poco mientras gira, para no enterrar el costado.
  const u = v.raise / RIGHT;
  v.y = y + (kindOf(v).w * 0.75) * sin(PI * u);
  v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0;
  if (!v.raise) settle(v), (v.awake = true);
  gauge(v);
}

// Superposición entre dos huellas giradas: hacia dónde y cuánto hay que correr la primera, o nada.
const out = { nx: 0, nz: 0, deep: 0 };
function overlap(dx, dz, c, s, w, d, bc, bs, bw, bd) {
  const par = abs(c * bc + s * bs),
    cro = abs(c * bs - s * bc);
  let deep = 1e9;
  const axis = (ax, az, reach) => {
    const p = dx * ax + dz * az,
      o = reach - abs(p);
    if (o <= 0) return false;
    if (o < deep) (deep = o), (out.nx = p < 0 ? -ax : ax), (out.nz = p < 0 ? -az : az);
    return true;
  };
  if (!axis(c, -s, w + bw * par + bd * cro) || !axis(s, c, d + bw * cro + bd * par)) return false;
  if (!axis(bc, -bs, bw + w * par + d * cro) || !axis(bs, bc, bd + w * cro + d * par)) return false;
  out.deep = deep;
  return true;
}
// Dónde se tocan: el promedio de las esquinas de cada uno metidas en el otro.
const spot = [0, 0];
function touching(ax, az, c, s, w, d, bx, bz, bc, bs, bw, bd) {
  let n = 0,
    sx = 0,
    sz = 0;
  const E = 0.04;
  for (let i = 0; i < 4; i++) {
    const u = i & 1 ? 1 : -1,
      q = i & 2 ? 1 : -1;
    const px = ax + u * w * c + q * d * s,
      pz = az - u * w * s + q * d * c,
      lx = (px - bx) * bc - (pz - bz) * bs,
      lz = (px - bx) * bs + (pz - bz) * bc;
    if (abs(lx) < bw + E && abs(lz) < bd + E) (sx += px), (sz += pz), n++;
    const qx = bx + u * bw * bc + q * bd * bs,
      qz = bz - u * bw * bs + q * bd * bc,
      mx = (qx - ax) * c - (qz - az) * s,
      mz = (qx - ax) * s + (qz - az) * c;
    if (abs(mx) < w + E && abs(mz) < d + E) (sx += qx), (sz += qz), n++;
  }
  if (n) (spot[0] = sx / n), (spot[1] = sz / n);
  else {
    const lx = clamp((bx - ax) * c - (bz - az) * s, -w, w),
      lz = clamp((bx - ax) * s + (bz - az) * c, -d, d);
    spot[0] = ax + lx * c + lz * s;
    spot[1] = az - lx * s + lz * c;
  }
}
// Golpe contra algo firme (o contra otro vehículo, que recibe su parte según el peso).
function strike(v, S, nx, nz, other, So, push) {
  const rx = spot[0] - S.cx,
    rz = spot[1] - S.cz,
    ky = S.spec.gyr[1],
    at = (qx, qz) => (rz * qx - rx * qz),
    tx = -nz,
    tz = nx;
  let ux = v.vx + v.wy * rz,
    uz = v.vz - v.wy * rx,
    inv = 1 + at(nx, nz) ** 2 / ky,
    invT = 1 + at(tx, tz) ** 2 / ky;
  let ratio = 0,
    ox = 0,
    oz = 0;
  if (other) {
    ratio = S.spec.m / So.m;
    ox = spot[0] - other.x;
    oz = spot[1] - other.z;
    ux -= (other.vx || 0) + (other.wy || 0) * oz;
    uz -= (other.vz || 0) - (other.wy || 0) * ox;
    inv += ratio * (1 + (oz * nx - ox * nz) ** 2 / So.gyr[1]);
    invT += ratio * (1 + (oz * tx - ox * tz) ** 2 / So.gyr[1]);
  }
  const vn = ux * nx + uz * nz;
  if (vn >= 0) return 0;
  const j = (-(1 + (vn < -2 ? 0.16 : 0)) * vn) / inv,
    vt = ux * tx + uz * tz,
    f = clamp(-vt / invT, -0.32 * j, 0.32 * j);
  v.vx += nx * j + tx * f;
  v.vz += nz * j + tz * f;
  v.wy += (at(nx, nz) * j + at(tx, tz) * f) / ky;
  if (other && push) {
    other.vx = (other.vx || 0) - (nx * j + tx * f) * ratio;
    other.vz = (other.vz || 0) - (nz * j + tz * f) * ratio;
    other.wy = (other.wy || 0) - (((oz * nx - ox * nz) * j + (oz * tx - ox * tz) * f) * ratio) / So.gyr[1];
    other.awake = true;
    gauge(other);
    other.spd = other.speed;
    if (j * ratio > (other.hit || 0)) (other.hit = j * ratio), (other.hitZone = zoneOf(other, spot[0], spot[1])), (other.hitBy = v.id);
  }
  if (j > (v.hit || 0)) (v.hit = j), (v.hitZone = zoneOf(v, spot[0], spot[1])), (v.hitBy = other ? other.id : -1);
  return j;
}
// Frente, cola, izquierda o derecha: el lado de la carrocería más cerca del golpe.
function zoneOf(v, x, z) {
  const k = kindOf(v),
    c = cos(v.yaw),
    s = sin(v.yaw),
    lx = ((x - v.x) * c - (z - v.z) * s) / k.w,
    lz = ((x - v.x) * s + (z - v.z) * c) / k.d;
  return abs(lz) >= abs(lx) ? (lz < 0 ? 0 : 1) : lx < 0 ? 2 : 3;
}
// Saca al vehículo de adentro de lo que esté tocando. Devuelve false si quedó encajado.
function solids(v, S, vehicles, push) {
  const k = kindOf(v),
    c = cos(v.yaw),
    s = sin(v.yaw),
    armor = v.kind === 1;
  for (let pass = 0; pass < 4; pass++) {
    let hit = false;
    const act = (nx, nz, deep, other, So) => {
      hit = true;
      const share = other ? (push ? So.m / (So.m + S.spec.m) : 1) : 1;
      strike(v, S, nx, nz, other, So, push);
      const go = (deep + 0.002) * share;
      v.x += nx * go;
      v.z += nz * go;
      S.cx += nx * go;
      S.cz += nz * go;
      if (other && push && share < 1) {
        other.x -= nx * (deep + 0.002) * (1 - share);
        other.z -= nz * (deep + 0.002) * (1 - share);
        other.pos = [other.x, other.z];
      }
    };
    // Borde del mapa y base del rival.
    const ex = bounds.x - abs(c) * k.w - abs(s) * k.d,
      ez = bounds.z - abs(c) * k.d - abs(s) * k.w;
    if (abs(v.x) > ex) (spot[0] = v.x + sign(v.x) * k.w), (spot[1] = v.z), act(-sign(v.x), 0, abs(v.x) - ex);
    if (abs(v.z) > ez) (spot[0] = v.x), (spot[1] = v.z + sign(v.z) * k.d), act(0, -sign(v.z), abs(v.z) - ez);
    const foe = bases[1 - v.team];
    if (foe) {
      const bx = v.x - foe.x,
        bz = v.z - foe.z,
        d = hypot(bx, bz);
      if (d < BASE_RADIUS + 2.5 && d > 0.01) (spot[0] = v.x - (bx / d) * k.w), (spot[1] = v.z - (bz / d) * k.w), act(bx / d, bz / d, BASE_RADIUS + 2.5 - d);
    }
    const y = max(v.y, height(v.x, v.z)) - (S.high ? 0.35 : 0);
    for (const b of nearby(v.x, v.z)) {
      if (b.fallen || b.kind === 'fence' || (armor && (b.kind === 'tree' || b.soft))) continue;
      if (b.y + b.h <= y + (armor ? 0.5 : 0.21) || b.y >= y + k.h + 0.67) continue;
      if (!overlap(v.x - b.x, v.z - b.z, c, s, k.w, k.d, 1, 0, b.w / 2, b.d / 2)) continue;
      if (b.kind === 'rock') {
        if (!rockBlocks(b, v.x, v.z, c, s, k, y, armor ? 0.95 : 0.38)) continue;
        // La roca es redonda: empuja desde su centro, de a poco, hasta que deja de tocar.
        const rx = v.x - b.x,
          rz = v.z - b.z,
          d = hypot(rx, rz) || 1;
        touching(v.x, v.z, c, s, k.w, k.d, b.x, b.z, 1, 0, b.w / 2, b.d / 2);
        act(rx / d, rz / d, min(0.12, out.deep));
        continue;
      }
      const { nx, nz, deep } = out;
      touching(v.x, v.z, c, s, k.w, k.d, b.x, b.z, 1, 0, b.w / 2, b.d / 2);
      act(nx, nz, deep);
    }
    for (const b of vehicles) {
      if (b.id === v.id || b.absent || abs(v.x - b.x) > 9 || abs(v.z - b.z) > 9 || abs(v.y - b.y) > 2.2) continue;
      const o = kindOf(b),
        bc = cos(b.yaw),
        bs = sin(b.yaw);
      if (!overlap(v.x - b.x, v.z - b.z, c, s, k.w, k.d, bc, bs, o.w, o.d)) continue;
      const { nx, nz, deep } = out;
      touching(v.x, v.z, c, s, k.w, k.d, b.x, b.z, bc, bs, o.w, o.d);
      // Los restos quemados pesan pero se corren.
      act(nx, nz, deep, b, chassisOf(b));
    }
    if (!hit) return true;
  }
  return false;
}

// Un paso del juego. push: si puede empujar a los demás (en el teléfono solo se calcula el propio).
const NONE = {};
const comp = new Float64Array(8),
  hgt = new Float64Array(8);
export function stepVehicle(v, input, dt, vehicles = [], push = true) {
  if (v.absent || dt <= 0) return v;
  input = input || NONE;
  if (v.pitch === undefined || (v.pos && hypot(v.pos[0] - v.x, v.pos[1] - v.z) > 0.02)) {
    // Recién puesto en este lugar.
    const { speed } = v;
    settle(v);
    v.spd = 0;
    if ((v.speed = speed || 0)) obey(v);
  } else if (v.spd !== undefined && v.speed !== v.spd) obey(v);
  const S = { spec: chassisOf(v), cx: 0, cy: 0, cz: 0, high: false },
    s = S.spec,
    alive = v.hp > 0 && !v.raise,
    f = alive ? clamp(input.f || 0, -1, 1) : 0,
    want = alive ? clamp(input.s || 0, -1, 1) : 0,
    hand = !!input.hand || !alive;
  v.hand = alive && !!input.hand;
  v.hit = v.bump = 0;
  // El volante gira hacia lo pedido de forma gradual y vuelve solo al centro.
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    slice = dt / n;
  for (let i = 0; i < n; i++) {
    const steer = v.steer || 0,
      rate = (want && want * steer >= 0 ? (s.tracks ? 2.4 : 3.2) : s.tracks ? 4 : 5.5) * slice;
    v.steer = abs(want - steer) <= rate ? want : steer + sign(want - steer) * rate;
    if (v.raise > 0) {
      lifting(v, slice);
      continue;
    }
    // Quieto y sin que nadie lo toque: no se calcula nada.
    if (!v.awake && !f && !(s.tracks && v.steer)) continue;
    v.awake = true;
    for (let q = 0; q < SUB; q++) substep(v, S, f, hand, slice / SUB, vehicles, push, input);
    gauge(v);
    v.spd = v.speed;
    knockTrees(v, true);
    if (v.speed !== v.spd) obey(v);
    if (v.treeDrag > 0) {
      v.treeDrag = max(0, v.treeDrag - slice);
      const k = max(0, 1 - (slice * (3.2 + 0.35 * abs(v.speed))) / max(0.05, abs(v.speed)));
      (v.vx *= k), (v.vz *= k);
    }
    // Se durmió: apoyado, quieto y sin acelerar.
    const still = !f && !(s.tracks && v.steer) && hypot(v.vx, v.vy, v.vz) < 0.1 && hypot(v.wx, v.wy, v.wz) < 0.08;
    v.rest = still ? (v.rest || 0) + 1 : 0;
    if (v.rest > 9) {
      v.awake = false;
      v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0;
    }
  }
  if (!Number.isFinite(v.x + v.y + v.z + v.yaw + v.pitch + v.roll + v.vx + v.vy + v.vz)) {
    const [x, z] = v.pos || [0, 0];
    Object.assign(v, { x, z, yaw: Number.isFinite(v.yaw) ? v.yaw : 0 });
    settle(v);
  }
  gauge(v);
  v.spd = v.speed;
  v.pos = [v.x, v.z];
  return v;
}

function substep(v, S, f, hand, h, vehicles, push, input) {
  const s = S.spec;
  // Ejes del vehículo (columnas de su giro).
  let cy = cos(v.yaw),
    sy = sin(v.yaw),
    cp = cos(v.pitch),
    sp = sin(v.pitch),
    cr = cos(v.roll),
    sr = sin(v.roll);
  let Xx = cr * cy + sr * sp * sy,
    Xy = sr * cp,
    Xz = -cr * sy + sr * sp * cy,
    Yx = -sr * cy + cr * sp * sy,
    Yy = cr * cp,
    Yz = sr * sy + cr * sp * cy,
    Zx = cp * sy,
    Zy = -sp,
    Zz = cp * cy;
  const load = v.load || 0,
    cg = s.cg + (load ? 0.0012 * load : 0),
    N = s.wheels.length;
  // Centro de gravedad.
  let cx = v.x + Yx * cg + Zx * s.cz,
    cyy = v.y + Yy * cg + Zy * s.cz,
    cz = v.z + Yz * cg + Zz * s.cz;
  const x0 = v.x,
    z0 = v.z,
    yaw0 = v.yaw;
  let ax = 0,
    ay = -G,
    az = 0,
    tx = 0,
    ty = 0,
    tz = 0;
  const { vx, vy, vz, wx, wy, wz } = v;
  const upright = Yy > 0.25;
  // Terreno bajo cada rueda y normal del plano que forman.
  let nx = 0,
    ny = 1,
    nz = 0,
    lowest = -1e9;
  for (let i = 0; i < N; i++) {
    const [lx, lz] = s.wheels[i];
    hgt[i] = height(v.x + Xx * lx + Zx * lz, v.z + Xz * lx + Zz * lz);
  }
  {
    const last = N - 1,
      w = s.wheels,
      long = w[last][1] - w[0][1],
      wide = w[1][0] * 2,
      gz = (hgt[last] + hgt[last - 1] - hgt[0] - hgt[1]) / (2 * long), // sube hacia atrás
      gx = (hgt[1] + hgt[last] - hgt[0] - hgt[last - 1]) / (2 * wide),
      hx = gx * cy + gz * sy,
      hz = -gx * sy + gz * cy,
      l = sqrt(hx * hx + hz * hz + 1);
    (nx = -hx / l), (ny = 1 / l), (nz = -hz / l);
  }
  const soil = soilAt(v.x, v.z),
    wade = coast ? depthAt(v.x, v.z) : 0,
    mu = soil.mu * (wade > 0.15 ? 0.85 : 1) * (s.tracks ? 1.08 : 1);
  let sum = 0,
    on = 0;
  if (upright) {
    for (let i = 0; i < N; i++) {
      const [lx, lz] = s.wheels[i],
        py = v.y + Xy * lx + Zy * lz;
      const c = (hgt[i] - py) * ny + s.sag;
      comp[i] = c;
      if (c > lowest) lowest = c;
    }
    const planar = hypot(vx, vz),
      still = planar < 0.7 && !f,
      hold = still || (hand && planar < 0.7);
    // Dirección: a más velocidad, menos ángulo, hasta donde aguantan las gomas sin irse de largo ni volcar.
    const grip = min(mu * 1.08, s.tip * 0.8) * G,
      lock = s.tracks ? 0 : (hand ? 1 : min(s.turn, Math.atan((s.base * grip * 1.15) / max(1, planar * planar)) + 0.012)) * v.steer,
      angle = s.tracks ? 0 : hand ? clamp(lock, -s.turn, s.turn) : lock;
    // Motor: empuje parejo abajo y después lo que dé la potencia. Cargado o cuesta arriba, alcanza para menos.
    const heavy = load ? 1 - 0.0022 * load : 1,
      ahead = -(vx * Zx + vy * Zy + vz * Zz),
      quick = abs(ahead);
    let drive = 0,
      stop = 0;
    if (hand) stop = s.brake * (s.tracks ? 0 : 0.42);
    else if (f > 0 && ahead > -0.4) drive = f * min(s.push, s.power / max(1, quick)) * heavy;
    else if (f < 0 && ahead < 0.4) drive = f * min(s.push * 0.8, (s.power * 0.7) / max(1, quick)) * heavy * clamp((s.back - quick) * 2, 0, 1);
    else if (f) stop = s.brake * abs(f);
    else stop = 1.25 + 0.035 * quick;
    if (hold) stop = max(stop, 6);
    stop += soil.roll * (quick > 0.3 ? 1 : 0) + (wade > 0.2 ? wade * (0.8 + 0.5 * quick) : 0);
    // Peso sobre cada rueda.
    let total = 0;
    for (let i = 0; i < N; i++) {
      const [lx, lz] = s.wheels[i],
        c = comp[i];
      if (c <= 0) {
        hgt[i] = 0;
        continue;
      }
      const rx = v.x + Xx * lx + Zx * lz - cx,
        ry = v.y + Xy * lx + Zy * lz - cyy,
        rz = v.z + Xz * lx + Zz * lz - cz,
        un = (vx + wy * rz - wz * ry) * nx + (vy + wz * rx - wx * rz) * ny + (vz + wx * ry - wy * rx) * nz,
        lim = s.sag + s.travel,
        over = max(0, c - lim),
        bar = s.K * s.roll * (c - max(0, comp[i ^ 1])); // barra que une las dos ruedas del eje
      if (over > 0 && -un > v.bump) v.bump = -un;
      const load_ = s.K * min(c, lim) + s.K * 14 * over - s.D * (over > 0 ? 2.2 : un > 0 ? 1.15 : 0.9) * un + bar;
      hgt[i] = max(0, min(load_, (9 * G) / N));
      total += hgt[i];
      on++;
    }
    if (total > 0) {
      const sideways = s.tracks ? vx * Xx + vy * Xy + vz * Xz : 0;
      for (let i = 0; i < N; i++) {
        const P = hgt[i];
        if (!(P > 0)) continue;
        const [lx, lz] = s.wheels[i],
          rx = v.x + Xx * lx + Zx * lz - cx,
          ry = v.y + Xy * lx + Zy * lz - cyy,
          rz = v.z + Xz * lx + Zz * lz - cz,
          front = i < 2,
          a = front ? angle : 0,
          ca = cos(a),
          sa = sin(a);
        // Hacia dónde rueda, acostado sobre el terreno, y su costado.
        let fx = -Zx * ca + Xx * sa,
          fy = -Zy * ca + Xy * sa,
          fz = -Zz * ca + Xz * sa;
        const d = fx * nx + fy * ny + fz * nz;
        (fx -= nx * d), (fy -= ny * d), (fz -= nz * d);
        const l = sqrt(fx * fx + fy * fy + fz * fz) || 1;
        (fx /= l), (fy /= l), (fz /= l);
        const gx = fy * nz - fz * ny,
          gy = fz * nx - fx * nz,
          gz = fx * ny - fy * nx;
        const ux = vx + wy * rz - wz * ry,
          uy = vy + wz * rx - wx * rz,
          uz = vz + wx * ry - wy * rx,
          ul = s.tracks ? vx * fx + vy * fy + vz * fz : ux * fx + uy * fy + uz * fz,
          us = s.tracks ? sideways : ux * gx + uy * gy + uz * gz,
          part = P / total,
          cap = mu * P,
          tight = ((hold ? 0.62 : 0.42) / h) * min(part, P / G); // lo más que se puede frenar en un paso sin pasarse
        let F, L;
        if (hand && (s.tracks || !front || !alive(v))) {
          // Rueda trabada: raspa para donde venga, y ya no guía.
          const slide = sqrt(ul * ul + us * us),
            k = min((cap * (s.tracks ? 0.9 : 0.74)) / max(slide, 1e-6), tight);
          (F = -ul * k), (L = -us * k);
          // Con el volante derecho la cola sigue a la trompa: frena en línea en vez de atravesarse sola.
          const line = 1 - min(1, abs(v.steer) * 2.5);
          if (line && !s.tracks) (L = -clamp(us * tight, -cap * 0.6, cap * 0.6) * line + L * (1 - line));
        } else {
          L = -clamp(us * max(cap / (soil.peak * max(abs(ul), 1.8)), hold ? tight : 0), -cap, cap);
          if (abs(L) > abs(us) * tight * 1.6) L = -us * tight * 1.6;
          F = drive * part;
          const b = min(stop * part, abs(ul) * tight);
          F -= sign(ul) * b;
          const all = sqrt(F * F + L * L);
          if (all > cap) (F *= cap / all), (L *= cap / all);
        }
        const Fx = nx * P + fx * F + gx * L,
          Fy = ny * P + fy * F + gy * L,
          Fz = nz * P + fz * F + gz * L;
        (ax += Fx), (ay += Fy), (az += Fz);
        (tx += ry * Fz - rz * Fy), (ty += rz * Fx - rx * Fz), (tz += rx * Fy - ry * Fx);
      }
    }
  }
  v.air = on || Yy < 0.4 ? 0 : (v.air || 0) + h;
  // La carrocería contra el piso: al volcar, al caer de trompa o al tocar con la panza.
  if (Yy < 0.93 || lowest > s.sag + s.travel * 0.7 || (!on && v.y < height(v.x, v.z) + 1.2)) {
    const k = kindOf(v);
    for (let i = 0; i < 8; i++) {
      const top = i > 3,
        lx = (i & 1 ? 1 : -1) * k.w * (top ? 0.8 : 0.96),
        ly = top ? s.hi : s.lo,
        lz = (i & 2 ? 1 : -1) * k.d * (top ? 0.62 : 0.94) + (top ? 0.2 : 0),
        px = v.x + Xx * lx + Yx * ly + Zx * lz,
        py = v.y + Xy * lx + Yy * ly + Zy * lz,
        pz = v.z + Xz * lx + Yz * ly + Zz * lz,
        pen = (height(px, pz) - py) * ny;
      if (pen <= 0) continue;
      const rx = px - cx,
        ry = py - cyy,
        rz = pz - cz,
        ux = vx + wy * rz - wz * ry,
        uy = vy + wz * rx - wx * rz,
        uz = vz + wx * ry - wy * rx,
        un = ux * nx + uy * ny + uz * nz;
      if (-un > v.bump) v.bump = -un;
      const P = max(0, min(240 * pen - 9 * un, 60));
      const hx = ux - nx * un,
        hy = uy - ny * un,
        hz = uz - nz * un,
        slide = sqrt(hx * hx + hy * hy + hz * hz),
        kf = min((0.55 * P) / max(slide, 1e-6), 0.1 / h);
      const Fx = nx * P - hx * kf,
        Fy = ny * P - hy * kf,
        Fz = nz * P - hz * kf;
      (ax += Fx), (ay += Fy), (az += Fz);
      (tx += ry * Fz - rz * Fy), (ty += rz * Fx - rx * Fz), (tz += rx * Fy - ry * Fx);
    }
  }
  // Aire.
  const fast = sqrt(vx * vx + vy * vy + vz * vz);
  (ax -= vx * fast * s.drag), (ay -= vy * fast * s.drag * 0.3), (az -= vz * fast * s.drag);
  v.vx = vx + ax * h;
  v.vy = vy + ay * h;
  v.vz = vz + az * h;
  // Giro: cada eje cuesta distinto.
  const bx = (tx * Xx + ty * Xy + tz * Xz) / s.gyr[0],
    by = (tx * Yx + ty * Yy + tz * Yz) / s.gyr[1],
    bz = (tx * Zx + ty * Zy + tz * Zz) / s.gyr[2];
  let ox = wx + (Xx * bx + Yx * by + Zx * bz) * h,
    oy = wy + (Xy * bx + Yy * by + Zy * bz) * h,
    oz = wz + (Xz * bx + Yz * by + Zz * bz) * h;
  if (!on && upright) {
    // En el aire se va nivelando apenas, como lo haría un buen piloto.
    const lvl = 1.1 * h;
    ox += -Yz * lvl;
    oz += Yx * lvl;
  }
  if (hand && !s.tracks && on && v.steer && alive(v)) {
    // Tirón de freno de mano doblando: la cola se suelta y el casco pivotea.
    oy -= v.steer * 3.6 * h * min(1, hypot(vx, vz) / 9);
  }
  if (s.tracks && on && alive(v) && upright) {
    // Orugas: gira frenando una y empujando la otra, también parado.
    const spin = ox * Yx + oy * Yy + oz * Yz,
      ahead = -(v.vx * Zx + v.vz * Zz),
      goal = hand ? 0 : -v.steer * max(0.25, s.tracks - 0.03 * abs(ahead)) * (ahead < -0.2 ? -1 : 1),
      step = clamp(goal - spin, -3.4 * h * (on / N), 3.4 * h * (on / N));
    (ox += Yx * step), (oy += Yy * step), (oz += Yz * step);
  }
  const calm = 1 - h * (on ? 0.9 : 0.15);
  (v.wx = ox * calm), (v.wy = oy * calm), (v.wz = oz * calm);
  const spinMax = 7,
    spin = hypot(v.wx, v.wy, v.wz);
  if (spin > spinMax) (v.wx *= spinMax / spin), (v.wy *= spinMax / spin), (v.wz *= spinMax / spin);
  cx += v.vx * h;
  cyy += v.vy * h;
  cz += v.vz * h;
  // Gira los ejes y los vuelve a dejar derechos entre sí.
  const turnBy = (x, y, z) => [x + (v.wy * z - v.wz * y) * h, y + (v.wz * x - v.wx * z) * h, z + (v.wx * y - v.wy * x) * h];
  [Zx, Zy, Zz] = turnBy(Zx, Zy, Zz);
  [Xx, Xy, Xz] = turnBy(Xx, Xy, Xz);
  let l = sqrt(Zx * Zx + Zy * Zy + Zz * Zz);
  (Zx /= l), (Zy /= l), (Zz /= l);
  const d = Xx * Zx + Xy * Zy + Xz * Zz;
  (Xx -= Zx * d), (Xy -= Zy * d), (Xz -= Zz * d);
  l = sqrt(Xx * Xx + Xy * Xy + Xz * Xz);
  (Xx /= l), (Xy /= l), (Xz /= l);
  (Yx = Zy * Xz - Zz * Xy), (Yy = Zz * Xx - Zx * Xz), (Yz = Zx * Xy - Zy * Xx);
  v.pitch = asin(clamp(-Zy, -1, 1));
  if (abs(Zy) < 0.9995) {
    // El rumbo no da saltos de vuelta entera.
    v.yaw += wrap(atan2(Zx, Zz) - v.yaw);
    v.roll = atan2(Xy, Yy);
  }
  v.x = cx - Yx * cg - Zx * s.cz;
  v.y = cyy - Yy * cg - Zy * s.cz;
  v.z = cz - Yz * cg - Zz * s.cz;
  // Paredes, rocas, árboles y otros vehículos.
  S.cx = cx;
  S.cz = cz;
  S.high = !on;
  if (!solids(v, S, vehicles, push)) {
    // Encajado: vuelve a donde estaba.
    (v.x = x0), (v.z = z0), (v.yaw = yaw0);
    (v.vx *= 0.5), (v.vz *= 0.5), (v.wy *= 0.3);
  }
  // Agua honda: no se mete más.
  if (coast && depthAt(v.x, v.z) > FORD && depthAt(v.x, v.z) >= depthAt(x0, z0)) (v.x = x0), (v.z = z0), (v.vx *= 0.2), (v.vz *= 0.2);
  // Nunca por debajo del terreno.
  const floor = height(v.x, v.z);
  if (v.y < floor - 0.9 && upright) (v.y = floor - 0.5), (v.vy = max(0, v.vy));
}
const alive = (v) => v.hp > 0;
