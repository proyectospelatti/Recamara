// Armería: elección de arma primaria, secundaria y accesorios en un banco giratorio.
// Tiene su propio renderer chico para mostrar el arma desde el menú o desde la pausa.
import * as T from 'three';
import { rifle } from './rifle.js';
import { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER, fitKit } from './kit.js';
import { WEAPONS, weaponOf, gunKit, isShort, ROLES } from './shared.js';
import { equip } from './variants.js';
import { KICK } from './gunplay.js';
import { applyEnv } from './parts.js';

const WEAPON_INFO = {
  0: ['AR-4', 'RIFLE DE ASALTO'],
  1: ['FAL-7', 'RIFLE DE ASALTO'],
  2: ['C-9', 'SUBFUSIL'],
  3: ['P-9', 'SUBFUSIL · 9 MM'],
  4: ['P-45', 'PISTOLA .45'],
  7: ['AL-100', 'AMETRALLADORA LIVIANA'],
  8: ['TP-8', 'RIFLE DE PRECISIÓN · 4×'],
  10: ['KR-47', 'RIFLE DE ASALTO · 7,62'],
  11: ['SG-12', 'ESCOPETA SEMIAUTOMÁTICA'],
  12: ['SB-5', 'SUBFUSIL · 9 MM'],
  13: ['RS-14', 'PRECISIÓN SEMIAUTOMÁTICO'],
  14: ['RP-60', 'AMETRALLADORA DE TAMBOR'],
  15: ['P-17', 'PISTOLA 9 MM'],
  16: ['R-357', 'REVÓLVER .357'],
  17: ['PM-9', 'PISTOLA AUTOMÁTICA'],
};
const optics = [0, 4, 12, 16, 24];
const SLOTS = [
  {
    kind: 'primary',
    title: 'PRIMARIA',
    focus: [0, 0.1, -0.2],
    groups: [
      {
        label: 'RIFLES DE ASALTO',
        options: [
          { id: 0, name: 'AR-4', text: 'Asalto · 30 cart.' },
          { id: 1, name: 'FAL-7', text: 'Batalla · 20 cart.' },
          { id: 10, name: 'KR-47', text: 'Pega fuerte, patea más · 30' },
        ],
      },
      {
        label: 'SUBFUSIL',
        options: [
          { id: 2, name: 'C-9', text: 'Subfusil · 32 cart.' },
          { id: 12, name: 'SB-5', text: 'El más firme · 30 cart.' },
          { id: 3, name: 'P-9', text: 'Subfusil 9 mm · 17 cart.' },
        ],
      },
      {
        label: 'ESCOPETA',
        options: [{ id: 11, name: 'SG-12', text: '9 postas · letal a menos de 15 m' }],
      },
      {
        label: 'AMETRALLADORA',
        options: [
          { id: 7, name: 'AL-100', text: 'Caja de 100 · mejor apoyada' },
          { id: 14, name: 'RP-60', text: 'Tambor de 60 · recarga rápido' },
        ],
      },
      {
        label: 'PRECISIÓN',
        options: [
          { id: 8, name: 'TP-8', text: 'Cerrojo · 5 cart. · mira 4× fija' },
          { id: 13, name: 'RS-14', text: 'Semiautomático · 20 cart.' },
        ],
      },
    ],
  },
  {
    kind: 'secondary',
    title: 'SECUNDARIA',
    focus: [0, 0.08, -0.02],
    options: [
      { id: 4, name: 'P-45', text: '.45 · 10 cart.' },
      { id: 15, name: 'P-17', text: '9 mm · 17 cart.' },
      { id: 16, name: 'R-357', text: 'Revólver · 6 tiros que pesan' },
      { id: 17, name: 'PM-9', text: 'Automática · 20 cart.' },
    ],
  },
  {
    kind: 'kit',
    bit: SCOPE,
    title: 'ÓPTICA',
    focus: [0, 0.19, -0.03],
    options: [
      { name: 'HIERRO', text: 'Alza y guion · 1×' },
      { name: 'MIRA 2×', text: 'Doble aumento.' },
      { name: 'MIRA 4×', text: 'Tubo largo · 4×' },
      { name: 'HOLO C', text: 'Compacta · 1× roja' },
      { name: 'HOLO L', text: 'Arena · 1× verde' },
    ],
  },
  {
    kind: 'kit',
    bit: SUPP,
    bits: [0, SUPP, COMP],
    title: 'BOCA DEL CAÑÓN',
    focus: [0, 0.09, -0.68],
    options: [
      { name: 'APAGALLAMAS', text: 'Daño pleno. Se oye en todo el valle.' },
      { name: 'SILENCIADOR', text: 'Casi sin ruido ni fogonazo. Menos daño lejos.' },
      { name: 'COMPENSADOR', text: 'Patea menos y agrupa mejor en ráfaga.' },
    ],
  },
  {
    kind: 'kit',
    bit: GRIP,
    bits: [0, GRIP, BIPOD],
    title: 'RIEL INFERIOR',
    focus: [0, 0.03, -0.38],
    options: [
      { name: 'VACÍO', text: 'El arma como viene.' },
      { name: 'EMPUÑADURA', text: 'Más firme desde la cadera y en movimiento.' },
      { name: 'BÍPODE', text: 'Agachado o cuerpo a tierra casi no se mueve.' },
    ],
  },
  {
    kind: 'kit',
    bit: EXT,
    title: 'CARGADOR',
    focus: [0, -0.03, -0.1],
    options: [
      { name: 'ESTÁNDAR', text: 'Recarga normal.' },
      { name: 'AMPLIADO', text: 'Un tercio más de balas. Recarga más lenta.' },
    ],
  },
  {
    kind: 'kit',
    bit: TRACER,
    title: 'MUNICIÓN',
    focus: [0, -0.03, -0.1],
    options: [
      { name: 'NORMAL', text: 'No delata de dónde tirás.' },
      { name: 'TRAZADORA', text: 'Una de cada 3 balas brilla: corregís la puntería, pero te ven.' },
    ],
  },
  {
    kind: 'kit',
    bit: LASER,
    title: 'RIEL LATERAL',
    focus: [0.06, 0.09, -0.37],
    options: [
      { name: 'VACÍO', text: 'Nada que te delate.' },
      { name: 'LÁSER', text: 'Solo el punto es visible para otros.' },
    ],
  },
];
// Tablero: sale de los números reales de cada arma con sus accesorios puestos.
const lim = (v) => Math.max(0.4, Math.min(10, v));
const STATS = [
  ['DAÑO', (g, k, w) => lim(((w.damage * (w.pellets || 1)) / 100) * (w.pellets ? 7.4 : 10))],
  ['CADENCIA', (g, k, w) => lim(w.rpm / 90)],
  ['PRECISIÓN', (g, k, w) => lim(10 - (w.ads ?? 1) * 2.6 - (w.pellets ? 4 : 0))],
  ['CONTROL', (g, k, w) => lim(9.6 - (KICK[g]?.p ?? 1.6) * 1.25 * (w.kick ?? 1))],
  ['ALCANCE', (g, k, w) => lim((w.pellets ? 1.6 : 3 + 7 * (1 - (w.falloff ?? 0.32))) * (k & SUPP ? 0.86 : 1) * (isShort(g) ? 0.62 : 1))],
  ['SIN APUNTAR', (g, k, w) => lim(9.4 - (w.hip ?? 1) * 3.6 * (k & LASER ? 0.65 : 1))],
  ['CARGADOR', (g, k, w) => lim(1 + Math.sqrt(w.mag) * 0.88)],
  ['SIGILO', (g, k) => 3 + (k & SUPP ? 6 : 0) - (k & LASER ? 2 : 0) - (k & TRACER ? 1.5 : 0)],
];
const NAMES = [
  [SCOPE, 'MIRA 2×'],
  [SUPP, 'SILENCIADOR'],
  [LASER, 'LÁSER'],
  [COMP, 'COMPENSADOR'],
  [GRIP, 'EMPUÑADURA'],
  [BIPOD, 'BÍPODE'],
  [EXT, 'CARGADOR AMPLIADO'],
  [TRACER, 'TRAZADORA'],
];
// Qué opción de una ranura está puesta, y cómo queda el conjunto al elegir otra.
const chosen = (slot, kit) => (slot.bit === SCOPE ? optics.indexOf(kit & 28) : slot.bits ? Math.max(0, slot.bits.findIndex((b) => b && kit & b)) : +!!(kit & slot.bit));
const withOption = (slot, kit, i) =>
  slot.bit === SCOPE ? (kit & ~28) | optics[i] : slot.bits ? (kit & ~slot.bits.reduce((a, b) => a | b, 0)) | slot.bits[i] : i ? kit | slot.bit : kit & ~slot.bit;
