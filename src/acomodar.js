// Acomoda los muebles de un edificio con la lógica de una casa de verdad: nada tapa una puerta, un paso, una escalera ni
// una ventana; nada se encima; lo que va contra la pared tiene pared atrás; las sillas miran a su mesa y el sillón, al
// televisor. Lo que ya está bien puesto no se toca: solo se corre lo que hace falta, a lo más cerca que se pueda. Lo que
// no entra, se saca. Medidas en metros, en el plano del edificio (a: costado, b: fondo; el frente de cada mueble mira a +b).
import { GRIDS } from './bultos-datos.js';
const { abs, min, max, hypot, sin, cos, round, PI } = Math;
const Q = PI / 2;
// Espalda contra la pared. Los de la segunda lista también pueden ir sueltos, en filas.
const PARED = new Set(['estante', 'archivero', 'vitrina', 'heladera', 'cocina', 'aparador', 'ropero', 'radiador', 'lavabo', 'inodoro', 'piano', 'televisor', 'lockers', 'centralita', 'horno_pan', 'lavarropas']);
// Colgados: además, sin nada adelante ni atrás más que pared.
const COLGADO = new Set(['cuadro', 'tapiz', 'pizarron', 'cartelera']);
// La cabecera es lo que va contra la pared: hacia qué lado del mueble queda (en cuartos de vuelta desde el fondo).
const CABECERA = { cama: 1, catre: 1, litera: 1, cuna: 1, camilla: 0 };
// Van en el piso o en el techo y no molestan a nadie.
export const LIBRE = new Set(['papeles', 'casquillos', 'ladrillos', 'alfombra', 'tubo', 'lampara', 'hierros', 'lampara_op', 'viga', 'escombros', 'res', 'bolsa_box', 'suero']);
const MEDIDAS = {
  cuadro: [-0.37, -0.26, 0, 0.37, 0.26, 0.04], tapiz: [-0.52, 0, 0, 0.52, 1.27, 0.05], pizarron: [-1.25, 0, 0, 1.25, 1.2, 0.12], cartelera: [-0.44, 0, 0, 0.44, 1.18, 0.05],
  radiador: [-0.62, 0, 0, 0.62, 0.64, 0.17], biombo: [-0.85, 0, -0.26, 0.85, 1.68, 0.26], colchon: [-1, 0, -0.5, 1, 0.4, 0.42], silla: [-0.21, 0, -0.21, 0.21, 0.95, 0.27],
};
export function medida(k) {
  if (MEDIDAS[k]) return MEDIDAS[k];
  const g = GRIDS[k];
  return g ? (MEDIDAS[k] = [g[1], 0, g[3], g[1] + g[4] * g[0], g[2] + g[5] * g[0], g[3] + g[6] * g[0]]) : null;
}
// Rectángulo que ocupa en el piso: [a0, a1, b0, b1].
export function planta(m, a, b, giro, s) {
  const e = Array.isArray(s) ? s : [s, s, s],
    c = cos(giro),
    n = sin(giro);
  let A0 = 1e9, A1 = -1e9, B0 = 1e9, B1 = -1e9;
  for (const x of [m[0] * e[0], m[3] * e[0]])
    for (const z of [m[2] * e[2], m[5] * e[2]]) {
      const p = a + x * c + z * n,
        q = b - x * n + z * c;
      (A0 = min(A0, p)), (A1 = max(A1, p)), (B0 = min(B0, q)), (B1 = max(B1, q));
    }
  return [A0, A1, B0, B1];
}
const pisa = (p, q, h = 0) => p[0] < q[1] + h && p[1] > q[0] - h && p[2] < q[3] + h && p[3] > q[2] - h;

