import { arranque, liviano } from './arranque.js';
import { boardingClearance } from './boarding-camera.js';
import { RECOIL, makeRecoil } from './recoil.js';
import {practice, preparar} from './practice.js';
import hiloPractica from 'practica-hilo';
import {obstacleDistance} from './collision.js';
import { load } from './openings.js';
import { haulArms, boardArms } from './haul.js';
import { boardRoot, swingPart } from './abordar.js';
import { handsAt } from './subida.js';
import { panes, doors, solids } from './map.js';
import {soldierHit,vehicleHit} from './targets.js';
import { dentsOf } from './abolladuras.js';
import {equip} from './variants.js';
import { bushAt } from './matorrales.js';
import { FLAT_PALM } from './gloves.js';
import { nube, alCambiar } from './nube.js';
import { rustleUpdate, stir } from './matas.js';
import { makeVoices } from './voces.js';
import { feet, FEET } from './pasto.js';
import { vehicleDetail, prepare } from './lejos.js';
import { pantalla } from './pantalla.js';
import { battleView, shadowInterval, poseTime } from './render-budget.js';
import { ajuste, carga } from './alivio.js';
import { part, plateShadows, shadowPace, tieShadow, shadowsDrawn } from './ahorro.js';
import * as T from 'three';
import { blenderModel } from './modelos.js';
import { makeSoldier } from './soldier.js';
import { makeBodies } from './cadaveres.js';
import { fling, slump, drop, updateRagdolls, ragdollOf } from './ragdoll.js';
import { layDown } from './heridos.js';
import { rideWrap, turnOf, BEAT } from './vendaje.js';
import { makeWorld, vehicleSurface } from './world.js';
import { camion, updateCamion } from './camion.js';
import { depots, height, points, bases, vehicles as garages, roadDistance, mapId, MAPS, desert, coast, city, pavimento } from './map.js';
import { FALL, fallHeight, clampSeat, stepVehicle, overturned, upOf, stepPlayer, crawling as arrastra, LMG, modosDe, topeDe, braking, eyeHeight, strideOf, poseOf, POSE, DT, gunKit, loadoutOf, cleanLoadout, velocity, WEAPONS, weaponOf, familyOf, ROCKET, RUN, dizzy, aimTurret, CANNON, AUTOCANNON, COAX, knockTrees, felled, isQuad, isCargo, isTruck, GUNNER, looseOf, HMG, HMG_UP, hmgFloor, lightArmor, kindOf, wrapTime, KNIFE, gunSeat, gunYaw, gunPitch, gunPivot, gunFloor, heavyArmor, shellsOf, boarding } from './shared.js';
import { V, shadow, applyEnv } from './parts.js';
import { rifle, firstPerson } from './rifle.js';
import { truck, updateTruck, kickTruck, gunnerHands } from './truck.js';
import { showCabin, hideCabin, barArms, readyCabins } from './cabin.js';
import { cloth, ownTeam } from './gloves.js';
import { jeep, drivingHands, hideHands, handsShown, wheelArms, updateJeep, deformJeep, golpear, trimDetail } from './jeep.js';
import { quad, updateQuad } from './quad.js';
import { armor, updateArmor, fireArmor } from './armor.js';
import { devPanel, acts, online, unlocked } from './dev.js';
import { cancelNade, $, ctl, SIGHTS, touch, bind, controlPacket, rest, lock, handHeld, bajarLarga } from './controls.js';
import { AUMENTO, MIRANDO, SUBIR, enLosOjos, enManos, OJOS, prismaticos, visor } from './prismaticos.js';
import { drawMap, matchCard, hud, events, wipe, note, dist, spotted } from './hud.js';
import { buildDeploy } from './deploy.js';
import { crearDespliegue } from './despliegue.js';
import { makeObrador } from './liberation/obrador.js';
import { openPracticeSetup } from './practice-setup.js';
import { openLan, lanReady, readyMap, hostRoom } from './red.js';
import { contarme } from './presencia.js';
import { vieja, avisar } from './vieja.js';
import { iniciarNombre, pedirNombre, paseDeNombre, registrado } from './nombre.js';
import { limpiaNorma, vetada, cumplir, carteles } from './normas.js';
import { openServers, closeServers, enterRoom, hostOnline, canPlayOnline, watchBest, playNow, describe } from './buscar.js';
import { entered, missed, sinCargar } from './fallos.js';
import { deviceMark } from './salas.js';
import { sane, saneRoster } from './sanear.js';
import { ROLES, isShort, MEDIC, seatAt, SNIPER } from './shared.js';
import * as audio from './sound.js';
import { makeFx } from './fx.js';
import { hornear } from './fogonazo.js';
import { alAbrirPelicula } from './peliculas.js';
import { armorEffects } from './armorfx.js';
import { tankScreen } from './tankhud.js';
import { makeWrecks } from './wreck.js';
import { makeRockets } from './rocket.js';
import { settings, onChange, buildPanel, save as saveSettings } from './settings.js';
import { makePost } from './post.js';
import { watchLayout, editLayout } from './layout.js';
import { deAccion, nombre as nombreTecla, elegir as elegirTecla, deFabrica, cambiada } from './teclas.js';
import { openReport, close as closeReport, isReporting, mark, clearTrail, flush as flushReports, noteError, VERSION } from './reporte.js';
import { readMessage, placas } from './codec.js';
import { SUPP, LASER, LIGHT, GREEN, SCOPE, GRIP, BIPOD, fitKit, laserOn, makeLasers, makeTorch, cleanKit, loadKit, saveKit, loadLoadout, saveLoadout, scopeFov } from './kit.js';
import { buildArmory } from './armory.js';
import { launch, preview } from './throw.js';
import { makeArc } from './arc.js';
import { progreso } from './progreso.js';
import { buildProgreso } from './progreso-ui.js';
import { pintar, calentar, esPintura } from './pinturas.js';
// Los demás se dibujan un poco en el pasado, entre dos estados reales del servidor.
let INTERP = 0.1; // por internet, donde los cuadros llegan menos parejos, un poco más
const roster = new Map(),
  snaps = [];
let clock = null;
const serverNow = () => performance.now() / 1000 + (clock ?? 0);
const renderTime = () => serverNow() - INTERP;
// Recarga y lanzamiento de granada: el servidor manda el tiempo que falta solo 15 veces por
// segundo, y dibujar ese valor tal cual hacía que la animación avanzara a saltos. Se guarda en
// qué momento del reloj del servidor termina cada una y el avance se calcula en cada cuadro.
const ends = new Map(),
  furthest = new Map(),
  gunWas = new Map();
function track(key, left, time) {
  // El dato viene redondeado: solo se corrige si la diferencia es real, así no tiembla.
  if (left > 0) {
    if (Math.abs((ends.get(key) ?? -9) - time - left) > 0.045) ends.set(key, time + left);
  }
  // Si se cortó antes de tiempo (muerte, subir a un vehículo) se olvida; si terminó sola, la
  // animación llega al final por su cuenta.
  else if ((ends.get(key) ?? 0) > time + 0.1) ends.delete(key);
}
// El cohete entra después de terminar de sacar el tubo: recién ahí suena la carga.
const charging = (p) => p?.gun === 6 && p.reload > 0 && p.reload <= WEAPONS[6].reload + 0.05;
const bagSound = (pos) => {
  audio.mech('lidUp', 6);
  setTimeout(() => audio.mech('boltBack', 6), 420);
  setTimeout(() => audio.mech('lidDown', 6), 1250);
};
function progress(key, total, now) {
  const left = (ends.get(key) ?? 0) - now;
  // Apenas empieza, el reloj puede ir unos milésimos atrás: arranca de cero sin cortarse.
  if (!(left > 0 && left < total + 0.4)) return furthest.delete(key), 0;
  // Con la red a los saltos el reloj se corrige: la animación espera, nunca vuelve atrás.
  const u = Math.max(0.0005, 1 - left / total),
    was = furthest.get(key) ?? 0;
  if (u < was && was - u < 0.4) return was;
  furthest.set(key, u);
  return u;
}
// Avance de la recarga que se dibuja. Guardar el lanzacohetes es la misma carga, para atrás: la mano saca el
// cohete por la boca y se lo lleva a la cintura.
const loading = (p) => {
  if (!(p.bag > 0)) return progress('r' + p.id, weaponOf(p.gun, p.kit).reload, serverNow());
  const u = progress('b' + p.id, ROCKET.stow, serverNow());
  return 1 - 0.92 * (u || (p.bag < ROCKET.stow / 2 ? 1 : 0));
};
// Posición interpolada de un jugador o vehículo para el momento rt.
function sample(kind, key, rt) {
  if (!snaps.length) return null;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i].time > rt) i--;
  const a = snaps[i],
    b = snaps[Math.min(i + 1, snaps.length - 1)];
  const pick = (s) => (kind === 'p' ? s.players.get(key) : kind === 'g' ? s.grenades.get(key) : s.vehicles[key]);
  const p = pick(a),
    q = pick(b);
  if (!p) return q || null;
  if (!q || b === a) return p;
  // Reaparición: salto grande entre dos estados, se muestra el nuevo lugar sin cruzar el mapa.
  if (Math.hypot(q.x - p.x, q.z - p.z) > 8) return rt - a.time > (b.time - a.time) * 0.5 ? q : p;
  const k = Math.max(0, Math.min(1, (rt - a.time) / (b.time - a.time)));
  return {
    ...q,
    x: mix(p.x, q.x, k),
    y: mix(p.y, q.y, k),
    z: mix(p.z, q.z, k),
    yaw: lerpAngle(p.yaw, q.yaw, k),
    pitch: mix(p.pitch ?? 0, q.pitch ?? 0, k),
    roll: lerpAngle(p.roll ?? 0, q.roll ?? 0, k),
    ty: lerpAngle(p.ty ?? 0, q.ty ?? 0, k),
    tp: mix(p.tp ?? 0, q.tp ?? 0, k),
    gy: lerpAngle(p.gy ?? 0, q.gy ?? 0, k),
    gp: mix(p.gp ?? 0, q.gp ?? 0, k),
    trip: p.trip > 0 && q.trip > 0 && !p.tripOut === !q.tripOut ? mix(p.trip, q.trip, k) : q.trip,
  };
}
const { max, min, abs, cos, sin, PI } = Math,
  mix = T.MathUtils.lerp;
const lerpAngle = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
const read = (k) => {
  try {
    return localStorage.getItem('c17.' + k);
  } catch {}
};
const write = (k, v) => {
  try {
    localStorage.setItem('c17.' + k, v);
  } catch {}
};
let renderer;
try {
  renderer = new T.WebGLRenderer({
    canvas: $('scene'),
    antialias: !touch,
    alpha: false,
    powerPreference: 'high-performance',
  });
} catch (e) {
  $('boot').innerHTML = '<small>SE NECESITA WEBGL 2. ACTUALIZÁ EL NAVEGADOR O WEBVIEW.</small>';
  throw e;
}
renderer.autoClear = false;
plateShadows(renderer, touch);
// La placa de video se reinició (pasa en celulares al volver de otra aplicación o con poca memoria): lo que
// se calcula una sola vez al cargar se perdió, así que se vuelve a cargar todo en lugar de quedar en negro.
$('scene').addEventListener('webglcontextlost', () => {
  $('boot').hidden = false;
  $('boot').innerHTML = 'COTA <strong>17</strong><small>REINICIANDO LOS GRÁFICOS</small>';
  const again = () => (document.hidden ? document.addEventListener('visibilitychange', again, { once: true }) : setTimeout(() => location.reload(), 900));
  again();
});
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(70, 1, 0.06, coast ? 4200 : 1800);
// Sin elección propia: en la PC, ALTA; en el celular, según la placa. Después se recuerda lo que le fue bien a este
// equipo, así la próxima partida ya arranca ahí.
const learned = (() => {
  try {
    return JSON.parse(read('auto')) || {};
  } catch {
    return {};
  }
})();
// Los más justos (2 GB de memoria, o placas PowerVR GE8 como la del Redmi 9A) arrancan en MUY BAJA y suben si les sobra:
// empezar arriba e ir bajando los dejaba trabados la primera partida entera.
const justo = () => touch && ((navigator.deviceMemory || 4) <= 2 || /PowerVR.*GE8|Mali-T|Mali-4|Adreno[^0-9]*[345]0\d/i.test(placa()));
function placa() {
  try {
    const gl = renderer.getContext(),
      dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return '';
  }
}
function guessTier() {
  if (!touch) return 2;
  const name = placa();
  const adreno = +(/Adreno[^0-9]*(\d{3})/i.exec(name)?.[1] || 0),
    mali = +(/Mali-G(\d{2,3})/i.exec(name)?.[1] || 0);
  if (/PowerVR|Mali-T|Mali-4|SwiftShader/i.test(name) || (adreno && adreno < 618) || (mali && mali < 100 && mali < 68) || (navigator.deviceMemory || 4) <= 3) return 0;
  return 1;
}
if (liviano) (settings.quality = -2), saveSettings();
let autoTier = learned.tier ?? guessTier();
const wanted = () => (settings.quality >= 0 ? settings.quality : settings.quality === -2 ? 0 : autoTier);
let tier = wanted();
const world = makeWorld(scene, renderer, tier);
let post = null;
applyEnv(scene, renderer, false);
alAbrirPelicula((t) => renderer.initTexture(t));
hornear(renderer, touch);
const fx = makeFx(scene);
const onPlate = armorEffects(fx, () => ({ id, car }));
const wrecks = makeWrecks(scene, fx),
  wreckAt = {}, // desde cuándo está destruido cada uno
  shedAt = {}, // cuándo se desprendió cada cosa, hasta que llega el estado que lo confirma
  wreckSoft = /red|bolso|lona|funda/;
const rockets = makeRockets(scene, fx);
const lasers = makeLasers(scene),
  torch = makeTorch(scene);
// Granada de mano: cuerpo verde oliva con bandas, espoleta y palanca.
const grenadeModel = (() => {
  const g = new T.Group(),
    m = blenderModel('nade', false);
  g.add(m.body.clone(), m.lever.clone());
  g.children.forEach((o) => o.scale.setScalar(1.3)); // un poco más grande que la real, para verla venir
  return g;
})();
audio.setSpace(enclosure);
audio.wildlife(!desert && !city); // sin pájaros de bosque en el desierto
const grenadeMeshes = new Map();
const arc = makeArc(scene),
  arcPath = [];
// ¿Puede sacar una granada ahora?
ctl.canToss = () => {
  const ok = !!me && me.hp > 0 && me.grenades > 0 && me.vehicle < 0 && !(me.reload > 0) && !(me.wrap > 0) && !me.drag && !(me.throwing > 0);
  if (ok) audio.pin();
  return ok;
};
const crashSpeed = [],
  fallWas = [], // altura y velocidad de caída de cada vehículo
  crashPos = [],
  smokeAt = [];
// Superficie bajo los pies: sobre una estructura es piso duro; si no, camino o pasto.
// Qué tan encerrado está un punto, de 0 (al aire libre) a 1 (una pieza): techo cerca y paredes
// alrededor. Vale para cualquier construcción. Se guarda por casillero de un metro.
const RAYS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * PI) / 4 + 0.2), Math.sin((i * PI) / 4 + 0.2)]),
  boxed = new Map();
function enclosure(p) {
  const x = p ? p.x : cam.position.x,
    y = p ? p.y + 0.1 : cam.position.y,
    z = p ? p.z : cam.position.z;
  if (!p && car && !manning()) return 0;
  return boxAt(x, y, z)[0];
}
// A cuántos metros quedan en promedio las paredes: distingue la pieza chica de la grande.
enclosure.tam = (p) => (p ? boxAt(p.x, p.y + 0.1, p.z) : boxAt(cam.position.x, cam.position.y, cam.position.z))[1];
function boxAt(x, y, z) {
  const key = Math.round(x) + ',' + Math.round(y) + ',' + Math.round(z);
  let v = boxed.get(key);
  if (v !== undefined) return v;
  const roof = obstacleDistance(x, y, z, 0, 1, 0, 7);
  v = [0, 9];
  if (roof < 7) {
    let walls = 0,
      size = 0;
    for (const [dx, dz] of RAYS) {
      const d = obstacleDistance(x, y, z, dx, 0, dz, 13, 0, true);
      walls += d < 13 ? 1 - 0.35 * (d / 13) : 0;
      size += min(9, d) / 8;
    }
    v = [min(1, max(0, (walls / 8 - 0.35) / 0.35)) * (roof > 4.5 ? 0.8 : 1), size];
  }
  if (boxed.size > 900) boxed.clear();
  boxed.set(key, v);
  return v;
}
// Noqueado por un tiro en el casco: todo negro, la cabeza en el piso y, al despertar, los ojos
// que se abren de a poco. Queda cuerpo a tierra para poder arrastrarse a cubierto.
const veil = document.createElement('div');
veil.id = 'ko';
veil.innerHTML = '<b>NOQUEADO</b>';
$('game').append(veil);
let koTilt = 0,
  koLeft = 0;
function knockout(dur) {
  koLeft = dur;
  ctl.ads = ctl.fire = ctl.crouch = false;
  ctl.prone = true;
  navigator.vibrate?.([60, 40, 160]);
  audio.knockout(dur);
}
// Un misil o un cañonazo contra el blindado en el que uno va. La cabeza sale para el lado contrario del golpe y vuelve
// hamacándose, el casco sigue temblando, se cortan las luces, zumba el oído y tarda unos segundos en pasar.
// force: 1 si perforó, menos si la chapa aguantó o lo desvió.
let slam = null;
const dark = document.createElement('div');
dark.id = 'slam';
$('game').append(dark);
function slammed(m, force) {
  const now = performance.now() * 0.001,
    // De qué lado vino, respecto de la mirada.
    a = Math.atan2(m.dx || 0, m.dz || 0) - ctl.yaw;
  if (slam && now - slam.at < 0.25 && slam.k >= force) return;
  slam = { at: now, k: force, last: 0.9 + 2.5 * force, side: -Math.sin(a) || 0.4, front: Math.cos(a), seed: Math.random() * 9 };
  shake = max(shake, 0.5 + 0.9 * force);
  audio.concussion(0.6 + 2.6 * force);
  navigator.vibrate?.(force > 0.6 ? [130, 50, 70, 40, 160] : [70, 40, 50]);
  dark.classList.remove('now');
  void dark.offsetWidth;
  dark.classList.add('now');
}
// Cuánto aturde ahora mismo (0 a 1), y la vista que se oscurece.
function slamLevel(now) {
  if (!slam) return 0;
  const t = now - slam.at,
    left = 1 - t / slam.last;
  if (left <= 0 || me.hp <= 0) {
    slam = null;
    dark.style.setProperty('--out', 0);
    dark.style.setProperty('--dust', 0);
    return 0;
  }
  // Apagón de un golpe; las luces vuelven con dos o tres parpadeos.
  const back = min(1, t / (0.35 + 0.75 * slam.k)),
    flick = t > 0.18 && back < 1 && Math.sin(t * 46 + slam.seed) + Math.sin(t * 27) > 0.9 ? 0.45 : 1,
    out = (1 - back * back) * flick * (0.36 + 0.42 * slam.k) + 0.4 * slam.k * left * left;
  dark.style.setProperty('--out', min(0.96, out).toFixed(2));
  dark.style.setProperty('--dust', (min(1, t * 3) * left * slam.k).toFixed(2));
  return slam.k * min(1, left * 1.35);
}
function slamCamera(now) {
  if (!slam) return;
  const t = now - slam.at,
    k = slam.k * (fromBack() ? 0.45 : 1),
    hit = Math.exp(-t * 5.2), // el latigazo
    hull = Math.exp(-t * 3), // el casco que sigue vibrando
    sway = Math.sin(min(1, t / 0.5) * 1.57) * max(0, 1 - t / slam.last); // el mareo
  cam.rotation.z += k * slam.side * (0.17 * hit * Math.cos(t * 17) + 0.05 * sway * Math.sin(t * 2.6 + slam.seed));
  cam.rotation.x += k * (0.12 * slam.front * hit * Math.cos(t * 15 + 0.4) - 0.035 * sway * Math.abs(Math.sin(t * 1.9)) + 0.012 * hull * Math.sin(t * 71));
  cam.rotation.y += k * (0.08 * slam.side * hit * Math.sin(t * 13) + 0.02 * sway * Math.sin(t * 1.7) + 0.009 * hull * Math.sin(t * 83 + 1));
  cam.position.y += k * 0.05 * hull * Math.sin(t * 63);
}
// Aturdido por una explosión (o recién despierto): la vista se oscurece, el oído zumba y el pulso tiembla.
let daze = 0,
  stunWas = 0;
function dazed(dt) {
  const stun = me.hp > 0 && !(koLeft > 0) ? me.stun || 0 : 0;
  if (stun > stunWas + 0.6 && stun > 0.7) audio.concussion(stun);
  stunWas = stun;
  const k = max(min(1, stun / 2.4), 0.85 * slamLevel(performance.now() * 0.001));
  daze = Math.abs(daze - k) < 0.004 ? k : mix(daze, k, 1 - Math.exp(-dt * (k > daze ? 22 : 3.5)));
  const seen = daze.toFixed(2);
  if (seen !== dazed.seen) {
    dazed.seen = seen;
    $('game').style.setProperty('--daze', seen);
    $('game').classList.toggle('stunned', daze > 0.02);
  }
  const was = koLeft > 0;
  koLeft = me.hp > 0 ? Math.max(0, koLeft - dt) : 0;
  const on = koLeft > 0;
  // La cabeza cae de golpe y se levanta en el último segundo.
  koTilt = mix(koTilt, koLeft > 0.9 ? 1 : 0, 1 - Math.exp(-dt * (koLeft > 0.9 ? 14 : 4)));
  if (on) {
    ctl.prone = true;
    ctl.ads = ctl.fire = false;
    ctl.yaw = me.yaw;
    ctl.pitch = mix(ctl.pitch, koLeft > 0.9 ? me.pitch : 0, 1 - Math.exp(-dt * 5));
    // Los párpados: abren, se cierran y vuelven a abrir.
    const open = koLeft > 1.3 ? 0 : max(0, 1 - koLeft / 1.3),
      lid = open <= 0 ? 0 : min(1, max(0, open * 1.25 - 0.3 * Math.abs(Math.sin(open * 9))));
    veil.style.setProperty('--lid', lid.toFixed(3));
  } else if (was && me.hp > 0) deploy.toast('DESPERTASTE  ·  PONETE A CUBIERTO', 'heal');
  veil.hidden = !on;
}
const surfaceAt = (x, y, z) => (y > height(x, z) + (city ? 0.1 : 0.2) || (city && pavimento(x, z) < 0.2) ? 'hard' : desert || roadDistance(x, z) < 3.2 ? 'gravel' : 'grass');
// Ruidos de piezas que la animación del arma dispara en su momento justo.
function gunStage(slot, at, dry) {
  if (slot === 16 && at === 0.1) audio.mech('boltBack', slot);
  else if (slot === 16 && at === 0.885) audio.mech('boltHome', slot);
  else if (slot === 7 && at === 0.13) audio.mech('lidUp', slot);
  else if (slot === 7 && at === 0.8) audio.mech('lidDown', slot);
  else if (slot === 8 && at === 0.13) audio.mech('boltBack', slot);
  else if (slot === 8 && at === 0.875) audio.mech('boltHome', slot);
  else if (slot === 16 && at === 0.22) for (let i = 0; i < 6; i++) setTimeout(() => audio.mech('casing'), 330 + i * 38 + 30 * Math.random());
  else if (dry && at > 0.25 && at < 0.32 && familyOf(slot) !== 1 && familyOf(slot) < 5 && slot !== 16) setTimeout(() => audio.mech('magFall'), 420);
}
const drawGun = firstPerson(),
  vehicles = garages.map((g) => {
    let m = g.kind === 1 ? armor(g.team, g.light) : g.quad ? quad(g.team) : g.truck ? truck(g.team) : g.cargo ? camion(g.team) : jeep(g.team);
    scene.add(m);
    prepare(m);
    return m;
  });
let aspect = 2,
  detail = 1,
  relief = settings.quality === -1 && settings.autoRes ? max(0, min(7, learned.relief ?? (justo() ? 7 : 0))) : 0; // cuánto se alivió el dibujo: 0 nada, 7 lo máximo
// En el celular, si no llega a 40 cuadros se alivia de a un paso: primero el pasto lejano, después la definición y
// recién ahí la calidad. Cuando sobra, se desanda el camino: un tirón al cargar no deja borrosa toda la partida.
// El último escalón es MUY BAJA: sin sombras y con el mapa más despejado.
const RELIEF = [[1, 1, 0], [1, 0.7, 0], [0.86, 0.7, 0], [0.86, 0.6, 1], [0.74, 0.55, 1], [0.64, 0.5, 1], [0.72, 0.45, 1, 1], [0.6, 0.4, 1, 1]];
let cambio = null; // ajuste de calidad que espera al próximo cuadro
function setRelief(n) {
  relief = max(0, min(RELIEF.length - 1, n));
  const [sharp] = RELIEF[relief];
  detail = sharp;
  applyGraphics();
  // Lo que aguanta este equipo queda anotado para la próxima.
  if (settings.quality === -1) write('auto', JSON.stringify({ tier: autoTier, relief }));
}
// Pasa los ajustes de GRÁFICOS al dibujo, junto con lo que se haya aliviado por ir lento.
function applyGraphics() {
  if (!settings.autoRes) (detail = 1), (relief = 0);
  const [, grass, down] = RELIEF[relief],
    poor = scant();
  carga.flojo = touch && (poor || relief > 2 || settings.quality === 0);
  setTier(settings.quality === -1 ? max(0, autoTier - down) : wanted());
  world.lean(settings.grass * grass * (poor ? 0.45 : 1));
  world.reach(settings.reach * (poor ? 0.6 : 1));
  world.shadows(poor ? 0 : settings.shadows);
  world.sparse(poor); // las sombras se apagan recién al abrir de nuevo: hacerlo en plena partida la traba
  fx.amount(settings.effects * (poor ? 0.5 : 1));
  resize();
}
// MUY BAJA (elegida, o porque ni la baja alcanza): sin sombras, poco pasto y menos definición.
const scant = () => settings.quality === -2 || (settings.quality === -1 && settings.autoRes && !!RELIEF[relief][3]);
detail = settings.autoRes ? RELIEF[relief][0] : 1;
function resize() {
  aspect = innerWidth / innerHeight;
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(
    Math.min(devicePixelRatio || 1, Math.sqrt((touch ? [0.8e6, 1.08e6, 1.4e6, 1.8e6] : [1.1e6, 1.8e6, 2.24e6, 3.8e6])[tier] / (innerWidth * innerHeight))) *
      detail *
      (scant() ? 0.72 : 1) *
      settings.scale,
  );
  renderer.setSize(innerWidth, innerHeight, false);
}
window.addEventListener('resize', resize);
resize();
// Obras de Liberation: solo en el istmo. armoryPaid: la armería se cerró con LISTO.
let obrador = null,
  armoryPaid = false;
// Cambia la calidad en el momento, sin recargar.
function setTier(q) {
  if (q === tier) return;
  tier = q;
  world.setTier(q);
  obrador?.nivel([0.5, 0.65, 0.85, 1][q] * (touch ? 0.8 : 1));
  resize();
}
const pace = shadowPace(renderer), shadowStep = shadowInterval(), visibleSet = battleView();
function renderBattle() {
  if (!state) return renderer.render(scene, cam);
  const map = renderer.shadowMap;
  visibleSet.begin(cam, world.sun, map.enabled && (map.autoUpdate || map.needsUpdate));
  // Radios conservadores en metros, incluyendo armas largas, torretas y brazos.
  for (const o of others.values()) visibleSet.check(o.root, 4);
  for (const vehicle of vehicles) visibleSet.check(vehicle, 10);
  try {
    renderer.render(scene, cam);
    ritmo.dibujos = renderer.info.render.calls;
  } finally {
    visibleSet.restore();
  }
}
$('game').classList.toggle('coast', coast);
const canvasSize = new T.Vector2();
// La escena, con postproceso en PC desde ALTA.
function drawScene() {
  if (armory.isOpen) return; // la armería tapa todo: no se gasta la placa dos veces
  const high = state && !touch && tier >= 2;
  const step = high ? shadowStep(performance.now(), cam, renderer.shadowMap.enabled && world.sun.shadow.map && !me?.trip) : 1;
  pace(!state ? 1 : high ? step : touch && tier === 0 ? 3 : 2);
  if (state) tieNear();
  if (touch || tier < 2) return renderBattle(), shadowsDrawn(renderer);
  post ??= makePost(renderer);
  post.setTier(tier);
  renderer.getDrawingBufferSize(canvasSize);
  post.begin(canvasSize.x, canvasSize.y);
  renderer.clear();
  renderBattle();
  shadowsDrawn(renderer);
  post.end(cam, world.lightDir);
}
// Cuerpos y vehículos cercanos: su sombra propia se corrige entre un cálculo y otro.
function tieNear() {
  if (backBody?.root.visible) tieShadow(backBody.root);
  if (selfRig?.visible) tieShadow(selfRig);
  for (const o of others.values()) if (o.root.visible && o.root.position.distanceToSquared(cam.position) < 400) tieShadow(o.root);
  for (const v of vehicles) if (v?.visible && v.position.distanceToSquared(cam.position) < 625) tieShadow(v);
}
// El pasto se abre al paso de los que están cerca de la cámara: el propio jugador, soldados y vehículos.
// Voces de los soldados: texto abajo, al medio, con el nombre del que habla.
const subs = document.createElement('div');
subs.id = 'subs';
subs.setAttribute('aria-live', 'polite');
document.getElementById('game').append(subs);
const talk = makeVoices({
  play: (who, line, pos, tone) => audio.speak(who, line, pos, tone),
  mode: () => (audio.hasVoices() ? settings.voices : 0),
  sees: (p, v) => obstacleDistance(p.x, p.y + 1.6, p.z, ...((d) => [(v.x - p.x) / d, (v.y + 1.2 - p.y - 1.6) / d, (v.z - p.z) / d])(Math.hypot(v.x - p.x, v.y - p.y - 0.4, v.z - p.z) || 1), Math.hypot(v.x - p.x, v.z - p.z) - 4) >= Math.hypot(v.x - p.x, v.z - p.z) - 4.1,
  show(name, text, secs) {
    if (!settings.subs) return;
    const e = document.createElement('p'),
      b = document.createElement('b');
    b.textContent = name;
    e.append(b, text);
    e.style.setProperty('--t', secs + 's');
    subs.append(e);
    while (subs.children.length > 2) subs.firstChild.remove();
    setTimeout(() => e.remove(), secs * 1000);
  },
});
talk.places = points;
const steps = [],
  walkers = [];
