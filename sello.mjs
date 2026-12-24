// Dos juegos (o un juego y un servidor) se entienden si tienen el mismo sello: sale de los archivos que definen la red y
// la partida. Lo usan build.mjs y servidor/.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const FILES = ['codec', 'enlace', 'shared', 'match', 'map', 'entorno', 'collision', 'cerros', 'matorrales', 'subida', 'tomas', 'kit', 'liberation/costa', 'liberation/terreno', 'liberation/suministros'];
// Versiones anteriores que pueden jugar igual en un servidor con esta: se anotan acá cuando el cambio no toca ni lo que
// viaja por la red ni cómo se mueve cada uno. Si algo de eso cambia, esta lista se VACÍA.
// 301541dee0: v131 y v132 (las reglas propias de cada servidor las hace cumplir el servidor).
export const SIRVE = ['301541dee0'];
export function seal() {
  const h = createHash('sha256');
  for (const f of FILES) h.update(readFileSync(new URL('src/' + f + '.js', import.meta.url)));
  return h.digest('hex').slice(0, 10);
}
