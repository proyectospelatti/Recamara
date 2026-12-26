// Bots de la práctica en solitario. Cada bot es un soldado más de la partida: manda la misma
// entrada que un jugador (moverse, mirar, apuntar, disparar, recargar, agacharse, granada) y el
// servidor la resuelve con la misma física y las mismas reglas. No hay trampas de puntería: la
// dispersión del arma la pone el servidor; el bot solo decide adónde mira y cuándo aprieta.
//
// Cómo piensan (barato, para que rinda en el celu):
//  - Un plan por equipo cada pocos segundos: cada escuadrón elige una zona (A, B o C) según quién
//    la tiene, si la están capturando y qué tan lejos queda. El escuadrón del jugador lo sigue.
//  - Cada bot mira alrededor cada 0,2-0,3 s (pocas pruebas de línea de vista, escalonadas),
//    oye disparos cercanos, siente de dónde le pegan y recibe avisos de sus compañeros.
//  - Camina por caminos A* sobre una grilla del mapa (nav.js), salta bolsas y muros bajos y se
//    destraba si choca. En combate busca cobertura, se agacha, asoma para tirar, se mueve de
//    costado de cerca, retrocede herido, recarga a cubierto y tira granadas a quien se esconde.
//  - Puntería humana: tarda en reaccionar, gira con velocidad limitada, arranca con error que se
//    va cerrando y se abre al moverse, al recibir un tiro y con el retroceso de cada ráfaga.
import { BASE_RADIUS, DT, WEAPONS, weaponOf, ROLES, CAPTURE_RADIUS, GRENADE, ROCKET, LAUNCHER, SNIPER, LMG, RP60, CANNON, eyeHeight, inBase, stepGrenade, kindOf, cleanKit, KIT, SUPP_STYLE, styleOf, isQuad, isTruck, isCargo, mayBoard, mans, onHatch, heavyArmor, freeSeat, HATCH, lightArmor, WOUND, MEDIC, seatAt, inArc } from './shared.js';
import { points, bases, height, crops, bounds, coast, vehicles as garages } from './map.js';
import { leavesBetween } from './matorrales.js';
import { obstacleDistance } from './collision.js';
import { vehicleHit } from './targets.js';
import { crewBrain } from './crew.js';
import { siteBrain } from './liberation/bots-obras.js';
import { findPath, lineClear, blockedAt, coversNear, nearestFree, carFree, setParked, parkedOn, parkedAt } from './nav.js';
import { houseAt, stepIn, doorFor, postsNear } from './refugio.js';

const { sin, cos, atan2, hypot, min, max, abs, sqrt, exp, PI } = Math;
// Siempre por Math.random en el momento: así las pruebas pueden fijar el azar con una semilla.
const random = () => Math.random();
const clamp = (x, a, b) => min(b, max(a, x));
const wrap = (a) => atan2(sin(a), cos(a));
const yawTo = (dx, dz) => atan2(-dx, -dz);
const rand = (a, b) => a + random() * (b - a);
const dist = (p, q) => hypot(q.x - p.x, q.z - p.z);

// Niveles de dificultad. react: segundos hasta el primer tiro; turn: giro máximo (rad/s);
// snap: qué tan rápido corrige; err: error inicial (rad); settle: cuánto tarda en cerrarlo;
// floor: temblor que queda; loose: tolerancia para apretar el gatillo; sight: metros de vista;
// nade: ganas de tirar granadas; dodge: chance de ver venir una granada; cover: ganas de cubrirse.
export const LEVELS = [
  { name: 'RECLUTA', react: 0.68, turn: 3.4, snap: 7, err: 0.12, settle: 0.85, floor: 0.0075, loose: 2, sight: 105, fov: 1.05, nade: 0.3, dodge: 0.35, cover: 0.45, head: 0.03, recoil: 1.5, burst: [5, 10] },
  { name: 'SOLDADO', react: 0.46, turn: 5, snap: 10, err: 0.08, settle: 0.55, floor: 0.0042, loose: 1.3, sight: 140, fov: 1.2, nade: 0.6, dodge: 0.7, cover: 0.75, head: 0.1, recoil: 1, burst: [4, 8] },
  { name: 'VETERANO', react: 0.3, turn: 7.2, snap: 14, err: 0.05, settle: 0.36, floor: 0.0024, loose: 0.95, sight: 175, fov: 1.32, nade: 0.9, dodge: 0.95, cover: 0.95, head: 0.22, recoil: 0.65, burst: [3, 6] },
];
const NAMES = [
  'Ruiz', 'Medina', 'Sosa', 'Acosta', 'Benítez', 'Godoy', 'Ledesma', 'Ojeda', 'Paz', 'Quiroga', 'Rojas', 'Funes',
  'Vera', 'Molina', 'Correa', 'Herrera', 'Luna', 'Ríos', 'Toledo', 'Varela', 'Aguirre', 'Cabral', 'Peralta',
  'Miranda', 'Duarte', 'Ferreyra', 'Navarro', 'Ponce', 'Ibarra', 'Leiva', 'Maidana', 'Arce', 'Coria', 'Lezcano',
];
const RANKS = ['Sdo.', 'Sdo.', 'Cbo.', 'Cbo.', 'Sgto.'];
// Clases que va sumando cada bando: asaltos, médicos, apoyos y algún tirador.
const ROLE_ORDER = [0, 1, 2, 0, 3, 1, 0, 2, 0, 1, 3, 0, 2, 1, 0, 2];
const RECOIL = { 0: 0.006, 1: 0.009, 2: 0.004, 3: 0.012, 4: 0.03, 7: 0.004, 8: 0.05, 10: 0.009, 11: 0.04, 12: 0.003, 13: 0.02, 14: 0.006, 15: 0.012, 16: 0.05, 17: 0.009 };
const AUTO = new Set([0, 1, 2, 7, 10, 12, 14, 17]);
// Alto del pecho y de la cabeza respecto de los pies (como el cuerpo en targets.js).
const chest = (q) => (onHatch(q) ? 1.42 : q.prone ? 0.24 : q.crouch ? 0.82 : 1.26);
const stance = (p) => (p.prone ? 2 : p.crouch ? 1 : 0);

// Lleva el lanzacohetes: por su clase, y si las reglas del servidor lo permiten.
const tubo = (c) => ROLES[c.role].launcher && !c.sinTubo;
// Lados por los que puede avanzar un escuadrón: los bordes, a medio camino y por el centro.
const SIDES = [-1, -0.5, 0, 0.5, 1];
export class Bots {
  constructor(match, { allies = 0, enemies = 0, level = 1, humanTeam = 0 } = {}) {
    this.m = match;
    this.level = clamp(level | 0, 0, LEVELS.length - 1);
    this.lvl = LEVELS[this.level];
    this.list = [];
    this.plans = [new Map(), new Map()];
    this.planAt = 0;
    this.intel = [[], []];
    // Vehículos rivales avistados por cada equipo: id → dónde y cuándo.
    this.radio = [new Map(), new Map()];
    this.looks = 0;
    this.paths = 0;
    this.spots = new Map();
    // Las grillas de los vehículos se arman al empezar, no en medio de la partida.
    carFree(0, 0, 1);
    carFree(0, 0, 2);
    this.nameless = 0;
    this.roleAt = [0, 0];
    // El bando del jugador ya tiene su clase: los bots completan con el orden habitual.
    for (const [team, count] of [[humanTeam, allies], [1 - humanTeam, enemies]]) for (let i = 0; i < count; i++) if (!this.add(team)) break;
  }
  name() {
    const used = new Set([...this.m.clients.values()].map(({ p }) => p.name));
    for (let i = 0; i < 200; i++) {
      const s = RANKS[(random() * RANKS.length) | 0] + ' ' + NAMES[(random() * NAMES.length) | 0];
      if (!used.has(s)) return s;
    }
    return 'Soldado ' + ++this.nameless;
  }
  // Suma un bot a un bando.
  add(team) {
    if (this.m.clients.size >= 32) return null;
    const role = ROLE_ORDER[this.roleAt[team]++ % ROLE_ORDER.length];
    const pick = (list) => list[(random() * list.length) | 0],
      primary = pick([[0, 0, 0, 1, 1, 10, 10], [2, 2, 12, 12, 3], [LMG, LMG, 14], [SNIPER, SNIPER, 13]][role]),
      secondary = pick([4, 4, 15, 17]),
      kit = (random() < 0.4 ? 4 : 0) | (random() < 0.25 ? 32 : 0) | pick([0, 0, 64, 128]) | pick([0, 0, 1, 2, 3]) * KIT.GV | pick([0, 1]) * KIT.OV | pick([0, 0, 0, 0, 0, 2, 1024, 2 | 1024]);
    const ws = { readyState: 3, bufferedAmount: 0, send() {}, close() {}, hear: null };
    // Los de apoyo llevan trazadora; de los demás, uno de cada cinco.
    const trace = role === 2 || random() < 0.2 ? KIT.TRACER : 0;
    const c = this.m.join(ws, this.name(), cleanKit(kit | trace), { role, primary, secondary, bot: true }, team);
    if (!c) return null;
    const b = this.brain(c);
    ws.hear = (msg) => this.hear(c, b, msg);
    c.bot = b;
    this.list.push(c);
    return c;
  }
  // Un bot (o cualquiera) se va: nadie se queda apuntándole ni siguiéndolo.
  forget(c) {
    this.list = this.list.filter((o) => o !== c);
    for (const { bot } of this.list) if (bot.target === c) bot.target = bot.lost = null;
  }
  brain(c) {
    return {
      seq: c.p.seq > 0 ? c.p.seq : 0,
      phase: random(),
      yaw: c.p.yaw,
      pitch: 0,
      eY: 0,
      eP: 0,
      scanAt: this.m.time + random() * 0.3,
      spawned: -1,
    };
  }
  // Lo que el servidor le "dice" al bot: le pegaron, cayó alguien, lo reanimaron.
  hear(c, b, msg) {
    if (msg?.t !== 'event') return;
    const time = this.m.time;
    if (msg.kind === 'hurt') {
      b.hurtAt = time;
      // Un tiro hace temblar la mira.
      b.eY += rand(-0.05, 0.05);
      b.eP += rand(0.01, 0.04);
      if (Number.isFinite(msg.x)) b.alert = { x: msg.x, z: msg.z, t: time, hurt: true, id: msg.id };
    } else if (msg.kind === 'kill' && b.target?.p.id === msg.victim) {
      b.target = null;
      b.lost = null;
    }
  }
  // Un paso: decide la entrada de cada bot para este tick del servidor.
  step() {
    if (this.frozen) return;
    const m = this.m,
      time = m.time;
    this.looks = 1; // un vehículo buscando reparo por paso
    if (!(this.m.time < this.parkedNext)) {
      this.parkedNext = this.m.time + 0.4;
      setParked(this.m.vehicles.filter((v) => !v.absent && v.y > -40 && abs(v.speed || 0) < 0.6 && (v.hp <= 0 || v.seats[0] === null)).map((v) => ({ x: v.x, z: v.z, yaw: v.yaw, w: kindOf(v).w, d: kindOf(v).d })));
    }
    this.paths = 2; // caminos A* por paso como máximo (el resto espera al siguiente)
    if (time >= this.planAt) {
      this.plan();
      this.planAt = time + 2.6;
    }
    if (m.obras?.length) this.planSites();
    for (const list of this.intel) while (list.length && time - list[0].t > 4) list.shift();
    // Fuego de supresión: quien tiene un rival apuntándole y tirando se da cuenta y se cubre.
    const shooters = [];
    for (const o of m.clients.values()) if (o.p.hp > 0 && time - (o.lastFire ?? -9) <= DT * 1.5) shooters.push(o.p);
    if (shooters.length)
      for (const c of this.list) {
        const p = c.p;
        if (p.hp <= 0 || p.vehicle >= 0) continue;
        for (const q of shooters) {
          if (q.team === p.team) continue;
          const d = dist(p, q);
          if (d > 110 || d < 2) continue;
          const off = abs(wrap(yawTo(p.x - q.x, p.z - q.z) - q.yaw));
          if (off < 0.04 + 1.2 / d) {
            if (time - c.bot.suppressAt > 0.5) c.bot.eY += rand(-0.02, 0.02);
            c.bot.suppressAt = time;
            if (!c.bot.target) c.bot.alert = { x: q.x, z: q.z, t: time };
          }
        }
      }
    for (const c of this.list) {
      if (!m.clients.has(c.p.id)) continue;
      const b = c.bot,
        p = c.p;
      let inp;
      if (p.hp <= 0) {
        b.target = b.lost = b.path = b.cover = null;
        inp = { f: 0, s: 0, yaw: p.yaw, pitch: p.pitch };
        // Caído: espera a un médico de su bando si hay uno cerca; si no, se rinde.
        if (p.down && !(p.revive > 0)) {
          const waited = this.m.time - (c.downAt ?? this.m.time);
          let medic = false;
          for (const o of this.m.clients.values())
            if (o !== c && o.p.team === p.team && o.p.hp > 0 && o.role === 1 && dist(o.p, p) < 34) medic = true;
          if (waited > (medic ? 14 : 6)) inp.giveup = true;
        }
      } else {
        if (b.spawned !== c.spawned) this.respawned(c, b);
        inp = this.think(c, b);
      }
      inp.seq = ++b.seq;
      inp.vt = null;
      c.queue.length = 0;
      c.queue.push(inp);
      c.lastInput = time;
      c.serial = inp.seq;
    }
  }
  respawned(c, b) {
    const p = c.p;
    Object.assign(b, {
      spawned: c.spawned, yaw: p.yaw, pitch: 0, eY: 0, eP: 0,
      target: null, lost: null, pin: null, alert: null, path: null, goalKey: '', cover: null, coverAt: 0,
      spot: null, holdAt: 0, burst: 0, pauseUntil: 0, fireAfter: 0, nade: null, nadeAt: this.m.time + rand(4, 9),
      stuckAt: this.m.time, stuckX: p.x, stuckZ: p.z, stuck: 0, unstickUntil: 0, strafe: random() < 0.5 ? 1 : -1, strafeUntil: 0,
      peekUntil: 0, crouchUntil: 0, glanceAt: 0, glance: 0, dodged: new Set(), rocketBack: 0, vehicle: null, ammoSeen: p.ammo,
      hurtAt: -9, pistol: false, stanceAt: 0, ride: null, post: null, suppressAt: -9, coaxUntil: 0, coaxRest: 0, stopAt: 0, revUntil: 0, carStuck: 0, carStuckAt: 0, carX: 0, carZ: 0, coverSince: 0, hull: -1, threat: null, nest: null, search: null, hitAt: -99, peekOut: false, parked: false, pathAt: -99, directAt: 0, directKey: "", flankUntil: 0, flank: 0, boundAt: 0, peeking: false, vis: false, lowOK: false, proneOK: false,
      site: null, house: null, houseAt: 0, guard: null, scout: null, boardNear: 0,
    });
  }