// piso: { muros: [{ r, y0, y1 }], paso: [r], ventana: [{ r, y0 }], fijo: [r], borde: r }; cosas: [{ k, a, b, giro, s, y }]
// (y: altura sobre el piso). Devuelve las que quedan, ya corregidas; `quejas` junta lo que hubo que sacar.
export function acomodar(piso, cosas, quejas = []) {
  const puestos = [],
    alto = (t) => (t.y || 0) + medida(t.k)[4] * (Array.isArray(t.s) ? t.s[1] : t.s),
    // ¿Hay pared justo detrás, a lo largo de casi todo el mueble?
    apoyado = (t, giro, lado = 0) => {
      const m = medida(t.k),
        g = giro + lado * Q,
        r = planta(m, t.a, t.b, giro, t.s),
        nx = round(-sin(g)),
        nz = round(-cos(g)),
        y = max(0.3, min(alto(t) - 0.15, COLGADO.has(t.k) ? alto(t) - 0.1 : 1.9)),
        n = 5;
      let ok = 0;
      for (let i = 0; i < n; i++) {
        const u = 0.08 + (0.84 * i) / (n - 1),
          pa = nx ? (nx > 0 ? r[1] : r[0]) + nx * 0.06 : r[0] + (r[1] - r[0]) * u,
          pb = nz ? (nz > 0 ? r[3] : r[2]) + nz * 0.06 : r[2] + (r[3] - r[2]) * u;
        ok += piso.muros.some((w) => pa > w.r[0] && pa < w.r[1] && pb > w.r[2] && pb < w.r[3] && w.y0 < y && w.y1 > y);
      }
      return ok >= n - (COLGADO.has(t.k) ? 0 : 1);
    },
    cabe = (t, giro, con) => {
      const r = planta(medida(t.k), t.a, t.b, giro, t.s),
        h = alto(t),
        y = t.y || 0;
      if (r[0] < piso.borde[0] - 0.02 || r[1] > piso.borde[1] + 0.02 || r[2] < piso.borde[2] - 0.02 || r[3] > piso.borde[3] + 0.02) return false;
      const chico = [r[0] + 0.03, r[1] - 0.03, r[2] + 0.03, r[3] - 0.03];
      if (piso.muros.some((w) => w.y0 < h - 0.02 && w.y1 > y + 0.05 && pisa(chico, w.r))) return false;
      if (piso.paso.some((q) => pisa(chico, q))) return false;
      if (h > 1.15 && piso.ventana.some((q) => h > q.y0 + 0.2 && pisa(chico, q.r))) return false;
      if (piso.fijo.some((q) => pisa(chico, q))) return false;
      return !puestos.some((o) => o !== con && !(t.y > alto(o) - 0.06) && !(o.y > h - 0.06) && pisa(chico, o.r));
    },
    bien = (t, giro) => {
      if (!cabe(t, giro)) return false;
      if (PARED.has(t.k) || COLGADO.has(t.k)) return apoyado(t, giro);
      if (t.k in CABECERA) return apoyado(t, giro, CABECERA[t.k]) || apoyado(t, giro, CABECERA[t.k] + 1) || apoyado(t, giro, CABECERA[t.k] - 1);
      return true;
    },
    // Misma pieza: entre el lugar pedido y el nuevo no hay una pared de por medio.
    junto = (a, b, c, d) => {
      const n = Math.ceil(hypot(c - a, d - b) / 0.12);
      let dentro = true;
      for (let i = 1; i < n; i++) {
        const x = a + ((c - a) * i) / n,
          z = b + ((d - b) * i) / n,
          m = piso.muros.some((w) => w.y0 < 1.2 && w.y1 > 1.2 && x > w.r[0] && x < w.r[1] && z > w.r[2] && z < w.r[3]);
        if (m && !dentro) return false;
        dentro &&= m;
      }
      return true;
    },
    pone = (t, giro) => {
      t.giro = giro;
      t.r = planta(medida(t.k), t.a, t.b, giro, t.s);
      puestos.push(t);
      return true;
    },
    busca = (t) => {
      if (bien(t, t.giro)) return pone(t, t.giro);
      const a0 = t.a,
        b0 = t.b,
        g0 = round(t.giro / Q) * Q,
        pared = PARED.has(t.k) || COLGADO.has(t.k),
        cab = t.k in CABECERA,
        m = medida(t.k);
      let mejor = null,
        costo = 1e9;
      const prueba = (a, b, g, extra) => {
        const c = hypot(a - a0, b - b0) + extra;
        if (c >= costo) return;
        (t.a = a), (t.b = b);
        if (bien(t, g) && junto(a0, b0, a, b)) (mejor = [a, b, g]), (costo = c);
      };
      for (let q = 0; q < 4; q++) {
        const g = g0 + q * Q,
          vuelta = q ? (pared || cab ? 0.5 : 0.9) : 0;
        if (pared || cab) {
          // Con la espalda pegada a cada pared, corriéndose a lo largo.
          const lado = g + (cab ? CABECERA[t.k] * Q : 0),
            nx = round(-sin(lado)),
            nz = round(-cos(lado)),
            r = planta(m, 0, 0, g, t.s);
          for (const w of piso.muros) {
            if (w.y1 - w.y0 < 0.8) continue;
            const eje = nx ? 0 : 2;
            if (nx) {
              const a = nx > 0 ? w.r[0] - r[1] - 0.015 : w.r[1] - r[0] + 0.015;
              for (let b = max(w.r[2] - r[2], b0 - 5); b <= min(w.r[3] - r[3], b0 + 5) + 0.01; b += 0.12) prueba(a, b, g, vuelta);
            } else {
              const b = nz > 0 ? w.r[2] - r[3] - 0.015 : w.r[3] - r[2] + 0.015;
              for (let a = max(w.r[0] - r[0], a0 - 5); a <= min(w.r[1] - r[1], a0 + 5) + 0.01; a += 0.12) prueba(a, b, g, vuelta);
            }
            void eje;
          }
        } else {
          const gg = q ? g : t.giro;
          for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) prueba(a0 + i * 0.16, b0 + j * 0.16, gg, vuelta);
        }
      }
      if (!mejor) return (t.a = a0), (t.b = b0), false;
      [t.a, t.b] = mejor;
      return pone(t, mejor[2]);
    };
  const libres = cosas.filter((t) => LIBRE.has(t.k) || !medida(t.k)),
    sillas = cosas.filter((t) => t.k === 'silla'),
    otras = cosas.filter((t) => !libres.includes(t) && t.k !== 'silla');
  // De quién es cada silla, antes de mover nada.
  const MESA = { mesa: 1, mesa_larga: 1, ratona: 1, escritorio: 2, costura: 0 };
  for (const s of sillas) {
    let d = 1.9;
    for (const o of otras) if (MESA[o.k] && hypot(o.a - s.a, o.b - s.b) < d) (d = hypot(o.a - s.a, o.b - s.b)), (s.de = o), (s.da = s.a - o.a), (s.db = s.b - o.b), (s.g0 = o.giro);
  }
  // Primero lo que no se puede correr de la pared y es más grande.
  const peso = (t) => (COLGADO.has(t.k) ? 5 : PARED.has(t.k) ? 0 : t.k in CABECERA ? 1 : t.k === 'mostrador' || t.k === 'mesa_larga' ? 2 : 3);
  // Lo que ya está bien queda donde está; recién después se busca lugar para el resto.
  const orden = otras.map((t, i) => [t, i]).sort((x, y) => peso(x[0]) - peso(y[0]) || x[1] - y[1]).map((x) => x[0]),
    faltan = orden.filter((t) => !(bien(t, t.giro) && pone(t, t.giro)));
  const queda = new Set(orden);
  for (const t of faltan) if (!busca(t)) queda.delete(t), quejas.push(t.k);
  // El sillón, de frente al televisor.
  for (const s of otras) {
    if (s.k !== 'sillon' || !queda.has(s)) continue;
    const tv = otras.filter((o) => o.k === 'televisor' && queda.has(o) && hypot(o.a - s.a, o.b - s.b) < 6)[0];
    if (!tv) continue;
    const g = round(Math.atan2(tv.a - s.a, tv.b - s.b) / Q) * Q,
      i = puestos.indexOf(s),
      antes = [s.a, s.b, s.giro];
    if (abs(Math.atan2(sin(g - s.giro), cos(g - s.giro))) < 0.8) continue;
    puestos.splice(i, 1);
    s.giro = g;
    if (!busca(s)) ([s.a, s.b, s.giro] = antes), pone(s, s.giro);
  }
  for (const s of sillas) {
    const o = s.de;
    let ok = false;
    if (o && !queda.has(o)) {
      queda.delete(s);
      continue;
    }
    if (o) {
      const baila = Math.atan2(sin(s.giro * 4), cos(s.giro * 4)) / 4 * 0.6; // el desorden que ya tenía
      const m = medida(o.k),
        e = Array.isArray(o.s) ? o.s : [o.s, o.s, o.s],
        lugar = (x, z, g) => ((s.a = o.a + x * cos(o.giro) + z * sin(o.giro)), (s.b = o.b - x * sin(o.giro) + z * cos(o.giro)), cabe(s, o.giro + g + baila, o) && pone(s, o.giro + g + baila));
      const giro = o.giro - s.g0,
        x = s.da * cos(s.g0) - s.db * sin(s.g0),
        z = s.da * sin(s.g0) + s.db * cos(s.g0);
      void giro;
      // La silla mira a −b en su propio plano: del lado +b de la mesa, sin girar.
      const al = max(-0.6, min(0.6, x / max(0.1, m[3] * e[0]))) * m[3] * e[0];
      const pr = o.k === 'escritorio' ? [[0, m[5] * e[2] + 0.2, 0]] : abs(z) > abs(x) * 0.7 || o.k !== 'mesa_larga' && abs(x) < m[3] * e[0]
        ? [[al, (z < 0 ? m[2] * e[2] - 0.12 : m[5] * e[2] + 0.12), z < 0 ? PI : 0], [-al, (z < 0 ? m[5] * e[2] + 0.12 : m[2] * e[2] - 0.12), z < 0 ? 0 : PI]]
        : [[x < 0 ? m[0] * e[0] - 0.14 : m[3] * e[0] + 0.14, max(-0.3, min(0.3, z)), x < 0 ? -Q : Q]];
      for (const [px, pz, g] of pr) if ((ok = lugar(px, pz, g))) break;
    } else ok = busca(s);
    if (ok) queda.add(s);
    else quejas.push('silla');
  }
  piso.puestos = puestos;
  return [...cosas.filter((t) => queda.has(t) || libres.includes(t))];
}
// Tabiques a los costados de cada inodoro (con el lavabo o la bañadera que tenga al lado), donde no haya ya una pared.
export function mamparas(piso) {
  const out = [],
    P = piso.puestos || [];
  for (const t of P) {
    if (t.k !== 'inodoro') continue;
    const nx = round(sin(t.giro)),
      nz = round(cos(t.giro)),
      r = [...t.r];
    for (const o of P) if ((o.k === 'lavabo' || o.k === 'banadera') && hypot(o.a - t.a, o.b - t.b) < 1.9) (r[0] = min(r[0], o.r[0])), (r[1] = max(r[1], o.r[1])), (r[2] = min(r[2], o.r[2])), (r[3] = max(r[3], o.r[3]));
    const L = 1.45,
      G = 0.09;
    for (const s of [-1, 1]) {
      // A lo largo de la pared, un poco más allá del último artefacto; sale del muro hacia el cuarto.
      const u = s > 0 ? (nx ? r[3] : r[1]) + 0.16 : (nx ? r[2] : r[0]) - 0.16 - G,
        w0 = nx ? (nx > 0 ? t.r[0] - 0.03 : t.r[1] + 0.03 - L) : nz > 0 ? t.r[2] - 0.03 : t.r[3] + 0.03 - L,
        m = nx ? [w0, w0 + L, u, u + G] : [u, u + G, w0, w0 + L],
        cerca = nx ? [w0, w0 + L, u - 0.55, u + 0.55] : [u - 0.55, u + 0.55, w0, w0 + L];
      if (piso.muros.some((q) => q.y1 > 1.8 && q.y0 < 0.5 && pisa([cerca[0] + 0.2, cerca[1] - 0.2, cerca[2] + 0.05, cerca[3] - 0.05], q.r) && (nx ? q.r[1] - q.r[0] : q.r[3] - q.r[2]) > 0.9)) continue;
      if (piso.paso.some((q) => pisa(m, q, 0.7)) || piso.ventana.some((q) => pisa(m, q.r)) || piso.hueco.some((q) => pisa(m, q, 1)) || P.some((o) => pisa(m, o.r)) || piso.fijo.some((q) => pisa(m, q, -0.04))) continue;
      // Más allá de la punta tiene que quedar por dónde pasar.
      const z = 0.95,
        punta = nx ? (nx > 0 ? [m[1], m[1] + z, u - 0.3, u + 0.4] : [m[0] - z, m[0], u - 0.3, u + 0.4]) : nz > 0 ? [u - 0.3, u + 0.4, m[3], m[3] + z] : [u - 0.3, u + 0.4, m[2] - z, m[2]];
      if (piso.muros.some((q) => q.y0 < 1.5 && q.y1 > 0.4 && pisa(punta, q.r)) || P.some((o) => pisa(punta, o.r)) || piso.fijo.some((q) => pisa(punta, q))) continue;
      out.push(m);
    }
  }
  return out;
}
