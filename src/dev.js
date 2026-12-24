// Panel del desarrollador: escondido, con código, y solo actúa sobre la práctica (el servidor de una
// sala en línea no acepta nada de esto). Se abre con F9 o tocando cinco veces la versión del menú;
// una vez desbloqueado queda un botón DEV en el equipo.
import * as T from 'three';
import { points, bases, solids, height, pointLabels, vehicles as garages, mapId, coast } from './map.js';
import { devFly, WEAPONS, weaponOf, ROLES, shellsOf, garageKind, clearVehicle } from './shared.js';
import { newVehicle } from './match.js';
import { SUPPLY } from './liberation/suministros.js';

const { sin, cos, max, hypot, round } = Math;
const SEAL = 'a447fd2beb559c4a6b7e0cdb27117b506985a29905c308e4cc5f9ac912d3160e';
// SHA-256 corto y propio: crypto.subtle no existe en páginas http de la red local.
export function sha(text) {
  const K = [], H = [];
  for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) prime = false;
    if (!prime) continue;
    if (H.length < 8) H.push(((n ** 0.5) * 2 ** 32) | 0);
    K.push((Math.cbrt(n) * 2 ** 32) | 0);
  }
  const b = [...new TextEncoder().encode(text)], bits = b.length * 8;
  b.push(128);
  while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(Math.floor(bits / 2 ** (8 * i)) & 255);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = [], h = H.slice();
    for (let i = 0; i < 64; i++) {
      w[i] = i < 16 ? (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3]
        : ((r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10)) + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 16]) | 0;
      const a = (h[7] + (r(h[4], 6) ^ r(h[4], 11) ^ r(h[4], 25)) + ((h[4] & h[5]) ^ (~h[4] & h[6])) + K[i] + w[i]) | 0,
        c = ((r(h[0], 2) ^ r(h[0], 13) ^ r(h[0], 22)) + ((h[0] & h[1]) ^ (h[0] & h[2]) ^ (h[1] & h[2]))) | 0;
      h.unshift((a + c) | 0);
      h[4] = (h[4] + a) | 0;
      h.pop();
    }
    for (let i = 0; i < 8; i++) H[i] = (H[i] + h[i]) | 0;
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
export const seal = (code) => {
  let h = 'cota17:' + code.trim().toUpperCase();
  for (let i = 0; i < 400; i++) h = sha(h);
  return h;
};
const read = (k) => { try { return localStorage.getItem('c17.' + k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem('c17.' + k) : localStorage.setItem('c17.' + k, v); } catch {} };
export const unlocked = () => read('dev') === SEAL;
// Hasta tener servidor propio, el juego en línea queda apagado para todos. El panel lo prende en este equipo.
export const online = () => unlocked() && read('online') === '1';

// Errores del juego: los últimos 20, para el informe.
const faults = [];
const fault = (s) => { faults.push(new Date().toTimeString().slice(0, 8) + ' ' + String(s).slice(0, 400)); if (faults.length > 20) faults.shift(); };
window.addEventListener('error', (e) => fault((e.message || 'error') + ' @ ' + (e.lineno || 0) + ':' + (e.colno || 0)));
window.addEventListener('unhandledrejection', (e) => fault('promesa: ' + (e.reason?.message || e.reason)));

const on = { god: false, ammo: false, fly: false, freeze: false, boxes: false, stats: false, hud: false };
const TYPES = [['jeep', '4×4'], ['truck', 'CAMIONETA'], ['quad', 'CUATRI'], ['ifv', 'BLINDADO'], ['tank', 'TANQUE'], ['cargo', 'CARGA']];

// ---------- Lo que hace cada botón, sobre la partida local ----------
export const acts = {
  // Antes de cada paso: lo que está encendido se vuelve a aplicar.
  step({ m, c }) {
    const p = c.p;
    c.god = on.god;
    if (on.god && p.hp > 0) (p.hp = 100), (p.wound = c.gash = 0), (p.ko = p.stun = 0);
    if (on.ammo && p.hp > 0) {
      const w = weaponOf(p.gun, p.kit), v = m.vehicles[p.vehicle];
      if (!(p.reload > 0)) p.ammo = w.mag;
      p.reserve = w.reserve;
      p.grenades = ROLES[c.role].grenades;
      if (v) { v.heat = 0; v.hot = false; if (v.top) v.top.heat = 0, (v.top.hot = false); if (v.shells) v.shells = shellsOf(v).kinds.map((k) => k.stock); }
    }
    devFly.id = on.fly && p.hp > 0 && p.vehicle < 0 ? p.id : -1;
    if (m.bots) m.bots.frozen = on.freeze;
  },
  go({ m, c }, x, z) {
    const p = c.p;
    if (p.hp <= 0) m.spawn(c);
    if (p.vehicle >= 0) m.unseat(p);
    let a = 0, r = 0;
    // El primer lugar libre alrededor del destino.
    for (; r < 14; a += 2.4, r += 0.35) {
      const X = x + r * cos(a), Z = z + r * sin(a);
      if (!solids.some((s) => !s.fallen && Math.abs(s.x - X) < s.w / 2 + 0.6 && Math.abs(s.z - Z) < s.d / 2 + 0.6)) { x = X; z = Z; break; }
    }
    Object.assign(p, { x, z, y: height(x, z), vx: 0, vy: 0, vz: 0, fell: 0 });
  },
  bring({ m, c }, type) {
    const p = c.p,
      mine = garages.map((g, id) => ({ ...g, id })).filter((g) => garageKind(g) === type),
      pick = mine.filter((g) => m.vehicles[g.id].seats.every((s) => s === null)).sort((a, b) => (b.team === p.team) - (a.team === p.team))[0];
    if (!pick) return mine.length ? 'TODOS OCUPADOS' : 'NO HAY EN ESTE MAPA';
    const v = newVehicle(garages[pick.id], pick.id);
    v.team = p.team;
    for (let r = 5; r < 16; r += 1.5) for (let i = 0; i < 12; i++) {
      const a = p.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5, x = p.x - sin(a) * r, z = p.z - cos(a) * r;
      Object.assign(v, { x, z });
      if (!clearVehicle(v, x, z, p.yaw + 1.57, m.vehicles)) continue;
      Object.assign(v, { y: height(x, z), yaw: p.yaw + 1.57 });
      m.vehicles[pick.id] = v;
      m.parked[pick.id] = -600;
      return 'LISTO';
    }
    return 'SIN LUGAR ACÁ';
  },
  fix({ m, c }) {
    const v = m.vehicles[c.p.vehicle] || m.vehicles.filter((q) => q.hp > 0).sort((a, b) => hypot(a.x - c.p.x, a.z - c.p.z) - hypot(b.x - c.p.x, b.z - c.p.z))[0];
    if (!v) return;
    const { x, y, z, yaw, seats, team, load } = v;
    m.vehicles[v.id] = Object.assign(newVehicle(garages[v.id], v.id), { x, y, z, yaw, seats, team, load });
  },
  heal({ m, c }) { if (c.p.hp <= 0) return; m.heal(c); c.p.hp = 100; c.p.ko = c.p.stun = 0; },
  down({ m, c }) { if (c.p.hp > 0) (c.god = on.god = false), m.kill(c, { id: c.p.id, team: 1 - c.p.team, kills: 0 }, -2); },
  ko({ m, c }) { if (c.p.hp > 0 && c.p.vehicle < 0) { const l = m.luck; m.luck = () => 0; c.koNext = 0; m.knock(c, 100, 100, c.p); m.luck = l; } },
  wipe({ m, c }) { for (const o of [...m.clients.values()]) if (o.p.team !== c.p.team && o.p.hp > 0) m.kill(o, c.p, 1); },
  points({ m }, team, n) { m.scores[team] += n; },
  time({ m }, s) { m.left = max(1, m.left + s); },
  end({ m }) { m.left = 0.05; if (m.scores[0] === m.scores[1]) m.scores[0]++; },
  own({ m }, i, team) { for (const [k, q] of m.points.entries()) if (i < 0 || k === i) Object.assign(q, { owner: team, progress: team < 0 ? 0 : team ? 1 : -1 }); },
  stock({ m }) { if (!m.port) return; m.port = [SUPPLY.port, SUPPLY.port]; for (const q of m.points) q.supply = SUPPLY.sector; },
};
// Una partida tocada desde acá deja de sumar experiencia: ni al rango ni a las estadísticas.
for (const [k, f] of Object.entries(acts))
  acts[k] = (g, ...a) => {
    if (k !== 'step' || on.god || on.ammo || on.fly || on.freeze) g.m.libro?.anular();
    return f(g, ...a);
  };

// ---------- Pantalla ----------
const css = `
#dev{position:fixed;inset:0 0 0 auto;width:min(25rem,92vw);z-index:70;display:flex;flex-direction:column;color:#dfe8e2;background:linear-gradient(200deg,#0b1211f2,#0b1211e0);
 border-left:2px solid #7dffb0;box-shadow:-1.5rem 0 3rem #0008;font:600 .92rem Narrow,Barlow,sans-serif;letter-spacing:.05em;animation:devIn .28s cubic-bezier(.2,1,.3,1);touch-action:pan-y;user-select:none}
#dev[hidden],#devBtn[hidden],#devStats[hidden]{display:none}
@keyframes devIn{from{transform:translateX(100%)}}
#dev header{display:flex;align-items:center;gap:.6rem;padding:.7rem .9rem .5rem;font:800 1.15rem Narrow;letter-spacing:.16em}
#dev header i{flex:none;width:.55rem;height:.55rem;background:#7dffb0;border-radius:50%;box-shadow:0 0 .8rem #7dffb0;animation:devPulse 1.6s infinite alternate}
@keyframes devPulse{to{opacity:.35}}
#dev header small{font:600 .72rem Narrow;color:#8fa79a;letter-spacing:.1em}
#dev header button{margin-left:auto;font-size:1.2rem;padding:.3rem .8rem}
#dev .scroll{overflow-y:auto;padding:.1rem .9rem 1.4rem;overscroll-behavior:contain}
#dev h4{display:flex;align-items:center;gap:.6rem;margin:1rem 0 .45rem;font:700 .74rem Narrow;letter-spacing:.24em;color:#7dffb0}
#dev h4:after{content:'';flex:1;height:1px;background:linear-gradient(90deg,#7dffb055,transparent)}
#dev .g{display:grid;grid-template-columns:repeat(3,1fr);gap:.35rem}
#dev .g.two{grid-template-columns:repeat(2,1fr)}
#dev button{min-height:2.5rem;padding:.3rem .4rem;border:1px solid #ffffff1f;border-radius:.2rem;background:#16201dcc;color:inherit;font:700 .86rem/1.1 Narrow;letter-spacing:.06em;cursor:pointer;transition:background .15s,border-color .15s,transform .1s}
#dev button:hover{background:#21312b;border-color:#7dffb066}
#dev button:active{transform:scale(.96)}
#dev button.on{color:#07140d;background:#7dffb0;border-color:#7dffb0;box-shadow:0 0 1rem #7dffb040}
#dev button.bad{border-color:#ff8a6a66}#dev button.bad:hover{background:#3a1c14}
#dev button:disabled{opacity:.35;pointer-events:none}
#dev .note{min-height:1.2rem;padding:.35rem .9rem;color:#ffd98a;font:700 .8rem Narrow;letter-spacing:.1em;border-top:1px solid #ffffff14}
#dev form{display:grid;gap:.6rem;padding:.4rem .9rem 1.2rem}
#dev input{padding:.7rem;background:#050908;border:1px solid #7dffb055;color:#7dffb0;font:700 1.3rem ui-monospace,monospace;letter-spacing:.3em;text-transform:uppercase;user-select:text}
#dev form.no input{border-color:#ff7a5c;animation:devNo .3s}@keyframes devNo{25%{transform:translateX(-.4rem)}75%{transform:translateX(.4rem)}}
#dev pre{margin:0;padding:.5rem .6rem;white-space:pre-wrap;user-select:text;background:#050908aa;color:#a9c9b8;font:500 .72rem/1.45 ui-monospace,monospace;letter-spacing:0;max-height:11rem;overflow:auto}
#devBtn{position:fixed;z-index:45;right:.5rem;top:34%;padding:.5rem .35rem;writing-mode:vertical-rl;border:1px solid #7dffb077;border-right:3px solid #7dffb0;background:#0b1211b0;color:#7dffb0;font:800 .74rem Narrow;letter-spacing:.2em;cursor:pointer}
#devStats{position:fixed;z-index:44;left:.5rem;bottom:.3rem;max-width:33vw;padding:.2rem .7rem;background:#050908c0;color:#a9f5c8;font:600 .7rem ui-monospace,monospace;line-height:1.5;pointer-events:none}
body.devClean #game>:not(#touch){opacity:0!important}
body.devClean #touch{opacity:.12!important}`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function devPanel(ctx) {
  document.head.append(el('style', { textContent: css }));
  const root = el('aside', { id: 'dev', hidden: true }),
    chip = el('button', { id: 'devBtn', type: 'button', textContent: 'DEV', hidden: !unlocked() }),
    stats = el('div', { id: 'devStats', hidden: true }),
    note = el('div', { className: 'note' });
  document.body.append(root, chip, stats);
  for (const e of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'wheel']) root.addEventListener(e, (v) => v.stopPropagation(), { passive: true });
  root.addEventListener('keydown', (e) => { if (e.code !== 'F9' && e.code !== 'Escape') e.stopPropagation(); });
  let undo = 0;
  const say = (s) => { note.textContent = s || ''; clearTimeout(undo); undo = setTimeout(() => (note.textContent = ''), 2600); };
  const game = () => ctx.game();
  // El efecto se ve en el siguiente paso de la partida.
  const run = (fn, text) => () => { const g = game(); if (!g) return say('SOLO EN PRÁCTICA'); const r = fn(g); say(typeof r === 'string' ? r : text || 'LISTO'); };
  const button = (label, onclick, cls = '') => el('button', { type: 'button', textContent: label, onclick, className: cls });
  const toggle = (label, key, after) => {
    const b = button(label, () => { on[key] = !on[key]; b.classList.toggle('on', on[key]); after?.(on[key]); say(label + (on[key] ? ': SÍ' : ': NO')); }, on[key] ? 'on' : '');
    return b;
  };
  const group = (title, cls, ...kids) => [el('h4', { textContent: title }), el('div', { className: 'g ' + cls }, ...kids)];
  const head = () => el('header', {}, el('i'), 'DESARROLLADOR', button('✕', close));

  function ask() {
    const input = el('input', { maxLength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'CÓDIGO' }),
      form = el('form', {}, input, button('DESBLOQUEAR', () => form.requestSubmit()));
    form.onsubmit = (e) => {
      e.preventDefault();
      if (seal(input.value) !== SEAL) { form.classList.remove('no'); void form.offsetWidth; form.classList.add('no'); input.value = ''; return; }
      write('dev', SEAL);
      chip.hidden = false;
      build();
    };
    root.replaceChildren(head(), form);
    setTimeout(() => input.focus(), 50);
  }
  function build() {
    const g = game(), labels = pointLabels || [];
    const log = el('pre', { textContent: faults.join('\n') || 'Sin errores registrados.' });
    const sector = (i) => labels[i] || 'SECTOR ' + (i + 1);
    const near = (q) => points.map((o, i) => [hypot(o.x - q.x, o.z - q.z), i]).sort((a, b) => a[0] - b[0])[0][1];
    const scroll = el('div', { className: 'scroll' });
    if (g) scroll.append(
      ...group('JUGADOR', '', toggle('INVULNERABLE', 'god'), toggle('BALAS INFINITAS', 'ammo'), toggle('VOLAR', 'fly', (v) => v && say('APUNTÁ Y AVANZÁ · CORRER = RÁPIDO')),
        button('CURARME', run(acts.heal)), button('CAER HERIDO', run(acts.down)), button('NOQUEARME', run(acts.ko))),
      ...group('TRAER VEHÍCULO', '', ...TYPES.filter(([k]) => garages.some((q) => garageKind({ ...q, id: garages.indexOf(q) }) === k)).map(([k, l]) => button(l, run((o) => acts.bring(o, k)))), button('REPARAR', run(acts.fix))),
      ...group('BOTS Y PARTIDA', '', toggle('CONGELAR BOTS', 'freeze'), button('BAJAR RIVALES', run(acts.wipe), 'bad'), button('+5 MINUTOS', run((o) => acts.time(o, 300))),
        button('+100 AZUL', run((o) => acts.points(o, 0, 100))), button('+100 ÁMBAR', run((o) => acts.points(o, 1, 100))), button('TERMINAR', run(acts.end), 'bad')),
      ...group('SECTORES', '', button('ESTE: AZUL', run((o) => acts.own(o, near(o.c.p), 0))), button('ESTE: ÁMBAR', run((o) => acts.own(o, near(o.c.p), 1))), button('ESTE: NEUTRAL', run((o) => acts.own(o, near(o.c.p), -1))),
        button('TODOS AZUL', run((o) => acts.own(o, -1, 0))), button('TODOS ÁMBAR', run((o) => acts.own(o, -1, 1))), ...(coast ? [button('SUMINISTROS A TOPE', run(acts.stock))] : [])),
      ...group('IR A', '', button('BASE AZUL', run((o) => acts.go(o, bases[0].x, bases[0].z))), button('BASE ÁMBAR', run((o) => acts.go(o, bases[1].x, bases[1].z))), ...points.map((q, i) => button(sector(i).toUpperCase(), run((o) => acts.go(o, q.x, q.z))))),
    );
    else scroll.append(el('p', { textContent: 'Entrá en una práctica para usar las herramientas de partida.' }));
    // Solo para mirar cómo queda todo con otro rango: no cambia ni guarda nada.
    if (ctx.progreso) {
      const ver = (n, q) => () => (ctx.progreso.probar(n, q), say(n || q ? 'VIENDO ' + (n ? 'RANGO ' + n : '') + (q ? ' · GRADO ' + q : '') : 'TU RANGO DE VERDAD'));
      scroll.append(...group('VER CON OTRO RANGO (NO SE GUARDA)', '', ...[[1, 1], [6, 3], [13, 6], [22, 9], [31, 11], [40, 12]].map(([n, q]) => button(String(n), ver(n, q))), button('EL MÍO', ver(0, 0))));
    }
    const net = button(online() ? 'ONLINE: PRENDIDO' : 'ONLINE: APAGADO', () => { write('online', online() ? null : '1'); location.reload(); }, online() ? 'on' : '');
    net.disabled = !!g;
    scroll.append(
      ...group('PANTALLA', '', toggle('RENDIMIENTO', 'stats', (v) => (stats.hidden = !v)), toggle('COLISIONES', 'boxes', (v) => v || clearBoxes()), toggle('SIN INTERFAZ', 'hud', (v) => document.body.classList.toggle('devClean', v))),
      ...group('EN ESTE EQUIPO', 'two', net, button('BLOQUEAR PANEL', () => { write('dev', null); write('online', null); chip.hidden = true; for (const k in on) on[k] = false; stats.hidden = true; clearBoxes(); document.body.classList.remove('devClean'); close(); })),
      ...group('ERRORES', 'two', button('COPIAR INFORME', copy), button('BORRAR', () => { faults.length = 0; log.textContent = 'Sin errores registrados.'; })), log,
    );
    root.replaceChildren(head(), scroll, note);
  }
  async function copy() {
    const text = report();
    try { await navigator.clipboard.writeText(text); say('INFORME COPIADO'); }
    catch {
      const t = el('textarea', { value: text }); document.body.append(t); t.select();
      say(document.execCommand('copy') ? 'INFORME COPIADO' : 'NO SE PUDO COPIAR'); t.remove();
    }
  }
  function report() {
    const g = game(), p = g?.c.p, i = ctx.renderer.info, gl = ctx.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ['COTA 17 · informe', 'mapa ' + mapId, 'equipo ' + navigator.userAgent, 'gpu ' + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?'), 'pantalla ' + innerWidth + '×' + innerHeight + ' @' + devicePixelRatio,
      line(), `geometrías ${i.memory.geometries} texturas ${i.memory.textures}`, p ? `jugador ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} arma ${WEAPONS[p.gun]?.name} vehículo ${p.vehicle}/${p.seat}` : 'en el menú', 'errores:', ...(faults.length ? faults : ['ninguno'])].join('\n');
  }
  // ---------- Medidas y cajas de choque ----------
  const spans = [];
  let last = 0, shown = 0, lines = null, boxAt = 0, sum = { fps: 0, low: 0, calls: 0, tris: 0 };
  const line = () => `${sum.fps} fps · mínimo ${sum.low} · ${sum.calls} dibujos · ${(sum.tris / 1e6).toFixed(2)} M triángulos · paso ${(ctx.cost?.() ?? 0).toFixed(1)} ms${performance.memory ? ' · ' + round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : ''}`;
  function clearBoxes() { if (lines) lines.removeFromParent(), lines.geometry.dispose(), lines.material.dispose(), (lines = null); }
  function drawBoxes(p) {
    clearBoxes();
    const v = [];
    for (const s of solids) {
      if (s.fallen || Math.abs(s.x - p.x) > 28 + s.w / 2 || Math.abs(s.z - p.z) > 28 + s.d / 2) continue;
      const X = [s.x - s.w / 2, s.x + s.w / 2], Y = [s.y, s.y + s.h], Z = [s.z - s.d / 2, s.z + s.d / 2];
      for (const a of [0, 1]) for (const b of [0, 1]) v.push(X[0], Y[a], Z[b], X[1], Y[a], Z[b], X[a], Y[0], Z[b], X[a], Y[1], Z[b], X[a], Y[b], Z[0], X[a], Y[b], Z[1]);
    }
    const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(v, 3));
    lines = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.75 }));
    lines.frustumCulled = false;
    ctx.scene.add(lines);
  }
  function open() {
    ctx.rest?.();
    document.exitPointerLock?.();
    document.body.classList.add('devOpen');
    unlocked() ? build() : ask();
    root.hidden = false;
  }
  function close() { root.hidden = true; document.body.classList.remove('devOpen'); }
  const flip = () => (root.hidden ? open() : close());
  chip.onclick = flip;
  let taps = 0, tapAt = 0;
  document.getElementById('version').onclick = () => { taps = performance.now() - tapAt < 700 ? taps + 1 : 1; tapAt = performance.now(); if (taps >= 5) (taps = 0), open(); };
  document.addEventListener('keydown', (e) => {
    if (e.code === 'F9') e.preventDefault(), e.repeat || flip();
    else if (e.code === 'Escape' && !root.hidden) e.stopImmediatePropagation(), close();
  }, true);
  return {
    frame(now) {
      const g = game(), info = ctx.renderer.info;
      // Con las medidas a la vista se suman todas las pasadas del cuadro.
      const drawn = { ...info.render };
      if (!(info.autoReset = !on.stats)) info.reset();
      if (!g) devFly.id = -1;
      if (!unlocked() || (!on.stats && !on.boxes && root.hidden)) return void (last = now);
      spans.push(now - last);
      last = now;
      if (spans.length > 120) spans.shift();
      if (now - shown > 500) {
        shown = now;
        const s = [...spans].sort((a, b) => b - a), i = drawn;
        sum = { fps: round(1000 / (spans.reduce((a, b) => a + b, 0) / spans.length)), low: round(1000 / s[(s.length * 0.02) | 0]), calls: i.calls, tris: i.triangles };
        if (on.stats) stats.textContent = line() + (g ? ` · ${g.c.p.x.toFixed(0)}, ${g.c.p.y.toFixed(1)}, ${g.c.p.z.toFixed(0)}` : '');
      }
      if (on.boxes && g && now - boxAt > 1200) (boxAt = now), drawBoxes(g.c.p);
    },
    leave() { clearBoxes(); if (!root.hidden) close(); },
  };
}
