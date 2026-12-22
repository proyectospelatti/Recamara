import * as T from 'three';
import { parts, shadow, camoFor, label, rad } from './parts.js';
import { height } from './map.js';
import { LOOSE } from './shared.js';
import { loose, footing, char, weather, turn, bent, sheet, cut, rounded, rib, bedroll, lamp, jerry, solid, pack } from './jeep.js';
import { loft, wing } from './bodywork.js';

// Cuatriciclo táctico (ATV militar) con texturas PBR compartidas (paint, tread, steel, polymer, rubber).
// Orientación: frente hacia -Z, ruedas apoyadas en y = 0.
const dark = 0x202422,
  black = 0x161817,
  steel = 0x7c8385,
  chrome = 0xaeb5b8,
  seatCol = 0x252625,
  rackCol = 0x2a2e2c,
  rubber = 0x1b1c1b;

const cache = [];

function makeWheel(team) {
  const pivot = new T.Group();
  const spin = new T.Group();
  pivot.add(spin);
  // Neumático ATV ancho y con dibujo agresivo (tread PBR).
  const r = 0.31,
    w = 0.25;
  // Balón de baja presión: perfil redondeado, no un cilindro.
  const mud = 0x3a332a,
    profile = [[0.165, 0.09], [0.2, 0.122], [0.25, 0.128], [0.285, 0.112], [0.298, 0.075], [0.301, 0]],
    half = profile.map(([y, x]) => new T.Vector2(y, x));
  const tyre = parts(1);
  turn(tyre.add, rubber, [...half.map((p) => [-p.y, p.x]), ...half.slice(0, -1).reverse().map((p) => [p.y, p.x])], [0, 0, 0], [1, 0, 0], 28);
  // Tacos en V: cada barra nace en el flanco, dobla sobre el hombro y se afina hacia el centro
  const skin = (x) => {
      for (let i = half.length - 1; i > 0; i--) {
        const p = half[i],
          q = half[i - 1];
        if (x <= q.y) {
          const t = (x - p.y) / (q.y - p.y),
            l = Math.hypot(q.y - p.y, q.x - p.x);
          return [p.x + (q.x - p.x) * t, (p.x - q.x) / l, (q.y - p.y) / l];
        }
      }
      return [0.25, 1, 0];
    },
    // [distancia al centro, corrimiento, medio ancho, alto]
    barra = [[0.1275, 0.004, 0.014, 0.006], [0.119, 0.002, 0.018, 0.021], [0.09, 0, 0.0185, 0.022], [0.045, 0.014, 0.017, 0.022], [0.01, 0.034, 0.0145, 0.02]],
    N = 17;
  for (let i = 0; i < N; i++)
    for (const s of [-1, 1]) {
      const a0 = ((i + (s > 0 ? 0.5 : 0)) / N) * Math.PI * 2;
      solid(tyre.add, i % 5 === (s > 0 ? 1 : 3) ? mud : black, barra.map(([x, dz, w, h]) => {
        const [r, nx, nr] = skin(x),
          put = (z, up) => {
            const a = a0 + (z * s) / 0.3,
              R = r + nr * up;
            return [s * (x + nx * up), R * Math.cos(a), R * Math.sin(a)];
          };
        return [put(dz - w, -0.004), put(dz - w * 0.75, h), put(dz + w * 0.75, h), put(dz + w, -0.004)];
      }), 0.4);
    }
  spin.add(tyre.end('tread'));
  // Llanta beadlock metálica con 5 pernos.
  const rim = parts(1);
  for (const s of [-1, 1]) {
    const d = [s, 0, 0];
    // Aro de traba abulonado, garganta y disco con cinco ventanas
    turn(rim.add, steel, [[0.078, 0.17], [0.094, 0.172], [0.106, 0.166], [0.108, 0.152], [0.1, 0.144], [0.07, 0.138]], [0, 0, 0], d, 26);
    turn(rim.add, dark, [[0.075, 0.142], [0.045, 0.134], [0.04, 0.12], [0.06, 0.09], [0.075, 0.075], [0.075, 0.05]], [0, 0, 0], d, 22);
    turn(rim.add, chrome, [[0.07, 0.052], [0.092, 0.049], [0.1, 0.04], [0.108, 0.034], [0.112, 0.02], [0.112, 0]], [0, 0, 0], d, 14);
    for (let i = 0; i < 12; i++) turn(rim.add, chrome, [[0.1, 0.0065], [0.11, 0.006], [0.111, 0]], [0, 0.158 * Math.cos(i * 0.5236), 0.158 * Math.sin(i * 0.5236)], d, 5);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566;
      turn(rim.add, chrome, [[0.06, 0.0105], [0.083, 0.0095], [0.09, 0.005], [0.091, 0]], [0, 0.071 * Math.cos(a), 0.071 * Math.sin(a)], d, 6);
      turn(rim.add, black, [[0.03, 0.019], [0.0535, 0.018], [0.05, 0]], [0, 0.107 * Math.cos(a + 0.63), 0.107 * Math.sin(a + 0.63)], d, 8);
    }
  }
  spin.add(rim.end('steel'));
  pivot.userData.spin = spin;
  pivot.userData.radius = r;
  return pivot;
}

