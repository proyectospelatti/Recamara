import { traducir } from './teclas.js';
import { pantalla } from './pantalla.js';
import { settings } from './settings.js';
export const $ = (id) => document.getElementById(id),
  touch = matchMedia('(pointer:coarse)').matches;
// canRevive: el médico tiene un caído al lado (E o el botón REANIMAR se mantienen apretados).
// downed: el propio jugador está caído (R o el botón REAPARECER lo hacen rendirse).
export const ctl = { yaw: 0, pitch: 0, ads: false, fire: false, coax: false, tank: false, crouch: false, look: 0, lift: 0, beam: true, zoomSens: 1, onLaser: null, hand: false, revive: false, canRevive: false, downed: false };
// Aumentos del visor del cañón. Se recuerda el último.
export const SIGHTS = [2, 4, 6, 8];
ctl.sight = 1;
try {
  const n = +(localStorage.getItem('cota17.visor') ?? 1);
  if (SIGHTS[n]) ctl.sight = n;
} catch {}
function pickSight(n) {
  ctl.sight = (n + SIGHTS.length) % SIGHTS.length;
  ctl.onSight?.();
  try {
    localStorage.setItem('cota17.visor', String(ctl.sight));
  } catch {}
}
let keys = {},
  stick = null,
  drag = new Map(),
  joy = [0, 0],
  tap = {},
  right = false,
  // Correr con el joystick: se activa al borde y se suelta un poco antes, para que no titile
  // cuando el dedo queda justo en el límite.
  dash = false,
  // Correr trabado: se lleva el joystick bien arriba, hasta el candado, y se suelta. Sigue corriendo hasta que se toca
  // de nuevo, se apunta, se dispara, se agacha o se queda sin aire.
  locked = false,
  arming = false;
