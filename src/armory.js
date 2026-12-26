// Armería: el arma en grande sobre la carta del valle. Se toca la pieza (o su cartel), la cámara se
// acerca y ahí mismo aparecen las opciones. Tiene su propio renderer: se abre desde el menú o la pausa.
//
// deps: { get, set (kit), getLoadout, setLoadout, note, click, pause } y, opcional, un gancho para
// modos con progreso:
//   offer({ type: 'part', gun, zone, option }) o offer({ type: 'gun', gun, slot })
//     -> null | { locked: 'motivo que se muestra', cost: 120, pide: 'Rango 12', k: 0.4, falta: 1200 }
// Lo que vuelve con locked se ve con candado y no se puede elegir; cost se muestra como etiqueta. k y falta
// dibujan la barra de lo que falta; pide avisa el rango sin bloquear (práctica). stamp() cambia cuando hay que
// volver a preguntar.
import * as T from 'three';
import { rifle } from './rifle.js';
import { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER, LIGHT, fitKit } from './kit.js';
import { KIT, LAUNCHER, WEAPONS, gunKit, isShort, familyOf, ROLES, SHOTGUN, REVOLVER, LMG } from './shared.js';
import { equip, IRONS } from './variants.js';
import { applyEnv } from './parts.js';
import { height, bounds } from './map.js';
import { ZONES, STATS, GUN_INFO, zoneOf, chosen, withOption, blocked, closedZone, fixedPart, read, changes, rackFor, mountedNames } from './armory-data.js';

const nodeFor = (bits) =>
  bits & 28 || bits & (KIT.RV * 3) ? 'kit-scope' : bits & SUPP ? 'kit-supp' : bits & (LASER | LIGHT) ? 'kit-laser' : bits & COMP ? 'kit-comp' : bits & GRIP ? 'kit-grip' : bits & BIPOD ? 'kit-bipod' : undefined;
// Desde dónde entra cada accesorio al encastrar.
const ENTRY = { 'kit-supp': [0, 0, -0.14], 'kit-laser': [0.09, 0, 0], 'kit-comp': [0, 0, -0.12], 'kit-grip': [0, -0.09, 0], 'kit-bipod': [0, -0.09, 0], 'kit-scope': [0, 0.09, 0], sight: [0, 0.08, 0], mag: [0, -0.15, 0.02] };
const ease = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; // sale y se pasa un poquito
// Cómo se mira cada zona. yaw: giro (negativo trae la boca hacia la cámara); pitch: altura de la
// cámara; span: metros de arma que entran a lo ancho.
const VIEW = {
  mira: { yaw: 0.42, pitch: 0.2, span: 0.4 },
  miratubo: { yaw: 0.62, pitch: 0.24, span: 0.42 },
  boca: { yaw: -0.62, pitch: 0.08, span: 0.44 },
  cargador: { yaw: -0.2, pitch: -0.05, span: 0.42 },
  municion: { yaw: 0.16, pitch: 0.12, span: 0.28 },
  inferior: { yaw: -0.4, pitch: -0.22, span: 0.42 },
  lateral: { yaw: -0.5, pitch: 0.16, span: 0.34 },
};
const HOME = { yaw: -0.2, pitch: 0.07 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  if (tag === 'button') e.type = 'button';
  if (cls) e.className = cls;
  e.innerHTML = html;
  return e;
};

// ---------- Cartuchos ----------
// Para la zona de munición: tres balas que flotan al lado de la recámara; con trazadora, una brilla.
const ROUNDS = {
  // perfil [radio, largo] desde el culote; tip: dónde empieza la punta.
  largo: { r: 0.0056, case: [[0, 0], [0.92, 0], [0.92, 0.03], [0.76, 0.045], [0.76, 0.07], [1, 0.1], [0.97, 0.68], [0.62, 0.78], [0.62, 0.99]], tip: [[0.58, 0.96], [0.58, 1.08], [0.5, 1.2], [0.3, 1.34], [0.07, 1.42], [0, 1.43]], len: 0.045 },
  corto: { r: 0.0058, case: [[0, 0], [0.96, 0], [0.96, 0.06], [0.82, 0.09], [0.82, 0.14], [1, 0.19], [0.97, 1]], tip: [[0.9, 0.96], [0.9, 1.08], [0.78, 1.28], [0.5, 1.45], [0.18, 1.52], [0, 1.53]], len: 0.021 },
  escopeta: { r: 0.0112, case: [[0, 0], [1.08, 0], [1.08, 0.04], [1, 0.05], [1, 0.24]], tip: [[0.98, 0.23], [0.98, 0.95], [0.86, 1], [0.3, 0.985], [0, 0.985]], len: 0.066, body: 0x8f2f22 },
};
const metalMat = (color, more = {}) => new T.MeshStandardMaterial({ color, metalness: 0.88, roughness: 0.3, ...more });
let roundMats = null;
function round(kind, traced) {
  roundMats ??= {
    brass: metalMat(0xc79a4a),
    copper: metalMat(0xa9623c),
    shell: metalMat(0x8f2f22, { metalness: 0.05, roughness: 0.5 }),
    hot: new T.MeshStandardMaterial({ color: 0xff7a3c, emissive: 0xff4a1c, emissiveIntensity: 1.7, roughness: 0.5 }),
  };
  const p = ROUNDS[kind],
    root = new T.Group(),
    lathe = (pts, mat) => {
      const m = new T.Mesh(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r * p.r, y * p.len)), 28), mat);
      m.rotation.x = -Math.PI / 2; // la punta, hacia la boca del arma
      root.add(m);
    };
  lathe(p.case, roundMats.brass);
  lathe(p.tip, p.body ? roundMats.shell : traced ? roundMats.hot : roundMats.copper);
  return root;
}
const roundKind = (g) => (g === SHOTGUN ? 'escopeta' : isShort(g) || familyOf(g) === 2 ? 'corto' : 'largo');
function roundTrio(g, traced) {
  const root = new T.Group(),
    kind = roundKind(g),
    p = ROUNDS[kind];
  for (let i = 0; i < 3; i++) {
    const r = round(kind, traced && i === 0);
    r.position.set(0, (1 - i) * p.r * 2.9, p.len * (0.75 + (i - 1) * 0.22));
    root.add(r);
  }
  return root;
}

