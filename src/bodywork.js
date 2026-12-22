import * as T from 'three';
import { rad } from './parts.js';
// Chapistería compartida por los vehículos: costados recortados, superficies continuas y piezas sueltas.
// Chapa recortada con la silueta lateral (z, y), de espesor t, centrada en x.
export function plate(add, c, x, t, pts, bevel = 0.012, holes = []) {
  const s = new T.Shape();
  pts(s);
  for (const h of holes) {
    const p = new T.Path();
    h(p);
    s.holes.push(p);
  }
  const g = new T.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 14 });
  g.rotateY(-rad);
  g.translate(x + (t - bevel * 2) / 2, 0, 0);
  add(g, c, [0, 0, 0]);
}
// Superficie continua entre secciones: cada una es una z y su perfil de puntos (x, y).
export function loft(add, c, rows) {
  const n = rows[0].p.length,
    pos = [],
    uv = [],
    idx = [];
  rows.forEach(({ z, p }) => p.forEach(([x, y, dz = 0]) => (pos.push(x, y, z + dz), uv.push(x * 0.5, z * 0.5))));
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + 1,
        d = a + n,
        e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  add(g, c, [0, 0, 0]);
}
// Perfil de tapa abovedada: del borde izquierdo al derecho, con esquinas redondeadas.
export const crown = (w, y, r, up, n = 9) =>
  Array.from({ length: n * 2 + 1 }, (_, i) => {
    const u = (i - n) / n,
      x = Math.sign(u) * w * Math.min(1, Math.abs(u) * 1.06),
      edge = Math.max(0, (Math.abs(x) - (w - r)) / r);
    return [x, y + up * (1 - (x / w) ** 2) - r * (1 - Math.sqrt(Math.max(0, 1 - edge * edge)))];
  });

// Curva suave entre pasarruedas: guardabarros que envuelve la rueda, con el borde vuelto hacia abajo.
// c: centro [y, z] de la rueda; de a0 a a1 (0 = arriba, positivo = atrás); rows: [x, radio] del perfil.
export function wing(add, c, side, [cy, cz], a0, a1, rows, steps = 16) {
  const list = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    list.push(rows.map(([x, r]) => [side * x, cy + Math.cos(a) * r, cz + Math.sin(a) * r]));
  }
  const pos = [],
    idx = [],
    n = rows.length;
  for (const row of list) for (const p of row) pos.push(...p);
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + 1,
        d = a + n,
        e = d + 1;
      if (side > 0) idx.push(a, d, b, b, d, e);
      else idx.push(a, b, d, b, e, d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  add(g, c, [0, 0, 0]);
}
// Bidón de 20 litros: cuerpo redondeado, X estampada en las caras, tres manijas y tapa.
export function can({ b, rod }, c, [x, y, z], w, h, d, yaw = 0) {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw),
    at = (dx, dy, dz) => [x + dx * cs + dz * sn, y + dy, z - dx * sn + dz * cs],
    lit = new T.Color(c).multiplyScalar(1.12).getHex(),
    low = new T.Color(c).multiplyScalar(0.72).getHex();
  b(c, [x, y, z], [w, h, d], [0, yaw, 0], Math.min(w, d) * 0.22);
  for (const s of [-1, 1]) {
    const f = s * (d / 2 + 0.001);
    for (const q of [-1, 1]) rod(lit, at(-q * w * 0.33, -h * 0.36, f), at(q * w * 0.33, h * 0.3, f), 0.011, 0.011, 6);
    rod(low, at(-w * 0.4, -h * 0.4, f), at(w * 0.4, -h * 0.4, f), 0.006, 0.006, 5);
  }
  for (const s of [-1, 0, 1]) rod(low, at(-w * 0.2, h * 0.5 + 0.035, s * d * 0.28), at(w * 0.2, h * 0.5 + 0.035, s * d * 0.28), 0.009, 0.009, 7);
  for (const q of [-1, 1]) b(low, at(q * w * 0.2, h * 0.5 + 0.015, 0), [0.016, 0.05, d * 0.66], [0, yaw, 0], 0.004);
  rod(0x1b1e1d, at(w * 0.36, h * 0.48, 0), at(w * 0.4, h * 0.5 + 0.035, 0), 0.024, 0.022, 12);
  b(0x1b1e1d, [x, y - h * 0.12, z], [w * 1.03, 0.03, d * 1.05], [0, yaw, 0], 0.004);
}
