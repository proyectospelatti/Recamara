// Sonido casi todo sintetizado. Las excepciones son el disparo del fusil, el cañón del
// tanque con su recarga, el equipo que golpetea al trotar y al correr, el arma al llevarla
// a la cara para apuntar, el soldado al agacharse, el gatillo
// sin balas, el proyectil de tanque que pasa cerca, el seguro y la explosión de la granada y las balas que pegan en la tierra o en un vehículo, que usan grabaciones reales (src/sonidos). Todo pasa por un bus seco y un bus de eco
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
const SPEED_OF_SOUND = 343;
const { random, min, max, abs, hypot, exp, sin, cos, PI } = Math;
const rnd = (x, y) => x + random() * (y - x);
const sat = (x) => max(0, min(1, x));

let a = null,
  out,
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
  lastOwn = null;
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
  }
}
const L = { x: 0, y: 0, z: 0 };
const engines = new Map(),
  gears = new Map();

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
export function bootSound() {
  try {
    if (a) {
      a.resume().catch(() => {});
      return;
    }
    a = new AudioContext();
    mobile = matchMedia('(pointer: coarse)').matches;
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    // Limitador final: nada pasa de 0 dB aunque se junten muchos disparos.
    const limit = a.createDynamicsCompressor();
    limit.threshold.value = -2;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.08;
    out = a.createGain();
    out.gain.value = level();
    out.connect(comp).connect(limit).connect(a.destination);
    dry = a.createGain();
    dry.connect(out);
    const verb = a.createConvolver();
    verb.buffer = impulse(mobile ? 1.6 : 2.6);
    wet = a.createGain();
    wet.gain.value = 0.55;
    wet.connect(verb).connect(out);
    for (const k of ['combat', 'ambient', 'ui']) {
      bus[k] = { dry: a.createGain(), wet: a.createGain() };
      bus[k].dry.gain.value = bus[k].wet.gain.value = vol[k];
      bus[k].dry.connect(dry);
      bus[k].wet.connect(wet);
    }
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    loadSamples();
    loadKitSamples();
    // Viento con ráfagas
    const src = a.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    windFilter = a.createBiquadFilter();
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    wind = a.createGain();
    wind.gain.value = 0.045;
    src.connect(windFilter).connect(wind).connect(bus.ambient.dry);
    src.start();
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
  L.x = cam.position.x;
  L.y = cam.position.y;
  L.z = cam.position.z;
  const e = cam.matrixWorld.elements,
    l = a.listener,
    t = a.currentTime;
  const f = [-e[8], -e[9], -e[10]],
    u = [e[4], e[5], e[6]];
  if (l.positionX) {
    l.positionX.setTargetAtTime(L.x, t, 0.01);
    l.positionY.setTargetAtTime(L.y, t, 0.01);
    l.positionZ.setTargetAtTime(L.z, t, 0.01);
    l.forwardX.setTargetAtTime(f[0], t, 0.01);
    l.forwardY.setTargetAtTime(f[1], t, 0.01);
    l.forwardZ.setTargetAtTime(f[2], t, 0.01);
    l.upX.setTargetAtTime(u[0], t, 0.01);
    l.upY.setTargetAtTime(u[1], t, 0.01);
    l.upZ.setTargetAtTime(u[2], t, 0.01);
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
  const d = far(o.pos);
  if (o.pos && d > (o.range ?? 600)) return;
  if (voices > (mobile ? 36 : 72) && (o.vol || 1) < 0.5) return;
  const t = a.currentTime + (o.at || 0) + (o.pos ? d / SPEED_OF_SOUND : 0);
  const dur = o.dur;
  let src;
  if (o.tone) {
    src = a.createOscillator();
    src.type = o.type || 'sine';
    src.frequency.setValueAtTime(o.freq, t);
    if (o.to) src.frequency.exponentialRampToValueAtTime(max(1, o.to), t + dur);
  } else {
    src = a.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = o.rate || 1;
  }
  let node = src;
  if (o.filter !== false) {
    const f = a.createBiquadFilter();
    f.type = o.filter || (o.tone ? 'lowpass' : 'bandpass');
    // El aire se come los agudos con la distancia.
    const air = o.pos ? 600 + 17000 * exp(-d / 110) : 20000;
    const fq = o.tone ? 18000 : o.freq;
    f.frequency.setValueAtTime(min(fq, f.type === 'highpass' ? fq : air), t);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(min(o.sweep, air), t + dur);
    f.Q.value = o.q ?? (o.tone ? 0.5 : 0.7);
    node = node.connect(f);
  }
  const g = a.createGain(),
    vol = max(0.0002, (o.vol ?? 1) * rnd(0.88, 1.08));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.002));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node = node.connect(g);
  if (o.pos) {
    const p = a.createPanner();
    p.panningModel = mobile ? 'equalpower' : 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = o.ref || 10;
    p.rolloffFactor = 0.9;
    p.maxDistance = 3000;
    if (p.positionX) {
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
  const send = (o.wet ?? 0.12) + (o.pos ? 0.45 * sat(d / 280) : 0);
  if (send > 0.01) {
    const s = a.createGain();
    s.gain.value = send;
    node.connect(s).connect(b.wet);
  }
  voices++;
  src.onended = () => voices--;
  src.start(t, o.tone ? 0 : random() * 1.6);
  src.stop(t + dur + 0.02);
}

// ---------- Grabaciones ----------
// Los mp3 van dentro del juego (sin descargas). Se decodifican una sola vez al arrancar
// el audio y se recorta el silencio del principio y del final de cada uno.
function trim(buf, lead = 0.02) {
  const rate = buf.sampleRate,
    n = buf.length,
    chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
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
const GEAR_LEN = [10.5, 6.8];
function loadSamples() {
  const hits = [tierra1, tierra2, tierra3, pared1, pared2, pared3, pared4];
  hits.push(casquillo1, casquillo2, casquillo3, casquillo4, concreto1, concreto2, concreto3, concreto4);
  hits.push(madera1, madera2, madera3, madera4, pasto1, pasto2, pasto3, pasto4);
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
          else if (s) casingSets.grass[i - 19] = s;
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
            skip = buf.length - n >= 1105 ? 1105 : 0;
          gearLoops[i] = { buf, start: skip / buf.sampleRate, len: GEAR_LEN[i] };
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
  if (voices > (mobile ? 36 : 72) * 1.3) return false;
  const d = far(pos),
    t = a.currentTime + (o.at || 0) + d / SPEED_OF_SOUND,
    skip = o.skip || 0,
    len = (min(s.dur, o.cut ?? s.dur) - skip) / rate;
  if (len <= 0.05) return false;
  const src = a.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = min(o.lowpass ?? 20000, pos ? 600 + 17000 * exp(-d / 110) : 20000);
  f.Q.value = 0.5;
  const g = a.createGain(),
    v = vol * s.gain,
    fade = o.cut ? 0.12 : 0.04;
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + max(0, len - fade));
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  // Ahogo: el disparo siguiente baja la cola de este sin tocar la envolvente.
  const choke = a.createGain();
  let node = src.connect(f).connect(g).connect(choke);
  if (pos) node = node.connect(panner3d(pos, ref));
  node.connect(bus.combat.dry);
  const send = a.createGain();
  send.gain.value = (o.wet ?? 0.1) + (pos ? 0.45 * sat(d / 280) : 0);
  node.connect(send).connect(bus.combat.wet);
  voices++;
  src.onended = () => voices--;
  src.start(t, s.start + skip, len * rate);
  return { choke, t };
}
function panner3d(pos, ref) {
  const p = a.createPanner();
  p.panningModel = mobile ? 'equalpower' : 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = ref;
  p.rolloffFactor = 0.9;
  p.maxDistance = 3000;
  if (p.positionX) {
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
export function shot(pos = null, o = {}) {
  // Con silenciador suena la grabación propia del arma silenciada (accesorios).
  if (o.suppressed) return shotQuiet(pos);
  const own = !pos,
    d = far(pos),
    quiet = !!o.suppressed;
  lastCombat = a ? a.currentTime : 0;
  const s = quiet
    ? { vol: own ? 0.34 : 0.42, lowpass: 1500, cut: 0.32, wet: 0.04 }
    : { vol: own ? 0.82 : 1.05, lowpass: 20000, cut: null, wet: own ? 0.06 : 0.1 };
  const played = sample(rifleShot, pos, s.vol * rnd(0.9, 1.05), rnd(0.95, 1.05), quiet ? 6 : 14, s);
  if (played === null) return synthShot(pos, quiet);
  if (!played) return;
  if (own) {
    // En ráfaga la cola del tiro anterior baja para que no se amontonen.
    if (lastOwn && played.t - lastOwn.t < 0.6) lastOwn.choke.gain.setTargetAtTime(0.3, played.t, 0.04);
    lastOwn = played;
  }
  if (quiet) return;
  // Lejos solo llega el "pop" grave.
  if (!own && d > 140) voice({ pos, dur: 0.34, freq: 520 * rnd(0.93, 1.07), filter: 'lowpass', vol: 0.8, wet: 0.5, ref: 25 });
  // Eco del valle: rebotes en las lomas con retardo y pan al azar.
  const echo = own ? 0.09 : 0.07;
  voice({ at: rnd(0.42, 0.75), dur: 0.45, freq: 700, filter: 'lowpass', vol: echo, pan: rnd(-0.8, 0.8), wet: 0.5, pos: null });
  voice({ at: rnd(1.0, 1.5), dur: 0.6, freq: 480, filter: 'lowpass', vol: echo * 0.5, pan: rnd(-0.9, 0.9), wet: 0.6 });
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
  });
}
// Agacharse: ropa y equipo que se acomodan. pos nula es el propio; los demás se oyen de cerca.
export function crouch(pos = null) {
  if (pos && far(pos) > 25) return;
  sample(crouchSound, pos, pos ? rnd(0.55, 0.65) : rnd(0.42, 0.5), rnd(0.95, 1.05), 2, { wet: 0.03 });
}
// Pararse después de estar agachado: la parte más suave de la misma grabación, el equipo
// que se acomoda al subir. Se oye igual que agacharse: el propio y los demás de cerca.
export function stand(pos = null) {
  if (pos && far(pos) > 25) return;
  sample(standSound, pos, pos ? rnd(0.5, 0.6) : rnd(0.38, 0.46), rnd(1.02, 1.1), 2, { wet: 0.03 });
}
// Bala que pasa cerca: chasquido supersónico y silbido. pos = punto más cercano, at = cuándo pasa.
export function flyby(pos, at, closeness) {
  lastCombat = a ? a.currentTime : 0;
  const v = 0.35 + 0.65 * closeness;
  voice({ pos, at, dur: 0.028, freq: 3800, filter: 'highpass', vol: 1.1 * v, wet: 0.08, ref: 3 });
  voice({ pos, at, dur: 0.2, freq: 3400, sweep: 1100, q: 5, vol: 0.45 * v, wet: 0.05, ref: 3, attack: 0.01 });
}
export function impact(kind, pos) {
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
// Recarga por etapas, al ritmo de los 2.4 s del AR-4.
export function reload(pos = null) {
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
export function empty() {
  if (sample(drySound, null, rnd(0.5, 0.58), rnd(0.96, 1.04), 1, { wet: 0.02 }) !== null) return;
  voice({ dur: 0.03, freq: 3600, q: 3, vol: 0.3, wet: 0.02 });
}

// ---------- Cuerpo y pasos ----------
// surface: 'grass' | 'gravel'. kind: 0 agachado, 1 caminar, 2 correr.
export function footstep(pos, surface, kind) {
  const v = [0.35, 0.6, 0.95][kind] * (pos ? 1.3 : 0.5);
  const o = { pos, ref: 3, wet: 0.03, range: 45 };
  if (surface === 'hard') {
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
// Subir o bajar: puerta del 4×4 o escotilla del blindado.
export function door(pos, heavy) {
  const o = { pos, ref: 4, wet: 0.06, range: 60 };
  if (heavy) {
    voice({ ...o, dur: 0.12, freq: 380, filter: 'lowpass', vol: 0.8 });
    voice({ ...o, tone: true, type: 'triangle', dur: 0.35, freq: 520, to: 430, vol: 0.12 });
    voice({ ...o, at: 0.02, dur: 0.04, freq: 2600, q: 2, vol: 0.3 });
  } else {
    voice({ ...o, dur: 0.05, freq: 2900, q: 2, vol: 0.35 });
    voice({ ...o, at: 0.05, dur: 0.09, freq: 520, filter: 'lowpass', vol: 0.55 });
  }
}
// Choque del vehículo contra algo: golpe grave, chapa y vidrio o eslabones.
export function crash(pos, power, heavy) {
  const v = sat(power);
  voice({ pos, tone: true, dur: 0.3, freq: heavy ? 60 : 85, to: 30, vol: 0.9 * v, ref: 8 });
  voice({ pos, dur: 0.25, freq: heavy ? 500 : 900, filter: 'lowpass', vol: 0.8 * v, ref: 8, wet: 0.2 });
  voice({ pos, dur: 0.18, freq: heavy ? 1600 : 2600, q: 1.2, vol: 0.35 * v, ref: 8 });
  for (let i = 0; i < 3; i++) voice({ pos, at: rnd(0.04, 0.2), dur: 0.04, freq: rnd(3000, 6000), q: 3, vol: 0.12 * v, ref: 6 });
}
export function land() {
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
  voice({ dur: 0.04, freq: 5200, filter: 'highpass', vol: 0.3, wet: 0, bus: 'ui' });
  voice({ tone: true, type: 'triangle', dur: 0.06, freq: 1900, to: 1700, vol: 0.12, wet: 0, bus: 'ui' });
  if (head) voice({ tone: true, type: 'triangle', at: 0.03, dur: 0.22, freq: 2800, to: 2750, vol: 0.12, wet: 0.05, bus: 'ui' });
  if (kill) {
    voice({ tone: true, type: 'triangle', at: 0.08, dur: 0.12, freq: 880, vol: 0.14, wet: 0.05, bus: 'ui' });
    voice({ tone: true, type: 'triangle', at: 0.17, dur: 0.18, freq: 1320, vol: 0.12, wet: 0.08, bus: 'ui' });
  }
}
export function hurt() {
  voice({ tone: true, dur: 0.16, freq: 120, to: 55, vol: 0.7, wet: 0, bus: 'ui' });
  voice({ dur: 0.1, freq: 420, filter: 'lowpass', vol: 0.5, wet: 0, bus: 'ui' });
}
export function heart(hp) {
  if (!a || hp <= 0 || hp >= 35) return;
  const t = a.currentTime;
  if (t < nextBeat) return;
  nextBeat = t + 60 / (72 + (35 - hp) * 1.6);
  const v = 0.25 + 0.4 * (1 - hp / 35);
  voice({ tone: true, dur: 0.1, freq: 58, to: 40, vol: v, wet: 0, bus: 'ui' });
  voice({ tone: true, at: 0.17, dur: 0.09, freq: 52, to: 38, vol: v * 0.7, wet: 0, bus: 'ui' });
}
export function beep(up = true) {
  voice({ tone: true, type: 'triangle', dur: 0.14, freq: up ? 740 : 430, to: up ? 955 : 280, vol: 0.13, wet: 0.08, bus: 'ui' });
  if (up) voice({ tone: true, type: 'triangle', at: 0.087, dur: 0.12, freq: 955, to: 1024, vol: 0.085, wet: 0.08, bus: 'ui' });
}
export function click() {
  reload(null);
}

// ---------- Explosión ----------
export function explosion(pos) {
  lastCombat = a ? a.currentTime : 0;
  voice({ pos, tone: true, dur: 1.7, freq: 72, to: 22, vol: 1.4, ref: 30, wet: 0.5 });
  voice({ pos, dur: 1.1, freq: 900, sweep: 180, filter: 'lowpass', vol: 1.2, ref: 30, wet: 0.6, attack: 0.004 });
  voice({ pos, dur: 0.09, freq: 1800, filter: 'highpass', vol: 0.9, ref: 30 });
  for (let i = 0; i < 14; i++)
    voice({ pos, at: rnd(0.3, 2.3), dur: rnd(0.03, 0.08), freq: rnd(1800, 5200), q: 2, vol: rnd(0.06, 0.18), ref: 15 });
  voice({ at: rnd(0.9, 1.4), dur: 1.4, freq: 300, filter: 'lowpass', vol: 0.25, pan: rnd(-0.7, 0.7), wet: 0.8 });
}

// Granada: la grabación de la explosión en 3D, con retraso por distancia y el aire que
// apaga los agudos de lejos; encima, tierra que cae y eco largo del valle.
export function grenade(pos) {
  lastCombat = a ? a.currentTime : 0;
  const played = sample(grenadeSound, pos, rnd(0.95, 1.05), rnd(0.94, 1.04), 20, { wet: 0.3 });
  if (played === null) synthGrenade(pos);
  if (played === false) return;
  for (let i = 0; i < 9; i++)
    voice({ pos, at: rnd(0.35, 1.4), dur: rnd(0.04, 0.09), freq: rnd(600, 1800), filter: 'lowpass', vol: rnd(0.05, 0.14), ref: 10 });
  voice({ at: rnd(0.6, 1.0), dur: 1.2, freq: 350, filter: 'lowpass', vol: 0.22, pan: rnd(-0.8, 0.8), wet: 0.8 });
}
// Granada sintetizada: la de antes, mientras se carga la grabación.
function synthGrenade(pos) {
  voice({ pos, dur: 0.06, freq: 1600, filter: 'highpass', vol: 1.2, ref: 20, wet: 0.3 });
  voice({ pos, tone: true, dur: 0.9, freq: 95, to: 28, vol: 1.3, ref: 20, wet: 0.5 });
  voice({ pos, dur: 0.6, freq: 1100, sweep: 200, filter: 'lowpass', vol: 1.1, ref: 20, wet: 0.6, attack: 0.003 });
}
// Cañón del blindado: la grabación del tanque, en primera persona si lo dispara uno y en
// 3D para los demás, con retraso por distancia. Si todavía no cargó, el sintetizado.
export function cannon(pos, own) {
  lastCombat = a ? a.currentTime : 0;
  const p = own ? null : pos,
    v = own ? 1 : 1.3;
  const played = sample(tankShot, p, (own ? 0.95 : 1.2) * rnd(0.92, 1.04), rnd(0.96, 1.04), 30, { wet: own ? 0.12 : 0.25 });
  if (played === null) synthCannon(p, v);
  if (played === false) return;
  voice({ at: rnd(0.5, 0.8), dur: 1.4, freq: 420, filter: 'lowpass', vol: 0.3, pan: rnd(-0.8, 0.8), wet: 0.9 });
  voice({ at: rnd(1.3, 1.8), dur: 1.6, freq: 300, filter: 'lowpass', vol: 0.16, pan: rnd(-0.9, 0.9), wet: 1 });
  // Quien va en el tanque oye al cargador avisar que el cañón está listo.
  const ready = CANNON.reload,
    late = ready - 1.5;
  if (own) sample(loadedVoice, null, rnd(0.55, 0.62), 1, 1, { at: ready + 0.05, wet: 0.02 });
  // Recarga: la grabación termina con el cierre de la recámara justo cuando el cañón
  // vuelve a estar listo (CANNON.reload). Los demás la oyen solo de cerca.
  if (own || far(p) < 80) {
    const r = sample(tankReload, p, own ? 0.7 : 0.8, rnd(0.98, 1.02), 5, { at: 0.1 + late, wet: 0.04 });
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
  const near = !pos || far(pos) < 40;
  let g = gears.get(id);
  if (!g) {
    if (!pace || !near) return;
    let out = a.createGain(),
      p = null;
    if (pos) {
      p = a.createPanner();
      p.panningModel = mobile ? 'equalpower' : 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 3;
      p.rolloffFactor = 1.2;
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
    if (g.p.positionX) {
      g.p.positionX.setTargetAtTime(pos.x, t, 0.03);
      g.p.positionY.setTargetAtTime(pos.y + 1, t, 0.03);
      g.p.positionZ.setTargetAtTime(pos.z, t, 0.03);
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

// ---------- Motores ----------
const GEARS = [0, 6, 12, 18.5, 25.01],
  ARMOR_GEARS = [0, 4, 8.5, 13.01];
function engineVoice(kind) {
  const o1 = a.createOscillator(),
    o2 = a.createOscillator(),
    rumble = a.createBufferSource(),
    tires = a.createBufferSource();
  o1.type = 'sawtooth';
  o2.type = 'square';
  rumble.buffer = tires.buffer = noiseBuf;
  rumble.loop = tires.loop = true;
  const mixer = a.createGain(),
    sub = a.createGain(),
    grit = a.createGain(),
    lp = a.createBiquadFilter(),
    shaper = a.createWaveShaper(),
    body = a.createGain(),
    road = a.createBiquadFilter(),
    roadGain = a.createGain(),
    panner = a.createPanner();
  sub.gain.value = 0.5;
  grit.gain.value = 0.35;
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 128 - 1;
    curve[i] = Math.tanh(x * 2.2);
  }
  shaper.curve = curve;
  lp.type = 'lowpass';
  lp.Q.value = 2.2;
  rumble.playbackRate.value = 0.25;
  const rumbleLp = a.createBiquadFilter();
  rumbleLp.frequency.value = 160;
  road.type = 'bandpass';
  road.frequency.value = 500;
  road.Q.value = 0.5;
  body.gain.value = 0;
  roadGain.gain.value = 0;
  o1.connect(mixer);
  o2.connect(sub).connect(mixer);
  rumble.connect(rumbleLp).connect(grit).connect(mixer);
  mixer.connect(shaper).connect(lp).connect(body);
  tires.connect(road).connect(roadGain);
  panner.panningModel = mobile ? 'equalpower' : 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = 6;
  panner.rolloffFactor = 1;
  body.connect(panner);
  roadGain.connect(panner);
  panner.connect(bus.combat.dry);
  const send = a.createGain();
  send.gain.value = 0.12;
  panner.connect(send).connect(bus.combat.wet);
  // Blindado: orugas que traquetean y servo de la torreta.
  let servo = null;
  if (kind === 1) {
    road.frequency.value = 850;
    road.Q.value = 2.4;
    sub.gain.value = 0.9;
    const so = a.createOscillator(),
      sf = a.createBiquadFilter(),
      sg = a.createGain();
    so.type = 'sawtooth';
    so.frequency.value = 95;
    sf.type = 'bandpass';
    sf.frequency.value = 1100;
    sf.Q.value = 3;
    sg.gain.value = 0;
    so.connect(sf).connect(sg).connect(panner);
    so.start();
    servo = { so, sg };
  }
  for (const s of [o1, o2, rumble, tires]) s.start();
  return { o1, o2, lp, body, roadGain, panner, last: 0, load: 0, kind, servo, ty: null };
}
// Llamar en cada cuadro por cada 4×4. on: tiene a alguien a bordo o se mueve.
export function engine(id, pos, speed, on, throttle, kind = 0, ty = 0) {
  if (!a || !dry) return;
  let e = engines.get(id);
  if (!e) {
    if (!on || far(pos) > 300) return;
    engines.set(id, (e = engineVoice(kind)));
  }
  const t = a.currentTime,
    s = abs(speed || 0),
    heavy = e.kind === 1,
    gears = heavy ? ARMOR_GEARS : GEARS;
  let g = 0;
  while (g < gears.length - 2 && s >= gears[g + 1]) g++;
  const frac = sat((s - gears[g]) / (gears[g + 1] - gears[g]));
  const rpm = s < 0.3 ? 0 : 0.18 + 0.82 * frac; // 0 = ralentí
  e.load += ((throttle ?? 0) - e.load) * 0.15;
  const f = heavy ? 17 + 36 * rpm : 26 + 58 * rpm;
  e.o1.frequency.setTargetAtTime(f, t, heavy ? 0.12 : 0.06);
  e.o2.frequency.setTargetAtTime(f * 0.5, t, heavy ? 0.12 : 0.06);
  e.lp.frequency.setTargetAtTime((heavy ? 170 : 260) + (heavy ? 650 : 900) * e.load + 600 * rpm, t, 0.08);
  e.body.gain.setTargetAtTime(on ? (heavy ? 0.085 : 0.05) + 0.045 * e.load + 0.02 * rpm : 0, t, on ? 0.08 : 0.5);
  e.roadGain.gain.setTargetAtTime(sat(s / (heavy ? 7 : 20)) * (heavy ? 0.32 : 0.18), t, 0.1);
  if (e.servo) {
    const turn = e.ty === null ? 0 : abs(Math.atan2(sin(ty - e.ty), cos(ty - e.ty))) * 60;
    e.ty = ty;
    e.servo.sg.gain.setTargetAtTime(on ? sat(turn / 1.2) * 0.05 : 0, t, 0.05);
    e.servo.so.frequency.setTargetAtTime(85 + turn * 25, t, 0.05);
  }
  const p = e.panner;
  if (p.positionX) {
    p.positionX.setTargetAtTime(pos.x, t, 0.03);
    p.positionY.setTargetAtTime(pos.y + 0.8, t, 0.03);
    p.positionZ.setTargetAtTime(pos.z, t, 0.03);
  } else p.setPosition(pos.x, pos.y + 0.8, pos.z);
}
export function silence() {
  if (!a) return;
  for (const g of gears.values()) for (const l of g.layers) l.gain.gain.setTargetAtTime(0, a.currentTime, 0.05);
  for (const e of engines.values()) {
    e.body.gain.setTargetAtTime(0, a.currentTime, 0.05);
    e.roadGain.gain.setTargetAtTime(0, a.currentTime, 0.05);
  }
}

// ---------- Ambiente: ráfagas de viento y pájaros cuando hay calma ----------
export function update() {
  if (!a || !wind) return;
  const t = a.currentTime;
  sweepGear(t);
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
export function ricochet() {}

// ---------- Accesorios del arma ----------
// Disparo con silenciador y el clic del láser: grabaciones propias, con un respaldo
// sintetizado mientras se decodifican.
import quietMp3 from './sonidos/disparo-silenciado.mp3';
import laserMp3 from './sonidos/laser-encender.mp3';
import coaxMp3 from './sonidos/disparo-coaxial.mp3';
import { CANNON } from './shared.js';
const kitClips = {};
function loadKitSamples() {
  for (const [k, bytes] of [['quiet', quietMp3], ['laser', laserMp3], ['coax', coaxMp3]]) {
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
}
// Grabación propia (pos nula) o en un punto del mundo, con alcance máximo en metros.
function clip(s, pos, vol, rate, ref, range, wet = 0.12) {
  if (!a || !active || !dry || !s) return false;
  const d = far(pos);
  if (pos && d > range) return true;
  if (voices > (mobile ? 36 : 72) * 1.3) return true;
  const t = a.currentTime + (pos ? d / SPEED_OF_SOUND : 0),
    len = s.dur / rate;
  const src = a.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = pos ? min(20000, 600 + 17000 * exp(-d / 60)) : 20000;
  f.Q.value = 0.5;
  const g = a.createGain(),
    v = vol * s.gain;
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + max(0, len - 0.04));
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  let node = src.connect(f).connect(g);
  if (pos) {
    const p = a.createPanner();
    p.panningModel = mobile ? 'equalpower' : 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.4;
    p.maxDistance = range;
    if (p.positionX) {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y ?? L.y;
      p.positionZ.value = pos.z;
    } else p.setPosition(pos.x, pos.y ?? L.y, pos.z);
    node = node.connect(p);
  }
  node.connect(bus.combat.dry);
  const send = a.createGain();
  send.gain.value = wet;
  node.connect(send).connect(bus.combat.wet);
  voices++;
  src.onended = () => voices--;
  src.start(t, s.start, len * rate);
  return true;
}
// Disparo con silenciador: casi sin estampido ni eco. Los demás lo oyen solo de cerca.
export function shotQuiet(pos = null) {
  const own = !pos;
  lastCombat = a ? a.currentTime : 0;
  if (clip(kitClips.quiet, pos, own ? 0.62 : 0.85, rnd(0.96, 1.04), 3, 75)) return;
  if (pos && far(pos) > 75) return;
  const k = rnd(0.93, 1.07);
  voice({ pos, tone: true, dur: 0.09, freq: 120 * k, to: 45, vol: own ? 0.55 : 0.7, wet: 0.04, ref: 3, range: 75 });
  voice({ pos, dur: 0.11, freq: 900 * k, filter: 'lowpass', vol: own ? 0.4 : 0.5, wet: 0.05, ref: 3, range: 75 });
  voice({ pos, at: 0.01, dur: 0.03, freq: 4300 * k, q: 3, vol: own ? 0.3 : 0.2, wet: 0.02, ref: 2, range: 40 });
}
// Encender o apagar el láser.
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
  const played = sample(kitClips.coax, pos, (own ? 0.62 : 0.95) * rnd(0.9, 1.05), rnd(0.95, 1.05), 16, { wet: own ? 0.08 : 0.14 });
  if (!played) return;
  if (own) {
    if (lastCoax && played.t - lastCoax.t < 0.5) lastCoax.choke.gain.setTargetAtTime(0.25, played.t, 0.03);
    lastCoax = played;
  }
  // Eco del valle, más corto que el del fusil porque la ráfaga lo tapa.
  if (random() < 0.35) voice({ at: rnd(0.4, 0.7), dur: 0.4, freq: 620, filter: 'lowpass', vol: own ? 0.06 : 0.05, pan: rnd(-0.8, 0.8), wet: 0.5, pos: null });
}
