// Audio de los vehículos: un componente por vehículo, armado desde
// src/sonidos/vehiculos/vehiculos.json. Todo sale de grabaciones (OGG, WAV o MP3 de esa
// carpeta, armadas con herramientas/armar_motores.py): acá solo se mezclan, se les cambia el
// tono y se filtran.
//
// Por vehículo:
//  - Motor en capas (ralentí, rpm bajas, medias y altas) con fundido cruzado según las rpm
//    de un motor simulado con marchas. Cada capa dice a qué rpm está grabada y se acelera en
//    proporción, así el tono sube parejo y las capas no se desafinan en los cruces. El volumen
//    y el brillo siguen a la carga (acelerador); un refuerzo de graves le da el cuerpo. Al soltar el acelerador entra la capa de desaceleración.
//  - Arranque, apagado, golpe de acelerador, cambio de marcha y petardeo del escape.
//  - Transmisión, vibración del chasis, suspensión, rodadura según el suelo (asfalto,
//    tierra, barro, piedra, césped), derrape y freno; en el blindado orugas, chirrido al
//    doblar y torreta.
//  - Afuera: 3D con caída por distancia, aire que apaga los agudos, ocultación detrás de
//    lomas y casas, y Doppler. Adentro: sin 3D y con el motor tapado (filtro de paso bajo);
//    el conductor y los pasajeros tienen cada uno su mezcla.
// Nada de esto toca la física: solo lee posición, velocidad, volante y torreta.
import CONFIG from './sonidos/vehiculos/vehiculos.json';
import FILES from 'sonidos-vehiculos';
import { height } from './map.js';
import { nearby } from './shared.js';

const { abs, min, max, hypot, exp, log, sin, cos, sqrt, atan2, random, PI } = Math;
const sat = (x) => max(0, min(1, x));
const rnd = (a, b) => a + random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const C = 343; // velocidad del sonido
const fin = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && (p.y === undefined || Number.isFinite(p.y));

let core = null; // { a, bus, L, mobile, isOn }
const clips = new Map(); // ruta -> { buf, start, dur, gain, loop }
const voices = new Map(); // id del vehículo -> Voice
// Tope de vehículos sonando a la vez. Se decide una vez por cuadro en sweepVehicles: los
// que quedan afuera no arman su componente. Antes se armaba, se mataba en el barrido y se
// volvía a armar en el cuadro siguiente: con más vehículos cerca que el tope (andando por
// el mapa, con bots manejando) eran decenas de componentes por segundo, cada uno con unos
// 30 nodos y bucles sonando 1 s más; la memoria y el hilo de audio no daban abasto y el
// juego se cerraba al rato.
const near = new Map(); // id -> distancia en este cuadro (los que están en alcance)
let allowed = null; // ids que pueden sonar (null: todavía no hubo barrido)
const lastPick = new Map();
const listener = { x: 0, y: 0, z: 0, vx: 0, vz: 0, t: 0 };

// ---------- Carga ----------
// Se llama al arrancar el audio. Se decodifican todos los archivos que nombra la
// configuración; los que falten o no se puedan leer quedan en silencio (con un aviso).
export function initVehicles(c) {
  core = c;
  // Con una salida nueva el reloj arranca de cero; los sonidos ya leídos sirven igual.
  listener.t = 0;
  if (clips.size) return;
  const wanted = new Set(),
    loops = new Set();
  const add = (p, loop) => {
    if (!p) return;
    wanted.add(p);
    if (loop) loops.add(p);
  };
  for (const s of Object.values(CONFIG.superficies)) add(s.archivo, true);
  for (const t of Object.values(CONFIG.tipos)) {
    const m = t.motor;
    for (const l of m.capas) add(l.archivo, true);
    add(m.desaceleracion?.archivo, true);
    for (const k of ['transmision', 'vibracion', 'derrape', 'chirrido', 'torreta']) add(t[k]?.archivo, true);
    if (t.rodadura?.tipo === 'orugas') {
      add(t.rodadura.lento, true);
      add(t.rodadura.rapido, true);
    }
    for (const k of ['arranque', 'apagado', 'aceleracion', 'cambioMarcha', 'escape', 'freno', 'suspension', 'puerta'])
      for (const p of t[k]?.archivos || []) add(p, false);
    for (const p of [...(t.choque?.fuerte || []), ...(t.choque?.leve || [])]) add(p, false);
  }
  for (const p of wanted) {
    const bytes = FILES[p];
    if (!bytes) {
      console.warn('Audio de vehículos: falta ' + p);
      continue;
    }
    try {
      const done = (buf) => clips.set(p, loops.has(p) ? asLoop(buf) : asShot(buf));
      const r = core.a.decodeAudioData(bytes.slice().buffer, done, () => console.warn('Audio de vehículos: no se pudo leer ' + p));
      r?.catch?.(() => {});
    } catch {}
  }
}
// Un bucle se usa entero (ya viene sin costura). Se mide su volumen eficaz para
// emparejarlo con los demás.
function asLoop(buf) {
  const d = buf.getChannelData(0);
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
  const rms = sqrt(s / (d.length / 4)) || 0.1;
  const n = Math.floor(min(buf.length * 0.2, buf.sampleRate * 0.095)),
    cut = seam(d, n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c);
    for (let j = 0; j < n; j++) {
      const theta = (j * PI) / (2 * n),
        i = cut - n + j;
      data[i] = data[i] * cos(theta) + data[j] * sin(theta);
    }
  }
  const start=n/buf.sampleRate;
  return { buf, start, dur: cut / buf.sampleRate - start, gain: min(4, 0.1 / rms), loop: true };
}
// Dónde cortar el final para que la cola siga en fase con el comienzo: en un motor, empalmar a
// contrafase deja un hueco que se oye en cada vuelta. Se prueba en los últimos 30 ms.
function seam(d, n) {
  const reach = Math.floor(min(d.length * 0.05, n * 0.3));
  let best = d.length,
    top = -Infinity;
  for (let k = 0; k < reach; k += 6) {
    let dot = 0,
      e = 1e-9;
    for (let j = 0, i = d.length - k - n; j < n; j += 12) {
      dot += d[i + j] * d[j];
      e += d[i + j] * d[i + j];
    }
    const v = dot / sqrt(e);
    if (v > top) (top = v), (best = d.length - k);
  }
  return best;
}
// Un sonido suelto: se saltea el silencio del principio y se lleva el pico a un nivel fijo.
function asShot(buf) {
  const d = buf.getChannelData(0);
  let peak = 0,
    s = 0;
  for (let i = 0; i < d.length; i++) peak = max(peak, abs(d[i]));
  while (s < d.length && abs(d[s]) < peak * 0.02) s++;
  return { buf, start: max(0, s - 64) / buf.sampleRate, dur: buf.duration - s / buf.sampleRate, gain: 0.9 / max(peak, 0.05), loop: false };
}

