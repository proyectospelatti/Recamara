// Sonido casi todo sintetizado. Las excepciones son el disparo del fusil, el cañón del
// tanque con su recarga, el equipo que golpetea al trotar y al correr, el arma al llevarla
// a la cara para apuntar, el soldado al agacharse, el gatillo
// sin balas, el proyectil de tanque que pasa cerca, el seguro y la explosión de la granada y las balas que pegan en la tierra o en un vehículo, que usan grabaciones reales (src/sonidos).
// Los vehículos (motor, ruedas, orugas, torreta, choques y puertas) también son grabaciones:
// ver vehicle-audio.js y src/sonidos/vehiculos/vehiculos.json. Todo pasa por un bus seco y un bus de eco
// (reverberación del valle) y termina en un compresor. Los sonidos del mundo son 3D,
// llegan con el retraso de la velocidad del sonido y se apagan con la distancia.
import metal1 from './sonidos/impacto-metal-1.mp3';
import metal2 from './sonidos/impacto-metal-2.mp3';
import metal3 from './sonidos/impacto-metal-3.mp3';
import metal4 from './sonidos/impacto-metal-4.mp3';
import tierra1 from './sonidos/impacto-tierra-1.mp3';
import tierra2 from './sonidos/impacto-tierra-2.mp3';
import tierra3 from './sonidos/impacto-tierra-3.mp3';
import pared1 from './sonidos/impacto-pared-1.mp3';
import pared2 from './sonidos/impacto-pared-2.mp3';
import pared3 from './sonidos/impacto-pared-3.mp3';
import pared4 from './sonidos/impacto-pared-4.mp3';
import maderaImp1 from './sonidos/impacto-madera-1.mp3';
import maderaImp2 from './sonidos/impacto-madera-2.mp3';
import maderaImp3 from './sonidos/impacto-madera-3.mp3';
import maderaImp4 from './sonidos/impacto-madera-4.mp3';
import casquillo1 from './sonidos/casquillo-metal-1.mp3';
import casquillo2 from './sonidos/casquillo-metal-2.mp3';
import casquillo3 from './sonidos/casquillo-metal-3.mp3';
import casquillo4 from './sonidos/casquillo-metal-4.mp3';
import concreto1 from './sonidos/casquillo-concreto-1.mp3';
import concreto2 from './sonidos/casquillo-concreto-2.mp3';
import concreto3 from './sonidos/casquillo-concreto-3.mp3';
import concreto4 from './sonidos/casquillo-concreto-4.mp3';
import madera1 from './sonidos/casquillo-madera-1.mp3';
import madera2 from './sonidos/casquillo-madera-2.mp3';
import madera3 from './sonidos/casquillo-madera-3.mp3';
import madera4 from './sonidos/casquillo-madera-4.mp3';
import pasto1 from './sonidos/casquillo-pasto-1.mp3';
import pasto2 from './sonidos/casquillo-pasto-2.mp3';
import pasto3 from './sonidos/casquillo-pasto-3.mp3';
import pasto4 from './sonidos/casquillo-pasto-4.mp3';
import fusil from './sonidos/disparo-fusil.mp3';
import tanque from './sonidos/disparo-tanque.mp3';
import recarga from './sonidos/recarga-tanque.mp3';
import apuntar from './sonidos/apuntar.mp3';
import agacharse from './sonidos/agacharse.mp3';
import sinBalas from './sonidos/sin-balas.mp3';
import proyectil from './sonidos/proyectil-tanque.mp3';
import proyectil2 from './sonidos/proyectil-tanque-2.mp3';
import proyectil3 from './sonidos/proyectil-tanque-3.mp3';
import proyectil4 from './sonidos/proyectil-tanque-4.mp3';
import granada from './sonidos/granada.mp3';
import seguro from './sonidos/seguro-granada.mp3';
import seguro2 from './sonidos/seguro-granada-2.mp3';
import vozCargado from './sonidos/voz-cargado.mp3';
import pararse from './sonidos/pararse.mp3';
import equipoTrotar from './sonidos/equipo-trotar.mp3';
import equipoCorrer from './sonidos/equipo-correr.mp3';
import VOICES from 'sonidos-voces';
import { initVehicles, vehicle as vehicleVoice, sweepVehicles, silenceVehicles, crashSound, doorSound } from './vehicle-audio.js';
const SPEED_OF_SOUND = 343;
const { random, min, max, abs, hypot, exp, sin, cos, PI } = Math;
const rnd = (x, y) => x + random() * (y - x);
const sat = (x) => max(0, min(1, x));

const fin = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && (p.y === undefined || Number.isFinite(p.y));

let a = null,
  out,
  head,
  guard,
  comp,
  limit,
  makeup,
  verb,
  verbBuf,
  hall,
  hallIn,
  hallBuf,
  probe,
  probeBuf,
  nextProbe = 0,
  dry,
  wet,
  noiseBuf,
  mobile = false,
  voices = 0,
  wind,
  windFilter,
  nextGust = 0,
  nextBird = 0,
  lastCombat = -99,
  nextBeat = 0,
  stepTimer = 0,
  metalHits = [],
  lastMetal = -1,
  dirtHits = [],
  lastDirt = -1,
  wallHits = [],
  lastWall = -1,
  woodHits = [],
  lastWood = -1,
  casingSets = { metal: [], concrete: [], wood: [], grass: [] },
  lastCasing = {},
  rifleShot = null,
  tankShot = null,
  tankReload = null,
  aimSound = null,
  crouchSound = null,
  standSound = null,
  drySound = null,
  shellSounds = [],
  lastShell = -1,
  grenadeSound = null,
  pinSound = null,
  pinSound2 = null,
  loadedVoice = null,
  lastAim = -1,
  gearLoops = [],
  lastOwn = null,
  lastEcho = -99,
  lastEchoOther = -99;
export let active = true;
// Volúmenes por categoría: combate (armas, impactos, motores, pasos), ambiente y avisos.
const vol = { master: 0.85, combat: 1, ambient: 0.8, ui: 0.9 };
const bus = {};
const level = () => (active ? 0.72 * vol.master : 0);
export function volumes(s) {
  for (const k of Object.keys(vol)) if (s[k] !== undefined) vol[k] = s[k];
  if (!a) return;
  out.gain.setTargetAtTime(level(), a.currentTime, 0.05);
  for (const k of ['combat', 'ambient', 'ui']) {
    bus[k].dry.gain.setTargetAtTime(vol[k], a.currentTime, 0.05);
    bus[k].wet.gain.setTargetAtTime(vol[k], a.currentTime, 0.05);
    bus[k].room.gain.setTargetAtTime(vol[k], a.currentTime, 0.05);
  }
}
const L = { x: 0, y: 0, z: 0 };
const gears = new Map();
// Límite de voces: por encima del blando se descartan los sonidos chicos. Los importantes
// (important: disparos ajenos, granada, cañón, silbidos) pasan hasta el duro, para que en un
// tiroteo no se pierdan; los propios (priority) suenan siempre, como antes.
// Con 32 jugadores o 16 contra 16 con bots, 72 a 130 voces a la vez dejaban al hilo de audio
// sin tiempo: el sonido se rompía, se cortaba y quedaba mudo un rato, en el celu y en la PC.
const soft = () => (mobile ? 22 : 40);
const hard = () => (mobile ? 40 : 70);
// Sonido 3D fino (HRTF) solo para lo cercano y como mucho 6 a la vez: cada uno cuesta como
// varias voces enteras. El resto, y todo en el celu, va con el paneo simple.
const hrtfUntil = [];
function panModel(d, until) {
  if (mobile || !(d < 28)) return 'equalpower';
  const now = a.currentTime;
  for (let i = hrtfUntil.length - 1; i >= 0; i--) if (hrtfUntil[i] < now) hrtfUntil.splice(i, 1);
  if (hrtfUntil.length >= 6) return 'equalpower';
  hrtfUntil.push(until);
  return 'HRTF';
}
const full = (o) => !o?.priority && voices > (o?.important ? hard() : soft() * 1.3);
// Posiciones 3D calculadas una vez por bloque (128 muestras) y no muestra por muestra.
// Con el oyente moviéndose en cada cuadro, Chrome recalculaba la mezcla 3D de cada sonido
// muestra por muestra: con muchos sonidos a la vez el hilo de audio no daba abasto y el
// sonido se cortaba. Devuelve true si el navegador lo acepta.
export function kRate(...params) {
  let ok = true;
  for (const p of params) {
    try {
      p.automationRate = 'k-rate';
    } catch {}
    if (p.automationRate !== 'k-rate') ok = false;
  }
  return ok;
}
let listenerK = false;
const heard = { px: NaN, py: NaN, pz: NaN, fx: NaN, fy: NaN, fz: NaN, ux: NaN, uy: NaN, uz: NaN };

// ---------- Arranque ----------
function impulse(seconds) {
  // Valle abierto: primeros rebotes en casas y lomas, y una cola larga que se apaga.
  const rate = a.sampleRate,
    n = Math.floor(seconds * rate),
    buf = a.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      lp += (random() * 2 - 1 - lp) * (0.25 + 0.5 * exp(-t * 2)); // la cola se oscurece
      d[i] = lp * exp(-t * 2.6) * (t < 0.012 ? t / 0.012 : 1) * 0.6;
    }
    for (const [t, g] of [[0.07, 0.5], [0.13, 0.32], [0.21, 0.26], [0.36, 0.2], [0.58, 0.14], [0.92, 0.09]]) {
      const i = Math.floor((t + (ch ? 0.011 : 0)) * rate);
      for (let k = 0; k < 220 && i + k < n; k++) d[i + k] += (random() * 2 - 1) * g * exp(-k / 50);
    }
  }
  return buf;
}
// Ambiente techado: paredes duras y cerca. Los primeros rebotes llegan apretados y casi tan
// fuertes como el tiro (es lo que lo hace reventar en los oídos), los graves se juntan y la
// cola es corta y densa. Hay dos, pieza chica y pieza grande: a, distancia de los rebotes;
// die y low, qué tan rápido se apagan la cola y los graves. La grande retumba más y más largo.
const ROOMS = {
  small: { len: 0.55, a: 1, die: 14, low: 10.5, boom: 3.4 },
  large: { len: 0.95, a: 1.9, die: 9, low: 6.6, boom: 3.8 },
};
function roomImpulse({ len, a: far, die, low: lowDie, boom }) {
  const rate = a.sampleRate,
    n = Math.floor(len * rate),
    buf = a.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0,
      low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate,
        w = random() * 2 - 1;
      lp += (w - lp) * (0.16 + 0.62 * exp(-t * 9));
      low += (w - low) * 0.022;
      d[i] = (lp * exp(-t * die) + low * boom * exp(-t * lowDie)) * min(1, t / (0.004 * far)) * min(1, (n - i) / (0.05 * rate)) * 0.62;
    }
    for (const [ms, g] of [[2.9, 0.9], [4.1, 0.95], [5.6, -0.85], [7.3, -0.8], [9.8, 0.72], [11.7, 0.66], [13.9, -0.62], [17.2, 0.55], [19.8, 0.48], [22.6, -0.46], [28.4, 0.38], [36.5, -0.3], [47, 0.22]]) {
      const i = Math.floor(ms * far * (ch ? 1.09 : 1) * 0.001 * rate);
      for (let k = 0; k < 90 && i + k < n; k++) d[i + k] += g * exp(-k / 22) * (0.55 + 0.45 * (random() * 2 - 1));
    }
  }
  return buf;
}
// Qué tan encerrado está un punto (null: el oyente). Lo calcula el juego con las paredes y el techo.
// fn.tam (opcional) dice a cuántos metros quedan en promedio las paredes: de ahí sale qué pieza suena.
let space = () => 0,
  roomy = -1;
const roomSize = () => sat(((space.tam?.(null) ?? 4) - 3.4) / 3.2);
// Reparte el eco techado entre la pieza chica y la grande según dónde está el oyente.
function tuneRoom() {
  if (!hallIn || space(null) < 0.05) return;
  const k = roomSize();
  if (abs(k - roomy) < 0.04) return;
  roomy = k;
  hallIn.small.gain.setTargetAtTime(Math.sqrt(1 - k), a.currentTime, 0.05);
  hallIn.large.gain.setTargetAtTime(Math.sqrt(k), a.currentTime, 0.05);
}
export function setSpace(fn) {
  space = fn;
}
// Bus maestro. Antes eran dos compresores del navegador con un recortador tanh delante:
// con fuego continuo la suma pasaba de 1 todo el tiempo, se aplanaba la onda (saturación)
// y los compresores, que además suben solos el volumen (makeup), quedaban clavados al
// máximo y hundían el resto hasta dejarlo casi mudo. Ahora, donde se puede, el bus es un
// limitador propio (AudioWorklet) con 4 ms de anticipación: baja solo lo justo antes de
// cada pico, vuelve en 150 ms, nunca pasa de -1 dB y limpia cualquier valor inválido
// (NaN), así nada puede dejar el juego en silencio. Si el navegador no tiene AudioWorklet
// (por ejemplo, el juego abierto por http desde otro equipo), queda una cadena de respaldo:
// compresor suave -> limitador -> curva suave final sin tope duro.
const LIMITER = `
class CotaLimiter extends AudioWorkletProcessor {
  constructor() {
    super();
    const L = Math.max(32, Math.round(sampleRate * 0.004));
    this.L = L; this.bl = new Float32Array(L); this.br = new Float32Array(L);
    this.box = new Float64Array(L).fill(1); this.sum = L; this.i = 0;
    this.held = 1; this.cnt = 0; this.env = 1; this.ceil = 0.89;
    this.ra = 1 - Math.exp(-1 / (sampleRate * 0.15)); this.bad = 0; this.tick = 0; this.done = false;
    this.port.onmessage = () => { this.done = true; };
  }
  process(ins, outs) {
    if (this.done) return false;
    const o = outs[0], inp = ins[0];
    if (!o || !o[0]) return true;
    const n = o[0].length, inL = inp && inp[0], inR = inp && (inp[1] || inp[0]), L = this.L, ceil = this.ceil;
    for (let k = 0; k < n; k++) {
      let l = inL ? inL[k] : 0, r = inR ? inR[k] : 0;
      if (!(Math.abs(l) < 1e4)) { l = 0; this.bad++; }
      if (!(Math.abs(r) < 1e4)) { r = 0; this.bad++; }
      const p = Math.max(Math.abs(l), Math.abs(r)), req = p > ceil ? ceil / p : 1;
      if (req <= this.held) { this.held = req; this.cnt = L; }
      else if (--this.cnt <= 0) { this.held = req; this.cnt = L; }
      this.env = this.held < this.env ? this.held : this.env + (this.held - this.env) * this.ra;
      const j = this.i;
      this.sum += this.env - this.box[j]; this.box[j] = this.env;
      const g = this.sum / L, dl = this.bl[j], dr = this.br[j];
      this.bl[j] = l; this.br[j] = r; this.i = j + 1 === L ? 0 : j + 1;
      let yl = dl * g, yr = dr * g;
      yl = yl > 0.995 ? 0.995 : yl < -0.995 ? -0.995 : yl;
      yr = yr > 0.995 ? 0.995 : yr < -0.995 ? -0.995 : yr;
      o[0][k] = yl; if (o[1]) o[1][k] = yr;
    }
    if (++this.tick >= 375) {
      this.tick = 0; let s = 0; for (let k = 0; k < L; k++) s += this.box[k]; this.sum = s;
      if (this.bad) { this.port.postMessage(this.bad); this.bad = 0; }
    }
    return true;
  }
}
registerProcessor('cota-limitador', CotaLimiter);
`;
let limiterReady = false,
  limiterAsked = false,
  limiterFail = '';
// Se carga primero como blob y, si falla, como data:. En el APK la página vive en
// file:///android_asset y la WebView no deja pedir direcciones blob: (solo deja pasar
// data:), así que el limitador nunca cargaba en el celu y quedaba la cadena de respaldo.
function loadLimiter() {
  if (limiterAsked) return;
  if (!a?.audioWorklet || typeof AudioWorkletNode === 'undefined') {
    limiterFail = 'sin AudioWorklet';
    return;
  }
  limiterAsked = true;
  const urls = [];
  try {
    urls.push(URL.createObjectURL(new Blob([LIMITER], { type: 'application/javascript' })));
  } catch {}
  urls.push('data:application/javascript;charset=utf-8,' + encodeURIComponent(LIMITER));
  const next = (i) => {
    if (i >= urls.length) {
      limiterFail = 'no cargó';
      return;
    }
    a.audioWorklet
      .addModule(urls[i])
      .then(() => {
        limiterReady = true;
        limiterFail = '';
        buildMaster();
      })
      .catch(() => next(i + 1));
  };
  next(0);
}
// Qué bus maestro está sonando: se muestra en Ajustes para saber qué pasa en cada equipo.
export function audioMode() {
  if (!a) return 'SONIDO · SIN INICIAR';
  if (limiterReady && guard && typeof AudioWorkletNode !== 'undefined' && guard instanceof AudioWorkletNode) return 'SONIDO · LIMITADOR';
  return 'SONIDO · RESPALDO' + (limiterFail ? ' (' + limiterFail.toUpperCase() + ')' : limiterAsked ? ' (CARGANDO)' : '');
}
const SOFT_K = 0.82,
  SOFT_TOP = 0.985;