function treadGrass() {
  steps.length = 0;
  const add = (x, y, z, r, k) => {
    const d = (x - cam.position.x) ** 2 + (z - cam.position.z) ** 2;
    if (d < 200 && y - height(x, z) < 1) steps.push([d, x, z, r, k]);
  };
  if (me?.hp > 0 && me.vehicle < 0) add(actual.x, actual.y, actual.z, 0.85, me.prone ? 1 : 0.7);
  for (const o of others.values()) if (o.root.visible) add(o.root.position.x, o.root.position.y, o.root.position.z, 0.85, 0.8);
  for (const v of vehicles) if (v?.visible) add(v.position.x, v.position.y, v.position.z, 2.3, 1);
  // Onda de una explosión: acuesta el pasto en un instante y lo suelta de a poco; a las banderas las sacude.
  for (const q of fx.boom.shocks) {
    if (!q.told) (q.told = true), world.flags.blast(q.x, q.y, q.z, 0.75 + 0.35 * q.k), stir(q.x, q.z, 1.6 + q.k, q.r * 1.5, 2.6), fx.hojarasca(q, q.k);
    const far = (q.x - cam.position.x) ** 2 + (q.z - cam.position.z) ** 2;
    if (far < 2500 && q.y - height(q.x, q.z) < 2.5) steps.push([far * 0.2, q.x, q.z, q.r * (1 - (1 - min(1, q.age / 0.22)) ** 2), 1 - T.MathUtils.smoothstep(q.age, 0.12, 0.9)]);
  }
  steps.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < FEET; i++) {
    const q = steps[i];
    q ? feet.value[i].set(q[1], q[2], q[3], q[4]) : feet.value[i].set(0, 0, 0, 0);
  }
}
const cover = new T.Scene(),
  heroGun = rifle(true),
  hero = makeSoldier(1, heroGun),
  portrait = new T.PerspectiveCamera(32, aspect, 0.15, 12);
applyEnv(cover, renderer, false);
cover.add(hero, new T.HemisphereLight(0xe3edfb, 0xbfa27d, 1.24));
let key = new T.DirectionalLight(0xffe2bc, 2.5);
key.position.set(-3, 4, 2);
cover.add(key);
let rim = new T.DirectionalLight(0xffe1a9, 4);
rim.position.set(5, 2, -2);
cover.add(rim);
key.castShadow = true;
key.target.position.set(0, 1.28, 0);
cover.add(key.target);
Object.assign(key.shadow.camera, { near: 0.1, far: 12, left: -1, right: 1, top: 1, bottom: -1 });
key.shadow.camera.updateProjectionMatrix();
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.00025;
key.shadow.normalBias = 0.0028;
function menuScene(t, dt) {
  const { x, z, up, yaw } = world.view;
  cam.position.set(x, height(x, z) + up, z);
  cam.rotation.set(-0.047, yaw + 0.031 * sin(t * 0.115), 0, 'YXZ');
  cam.fov = 47;
  cam.updateProjectionMatrix();
  world.update(t, dt, cam, null);
  renderer.clear();
  drawScene();
  portrait.aspect = aspect;
  portrait.position.set(0, 1.39, 1.98);
  portrait.lookAt(0, 1.36, 0);
  portrait.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.206, 0, innerWidth, innerHeight);
  hero.rotation.y = PI + 0.63 + 0.05 * cos(t * 0.38);
  hero.userData.setRole?.(loadout.role || 0);
  hero.animate({ t, dt, ready: 1 });
  renderer.clearDepth();
  renderer.render(cover, portrait);
}
let ws = null,
  id = -1,
  state = null,
  me = null,
  seq = 0,
  history = [],
  stamp = 0,
  expected = -1,
  ping = 0;
let car = null,
  carFrom = null,
  lastVAngle = 0,
  actual = V(),
  zoom = 0,
  flash = 0,
  raise = 0,
  fall = 0,
  lag = 0,
  lastTime = 0,
  airborne = false,
  dropSpeed = 0,
  stride = 0,
  stepX = null,
  stepZ = 0,
  stepSpd = 0,
  bob = 0,
  dash = 0,
  lunge = 0,
  lungeV = 0,
  lurch = 0,
  lurchV = 0,
  shake = 0,
  wasThrowing = 0,
  nextPing = 0,
  error = '',
  timer;
// Tercera persona a pie: el soldado propio, dibujado y animado igual que lo ven los demás.
let onBack = (() => { try { return localStorage.getItem('c17.tercera') === '1'; } catch { return false; } })(),
  backK = 0, // 0 desde los ojos, 1 cámara al hombro
  tight = false,
  bodyShut = false,
  backBody = null;
const brushAt = {},
  sunTurn = new T.Quaternion();
let sunAt = 0,
  sunSeen = 1,
  sunNow = 1;
const backAt = V(),
  aimAt = V();
const camWas = V(),
  glide = V();
let glideT = 1,
  glideTime = 0.5;
let viewWas = 'eyes';
// Prismáticos: cuánto subieron (0 a 1), los míos y la máscara de adentro.
let largaU = 0,
  largaAt = 0,
  misLentes = null;
const visor10 = visor($('game'));
const fromBack = () => backK > 0.5 && !!backBody?.root.visible;
// Desde los ojos también se ve el cuerpo propio: el tronco, las piernas y los pies.
const ownEyes = () => settings.ownBody && !(backK > 0.02) && !!me && me.hp > 0 && me.vehicle < 0 && !(me.trip > 0) && !(me.ragdoll > 0) && !(me.ko > 0) && !ctl.downed;
const bodyGap = V(),
  bodyEye = V(),
  bodyTo = V();
let bodyFresh = true;
const seatGap = new T.Vector4(0, 0, 0, -1);
// Con la cámara ya puesta, el cuerpo se acomoda para que sus ojos queden donde está la vista, un poco atrás:
// así el pecho no tapa los pies al mirar para abajo. Los pies siguen apoyados donde pisan.
function wearBody(dt) {
  const root = backBody?.root;
  if (!root) return;
  const on = root.visible && !(backK > 0.02);
  root.userData.self(on);
  if (!on) return void (bodyFresh = true);
  root.userData.eyes(bodyEye);
  const lie = min(1, max(0, poseOf(me) - 1)),
    yaw = root.rotation.y,
    gone = 0.05 * lie - 0.05,
    ex = -0.03, // centrado debajo de la vista, aunque la cabeza se incline sobre la culata
    ez = bodyEye.z - gone;
  bodyTo.set(-(ex * cos(yaw) + ez * sin(yaw)), 0, -(-ex * sin(yaw) + ez * cos(yaw)));
  // Mientras se agacha, se para o se tira, el cuerpo va pegado a la vista: si queda atrás, las rodillas aparecen un
  // instante delante de la cámara y se ve un parpadeo.
  const pose = poseOf(me);
  if (Math.abs(pose - (wearBody.pose ?? pose)) > 1e-4 || pose % 1 > 0.001) wearBody.stick = 0.35;
  wearBody.pose = pose;
  wearBody.stick = max(0, (wearBody.stick || 0) - dt);
  bodyFresh ? bodyGap.copy(bodyTo) : bodyGap.lerp(bodyTo, 1 - Math.exp(-dt * (wearBody.stick > 0 ? 60 : 9)));
  bodyFresh = false;
  root.position.x = cam.position.x + bodyGap.x;
  root.position.z = cam.position.z + bodyGap.z;
}
function ownSoldier(dt) {
  const mine = ownEyes();
  if ((!(backK > 0.02) && !mine) || !me || me.hp <= 0) {
    if (backBody) backBody.root.visible = false;
    return null;
  }
  if (!backBody || backBody.team !== me.team) {
    if (backBody) scene.remove(backBody.root);
    const gun = rifle(),
      root = makeSoldier(me.team, gun, me.role || 0),
      shade = shadow(1.36, 1.21);
    root.userData.gun = gun;
    root.add(shade);
    shade.name = 'shade';
    root.userData.setQuirk?.(me.id);
    scene.add(root);
    backBody = { root, team: me.team, role: me.role || 0, fire: 0, crouch: 0, dead: 0, low: 1, tx: 0, tz: -1, shotAt: -9, stepAt: 0, reloading: false };
    if (drawGun.wrapping.worn) root.userData.bind?.();
    backAt.set(me.x, me.y, me.z);
  }
  // Sigue la posición prevista con la misma suavidad que los ojos: la cámara y el cuerpo van juntos.
  const to = V(me.x, me.y, me.z);
  to.distanceTo(backAt) > 3 ? backAt.copy(to) : backAt.lerp(to, 1 - Math.exp(-dt * 23));
  backBody.fire = max(backBody.fire, flash);
  // Al tirar, el arma ya está arriba: si no, el fuego salía del cañón todavía bajo, a la altura de las piernas.
  if (flash > 0.5) (backBody.shotAt = performance.now() * 0.001), (backBody.low *= 0.25);
  return backBody;
}
// Boca del arma propia en el mundo: la de primera persona o la del soldado si la cámara está atrás.
// El cuerpo propio que se está viendo desde afuera: a pie, o sentado en el vehículo.
const seenBody = () => (fromBack() ? backBody.root : car && selfRig?.visible && !selfRig.userData.mine ? selfRig : null);
// De dónde saltan las vainas en esa vista: del cajón del arma que tiene en las manos.
function ownPort() {
  const gun = seenBody()?.userData.gun;
  if (!gun) return null;
  gun.updateWorldMatrix(true, false);
  return gun.localToWorld(V(0.04, 0.05, -0.08));
}
// Prismáticos de otro soldado, o los míos vistos de afuera: las manos los llevan a los ojos.
function susLentes(o, p, ip, own, dt, near) {
  const u = (o.larga = own ? largaU : max(0, min(1, (o.larga || 0) + (p.larga && p.hp > 0 ? dt : -dt * 1.25) / SUBIR)));
  if (!(u > 0) || p.vehicle >= 0 || p.hp <= 0 || (own && !fromBack())) {
    if (o.lentes) o.lentes.visible = false;
    return null;
  }
  if (!o.lentes) scene.add((o.lentes = prismaticos()));
  const cara = o.root.userData.face;
  return enManos(o.lentes, cara.localToWorld(V(...OJOS)), ip, u, near);
}
// Los míos desde los ojos: se ven subir hasta que tapan la vista.
function misManos() {
  const ver = largaU > 0 && largaU <= MIRANDO && !car && !fromBack();
  if (ver && !misLentes) scene.add((misLentes = prismaticos()));
  if (misLentes) misLentes.visible = ver;
  return ver ? enLosOjos(misLentes, cam, largaU) : null;
}
function ownMuzzle() {
  const f = seenBody() && part(seenBody(), 'flash');
  if (!f) return fpToWorld(drawGun.muzzle);
  f.updateWorldMatrix(true, false);
  return f.getWorldPosition(V());
}
const others = new Map(),
  available = [[], []],
  carState = [];
// ---------- Armería ----------
// kit: lo elegido en la armería. El servidor lo monta al reaparecer o en la base, y el
// equipo real de cada uno llega en el estado (p.kit).
let puesto = 0, // accesorios que el servidor me montó de verdad (Liberation cobra la diferencia)
  kit = loadKit(),
  loadout = loadLoadout(),
  mounted = { ...loadout },
  worn = -1,
  shownGun = -1,
  swapTo = -1,
  swapT = 1;
fitKit(heroGun, gunKit(loadout.primary, kit));
equip(heroGun, loadout.primary);
function syncLoadout() {
  if (ws?.readyState === 1 && me)
    ws.send(JSON.stringify({ t: 'kit', kit, role: loadout.role, primary: loadout.primary, secondary: loadout.secondary }));
}
// Reglas propias del servidor donde estoy (null: ninguna). Lo prohibido se ve con candado; al salir vuelve lo de siempre.
let norma = null;
const VEDADO = { locked: 'No va en este servidor' };
// La que me dieron puesta porque no quedaba otra permitida no lleva candado, aunque pida más rango.
const dada = (o) => !!norma && o.type === 'gun' && (o.gun === loadout.primary || o.gun === loadout.secondary);
const oferta = (o) => (vetada(norma, o) ? VEDADO : o.type === 'role' || dada(o) ? null : progreso.oferta(o));
const elegir = (l) => {
  const r = progreso.permitir(kit, l, reglas).loadout;
  return norma ? cumplir(norma, kit, r).loadout : r;
};
const armory = buildArmory($('armory'), {
  // Desde un arsenal de campaña cada arma y pieza muestra además lo que cuesta.
  offer: (q) => {
    const r = oferta(q);
    if (!obrador?.enArsenal || r?.locked) return r;
    const c = obrador.precio(q);
    return c ? { ...r, cost: '■ ' + c } : r;
  },
  stamp: () => progreso.modo + progreso.tablas + progreso.rango() + JSON.stringify(norma) + (obrador?.enArsenal ? 'a' : ''),
  paint: (gun) => pintar(gun, miPintura()),
  onClose: () => (obrador?.salirArsenal(armoryPaid), (armoryPaid = false), deploy.returnFromArmory()),
  get: () => kit,
  getLoadout: () => loadout,
  set(k) {
    kit = k;
    guardarEquipo();
    fitKit(heroGun, gunKit(loadout.primary, k));
    equip(heroGun, loadout.primary);
    syncLoadout();
  },
  setLoadout(l) {
    loadout = elegir(l);
    guardarEquipo();
    if (state) warmGuns();
    fitKit(heroGun, gunKit(loadout.primary, kit));
    equip(heroGun, loadout.primary);
    syncLoadout();
    deploy?.refresh();
  },
  note: () =>
    obrador?.enArsenal
      ? obrador.notaArsenal()
      : !state || !me
      ? 'En la práctica con bots podés probar todo, sin candados'
      : me.kit === gunKit(me.gun, kit) && mounted.primary === loadout.primary && mounted.secondary === loadout.secondary
        ? me.gun === 5
          ? 'El cuchillo no lleva accesorios'
          : me.gun === 8
            ? 'TP-8 con mira 4× fija'
            : 'Equipado'
        : 'Se monta al reaparecer o al volver a tu base',
  click: (on) => audio.attach(on),
  pause: () => {
    rest();
    document.exitPointerLock?.();
  },
});
$('armoryDone').addEventListener('click', () => (armoryPaid = true), true);
$('armoryOpen').onclick = $('openArmory').onclick = () => armory.open();
// ---------- Rangos y equipo de cada situación ----------
// Hay tres equipos guardados por separado: el de siempre (limitado por el rango permanente), el de la práctica
// libre (sin candados) y el de una partida de Liberation, que arranca pelado y no se guarda.
let reglas = 'permanente',
  tablero = null;
// Pintura elegida para mis armas (solo se ve: no cambia nada).
const miPintura = () => (progreso.tiene(progreso.perfil.puesto.pintura) ? progreso.perfil.puesto.pintura : '');
const pinturaDe = (pid) => (pid === id ? miPintura() : placas.get(pid)?.pintura || '');
function guardarEquipo() {
  if (norma) return; // con reglas ajenas, lo elegido vale solo ahí
  if (reglas === 'permanente') saveKit(kit), saveLoadout(loadout);
  else if (reglas === 'libre') write('equipo.libre', JSON.stringify({ kit, loadout }));
}
function vestir(k, l) {
  kit = k;
  loadout = l;
  fitKit(heroGun, gunKit(loadout.primary, kit));
  equip(heroGun, loadout.primary);
  pintar(heroGun, miPintura());
  if (state) warmGuns();
  armory.refresh();
  deploy.refresh();
}
// Pasa al equipo que corresponde a estas reglas y devuelve qué hubo que cambiar. dado: el que ya tenía en esta
// misma partida, si se volvió a conectar.
function ponerNorma(n) {
  norma = n;
  verDeAtras();
}
function usarEquipo(modo, dado) {
  reglas = modo;
  let k = loadKit(),
    l = loadLoadout();
  if (modo === 'libre')
    try {
      const o = JSON.parse(read('equipo.libre'));
      if (o) (k = cleanKit(o.kit)), (l = cleanLoadout(o.loadout));
    } catch {}
  if (dado) (k = cleanKit(dado.kit)), (l = cleanLoadout(dado));
  const r = progreso.permitir(k, l, modo, modo === 'partida' && !dado ? 1 : undefined);
  // Lo que ya estaba guardado y ahora pide rango: queda para la práctica, y acá pasa a lo más parecido.
  if (modo === 'permanente' && r.cambios.length) {
    if (!read('equipo.libre')) write('equipo.libre', JSON.stringify({ kit: k, loadout: l }));
    saveKit(r.kit);
    saveLoadout(r.loadout);
  }
  const van = norma ? cumplir(norma, r.kit, r.loadout) : r;
  vestir(van.kit, van.loadout);
  return r.cambios;
}
// Despliegue: clase y escuadrón. Se abre sola al entrar y al caer.
let deathSeen = -1;
// Cuerpo propio cuando una explosión me despide: se ve volar desde atrás antes del despliegue.
let selfBody = null,
  selfBodyAt = 0,
  blownSince = 0;
const deathCam = { pos: V(), look: V(), back: V(), ready: false };
// Cómo estaba tirado mi cuerpo hace un instante, para que lo que venga siga desde ahí.
const lastLying = { at: -1e9, k: 0, fall: 0, yaw: 0 };
// m: explosión (fling) o remate (finish, con la dirección del tiro).
function selfFling(m) {
  if (!me) return;
  if (!selfBody || selfBody.userData.team !== me.team) {
    if (selfBody) store(selfBody, selfBody.userData.team);
    selfBody = fetchSoldier(me.team, me.role || 0);
    selfBody.getObjectByName('shade').visible = false;
    selfBody.userData.team = me.team;
  }
  selfBody.userData.setRole?.(me.role || 0);
  const gun = selfBody.userData.gun;
  if (gun) (fitKit(gun, me.kit), equip(gun, me.gun), pintar(gun, miPintura()));
  drop(selfBody);
  selfBody.position.set(me.x, me.y, me.z);
  const wasDown = performance.now() - lastLying.at < 900 && lastLying.k > 0.05;
  selfBody.rotation.set(0, wasDown ? lastLying.yaw : ctl.yaw, 0);
  if (wasDown) {
    layDown(selfBody, { x: me.x, y: me.y, z: me.z, yaw: lastLying.yaw }, lastLying.k);
    selfBody.userData.setQuirk?.(id);
    selfBody.animate({ t: lastLying.t, dt: 0.016, down: lastLying.k, fall: lastLying.fall });
  } else selfBody.animate({ t: 0, dt: 0.016, crouch: me.crouch ? 1 : 0, prone: me.prone ? 1 : 0, pitch: ctl.pitch, low: 0 });
  selfBody.visible = true;
  scene.add(selfBody);
  if (m.kind === 'finish') slump(selfBody, m.dx, m.dy, m.dz, m.seed);
  else fling(selfBody, m.x, m.y, m.z, m.s, m.seed);
  selfBodyAt = performance.now();
  // La cámara arranca donde estaban los ojos y se aleja por detrás del cuerpo.
  deathCam.pos.copy(cam.position);
  deathCam.back.set(Math.sin(ctl.yaw), 0, Math.cos(ctl.yaw));
  deathCam.look.set(me.x, me.y + 1, me.z);
  deathCam.ready = true;
}
function clearSelfBody() {
  if (!selfBody) return;
  if (selfBody.parent) bodies.leave(selfBody, selfBody.userData.team);
  selfBody = null;
  deathCam.ready = false;
}
const deploy = buildDeploy({
  customize: (slot) => armory.open(slot),
  closed: () => { if (armory.isOpen) armory.close(); },
  getLoadout: () => loadout,
  setLoadout(l) {
    loadout = elegir(l);
    guardarEquipo();
    if (state) warmGuns();
    fitKit(heroGun, gunKit(loadout.primary, kit));
    equip(heroGun, loadout.primary);
    syncLoadout();
    armory.refresh();
  },
  mounted: () => mounted,
  me: () => me,
  state: () => state,
  offer: oferta,
  // Vivo y en Liberation, el equipo se cambia en un arsenal. aviso: además lo dice.
  soloArsenal: (aviso) => (aviso && (audio.empty(0), deploy.toast('EL EQUIPO SE CAMBIA EN UN ARSENAL  ·  HAY UNO EN LA BASE', 'spot')), !!coast && !!state && me?.hp > 0),
  sinGranadas: () => !!norma?.granadas,
  squad: (squad) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'squad', squad })),
  click: (on) => audio.attach(on),
  pause: () => {
    rest();
    document.exitPointerLock?.();
    $('mapPanel').hidden = true;
  },
  lock: () => state && me?.hp > 0 && lock(),
});
const openDeploy = $('openDeploy');
if (openDeploy)
  openDeploy.onclick = () => {
    $('dialog').hidden = true;
    deploy.open('menu');
  };
