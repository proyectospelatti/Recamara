// Posición y tamaño de los botones en el celular. Cada control se guarda con su centro como
// fracción de la pantalla y una escala, por separado para ir a pie y para manejar. Lo que no se
// tocó sigue donde lo pone la hoja de estilos.
const KEY = 'c17.layout';
const $ = (id) => document.getElementById(id);
const NAMES = {
  joystick: 'Joystick', shoot: 'Disparar', shoot2: 'Disparar (izquierda)', ads: 'Apuntar', reload: 'Recargar', jump: 'Saltar', crouch: 'Agacharse', prone: 'Cuerpo a tierra',
  toss: 'Granada', laser: 'Láser', cycleGun: 'Cambiar arma', launcher: 'Lanzacohetes', use: 'Subir, bajar y reanimar', wrapBtn: 'Vendar', larga: 'Prismáticos',
  coax: 'Ametralladora', shellBtn: 'Munición del cañón', hand: 'Freno de mano', horn: 'Bocina', viewTank: 'Visor', viewFoot: 'Primera o tercera persona', sight: 'Aumento del visor', swap: 'Cambiar de asiento',
};
const SETS = {
  foot: ['joystick', 'shoot', 'shoot2', 'ads', 'reload', 'jump', 'crouch', 'prone', 'toss', 'laser', 'cycleGun', 'viewFoot', 'launcher', 'larga', 'use', 'wrapBtn'],
  car: ['joystick', 'shoot', 'coax', 'shellBtn', 'hand', 'horn', 'viewTank', 'sight', 'swap', 'use'],
};
const LOW = 0.6,
  HIGH = 1.7;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clean = (raw) => {
  const out = { foot: {}, car: {} };
  for (const mode in SETS)
    for (const id of SETS[mode]) {
      const v = raw?.[mode]?.[id];
      if (v && [v.x, v.y, v.k].every(Number.isFinite)) out[mode][id] = { x: clamp(v.x, 0, 1), y: clamp(v.y, 0, 1), k: clamp(v.k, LOW, HIGH) };
    }
  return out;
};
let saved = clean();
try {
  saved = clean(JSON.parse(localStorage.getItem(KEY) || 'null'));
} catch {}

const strip = (el) => {
  for (const k of ['left', 'top', 'right', 'bottom', 'translate', 'scale', 'transformOrigin']) el.style[k] = '';
};
const modeNow = () => ($('touch').classList.contains('driving') ? 'car' : 'foot');
export function applyLayout() {
  const mode = modeNow();
  for (const id of new Set([...SETS.foot, ...SETS.car, 'reviveBtn', 'dragBtn'])) {
    const el = $(id),
      v = saved[mode][id === 'reviveBtn' ? 'use' : id]; // van en el mismo lugar, nunca a la vez
    if (!el) continue;
    if (!v) strip(el);
    else Object.assign(el.style, { left: v.x * 100 + '%', top: v.y * 100 + '%', right: 'auto', bottom: 'auto', translate: '-50% -50%', scale: String(v.k), transformOrigin: '50% 50%' });
  }
}
export function watchLayout() {
  applyLayout();
  let was = modeNow();
  new MutationObserver(() => {
    if (modeNow() !== was) (was = modeNow()), applyLayout();
  }).observe($('touch'), { attributes: true, attributeFilter: ['class'] });
}

// Dónde quedan los controles de fábrica en esta pantalla. Se muestran un instante sin pintarse.
function measure() {
  const game = $('game'),
    pad = $('touch'),
    was = { hidden: game.hidden, vis: game.style.visibility, pad: pad.className, driver: game.classList.contains('driver') },
    base = {};
  game.hidden = false;
  game.style.visibility = 'hidden';
  const zones = ['radar', 'vitals', 'ammo', 'capture']
    .map((id) => $(id)?.getBoundingClientRect())
    .filter((r) => r && r.width > 4)
    .map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
  for (const mode in SETS) {
    base[mode] = {};
    pad.className = mode === 'car' ? 'driving armor' : '';
    game.classList.toggle('driver', mode === 'car');
    for (const id of SETS[mode]) {
      const el = $(id),
        hid = el.hidden,
        text = id === 'use' ? el.textContent : null;
      if (text !== null) el.textContent = mode === 'car' ? 'BAJAR' : 'SUBIR AL 4×4';
      strip(el);
      el.hidden = false;
      el.style.animation = el.style.transition = 'none';
      const r = el.getBoundingClientRect();
      if (r.width > 4) base[mode][id] = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, w: r.width, h: r.height };
      el.hidden = hid;
      if (text !== null) el.textContent = text;
      el.style.animation = el.style.transition = '';
    }
  }
  pad.className = was.pad;
  game.classList.toggle('driver', was.driver);
  game.style.visibility = was.vis;
  game.hidden = was.hidden;
  applyLayout();
  return { base, zones };
}