  // ---------- Plan del equipo: qué zona toma cada escuadrón ----------
  plan() {
    const m = this.m;
    for (const team of [0, 1]) {
      const squads = new Map();
      for (const c of m.clients.values()) {
        const p = c.p;
        if (p.team !== team) continue;
        const k = p.squad ?? 0;
        if (!squads.has(k)) squads.set(k, { bots: [], human: null });
        if (c.bot) squads.get(k).bots.push(c);
        else squads.get(k).human = c;
      }
      const enemies = [...m.clients.values()].filter(({ p }) => p.team !== team && p.hp > 0);
      const allies = [...m.clients.values()].filter(({ p }) => p.team === team && p.hp > 0);
      const value = m.points.map((pt, i) => {
        const at = points[i],
          foes = enemies.filter(({ p }) => dist(p, at) < CAPTURE_RADIUS + 14).length,
          sign = team === 0 ? -1 : 1;
        let v;
        if (pt.owner === team) v = pt.contested || pt.progress * sign < 0.98 || foes ? 4.2 : 0.7;
        else v = pt.owner === -1 ? 3.6 : 3;
        return v + min(2, foes) * 0.3;
      });
      const taken = points.map(() => 0),
        plans = this.plans[team];
      // El escuadrón con jugador lo acompaña: va a la zona más cercana al jugador.
      for (const [k, sq] of squads) {
        if (!sq.bots.length) continue;
        const h = sq.human?.p;
        if (h && h.hp > 0 && !inBase(h, team, 30)) {
          let best = 0;
          for (let i = 1; i < points.length; i++) if (dist(h, points[i]) < dist(h, points[best])) best = i;
          // Si está lejos de toda zona, lo siguen a él.
          plans.set(k, dist(h, points[best]) < 60 ? best : -1);
          if (plans.get(k) >= 0) taken[best]++;
        }
      }
      const order = [...squads.keys()].sort((a, b) => a - b);
      for (const k of order) {
        const sq = squads.get(k);
        if (!sq.bots.length || (sq.human && plans.has(k) && sq.human.p.hp > 0 && !inBase(sq.human.p, team, 30))) continue;
        let cx = 0,
          cz = 0;
        for (const c of sq.bots) (cx += c.p.x), (cz += c.p.z);
        cx /= sq.bots.length;
        cz /= sq.bots.length;
        const was = plans.get(k);
        let best = 0,
          score = -Infinity;
        points.forEach((at, i) => {
          const s = value[i] - 1.3 * taken[i] - hypot(at.x - cx, at.z - cz) / 170 + (was === i ? 0.6 : 0) + random() * 0.25;
          if (s > score) (score = s), (best = i);
        });
        plans.set(k, best);
        taken[best]++;
        this.lane(team, k, best);
      }
      void allies;
      this.crews(team);
    }
  }
  // Por qué lado del mapa va cada escuadrón: -1 a 1, de un borde al otro. Se reparten para no ir todos por el camino más
  // corto, y si por un lado los vienen bajando, el siguiente intento es por otro.
  lane(team, k, point) {
    const m = this.m,
      all = (this.lanes ??= [new Map(), new Map()])[team],
      now = all.get(k),
      dead = [...m.clients.values()].reduce((n, c) => n + (c.bot && c.p.team === team && (c.p.squad ?? 0) === k ? c.p.deaths || 0 : 0), 0);
    if (now && now.point === point && dead - now.dead < 3) return now;
    const weigh = SIDES.map((s) => {
      let w = s ? 1 : 0.55;
      for (const [q, o] of all) if (q !== k) w *= abs(o.side - s) < 0.1 ? 0.25 : abs(o.side - s) < 0.5 ? 0.7 : 1;
      if (now && abs(now.side - s) < 0.1) w *= dead - now.dead >= 3 ? 0.08 : 0.5;
      return w;
    });
    let q = random() * weigh.reduce((a, b) => a + b, 0),
      i = 0;
    while (i < SIDES.length - 1 && (q -= weigh[i]) > 0) i++;
    const lane = { point, side: SIDES[i], dead, n: (now?.n ?? 0) + 1 };
    all.set(k, lane);
    return lane;
  }
  // Los puntos por los que da la vuelta este bot antes de encarar la zona. Se calculan al salir de la base o al cambiar
  // de objetivo, y se dejan si algo los traba o si ya está cerca.
  detour(c, b, goal) {
    const p = c.p,
      time = this.m.time,
      lane = this.lanes?.[p.team].get(p.squad ?? 0);
    if (!lane || goal.point === undefined || lane.point !== goal.point) return null;
    const key = lane.n + ':' + goal.point + ':' + b.spawned;
    if (b.viaKey !== key) {
      b.viaKey = key;
      b.vias = [];
      const at = points[goal.point],
        foe = bases[1 - p.team],
        d = hypot(at.x - p.x, at.z - p.z),
        // Alguno de cada escuadrón se abre solo: explora y cubre el costado.
        side = c.role === 3 || b.phase < 0.14 ? SIDES[(b.phase * 97) % SIDES.length | 0] : lane.side,
        add = (x, z) => {
          x = max(-bounds.x + 8, min(bounds.x - 8, x + rand(-6, 6))), (z = max(-bounds.z + 8, min(bounds.z - 8, z + rand(-6, 6))));
          if (hypot(x - foe.x, z - foe.z) < BASE_RADIUS + 14) return;
          const f = nearestFree(x, z, 8);
          if (f) b.vias.push(f);
        };
      if (coast) {
        // Con 2 km de costa, los caminos llevan hasta cerca; lo que cambia es de qué lado se entra al sector.
        if (d > 170 && side) {
          const a = Math.atan2(p.z - at.z, p.x - at.x) + side * 1.7;
          add(at.x + cos(a) * 115, at.z + sin(a) * 115);
        }
      } else if (d > min(70, bounds.x * 0.45)) {
        const z = side * bounds.z * 0.8;
        // Se abre temprano, recorre el costado y entra a la zona desde ahí.
        if (abs(z - p.z) > 14) add(p.x + (at.x - p.x) * 0.24, p.z + (z - p.z) * 0.85);
        add(p.x + (at.x - p.x) * 0.82, z);
      }
      b.viaUntil = 0;
    }
    while (b.vias.length) {
      const v = b.vias[0],
        d = hypot(v.x - p.x, v.z - p.z);
      if (!b.viaUntil) b.viaUntil = time + 12 + d / 2.6;
      if (d > 9 && time < b.viaUntil) return v;
      b.vias.shift();
      b.viaUntil = 0;
    }
    return null;
  }
  // Tripulaciones: con suficientes bots, el bando saca sus vehículos. Primero el blindado
  // pesado, después el liviano, los 4×4 (chofer y tirador) y el cuatriciclo. Si el jugador va en
  // un vehículo con lugar libre, un bot de su escuadrón se sube (de chofer si él va de acompañante).
  crews(team) {
    const m = this.m,
      time = m.time,
      mine = this.list.filter((c) => c.p.team === team && m.clients.has(c.p.id));
    // Con el puerto lleno los camiones van primero: sin suministros adelante no se construye ni se reaparece.
    const full = (m.port?.[team] || 0) > 150;
    const rank = (v) => (isCargo(v) ? (full ? -1 : v.id % 4 < 2 ? 0.5 : 3.5) : v.kind === 1 ? (lightArmor(v) ? 1 : 0) : isQuad(v) ? 4 : isTruck(v) ? 2 : 3);
    const order = m.vehicles.filter((v) => v.team === team && v.hp > 0 && !(v.prep > 0) && !v.leaving).sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    const need = [3, 5, 7, 10, 12, 14];
    const free = (c, v, r) => c.p.hp > 0 && c.p.vehicle < 0 && !c.bot.ride && !(m.time < c.bot.restAt) && !(c.bot.target && dist(c.p, c.bot.target.p) < 45) && dist(c.p, v) < r;
    order.forEach((v, i) => {
      const seated = v.seats.map((id) => m.clients.get(id)).filter(Boolean),
        human = seated.find((c) => !c.bot),
        coming = mine.filter((c) => c.bot.ride?.id === v.id && c.p.hp > 0 && c.p.vehicle < 0);
      if (human) {
        if (!v.seats.includes(null) || coming.length || abs(v.speed) > 3) return;
        // Primer asiento libre (en el 4×4 entran cuatro: dos adelante y dos atrás).
        // Al tanque pesado le falta el de la escotilla; adentro del blindado un bot no hace nada.
        const seat = freeSeat(v);
        if (v.kind === 1 && seat === 1) return;
        const pick = mine.filter((c) => free(c, v, 140) && (seat >= 1 || c.role !== 1)).sort((a, b) => (a.p.squad === human.p.squad ? 0 : 20) + dist(a.p, v) - ((b.p.squad === human.p.squad ? 0 : 20) + dist(b.p, v)))[0];
        if (pick) pick.bot.ride = { id: v.id, seat, at: time };
        return;
      }
      // Por su cuenta no se suben a uno que está por explotar: bajarían enseguida.
      if (seated.length || coming.length || mine.length < (need[i] ?? 99) || v.hp < kindOf(v).hp * 0.4) return;
      const near = mine.filter((c) => free(c, v, 45)).sort((a, b) => dist(a.p, v) - dist(b.p, v));
      const driver = near.find((c) => c.role !== 1) || null;
      if (!driver || (isTruck(v) && near.length < 2)) return;
      driver.bot.ride = { id: v.id, seat: 0, at: time };
      if (v.kind === 0 && !isQuad(v) && !isCargo(v)) {
        const gunner = near.find((c) => c !== driver);
        if (gunner) gunner.bot.ride = { id: v.id, seat: 1, at: time };
      } else if (heavyArmor(v) && mine.length >= 5) {
        // Escotilla del tanque: con equipo de sobra, uno que no lleve lanzacohetes.
        const gunner = near.find((c) => c !== driver && !tubo(c));
        if (gunner) gunner.bot.ride = { id: v.id, seat: HATCH, at: time };
      }
    });
    // Los del otro bando que quedaron vacíos: el que está cerca y sin pelear se lo lleva.
    for (const v of m.vehicles) {
      if (v.team === team || v.absent || v.hp < kindOf(v).hp * 0.4 || v.prep > 0 || isCargo(v) || abs(v.speed) > 1 || mine.length < 3) continue;
      if (mine.some((c) => c.bot.ride?.id === v.id)) continue;
      const thief = mine.filter((c) => c.role !== 1 && !c.bot.target && free(c, v, 26) && mayBoard(c.p, v)).sort((a, b) => dist(a.p, v) - dist(b.p, v))[0];
      if (thief) thief.bot.ride = { id: v.id, seat: 0, at: time };
    }
  }

  // Dónde reaparece un bot (istmo): cerca de su objetivo si hay suministros de sobra, para no dejar sin nada a
  // las personas; siempre queda gente en la base para los vehículos y los camiones.
  spawnFor(c) {
    const m = this.m,
      p = c.p,
      own = bases[p.team],
      home = this.list.filter((o) => o !== c && o.p.team === p.team && o.p.hp > 0 && o.p.vehicle < 0 && dist(o.p, own) < 45).length,
      idle = m.vehicles.filter((v) => v.team === p.team && v.hp > 0 && !v.absent && v.seats[0] === null && dist(v, own) < 45).length;
    if (idle && home < 2) return -1;
    const plan = this.plans[p.team].get(p.squad ?? 0),
      goal = plan >= 0 ? points[plan] : own;
    let best = -1,
      bd = dist(own, goal) - 120;
    points.forEach((at, i) => {
      if (m.points[i].supply < 60 || !m.canSpawnAt(p.team, i)) return;
      const d = dist(at, goal);
      if (d < bd) (bd = d), (best = i);
    });
    return best;
  }