const driving = () => $('touch').classList.contains('driving');
export const running = () => locked;
function lockRun(on) {
  if (locked === on) return;
  locked = on;
  if (on) navigator.vibrate?.(18);
  $('runLock').classList.toggle('on', on);
  $('joystick').classList.toggle('locked', on);
}
function armRun(on, k = 0) {
  arming = on;
  $('runLock').classList.toggle('arm', on);
  $('runLock').classList.toggle('near', k > 0.02);
  $('runLock').style.setProperty('--k', k);
}
const allow = () => !document.body.classList.contains('devOpen') && !$('game').hidden && $('dialog').hidden && $('mapPanel').hidden && $('settings').hidden && $('volver')?.hidden !== false && $('deploy')?.hidden !== false;
function look(dx, dy) {
  let sensitivity = (touch ? 3.35 / pantalla.w : 0.00235) * settings.sens * (ctl.tank && ctl.gunner ? 1.15 / SIGHTS[ctl.sight] : ctl.largaU > 0.72 ? 0.14 : ctl.ads && !ctl.tank ? settings.adsSens * ctl.zoomSens : 1);
  ctl.yaw -= dx * sensitivity;
  ctl.look -= dx * sensitivity;
  const pitch = Math.max(-1.38, Math.min(1.38, ctl.pitch - dy * sensitivity * (settings.invert ? -1 : 1)));
  ctl.lift += pitch - ctl.pitch;
  ctl.pitch = pitch;
}
// Prismáticos: se levantan y se bajan con la misma tecla o botón. Cualquier otra cosa que pida las manos los baja.
function larga(on) {
  if (!!ctl.larga === on || (on && !ctl.canLarga)) return;
  ctl.larga = on;
  $('larga').classList.toggle('active', on);
  ctl.onLarga?.(on);
}
export const bajarLarga = () => larga(false);
function action(k) {
  if (k === 'larga') return larga(!ctl.larga);
  if (/^(ads|reload|use|laser|launcher|cycleGun|bandage|drag|viewFoot)$/.test(k)) larga(false);
  if(k==='sight'){pickSight(ctl.sight+1);return}
  if(k==='viewTank'||k==='viewFoot'){ctl.changeView?ctl.changeView():(ctl.gunner=!ctl.gunner);return}
  if(k==='shellBtn'){ctl.pickShell?.();return}
  if(k==='cycleGun'){ctl.changeGun?.();return}
  if(k==='launcher'){ctl.toggleLauncher?.();return}
  if(k==='prone'||k==='crouch'){
    const other=k==='prone'?'crouch':'prone';
    ctl[other]=false; $(other).classList.remove('active');
  }
  if (k === 'horn') return void ctl.onHorn?.();
  if (k === 'laser') {
    if (!ctl.hasLaser) return;
    // El láser queda prendido o apagado hasta que se vuelva a tocar.
    ctl.beam = !ctl.beam;
    $('laser').classList.toggle('off', !ctl.beam);
    ctl.onLaser?.();
    return;
  }
  if (k === 'prone' || k === 'ads' || k === 'crouch') {
    ctl[k] = !ctl[k];
    $(k).classList.toggle('active', ctl[k]);
  } else tap[k] = true;
}
// ¿Está apretado el freno de mano? (barra espaciadora o el botón táctil)
// Granada: mantener apretado la prepara y muestra dónde cae; al soltar se lanza. Apuntar mientras
// tanto alterna entre el tiro largo y el corto, y disparar la guarda.
function prime() {
  larga(false);
  if (ctl.nade || (ctl.canToss && !ctl.canToss())) return;
  ctl.nade = performance.now();
  ctl.soft = false;
  aimed = ctl.ads;
  $('toss').classList.add('active');
}
function unprime(go) {
  if (!ctl.nade) return;
  ctl.nade = 0;
  $('toss').classList.remove('active');
  if (go) (tap.toss = true), (tap.soft = !!ctl.soft);
}
let aimed = false;
export const cancelNade = () => unprime(false);
export const handHeld = () => !!(keys.Space || ctl.hand);
export function rest() {
  ctl.look = ctl.lift = 0;
  ctl.fire = ctl.ads = ctl.coax = ctl.hand = ctl.prone = ctl.crouch = right = false;
  larga(false);
  unprime(false);
  keys = {};
  tap = {};
  drag.clear();
  stick = null;
  joy = [0, 0];
  dash = false;
  lockRun(false);
  armRun(false);
  $('joystick').firstElementChild.style.transform = '';
  for (let k of ['shoot', 'shoot2', 'coax', 'hand', 'ads', 'prone', 'crouch']) $(k)?.classList.remove('active');
}
// Paso al caminar en PC, con la rueda del mouse (como en Tarkov): de muy lento a normal.
// Correr con Mayús sigue yendo a fondo. En el celular el stick ya regula la velocidad.
let gait = 6,
  wheelAcc = 0,
  paceTimer = 0;