// Desde dónde entra cada accesorio al encastrar.
const ENTRY = { 'kit-supp': [0, 0, -0.14], 'kit-laser': [0.09, 0, 0], 'kit-comp': [0, 0, -0.12], 'kit-grip': [0, -0.09, 0], 'kit-bipod': [0, -0.09, 0], 'kit-scope': [0, 0.09, 0], sight: [0, 0.08, 0] };
const ease = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; // sale y se pasa un poquito

export function buildArmory(panel, deps) {
  const canvas = panel.querySelector('canvas'),
    slotsBox = panel.querySelector('.slots'),
    statsBox = panel.querySelector('.stats'),
    note = panel.querySelector('#armoryNote'),
    benchTitle = panel.querySelector('.benchName b'),
    benchSub = panel.querySelector('.benchName span'),
    chips = document.getElementById('kitChips');
  let renderer = null,
    scene,
    cam,
    pivot,
    gun,
    open = false,
    last = 0,
    yaw = -0.5,
    spin = 0,
    drag = null,
    idle = 0,
    focus = new T.Vector3(0, 0.12, -0.2),
    want = focus.clone(),
    zoomIn = 0,
    anims = [],
    built = false,
    previewGun = deps.getLoadout().primary;

  // ---------- Lista de opciones ----------
  const buttons = [];
  SLOTS.forEach((slot, i) => {
    const box = document.createElement('div');
    box.className = 'slot';
    box.style.setProperty('--d', 0.06 + i * 0.05 + 's');
    box.innerHTML = '<h4><small>0' + (i + 1) + '</small>' + slot.title + '</h4>';
    if (slot.groups) {
      slot.groups.forEach((g) => {
        const sub = document.createElement('div');
        sub.className = 'subcat';
        sub.dataset.ids = g.options.map((o) => o.id).join(',');
        sub.innerHTML = '<h5>' + g.label + '</h5><div class="choices"></div>';
        g.options.forEach((o) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.innerHTML = '<b>' + o.name + '</b><span>' + o.text + '</span><i></i>';
          b.onclick = () => choose(slot, o.id);
          sub.lastChild.appendChild(b);
          buttons.push({ b, slot, on: o.id, o });
        });
        box.appendChild(sub);
      });
    } else {
      const choices = document.createElement('div');
      choices.className = 'choices';
      slot.options.forEach((o, on) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = '<b>' + o.name + '</b><span>' + o.text + '</span><i></i>';
        b.onclick = () => choose(slot, slot.kind === 'secondary' ? o.id : on);
        choices.appendChild(b);
        buttons.push({ b, slot, on: slot.kind === 'secondary' ? o.id : on, o });
      });
      box.appendChild(choices);
    }
    slotsBox.appendChild(box);
  });
  const bars = STATS.map(([name], i) => {
    const row = document.createElement('div');
    row.className = 'stat';
    row.style.setProperty('--d', 0.25 + i * 0.05 + 's');
    row.innerHTML = '<span>' + name + '</span><div class="bar"><i></i><u></u></div>';
    statsBox.appendChild(row);
    return row;
  });

  function syncGun() {
    for (const a of anims) if (a.node) a.node.position.set(...a.base);
    anims = [];
    if (benchTitle && benchSub && WEAPON_INFO[previewGun]) {
      benchTitle.textContent = WEAPON_INFO[previewGun][0];
      benchSub.textContent = WEAPON_INFO[previewGun][1];
    }
    if (!gun) return;
    gun.position.set(0, -0.1, isShort(previewGun) ? 0.05 : 0.2);
    fitKit(gun, gunKit(previewGun, deps.get()));
    equip(gun, previewGun);
  }

  function paint(prev) {
    const kit = deps.get(),
      loadout = deps.getLoadout(),
      shownKit = gunKit(previewGun, kit),
      prevKit = prev === undefined ? shownKit : gunKit(previewGun, prev);
    // Solo las primarias de la clase elegida.
    const allowed = ROLES[loadout.role || 0].primaries;
    for (const sub of slotsBox.querySelectorAll('.subcat'))
      sub.hidden = !sub.dataset.ids.split(',').some((id) => allowed.includes(+id));
    for (const { b, slot, on, o } of buttons) {
      if (slot.kind === 'primary') b.hidden = !allowed.includes(o.id);
      const picked =
        slot.kind === 'primary'
          ? loadout.primary === o.id
          : slot.kind === 'secondary'
            ? loadout.secondary === o.id
            : chosen(slot, kit) === on;
      b.classList.toggle('picked', picked);
    }
    STATS.forEach(([, f], i) => {
      const v = f(previewGun, shownKit, weaponOf(previewGun, shownKit)),
        before = f(previewGun, prevKit, weaponOf(previewGun, prevKit)),
        row = bars[i];
      row.style.setProperty('--v', v / 10);
      if (v !== before) {
        row.classList.remove('up', 'down');
        void row.offsetWidth;
        row.classList.add(v > before ? 'up' : 'down');
      }
    });
    const list = NAMES.filter(([bit]) => kit & bit).map(([bit, n]) => (bit === SCOPE && kit & 8 ? 'MIRA 4×' : n));
    if (kit & 16) list.unshift(kit & 8 ? 'HOLO L' : 'HOLO C');
    const summary = [WEAPONS[loadout.primary].name, WEAPONS[loadout.secondary].name, list.length ? (list.length > 3 ? list.length + ' ACCESORIOS' : list.join(' · ')) : 'SIN ACCESORIOS'];
    if (chips) chips.textContent = summary.join('  ·  ');
    note.textContent = deps.note();
  }

  function choose(slot, on) {
    const before = deps.get(),
      loadout = deps.getLoadout();
    if (slot.kind === 'primary' || slot.kind === 'secondary') {
      const id = on;
      if (loadout[slot.kind] === id && previewGun === id) return;
      const next = { ...loadout, [slot.kind]: id };
      const wasShort = isShort(previewGun);
      previewGun = id;
      anims = [];
      if (wasShort !== isShort(id)) spin = -0.55;
      deps.setLoadout(next);
      deps.click(true);
      want.set(...(isShort(id) ? [0, 0.08, -0.02] : slot.focus));
      zoomIn = isShort(id) ? 0.45 : 0;
      idle = 0;
      syncGun();
      paint();
      return;
    }
    if (chosen(slot, before) === on) return;
    const kit = withOption(slot, before, on);
    // Si la pistola no lleva ese accesorio, el banco pasa a mostrar la primaria.
    const needPrimary = slot.bit !== SUPP && slot.bit !== EXT && slot.bit !== TRACER && isShort(previewGun);
    if (needPrimary) {
      previewGun = loadout.primary;
      anims = [];
      syncGun();
    }
    deps.set(kit);
    deps.click(on);
    want.set(...slot.focus);
    zoomIn = 1;
    idle = 0;
    if (gun) swap(before, kit, slot);
    paint(before);
  }

  // ---------- Banco 3D ----------
  function build() {
    built = true;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    scene = new T.Scene();
    applyEnv(scene, renderer, true);
    cam = new T.PerspectiveCamera(26, 1, 0.05, 20);
    pivot = new T.Group();
    gun = rifle(true);
    gun.position.set(0, -0.1, isShort(previewGun) ? 0.05 : 0.2);
    pivot.add(gun);
    scene.add(pivot);
    syncGun();
    scene.add(new T.HemisphereLight(0xf6f0e0, 0x52493b, 2.0));
    const key = new T.DirectionalLight(0xffe9c8, 3.6);
    key.position.set(2, 3, 2.5);
    const rim = new T.DirectionalLight(0x9bd7ff, 3.1);
    rim.position.set(-2.5, 1.2, -2);
    const under = new T.DirectionalLight(0xefb85c, 0.9);
    under.position.set(0, -2, 1);
    scene.add(key, rim, under);
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, id: e.pointerId };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      spin += ((e.clientX - drag.x) / canvas.clientWidth) * 4.2;
      drag.x = e.clientX;
      idle = 0;
    });
    const up = () => (drag = null);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  }
  // Los accesorios que cambian entran deslizándose y encastran; los que salen se retiran.
  function pushAnim(node, from, t, out, kit) {
    if (!node) return;
    anims = anims.filter((a) => a.node !== node);
    const base = [node.position.x, node.position.y, node.position.z];
    anims.push({ node, from, base, t, out, kit });
  }
  function swap(before, kit, slot) {
    const bit = slot.bits ? (kit | before) & slot.bits.reduce((a, b) => a | b, 0) & (slot.bits.some((b) => b && kit & b) ? kit : before) : slot.bit;
    // El cargador cambia entero: no se desliza.
    if (bit === EXT) return syncGun();
    const shownKit = gunKit(previewGun, kit);
    const name = { [SUPP]: 'kit-supp', [LASER]: 'kit-laser', [SCOPE]: 'kit-scope', [COMP]: 'kit-comp', [GRIP]: 'kit-grip', [BIPOD]: 'kit-bipod' }[bit];
    const adding = bit === SCOPE ? !!(shownKit & 28) : !!(shownKit & bit);
    if (adding) {
      syncGun();
      pushAnim(gun.getObjectByName(name), ENTRY[name], 0, false);
      if (bit === SCOPE) hideSight();
    } else {
      // Sale primero; recién al final se saca del arma.
      pushAnim(gun.getObjectByName(name), ENTRY[name], 0, true, kit);
      if (bit === SCOPE && !isShort(previewGun)) {
        const sight = gun.getObjectByName('sight');
        if (sight) {
          sight.visible = true;
          pushAnim(sight, ENTRY.sight, -0.12, false);
        }
      }
    }
  }
  function hideSight() {
    const sight = gun.getObjectByName('sight');
    if (sight) sight.visible = false;
  }
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  function frame(now) {
    if (!open) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016),
      t = now / 1000;
    last = now;
    idle += dt;
    // Gira solo, despacio, salvo mientras se lo arrastra.
    if (!drag && idle > 1.2) spin += dt * 0.32;
    yaw += (spin - yaw) * (1 - Math.exp(-dt * 8));
    pivot.rotation.set(0.05 * Math.sin(t * 0.7), yaw, 0.025 * Math.sin(t * 0.9));
    pivot.position.y = 0.006 * Math.sin(t * 1.3);
    zoomIn = Math.max(0, zoomIn - dt * 0.45);
    const supp = !!(deps.get() & SUPP);
    const sh = isShort(previewGun);
    if (zoomIn <= 0) want.set(0, sh ? -0.005 : 0.0, sh ? (supp ? -0.11 : -0.05) : supp ? -0.25 : -0.17);
    focus.lerp(want, 1 - Math.exp(-dt * 3.5));
    const localCenter = focus.clone().add(gun.position);
    const target = localCenter.applyEuler(pivot.rotation).add(pivot.position);
    const halfLen = sh ? (supp ? 0.27 : 0.18) : supp ? 0.66 : 0.58;
    const hHalf = Math.tan(T.MathUtils.degToRad(cam.fov * 0.5)) * Math.max(0.35, cam.aspect);
    const baseDist = Math.max(sh ? 1.05 : 2.1, halfLen / hHalf);
    const dist = baseDist - (sh ? 0.18 : 0.38) * Math.min(1, zoomIn * 1.4);
    cam.position.set(target.x + dist, target.y + 0.18, target.z + 0.05);
    cam.lookAt(target);
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t += dt / 0.42;
      const x = Math.max(0, Math.min(1, a.t)),
        k = a.out ? 1 - x * x : ease(x);
      if (a.node)
        a.node.position.set(
          a.base[0] + a.from[0] * (1 - k),
          a.base[1] + a.from[1] * (1 - k),
          a.base[2] + a.from[2] * (1 - k),
        );
      if (a.t >= 1) {
        if (a.out) {
          if (a.node) a.node.position.set(...a.base);
          syncGun();
        }
        anims.splice(i, 1);
      }
    }
    renderer.render(scene, cam);
  }
  function close() {
    open = false;
    panel.hidden = true;
  }
  panel.querySelector('#armoryDone').onclick = close;
  document.addEventListener('keydown', (e) => {
    if (open && e.code === 'Escape') {
      e.stopImmediatePropagation();
      close();
    }
  }, true);
  window.addEventListener('resize', () => open && size());
  paint();
  return {
    open() {
      deps.pause?.();
      panel.hidden = false;
      previewGun = deps.getLoadout().primary;
      spin = -0.55;
      anims = [];
      if (!built) build();
      syncGun();
      paint();
      open = true;
      last = performance.now();
      requestAnimationFrame(() => {
        size();
        requestAnimationFrame(frame);
      });
    },
    refresh: () => paint(),
  };
}