let open = null;
export function editLayout() {
  if (open) return;
  const { base, zones } = measure(),
    draft = clean(saved);
  let mode = modeNow(),
    picked = 'shoot',
    ghosts = {};
  const root = (open = document.createElement('section'));
  root.id = 'layoutEdit';
  root.innerHTML =
    '<div class="leGrid"></div><div class="leZones"></div><div class="leGuide v"></div><div class="leGuide h"></div><div class="lePad"></div>' +
    '<div class="lePanel"><div class="leGrip"><b>CONTROLES</b><span class="leTabs"><button type="button" data-mode="foot">A PIE</button><button type="button" data-mode="car">VEHÍCULO</button></span></div>' +
    '<p class="leHint"></p>' +
    '<label class="leSize"><span></span><button type="button" data-step="-0.1" aria-label="Más chico">−</button><input type="range" min="' + LOW + '" max="' + HIGH + '" step="0.05" aria-label="Tamaño"><button type="button" data-step="0.1" aria-label="Más grande">+</button><output></output></label>' +
    '<div class="leRow"><button type="button" data-do="mirror">ESPEJAR</button><button type="button" data-do="reset">DE FÁBRICA</button><button type="button" data-do="cancel">CANCELAR</button><button type="button" data-do="save" class="cta">GUARDAR</button></div></div>';
  const q = (s) => root.querySelector(s),
    pad = q('.lePad'),
    panel = q('.lePanel'),
    range = q('input'),
    guideV = q('.leGuide.v'),
    guideH = q('.leGuide.h');
  for (const z of zones) {
    const d = document.createElement('div');
    Object.assign(d.style, { left: z.x + 'px', top: z.y + 'px', width: z.w + 'px', height: z.h + 'px' });
    q('.leZones').append(d);
  }
  const at = (id) => draft[mode][id] || { x: base[mode][id].x, y: base[mode][id].y, k: 1 };
  // Que ningún control quede cortado por el borde.
  const inside = (id, v) => {
    const b = base[mode][id],
      mx = Math.min(0.5, (b.w * v.k) / 2 / innerWidth + 0.004),
      my = Math.min(0.5, (b.h * v.k) / 2 / innerHeight + 0.008);
    return { x: clamp(v.x, mx, 1 - mx), y: clamp(v.y, my, 1 - my), k: v.k };
  };
  const place = (id) => {
    const v = at(id),
      b = base[mode][id];
    Object.assign(ghosts[id].style, { left: v.x * innerWidth + 'px', top: v.y * innerHeight + 'px', width: b.w * v.k + 'px', height: b.h * v.k + 'px', fontSize: clamp(b.h * v.k * 0.24, 9, 17) + 'px' });
  };
  const clash = (a, b) => {
    const p = at(a),
      r = at(b),
      A = base[mode][a],
      B = base[mode][b],
      dx = Math.abs(p.x - r.x) * innerWidth,
      dy = Math.abs(p.y - r.y) * innerHeight,
      round = (o) => Math.abs(o.w - o.h) < 4;
    if (round(A) && round(B)) return Math.hypot(dx, dy) < ((A.w * p.k + B.w * r.k) / 2) * 0.93;
    return dx < ((A.w * p.k + B.w * r.k) / 2) * 0.94 && dy < ((A.h * p.k + B.h * r.k) / 2) * 0.94;
  };
  function refresh() {
    const ids = Object.keys(ghosts),
      bad = new Set();
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => clash(a, b) && bad.add(a).add(b)));
    for (const id of ids) {
      place(id);
      ghosts[id].classList.toggle('bad', bad.has(id));
      ghosts[id].classList.toggle('on', id === picked);
    }
    const v = at(picked);
    q('.leSize span').textContent = NAMES[picked];
    range.value = v.k;
    range.style.setProperty('--fill', ((v.k - LOW) / (HIGH - LOW)) * 100 + '%');
    q('output').textContent = Math.round(v.k * 100) + '%';
    q('.leHint').textContent = bad.size ? 'Hay botones encimados (en rojo): podés tocar uno queriendo tocar otro.' : 'Arrastrá cada botón a donde te quede cómodo. Tocalo para cambiarle el tamaño.';
    q('.leHint').classList.toggle('warn', bad.size > 0);
    for (const b of root.querySelectorAll('.leTabs button')) b.classList.toggle('on', b.dataset.mode === mode);
  }
  function build() {
    pad.textContent = '';
    ghosts = {};
    SETS[mode].forEach((id, i) => {
      const b = base[mode][id];
      if (!b) return;
      const el = document.createElement('div'),
        icon = $(id).querySelector('svg');
      el.className = 'leKey ' + (id === 'joystick' ? 'joy' : Math.abs(b.w - b.h) < 4 ? 'round' : 'wide');
      el.dataset.id = id;
      el.style.setProperty('--d', i * 0.022 + 's');
      if (id === 'joystick') el.innerHTML = '<div></div>';
      else if (icon) el.append(icon.cloneNode(true));
      else el.textContent = { use: mode === 'car' ? 'BAJAR' : 'SUBIR', cycleGun: 'ARMA', viewTank: 'VISOR', viewFoot: '3ª P', sight: '×4' }[id];
      pad.append(el);
      ghosts[id] = el;
    });
    if (!ghosts[picked]) picked = 'shoot';
    refresh();
  }
  // Arrastrar: con guías que se pegan al centro de otro control o a la mitad de la pantalla.
  const drags = new Map();
  pad.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.leKey');
    if (!el) return;
    e.preventDefault();
    picked = el.dataset.id;
    const v = at(picked);
    drags.set(e.pointerId, { id: picked, dx: v.x * innerWidth - e.clientX, dy: v.y * innerHeight - e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
    try {
      pad.setPointerCapture(e.pointerId);
    } catch {}
    el.classList.add('held');
    navigator.vibrate?.(8);
    refresh();
  });
  pad.addEventListener('pointermove', (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.moved = true;
    root.classList.add('moving');
    let x = e.clientX + d.dx,
      y = e.clientY + d.dy,
      gx = null,
      gy = null;
    for (const id in ghosts) {
      if (id === d.id) continue;
      const o = at(id);
      if (Math.abs(o.x * innerWidth - x) < 6) gx = o.x * innerWidth;
      if (Math.abs(o.y * innerHeight - y) < 6) gy = o.y * innerHeight;
    }
    if (gx !== null) x = gx;
    if (gy !== null) y = gy;
    draft[mode][d.id] = inside(d.id, { x: x / innerWidth, y: y / innerHeight, k: at(d.id).k });
    guideV.style.cssText = gx === null ? '' : 'opacity:1;left:' + gx + 'px';
    guideH.style.cssText = gy === null ? '' : 'opacity:1;top:' + gy + 'px';
    refresh();
  });
  const drop = (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    drags.delete(e.pointerId);
    ghosts[d.id]?.classList.remove('held');
    if (!drags.size) root.classList.remove('moving');
    guideV.style.cssText = guideH.style.cssText = '';
  };
  pad.addEventListener('pointerup', drop);
  pad.addEventListener('pointercancel', drop);
  const resize = (k) => {
    const v = at(picked);
    draft[mode][picked] = inside(picked, { x: v.x, y: v.y, k: clamp(Math.round(k * 20) / 20, LOW, HIGH) });
    refresh();
  };
  range.oninput = () => resize(+range.value);
  // El panel se corre agarrándolo del título, por si tapa el lugar que uno quiere usar.
  const grip = q('.leGrip');
  let hold = null,
    px = 0,
    py = 0;
  grip.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    hold = { x: e.clientX - px, y: e.clientY - py };
    grip.setPointerCapture?.(e.pointerId);
  });
  grip.addEventListener('pointermove', (e) => {
    if (!hold) return;
    const w = panel.offsetWidth / 2,
      free = innerHeight - panel.offsetHeight;
    px = clamp(e.clientX - hold.x, w - innerWidth / 2, innerWidth / 2 - w);
    py = clamp(e.clientY - hold.y, -panel.offsetTop, free - panel.offsetTop);
    panel.style.translate = 'calc(-50% + ' + px + 'px) ' + py + 'px';
  });
  grip.addEventListener('pointerup', () => (hold = null));
  grip.addEventListener('pointercancel', () => (hold = null));
  function close() {
    removeEventListener('resize', close);
    root.remove();
    open = null;
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.step) return resize(at(picked).k + +b.dataset.step);
    if (b.dataset.mode) {
      mode = b.dataset.mode;
      return build();
    }
    if (b.dataset.do === 'mirror') {
      // Para zurdos: los dos juegos de controles pasan al otro lado.
      const was = mode;
      for (mode in SETS)
        for (const id of SETS[mode])
          if (base[mode][id]) {
            const v = at(id);
            draft[mode][id] = { x: 1 - v.x, y: v.y, k: v.k };
          }
      mode = was;
      refresh();
    } else if (b.dataset.do === 'reset') {
      draft[mode] = {};
      refresh();
    } else if (b.dataset.do === 'save') {
      saved = draft;
      try {
        localStorage.setItem(KEY, JSON.stringify(saved));
      } catch {}
      applyLayout();
      close();
    } else if (b.dataset.do === 'cancel') close();
  });
  addEventListener('resize', close);
  document.body.append(root);
  build();
}
