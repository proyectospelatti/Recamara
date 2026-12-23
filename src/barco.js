import * as T from 'three';
import { pieces } from './livianos.js';
import raw from './modelos/barco.bin';
// Barco de abastecimiento (blender/barco.py), proa hacia -Z y línea de agua en y = 0.
export function barco() {
  const g = new T.Group();
  for (const node of ['casco', 'carga'])
    for (const m of pieces('barco', node, 0, null, raw, 16)) (m.name = node), g.add(m);
  return g;
}
