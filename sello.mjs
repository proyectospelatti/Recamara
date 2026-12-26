// Dos juegos (o un juego y un servidor) se entienden si tienen el mismo sello: sale de los archivos que definen la red y
// la partida. Lo usan build.mjs y servidor/.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const FILES = ['codec', 'enlace', 'shared', 'match', 'map', 'entorno', 'collision', 'cerros', 'matorrales', 'subida', 'tomas', 'kit', 'liberation/costa', 'liberation/terreno', 'liberation/suministros', 'liberation/poner', 'liberation/lotes', 'liberation/obras', 'liberation/costos', 'ciudad', 'acomodar'];
// Versiones anteriores que pueden jugar igual en un servidor con esta: se anotan acá cuando el cambio no toca ni lo que
// viaja por la red ni cómo se mueve cada uno. Si algo de eso cambia, esta lista se VACÍA.
// 301541dee0: v131 y v132 (las reglas propias de cada servidor las hace cumplir el servidor).
// b673e8fb93: v133 a v140 (de dónde sale el tiro del acompañante lo calcula el servidor; la red y el movimiento no cambian).
// 2f8e680dc9: v141 (se suma la bocina, que quien no la conoce ignora, y la mira de punto rojo).
// b1bf216741: v149 y v150 (lo que cambia es de cada servidor: acomodo de muebles y no apuntar arrastrándose).
// cedaf2e278 y 98ae0d726b: v151 a v153. Desde la v154 a pie se camina con peso, pero solo quien lo pide (input.peso).
// 603160ee3f: v157 (se suman los prismáticos: quien no los conoce no ve esa pose y nada más).
// cae87c8ebe: v142 a v148 (se agrega un mapa; los otros tres, la red y el movimiento quedan igual).
export const SIRVE = ['b1bf216741', 'cae87c8ebe', '2f8e680dc9', '301541dee0', 'b673e8fb93', 'cedaf2e278', '98ae0d726b', 'cff5ed1958', '908ef57b77', 'c16bf76dd9', '603160ee3f'];
// Desde la v156 El Istmo tiene lotes para construir: otro terreno y más datos por la red. Las de arriba siguen entrando a
// los demás mapas, pero las salas del Istmo solo se le muestran a la misma versión y a estas.
export const SIRVE_ISTMO = ['603160ee3f'];
export function seal() {
  const h = createHash('sha256');
  for (const f of FILES) h.update(readFileSync(new URL('src/' + f + '.js', import.meta.url)));
  return h.digest('hex').slice(0, 10);
}
