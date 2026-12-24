import {solids,objects,height,ground,desert,roofOf,chimneyOf,chimneyCapOf,MILL} from './map.js';
import {bultos,rayBulto,normalBulto,last} from './bultos.js';
import {stoneVertices} from './stone.js';
import {hillAt} from './cerros.js';
const {abs,min,max,cos,sin}=Math;
export function rayBox(x, y, z, dx, dy, dz, w, h, d, drop = 0) {
  let lo = 0,
    hi = Infinity;
  if (abs(dx) < 1e-9) {
    if (abs(x) > w) return Infinity;
  } else {
    const u = (-w - x) / dx,
      v = (w - x) / dx;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  if (abs(dz) < 1e-9) {
    if (abs(z) > d) return Infinity;
  } else {
    const u = (-d - z) / dz,
      v = (d - z) / dz;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  // Al cruzar la huella horizontal resolver y(t) = y + dy*t - drop*t².
  if (drop) {
    const entry = y + lo * (dy - drop * lo);
    if (entry >= 0 && entry <= h) return lo;
    const disc = dy * dy + 4 * drop * (y - (entry > h ? h : 0));
    if (disc < 0) return Infinity;
    const t = (dy + (entry > h ? 1 : -1) * Math.sqrt(disc)) / (2 * drop);
    return t >= lo && t <= hi ? t : Infinity;
  }
  if (abs(dy) < 1e-9) {
    if (y < 0 || y > h) return Infinity;
  } else {
    const u = -y / dy,
      v = (h - y) / dy;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
  }
  return lo <= hi ? lo : Infinity;
}

// Prisma a dos aguas: intersección de caja horizontal, piso y dos planos inclinados.
function rayGable(u, v, w, dx, dy, dz, hw, hd, R, drop = 0) {
  let lo = 0,
    hi = Infinity;
  if (abs(dx) < 1e-9) {
    if (abs(u) > hw) return Infinity;
  } else {
    const a = (-hw - u) / dx,
      b = (hw - u) / dx;
    lo = max(lo, min(a, b));
    hi = min(hi, max(a, b));
    if (lo > hi) return Infinity;
  }
  if (abs(dz) < 1e-9) {
    if (abs(w) > hd) return Infinity;
  } else {
    const a = (-hd - w) / dz,
      b = (hd - w) / dz;
    lo = max(lo, min(a, b));
    hi = min(hi, max(a, b));
    if (lo > hi) return Infinity;
  }
  const slope = R / hd;
  if (drop) {
    const inside = (t) => {
      const y = v + t * (dy - drop * t),
        z = w + t * dz;
      return y >= 0 && y + slope * abs(z) <= R;
    };
    if (inside(lo)) return lo;
    let best = Infinity;
    for (const sgn of [-1, 1]) {
      // y(t) + sgn*slope*z(t) = R -> -drop*t² + (dy + sgn*slope*dz)*t + (v + sgn*slope*w - R) = 0
      const A = -drop,
        B = dy + sgn * slope * dz,
        C = v + sgn * slope * w - R,
        disc = B * B - 4 * A * C;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      for (const t of [(-B + sq) / (2 * A), (-B - sq) / (2 * A)]) {
        if (t >= lo && t <= hi && t < best) {
          const y = v + t * (dy - drop * t),
            z = w + t * dz;
          if (y >= -1e-4 && sgn * z >= -1e-4 && abs(z) <= hd + 1e-4) best = t;
        }
      }
    }
    const disc0 = dy * dy + 4 * drop * v;
    if (disc0 >= 0) {
      for (const t of [(dy + Math.sqrt(disc0)) / (2 * drop), (dy - Math.sqrt(disc0)) / (2 * drop)]) {
        if (t >= lo && t <= hi && t < best && abs(w + t * dz) <= hd + 1e-4) best = t;
      }
    }
    return best;
  }
  for (const [nY, nZ, lim] of [[-1, 0, 0], [1, slope, R], [1, -slope, R]]) {
    const den = nY * dy + nZ * dz,
      num = lim - (nY * v + nZ * w);
    if (abs(den) < 1e-9) {
      if (num < 0) return Infinity;
    } else {
      const t = num / den;
      if (den > 0) hi = min(hi, t);
      else lo = max(lo, t);
      if (lo > hi) return Infinity;
    }
  }
  return lo <= hi ? lo : Infinity;
}
// Techo a dos aguas sin relleno: las dos caras inclinadas, que se tocan de arriba y de abajo.
function raySheet(u, v, w, dx, dy, dz, hw, hd, R) {
  const slope = R / hd;
  let best = Infinity;
  for (const s of [-1, 1]) {
    const den = dy + s * slope * dz;
    if (abs(den) < 1e-9) continue;
    const t = (R - v - s * slope * w) / den;
    if (t < 0 || t >= best || abs(u + dx * t) > hw) continue;
    const q = s * (w + dz * t);
    if (q >= 0 && q <= hd) (best = t), (part = s);
  }
  return best;
}
// ---------- Formas de colisión que copian lo que se dibuja en world.js ----------
// Cada sólido del mapa se arma con cajas, techos a dos aguas, varillas (cilindros o conos
// en cualquier dirección) y rocas de caras reales. Así una bala pega donde se ve algo y la
// marca queda apoyada en la superficie, con su orientación.

// Último impacto de obstacleDistance: forma tocada (null si fue el terreno), parte y punto.
export const lastHit = { shape: null, part: 0, t: Infinity };
let part = 0;

// Rocas: los mismos triángulos que la instancia dibujada (escala, giro y altura).
function stoneFrame(o) {
  const yaw = o.phase * 0.93 - 0.46;
  return { a: cos(yaw), b: sin(yaw), sx: 0.53 * o.w, sz: 0.55 * o.d };
}
function stone(o, x, y, z, dx, dy, dz, drop, lo) {
  const { a, b, sx, sz } = stoneFrame(o);
  const u = (a * x - b * z) / sx,
    v = y / o.h - 0.27,
    w = (b * x + a * z) / sz;
  const du = (a * dx - b * dz) / sx,
    dv = (dy - 2 * lo * drop) / o.h,
    dw = (b * dx + a * dz) / sz;
  let best = Infinity;
  const p = stoneVertices;
  for (let i = 0; i < p.length; i += 9) {
    const ex = p[i + 3] - p[i],
      ey = p[i + 4] - p[i + 1],
      ez = p[i + 5] - p[i + 2],
      fx = p[i + 6] - p[i],
      fy = p[i + 7] - p[i + 1],
      fz = p[i + 8] - p[i + 2];
    const px = dv * fz - dw * fy,
      py = dw * fx - du * fz,
      pz = du * fy - dv * fx,
      det = ex * px + ey * py + ez * pz;
    if (abs(det) < 1e-10) continue;
    const sx2 = u - p[i],
      sy = v + (drop * lo * lo) / o.h - p[i + 1],
      sz2 = w - p[i + 2],
      r = (sx2 * px + sy * py + sz2 * pz) / det;
    if (r < 0 || r > 1) continue;
    const qx = sy * ez - sz2 * ey,
      qy = sz2 * ex - sx2 * ez,
      qz = sx2 * ey - sy * ex,
      t = (du * qx + dv * qy + dw * qz) / det;
    if (t < 0 || r + t > 1) continue;
    const dist = (fx * qx + fy * qy + fz * qz) / det;
    if (dist >= 0 && dist < best) {
      best = dist;
      part = i;
    }
  }
  return best;
}
// Altura de la superficie de la roca en (x, z), o null si ahí no hay roca.
export function rockTop(o, x, z) {
  const top = o.y + o.h * 1.1 + 0.5,
    t = stone(o, x - o.x, top - o.y, z - o.z, 0, -1, 0, 0, 0);
  return t < Infinity ? top - t : null;
}
// Normal hacia afuera del triángulo i de la roca, en el mundo.
function stoneNormal(o, i) {
  const p = stoneVertices,
    { a, b, sx, sz } = stoneFrame(o);
  const ex = p[i + 3] - p[i],
    ey = p[i + 4] - p[i + 1],
    ez = p[i + 5] - p[i + 2],
    fx = p[i + 6] - p[i],
    fy = p[i + 7] - p[i + 1],
    fz = p[i + 8] - p[i + 2];
  // Normal local (en el sentido de la cara) y luego inversa transpuesta de la escala.
  let nx = (ey * fz - ez * fy) / sx,
    ny = (ez * fx - ex * fz) / o.h,
    nz = (ex * fy - ey * fx) / sz;
  // Afuera: lejos del centro de la roca.
  const cx = p[i] + p[i + 3] + p[i + 6],
    cy = p[i + 1] + p[i + 4] + p[i + 7],
    cz = p[i + 2] + p[i + 5] + p[i + 8];
  if (nx * cx * sx + ny * cy * o.h + nz * cz * sz < 0) (nx = -nx), (ny = -ny), (nz = -nz);
  const X = a * nx + b * nz,
    Z = -b * nx + a * nz,
    l = Math.hypot(X, ny, Z) || 1;
  return [X / l, ny / l, Z / l];
}

// Varilla: cilindro o cono truncado de A a B, radio r0 en A y r1 en B, con tapas.
function rod(of, A, B, r0, r1, caps = true) {
  const ax = B[0] - A[0],
    ay = B[1] - A[1],
    az = B[2] - A[2],
    L = Math.hypot(ax, ay, az),
    e = [ax / L, ay / L, az / L];
  const ref = abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let u = [e[1] * ref[2] - e[2] * ref[1], e[2] * ref[0] - e[0] * ref[2], e[0] * ref[1] - e[1] * ref[0]];
  const ul = Math.hypot(...u);
  u = u.map((c) => c / ul);
  const v = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  const R = max(r0, r1);
  return {
    kind: 'rod',
    of,
    A,
    e,
    u,
    v,
    L,
    r0,
    k: (r1 - r0) / L,
    caps,
    // Caja de descarte.
    x: (A[0] + B[0]) / 2,
    z: (A[2] + B[2]) / 2,
    y: min(A[1], B[1]) - R,
    w: abs(ax) + 2 * R,
    d: abs(az) + 2 * R,
    h: abs(ay) + 2 * R,
  };
}
const dot3 = (a, b, c, e) => a * e[0] + b * e[1] + c * e[2];
// Rayo recto (o, d sin normalizar) contra la varilla; devuelve el parámetro t.
function rayRod(r, ox, oy, oz, dx, dy, dz) {
  const px = ox - r.A[0],
    py = oy - r.A[1],
    pz = oz - r.A[2];
  const s0 = dot3(px, py, pz, r.e),
    ds = dot3(dx, dy, dz, r.e),
    p1 = dot3(px, py, pz, r.u),
    q1 = dot3(dx, dy, dz, r.u),
    p2 = dot3(px, py, pz, r.v),
    q2 = dot3(dx, dy, dz, r.v);
  const R0 = r.r0 + r.k * s0,
    kd = r.k * ds;
  let best = Infinity,
    which = 0;
  const A = q1 * q1 + q2 * q2 - kd * kd,
    B = p1 * q1 + p2 * q2 - kd * R0,
    C = p1 * p1 + p2 * p2 - R0 * R0;
  if (s0 >= 0 && s0 <= r.L && C <= 0 && R0 >= 0) return (part = 0), 0;
  if (abs(A) > 1e-12) {
    const disc = B * B - A * C;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-B - sq) / A, (-B + sq) / A]) {
        if (t < 0 || t >= best) continue;
        const s = s0 + ds * t;
        if (s < 0 || s > r.L || R0 + kd * t < 0) continue;
        best = t;
        which = 0;
      }
    }
  }
  if (r.caps && abs(ds) > 1e-12) {
    for (const [s, end] of [
      [0, 1],
      [r.L, 2],
    ]) {
      const t = (s - s0) / ds;
      if (t < 0 || t >= best) continue;
      const a = p1 + q1 * t,
        b = p2 + q2 * t,
        rad = r.r0 + r.k * s;
      if (a * a + b * b <= rad * rad) {
        best = t;
        which = end;
      }
    }
  }
  if (best < Infinity) part = which;
  return best;
}
function rodNormal(r, x, y, z, which) {
  if (which === 1) return r.e.map((c) => -c);
  if (which === 2) return r.e.slice();
  const px = x - r.A[0],
    py = y - r.A[1],
    pz = z - r.A[2],
    s = dot3(px, py, pz, r.e);
  let nx = px - r.e[0] * s,
    ny = py - r.e[1] * s,
    nz = pz - r.e[2] * s;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx = nx / l - r.k * r.e[0];
  ny = ny / l - r.k * r.e[1];
  nz = nz / l - r.k * r.e[2];
  const m = Math.hypot(nx, ny, nz) || 1;
  return [nx / m, ny / m, nz / m];
}
const vertical = (of, x, y, z, h, r0, r1, caps = true) => rod(of, [x, y, z], [x, y + h, z], r0, r1, caps);
const box = (of, x, y, z, w, h, d) => ({ kind: 'box', of, x, y, z, w, h, d });