function softCurve() {
  const n = 1025,
    c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2,
      ax = abs(x);
    c[i] = Math.sign(x) * (ax <= SOFT_K ? ax : SOFT_K + (SOFT_TOP - SOFT_K) * Math.tanh((ax - SOFT_K) / (SOFT_TOP - SOFT_K)));
  }
  return c;
}
function buildMaster() {
  if (!a || !out) return;
  try {
    guard?.port?.postMessage('fin');
  } catch {}
  for (const n of [head, comp, limit, makeup, guard])
    try {
      n?.disconnect();
    } catch {}
  try {
    out.disconnect();
  } catch {}
  comp = limit = makeup = null;
  head = a.createGain();
  if (limiterReady) {
    try {
      // Volumen previo al limitador: lo de siempre (disparo suelto, pasos, ambiente) suena
      // como antes; en fuego continuo el limitador baja apenas unos dB en cada tiro.
      head.gain.value = 1.6;
      guard = new AudioWorkletNode(a, 'cota-limitador', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      // Aviso de valores inválidos: primero se rehace el eco; si siguen llegando, la mezcla entera.
      guard.port.onmessage = () => {
        const now = performance.now();
        care.bad = now - care.badAt < 2600 ? care.bad + 1 : 1;
        care.badAt = now;
        if (care.bad > 1) {
          care.bad = 0;
          rebuildMix();
        } else buildVerb();
      };
      out.connect(head).connect(guard).connect(a.destination);
      if (probe) guard.connect(probe);
      return;
    } catch {
      limiterReady = false;
    }
  }
  // Respaldo sin AudioWorklet: sin los compresores del navegador, que con fuego continuo
  // quedaban clavados y hundían todo hasta el silencio. Solo la curva suave: lineal hasta
  // 0,82 y redondea (sin cortar) hasta el doble de fondo de escala, que alcanza para los
  // picos de un tiroteo (0,9 a 1,4 en el bus).
  head.gain.value = 1.1;
  makeup = a.createGain();
  makeup.gain.value = 0.5;
  guard = a.createWaveShaper();
  guard.curve = softCurve();
  guard.oversample = '2x';
  out.connect(head).connect(makeup).connect(guard).connect(a.destination);
  if (probe) guard.connect(probe);
}
// Eco del valle. Si un valor inválido (NaN) entra en la reverberación, queda dando vueltas
// en su cola y vuelve a ensuciar el bus maestro recién armado: se rearma también.
function buildVerb() {
  if (!a || !wet || !out) return;
  try {
    wet.disconnect();
  } catch {}
  try {
    verb?.disconnect();
  } catch {}
  verb = a.createConvolver();
  verb.buffer = verbBuf;
  wet.connect(verb).connect(out);
  hallIn ||= { small: a.createGain(), large: a.createGain() };
  hallBuf ||= {};
  hall ||= {};
  roomy = -1;
  for (const k of ['small', 'large']) {
    try {
      hallIn[k].disconnect();
      hall[k]?.disconnect();
    } catch {}
    hallBuf[k] ||= roomImpulse(ROOMS[k]);
    hall[k] = a.createConvolver();
    hall[k].buffer = hallBuf[k];
    hallIn[k].gain.value = k === 'small' ? 1 : 0;
    hallIn[k].connect(hall[k]).connect(out);
  }
}
// Mezcla: buses por categoría, eco y viento. Va aparte del arranque porque se puede rehacer entera.
let windSrc = null;
function buildMix() {
  dry = a.createGain();
  dry.connect(out);
  wet = a.createGain();
  wet.gain.value = 0.55;
  buildVerb();
  for (const k of ['combat', 'ambient', 'ui']) {
    bus[k] = { dry: a.createGain(), wet: a.createGain(), room: a.createGain() };
    bus[k].dry.gain.value = bus[k].wet.gain.value = bus[k].room.gain.value = vol[k];
    bus[k].dry.connect(dry);
    bus[k].wet.connect(wet);
    bus[k].room.connect(hallIn.small);
    bus[k].room.connect(hallIn.large);
  }
  // Viento con ráfagas
  windSrc = a.createBufferSource();
  windSrc.buffer = noiseBuf;
  windSrc.loop = true;
  windFilter = a.createBiquadFilter();
  windFilter.frequency.value = 420;
  windFilter.Q.value = 0.6;
  wind = a.createGain();
  wind.gain.value = 0.045;
  windSrc.connect(windFilter).connect(wind).connect(bus.ambient.dry);
  windSrc.start();
}
// ---------- Guardián contra el silencio ----------
// Formas en que el juego quedaba mudo hasta reiniciarlo:
//  - un valor inválido atrapado en un filtro que vive siempre (motor, viento, equipo): el
//    limitador lo convierte en cero, y con él toda la mezcla. Se rehace la mezcla completa.
//  - el sistema traba o cierra la salida (auriculares, llamada, otra app): el reloj del audio
//    deja de avanzar o no se puede reanudar. Se abre una salida nueva con los sonidos ya leídos.
const care = { bad: 0, badAt: -1e9, clock: 0, clockAt: 0, stopped: 0, quiet: 0, last: -1e9, fixes: 0 };
export const soundFixes = () => care.fixes;
function dropLoops() {
  silenceVehicles();
  for (const g of gears.values()) for (const l of g.layers) try { l.src.stop(); } catch {}
  gears.clear();
  for (const b of blazes.values()) try { b.src.stop(); } catch {}
  blazes.clear();
  try {
    windSrc?.stop();
  } catch {}
}
function rebuildMix() {
  const now = performance.now();
  if (!a || !out || now - care.last < 900) return;
  care.last = now;
  care.fixes++;
  dropLoops();
  for (const n of [dry, wet, verb, wind, ...Object.values(bus).flatMap((b) => [b.dry, b.wet, b.room])])
    try {
      n?.disconnect();
    } catch {}
  buildMix();
  buildMaster();
}
function reopen() {
  const now = performance.now();
  if (now - care.last < 6000) return;
  care.last = now;
  care.fixes++;
  const old = a;
  try {
    dropLoops();
  } catch {}
  // Todo lo que recuerda horas del reloj viejo vuelve a cero: el nuevo arranca de nuevo.
  a = null;
  limiterReady = limiterAsked = false;
  limiterFail = '';
  voices = 0;
  lastCombat = lastEcho = lastEchoOther = -99;
  lastAim = -1;
  nextGust = nextBird = nextBeat = nextCrack = nextWhiz = 0;
  effort = breath = ric = blastAt = 0;
  lastOwn = ownReload = lastCoax = null;
  hrtfUntil.length = 0;
  lastBy.clear();
  layeredBy.clear();
  for (const m of [shoutAt, heard]) for (const k of Object.keys(m)) m === heard ? (m[k] = NaN) : delete m[k];
  hallIn = hall = null; // los nodos del eco eran de la salida vieja
  care.clock = care.stopped = care.quiet = care.bad = 0;
  care.clockAt = now;
  bootSound();
  try {
    old?.close()?.catch?.(() => {});
  } catch {}
}
function guardSound(now) {
  if (!active || document.hidden) {
    care.clockAt = now;
    care.stopped = care.quiet = 0;
    return;
  }
  if (a.state !== 'running') {
    // Se intenta reanudar siempre; si en 4 s no quiso (o se cerró), salida nueva.
    care.stopped ||= now;
    care.clockAt = now;
    if (a.state === 'closed' || now - care.stopped > 4000) reopen();
    return;
  }
  care.stopped = 0;
  if (a.currentTime !== care.clock) {
    care.clock = a.currentTime;
    care.clockAt = now;
  } else if (now - care.clockAt > 1800) reopen();
}
export function bootSound() {
  try {
    if (a) {
      a.resume().catch(() => {});
      return;
    }
    // 'balanced': un poco más de colchón para el hilo de audio (menos cortes en tiroteos).
    try {
      a = new AudioContext({ latencyHint: 'balanced', ...(muestras ? { sampleRate: muestras } : {}) });
    } catch {
      a = new AudioContext();
    }
    mobile = matchMedia('(pointer: coarse)').matches;
    out = a.createGain();
    out.gain.value = level();
    try {
      probe = a.createAnalyser();
      probe.fftSize = 256;
      probeBuf = new Float32Array(probe.fftSize);
    } catch {
      probe = null;
      probeBuf = null;
    }
    buildMaster();
    loadLimiter();
    if (!care.wired) {
      care.wired = true;
      const wake = () => a && active && a.state !== 'running' && a.state !== 'closed' && !document.hidden && a.resume().catch(() => {});
      // Con el juego en segundo plano no queda sonando nada.
      document.addEventListener('visibilitychange', () => (document.hidden ? a?.state === 'running' && a.suspend().catch(() => {}) : wake()));
      window.addEventListener('focus', wake);
      // En el celu, después de una llamada u otra app, a veces solo se reanuda con un toque.
      window.addEventListener('pointerdown', wake, true);
      navigator.mediaDevices?.addEventListener?.('devicechange', wake);
    }
    verbBuf = impulse(mobile ? 1.6 : 2.6);
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    buildMix();
    loadSamples();
    loadKitSamples();
    extraClips.forEach(decodeClip);
    const l = a.listener;
    if (l.positionX) listenerK = kRate(l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ);
    initVehicles({ a, bus, L, mobile, isOn: () => active, kRate });
  } catch {}
}
export function toggle() {
  active = !active;
  bootSound();
  if (out) out.gain.setTargetAtTime(level(), a.currentTime, 0.05);
  return active;
}

// ---------- Oyente ----------
export function listen(cam) {
  if (!a) return;
  const px = cam.position.x,
    py = cam.position.y,
    pz = cam.position.z;
  const e = cam.matrixWorld.elements,
    l = a.listener,
    t = a.currentTime;
  const f = [-e[8], -e[9], -e[10]],
    u = [e[4], e[5], e[6]];
  if (
    !Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz) ||
    !Number.isFinite(f[0]) || !Number.isFinite(f[1]) || !Number.isFinite(f[2]) ||
    !Number.isFinite(u[0]) || !Number.isFinite(u[1]) || !Number.isFinite(u[2])
  ) return;
  L.x = px;
  L.y = py;
  L.z = pz;
  if (l.positionX) {
    // Solo se toca lo que cambió. Sin k-rate se fija el valor directo: una curva que nunca
    // termina (setTargetAtTime en cada cuadro) obliga a recalcular todo muestra por muestra.
    const set = (param, key, v, eps) => {
      if (abs(heard[key] - v) <= eps) return;
      heard[key] = v;
      if (listenerK) param.setTargetAtTime(v, t, 0.01);
      else param.value = v;
    };
    set(l.positionX, 'px', px, 0.005);
    set(l.positionY, 'py', py, 0.005);
    set(l.positionZ, 'pz', pz, 0.005);
    set(l.forwardX, 'fx', f[0], 0.001);
    set(l.forwardY, 'fy', f[1], 0.001);
    set(l.forwardZ, 'fz', f[2], 0.001);
    set(l.upX, 'ux', u[0], 0.001);
    set(l.upY, 'uy', u[1], 0.001);
    set(l.upZ, 'uz', u[2], 0.001);
  } else {
    l.setPosition?.(L.x, L.y, L.z);
    l.setOrientation?.(...f, ...u);
  }
}
const far = (p) => (p ? hypot(p.x - L.x, (p.y ?? L.y) - L.y, p.z - L.z) : 0);

// ---------- Voz genérica ----------
// o: { at, pos, vol, wet, dur, attack, noise | tone, freq, to, q, filter, type, pan }
function voice(o) {
  if (!a || !active || !dry) return;
  if (o.pos && !fin(o.pos)) return;
  const d = far(o.pos);
  if (o.pos && d > (o.range ?? 600)) return;
  if ((voices > soft() && (o.vol || 1) < 0.5) || voices > hard()) return;
  const dur = o.dur;
  if (!Number.isFinite(dur) || dur <= 0) return;
  const t = a.currentTime + (o.at || 0) + (o.pos ? d / SPEED_OF_SOUND : 0);
  if (!Number.isFinite(t)) return;
  let src;
  if (o.tone) {
    if (!Number.isFinite(o.freq) || o.freq <= 0) return;
    src = a.createOscillator();
    src.type = o.type || 'sine';
    src.frequency.setValueAtTime(o.freq, t);
    if (Number.isFinite(o.to) && o.to > 0) src.frequency.exponentialRampToValueAtTime(max(1, o.to), t + dur);
  } else {
    src = a.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = Number.isFinite(o.rate) && o.rate > 0 ? o.rate : 1;
  }
  let node = src;
  if (o.filter !== false) {
    const f = a.createBiquadFilter();
    f.type = o.filter || (o.tone ? 'lowpass' : 'bandpass');
    // El aire se come los agudos con la distancia.
    const nyq = min(18000, a.sampleRate * 0.45);
    const air = o.pos ? 600 + min(17000, nyq - 600) * exp(-d / 110) : nyq;
    const fq = max(20, min(nyq, o.tone ? 18000 : (Number.isFinite(o.freq) ? o.freq : 1000)));
    f.frequency.setValueAtTime(max(20, min(fq, f.type === 'highpass' ? fq : air)), t);
    if (o.sweep && Number.isFinite(o.sweep)) f.frequency.exponentialRampToValueAtTime(max(20, min(o.sweep, air)), t + max(0.005, dur));
    f.Q.value = max(0.1, min(12, o.q ?? (o.tone ? 0.5 : 0.7)));
    node = node.connect(f);
  }
  const g = a.createGain(),
    rawVol = (o.vol ?? 1) * rnd(0.88, 1.08),
    vol = min(2.0, max(0.0002, Number.isFinite(rawVol) ? rawVol : 0.0002));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.002));
  g.gain.exponentialRampToValueAtTime(0.0001, t + max(0.005, dur));
  node = node.connect(g);
  if (o.pos) {
    const p = a.createPanner();
    p.panningModel = panModel(d, t + dur);
    p.distanceModel = 'inverse';
    p.refDistance = o.ref || 10;
    p.rolloffFactor = 0.9;
    p.maxDistance = 3000;
    if (p.positionX) {
      kRate(p.positionX, p.positionY, p.positionZ);
      p.positionX.value = o.pos.x;
      p.positionY.value = o.pos.y ?? L.y;
      p.positionZ.value = o.pos.z;
    } else p.setPosition(o.pos.x, o.pos.y ?? L.y, o.pos.z);
    node = node.connect(p);
  } else if (o.pan && a.createStereoPanner) {
    const p = a.createStereoPanner();
    p.pan.value = o.pan;
    node = node.connect(p);
  }
  const b = bus[o.bus || 'combat'];
  node.connect(b.dry);
  if (o.room > 0.01) {
    const r = a.createGain();
    r.gain.value = o.room;
    node.connect(r).connect(b.room);
  }
  const send = (o.wet ?? 0.12) + (o.pos ? 0.45 * sat(d / 280) : 0);
  if (send > 0.01) {
    const s = a.createGain();
    s.gain.value = send;
    node.connect(s).connect(b.wet);
  }
  voices++;
  let ended = false;
  const dec = () => {
    if (!ended) {
      ended = true;
      voices = max(0, voices - 1);
    }
  };
  src.onended = dec;
  setTimeout(dec, max(120, (dur + (o.at || 0) + 0.6) * 1000));
  try {
    src.start(t, o.tone ? 0 : random() * 1.6);
    src.stop(t + max(0.01, dur) + 0.02);
  } catch {
    dec();
  }
}

// ---------- Grabaciones ----------
// Los mp3 van dentro del juego (sin descargas). Se decodifican una sola vez al arrancar
// el audio y se recorta el silencio del principio y del final de cada uno.
function trim(buf, lead = 0.02) {
  const rate = buf.sampleRate,
    n = buf.length,
    chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  // Algunas tomas vienen con un desvío constante que hace un chasquido al empezar y al cortar.
  for (const d of chans) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += d[i];
    mean /= n || 1;
    if (abs(mean) > 0.002) for (let i = 0; i < n; i++) d[i] -= mean;
  }
  const loud = (i, th) => chans.some((d) => abs(d[i]) > th);
  let s = 0,
    e = n - 1;
  while (s < n && !loud(s, lead)) s++;
  while (e > s && !loud(e, 0.004)) e--;
  if (s >= n) return null;
  const start = max(0, s - Math.floor(0.002 * rate)) / rate,
    end = min(n, e + Math.floor(0.03 * rate)) / rate;
  let peak = 0;
  for (const d of chans) for (let i = s; i <= e; i++) peak = max(peak, abs(d[i]));
  // Todos suenan parejo: se lleva cada grabación al mismo pico.
  return { buf, start, dur: end - start, gain: 0.9 / max(peak, 0.05) };
}
// Los ruidos del equipo son bucles (0 trotar, 1 correr): se usan enteros, sin recortar.
// El mp3 puede traer unas muestras de relleno al principio; el bucle salta esas y dura lo
// que dura la grabación.
const GEAR_LEN = [10.5, 6.8],
  RELLENO = 1105 / 44100; // segundos
