// Navegación de los bots: grilla de 2 m del valle, caminos A* y pruebas rápidas de paso.
// Se arma una sola vez, la primera vez que hace falta, a partir de los mismos sólidos que usa
// la física (map.js). Los bots no atraviesan nada: además de que la física los frena, el camino
// ya rodea paredes, casas, rocas, árboles y bolsas de arena.
import { solids, bounds, height, bases, coast, depthAt } from './map.js';
import { roadLines } from './liberation/terreno.js';
import { BASE_RADIUS } from './shared.js';

const { abs, min, max, floor, hypot, SQRT2 } = Math;
export const CELL = 2;
const NX = Math.ceil((bounds.x * 2) / CELL),
  NZ = Math.ceil((bounds.z * 2) / CELL),
  N = NX * NZ;
// 0 libre, 1 bajo (se salta: bolsas, muros chicos, cajas), 2 bloqueado.
let grid = null;
// Sólidos que estorban a un soldado a pie, en baldes de 8 m para consultas cercanas.
const BUCKET = 8,
  buckets = new Map();
const PAD = 0.46; // radio del soldado (0,38) y un margen
const STEP = 0.33,
  HEAD = 1.85,
  LOW = 1.25;
const OVERHEAD = new Set(['houseroof', 'slab', 'door']);
const TALL = new Set(['tree', 'pole', 'mast', 'radio', 'silo', 'mill', 'steeple', 'tower']);