  // ---------- Percepción ----------
  scan(c, b) {
    const m = this.m,
      p = c.p,
      lvl = this.lvl,
      time = m.time,
      ride = p.vehicle >= 0 ? m.vehicles[p.vehicle] : null,
      eye = ride?.kind === 1 && !mans(p) ? ride.y + CANNON.pivot + 0.15 : p.y + eyeHeight(p);
    const sniper = p.gun === SNIPER;
    const sight = lvl.sight * (sniper ? 1.45 : 1);
    const cands = [];
    for (const o of m.clients.values()) {
      const q = o.p;
      if (q.team === p.team || q.hp <= 0) continue;
      // Muchos dan por muerto al noqueado y dejan de tirarle; otros lo rematan.
      if (q.ko > 0 && ((o.koSeed || 0) * 7 + p.id * 0.37) % 1 < 0.65) continue;
      const d = dist(p, q);
      const inArmor = q.vehicle >= 0 && m.vehicles[q.vehicle]?.kind === 1 && !onHatch(q) && !(q.trip > 0);
      // Oído: disparos cercanos (los silenciados se oyen mucho menos).
      if (time - (o.lastFire ?? -9) < 0.7 && d < (q.kit & 1 ? SUPP_STYLE[styleOf(q.kit, KIT.SV)].oye : 95) && !(b.target === o)) {
        if (!b.alert || time - b.alert.t > 0.6) b.alert = { x: q.x + rand(-4, 4), z: q.z + rand(-4, 4), t: time };
      }
      if (inArmor || q.protect > 0.2 || inBase(q, q.team)) continue;
      const spotted = q.spotted > time;
      const stance = q.prone ? 0.45 : q.crouch ? 0.72 : 1;
      const loud = time - (o.lastFire ?? -9) < 1.5 ? 1.35 : q.sprint ? 1.15 : 1;
      if (d > sight * stance * loud && !(spotted && d < sight * 1.3)) continue;
      if (ride && !inArc(ride, p.seat, yawTo(q.x - p.x, q.z - p.z))) continue; // el arma no gira hasta ahí
      const off = abs(wrap(yawTo(q.x - p.x, q.z - p.z) - p.yaw));
      const fov = d < 20 ? 2.1 : lvl.fov;
      if (off > fov && o !== b.target && !(d < 6)) continue;
      cands.push({ o, d: d * (o === b.target ? 0.6 : 1) * (off > 1 ? 1.4 : 1) });
    }
    cands.sort((a, b) => a.d - b.d);
    let seen = null,
      part = null,
      tests = 0;
    for (const { o } of cands) {
      if (tests >= 2) break;
      tests++;
      part = this.sees(p, eye, o.p, time - (o.lastFire ?? -9) < 0.9);
      if (part) {
        seen = o;
        break;
      }
    }
    // Lo que ve desde la postura de ahora (para no tirarle a una loma o a la cobertura) y si
    // agachado o cuerpo a tierra lo seguiría viendo.
    b.vis = !!seen;
    b.visKey = stance(p);
    b.part = part;
    if (seen) {
      const q = seen.p,
        d = dist(p, q);
      if (p.prone) (b.proneOK = true), (b.lowOK = true);
      else if (time < b.stanceAt && seen === b.target) {
        // Lo de agacharse se revisa cada tanto, no en cada mirada.
      } else if (((b.stanceAt = time + 0.9), p.crouch)) {
        b.lowOK = true;
        b.proneOK = (c.role === 3 || p.gun === LMG) && d > 38 && !!this.sees(p, p.y + 0.42, q);
      } else {
        b.lowOK = d > 14 && !!this.sees(p, p.y + 1.08, q);
        b.proneOK = false;
      }
    } else if (p.crouch || p.prone) {
      // Desde abajo no lo ve: hay que pararse (asomarse) para seguir peleando.
      if (b.target) (b.lowOK = false), (b.proneOK = false);
    }
    if (seen) {
      const q = seen.p;
      if (seen !== b.target) {
        const recent = b.lost && b.lost.id === q.id && time - b.lost.t < 3;
        const d = dist(p, q);
        b.target = seen;
        b.fireAfter = time + lvl.react * rand(0.7, 1.3) * (recent ? 0.35 : 1) * (1 + d / 220) * (b.alert && time - b.alert.t < 2 ? 0.75 : 1);
        b.eY = (random() < 0.5 ? -1 : 1) * lvl.err * rand(0.55, 1.25);
        b.eP = rand(-0.5, 0.5) * lvl.err;
        b.burst = 0;
        b.head = random() < lvl.head;
        // Aviso al equipo: los compañeros cerca miran hacia ahí.
        this.intel[p.team].push({ x: q.x, z: q.z, t: time, id: q.id });
      }
      b.seenAt = time;
      b.lost = { id: q.id, x: q.x, y: q.y, z: q.z, t: time };
    } else if (b.target && time - b.seenAt > (b.cover ? 3 : 2.2)) {
      b.target = null;
    }
    // Vehículos rivales con gente: el apoyo los enfrenta con el cohete; el resto se cubre.
    b.vehicle = null;
    const antiTank = tubo(c);
    if (!b.target || antiTank || p.vehicle >= 0) {
      let best = null,
        bd = antiTank ? 140 : p.vehicle >= 0 ? 220 : 70;
      for (const v of m.vehicles) {
        if (v.hp <= 0 || v.team === p.team || !v.seats.some((s) => s !== null) || inBase(v, v.team)) continue;
        // Desde un blindado importa más el otro blindado, y el que ya está tocado.
        const far = dist(p, v),
          d = far * (ride?.kind === 1 ? (v.kind === 1 ? 0.6 : 1) * (v.hp < kindOf(v).hp * 0.35 ? 0.8 : 1) : 1);
        if (d >= bd) continue;
        const top = v.y + (v.kind === 1 ? 1.9 : 1.1);
        if (this.visible(p.x, eye, p.z, v.x, v.y + 1.1, v.z, far, 1.5) || (v.kind === 1 && this.visible(p.x, eye, p.z, v.x, top, v.z, far, 1.5))) (bd = d), (best = v);
      }
      if (best) {
        const prev = b.vehicleSeen;
        b.vehicleVel = prev && prev.id === best.id && time > prev.t ? { x: (best.x - prev.x) / (time - prev.t), z: (best.z - prev.z) / (time - prev.t) } : { x: 0, z: 0 };
        b.vehicleSeen = { id: best.id, x: best.x, z: best.z, t: time };
        b.vehicle = best;
        this.radio[p.team].set(best.id, { id: best.id, x: best.x, z: best.z, yaw: best.yaw, t: time, armor: best.kind === 1, heavy: best.kind === 1 && !lightArmor(best) });
      }
    }
    // Avisos de los compañeros y marcas del tirador.
    if (!b.target && !(b.alert && time - b.alert.t < 2)) {
      for (const n of this.intel[p.team])
        if (time - n.t < 2.5 && hypot(n.x - p.x, n.z - p.z) < 70) {
          b.alert = { x: n.x, z: n.z, t: n.t, intel: true };
          break;
        }
    }
  }
  // Qué parte del rival ve: el pecho ('c'), solo la cabeza ('h') o nada.
  // flash: acaba de disparar, el fogonazo delata aunque esté entre las hojas.
  sees(p, eye, q, flash = false) {
    const d = dist(p, q);
    // Metido o tapado por un matorral: no lo ve, salvo muy de cerca, corriendo al lado o por el fogonazo.
    if (d > (q.sprint ? 9 : 4.5) && !(flash && d < 60) && leavesBetween(p.x, eye, p.z, q.x, q.y + eyeHeight(q) - 0.12, q.z) > 0.7) return null;
    // Agachado o parado entre el maíz, a más de unos metros no se lo ve.
    if (crops.length && this.hiddenBy(p.x, eye, p.z, q.x, q.y + eyeHeight(q) - 0.1, q.z) > 3.5) return null;
    // Detrás de un blindado, de quien sea, tampoco.
    if (this.carBetween(p, eye, { x: q.x, y: q.y + eyeHeight(q) - 0.05, z: q.z }, q.vehicle, true)) return null;
    if (this.visible(p.x, eye, p.z, q.x, q.y + chest(q), q.z, d)) return 'c';
    if (this.visible(p.x, eye, p.z, q.x, q.y + eyeHeight(q) - 0.02, q.z, d, 0.12)) return 'h';
    return null;
  }
  // Metros de sembrado que cruza la mirada por debajo de la altura de las plantas.
  hiddenBy(x, y, z, tx, ty, tz) {
    let sum = 0;
    const len = hypot(tx - x, tz - z);
    for (const c of crops) {
      let a = 0,
        b = 1;
      for (const [p, q, m, r] of [[x, tx, c.x, c.w / 2], [z, tz, c.z, c.d / 2]]) {
        const v = q - p;
        if (abs(v) < 1e-6) {
          if (abs(p - m) > r) a = 2;
          continue;
        }
        const u0 = (m - r - p) / v,
          u1 = (m + r - p) / v;
        (a = max(a, min(u0, u1))), (b = min(b, max(u0, u1)));
      }
      if (b <= a) continue;
      for (let i = 0.5; i < 6; i++) {
        const t = a + ((b - a) * i) / 6;
        if (y + (ty - y) * t < height(x + (tx - x) * t, z + (tz - z) * t) + c.h) sum += ((b - a) * len) / 6;
      }
    }
    return sum;
  }
  visible(x, y, z, tx, ty, tz, d, slack = 0.35) {
    const dx = (tx - x) / d,
      dz = (tz - z) / d,
      dy = (ty - y) / d;
    // Horizontal y vertical juntos: el rayo es recto, el largo real es mayor que d.
    const len = hypot(tx - x, ty - y, tz - z),
      k = d / len;
    return obstacleDistance(x, y, z, dx * k, dy * k, dz * k, len, 0, true) >= len - slack;
  }