function loadSamples() {
  const hits = [tierra1, tierra2, tierra3, pared1, pared2, pared3, pared4];
  hits.push(casquillo1, casquillo2, casquillo3, casquillo4, concreto1, concreto2, concreto3, concreto4);
  hits.push(madera1, madera2, madera3, madera4, pasto1, pasto2, pasto3, pasto4);
  hits.push(maderaImp1, maderaImp2, maderaImp3, maderaImp4);
  hits.forEach((bytes, i) => {
    try {
      const p = a.decodeAudioData(
        bytes.slice().buffer,
        (buf) => {
          const s = trim(buf);
          if (s && i < 3) dirtHits[i] = s;
          else if (s && i < 7) wallHits[i - 3] = s;
          else if (s && i < 11) casingSets.metal[i - 7] = s;
          else if (s && i < 15) casingSets.concrete[i - 11] = s;
          else if (s && i < 19) casingSets.wood[i - 15] = s;
          else if (s && i < 23) casingSets.grass[i - 19] = s;
          else if (s) woodHits[i - 23] = s;
        },
        () => {},
      );
      p?.catch?.(() => {});
    } catch {}
  });
  [equipoTrotar, equipoCorrer].forEach((bytes, i) => {
    try {
      const p = a.decodeAudioData(
        bytes.slice().buffer,
        (buf) => {
          const n = Math.round(GEAR_LEN[i] * buf.sampleRate),
            skip = (buf.length - n) / buf.sampleRate >= RELLENO * 0.9 ? RELLENO : 0;
          gearLoops[i] = { buf, start: skip, len: GEAR_LEN[i] };
        },
        () => {},
      );
      p?.catch?.(() => {});
    } catch {}
  });
  [metal1, metal2, metal3, metal4, fusil, tanque, recarga, apuntar, agacharse, sinBalas, proyectil, granada, seguro, seguro2, vozCargado, pararse, proyectil2, proyectil3, proyectil4].forEach((bytes, i) => {
    try {
      const done = (buf) => {
        // El de apuntar empieza suave (la tela y el arma que suben): se conserva el comienzo.
        const s = trim(buf, i === 7 || i === 10 ? 0.002 : 0.02);
        if (!s) return;
        if (i < 4) metalHits[i] = s;
        else if (i === 4) rifleShot = s;
        else if (i === 5) tankShot = s;
        else if (i === 6) tankReload = s;
        else if (i === 7) aimSound = s;
        else if (i === 8) crouchSound = s;
        else if (i === 9) drySound = s;
        else if (i === 11) grenadeSound = s;
        else if (i === 12) pinSound = s;
        else if (i === 13) pinSound2 = s;
        else if (i === 14) loadedVoice = s;
        else if (i === 15) standSound = s;
        else {
          // El proyectil se acerca, pasa y se aleja: se guarda cuándo pasa (el pico).
          const d = buf.getChannelData(0),
            from = Math.floor(s.start * buf.sampleRate);
          let at = from;
          for (let k = from; k < d.length; k++) if (abs(d[k]) > abs(d[at])) at = k;
          shellSounds[i === 10 ? 0 : i - 15] = { ...s, peak: (at - from) / buf.sampleRate };
        }
      };
      const p = a.decodeAudioData(bytes.slice().buffer, done, () => {});
      p?.catch?.(() => {});
    } catch {}
  });
}
// Reproduce una grabación en un punto del mundo, con el mismo viaje que el resto:
// retraso por distancia, aire que apaga los agudos, panorama 3D y eco del valle.
// Sin pos suena en primera persona, en estéreo y sin panorama.
// o: { at (retraso en segundos), skip (segundos que se saltea del comienzo), wet,
//      cut (segundos que dura como máximo), lowpass (tope de agudos) }
function sample(s, pos, vol, rate, ref, o = {}) {
  if (!a || !active || !dry || !s) return null;
  if (pos && !fin(pos)) return null;
  if (!Number.isFinite(rate) || rate <= 0) return false;
  if (full(o)) return false;
  const d = far(pos),
    t = a.currentTime + (o.at || 0) + d / SPEED_OF_SOUND,
    skip = o.skip || 0,
    len = (min(s.dur, o.cut ?? s.dur) - skip) / rate;
  if (len <= 0.05) return false;
  const src = a.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  const f = a.createBiquadFilter();
  const nyq = min(18000, a.sampleRate * 0.45);
  f.type = 'lowpass';
  f.frequency.value = max(20, min(nyq, o.lowpass ?? nyq, pos ? 600 + min(17000, nyq - 600) * exp(-d / 110) : nyq));
  f.Q.value = 0.5;
  const g = a.createGain(),
    rawV = vol * s.gain,
    v = min(2.2, max(0.0001, Number.isFinite(rawV) ? rawV : 0.0001)),
    fade = o.cut ? 0.12 : 0.04;
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + max(0, len - fade));
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  // Ahogo: el disparo siguiente baja la cola de este sin tocar la envolvente.
  const choke = a.createGain();
  let node = src.connect(f).connect(g).connect(choke);
  if (pos) node = node.connect(panner3d(pos, ref, t + len));
  node.connect(bus.combat.dry);
  const send = a.createGain();
  send.gain.value = (o.wet ?? 0.1) + (pos ? 0.45 * sat(d / 280) : 0);
  node.connect(send).connect(bus.combat.wet);
  // Adentro de una casa todo lo cercano rebota en las paredes, no en el valle.
  const room = o.room ?? (d < 14 ? 0.28 * space(null) : 0);
  if (room > 0.01) {
    const r = a.createGain();
    r.gain.value = room;
    node.connect(r).connect(bus.combat.room);
  }
  voices++;
  let ended = false;
  const dec = () => {
    if (!ended) {
      ended = true;
      voices = max(0, voices - 1);
    }
  };
  src.onended = dec;
  setTimeout(dec, max(120, (len + (o.at || 0) + 0.6) * 1000));
  try {
    src.start(t, max(0, s.start + skip), max(0.01, len * rate));
  } catch {
    dec();
    return false;
  }
  return { choke, src, t };
}
// En automático, apaga suave y detiene el tiro anterior para que no se acumulen colas ni se
// sature el límite de voces o el compresor.
const lastBy = new Map();
function chokeOwn(prev, t, tail = 0.022) {
  if (!prev || t - prev.t > 2.2) return;
  try {
    prev.choke.gain.cancelScheduledValues(t);
    prev.choke.gain.setTargetAtTime(0.0001, t, tail);
    prev.src.stop(t + tail * 5.5);
  } catch {}
}
// Grabaciones de otros módulos (blindaje, restos): se decodifican con el mismo contexto y
// suenan con el mismo viaje que las demás. loadClip() devuelve un contenedor que se llena al decodificar.
const extraClips = [];
function decodeClip(h) {
  if (!a || h.busy) return;
  h.busy = true;
  try {
    const p = a.decodeAudioData(h.bytes.slice().buffer, (buf) => (h.s = trim(buf, h.lead)), () => {});
    p?.catch?.(() => {});
  } catch {}
}
export function loadClip(bytes, lead = 0.02) {
  const h = { bytes, lead, s: null, busy: false };
  extraClips.push(h);
  decodeClip(h);
  return h;
}
export function playClip(h, pos, vol, rate, ref, o) {
  lastCombat = a ? a.currentTime : 0;
  return sample(h?.s, pos, vol, rate, ref, o);
}
function panner3d(pos, ref, until = a.currentTime + 1) {
  const p = a.createPanner();
  p.panningModel = panModel(far(pos), until);
  p.distanceModel = 'inverse';
  p.refDistance = ref;
  p.rolloffFactor = 0.9;
  p.maxDistance = 3000;
  if (p.positionX) {
    kRate(p.positionX, p.positionY, p.positionZ);
    p.positionX.value = pos.x;
    p.positionY.value = pos.y ?? L.y;
    p.positionZ.value = pos.z;
  } else p.setPosition(pos.x, pos.y ?? L.y, pos.z);
  return p;
}
// Bala contra la chapa de un vehículo: una de las cuatro grabaciones al azar, nunca
// la misma dos veces seguidas, con un poco de cambio de tono y de volumen en cada una.
function metalHit(pos) {
  const ready = metalHits.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastMetal);
  if (!ready.length) return false;
  const i = ready[Math.floor(random() * ready.length)];
  lastMetal = i;
  return sample(metalHits[i], pos, rnd(0.5, 0.66), rnd(0.9, 1.1), 5) !== null;
}
// Bala contra una pared o una roca: una de las cuatro grabaciones, igual que en la tierra.
function wallHit(pos) {
  const ready = wallHits.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastWall);
  if (!ready.length) return false;
  const i = ready[Math.floor(random() * ready.length)];
  lastWall = i;
  return sample(wallHits[i], pos, rnd(0.45, 0.58), rnd(0.9, 1.1), 4) !== null;
}
// Bala contra madera (árboles, cajones, graneros, postes): una de las cuatro grabaciones,
// nunca la misma dos veces seguidas, con variación sutil de tono y volumen.
function woodHit(pos) {
  const ready = woodHits.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastWood);
  if (!ready.length) return false;
  const i = ready[Math.floor(random() * ready.length)];
  lastWood = i;
  return sample(woodHits[i], pos, rnd(0.5, 0.65), rnd(0.92, 1.08), 4) !== null;
}
// Bala contra la tierra: una de las tres grabaciones al azar, nunca la misma dos veces
// seguidas, con un poco de cambio de tono y de volumen en cada una.
function dirtHit(pos) {
  const ready = dirtHits.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastDirt);
  if (!ready.length) return false;
  const i = ready[Math.floor(random() * ready.length)];
  lastDirt = i;
  return sample(dirtHits[i], pos, rnd(0.42, 0.56), rnd(0.9, 1.1), 4) !== null;
}

// ---------- Armas ----------
// Disparo propio (pos nula) o de otro soldado. Suena la grabación del fusil, con un
// poco de cambio de tono y de volumen en cada tiro. Con silenciador (o.suppressed) la
// misma grabación pierde los agudos, el estampido y casi toda la cola.
const layeredBy = new Map();
export function shot(pos = null, o = {}) {
  const gun = o.gun || 0;
  // Con silenciador suena la grabación propia de esa arma silenciada + mecánica.
  if (o.suppressed) return shotQuiet(pos, gun);
  const own = !pos,
    d = far(pos);
  lastCombat = a ? a.currentTime : 0;
  // Perfil acústico por calibre: [0:AR-4, 1:FAL-7, 2:C-9, 3:P-9, 4:P-45]
  const prof = [
    { vol: 1.55, wet: 0.16, sub: 145, to: 36, subDur: 0.13, subVol: 0.62, crack: 2900, crackVol: 0.55, bolt: 4200, echo: 0.18 }, // AR-4
    { vol: 1.85, wet: 0.22, sub: 122, to: 28, subDur: 0.18, subVol: 0.88, crack: 2300, crackVol: 0.65, bolt: 3300, echo: 0.25 }, // FAL-7
    { vol: 1.38, wet: 0.12, sub: 175, to: 48, subDur: 0.09, subVol: 0.45, crack: 3300, crackVol: 0.46, bolt: 4700, echo: 0.12 }, // C-9
    { vol: 1.35, wet: 0.13, sub: 195, to: 58, subDur: 0.08, subVol: 0.42, crack: 3600, crackVol: 0.5, bolt: 5000, echo: 0.12 },  // P-9
    { vol: 1.52, wet: 0.15, sub: 158, to: 42, subDur: 0.11, subVol: 0.58, crack: 2700, crackVol: 0.54, bolt: 4100, echo: 0.15 }, // P-45
  ][gun] || {
    // 7: AL-100 (ametralladora) y 8: TP-8 (rifle de cerrojo, el golpe más grande y con eco largo).
    7: { vol: 1.62, wet: 0.18, sub: 132, to: 32, subDur: 0.15, subVol: 0.7, crack: 2600, crackVol: 0.58, bolt: 3800, echo: 0.2 },
    8: { vol: 2.0, wet: 0.3, sub: 98, to: 24, subDur: 0.26, subVol: 1.0, crack: 2000, crackVol: 0.75, bolt: 2600, echo: 0.38 },
    // KR-47: más grave y áspero. SG-12: un golpe ancho, casi sin chasquido. SB-5: seco y corto.
    10: { vol: 1.75, wet: 0.19, sub: 128, to: 30, subDur: 0.16, subVol: 0.8, crack: 2150, crackVol: 0.7, bolt: 2700, echo: 0.22 },
    11: { vol: 2.05, wet: 0.26, sub: 88, to: 22, subDur: 0.27, subVol: 1.15, crack: 1250, crackVol: 0.55, bolt: 2300, echo: 0.33 },
    12: { vol: 1.28, wet: 0.1, sub: 188, to: 54, subDur: 0.075, subVol: 0.4, crack: 3100, crackVol: 0.36, bolt: 5200, echo: 0.1 },
    13: { vol: 1.95, wet: 0.27, sub: 108, to: 26, subDur: 0.22, subVol: 0.95, crack: 2250, crackVol: 0.72, bolt: 3000, echo: 0.33 },
    14: { vol: 1.66, wet: 0.19, sub: 126, to: 30, subDur: 0.15, subVol: 0.74, crack: 2300, crackVol: 0.62, bolt: 2900, echo: 0.21 },
    15: { vol: 1.36, wet: 0.13, sub: 188, to: 55, subDur: 0.085, subVol: 0.44, crack: 3400, crackVol: 0.5, bolt: 4700, echo: 0.12 },
    16: { vol: 1.92, wet: 0.24, sub: 116, to: 28, subDur: 0.2, subVol: 0.95, crack: 2000, crackVol: 0.75, bolt: 1900, echo: 0.3 },
    17: { vol: 1.26, wet: 0.11, sub: 200, to: 60, subDur: 0.07, subVol: 0.36, crack: 3700, crackVol: 0.44, bolt: 5400, echo: 0.1 },
  }[gun] || { vol: 1.55, wet: 0.16, sub: 145, to: 36, subDur: 0.13, subVol: 0.62, crack: 2900, crackVol: 0.55, bolt: 4200, echo: 0.18 };
  // Adentro: el estampido no se escapa. Rebota en paredes y techo, suma graves y tapa todo; el eco
  // del valle casi no entra. Si el tirador está adentro y uno afuera (o al revés), llega apagado.
  const here = space(null),
    there = own ? here : space(pos),
    same = own ? there : d < 16 ? min(here, there) : 0,
    wall = own ? 0 : max(0, max(here, there) - same);
  tuneRoom();
  const s = {
    vol: (own ? prof.vol : prof.vol * 1.18) * (1 + 0.35 * same) * (1 - 0.8 * wall),
    lowpass: 20000 * (1 - wall) ** 2 + 1000,
    room: 3.2 * same,
    cut: null,
    wet: (own ? prof.wet : prof.wet + 0.08) * (1 - 0.8 * same),
    priority: own,
    // Los disparos ajenos no se descartan por el límite blando.
    important: true,
  };
  // La C-9, la P-9 y la P-45 usan la grabación del fusil afinada (pitchBase): las tomas
  // propias que tenían eran casi silencio.
  // El TP-8 usa la toma del FAL-7 más grave; la AL-100, la del fusil un poco más baja.
  const heavy = { 8: 0.8, 10: 0.93, 11: 0.7, 13: 0.88, 14: 0.96, 16: 0.86 }[gun],
    big = heavy && kitClips.gun1;
  // Cada arma tiene su propia grabación; lo de arriba queda para los instantes en que todavía no cargó.
  const real = rec['armas/disparo-' + gun];
  const gunClip = real || big || (gun > 0 && kitClips['gun' + gun]) || rifleShot;
  const pitchBase = real ? 1 : big ? heavy : gun > 9 ? { 12: 1.2, 15: 1.26, 17: 1.34 }[gun] || 1 : gun > 0 && kitClips['gun' + gun] ? 1 : [1, 0.88, 1.14, 1.24, 1.06, 1, 1, 0.95, 0.82][gun] || 1;
  const k = real ? rnd(0.975, 1.025) : rnd(0.95, 1.05);
  const played = sample(gunClip, pos, s.vol * rnd(0.94, 1.06), k * pitchBase, 20, s);
  if (played === null) return synthShot(pos, false);
  if (!played) return;
  if (own) {
    chokeOwn(lastOwn, played.t);
    lastOwn = played;
  } else if (o.who != null) {
    // Cada tirador ajeno corta la cola de su tiro anterior, como el propio: con 32 jugadores
    // las colas encimadas llenaban el límite de voces (se perdían sonidos) y sumadas
    // saturaban el bus maestro.
    chokeOwn(lastBy.get(o.who), played.t, 0.045);
    lastBy.set(o.who, played);
    if (lastBy.size > 64) lastBy.delete(lastBy.keys().next().value);
  }
  // Capas balísticas reales: golpe en el pecho (sub-grave), chasquido supersónico y cerrojo/corredera.
  // Un tirador ajeno en automático lleva las capas extra en un tiro sí y otro no: la grabación
  // ya suena en cada tiro y así un tiroteo pide la mitad de voces.
  if (!own && o.who != null) {
    if (played.t - (layeredBy.get(o.who) ?? -9) < 0.15) return;
    layeredBy.set(o.who, played.t);
    if (layeredBy.size > 64) layeredBy.delete(layeredBy.keys().next().value);
  }
  const punchScale = (own ? 1 : 0.85) * (real ? 0.72 : 1);
  voice({ pos, tone: true, dur: prof.subDur * (1 + 0.7 * same), freq: prof.sub * k, to: prof.to, vol: prof.subVol * punchScale * (1 + 0.9 * same) * (1 - 0.7 * wall), wet: own ? 0.08 : 0.14, room: 1.1 * same, ref: 18 });
  if (same > 0.4) {
    // Golpe de presión contra las paredes y la bofetada del rebote, un instante después.
    voice({ pos, dur: 0.3, freq: 420 * k, sweep: 110, filter: 'lowpass', vol: 1.9 * same * (0.35 + 0.65 * prof.subVol), wet: 0, room: 1.6, ref: 14, important: true });
    voice({ pos, tone: true, at: 0.006, dur: 0.26, freq: 92 * k, to: 47, vol: 1.2 * same * (0.4 + 0.6 * prof.subVol), wet: 0, room: 0.5, ref: 14 });
    voice({ pos, at: 0.011, dur: 0.075, freq: 1500 * k, q: 0.6, vol: 0.6 * same, wet: 0, room: 0.9, ref: 10 });
  }
  // Tiran adentro y uno está afuera: la casa retumba como un cajón y sale solo el grave.
  if (there > here + 0.4 && d < 90) voice({ pos, dur: 0.34, freq: 210 * k, sweep: 85, filter: 'lowpass', vol: 0.6 * wall * prof.subVol, wet: 0.1, ref: 10 });
  if ((own || d < 120) && wall < 0.6) {
    voice({ pos, dur: 0.026 + rnd(0, 0.012), freq: prof.crack * k, filter: 'highpass', q: 0.6, vol: prof.crackVol * punchScale, wet: own ? 0.08 : 0.18, ref: 18 });
  }
  if (own) {
    // Lo que se siente en el pecho y en el hombro: aire grave que empuja y el golpe seco de la culata.
    const peso = prof.subVol * (1 + 0.25 * same);
    voice({ dur: 0.085 + 0.05 * prof.subVol, freq: 330 * k, sweep: 90, filter: 'lowpass', q: 0.8, vol: 0.85 * peso, wet: 0.02, important: true });
    voice({ at: 0.004, dur: 0.022, freq: 900 * k, filter: 'bandpass', q: 0.9, vol: 0.42 * peso, wet: 0.02 });
    voice({ at: isShort(gun) ? 0.018 : 0.015, dur: 0.028, freq: prof.bolt * k, q: 2.6, vol: 0.34, wet: 0.03 });
  }
  // Lejos solo llega el "pop" grave.
  if (!own && d > 120) voice({ pos, dur: 0.36, freq: 520 * k, filter: 'lowpass', vol: 1.05, wet: 0.55, ref: 28 });
  // Eco del valle: espaciado en ráfaga para no acumular voces ni tapar cada disparo.
  // Ajenos: un eco cada 0,3 s como mucho entre todos, si no cuatro tiradores llenan el límite
  // de voces solo con ecos y se pierden los sonidos que importan.
  if (own ? played.t - lastEcho > 0.38 : played.t - lastEchoOther > 0.3) {
    if (own) lastEcho = played.t;
    else lastEchoOther = played.t;
    const echo = (own ? prof.echo : prof.echo * 0.72) * (1 - 0.8 * here);
    voice({ at: rnd(0.32, 0.62), dur: 0.48, freq: 780, filter: 'lowpass', vol: echo, pan: rnd(-0.85, 0.85), wet: 0.55, pos: null });
    voice({ at: rnd(0.85, 1.35), dur: 0.65, freq: 500, filter: 'lowpass', vol: echo * 0.52, pan: rnd(-0.9, 0.9), wet: 0.65 });
  }
}
// Disparo sintetizado: el de antes, para los primeros instantes mientras se carga la grabación.
function synthShot(pos, quiet) {
  const own = !pos,
    d = far(pos),
    k = rnd(0.93, 1.07),
    v = (own ? 0.72 : 1.15) * (quiet ? 0.35 : 1);
  if (!quiet && (own || d < 160)) voice({ pos, dur: 0.05 + rnd(0, 0.02), freq: 2600 * k, filter: 'highpass', vol: 0.85 * v, wet: 0.2, q: 0.5 });
  voice({ pos, tone: true, dur: 0.16, freq: 150 * k, to: 38, vol: 0.95 * v, wet: 0.1, ref: 14 });
  voice({ pos, dur: (quiet ? 0.12 : 0.26) * k, freq: (quiet ? 700 : 1250) * k, filter: 'lowpass', vol: 0.65 * v, wet: quiet ? 0.05 : 0.35, q: 0.4 });
  if (own) voice({ at: 0.012, dur: 0.035, freq: 4300 * k, q: 3, vol: 0.22, wet: 0.02 }); // cerrojo
  if (quiet) return;
  if (!own && d > 140) voice({ pos, dur: 0.34, freq: 520 * k, filter: 'lowpass', vol: 0.8, wet: 0.5, ref: 25 }); // "pop" lejano
  const echo = own ? 0.13 : 0.09;
  voice({ at: rnd(0.42, 0.75), dur: 0.45, freq: 700, filter: 'lowpass', vol: echo, pan: rnd(-0.8, 0.8), wet: 0.5, pos: null });
  voice({ at: rnd(1.0, 1.5), dur: 0.6, freq: 480, filter: 'lowpass', vol: echo * 0.5, pan: rnd(-0.9, 0.9), wet: 0.6 });
}
// Llevar el arma a la cara para apuntar (clic derecho o botón de apuntar). Suena al
// empezar a apuntar, acompañando la subida del arma; no se repite si se suelta y se vuelve
// a apuntar enseguida.
export function aim() {
  if (!a || a.currentTime - lastAim < 0.3) return;
  lastAim = a.currentTime;
  sample(aimSound, null, rnd(0.5, 0.58), rnd(0.97, 1.03), 1, { wet: 0.02 });
}
// Proyectil de tanque que pasa cerca: el silbido grave que se acerca y se aleja, con el
// momento más fuerte justo cuando pasa. pos = punto más cercano, at = cuándo pasa,
// closeness = 0 (a 12 m) a 1 (rozando).
// Hay cuatro versiones (la grabación original, una más grave, una más aguda y una que llega
// de golpe y se aleja lenta): sale una al azar, nunca la misma dos veces seguidas.
export function shellby(pos, at, closeness) {
  const ready = shellSounds.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastShell);
  if (!a || !ready.length) return;
  const i = ready[Math.floor(random() * ready.length)],
    shell = shellSounds[i];
  lastShell = i;
  lastCombat = a.currentTime;
  const lead = shell.peak;
  sample(shell, pos, 0.5 + 0.6 * closeness, rnd(0.96, 1.04), 6, {
    at: max(0, at - lead),
    skip: max(0, lead - at),
    wet: 0.06,
    important: true,
  });
}
// Cambio de postura (agacharse, tirarse, pararse, levantarse): tomas reales de tela gruesa, correas y, al ir al piso, la
// mano y el cuerpo que apoyan (herramientas/sonidos/posturas.py). Es un sonido chico: acompaña, no tapa.
// from y to: 0 de pie, 1 agachado, 2 cuerpo a tierra. surface: sobre qué cae.
export function posture(pos, from, to, dur, surface = 'grass') {
  if (!a || (pos && far(pos) > 24)) return;
  const down = to > from,
    floor = from > 1 || to > 1,
    s = take('cuerpo/' + (floor ? (down ? 'tirar' : 'levantar') : down ? 'agachar' : 'parar'), 3);
  clip(s, pos, (pos ? 1 : 0.62) * rnd(0.88, 1.04), rnd(0.96, 1.05), 1.8, 24, 0.02);
  // Lo que cruje debajo al acostarse, apenas y a su tono.
  if (down && floor) clip(surface === 'hard' ? take('pasos/piedra', 4) : take('pasos/pasto', 4), pos, pos ? 0.16 : 0.09, rnd(0.94, 1.04), 1.8, 18, 0.02, { at: dur * 0.8 });
}
// Bala que pasa cerca. pos: el punto más cercano; at: cuándo pasa; closeness: 1 pegada, 0 a 5 m; o.dir: hacia dónde
// va; o.speed. Las supersónicas rompen el aire: a menos de 5 m se oye el chasquido, y las que rozan además zumban.
// Las lentas (pistola, silenciador) solo hacen el soplido. Cada una suena distinta y cruza de un lado al otro.
let nextCrack = 0,
  nextWhiz = 0;
