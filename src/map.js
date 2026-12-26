import { scenery } from './entorno.js';
import * as istmo from './liberation/terreno.js';
import { poblar } from './liberation/costa.js';
import { ciudad, MEDIA, PLAZA, CALLES, G as CALLE, calzada, pavimento, loma } from './ciudad.js';
import { flota } from './liberation/lotes.js';
// Shared, deterministic landscape. Coordinates and dimensions are in metres.
// Qué mapa se arma: en la página lo elige el jugador (o el servidor al entrar) y queda guardado;
// en Node, con --mapa=quebrada o la variable C17_MAPA. Cambiar de mapa recarga la página.
export const MAPS = {
  valle: {
    title: 'VALLE NORTE', note: 'Campo abierto, aldea y molino',
    points: [{ x: -135, z: 45, name: 'Molino' }, { x: 0, z: -30, name: 'Aldea' }, { x: 135, z: 45, name: 'Antena' }],
    labels: ['EL MOLINO', 'LA ALDEA', 'LA ANTENA'], base: 355,
  },
  quebrada: {
    title: 'QUEBRADA ROJA', note: 'Pueblo de adobe, callejones y terrazas',
    points: [{ x: -78, z: 37, name: 'Aljibe' }, { x: 0, z: 0, name: 'Mercado' }, { x: 78, z: -37, name: 'Fortín' }],
    labels: ['EL ALJIBE', 'EL MERCADO', 'EL FORTÍN'], base: 300,
  },
  istmo: {
    title: 'EL ISTMO', note: 'Liberation · 2 × 2 km de costa, ciudad y bosque', size: '2048 × 2048 m',
    points: istmo.sectors.filter((s) => s.team === undefined).map((s) => ({ x: s.x, z: s.z, name: s.name, r: Math.round(s.r * 0.55) })),
    labels: istmo.sectors.filter((s) => s.team === undefined).map((s) => s.name.toUpperCase()), base: 800,
  },
  // aPie: no hay vehículos.
  ceniza: {
    title: 'CIUDAD CENIZA', note: 'A pie · calles, casas y escombros', size: '226 × 142 m', aPie: true,
    points: [{ x: -55, z: 16.4, name: 'Estación', r: 11 }, { x: 0, z: 0, name: 'Plaza', r: 12 }, { x: 55, z: -16.4, name: 'Mercado', r: 11 }],
    labels: ['LA ESTACIÓN', 'LA PLAZA', 'EL MERCADO'], base: 101,
  },
};
function pickMap() {
  try {
    if (globalThis.process?.versions?.node) {
      const arg = process.argv.find((a) => a.startsWith('--mapa='))?.slice(7) ?? process.env.C17_MAPA;
      return MAPS[arg] ? arg : 'valle';
    }
    const saved = localStorage.getItem('c17.map');
    return MAPS[saved] ? saved : 'valle';
  } catch {
    return 'valle';
  }
}
export const mapId = pickMap();
export const desert = mapId === 'quebrada';
// Mapa grande del modo Liberation: el terreno sale de src/liberation/terreno.js y lo que lleva encima, de costa.js.
export const coast = mapId === 'istmo';
// Ciudad chica, sin vehículos: la arma ciudad.js.
export const city = mapId === 'ceniza';
const site = MAPS[mapId];
export const pointLabels = site.labels;
export const LETTERS = 'ABCDEFGHIJKLM';
export const bounds = coast ? { x: 1016, z: 1016 } : city ? MEDIA : { x: 410, z: 287 };
export const bases = [
  { x: -site.base, z: coast ? 150 : 0 },
  { x: site.base, z: coast ? -150 : 0 },
];
export const points = site.points;
const parked = (back, z, extra) => bases.map((base, team) => ({ x: base.x + (team ? -back : back), z: base.z + z, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, ...extra }));
export const vehicles = city ? [] : [
  ...bases.flatMap((base, team) => [-7.5, 7.5].map((z) => ({ x: base.x + (team ? -10 : 10), z: base.z + z, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, kind: 0 }))),
  // Un blindado por bando, entre los dos 4×4.
  ...parked(12, 0, { kind: 1 }),
  ...parked(0, -9, { kind: 1, light: true }),
  // Un cuatriciclo táctico (ATV) por bando.
  ...parked(6, 5.5, { kind: 0, quad: true }),
  // Una camioneta con ametralladora pesada por bando, estacionada al costado, con la salida libre.
  ...parked(2, -24.5, { kind: 0, truck: true }),
  // El istmo es veinte veces más grande: el doble de vehículos por bando.
  ...(coast ? [...parked(-8, 24.5, { kind: 0 }), ...parked(2, 24.5, { kind: 0, truck: true }), ...parked(-8, -24.5, { kind: 0 }), ...parked(12, 24.5, { kind: 1, light: true }), ...parked(12, -24.5, { kind: 0, quad: true }), ...parked(-13, 10, { kind: 0, cargo: true }), ...parked(-13, -10, { kind: 0, cargo: true }),
    // Los que se piden en los talleres (liberation/lotes.js): empiezan afuera del campo.
    ...flota((team) => ({ x: (team ? 1 : -1) * (bounds.x - 2), z: -bounds.z + 2 }))] : []),
];

export function seeded(seed) {
  let n = seed >>> 0;
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
const rand = seeded(78414528);
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const { sin, cos, abs, min, max } = Math;

// Smooth ridges on the flanks frame the rolling floor of the valley.
function relief(x, z) {
  if (desert) {
    // Pueblo casi plano; alrededor, médanos y, en los bordes, las paredes de la quebrada.
    const out = ease((Math.hypot(x * 0.72, z * 1.25) - 88) / 62),
      crest = 1 - abs(sin(x * 0.021 + z * 0.043 + 0.7 * sin(z * 0.027)));
    const edge = max(0, max(abs(z) - 205, (abs(x) - 356) * 1.15)) * 0.014;
    return (
      0.42 * sin(x * 0.024 + z * 0.011) - 0.36 * cos(z * 0.031 - x * 0.012) + 0.1 * sin(x * 0.083 + z * 0.061) +
      out * (3.1 * crest * crest + 1.5 * sin(x * 0.017 - z * 0.024) + 0.8) +
      min(2, edge * edge) * (13 + 5 * sin(0.03 * x + 0.026 * z) + 3.5 * cos(x * 0.071 - z * 0.05)) +
      2
    );
  }
  if (city) {
    // Llana hasta las últimas manzanas; después, lomas suaves.
    const out = loma(x, z), k = ease(out / 90);
    return CALLE + k * (2.4 * sin(x * 0.021 + z * 0.008) + 1.8 * cos(z * 0.027 - x * 0.011) + 0.8 * cos(x * 0.05 + z * 0.041) + 1.5) + min(2, (max(0, out - 60) * 0.011) ** 2) * 11;
  }
  const r = max(0, abs(z) - 157) * 0.0078;
  const s = max(0, abs(x) - 359) * 0.0125;
  return (
    2.55 * sin(x * 0.031 + z * 0.008) -
    1.9 * cos(z * 0.039 - x * 0.011) +
    1.2 * cos(x * 0.057 + z * 0.046) +
    0.52 * sin(z * 0.087 - x * 0.068) +
    0.22 * sin(x * 0.106 + z * 0.097) +
    min(1.85, r * r) * (15 + 6.6 * sin(0.032 * x + 0.023 * z) + 3.2 * cos(x * 0.061)) +
    min(1.9, s * s) * (10 + 3 * sin(0.041 * z)) +
    2
  );
}

// Explanadas de los caseríos: el terreno se empareja a la altura del centro, con un borde suave.
const pads = (city ? [] : desert
  ? [[-196, -52, 34], [-198, 46, 34], [-40, -146, 38], [28, -150, 32]].flatMap(([x, z, r]) => [[x, z, r], [-x, -z, r]])
  : [[-238, -62, 30], [240, -58, 30], [4, 168, 34], [-6, -171, 24]]
).map(([x, z, r]) => ({ x, z, r, y: relief(x, z) }));
// Terreno exacto (curvo). Solo para sombrear la malla: para todo lo demás está height().
export function smoothHeight(x, z) {
  if (coast) return istmo.height(x, z);
  let h = relief(x, z);
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z) - p.r;
    if (d < 14) h += (p.y - h) * ease(1 - d / 14) * 0.86;
  }
  return h;
}
// El suelo se dibuja con triángulos de 3,5 m (world.js usa esta misma grilla). La altura que usan
// los tiros, las pisadas, los vehículos y los bots sale de esos mismos triángulos, así nunca
// queda una loma invisible por encima de la que se ve, ni se atraviesa la que se ve.
export const CELL = coast ? istmo.CELL : 3.5;
export const ground = coast ? { x: 1024, z: 1024 } : { x: 420, z: 336 };
const COLS = coast ? 0 : (2 * ground.x) / CELL + 1,
  ROWS = coast ? 0 : (2 * ground.z) / CELL + 1,
  grid = new Float32Array(COLS * ROWS);
for (let j = 0, k = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) grid[k++] = smoothHeight(i * CELL - ground.x, j * CELL - ground.z);
export function height(x, z) {
  if (coast) return istmo.height(x, z);
  const u = (x + ground.x) / CELL,
    v = (z + ground.z) / CELL,
    i = Math.floor(u),
    j = Math.floor(v);
  if (!(i >= 0 && j >= 0 && i < COLS - 1 && j < ROWS - 1)) return smoothHeight(x, z);
  const a = u - i,
    b = v - j,
    k = j * COLS + i,
    d = grid[k + 1],
    c = grid[k + COLS];
  // Misma diagonal que PlaneGeometry: de (x, z+1) a (x+1, z).
  return a + b <= 1 ? grid[k] + a * (d - grid[k]) + b * (c - grid[k]) : grid[k + COLS + 1] + (1 - a) * (c - grid[k + COLS + 1]) + (1 - b) * (d - grid[k + COLS + 1]);
}

// The main track clips the edge of each capture circle. Two rougher tracks
// bypass the centre, leaving open approach routes for the vehicles.
// Metros de agua en un lugar: 0 en seco. En los otros dos mapas no hay agua.
export const depthAt = coast ? (x, z) => max(0, istmo.waterAt(x, z) - istmo.height(x, z)) : () => 0;
export function road(x) {
  if (coast || city) return 0;
  if (desert) return 7 * sin(x * 0.02) * ease((279 - abs(x)) / 60);
  let u = abs(x);
  return u < 135 ? -26 + 75 * ease(u / 135) : 49 - 49 * ease((u - 135) / 130);
}
// Calles que cruzan el pueblo de lado a lado (solo en la quebrada).
export const lanes = desert ? [-92, -48, 0, 48, 92] : [];
const LANE = 74;
export function flank(x, side) {
  if (city) return side * 46;
  if (desert) return road(x) + (side * (76 + 5 * cos(x * 0.03)) - road(x)) * ease((270 - abs(x)) / 74);
  return road(x) + (side * (106 + 12 * sin(x * 0.037 + side * 3.8)) - road(x)) * ease((334 - abs(x)) / 96);
}
// Huellas de afuera: rodean el campo por las granjas nuevas y vuelven al camino del costado.
export function outer(x, side) {
  if (city) return side * 46;
  const f = flank(x, side),
    far = desert ? side * (176 + 6 * sin(x * 0.021 + side)) : side * (199 + 8 * sin(x * 0.027 + side * 1.4));
  return f + (far - f) * ease((286 - abs(x)) / 88);
}
export function laneDistance(x, z) {
  let d = 99;
  for (const l of lanes) d = min(d, Math.hypot(x - l, max(0, abs(z) - LANE)));
  return d;
}
export function roadDistance(x, z) {
  // Medida desde el eje de una huella de 5 m, como en los otros mapas.
  if (coast) return max(0, istmo.roadNear(x, z) + 2.6);
  if (city) return max(0, pavimento(x, z)) + 2.6;
  return min(abs(road(x) - z), abs(flank(x, 1) - z) + 1.7, abs(flank(x, -1) - z) + 1.7, abs(outer(x, z < 0 ? -1 : 1) - z) + 1.9, laneDistance(x, z) + 1.4);
}