ctl.onLaser = () => {
  if (me && me.kit & (LASER | LIGHT) && me.hp > 0) audio.laserToggle();
};
// Soldado listo para usar: del depósito, o uno nuevo si no queda.
function fetchSoldier(team, role) {
  let root = available[team].pop();
  if (!root) {
    const gun = rifle();
    root = makeSoldier(team, gun, role);
    root.userData.gun = gun;
    const shade = shadow(1.36, 1.21);
    root.add(shade);
    shade.name = 'shade';
  }
  root.userData.setRole?.(role);
  return root;
}
function store(root, team) {
  drop(root);
  root.removeFromParent();
  root.userData.wash?.();
  root.userData.face?.scale.setScalar(1);
  available[team].push(root);
}
const bodies = makeBodies(store);
function discard(o) {
  // Se fue de la partida (o cambió de bando) estando muerto: el cuerpo se queda.
  if (o.wasDead && o.root.visible && o.root.parent && !o.left) bodies.leave(o.root, o.team);
  else store(o.root, o.team);
}
// El que está por reaparecer deja su cuerpo y toma otro.
function leaveBody(o, p) {
  const seen = o.root.visible;
  o.left = true;
  if (!seen) return;
  // Nadie queda muerto de pie: si no llegó a caer (murió recién, o se perdió el aviso), el cuerpo se afloja ahora.
  if (!ragdollOf(o.root) && max(o.lie || 0, o.dead) < 0.98) slump(o.root, sin(p.yaw), 0, cos(p.yaw), p.id * 977 + 13);
  bodies.leave(o.root, o.team);
  o.root = fetchSoldier(o.team, p.role || 0);
  o.root.userData.setQuirk?.(p.id);
  o.root.visible = false;
  o.root.position.set(p.x, p.y, p.z);
  scene.add(o.root);
  o.beam = o.beamKit = undefined;
}
function leave(msg = '') {
  let socket = ws;
  ws = null;
  clearTrail();
  if (socket) {
    socket.onmessage = socket.onclose = socket.onerror = null;
    socket.close();
  }
  clearTimeout(timer);
  rest();
  wipe();
  document.exitPointerLock?.();
  id = -1;
  state = me = car = carFrom = null;
  roster.clear();
  snaps.length = 0;
  ends.clear();
  clock = null;
  history = [];
  seq = 0;
  expected = -1;
  ping = 0;
  carState.length = 0;
  zoom = flash = fall = lag = 0;
  progreso.salir();
  tablero?.fuera();
  if (reglas !== 'permanente' || norma) ponerNorma(null), usarEquipo('permanente');
  bodies.clear();
  others.forEach((o) => ((o.wasDead = false), discard(o)));
  if (backBody) backBody.root.visible = false;
  backK = 0;
  others.clear();
  hideHands();
  hideCabin();
  for (let m of vehicles) m.visible = false;
  fx.clear();
  wrecks.clear();
  rockets.clear();
  lasers.clear();
  worn = -1;
  shownGun = swapTo = -1;
  swapT = 1;
  mounted = { ...loadout };
  scopeView = 0;
  for (const mesh of grenadeMeshes.values()) scene.remove(mesh);
  grenadeMeshes.clear();
  shake = 0;
  deploy.close();
  deploy.clearPanel();
  deathSeen = -1;
  $('menu').hidden = false;
  $('game').hidden = $('dialog').hidden = $('mapPanel').hidden = true;
  $('enter').disabled = false;
  $('status').textContent = msg;
  audio.soundStep(0, false, false);
  audio.silence();
}
// ---------- Reportar un error ----------
let frozenShot = '';
// Lo que se ve en el juego, sin los botones. Hay que dibujar y copiar en el mismo instante.
function snapshot() {
  try {
    match(lastTime * 0.001, 0.001);
    const from = renderer.domElement,
      k = min(1, 1100 / from.width),
      to = document.createElement('canvas');
    to.width = Math.round(from.width * k);
    to.height = Math.round(from.height * k);
    to.getContext('2d').drawImage(from, 0, 0, to.width, to.height);
    return to.toDataURL('image/jpeg', 0.74);
  } catch (e) {
    return noteError(e.stack || e), '';
  }
}
const ritmo = { cpu: 0, cuadro: 0, peor: 0, dibujos: 0 };
function reportInfo() {
  const gl = renderer.getContext(),
    dbg = gl.getExtension('WEBGL_debug_renderer_info'),
    out = { video: String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), calidad: (scant() ? 'MUY BAJA' : ['BAJA', 'MEDIA', 'ALTA', 'ULTRA'][tier]) + (settings.quality === -1 ? ' (auto, alivio ' + relief + ')' : ''), mapa: mapId, modo: 'Menú' };
  if (!state || !me) return out;
  // Cuánto del cuadro se va en el procesador: dice si hay que aliviar cuentas o píxeles en ese teléfono.
  if (ritmo.cuadro) out.ritmo = 'procesador ' + ritmo.cpu.toFixed(0) + ' de ' + ritmo.cuadro.toFixed(0) + ' ms, ' + ritmo.dibujos + ' dibujos, peor ' + ritmo.peor.toFixed(0);
  const [mm, ss] = $('clock').textContent.split(':').map(Number);
  return {
    ...out,
    modo: ws?.practice ? 'Contra bots' : ws?.online ? (ws.hall ? 'Internet, anfitrión' : 'Internet, invitado') : lanAt ? 'Wifi, anfitrión' : 'Wifi, invitado',
    x: me.x,
    y: me.y,
    z: me.z,
    giro: me.yaw,
    vida: Math.round(me.hp),
    ping: ws?.practice ? null : ping || null,
    minuto: 15 - (mm + ss / 60) || null,
    arma: weaponOf(me.gun, me.kit).name,
    vehiculo: me.vehicle >= 0 ? $('carName').textContent + ', asiento ' + (me.seat + 1) : '',
    postura: (me.hp <= 0 ? 'caído' : me.vehicle >= 0 ? 'en vehículo' : me.prone ? 'cuerpo a tierra' : me.crouch ? 'agachado' : 'de pie') + (backK > 0.5 ? ', tercera persona' : ''),
  };
}
$('build').textContent = VERSION;
$('reportPause').onclick = () => openReport({ shot: frozenShot, info: reportInfo });
$('reportMenu').onclick = () => openReport({ shot: '', info: reportInfo });
addEventListener('load', () => setTimeout(flushReports, 4000));
function pause() {
  if (!$('dialog').hidden) {
    $('back').click();
    return;
  }
  rest();
  document.exitPointerLock?.();
  $('mapPanel').hidden = true;
  $('dialog').hidden = false;
  $('lobbyInfo').hidden = !!state;
  const own = state && ws?.hall && ws.room;
  $('lanInfo').hidden = !(state && (lanAt || own));
  $('lanInfo').textContent = own ? 'SOS EL ANFITRIÓN  ·  «' + own.name + '»' + (own.key ? '  ·  CON CONTRASEÑA' : '') + '  ·  SI SALÍS, SE CIERRA PARA TODOS' : 'PARTIDA EN TU WIFI  ·  DIRECCIÓN ' + lanAt;
  $('disconnect').hidden = !state;
  $('back').textContent = state ? 'CONTINUAR' : 'VOLVER';
  // En partida: cómo va, en lugar del manual.
  const playing = !!(state && me);
  $('dialog').classList.toggle('ingame', playing);
  $('matchCard').hidden = !playing;
  document.querySelector('#dialog h2').textContent = playing ? 'PAUSA' : 'CONTROL DEL VALLE';
  $('dialogKind').textContent = playing ? ' PARTIDA EN CURSO' : ' MANUAL DE CAMPO';
  $('reportPause').hidden = !playing;
  // En Liberation el equipo se cambia en un arsenal, no desde la pausa.
  $('openArmory').hidden = playing && !!coast;
  $('openDeploy').textContent = playing && coast ? 'ESCUADRÓN' : 'CLASE · ESCUADRÓN';
  frozenShot = playing ? snapshot() : '';
  if (playing) refreshCard();
}
function refreshCard() {
  if ($('dialog').hidden || !state || !me) return;
  $('matchCard').innerHTML = matchCard(state, me);
  setTimeout(refreshCard, 500);
}
// Botón "atrás" del celular (lo llama GameActivity.java) y Escape con la pausa abierta: cierra lo que esté
// abierto, de lo más nuevo a lo más viejo; si no hay nada, abre la pausa. Devuelve false en el menú pelado.
function goBack() {
  if (!$('boot').hidden) return false;
  const seen = (e) => e && !e.hidden && e.getClientRects().length > 0,
    press = (sel) => {
      const b = document.querySelector(sel);
      return seen(b) && (b.click(), true);
    };
  if (isReporting()) return closeReport(), true;
  if (tablero.atras()) return true;
  if (press('#layoutEdit [data-do="cancel"]') || press('#practiceSetup .psBack') || press('#lan .back') || press('#srv .back') || press('#settingsDone') || press('#controlsDone')) return true;
  if (armory.isOpen || seen($('deploy')) || document.body.classList.contains('devOpen')) {
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return true;
  }
  if (!$('mapPanel').hidden) return ($('mapPanel').hidden = true);
  if (!state && $('dialog').hidden) return false;
  pause();
  return true;
}
window.cotaAtras = goBack;
document.addEventListener('keydown', (e) => {
  if (e.code === 'F8' && !e.repeat && state && !isReporting()) {
    e.preventDefault();
    if ($('dialog').hidden) pause();
    return $('reportPause').click();
  }
  if (e.code === 'Escape' && !e.repeat && !$('dialog').hidden && !isReporting() && $('settings').hidden && $('controlsModal').hidden && !e.defaultPrevented) e.preventDefault(), e.stopImmediatePropagation(), $('back').click();
});
// En práctica la pausa frena la partida de verdad: no hay nadie más esperando.
const frozen = () => !!ws?.practice && !($('dialog').hidden && $('settings').hidden && $('controlsModal').hidden);
// De vuelta de otra aplicación: la partida de práctica sigue donde estaba.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state) return;
  stamp = performance.now();
  lag = 0;
});
bind(pause);
$('pause').onclick = $('guide').onclick = pause;
$('disconnect').onclick = () => leave();
$('back').onclick = () => {
  $('dialog').hidden = true;
  if (state) lock();
};
// Ajustes, Controles y Armería: paneles modales con sonido de interfaz.
function openControls() {
  audio.bootSound();
  audio.uiOpen();
  rest();
  document.exitPointerLock?.();
  const useTouch = !!touch;
  $('ctlPc').hidden = useTouch;
  $('ctlTouch').hidden = !useTouch;
  for (const el of document.querySelectorAll('.ctlTab'))
    el.classList.toggle('active', el.dataset.tab === (useTouch ? 'touch' : 'pc'));
  $('controlsModal').hidden = false;
}
$('controlsOpen').onclick = $('openControls').onclick = openControls;
// En el celular, mover los botones se abre desde la pausa y desde CONTROLES, no solo desde AJUSTES.
$('openLayout').hidden = $('ctlLayout').hidden = !touch || !window.CSS?.supports?.('translate', '1px');
$('openLayout').onclick = $('ctlLayout').onclick = () => editLayout();
$('controlsDone').onclick = () => {
  audio.uiClick();
  if (esperando) (esperando = null), pintaTeclas();
  $('controlsModal').hidden = true;
};
for (const tab of document.querySelectorAll('.ctlTab')) {
  tab.onclick = () => {
    audio.uiClick();
    const isPc = tab.dataset.tab === 'pc';
    $('ctlPc').hidden = !isPc;
    $('ctlTouch').hidden = isPc;
    for (const el of document.querySelectorAll('.ctlTab')) el.classList.toggle('active', el === tab);
  };
}
// Cambiar teclas (PC): se toca la de la lista y se aprieta la nueva.
let esperando = null;
function pintaTeclas() {
  for (const k of document.querySelectorAll('#ctlPc kbd[data-k]')) {
    const espera = k.dataset.k === esperando;
    k.textContent = espera ? '?' : nombreTecla(deAccion(k.dataset.k));
    k.classList.toggle('espera', espera);
    k.classList.toggle('mia', deAccion(k.dataset.k) !== k.dataset.k);
    k.tabIndex = 0;
    k.setAttribute('role', 'button');
  }
  $('ctlHint').firstElementChild.textContent = esperando ? 'Apretá la tecla nueva. Esc cancela.' : 'Tocá una tecla de la lista para cambiarla.';
  $('teclasFabrica').hidden = !cambiada();
}
$('ctlPc').addEventListener('click', (e) => {
  const k = e.target.closest?.('kbd[data-k]');
  if (!k) return;
  audio.uiClick();
  esperando = esperando === k.dataset.k ? null : k.dataset.k;
  pintaTeclas();
});
addEventListener('keydown', (e) => {
  if ($('controlsModal').hidden) return void (esperando = null);
  const k = !esperando && (e.code === 'Enter' || e.code === 'Space') && document.activeElement?.closest?.('kbd[data-k]');
  if (!esperando && !k) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (k) esperando = k.dataset.k;
  else if (e.code === 'Escape') esperando = null;
  else if (elegirTecla(esperando, e.code)) (esperando = null), audio.uiClick();
  else return void ($('ctlHint').firstElementChild.textContent = 'Esa tecla no se puede usar. Probá con otra.');
  pintaTeclas();
}, true);
$('teclasFabrica').onclick = () => (audio.uiClick(), deFabrica(), (esperando = null), pintaTeclas());
$('ctlQue').textContent = touch ? 'MOVER BOTONES' : 'CAMBIAR TECLAS';
if (touch) $('controlsOpen').querySelector('path').setAttribute('d', 'M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3');
pintaTeclas();
function openSettings() {
  audio.bootSound();
  audio.uiOpen();
  rest();
  document.exitPointerLock?.();
  $('settings').hidden = false;
  // Qué bus de sonido quedó andando en este equipo (limitador o respaldo).
  const mode = $('audioMode');
  if (mode) {
    mode.textContent = audio.audioMode();
    setTimeout(() => (mode.textContent = audio.audioMode()), 700);
  }
}
if (touch) watchLayout();
buildPanel($('settings'), touch, () => {
  audio.uiClick();
  $('settings').hidden = true;
});
$('gear').onclick = $('openSettings').onclick = openSettings;
onChange((s, key) => {
  if (!key || key === 'scale') resize();
  if (!key || ['quality', 'sens', 'grass', 'effects', 'reach', 'autoRes', 'shadows'].includes(key)) applyGraphics();
  if (!key || key === 'shadows' || key === 'quality' || key === 'sens') {
    const on = s.shadows > 0 && !scant();
    if (renderer.shadowMap.enabled !== on) {
      renderer.shadowMap.enabled = on;
      scene.traverse((o) => o.material && ([].concat(o.material).forEach((m) => (m.needsUpdate = true))));
    }
  }
  document.documentElement.style.setProperty('--joy', s.joy);
  document.documentElement.style.setProperty('--btn', s.buttons);
  // En el celular los datos arrancan más chicos: la pantalla ya lleva los botones.
  document.documentElement.style.setProperty('--uiS', ((touch ? 0.74 : 0.82) * s.uiSize).toFixed(3));
  document.documentElement.style.setProperty('--aimS', s.aimSize);
  document.documentElement.style.setProperty('--hitS', s.hitSize);
  $('net').style.visibility = s.showNet ? '' : 'hidden';
  $('fps').hidden = !s.showFps;
  audio.volumes(s);
  if (!key || key === 'blood') {
    fx.gore.on = s.blood;
    if (!s.blood) for (const root of [...[...others.values()].map((o) => o.root), ...bodies.list.map((b) => b.root)]) root.userData.wash?.();
  }
});
$('sound').onclick = () => {
  const on = audio.toggle();
  $('sound').classList.toggle('mute', !on);
  audio.beep(on);
};
$('name').value = read('name') || 'Lince ' + (10 + Math.floor(Math.random() * 90));
// El nombre es único y se elige en su propia pantalla (nombre.js), la primera vez o con CAMBIAR. Se propone el que ya
// usaba en este equipo o, si no tenía, el de Google Play Juegos.
const elegirNombre = (luego) => {
  const era = /^Lince \d\d$/.test($('name').value) ? '' : $('name').value;
  pedirNombre(era || String(nube.estado().jugador || ''), luego);
};
$('name').onclick = $('nameEdit').onclick = () => elegirNombre();
$('server').value = location.host ? (location.pathname.startsWith('/j/')?location.origin+location.pathname:location.host) : read('host')||'';
if(window.cotaPC && online()){
  const pc=window.cotaPC;
  const menu=document.createElement('div');
  menu.style.cssText='grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap';
  $('join').append(menu);
  function button(label,fn){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='background:#222e27;color:#fff;padding:8px 11px;border:1px solid #88978e;font:inherit;cursor:pointer';
    b.onclick=fn;menu.append(b);return b;
  }
  function resetRoom(){
    menu.replaceChildren();
    for(const mode of ['online','lan'])button(mode==='online'?'CREAR POR INTERNET':'CREAR EN LAN',async()=>{
      menu.replaceChildren();$('status').textContent='Abriendo sala…';
      const room=await pc.host(mode, mapId);
      if(room.error){$('status').textContent=room.error;resetRoom();return}
      $('server').value=room.local;
      const copy=async()=>{await pc.copy(0);$('status').textContent='Invitación copiada. Compartila con tu equipo.'};
      button('COPIAR INVITACIÓN',copy);
      button('CERRAR SALA',async()=>{await pc.stop();$('server').value='';$('status').textContent='Sala cerrada';resetRoom()});
      await copy();
    });
  }
  resetRoom();pc.onEnd(msg=>{$('status').textContent=msg;resetRoom()});
}
// En línea: apagado hasta tener servidor propio (se prende desde el panel de desarrollo).
const NET = online();
document.body.classList.toggle('offline', !NET);
if (NET) $('netTag').textContent = 'JcJ';
else $('practice').textContent = 'JUGAR CON BOTS';
function endpoint(raw) {
  raw = raw.trim().replace(/^http/i, 'ws');
  if (!raw) throw Error('Ingresá la IP del servidor. Tocá ? para ver cómo conectarte.');
  let own = /^wss?:\/\//i.test(raw),
    prefix = location.protocol === 'https:' ? 'wss://' : 'ws://';
  let url = new URL(own ? raw : prefix + raw);
  if (!url.host || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && !/^\/j\/[\w-]{16,64}$/.test(url.pathname)))
    throw Error();
  if (!own && !url.port && url.protocol === 'ws:' && !location.host) url.port = '8787';
  return url.href;
}
$('join').onsubmit = (e) => {e.preventDefault(); NET ? connect(false) : $('practice').click()};
// Práctica: primero se eligen las tropas y la dificultad de los bots.
$('practice').onclick=()=>{
  if (!$('name').value.trim()) { $('status').textContent = 'Elegí un nombre.'; return; }
  if (!unlocked()) preparar(hiloPractica, mapId);
  openPracticeSetup((bots)=>bots.map && bots.map!==mapId ? changeMap(bots.map,{name:$('name').value.trim(),bots}) : connect(true,bots));
};
// Mismo wifi: uno crea la partida y los demás la encuentran.
const lanUp = lanReady().then((ok) => ($('lanOpen').hidden = !ok));
$('lanOpen').onclick = () => {
  if (!$('name').value.trim()) { $('status').textContent = 'Elegí un nombre.'; return; }
  const name = $('name').value.trim();
  openLan({
    create: () => openPracticeSetup((bots) => (bots.map && bots.map !== mapId ? changeMap(bots.map, { name, bots, lan: 'host' }) : hostLan(bots)), 'lan'),
    join: (url) => connect(false, null, url),
  });
};
// Por internet: la lista de partidas de otros jugadores, o la propia. Cada uno puede ser anfitrión.
$('onlineOpen').hidden = $('jugarYa').hidden = !canPlayOnline();
// Con una sola persona no se muestra: desanima más de lo que informa.
if (canPlayOnline()) contarme((n) => (($('enLinea').hidden = n < 2), ($('enLinea').lastChild.textContent = n.toLocaleString('es-AR') + ' EN LÍNEA')));
const roomActs = {
  create: (host) => goOnline(host.map, { host }),
  join: (visit) => goOnline(visit.map, { visit }),
  cancel: () => (leave(), browse()),
};
const browse = (say) => openServers(roomActs, say);
$('onlineOpen').onclick = () => {
  if (vieja()) return avisar();
  if (!registrado()) return elegirNombre(browse);
  if (!$('name').value.trim()) { $('status').textContent = 'Elegí un nombre.'; return; }
  browse();
};
// JUGAR AHORA: derecho a la partida con más gente. Abajo del título dice cuál es antes de tocarlo.
if (canPlayOnline())
  watchBest(
    () => !$('menu').hidden && !ws,
    (r) => ($('yaDonde').textContent = r ? r.name.toUpperCase() + '  ·  ' + describe(r) : r === null ? 'SERVIDORES EN MANTENIMIENTO' : 'SIN CONEXIÓN CON LOS SERVIDORES'),
  );
$('jugarYa').onclick = async () => {
  const b = $('jugarYa');
  if (b.classList.contains('busca') || ws) return;
  if (vieja()) return avisar();
  if (!registrado()) return elegirNombre(() => b.click());
  if (!$('name').value.trim()) { $('status').textContent = 'Elegí un nombre.'; return; }
  audio.bootSound();
  b.classList.add('busca');
  try {
    if (!(await playNow(roomActs))) browse();
  } catch (e) {
    browse(e.message);
  }
  b.classList.remove('busca');
};
// Anuncio del dueño del juego: a la vista unos segundos, sin tapar la mira.
function announce(text) {
  const box = document.createElement('div');
  box.id = 'anuncio';
  box.innerHTML = '<b>ANUNCIO</b><span></span>';
  box.lastChild.textContent = text;
  document.getElementById('anuncio')?.remove();
  $('game').append(box);
  setTimeout(() => box.remove(), 9000);
}
// lan: { host: ajustes de la partida } o { visit: a cuál entrar }. Si es en otro mapa, primero se carga ese.
function goOnline(map, lan) {
  const name = $('name').value.trim();
  map && map !== mapId ? changeMap(map, { name, lan }) : connect(false, null, lan);
}
async function hostLan(bots) {
  $('status').textContent = 'Abriendo la partida…';
  try {
    await lanUp;
    await readyMap();
  } catch (e) {
    return void ($('status').textContent = e.message);
  }
  connect(false, bots, 'host');
}
// En línea con bots: se eligen tropas y dificultad, y los bots completan la sala. Decide quien
// entra primero; los demás se suman y cada uno reemplaza a un bot.
$('withBots').onclick = () => {
  if (!$('name').value.trim()) { $('status').textContent = 'Elegí un nombre.'; return; }
  if (!$('server').value.trim()) {
    $('status').textContent = window.cotaPC ? 'Primero creá la sala con CREAR POR INTERNET.' : 'Pegá la dirección de la sala en SERVIDOR.';
    $('server').focus();
    return;
  }
  openPracticeSetup((bots) => connect(false, bots), true);
};
// Cambiar de mapa recarga la página; `then` dice qué hacer al volver (práctica o reconectar).
function changeMap(map, then) {
  write('map', map);
  try {
    then ? sessionStorage.setItem('c17.then', JSON.stringify(then)) : sessionStorage.removeItem('c17.then');
  } catch {}
  $('boot').hidden = false;
  setTimeout(() => location.reload(), 60);
}
function resumeAfterMap() {
  let then = null;
  try {
    then = JSON.parse(sessionStorage.getItem('c17.then') || 'null');
    sessionStorage.removeItem('c17.then');
  } catch {}
  if (!then) return;
  $('name').value = then.name || $('name').value;
  if (then.lan) return then.lan === 'host' ? hostLan(then.bots) : connect(false, then.bots, then.lan);
  if (then.addr !== undefined) $('server').value = then.addr;
  connect(!!then.bots && then.addr === undefined, then.bots);
}
$('mapName').textContent = MAPS[mapId].title;
if (coast) for (const e of document.querySelectorAll('#menu p, #cover p, #lobby p, p')) if (e.textContent.includes('Tres posiciones')) e.innerHTML = e.innerHTML.replace('Tres posiciones', 'Trece sectores');
document.querySelector('.mapfooter').firstChild.data = MAPS[mapId].title + ' \u00a0 / \u00a0 ' + (MAPS[mapId].size || '820 × 574 m') + ' \u00a0 · \u00a0 TOCÁ PARA CERRAR';
$('mapSwap').onclick = () => changeMap(Object.keys(MAPS)[(Object.keys(MAPS).indexOf(mapId) + 1) % Object.keys(MAPS).length]);
// Sala con bots en la que estoy (la manda el servidor al entrar).
let room = null,
  lanAt = ''; // si soy el anfitrión, la dirección para el que no me encuentra
// lan: 'host' abre la sala en este equipo; una dirección ws://… entra a la de otro.
function connect(solo,bots,lan){
  if (ws || (!solo && !NET && !lan)) return;
  let name = $('name').value.trim(),
    addr = $('server').value.trim(),
    url;
  if (!name) {
    $('status').textContent = 'Elegí un nombre.';
    return;
  }
  const web = lan && typeof lan === 'object' ? lan : null;
  try {
    lanAt = '';
    INTERP = web?.visit ? (web.visit.url ? 0.13 : 0.15) : 0.1;
    if (web) (ws = web.host ? hostOnline(web.host) : enterRoom(web.visit)), (bots = null);
    else if (lan === 'host') ({ socket: ws, at: lanAt } = hostRoom(name, bots));
    else ws = solo ? practice(acts.step, unlocked() ? {} : { codigo: hiloPractica, mapa: mapId }) : new WebSocket(lan || endpoint(addr));
  } catch (err) {
    if (lan) return void ($('status').textContent = err.message || 'No se pudo abrir la partida.');
    $('status').textContent = addr ? 'Dirección inválida. Ingresá IP:puerto o wss://servidor.' : err.message;
    return;
  }
  audio.bootSound();
  usarEquipo(solo && !bots?.bloqueos ? 'libre' : coast ? 'partida' : 'permanente');
  $('enter').disabled = true;
  $('status').textContent = 'Conectando al servidor…';
  error = '';
  timer = setTimeout(() => (web ? ((late = true), ws?.onclose?.('No hubo respuesta a tiempo.')) : leave('Sin respuesta. Revisá la dirección y la red.')), web ? 45000 : 20000);
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, kit, role: loadout.role, primary: loadout.primary, secondary: loadout.secondary, ...(bots ? { bots } : {}), ...progreso.pase(), ...(web ? { e: touch ? 'cel' : 'pc' } : {}), ...(ws.official ? { marca: deviceMark, ...paseDeNombre() } : {}) }));
  let faults = 0,
    late = false,
    inside = false;
  const far = web?.visit?.url; // servidor oficial: se cuenta si entró o no
  const take = (e) => {
    let m;
    try {
      m = readMessage(e.data, roster);
    } catch {
      return;
    }
    // Lo que viene de otro equipo se revisa antes de usarlo.
    if (!solo) {
      const text = typeof e.data === 'string';
      if (text) saneRoster(roster);
      m = sane(m, !text);
    }
    if (!m) return;
    window.__hook?.(m);
    if (m.t === 'welcome' && !solo && m.map && m.map !== mapId && MAPS[m.map]) {
      // La sala usa otro mapa: se carga ese y se vuelve a entrar solo.
      $('status').textContent = 'Cargando ' + MAPS[m.map].title + '…';
      if (web?.host || web?.visit.again) return ws.onclose('El anfitrión está en otro mapa.');
      if (web) web.visit.again = true;
      return changeMap(m.map, lan ? { name, bots: web ? null : bots, lan } : { name, addr, bots });
    }
    if (m.t === 'welcome') {
      load(m);
      obrador?.olvidar();
      world.mend();
      for (const b of new Set(solids.filter((q) => q.fallen && q.soft).map((q) => q.soft[0]))) world.smash(b);
      world.glass();
      id = m.id;
      closeServers();
      if (far && !inside) entered();
      inside = true;
      write('name', name);
      if(!solo && !lan) write('host', addr);
      if (web?.host) setTimeout(() => deploy.toast('SERVIDOR ABIERTO  ·  «' + ws?.room?.name + '» YA ESTÁ EN LA LISTA', 'spot'), 3600);
      if (lan === 'host') setTimeout(() => deploy.toast('PARTIDA ABIERTA EN TU WIFI  ·  TUS AMIGOS YA LA VEN', 'spot'), 3600);
      const prog = progreso.entrar(m);
      // Las reglas las dice el servidor; si volvió a la misma partida de Liberation, recupera también el equipo.
      const suya = limpiaNorma(m.norma);
      ponerNorma(suya);
      if (suya || prog.modo !== reglas || prog.kit !== undefined) usarEquipo(prog.modo, prog.kit !== undefined ? prog : null);
      if (suya) setTimeout(() => ws && deploy.toast(carteles(suya).join('  ·  '), 'spot'), 4200);
      room = solo ? null : m.room || null;
      if (room) setTimeout(() => deploy.toast(room.n + ' VS ' + room.n + '  ·  BOTS ' + ['RECLUTA', 'SOLDADO', 'VETERANO'][room.level], 'spot'), 1200);
      else if (bots && !solo) setTimeout(() => deploy.toast('LA SALA YA ESTABA ABIERTA SIN BOTS', 'spot'), 1200);
    }
    if (m.t === 'loadout') {
      mounted = cleanLoadout(m);
      puesto = m.kit || 0;
      armory.refresh();
      deploy.refresh();
    }
    if (m.t === 'error') {
      error = String(m.message || 'No fue posible entrar.');
      if (web) return ws.onclose();
      leave(error);
    }
    if (m.t === 'aviso' && m.text) announce(String(m.text));
    if (m.t === 'event' && !(solo && m.kind==='start')) onEvent(m);
    if (m.t === 'state' && id >= 0){m.practice=solo;m.room=room;sync(m);}
    if (m.t === 'exp') progreso.aviso(m);
    // Alguien trae el arma pintada: los programas se preparan ahora y no cuando aparece.
    if (m.t === 'roster' && (esPintura(miPintura()) || [...placas.values()].some((q) => esPintura(q.pintura)))) warming.push(() => calentar(renderer, scene, cam));
    if (m.t === 'pong') ping = Math.round(performance.now() - m.n);
  };
  // Un anfitrión con el juego tocado no puede colgarle el juego a nadie: lo que falla se saltea, y si insiste se corta.
  ws.onmessage = (e) => {
    if (solo) return take(e);
    try {
      take(e);
    } catch (err) {
      noteError(err.stack || err);
      if (++faults > 40) ws?.onclose?.('Los datos de esa partida llegan dañados.');
    }
  };
  ws.onerror = () => {
    error = lan ? 'No se pudo entrar. Fijate que estén en el mismo wifi y que la partida siga abierta.' : 'Sin conexión. Comprobá que el servidor esté activo.';
  };
  if (web) {
    ws.onerror = null;
    // Se vuelve a la lista con el motivo a la vista.
    ws.onclose = (why) => {
      const text = error || (typeof why === 'string' && why) || 'Se cortó la conexión con el anfitrión.';
      if (web.visit && !inside) missed(far, { opened: !!ws?.opened, late, said: !!text && !/^Se cortó/.test(text), text, room: web.visit.name, ms: ws?.first || 0 });
      leave();
      browse(text);
    };
  } else ws.onclose = () => leave(error || (lan ? 'El anfitrión cerró la partida o se cortó el wifi.' : 'Terminó la conexión al servidor.'));
};
// Ráfaga de la coaxial: fogonazo en la boca real del modelo, trazadora y sonido propio.
let coaxHeat = { heat: 0, hot: false, at: 0 },
  launcherTip = false;
// ¿Voy en la ametralladora pesada (la de la camioneta o la de la escotilla del tanque)?
const manning = () => !!car && !(me?.trip > 0) && me?.seat === gunSeat(car);
// Munición del cañón: 1 perforante, 2 explosiva, Q (o el botón del celu) pasa a la otra. Lo pedido
// vale hasta que el servidor lo confirma, así dos toques seguidos vuelven a la primera.
let shellAsk = null,
  shellWant = null,
  shellAt = 0;
ctl.pickShell = (kind) => {
  if (!ctl.tank || !car?.shells) return;
  const now = performance.now(),
    was = shellWant !== null && now - shellAt < 700 ? shellWant : car.shell,
    want = kind ?? 1 - was;
  if (want === was) return;
  if (!car.shells[want]) return void (note('NO QUEDAN PROYECTILES  ·  ' + shellsOf(car).kinds[want].name), audio.empty(0));
  shellAsk = shellWant = want;
  shellAt = now;
};
// Ametralladora pesada: fogonazo y vaina desde el modelo, retroceso y estampido propios.
function heavyShot(m) {
  const own = m.id === id,
    v = state?.vehicles.find((w) => w.seats[gunSeat(w)] === m.id),
    obj = v && vehicles[v.id],
    gun = obj?.getObjectByName(v.kind ? 'topgun' : 'gun'),
    dir = V(m.tx - m.x, m.ty - m.y, m.tz - m.z).normalize();
  let muzzle = V(m.x, m.y, m.z).addScaledVector(dir, 0.9),
    eject = null;
  if (gun) {
    gun.updateWorldMatrix(true, false);
    muzzle = gun.localToWorld(V(0, 0.005, -HMG.muzzle - 0.05));
    // La vaina cae por abajo del cajón de mecanismos, hacia la derecha.
    const port = gun.localToWorld(V(0.05, -0.09, 0.02));
    eject = { own, pos: port, vel: V(-dir.z, 0, dir.x).multiplyScalar(1.1 + Math.random() * 0.8).add(V(0, -0.6, 0)) };
    kickTruck(obj);
  }
  audio.heavy(own ? null : { x: m.x, y: m.y, z: m.z }, m.id);
  if (own) {
    raise = min(raise + 0.007, 0.028);
    shake = max(shake, 0.11);
    navigator.vibrate?.(9);
  } else {
    const o = others.get(m.id);
    if (o) (o.fire = 1), (o.shotAt = performance.now() * 0.001);
    passBy(m);
  }
  const seen = state ? state.vehicles.map((w) => (carState[w.id] ? { ...w, ...carState[w.id], hp: w.hp } : w)) : [];
  fx.shot(m, true, muzzle, cam, state ? state.players.filter((p) => p.id !== id) : [], seen, eject);
  if (muzzle.distanceTo(cam.position) < 220) fx.blaze(muzzle, dir, own);
}
// ¿La bala pasó cerca de mi cabeza? Chasquido y silbido.
function passBy(m) {
  if (!me || me.hp <= 0) return;
  const a = V(m.x, m.y, m.z),
    ray = V(m.tx, m.ty, m.tz).sub(a),
    len = ray.length();
  ray.divideScalar(len || 1);
  const s = cam.position.clone().sub(a).dot(ray);
  if (!(s > 0 && len > 0)) return;
  const near = a.addScaledVector(ray, min(s, len)),
    gap = near.distanceTo(cam.position);
  // Las que rozan sacuden un poco la vista.
  if (gap < 1.6) shake = max(shake, 0.2 * (1 - gap / 1.6));
  if (gap < 5) audio.flyby(near, min(s, len) / m.speed, 1 - gap / 5, { dir: ray, speed: m.speed });
}
function coaxShot(m) {
  if (m.gun === 9) return heavyShot(m);
  const own = m.id === id,
    v = state?.vehicles.find((w) => w.kind === 1 && w.seats[0] === m.id),
    gun = v && vehicles[v.id]?.getObjectByName('gun');
  let muzzle = V(m.x, m.y, m.z);
  if (gun) {
    gun.updateWorldMatrix(true, false);
    muzzle = gun.localToWorld(V(COAX.x, COAX.y, -0.62));
  }
  audio.coax(own ? null : { x: m.x, y: m.y, z: m.z });
  if (!own && me && me.hp > 0) {
    passBy(m);
  }
  const seen = state ? state.vehicles.map((w) => (carState[w.id] ? { ...w, ...carState[w.id], hp: w.hp } : w)) : [];
  fx.shot(m, true, muzzle, cam, state ? state.players.filter((p) => p.id !== id) : [], seen, null);
}
const llevaTubo = () => ROLES[mounted.role || 0].launcher && !vetada(norma, { type: 'gun', gun: 6 });
// Lanzacohetes: lo saca o vuelve al arma principal (botón del celu).
ctl.toggleLauncher = () => {
  if (!me || !llevaTubo()) return;
  ctl.changeGun(me.gun === 6 ? 0 : 3);
};
// La vista que manda: la del servidor si la fija, y si no, la guardada.
function verDeAtras() {
  onBack = norma?.vista ? norma.vista === 3 : read('tercera') === '1';
}
ctl.changeView = () => {
  if (norma?.vista && !(car?.kind === 1 && !manning() && norma.vista === 3)) return void deploy.toast(norma.vista === 1 ? 'ESTE SERVIDOR ES SOLO EN PRIMERA PERSONA' : 'ESTE SERVIDOR ES SOLO EN TERCERA PERSONA', 'spot');
  // En un 4×4, camioneta o cuatri la vista elegida es la misma que a pie: se conserva al subir y al bajar.
  if (car?.kind === 1 && !manning()) return void (ctl.gunner = !ctl.gunner);
  if (car) ctl.gunner = onBack = !onBack;
  else onBack = !onBack;
  try { localStorage.setItem('c17.tercera', onBack ? '1' : '0'); } catch {}
};
ctl.changeGun = (index) => {
  if (!me || ws?.readyState !== 1) return;
  const order = loadoutOf(mounted.primary, mounted.secondary, mounted.role).filter((g) => g !== 6 || llevaTubo());
  const gun = index === undefined ? order[(order.indexOf(me.gun) + 1) % order.length] : order[index];
  if (gun !== undefined) ws.send(JSON.stringify({ t: 'weapon', gun }));
};
if (coast) {
  obrador = makeObrador({
    scene, ctl, touch, audio, note,
    toast: (text, kind) => deploy.toast(text, kind),
    send: (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m)),
    loadout: () => ({ ...loadout, kit }),
    arsenal: {
      abrir: () => armory.open(),
      cerrar: () => armory.isOpen && armory.close(),
      abierta: () => armory.isOpen,
      puesto: () => ({ ...mounted, kit: puesto }),
      pedido: () => ({ kit, role: loadout.role, primary: loadout.primary, secondary: loadout.secondary }),
    },
  });
  ctl.spawnCost = () => obrador.costoReaparecer();
  obrador.nivel([0.5, 0.65, 0.85, 1][tier] * (touch ? 0.8 : 1));
}
// Istmo: pallets a la vista en cada depósito y dónde reaparecer.
const piles = [],
  istmo = coast;
