// Liberation: istmo de 2 × 2 km con mar a los dos lados. Todo sale de una semilla, así el servidor y los
// jugadores arman el mismo terreno sin mandarlo por la red. Metros; x al este, z al sur, y arriba; mar en y = 0.
import { OBRAS, hacerLotes, alLote } from './lotes.js';
export const SIZE = 2048,
  HALF = SIZE / 2,
  CELL = 4,
  N = SIZE / CELL + 1;
const { min, max, abs, hypot, floor, sqrt, sin, cos, exp, PI } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const mix = (a, b, k) => a + (b - a) * k;

// Sectores. team: base propia (no se toma). r: radio de captura. flat: hasta dónde se aplana el suelo.
// El reparto es parejo: cada lugar del oeste tiene su par del este a la misma distancia del centro.
export const sectors = [
  { id: 'alba', name: 'Puerto Alba', kind: 'base', team: 0, x: -800, z: 150, r: 120, flat: 125 },
  { id: 'gris', name: 'Puerto Gris', kind: 'base', team: 1, x: 800, z: -150, r: 120, flat: 125 },
  { id: 'caletasur', name: 'Caleta del Sur', kind: 'costa', x: -640, z: 610, r: 60, flat: 70 },
  { id: 'caletanorte', name: 'Caleta del Norte', kind: 'costa', x: 640, z: -610, r: 60, flat: 70 },
  { id: 'molinos', name: 'Los Molinos', kind: 'pueblo', x: -450, z: 110, r: 60, flat: 80 },
  { id: 'vado', name: 'El Vado', kind: 'pueblo', x: 450, z: -110, r: 60, flat: 80 },
  { id: 'aerodromo', name: 'Aeródromo', kind: 'militar', x: -420, z: -420, r: 80, flat: 135 },
  { id: 'cuartel', name: 'Cuartel Viejo', kind: 'militar', x: 420, z: 420, r: 80, flat: 120 },
  { id: 'aserradero', name: 'El Aserradero', kind: 'industria', x: -190, z: 470, r: 55, flat: 65 },
  { id: 'cantera', name: 'La Cantera', kind: 'industria', x: 190, z: -500, r: 55, flat: 70 },
  { id: 'estacion', name: 'Estación', kind: 'ciudad', x: -135, z: 35, r: 60, flat: 95 },
  { id: 'plaza', name: 'Plaza Central', kind: 'ciudad', x: 0, z: 0, r: 60, flat: 95 },
  { id: 'fabrica', name: 'La Fábrica', kind: 'ciudad', x: 135, z: -35, r: 60, flat: 95 },
  { id: 'antena', name: 'Cerro Antena', kind: 'cerro', x: -150, z: -760, r: 50, flat: 38 },
  { id: 'fuerte', name: 'El Fuerte', kind: 'cerro', x: 150, z: 760, r: 50, flat: 38 },
];
export const lakes = [
  { name: 'Lago Espejo', x: -40, z: -315, rx: 135, rz: 78, turn: 0.35 },
  { name: 'Laguna Honda', x: 60, z: 285, rx: 92, rz: 58, turn: -0.4 },
];
const at = (id) => { const s = sectors.find((q) => q.id === id); return [s.x, s.z]; };
// La ciudad está girada con la ruta que la cruza: u va a lo largo y v de costado.
export const GIRO = Math.atan2(-35, 135);
export const urbano = (u, v) => [u * cos(GIRO) - v * sin(GIRO), u * sin(GIRO) + v * cos(GIRO)];
// Dónde se puede construir (lotes.js), y si un punto cae en uno o a menos de r metros.
export const lotes = hacerLotes(sectors, GIRO);
export const enLote = (x, z, r = 0) => lotes.some((l) => abs(l.x - x) < 24 + r && abs(l.z - z) < 24 + r && alLote(l, x, z) <= r);
function grilla(a, b) {
  return [0, 0.25, 0.5, 0.75, 1].map((t) => urbano(mix(a[0], b[0], t), mix(a[1], b[1], t)));
}
// Caminos: la ruta pavimentada cruza la ciudad de puerto a puerto; las dos rutas de ripio la rodean por el
// norte y el sur, y los enlaces dejan cambiar de frente sin volver a la base.
export const roads = [
  { name: 'Ruta 1', w: 8, paved: true, pts: [at('alba'), [-690, 125], [-570, 150], at('molinos'), [-330, 62], [-230, 55], at('estacion'), at('plaza'), at('fabrica'), [230, -55], [330, -62], at('vado'), [570, -150], [690, -125], at('gris')] },
  { name: 'Ruta Norte', w: 6, pts: [at('alba'), [-745, 20], [-640, -160], [-540, -320], at('aerodromo'), [-270, -480], [-60, -470], at('cantera'), [360, -540], [500, -590], at('caletanorte'), [735, -470], [800, -300], at('gris')] },
  { name: 'Ruta Sur', w: 6, pts: [at('alba'), [-800, 300], [-735, 470], at('caletasur'), [-500, 590], [-360, 540], at('aserradero'), [60, 470], [270, 480], at('cuartel'), [540, 320], [640, 160], [745, -20], at('gris')] },
  { name: 'Camino del Lago', w: 5, pts: [at('aerodromo'), [-330, -290], [-230, -170], [-180, -70], at('estacion')] },
  { name: 'Camino de la Laguna', w: 5, pts: [at('cuartel'), [330, 290], [230, 170], [180, 70], at('fabrica')] },
  { name: 'Camino del Monte', w: 5, pts: [at('molinos'), [-410, 240], [-330, 360], at('aserradero')] },
  { name: 'Camino de la Cantera', w: 5, pts: [at('vado'), [410, -240], [330, -360], at('cantera')] },
  { name: 'Subida a la Antena', w: 4.5, pts: [[-270, -480], [-330, -575], [-300, -665], [-195, -650], [-75, -690], [-70, -770], at('antena')] },
  // Calles de la ciudad: dos paralelas a la ruta y dos que la cruzan; bordean la plaza.
  { name: 'Calle del Faro', w: 6, paved: true, street: true, pts: grilla([-205, -52], [205, -52]) },
  { name: 'Calle del Puerto', w: 6, paved: true, street: true, pts: grilla([-205, 52], [205, 52]) },
  { name: 'Pista', w: 18, paved: true, street: true, pts: [[-535, -478], [-490, -489], [-445, -500], [-395, -512]] },
  { name: 'Paso Oeste', w: 6, paved: true, street: true, pts: grilla([-68, -100], [-68, 100]) },
  { name: 'Paso Este', w: 6, paved: true, street: true, pts: grilla([68, -100], [68, 100]) },
  { name: 'Subida al Fuerte', w: 4.5, pts: [[270, 480], [330, 575], [300, 665], [195, 650], [75, 690], [70, 770], at('fuerte')] },
];