export const solids = [];
export const objects = [];
const protectedPoints = bases.concat(vehicles.slice(0,6), points);
const shelf = new Map();
let indexed = 0;
export function clear(x, z, w, d, pad = 0) {
  for (const p of protectedPoints) {
    const dx = max(0, abs(x - p.x) - w * 0.5),
      dz = max(0, abs(z - p.z) - d * 0.5);
    if (dx * dx + dz * dz < 6.3 * 6.3) return false;
  }
  // Los sólidos van a baldes de 16 m a medida que se agregan: con miles de casas y árboles, mirar todos no va.
  for (; indexed < solids.length; indexed++) {
    const o = solids[indexed];
    for (let i = Math.floor((o.x - o.w / 2) / 16); i <= Math.floor((o.x + o.w / 2) / 16); i++)
      for (let j = Math.floor((o.z - o.d / 2) / 16); j <= Math.floor((o.z + o.d / 2) / 16); j++) {
        const k = i * 4096 + j;
        if (!shelf.has(k)) shelf.set(k, []);
        shelf.get(k).push(o);
      }
  }
  const a = w * 0.5 + pad,
    b = d * 0.5 + pad;
  for (let i = Math.floor((x - a) / 16); i <= Math.floor((x + a) / 16); i++)
    for (let j = Math.floor((z - b) / 16); j <= Math.floor((z + b) / 16); j++)
      for (const o of shelf.get(i * 4096 + j) || []) if (abs(o.x - x) < (o.w + w) * 0.5 + pad && abs(o.z - z) < (o.d + d) * 0.5 + pad) return false;
  return true;
}
// Lo que un blindado aplasta al pasar. soft: todos los cuerpos que caen juntos con ese.
const SOFT = new Set(['case', 'hay', 'bags', 'wall', 'concrete']),
  HARD_KITS = new Set(['well', 'fountain']);
function add(kind, x, z, w, d, h, variant = 0, pad = 0.25) {
  if (!clear(x, z, w, d, pad)) return false;
  const a = w * 0.5,
    b = d * 0.5,
    g = height(x, z);
  const y =
    min(g, height(x - a, z - b), height(x + a, z - b), height(x - a, z + b), height(x + a, z + b)) - 0.09;
  const o = { x, z, w, d, y, h: h + g - y, kind };
  solids.push(o);
  if (SOFT.has(kind)) o.soft = [o];
  o.phase=rand(); objects.push({ ...o, kind, variant });
  return true;
}
// Molino del Valle, hueco: planta baja con escalera de caracol contra la pared, piso alto con ventanas y
// un balcón para tirar. Lo redondo se choca con columnas de cajas chicas; world.js dibuja la forma lisa
// con estos mismos números. Los ángulos van en sectores de 6° (x = cos, z = sin).
export const mills = [];
export const MILL = {
  n: 60, wall: 0.38, foot: 4.15, neck: 2.9, // radios de afuera, abajo y en la punta
  rise: 0.29, steps: 16, first: 9, turn: 3.25, well: 8.6, stair: [2.22, 3.6], // escalera: baja de sector al subir
  floor: 4.64, slab: 0.22, roof: 7.3, ledge: 5.25, rail: 0.98,
  door: { at: 17, half: 2, y0: 0, y1: 2.2 }, exit: { at: 51, half: 2, y0: 0, y1: 2.12 }, balcony: 6,
  low: [{ at: 5, half: 1, y0: 1.25, y1: 2.15 }, { at: 38, half: 1, y0: 1.05, y1: 2.0 }],
  high: [{ at: 5, half: 1, y0: 0.98, y1: 1.98 }, { at: 17, half: 1, y0: 0.98, y1: 1.98 }, { at: 28, half: 1, y0: 0.98, y1: 1.98 }, { at: 40, half: 1, y0: 0.98, y1: 1.98 }],
};
const SECTOR = (Math.PI * 2) / MILL.n;
// ¿Este sector (o ángulo en sectores) cae en el hueco de la escalera del piso alto?
export const millHole = (a) => {
  const end = MILL.first - (MILL.steps - 1) * MILL.turn;
  return ((((a - end) % MILL.n) + MILL.n) % MILL.n) < MILL.well * MILL.turn;
};
export const millOpen = (list, j) => list.find((o) => abs(((((j + 0.5 - o.at) % MILL.n) + MILL.n * 1.5) % MILL.n) - MILL.n / 2) < o.half);
function windmill(x, z, h) {
  if (!clear(x, z, 9, 9, 0.25)) return false;
  const rim = Array.from({ length: 16 }, (_, i) => height(x + 4.2 * Math.cos(i / 2.546), z + 4.2 * Math.sin(i / 2.546))),
    base = min(...rim) - 0.25,
    F = max(height(x, z), ...rim) + 0.06,
    M = MILL,
    list = [],
    put = (px, y, pz, w, hh, d, kind = 'housewall') => {
      if (hh < 0.03) return;
      solids.push({ x: x + px, y, z: z + pz, w, h: hh, d, kind, house: list });
      list.push(solids.at(-1));
    },
    ring = (r, y0, y1, holes, w) => {
      for (let j = 0; j < M.n; j++) {
        const a = (j + 0.5) * SECTOR,
          o = millOpen(holes, j),
          px = r * Math.cos(a),
          pz = r * Math.sin(a);
        const from = solids.length;
        if (!o) put(px, y0, pz, w, y1 - y0, w);
        else {
          if (o.y0 > 0) put(px, y0, pz, w, o.y0, w);
          put(px, y0 + o.y1, pz, w, y1 - y0 - o.y1, w);
        }
        // La pared se angosta hacia arriba: para las balas cada tramo va inclinado, como se lo ve.
        for (const b of solids.slice(from)) b.cone = { x, z, a, y: F, h };
      }
    },
    // Disco o sector de piso, en franjas.
    deck = (y, t, inside, R, kind) => {
      const q = 0.3;
      for (let k = -Math.ceil(R / q); k <= R / q; k++) {
        let from = null;
        for (let i = -Math.ceil(R / q); i <= Math.ceil(R / q) + 1; i++) {
          const on = inside(i * q, k * q);
          if (on && from === null) from = i;
          if (!on && from !== null) {
            put(((from + i - 1) / 2) * q, y, k * q, (i - from) * q + 0.01, t, q + 0.01, kind);
            from = null;
          }
        }
      }
    },
    sector = (px, pz) => (Math.atan2(pz, px) / SECTOR + M.n) % M.n,
    U = F + M.floor;
  deck(base, F - base, (a, b) => Math.hypot(a, b) < 3.9, 4, 'housefloor');
  // Umbral de la puerta, por si el terreno queda más abajo.
  const da = M.door.at * SECTOR;
  put(4.5 * Math.cos(da), base, 4.5 * Math.sin(da), 1.5, F - base - 0.14, 1.1, 'housefloor');
  ring(3.9, F, U - M.slab, [M.door, ...M.low], 0.46);
  ring(3.62, U, F + M.roof, [M.exit, ...M.high], 0.44);
  for (let i = 0; i < M.steps - 1; i++)
    for (const e of [-0.27, 0.27])
      for (const r of [2.42, 2.9, 3.38]) {
        const a = (M.first - (i + e) * M.turn) * SECTOR;
        put(r * Math.cos(a), F + (i + 1) * M.rise - 0.26, r * Math.sin(a), 0.56, 0.26, 0.56, 'housefloor');
      }
  deck(U - M.slab, M.slab, (a, b) => {
    const r = Math.hypot(a, b);
    return r < 3.75 && !(r > M.stair[0] - 0.05 && millHole(sector(a, b)));
  }, 3.8, 'slab');
  const near = (a) => abs((((a - M.exit.at) % M.n) + M.n * 1.5) % M.n - M.n / 2);
  deck(U - M.slab, M.slab, (a, b) => {
    const r = Math.hypot(a, b);
    return r >= 3.6 && r < M.ledge && near(sector(a, b)) < M.balcony;
  }, M.ledge + 0.1, 'housefloor');
  // Pretil del balcón y baranda del hueco.
  for (let q = -M.balcony; q <= M.balcony; q += 0.5) {
    const a = (M.exit.at + q) * SECTOR;
    put((M.ledge - 0.08) * Math.cos(a), U, (M.ledge - 0.08) * Math.sin(a), 0.32, M.rail, 0.32);
  }
  for (const q of [-1, 1]) for (let r = 3.95; r < M.ledge; r += 0.25) put(r * Math.cos((M.exit.at + q * M.balcony) * SECTOR), U, r * Math.sin((M.exit.at + q * M.balcony) * SECTOR), 0.28, M.rail, 0.28);
  for (let j = 0; j < M.n; j += 1.5) {
    const a = (j + 0.2) * SECTOR;
    if (millHole(j + 0.2) && true) put((M.stair[0] - 0.12) * Math.cos(a), U, (M.stair[0] - 0.12) * Math.sin(a), 0.2, 0.95, 0.2, 'housecover');
  }
  {
    // La punta de arriba del hueco, para no caerse de espaldas.
    const a = (M.first - (M.steps - 1) * M.turn + M.well * M.turn + 0.5) * SECTOR;
    for (let r = M.stair[0]; r < 3.5; r += 0.2) put(r * Math.cos(a), U, r * Math.sin(a), 0.2, 0.95, 0.2, 'housecover');
  }
  // De ahí para arriba es macizo: el mecanismo y el techo.
  const top = { x, z, w: 5.6, d: 5.6, y: F + M.roof, h: h - M.roof, kind: 'mill' };
  solids.push(top);
  for (const [y0, y1, R] of [[F, U - M.slab, 2.55], [U, F + M.roof, 2.35]]) rooms.push({ x0: x - R, x1: x + R, z0: z - R, z1: z + R, y0, y1, round: true });
  const o = { x, z, y: F, h, base, w: 9, d: 9, kind: 'mill', variant: 0, phase: rand() };
  objects.push(o);
  mills.push(o);
  prop('bolsas', x + 0.9, F, z - 0.9, 0.6, 1);
  prop('barril', x - 1.0, F, z - 0.6, 0, 1);
  put(0.9, F, -0.9, 0.9, 0.6, 0.6, 'housecover');
  put(-1.0, F, -0.6, 0.55, 0.85, 0.55, 'housecover');
  return true;
}
const barrier = (x, z, length, vertical = false, kind = 'wall', h = 1.25) =>
  add(kind, x, z, vertical ? 0.66 : length, vertical ? length : 0.66, h);
// Lo que se puede romper o abrir y lo que se dibuja aparte (props.js):
//   panes: vidrios; doors: puertas de dos hojas; props: muebles y objetos; rooms: ambientes techados.
export const panes = [],
  doors = [],
  props = [],
  rooms = [],
  inside = [];
// Sembrados altos (tapan la vista) y manchas de tierra arada, barro o quemada (world.js las pinta).
export const crops = [],
  soil = [];
