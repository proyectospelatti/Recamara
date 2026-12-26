// Los cerros que rodean el campo, afuera del terreno jugable: la misma cuenta para dibujarlos (world.js) y para que
// las balas y los proyectiles peguen donde se los ve. Cuarenta y nueve anillos de 256 puntos, cada vez más separados.
import { height, ground, desert, coast, seeded } from './map.js';
const { abs, min, max, floor } = Math;
const clamp = (x) => max(0, min(1, x)),
  smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x)),
  mix = (a, b, t) => a + (b - a) * t;
export const field = Float32Array.from({ length: 65536 }, seeded(841252));
export function noise(x, z) {
  const u = floor(x),
    v = floor(z),
    a = smooth(x - u),
    b = smooth(z - v);
  const p = (v & 255) * 256,
    q = ((v + 1) & 255) * 256,
    i = u & 255,
    j = (u + 1) & 255;
  return mix(mix(field[p + i], field[p + j], a), mix(field[q + i], field[q + j], a), b);
}
export const AROUND = 256,
  RINGS = 48; // múltiplo de 16, para poder aliviarlos (relieve.js)
const FAR = 853,
  outOf = (k) => FAR * (k / RINGS) ** 1.46;
// Punto i del anillo k, con los ruidos que usa el dibujo para el color.
export function hillPoint(k, i) {
  const out = outOf(k),
    a = (4 * i) / AROUND,
    u = a < 1 ? -1 + 2 * a : a < 2 ? 1 : a < 3 ? 5 - 2 * a : -1,
    v = a < 1 ? -1 : a < 2 ? 2 * a - 3 : a < 3 ? 1 : 7 - 2 * a,
    x = (ground.x + out) * u,
    z = (ground.z + out) * v,
    rolling = height(x, z),
    n1 = noise(x * 0.007, z * 0.007),
    n2 = noise(x * 0.023, z * 0.023),
    n3 = noise(x * 0.052, z * 0.052),
    range = smooth((out - 145) / 435),
    ridge = 1 - abs(2 * noise(x * 0.004, z * 0.004) - 1);
  let y = rolling + smooth(out / 160) * (59 * n1 + 27 * n2 + 12 * n3 - 12) + range * (70 + ridge * 107 + 34 * n2 + n3 * 28);
  if (desert) {
    // Mesetas de paredes a pique y techo plano, con médanos al pie.
    const mesa = smooth((noise(x * 0.0052 + 3, z * 0.0052 + 8) - 0.47 + 0.05 * n2) * 9),
      back = smooth((out - 120) / 380);
    y = rolling + smooth(out / 150) * (16 * n1 + 9 * n2) + mesa * smooth((out - 40) / 90) * (44 + 34 * n1 + 5 * n3) + back * (26 + 70 * ridge * n1 + 12 * n2);
  }
  return { x, y: y - (k === 0 ? 0.26 : 0), z, out, n1, n2, n3, range };
}
let tall = null;
// Altura del cerro en un punto de afuera del campo (-Infinity donde ya no hay nada dibujado).
export function hillAt(x, z) {
  const out = max(abs(x) - ground.x, abs(z) - ground.z);
  if (coast || !(out >= 0 && out < FAR)) return -Infinity;
  if (!tall) {
    tall = new Float32Array((RINGS + 1) * AROUND);
    for (let k = 0; k <= RINGS; k++) for (let i = 0; i < AROUND; i++) tall[k * AROUND + i] = hillPoint(k, i).y;
  }
  const u = x / (ground.x + out),
    v = z / (ground.z + out),
    side = AROUND / 4,
    a = (v <= -1 + 1e-9 ? (u + 1) / 2 : u >= 1 - 1e-9 ? (v + 3) / 2 : v >= 1 - 1e-9 ? (5 - u) / 2 : (7 - v) / 2) * side,
    k = min(RINGS - 1, floor(RINGS * (out / FAR) ** (1 / 1.46))),
    f = clamp((out - outOf(k)) / (outOf(k + 1) - outOf(k))),
    i = floor(a),
    g = a - i,
    p = k * AROUND + (i % AROUND),
    q = k * AROUND + ((i + 1) % AROUND),
    A = tall[p],
    B = tall[q],
    C = tall[q + AROUND],
    D = tall[p + AROUND];
  // Los mismos dos triángulos que el dibujo.
  return g >= f ? A + g * (B - A) + f * (C - B) : A + f * (D - A) + g * (C - D);
}
// El suelo que se ve, adentro o afuera del campo.
export const landAt = (x, z) => (coast || (abs(x) <= ground.x && abs(z) <= ground.z) ? height(x, z) : hillAt(x, z));