// ---------- Ruido ----------
function hash(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z, seed) {
  const ix = floor(x), iz = floor(z), u = ease(x - ix), v = ease(z - iz);
  return mix(mix(hash(ix, iz, seed), hash(ix + 1, iz, seed), u), mix(hash(ix, iz + 1, seed), hash(ix + 1, iz + 1, seed), u), v);
}
export function fbm(x, z, seed, oct = 4) {
  let a = 0.5, s = 0, t = 0;
  for (let i = 0; i < oct; i++) (s += a * noise(x, z, seed + i * 17)), (t += a), (a *= 0.5), (x = x * 2.03 + 11.3), (z = z * 2.03 - 7.1);
  return s / t;
}
// ---------- Curvas de los caminos ----------
export function curve(pts, step = 6) {
  const out = [], P = (i) => pts[min(pts.length - 1, max(0, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), n = max(2, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n, f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts.at(-1).slice());
  return out;
}
// Distancia a la costa: positiva en tierra. El istmo se angosta al norte y al sur contra las sierras.
export const shore = (x, z) => 905 - 70 * (abs(z) / HALF) ** 2 - abs(x) + 70 * (fbm(z / 260 + (x > 0 ? 40 : 0), x > 0 ? 3 : 9, 5) - 0.5) * 2 - (abs(z - (x < 0 ? 610 : -610)) < 170 ? 95 * cos(((z - (x < 0 ? 610 : -610)) / 170) * (PI / 2)) ** 2 : 0) - (abs(z - (x < 0 ? 150 : -150)) < 210 ? -30 * cos(((z - (x < 0 ? 150 : -150)) / 210) * (PI / 2)) ** 2 : 0);
export function lakeAt(x, z) {
  // 1 en la orilla, menos adentro.
  let best = 9;
  for (const l of lakes) {
    const dx = x - l.x, dz = z - l.z, c = cos(l.turn), s = sin(l.turn), u = (dx * c - dz * s) / l.rx, v = (dx * s + dz * c) / l.rz;
    best = min(best, sqrt(u * u + v * v) + 0.22 * (fbm(x / 60, z / 60, 31, 3) - 0.5) * 2);
  }
  return best;
}
export const LAKE_Y = 14;
export function wild(x, z) {
  // Lomas suaves en el medio y sierras que cierran el norte y el sur.
  const rim = ease((abs(z) - 660) / 330), hills = fbm(x / 420 + 3, z / 420 + 9, 1, 5), ridge = 1 - abs(fbm(x / 300, z / 300, 77, 4) * 2 - 1);
  let y = 20 + 46 * (hills - 0.36) * 1.5 + 4 * (fbm(x / 45, z / 45, 12, 3) - 0.5);
  y += rim * (34 + 120 * ridge ** 2);
  for (const s of sectors) if (s.kind === 'cerro') y += 46 * exp(-(((x - s.x) / 130) ** 2 + ((z - s.z) / 130) ** 2));
  y = max(y, 6);
  const c = shore(x, z);
  // Playa larga y suave; mar adentro cae.
  if (c < 170) y = mix(1.2 + 0.03 * max(0, c), y, ease((c - 12) / 158));
  if (c < 12) y = c > 0 ? mix(0.35, 1.5, c / 12) : max(-22, 0.35 + c * 0.11);
  const l = lakeAt(x, z);
  if (l < 1.75 && c > 40) y = l < 1 ? LAKE_Y - 0.4 - 7 * ease((1 - l) / 0.7) : mix(LAKE_Y - 0.2, y, ease((l - 1) / 0.75));
  return y;
}
export let grid = null; // altura en cada nudo
export let roadLines = null; // [{ ...road, line: [[x, z, y]] }]
export function build() {
  if (grid) return grid;
  const g = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g[j * N + i] = wild(i * CELL - HALF, j * CELL - HALF);
  const read = (x, z) => sample(g, x, z);
  // Explanadas de los sectores, a la altura media del lugar.
  for (const s of sectors) {
    let sum = 0, n = 0;
    for (let a = 0; a < 40; a++) for (const q of [0.25, 0.6, 0.9]) (sum += max(2.4, read(s.x + cos(a) * s.flat * q, s.z + sin(a) * s.flat * q))), n++;
    s.y = s.kind === 'base' ? 4.2 : s.kind === 'costa' ? 3.4 : s.kind === 'ciudad' ? 21 : s.kind === 'cerro' ? min(76, read(s.x, s.z) - 3) : max(8, sum / n);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF; let w = 0, y = 0, k = 0;
    for (const s of sectors) {
      const d = hypot(x - s.x, z - s.z), q = 1 - ease((d - s.flat * 0.82) / (s.flat * 0.85));
      if (q > 0) (w += q * q), (y += q * q * s.y), (k = max(k, q));
    }
    if (k > 0 && shore(x, z) > 4) g[j * N + i] = mix(g[j * N + i], y / w + 0.12 * (g[j * N + i] - y / w), k * ease((shore(x, z) - 4) / 26));
  }
  // Caminos: perfil suavizado hasta que la pendiente sea transitable, y el terreno se acomoda a él.
  // Dentro de un sector el camino va a la altura de su explanada, y un ramal arranca a la del camino del que sale.
  const done = [];
  for (const r of roads) {
    const line = curve(r.pts), prof = line.map(([x, z]) => max(2.2, read(x, z))), held = line.map(([x, z]) => {
      const s = sectors.find((q) => hypot(q.x - x, q.z - z) < q.flat * 0.5);
      return s ? s.y : null;
    });
    for (const i of [0, line.length - 1])
      if (held[i] === null)
        for (const o of done) for (const [x, z, y] of o.line) if (hypot(x - line[i][0], z - line[i][1]) < 6) held[i] = y;
    held.forEach((y, i) => y !== null && (prof[i] = y));
    const top = r.w < 5 ? 0.16 : 0.1;
    for (let it = 0; it < 4000; it++) {
      for (let i = 1; i < prof.length - 1; i++) if (held[i] === null) prof[i] = mix(prof[i], (prof[i - 1] + prof[i + 1]) / 2, 0.5);
      if (it > 30 && prof.every((y, i) => !i || abs(y - prof[i - 1]) <= top * hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))) break;
    }
    done.push({ ...r, line: line.map(([x, z], i) => [x, z, prof[i]]) });
  }
  roadLines = done;
  const near = new Float32Array(N * N).fill(1e9), want = new Float32Array(N * N), wide = new Float32Array(N * N);
  for (const r of roadLines) for (let q = 1; q < r.line.length; q++) {
    const [ax, az, ay] = r.line[q - 1], [bx, bz, by] = r.line[q], R = 34, l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    for (let j = max(0, floor((min(az, bz) - R + HALF) / CELL)); j <= min(N - 1, (max(az, bz) + R + HALF) / CELL); j++)
      for (let i = max(0, floor((min(ax, bx) - R + HALF) / CELL)); i <= min(N - 1, (max(ax, bx) + R + HALF) / CELL); i++) {
        const x = i * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2), d = hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t), c = j * N + i;
        if (d < near[c]) (near[c] = d), (want[c] = mix(ay, by, t)), (wide[c] = r.w);
      }
  }
  for (let c = 0; c < g.length; c++) if (near[c] < 34) g[c] = mix(want[c], g[c], ease((near[c] - wide[c] / 2 - 2.5) / (30 - wide[c] / 2)));
  // Los lotes de las obras van nivelados, a la altura media del lugar.
  for (const l of lotes) {
    const { w, atras, frente, playa } = OBRAS[l.kind].lote;
    let sum = 0, n = 0;
    for (let a = -w; a <= w; a += w / 3) for (let b = -frente; b <= atras; b += (frente + atras) / 8) (sum += read(l.x + a * l.c + b * l.s, l.z - a * l.s + b * l.c)), n++;
    l.y = sum / n;
    const R = playa + frente + 16;
    for (let j = max(0, floor((l.z - R + HALF) / CELL)); j <= min(N - 1, (l.z + R + HALF) / CELL); j++)
      for (let i = max(0, floor((l.x - R + HALF) / CELL)); i <= min(N - 1, (l.x + R + HALF) / CELL); i++) {
        const c = j * N + i, x = i * CELL - HALF, z = j * CELL - HALF, k = 1 - ease((alLote(l, x, z) - 3) / 9);
        // Cerca de la calzada manda el camino.
        if (k > 0) g[c] = mix(g[c], l.y, k * ease((near[c] - wide[c] / 2) / 5));
      }
  }
  // Distancia al borde de la calzada, cada 2 m: la consultan el pasto, los árboles, el sonido y el dibujo.
  for (const r of roadLines) for (let q = 1; q < r.line.length; q++) {
    const [ax, az] = r.line[q - 1], [bx, bz] = r.line[q], R = LEJOS, l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    for (let j = max(0, floor((min(az, bz) - R + HALF) / 2)); j <= min(HALF, (max(az, bz) + R + HALF) / 2); j++)
      for (let i = max(0, floor((min(ax, bx) - R + HALF) / 2)); i <= min(HALF, (max(ax, bx) + R + HALF) / 2); i++) {
        const x = i * 2 - HALF, z = j * 2 - HALF, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2), d = hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) - r.w / 2, c = j * (HALF + 1) + i;
        if (d < cerca[c]) (cerca[c] = d), (firme[c] = r.paved ? 2 : 1);
      }
  }
  return (grid = g);
}
const LEJOS = 26,
  cerca = new Float32Array((HALF + 1) ** 2).fill(LEJOS),
  firme = new Uint8Array((HALF + 1) ** 2); // 1 ripio, 2 asfalto