export function flyby(pos, at, closeness, { dir = null, speed = 850 } = {}) {
  if (!a) return;
  lastCombat = a.currentTime;
  const t = a.currentTime + at,
    v = 0.28 + 0.72 * closeness * closeness,
    // Cruza unos metros a cada lado mientras suena.
    move = dir ? [pos.x - dir.x * 7, pos.y - dir.y * 7, pos.z - dir.z * 7, pos.x + dir.x * 9, pos.y + dir.y * 9, pos.z + dir.z * 9] : null;
  if (speed < 400) {
    if (t < nextWhiz) return;
    nextWhiz = t + rnd(0.07, 0.14);
    if (!clip(take('balas/bala-lenta', 3), pos, 0.85 * v, rnd(0.84, 1.2), 2.2, 14, 0.05, { at: max(0, at - 0.12), move, important: closeness > 0.6 })) voice({ pos, at, dur: 0.1, freq: rnd(900, 1300), sweep: 420, q: 0.8, vol: 0.4 * v, ref: 3 });
    return;
  }
  // En una ráfaga pasan todas juntas: se oyen casi todas, pero ninguna tapa a la anterior.
  if (t >= nextCrack) {
    nextCrack = t + rnd(0.045, 0.085);
    const near = closeness > 0.42;
    if (!clip(take(near ? 'balas/bala-seca' : 'balas/bala-lejos', near ? 5 : 3), pos, (near ? 1.05 : 0.8) * v + 0.12, rnd(0.86, 1.18), 3.2, 14, 0.14, { at, important: near }))
      voice({ pos, at, dur: 0.03, freq: rnd(2300, 2900), filter: 'highpass', q: 0.5, vol: 0.42 * v, wet: 0.08, ref: 3 });
  }
  if (closeness < 0.45 || t < nextWhiz) return;
  nextWhiz = t + (closeness > 0.8 ? rnd(0.05, 0.16) : rnd(0.12, 0.4));
  clip(take('balas/bala-roza', 7), pos, 0.95 * v, rnd(0.8, 1.22), 2.2, 12, 0.05, { at: max(0, at - 0.1), move, important: closeness > 0.75 });
}
export function grenadeDrop(pos){if(!clip(kitClips.drop,pos,.74,rnd(.92,1.08),4,55))casing('metal',pos)}
export function bounce(pos){if(!clip(kitClips.bounce,pos,1,rnd(.94,1.06),12,400))impact('metal',pos)}
export function slash(pos){if(!clip(take('mundo/tajo',2),pos,.6,rnd(.94,1.08),2,30,.04))voice({pos,dur:.19,freq:940,sweep:170,vol:.46,ref:2})}
export function impact(kind, pos) {
  if (kind === 'wood') {
    if (far(pos) > 140) return;
    if (woodHit(pos)) return;
    if (!clip(kitClips.wood, pos, 0.85, rnd(0.91, 1.07), 5, 140)) casing('wood', pos);
    return;
  }
  if (far(pos) > 140) return;
  if (kind === 'dirt') {
    if (dirtHit(pos)) return;
    // Si las grabaciones todavía no se cargaron, queda el sonido sintetizado.
    voice({ pos, dur: 0.13, freq: 700, filter: 'lowpass', vol: 0.5, ref: 4 });
    voice({ pos, tone: true, dur: 0.07, freq: 95, to: 45, vol: 0.4, ref: 4 });
  } else if (kind === 'stone') {
    if (wallHit(pos)) return;
    voice({ pos, dur: 0.06, freq: 2600, q: 1.5, vol: 0.55, ref: 4 });
    voice({ pos, at: 0.02, dur: 0.22, freq: 1500, filter: 'lowpass', vol: 0.18, ref: 4 });
  } else if (kind === 'metal') {
    if (metalHit(pos)) return;
    // Si las grabaciones todavía no se cargaron, queda el sonido sintetizado.
    voice({ pos, tone: true, type: 'triangle', dur: 0.3, freq: rnd(2100, 2900), to: rnd(1700, 2100), vol: 0.22, ref: 5 });
    voice({ pos, dur: 0.03, freq: 5200, filter: 'highpass', vol: 0.5, ref: 5 });
    if (random() < 0.35) voice({ pos, tone: true, type: 'sawtooth', at: 0.02, dur: 0.38, freq: rnd(3000, 4200), to: 800, vol: 0.07, ref: 6 });
  } else if (kind === 'flesh') {
    if (clip(take('mundo/carne', 3), pos, 0.72, rnd(0.92, 1.1), 4, 70, 0.05)) return;
    voice({ pos, dur: 0.08, freq: 480, filter: 'lowpass', vol: 0.45, ref: 4 });
  }
}
// Casquillo que cae sobre metal, concreto, madera o pasto: una de las cuatro grabaciones del latón
// rebotando en ese material, al azar sin repetir la anterior. pos nula es el propio.
export function casing(on, pos = null) {
  if (pos && far(pos) > 25) return;
  const set = casingSets[on] || [],
    ready = set.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== lastCasing[on]);
  if (!ready.length) return tink(pos);
  const i = ready[Math.floor(random() * ready.length)];
  lastCasing[on] = i;
  sample(set[i], pos, pos ? rnd(0.3, 0.4) : rnd(0.22, 0.3), rnd(0.92, 1.08), 2, { wet: 0.02 });
}
export function tink(pos = null) {
  const f = rnd(4800, 6400);
  voice({ pos, tone: true, type: 'triangle', dur: 0.05, freq: f, to: f * 0.92, vol: 0.06, ref: 2, wet: 0.02, range: 25 });
  voice({ pos, tone: true, type: 'triangle', at: rnd(0.07, 0.12), dur: 0.04, freq: f * 1.08, to: f, vol: 0.03, ref: 2, wet: 0.02, range: 25 });
}
// Vidrio: golpe seco, estallido agudo y pedacitos que caen al piso.
export function glass(pos) {
  if (pos && far(pos) > 90) return;
  if (clip(take('mundo/vidrio', 3), pos, 1.05, rnd(0.92, 1.08), 5, 90, 0.16)) return;
  voice({ pos, dur: 0.05, freq: 2600, q: 0.8, vol: 0.5, ref: 5, wet: 0.1 });
  voice({ pos, dur: 0.22, freq: rnd(6200, 7400), sweep: 4200, q: 1.1, vol: 0.55, ref: 5, wet: 0.14 });
  voice({ pos, at: 0.03, dur: 0.38, freq: rnd(8800, 10500), sweep: 6500, q: 1.6, vol: 0.26, ref: 5, wet: 0.16 });
  for (let i = 0; i < (mobile ? 7 : 13); i++) {
    const f = rnd(3100, 7800);
    voice({ pos, tone: true, type: i % 2 ? 'sine' : 'triangle', at: rnd(0.02, 0.2) + (i > 5 ? rnd(0.15, 0.6) : 0), dur: rnd(0.04, 0.13), freq: f, to: f * rnd(0.985, 1), vol: rnd(0.03, 0.085), ref: 4, wet: 0.12, range: 60 });
  }
}
// Puerta de madera: pestillo y bisagra al abrir, golpe contra el marco al cerrar.
export function woodDoor(pos, open) {
  if (pos && far(pos) > 40) return;
  if (open && clip(rec['mundo/puerta-abre'], pos, 0.75, rnd(0.93, 1.05), 3, 40, 0.1)) return;
  if (!open && rec['mundo/puerta-cierra']) {
    // El golpe llega cuando la hoja termina de girar.
    setTimeout(() => clip(rec['mundo/puerta-cierra'], pos, 1, rnd(0.93, 1.05), 3.5, 40, 0.14), 380);
    return;
  }
  if (open) {
    voice({ pos, dur: 0.03, freq: 2300, q: 2.5, vol: 0.64, ref: 3, wet: 0.08 });
    voice({ pos, at: 0.02, dur: 0.09, freq: 260, filter: 'lowpass', vol: 1.44, ref: 3, wet: 0.1 });
    for (let i = 0; i < 4; i++) voice({ pos, tone: true, type: 'sawtooth', at: 0.05 + i * 0.055 + rnd(0, 0.02), dur: 0.05, freq: 310 + i * 42 + rnd(-20, 20), to: 350 + i * 50, vol: 0.0512, ref: 3, wet: 0.1, range: 25 });
  } else {
    voice({ pos, at: 0.38, dur: 0.12, freq: 190, filter: 'lowpass', vol: 2.4, ref: 3.5, wet: 0.14 });
    voice({ pos, at: 0.385, dur: 0.04, freq: 1500, q: 1.4, vol: 0.64, ref: 3, wet: 0.1 });
    voice({ pos, at: 0.42, dur: 0.025, freq: 3100, q: 3, vol: 0.384, ref: 3, wet: 0.06 });
  }
}
// ---------- Ruidos y gritos de combate ----------
// Esfuerzos, jadeos, quejidos y chasquidos de radio sintetizados por formantes (y con soporte
// automático si más adelante se suman grabaciones reales en kitClips['shout_' + kind]).
const shoutAt = {};
const SHOUT_GAP = { reload: 2.2, kill: 1.4, hurt: 0.45, down: 0.65, grenade: 1.2, revive: 1.5 };
function formantGrunt(pos, f0, f1, dur, F1, F2, vol, busName = 'combat', at = 0) {
  if (!a || !active || !dry) return;
  if (pos && !fin(pos)) return;
  const d = far(pos);
  if (pos && d > 48) return;
  if (voices > (mobile ? 36 : 72)) return;
  const t = a.currentTime + at + (pos ? d / SPEED_OF_SOUND : 0);
  if (!Number.isFinite(t) || !Number.isFinite(dur) || dur <= 0.02) return;
  const nyq = min(18000, (a.sampleRate || 48000) * 0.45);
  const src = a.createOscillator();
  src.type = 'sawtooth';
  src.frequency.setValueAtTime(max(45, f0), t);
  src.frequency.exponentialRampToValueAtTime(max(45, f1), t + dur);
  const b1 = a.createBiquadFilter(),
    b2 = a.createBiquadFilter(),
    g1 = a.createGain(),
    g2 = a.createGain(),
    outG = a.createGain();
  b1.type = 'bandpass';
  b1.frequency.setValueAtTime(min(nyq, F1), t);
  b1.Q.value = 5.5;
  b2.type = 'bandpass';
  b2.frequency.setValueAtTime(min(nyq, F2), t);
  b2.Q.value = 7;
  g1.gain.value = 0.72;
  g2.gain.value = 0.45;
  const v = min(0.55, max(0.01, vol));
  outG.gain.setValueAtTime(0.0001, t);
  outG.gain.linearRampToValueAtTime(v, t + min(0.03, dur * 0.25));
  outG.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(b1).connect(g1).connect(outG);
  src.connect(b2).connect(g2).connect(outG);
  let node = outG;
  if (pos) node = node.connect(panner3d(pos, 6, t + dur));
  const targetBus = bus[busName] || bus.combat;
  node.connect(targetBus.dry);
  if (pos) {
    const send = a.createGain();
    send.gain.value = 0.14 + 0.35 * sat(d / 120);
    node.connect(send).connect(targetBus.wet);
  }
  voices++;
  let ended = false;
  const dec = () => {
    if (!ended) {
      ended = true;
      voices = max(0, voices - 1);
    }
  };
  src.onended = dec;
  setTimeout(dec, max(150, (dur + at + 0.6) * 1000));
  try {
    src.start(t);
    src.stop(t + dur + 0.03);
  } catch {
    dec();
  }
}
// Frases grabadas (voces.js decide cuáles y cuándo): voz-frase.mp3. Se abren la primera vez que hacen falta y se
// guardan las últimas, para no llenar la memoria del celular. Devuelve cuánto dura, o 0 si todavía no está lista.
const spoken = new Map(),
  VOICE = ['us1', 'us2', 'ru1', 'ru2'];