// ---------- Piezas ----------
function panner(ref) {
  const p = core.a.createPanner();
  // Motores y orugas suenan todo el tiempo: con HRTF eran carga fija en el hilo de audio.
  p.panningModel = 'equalpower';
  p.distanceModel = 'inverse';
  p.refDistance = ref;
  p.rolloffFactor = 1;
  p.maxDistance = 4000;
  // Posición calculada por bloque y no muestra por muestra (ver kRate en sound.js).
  if (p.positionX) p.k = core.kRate ? core.kRate(p.positionX, p.positionY, p.positionZ) : false;
  return p;
}
function place(p, x, y, z, t, tau = 0.03) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(t)) return;
  if (p.positionX && !p.k) {
    // Sin k-rate: valor directo, solo si se movió (una curva sin fin fuerza el cálculo por muestra).
    if (abs((p.lx ?? NaN) - x) + abs((p.ly ?? NaN) - y) + abs((p.lz ?? NaN) - z) <= 0.01) return;
    p.lx = x;
    p.ly = y;
    p.lz = z;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
  } else if (p.positionX) {
    p.positionX.setTargetAtTime(x, t, tau);
    p.positionY.setTargetAtTime(y, t, tau);
    p.positionZ.setTargetAtTime(z, t, tau);
  } else p.setPosition(x, y, z);
}
// Cambia un parámetro de a poco y solo si cambió de verdad (menos trabajo por cuadro).
function ease(param, value, t, tau, key, store) {
  if (!Number.isFinite(value) || !Number.isFinite(t)) return;
  const last = store[key];
  if (last !== undefined && abs(last - value) <= 0.002 * max(1, abs(value))) return;
  store[key] = value;
  param.setTargetAtTime(value, t, tau);
}

// Bucle con su propio volumen. La fuente se crea al hacer falta y se libera cuando pasa
// un rato en silencio; siempre entra y sale con fundido, sin cortes.
class Loop {
  constructor(path, dest, detune) {
    this.path = path;
    this.detune = detune;
    this.g = core.a.createGain();
    this.g.gain.value = 0;
    this.g.connect(dest);
    this.src = null;
    this.quiet = 0;
    this.k = {};
  }
  set(gain, rate, t, dt, tau = 0.08) {
    const s = clips.get(this.path);
    if (!s) return;
    const on = gain > 0.0008;
    if (on && !this.src) {
      this.src = core.a.createBufferSource();
      this.src.buffer = s.buf;
      this.src.loop = true;
      this.src.loopStart = s.start;
      this.src.loopEnd = s.start + s.dur;
      this.src.playbackRate.value = Number.isFinite(rate) && rate > 0 ? max(0.25, rate * this.detune) : 1;
      this.src.connect(this.g);
      // Cada vehículo arranca en otro punto del bucle para que dos iguales no suenen igual.
      try {
        this.src.start(t, max(0, s.start + random() * s.dur));
      } catch {
        this.src = null;
        return;
      }
      this.k = {};
    }
    if (!this.src) return;
    ease(this.g.gain, on ? gain * s.gain : 0, t, tau, 'g', this.k);
    ease(this.src.playbackRate, max(0.25, rate * this.detune), t, 0.05, 'r', this.k);
    this.quiet = on ? 0 : this.quiet + dt;
    if (this.quiet > (CONFIG.optimizacion.bucleApagadoTras || 1.5)) this.stop(t);
  }
  stop(t) {
    if (!this.src) return;
    this.g.gain.setTargetAtTime(0, t, 0.03);
    const src = this.src;
    // Al terminar se suelta del todo, así no queda colgada del volumen del bucle.
    src.onended = () => {
      try {
        src.disconnect();
      } catch {}
    };
    try {
      src.stop(t + 0.25);
    } catch {}
    this.src = null;
    this.k = {};
  }
  kill(t) {
    this.stop(t);
    setTimeout(() => this.g.disconnect(), 400);
  }
}

