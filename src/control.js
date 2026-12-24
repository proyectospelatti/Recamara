// Control de integridad de lo guardado. Aparte de perfil.js porque también lo usa el programa de la PC, que no
// tiene por qué cargar el mapa ni las reglas del juego para leer un archivo.
// El resumen (64 bits) detecta un archivo cortado o un código mal copiado. No es un candado: el juego es abierto y
// quien quiera hacer trampa en su propio equipo puede, así que nada importante depende de esto.
export function resumen(bytes) {
  let a = 0x811c9dc5,
    b = 0x1b873593;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193) >>> 0;
    b = Math.imul((b ^ bytes[i]) + 0x9e3779b9 + i, 0x85ebca6b) >>> 0;
    b = ((b << 13) | (b >>> 19)) >>> 0;
  }
  a = Math.imul(a ^ (a >>> 15) ^ bytes.length, 0xc2b2ae35) >>> 0;
  b = Math.imul(b ^ (b >>> 13) ^ a, 0x27d4eb2f) >>> 0;
  return [a, b];
}
const marca = (text) => resumen(new TextEncoder().encode(text)).map((v) => v.toString(36)).join('-');
export const sellar = (d, version = 1) => JSON.stringify({ cota17: version, r: marca(d), d });
// Devuelve lo de adentro si está entero; si no, null.
export function abrirSello(text) {
  try {
    const o = JSON.parse(text);
    return o?.cota17 && typeof o.d === 'string' && o.r === marca(o.d) ? o.d : null;
  } catch {
    return null;
  }
}
