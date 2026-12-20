// La cámara y la simulación emplean coordenadas de Three.js, en metros y segundos.
import { height, bounds, bases, solids } from './map.js';

export const DT = 1 / 30;
export const GOAL = 300;
export const CAPTURE_RADIUS = 16;
export const BASE_RADIUS = 20;
export const USE_RADIUS = 4.6;
export const JEEP_HP = 450;
export const WEAPONS = [{ name: 'AR-4', mag: 30, reserve: 120, rpm: 600, reload: 2.4, damage: 34 }];
export const JEEP_W = 1.01,
  JEEP_D = 2.25;
const RADIUS = 0.38,
  STEP = 0.33;
const { min, max, abs, cos, sin, hypot } = Math;
const clamp = (n, a, b) => min(b, max(a, n));
export const eyeHeight = (p) => (p.vehicle >= 0 ? 1.63 : p.crouch ? 1.08 : 1.62);

// Índice de obstáculos estáticos para el paso de física y la predicción del cliente.
const cells = new Map(),
  cell = (v) => Math.floor(v / 12);
for (const b of solids) {
  for (let x = cell(b.x - b.w / 2 - 3); x <= cell(b.x + b.w / 2 + 3); x++) {
    for (let z = cell(b.z - b.d / 2 - 3); z <= cell(b.z + b.d / 2 + 3); z++) {
      const key = x * 1024 + z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(b);
    }
  }
}
const nearby = (x, z) => cells.get(cell(x) * 1024 + cell(z)) || [];
const overlaps = (x, z, w, d) => max(0, abs(x) - w) ** 2 + max(0, abs(z) - d) ** 2 < RADIUS * RADIUS;

function pushOut(p, cx, cz, w, d, c = 1, s = 0) {
  const x = (p.x - cx) * c - (p.z - cz) * s,
    z = (p.x - cx) * s + (p.z - cz) * c;
  let dx = x - clamp(x, -w, w),
    dz = z - clamp(z, -d, d);
  const dist = hypot(dx, dz);
  if (dist >= RADIUS) return;
  if (dist > 0.00001) {
    dx *= RADIUS / dist - 1;
    dz *= RADIUS / dist - 1;
  } else if (w - abs(x) < d - abs(z)) dx = (x < 0 ? -1 : 1) * (w + RADIUS) - x;
  else dz = (z < 0 ? -1 : 1) * (d + RADIUS) - z;
  p.x += dx * c + dz * s;
  p.z += dz * c - dx * s;
}

export function inBase(p, team, radius = BASE_RADIUS) {
  const b = bases[team];
  return !!b && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < radius * radius;
}

export function seatPlayer(p, v) {
  const x = p.seat === 0 ? -0.46 : 0.46;
  p.x = v.x + x * cos(v.yaw) + 0.1 * sin(v.yaw);
  p.z = v.z - x * sin(v.yaw) + 0.1 * cos(v.yaw);
  p.y = v.y;
  p.vy = 0;
  p.crouch = p.sprint = p.moving = false;
  p.ground = true;
  return p;
}

