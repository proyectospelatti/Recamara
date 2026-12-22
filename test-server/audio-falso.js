// AudioContext falso para las pruebas: cuenta nodos que llegan a la salida, eventos de
// automatización y fuentes sonando. Como Chrome, un parámetro solo descarta eventos viejos
// cuando su nodo se procesa (llega a la salida).
let NID = 0;
export class Param {
  constructor(node, v = 0) { this.node = node; this._v = v; this.ev = []; this.automationRate = 'a-rate'; }
  get value() { return this._v; } set value(v) { if (!Number.isFinite(v)) throw new TypeError('non-finite'); this._v = v; }
  _add(type, v, t, extra) {
    if (!Number.isFinite(v) || !Number.isFinite(t)) throw new TypeError('non-finite');
    // Chrome reemplaza un evento del mismo tipo en el mismo instante
    const i = this.ev.findIndex((e) => e.t === t && e.type === type);
    if (i >= 0) this.ev[i] = { type, v, t, extra }; else { this.ev.push({ type, v, t, extra }); this.ev.sort((a, b) => a.t - b.t); }
    this.node.ctx.stats.events++;
    return this;
  }
  setValueAtTime(v, t) { return this._add('set', v, t); }
  linearRampToValueAtTime(v, t) { return this._add('lin', v, t); }
  exponentialRampToValueAtTime(v, t) { return this._add('exp', v, t); }
  setTargetAtTime(v, t, tau) { if (!(tau > 0)) throw new RangeError('tau'); return this._add('target', v, t, tau); }
  cancelScheduledValues(t) { this.ev = this.ev.filter((e) => e.t < t); return this; }
  cancelAndHoldAtTime(t) { return this.cancelScheduledValues(t); }
  _process(now) {
    // como Chrome: se borran los eventos pasados salvo el último que ya empezó
    let k = -1;
    for (let i = 0; i < this.ev.length; i++) if (this.ev[i].t <= now) k = i;
    if (k > 0) { const last = this.ev[k]; this._v = last.v; this.ev.splice(0, k); }
  }
}
class Node {
  constructor(ctx, type) { this.ctx = ctx; this.type = type; this.id = ++NID; this.outs = new Set(); this.params = []; ctx.all.add(this); ctx.stats.created[type] = (ctx.stats.created[type] || 0) + 1; }
  P(name, v) { const p = new Param(this, v); this[name] = p; this.params.push(p); return p; }
  connect(dst) { if (!dst) throw new TypeError('connect'); this.outs.add(dst instanceof Param ? dst.node : dst); return dst instanceof Param ? undefined : dst; }
  disconnect(dst) { if (dst) this.outs.delete(dst); else this.outs.clear(); }
}
class Src extends Node {
  constructor(ctx) { super(ctx, 'source'); this.P('playbackRate', 1); this.P('detune', 0); this.buffer = null; this.loop = false; this.loopStart = 0; this.loopEnd = 0; this.started = null; this.stopAt = Infinity; this.ended = false; this.onended = null; }
  start(t = 0, off = 0, dur) {
    if (this.started !== null) throw new Error('InvalidStateError: start twice');
    if (!this.buffer) throw new Error('no buffer');
    if (![t, off].every(Number.isFinite) || t < 0 || off < 0) throw new RangeError('start');
    this.started = Math.max(t, this.ctx.currentTime);
    if (!this.loop) { const len = dur ?? this.buffer.duration - off; this.stopAt = Math.min(this.stopAt, this.started + len / Math.max(1e-6, this.playbackRate.value)); }
    this.ctx.live.add(this);
  }
  stop(t = 0) { if (this.started === null) throw new Error('InvalidStateError: stop before start'); this.stopAt = Math.min(this.stopAt, Math.max(t, this.ctx.currentTime)); }
}
class Buf { constructor(ch, len, sr) { this.numberOfChannels = ch; this.length = len; this.sampleRate = sr; this.duration = len / sr; this._d = Array.from({ length: ch }, () => { const a = new Float32Array(len); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * 0.3; return a; }); } getChannelData(c) { return this._d[c]; } }
export class FakeContext {
  constructor() {
    this.sampleRate = 48000; this.currentTime = 0; this.state = 'running';
    this.all = new Set(); this.live = new Set(); this.stats = { events: 0, created: {}, endedCalls: 0 };
    this.destination = new Node(this, 'destination');
    const l = (this.listener = new Node(this, 'listener'));
    for (const k of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'upX', 'upZ']) l.P(k, 0);
    l.P('forwardZ', -1); l.P('upY', 1);
    this.listenerParams = l.params;
  }
  createGain() { const n = new Node(this, 'gain'); n.P('gain', 1); return n; }
  createBiquadFilter() { const n = new Node(this, 'biquad'); n.type = 'lowpass'; n.P('frequency', 350); n.P('Q', 1); n.P('gain', 0); n.P('detune', 0); return n; }
  createPanner() { const n = new Node(this, 'panner'); for (const k of ['positionX', 'positionY', 'positionZ', 'orientationY', 'orientationZ']) n.P(k, 0); n.P('orientationX', 1); n.setPosition = () => {}; return n; }
  createBufferSource() { return new Src(this); }
  createBuffer(ch, len, sr) { return new Buf(ch, len, sr); }
  decodeAudioData(bytes, ok) { const b = new Buf(1, 48000 * 2, 48000); ok?.(b); return Promise.resolve(b); }
  resume() { return Promise.resolve(); }
  // Avanza el reloj: termina fuentes, recalcula lo que llega al destino y procesa sus parámetros.
  advance(dt) {
    this.currentTime += dt;
    const now = this.currentTime;
    for (const s of this.live) if (now >= s.stopAt) { this.live.delete(s); s.ended = true; this.stats.endedCalls++; s.onended?.(); }
    // nodos que llegan al destino
    const rev = new Map();
    for (const n of this.all) for (const o of n.outs) { if (!rev.has(o)) rev.set(o, []); rev.get(o).push(n); }
    const reach = new Set([this.destination]), stack = [this.destination];
    while (stack.length) { const n = stack.pop(); for (const p of rev.get(n) || []) if (!reach.has(p)) { reach.add(p); stack.push(p); } }
    for (const n of reach) for (const p of n.params) p._process(now);
    for (const p of this.listenerParams) p._process(now);
    // "GC": se olvidan los nodos que no llegan al destino, no tienen entradas vivas y no son fuentes sonando
    for (const n of this.all) if (!reach.has(n) && n.type !== 'destination' && n.type !== 'listener' && !this.live.has(n)) { if (!n._held) this.all.delete(n); }
    this.reach = reach;
    return reach;
  }
  report() {
    const byType = {}; let pend = 0, maxPend = 0;
    for (const n of this.reach || []) { byType[n.type] = (byType[n.type] || 0) + 1; for (const p of n.params) { pend += p.ev.length; maxPend = Math.max(maxPend, p.ev.length); } }
    let lp = 0; for (const p of this.listenerParams) lp += p.ev.length;
    return { reachable: this.reach?.size, byType, pendingEvents: pend, maxPerParam: maxPend, listenerEvents: lp, liveSources: this.live.size, tracked: this.all.size };
  }
}
