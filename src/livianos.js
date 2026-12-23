import * as T from 'three';
import { camoFor, materialFor } from './parts.js';
import { blenderParts } from './modelos.js';
import raw from './modelos/livianos.bin';

// 4×4 y camioneta hechos en Blender (blender/livianos.py). Acá se arman las mallas: carrocería,
// puertas con bisagra y ruedas. Todas las piezas están en coordenadas del vehículo, frente hacia -Z.
export const HINGE = { jeep: [0.872, -0.57], truck: [0.872, -0.855] };
const packs = new Map();
let lens = null;
// Ópticas y espejos: compartidos con el cuatriciclo, brillan apenas para leerse también en la sombra.
export const lensFor = (mat) =>
  (lens ??= {
    faro: new T.MeshStandardMaterial({ color: 0xc9d3da, emissive: 0xe8eef2, emissiveIntensity: 0.22, roughness: 0.1, metalness: 0.35 }),
    stop: new T.MeshStandardMaterial({ color: 0xb3190f, emissive: 0x7a0d06, emissiveIntensity: 0.7, roughness: 0.2 }),
    guino: new T.MeshStandardMaterial({ color: 0xf08a24, emissive: 0x7a3a06, emissiveIntensity: 0.5, roughness: 0.22 }),
    espejo: new T.MeshStandardMaterial({ color: 0xaebcc2, roughness: 0.06, metalness: 0.95 }),
  })[mat];
// Mallas de un nodo del archivo: la chapa ('paint' o 'armor') va blanca y se tiñe con el camuflaje.
export function pieces(of, node, team, weather, file = raw, scale = 3.2, floor = -0.25, dusty = 0.7) {
  if (!packs.has(file)) packs.set(file, blenderParts(file, scale));
  const parts = packs.get(file);
  const paint = new T.Color(team ? 0x9c8761 : 0x5d634c);
  return parts
    .filter((p) => p.of === of && p.node === node)
    .map(({ mat, geo }) => {
      const g = geo.clone(),
        c = g.attributes.color;
      if (mat === 'paint' || mat === 'armor') {
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * paint.r, c.getY(i) * paint.g, c.getZ(i) * paint.b);
        weather?.(g);
      }
      const m = new T.Mesh(g, mat === 'paint' || mat === 'armor' ? camoFor(mat, team, floor, dusty) : lensFor(mat) || materialFor(mat));
      m.castShadow = m.receiveShadow = true;
      return m;
    });
}
// Carrocería completa sobre v. Lo marcado con dents se abolla (deformJeep).
export function hull(v, kind, team, weather) {
  for (const node of ['cuerpo', 'detalle'])
    for (const m of pieces(kind, node, team, weather)) {
      m.name = node === 'cuerpo' ? 'body' : 'inside';
      m.userData.dents = true;
      v.add(m);
    }
  const [hx, hz] = HINGE[kind];
  for (const s of [-1, 1]) {
    const door = new T.Group();
    door.name = s < 0 ? 'doorL' : 'doorR';
    door.position.set(s * hx, 0, hz);
    for (const m of pieces(kind, s < 0 ? 'puertaI' : 'puertaD', team, weather)) {
      m.position.set(-s * hx, 0, -hz);
      m.userData.dents = true;
      door.add(m);
    }
    v.add(door);
  }
}
const wheels = [];
export function wheel(team) {
  if (!wheels[team]) {
    wheels[team] = new T.Group();
    wheels[team].add(...pieces('rueda', 'rueda', team));
  }
  return wheels[team].clone();
}