// A pie, y se refiere al piso bajo los pies. Al subir al jeep se refiere a su chasis.
export function stepPlayer(p, input, dt, vehicles = []) {
  if (p.hp <= 0 || dt <= 0) return p;
  p.yaw = input.yaw ?? p.yaw;
  p.pitch = input.pitch ?? p.pitch;
  p.ads = !!input.ads && p.seat !== 0;
  if (p.vehicle >= 0) {
    const v = vehicles.find((v) => v.id === p.vehicle);
    return v ? seatPlayer(p, v) : p;
  }
  p.crouch = !!input.crouch;
  if (!p.crouch) {
    for (const b of nearby(p.x, p.z)) {
      if (b.y > p.y + 1.22 && b.y < p.y + 1.81 && overlaps(p.x - b.x, p.z - b.z, b.w / 2, b.d / 2)) {
        p.crouch = true;
        break;
      }
    }
  }
  const f = input.f || 0,
    s = input.s || 0;
  const mag = hypot(f, s);
  p.moving = mag > 0.05;
  p.sprint = !!input.sprint && !p.ads && !p.crouch && !input.fire && f > 0.1;
  const speed = (p.crouch ? 2.15 : p.sprint ? 7.4 : p.ads ? 2.4 : 4.4) / max(1, mag);
  const dx = (-sin(p.yaw) * f + cos(p.yaw) * s) * speed;
  const dz = (-cos(p.yaw) * f - sin(p.yaw) * s) * speed;
  if (input.jump && p.ground && !p.crouch) {
    p.vy = 3.65;
    p.ground = false;
  }
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    amount = dt / n;
  const size = p.crouch ? 1.26 : 1.81;
  for (let i = 0; i < n; ++i) {
    p.x += dx * amount;
    p.z += dz * amount;
    const ledge = p.y + (p.ground ? STEP : 0.001);
    for (let pass = 0; pass < 2; pass++) {
      p.x = clamp(p.x, -bounds.x + RADIUS, bounds.x - RADIUS);
      p.z = clamp(p.z, -bounds.z + RADIUS, bounds.z - RADIUS);
      if (inBase(p, 1 - p.team)) {
        const b = bases[1 - p.team],
          bx = p.x - b.x,
          bz = p.z - b.z;
        const distance = hypot(bx, bz) || 1;
        p.x = b.x + ((bx || (!bz ? 1 : 0)) * BASE_RADIUS) / distance;
        p.z = b.z + (bz * BASE_RADIUS) / distance;
      }
      for (const b of nearby(p.x, p.z)) {
        if (b.y + b.h > ledge && b.y < p.y + size) pushOut(p, b.x, b.z, b.w / 2, b.d / 2);
      }
      for (const v of vehicles) {
        if (v.hp > 0 && abs(p.x - v.x) < 3 && abs(p.z - v.z) < 3 && p.y < v.y + 2.05 && p.y + size > v.y)
          pushOut(p, v.x, v.z, JEEP_W, JEEP_D, cos(v.yaw), sin(v.yaw));
      }
    }
    let floor = height(p.x, p.z),
      ceiling = Infinity;
    for (const b of nearby(p.x, p.z)) {
      if (!overlaps(p.x - b.x, p.z - b.z, b.w / 2, b.d / 2)) continue;
      if (b.y + b.h <= ledge) floor = max(floor, b.y + b.h);
      if (b.y >= p.y + size) ceiling = min(ceiling, b.y - size);
    }
    p.vy = (p.vy || 0) - 11.5 * amount;
    p.y += p.vy * amount;
    if (p.y > ceiling) {
      p.y = ceiling;
      p.vy = 0;
    }
    p.ground = p.y <= floor + (p.ground ? STEP : 0);
    if (p.ground) {
      p.y = floor;
      p.vy = 0;
    }
  }
  return p;
}

// Prueba de ejes separadores entre la huella girada del jeep y otra caja.
function boxOverlap(x, z, c, s, w, d, bc = 1, bs = 0) {
  const parallel = abs(c * bc + s * bs),
    cross = abs(c * bs - s * bc);
  return (
    abs(x * c - z * s) < JEEP_W + w * parallel + d * cross &&
    abs(x * s + z * c) < JEEP_D + w * cross + d * parallel &&
    abs(x * bc - z * bs) < w + JEEP_W * parallel + JEEP_D * cross &&
    abs(x * bs + z * bc) < d + JEEP_W * cross + JEEP_D * parallel
  );
}
export function clearVehicle(v, x, z, yaw, vehicles = []) {
  const c = cos(yaw),
    s = sin(yaw);
  if (
    abs(x) + abs(c) * JEEP_W + abs(s) * JEEP_D > bounds.x ||
    abs(z) + abs(c) * JEEP_D + abs(s) * JEEP_W > bounds.z ||
    inBase({ x, z }, 1 - v.team, BASE_RADIUS + 2.5)
  )
    return false;
  const y = height(x, z);
  for (const b of nearby(x, z)) {
    if (b.y + b.h > y + 0.21 && b.y < y + 2.05 && boxOverlap(x - b.x, z - b.z, c, s, b.w / 2, b.d / 2))
      return false;
  }
  for (const b of vehicles) {
    if (b.id === v.id || b.hp <= 0 || abs(x - b.x) > 5 || abs(z - b.z) > 5) continue;
    if (boxOverlap(x - b.x, z - b.z, c, s, JEEP_W, JEEP_D, cos(b.yaw), sin(b.yaw))) return false;
  }
  return true;
}

