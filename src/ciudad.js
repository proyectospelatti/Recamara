// Ciudad Ceniza: una ciudad chica después de semanas de combate, para combatir a pie, de 4 contra 4 a 16 contra 16. Sin vehículos.
// Lo llama map.js una sola vez, en el servidor y en cada jugador, y siempre arma lo mismo (azar con semilla).
// Las manzanas, los reparos y las distancias son iguales para los dos bandos (media vuelta), pero cada edificio es
// otro: adentro no hay dos iguales. Los muebles se modelan en ciudad-moldes.js y las calles las pinta world.js.
import { acomodar, mamparas } from './acomodar.js';
import { colocador } from './liberation/poner.js';
import { BODY } from './entorno.js';
const { sin, cos, abs, min, max, floor, ceil, round, hypot, sign, PI } = Math;
const TURN = PI / 2;
export const G = 2; // altura de la calle
export const VEREDA = 0.14;
export const MEDIA = { x: 113, z: 71 }; // medio ancho de lo que se juega
export const PLAZA = { x: 23, z: 17 };
// Calles: eje por el que corren, dónde está el eje, medio ancho de la calzada, hasta dónde llega la vereda, y de dónde a dónde van.
export const CALLES = [
  { eje: 'x', en: 0, m: 4.6, v: 7.2, a: 23, b: 190 },
  { eje: 'x', en: 0, m: 4.6, v: 7.2, a: -190, b: -23 },
  ...[-46, 46].map((en) => ({ eje: 'x', en, m: 3.4, v: 5.4, a: -190, b: 190 })),
  ...[-74, -36, 36, 74].map((en) => ({ eje: 'z', en, m: 3.4, v: 5.4, a: -150, b: 150 })),
];
const lejos = (c, x, z, q) => {
  const [u, w] = c.eje === 'x' ? [x, z] : [z, x],
    a = abs(w - c.en) - c[q],
    b = max(c.a - u, u - c.b);
  return a > 0 && b > 0 ? hypot(a, b) : max(a, b);
};
// Metros hasta la calzada más cercana (negativo encima) y hasta lo pavimentado (veredas y plaza incluidas).
export const calzada = (x, z) => CALLES.reduce((d, c) => min(d, lejos(c, x, z, 'm')), 99);
export const pavimento = (x, z) => CALLES.reduce((d, c) => min(d, lejos(c, x, z, 'v')), hypot(max(0, abs(x) - PLAZA.x), max(0, abs(z) - PLAZA.z)));
// Llano en la ciudad y con lomas afuera.
export const loma = (x, z) => max(0, max(abs(x) - 128, (abs(z) - 88) * 1.1));

// Cuerpo de cada mueble (ancho, alto, fondo) mirando a +z. Los que no están no frenan el paso.
const CUERPO = {
  mostrador: [2.4, 1.06, 0.6], taburete: [0.34, 0.74, 0.34], heladera: [0.74, 1.85, 0.68], gondola: [1.9, 1.52, 0.78], vitrina: [1.4, 2.05, 0.4],
  pupitre: [0.66, 0.76, 0.9], camilla: [0.92, 0.7, 2.0], biombo: [1.7, 1.7, 0.24], escritorio: [1.5, 0.78, 0.74], archivero: [0.5, 1.35, 0.62],
  banco_iglesia: [2.5, 0.92, 0.56], altar: [2.1, 1.02, 0.86], butacas: [2.4, 0.92, 0.6], lavarropas: [0.66, 0.92, 0.66], inodoro: [0.42, 0.8, 0.66],
  lavabo: [0.56, 0.9, 0.44], banadera: [0.76, 0.58, 1.6], horno_pan: [1.9, 1.95, 1.2], rack: [2.0, 2.05, 0.54], televisor: [0.9, 1.1, 0.46],
  barricada: [2.5, 1.2, 0.95], mesa_larga: [3.0, 0.78, 1.05], bolsa_box: [0.4, 1.1, 0.4], pesas: [1.3, 0.95, 1.3], litera: [2.0, 1.72, 0.92],
  piano: [1.5, 1.22, 0.6], cajas: [1.15, 1.0, 0.8], mesa: [1.3, 0.77, 0.8], sillon: [1.62, 0.84, 0.8], cama: [1.98, 0.56, 0.98], ropero: [1.24, 2.02, 0.58],
  lockers: [1.6, 1.86, 0.44], perchero: [1.66, 1.5, 0.44], maniqui: [0.4, 1.6, 0.4], proyector: [0.5, 1.5, 0.66], costura: [1.0, 1.0, 0.5], centralita: [1.5, 1.4, 0.7],
  canastos: [1.0, 0.44, 0.5], radio: [0.84, 0.95, 0.54], cuna: [1.2, 0.95, 0.66], carrito: [0.78, 0.95, 0.48], vitrina_fria: [2.0, 1.32, 0.86],
  estante: [1.3, 1.84, 0.4], aparador: [1.2, 1.86, 0.46], cocina: [0.96, 0.86, 0.62], volcada: [1.55, 0.86, 0.3], ratona: null, silla: null,
};

