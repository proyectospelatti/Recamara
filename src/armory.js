// Armería: el AR-4 en un banco giratorio y los tres lugares para accesorios.
// Tiene su propio renderer chico para mostrar el arma desde el menú o desde la pausa.
import * as T from 'three';
import { rifle } from './rifle.js';
import { SUPP, LASER, SCOPE, fitKit } from './kit.js';

const optics=[0,4,12,16,24];
const SLOTS = [
  {
    bit: SCOPE,
    title: 'ÓPTICA',
    focus: [0, 0.19, -0.03],
    options: [
      { name: 'HIERRO', text: 'Alza y guion · 1×' },
      { name: 'MIRA 2×', text: 'Doble aumento.' },
      { name: 'MIRA 4×', text: 'Tubo largo · 4×' },
      { name:'HOLO C', text:'Compacta · 1× roja' },
      { name:'HOLO L', text:'Arena · 1× verde' },
    ],
  },
  {
    bit: SUPP,
    title: 'BOCA DEL CAÑÓN',
    focus: [0, 0.09, -0.68],
    options: [
      { name: 'APAGALLAMAS', text: 'Daño pleno. Se oye en todo el valle.' },
      { name: 'SILENCIADOR', text: 'Casi sin ruido ni fogonazo. Menos daño lejos.' },
    ],
  },
  {
    bit: LASER,
    title: 'RIEL LATERAL',
    focus: [0.06, 0.09, -0.37],
    options: [
      { name: 'VACÍO', text: 'Nada que te delate.' },
      { name: 'LÁSER', text: 'Solo el punto es visible para otros.' },
    ],
  },
];
const STATS = [
  ['SIGILO', (k) => 3 + (k & SUPP ? 6 : 0) - (k & LASER ? 2 : 0)],
  ['PRECISIÓN SIN APUNTAR', (k) => 4 + (k & LASER ? 3 : 0)],
  ['ALCANCE', (k) => (k & SUPP ? 6 : 8)],
  ['AUMENTO', (k) => (k & SCOPE ? (k & 8 ? 10 : 6) : 3)],
  ['MANEJO', (k) => (k & SCOPE ? 6 : 9)],
];
const NAMES = [
  [SCOPE, 'MIRA 2×'],
  [SUPP, 'SILENCIADOR'],
  [LASER, 'LÁSER'],
];
// Desde dónde entra cada accesorio al encastrar.
const ENTRY = { 'kit-supp': [0, 0, -0.14], 'kit-laser': [0.09, 0, 0], 'kit-scope': [0, 0.09, 0], sight: [0, 0.08, 0] };
const ease = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; // sale y se pasa un poquito

export function buildArmory(panel, deps) {
  const canvas = panel.querySelector('canvas'),
    slotsBox = panel.querySelector('.slots'),
    statsBox = panel.querySelector('.stats'),
    note = panel.querySelector('#armoryNote'),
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
    built = false;

  // ---------- Lista de opciones ----------
  const buttons = [];
  SLOTS.forEach((slot, i) => {
    const box = document.createElement('div');
    box.className = 'slot';
    box.style.setProperty('--d', 0.08 + i * 0.07 + 's');
    box.innerHTML = '<h4><small>0' + (i + 1) + '</small>' + slot.title + '</h4><div class="choices"></div>';
    slot.options.forEach((o, on) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<b>' + o.name + '</b><span>' + o.text + '</span><i></i>';
      b.onclick = () => choose(slot, on);
      box.lastChild.appendChild(b);
      buttons.push({ b, slot, on: on });
    });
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

  function paint(prev) {
    const kit = deps.get();
    for (const { b, slot, on } of buttons) b.classList.toggle('picked', (slot.bit===SCOPE?optics.indexOf(kit&28):+!!(kit & slot.bit)) === on);
    STATS.forEach(([, f], i) => {
      const v = f(kit),
        before = prev === undefined ? v : f(prev),
        row = bars[i];
      row.style.setProperty('--v', v / 10);
      if (v !== before) {
        row.classList.remove('up', 'down');
        void row.offsetWidth;
        row.classList.add(v > before ? 'up' : 'down');
      }
    });
    const list = NAMES.filter(([bit]) => kit & bit).map(([bit,n]) => bit===SCOPE && (kit&8)?'MIRA 4×':n);
    if(kit&16)list.unshift(kit&8?'HOLO L':'HOLO C');
    if (chips) chips.textContent = list.length ? list.join('  ·  ') : 'SIN ACCESORIOS';
    note.textContent = deps.note();
  }

  function choose(slot, on) {
    const before = deps.get();
    if ((slot.bit===SCOPE?optics.indexOf(before&28):+!!(before & slot.bit)) === on) return;
    const kit = slot.bit===SCOPE ? (before&3)|optics[on] : on ? before | slot.bit : before & ~slot.bit;
    deps.set(kit);
    deps.click(on);
    want.set(...slot.focus);
    zoomIn = 1;
    idle = 0;
    if (gun) swap(before, kit, slot.bit);
    paint(before);
  }

  // ---------- Banco 3D ----------
  function build() {
    built = true;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(26, 1, 0.05, 20);
    pivot = new T.Group();
    gun = rifle(true);
    gun.position.set(0, -0.12, 0.2);
    pivot.add(gun);
    scene.add(pivot);
    fitKit(gun, deps.get());
    scene.add(new T.HemisphereLight(0xf2ecdc, 0x3a3428, 1.5));
    const key = new T.DirectionalLight(0xffe6c0, 3.2);
    key.position.set(2, 3, 2.5);
    const rim = new T.DirectionalLight(0x8fd2ff, 2.6);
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
  function swap(before, kit, bit) {
    const name = { [SUPP]: 'kit-supp', [LASER]: 'kit-laser', [SCOPE]: 'kit-scope' }[bit];
    const adding = bit===SCOPE ? !!(kit&28) : !!(kit & bit);
    if (adding) {
      fitKit(gun, kit);
      anims.push({ node: gun.getObjectByName(name), from: ENTRY[name], t: 0, out: false });
      if (bit === SCOPE) hideSight();
    } else {
      // Sale primero; recién al final se saca del arma.
      anims.push({ node: gun.getObjectByName(name), from: ENTRY[name], t: 0, out: true, kit });
      if (bit === SCOPE) {
        const sight = gun.getObjectByName('sight');
        sight.visible = true;
        anims.push({ node: sight, from: ENTRY.sight, t: -0.12, out: false });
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
    if (zoomIn <= 0) want.set(0, 0.12, -0.2);
    focus.lerp(want, 1 - Math.exp(-dt * 3.5));
    const target = focus.clone().applyEuler(pivot.rotation).add(pivot.position).add(gun.position.clone().applyEuler(pivot.rotation));
    const dist = 1.95 - 0.6 * Math.min(1, zoomIn * 1.6);
    cam.position.set(target.x + dist, target.y + 0.18, target.z + 0.05);
    cam.lookAt(target);
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t += dt / 0.42;
      const x = Math.max(0, Math.min(1, a.t)),
        k = a.out ? 1 - x * x : ease(x);
      if (a.node) a.node.position.set(a.from[0] * (1 - k), a.from[1] * (1 - k), a.from[2] * (1 - k));
      if (a.t >= 1) {
        if (a.out) {
          if (a.node) a.node.position.set(0, 0, 0);
          fitKit(gun, deps.get());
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
      if (!built) build();
      fitKit(gun, deps.get());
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