  // ---------- Decisión ----------
  // Herido arriba de un vehículo y sin nadie a quien tirarle en este momento: se venda ahí mismo.
  tieUp(c, b, out) {
    const { p } = c,
      time = this.m.time;
    if (!p.wound || !(p.bandages > 0)) return out;
    if (p.wrap > 0) {
      // Con una hemorragia termina el vendaje antes de volver a disparar.
      if (p.wound === 2) out.fire = out.coax = false;
    } else if (!out.fire && !out.coax && time - b.hurtAt > 1.2 && time - (c.lastFire ?? -9) > 1.5 && time > (b.wrapAt ?? 0)) (out.bandage = true), (b.wrapAt = time + 1.5);
    return out;
  }
  think(c, b) {
    const m = this.m,
      p = c.p,
      lvl = this.lvl,
      time = m.time;
    if (time >= b.scanAt) {
      this.scan(c, b);
      b.scanAt = time + rand(0.22, 0.34);
    }
    // Cuántos tiros salieron desde el paso anterior (para las ráfagas y el retroceso).
    const fired = p.ammo < b.ammoSeen && p.gun === b.gunSeen ? b.ammoSeen - p.ammo : 0;
    b.ammoSeen = p.ammo;
    b.gunSeen = p.gun;
    if (fired) {
      b.burst -= fired;
      const r = (RECOIL[p.gun] ?? 0.008) * lvl.recoil * fired;
      b.eP += r * rand(0.6, 1.1);
      b.eY += r * rand(-0.7, 0.7);
      if (p.gun === LAUNCHER) {
        b.rocketBack = time + 0.9;
        // El humo lo delata: cambia de lugar.
        b.cover = null;
        b.coverAt = 0;
        b.suppressAt = time;
      }
    }
    const out = { f: 0, s: 0, yaw: b.yaw, pitch: b.pitch, sprint: false, crouch: false, prone: false, ads: false, jump: false, reload: false, use: false, fire: false, coax: false, toss: false };
    // Ya subió: el pedido se cumplió. Si quedara anotado, al bajarse volvería a subir en el acto.
    if (p.vehicle >= 0 && b.ride) (b.ride = null), (b.boardNear = 0), (b.carStuck = 0), (b.carStuckAt = time), (b.carX = p.x), (b.carZ = p.z), (b.post = null), (b.stopAt = 0);
    // Al volante (o al mando del blindado): manejar y, en el blindado, tirar con la torreta.
    if (p.vehicle >= 0 && p.seat === 0) return this.tieUp(c, b, this.drive(c, b, out));
    if (p.vehicle >= 0 && this.leaveRide(c, b)) {
      out.use = true;
      b.restAt = time + 20; // no vuelve a subirse enseguida
      return out;
    }
    if (mans(p)) return this.tieUp(c, b, this.manGun(c, b, out));
    let move = null; // { x, z } dirección en el mundo
    let look = null; // { yaw, pitch } adónde quiere mirar
    let aimPoint = null;
    let sprint = false;
    // 1. Granadas cerca: correr.
    const danger = p.vehicle < 0 && (this.grenadeDanger(c, b) || this.carDanger(c, b));
    if (danger) {
      move = danger;
      sprint = true;
    }
    // 2. Granada propia en curso: girar y lanzar.
    if (!danger && b.nade && p.vehicle < 0) {
      const n = b.nade;
      look = { yaw: n.yaw, pitch: n.pitch };
      if (time >= n.at) {
        out.toss = true;
        out.yaw = n.yaw;
        out.pitch = n.pitch;
        b.yaw = n.yaw;
        b.pitch = n.pitch;
        b.nade = null;
        b.nadeAt = time + rand(9, 15);
        out.crouch = !!b.cover;
        return out;
      }
    }
    const t = b.target;
    const antiTank = tubo(c);
    const want = this.weapon(c, b, t);
    if (want !== p.gun && c.switchAt <= time && p.reload <= 0 && !p.throwing) m.changeGun(c, want);
    if (!danger && !b.nade) {
      if (this.rescue(c, b, out, (mv) => (move = mv), (lk) => (look = lk), (s) => (sprint = s))) {
        // Va por un compañero caído.
      } else if (b.vehicle && antiTank && p.gun === LAUNCHER) {
        aimPoint = this.leadRocket(c, b);
        this.fightMove(c, b, null, out, (mv) => (move = mv));
      } else if (t) {
        const q = t.p;
        const head = b.part === 'h' || (b.head && dist(p, q) < 60);
        // El rival se mueve un paso más antes de que salga el tiro: los buenos lo adelantan.
        const lead = DT * (lvl.recoil < 1 ? 1 : lvl.recoil < 1.2 ? 0.7 : 0.3);
        aimPoint = { x: q.x + (q.vx || 0) * lead, y: q.y + (head ? eyeHeight(q) - 0.02 : chest(q)), z: q.z + (q.vz || 0) * lead };
        this.fightMove(c, b, t, out, (mv) => (move = mv));
        this.maybeGrenade(c, b, q.x, q.y, q.z, true);
      } else if (p.vehicle >= 0) {
        // Acompañante sin blanco: mira a los costados.
        this.lookAround(c, b, (lk) => (look = lk), b.alert && time - b.alert.t < 3 ? b.alert : null);
      } else if (b.ride && this.board(c, b, out, (mv) => (move = mv), (lk) => (look = lk), (s) => (sprint = s))) {
        // Va a subirse a un vehículo.
      } else if (this.suppress(c, b, (at) => (aimPoint = at))) {
        // Sabe dónde se metió: le tira ahí para que no asome, desde donde está y lo más bajo que pueda.
        out.crouch = !b.cover || !!b.lowOK;
      } else if (b.lost && time - b.lost.t < 6 && dist(p, b.lost) < 45 && !this.duty(c, b)) {
        // Perdió de vista al rival: va a donde lo vio por última vez, mirando hacia ahí.
        const l = b.lost;
        look = { yaw: yawTo(l.x - p.x, l.z - p.z), pitch: 0 };
        if (dist(p, l) > 4) move = this.route(c, b, l.x, l.z, 'lost');
        else b.lost = null;
        this.maybeGrenade(c, b, l.x, l.y, l.z, false);
        out.crouch = time - b.lost?.t < 1.2 && !!b.cover;
      } else if (b.vehicle && !tubo(c)) {
        // Un blindado o un 4×4 con gente: cubrirse de él.
        const v = b.vehicle;
        if (kindOf(v).hp < 500 && dist(p, v) < 90) aimPoint = { x: v.x, y: v.y + 1, z: v.z };
        else this.takeCover(c, b, v.x, v.z, out, (mv) => (move = mv), (lk) => (look = lk));
        if (aimPoint) this.fightMove(c, b, null, out, (mv) => (move = mv));
      } else {
        this.objective(c, b, out, (mv) => (move = mv), (lk) => (look = lk), (s) => (sprint = s));
      }
    }
    if (aimPoint && !danger) this.reposition(c, b, aimPoint, out, (mv) => (move = mv));
    else (b.open = null), (b.blocked = false), (b.blockedSince = undefined);
    // Mirar: al blanco o en la dirección elegida.
    let desYaw, desPitch;
    if (aimPoint) {
      const eye = p.y + eyeHeight(p),
        dx = aimPoint.x - p.x,
        dz = aimPoint.z - p.z,
        flat = hypot(dx, dz);
      const W = weaponOf(p.gun, p.kit);
      // Caída de la bala (o del cohete): apuntar un poco más arriba a distancia.
      const drop = p.gun === LAUNCHER ? ROCKET.gravity / (2 * ROCKET.speed ** 2) : 9.81 / (2 * W.speed ** 2);
      desYaw = yawTo(dx, dz);
      desPitch = atan2(aimPoint.y - eye + drop * flat * flat, flat);
    } else if (look) {
      desYaw = look.yaw;
      desPitch = look.pitch;
    } else if (move) {
      desYaw = yawTo(move.x, move.z);
      desPitch = -0.04;
    } else {
      desYaw = b.yaw;
      desPitch = 0;
    }
    // Giro con velocidad limitada y corrección suave.
    const moving = !!move,
      dy = wrap(desYaw - b.yaw),
      dp = desPitch - b.pitch,
      lim = lvl.turn * DT * (aimPoint ? 1 : 0.85),
      k = min(1, lvl.snap * DT);
    const turn = (delta) => Math.sign(delta) * min(abs(delta), lim, max(abs(delta) * k, lim * 0.3));
    b.yaw = wrap(b.yaw + turn(dy));
    b.pitch = clamp(b.pitch + turn(dp), -1.2, 1.2);
    // Error de puntería: se cierra con el tiempo y se abre al moverse.
    const settle = exp(-DT / (lvl.settle * (moving ? 1.7 : 1) * (p.ads ? 0.8 : 1)));
    b.eY *= settle;
    b.eP *= settle;
    if (moving && aimPoint) {
      b.eY += rand(-1, 1) * lvl.err * 0.02;
      b.eP += rand(-1, 1) * lvl.err * 0.012;
    }
    const wob = lvl.floor * (moving ? 2.2 : 1) * (p.prone ? 0.55 : p.crouch ? 0.8 : 1) * (1 + 2.4 * (p.tired || 0) ** 2);
    const ph = b.phase * 20;
    out.yaw = wrap(b.yaw + b.eY + wob * (0.75 * sin(time * 1.7 + ph) + 0.35 * sin(time * 4.1 + ph * 1.7)));
    out.pitch = clamp(b.pitch + b.eP + wob * 0.7 * sin(time * 2.3 + ph * 0.6), -1.2, 1.2);
    // Gatillo.
    if (aimPoint && !danger) this.trigger(c, b, out, aimPoint, desYaw, desPitch);
    // Herido: se venda cuando nadie le apunta; con hemorragia no espera tanto. Sin heridas
    // propias, venda al compañero que tenga al lado.
    if (!t && !aimPoint && !(p.wrap > 0) && p.bandages > 0 && time > (b.wrapAt ?? 0)) {
      const calm = time - (b.seenAt ?? -9),
        mate = !p.wound && p.vehicle < 0 && calm > 1.5 && [...this.m.clients.values()].some((o) => o !== c && o.p.team === p.team && o.p.hp > 0 && o.p.wound && !o.wrap && o.p.vehicle < 0 && dist(o.p, p) < WOUND.reach);
      if (mate || (p.wound && time - b.hurtAt > (p.wound === 2 ? 0.8 : 2) && calm > (p.wound === 2 ? 0.7 : 1.6))) (out.bandage = true), (b.wrapAt = time + 1.2);
    }
    // Si lo están vendando se queda quieto.
    if (p.wound && time - (c.nursed ?? -9) < 0.15) move = null;
    if (p.wrap > 0) {
      if (p.wrapMate) move = null;
      out.crouch = !!b.alert && time - b.alert.t < 6;
    }
    // Recargar sin rivales a la vista.
    if (!t && !aimPoint && p.reload <= 0 && p.gun !== LAUNCHER && p.ammo < weaponOf(p.gun, p.kit).mag * 0.55 && p.reserve > 0 && time - (b.seenAt ?? -9) > 1.2) out.reload = true;
    // Moverse: dirección del mundo a adelante/costado según hacia dónde mira.
    if (move) {
      const l = hypot(move.x, move.z);
      if (l > 1e-3) {
        let mx = move.x / l,
          mz = move.z / l;
        const sep = b.boardNear && b.ride ? { x: 0, z: 0 } : this.separation(c);
        const room = houseAt(p.x, p.z, p.y) ? 0.25 : 1; // adentro no hay lugar para abrirse
        mx += sep.x * room;
        mz += sep.z * room;
        let n = hypot(mx, mz) || 1;
        mx /= n;
        mz /= n;
        // Rodear los vehículos (la grilla del mapa no los conoce).
        if (room === 1) {
          const around = this.aroundCars(p, mx, mz);
          mx = around.x;
          mz = around.z;
        }
        const yaw = out.yaw;
        out.f = -(mx * sin(yaw) + mz * cos(yaw));
        out.s = mx * cos(yaw) - mz * sin(yaw);
        const speed = min(1, l);
        out.f *= speed;
        out.s *= speed;
        // Correr solo de frente y sin pelear.
        // Se guarda aire para pelear: si no hay apuro, trota hasta reponerse.
        if (danger || (p.tired || 0) < 0.35) b.winded = false;
        else if (p.tired > 0.75) b.winded = true;
        out.sprint = sprint && !b.winded && !out.fire && !out.ads && out.f > 0.75 && !out.crouch && !out.prone;
        this.unstick(c, b, out, mx, mz);
      }
    } else {
      b.stuckAt = time;
      b.stuckX = p.x;
      b.stuckZ = p.z;
    }
    return out;
  }

  // Qué arma usa: el cohete contra vehículos (apoyo), la pistola de cerca con el rifle de cerrojo.
  weapon(c, b, t) {
    const p = c.p,
      time = this.m.time;
    const tube = p.gun === LAUNCHER ? p : c.inventory?.[LAUNCHER];
    const rockets = tubo(c) && (!tube || tube.ammo > 0 || tube.reserve > 0);
    if (b.vehicle && rockets && dist(p, b.vehicle) > 16 && (!t || dist(p, t.p) > 25)) return LAUNCHER;
    if (p.gun === LAUNCHER && time < b.rocketBack && p.reload > 0 && b.vehicle) return LAUNCHER;
    if (c.primary === SNIPER) {
      const d = t ? dist(p, t.p) : 99;
      if (d < 16 || (p.ammo === 0 && p.reserve === 0)) b.pistol = true;
      else if (d > 30 || (!t && time - (b.seenAt ?? -9) > 3)) b.pistol = false;
      return b.pistol ? c.secondary : SNIPER;
    }
    // Sin balas en el fusil y con el rival encima: pistola.
    if (p.gun === c.primary && p.ammo === 0 && p.reserve === 0) return c.secondary;
    if (p.gun === c.secondary && (c.inventory?.[c.primary]?.ammo > 0 || c.inventory?.[c.primary]?.reserve > 0 || !c.inventory?.[c.primary])) return t && dist(p, t.p) < 10 ? p.gun : c.primary;
    return p.gun === LAUNCHER || p.gun === 5 ? c.primary : p.gun;
  }

  // Cohete: adelanta al vehículo según su velocidad y la caída.
  leadRocket(c, b) {
    const p = c.p,
      v = b.vehicle,
      d = dist(p, v),
      fly = d / ROCKET.speed,
      vel = b.vehicleVel || { x: 0, z: 0 },
      lead = this.lvl.recoil < 1 ? 1 : 0.75;
    return { x: v.x + vel.x * fly * lead, y: v.y + 1.05, z: v.z + vel.z * fly * lead, vehicle: true };
  }

  // ---------- Fuego de supresión ----------
  // Un rival que se le escondió recién: decide una sola vez si lo clava ahí. Lo hacen a lo sumo dos por rival (los
  // demás avanzan), sobre todo el apoyo, y solo si las balas llegan hasta su cobertura.
  suppress(c, b, aim) {
    const p = c.p,
      l = b.lost,
      time = this.m.time;
    if (!l || p.vehicle >= 0 || !AUTO.has(p.gun) || time - l.t < 0.35 || time - l.t > 8) return (b.pin = null), false;
    const d = dist(p, l),
      W = weaponOf(p.gun, p.kit);
    if (d < 13 || d > 120) return false;
    if (b.pin?.t !== l.t) {
      const busy = this.list.filter((o) => o !== c && o.p.team === p.team && o.p.hp > 0 && o.bot.pin?.go && o.bot.pin.id === l.id && o.bot.pin.until > time).length,
        want = p.gun === LMG || p.gun === RP60 ? 0.95 : [0.4, 0.6, 0.75][LEVELS.indexOf(this.lvl)] ?? 0.6;
      b.pin = { id: l.id, t: l.t, go: busy < 2 && random() < want, until: time + (p.gun === LMG ? rand(4, 7) : rand(2, 4.5)), check: 0 };
    }
    const pin = b.pin;
    if (!pin.go || time > pin.until || p.reload > 0 || p.ammo < W.mag * 0.2) return false;
    const y = l.y + 0.95;
    if (time > pin.check) {
      pin.check = time + 0.6;
      const eye = p.y + eyeHeight(p),
        n = hypot(l.x - p.x, y - eye, l.z - p.z) || 1;
      // Lo que lo tapa tiene que estar cerca de él, no delante mío.
      if (obstacleDistance(p.x, eye, p.z, (l.x - p.x) / n, (y - eye) / n, (l.z - p.z) / n, n) < n - 4.5) return (pin.go = false);
    }
    const ph = b.phase * 9;
    aim({ x: l.x + 0.6 * sin(time * 1.3 + ph), y: y + 0.32 * sin(time * 0.9 + ph), z: l.z + 0.6 * cos(time * 1.1 + ph), pin: true });
    return true;
  }