// Antena de radio de Antena (C): base maciza, celosía de caños, mástil central y platos.
function radioShapes(b) {
  const { x, y, z, w, d, h } = b,
    H = y + h,
    list = [box(b, x, y, z, w, 3.7, d)];
  for (let j = 0; j < 8; j++) {
    const p = y + (j * h) / 8,
      q = p + h / 8,
      f = (s, r) => [x + s * (1.94 - j * 0.187), p, z + r * (1.94 - j * 0.187)],
      g = (s, r) => [x + s * (1.94 - (j + 1) * 0.187), q, z + r * (1.94 - (j + 1) * 0.187)];
    for (const s of [-1, 1])
      for (const r of [-1, 1]) {
        list.push(rod(b, f(s, r), g(s, r), 0.104, 0.104, false));
        list.push(rod(b, f(s, r), g(s, -r), 0.058, 0.058, false), rod(b, f(s, r), g(-s, r), 0.058, 0.058, false));
        if (s === 1) list.push(rod(b, g(s, r), g(-s, r), 0.089, 0.089, false));
        if (r === 1) list.push(rod(b, g(s, r), g(s, -r), 0.089, 0.089, false));
      }
  }
  for (const s of [-1, 1]) {
    const Y = H - 9 + s * 3;
    list.push(rod(b, [x, Y, z], [x + 2.3 * s, Y + 0.48, z], 0.23, 1.28));
    list.push(rod(b, [x, Y, z], [x + 3.1 * s, Y + 0.73, z], 0.11, 0.11, false));
  }
  list.push(vertical(b, x, y, z, h + 2.5, 0.127, 0.127), box(b, x, H + 2.32, z, 0.41, 0.53, 0.41));
  return list;
}