const volver = istmo
  ? crearDespliegue({
      costo: () => ctl.spawnCost?.(),
      dibujar: (s, p, c) => drawMap(s, p, true, c),
      mandar: (o) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'spawn', ...o })),
      tomar: lock,
      soltar: () => (rest(), document.exitPointerLock?.(), ($('mapPanel').hidden = true)),
      clase: () => deploy.open('death'),
      tapado: () => deploy.visible || armory.isOpen || !$('dialog').hidden || !$('settings').hidden,
      clic: (on) => audio.attach(on),
    })
  : null;
ctl.abrirMapa = () => volver?.reabrir();
// Ayudas entre clases: curación, munición, reanimación y marcas del tirador.
function aid(m) {
  const nick = (pid) => state?.players.find((q) => q.id === pid)?.name || 'Soldado';
  if (m.kind === 'spot') {
    spotted(m.id, m.dur);
    if (m.by === id) deploy.toast('◎  RIVAL MARCADO', 'spot');
    return;
  }
  if (m.kind === 'reviving') {
    if (m.to === undefined && m.id !== id) deploy.reviving(nick(m.id));
    else if (m.to !== undefined && m.id === id) deploy.toast('✚  REANIMANDO A ' + nick(m.to), 'heal');
    return;
  }
  if (m.kind === 'revive') {
    if (m.to === id) (note('TE REANIMÓ ' + nick(m.id).toUpperCase()), audio.beep(), audio.combatShout('revive', null));
    else if (m.id === id) (deploy.toast('✚  REANIMASTE A ' + nick(m.to) + '  +1', 'rev'), audio.beep(), audio.combatShout('revive', null));
    return;
  }
  const mine = m.to === id,
    gave = m.id === id;
  if (m.type === 'heal') {
    if (mine && !gave) deploy.toast('+ VIDA  ·  ' + nick(m.id), 'heal');
    else if (gave) deploy.toast('✚  CURANDO A ' + nick(m.to), 'heal');
  } else if (m.type === 'ammo') {
    if (mine) deploy.toast(gave ? '+ MUNICIÓN' : '+ MUNICIÓN  ·  ' + nick(m.id), 'ammo');
    else if (gave) deploy.toast('■  MUNICIÓN PARA ' + nick(m.to), 'ammo');
    if (mine) audio.attach(true);
  }
}
// ---------- Disparo propio al instante ----------
// El fogonazo, el sonido y el golpe del arma salen al apretar el gatillo, sin esperar al servidor
// (que decide igual a quién le pegó). shotsOut: tiros mostrados que todavía no confirmó.
const recoil = makeRecoil(),
  shotsOut = [];
let trigger = false,
  cocked = 0,
  held = false,
  lastGun = -1;
function kickBack(gun, quiet) {
  flash = 1;
  drawGun.gun.userData.lastRound = me.ammo - shotsOut.length <= 1;
  recoil.shot(gun, weaponOf(gun, me.kit).kick ?? 1, { ads: me.ads, crouch: me.crouch, prone: me.prone, moving: me.moving, stride: strideOf(me), braced: !!(weaponOf(gun, me.kit).brace && (me.crouch || me.prone)) }, touch ? 0.72 : 1);
  // En la mano, según el arma: un toque seco, más largo cuanto más patea.
  if (settings.vibra) navigator.vibrate?.(Math.round(min(38, 7 + 640 * (RECOIL[gun] || RECOIL[0]).up) * (quiet ? 0.7 : 1)));
  audio.shot(null, { suppressed: quiet, gun });
  caldear(id, gun, quiet);
}
// Calor del caño de cada uno, en tiros. Tirando no humea: si la ráfaga fue larga, al soltar el gatillo sale un hilo fino
// que se apaga solo en tres segundos. El silenciador junta los gases adentro y se calienta el doble de rápido.
const HUMO = { desde: 10, tope: 17, frio: 2.7, espera: 0.32, dura: 3, cerca: 32 },
  calor = new Map();
function caldear(who, gun, quiet) {
  let c = calor.get(who);
  if (!c || c.gun !== gun) calor.set(who, (c = { gun, k: 0 }));
  c.quieto = c.queda = c.falta = 0;
  c.k = min(HUMO.tope, c.k + (quiet ? 2.1 : gun === LMG ? 0.9 : 1.1));
}
function humear(dt) {
  for (const [who, c] of calor) {
    const p = who === id ? me : state?.players.find((q) => q.id === who),
      antes = c.quieto;
    c.quieto += dt;
    if (antes < HUMO.espera && c.quieto >= HUMO.espera && c.k >= HUMO.desde - 1) c.queda = HUMO.dura;
    c.k -= dt * HUMO.frio;
    if (!p || p.hp <= 0 || p.gun !== c.gun || (c.k <= 0 && !(c.queda > 0))) {
      calor.delete(who);
      continue;
    }
    if (!(c.queda > 0)) continue;
    c.queda -= dt;
    if ((c.falta -= dt) > 0) continue;
    const k = max(0, c.queda / HUMO.dura);
    let at = null;
    if (who === id) at = p.vehicle < 0 || p.seat > 0 ? ownMuzzle() : null;
    else {
      const o = others.get(who);
      if (o?.root.visible && dist(p, me) < HUMO.cerca && !ragdollOf(o.root)) {
        const f = part(o.root, 'flash');
        if (f) f.updateWorldMatrix(true, false), (at = f.getWorldPosition(V()));
      }
    }
    c.falta = (touch ? 0.17 : 0.13) + 0.1 * (1 - k);
    if (at) fx.barrel(at, k, who === id && !fromBack());
  }
}
// Selector de tiro: cada arma recuerda cómo quedó puesta.
let selector = {},
  salieron = 0;
try {
  selector = JSON.parse(read('modos')) || {};
} catch {}
const modo = (g = me?.gun ?? 0) => (modosDe(g).includes(selector[g]) ? selector[g] : modosDe(g)[0]);
const NOMBRE_MODO = ['AUTOMÁTICO', 'TIRO A TIRO', 'RÁFAGA DE 3'];
ctl.modo = modo;
ctl.onLarga = () => audio.aim();
ctl.cambiarModo = () => {
  const g = me?.gun,
    hay = modosDe(g);
  if (!me || me.hp <= 0 || hay.length < 2 || me.reload > 0 || (car && !(me.seat > 0 && car.kind !== 1 && !manning()))) return;
  selector[g] = hay[(hay.indexOf(modo()) + 1) % hay.length];
  write('modos', JSON.stringify(selector));
  salieron = 9; // con el dedo todavía en el gatillo no sale otra
  audio.selector();
  note(NOMBRE_MODO[selector[g]]);
};
function ownTrigger(dt) {
  const gun = me.gun,
    now = performance.now();
  cocked = max(-0.05, cocked - dt);
  while (shotsOut.length && now - shotsOut[0] > 450 + ping * 2) shotsOut.shift();
  if (gun !== lastGun) (lastGun = gun), (cocked = 0.33), (shotsOut.length = 0), (held = false);
  const w = weaponOf(gun, me.kit),
    can = me.hp > 0 && !(koLeft > 0) && gun !== KNIFE && !w.rocket && !me.drag && !arrastra(me) && !(me.ragdoll > 0) && !(me.reload > 0) && !(me.wrap > 0) && me.seat !== 0 && !(me.trip > 0) && !(car && (car.kind === 1 || manning())) && me.ammo > shotsOut.length && swapT >= 0.5;
  const tope = topeDe(modo());
  if (!trigger && !held) salieron = 0;
  if (!can || salieron >= tope) held = false;
  else if (trigger && (me.rise > 0 || (tope < Infinity && !salieron && cocked > 0 && cocked < 0.15))) held = true;
  if (can && salieron < tope && (trigger || held) && !(me.rise > 0) && cocked <= 0) {
    salieron++;
    held = tope === 3 && salieron < 3 && me.ammo - shotsOut.length > 1;
    cocked = 60 / w.rpm + (cocked > -0.049 ? min(0, cocked) : 0);
    kickBack(gun, !!(me.kit & SUPP));
    shotsOut.push(now);
  }
  if (me.hp > 0 && !(car && me.seat === 0)) recoil.update(ctl, dt, 60 / w.rpm);
  else recoil.clear();
}
function onEvent(m) {
  if(m.kind==='shot')m.speed=m.weapon===1?(m.gun===9?HMG.speed:850):velocity(m.gun,m.quiet);
  // Los disparos ajenos y las explosiones se muestran al ritmo en que se dibuja a los demás.
  if (((m.kind === 'shot' && m.id !== id) || m.kind === 'blast' || m.kind === 'fling' || (m.kind === 'finish' && m.victim !== id) || ((m.kind === 'cannon' || m.kind === 'rocket') && m.id !== id)) && !m.late) {
    setTimeout(() => ws && onEvent({ ...m, late: true }), INTERP * 1000);
    return;
  }
  if(m.kind==='blood'){
    // El soldado al que le pegaron acusa el golpe hacia donde iba la bala.
    let who=null,near=1.3;
    for(const o of others.values()){const d=Math.hypot(o.root.position.x-m.x,o.root.position.z-m.z);if(d<near)(near=d),(who=o)}
    const struck = who?.root || (me && Math.hypot(me.x - m.x, me.z - m.z) < 1.3 ? backBody?.root : null);
    if (fx.gore.on && struck?.visible) struck.userData.stain?.(V(m.x, m.y, m.z), V(m.dx, m.dy, m.dz).normalize(), m.head ? 0.06 : 0.075);
    if(who){const y=who.root.rotation.y,k=m.head?1.5:1;who.jolt={x:(m.dx*cos(y)-m.dz*sin(y))*k,z:(m.dx*sin(y)+m.dz*cos(y))*k}}
    return fx.blood(m,cam);
  }
  if (m.kind === 'wrap' || m.kind === 'wrapped') {
    const nick = (pid) => state?.players.find((q) => q.id === pid)?.name || 'Soldado';
    if (m.kind === 'wrap') {
      if (m.to === id && m.id !== id) deploy.toast('✚  TE VENDA ' + nick(m.id), 'heal');
    } else if (m.to === id) deploy.toast(m.id === id ? '✚  HERIDA VENDADA' : '✚  TE VENDÓ ' + nick(m.id), 'heal'), audio.attach(true);
    else if (m.id === id) deploy.toast('✚  VENDASTE A ' + nick(m.to), 'heal');
    // La venda queda puesta en el brazo hasta reaparecer.
    if (m.kind === 'wrapped') (m.to === id ? ((drawGun.wrapping.worn = true), backBody?.root) : others.get(m.to)?.root)?.userData.bind?.();
    return;
  }
  if(m.kind==='drop')return audio.grenadeDrop(m);
  if (m.kind === 'runover') {
    audio.runOver(m.id === id ? null : { x: m.x, y: m.y + 0.8, z: m.z }, m.s);
    // Lo siente el que lo recibe y, más leve, el que maneja.
    if (m.id === id) shake = max(shake, 0.6 + m.s);
    else if (me?.vehicle === m.vehicle) shake = max(shake, 0.18 + 0.3 * m.s);
    return;
  }
  if (m.kind === 'dry') {
    note('SIN PROYECTILES  ·  VOLVÉ A TU BASE A CARGAR');
    audio.empty(0);
    return;
  }
  // Impacto del cañón contra un blindado: rebote, sin perforar o perforación, con su sonido y aviso.
  if (m.kind === 'plate') {
    if (car && m.target === car.id) slammed(m, m.penetrated ? 1 : m.res === 0 ? 0.4 : 0.7);
    return onPlate(m);
  }
  // Cohete del lanzacohetes: sale de la boca del tubo (la de la pantalla si es mío).
  if (m.kind === 'rocket') {
    const own = m.id === id;
    let start;
    if (own) {
      start = ownMuzzle();
      flash = 1;
      shake = max(shake, 0.85);
    } else {
      const o = others.get(m.id);
      if (o) (o.fire = 1), (o.shotAt = performance.now() * 0.001);
      const dir = V(m.tx - m.x, m.ty - m.y, m.tz - m.z).normalize(),
        right = V(-dir.z, 0, dir.x).normalize();
      start = V(m.x, m.y - 0.08, m.z).addScaledVector(dir, 0.75).addScaledVector(right, 0.16);
    }
    rockets.launch(m, start, own, cam);
    return;
  }
  // Calor de la coaxial (lo manda el servidor al tirador del blindado).
  if (m.kind === 'coaxHeat') {
    if (m.hot && !coaxHeat.hot) {
      note('AMETRALLADORA RECALENTADA  ·  SOLTÁ EL GATILLO');
      audio.overheat();
    }
    coaxHeat = { heat: m.heat, hot: m.hot, at: performance.now() };
    return;
  }
  if (obrador?.evento(m)) {
    if (m.what === 'destruida') {
      fx.explode({ x: m.x, y: m.y + 0.6, z: m.z, type: 1, yaw: 0, seed: m.i * 7919 }, cam);
      shake = max(shake, 1.5 * (1 - Math.hypot(m.x - cam.position.x, m.z - cam.position.z) / 45));
    }
    return;
  }
  events(m, state, id);
  if (m.kind === 'reset' || m.kind === 'start') talk.reset();
  talk.event(m.kind === 'shot' ? { ...m, sniper: m.gun === SNIPER } : m, state);
  if (m.kind === 'aid' || m.kind === 'revive' || m.kind === 'reviving' || m.kind === 'spot') aid(m);
  if(m.kind==='shot' && m.gun===5){
    audio.slash(m.id===id?null:m);
    if(m.id===id)drawGun.gun.userData.slash=performance.now();
    else if(others.has(m.id))others.get(m.id).fire=1;
    return;
  }
  if (m.kind === 'shot') world.flags.shot(m, { x: m.tx, y: m.ty, z: m.tz });
  if (m.kind === 'shot' && m.weapon === 1) coaxShot(m);
  else if (m.kind === 'shot' && m.pellet) {
    // Las demás postas de la escopeta: solo su estela y su impacto.
    const at = m.id === id ? ownMuzzle() : null;
    fx.pellet(m, at, state ? state.players.filter((p) => p.id !== id) : [], state ? state.vehicles : []);
  } else if (m.kind === 'shot') {
    const echo = m.id === id && shotsOut.length > 0;
    if (m.id === id) {
      if (!echo) flash = 1;
      // Última bala del cargador: la corredera queda trabada atrás (llega antes que el estado).
      drawGun.gun.userData.lastRound = !!me && me.ammo <= 1;
      // Si ya se mostró al apretar el gatillo, acá solo llega la confirmación.
      if (echo) shotsOut.shift();
      else kickBack(m.gun, m.quiet);
    } else {
      let other = others.get(m.id);
      if (other) {
        other.fire = 1;
        other.shotAt = performance.now() * 0.001;
        // Boca real del arma que tiene en las manos, si ya la levantó; si no, donde la va a tener (fx.shot).
        if (other.root.visible && me && dist(me, m) < 110 && other.low < 0.3 && !ragdollOf(other.root)) {
          const f = part(other.root, 'flash');
          if (f) f.updateWorldMatrix(true, false), (m.boca = f.getWorldPosition(V()));
          if (m.boca && Math.hypot(m.boca.x - m.x, m.boca.y - m.y, m.boca.z - m.z) > 1.7) m.boca = null;
        }
        other.low = min(other.low, 0.25);
      }
      if (m.gun !== 9 && me && dist(me, m) < HUMO.cerca + 8) caldear(m.id, m.gun, m.quiet);
      audio.shot({ x: m.x, y: m.y, z: m.z }, { suppressed: m.quiet, gun:m.gun, who: m.id });
      // ¿La bala pasó cerca de mi cabeza? Chasquido y silbido antes de oír el disparo.
      if (me && me.hp > 0) {
        passBy(m);
      }
    }
    const own = m.id === id;
    let muzzle = null,
      eject = null;
    if (own) {
      // Boca del cañón del arma en primera persona, llevada a la cámara del mundo con su campo visual.
      muzzle = ownMuzzle();
      const right = V(1, 0, 0).applyQuaternion(cam.quaternion),
        up = V(0, 1, 0).applyQuaternion(cam.quaternion);
      eject = {
        pos: ownPort() || V(0.1 * (1 - zoom), -0.1, -0.42).applyQuaternion(cam.quaternion).add(cam.position),
        vel: right.multiplyScalar(2 + Math.random()).addScaledVector(up, 1.4 + Math.random() * 0.8),
      };
    }
    const seen = state ? state.vehicles.map((v) => (carState[v.id] ? { ...v, ...carState[v.id], hp: v.hp } : v)) : [];
    m.team = state?.players.find((q) => q.id === m.id)?.team || 0;
    fx.shot(m, own, muzzle, cam, state ? state.players.filter((p) => p.id !== id) : [], seen, eject, m.quiet);
  }
  if (m.kind === 'destroy') {
    // Bola de fuego de siempre, sin el sonido sintetizado: el vehículo se desarma con sus grabaciones.
    fx.explode({ ...m, silent: true }, cam);
    const obj = vehicles[m.vehicle],
      v = state?.vehicles[m.vehicle];
    // Lo que llevaba suelto un vehículo liviano también vuela, chamuscado.
    if (v && !v.kind)
      looseOf(v).forEach((q, i) => {
        const a = (m.seed % 97) + i * 2.4;
        wrecks.shed(obj, i, { dx: Math.sin(a), dy: 1.4, dz: Math.cos(a), power: 1.5, seed: m.seed + i, burnt: true }, q);
      });
    wrecks.destroy(m, obj);
  }
  if (m.kind === 'shed' || m.kind === 'jar') {
    const v = state?.vehicles[m.vehicle],
      obj = vehicles[m.vehicle],
      q = v && looseOf(v)[m.part];
    if (q && m.kind === 'jar') wrecks.jar(obj, m.part);
    else if (q) {
      shedAt[m.vehicle * 8 + m.part] = performance.now();
      wrecks.shed(obj, m.part, m, q, carState[m.vehicle]?.speed || 0);
      if (!wreckSoft.test(q.name)) audio.impact('metal', { x: m.x, y: m.y + 1.2, z: m.z });
    }
  }
  if (m.kind === 'cannon') {
    const obj = vehicles[m.vehicle],
      mine = car?.id === m.vehicle;
    if (obj) fireArmor(obj);
    // El proyectil nace en el servidor a 3,5 m del eje; el tubo del pesado llega más lejos.
    const far = Math.hypot(m.tx - m.x, m.ty - m.y, m.tz - m.z) || 1,
      nose = m.vehicle < 6 && far > 1.5 ? 0.72 / far : 0;
    fx.cannon({ ...m, x: m.x + (m.tx - m.x) * nose, y: m.y + (m.ty - m.y) * nose, z: m.z + (m.tz - m.z) * nose }, cam);
    audio.cannon({ x: m.x, y: m.y, z: m.z }, mine, m.vehicle>=6, m.shell);
    // ¿El proyectil pasó cerca? Silbido que llega a lo más fuerte justo al pasar.
    if (!mine && me && me.hp > 0) {
      const a = V(m.x, m.y, m.z),
        ray = V(m.tx, m.ty, m.tz).sub(a),
        len = ray.length();
      ray.divideScalar(len || 1);
      const s = cam.position.clone().sub(a).dot(ray);
      if (s > 8 && s < len + 6) {
        const near = a.addScaledVector(ray, min(s,len)),
          gap = near.distanceTo(cam.position);
        if (gap < 12) audio.shellby(near, s / CANNON.speed, 1 - gap / 12);
      }
    }
    const d = Math.hypot(m.x - cam.position.x, m.z - cam.position.z);
    shake = max(shake, mine ? 1.6 : 1.1 * (1 - d / 45));
  }
  if (m.kind === 'glass' && panes[m.i]) {
    panes[m.i].broken = true;
    world.glass();
    fx.shatter(panes[m.i], m.dx, m.dz, cam.position);
  }
  if (m.kind === 'door' && doors[m.i]) {
    const d = doors[m.i];
    d.solid.fallen = !!m.open;
    audio.woodDoor({ x: d.x, y: d.y + 1, z: d.z }, !!m.open);
  }
  if (m.kind === 'ship') deploy.toast('LLEGÓ UN BARCO  ·  +' + m.n + ' SUMINISTROS', 'ammo'), audio.beep();
  if (m.kind === 'delivery' && me?.team === m.team) deploy.toast('■  SUMINISTROS EN ' + MAPS[mapId].labels[m.point], 'ammo'), m.id === id && audio.attach(true);
  if (m.kind === 'reset') {
    piles.length = 0;
    load();
    obrador?.olvidar();
    world.mend();
    world.glass();
  }
  if (m.kind === 'blast') {
    fx.blast(m);
    shake = max(shake, 1.3 * (1 - Math.hypot(m.x - cam.position.x, m.y - cam.position.y, m.z - cam.position.z) / 32));
  }
  // Muerto por una explosión fuerte: el cuerpo sale despedido (ragdoll), igual en todas las pantallas.
  if (m.kind === 'fling') {
    if (m.id === id) selfFling(m);
    else {
      const o = others.get(m.id);
      if (o && o.root.parent && o.root.visible !== false) fling(o.root, m.x, m.y, m.z, m.s, m.seed);
    }
  }
  // Rematado en el piso: el cuerpo se afloja desde la postura en que estaba.
  if (m.kind === 'finish') {
    if (m.victim === id) selfFling(m);
    else {
      const o = others.get(m.victim);
      if (o && o.root.parent && o.root.visible !== false && !ragdollOf(o.root)) slump(o.root, m.dx, m.dy, m.dz, m.seed);
    }
  }
  if (m.kind === 'hit') audio.hitMarker(m.head, m.kill);
  if (m.kind === 'hit' && m.ko) deploy.toast('✦  LO NOQUEASTE', 'spot');
  if (m.kind === 'ko') {
    const v = m.id === id ? me : state?.players.find((q) => q.id === m.id);
    if (v) audio.helmet(m.id === id ? null : { x: v.x, y: v.y + 1.6, z: v.z });
    if (m.id === id && me) knockout(m.dur);
  }
  if (m.kind === 'taken' && me) {
    const thief = m.id === id ? me : state?.players.find((q) => q.id === m.id),
      v = state?.vehicles[m.vehicle],
      name = !v ? 'VEHÍCULO' : v.kind === 1 ? (heavyArmor(v) ? 'TANQUE' : 'BLINDADO') : isQuad(v) ? 'CUATRICICLO' : isTruck(v) ? 'CAMIONETA' : isCargo(v) ? 'CAMIÓN' : '4×4';
    if (m.id === id) deploy.toast('✦  ' + name + ' ENEMIGO TOMADO', 'spot');
    else if (thief && thief.team !== me.team) deploy.toast('NOS ROBARON: ' + name, 'ko');
  }
  if (m.kind === 'capture' || m.kind === 'start') audio.beep();
  if (m.kind === 'bocina') {
    const v = state?.vehicles[m.v];
    if (v) audio.horn(car?.id === m.v ? null : { x: v.x, y: v.y + 1, z: v.z }, heavyArmor(v) ? 3 : isQuad(v) ? 2 : isCargo(v) || v.kind === 1 ? 1 : 0);
  }
  if (m.kind === 'hurt') audio.hurt();
  if (m.kind === 'ragdoll') {
    if (m.id === id && me) {
      me.ragdoll = m.dur;
      me.ragdollMax = m.dur;
      ctl.ads = ctl.fire = false;
      audio.land();
    } else {
      const o = others.get(m.id);
      if (o) {
        o.ragdoll = m.dur;
        o.ragdollMax = m.dur;
      }
    }
  }
  if (m.kind === 'reset' || (m.kind === 'team' && m.id === id)) expected = -1;
}
// Punto del arma en primera persona (otra cámara y otro campo visual) llevado al mundo.
function fpToWorld(g, out = V()) {
  const k = Math.tan((cam.fov * PI) / 360) / Math.tan((drawGun.fov * PI) / 360);
  return out
    .set((g.x / -g.z) * k, (g.y / -g.z) * k, -1)
    .multiplyScalar(0.95)
    .applyQuaternion(cam.quaternion)
    .add(cam.position);
}
let lastAboard = -1,
  tripSound = -1,
  sightX = 4, // aumento del visor que se está viendo
  seatK = 0, // cuánto pesa ya la vista del asiento
  leaving = 0, // hace cuánto que empezó a bajar, contado acá: con demora de red el aviso llega tarde
  bankNow = 0, // cuánto ladea la cabeza al trepar
  dip = 0, // cuánto baja la mirada en la vista de afuera
  boardEye = null, // cuánto se corre la vista mientras trepa (subida.js)
  stow = 0; // cuánto está guardada el arma mientras abre la puerta