  // ---------- Gatillo: reacción, tolerancia, ráfagas ----------
  trigger(c, b, out, at, desYaw, desPitch) {
    const p = c.p,
      lvl = this.lvl,
      time = this.m.time,
      W = weaponOf(p.gun, p.kit),
      d = hypot(at.x - p.x, at.z - p.z);
    if (time < b.fireAfter || p.reload > 0 || p.throwing > 0 || !p.ammo) return;
    // Solo si desde esta postura lo ve (si se acaba de agachar, espera a mirar de nuevo).
    // El apoyo sigue tirando un momento a donde se escondió, para que no asome.
    const pin = at.pin || !at.vehicle && !b.vis && p.gun === LMG && time - (b.seenAt ?? -9) < 1.8 && p.ammo > 25;
    if (!at.vehicle && !pin && (!b.vis || b.visKey !== stance(p))) return;
    // Apuntar: de lejos, y siempre con el rifle de cerrojo y el cohete.
    const longGun = p.gun === SNIPER || p.gun === LAUNCHER;
    out.ads = longGun || (d > (lvl.recoil > 1.2 ? 30 : 18) && !(out.f > 0.6));
    if (longGun && !p.ads) return; // la mira tiene que estar arriba
    const err = hypot(wrap(out.yaw - desYaw) * cos(desPitch), out.pitch - desPitch);
    const size = (at.vehicle ? 1.3 : 0.32) / max(d, 1);
    let tol = max(size, 0.004) * lvl.loose * (d < 10 ? 1.8 : 1);
    if (longGun) tol = max(size * 0.7, 0.003) * min(lvl.loose, 1.5);
    if (at.pin) tol = max(tol, 0.9 / max(d, 1));
    if (err > tol) return;
    // No tirar a través de un compañero.
    // Ni contra un vehículo que está en el medio: reposition() lo corre hasta tener ángulo.
    if (b.blocked || this.masked(c, b, at, d)) {
      b.strafeUntil = 0;
      return;
    }
    if (AUTO.has(p.gun)) {
      if (time < b.pauseUntil) return;
      if (b.burst <= 0) {
        if (b.burstStarted) {
          // Pausa entre ráfagas: más larga de lejos, casi nada de muy cerca.
          b.burstStarted = false;
          b.pauseUntil = time + (at.pin ? rand(0.25, 0.7) : rand(0.18, 0.45)) * (d > 50 ? 1.9 : d < 12 ? 0.35 : 1) * (lvl.recoil > 1.2 ? 0.8 : 1);
          return;
        }
        const [a, z] = lvl.burst;
        b.burst = Math.round(rand(a, z) * (p.gun === LMG ? 2.2 : 1) * (d < 12 ? 2 : d > 60 ? 0.6 : 1));
        b.burstStarted = true;
      }
      out.fire = true;
    } else {
      // Semiautomáticas, cerrojo y cohete: un tiro por vez, con una pausa humana.
      if (time < b.pauseUntil) return;
      out.fire = true;
      b.pauseUntil = time + (p.gun === SNIPER ? rand(0.35, 0.7) : p.gun === LAUNCHER ? 2 : rand(0.12, 0.3)) + 60 / W.rpm;
    }
  }
  // ¿Hay un vehículo (aliado, rival, vacío o quemado) que frena el tiro antes del blanco? skip: el que lleva
  // al blanco. armor: solo cuentan los blindados.
  carBetween(p, eye, at, skip = -1, armor = false) {
    const dx = at.x - p.x,
      dy = at.y - eye,
      dz = at.z - p.z,
      len = hypot(dx, dy, dz) || 1,
      ux = dx / len,
      uz = dz / len;
    for (const v of this.m.vehicles) {
      if (v.absent || v.id === p.vehicle || v.id === skip || (armor && v.kind !== 1)) continue;
      const rx = v.x - p.x,
        rz = v.z - p.z,
        along = rx * ux + rz * uz;
      if (along < -4 || along > len + 4 || abs(rx * uz - rz * ux) > 4.2) continue;
      if (vehicleHit(v, p.x, eye, p.z, ux, dy / len, uz, 0).t < len - 0.7) return true;
    }
    return false;
  }
  // Un compañero o un vehículo le tapan el tiro desde este punto.
  masked(c, b, at, d, from = c.p, eye = c.p.y + eyeHeight(c.p)) {
    if (this.allyInLine(c, at, d, from)) return true;
    // Con algo de margen: por el filo de una puerta o entre los caños de la jaula no se tira.
    const skip = at.vehicle ? b.vehicle?.id : (b.target?.p.vehicle ?? -1),
      sx = (-(at.z - from.z) / d) * 0.28,
      sz = ((at.x - from.x) / d) * 0.28;
    for (const [k, h] of [[0, 0], [1, 0], [-1, 0], [0, -0.35]])
      if (this.carBetween({ x: from.x + sx * k, z: from.z + sz * k, vehicle: c.p.vehicle }, eye, { x: at.x + sx * k, y: at.y + h, z: at.z + sz * k }, skip)) return true;
    return false;
  }
  // El lugar más cercano desde donde el tiro sale limpio: a los costados del que tapa.
  clearShot(c, b, at) {
    const p = c.p,
      d = hypot(at.x - p.x, at.z - p.z),
      ux = (at.x - p.x) / max(d, 1),
      uz = (at.z - p.z) / max(d, 1);
    let best = null,
      least = Infinity;
    for (const side of [2, 3.5, 5.5, 8, 11.5])
      for (const s of [-1, 1])
        for (const fwd of [0, 3, -2.5]) {
          const cost = hypot(side, fwd) + (s === b.openSide ? 0 : 0.6);
          if (cost >= least) continue;
          const x = p.x - uz * s * side + ux * fwd,
            z = p.z + ux * s * side + uz * fwd,
            y = height(x, z);
          if (abs(y - p.y) > 2.5 || blockedAt(x, z) || !lineClear(p.x, p.z, x, z)) continue;
          const D = hypot(at.x - x, at.z - z),
            eye = y + 1.55;
          if (this.masked(c, b, at, D, { x, z }, eye) || !this.visible(x, eye, z, at.x, at.y, at.z, D, at.vehicle ? 1.6 : 0.35)) continue;
          least = cost;
          best = { x, z, s };
        }
    if (best) b.openSide = best.s;
    return best;
  }
  // Con el tiro tapado no se queda tirándole al de adelante: se corre hasta tener ángulo.
  reposition(c, b, at, out, setMove) {
    const p = c.p,
      time = this.m.time,
      d = hypot(at.x - p.x, at.z - p.z);
    if (time > (b.maskAt ?? 0)) {
      b.maskAt = time + 0.15;
      b.blocked = this.masked(c, b, at, d);
      if (b.blocked) b.blockedSince ??= time;
      else if (b.blockedSince !== undefined && !b.open) b.blockedSince = undefined;
    }
    if (p.vehicle >= 0) return;
    if (b.blocked && time - b.blockedSince > 0.3 && time > (b.openAt ?? 0)) {
      b.openAt = time + 0.9;
      b.open = this.clearShot(c, b, at);
      b.openUntil = time + 3.5;
    }
    if (!b.open) return;
    // Llegó, o el que tapaba se corrió y ya salió de atrás.
    if (hypot(b.open.x - p.x, b.open.z - p.z) < 0.6 || time > b.openUntil) return (b.open = null), (b.blockedSince = undefined), void 0;
    setMove(this.route(c, b, b.open.x, b.open.z, 'open'));
    b.cover = null;
    out.prone = false;
    out.crouch = false;
  }
  allyInLine(c, at, d, from = c.p) {
    const p = c.p;
    const ux = (at.x - from.x) / d,
      uz = (at.z - from.z) / d;
    for (const o of this.m.clients.values()) {
      const q = o.p;
      if (q === p || q.team !== p.team || q.hp <= 0 || q.vehicle >= 0) continue;
      const rx = q.x - from.x,
        rz = q.z - from.z,
        along = rx * ux + rz * uz;
      if (along <= 0.3 || along >= d - 0.5) continue;
      if (abs(rx * uz - rz * ux) < 0.75) return true;
    }
    return false;
  }

  // ---------- Combate: cobertura, asomarse, moverse de costado ----------
  fightMove(c, b, t, out, setMove) {
    const p = c.p,
      lvl = this.lvl,
      time = this.m.time,
      foe = t ? t.p : b.vehicle,
      d = dist(p, foe);
    if (p.vehicle >= 0) return;
    const low = (p.hp < 38 && time - b.hurtAt < 4) || (p.wound === 2 && p.bandages > 0);
    // Bajo fuego y al descubierto: a cubrirse.
    if (!b.cover && time - b.suppressAt < 1.2 && d > 12 && random() < lvl.cover * 0.25) {
      const spot = this.findCover(c, foe.x, foe.z, 8);
      if (spot) (b.cover = spot), (b.coverSince = 0);
    }
    // Cuidando a un caído no se le va encima al rival: pelea desde donde está.
    const ideal = b.guard ? max(d, 16) : c.role === 3 ? (b.pistol ? 12 : 70) : c.role === 1 ? 16 : c.role === 2 ? 38 : 26;
    // Herido: buscar dónde cubrirse lejos del rival.
    if (low || (b.cover && p.reload > 0)) {
      if (this.takeCover(c, b, foe.x, foe.z, out, setMove, null, 12)) return;
    }
    if (this.fromWindow(c, b, foe, d, out, setMove)) return;
    const ux = (foe.x - p.x) / max(d, 1),
      uz = (foe.z - p.z) / max(d, 1);
    // Sin línea de tiro desde acá: asomarse o buscarle otro ángulo.
    if (t && !b.vis && time - b.seenAt > 0.8 && b.lost) {
      if (b.cover && dist(p, b.cover) < 0.8 && !b.peeking) {
        b.peeking = true;
        b.peekUntil = time + rand(1, 2);
        return;
      }
      if (time > b.flankUntil) {
        b.flankUntil = time + rand(2.5, 4);
        // Cada uno por su lado, para cruzar el fuego.
        b.flank = ((c.p.id + (p.squad ?? 0)) % 2 ? -1 : 1) * rand(0.35, 0.85);
        b.cover = null;
      }
      const l = b.lost,
        a = yawTo(l.x - p.x, l.z - p.z) + b.flank,
        step = min(10, dist(p, l));
      setMove(this.route(c, b, p.x - sin(a) * step, p.z - cos(a) * step, 'flank'));
      return;
    }
    // Lejos: avanzar a saltos, de cobertura en cobertura, hacia el rival.
    if (!b.cover && c.role !== 3 && d > ideal + 12 && time > b.boundAt) {
      b.boundAt = time + rand(4, 7);
      const ahead = min(16, d - ideal);
      const spot = this.findCover(c, foe.x, foe.z, 8, p.x + ux * ahead, p.z + uz * ahead);
      if (spot) (b.cover = spot), (b.coverSince = 0);
    }
    // Buscar cobertura al empezar el combate (no de muy cerca).
    if (!b.cover && d > 14 && random() < lvl.cover * 0.08 && time > b.coverAt) {
      b.coverAt = time + rand(1.5, 3);
      const spot = this.findCover(c, foe.x, foe.z, 9);
      if (spot) (b.cover = spot), (b.coverSince = 0);
    }
    if (b.cover) {
      const cd = dist(p, b.cover);
      if (cd > 0.7) {
        // Si no llega en unos segundos (algo en el medio), la deja.
        if (!b.coverSince) b.coverSince = time;
        if (time - b.coverSince > 2 + cd / 2.5) b.cover = null;
        else {
          setMove(this.route(c, b, b.cover.x, b.cover.z, 'cover'));
          return;
        }
      }
    }
    if (b.cover) {
      b.coverSince = 0;
      // En la cobertura: asomarse para tirar, agacharse entre ráfagas y para recargar.
      if (time > b.peekUntil && time > b.crouchUntil) {
        if (b.peeking) {
          b.peeking = false;
          b.crouchUntil = time + rand(0.7, 1.6);
        } else {
          b.peeking = true;
          b.peekUntil = time + rand(1.4, 3);
        }
      }
      const prone = (c.role === 3 || p.gun === LMG) && d > 35 && b.proneOK;
      out.crouch = !b.peeking || p.reload > 0 || (b.lowOK && (prone || b.cover.low));
      out.prone = prone && b.peeking && b.cover.low && p.reload <= 0;
      // Si el rival se pasó al costado de la cobertura, se va de ahí.
      if (time - b.seenAt > 4 || dist(b.cover, foe) < 5) b.cover = null;
      return;
    }
    // Sin cobertura: de cerca se mueve de costado; de lejos se planta agachado o cuerpo a tierra.
    if (time > b.strafeUntil) {
      b.strafe = random() < 0.7 ? -b.strafe : b.strafe;
      b.strafeUntil = time + rand(0.45, 1.3);
    }
    if (d < 32 && c.role !== 3) {
      const fwd = d > ideal + 6 ? 0.55 : d < ideal - 6 ? -0.5 : 0;
      const side = c.role === 2 && d > 18 ? 0 : 0.85;
      const mx = -uz * b.strafe * side + ux * fwd,
        mz = ux * b.strafe * side + uz * fwd;
      if (hypot(mx, mz) > 0.1) setMove({ x: mx, z: mz });
      out.crouch = d > 18 && b.lowOK && time < b.crouchUntil;
      if (d > 18 && b.lowOK && time > b.crouchUntil + 1.5 && random() < 0.01) b.crouchUntil = time + rand(1, 2.5);
    } else {
      if (d > ideal + 25 && c.role !== 3) setMove({ x: ux * 0.6, z: uz * 0.6 });
      out.crouch = !!b.lowOK;
      out.prone = (c.role === 3 || p.gun === LMG) && d > 40 && !!b.proneOK;
    }
  }
  // Ventana de una casa cercana: mirando al rival para tirarle, o (hide) una pieza del otro lado para
  // refugiarse. Nadie comparte ventana.
  findWindow(c, foe, radius, hide = false) {
    const p = c.p;
    let best = null,
      least = Infinity;
    const taken = new Set(this.list.filter((o) => o !== c && o.p.hp > 0 && (o.bot.house || o.bot.spot?.post)).map((o) => (o.bot.house?.post || o.bot.spot.post).id));
    for (const w of postsNear(p.x, p.z, radius)) {
      if (taken.has(w.id)) continue;
      const fx = foe.x - w.x,
        fz = foe.z - w.z,
        fd = hypot(fx, fz),
        face = (fx * w.nx + fz * w.nz) / max(fd, 1);
      if (fd < 9 || (hide ? face > -0.25 : face < 0.55) || inBase(w, 1 - p.team, 22)) continue;
      if (houseAt(foe.x, foe.z) === w.h) continue;
      const s = dist(p, w) + (hide ? 0 : (1 - face) * 12) + rand(0, 4);
      if (s < least) (least = s), (best = w);
    }
    if (!best) return null;
    const way = houseAt(p.x, p.z, p.y) === best.h ? { way: dist(p, best) } : doorFor(best.h, p.x, p.z, best.x, best.z, false);
    return way && way.way < radius * 1.9 ? { post: best, hide, way: way.way } : null;
  }
  // Pelear desde una casa: entra, se para junto a la ventana, asoma, tira y se agacha tras el antepecho.
  fromWindow(c, b, foe, d, out, setMove) {
    const p = c.p,
      time = this.m.time;
    if (!b.house) {
      if (b.guard || d < 14 || d > 130 || time < b.houseAt || c.role === 1 && b.saving >= 0) return false;
      b.houseAt = time + rand(2.5, 5);
      if (random() > this.lvl.cover * 0.75) return false;
      const w = this.findWindow(c, foe, c.role === 3 ? 26 : 19);
      if (!w) return false;
      b.house = { ...w, since: time, until: time + w.way / 3 + rand(18, 40) };
      b.cover = null;
    }
    const w = b.house.post,
      left = dist(p, w),
      fx = foe.x - w.x,
      fz = foe.z - w.z,
      fd = max(1, hypot(fx, fz));
    // La ventana dejó de servir: el rival rodeó la casa, entró o ya pasó un rato.
    if (time > b.house.until || (!b.house.hide && (fx * w.nx + fz * w.nz) / fd < 0.3) || fd < 6 || (left > 0.45 && time - b.house.since > 5 + b.house.way / 2)) {
      b.house = null;
      b.houseAt = time + rand(6, 12);
      return false;
    }
    if (left > 0.4) {
      setMove(this.route(c, b, w.x, w.z, 'ventana' + w.id));
      return true;
    }
    if (time > b.peekUntil && time > b.crouchUntil) {
      if (b.peeking) (b.peeking = false), (b.crouchUntil = time + rand(0.8, 2));
      else (b.peeking = true), (b.peekUntil = time + rand(1.6, 3.4));
    }
    out.crouch = b.house.hide || !b.peeking || p.reload > 0 || time - b.hurtAt < 0.7;
    return true;
  }
  // Busca un lugar detrás de algo sólido, del lado contrario al rival.
  findCover(c, fx, fz, radius, ox = c.p.x, oz = c.p.z) {
    const p = c.p,
      list = coversNear(ox, oz, radius);
    // Un vehículo propio parado (o un resto) tapa tan bien como un muro.
    for (const v of this.m.vehicles)
      if (abs(v.speed || 0) < 0.6 && (v.team === p.team || v.hp <= 0) && (v.kind === 1 || v.hp > 0) && hypot(v.x - ox, v.z - oz) < radius + 3) {
        const k = kindOf(v),
          cs = abs(cos(v.yaw)),
          sn = abs(sin(v.yaw));
        list.push({ x: v.x, z: v.z, w: 2 * (k.w * cs + k.d * sn), d: 2 * (k.w * sn + k.d * cs), navTop: 1.5, car: true });
      }
    if (!list.length) return null;
    list.sort((a, b) => hypot(a.x - ox, a.z - oz) - hypot(b.x - ox, b.z - oz));
    let tests = 0;
    for (const s of list) {
      if (tests >= 4) break;
      let ux = s.x - fx,
        uz = s.z - fz;
      const l = hypot(ux, uz) || 1;
      ux /= l;
      uz /= l;
      const reach = abs(ux) * s.w * 0.5 + abs(uz) * s.d * 0.5 + 0.75;
      const x = s.x + ux * reach,
        z = s.z + uz * reach;
      if (hypot(x - ox, z - oz) > radius + 2 || blockedAt(x, z) || inBase({ x, z }, 1 - p.team, 22)) continue;
      tests++;
      const y = height(x, z),
        d = hypot(x - fx, z - fz);
      if (d < 4) continue;
      // Cubre al agacharse: el rival (de pie) no ve la cabeza agachada.
      const fy = height(fx, fz) + 1.5;
      if (s.car || !this.visible(fx, fy, fz, x, y + 1.0, z, d, 0.4))
        return { x, z, low: s.navTop < 1.6, solid: s };
    }
    return null;
  }
  takeCover(c, b, fx, fz, out, setMove, setLook, radius = 10) {
    const p = c.p,
      time = this.m.time;
    // Lastimado o con un blindado encima, una casa a mano es el mejor refugio.
    if (!b.guard && !b.house && time > (b.hideAt ?? 0)) {
      b.hideAt = time + 3.5;
      const w = random() < 0.7 && this.findWindow(c, { x: fx, z: fz }, 15, true);
      if (w) (b.house = { ...w, since: time, until: time + w.way / 3 + rand(7, 14) }), (b.cover = null);
    }
    if (b.house && !b.guard && this.fromWindow(c, b, { x: fx, z: fz }, 99, out, setMove)) {
      if (setLook) setLook({ yaw: yawTo(fx - p.x, fz - p.z), pitch: 0 });
      return true;
    }
    if ((!b.cover || dist(b.cover, { x: fx, z: fz }) < 5) && time > b.coverAt) {
      b.coverAt = time + 1.2;
      b.cover = this.findCover(c, fx, fz, radius);
      b.coverSince = 0;
    }
    if (!b.cover) {
      // Nada cerca: alejarse del rival hacia la base propia, de costado.
      const base = bases[p.team],
        ax = p.x - fx,
        az = p.z - fz,
        l = hypot(ax, az) || 1;
      setMove({ x: (ax / l) * 0.7 + (base.x - p.x > 0 ? 0.3 : -0.3), z: (az / l) * 0.7 });
      return false;
    }
    if (dist(p, b.cover) > 0.7) setMove(this.route(c, b, b.cover.x, b.cover.z, 'cover'));
    else out.crouch = true;
    if (setLook) setLook({ yaw: yawTo(fx - p.x, fz - p.z), pitch: 0 });
    return true;
  }