export const hasVoices = () => Object.keys(VOICES).length > 0;
export function speak(who, line, pos, tone = 1) {
  // Si falta esa voz, la otra del mismo bando.
  const key = [who, who ^ 1].map((w) => VOICE[w] + '-' + line + '.mp3').find((k) => VOICES[k]),
    bytes = VOICES[key];
  if (!a || !active || !dry || !bytes) return 0;
  let s = spoken.get(key);
  if (!s) {
    if (spoken.size > (mobile ? 24 : 80)) spoken.delete(spoken.keys().next().value);
    spoken.set(key, (s = { buf: null }));
    a.decodeAudioData(bytes.slice().buffer, (buf) => { const t = trim(buf); t ? Object.assign(s, t) : (s.dur = 0); }, () => (s.dur = 0))?.catch?.(() => {});
  } else spoken.delete(key), spoken.set(key, s); // la más usada, al final
  if (s.dur === 0) return 0;
  // Todavía se está abriendo: suena apenas esté.
  if (!s.buf) return setTimeout(() => s.buf && clip(s, pos, pos ? 1.25 : 0.62, tone, 5, 60, pos ? 0.16 : 0.05), 60), 1.4;
  clip(s, pos, pos ? 1.25 : 0.62, tone, 5, 60, pos ? 0.16 : 0.05);
  return s.dur / tone;
}
export function combatShout(kind, pos = null) {
  if (kind !== 'hurt' && hasVoices()) return; // ya lo dice la grabación
  if (!a || !active || !dry) return;
  if (pos && !fin(pos)) return;
  const t = a.currentTime,
    key = kind + (pos ? ':3d' : ':me');
  if (t - (shoutAt[key] ?? -99) < (SHOUT_GAP[kind] ?? 1)) return;
  shoutAt[key] = t;
  const own = !pos,
    real = kitClips['shout_' + kind];
  if (real) {
    clip(real, pos, own ? 0.68 : 0.78, rnd(0.93, 1.07), 6, 48, own ? 0.05 : 0.18, { priority: own });
    return;
  }
  const pitch = rnd(0.9, 1.12);
  if (kind === 'reload') {
    // Chasquido corto de radio + exhalación/gruñido de esfuerzo al cambiar cargador.
    if (own) {
      voice({ dur: 0.035, freq: 2400, q: 1.8, vol: 0.14, wet: 0.02, bus: 'ui' });
      voice({ tone: true, at: 0.015, dur: 0.035, freq: 1180, to: 980, vol: 0.05, wet: 0, bus: 'ui' });
    }
    formantGrunt(pos, 128 * pitch, 96 * pitch, rnd(0.14, 0.2), 520, 1180, own ? 0.19 : 0.24, own ? 'ui' : 'combat', 0.04);
    voice({ pos, at: 0.05, dur: rnd(0.16, 0.24), freq: 980, sweep: 540, filter: 'bandpass', q: 1.2, vol: own ? 0.14 : 0.16, ref: 6, range: 35, wet: own ? 0.02 : 0.14 });
  } else if (kind === 'kill') {
    // Confirmación táctica corta: doble tono de radio + exhalación firme de alivio.
    voice({ dur: 0.028, freq: 2700, q: 2, vol: 0.12, wet: 0.02, bus: 'ui', at: 0.04 });
    voice({ tone: true, type: 'triangle', at: 0.06, dur: 0.05, freq: 980, to: 1320, vol: 0.07, wet: 0.03, bus: 'ui' });
    formantGrunt(null, 152 * pitch, 118 * pitch, 0.16, 610, 1450, 0.15, 'ui', 0.08);
    voice({ at: 0.09, dur: 0.18, freq: 1200, sweep: 620, filter: 'bandpass', q: 1.1, vol: 0.11, wet: 0.03, bus: 'ui' });
  } else if (kind === 'hurt') {
    // Quejido seco / jadeo al recibir un impacto.
    const d = rnd(0.14, 0.24);
    formantGrunt(null, 175 * pitch, 82 * pitch, d, 680, 1260, 0.34, 'ui', 0);
    voice({ at: 0.02, dur: d + 0.08, freq: 1400, sweep: 520, filter: 'bandpass', q: 1.0, vol: 0.22, wet: 0.02, bus: 'ui' });
  } else if (kind === 'down') {
    // Quejido final en 3D cuando cae un soldado cerca.
    const d = rnd(0.28, 0.45);
    setTimeout(() => clip(take('mundo/caida', 2), pos, 0.85, rnd(0.92, 1.06), 4, 45, 0.06), 420);
    formantGrunt(pos, 158 * pitch, 68 * pitch, d, 560, 1080, 0.36, 'combat', 0.02);
    voice({ pos, at: 0.04, dur: d, freq: 860, sweep: 340, filter: 'bandpass', q: 1.1, vol: 0.2, ref: 6, range: 42, wet: 0.2 });
  } else if (kind === 'grenade') {
    // Gruñido corto de impulso al lanzar la granada.
    formantGrunt(pos, 145 * pitch, 185 * pitch, 0.13, 620, 1340, own ? 0.2 : 0.22, own ? 'ui' : 'combat', 0.08);
    voice({ pos, at: 0.08, dur: 0.18, freq: 1050, sweep: 680, filter: 'bandpass', q: 1.2, vol: own ? 0.14 : 0.15, ref: 6, range: 30, wet: 0.08 });
  } else if (kind === 'revive') {
    // Suspiro de alivio y chasquido de radio al reanimar o ser reanimado.
    voice({ dur: 0.03, freq: 2200, q: 2, vol: 0.1, wet: 0.02, bus: 'ui' });
    voice({ at: 0.04, dur: 0.34, freq: 720, sweep: 1180, filter: 'bandpass', q: 1.3, vol: 0.16, wet: 0.03, bus: 'ui' });
    formantGrunt(null, 118 * pitch, 102 * pitch, 0.2, 480, 1120, 0.12, 'ui', 0.12);
  }
}
// Recarga por etapas, al ritmo de los 2.4 s del AR-4.
// dry: arma vacía. Con bala en recámara no se cierra ningún cerrojo, así que la grabación se
// corta antes de ese golpe (el TP-8 siempre trabaja el cerrojo).
let ownReload = null;
export function stopReload() {
  if (!ownReload || !a) return;
  try {
    ownReload.choke.gain.setTargetAtTime(0.0001, a.currentTime, 0.03);
    ownReload.src.stop(a.currentTime + 0.18);
  } catch {}
  ownReload = null;
}
// Piezas que se oyen aparte de la grabación, en el momento en que la animación las mueve.
export function mech(kind, gun = -1) {
  // La recarga grabada de cada arma ya trae su tapa, su cerrojo o su tambor.
  if (kind !== 'magFall' && kind !== 'casing' && rec['armas/recarga-' + gun]) return;
  const o = { wet: 0.03 };
  if (kind === 'casing') {
    // Vaina que cae al piso al vaciar el revólver.
    const k = rnd(0.85, 1.2);
    voice({ ...o, tone: true, type: 'triangle', dur: 0.09, freq: 4300 * k, to: 3900 * k, vol: 0.1 });
    voice({ ...o, dur: 0.02, freq: 5200 * k, q: 4, vol: 0.22 });
  } else if (kind === 'lidUp') {
    voice({ ...o, dur: 0.03, freq: 3100, q: 3, vol: 0.3 });
    voice({ ...o, at: 0.05, dur: 0.16, freq: 1500, sweep: 2300, q: 1.6, vol: 0.16 });
  } else if (kind === 'lidDown') {
    voice({ ...o, dur: 0.09, freq: 420, filter: 'lowpass', vol: 0.75 });
    voice({ ...o, dur: 0.04, freq: 2600, q: 2, vol: 0.55 });
    voice({ ...o, at: 0.035, dur: 0.03, freq: 4100, q: 3, vol: 0.28 });
  } else if (kind === 'boltBack') {
    voice({ ...o, dur: 0.03, freq: 3400, q: 3.2, vol: 0.34 });
    voice({ ...o, at: 0.05, dur: 0.11, freq: 1900, sweep: 1200, q: 1.8, vol: 0.24 });
    voice({ ...o, at: 0.15, dur: 0.035, freq: 1500, q: 1.6, vol: 0.4 });
  } else if (kind === 'boltHome') {
    voice({ ...o, dur: 0.09, freq: 1300, sweep: 2100, q: 1.8, vol: 0.24 });
    voice({ ...o, at: 0.085, dur: 0.04, freq: 950, q: 1.2, vol: 0.5 });
    voice({ ...o, at: 0.15, dur: 0.028, freq: 3000, q: 3, vol: 0.38 });
  } else if (kind === 'magFall') {
    // El cargador vacío golpea el piso, a los pies.
    voice({ ...o, dur: 0.06, freq: 520, filter: 'lowpass', vol: 0.32 });
    voice({ ...o, dur: 0.05, freq: 2200, q: 2, vol: 0.16 });
    voice({ ...o, at: 0.11, dur: 0.04, freq: 1700, q: 2, vol: 0.09 });
  }
}
export function reload(pos = null, gun = 0, dry = true, secs = WEAPONS[gun]?.reload) {
  if (!pos ? random() < 0.78 : random() < 0.32) combatShout('reload', pos);
  const real = rec['armas/recarga-' + gun],
    s = real || (isShort(gun) ? kitClips.pistol : kitClips.reload);
  // Con bala en recámara no se toca el cerrojo. El de cerrojo y el revólver se accionan siempre.
  const cut = dry || gun === 8 || gun === 16 ? 1 : 0.855;
  if (!pos) stopReload();
  const played = s && clip(s, pos, real ? 0.62 : 0.72, s.dur / (secs || 2.4), 3, 40, 0.12, { cut, choke: !pos });
  if (played) {
    if (!pos && played.choke) ownReload = played;
    return;
  }
  const o = { pos, ref: 3, wet: 0.04 };
  voice({ ...o, at: 0.3, dur: 0.03, freq: 3200, q: 2, vol: 0.4 }); // botón del cargador
  voice({ ...o, at: 0.36, dur: 0.14, freq: 1500, q: 1.2, vol: 0.22, sweep: 900 }); // sale el cargador
  voice({ ...o, at: 1.32, dur: 0.05, freq: 850, filter: 'lowpass', vol: 0.55 }); // entra
  voice({ ...o, at: 1.33, dur: 0.02, freq: 4200, filter: 'highpass', vol: 0.4 });
  voice({ ...o, at: 1.92, dur: 0.1, freq: 2300, q: 1.5, vol: 0.3, sweep: 1600 }); // tira la manija
  voice({ ...o, at: 2.03, dur: 0.035, freq: 2700, q: 2.5, vol: 0.5 }); // cierra el cerrojo
  voice({ ...o, at: 2.05, dur: 0.05, freq: 600, filter: 'lowpass', vol: 0.3 });
}
// Gatillo sin balas: el clic seco del mecanismo, una vez por cada apretada.
const DRY = { 0: 'fusil', 1: 'cerrojo', 2: 'subfusil', 3: 'pistola', 4: 'acero', 7: 'kr', 8: 'cerrojo', 10: 'kr', 11: 'escopeta', 12: 'subfusil', 13: 'fusil', 14: 'kr', 15: 'pistola', 16: 'revolver', 17: 'pistola' };
export function empty(gun = 0) {
  if (clip(rec['armas/seco-' + DRY[gun]], null, rnd(0.42, 0.5), rnd(0.97, 1.03), 1, 10, 0.02, { priority: true })) return;
  if (sample(drySound, null, rnd(0.5, 0.58), rnd(0.96, 1.04), 1, { wet: 0.02 }) !== null) return;
  voice({ dur: 0.03, freq: 3600, q: 3, vol: 0.3, wet: 0.02 });
}

// ---------- Cuerpo y pasos ----------
// surface: 'grass' | 'gravel'. kind: 0 agachado, 1 caminar, 2 correr.
// scale: más bajo al ir despacio (stick apenas inclinado), de 0,5 a 1.
export function footstep(pos, surface, kind, scale = 1) {
  const v = [0.35, 0.6, 0.95][kind] * (pos ? 1.3 : 0.5) * max(0.4, min(1, Number.isFinite(scale) ? scale : 1));
  const o = { pos, ref: 3, wet: 0.03, range: 45 };
  const [base, n] = surface === 'gravel' ? ['pasos/tierra', 6] : surface === 'hard' ? ['pasos/piedra', 4] : surface === 'wood' ? ['', 0] : ['pasos/pasto', 4];
  if (n && clip(take(base, n), pos, 0.62 * v, rnd(0.92, 1.08), 3, 45, surface === 'hard' ? 0.08 : 0.03)) return;
  if (surface === 'hard' || surface === 'wood') {
    if (clip(kitClips.woodStep, pos, 0.72 * v, rnd(0.94, 1.07), 3, 45, 0.04)) return;
    // Madera o piedra: golpe seco con un chasquido de suela
    voice({ ...o, dur: 0.06, freq: rnd(380, 520), filter: 'lowpass', vol: 0.6 * v });
    voice({ ...o, dur: 0.025, freq: rnd(2400, 3400), q: 2, vol: 0.22 * v });
  } else if (surface === 'gravel') {
    voice({ ...o, dur: 0.12, freq: rnd(1700, 2600), q: 0.9, vol: 0.5 * v });
    voice({ ...o, at: rnd(0.01, 0.03), dur: 0.03, freq: rnd(3500, 5500), q: 3, vol: 0.25 * v });
    voice({ ...o, at: rnd(0.04, 0.07), dur: 0.025, freq: rnd(3000, 5000), q: 3, vol: 0.18 * v });
  } else {
    voice({ ...o, dur: 0.1, freq: rnd(900, 1300), filter: 'lowpass', vol: 0.45 * v });
    voice({ ...o, at: 0.01, dur: 0.14, freq: rnd(3000, 4200), q: 0.8, vol: 0.12 * v }); // pasto
  }
  voice({ ...o, tone: true, dur: 0.07, freq: 110, to: 55, vol: 0.25 * v });
}
// Subir o bajar: puerta del 4×4 o escotilla del blindado (grabaciones, ver vehicle-audio.js).
export function door(pos, heavy) {
  doorSound(pos, heavy);
}
// Choque del vehículo contra algo: grabación fuerte o leve según el golpe.
export function crash(pos, power, heavy) {
  crashSound(pos, power, heavy);
}
// Atropello: golpe sordo contra la chapa y el cuerpo que cae.
export function runOver(pos, power) {
  if (!a) return;
  lastCombat = a.currentTime;
  const v = 0.45 + 0.55 * power;
  voice({ pos, tone: true, dur: 0.16, freq: 105, to: 42, vol: 0.95 * v, ref: 6, wet: 0.08, priority: true });
  voice({ pos, dur: 0.09, freq: 900, sweep: 260, filter: 'lowpass', q: 0.8, vol: 0.8 * v, ref: 5, wet: 0.1, priority: true });
  voice({ pos, at: 0.03, dur: 0.14, freq: rnd(1500, 1900), sweep: 700, q: 1.2, vol: 0.22 * v, ref: 5, wet: 0.12 });
  voice({ pos, at: 0.28 + 0.25 * power, dur: 0.13, freq: 420, filter: 'lowpass', q: 0.7, vol: 0.4 * v, ref: 4, wet: 0.06 });
}
export function land() {
  if (clip(kitClips.land, null, 0.58, rnd(0.95, 1.05), 1, 10, 0.03, { priority: true })) return;
  voice({ dur: 0.12, freq: 600, filter: 'lowpass', vol: 0.5, wet: 0.03 });
  voice({ tone: true, dur: 0.1, freq: 90, to: 40, vol: 0.4, wet: 0 });
}
export function soundStep(t, moving, run, surface = 'grass', crouch = false) {
  if (!moving) {
    stepTimer = 0;
    return;
  }
  if (t < stepTimer) return;
  stepTimer = t + (run ? 0.29 : crouch ? 0.5 : 0.36);
  footstep(null, surface, run ? 2 : crouch ? 0 : 1);
}

