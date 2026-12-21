import { settings } from './settings.js';
export const $ = (id) => document.getElementById(id),
  touch = matchMedia('(pointer:coarse)').matches;
export const ctl = { yaw: 0, pitch: 0, ads: false, fire: false, coax: false, tank: false, crouch: false, look: 0, lift: 0, beam: true, zoomSens: 1, onLaser: null };
let keys = {},
  stick = null,
  drag = new Map(),
  joy = [0, 0],
  tap = {},
  right = false,
  // Correr con el joystick: se activa al borde y se suelta un poco antes, para que no titile
  // cuando el dedo queda justo en el límite.
  dash = false;
const allow = () => !$('game').hidden && $('dialog').hidden && $('mapPanel').hidden && $('settings').hidden;
function look(dx, dy) {
  let sensitivity = (touch ? 3.35 / innerWidth : 0.00235) * settings.sens * (ctl.tank && ctl.gunner ? .32 : ctl.ads && !ctl.tank ? settings.adsSens * ctl.zoomSens : 1);
  ctl.yaw -= dx * sensitivity;
  ctl.look -= dx * sensitivity;
  const pitch = Math.max(-1.38, Math.min(1.38, ctl.pitch - dy * sensitivity * (settings.invert ? -1 : 1)));
  ctl.lift += pitch - ctl.pitch;
  ctl.pitch = pitch;
}
function action(k) {
  if(k==='viewTank'){ctl.gunner=!ctl.gunner;return}
  if(k==='cycleGun'){ctl.changeGun?.();return}
  if(k==='prone'||k==='crouch'){
    const other=k==='prone'?'crouch':'prone';
    ctl[other]=false; $(other).classList.remove('active');
  }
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
export function rest() {
  ctl.look = ctl.lift = 0;
  ctl.fire = ctl.ads = ctl.coax = ctl.prone = ctl.crouch = right = false;
  keys = {};
  tap = {};
  drag.clear();
  stick = null;
  joy = [0, 0];
  dash = false;
  $('joystick').firstElementChild.style.transform = '';
  for (let k of ['shoot', 'coax', 'ads', 'prone', 'crouch']) $(k).classList.remove('active');
}
export function controlPacket(seq) {
  if (!allow()) rest();
  let m = {
    t: 'input',
    seq,
    yaw: ctl.yaw,
    pitch: ctl.pitch,

    f: Math.max(-1, Math.min(1, joy[1] + +!!keys.KeyW - +!!keys.KeyS)),
    s: Math.max(-1, Math.min(1, joy[0] + +!!keys.KeyD - +!!keys.KeyA)),
    sprint: !!(keys.ShiftLeft || keys.ShiftRight || (dash = joy[1] > (dash ? 0.82 : 0.94))),
    ads: ctl.ads,
    prone: !!ctl.prone, crouch: ctl.crouch,
    fire: ctl.fire,
    beam: ctl.beam,
    ...tap,
  };
  tap = {};
  return m;
}
function moveJoy(e) {
  const j = $('joystick'),
    rect = j.getBoundingClientRect(),
    r = rect.width * 0.4;
  let x = (e.clientX - rect.left - rect.width * 0.5) / r,
    y = (e.clientY - rect.top - rect.height * 0.5) / r;
  const d = Math.max(1, Math.hypot(x, y));
  x /= d;
  y /= d;
  joy = [Math.abs(x) < 0.12 ? 0 : x, Math.abs(y) < 0.12 ? 0 : -y];
  j.firstElementChild.style.transform = 'translate(' + x * r * 0.83 + 'px,' + y * r * 0.83 + 'px)';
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
  $('controls').textContent = touch
    ? 'Mové el joystick izquierdo y deslizá a la derecha para mirar. Llevá el joystick a fondo para correr. Mantené el botón de disparo y arrastrá para corregir la mira. Tocá el mapa para ampliarlo y acercate a un 4×4 aliado para subir. Si llevás láser, el botón rojo lo prende y lo apaga. En el blindado, el botón grande dispara el cañón y el de las balas en fila, la ametralladora coaxial.'
    : '1 primaria, 2 secundaria, 3 cuchillo, Z cuerpo a tierra, V visor del tanque, Espacio para trepar. WASD para moverte, Mayús para correr, C para agacharte, Espacio para saltar. Clic para capturar el mouse, izquierdo para disparar, derecho para apuntar. R recarga, G lanza una granada, L prende o apaga el láser, E sube o baja del 4×4, M amplía el mapa y Esc libera el mouse. En el blindado, clic izquierdo dispara el cañón y clic derecho la ametralladora coaxial.';
  $('radar').onclick = mapToggle;
  $('mapPanel').onclick = closeMap;
  window.oncontextmenu = (e) => e.preventDefault();
  document.addEventListener('keydown', (e) => {
    if ($('game').hidden || !$('dialog').hidden) return;
    if (e.code === 'Escape') {
      if (!$('mapPanel').hidden) closeMap();
      else pause();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      mapToggle();
      return;
    }
    if (!allow()) return;
    keys[e.code] = true;
    if (!e.repeat) {
      if(/^Digit[1-3]$/.test(e.code))ctl.changeGun?.(+e.code.slice(-1)-1);
      let k = { KeyZ:'prone',KeyV:'viewTank',KeyC: 'crouch', Space: 'jump', KeyR: 'reload', KeyE: 'use', KeyG: 'toss', KeyL: 'laser' }[e.code];
      if (k) action(k);
    }
  });
  document.addEventListener('keyup', (e) => (keys[e.code] = false));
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
      moveJoy(e);
    } else if (button && button !== 'shoot' && button !== 'coax') {
      action(button);
    } else if (e.pointerType !== 'mouse') {
      // Disparo y coaxial: se mantienen apretados y se arrastran para corregir la mira.
      drag.set(id, { x: e.clientX, y: e.clientY, shoot: button === 'shoot', coax: button === 'coax' });
      if (button === 'shoot') {
        ctl.fire = tap.fire = true;
        $('shoot').classList.add('active');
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
    else if (drag.has(e.pointerId)) {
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
      stick = null;
      joy = [0, 0];
      $('joystick').firstElementChild.style.transform = '';
    }
    let p = drag.get(id);
    if (p?.shoot) {
      ctl.fire = false;
      $('shoot').classList.remove('active');
    }
    if (p?.coax) {
      ctl.coax = false;
      $('coax').classList.remove('active');
    }
    if (e.pointerType === 'mouse') mouseButtons(e);
    drag.delete(id);
  }
  window.addEventListener('pointercancel', up);
  window.addEventListener('pointerup', up);
}
