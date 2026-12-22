// Audio de vehículos en una partida larga: con más vehículos cerca que el tope, los que
// sobran no se arman y se desarman a cada cuadro (eso llenaba la memoria y cerraba el juego).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { FakeContext } from './audio-falso.js';

// Se empaqueta vehicle-audio.js igual que en build.mjs (sonidos como bytes) y se carga aparte
// en cada prueba, para empezar sin estado.
const carpeta = resolve('src/sonidos/vehiculos');
const listar = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listar(join(d, e.name)) : /\.(ogg|wav|mp3)$/i.test(e.name) ? [join(d, e.name)] : []));
const sonidos = {
  name: 'sonidos-vehiculos',
  setup(b) {
    b.onResolve({ filter: /^sonidos-vehiculos$/ }, () => ({ path: 'sv', namespace: 'sv' }));
    b.onLoad({ filter: /.*/, namespace: 'sv' }, () => {
      const nombres = listar(carpeta).sort().map((f) => relative(carpeta, f).split('\\').join('/'));
      return { contents: nombres.map((n, i) => `import f${i} from ${JSON.stringify('./' + n)};`).join('\n') + '\nexport default {' + nombres.map((n, i) => JSON.stringify(n) + ':f' + i).join(',') + '};', resolveDir: carpeta };
    });
  },
};
const dir = mkdtempSync(join(tmpdir(), 'cota17-audio-'));
const { outputFiles } = await build({ entryPoints: ['src/vehicle-audio.js'], bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.mp3': 'binary', '.ogg': 'binary', '.wav': 'binary' }, plugins: [sonidos], logLevel: 'silent' });
let copia = 0;
async function cargar() {
  const file = join(dir, 'va' + ++copia + '.mjs');
  writeFileSync(file, outputFiles[0].contents);
  return import(pathToFileURL(file).href);
}
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

// Partida simulada: el jugador maneja su 4×4 (id 0) y hay otros 7 vehículos alrededor, la
// mitad andando. setTimeout corre con el reloj del audio.
async function partida({ segundos, mobile = true, fps = 60, cerca = false }) {
  const va = await cargar();
  const a = new FakeContext();
  const timers = [];
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => timers.push({ at: a.currentTime + ms / 1000, fn });
  try {
    const bus = () => {
      const g = a.createGain();
      g._held = true;
      g.connect(a.destination);
      return g;
    };
    const L = { x: 0, y: 3, z: 0 };
    va.initVehicles({ a, bus: { combat: { dry: bus(), wet: bus() } }, L, mobile, isOn: () => true, kRate: () => false });
    const cars = Array.from({ length: 8 }, (_, i) => ({ id: i, kind: i === 3 || i === 4 ? 1 : 0, x: cerca ? i * 3 : (i - 4) * 40, z: cerca ? 0 : (i % 3) * 60 - 60, yaw: i, speed: 0, drive: i === 0 || i % 2 === 1 }));
    const surfaces = ['asfalto', 'tierra', 'barro', 'piedra', 'cesped'];
    const muestras = [];
    for (let f = 0; f < segundos * fps; f++) {
      const t = f / fps;
      for (const c of cars)
        if (c.drive && !cerca) {
          c.speed += (14 + 10 * Math.sin(t * 0.05 + c.id) - c.speed) * 0.02;
          c.yaw += Math.sin(t * 0.3 + c.id) * 0.7 * c.speed * 0.0008;
          c.x -= (Math.sin(c.yaw) * c.speed) / fps;
          c.z -= (Math.cos(c.yaw) * c.speed) / fps;
          if (Math.hypot(c.x, c.z) > 280) c.yaw += Math.PI;
        }
      Object.assign(L, { x: cars[0].x - 0.46, y: 4.6, z: cars[0].z });
      for (const c of cars)
        va.vehicle(c.id, { kind: c.kind, x: c.x, y: 3.2, z: c.z, yaw: c.yaw, speed: c.speed, steer: 0.2, ty: 0, on: c.drive, alive: true, throttle: c.id === 0 ? 1 : null, seat: c.id === 0 ? 0 : -1, surface: surfaces[(Math.floor(t / 7) + c.id) % 5] });
      va.sweepVehicles();
      a.advance(1 / fps);
      for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= a.currentTime) timers.splice(i, 1)[0].fn();
      if (f % (fps * 10) === 0) muestras.push(a.report());
    }
    return { va, a, muestras, final: a.report() };
  } finally {
    globalThis.setTimeout = realTimeout;
  }
}

test('Audio de vehículos: dos minutos manejando con más vehículos cerca que el tope no acumula nodos', async () => {
  const { a, muestras, final } = await partida({ segundos: 120 });
  // Antes se armaban unas 55 voces por segundo (unos 1900 nodos/s); ahora solo cuando un
  // vehículo entra en alcance o pasa a estar entre los más cercanos.
  assert.ok(a.stats.created.panner < 60, 'voces armadas: ' + a.stats.created.panner);
  const nodos = Object.values(a.stats.created).reduce((x, y) => x + y, 0);
  assert.ok(nodos < 6000, 'nodos creados en 2 min: ' + nodos);
  // Lo que queda conectado no crece con el tiempo.
  const vivos = muestras.slice(1).map((m) => m.reachable);
  assert.ok(Math.max(...vivos) < 400 && final.reachable < 400, 'nodos vivos: ' + vivos.join(','));
  assert.ok(final.pendingEvents < 600, 'eventos pendientes: ' + final.pendingEvents);
});

test('Audio de vehículos: suenan a la vez como mucho el tope, el propio siempre, y no se turnan', async () => {
  const { va, a } = await partida({ segundos: 20, cerca: true });
  const sonando = [...Array(8).keys()].filter((id) => va.vehicleState(id));
  assert.ok(sonando.length <= 4, 'sonando en el celu: ' + sonando.join(','));
  assert.ok(sonando.includes(0), 'el propio vehículo tiene que sonar');
  // Ocho vehículos quietos uno al lado del otro: se arman los del tope y nada más.
  assert.ok(a.stats.created.panner <= 6, 'voces armadas: ' + a.stats.created.panner);
  const pc = await partida({ segundos: 5, cerca: true, mobile: false });
  assert.ok([...Array(8).keys()].filter((id) => pc.va.vehicleState(id)).length <= 6);
});