const shapes = [];
export const shapesOf = new Map();
const houses = new Map();
// Caja que envuelve a un grupo de formas: si el rayo no la toca, no se prueba ninguna.
function group(of, list) {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const s of list) {
    x0 = min(x0, s.x - s.w / 2);
    x1 = max(x1, s.x + s.w / 2);
    y0 = min(y0, s.y);
    y1 = max(y1, s.y + s.h);
    z0 = min(z0, s.z - s.d / 2);
    z1 = max(z1, s.z + s.d / 2);
  }
  return { kind: 'group', of, list, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: y0, h: y1 - y0, w: x1 - x0, d: z1 - z0 };
}
// Los cajones con los que chocan los pies y las ruedas no frenan balas cuando lo que se ve es otra
// cosa (un helicóptero caído, una cama): para eso está la forma del propio objeto.
const decor = bultos();
for (const b of solids) {
  if (b.kind === 'fence') continue; // entre los hilos pasan la vista y las balas
  const { kind, w, h, d, x, y, z } = b,
    H = y + h,
    list = [];
  if (kind === 'tower') {
    list.push(
      { ...b, of: b, kind: 'box', y: H - 2.27, h: 1.06 },
      { ...b, of: b, kind: 'box', y: H, h: 0.17, w: w + 0.92, d: d + 0.92 },
      { ...b, of: b, kind: 'box', w: 0.29 * w, d: 0.29 * d, h: h - 2.27 },
    );
    for (const a of [-1, 1]) for (const c of [-1, 1]) {
      const X = x + a * w * 0.45,
        Z = z + c * d * 0.45,
        level = H - 2.27;
      list.push(box(b, X, y, Z, 0.22, h, 0.22), rod(b, [X, y, Z], [X, level, 2 * z - Z], 0.104, 0.104, false), rod(b, [X, y, Z], [2 * x - X, level, Z], 0.104, 0.104, false));
    }
  } else if (['wall', 'concrete', 'bags'].includes(kind)) {
    const n = Math.ceil(max(w, d) / (kind === 'bags' ? 3.42 : 4.4)),
      span = max(w, d) / n;
    for (let j = 0; j < n; j++) {
      const shift = span * (j + 0.5 - n / 2),
        X = x + (w > d ? shift : 0),
        Z = z + (d > w ? shift : 0);
      const top = h + 0.14 * (height(X, Z) - height(x, z));
      // Barrera vial: pie ancho y lomo angosto, como se dibuja.
      if (kind === 'concrete')
        for (const [from, to, thick] of [[0, 0.2, 0.88], [0.2, 0.36, 0.66], [0.36, 0.52, 0.46], [0.52, 1, 0.3]]) list.push(box(b, X, y + from * top, Z, w > d ? span : thick, (to - from) * top, d > w ? span : thick));
      else list.push(box(b, X, y, Z, w > d ? span : w, top, d > w ? span : d));
    }
  } else if (b.cone) {
    const { x: X, z: Z, a, y: F, h: tall } = b.cone,
      at = (Y) => {
        const r = MILL.foot + ((MILL.neck - MILL.foot) * (Y - F)) / tall - MILL.wall / 2;
        return [X + r * Math.cos(a), Y, Z + r * Math.sin(a)];
      };
    list.push(rod(b, at(y), at(H), 0.225, 0.225));
  } else if (kind === 'tree') {
    // Solo el tronco frena: la copa son hojas y las balas pasan entre ellas.
    // La palmera es tronco casi hasta la punta; los demás se abren en ramas a poco más de la mitad.
    list.push(desert ? vertical(b, x, y - 0.2, z, h * 0.9, 0.56 * w, 0.42 * w, false) : vertical(b, x, y - 0.2, z, h * 0.59, 0.57 * w, 0.31 * w, false));
  } else if (kind === 'rock') {
    list.push({ kind: 'rock', of: b, x, y, z, w: w * 1.64, h, d: d * 1.64 });
  } else if (kind === 'radio') {
    list.push(...radioShapes(b));
  } else if (kind === 'mast') {
    list.push(
      vertical(b, x, y, z, h + 2.5, 0.127, 0.127),
      box(b, x, H + 2.32, z, 0.41, 0.53, 0.41),
      box(b, x, H - 1.13, z, 0.37, 1.26, 0.37),
    );
  } else if (kind === 'pole') {
    list.push(vertical(b, x, y, z, h, 0.19, 0.115), box(b, x, H - 0.54, z, 0.16, 0.18, 2.08));
    for (const s of [-1, 1]) list.push(box(b, x, H - 0.37, z + s * 0.83, 0.19, 0.34, 0.18));
  } else if (kind === 'hay') {
    // Fardo redondo acostado: cilindro a lo largo de x.
    list.push(rod(b, [x - w / 2, H - w / 2, z], [x + w / 2, H - w / 2, z], w / 2, w / 2));
  } else if (kind === 'silo') {
    list.push(vertical(b, x, y, z, h, w / 2, w / 2));
  } else if (kind === 'mill') {
    list.push(vertical(b, x, y, z, h, 3.43, 2.9), vertical(b, x, H - 0.82, z, 0.39, 3.12, 3.12));
  } else list.push({ ...b, of: b, kind: 'box' });
  // Techos, chimeneas y cornisas.
  const rf = roofOf(b);
  if (rf?.type === 'gable') {
    // Macizo hasta el tímpano; lo que vuela más allá de la pared es solo la chapa o las tejas.
    list.push({ kind: 'gable', of: b, x: rf.x, y: rf.base, z: rf.z, w, d: rf.hd * 2, h: rf.top - rf.base });
    list.push({ kind: 'sheet', of: b, x: rf.x, y: rf.base, z: rf.z, w: rf.hw * 2, d: rf.hd * 2, h: rf.top - rf.base });
    const ch = chimneyOf(b);
    if (ch) list.push(box(b, ch.x, ch.y, ch.z, ch.w, ch.h, ch.d));
    const cap = chimneyCapOf(b);
    if (cap) list.push(box(b, cap.x, cap.y, cap.z, cap.w, cap.h, cap.d));
  } else if (rf?.type === 'cone') {
    if (kind === 'steeple') list.push(box(b, x, H, z, w + 0.47, 0.35, d + 0.47), box(b, x, H - 4.2, z, w + 0.27, 0.36, d + 0.27));
    list.push(vertical(b, rf.x, rf.base, rf.z, rf.top - rf.base, rf.r, rf.rTop));
  }
  shapesOf.set(b, list);
  if (decor.hollow.has(b)) continue;
  // Las piezas sueltas (antena) se agrupan detrás de una caja que las contiene.
  if (b.house) {
    // Paredes, escalones y muebles de una misma construcción van juntos.
    if (!houses.has(b.house)) houses.set(b.house, []);
    houses.get(b.house).push(...list);
  } else shapes.push(...(list.length > 12 ? [group(b, list)] : list));
}
for (const b of decor.list) {
  if (b.house && houses.has(b.house)) houses.get(b.house).push(b);
  else shapes.push(b);
}
// Vigas del techo a la vista: se ven macizas, así que también frenan.
for (const o of objects) {
  const list = (o.parts || []).filter((q) => q.beam).map((q) => box({ kind: 'housecover' }, q.x, q.y, q.z, q.w, q.h, q.d));
  if (list.length) shapes.push(group(null, list));
}
for (const list of houses.values()) shapes.push(...(list.length > 3 ? [group(null, list)] : list));

