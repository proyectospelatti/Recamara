// Insignias propias de Cota 17, dibujadas con trazos. El motivo de todas es la cota: una cumbre vista como en un
// mapa, con sus curvas de nivel. Cada grupo del escalafón tiene su silueta y su metal, y adentro del grupo la
// cantidad de curvas, estacas o astas dice qué tan alto está. No copian insignias de ningún ejército.
// Devuelven texto SVG: sirven en el menú, la tabla y los carteles.
import { RANGOS, GRADOS, cosmetico } from './rangos.js';

// Metales de cada grupo: [luz, cuerpo, sombra, fondo].
const METAL = {
  tropa: ['#d8c9a4', '#a58f66', '#5d4e34', '#232a22'],
  cabos: ['#f0bd8a', '#c07f48', '#6d3f1f', '#2a2119'],
  sargentos: ['#f4f3ea', '#b9bfb8', '#656d69', '#1d2628'],
  suboficiales: ['#dff3ff', '#8fb9cd', '#47687a', '#14232c'],
  oficiales: ['#ffe9b4', '#efb85c', '#94672a', '#251d10'],
  jefes: ['#fff3cf', '#f3c768', '#a3712b', '#2a1512'],
  generales: ['#ffffff', '#ffd987', '#b07a2c', '#141114'],
  partida: ['#c9f6ff', '#58c4d8', '#1f6474', '#0c1f26'],
};
let uso = 0;
const metal = (g, id) => {
  const [a, b, c, d] = METAL[g];
  return (
    '<defs><linearGradient id="' + id + 'm" gradientUnits="userSpaceOnUse" x1="14" y1="2" x2="46" y2="62"><stop stop-color="' + a + '"/><stop offset=".42" stop-color="' + b + '"/><stop offset=".9" stop-color="' + c + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'f" x2="0" y2="1"><stop stop-color="' + d + '"/><stop offset="1" stop-color="#0a0f10"/></linearGradient></defs>'
  );
};
// Curva de nivel cerrada, un poco despareja, como en la carta. r: radio medio.
const anillo = (r) => 'M' + (32 - r) + ' ' + (33 + r * 0.1) + 'C' + (32 - r * 1.02) + ' ' + (33 - r * 0.62) + ' ' + (32 - r * 0.5) + ' ' + (33 - r * 0.95) + ' ' + (32 + r * 0.1) + ' ' + (33 - r * 0.92) + 'S' + (32 + r * 1.12) + ' ' + (33 - r * 0.5) + ' ' + (32 + r) + ' ' + (33 + r * 0.12) + 'S' + (32 + r * 0.42) + ' ' + (33 + r * 1.02) + ' ' + (32 - r * 0.14) + ' ' + (33 + r * 0.92) + 'S' + (32 - r * 0.98) + ' ' + (33 + r * 0.7) + ' ' + (32 - r) + ' ' + (33 + r * 0.1) + 'Z';
const cumbre = (y, w, h) => 'M' + (32 - w) + ' ' + y + 'L' + 32 + ' ' + (y - h) + 'L' + (32 + w) + ' ' + y;
// Un pico lleno con su cara en sombra.
const pico = (x, y, w, h) => '<path class="ll" d="M' + (x - w) + ' ' + y + 'L' + x + ' ' + (y - h) + 'L' + (x + w) + ' ' + y + 'Z"/><path class="cara" d="M' + x + ' ' + (y - h) + 'L' + (x + w) + ' ' + y + 'H' + (x + w * 0.1) + 'L' + (x + w * 0.24) + ' ' + (y - h * 0.42) + 'L' + (x - w * 0.12) + ' ' + (y - h * 0.62) + 'Z"/>';
const estaca = (x, y, r) => '<path d="M' + x + ' ' + (y - r) + 'l' + r * 0.62 + ' ' + r + 'l' + -r * 0.62 + ' ' + r + 'l' + -r * 0.62 + ' ' + -r + 'z"/>';
const fila = (n, y, r, paso) => Array.from({ length: n }, (_, i) => estaca(32 + (i - (n - 1) / 2) * paso, y, r)).join('');
// Siluetas de los fondos.
const FONDO = {
  tropa: 'M32 5C42 5 52 8 56 11C57 30 54 46 32 60C10 46 7 30 8 11C12 8 22 5 32 5Z',
  cabos: 'M10 8H54L58 14L52 48L32 60L12 48L6 14Z',
  sargentos: 'M32 3L56 12V40C50 50 42 56 32 61C22 56 14 50 8 40V12Z',
  suboficiales: 'M32 3L51 11L60 30L51 51L32 61L13 51L4 30L13 11Z',
  oficiales: 'M32 2L60 32L32 62L4 32Z',
  jefes: 'M32 2C40 9 50 11 59 10C60 32 52 52 32 62C12 52 4 32 5 10C14 11 24 9 32 2Z',
  generales: 'M32 2L39 8L48 6L51 15L60 18L57 27L62 34L55 41L56 50L47 51L42 59L32 56L22 59L17 51L8 50L9 41L2 34L7 27L4 18L13 15L16 6L25 8Z',
};
// Dibujo de adentro según el grupo y el paso (1 a de).
const DENTRO = {
  // Curvas de nivel: cada paso suma una.
  tropa: (i) => '<circle cx="32" cy="32" r="' + (i === 1 ? 5 : 3) + '" class="ll"/>' + Array.from({ length: i - 1 }, (_, k) => '<path stroke-width="2.300" d="' + anillo(6.4 + k * 3.25) + '"/>').join(''),
  // Una cordillera: de uno a cinco picos.
  cabos: (i) => ({ 1: [[32, 12, 24]], 2: [[24, 11, 19], [39, 11, 25]], 3: [[20, 9, 16], [44, 9, 16], [32, 11, 26]], 4: [[17, 7, 13], [47, 7, 13], [26, 9, 21], [38, 9, 26]], 5: [[16, 6, 11], [48, 6, 11], [23.500, 8, 18], [40.500, 8, 18], [32, 9, 28]] })[i].map(([x, w, h]) => pico(x, 45, w, h)).join('') + '<path d="M14 49.500H50" stroke-width="2.400"/>',
  // Terrazas: la ladera trabajada, un escalón por paso.
  sargentos: (i) => '<g transform="translate(32 50) scale(' + [1.75, 1.6, 1.4, 1.22, 1.08, 1][i - 1] + ') translate(-32 -50)">' + Array.from({ length: i }, (_, k) => '<path class="ll" d="M' + (32 - 5 - (i - 1 - k) * (14 / Math.max(3, i - 1))) + ' ' + (49 - k * 5.4) + 'h' + (10 + (i - 1 - k) * (28 / Math.max(3, i - 1))) + 'l-2.200 -4.200h' + -(5.6 + (i - 1 - k) * (28 / Math.max(3, i - 1))) + 'z"/>').join('') + '<path class="ll" d="M31 ' + (50 - i * 5.4) + 'v-9l8 2.800l-6.200 3v3.200z"/></g>',
  // Rosa de los vientos: suma puntas.
  suboficiales: (i) =>
    '<circle cx="32" cy="32" r="17"/>' +
    Array.from({ length: 4 }, (_, k) => '<path class="ll" transform="rotate(' + k * 90 + ' 32 32)" d="M32 10L36 30L32 32L28 30Z"/>').join('') +
    Array.from({ length: i - 1 }, (_, k) => '<path class="ll" transform="rotate(' + (45 + k * 90) + ' 32 32)" d="M32 18L34.600 30L32 32L29.400 30Z"/>').join(''),
  oficiales: (i) => '<path class="g" d="' + cumbre(49, 14, 12) + '"/><path class="g" d="' + cumbre(42.500, 9, 8) + '"/><g class="ll">' + (i <= 3 ? fila(i, 23, 6, 11) : fila(3, 25, 5.4, 10.5) + fila(i - 3, 14, 5, 10)) + '</g>',
  // Mojón sobre la cumbre, con sus señales.
  jefes: (i) => pico(32, 53, 17, 17) + '<path class="ll" d="M30.600 40V10.500h2.800V40z"/><g class="ll">' + Array.from({ length: i }, (_, k) => '<path d="M' + (k % 2 ? 30 : 34) + ' ' + (12 + (k >> 1) * 7.6) + 'l' + (k % 2 ? -13 : 13) + ' 0l' + (k % 2 ? 3 : -3) + ' 2.900l' + (k % 2 ? -3 : 3) + ' 2.900h' + (k % 2 ? 13 : -13) + 'z"/>').join('') + '</g>',
  // La cumbre con el sol detrás: cada grado suma rayos.
  generales: (i) =>
    Array.from({ length: 4 + i * 2 }, (_, k, n = 4 + i * 2) => '<path d="M32 30L32 ' + (k % 2 ? 13 : 9.5) + '" transform="rotate(' + (-84 + (168 / (n - 1)) * k) + ' 32 34)"/>').join('') +
    '<path class="ll" d="M12 47L26 25L31 32L36 21L52 47Z"/><path class="cut" d="M26 25L23 31L27 33L30 31M36 21L32.500 28L37 31L40 28"/>' + (i >= 4 ? '<g class="ll">' + fila(i - 3, 52, 3.4, 8) + '</g>' : '') + (i === 6 ? '<text x="32" y="45" class="num">17</text>' : ''),
};
const CLASES = (id) => 'fill="none" stroke="url(#' + id + 'm)" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"';
const estilo = (s, id) =>
  s
    .replaceAll('class="ll"', 'fill="url(#' + id + 'm)" stroke="none"')
    .replaceAll('class="cara"', 'fill="#0a0f10" fill-opacity=".34" stroke="none"')
    .replaceAll('class="g"', 'stroke-width="4.200" stroke-linejoin="miter" stroke-linecap="butt"')
    .replaceAll('class="cut"', 'stroke="#0a0f10" stroke-opacity=".55" stroke-width="1.600"')
    .replaceAll('class="num"', 'fill="#1a1408" stroke="none" text-anchor="middle" font-family="Narrow" font-weight="800" font-size="11"');