function predict(m) {
  // Caído también se predice (por si queda en el aire).
  if (!me || (me.hp <= 0 && !me.down) || state.phase === 'ended') return;
  // Subiendo o bajando todavía no maneja.
  if (car && me.seat === 0) {
    stepVehicle(car, me.trip > 0 ? {} : m, DT, state.vehicles, false);
    if (car.kind === 1 && !(me.trip > 0)) aimTurret(car, m.yaw, m.pitch, DT);
  }
  stepPlayer(me, m, DT, car ? [car] : state.vehicles);
}
function sync(s) {
  const p = s.players.find((p) => p.id === id);
  if (!p) return;
  const old = me,
    first = !state,
    waiting = state?.phase === 'waiting' && s.phase === 'playing';
  const snap =
    first || expected !== id || p.team !== old.team || (!old.hp && p.hp) || waiting || dist(old, p) > 8;
  // Cuenta como subido recién cuando termina de sentarse; hasta entonces mira y camina como a pie.
  const aboard = p.vehicle >= 0 && (!(p.trip > 0) || (p.tripOut && lastAboard >= 0)) ? p.vehicle * 8 + p.seat : -1;
  let switchSeat = snap || aboard !== lastAboard;
  lastAboard = aboard;
  if (!first && p.trip > 0 && (!(old.trip > 0) || !old.tripOut !== !p.tripOut) && tripSound !== +p.tripOut + p.vehicle * 2) {
    tripSound = +p.tripOut + p.vehicle * 2;
    ctl.ads = ctl.fire = ctl.gunner = false;
    $('ads').classList.remove('active');
    audio.door(null, s.vehicles[p.vehicle]?.kind === 1);
  }
  if (!(p.trip > 0)) tripSound = -1;
  if (first) {
    clearTimeout(timer);
    $('menu').hidden = true;
    $('game').hidden = false;
    deathSeen = p.deaths;
    warmWorld();
    warmGuns();
    // Al entrar: elegir clase y escuadrón (se juega en la base, protegido, mientras tanto).
    queueMicrotask(() => state && deploy.open('join'));
    $('dialog').hidden = true;
    $('name').blur();
    $('server').blur();
    audio.beep();
    lastTime = performance.now();
    nextPing = 0;
  }
  expected = id;
  stamp = performance.now();
  // Reloj del servidor: se ajusta despacio para no saltar con la variación de la red.
  const est = s.time - performance.now() / 1000;
  clock = clock === null || Math.abs(est - clock) > 0.5 ? est : clock + (est - clock) * 0.05;
  snaps.push({
    time: s.time,
    players: new Map(s.players.map((q) => [q.id, q])),
    vehicles: s.vehicles,
    grenades: new Map((s.grenades || []).map((g) => [g.id, g])),
  });
  while (snaps.length > 30) snaps.shift();
  for (const q of s.players) {
    // Otra arma, otra recarga: la animación nunca sigue por donde iba la anterior.
    if (gunWas.get(q.id) !== q.gun) gunWas.set(q.id, q.gun), ends.delete('r' + q.id), furthest.delete('r' + q.id);
    track('r' + q.id, q.reload, s.time);
    track('b' + q.id, q.bag || 0, s.time);
    track('t' + q.id, q.throwing, s.time);
    track('w' + q.id, q.wrap || 0, s.time);
  }
  state = s;
  const keepRag = p.hp > 0 && p.vehicle < 0 && old?.ragdoll > 0 ? old.ragdoll : 0;
  const keepRagMax = keepRag > 0 ? old.ragdollMax || keepRag : 0;
  me = { ...p, ragdoll: keepRag, ragdollMax: keepRagMax };
  const loaded = car;
  car = p.vehicle < 0 ? null : { ...s.vehicles[p.vehicle] };
  // Cambio de munición: se oye al cargador sacar una y meter la otra.
  if (car?.kind === 1 && loaded?.id === car.id && loaded.shell !== car.shell && loaded.shell !== undefined) {
    const { swap, kinds } = shellsOf(car);
    shellWant = null;
    audio.swapShell(swap, car.shell);
    if (p.seat === 0) note('CARGANDO  ·  ' + kinds[car.shell].name);
  }
  if (switchSeat) {
    const riding = car && aboard >= 0;
    history = [];
    carFrom = null;
    ctl.prone=ctl.ads = ctl.fire = ctl.crouch = false;
    ctl.gunner = onBack && !!car && car.kind !== 1;
    $('prone').classList.remove('active');
    $('ads').classList.remove('active');
    $('crouch').classList.remove('active');
    // Al empezar a bajar sigue mirando para donde miraba.
    if (snap || riding) {
      ctl.yaw = car ? car.yaw : p.yaw;
      ctl.pitch = car ? -0.127 : p.pitch;
      raise = 0;
    }
    hideHands();
    if (!snap) audio.door(null, state.vehicles[p.vehicle >= 0 ? p.vehicle : old.vehicle]?.kind === 1);
    if (riding && manning()) ctl.pitch = 0;
    if (riding && me.seat === 0 && car.kind !== 1 && !isQuad(car)) {
      const helm = vehicles[car.id] && part(vehicles[car.id], 'helm');
      if (helm) drivingHands(helm);
    }
    if (riding) {
      lastVAngle = carState[car.id]?.yaw ?? car.yaw;
      if (car.kind === 1) {
        ctl.yaw = manning() ? gunYaw(car) : car.yaw + (car.ty || 0);
        ctl.pitch = 0;
      }
      note(
        car.kind === 1
          ? (heavyArmor(car) ? 'TANQUE PESADO  /  ' : 'BLINDADO  /  ') + ['COMANDANTE', 'PASAJERO', 'AMETRALLADORA 12,7'][me.seat]
          : isQuad(car)
            ? me.seat
              ? 'CUATRICICLO  /  PASAJERO'
              : 'CUATRICICLO  /  CONDUCTOR'
            : isTruck(car)
              ? 'CAMIONETA  /  ' + ['CONDUCTOR', 'ARTILLERO 12,7', 'ACOMPAÑANTE'][me.seat]
            : isCargo(car)
              ? 'CAMIÓN DE CARGA  /  ' + ['CONDUCTOR', 'ACOMPAÑANTE'][me.seat]
            : me.seat
              ? '4×4  /  PASAJERO'
              : '4×4  /  CONDUCTOR',
      );
    }
    // Visto de afuera, la cámara ya viene viajando hacia su lugar.
    if (snap || !car || !/car3|tank/.test(viewWas)) actual.set(p.x, p.y + eyeHeight(p), p.z);
  }
  if (!p.hp || s.phase === 'ended') {
    history = [];
    rest();
  }
  if (p.bag > 0 && !(old?.bag > 0)) bagSound(null);
  if (p.gun === 6 ? charging(p) && !charging(old) : p.reload > 0 && !old?.reload) p.gun === 6 ? rockets.reload(null) : audio.reload(null, p.gun, !p.ammo, weaponOf(p.gun, p.kit).reload);
  // Recarga cortada (cambió de arma, subió a un vehículo o cayó): el sonido se corta también.
  if (old?.reload > 0.2 && !p.reload) audio.stopReload();
  history = history.filter((m) => m.seq > p.seq).slice(-15);
  for (const m of history) predict(m);
  // Subiendo o bajando: lo que llega del servidor viene redondeado y con demora. El recorrido nunca vuelve atrás; si no,
  // al terminar de sentarse la vista iba y venía un cuadro entre el asiento y la puerta.
  if (old && !snap && me.vehicle === old.vehicle && me.seat === old.seat && !me.tripOut === !old.tripOut && old.vehicle >= 0 && me.trip > (old.trip || 0) && me.trip - (old.trip || 0) < 0.25) me.trip = old.trip || 0;
  for (let [k, other] of others) {
    if (!s.players.some((q) => q.id === k && q.team === other.team)) {
      other.lentes?.removeFromParent();
      discard(other);
      others.delete(k);
    }
  }
  for (let q of s.players)
    if (q.id !== id && !others.has(q.id)) {
      const root = fetchSoldier(q.team, q.role || 0);
      root.userData.setQuirk?.(q.id);
      scene.add(root);
      root.position.set(q.x, q.y, q.z);
      root.rotation.y = q.yaw;
      others.set(q.id, { root, team: q.team, role: q.role || 0, fire: 0, crouch: 0, dead: 0, low: 1, tx: 0, tz: -1, shotAt: -9, stepAt: 0, reloading: false });
    }
}
function tick() {
  if (!ws || !me || ws.readyState !== 1 || ws.bufferedAmount > 60000) return;
  let m = controlPacket(++seq);
  m.vt = Math.round(renderTime() * 1000) / 1000;
  // Comandante del blindado: clic izquierdo (o el botón de disparo) es el cañón y clic
  // derecho (o el botón de la ametralladora) la coaxial.
  ctl.tank = car?.kind === 1 && me.seat === 0;
  if (ctl.tank) m.coax = !!(ctl.ads || ctl.coax);
  // El freno de mano solo lo usa quien maneja.
  if (!car || me.seat !== 0) m.hand = false;
  if (manning()) m.prone = m.ads = m.crouch = m.reload = m.toss = false;
  if (ctl.tank && shellAsk !== null) m.shell = shellAsk;
  shellAsk = null;
  if (me.seat === 0 || (car?.kind === 1 && !manning())) {
    // En el blindado solo dispara el comandante, y con el cañón.
    m.fire = car?.kind === 1 && me.seat === 0 ? m.fire : false;
    m.prone = m.ads = m.crouch = false;
  }
  // De acompañante la vista se inclina con el vehículo, y de afuera la cámara no está en los ojos: se manda la dirección
  // desde el asiento hasta lo que hay en el centro de la pantalla.
  if (car && me.seat && car.kind !== 1 && !manning() && !(me.trip > 0) && !me.tripOut) seatAim(m);
  trigger = m.fire;
  m.modo = modo();
  ws.send(JSON.stringify(m));
  history.push(m);
  if (history.length > 30) history.shift();
  carFrom = car && me.seat === 0 ? { ...car } : null;
  predict(m);
}
const seatDir = new T.Vector3(), seatHit = new T.Vector3();
function seatAim(m) {
  const obj = vehicles[car.id];
  if (!obj) return;
  if (viewWas !== 'car3') return void (m.pitch = T.MathUtils.clamp(m.pitch + obj.rotation.x, -1.5, 1.5));
  raycastLaser(cam.position, seatDir.set(0, 0, -1).applyQuaternion(cam.quaternion), id, car.id, seatHit);
  const eye = seatEyes(car, obj, me.seat, seatDir),
    dx = seatHit.x - eye.x,
    dy = seatHit.y - eye.y,
    dz = seatHit.z - eye.z,
    far = Math.hypot(dx, dz);
  // Algo pegado a la cámara, entre ella y el soldado, no manda.
  if (far < 3) return;
  m.yaw = Math.atan2(-dx, -dz);
  m.pitch = Math.atan2(dy, far);
}
// Posición del jeep propio entre el paso de simulación anterior y el actual.
function ride() {
  if (!carFrom) return car;
  const a = min(1, lag / DT),
    r = { ...car };
  for (let k of ['x', 'y', 'z', 'speed', 'steer', 'tp', 'slip']) r[k] = mix(carFrom[k] || 0, car[k] || 0, a);
  r.yaw = lerpAngle(carFrom.yaw, car.yaw, a);
  r.ty = lerpAngle(carFrom.ty || 0, car.ty || 0, a);
  r.pitch = mix(carFrom.pitch || 0, car.pitch || 0, a);
  r.roll = lerpAngle(carFrom.roll || 0, car.roll || 0, a);
  return r;
}
// Dónde va sentado cada ocupante, en el sistema del vehículo (frente hacia -Z). En el
// cuatriciclo se va a horcajadas en el centro del asiento: conductor adelante y acompañante
// atrás, con las piernas siempre alineadas al cuatri (el acompañante gira solo el torso).
// Devuelve cuánto gira el torso del acompañante del cuatri.
const riderTurn = new T.Quaternion(),
  riderAim = V(),
  UP = V(0, 1, 0);
// Del muñón al ojo del artillero: atrás y arriba del arma, que se inclina de costado con el vehículo.
// Así el alza queda en el centro de la pantalla, que es adonde sale la bala, también en una ladera.
const eyeDir = V();
function mountEye(motor, yaw, pitch) {
  eyeDir.set(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
  const up = V(0, 1, 0).applyQuaternion(motor.quaternion);
  return up.addScaledVector(eyeDir, -up.dot(eyeDir)).normalize().multiplyScalar(HMG.up).addScaledVector(eyeDir, -HMG.back);
}
const GASP = 0.0105; // radianes que se va la mira sin aire, de pie
let puffed = 0; // fase de la respiración
let aimWave = [0, 0]; // balanceo de la mira ya sumado a la puntería
let riderPitch = 0; // hacia dónde apunta en altura, medido desde el vehículo inclinado
function seatRider(root, v, seat, yaw, pitch = 0) {
  const motor = vehicles[v.id];
  root.rotation.order = 'YXZ';
  // El cuerpo va pegado al asiento: toma la inclinación completa del vehículo, mire donde mire. Lo
  // que gira para apuntar es el torso, así que la puntería se pasa al sistema del vehículo.
  riderAim.set(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)).applyQuaternion(riderTurn.copy(motor.quaternion).invert());
  const side = Math.atan2(-riderAim.x, -riderAim.z);
  riderPitch = Math.asin(max(-1, min(1, riderAim.y)));
  if (isQuad(v)) {
    root.position
      .set(0, 0, seat ? 0.56 : 0.08)
      .applyQuaternion(motor.quaternion)
      .add(motor.position);
    root.quaternion.copy(motor.quaternion);
    return seat ? side : 0;
  }
  // 4×4: chofer, acompañante y dos atrás (seatAt da el lugar de cada asiento).
  if (seat === gunSeat(v)) {
    // Artillero: parado detrás del arma (en el tanque, asomado de la escotilla), mirando para donde
    // apunta el caño.
    const gy = gunYaw(v) - v.yaw,
      gp = gunPitch(v),
      [px, py, pz] = gunPivot(v);
    root.position
      .set(
        px + sin(gy) * cos(gp) * HMG.back + sin(gy) * sin(gp) * HMG.up,
        py - sin(gp) * HMG.back + cos(gp) * HMG.up - 1.63,
        pz + cos(gy) * cos(gp) * HMG.back + cos(gy) * sin(gp) * HMG.up,
      )
      .applyQuaternion(motor.quaternion)
      .add(motor.position);
    root.quaternion.copy(motor.quaternion).multiply(riderTurn.setFromAxisAngle(UP, gy));
    return 0;
  }
  const [sx, sb] = seatAt(seat, v);
  root.position
    .set(sx, 0, sb)
    .applyQuaternion(motor.quaternion)
    .add(motor.position);
  root.quaternion.copy(motor.quaternion);
  if (!seat) return 0;
  // Las piernas quedan para adelante; mirando muy atrás, se acomoda también la cadera.
  const twist = max(-1.25, min(1.25, side));
  root.quaternion.multiply(riderTurn.setFromAxisAngle(UP, (side - twist) * 0.7));
  return twist + (side - twist) * 0.3;
}
// Uno mismo en tercera persona (4×4 y cuatri): el soldado entero de su bando y su clase,
// sentado como lo ven los demás. Desde los ojos (mine) se ve sin cabeza ni brazos: las manos van aparte.
let selfRig = null;
function ownRider(t, dt, show, mine = false) {
  if (!show || !me || !car) {
    if (selfRig) selfRig.visible = false;
    return;
  }
  const role = me.role || 0;
  if (!selfRig || selfRig.userData.team !== me.team) {
    if (selfRig) scene.remove(selfRig);
    const gun = rifle();
    selfRig = makeSoldier(me.team, gun, role);
    Object.assign(selfRig.userData, { gun, team: me.team, role });
    scene.add(selfRig);
  }
  if (selfRig.userData.role !== role) {
    selfRig.userData.role = role;
    selfRig.userData.setRole?.(role);
  }
  selfRig.visible = me.hp > 0;
  pintar(selfRig.userData.gun, miPintura());
  const twist = seatRider(selfRig, car, me.seat, ctl.yaw, ctl.pitch),
    gun = selfRig.userData.gun;
  fitKit(gun, me.kit);
  equip(gun, me.gun);
  selfRig.animate({
    t,
    dt,
    pitch: me.seat ? riderPitch : ctl.pitch,
    low: 0,
    steer: (carState[car.id] || car).steer || 0,
    reload: loading(me),
    fire: max(0, flash),
    wrap: me.wrap > 0 ? 1 : 0,
    wrapU: me.wrap > 0 ? progress('w' + id, wrapTime(me.role || 0, me.wrapMate), serverNow()) : 0,
    seated: !manning(),
    mount: manning(),
    driver: me.seat === 0,
    quad: isQuad(car),
    twist,
  });
  selfRig.userData.self(mine ? 2 : 0);
  if (mine) {
    // Sentado, el cuerpo se corre para que el cuello quede justo debajo de la vista: se ven el pecho, las
    // piernas y los pies, y nunca la ropa por adentro.
    selfRig.updateMatrixWorld();
    selfRig.worldToLocal(bodyTo.copy(cam.position)).sub(selfRig.userData.neck(bodyEye));
    bodyTo.y = max(-0.06, min(0.1, bodyTo.y - 0.17));
    bodyTo.z += 0.13;
    if (seatGap.w !== car.id * 16 + me.seat) seatGap.set(bodyTo.x, bodyTo.y, bodyTo.z, car.id * 16 + me.seat);
    const k = 1 - Math.exp(-dt * 7);
    seatGap.set(mix(seatGap.x, bodyTo.x, k), mix(seatGap.y, bodyTo.y, k), mix(seatGap.z, bodyTo.z, k), seatGap.w);
    selfRig.position.add(bodyTo.set(seatGap.x, seatGap.y, seatGap.z).clampLength(0, 0.6).applyQuaternion(selfRig.quaternion));
  }
}
// Uno mismo caído y herido, en primera persona: se ve el cuerpo tendido, con las piernas adelante
// y la mano apretando la herida, desde los ojos. Devuelve dónde quedan los ojos, o nada.
let downRig = null,
  downFor = 0,
  downPose = 0,
  downHaul = 0;
const downEye = V();
let proneWas = 0; // si lo bajaron estando cuerpo a tierra
function ownDown(t, dt) {
  const on = me.hp <= 0 && me.down && !me.blown && me.respawn > 0.3 && state.phase === 'playing' && !(selfBody?.parent && ragdollOf(selfBody));
  if (!on) {
    if (me.hp > 0) proneWas = +!!me.prone;
    // Se rindió o se desangró: el cuerpo se queda donde estaba.
    if (downRig?.visible && me.hp <= 0 && !me.blown && me.respawn <= 0.3) {
      downRig.userData.face.scale.setScalar(1);
      bodies.leave(downRig, downRig.userData.team);
      downRig = null;
    }
    if (downRig) downRig.visible = false;
    downFor = downPose = downHaul = 0;
    return null;
  }
  const role = me.role || 0;
  if (!downRig || downRig.userData.team !== me.team) {
    if (downRig) store(downRig, downRig.userData.team);
    downRig = fetchSoldier(me.team, role);
    downRig.getObjectByName('shade').visible = false;
    Object.assign(downRig.userData, { team: me.team, role });
    scene.add(downRig);
  }
  if (downRig.userData.role !== role) (downRig.userData.role = role), downRig.userData.setRole?.(role);
  const { gun, face } = downRig.userData;
  pintar(gun, miPintura());
  fitKit(gun, me.kit);
  equip(gun, me.gun);
  downFor += dt;
  downPose = min(1, downFor * 1.6);
  downHaul = mix(downHaul, me.hauled ? 1 : 0, 1 - Math.exp(-dt * 5));
  downRig.visible = true;
  downRig.position.set(me.x, me.y, me.z);
  downRig.rotation.set(0, me.yaw, 0);
  layDown(downRig, me, downPose);
  if (downFor === dt) downRig.userData.setQuirk?.(id);
  downRig.animate({ t, dt, dead: downHaul > 0.01 ? downHaul : 0, down: downPose * (1 - downHaul), fall: me.fall, prone: proneWas * (1 - downPose) });
  Object.assign(lastLying, { at: performance.now(), k: downPose * (1 - downHaul), fall: me.fall, yaw: me.yaw, t });
  face.scale.setScalar(1);
  downRig.updateWorldMatrix(true, true);
  face.getWorldPosition(downEye);
  downEye.y = max(downEye.y + 0.17, height(downEye.x, downEye.z) + 0.3);
  face.scale.setScalar(0.001);
  face.updateMatrixWorld(true);
  // Al caer, la vista baja sola hacia el cuerpo; después se mira libremente.
  if (downFor < 0.9) {
    const k = 1 - Math.exp(-dt * 6);
    ctl.yaw += Math.atan2(sin(me.yaw - ctl.yaw), cos(me.yaw - ctl.yaw)) * k;
    ctl.pitch = mix(ctl.pitch, -0.42, k);
  }
  return downEye;
}
// Sangre que gotea del herido, y el sonido de cada vuelta de la venda.
const seeps = new Map(),
  turns = new Map();
