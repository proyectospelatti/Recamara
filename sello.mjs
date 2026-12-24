// Dos juegos (o un juego y un servidor) se entienden si tienen el mismo sello: sale de los archivos que definen la red y
// la partida. Lo usan build.mjs y servidor/.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const FILES = ['codec', 'enlace', 'shared', 'match', 'map', 'entorno', 'collision', 'cerros', 'matorrales', 'subida', 'tomas', 'kit', 'liberation/costa', 'liberation/terreno', 'liberation/suministros'];
export function seal() {
  const h = createHash('sha256');
  for (const f of FILES) h.update(readFileSync(new URL('src/' + f + '.js', import.meta.url)));
  return h.digest('hex').slice(0, 10);
}
