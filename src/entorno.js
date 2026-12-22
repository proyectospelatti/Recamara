// Lo que llena los campos entre los puntos: sembrados, alambrados, maquinaria, ruinas, campamentos,
// restos de combate y, en la quebrada, corrales, tiendas, cardones y chatarra. Los objetos se
// modelan en blender/campo.py. Corre al final de map.js, con azar propio: no mueve nada de lo que
// ya estaba. Servidor y clientes arman exactamente lo mismo.
const { sin, cos, abs, min, max, floor, hypot, PI } = Math;

// Cuerpos de cada objeto, mirando a -z: [x, y, z, ancho, alto, fondo, tipo].
// 'fence' frena a un soldado pero no a las balas, y un vehículo lo tumba. 'lona' tapa la vista y
// el paso, pero las balas la atraviesan.
const M = 'metalbox',
  W = 'housecover',
  S = 'piedra';
export const BODY = {
  tractor: [[0, 0.4, -0.75, 0.7, 1, 1.7, M], [0, 0, 0.62, 1.85, 1.5, 1.5, M], [0, 0, -1.2, 1.4, 0.82, 0.84, M]],
  acoplado: [[0, 0.5, 0, 1.95, 1.18, 3.35, W], [0, 0, 0.95, 1.8, 0.8, 0.8, W], [0, 0, -0.95, 1.8, 0.8, 0.8, W]],
  pila_fardos: [[0, 0, 0, 2.48, 0.45, 2, 'fardo'], [0, 0.44, 0, 1.66, 0.45, 2, 'fardo'], [0, 0.88, 0, 0.84, 0.46, 2, 'fardo']],
  arado: [[0, 0, 0, 2.3, 0.6, 2, M]],
  molino_agua: [...[-1, 1].flatMap((i) => [-1, 1].map((j) => [i * 0.85, 0, j * 0.85, 0.16, 2.4, 0.16, M])), [2.9, 0, 0.4, 3, 0.98, 2.1, M], [2.9, 0, 0.4, 2.1, 0.98, 3, M]],
  cerco: [[0, 0, 0, 3, 1.12, 0.14, 'fence']],
  palos: [[0, 0, 0, 3, 1.16, 0.18, 'fence']],
  tranquera: [[0, 0, 0, 3.6, 1.24, 0.16, 'fence']],
  concertina: [[0, 0, 0, 3, 0.92, 0.7, 'fence']],
  cartel: [[0, 0, 0, 0.14, 2.3, 0.14, W]],
  espantapajaros: [[0, 0, 0, 0.2, 1.8, 0.2, W]],
  colmenas: [[0, 0, 0, 2.1, 0.96, 0.6, W]],
  bebedero: [[0, 0, 0, 0.8, 0.55, 2.6, S]],
  ruina: [[-1.98, 0, 0, 1.26, 2.5, 0.56, S], [1.2, 0, 0, 1.5, 2.5, 0.56, S], [2.27, 0, 0, 0.66, 1.3, 0.56, S], [-0.45, 2.35, 0, 1.8, 0.95, 0.56, S], [-2.34, 0, 0.6, 0.52, 1.85, 0.7, S], [-2.34, 0, 1.55, 0.52, 1.15, 1.2, S], [-2.34, 0, 2.68, 0.52, 0.55, 1.06, S]],
  tanque_quemado: [[0, 0, 0, 3.2, 1.34, 5.5, M], [0.55, 1.3, 1.2, 1.8, 0.78, 1.9, M]],
  camion_quemado: [[0, 0.35, -2.2, 1.9, 1.02, 1.1, M], [0, 0.35, -1.12, 1.95, 1.88, 1.12, M], [0, 0.35, 1.1, 2.1, 0.57, 3.4, M]],
  helicoptero: [[0, 0, -0.75, 2.1, 2, 3.7, M], [0, 0, 1.6, 1.4, 2, 1, M], [0.95, 0, 4.4, 0.95, 0.64, 1.6, M], [1.65, 0, 5.95, 0.95, 0.56, 1.7, M], [2.3, 0, 7.4, 0.5, 1.6, 1, M]],
  carpa: [[-2.15, 0, 0, 0.12, 1.45, 5.4, 'lona'], [2.15, 0, 0, 0.12, 1.45, 5.4, 'lona'], [-1.45, 0, -2.7, 1.35, 1.8, 0.12, 'lona'], [1.45, 0, -2.7, 1.35, 1.8, 0.12, 'lona'], [0, 0, 2.7, 4.3, 1.9, 0.12, 'lona']],
  toldo: [[0, 0, 2.2, 5.4, 1, 0.12, 'lona'], [0, 0, 0, 0.12, 2.4, 0.12, W]],
  red_camuflaje: [[0, 0, 0, 0.1, 2.6, 0.1, W], ...[-1, 1].flatMap((i) => [-1, 1].map((j) => [i * 2.5, 0, j * 2.5, 0.1, 2.1, 0.1, W]))],
  erizo: [[0, 0, 0, 1.25, 1.2, 1.2, M]],
  garita: [[0, 0, 0.58, 1.3, 1.05, 0.1, W], [-0.62, 0, 0, 0.08, 1.05, 1.15, W], [0.62, 0, 0, 0.08, 1.05, 1.15, W], [1.35, 0, -0.4, 0.22, 0.98, 0.22, M]],
  cardon: [[0, 0, 0, 0.4, 4.1, 0.4, W]],
  neumaticos: [[0, 0, 0, 1.5, 0.95, 1.05, 'fardo']],
  chatarra: [[0, 0, 0, 1.9, 0.9, 1.9, M]],
  apacheta: [[0, 0, 0, 1.6, 0.95, 1.6, S]],
};
// Lo que ocupa cada uno en el suelo (para no encimarlos): ancho, fondo.
const SIZE = { tractor: [2.2, 3.6], acoplado: [2.2, 5], pila_fardos: [3, 2.6], arado: [2.6, 3.4], molino_agua: [7, 4], cartel: [1.2, 1], espantapajaros: [1, 1], colmenas: [2.4, 1], bebedero: [1.2, 3], ruina: [6.4, 6.4], crater: [5, 5], tanque_quemado: [5, 6.6], camion_quemado: [3, 6.6], helicoptero: [8, 13], carpa: [6.6, 6.4], toldo: [7.6, 6.4], red_camuflaje: [6, 6], erizo: [1.7, 1.7], garita: [3, 2.4], cardon: [1.6, 1], arbusto_seco: [1.2, 1.2], neumaticos: [1.8, 1.6], chatarra: [2.8, 2.8], huesos: [1.2, 3], apacheta: [2, 2] };
// Metros entre surcos, entre plantas y alto que tapa cada sembrado.
const CROP = { maiz: [1.15, 1, 1.85], girasol: [1.25, 1, 1.25], trigo: [0.85, 1, 0.75], vid: [2.3, 3, 1.5] };