// ---------- Avisos ----------
export function hitMarker(head, kill) {
  if (kitClips.hitConfirm) {
    clip(kitClips.hitConfirm, null, head ? 0.62 : 0.48, head ? 1.2 : rnd(0.96, 1.05), 1, 10, 0.01, { priority: true });
  } else {
    voice({ dur: 0.04, freq: 5200, filter: 'highpass', vol: 0.3, wet: 0, bus: 'ui' });
    voice({ tone: true, type: 'triangle', dur: 0.06, freq: 1900, to: 1700, vol: 0.12, wet: 0, bus: 'ui' });
  }
  if (head) voice({ tone: true, type: 'sine', at: 0.025, dur: 0.18, freq: 2450, to: 2380, vol: 0.11, wet: 0.04, bus: 'ui', attack: 0.002 });
  if (kill) {
    voice({ tone: true, type: 'sine', at: 0.07, dur: 0.11, freq: 780, vol: 0.12, wet: 0.05, bus: 'ui', attack: 0.004 });
    voice({ tone: true, type: 'sine', at: 0.15, dur: 0.16, freq: 1170, vol: 0.1, wet: 0.07, bus: 'ui', attack: 0.004 });
    combatShout('kill', null);
  }
}
export function hurt() {
  voice({ tone: true, dur: 0.16, freq: 120, to: 55, vol: 0.7, wet: 0, bus: 'ui' });
  voice({ dur: 0.1, freq: 420, filter: 'lowpass', vol: 0.5, wet: 0, bus: 'ui' });
  combatShout('hurt', null);
}
// Bala contra el casco: un golpe metálico corto y sordo.
export function helmet(pos = null) {
  const s = metalHits[1] || metalHits[0];
  if (sample(s, pos, pos ? 0.75 : 0.95, rnd(1.3, 1.45), 9, { cut: 0.4, wet: 0.06, important: true }) === null)
    voice({ pos, tone: true, type: 'triangle', dur: 0.16, freq: 2300, to: 1700, vol: 0.4, ref: 9 });
  voice({ pos, dur: 0.09, freq: 420, filter: 'lowpass', vol: 0.8, ref: 7 });
}
// Noqueado: el mundo se apaga, queda el corazón y un zumbido leve que se va al despertar.
export function knockout(dur) {
  if (!a || !out) return;
  const t = a.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setTargetAtTime(level() * 0.16, t, 0.035);
  out.gain.setTargetAtTime(level(), t + max(0.3, dur - 1.1), 0.75);
  for (let i = 0; i < dur / 0.95; i++) {
    voice({ tone: true, at: 0.35 + i * 0.95, dur: 0.17, freq: 56, to: 38, vol: 1.9, wet: 0, bus: 'ui' });
    voice({ tone: true, at: 0.55 + i * 0.95, dur: 0.14, freq: 50, to: 36, vol: 1.4, wet: 0, bus: 'ui' });
  }
  voice({ tone: true, type: 'sine', at: 0.05, attack: 0.25, dur: dur + 2.2, freq: 2650, to: 2600, vol: 0.09, wet: 0, bus: 'ui' });
}
// Explosión cerca: el oído se tapa de golpe, queda un pitido agudo y el mundo vuelve de a poco.
export function concussion(dur) {
  if (!a || !out) return;
  const t = a.currentTime,
    k = min(1, dur / 3.5);
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.setTargetAtTime(level() * (1 - 0.72 * k), t + 0.06, 0.05);
  out.gain.setTargetAtTime(level(), t + 0.35 + dur * 0.45, 0.35 + dur * 0.22);
  voice({ tone: true, type: 'sine', at: 0.04, attack: 0.05, dur: dur + 1.4, freq: rnd(3300, 3700), to: 3250, vol: 0.05 + 0.09 * k, wet: 0, bus: 'ui' });
  voice({ tone: true, type: 'sine', at: 0.05, attack: 0.06, dur: dur * 0.7 + 0.5, freq: 5900, to: 5700, vol: 0.03 * k, wet: 0, bus: 'ui' });
  voice({ at: 0.02, attack: 0.03, dur: dur * 0.6 + 0.4, freq: 170, filter: 'lowpass', vol: 0.5 * k, wet: 0, bus: 'ui' });
}
let heartBreath = 0;
export function heart(hp) {
  if (!a || hp <= 0 || hp >= 35) return;
  const t = a.currentTime;
  if (t < nextBeat) return;
  nextBeat = t + 60 / (72 + (35 - hp) * 1.6);
  const v = 0.25 + 0.4 * (1 - hp / 35);
  voice({ tone: true, dur: 0.1, freq: 58, to: 40, vol: v, wet: 0, bus: 'ui' });
  voice({ tone: true, at: 0.17, dur: 0.09, freq: 52, to: 38, vol: v * 0.7, wet: 0, bus: 'ui' });
  if (++heartBreath % 2 === 0) {
    voice({ at: 0.08, dur: 0.34, freq: 880, sweep: 520, filter: 'bandpass', q: 1.4, vol: 0.06 + 0.08 * (1 - hp / 35), wet: 0, bus: 'ui' });
  }
}
export function beep(up = true) {
  if (up && kitClips.uiOpen) {
    clip(kitClips.uiOpen, null, 0.36, 1.08, 1, 10, 0.04, { priority: true });
    return;
  }
  if (!up && kitClips.uiClick) {
    clip(kitClips.uiClick, null, 0.34, 0.92, 1, 10, 0.02, { priority: true });
    return;
  }
  voice({ tone: true, type: 'sine', dur: 0.09, freq: up ? 580 : 420, to: up ? 760 : 300, vol: 0.09, wet: 0.04, bus: 'ui', attack: 0.004 });
  voice({ dur: 0.018, freq: up ? 4200 : 2800, q: 4, vol: 0.08, wet: 0.01, bus: 'ui' });
  if (up) voice({ tone: true, type: 'sine', at: 0.06, dur: 0.14, freq: 880, to: 880, vol: 0.065, wet: 0.07, bus: 'ui', attack: 0.005 });
}
export function click() {
  reload(null);
}

// ---------- Explosión ----------
export function explosion(pos) { pressure(pos);
  lastCombat = a ? a.currentTime : 0;
  // De cerca, el golpe entero con los escombros que caen; de lejos llega solo el trueno grave.
  const d = far(pos),
    near = d < 260 ? sample(take('mundo/explosion', 2), pos, rnd(1.15, 1.3), rnd(0.94, 1.05), 30, { wet: 0.35, important: true }) : null;
  if (d > 110) sample(rec['mundo/explosion-lejos'], pos, 1.5, rnd(0.92, 1.06), 90, { wet: 0.5, important: true });
  if (near !== null) return;
  voice({ pos, tone: true, dur: 1.7, freq: 72, to: 22, vol: 1.4, ref: 30, wet: 0.5 });
  voice({ pos, dur: 1.1, freq: 900, sweep: 180, filter: 'lowpass', vol: 1.2, ref: 30, wet: 0.6, attack: 0.004 });
  voice({ pos, dur: 0.09, freq: 1800, filter: 'highpass', vol: 0.9, ref: 30 });
  for (let i = 0; i < 14; i++)
    voice({ pos, at: rnd(0.3, 2.3), dur: rnd(0.03, 0.08), freq: rnd(1800, 5200), q: 2, vol: rnd(0.06, 0.18), ref: 15 });
  voice({ at: rnd(0.9, 1.4), dur: 1.4, freq: 300, filter: 'lowpass', vol: 0.25, pan: rnd(-0.7, 0.7), wet: 0.8 });
}

// Granada: la grabación de la explosión en 3D, con retraso por distancia y el aire que
// apaga los agudos de lejos; encima, tierra que cae y eco largo del valle.
export function grenade(pos) { pressure(pos);
  lastCombat = a ? a.currentTime : 0;
  // Adentro de una pieza la explosión no tiene por dónde salir: golpe de presión, paredes que
  // devuelven todo y nada del eco del valle. Con una pared de por medio llega sorda y grave.
  const here = space(null),
    there = pos ? space(pos) : here,
    same = far(pos) < 16 ? min(here, there) : 0,
    wall = max(0, max(here, there) - same);
  tuneRoom();
  const played = sample(grenadeSound, pos, rnd(0.95, 1.05) * (1 + 0.5 * same) * (1 - 0.45 * wall), rnd(0.94, 1.04), 20, { wet: 0.3 * (1 - 0.8 * same), room: 2.6 * same, lowpass: 20000 * (1 - wall) ** 2 + 1100, important: true });
  if (played === null) synthGrenade(pos);
  if (same > 0.4) {
    voice({ pos, dur: 0.5, freq: 480, sweep: 80, filter: 'lowpass', vol: 1.9 * same, wet: 0, room: 1.8, ref: 16 });
    voice({ pos, tone: true, dur: 0.6, freq: 78, to: 30, vol: 1.7 * same, wet: 0, room: 0.6, ref: 16 });
  } else if (there > 0.4) voice({ pos, dur: 0.6, freq: 190, sweep: 60, filter: 'lowpass', vol: 1.3 * there, wet: 0.15, ref: 16 });
  if (played === false) return;
  for (let i = 0; i < 9; i++)
    voice({ pos, at: rnd(0.35, 1.4), dur: rnd(0.04, 0.09), freq: rnd(600, 1800), filter: 'lowpass', vol: rnd(0.05, 0.14), ref: 10 });
  voice({ at: rnd(0.6, 1.0), dur: 1.2, freq: 350, filter: 'lowpass', vol: 0.22 * (1 - 0.8 * same), pan: rnd(-0.8, 0.8), wet: 0.8 });
}
// Granada sintetizada: la de antes, mientras se carga la grabación.
function synthGrenade(pos) {
  voice({ pos, dur: 0.06, freq: 1600, filter: 'highpass', vol: 1.2, ref: 20, wet: 0.3 });
  voice({ pos, tone: true, dur: 0.9, freq: 95, to: 28, vol: 1.3, ref: 20, wet: 0.5 });
  voice({ pos, dur: 0.6, freq: 1100, sweep: 200, filter: 'lowpass', vol: 1.1, ref: 20, wet: 0.6, attack: 0.003 });
}
// Cañón del blindado: la grabación del tanque, en primera persona si lo dispara uno y en
// 3D para los demás, con retraso por distancia. Si todavía no cargó, el sintetizado.
// (la perforante sale más seca y aguda; la explosiva, más grave)
// Lo que hace cada munición al pegar: la perforante es un latigazo metálico y corto; la explosiva,
// el estampido entero con la metralla que zumba y la tierra que cae.
export function shellHit(pos, he, light) {
  if (he) {
    explosion(pos);
    voice({ pos, tone: true, dur: light ? 0.7 : 1.2, freq: light ? 82 : 54, to: 20, vol: light ? 0.7 : 1.1, ref: 30, wet: 0.4 });
    for (let i = 0; i < 8; i++) voice({ pos, at: rnd(0.02, 0.2), dur: rnd(0.12, 0.3), freq: rnd(2600, 5200), sweep: rnd(900, 1700), q: 5, vol: rnd(0.08, 0.2), ref: 12, wet: 0.2 });
    for (let i = 0; i < 10; i++) voice({ pos, at: rnd(0.5, 1.9), dur: rnd(0.03, 0.08), freq: rnd(500, 1500), filter: 'lowpass', vol: rnd(0.05, 0.14), ref: 10 });
    return;
  }
  lastCombat = a ? a.currentTime : 0;
  const v = light ? 0.7 : 1;
  impact('metal', pos);
  voice({ pos, dur: 0.035, freq: 3200, filter: 'highpass', vol: 1.5 * v, ref: 24, wet: 0.25 });
  voice({ pos, tone: true, type: 'triangle', dur: 0.34, freq: 1750, to: 640, vol: 0.32 * v, ref: 18, wet: 0.3 });
  voice({ pos, tone: true, dur: 0.22, freq: 150, to: 48, vol: 1.1 * v, ref: 24, wet: 0.2 });
  if (random() < 0.5) ricochet(pos);
}
// Cambio de munición, adentro de la torreta: sale la que estaba, un instante de manos, y entra la otra
// hasta el cierre, justo cuando el cañón queda listo.
export function swapShell(secs, he) {
  voice({ dur: 0.05, freq: 2100, q: 2, vol: 0.32, wet: 0.05 });
  voice({ at: 0.05, dur: 0.1, freq: 520, filter: 'lowpass', vol: 0.4, wet: 0.05 });
  voice({ at: secs * 0.28, tone: true, type: 'triangle', dur: 0.2, freq: he ? 560 : 860, to: he ? 480 : 720, vol: 0.12, wet: 0.05 });
  const quick = secs < 1.5 ? 1.6 : 1.1;
  if (sample(tankReload, null, 0.6, quick, 5, { at: Math.max(0, secs - 1.5 / quick), wet: 0.04 }) !== null) return;
  voice({ at: secs - 0.12, dur: 0.05, freq: 2400, q: 2, vol: 0.4, wet: 0.05 });
  voice({ at: secs - 0.06, dur: 0.08, freq: 600, filter: 'lowpass', vol: 0.45, wet: 0.05 });
}
export function cannon(pos, own, light = false, he = 0) {
  lastCombat = a ? a.currentTime : 0;
  const p = own ? null : pos,
    v = own ? 1 : 1.3;
  const played = sample(tankShot, p, (own ? 0.95 : 1.2) * rnd(0.92, 1.04), (he ? 0.95 : 1.06) * (light ? 1.12 : 1) * rnd(0.97, 1.03), 30, { wet: own ? 0.12 : 0.25, priority: own, important: true });
  if (played === null) synthCannon(p, v);
  if (played === false) return;
  voice({ at: rnd(0.5, 0.8), dur: 1.4, freq: 420, filter: 'lowpass', vol: 0.3, pan: rnd(-0.8, 0.8), wet: 0.9 });
  voice({ at: rnd(1.3, 1.8), dur: 1.6, freq: 300, filter: 'lowpass', vol: 0.16, pan: rnd(-0.9, 0.9), wet: 1 });
  // Quien va en el tanque oye al cargador avisar que el cañón está listo.
  const ready = light?1.45:CANNON.reload,
    late = Math.max(0,ready - 1.5);
  if (own && !light) sample(loadedVoice, null, rnd(0.55, 0.62), 1, 1, { at: ready + 0.05, wet: 0.02 });
  // Recarga: la grabación termina con el cierre de la recámara justo cuando el cañón
  // vuelve a estar listo (CANNON.reload). Los demás la oyen solo de cerca.
  // Pasa adentro de la torreta: desde afuera llega apagada y solo al lado del blindado.
  if (own || far(p) < 16) {
    const quick = light ? 1.55 : 1;
    const r = sample(tankReload, p, own ? 0.7 : 0.3, rnd(0.98, 1.02) * quick, own ? 5 : 1.6, { at: 0.1 + late, wet: own ? 0.04 : 0.02, lowpass: own ? undefined : 750 });
    if (r !== null) return;
  }
  if (own) {
    // Recámara sintetizada mientras carga la grabación: vaina que cae y cierre del mecanismo
    voice({ at: 0.85, dur: 0.06, freq: 900, filter: 'lowpass', vol: 0.5, wet: 0.05 });
    voice({ at: 0.9, tone: true, type: 'triangle', dur: 0.25, freq: 820, to: 700, vol: 0.12, wet: 0.05 });
    voice({ at: 1.3 + late, dur: 0.05, freq: 2400, q: 2, vol: 0.4, wet: 0.05 });
    voice({ at: 1.36 + late, dur: 0.08, freq: 600, filter: 'lowpass', vol: 0.45, wet: 0.05 });
  }
}
function synthCannon(p, v) {
  voice({ pos: p, dur: 0.08, freq: 1900, filter: 'highpass', vol: 1.1 * v, ref: 30, wet: 0.3 });
  voice({ pos: p, tone: true, dur: 1.5, freq: 68, to: 22, vol: 1.5 * v, ref: 30, wet: 0.5 });
  voice({ pos: p, tone: true, dur: 0.5, freq: 42, to: 18, vol: 1.2 * v, ref: 30, wet: 0.2 });
  voice({ pos: p, dur: 1.2, freq: 760, sweep: 160, filter: 'lowpass', vol: 1.3 * v, ref: 30, wet: 0.7, attack: 0.003 });
}
// Seguro y palanca al lanzar: el anillo al sacar el seguro apenas empieza el lanzamiento,
// junto con el chasquido metálico del pasador, y medio segundo después la palanca que salta
// cuando la granada sale de la mano.
// Suelta la palanca y lanza: resorte, roce de la manga y el aire que corta.
export function hurl(soft = false) {
  combatShout('grenade', null);
  voice({ tone: true, type: 'triangle', dur: 0.12, freq: 3650, to: 3050, vol: 0.13, wet: 0.05 });
  voice({ at: 0.004, dur: 0.02, freq: 5200, q: 4, vol: 0.3, wet: 0.03 });
  voice({ at: 0.08, dur: soft ? 0.16 : 0.2, freq: soft ? 700 : 900, sweep: soft ? 1100 : 2100, q: 0.9, vol: soft ? 0.16 : 0.3, wet: 0.02 });
}
// Últimos diez segundos: un golpe seco por segundo, más agudo al final.
export function countdownTick(n) {
  voice({ tone: true, type: 'triangle', dur: 0.09, freq: n <= 3 ? 1180 : 820, to: n <= 3 ? 1100 : 780, vol: 0.2, bus: 'ui' });
}
export function pin() {
  const played = sample(pinSound, null, rnd(0.55, 0.62), rnd(0.97, 1.03), 1, { wet: 0.03 });
  sample(pinSound2, null, rnd(0.4, 0.46), rnd(0.97, 1.03), 1, { wet: 0.03 });
  if (played !== null) return;
  voice({ dur: 0.04, freq: 4200, q: 3, vol: 0.35, wet: 0.02 });
  voice({ at: 0.18, tone: true, type: 'triangle', dur: 0.08, freq: 3100, to: 2600, vol: 0.12, wet: 0.03 });
}