export function quad(team = 0) {
  if (cache[team]) {
    const cl = cache[team].clone();
    // Reenlazar referencias de ruedas y manubrio tras el clone.
    cl.userData = {
      isQuad: true,
      frontWheels: [cl.getObjectByName('wfL'), cl.getObjectByName('wfR')].filter(Boolean),
      rearWheels: [cl.getObjectByName('wrL'), cl.getObjectByName('wrR')].filter(Boolean),
      handlebar: cl.getObjectByName('handlebar'),
      roll: 0,
      pitch: 0,
      spinAngle: 0,
    };
    return cl;
  }

  const root = new T.Group();
  root.add(shadow(1.85, 2.75));

  const olive = team ? 0x907b56 : 0x535844;
  const lit = team ? 0xa8936a : 0x676d56;
  const accent = team ? 0xdb7d36 : 0x509cb6;

  // 1) Carrocería: nariz, tanque y cola en superficies continuas, y guardabarros que envuelven la rueda
  const body = parts(1),
    shade = team ? 0x6a5a3e : 0x3b4032,
    hull = (w, yt, yb) => {
      const half = [[0, yt + 0.008], [w * 0.45, yt], [w * 0.78, yt - 0.022], [w * 0.95, yt - 0.07], [w, (yt + yb) / 2], [w * 0.94, yb + 0.03], [w * 0.8, yb]];
      return [...half.slice(1).reverse().map(([x, y]) => [-x, y]), ...half];
    };
  loft(body.add, olive, [
    { z: -0.9, p: hull(0.17, 0.76, 0.66) },
    { z: -0.885, p: hull(0.25, 0.81, 0.61) },
    { z: -0.83, p: hull(0.305, 0.85, 0.58) },
    { z: -0.7, p: hull(0.33, 0.875, 0.57) },
    { z: -0.52, p: hull(0.31, 0.89, 0.57) },
    { z: -0.42, p: hull(0.26, 0.905, 0.58) },
    { z: -0.34, p: hull(0.225, 0.945, 0.6) },
    { z: -0.22, p: hull(0.225, 0.968, 0.6) },
    { z: -0.08, p: hull(0.205, 0.955, 0.6) },
    { z: 0.02, p: hull(0.16, 0.9, 0.62) },
    { z: 0.09, p: hull(0.13, 0.82, 0.64) },
  ]);
  loft(body.add, olive, [
    { z: 0.12, p: hull(0.15, 0.79, 0.62) },
    { z: 0.3, p: hull(0.22, 0.8, 0.62) },
    { z: 0.6, p: hull(0.3, 0.79, 0.62) },
    { z: 0.85, p: hull(0.31, 0.775, 0.64) },
    { z: 0.93, p: hull(0.27, 0.76, 0.66) },
    { z: 0.945, p: hull(0.2, 0.74, 0.69) },
  ]);
  for (const s of [-1, 1]) {
    // Aletas laterales con toma de aire y rejilla
    // Aleta recortada en flecha, con la toma hundida y sus persianas
    const fin = [0.1, s * (rad + 0.1), 0];
    cut(body.add, lit, (q) => {
      const m = s; // adelante queda del lado -m
      q.moveTo(m * 0.21, -0.02), q.quadraticCurveTo(m * 0.17, -0.1, m * 0.06, -0.105), q.lineTo(-m * 0.12, -0.095);
      q.quadraticCurveTo(-m * 0.2, -0.08, -m * 0.215, 0.0), q.quadraticCurveTo(-m * 0.21, 0.075, -m * 0.14, 0.09), q.lineTo(m * 0.12, 0.1), q.quadraticCurveTo(m * 0.21, 0.09, m * 0.21, -0.02);
    }, 0.05, 0.014, [s * 0.248, 0.77, -0.24], fin, 4);
    cut(body.add, black, rounded(0.235, 0.12, 0.03), 0.012, 0.003, [s * 0.27, 0.765, -0.265], fin, 3);
    for (let i = 0; i < 4; i++) body.b(shade, [s * 0.277, 0.722 + i * 0.028, -0.265], [0.014, 0.007, 0.205], [0.1, s * 0.1, -s * 0.6]);
    for (const [z, a0, a1] of [[-0.66, -1.12, 1.02], [0.64, -1.0, 1.2]]) {
      const rows = [[0.27, 0.44], [0.32, 0.452], [0.42, 0.458], [0.54, 0.456], [0.615, 0.444], [0.652, 0.422], [0.662, 0.392]];
      wing(body.add, olive, s, [0.31, z], a0, a1, rows, 18);
      wing(body.add, black, -s, [0.31, z], a0, a1, rows.map(([x, r]) => [-x, r - 0.012]), 12);
      // Ribete de goma del borde, nervio estampado y remaches
      const arc = (x, r, p0, p1, n) => Array.from({ length: n + 1 }, (_, i) => {
        const p = p0 + ((p1 - p0) * i) / n;
        return [s * x, 0.31 + Math.cos(p) * r, z + Math.sin(p) * r];
      });
      bent(body.add, black, arc(0.662, 0.392, a0, a1, 7), 0.0115, 7, 0.09, false, 2);
      bent(body.add, lit, arc(0.47, 0.456, a0 + 0.3, a1 - 0.3, 5), 0.009, 6, 0.09, false, 2);
      for (const p of [-0.75, -0.25, 0.25, 0.75]) turn(body.add, steel, [[0, 0.011], [0.006, 0.009], [0.008, 0]], [s * 0.59, 0.31 + Math.cos(p) * 0.449, z + Math.sin(p) * 0.449], [0, Math.cos(p), Math.sin(p)], 6);
      // Banda del bando y faldón de barro
      wing(body.add, accent, s, [0.31, z], -0.16, 0.16, [[0.36, 0.4615], [0.45, 0.4625], [0.55, 0.461]], 4);
      // Faldón de goma que sigue la curva del guardabarros, abulonado al borde
      const y1 = 0.31 + Math.cos(a1) * 0.446,
        z1 = z + Math.sin(a1) * 0.446;
      sheet(body.add, black, [[y1 - 0.15, z1 + 0.018], [y1 - 0.1, z1 + 0.026], [y1 - 0.03, z1 + 0.012], [y1 + 0.02, z1 - 0.016]], s * 0.34, s * 0.63, 0.009);
      for (const x of [0.4, 0.48, 0.56]) turn(body.add, steel, [[0, 0.011], [0.006, 0.009], [0.008, 0]], [s * x, y1 - 0.012, z1 + 0.012], [0, 0.4, 1], 6);
    }
    // Unión entre los guardabarros, sobre el estribo
    // en una sola chapa curva: baja del costado y se abre hacia afuera, con nervios
    // El borde de arriba baja adelante, para dejar libre la toma de aire, y lleva un ribete de goma.
    const side = [[-0.262, 0.64], [-0.2, 0.655], [-0.11, 0.69], [-0.02, 0.745], [0.1, 0.765], [0.2, 0.745], [0.272, 0.67]].map(([z, top]) => {
        const k = (top - 0.62) / 0.16,
          p = [[0.25, 0.78], [0.285, 0.745], [0.305, 0.69], [0.315, 0.62], [0.345, 0.588], [0.4, 0.576], [0.455, 0.57], [0.47, 0.556], [0.468, 0.535]].map(([x, y], i) => [s * (i < 3 ? 0.315 + (x - 0.315) * k : x), i < 3 ? 0.62 + (y - 0.62) * k : y]);
        return { z, p: s > 0 ? p : p.reverse() };
      });
    loft(body.add, shade, side);
    bent(body.add, black, side.map(({ z, p }) => [...p[s > 0 ? 0 : 8], z]), 0.009, 6, 0.04, false, 2);
    rib(body.add, lit, [s * 0.311, 0.645, -0.17], [s * 0.311, 0.645, 0.19], 0.024, 0.008, [s, 0.15, 0]);
    rib(body.add, lit, [s * 0.302, 0.695, 0.0], [s * 0.302, 0.695, 0.19], 0.024, 0.008, [s, 0.2, 0]);
  }
  const bodyMesh = body.end('paint');
  bodyMesh.material = camoFor('paint', team, -0.25, 0.7);
  weather(bodyMesh.geometry, 0.22);
  bodyMesh.name = 'body';
  root.add(bodyMesh);

  // 2) Partes de polímero texturado (asiento, estribos, parrilla de la nariz y equipo)
  const poly = parts(1);
  // Asiento largo: más angosto adelante, con escalón para el acompañante, ribetes y costuras
  const pew = (w, y) => {
    const half = [[0, y + 0.012], [w * 0.55, y + 0.008], [w * 0.86, y - 0.01], [w, y - 0.045], [w * 0.97, y - 0.1]];
    return [...half.slice(1).reverse().map(([x, q]) => [-x, q]), ...half];
  };
  loft(poly.add, seatCol, [
    { z: -0.05, p: pew(0.08, 0.86) },
    { z: -0.03, p: pew(0.115, 0.905) },
    { z: 0.06, p: pew(0.135, 0.9) },
    { z: 0.22, p: pew(0.165, 0.872) },
    { z: 0.36, p: pew(0.178, 0.876) },
    { z: 0.42, p: pew(0.178, 0.905) },
    { z: 0.52, p: pew(0.175, 0.922) },
    { z: 0.66, p: pew(0.165, 0.918) },
    { z: 0.7, p: pew(0.14, 0.89) },
    { z: 0.71, p: pew(0.12, 0.85) },
  ]);
  for (const z of [0.1, 0.18, 0.26, 0.34]) poly.b(0x0e0f0e, [0, 0.889 - (z > 0.15 ? 0.006 : 0), z], [0.24, 0.006, 0.007]);
  for (const s of [-1, 1]) {
    poly.rod(0x5a5c52, [s * 0.163, 0.855, 0.1], [s * 0.18, 0.855, 0.4], 0.004, 0.004, 5);
    // Estribos con garras, taloneras y defensa lateral de caño
    cut(poly.add, black, rounded(0.27, 0.66, 0.05), 0.05, 0.014, [s * 0.36, 0.39, 0.02], [-rad, 0, 0], 3);
    for (let i = 0; i < 8; i++) for (const q of [-1, 0, 1]) poly.b(0x0d0f0e, [s * 0.36 + q * 0.08, 0.42, -0.24 + i * 0.072], [0.05, 0.016, 0.018], [0, q * 0.5, 0], 0.004);
    poly.b(black, [s * 0.36, 0.47, 0.31], [0.24, 0.14, 0.02], [-0.3, 0, 0], 0.008);
    poly.b(black, [s * 0.36, 0.47, -0.27], [0.24, 0.14, 0.02], [0.3, 0, 0], 0.008);
  }
  // Tapa de tanque con cadenita, y tomas de aire
  turn(poly.add, black, [[0, 0.056], [0.008, 0.056], [0.012, 0.048], [0.034, 0.046], [0.04, 0.04], [0.042, 0.02], [0.038, 0]], [0, 0.962, -0.22], [0, 1, 0], 18);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283;
    poly.b(0x2a2d2b, [Math.cos(a) * 0.048, 0.985, -0.22 + Math.sin(a) * 0.048], [0.008, 0.026, 0.008], [0, -a, 0], 0.002);
  }
  // Nariz: parrilla de panal, marco y radiador
  poly.b(0x0b0d0c, [0, 0.655, -0.875], [0.34, 0.15, 0.04], [0.12, 0, 0], 0.012);
  for (let i = -4; i <= 4; i++) poly.b(0x2a2e2b, [i * 0.036, 0.655, -0.897], [0.006, 0.14, 0.01], [0.12, 0, i % 2 ? 0.35 : -0.35]);
  for (let i = 0; i < 4; i++) poly.b(0x2a2e2b, [0, 0.6 + i * 0.036, -0.9], [0.32, 0.006, 0.01], [0.12, 0, 0]);
  // Cofre trasero con nervios, trabas y manija
  cut(poly.add, dark, rounded(0.5, 0.3, 0.06), 0.2, 0.02, [0, 0.945, 0.8], [-rad, 0, 0], 4);
  cut(poly.add, black, rounded(0.52, 0.32, 0.065), 0.05, 0.018, [0, 1.045, 0.8], [-rad, 0, 0], 4);
  for (const x of [-0.13, 0, 0.13]) rib(poly.add, dark, [x, 1.069, 0.7], [x, 1.069, 0.9], 0.05, 0.008, [0, 1, 0]);
  for (const x of [-0.18, -0.06, 0.06, 0.18]) poly.b(black, [x, 0.95, 0.8], [0.018, 0.185, 0.312], null, 0.006);
  for (const x of [-0.12, 0.12]) {
    poly.b(0x6b6f68, [x, 1.02, 0.962], [0.04, 0.055, 0.012], null, 0.004);
    poly.b(black, [x, 1.0, 0.97], [0.03, 0.02, 0.01], null, 0.003);
  }
  bent(poly.add, black, [[-0.07, 1.03, 0.955], [-0.065, 1.04, 0.985], [0.065, 1.04, 0.985], [0.07, 1.03, 0.955]], 0.008, 7, 0.02, false, 3);
  // Lona enrollada adelante, con vueltas a la vista en las puntas y correas con hebilla
  const cloth = team ? 0x85724c : 0x4c523a,
    fold = team ? 0x6b5b3b : 0x3a402c;
  loose(root, team, LOOSE.quad, 1, ({ add }) => bedroll(add, [cloth, fold, black, steel], [-0.32, 0.985, -0.6], [0.32, 0.987, -0.6], 0.077, [0.22, 0.78], 16, [0, 1, 0]), 'canvas');
  // Bidón de combustible atrás y funda con el fusil atravesada en la parrilla de adelante
  loose(root, team, LOOSE.quad, 0, ({ add }) => jerry(add, team ? 0x7a6844 : 0x434a33, [0.42, 0.985, 0.78], 0.27, 0.33, 0.13, rad));
  poly.b(black, [0.42, 0.95, 0.78], [0.14, 0.026, 0.28], null, 0.005);
  // Funda blanda que se afina hacia el caño, con la culata y la boca asomando
  loose(root, team, LOOSE.quad, 2, (poly) => {
    const slot = (x, h, w, dz) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const a = (k + 0.5) * 0.7854;
      return [x, 0.938 + Math.sin(a) * h, -0.772 + dz + Math.cos(a) * w];
    });
    solid(poly.add, cloth, [slot(0.36, 0.022, 0.05, 0.012), slot(0.34, 0.04, 0.068, 0.01), slot(0.24, 0.046, 0.076, 0.008), slot(0.1, 0.044, 0.072, 0.004), slot(-0.06, 0.046, 0.07, 0), slot(-0.2, 0.037, 0.056, -0.006), slot(-0.31, 0.032, 0.046, -0.01)], 1);
    solid(poly.add, fold, [slot(-0.3, 0.036, 0.051, -0.01), slot(-0.315, 0.039, 0.054, -0.01), slot(-0.34, 0.039, 0.054, -0.012), slot(-0.355, 0.034, 0.048, -0.012)], 1);
    turn(poly.add, black, [[0, 0.02], [0.05, 0.018], [0.055, 0.012], [0.11, 0.012], [0.112, 0.016], [0.15, 0.016], [0.152, 0.008], [0.14, 0]], [-0.35, 0.94, -0.784], [-1, 0, 0], 10);
    for (const x of [-0.12, 0.2]) solid(poly.add, black, [slot(x - 0.013, 0.05, 0.078, 0.004), slot(x + 0.013, 0.05, 0.078, 0.004)], 1);
  }, 'canvas');
  root.add(...poly.split('polymer', 0.09));

  // 3) Chasis tubular, suspensión, escape, racks y paragolpes (steel PBR)
  const met = parts(1);
  // Chasis y cubrecárter (skid plate)
  met.b(dark, [0, 0.36, 0.0], [0.44, 0.06, 1.32]);
  met.b(steel, [0, 0.44, -0.78], [0.4, 0.04, 0.3], [0.55, 0, 0]);
  // Motor a la vista: cárter, cilindro con aletas, tapa de embrague y arranque
  met.b(dark, [0, 0.5, -0.02], [0.34, 0.22, 0.42], null, 0.03);
  for (let i = 0; i < 7; i++) cut(met.add, steel, rounded(0.24, 0.2, 0.04), 0.008, 0, [0, 0.6 + i * 0.022, -0.1], [-rad, 0, 0], 2);
  for (const s of [-1, 1]) {
    turn(met.add, steel, [[0, 0.094], [0.02, 0.094], [0.026, 0.086], [0.03, 0.074], [0.038, 0.066], [0.04, 0.03], [0.045, 0.026], [0.045, 0]], [s * 0.165, 0.5, 0.05], [s, 0, 0], 20);
    for (let i = 0; i < 6; i++) {
      const q = i * 1.047;
      turn(met.add, chrome, [[0, 0.008], [0.008, 0.007], [0.009, 0]], [s * 0.19, 0.5 + 0.08 * Math.sin(q), 0.05 + 0.08 * Math.cos(q)], [s, 0, 0], 6);
    }
    bent(met.add, rackCol, [[s * 0.2, 0.37, -0.27], [s * 0.505, 0.42, -0.31], [s * 0.505, 0.42, 0.35], [s * 0.2, 0.37, 0.3]], 0.017, 10, 0.08, false, 4);
    // Dirección, discos de freno y pinzas
    met.rod(chrome, [s * 0.08, 0.42, -0.56], [s * 0.4, 0.33, -0.56], 0.009, 0.009, 8);
    for (const z of [-0.66, 0.64]) {
      met.rod(chrome, [s * 0.36, 0.31, z], [s * 0.368, 0.31, z], 0.088, 0.088, 22);
      met.b(black, [s * 0.364, 0.375, z + 0.04], [0.045, 0.055, 0.07], null, 0.008);
    }
  }
  // Brazos de suspensión A-arms + amortiguadores helicoidales
  for (const s of [-1, 1]) {
    // Delanteros
    met.rod(dark, [s * 0.18, 0.39, -0.68], [s * 0.48, 0.31, -0.66], 0.022);
    met.rod(dark, [s * 0.18, 0.48, -0.64], [s * 0.48, 0.38, -0.66], 0.02);
    turn(met.add, accent, [[0, 0.02], [0.02, 0.034], [0.03, 0.026], [0.26, 0.026], [0.27, 0.034], [0.3, 0.018]], [s * 0.32, 0.64, -0.62], [s * 0.1, -0.28, -0.04], 9);
    // Traseros
    met.rod(dark, [s * 0.2, 0.38, 0.22], [s * 0.48, 0.31, 0.64], 0.024);
    turn(met.add, accent, [[0, 0.02], [0.02, 0.036], [0.03, 0.028], [0.26, 0.028], [0.27, 0.036], [0.3, 0.018]], [s * 0.34, 0.64, 0.58], [s * 0.1, -0.28, 0.06], 9);
  }
  // Eje trasero rígido
  met.rod(steel, [-0.52, 0.31, 0.64], [0.52, 0.31, 0.64], 0.03);
  // Tubo de escape con silenciador cromado lado derecho
  bent(met.add, steel, [[0.1, 0.56, -0.16], [0.2, 0.55, -0.12], [0.235, 0.56, 0.2], [0.24, 0.58, 0.47]], 0.022, 9, 0.09, false, 4);
  turn(met.add, chrome, [[0, 0.024], [0.03, 0.044], [0.05, 0.047], [0.38, 0.047], [0.385, 0.051], [0.41, 0.051], [0.44, 0.036], [0.44, 0.022], [0.42, 0.018], [0.42, 0]], [0.24, 0.58, 0.45], [0.02, 0.06, 0.43], 14);
  for (let i = 0; i < 5; i++) met.b(0x3a3d3b, [0.292, 0.602 + i * 0.0105, 0.55 + i * 0.066], [0.01, 0.05, 0.042], [0.14, 0, 0], 0.004);
  // Paragolpes delantero tubular (bullbar)
  bent(met.add, rackCol, [[-0.26, 0.45, -0.72], [-0.42, 0.51, -0.95], [0.42, 0.51, -0.95], [0.26, 0.45, -0.72]], 0.022, 10, 0.09, false, 4);
  bent(met.add, rackCol, [[-0.37, 0.87, -0.845], [-0.34, 0.68, -0.945], [0.34, 0.68, -0.945], [0.37, 0.87, -0.845]], 0.02, 10, 0.08, false, 4);
  for (const s of [-1, 1]) {
    met.rod(rackCol, [s * 0.3, 0.51, -0.95], [s * 0.3, 0.68, -0.943], 0.016, 0.016, 9);
    met.rod(rackCol, [s * 0.28, 0.45, -0.78], [s * 0.28, 0.52, -0.96], 0.02);
    met.rod(rackCol, [s * 0.26, 0.64, -0.8], [s * 0.26, 0.68, -0.94], 0.02);
  }
  // Malacate, protección de faros y resortes de los amortiguadores
  for (const s of [-1, 1]) turn(met.add, dark, [[0, 0.05], [0.01, 0.055], [0.022, 0.055], [0.028, 0.046], [0.07, 0.044], [0.078, 0.034], [0.078, 0]], [s * 0.08, 0.575, -0.9], [s, 0, 0], 14);
  turn(met.add, 0x8c8f88, [[-0.08, 0.034], ...Array.from({ length: 15 }, (_, i) => [-0.077 + i * 0.011, i % 2 ? 0.042 : 0.038]), [0.08, 0.034]], [0, 0.575, -0.9], [1, 0, 0], 13);
  bent(met.add, 0x9c3b28, [[0.01, 0.59, -0.945], [0.01, 0.545, -0.985], [0.035, 0.52, -0.985], [0.03, 0.487, -0.985], [-0.012, 0.487, -0.985], [-0.015, 0.512, -0.985]], 0.007, 6, 0.02, false, 2);
  met.b(dark, [0, 0.56, -0.87], [0.32, 0.12, 0.05], null, 0.01);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = i / 6 + 0.08;
      turn(met.add, 0x1c1e1c, [[-0.008, 0.036], [0, 0.051], [0.008, 0.036]], [s * (0.32 + 0.1 * t), 0.64 - 0.28 * t, -0.62 - 0.04 * t], [s * 0.1, -0.28, -0.04], 12);
      turn(met.add, 0x1c1e1c, [[-0.008, 0.038], [0, 0.053], [0.008, 0.038]], [s * (0.34 + 0.1 * t), 0.64 - 0.28 * t, 0.58 + 0.06 * t], [s * 0.1, -0.28, 0.06], 12);
    }
  }
  // Parrilla portaequipaje delantera
  bent(met.add, rackCol, [[-0.4, 0.88, -0.84], [0.4, 0.88, -0.84], [0.4, 0.88, -0.36], [-0.4, 0.88, -0.36]], 0.014, 9, 0.07, true, 4);
  for (const z of [-0.72, -0.6, -0.48]) met.rod(rackCol, [-0.4, 0.88, z], [0.4, 0.88, z], 0.01, 0.01, 8);
  for (const s of [-1, 1]) met.rod(rackCol, [s * 0.27, 0.8, -0.42], [s * 0.3, 0.88, -0.36], 0.012, 0.012, 8);
  // Parrilla portaequipaje trasera
  bent(met.add, rackCol, [[-0.44, 0.82, 0.56], [0.44, 0.82, 0.56], [0.44, 0.82, 0.97], [-0.44, 0.82, 0.97]], 0.014, 9, 0.08, true, 4);
  for (const z of [0.66, 0.765, 0.87]) met.rod(rackCol, [-0.44, 0.82, z], [0.44, 0.82, z], 0.01, 0.01, 8);
  for (const s of [-1, 1]) for (const z of [0.6, 0.92]) met.rod(rackCol, [s * 0.24, 0.74, z], [s * 0.3, 0.82, z], 0.012, 0.012, 8);
  root.add(...met.split('steel', 0.09));

  // 4) Faros delanteros y luces traseras
  const lights = parts(1);
  for (const s of [-1, 1]) {
    // Faros: carcasa que sigue la nariz, dos ópticas y aro luminoso
    lights.b(black, [s * 0.225, 0.765, -0.865], [0.14, 0.095, 0.06], [0.1, -s * 0.38, 0], 0.03);
    for (const [dx, r] of [[-0.03, 0.03], [0.034, 0.024]]) {
      const x = s * (0.225 + dx),
        z = -0.905 + (dx + 0.03) * 0.42;
      lamp(lights.add, 0xfff6d6, chrome, [x, 0.765, z - 0.006], [s * 0.2, 0, -1], r, 0.03, 16);
    }
    lights.b(0xf29635, [s * 0.225, 0.708, -0.885], [0.09, 0.013, 0.02], [0.1, -s * 0.38, 0], 0.004);
    // Luces traseras de freno
    lights.b(black, [s * 0.21, 0.72, 0.93], [0.13, 0.065, 0.04], [0, s * 0.2, 0], 0.012);
    cut(lights.add, 0xc93524, rounded(0.104, 0.028, 0.011), 0.018, 0.006, [s * 0.21, 0.728, 0.951], [0, s * 0.2, 0], 2);
    lights.b(0xf29635, [s * 0.21, 0.703, 0.95], [0.1, 0.014, 0.012], [0, s * 0.2, 0], 0.004);
  }
  root.add(lights.end('metal'));
  // Chapa de identificación y antena
  const tag = label(team ? 'Q2 • 31' : 'Q1 • 30');
  tag.scale.set(0.2, 0.05, 1);
  tag.position.set(0, 0.7, 0.957);
  root.add(tag);
  const whip = parts(1);
  turn(whip.add, black, [[0, 0.02], [0.012, 0.018], [0.018, 0.012], [0.03, 0.013], [0.036, 0.01], [0.05, 0.011], [0.056, 0.008], [0.07, 0.006]], [0.27, 0.8, 0.93], [0, 1, 0], 9);
  whip.rod(black, [0.27, 0.86, 0.93], [0.29, 1.95, 1.0], 0.004, 0.002, 5);
  root.add(whip.end('metal'));

  // 5) Manubrio articulado (pivota con la dirección)
  const handlebar = new T.Group();
  handlebar.name = 'handlebar';
  handlebar.position.set(0, 0.93, -0.34);
  const hb = parts(1);
  hb.rod(dark, [0, -0.1, 0], [0, 0.14, -0.02], 0.022);
  // Tablero / velocímetro central
  cut(hb.add, black, (q) => {
    q.moveTo(-0.055, -0.04), q.lineTo(0.055, -0.04), q.quadraticCurveTo(0.082, -0.03, 0.084, 0.0), q.quadraticCurveTo(0.075, 0.045, 0.0, 0.048), q.quadraticCurveTo(-0.075, 0.045, -0.084, 0.0), q.quadraticCurveTo(-0.082, -0.03, -0.055, -0.04);
  }, 0.062, 0.016, [0, 0.18, -0.04], [0.35, 0, 0], 4);
  hb.b(0x4c7c66, [0, 0.176, -0.0105], [0.1, 0.038, 0.006], [0.35, 0, 0]);
  // Barra transversal y puños
  bent(hb.add, steel, [[-0.42, 0.164, 0.094], [-0.18, 0.14, 0.0], [0.18, 0.14, 0.0], [0.42, 0.164, 0.094]], 0.0145, 10, 0.06, false, 4);
  for (const s of [-1, 1]) {
    turn(hb.add, rubber, [[0, 0.018], [0.002, 0.029], [0.01, 0.029], [0.014, 0.021], [0.125, 0.021], [0.13, 0.025], [0.14, 0.024], [0.143, 0]], [s * 0.3, 0.155, 0.048], [s * 0.13, 0.01, 0.05], 13);
    // Palancas de freno / embrague
    bent(hb.add, chrome, [[s * 0.25, 0.15, 0.0], [s * 0.275, 0.148, -0.022], [s * 0.38, 0.153, 0.015], [s * 0.425, 0.157, 0.044]], 0.0068, 7, 0.03, false, 3);
    turn(hb.add, chrome, [[-0.008, 0], [-0.008, 0.01], [0.008, 0.01], [0.008, 0]], [s * 0.425, 0.157, 0.044], [0, 1, 0], 8);
    // Espejos retrovisores
    bent(hb.add, black, [[s * 0.24, 0.148, 0.02], [s * 0.245, 0.2, 0.01], [s * 0.3, 0.27, -0.006], [s * 0.318, 0.305, -0.006]], 0.0062, 7, 0.04, false, 3);
    cut(hb.add, black, rounded(0.1, 0.066, 0.015), 0.022, 0.006, [s * 0.32, 0.31, 0.0], [0, -s * 0.25, 0], 4);
    cut(hb.add, 0xa9b6bb, rounded(0.084, 0.05, 0.01), 0.003, 0, [s * 0.3205, 0.31, 0.0105], [0, -s * 0.25, 0], 4);
  }
  handlebar.add(hb.end('steel'));
  root.add(handlebar);

  // 6) Cuatro ruedas anchas (delanteras giran con steer)
  const frontWheels = [];
  const rearWheels = [];
  const pos = [
    ['wfL', -0.5, 0.31, -0.66, true],
    ['wfR', 0.5, 0.31, -0.66, true],
    ['wrL', -0.5, 0.31, 0.64, false],
    ['wrR', 0.5, 0.31, 0.64, false],
  ];
  for (const [name, x, y, z, front] of pos) {
    const w = makeWheel(team);
    w.name = name;
    w.position.set(x, y, z);
    root.add(w);
    if (front) frontWheels.push(w);
    else rearWheels.push(w);
  }

  cache[team] = root;
  const out = root.clone();
  out.userData = {
    isQuad: true,
    frontWheels: [out.getObjectByName('wfL'), out.getObjectByName('wfR')].filter(Boolean),
    rearWheels: [out.getObjectByName('wrL'), out.getObjectByName('wrR')].filter(Boolean),
    handlebar: out.getObjectByName('handlebar'),
    roll: 0,
    pitch: 0,
    spinAngle: 0,
  };
  return out;
}

