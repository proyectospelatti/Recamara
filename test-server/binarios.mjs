// Permite que las pruebas importen modelos .bin igual que el armado del juego (Uint8Array).
import { register } from 'node:module';
register(
  'data:text/javascript,' +
    encodeURIComponent(`import { readFile } from 'node:fs/promises';
export async function load(url, ctx, next) {
  if (!url.match(/[.](bin|webp)$/)) return next(url, ctx);
  const b = await readFile(new URL(url));
  return { format: 'module', shortCircuit: true, source: 'export default Uint8Array.from(atob("' + b.toString('base64') + '"), (c) => c.charCodeAt(0));' };
}`),
);