// ---------- Equipo al trotar y al correr ----------
// Correíllas, cargadores y hebillas que golpetean al moverse. pace: 0 quieto (o agachado,
// apuntando, en un vehículo), 1 trotar, 2 correr; al pasar de uno a otro las dos grabaciones
// se cruzan. id 'me' es el propio (en primera persona); los demás suenan en 3D y de cerca.
const GEAR_VOL = [
  [0.4, 0.42], // propio: trotar, correr
  [0.7, 0.75], // otros
];
function gearLayer(i, out) {
  const l = gearLoops[i],
    src = a.createBufferSource(),
    gain = a.createGain();
  src.buffer = l.buf;
  src.loop = true;
  src.loopStart = l.start;
  src.loopEnd = l.start + l.len;
  src.playbackRate.value = rnd(0.97, 1.03);
  gain.gain.value = 0;
  src.connect(gain).connect(out);
  // Cada uno arranca en otro punto de la grabación para que no suenen iguales.
  src.start(a.currentTime, l.start + random() * l.len);
  return { src, gain };
}
export function gear(id, pos, pace) {
  if (!a || !dry || !gearLoops[0] || !gearLoops[1]) return;
  if (pos && !fin(pos)) return;
  const near = !pos || far(pos) < 40;
  let g = gears.get(id);
  if (!g) {
    if (!pace || !near) return;
    let out = a.createGain(),
      p = null;
    if (pos) {
      p = a.createPanner();
      // Equipo de otros soldados: suena mientras se mueven, siempre con paneo simple.
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 3;
      p.rolloffFactor = 1.2;
      if (p.positionX) p.k = kRate(p.positionX, p.positionY, p.positionZ);
      out.connect(p).connect(bus.combat.dry);
    } else out.connect(bus.combat.dry);
    g = { p, layers: [gearLayer(0, out), gearLayer(1, out)] };
    gears.set(id, g);
  }
  const t = a.currentTime,
    v = GEAR_VOL[pos ? 1 : 0],
    on = near ? pace : 0;
  g.layers.forEach((l, i) => {
    const up = on === i + 1;
    l.gain.gain.setTargetAtTime(up ? v[i] : 0, t, up ? 0.12 : 0.18);
  });
  g.seen = t;
  if (on) g.on = t;
  if (g.p && pos) {
    if (g.p.positionX && g.p.k) {
      g.p.positionX.setTargetAtTime(pos.x, t, 0.03);
      g.p.positionY.setTargetAtTime(pos.y + 1, t, 0.03);
      g.p.positionZ.setTargetAtTime(pos.z, t, 0.03);
    } else if (g.p.positionX) {
      g.p.positionX.value = pos.x;
      g.p.positionY.value = pos.y + 1;
      g.p.positionZ.value = pos.z;
    } else g.p.setPosition(pos.x, pos.y + 1, pos.z);
  }
}
// Los que dejaron de moverse hace rato o ya no están se apagan del todo.
function sweepGear(t) {
  for (const [id, g] of gears) {
    if (t - (g.on ?? 0) > 1.5 || t - g.seen > 0.5) {
      for (const l of g.layers) l.gain.gain.setTargetAtTime(0, t, 0.05);
      if (t - (g.on ?? 0) > 1.8 || t - g.seen > 0.8) {
        for (const l of g.layers)
          try {
            l.src.stop(t + 0.3);
          } catch {}
        gears.delete(id);
      }
    }
  }
}

// ---------- Vehículos ----------
// Motor, rodadura, orugas, torreta, etc.: todo en vehicle-audio.js, con grabaciones y la
// configuración de src/sonidos/vehiculos/vehiculos.json. Llamar en cada cuadro por cada vehículo.
export function vehicle(id, s) {
  vehicleVoice(id, s);
}
export function silence() { effort=breath=ric=blastAt=0;
  if (!a) return;
  for (const g of gears.values()) for (const l of g.layers) l.gain.gain.setTargetAtTime(0, a.currentTime, 0.05);
  silenceVehicles();
}

// ---------- Fuego de los vehículos quemados ----------
// Un bucle por incendio, en 3D. Llamar en cada cuadro mientras arde (level de 0 a 1); se apaga solo.
const blazes = new Map();
export function blaze(id, pos, level = 1) {
  const s = rec['mundo/fuego'];
  if (!a || !active || !dry || !s || !fin(pos)) return;
  const t = a.currentTime;
  let b = blazes.get(id);
  if (!b) {
    if (far(pos) > 60 || blazes.size > 5) return;
    const src = a.createBufferSource(),
      gain = a.createGain();
    src.buffer = s.buf;
    src.loop = true;
    src.loopStart = s.start;
    src.loopEnd = s.start + s.dur;
    src.playbackRate.value = rnd(0.85, 1.05);
    gain.gain.value = 0;
    src.connect(gain).connect(panner3d(pos, 5, t + 1e4)).connect(bus.combat.dry);
    src.start(t, s.start + random() * s.dur * 0.9);
    blazes.set(id, (b = { src, gain }));
  }
  b.seen = t;
  b.gain.gain.setTargetAtTime(0.85 * sat(level), t, 0.25);
}
function sweepBlazes(t) {
  for (const [id, b] of blazes)
    if (t - b.seen > 0.4) {
      b.gain.gain.setTargetAtTime(0, t, 0.2);
      try {
        b.src.stop(t + 1.2);
      } catch {}
      blazes.delete(id);
    }
}
// En el desierto no hay pájaros de bosque.
let birds = true;
export function wildlife(on) {
  birds = on;
}

// ---------- Ambiente: ráfagas de viento y pájaros cuando hay calma ----------
let nextResume = 0;
export function update() {
  if (!a || !wind) return;
  const nowMs = performance.now();
  guardSound(nowMs);
  if (!a || !wind) return;
  if (active && a.state !== 'running' && a.state !== 'closed' && nowMs >= nextResume) {
    nextResume = nowMs + 500;
    a.resume().catch(() => {});
  }
  if (probe && probeBuf && active && a.state === 'running' && nowMs >= nextProbe) {
    nextProbe = nowMs + 250;
    probe.getFloatTimeDomainData(probeBuf);
    // Un NaN deja al compresor mudo para siempre: se rearma el bus y también el eco, que
    // si no lo vuelve a contagiar con su cola.
    const nan = (n) => typeof n?.reduction === 'number' && !Number.isFinite(n.reduction);
    let bad = nan(comp) || nan(limit);
    for (let i = 0; i < probeBuf.length && !bad; i++) bad = !Number.isFinite(probeBuf[i]);
    if (bad) rebuildMix();
    // El viento no para nunca: si la salida es cero exacto un rato, algo se rompió.
    if (level() > 0 && vol.ambient > 0.02) {
      let sum = 0;
      for (let i = 0; i < probeBuf.length; i++) sum += abs(probeBuf[i]);
      if (sum > 1e-7) care.quiet = 0;
      else if (!care.quiet) care.quiet = nowMs;
      else if (nowMs - care.quiet > 1500) {
        care.quiet = 0;
        care.tries = nowMs - (care.quietAt ?? -1e9) < 15000 ? (care.tries || 0) + 1 : 1;
        care.quietAt = nowMs;
        care.tries > 1 ? reopen() : rebuildMix();
      }
    }
  }
  const t = a.currentTime;
  sweepGear(t);
  sweepVehicles();
  sweepBlazes(t);
  if (t > nextGust) {
    nextGust = t + rnd(2, 6);
    wind.gain.setTargetAtTime(rnd(0.025, 0.085), t, rnd(0.8, 2));
    windFilter.frequency.setTargetAtTime(rnd(280, 720), t, 1.2);
  }
  if (t > nextBird && t - lastCombat > 18) {
    nextBird = t + rnd(4, 12);
    const ang = rnd(0, PI * 2),
      dist = rnd(35, 110),
      pos = { x: L.x + cos(ang) * dist, y: L.y + rnd(4, 12), z: L.z + sin(ang) * dist };
    if (!birds) return;
    const song = take('mundo/pajaros', 3);
    if (song) {
      nextBird = t + rnd(9, 22);
      sample(song, pos, 0.55 * vol.ambient, rnd(0.94, 1.08), 14, { wet: 0.25 });
      return;
    }
    const base = rnd(2400, 3600),
      notes = 2 + Math.floor(random() * 4);
    for (let i = 0; i < notes; i++)
      voice({ pos, tone: true, type: 'triangle', at: i * rnd(0.07, 0.12), dur: rnd(0.05, 0.09), freq: base * rnd(0.9, 1.1), to: base * rnd(1.2, 1.5), vol: 0.5, ref: 4, wet: 0.2, bus: 'ambient' });
  }
}

// Compatibilidad con llamadas anteriores
export function report(distance, pan, blast = false) {
  if (blast) explosion({ x: L.x + distance, y: L.y, z: L.z });
  else shot(distance ? { x: L.x + distance, y: L.y, z: L.z } : null);
}
let breath=0,effort=0,ric=0,blastAt=0;
export function ricochet(pos){
  if(!a||!active||far(pos)>42||a.currentTime<ric)return;
  ric=a.currentTime+rnd(.35,.8);
  if(sample(take('mundo/rebote',3),pos,rnd(.34,.44),rnd(.92,1.12),5,{wet:.2})!==null)return;
  voice({pos,at:.02,dur:.2,freq:rnd(2100,3000),sweep:700,q:3.5,vol:.12,ref:4,wet:.2});
}
function pressure(pos){
  if(!a||!active||far(pos)>=18||a.currentTime<blastAt)return;
  blastAt=a.currentTime+.8;
  const v=1-far(pos)/18;
  voice({pos,at:.08,dur:.58,freq:185,sweep:55,filter:'lowpass',vol:.5*v,ref:15});
  voice({pos,at:.19,dur:.74,freq:650,sweep:210,attack:.11,vol:.19*v,ref:15,wet:.35});
}
// Jadeo propio: tired va de 0 (descansado) a 1 (sin aire).
export function exert(tired){
  if(!a||!active||!tired){effort=0;return}
  effort=5*tired;
  if(effort<1.5||a.currentTime<breath)return;
  breath=a.currentTime+pant(tired,null);
}
// Una bocanada (toma aire y lo larga); devuelve cuántos segundos hasta la siguiente.
export function pant(tired,pos){
  const e=5*tired,v=pos?2.6:1,far_=pos?{pos,range:14,ref:1.6}:{wet:0};
  voice({dur:.34,attack:.11,freq:620*rnd(.94,1.06),sweep:1160,vol:.025*e*v,...far_});
  voice({at:.38,dur:.5,attack:.08,freq:930*rnd(.94,1.06),sweep:330,vol:.033*e*v,...far_});
  return 1.68-.13*e;
}
// La palanquita del selector de tiro: dos toques secos y chicos.
export function selector() {
  voice({ dur: 0.018, freq: 3100, filter: 'bandpass', q: 3, vol: 0.16, wet: 0.02 });
  voice({ at: 0.045, dur: 0.03, freq: 1900, filter: 'bandpass', q: 2.4, vol: 0.2, wet: 0.02 });
}
export function crawl(pos) {
  clip(take('cuerpo/arrastre', 3), pos, pos ? 0.55 : 0.34, rnd(0.92, 1.08), 1.8, 16, 0.02);
}

// ---------- Accesorios del arma ----------
// Disparo con silenciador y el clic del láser: grabaciones propias, con un respaldo
// sintetizado mientras se decodifican.
import reloadMp3 from './sonidos/reload-el.mp3';
import dropMp3 from './sonidos/drop-el.mp3';
import flyMp3 from './sonidos/fly-el.mp3';
import pistolMp3 from './sonidos/pistol-el.mp3';
import bounceMp3 from './sonidos/bounce-el.mp3';
import woodMp3 from './sonidos/wood-el.mp3';
import laserMp3 from './sonidos/laser-encender.mp3';
import coaxMp3 from './sonidos/disparo-coaxial.mp3';
import heavy1Mp3 from './sonidos/disparo-pesada-1.mp3';
import heavy2Mp3 from './sonidos/disparo-pesada-2.mp3';
import heavy3Mp3 from './sonidos/disparo-pesada-3.mp3';
import { muestras } from './memoria.js';
import swapMp3 from './sonidos/cambio-arma.mp3';
import horn0Mp3 from './sonidos/bocina-auto.mp3';
import horn1Mp3 from './sonidos/bocina-camion.mp3';
import horn2Mp3 from './sonidos/bocina-cuatri.mp3';
import horn3Mp3 from './sonidos/bocina-tanque.mp3';
import treeFallMp3 from './sonidos/arbol-caer.mp3';
import uiClickMp3 from './sonidos/ui-click.mp3';
import uiOpenMp3 from './sonidos/ui-open.mp3';
import woodStepMp3 from './sonidos/pisada-madera.mp3';
import landMp3 from './sonidos/aterrizar.mp3';
import hitConfirmMp3 from './sonidos/impacto-confirm.mp3';
import fal7Mp3 from './sonidos/disparo-fal7.mp3';
import sil0v1Mp3 from './sonidos/silenciador/ar4-sil-1.mp3';
import sil0v2Mp3 from './sonidos/silenciador/ar4-sil-2.mp3';
import sil0v3Mp3 from './sonidos/silenciador/ar4-sil-3.mp3';
import sil1v1Mp3 from './sonidos/silenciador/fal7-sil-1.mp3';
import sil1v2Mp3 from './sonidos/silenciador/fal7-sil-2.mp3';
import sil1v3Mp3 from './sonidos/silenciador/fal7-sil-3.mp3';
import sil2v1Mp3 from './sonidos/silenciador/c9-sil-1.mp3';
import sil2v2Mp3 from './sonidos/silenciador/c9-sil-2.mp3';
import sil2v3Mp3 from './sonidos/silenciador/c9-sil-3.mp3';
import sil3v1Mp3 from './sonidos/silenciador/p9-sil-1.mp3';
import sil3v2Mp3 from './sonidos/silenciador/p9-sil-2.mp3';
import sil3v3Mp3 from './sonidos/silenciador/p9-sil-3.mp3';
import sil4v1Mp3 from './sonidos/silenciador/p45-sil-1.mp3';
import sil4v2Mp3 from './sonidos/silenciador/p45-sil-2.mp3';
import sil4v3Mp3 from './sonidos/silenciador/p45-sil-3.mp3';
// Silenciador: tres tomas por arma [AR-4, FAL-7, C-9, P-9, P-45].
const SIL_MP3 = [[sil0v1Mp3, sil0v2Mp3, sil0v3Mp3], [sil1v1Mp3, sil1v2Mp3, sil1v3Mp3], [sil2v1Mp3, sil2v2Mp3, sil2v3Mp3], [sil3v1Mp3, sil3v2Mp3, sil3v3Mp3], [sil4v1Mp3, sil4v2Mp3, sil4v3Mp3]];
import { CANNON, WEAPONS, isShort, familyOf } from './shared.js';
import { GRABACIONES } from './grabaciones.js';
const kitClips = {};
const silClips = [];
// Grabaciones por nombre ('armas/disparo-10', 'pasos/pasto-2'…) y sus variantes sin repetir la última.
const rec = {},
  lastTake = {};
