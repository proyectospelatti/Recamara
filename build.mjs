import { build } from 'esbuild';
import { readFileSync as read, writeFileSync, mkdirSync } from 'node:fs';
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  target: ['chrome95', 'safari15'],
  legalComments: 'inline',
  loader: { '.mp3': 'binary' },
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
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
let copyright = ['node_modules/three/LICENSE', 'fonts/barlow_OFL.txt', 'fonts/barlowcondensed_OFL.txt']
  .map((file) => read(file, 'utf8'))
  .join('\n');
mkdirSync('public', { recursive: true });
writeFileSync('public/index.html', html + '\n<!--\n' + copyright.replaceAll('--', '—') + '\n-->');
console.log('Cota 17 / ' + Math.round(html.length / 1024) + ' kB');