export function ciudad(map) {
  const quejas = (ciudad.quejas = []);
  const { height, solids, objects, props, prop, pane, door, rooms, inside, soil, library, add, seeded, points, calcos, humos } = map,
    rnd = seeded(70317),
    lib = colocador(map, { calzada: () => 99, agua: () => -1e9 }),
    pick = (l) => l[floor(rnd() * l.length)];
  const both = (f) => (f(1), f(-1));

  // ---------- Edificios ----------
  // (x, z): centro; q: cuartos de vuelta (0 mira a +z, 1 a +x, 2 a -z, 3 a -x); w, d: frente y fondo, vistos de frente.
  function edificio(x, z, q, w, d, o = {}) {
    const n = o.pisos ?? 1,
      H = o.alto ?? 3.15,
      SL = 0.22,
      T = 0.28,
      hw = w / 2,
      hd = d / 2,
      F = G + 0.32,
      sw = q % 2 === 1,
      parts = [],
      list = [],
      subidas = [],
      MURO = o.muro ?? 0xd9cdb6,
      MAT = o.mat ?? 1,
      DENTRO = o.dentro ?? 0xd8d6cb,
      MARCO = o.marco ?? 0x5b4632,
      PUERTA = o.puerta ?? 0x5a4a38,
      X = (a, b) => x + [a, b, -a, -b][q],
      Z = (a, b) => z + [b, -a, -b, a][q],
      YAW = q * TURN,
      top = F + n * H;
    const put = (m, a, y, b, pw, ph, pd, c, solid, extra) => {
      if (pw < 0.02 || ph < 0.004 || pd < 0.02) return null;
      const p = { x: X(a, b), y, z: Z(a, b), w: sw ? pd : pw, h: ph, d: sw ? pw : pd };
      if (m !== null) parts.push({ ...p, m, c, ...extra });
      if (solid) solids.push({ ...p, kind: solid, house: list }), list.push(solids.at(-1)), ocupa(p, a, b, pw, pd, solid);
      return p;
    };
    // Pieza inclinada arriba (o abajo, con dn): un tramo de pared rota. ua..ub a lo largo de la pared.
    const cuna = (along, at, ua, ub, t, y0, ha, hb, m, c, dn, rev) => {
      const mid = (ua + ub) / 2,
        half = (ha + hb) / 2,
        [a, b] = along ? [mid, at] : [at, mid],
        A = along ? [X(ua, at), Z(ua, at)] : [X(at, ua), Z(at, ua)],
        B = along ? [X(ub, at), Z(ub, at)] : [X(at, ub), Z(at, ub)];
      parts.push({ m: 'cuna', mm: m, c, A, B, t, y0, ha, hb, dn: !!dn, ...(rev && { rev, I: along ? [X(ua, at - rev[1]), Z(ua, at - rev[1])] : [X(at - rev[1], ua), Z(at - rev[1], ua)] }) });
      const [y, h] = dn ? [half, y0 - half] : [y0, half - y0];
      if (h > 0.05) {
        const p = { x: X(a, b), z: Z(a, b), y, h, w: (along ? !sw : sw) ? ub - ua + 0.01 : t, d: (along ? !sw : sw) ? t : ub - ua + 0.01, kind: 'housewall', house: list };
        solids.push(p), list.push(p);
      }
    };
    // Los muebles se anotan mientras se levanta la casa y se acomodan al final, cuando ya se sabe dónde quedó cada pared,
    // puerta, ventana y escalera (acomodar.js).
    const cosas = [],
      planta_ = Array.from({ length: n + 1 }, () => ({ muros: [], paso: [], ventana: [], fijo: [], hueco: [], borde: [-hw + T, hw - T, -hd + T, hd - T] })),
      mueble = (k, a, b, giro = 0, { y = F, s = 1, c, cuerpo } = {}) => void cosas.push({ k, a, b, giro, y0: y, s, c, cuerpo });
    const ocupa = (p, a, b, pw, pd, solid) => {
      if (!['housecover', 'housewall', 'piedra', 'metalbox'].includes(solid)) return;
      const k = floor((p.y - F + 0.35) / H);
      if (planta_[k] && p.y - piso(k) < 1.6 && p.y + p.h - piso(k) > 0.15) planta_[k].fijo.push([a - pw / 2, a + pw / 2, b - pd / 2, b + pd / 2]);
    };
    const amueblar = () => {
      for (let k = 0; k < n; k++) {
        const aca = cosas.filter((t) => floor((t.y0 - F + 0.35) / H) === k);
        for (const t of aca) t.y = t.y0 - piso(k);
        for (const t of acomodar(planta_[k], aca, quejas)) pon(t.k, t.a, t.b, t.giro, { y: t.y0, s: t.s, c: t.c, cuerpo: t.cuerpo });
        // Un inodoro no queda a la vista en medio de un cuarto: dos tabiques bajos lo separan.
        for (const m of mamparas(planta_[k])) put(1, (m[0] + m[1]) / 2, piso(k), (m[2] + m[3]) / 2, m[1] - m[0], 1.95, m[3] - m[2], DENTRO, 'housewall');
      }
    };
    const pon = (k, a, b, giro, { y, s, c, cuerpo }) => {
      prop(k, X(a, b), y, Z(a, b), YAW + giro, s, c);
      const B = cuerpo === undefined ? CUERPO[k] : cuerpo;
      if (B) {
        const g = abs(round(giro / TURN)) % 2 === 1,
          e = typeof s === 'number' ? s : 1;
        put(null, a, y + (k === 'mesa' || k === 'mesa_larga' || k === 'escritorio' ? 0.5 : 0), b, (g ? B[2] : B[0]) * e, B[1] * e - (k === 'mesa' || k === 'mesa_larga' || k === 'escritorio' ? 0.5 : 0), (g ? B[0] : B[2]) * e, 0, 'housecover');
      }
    };
    // Dibujo pegado a una cara: tizne, impactos, letrero. nx, nz: hacia dónde mira.
    const calco = (k, a, y, b, cw, ch, nx, nz, o2 = {}) => {
      const g = nx ? (nx > 0 ? TURN : -TURN) : nz > 0 ? 0 : PI;
      calcos.push({ k, x: X(a, b), y, z: Z(a, b), w: cw, h: ch, yaw: YAW + g, ...o2 });
    };
    const piso = (k) => F + k * H;
    // Pared con vanos. huecos: { c, w, y0, y1, t } (t: 'v' ventana, 'd' puerta, 'p' paso, 's' vidriera, 'b' boquete).
    function pared(along, at, a, b, k, huecos = [], { ext = true, t = ext ? T : 0.16, tope, c, alto = H - SL, color } = {}) {
      const y = piso(k),
        fuera = sign(at) || 1,
        col = color ?? (ext ? c ?? MURO : DENTRO),
        mat = ext ? MAT : 1,
        wx = along ? [0, fuera] : [fuera, 0],
        hacia = sw ? (along ? (q === 1 ? fuera : -fuera) : q === 1 ? -fuera : fuera) : q === 0 ? fuera : -fuera,
        eje = along ? !sw : sw;
      const tira = (u, v, y0, y1) => {
        const len = v - u,
          mid = (u + v) / 2;
        if (len < 0.02 || y1 - y0 < 0.02) return;
        planta_[k]?.muros.push({ r: along ? [u, v, at - t / 2, at + t / 2] : [at - t / 2, at + t / 2, u, v], y0: y0 - y, y1: min(y1 - y, tope ? tope(mid) : 9) });
        if (tope && y1 >= y + alto - 0.01) {
          // Pared rota arriba: tramos cortos con la punta en diagonal.
          const m = max(1, round(len / 0.5));
          for (let i = 0; i < m; i++) {
            const p = u + (len * i) / m,
              r = u + (len * (i + 1)) / m,
              h0 = min(y1, y + tope(p)),
              h1 = min(y1, y + tope(r));
            if (max(h0, h1) - y0 > 0.06) cuna(along, at, p, r, t, y0, max(y0 + 0.01, h0), max(y0 + 0.01, h1), mat, col);
          }
          return;
        }
        along ? put(mat, mid, y0, at, len, y1 - y0, t, col, 'housewall') : put(mat, at, y0, mid, t, y1 - y0, len, col, 'housewall');
        if (ext) {
          const s = at - fuera * (t / 2 + 0.006),
            cinta = (c0, c1, cc) => c1 - c0 > 0.02 && (along ? put(1, mid, c0, s, len, c1 - c0, 0.02, cc) : put(1, s, c0, mid, 0.02, c1 - c0, len, cc));
          if (o.friso && y0 < y + o.friso[1]) cinta(y0, min(y1, y + o.friso[1]), o.friso[0]), cinta(max(y0, y + o.friso[1]), y1, DENTRO);
          else cinta(y0, y1, DENTRO);
        } else if (o.friso && y0 < y + 0.1)
          for (const s of [-1, 1]) along ? put(1, mid, y, at + s * (t / 2 + 0.005), len, o.friso[1], 0.012, o.friso[0]) : put(1, at + s * (t / 2 + 0.005), y, mid, 0.012, o.friso[1], len, o.friso[0]);
      };
      const lista = (u, l, yy, hh, dep, cc = MARCO, off = 0, m = 5) => (along ? put(m, u, yy, at + fuera * off, l, hh, dep, cc) : put(m, at + fuera * off, yy, u, dep, hh, l, cc));
      let u = a;
      for (const v of huecos.slice().sort((p, r) => p.c - r.c)) {
        const y0 = v.y0 ?? 0,
          y1 = v.y1 ?? alto,
          e = v.w / 2,
          Xc = along ? X(v.c, at) : X(at, v.c),
          Zc = along ? Z(v.c, at) : Z(at, v.c);
        tira(u, v.c - e, y, y + alto);
        u = v.c + e;
        {
          const libre = y0 < 0.3,
            m = libre ? 0.05 : 0,
            fondo = t / 2 + (libre ? 0.8 : 0.34),
            r = along ? [v.c - e + m, v.c + e - m, at - fondo, at + fondo] : [at - fondo, at + fondo, v.c - e + m, v.c + e - m];
          libre ? planta_[k]?.paso.push(r) : planta_[k]?.ventana.push({ r, y0 });
        }
        if (v.t === 'b') {
          // Boquete: el borde de abajo se come hacia el medio y el de arriba cuelga en los costados.
          const m = max(4, round(v.w / 0.32)),
            f = rnd() * 9,
            abajo = [],
            arriba = [];
          for (let i = 0; i <= m; i++) {
            const r = abs((i / m) * 2 - 1),
              j = 0.5 + 0.5 * sin(i * 2.4 + f) * cos(i * 1.1 - f);
            abajo.push(y + y0 + (r > 0.72 ? (r - 0.72) * 4.2 : 0) + j * 0.24 * (y0 ? 1 : r));
            arriba.push(y + y1 - r ** 3 * 1.05 - j * 0.32);
          }
          for (let i = 0; i < m; i++) {
            const p = v.c - e + (v.w * i) / m,
              r = v.c - e + (v.w * (i + 1)) / m;
            if (max(abajo[i], abajo[i + 1]) - y > 0.07) cuna(along, at, p, r, t, y, max(y + 0.01, abajo[i]), max(y + 0.01, abajo[i + 1]), mat, col, false, ext && [o.friso ? o.friso[0] : DENTRO, fuera]);
            if (y + alto - min(arriba[i], arriba[i + 1]) > 0.05) cuna(along, at, p, r, t, y + alto, arriba[i], arriba[i + 1], mat, col, true, ext && [DENTRO, fuera]);
          }
          const s = along ? [v.c, at] : [at, v.c];
          if (ext) for (const g of [-1, 1]) calco('aro', s[0] + wx[0] * g * (t / 2 + 0.03), y + (y0 + y1) / 2 + 0.1, s[1] + wx[1] * g * (t / 2 + 0.03), v.w * 1.75, (y1 - y0) * 1.45, wx[0] * g, wx[1] * g);
          for (const g of [-1, 1]) if (!y0) prop('escombros', X(s[0] + wx[0] * g * 0.85 + wx[1] * g * 0.3, s[1] + wx[1] * g * 0.85 + wx[0] * g * 0.3), y - (g * 1 > 0 && ext && !k ? 0.16 : 0), Z(s[0] + wx[0] * g * 0.85 + wx[1] * g * 0.3, s[1] + wx[1] * g * 0.85 + wx[0] * g * 0.3), rnd() * 6, 0.72 + rnd() * 0.3, 0xb09a86);
          if (v.w > 1.6) prop('hierros', Xc, y + y1 - 0.1, Zc, YAW + (along ? 0 : TURN) + PI * (rnd() < 0.5), 1);
          continue;
        }
        if (y0 > 0) tira(v.c - e, v.c + e, y, y + y0);
        if (!tope || y + tope(v.c) > y + y1 + 0.1) tira(v.c - e, v.c + e, y + y1, y + alto);
        if (v.t === 'p') {
          for (const s of [-1, 1]) lista(v.c + s * (e - 0.03), 0.07, y, y1, t + 0.05);
          lista(v.c, v.w, y + y1 - 0.06, 0.07, t + 0.05);
          continue;
        }
        if (v.t === 's') {
          // Vidriera: marco de chapa, zócalo y cortina metálica a medio bajar en algunas.
          for (const s of [-1, 1]) lista(v.c + s * (e - 0.04), 0.09, y + y0, y1 - y0, t * 0.6, 0x3a3f41, 0, 0);
          lista(v.c, v.w, y + y0, 0.08, t * 0.7, 0x3a3f41, 0, 0), lista(v.c, v.w, y + y1 - 0.08, 0.08, t * 0.6, 0x3a3f41, 0, 0);
          if (v.w > 2.2) lista(v.c, 0.05, y + y0, y1 - y0, 0.06, 0x3a3f41, 0, 0);
          if (v.cortina) {
            const h = v.cortina * (y1 - y0);
            along ? put(13, v.c, y + y1 - h, at + fuera * 0.03, v.w - 0.12, h, 0.05, 0x9aa09c, 'metalbox') : put(13, at + fuera * 0.03, y + y1 - h, v.c, 0.05, h, v.w - 0.12, 0x9aa09c, 'metalbox');
          } else if (rnd() < 0.55) pane(Xc, y + y0 + 0.08, Zc, v.w - 0.16, y1 - y0 - 0.16, eje);
          continue;
        }
        const roto = tope && tope(v.c) < y1 + 0.1;
        if (!roto) lista(v.c, v.w + 0.22, y + y1 - 0.02, 0.13, t + 0.07, o.dintel ?? 0xbdb3a2, 0, 17);
        for (const s of [-1, 1]) lista(v.c + s * (e - 0.035), 0.07, y + y0, (roto ? max(0.3, tope(v.c) - y0) : y1 - y0) - 0.03, t * 0.55);
        if (v.t === 'd') {
          if (ext && !v.sin) door(Xc, y + 0.01, Zc, v.w - 0.1, y1 - 0.05, eje, hacia, PUERTA);
          if (ext) lista(v.c, v.w + 0.3, y - 0.05, 0.055, t + 0.3, 0xa9a498, 0.06, 17);
          continue;
        }
        // Ventana: alféizar, y según la suerte vidrio, tablas clavadas o nada con tizne del incendio.
        lista(v.c, v.w + 0.2, y + y0 - 0.06, 0.08, t + 0.16, o.dintel ?? 0xbdb3a2, 0, 17);
        if (roto) continue;
        const r = v.r ?? rnd(),
          s = along ? [v.c, at + fuera * (t / 2 + 0.03)] : [at + fuera * (t / 2 + 0.03), v.c];
        if (r < 0.42) {
          lista(v.c, 0.04, y + y0, y1 - y0, 0.05), lista(v.c, v.w, y + (y0 + y1) / 2 + 0.12, 0.04, 0.05);
          pane(Xc, y + y0 + 0.03, Zc, v.w - 0.14, y1 - y0 - 0.08, eje);
        } else if (r < 0.62) {
          for (let i = 0; i < 3; i++) {
            const yy = y + y0 + 0.24 + i * 0.36 + rnd() * 0.08,
              tl = (rnd() - 0.5) * 0.42;
            const P = (du) => (along ? [X(v.c + du, s[1]), Z(v.c + du, s[1])] : [X(s[0], v.c + du), Z(s[0], v.c + du)]);
            parts.push({ m: 'tabla', c: [0x9a7a55, 0x86694a, 0xa88a63][i], A: P(-e - 0.12), B: P(e + 0.12), ya: yy - tl / 2, yb: yy + tl / 2, h: 0.17, t: 0.035 });
          }
        } else {
          if (rnd() < 0.7) calco('tizne', s[0], y + y1 + 0.55, s[1], v.w * 1.7, 2.1, wx[0], wx[1], { a: 0.75 + rnd() * 0.25 });
          if (rnd() < 0.5) lista(v.c - 0.2 * v.w, 0.04, y + y0, (y1 - y0) * 0.6, 0.05, 0x2a231d);
        }
        if (o.postigos && rnd() < 0.8)
          for (const g of [-1, 1]) {
            if (rnd() < 0.2) continue;
            lista(v.c + g * (v.w * 0.75 + 0.04), v.w / 2, y + y0, y1 - y0, 0.04, o.postigos, t / 2 + 0.03);
            for (let i = 0; i < 5; i++) lista(v.c + g * (v.w * 0.75 + 0.04), v.w / 2 - 0.1, y + y0 + 0.1 + (i * (y1 - y0 - 0.2)) / 5, 0.08, 0.03, o.postigos, t / 2 + 0.055);
          }
        if (rnd() < 0.38) calco('impactos', s[0] + wx[1] * (rnd() - 0.5) * 2.4, y + 0.6 + rnd() * 1.7, s[1] + wx[0] * (rnd() - 0.5) * 2.4, 1.5, 1.5, wx[0], wx[1]);
      }
      tira(u, b, y, y + alto);
    }
    // Rectángulo con huecos, en tramos.
    function recorte(x0, x1, z0, z1, huecos) {
      const zs = [...new Set([z0, z1, ...huecos.flatMap((h) => [h[2], h[3]])])].filter((v) => v >= z0 && v <= z1).sort((a, b) => a - b),
        out = [];
      for (let i = 0; i + 1 < zs.length; i++) {
        const [a, b] = [zs[i], zs[i + 1]];
        if (b - a < 0.01) continue;
        let u = x0;
        for (const h of huecos.filter((h) => h[2] < b - 0.005 && h[3] > a + 0.005).sort((p, r) => p[0] - r[0])) {
          if (h[0] > u + 0.01) out.push([u, min(x1, h[0]), a, b]);
          u = max(u, h[1]);
        }
        if (u < x1 - 0.01) out.push([u, x1, a, b]);
      }
      return out;
    }
    const PISO = o.piso ?? [5, 0xa67c54];
    const pisoDe = (k) => (Array.isArray(PISO[0]) ? PISO[min(k, PISO.length - 1)] : PISO);
    // Losa que cierra el piso k por arriba (k = n - 1: la del techo).
    function losa(k, huecos = [], techo = k === n - 1) {
      const y = piso(k) + H - SL;
      if (!techo) for (const h of huecos) planta_[k + 1]?.fijo.push(h.slice(0, 4)), planta_[k + 1]?.hueco.push(h.slice(0, 4));
      for (const [a, b, c, e] of recorte(-hw, hw, -hd, hd, huecos)) {
        put(17, (a + b) / 2, y, (c + e) / 2, b - a, SL, e - c, techo ? 0x9b968c : 0xc9c4b8, 'slab');
        // Cielorraso claro.
        put(1, (a + b) / 2, y - 0.012, (c + e) / 2, b - a - 0.02, 0.012, e - c - 0.02, 0xf0eee6);
        if (!techo) {
          const [m, cc] = pisoDe(k + 1),
            [a1, b1, c1, e1] = [max(a, -hw + T), min(b, hw - T), max(c, -hd + T), min(e, hd - T)];
          put(m, (a1 + b1) / 2, y + SL, (c1 + e1) / 2, b1 - a1, 0.012, e1 - c1, cc);
        }
      }
      // Cornisa de afuera, que marca cada piso.
      if (o.cornisa !== 0 && !techo) marco(y - 0.02, 0.2, 0.07, o.dintel ?? 0xbdb3a2);
      // Boca de un impacto: hierros doblados y cascotes abajo.
      for (const h of huecos.filter((h) => h[4])) {
        const [cx, cz] = [(h[0] + h[1]) / 2, (h[2] + h[3]) / 2];
        for (const [a, b, g] of [[h[0], cz, 0], [h[1], cz, PI], [cx, h[2], -TURN], [cx, h[3], TURN]]) prop('hierros', X(a, b), y + 0.1, Z(a, b), YAW + g + TURN, 1);
        mueble('escombros', cx, cz, rnd() * 6, { y: piso(k), s: 1.15, c: 0xb3a99a }), put(null, cx, piso(k), cz, 1.5, 0.3, 1.2, 0, 'housefloor');
        mueble('viga', cx + 0.4, cz - 0.3, rnd() * 3, { y: piso(k) + 0.1 });
      }
    }
    // Banda saliente alrededor.
    function marco(y, h, s, c, m = 17) {
      for (const g of [-1, 1]) put(m, 0, y, g * (hd + s / 2), w + 2 * s, h, s, c), put(m, g * (hw + s / 2), y, 0, s, h, d, c);
    }
    // Escalera recta que sube del piso k: arranca en (a, z0) y va hacia dir. pared: de qué lado tiene la pared (-1, 1 o 0).
    // Devuelve el hueco que hay que dejar en la losa.
    const RUN = 0.29,
      N = max(11, ceil(H / 0.3)), // cada escalón, menos de lo que se sube caminando
      LARGO = RUN * N;
    function escalera(k, a, z0, dir, lado = 0, ew = 1.1, sigue = false) {
      const y = piso(k),
        r = H / N,
        c = o.escalon ?? 0xb7b1a5,
        m = o.escalonM ?? 17;
      for (let i = 0; i < N - 1; i++) put(m, a, k || i > 1 ? y + (i + 1) * r - 0.32 : y, z0 + dir * (i + 0.5) * RUN, ew, k || i > 1 ? 0.32 : (i + 1) * r, RUN + 0.004, c, 'housefloor');
      put(m, a, y + H - 0.3, z0 + dir * (N - 0.5) * RUN, ew, 0.3, RUN + 0.004, c, 'housefloor');
      subidas.push({ x: X(a, z0 - dir * 0.42), z: Z(a, z0 - dir * 0.42), y, dx: X(a, z0 + dir) - X(a, z0), dz: Z(a, z0 + dir) - Z(a, z0), sube: H });
      const z1 = z0 + dir * LARGO,
        h0 = z0 + dir * 0.06, // largo como para bajar parado: el que baja se apoya en el escalón de atrás
        hueco = [a - ew / 2, a + ew / 2, min(h0, z1 - dir * RUN), max(h0, z1 - dir * RUN)],
        Y = y + H,
        L = hueco[3] - hueco[2],
        mid = (hueco[2] + hueco[3]) / 2;
      // Al pie y al llegar arriba, lugar para pasar.
      planta_[k].fijo.push([a - ew / 2, a + ew / 2, min(z0, z1), max(z0, z1)]);
      planta_[k].paso.push([a - ew / 2, a + ew / 2, min(z0, z0 - dir * 0.95), max(z0, z0 - dir * 0.95)]);
      planta_[k + 1]?.paso.push([a - ew / 2, a + ew / 2, min(z1, z1 + dir * 0.95), max(z1, z1 + dir * 0.95)]);
      for (const s of [-1, 1]) if (s !== lado) baranda(a + s * (ew / 2 + 0.04), Y, mid, 0.07, L);
      if (!sigue) baranda(a, Y, h0 - dir * 0.04, ew, 0.07); // si arriba arranca otro tramo, queda abierto
      return hueco;
    }
    const baranda = (a, y, b, pw, pd, c = 0x3c3f40) => put('baranda', a, y, b, pw, 0.98, pd, c, 'housecover');
    const ambiente = (k, a0, a1, b0, b1) => {
      const [p, r] = [[X(a0, b0), Z(a0, b0)], [X(a1, b1), Z(a1, b1)]];
      rooms.push({ x0: min(p[0], r[0]), x1: max(p[0], r[0]), z0: min(p[1], r[1]), z1: max(p[1], r[1]), y0: piso(k), y1: piso(k) + H - SL });
    };
    const luz = (a, b, k = 0) => prop(o.luz ?? 'tubo', X(a, b), piso(k) + H - SL, Z(a, b), YAW, 1);
    // Techo a dos aguas de tejas (solo con el frente a +z o -z) o losa con pretil y lo que hay arriba.
    function techo(tipo = 'losa') {
      if (tipo === 'tejas') return; // lo dibuja world.js con el cuerpo de abajo
      const PH = 0.85,
        tope = o.pretil;
      for (const g of [-1, 1]) pared(true, g * (hd - 0.11), -hw, hw, n, [], { t: 0.22, alto: PH, tope, ext: false, color: MURO }), pared(false, g * (hw - 0.11), -hd + 0.22, hd - 0.22, n, [], { t: 0.22, alto: PH, tope, ext: false, color: MURO });
      if (!tope) marco(top + PH - 0.07, 0.12, 0.08, o.dintel ?? 0xbdb3a2);
    }
    // Frente y fondo de un piso con lo que se pase; los costados, con ventanas si se piden.
    const cara = (k, { f = [], a = [], i = [], r = [], ...o2 } = {}) => {
      pared(true, hd - T / 2, -hw, hw, k, f, o2.f1 ?? o2), pared(true, -hd + T / 2, -hw, hw, k, a, o2.a1 ?? o2);
      pared(false, -hw + T / 2, -hd + T, hd - T, k, i, o2.i1 ?? o2), pared(false, hw - T / 2, -hd + T, hd - T, k, r, o2.r1 ?? o2);
    };
    // Puesto de tiro: cajón de munición, bolsas y vainas servidas debajo de una ventana.
    const puesto = (k, a, b, giro) => {
      const y = piso(k),
        [dx, dz] = [sin(giro), cos(giro)];
      prop('bolsas', X(a + dx * 0.1, b + dz * 0.1), y, Z(a + dx * 0.1, b + dz * 0.1), YAW + giro, 0.9);
      put(null, a + dx * 0.1, y, b + dz * 0.1, 0.9, 0.55, 0.7, 0, 'housecover');
      prop('casquillos', X(a - dx * 0.75, b - dz * 0.75), y + 0.015, Z(a - dx * 0.75, b - dz * 0.75), rnd() * 6);
      planta_[k].fijo.push([a - dz * 0.95 - 0.33, a - dz * 0.95 + 0.33, b + dx * 0.95 - 0.33, b + dx * 0.95 + 0.33]);
      prop('cajon', X(a - dz * 0.95, b + dx * 0.95), y, Z(a - dz * 0.95, b + dx * 0.95), YAW + giro + 0.3, [0.6, 0.38, 0.4]);
    };
    const suelto = (k, a, b, piso_ = 0, s = 1) => prop(k, X(a, b), piso(piso_) + 0.014, Z(a, b), rnd() * 6.28, s);
    const letrero = (k, y, lw, a = 0, c = 0x2c3336) => {
      put(0, a, y, hd + 0.06, lw + 0.16, lw / 5.4 + 0.12, 0.12, c);
      calco(k, a, y + lw / 10.8 + 0.06, hd + 0.128, lw, lw / 5.4, 0, 1);
    };
    const toldo = (a, y, tw, c, prof = 1.35) => parts.push({ m: 'toldo', c, A: [X(a - tw / 2, hd), Z(a - tw / 2, hd)], B: [X(a + tw / 2, hd), Z(a + tw / 2, hd)], C: [X(a + tw / 2, hd + prof), Z(a + tw / 2, hd + prof)], D: [X(a - tw / 2, hd + prof), Z(a - tw / 2, hd + prof)], y, baja: 0.55 });
    const afuera = (k, a, b, giro, o2 = {}) => lib(k, X(a, b), Z(a, b), YAW + giro, { free: true, y: G + VEREDA, ...o2 });
    const adentro = (k, a, b, giro, kk = 0, o2 = {}) => {
      const de = solids.length,
        r = lib(k, X(a, b), Z(a, b), YAW + giro, { free: true, y: piso(kk), ...o2 });
      for (const s of solids.slice(de)) {
        const [dx, dz] = [s.x - x, s.z - z],
          [pa, pb] = [[dx, -dz, -dx, dz][q], [dz, dx, -dz, -dx][q]],
          [pw, pd] = sw ? [s.d, s.w] : [s.w, s.d];
        planta_[kk]?.fijo.push([pa - pw / 2, pa + pw / 2, pb - pd / 2, pb + pd / 2]);
      }
      return r;
    };

    // Zócalo y piso de abajo.
    put(3, 0, G - 0.3, 0, w + 0.08, F - G + 0.3, d + 0.08, 0xa9a498);
    put(null, 0, G - 0.3, 0, w, F - G + 0.3, d, 0, 'housefloor');
    const e = { w, d, hw, hd, H, T, n, F, top, X, Z, put, pared, cara, losa, marco, escalera, baranda, ambiente, luz, techo, mueble, calco, puesto, suelto, letrero, toldo, afuera, adentro, piso, parts, LARGO };
    {
      const [m, c] = pisoDe(0);
      put(m, 0, F, 0, w - 2 * T, 0.012, d - 2 * T, c);
    }
    o.plano(e);
    amueblar();
    // Umbrales: dos escalones donde la puerta da al terreno pelado.
    for (const dd of doors_(e)) if (pavimento(dd[0], dd[1]) > 0.1) put(17, dd[2], G - 0.2, dd[3], dd[4], 0.36, dd[5], 0xa9a498, 'housefloor');
    inside.push({ x, z, w: sw ? d : w, d: sw ? w : d });
    const O = { x, z, w: sw ? d : w, d: sw ? w : d, y: F, h: n * H, base: G, parts, subidas, phase: 0.5 };
    if (o.tejas) {
      put(null, 0, top - SL, 0, w, SL, d, 0, 'houseroof');
      objects.push({ kind: 'villa', ...O, baseY: G - 0.2, floorTop: F, floors: n, variant: o.tejas === 2 ? 1 : 0, plaster: MURO });
    } else objects.push({ kind: 'adobe', variant: o.ruina ? 0 : 1, ...O });
    return e;

    function doors_() {
      const out = [];
      for (const dr of map.doors) {
        if (abs(dr.y - F) > 0.3) continue;
        const dx = dr.x - x, dz = dr.z - z;
        // De vuelta a las coordenadas de la casa.
        const a = [dx, -dz, -dx, dz][q],
          b = [dz, dx, -dz, -dx][q];
        if (abs(a) > hw + 0.2 || abs(b) > hd + 0.2) continue;
        const front = abs(abs(b) - hd + T / 2) < 0.05,
          s = sign(front ? b : a),
          pa = front ? a : a + s * 0.55,
          pb = front ? b + s * 0.55 : b;
        out.push([X(pa, pb), Z(pa, pb), pa, pb, front ? 1.8 : 0.5, front ? 0.5 : 1.8]);
      }
      return out;
    }
  }

  // Vanos. Las medidas son metros desde el piso.
  const V = (c, w = 1.2, y0 = 0.95, y1 = 2.2, r) => ({ c, w, y0, y1, t: 'v', r }),
    D = (c, w = 1.45, sin_) => ({ c, w, y0: 0, y1: 2.25, t: 'd', sin: sin_ }),
    P = (c, w = 1.25) => ({ c, w, y0: 0, y1: 2.2, t: 'p' }),
    S = (c, w = 2.6, cortina = 0, y0 = 0.5) => ({ c, w, y0, y1: 2.5, t: 's', cortina }),
    B = (c, w = 2.4, y0 = 0, y1) => ({ c, w, y0, y1: y1 ?? 2.6, t: 'b' }),
    fila = (l, ...o) => l.map((c) => V(c, ...o));

  const PLANOS = planos({ V, D, P, S, B, fila, rnd, pick, both, lib });
  const casa = (k, x, z, q, w, d, o) => edificio(x, z, q, w, d, { ...PLANOS[k][0], ...o, plano: PLANOS[k][1] });

  // ---------- Manzanas ----------
  // Centro, contra la plaza.
  casa('municipalidad', 0, 30.4, 2, 20, 14.4);
  casa('bar', -21.8, 29.6, 2, 13.6, 12.8);
  casa('farmacia', 21.8, 29.6, 2, 13.6, 12.8);
  casa('iglesia', 0, -31.4, 0, 12.4, 18);
  casa('cine', -21, -31.2, 0, 15.6, 17.6);
  casa('panaderia', 20.6, -29.4, 0, 14, 13);
  // Oeste (A: la estación de servicio) y este (C: el mercado).
  casa('minimercado', -55, 32.6, 2, 18, 8.8);
  casa('galeria', 55, -32.6, 0, 18, 8.8);
  casa('departamentos', -60.6, -14.6, 0, 15, 13.4);
  casa('clinica', 60.6, 14.6, 2, 15, 13.4);
  casa('ferreteria', -47.4, -14.2, 0, 10.4, 12.6);
  casa('comisaria', 47.4, 14.2, 2, 10.4, 12.6);
  casa('casaVieja', -60.6, -35.2, 2, 13, 9.4);
  casa('casaMusico', 60.6, 35.2, 0, 13, 9.4);
  casa('casaChica', -47, -35.4, 2, 9.8, 9);
  casa('casaTaller', 47, 35.4, 0, 9.8, 9);
  // Atrás, junto a cada base.
  casa('deposito', -92, 17.6, 2, 21, 15);
  casa('bomberos', 92, -17.6, 0, 21, 15);
  casa('escuela', -92, -18.2, 0, 23, 16);
  casa('correo', 92, 18.2, 2, 23, 16);
  // Las dos calles de afuera.
  casa('taller', -54, 57.8, 2, 15, 11.6);
  casa('carniceria', 54, -57.8, 0, 15, 11.6);
  casa('lavadero', -20, 57.4, 2, 12, 10.8);
  casa('gimnasio', 20, -57.4, 0, 12, 10.8);
  casa('ruinaAlta', 17, 57.8, 2, 14, 11.6);
  casa('ruinaBaja', -17, -57.8, 0, 14, 11.6);
  casa('biblioteca', 55, 57.8, 2, 15, 11.6);
  casa('cuartel', -55, -57.8, 0, 15, 11.6);
  casa('casaVieja', 92, 57.4, 2, 13, 9.4, { muro: 0xd4cab9, tejas: 2 });
  casa('casaChica', -92, -57.4, 0, 11, 9.4, { muro: 0xc7cbc4 });
  casa('casaMusico', -91, 57.4, 2, 13, 9.4, { muro: 0xd7c8b7 });
  casa('casaTaller', 91, -57.4, 0, 11, 9.4, { muro: 0xcec6bb });

  exteriores({ ...map, lib, both, rnd, pick, calcos, humos });
}

