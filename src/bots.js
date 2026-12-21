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
import { DT, WEAPONS, ROLES, CAPTURE_RADIUS, GRENADE, ROCKET, LAUNCHER, SNIPER, LMG, eyeHeight, inBase, stepGrenade, kindOf, cleanKit } from './shared.js';
import { points, bases, height } from './map.js';
import { obstacleDistance } from './collision.js';
import { findPath, lineClear, blockedAt, coversNear, nearestFree } from './nav.js';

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
const RECOIL = { 0: 0.006, 1: 0.009, 2: 0.004, 3: 0.012, 4: 0.03, 7: 0.004, 8: 0.05 };
const AUTO = new Set([0, 1, 2, 7]);
// Alto del pecho y de la cabeza respecto de los pies (como el cuerpo en targets.js).
const chest = (q) => (q.prone ? 0.24 : q.crouch ? 0.82 : 1.26);
const stance = (p) => (p.prone ? 2 : p.crouch ? 1 : 0);

export class Bots {
  constructor(match, { allies = 0, enemies = 0, level = 1, humanTeam = 0 } = {}) {
    this.m = match;
    this.lvl = LEVELS[clamp(level | 0, 0, LEVELS.length - 1)];
    this.list = [];
    this.plans = [new Map(), new Map()];
    this.planAt = 0;
    this.intel = [[], []];
    this.paths = 0;
    this.spots = new Map();
    const used = new Set([...match.clients.values()].map(({ p }) => p.name));
    let n = 0;
    const name = () => {
      for (let i = 0; i < 200; i++) {
        const s = RANKS[(random() * RANKS.length) | 0] + ' ' + NAMES[(random() * NAMES.length) | 0];
        if (!used.has(s)) return used.add(s), s;
      }
      return 'Soldado ' + ++n;
    };
    const roleAt = [0, 0];
    // El bando del jugador ya tiene su clase: los bots completan con el orden habitual.
    for (const [team, count] of [[humanTeam, allies], [1 - humanTeam, enemies]])
      for (let i = 0; i < count; i++) {
        if (match.clients.size >= 32) break;
        const role = ROLE_ORDER[roleAt[team]++ % ROLE_ORDER.length];
        const primary = role === 0 ? (random() < 0.35 ? 1 : 0) : role === 1 ? (random() < 0.8 ? 2 : 3) : undefined;
        const ws = { readyState: 3, bufferedAmount: 0, send() {}, close() {}, hear: null };
        const c = match.join(ws, name(), cleanKit(random() < 0.4 ? 4 : 0), { role, primary }, team);
        if (!c) break;
        const b = this.brain(c);
        ws.hear = (msg) => this.hear(c, b, msg);
        c.bot = b;
        this.list.push(c);
      }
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
    const m = this.m,
      time = m.time;
    this.paths = 2; // caminos A* por paso como máximo (el resto espera al siguiente)
    if (time >= this.planAt) {
      this.plan();
      this.planAt = time + 2.6;
    }
    for (const list of this.intel) while (list.length && time - list[0].t > 4) list.shift();
    for (const c of this.list) {
      if (!m.clients.has(c.p.id)) continue;
      const b = c.bot,
        p = c.p;
      let inp;
      if (p.hp <= 0) {
        b.target = b.lost = b.path = b.cover = null;
        inp = { f: 0, s: 0, yaw: p.yaw, pitch: p.pitch };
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
      target: null, lost: null, alert: null, path: null, goalKey: '', cover: null, coverAt: 0,
      spot: null, holdAt: 0, burst: 0, pauseUntil: 0, fireAfter: 0, nade: null, nadeAt: this.m.time + rand(4, 9),
      stuckAt: this.m.time, stuckX: p.x, stuckZ: p.z, stuck: 0, unstickUntil: 0, strafe: random() < 0.5 ? 1 : -1, strafeUntil: 0,
      peekUntil: 0, crouchUntil: 0, glanceAt: 0, glance: 0, dodged: new Set(), rocketBack: 0, vehicle: null, ammoSeen: p.ammo,
      hurtAt: -9, pistol: false, stanceAt: 0, coverSince: 0, pathAt: -99, directAt: 0, directKey: "", flankUntil: 0, flank: 0, boundAt: 0, peeking: false, vis: false, lowOK: false, proneOK: false,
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
      const taken = [0, 0, 0],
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
      }
      void allies;
    }
  }