function seep(p, at, dt, near = 0) {
  if (!p.wound || p.hp <= 0 || p.vehicle >= 0 || near > 40) return void seeps.delete(p.id);
  const left = (seeps.get(p.id) ?? 0.2) - dt;
  if (left > 0) return seeps.set(p.id, left);
  fx.drip(at, p.wound === 2);
  seeps.set(p.id, (p.wound === 2 ? 0.45 : 1.3) * (0.7 + 0.6 * Math.random()));
}
function wrapSound(who, u, pos) {
  if (!(u > 0)) return void turns.delete(who);
  // Rasgar el sobre, una pasada por vuelta y la punta que se pega.
  const n = u < BEAT.rip - 0.02 ? -1 : u >= BEAT.seal + 0.04 ? 9 : min(turnOf(u), 4),
    was = turns.get(who) ?? -1;
  if (n === was) return;
  turns.set(who, n);
  audio.bandage(n === 0 ? 'open' : n === 9 ? 'end' : 'turn', pos);
}
// Puertas, escotillas y rampas: las abre quien está subiendo o bajando y vuelven solas.
const swings = new Map();
function swing(id, trip) {
  if (!trip.part) return;
  const key = id + trip.part,
    was = swings.get(key);
  if (!was || was.open < trip.open) swings.set(key, { id, part: trip.part, open: trip.open });
}
const sightFov = (x) => (360 / Math.PI) * Math.atan(Math.tan((75 * Math.PI) / 360) / x);
function turnDoors() {
  for (const [key, q] of swings) {
    swingPart(vehicles[q.id], q.part, q.open);
    // Cada cuadro se vuelve a pedir; si nadie lo hace, queda cerrada.
    if (q.open > 0) q.open = 0;
    else swings.delete(key);
  }
}
// Las manos del que sube: dónde se agarran y cuánto soltó el arma.
function grabOf(p, v, trip) {
  const e = p.tripOut ? p.trip : (p.tripT || 1) - p.trip,
    q = handsAt(p, v, trip);
  q.k = T.MathUtils.smoothstep(e, 0, 0.22) * (trip.sit && p.seat ? 1 - T.MathUtils.smoothstep(trip.u, 0.86, 1) : 1);
  return q;
}
// De lejos no se distinguen el cargador, la mira ni las piezas chicas del fusil, y cada una es un dibujo más.
function bare(gun, far, key) {
  const now = far ? key : -1;
  if (gun.userData.bare === now || (!far && gun.userData.bare === undefined)) return;
  gun.userData.bare = now;
  gun.traverse((q) => {
    if (!q.isMesh || q.name === 'flash') return;
    if (!q.geometry.boundingSphere) q.geometry.computeBoundingSphere();
    q.layers.mask = far && q.geometry.boundingSphere.radius < 0.13 ? 0 : 1;
  });
}
function animatePlayers(t, dt) {
  turnDoors();
  if (me?.trip > 0 && me.vehicle >= 0 && carState[me.vehicle]) swing(me.vehicle, boarding(me, carState[me.vehicle]));
  let f = 1 - Math.exp(-dt * 15),
    rt = renderTime();
  for (let s of state.vehicles) {
    const driving = car?.id === s.id && me.seat === 0;
    let target = driving ? ride() : { ...s };
    if (!driving && s.hp > 0) {
      // Interpolado entre dos estados reales; si voy de acompañante, apenas atrasado.
      const v = sample('v', s.id, car?.id === s.id ? serverNow() - 0.03 : renderTime());
      if (v) Object.assign(target, { x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: v.speed, steer: v.steer, ty: v.ty, tp: v.tp, gy: v.gy, gp: v.gp, slip: v.slip, hand: v.hand, pitch: v.pitch, roll: v.roll });
    }
    let d = carState[s.id];
    if (!d || dist(d, target) > 6 || (d.hp <= 0 && s.hp > 0)) d = carState[s.id] = { ...target };
    else {
      // Al conducir se sigue la predicción casi al instante. Las correcciones del servidor se absorben.
      const k = driving ? 1 - Math.exp(-dt * 24) : car?.id === s.id ? 1 - Math.exp(-dt * 20) : f;
      for (let key of ['x', 'y', 'z', 'speed', 'steer', 'tp', 'gp', 'slip']) d[key] = mix(d[key] || 0, target[key] || 0, k);
      d.hand = !!target.hand;
      d.yaw = lerpAngle(d.yaw, target.yaw, k);
      d.pitch = mix(d.pitch || 0, target.pitch || 0, k);
      d.roll = lerpAngle(d.roll || 0, target.roll || 0, k);
      d.ty = lerpAngle(d.ty || 0, target.ty || 0, k);
      d.gy = lerpAngle(d.gy || 0, target.gy || 0, k);
      if (car?.id === s.id && manning() && s.hp > 0) {
        // Mi propia arma sigue la mira al instante; el servidor llega un viaje de red después.
        const base = d.yaw + (s.kind ? d.ty : 0),
          rel = Math.atan2(sin(ctl.yaw - base), cos(ctl.yaw - base));
        ctl.pitch = min(HMG_UP, max(gunFloor(s, rel), ctl.pitch));
        d[s.kind ? 'gy' : 'ty'] = rel;
        d[s.kind ? 'gp' : 'tp'] = ctl.pitch + raise;
      }
      d.kind = s.kind;
      d.cool = s.cool;
      d.hp = s.hp;
    }
    const qd = isQuad(s),
      vObj = vehicles[s.id];
    if (!vObj) continue;
    // Tipo de vehículo que esta partida no usa.
    if (s.absent) {
      vObj.visible = false;
      continue;
    }
    // En el istmo, a más de medio kilómetro un vehículo son unos puntos: no se dibuja.
    if (istmo && Math.hypot(d.x - cam.position.x, d.z - cam.position.z) > (touch ? 380 : 600) * Math.max(1, 60 / cam.fov)) {
      vObj.visible = false;
      continue;
    }
    if (s.hp > 0) delete wreckAt[s.id];
    else wreckAt[s.id] ??= t;
    if (s.kind === 1) updateArmor(vObj, d, dt);
    else if (qd) updateQuad(vObj, d, dt, d.steer || 0);
    else {
      (d.load = s.load), (isTruck(s) ? updateTruck : isCargo(s) ? updateCamion : updateJeep)(vObj, d, dt, d.steer || 0);
      // Los restos quedan bien abollados; al reaparecer el 4×4 vuelve sano.
      if (s.dents) deformJeep(vObj, dentsOf(s));
    }
    // Bidones, rueda de auxilio y demás: se ven hasta que un tiro los arranca.
    if (!s.kind)
      for (const o of vObj.children)
        if (o.name === 'loose') {
          const i = o.userData.loose;
          o.visible = s.hp > 0 && !((s.lost || 0) >> i & 1) && !(performance.now() - (shedAt[s.id * 8 + i] || -1e9) < 1500);
        }
    if (s.kind !== 1) trimDetail(vObj, cam.position.distanceTo(vObj.position), (touch ? 38 : 85) * settings.reach);
    // Detalle según la distancia y la calidad; con mira de aumento se acerca lo que se ve.
    vehicleDetail(vObj, cam.position.distanceTo(vObj.position) * (me?.ads && me.kit & 28 ? 0.4 : 1), ((touch ? [0.24, 0.42, 0.8, 1.3] : [0.55, 0.85, 1.4, 2.2])[tier] ?? 1) * settings.reach * (scant() ? 0.6 : 1), s.hp > 0 && !(vObj.userData.dentKey && !/^[0,]*$/.test(vObj.userData.dentKey)));
    // Restos: piezas sueltas, torreta despedida y munición que se cocina.
    wrecks.vehicle(s, vObj, dt);
    // Motor dañado: humo y, al final, fuego.
    const life = s.hp / kindOf(s).hp;
    if (life < 0.4 && dist(d, me) < 260) {
      smokeAt[s.id] = (smokeAt[s.id] || 0) - dt;
      if (smokeAt[s.id] <= 0) {
        // Restos: humo negro denso y, los primeros segundos, fuego.
        const wreck = s.hp <= 0,
          burning = wreck && t - wreckAt[s.id] < (s.kind === 1 ? 14 : 9);
        smokeAt[s.id] = wreck ? 0.12 : 0.09 + 0.12 * life;
        const bay = s.kind === 1 ? 2.2 : qd ? -0.1 : -1.6;
        fx.damaged({ x: d.x - sin(d.yaw) * bay, y: d.y + (s.kind === 1 ? 1.7 : qd ? 0.85 : 1.3), z: d.z - cos(d.yaw) * bay }, wreck ? (burning ? 1 : 0.7) : 1 - life / 0.4);
      }
    }
  }
  golpear(touch ? 2.5 : 4);
  bodies.most = touch ? 3 + 2 * tier : 8 + 4 * tier;
  bodies.update(dt, cam.position, tier < 1 ? 120 : 260);
  for (let p of state.players) {
    const own = p.id === id,
      o = own ? ownSoldier(dt) : others.get(p.id);
    if (!o) continue;
    if (own) p = me;
    const ip = own ? { ...me, trip: me.trip > 0 ? max(1e-5, me.trip - min(lag, DT)) : 0, x: backAt.x, y: backAt.y, z: backAt.z, yaw: ctl.yaw, pitch: ctl.pitch } : sample('p', p.id, rt) || p;
    let root = o.root,
      v = carState[p.hp > 0 ? ip.vehicle : p.vehicle];
    // Subiendo o bajando: hasta que se sienta se lo dibuja como a pie, sobre su recorrido.
    const ride = v && p.hp > 0 && ip.trip > 0 ? v : null,
      trip = ride ? boarding(ip, ride) : null;
    if (trip && !trip.sit) v = null;
    if (trip) swing(ride.id, trip);
    // Caído o noqueado: se le aflojan las piernas y va directo a su postura (p.fall). Arrastrado,
    // boca arriba. Rematado, se queda como estaba hasta que el cuerpo se suelta.
    const lying = !p.hauled && p.vehicle < 0 && ((p.hp === 0 && p.down) || p.ko > 0.25),
      gone = p.hp === 0 && !p.down && o.lie > 0;
    // Rematado mientras todavía caía: la caída quedaba por la mitad, congelada de pie. Si el aviso que afloja el cuerpo no
    // llega enseguida, se afloja solo.
    o.stuck = gone && !own && o.lie < 0.98 && p.vehicle < 0 && !ragdollOf(root) ? (o.stuck || 0) + dt : 0;
    if (o.stuck > 0.15 && root.visible) slump(root, sin(p.yaw), 0, cos(p.yaw), p.id * 977 + 13), (o.stuck = 0);
    if (!gone) o.lie = lying ? min(1, (o.lie || 0) + dt * 1.6) : max(0, (o.lie || 0) - dt * (p.hauled ? 3 : 1.7));
    o.dead = p.hauled ? min(1, o.dead + dt * 2.2) : p.hp > 0 ? 0 : lying || gone ? max(0, o.dead - dt * 2) : min(1, o.dead + dt * 1.65);
    o.fire = max(0, o.fire - dt * 10);
    // Está por reaparecer: el cuerpo se queda y él toma otro.
    if (own || p.hp > 0) o.left = false;
    else if (!o.left && p.vehicle < 0 && p.respawn <= (p.down ? 0.3 : 2)) leaveBody(o, p), (root = o.root);
    // Charco debajo del caído, un momento después de que toca el piso.
    if (p.hp > 0 || p.vehicle >= 0) o.pool = 0;
    else if (o.pool >= 0 && (o.pool += dt) > 1.1) {
      o.pool = -1;
      if (root.visible && dist(me, p) < 90) fx.pool(root.userData.bones[0].getWorldPosition(V()), 0.7 + 0.5 * Math.random());
    }
    if (dist(me, p) < 30) root.userData.soak?.(dt);
    // Cuerpo despedido por una explosión: lo mueve la física (ragdoll.js) hasta que reaparece.
    if (ragdollOf(root)) {
      if (p.hp > 0 || p.vehicle >= 0) drop(root);
      else {
        root.visible = dist(me, p) < 465 && p.respawn > 2;
        part(root, 'shade').visible = false;
        const flash = part(root, 'flash');
        if (flash) flash.visible = false;
        o.wasDead = true;
        continue;
      }
    }
    const down2 = max(0, min(1, poseOf(p) - 1));
    if (!(p.hp <= 0 || lying)) o.prone = mix(o.prone || 0, down2, f);
    else if (o.lie >= 1) o.prone = +(p.hp > 0);
    o.crouch = mix(o.crouch, min(1, poseOf(p)), f);
    propped(o, p, t, dt);
    root.visible = dist(me, p) < 465 && (p.hp > 0 || p.respawn > (p.down ? 0.3 : 2)) && !(trip ? trip.hidden : v && v.kind === 1 && (p.seat !== gunSeat(v) || (car?.id === v.id && ctl.gunner && me.seat === 0)));
    if (!root.visible) continue;
    let strafe = 0,
      back = null,
      board = null;
    if (!trip?.pose) o.climb = 0;
    let twist = 0;
    if (v) {
      twist = seatRider(root, v, ip.seat, ip.yaw, ip.pitch);
      if (trip) {
        // Ya sentándose: del punto del recorrido a su asiento, sin salto.
        const seat = boarding({ ...ip, trip: ip.tripOut ? ip.tripT : 1e-4 }, v);
        root.position.x += trip.x - seat.x;
        root.position.y += trip.y - seat.y;
        root.position.z += trip.z - seat.z;
      }
    } else if (trip?.pose) {
      const motor = vehicles[ride.id];
      // Viene caminando con otro rumbo: entra en la toma girando, no de golpe.
      if (!o.climb) (o.climb = 1e-3), (o.climbQ = root.quaternion.clone()), (o.climbP = root.position.clone());
      board = boardRoot(root, motor.position, motor.quaternion, ride.yaw, trip.pose);
      if (o.climb < 1 && !ip.tripOut) {
        o.climb = min(1, o.climb + dt / 0.24);
        const k = 1 - T.MathUtils.smoothstep(o.climb, 0, 1);
        root.quaternion.slerp(o.climbQ, k);
        if (o.climbP.distanceTo(root.position) < 0.5) root.position.lerp(o.climbP, k);
        // La red avisa con la subida ya empezada: la pose entra desde que se la ve, no desde que empezó.
        board.w *= 1 - k;
      }
      o.face = trip.yaw;
    } else if (trip) {
      root.position.set(trip.x, trip.y, trip.z);
      o.face = lerpAngle(o.face ?? root.rotation.y, trip.yaw, 1 - Math.exp(-dt * 11));
      root.rotation.set(0, o.face, 0);
    } else {
      // Posición interpolada: ya es suave, se dibuja tal cual.
      const ddx = ip.x - root.position.x,
        ddz = ip.z - root.position.z,
        d = Math.hypot(ddx, ddz);
      if (d > 0.004 && d < 3) {
        // Dirección del paso relativa a donde mira el soldado, suavizada para que no tiemble.
        const lx = (ddx * cos(ip.yaw) - ddz * sin(ip.yaw)) / d,
          lz = (ddx * sin(ip.yaw) + ddz * cos(ip.yaw)) / d;
        const k = 1 - Math.exp(-dt * 8);
        o.tx = mix(o.tx, lx, k);
        o.tz = mix(o.tz, lz, k);
      }
      // Velocidad real del soldado (posición interpolada): las piernas y los pasos siguen lo
      // que de verdad camina, no la velocidad máxima de su postura.
      if (dt > 0) o.spd = d < 3 ? mix(o.spd ?? 0, d / dt, 1 - Math.exp(-dt * 6)) : 0;
      strafe = o.tx;
      back = o.tz;
      root.position.set(ip.x, ip.y, ip.z);
      // Recién bajado termina de girar hacia donde mira; sin esto el cuerpo daba media vuelta en un cuadro.
      if (o.face !== undefined) {
        o.face = lerpAngle(o.face, ip.yaw, 1 - Math.exp(-dt * 11));
        if (Math.abs(Math.atan2(sin(ip.yaw - o.face), cos(ip.yaw - o.face))) < 0.02 || p.hp <= 0) o.face = undefined;
      }
      root.rotation.set(0, o.face ?? ip.yaw, 0);
      layDown(root, { x: ip.x, y: ip.y, z: ip.z, yaw: ip.yaw }, max(o.lie || 0, o.dead));
    }
    part(root, 'shade').visible = !v;
    // Pasos de los demás en el instante en que el pie toca el suelo en la animación.
    // Los sonidos propios salen por otro lado.
    const near = own ? 1e3 : dist(me, p);
    // Puerta o escotilla al subir o bajar de un vehículo.
    if (o.vehicle !== undefined && o.vehicle !== p.vehicle && near < 60) {
      const w = state.vehicles[p.vehicle >= 0 ? p.vehicle : o.vehicle];
      audio.door({ x: ip.x, y: ip.y + 1, z: ip.z }, w?.kind === 1);
    }
    o.vehicle = p.vehicle;
    const filling = p.gun === 6 ? charging(p) : p.reload > 0;
    if (filling && !o.reloading && (own ? fromBack() : near < 40)) p.gun === 6 ? rockets.reload({ x: p.x, y: p.y + 1.2, z: p.z }) : audio.reload({ x: p.x, y: p.y + 1.2, z: p.z }, p.gun, !p.ammo, weaponOf(p.gun, p.kit).reload);
    o.reloading = filling;
    if (p.hp <= 0 && !o.wasDead && near < 42) audio.combatShout('down', { x: p.x, y: p.y + 1.3, z: p.z });
    o.wasDead = p.hp <= 0;
    // Arma baja salvo al apuntar, disparar hace poco o ir en el 4×4.
    const aiming = p.ads || t - o.shotAt < 1.8 || !!v;
    o.low = mix(o.low, aiming ? 0 : 1, 1 - Math.exp(-dt * (aiming ? 12 : 3)));
    if (v) o.face = undefined;
    const push = trip ? { f: 0, s: 0 } : braking(ip);
    let tumble = 0;
    if (o.ragdoll > 0) {
      o.ragdoll = max(0, o.ragdoll - dt);
      const frac = o.ragdoll / max(0.01, o.ragdollMax || 1);
      tumble = Math.min(1, frac * 2.4);
    }
    if ((p.role || 0) !== o.role) {
      o.role = p.role || 0;
      root.userData.setRole?.(o.role);
    }
    const urgent = own || trip || v || me.ads || scopeView > 0 || cam.fov < 50 ||
      p.hp <= 0 || p.ko || p.drag || p.hauled || p.wrap || p.throwing || filling ||
      o.jolt || o.fire > 0 || o.swap < 1 || tumble || !p.ground || o.lastPoseGun !== p.gun;
    const poseDt = poseTime(o, dt, Math.min(near, cam.position.distanceTo(root.position)), urgent, p.id);
    o.lastPoseGun = p.gun;
    if (poseDt) root.animate({
      t,
      dt: poseDt,
      // Frenando con envión sigue con las piernas a la velocidad que de verdad lleva.
      speed: trip ? (o.gait = mix(o.gait ?? 0, trip.walk, 1 - Math.exp(-dt * 9))) : (o.gait = p.moving || p.brake > 0 ? min(p.sprint || p.brake > 0 ? RUN : p.prone?.92:p.crouch ? 2.15 : p.ads ? 2.4 : 4.4, (o.spd ?? 9) * 1.05) : 0),
      pitch: v && p.seat === gunSeat(v) ? gunPitch(v) : v && p.seat ? riderPitch : own && !(backK > 0.02) ? ip.pitch * 0.15 : ip.pitch,
      back,
      low: o.low,
      toss: progress('t' + p.id, 1.05, serverNow()),
      steer: v ? v.steer || 0 : 0,
      prone:o.prone, crouch: trip ? trip.crouch : o.crouch,
      reload: loading(p),
      swap: o.swap ?? 1,
      fire: o.fire,
      dead: o.dead,
      tumble,
      strafe: trip ? 0 : strafe,
      seated: !!v && ip.seat !== gunSeat(v),
      mount: !!v && ip.seat === gunSeat(v),
      driver: p.seat === 0,
      quad: !!v && isQuad(v),
      twist,
      surge: v ? 0 : push.f,
      sway: v ? 0 : push.s,
      air: !v && !trip && !p.ground && p.hp > 0 && (o.airT = (o.airT || 0) + dt) > 0.07,
      vy: p.vy || 0,
      turn: v || !(dt > 0) ? 0 : turnRate(o, ip.yaw, poseDt),
      jolt: o.jolt || null,
      haul: (o.haul = mix(o.haul || 0, p.drag ? 1 : 0, 1 - Math.exp(-poseDt * 7))) > 0.01 ? o.haul : 0,
      wrap: (o.tying = mix(o.tying || 0, p.wrap > 0 ? 1 : 0, 1 - Math.exp(-poseDt * 9))) > 0.01 ? o.tying : 0,
      wrapMate: !!p.wrapMate,
      wrapU: p.wrap > 0 ? progress('w' + p.id, wrapTime(p.role || 0, p.wrapMate), serverNow()) : 0,
      down: o.lie > 0 ? o.lie : 0,
      fall: p.fall,
      grab: ride ? grabOf(ip, ride, trip) : p.build && obrador && (p.id !== id || fromBack()) ? obrador.manos(p, ip.x, ip.y, ip.z, ip.yaw, t) : susLentes(o, p, ip, own, dt, near),
      board,
      tired: p.tired ?? null,
      prop: o.prop > 0.01 && !v && !trip ? o.prop : 0,
    });
    // El que viene sin aire se oye de cerca.
    if (!own && p.tired > 0.4 && p.hp > 0 && !(p.ko > 0) && near < 13 && t > (o.pantAt || 0)) (o.pantAt = t + audio.pant(p.tired, { x: ip.x, y: ip.y + 1.5, z: ip.z }));
    o.jolt = null;
    seep(p, ip, dt, near);
    if (near < 22) wrapSound(p.id, progress('w' + p.id, wrapTime(p.role || 0, p.wrapMate), serverNow()), { x: ip.x, y: ip.y + 1.1, z: ip.z });
    if (p.ground || v) o.airT = 0;
    if (root.userData.footfall) {
      if (p.ground && near < 45) {
        const kind = p.sprint ? 2 : p.crouch ? 0 : 1,
          top = p.sprint ? RUN : p.crouch ? 2.15 : p.ads ? 2.4 : 4.4;
        p.prone ? audio.crawl(ip) : audio.footstep({ x: ip.x, y: ip.y + 0.05, z: ip.z }, surfaceAt(ip.x, ip.y, ip.z), kind, 0.5 + 0.5 * min(1, (o.spd ?? top) / top));
      }
      root.userData.footfall = 0;
    }
    // Al cambiar de postura, ropa y equipo que se acomodan mientras dura el movimiento.
    if (!v && p.hp > 0 && !p.ko && near < 25) poseSound(o, p, { x: ip.x, y: ip.y + 0.6, z: ip.z });
    // Equipo que golpetea al trotar (1) o al correr (2).
    const free = (p.moving || p.brake > 0) && p.ground && !v && p.hp > 0 && near < 40;
    audio.gear(p.id, ip, !free ? 0 : p.sprint ? 2 : p.crouch || p.ads ? 0 : 1);
    let flashNode = part(root, 'flash');
    if (flashNode) flashNode.visible = o.fire > 0.62;
    // Accesorios a la vista y láser: apunta adonde mira; con el arma baja, adonde va el cañón.
    const gun = root.userData.gun;
    if (gun) {
      // Cambio de arma: guarda la que lleva, y a mitad de camino aparece la otra en la mano.
      if (o.gun === undefined || near > 90 && !own || p.hp <= 0) (o.gun = p.gun), (o.swap = 1);
      else if (o.gun !== p.gun && !(o.swap < 0.5)) {
        o.swap = 0;
        if (!own && near < 14) audio.gear(p.id, ip, 1);
      }
      if (o.swap < 1) {
        o.swap = min(1, o.swap + dt / (p.gun === 6 && o.swap >= 0.5 ? 1.3 : 0.52));
        if (o.swap >= 0.5) o.gun = p.gun;
      }
      fitKit(gun, p.kit);
      equip(gun, o.gun);
      pintar(gun, pinturaDe(p.id));
      bare(gun, touch && !own && near > (scant() ? 28 : 45) * (1 + tier * 0.6) && !(me.ads && cam.fov < 45), o.gun * 1e6 + (p.kit || 0));
      if (o.gun === 6) {
        const w = part(gun, 'warhead');
        if (w) w.visible = p.gun !== 6 ? false : p.bag > 0 ? loading(p) > 0.74 : p.ammo > 0 || (p.reload > 0 && p.reload < 0.9);
      }
      const beam = !!(p.kit & (LASER | LIGHT)) && (own || p.beam) && !o.dead && !(v && p.seat === 0) && (own ? fromBack() && ctl.beam : near < 300);
      if (beam !== o.beam || gun.userData.kit !== o.beamKit) {
        o.beamKit = gun.userData.kit;
        if (o.beam !== undefined && beam !== o.beam && near < 16) audio.laserToggle({ x: ip.x, y: ip.y + 1.3, z: ip.z });
        laserOn(gun, beam);
        o.beam = beam;
      }
      if (beam) beamOf(gun, ip, o, p);
    }
  }
}
// Suena una vez por tramo (de pie ↔ agachado ↔ tirado), justo cuando empieza a moverse.
const ownPose = {};
function poseSound(o, p, pos) {
  const now = poseOf(p),
    was = o.poseWas ?? now,
    dir = Math.sign(now - was);
  o.poseWas = now;
  if (!dir) return void (o.poseDir = 0);
  const low = dir > 0 ? now > 1 : now >= 1, // tramo entre agachado y tirado
    leg = dir * (low ? 2 : 1);
  if (o.poseDir === leg) return;
  o.poseDir = leg;
  const from = dir > 0 ? (low ? 1 : 0) : low ? 2 : 1;
  audio.posture(pos, from, from + dir, dir > 0 ? (low ? POSE.drop : POSE.duck) : low ? POSE.lift : POSE.rise, surfaceAt(pos?.x ?? me.x, pos ? pos.y - 0.6 : me.y, pos?.z ?? me.z));
}
// Entre agachado y cuerpo a tierra se apoya en la mano izquierda: cuánto (0 a 1), entrando y saliendo suave.
function propped(o, p, t, dt) {
  const now = poseOf(p),
    was = o.poseSeen ?? now;
  if (Math.abs(now - was) > 1e-4 && max(now, was) > 1.001 && p.vehicle < 0 && p.hp > 0 && !(p.ko > 0)) (o.propAt = t), (o.propWay = now > was ? 1 : -1);
  o.poseSeen = now;
  return (o.prop = mix(o.prop || 0, t - (o.propAt ?? -9) < 0.1 ? 1 : 0, 1 - Math.exp(-dt * 13)));
}
const palmTurn = new T.Quaternion(),
  palmAng = new T.Euler();
const ownProp = {}; // el propio, en primera persona
const sat01 = (x) => Math.max(0, Math.min(1, x));
// Velocidad de giro del cuerpo de otro jugador, suavizada.
function turnRate(o, yaw, dt) {
  const d = o.lastYaw === undefined ? 0 : Math.atan2(sin(yaw - o.lastYaw), cos(yaw - o.lastYaw)) / dt;
  o.lastYaw = yaw;
  return (o.turn = mix(o.turn || 0, Math.max(-9, Math.min(9, d)), 1 - Math.exp(-dt * 14)));
}
const eyeAt = V(),
  gunDir = V(),
  hitAt = V(),
  ownDir = V(),
  rq = new T.Quaternion();
function raycastLaser(origin, dir, playerId, vehicleId, out, lejos = 300) {
  let range = obstacleDistance(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, lejos);
  for (const v of state.vehicles) if (v.id !== vehicleId)
    range = min(range, vehicleHit(v, origin.x, origin.y, origin.z, dir.x, dir.y, dir.z).t);
  for (const q of state.players) if (q.id !== playerId && q.hp > 0 && q.vehicle < 0) {
    const hit = soldierHit(q, origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 0);
    range = min(range, hit.body, hit.face);
  }
  return out.copy(origin).addScaledVector(dir, range);
}
// Mi láser o mi linterna vistos desde afuera: nacen en el arma del cuerpo y van adonde marca la mira. Deja el origen en
// ownEye y la dirección en ownDir.
function aimFrom(gun, name) {
  const up = ctl.pitch + raise,
    lens = gun.getObjectByName(name) || gun;
  raycastLaser(ownEye.set(me.x, me.y + eyeHeight(me), me.z), ownDir.set(-sin(ctl.yaw) * cos(up), sin(up), -cos(ctl.yaw) * cos(up)), me.id, me.vehicle, hitAt);
  lens.updateWorldMatrix(true, false);
  lens.getWorldPosition(ownEye);
  // Con algo pegado a la cara, el punto queda detrás de la lente: ahí manda la dirección de la vista.
  if (eyeAt.subVectors(hitAt, ownEye).dot(ownDir) > 0.6) ownDir.copy(eyeAt).normalize();
}
// Láser de otro soldado: sigue la dirección real del arma en el mundo.
function beamOf(gun, ip, o, p) {
  const eye = gun.getObjectByName('laserEye'),
    bulb = gun.getObjectByName('lampEye');
  if (bulb) {
    bulb.updateWorldMatrix(true, false);
    bulb.getWorldPosition(eyeAt);
    gun.getWorldQuaternion(rq);
    torch.glare(p.id, eyeAt, gunDir.set(0, 0, -1).applyQuaternion(rq).normalize(), cam);
  }
  if (!eye) return;
  eye.updateWorldMatrix(true, false);
  eye.getWorldPosition(eyeAt);
  gun.getWorldQuaternion(rq);
  gunDir.set(0, 0, -1).applyQuaternion(rq).normalize();
  // El propio, visto de atrás, termina donde marca la mira: ahí va a pegar la bala.
  if (p.id === id) {
    const up = ctl.pitch + raise;
    raycastLaser(ownEye.set(me.x, me.y + eyeHeight(me), me.z), gunDir.set(-sin(ctl.yaw) * cos(up), sin(up), -cos(ctl.yaw) * cos(up)), p.id, p.vehicle, hitAt);
    // Lo que se cruza entre el caño y ese punto también lo corta.
    const far = gunDir.subVectors(hitAt, eyeAt).length();
    gunDir.divideScalar(far || 1);
    if (far > 1.2) raycastLaser(ownEye.copy(eyeAt), gunDir, p.id, p.vehicle, ownHit), ownHit.distanceTo(eyeAt) < far - 0.3 && hitAt.copy(ownHit);
  } else raycastLaser(eyeAt, gunDir, p.id, p.vehicle, hitAt);
  lasers.set(p.id, eyeAt, hitAt, 1, cam, false, eye.userData.green);
}
// Mira 2×: cuánto se ve el ocular (0 a 1) y el campo visual al apuntar.
let scopeView = 0;
const scopeCam = new T.PerspectiveCamera(17, 1, 0.06, coast ? 4200 : 1800),
  scopeTarget = new T.WebGLRenderTarget(touch ? 384 : 640, touch ? 384 : 640, { depthBuffer: true });
scopeTarget.texture.colorSpace = T.SRGBColorSpace;
// Cuando el mundo se dibuja derecho a la pantalla, la mira tiene que usar los mismos programas: si pide los de una
// textura aparte, la placa compila medio centenar de golpe y la primera vez que se apunta el juego se clava.
const straight = () => touch || tier < 2;
const warmTarget = new T.WebGLRenderTarget(64, 64, { depthBuffer: true });
warmTarget.texture.colorSpace = T.SRGBColorSpace;
warmTarget.isXRRenderTarget = true;
// Lo que falta preparar: una cosa por cuadro, mientras se elige clase y escuadrón.
let warming = [];
const warmed = new Set();
function warmGuns() {
  pintar(drawGun.gun, miPintura());
  for (const slot of [me?.gun, loadout.primary, loadout.secondary, 5, 6]) {
    if (!(slot >= 0) || warmed.has(slot)) continue;
    warmed.add(slot);
    warming.push(() => drawGun.warm(renderer, warmTarget, slot));
  }
}
function warmWorld() {
  if (warmed.has('mundo')) return;
  warmed.add('mundo');
  warming.push(() => renderer.compile(scene, cam));
  warming.push(() => {
    scopeCam.position.copy(cam.position);
    scopeCam.quaternion.copy(cam.quaternion);
    scopeShot();
  });
}
function scopeShot() {
  const shadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  scopeTarget.isXRRenderTarget = drawGun.scope.raw = straight();
  renderer.setRenderTarget(scopeTarget);
  renderer.clear();
  renderer.render(scene, scopeCam);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = shadows;
}
const ownEye = V(),
  ownHit = V();
let aimWas = false,
  triggerWas = false;
// Cámara en tercera persona (4×4, cuatri y blindado): no atraviesa casas, paredes, techos,
// rocas, árboles, el suelo ni otros vehículos. Se tiran cinco rayos desde el pivote hacia
// donde quiere ir la cámara (el centro y los cuatro bordes del plano cercano, para que no
// asome por una esquina). Si algo se interpone se acerca enseguida, sin pasar nunca el
// obstáculo, y cuando se despeja vuelve a alejarse suave.
const camDir = V(),
  camSide = V(),
  camUp = V(),
  camProbe = V(),
  camLift = V(0, 1, 0),
  camEdges = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
  camFan = [[0.45, 0.3], [-0.45, 0.3], [0.9, 0.65], [-0.9, 0.65]];
let camReach = null;
function guardCam(pivot, pos, dt, own) {
  camDir.subVectors(pos, pivot);
  const len = camDir.length();
  if (len < 0.05) return pos;
  camDir.multiplyScalar(1 / len);
  camSide.crossVectors(camDir, camLift);
  if (camSide.lengthSq() < 1e-6) camSide.set(1, 0, 0);
  camSide.normalize();
  camUp.crossVectors(camSide, camDir).normalize();
  let hit = len + 1;
  for (const [a, b] of camEdges) {
    camProbe.copy(pivot).addScaledVector(camSide, a * 0.2).addScaledVector(camUp, b * 0.14);
    let d = obstacleDistance(camProbe.x, camProbe.y, camProbe.z, camDir.x, camDir.y, camDir.z, len + 0.4);
    for (const v of state.vehicles)
      if (v.id !== own) d = min(d, vehicleHit(v, camProbe.x, camProbe.y, camProbe.z, camDir.x, camDir.y, camDir.z).t);
    hit = min(hit, d);
  }
  // Lo que está al costado del camino todavía no tapa, pero está por tapar: la cámara ya se va arrimando y
  // no pega un salto cuando un tronco o una esquina se cruza.
  let soft = len;
  for (const [a, k] of camFan) {
    camProbe.copy(pos).addScaledVector(camSide, a * min(1, len * 0.45)).sub(pivot);
    const L = camProbe.length(),
      d = (obstacleDistance(pivot.x, pivot.y, pivot.z, camProbe.x / L, camProbe.y / L, camProbe.z / L, L) * len) / L;
    soft = min(soft, d - 0.3 + max(0, len - d + 0.3) * k);
  }
  // Lo más cerca que se acerca: casi encima del soldado, nunca adentro del pivote.
  const want = max(0.45, min(len, soft, hit - 0.3)),
    limit = max(0.35, hit - 0.12);
  if (camReach === null) camReach = want;
  else if (want < camReach) camReach = min(limit, mix(camReach, want, 1 - Math.exp(-dt * 20)));
  else camReach = mix(camReach, want, 1 - Math.exp(-dt * 3.2));
  return pos.copy(pivot).addScaledVector(camDir, min(len, camReach));
}
// Vehículo liviano que lleva puesta la cabina con instrumentos: el propio (o al que está subiendo) y, si no,
// el más cercano a la cámara. Cambia recién cuando otro queda claramente más cerca.
let cabId = -1;
function cabNear() {
  const ok = (v) => v && v.kind !== 1 && v.hp > 0 && !v.absent && vehicles[v.id]?.visible;
  const own = me.vehicle >= 0 && state.vehicles[me.vehicle];
  if (own) return ok(own) ? own : null;
  let best = null,
    bd = touch && tier < 2 ? 9 : 18;
  for (const v of state.vehicles) {
    if (!ok(v)) continue;
    const d = dist(carState[v.id] || v, cam.position) - (v.id === cabId ? 1.5 : 0);
    if (d < bd) (bd = d), (best = v);
  }
  cabId = best ? best.id : -1;
  return best;
}
const boardAt = V(),
  seatView = V();