export function roadNear(x, z) {
  build();
  const u = clamp((x + HALF) / 2, 0, HALF - 0.001), v = clamp((z + HALF) / 2, 0, HALF - 0.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * (HALF + 1) + i;
  return mix(mix(cerca[k], cerca[k + 1], a), mix(cerca[k + HALF + 1], cerca[k + HALF + 2], a), b);
}
export const paved = (x, z) => (build(), firme[clamp(Math.round((z + HALF) / 2), 0, HALF) * (HALF + 1) + clamp(Math.round((x + HALF) / 2), 0, HALF)] === 2);
// Altura del agua en este lugar: la de la laguna si cae en una, si no la del mar.
export function waterAt(x, z) {
  for (const l of lakes) {
    const dx = x - l.x, dz = z - l.z, c = cos(l.turn), s = sin(l.turn);
    if (((dx * c - dz * s) / l.rx) ** 2 + ((dx * s + dz * c) / l.rz) ** 2 < 1.7) return LAKE_Y;
  }
  return 0;
}
function sample(g, x, z) {
  const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * N + i;
  // Mismo corte en triángulos que la malla: el pie apoya justo donde se dibuja.
  return a + b < 1 ? g[k] + (g[k + 1] - g[k]) * a + (g[k + N] - g[k]) * b : g[k + N + 1] + (g[k + N] - g[k + N + 1]) * (1 - a) + (g[k + 1] - g[k + N + 1]) * (1 - b);
}
export const height = (x, z) => sample(build(), x, z);
export function slope(x, z) {
  return hypot(height(x + 4, z) - height(x - 4, z), height(x, z + 4) - height(x, z - 4)) / 8;
}
export function roadAt(x, z) {
  build();
  let best = 1e9;
  for (const r of roadLines) for (let i = 1; i < r.line.length; i++) {
    const [ax, az] = r.line[i - 1], [bx, bz] = r.line[i];
    if (min(ax, bx) - x > best || x - max(ax, bx) > best || min(az, bz) - z > best || z - max(az, bz) > best) continue;
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2);
    best = min(best, hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) - r.w / 2);
  }
  return best;
}
// Bosque (0 a 1): manchones grandes, más cerrados en las sierras; nada en caminos, pueblos ni playas.
export function forest(x, z) {
  if (shore(x, z) < 55 || lakeAt(x, z) < 1.12) return 0;
  let f = ease((fbm(x / 170 + 5, z / 170 - 3, 210, 4) - 0.47) / 0.12) * 0.95 + 0.35 * ease((abs(z) - 640) / 160);
  for (const s of sectors) f *= ease((hypot(x - s.x, z - s.z) - s.flat * 0.95) / 40);
  return clamp(f * (1 - ease((slope(x, z) - 0.5) / 0.25)));
}
