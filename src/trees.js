import * as T from 'three';
import { LEAF_PHOTO, openPhoto, track } from './fotos.js';
import { unaVez, gastar } from './memoria.js';
// Árboles con volumen: ramas que salen del tronco y, en las puntas, ramilletes de hojas que miran
// para todos lados. Cada copa es una sola malla repetida; las medidas van de 0 a 1 (ancho y alto) y
// "ratio" es cuánto más angosta que alta queda en el mundo, para que las hojas no salgan estiradas.
const { sin, cos, PI, sqrt, abs, min, max } = Math,
  tau = PI * 2;
function seeded(seed) {
  let n = seed >>> 0;
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
// Textura recortada con el color extendido por fuera del borde: sin halo oscuro en las hojas.
function cutout(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  draw(x);
  const src = x.getImageData(0, 0, w, h).data,
    out = new Uint8Array(w * h * 4),
    mean = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < src.length; i += 4)
    if (src[i + 3] > 200) (mean[0] += src[i]), (mean[1] += src[i + 1]), (mean[2] += src[i + 2]), n++;
  for (let y = 0; y < h; y++)
    for (let k = 0; k < w; k++) {
      const a = ((h - 1 - y) * w + k) * 4,
        b = (y * w + k) * 4,
        solid = src[a + 3] > 40;
      for (let q = 0; q < 3; q++) out[b + q] = solid ? src[a + q] : mean[q] / (n || 1);
      out[b + 3] = src[a + 3];
    }
  const t = new T.DataTexture(out, w, h);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
// Follaje sacado de una foto recortada. Una sola textura por especie, compartida por todos los que la usan.
// Mientras se abre no se ve nada; si el aparato no puede abrirla, queda la dibujada por código.
const photos = new Map();
export function leafPhoto(name, drawn, S = 512) {
  if (photos.has(name)) return photos.get(name);
  const t = new T.DataTexture(new Uint8Array(S * S * 4), S, S);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  photos.set(name, t);
  track(
    openPhoto(LEAF_PHOTO[name])
      .then((bmp) => {
        const c = document.createElement('canvas');
        (c.width = S), (c.height = S * 2);
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(bmp, 0, 0, S, S * 2);
        bmp.close?.();
        const src = x.getImageData(0, 0, S, S * 2).data,
          out = t.image.data;
        for (let j = 0; j < S; j++) {
          const to = (S - 1 - j) * S * 4;
          for (let i = 0, a = j * S * 4, m = (j + S) * S * 4; i < S * 4; i += 4) {
            out[to + i] = src[a + i];
            out[to + i + 1] = src[a + i + 1];
            out[to + i + 2] = src[a + i + 2];
            out[to + i + 3] = src[m + i];
          }
        }
        c.width = c.height = 0;
        gastar(LEAF_PHOTO[name]);
        unaVez(t).needsUpdate = true;
      })
      .catch((e) => {
        const d = drawn?.();
        if (!d?.image?.data) throw e;
        t.image = d.image;
        t.needsUpdate = true;
      }),
  );
  return t;
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
// Ramillete de hoja ancha: ramitas que se abren desde abajo, con hojas de a pares y su nervadura.
export const broadleaf = (hue = 88, seed = 5) =>
  cutout(512, 512, (x) => {
    x.scale(2, 2);
    const r = seeded(seed),
      leaf = (px, py, a, s, light) => {
        x.save();
        x.translate(px, py);
        x.rotate(a);
        const h = hue + (r() - 0.5) * 20,
          sat = 24 + r() * 14,
          l = light + (r() - 0.5) * 9;
        const g = x.createLinearGradient(0, -s * 0.4, 0, s * 0.4);
        g.addColorStop(0, hsl(h, sat, l + 6));
        g.addColorStop(0.5, hsl(h, sat, l));
        g.addColorStop(1, hsl(h + 5, sat, l - 6));
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(0, 0);
        x.bezierCurveTo(s * 0.25, -s * 0.46, s * 0.75, -s * 0.4, s, 0);
        x.bezierCurveTo(s * 0.75, s * 0.4, s * 0.25, s * 0.46, 0, 0);
        x.fill();
        x.strokeStyle = hsl(h - 8, sat - 6, l + 13);
        x.lineWidth = 0.9;
        x.beginPath();
        x.moveTo(1, 0);
        x.lineTo(s * 0.9, 0);
        x.stroke();
        x.restore();
      };
    // De atrás (oscuras) hacia adelante (claras)
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 12; i++) {
        const a = -PI / 2 + ((i + 0.5) / 12 - 0.5) * 4.6 + (r() - 0.5) * 0.35,
          len = (66 + r() * 58) * (layer === 2 ? 0.82 : 1),
          bend = (r() - 0.5) * 0.7;
        let px = 128 + (r() - 0.5) * 22,
          py = 168 + (r() - 0.5) * 24,
          d = a;
        x.strokeStyle = '#4d4630';
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(px, py);
        const at = [];
        for (let k = 0; k < 11; k++) {
          px += (cos(d) * len) / 11;
          py += (sin(d) * len) / 11;
          d += bend / 11;
          x.lineTo(px, py);
          at.push([px, py, d]);
        }
        x.stroke();
        at.forEach(([qx, qy, qd], k) => {
          for (const s of [-1, 1]) leaf(qx, qy, qd + s * (0.75 + r() * 0.5), 8 + r() * 5.5 - k * 0.15, 16 + layer * 6 + r() * 7);
          if (k === 10) leaf(qx, qy, qd, 12, 23 + layer * 6);
        });
      }
  });
// Rama de pino: eje y ramitas con agujas cortas, más tupidas y claras hacia la punta.
export const needles = (seed = 9) =>
  cutout(512, 512, (x) => {
    x.scale(2, 2);
    const r = seeded(seed);
    const twig = (x0, y0, x1, y1, w, dens) => {
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) * dens),
        a = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = r(),
          s = r() < 0.5 ? -1 : 1,
          l = w * (0.7 + r() * 0.5) * (1 - 0.35 * t),
          q = a + s * (0.65 + r() * 0.5);
        x.strokeStyle = hsl(98 + r() * 36, 20 + r() * 15, 13 + r() * 15 + t * 8);
        x.lineWidth = 0.95;
        x.beginPath();
        const px = x0 + (x1 - x0) * t,
          py = y0 + (y1 - y0) * t;
        x.moveTo(px, py);
        x.lineTo(px + cos(q) * l, py + sin(q) * l);
        x.stroke();
      }
      x.strokeStyle = '#4a3d2a';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(x0, y0);
      x.lineTo(x1, y1);
      x.stroke();
    };
    for (let i = 0; i < 13; i++) {
      const t = i / 13,
        y = 248 - t * 206,
        l = 112 * sin(PI * min(1, 0.2 + t * 0.78)) ** 0.8;
      for (const s of [-1, 1]) twig(128, y, 128 + s * l * (0.85 + r() * 0.15), y - 22 - r() * 16 + 14 * (1 - t), 11, 2.9);
    }
    twig(128, 252, 128, 8, 12, 3.2);
  });