const TURN = Math.PI / 2;
// Mueble u objeto: k es el molde (props.js), yaw hacia dónde mira y s la escala.
const prop = (k, x, y, z, yaw = 0, s = 1, c) => props.push({ k, x, y, z, yaw, s, ...(c === undefined ? {} : { c }) });
const pane = (x, y, z, w, h, along) => panes.push({ x, y, z, w, h, along, i: panes.length });
function door(x, y, z, w, h, along, out, c) {
  const solid = { x, y, z, w: along ? w : 0.08, h, d: along ? 0.08 : w, kind: 'door', door: doors.length };
  solids.push(solid);
  doors.push({ x, y, z, w, h, along, out, c, solid, i: doors.length });
}
// Casa del Valle: uno o dos pisos, todos con interior. Dos puertas opuestas, tabique, ventanas
// con vidrio y postigos, y en las de dos pisos una escalera macisa contra el costado.
function house(x, z, w, d, floors = 1, style = 0) {
  if (!clear(x, z, w, d, 0.55)) return false;
  const hw = w / 2,
    hd = d / 2,
    T = 0.3,
    H = 3,
    SL = 0.2,
    rnd = seeded(((x + 700) * 137 + (z + 700) * 911) | 0),
    sx = style % 2 ? 1 : -1; // de qué lado va la escalera
  const samples = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => height(x + i * hw, z + j * hd));
  const baseY = min(...samples) - 0.18,
    F = max(...samples) + 0.12,
    parts = [],
    list = [],
    PLASTER = [0xf9efde, 0xffc992, 0xe1dfc9, 0xe9bb98][style],
    INNER = [0xe6dcc6, 0xd9ddcf, 0xe8d6b8, 0xd8d3cc][style],
    PAINT = [0x3d6b52, 0x3f6480, 0x7b4a35, 0x5a6a3c][style],
    WOOD = 0x6d4f35;
  const put = (m, lx, y, lz, pw, ph, pd, c, solid) => {
    if (pw < 0.02 || ph < 0.004 || pd < 0.02) return;
    const o = { x: x + lx, y, z: z + lz, w: pw, h: ph, d: pd };
    parts.push({ ...o, m, c });
    if (solid) solids.push({ ...o, kind: solid, house: list }), list.push(solids.at(-1));
  };
  const block = (lx, y, lz, pw, ph, pd, kind = 'housecover') => (solids.push({ x: x + lx, y, z: z + lz, w: pw, h: ph, d: pd, kind, house: list }), list.push(solids.at(-1)));
  const furn = (k, lx, y, lz, yaw = 0, s = 1, c) => prop(k, x + lx, y, z + lz, yaw, s, c);
  const WIN = [1.15, 0.95, 2.1],
    DOOR = [1.45, 0, 2.2];
  // Pared con vanos [centro, ancho, desde, hasta]; ext: la de afuera (postigos, vidrio, puerta).
  const wall = (along, at, a, b, y, h, holes, ext = true) => {
    const t = ext ? T : 0.2,
      col = ext ? PLASTER : INNER,
      outer = Math.sign(at) || 1;
    const slab = (u, v, y0, y1) => {
      const mid = (u + v) / 2,
        len = v - u;
      if (len < 0.02 || y1 - y0 < 0.02) return;
      along ? put(1, mid, y0, at, len, y1 - y0, t, col, 'housewall') : put(1, at, y0, mid, t, y1 - y0, len, col, 'housewall');
      // Cara interior pintada de otro color.
      if (ext) along ? put(1, mid, y0, at - outer * (t / 2 + 0.004), len, y1 - y0, 0.02, INNER) : put(1, at - outer * (t / 2 + 0.004), y0, mid, 0.02, y1 - y0, len, INNER);
    };
    let u = a;
    for (const [c, ww, y0, y1] of holes.sort((p, q) => p[0] - q[0])) {
      slab(u, c - ww / 2, y, y + h);
      slab(c - ww / 2, c + ww / 2, y, y + y0);
      slab(c - ww / 2, c + ww / 2, y + y1, y + h);
      u = c + ww / 2;
      const trim = (o, l, yy, hh, dep, cc = WOOD, off = 0) => (along ? put(5, o, yy, at + outer * off, l, hh, dep, cc) : put(5, at + outer * off, yy, o, dep, hh, l, cc));
      trim(c, ww + 0.2, y + y1 - 0.03, 0.12, t + 0.08);
      for (const s of [-1, 1]) trim(c + s * (ww / 2 - 0.035), 0.08, y + y0, y1 - y0, t + 0.06);
      const X = x + (along ? c : at),
        Z = z + (along ? at : c);
      if (y0 > 0) {
        trim(c, ww + 0.24, y + y0 - 0.06, 0.08, t + 0.2, 0xdbceb7);
        if (ext) {
          pane(X, y + y0 + 0.02, Z, ww - 0.12, y1 - y0 - 0.05, along);
          // Travesaños finos del vidrio.
          trim(c, 0.045, y + y0, y1 - y0, 0.05), trim(c, ww, y + (y0 + y1) / 2, 0.04, 0.05);
          for (const s of [-1, 1]) {
            const o = c + s * (ww * 0.75 + 0.05),
              l = ww / 2 - 0.02;
            if (holes.some((q) => q[0] !== c && abs(o - q[0]) < (q[1] + l) / 2 + 0.06) || abs(o) + l / 2 > max(abs(a), abs(b)) + 0.02) continue;
            trim(o, l, y + y0, y1 - y0, 0.035, PAINT, t / 2 + 0.03);
            for (let q = 0; q < 6; q++) trim(o, l - 0.1, y + y0 + 0.08 + (q * (y1 - y0 - 0.16)) / 6, 0.07, 0.03, PAINT, t / 2 + 0.055);
          }
          if (rnd() < 0.42) furn('cantero', along ? c : at + outer * (t / 2 + 0.17), y + y0 - 0.2, along ? at + outer * (t / 2 + 0.17) : c, along ? 0 : TURN);
        }
      } else if (ext) {
        door(X, y + 0.01, Z, ww - 0.1, y1 - 0.04, along, outer, PAINT);
        trim(c, ww + 0.1, y - 0.02, 0.05, t + 0.2, 0xb6b29f);
      }
    }
    slab(u, b, y, y + h);
  };
  put(3, 0, baseY, 0, w + 0.06, F - baseY, d + 0.06, 0xb6b29f);
  block(0, baseY, 0, w, F - baseY, d, 'housefloor');
  const split = -sx * w * 0.06,
    front = -sx * w * 0.24,
    back = sx * w * 0.13,
    SW = 1.12,
    steps = 11,
    run = 0.3,
    zs = hd - T - 1.35,
    ze = zs - (steps - 1) * run,
    stairX = sx * (hw - T - SW / 2);
  const n = max(2, Math.floor((w - 1) / 2.4)),
    slots = Array.from({ length: n }, (_, i) => -hw + ((i + 0.5) * w) / n).filter((c) => abs(c - split) > 0.85);
  for (let k = 0; k < floors; k++) {
    const y = F + k * H,
      top = k === floors - 1,
      h = H - SL,
      open = (at) => slots.filter((c) => k || abs(c - at) > 1.42).map((c) => [c, ...WIN]);
    const boards = [0xb98f62, 0xa67c54, 0xc29a6c, 0x9a7350][style];
    if (!k) put(5, 0, y, 0, w - 2 * T, 0.012, d - 2 * T, boards);
    else {
      // Arriba, el entablonado deja abierto el hueco de la escalera, para verlo y poder bajar.
      const hx = sx * (hw - T - SW),
        z1 = zs + 0.12;
      put(5, (hx - sx * (hw - T)) / 2, y, 0, abs(hx + sx * (hw - T)), 0.012, d - 2 * T, boards);
      put(5, stairX, y, (z1 + hd - T) / 2, SW, 0.012, hd - T - z1, boards);
      put(5, stairX, y, (ze - hd + T) / 2, SW, 0.012, ze + hd - T, boards);
    }
    wall(true, hd - T / 2, -hw, hw, y, h, k ? open(99) : [...open(front), [front, ...DOOR]]);
    wall(true, -hd + T / 2, -hw, hw, y, h, k ? open(99) : [...open(back), [back, ...DOOR]]);
    const sideWin = d > 9.5 ? [[-hd * 0.45, ...WIN], [hd * 0.45, ...WIN]] : [[0, ...WIN]];
    wall(false, -sx * (hw - T / 2), -hd + T, hd - T, y, h, sideWin);
    wall(false, sx * (hw - T / 2), -hd + T, hd - T, y, h, floors > 1 && k < floors - 1 ? [] : sideWin.map((q) => q.slice()));
    wall(false, split, -hd + T, hd - T, y, h, [[k ? -hd * 0.4 : -hd * 0.05, 1.4, 0, 2.2]], false);
    for (const [a, b] of [[-hw + T, split - 0.1], [split + 0.1, hw - T]]) rooms.push({ x0: x + a, x1: x + b, z0: z - hd + T, z1: z + hd - T, y0: y, y1: y + h });
    // Canto del entrepiso, del mismo revoque que las paredes.
    for (const s of [-1, 1]) put(1, 0, y + h - 0.01, s * (hd - T / 2 + 0.004), w + 0.008, SL + 0.02, T, PLASTER), put(1, s * (hw - T / 2 + 0.004), y + h - 0.01, 0, T, SL + 0.02, d + 0.008, PLASTER);
    // Vigas a la vista bajo la losa.
    for (let i = 0; i < Math.floor(w / 1.6); i++) {
      const bx = -hw + 0.85 + i * 1.6;
      if (floors > 1 && !top && sx * bx > hw - T - SW - 0.15) continue;
      put(5, bx, y + h - 0.15, 0, 0.14, 0.15, d - 2 * T, 0x5c432d), (parts.at(-1).beam = true);
    }
    if (top) {
      put(1, 0, y + h, 0, w, SL, d, INNER);
      block(0, y + h, 0, w, SL, d, 'houseroof');
    } else {
      // Entrepiso con el hueco de la escalera.
      // Largo como para bajar parado: quien baja se apoya en el escalón de atrás, más alto.
      const z1 = zs + 0.12,
        hx = sx * (hw - T - SW);
      put(1, (hx - sx * hw) / 2, y + h, 0, abs(hx + sx * hw), SL, d, INNER, 'slab');
      put(1, stairX + (sx * T) / 2, y + h, (z1 + hd) / 2, SW + T, SL, hd - z1, INNER, 'slab');
      put(1, stairX + (sx * T) / 2, y + h, (ze - hd) / 2, SW + T, SL, ze + hd, INNER, 'slab');
      put(1, sx * (hw - T / 2), y + h, (ze + z1) / 2, T, SL, z1 - ze, PLASTER, 'slab');
      for (let i = 0; i < steps - 1; i++) put(5, stairX, y, zs - (i + 0.5) * run, SW, ((i + 1) * H) / steps, run + 0.004, i % 2 ? 0xa67c54 : 0xb0865c, 'housefloor');
      // Baranda alrededor del hueco.
      put('baranda', hx - sx * 0.04, y + H, (ze + z1) / 2, 0.08, 0.98, z1 - ze, WOOD, 'housecover');
      put('baranda', stairX, y + H, z1 + 0.04, SW, 0.98, 0.08, WOOD, 'housecover');
    }
    // Muebles. a: ambiente sin escalera; b: el de la escalera.
    const ax = -sx,
      ex = (q) => ax * (hw - T - q), // distancia a la pared del costado
      Z0 = -hd + T,
      Z1 = hd - T,
      mid = (ax * (hw - T) + split) / 2,
      wide = abs(ax * (hw - T) - split);
    furn('lampara', mid, y + h, 0), furn('lampara', (sx * (hw - T) + split) / 2 - (floors > 1 ? sx * 0.5 : 0), y + h, hd * 0.2);
    if (!k) {
      // Cocina comedor.
      furn('cocina', ex(0.34), y, Z0 + 0.62, ax * -TURN), block(ex(0.34), y, Z0 + 0.62, 0.62, 0.86, 0.96);
      furn('mesa', mid + ax * 0.35, y, -hd * 0.18, 0), block(mid + ax * 0.35, y + 0.7, -hd * 0.18, 1.3, 0.07, 0.8);
      for (const [q, r, t] of [[-0.35, -0.62, Math.PI], [0.36, -0.6, Math.PI + 0.2], [-0.3, 0.62, 0.12], [0.98, 0.05, TURN - 0.25]]) furn('silla', mid + ax * 0.35 + q, y, -hd * 0.18 + r, t);
      furn('aparador', split - sx * 0.36, y, Z1 - 0.72 - (abs(front - split) < 1.6 ? 0 : 0), ax * TURN), block(split - sx * 0.36, y, Z1 - 0.72, 0.46, 1.86, 1.2);
      furn('alfombra', mid, y + 0.012, hd * 0.42, 0.04, 0.9, [0x9c3b2c, 0x2f5f6e, 0x8a5a2a, 0x566a3c][style]);
      furn('cuadro', split - sx * 0.115, y + 1.62, hd * 0.12 + 0.55, ax * TURN, 1, style);
      // Sala: sillón que sirve de cubierta y cajones contra la pared.
      const sofaX = split + sx * (floors > 1 ? 1.35 : wide * 0.5);
      furn('sillon', sofaX, y, hd * 0.36, Math.PI), block(sofaX, y, hd * 0.36, 1.62, 0.84, 0.8);
      furn('alfombra', sofaX, y + 0.012, -hd * 0.12, 0, 0.75, [0x2f5f6e, 0x8a5a2a, 0x7d2f34, 0x9c6a2c][style]);
      if (floors < 2) furn('estante', sx * (hw - T - 0.22), y, Z1 - 1.0, -sx * TURN), block(sx * (hw - T - 0.22), y, Z1 - 1.0, 0.4, 1.84, 1.3);
      furn('tinaja', split + sx * 0.42, y, Z0 + 0.4, 0.6, 0.8, 0xb4643c);
      furn('balde', ex(0.36), y, Z0 + 1.42, 0.4);
    } else {
      furn('cama', ex(1.0), y, Z0 + 0.62, ax * -TURN, 1, style), block(ex(1.0), y, Z0 + 0.62, 1.98, 0.56, 0.98);
      furn('ropero', ex(0.33), y, Z1 - 0.85, ax * -TURN), block(ex(0.33), y, Z1 - 0.85, 0.58, 2.02, 1.24);
      furn('alfombra', mid, y + 0.012, hd * 0.1, 0.08, 0.8, [0x7d2f34, 0x3f6480, 0x566a3c, 0x9c6a2c][style]);
      furn('cama', split + sx * 1.18, y, Z0 + 0.62, ax * TURN, 1, (style + 2) % 4), block(split + sx * 1.18, y, Z0 + 0.62, 1.98, 0.56, 0.98);
      furn('estante', split + sx * 0.32, y, hd * 0.42, sx * TURN), block(split + sx * 0.32, y, hd * 0.42, 0.4, 1.84, 1.3);
      furn('silla', mid - ax * 0.6, y, hd * 0.5, 0.7);
      furn('cuadro', split - sx * 0.115, y + 1.62, hd * 0.45, ax * TURN, 1, style + 1);
    }
  }
  // Escalones frente a cada puerta (menos que lo que se sube caminando).
  for (const [dx, sgn] of [[front, 1], [back, -1]]) {
    const rise = F - height(x + dx, z + sgn * (hd + 0.7));
    if (rise <= 0.26) continue;
    const count = Math.ceil(rise / 0.25);
    for (let i = 0; i < count; i++) {
      const top = F - (rise * (i + 1)) / (count + 1),
        lz = sgn * (hd + (i + 0.5) * 0.42),
        sh = max(0.18, top - (height(x + dx, z + lz) - 0.16));
      put(3, dx, top - sh, lz, 1.9, sh, 0.42, 0xb6b29f, 'housefloor');
    }
  }
  // Alrededor de la casa: macetas, leña, bicicleta, ropa tendida, balde y barril.
  const at = (k, lx, lz, yaw = 0, s = 1, c) => prop(k, x + lx, height(x + lx, z + lz) - 0.02, z + lz, yaw, s, c);
  for (const s of [-1, 1]) at('maceta', front + s * 1.12, hd + 0.34, s, 0.9 + rnd() * 0.3);
  at('barril', -sx * (hw - 0.45), hd + 0.42, rnd() * 6);
  at('lena', sx * (hw * 0.5), hd + 0.42, 0);
  if (rnd() < 0.6) at('bici', -sx * hw * 0.55, -hd - 0.36, 0, 1, [0x8c2f28, 0x2c4e6b, 0x3c5a3a, 0x3a3a3a][(rnd() * 4) | 0]);
  if (rnd() < 0.7) at('tendedero', sx * hw * 0.3, -hd - 3.1, 0.05);
  inside.push({ x, z, w, d });
  objects.push({ kind: 'villa', x, z, w, d, y: F, h: floors * H, baseY, floorTop: F, floors, parts, variant: style, plaster: PLASTER, phase: rand() });
  return true;
}

