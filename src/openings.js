// Puertas y vidrios del mapa. El servidor decide qué se abre y qué se rompe y avisa solo ese
// cambio; el que entra tarde recibe la lista completa. Las puertas las abre y las cierra cada uno
// (F, o el botón en el celular): cerradas frenan el paso y tapan la vista; una bala las atraviesa.
// Los bots las abren al pasar y las cierran detrás.
import { panes, doors, solids } from './map.js';
const { abs, floor, hypot } = Math;
const SIZE = 8,
  grid = new Map(),
  key = (i, j) => i * 4096 + j;
for (const [list, name] of [[panes, 'panes'], [doors, 'doors']])
  for (const o of list)
    for (let i = floor((o.x - 2.2) / SIZE); i <= floor((o.x + 2.2) / SIZE); i++)
      for (let j = floor((o.z - 2.2) / SIZE); j <= floor((o.z + 2.2) / SIZE); j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, { panes: [], doors: [] });
        grid.get(k)[name].push(o);
      }
const around = (x, z) => grid.get(key(floor(x / SIZE), floor(z / SIZE)));
export const REACH = 1.9, // a qué distancia se puede abrir una puerta
  HOLD = 1.6; // segundos que sigue abierta la que abrió un bot cuando no queda nadie
export function restore() {
  for (const p of panes) p.broken = false;
  for (const b of solids) if (b.fallen) b.fallen = false;
  for (const d of doors) (d.solid.fallen = d.auto = false), (d.left = 0);
}
export const snapshot = () => ({ broken: panes.filter((p) => p.broken).map((p) => p.i), open: doors.filter((d) => d.solid.fallen).map((d) => d.i),
  // Árboles y alambrados que ya tumbó un vehículo.
  // Las piezas de las obras van en el estado (liberation/obras.js).
  down: solids.flatMap((b, i) => (b.fallen && b.kind !== 'door' && b.obra === undefined ? [i] : [])) });
export function load({ broken = [], open = [], down = [] } = {}) {
  restore();
  for (const i of broken) if (panes[i]) panes[i].broken = true;
  for (const i of open) if (doors[i]) doors[i].solid.fallen = true;
  for (const i of down) if (solids[i]) solids[i].fallen = true;
}
// Vidrios que atraviesa un disparo, en orden no garantizado. drop: caída por metro².
export function crossed(x, y, z, dx, dy, dz, range, drop = 0) {
  const out = [];
  for (const p of panes) {
    if (p.broken) continue;
    const dir = p.along ? dz : dx;
    if (abs(dir) < 1e-5) continue;
    const t = ((p.along ? p.z : p.x) - (p.along ? z : x)) / dir;
    if (t < 0 || t > range + 0.05) continue;
    const side = p.along ? x + dx * t - p.x : z + dz * t - p.z,
      up = y + dy * t - drop * t * t - p.y;
    if (abs(side) < p.w / 2 && up > 0 && up < p.h) out.push(p);
  }
  return out;
}
export const nearPanes = (x, y, z, r) => panes.filter((p) => !p.broken && abs(p.x - x) < r && abs(p.z - z) < r && hypot(p.x - x, p.y + p.h / 2 - y, p.z - z) < r);
// Vidrio que atraviesa algo lanzado en este paso (de o a p). La granada lo rompe y pierde fuerza.
export function smashed(ox, oy, oz, p, skip = null) {
  const dx = p.x - ox, dy = p.y - oy, dz = p.z - oz;
  for (const g of around(p.x, p.z)?.panes || []) {
    if (g.broken || skip?.has(g)) continue;
    const a = g.along ? oz - g.z : ox - g.x,
      b = g.along ? p.z - g.z : p.x - g.x;
    if (a * b > 0 || a === b) continue;
    const t = a / (a - b),
      side = g.along ? ox + dx * t - g.x : oz + dz * t - g.z,
      up = oy + dy * t - g.y;
    if (abs(side) < g.w / 2 + 0.03 && up > -0.03 && up < g.h + 0.03) return g;
  }
  return null;
}
export const GLASS_DRAG = 0.78; // velocidad que conserva la granada al romper un vidrio
// Puerta que tiene a mano: cerca y más o menos adelante de donde mira.
export function doorNear(p) {
  let best = null,
    least = REACH;
  for (const d of around(p.x, p.z)?.doors || []) {
    if (d.gone || abs(p.y - d.y) > 1.6) continue;
    const dx = d.x - p.x,
      dz = d.z - p.z,
      l = hypot(dx, dz);
    if (l >= least || (l > 0.7 && (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / l < 0.35)) continue;
    least = l;
    best = d;
  }
  return best;
}
// ¿Hay alguien parado en el vano? Con alguien ahí no se cierra.
const inWay = (d, list) => list.some((p) => abs(p.y - d.y) < 1.6 && abs(d.along ? p.z - d.z : p.x - d.x) < 0.5 && abs(d.along ? p.x - d.x : p.z - d.z) < d.w / 2 + 0.35);
// Abre o cierra. people: todos los que están a pie. Devuelve si cambió.
export function turnDoor(d, people) {
  if (d.gone || (d.solid.fallen && inWay(d, people))) return false;
  d.solid.fallen = !d.solid.fallen;
  d.auto = false;
  return true;
}
// Bots: abren la puerta que tienen por delante; people son todos. change(d, abierta).
export function tickDoors(bots, people, dt, change) {
  const busy = new Set();
  for (const p of bots)
    for (const d of around(p.x, p.z)?.doors || []) if (hypot(d.x - p.x, d.z - p.z) < 1.35 && abs(p.y - d.y) < 1.6) busy.add(d);
  for (const d of busy) {
    d.left = HOLD;
    if (!d.solid.fallen) (d.solid.fallen = d.auto = true), change(d, true);
  }
  for (const d of doors)
    if (d.auto && d.solid.fallen && !busy.has(d) && !d.gone) {
      d.left = (d.left || 0) - dt;
      if (d.left <= 0 && !inWay(d, people)) (d.solid.fallen = d.auto = false), change(d, false);
    }
}
// Cuerpos que pasan por una ventana: la rompen.
export function bumped(p) {
  return (around(p.x, p.z)?.panes || []).filter((g) => !g.broken && abs((g.along ? p.z : p.x) - (g.along ? g.z : g.x)) < 0.42 && abs((g.along ? p.x : p.z) - (g.along ? g.x : g.z)) < g.w / 2 + 0.1 && p.y + 1.6 > g.y && p.y < g.y + g.h);
}