function take(base, n) {
  let i = 1 + Math.floor(random() * n);
  if (i === lastTake[base]) i = (i % n) + 1;
  lastTake[base] = i;
  return rec[base + '-' + i];
}
// Las recargas y el fuego duran justo lo que la animación o el bucle: se usan enteros. El mp3 puede
// traer unas muestras de relleno al principio, que se saltean.
const FIRE_LEN = 4.577;
function whole(buf, secs) {
  const pad = buf.duration - secs >= RELLENO * 0.9 ? RELLENO : 0;
  return { buf, start: pad, dur: min(secs, buf.duration - pad), gain: 1 };
}
const lastSil = [];
function loadKitSamples() {
  for (const [k, bytes] of [
    ['reload', reloadMp3], ['drop', dropMp3], ['fly', flyMp3], ['pistol', pistolMp3],
    ['bounce', bounceMp3], ['wood', woodMp3],
    ['laser', laserMp3], ['coax', coaxMp3], ['heavy0', heavy1Mp3], ['heavy1', heavy2Mp3], ['heavy2', heavy3Mp3], ['swap', swapMp3], ['treeFall', treeFallMp3], ['horn0', horn0Mp3], ['horn1', horn1Mp3], ['horn2', horn2Mp3], ['horn3', horn3Mp3],
    ['uiClick', uiClickMp3], ['uiOpen', uiOpenMp3], ['woodStep', woodStepMp3],
    ['land', landMp3], ['hitConfirm', hitConfirmMp3],
    ['gun1', fal7Mp3],
  ]) {
    try {
      const p = a.decodeAudioData(
        bytes.slice().buffer,
        (buf) => {
          const s = trim(buf);
          if (s) kitClips[k] = s;
        },
        () => {},
      );
      p?.catch?.(() => {});
    } catch {}
  }
  for (const [k, bytes] of Object.entries(GRABACIONES)) {
    try {
      const p = a.decodeAudioData(
        bytes.slice().buffer,
        (buf) => {
          const s = k.startsWith('armas/recarga-') ? whole(buf, WEAPONS[+k.slice(14)].reload) : k === 'mundo/fuego' ? whole(buf, FIRE_LEN) : trim(buf);
          if (s) rec[k] = s;
        },
        () => {},
      );
      p?.catch?.(() => {});
    } catch {}
  }
  SIL_MP3.forEach((takes, gun) =>
    takes.forEach((bytes, i) => {
      try {
        const p = a.decodeAudioData(
          bytes.slice().buffer,
          (buf) => {
            const s = trim(buf);
            if (s) (silClips[gun] ||= [])[i] = s;
          },
          () => {},
        );
        p?.catch?.(() => {});
      } catch {}
    }),
  );
}
// Grabación propia (pos nula) o en un punto del mundo, con alcance máximo en metros.
function clip(s, pos, vol, rate, ref, range, wet = 0.12, o = {}) {
  if (!a || !active || !dry || !s) return false;
  if (pos && !fin(pos)) return false;
  if (!Number.isFinite(rate) || rate <= 0) return false;
  const d = far(pos);
  if (pos && d > range) return true;
  if (full(o)) return true;
  const t = a.currentTime + (o.at || 0) + (pos ? d / SPEED_OF_SOUND : 0),
    // cut: fracción de la grabación que se usa (con un fundido al final).
    len = (s.dur * (o.cut ?? 1)) / rate;
  const src = a.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  const f = a.createBiquadFilter();
  const nyq = min(18000, a.sampleRate * 0.45);
  f.type = 'lowpass';
  f.frequency.value = max(20, min(nyq, pos ? 600 + min(17000, nyq - 600) * exp(-d / 60) : nyq));
  f.Q.value = 0.5;
  const g = a.createGain(),
    rawV = vol * s.gain,
    v = min(2.2, max(0.0001, Number.isFinite(rawV) ? rawV : 0.0001));
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + max(0, len - 0.04));
  g.gain.linearRampToValueAtTime(0.0001, t + max(0.01, len));
  const choke = o.choke ? a.createGain() : null;
  let node = src.connect(f).connect(g);
  if (choke) node = node.connect(choke);
  if (pos) {
    const p = a.createPanner();
    p.panningModel = panModel(d, t + len);
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.4;
    p.maxDistance = range;
    if (p.positionX) {
      kRate(p.positionX, p.positionY, p.positionZ);
      p.positionX.value = pos.x;
      p.positionY.value = pos.y ?? L.y;
      p.positionZ.value = pos.z;
      // Algo que pasa: cruza de un punto al otro mientras suena.
      if (o.move)
        ['positionX', 'positionY', 'positionZ'].forEach((k, i) => {
          p[k].setValueAtTime(o.move[i], t);
          p[k].linearRampToValueAtTime(o.move[i + 3], t + max(0.05, min(0.3, len)));
        });
    } else p.setPosition(pos.x, pos.y ?? L.y, pos.z);
    node = node.connect(p);
  }
  node.connect(bus.combat.dry);
  const send = a.createGain();
  const boxed = d < 14 ? space(null) : 0;
  // o.room: cuánto rebota en la pieza (los disparos con silenciador, tanto como los comunes).
  send.gain.value = o.room > 0.01 && boxed > 0.4 ? o.room : boxed > 0.4 ? 0.3 * boxed : wet;
  node.connect(send).connect(boxed > 0.4 ? bus.combat.room : bus.combat.wet);
  voices++;
  let ended = false;
  const dec = () => {
    if (!ended) {
      ended = true;
      voices = max(0, voices - 1);
    }
  };
  src.onended = dec;
  setTimeout(dec, max(120, (len + 0.6 + (o.at || 0)) * 1000));
  try {
    src.start(t, max(0, s.start), max(0.01, len * rate));
  } catch {
    dec();
    return false;
  }
  return choke ? { choke, src, t } : true;
}
// Disparo con silenciador. Un supresor no hace "pew": baja el estampido y deja un golpe
// seco, y lo que más se oye es el metal del cerrojo o la corredera. Cada arma tiene tres
// tomas propias (nunca la misma dos veces seguidas) y su alcance: los fusiles siguen
// sonando fuerte porque la bala rompe la barrera del sonido; la C-9 y las pistolas, no.
// Perfil por arma [0:AR-4, 1:FAL-7, 2:C-9, 3:P-9, 4:P-45]:
// own/other = volumen propio y ajeno, range = metros hasta donde se oye, sub = golpe grave.
const SIL = [
  { own: 1.18, other: 1.4, range: 105, sub: 130 },
  { own: 1.3, other: 1.55, range: 120, sub: 108 },
  { own: 1.0, other: 1.2, range: 70, sub: 155 },
  { own: 0.92, other: 1.12, range: 60, sub: 170 },
  { own: 1.0, other: 1.2, range: 65, sub: 140 },
];
// Las que comparten familia se distinguen por el tono: calibre y largo del caño.
const SIL_TUNE = { 7: 0.95, 8: 0.8, 10: 0.92, 11: 0.76, 12: 1.1, 13: 0.86, 14: 0.89, 15: 1.07, 16: 0.86, 17: 1.16 };
function silTake(gun) {
  const takes = (silClips[gun] || []).map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
  if (!takes.length) return null;
  const pick = takes.length > 1 ? takes.filter((i) => i !== lastSil[gun]) : takes;
  const i = pick[Math.floor(random() * pick.length)];
  lastSil[gun] = i;
  return silClips[gun][i];
}
export function shotQuiet(pos = null, gun = 0) {
  const tune = SIL_TUNE[gun] || 1;
  gun = familyOf(gun);
  const own = !pos;
  lastCombat = a ? a.currentTime : 0;
  const p = SIL[gun] || SIL[0];
  const k = rnd(0.98, 1.02) * tune;
  const take = silTake(gun) || silTake(0);
  // Los ajenos cuentan como importantes: en un tiroteo no se pierden por el límite de voces.
  // Adentro rebota igual que un disparo común: las paredes devuelven el golpe, con la misma pieza y la misma cola.
  const here = space(null),
    there = own ? here : space(pos),
    same = own ? there : far(pos) < 16 ? min(here, there) : 0;
  tuneRoom();
  const played = clip(take, pos, (own ? p.own : p.other) * (1 + 0.3 * same) * rnd(0.94, 1.04), k, 5, p.range, (own ? 0.05 : 0.08) * (1 - 0.8 * same), { priority: own, important: !own, choke: own, room: 3 * same });
  if (played && same > 0.4) {
    voice({ pos, dur: 0.26, freq: 460 * k, sweep: 120, filter: 'lowpass', vol: 0.95 * same, wet: 0, room: 1.5, ref: 9, important: true });
    voice({ pos, tone: true, at: 0.005, dur: 0.2, freq: 98 * k, to: 50, vol: 0.55 * same, wet: 0, room: 0.5, ref: 9 });
    voice({ pos, at: 0.011, dur: 0.07, freq: 1600 * k, q: 0.6, vol: 0.4 * same, wet: 0, room: 0.9, ref: 8 });
  }
  if (played) {
    if (own && played !== true) {
      chokeOwn(lastOwn, played.t);
      lastOwn = played;
    }
    // Cuerpo grave del golpe y el gas que escapa, solo cerca: le da peso sin volverlo estruendo.
    if (own || far(pos) < 40) {
      voice({ pos, tone: true, dur: 0.07, freq: p.sub * k, to: 45, vol: own ? 0.3 : 0.24, wet: 0.03, ref: 4, range: 45 });
      voice({ pos, dur: 0.045, freq: 1000 * k, filter: 'lowpass', vol: own ? 0.22 : 0.18, wet: 0.03, ref: 4, range: 40 });
    }
    return;
  }
  // Respaldo sintetizado mientras se decodifican las grabaciones.
  if (pos && far(pos) > p.range) return;
  voice({ pos, tone: true, dur: 0.095, freq: p.sub * k, to: 45, vol: own ? 0.78 : 0.9, wet: 0.05, ref: 4, range: p.range });
  voice({ pos, dur: 0.11, freq: 950 * k, filter: 'lowpass', vol: own ? 0.56 : 0.65, wet: 0.05, ref: 4, range: p.range });
  voice({ pos, at: 0.01, dur: 0.03, freq: 4300 * k, q: 3, vol: own ? 0.4 : 0.28, wet: 0.02, ref: 3, range: 45 });
}
// Encender o apagar el láser.
// Bocina: 0 auto, 1 camión, 2 cuatriciclo, 3 tanque. pos nula: la propia.
export function horn(pos, type = 0) {
  clip(kitClips['horn' + type], pos, pos ? 1 : 0.6, 1, 9, 190, 0.1);
}
export function laserToggle(pos = null) {
  if (clip(kitClips.laser, pos, pos ? 0.5 : 0.55, 1, 1.5, 16, 0.03)) return;
  voice({ pos, dur: 0.025, freq: 3600, q: 4, vol: 0.25, ref: 1.5, range: 16 });
}
// Accesorio que encastra en el riel: golpe metálico corto y un clic.
export function attach(on = true) {
  voice({ tone: true, type: 'triangle', dur: 0.06, freq: on ? 1900 : 1500, to: on ? 1300 : 900, vol: 0.12, wet: 0.05, bus: 'ui' });
  voice({ at: 0.035, dur: 0.03, freq: on ? 5200 : 4200, q: 5, vol: 0.3, wet: 0.03, bus: 'ui' });
  voice({ at: 0.04, dur: 0.12, freq: 700, filter: 'lowpass', vol: 0.18, wet: 0.08, bus: 'ui' });
}

// ---------- Ametralladora coaxial del blindado ----------
// Grabación de una 7,62 montada en la torreta: más grave y seca que el fusil. En ráfaga la
// cola del tiro anterior se ahoga para que no se amontonen. Propia (pos nula) o en 3D.
let lastCoax = null;
export function coax(pos = null) {
  const own = !pos;
  lastCombat = a ? a.currentTime : 0;
  const played = sample(kitClips.coax, pos, (own ? 0.62 : 0.95) * rnd(0.9, 1.05), rnd(0.95, 1.05), 16, { wet: own ? 0.08 : 0.14, priority: own });
  if (!played) return;
  if (own) {
    chokeOwn(lastCoax, played.t);
    lastCoax = played;
  }
  // Eco del valle, más corto que el del fusil porque la ráfaga lo tapa.
  if (random() < 0.35) voice({ at: rnd(0.4, 0.7), dur: 0.4, freq: 620, filter: 'lowpass', vol: own ? 0.06 : 0.05, pan: rnd(-0.8, 0.8), wet: 0.5, pos: null });
}

// ---------- Ametralladora pesada 12,7 de la camioneta ----------
// Tres tomas que se alternan. De cerca golpea en el pecho; de lejos llega grave, con retraso y
// con el eco de los cerros. Cada tirador ahoga la cola de su tiro anterior.
const lastHeavy = new Map();
let heavyTake = 0;
export function heavy(pos = null, who = -1) {
  const own = !pos,
    key = own ? 'yo' : who;
  lastCombat = a ? a.currentTime : 0;
  heavyTake = (heavyTake + 1 + (random() < 0.4 ? 1 : 0)) % 3;
  const played = sample(kitClips['heavy' + heavyTake], pos, (own ? 0.7 : 1.15) * rnd(0.93, 1.05), rnd(0.97, 1.03), 40, { wet: own ? 0.12 : 0.18, priority: own });
  if (!played) return;
  chokeOwn(lastHeavy.get(key), played.t, own ? 0.045 : 0.06);
  if (lastHeavy.size > 12) lastHeavy.clear();
  lastHeavy.set(key, played);
  if (random() < 0.3) voice({ at: rnd(0.45, 0.8), dur: 0.55, freq: 420, filter: 'lowpass', vol: own ? 0.08 : 0.06, pan: rnd(-0.8, 0.8), wet: 0.55, pos: null });
}
// Caño recalentado: siseo corto y el cierre que queda trabado.
export function overheat() {
  voice({ dur: 0.9, freq: 5200, q: 0.8, vol: 0.12, wet: 0.05, bus: 'ui' });
  voice({ at: 0.03, dur: 0.05, freq: 2100, q: 3, vol: 0.2, wet: 0.04, bus: 'ui' });
}

// Cambio de arma realista (roce de correa + encastre metálico grabado con ElevenLabs).
export function weaponSwap() {
  if (clip(kitClips.swap, null, 0.65, rnd(0.96, 1.04), 1, 10, 0.03, { priority: true })) return;
  voice({ dur: 0.09, freq: 1400, q: 1.5, vol: 0.14, wet: 0.02, bus: 'ui' });
  voice({ at: 0.08, dur: 0.03, freq: 3800, q: 4, vol: 0.16, wet: 0.02, bus: 'ui' });
}
// Árbol tumbado por un blindado/tanque: crujido de tronco, ramas y caída.
export function treeFall(pos) {
  if (clip(kitClips.treeFall, pos, 0.95, rnd(0.93, 1.06), 9, 180, 0.18)) return;
  voice({ pos, tone: true, dur: 0.6, freq: 140, to: 42, vol: 0.7, ref: 9, range: 160, wet: 0.25 });
  voice({ pos, dur: 0.45, freq: 950, sweep: 280, filter: 'lowpass', vol: 0.55, ref: 9, range: 160, wet: 0.2 });
}
// Vendaje: el paquete que se rasga al empezar, cada vuelta de tela y el tirón final.
export function bandage(step, pos = null) {
  const o = { pos, ref: 1.6, range: 22, wet: 0.03 };
  if (clip(step === 'open' ? rec['mundo/venda-abre'] : step === 'turn' ? take('mundo/venda-vuelta', 2) : rec['mundo/venda-fin'], pos, step === 'turn' ? 0.24 : 0.38, rnd(0.93, 1.07), 1.6, 22, 0.03)) return;
  if (step === 'open') {
    voice({ ...o, dur: 0.16, freq: 3400, sweep: 1500, q: 1.1, vol: 0.2, attack: 0.01 });
    voice({ ...o, at: 0.13, dur: 0.1, freq: 4600, sweep: 2600, q: 1.6, vol: 0.15 });
  } else if (step === 'turn') {
    voice({ ...o, dur: 0.24, freq: rnd(1500, 1900), sweep: 850, q: 0.8, vol: 0.13, attack: 0.07 });
    voice({ ...o, at: 0.1, dur: 0.12, freq: rnd(620, 760), q: 0.7, vol: 0.07, attack: 0.04 });
  } else {
    voice({ ...o, dur: 0.12, freq: 2300, sweep: 900, q: 1, vol: 0.22, attack: 0.02 });
    voice({ ...o, at: 0.1, dur: 0.07, freq: 420, q: 0.8, vol: 0.14 });
  }
}
// Alambrado que se lleva puesto un vehículo: postes que se quiebran e hilos que sueltan.
export function fence(pos) {
  if (kitClips.wood) clip(kitClips.wood, pos, 0.7, rnd(0.7, 0.85), 6, 90, 0.12);
  else voice({ pos, dur: 0.16, freq: 700, sweep: 240, filter: 'lowpass', vol: 0.5, ref: 6, range: 90, wet: 0.12 });
  for (let i = 0; i < 3; i++) voice({ pos, tone: true, type: 'triangle', at: 0.03 + i * 0.07, dur: 0.32, freq: rnd(320, 620) * (1 + i * 0.35), to: rnd(170, 260), vol: 0.09, ref: 6, range: 80, wet: 0.2 });
}
// Interfaz táctil moderna: clic seco y apertura de paneles.
export function uiClick() {
  if (clip(kitClips.uiClick, null, 0.35, rnd(0.96, 1.04), 1, 10, 0.01, { priority: true })) return;
  voice({ dur: 0.016, freq: 3600, q: 4, vol: 0.07, wet: 0, bus: 'ui' });
}
export function uiOpen() {
  if (clip(kitClips.uiOpen, null, 0.42, 1, 1, 10, 0.03, { priority: true })) return;
  voice({ tone: true, type: 'sine', dur: 0.08, freq: 420, to: 620, vol: 0.07, wet: 0.03, bus: 'ui' });
}

// ---------- Ascensos y recuento (progreso-ui.js) ----------
// Tres notas que suben sobre un golpe de sello; en Liberation, más abiertas y con aire de costa.
export function promote(coast = false) {
  const notes = coast ? [392, 587.3, 784] : [440, 554.4, 659.3, 880];
  voice({ dur: 0.09, freq: 240, filter: 'lowpass', vol: 0.5, wet: 0.12, bus: 'ui' });
  voice({ tone: true, type: 'triangle', dur: 0.16, freq: 150, to: 74, vol: 0.34, wet: 0.1, bus: 'ui' });
  notes.forEach((f, i) => {
    const at = 0.09 + i * 0.105,
      last = i === notes.length - 1;
    voice({ tone: true, type: 'triangle', at, dur: last ? 0.95 : 0.3, freq: f, to: f, vol: last ? 0.17 : 0.13, wet: 0.3, bus: 'ui', attack: 0.008 });
    voice({ tone: true, type: 'sine', at: at + 0.004, dur: last ? 1.1 : 0.24, freq: f * 2.003, to: f * 2.003, vol: 0.045, wet: 0.35, bus: 'ui', attack: 0.012 });
  });
  voice({ at: 0.4, dur: 0.7, freq: 5200, sweep: 8200, q: 0.8, vol: 0.05, wet: 0.35, bus: 'ui' });
}
// Un clic por paso mientras corre el total; k: 0 a 1.
export function tally(k = 0) {
  voice({ tone: true, type: 'triangle', dur: 0.035, freq: 900 + 700 * k, to: 820 + 700 * k, vol: 0.05, wet: 0.02, bus: 'ui' });
}
