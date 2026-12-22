import * as T from 'three';
import { blenderModel } from './modelos.js';

// Cohete hecho en Blender, con la llama del motor: un cono brillante que titila.
export function rocketModel() {
  const g = new T.Group();
  g.add(blenderModel('rocket', false).body.clone());
  const flame = new T.Mesh(
    new T.ConeGeometry(0.03, 0.34, 10, 1, true).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  flame.position.z = 0.46;
  flame.rotation.x = Math.PI; // la punta de la llama hacia atrás (+Z)
  flame.name = 'flame';
  g.add(flame);
  return g;
}