// Piezas chicas hechas de cajas (la misma lista frena balas y se dibuja). Cada pieza:
// [material, x, y, z, ancho, alto, fondo, color, qué es para la física].
function kit(name, x, z, w, d, pieces, flip = 1) {
  if (!clear(x, z, w, d, 0.15)) return false;
  const y = min(height(x, z), height(x - w / 2, z - d / 2), height(x + w / 2, z + d / 2)) - 0.04,
    parts = [],
    list = [];
  for (const [m, lx, ly, lz, pw, ph, pd, c, solid] of pieces) {
    if (typeof m === 'string' && m !== '#') {
      // Molde de props.js: [molde, x, y, z, giro, escala, color].
      prop(m, x + lx * flip, y + ly, z + lz * flip, (pw || 0) + (flip < 0 ? Math.PI : 0), ph || 1, pd);
      continue;
    }
    const o = { x: x + lx * flip, y: y + ly, z: z + lz * flip, w: pw, h: ph, d: pd };
    if (m !== '#') parts.push({ ...o, m, c });
    if (solid) solids.push({ ...o, kind: solid, house: list }), list.push(solids.at(-1));
  }
  if (!HARD_KITS.has(name)) for (const s of list) s.soft = list;
  objects.push({ kind: 'adobe', name, x, z, w, d, y, h: 1.2, base: y, parts, variant: 9, phase: abs(x * 3.7 + z * 1.9) % 1 }); // sin gastar azar: el resto del mapa no se corre
  return true;
}
const drums = (x, z, n, flip) =>
  kit('drums', x, z, 1.4, 1.4, [[-0.32, -0.3], [0.34, -0.26], [0.02, 0.36]].slice(0, n).flatMap(([a, b], i) => [['tambor', a, 0, b, i * 2.1, 1, [0x4b6e74, 0x96502f, 0x6d6a45][i]], ['#', a, 0, b, 0.58, 0.88, 0.58, 0, 'metalbox']]), flip);

// Objetos de la biblioteca de Blender (props-liberation.js) puestos en el mapa: { k, x, y, z, giro, color, solids }.
export const library = [];
// Ciudad: dibujos pegados a paredes y pisos (letreros, tizne, impactos) y focos de humo y fuego.
export const calcos = [],
  humos = [];
// Istmo: dónde se cargan los camiones, la punta del muelle de cada bando y el depósito de cada sector.
export const docks = coast ? bases.map((b, t) => ({ x: b.x + (t ? 24 : -24), z: b.z })) : [];
export const piers = [],
  depots = [];
// Lotes donde se construye y las piezas de cada obra: { partes: [piso, armazón, cubierta], ruina, andamio, marca }.
export const lotes = coast ? istmo.lotes : [];
export const obras = [];
// Opposed staging areas, both with a clear exit to the road.
if (!coast && !city) for (let sign of [-1, 1]) {
  const side = sign === 1 ? 1 : 0;
  add('hangar', sign * (site.base + 15), 0, 10, 17, 4.3, side);
  add('container', sign * (site.base - 1), -17, 12.1, 2.5, 2.58, side);
  add('container', sign * (site.base + 4), 17, 7, 2.5, 2.58, 1 - side);
  add('case', sign * (site.base - 2), 16, 2.5, 1.4, 1.45);
  add('case', sign * (site.base + 11), -12, 2, 2, 1.88);
  add('mast', sign * (site.base + 7), -9, 0.4, 0.4, 12, side);
  add('tower', sign * (site.base - 15), 20, 3.5, 3.5, 7, side);
  for (const s of [-1, 1]) {
    barrier(sign * (site.base - 22), 13.5 * s, 7, true, 'bags', 1.15);
    barrier(sign * (site.base - 24), 19 * s, 6, true, 'bags', 1.15);
    barrier(sign * (site.base - 18), 23 * s, 9, false, 'bags', 1.15);
    barrier(sign * (site.base - 33), 18 * s, 5, true, 'concrete', 1.02);
  }
}

if (coast) poblar({ height, clear, solids, objects, library, add, house, kit, prop, drums, barrier, roadDistance, bases, vehicles, points, inside, soil, seeded, piers, depots, obras });
else if (city) ciudad({ height, clear, solids, objects, library, props, prop, pane, door, doors, rooms, inside, soil, seeded, add, points, calcos, humos });
else if (desert) town();
else valley();