const caja = (inner, cls, title) => '<svg class="insig ' + cls + '" viewBox="0 0 64 64" role="img" aria-label="' + title + '" style="stroke-width:initial">' + inner + '</svg>';
// Insignia del rango permanente n (1 a 40).
export function insignia(n, cls = '') {
  const r = RANGOS[Math.max(1, Math.min(RANGOS.length, n | 0)) - 1],
    id = 'in' + ++uso;
  return caja(metal(r.grupo, id) + '<path d="' + FONDO[r.grupo] + '" fill="url(#' + id + 'f)" stroke="url(#' + id + 'm)" stroke-width="2.800" stroke-linejoin="round"/><g ' + CLASES(id) + '>' + estilo(DENTRO[r.grupo](r.paso), id) + '</g>', cls + ' g-' + r.grupo, r.nombre);
}
// Grado de Liberation: otra familia, para que nunca se confunda con la de arriba. Es una ficha de carta náutica:
// un aro con doce marcas que se van encendiendo y el número romano adentro.
export function ficha(n, cls = '') {
  const g = GRADOS[Math.max(1, Math.min(GRADOS.length, n | 0)) - 1],
    id = 'in' + ++uso,
    marcas = GRADOS.map((_, k) => '<path d="M32 4.500V10.500" transform="rotate(' + k * 30 + ' 32 32)" stroke="' + (k < g.n ? '#8feaff' : '#37505a') + '" stroke-width="' + (k < g.n ? 4 : 2.6) + '"/>').join('');
  return caja(
    metal('partida', id) + '<circle cx="32" cy="32" r="29" fill="url(#' + id + 'f)"/><g fill="none" stroke-linecap="butt">' + marcas + '</g><path d="M14 40Q23 34 32 40T50 40M19 46Q25.500 42 32 46T45 46" fill="none" stroke="#2f8597" stroke-width="2" stroke-linecap="round"/>' +
      '<text x="32" y="36.500" text-anchor="middle" font-family="Narrow" font-weight="800" font-size="' + (g.corto.length > 3 ? 17 : 21) + '" fill="#e9fbff" stroke="none">' + g.corto + '</text>',
    cls + ' g-partida',
    'Grado ' + g.corto + ' de esta partida: ' + g.nombre,
  );
}
// ---------- Emblemas ----------
// Adornos que se ganan jugando y se eligen en Personalizar. Un color de fondo y una figura.
const EMBLEMAS = {
  cumbre: ['#33473d', '<path d="M8 48L24 20L32 33L41 15L57 48Z" fill="#c9b98f"/><path d="M41 15L57 48H43L38 36L43 30Z" fill="#8f8262"/><path d="M24 20L18.500 29.600L22.500 28L25.500 31.500L29.200 28.500ZM41 15L34.800 27.300L39 25.500L42.500 30L48.200 29.800Z" fill="#fff"/><path d="M8 53H56" stroke="#efb85c" stroke-width="2.600"/>'],
  molino: ['#6b4a2c', '<path d="M22 56L26.500 32H37.500L42 56Z" fill="#b98c58"/><path d="M32 32H37.500L42 56H34Z" fill="#8f6539"/><path d="M29.500 56V49Q32 45.500 34.500 49V56Z" fill="#3a2614"/><path d="M25 33Q26 25 32 24.500T39 33Z" fill="#8f6539"/><g fill="#f6e6c0"><path d="M31 28L29.500 5H36L33 28Z"/><path d="M32 27L55 25.500V32L32 30Z"/><path d="M33 30L34.500 52H28L31 30Z" opacity=".92"/><path d="M32 31L9 32.500V26L32 28Z"/></g><circle cx="32" cy="29" r="3.200" fill="#4a3018"/>'],
  puma: ['#7a3b20', '<path d="M14 14L24 20Q32 17 40 20L50 14Q52 24 47 31Q48 42 39 48L32 53L25 48Q16 42 17 31Q12 24 14 14Z" fill="#f3c98b"/><path d="M21 31L28 34L23 36.500ZM43 31L36 34L41 36.500Z" fill="#3a170a"/><path d="M28.500 41H35.500L32 45ZM32 45V49" fill="#3a170a" stroke="#3a170a" stroke-width="1.600"/>'],
  cardon: ['#9a5a34', '<circle cx="45" cy="19" r="7" fill="#ffd987"/><path d="M27 54V16Q27 10 32 10T37 16V30Q42 30 42 25V23Q42 20 45 20T48 23V27Q48 37 37 37V54ZM27 42Q16 42 16 32V28Q16 25 19 25T22 28V31Q22 35 27 35Z" fill="#cfe0a5"/><path d="M32 14V52" stroke="#6f8a4c" stroke-width="1.800"/>'],
  faro: ['#1d4557', '<path d="M27 26H37L41 54H23Z" fill="#f2efe2"/><path d="M26 33H38L39 40H25Z" fill="#d9593c"/><path d="M27 17H37V26H27Z" fill="#ffd987"/><path d="M25 17L32 10L39 17Z" fill="#f2efe2"/><path d="M39 19L58 13V29L39 24ZM25 19L6 13V29L25 24Z" fill="#ffd987" opacity=".5"/>'],
  condor: ['#26303f', '<path d="M32 38Q22 25 4 21Q7 28 13 31Q9 32 7 31Q11 38 20 39Q17 41 14 40Q20 47 29 45L27 55L32 52L37 55L35 45Q44 47 50 40Q47 41 44 39Q53 38 57 31Q55 32 51 31Q57 28 60 21Q42 25 32 38Z" fill="#dfe4ea"/><path d="M26.500 33Q32 28 37.500 33L35.500 38H28.500Z" fill="#fff"/><path d="M29 30Q28.500 22 34 21.500Q38 21.500 41 26L36 25.800L35.200 30.500Z" fill="#d8583c"/><circle cx="34.400" cy="24" r=".9" fill="#1a1010"/>'],
  tormenta: ['#3b3357', '<path d="M17 33A9 9 0 0 1 20 16A12 12 0 0 1 43 17A8.500 8.500 0 0 1 47 33Z" fill="#dcd8ee"/><path d="M34 30L24 45H31L28 57L42 39H34.500L39 30Z" fill="#ffd45e"/>'],
  relampago: ['#5c1f2a', '<circle cx="32" cy="32" r="19" fill="none" stroke="#ffd9c0" stroke-width="3.400"/><path d="M32 6V17M32 47V58M6 32H17M47 32H58" stroke="#ffd9c0" stroke-width="3.400"/><path d="M36 18L25 34H31.500L28 47L40 30H33.500Z" fill="#ff8f5e"/>'],
  samaritano: ['#1f4f3c', '<path d="M12 40Q18 34 26 37L36 41Q39 43 36 45L28 45M36 43L49 36Q53 35 53 39L38 51Q34 54 29 52L12 48Z" fill="#f2efe2"/><path d="M28 9H36V16H43V24H36V31H28V24H21V16H28Z" fill="#a8ee91"/>'],
  martillo: ['#46423a', '<path d="M14 15L30 9L34 19L31 24L20 28L16 26Z" fill="#d6d2c4"/><path d="M26 22L31 20L50 50L45 54Z" fill="#c48a4c"/><path d="M42 16L46 24M52 14L48 25M56 24L49 28" stroke="#efb85c" stroke-width="3" fill="none"/>'],
};
export function emblema(id, cls = '') {
  const [fondo, dibujo] = EMBLEMAS[id] || EMBLEMAS.cumbre,
    k = 'em' + ++uso;
  return caja('<defs><linearGradient id="' + k + '" x2="0" y2="1"><stop stop-color="' + fondo + '"/><stop offset="1" stop-color="#0d1213"/></linearGradient></defs><path d="M8 4H56L60 8V56L56 60H8L4 56V8Z" fill="url(#' + k + ')" stroke="#ffffff40" stroke-width="1.500"/><g stroke="none" fill="none" stroke-linecap="round" stroke-linejoin="round">' + dibujo + '</g>', cls + ' emb', cosmetico(id)?.nombre || 'Emblema');
}