  // ---------- Granadas ----------
  maybeGrenade(c, b, tx, ty, tz, visible) {
    const p = c.p,
      lvl = this.lvl,
      time = this.m.time;
    if (b.nade || p.grenades <= 0 || time < b.nadeAt || p.vehicle >= 0 || p.reload > 0 || p.throwing > 0) return;
    b.nadeAt = time + rand(1.6, 2.6);
    const d = hypot(tx - p.x, tz - p.z);
    if (d < 10 || d > 34) return;
    // A quien se esconde detrás de algo, o a varios juntos.
    const hidden = !visible && time - (b.lost?.t ?? -9) < 4;
    let crowd = 0;
    for (const o of this.m.clients.values()) if (o.p.team !== p.team && o.p.hp > 0 && hypot(o.p.x - tx, o.p.z - tz) < 6) crowd++;
    const target = visible ? b.target?.p : null;
    const still = target && (target.crouch || target.prone || !target.moving);
    const covered = visible && b.part === 'h';
    if (!(hidden || covered || crowd >= 2 || (still && random() < 0.5))) return;
    if (random() > lvl.nade) return;
    const plan = this.planThrow(c, tx, ty, tz);
    if (plan) b.nade = { ...plan, at: time + rand(0.22, 0.4) };
  }
  planThrow(c, tx, ty, tz) {
    const p = c.p,
      yaw = yawTo(tx - p.x, tz - p.z),
      d = hypot(tx - p.x, tz - p.z),
      y0 = p.y + eyeHeight(p) - 0.1;
    let pitch = 0,
      gap = Infinity;
    const want = d * 0.82;
    for (let a = -0.3; a <= 0.85; a += 0.05) {
      const vh = GRENADE.speed * cos(a),
        vy = GRENADE.speed * sin(a) + 2.6,
        disc = vy * vy + 19.6 * (y0 - ty);
      if (disc < 0) continue;
      const land = vh * ((vy + sqrt(disc)) / 9.8);
      if (abs(land - want) < gap) (gap = abs(land - want)), (pitch = a);
    }
    // Se simula el tiro con la física real para no tirarla contra una pared.
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    const reach = max(0, min(0.5, obstacleDistance(p.x, y0, p.z, dx, dy, dz, 0.6) - 0.1));
    const g = { x: p.x + dx * reach, y: y0 + dy * reach, z: p.z + dz * reach, vx: dx * GRENADE.speed, vy: dy * GRENADE.speed + 2.6, vz: dz * GRENADE.speed };
    for (let t = 0; t < GRENADE.fuse; t += DT) stepGrenade(g, DT, this.m.vehicles);
    const miss = hypot(g.x - tx, g.z - tz);
    if (miss > 4.5 + d * 0.08 || hypot(g.x - p.x, g.z - p.z) < GRENADE.radius + 1) return null;
    for (const o of this.m.clients.values())
      if (o.p.team === p.team && o.p.hp > 0 && hypot(o.p.x - g.x, o.p.z - g.z) < GRENADE.radius - 1) return null;
    return { yaw, pitch };
  }
  // Un vehículo rival que se le viene encima: saltar al costado (los novatos lo ven tarde).
  carDanger(c, b) {
    const p = c.p;
    for (const v of this.m.vehicles) {
      if (v.hp <= 0 || v.team === p.team || abs(v.speed) < 3) continue;
      const s = v.speed > 0 ? 1 : -1,
        fx = -sin(v.yaw) * s,
        fz = -cos(v.yaw) * s,
        rx = p.x - v.x,
        rz = p.z - v.z,
        along = rx * fx + rz * fz,
        side = rx * fz - rz * fx;
      if (along < 0 || along > 4 + abs(v.speed) * (0.35 + this.lvl.dodge) || abs(side) > kindOf(v).w + 1.1) continue;
      const k = side >= 0 ? 1 : -1;
      b.cover = null;
      return { x: fz * k + fx * 0.2, z: -fx * k + fz * 0.2 };
    }
    return null;
  }
  grenadeDanger(c, b) {
    const p = c.p;
    for (const g of this.m.grenades) {
      if (g.fuse > 2.7) continue;
      const d = hypot(g.x - p.x, g.z - p.z);
      if (d > GRENADE.radius + 1.5) continue;
      if (!b.dodged.has(g.id)) {
        b.dodged.add(g.id);
        if (random() < this.lvl.dodge) b.dodge = g.id;
      }
      if (b.dodge !== g.id) continue;
      b.cover = null;
      const l = d || 1;
      return { x: (p.x - g.x) / l, z: (p.z - g.z) / l };
    }
    return null;
  }