const key = (i, j) => i * 4096 + j;
function blockers() {
  const list = [];
  for (const b of solids) {
    if (OVERHEAD.has(b.kind)) continue;
    const g = height(b.x, b.z),
      top = b.y + b.h - g,
      bottom = b.y - g;
    if (bottom > HEAD || top <= STEP) continue;
    b.navLow = top <= LOW && !TALL.has(b.kind);
    b.navTop = top;
    list.push(b);
  }
  return list;
}
function build() {
  grid = new Uint8Array(N);
  const list = blockers();
  for (const b of list) {
    for (let i = floor((b.x - b.w / 2 - PAD) / BUCKET); i <= floor((b.x + b.w / 2 + PAD) / BUCKET); i++)
      for (let j = floor((b.z - b.d / 2 - PAD) / BUCKET); j <= floor((b.z + b.d / 2 + PAD) / BUCKET); j++) {
        const k = key(i, j);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(b);
      }
    const x0 = max(0, floor((b.x - b.w / 2 - PAD + bounds.x) / CELL)),
      x1 = min(NX - 1, floor((b.x + b.w / 2 + PAD + bounds.x) / CELL)),
      z0 = max(0, floor((b.z - b.d / 2 - PAD + bounds.z) / CELL)),
      z1 = min(NZ - 1, floor((b.z + b.d / 2 + PAD + bounds.z) / CELL));
    const mark = b.navLow ? 1 : 2;
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const cx = ix * CELL - bounds.x + CELL / 2,
          cz = iz * CELL - bounds.z + CELL / 2;
        // Cinco muestras por celda: el centro y cuatro puntos a medio metro.
        let hit = false;
        for (const [ox, oz] of [[0, 0], [-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]])
          if (abs(cx + ox - b.x) < b.w / 2 + PAD && abs(cz + oz - b.z) < b.d / 2 + PAD) {
            hit = true;
            break;
          }
        if (hit && grid[iz * NX + ix] < mark) grid[iz * NX + ix] = mark;
      }
  }
  // Bordes del valle.
  for (let ix = 0; ix < NX; ix++)
    for (let iz = 0; iz < NZ; iz++)
      if (ix < 2 || iz < 2 || ix >= NX - 2 || iz >= NZ - 2 || (coast && depthAt((ix + 0.5) * CELL - bounds.x, (iz + 0.5) * CELL - bounds.z) > 0.8)) grid[iz * NX + ix] = 2;
}
export function ready() {
  if (!grid) build();
  return grid;
}
// Grillas para vehículos: más anchas que un soldado y sin lo que se salta a pie (un muro bajo
// frena a un 4×4). El blindado pasa por encima de los árboles. mode 1: 4×4 y cuatriciclo;
// mode 2: blindados.
const carGrids = [null, null, null];
function carGrid(mode) {
  if (carGrids[mode]) return carGrids[mode];
  ready();
  const g = new Uint8Array(N),
    r = mode === 2 ? 2.1 : 1.55;
  for (const b of solids) {
    if (OVERHEAD.has(b.kind) || b.kind === 'fence' || (mode === 2 && (b.kind === 'tree' || b.soft))) continue;
    const ground = height(b.x, b.z);
    if (b.y - ground > 2.6 || b.y + b.h - ground <= 0.25) continue;
    const x0 = max(0, floor((b.x - b.w / 2 - r + bounds.x) / CELL)),
      x1 = min(NX - 1, floor((b.x + b.w / 2 + r + bounds.x) / CELL)),
      z0 = max(0, floor((b.z - b.d / 2 - r + bounds.z) / CELL)),
      z1 = min(NZ - 1, floor((b.z + b.d / 2 + r + bounds.z) / CELL));
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const x = ix * CELL - bounds.x + CELL / 2,
          z = iz * CELL - bounds.z + CELL / 2;
        if (abs(x - b.x) < b.w / 2 + r && abs(z - b.z) < b.d / 2 + r) g[iz * NX + ix] = 2;
      }
  }
  for (let ix = 0; ix < NX; ix++)
    for (let iz = 0; iz < NZ; iz++) if (ix < 4 || iz < 4 || ix >= NX - 4 || iz >= NZ - 4 || (coast && depthAt((ix + 0.5) * CELL - bounds.x, (iz + 0.5) * CELL - bounds.z) > 0.45)) g[iz * NX + ix] = 2;
  // Laderas donde un vehículo se vuelca o no sube: no son camino.
  const steep = steepness(),
    limit = mode === 2 ? 0.7 : 0.62;
  for (let c = 0; c < N; c++) if (steep[c] > limit) g[c] = 2;
  return (carGrids[mode] = g);
}
let steepGrid = null;
function steepness() {
  if (steepGrid) return steepGrid;
  const H = new Float32Array(N),
    k = max(1, Math.round(2 / CELL));
  for (let iz = 0, c = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) H[c++] = height((ix + 0.5) * CELL - bounds.x, (iz + 0.5) * CELL - bounds.z);
  steepGrid = new Float32Array(N);
  for (let iz = k; iz < NZ - k; iz++)
    for (let ix = k; ix < NX - k; ix++) {
      const c = iz * NX + ix;
      steepGrid[c] = hypot(H[c + k] - H[c - k], H[c + k * NX] - H[c - k * NX]) / (2 * k * CELL);
    }
  return steepGrid;
}
// Vehículos quietos en el camino (restos quemados, estacionados sin chofer): no están en el mapa, así que
// van en una capa aparte. No cierran el paso del todo, encarecen: si no hay otro lugar, se intenta igual.
const parked = [null, new Uint8Array(N), new Uint8Array(N)];
let parkedKey = '';
export let parkedAt = 0; // cambia cada vez que aparece, se corre o se va uno
export function setParked(list) {
  const key = list.map((o) => o.x.toFixed(0) + ',' + o.z.toFixed(0) + ',' + o.yaw.toFixed(1)).join(';');
  if (key === parkedKey) return;
  parkedKey = key;
  parkedAt++;
  for (const mode of [1, 2]) {
    const g = parked[mode].fill(0),
      r = mode === 2 ? 2.2 : 1.6;
    for (const { x, z, yaw, w, d } of list) {
      const R = hypot(w, d) + r,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (let ix = max(0, floor((x - R + bounds.x) / CELL)); ix <= min(NX - 1, floor((x + R + bounds.x) / CELL)); ix++)
        for (let iz = max(0, floor((z - R + bounds.z) / CELL)); iz <= min(NZ - 1, floor((z + R + bounds.z) / CELL)); iz++) {
          const px = ix * CELL - bounds.x + CELL / 2 - x,
            pz = iz * CELL - bounds.z + CELL / 2 - z;
          if (abs(px * c - pz * s) < w + r && abs(px * s + pz * c) < d + r) g[iz * NX + ix] = 1;
        }
    }
  }
}
export const parkedOn = (x, z, mode = 1) => parked[mode][cellOf(x, z)] === 1;
// ¿Pasa un vehículo por este punto? (para elegir dónde parar)
export function carFree(x, z, mode = 1) {
  const g = carGrid(mode);
  return !g[cellOf(x, z)];
}
const cellOf = (x, z) => {
  const ix = min(NX - 1, max(0, floor((x + bounds.x) / CELL))),
    iz = min(NZ - 1, max(0, floor((z + bounds.z) / CELL)));
  return iz * NX + ix;
};
const cx = (c) => (c % NX) * CELL - bounds.x + CELL / 2;
const cz = (c) => floor(c / NX) * CELL - bounds.z + CELL / 2;

