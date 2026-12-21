// Shared, deterministic landscape. Coordinates and dimensions are in metres.
export const bounds = { x: 300, z: 210 };
export const bases = [
  { x: -265, z: 0 },
  { x: 265, z: 0 },
];
export const points = [
  { x: -135, z: 45, name: 'Molino' },
  { x: 0, z: -30, name: 'Aldea' },
  { x: 135, z: 45, name: 'Antena' },
];
export const vehicles = [
  ...bases.flatMap((base, team) =>
    [-7.5, 7.5].map((z) => ({
      x: team ? 255 : -255,
      z,
      yaw: ((team ? 1 : -1) * Math.PI) / 2,
      team,
      kind: 0,
    })),
  ),
  // Un blindado por bando, entre los dos 4×4.
  ...bases.map((base, team) => ({ x: team ? 253 : -253, z: 0, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, kind: 1 })),
  ...bases.map((base,team)=>({x:base.x,z:-9,yaw:(team?1:-1)*Math.PI/2,team,kind:1,light:true})),
  // Un cuatriciclo táctico (ATV) por bando.
  ...bases.map((base, team) => ({ x: team ? 259 : -259, z: 5.5, yaw: ((team ? 1 : -1) * Math.PI) / 2, team, kind: 0, quad: true })),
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
  let u = abs(x);
  return u < 135 ? -26 + 75 * ease(u / 135) : 49 - 49 * ease((u - 135) / 130);
}
export function flank(x, side) {
  return road(x) + (side * (106 + 12 * sin(x * 0.037 + side * 3.8)) - road(x)) * ease((244 - abs(x)) / 96);
}
export function roadDistance(x, z) {
  return min(abs(road(x) - z), abs(flank(x, 1) - z) + 1.7, abs(flank(x, -1) - z) + 1.7);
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

// Opposed staging areas, both with a clear exit to the road.
for (let sign of [-1, 1]) {
  const side = sign === 1 ? 1 : 0;
  add('hangar', sign * 280, 0, 10, 17, 4.3, side);
  add('container', sign * 264, -17, 12.1, 2.5, 2.58, side);
  add('container', sign * 269, 17, 7, 2.5, 2.58, 1 - side);
  add('case', sign * 263, 16, 2.5, 1.4, 1.45);
  add('case', sign * 276, -12, 2, 2, 1.88);
  add('mast', sign * 272, -9, 0.4, 0.4, 12, side);
  add('tower', sign * 250, 20, 3.5, 3.5, 7, side);
  for (const s of [-1, 1]) {
    barrier(sign * 243, 13.5 * s, 7, true, 'bags', 1.15);
    barrier(sign * 241, 19 * s, 6, true, 'bags', 1.15);
    barrier(sign * 247, 23 * s, 9, false, 'bags', 1.15);
    barrier(sign * 232, 18 * s, 5, true, 'concrete', 1.02);
  }
}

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