// Distancia del rayo a una forma (Infinity si no la toca). Deja la parte tocada en `part`.
let thin = true; // las puertas cerradas y las lonas dejan pasar la bala
function castShape(b, x, y, z, dx, dy, dz, range, drop) {
  const u = x - b.x,
    v = y - b.y,
    w = z - b.z;
  if (abs(u) > range + b.w || abs(w) > range + b.d) return Infinity;
  if (b.kind === 'gable') return rayGable(u, v, w, dx, dy, dz, b.w * 0.5, b.d * 0.5, b.h, drop);
  // Descarte rápido con la caja que envuelve la forma.
  const t = rayBox(u, v, w, dx, dy, dz, b.w * 0.5, b.h, b.d * 0.5, drop);
  if (t >= range) return Infinity;
  if (b.kind === 'box') return t;
  if (b.kind === 'rock') return stone(b.of, x - b.of.x, y - b.of.y, z - b.of.z, dx, dy, dz, drop, t);
  if (b.kind === 'rod') {
    // La caída de la bala se aproxima con la tangente de la trayectoria cerca de la varilla.
    const t0 = drop ? max(0, (b.x - x) * dx + (b.y + b.h / 2 - y) * dy + (b.z - z) * dz) : 0;
    return rayRod(b, x, y + drop * t0 * t0, z, dx, dy - 2 * drop * t0, dz);
  }
  if (b.kind === 'sheet') {
    const t0 = drop ? max(0, -(u * dx + (v - b.h / 2) * dy + w * dz)) : 0;
    return raySheet(u, v + drop * t0 * t0, w, dx, dy - 2 * drop * t0, dz, b.w * 0.5, b.d * 0.5, b.h);
  }
  if (b.kind === 'bulto') {
    const t0 = drop ? max(0, (b.x - x) * dx + (b.y + b.h / 2 - y) * dy + (b.z - z) * dz) : 0,
      hit = rayBulto(b, x, y + drop * t0 * t0, z, dx, dy - 2 * drop * t0, dz, drop ? 0 : t, range);
    part = last.at;
    return hit;
  }
  if (b.kind === 'group') {
    let best = Infinity,
      bestPart = 0,
      hit = null;
    for (const s of b.list) {
      // Lo aplastado, la puerta abierta y la lona tampoco frenan cuando son parte de una construcción.
      if (s.of?.fallen || (thin && (s.of?.kind === 'door' || s.of?.kind === 'lona'))) continue;
      const t = castShape(s, x, y, z, dx, dy, dz, min(range, best), drop);
      if (t < best) (best = t), (bestPart = part), (hit = s);
    }
    part = bestPart;
    b.hit = hit;
    return best;
  }
  return t;
}

