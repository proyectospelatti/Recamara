// Shared, deterministic landscape. Coordinates and dimensions are in metres.
// Qué mapa se arma: en la página lo elige el jugador (o el servidor al entrar) y queda guardado;
// en Node, con --mapa=quebrada o la variable C17_MAPA. Cambiar de mapa recarga la página.
export const MAPS = {
  valle: {
    title: 'VALLE NORTE', note: 'Campo abierto, aldea y molino',
    points: [{ x: -135, z: 45, name: 'Molino' }, { x: 0, z: -30, name: 'Aldea' }, { x: 135, z: 45, name: 'Antena' }],
    labels: ['EL MOLINO', 'LA ALDEA', 'LA ANTENA'], base: 265,
  },
  quebrada: {
    title: 'QUEBRADA ROJA', note: 'Pueblo de adobe, callejones y terrazas',
    points: [{ x: -78, z: 37, name: 'Aljibe' }, { x: 0, z: 0, name: 'Mercado' }, { x: 78, z: -37, name: 'Fortín' }],
    labels: ['EL ALJIBE', 'EL MERCADO', 'EL FORTÍN'], base: 226,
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
const site = MAPS[mapId];
export const pointLabels = site.labels;
export const bounds = { x: 300, z: 210 };
export const bases = [
  { x: -site.base, z: 0 },
  { x: site.base, z: 0 },
];
export const points = site.points;
const parked = (back, z, extra) => bases.map((base, team) => ({ x: base.x + (team ? -back : back), z, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, ...extra }));
export const vehicles = [
  ...bases.flatMap((base, team) => [-7.5, 7.5].map((z) => ({ x: base.x + (team ? -10 : 10), z, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, kind: 0 }))),
  // Un blindado por bando, entre los dos 4×4.
  ...parked(12, 0, { kind: 1 }),
  ...parked(0, -9, { kind: 1, light: true }),
  // Un cuatriciclo táctico (ATV) por bando.
  ...parked(6, 5.5, { kind: 0, quad: true }),
  // Una camioneta con ametralladora pesada por bando, estacionada al costado, con la salida libre.
  ...parked(2, -24.5, { kind: 0, truck: true }),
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
export function height(x, z) {
  if (desert) {
    // Pueblo casi plano; alrededor, médanos y, en los bordes, las paredes de la quebrada.
    const out = ease((Math.hypot(x * 0.72, z * 1.25) - 88) / 62),
      crest = 1 - abs(sin(x * 0.021 + z * 0.043 + 0.7 * sin(z * 0.027)));
    const edge = max(0, max(abs(z) - 128, (abs(x) - 246) * 1.15)) * 0.014;
    return (
      0.42 * sin(x * 0.024 + z * 0.011) - 0.36 * cos(z * 0.031 - x * 0.012) + 0.1 * sin(x * 0.083 + z * 0.061) +
      out * (3.1 * crest * crest + 1.5 * sin(x * 0.017 - z * 0.024) + 0.8) +
      min(2, edge * edge) * (13 + 5 * sin(0.03 * x + 0.026 * z) + 3.5 * cos(x * 0.071 - z * 0.05)) +
      2
    );
  }
  const r = max(0, abs(z) - 80) * 0.0078;
  const s = max(0, abs(x) - 249) * 0.0125;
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

// The main track clips the edge of each capture circle. Two rougher tracks
// bypass the centre, leaving open approach routes for the vehicles.
export function road(x) {
  if (desert) return 7 * sin(x * 0.02) * ease((205 - abs(x)) / 60);
  let u = abs(x);
  return u < 135 ? -26 + 75 * ease(u / 135) : 49 - 49 * ease((u - 135) / 130);
}
// Calles que cruzan el pueblo de lado a lado (solo en la quebrada).
export const lanes = desert ? [-92, -48, 0, 48, 92] : [];
const LANE = 74;
export function flank(x, side) {
  if (desert) return road(x) + (side * (76 + 5 * cos(x * 0.03)) - road(x)) * ease((196 - abs(x)) / 74);
  return road(x) + (side * (106 + 12 * sin(x * 0.037 + side * 3.8)) - road(x)) * ease((244 - abs(x)) / 96);
}
export function laneDistance(x, z) {
  let d = 99;
  for (const l of lanes) d = min(d, Math.hypot(x - l, max(0, abs(z) - LANE)));
  return d;
}
export function roadDistance(x, z) {
  return min(abs(road(x) - z), abs(flank(x, 1) - z) + 1.7, abs(flank(x, -1) - z) + 1.7, laneDistance(x, z) + 1.4);
}

export const solids = [];
export const objects = [];
const protectedPoints = bases.concat(vehicles.slice(0,6), points);
export function clear(x, z, w, d, pad = 0) {
  for (const p of protectedPoints) {
    const dx = max(0, abs(x - p.x) - w * 0.5),
      dz = max(0, abs(z - p.z) - d * 0.5);
    if (dx * dx + dz * dz < 6.3 * 6.3) return false;
  }
  for (const o of solids)
    if (abs(o.x - x) < (o.w + w) * 0.5 + pad && abs(o.z - z) < (o.d + d) * 0.5 + pad) return false;
  return true;
}
function add(kind, x, z, w, d, h, variant = 0, pad = 0.25) {
  if (!clear(x, z, w, d, pad)) return false;
  const a = w * 0.5,
    b = d * 0.5,
    g = height(x, z);
  const y =
    min(g, height(x - a, z - b), height(x + a, z - b), height(x - a, z + b), height(x + a, z + b)) - 0.09;
  const o = { x, z, w, d, y, h: h + g - y, kind };
  solids.push(o);
  o.phase=rand(); objects.push({ ...o, kind, variant });
  return true;
}
const barrier = (x, z, length, vertical = false, kind = 'wall', h = 1.25) =>
  add(kind, x, z, vertical ? 0.66 : length, vertical ? length : 0.66, h);
const house = (x, z, w, d, floors = 1, style = 0) =>
  add('house', x, z, w, d, 3.35 + (floors - 1) * 2.88, style, 0.55);
// Casa accesible para combate CQB: 2 entradas opuestas, ventanas bajas, tabique interior,
// cobertura, escalones automáticos y techo a dos aguas real sobre losa de cielo raso.
function cqbHouse(x, z, w, d, style = 0) {
  if (!clear(x, z, w, d, 0.55)) return false;
  const hw = w * 0.5,
    hd = d * 0.5;
  const samples = [
    height(x, z),
    height(x - hw, z - hd),
    height(x + hw, z - hd),
    height(x - hw, z + hd),
    height(x + hw, z + hd),
  ];
  const baseY = Math.min(...samples) - 0.18;
  const floorTop = Math.max(...samples) + 0.12;
  const wallH = 3.18;
  const wallT = 0.32;
  const doorW = 1.72,
    doorH = 2.38;
  const winW = 1.65,
    winSill = 1.02,
    winTop = 2.2;
  const slabT = 0.2;
  const doorOffX = w * 0.24;
  const frontDoorX = x - doorOffX;
  const backDoorX = x + doorOffX;
  const splitX = x;
  const splitDoorZ = z;
  const splitDoorW = 1.62;
  const splitT = 0.24;
  const coverX = x + w * 0.22;
  const coverZ = z - d * 0.14;
  const coverW = 1.45,
    coverD = 0.72,
    coverH = 0.96;

  const box = (kind, bx, by, bz, bw, bh, bd) => {
    if (bw <= 0.02 || bh <= 0.02 || bd <= 0.02) return;
    solids.push({ x: bx, y: by, z: bz, w: bw, h: bh, d: bd, kind });
  };
  // Piso elevado sólido hasta el terreno para evitar pasto adentro o zócalos flotantes.
  box('housefloor', x, baseY, z, w, floorTop - baseY, d);
  // Losa de cielo raso con kind 'houseroof' para montar el techo a dos aguas real y chimenea.
  box('houseroof', x, floorTop + wallH - slabT, z, w, slabT, d);

  const wallWithDoor = (cz, dx) => {
    const x0 = x - hw,
      x1 = x + hw,
      d0 = dx - doorW * 0.5,
      d1 = dx + doorW * 0.5;
    box('housewall', (x0 + d0) * 0.5, floorTop, cz, d0 - x0, wallH, wallT);
    box('housewall', (d1 + x1) * 0.5, floorTop, cz, x1 - d1, wallH, wallT);
    box('housewall', dx, floorTop + doorH, cz, doorW, wallH - doorH, wallT);
  };
  wallWithDoor(z + hd - wallT * 0.5, frontDoorX);
  wallWithDoor(z - hd + wallT * 0.5, backDoorX);

  const wallWithWindow = (cx) => {
    const z0 = z - hd + wallT,
      z1 = z + hd - wallT,
      w0 = z - winW * 0.5,
      w1 = z + winW * 0.5;
    box('housewall', cx, floorTop, (z0 + w0) * 0.5, wallT, wallH, w0 - z0);
    box('housewall', cx, floorTop, (w1 + z1) * 0.5, wallT, wallH, z1 - w1);
    box('housewall', cx, floorTop, z, wallT, winSill, winW);
    box('housewall', cx, floorTop + winTop, z, wallT, wallH - winTop, winW);
  };
  wallWithWindow(x - hw + wallT * 0.5);
  wallWithWindow(x + hw - wallT * 0.5);

  // Tabique interior con puerta central: separa dos cuartos y evita línea de tiro directa.
  {
    const z0 = z - hd + wallT,
      z1 = z + hd - wallT,
      d0 = splitDoorZ - splitDoorW * 0.5,
      d1 = splitDoorZ + splitDoorW * 0.5;
    box('housewall', splitX, floorTop, (z0 + d0) * 0.5, splitT, wallH, d0 - z0);
    box('housewall', splitX, floorTop, (d1 + z1) * 0.5, splitT, wallH, z1 - d1);
    box('housewall', splitX, floorTop + doorH, splitDoorZ, splitT, wallH - doorH, splitDoorW);
  }
  // Cobertura táctica interior (mesa/caja baja para cubrirse agachado).
  box('housecover', coverX, floorTop, coverZ, coverW, coverH, coverD);

  // Escalones automáticos frente a cada puerta (máx. 0.28 m por escalón, menor que STEP).
  const steps = [];
  for (const [dx, sgn] of [
    [frontDoorX, 1],
    [backDoorX, -1],
  ]) {
    const outZ = z + sgn * (hd + 0.7);
    const groundY = height(dx, outZ);
    const rise = floorTop - groundY;
    if (rise > 0.26) {
      const count = Math.ceil(rise / 0.25);
      const stepD = 0.42;
      for (let i = 0; i < count; i++) {
        const top = floorTop - (rise * (i + 1)) / (count + 1);
        const sz = z + sgn * (hd + (i + 0.5) * stepD);
        const sw = doorW + 0.36;
        const sh = max(0.18, top - (height(dx, sz) - 0.16));
        const sy = top - sh;
        box('housefloor', dx, sy, sz, sw, sh, stepD);
        steps.push({ x: dx, y: sy, z: sz, w: sw, h: sh, d: stepD });
      }
    }
  }
  objects.push({
    x,
    z,
    w,
    d,
    y: floorTop,
    h: wallH,
    baseY,
    floorTop,
    wallT,
    slabT,
    doorW,
    doorH,
    frontDoorX,
    backDoorX,
    winW,
    winSill,
    winTop,
    splitX,
    splitDoorZ,
    splitDoorW,
    splitT,
    coverX,
    coverZ,
    coverW,
    coverD,
    coverH,
    steps,
    kind: 'cqbhouse',
    variant: style,
    phase: rand(),
  });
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
    const o = { x: x + lx * flip, y: y + ly, z: z + lz * flip, w: pw, h: ph, d: pd };
    parts.push({ ...o, m, c });
    if (solid) solids.push({ ...o, kind: solid, house: list }), list.push(solids.at(-1));
  }
  objects.push({ kind: 'adobe', name, x, z, w, d, y, h: 1.2, base: y, parts, variant: 9, phase: abs(x * 3.7 + z * 1.9) % 1 }); // sin gastar azar: el resto del mapa no se corre
  return true;
}
const drums = (x, z, n, flip) =>
  kit('drums', x, z, 1.4, 1.4, [[-0.32, -0.3], [0.34, -0.26], [0.02, 0.36]].slice(0, n).map(([a, b], i) => [24, a, 0, b, 0.58, 0.88, 0.58, [0x4b6e74, 0x96502f, 0x6d6a45][i], 'metalbox']), flip);

// Opposed staging areas, both with a clear exit to the road.
for (let sign of [-1, 1]) {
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

if (desert) town();
else valley();

function valley() {
  // Three very different silhouettes make the objectives legible from afar.
add('mill', -140, 29, 6, 6, 12.6);
cqbHouse(-156, 36, 11, 7, 2);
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
cqbHouse(37, -32, 11, 8, 1);
cqbHouse(-31, -33, 14, 9, 0);
house(-17, -38, 10, 7, 1, 1);
house(-20, -11, 11, 7, 2, 2);
house(-2, -8, 14, 8, 1, 0);
cqbHouse(19, -9, 11, 7, 1);
house(-42, 5, 8, 10, 1, 3);
cqbHouse(45, 8, 13, 8, 2);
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
const lamp = (x, z) => kit('lamp', x, z, 0.4, 0.4, [[0, 0, 0, 0, 0.32, 0.3, 0.32, 0x2f3431, 'metalbox'], [0, 0, 0.3, 0, 0.11, 3.1, 0.11, 0x2f3431, 'metalbox'], [0, 0, 3.4, 0, 0.36, 0.42, 0.36, 0xf4dfa4], [0, 0, 3.82, 0, 0.5, 0.1, 0.5, 0x2f3431], [0, 0, 3.34, 0, 0.44, 0.07, 0.44, 0x2f3431]]);
const bench = (x, z, side) => kit('bench', x, z, side ? 0.6 : 1.8, side ? 1.8 : 0.6, [[5, 0, 0.4, 0, side ? 0.5 : 1.8, 0.08, side ? 1.8 : 0.5, 0x8a6a48, 'housecover'], ...[-0.7, 0.7].map((q) => [3, side ? 0 : q, 0, side ? q : 0, side ? 0.42 : 0.2, 0.4, side ? 0.2 : 0.42, 0xb9b09a])]);
const logs = (x, z) => kit('logs', x, z, 2.6, 1.3, [0, 1, 2, 3].map((i) => [11, 0, 0, -0.48 + i * 0.32, 2.5, 0.31, 0.31, 0xb09a80, i % 3 ? null : 'housecover']).concat([0, 1, 2].map((i) => [11, 0.05, 0.3, -0.32 + i * 0.32, 2.4, 0.3, 0.31, 0xa08a70, i === 1 ? 'housecover' : null]), [0, 1].map((i) => [11, -0.04, 0.59, -0.16 + i * 0.32, 2.45, 0.29, 0.31, 0xb8a287])));
const planter = (x, z) => kit('planter', x, z, 1.2, 0.7, [[3, 0, 0, 0, 1.2, 0.46, 0.7, 0xd6cdb8, 'housecover'], [15, 0, 0.42, 0, 1.08, 0.08, 0.58, 0x5b4632], ...[-0.36, 0, 0.36].map((q, i) => [23, q, 0.46, 0.04 * (i - 1), 0.34, 0.3 + 0.06 * i, 0.4, [0x5f7d35, 0x6f8a3c, 0x55702f][i]])]);
kit('well', -5, -38.8, 2.2, 2.2, [
  [3, 0, 0, 0.9, 2.1, 0.92, 0.32, 0xd9d0bb, 'housecover'], [3, 0, 0, -0.9, 2.1, 0.92, 0.32, 0xd9d0bb, 'housecover'], [3, 0.9, 0, 0, 0.32, 0.92, 1.5, 0xd9d0bb, 'housecover'], [3, -0.9, 0, 0, 0.32, 0.92, 1.5, 0xd9d0bb, 'housecover'],
  [0, 0, 0.3, 0, 1.5, 0.05, 1.5, 0x1b2a2c, 'housefloor'], [5, -0.95, 0.9, 0, 0.14, 1.6, 0.14, 0x6a4f35], [5, 0.95, 0.9, 0, 0.14, 1.6, 0.14, 0x6a4f35], [5, 0, 2.1, 0, 2.0, 0.13, 0.13, 0x5a422c], [2, 0, 2.5, 0, 2.7, 0.12, 1.7, 0xffffff], [2, 0, 2.62, 0, 2.7, 0.12, 0.9, 0xffffff],
]);
for (const [x, z] of [[-4.5, -26], [11.5, -26], [-25, -26.5], [30, -20], [15, -37.5], [-128, 38], [128, 50]]) lamp(x, z);
bench(1.5, -35.8, false), bench(9.2, -30.5, true), bench(-9.5, -29.5, false);
for (const [x, z] of [[-13.6, -50.5], [1.5, -46.8], [14.4, -4.6], [-11.8, -34], [-126, 32.6], [30.4, -44]]) planter(x, z);
for (const [x, z] of [[-157.2, 70], [-105, 63], [-170, -40], [50, 128], [-27, -50.5], [28, -3.8], [139, -131]]) logs(x, z);
for (const [x, z, n] of [[-123.5, 34, 3], [-103.5, 74.5, 2], [30.5, -38.5, 2], [139.5, 32, 3], [153, 57, 3], [128, 62, 2], [-48, 12, 2], [-151, 43.5, 3]]) drums(x, z, n, 1);

// Small outlying farms and isolated positions along the parallel tracks.
for (const [x, z, sign] of [
  [-163, -48, -1],
  [148, -137, 1],
  [60, 132, 1],
  [-45, -137, -1],
  [-199, 130, 1],
  [214, 83, -1],
]) {
  const style = Math.floor(rand() * 4);
  if (x === -163 && z === -48) cqbHouse(x, z, 11, 7, style);
  else house(x, z, 11, 7, 1 + Number(rand() > 0.6), style);
  add('barn', x - 17, z - 6 * sign, 13, 9, 4.8);
  add('silo', x - 8.3, z - 1 * sign, 3.8, 3.8, 9.4);
  barrier(x - 5, z + 10 * sign, 13);
  barrier(x + 12, z + 4 * sign, 9, true);
  for (let i = 0; i < 4; i++) add('hay', x - 3 + i * 2, z - 9 * sign, 1.6, 1.8, 1.56);
}
for (let x of [-202, -167, -90, -60, 60, 90, 167, 202]) {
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
for (let x = -282; x <= 284; x += 24)
  add('pole', x, abs(x) > 221 ? -12 : road(x) - 9.5, 0.34, 0.34, 8.5, 0, 0.8);
const exitLane = (x, z, d) => abs(x) > 215 && abs(abs(z) - 7.5) < d * 0.5 + 2;
for (let i = 0; i < 128; i++) {
  const x = rand() * 588 - 294,
    z = rand() * 400 - 200;
  const w = 1.5 + rand() * 4,
    d = w * (0.65 + rand() * 0.42);
  if (!exitLane(x, z, d) && roadDistance(x, z) > 4.4 + max(w, d) * 0.65)
    add('rock', x, z, w, d, 0.48 + w * rand() * 0.54, 0, 1.3);
}
// Trees cluster in hedgerows, along lanes, and on the outer slopes.
function plant(x, z, kind, scale) {
  if (abs(x) > 297 || abs(z) > 206 || roadDistance(x, z) < 5 || exitLane(x, z, 1)) return false;
  const h = (kind === 0 ? 10.8 : kind === 1 ? 15.5 : 14.5) * scale;
  const w = (kind === 0 ? 0.6 : 0.44) * scale;
  return add('tree', x, z, w, w, h, kind, kind === 2 ? 2.9 : 4.2);
}
for (let i = 0; i < 55; i++) {
  const x = rand() * 570 - 285,
    z = rand() * 392 - 196;
  const kind = abs(z) > 125 ? 1 : rand() > 0.3 ? 0 : 2;
  for (let j = 0; j < 12; j++) {
    const a = rand() * 6.2832,
      r = rand() * 25;
    plant(x + cos(a) * r, z + sin(a) * r, rand() > 0.22 ? kind : 0, 0.65 + rand() * 0.67);
  }
}
for (let i = 0; i < 86; i++) {
  const x = rand() * 570 - 285;
  plant(x, road(x) + (rand() > 0.5 ? 1 : -1) * (7 + rand() * 12), rand() > 0.6 ? 2 : 0, 0.69 + rand() * 0.49);
}
for (const x of [-242, -230, -221, -195, 195, 221, 230, 242]) {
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
        put(i % 3 ? 16 : 17, (rnd() - 0.5) * (w - 2), top, (rnd() - 0.5) * (d - 2), s * 1.3, s * 0.62, s, i % 3 ? color : 0xa99a86, s > 0.75 ? 'housecover' : null);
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
      // Muebles: mesa, estante, alfombra, bolsas y cajones.
      put(5, -hw * 0.55, top, -hd * 0.45, 1.5, 0.82, 0.8, 0x7a5a3c, 'housecover');
      put(5, hw * 0.55, top, hd - T - 0.28, 1.9, 1.75, 0.42, 0x69492f, 'housecover');
      put(22, -hw * 0.45, top + 0.004, hd * 0.35, w * 0.3, 0.012, d * 0.28, [0x9c3b2c, 0x2f5f6e, 0x8a5a2a][tone % 3]);
      put(21, hw * 0.62, top, -hd * 0.62, 0.95, 0.52, 0.7, 0xcfb58a, 'housecover');
      put(21, hw * 0.62, top + 0.5, -hd * 0.62, 0.8, 0.38, 0.6, 0xbfa477);
      // Losa, vigas a la vista y techo transitable con pretil.
      const deck = top + WALL,
        roof = deck + SLAB;
      put(17, 0, deck, 0, w, SLAB, d, 0xcdb592, 'slab');
      for (let i = 0; i < Math.floor(w / 1.25); i++) {
        const bx = -hw + 0.7 + i * 1.25;
        put(5, bx, deck - 0.17, 0, 0.15, 0.17, d + 0.75, 0x6a4c33);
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
        for (let i = 0; i < 4; i++) put(5, ux - uw / 2 + 0.5 + (i * (uw - 1)) / 3, roof + uh - 0.15, 0, 0.13, 0.15, d + 0.7, 0x6a4c33);
        put(5, ux, roof, -hd * 0.55, 1.4, 0.78, 0.7, 0x7a5a3c, 'housecover');
        peak = roof + uh + 0.2;
      }
      // Tanque de agua, antena y equipo de aire: la vida arriba de los techos.
      const tx = type === 2 ? -sx * hw * 0.55 : -sx * hw * 0.5;
      put(20, tx, peak, -hd * 0.4, 1.15, 1.05, 1.15, 0x9fb0ad, 'housecover');
      put(0, tx, peak + 1.05, -hd * 0.4, 0.42, 0.1, 0.42, 0x5c6a68);
      put(0, -sx * hw * 0.2, peak, hd * 0.3, 0.05, 2.1, 0.05, 0x3e3c38);
      for (const k of [0, 0.35, 0.7]) put(0, -sx * hw * 0.2, peak + 1.3 + k, hd * 0.3, 0.9 - k * 0.7, 0.03, 0.03, 0x3e3c38);
      put(4, -hw * 0.75, top + 2.25, -hd - 0.24, 0.8, 0.55, 0.42, 0xd8d6cb);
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
      [5, 0, 0, 0.55, 2.9, 0.92, 0.75, 0x86623f, 'housecover'],
      [5, 0, 0.92, 0.5, 3.0, 0.06, 0.95, 0x9b7650],
      [21, -0.9, 0.98, 0.45, 0.6, 0.24, 0.5, 0xcaa86f], [21, -0.2, 0.98, 0.5, 0.55, 0.2, 0.45, 0xb4553a], [21, 0.55, 0.98, 0.45, 0.6, 0.26, 0.5, 0x7f8f4a], [21, 1.15, 0.98, 0.5, 0.45, 0.3, 0.45, 0xd9b04c],
      ...[[-1.45, -1], [1.45, -1], [-1.45, 1.05], [1.45, 1.05]].map(([a, b]) => [5, a, 0, b, 0.09, b < 0 ? 2.65 : 2.35, 0.09, 0x5e452f]),
      [22, 0, 2.62, -0.45, 3.3, 0.05, 1.25, CLOTH[i % 5]], [22, 0, 2.42, 0.68, 3.3, 0.05, 1.15, CLOTH[i % 5]],
      [22, 0, 2.16, 1.24, 3.3, 0.28, 0.03, CLOTH[(i + 2) % 5]],
      [10, -1.0, 0, -0.65, 0.8, 0.6, 0.7, 0xffffff, 'housecover'],
    ], flip);
  const car = (x, z, side, c, flip) => {
    const L = side ? [1.75, 4.1] : [4.1, 1.75],
      at = (a, b) => (side ? [b, a] : [a, b]),
      size = (a, b) => (side ? [b, a] : [a, b]);
    const p = (m, a, y, b, la, h, lb, col, solid) => {
      const [lx, lz] = at(a, b),
        [pw, pd] = size(la, lb);
      return [m, lx, y, lz, pw, h, pd, col, solid];
    };
    return kit('car', x, z, L[0], L[1], [
      p(0, 0, 0.34, 0, 4.1, 0.55, 1.72, c, 'metalbox'), p(0, -0.25, 0.89, 0, 2.1, 0.52, 1.5, c, 'metalbox'),
      p(0, -0.25, 0.95, 0, 2.14, 0.34, 1.3, 0x14191b), p(0, -0.25, 0.95, 0, 1.7, 0.34, 1.54, 0x14191b),
      ...[-1.3, 1.25].flatMap((a) => [-0.8, 0.8].map((b) => p(0, a, 0.02, b, 0.62, 0.6, 0.2, 0x1b1a18))),
      p(0, 2.02, 0.5, 0, 0.1, 0.16, 1.3, 0x55524a), p(0, -2.03, 0.52, 0, 0.08, 0.14, 1.4, 0x6e2a20),
    ], flip);
  };
  const both = (f) => (f(1), f(-1));
  const homes = [
    // x, z, ancho, fondo, tipo (0 ruina, 1 casa, 2 con cuarto alto), lado de la escalera
    [-35, -17, 12, 10, 2, 'w'], [-15.5, -23, 10, 9, 1, 'e'], [-36, -37, 11, 9, 1, 'e'], [-15, -42, 13, 11, 0, 'w'], [-34.5, -57, 12, 10, 2, 'e'], [-14.5, -62, 10, 9, 1, 'w'],
    [-34, 17.5, 11, 10, 1, 'w'], [-16.5, 23, 10, 9, 2, 'e'], [-35, 38, 12, 11, 0, 'w'], [-15, 42, 11, 10, 1, 'w'], [-36, 60, 10, 9, 1, 'e'], [-14.5, 62, 12, 10, 2, 'e'],
    [-61, -23, 11, 10, 1, 'w'], [-80, -25, 11, 9, 2, 'e'], [-61.5, -44, 12, 10, 2, 'w'], [-80.5, -46, 10, 10, 1, 'e'], [-63, -63, 11, 9, 0, 'w'], [-81, -65, 11, 9, 1, 'w'],
    [-60, 13, 10, 9, 1, 'e'], [-57.5, 34, 9.5, 10, 1, 'e'], [-60, 58, 11, 10, 2, 'w'], [-80, 62, 12, 9, 1, 'e'],
    [-108, -28, 11, 10, 1, 'e'], [-109, 14, 11, 9, 2, 'w'], [-107, 45, 11, 10, 0, 'w'], [-126, -52, 12, 10, 1, 'w'], [-131, 34, 10, 9, 1, 'e'], [-128, -8, 9.5, 9, 0, 'w'],
  ];
  homes.forEach(([x, z, w, d, type, stair], i) => both((f) => adobe(x * f, z * f, w, d, { type, stair, flip: f, tone: (i * 7 + 2) % 6 })));
  // Mercado: fuente en el medio y puestos alrededor, con pasos abiertos a las cuatro calles.
  kit('fountain', 6.8, 0, 4.4, 4.4, [
    [18, 0, 0, 2.0, 4.2, 0.72, 0.34, 0xd9c6a5, 'housecover'], [18, 0, 0, -2.0, 4.2, 0.72, 0.34, 0xd9c6a5, 'housecover'],
    [18, 2.0, 0, 0, 0.34, 0.72, 3.7, 0xd9c6a5, 'housecover'], [18, -2.0, 0, 0, 0.34, 0.72, 3.7, 0xd9c6a5, 'housecover'],
    [19, 0, 0, 0, 3.7, 0.46, 3.7, 0x4f8f96, 'housefloor'], [18, 0, 0, 0, 0.8, 1.5, 0.8, 0xcdb894, 'housecover'], [18, 0, 1.5, 0, 1.5, 0.2, 1.5, 0xd9c6a5, 'housecover'], [18, 0, 1.7, 0, 0.36, 0.5, 0.36, 0xcdb894],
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
    // Camino de cada base al pueblo.
    barrier(-150 * f, (road(-150) + 9) * f, 6, true, 'bags', 1.15);
    barrier(-152 * f, (road(-150) - 10) * f, 6, true, 'wall', 1.3);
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
  const pots = (x, z, f) => kit('pots', x, z, 1.5, 0.8, [[24, -0.42, 0, 0, 0.56, 0.72, 0.56, 0xb4643c, 'housecover'], [24, 0.2, 0, 0.1, 0.42, 0.5, 0.42, 0xc98352], [24, 0.55, 0, -0.16, 0.32, 0.36, 0.32, 0x9a5a38]], f);
  const sacks = (x, z, f) => kit('sacks', x, z, 1.7, 1.1, [[21, -0.35, 0, 0, 0.85, 0.36, 0.7, 0xcdb387, 'housecover'], [21, 0.45, 0, 0.08, 0.8, 0.34, 0.66, 0xb99c6f, 'housecover'], [21, 0.02, 0.35, 0.02, 0.84, 0.32, 0.66, 0xd8c094, 'housecover']], f);
  const rubble = (x, z, f) => kit('rubble', x, z, 2.4, 1.8, [[16, -0.5, 0, 0.1, 1.1, 0.42, 0.8, 0xc99a70, 'housecover'], [17, 0.5, 0, -0.3, 0.8, 0.3, 0.7, 0xb8a48a], [16, 0.35, 0, 0.45, 0.6, 0.5, 0.5, 0xd7ab7e], [16, -0.1, 0.4, 0, 0.6, 0.3, 0.45, 0xbb8a62], [5, 0.1, 0.12, 0.2, 2.1, 0.09, 0.14, 0x5e4531]], f);
  const cart = (x, z, f) => kit('cart', x, z, 1.7, 2.9, [
    [5, 0, 0.72, 0, 1.5, 0.1, 2.0, 0x86623f, 'housecover'], ...[-0.72, 0.72].map((q) => [5, q, 0.82, 0, 0.07, 0.38, 2.0, 0x7a5636, 'housecover']), [5, 0, 0.82, -0.98, 1.5, 0.38, 0.07, 0x7a5636],
    ...[-0.86, 0.86].flatMap((q) => [[5, q, 0.05, 0, 0.08, 1.05, 0.14, 0x4b3625], [5, q, 0.5, 0, 0.08, 0.14, 1.05, 0x4b3625], [5, q, 0.2, 0.27, 0.07, 0.75, 0.1, 0x4b3625], [5, q, 0.2, -0.27, 0.07, 0.75, 0.1, 0x4b3625]]),
    ...[-0.5, 0.5].map((q) => [5, q, 0.6, 1.5, 0.08, 0.09, 1.2, 0x5e4531]), [12, 0, 0.84, 0, 1.3, 0.5, 1.7, 0xffffff],
  ], f);
  both((f) => {
    for (const [x, z] of [[-28.2, -15], [-53.5, -26], [-29, 24], [-73, -46], [-52, 60], [-9.4, 43], [-101, -30], [-66, 13]]) pots(x * f, z * f, f);
    for (const [x, z] of [[-9.6, -19.5], [-42.5, -36], [-41.6, 22], [-68.5, -41], [-86.8, -44], [-53, 54], [-103, 16]]) sacks(x * f, z * f, f);
    for (const [x, z] of [[-23, -46], [-28, 35], [-56, -66], [-100.5, 41], [-43, -27], [-71, -56], [-121, -14], [-7.6, 34]]) rubble(x * f, z * f, f);
    for (const [x, z] of [[-9, 17], [-54, 41], [-86, -31], [-22, -67]]) cart(x * f, z * f, f);
  });
  // Tendido eléctrico, rocas y vegetación rala.
  for (let x = -204; x <= 204; x += 24) add('pole', x, road(x) + (x < 0 ? -6.4 : 6.4), 0.34, 0.34, 7.6, 0, 0.5);
  const open = (x, z, d) => roadDistance(x, z) > 4.6 + d && !(abs(x) > site.base - 45 && abs(z) < 26);
  for (let i = 0; i < 150; i++) {
    const x = rand() * 588 - 294,
      z = rand() * 400 - 200,
      w = 1.4 + rand() * 4.6,
      d = w * (0.65 + rand() * 0.42);
    if (Math.hypot(x * 0.72, z * 1.25) > 96 && open(x, z, max(w, d) * 0.6)) add('rock', x, z, w, d, 0.5 + w * rand() * 0.6, 0, 1.2);
  }
  const palm = (x, z, k) => abs(x) < 295 && abs(z) < 204 && open(x, z, 0) && add('tree', x, z, 0.42 * k, 0.42 * k, 9.4 * k, 4, 1.9);
  for (const [x, z] of [[-11, 3.5], [-5.5, -9.5], [-66, 30.5], [-90, 33], [-69, 41], [-24, 9.5], [-44.5, 8], [-3.8, 53], [-54, -11], [-88, -9.5]]) both((f) => palm(x * f, z * f, 0.85 + rand() * 0.35));
  for (let i = 0; i < 26; i++) {
    const x = rand() * 560 - 280,
      z = rand() * 380 - 190;
    if (Math.hypot(x * 0.72, z * 1.25) < 100) continue;
    for (let j = 0; j < 6; j++) palm(x + (rand() - 0.5) * 20, z + (rand() - 0.5) * 20, 0.75 + rand() * 0.55);
  }
}

// Techos reales de casas, graneros, hangares, silos, molino, campanario y torre (coinciden con world.js).
export function roofOf(b) {
  const { kind, x, y, z, w, d, h } = b,
    H = y + h;
  if (kind === 'house' || kind === 'houseroof' || kind === 'barn' || kind === 'hangar') {
    const rise = min(2.75, d * (kind === 'house' || kind === 'houseroof' ? 0.284 : kind === 'barn' ? 0.24 : 0.125));
    return { type: 'gable', x, z, hw: w * 0.5 + 0.39, hd: d * 0.5 + 0.34, base: H - 0.1, top: H + rise, eave: H };
  }
  if (kind === 'silo') return { type: 'cone', x, z, r: w * 0.54, rTop: 0.23, base: H, top: H + 1.35 };
  if (kind === 'mill') return { type: 'cone', x, z, r: 2.64, rTop: 0.09, base: H, top: H + 3.36 };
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