export function buildArmory(panel, deps) {
  const $ = (q) => panel.querySelector(q),
    canvas = $('#armoryView'),
    chart = $('#armoryMap'),
    lines = $('.amLines'),
    hotsBox = $('.amHots'),
    top = $('.amTop'),
    title = $('.amName b'),
    sub = $('.amName span'),
    statsBox = $('.amStats'),
    side = $('.amPanel'),
    sideTitle = $('.amHead h3'),
    sideText = $('.amHead p'),
    list = $('.amList'),
    foot = $('.amFoot'),
    tabs = $('.amZones'),
    rack = $('.amRack'),
    guns = $('.amGuns'),
    hint = $('.amHint'),
    note = $('#armoryNote'),
    chips = document.getElementById('kitChips');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer = null,
    scene,
    cam,
    pivot,
    gun,
    proto, // otra arma igual, para sacar miniaturas sin tocar la del banco
    studio,
    lens,
    rounds = null,
    open = false,
    last = 0,
    clock = 0,
    W = 1,
    H = 1,
    zone = null, // zona abierta
    view = deps.getLoadout().primary, // arma que se muestra
    was = null, // equipo anterior, para comparar
    peek = null, // opción señalada sin elegir todavía
    anims = [],
    enter = 1,
    anchors = {},
    cards = [];
  // Cámara: valores actuales y a dónde van.
  const now3 = { yaw: -0.9, pitch: 0.1, dist: 3, x: 0, y: 0, z: 0, ox: 0, oy: 0 },
    aim = { yaw: HOME.yaw, pitch: HOME.pitch, zoom: 1 },
    pointers = new Map();
  let pinch = 0,
    travel = 0,
    hover = null;

  const offer = (o) => deps.offer?.(o) || null;
  const badge = (o) => (o ? (o.locked ? '<span class="amLock"' + (o.falta ? ' title="Faltan ' + o.falta.toLocaleString('es-AR') + ' de experiencia"' : '') + '><svg><use href="#lockIcon"/></svg><span>' + o.locked + (o.falta ? '<small>faltan ' + o.falta.toLocaleString('es-AR') + '</small>' : '') + '</span>' + (o.k !== undefined ? '<i style="--k:' + o.k.toFixed(3) + '"></i>' : '') + '</span>' : o.pide ? '<span class="amPide">' + o.pide + '</span>' : '') + (o.cost ? '<span class="amCost">' + o.cost + '</span>' : '') : '');

  // ---------- Carteles sobre el arma y pestañas ----------
  // Las zonas que tiene el arma que se está mirando: el lanzacohetes solo cambia su mira.
  const suya = (z) => (view === LAUNCHER ? z.gun === LAUNCHER : !z.gun),
    zonas = () => ZONES.filter(suya);
  const hots = ZONES.map((z, i) => {
    const dot = el('button', 'amDot', '<i></i>'),
      tag = el('button', 'amTag', '<b>' + z.title + '</b><span></span>'),
      line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'),
      tab = el('button', 'amTab', '<b>' + z.title.split(' ').at(z.key === 'boca' ? 0 : -1) + '</b><span></span>');
    tab.firstChild.textContent = { lateral: 'Lateral', inferior: 'Inferior', miratubo: 'Mira' }[z.key] ?? tab.firstChild.textContent;
    dot.tabIndex = -1;
    dot.setAttribute('aria-hidden', 'true');
    tag.style.setProperty('--d', 0.25 + i * 0.05 + 's');
    dot.onclick = tag.onclick = tab.onclick = () => enterZone(z.key);
    for (const e of [dot, tag]) {
      e.onpointerenter = (ev) => ev.pointerType === 'mouse' && light(z.key);
      e.onpointerleave = () => light(null);
    }
    lines.appendChild(line);
    hotsBox.append(dot, tag);
    tabs.appendChild(tab);
    return { z, dot, tag, line, tab, x: 0, y: 0, tx: null, ty: 0, w: 0, h: 0 };
  });
  function light(key) {
    if (hover === key) return;
    hover = key;
    for (const h of hots) for (const e of [h.dot, h.tag, h.line]) e.classList.toggle('lit', h.z.key === key);
  }

  // ---------- Tablero ----------
  const cells = STATS.filter((s) => !s.side).map((stat) => {
    const c = el('div', 'amStat', '<span>' + stat.name + '</span><b></b><em></em><div class="amBar"><i></i><u></u></div>');
    statsBox.appendChild(c);
    return { stat, c, val: c.querySelector('b'), diff: c.querySelector('em') };
  });
  function paintStats() {
    const here = { gun: view, kit: deps.get() },
      a = peek ? here : was || here,
      b = peek || here,
      diff = new Map(changes(a, b).map((d) => [d.stat.key, d]));
    for (const { stat, c, val, diff: em } of cells) {
      const r = read(stat, b.gun, b.kit),
        d = diff.get(stat.key);
      if (val.textContent !== r.text) val.textContent = r.text;
      em.textContent = d ? d.diff : '';
      const state = d ? (d.sense > 0 ? ' up' : d.sense < 0 ? ' down' : '') : '';
      if (c.className !== 'amStat' + state) c.className = 'amStat' + state;
      c.style.setProperty('--v', r.bar);
      c.style.setProperty('--a', Math.min(r.bar, d ? d.from.bar : r.bar));
      c.style.setProperty('--b', Math.max(r.bar, d ? d.from.bar : r.bar));
      c.title = d ? stat.name + ': antes ' + d.from.text + ', ahora ' + r.text : '';
    }
  }

  // ---------- Tira de armas ----------
  let rackKey = '',
    guncells = [];
  function paintRack() {
    const l = deps.getLoadout(),
      role = l.role || 0;
    if (rackKey !== String(role)) {
      rackKey = String(role);
      guns.textContent = '';
      guncells = [];
      const sizes = rackFor(role).map((g) => g.guns.length);
      hint.parentNode.style.gridTemplateColumns = sizes.map((n) => 'minmax(0,' + n + 'fr)').join(' ');
      for (const group of rackFor(role)) {
        const box = el('div', 'amGroup');
        box.style.setProperty('--n', group.guns.length);
        box.setAttribute('role', 'radiogroup');
        box.setAttribute('aria-label', group.title);
        box.appendChild(el('h4', '', group.title + (group.slot === 'primary' ? '<small>' + ROLES[role].name.toLowerCase().replace(/^./, (c) => c.toUpperCase()) + '</small>' : '')));
        for (const id of group.guns) {
          const o = group.slot === 'tubo' ? null : offer({ type: 'gun', gun: id, slot: group.slot }),
            b = el('button', 'amGun', '<i></i><b>' + WEAPONS[id].name + '</b><span>' + GUN_INFO[id][2] + '</span>' + badge(o));
          b.setAttribute('role', 'radio');
          b.title = GUN_INFO[id][0] + ': ' + GUN_INFO[id][1];
          b.classList.toggle('locked', !!o?.locked);
          b.onclick = () => (o?.locked ? refuse(b) : pickGun(group.slot, id));
          box.appendChild(b);
          guncells.push({ b, id, slot: group.slot, locked: !!o?.locked });
          shot('gun' + id, (url) => b.firstChild.style.setProperty('--m', 'url(' + url + ')'), b.firstChild);
        }
        guns.appendChild(box);
      }
    }
    for (const g of guncells) {
      g.b.classList.toggle('on', g.slot === 'tubo' || l[g.slot] === g.id);
      g.b.classList.toggle('view', view === g.id);
      g.b.setAttribute('aria-checked', l[g.slot] === g.id);
    }
  }
  function refuse(node) {
    node.classList.remove('no');
    void node.offsetWidth;
    node.classList.add('no');
  }

  // ---------- Pintado general ----------
  let stampWas = '';
  function paint() {
    const kit = deps.get(),
      l = deps.getLoadout(),
      stamp = deps.stamp?.() ?? '';
    // Cambió lo que está habilitado: la tira y las opciones se arman de nuevo.
    if (stamp !== stampWas) (stampWas = stamp), (rackKey = shownList = '');
    if (view !== l.primary && view !== l.secondary && !(view === LAUNCHER && ROLES[l.role]?.launcher)) view = l.primary;
    for (const h of hots) for (const e of [h.dot, h.tag, h.line, h.tab]) e.style.display = suya(h.z) ? '' : 'none';
    if (chips) {
      const names = mountedNames(kit).map((n) => n.toUpperCase());
      chips.textContent = [WEAPONS[l.primary].name, WEAPONS[l.secondary].name, names.length ? (names.length > 3 ? names.length + ' ACCESORIOS' : names.join(' · ')) : 'SIN ACCESORIOS'].join('  ·  ');
    }
    if (!open) return;
    title.textContent = WEAPONS[view].name;
    sub.textContent = GUN_INFO[view][0];
    note.textContent = deps.note();
    const mine = gunKit(view, kit);
    for (const h of hots) {
      const shut = closedZone(view, h.z),
        i = chosen(h.z, mine),
        text = shut ? fixedPart(view, h.z) : h.z.options[i].name;
      for (const e of [h.tag, h.tab]) {
        e.lastChild.textContent = text;
        e.classList.toggle('shut', !!shut);
        e.classList.toggle('has', !!i);
      }
      h.dot.classList.toggle('shut', !!shut);
      h.dot.classList.toggle('has', !!i);
      h.line.classList.toggle('shut', !!shut);
      h.tab.classList.toggle('on', zone === h.z.key);
      h.w = 0; // el texto cambió: se vuelve a medir
    }
    paintRack();
    paintStats();
    if (zone) paintZone();
  }

  // ---------- Panel de una zona ----------
  let shownList = '';
  function paintZone() {
    const z = zoneOf(zone),
      kit = deps.get(),
      mine = gunKit(view, kit),
      at = chosen(z, mine),
      shut = closedZone(view, z),
      l = deps.getLoadout();
    const key = zone + view;
    if (shownList !== key) {
      shownList = key;
      list.textContent = '';
      cards = z.options.map((o, i) => {
        const deal = offer({ type: 'part', gun: view, zone: z.key, option: o.key }),
          why = blocked(view, z, i),
          b = el('button', 'amCard', '<i class="amThumb"></i><div><b>' + o.name + '</b><span class="amDesc">' + (shut ? (why ? 'No va en ' + WEAPONS[view].name + '.' : 'Es la que trae de fábrica.') : why || o.text) + '</span><p></p></div>' + badge(deal));
        b.setAttribute('role', 'radio');
        b.style.setProperty('--d', 0.1 + i * 0.045 + 's');
        b.classList.toggle('shut', !!why);
        b.classList.toggle('locked', !!deal?.locked);
        if (why || deal?.locked) b.setAttribute('aria-disabled', 'true');
        b.onclick = () => (why || deal?.locked ? refuse(b) : pickPart(z, i));
        const look = (on) => {
          const next = on && !why && chosen(z, gunKit(view, deps.get())) !== i ? { gun: view, kit: withOption(z, deps.get(), i) } : null;
          if (!next && !peek) return;
          peek = next;
          paintStats();
        };
        b.onpointerenter = (e) => e.pointerType === 'mouse' && look(true);
        b.onpointerleave = (e) => e.pointerType === 'mouse' && look(false);
        b.onfocus = () => b.matches(':focus-visible') && look(true);
        b.onblur = () => look(false);
        list.appendChild(b);
        shot(['part', view, z.key, i].join('.'), (url) => (b.firstChild.style.setProperty('--shot', 'url(' + url + ')')), b.firstChild);
        return { b, i, why, deltas: b.querySelector('p') };
      });
      list.style.setProperty('--n', z.options.length);
      list.scrollTop = 0;
    }
    sideTitle.textContent = z.title;
    sideText.textContent = shut || WEAPONS[view].name;
    side.classList.toggle('closed', !!shut);
    for (const c of cards) {
      const on = c.i === at;
      c.b.classList.toggle('on', on);
      c.b.setAttribute('aria-checked', on);
      // Cuánto cambia cada dato respecto de lo que está puesto.
      const list = on || c.why ? [] : changes({ gun: view, kit }, { gun: view, kit: withOption(z, kit, c.i) });
      c.deltas.innerHTML = on ? '<em class="is">Puesto</em>' : list.map((d) => '<em class="' + (d.sense > 0 ? 'up' : d.sense < 0 ? 'down' : '') + '">' + d.stat.name + ' <b>' + (d.stat.good ? d.diff : d.to.text) + '</b></em>').join('') || (c.why ? '' : '<em>Mismos datos</em>');
    }
    // Los accesorios son compartidos: se avisa si la otra arma también lo lleva o no.
    const other = view === l.primary ? l.secondary : l.primary;
    foot.textContent = '';
    if (shut && !closedZone(other, z)) {
      const b = el('button', 'amJump', 'Cambiarla en ' + WEAPONS[other].name);
      b.onclick = () => show(other);
      foot.appendChild(b);
    } else if (!shut) foot.textContent = closedZone(other, z) ? 'Solo va en ' + WEAPONS[view].name + '.' : 'Vale también para ' + WEAPONS[other].name + '.';
  }

  // ---------- Elegir ----------
  function show(id) {
    if (view === id) return;
    view = id;
    if (zone && !suya(zoneOf(zone))) leaveZone();
    was = peek = null;
    anims = [];
    enter = calm ? 1 : 0;
    syncGun();
    frameView(false);
    paint();
  }
  function pickGun(slot, id) {
    const l = deps.getLoadout();
    if (slot === 'tubo' || l[slot] === id) return show(id);
    const before = { gun: l[slot], kit: deps.get() };
    deps.setLoadout({ ...l, [slot]: id });
    deps.click(true);
    show(id);
    was = before;
    paint();
  }
  function pickPart(z, i) {
    const before = deps.get();
    if (chosen(z, gunKit(view, before)) === i) return;
    const kit = withOption(z, before, i);
    peek = null;
    was = { gun: view, kit: before };
    deps.set(kit);
    deps.click(!!i);
    swap(before, kit, z);
    paint();
  }
  function enterZone(key) {
    if (zone === key) return;
    zone = key;
    was = peek = null;
    light(null);
    panel.classList.add('zoomed');
    showRounds();
    frameView();
    paint();
  }
  function leaveZone() {
    if (!zone) return close();
    const h = hots.find((o) => o.z.key === zone);
    zone = null;
    shownList = '';
    was = peek = null;
    panel.classList.remove('zoomed');
    showRounds();
    frameView();
    paint();
    if (document.activeElement && panel.contains(document.activeElement)) h.tag.focus({ preventScroll: true });
  }
  // Acomoda la cámara para lo que se está mirando.
  function frameView(turn = true) {
    aim.zoom = 1;
    if (!turn && !zone) return;
    const v = zone ? VIEW[zone] : HOME;
    aim.yaw = v.yaw;
    aim.pitch = v.pitch;
    now3.yaw = ((((now3.yaw - v.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI + v.yaw;
  }

  // ---------- Banco 3D ----------
  function lights(s) {
    applyEnv(s, renderer, true);
    const key = new T.DirectionalLight(0xffe9c8, 3.6),
      rim = new T.DirectionalLight(0x9bd7ff, 3.1),
      under = new T.DirectionalLight(0xefb85c, 1.1);
    key.position.set(2, 3, 2.5);
    rim.position.set(-2.5, 1.2, -2);
    under.position.set(0.4, -2, 1);
    s.add(new T.HemisphereLight(0xf6f0e0, 0x52493b, 2.1), key, rim, under);
  }
  function build() {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.42;
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(26, 1, 0.05, 30);
    pivot = new T.Group();
    gun = rifle(true);
    pivot.add(gun);
    scene.add(pivot);
    lights(scene);
    studio = new T.Scene();
    lights(studio);
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
    proto = rifle(true);
    canvas.addEventListener('pointerdown', (e) => {
      if (!pointers.size) travel = 0;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pinch = 0;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) {
        if (e.pointerType === 'mouse' && !zone) look = e;
        return;
      }
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      travel += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 1) {
        if (travel < 7) return;
        aim.yaw += (dx / W) * 5;
        aim.pitch = clamp(aim.pitch + (dy / H) * 1.8, -1, 1.1);
      } else {
        const [a, b] = [...pointers.values()],
          d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) aim.zoom = clamp((aim.zoom * d) / pinch, 0.7, 2.6);
        pinch = d;
        travel += 9;
      }
    });
    const up = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      pinch = 0;
      if (e.type === 'pointerup' && !pointers.size && travel < 7) tap(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => ((look = null), light(null)));
    canvas.addEventListener('wheel', (e) => (aim.zoom = clamp(aim.zoom * Math.exp(-e.deltaY * 0.0012), 0.7, 2.6)), { passive: true });
  }
  // Rayo contra el modelo: qué zona se tocó. Primero por la pieza; si es el cuerpo del arma, por cercanía.
  let look = null;
  const ray = new T.Raycaster(),
    ndc = new T.Vector2(),
    tmp = new T.Vector3();
  function pieceAt(cx, cy) {
    const box = canvas.getBoundingClientRect();
    ndc.set(((cx - box.left) / box.width) * 2 - 1, 1 - ((cy - box.top) / box.height) * 2);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObject(pivot, true).find((h) => {
      for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
    if (!hit) return { hit: false, key: null };
    for (let o = hit.object; o && o !== gun; o = o.parent) {
      const n = o.name || '';
      if (n === 'kit-scope' || n === 'sight') return { hit: true, key: 'mira' };
      if (n === 'kit-supp' || n === 'kit-comp') return { hit: true, key: 'boca' };
      if (n === 'kit-laser') return { hit: true, key: 'lateral' };
      if (n === 'kit-grip' || n === 'kit-bipod') return { hit: true, key: 'inferior' };
      if (n === 'belt' || n === 'balas') return { hit: true, key: 'municion' };
      if (/^mag\d|^ammoBox$|^cylinder$/.test(n)) return { hit: true, key: 'cargador' };
    }
    gun.worldToLocal(tmp.copy(hit.point));
    let key = null,
      best = isShort(view) ? 0.06 : 0.11;
    for (const h of hots) {
      const d = anchors[h.z.key] ? anchors[h.z.key].distanceTo(tmp) : 9;
      if (d < best) (best = d), (key = h.z.key);
    }
    return { hit: true, key };
  }
  function tap(x, y) {
    const { hit, key } = pieceAt(x, y);
    if (key) enterZone(key);
    else if (!hit && zone) leaveZone();
  }

  // Pone el arma elegida con sus accesorios, sin animar.
  function syncGun() {
    for (const a of anims) a.node.position.set(...a.base);
    anims = [];
    if (!gun) return;
    gun.position.set(0, 0, 0);
    fitKit(gun, gunKit(view, deps.get()));
    equip(gun, view);
    deps.paint?.(gun);
    // Tan de cerca, el halo del láser se vería como un disco: queda solo la lente encendida.
    const halo = gun.getObjectByName('laserHalo');
    if (halo) halo.visible = false;
    findAnchors();
    showRounds();
  }
  const magNode = () => gun.getObjectByName('variant' + view)?.getObjectByName(view === LMG ? 'ammoBox' : view === REVOLVER ? 'cylinder' : 'mag' + view);
  // Dónde queda cada pieza de verdad, medido sobre el modelo.
  function findAnchors() {
    const rot = pivot.rotation.clone(),
      pos = pivot.position.clone(),
      box = new T.Box3(),
      part = new T.Box3(),
      sh = isShort(view),
      kit = gunKit(view, deps.get());
    pivot.rotation.set(0, 0, 0);
    pivot.position.set(0, 0, 0);
    pivot.updateMatrixWorld(true);
    // Solo lo visible: los modelos guardan ocultos el cargador ampliado y otras variantes.
    const measure = (o) => {
      box.makeEmpty();
      o?.traverseVisible((m) => m.isMesh && box.union(part.setFromObject(m)));
      return box.isEmpty() ? null : box;
    };
    const child = (n) => gun.children.find((c) => c.name === n && c.visible);
    const at = (b, fx, fy, fz) => new T.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + (b.max.y - b.min.y) * fy, b.min.z + (b.max.z - b.min.z) * fz);
    const sight = measure(child('kit-scope') || child('sight'));
    anchors.mira = child('kit-scope') && sight ? at(sight, 0.5, 0.72, 0.5) : sh || !sight ? new T.Vector3(0, 0.122, sh ? 0.03 : -0.02) : new T.Vector3(0, 0.16, 0.02);
    anchors.miratubo = view === LAUNCHER && child('kit-scope') && sight ? at(sight, 0.5, 0.72, 0.5) : new T.Vector3(-0.078, 0.222, -0.062);
    const tip = measure(child('kit-supp') || child('kit-comp'));
    anchors.boca = tip ? at(tip, 0.5, 0.5, kit & SUPP ? 0.35 : 0.4) : new T.Vector3(0, 0.09, sh ? -0.205 : -0.6);
    const low = measure(child('kit-grip') || child('kit-bipod'));
    anchors.inferior = low ? at(low, 0.5, 0.35, kit & BIPOD ? 0.6 : 0.5) : new T.Vector3(0, sh ? 0.066 : 0.05, sh ? -0.13 : -0.34);
    const lamp = measure(child('kit-laser'));
    anchors.lateral = lamp ? at(lamp, 0.95, 0.5, 0.26) : new T.Vector3(0.026, sh ? 0.085 : 0.09, sh ? -0.17 : -0.43);
    const mag = measure(magNode());
    anchors.cargador = view === REVOLVER ? new T.Vector3(0.021, 0.07, -0.075) : mag ? at(mag, 0.8, sh ? 0.12 : 0.3, 0.45) : new T.Vector3(0, 0, 0);
    anchors.municion = view === REVOLVER ? new T.Vector3(0.018, 0.092, -0.022) : new T.Vector3(0.022, sh ? 0.108 : 0.092, sh ? -0.055 : -0.045);
    gun.userData.span = measure(gun)?.clone();
    pivot.rotation.copy(rot);
    pivot.position.copy(pos);
    pivot.updateMatrixWorld(true);
  }
  // Balas al lado de la recámara mientras se elige la munición.
  function showRounds() {
    if (!gun) return;
    rounds?.removeFromParent();
    rounds = null;
    if (zone !== 'municion') return;
    rounds = roundTrio(view, !!(gunKit(view, deps.get()) & TRACER));
    rounds.name = 'balas';
    rounds.userData.t = 0;
    gun.add(rounds);
  }
  // Los accesorios que cambian entran deslizándose y encastran; los que salen se retiran.
  function pushAnim(node, from, t, out) {
    if (!node) return;
    anims = anims.filter((a) => a.node !== node);
    anims.push({ node, from, base: node.position.toArray(), t, out });
  }
  function swap(before, kit, z) {
    if (!gun) return;
    if (z.key === 'municion') return showRounds();
    // El cargador sale entero hacia abajo y entra el otro.
    if (z.key === 'cargador') {
      for (const a of anims) a.node.position.set(...a.base);
      anims = [];
      return pushAnim(magNode(), ENTRY.mag, 0, 'mag');
    }
    const now = gunKit(view, kit) & z.bits.reduce((a, b) => a | b, 0),
      old = gunKit(view, before) & z.bits.reduce((a, b) => a | b, 0),
      nameOf = nodeFor;
    if (now) {
      syncGun();
      pushAnim(gun.getObjectByName(nameOf(now)), ENTRY[nameOf(now)], 0, false);
    } else if (old) {
      // Sale primero; recién al final se saca del arma.
      pushAnim(gun.getObjectByName(nameOf(old)), ENTRY[nameOf(old)], 0, true);
      const sight = old & 28 && !(view in IRONS) && gun.getObjectByName('sight');
      if (sight) {
        sight.visible = true;
        pushAnim(sight, ENTRY.sight, -0.12, false);
      }
    }
  }
  function stepAnims(dt) {
    for (const a of [...anims]) {
      a.t += dt / (a.out === 'mag' ? 0.26 : 0.42);
      const x = clamp(a.t, 0, 1),
        k = a.out ? 1 - x * x : ease(x);
      a.node.position.set(a.base[0] + a.from[0] * (1 - k), a.base[1] + a.from[1] * (1 - k), a.base[2] + a.from[2] * (1 - k));
      if (a.t < 1) continue;
      anims = anims.filter((o) => o !== a);
      a.node.position.set(...a.base);
      if (!a.out) continue;
      syncGun();
      if (a.out === 'mag') pushAnim(magNode(), ENTRY.mag, 0, false);
    }
  }

  // ---------- Miniaturas ----------
  // Se dibujan con el mismo renderer, una por cuadro, antes del cuadro del banco.
  const shots = new Map(),
    queue = [];
  function shot(key, use, box) {
    const done = shots.get(key);
    if (done) return use(done);
    queue.push({ key, use, box });
  }
  function takeShot() {
    const job = queue.shift();
    if (!job) return;
    if (shots.has(job.key)) return job.use(shots.get(job.key));
    const [kind, g, zkey, opt] = job.key.startsWith('gun') ? ['gun', +job.key.slice(3)] : job.key.split('.').map((v, i) => (i === 1 || i === 3 ? +v : v));
    const ratio = kind === 'gun' ? 3.4 : 1.55,
      h = Math.min(H, kind === 'gun' ? 64 : 92),
      w = Math.round(h * ratio),
      z = kind === 'part' && zoneOf(zkey),
      box = new T.Box3(),
      part = new T.Box3();
    let node,
      dir = [1, 0, 0],
      crop = null,
      flat = kind === 'gun';
    if (flat) {
      fitKit(proto, gunKit(g, 0));
      equip(proto, g);
      node = proto;
    } else {
      fitKit(proto, z.gun ? gunKit(g, z.bits[opt]) : z.bits[opt]); // aunque no vaya en esta arma, se muestra cómo es
      equip(proto, g);
      const child = (n) => proto.children.find((c) => c.name === n && c.visible);
      if (zkey === 'municion') {
        node = roundTrio(g, !!opt);
        dir = [1, 0.22, -0.18];
      } else if (zkey === 'cargador') {
        node = proto.getObjectByName('variant' + g).getObjectByName(g === LMG ? 'ammoBox' : g === REVOLVER ? 'cylinder' : 'mag' + g);
        dir = [1, 0.12, -0.5];
      } else {
        node = child(nodeFor(z.bits[opt]));
        dir = z.gun ? [-1, 0.35, 0.8] : zkey === 'mira' ? [1, 0.25, 0.75] : [1, 0.2, -0.6];
        if (!node && z.gun && (node = proto.getObjectByName('variant' + g))) crop = new T.Box3().setFromCenterAndSize(new T.Vector3(-0.07, 0.195, -0.06), new T.Vector3(0.09, 0.09, 0.09));
        if (!node && zkey === 'mira' && (node = child('sight'))) crop = new T.Box3().setFromCenterAndSize(new T.Vector3(0, 0.155, 0.02), new T.Vector3(0.04, 0.07, 0.05));
      }
      // Sin accesorio (o si esta arma no lo lleva): se ve el lugar vacío del arma.
      if (!node) {
        const s = isShort(g);
        node = proto;
        dir = [1, zkey === 'inferior' ? -0.3 : 0.15, -0.5];
        const c = { mira: [0, 0.12, s ? 0 : -0.05], boca: [0, 0.09, s ? -0.19 : -0.56], inferior: [0, 0.07, s ? -0.13 : -0.34], lateral: [0, 0.09, s ? -0.14 : -0.4] }[zkey];
        crop = new T.Box3().setFromCenterAndSize(new T.Vector3(...c), new T.Vector3(0.03, 0.07, 0.13));
      }
    }
    const home = node.parent,
      spot = node.position.clone(),
      shown = node.visible;
    node.visible = true;
    studio.add(node);
    node.updateMatrixWorld(true);
    if (crop) box.copy(crop);
    // El cargador común y el ampliado se encuadran juntos, así se ve cuál es más grande.
    else node[zkey === 'cargador' ? 'traverse' : 'traverseVisible']((m) => m.isMesh && box.union(part.setFromObject(m)));
    const c = box.getCenter(new T.Vector3()),
      v = new T.Vector3(),
      d = new T.Vector3(...dir).normalize();
    lens.position.copy(c).addScaledVector(d, 3);
    lens.up.set(0, 1, 0);
    lens.lookAt(c);
    lens.updateMatrixWorld(true);
    let mx = 0,
      my = 0;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(lens.matrixWorldInverse);
      mx = Math.max(mx, Math.abs(v.x));
      my = Math.max(my, Math.abs(v.y));
    }
    let half = Math.max(my, mx / ratio) * 1.06;
    // Las siluetas comparten escala: se nota cuál es más larga.
    if (flat) half = Math.max(my * 1.04, (isShort(g) ? 0.17 : 0.47) / ratio);
    lens.top = half;
    lens.bottom = -half;
    lens.right = half * ratio;
    lens.left = -half * ratio;
    lens.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w, h);
    renderer.setViewport(0, 0, w, h);
    if (flat) studio.overrideMaterial = roundsFlat;
    renderer.render(studio, lens);
    studio.overrideMaterial = null;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    const out = document.createElement('canvas');
    out.width = Math.round(w * pr);
    out.height = Math.round(h * pr);
    out.getContext('2d').drawImage(canvas, 0, canvas.height - out.height, out.width, out.height, 0, 0, out.width, out.height);
    studio.remove(node);
    if (home) home.add(node);
    node.position.copy(spot);
    node.visible = shown;
    if (zkey === 'municion') node.traverse((m) => m.geometry?.dispose());
    const url = out.toDataURL();
    shots.set(job.key, url);
    job.use(url);
  }
  const roundsFlat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: T.DoubleSide });

  // ---------- Medidas ----------
  const free = { l: 0, t: 0, r: 0, b: 0 };
  function size() {
    W = panel.clientWidth;
    H = panel.clientHeight;
    if (!W || !H) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    lines.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    for (const h of hots) h.w = 0;
    drawChart();
  }
  function measureFree() {
    free.l = 0;
    free.t = top.offsetTop + top.offsetHeight;
    free.r = zone ? side.offsetLeft : W;
    free.b = zone ? tabs.offsetTop : rack.offsetTop;
  }
  // El fondo es la carta del valle: curvas de nivel del terreno real donde se juega.
  let charted = '';
  function drawChart() {
    const key = W + 'x' + H + ':' + height(10, 10).toFixed(2);
    if (charted === key) return;
    charted = key;
    const k = Math.min(devicePixelRatio || 1, 2);
    chart.width = W * k;
    chart.height = H * k;
    const x = chart.getContext('2d'),
      s = (bounds.x * 1.5) / W, // metros por píxel
      step = Math.max(5, Math.round(W / 190)),
      nx = Math.ceil(W / step) + 1,
      ny = Math.ceil(H / step) + 1,
      h = new Float32Array(nx * ny);
    x.scale(k, k);
    let lo = 1e9,
      hi = -1e9;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = (h[j * nx + i] = height((i * step - W / 2) * s, (j * step - H / 2) * s));
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    const gap = Math.max(0.6, (hi - lo) / 22);
    for (let n = 1; n < 23; n++) {
      const level = lo + n * gap;
      x.beginPath();
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const q = [h[j * nx + i], h[j * nx + i + 1], h[(j + 1) * nx + i + 1], h[(j + 1) * nx + i]],
            pts = [];
          for (let e = 0; e < 4; e++) {
            const a = q[e],
              b = q[(e + 1) % 4];
            if (a < level === b < level) continue;
            const t = (level - a) / (b - a);
            pts.push([(i + (e === 0 ? t : e === 1 ? 1 : e === 2 ? 1 - t : 0)) * step, (j + (e === 0 ? 0 : e === 1 ? t : e === 2 ? 1 : 1 - t)) * step]);
          }
          for (let p = 0; p + 1 < pts.length; p += 2) {
            x.moveTo(...pts[p]);
            x.lineTo(...pts[p + 1]);
          }
        }
      x.strokeStyle = n % 5 ? 'rgba(214,205,170,.085)' : 'rgba(239,184,92,.17)';
      x.lineWidth = n % 5 ? 1 : 1.3;
      x.stroke();
    }
  }

  // ---------- Cuadro ----------
  const goal = new T.Vector3(),
    fwd = new T.Vector3();
  function frame(t) {
    if (!open) return;
    requestAnimationFrame(frame);
    // El primer cuadro puede traer una hora anterior a la apertura: nunca hacia atrás.
    step(Math.min(0.05, Math.max(0, t - last) / 1000 || 0.016));
    last = t;
  }
  function step(dt) {
    clock += dt;
    if (panel.clientWidth !== W || panel.clientHeight !== H) size();
    measureFree();
    stepAnims(dt);
    enter = Math.min(1, enter + dt / 0.5);
    const sh = isShort(view),
      box = gun.userData.span,
      fw = free.r - free.l,
      fh = Math.max(free.b - free.t, H * 0.25),
      tan = Math.tan(T.MathUtils.degToRad(cam.fov / 2));
    // Punto que se mira y ancho que tiene que entrar en el hueco libre.
    let span;
    if (zone) {
      goal.copy(anchors[zone]);
      if (zone === 'cargador' && !sh) goal.y += 0.03;
      if (zone === 'boca') goal.z += 0.05;
      const v = VIEW[zone].span * (sh ? 0.72 : 1);
      span = Math.max(v, (v * 0.72 * fw) / fh);
    } else {
      goal.set(0, (box.min.y + box.max.y) / 2 + (sh ? 0.018 : 0), (box.min.z + box.max.z) / 2);
      span = Math.max(((box.max.z - box.min.z) * fw) / (fw * 0.86), (((box.max.y - box.min.y) * (sh ? 1.28 : 1.05) + 0.012) * fw) / fh);
    }
    const dist = (span * H) / (fw * 2 * tan) / aim.zoom,
      k = 1 - Math.exp(-dt * (calm ? 30 : 6.5)),
      kr = 1 - Math.exp(-dt * (pointers.size ? 22 : calm ? 30 : 6.5));
    now3.yaw += (aim.yaw - now3.yaw) * kr;
    now3.pitch += (aim.pitch - now3.pitch) * kr;
    // Recién abierta entra desde un poco más lejos. Si el panel todavía no tenía su tamaño, la primera
    // cuenta da lejísimos y en un equipo lento el arma tardaba segundos en aparecer: se corrige de una.
    if (!now3.dist || (enter < 1 && !zone && now3.dist > dist * 1.25)) now3.dist = dist * 1.18;
    now3.dist += (dist - now3.dist) * k;
    now3.x += (goal.x - now3.x) * k;
    now3.y += (goal.y - now3.y) * k;
    now3.z += (goal.z - now3.z) * k;
    const kc = enter < 1 && !zone ? 1 : k; // al abrir, centrado desde el primer cuadro
    now3.ox += (W / 2 - (free.l + free.r) / 2 - now3.ox) * kc;
    now3.oy += (H / 2 - (free.t + free.b) / 2 - now3.oy) * kc;
    // Respira apenas, para que se lea como un objeto y no como una foto.
    const sway = calm || pointers.size ? 0 : 1,
      late = 1 - ease(clamp(enter, 0, 1));
    pivot.rotation.set(0, now3.yaw + sway * 0.025 * Math.sin(clock * 0.6) + late * 0.9, 0);
    pivot.position.set(0, -late * 0.16, 0);
    if (rounds) {
      const u = (rounds.userData.t = Math.min(1, rounds.userData.t + dt / 0.45)),
        e = ease(u),
        a = anchors.municion;
      rounds.position.set(a.x + 0.02 + 0.03 * e, a.y - 0.002 + 0.003 * Math.sin(clock * 1.6), a.z);
      rounds.rotation.y = -0.12;
      rounds.scale.setScalar((sh ? 1 : 1.12) * (0.3 + 0.7 * e));
    }
    gun.updateMatrixWorld(true);
    pivot.updateMatrixWorld(true);
    // La cámara mira al punto con el giro puesto; el corrimiento lo centra en el hueco libre.
    fwd.set(now3.x, now3.y, now3.z).applyAxisAngle(T.Object3D.DEFAULT_UP, now3.yaw);
    cam.position.set(fwd.x + Math.cos(now3.pitch) * now3.dist, fwd.y + Math.sin(now3.pitch) * now3.dist, fwd.z);
    cam.lookAt(fwd);
    cam.aspect = W / H;
    cam.setViewOffset(W, H, now3.ox, now3.oy, W, H);
    cam.updateMatrixWorld(true);
    if (queue.length) takeShot();
    renderer.render(scene, cam);
    if (look) {
      light(pieceAt(look.clientX, look.clientY).key);
      canvas.style.cursor = hover ? 'pointer' : '';
      look = null;
    }
    placeHots(dt);
  }

  // Los carteles siguen a su pieza sin pisarse: cada fila se ordena de izquierda a derecha.
  const p3 = new T.Vector3();
  function placeHots(dt) {
    const dir = Math.cos(now3.yaw) >= 0 ? 1 : -1,
      unit = Math.min(W * 0.09, 130),
      k = 1 - Math.exp(-dt * 12);
    for (const h of hots) {
      if (!h.w) {
        h.w = h.tag.offsetWidth;
        h.h = h.tag.offsetHeight;
      }
      p3.copy(anchors[h.z.key]).applyMatrix4(gun.matrixWorld).project(cam);
      h.x = ((p3.x + 1) / 2) * W;
      h.y = ((1 - p3.y) / 2) * H;
      const back = dir < 0 && (h.z.key === 'lateral' || h.z.key === 'municion');
      h.dot.classList.toggle('back', back);
      h.dot.style.transform = 'translate(' + h.x.toFixed(1) + 'px,' + h.y.toFixed(1) + 'px)';
    }
    if (zone) {
      for (const h of hots) {
        const on = h.z.key === zone;
        h.line.style.display = on ? '' : 'none';
        h.dot.classList.toggle('on', on);
        h.tx = null;
        if (!on) continue;
        // La línea va de la pieza al panel con sus opciones.
        const y = side.offsetTop + sideTitle.offsetTop + sideTitle.offsetHeight / 2,
          x = side.offsetLeft,
          bend = Math.min(x - 14, Math.max(h.x + 20, x - Math.abs(y - h.y) * 0.6 - 14));
        h.line.setAttribute('points', [h.x, h.y, bend, y, x, y].map((v) => v.toFixed(1)).join(' '));
      }
      return;
    }
    const pad = 10,
      gapX = 8;
    for (const row of ['top', 'bottom']) {
      const items = hots.filter((h) => h.z.row === row && suya(h.z));
      for (const h of items) {
        h.dot.classList.remove('on');
        h.line.style.display = '';
        h.want = clamp(h.x + h.z.dx * unit * dir - h.w / 2, pad, W - pad - h.w);
      }
      items.sort((a, b) => a.want - b.want);
      for (let i = 1; i < items.length; i++) items[i].want = Math.max(items[i].want, items[i - 1].want + items[i - 1].w + gapX);
      let edge = W - pad;
      for (let i = items.length - 1; i >= 0; i--) {
        items[i].want = Math.min(items[i].want, edge - items[i].w);
        edge = items[i].want - gapX;
      }
      for (const h of items) {
        const y = row === 'top' ? free.t + 6 : free.b - h.h - 4;
        h.tx = h.tx === null ? h.want : h.tx + (h.want - h.tx) * k;
        h.ty = y;
        h.tag.style.transform = 'translate(' + h.tx.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        // Del rombo al borde del cartel.
        const ex = clamp(h.x, h.tx + 6, h.tx + h.w - 6),
          ey = row === 'top' ? y + h.h - 5 : y + 5;
        h.line.setAttribute('points', [h.x, h.y, ex, ey].map((v) => v.toFixed(1)).join(' '));
      }
    }
  }

  // ---------- Teclado ----------
  const arrows = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };
  function onKey(e) {
    if (!open) return;
    // Mientras la armería está abierta, el juego de atrás no recibe teclas.
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    const step = arrows[e.code],
      digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    if (e.code === 'Escape' || e.code === 'Backspace') leaveZone();
    else if (digit) zonas()[digit[1] - 1] && enterZone(zonas()[digit[1] - 1].key);
    else if (zone && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) {
      const i = cards.findIndex((c) => c.b === document.activeElement);
      cards[i < 0 ? Math.max(0, cards.findIndex((c) => c.b.classList.contains('on'))) : (i + step + cards.length) % cards.length].b.focus();
    } else if (zone && step) enterZone(zonas()[(zonas().findIndex((z) => z.key === zone) + step + zonas().length) % zonas().length].key);
    else if (step) {
      // Flechas en la vista general: a los costados cambia el arma; arriba y abajo, primaria o secundaria.
      const l = deps.getLoadout(),
        here = guncells.find((g) => g.id === view);
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') show(here.slot === 'primary' ? l.secondary : l.primary);
      else {
        const same = guncells.filter((g) => g.slot === here.slot && !g.locked),
          to = same[(same.indexOf(here) + step + same.length) % same.length];
        pickGun(here.slot, to.id);
      }
    } else if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space' || e.code.startsWith('F')) return; // lo de siempre del navegador
    e.preventDefault();
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  function close() {
    open = false;
    zone = null;
    shownList = '';
    was = peek = null;
    pointers.clear();
    panel.classList.remove('zoomed');
    panel.hidden = true;
    deps.onClose?.();
  }
  $('#armoryDone').onclick = close;
  $('#armoryBack').onclick = leaveZone;
  paint();
  const api = {
    close,
    get isOpen() {
      return open;
    },
    open(slot = "primary") {
      deps.pause?.();
      document.activeElement?.blur?.();
      panel.hidden = false;
      open = true;
      view = deps.getLoadout()[slot];
      rackKey = shownList = ''; // los precios dependen de desde dónde se abre
      hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Tocá una pieza para cambiarla' : 'Clic en una pieza, o arrastrá para girar';
      if (!renderer) build();
      size();
      syncGun();
      enter = calm ? 1 : 0;
      frameView();
      now3.yaw = -1.1;
      for (const h of hots) h.tx = null;
      paint();
      measureFree();
      Object.assign(now3, { dist: 0, x: 0, y: 0.03, z: -0.16, ox: W / 2 - (free.l + free.r) / 2, oy: H / 2 - (free.t + free.b) / 2 });
      last = performance.now();
      requestAnimationFrame(frame);
    },
    refresh: () => paint(),
  };
  return api;
}