// Sectores de 32 m: el rayo solo prueba las formas de los sectores que cruza.
const SECT = 32,
  sectors = new Map(),
  seen = new Uint32Array(shapes.length),
  route = [];
let round = 0;
shapes.forEach((b, n) => {
  b.n = n;
  for (let i = Math.floor((b.x - b.w / 2 - 0.2) / SECT); i <= Math.floor((b.x + b.w / 2 + 0.2) / SECT); i++)
    for (let j = Math.floor((b.z - b.d / 2 - 0.2) / SECT); j <= Math.floor((b.z + b.d / 2 + 0.2) / SECT); j++) {
      const k = i * 4096 + j;
      if (!sectors.has(k)) sectors.set(k, []);
      sectors.get(k).push(b);
    }
});
function along(x, z, dx, dz, range) {
  route.length = 0;
  round++;
  let i = Math.floor(x / SECT),
    j = Math.floor(z / SECT);
  const si = Math.sign(dx),
    sj = Math.sign(dz),
    ti = si ? SECT / abs(dx) : Infinity,
    tj = sj ? SECT / abs(dz) : Infinity;
  let a = si ? ((i + (si > 0 ? 1 : 0)) * SECT - x) / dx : Infinity,
    b = sj ? ((j + (sj > 0 ? 1 : 0)) * SECT - z) / dz : Infinity;
  for (let k = 0; k < 90; k++) {
    for (const s of sectors.get(i * 4096 + j) || []) if (seen[s.n] !== round) (seen[s.n] = round), route.push(s);
    if (min(a, b) > range) break;
    if (a < b) (i += si), (a += ti);
    else (j += sj), (b += tj);
  }
  return route;
}
// Del borde del campo para afuera: pasos más largos, porque los cerros son grandes.
function beyond(x, y, z, dx, dy, dz, range, drop, from) {
  let prev = from;
  for (let t = from; t < range; ) {
    t = min(range, t + 2);
    const px = x + dx * t,
      pz = z + dz * t;
    if (abs(px) <= ground.x && abs(pz) <= ground.z) { prev = t; continue; } // vuelve a entrar
    if (hillAt(px, pz) >= y + t * (dy - drop * t)) {
      let a = prev, b = t;
      for (let j = 0; j < 9; j++) {
        const mid = (a + b) / 2;
        if (hillAt(x + dx * mid, z + dz * mid) >= y + mid * (dy - drop * mid)) b = mid;
        else a = mid;
      }
      lastHit.shape = null;
      return b;
    }
    prev = t;
  }
  return range;
}
// Las puertas cerradas tapan la vista pero no paran balas: solo cuentan con doors = true.
export function obstacleDistance(x, y, z, dx, dy, dz, range, drop = 0, doors = false) {
  lastHit.shape = null;
  thin = !doors;
  for (const b of along(x, z, dx, dz, range)) {
    if (b.of?.fallen || (!doors && (b.of?.kind === 'door' || b.of?.kind === 'lona'))) continue;
    const t = castShape(b, x, y, z, dx, dy, dz, range, drop);
    if (t < range) {
      range = t;
      lastHit.shape = b.kind === 'group' ? b.hit : b;
      lastHit.part = part;
    }
  }
  lastHit.t = range;
  let prev = 0;
  for (let t = 0.1; t <= range; t += 0.5) {
    // Afuera del campo pega en los cerros que lo rodean, donde se los ve.
    if (abs(x + dx * t) > ground.x || abs(z + dz * t) > ground.z) return (lastHit.t = beyond(x, y, z, dx, dy, dz, range, drop, prev));
    if (height(x + dx * t, z + dz * t) >= y + t * (dy - drop * t)) {
      for (let j = 0; j < 10; j++) {
        const mid = (t + prev) * 0.5;
        if (height(x + dx * mid, z + dz * mid) >= y + mid * (dy - drop * mid)) t = mid;
        else prev = mid;
      }
      lastHit.shape = null;
      return (lastHit.t = t);
    }
    prev = t;
  }
  return range;
}