function valley() {
  // Three very different silhouettes make the objectives legible from afar.
windmill(-140, 29, 12.6);
house(-156, 36, 11, 7, 1, 2);
house(-120, 27, 10, 8, 2, 0);
house(-143, 65, 14, 7, 1, 1);
add('barn', -166, 62, 15, 10, 5.4);
add('barn', -114, 69, 11, 8, 4.2);
add('silo', -177, 56, 4.3, 4.3, 9.3);
for (const [x, z] of [
  [-150, 29],
  [-152, 28],
  [-123, 61],
  [-138, 21],
  [-110, 58],
])
  add('hay', x, z, 1.65, 1.8, 1.58);
add('radio', 143, 29, 4.1, 4.1, 33);
add('hangar', 155, 36, 10, 8, 4, 1);
add('container', 134, 27, 2.5, 9, 2.55, 0);
add('container', 148, 62, 12.1, 2.5, 2.58, 1);
add('container', 148, 65, 12.1, 2.5, 2.58, 0);
add('tower', 118, 28, 3.8, 3.8, 6.4, 1);
add('case', 143, 59, 2, 1.6, 1.35);
add('case', 146, 59, 2, 1.6, 1.35);
add('case', 126, 32, 2.2, 1.6, 1.55);
for (const s of [-1, 1]) {
  const material = s === 1 ? 'bags' : 'wall';
  barrier(s * 136, 36, 9, false, material);
  barrier(s * 128, 59, 10, false, material);
  barrier(s * 121, 40, 6, true, material);
  barrier(s * 149, 53, 5, true, material);
  barrier(s * 161, 28, 10, false, material);
  barrier(s * 103, 51, 8, true, material);
}

// A tiled village around a little plaza.
add('steeple', -9, -56, 5.4, 5.4, 13.8);
house(-19, -56, 12, 8, 2, 3);
house(7, -52, 13, 8, 2, 2);
house(23, -46, 9, 13, 1, 0);
house(37, -32, 11, 8, 1, 1);
house(-31, -33, 14, 9, 1, 0);
house(-17, -38, 10, 7, 1, 1);
house(-20, -11, 11, 7, 2, 2);
house(-2, -8, 14, 8, 1, 0);
house(19, -9, 11, 7, 1, 1);
house(-42, 5, 8, 10, 1, 3);
house(45, 8, 13, 8, 1, 2);
barrier(5, -40, 10);
barrier(-7, -43, 5);
barrier(12, -31, 6, true);
barrier(-3, -17, 12);
barrier(14, -18, 7);
barrier(-30, -8, 9, true);
barrier(30, -6, 13, true);
barrier(-37, -45, 11);
barrier(18, -57, 10);
for (const [x, z] of [
  [-12, -32],
  [22, -33],
  [-13, -14],
  [32, -28],
  [10, -41],
  [36, -2],
  [-26, -42],
]) {
  add('case', x, z, 1.72, 1.4, 1.23);
}

// Aldea y granjas con vida: aljibe, bancos, faroles, carros, leña, barriles y macetas.
const lamp = (x, z) => kit('lamp', x, z, 0.4, 0.4, [['farol', 0, 0, 0], ['#', 0, 0, 0, 0.3, 0.3, 0.3, 0, 'metalbox'], ['#', 0, 0.3, 0, 0.11, 3.1, 0.11, 0, 'metalbox']]);
const bench = (x, z, side) => kit('bench', x, z, side ? 0.6 : 1.8, side ? 1.8 : 0.6, [['banco', 0, 0, 0, side ? TURN : 0], ['#', 0, 0.38, 0, side ? 0.5 : 1.8, 0.08, side ? 1.8 : 0.5, 0, 'housecover']]);
const logs = (x, z) => kit('logs', x, z, 2.6, 1.3, [0, 1, 2, 3].map((i) => [11, 0, 0, -0.48 + i * 0.32, 2.5, 0.31, 0.31, 0xb09a80, i % 3 ? null : 'housecover']).concat([0, 1, 2].map((i) => [11, 0.05, 0.3, -0.32 + i * 0.32, 2.4, 0.3, 0.31, 0xa08a70, i === 1 ? 'housecover' : null]), [0, 1].map((i) => [11, -0.04, 0.59, -0.16 + i * 0.32, 2.45, 0.29, 0.31, 0xb8a287])));
const planter = (x, z) => kit('planter', x, z, 1.2, 0.7, [['cantero', 0, 0, 0, 0, 1.15], ['maceta', -0.62, 0, 0.1, 0, 0.8], ['#', 0, 0, 0, 1.2, 0.4, 0.5, 0, 'housecover']]);
kit('well', -5, -38.8, 2.2, 2.2, [['aljibe', 0, 0, 0],
  ['#', 0, 0, 0.88, 1.2, 0.92, 0.32, 0, 'housecover'], ['#', 0, 0, -0.88, 1.2, 0.92, 0.32, 0, 'housecover'], ['#', 0.88, 0, 0, 0.32, 0.92, 1.2, 0, 'housecover'], ['#', -0.88, 0, 0, 0.32, 0.92, 1.2, 0, 'housecover'],
  ...[-1, 1].flatMap((i) => [-1, 1].map((j) => ['#', i * 0.66, 0, j * 0.66, 0.34, 0.92, 0.34, 0, 'housecover'])), ['#', 0, 0.3, 0, 1.4, 0.05, 1.4, 0, 'housefloor'],
]);
for (const [x, z] of [[-4.5, -26], [11.5, -26], [-25, -26.5], [30, -20], [15, -37.5], [-128, 38], [128, 50]]) lamp(x, z);
bench(1.5, -35.8, false), bench(9.2, -30.5, true), bench(-9.5, -29.5, false);
for (const [x, z] of [[-13.6, -50.5], [1.5, -46.8], [14.4, -4.6], [-11.8, -34], [-126, 32.6], [30.4, -44]]) planter(x, z);
for (const [x, z] of [[-157.2, 70], [-105, 63], [-170, -40], [50, 128], [-27, -50.5], [28, -3.8], [139, -131]]) logs(x, z);
for (const [x, z, n] of [[-123.5, 34, 3], [-103.5, 74.5, 2], [30.5, -38.5, 2], [139.5, 32, 3], [153, 57, 3], [128, 62, 2], [-48, 12, 2], [-151, 43.5, 3]]) drums(x, z, n, 1);

// Lugares nuevos entre las bases y el centro, y sobre las huellas de afuera.
// Los Álamos y La Herrería: dos caseríos a mitad de camino de cada base.
for (const s of [-1, 1]) {
  const X = 239 * s;
  house(X - 13 * s, -48, 11, 8, 2, s > 0 ? 2 : 0);
  house(X + 6 * s, -44, 10, 8, 1, s > 0 ? 0 : 1);
  house(X - 15 * s, -72, 12, 8, 1, s > 0 ? 3 : 2);
  house(X + 5 * s, -74, 11, 9, 2, s > 0 ? 1 : 3);
  add('barn', X + 25 * s, -62, 11, 9, 4.7);
  barrier(X - 4 * s, -58, 6, true, s > 0 ? 'bags' : 'wall');
  barrier(X - 24 * s, -58, 7, true, 'wall');
  barrier(X + 14 * s, -33, 9, false, 'wall');
  barrier(X - 6 * s, -88, 8, false, s > 0 ? 'wall' : 'bags');
  add('case', X + 14 * s, -58, 1.8, 1.5, 1.35);
  lamp(X - 4 * s, -66), bench(X - 1.5 * s, -51, false), logs(X + 15 * s, -72), drums(X + 17 * s, -50, 3, 1);
  // Puesto adelantado del otro lado del camino.
  add('tower', 246 * s, 44, 3.6, 3.6, 6.6, s > 0 ? 1 : 0);
  barrier(238 * s, 40, 7, true, 'bags', 1.15), barrier(246 * s, 52, 8, false, 'bags', 1.15), barrier(254 * s, 42, 6, true, 'bags', 1.15);
  add('case', 241 * s, 47, 1.9, 1.5, 1.35), add('container', 262 * s, 56, 12.1, 2.5, 2.58, s > 0 ? 0 : 1);
}
// El aserradero (norte) y la estancia (sur).
add('barn', -14, 172, 16, 10, 5.2), add('barn', 12, 158, 11, 9, 4.6);
house(16, 176, 12, 8, 2, 0), house(-8, 153, 10, 7, 1, 1);
for (const [x, z] of [[0, 165], [4, 169], [-1, 171], [-22, 160], [26, 164], [6, 182]]) logs(x, z);
barrier(-28, 170, 9, true, 'wall'), barrier(30, 156, 8, true, 'wall'), barrier(2, 146, 9, false, 'bags'), add('case', 22, 160, 1.8, 1.5, 1.35), add('container', -32, 156, 2.5, 9, 2.55, 0), drums(-3, 178, 3, 1);
house(-14, -176, 13, 8, 2, 3), house(6, -160, 11, 8, 1, 2), add('barn', 13, -180, 14, 10, 5), add('silo', 24, -172, 4, 4, 9), add('silo', 24, -166.5, 3.6, 3.6, 7.6);
barrier(-28, -166, 9, true, 'wall'), barrier(-6, -190, 11, false, 'wall'), barrier(28, -156, 8, true, 'bags'), barrier(-14, -153, 8, false, 'wall');
for (let i = 0; i < 6; i++) add('hay', -2 + (i % 3) * 2.2, -172 - (i > 2 ? 2.4 : 0), 1.65, 1.8, 1.58);
lamp(-4, -166), bench(-10, -169.6, false), planter(8, -154.8), add('case', 19, -160, 1.8, 1.4, 1.3);

// Small outlying farms and isolated positions along the parallel tracks.
for (const [x, z, sign] of [
  [-163, -48, -1],
  [148, -137, 1],
  [60, 132, 1],
  [-45, -137, -1],
  [-199, 130, 1],
  [214, 83, -1],
  [-268, 158, 1],
  [262, -164, -1],
  [286, 176, 1],
  [-282, -158, -1],
  [118, 176, 1],
  [-122, -178, -1],
]) {
  const style = Math.floor(rand() * 4);
  house(x, z, 11, 7, 1 + Number(rand() > 0.6), style);
  add('barn', x - 17, z - 6 * sign, 13, 9, 4.8);
  add('silo', x - 8.3, z - 1 * sign, 3.8, 3.8, 9.4);
  barrier(x - 5, z + 10 * sign, 13);
  barrier(x + 12, z + 4 * sign, 9, true);
  for (let i = 0; i < 4; i++) add('hay', x - 3 + i * 2, z - 9 * sign, 1.6, 1.8, 1.56);
}
for (let x of [-318, -292, -264, -202, -167, -90, -60, 60, 90, 167, 202, 264, 292, 318]) {
  const s = x < 0 ? -1 : 1;
  const z = road(x);
  for (let j of [-1, 1]) {
    const u = z + j * (13 + rand() * 6);
    barrier(x, u, 7, true, j * s > 0 ? 'bags' : 'wall', 1.13);
    if (rand() > 0.36) add('case', x + 2 * s, u, 1.8, 1.4, 1.34);
    const f = flank(x + 6, j) + j * 10;
    if (abs(f - z) > 27) barrier(x + 6, f, 5, true, 'concrete', 1.04);
  }
}
// Roadside power line. The visual cable connects these poles, including gaps.
for (let x = -378; x <= 380; x += 24)
  add('pole', x, abs(x) > site.base - 44 ? -12 : road(x) - 9.5, 0.34, 0.34, 8.5, 0, 0.8);
const exitLane = (x, z, d) => abs(x) > site.base - 50 && abs(abs(z) - 7.5) < d * 0.5 + 2;
for (let i = 0; i < 236; i++) {
  const x = rand() * 806 - 403,
    z = rand() * 552 - 276;
  const w = 1.5 + rand() * 4,
    d = w * (0.65 + rand() * 0.42);
  if (!exitLane(x, z, d) && roadDistance(x, z) > 4.4 + max(w, d) * 0.65)
    add('rock', x, z, w, d, 0.48 + w * rand() * 0.54, 0, 1.3);
}
// Trees cluster in hedgerows, along lanes, and on the outer slopes.
function plant(x, z, kind, scale) {
  if (abs(x) > 406 || abs(z) > 283 || roadDistance(x, z) < 5 || exitLane(x, z, 1)) return false;
  const h = (kind === 0 ? 10.8 : kind === 1 ? 15.5 : 14.5) * scale;
  const w = (kind === 0 ? 0.6 : 0.44) * scale;
  return add('tree', x, z, w, w, h, kind, kind === 2 ? 2.9 : 4.2);
}
for (let i = 0; i < 98; i++) {
  const x = rand() * 784 - 392,
    z = rand() * 540 - 270;
  const kind = abs(z) > 188 ? 1 : rand() > 0.3 ? 0 : 2;
  for (let j = 0; j < 12; j++) {
    const a = rand() * 6.2832,
      r = rand() * 25;
    plant(x + cos(a) * r, z + sin(a) * r, rand() > 0.22 ? kind : 0, 0.65 + rand() * 0.67);
  }
}
for (let i = 0; i < 122; i++) {
  const x = rand() * 780 - 390;
  plant(x, road(x) + (rand() > 0.5 ? 1 : -1) * (7 + rand() * 12), rand() > 0.6 ? 2 : 0, 0.69 + rand() * 0.49);
}
for (const x of [-332, -320, -311, -285, 285, 311, 320, 332]) {
  plant(x, road(x) + (x > 0 ? 1 : -1) * 12, 2, 0.94);
}
}