// ---------- Veredas, calles, plaza y rastros de combate ----------
function exteriores({ height, solids, objects, props, prop, inside, soil, add, points, lib, both, rnd, pick, calcos, humos }) {
  const S = G + VEREDA;
  const kit = (x, z, w, d, parts, h = 1) => objects.push({ kind: 'adobe', name: 'calle', x, z, w, d, y: G, h, base: G - 0.2, parts, variant: 9, phase: 0.5 });
  // Cordón y vereda de cada manzana: cuatro tiras de baldosas alrededor del terreno.
  const xs = [[-128, -77.4], [-70.6, -39.4], [-32.6, 32.6], [39.4, 70.6], [77.4, 128]],
    zs = [[-88, -49.4], [-42.6, -4.6], [4.6, 42.6], [49.4, 88]];
  const tira = (x0, x1, z0, z1, m = 17, c = 0xb4afa4, alto = VEREDA) => {
    const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: G - 0.25, h: 0.25 + alto };
    solids.push({ ...o, kind: 'housefloor' });
    kit(o.x, o.z, o.w, o.d, [{ ...o, m, c }], alto);
  };
  const cordon = (x0, x1, z0, z1) => {
    const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: G - 0.2, h: 0.2 + VEREDA + 0.015 };
    kit(o.x, o.z, o.w, o.d, [{ ...o, m: 17, c: 0x8f8b82 }], 0.2);
  };
  for (const [i, [x0, x1]] of xs.entries())
    for (const [j, [z0, z1]] of zs.entries()) {
      const centro = i === 2 && (j === 1 || j === 2),
        a = j === 1 || j === 2 ? 2.6 : 2,
        n = j === 2 ? 2.6 : 2,
        s = j === 1 ? 2.6 : 2;
      if (centro) {
        // Las del centro se abren a la plaza, que está a la misma altura.
        const [p0, p1] = j === 1 ? [z0, -PLAZA.z - 3.9] : [PLAZA.z + 3.9, z1];
        tira(x0, x0 + 2, z0, z1), tira(x1 - 2, x1, z0, z1), j === 1 ? tira(x0 + 2, x1 - 2, z0, z0 + 2) : tira(x0 + 2, x1 - 2, z1 - 2, z1);
        cordon(x0 - 0.1, x0 + 0.02, z0, z1), cordon(x1 - 0.02, x1 + 0.1, z0, z1);
        void p0, void p1;
        continue;
      }
      tira(x0, x1, z0, z0 + n), tira(x0, x1, z1 - s, z1), tira(x0, x0 + 2, z0 + n, z1 - s), tira(x1 - 2, x1, z0 + n, z1 - s);
      cordon(x0 - 0.1, x1 + 0.1, z0 - 0.1, z0 + 0.02), cordon(x0 - 0.1, x1 + 0.1, z1 - 0.02, z1 + 0.1), cordon(x0 - 0.1, x0 + 0.02, z0, z1), cordon(x1 - 0.02, x1 + 0.1, z0, z1);
      void a;
    }
  // La plaza: adoquines entre los dos frentes, con cuatro canteros de pasto.
  tira(-30.6, 30.6, -20.9, 20.9, 18, 0xb7aea0);
  inside.push({ x: 0, z: 0, w: 66, d: 43 });
  const cantero = (x, z, w, d) => {
    for (const s of [-1, 1]) for (const [a, b, c, e] of [[0, (s * d) / 2, w + 0.3, 0.3], [(s * w) / 2, 0, 0.3, d - 0.3]]) {
      const o = { x: x + a, z: z + b, w: c, d: e, y: S - 0.05, h: 0.4 };
      solids.push({ ...o, kind: 'housefloor' }), kit(o.x, o.z, c, e, [{ ...o, m: 3, c: 0xa7a194 }], 0.4);
    }
    const o = { x, z, w: w - 0.3, d: d - 0.3, y: S - 0.05, h: 0.28 };
    solids.push({ ...o, kind: 'housefloor' }), kit(x, z, w, d, [{ ...o, m: 23, c: 0x8d8a5e }], 0.3);
  };
  both((f) => {
    cantero(-15 * f, 12.4 * f, 9, 5), cantero(15 * f, 12.4 * f, 9, 5);
  });
  // Rocas sueltas de monumento, bancos y faroles.
  const L = (k, x, z, g = 0, o = {}) => lib(k, x, z, g, { free: true, ...(pavimento(x, z) < 0.05 && calzada(x, z) > 0 ? { y: S } : { y: G }), ...o });
  const M = (f) => (k, x, z, g = 0, o) => L(k, x * f, z * f, g + (f < 0 ? PI : 0), o);
  L('monumento', 0, 0, 0);
  // Cuerpos de los restos grandes que comparten los otros mapas.
  const resto = (k, x, z, q) => {
    const y = height(x, z);
    props.push({ k, x, y, z, yaw: q * TURN, s: 1 });
    for (const [bx, by, bz, bw, bh, bd, kind] of BODY[k] || []) solids.push({ x: x + [bx, bz, -bx, -bz][q], z: z + [bz, -bx, -bz, bx][q], y: y + by - (by > 0.2 ? 0 : 0.05), w: q % 2 ? bd : bw, h: bh, d: q % 2 ? bw : bd, kind });
  };
  const crater = (x, z, k = 1) => {
    props.push({ k: 'crater', x, y: height(x, z) + 0.01, z, yaw: rnd() * 6.28, s: k });
    inside.push({ x, z, w: 3 * k, d: 3 * k });
    soil.push({ x, z, w: 6.4 * k, d: 6.4 * k, round: true, tone: 'burnt' });
    calcos.push({ k: 'estallido', x, y: height(x, z) + 0.035, z, w: 7.4 * k, h: 7.4 * k, yaw: rnd() * 6.28, piso: true });
  };
  const suelo = (k, x, z, w, h = w, yaw = rnd() * 6.28, y = pavimento(x, z) < 0.05 && calzada(x, z) > 0 ? S + 0.015 : G + 0.03) => calcos.push({ k, x, y, z, w, h, yaw, piso: true });
  // Montón de escombros por el que se puede trepar: escalones de medio metro con la forma del montón que se dibuja.
  const monton = (x, z, w, d, h, giro = 0, y = G) => {
    const f = (a, b) => {
      const u = a / (w / 2), v = b / (d / 2),
        r = hypot(u, v);
      return r >= 1 ? 0 : h * (1 - r * r) ** 0.8 * (0.86 + 0.14 * sin(a * 3.1 + x) * cos(b * 2.7 - z));
    };
    const nx = ceil(w / 0.55), nz = ceil(d / 0.55);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = ((i + 0.5) / nx - 0.5) * w, b = ((j + 0.5) / nz - 0.5) * d, t = f(a, b);
        if (t > 0.07) solids.push({ x: x + a, z: z + b, y: y - 0.1, w: w / nx + 0.01, d: d / nz + 0.01, h: t + 0.1, kind: 'piedra', firm: true });
      }
    const g = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) g.push(f((i / nx - 0.5) * w, (j / nz - 0.5) * d));
    objects.push({ kind: 'adobe', name: 'monton', x, z, w, d, y, h, base: y - 0.4, parts: [{ m: 'monton', x, y, z, w, d, nx, nz, g }], variant: 9, phase: 0.5 });
    inside.push({ x, z, w, d });
    for (let i = 0; i < round(w * d * 0.35); i++) {
      const a = rnd() * 6.28, r = 0.35 + rnd() * 0.72, X = (cos(a) * r * w) / 2, Z = (sin(a) * r * d) / 2;
      prop(rnd() < 0.55 ? 'escombros' : 'ladrillos', x + X, y + max(0, f(X, Z) - 0.08), z + Z, rnd() * 6.28, 0.5 + rnd() * 0.5, 0xb09a86);
    }
    for (let i = 0; i < 2; i++) prop('viga', x + (rnd() - 0.5) * w * 0.4, y + h * 0.72, z + (rnd() - 0.5) * d * 0.4, giro + rnd() * 3, 0.9);
    prop('hierros', x, y + h * 0.9, z, rnd() * 6, 1.1);
  };
  const barr = (x, z, n, along, k = 'bags', h = 1.12) => add(k, x, z, along ? n : 0.66, along ? 0.66 : n, h);

  both((f) => {
    const l = M(f),
      at = (a) => a * f;
    // Plaza: bolsas alrededor del monumento y en las bocas, bancos, faroles y árboles quemados.
    l('bolsas_curva', -5.4, 4.6, 0.75), l('bolsas_curva', 5.8, 4.4, -0.8), l('bolsas_recto', -9.5, -1.5, TURN), l('bolsas_recto', -9.5, 1.1, TURN);
    l('banco_plaza', -15, 8.6, 0), l('banco_plaza', 15, 8.6, 0.12), l('banco_plaza', -9.6, 14, TURN), l('farol_plaza', -9.6, 9, 0), l('farol_plaza', 9.6, 9, 0), l('farol_plaza', -21, 9, 0), l('farol_plaza', 21, 9, 0);
    l('erizo', -24.5, -3), l('erizo', -24.8, 2.4, 0.7), l('concertina', -26, 6.4, TURN), l('concertina', -26, 9.6, TURN), l('cesto', -20.6, 15.5), l('barrera_hormigon', -27.4, -8.6, 0.1), l('barrera_hormigon', -27.4, -12, -0.08);
    l('kiosco', 23.5, -13.5, -TURN), l('caja_us', 11.5, 3.2, 0.3), l('caja_ru', 13, 4.6, 1.2);
    add('tree', at(-16.5), at(12.6), 0.5, 0.5, 8.6, 0, 0), add('tree', at(16), at(12.2), 0.5, 0.5, 7.8, 2, 0);
    crater(at(-8), at(-11), 1.05), crater(at(19), at(4.4), 0.8);
    // Avenida: colectivo cruzado, tanque quemado, autos y barricadas. Nadie ve de base a base.
    l('colectivo_quemado', -34.6, 0.4, 0.34), resto('tanque_quemado', at(-60.5), at(-1.2), f > 0 ? 1 : 3), crater(at(-54), at(1.8), 1.1);
    l('camioneta_quemada', -46.4, 3.2, TURN + 0.16), l('sedan_quemado', -82.6, -2.9, TURN - 0.1), l('bolsas_recto', -70, 2.2, TURN), l('bolsas_recto', -70, 4.6, TURN), l('bolsas_recto', -78.4, -4.4, TURN);
    l('barrera_hormigon', -88, 2.8, 0.05), l('barrera_hormigon', -88, 6.1, -0.06), l('erizo', -84.6, 4.6), l('erizo', -66.6, -3.4, 0.4), l('concertina', -80, 5.8, 0.1);
    l('semaforo', -41, 6.2, PI), l('semaforo', -31, -6.6, 0), l('semaforo', -69, -6.2, 0);
    for (const x of [-92, -64, -46]) l('farola', x, 5.6, 0), l('farola', x + 9, -5.6, PI);
    // Salida de cada base: muro de bastiones con pasos a los dos lados.
    for (const [a, b, g] of [[-93.6, 0, TURN], [-93, 8.6, 0]]) l('hesco_recto', a, b, g);
    l('contenedor', -108.5, 6, 0), l('nido_ametralladora', -106, -5.6, -TURN), l('generador', -111, 1, 0), l('torre_luz', -110, -9, -TURN), l('antena', -109.5, 12.8), l('pallet_cajones', -104.5, 8.4, 0.2), l(f > 0 ? 'caja_us' : 'caja_ru', -105, 10.6, 0.4);
    l(f > 0 ? 'mastil_us' : 'mastil_ru', -106.5, -10.4);
    // Calle de atrás (z = 46): autos estacionados, algunos quemados, y puestos cada media cuadra.
    l('sedan', -63.5, 43.9, TURN), l('sedan_quemado', -50.2, 48.4, TURN + 0.2), l('camioneta', -23.5, 48.2, -TURN), l('sedan_quemado', -9.4, 44.4, TURN - 0.5), l('contenedor_basura', -31, 41.4, 0), l('contenedor_basura', 28.6, 41.2, 0.2), l('sedan', 26, 48.3, TURN), l('camioneta_quemada', 57.5, 44.2, -TURN + 0.2), l('sedan', 84.5, 48.2, TURN), l('sedan_quemado', -88.5, 44.2, TURN);
    l('bolsas_recto', -72.2, 48.6, TURN), l('bolsas_curva', -40.6, 45, -TURN), l('bolsas_curva', 5.6, 46.4, TURN), l('bolsas_recto', 37.6, 44, TURN), l('barrera_hormigon', 71, 47.2, 0.04), l('erizo', -78.6, 45.4), l('erizo', 14.2, 47.6), l('erizo', 43.4, 46.6, 0.8);
    crater(at(-35.6), at(47.4), 0.9), crater(at(12), at(43.6), 0.75), crater(at(65.4), at(47.6), 0.85), crater(at(-68), at(44.6), 0.7);
    // Calles cortas entre la avenida y las de atrás.
    l('sedan_quemado', -34.2, 22, 0.1), l('camioneta', -38.4, 30.6, 0), l('barrera_hormigon', -36.6, 14.4, TURN), l('bolsas_recto', -37.6, 38.6, 0), l('sedan', 34, 27.5, PI), l('bolsas_curva', 36.8, 16.4, PI), l('erizo', 35, 12), l('contenedor_basura', 39.9, 24.6, TURN);
    l('sedan_quemado', -72, 24.4, 0.06), l('bolsas_recto', -75.4, 34.6, 0), l('barrera_hormigon', -73, 13.2, TURN), l('colectivo', 75.4, 25.4, 0), l('bolsas_recto', 72.2, 13.6, 0), l('erizo', 74.6, 36.4), crater(at(-75.4), at(18), 0.8), crater(at(36.6), at(33.4), 0.8);
    for (const [x, z, g] of [[-31, 24, TURN], [-31, -27, TURN], [-69, 26, TURN], [-69, -27, TURN], [-41, 33, -TURN], [-79, -30, -TURN]]) l('farola', x - sign(g) * 1.4, z, g);
    l('cartel_pare', -40.4, 41.6, 0), l('cartel_calle', -31.4, -41.6, 0), l('buzon', -31.6, 18.6, TURN), l('parada_colectivo', -66.4, -6.1, PI), l('cesto', -64, -6.6);
    // Terrenos del fondo de las manzanas: baldíos con cascotes, reparos bajos y pasos.
    barr(at(-58), at(-25), 5, true, 'wall', 1.35), barr(at(-47.6), at(-26.4), 4, true, 'wall', 1.3), barr(at(-53.4), at(-30.4), 4, false, 'wall', 1.5), l('contenedor_basura', -65.4, -26, 0.4), l('pallet_cajones', -50.6, -23.4, 0.5);
    monton(at(-67.2), at(-24.4), 3.4, 2.6, 0.9);
    barr(at(-92), at(-31.4), 6, true, 'wall', 1.3), l('sanitario', -101.5, -30, TURN), barr(at(-84), at(30), 5, false, 'wall', 1.4), l('contenedor_abierto', -96.5, 32.5, TURN), l('batea_bidones', -88.6, 29.8, 0.2), l('caja_us', -86.8, 34.2, 0.8);
    monton(at(-80.4), at(27.4), 2.6, 3.4, 0.8);
    // Contra el límite: cada calle termina en un corte de escombros o un colectivo volcado.
    l('colectivo_quemado', -36, 74.5, TURN - 0.14), l('colectivo_quemado', 35.4, 74.8, TURN + 0.1), l('hesco_recto', -74, 71.5, 0), l('hesco_recto', -77.4, 71.5, 0), l('hesco_recto', -70.7, 71.5, 0), l('hesco_recto', 74, 71.5, 0), l('hesco_recto', 77.4, 71.5, 0), l('hesco_recto', 70.7, 71.5, 0);
    for (const z of [46, -46]) l('hesco_recto', -113.5, z, TURN), l('hesco_recto', -113.5, z + 3.3, TURN), l('hesco_recto', -113.5, z - 3.3, TURN), l('concertina', -111.6, z + 1.6, TURN), l('concertina', -111.6, z - 1.6, TURN);
    // Rastros en el piso.
    for (const [x, z, r] of [[-29, -3, 4], [-52, -2.4, 3.4], [-78, 1, 4], [-44, 46.4, 3.6], [20, 45.4, 3.8], [-35.6, 27, 3.4], [36.6, 21, 3.2]]) suelo('mancha', at(x), at(z), r);
    for (const [x, z] of [[-30.4, 8], [-12, -18.6], [12.4, 18.8], [-42.4, -6.4], [-62, 41.8], [26, 41.6], [-30, -40.6]]) prop('ladrillos', at(x), S, at(z), rnd() * 6, 0.8 + rnd() * 0.4, 0xa8674a);
    for (const [x, z] of [[-8.6, 0.4], [-69.2, 3.4], [-41.4, 44.4], [6.6, 45.6], [36.4, 17.6]]) prop('casquillos', at(x), (pavimento(at(x), at(z)) < 0.05 && calzada(at(x), at(z)) > 0 ? S : G) + 0.02, at(z), rnd() * 6);
    for (const [x, z] of [[-22, 5], [-47, -5.8], [14, 19.4], [-66, 41.6], [31.4, 30]]) prop('papeles', at(x), S + 0.015, at(z), rnd() * 6);
    prop('neumaticos', at(-28.6), S, at(3.8), 0.4), prop('neumaticos', at(-39.6), G, at(-3.4), 1.2);
    for (const [x, z] of [[-28.6, 3.8], [-39.6, -3.4]]) solids.push({ x: at(x), z: at(z), y: G, w: 1.4, h: 0.95, d: 1.1, kind: 'fardo' });
    // Tambores con fuego y columnas de humo.
    for (const [x, z] of [[-100, 11.2], [-41.6, 8.4]]) {
      prop('tambor', at(x), S, at(z), rnd() * 6, 1, 0x7a4a34), solids.push({ x: at(x), z: at(z), y: S, w: 0.58, h: 0.88, d: 0.58, kind: 'metalbox' });
      humos.push({ x: at(x), y: S + 0.8, z: at(z), s: 0.5, fuego: 1 });
    }
    humos.push({ x: at(-60.5), y: G + 1.9, z: at(-1.2), s: 1.2, fuego: 1 }, { x: at(-34.6), y: G + 2.4, z: at(0.4), s: 1, fuego: 0 }, { x: at(-140), y: G + 7, z: at(62), s: 6, fuego: 0 }, { x: at(150), y: G + 7, z: at(30), s: 7, fuego: 0 });
  });
  // La ESTACIÓN (A) y el MERCADO (C): mismos lugares para cubrirse, otra cosa.
  {
    const [a, , c] = points,
      f = -1;
    for (const [dx, dz] of [[-2.6, 0], [2.6, 0]]) L('surtidor', a.x + dx, a.z + dz, 0);
    L('techo_estacion', a.x, a.z, 0);
    L('sedan_quemado', a.x - 7.4, a.z - 2, 0.3), L('camioneta', a.x + 8.6, a.z + 1.6, 0.05), L('tanque_combustible', a.x - 10.4, a.z + 5, 0), L('bolsas_recto', a.x + 5, a.z - 6.6, 0.1), L('bolsas_curva', a.x - 4.8, a.z - 6.2, PI), L('bidon', a.x + 5.4, a.z + 5.6), L('bidon', a.x + 6.1, a.z + 5.9), L('bolsas_recto', a.x, a.z + 6.4, 0), L('barrera_hormigon', a.x + 11.6, a.z - 4, 0), L('cartel_calle', a.x + 12.2, a.z - 8.2, 0), crater(a.x + 2, a.z - 3.6, 0.7);
    for (const [k, dx, dz, g] of [['puesto_frutas', 5.6, 1.6, PI], ['puesto_telas', 1.8, 1.8, PI], ['puesto_frutas', -2.4, 1.6, PI + 0.06], ['puesto_telas', 7, -4.4, 0], ['puesto_frutas', -6.8, -3.6, 0.1], ['puesto_telas', -9.8, 3, TURN]]) L(k, c.x + dx * f * -1, c.z + dz, g);
    L('sedan_quemado', c.x + 8.8, c.z + 4.6, 0.2), L('bolsas_recto', c.x - 5, c.z + 6.6, 0.1), L('bolsas_curva', c.x + 4.8, c.z + 6.4, 0), L('bolsas_recto', c.x, c.z - 6.4, 0), L('pallet_cajones', c.x - 6, c.z - 6.4, 0.3), L('contenedor_basura', c.x + 11, c.z - 5.6, 0.1), L('barrera_hormigon', c.x - 11.6, c.z + 4, 0), crater(c.x - 2.4, c.z + 3.8, 0.7);
    // Los dos terrenos van de cemento.
    for (const p of [a, c]) tira(p.x - 13.4, p.x + 13.4, p.z - 9.2, p.z + 9.6, 17, 0x9c988e, 0.02), inside.push({ x: p.x, z: p.z, w: 27, d: 19 });
  }
  // ---------- Lo que rodea la ciudad ----------
  // Edificios cerrados, algunos partidos, que tapan el campo: se ven, frenan las balas y no se entra.
  const lejano = (x, z, w, d, n, k) => {
    const y = G - 0.3, h = n * 3.1 + 0.6, parts = [], C = [0xb9ae9b, 0xa8a99f, 0xc4ad92, 0x9f988c, 0xb7a08a][k % 5],
      roto = k % 3 === 1;
    const o = { x, z, y, w, d, h: h + 0.3 };
    parts.push({ ...o, m: 1, c: C });
    solids.push({ ...o, kind: 'housewall' });
    for (const s of [-1, 1]) parts.push({ x, z: z + s * (d / 2 + 0.05), y: y + h, w: w + 0.3, h: 0.3, d: 0.18, m: 17, c: 0xa7a194 }), parts.push({ x: x + s * (w / 2 + 0.05), z, y: y + h, w: 0.18, h: 0.3, d: d + 0.3, m: 17, c: 0xa7a194 });
    if (roto) parts.push({ m: 'monton', x: x + w * 0.2, y: y + h + 0.2, z, w: w * 0.6, d: d * 0.8, nx: 6, nz: 6, g: Array.from({ length: 49 }, (_, i) => (i % 7 === 0 || i % 7 === 6 || i < 7 || i > 41 ? 0 : 0.5 + 1.6 * abs(sin(i * 2.3 + k)))) });
    for (let p = 0; p < n; p++)
      for (const s of [-1, 1]) {
        const vent = (px, pz, along) => {
          const q = 0.55 + 0.35 * sin(px * 3.3 + pz * 1.7 + p);
          parts.push({ x: px, z: pz, y: G + 1.2 + p * 3.1, w: along ? 1.2 : 0.06, h: 1.35, d: along ? 0.06 : 1.2, m: 0, c: q > 0.62 ? 0x15171a : 0x2c3336 });
          parts.push({ x: px, z: pz, y: G + 1.1 + p * 3.1, w: along ? 1.45 : 0.2, h: 0.09, d: along ? 0.2 : 1.45, m: 17, c: 0xa7a194 });
        };
        const nw = floor(w / 2.9), nd = floor(d / 2.9);
        for (let i = 0; i < nw; i++) vent(x + ((i + 0.5) / nw - 0.5) * w, z + s * (d / 2 + 0.02), true);
        for (let i = 0; i < nd; i++) vent(x + s * (w / 2 + 0.02), z + ((i + 0.5) / nd - 0.5) * d, false);
      }
    objects.push({ kind: 'adobe', name: 'lejano', x, z, w, d, y: G, h, base: G, parts, variant: 9, phase: 0.5 });
    inside.push({ x, z, w, d });
  };
  both((f) => {
    let k = f > 0 ? 0 : 2;
    for (const [x, z, w, d, n] of [[-96, 81, 16, 10, 2], [-58, 80, 20, 9, 3], [-22, 80.5, 18, 10, 2], [2, 82, 14, 11, 4], [22, 80, 15, 9, 2], [56, 81, 19, 10, 3], [92, 80.5, 17, 9, 2],
      [-123, 60, 11, 15, 3], [-122.5, 28, 10, 22, 2], [-123, -2, 11, 24, 4], [-122.5, -26, 10, 16, 3], [-123, -60, 11, 16, 2]]) lejano(x * f, z * f, w, d, n, k++);
    // Más atrás, siluetas sueltas y arboleda rala.
    for (const [x, z, w, d, n] of [[-140, 90, 14, 12, 3], [-40, 104, 18, 12, 4], [34, 106, 16, 12, 2], [-150, 12, 14, 16, 5], [-148, -44, 12, 18, 3], [104, 100, 16, 12, 3]]) lejano(x * f, z * f, w, d, n, k++);
  });
  for (let i = 0; i < 150; i++) {
    const a = rnd() * 6.28, r = 1 + rnd() * 0.9, x = cos(a) * 165 * r, z = sin(a) * 125 * r;
    if (abs(x) > 400 || abs(z) > 280 || pavimento(x, z) < 4) continue;
    add('tree', x, z, 0.5, 0.5, 8 + rnd() * 6, rnd() < 0.5 ? 0 : 2, 3);
  }
  // Postes de luz con los cables cortados en la avenida.
  for (const [z, s] of [[41.2, 1], [-41.2, -1]]) for (let x = -104; x <= 104; x += 26) add('pole', x + 3 * s, z, 0.34, 0.34, 7.4, 0, 0);
}