// Normal hacia afuera de una forma en el punto (x, y, z) que tocó un rayo de dirección d.
export function shapeNormal(s, p, x, y, z, dx, dy, dz) {
  let n;
  if (s.kind === 'rock') n = stoneNormal(s.of, p);
  else if (s.kind === 'bulto') n = normalBulto(s, p);
  else if (s.kind === 'sheet') {
    const slope = (2 * s.h) / s.d,
      k = Math.hypot(1, slope);
    n = [0, 1 / k, (p * slope) / k];
  }
  else if (s.kind === 'rod') n = rodNormal(s, x, y, z, p);
  else if (s.kind === 'gable') {
    const u = x - s.x,
      v = y - s.y,
      w = z - s.z,
      hw = s.w / 2,
      hd = s.d / 2,
      slope = s.h / hd,
      k = Math.hypot(1, slope);
    const roof = (s.h - v - slope * abs(w)) / k;
    const faces = [
      [v, [0, -1, 0]],
      [hw - abs(u), [Math.sign(u) || 1, 0, 0]],
      [roof, [0, 1 / k, ((Math.sign(w) || 1) * slope) / k]],
    ].sort((a, b) => abs(a[0]) - abs(b[0]));
    n = faces[0][1];
  } else {
    const u = x - s.x,
      w = z - s.z;
    const faces = [
      [s.w / 2 - abs(u), [Math.sign(u) || 1, 0, 0]],
      [s.d / 2 - abs(w), [0, 0, Math.sign(w) || 1]],
      [s.y + s.h - y, [0, 1, 0]],
      [y - s.y, [0, -1, 0]],
    ].sort((a, b) => abs(a[0]) - abs(b[0]));
    n = faces[0][1];
  }
  // Siempre de cara al disparo.
  if (n[0] * dx + n[1] * dy + n[2] * dz > 0) n = n.map((c) => -c);
  return n;
}