export function stepVehicle(v, input, dt, vehicles = []) {
  if (v.hp <= 0 || dt <= 0) return v;
  const f = clamp(input.f || 0, -1, 1),
    want = clamp(input.s || 0, -1, 1);
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    slice = dt / n;
  for (let i = 0; i < n; ++i) {
    // El volante gira hacia lo pedido de forma gradual y vuelve solo al centro.
    const steer = v.steer || 0,
      rate = (want && want * steer >= 0 ? 3.2 : 5.5) * slice;
    v.steer = abs(want - steer) <= rate ? want : steer + Math.sign(want - steer) * rate;
    const s = abs(v.speed);
    if (f && f * v.speed < 0) v.speed += f * slice * 14; // freno
    else if (f > 0) v.speed = min(25, v.speed + f * slice * (9 - 0.2 * s)); // el empuje cae con la velocidad
    else if (f < 0) v.speed = max(-7.5, v.speed + f * slice * 4.5);
    else v.speed = Math.sign(v.speed) * max(0, s - slice * (1.6 + 0.05 * s)); // freno motor y rodadura
    if (abs(v.speed) < 0.001) {
      v.speed = 0;
      break;
    }
    // Modelo de bicicleta: distancia entre ejes de 2.8 m y menos ángulo de volante a más velocidad.
    const angle = (v.steer * 0.6) / (1 + 0.06 * s + 0.006 * s * s);
    const turn = ((v.speed * Math.tan(angle)) / 2.8) * slice;
    if (turn && clearVehicle(v, v.x, v.z, v.yaw - turn, vehicles)) v.yaw -= turn;
    const x = v.x - sin(v.yaw) * v.speed * slice,
      z = v.z - cos(v.yaw) * v.speed * slice;
    if (!clearVehicle(v, x, z, v.yaw, vehicles)) {
      v.speed = 0;
      break;
    }
    v.x = x;
    v.z = z;
    v.y = height(x, z);
  }
  return v;
}

// ---------- Granadas ----------
export const GRENADE = { fuse: 3, radius: 8.5, damage: 125, carVsRadius: 6, carDamage: 230, max: 2, speed: 15.5 };
// Rebota en el terreno y en las cajas del mapa, con fricción. y es el centro de la granada.
export function stepGrenade(g, dt) {
  const R = 0.05,
    n = max(1, Math.ceil(dt / (DT / 2))),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    g.vy -= 9.8 * h;
    const ox = g.x,
      oy = g.y,
      oz = g.z;
    g.x += g.vx * h;
    g.y += g.vy * h;
    g.z += g.vz * h;
    for (const b of nearby(g.x, g.z)) {
      if (abs(g.x - b.x) > b.w / 2 + R || abs(g.z - b.z) > b.d / 2 + R || g.y < b.y - R || g.y > b.y + b.h + R) continue;
      g.bounced = (g.bounced || 0) + 1;
      if (oy >= b.y + b.h + R - 1e-6) {
        g.y = b.y + b.h + R;
        g.vy = abs(g.vy) * 0.3;
        g.vx *= 0.65;
        g.vz *= 0.65;
      } else if (abs(ox - b.x) >= b.w / 2 + R - 1e-6) {
        g.x = ox;
        g.vx = -g.vx * 0.35;
        g.vz *= 0.8;
      } else {
        g.z = oz;
        g.vz = -g.vz * 0.35;
        g.vx *= 0.8;
      }
    }
    const floor = height(g.x, g.z) + R;
    if (g.y < floor) {
      const k = 0.4,
        nx = height(g.x - k, g.z) - height(g.x + k, g.z),
        ny = 2 * k,
        nz = height(g.x, g.z - k) - height(g.x, g.z + k),
        l = hypot(nx, ny, nz);
      const ux = nx / l,
        uy = ny / l,
        uz = nz / l,
        dot = g.vx * ux + g.vy * uy + g.vz * uz;
      if (dot < 0) {
        if (dot < -1.5) g.bounced = (g.bounced || 0) + 1;
        // Rebote con poca energía y fricción en la tangente.
        g.vx = (g.vx - (1 + 0.3) * dot * ux) * 0.7;
        g.vy = g.vy - (1 + 0.3) * dot * uy;
        g.vz = (g.vz - (1 + 0.3) * dot * uz) * 0.7;
        if (abs(g.vy) < 0.6) g.vy = 0;
      }
      g.y = floor;
    }
    g.x = clamp(g.x, -bounds.x + 1, bounds.x - 1);
    g.z = clamp(g.z, -bounds.z + 1, bounds.z - 1);
  }
  return g;
}