// Follaje de ciprés: penachos escamosos que suben.
export const scales = (seed = 21) =>
  cutout(512, 512, (x) => {
    x.scale(2, 2);
    const r = seeded(seed);
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 62; i++) {
        let px = 128 + (r() - 0.5) * 130,
          py = 250 - r() * 70,
          d = -PI / 2 + (px - 128) * 0.0045 + (r() - 0.5) * 0.3;
        const n = 12 + ((r() * 13) | 0);
        for (let k = 0; k < n; k++) {
          const s = (1 - k / (n + 2)) * (4.4 + r() * 2);
          x.fillStyle = hsl(98 + r() * 28, 20 + r() * 13, 11 + layer * 5 + r() * 8 + (k / n) * 7);
          for (const q of [-1, 0, 1]) {
            x.beginPath();
            x.ellipse(px + q * s * 0.65, py - (q ? 0 : s * 0.4), s * 0.42, s * 0.95, d + PI / 2 + q * 0.5, 0, tau);
            x.fill();
          }
          px += cos(d) * 8;
          py += sin(d) * 8;
          d += (r() - 0.5) * 0.24;
          if (py < 12 || px < 14 || px > 242) break;
        }
      }
  });

// Acumulador de hojas (tarjetas) y ramas (caños afinados).
function builder(ratio) {
  const p = [],
    n = [],
    uv = [],
    col = [],
    idx = [],
    quads = [],
    wood = { p: [], n: [], idx: [] };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  return {
    // Tarjeta con base en at, que crece según up, con ancho según side. normal: luz de esa parte de la copa.
    card(at, up, side, w, h, normal, light, flip = false, bend = 0) {
      const b = p.length / 3,
        out = V(0, 0, 0).crossVectors(side, up).normalize();
      const rows = bend ? 2 : 1,
        quad = [];
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        for (const s of [-1, 1]) {
          const q = at.clone().addScaledVector(up, h * t).addScaledVector(side, (s * w) / 2).addScaledVector(out, bend * t * t);
          p.push(q.x / ratio, q.y, q.z / ratio);
          n.push(normal.x, normal.y, normal.z);
          uv.push(flip === s > 0 ? 0 : 1, t);
          const l = light * (0.78 + 0.3 * t);
          col.push(l, l, l * 0.97);
        }
        if (j) quad.push(b + j * 2 - 2, b + j * 2 - 1, b + j * 2 + 1, b + j * 2 - 2, b + j * 2 + 1, b + j * 2);
      }
      quads.push(quad);
    },
    limb(points, r0, r1, sides = 5) {
      const b = wood.p.length / 3,
        dir = V(0, 0, 0),
        a = V(0, 0, 0),
        c = V(0, 0, 0);
      points.forEach((q, j) => {
        dir.subVectors(points[min(j + 1, points.length - 1)], points[max(0, j - 1)]).normalize();
        a.crossVectors(dir, abs(dir.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
        c.crossVectors(dir, a);
        const r = r0 + ((r1 - r0) * j) / (points.length - 1);
        for (let k = 0; k <= sides; k++) {
          const t = (k / sides) * tau,
            nx = a.x * cos(t) + c.x * sin(t),
            ny = a.y * cos(t) + c.y * sin(t),
            nz = a.z * cos(t) + c.z * sin(t);
          wood.p.push((q.x + nx * r) / ratio, q.y + ny * r, (q.z + nz * r) / ratio);
          wood.n.push(nx, ny, nz);
          if (j && k) {
            const i = b + j * (sides + 1) + k,
              o = i - sides - 1;
            wood.idx.push(o - 1, o, i - 1, o, i, i - 1);
          }
        }
      });
    },
    done() {
      // Mezcladas: dibujando solo una parte (calidad baja) la copa se raliza pareja.
      const mix = seeded(99);
      for (let i = quads.length - 1; i > 0; i--) {
        const j = (mix() * (i + 1)) | 0;
        [quads[i], quads[j]] = [quads[j], quads[i]];
      }
      for (const q of quads) idx.push(...q);
      const make = (o, extra) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3));
        if (extra) {
          g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
          g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        }
        g.setIndex(o.idx);
        return g;
      };
      return { leaves: make({ p, n, idx }, true), wood: wood.idx.length ? make(wood) : null };
    },
    V,
  };
}
// Árbol de copa ancha: ramas principales que se abren, cada una con su masa de follaje.
// fine: tamaño de los ramilletes; con hojas grandes van más chicos y más.
export function broadCrown(seed, dense = 1, ratio = 1.05, fine = 1) {
  const B = builder(ratio),
    r = seeded(seed),
    { V } = B,
    lumps = [],
    mid = V(0, 0.5, 0),
    n = 7;
  // El eje sigue desde el tronco y termina dentro de la copa.
  const lean = V((r() - 0.5) * 0.09, 0, (r() - 0.5) * 0.09);
  B.limb([V(0, -0.06, 0), V(lean.x * 0.4, 0.2, lean.z * 0.4), V(lean.x, 0.46, lean.z), V(lean.x * 1.5, 0.72, lean.z * 1.5)], 0.026, 0.008, 6);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.5,
      low = i / (n - 1),
      R = 0.27 + 0.07 * r() - 0.09 * low,
      y = 0.36 + 0.3 * low + (r() - 0.5) * 0.08,
      c = V(cos(a) * R * ratio, y, sin(a) * R * ratio);
    lumps.push([c, 0.215 + r() * 0.05 - 0.02 * low]);
    const y0 = 0.05 + 0.33 * low;
    B.limb([V(lean.x * y0 * 2, y0, lean.z * y0 * 2), V(c.x * 0.45, y0 + (y - y0) * 0.38, c.z * 0.45), V(c.x * 0.95, y - 0.02, c.z * 0.95)], 0.0135, 0.004);
  }
  lumps.push([V(lean.x * 1.5, 0.78, lean.z * 1.5), 0.225], [V(0, 0.52, 0), 0.22]);
  for (const [c, s] of lumps) {
    const m = Math.round((22 * dense) / fine ** 1.3),
      size = s * 1.06 * fine * (dense < 0.8 ? 1.2 : 1);
    for (let i = 0; i < m; i++) {
      // Puntos parejos sobre la masa de follaje, con las hojas saliendo hacia afuera.
      const y = 1 - (2 * (i + 0.5)) / m,
        q = sqrt(1 - y * y),
        a = i * 2.39996 + r() * 0.6,
        d = V(cos(a) * q, y * 0.82 + 0.06, sin(a) * q).normalize(),
        at = c.clone().addScaledVector(d, s * (0.3 + r() * 0.22)),
        up = d.clone().add(V((r() - 0.5) * 1.1, 0.25 + r() * 0.5, (r() - 0.5) * 1.1)).normalize(),
        side = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(up).normalize(),
        tip = at.clone().addScaledVector(up, size * 0.6),
        normal = tip.clone().sub(mid).normalize().multiplyScalar(0.6).addScaledVector(d, 0.55).add(V(0, 0.22, 0)).normalize(),
        // Más oscuro adentro y abajo, donde no llega la luz.
        out = min(1, tip.clone().sub(mid).length() / 0.46),
        light = (0.42 + 0.72 * out ** 1.6) * (0.78 + 0.5 * min(1, max(0, tip.y)));
      at.addScaledVector(up, -size * 0.28);
      B.card(at, up, side, size * 1.1, size * 1.1, normal, light, r() < 0.5);
    }
  }
  return B.done();
}
// Pino: pisos de ramas que salen del tronco, se curvan hacia abajo y se achican hacia la punta.
export function pineCrown(seed, dense = 1, ratio = 0.46) {
  const B = builder(ratio),
    r = seeded(seed),
    { V } = B,
    floors = Math.round(15 * (0.55 + 0.45 * dense));
  B.limb([V(0, -0.08, 0), V(0.004, 0.5, 0.003), V(0, 0.97, 0)], 0.0135, 0.002, 6);
  for (let i = 0; i < floors; i++) {
    const t = i / floors,
      y = 0.05 + 0.89 * t ** 0.92,
      reach = ratio * 0.5 * (1 - t) ** 0.82 * (0.66 + 0.5 * r()) + 0.022,
      n = max(4, Math.round((8 - 4 * t) * (0.7 + 0.3 * dense)));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * tau + i * 0.9 + (r() - 0.5) * 0.35,
        drop = -0.18 + 0.75 * t + (r() - 0.5) * 0.22,
        up = V(cos(a), drop, sin(a)).normalize(),
        side = V(-sin(a), (r() - 0.5) * 0.35, cos(a)).normalize(),
        at = V(0, y + (r() - 0.5) * 0.02, 0),
        len = reach * (0.72 + r() * 0.46),
        normal = V(cos(a) * 0.62, 0.72, sin(a) * 0.62).normalize(),
        light = (0.62 + 0.4 * t) * (0.85 + 0.25 * r());
      // side × up mira hacia abajo: la rama cuelga en la punta.
      B.card(at, up, side, len * 0.82 + 0.016, len * 1.08, normal, light, r() < 0.5, len * 0.2 * (side.z * up.x - side.x * up.z > 0 ? 1 : -1));
      if (dense > 0.8 || k % 2 === 0) {
        // Segunda ramita parada: da espesor visto de costado.
        const s2 = V(0, 1, 0).addScaledVector(up, -up.y).normalize();
        B.card(at.clone().addScaledVector(up, len * 0.12), up, s2, len * 0.46, len * 0.92, normal, light * 0.86, r() < 0.5);
      }
    }
  }
  for (let k = 0; k < 3; k++) B.card(V(0, 0.9, 0), V(0, 1, 0), V(cos(k * 1.05), 0, sin(k * 1.05)), 0.05, 0.1, V(0, 1, 0), 1.05);
  return B.done();
}
// Ciprés: llama angosta y tupida de penachos casi verticales.
export function cypressCrown(seed, dense = 1, ratio = 0.24) {
  const B = builder(ratio),
    r = seeded(seed),
    { V } = B,
    m = Math.round(74 * (0.5 + 0.5 * dense));
  B.limb([V(0, -0.1, 0), V(0, 0.6, 0)], 0.013, 0.004, 6);
  for (let i = 0; i < m; i++) {
    const t = ((i + 0.5) / m) ** 0.86,
      a = i * 2.39996 + (r() - 0.5) * 0.4,
      wide = ratio * 0.5 * sin(PI * min(1, 0.13 + 0.87 * t ** 0.72)) ** 0.72 + 0.004,
      size = 0.15 + 0.05 * r() - 0.05 * t,
      d = V(cos(a), 0, sin(a)),
      at = d.clone().multiplyScalar(wide * 0.5);
    at.y = t * 0.86;
    const up = V(d.x * 0.2 * (1 - t), 1, d.z * 0.2 * (1 - t)).normalize(),
      side = V(-d.z, 0, d.x).add(V(d.x, 0, d.z).multiplyScalar((r() - 0.5) * 1.7)).normalize(),
      normal = V(d.x, 0.32 + 0.4 * t, d.z).normalize();
    B.card(at, up, side, size * 0.62, size, normal, (0.66 + 0.36 * t) * (0.82 + 0.3 * r()), r() < 0.5);
  }
  return B.done();
}
// Arbusto: media esfera de ramilletes apoyada en el suelo.
export function shrub(seed, dense = 1, ratio = 1.4) {
  const B = builder(ratio),
    r = seeded(seed),
    { V } = B,
    m = Math.round(15 * dense);
  for (let i = 0; i < m; i++) {
    const y = (i + 0.4) / m,
      q = sqrt(1 - y * y),
      a = i * 2.39996,
      d = V(cos(a) * q, y * 0.8 + 0.1, sin(a) * q).normalize(),
      s = 0.46 + r() * 0.16,
      at = V(d.x * 0.22 * ratio, d.y * 0.24, d.z * 0.22 * ratio),
      up = d.clone().add(V((r() - 0.5) * 0.7, 0.45, (r() - 0.5) * 0.7)).normalize(),
      side = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(up).normalize();
    B.card(at, up, side, s, s, d.clone().add(V(0, 0.4, 0)).normalize(), 0.6 + 0.5 * y, r() < 0.5);
  }
  return B.done();
}
// Matorral para esconderse: planos cruzados con la mata entera y otros volcados hacia afuera, para que
// tape igual desde cualquier lado y también desde arriba. Pocas caras, porque hay miles.
export function thicket(seed, dense = 1) {
  const B = builder(1),
    r = seeded(seed),
    { V } = B,
    core = dense < 0.8 ? 3 : 4,
    rim = dense < 0.8 ? 5 : 8;
  for (let i = 0; i < core; i++) {
    const a = (i / core) * PI + 0.2,
      side = V(cos(a), 0, sin(a)),
      at = V(-sin(a) * 0.05, -0.05, cos(a) * 0.05);
    B.card(at, V(0, 1, 0), side, 0.98, 1.0 - 0.06 * (i % 2), V(0, 1, 0), 0.92, i % 2 > 0);
  }
  for (let i = 0; i < rim; i++) {
    const a = (i / rim) * tau + r() * 0.5,
      d = V(cos(a), 0, sin(a)),
      lean = 0.42 + r() * 0.35,
      up = V(d.x * lean, 1, d.z * lean).normalize(),
      side = V(-d.z, (r() - 0.5) * 0.24, d.x).normalize(),
      s = 0.62 + r() * 0.2,
      at = d.clone().multiplyScalar(0.13 + r() * 0.08);
    at.y = -0.04 + (i % 2) * 0.1;
    B.card(at, up, side, s, s * 0.98, V(d.x * 0.7, 0.75, d.z * 0.7).normalize(), 0.94 + r() * 0.16, r() < 0.5);
  }
  return B.done();
}
// Palmera: hojas plegadas en V que se arquean, faldón de hojas secas y racimos de dátiles.
export function palm(seed = 4127, dense = 1) {
  const p = [],
    n = [],
    uv = [],
    col = [],
    ind = [],
    half = [],
    r = seeded(seed),
    total = Math.round(30 * (0.65 + 0.35 * dense)),
    dead = 9;
  for (let i = 0; i < total + dead; i++) {
    const dry = i >= total,
      a = i * 2.39996 + (r() - 0.5) * 0.3,
      up = dry ? -0.55 - r() * 0.3 : 1.0 - (i / total) * 1.35,
      len = (dry ? 0.3 : 0.45) + r() * 0.08,
      sx = cos(a + PI / 2),
      sz = sin(a + PI / 2),
      twist = (r() - 0.5) * 0.5,
      b = p.length / 3,
      seg = 6;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg,
        rr = len * sin(min(1, t * 1.02) * (dry ? 1.1 : 1.45)) * (dry ? 0.55 : 1),
        y = dry ? 0.06 - t * (0.42 + 0.1 * r()) : 0.1 + up * t * 1.5 - 2.6 * t * t * (0.6 + 0.26 * (i / total)),
        w = 0.092 * (0.4 + sin(PI * min(1, t * 0.9 + 0.12)));
      for (const s of [-1, 0, 1]) {
        // Las dos mitades de la hoja caen a los costados del nervio.
        const fall = abs(s) * w * (0.7 + 1.3 * t) * 1.35 + s * twist * w * t;
        p.push(cos(a) * rr + sx * w * s, y - fall, sin(a) * rr + sz * w * s);
        const nx = cos(a) * 0.35 * t + sx * s * 0.55,
          nz = sin(a) * 0.35 * t + sz * s * 0.55,
          l = Math.hypot(nx, 0.8, nz);
        n.push(nx / l, 0.8 / l, nz / l);
        uv.push(0.5 + s * 0.5, t);
        const g = (0.62 + 0.42 * t) * (up > 0.35 ? 1.12 : 0.9) * (s ? 1 : 1.06);
        dry ? col.push(g * 1.35, g * 0.98, g * 0.62) : col.push(g, g, g * 0.94);
      }
      if (k < seg) {
        const q = b + k * 3;
        ind.push(q, q + 1, q + 4, q, q + 4, q + 3, q + 1, q + 2, q + 5, q + 1, q + 5, q + 4);
        // La misma hoja con la mitad de los tramos, para teléfonos y de lejos.
        if (k % 2 === 0) half.push(q, q + 1, q + 7, q, q + 7, q + 6, q + 1, q + 2, q + 8, q + 1, q + 8, q + 7);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(ind);
  g.userData.half = half;
  return { leaves: g, wood: null };
}
// Tronco: raíces que se abren en el suelo, vetas en relieve y una leve curva.
export function trunk(palmy, sides = 12, rows = palmy ? 14 : 8) {
  const g = new T.CylinderGeometry(1, 1, 1, sides, rows).translate(0, 0.5, 0),
    q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const y = q.getY(i),
      a = Math.atan2(q.getZ(i), q.getX(i)),
      core = Math.hypot(q.getX(i), q.getZ(i)) < 0.01;
    let r;
    if (palmy) r = 0.52 - 0.13 * y + 0.12 * Math.exp(-y * 16) + (Math.round(y * rows) % 2 ? 0.035 : 0) + 0.06 * max(0, y - 0.88) * 8;
    else r = 0.53 - 0.21 * y + 0.4 * Math.exp(-y * 15) * (0.75 + 0.45 * cos(a * 5 + 0.6)) + 0.022 * sin(a * 3 + y * 9) + 0.014 * sin(a * 7 - y * 5);
    if (core) r = 0;
    const bx = palmy ? 0.35 * sin(y * 2.4) * y : 0.1 * sin(y * PI),
      bz = palmy ? 0 : 0.07 * sin(y * 5);
    // La curva se anula arriba: la copa se apoya siempre en el eje.
    const fade = 1 - y ** 3;
    q.setXYZ(i, cos(a) * r + bx * fade, y, sin(a) * r + bz * fade);
  }
  g.computeVertexNormals();
  return g;
}
// Follaje: recibe luz como un volumen (normales de la copa), deja pasar el sol y no se raliza de lejos.
export function foliage(tex, time, sway, color = 0xffffff) {
  const m = new T.MeshLambertMaterial({ map: tex, color, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true }),
    size = tex.image.width;
  m.onBeforeCompile = (s) => {
    s.uniforms.tuftTime = time;
    s.vertexShader =
      'uniform float tuftTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ph=dot(instanceMatrix[3].xz,vec2(.13,.21));
        float gust=.6+.4*sin(tuftTime*.37+instanceMatrix[3].x*.02);
        float hy=transformed.y*transformed.y;
        transformed.x+=${sway.toFixed(3)}*hy*gust*sin(tuftTime*1.13+ph);
        transformed.z+=${(sway * 0.6).toFixed(3)}*hy*gust*sin(tuftTime*.91+ph*1.7);
        // Cada ramillete tiembla por su cuenta.
        float leafP=dot(floor(position*9.),vec3(3.1,5.7,2.3))+ph;
        transformed+=.0045*gust*uv.y*vec3(sin(tuftTime*3.1+leafP),sin(tuftTime*2.3+leafP*1.7),cos(tuftTime*2.7+leafP));`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `float faceDirection=1.;
        vec3 normal=normalize(vNormal);
        vec3 nonPerturbedNormal=normal;`,
      )
      .replace(
        '#include <alphatest_fragment>',
        `{
          // Las hojas no desaparecen de lejos, y no se ven tarjetas de canto.
          vec2 tx=vMapUv*${size.toFixed(1)};
          float lod=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));
          diffuseColor.a*=1.+lod*.13;
          vec3 geo=cross(dFdx(vViewPosition),dFdy(vViewPosition));
          diffuseColor.a*=smoothstep(.03,.17,abs(dot(geo,normalize(vViewPosition)))/max(length(geo),1e-12));
          // Pegadas a los ojos se abren: el que se esconde en una mata puede mirar para afuera.
          diffuseColor.a*=smoothstep(.3,1.45,length(vViewPosition));
        }
        #include <alphatest_fragment>`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          // Contraluz: el sol atraviesa las hojas.
          float back=pow(max(0.,-dot(normalize(vViewPosition),directionalLights[0].direction)),3.);
          reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.15,.55)*directionalLights[0].color*back*.16;
        }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => 'copa' + sway + size;
  return m;
}