// Uno de los archivos de la lista, sin repetir el anterior, con un poco de variación.
function pick(list) {
  const ok = (list || []).filter((p) => clips.has(p));
  if (!ok.length) return null;
  const last = lastPick.get(list);
  const pool = ok.length > 1 ? ok.filter((p) => p !== last) : ok;
  const p = pool[Math.floor(random() * pool.length)];
  lastPick.set(list, p);
  return clips.get(p);
}
function shot(list, dest, vol, rate, at = 0) {
  const s = pick(list);
  if (!s || !dest || !Number.isFinite(rate) || rate <= 0) return;
  const a = core.a,
    t = a.currentTime + max(0, at),
    len = s.dur / rate;
  if (!Number.isFinite(len) || len <= 0.005) return;
  const src = a.createBufferSource(),
    g = a.createGain(),
    peak = min(1.5, max(0, vol * s.gain * rnd(0.9, 1.05))),
    fadeOut = min(0.05, len * 0.4);
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + min(0.004, len * 0.2));
  g.gain.setValueAtTime(peak, t + max(0.004, len - fadeOut));
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  src.connect(g).connect(dest);
  try {
    src.start(t, max(0, s.start), max(0.01, s.dur));
  } catch {
    try { g.disconnect(); } catch {}
    return;
  }
  src.onended = () => {
    try {
      src.disconnect();
      g.disconnect();
    } catch {}
  };
}

// ---------- Ocultación ----------
// ¿Hay una loma o una construcción entre el oyente y el vehículo? 0 libre, 1 tapado.
function blocked(x, y, z) {
  const L = core.L,
    dx = x - L.x,
    dy = y - L.y,
    dz = z - L.z;
  let hit = 0;
  for (let i = 1; i < 8; i++) {
    const f = i / 8,
      px = L.x + dx * f,
      pz = L.z + dz * f;
    if (height(px, pz) > L.y + dy * f + 0.4) hit = max(hit, 0.75);
  }
  const steps = Math.ceil(hypot(dx, dz) / 7);
  for (let i = 0; i <= steps && hit < 1; i++) for (const b of nearby(L.x + (dx * i) / steps, L.z + (dz * i) / steps)) {
    // Cruce del segmento con la caja (método de las placas), solo las cercanas a la línea.
    const minX = b.x - b.w / 2,
      maxX = b.x + b.w / 2,
      minZ = b.z - b.d / 2,
      maxZ = b.z + b.d / 2;
    if (max(L.x, x) < minX || min(L.x, x) > maxX || max(L.z, z) < minZ || min(L.z, z) > maxZ) continue;
    let t0 = 0,
      t1 = 1;
    for (const [o, d, lo, hi] of [
      [L.x, dx, minX, maxX],
      [L.y, dy, b.y, b.y + b.h],
      [L.z, dz, minZ, maxZ],
    ]) {
      if (abs(d) < 1e-6) {
        if (o < lo || o > hi) t0 = 2;
        continue;
      }
      let a1 = (lo - o) / d,
        a2 = (hi - o) / d;
      if (a1 > a2) [a1, a2] = [a2, a1];
      t0 = max(t0, a1);
      t1 = min(t1, a2);
    }
    if (t0 < t1 && t0 > 0.02 && t1 < 0.98) {
      hit = 1;
      break;
    }
  }
  return hit;
}

// ---------- Componente de un vehículo ----------
class Voice {
  constructor(id, type, cfg, s) {
    const a = core.a;
    this.id = id;
    this.type = type;
    this.cfg = cfg;
    this.detune = rnd(0.97, 1.03);
    // Cadena: grupos -> (motor y rodadura por su filtro de cabina) -> mezcla -> aire ->
    // 3D (afuera) o directo (adentro) -> buses del juego.
    this.mix = a.createGain();
    this.out = a.createGain();
    this.out.gain.value = 0;
    const nyq = min(18000, a.sampleRate * 0.45);
    this.air = a.createBiquadFilter();
    this.air.type = 'lowpass';
    this.air.Q.value = 0.5;
    this.air.frequency.value = nyq;
    this.p3d = panner(cfg.distanciaReferencia || 6);
    this.toPan = a.createGain();
    this.toDirect = a.createGain();
    this.toDirect.gain.value = 0;
    this.mix.connect(this.air).connect(this.out);
    this.out.connect(this.toPan).connect(this.p3d).connect(core.bus.combat.dry);
    this.out.connect(this.toDirect).connect(core.bus.combat.dry);
    this.send = a.createGain();
    this.send.gain.value = 0.08;
    this.p3d.connect(this.send).connect(core.bus.combat.wet);
    this.g = {};
    for (const k of ['motor', 'transmision', 'rodadura', 'chasis', 'torreta']) {
      this.g[k] = a.createGain();
      if (k === 'motor' || k === 'rodadura') {
        const f = a.createBiquadFilter();
        f.type = 'lowpass';
        f.Q.value = 0.6;
        f.frequency.value = nyq;
        this.g[k].connect(f).connect(this.mix);
        this.g[k + 'Lp'] = f;
      } else this.g[k].connect(this.mix);
    }
    // El brillo del motor sigue a la carga.
    this.bright = a.createBiquadFilter();
    this.bright.type = 'lowpass';
    this.bright.Q.value = 0.7;
    this.bright.frequency.value = 6000;
    this.engineBus = a.createGain();
    // Cuerpo: refuerzo de graves del escape y del bloque, más marcado con el motor cargado.
    this.body = a.createBiquadFilter();
    this.body.type = 'lowshelf';
    this.body.frequency.value = cfg.motor.cuerpo?.[0] ?? 110;
    this.engineBus.connect(this.bright).connect(this.body).connect(this.g.motor);
    const m = cfg.motor;
    this.layers = m.capas.map((l) => ({ l, loop: new Loop(l.archivo, this.engineBus, this.detune) }));
    this.decel = m.desaceleracion ? new Loop(m.desaceleracion.archivo, this.engineBus, this.detune) : null;
    const r = cfg.rodadura;
    this.surf = {};
    const surfDest = this.g.rodadura;
    for (const [k, sc] of Object.entries(CONFIG.superficies)) this.surf[k] = new Loop(sc.archivo, surfDest, rnd(0.97, 1.03));
    if (r?.tipo === 'orugas') {
      this.slow = new Loop(r.lento, this.g.rodadura, this.detune);
      this.fast = new Loop(r.rapido, this.g.rodadura, this.detune);
    }
    this.trans = cfg.transmision ? new Loop(cfg.transmision.archivo, this.g.transmision, this.detune) : null;
    this.shake = cfg.vibracion ? new Loop(cfg.vibracion.archivo, this.g.chasis, rnd(0.97, 1.03)) : null;
    this.skid = cfg.derrape ? new Loop(cfg.derrape.archivo, this.g.rodadura, rnd(0.95, 1.05)) : null;
    this.squeal = cfg.chirrido ? new Loop(cfg.chirrido.archivo, this.g.rodadura, rnd(0.95, 1.05)) : null;
    this.servo = cfg.torreta ? new Loop(cfg.torreta.archivo, this.g.torreta, 1) : null;
    // Estado del motor simulado. Si el vehículo ya andaba al entrar en alcance, no suena el arranque.
    this.state = s.on ? 'on' : 'off';
    this.level = s.on ? 1 : 0;
    this.startAt = 0;
    this.rpm = m.ralenti;
    this.gear = 0;
    this.shift = 0;
    this.load = 0;
    this.prev = null;
    this.occ = 0;
    this.occAt = 0;
    this.dop = 1;
    this.mode = 'exterior';
    this.cool = {};
    this.k = {};
    this.seen = 0;
    this.fade = 0;
    this.hunt = 0;
    this.bumpAt = 0;
  }