// ¿Puede pararse un soldado acá? low: también cuenta lo que se salta como obstáculo.
export function blockedAt(x, z, low = true) {
  ready();
  if (abs(x) > bounds.x - 1 || abs(z) > bounds.z - 1) return true;
  const list = buckets.get(key(floor(x / BUCKET), floor(z / BUCKET)));
  if (!list) return false;
  for (const b of list) {
    if (b.fallen || (!low && b.navLow)) continue;
    if (abs(x - b.x) < b.w / 2 + PAD && abs(z - b.z) < b.d / 2 + PAD) return b;
  }
  return false;
}
// Paso recto entre dos puntos, cada medio metro. Devuelve true si está libre.
export function lineClear(ax, az, bx, bz, low = true) {
  const d = hypot(bx - ax, bz - az),
    n = max(1, Math.ceil(d / 0.5));
  for (let i = 1; i <= n; i++) if (blockedAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, low)) return false;
  return true;
}
// Sólidos cercanos que sirven de cobertura (de la altura de un soldado agachado o más).
export function coversNear(x, z, r) {
  ready();
  const out = [],
    seen = new Set();
  for (let i = floor((x - r) / BUCKET); i <= floor((x + r) / BUCKET); i++)
    for (let j = floor((z - r) / BUCKET); j <= floor((z + r) / BUCKET); j++)
      for (const b of buckets.get(key(i, j)) || []) {
        // Los troncos y postes son finos: no tapan a un soldado agachado.
        if (seen.has(b) || b.fallen || b.navTop < 0.95 || b.kind === 'tree' || b.kind === 'pole' || b.kind === 'mast' || b.kind === 'lona' || b.kind === 'fence' || min(b.w, b.d) < 0.6) continue;
        seen.add(b);
        if (abs(b.x - x) - b.w / 2 < r && abs(b.z - z) - b.d / 2 < r) out.push(b);
      }
  return out;
}
// Una celda libre cerca (por si el punto cae dentro de algo).
export function nearestFree(x, z, reach = 6, mode = 0) {
  ready();
  const grid = mode ? carGrid(mode) : ready();
  const c = cellOf(x, z);
  if (!grid[c] && (mode || !blockedAt(x, z))) return { x, z };
  const ix = c % NX,
    iz = floor(c / NX);
  let best = null,
    bd = Infinity;
  for (let r = 1; r <= reach; r++) {
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++) {
        if (max(abs(dx), abs(dz)) !== r) continue;
        const jx = ix + dx,
          jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ || grid[jz * NX + jx]) continue;
        const k = jz * NX + jx,
          d = hypot(cx(k) - x, cz(k) - z);
        if (d < bd) (bd = d), (best = { x: cx(k), z: cz(k) });
      }
    if (best) return best;
  }
  return null;
}

// A* sobre la grilla. Los obstáculos bajos se pueden saltar pero cuestan más. La base rival
// (team) queda prohibida: la física empuja hacia afuera a quien entra.
// Se piden recién con el primer camino: en El Istmo son 16 MB, y quien juega en un servidor (o contra bots, que piensan
// en otro hilo) no los usa nunca.
let gScore, parent, stamp, shut;
let round = 0;
let heapNode = new Int32Array(4096),
  heapKey = new Float32Array(4096),
  heapSize = 0;
