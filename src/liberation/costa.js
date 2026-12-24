// Lo que va encima del terreno del istmo: bases, puertos, ciudad, pueblos, cuarteles, chacras, bosques y rocas.
// Lo llama map.js una sola vez, en el servidor y en cada jugador, y siempre arma lo mismo (azar con semilla).
// Todo se pone de a pares, girado media vuelta: los dos bandos encuentran los mismos reparos a la misma distancia.
import { PROPS } from '../props-liberation.js';
import { sectors, roadLines, build, shore, lakeAt, slope, forest, urbano, waterAt, lakes, fbm, lotes, enLote } from './terreno.js';
const { abs, min, max, hypot, sin, cos, atan2, round, floor, ceil, PI } = Math;
const TURN = PI / 2;
// Material de la pieza -> qué es para las balas, los pasos y los choques.
const KIND = { metal: 'metalbox', hormigon: 'housewall', tierra: 'housewall', madera: 'housecover', tela: 'lona', goma: 'housecover', plastico: 'housecover' };
// Lo que un blindado aplasta al pasar.
const CRUSH = new Set(['pallet_cajones', 'caja_us', 'caja_ru', 'bidon', 'carpa_chica', 'bolsas_recto', 'bolsas_curva', 'concertina', 'mesa_mando', 'arsenal', 'taller', 'sanitario', 'boyarines', 'redes_pesca', 'cajones_pescado', 'trampa_langosta', 'cartel_calle', 'cartel_pare', 'banco_plaza', 'cesto', 'contenedor_basura', 'puesto_frutas', 'puesto_telas', 'buzon', 'fardos', 'tranquera', 'alambrado', 'cerco_tablas', 'lena', 'red_camuflaje', 'farol_plaza', 'bebedero', 'bote_goma', 'parada_colectivo']);
// Tramos que se empalman: se tocan en las puntas.
const CHAIN = new Set(['hesco_recto', 'concertina', 'alambrado', 'cerco_tablas', 'muelle_tramo', 'barrera_hormigon']);
export function poblar(map) {
  build();
  const { height, clear, solids, library, add, house, drums, barrier, roadDistance, bases, points, soil, seeded, piers, depots, obras } = map,
    rnd = seeded(20482048);
  const at = (id) => sectors.find((s) => s.id === id);
  const calzada = (x, z) => roadDistance(x, z) - 2.6; // al borde del camino; negativo encima
  const both = (f) => (f(1), f(-1));
  // Los lotes de las obras quedan libres: nada de lo que se pone después puede caer adentro (se miran las puntas y el centro).
  const pisaLote = (x, z, w, d) => [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => enLote(x + (a * w) / 2, z + (b * d) / 2, 0.4));
  // Pone un objeto de la biblioteca. free: no mira si el lugar está ocupado; way: metros que deja libres al camino.
  function poner(k, x, z, giro = 0, { y, free = false, way = 0.6, color } = {}) {
    const p = PROPS[k],
      c = cos(giro),
      s = sin(giro),
      [a, , b] = p.medidas,
      w = abs(c) * a + abs(s) * b,
      d = abs(s) * a + abs(c) * b;
    if (!free) {
      if (pisaLote(x, z, w, d)) return null;
      if (y === undefined && (height(x, z) < waterAt(x, z) + 0.4 || calzada(x, z) < min(6, min(w, d) / 2) + way)) return null;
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
  // Una construcción chica de las que ya había (galpón, contenedor, bolsas), con lugar para el camino.
  const obra = (kind, x, z, w, d, h, v = 0, pad = 0.4) => !pisaLote(x, z, w, d) && calzada(x, z) > min(w, d) / 2 + 1 && height(x, z) > waterAt(x, z) + 0.5 && add(kind, x, z, w, d, h, v, pad);
  const casa = (x, z, w, d, floors, style) => !pisaLote(x, z, w, d) && calzada(x, z) > max(w, d) / 2 + 1.6 && calzada(x - w / 2, z - d / 2) > 1.4 && calzada(x + w / 2, z + d / 2) > 1.4 && calzada(x - w / 2, z + d / 2) > 1.4 && calzada(x + w / 2, z - d / 2) > 1.4 && height(x, z) > waterAt(x, z) + 1 && house(x, z, w, d, floors, style);

  // ---------- Bases en la costa ----------
  both((f) => {
    const team = f > 0 ? 0 : 1,
      B = bases[team],
      us = team === 0;
    // (a, b): a hacia el frente, b de costado, ya girado para cada bando.
    const p = (k, a, b, g = 0, o) => poner(k, B.x + a * f, B.z + b * f, g + (f < 0 ? PI : 0), o);
    for (const b of [-46, -34]) p('carpa_grande', -26, b, TURN), p('carpa_grande', -42, b, TURN);
    p('mesa_mando', -31, 31, PI), p('red_camuflaje', -31, 31), p('arsenal', -17, -22, PI, { way: 0 }), p('arsenal', -21, -22, PI, { way: 0 }), p('taller', -14, 28, 0), p('antena', -38, 40), p('generador', -41, 34);
    p(us ? 'mastil_us' : 'mastil_ru', -22, 16, 0);
    p('helipuerto', -30, 66), p('tanque_combustible', -14, 58, 0), p('batea_bidones', -10, 54), p('torre_luz', -17, 75, PI), p('torre_luz', -17, -58), p('torre_luz', 24, 40, PI);
    p('tanque_agua', -50, -22), p('sanitario', -50, -27, TURN), p('sanitario', -50, -29, TURN), p('sanitario', -50, -31, TURN);
    // Depósito del puerto: contenedores, bateas y cajones que bajan de los barcos.
    for (const [a, b, g] of [[-52, 2, 0], [-52, 9, 0], [-55.2, 2, 0], [-55.2, 9, 0], [-49, -8, TURN], [-56, -11.5, TURN], [-46, 18, TURN]]) p('contenedor', a, b, g);
    p('contenedor_abierto', -42, 6, 0);
    for (let i = 0; i < 9; i++) p(i % 3 ? 'pallet_cajones' : us ? 'caja_us' : 'caja_ru', -36 + (i % 3) * 2.1, 2 + floor(i / 3) * 2.2, i * 0.4);
    // Muralla del frente, con pasos para las tres salidas.
    for (const [a, b, g] of [[62, -34, TURN], [62, -22, TURN], [62, 16, TURN], [62, 28, TURN], [54, -52, 0.8], [54, 46, -0.8], [30, -74, 0], [-6, -84, 0], [30, 84, 0]])
      for (let i = -1; i <= 1; i++) p('hesco_recto', a + cos(g) * i * 3.3, b - sin(g) * i * 3.3, g);
    p('torre_vigilancia', 55, -30, -TURN), p('torre_vigilancia', 55, 24, -TURN), p('torre_vigilancia', -8, -78, 0), p('nido_ametralladora', 68, -14, -TURN), p('nido_ametralladora', 68, 8, -TURN);
    for (const b of [-18, 12]) p('barrera_hormigon', 72, b, 0), p('erizo', 76, b + 4), p('erizo', 78, b - 1, 0.6);
    for (let i = 0; i < 7; i++) p('concertina', 70, 18 + i * 3.1, TURN);
    // Puerto: muelle que entra en el agua, grúa y embarcaciones.
    let edge = -40;
    while (shore(B.x + edge * f, B.z) > 6 && edge > -130) edge--;
    for (let i = 0; i < 9; i++) p('muelle_tramo', edge + 2 - i * 6, 0, TURN, { y: 0, free: true });
    p('muelle_punta', edge + 2 - 54.1, 0, TURN, { y: 0, free: true });
    piers[team] = { x: B.x + (edge - 62) * f, z: B.z, side: f };
    for (let i = 0; i < 6; i++) p('muelle_tramo', edge + 2 - i * 6, 34, TURN, { y: 0, free: true });
    p('muelle_punta', edge + 2 - 36.1, 34, TURN, { y: 0, free: true });
    p('grua_puerto', edge + 14, 12, TURN), p('grua_puerto', edge + 14, -14, TURN);
    p('lancha', edge - 24, 3.4, TURN, { y: 0, free: true }), p('lancha', edge - 38, -3.4, -TURN, { y: 0, free: true }), p('bote_goma', edge - 14, 37.4, TURN, { y: 0, free: true }), p('bote_goma', edge - 22, 30.6, 1.4, { y: 0, free: true });
    p('boya_canal', edge - 74, 14, 0, { y: 0, free: true }), p('boya_canal', edge - 78, -20, 0, { y: 0, free: true });
    p('bolardo', edge + 5, 3), p('bolardo', edge + 5, -3), p('boyarines', edge + 9, 38), p('redes_pesca', edge + 12, 44, 0.3);
    for (let i = 0; i < 8 && !p('faro', edge + 9 + i * 4, -66 - (i % 3) * 5, -TURN); i++);
    // Playa de estacionamiento, atrás de los vehículos.
    p('camioneta', -30, 14, 0.2), p('camioneta', -34, 14, 0.1);
  });

  // ---------- Caletas ----------
  both((f) => {
    const S = at(f > 0 ? 'caletasur' : 'caletanorte'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a * f, S.z + b * f, g + (f < 0 ? PI : 0), o);
    let edge = -10;
    while (shore(S.x + edge * f, S.z + 18 * f) > 5 && edge > -160) edge--;
    for (const [b, n] of [[18, 7], [-26, 4]]) {
      for (let i = 0; i < n; i++) p('muelle_tramo', edge + 2 - i * 6, b, TURN, { y: 0, free: true });
      p('muelle_punta', edge + 1.9 - n * 6, b, TURN, { y: 0, free: true });
      p('lancha', edge - 8, b + 3.3, TURN, { y: 0, free: true }), p('lancha', edge - 19, b - 3.3, TURN + 0.08, { y: 0, free: true });
    }
    p('bote_goma', edge + 9, 2, 0.5), p('lancha', edge + 11, -8, 0.9), p('boya_canal', edge - 60, 0, 0, { y: 0, free: true });
    [[-26, -22, 11, 8, 1, 0], [-14, 32, 10, 8, 2, 3], [14, 26, 12, 8, 1, 1], [20, -26, 11, 8, 2, 2], [-8, -38, 10, 7, 1, 3], [38, 22, 10, 8, 1, 0], [-34, 14, 10, 7, 1, 2]].forEach(([a, b, w, d, n, st]) => casa(S.x + a * f, S.z + b * f, w, d, n, f > 0 ? st : (st + 1) % 4));
    obra('barn', S.x + 6 * f, S.z - 52 * f, 15, 10, 5, 0), p('grua_puerto', edge + 13, 26, TURN);
    for (const [k, a, b, g] of [['redes_pesca', -30, 3, 0.2], ['redes_pesca', -36, -8, 1.2], ['cajones_pescado', -26, 6, 0], ['cajones_pescado', -22, -8, 1], ['trampa_langosta', -28, -4, 0.4], ['trampa_langosta', -29, -5.4, 1.1], ['boyarines', -32, 24, 0], ['camioneta', 6, 12, 0.6], ['tanque_combustible', 24, 6, TURN], ['contenedor', -4, -22, 0.2], ['contenedor', 30, -12, TURN], ['bolsas_curva', 2, -12, 0], ['bolsas_recto', 14, -10, 0.4], ['nido_ametralladora', -20, 14, TURN], ['farola', 8, 7, 0], ['farola', -12, -6, 1], ['cruz', 40, -20, 0]]) p(k, a, b, g);
    for (let i = 0; i < 5; i++) p('alambrado', 34 + i * 3, -34, 0);
  });

  // ---------- Pueblos sobre la ruta ----------
  both((f) => {
    const S = at(f > 0 ? 'molinos' : 'vado'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a * f, S.z + b * f, g + (f < 0 ? PI : 0), o);
    if (f > 0) add('steeple', S.x + 4, S.z - 24, 5.4, 5.4, 13.8);
    else add('steeple', S.x - 4, S.z + 24, 5.4, 5.4, 13.8);
    [[-6, -34, 13, 9, 1, 0], [-22, -18, 11, 8, 2, 3], [20, -28, 12, 8, 2, 1], [-40, -4, 12, 8, 1, 2], [-24, 20, 13, 8, 2, 0], [-6, 22, 10, 8, 1, 1], [12, 16, 12, 9, 2, 2], [32, 4, 11, 8, 1, 3], [-42, 28, 10, 8, 1, 1], [36, -14, 11, 8, 2, 0], [-2, 42, 12, 8, 1, 3], [-30, -40, 11, 9, 1, 2], [40, -40, 10, 8, 1, 1], [22, 38, 11, 8, 2, 0]].forEach(([a, b, w, d, n, st]) => casa(S.x + a * f, S.z + b * f, w, d, n, f > 0 ? st : (st + 2) % 4));
    for (const [k, a, b, g] of [['molino', -56, -26, 0], ['fuente', 14, -8, 0], ['banco_plaza', 10, -12, 0], ['banco_plaza', 18, -12, 0.2], ['puesto_frutas', 4, -11, 0], ['parada_colectivo', -14, 9, PI], ['sedan', 26, -3, 1.4], ['sedan_quemado', -8, 4, 1.1], ['camioneta', -32, 10, 0.3], ['farola', -18, -5, PI], ['farola', 6, 6, 0], ['farola', 26, 10, 0], ['tractor', -52, 14, 0.7], ['galpon', -58, 32, 0], ['silo', -66, 12, 0], ['fardos', -48, 44, 0.3], ['bolsas_curva', 44, -6, -TURN], ['bolsas_recto', 47, 8, TURN], ['bolsas_curva', -52, 2, TURN], ['contenedor_basura', 22, 9, 0], ['buzon', -4, 9, 0], ['lena', -34, 26, 0], ['tanque_agua', 48, -28, 0], ['cruz', -12, -46, 0], ['nido_ametralladora', 0, -58, PI]]) p(k, a, b, g);
    for (let i = 0; i < 8; i++) p('cerco_tablas', -54 + i * 3.05, 54, 0), p('alambrado', 20 + i * 3.05, 54, 0);
  });

  // ---------- Ciudad: Estación, Plaza y Fábrica ----------
  {
    const U = (u, v) => urbano(u, v),
      p = (k, u, v, g = 0, o) => poner(k, ...U(u, v), g - atan2(-35, 135), o);
    // La plaza, al sur de la ruta.
    p('monumento', 0, 27, 0), p('fuente', -15, 27, 0), p('fuente', 15, 27, 0);
    for (const u of [-22, -8, 8, 22]) p('banco_plaza', u, 17, PI), p('banco_plaza', u, 38, 0), p('farol_plaza', u + 3, 14, 0), p('farol_plaza', u + 3, 41, 0);
    p('kiosco', -24, 34, TURN), p('puesto_frutas', 24, 20, 0), p('puesto_telas', 24, 34, PI), p('bolsas_curva', -9, 12, PI), p('bolsas_curva', 9, 12, PI), p('bolsas_recto', 0, 21, 0);
    add('steeple', ...U(-6, -26), 6, 6, 17), casa(...U(8, -27), 15, 10, 2, 0);
    // Manzanas: casas pegadas a la vereda, altas en el centro.
    let n = 0;
    const skip = (u, v) => abs(abs(u) - 68) < 11 || (abs(u) < 32 && v > 6 && v < 46) || (abs(u) < 20 && v < 0 && v > -42) || (u > 88 && u < 176 && v > -46 && v < 46) || (u > -176 && u < -112 && v > 6 && v < 46);
    for (const [v, odds, tall] of [[-17, 1, 2], [17, 1, 2], [-37, 0.85, 2], [37, 0.85, 2], [-67, 0.8, 1.6], [67, 0.8, 1.6], [-86, 0.45, 1.2], [86, 0.45, 1.2]])
      for (let u = -196; u <= 196; u += 17.5) {
        const a = u + (rnd() - 0.5) * 3,
          go = rnd() < odds,
          w = 10.5 + round(rnd() * 3),
          d = 7.6 + round(rnd() * 2) * 0.7,
          st = floor(rnd() * 4),
          fl = rnd() < tall - 1 ? 2 : 1;
        if (!go || skip(a, v)) continue;
        const [x, z] = U(a, v + (rnd() - 0.5) * 2);
        if (casa(x, z, w, d, fl, st)) n++;
      }
    // Estación de servicio y terminal.
    p('techo_estacion', -146, 26, 0), p('surtidor', -149, 26, TURN), p('surtidor', -143, 26, TURN), p('tanque_combustible', -128, 38, TURN), p('colectivo', -160, 20, 0.05), p('colectivo', -164, 34, 0.02), p('parada_colectivo', -128, 14, 0), p('sedan', -138, 34, 0.4), p('contenedor', -118, 38, TURN);
    // La Fábrica: naves, silos y playa de carga.
    const nave = (u, v, w, d, h, k = 'hangar') => add(k, ...U(u, v), w, d, h, 1, 0.5);
    nave(118, -26, 24, 15, 7), nave(148, -28, 22, 15, 6.4), nave(120, 26, 22, 14, 6.4), nave(166, 26, 18, 14, 6, 'barn');
    for (const [u, v] of [[101, -30], [101, -23], [168, -34], [168, -27]]) add('silo', ...U(u, v), 4.6, 4.6, 12);
    for (const [k, u, v, g] of [['contenedor', 134, 13, TURN], ['contenedor', 134, 16.6, TURN], ['contenedor', 102, 12, 0.1], ['contenedor_abierto', 164, -14, TURN], ['pallet_cajones', 128, -14, 0], ['pallet_cajones', 130, -13, 0.4], ['pallet_cajones', 126, -13, 0.8], ['grua_puerto', 101, 34, 0], ['generador', 108, 14, 0], ['bidon', 112, 15, 0], ['bidon', 112.7, 15.5, 0], ['batea_bidones', 160, 12, 0], ['camioneta', 142, -13, 0.4], ['torre_luz', 136, -40, 0]]) p(k, u, v, g);
    // Calles: autos, colectivos cruzados, faroles, semáforos y barricadas.
    for (let u = -190; u <= 190; u += 27) for (const v of [-6.2, 6.2]) p('farola', u + (v > 0 ? 13 : 0), v, v > 0 ? 0 : PI, { way: 0 });
    for (let u = -180; u <= 180; u += 33) p('farola', u, -57, PI, { way: 0 }), p('farola', u + 15, 57, 0, { way: 0 });
    for (const u of [-68, 68]) p('semaforo', u - 5, -5.6, 0, { way: 0 }), p('semaforo', u + 5, 5.6, PI, { way: 0 }), p('cartel_calle', u + 4.6, -5.4, 0, { way: 0 });
    const auto = (k, u, v, g) => p(k, u, v, g, { way: -9 });
    for (const [k, u, v, g] of [['colectivo_quemado', -98, -4.2, 1.4], ['sedan_quemado', -44, 1.6, 1.3], ['sedan', -36, -7.4, TURN], ['camioneta_quemada', 40, -1.4, 1.9], ['sedan_quemado', 88, 2, 0.4], ['colectivo_quemado', 60, 52, 1.2], ['sedan', -112, -56, TURN], ['camioneta', -30, 56, TURN], ['sedan_quemado', -70, 34, 0.2], ['sedan', 71.5, -34, 0], ['sedan', -65, -78, 0], ['sedan_quemado', 20, -52, 1.2], ['camioneta', 128, -52, 1.4], ['colectivo', -150, 53, TURN]]) auto(k, u, v, g);
    for (const [u, v, g] of [[-192, -2.7, 0], [-179, 2.7, 0], [192, 2.7, 0], [179, -2.7, 0], [-20, -3, 0], [22, 3, 0], [-66.4, -20, TURN], [66.4, 20, TURN], [-69.6, 70, TURN], [69.6, -70, TURN], [-120, 53.4, 0], [120, -53.4, 0]]) p('barrera_hormigon', u, v, g, { way: -9 });
    for (const [u, v, g] of [[-58, 9, 0], [58, -9, 0], [-100, 9, 0.3], [98, 9, 0], [-80, -46, 0], [80, 46, 0], [30, 8.6, 0], [-30, 8.6, 0], [-30, -9, PI], [34, -9, PI]]) p('bolsas_curva', u, v, g, { way: 0 });
    for (let i = 0; i < 26; i++) p(['contenedor_basura', 'cesto', 'buzon', 'aire_ac', 'cesto'][i % 5], (rnd() - 0.5) * 380, (rnd() < 0.5 ? -1 : 1) * (i % 2 ? 8 : 58), 0, { way: 0 });
  }

  // ---------- Aeródromo ----------
  {
    const S = at('aerodromo'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a, S.z + b, g, o);
    for (const [a, b] of [[-64, -12], [-40, -22], [-16, -32]]) add('hangar', S.x + a, S.z + b, 19, 17, 6.8, 0, 0.5);
    add('tower', S.x + 10, S.z - 34, 4.4, 4.4, 11, 0), casa(S.x + 42, S.z + 52, 12, 8, 2, 2), casa(S.x + 62, S.z + 44, 11, 8, 1, 0);
    for (const [k, a, b, g] of [['tanque_combustible', -84, 14, 0.5], ['tanque_combustible', -88, 20, 0.5], ['antena', 40, 34, 0], ['generador', 34, 38, 0], ['torre_luz', -26, 24, 0], ['torre_luz', 20, 34, 0], ['helipuerto', 76, 22, 0], ['camioneta', -28, -8, 0.8], ['camioneta', -50, 2, 0.7], ['nido_ametralladora', -96, -30, TURN], ['nido_ametralladora', 98, -10, -TURN], ['torre_vigilancia', -100, 44, TURN], ['torre_vigilancia', 96, 56, -TURN], ['contenedor', -50, 54, 0], ['contenedor', -46.6, 54, 0], ['contenedor', 24, 60, TURN], ['carpa_grande', 60, 66, 0], ['carpa_grande', 74, 66, 0], ['red_camuflaje', 82, 44, 0], ['bidon', -80, 22, 0], ['bidon', -79.3, 22.4, 0], ['batea_bidones', -78, 26, 0]]) p(k, a, b, g);
    for (let i = 0; i < 6; i++) p('hesco_recto', -40 + i * 3.3, 14, 0), p('hesco_recto', 40 + i * 3.3, 12, 0), p('bolsas_curva', -84 + i * 26, -42 - i * 5, 0);
    for (let i = 0; i < 22; i++) p('alambrado', -100 + i * 3.05, 78, 0), p('alambrado', 20 + i * 3.05, 88, 0);
  }
  // ---------- Cuartel Viejo ----------
  {
    const S = at('cuartel'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a, S.z + b, g, o);
    // Tres cuadras largas y la comandancia alrededor de la plaza de armas.
    for (const [a, b, w, d, n, st] of [[-52, -42, 16, 9, 2, 0], [-52, -24, 16, 9, 2, 0], [-52, 26, 16, 9, 2, 0], [34, -46, 15, 9, 2, 2], [56, -30, 12, 9, 1, 2], [-28, 48, 13, 9, 1, 3], [56, 30, 13, 9, 2, 1]]) casa(S.x + a, S.z + b, w, d, n, st);
    add('hangar', S.x + 30, S.z + 52, 20, 14, 6, 1, 0.5), add('hangar', S.x + 6, S.z + 56, 18, 14, 6, 1, 0.5);
    for (const [k, a, b, g] of [['torre_vigilancia', -76, -60, PI * 0.5], ['torre_vigilancia', 78, -56, -TURN], ['torre_vigilancia', -76, 58, TURN], ['torre_vigilancia', 78, 58, -TURN], ['camioneta', 14, 34, 0.1], ['camioneta', 18, 34, 0], ['tanque_combustible', 44, 14, 0], ['torre_luz', 24, -30, 0], ['torre_luz', -24, 24, 0], ['helipuerto', 48, -4, 0], ['generador', -36, -34, 0], ['tanque_agua', -36, 36, 0], ['nido_ametralladora', -84, 0, TURN], ['nido_ametralladora', 86, 8, -TURN], ['carpa_grande', -10, -52, 0], ['carpa_grande', 4, -52, 0], ['contenedor', -4, 42, 0], ['arsenal', -36, -20, TURN], ['garita', -70, 12, TURN]]) p(k, a, b, g);
    for (let i = 0; i < 24; i++) p('barrera_hormigon', -76 + i * 6.4, -70, TURN), p('barrera_hormigon', -76 + i * 6.4, 74, TURN);
    for (let i = 0; i < 20; i++) p('barrera_hormigon', -86, -62 + i * 6.4, 0), p('barrera_hormigon', 88, -62 + i * 6.4, 0);
    for (const [a, b] of [[-14, 6], [12, 6], [0, 18], [-18, -20], [18, -14]]) p('bolsas_curva', a, b, a * 0.2);
  }
  // ---------- Aserradero y Cantera ----------
  {
    const S = at('aserradero'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a, S.z + b, g, o);
    for (const [a, b, w, d, h] of [[-24, 22, 20, 12, 5.6], [14, 28, 16, 11, 5], [-34, -20, 14, 10, 5]]) obra('barn', S.x + a, S.z + b, w, d, h);
    casa(S.x + 30, S.z - 24, 11, 8, 1, 2), casa(S.x + 14, S.z - 34, 11, 8, 2, 0);
    for (let i = 0; i < 16; i++) p('troncos', -30 + (i % 8) * 8 + rnd() * 2, i < 8 ? 40 + rnd() * 2 : -36 - rnd() * 3, TURN * (i % 3 ? 1 : 0.9));
    for (const [k, a, b, g] of [['troncos', -8, 12, 0.3], ['troncos', 4, 14, 0.2], ['troncos', -14, -12, 1.4], ['troncos', 22, 10, 0.1], ['tractor', -2, 24, 1], ['camioneta', 32, 14, 0.4], ['lena', 24, -18, 0], ['lena', 27, -18, 0], ['generador', -10, 32, 0], ['cabana', 46, 6, -TURN], ['cabana', -52, 6, TURN], ['nido_ametralladora', 0, -46, PI], ['bidon', -12, 30, 0], ['bidon', -12.8, 30.3, 0], ['torre_luz', 6, -14, 0]]) p(k, a, b, g);
  }
  {
    const S = at('cantera'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a, S.z + b, g, o);
    obra('hangar', S.x + 24, S.z - 26, 18, 13, 6, 1), obra('hangar', S.x - 34, S.z + 22, 16, 12, 5.4, 1), obra('silo', S.x - 14, S.z - 26, 4.6, 4.6, 12), obra('silo', S.x - 20, S.z - 26, 4.6, 4.6, 12);
    casa(S.x - 30, S.z - 34, 11, 8, 2, 1), casa(S.x + 34, S.z + 26, 11, 8, 1, 3);
    for (const [k, a, b, g] of [['grua_puerto', 8, -30, 0.4], ['contenedor', 38, -8, 0.1], ['contenedor', -44, 2, 0], ['contenedor_abierto', 10, 24, 0.6], ['camioneta', -8, 18, 1], ['camioneta_quemada', 20, 14, 0.5], ['tanque_combustible', -22, 34, 0], ['generador', 12, -20, 0], ['torre_luz', -4, -16, 0], ['torre_luz', 18, 30, PI], ['nido_ametralladora', 0, 46, 0], ['barrera_hormigon', -12, 10, 0.4], ['barrera_hormigon', 14, 8, 0.2]]) p(k, a, b, g);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.283,
        r = 34 + rnd() * 32,
        w = 1.6 + rnd() * 3.6,
        x = S.x + cos(a) * r,
        z = S.z + sin(a) * r;
      if (!(calzada(x, z) > w)) continue;
      const h = 0.8 + rnd() * w * 0.6;
      if (!pisaLote(x, z, w * 1.6, w * 1.6)) add('rock', x, z, w, w * 0.8, h, 0, 0.6);
    }
    soil.push({ x: S.x, z: S.z, w: 110, d: 110, tone: 'burnt', round: true });
  }
  // ---------- Cerros ----------
  both((f) => {
    const S = at(f > 0 ? 'antena' : 'fuerte'),
      p = (k, a, b, g = 0, o) => poner(k, S.x + a * f, S.z + b * f, g + (f < 0 ? PI : 0), o);
    if (f > 0) add('radio', S.x + 8, S.z - 10, 4.1, 4.1, 33), casa(S.x - 14, S.z - 14, 11, 8, 1, 2);
    else casa(S.x + 14, S.z + 14, 12, 9, 2, 2);
    p('torre_vigilancia', 22, 14, 0), p('nido_ametralladora', -20, 18, PI), p('nido_ametralladora', 24, -8, -TURN), p('antena', -4, -22), p('generador', 2, -18), p('red_camuflaje', -9.5, 21), p('carpa_chica', -12, 18, 0.4), p('carpa_chica', -7, 24, 1.2);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283;
      p('hesco_recto', cos(a) * 31, sin(a) * 31, -a + TURN, { way: 1.4 });
    }
  });

  // ---------- Costados de los caminos ----------
  // Postes por la ruta y reparos cada tanto: restos, bolsas, barreras.
  for (const r of roadLines) {
    if (r.street) continue;
    let run = 0,
      next = 30;
    for (let i = 1; i < r.line.length; i++) {
      const [ax, az] = r.line[i - 1],
        [x, z] = r.line[i],
        l = hypot(x - ax, z - az) || 1,
        nx = -(z - az) / l,
        nz = (x - ax) / l;
      run += l;
      if (run < next) continue;
      next = run + 34;
      const town = sectors.some((s) => hypot(s.x - x, s.z - z) < s.flat * 0.8);
      if (r.name === 'Ruta 1' && !town) add('pole', x + nx * 8.5, z + nz * 8.5, 0.34, 0.34, 8.5, 0, 0.6);
      if (town || rnd() < 0.42) continue;
      const side = rnd() < 0.5 ? -1 : 1,
        off = side * (r.w / 2 + 2.4 + rnd() * 5),
        X = x + nx * off,
        Z = z + nz * off,
        along = atan2(x - ax, z - az),
        k = ['bolsas_curva', 'sedan_quemado', 'barrera_hormigon', 'bolsas_recto', 'camioneta_quemada', 'troncos', 'hesco_recto', 'erizo', 'contenedor'][floor(rnd() * 9)];
      poner(k, X, Z, along + (k === 'bolsas_curva' ? (side < 0 ? 0 : PI) + TURN : (rnd() - 0.5) * 0.9), { way: 0.3 });
    }
  }
  // Líneas de alta tensión: cruzan el istmo de norte a sur, por los dos costados de la ciudad.
  both((f) => {
    for (let i = -5; i <= 5; i++) poner('alta_tension', (290 + 14 * sin(i)) * f, i * 105 * f, 0, { way: 3 });
  });

  // ---------- Chacras ----------
  let farms = 0;
  for (let tries = 0; tries < 900 && farms < 11; tries++) {
    const x = (rnd() - 0.5) * 1500,
      z = (rnd() - 0.5) * 1240;
    const ok = (X, Z) => {
      const r = calzada(X, Z);
      return r > 13 && r < 25.5 && shore(X, Z) > 90 && lakeAt(X, Z) > 1.5 && forest(X, Z) < 0.3 && slope(X, Z) < 0.13 && !sectors.some((s) => hypot(s.x - X, s.z - Z) < s.flat + 45) && clear(X, Z, 60, 50);
    };
    if (!ok(x, z) || !ok(-x, -z) || abs(x) + abs(z) < 60) continue;
    farms++;
    const st = floor(rnd() * 4),
      fl = rnd() < 0.5 ? 2 : 1,
      side = rnd() < 0.5 ? -1 : 1,
      tilt = rnd() * 0.4;
    both((f) => {
      const X = x * f,
        Z = z * f,
        p = (k, a, b, g = 0, o) => poner(k, X + a * f * side, Z + b * f, g + (f < 0 ? PI : 0), o);
      casa(X, Z, 11, 8, fl, st);
      p('galpon', 19, 4, tilt), p('silo', 31, 8, 0), p('silo', 31, 1.5, 0), p('tractor', 11, 13, tilt * 4), p('fardos', 22, -10, 0.2), p('lena', -8, -2, TURN), p('molino', -16, 14, 0), p('bebedero', -12, 9, 0);
      for (let i = 0; i < 7; i++) p('rollo', -22 + i * 5.6 + sin(i * 9) * 2, -20 + cos(i * 7) * 5, i);
      for (let i = 0; i < 12; i++) p('alambrado', -26 + i * 3.05, 24, 0), i < 9 && p('alambrado', -27, 22 - i * 3.05, TURN);
      p('bolsas_curva', 4, 9, PI);
    });
  }
  // ---------- Orillas ----------
  both((f) => {
    for (const [z, k, off] of [[-520, 'bote_goma', 8], [-250, 'lancha', 7], [430, 'bote_goma', 9], [820, 'lancha', 8], [330, 'boyarines', 14], [-700, 'redes_pesca', 16]]) {
      let x = -880;
      while (shore(x, z) < off && x < -500) x++;
      poner(k, x * f, z * f, z * 0.13, { way: 2 });
    }
  });
  // ---------- Depósitos de los sectores ----------
  // Tres pallets y un par de cajas en un claro cerca del mástil. Se ven según cuántos suministros haya.
  for (const s of points) {
    let best = null;
    for (let r = 7; r < 44 && !best; r += 3)
      for (let a = 0; a < 6.28 && !best; a += 0.4) {
        const x = s.x + cos(a) * r,
          z = s.z + sin(a) * r,
          c = calzada(x, z);
        if (enLote(x, z, 5)) continue;
        if (c > 3.6 && c < 24 && slope(x, z) < 0.16 && height(x, z) > waterAt(x, z) + 0.8 && clear(x, z, 7.5, 5, 0.3)) best = { x, z };
      }
    best ??= { x: s.x + 6, z: s.z + 6 };
    const pile = [];
    for (const [k, a, b, g] of [['pallet_cajones', -1.7, 0.2, 0.1], ['pallet_cajones', 0, -0.1, -0.12], ['pallet_cajones', 1.7, 0.25, 0.3]]) {
      const it = poner(k, best.x + a, best.z + b, g, { free: true });
      if (it) (it.pile = pile.length), pile.push(it);
    }
    poner('caja_us', best.x - 2.2, best.z - 1.8, 0.4, { free: true }), poner('bidon', best.x + 2.6, best.z - 1.3, 0, { free: true }), poner('bidon', best.x + 2.0, best.z - 1.7, 0, { free: true });
    depots.push({ ...best, pile });
  }
  // ---------- Rocas y bosque ----------
  for (let i = 0; i < 1500; i++) {
    const x = (rnd() - 0.5) * 1840,
      z = (rnd() - 0.5) * 2010,
      w = 1.2 + rnd() ** 2 * 5.4,
      d = w * (0.65 + rnd() * 0.42),
      h = 0.5 + w * rnd() * 0.6,
      s = shore(x, z),
      steep = slope(x, z);
    if (s < -14 || calzada(x, z) < 3 + w || enLote(x, z, w)) continue;
    if (!(s < 14 || steep > 0.3 || rnd() < 0.16)) continue;
    if (sectors.some((q) => hypot(q.x - x, q.z - z) < q.flat * 0.9)) continue;
    add('rock', x, z, w, d, h, 0, 0.8);
  }
  // Los árboles se reparten en una grilla sacudida: tupido donde forest() da alto, ralo en los bordes.
  const GAP = 8.6;
  for (let i = 0; i * GAP < 1900; i++)
    for (let j = 0; j * GAP < 2030; j++) {
      const a = rnd(),
        b = rnd(),
        c = rnd(),
        e = rnd(),
        x = -950 + (i + a) * GAP,
        z = -1015 + (j + b) * GAP,
        F = forest(x, z);
      // Un árbol suelto cada tanto en el campo abierto.
      const lone = F < 0.05 && c < 0.012 && shore(x, z) > 45 && lakeAt(x, z) > 1.12 && slope(x, z) < 0.5 && !sectors.some((q) => q.kind !== 'ciudad' && q.kind !== 'pueblo' && hypot(q.x - x, q.z - z) < 70);
      if (!lone && c > F * 0.86) continue;
      if (height(x, z) < waterAt(x, z) + 0.45) continue;
      if (calzada(x, z) < 4.5 || enLote(x, z, 2.5)) continue;
      const y = height(x, z),
        // Pinos en lo alto y en las sierras; robles abajo.
        pines = 0.12 + 0.75 * min(1, max(0, (y - 26) / 26)) + 0.35 * (fbm(x / 120, z / 120, 501, 2) - 0.5),
        k = lone ? (e < 0.8 ? 0 : 2) : e < pines ? 1 : 0,
        q = 0.66 + ((e * 7.13 + a) % 1) * 0.62,
        h = (k === 0 ? 10.8 : k === 1 ? 15.5 : 14.5) * q,
        w = (k === 0 ? 0.6 : 0.44) * q;
      if (!clear(x, z, w, w, lone ? 3 : 1.5)) continue;
      const g = min(y, height(x - w, z - w), height(x + w, z + w)) - 0.09;
      solids.push({ x, z, w, d: w, y: g, h: h + y - g, kind: 'tree', variant: k, phase: (a * 31.7 + b * 17.3) % 1 });
    }
  // ---------- Obras ----------
  // Las piezas de cada obra ya están en el mapa, sacadas: obras.js las pone y las saca a medida que se construye.
  for (const l of lotes) {
    const nivel = { y: l.y, free: true },
      pieza = (k, a = 0, b = 0, g = 0) => {
        const it = poner(k, l.x + a * l.c + b * l.s, l.z - a * l.s + b * l.c, l.giro + g, nivel);
        it.obra = l.i;
        for (const s of it.solids) {
          (s.obra = l.i), (s.fallen = true);
          // Lo que apoya en el piso se hunde un poco: el terreno de alrededor puede estar unos centímetros más abajo.
          if (s.y < l.y + 0.35) (s.y -= 0.35), (s.h += 0.35);
        }
        return it;
      },
      [t, a, b, g] = [['tl', 3.75, -1.9, TURN], ['tp', 3.75, -3.2, TURN], ['ta', -2.1, -3.1, 0]][l.kind],
      cubierta = { tl: 'tl_lona', tp: 'tp_techo', ta: 'ta_red' }[t];
    obras.push({ partes: [pieza(t + '_piso'), pieza(t + '_marco'), pieza(cubierta)], ruina: pieza(t + '_ruina'), andamio: pieza('andamio', a, b, g), marca: pieza('lote_' + ['liviano', 'pesado', 'arsenal'][l.kind]) });
    soil.push({ x: l.x, z: l.z, w: 15, d: 15, tone: 'burnt', round: true });
  }
}