// ---------- Quebrada Roja ----------
// El pueblo es igual mirado desde los dos bandos: cada construcción se repite girada media vuelta.
// Una construcción de adobe se arma con piezas: las mismas cajas frenan balas y soldados y se dibujan.
//   m: material (ver world.js); c: color; solid: qué es para la física (nada = solo adorno).
function town() {
  const EARTH = [0xd9a878, 0xe6c08e, 0xc98f64, 0xe9d2ae, 0xd7b48c, 0xbf8560],
    PAINT = [0x3f7f8c, 0x2f6b57, 0x8c4a35, 0x3d5f8a, 0x7a6a3a];
  const WALL = 3.1,
    T = 0.34,
    SLAB = 0.24;
  const CLOTHS = [0x9c3b2c, 0x2f5f6e, 0xb8862f, 0x5d6b3a];
  function adobe(x, z, w, d, { type = 1, stair = 'w', flip = 1, tone = 0 } = {}) {
    if (!clear(x, z, w + 0.4, d + 0.4, 0.3)) return false;
    const hw = w / 2,
      hd = d / 2,
      ruin = type === 0,
      rnd = seeded(((x * flip + 400) * 131 + (z * flip + 400) * 977) | 0);
    let lo = Infinity,
      hi = -Infinity;
    for (const [i, j] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const h = height(x + i * hw, z + j * hd);
      (lo = min(lo, h)), (hi = max(hi, h));
    }
    const base = lo - 0.25,
      top = hi + 0.1,
      color = EARTH[tone % EARTH.length],
      paint = PAINT[(rnd() * PAINT.length) | 0],
      parts = [],
      list = [];
    // Coordenadas propias de la casa: flip = -1 la gira media vuelta.
    const put = (m, lx, y, lz, pw, ph, pd, c, solid) => {
      if (pw < 0.03 || ph < 0.03 || pd < 0.03) return;
      const o = { x: x + lx * flip, y, z: z + lz * flip, w: pw, h: ph, d: pd };
      parts.push({ ...o, m, c });
      if (solid) solids.push({ ...o, kind: solid, house: list }), list.push(solids.at(-1));
    };
    const furn = (k, lx, y, lz, yaw = 0, s = 1, c) => prop(k, x + lx * flip, y, z + lz * flip, yaw + (flip < 0 ? Math.PI : 0), s, c);
    const block = (lx, y, lz, pw, ph, pd, kind = 'housecover') => (solids.push({ x: x + lx * flip, y, z: z + lz * flip, w: pw, h: ph, d: pd, kind, house: list }), list.push(solids.at(-1)));
    const room = (a, b, c0, c1, y0, y1) => ({ x0: x + min(a * flip, b * flip), x1: x + max(a * flip, b * flip), z0: z + min(c0 * flip, c1 * flip), z1: z + max(c0 * flip, c1 * flip), y0, y1 });
    let holeId = 0;
    // Pared a lo largo de x (o de z) con vanos: [centro, ancho, desde, hasta].
    const wall = (along, at, a, b, y, h, holes, c = color, t = T) => {
      const seg = (u, v, y0, y1) => {
        const mid = (u + v) / 2,
          len = v - u;
        along ? put(16, mid, y0, at, len, y1 - y0, t, c, 'housewall') : put(16, at, y0, mid, t, y1 - y0, len, c, 'housewall');
      };
      let u = a;
      for (const [cc, ww, y0, y1] of holes.sort((p, q) => p[0] - q[0])) {
        seg(u, cc - ww / 2, y, y + h);
        if (y0 > 0) seg(cc - ww / 2, cc + ww / 2, y, y + y0);
        if (y1 < h) seg(cc - ww / 2, cc + ww / 2, y + y1, y + h);
        u = cc + ww / 2;
        // Dintel de madera y marcos.
        const lint = (o, l, yy, hh, dep) => (along ? put(5, o, yy, at, l, hh, dep, 0x6d4f35) : put(5, at, yy, o, dep, hh, l, 0x6d4f35));
        lint(cc, ww + 0.36, y + y1 - 0.02, 0.14, t + 0.06);
        if (y0 > 0) lint(cc, ww + 0.16, y + y0 - 0.05, 0.07, t + 0.14);
        else for (const s of [-1, 1]) lint(cc + s * (ww / 2 - 0.04), 0.09, y, y1, t + 0.05);
        if (t === T) {
          const X = x + (along ? cc : at) * flip,
            Z = z + (along ? at : cc) * flip;
          if (y0 > 0) (holeId++ * 7 + tone) % 5 && pane(X, y + y0 + 0.02, Z, ww - 0.06, y1 - y0 - 0.05, along);
          else door(X, y + 0.01, Z, ww - 0.12, y1 - 0.05, along, (Math.sign(at) || 1) * flip, paint);
        }
        // Postigos abiertos contra la pared, pintados.
        if (y0 > 0 && rnd() < 0.75) {
          const outer = Math.sign(at) || 1;
          for (const s of [-1, 1]) {
            const o = cc + s * (ww * 0.75 + 0.03);
            along ? put(5, o, y + y0, at + outer * (t / 2 + 0.03), ww / 2, y1 - y0, 0.05, paint) : put(5, at + outer * (t / 2 + 0.03), y + y0, o, 0.05, y1 - y0, ww / 2, paint);
          }
        }
      }
      seg(u, b, y, y + h);
    };
    const DOOR = [1.5, 0, 2.3],
      WIN = [1.15, 1.0, 2.05];
    const hole = (c, k) => [c, ...k];
    // Piso y zócalo.
    put(17, 0, base, 0, w, top - base, d, 0xb9a083, 'housefloor');
    put(3, 0, base, 0, w + 0.14, top - base + 0.22, d + 0.14 - 0.0, 0, null);
    parts.pop(); // el zócalo va por tramos, para no tapar las puertas
    const jag = (i) => (ruin ? WALL * (0.38 + 0.6 * abs(sin(i * 2.7 + tone * 1.9))) : WALL);
    if (ruin) {
      // Ruina: paredes a distinta altura, sin techo, con escombros adentro.
      const cut = (along, at, a, b, i0) => {
        const n = 4,
          len = (b - a) / n;
        for (let i = 0; i < n; i++) {
          if ((i + i0) % 5 === 2) continue; // boquete
          const h = jag(i + i0),
            mid = a + len * (i + 0.5);
          along ? put(16, mid, top, at, len, h, T, color, 'housewall') : put(16, at, top, mid, T, h, len, color, 'housewall');
          if (h < WALL * 0.8) (along ? put(16, mid + len * 0.2, top, at, len * 0.35, h + 0.22, T, color, 'housewall') : put(16, at, top, mid - len * 0.2, T, h + 0.22, len * 0.35, color, 'housewall'));
        }
      };
      cut(true, hd - T / 2, -hw, hw, 0);
      cut(true, -hd + T / 2, -hw, hw, 3);
      cut(false, -hw + T / 2, -hd + T, hd - T, 1);
      cut(false, hw - T / 2, -hd + T, hd - T, 4);
      put(16, w * 0.12, top, 0, T, jag(6), d * 0.42, color, 'housewall');
      for (let i = 0; i < 9; i++) {
        const s = 0.35 + rnd() * 0.75;
        const rx = (rnd() - 0.5) * (w - 2),
          rz = (rnd() - 0.5) * (d - 2);
        furn('escombros', rx, top, rz, i * 1.7, s * 0.78, i % 3 ? color : 0xa99a86);
        if (s > 0.75) block(rx, top, rz, s * 1.1, s * 0.42, s * 0.8);
      }
      for (let i = 0; i < 3; i++) put(5, (rnd() - 0.5) * (w - 3), top + 0.1 + i * 0.12, (rnd() - 0.5) * 2, 3 + rnd() * 2, 0.16, 0.18, 0x5b4431);
    } else {
      // Planta baja: puertas al frente y al fondo, ventanas en todos lados y un tabique.
      const side = w > 10.5 ? [hole(-hw * 0.62, WIN), hole(hw * 0.55, WIN)] : [hole(hw * 0.5, WIN)];
      wall(true, hd - T / 2, -hw, hw, top, WALL, [hole(-hw * 0.18, DOOR), ...side]);
      wall(true, -hd + T / 2, -hw, hw, top, WALL, [hole(hw * 0.2, DOOR), hole(-hw * 0.5, WIN)]);
      wall(false, stair === 'w' ? hw - T / 2 : -hw + T / 2, -hd + T, hd - T, top, WALL, [hole(-hd * 0.35, WIN), hole(hd * 0.42, WIN)]);
      wall(false, stair === 'w' ? -hw + T / 2 : hw - T / 2, -hd + T, hd - T, top, WALL, [hole(hd * 0.05, WIN)]);
      wall(false, hw * 0.02, -hd + T, hd - T, top, WALL, [hole(-hd * 0.3, [1.4, 0, 2.25])], 0xe4d6bd, 0.22);
      // Muebles: mesa volcada como barricada, estante, horno de barro, catre, bolsas y rincón de té.
      const px = hw * 0.02;
      furn('volcada', -hw * 0.55, top, -hd * 0.42, 0), block(-hw * 0.55, top, -hd * 0.42, 1.55, 0.86, 0.3);
      furn('estante', px + 0.11 + 0.23, top, hd * 0.38, TURN), block(px + 0.34, top, hd * 0.38, 0.4, 1.84, 1.3);
      furn('alfombra', -hw * 0.48, top + 0.006, hd * 0.36, 0.05, 0.95, [0x9c3b2c, 0x2f5f6e, 0x8a5a2a][tone % 3]);
      furn('ratona', -hw * 0.48, top + 0.02, hd * 0.36, 0.3);
      for (let i = 0; i < 4; i++) furn('almohadon', -hw * 0.48 + 0.85 * cos(i * 1.57 + 0.6), top + 0.02, hd * 0.36 + 0.72 * sin(i * 1.57 + 0.6), i * 1.57, 1, CLOTHS[(i + tone) % 4]);
      furn('bolsas', hw * 0.66, top, -hd * 0.66, 0.2), block(hw * 0.66, top, -hd * 0.66, 0.95, 0.72, 0.8);
      furn('catre', hw - T - 0.55, top, hd * 0.05, TURN, 1, tone % 4), block(hw - T - 0.55, top, hd * 0.05, 0.92, 0.46, 1.95);
      furn('horno', -hw + T + 0.52, top, -hd + T + 0.52, Math.PI / 4), block(-hw + T + 0.52, top, -hd + T + 0.52, 0.9, 0.95, 0.9);
      furn('tinaja', px - 0.42, top, hd - T - 0.42, tone, 1, 0xb4643c), furn('tinaja', px - 0.44, top, hd - T - 0.95, 1 + tone, 0.72, 0xc98352);
      furn('lampara', -hw * 0.48, top + WALL - 0.1, 0), furn('lampara', hw * 0.5, top + WALL - 0.1, 0);
      furn('tapiz', px - 0.125, top + 1.0, hd * 0.42, -TURN, 1, [0x8c2f28, 0x2c4e6b, 0xa8752f][tone % 3]);
      furn('cajon', hw * 0.4, top, -hd + T + 0.36, 0.12, [0.62, 0.5, 0.5]);
      for (const [a, b] of [[-hw + T, px - 0.11], [px + 0.11, hw - T]]) rooms.push(room(a, b, -hd + T, hd - T, top, top + WALL));
      inside.push({ x, z, w, d });
      // Losa, vigas a la vista y techo transitable con pretil.
      const deck = top + WALL,
        roof = deck + SLAB;
      put(17, 0, deck, 0, w, SLAB, d, 0xcdb592, 'slab');
      for (let i = 0; i < Math.floor(w / 1.25); i++) {
        const bx = -hw + 0.7 + i * 1.25;
        put(5, bx, deck - 0.17, 0, 0.15, 0.17, d + 0.75, 0x6a4c33), (parts.at(-1).beam = true);
      }
      // Escalera por afuera: escalones macizos hasta la terraza.
      const sx = stair === 'w' ? -1 : 1,
        SW = 1.25,
        cx = sx * (hw + SW / 2),
        ground = min(height(x + cx * flip, z - hd * 0.9 * flip), height(x + cx * flip, z + hd * 0.5 * flip)),
        rise = roof - ground,
        n = Math.ceil(rise / 0.295),
        run = 0.36,
        end = hd - 0.1;
      const start = end - 1.2 - n * run;
      for (let i = 0; i < n - 1; i++) {
        const yTop = ground + (rise * (i + 1)) / n;
        put(17, cx, ground - 0.4, start + (i + 0.5) * run, SW, yTop - ground + 0.4, run + 0.01, 0xc9ad88, 'housefloor');
      }
      put(17, cx, ground - 0.4, end - 0.6, SW, rise + 0.4, 1.25, 0xc9ad88, 'housefloor');
      // Pretil, con el paso libre donde llega la escalera.
      const PH = 0.92,
        PT = 0.26,
        gap = [end - 1.2, end - 0.05];
      const par = (px, pz, pw, pd) => put(16, px, roof, pz, pw, PH, pd, color, 'housewall');
      par(0, hd - PT / 2, w, PT);
      par(0, -hd + PT / 2, w, PT);
      par(-sx * (hw - PT / 2), 0, PT, d - 2 * PT);
      par(sx * (hw - PT / 2), (-hd + PT + gap[0]) / 2, PT, gap[0] + hd - PT);
      // Baranda del descanso.
      put(16, cx, roof, end + 0.02, SW, PH, 0.2, color, 'housewall');
      put(16, sx * (hw + SW - 0.1), roof, end - 0.6, 0.2, PH, 1.25, color, 'housewall');
      let peak = roof;
      if (type === 2) {
        // Cuarto alto, retirado sobre media terraza.
        const uw = w * 0.52,
          ux = -sx * (hw - uw / 2),
          uh = 2.75,
          near = ux + (sx * uw) / 2;
        wall(true, hd - T / 2 - 0.02, ux - uw / 2, ux + uw / 2, roof, uh, [hole(ux, WIN)]);
        wall(true, -hd + T / 2 + 0.02, ux - uw / 2, ux + uw / 2, roof, uh, [hole(ux + 0.4, WIN)]);
        wall(false, near - (sx * T) / 2, -hd + T, hd - T, roof, uh, [hole(-hd * 0.1, DOOR), hole(hd * 0.52, WIN)]);
        wall(false, -sx * (hw - T / 2 - 0.02), -hd + T, hd - T, roof, uh, [hole(-hd * 0.3, WIN), hole(hd * 0.4, WIN)]);
        put(17, ux, roof + uh, 0, uw + 0.3, 0.2, d + 0.3, 0xcdb592, 'slab');
        for (let i = 0; i < 4; i++) put(5, ux - uw / 2 + 0.5 + (i * (uw - 1)) / 3, roof + uh - 0.15, 0, 0.13, 0.15, d + 0.7, 0x6a4c33), (parts.at(-1).beam = true);
        furn('volcada', ux, roof, hd * 0.1, 0.0), block(ux, roof, hd * 0.1, 1.55, 0.86, 0.3);
        furn('catre', ux, roof, -hd + T + 0.6, 0, 1, (tone + 1) % 4), block(ux, roof, -hd + T + 0.6, 1.95, 0.46, 0.92);
        furn('alfombra', ux, roof + 0.006, -hd * 0.2, 0.1, 0.6, CLOTHS[(tone + 2) % 4]);
        rooms.push(room(ux - uw / 2 + T, ux + uw / 2 - T, -hd + T, hd - T, roof, roof + uh));
        inside.push({ x: x + ux * flip, z, w: 0, d: 0 });
        peak = roof + uh + 0.2;
      }
      // Tanque de agua, antena y equipo de aire: la vida arriba de los techos.
      const tx = type === 2 ? -sx * hw * 0.55 : -sx * hw * 0.5;
      furn('tanque', tx, peak, -hd * 0.4, tone), block(tx, peak, -hd * 0.4, 1.1, 1.25, 1.1);
      put(0, -sx * hw * 0.2, peak, hd * 0.3, 0.05, 2.1, 0.05, 0x3e3c38);
      for (const k of [0, 0.35, 0.7]) put(0, -sx * hw * 0.2, peak + 1.3 + k, hd * 0.3, 0.9 - k * 0.7, 0.03, 0.03, 0x3e3c38);
      furn('aire', -hw * 0.75, top + 2.25, -hd - 0.22, Math.PI);
      // Escalones frente a las puertas donde el terreno queda bajo.
      for (const [dx, sgn] of [[-hw * 0.18, 1], [hw * 0.2, -1]]) {
        const low = min(...[0.15, 0.7, 1.2].map((q) => height(x + dx * flip, z + sgn * (hd + q) * flip))),
          rise = top - low,
          count = Math.ceil(rise / 0.24) - 1;
        for (let i = 0; i < count; i++) {
          const yy = top - (rise * (i + 1)) / (count + 1);
          put(17, dx, low - 0.3, sgn * (hd + (i + 0.5) * 0.4), 1.9, yy - low + 0.3, 0.4, 0xc9ad88, 'housefloor');
        }
      }
      // Banda pintada al pie y toldo sobre la puerta del frente.
      if (rnd() < 0.55) for (const s of [-1, 1]) put(1, 0, top + 0.001, s * (hd + 0.004), 0, 0, 0, paint);
      const cloth = [0xa8432f, 0x2f6a76, 0xc9973f, 0x6d7a45][(rnd() * 4) | 0];
      if (rnd() < 0.8) {
        put(22, -hw * 0.18, top + 2.55, hd + 0.75, 2.5, 0.05, 1.5, cloth);
        for (const s of [-1, 1]) put(0, -hw * 0.18 + s * 1.2, base, hd + 1.42, 0.06, top + 2.55 - base, 0.06, 0x4a3b2c);
      }
      // Alfombra colgada del pretil.
      if (rnd() < 0.6) put(22, hw * 0.45, roof - 0.55, hd + 0.02, 1.5, 1.5, 0.04, [0x8c2f28, 0x2c4e6b, 0xa8752f][(rnd() * 3) | 0]);
    }
    objects.push({ kind: 'adobe', x, z, w, d, y: top, h: ruin ? WALL : WALL + SLAB + 0.92, base: lo, parts, variant: type, phase: rand() });
    return true;
  }
  const CLOTH = [0xb0402c, 0x2f6f7d, 0xd0a045, 0x76804a, 0x8d5a86];
  const stall = (x, z, i, flip) =>
    kit('stall', x, z, 3.2, 2.4, [
      ['puesto', 0, 0, 0, 0, 1, CLOTH[i % 5]], ['#', 0, 0, 0.55, 2.9, 0.95, 0.75, 0, 'housecover'],
      ...[[-0.98, 0xd98a2b], [-0.33, 0xb4402f], [0.33, 0x7f8f3a], [0.98, 0xd9b04c]].map(([a, c]) => ['frutas', a, 0.93, 0.52, i, 1, c]),
      ['cajon', -1.0, 0, -0.65, 0.1, [0.8, 0.6, 0.7]], ['#', -1.0, 0, -0.65, 0.8, 0.6, 0.7, 0, 'housecover'], ['bolsas', 0.95, 0, -0.7, 0.4, 0.8],
    ], flip);
  // Auto quemado: chapa curva, sin vidrios, apoyado sobre las llantas.
  const car = (x, z, side, c, flip) => {
    const size = (a, b) => (side ? [b, a] : [a, b]),
      p = (a, y, la, h, lb) => {
        const [lx, lz] = size(a, 0),
          [pw, pd] = size(la, lb);
        return ['#', lx, y, lz, pw, h, pd, 0, 'metalbox'];
      },
      L = size(4.1, 1.75);
    return kit('car', x, z, L[0], L[1], [['auto', 0, 0, 0, side ? Math.PI : -TURN, 1, c], p(0, 0.1, 4.05, 0.68, 1.62), p(0.22, 0.78, 2.1, 0.5, 1.3)], flip);
  };
  const both = (f) => (f(1), f(-1));
  const homes = [
    // x, z, ancho, fondo, tipo (0 ruina, 1 casa, 2 con cuarto alto), lado de la escalera
    [-35, -17, 12, 10, 2, 'w'], [-15.5, -23, 10, 9, 1, 'e'], [-36, -37, 11, 9, 1, 'e'], [-15, -42, 13, 11, 0, 'w'], [-34.5, -57, 12, 10, 2, 'e'], [-14.5, -62, 10, 9, 1, 'w'],
    [-34, 17.5, 11, 10, 1, 'w'], [-16.5, 23, 10, 9, 2, 'e'], [-35, 38, 12, 11, 0, 'w'], [-15, 42, 11, 10, 1, 'w'], [-36, 60, 10, 9, 1, 'e'], [-14.5, 62, 12, 10, 2, 'e'],
    [-61, -23, 11, 10, 1, 'w'], [-80, -25, 11, 9, 2, 'e'], [-61.5, -44, 12, 10, 2, 'w'], [-80.5, -46, 10, 10, 1, 'e'], [-63, -63, 11, 9, 0, 'w'], [-81, -65, 11, 9, 1, 'w'],
    [-60, 13, 10, 9, 1, 'e'], [-57.5, 34, 9.5, 10, 1, 'e'], [-60, 58, 11, 10, 2, 'w'], [-80, 62, 12, 9, 1, 'e'],
    // Barrios de afuera: dos entre la base y el pueblo y dos sobre la huella larga.
    [-184, -38, 11, 10, 1, 'e'], [-208, -40, 10, 9, 2, 'w'], [-186, -64, 12, 10, 1, 'w'], [-209, -65, 11, 9, 0, 'w'],
    [-186, 34, 10, 9, 1, 'w'], [-210, 36, 12, 10, 1, 'e'], [-188, 59, 11, 9, 2, 'e'], [-211, 60, 10, 9, 0, 'w'],
    [-24, -134, 11, 10, 2, 'w'], [-48, -132, 10, 9, 1, 'e'], [-62, -154, 11, 9, 0, 'w'], [-26, -158, 12, 10, 1, 'e'], [18, -138, 11, 9, 1, 'e'], [40, -150, 10, 10, 1, 'w'],
    [-108, -28, 11, 10, 1, 'e'], [-109, 14, 11, 9, 2, 'w'], [-107, 45, 11, 10, 0, 'w'], [-126, -52, 12, 10, 1, 'w'], [-131, 34, 10, 9, 1, 'e'], [-128, -8, 9.5, 9, 0, 'w'],
  ];
  homes.forEach(([x, z, w, d, type, stair], i) => both((f) => adobe(x * f, z * f, w, d, { type, stair, flip: f, tone: (i * 7 + 2) % 6 })));
  // Mercado: fuente en el medio y puestos alrededor, con pasos abiertos a las cuatro calles.
  kit('fountain', 6.8, 0, 4.4, 4.4, [['fuente', 0, 0, 0],
    ...[-1, 1].flatMap((q) => [['#', 0, 0, q * 1.95, 1.9, 0.72, 0.36, 0, 'housecover'], ['#', q * 1.95, 0, 0, 0.36, 0.72, 1.9, 0, 'housecover']]),
    ...[-1, 1].flatMap((i) => [-1, 1].map((j) => ['#', i * 1.32, 0, j * 1.32, 0.86, 0.72, 0.86, 0, 'housecover'])),
    ['#', 0, 0, 0, 3.4, 0.4, 3.4, 0, 'housefloor'], ['#', 0, 0, 0, 0.8, 1.5, 0.8, 0, 'housecover'], ['#', 0, 1.5, 0, 1.4, 0.2, 1.4, 0, 'housecover'],
  ]);
  both((f) => {
    stall(-9.5 * f, 9.5 * f, f > 0 ? 0 : 3, f);
    stall(-4.6 * f, 12.6 * f, f > 0 ? 1 : 4, f);
    stall(8.6 * f, 11.2 * f, 2, f);
    stall(-10 * f, -11 * f, f > 0 ? 4 : 1, f);
    add('case', -7 * f, -5 * f, 1.5, 1.3, 1.15);
    add('hay', 12.5 * f, 6.2 * f, 1.5, 1.6, 1.4);
    // Zona alta: tapias, bolsas y cajones para llegar a cubierto.
    barrier(-66 * f, 47 * f, 8, false, 'wall', 1.5);
    barrier(-70 * f, 24 * f, 7, false, 'wall', 1.3);
    barrier(-84 * f, 27 * f, 5, false, 'bags', 1.15);
    barrier(-70 * f, 36 * f, 5, true, 'bags', 1.1);
    barrier(-87 * f, 42 * f, 6, true, 'wall', 1.35);
    barrier(-78 * f, 51 * f, 6, false, 'bags', 1.1);
    add('case', -73 * f, 43 * f, 1.8, 1.5, 1.3);
    add('case', -84.5 * f, 34 * f, 1.7, 1.4, 1.25);
    drums(-81.5 * f, 46.5 * f, 3, f);
    drums(-52.5 * f, 24 * f, 2, f);
    drums(-26 * f, -29.5 * f, 3, f);
    drums(-101 * f, 5.5 * f, 3, f);
    // Autos quemados y volcados en las calles.
    car(-25 * f, -8.8 * f, false, 0x7c5a3c, f);
    car(-70.5 * f, -13 * f, false, 0x4e6166, f);
    car(-44 * f, 31 * f, true, 0x8a8275, f);
    car(-52 * f, -52 * f, true, 0x6b3a2c, f);
    car(-118 * f, 1 * f, false, 0x57503f, f);
    // Calles: tapias bajas y barricadas que cortan las líneas de tiro largas.
    barrier(-45 * f, -28 * f, 5, true, 'wall', 1.35);
    barrier(-24.5 * f, 33 * f, 6, true, 'wall', 1.5);
    barrier(-25 * f, 52 * f, 7, true, 'wall', 1.5);
    barrier(-25.5 * f, -48 * f, 6, true, 'wall', 1.45);
    barrier(-71 * f, -35 * f, 7, true, 'wall', 1.5);
    barrier(-49.5 * f, 47 * f, 4, false, 'bags', 1.1);
    barrier(-50.5 * f, -33 * f, 4, false, 'bags', 1.1);
    barrier(-3.6 * f, 31 * f, 3.4, false, 'bags', 1.1);
    barrier(3.6 * f, 47 * f, 3.4, false, 'concrete', 1.02);
    barrier(-95 * f, -10 * f, 5, true, 'concrete', 1.02);
    barrier(-94.5 * f, 26 * f, 5, true, 'bags', 1.1);
    barrier(-99 * f, -42 * f, 8, true, 'wall', 1.4);
    barrier(-118 * f, 24 * f, 8, false, 'wall', 1.4);
    // Los barrios nuevos también tienen cubiertas en sus calles.
    for (const [x, z, l, v, k] of [[-197, -51, 5, true, 'bags'], [-172, -50, 7, true, 'wall'], [-198, 47, 5, true, 'wall'], [-173, 46, 6, true, 'bags'], [-222, 10, 7, true, 'wall'], [-240, -34, 8, false, 'wall'], [-238, 44, 7, true, 'concrete'],
      [-37, -145, 5, true, 'bags'], [-2, -146, 7, true, 'wall'], [-78, -140, 7, true, 'wall'], [-100, -120, 8, false, 'wall'], [-130, -140, 6, true, 'bags'], [60, -140, 7, true, 'wall'], [100, -128, 7, false, 'bags'], [150, -120, 7, true, 'wall'], [-160, -110, 7, false, 'concrete']])
      barrier(x * f, z * f, l, v, k, k === 'wall' ? 1.4 : k === 'bags' ? 1.12 : 1.02);
    add('case', -199 * f, -78 * f, 1.8, 1.5, 1.3), add('case', -8 * f, -128 * f, 1.8, 1.5, 1.3), add('case', -120 * f, 140 * f, 1.7, 1.4, 1.25);
    drums(-172 * f, 32 * f, 3, f), drums(-36 * f, -122 * f, 3, f), drums(-196 * f, -28 * f, 2, f);
    car(-222 * f, 22 * f, true, 0x5d4a3a, f), car(-10 * f, -112 * f, false, 0x6a6f63, f), car(-140 * f, -96 * f, false, 0x7a3f2c, f);
    add('container', -262 * f, 78 * f, 12.1, 2.5, 2.58, 0), add('silo', -228 * f, -82 * f, 4, 4, 8.6), add('tower', -150 * f, 128 * f, 3.6, 3.6, 6.6, f > 0 ? 0 : 1);
    // Camino de cada base al pueblo.
    barrier(-150 * f, (road(-150) + 9) * f, 6, true, 'bags', 1.15);
    barrier(-152 * f, (road(-150) - 10) * f, 6, true, 'wall', 1.3);
    barrier(-262 * f, (road(-262) + 12) * f, 6, true, 'bags', 1.15);
    barrier(-256 * f, (road(-256) - 11) * f, 6, true, 'wall', 1.3);
    barrier(-172 * f, (road(-172) + 12) * f, 6, true, 'concrete', 1.04);
    barrier(-146 * f, 52 * f, 8, true, 'wall', 1.3);
    barrier(-143 * f, -60 * f, 8, true, 'wall', 1.3);
    add('case', -160 * f, (road(-160) - 14) * f, 1.8, 1.5, 1.35);
    add('container', -148 * f, 74 * f, 12.1, 2.5, 2.58, f > 0 ? 0 : 1);
    add('container', -140 * f, -84 * f, 2.5, 9, 2.55, f > 0 ? 1 : 0);
    add('barn', -168 * f, 92 * f, 13, 9, 4.6);
    add('silo', -157 * f, 96 * f, 4, 4, 8.4);
  });
  // Hitos que se ven de lejos: la torre del aljibe y la antena del fortín.
  add('silo', -78 - 9.5, 37 + 11, 4.6, 4.6, 9.6);
  add('radio', 78 + 10, -37 - 11, 4.1, 4.1, 27);
  add('tower', 78 - 8.6, -37 - 9.5, 3.6, 3.6, 6.6, 1);
  // Torre vigía de barro, con almenas: se ve desde todo el pueblo.
  kit('torre', 12.5, -15, 4.8, 4.8, [
    [16, 0, -0.3, 0, 4.8, 3.6, 4.8, 0xc98f64, 'housewall'], [16, 0, 3.3, 0, 4.3, 4.2, 4.3, 0xd9a878, 'housewall'], [16, 0, 7.5, 0, 3.9, 3.0, 3.9, 0xd9a878, 'housewall'],
    [17, 0, 3.2, 0, 4.95, 0.2, 4.95, 0xe6c79c], [17, 0, 7.4, 0, 4.5, 0.18, 4.5, 0xe6c79c], [17, 0, 10.5, 0, 4.5, 0.26, 4.5, 0xe6c79c, 'slab'],
    ...[-1.75, 0, 1.75].flatMap((q) => [[16, q, 10.76, 2.0, 0.75, 0.8, 0.42, 0xd9a878], [16, q, 10.76, -2.0, 0.75, 0.8, 0.42, 0xd9a878], [16, 2.0, 10.76, q, 0.42, 0.8, 0.75, 0xd9a878], [16, -2.0, 10.76, q, 0.42, 0.8, 0.75, 0xd9a878]]),
    ...[4.4, 8.4].flatMap((yy) => [[0, 0, yy, 0, 0.7, 1.35, yy < 5 ? 4.34 : 3.94, 0x17120d], [0, 0, yy, 0, yy < 5 ? 4.34 : 3.94, 1.35, 0.7, 0x17120d]]),
    ...[2.2, 6.6, 9.9].map((yy) => [5, 0, yy, 0, 5.3 - yy * 0.07, 0.16, 0.16, 0x5f4530]),
    ...[2.2, 6.6, 9.9].map((yy) => [5, 0, yy, 0, 0.16, 0.16, 5.3 - yy * 0.07, 0x5f4530]),
  ]);
  // Detalles contra las paredes: tinajas, bolsas, leña, escombros y ropa tendida entre casas.
  const pots = (x, z, f) => kit('pots', x, z, 1.5, 0.8, [['tinaja', -0.42, 0, 0, 0.3, 1, 0xb4643c], ['tinaja', 0.2, 0, 0.1, 1.4, 0.7, 0xc98352], ['tinaja', 0.55, 0, -0.16, 2.2, 0.52, 0x9a5a38], ['#', -0.42, 0, 0, 0.5, 0.72, 0.5, 0, 'housecover']], f);
  const sacks = (x, z, f) => kit('sacks', x, z, 1.7, 1.1, [['bolsas', -0.38, 0, 0, 0.1], ['bolsas', 0.48, 0, 0.06, 1.9, 0.9], ['#', 0.02, 0, 0, 1.5, 0.62, 0.74, 0, 'housecover']], f);
  const rubble = (x, z, f) => kit('rubble', x, z, 2.4, 1.8, [['escombros', 0, 0, 0, x], ['#', -0.4, 0, 0.1, 1.1, 0.42, 0.8, 0, 'housecover']], f);
  const cart = (x, z, f) => kit('cart', x, z, 1.7, 2.9, [['carro', 0, 0, 0], ['#', 0, 0.62, 0, 1.4, 0.55, 2.0, 0, 'housecover']], f);
  both((f) => {
    for (const [x, z] of [[-28.2, -15], [-53.5, -26], [-29, 24], [-73, -46], [-52, 60], [-9.4, 43], [-101, -30], [-66, 13]]) pots(x * f, z * f, f);
    for (const [x, z] of [[-9.6, -19.5], [-42.5, -36], [-41.6, 22], [-68.5, -41], [-86.8, -44], [-53, 54], [-103, 16]]) sacks(x * f, z * f, f);
    for (const [x, z] of [[-23, -46], [-28, 35], [-56, -66], [-100.5, 41], [-43, -27], [-71, -56], [-121, -14], [-7.6, 34]]) rubble(x * f, z * f, f);
    for (const [x, z] of [[-9, 17], [-54, 41], [-86, -31], [-22, -67]]) cart(x * f, z * f, f);
  });
  // Tendido eléctrico, rocas y vegetación rala.
  for (let q = -276; q <= 276; q += 24) {
    // Corrido si justo queda frente a una puerta.
    const z = road(q) + (q < 0 ? -6.4 : 6.4),
      x = q + (doors.some((d) => abs(d.x - q) < 1.6 && abs(d.z - z) < 2.6) ? (q < 0 ? 3 : -3) : 0);
    add('pole', x, z, 0.34, 0.34, 7.6, 0, 0.5);
  }
  const open = (x, z, d) => roadDistance(x, z) > 4.6 + d && !(abs(x) > site.base - 45 && abs(z) < 26);
  for (let i = 0; i < 285; i++) {
    const x = rand() * 806 - 403,
      z = rand() * 552 - 276,
      w = 1.4 + rand() * 4.6,
      d = w * (0.65 + rand() * 0.42);
    if (Math.hypot(x * 0.72, z * 1.25) > 96 && open(x, z, max(w, d) * 0.6)) add('rock', x, z, w, d, 0.5 + w * rand() * 0.6, 0, 1.2);
  }
  const palm = (x, z, k) => abs(x) < 404 && abs(z) < 281 && open(x, z, 0) && add('tree', x, z, 0.42 * k, 0.42 * k, 9.4 * k, 4, 1.9);
  for (const [x, z] of [[-11, 3.5], [-5.5, -9.5], [-66, 30.5], [-90, 33], [-69, 41], [-24, 9.5], [-44.5, 8], [-3.8, 53], [-54, -11], [-88, -9.5]]) both((f) => palm(x * f, z * f, 0.85 + rand() * 0.35));
  for (let i = 0; i < 46; i++) {
    const x = rand() * 780 - 390,
      z = rand() * 530 - 265;
    if (Math.hypot(x * 0.72, z * 1.25) < 100) continue;
    for (let j = 0; j < 6; j++) palm(x + (rand() - 0.5) * 20, z + (rand() - 0.5) * 20, 0.75 + rand() * 0.55);
  }
}