function push(node, k) {
  if (heapSize === heapNode.length) {
    const a = new Int32Array(heapSize * 2),
      b = new Float32Array(heapSize * 2);
    a.set(heapNode);
    b.set(heapKey);
    heapNode = a;
    heapKey = b;
  }
  let i = heapSize++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapKey[p] <= k) break;
    heapNode[i] = heapNode[p];
    heapKey[i] = heapKey[p];
    i = p;
  }
  heapNode[i] = node;
  heapKey[i] = k;
}
function pop() {
  const top = heapNode[0],
    lastN = heapNode[--heapSize],
    lastK = heapKey[heapSize];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= heapSize) break;
    if (c + 1 < heapSize && heapKey[c + 1] < heapKey[c]) c++;
    if (heapKey[c] >= lastK) break;
    heapNode[i] = heapNode[c];
    heapKey[i] = heapKey[c];
    i = c;
  }
  heapNode[i] = lastN;
  heapKey[i] = lastK;
  return top;
}
const DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];
export let lastExpanded = 0;
// ---------- Viajes largos (istmo) ----------
// Con 2 km de mapa, buscar celda por celda hasta el otro lado costaría demasiado: primero se elige el
// recorrido por la red de caminos y después se busca en detalle solo el próximo tramo.
const LEG = 150;
let net = null;
function buildNet() {
  const nodes = [];
  for (const r of roadLines) {
    let last = -1;
    r.line.forEach(([x, z], i) => {
      if (i % 3 && i !== r.line.length - 1) return;
      nodes.push({ x, z, to: [], road: r });
      if (last >= 0) link(last, nodes.length - 1);
      last = nodes.length - 1;
    });
  }
  function link(a, b) {
    const d = hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    nodes[a].to.push([b, d]), nodes[b].to.push([a, d]);
  }
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (nodes[i].road !== nodes[j].road && hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z) < 13) link(i, j);
  return nodes;
}
// Punto intermedio hacia un destino lejano, siguiendo los caminos; null si conviene ir derecho.
export function waypoint(ax, az, bx, bz, team = -1) {
  if (!coast || hypot(bx - ax, bz - az) < LEG * 1.25) return null;
  net ??= buildNet();
  const foe = team >= 0 ? bases[1 - team] : null,
    cost = new Float32Array(net.length).fill(1e9),
    next = new Int32Array(net.length).fill(-1),
    done = new Uint8Array(net.length),
    banned = (n) => foe && hypot(n.x - foe.x, n.z - foe.z) < BASE_RADIUS + 9;
  // Desde el destino hacia atrás; fuera del camino cada metro cuesta más.
  net.forEach((n, i) => {
    const d = hypot(n.x - bx, n.z - bz);
    if (d < 190 && !banned(n)) cost[i] = d * 1.5;
  });
  for (;;) {
    let at = -1;
    for (let i = 0; i < net.length; i++) if (!done[i] && cost[i] < 1e9 && (at < 0 || cost[i] < cost[at])) at = i;
    if (at < 0) break;
    done[at] = 1;
    for (const [j, d] of net[at].to) if (cost[at] + d < cost[j] && !banned(net[j])) (cost[j] = cost[at] + d), (next[j] = at);
  }
  let from = -1,
    best = 1e9;
  net.forEach((n, i) => {
    const d = hypot(n.x - ax, n.z - az);
    if (cost[i] < 1e9 && d < 260 && d * 1.5 + cost[i] < best) (best = d * 1.5 + cost[i]), (from = i);
  });
  if (from < 0) return null;
  let left = LEG - hypot(net[from].x - ax, net[from].z - az),
    at = from;
  while (left > 0 && next[at] >= 0) (left -= hypot(net[next[at]].x - net[at].x, net[next[at]].z - net[at].z)), (at = next[at]);
  return { x: net[at].x, z: net[at].z };
}
export function findPath(ax, az, bx, bz, team = -1, limit = 26000, mode = 0) {
  const leg = waypoint(ax, az, bx, bz, team);
  if (leg) (bx = leg.x), (bz = leg.z);
  const grid = mode ? carGrid(mode) : ready();
  const from = nearestFree(ax, az, 3, mode) || { x: ax, z: az },
    to = nearestFree(bx, bz, 6, mode);
  if (!to) return null;
  const start = cellOf(from.x, from.z),
    goal = cellOf(to.x, to.z);
  const foe = team >= 0 ? bases[1 - team] : null,
    foeR = (BASE_RADIUS + (mode ? 6 : 2)) ** 2;
  if (!gScore) (gScore = new Float32Array(N)), (parent = new Int32Array(N)), (stamp = new Uint32Array(N)), (shut = new Uint32Array(N));
  round++;
  heapSize = 0;
  stamp[start] = round;
  gScore[start] = 0;
  parent[start] = -1;
  const gx = goal % NX,
    gz = floor(goal / NX);
  const h = (c) => {
    const dx = abs((c % NX) - gx),
      dz = abs(floor(c / NX) - gz);
    return (dx + dz + (SQRT2 - 2) * min(dx, dz)) * 1.02;
  };
  push(start, h(start));
  let best = start,
    bestH = h(start),
    n = 0;
  while (heapSize) {
    const c = pop();
    if (shut[c] === round) continue;
    shut[c] = round;
    if (c === goal) {
      best = c;
      break;
    }
    const hc = h(c);
    if (hc < bestH) (bestH = hc), (best = c);
    if (++n > limit) break;
    const ix = c % NX,
      iz = floor(c / NX);
    for (const [dx, dz, w] of DIRS) {
      const jx = ix + dx,
        jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
      const k = jz * NX + jx,
        g = grid[k];
      if (g === 2 || shut[k] === round) continue;
      // En diagonal, sin cortar esquinas.
      if (dx && dz && (grid[iz * NX + jx] === 2 || grid[jz * NX + ix] === 2)) continue;
      if (foe) {
        const px = cx(k) - foe.x,
          pz = cz(k) - foe.z;
        if (px * px + pz * pz < foeR) continue;
      }
      const cost = gScore[c] + w * (g === 1 ? 4 : mode && parked[mode][k] ? 14 : 1);
      if (stamp[k] === round && gScore[k] <= cost) continue;
      stamp[k] = round;
      gScore[k] = cost;
      parent[k] = c;
      push(k, cost + h(k));
    }
  }
  lastExpanded = n;
  const cells = [];
  for (let c = best; c !== -1 && cells.length < 2000; c = parent[c]) cells.push(c);
  cells.reverse();
  const path = cells.map((c) => ({ x: cx(c), z: cz(c), low: grid[c] === 1 }));
  if (best === goal) path.push({ x: to.x, z: to.z, low: false });
  path.leg = !!leg; // es solo el próximo tramo: al llegar hay que pedir otro
  return path.length ? path : null;
}
