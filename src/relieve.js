// Relieve por niveles, como en los juegos grandes: el terreno guarda todos sus puntos, pero cada tanto se elige cuáles
// hacen falta desde donde está la cámara. Cerca van TODOS y con la misma diagonal que usa la física, así lo que se pisa es
// lo que se ve. Más lejos se saca un punto solo si el piso se corre menos de lo que mide un píxel a esa distancia.
//
// La malla se parte por la mitad una y otra vez (triángulos rectángulos). Un punto que hace falta arrastra a los que lo
// sostienen, así que nunca quedan grietas entre una zona fina y una gruesa. Sin nada de three.js: lo prueba relieve.test.js.
const { abs, max, min, SQRT1_2 } = Math;
export const BLOQUE = 16; // celdas por lado de los triángulos más grandes
export const CERCA = 46; // metros a la redonda con todos los puntos: el piso es exacto hasta unos 10 m antes

// cols × rows puntos (celdas múltiplo de 16). desvio(id, a, b): cuánto se corre el punto id si se lo saca y queda la recta
// entre a y b. alabeo(a, b, c, d): lo que cambia una celda según su diagonal. otra: las celdas se doblan por la otra diagonal. paso: metros por celda (0: los niveles no dependen de la cámara). vuelta: la última columna es la primera.
export function crearRelieve({ cols, rows, desvio, alabeo, paso = 0, vuelta = false, otra = false }) {
  const B = BLOQUE,
    W = cols,
    ancho = vuelta ? cols - 1 : cols,
    id = (x, y) => y * W + (vuelta ? x % ancho : x),
    err = new Float32Array(cols * rows),
    hijos = new Float32Array(cols * rows), // lo peor de los que dependen de cada punto
    dentro = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
  if ((cols - 1) % B || (rows - 1) % B) throw Error('El relieve necesita múltiplos de ' + B);
  // Al sacar un punto, los de dos niveles más abajo quedan apoyados en un lado que se movió la mitad de lo que se movió él.
  let h1 = 0,
    h2 = 0;
  const mira = (x, y) => {
    if (vuelta) x = (x + ancho) % ancho;
    if (!dentro(x, y)) return;
    h1 = max(h1, err[id(x, y)]);
    h2 = max(h2, hijos[id(x, y)]);
  };
  const guarda = (i, propio) => {
    err[i] = max(err[i], propio, h1, propio / 2 + h2);
    hijos[i] = max(hijos[i], h1);
    h1 = h2 = 0;
  };
  // ¿La diagonal del cuadrado de lado l con esquina (x, y) va de esa esquina a la opuesta?
  const recta = (x, y, l) => !((x / l + y / l) & 1);
  // De lo más chico a lo más grande: cada punto vale al menos lo que valen los que dependen de él.
  for (let s = 1; s <= B / 2; s *= 2) {
    for (let y = 0; y < rows; y += s)
      for (let x = (y / s) & 1 ? 0 : s; x < cols; x += 2 * s) {
        const lado = (x / s) & 1; // sobre una línea horizontal
        const a = lado ? id(x - s, y) : id(x, y - s),
          b = lado ? id(x + s, y) : id(x, y + s);
        if (s > 1) for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mira(x + (p * s) / 2, y + (q * s) / 2);
        let d = desvio(id(x, y), a, b);
        // Una celda alabeada cambia según por qué diagonal se la doble: cuenta como parte de sus puntas.
        if (s < 2 && alabeo) for (const [p, q] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (dentro(x + p, y + q) && dentro(x + p + 1, y + q + 1)) d = max(d, alabeo(id(x + p, y + q), id(x + p + 1, y + q), id(x + p, y + q + 1), id(x + p + 1, y + q + 1)));
        guarda(id(x, y), d);
      }
    for (let y = s; y < rows; y += 2 * s)
      for (let x = s; x < cols; x += 2 * s) {
        const r = recta(x - s, y - s, 2 * s);
        mira(x - s, y), mira(x + s, y), mira(x, y - s), mira(x, y + s);
        guarda(id(x, y), r ? desvio(id(x, y), id(x - s, y - s), id(x + s, y + s)) : desvio(id(x, y), id(x + s, y - s), id(x - s, y + s)));
      }
  }
  // Hasta dónde pueden estar los que dependen de un punto: agranda su distancia para que el orden se respete.
  const radioLado = {},
    radioCentro = {};
  for (let s = 1, r = 0; s <= B / 2; s *= 2) {
    radioLado[s] = r;
    r += s * paso;
    radioCentro[s] = r;
    r += s * SQRT1_2 * 2 * paso; // hasta el lado del nivel siguiente
  }
  const media = new Int32Array((cols - 1) * (rows - 1)).fill(-1); // primera mitad de cada celda fina
  let ix = new Uint32Array(3 * 8192),
    n = 0,
    pend = [];
  const pone = (a, b, c) => {
    if (n + 3 > ix.length) {
      const mas = new Uint32Array(ix.length * 2);
      mas.set(ix);
      ix = mas;
    }
    ix[n++] = a;
    ix[n++] = b;
    ix[n++] = c;
  };
  // Todos los triángulos miran para arriba.
  const derecho = (ax, ay, bx, by, cx, cy) => ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0 ? [ay * W + ax, by * W + bx, cy * W + cx] : [by * W + bx, ay * W + ax, cy * W + cx]);
  const inicio = [];
  // Devuelve [índices, cuántos, dónde empieza cada bloque (el último: las medias celdas sueltas)]. cx, cz: la cámara en celdas. k: metros de distancia por metro de corrimiento.
  function elegir(cx = 0, cz = 0, k = 1) {
    n = 0;
    pend.length = inicio.length = 0;
    const hace = (x, y, r) => {
      const e = err[id(x, y)];
      if (!paso) return e * k > 1;
      const dx = (x - cx) * paso,
        dy = (y - cz) * paso,
        d = max(CERCA, e * k) + r;
      return dx * dx + dy * dy < d * d;
    };
    // Triángulo con el ángulo recto en c; a y b, las puntas del lado largo. s: medio lado del cuadrado que lo contiene.
    const centro = (ax, ay, bx, by, cx_, cy_, s) => {
      // El lado largo es una diagonal de 2s.
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      if (s < 1 || !hace(mx, my, radioCentro[s])) return hoja(ax, ay, bx, by, cx_, cy_);
      lado(cx_, cy_, ax, ay, mx, my, s);
      lado(bx, by, cx_, cy_, mx, my, s);
    };
    const lado = (ax, ay, bx, by, cx_, cy_, s) => {
      // El lado largo es recto y mide 2s.
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      if (!hace(mx, my, radioLado[s])) return hoja(ax, ay, bx, by, cx_, cy_);
      centro(cx_, cy_, ax, ay, mx, my, s / 2);
      centro(bx, by, cx_, cy_, mx, my, s / 2);
    };
    const hoja = (ax, ay, bx, by, cx_, cy_) => {
      const w = abs(ax - bx);
      if (w === 1 && abs(ay - by) === 1) {
        // Media celda: cuando están las dos, se arma con la diagonal de la física.
        const q = min(ax, bx) + min(ay, by) * (cols - 1);
        if (media[q] < 0) return void ((media[q] = pend.length / 4), pend.push(q, ...derecho(ax, ay, bx, by, cx_, cy_)));
        pend[media[q] * 4] = -1; // ya tiene su pareja
        media[q] = -1;
        const o = min(ay, by) * W + min(ax, bx);
        if (otra) pone(o, o + W, o + W + 1), pone(o, o + W + 1, o + 1);
        else pone(o, o + W, o + 1), pone(o + 1, o + W, o + W + 1);
        return;
      }
      if ((bx - ax) * (cy_ - ay) - (by - ay) * (cx_ - ax) < 0) pone(ay * W + ax, by * W + bx, cy_ * W + cx_);
      else pone(by * W + bx, ay * W + ax, cy_ * W + cx_);
    };
    for (let y = 0; y < rows - 1; y += B)
      for (let x = 0; x < cols - 1; x += B) {
        inicio.push(n);
        if (recta(x, y, B)) {
          centro(x + B, y + B, x, y, x + B, y, B / 2);
          centro(x, y, x + B, y + B, x, y + B, B / 2);
        } else {
          centro(x + B, y, x, y + B, x + B, y + B, B / 2);
          centro(x, y + B, x + B, y, x, y, B / 2);
        }
      }
    inicio.push(n);
    for (let i = 0; i < pend.length; i += 4) if (pend[i] >= 0) (media[pend[i]] = -1), pone(pend[i + 1], pend[i + 2], pend[i + 3]);
    return [ix, n, inicio];
  }
  return { err, elegir };
}
// Altura de una malla elegida en un punto, para comprobarla.
export const cuerda = (h) => (i, a, b) => abs(h[i] - (h[a] + h[b]) / 2);
export const torsion = (h) => (a, b, c, d) => abs(h[a] + h[d] - h[b] - h[c]) / 2;