// Cámara detrás de la torreta: el mouse apunta y la torreta lo sigue a su ritmo.
const tankPivot = V();
function tankCam(v, obj, out) {
  tankPivot.set(0, 2.35, 0).applyQuaternion(obj.quaternion).add(obj.position);
  out.set(sin(ctl.yaw) * cos(ctl.pitch), -sin(ctl.pitch), cos(ctl.yaw) * cos(ctl.pitch)).multiplyScalar(8.2).add(tankPivot);
  out.y = max(out.y + 1.7, height(out.x, out.z) + 0.8);
  return out;
}
// Ojos de quien ya está en su lugar: sentado, a horcajadas o detrás del alza de la ametralladora.
function seatEyes(v, obj, seat, out) {
  if (seat === gunSeat(v)) return out.set(...gunPivot(carState[v.id] || v)).applyQuaternion(obj.quaternion).add(obj.position).add(mountEye(obj, ctl.yaw, ctl.pitch + raise));
  if (v.kind === 1) return tankCam(v, obj, out);
  if (isQuad(v)) out.set(0, 1.32, seat ? 0.45 : 0.14);
  else out.set(seatAt(seat, v)[0], 1.63, seatAt(seat, v)[1]);
  return out.applyQuaternion(obj.quaternion).add(obj.position);
}
// Inclinación del vehículo que ya le llega a la vista mientras termina de sentarse.
const leanIn = (roll) => {
  const v = seatK && state.vehicles[me.vehicle],
    obj = v && vehicles[v.id];
  if (!obj) return 0;
  const gun = me.seat === gunSeat(v);
  if (v.kind === 1 && !gun) return roll ? 0 : -0.11 * seatK;
  return seatK * (roll ? obj.rotation.z * (gun ? 0.35 : 1) : gun ? 0 : obj.rotation.x);
};
function match(t, dt) {
  if (frozen()) {
    stamp = performance.now();
    lag = 0;
    dt = 0.001;
  }
  // Con el celular dormido o en otra aplicación el tiempo pasa sin que llegue nada: en práctica no es un corte.
  if (ws.practice && t * 1000 - stamp > 1500) stamp = performance.now();
  if (t * 1000 - stamp > 12000) {
    leave('Sin respuesta del servidor. Volvé a conectarte.');
    return;
  }
  if (t > nextPing && ws.readyState === 1) {
    ws.send(JSON.stringify({ t: 'ping', n: performance.now(), ...(ping ? { p: ping } : {}) }));
    nextPing = t + 1.6;
  }
  lag += dt;
  while (lag >= DT) {
    tick();
    lag -= DT;
  }
  // Subiendo o bajando: la cámara y los controles van como a pie, siguiendo el recorrido del cuerpo.
  const ridden = car;
  boardEye = null;
  seatK = 0;
  if (!me.tripOut) leaving = 0;
  // Terminó de bajar y todavía no lo confirmó el servidor: ya está parado afuera.
  if (car && (me.trip > 0 || me.tripOut)) {
    // El recorrido avanza por pasos de simulación: la vista lo sigue entre paso y paso.
    const left = max(0, me.trip - min(lag, DT)),
      step = boarding({ ...me, trip: left }, carState[car.id] || car);
    boardEye = step.eye || null;
    boardAt.set(step.x, step.y + eyeHeight(me), step.z);
    // Desde acá se cuenta cuánto gira el vehículo: si no, al sentarse la vista daba un latigazo de un cuadro.
    lastVAngle = carState[car.id]?.yaw ?? car.yaw;
    leaving = me.tripOut ? leaving + dt : 0;
    // Al final (o al empezar a bajar) la vista se funde con la de su asiento, que está más atrás.
    // En un blindado, al meterse por la escotilla la vista sale para afuera en vez de cortar.
    const closed = car.kind === 1 && me.seat !== gunSeat(car);
    const remaining = me.tripOut ? max(0, me.tripT - left) : left;
    seatK = 1 - T.MathUtils.smoothstep(remaining, 0, min(me.tripT, closed ? 1.15 : onBack ? 0.82 : 0.42));
    if (!me.tripOut && step.near > 0 && step.u < 0.55) {
      // Junto a la puerta, la vista se va sola hacia donde se mete.
      const k = 1 - Math.exp(-dt * 5 * step.near);
      ctl.yaw = lerpAngle(ctl.yaw, step.yaw, k);
      ctl.pitch = mix(ctl.pitch, -0.2, k * 0.7);
    } else if (!me.tripOut && me.trip < 1) {
      // Llega a su lugar mirando para donde mira el vehículo (o el arma).
      const d = carState[car.id] || car,
        want = me.seat === gunSeat(car) ? gunYaw(d) : d.yaw + (car.kind === 1 ? d.ty || 0 : 0),
        k = 1 - Math.exp(-dt * 8 * (1 - left) ** 1.3);
      ctl.yaw = lerpAngle(ctl.yaw, want, k);
      ctl.pitch = mix(ctl.pitch, car.kind === 1 || me.seat === gunSeat(car) ? 0 : -0.127, k);
    }
    car = null;
  }
  matchFrame(t, dt);
  if (!car) car = ridden;
}
function matchFrame(t, dt) {
  ownTrigger(dt);
  animatePlayers(t, dt);
  // Al reaparecer (o reanimado) se suelta el cuerpo propio.
  if (selfBody?.parent && me.hp > 0) clearSelfBody();
  updateRagdolls(dt, state.vehicles.map((v) => ({ ...(carState[v.id] || v), id: v.id, w: kindOf(v).w, h: kindOf(v).h, d: kindOf(v).d })));
  // Mientras frena con envión sigue dando pasos aunque ya no apriete nada.
  const coast = me.brake > 0 && Math.hypot(me.vx || 0, me.vz || 0) > 0.6;
  const moving = (me.moving || coast) && me.ground && me.hp > 0 && !car,
    run = me.sprint && moving,
    mg = manning(),
    armored = car?.kind === 1 && !mg,
    trip = me.trip > 0 && me.hp > 0,
    building = !!(obrador && me.build && me.hp > 0),
    lentes = !building && !car && !trip && me.hp > 0 && !me.drag && !(me.wrap > 0) && !(me.reload > 0) && !(me.throwing > 0) && !(me.ragdoll > 0) && !(koLeft > 0) && state.phase === 'playing',
    shoot = !building && me.hp > 0 && (me.seat !== 0 || trip) && stow < 0.98 && !armored && !mg && !me.drag && !(me.ragdoll > 0) && !(koLeft > 0);
  if (mg) ctl.gunner = false;
  ctl.canLarga = lentes;
  if (!lentes) bajarLarga();
  ctl.largaU = largaU = max(0, min(1, largaU + (ctl.larga ? dt : -dt * 1.25) / SUBIR));
  $('larga').hidden = !!car || me.hp <= 0;
  stow = trip ? min(1, stow + dt / 0.2) : max(0, stow - dt / 0.3);
  // El artillero suelta las empuñaduras para vendarse.
  const mgTies = mg && me.hp > 0 && me.wrap > 0;
  gunnerHands(mg ? vehicles[car.id] : null, mg && !mgTies);
  // Cambio de arma con animación (guardar y desenfundar) y equipo montado al punto medio.
  if (me.gun !== shownGun) {
    if (shownGun < 0) {
      shownGun = swapTo = me.gun;
      swapT = 1;
      worn = me.kit;
      drawGun.kit(worn);
      equip(drawGun.gun, shownGun);
      armory.refresh();
      $('laser').hidden = !(ctl.hasLaser = !!(worn & (LASER | LIGHT)));
      torch.ready(!!(worn & LIGHT));
    } else if (swapTo !== me.gun) {
      swapTo = me.gun;
      swapT = swapT < 0.5 ? swapT : 0;
      audio.weaponSwap();
    }
  }
  if (swapT < 1) {
    // El tubo pesa: tarda más en llegar al hombro.
    swapT = min(1, swapT + dt / (swapTo === 6 && swapT >= 0.5 ? 1.3 : 0.36));
    if (swapT >= 0.5 && shownGun !== swapTo) {
      shownGun = swapTo;
      // La primera vez con el lanzacohetes, cómo se usa.
      if (shownGun === 6 && !launcherTip) {
        launcherTip = true;
        note('LC-90  ·  APUNTÁ Y DISPARÁ  ·  AL COSTADO O ATRÁS DEL BLINDADO');
      }
      worn = me.kit;
      drawGun.kit(worn);
      equip(drawGun.gun, shownGun);
      armory.refresh();
      $('laser').hidden = !(ctl.hasLaser = !!(worn & (LASER | LIGHT)));
      torch.ready(!!(worn & LIGHT));
    }
  } else if (me.kit !== worn) {
    if (worn >= 0 && drawGun.gun.userData.slot === me.gun) {
      note('ACCESORIOS MONTADOS');
      audio.attach(true);
    }
    worn = me.kit;
    drawGun.kit(worn);
    equip(drawGun.gun, shownGun);
    armory.refresh();
    $('laser').hidden = !(ctl.hasLaser = !!(worn & (LASER | LIGHT)));
      torch.ready(!!(worn & LIGHT));
  }
  const scoped = !!(worn & SCOPE);
  // Con la mira 2× subir el arma tarda un poco más; durante el cambio se suelta el apuntado.
  // Vendándose tiene las manos en la venda: el arma baja aunque se siga apretando apuntar. En el celular
  // el botón se suelta; en la PC vuelve a apuntar solo si al terminar todavía lo tiene apretado.
  const tied = me.wrap > 0 && me.hp > 0;
  if (tied && touch && ctl.ads) {
    ctl.ads = false;
    $('ads').classList.remove('active');
  }
  // Arrastrándose el arma baja; al quedarse quieto vuelve a la cara si se sigue pidiendo apuntar.
  const crawling = me.prone && me.moving && !car && me.hp > 0;
  propped(ownProp, me, t, dt);
  // Al agacharse o pararse el arma acompaña: baja, se ladea y se acomoda.
  const duckNow = poseOf(me) - (ownProp.last ?? poseOf(me));
  ownProp.last = poseOf(me);
  ownProp.duck = mix(ownProp.duck || 0, dt > 0 && !car && ownProp.prop < 0.2 ? max(-1, min(1, (duckNow / dt) * 0.42)) : 0, 1 - Math.exp(-dt * 11));
  zoom = mix(zoom, +(ctl.ads && !tied && !crawling && !(ownProp.prop > 0.25) && !ctl.nade && ((mg && me.hp > 0) || (shoot && shownGun !== 5 && !me.reload && swapT >= 0.85))), 1 - Math.exp(-dt * (scoped ? 10.5 : 16) * (1 - 0.65 * daze)));
  // En un servidor de solo primera persona, el tanque se maneja siempre por el visor.
  if (norma?.vista === 1 && armored && me.seat === 0) ctl.gunner = true;
  const optic=armored && me.seat===0 && ctl.gunner;
  // Volcado se ve desde afuera: patas para arriba, adentro no se entiende nada.
  const jeepThird = car && car.kind !== 1 && !mg && (onBack || overturned(carState[car.id] || car));
  // Visor del cañón: el aumento pasa de uno a otro sin saltar.
  sightX = optic ? mix(sightX, SIGHTS[ctl.sight], 1 - Math.exp(-dt * 13)) : SIGHTS[ctl.sight];
  $('sight').hidden = !optic;
  if (optic) $('sight').textContent = '×' + SIGHTS[ctl.sight];
  const vt = $('viewTank');
  vt.hidden = !car || (armored && me.seat !== 0) || mg || !!(norma?.vista && !(norma.vista === 3 && armored));
  // Cambiar de asiento: a uno libre o al de un bot.
  $('swap').hidden = !car || me.hp <= 0;
  ctl.onHorn = honk;
  $('horn').hidden = !car || me.seat !== 0 || me.hp <= 0;
  $('touch').classList.toggle('mg', mg);
  vt.textContent = armored ? 'VISOR' : (jeepThird ? '1ª P' : '3ª P');
  $('cycleGun').hidden=!!car;
  $('viewFoot').hidden = !!car || me.hp <= 0 || !!norma?.vista;
  if ($('viewFoot').dataset.on !== '' + onBack) ($('viewFoot').dataset.on = '' + onBack), ($('viewFoot').textContent = onBack ? '1ª P' : '3ª P');
  $('launcher').hidden = !!car || !llevaTubo();
  $('launcher').classList.toggle('on', me.gun === 6);
  ctl.zoomSens = optic ? .32 : mg ? .55 : scoped ? ((me.kit & 8) ? .29 : .55) : 1;
  // Sonido del arma que sube a la cara al empezar a apuntar.
  if (ctl.ads && shoot && !tied && !crawling && !me.reload && !aimWas) audio.aim();
  aimWas = ctl.ads && shoot && !tied && !crawling && !me.reload;
  // Caído: la cámara queda baja y apenas ladeada; muerto del todo, al piso.
  fall = mix(fall, me.hp > 0 ? 0 : me.down && me.respawn > 0.3 ? 0.14 : 1, 1 - Math.exp(-dt * 5));
  dazed(dt);
  ctl.downed = me.hp <= 0 && !!me.down;
  ctl.choosing = istmo && me.hp <= 0;
  // Pasos propios: misma cadencia que la animación de los soldados. La cámara baja en cada
  // pisada y el sonido sale justo en ese momento.
  // El ritmo sale de la velocidad real (lo que se movió en este cuadro), no de la máxima:
  // con el stick del celu apenas inclinado se camina lento y los pasos van lentos y bajos.
  const pace = run ? RUN : me.prone?.92:me.crouch ? 2.15 : me.ads ? 2.4 : 4.4;
  if (stepX !== null && dt > 0) {
    const d = Math.hypot(me.x - stepX, me.z - stepZ);
    stepSpd = d < 3 ? mix(stepSpd, d / dt, 1 - Math.exp(-dt * 8)) : 0;
  }
  stepX = me.x;
  stepZ = me.z;
  const gait = min(1.15, stepSpd / pace);
  if (moving && gait > 0.06) {
    const before = stride;
    stride += dt * 2 * (0.95 * (0.35 + 0.65 * min(1, gait)) + 0.17 * pace * gait);
    if (Math.floor(stride) > Math.floor(before))
      me.prone ? audio.crawl(null) : audio.footstep(null, surfaceAt(me.x, me.y, me.z), run ? 2 : me.crouch ? 0 : 1, 0.5 + 0.5 * gait);
  } else stride = Math.round(stride);
  const amp = mix(me.crouch ? 0.018 : 0.03, 0.052, dash) * (1 - zoom);
  bob = mix(bob, moving ? 1 : 0, 1 - Math.exp(-dt * 8));
  // Entrar o salir del pique se mezcla, igual que el arma: si no, el bamboleo y el campo de
  // visión cambiaban de golpe en un cuadro.
  dash = mix(dash, +run, 1 - Math.exp(-dt * 9));
  const walk = (Math.abs(sin(PI * stride)) - 0.5) * amp * 2 * bob,
    sway = sin(PI * stride) * amp * bob;
  // Envión al frenar: la cabeza se va un poco adelante y abajo y se asienta con un resorte.
  const push = !car && me.ground ? braking(me) : { f: 0, s: 0 };
  for (let i = 0, h = min(0.05, dt) / 2; i < 2; i++) {
    lungeV += (130 * (push.f - lunge) - 14 * lungeV) * h;
    lunge += lungeV * h;
    lurchV += (130 * (push.s - lurch) - 14 * lurchV) * h;
    lurch += lurchV * h;
  }
  // Apuntando, la mira nunca está clavada: respira quieto y se mece con cada paso al caminar. Mueve la
  // puntería de verdad (la bala va adonde marca), menos agachado, cuerpo a tierra o con empuñadura.
  {
    const hold = zoom > 0.02 && !car && me.hp > 0 && me.ground,
      calm = (me.prone ? 0.25 : me.crouch ? 0.6 : 1) * (me.kit & GRIP ? 0.75 : 1) * (drawGun.braced && me.kit & BIPOD ? 0.3 : 1) * (scoped ? 0.7 : 1),
      foot = hold ? zoom * calm * min(1.2, gait) * bob : 0,
      rest = hold ? zoom * calm * 0.0011 * (1 + 0.8 * foot) : 0,
      wx = 0.0052 * foot * sin(PI * stride) + rest * sin(t * 1.15),
      wy = 0.0036 * foot * (Math.abs(sin(PI * stride)) - 0.6) + rest * 0.8 * sin(t * 1.9 + 1);
    // Cansado, el pecho sube y baja y la mira con él: se nota poco al principio y mucho sin aire. En el celular, menos.
    puffed += dt * (2.1 + 3.1 * (me.tired || 0));
    const gasp = (hold ? zoom * calm * (touch ? 0.6 : 1) : 0) * GASP * (me.tired || 0) ** 1.7,
      px = gasp * 0.42 * sin(puffed * 0.5 + 0.7),
      py = gasp * (sin(puffed) + 0.22 * sin(puffed * 2 + 0.4));
    // Aturdido, el arma se le va: círculos lentos con un temblor encima, más si quiere apuntar.
    const drunk = !car && me.hp > 0 && !(me.ko > 0) ? daze * (0.55 + 0.45 * zoom) : 0,
      dx = drunk * (0.024 * sin(t * 1.9) + 0.011 * sin(t * 4.7 + 2) + 0.0022 * sin(t * 23)),
      dy = drunk * (0.017 * sin(t * 2.6 + 1) + 0.008 * sin(t * 5.9) + 0.0022 * sin(t * 27 + 1));
    ctl.yaw += wx + px + dx - aimWave[0];
    ctl.pitch += wy + py + dy - aimWave[1];
    aimWave = [wx + px + dx, wy + py + dy];
  }
  drawGun.surge = push.f;
  drawGun.sway = push.s;
  const carObj = car ? vehicles[car.id] : null;
  if (armored && carObj) {
    const want = tankCam(car, carObj, V());
    if (viewWas !== 'tank') actual.copy(want), (camReach = null);
    actual.lerp(want, 1 - Math.exp(-dt * 14));
    guardCam(tankPivot, cam.position.copy(actual), dt, car.id);
  } else if (car && carObj) {
    const qd = isQuad(car);
    if (jeepThird) {
      const pivot = V(0, qd ? 1.2 : 1.55, 0).applyQuaternion(carObj.quaternion).lerp(V(0, qd ? 1.2 : 1.55, 0), 0.7).add(carObj.position),
        back = V(-sin(ctl.yaw) * cos(ctl.pitch), sin(ctl.pitch), -cos(ctl.yaw) * cos(ctl.pitch));
      const want = pivot.clone().addScaledVector(back, qd ? -4.6 : -6.4).add(V(0, qd ? 0.9 : 1.15, 0));
      want.y = max(want.y, height(want.x, want.z) + 0.8);
      // Viene de otra vista: de ahí para acá la lleva el deslizamiento de más abajo.
      if (viewWas !== 'car3') actual.copy(want), (camReach = null);
      actual.lerp(want, 1 - Math.exp(-dt * 12));
      guardCam(pivot, cam.position.copy(actual), dt, car.id);
    } else seatEyes(car, carObj, me.seat, cam.position);
    // El acompañante no puede girar el arma a través de la carrocería ni del chofer.
    if (me.seat && !mg) ctl.yaw = clampSeat(carState[car.id] || car, me.seat, ctl.yaw);
    if (me.seat === 0) {
      // La mirada acompaña el giro que se ve en pantalla, no el paso de simulación.
      const seen = carState[car.id]?.yaw ?? car.yaw;
      ctl.yaw += Math.atan2(sin(seen - lastVAngle), cos(seen - lastVAngle));
      lastVAngle = seen;
    }
  } else {
    const ragdollK = me.ragdoll > 0 ? Math.min(1, (me.ragdoll / Math.max(0.01, me.ragdollMax || 1)) * 2.2) : 0;
    const lying = ownDown(t, dt);
    if (/car3|tank/.test(viewWas) && !lying) actual.set(me.x, me.y + eyeHeight(me), me.z);
    actual.lerp(lying ?? (boardEye || me.trip > 0 ? boardAt : V(me.x, me.y + eyeHeight(me), me.z)), 1 - Math.exp(-dt * (lying ? 9 : 23)));
    cam.position.copy(actual);
    if (boardEye) cam.position.x += boardEye[0], cam.position.y += boardEye[1], cam.position.z += boardEye[2];
    // Contra una pared, los ojos no quedan del otro lado.
    if (lying) guardCam(V(me.x, me.y + 0.45, me.z), cam.position, dt);
    cam.position.y += walk - 0.2 * koTilt - (lying ? 0 : 1.25 * fall) - 0.16 * ragdollK - 0.05 * lunge * (1 - zoom * 0.6);
    cam.position.addScaledVector(V(cos(ctl.yaw), 0, -sin(ctl.yaw)), sway * 0.6);
    cam.position.addScaledVector(V(-sin(ctl.yaw), 0, -cos(ctl.yaw)), 0.07 * lunge);

  }
  // Cámara al hombro a pie. Al apuntar vuelve a los ojos, para usar la mira de verdad.
  const wantBack = onBack && !car && !ctl.larga && me.hp > 0 && !(koLeft > 0) && !(me.ragdoll > 0) ? 1 - T.MathUtils.smoothstep(zoom, 0.05, 0.7) : 0;
  backK = Math.abs(backK - wantBack) < 0.004 ? wantBack : mix(backK, wantBack, 1 - Math.exp(-dt * 11));
  // Al bajar de un vehículo visto de afuera no pasa por los ojos: sigue afuera.
  if (wantBack && /car3|tank/.test(viewWas)) (backK = wantBack), (camReach = null);
  if (backK > 0.01 && !car) {
    const eye = cam.position.clone(),
      p = ctl.pitch + raise,
      low = me.prone ? 0.5 : 1,
      fwd = V(-sin(ctl.yaw) * cos(p), sin(p), -cos(ctl.yaw) * cos(p)),
      want = eye.clone().addScaledVector(fwd, -2.15 * backK).addScaledVector(V(cos(ctl.yaw), 0, -sin(ctl.yaw)), 0.52 * backK);
    want.y += (me.prone ? 0.42 : 0.16) * backK;
    want.y = max(want.y, height(want.x, want.z) + 0.3 * low);
    guardCam(eye, cam.position.copy(want), dt, trip ? me.vehicle : undefined);
    // Sin lugar detrás (contra una pared, tirado junto a un vehículo) la cámara quedaría adentro de la mochila:
    // hasta que haya espacio se ve por los ojos.
    const room = cam.position.distanceTo(eye),
      need = me.prone ? 1.55 : 0.8;
    // Al trepar, la cámara ya viaja hacia el asiento. No alternar entre
    // ojos y hombro por pequeñas variaciones del espacio detrás del cuerpo.
    tight = room < need + (tight ? (trip ? 0.65 : 0.3) : 0) && backK > 0.9;
    if (tight) cam.position.copy(eye);
    // Con margen entre ocultarlo y volver a mostrarlo, para que no aparezca y desaparezca en el límite.
    const least = (me.prone ? 1.1 : 0.55) + (bodyShut ? 0.3 : 0);
    if (!trip) {
      bodyShut = tight || room <= least;
      if (backBody) backBody.root.visible &&= !bodyShut;
    }
  }
  // Mezclar una vez calculado el hombro, también en tercera persona.
  const boardingVehicle = trip && state.vehicles[me.vehicle];
  if (boardingVehicle && seatK > 0) {
    const v = boardingVehicle, obj = vehicles[v.id];
    if (onBack && v.kind !== 1 && me.seat !== gunSeat(v)) {
      const quad = isQuad(v), h = quad ? 1.2 : 1.55;
      const pivot = V(0, h, 0).applyQuaternion(obj.quaternion).lerp(V(0, h, 0), 0.7).add(obj.position);
      seatView.set(sin(ctl.yaw) * cos(ctl.pitch), -sin(ctl.pitch), cos(ctl.yaw) * cos(ctl.pitch))
        .multiplyScalar(quad ? 4.6 : 6.4).add(pivot);
      seatView.y = max(seatView.y + (quad ? 0.9 : 1.15), height(seatView.x, seatView.z) + 0.8);
      camReach = null;
      guardCam(pivot, seatView, dt, v.id);
    } else {
      seatEyes(v, obj, me.seat, seatView);
      if (v.kind === 1 && me.seat !== gunSeat(v)) {
        camReach = null;
        guardCam(tankPivot, seatView, dt, v.id);
      }
    }
    cam.position.lerp(seatView, seatK);
  }
  // De una vista de afuera a otra (subir, bajar, cambiar de asiento) la cámara viaja; nunca salta.
  const view = armored && carObj ? 'tank' : jeepThird && carObj ? 'car3' : !car && backK > 0.5 && !tight ? (trip ? 'trip' : 'foot') : 'eyes';
  if (view !== viewWas) {
    // Contra una pared, de atrás a los ojos y al revés, también se desliza, pero más rápido.
    const near = !car && backK > 0.9 && camWas.distanceTo(cam.position) < 2.6;
    if ((near || (view !== 'eyes' && viewWas !== 'eyes')) && camWas.distanceTo(cam.position) < 14) glide.copy(camWas).sub(cam.position), (glideT = 0);
    else glideT = 1;
    glideTime = near && (view === 'eyes' || viewWas === 'eyes') ? 0.16 : 0.2 + 0.05 * glide.length();
    viewWas = view;
  }
  if (glideT < 1) {
    cam.position.addScaledVector(glide, 1 - T.MathUtils.smoothstep(glideT, 0, 1));
    glideT += dt / glideTime;
    cam.position.y = max(cam.position.y, height(cam.position.x, cam.position.z) + 0.35);
  }
  // La transición entre dos vistas seguras también debe librar la torreta.
  if (boardingVehicle?.kind === 1 && me.seat !== gunSeat(boardingVehicle) && (onBack || seatK > 0)) {
    const obj = vehicles[boardingVehicle.id];
    const local = cam.position.clone().sub(obj.position).applyQuaternion(obj.quaternion.clone().invert());
    const roof = boardingClearance(local.x, local.z, !!boardingVehicle.light);
    if (local.y < roof) {
      local.y = roof;
      cam.position.copy(local.applyQuaternion(obj.quaternion).add(obj.position));
    }
  }
  if (trip && backBody?.root.visible) {
    // Usar la cámara final, después de la transición y la corrección de la torreta.
    const local = bodyTo.copy(cam.position).sub(backBody.root.position).applyQuaternion(backBody.root.quaternion.clone().invert());
    local.y -= T.MathUtils.clamp(local.y, 0.45, 1.7);
    bodyShut = local.length() < (bodyShut ? 0.72 : 0.42);
    backBody.root.visible = !bodyShut;
  }
  camWas.copy(cam.position);
  if ((!(armored || jeepThird) || !carObj) && !downFor && !(backK > 0.01)) camReach = null;
  // En tercera persona: el soldado propio entero y sin las manos de primera persona.
  handsShown(!jeepThird && !trip);
  bankNow = mix(bankNow, boardEye ? 0.45 * boardEye[3] : 0, 1 - Math.exp(-dt * 11));
  // De la vista a pie a la del vehículo (y al revés) la inclinación también viaja, igual que la cámara.
  {
    const to = armored || jeepThird ? -0.11 : 0;
    dip = !onBack || Math.abs(dip - to) < 0.0005 ? to : mix(dip, to, 1 - Math.exp(-dt * 6));
  }
  // Interior con instrumentos: el del vehículo propio o, a pie, el del más cercano; así ya está armado al
  // acercarse y no aparece de golpe al sentarse.
  const cab = cabNear();
  if (cab) {
    const d = carState[cab.id] || cab,
      obj = vehicles[cab.id],
      mine = car?.id === cab.id,
      wheel = mine && me.seat === 0 && me.hp > 0;
    showCabin(obj, isQuad(cab) ? 'quad' : isTruck(cab) || isCargo(cab) ? 'truck' : 'jeep', {
      off: cab.seats[0] === null || (me.trip > 0 && cab.seats[0] === id),
      speed: d.speed || 0,
      steer: d.steer || 0,
      throttle: wheel ? history.at(-1)?.f || 0 : 0,
      hand: wheel ? !!history.at(-1)?.hand : !!d.hand,
      life: max(0, min(1, state.vehicles[cab.id].hp / kindOf(cab).hp)),
      hands: wheel && !jeepThird,
      x: d.x,
      z: d.z,
      yaw: d.yaw,
      pitch: obj.rotation.x,
      roll: obj.rotation.z,
    }, dt, cloth());
  } else hideCabin();
  // Vendarse manejando: la mano derecha suelta el volante (o el manubrio) y la izquierda sigue.
  const tying = me.hp > 0 && me.wrap > 0 ? progress('w' + id, wrapTime(me.role || 0, me.wrapMate), serverNow()) : 0,
    helms = car && me.seat === 0 && !armored && !jeepThird ? (isQuad(car) ? barArms : wheelArms) : null;
  rideWrap(helms?.(), (f) => helms?.(f), tying, dt, t);
  ownRider(t, dt, !!carObj && (!!jeepThird || (settings.ownBody && !armored && !mg && !trip && car.kind !== 1)), !jeepThird);
  const ragdollK = me.ragdoll > 0 ? Math.min(1, (me.ragdoll / Math.max(0.01, me.ragdollMax || 1)) * 2.2) : 0;
  const ragdollSpin = me.ragdoll > 0 ? Math.sin(me.ragdoll * 7.5) * ragdollK : 0;
  cam.rotation.set(
    ctl.pitch + drawGun.wrapping.nod.x + raise + (mg ? 0 : carObj && !armored && !jeepThird ? carObj.rotation.x : armored || jeepThird || (onBack && !leanIn(0)) ? dip : leanIn(0)) - fall * 0.18 - ragdollK * 0.35 - 0.035 * lunge * (1 - zoom * 0.7),
    ctl.yaw,
    (mg ? carObj.rotation.z * 0.35 : carObj && !armored && !jeepThird ? carObj.rotation.z : armored || jeepThird ? 0 : sway * 0.35 - 0.025 * lurch + leanIn(1)) + fall * 1.12 + koTilt * 0.95 + ragdollSpin * 0.65 + recoil.roll + bankNow + drawGun.wrapping.nod.z +
      // Recién reanimado: la vista se bambolea mientras dura el aturdimiento.
      (me.stun > 0 && me.hp > 0 ? Math.sin(performance.now() / 260) * 0.05 * min(1, me.stun / MEDIC.stun) : 0),
    'YXZ',
  );
  // Despedido por una explosión: la cámara sale de los ojos y sigue al cuerpo desde atrás y arriba.
  const body = selfBody?.parent && me.hp <= 0 ? ragdollOf(selfBody) : null;
  if (body && deathCam.ready) {
    const pelvis = body.p[0],
      k = 1 - Math.exp(-dt * 3.2);
    const want = V(pelvis.x, pelvis.y, pelvis.z).addScaledVector(deathCam.back, 3.6);
    want.y = max(pelvis.y + 1.9, height(want.x, want.z) + 0.6);
    deathCam.pos.lerp(want, k);
    deathCam.look.lerp(pelvis, 1 - Math.exp(-dt * 7));
    cam.position.copy(deathCam.pos);
    cam.lookAt(deathCam.look);
  }
  // Las matas se sacuden donde alguien se mueve, y se ve de lejos; quieto adentro no se nota.
  walkers.length = 0;
  for (const q of state.players) if (q.hp > 0 && !(q.vehicle >= 0)) walkers.push(q.id === id ? { id, x: actual.x, z: actual.z, moving: q.moving, sprint: q.sprint, crouch: q.crouch, prone: q.prone } : q);
  rustleUpdate(dt, cam.position, walkers);
  // Entre las matas: las hojas rozan la ropa y alguna se suelta. Quieto no hace ruido.
  for (const q of state.players) {
    if (q.hp <= 0 || q.vehicle >= 0 || !q.moving || dist(q, me) > 24) continue;
    const own = q.id === id,
      w = own ? me : q;
    if (t < (brushAt[q.id] || 0)) continue;
    const b = bushAt(w.x, w.z, 0.15);
    brushAt[q.id] = t + (b ? (q.sprint ? 0.32 : q.crouch || q.prone ? 0.85 : 0.52) : 0.12);
    if (!b) continue;
    audio.crawl(own ? null : { x: w.x, y: w.y + 0.8, z: w.z });
    fx.leaves({ x: w.x, y: w.y + min(1.1, b.h * 0.7), z: w.z }, { x: (w.vx || 0) * 0.2, z: (w.vz || 0) * 0.2 }, q.sprint ? 4 : 2);
  }
  // Con la cámara al hombro la mira se corre al punto donde va a pegar la bala, que sale de los ojos.
  {
    const cross = $('aim');
    if (fromBack()) {
      const p = ctl.pitch + raise;
      raycastLaser(ownEye.set(me.x, me.y + eyeHeight(me), me.z), ownDir.set(-sin(ctl.yaw) * cos(p), sin(p), -cos(ctl.yaw) * cos(p)), me.id, -1, aimAt);
      cam.updateMatrixWorld();
      aimAt.project(cam);
      cross.style.translate = ((aimAt.x * pantalla.w) / 2).toFixed(1) + 'px ' + ((-aimAt.y * pantalla.h) / 2).toFixed(1) + 'px';
    } else if (cross.style.translate) cross.style.translate = '';
  }
  // Marca donde apunta de verdad el cañón (la torreta llega con retraso).
  const mark = $('barrel');
  $('game').classList.toggle('gunner',!!optic);
  $('game').classList.toggle('bleeding', me.hp <= 0 && !!me.down && me.respawn > 0.3 && state.phase === 'playing');
  if(optic){
    const d=carState[car.id]||car;
    cam.rotation.set(d.tp||0,d.yaw+(d.ty||0),0,'YXZ');
    cam.position.set(d.x,d.y+CANNON.pivot,d.z);
    cam.fov=sightFov(sightX);cam.updateProjectionMatrix();
  }
  // El propio tanque no se dibuja desde el visor (los que esta partida no usa siguen ocultos).
  if(optic)vehicles[car.id].visible=false;
  $('rangeTank').hidden=!optic;
  let reach = 0;
  mark.hidden = !armored || me.seat !== 0;
  if (mg && me.hp > 0) {
    // Calor de la pesada, debajo de la mira.
    const heat = max(0, coaxHeat.heat - (HMG.cool * (performance.now() - coaxHeat.at)) / 1000),
      bar = $('coaxHeat');
    bar.hidden = heat < 0.03 && !coaxHeat.hot;
    bar.style.left = '50%';
    bar.style.top = '54%';
    bar.style.setProperty('--heat', heat.toFixed(3));
    bar.classList.toggle('hot', coaxHeat.hot);
    bar.classList.toggle('warm', !coaxHeat.hot && heat > 0.7);
  } else if (mark.hidden) $('coaxHeat').hidden = true;
  if (!mark.hidden) {
    const d = carState[car.id] || car,
      yaw = d.yaw + (d.ty || 0),
      tp = d.tp || 0,
      obj = vehicles[car.id];
    const tip=V(d.x,d.y+CANNON.pivot,d.z);
    const ray=V(-sin(yaw)*cos(tp),sin(tp),-cos(yaw)*cos(tp));
    tip.addScaledVector(ray,CANNON.barrel);
    const drop=9.81/(2*CANNON.speed**2);
    let distance=obstacleDistance(tip.x,tip.y,tip.z,ray.x,ray.y,ray.z,700,drop);
    for(const v of state.vehicles)if(v.id!==car.id)
      distance=min(distance,vehicleHit(v,tip.x,tip.y,tip.z,ray.x,ray.y,ray.z,drop).t);
    tip.addScaledVector(ray,distance);
    tip.y-=drop*distance*distance;
    reach = distance + CANNON.barrel;
    $('rangeTank').textContent=Math.round(distance)+' m'+(optic?'  ·  ×'+SIGHTS[ctl.sight]:'');
    cam.updateMatrixWorld();
    tip.project(cam);
    mark.style.left = ((tip.x + 1) / 2) * 100 + '%';
    mark.style.top = ((1 - tip.y) / 2) * 100 + '%';
    mark.classList.toggle('ready', !(d.cool > 0.05));
    // Barra de calor de la coaxial debajo de la marca: se llena al tirar y se pone roja y
    // titila al recalentarse. Entre avisos del servidor se enfría al mismo ritmo que allá.
    const heat = max(0, coaxHeat.heat - (COAX.cool * (performance.now() - coaxHeat.at)) / 1000),
      bar = $('coaxHeat');
    bar.hidden = heat < 0.03 && !coaxHeat.hot;
    bar.style.left = mark.style.left;
    bar.style.top = mark.style.top;
    bar.style.setProperty('--heat', heat.toFixed(3));
    bar.classList.toggle('hot', coaxHeat.hot);
    bar.classList.toggle('warm', !coaxHeat.hot && heat > 0.7);
    mark.style.setProperty('--load', 1 - Math.min(1, (d.cool || 0) / shellsOf(car).reload));
  }
  // Pantalla del tanque: casco, torreta, munición y tripulación.
  tankScreen(
    car?.kind === 1 && me.hp > 0 && state.phase !== 'ended'
      ? { v: state.vehicles[car.id], d: carState[car.id] || car, me, state, mg, optic, reach, sight: SIGHTS[ctl.sight], look: ctl.yaw, pitch: carObj?.rotation.x || 0, roll: carObj?.rotation.z || 0, hand: me.seat === 0 ? handHeld() : !!car.hand, fov: settings.fov }
      : null,
    dt,
  );
  const adsFov = settings.fov;
  // Con la mira 2× la vista de alrededor acerca poco: el aumento está dentro de la lente.
  cam.fov = optic?sightFov(sightX):mg?mix(settings.fov, settings.fov * 0.55, zoom):mix(settings.fov + 3 * dash, scoped ? settings.fov * 0.66 : adsFov, zoom) - recoil.zoom;
  // Prismáticos: con los ojos en el vidrio todo está diez veces más cerca, y el pulso se nota diez veces más.
  const porLentes = largaU > MIRANDO && !car;
  if (porLentes) {
    cam.fov = sightFov(AUMENTO);
    const pulso = 0.0011 * (me.prone ? 0.16 : me.crouch ? 0.5 : 1) * (1 + 2.2 * min(1.2, gait) * bob + 1.6 * (me.tired || 0));
    cam.rotateY(pulso * (sin(t * 1.3) + 0.45 * sin(t * 3.1 + 1)));
    cam.rotateX(pulso * (sin(t * 1.9 + 2) + 0.4 * sin(t * 4.3)));
    if (t > largaAt) {
      largaAt = t + 0.16;
      const d = cam.getWorldDirection(V());
      visor10.datos(raycastLaser(cam.position, d, id, -1, V(), 900).distanceTo(cam.position), ctl.yaw);
    }
  }
  visor10.ver(car ? 0 : largaU);
  $('game').classList.toggle('largavista', porLentes);
  cam.updateProjectionMatrix();
  wearBody(dt);
  treadGrass();
  talk.update(dt, state, me, cam.position);
  world.update(
    t,
    dt,
    cam,
    state.points,
  );
  obrador?.update(state, me, cam, t, dt, fx, vehicles);
  if (istmo && state.port) {
    world.sail(state.seaTime, t, dt, cam.position);
    state.points.forEach((pt, i) => {
      const n = pt.supply > 260 ? 3 : pt.supply > 120 ? 2 : pt.supply > 0 ? 1 : 0;
      if (piles[i] === n) return;
      piles[i] = n;
      depots[i].pile.forEach((it, k) => it.solids.forEach((s) => (s.fallen = k >= n)));
      world.pile(i, n);
    });
  }
  // Granadas en el aire, interpoladas como los soldados, girando.
  const live = new Set();
  for (const g of state.grenades || []) {
    const ip = sample('g', g.id, renderTime()) || g;
    let mesh = grenadeMeshes.get(g.id);
    if (!mesh) {
      mesh = grenadeModel.clone();
      grenadeMeshes.set(g.id, mesh);
      scene.add(mesh);
    }
    const before = mesh.position.clone();
    mesh.position.set(ip.x, ip.y, ip.z);
    const moved = before.distanceTo(mesh.position);
    if (moved < 2) mesh.rotation.x -= moved * 12;
    mesh.rotation.y += dt * moved * 30;
    live.add(g.id);
  }
  for (const [k, mesh] of grenadeMeshes) {
    if (live.has(k)) continue;
    scene.remove(mesh);
    grenadeMeshes.delete(k);
  }
  // Sacudida por explosiones cercanas.
  if (shake > 0.002) {
    cam.rotation.x += (Math.random() - 0.5) * 0.06 * shake;
    cam.rotation.z += (Math.random() - 0.5) * 0.05 * shake;
    cam.position.y += (Math.random() - 0.5) * 0.08 * shake;
    shake *= Math.exp(-dt * 5);
  }
  // El tiro propio cimbra la vista un instante, según lo que patea el arma.
  if (recoil.temblor > 0.02 && !fromBack()) {
    const k = recoil.temblor;
    cam.rotation.x += (Math.random() - 0.35) * 0.0052 * k;
    cam.rotation.y += (Math.random() - 0.5) * 0.0036 * k;
    cam.rotation.z += (Math.random() - 0.5) * 0.007 * k;
  }
  slamCamera(performance.now() * 0.001);
  // Lanzamiento propio: sonido del seguro y contador en el botón.
  if (me.throwing > wasThrowing + 0.05) audio.hurl(ctl.soft);
  // Preparada: trayectoria y punto de caída con los mismos rebotes que calcula el servidor.
  const armed = ctl.nade && me.hp > 0 && me.vehicle < 0;
  if (ctl.nade && !armed) cancelNade();
  arc.show(armed && performance.now() - ctl.nade > 140 ? preview(launch(cam.position, ctl.yaw, ctl.pitch, ctl.soft, me), arcPath) : null, cam, t);
  drawGun.nade = armed ? 1 : 0;
  drawGun.soft = ctl.soft;
  // Vendaje propio: avance, sonido y gotas en el piso.
  drawGun.wrap = me.hp > 0 && me.wrap > 0 ? progress('w' + id, wrapTime(me.role || 0, me.wrapMate), serverNow()) : 0;
  if (drawGun.wrap) drawGun.wrapMate = !!me.wrapMate;
  if (me.hp <= 0) drawGun.wrapping.worn = false;
  wrapSound(id, fromBack() ? (me.wrap > 0 ? progress('w' + id, wrapTime(me.role || 0, me.wrapMate), serverNow()) : 0) : drawGun.wrap, null);
  seep(me, me, dt);
  wasThrowing = me.throwing || 0;
  $('tossCount').textContent = me.grenades ?? 0;
  $('toss').classList.toggle('empty', !me.grenades);
  // Láser propio: sale de la lente y sigue la orientación real del arma en primera persona
  // (al correr, recargar, cambiar de arma o lanzar granadas).
  const beam = shoot && !!(worn & (LASER | LIGHT)) && ctl.beam && (swapT < 0.5 || shownGun === me.gun);
  laserOn(drawGun.gun, beam);
  // Visto desde afuera (a pie o en un vehículo), la luz y el láser salen del arma del cuerpo, no de la cámara.
  const worldGun = (backK > 0.02 && backBody?.root.visible && !car ? backBody.root : seenBody())?.userData.gun;
  if (worldGun && car) laserOn(worldGun, beam && me.seat !== 0);
  if (worn & LIGHT) {
    const lit = beam && (worldGun ? !(car && me.seat === 0) : drawGun.lamp.z < -0.05);
    if (lit) {
      if (worldGun) aimFrom(worldGun, 'lampEye');
      else {
        fpToWorld(drawGun.lamp, ownEye);
        ownDir.copy(drawGun.laserDir).applyQuaternion(cam.quaternion).normalize();
      }
    }
    if (lit) raycastLaser(ownEye, ownDir, me.id, me.vehicle, ownHit);
    torch.own(lit, ownEye, ownDir, dt, lit ? ownEye.distanceTo(ownHit) : 30);
  }
  torch.sweep();
  // A pie y de atrás, el láser ya lo dibujó beamOf junto con los de los demás.
  if (beam && !fromBack() && worn & LASER && (worldGun ? !(car && me.seat === 0) : drawGun.laser.z < -0.05)) {
    if (worldGun) aimFrom(worldGun, 'laserEye');
    else {
      fpToWorld(drawGun.laser, ownEye);
      ownDir.copy(drawGun.laserDir).applyQuaternion(cam.quaternion).normalize();
    }
    raycastLaser(ownEye, ownDir, me.id, me.vehicle, ownHit);
    lasers.set('own', ownEye, ownHit, 1, cam, !worldGun, (worn & (GREEN | LIGHT)) === GREEN);
  }
  lasers.sweep();
  humear(dt);
  fx.update(dt, cam);
  wrecks.update(dt);
  rockets.update(dt, cam);
  if (!armory.isOpen) renderer.clear();
  // Arrastrando: las manos van al chaleco del herido más cercano que llevo.
  ownTeam(me.team);
  const load0 = me.drag && me.hp > 0 ? state.players.filter((q) => q.hauled && q.team === me.team).sort((a, b) => dist(a, me) - dist(b, me))[0] : null;
  const ridden = trip && me.vehicle >= 0 ? carState[me.vehicle] || state.vehicles[me.vehicle] : null;
  // Los brazos van entre paso y paso, igual que la vista; con la cámara ya afuera del blindado no se dibujan.
  const outside = seatK > 0.1 && ridden?.kind === 1 && me.seat !== gunSeat(ridden),
    now_ = ridden && { ...me, trip: max(0, me.trip - min(lag, DT)) };
  boardArms(scene, cam, ridden && viewWas === 'eyes' && !outside ? grabOf(now_, ridden, boarding(now_, ridden)) : building && !fromBack() ? obrador.manosPropias(cam, t) : misManos(), t);
  obrador?.terminar();
  obrador?.empezar();
  haulArms(scene, cam, load0 ? others.get(load0.id)?.root.position ?? load0 : null, dt, t, moving);
  drawScene();
  // Mira 2×: una segunda cámara con el doble de aumento que el punto rojo se dibuja en una
  // textura que se ve solo dentro del ocular. Las sombras ya están calculadas en este cuadro.
  world.lupa(scopeView > 0 ? 60 / scopeCam.fov : porLentes ? 4 : 1);
  scopeView = !armory.isOpen && scoped && shoot ? T.MathUtils.smoothstep(zoom, 0.45, 0.92) : 0;
  drawGun.scope.on = scopeView;
  if (scopeView > 0) {
    scopeCam.position.copy(cam.position);
    scopeCam.quaternion.copy(cam.quaternion);
    // El ancho de la lente se mide con el campo visual real de la cámara en este cuadro, así
    // adentro se ve exactamente 2× (o 4×) más cerca que lo que la rodea.
    scopeCam.fov = scopeFov(360/PI*Math.atan(Math.tan(cam.fov*PI/360)*(me.kit&8?.028/.0955:.0205/.1172)/Math.tan(drawGun.fov*PI/360)),me.kit&8?4:2);
    scopeCam.updateProjectionMatrix();
    // Cuánto baja el cohete por metro, medido en la lente (marcas de distancia).
    drawGun.scope.caida = me.gun === 6 ? ROCKET.gravity / (2 * ROCKET.speed ** 2) / (2 * Math.tan((scopeCam.fov * PI) / 360)) : 0;
    scopeShot();
    drawGun.scope.map = scopeTarget.texture;
  }
  if (warming.length) warming.shift()();
  // Lanzacohetes: la punta del cohete asoma en la boca solo si está cargado.
  drawGun.gun.userData.loaded = me.ammo > 0 || (me.reload > 0 && me.reload < 0.9);
  drawGun.gun.userData.dry = me.ammo === 0;
  drawGun.braced = !!(me.prone || (me.crouch && ctl.ads && !tied));
  drawGun.reloadTime = weaponOf(me.gun, me.kit).reload;
  drawGun.duck = ownProp.duck || 0;
  drawGun.prop = car ? 0 : ownProp.prop || 0;
  drawGun.crawl = ownProp.crawl = mix(ownProp.crawl || 0, crawling ? 1 : 0, 1 - Math.exp(-dt * (crawling ? 9 : 14)));
  drawGun.codo = stride * PI;
  if (drawGun.prop > 0.01) {
    // Dónde apoya la mano, visto desde los ojos: en el piso, adelante y a la izquierda.
    const lx = -0.24,
      lz = -0.62,
      ground = cam.position.y - me.y;
    drawGun.palm.set(cos(ctl.yaw) * lx + sin(ctl.yaw) * lz, 0.055 - ground, -sin(ctl.yaw) * lx + cos(ctl.yaw) * lz).applyQuaternion(sunTurn.copy(cam.quaternion).invert());
    drawGun.palmQ.copy(sunTurn).multiply(palmTurn.setFromEuler(palmAng.set(0, ctl.yaw + 0.18, 0, 'YXZ'))).multiply(FLAT_PALM);
  }
  drawGun.stage = gunStage;
  drawGun.bare = mgTies;
  // El arma en las manos recibe la misma luz que el mundo: el sol gira con la vista y, bajo techo o detrás
  // de una pared, se apaga.
  if (t > sunAt) {
    sunAt = t + 0.14;
    const L = world.lightDir;
    sunSeen = obstacleDistance(cam.position.x, cam.position.y, cam.position.z, L.x, L.y, L.z, 60) < 59 ? 0 : 1;
  }
  sunNow = mix(sunNow, sunSeen, 1 - Math.exp(-dt * 7));
  drawGun.sunlight?.(ownDir.copy(world.lightDir).applyQuaternion(sunTurn.copy(cam.quaternion).invert()), sunNow);
  if (!armory.isOpen && (shoot || mgTies) && largaU < 0.36 && !jeepThird && !fromBack())
    drawGun(
      renderer,
      aspect,
      t,
      zoom,
      +run,
      +moving,
      flash,
      shownGun === me.gun && swapT >= 0.5 ? loading(me) : 0,
      ctl.look,
      progress('t' + id, 1.05, serverNow()),
      ctl.lift,
      stow > 0 ? (trip ? 0.5 * stow : 1 - 0.5 * stow) : largaU > 0 ? min(swapT, 1 - 1.4 * largaU) : swapT,
    );
  ctl.look = ctl.lift = 0;
  // Sonido: oyente en la cámara, motores, latidos con poca vida y ambiente.
  audio.listen(cam);
  for (const s of state.vehicles) {
    const d = carState[s.id];
    if (!d) continue;
    const mine = car?.id === s.id && me.seat === 0,
      occupied = s.seats.some((x) => x !== null);
    // El motor suena desde su lugar: adelante en el 4×4, atrás en el blindado. El acelerador
    // es el del jugador si maneja; para los demás el audio lo deduce de la velocidad.
    const qd = isQuad(s);
    const bay = s.kind === 1 ? 2.2 : qd ? -0.1 : -1.7;
    audio.vehicle(s.id, {
      kind: isTruck(s) || isCargo(s) ? 2 : qd ? 4 : lightArmor(s) ? 3 : s.kind,
      x: d.x + sin(d.yaw) * -bay,
      y: d.y + 0.2,
      z: d.z + cos(d.yaw) * -bay,
      yaw: d.yaw,
      speed: d.speed,
      steer: d.steer,
      ty: d.ty,
      on: s.hp > 0 && (occupied || Math.abs(d.speed) > 0.3),
      alive: s.hp > 0,
      throttle: mine ? history.at(-1)?.f || 0 : null,
      hand: !!d.hand,
      slip: d.slip || 0,
      seat: car?.id === s.id ? me.seat : -1,
      surface: vehicleSurface(d.x, d.y, d.z),
    });
    // Freno de mano o derrape: marcas de las ruedas traseras, polvo y goma.
    // En el aire o volcado, las ruedas no tocan nada.
    const down = upOf(d) > 0.4 && d.y - height(d.x, d.z) < 0.35;
    if (s.kind !== 1 && s.hp > 0 && down && dist(d, me) < 160) {
      const v = Math.abs(d.speed || 0),
        side = Math.abs(Math.sin(d.slip || 0)),
        power = Math.min(1, (d.hand && v > 1.5 ? 0.45 + v / 30 : 0) + (v > 3 ? side * 1.6 : 0));
      const rx = qd ? 0.5 : 0.878,
        rz = qd ? 0.64 : isCargo(s) ? 2.62 : isTruck(s) ? 1.575 : 1.4,
        sy = sin(d.yaw),
        cy = cos(d.yaw),
        dir = d.yaw + (d.slip || 0),
        sg = d.speed < 0 ? -1 : 1;
      const wheels =
        power > 0.12
          ? [-1, 1].map((k) => {
              const x = d.x + cy * rx * k + sy * rz,
                z = d.z - sy * rx * k + cy * rz;
              return { x, y: height(x, z), z };
            })
          : [];
      fx.skid(s.id, wheels.length ? wheels : [{}, {}], power > 0.12 ? power : 0, vehicleSurface(d.x, d.y, d.z), { x: -Math.sin(dir) * sg, z: -Math.cos(dir) * sg }, dt);
    }
    if (s.hp > 0 && down && Math.abs(d.speed || 0) > 3.2 && dist(d, me) < 190) {
      const back = s.kind === 1 ? 2.7 : qd ? 0.7 : isCargo(s) ? 2.8 : 1.6,
        wide = s.kind === 1 ? 1.35 : qd ? 0.5 : 0.88,
        sg = d.speed < 0 ? -1 : 1,
        sy = sin(d.yaw),
        cy = cos(d.yaw);
      fx.trail([-1, 1].map((k) => ({ x: d.x + cy * wide * k + sy * back * sg, y: d.y, z: d.z - sy * wide * k + cy * back * sg })), Math.abs(d.speed), vehicleSurface(d.x, d.y, d.z), { x: -sy * sg, z: -cy * sg }, dt, s.kind === 1 ? 1.5 : qd ? 0.7 : 1);
    }
    // Caída: venía bajando rápido y el piso lo frena.
    const fall = (fallWas[s.id] ??= { y: d.y, vy: 0 });
    if (dt > 0) {
      const vy = Math.abs(d.y - fall.y) > 5 ? 0 : (d.y - fall.y) / dt,
        slam = fall.vy < -2.6 && vy > fall.vy * 0.45 ? -fall.vy : 0;
      if (slam && dist(d, me) < 150) {
        const power = min(1, (slam - 1.8) / 9),
          at = { x: d.x, y: height(d.x, d.z) + 0.3, z: d.z };
        audio.crash(at, power * 0.8, s.kind === 1);
        for (const k of [-1, 1]) fx.crash({ x: at.x + cos(d.yaw) * 0.8 * k, y: at.y - 0.15, z: at.z - sin(d.yaw) * 0.8 * k }, power * 0.7);
        if (car?.id === s.id) shake = max(shake, 0.25 + power);
      }
      fall.vy = slam ? 0 : mix(fall.vy, vy, 1 - Math.exp(-dt * 30));
      fall.y = d.y;
    }
    // Choque: la velocidad cae de golpe.
    const prev = crashSpeed[s.id] ?? d.speed,
      jumped = crashPos[s.id] && Math.hypot(crashPos[s.id].x - d.x, crashPos[s.id].z - d.z) > 6;
    crashPos[s.id] = { x: d.x, z: d.z };
    if (!jumped && Math.abs(prev) > 4 && Math.abs(d.speed) < Math.abs(prev) - 3.5 && s.hp > 0)
    {
      const power = (Math.abs(prev) - Math.abs(d.speed)) / 12,
        ahead = (prev > 0 ? 1 : -1) * (s.kind === 1 ? 3.4 : qd ? 1.15 : 2.3);
      const at = { x: d.x - sin(d.yaw) * ahead, y: d.y + 0.7, z: d.z - cos(d.yaw) * ahead };
      audio.crash(at, power, s.kind === 1);
      fx.crash(at, power);
      if (car?.id === s.id) shake = max(shake, 0.6 + power);
    }
    if (s.hp > 0) {
      if (Math.abs(d.speed || 0) >= 0.5 || Math.abs(d.steer || 0) >= 0.05) knockTrees({ ...d, kind: s.kind, speed: d.speed });
      // Alambrados y troncos al piso, y sembrados aplastados bajo las ruedas.
      const down = felled.splice(0),
        trunks = down.filter((b) => b.kind === 'tree'),
        flat = down.filter((b) => b.soft);
      for (const b of flat) {
        world.smash(b);
        const at = { x: b.x, y: b.y + min(0.8, b.h * 0.6), z: b.z };
        audio.crash(at, 0.45, true);
        fx.crash(at, 0.55);
        if (car?.id === s.id) shake = max(shake, 0.4);
      }
      for (const b of trunks) audio.treeFall({ x: b.x, y: b.y + 1.5, z: b.z });
      if (down.length > trunks.length + flat.length) {
        const b = down.find((q) => q.kind === 'fence');
        audio.fence({ x: b.x, y: b.y + 0.5, z: b.z });
        if (car?.id === s.id) shake = max(shake, 0.16);
      }
      if (Math.abs(d.speed) > 0.6) world.crush(d.x, d.z, d.yaw, s.kind === 1 ? 1.65 : 1.05, s.kind === 1 ? 3 : 2);
      if (trunks.length && car?.id === s.id) shake = max(shake, 0.48 + 0.14 * min(3, trunks.length));
    }
    crashSpeed[s.id] = d.speed;
  }
  audio.gear('me', null, run ? 2 : moving && !me.crouch && !me.ads ? 1 : 0);
  if (!car && me.hp > 0 && !(me.ko > 0)) poseSound(ownPose, me, null);
  // Gatillo sin balas (y sin recarga en curso): un clic por cada vez que se aprieta.
  if (ctl.fire && !triggerWas && shoot && !me.ammo && !(me.reload > 0) && !me.throwing) audio.empty(me.gun);
  triggerWas = ctl.fire;
  audio.exert(me.hp > 0 && !car && !(me.ko > 0) ? me.tired || 0 : 0); audio.heart(me.hp);
  audio.update();
  if (!car && me.hp > 0) {
    if (!me.ground) (airborne = true), (dropSpeed = max(dropSpeed, -(me.vy || 0)));
    else if (airborne) {
      airborne = false;
      audio.land();
      // Cuanto más alto, más se clava la vista al pisar.
      const drop = fallHeight(dropSpeed);
      if (drop > 1.5) shake = max(shake, min(1.1, 0.12 + drop * 0.08));
      if (drop > FALL.safe) audio.runOver(null, min(1, drop / 9));
      dropSpeed = 0;
    }
  } else dropSpeed = 0;
  flash = max(0, flash - dt * 9);
  raise *= Math.exp(-dt * 12);
  hud(state, me, cam, ping, zoom);
  // Despliegue: al caer se abre sola una vez por muerte; al reaparecer o ser reanimado se cierra.
  // Si me despidió una explosión, el despliegue espera a que se vea el vuelo.
  blownSince = me.hp <= 0 && me.blown ? blownSince || performance.now() : 0;
  // Caído se puede arrastrar y ver si viene un médico: el despliegue espera a que se rinda o a
  // que falten pocos segundos para reaparecer.
  const bleeding = me.down && me.respawn > 5.5;
  const volando = !!(blownSince && performance.now() - blownSince < 1900);
  volver?.cuadro(state, me, !volando);
  if (!volver && me.hp <= 0 && !bleeding && state.phase === 'playing' && deathSeen !== me.deaths && !volando) {
    deathSeen = me.deaths;
    if (!deploy.visible && $('dialog').hidden) deploy.open('death');
  }
  if (me.hp > 0 && deploy.visible && deploy.mode === 'death') deploy.close();
  deploy.frame();
  if (deploy.visible || volver?.visible) $('death').hidden = true;
  deploy.squadPanel(state, me);

}
let frames = 0,
  slow = 0,
  since = 0,
  matchAt = 0; // cuándo empezó a dibujarse esta partida
