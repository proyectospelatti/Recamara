import * as T from 'three';
import { group, shadow, label, parts, materialFor } from './parts.js';
import { weather, updateJeep } from './jeep.js';
import { pieces, wheel, HINGE } from './livianos.js';
import raw from './modelos/camion.bin';
// Camión de carga 6×6 (blender/camion.py). Lleva los suministros del puerto a los sectores: los bultos de la
// caja aparecen de a tercios según lo que cargue. Misma cabina que la camioneta, frente hacia -Z.
const cache = [];
export const CARGO_AXLES = [-1.575, 1.575, 2.62];
export function camion(team) {
  if (cache[team]) return cache[team].clone();
  const v = group(),
    get = (node) => pieces('camion', node, team, weather, raw, 4);
  v.add(shadow(3.6, 8.6));
  for (const node of ['cuerpo', 'detalle'])
    for (const m of get(node)) (m.name = m.material === materialFor('canvas') ? 'tarp' : node === 'cuerpo' ? 'body' : 'inside'), (m.userData.dents = true), v.add(m);
  const [hx, hz] = HINGE.truck;
  for (const s of [-1, 1]) {
    const door = new T.Group();
    door.name = s < 0 ? 'doorL' : 'doorR';
    door.position.set(s * hx, 0, hz);
    for (const m of get(s < 0 ? 'puertaI' : 'puertaD')) m.position.set(-s * hx, 0, -hz), (m.userData.dents = true), door.add(m);
    v.add(door);
  }
  for (let i = 0; i < 3; i++) {
    const g = group();
    g.name = 'carga' + i;
    g.add(...get('carga' + i));
    g.visible = false;
    v.add(g);
  }
  const glass = new T.MeshStandardMaterial({ color: 0x9fb4b9, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.4, depthWrite: false, side: T.DoubleSide });
  for (const pts of [[[0.84, 1.265, -0.945], [-0.84, 1.265, -0.945], [-0.73, 1.89, -0.51], [0.73, 1.89, -0.51]], [[-0.62, 1.27, 0.385], [0.62, 1.27, 0.385], [0.58, 1.8, 0.325], [-0.58, 1.8, 0.325]]]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    const m = new T.Mesh(g, glass);
    m.name = 'glass';
    v.add(m);
  }
  {
    const { rod: r, ring: o, end: fin } = parts(1);
    o(0x1b1e1d, [0, 0, 0], 0.177, 0.018);
    for (let i = 0; i < 3; i++) r(0x2c2e2b, [0, 0, 0], [0.17 * Math.sin(i * 2.094), -0.17 * Math.cos(i * 2.094), 0], 0.017);
    r(0x1b1e1d, [0, 0, -0.03], [0, 0, 0.024], 0.056);
    const helm = fin('rubber');
    helm.name = 'helm';
    helm.position.set(-0.41, 1.265, -0.556);
    v.add(helm);
  }
  for (const s of [-1, 1])
    for (const z of CARGO_AXLES) {
      const w = wheel(team);
      w.position.set(0.878 * s, 0.43, z);
      w.name = 'wheel';
      v.add(w);
    }
  // Rueda de auxilio parada entre la cabina y la caja, del lado de afuera.
  for (const z of [3.4, -2.69]) {
    const tag = label(team ? 'S2 • 740' : 'S1 • 731');
    tag.scale.set(0.36, 0.075, 1);
    tag.position.set(z > 0 ? -0.35 : 0.36, z > 0 ? 1.34 : 0.6, z > 0 ? 3.402 : -2.499);
    if (z < 0) tag.rotation.y = Math.PI;
    v.add(tag);
  }
  cache[team] = v;
  return v.clone();
}
export function updateCamion(obj, v, dt, steer = 0) {
  updateJeep(obj, v, dt, steer);
  // Cuántos bultos se ven: la carga llega de a tercios.
  const n = v.hp > 0 ? Math.ceil(((v.load || 0) / 100) * 3 - 0.01) : 0,
    u = obj.userData;
  if (u.shown === n) return;
  u.shown = n;
  for (const g of obj.children) if (g.name.startsWith('carga')) g.visible = +g.name[5] < n;
}