  // ---------- Percepción ----------
  scan(c, b) {
    const m = this.m,
      p = c.p,
      lvl = this.lvl,
      time = m.time,
      eye = p.y + eyeHeight(p);
    const sniper = p.gun === SNIPER;
    const sight = lvl.sight * (sniper ? 1.45 : 1);
    const cands = [];
    for (const o of m.clients.values()) {
      const q = o.p;
      if (q.team === p.team || q.hp <= 0) continue;
      const d = dist(p, q);
      const inArmor = q.vehicle >= 0 && m.vehicles[q.vehicle]?.kind === 1;
      // Oído: disparos cercanos (los silenciados se oyen mucho menos).
      if (time - (o.lastFire ?? -9) < 0.7 && d < (q.kit & 1 ? 26 : 95) && !(b.target === o)) {
        if (!b.alert || time - b.alert.t > 0.6) b.alert = { x: q.x + rand(-4, 4), z: q.z + rand(-4, 4), t: time };
      }
      if (inArmor || q.protect > 0.2 || inBase(q, q.team)) continue;
      const spotted = q.spotted > time;
      const stance = q.prone ? 0.45 : q.crouch ? 0.72 : 1;
      const loud = time - (o.lastFire ?? -9) < 1.5 ? 1.35 : q.sprint ? 1.15 : 1;
      if (d > sight * stance * loud && !(spotted && d < sight * 1.3)) continue;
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
      part = this.sees(p, eye, o.p);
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
    const antiTank = ROLES[c.role].launcher;
    if (!b.target || antiTank) {
      let best = null,
        bd = antiTank ? 140 : 70;
      for (const v of m.vehicles) {
        if (v.hp <= 0 || v.team === p.team || !v.seats.some((s) => s !== null) || inBase(v, v.team)) continue;
        const d = dist(p, v);
        if (d < bd && this.visible(p.x, eye, p.z, v.x, v.y + 1.1, v.z, d, 1.5)) (bd = d), (best = v);
      }
      if (best) {
        const prev = b.vehicleSeen;
        b.vehicleVel = prev && prev.id === best.id && time > prev.t ? { x: (best.x - prev.x) / (time - prev.t), z: (best.z - prev.z) / (time - prev.t) } : { x: 0, z: 0 };
        b.vehicleSeen = { id: best.id, x: best.x, z: best.z, t: time };
        b.vehicle = best;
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
  sees(p, eye, q) {
    const d = dist(p, q);
    if (this.visible(p.x, eye, p.z, q.x, q.y + chest(q), q.z, d)) return 'c';
    if (this.visible(p.x, eye, p.z, q.x, q.y + eyeHeight(q) - 0.02, q.z, d, 0.12)) return 'h';
    return null;
  }
  visible(x, y, z, tx, ty, tz, d, slack = 0.35) {
    const dx = (tx - x) / d,
      dz = (tz - z) / d,
      dy = (ty - y) / d;
    // Horizontal y vertical juntos: el rayo es recto, el largo real es mayor que d.
    const len = hypot(tx - x, ty - y, tz - z),
      k = d / len;
    return obstacleDistance(x, y, z, dx * k, dy * k, dz * k, len) >= len - slack;
  }

  // ---------- Decisión ----------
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
      if (p.gun === LAUNCHER) b.rocketBack = time + 0.9;
    }
    const out = { f: 0, s: 0, yaw: b.yaw, pitch: b.pitch, sprint: false, crouch: false, prone: false, ads: false, jump: false, reload: false, use: false, fire: false, coax: false, toss: false };
    let move = null; // { x, z } dirección en el mundo
    let look = null; // { yaw, pitch } adónde quiere mirar
    let aimPoint = null;
    let sprint = false;
    // 1. Granadas cerca: correr.
    const danger = this.grenadeDanger(c, b);
    if (danger) {
      move = danger;
      sprint = true;
    }
    // 2. Granada propia en curso: girar y lanzar.
    if (!danger && b.nade) {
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
    const want = this.weapon(c, b, t);
    if (want !== p.gun && c.switchAt <= time && p.reload <= 0 && !p.throwing) m.changeGun(c, want);
    if (!danger && !b.nade) {
      if (b.vehicle && antiTank && p.gun === LAUNCHER) {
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
      } else if (b.lost && time - b.lost.t < 6 && dist(p, b.lost) < 45 && !this.duty(c, b)) {
        // Perdió de vista al rival: va a donde lo vio por última vez, mirando hacia ahí.
        const l = b.lost;
        look = { yaw: yawTo(l.x - p.x, l.z - p.z), pitch: 0 };
        if (dist(p, l) > 4) move = this.route(c, b, l.x, l.z, 'lost');
        else b.lost = null;
        this.maybeGrenade(c, b, l.x, l.y, l.z, false);
        out.crouch = time - b.lost?.t < 1.2 && !!b.cover;
      } else if (b.vehicle && p.role !== 0) {
        // Un blindado o un 4×4 con gente: cubrirse de él.
        const v = b.vehicle;
        if (kindOf(v).hp < 500 && dist(p, v) < 90) aimPoint = { x: v.x, y: v.y + 1, z: v.z };
        else this.takeCover(c, b, v.x, v.z, out, (mv) => (move = mv), (lk) => (look = lk));
        if (aimPoint) this.fightMove(c, b, null, out, (mv) => (move = mv));
      } else {
        this.objective(c, b, out, (mv) => (move = mv), (lk) => (look = lk), (s) => (sprint = s));
      }
    }
    // Mirar: al blanco o en la dirección elegida.
    let desYaw, desPitch;
    if (aimPoint) {
      const eye = p.y + eyeHeight(p),
        dx = aimPoint.x - p.x,
        dz = aimPoint.z - p.z,
        flat = hypot(dx, dz);
      const W = WEAPONS[p.gun];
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
    const wob = lvl.floor * (moving ? 2.2 : 1) * (p.prone ? 0.55 : p.crouch ? 0.8 : 1);
    const ph = b.phase * 20;
    out.yaw = wrap(b.yaw + b.eY + wob * (0.75 * sin(time * 1.7 + ph) + 0.35 * sin(time * 4.1 + ph * 1.7)));
    out.pitch = clamp(b.pitch + b.eP + wob * 0.7 * sin(time * 2.3 + ph * 0.6), -1.2, 1.2);
    // Gatillo.
    if (aimPoint && !danger) this.trigger(c, b, out, aimPoint, desYaw, desPitch);
    // Recargar sin rivales a la vista.
    if (!t && !aimPoint && p.reload <= 0 && p.gun !== LAUNCHER && p.ammo < WEAPONS[p.gun].mag * 0.55 && p.reserve > 0 && time - (b.seenAt ?? -9) > 1.2) out.reload = true;
    // Moverse: dirección del mundo a adelante/costado según hacia dónde mira.
    if (move) {
      const l = hypot(move.x, move.z);
      if (l > 1e-3) {
        let mx = move.x / l,
          mz = move.z / l;
        const sep = this.separation(c);
        mx += sep.x;
        mz += sep.z;
        const n = hypot(mx, mz) || 1;
        mx /= n;
        mz /= n;
        const yaw = out.yaw;
        out.f = -(mx * sin(yaw) + mz * cos(yaw));
        out.s = mx * cos(yaw) - mz * sin(yaw);
        const speed = min(1, l);
        out.f *= speed;
        out.s *= speed;
        // Correr solo de frente y sin pelear.
        out.sprint = sprint && !out.fire && !out.ads && out.f > 0.75 && !out.crouch && !out.prone;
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
    const rockets = ROLES[c.role].launcher && (!tube || tube.ammo > 0 || tube.reserve > 0);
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

  // ---------- Gatillo: reacción, tolerancia, ráfagas ----------
  trigger(c, b, out, at, desYaw, desPitch) {
    const p = c.p,
      lvl = this.lvl,
      time = this.m.time,
      W = WEAPONS[p.gun],
      d = hypot(at.x - p.x, at.z - p.z);
    if (time < b.fireAfter || p.reload > 0 || p.throwing > 0 || !p.ammo) return;
    // Solo si desde esta postura lo ve (si se acaba de agachar, espera a mirar de nuevo).
    if (!at.vehicle && (!b.vis || b.visKey !== stance(p))) return;
    // Apuntar: de lejos, y siempre con el rifle de cerrojo y el cohete.
    const longGun = p.gun === SNIPER || p.gun === LAUNCHER;
    out.ads = longGun || (d > (lvl.recoil > 1.2 ? 30 : 18) && !(out.f > 0.6));
    if (longGun && !p.ads) return; // la mira tiene que estar arriba
    const err = hypot(wrap(out.yaw - desYaw) * cos(desPitch), out.pitch - desPitch);
    const size = (at.vehicle ? 1.3 : 0.32) / max(d, 1);
    let tol = max(size, 0.004) * lvl.loose * (d < 10 ? 1.8 : 1);
    if (longGun) tol = max(size * 0.7, 0.003) * min(lvl.loose, 1.5);
    if (err > tol) return;
    // No tirar a través de un compañero.
    if (this.allyInLine(c, at, d)) {
      b.strafeUntil = 0;
      return;
    }
    if (AUTO.has(p.gun)) {
      if (time < b.pauseUntil) return;
      if (b.burst <= 0) {
        if (b.burstStarted) {
          // Pausa entre ráfagas: más larga de lejos, casi nada de muy cerca.
          b.burstStarted = false;
          b.pauseUntil = time + rand(0.18, 0.45) * (d > 50 ? 1.9 : d < 12 ? 0.35 : 1) * (lvl.recoil > 1.2 ? 0.8 : 1);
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
  allyInLine(c, at, d) {
    const p = c.p;
    const ux = (at.x - p.x) / d,
      uz = (at.z - p.z) / d;
    for (const o of this.m.clients.values()) {
      const q = o.p;
      if (q === p || q.team !== p.team || q.hp <= 0 || q.vehicle >= 0) continue;
      const rx = q.x - p.x,
        rz = q.z - p.z,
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
    const low = p.hp < 38 && time - b.hurtAt < 4;
    const ideal = c.role === 3 ? (b.pistol ? 12 : 70) : c.role === 1 ? 16 : c.role === 2 ? 38 : 26;
    // Herido: buscar dónde cubrirse lejos del rival.
    if (low || (b.cover && p.reload > 0)) {
      if (this.takeCover(c, b, foe.x, foe.z, out, setMove, null, 12)) return;
    }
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
        b.flank = (random() < 0.5 ? -1 : 1) * rand(0.35, 0.8);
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
  // Busca un lugar detrás de algo sólido, del lado contrario al rival.
  findCover(c, fx, fz, radius, ox = c.p.x, oz = c.p.z) {
    const p = c.p,
      list = coversNear(ox, oz, radius);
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
      if (!this.visible(fx, fy, fz, x, y + 1.0, z, d, 0.4))
        return { x, z, low: s.navTop < 1.6, solid: s };
    }
    return null;
  }
  takeCover(c, b, fx, fz, out, setMove, setLook, radius = 10) {
    const p = c.p,
      time = this.m.time;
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
    // Médico: compañeros caídos para reanimar.
    if (c.role !== 1) return null;
    const p = c.p;
    let best = null,
      bd = 34;
    for (const o of this.m.clients.values()) {
      const q = o.p;
      if (q === p || q.team !== p.team || q.hp > 0 || q.respawn < 1.7) continue;
      const d = dist(p, q);
      if (d < bd) (bd = d), (best = q);
    }
    return best;
  }
  objective(c, b, out, setMove, setLook, setSprint) {
    const m = this.m,
      p = c.p,
      time = m.time;
    // Médico: reanimar primero.
    const down = this.duty(c, b);
    if (down) {
      const d = dist(p, down);
      if (d > 1.5) {
        setMove(this.route(c, b, down.x, down.z, 'revive' + down.id));
        setSprint(d > 8);
      } else out.crouch = true;
      this.lookAround(c, b, setLook, b.alert);
      return;
    }
    const plan = this.plans[p.team].get(p.squad ?? 0);
    let goal;
    if (plan === -1 || plan === undefined) {
      // Escuadrón del jugador lejos de las zonas: seguirlo.
      const h = [...m.clients.values()].find((o) => !o.bot && o.p.team === p.team && o.p.squad === p.squad)?.p;
      goal = h && h.hp > 0 ? { x: h.x, z: h.z, key: 'follow', radius: 7 } : { x: points[1].x, z: points[1].z, key: 'p1', radius: 10 };
    } else {
      const spot = this.holdSpot(c, b, plan);
      goal = { x: spot.x, z: spot.z, key: 'p' + plan + ':' + spot.i, radius: 1.2, point: plan, cover: spot.cover };
    }
    const d = hypot(goal.x - p.x, goal.z - p.z);
    const alert = b.alert && time - b.alert.t < 3.5 ? b.alert : null;
    if (d > goal.radius) {
      setMove(this.route(c, b, goal.x, goal.z, goal.key));
      setSprint(!alert && d > 14 && time - b.hurtAt > 3);
      if (alert) this.lookAround(c, b, setLook, alert);
      else if (time > b.glanceAt) {
        // Mirar un poco a los costados al avanzar.
        b.glanceAt = time + rand(2.5, 5.5);
        b.glance = random() < 0.45 ? rand(-0.8, 0.8) : 0;
        b.glanceUntil = time + rand(0.5, 1.1);
      }
      if (!alert && b.glance && time < b.glanceUntil && d > 8) {
        const yaw = atan2(-(goal.x - p.x), -(goal.z - p.z)) + b.glance;
        setLook({ yaw, pitch: -0.03 });
      }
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
    if (c.role === 3) b.spot = this.overwatch(c, i) || list[0];
    else {
      const taken = new Set(this.list.filter((o) => o !== c && o.bot.spot?.point === i).map((o) => o.bot.spot.i));
      const free = list.filter((s) => !taken.has(s.i));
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

  // ---------- Caminar: A* + atajos + destrabarse ----------
  route(c, b, x, z, key) {
    const p = c.p,
      time = this.m.time;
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
    const last = b.pathI === path.length - 1;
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
    if (ahead && ahead.navLow && p.ground && !out.crouch && !out.prone && out.f > 0.3) out.jump = true;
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
