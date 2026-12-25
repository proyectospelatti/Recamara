import { build } from 'esbuild';
import { readFileSync as read, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { seal } from './sello.mjs';
import { join, relative, resolve } from 'node:path';
// Todo el audio de src/sonidos/vehiculos (OGG, WAV o MP3, en subcarpetas) entra al juego
// como un mapa ruta -> bytes; vehiculos.json elige qué archivo usa cada sonido.
const AUDIO = /\.(ogg|wav|mp3)$/i;
const carpetaVehiculos = resolve('src/sonidos/vehiculos');
const listar = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listar(join(dir, e.name)) : AUDIO.test(e.name) ? [join(dir, e.name)] : []));
const sonidosVehiculos = {
  name: 'sonidos-vehiculos',
  setup(b) {
    // sonidos-vehiculos y sonidos-voces: cada uno, su carpeta de src/sonidos.
    b.onResolve({ filter: /^sonidos-(vehiculos|voces)$/ }, (q) => ({ path: q.path, namespace: 'sonidos-carpeta' }));
    b.onLoad({ filter: /.*/, namespace: 'sonidos-carpeta' }, (q) => {
      const carpeta = q.path === 'sonidos-voces' ? resolve('src/sonidos/voces') : carpetaVehiculos;
      const files = listar(carpeta).sort();
      const nombres = files.map((f) => relative(carpeta, f).split('\\').join('/'));
      return {
        contents:
          files.map((f, i) => 'import f' + i + ' from ' + JSON.stringify('./' + nombres[i]) + ';').join('\n') +
          '\nexport default {' + nombres.map((n, i) => JSON.stringify(n) + ': f' + i).join(', ') + '};',
        resolveDir: carpeta,
        watchFiles: files,
      };
    });
  },
};
const comun = { bundle: true, write: false, format: 'iife', minify: true, target: ['chrome95', 'safari15'], loader: { '.bin': 'binary', '.webp': 'binary', '.mp3': 'binary', '.ogg': 'binary', '.wav': 'binary' } };
// La partida de práctica se arma aparte y entra al juego como texto: corre en su propio hilo (practice.js).
const hilo = {
  name: 'practica-hilo',
  setup(b) {
    b.onResolve({ filter: /^practica-hilo$/ }, (q) => ({ path: q.path, namespace: 'hilo' }));
    b.onLoad({ filter: /.*/, namespace: 'hilo' }, async () => {
      const r = await build({ ...comun, entryPoints: ['src/practica-hilo.js'], legalComments: 'none' });
      return { contents: r.outputFiles[0].text, loader: 'text' };
    });
  },
};
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  target: ['chrome95', 'safari15'],
  legalComments: 'inline',
  loader: { '.bin': 'binary', '.webp': 'binary', '.mp3': 'binary', '.ogg': 'binary', '.wav': 'binary' },
  plugins: [sonidosVehiculos, hilo],
});
const font = (f, n, w) =>
  '@font-face{font-family:' +
  n +
  ';font-weight:' +
  w +
  ';src:url(data:font/ttf;base64,' +
  read('fonts/' + f).toString('base64') +
  ') format("truetype")}';
const css =
  font('barlowcondensed_BarlowCondensed-ExtraBold.ttf', 'Narrow', 800) +
  font('barlowcondensed_BarlowCondensed-Bold.ttf', 'Narrow', 700) +
  font('barlow_Barlow-SemiBold.ttf', 'Barlow', 600) +
  read('src/game.css', 'utf8');
let html = read('src/index.html', 'utf8')
  .replace('<html ', '<html data-v="' + JSON.parse(read('package.json', 'utf8')).version + '" data-red="' + seal() + '" ')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
let copyright = ['node_modules/three/LICENSE', 'fonts/barlow_OFL.txt', 'fonts/barlowcondensed_OFL.txt']
  .map((file) => read(file, 'utf8'))
  .join('\n');
mkdirSync('public', { recursive: true });
writeFileSync('public/index.html', html + '\n<!--\n' + copyright.replaceAll('--', '—') + '\n-->');
console.log('Cota 17 / ' + Math.round(html.length / 1024) + ' kB');