// Lo que un blindado aplasta al pasar (los erizos, las ruinas y los restos grandes lo frenan).
const CRUSH = new Set(['acoplado', 'pila_fardos', 'arado', 'cartel', 'espantapajaros', 'colmenas', 'bebedero', 'carpa', 'toldo', 'red_camuflaje', 'garita', 'cardon', 'neumaticos', 'chatarra', 'apacheta']);

export function scenery(map) {
  const { desert, height, road, flank, outer, roadDistance, solids, props, inside, crops, soil, points, base, seeded, add, prop, both } = map,
    rnd = seeded(desert ? 90210 : 41877);
  // Índice de lo ya puesto, para preguntar rápido si un lugar está libre.
  const cells = new Map();
  let seen = 0;
  const each = (x, z, w, d, f) => {
    for (; seen < solids.length; seen++) {
      const b = solids[seen];
      for (let i = floor((b.x - b.w / 2) / 12); i <= floor((b.x + b.w / 2) / 12); i++)
        for (let j = floor((b.z - b.d / 2) / 12); j <= floor((b.z + b.d / 2) / 12); j++) {
          const k = i * 1000 + j;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(b);
        }
    }
    for (let i = floor((x - w / 2) / 12); i <= floor((x + w / 2) / 12); i++)
      for (let j = floor((z - d / 2) / 12); j <= floor((z + d / 2) / 12); j++)
        for (const b of cells.get(i * 1000 + j) || []) if (abs(b.x - x) < (b.w + w) / 2 && abs(b.z - z) < (b.d + d) / 2 && f(b)) return true;
    return false;
  };
  const spots = []; // zonas ocupadas por lo que no frena (cráteres, sembrados, carpas)
  const taken = (x, z, w, d) => spots.some((s) => abs(s.x - x) < (s.w + w) / 2 && abs(s.z - z) < (s.d + d) / 2);
  const claim = (x, z, w, d) => spots.push({ x, z, w, d });
  const quiet = (x, z, w, d) => abs(x) + w / 2 < base - 68 || abs(z) - d / 2 > 31; // lejos de la salida de cada base
  function room(x, z, w, d, { gap = 1, way = 3.4, slope = 1.2, trees = 0, home = false } = {}) {
    if (abs(x) + w / 2 > 398 || abs(z) + d / 2 > 276 || (!home && !quiet(x, z, w, d))) return false;
    for (const p of points) if (hypot(max(0, abs(x - p.x) - w / 2), max(0, abs(z - p.z) - d / 2)) < (home === 'town' ? 9 : 15)) return false;
    let lo = 1e9,
      hi = -1e9;
    const nx = max(2, Math.ceil(w / 3)),
      nz = max(2, Math.ceil(d / 3));
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const a = x + w * (i / nx - 0.5),
          b = z + d * (j / nz - 0.5),
          h = height(a, b);
        if (roadDistance(a, b) < way) return false;
        lo = min(lo, h);
        hi = max(hi, h);
      }
    if (hi - lo > slope) return false;
    let n = 0;
    return !taken(x, z, w, d) && !each(x, z, w + gap * 2, d + gap * 2, (b) => (b.kind === 'tree' ? ++n > trees : true));
  }
  // Busca un lugar libre dentro de una zona. Devuelve el centro o nada.
  function spot([x0, x1, z0, z1], w, d, o, tries = 70) {
    for (let i = 0; i < tries; i++) {
      const x = x0 + rnd() * (x1 - x0),
        z = z0 + rnd() * (z1 - z0);
      if (room(x, z, w, d, o)) return { x, z };
    }
    return null;
  }
  const mirror = ([x0, x1, z0, z1], f) => (f > 0 ? [x0, x1, z0, z1] : desert ? [-x1, -x0, -z1, -z0] : [-x1, -x0, z0, z1]);

  // Pone un objeto girado q cuartos de vuelta, con sus cuerpos.
  function put(k, x, z, q = 0, c, wobble = 0.05) {
    const y = height(x, z),
      [w, d] = SIZE[k] || [0, 0],
      p = { k, x, y, z, yaw: (q * PI) / 2 + (rnd() - 0.5) * 2 * wobble, s: 1, ...(c === undefined ? {} : { c }) };
    props.push(p);
    const group = [];
    for (const [bx, by, bz, bw, bh, bd, kind] of BODY[k] || []) {
      const X = x + [bx, bz, -bx, -bz][q],
        Z = z + [bz, -bx, -bz, bx][q],
        w2 = q % 2 ? bd : bw,
        d2 = q % 2 ? bw : bd,
        g = by > 0.2 ? y : min(height(X, Z), height(X - w2 / 2, Z), height(X + w2 / 2, Z), height(X, Z - d2 / 2), height(X, Z + d2 / 2)) - 0.05,
        s = { x: X, z: Z, y: g + by, w: w2, h: bh + (y - g) * (by > 0.2 ? 0 : 1), d: d2, kind };
      solids.push(s);
      if (kind === 'fence') p.solid = s;
      else if (CRUSH.has(k)) group.push(s), (s.soft = group);
    }
    if (w) claim(x, z, q % 2 ? d : w, q % 2 ? w : d);
    return p;
  }
  // Busca lugar en la zona y lo pone. Devuelve dónde quedó.
  function find(k, zone, o = {}) {
    const q = o.q ?? floor(rnd() * 4),
      [w, d] = SIZE[k],
      at = spot(zone, q % 2 ? d : w, q % 2 ? w : d, o);
    if (at) put(k, at.x, at.z, q, o.c, o.wobble);
    return at;
  }
  const crater = (x, z, k = 1) => {
    props.push({ k: 'crater', x, y: height(x, z), z, yaw: rnd() * 6.28, s: k });
    inside.push({ x, z, w: 3 * k, d: 3 * k });
    soil.push({ x, z, w: 5.4 * k, d: 5.4 * k, round: true, tone: 'burnt' });
    claim(x, z, 3 * k, 3 * k);
  };
  const craters = (x, z, n, r) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28,
        q = 3.5 + rnd() * r,
        k = 0.6 + rnd() * 0.55,
        X = x + cos(a) * q,
        Z = z + sin(a) * q;
      if (room(X, Z, 3 * k, 3 * k, { gap: 0.4, way: 2.6 })) crater(X, Z, k);
    }
  };
  // Hilera de tramos de 3 m entre dos puntos alineados con un eje. gate: dónde va el paso.
  function fence(k, x, z, along, n, { gate = -1, lost = 0.06, way = 3 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 3,
        X = x + (along ? a : 0),
        Z = z + (along ? 0 : a);
      if (rnd() < lost || i === gate) continue;
      if (abs(X) > 400 || abs(Z) > 278 || !quiet(X, Z, 3, 3) || roadDistance(X, Z) < way || each(X, Z, along ? 3.1 : 0.9, along ? 0.9 : 3.1, () => true)) continue;
      put(k, X, Z, along ? 0 : 1, undefined, 0);
    }
  }
  function yard(k, x, z, w, d, o = {}) {
    const nx = Math.round(w / 3),
      nz = Math.round(d / 3);
    fence(k, x, z - (nz * 3) / 2, true, nx, { ...o, gate: o.open === 0 ? nx >> 1 : -1 });
    fence(k, x, z + (nz * 3) / 2, true, nx, { ...o, gate: o.open === 1 ? nx >> 1 : -1 });
    fence(k, x - (nx * 3) / 2, z, false, nz, { ...o, gate: o.open === 2 ? nz >> 1 : -1 });
    fence(k, x + (nx * 3) / 2, z, false, nz, { ...o, gate: o.open === 3 ? nz >> 1 : -1 });
  }
  // Sembrado: surcos parejos, con claros, y la tierra arada debajo.
  function field(k, zone, w, d, o = {}) {
    const at = spot(zone, w + 3, d + 3, { gap: 0.5, way: 4.5, slope: o.slope ?? 3.4, trees: 2 }, 160);
    if (!at) return null;
    const [row, step, tall] = CROP[k],
      { x, z } = at,
      nr = floor(d / row),
      ns = floor(w / step),
      cut = rnd() * 6.28;
    for (let j = 0; j < nr; j++)
      for (let i = 0; i < ns; i++) {
        const X = x + (i - (ns - 1) / 2) * step,
          Z = z + (j - (nr - 1) / 2) * row,
          // Claros: parte pisoteada, y los bordes ralos.
          bald = sin(X * 0.23 + cut) * cos(Z * 0.31 - cut) > 0.72;
        if (k !== 'vid' && (bald || rnd() < 0.05)) continue;
        if (each(X, Z, 1.6, 0.8, (b) => b.kind === 'tree')) continue;
        if (k === 'vid') {
          // Las espalderas frenan el paso, como un alambrado, y se tumban con un vehículo.
          const s = { x: X, z: Z, y: height(X, Z) - 0.05, w: 3, h: 1.28, d: 0.24, kind: 'fence' };
          if (i === ns >> 1 || rnd() < 0.05) continue;
          solids.push(s);
          props.push({ k, x: X, y: height(X, Z), z: Z, yaw: 0, s: [1, 0.94 + rnd() * 0.12, 1], solid: s });
        } else props.push({ k, x: X + (rnd() - 0.5) * 0.24, y: height(X, Z) - 0.03, z: Z + (rnd() - 0.5) * 0.18, yaw: (k !== 'girasol' && rnd() < 0.5 ? PI : 0) + (rnd() - 0.5) * (k === 'girasol' ? 0.7 : 0.4), s: [1, 0.84 + rnd() * 0.3, 1], crop: true });
      }
    crops.push({ x, z, w: ns * step, d: nr * row, h: tall, k });
    soil.push({ x, z, w: w + 2, d: d + 2, row: row, tone: k === 'trigo' ? 'straw' : 'tilled' });
    if (k !== 'vid') inside.push({ x, z, w, d });
    claim(x, z, w, d);
    if (o.fence) yard('cerco', x, z, w + 5, d + 5, { open: o.fence - 1 });
    return at;
  }
  // Campamento: carpas, red, cajones, alambre de púa y puesto de guardia.
  function camp(zone, n = 2, o = {}) {
    const at = spot(zone, 8 + n * 7, 17, { gap: 1, slope: 1.7, trees: 1, ...o }, 140);
    if (!at) return null;
    const { x, z } = at,
      L = 8 + n * 7,
      col = desert ? 0xc2a677 : 0x8a8560;
    for (let i = 0; i < n; i++) {
      const X = x - L / 2 + 4 + i * 7.2;
      put('carpa', X, z + 3.6, 0, col, 0.03);
      inside.push({ x: X, z: z + 3.6, w: 4.2, d: 5.4 });
      const y = height(X, z + 3.6);
      prop('catre', X - 1.45, height(X - 1.45, z + 4.4), z + 4.4, PI / 2, 1, i);
      prop('catre', X + 1.45, height(X + 1.45, z + 4.4), z + 4.4, PI / 2, 1, i + 2);
      prop('cajon', X + 1.4, y, z + 2.2, 0.2, [0.8, 0.55, 0.6]);
      prop('farol', X, y, z + 5.9, 0, 0.42);
    }
    const nx = x + L / 2 - 4.2;
    put('red_camuflaje', nx, z + 3, 0, desert ? 0xa8895c : 0x7a7350, 0);
    add('case', nx - 1.2, z + 3.6, 1.8, 1.4, 1.2);
    add('case', nx + 1.2, z + 1.6, 1.4, 1.4, 1.1);
    prop('tambor', nx + 1.7, height(nx + 1.7, z + 4.4), z + 4.4, 1, 1, 0x5a6048);
    add('bags', x - L / 2 + 3, z - 5.4, 5, 0.66, 1.12);
    add('bags', x + 3, z - 5.8, 6, 0.66, 1.12);
    fence('concertina', x, z - 8, true, floor(L / 3), { gate: floor(L / 6), lost: 0.1 });
    if (room(x - L / 2 - 1.5, z - 1, 2.4, 2.4, { gap: 0.2, home: true })) put('garita', x - L / 2 - 1.5, z - 1, 2, undefined, 0.04);
    return at;
  }
  const scatter = (k, n, zone, o = {}) => {
    for (let i = 0; i < n; i++) {
      const [w, d] = SIZE[k],
        at = spot(zone, w, d, { gap: 0.5, way: 2.8, slope: 1.5, ...o }, 12);
      if (!at) continue;
      if (BODY[k]) put(k, at.x, at.z, floor(rnd() * 4), o.c, 0.35);
      else props.push({ k, x: at.x, y: height(at.x, at.z), z: at.z, yaw: rnd() * 6.28, s: (o.s || 0.8) + rnd() * 0.5 });
    }
  };
  // Una granja en marcha al lado de un sembrado: tractor, acoplado o fardos.
  const work = (at, r, list) => at && list.forEach((k) => find(k, [at.x - r, at.x + r, at.z - r, at.z + r], { slope: 0.9, gap: 0.8 }));

  if (!desert) {
    for (const f of [1, -1]) {
      const Z = (...a) => mirror(a, f);
      work(field('maiz', Z(56, 122, 66, 124), 27, 17, { fence: 1 }), 22, ['tractor', 'espantapajaros']);
      work(field('trigo', Z(150, 236, 72, 134), 32, 20, { fence: 2 }), 25, ['acoplado', 'pila_fardos']);
      work(field('girasol', Z(48, 130, -128, -60), 24, 14, { fence: 2 }), 20, ['colmenas', 'espantapajaros']);
      work(field('vid', Z(165, 240, -150, -92), 27, 17), 20, ['acoplado']);
      work(field('trigo', Z(262, 345, 66, 155), 28, 18, { fence: 3 }), 24, ['tractor', 'arado', 'pila_fardos']);
      work(field('maiz', Z(262, 345, -155, -60), 25, 16, { fence: 4 }), 22, ['arado', 'pila_fardos']);
      camp(Z(180, 232, -28, 40), 1), camp(Z(290, 345, 44, 70), 2, { home: true }), camp(Z(300, 350, -72, -44), 1, { home: true });
      find('tanque_quemado', Z(52, 104, -16, 40), { way: 3.8 }) || find('tanque_quemado', Z(48, 112, -40, 60));
      const t = props.at(-1);
      craters(t.x, t.z, 5, 9);
      find('camion_quemado', Z(180, 226, 4, 70), { way: 3.4 }), craters(props.at(-1).x, props.at(-1).z, 3, 8);
      find('ruina', Z(60, 130, -60, -12), { slope: 1.6 }), find('ruina', Z(190, 300, 130, 185), { slope: 1.8 }), find('ruina', Z(100, 210, -190, -120), { slope: 1.8 });
      find('molino_agua', Z(196, 280, 24, 90), { q: 0, slope: 0.9 }), find('molino_agua', Z(60, 160, -175, -110), { q: 0, slope: 1 });
      for (const zone of [Z(50, 150, 90, 150), Z(150, 250, -40, 60)]) {
        // Corral con bebedero y tranquera.
        const at = spot(zone, 22, 17, { slope: 2.2, trees: 2 }, 120);
        if (!at) continue;
        yard('palos', at.x, at.z, 18, 12, { open: 0, lost: 0 });
        put('tranquera', at.x + 0.2, at.z - 6, 0, undefined, 0);
        put('bebedero', at.x + 5, at.z + 1, 0), put('pila_fardos', at.x - 5, at.z + 2, 0);
        soil.push({ x: at.x, z: at.z, w: 19, d: 13, tone: 'mud' });
        claim(at.x, at.z, 18, 12);
      }
      // Restos sueltos y defensas a los lados del camino principal.
      for (const x of [70, 176, 232, 296]) find('erizo', Z(x - 10, x + 10, road(f * x) - 13, road(f * x) + 13), { way: 3 }), find('erizo', Z(x - 10, x + 10, road(f * x) - 13, road(f * x) + 13), { way: 3 });
      for (const x of [58, 112, 186, 262]) {
        const z = road(f * x);
        find('cartel', Z(x - 5, x + 5, z + 3.8, z + 6.5), { q: f > 0 ? 0 : 2, way: 3.2, gap: 0.3, wobble: 0.2 });
        for (const s of [-1, 1]) {
          const e = flank(f * x, s);
          find('cartel', Z(x - 6, x + 6, e + 3, e + 6), { q: 0, way: 3, gap: 0.3, wobble: 0.3 });
        }
      }
      // Alambrado que acompaña las huellas, con tramos caídos y tranqueras.
      for (const [way, side, off] of [[flank, -1, 7.5], [flank, 1, -7.5], [outer, 1, 7], [outer, -1, -7]])
        for (let i = 0; i < 74; i++) {
          const x = f * (24 + i * 3 + 1.5);
          if (sin(i * 0.31 + side * 2 + off) > 0.62) continue;
          const z = Math.round(way(x, side) + off * 1);
          fence('cerco', x, z, true, 1, { lost: 0.05, way: 4 });
        }
    }
    work(field('trigo', [-46, 46, 62, 128], 30, 18, { fence: 1 }), 24, ['tractor', 'pila_fardos', 'espantapajaros']);
    work(field('maiz', [-46, 46, -140, -76], 27, 16, { fence: 2 }), 22, ['acoplado']);
    const h = find('helicoptero', [-70, 70, 40, 140], { slope: 1.3, gap: 0.6, way: 3 }) || find('helicoptero', [-90, 90, -150, 150], { slope: 1.6, gap: 0.3, way: 3 });
    if (h) craters(h.x, h.z, 2, 11);
    find('ruina', [-60, 60, 36, 120], { slope: 1.6 });
    for (let i = 0; i < 26; i++) {
      const at = spot([-300, 300, -150, 150], 4, 4, { way: 3, slope: 1 }, 20);
      if (at) crater(at.x, at.z, 0.7 + rnd() * 0.5);
    }
    // Pircas: muros bajos de piedra que dividen los potreros.
    for (let i = 0; i < 26; i++) {
      const v = rnd() < 0.5,
        n = 2 + floor(rnd() * 3),
        at = spot([-310, 310, -190, 190], v ? 2 : n * 6, v ? n * 6 : 2, { way: 3, slope: 2.4 }, 20);
      if (!at) continue;
      for (let j = 0; j < n; j++) if (n < 4 || j !== 1) add('wall', at.x + (v ? 0 : (j - (n - 1) / 2) * 6), at.z + (v ? (j - (n - 1) / 2) * 6 : 0), v ? 0.66 : 5.4, v ? 5.4 : 0.66, 0.95 + rnd() * 0.25);
    }
    scatter('colmenas', 5, [-300, 300, -200, 200]);
  } else {
    both((f) => {
      const Z = (...a) => mirror(a, f);
      camp(Z(-270, -225, -30, 40), 2), camp(Z(-180, -120, -230, -120), 2), camp(Z(-318, -285, 38, 75), 1, { home: true });
      // Tolderías con corral, bebedero y molino de viento.
      for (const [zone, n] of [[Z(-150, -60, 88, 170), 2], [Z(-320, -230, 90, 200), 2], [Z(30, 130, 88, 170), 1]]) {
        const at = spot(zone, 13 + n * 8, 21, { slope: 2.6, gap: 0.6 }, 160);
        if (!at) continue;
        for (let i = 0; i < n; i++) put('toldo', at.x - 6 + i * 9, at.z + 6, 0, [0x9c8a66, 0xa8795a, 0x8a8a70][i], 0.08), inside.push({ x: at.x - 6 + i * 9, z: at.z + 6, w: 5.6, d: 4.6 });
        yard('palos', at.x, at.z - 4.5, 15, 9, { open: 1, lost: 0.03 });
        put('bebedero', at.x + 4, at.z - 5, 1), put('pila_fardos', at.x - 4.4, at.z - 5.4, 0);
        prop('aljibe', at.x + 6 + n * 4 - 5, height(at.x + n * 4 + 1, at.z + 1.4), at.z + 1.4, 0.3);
        solids.push({ x: at.x + n * 4 + 1, z: at.z + 1.4, y: height(at.x + n * 4 + 1, at.z + 1.4) - 0.1, w: 1.9, h: 1, d: 1.9, kind: S });
        soil.push({ x: at.x, z: at.z - 4.5, w: 16, d: 10, tone: 'mud' });
        claim(at.x, at.z, 13 + n * 8, 21);
        find('molino_agua', [at.x - 24, at.x + 24, at.z - 22, at.z + 22], { q: 0, slope: 1.2 });
        // Palmeras alrededor, como en un oasis.
        for (let i = 0; i < 11; i++) {
          const a = rnd() * 6.28,
            r = 13 + n * 3 + rnd() * 9,
            X = at.x + cos(a) * r,
            Q = at.z + sin(a) * r,
            k = 0.75 + rnd() * 0.5;
          if (room(X, Q, 1.4, 1.4, { gap: 0.6, way: 3 })) add('tree', X, Q, 0.42 * k, 0.42 * k, 9.4 * k, 4, 1.4);
        }
      }
      find('tanque_quemado', Z(-175, -135, -40, 44), { way: 3.6 }), craters(props.at(-1).x, props.at(-1).z, 5, 9);
      find('tanque_quemado', Z(-60, 60, 78, 125), { way: 3 }), craters(props.at(-1).x, props.at(-1).z, 3, 8);
      find('camion_quemado', Z(-250, -160, -110, -70), { way: 3, slope: 1.8 }), find('camion_quemado', Z(-165, -120, 40, 110), { way: 3, slope: 1.8 });
      find('helicoptero', Z(-250, -130, 100, 220), { slope: 2, gap: 0.5, way: 2.6 });
      for (const zone of [Z(-250, -150, 110, 200), Z(-120, 0, 90, 200), Z(-330, -240, -200, -60), Z(-100, 0, -240, -180)]) find('ruina', zone, { slope: 2 });
      for (let i = 0; i < 7; i++) find('erizo', Z(-270, -100, -34, 34), { way: 3 });
      for (let i = 0; i < 16; i++) {
        const at = spot(Z(-280, 0, -200, 200), 4, 4, { way: 2.8, slope: 1.1 }, 20);
        if (at) crater(at.x, at.z, 0.7 + rnd() * 0.5);
      }
      // Tapias viejas de adobe, en escuadra: cubierta en medio de los médanos.
      for (let i = 0; i < 15; i++) {
        const at = spot(Z(-300, 0, -225, 225), 8, 6, { way: 3, slope: 1.3 }, 24);
        if (!at) continue;
        const h = 1.1 + rnd() * 0.7,
          s = rnd() < 0.5 ? 1 : -1;
        add('wall', at.x, at.z, 5.5 + rnd() * 1.5, 0.66, h);
        add('wall', at.x + s * 2.2, at.z + 2.4, 0.66, 3, h * 0.85, 0, 0.1);
        claim(at.x, at.z, 8, 6);
        if (rnd() < 0.6) find('chatarra', [at.x - 8, at.x + 8, at.z - 8, at.z + 8], { gap: 0.5 });
      }
      scatter('chatarra', 10, Z(-290, 0, -160, 160)), scatter('neumaticos', 10, Z(-280, 0, -150, 150), { way: 2.6 });
      // Entre las casas: rincones con gomas y chatarra, sin tapar las calles.
      scatter('neumaticos', 6, Z(-96, 0, -72, 72), { way: 3.2, home: 'town', gap: 0.9 }), scatter('chatarra', 5, Z(-96, 0, -72, 72), { way: 3.4, home: 'town', gap: 0.9 });
      scatter('huesos', 7, Z(-330, 0, -230, 230)), scatter('cardon', 34, Z(-380, 0, -250, 250), { slope: 2.4 });
      scatter('arbusto_seco', 150, Z(-390, 0, -262, 262), { slope: 3, gap: 0.2, way: 2.4 });
      for (const x of [-280, -205, -128, -60, 40, 118]) {
        const z = outer(x * f, f) * f,
          w = flank(x * f, -f) * f;
        find('apacheta', Z(x - 8, x + 8, z - 9, z + 9), { way: 3, slope: 1.6 }), find('cartel', Z(x - 8, x + 8, w - 7, w + 7), { q: 0, way: 3, gap: 0.3, wobble: 0.3 });
      }
      // Corrales y cercos viejos junto a la huella larga.
      for (let i = 0; i < 60; i++) {
        const x = f * (-250 + i * 6);
        if (sin(i * 0.47) > 0.25) continue;
        fence('palos', x, Math.round(outer(x, f) - 7 * f), true, 2, { lost: 0.12, way: 3.6 });
      }
    });
  }
}