export const PACES = [0.22, 0.35, 0.48, 0.61, 0.74, 0.87, 1];
try {
  const raw = localStorage.getItem('cota17.paso'),
    saved = raw === null ? NaN : +raw;
  if (Number.isInteger(saved) && saved >= 0 && saved < PACES.length) gait = saved;
} catch {}
function showPace() {
  const box = $('pace');
  if (!box) return;
  if (!box.firstChild) {
    box.innerHTML =
      '<svg viewBox="0 0 24 24"><circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v6M12 15l-1-6 4 1 3 4M11 9l-4 3v4"/></svg>' +
      '<div class="ladder">' + PACES.map(() => '<i></i>').join('') + '</div><b></b>';
  }
  box.querySelectorAll('.ladder i').forEach((el, i) => el.classList.toggle('on', i <= gait));
  box.style.setProperty('--fill', (gait + 1) / PACES.length);
  box.querySelector('b').textContent = Math.round(PACES[gait] * 100) + '%';
  box.hidden = false;
  box.classList.remove('show');
  void box.offsetWidth;
  box.classList.add('show');
  clearTimeout(paceTimer);
  paceTimer = setTimeout(() => box.classList.remove('show'), 1300);
}
export function controlPacket(seq) {
  if (!allow()) rest();
  if (ctl.nade) {
    if (ctl.ads && !aimed) ctl.soft = !ctl.soft;
    aimed = ctl.ads;
    if (ctl.fire) unprime(false), (ctl.fire = tap.fire = false);
  }
  // Con Mayús se corre a fondo; si no, el teclado camina al paso elegido con la rueda.
  if (locked && (ctl.ads || ctl.fire || ctl.crouch || ctl.prone || ctl.nade || driving() || ctl.downed)) lockRun(false);
  const walk = keys.ShiftLeft || keys.ShiftRight ? 1 : PACES[gait];
  let m = {
    t: 'input',
    peso: true,
    seq,
    yaw: ctl.yaw,
    pitch: ctl.pitch,

    f: locked && stick === null ? 1 : Math.max(-1, Math.min(1, joy[1] + walk * (+!!keys.KeyW - +!!keys.KeyS))),
    s: Math.max(-1, Math.min(1, joy[0] + walk * (+!!keys.KeyD - +!!keys.KeyA))),
    sprint: !!(keys.ShiftLeft || keys.ShiftRight || locked || (dash = joy[1] > (dash ? 0.82 : 0.94))),
    ads: ctl.ads && !ctl.nade,
    // Freno de mano: barra espaciadora o el botón táctil, mientras se mantenga apretado.
    hand: !!(keys.Space || ctl.hand),
    prone: !!ctl.prone, crouch: ctl.crouch,
    fire: ctl.fire,
    beam: ctl.beam,
    revive: !!(ctl.canRevive && (ctl.revive || keys.KeyE)),
    // CONSTRUIR o REPARAR (Liberation): se mantiene apretado y deja quieto.
    build: !!(ctl.canBuild && (ctl.building || keys.KeyH)),
    ...tap,
  };
  tap = {};
  if (ctl.larga && (m.sprint || m.fire || m.ads)) larga(false);
  // Con los prismáticos en las manos se camina despacio y no se tira; el arma vuelve recién cuando se guardan.
  if (ctl.larga || ctl.largaU > 0.4) Object.assign(m, { larga: !!ctl.larga, f: m.f * 0.45, s: m.s * 0.45, sprint: false, ads: false, fire: false });
  if (m.build) Object.assign(m, { f: 0, s: 0, sprint: false, ads: false, fire: false, jump: false });
  return m;
}
function moveJoy(e) {
  const j = $('joystick'),
    rect = j.getBoundingClientRect(),
    r = rect.width * 0.4;
  let x = (e.clientX - rect.left - rect.width * 0.5) / r,
    y = (e.clientY - rect.top - rect.height * 0.5) / r;
  // Bien por encima del borde y derecho hacia adelante: se arma el candado; al soltar ahí, queda corriendo.
  const up = -y,
    far = driving() ? 0 : Math.max(0, Math.min(1, (up - 1.1) / 0.85)) * (Math.abs(x) < up * 0.55 ? 1 : 0);
  armRun(far >= 1, far);
  const d = Math.max(1, Math.hypot(x, y));
  x /= d;
  y /= d;
  joy = [Math.abs(x) < 0.12 ? 0 : x, Math.abs(y) < 0.12 ? 0 : -y];
  // La perilla se mueve en las medidas propias del joystick, aunque esté agrandado.
  const own = j.offsetWidth * 0.4 * 0.83;
  j.firstElementChild.style.transform = 'translate(' + x * own + 'px,' + y * own + 'px)';
}
// El navegador no emite pointerdown/pointerup al apretar un segundo botón del mouse (acorde):
// solo un pointermove con e.buttons cambiado. Por eso se lee siempre la máscara completa.
function mouseButtons(e) {
  const fire = !!(e.buttons & 1),
    aim = !!(e.buttons & 2);
  if (fire && !ctl.fire) tap.fire = true;
  ctl.fire = fire;
  if (aim !== right) right = ctl.ads = aim;
}
function closeMap() {
  $('mapPanel').hidden = true;
}
function mapToggle() {
  if ($('game').hidden || !$('dialog').hidden) return;
  rest();
  $('mapPanel').hidden = !$('mapPanel').hidden;
}
export function lock() {
  if (!touch && allow() && document.pointerLockElement !== $('game')) {
    try {
      $('game')
        .requestPointerLock?.()
        ?.catch(() => {});
    } catch {}
  }
}
export function bind(pause) {
  $('radar').onclick = mapToggle;
  // En el celular el selector de tiro se toca en el tablero del arma.
  $('gunBox').onpointerdown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    ctl.cambiarModo?.();
  };
  $('giveup').onclick = () => (ctl.choosing ? ctl.abrirMapa?.() : action('giveup'));
  $('mapPanel').onclick = closeMap;
  window.oncontextmenu = (e) => e.preventDefault();
  document.addEventListener('keydown', (e) => {
    if ($('game').hidden || !$('dialog').hidden) return;
    const code = traducir(e.code);
    if (e.code === 'Escape') {
      if (!$('mapPanel').hidden) closeMap();
      else pause();
      return;
    }
    if (code === 'KeyM' && !e.repeat) {
      mapToggle();
      return;
    }
    if (!allow()) return;
    keys[code] = true;
    if (!e.repeat) {
      if (code === 'KeyH' && !ctl.downed) ctl.obra?.();
      if (ctl.menu && /^Digit[1-9]$/.test(code)) return void ctl.menu(+code.slice(-1) - 1);
      if(ctl.tank && /^Digit[12]$/.test(code))ctl.pickShell?.(+code.slice(-1)-1);
      else if(ctl.tank && code==='KeyQ')ctl.pickShell?.();
      else if(/^Digit[1-4]$/.test(code))ctl.changeGun?.(+code.slice(-1)-1);
      let k = { KeyZ:'prone',KeyV:'viewTank',KeyT:ctl.tank?(ctl.gunner?'sight':null):'larga',KeyC: 'crouch', Space: 'jump', KeyR: 'reload', KeyE: 'use', KeyL: 'laser', KeyF: 'swap', KeyX: 'drag', KeyB: 'bandage', KeyH: 'horn' }[code];
      if (code === 'KeyN' && !ctl.downed) ctl.cambiarModo?.();
      // Caído: R es rendirse. Médico con un caído al lado: E se mantiene para reanimar.
      if (ctl.downed) k = code === 'KeyR' ? (ctl.choosing ? null : 'giveup') : null;
      if (ctl.downed && ctl.choosing && code === 'KeyR') ctl.abrirMapa?.();
      else if (k === 'use' && ctl.canRevive) k = null;
      if (k) action(k);
      if (code === 'KeyG' && !ctl.downed) prime();
    }
  });
  document.addEventListener('keyup', (e) => {
    const code = traducir(e.code);
    keys[code] = false;
    if (code === 'KeyG') unprime(true);
  });
  // Rueda arriba: más rápido. Rueda abajo: más lento. Se acumula para que un touchpad no
  // salte varios pasos de una.
  document.addEventListener(
    'wheel',
    (e) => {
      if (touch || $('game').hidden || !$('dialog').hidden || !allow()) return;
      e.preventDefault();
      wheelAcc += e.deltaMode ? e.deltaY * 40 : e.deltaY;
      if (Math.abs(wheelAcc) < 40) return;
      if (ctl.tank && ctl.gunner) {
        const n = ctl.sight + (wheelAcc < 0 ? 1 : -1);
        wheelAcc = 0;
        if (SIGHTS[n]) pickSight(n);
        return;
      }
      const next = Math.max(0, Math.min(PACES.length - 1, gait + (wheelAcc < 0 ? 1 : -1)));
      wheelAcc = 0;
      if (next === gait) return showPace();
      gait = next;
      try {
        localStorage.setItem('cota17.paso', String(gait));
      } catch {}
      showPace();
    },
    { passive: false },
  );
  window.addEventListener('blur', rest);
  document.addEventListener('visibilitychange', rest);
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) rest();
  });
  $('game').addEventListener('pointerdown', (e) => {
    if (!allow()) return;
    let id = e.pointerId,
      button = e.target.closest('button,#joystick')?.id;
    if (button === 'pause' || button === 'radar') return;
    if (document.pointerLockElement) button = null;
    if (button === 'joystick') {
      stick = id;
      lockRun(false);
      moveJoy(e);
    } else if (button === 'reviveBtn') {
      // REANIMAR se mantiene apretado.
      ctl.revive = true;
      drag.set(id, { x: e.clientX, y: e.clientY, revive: true });
      $('reviveBtn').classList.add('active');
    } else if (button === 'obraBtn') {
      // CONSTRUIR se mantiene; con el taller listo, abre el menú.
      ctl.building = true;
      ctl.obra?.();
      drag.set(id, { x: e.clientX, y: e.clientY, build: true });
      $('obraBtn').classList.add('active');
    } else if (button === 'toss') {
      // Se mantiene y se arrastra para apuntar la trayectoria.
      prime();
      drag.set(id, { x: e.clientX, y: e.clientY, nade: true });
    } else if (button === 'hand') {
      // Freno de mano: se mantiene apretado; no mueve la cámara.
      ctl.hand = true;
      drag.set(id, { hand: true });
      $('hand').classList.add('active');
      navigator.vibrate?.(12);
    } else if (button && button !== 'shoot' && button !== 'shoot2' && button !== 'coax') {
      action({ dragBtn: 'drag', wrapBtn: 'bandage', doorBtn: 'swap' }[button] || button);
    } else if (e.pointerType !== 'mouse') {
      // Disparo y coaxial: se mantienen apretados y se arrastran para corregir la mira.
      drag.set(id, { x: e.clientX, y: e.clientY, shoot: button === 'shoot' || button === 'shoot2' ? button : '', coax: button === 'coax' });
      if (button === 'shoot' || button === 'shoot2') {
        ctl.fire = tap.fire = true;
        $(button).classList.add('active');
      }
      if (button === 'coax') {
        ctl.coax = true;
        $('coax').classList.add('active');
      }
    } else if (!document.pointerLockElement && document.pointerLockElement !== undefined) {
      lock();
    } else mouseButtons(e);
    try {
      $('game').setPointerCapture(id);
    } catch {}
  });
  document.addEventListener('pointermove', (e) => {
    if (!allow()) return;
    if (e.pointerId === stick) moveJoy(e);
    else if (drag.has(e.pointerId) && !drag.get(e.pointerId).hand) {
      let p = drag.get(e.pointerId);
      look(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX;
      p.y = e.clientY;
    } else if (document.pointerLockElement && e.pointerType === 'mouse') {
      mouseButtons(e);
      look(e.movementX, e.movementY);
    }
  });
  function up(e) {
    let id = e.pointerId;
    if (id === stick) {
      if (arming && e.type === 'pointerup') lockRun(true);
      armRun(false);
      stick = null;
      joy = [0, 0];
      $('joystick').firstElementChild.style.transform = '';
    }
    let p = drag.get(id);
    if (p?.shoot) {
      ctl.fire = [...drag.values()].some((q) => q !== p && q.shoot); // el otro dedo puede seguir disparando
      $(p.shoot).classList.remove('active');
    }
    if (p?.coax) {
      ctl.coax = false;
      $('coax').classList.remove('active');
    }
    if (p?.nade) unprime(e.type === 'pointerup');
    if (p?.revive) {
      ctl.revive = false;
      $('reviveBtn')?.classList.remove('active');
    }
    if (p?.build) {
      ctl.building = false;
      $('obraBtn').classList.remove('active');
    }
    if (p?.hand) {
      ctl.hand = false;
      $('hand').classList.remove('active');
    }
    if (e.pointerType === 'mouse') mouseButtons(e);
    drag.delete(id);
  }
  window.addEventListener('pointercancel', up);
  window.addEventListener('pointerup', up);
}