  // ---------- Objetivo: ir a la zona, tomarla y sostenerla ----------
  duty(c, b) {
    // Médico: compañeros caídos para reanimar. Cada caído lo atiende un solo médico, el que llega
    // antes, y las personas tienen prioridad: se las va a buscar desde más lejos.
    if (c.role !== 1) return null;
    const p = c.p;
    let best = null,
      bd = 34;
    for (const o of this.m.clients.values()) {
      const q = o.p;
      if (q === p || q.team !== p.team || q.vehicle >= 0) continue;
      if (q.hp <= 0) {
        if (!q.down || q.blown || q.respawn < 1.7) continue;
        const d = dist(p, q),
          reach = o.bot ? 38 : 85;
        // ¿Llega antes de que se desangre? (corre a unos 6 m/s y reanimar lleva su tiempo)
        if (d > reach || d / 6 > q.respawn + (q.hauled ? 6 : 0) || this.medicFor(o) !== c) continue;
        const score = d - (o.bot ? 0 : 60);
        if (score < bd) (bd = score), (best = q);
        continue;
      }
      // Después, heridos cerca (la curación es a 6 m sin que reciban fuego).
      const d = dist(p, q) + 12;
      if ((q.hp > 55 && !(q.wound && p.bandages)) || d > 26) continue;
      if (d < bd) (bd = d), (best = q);
    }
    return best;
  }
  // Médico bot más cercano a un caído, que esté en condiciones de ir.
  medicFor(o) {
    let best = null,
      least = 90;
    for (const c of this.m.clients.values()) {
      if (!c.bot || c.role !== 1 || c.p.hp <= 0 || c.p.team !== o.p.team || c.p.vehicle >= 0 || c.p.ko > 0) continue;
      const d = dist(c.p, o.p) - (c.bot.saving === o.p.id ? 10 : 0); // el que ya va, sigue
      if (d < least) (least = d), (best = c);
    }
    return best;
  }
  // ¿El caído quedó en la línea de tiro de alguien del otro bando?
  exposed(q) {
    for (const o of this.m.clients.values()) {
      const e = o.p;
      if (e.team === q.team || e.hp <= 0 || e.ko > 0) continue;
      const d = dist(e, q);
      if (d > 3 && d < 95 && this.visible(e.x, e.y + eyeHeight(e), e.z, q.x, q.y + 0.45, q.z, d, 0.4)) return e;
    }
    return null;
  }
  // Rescate: el médico va a reanimar aunque haya tiros si el rival no lo tiene encima, y cualquier
  // compañero cercano arrastra a cubierto al que quedó en la línea de tiro. Devuelve si se ocupa.
  rescue(c, b, out, setMove, setLook, setSprint) {
    const m = this.m,
      p = c.p,
      time = m.time;
    b.saving = -1;
    b.guard = null;
    if (p.vehicle >= 0 || p.ko > 0 || p.reload > 0) return false;
    const foe = b.target?.p,
      near = foe ? dist(p, foe) : 999;
    if (!p.drag) {
      if (c.role === 1) {
        const q = this.duty(c, b);
        if (!q || q.hp > 0) return false;
        b.saving = q.id;
        // Primero el peligro: con un rival a la vista lo enfrenta sin alejarse del caído, y si le
        // tiran sin ver de dónde se cubre y lo busca. Va cuando está despejado o ya no queda tiempo.
        const spare = q.respawn - (dist(p, q) / 6 + MEDIC.revive + 1.2),
          fresh = foe && time - (b.seenAt ?? -9) < 2.2;
        if (fresh && (spare > 0 || near < 18)) return (b.guard = q), false;
        const hot = time - max(b.suppressAt, b.hurtAt) < 1.8;
        if (spare > 2) {
          // Antes de salir al descubierto mira de dónde le tiraron al compañero.
          if (dist(p, q) < 30 && b.scout?.id !== q.id) b.scout = { id: q.id, foe: this.exposed(q), until: time + 2.4 };
          const from = hot && b.alert ? b.alert : b.scout?.id === q.id && b.scout.foe?.hp > 0 && time < b.scout.until ? b.scout.foe : null;
          if (from) {
            b.guard = q;
            this.takeCover(c, b, from.x, from.z, out, setMove, setLook, 8);
            setLook({ yaw: yawTo(from.x - p.x, from.z - p.z), pitch: 0 });
            return true;
          }
        }
      } else {
        // Los demás: solo si está al lado, expuesto, y no viene ya un médico pegado.
        if (near < 22 || time < (b.haulNext ?? 0)) return false;
        let mate = null;
        for (const o of m.clients.values()) {
          const q = o.p;
          if (q === p || q.team !== p.team || q.hp > 0 || !q.down || q.blown || q.hauled || q.vehicle >= 0 || q.respawn < 5 || b.hauled === o.downAt) continue;
          const d = dist(p, q);
          if (d < (o.bot ? 9 : 26) && (!mate || d < dist(p, mate.p)) && this.closest(o) === c) mate = o;
        }
        if (!mate) return false;
        const q = mate.p,
          doc = this.medicFor(mate);
        if (doc && dist(doc.p, q) < 5) return false;
        if (time >= (b.checkAt ?? 0)) (b.checkAt = time + 0.5), (b.danger = this.exposed(q));
        const e = b.danger;
        if (!e) return false;
        b.saving = q.id;
        if (dist(p, q) > 1.5) {
          setMove(this.route(c, b, q.x, q.z, 'rescate' + q.id));
          setSprint(dist(p, q) > 5);
          this.lookAround(c, b, setLook, b.alert);
          return true;
        }
        b.hauled = mate.downAt;
        b.shelter = this.findCover(c, e.x, e.z, 14, q.x, q.z);
        if (!b.shelter) {
          // Sin cobertura a mano: al menos lo aleja del que tira.
          const l = dist(e, q) || 1;
          b.shelter = { x: q.x + ((q.x - e.x) / l) * 9, z: q.z + ((q.z - e.z) / l) * 9 };
        }
        out.drag = true;
        b.haulEnd = time + 9;
        b.haulNext = time + 12;
        return true;
      }
    }
    this.objective(c, b, out, setMove, setLook, setSprint);
    return true;
  }
  // Bot que no es médico más cercano a un caído: así no van todos.
  closest(o) {
    let best = null,
      least = 30;
    for (const c of this.m.clients.values()) {
      if (!c.bot || c.role === 1 || c.p.hp <= 0 || c.p.ko > 0 || c.p.team !== o.p.team || c.p.vehicle >= 0 || c.p.drag) continue;
      const d = dist(c.p, o.p);
      if (d < least) (least = d), (best = c);
    }
    return best;
  }
  objective(c, b, out, setMove, setLook, setSprint) {
    const m = this.m,
      p = c.p,
      time = m.time;
    // Llevando a un caído: hasta la cobertura, y ahí lo suelta.
    if (p.drag) {
      const s = b.shelter;
      if (!s || dist(p, s) < 0.8 || time > (b.haulEnd ?? 0)) out.drag = true;
      else setMove(this.route(c, b, s.x, s.z, 'cubierto'));
      setSprint(false);
      this.lookAround(c, b, setLook, b.alert);
      return;
    }
    // Médico: reanimar primero.
    const down = this.duty(c, b);
    if (down) {
      const d = dist(p, down);
      if (d > (down.hp > 0 && !(down.wound && p.bandages) ? 3.5 : 1.5)) {
        setMove(this.route(c, b, down.x, down.z, 'revive' + down.id));
        setSprint(d > 8);
      } else {
        out.crouch = true;
        // Caído a la vista del rival: primero lo arrastra a cubierto, después lo levanta.
        const mate = m.clients.get(down.id),
          foe = this.exposed(down);
        if (down.hp <= 0 && !p.drag && foe && b.hauled !== mate?.downAt && dist(p, down) < 1.8 && !(down.revive > 0)) {
          b.hauled = mate.downAt; // un solo intento por caída
          const y = height(down.x, down.z) + 0.6,
            d = dist(foe, down);
          if (d > 4 && this.visible(foe.x, height(foe.x, foe.z) + 1.5, foe.z, down.x, y, down.z, d, 0.4)) {
            b.shelter = this.findCover(c, foe.x, foe.z, 14, down.x, down.z);
            if (b.shelter) (out.drag = true), (b.haulEnd = time + 8);
          }
        }
        // Mantiene apretado REANIMAR hasta levantarlo.
        if (down.hp <= 0 && !out.drag) out.revive = true;
      }
      this.lookAround(c, b, setLook, b.alert);
      return;
    }
    if (b.site && this.doSite(c, b, out, setMove, setLook, setSprint)) return;
    // Recién peleó desde una ventana: aguanta ahí un rato, vigilando, antes de volver a salir.
    if (b.house) {
      const w = b.house.post;
      if (time < b.house.until && time - max(b.seenAt ?? -9, b.suppressAt, b.hurtAt) < 9 && dist(p, w) < 0.6) {
        out.crouch = b.house.hide || time - max(b.suppressAt, b.hurtAt) < 1.5;
        setLook({ yaw: yawTo(w.nx, w.nz) + 0.55 * sin(time * 0.8 + b.phase * 9), pitch: -0.03 });
        return;
      }
      b.house = null;
    }
    const plan = this.plans[p.team].get(p.squad ?? 0);
    let goal;
    if (plan === -1 || plan === undefined) {
      // Escuadrón del jugador lejos de las zonas: seguirlo.
      const h = [...m.clients.values()].find((o) => !o.bot && o.p.team === p.team && o.p.squad === p.squad)?.p;
      goal = h && h.hp > 0 ? { x: h.x, z: h.z, key: 'follow', radius: 7 } : { x: points[1].x, z: points[1].z, key: 'p1', radius: 10 };
    } else {
      const spot = this.holdSpot(c, b, plan);
      goal = { x: spot.x, z: spot.z, key: 'p' + plan + ':' + spot.i, radius: spot.post ? 0.4 : 1.2, point: plan, cover: spot.cover, post: spot.post };
    }
    const d = hypot(goal.x - p.x, goal.z - p.z);
    const alert = b.alert && time - b.alert.t < 3.5 ? b.alert : null;
    if (d > goal.radius) {
      const via = this.detour(c, b, goal);
      setMove(via ? this.route(c, b, via.x, via.z, 'por' + b.viaKey + b.vias.length) : this.route(c, b, goal.x, goal.z, goal.key));
      setSprint(!alert && d > 14 && time - b.hurtAt > 3);
      if (alert) this.lookAround(c, b, setLook, alert);
      else if (time > b.glanceAt) {
        // Mirar un poco a los costados al avanzar.
        b.glanceAt = time + rand(2.5, 5.5);
        b.glance = random() < 0.45 ? rand(-0.8, 0.8) : 0;
        b.glanceUntil = time + rand(0.5, 1.1);
      }
      if (!alert && b.glance && time < b.glanceUntil && d > 8) {
        const to = via || goal,
          yaw = atan2(-(to.x - p.x), -(to.z - p.z)) + b.glance;
        setLook({ yaw, pitch: -0.03 });
      }
      return;
    }
    // En una ventana: parado, barriendo la calle; se agacha si le tiran.
    if (goal.post) {
      out.crouch = time - max(b.suppressAt, b.hurtAt) < 1.6;
      setLook(alert ? { yaw: yawTo(alert.x - p.x, alert.z - p.z), pitch: 0 } : { yaw: yawTo(goal.post.nx, goal.post.nz) + 0.6 * sin(time * 0.6 + b.phase * 9), pitch: -0.03 });
      if (time > b.holdAt) (b.holdAt = time + rand(20, 40)), random() < 0.5 && (b.spot = null);
      return;
    }
    // En el lugar: agachado detrás de la cobertura, vigilando hacia donde viene el rival.
    out.crouch = goal.cover || c.role === 2 || c.role === 3;
    out.prone = c.role === 3 && !alert;
    this.lookAround(c, b, setLook, alert, goal.point);
    // Cada tanto cambia de lugar dentro de la zona.
    if (time > b.holdAt) {
      b.holdAt = time + rand(14, 30);
      if (b.spot !== null && random() < 0.5) b.spot = null;
    }
  }
  lookAround(c, b, setLook, alert, point) {
    const p = c.p,
      time = this.m.time;
    if (alert) {
      setLook({ yaw: yawTo(alert.x - p.x, alert.z - p.z), pitch: 0 });
      return;
    }
    // Hacia la base rival o la zona, barriendo de un lado a otro.
    const foe = bases[1 - p.team];
    let yaw = yawTo(foe.x - p.x, foe.z - p.z);
    if (point !== undefined) {
      const at = points[point];
      if (hypot(at.x - p.x, at.z - p.z) > 9) yaw = yawTo(at.x - p.x, at.z - p.z);
    }
    yaw += 0.75 * sin(time * 0.55 + b.phase * 9) + 0.25 * sin(time * 1.3 + b.phase * 4);
    setLook({ yaw, pitch: -0.02 });
  }
  // Lugares para sostener una zona: detrás de algo, del lado propio; si no hay, en el pasto.
  holdSpot(c, b, i) {
    const p = c.p;
    if (b.spot && b.spot.point === i) return b.spot;
    const k = i * 2 + p.team;
    if (!this.spots.has(k)) {
      const at = points[i],
        foe = bases[1 - p.team],
        ux = at.x - foe.x,
        uz = at.z - foe.z,
        ul = hypot(ux, uz);
      const list = [];
      for (const s of coversNear(at.x, at.z, CAPTURE_RADIUS - 3)) {
        const reach = (abs(ux / ul) * s.w + abs(uz / ul) * s.d) * 0.5 + 0.75;
        const x = s.x + (ux / ul) * reach,
          z = s.z + (uz / ul) * reach;
        if (hypot(x - at.x, z - at.z) > CAPTURE_RADIUS - 2 || blockedAt(x, z)) continue;
        list.push({ x, z, cover: true, point: i });
      }
      // Ventanas de las casas que dan a la zona; las de adentro del círculo también la toman.
      for (const w of postsNear(at.x, at.z, CAPTURE_RADIUS + 14)) {
        const d = hypot(w.x - at.x, w.z - at.z),
          within = d < CAPTURE_RADIUS - 1;
        if (within ? w.nx * ux + w.nz * uz > 0.75 * ul : (w.nx * (at.x - w.x) + w.nz * (at.z - w.z)) / max(d, 1) < 0.5) continue;
        list.push({ x: w.x, z: w.z, cover: true, point: i, post: w, watch: !within });
      }
      // Sin cobertura alcanza: lugares abiertos repartidos en el círculo.
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * 2 * PI,
          f = nearestFree(at.x + cos(a) * 8, at.z + sin(a) * 8, 2);
        if (f && hypot(f.x - at.x, f.z - at.z) < CAPTURE_RADIUS - 2) list.push({ x: f.x, z: f.z, cover: false, point: i });
      }
      list.forEach((s, j) => (s.i = j));
      this.spots.set(k, list);
    }
    const list = this.spots.get(k);
    // El tirador vigila desde lejos, del lado propio.
    if (c.role === 3) b.spot = this.overwatch(c, i) || list.find((s) => !s.watch) || list[0];
    else {
      const taken = new Set(this.list.filter((o) => o !== c && o.bot.spot?.point === i).map((o) => o.bot.spot.i));
      // Desde afuera del círculo vigila el apoyo y, a veces, algún asalto: alguien tiene que tomarla.
      const watch = c.role === 2 ? random() < 0.5 : c.role === 0 && random() < 0.18;
      let free = list.filter((s) => !taken.has(s.i) && !s.watch);
      const high = list.filter((s) => s.watch && !taken.has(s.i));
      if (watch && high.length) free = high;
      const pool = free.length ? free : list;
      const covered = pool.filter((s) => s.cover);
      const pick = (covered.length && random() < 0.8 ? covered : pool)[(random() * (covered.length && random() < 0.8 ? covered.length : pool.length)) | 0];
      b.spot = pick || { x: points[i].x, z: points[i].z, cover: false, point: i, i: -1 };
    }
    return b.spot;
  }
  overwatch(c, i) {
    const p = c.p,
      at = points[i],
      own = bases[p.team],
      ax = own.x - at.x,
      az = own.z - at.z,
      al = hypot(ax, az);
    // Primero, una ventana con vista a la zona.
    if (random() < 0.6) {
      const eye = (w) => this.visible(w.x, w.h.y + 1.6, w.z, at.x, height(at.x, at.z) + 1.2, at.z, hypot(w.x - at.x, w.z - at.z), 1.5);
      const list = postsNear(at.x, at.z, 75).filter((w) => {
        const d = hypot(w.x - at.x, w.z - at.z);
        return d > 24 && (w.nx * (at.x - w.x) + w.nz * (at.z - w.z)) / d > 0.6 && (w.x - at.x) * ax + (w.z - at.z) * az > 0;
      });
      for (let k = 0; k < 4 && list.length; k++) {
        const w = list.splice((random() * list.length) | 0, 1)[0];
        if (eye(w)) return { x: w.x, z: w.z, cover: true, point: i, i: -3 - w.id, post: w };
      }
    }
    for (let tries = 0; tries < 6; tries++) {
      const a = atan2(az, ax) + rand(-0.6, 0.6),
        r = rand(45, 70),
        f = nearestFree(at.x + cos(a) * r, at.z + sin(a) * r, 3);
      if (!f) continue;
      const y = height(f.x, f.z) + 1.08,
        d = hypot(f.x - at.x, f.z - at.z);
      if (this.visible(f.x, y, f.z, at.x, height(at.x, at.z) + 1.2, at.z, d, 1.5)) return { x: f.x, z: f.z, cover: false, point: i, i: -2 };
    }
    void al;
    return null;
  }

  // ---------- Vehículos ----------
  // Caminar hasta el vehículo asignado y subir (el tirador espera a que suba el chofer).
  board(c, b, out, setMove, setLook, setSprint) {
    const m = this.m,
      p = c.p,
      time = m.time,
      r = b.ride,
      v = m.vehicles[r.id];
    const taken = v && v.seats[r.seat] !== null && v.seats[r.seat] !== p.id;
    if (!r.limit) r.limit = 12 + dist(p, v) / 4.5;
    if (!v || v.hp <= 0 || !mayBoard(p, v) || time - r.at > r.limit || (taken && !v.seats.includes(null)) || abs(v.speed) > 4) {
      b.ride = null;
      return false;
    }
    // Va hasta el costado de su asiento, se frena mirando al vehículo y recién ahí sube.
    const k = kindOf(v),
      [seat, back] = v.kind ? [r.seat ? 1 : -1, r.seat ? 0.8 : -0.8] : seatAt(r.seat, v),
      side = seat < 0 || (!seat && (p.x - v.x) * cos(v.yaw) - (p.z - v.z) * sin(v.yaw) < 0) ? -1 : 1,
      lx = side * (k.w + 0.78),
      lz = clamp(back, -k.d + 0.4, k.d - 0.4),
      x = v.x + lx * cos(v.yaw) + lz * sin(v.yaw),
      z = v.z - lx * sin(v.yaw) + lz * cos(v.yaw),
      d = hypot(x - p.x, z - p.z),
      face = { yaw: yawTo(v.x - p.x, v.z - p.z), pitch: -0.08 };
    if (dist(p, v) > k.use - 0.4) b.boardNear = 0;
    else b.boardNear ||= time;
    if (d > 0.75 && !(b.boardNear && time - b.boardNear > 3.5)) {
      // De lejos por el camino; los últimos metros derecho a la puerta (aroundCars rodea la carrocería).
      setMove(d > 7 ? this.route(c, b, x, z, 'ride' + v.id + ':' + r.seat) : { x: ((x - p.x) / d) * min(1, d / 1.6 + 0.3), z: ((z - p.z) / d) * min(1, d / 1.6 + 0.3) });
      setSprint(d > 9);
      if (d < 1.6) setLook(face);
      return true;
    }
    setLook(face);
    if (r.seat >= 1 && v.seats[0] === null && time - r.at < 14) return true;
    out.use = true;
    return true;
  }
  // ¿Se baja el acompañante? Cuando el vehículo frena cerca de la zona, se queda sin chofer o
  // está por explotar.
  leaveRide(c, b) {
    const m = this.m,
      p = c.p,
      time = m.time,
      v = m.vehicles[p.vehicle];
    if (!v) return false;
    // Con una persona arriba el bot la acompaña hasta el final, esté como esté el vehículo.
    if (v.seats.some((id) => id !== null && m.clients.has(id) && !m.clients.get(id).bot)) return (b.stopAt = 0), false;
    const slow = abs(v.speed) < 1;
    // El artillero se queda en su puesto mientras la camioneta aguante o tenga a quién tirarle.
    if (mans(p)) {
      if (v.hp < kindOf(v).hp * 0.25) return abs(v.speed) < 5;
      if (v.seats[0] !== null || !slow || b.target || b.vehicle) return (b.stopAt = 0), false;
      b.stopAt ||= time;
      return time - b.stopAt > 9;
    }
    if (!slow) {
      b.stopAt = 0;
      return abs(v.speed) < 5 && v.hp < kindOf(v).hp * 0.3;
    }
    if (!b.stopAt) b.stopAt = time;
    const still = time - b.stopAt,
      driver = m.clients.get(v.seats[0]),
      zone = points.some((at) => dist(v, at) < CAPTURE_RADIUS + 26);
    if (!driver || driver === c) return still > 0.4;
    if (v.hp < kindOf(v).hp * 0.3) return true;
    // En el blindado el acompañante no tira: baja apenas paran en la zona.
    return zone && still > (driver.bot ? 0.8 : 2.5);
  }
  // Manejo, reparo y torreta: en crew.js.
  nearestPoint(p) {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (dist(p, points[i]) < dist(p, points[best])) best = i;
    return best;
  }
  // Camino para vehículos: grilla más ancha, atajos en línea recta y rehace el camino cada tanto.
  carRoute(c, b, v, x, z, mode) {
    const time = this.m.time;
    const stale = !b.carPath || b.carPathV !== parkedAt || hypot(b.carGX - x, b.carGZ - z) > 8 || time - b.carPathAt > 14;
    if (stale && this.paths > 0 && time - (b.carPathAt || -99) > 1) {
      this.paths--;
      b.carPath = findPath(v.x, v.z, x, z, v.team, 12000, mode);
      b.carI = 0;
      b.carPathAt = time;
      b.carPathV = parkedAt;
      b.carGX = x;
      b.carGZ = z;
    }
    const path = b.carPath;
    if (!path) return { x, z };
    while (b.carI < path.length - 1 && hypot(path[b.carI].x - v.x, path[b.carI].z - v.z) < 5) b.carI++;
    // Mirar más adelante cuanto más rápido va.
    const ahead = 7 + abs(v.speed) * 0.6;
    let j = b.carI;
    while (j < path.length - 1 && hypot(path[j].x - v.x, path[j].z - v.z) < ahead && this.carLine(v.x, v.z, path[j + 1].x, path[j + 1].z, mode)) j++;
    if (hypot(path[b.carI].x - v.x, path[b.carI].z - v.z) > 22) b.carPathAt = -99;
    if (path.leg && b.carI > path.length - 22) b.carPathAt = min(b.carPathAt, time - 15);
    return j === path.length - 1 && !path.leg && hypot(x - v.x, z - v.z) < ahead ? { x, z } : path[j];
  }
  carLine(ax, az, bx, bz, mode) {
    const d = hypot(bx - ax, bz - az),
      n = max(1, Math.ceil(d / 1.5));
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n,
        z = az + ((bz - az) * i) / n;
      // Pegado a un resto se puede salir; lo que no vale es pasarle por encima más adelante.
      if (!carFree(x, z, mode) || ((d * i) / n > 3.5 && parkedOn(x, z, mode))) return false;
    }
    return true;
  }
  // ---------- Caminar: A* + atajos + destrabarse ----------
  route(c, b, x, z, key) {
    const p = c.p,
      time = this.m.time;
    // Entrar, salir o moverse dentro de una casa: por la puerta y esquivando los muebles.
    const here = houseAt(p.x, p.z, p.y),
      there = houseAt(x, z);
    b.indoors = !!here;
    if (here || there) {
      const go = (h, gx, gz) => {
        const n = stepIn(h, p.x, p.z, gx, gz);
        if (!n) return null;
        const l = hypot(n.x - p.x, n.z - p.z),
          k = min(1, n.left / 1.2 + 0.4) / max(l, 1e-3);
        return { x: (n.x - p.x) * k, z: (n.z - p.z) * k };
      };
      let step = null;
      if (here && here === there) step = go(here, x, z);
      else if (here) {
        const key2 = here.x + key;
        if (b.exitKey !== key2) (b.exitKey = key2), (b.exit = doorFor(here, p.x, p.z, x, z, true)?.door);
        if (b.exit) step = go(here, b.exit.ox, b.exit.oz);
      } else {
        const key2 = there.x + key;
        if (b.enterKey !== key2) (b.enterKey = key2), (b.enter = doorFor(there, p.x, p.z, x, z, false)?.door);
        if (b.enter) {
          const e = b.enter;
          if (hypot(p.x - e.ox, p.z - e.oz) < 0.7) step = go(there, x, z);
          else (x = e.ox), (z = e.oz);
        }
      }
      if (step) return step;
    }
    const far = hypot(x - p.x, z - p.z);
    // Cerca y sin nada en el medio: derecho, sin buscar camino.
    if (far < 20) {
      if (time >= b.directAt || b.directKey !== key) {
        b.directAt = time + 0.4;
        b.directKey = key;
        b.direct = lineClear(p.x, p.z, x, z, true);
      }
      if (b.direct) {
        const k = min(1, far / 1.5 + 0.35) / max(far, 1e-3);
        return { x: (x - p.x) * k, z: (z - p.z) * k };
      }
    }
    const stale = !b.path || b.goalKey !== key || hypot(b.goalX - x, b.goalZ - z) > 4 + far * 0.15 || time - b.pathAt > 9;
    if (stale && this.paths > 0 && time - b.pathAt > 0.8) {
      this.paths--;
      b.path = findPath(p.x, p.z, x, z, p.team, 9000);
      b.pathI = 0;
      b.pathAt = time;
      b.goalKey = key;
      b.goalX = x;
      b.goalZ = z;
      b.skipAt = 0;
    }
    if (!b.path || b.goalKey !== key) return { x: x - p.x, z: z - p.z };
    const path = b.path;
    // Atajo: el punto más lejano del camino al que se llega en línea recta.
    if (time >= b.skipAt) {
      b.skipAt = time + 0.35;
      for (let j = min(path.length - 1, b.pathI + 7); j > b.pathI; j--)
        if (!path[j].low && hypot(path[j].x - p.x, path[j].z - p.z) < 14 && lineClear(p.x, p.z, path[j].x, path[j].z, true)) {
          b.pathI = j;
          break;
        }
    }
    let w = path[b.pathI];
    while (b.pathI < path.length - 1 && hypot(w.x - p.x, w.z - p.z) < 1.1) w = path[++b.pathI];
    // Se fue muy lejos del camino (lo empujaron, esquivó): rehacerlo.
    if (hypot(w.x - p.x, w.z - p.z) > 16) b.pathAt = min(b.pathAt, time - 9);
    if (path.leg && b.pathI > path.length - 8) b.pathAt = min(b.pathAt, time - 9.1);
    const last = !path.leg && b.pathI === path.length - 1;
    const wx = last ? x : w.x,
      wz = last ? z : w.z;
    const l = hypot(wx - p.x, wz - p.z);
    return { x: (wx - p.x) / max(l, 1e-3) * min(1, l / 1.5 + 0.35), z: (wz - p.z) / max(l, 1e-3) * min(1, l / 1.5 + 0.35) };
  }
  unstick(c, b, out, mx, mz) {
    const p = c.p,
      time = this.m.time;
    // Saltar lo bajo que tiene adelante.
    const ahead = blockedAt(p.x + mx * 0.95, p.z + mz * 0.95);
    if (ahead && ahead.navLow && !b.indoors && ahead.kind !== 'housefloor' && p.ground && !out.crouch && !out.prone && out.f > 0.3) out.jump = true;
    if (time < b.unstickUntil) {
      const yaw = out.yaw;
      out.f = -(b.ux * sin(yaw) + b.uz * cos(yaw));
      out.s = b.ux * cos(yaw) - b.uz * sin(yaw);
      out.sprint = false;
      return;
    }
    if (time - b.stuckAt < 1) return;
    const moved = hypot(p.x - b.stuckX, p.z - b.stuckZ);
    b.stuckAt = time;
    b.stuckX = p.x;
    b.stuckZ = p.z;
    if (moved > 0.3 || out.crouch || out.prone || hypot(out.f, out.s) < 0.5) {
      b.stuck = 0;
      return;
    }
    b.stuck++;
    // Peleando contra una pared: cambiar de lado y soltar la cobertura que no alcanza.
    if (b.target) {
      b.strafe = -b.strafe;
      b.strafeUntil = time + rand(0.8, 1.4);
      if (b.stuck > 1) b.cover = null;
    }
    if (b.stuck === 1) out.jump = true;
    else {
      // Paso al costado y camino nuevo.
      const side = random() < 0.5 ? 1 : -1;
      b.ux = -mz * side * 0.8 - mx * 0.45;
      b.uz = mx * side * 0.8 - mz * 0.45;
      b.unstickUntil = time + rand(0.5, 0.9);
      b.pathAt = min(b.pathAt, time - 9);
      if (b.stuck > 3) (b.spot = null), (b.cover = null), (b.stuck = 0);
    }
  }
  // Rodear un vehículo por su esquina más cómoda, con su forma (alargada) y no como un círculo: antes
  // el que iba a subirse giraba alrededor sin poder arrimarse a la puerta.
  aroundCars(p, mx, mz) {
    for (const v of this.m.vehicles) {
      if (v.absent || (v.hp <= 0 && !v.respawn) || p.vehicle === v.id) continue;
      const k = kindOf(v),
        W = k.w + 0.62,
        D = k.d + 0.62,
        rx = p.x - v.x,
        rz = p.z - v.z;
      if (abs(rx) > D + 5 || abs(rz) > D + 5) continue;
      const c = cos(v.yaw),
        s = sin(v.yaw),
        x = rx * c - rz * s,
        z = rx * s + rz * c,
        ux = mx * c - mz * s,
        uz = mx * s + mz * c;
      const back = (a, b) => ({ x: a * c + b * s, z: -a * s + b * c });
      // Pegado a la chapa: solo no empujar contra ella.
      if (abs(x) < W && abs(z) < D) {
        const side = W - abs(x) < D - abs(z);
        let a = ux, b = uz;
        if (side && x * ux < 0) (a = Math.sign(x) * 0.25), (b = uz || 0.01);
        else if (!side && z * uz < 0) (b = Math.sign(z) * 0.25), (a = ux || 0.01);
        else return { x: mx, z: mz };
        const l = hypot(a, b);
        return l < 0.3 ? back(side ? a : x >= 0 ? 1 : -1, side ? (z >= 0 ? 1 : -1) : b) : back(a / l, b / l);
      }
      const hits = (ax, az, bx, bz, w, d) => {
        let t0 = 0, t1 = 1;
        for (const [o, e, h] of [[ax, bx - ax, w], [az, bz - az, d]]) {
          if (abs(e) < 1e-9) { if (abs(o) >= h) return false; continue; }
          const q0 = (-h - o) / e, q1 = (h - o) / e;
          (t0 = max(t0, min(q0, q1))), (t1 = min(t1, max(q0, q1)));
        }
        return t0 < t1;
      };
      if (!hits(x, z, x + ux * 4.5, z + uz * 4.5, W, D)) continue;
      let best = null, least = 9;
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const X = a * (W + 0.12) - x, Z = b * (D + 0.12) - z, l = hypot(X, Z);
          if (l < 0.3 || hits(x, z, x + X, z + Z, W - 0.02, D - 0.02)) continue;
          const turn = abs(wrap(atan2(X, Z) - atan2(ux, uz)));
          if (turn < least) (least = turn), (best = back(X / l, Z / l));
        }
      if (best) return best;
    }
    return { x: mx, z: mz };
  }
  separation(c) {
    const p = c.p;
    let x = 0,
      z = 0;
    for (const o of this.m.clients.values()) {
      const q = o.p;
      if (q === p || q.hp <= 0 || q.team !== p.team || q.vehicle >= 0) continue;
      const dx = p.x - q.x,
        dz = p.z - q.z,
        d = hypot(dx, dz);
      if (d < 1.7 && d > 1e-3) {
        x += (dx / d) * (1.7 - d) * 0.6;
        z += (dz / d) * (1.7 - d) * 0.6;
      }
    }
    // Lejos de los vehículos en marcha.
    for (const v of this.m.vehicles) {
      if (v.hp <= 0 || abs(v.speed || 0) < 2) continue;
      const dx = p.x - v.x,
        dz = p.z - v.z,
        d = hypot(dx, dz);
      if (d < 8 && d > 1e-3) {
        x += (dx / d) * 0.8;
        z += (dz / d) * 0.8;
      }
    }
    return { x, z };
  }
}
Object.assign(Bots.prototype, crewBrain, siteBrain);