  // s: { x, y, z, yaw, speed, steer, ty, on, alive, throttle, seat, surface }
  update(s, t, dt) {
    const cfg = this.cfg,
      m = cfg.motor,
      a = core.a;
    this.seen = t;
    const sp = s.speed || 0,
      v = abs(sp);
    // Movimiento medido entre cuadros: aceleración, giro, saltos y velocidad para el Doppler.
    const p = this.prev || { x: s.x, y: s.y, z: s.z, v, yaw: s.yaw || 0, ty: s.ty || 0, vy: 0, acc: 0 };
    const inv = dt > 0 ? 1 / dt : 0;
    const acc = lerp(p.acc, (v - p.v) * inv, 0.25);
    // La altura llega interpolada: se suaviza la velocidad vertical para no confundir
    // los escalones de la interpolación con golpes de suspensión.
    const vy = lerp(p.vy, (s.y - p.y) * inv, 1 - exp(-dt * 14)),
      ay = (vy - p.vy) * inv;
    const yawRate = atan2(sin((s.yaw || 0) - p.yaw), cos((s.yaw || 0) - p.yaw)) * inv;
    const turretRate = abs(atan2(sin((s.ty || 0) - p.ty), cos((s.ty || 0) - p.ty))) * inv;
    const vx = (s.x - p.x) * inv,
      vz = (s.z - p.z) * inv;
    const jumped = hypot(s.x - p.x, s.z - p.z) > 6;
    this.prev = { x: s.x, y: s.y, z: s.z, v, yaw: s.yaw || 0, ty: s.ty || 0, vy: jumped ? 0 : vy, acc: jumped ? 0 : acc };

    // Acelerador y freno: los del jugador si maneja; si no, se deducen de cómo cambia la velocidad.
    let load, braking;
    if (s.throttle !== null && s.throttle !== undefined) {
      const f = s.throttle;
      braking = f * sp < -0.01 && v > 0.5;
      load = braking ? 0 : abs(f);
      // Lanzado y ya sin acelerar, el motor afloja; cuesta arriba vuelve a pedir todo.
      if (load > 0.7 && acc < 0.8 && v > m.marchas.at(-1) * 0.55) load *= min(1, max(0.5, 0.74 + (3 * vy) / v));
    } else {
      const top = m.marchas[m.marchas.length - 1];
      braking = acc < -(cfg.freno?.desaceleracion ?? 6);
      load = braking ? 0 : acc > 0.3 ? sat(0.35 + acc / (top * 0.3)) : v > 1 ? 0.28 : 0.05;
    }
    const prevLoad = this.load;
    this.load = lerp(this.load, load, 1 - exp(-dt * 10));

    // Encendido, arranque y apagado.
    if (s.on && this.state === 'off') {
      this.state = 'starting';
      this.startAt = t;
      shot(cfg.arranque?.archivos, this.g.motor, cfg.arranque?.volumen ?? 0.7, rnd(0.97, 1.03));
    } else if (!s.on && (this.state === 'on' || this.state === 'starting')) {
      this.state = 'off';
      if (s.alive) shot(cfg.apagado?.archivos, this.g.motor, cfg.apagado?.volumen ?? 0.7, rnd(0.97, 1.03));
    }
    if (this.state === 'starting' && t - this.startAt > (cfg.arranque?.demora ?? 1.2)) this.state = 'on';
    const want = this.state === 'on' ? 1 : 0;
    this.level = lerp(this.level, want, 1 - exp(-dt * (want ? 2.5 : 7)));

    // ----- Motor simulado: marchas y rpm (no toca la física) -----
    const rev = sp < -0.3,
      gears = m.marchas;
    if (this.shift > 0) this.shift -= dt;
    let top = rev ? m.reversa : gears[this.gear];
    const wheelRpm = (v / top) * m.maximo;
    if (!rev && this.shift <= 0) {
      if (this.gear < gears.length - 1 && wheelRpm > m.subirMarcha * m.maximo && this.load > 0.15) {
        this.gear++;
        this.shift = m.cambioSegundos;
        shot(cfg.cambioMarcha?.archivos, this.g.transmision, cfg.cambioMarcha?.volumen ?? 0.4, rnd(0.95, 1.05));
        if (cfg.escape && random() < cfg.escape.probabilidad * 0.5) this.pop(t);
      } else if (this.gear > 0 && wheelRpm < m.bajarMarcha * m.maximo) {
        this.gear--;
        this.shift = m.cambioSegundos * 0.7;
        if (this.load > 0.3) shot(cfg.cambioMarcha?.archivos, this.g.transmision, (cfg.cambioMarcha?.volumen ?? 0.4) * 0.6, rnd(0.95, 1.05));
      }
    }
    if (rev) this.gear = 0;
    top = rev ? m.reversa : gears[this.gear];
    const inGear = (v / top) * m.maximo;
    const shifting = this.shift > 0;
    const effLoad = shifting ? 0 : this.load;
    // Embrague: parado o casi, el acelerador sube las rpm aunque las ruedas no giren.
    const slip = 1 - sat(v / (gears[0] * 0.5));
    // Regulando nunca queda clavado: sube y baja un poco, como cualquier motor.
    this.hunt = lerp(this.hunt, rnd(-1, 1), 1 - exp(-dt * 5));
    let target = max(m.ralenti * (1 + 0.05 * this.hunt), inGear, m.ralenti + effLoad * m.embrague * slip);
    if (v < 0.3) target = m.ralenti + effLoad * (m.maximo - m.ralenti) * 0.55;
    target = min(target, m.maximo * 1.02);
    const rate = target > this.rpm ? m.subidaRpm : m.bajadaRpm;
    this.rpm += max(-rate * dt, min(rate * dt, target - this.rpm));
    const rpm = this.rpm;
    const spin = sat((rpm - m.ralenti) / (m.maximo - m.ralenti));
    // Golpe de acelerador desde abajo y petardeo al soltar.
    if (prevLoad < 0.25 && this.load >= 0.25 && load > 0.75 && v < gears[0] && this.level > 0.9) this.once('accel', t, 2.5, () => shot(cfg.aceleracion?.archivos, this.g.motor, cfg.aceleracion?.volumen ?? 0.4, rnd(0.95, 1.05)));
    if (cfg.escape && prevLoad > 0.6 && load < 0.15 && spin > 0.45 && random() < cfg.escape.probabilidad) this.pop(t);

    // ----- Perfil de escucha: afuera, conductor o pasajero -----
    const mode = s.seat === 0 ? 'conductor' : s.seat > 0 ? 'interior' : 'exterior';
    const prof = cfg.perfiles[mode] || cfg.perfiles.exterior;
    const inside = mode !== 'exterior';
    const nyq = min(18000, (a.sampleRate || 48000) * 0.45);
    if (mode !== this.mode) {
      this.k = {}; // que se reapliquen todos los niveles
      this.dop = 1;
      listener.vx = listener.vz = 0;
    }
    this.mode = mode;
    for (const g of ['motor', 'transmision', 'rodadura', 'chasis', 'torreta']) ease(this.g[g].gain, prof[g] ?? 1, t, 0.15, 'p' + g, this.k);
    ease(this.g.motorLp.frequency, min(nyq, prof.pasoBajo ?? nyq), t, 0.12, 'lpm', this.k);
    ease(this.g.rodaduraLp.frequency, min(nyq, (prof.pasoBajo ?? nyq) * 1.6), t, 0.12, 'lpr', this.k);
    ease(this.toPan.gain, inside ? 0 : 1, t, 0.08, 'pan', this.k);
    ease(this.toDirect.gain, inside ? prof.directo ?? 0.55 : 0, t, 0.08, 'dir', this.k);

    // ----- Espacio: posición, distancia, aire, ocultación y Doppler (solo afuera) -----
    const L = core.L,
      d = hypot(s.x - L.x, s.y - L.y, s.z - L.z);
    place(this.p3d, s.x, s.y + 0.9, s.z, t);
    let occTarget = 0,
      dop = 1;
    if (!inside) {
      if (t - this.occAt > (CONFIG.optimizacion.ocultacionCadaSegundos || 0.15) * (d > 60 ? 3 : 1)) {
        this.occAt = t;
        // De muy lejos casi no se oye: se da por tapado sin buscar.
        this.occHit = d > 4 ? (d > 420 ? 0.75 : blocked(s.x, s.y + 1, s.z)) : 0;
      }
      occTarget = this.occHit || 0;
      if (!jumped && d > 1) {
        const ux = (L.x - s.x) / d,
          uz = (L.z - s.z) / d;
        const vs = vx * ux + vz * uz, // la fuente se acerca al oyente
          vl = -(listener.vx * ux + listener.vz * uz); // el oyente se acerca a la fuente
        dop = (C + vl) / (C - min(vs, C * 0.5));
        dop = Number.isFinite(dop) ? exp(log(min(1.15, max(0.87, dop))) * (cfg.doppler ?? 1)) : 1;
      }
    }
    this.occ = lerp(this.occ, occTarget, 1 - exp(-dt * 4));
    this.dop = lerp(this.dop, dop, 1 - exp(-dt * 6));
    const airHz = inside ? nyq : min(nyq, 600 + 17000 * exp(-d / 120)) * (1 - 0.72 * this.occ);
    ease(this.air.frequency, max(350, airHz), t, 0.1, 'air', this.k);
    ease(this.send.gain, inside ? 0.02 : 0.06 + 0.4 * sat(d / 260) + 0.15 * this.occ, t, 0.2, 'wet', this.k);
    const far = this.fade * (1 - 0.45 * this.occ) * (cfg.volumen ?? 1);
    this.fade = lerp(this.fade, 1, 1 - exp(-dt * 3));
    ease(this.out.gain, far, t, 0.08, 'out', this.k);
    const dp = this.dop;

    // ----- Capas del motor -----
    const lv = this.level;
    const off = (1 - effLoad) * sat((rpm - m.ralenti * 1.35) / (m.ralenti * 0.8)) * sat(v / 1.5) * lv;
    const onLoad = (0.55 + 0.45 * effLoad) * (1 - 0.65 * off);
    for (const { l, loop } of this.layers) {
      const w = band(rpm, l.rango);
      loop.set(lv * w * onLoad * l.volumen, (rpm / l.rpm) * dp, t, dt);
    }
    if (this.decel) {
      const dc = m.desaceleracion;
      this.decel.set(off * dc.volumen, (rpm / dc.rpm) * dp, t, dt, 0.12);
    }
    const [b0, b1] = m.brillo || [1500, 9000];
    ease(this.bright.frequency, min(nyq, b0 + (b1 - b0) * (0.35 * spin + 0.65 * effLoad)), t, 0.1, 'br', this.k);
    ease(this.body.gain, (m.cuerpo?.[1] ?? 0) * (0.6 + 0.4 * effLoad) + (prof.graves ?? 0), t, 0.12, 'bd', this.k);

    // ----- Transmisión y chasis -----
    const vmax = gears[gears.length - 1],
      vf = sat(v / vmax);
    if (this.trans) {
      const tr = cfg.transmision;
      this.trans.set(tr.volumen * sat(v / 2) * (0.55 + 0.45 * effLoad) * lv, lerp(tr.tono[0], tr.tono[1], vf) * dp, t, dt);
    }
    const surf = CONFIG.superficies[s.surface] || CONFIG.superficies.cesped;
    if (this.shake) {
      const vb = cfg.vibracion;
      this.shake.set(vb.volumen * (sat(v / (vmax * 0.6)) * (0.4 + 0.6 * surf.aspereza) + (vb.enRalenti ?? 0.08) * lv), (0.92 + 0.2 * vf) * dp, t, dt);
    }

    // ----- Rodadura según el suelo -----
    const r = cfg.rodadura;
    const roll = sat(v / 1.2);
    const surfScale = r?.tipo === 'orugas' ? r.superficie ?? 0.4 : r?.volumen ?? 0.75;
    for (const [k, loop] of Object.entries(this.surf)) {
      const sc = CONFIG.superficies[k];
      const g = k === s.surface ? sc.volumen * surfScale * roll * (0.35 + 0.65 * sat(v / (vmax * 0.45))) : 0;
      loop.set(g, lerp(r.tono[0], r.tono[1], vf) * dp, t, dt, 0.25);
    }
    if (this.slow) {
      const [c0, c1] = r.cambio;
      const x = sat((v - c0) / (c1 - c0));
      const g = r.volumen * roll;
      this.slow.set(g * cos((x * PI) / 2), lerp(r.tono[0], 1.1, sat(v / c1)) * dp, t, dt);
      this.fast.set(g * sin((x * PI) / 2), lerp(0.85, r.tono[1], vf) * dp, t, dt);
    }
    // Derrape: se cruza de costado o frena fuerte.
    if (this.skid) {
      const dr = cfg.derrape;
      const lat = abs(yawRate * v);
      // Freno de mano: las traseras trabadas chillan; de costado (slip) chillan más todavía.
      const locked = s.hand && v > 1.5 ? 0.45 + 0.55 * sat((v - 1.5) / 12) : 0,
        sideways = v > 3 ? sat(abs(sin(s.slip || 0)) * 2.2) * sat((v - 3) / 6) : 0;
      const slide = sat((lat - dr.umbral) / dr.rango) + (braking && v > 4 ? 0.5 * sat((v - 4) / 8) : 0) + locked + sideways;
      this.skid.set(dr.volumen * sat(slide) * roll, (0.9 + 0.2 * vf) * dp, t, dt, 0.06);
    }
    if (this.squeal) {
      const turn = abs(s.steer || 0) * sat(v / 2) + sat(abs(yawRate) / 0.6) * sat(v / 0.5) * 0.5;
      this.squeal.set(cfg.chirrido.volumen * sat(turn), (0.95 + 0.1 * vf) * dp, t, dt, 0.1);
    }
    if (braking && v > 5 && cfg.freno) this.once('brake', t, 2, () => shot(cfg.freno.archivos, this.g.rodadura, cfg.freno.volumen * sat(v / 12 + 0.3), rnd(0.95, 1.05) * (cfg.freno.tono ?? 1)));
    // Tirón del freno de mano: el golpe de las ruedas al trabarse, una vez por tirón.
    if (s.hand && !this.handWas && v > 4 && cfg.freno) this.once('hand', t, 0.6, () => shot(cfg.freno.archivos, this.g.rodadura, cfg.freno.volumen * 1.15 * sat(v / 10 + 0.35), rnd(1.02, 1.1) * (cfg.freno.tono ?? 1)));
    this.handWas = !!s.hand;
    // Curvatura real del suelo, independiente de la frecuencia de snapshots.
    // Cuanto más quebrado el piso y más rápido se lo agarra, más fuerte pega la suspensión; en los
    // golpes grandes se suma la chapa (y las cosas sueltas) que salta un instante después.
    const sus = cfg.suspension;
    if (sus && !jumped && v > 3) {
      const h = sus.eje ?? 1.5,
        dx = sin(s.yaw) * h,
        dz = cos(s.yaw) * h;
      const bump = abs(height(s.x + dx, s.z + dz) + height(s.x - dx, s.z - dz) - 2 * height(s.x, s.z)),
        hard = sat((bump - 0.1) / 0.35) * sat(v / 13);
      if (hard > 0.12 && !this.onBump && t - this.bumpAt > 0.45) {
        this.bumpAt = t;
        shot(sus.archivos, this.g.chasis, sus.volumen * (0.35 + 0.65 * hard), rnd(0.88, 1.08) * (sus.tono ?? 1));
        if (hard > 0.4) shot(sus.chapa || sus.archivos, this.g.chasis, sus.volumen * 0.6 * hard, rnd(1.05, 1.3), rnd(0.05, 0.12));
      }
      this.onBump = bump > 0.09;
    }
    // Torreta: suena mientras gira.
    if (this.servo) {
      const tc = cfg.torreta;
      this.servo.set(tc.volumen * sat(turretRate / 0.5) * (s.alive ? 1 : 0), lerp(tc.tono[0], tc.tono[1], sat(turretRate / 1.5)), t, dt, 0.05);
    }
  }
  pop(t) {
    this.once('pop', t, 1.2, () => shot(this.cfg.escape?.archivos, this.g.motor, this.cfg.escape?.volumen ?? 0.5, rnd(0.92, 1.08), rnd(0, 0.08)));
  }
  once(key, t, gap, fn) {
    if (t - (this.cool[key] ?? -99) < gap) return;
    this.cool[key] = t;
    fn();
  }
  loops() {
    return [...this.layers.map((x) => x.loop), this.decel, ...Object.values(this.surf), this.slow, this.fast, this.trans, this.shake, this.skid, this.squeal, this.servo].filter(Boolean);
  }
  kill(t, fast = false) {
    if (this.dead) return;
    this.dead = true;
    this.out.gain.setTargetAtTime(0, t, fast ? 0.03 : 0.25);
    const end = fast ? 0.15 : 1;
    for (const l of this.loops()) l.stop(t + end);
    // Se suelta todo lo que cuelga de los buses del juego, no solo la salida.
    setTimeout(() => {
      for (const n of [this.out, this.p3d, this.toPan, this.toDirect, this.send])
        try {
          n.disconnect();
        } catch {}
    }, (end + 0.5) * 1000);
  }
}
// Fundido de igual potencia: sube entre r[0] y r[1], pleno hasta r[2], baja hasta r[3].
function band(rpm, r) {
  if (rpm < r[0] || rpm > r[3]) return 0;
  if (rpm < r[1]) return sin((sat((rpm - r[0]) / max(1, r[1] - r[0])) * PI) / 2);
  if (rpm <= r[2]) return 1;
  return cos((sat((rpm - r[2]) / max(1, r[3] - r[2])) * PI) / 2);
}

