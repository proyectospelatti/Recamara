// Pone en el mapa los objetos hechos en Blender (props-liberation.js) con sus cuerpos para caminar y chocar.
// Lo usan el istmo (costa.js) y la ciudad (ciudad.js).
import { PROPS } from '../props-liberation.js';
const { abs, min, max, sin, cos, ceil } = Math;
// Material de la pieza -> qué es para las balas, los pasos y los choques.
const KIND = { metal: 'metalbox', hormigon: 'housewall', tierra: 'housewall', madera: 'housecover', tela: 'lona', goma: 'housecover', plastico: 'housecover' };
// Lo que un blindado aplasta al pasar.
const CRUSH = new Set(['pallet_cajones', 'caja_us', 'caja_ru', 'bidon', 'carpa_chica', 'bolsas_recto', 'bolsas_curva', 'concertina', 'mesa_mando', 'arsenal', 'taller', 'sanitario', 'boyarines', 'redes_pesca', 'cajones_pescado', 'trampa_langosta', 'cartel_calle', 'cartel_pare', 'banco_plaza', 'cesto', 'contenedor_basura', 'puesto_frutas', 'puesto_telas', 'buzon', 'fardos', 'tranquera', 'alambrado', 'cerco_tablas', 'lena', 'red_camuflaje', 'farol_plaza', 'bebedero', 'bote_goma', 'parada_colectivo']);
// Tramos que se empalman: se tocan en las puntas.
const CHAIN = new Set(['hesco_recto', 'concertina', 'alambrado', 'cerco_tablas', 'muelle_tramo', 'barrera_hormigon']);
// calzada: metros hasta el borde del camino (negativo encima). agua: altura del agua en ese punto.
export function colocador({ height, clear, solids, library }, { calzada, agua, pisa }) {
  // Pone un objeto de la biblioteca. free: no mira si el lugar está ocupado; way: metros que deja libres al camino.
  function poner(k, x, z, giro = 0, { y, free = false, way = 0.6, color } = {}) {
    const p = PROPS[k],
      c = cos(giro),
      s = sin(giro),
      [a, , b] = p.medidas,
      w = abs(c) * a + abs(s) * b,
      d = abs(s) * a + abs(c) * b;
    if (!free) {
      if (pisa?.(x, z, w, d)) return null;
      if (y === undefined && (height(x, z) < agua(x, z) + 0.4 || calzada(x, z) < min(6, min(w, d) / 2) + way)) return null;
      if (CHAIN.has(k) ? !clear(x, z, w * 0.8, d * 0.8, 0) : !clear(x, z, w, d, 0.2)) return null;
    }
    const e = [height(x, z), height(x - w * 0.35, z - d * 0.35), height(x + w * 0.35, z + d * 0.35), height(x - w * 0.35, z + d * 0.35), height(x + w * 0.35, z - d * 0.35)],
      Y = y ?? (max(...e) - min(...e) > 0.5 ? min(...e) + 0.1 : (e[0] + min(...e)) / 2) - 0.02,
      list = [];
    const put = (lx, ly, lz, bw, bh, bd, mat, pen) => {
      const deep = ly < 0.35 && y === undefined ? 0.4 : 0;
      list.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, y: Y + ly - deep, w: bw, h: bh + deep, d: bd, kind: (pen && mat === 'tela') || mat === 'tela' ? 'lona' : KIND[mat] || 'housecover', house: list });
    };
    for (const o of p.col) {
      const mat = o.mat ?? p.mat,
        pen = o.pen ?? p.pen;
      if (o.t === 'cil') {
        const r = o.r;
        if (r < 0.7) put(o.c[0], o.c[1], o.c[2], r * 1.85, o.h, r * 1.85, mat, pen);
        else for (const [i, j] of [[0.96, 0.36], [0.36, 0.96], [0.72, 0.72]]) put(o.c[0], o.c[1], o.c[2], r * 2 * i, o.h, r * 2 * j, mat, pen);
        continue;
      }
      const [bw, bh, bd] = o.m,
        g = giro + (o.giro || 0),
        cg = abs(cos(g)),
        sg = abs(sin(g)),
        y0 = o.c[1] - bh / 2;
      if (sg < 0.02) put(o.c[0], y0, o.c[2], bw, bh, bd, mat, pen);
      else if (cg < 0.02) put(o.c[0], y0, o.c[2], bd, bh, bw, mat, pen);
      else {
        // Girado: las cajas de la física no giran, así que lo largo se reparte en cubos.
        const long = max(bw, bd),
          thin = min(bw, bd),
          n = max(1, min(14, ceil(long / max(thin, 0.5)))),
          q = o.giro || 0,
          size = max(0.12, thin * 0.94);
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * long,
            [ux, uz] = bw >= bd ? [cos(q) * t, -sin(q) * t] : [sin(q) * t, cos(q) * t];
          put(o.c[0] + ux, y0, o.c[2] + uz, max(size, (long / n) * (bw >= bd ? cg : sg)), bh, max(size, (long / n) * (bw >= bd ? sg : cg)), mat, pen);
        }
      }
    }
    if (CRUSH.has(k)) for (const o of list) o.soft = list;
    solids.push(...list);
    const it = { k, x, y: Y, z, giro, color, solids: list };
    library.push(it);
    return it;
  }
  return poner;
}
