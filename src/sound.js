let a,
  mix,
  noiseBuf,
  motor,
  engine,
  step = 0;
export let active = true;
export function toggle() {
  active = !active;
  bootSound();
  if (mix) mix.gain.value = active ? 0.59 : 0;
  return active;
}
export function bootSound() {
  try {
    if (a) {
      a.resume().catch(() => {});
      return;
    }
    a = new AudioContext();
    mix = a.createGain();
    mix.connect(a.destination);
    mix.gain.value = active ? 0.59 : 0;
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    let data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    let wind = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      g = a.createGain();
    wind.buffer = noiseBuf;
    wind.loop = true;
    filter.frequency.value = 435;
    g.gain.value = 0.057;
    wind.connect(filter).connect(g).connect(mix);
    wind.start();
    motor = a.createOscillator();
    motor.type = 'sawtooth';
    engine = a.createGain();
    engine.gain.value = 0;
    let low = a.createBiquadFilter();
    low.frequency.value = 186;
    motor.connect(low).connect(engine).connect(mix);
    motor.start();
  } catch {}
}
function pulse(delay, dur, volume, freq, noise = true, to = 60, pan = 0) {
  if (!a || !active || !mix) return;
  let t = a.currentTime + delay,
    g = a.createGain(),
    s = noise ? a.createBufferSource() : a.createOscillator();
  if (noise) {
    s.buffer = noiseBuf;
    let f = a.createBiquadFilter();
    f.frequency.value = freq;
    f.Q.value = 0.3;
    s.connect(f).connect(g);
  } else {
    s.frequency.setValueAtTime(freq, t);
    s.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(g);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.001, volume), t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (pan && a.createStereoPanner) {
    let p = a.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(mix);
  } else g.connect(mix);
  if (noise) s.start(t, Math.random() * 0.8);
  else s.start(t);
  s.stop(t + dur + 0.01);
}
export function report(distance, pan, blast = false) {
  let v = Math.min(1, 16 / (distance + 12)),
    f = blast ? 0.55 : 1;
  pulse(0, 0.24 / f, v * 1.4, 6400 * v + 250, true, 0, pan);
  pulse(0, 0.22 / f, 0.76 * v, 172 * f, false, 42 * f, pan);
  pulse(0.034, 0.69, v * 0.94, 660, true, 0, pan);
  pulse(0.134, 0.52, 0.17 * v, 1700, true, 0, -pan);
  pulse(0.074, 0.11, 0.22 * v, 3150);
}
export function tink() {
  pulse(0, 0.05, 0.05, 5600, false, 5200);
  pulse(0.09, 0.04, 0.025, 6100, false, 5800);
}
export function ricochet(v) {
  pulse(0, 0.32, 0.07 * v, 3200 + Math.random() * 1500, false, 900);
  pulse(0, 0.06, 0.18 * v, 4200);
}
export function beep(up = true) {
  pulse(0, 0.14, 0.13, up ? 740 : 430, false, up ? 955 : 280);
  if (up) pulse(0.087, 0.12, 0.085, 955, false, 1024);
}
export function click() {
  pulse(0, 0.079, 0.45, 3300);
  pulse(0.056, 0.13, 0.3, 1320);
}
export function soundStep(t, moving, run, speed) {
  if (!a || !engine) return;
  engine.gain.setTargetAtTime(speed == null ? 0 : 0.135, a.currentTime, 0.09);
  motor.frequency.setTargetAtTime(36 + Math.abs(speed || 0) * 3.6, a.currentTime, 0.08);
  if (moving && t > step) {
    step = t + (run ? 0.275 : 0.377);
    pulse(0, 0.168, 0.345, 630);
    pulse(0.024, 0.18, 0.082, 2350);
    pulse(0, 0.128, 0.07, 135, false, 51);
  }
}