// Qué pegó una bala que termina en (px, py, pz) viniendo en la dirección d: vuelve a tirar un
// tramo corto contra las formas para tener el punto exacto sobre la superficie y su normal.
export function surfaceAt(px, py, pz, dx, dy, dz) {
  const back = 0.6,
    ox = px - dx * back,
    oy = py - dy * back,
    oz = pz - dz * back;
  // Solo vale una cara pegada al final del tiro: más allá ya sería algo tapado por el suelo.
  let best = back + 0.15,
    hit = null,
    which = 0;
  thin = true;
  for (const b of shapes) {
    if (b.of?.fallen || b.of?.kind === 'door' || b.of?.kind === 'lona') continue;
    if (abs(px - b.x) > b.w / 2 + 1.5 || abs(pz - b.z) > b.d / 2 + 1.5) continue;
    const t = castShape(b, ox, oy, oz, dx, dy, dz, best, 0);
    if (t < best) {
      best = t;
      hit = b.kind === 'group' ? b.hit : b;
      which = part;
    }
  }
  if (!hit) return null;
  const x = ox + dx * best,
    y = oy + dy * best,
    z = oz + dz * best;
  return { x, y, z, n: shapeNormal(hit, which, x, y, z, dx, dy, dz), of: hit.of, shape: hit.kind };
}

// Primer choque de un tramo (de o a p) contra las formas de un sólido: punto, fracción y normal.
export function segmentHit(b, ox, oy, oz, x, y, z) {
  const dx = x - ox,
    dy = y - oy,
    dz = z - oz,
    L = Math.hypot(dx, dy, dz);
  if (L < 1e-9) return null;
  let best = L,
    hit = null,
    which = 0;
  for (const s of shapesOf.get(b) || []) {
    const t = castShape(s, ox, oy, oz, dx / L, dy / L, dz / L, best, 0);
    if (t < best) (best = t), (hit = s), (which = part);
  }
  if (!hit) return null;
  const px = ox + (dx / L) * best,
    py = oy + (dy / L) * best,
    pz = oz + (dz / L) * best;
  return { f: best / L, x: px, y: py, z: pz, n: shapeNormal(hit, which, px, py, pz, dx, dy, dz) };
}