// Posiciona el cuatriciclo en el mundo, sigue el relieve y anima ruedas, manubrio e inclinación.
export function updateQuad(obj, d, dt, steer = 0) {
  const u = obj.userData;
  if (!u?.isQuad) return;
  obj.visible = true;
  char(obj, d.hp <= 0);
  const speed = d.speed || 0;
  const accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  // Inclinación del terreno bajo los ejes del cuatriciclo.
  const sy = Math.sin(d.yaw),
    cy = Math.cos(d.yaw),
    fd = 0.85,
    wd = 0.52;
  const hf = height(d.x - sy * fd, d.z - cy * fd),
    hb = height(d.x + sy * fd, d.z + cy * fd),
    hl = height(d.x - cy * wd, d.z + sy * wd),
    hr = height(d.x + cy * wd, d.z - sy * wd);
  const tPitch = Math.atan2(hf - hb, fd * 2),
    tRoll = Math.atan2(hr - hl, wd * 2);
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00055, -0.09, 0.09);
  const squat = T.MathUtils.clamp(accel * 0.0055, -0.06, 0.06);
  // Apoyado en las cuatro ruedas: la altura sale de los ejes, no del punto del medio.
  const rest = (hf + hb + hl + hr) / 4;
  if (u.y === undefined || Math.abs(d.y - u.y) > 4) {
    u.pitch = tPitch;
    u.roll = tRoll;
    u.y = rest;
  }
  const k = 1 - Math.exp(-dt * 8);
  u.pitch += (tPitch + squat - u.pitch) * k;
  u.roll += (tRoll + lean - u.roll) * k;
  u.y += (rest - u.y) * (1 - Math.exp(-dt * 24));
  obj.position.set(d.x, u.y + 0.01 - (d.hp <= 0 ? 0.14 : 0), d.z);
  obj.rotation.set(u.pitch, d.yaw, u.roll + (d.hp <= 0 ? 0.08 : 0), 'YXZ');
  u.spinAngle = (u.spinAngle || 0) - (speed * dt) / 0.31;
  footing(obj, [...u.frontWheels, ...u.rearWheels], 0.09);
  const ang = steer * 0.45;
  for (const w of u.frontWheels) {
    w.rotation.y = -ang;
    const sp = w.children[0];
    if (sp?.rotation) sp.rotation.x = u.spinAngle;
  }
  // Con el freno de mano las ruedas traseras quedan trabadas y patinan.
  if (!d.hand) u.rearSpin = (u.rearSpin || 0) - (speed * dt) / 0.31;
  for (const w of u.rearWheels) {
    const sp = w.children[0];
    if (sp?.rotation) sp.rotation.x = u.rearSpin || 0;
  }
  if (u.handlebar) u.handlebar.rotation.y = -ang * 0.85;
}