// ---------- Interiores ----------
// Cada plano: [aspecto, función que levanta las paredes y acomoda lo de adentro]. El frente mira a +z.
function planos({ V, D, P, S, B, fila, rnd }) {
  const tab = (e, along, at, a, b, k, h = []) => e.pared(along, at, a, b, k, h, { ext: false });
  // Sillas alrededor de una mesa, alguna tirada.
  const sillas = (e, k, a, b, l) => l.forEach(([x, z, g]) => e.mueble('silla', a + x, b + z, g + (rnd() - 0.5) * 0.5, { y: e.piso(k) }));
  const mesaCon = (e, k, a, b, n = 4) => (e.mueble('mesa', a, b, 0, { y: e.piso(k) }), sillas(e, k, a, b, [[-0.35, -0.62, PI], [0.36, 0.62, 0], [0.38, -0.62, PI], [-0.3, 0.64, 0.1]].slice(0, n)));
  const en = (e, k) => (m, a, b, g = 0, o = {}) => e.mueble(m, a, b, g, { y: e.piso(k), ...o });
  const banio = (e, k, a, b, g = 0) => (en(e, k)('inodoro', a, b, g), en(e, k)('lavabo', a + 0.75 * cos(g), b - 0.75 * sin(g), g));
  // Ruina: la pared se va cayendo hacia un costado.
  const quebrada = (h0, h1, f) => (u) => max(0.25, h0 + (h1 - h0) * (0.5 + u / 14) + 0.45 * sin(u * 2.3 + f) + 0.25 * sin(u * 5.1 + f * 2));
  // Losa comida desde un borde: rectángulos que dejan un corte escalonado.
  const mordida = (x0, x1, z0, z1, n, lado) => Array.from({ length: n }, (_, i) => {
    const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, d = (0.5 + 0.5 * sin(i * 2.1 + x0)) * 1.1;
    return lado > 0 ? [x0 + d, x1, a, b] : [x0, x1 - d, a, b];
  });

  return {
    // Hall con escalera, secretaría y el puesto de mando que dejaron en la sala de al lado. Arriba, el salón del concejo.
    municipalidad: [{ pisos: 2, alto: 3.5, muro: 0xdbd1b9, dentro: 0xd9d3c0, friso: [0x7c5a3e, 1.0], piso: [[19, 0xaca28f], [5, 0x94663f]], puerta: 0x4d3524 }, (e) => {
      e.cara(0, { f: [...fila([-7.7, -4.9, 4.9, 7.7], 1.2, 1.0, 2.5), D(0, 1.9)], a: [V(-7), D(1.6), V(6.6)], i: fila([-2.5, 2.8]), r: [B(1.2, 2.8)] });
      tab(e, false, -3.6, -6.92, 6.92, 0, [P(4)]), tab(e, false, 3.6, -6.92, 6.92, 0, [P(4), P(-4.4)]), tab(e, true, -1.4, -9.72, -3.68, 0, [P(-5)]);
      const h = e.escalera(0, -2.95, 1.4, -1, -1), m = en(e, 0), u = en(e, 1);
      m('escritorio', -7.6, 3.4, PI), m('silla', -7.6, 4.5, 0), m('escritorio', -5.6, 0.4, 0), m('archivero', -9.4, 1.2, TURN), m('archivero', -9.4, 0.6, TURN), m('estante', -9.45, -4.2, TURN), m('estante', -9.45, -5.6, TURN), m('rack', -6.4, -6.6, 0), m('cajas', -4.6, -6.2, 0.2), e.suelto('papeles', -6.6, 2), e.suelto('papeles', -7.8, -4.4);
      m('mostrador', 1.2, 0.2, 0), m('banco_iglesia', 3.2, -1.6, -TURN), e.luz(0, 4), e.luz(0.8, -4), e.luz(-6.6, 3), e.luz(6.6, 0);
      e.adentro('mesa_mando', 6.6, -2.6, 0), m('cajon', 5, -5.8, 0.2, { s: [0.9, 0.5, 0.6], cuerpo: null }), e.adentro('caja_us', 8.6, -5.6, 0.1), m('archivero', 4.1, 1, TURN), e.puesto(0, 8.9, 3.2, TURN), m('volcada', 7.2, 5.4, 0), e.suelto('casquillos', 8.4, 1.2), e.suelto('papeles', 6, 3.4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-7.7, -4.9, -1.8, 1.8, 4.9, 7.7], 1.2, 0.7, 2.5), a: fila([-7, -3, 1.6, 6.6]), i: fila([-3, 2.6]), r: [B(-1, 3.2, 0.5)] });
      tab(e, false, 3, -6.92, 6.92, 1, [P(4.6)]), tab(e, true, -3.2, -9.72, 2.92, 1, [P(-0.6), P(-7)]);
      u('mesa_larga', -6.4, 2.4, TURN), u('mesa_larga', -6.4, -0.7, TURN, { s: 0.9 }), sillas(e, 1, -6.4, 2.4, [[-0.9, -0.8, -TURN], [-0.9, 0.5, -TURN], [0.9, 0.4, TURN], [0.95, -0.9, TURN], [0, 2, 0]]), u('cuadro', -9.66, 0.6, TURN, { y: e.piso(1) + 1.6, c: 2 }), u('barricada', -1.2, 5.4, 0.1), e.puesto(1, 1.8, 5.9, 0);
      u('estante', -9.4, -4.6, TURN), u('estante', -5.4, -6.66, 0), u('escritorio', -2.4, -5.2, 0.3), e.suelto('papeles', -4, -4.8, 1), u('escritorio', 6.4, 3.4, PI + 0.2), u('sillon', 8.2, 5.6, PI), u('alfombra', 6.4, 2.6, 0), u('ropero', 3.5, -2, TURN), e.suelto('ladrillos', 8, -1, 1), e.suelto('papeles', 6, 0, 1);
      e.losa(1, [[4.6, 7.4, -5.6, -3.2, true]]), e.techo(), e.afuera('tanque_techo', -6, -3, 0, { y: e.top }), e.afuera('antena_tv', 3, -5, 0, { y: e.top });
      e.letrero('MUNICIPALIDAD', e.F + 3.52, 6.4);
      for (const k of [0, 1]) e.ambiente(k, -9.7, -3.7, -6.9, 6.9), e.ambiente(k, -3.5, 3.5, -6.9, 6.9), e.ambiente(k, 3.7, 9.7, -6.9, 6.9);
    }],
    // Barra, mesas y piano; cocina atrás. Arriba vivía el dueño.
    bar: [{ pisos: 2, muro: 0xb37c6c, mat: 1, dentro: 0xc7a97c, friso: [0x4a2f20, 1.15], piso: [[19, 0x946a47], [5, 0x9a7048]], puerta: 0x27402f, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [S(-4.4, 2.8), D(0), S(4.3, 2.8, 0.55)], a: [D(4.6), V(-4)], i: [V(2.4)], r: [V(3), V(-3.6)] });
      tab(e, true, -2, -6.52, 6.52, 0, [P(4.8), P(-1)]);
      const h = e.escalera(0, -5.95, -5.2, 1, -1), m = en(e, 0), u = en(e, 1);
      m('mostrador', 3.2, 0.3, PI), m('mostrador', 0.9, 0.3, PI), [0.2, 1.1, 2.1, 3.3].forEach((x) => m('taburete', x, 1.15, x)), m('vitrina', 3.4, -1.68, 0), m('vitrina', 1.9, -1.68, 0), m('heladera', 5.9, -1.4, 0);
      mesaCon(e, 0, -4.4, 3.6, 3), mesaCon(e, 0, -1.9, 4, 2), m('volcada', 4.4, 4.2, 0.1), m('silla', 5.4, 3.2, 2), m('piano', -5.7, 0.6, TURN), e.puesto(0, -4.4, 5.6, 0), e.suelto('casquillos', 3, 3), e.luz(-3, 2.6), e.luz(2.6, 2.6);
      m('cocina', 0.4, -5.7, 0), m('cocina', 1.5, -5.7, 0), m('mesa', 1.2, -3.6, 0), m('rack', 6.1, -4.6, -TURN), m('cajas', -2.6, -5.4, 0.2), m('barril', -3.8, -5.6, 0), e.luz(1.4, -4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-4.4, -1.5, 1.5, 4.4]), a: fila([-3, 1.4, 4.8]), i: fila([3]), r: [V(3), V(-3)] });
      tab(e, false, 0.6, -6.12, 6.12, 1, [P(-1)]), tab(e, true, 0.6, 0.68, 6.52, 1, [P(2)]);
      u('sillon', -3, 1.6, PI), u('televisor', -3, 5.4, PI), u('ratona', -3, 3.4, 0), u('alfombra', -3, 3.2, 0), u('estante', 0.3, 4.2, -TURN), u('cama', 4.8, 4.9, PI), u('ropero', 1.1, 4.4, TURN), u('banadera', 6.1, -4.8, 0), banio(e, 1, 3, -5.6), u('mesa', -2.6, -3.6, 0), u('silla', -2.6, -2.6, 0.2), e.puesto(1, 4.4, 2.2, TURN * 0), e.luz(-3, 2, 1), e.luz(4, 3, 1);
      e.losa(1), e.techo(), e.afuera('tanque_techo', 3, -3, 0, { y: e.top }), e.afuera('aire_ac', -7, 0, -TURN, { y: e.F + 3.6 });
      e.letrero('BAR LA ESQUINA', e.F + 2.62, 5, -2.6), e.toldo(4.3, e.F + 2.75, 3.4, 0x7a2d26);
      for (const k of [0, 1]) e.ambiente(k, -6.5, 6.5, -1.9, 6.1), e.ambiente(k, -6.5, 6.5, -6.1, -2.1);
    }],
    // Salón de vidrieras, mostrador y depósito; arriba, consultorio y sala de espera.
    farmacia: [{ pisos: 2, muro: 0xcad4ce, dentro: 0xe6ebe6, friso: [0x7fb49a, 1.2], piso: [[19, 0xb5b2a3], [19, 0xa5a599]], marco: 0xcfd3cf, puerta: 0xe0e4e0 }, (e) => {
      e.cara(0, { f: [S(-4.3, 2.8, 0.35), D(0), S(4.3, 2.8)], a: [D(-4.4), V(3.6)], i: [B(2.8, 2.2, 0.7, 2.4)], r: [V(2.6), V(-4)] });
      tab(e, true, -1.6, -6.52, 6.52, 0, [P(-2.2)]);
      const h = e.escalera(0, 5.95, -5.2, 1, 1), m = en(e, 0), u = en(e, 1);
      m('mostrador', 1.6, 0.6, 0), m('mostrador', 4, 0.6, 0), [0.4, 1.9, 3.4, 4.9].forEach((x) => m('vitrina', x, -1.3, 0)), m('vitrina', -6.3, 0, TURN), m('gondola', -3.4, 2.8, TURN), m('gondola', 3.4, 3.8, 0), m('vitrina', 6.3, 4.6, -TURN), e.suelto('papeles', -1, 2.6), e.puesto(0, -4.4, 5.6, 0), e.luz(-3.4, 3.6), e.luz(3.4, 3);
      m('rack', -6.2, -4.4, TURN), m('rack', -0.4, -5.8, 0), m('rack', 1.9, -5.8, 0), m('rack', 0.8, -3.7, 0), m('cajas', 3.8, -5.4, 0.3), m('escritorio', -2.4, -5.6, 0), e.luz(0, -4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-4.4, -1.5, 1.5, 4.4]), a: fila([-4, 0, 3.4]), i: [V(0)], r: [V(3)] });
      tab(e, true, 0.4, -6.52, 6.52, 1, [P(0.4), P(-4.2)]), tab(e, false, -1.4, 0.48, 6.12, 1, [P(4)]);
      u('camilla', -5.4, 3.4, 0), u('biombo', -3.9, 2.4, TURN), u('escritorio', -3, 5.2, PI), u('vitrina', -6.3, 1.2, TURN), u('suero', -4.7, 4.6, 0), u('banco_iglesia', 2, 5.6, PI), u('banco_iglesia', 6, 3.4, -TURN), u('mesa', 3, 2.6, 0), e.suelto('papeles', 2, 3.6, 1), u('banadera', -6, -4.6, 0), banio(e, 1, -4.2, -5.6), u('archivero', 0.6, -5.7, 0), u('archivero', 1.2, -5.7, 0), u('escritorio', -1.4, -3.4, 0), e.luz(-4, 3, 1), e.luz(3, 3, 1);
      e.losa(1), e.techo(), e.letrero('FARMACIA', e.F + 2.62, 4.2, 0, 0x1e5a3c), e.toldo(-4.3, e.F + 2.75, 3.2, 0x2f6b4c);
      for (const k of [0, 1]) e.ambiente(k, -6.5, 6.5, 0.4, 6.1), e.ambiente(k, -6.5, 6.5, -6.1, -1.7);
    }],
    // Nave con bancos y altar; media bóveda en el piso y el campanario todavía en pie.
    iglesia: [{ ruina: 1, alto: 6.2, muro: 0xd9ceb9, mat: 3, dentro: 0xddd2b8, piso: [18, 0xb3a68e], puerta: 0x4a3322, cornisa: 0 }, (e) => {
      const largas = (z0) => [-5.4, -1.8, 1.8].map((c) => V(c, 1.1, 2.0, 4.6, 0.8));
      e.cara(0, { f: [D(0, 2.2), V(-4, 1, 2.2, 4.6, 0.3), V(4, 1, 2.2, 4.6, 0.9)], a: [V(0, 1.5, 2.6, 5, 0.9), D(4.2)], i: largas(), r: [], i1: { alto: 5.98 }, r1: { tope: quebrada(4.4, 1.6, 2) } });
      const m = en(e, 0);
      for (const [i, z] of [5.4, 3.8, 2.2, 0.6, -1.0, -2.6].entries()) m('banco_iglesia', -2.7, z, PI + (i === 2 ? 0.2 : 0)), i !== 3 && m('banco_iglesia', 2.6 + (i === 4 ? 0.5 : 0), z, PI + (i === 1 ? -0.35 : 0));
      e.put(18, 0, e.F, -6.9, 11.8, 0.24, 3.6, 0xbcae94, 'housefloor');
      m('altar', 0, -7, 0, { y: e.F + 0.24 }), e.adentro('cruz', -4.4, -7.4, 0, 0, { y: e.F + 0.24 }), m('volcada', 4.6, -3.6, 0.2), e.puesto(0, -5.2, 7.6, 0), m('barricada', 2.6, 7.2, 0.1), e.suelto('papeles', 0.4, 2), e.suelto('casquillos', 0.6, 6), e.suelto('casquillos', -4.6, -2);
      // Vigas del techo: las de un lado siguen, las otras cayeron adentro.
      for (const z of [-7, -4.4, -1.8, 0.8, 3.4, 6]) e.put(5, -2.9, e.F + 5.6, z, 5.9, 0.24, 0.2, 0x5b4431), (e.parts.at(-1).beam = true);
      for (const [a, z] of [[3.4, -4.6], [4.4, 2.4], [2.2, 4.4]]) m('viga', a, z, rnd() * 3, { y: e.F + 0.2 }), m('escombros', a + 0.6, z - 0.4, z, { s: 1.2, c: 0xb8a988 }), e.put(null, a + 0.6, e.F, z - 0.4, 1.5, 0.42, 1.1, 0, 'piedra');
      e.losa(0, [[-0.4, 7, -9.2, 9.2]], true);
      // Torre sobre el atrio.
      const t = e.F + 6.2;
      for (const s of [-1, 1]) e.put(3, -4.2 + s * 1.5, t, 6.8, 0.5, 5, 3.5, 0xcdbd9c, 'housewall'), e.put(3, -4.2, t, 6.8 + s * 1.5, 2.5, 2.4, 0.5, 0xcdbd9c, 'housewall'), e.put(3, -4.2, t + 4.2, 6.8 + s * 1.5, 2.5, 0.8, 0.5, 0xcdbd9c, 'housewall');
      e.put(17, -4.2, t + 5, 6.8, 4.1, 0.3, 4.1, 0xb3a68e, 'slab'), e.parts.push({ m: 'punta', x: e.X(-4.2, 6.8), y: t + 5.3, z: e.Z(-4.2, 6.8), r: 2.1, h: 3.4, c: 0x6d747a });
      e.calco('impactos', -1.4, e.F + 4, 9.03, 2.4, 2.4, 0, 1), e.calco('estallido', 2.6, e.F + 3.2, 9.03, 3.4, 3, 0, 1);
    }],
    // Foyer con boletería, platea en pendiente y pantalla rota. Arriba, la cabina de proyección.
    cine: [{ pisos: 2, alto: 3.4, muro: 0xa77b70, dentro: 0xb49a86, friso: [0x7a3a34, 1.4], piso: [[22, 0x8c5a50], [5, 0x6f4a30]], puerta: 0x3c1f1a }, (e) => {
      e.cara(0, { f: [D(-2, 1.9), D(2, 1.9), S(-5.8, 2.2), S(5.8, 2.2, 0.8)], a: [D(-5.6)], i: [V(6.6)], r: [D(-6)] });
      tab(e, true, 4, -7.52, 7.52, 0, [P(-3, 1.6), P(3, 1.6)]);
      const h = e.escalera(0, 6.9, 8.2 - 0.3, -1, 1), m = en(e, 0), u = en(e, 1);
      m('mostrador', 0, 4.6, 0), m('vitrina', -7.2, 5.6, TURN), m('cartelera', -7.36, 7.4, TURN), e.suelto('papeles', -3, 6.6), e.puesto(0, -5.8, 7.9, 0);
      // Platea: cada tres filas, un escalón más arriba.
      e.put(22, 0, e.F, 2.2, 14.9, 0.28, 3.4, 0x835048, 'housefloor');
      for (const [i, z] of [2.4, 0.8, -0.8, -2.3, -3.8].entries()) for (const s of [-1, 1]) (i === 3 && s > 0) || m('butacas', s * 3.6, z, PI, { y: e.F + (i < 2 ? 0.28 : 0) }), i !== 1 && m('butacas', s * 6.05, z + 0.1, PI + s * 0.12, { y: e.F + (i < 2 ? 0.28 : 0) });
      e.put(5, 0, e.F, -7.4, 13, 0.3, 2.2, 0x5a3b28, 'housefloor'), e.put(1, 0, e.F + 1.1, -8.42, 9.6, 2.0, 0.05, 0xe8e6dc), e.calco('estallido', 2, e.F + 2, -8.38, 2.6, 2.2, 0, 1), m('barricada', 1.6, -6.9, 0.1, { y: e.F + 0.3 }), e.suelto('casquillos', -2, -5.4), m('escombros', 4.4, -4.8, 1, { s: 1.1 }), e.luz(0, 6);
      e.losa(0, [h, [-7.6, 7.6, -8.6, 1.2]]);
      e.baranda(0, e.piso(1), 1.25, 15, 0.07, 0x5a3b28);
      e.cara(1, { f: fila([-5, -1.8, 1.8, 4.6]), a: [], i: [], r: [V(-3.4, 1.6, 0.9, 2.4, 0.9)] });
      tab(e, true, 4, -7.52, 3, 1, [P(-5.4), V(-1.6, 0.7, 1.2, 1.6, 0.9), V(1, 0.7, 1.2, 1.6, 0.9)]);
      u('proyector', -1.6, 5, PI), u('proyector', 1, 5, PI), u('rack', -7.2, 6.4, TURN), u('butacas', -4, 2.4, PI), u('butacas', -1, 2.4, PI), u('butacas', 2, 2.4, PI), e.puesto(1, 1.8, 7.8, 0), u('escritorio', -5, 7.6, PI), e.suelto('papeles', -4, 6, 1);
      e.losa(1, [[2.4, 5.6, -5.6, -2.8, true]]), e.techo();
      e.letrero('CINE AURORA', e.F + 3.1, 6, 0, 0x5a1f1c), e.put(17, 0, e.F + 2.86, 9.4, 11, 0.2, 1.3, 0x8f8b82, 'slab');
      e.ambiente(0, -7.5, 7.5, 4.1, 8.5), e.ambiente(1, -7.5, 7.5, 4.1, 8.5);
      rnd();
    }],
    // Local, cuadra con hornos y bolsas de harina; arriba, la casa de los panaderos.
    panaderia: [{ pisos: 2, muro: 0xdbcaa9, dentro: 0xefe3c8, piso: [[19, 0xad9a74], [5, 0xb18557]], postigos: 0x6b7f5a, puerta: 0x6b4a2c, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [S(-3.8, 3), D(0.4), V(4.4)], a: [D(-3.6), V(3)], i: [V(-3.4)], r: [B(-3.2, 2.4), V(3.4)] });
      tab(e, true, 0.8, -6.72, 6.72, 0, [P(4.8), P(-5)]);
      const h = e.escalera(0, 6.15, 5.9, -1, 1, 1.0), m = en(e, 0), u = en(e, 1);
      m('mostrador', -1.8, 2.7, 0), m('mostrador', -4.2, 2.7, 0), m('vitrina', -2, 1.15, 0), m('vitrina', -3.5, 1.15, 0), m('canastos', 1.6, 1.3, 0), e.suelto('papeles', 0, 4.6), e.puesto(0, 2.2, 5.6, 0), e.luz(-2, 4);
      m('horno_pan', -5.4, -5.4, 0), m('horno_pan', 0.2, -5.4, 0), m('mesa_larga', -2.2, -2.6, 0), m('bolsas', 5.9, -0.2, 0.2), m('bolsas', 5, -0.1, 1.2), e.put(null, 5.4, e.F, -0.1, 1.9, 0.7, 0.8, 0, 'housecover'), m('rack', 3, -5.9, 0), m('canastos', 2.6, -2.6, 1), e.suelto('casquillos', 5, -3), e.luz(-2, -2.6);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-4.6, -1.6, 1.4, 4.2]), a: fila([-4.4, 0, 4]), i: [V(-2), V(3)], r: [V(-3)] });
      tab(e, false, -0.6, -6.22, 6.22, 1, [P(3.4), P(-3.6)]), tab(e, true, 0, -6.72, -0.68, 1, [P(-2)]);
      u('cama', -5.5, 4.8, 0), u('ropero', -1, 5, -TURN), u('cama', -5.5, -4.6, 0), u('cama', -5.5, -2, 0), u('cocina', 1, -5.8, 0), u('aparador', 2.6, -5.9, 0), u('mesa', 3, -2.6, 0), sillas(e, 1, 3, -2.6, [[-0.4, -0.7, PI], [0.4, 0.7, 0]]), u('sillon', 2, 1.4, 0), u('radiador', 1.4, 6, PI), e.suelto('papeles', 3, 2, 1), e.luz(3, -2, 1), e.luz(-4, 3, 1);
      e.losa(1), e.techo(), e.letrero('PANADERÍA', e.F + 2.62, 4.4, -2.4, 0x6b3f1e), e.toldo(-3.8, e.F + 2.75, 3.6, 0xb98a3c);
      for (const k of [0, 1]) e.ambiente(k, -6.7, 6.7, 0.9, 6.2), e.ambiente(k, -6.7, 6.7, -6.2, 0.7);
    }],
    // El negocio de la estación: góndolas, heladeras y caja.
    minimercado: [{ muro: 0xdbdad4, alto: 3.4, dentro: 0xe4e6e2, piso: [19, 0xaeaa9c], marco: 0x9c2f26, puerta: 0xb8bcb8, dintel: 0x9c2f26 }, (e) => {
      e.cara(0, { f: [S(-6.4, 3.2), S(-2.6, 3.2, 0.5), D(0.8, 1.7), S(4.2, 3.2), V(7.4)], a: [D(-5), V(2)], i: [V(0)], r: [B(-0.6, 2.4)] });
      tab(e, false, 5.2, -4.12, 4.12, 0, [P(1.8)]);
      const m = en(e, 0);
      m('mostrador', 3.2, 2.4, -TURN), m('gondola', -6.4, 0.6, 0), m('gondola', -4.2, 0.6, 0), m('gondola', -1.4, 0.4, 0.06), m('gondola', 1.2, -1, 0), [-2.6, -1.8, -1, -0.2, 3.4, 4.2].forEach((x) => m('heladera', x, -3.7, 0)), m('vitrina', -8.4, -2.4, TURN), m('rack', 8.3, 2.6, -TURN), m('cajas', 6, -3.6, 0.2), m('escritorio', 7.6, 3.6, PI), e.puesto(0, -2.6, 3.7, 0), e.suelto('papeles', -4.6, 2.6), e.suelto('casquillos', 0, 1.4), e.luz(-5, 1), e.luz(1, 1), e.luz(7, 0);
      e.losa(0), e.techo(), e.letrero('SERVICENTRO', e.F + 2.66, 5.6, -2, 0x9c2f26), e.afuera('aire_ac', 6, -1, 0, { y: e.top });
      e.ambiente(0, -8.7, 5.1, -4.1, 4.1), e.ambiente(0, 5.3, 8.7, -4.1, 4.1);
    }],
    // Frente al mercado: tres locales chicos que se comunican por atrás.
    galeria: [{ muro: 0xd5c8ad, alto: 3.4, dentro: 0xddd8c8, piso: [19, 0xa0947d], marco: 0x3b4f5a, puerta: 0x3b4f5a, dintel: 0x3b4f5a }, (e) => {
      e.cara(0, { f: [D(-7.4), S(-4.6, 2.8, 0.7), D(-0.8), S(1.6, 2.2), S(4.8, 2.6), D(7.4)], a: [D(5), V(-3)], i: [B(1.2, 2.2)], r: [V(0)] });
      tab(e, false, -2.9, -1.9, 4.12, 0), tab(e, false, 3.1, -1.9, 4.12, 0), tab(e, true, -1.9, -8.72, 8.72, 0, [P(-6.6), P(0), P(6.4)]);
      const m = en(e, 0);
      m('perchero', -7.9, 0.2, TURN), m('perchero', -5.4, 0.6, 0), m('maniqui', -4.6, 3.3, 0), m('maniqui', -3.6, 3.2, 0.4), m('mostrador', 0, 0.2, 0), m('vitrina', -1.6, -1.55, 0), m('vitrina', 2.7, 1.4, -TURN), m('estante', 3.5, 1.2, TURN), m('estante', 3.5, 2.8, TURN), m('escritorio', 6, 0, 0), m('barricada', 7.6, 1.6, TURN), e.puesto(0, 1.6, 3.7, 0);
      m('rack', -7.4, -3.8, 0), m('cajas', -4, -3.72, 0.1), m('cajas', 1.2, -3.72, 0.1), m('rack', 2.8, -3.8, 0), banio(e, 0, 7.4, -3.7), e.suelto('papeles', 0.4, 2.4), e.suelto('casquillos', -6.6, 2), e.luz(-6, 1), e.luz(0, 1), e.luz(6, 1);
      e.losa(0), e.techo(), e.letrero('GALERÍA', e.F + 2.66, 4, 0, 0x26343b), e.toldo(4.8, e.F + 2.75, 3, 0x3b5a6b);
      for (const [a, b] of [[-8.7, -3], [-2.8, 3], [3.2, 8.7]]) e.ambiente(0, a, b, -1.8, 4.1);
      e.ambiente(0, -8.7, 8.7, -4.1, -2);
    }],
    // Tres pisos de departamentos con la esquina de arriba volada.
    departamentos: [{ pisos: 3, alto: 3.0, muro: 0xc0b9ad, dentro: 0xd6cfbf, piso: [[19, 0x948977], [5, 0x9c7550], [5, 0x8c6846]], puerta: 0x3a4448, pretil: (u) => max(0.12, 0.85 - max(0, u - 1.5) * 0.5) }, (e) => {
      e.cara(0, { f: [V(-5.6), D(-2), V(1.4), V(5)], a: [D(-2), V(-5.4), V(2.4), V(5.6)], i: [V(2.6)], r: [V(-3), B(3, 2.4)] });
      const u0 = en(e, 0), u1 = en(e, 1), u2 = en(e, 2);
      for (const k of [0, 1, 2]) tab(e, false, -0.5, -6.42, 6.42, k, [P(k === 1 ? -4.6 : 4.4), ...(k === 2 ? [B(-2, 2, 0)] : [])]), tab(e, false, -3.6, -6.42, 6.42, k, [P(5.2), P(-5.2)]);
      const h = [0, 1].map((k) => e.escalera(k, -2.95, 2.6, -1, -1, 1.0, !k));
      tab(e, true, 0.2, -0.42, 7.22, 0, [P(2.2)]), tab(e, true, -0.4, -7.22, -3.68, 0, [P(-4.6)]);
      u0('sillon', 4.4, 2, 0), u0('televisor', 4.4, 6, PI), u0('mesa', 1.6, 2.8, 0), u0('cocina', 6.8, -5.4, -TURN), u0('heladera', 6.8, -4.2, -TURN), u0('mesa', 3.8, -3.4, 0), sillas(e, 0, 3.8, -3.4, [[-0.4, -0.7, PI], [0.5, 0.7, 0]]), u0('cama', -6.2, 5.8, 0), u0('ropero', -6.9, 1, TURN), banio(e, 0, -6.4, -5.9), u0('banadera', -6.7, -3.6, 0), e.suelto('papeles', 2, 4.6), e.puesto(0, 1.4, 5.6, 0), e.luz(3, 3), e.luz(3, -3), e.luz(-2, 5);
      e.losa(0, [h[0]]);
      e.cara(1, { f: [V(-5.6), V(-2), D(1.6, 1.3, true), V(5)], a: fila([-5.4, -2, 2.4, 5.6]), i: [V(-3), V(2.6)], r: [V(-3), V(3)] });
      e.put(17, 1.6, e.piso(1) - 0.2, 7.3, 3.2, 0.2, 1.3, 0xa39e92, 'slab'), e.baranda(1.6, e.piso(1), 7.9, 3.2, 0.06), e.baranda(0.03, e.piso(1), 7.3, 0.06, 1.2), e.baranda(3.17, e.piso(1), 7.3, 0.06, 1.2);
      tab(e, true, -0.6, -0.42, 7.22, 1, [P(5.4)]);
      u1('cama', 6, -5.6, PI), u1('cuna', 3, -5.6, 0), u1('ropero', 0, -2.6, TURN), u1('estante', 6.9, 1.2, -TURN), u1('sillon', 3.6, 0.6, 0), u1('ratona', 3.6, 2.4, 0.2), u1('barricada', 5.4, 5.4, 0.1), u1('litera', -6.1, 5.6, 0), u1('mesa', -5.6, 0.4, 0), u1('cocina', -6.8, -5.8, TURN), u1('aparador', -6.9, -3.6, TURN), e.puesto(1, -2, 5.6, 0), e.suelto('papeles', 4, 3.6, 1), e.luz(3, 2, 1), e.luz(-5, 2, 1);
      e.losa(1, [h[1], [4.2, 6.4, 2.4, 4.8, true]]);
      const cae = quebrada(2.9, 1.0, 1);
      e.cara(2, { f: [V(-5.6), V(-2), V(1.6), V(5)], a: fila([-5.4, -2, 2.4]), i: [V(-3), V(2.6)], r: [V(-3)], f1: { tope: (u) => (u < 1 ? 2.8 : max(0.5, 2.8 - (u - 1) * 0.5 + 0.35 * sin(u * 4))) }, r1: { tope: (u) => (u < -1 ? 2.8 : cae(u) * 0.7) } });
      tab(e, true, -1, -0.42, 7.22, 2, [P(1)]);
      u2('cama', 5.6, -5.6, PI), u2('ropero', 2.2, -6, 0), u2('colchon', 2.4, 2, 0.4, {}), u2('volcada', 0.9, 5.4, 0), u2('banadera', -6.7, -5, 0), banio(e, 2, -5.2, -5.9), u2('estante', -6.9, 1.4, TURN), u2('mesa', -5.6, 4.4, 0), e.puesto(2, -5.6, 5.7, 0), e.suelto('ladrillos', 4, 1.4, 2), e.suelto('ladrillos', 2, 4, 2), e.suelto('casquillos', -4.8, 3.2, 2);
      e.losa(2, mordida(1.6, 7.6, -0.8, 6.8, 5, 1)), e.techo(), e.afuera('tanque_techo', -5, -4, 0, { y: e.top }), e.afuera('parabolica', -1, -5, 0, { y: e.top }), e.afuera('aire_ac', -7.7, 0, -TURN, { y: e.piso(1) + 1 });
      for (const k of [0, 1]) e.ambiente(k, -7.2, -3.7, -6.4, 6.4), e.ambiente(k, -3.5, -0.6, -6.4, 6.4), e.ambiente(k, -0.4, 7.2, -6.4, 6.4);
    }],
    // Guardia, salas con camas y quirófano improvisado en tres pisos.
    clinica: [{ pisos: 3, alto: 3.0, muro: 0xd3d9d7, dentro: 0xe2e8e4, friso: [0x7ea6a4, 1.25], piso: [19, 0xaaaa9d], marco: 0xd8dcd8, puerta: 0xd8dcd8, pretil: (u) => max(0.12, 0.85 - max(0, -u - 1.5) * 0.5) }, (e) => {
      e.cara(0, { f: [V(-5.4), D(0, 1.9), V(3.2), V(5.8)], a: [D(0), V(-5), V(5)], i: [B(3, 2.4), V(-3)], r: [V(-2.6)] });
      const u0 = en(e, 0), u1 = en(e, 1), u2 = en(e, 2);
      for (const k of [0, 1, 2]) tab(e, false, 1.5, -6.42, 6.42, k, [P(3.4), P(-4.6)]), tab(e, false, -1.7, -6.42, 6.42, k, [P(4.4), P(-3.6)]);
      const h = [0, 1].map((k) => e.escalera(k, 0.95, 1.9, -1, 1, 1.0, !k));
      tab(e, true, 0.4, -7.22, -1.78, 0, [P(-4)]);
      u0('mostrador', 4.4, 3.4, PI), u0('banco_iglesia', 4.4, 6, PI), u0('archivero', 6.8, 2, -TURN), u0('archivero', 6.8, 1.4, -TURN), u0('escritorio', 5.4, -1.6, 0), u0('vitrina', 6.9, -4.6, -TURN), u0('camilla', 3, -5, 0), u0('suero', 3.8, -5.6, 0), u0('camilla', -5.8, 3.6, 0.1), u0('camilla', -3.6, 4.8, 0), u0('biombo', -4.7, 4.2, TURN), u0('camilla', -4.6, -4.6, TURN), u0('lampara_op', -4.6, -4.6, 0, { y: e.F }), u0('vitrina', -6.9, -2, TURN), u0('suero', -3.2, -5.4, 0), e.suelto('papeles', 0, 4.6), e.suelto('papeles', -5, 1.6), e.puesto(0, 5.8, 5.6, 0), e.luz(0, 4), e.luz(4, 3), e.luz(-4.6, 3);
      e.losa(0, [h[0]]);
      e.cara(1, { f: fila([-5.4, -2.6, 0, 3.2, 5.8]), a: fila([-5, 0, 5]), i: [V(3), V(-3)], r: [V(3), V(-3)] });
      for (const z of [-5, -2.4, 0.4, 3]) u1('camilla', -6.2, z, -TURN), z !== 0.4 && u1('camilla', 6.2, z, TURN);
      u1('biombo', -5, -3.7, 0), u1('biombo', 5, 1.8, 0.1), u1('suero', -5, 0.9, 0), u1('barricada', 0, 5.4, 0.05), u1('carrito', 2.6, -1, 0.4), e.puesto(1, 3.2, 5.6, 0), e.suelto('papeles', 3, 1, 1), e.luz(-4, 0, 1), e.luz(4, 0, 1);
      e.losa(1, [h[1], [-6.4, -4.2, 2.2, 4.6, true]]);
      e.cara(2, { f: [V(-5.4), V(-2.6), V(0), V(3.2), V(5.8)], a: fila([0, 5]), i: [V(-3)], r: [V(3), V(-3)], f1: { tope: (u) => (u > -1 ? 2.8 : max(0.5, 2.8 + (u + 1) * 0.5 + 0.35 * sin(u * 4))) }, i1: { tope: (u) => (u < -1 ? 2.8 : max(0.4, 1.8 - u * 0.2 + 0.3 * sin(u * 3))) } });
      u2('escritorio', 4.6, 4.4, PI), u2('estante', 6.9, 1, -TURN), u2('estante', 6.9, -0.6, -TURN), u2('litera', 5.8, -5.6, PI), u2('litera', 3, -5.6, PI), u2('camilla', -4.4, 0, 0.6), u2('rack', -5.6, -6, 0), e.puesto(2, 5.8, 5.6, 0), e.suelto('ladrillos', -4, 2, 2), e.suelto('ladrillos', -3, 4.4, 2), e.suelto('casquillos', 5, 3.6, 2);
      e.losa(2, mordida(-7.6, -1.6, -0.8, 6.8, 5, -1)), e.techo(), e.afuera('tanque_techo', 5, -4, 0, { y: e.top }), e.afuera('antena', 5.6, 2, 0, { y: e.top });
      e.letrero('CLÍNICA', e.F + 2.62, 3.6, 0, 0x6e1f1d);
      for (const k of [0, 1]) e.ambiente(k, -7.2, -1.8, -6.4, 6.4), e.ambiente(k, -1.6, 1.4, -6.4, 6.4), e.ambiente(k, 1.6, 7.2, -6.4, 6.4);
    }],
    // Un salón angosto lleno de estanterías y un tallercito atrás.
    ferreteria: [{ pisos: 2, muro: 0x9da597, dentro: 0xcfc6ad, piso: [[17, 0xa9a190], [5, 0x9c7550]], marco: 0x4a4f48, puerta: 0x4a4f48, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [S(-3, 2.6), D(0), S(3, 2.6, 0.45)], a: [D(2.6), V(-2.2)], i: [], r: [V(-3.6)] });
      tab(e, true, -2, -4.92, 4.92, 0, [P(-1.4)]);
      const h = e.escalera(0, 4.35, -0.95, 1, 1, 1.0), m = en(e, 0), u = en(e, 1);
      m('rack', -4.6, 0, TURN), m('rack', -4.6, 2.4, TURN), m('rack', -1.4, 1.6, TURN), m('mostrador', 1.6, -0.6, 0), m('vitrina', 0.8, -1.6, 0), m('vitrina', 2.3, -1.6, 0), m('cajas', 2.4, 3, 0.4), e.puesto(0, -3, 5.5, 0), e.luz(0, 2.6);
      e.adentro('taller', -3, -5.4, 0), m('rack', 4.6, -4.2, -TURN), m('tambor', -0.5, -5.5, 0, { c: 0x4b6e74, cuerpo: [0.58, 0.88, 0.58] }), m('barril', 0.2, -5.6, 0, { cuerpo: [0.55, 0.85, 0.55] }), e.luz(0, -4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-3, 0, 3]), a: fila([-2.4, 2.2]), i: [B(1, 2.6, 0.3)], r: [V(-3.6)] });
      tab(e, true, -1.2, -4.92, 4.92, 1, [P(1.4)]);
      u('cama', -3.6, -5, 0), u('ropero', -1.4, -5.6, 0), banio(e, 1, 3.6, -5.5), u('mesa', -1, 3.4, 0), sillas(e, 1, -1, 3.4, [[-0.4, -0.7, PI], [0.4, 0.7, 0]]), u('cocina', -1.2, -0.7, 0), u('heladera', -0.2, -0.7, 0), u('volcada', 2, 4.4, 0), e.puesto(1, 0, 5.4, 0), e.suelto('ladrillos', -3.4, 1, 1), e.luz(0, 2, 1);
      e.losa(1), e.techo(), e.letrero('FERRETERÍA', e.F + 2.62, 4.4, 0, 0x39443a);
      for (const k of [0, 1]) e.ambiente(k, -4.9, 4.9, -1.1, 6), e.ambiente(k, -4.9, 4.9, -6, -2.1);
    }],
    // Mesa de entradas, dos celdas con rejas y la armería vacía.
    comisaria: [{ pisos: 2, muro: 0xa4b0b8, dentro: 0xc9d0d2, friso: [0x3f5668, 1.2], piso: [[19, 0x908e86], [19, 0x84837c]], marco: 0x2f4150, puerta: 0x2f4150 }, (e) => {
      e.cara(0, { f: [V(-3), D(0, 1.7), V(3)], a: [D(2.6), V(-2.6, 0.7, 1.8, 2.4, 0.9)], i: [V(-4.6, 0.7, 1.8, 2.4, 0.9)], r: [B(2, 2.2)] });
      tab(e, true, -1.6, -4.92, 4.92, 0, [P(2.6)]);
      const h = e.escalera(0, -4.35, -0.6, 1, -1, 1.0), m = en(e, 0), u = en(e, 1);
      m('mostrador', 1.6, 1.4, 0), m('escritorio', 1.4, -0.6, 0), m('silla', 1.4, 0.3, 0), m('banco_iglesia', -1.6, 5.4, PI), m('archivero', 4.6, -0.4, -TURN), m('archivero', 4.6, -1, -TURN), e.puesto(0, 3, 5.5, 0), e.suelto('papeles', 0, 3.4), e.luz(0, 3);
      // Celdas: rejas que dejan ver y tirar.
      const reja = (a, b, pw, pd) => e.put('reja', a, e.F, b, pw, 2.4, pd, 0x3a4044, 'fence');
      reja(-3.6, -3.4, 2.4, 0.07), reja(-1.2, -4.6, 0.07, 2.6), reja(0.6, -3.4, 2.1, 0.07), tab(e, false, -1.7, -6.02, -3.5, 0), m('catre', -4.2, -5.2, TURN, { cuerpo: [1.9, 0.46, 0.9] }), m('inodoro', -2.4, -5.6, 0), m('catre', 0.4, -5.5, 0, { cuerpo: [1.9, 0.46, 0.9] }), m('radiador', 4.7, -4, -TURN), e.luz(0, -4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-3, 0, 3]), a: fila([-2.6, 2.6]), i: [V(-4)], r: [V(2), V(-4)] });
      tab(e, true, -0.6, -2, 4.92, 1, [P(0)]);
      u('escritorio', 3, 3.6, PI), u('escritorio', 0, 3.8, PI), u('archivero', 4.6, 0.8, -TURN), u('estante', 4.6, -2, -TURN), e.adentro('arsenal', 0.6, -5.6, 0, 1), e.adentro('arsenal', -2.4, -5.6, 0, 1), u('barricada', -2, 4.8, 0.1), e.puesto(1, 0, 5.4, 0), e.suelto('papeles', 1, 2, 1), e.suelto('casquillos', 2, -3.4, 1), e.luz(1, 3, 1), e.luz(1, -3, 1);
      e.losa(1, [[1.6, 3.8, -4.6, -2.6, true]]), e.techo(), e.letrero('COMISARÍA', e.F + 2.62, 4.4, 0, 0x1c2f42), e.afuera('antena_tv', -3, -4, 0, { y: e.top });
      for (const k of [0, 1]) e.ambiente(k, -4.9, 4.9, -0.5, 6), e.ambiente(k, -4.9, 4.9, -6, -1.7);
    }],
    // Casa de familia: comedor y cocina abajo, tres dormitorios arriba.
    casaVieja: [{ pisos: 2, muro: 0xdbc5aa, dentro: 0xe3d8bf, piso: [[2, 0xb08a70], [5, 0xa67c54]], postigos: 0x4c6b4a, puerta: 0x4c6b4a, tejas: 1, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [V(-4.6), D(-1.4), V(2), V(4.8)], a: [D(1.2), V(-4), V(4.6)], i: [V(-1.6)], r: [V(1.8)] });
      tab(e, false, -2.9, -4.42, 4.42, 0, [P(1.6)]), tab(e, false, 2.6, -4.42, 4.42, 0, [P(-2.4)]);
      const h = e.escalera(0, -2.2, 0.6, -1, -1, 1.0), m = en(e, 0), u = en(e, 1);
      mesaCon(e, 0, 0.8, 1.9, 4), m('aparador', 2.2, 3.4, -TURN), m('tapiz', 2.48, 0.6, -TURN, { y: e.F + 1 }), m('sillon', -4.7, -1.4, 0), m('televisor', -4.7, 2.9, PI), m('alfombra', -4.7, 0.6, 0), m('cocina', 6, -3.4, -TURN), m('heladera', 5.9, -2.2, -TURN), m('mesa', 4.6, 1.4, 0), m('estante', 3.1, 3.3, TURN), e.puesto(0, 4.8, 3.8, 0), e.suelto('papeles', -4, 1.8), e.luz(0.6, 1.4), e.luz(-4.6, 0), e.luz(4.6, 0);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-4.6, -1.4, 2, 4.8]), a: fila([-4, 1.2, 4.6]), i: [V(-1.6)], r: [B(1.4, 2.2, 0.5)] });
      tab(e, false, -2.9, -4.42, 4.42, 1, [P(2.4)]), tab(e, false, 2.6, -4.42, 4.42, 1, [P(2)]);
      u('cama', -5.1, -3.6, 0), u('ropero', -5.4, 4, PI), u('litera', 5.2, -3.8, PI), u('cama', 5.1, 3.6, PI), u('estante', 2.95, -1, TURN), u('banadera', 1.9, -3.4, 0), banio(e, 1, 0.2, -4), u('alfombra', -4.8, 0.4, 0), e.puesto(1, -1.4, 3.9, 0), e.suelto('ladrillos', 5.4, 1, 1), e.luz(-4.6, 0, 1), e.luz(4.6, 0, 1);
      e.losa(1);
      for (const k of [0, 1]) e.ambiente(k, -6.2, -3, -4.4, 4.4), e.ambiente(k, -2.8, 2.5, -4.4, 4.4), e.ambiente(k, 2.7, 6.2, -4.4, 4.4);
    }],
    // Casa con sala de música y biblioteca, tejado comido por un impacto.
    casaMusico: [{ pisos: 2, muro: 0xd5d9db, dentro: 0xd7d2dc, friso: [0x5d5468, 0.95], piso: [[5, 0x7d5638], [5, 0x8c6846]], postigos: 0x5a4a6b, puerta: 0x5a3a2c, tejas: 2, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [V(-4.6), V(-1.6), D(1.4), V(4.6)], a: [D(-1.6), V(-4.8), V(4)], i: [V(1.6)], r: [B(-1.4, 2.2)] });
      tab(e, false, -0.2, -4.42, 4.42, 0, [P(-3)]), tab(e, true, -0.8, -0.12, 6.22, 0, [P(4.4)]);
      const h = e.escalera(0, 0.4, 3.6, -1, -1, 1.0), m = en(e, 0), u = en(e, 1);
      m('piano', -5.7, 1.4, TURN), m('taburete', -4.9, 1.4, 0), m('sillon', -2, 3.4, -TURN), m('alfombra', -3.4, 1.6, 0.05), m('estante', -5.9, -2.6, TURN), m('estante', -4, -4.1, 0), m('estante', -2.6, -4.1, 0), m('ratona', -2.6, -1.4, 0), m('cuadro', -0.3, 1.6, -TURN, { y: e.F + 1.6, c: 1 }), m('aparador', 5.9, 2.4, -TURN), mesaCon(e, 0, 3.8, 2, 2), m('cocina', 0.6, -4, 0), m('heladera', 1.6, -4, 0), m('volcada', 4.6, -2.8, TURN), e.suelto('papeles', -3, 0.4), e.suelto('papeles', -4.4, 2.6), e.puesto(0, -1.6, 3.8, 0), e.luz(-3.4, 1), e.luz(3.4, 1.6), e.luz(3, -2.6);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-4.6, -1.6, 1.4, 4.6]), a: fila([-4.8, -1.6, 4]), i: [V(1.6)], r: [V(1.4)] });
      tab(e, true, -0.8, -6.22, 6.22, 1, [P(-3.4), P(3.2)]), tab(e, false, -0.6, -4.42, -0.88, 1);
      u('cama', -5, 3.6, 0), u('ropero', -2, -0.42, 0), u('escritorio', 4.6, 3.8, PI), u('estante', 5.9, 1.2, -TURN), u('cama', -5, -3.6, 0), u('banadera', 5.7, -3.2, 0), banio(e, 1, 3.4, -4), u('estante', -0.9, -2.4, -TURN), e.suelto('papeles', 4, 2.4, 1), e.puesto(1, 1.4 + 1.4, 3.9, 0), e.luz(-3, 2, 1), e.luz(-3, -3, 1);
      e.losa(1);
      for (const k of [0, 1]) e.ambiente(k, -6.2, -0.3, -4.4, 4.4), e.ambiente(k, -0.1, 6.2, -0.7, 4.4), e.ambiente(k, -0.1, 6.2, -4.4, -0.9);
    }],
    // Dos ambientes con el piso lleno de colchones: acá durmió un pelotón.
    casaChica: [{ muro: 0xd7cfba, dentro: 0xcfc9b4, piso: [17, 0xa79c88], postigos: 0x6b4f38, puerta: 0x6b4f38, tejas: 1, luz: 'lampara' }, (e) => {
      const L = e.hw - 0.28, W = e.hd - 0.28;
      e.cara(0, { f: [V(-2.9), D(0.6), V(3.2)], a: [D(-2), V(2.4)], i: [V(0.4)], r: [V(-1.6)] });
      tab(e, false, 1.9, -W, W, 0, [P(-1.2)]);
      const m = en(e, 0);
      for (const [a, b, g] of [[-3.6, -3, 0], [-3.7, 1.6, 0.1], [-1.2, 1, TURN]]) m('colchon', a, b, g);
      m('cocina', 0.6, -W + 0.4, 0), m('cajas', -L + 0.62, -0.6, TURN), m('mesa', -0.4, -1.2, 0.1), e.adentro('caja_ru', 3.6, -3, 0.1), m('ropero', L - 0.35, 1.6, -TURN), m('catre', 3.3, 3.2, 0, { cuerpo: [1.9, 0.46, 0.9] }), e.puesto(0, -2.9, W - 0.55, 0), e.suelto('casquillos', -1.6, 2.6), e.suelto('papeles', 0, 0.4), e.luz(-1.6, 0), e.luz(3.2, 0);
      e.losa(0), e.ambiente(0, -L, 1.8, -W, W), e.ambiente(0, 2, L, -W, W);
    }],
    // Casa con el taller de costura al frente.
    casaTaller: [{ muro: 0xc0a699, dentro: 0xdcd0c0, friso: [0x8a5a4a, 0.9], piso: [5, 0x94663f], postigos: 0x35505a, puerta: 0x35505a, tejas: 2, luz: 'lampara' }, (e) => {
      const L = e.hw - 0.28, W = e.hd - 0.28;
      e.cara(0, { f: [V(-3), D(0), V(3)], a: [D(2.4), V(-2)], i: [V(-1.8)], r: [B(1.6, 2)] });
      tab(e, true, -0.6, -L, L, 0, [P(-1.6)]);
      const m = en(e, 0);
      m('costura', -3.4, 2.6, PI), m('costura', -1.7, 2.9, PI + 0.2), m('perchero', -3.6, 0.4, 0), m('maniqui', 1.7, 0.6, -0.4), m('mesa_larga', 2.4, 2, 0, { s: 0.8 }), m('estante', 0.8, -0.3, 0), m('cama', L - 1.05, -W + 0.55, PI), m('cocina', -L + 0.4, -1.6, TURN), m('aparador', -L + 0.3, -3.2, TURN), m('mesa', -1, -3, 0), m('silla', -0.9, -2.1, 0.3), e.suelto('papeles', 0, 1.6), e.puesto(0, 3, W - 0.55, 0), e.luz(0, 1.6), e.luz(0, -2.6);
      e.losa(0), e.ambiente(0, -L, L, -0.5, W), e.ambiente(0, -L, L, -W, -0.7);
    }],
    // Galpón alto con entrepiso metálico, racks y pallets.
    deposito: [{ alto: 5.6, muro: 0xa5a59f, mat: 17, dentro: 0xaaa79d, piso: [17, 0x8f8b82], marco: 0x3f464a, puerta: 0x3f464a, cornisa: 0 }, (e) => {
      e.cara(0, { f: [{ c: -4, w: 3.6, y0: 0, y1: 3.6, t: 'p' }, D(4.4), V(8, 1.6, 2.6, 3.8)], a: [D(-7), ...fila([-2, 2, 6], 1.6, 3.2, 4.4, 0.9)], i: fila([-3, 3], 1.6, 3.2, 4.4, 0.9), r: [B(-3, 3, 0, 3)] });
      const m = en(e, 0);
      for (const [a, b] of [[-8, -4], [-8, -1.2], [-4.6, -5.4], [-1.4, -5.4], [1.8, -5.4]]) m('rack', a, b, abs(a) > 7 ? TURN : 0), m('rack', a, b, abs(a) > 7 ? TURN : 0, { y: e.F + 2.06 });
      e.adentro('pallet_cajones', -2.6, 0.4, 0.1), e.adentro('pallet_cajones', -1.2, 0.8, 0.5), e.adentro('contenedor', 2.4, -1.6, 0), e.adentro('batea_bidones', 8.6, 5.4, 0), e.adentro('caja_us', -7.6, 4.4, 0.2), e.adentro('pallet_cajones', 5.6, 3.6, 0), m('cajas', 8.8, 1.2, 0.2), e.puesto(0, 8, 6.4, 0);
      // Oficina en altura con su escalera de chapa.
      const y = e.F + 2.8;
      e.put(4, 7.2, y - 0.16, -4.8, 5.4, 0.16, 4.6, 0x6d7478, 'slab');
      for (let i = 0; i < 9; i++) e.put(4, 5.05, e.F + 0.28 * (i + 1) - 0.08, 1.35 - i * 0.3 - 0.75, 1.1, 0.08, 0.32, 0x6d7478, 'housefloor');
      e.baranda(4.55, y, -5, 0.06, 4), e.baranda(7.8, y, -2.55, 4.2, 0.06);
      for (const [a, b] of [[4.7, -6.8], [9.6, -2.7]]) e.put(0, a, e.F, b, 0.14, 2.64, 0.14, 0x565d60, 'metalbox');
      m('escritorio', 8, -6.2, 0, { y }), m('archivero', 9.8, -5, -TURN, { y }), prop3(e, 'casquillos', 6.6, -3.2, y);
      for (const z of [-5, -1.6, 1.8, 5.2]) e.put(0, 0, e.F + 5.1, z, 20.4, 0.24, 0.12, 0x565d60), (e.parts.at(-1).beam = true);
      e.luz(-4, 0), e.luz(5, 3), e.losa(0, [[-6, -2.6, -2.6, 0.4, true]]), e.techo(), e.letrero('DEPÓSITO', e.F + 4, 5, -4, 0x343b3e);
    }],
    // Cochera con la autobomba quemada, vestuario y dormitorio arriba.
    bomberos: [{ pisos: 2, alto: 3.9, muro: 0xab6961, dentro: 0xd8d2c6, friso: [0x8c2f28, 1.2], piso: [[17, 0x8f8b82], [5, 0x9c7550]], marco: 0xd8d2c6, puerta: 0x8c2f28 }, (e) => {
      e.cara(0, { f: [{ c: -6.6, w: 3.6, y0: 0, y1: 3.3, t: 'p' }, { c: -1.8, w: 3.6, y0: 0, y1: 3.3, t: 'p' }, D(4.6), V(8)], a: [D(-7), V(-2, 1.6, 2, 3), V(7)], i: [B(-2.6, 2.8)], r: [V(3), V(-3)] });
      tab(e, false, 1.6, -7.22, 7.22, 0, [P(4.8), P(-4.8)]), tab(e, true, -0.6, 1.68, 10.22, 0, [P(8)]);
      const h = [0].map(() => e.escalera(0, 2.3, 3.6, -1, -1)), m = en(e, 0), u = en(e, 1);
      e.adentro('camioneta_quemada', -6.4, 0.6, 0.06), e.adentro('caja_ru', -9.2, 5, 0), m('lockers', -0.6, -6.8, 0), m('lockers', -2.4, -6.8, 0), m('barricada', -1.8, 5.6, 0.1), e.adentro('bidon', -9.6, -6.2, 0), e.adentro('bidon', -8.9, -6.4, 0), m('rack', 1.1, 0, -TURN), e.suelto('casquillos', -2, 4);
      m('escritorio', 6.4, 4.4, PI), m('archivero', 9.8, 1.4, -TURN), m('banco_iglesia', 6, 0.1, 0), m('lockers', 4.4, -6.8, 0), m('lockers', 6.2, -6.8, 0), m('lavabo', 9.8, -3, -TURN), m('inodoro', 9.7, -5.2, -TURN), e.puesto(0, 8, 6.5, 0), e.suelto('papeles', 5.4, 3), e.luz(-5, 0), e.luz(6, 4), e.luz(6, -4);
      e.losa(0, [...h, [-4.4, -1.6, -3, -0.4, true]]);
      e.cara(1, { f: fila([-8, -5, -2, 1, 4.6, 8]), a: fila([-7, -2, 3, 7]), i: [V(3), V(-3)], r: [V(3), V(-3)] });
      tab(e, false, 3.4, -7.22, 7.22, 1, [P(-5)]);
      for (const z of [-5.6, -3.6, 1, 3.4]) u('litera', -9.1, z, 0);
      u('mesa_larga', -2.4, 3.4, 0), sillas(e, 1, -2.4, 3.4, [[-0.8, -0.9, PI], [0.6, -0.9, PI], [0.2, 0.9, 0]]), u('cocina', 9.8, -6, -TURN), u('heladera', 9.7, -4.6, -TURN), u('mesa', 7, -3.4, 0), u('sillon', 6.6, 2.6, 0), u('televisor', 6.6, 6.2, PI), u('pesas', -5.4, 5.6, 0), e.puesto(1, 1, 6.5, 0), e.puesto(1, -5, 6.5 - 1.2, 0), e.luz(-4, 2, 1), e.luz(7, 0, 1);
      e.losa(1), e.techo(), e.letrero('BOMBEROS', e.F + 3.62, 5.6, -4.2, 0x5a1f1c), e.afuera('tanque_techo', 6, -4, 0, { y: e.top });
      e.ambiente(0, 1.7, 10.2, -0.5, 7.2), e.ambiente(0, 1.7, 10.2, -7.2, -0.7), e.ambiente(1, 3.5, 10.2, -7.2, 7.2);
    }],
    // Dos aulas y dirección abajo; arriba, laboratorio y otra aula con el techo abierto.
    escuela: [{ pisos: 2, alto: 3.4, muro: 0xdbc197, dentro: 0xe4dfc9, friso: [0x7f9a6a, 1.25], piso: [[19, 0xa09276], [19, 0x948974]], marco: 0x5c6b4a, puerta: 0x5c6b4a }, (e) => {
      e.cara(0, { f: [V(-9.4, 1.6), V(-6.6, 1.6), D(-2, 1.9), V(3, 1.6), V(6, 1.6), V(9, 1.6)], a: [V(-8, 1.6), D(-2), V(3, 1.6), V(8, 1.6)], i: [B(1, 2.6)], r: [V(3), V(-3)] });
      tab(e, false, -4.4, -7.72, 7.72, 0, [P(3.6), P(-5)]), tab(e, false, 0.4, -7.72, 7.72, 0, [P(5.4), P(-5.4)]), tab(e, true, 0, 0.48, 11.22, 0, [P(9.6)]), tab(e, true, -1.6, -11.22, -4.48, 0, [P(-6)]);
      const h = e.escalera(0, -3.75, 1.8, -1, -1), m = en(e, 0), u = en(e, 1);
      for (const x of [2.6, 4.4, 6.2, 8]) for (const z of [2, 3.6, 5.2]) (x === 6.2 && z === 2) || m('pupitre', x, z, TURN + (rnd() - 0.5) * 0.3);
      m('pizarron', 0.52, 2.6, TURN, { y: e.F + 0.9 }), m('escritorio', 1.4, 4.4, -TURN);
      for (const x of [-9.8, -8, -6.4]) for (const z of [2.6, 4.4]) m('pupitre', x, z, PI + (rnd() - 0.5) * 0.4);
      m('pizarron', -8, 7.6, PI, { y: e.F + 0.9 }), m('estante', -10.9, -4, TURN), m('estante', -10.9, -5.6, TURN), m('mesa_larga', -7.6, -5, 0), sillas(e, 0, -7.6, -5, [[-0.8, -0.9, PI], [0.6, 0.9, 0]]), m('barricada', -2, 5.6, 0.1), m('lockers', 0.1, 0.8, -TURN), m('lockers', 0.1, 2.6, -TURN), m('escritorio', 4, -5.4, 0), m('archivero', 1, -7.2, 0), m('sillon', 8.8, -6.6, 0), banio(e, 0, 10.4, -1.2, PI), e.suelto('papeles', 5, 4.4), e.suelto('papeles', -8, 3.4), e.suelto('papeles', -2, 2), e.puesto(0, 9, 7.1, 0), e.luz(5, 4), e.luz(-8, 3), e.luz(-2, 4), e.luz(5, -4);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-9.4, -6.6, -2, 3, 6, 9], 1.6), a: fila([-8, -2, 3, 8], 1.6), i: [V(3), V(-3)], r: [B(2, 3, 0.4)] });
      tab(e, false, -4.4, -7.72, 7.72, 1, [P(4.6), P(-5)]), tab(e, false, 0.4, -7.72, 7.72, 1, [P(3)]);
      u('mesa_larga', -8, 4, 0), u('mesa_larga', -8, 0.8, 0), u('vitrina', -10.9, -3, TURN), u('vitrina', -10.9, 2.4, TURN), u('taburete', -7, 2.4, 0), u('taburete', -9, 2.4, 0), u('lavabo', -8, -7.4, 0), u('lavabo', -7, -7.4, 0), u('pizarron', 0.52, -4.2, TURN, { y: e.piso(1) + 0.9 });
      for (const x of [3.4, 5.4, 7.4]) for (const z of [-5.6, -3.8]) u('pupitre', x, z, -TURN + (rnd() - 0.5) * 0.5);
      u('barricada', 5.6, 6.2, 0), e.puesto(1, 3, 7.1, 0), e.puesto(1, -9.4, 7.1 - 0.1, 0), e.suelto('papeles', 6, 1, 1), e.suelto('ladrillos', 9, 1.4, 1), e.luz(-8, 0, 1), e.luz(4, -5, 1);
      e.losa(1, [[7, 10.4, 0.2, 3.6, true]]), e.techo(), e.letrero('ESCUELA N.º 12', e.F + 3.42, 6, -2, 0x3f4b30);
      for (const k of [0, 1]) e.ambiente(k, -11.2, -4.5, -7.7, 7.7), e.ambiente(k, -4.3, 0.3, -7.7, 7.7), e.ambiente(k, 0.5, 11.2, 0.1, 7.7), e.ambiente(k, 0.5, 11.2, -7.7, -0.1);
    }],
    // Correo: salón de atención, clasificación con sacas y oficinas arriba.
    correo: [{ pisos: 2, alto: 3.4, muro: 0xc4b9a4, mat: 3, dentro: 0xd8d6c9, friso: [0x37536b, 1.25], piso: [[19, 0x988e79], [5, 0x8c6846]], marco: 0x37536b, puerta: 0x37536b }, (e) => {
      e.cara(0, { f: [V(-9, 1.6), V(-6, 1.6), V(-3, 1.6), D(2, 1.9), V(6.6, 1.6), V(9.4, 1.6)], a: [V(-8, 1.6), V(-3, 1.6), D(2), V(8, 1.6)], i: [V(3), V(-3)], r: [B(1, 2.6)] });
      tab(e, false, 4.4, -7.72, 7.72, 0, [P(3.6), P(-5)]), tab(e, true, -1.2, -11.22, 4.32, 0, [P(-9.6), P(0)]);
      const h = e.escalera(0, 3.75, 1.8, -1, 1), m = en(e, 0), u = en(e, 1);
      [-7.4, -4.9, -2.4].forEach((x) => m('mostrador', x, 2.2, 0)), [-7.4, -4.4, -1.4].forEach((x) => m('estante', x, -0.9, 0)), m('banco_iglesia', -8, 6.6, PI), m('escritorio', -6, 0.8, 0), m('barricada', 0.6, 5.4, 0.1), m('bolsas', -10, -4, 0.3), m('bolsas', -9, -3.6, 1.3), e.put(null, -9.5, e.F, -3.8, 1.9, 0.7, 0.9, 0, 'housecover'), m('rack', -5, -6.9, 0), m('rack', -7.4, -6.9, 0), m('mesa_larga', -4.4, -4, 0), m('cajas', 1.4, -4.4, 0.3), m('cajas', -1.4, -6.8, 0), e.suelto('papeles', -4, 4), e.suelto('papeles', -6.6, -4.6), e.suelto('papeles', -2, -3);
      m('gondola', 8, -2, 0), m('archivero', 10.8, -5.6, -TURN), m('archivero', 10.8, -5, -TURN), m('escritorio', 8, -5.4, 0), m('estante', 6.4, -7.4, 0), m('volcada', 8.2, 4.6, 0), e.puesto(0, 6.6, 7.1, 0), e.luz(-6, 4), e.luz(1, 4), e.luz(-5, -4), e.luz(8, 1);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-9, -6, -3, 2, 6.6, 9.4], 1.6), a: fila([-8, -3, 2, 8], 1.6), i: [B(2, 3, 0.4)], r: [V(3), V(-3)] });
      tab(e, false, 4.4, -7.72, 7.72, 1, [P(4.6), P(-5)]), tab(e, false, -3.4, -7.72, 7.72, 1, [P(0)]);
      for (const [a, b] of [[-0.6, 5], [-0.6, 0], [-0.6, -5]]) u('escritorio', a, b, PI + (rnd() - 0.5) * 0.4), u('silla', a, b + 1, 0.2);
      u('centralita', 9.8, 0, -TURN), u('centralita', 9.8, -2.4, -TURN), u('escritorio', 7.6, 5, PI), u('archivero', 4.9, -2, TURN), u('estante', -11, -4, TURN), u('estante', -11, -5.6, TURN), u('mesa_larga', -7.4, -3.8, 0), u('barricada', -6.8, 6.2, 0), e.puesto(1, -9 + 0.2, 7, 0), e.puesto(1, 9.4, 7, 0), e.suelto('papeles', 0.6, 2.4, 1), e.suelto('ladrillos', -9, 1.6, 1), e.luz(0, 2, 1), e.luz(8, -4, 1);
      e.losa(1, [[-10.4, -7, 0.2, 3.6, true]]), e.techo(), e.letrero('CORREO', e.F + 3.42, 4.4, 2, 0x1f3547), e.afuera('antena_tv', 7, -5, 0, { y: e.top });
      for (const k of [0, 1]) e.ambiente(k, -11.2, 4.3, -1.1, 7.7), e.ambiente(k, -11.2, 4.3, -7.7, -1.3), e.ambiente(k, 4.5, 11.2, -7.7, 7.7);
    }],
    // Taller mecánico con un auto a medio desarmar y otro en la fosa.
    taller: [{ alto: 4, muro: 0x969a98, mat: 17, dentro: 0xa8aaa2, friso: [0x47606b, 1.4], piso: [17, 0x7d7a72], marco: 0x3f464a, puerta: 0x3f464a }, (e) => {
      e.cara(0, { f: [{ c: -3.8, w: 3.8, y0: 0, y1: 3.2, t: 'p' }, D(3), V(5.8)], a: [D(-5.4), V(0, 1.6, 2, 3), V(5)], i: [V(1, 1.6, 2, 3)], r: [B(-2.6, 2.2)] });
      tab(e, false, 1.8, -5.52, 5.52, 0, [P(1.2)]);
      const m = en(e, 0);
      e.adentro('sedan', -3.8, 0.2, 0.03), e.adentro('taller', -2.2, -5, 0), m('neumaticos', 0.8, -3.8, 0, { cuerpo: [1.4, 0.95, 1.1] }), m('neumaticos', -6.4, 3.8, 0.4, { cuerpo: [1.4, 0.95, 1.1] }), m('rack', 1.4, -1.8, -TURN), m('tambor', 0.6, -5.1, 0, { c: 0x4b6e74, cuerpo: [0.58, 0.88, 0.58] }), m('escritorio', 5, 2.6, PI), m('archivero', 6.8, 0.6, -TURN), m('estante', 2.2, -3.6, TURN), m('vitrina', 4.6, -5.2, 0), e.puesto(0, 5.8, 4.8, 0), e.suelto('papeles', 4.4, 1), e.suelto('casquillos', -1, 3), e.luz(-3, 1), e.luz(4.6, 0);
      e.losa(0), e.techo(), e.letrero('TALLER', e.F + 3.5, 4, -3.8, 0x2f3a40), e.ambiente(0, -7.2, 1.7, -5.5, 5.5), e.ambiente(0, 1.9, 7.2, -5.5, 5.5);
    }],
    // Carnicería y frigorífico con reses colgadas.
    carniceria: [{ alto: 3.6, muro: 0xdbd9d4, dentro: 0xeceeea, friso: [0xb7c4c6, 1.8], piso: [19, 0xadaa9d], marco: 0x8c2f28, puerta: 0x8c2f28 }, (e) => {
      e.cara(0, { f: [S(-4.4, 3.4), D(-1), S(2, 2.6, 0.6), V(5.6)], a: [D(4), V(-4, 1, 1.8, 2.6)], i: [], r: [B(2.4, 2.2), V(-3)] });
      tab(e, true, -0.8, -7.22, 7.22, 0, [P(0), P(5.4)]), tab(e, false, 1.6, -5.52, -0.88, 0, [P(-4)]);
      const m = en(e, 0);
      m('vitrina_fria', -5.2, 1.6, 0), m('vitrina_fria', -2.9, 1.6, 0), m('mesa', -4, 0, 0), m('heladera', -6.8, -0.3, 0), m('gondola', 4, 2, TURN), m('barricada', 1.6, 4.2, 0.05), e.puesto(0, 5.6, 4.8, 0);
      for (let i = 0; i < 6; i++) m('res', -6 + (i % 3) * 2.4, -2.2 - (i > 2 ? 2 : 0), i, { y: e.F + 0.55, cuerpo: [0.42, 1.5, 0.36] });
      for (const z of [-2.2, -4.2]) e.put(0, -2.8, e.F + 2.24, z, 8.6, 0.06, 0.06, 0x7c8386);
      m('mesa_larga', 4.6, -2.4, 0, { s: 0.85 }), m('rack', 6.9, -4, -TURN), m('cajas', 2.4, -4.8, 0.2), e.suelto('casquillos', 0, 2.6), e.luz(-3, 2.6), e.luz(4, 2.6), e.luz(-3, -3), e.luz(4.6, -3);
      e.losa(0), e.techo(), e.letrero('CARNICERÍA', e.F + 2.66, 5, -2, 0x6e1f1d), e.toldo(-4.4, e.F + 2.78, 3.8, 0x9c3b30), e.ambiente(0, -7.2, 7.2, -0.7, 5.5), e.ambiente(0, -7.2, 1.5, -5.5, -0.9), e.ambiente(0, 1.7, 7.2, -5.5, -0.9);
    }],
    lavadero: [{ alto: 3.4, muro: 0xb7c8ce, dentro: 0xe0e9ea, friso: [0x5b93a3, 1.3], piso: [19, 0xa5a79d], marco: 0xd8dcd8, puerta: 0xd8dcd8 }, (e) => {
      e.cara(0, { f: [S(-3.6, 3), D(0), S(3.6, 3, 0.4)], a: [D(3), V(-3)], i: [V(1)], r: [B(1.6, 2)] });
      tab(e, true, -2.2, -5.72, 5.72, 0, [P(2.4)]);
      const m = en(e, 0);
      for (let i = 0; i < 6; i++) m('lavarropas', -5.2 + i * 0.72, -1.76, 0);
      for (let i = 0; i < 4; i++) m('lavarropas', -5.3, 0 + i * 0.74, TURN);
      for (let i = 0; i < 3; i++) m('lavarropas', -1.8, 0.8 + i * 0.72, TURN);
      m('banco_iglesia', 2.6, 1.4, TURN), m('mostrador', 4.2, -0.8, 0), m('barricada', -3.4, 4.2, 0.1), m('perchero', -3.6, -3.4, 0), m('rack', -5.3, -4.2, TURN), m('cajas', 4.6, -4.4, 0.2), e.puesto(0, 3.6, 4.6, 0), e.suelto('papeles', 0.6, 2.6), e.luz(-3, 1.4), e.luz(3, 1.4), e.luz(0, -3.6);
      e.losa(0), e.techo(), e.letrero('LAVADERO', e.F + 2.66, 4.4, 0, 0x2f5866), e.ambiente(0, -5.7, 5.7, -2.1, 5.1), e.ambiente(0, -5.7, 5.7, -5.1, -2.3);
    }],
    gimnasio: [{ alto: 4, muro: 0x846c63, dentro: 0xb9a78f, friso: [0x3b2d28, 1.4], piso: [5, 0x9c7550], marco: 0x2c2624, puerta: 0x2c2624 }, (e) => {
      e.cara(0, { f: [V(-3.8, 1.6), D(0), V(3.8, 1.6)], a: [D(-3), V(2, 1.6, 2, 3)], i: [B(1.6, 2.2)], r: [V(0, 1.6, 2, 3)] });
      const m = en(e, 0);
      // El cuadrilátero, con sus sogas.
      e.put(22, -1.2, e.F, -1.4, 5, 0.28, 5, 0xb8b2a0, 'housefloor');
      for (const [a, b] of [[-3.6, -3.8], [1.2, -3.8], [-3.6, 1], [1.2, 1]]) e.put(0, a, e.F + 0.28, b, 0.1, 1.25, 0.1, 0x8c2f28, 'metalbox');
      for (const y of [0.55, 0.9, 1.25]) for (const s of [-1, 1]) e.put(22, -1.2, e.F + 0.28 + y, -1.4 + s * 2.4, 4.8, 0.035, 0.035, 0xd8d2c6), e.put(22, -1.2 + s * 2.4, e.F + 0.28 + y, -1.4, 0.035, 0.035, 4.8, 0xd8d2c6);
      for (const z of [-3.6, -2, -0.4]) m('bolsa_box', 3.4, z, 0, { y: e.F + 0.7 });
      m('pesas', 4.6, 2.4, 0), m('pesas', -4.6, 3.4, 0.1), m('lockers', 5.3, -4, -TURN), m('barricada', 2, 3.6, 0), m('banco_iglesia', -2.6, 2.6, 0), e.puesto(0, -3.8, 4.6, 0), e.suelto('casquillos', 0.4, 3), e.luz(-1.2, -1.4), e.luz(3.4, 2), e.luz(-3.4, 3);
      e.losa(0, [[1.4, 3.6, 0.6, 2.8, true]]), e.techo(), e.letrero('CLUB DE BOX', e.F + 2.7, 4.6, 0, 0x2c2624), e.ambiente(0, -5.7, 5.7, -5.1, 5.1);
    }],
    // Quedó la mitad: tres paredes, un entrepiso colgando y una rampa de escombros para subir.
    ruinaAlta: [{ pisos: 2, ruina: 1, muro: 0xcbbca7, dentro: 0xc9c2ad, friso: [0x7d9aa0, 1.1], piso: [[17, 0x9a9488], [5, 0x7d5a3c]], cornisa: 0 }, (e) => {
      e.cara(0, { f: [V(-4.6), D(-1.6, 1.45, true), B(3.4, 4)], a: [V(-4), D(0.6, 1.45, true), V(4.4)], i: [V(0)], r: [B(1, 3.4)], r1: { tope: quebrada(2.6, 0.7, 3) } });
      tab(e, false, -0.4, -5.52, 5.52, 0, [P(2.6), P(-3.4)]);
      const m = en(e, 0), u = en(e, 1);
      m('sillon', -5, -3.6, 0), m('estante', -6.6, 2.4, TURN), m('volcada', 1.4, -3.6, 0.2), e.puesto(0, -4.6, 4.8, 0), e.suelto('papeles', -3.4, 0.6), m('escombros', 4.4, -3.8, 1, { s: 1.3, c: 0xb3a28a });
      for (let i = 0; i < 10; i++) e.put(17, 5.6 - i * 0.42, e.F, 1.2 + 0.5 * sin(i), 0.44, 0.29 * (i + 1), 2.2, i % 2 ? 0x9d9484 : 0xa89e8c, 'piedra', { rugoso: 1 });
      e.losa(0, mordida(0.9, 7.2, -5.9, 5.9, 5, 1));
      e.cara(1, { f: [V(-4.6), V(-1.6)], a: [V(-4), V(0.6)], i: [V(0)], r: [], f1: { tope: (x) => max(0, 2.9 - max(0, x + 1) * 0.8 + 0.3 * sin(x * 4)) }, a1: { tope: (x) => max(0, 2.9 - max(0, x + 2) * 0.55 + 0.3 * sin(x * 3)) }, r1: { tope: () => 0 } });
      u('banadera', -6.2, -3.6, 0), banio(e, 1, -4.6, -5), u('cama', -5.4, 4.8, 0), u('volcada', -1.8, 2.6, 0), e.puesto(1, -1.8, 4.7, 0), e.suelto('ladrillos', -0.6, -2, 1), e.suelto('ladrillos', -2, 0.6, 1), prop3(e, 'viga', 2, 2.4, e.F + 1.4), prop3(e, 'hierros', 1.2, -2, e.piso(1));
    }],
    // Solo la planta baja y pedazos de la de arriba; el patio quedó a la vista.
    ruinaBaja: [{ ruina: 1, muro: 0xbabbb3, dentro: 0xd0c9b8, friso: [0xa9805a, 1.1], piso: [19, 0x877d6a], cornisa: 0 }, (e) => {
      e.cara(0, { f: [V(-4.8), B(-0.6, 3.2), V(4.6)], a: [V(-4), D(2, 1.45, true)], i: [V(-2)], r: [V(1)], f1: { tope: quebrada(1.0, 3.2, 1) }, a1: { tope: quebrada(3.0, 1.2, 4) }, i1: { tope: quebrada(1.8, 1.2, 2) } });
      e.pared(false, 1.2, -5.52, 5.52, 0, [P(-2.4)], { ext: false, tope: quebrada(2.8, 1.4, 5) }), e.pared(true, 0.6, -6.72, 1.12, 0, [P(-3)], { ext: false, tope: quebrada(1.2, 2.6, 6) });
      const m = en(e, 0);
      m('cocina', 6.3, -4.4, -TURN), m('heladera', 6.3, -3.2, -TURN), m('mesa', 4, -2, 0.3), m('banadera', -6.2, -3.8, 0), m('inodoro', -4.8, -5, 0), m('colchon', -4.6, 3, 0.5), m('volcada', 4, 3.4, 0), m('estante', 1.6, 3.6, TURN), e.puesto(0, 4.6, 4.8, 0), e.puesto(0, -4.8, 4.8, 0);
      for (const [a, z] of [[-1.6, -2.6], [3, 1], [-3, 4.4]]) m('escombros', a, z, a, { s: 1.2, c: 0xb0a896 }), e.put(null, a, e.F, z, 1.5, 0.4, 1.1, 0, 'piedra'), m('viga', a + 0.8, z + 0.5, z, { y: e.F + 0.25 });
      e.suelto('ladrillos', 0, 2.4), e.suelto('ladrillos', 2.4, -3.6), e.suelto('papeles', -4, 2);
    }],
    // Biblioteca: laberinto de estantes y sala de lectura; arriba, archivo.
    biblioteca: [{ pisos: 2, alto: 3.4, muro: 0xa89782, mat: 3, dentro: 0xd9cfb6, friso: [0x5b3f2a, 1.2], piso: [[5, 0x7d5638], [5, 0x8c6846]], puerta: 0x3f2c1e, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [V(-5.4, 1.4), V(-2.6, 1.4), D(1, 1.7), V(5, 1.4)], a: [D(-5), V(0, 1.4), V(5, 1.4)], i: [V(2)], r: [B(-2, 2.4)] });
      const h = e.escalera(0, 6.67, 4.6, -1, 1), m = en(e, 0), u = en(e, 1);
      for (const x of [-5.4, -3.2, -1]) for (const z of [-3.6, -1.9]) m('estante', x, z, 0), m('estante', x, z - 0.42, PI);
      m('estante', 2.6, -3, TURN), m('estante', 3.04, -3, -TURN), m('estante', 2.6, -4.6, TURN), m('estante', 3.04, -4.6, -TURN), m('mesa_larga', -4, 2, 0), sillas(e, 0, -4, 2, [[-0.9, -0.9, PI], [0.7, -0.9, PI], [-0.4, 0.9, 0], [0.9, 0.95, 0.2]]), m('mostrador', 3, 0.8, 0), m('escritorio', 3.2, -0.6, 0), e.suelto('papeles', -2, 0.6), e.suelto('papeles', 1, 2.6), e.puesto(0, 4 + 0.2, 4.8, 0), e.luz(-3.6, 2), e.luz(3, 2), e.luz(-2, -3);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-5.4, -2.6, 1, 4.4], 1.4), a: fila([-5, 0, 5], 1.4), i: [B(0, 2.4, 0.4)], r: [V(-3)] });
      tab(e, false, 1.2, -5.52, 5.52, 1, [P(3)]);
      for (const z of [-4.6, -2.8, -1]) u('archivero', 1.7, z, TURN), u('archivero', 1.7, z - 0.55, TURN);
      u('mesa_larga', 4, -3.4, TURN), u('estante', -6.9, -4, TURN), u('estante', -3, -5.2, 0), u('estante', -1.4, -5.2, 0), u('sillon', -3.6, 1.6, PI), u('alfombra', -3.6, 0.2, 0), u('barricada', -2.4, 4.6, 0), e.puesto(1, 1.9 + 0.6, 4.8, 0), e.suelto('papeles', -3, -2, 1), e.suelto('ladrillos', -5.6, 0.6, 1), e.luz(-3, -2, 1), e.luz(4, 0, 1);
      e.losa(1), e.techo(), e.letrero('BIBLIOTECA', e.F + 3.42, 5, 0, 0x2f2118);
      for (const k of [0, 1]) e.ambiente(k, -7.2, 7.2, -5.5, 5.5);
    }],
    // Casa tomada como cuartel: cuchetas, mapas y munición.
    cuartel: [{ pisos: 2, alto: 3.4, muro: 0x979581, dentro: 0xbdb89c, friso: [0x59603f, 1.2], piso: [[17, 0x99937f], [5, 0x8c6846]], puerta: 0x4a4f36, luz: 'lampara' }, (e) => {
      e.cara(0, { f: [V(-5), D(-1.4, 1.7), V(2.4), V(5.4)], a: [D(3), V(-4), V(6)], i: [B(-1.6, 2.4)], r: [V(1.6)] });
      tab(e, true, -0.4, -7.22, 7.22, 0, [P(-2.6), P(4.4)]);
      const h = e.escalera(0, -6.67, 4.8, -1, -1), m = en(e, 0), u = en(e, 1);
      e.adentro('mesa_mando', 3.4, 2.2, PI), e.adentro('caja_us', 6.4, 0.6, 0), e.adentro('caja_ru', 6.4, 1.8, 0.2), m('radio', 0.6, 0.1, 0), m('barricada', -4, 4.6, 0.1), m('rack', 0, -5.1, 0), e.adentro('arsenal', -6.2, -5, 0), e.adentro('pallet_cajones', -3.4, -3.6, 0.2), m('litera', 1.6, -1.2, 0), m('cocina', 6.7, -4.6, -TURN), m('mesa', 5, -2.6, 0), e.puesto(0, 5.4, 4.8, 0), e.suelto('casquillos', 2, 3.8), e.suelto('papeles', 1, 1.4), e.luz(2, 2), e.luz(0, -3);
      e.losa(0, [h]);
      e.cara(1, { f: fila([-5, -1.4, 2.4, 5.4]), a: fila([-4, 1, 6]), i: [V(-3)], r: [V(1.6), V(-3)] });
      tab(e, false, 0.4, -5.52, 5.52, 1, [P(-1)]);
      for (const [a, z] of [[6, 4.4], [6, 2.4], [6, -4.6], [3, -4.8]]) u('litera', a, z, PI);
      u('mesa_larga', -3.4, 1.4, TURN), sillas(e, 1, -3.4, 1.4, [[-0.9, -0.7, -TURN], [0.9, 0.6, TURN]]), u('estante', -6.9, -4, TURN), banio(e, 1, -2.4, -5.1), u('banadera', -4.6, -4.4, 0), e.puesto(1, -1.4, 4.8, 0), e.puesto(1, 2.4, 4.8, 0), e.suelto('casquillos', -2, 3.4, 1), e.luz(-3, 1, 1), e.luz(4, 0, 1);
      e.losa(1, [[-3.4, -1.2, -3, -0.8, true]]), e.techo(), e.afuera('antena', 4, -2, 0, { y: e.top }), e.afuera('bolsas_recto', -2, 4.4, 0, { y: e.top }), e.afuera('bolsas_recto', 1.6, 4.4, 0, { y: e.top });
      for (const k of [0, 1]) e.ambiente(k, -7.2, 7.2, -0.3, 5.5), e.ambiente(k, -7.2, 7.2, -5.5, -0.5);
    }],
  };
  function prop3(e, k, a, b, y) {
    e.mueble(k, a, b, rnd() * 6, { y: y + 0.014, cuerpo: null });
  }
}