const alivio = ajuste(RELIEF.length - 1);
let frameAt = 0,
  shownAt = 0,
  shownFrames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (renderer.getContext().isContextLost()) return;
  if (document.hidden || (!state && now - lastTime < 33)) return;
  // Tope de cuadros: se saltean los que sobran, a paso parejo.
  const gap = settings.fpsCap ? 1000 / settings.fpsCap : 0;
  if (gap) {
    if (now < frameAt - 1.5) return;
    frameAt = max(now, frameAt + gap) === now ? now + gap : frameAt + gap;
  }
  if (settings.showFps) {
    shownFrames++;
    if (now - shownAt > 500) {
      $('fps').textContent = Math.round((shownFrames * 1000) / (now - shownAt)) + ' FPS';
      shownAt = now;
      shownFrames = 0;
    }
  }
  const now0 = performance.now();
  let dt = min(0.115, max(0.001, (now - lastTime) * 0.001)),
    t = now * 0.001;
  lastTime = now;
  dev.frame(now);
  mark(now, state && me);
  // Cambiar la definición borra la pantalla: va antes de dibujar. Al final del cuadro se veía un pestañazo negro.
  if (cambio) cambio(), (cambio = null);
  if (state) match(t, dt);
  else if (!armory.isOpen) menuScene(t, dt);
  $('boot').hidden = true;
  if (!arranque.fin) {
    arranque.listo(), (arranque.fin = true);
    if (arranque.n >= 2) sinCargar(arranque.n, reportInfo().video);
    if (liviano) deploy.toast('CALIDAD MUY BAJA, PARA QUE EL JUEGO ABRA BIEN  ·  SE CAMBIA EN AJUSTES', 'rev');
  }
  if (state) {
    const k = ritmo.cuadro ? 0.02 : 1;
    ritmo.cpu += (performance.now() - now0 - ritmo.cpu) * k;
    ritmo.cuadro += (dt * 1000 - ritmo.cuadro) * k;
    ritmo.peor = max(ritmo.peor * 0.998, dt * 1000);
  }
  if (touch && state) {
    if (!matchAt) (matchAt = t), alivio.empieza(t);
    const va = alivio.cuadro(t, performance.now() - now0, relief, settings.fpsCap ? min(60, settings.fpsCap) : 60);
    if (va !== relief && settings.autoRes) cambio = () => setRelief(va);
  } else if (!touch && state && settings.quality === -1 && autoTier > 0 && document.hasFocus()) {
    // Calidad automática en PC: si dos tramos seguidos no llegan a 40 cuadros, baja un nivel.
    if (!since) since = t;
    frames++;
    if (t - since > 4) {
      slow = frames / (t - since) < min(40, (settings.fpsCap || 60) * 0.85) ? slow + 1 : 0;
      if (slow >= 2) {
        slow = 0;
        --autoTier;
        cambio = applyGraphics;
        write('auto', JSON.stringify({ tier: autoTier, relief: 0 }));
      }
      frames = 0;
      since = t;
    }
  } else {
    since = frames = matchAt = slow = 0;
  }
}
leave();
// Lo guardado de antes puede llevar piezas que ahora piden rango: se cambian una sola vez, con aviso.
const cambiadas = usarEquipo('permanente');
tablero = buildProgreso({
  progreso,
  audio,
  touch,
  me: () => me,
  state: () => state,
  name: () => $('name').value.trim(),
  cambiadas,
  armory: () => armory.open(),
  rest: () => (rest(), document.exitPointerLock?.()),
  lock: () => state && me?.hp > 0 && lock(),
  // Cambió el adorno elegido: lo ven los demás.
  luce() {
    for (const g of [heroGun, drawGun.gun]) pintar(g, miPintura());
    if (ws?.readyState === 1 && state) ws.send(JSON.stringify({ t: 'luce', ...progreso.pase() }));
  },
  // Partida nueva de Liberation: el arsenal arranca de cero otra vez.
  deCero: () => reglas === 'partida' && (usarEquipo('partida'), syncLoadout()),
  sync: () => armory.refresh(),
  toast: (t) => deploy.toast(t, 'rev'),
});
window.cotaLista = true;
let honkAt = 0;
function honk() {
  if ($('horn').hidden || !state || performance.now() - honkAt < 480) return;
  honkAt = performance.now();
  ws.send(JSON.stringify({ t: 'bocina' }));
}
const dev = devPanel({ scene, renderer, rest, game: () => ws?.dev || null, cost: () => ws?.cost, progreso });
readyCabins();
resumeAfterMap();
if (canPlayOnline())
  iniciarNombre({
    poner: (n) => (($('name').value = n), write('name', n)),
    sugerido: () => (/^Lince \d\d$/.test($('name').value) ? String(nube.estado().jugador || '') : $('name').value),
    libre: () => !ws && !$('menu').hidden && !vieja(),
  });
requestAnimationFrame(frame);