// ---------- API ----------
const typeOf = (kind) => CONFIG.tipos[CONFIG.porNumero[kind || 0]] ? CONFIG.porNumero[kind || 0] : 'jeep';

// Llamar en cada cuadro por cada vehículo.
export function vehicle(id, s) {
  if (!core?.a || !core.isOn() || !fin(s)) return;
  const a = core.a,
    t = a.currentTime,
    type = typeOf(s.kind),
    cfg = CONFIG.tipos[type];
  const L = core.L,
    d = hypot(s.x - L.x, s.y - L.y, s.z - L.z),
    inside = s.seat >= 0;
  let v = voices.get(id);
  if (v && v.type !== type) {
    v.kill(t, true);
    voices.delete(id);
    v = null;
  }
  // Un poco más de alcance para seguir sonando que para empezar: en el borde no se arma y
  // se desarma a cada paso.
  const range = cfg.alcance || 250,
    audible = inside || d < (v ? range * 1.1 : range);
  if (audible && s.alive) near.set(id, inside ? 0 : d);
  if (!v) {
    // Se arma aunque esté apagado: así, cuando alguien sube, suena el arranque. Apagado y
    // quieto no gasta nada (los bucles se crean recién cuando tienen volumen).
    if (!audible || !s.alive) return;
    // Fuera del tope de este cuadro no se arma (el propio vehículo siempre suena).
    if (!inside && (allowed ? !allowed.has(id) : voices.size >= vehicleLimit())) return;
    try {
      v = new Voice(id, type, cfg, s);
      voices.set(id, v);
    } catch {
      return;
    }
  }
  if (!audible || (!s.alive && v.level < 0.02)) {
    v.kill(t);
    voices.delete(id);
    return;
  }
  const dt = min(0.1, max(0.001, t - (v.last ?? t - 1 / 60)));
  v.last = t;
  v.dist = inside ? 0 : d;
  try {
    v.update({ ...s, on: s.on && s.alive }, t, dt);
  } catch {
    try { v.kill(t, true); } catch {}
    voices.delete(id);
  }
}
// Una vez por cuadro: mueve al oyente para el Doppler, apaga los que ya no están y, si
// hay demasiados sonando, deja solo los más cercanos.
export function sweepVehicles() {
  if (!core?.a) return;
  const a = core.a,
    t = a.currentTime,
    L = core.L;
  const dt = t - listener.t;
  if (dt > 0.001) {
    listener.vx = lerp(listener.vx, (L.x - listener.x) / dt, 0.3);
    listener.vz = lerp(listener.vz, (L.z - listener.z) / dt, 0.3);
    if (hypot(L.x - listener.x, L.z - listener.z) > 10) listener.vx = listener.vz = 0;
    listener.x = L.x;
    listener.z = L.z;
    listener.t = t;
  }
  for (const [id, v] of voices)
    if (t - v.seen > 0.6) {
      v.kill(t);
      voices.delete(id);
    }
  // Quiénes pueden sonar: los más cercanos de los que están en alcance. Los que ya suenan
  // cuentan como un 20 % más cerca, así dos parecidos no se turnan a cada cuadro.
  if (near.size) {
    const limit = vehicleLimit();
    const order = [...near].sort((p, q) => (voices.has(p[0]) ? p[1] * 0.8 : p[1]) - (voices.has(q[0]) ? q[1] * 0.8 : q[1]));
    allowed = new Set(order.slice(0, limit).map((e) => e[0]));
    for (const [id, v] of voices)
      if (!allowed.has(id) && v.dist !== 0) {
        v.kill(t);
        voices.delete(id);
      }
    near.clear();
  } else allowed = null;
}
const vehicleLimit = () => max(1, (core?.mobile ? CONFIG.optimizacion.vehiculosMovil : CONFIG.optimizacion.vehiculosPC) || 4);
export function silenceVehicles() {
  if (!core?.a) return;
  const t = core.a.currentTime;
  for (const v of voices.values()) v.kill(t, true);
  voices.clear();
  near.clear();
  allowed = null;
}
// Choque: grabación fuerte o leve según el golpe, en el lugar del choque. Si el oyente
// va adentro de ese vehículo suena directo y algo más grave.
export function crashSound(pos, power, heavy) {
  if (!core?.a || !core.isOn()) return;
  const cfg = CONFIG.tipos[heavy ? 'blindado' : 'jeep'] || CONFIG.tipos.jeep,
    ch = cfg.choque;
  if (!ch) return;
  const strong = power > 0.55;
  const list = (strong ? ch.fuerte : ch.leve)?.length ? (strong ? ch.fuerte : ch.leve) : ch.fuerte || ch.leve;
  oneShot(list, pos, ch.volumen * (0.35 + 0.65 * sat(power)), rnd(0.92, 1.06) * (heavy ? 0.96 : 1), cfg.distanciaReferencia || 6, 300);
}
// Puerta del 4×4 o escotilla del blindado. pos nula: la del propio jugador.
export function doorSound(pos, heavy) {
  if (!core?.a || !core.isOn()) return;
  const cfg = CONFIG.tipos[heavy ? 'blindado' : 'jeep'] || CONFIG.tipos.jeep;
  oneShot(cfg.puerta?.archivos, pos, cfg.puerta?.volumen ?? 0.6, rnd(0.95, 1.05), 3, 70);
}
// Sonido suelto en un punto del mundo (o propio si pos es nula o está pegado al oyente).
function oneShot(list, pos, vol, rate, ref, range) {
  const s = pick(list);
  if (!s || !Number.isFinite(rate) || rate <= 0) return;
  if (pos && !fin(pos)) return;
  const a = core.a,
    L = core.L,
    len = s.dur / rate;
  if (!Number.isFinite(len) || len <= 0.005) return;
  const d = pos ? hypot(pos.x - L.x, (pos.y ?? L.y) - L.y, pos.z - L.z) : 0;
  if (d > range) return;
  const own = !pos || d < 2.5;
  const t = a.currentTime + (own ? 0 : d / C);
  const nyq = min(18000, (a.sampleRate || 48000) * 0.45);
  const src = a.createBufferSource(),
    g = a.createGain(),
    f = a.createBiquadFilter(),
    peak = min(1.5, max(0, vol * s.gain)),
    fadeOut = min(0.04, len * 0.35);
  src.buffer = s.buf;
  src.playbackRate.value = rate;
  f.type = 'lowpass';
  f.frequency.value = own ? nyq : min(nyq, 600 + 17000 * exp(-d / 110));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + min(0.004, len * 0.2));
  g.gain.setValueAtTime(peak, t + max(0.004, len - fadeOut));
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  let node = src.connect(f).connect(g);
  if (!own) {
    const p = panner(ref);
    place(p, pos.x, pos.y ?? L.y, pos.z, a.currentTime, 0.001);
    node = node.connect(p);
  }
  node.connect(core.bus.combat.dry);
  const send = a.createGain();
  send.gain.value = own ? 0.04 : 0.1 + 0.4 * sat(d / 260);
  node.connect(send).connect(core.bus.combat.wet);
  try {
    src.start(t, max(0, s.start), max(0.01, s.dur));
  } catch {
    try {
      node.disconnect();
      send.disconnect();
    } catch {}
    return;
  }
  src.onended = () => {
    try {
      src.disconnect();
      node.disconnect();
      send.disconnect();
    } catch {}
  };
}
// Estado del motor simulado de un vehículo (para pruebas y para ajustar la configuración).
export function vehicleState(id) {
  const v = voices.get(id);
  return v && { rpm: v.rpm, gear: v.gear, level: v.level, load: v.load, doppler: v.dop, occlusion: v.occ, mode: v.mode, state: v.state };
}
