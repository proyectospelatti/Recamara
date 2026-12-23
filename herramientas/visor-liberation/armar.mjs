// Visor de objetos del modo Liberation.   node herramientas/visor-liberation/armar.mjs [puerto]
// Arma la página en memoria y la sirve en http://localhost:8870 junto con los modelos. No toca public/.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const aca = (p) => fileURLToPath(new URL(p, import.meta.url));
const hacer = async () =>
  (await build({ entryPoints: [aca('visor.js')], bundle: true, write: false, format: 'iife', minify: true, preserveSymlinks: true, target: 'chrome95', loader: { '.bin': 'binary', '.webp': 'binary' } })).outputFiles[0].text;
let js = await hacer();
const TIPO = { bin: 'application/octet-stream', webp: 'image/webp' };
createServer(async (q, a) => {
  const p = new URL(q.url, 'http://x').pathname;
  try {
    if (p === '/rehacer') return (js = await hacer()), a.end('ok');
    if (p === '/visor.js') return a.setHeader('content-type', 'text/javascript'), a.end(js);
    const m = p.match(/^\/liberation\/([\w-]+\.(bin|webp))$/);
    if (m) return a.setHeader('content-type', TIPO[m[2]]), a.end(await readFile(aca('../../src/liberation/' + m[1])));
    a.setHeader('content-type', 'text/html; charset=utf-8');
    a.end(await readFile(aca('visor.html')));
  } catch (e) {
    a.statusCode = 404;
    a.end(String(e.message));
  }
}).listen(+process.argv[2] || 8870, () => console.log('Visor en http://localhost:' + (process.argv[2] || 8870)));