if (!coast && !city) scenery({ desert, height, road, flank, outer, roadDistance, solids, props, inside, crops, soil, points, base: site.base, seeded, add, prop, both: (f) => (f(1), f(-1)) });

// Techos reales de casas, graneros, hangares, silos, molino, campanario y torre (coinciden con world.js).
export function roofOf(b) {
  const { kind, x, y, z, w, d, h } = b,
    H = y + h;
  if (kind === 'house' || kind === 'houseroof' || kind === 'barn' || kind === 'hangar') {
    const rise = min(2.75, d * (kind === 'house' || kind === 'houseroof' ? 0.284 : kind === 'barn' ? 0.24 : 0.125));
    return { type: 'gable', x, z, hw: w * 0.5 + 0.39, hd: d * 0.5 + 0.34, base: H - 0.1, top: H + rise, eave: H };
  }
  if (kind === 'silo') return { type: 'cone', x, z, r: w * 0.54, rTop: 0.23, base: H, top: H + 1.35 };
  if (kind === 'mill') return { type: 'cone', x, z, r: 3.35, rTop: 0.09, base: H, top: H + 3.36 };
  if (kind === 'steeple') return { type: 'cone', x, z, r: 3.38, rTop: 0.14, base: H + 0.3, top: H + 7.9 };
  if (kind === 'tower') return { type: 'slab', x, z, hw: w * 0.5 + 0.46, hd: d * 0.5 + 0.46, base: H, top: H + 0.17 };
  return null;
}
export function roofTopAt(b, px, pz) {
  const rf = roofOf(b);
  if (!rf) return null;
  if (rf.type === 'gable') {
    if (abs(px - rf.x) > rf.hw || abs(pz - rf.z) > rf.hd) return null;
    const t = min(1, abs(pz - rf.z) / rf.hd);
    return rf.base + (rf.top - rf.base) * (1 - t);
  }
  if (rf.type === 'slab') {
    if (abs(px - rf.x) > rf.hw || abs(pz - rf.z) > rf.hd) return null;
    return rf.top;
  }
  const dist = Math.hypot(px - rf.x, pz - rf.z);
  if (dist > rf.r) return null;
  return rf.base + (rf.top - rf.base) * min(1, (rf.r - dist) / max(0.01, rf.r - rf.rTop));
}
export function chimneyOf(b) {
  if (b.kind !== 'house' && b.kind !== 'houseroof') return null;
  const rf = roofOf(b);
  return { x: b.x + b.w * 0.26, y: rf.top - 0.9, z: b.z + 0.55, w: 0.72, d: 0.69, h: 2.02, kind: 'chimney' };
}
export function chimneyCapOf(b) {
  if (b.kind !== 'house' && b.kind !== 'houseroof') return null;
  const rf = roofOf(b);
  return { x: b.x + b.w * 0.26, y: rf.top + 1.15, z: b.z + 0.55, w: 0.91, d: 0.82, h: 0.17, kind: 'chimney' };
}
export { CALLES, PLAZA, calzada, pavimento };
