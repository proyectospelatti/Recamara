import { launch, THROW } from './throw.js';
import {rayBox,obstacleDistance} from './collision.js';
import { limpiaNorma, cumplir } from './normas.js';
import { rangoArma } from './rangos.js';
// Servidor autoritativo. Sólo los clientes conectados crean soldados.
import { crossed, nearPanes, bumped, smashed, GLASS_DRAG, tickDoors, doorNear, turnDoor, restore, snapshot } from './openings.js';
import { coast, docks, depots, mapId, bases, points, vehicles as garages, height, depthAt, bounds, solids } from './map.js';
import {
  DT,
  MATCH_TIME,
  USE_RADIUS,
  CAPTURE_RADIUS,
  zoneRadius,
  gunKit, BRAKE, weaponOf, lightArmor, velocity, WEAPONS, SECONDARIES, allowedGun, cleanPrimary, cleanSecondary, cleanLoadout,
  ROLES, cleanRole, MEDIC, DRAG, SUPPORT, SPOT,
  JEEP_W,
  JEEP_D,
  JEEP_HP,
  eyeHeight,
  poseSpread,
  strideOf,
  TRACER_EVERY,
  inBase,
  seatPlayer,
  seatEye,
  stepPlayer,
  stepVehicle,
  settle,
  chassisOf,
  overturned,
  rightUp,
  clearVehicle,
  GRENADE,
  stepGrenade,
  kindOf,
  isQuad,
  isTruck,
  isCargo,
  looseOf,
  garageKind,
  cleanGarage,
  GUNNER,
  HATCH,
  gunSeat,
  seatOrder,
  freeSeat,
  BOARD_SPEED,
  onHatch,
  mans,
  heavyArmor,
  HMG,
  aimHmg,
  hmgSight,
  seatCount,
  CANNON,
  HE,
  shellsOf,
  loadShells,
  pickShell,
  ROCKET,
  LAUNCHER,
  mayBoard,
  SHOCK,
  dizzy,
  COAX,
  aimTurret,
  KIT, SUPP_STYLE, styleOf,
  cleanKit, WOUND, KO, FINISH, wrapTime,
  seatSpot,
  FALL, fallDamage,
  crawling,
  modosDe,
  topeDe,
} from './shared.js';
import { LEAP, WAYS, doorstep, inner, corners, tripTime, toWorld, toLocal, kindName, walkingUp, atDoor } from './subida.js';
import { encodeState, encodeShot } from './codec.js';
import { Bots } from './bots.js';
import { supplies, SUPPLY } from './liberation/suministros.js';
import { construccion, OBRA, DANO } from './liberation/obras.js';
import { blockedAt } from './nav.js';
import { Libro } from './libro.js';

export const MAX_PLAYERS = 32,
  REWIND = 0.3,
  WEAPON = WEAPONS[0];
const DROP = 9.81 / (2 * 850 ** 2);
const { sin, cos, hypot, min, max, abs, sign } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
// Fuerza de onda (0 a 1) a partir de la cual una explosión que mata despide el cuerpo y lo deja
// muerto del todo: con granada, a unos 4 m o menos; con cohete, unos 2 m; con el cañón, unos 3 m.
const BLOWN = 0.45;
const dist = (p, q) => hypot(q.x - p.x, q.z - p.z);
const countdown = (t) => (t > DT + 1e-8 ? t - DT : 0);
const axis = (x) => (Number.isFinite(x) ? clamp(x, -1, 1) : 0);
const idle = (p) => ({ f: 0, s: 0, yaw: p.yaw, pitch: p.pitch, seq: p.seq });
const safeName = (s) =>
  typeof s === 'string'
    ? s
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N} _.-]/gu, '')
        .replace(/ +/g, ' ')
        .trim()
        .slice(0, 18)
    : '';
export const say = (ws, msg) => {
  // Los bots de la práctica escuchan los mensajes sin pasarlos a texto.
  if (ws.hear) return ws.hear(msg);
  if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(JSON.stringify(msg));
};
export const newVehicle = (g, id) => (g.extra ? Object.assign(fresh(g, id), { absent: true, hp: 0, lost: 255, respawn: 255, y: -60 }) : fresh(g, id));
const fresh = (g, id) => settle({
  ...g,
  id,
  y: height(g.x, g.z),
  speed: 0,
  steer: 0,
  kind: g.kind || 0,
  hp: kindOf(g).hp,
  ty: 0,
  tp: 0,
  cool: 0,
  dents: [0, 0, 0, 0], // abolladuras: frente, cola, izquierda, derecha (0 a 1)
  // Blindados: munición en la recámara, proyectiles que quedan de cada tipo, golpes en la torreta y
  // hacia dónde apunta la ametralladora de la escotilla.
  ...(g.kind === 1 ? { shell: 0, shells: loadShells({ ...g, id }), scar: 0, gy: 0, gp: 0 } : {}),
  seats: Array(seatCount({ kind: g.kind || 0, id, quad: g.quad, truck: g.truck })).fill(null),
  respawn: 0,
});
// Calor y cadencia de la ametralladora pesada. En el tanque van aparte: los de v son de la coaxial.
const gunState = (v) => (v.kind ? (v.top ??= {}) : v);
const newPoint = () => ({ owner: -1, progress: 0, contested: false });
const avatar = (id, name, team) => ({ id, name, team, kills: 0, deaths: 0, seq: -1, kit: 0, beam: false });

// Intersección rayo-caja, en el sistema de coordenadas de la caja.
import { soldierHit, vehicleHit, looseHit, guardHit } from './targets.js';
import { armorHit, shellSpec, wreckFate, PLATES, RICOCHET, PIERCED, WRECK_POP, WRECK_COOK } from './penetration.js';
import { lostWheels } from './torreta.js';
import { WHEELS } from './vehiculos-datos.js';
import { chooseFall, packFall, BACK, sideOfFall } from './caidos.js';
export {soldierHit,vehicleHit};
const r2 = (v) => Math.round(v * 100) / 100;
// ¿El segmento a-b pasa por adentro de un rectángulo centrado (medios lados w y d)?
function throughBox(a, b, w, d) {
  let t0 = 0,
    t1 = 1;
  for (const [p, q, h] of [[a[0], b[0] - a[0], w], [a[1], b[1] - a[1], d]]) {
    if (abs(q) < 1e-6) {
      if (abs(p) >= h) return false;
      continue;
    }
    const u = (-h - p) / q,
      v = (h - p) / q;
    t0 = max(t0, min(u, v));
    t1 = min(t1, max(u, v));
  }
  return t1 - t0 > 1e-3;
}
export class Match {
  constructor() {
    this.nextId = 1;
    this.time = 0;
    this.clients = new Map();
    this.history = [];
    this.rewind = REWIND; // por internet hay más demora: anfitrion.js lo estira
    this.libro = new Libro(this); // experiencia, rangos y qué equipo habilitan
    this.reset();
  }
  reset() {
    restore();
    this.phase = 'waiting';
    this.started = false;
    this.left = MATCH_TIME;
    this.scores = [0, 0];
    this.winner = -1;
    this.untilReset = 0;
    this.scoreTimer = 1;
    this.garage ??= cleanGarage();
    this.vehicles = garages.map(newVehicle);
    this.parked = garages.map(() => 0);
    this.points = points.map(newPoint);
    if (coast) this.stockSupplies(this.points), this.resetObras();
    this.flights=[]; this.grenades = [];
    this.nextGrenade = 1;
    this.stock();
    this.rebalance();
    this.libro.nueva();
    for (const c of this.clients.values()) {
      c.p.kills = c.p.deaths = 0;
      this.spawn(c);
    }
    this.event('reset');
    this.checkPhase();
  }
  event(kind, info = {}) {
    this.libro.oye(kind, info);
    for (const { ws } of this.clients.values()) say(ws, { t: 'event', kind, ...info });
  }
  // Anuncio del dueño del juego.
  notice(text) {
    for (const { ws } of this.clients.values()) say(ws, { t: 'aviso', text });
  }
  counts() {
    const count = [0, 0];
    for (const { p } of this.clients.values()) count[p.team]++;
    return count;
  }
  rebalance() {
    const count = this.counts();
    for (const c of [...this.clients.values()].reverse()) {
      if (abs(count[0] - count[1]) <= 1) break;
      const side = count[0] > count[1] ? 0 : 1;
      if (c.p.team !== side) continue;
      this.unseat(c.p);
      c.p.team = 1 - side; delete c.p.squad;
      count[side]--;
      count[1 - side]++;
      this.spawn(c);
      this.event('team', { id: c.p.id, team: c.p.team });
    }
    this.roster();
  }
  // Los nombres viajan aparte y solo cuando cambia la lista de jugadores.
  roster() {
    const sizes=[[0,0,0,0],[0,0,0,0]];
    for(const {p} of this.clients.values())
      if(p.squad!=null) sizes[p.team][p.squad]++;
    for(const {p} of this.clients.values()) if(p.squad==null){
      p.squad=sizes[p.team].findIndex(n=>n<4);
      sizes[p.team][p.squad]++;
    }
    const msg = { t: 'roster', players: [...this.clients.values()].map((c) => [c.p.id, c.p.name, c.p.team, ...this.libro.placa(c)]) };
    for (const { ws } of this.clients.values()) say(ws, msg);
  }
  // Posiciones de un momento pasado, para revisar impactos como los veía el tirador.
  past(when) {
    const h = this.history;
    if (!h.length || !Number.isFinite(when) || when >= this.time - 1e-6) return null;
    when = max(when, this.time - this.rewind);
    let i = h.length - 1;
    while (i > 0 && h[i].time > when) i--;
    const a = h[i],
      b = h[min(i + 1, h.length - 1)];
    const k = b.time > a.time ? clamp((when - a.time) / (b.time - a.time), 0, 1) : 0;
    const mixPos = (u, w) => (w ? { ...u, x: u.x + (w.x - u.x) * k, y: u.y + (w.y - u.y) * k, z: u.z + (w.z - u.z) * k } : u);
    const players = new Map();
    for (const [id, u] of a.players) players.set(id, mixPos(u, b.players.get(id)));
    return { players, vehicles: a.vehicles.map((u, j) => mixPos(u, b.vehicles[j])) };
  }
  remember() {
    this.history.push({
      time: this.time,
      players: new Map(
        [...this.clients.values()].map(({ p }) => [p.id, { x: p.x, y: p.y, z: p.z, yaw:p.yaw,prone:p.prone,pose:p.pose, crouch: p.crouch, vehicle: p.vehicle, trip: p.trip || 0 }]),
      ),
      vehicles: this.vehicles.map((v) => ({ x: v.x, y: v.y, z: v.z, yaw: v.yaw,ty:v.ty,gy:v.gy })),
    });
    while (this.history.length && this.history[0].time < this.time - this.rewind - 0.1) this.history.shift();
  }
  checkPhase() {
    if (this.phase === 'ended') return;
    const count = this.counts();
    if (!this.practice && (!count[0] || !count[1])) {
      this.phase = 'waiting';
      for (const pt of this.points) pt.contested = false;
      return;
    }
    if (this.phase === 'playing') return;
    if (!this.started) {
      this.started = true;
      this.vehicles = garages.map(newVehicle);
      this.stock();
      this.parked.fill(0);
      for (const c of this.clients.values()) this.spawn(c);
    }
    this.phase = 'playing';
    this.event('start');
  }
  changeGun(c,gun,done=false){
    const p=c.p;
    if(gun===LAUNCHER && c.sinTubo)return;
    // Sacándole el cohete al tubo para guardarlo: puede elegir otra arma, o arrepentirse.
    if(p.bag>0 && !done){
      if(!Number.isInteger(gun)||!allowedGun(gun,c.primary,c.secondary,c.role))return;
      if(gun===LAUNCHER)p.bag=0,p.reload=WEAPONS[LAUNCHER].reload*.45;
      else c.bagFor=gun;
      return;
    }
    if(!Number.isInteger(gun)||!WEAPONS[gun]||!allowedGun(gun,c.primary,c.secondary,c.role)||p.gun===gun||p.hp<=0||p.vehicle>=0||p.throwing||c.switchAt>this.time)return;
    c.wrap=null;
    // El lanzacohetes no se cuelga cargado: primero se le saca el cohete.
    if(p.gun===LAUNCHER && p.ammo>0){
      if(!done){p.bag=ROCKET.stow;p.reload=0;p.ads=false;c.pending=false;c.bagFor=gun;return;}
      p.reserve+=p.ammo;p.ammo=0;
    }
    c.inventory[p.gun]={ammo:p.ammo,reserve:p.reserve};
    const w=weaponOf(gun,gunKit(gun,c.mounted));
    Object.assign(p,{gun,reload:0},c.inventory[gun]||{ammo:w.mag,reserve:w.reserve});
    // Y al sacarlo hay que cargarlo.
    if(gun===LAUNCHER){p.reserve+=p.ammo;p.ammo=0;if(p.reserve)p.reload=w.reload+ROCKET.draw;}
    p.kit=gunKit(gun,c.mounted);
    if(!(p.kit & (KIT.LASER | KIT.LIGHT)))p.beam=false;
    c.pending=false;c.shot=max(c.shot||0,.33);c.switchAt=this.time+.33;
  }
  spawn(c) {
    this.ajusta(c);c.tossing=null;c.inventory=[];c.switchAt=0;c.mounted=c.nextKit||0;
    c.role=cleanRole(c.nextRole);
    c.primary=cleanPrimary(c.nextPrimary,c.role);
    c.secondary=cleanSecondary(c.nextSecondary);
    this.letGo(c);c.p.hauled=c.p.drag=false;
    if(coast)this.thrift(c);
    c.wrap=null;c.p.wrap=0;c.p.wrapMate=false;c.p.wound=0;c.gash=c.clot=0;c.p.bandages=WOUND.kits[c.role];
    c.hold=c.sale=false;c.heldAt=undefined;c.p.role=c.role;c.reviving=0;c.p.down=false;c.p.revive=0;c.p.stun=0;c.p.ko=0;c.p.bag=0;c.p.tired=0;c.p.spent=false;c.koNext=0;c.helping=null;c.p.blown=false;
    const { p } = c,
      gun = c.primary,
      w = weaponOf(gun, gunKit(gun, c.mounted)),
      base = bases[p.team];
    const occupied = [...this.clients.values()].map((o) => o.p).filter((o) => o !== p && o.hp > 0);
    let x = base.x,
      z = base.z;
    for (let i = 0; i < 24; i++) {
      x = base.x + (p.team ? -1 : 1) * [0, 2.5, -2.5, 4][Math.floor(i / 6)];
      z = base.z + [0, 2, -2, 4, -4, 5.25][i % 6];
      const pos = { x, z };
      if (
        !occupied.some((o) => dist(pos, o) < 1.15) &&
        !this.vehicles.some((v) => v.hp > 0 && dist(pos, v) < 3)
      )
        break;
    }
    const field = coast ? this.fieldSpawn(c, occupied) : null;
    if (field) (x = field.x), (z = field.z);
    Object.assign(p, {
      x,
      z,
      y: height(x, z),
      vy: 0,
      yaw: field ? field.yaw : ((p.team ? 1 : -1) * Math.PI) / 2,
      pitch: 0,
      hp: 100,
      gun,
      // Al reaparecer se monta el equipo elegido en la armería.
      kit: gunKit(gun, c.mounted),
      beam: false,
      ammo: w.mag,
      reserve: w.reserve,
      grenades: this.dotacion(c.role),
      throwing: 0,
      reload: 0,
      respawn: 0,
      protect: 5,
      prone:false, crouch: false, pose: 0,
      sprint: false,
      rise: 0,
      calm: 0,
      brake: 0,
      vx: 0,
      vz: 0,
      ads: false,
      moving: false,
      ground: true,
      vehicle: -1,
      seat: -1,
    });
    Object.assign(c, {
      input: idle(p),
      queue: [],
      lastInput: this.time,
      spawned: this.time,
      shot: 0,
      use: 0,
      toss: 0,
      rest: 0,
      supply: 1,
      box: SUPPORT.every,
      boxes: 0,
      lastFire: -Infinity,
      serial: p.seq,
    });
    say(c.ws, { t: 'loadout', role: c.role, primary: c.primary, secondary: c.secondary, kit: c.mounted });
  }
  // ---------- Reaparición adelantada (istmo) ----------
  // Elige dónde volver: -1 la base, o el número de un sector propio con suministros.
  // hold: tiene el mapa abierto y todavía no dio la orden de salir (se lo espera un rato); go: que salga.
  setSpawn(c, at, m = {}) {
    if (Number.isInteger(at) && at >= -1 && at < points.length) c.spawnAt = at;
    if (!coast || c.p.hp > 0) return;
    if (m.go === true) c.hold = false;
    else if (m.hold === true) c.hold = true;
    if (m.go === true && c.p.down && !(c.reviving > 0)) c.input.giveup = c.sale = true;
  }
  // Muerto con el mapa abierto: la cuenta ya terminó pero sigue eligiendo. A los 45 segundos sale igual.
  waits(c) {
    if (!c.hold) return false;
    c.p.down = false;
    c.heldAt ??= this.time;
    return this.time - c.heldAt < 45;
  }
  // Lugar despejado dentro del sector elegido, lejos de los rivales. Null: sale en la base.
  fieldSpawn(c, occupied) {
    const i = c.bot && this.bots ? this.bots.spawnFor(c) : c.spawnAt ?? -1,
      team = c.p.team;
    if (i < 0 || !this.started || !this.canSpawnAt(team, i)) return null;
    const at = points[i],
      R = zoneRadius(at),
      foes = occupied.filter((o) => o.team !== team),
      home = bases[team];
    let best = null;
    for (let k = 0; k < 40; k++) {
      // La mitad de los intentos, al lado de una obra del sector: ahí se vuelve a pedir un vehículo o equipo.
      const by = k % 2 ? this.nearObra(i) : null,
        a = Math.random() * 6.283,
        r = 5 + Math.random() * (R - 6),
        x = by ? by.x : at.x + Math.cos(a) * r,
        z = by ? by.z : at.z + Math.sin(a) * r;
      if (blockedAt(x, z) || depthAt(x, z) > 0.2 || occupied.some((o) => dist({ x, z }, o) < 1.4) || this.vehicles.some((v) => v.hp > 0 && dist({ x, z }, v) < kindOf(v).d + 1)) continue;
      const near = min(80, ...foes.map((o) => dist({ x, z }, o))),
        score = near - dist({ x, z }, home) * 0.02 + (by ? 14 : 0);
      if (!best || score > best.score) best = { x, z, score };
    }
    if (!best) return null;
    this.points[i].supply -= this.spawnCost(c);
    const foe = bases[1 - team];
    return { ...best, yaw: Math.atan2(best.x - foe.x, best.z - foe.z) };
  }
  // Los pallets del depósito están o no según cuánto quede.
  showPiles() {
    this.points.forEach((pt, i) => {
      const n = pt.supply > 260 ? 3 : pt.supply > 120 ? 2 : pt.supply > 0 ? 1 : 0;
      if (pt.piles === n) return;
      pt.piles = n;
      depots[i].pile.forEach((it, k) => it.solids.forEach((s) => (s.fallen = k >= n)));
    });
  }
  // Bots para la práctica en solitario (aliados y rivales, con nivel de dificultad).
  // Cuánto tarda en volver cada tipo de vehículo, en segundos; 0: ese tipo no aparece en la partida.
  setGarage(rules) {
    this.garage = cleanGarage(rules);
    this.stock();
  }
  // Saca los que no participan (quedan sin uso, fuera del campo) y repone los que sí.
  stock() {
    this.vehicles.forEach((v, i) => {
      const off = !this.garage[garageKind(v)];
      if (off && !v.absent) {
        for (const id of [...v.seats]) if (this.clients.has(id)) this.unseat(this.clients.get(id).p);
        Object.assign(v, { absent: true, hp: 0, lost: 255, speed: 0, respawn: 255, x: (v.team ? 1 : -1) * (bounds.x - 2), z: -bounds.z + 2, y: -60 });
      } else if (!off && v.absent && !garages[i].extra) (this.vehicles[i] = newVehicle(garages[i], i)), (this.parked[i] = 0);
    });
  }
  addBots(options, human) {
    this.bots = new Bots(this, { ...options, humanTeam: human?.p.team ?? 0 });
    return this.bots;
  }
  // Escuadrón elegido: entra si tiene lugar (4 por escuadrón y bando).
  setSquad(c, squad) {
    const p = c.p;
    if (!Number.isInteger(squad) || squad < 0 || squad > 3 || p.squad === squad) return false;
    let used = 0,
      bot = null;
    for (const o of this.clients.values())
      if (o.p !== p && o.p.team === p.team && o.p.squad === squad) {
        used++;
        if (o.bot) bot = o;
      }
    // En la práctica un jugador desplaza a un bot: el bot pasa a su escuadrón anterior.
    if (used >= 4 && !(bot && !c.bot)) return false;
    if (used >= 4) bot.p.squad = p.squad;
    p.squad = squad;
    this.roster();
    return true;
  }
  // ---------- Partida en línea con bots ----------
  // n: tropas por bando contando personas; level: 0 a 2; together: todas las personas en el mismo
  // bando. Los bots completan los dos bandos y le dejan el lugar a cada persona que entra.
  // Reglas propias del servidor (normas.js): cámara, clases, armas, accesorios y granadas.
  setNorma(o) {
    this.norma = limpiaNorma(o);
    for (const c of this.clients.values()) this.mount(c);
  }
  // El equipo pedido, como lo deja la norma. Vale para todos, también para los bots.
  ajusta(c) {
    const n = this.norma;
    c.sinTubo = !!n?.armas.includes(LAUNCHER);
    if (!n) return;
    const libre = !c.controla || this.libro.modo === 'libre',
      r = cumplir(n, c.nextKit || 0, { role: c.nextRole, primary: c.nextPrimary, secondary: c.nextSecondary }, { azar: c.isBot ? Math.random : null, puede: libre ? undefined : (g) => rangoArma(g, this.libro.modo) <= (this.libro.modo === 'partida' ? this.libro.grado(c) : this.libro.rango(c)) });
    c.nextKit = r.kit;
    c.nextRole = r.loadout.role;
    c.nextPrimary = r.loadout.primary;
    c.nextSecondary = r.loadout.secondary;
  }
  dotacion(role) {
    return this.norma?.granadas ? 0 : ROLES[role].grenades;
  }
  setRoom(o) {
    const n = Math.floor(Number(o?.n) || 0);
    this.room = n > 1 ? { n: clamp(n, 2, MAX_PLAYERS / 2), level: clamp(Math.floor(Number(o.level) || 0), 0, 2), together: o.together !== false } : null;
    return this.room;
  }
  humans() {
    const n = [0, 0];
    for (const c of this.clients.values()) if (!c.isBot) n[c.p.team]++;
    return n;
  }
  dropBot(c) {
    this.clients.delete(c.p.id);
    this.unseat(c.p);
    this.letGo(c);
    c.p.hp = 0;
    this.bots?.forget(c);
  }
  spareBot(team) {
    // Primero uno caído; si no, el que esté más lejos de las personas.
    const people = [...this.clients.values()].filter((c) => !c.isBot && c.p.hp > 0),
      far = (c) => (c.p.hp <= 0 ? 1e6 : 0) + min(1e5, ...people.map((o) => hypot(o.p.x - c.p.x, o.p.z - c.p.z)));
    return [...this.clients.values()].filter((c) => c.isBot && (team === undefined || c.p.team === team)).sort((a, b) => far(b) - far(a))[0];
  }
  fillBots() {
    if (!this.room || !this.clients.size) return;
    const h = this.humans(),
      size = min(MAX_PLAYERS / 2, max(this.room.n, ...h));
    this.bots ||= new Bots(this, { level: this.room.level });
    let changed = false;
    for (const team of [0, 1]) {
      let n = this.counts()[team];
      for (let c; n > size && (c = this.spareBot(team)); n--) this.dropBot(c), (changed = true);
      for (; n < size && this.bots.add(team); n++) changed = true;
    }
    if (changed) this.roster(), this.checkPhase();
  }
  join(ws, name, kit, loadout, side) {
    const isBot = loadout?.bot === true;
    if (!isBot && this.room && this.clients.size >= MAX_PLAYERS) {
      const spare = this.spareBot();
      if (spare) this.dropBot(spare);
    }
    if (this.clients.size >= MAX_PLAYERS) {
      say(ws, { t: 'error', message: 'La partida está llena.' });
      ws.close(1008, 'Partida llena');
      return;
    }
    const id = this.nextId++,
      count = this.counts();
    const people = this.humans(),
      free = this.room ? (this.room.together && people[0] < MAX_PLAYERS / 2 ? 0 : people[0] <= people[1] ? 0 : 1) : count[0] <= count[1] ? 0 : 1;
    const team = side === 0 || side === 1 ? side : free;
    const p = avatar(id, safeName(name) || 'Soldado ' + id, team);
    const { role, primary, secondary } = cleanLoadout(loadout);
    const c = { p, ws, isBot, nextKit: cleanKit(kit), nextRole: role, nextPrimary: primary, nextSecondary: secondary };
    this.clients.set(id, c);
    this.libro.entra(c, loadout);
    if (Number.isInteger(loadout?.squad)) this.setSquad(c, loadout.squad);
    this.spawn(c);
    say(ws, { t: 'welcome', id, team, map: mapId, room: this.room, ...(this.norma ? { norma: this.norma } : {}), ...snapshot(), prog: this.libro.saludo(c) });
    if (!isBot) this.fillBots();
    this.checkPhase();
    this.roster();
    say(ws, this.state());
    return c;
  }
  // Armería: el cambio se aplica enseguida si está muerto, en su base o fuera de juego;
  // si no, al reaparecer o al volver a la base.
  setKit(c, kit, loadout) {
    const p = c.p;
    c.nextKit = cleanKit(kit);
    if (loadout && typeof loadout === 'object') {
      if (loadout.role !== undefined) c.nextRole = cleanRole(loadout.role);
      if (loadout.primary !== undefined || loadout.role !== undefined)
        c.nextPrimary = cleanPrimary(loadout.primary ?? c.nextPrimary, c.nextRole);
      if (loadout.secondary !== undefined) c.nextSecondary = cleanSecondary(loadout.secondary);
    }
    this.libro.permiso(c);
    if (p.hp <= 0 || this.phase !== 'playing' || inBase(p, p.team)) this.mount(c);
  }
  mount(c) {
    this.ajusta(c);
    const p = c.p;
    const oldPrimary = c.primary, oldSecondary = c.secondary, oldRole = c.role;
    c.role = cleanRole(c.nextRole);
    p.role = c.role;
    c.primary = cleanPrimary(c.nextPrimary, c.role);
    c.secondary = cleanSecondary(c.nextSecondary);
    if (c.inventory) {
      if (oldPrimary !== c.primary) delete c.inventory[oldPrimary];
      if (oldSecondary !== c.secondary) delete c.inventory[oldSecondary];
      if (!ROLES[c.role].launcher) delete c.inventory[LAUNCHER];
    }
    // Clase nueva: llega con las granadas de su dotación.
    if (oldRole !== c.role) (p.grenades = this.dotacion(c.role)), (p.bandages = WOUND.kits[c.role]);
    if (!allowedGun(p.gun, c.primary, c.secondary, c.role)) {
      const nextGun = SECONDARIES.includes(p.gun) ? c.secondary : c.primary;
      const w = weaponOf(nextGun, gunKit(nextGun, c.nextKit));
      Object.assign(p, { gun: nextGun, reload: 0, ammo: w.mag, reserve: w.reserve });
      c.pending = false;
    }
    c.mounted = c.nextKit;
    p.kit = gunKit(p.gun, c.nextKit);
    // Al sacar el cargador ampliado, lo que sobra vuelve a la reserva.
    const full = weaponOf(p.gun, p.kit).mag;
    if (p.ammo > full) (p.reserve = min(255, p.reserve + p.ammo - full)), (p.ammo = full);
    if (!(p.kit & (KIT.LASER | KIT.LIGHT))) p.beam = false;
    if (coast || oldPrimary !== c.primary || oldSecondary !== c.secondary || oldRole !== c.role) {
      say(c.ws, { t: 'loadout', role: c.role, primary: c.primary, secondary: c.secondary, kit: c.mounted });
    }
  }
  leave(c) {
    if (!c || !this.clients.delete(c.p.id)) return;
    this.libro.sale(c);
    this.unseat(c.p);
    this.letGo(c);
    this.bots?.forget(c);
    if (![...this.clients.values()].some((o) => !o.isBot)) {
      // No queda nadie: los bots se van y la sala vuelve a empezar de cero.
      this.clients.clear();
      this.bots = null;
      this.room = this.defaultRoom || null;
      this.garage = cleanGarage(this.defaultGarage);
      this.stock();
    } else this.fillBots();
    if (!this.clients.size) this.reset();
    else if (this.phase !== 'ended') {
      if (this.counts().includes(0)) this.rebalance();
      this.checkPhase();
    }
    this.roster();
  }
  input(c, m) {
    // Nunca se aceptan coordenadas, tiempos, impactos ni resultados del cliente.
    if (
      !Number.isSafeInteger(m.seq) ||
      m.seq <= c.serial ||
      m.seq < 0 ||
      !Number.isFinite(m.yaw) ||
      !Number.isFinite(m.pitch)
    )
      return;
    c.serial = m.seq;
    c.lastInput = this.time;
    c.p.beam = m.beam === true && !!(c.p.kit & (KIT.LASER | KIT.LIGHT));
    // Cada mensaje es un paso de 1/30 s del cliente. Se aplican en orden, uno por paso del
    // servidor, para que la predicción del cliente coincida y no haya correcciones bruscas.
    c.queue.push({
      seq: m.seq,
      f: axis(m.f),
      s: axis(m.s),
      yaw: m.yaw % (2 * Math.PI),
      pitch: clamp(m.pitch, -1.55, 1.55),
      sprint: m.sprint === true,
      prone:m.prone===true, crouch: m.crouch === true,
      ads: m.ads === true,
      jump: m.jump === true,
      reload: m.reload === true,
      use: m.use === true,
      swap: m.swap === true,
      drag: m.drag === true,
      // Mantener apretado REANIMAR (médico) y rendirse estando caído.
      bandage: m.bandage === true,
      revive: m.revive === true,
      build: m.build === true,
      larga: m.larga === true,
      giveup: m.giveup === true,
      fire: m.fire === true,
      coax: m.coax === true,
      hand: m.hand === true,
      shell: m.shell === 0 || m.shell === 1 ? m.shell : null,
      toss: m.toss === true,
      soft: m.soft === true,
      // Momento del servidor que el jugador veía en pantalla (para rebobinar al disparar).
      vt: Number.isFinite(m.vt) ? m.vt : null,
      peso: m.peso === true,
      modo: m.modo === 1 || m.modo === 2 ? m.modo : 0,
    });
    // Si la red acumula demasiados, se descarta el más viejo sin perder sus acciones únicas.
    while (c.queue.length > 3) {
      const old = c.queue.shift(),
        next = c.queue[0];
      for (const k of ['jump', 'reload', 'use', 'swap', 'drag', 'bandage', 'fire', 'toss', 'giveup']) next[k] ||= old[k];
      if (old.toss) next.soft = old.soft;
      next.shell ??= old.shell;
    }
  }
  unseat(p) {
    const v = this.vehicles[p.vehicle];
    if (v && v.seats[p.seat] === p.id) v.seats[p.seat] = null;
    p.vehicle = p.seat = -1;
    p.trip = p.tripT = 0;
    p.tripOut = false;
  }
  // ¿Entra parado un soldado en este punto (marco del vehículo) y se llega desde donde está?
  exitFloor(v) {
    // Con el techo en el suelo el origen del chasis queda elevado.
    return overturned(v) ? max(height(v.x, v.z), v.y - chassisOf(v).hi) : v.y;
  }
  roomAt(p, v, lx, lz, from = p, wide = 0) {
    const [x, z] = toWorld(v, lx, lz),
      out = { ...p, x, z, y: height(x, z), vehicle: -1, seat: -1, vy: 0, trip: 0, tripT: 0, tripOut: false };
    // Sobre un puente o un piso, el suelo está más arriba que el terreno.
    stepPlayer(out, idle(p), DT, this.vehicles);
    if (hypot(out.x - x, out.z - z) > 0.05 || abs(out.y - this.exitFloor(v)) > 1.6) return null;
    return from && !this.clearWay(from.x, from.y, from.z, x, z, wide) ? null : out;
  }
  // Línea libre entre dos puntos a la altura del pecho; con wide, también a los costados.
  clearWay(x, y, z, tx, tz, wide = 0) {
    const dx = tx - x,
      dz = tz - z,
      d = hypot(dx, dz);
    if (d < 1e-3) return true;
    for (const s of wide ? [-wide, 0, wide] : [0]) if (obstacleDistance(x - (dz / d) * s, y + 1, z + (dx / d) * s, dx / d, 0, dz / d, d, 0, true) < d) return false;
    return true;
  }
  // Lo mismo para el cuerpo entero caminando: a la altura de las piernas y del pecho, y a los dos
  // lados, así no roza la pared con el hombro.
  walkWay(x, z, tx, tz) {
    const dx = tx - x,
      dz = tz - z,
      d = hypot(dx, dz);
    if (d < 1e-3) return true;
    const nx = (-dz / d) * 0.27,
      nz = (dx / d) * 0.27,
      from = height(x, z),
      rise = (height(tx, tz) - from) / d;
    for (const h of [0.6, 1, 1.5])
      for (const s of [-1, 0, 1]) if (obstacleDistance(x + nx * s, from + h, z + nz * s, dx / d, rise, dz / d, d, 0, true) < d - 1e-6) return false;
    return true;
  }
  // ¿Hay otro vehículo atravesado en el tramo?
  carBetween(own, x, z, tx, tz) {
    return this.vehicles.some((o) => o !== own && !o.absent && abs(o.x - x) + abs(o.z - z) < 14 && throughBox(toLocal(o, x, z), toLocal(o, tx, tz), kindOf(o).w + 0.3, kindOf(o).d + 0.3));
  }
  // Elige por qué lado y por dónde caminar entre el punto de afuera y su lugar. Si al lado de la
  // puerta no hay espacio (pared, otro vehículo), trepa derecho desde donde está.
  route(p, v, a) {
    const k = kindOf(v),
      // Cada uno sube por su puerta, aunque haya que dar la vuelta. La escotilla del tanque queda al medio.
      spot = inner(v, p.seat, seatSpot(p, v))[0],
      own = abs(spot) < 0.3 || (v.kind && p.seat) ? (a[0] < 0 ? -1 : 1) : sign(spot),
      near = abs(a[0]) < 0.3 ? own : a[0] < 0 ? -1 : 1,
      // Por la otra puerta delantera solo si ese asiento está vacío: se corre por adentro.
      mate = v.kind || isQuad(v) || own === near ? null : p.seat === 0 ? (isTruck(v) ? 2 : 1) : (isTruck(v) ? p.seat === 2 : p.seat === 1) ? 0 : null,
      // Atrás del 4×4 se sube por la cola, del lado de su asiento.
      tail = kindName(v) === 'jeep' && p.seat > 1,
      sides = tail ? [own] : own !== near ? (mate !== null && v.seats[mate] !== null ? [own] : [own, near]) : [near, -near],
      [ax, az] = toWorld(v, a[0], a[2]);
    let best = null;
    // Parado arriba de una piedra o de un piso, no hay vuelta que dar: sube desde ahí.
    for (const side of abs(a[1] + v.y - height(ax, az)) > 0.4 ? [] : sides) {
      const door = doorstep(v, k, p.seat, side);
      if (best) break;
      for (const way of WAYS) {
        const pts = [[a[0], a[2]], ...corners(k, a, door, way), door];
        if (way > 1 && pts.length < 3) continue;
        let ok = true,
          [x, z] = [ax, az];
        for (let i = 1; i < pts.length && ok; i++) {
          const [nx, nz] = toWorld(v, ...pts[i]);
          ok = !throughBox(pts[i - 1], pts[i], k.w + 0.1, k.d + 0.1) && this.walkWay(x, z, nx, nz) && !this.carBetween(v, x, z, nx, nz) && !!(i < pts.length - 1 || hypot(pts[i][0] - a[0], pts[i][1] - a[2]) > 0.05 ? this.roomAt(p, v, ...pts[i], null) : true);
          x = nx;
          z = nz;
        }
        if (!ok) continue;
        const time = tripTime(v, k, p.seat, side, a, way);
        if (!best || time < best.time - 0.05) best = { side, way, time };
      }
    }
    if (best && best.time < 5) return best;
    // Derecho a su lugar si no hay nada en el medio; si no, por el centro, que ya se sabe despejado.
    const [ex, , ez] = inner(v, p.seat, seatSpot(p, v)),
      [wx, wz] = toWorld(v, ex, ez),
      way = this.clearWay(ax, a[1] + v.y, az, wx, wz) && this.clearWay(wx, v.y, wz, ax, az) ? 0 : 4;
    return { side: near, way, time: tripTime(v, k, p.seat, near, a, way) };
  }
  startTrip(c, v, a, out, leap = false) {
    const p = c.p,
      { side, way, time } = leap ? { side: a[0] < 0 ? -1 : 1, way: 5, time: LEAP.time } : this.route(p, v, a);
    Object.assign(p, { trip: time, tripT: time, tripOut: out, tripA: a, tripSide: side, tripWay: way, ads: false, sprint: false });
    c.pending = false;
    seatPlayer(p, v);
  }
  // Lugares donde bajarse, en orden: su puerta, el resto alrededor y, si está encerrado, pegado a la
  // chapa. Devuelve el primero donde entra parado.
  wayOut(p, v) {
    const side = p.seat % 2 === 0 ? -1 : 1,
      k = kindOf(v),
      sx = k.w + 1,
      sz = k.d + 1,
      spots = [doorstep(v, k, p.seat, side), [sx * side, 0], [-sx * side, 0], [0, sz], [0, -sz]];
    for (const z of [sz - 1.25, 1.25 - sz]) spots.push([sx * side, z], [-sx * side, z]);
    for (const x of [side, -side]) for (const z of [0, 0.5, -0.5, 0.95, -0.95]) spots.push([(k.w + 0.45) * x, z * k.d]);
    for (const z of [k.d + 0.45, -k.d - 0.45]) for (const x of [0, 0.7, -0.7]) spots.push([x * k.w, z]);
    const [lx, , lz] = seatSpot(p, v),
      [x, z] = toWorld(v, lx, lz),
      from = { x, y: this.exitFloor(v), z };
    // Primero con lugar para todo el cuerpo; si no hay ninguno, por donde pase justo.
    for (const wide of [0.25, 0])
      for (const [a, b] of spots) {
        const out = this.roomAt(p, v, a, b, from, wide);
        if (out) return { out, at: [a, out.y - v.y, b] };
      }
    return null;
  }
  // Terminó de bajar: queda parado donde llegó, o en el lugar libre más cercano si el vehículo se
  // movió contra algo mientras tanto. Si no hay ninguno, vuelve a su asiento.
  stepOff(c) {
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (!v) return this.unseat(p);
    const [lx, lz] = toLocal(v, p.x, p.z),
      out = this.roomAt(p, v, lx, lz, null) || this.wayOut(p, v)?.out;
    if (!out) {
      p.trip = p.tripT = 0;
      p.tripOut = false;
      seatPlayer(p, v);
      return;
    }
    const speed = abs(v.speed || 0);
    this.unseat(p);
    Object.assign(p, out);
    if (speed >= LEAP.roll) this.tumble(c, v, lx);
    else if (speed > 1) {
      // Cae parado y sigue unos pasos con el envión del vehículo.
      p.vx = -sin(v.yaw) * v.speed + sign(lx) * cos(v.yaw) * 1.2;
      p.vz = -cos(v.yaw) * v.speed - sign(lx) * sin(v.yaw) * 1.2;
      p.brake = BRAKE.time;
      p.ground = true;
    }
  }
  // Al tirarse de un vehículo en movimiento: caída con inercia (evita salir disparando al instante).
  tumble(c, v, lx) {
    const p = c.p,
      speed = abs(v.speed || 0);
    p.ragdoll = clamp(0.9 + speed * 0.045, 1.05, 1.9);
    p.vx = -sin(v.yaw) * v.speed * 0.65 + (lx > 0 ? 1 : -1) * cos(v.yaw) * 1.4;
    p.vz = -cos(v.yaw) * v.speed * 0.65 - (lx > 0 ? 1 : -1) * sin(v.yaw) * 1.4;
    p.vy = 2.3;
    p.ground = false;
    p.ads = p.sprint = false;
    c.pending = false;
    this.event('ragdoll', { id: p.id, dur: p.ragdoll, speed });
  }
  // Se arrepintió mientras subía. Si todavía iba a pie, se queda donde está; si ya estaba trepando, desanda la
  // misma subida (cierra la puerta incluida) y queda parado afuera, junto a la puerta.
  backOut(c) {
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (!v || p.tripOut || p.tripWay === 5) return;
    c.use = 0.35;
    if (walkingUp(p, v)) return this.stepOff(c);
    p.trip = max(DT, p.tripT - p.trip);
    p.tripOut = true;
    c.backing = true;
  }
  useJeep(c) {
    const p = c.p;
    if (c.use > 0) return;
    if (p.trip > 0) return this.backOut(c);
    c.use = 0.35;
    const v = this.vehicles[p.vehicle];
    if (v) {
      const way = this.wayOut(p, v);
      if (!way) return;
      // Volcado: sale gateando por donde pueda, sin la animación de la puerta.
      if (overturned(v)) {
        this.unseat(p);
        Object.assign(p, way.out);
        return;
      }
      // En marcha no se baja caminando: abre y salta para el costado. De un blindado sale igual por la
      // escotilla, y se tira recién desde arriba.
      this.startTrip(c, v, way.at, true, !v.kind && abs(v.speed || 0) >= LEAP.from);
      return;
    }
    if (p.ragdoll > 0) return;
    const near = this.vehicles
      .filter(
        (j) =>
          j.hp > 0 &&
          mayBoard(p, j) &&
          j.seats.includes(null) &&
          abs(j.speed || 0) <= BOARD_SPEED &&
          dist(p, j) <= kindOf(j).use &&
          abs(p.y - j.y) < kindOf(j).h + 0.8,
      )
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (!near) {
      // Uno volcado al lado: lo empuja hasta dejarlo sobre las ruedas.
      const flat = this.vehicles.find((j) => j.hp > 0 && overturned(j) && !j.raise && abs(j.speed) < 1.5 && dist(p, j) <= kindOf(j).use + 0.6 && abs(p.y - j.y) < 3);
      if (flat && rightUp(flat)) this.event('flip', { id: p.id, vehicle: flat.id });
      return;
    }
    const d = dist(p, near);
    if (d > 0 && obstacleDistance(p.x, p.y + 1, p.z, (near.x - p.x) / d, 0, (near.z - p.z) / d, d) < d)
      return;
    const [ax, az] = toLocal(near, p.x, p.z),
      a = [ax, p.y - near.y, az];
    // Tomado al otro bando: desde ahora es del que se sube, hasta que se destruya o vuelva a su base.
    if (near.team !== p.team) (near.team = p.team), this.event('taken', { vehicle: near.id, id: p.id });
    p.bag = 0;
    p.vehicle = near.id;
    p.seat = freeSeat(near);
    near.seats[p.seat] = p.id;
    // Con las manos ocupadas (volante, blindado, ametralladora) la recarga a medias se corta sin
    // sumar balas; el acompañante la termina sentado.
    if (this.busyHands(p)) p.reload = 0;
    this.startTrip(c, near, a, false);
  }
  busyHands(p) {
    const v = this.vehicles[p.vehicle];
    return !!v && (p.seat === 0 || v.kind === 1 || p.seat === gunSeat(v));
  }
  // Pasa al asiento siguiente del mismo vehículo, sin bajarse, si está libre o si va un bot
  // (que le deja el lugar y toma el suyo). El volante solo se suelta despacio, para no dejar un
  // vehículo lanzado sin nadie que lo maneje.
  swapSeat(c) {
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (!v || v.hp <= 0 || c.use > 0 || p.hp <= 0 || p.trip > 0) return;
    if (p.seat === 0 && abs(v.speed) > 4) return;
    const order = seatOrder(v),
      next = order.map((_, i) => order[(order.indexOf(p.seat) + 1 + i) % order.length]).slice(0, -1),
      mate = (i) => this.clients.get(v.seats[i]);
    const to = next.find((i) => v.seats[i] === null || mate(i)?.bot);
    if (to !== undefined) {
      const bot = mate(to);
      v.seats[p.seat] = null;
      if (bot) {
        v.seats[p.seat] = bot.p.id;
        bot.p.seat = p.seat;
        bot.p.reload = 0;
        bot.p.trip = bot.p.tripT = 0;
        bot.p.tripOut = false;
        seatPlayer(bot.p, v);
      }
      v.seats[to] = p.id;
      p.seat = to;
      p.reload = 0;
      p.ads = false;
      c.pending = false;
      c.use = 0.35;
      seatPlayer(p, v);
    }
  }
  kill(c, attacker, weapon, head = false) {
    const p = c.p;
    // Invulnerable (panel de desarrollo, solo en práctica).
    if (c.god && this.practice) return void (p.hp = 100);
    this.unseat(p);
    this.letGo(c);
    p.hp = 0;
    c.wrap = null;
    p.wound = p.wrap = c.gash = 0;
    p.hauled = false;
    p.deaths++;
    // Queda caído en el lugar y se desangra hasta que un médico lo levante o se rinda.
    p.respawn = MEDIC.bleed;
    c.hold = c.sale = false;
    c.heldAt = undefined;
    p.down = true;
    // Contra una pared queda sentado; si no, una de varias posturas (la misma para todos).
    p.fall = chooseFall(p, p.deaths);
    c.last = FINISH.life;
    p.revive = 0;
    p.stun = p.ko = p.bag = 0;
    c.downAt = this.time;
    c.reviving = 0;
    c.helping = null;
    p.reload = p.protect = p.rise = p.ragdoll = p.brake = 0;
    p.blown = false;
    p.ads = p.moving = p.sprint = false;
    c.pending = false;
    p.calm = 0;
    attacker.kills++;
    this.scores[attacker.team] += 2;
    this.event('kill', { killer: attacker.id, victim: p.id, weapon, ...(head ? { head } : {}) });
  }
  // ¿Se le puede tirar a este soldado? Vivo, o caído del otro bando hace un momento: las balas de la
  // misma ráfaga que lo volteó no lo rematan.
  standing(c, team) {
    const p = c.p;
    return p.hp > 0 || (p.down && p.team !== team && p.vehicle < 0 && this.time - (c.downAt ?? 0) > FINISH.grace);
  }
  // Golpe a un herido en el piso. Devuelve si lo remató.
  finish(c, by, weapon, damage, x = 0, y = 0, z = 0) {
    const p = c.p;
    if (p.hp > 0 || !p.down || this.time - (c.downAt ?? 0) <= FINISH.grace) return false;
    c.last = (c.last ?? FINISH.life) - damage;
    if (c.last > 0) return false;
    // Ya no se puede reanimar ni arrastrar. La baja y su puntaje se contaron cuando cayó: el remate
    // suma un solo punto y no otra baja.
    this.gone(c);
    if (by.team !== p.team) this.scores[by.team] += FINISH.score;
    const l = Math.hypot(x, y, z) || 1;
    this.event('finish', { killer: by.id, victim: p.id, weapon, dx: r2(x / l), dy: r2(y / l), dz: r2(z / l), seed: (Math.random() * 1e9) | 0 });
    return true;
  }
  // Muerto del todo: se corta la reanimación y reaparece con la espera de siempre.
  gone(c) {
    const p = c.p;
    p.blown = true;
    p.down = false;
    p.revive = 0;
    p.respawn = min(p.respawn, MEDIC.minRespawn);
    c.reviving = 0;
    if (c.medic?.helping === c) c.medic.helping = null;
    c.medic = null;
  }
  // Balazo en el casco: puede noquear en vez de matar. Devuelve si quedó noqueado.
  knock(c, raw, before, by, body = false) {
    const p = c.p;
    // Ocho de cada diez matan; en el suelo ya noqueado, o si hace poco zafó de otro, siempre.
    if (p.vehicle >= 0 || p.ko > 0 || p.ragdoll > 0 || this.time < (c.koNext || 0) || this.luck() >= (body ? KO.body : KO.chance)) {
      p.hp = 0;
      return false;
    }
    // Nunca queda con más vida de la que tenía: el tiro siempre lastima.
    const between = ([a, b]) => a + this.luck() * (b - a);
    p.hp = max(1, min(before - 1, Math.round(between(body ? KO.left : KO.life))));
    p.ko = body ? between(KO.short) : KO.min + this.luck() * (KO.max - KO.min);
    c.koNext = this.time + p.ko + KO.again;
    c.koSeed = this.luck();
    this.letGo(c);
    c.wrap = c.helping = null;
    p.wrap = p.reload = p.rise = p.calm = p.brake = p.protect = 0;
    p.wrapMate = p.ads = p.sprint = p.moving = false;
    p.prone = p.crouch = true;
    p.pose = 2;
    p.fall = chooseFall(p, p.deaths + 1);
    c.pending = false;
    // La granada que tenía en la mano no llega a soltarla.
    if (c.tossing) (c.tossing = null), p.grenades++, (p.throwing = 0);
    p.bag = 0;
    this.event('ko', { id: p.id, by: by.id, body, dur: Math.round(p.ko * 100) / 100 });
    return true;
  }
  luck() {
    return globalThis.SUERTE ?? Math.random(); // las pruebas la fijan (test-server/suerte.mjs)
  }
  // Muerto por una explosión fuerte: el cuerpo sale despedido (ragdoll) y ya no se puede
  // reanimar. Todos reciben el centro de la explosión, la fuerza y la misma semilla, así cada
  // pantalla calcula el mismo vuelo.
  fling(c, x, y, z, strength) {
    const p = c.p;
    if (p.hp > 0) return;
    // No queda caído arrastrándose: muerto del todo, reaparece en la base como antes de reanimar.
    this.gone(c);
    this.event('fling', { id: p.id, x: r2(x), y: r2(y), z: r2(z), s: r2(clamp(strength, 0.2, 1.2)), seed: (Math.random() * 1e9) | 0 });
  }
  flight(delay,apply){
    if(delay<=DT)return apply();
    const at=this.time+delay;
    let i=this.flights.length;
    while(i && this.flights[i-1].at>at)i--;
    this.flights.splice(i,0,{at,apply});
  }
  fire(c) {
    const WEAPON=weaponOf(c.p.gun,c.p.kit), speed=velocity(c.p.gun,c.p.kit & KIT.SUPP), DROP=9.81/(2*speed**2);
    const p = c.p,
      ride = this.vehicles[p.vehicle];
    if (p.ragdoll > 0 || p.drag || crawling(p)) {
      c.pending = false;
      return;
    }
    if (ride && p.seat === gunSeat(ride)) {
      c.pending = false;
      return this.heavy(c, ride);
    }
    if (ride?.kind === 1) {
      if (p.seat === 0) this.cannon(c, ride);
      return;
    }
    if (!p.ammo || p.reload > 0 || p.bag > 0 || p.seat === 0 || (WEAPON.rocket && p.vehicle >= 0)) {
      c.pending = false;
      return;
    }
    // Saliendo del pique: el disparo espera a que el arma esté al frente y sale adonde apunta.
    if (p.rise > 0) {
      c.pending = true;
      return;
    }
    // Selector de tiro (las versiones que no lo mandan siguen en automático). Al cumplir el tope hay que soltar y volver a
    // apretar; la ráfaga sale entera aunque se suelte antes. Apretar un pelo antes de tiempo no se pierde.
    const tope = topeDe(modosDe(p.gun).includes(c.input.modo) ? c.input.modo : 0);
    if ((c.cuenta || 0) >= tope) {
      c.pending = false;
      return;
    }
    if (c.shot > 1e-6) {
      if (tope < Infinity && !c.cuenta && c.shot < 0.15) c.pending = true;
      return;
    }
    c.cuenta = (c.cuenta || 0) + 1;
    c.pending = tope === 3 && c.cuenta < 3;
    // La cadencia no cae en pasos exactos del servidor: el resto pasa al tiro siguiente. Sin esto,
    // todas las automáticas terminaban tirando igual.
    c.shot = 60 / WEAPON.rpm + (c.shot > -DT + 1e-6 ? min(0, c.shot) : 0);
    if (WEAPON.rocket) return this.rocket(c);
    if(p.gun!==5)p.ammo--;
    if (p.gun !== 5) this.libro.tiro(c, p.gun);
    p.protect = 0;
    c.lastFire = this.time;
    // El láser encendido cierra la dispersión sin apuntar.
    const spread =
      (p.ads ? 0.0012 * (WEAPON.ads ?? 1) : 0.0105 * (WEAPON.hip ?? 1) * (p.beam && p.kit & KIT.LASER ? 0.65 : 1)) *
        poseSpread(p) * (p.moving ? 1 + (2 * (WEAPON.move ?? 1) - 1) * strideOf(p) : 1) *
        (WEAPON.brace && (p.crouch || p.prone) ? WEAPON.brace : 1) * (1 + (SHOCK.spread - 1) * dizzy(p)) +
      0.004 * dizzy(p) +
      (!p.ground ? 0.035 : 0);
    // Escopeta: cada posta es un rayo propio dentro del cono; el aviso de impacto llega junto.
    const n = WEAPON.pellets || 1,
      volley = { tracer: !!(p.kit & KIT.TRACER) && (c.rounds = (c.rounds || 0) + 1) % TRACER_EVERY === 0, left: n, damage: 0, kill: false, head: false, target: -1, bled: 0, gun: p.gun };
    const aim = Math.random() * 2 * Math.PI,
      off = Math.sqrt(Math.random()) * spread;
    // Un acompañante tira desde su asiento tal como lo veía: con el vehículo inclinado y donde estaba en su pantalla. Si
    // no, en movimiento las balas caían varios metros al costado de la mira.
    let eye = null;
    if (ride && !c.isBot && !(p.trip > 0)) {
      const seen = this.past(c.input.vt + 0.04)?.vehicles[ride.id];
      eye = seatEye(p.seat, seen ? { ...ride, ...seen } : ride);
    }
    for (let i = 0; i < n; i++) this.ray(c, WEAPON, speed, DROP, p.pitch + sin(aim) * off, p.yaw + cos(aim) * off, n > 1 ? WEAPON.cone * (i ? 1 : 0.2) : 0, volley, i, eye);
  }
  ray(c, WEAPON, speed, DROP, pitch, yaw, cone, volley, index, eye = null) {
    const p = c.p;
    if (cone) {
      const angle = Math.random() * 2 * Math.PI,
        radius = Math.sqrt(Math.random()) * cone;
      pitch += sin(angle) * radius;
      yaw += cos(angle) * radius;
    }
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    const x = eye ? eye.x : p.x,
      y = eye ? eye.y : p.y + eyeHeight(p),
      z = eye ? eye.z : p.z;
    let range = obstacleDistance(x, y, z, dx, dy, dz, p.gun===5?2:WEAPON.pellets?140:520, DROP),
      target = null,
      car = null,
      item = null, // bidón, rueda u otra cosa suelta que tocó
      head = false;
    // Compensación de lag: los demás se revisan donde estaban en la pantalla del tirador.
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      const v = then ? { ...now, ...then.vehicles[now.id] } : now,
        k = kindOf(v);
      if (v.id === p.vehicle) continue; // los restos quemados también frenan las balas
      const {t}=vehicleHit(v,x,y,z,dx,dy,dz,DROP);
      if (t < range) {
        range = t;
        car = now;
      }
      const g = looseHit(v, x, y, z, dx, dy, dz, DROP);
      if (g.i >= 0 && g.t <= range + (car === now ? 0.4 : 0)) (item = [now, g.i]), (range = min(range, g.t));
      else if (car === now) item = null;
      const s = guardHit(v, x, y, z, dx, dy, dz, DROP);
      if (s < range) (range = s), (car = now), (item = null);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (!this.standing(other, p.team) || other.p === p || (p.vehicle >= 0 && q.vehicle === p.vehicle)) continue;
      if (this.vehicles[q.vehicle]?.kind === 1 && !onHatch(q) && !(q.trip > 0)) continue; // dentro del blindado
      const {body,face}=soldierHit(q,x,y,z,dx,dy,dz,DROP);
      if (min(body, face) < range) {
        range = min(body, face);
        target = other;
        car = item = null;
        head = face <= body;
      }
    }
    this.shatter(crossed(x, y, z, dx, dy, dz, range, DROP), x, y, z);
    const shot = encodeShot({
      id: p.id,
      x,
      y,
      z,
      tx: x + dx * range,
      ty: y + dy * range - DROP * range * range,
      tz: z + dz * range,
      gun:p.gun, quiet: !!(p.kit & KIT.SUPP), pellet: index > 0, tracer: volley.tracer,
    });
    for (const { ws } of this.clients.values()) if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(shot);
    if (this.phase !== 'playing') return;
    const melee=p.gun===5,suppressed=!!(p.kit & KIT.SUPP);this.flight(range/speed,()=>{
    if (item && !melee) this.jar(item[0], item[1], WEAPON.damage, dx, dy, dz);
    let damage = 0,
      kill = false;
    if (target && target.p.hp>0 && target.p.team !== p.team && target.p.protect <= 0) {
      const q = target.p;
      // El silenciador baja un poco la velocidad de la bala: pierde daño antes.
      const scale = suppressed
        ? 1 - (WEAPON.falloff ? WEAPON.falloff + 0.06 : 0.38) * SUPP_STYLE[styleOf(p.kit, KIT.SV)].lejos * clamp((range - 45) / 125, 0, 1)
        : 1 - (WEAPON.falloff ?? 0.32) * clamp((range - (WEAPON.from ?? 65)) / (WEAPON.span ?? 135), 0, 1);
      const raw = Math.round(WEAPON.damage * scale * (head ? 1.85 : 1)),
        before = q.hp;
      damage = min(q.hp, raw);
      q.hp -= damage;
      if (((head && !melee) || (!head && !melee && !q.hp)) && this.knock(target, raw, before, p, !head)) (damage = before - q.hp), (volley.ko = true);
      if (volley.bled++ < 3) this.event('blood',{x:x+dx*range,y:y+dy*range-DROP*range*range,z:z+dz*range,dx,dy:dy-2*DROP*range,dz,head});
      target.rest = 0;
      this.gash(target, damage, p);
      say(target.ws, { t: 'event', kind: 'hurt', id: p.id, damage, x: p.x, z: p.z });
      // Tirador: el rival queda marcado para todo su equipo.
      if (c.role === 3 && q.hp > 0) this.spot(p, q);
      if (q.hp <= 0) {
        kill = true;
        this.kill(target, p, 0, head);
      }
    } else if (target && target.p.hp <= 0 && target.p.down && target.p.team !== p.team) {
      // Herido en el piso: en la cabeza o con el cuchillo es uno solo; al cuerpo, unos pocos.
      damage = melee || head ? FINISH.life : WEAPON.damage;
      if (volley.bled++ < 3) this.event('blood', { x: x + dx * range, y: y + dy * range - DROP * range * range, z: z + dz * range, dx, dy: dy - 2 * DROP * range, dz, head });
      kill = this.finish(target, p, 0, damage, dx, dy, dz);
    } else if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      damage = melee?0:this.hurtVehicle(car, kindOf(car).bullet * (WEAPON.pellets ? 0.3 : 1), p);
      kill = damage < 0;
      damage = abs(damage);
    }
    volley.damage += damage;
    volley.kill ||= kill;
    volley.head ||= !!damage && head;
    if (damage && target) volley.target = target.p.id;
    if (!--volley.left && volley.damage)
      this.libro.acierto(c, volley.gun), say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: volley.target, damage: volley.damage, head: volley.head, kill: volley.kill, ko: !!volley.ko && !volley.kill });
    });
  }
  // Lanzacohetes: el cohete sale lento, con poca caída, y se decide al disparar adónde llega
  // (como el cañón). Contra blindados usa el mismo blindaje por placas, con su perforación.
  rocket(c) {
    const p = c.p;
    p.ammo--;
    p.protect = 0;
    c.lastFire = this.time;
    const spread = (p.ads ? ROCKET.adsSpread : ROCKET.spread) * (p.moving ? 1.6 : 1) * (1 + dizzy(p)) + (!p.ground ? 0.05 : 0);
    const angle = Math.random() * 2 * Math.PI,
      radius = Math.sqrt(Math.random()) * spread;
    const pitch = p.pitch + sin(angle) * radius,
      yaw = p.yaw + cos(angle) * radius;
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    const x = p.x,
      y = p.y + eyeHeight(p),
      z = p.z,
      drop = ROCKET.gravity / (2 * ROCKET.speed ** 2);
    let range = obstacleDistance(x, y, z, dx, dy, dz, ROCKET.range, drop),
      car = null,
      seen = null,
      target = null;
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      const w = then ? { ...now, ...then.vehicles[now.id] } : now;
      const t = vehicleHit(w, x, y, z, dx, dy, dz, drop).t;
      if (t < range) (range = t), (car = now), (seen = w);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (!this.standing(other, p.team) || other.p === p || (this.vehicles[q.vehicle]?.kind === 1 && !onHatch(q) && !(q.trip > 0))) continue;
      const { face, body } = soldierHit(q, x, y, z, dx, dy, dz, drop);
      const t = min(face, body);
      if (t < range) (range = t), (target = other), (car = seen = null);
    }
    const tx = x + dx * range,
      ty = y + dy * range - drop * range * range,
      tz = z + dz * range,
      armed = range >= ROCKET.arm,
      ddy = dy - 2 * drop * range;
    let armor = null;
    if (armed && car?.kind === 1 && car.hp > 0 && car.team !== p.team) {
      const hit = armorHit(seen, { x: tx, y: ty, z: tz }, { x: dx, y: ddy, z: dz }, range, Math.random, false, ROCKET);
      armor = { target: car.id, shooter: p.id, res: hit.result, plate: hit.plate, angle: hit.angle, eff: hit.eff, pen: hit.pen, ammo: hit.ammo };
      if (hit.ricochet) Object.assign(armor, { rx: hit.ricochet.x, ry: hit.ricochet.y, rz: hit.ricochet.z });
    }
    // fly: segundos de vuelo; end: 0 explota, 1 se desvía en el blindaje, 2 no llegó a armarse.
    const fly = range / ROCKET.speed,
      end = !armed ? 2 : armor?.res === RICOCHET ? 1 : 0;
    this.shatter(crossed(x, y, z, dx, dy, dz, range, drop), x, y, z);
    this.event('rocket', { id: p.id, x, y, z, tx, ty, tz, fly: Math.round(fly * 1000) / 1000, end, dx, dy: ddy, dz, ...(armor?.rx !== undefined ? { rx: armor.rx, ry: armor.ry, rz: armor.rz } : {}) });
    if (this.phase !== 'playing') return;
    this.flight(fly, () => {
      let hits = 0,
        kills = 0;
      const enemyCar = car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team);
      if (!armed) {
        // Muy cerca no se arma: golpea pero no explota.
        if (enemyCar) {
          const r = this.hurtVehicle(car, ROCKET.dud, p);
          hits++;
          if (r < 0) kills++;
        } else if (target && target.p.hp > 0 && target.p.team !== p.team && target.p.protect <= 0) {
          const q = target.p;
          q.hp = max(0, q.hp - ROCKET.dud * 1.5);
          this.gash(target, ROCKET.dud * 1.5, p);
          say(target.ws, { t: 'event', kind: 'hurt', id: p.id, damage: ROCKET.dud * 1.5, x: p.x, z: p.z });
          hits++;
          if (!q.hp) (this.kill(target, p, 4), kills++);
        }
        if (hits) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
        return;
      }
      if (enemyCar) {
        let amount = ROCKET.soft;
        if (armor) {
          this.event('plate', { x: tx, y: ty, z: tz, id: p.id, zone: PLATES[armor.plate].name, angle: armor.angle, penetrated: armor.res === PIERCED, dx, dy: ddy, dz, rocket: true, ...armor });
          amount =
            armor.res === PIERCED
              ? armor.ammo
                ? car.hp
                : ROCKET.direct * PLATES[armor.plate].dmg * (0.9 + 0.2 * Math.random())
              : ROCKET.direct * (armor.res === RICOCHET ? 0.02 : ROCKET.blocked);
        }
        const r = this.hurtVehicle(car, amount, p, armor?.res === PIERCED ? armor.plate : -1, !!armor?.ammo);
        hits++;
        if (r < 0) kills++;
        if (armor?.res === RICOCHET) {
          say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
          return;
        }
      }
      if (target && target.p.hp > 0 && target.p.team !== p.team && target.p.protect <= 0) {
        target.p.hp = 0;
        this.kill(target, p, 4);
        this.fling(target, tx, ty, tz, 1.15);
        hits++;
        kills++;
      }
      this.event('blast', { id: p.id, x: tx, y: ty, z: tz, rocket: true, dx, dy: ddy, dz });
      const r = this.explode(tx, ty, tz, p.id, p.team, ROCKET.radius, ROCKET.damage, ROCKET.carRadius, ROCKET.carDamage, car);
      if (coast) hits += this.hurtObras(tx, ty, tz, DANO.cohete, p);
      hits += r.hits;
      kills += r.kills;
      if (hits) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
    });
  }
  // Lanza una granada en la dirección de la mira, con un poco de elevación.
  // Al soltar, la granada sale de la mano un instante después, cuando el brazo pasa adelante.
  toss(c, soft = false) {
    const p = c.p;
    c.toss = 1.6;
    p.grenades--;
    p.throwing = THROW.from;
    p.protect = 0;
    c.lastFire = this.time;
    c.tossing = { at: this.time + THROW.leave, yaw: p.yaw, pitch: p.pitch, soft };
  }
  release(c) {
    const p = c.p,
      { yaw, pitch, soft } = c.tossing;
    c.tossing = null;
    // Los bots calculan el tiro como si estuvieran quietos.
    const g = launch({ x: p.x, y: p.y + eyeHeight(p), z: p.z }, yaw, pitch, soft, c.bot ? null : p);
    // Lo bajaron con la granada en la mano: se le cae.
    if (p.hp <= 0) Object.assign(g, { x: p.x, y: p.y + 0.9, z: p.z, vx: g.vx * 0.06, vy: 0.4, vz: g.vz * 0.06 });
    this.grenades.push({ id: this.nextGrenade++ % 65535 || 1, owner: p.id, team: p.team, ...g, fuse: GRENADE.fuse });
  }
  // Choque contra una pared u otro vehículo: el 4×4 pierde vida y se abolla en la zona del golpe.
  // Golpes del paso: contra algo firme, contra otro vehículo, o al caer. El otro vehículo también lo siente.
  bumps(v, driver) {
    if (v.hit > 4) this.crash(v, v.hit + (v.hitBy >= 0 ? 0 : 0.6), v.hitZone, driver);
    const o = this.vehicles[v.hitBy];
    if (v.hit > 2 && o?.hit > 4 && o.hp > 0) this.crash(o, o.hit, o.hitZone, this.clients.get(o.seats[0]) || driver);
    if (o) o.hit = 0;
    if (v.bump > 8 && v.hp > 0 && this.time - (v.bumpAt ?? -9) > 0.5) {
      v.bumpAt = this.time;
      this.crash(v, v.bump - 3.2, v.pitch < 0 ? 0 : 1, driver);
    }
    if (!overturned(v)) return void (v.tipped = 0);
    v.tipped = (v.tipped || 0) + DT;
    // Al volcar, los que iban sueltos (cuatriciclo y ametralladora) salen despedidos.
    if (v.tipped <= DT * 1.5 && !v.kind)
      v.seats.forEach((id, i) => {
        const c = this.clients.get(id);
        if (!c || !(isQuad(v) || i === gunSeat(v))) return;
        const way = this.wayOut(c.p, v);
        if (!way) return;
        this.unseat(c.p);
        Object.assign(c.p, way.out);
        this.tumble(c, v, way.at[0]);
      });
    // Los bots lo enderezan solos; a una persona le toca bajarse y darlo vuelta.
    const crew = v.seats.map((id) => this.clients.get(id)).filter(Boolean);
    if (v.tipped > 3 && abs(v.speed) < 1 && crew.length && crew.every((c) => c.bot)) rightUp(v);
  }
  // La onda de una explosión empuja y sacude a los vehículos livianos.
  shove(v, x, y, z, power) {
    const dx = v.x - x,
      dz = v.z - z,
      l = hypot(dx, dz) || 1,
      k = power * min(1, (2300 / chassisOf(v).m) ** 0.7);
    if (k < 0.15) return;
    v.vx = (v.vx || 0) + (dx / l) * k * 0.9;
    v.vz = (v.vz || 0) + (dz / l) * k * 0.9;
    v.vy = (v.vy || 0) + k * 0.85;
    v.wx = (v.wx || 0) + (dz / l) * k * 0.55;
    v.wz = (v.wz || 0) - (dx / l) * k * 0.55;
    v.awake = true;
    v.spd = v.speed;
  }
  crash(v, drop, zone, driver) {
    if (v.kind === 1) {
      v.dents[zone] = min(1, v.dents[zone] + drop / 60);
      return;
    }
    const damage = Math.round(3.1 * max(0, drop - 4) ** 1.6);
    v.dents[zone] = min(1, v.dents[zone] + damage / 260 + 0.05);
    const who = driver?.p ?? { id: -1, team: 1 - v.team, kills: 0 };
    if (damage > 0) this.hurtVehicle(v, damage, who);
    // A mucha velocidad también se lastiman los ocupantes.
    if (drop > 14)
      for (const id of v.seats) {
        const c = this.clients.get(id);
        if (!c || c.p.hp <= 0) continue;
        const hurt = Math.round((drop - 14) * 7);
        c.p.hp = max(0, c.p.hp - hurt);
        this.gash(c, hurt, { id: c.p.id, team: 1 - c.p.team, kills: 0 });
        say(c.ws, { t: 'event', kind: 'hurt', id: -1, damage: hurt, x: v.x, z: v.z });
        if (!c.p.hp) this.kill(c, { id: c.p.id, team: 1 - c.p.team, kills: 0 }, -2);
      }
  }
  // Cayó desde alto: se lastima según los metros, y una caída fuerte lo deja unos segundos torpe. El
  // agua honda la amortigua.
  landed(c) {
    const p = c.p,
      damage = p.vehicle >= 0 || depthAt(p.x, p.z) > 0.9 ? 0 : min(p.hp, fallDamage(p.fell));
    p.fell = 0;
    if (!damage) return;
    const self = { id: p.id, team: 1 - p.team, kills: 0 };
    p.hp -= damage;
    c.rest = 0;
    if (damage >= FALL.heavy) (p.stun = max(p.stun || 0, 1.4)), (p.sprint = false);
    this.gash(c, damage, self);
    say(c.ws, { t: 'event', kind: 'hurt', id: p.id, damage, x: p.x, z: p.z });
    if (p.hp <= 0) this.kill(c, self, -5);
  }
  // Atropello: el rival a pie que agarra de frente (o marcha atrás). El daño crece con la velocidad
  // a la que se le viene encima y con el peso: el tanque aplasta casi parado, el 4×4 mata desde
  // unos 35 km/h y el cuatriciclo necesita ir fuerte. A los compañeros solo los empuja.
  runOver(v, driver) {
    const k = kindOf(v),
      dir = v.speed > 0 ? 1 : -1,
      fx = -sin(v.yaw) * dir,
      fz = -cos(v.yaw) * dir,
      armor = v.kind === 1,
      [from, per] = armor ? [1.5, 48] : isQuad(v) ? [4, 9] : [3, 15];
    if (!v.ran) v.ran = new Map();
    for (const c of this.clients.values()) {
      const p = c.p;
      const down = p.hp <= 0;
      if (p.team === v.team || (down && !this.standing(c, v.team)) || p.vehicle >= 0 || p.protect > 0) continue;
      const rx = p.x - v.x,
        rz = p.z - v.z,
        along = rx * fx + rz * fz;
      if (along < k.d * 0.3 || along > k.d + 0.75 || abs(rx * fz - rz * fx) > k.w + 0.3) continue;
      if (p.y > v.y + k.h - 0.35 || p.y + 1 < v.y) continue;
      // Cuenta a cuánto se le acerca: el que corre en la misma dirección recibe menos.
      const speed = abs(v.speed) - ((p.vx || 0) * fx + (p.vz || 0) * fz);
      if (speed < from || this.time - (v.ran.get(p.id) ?? -9) < 0.7) continue;
      v.ran.set(p.id, this.time);
      if (down) {
        // A un herido en el piso le pasa por arriba.
        const won = this.finish(c, driver.p, -3, Math.round((speed - from) * per + 12), fx, 0.15, fz);
        this.event('runover', { id: p.id, vehicle: v.id, x: p.x, y: p.y, z: p.z, s: Math.round(min(1, speed / 16) * 100) / 100 });
        say(driver.ws, { t: 'event', kind: 'hit', id: driver.p.id, target: p.id, damage: 1, head: false, kill: won });
        continue;
      }
      const damage = min(p.hp, Math.round((speed - from) * per + 12));
      p.hp -= damage;
      c.rest = 0;
      this.gash(c, damage, driver.p);
      say(c.ws, { t: 'event', kind: 'hurt', id: driver.p.id, damage, x: v.x, z: v.z });
      this.event('blood', { x: p.x, y: p.y + (p.prone ? 0.3 : 0.9), z: p.z, dx: fx, dy: 0.15, dz: fz, head: false });
      this.event('runover', { id: p.id, vehicle: v.id, x: p.x, y: p.y, z: p.z, s: Math.round(min(1, speed / 16) * 100) / 100 });
      say(driver.ws, { t: 'event', kind: 'hit', id: driver.p.id, target: p.id, damage, head: false, kill: p.hp <= 0 });
      if (p.hp <= 0) {
        this.kill(c, driver.p, -3);
        // El golpe lo despide hacia adelante; el tanque lento lo pasa por arriba y queda ahí.
        if (speed > 6) this.fling(c, p.x - fx * 1.6, p.y + 0.3, p.z - fz * 1.6, clamp(speed / 17, 0.35, 0.95));
      }
      if (!armor) v.speed *= isQuad(v) ? 0.78 : 0.92;
    }
  }
  // Marca la abolladura del lado por donde llegó una explosión.
  dent(v, x, z, amount) {
    const c = cos(v.yaw),
      s = sin(v.yaw),
      lx = (x - v.x) * c - (z - v.z) * s,
      lz = (x - v.x) * s + (z - v.z) * c;
    const zone = abs(lz) / kindOf(v).d > abs(lx) / kindOf(v).w ? (lz < 0 ? 0 : 1) : lx < 0 ? 2 : 3;
    v.dents[zone] = min(1, v.dents[zone] + amount);
  }
  // Daña un vehículo. Devuelve el daño, negativo si además mató a alguien.
  // plate: placa del blindado perforada por el cañón (-1 si fue otra cosa); ammo: detonó la munición.
  // Tiro en una cosa suelta de un vehículo liviano: aguanta un poco y después sale volando para
  // donde iba la bala. v.lost guarda cuáles ya no están (un bit por cosa).
  jar(v, i, damage, dx, dy, dz) {
    const q = looseOf(v)[i];
    if (!q || v.hp <= 0 || (v.lost || 0) >> i & 1) return;
    v.worn ??= {};
    v.worn[i] = (v.worn[i] || 0) + damage;
    if (v.worn[i] < q.hp) return this.event('jar', { vehicle: v.id, part: i });
    this.shed(v, i, dx, dy, dz, min(1.6, 0.7 + damage / 60));
  }
  shed(v, i, dx, dy, dz, power) {
    v.lost = (v.lost || 0) | (1 << i);
    this.event('shed', { vehicle: v.id, part: i, x: v.x, y: v.y, z: v.z, dx, dy, dz, power, seed: (Math.random() * 1e9) | 0 });
  }
  // Una explosión cerca arranca las cosas del lado que mira a la explosión.
  shake(v, x, y, z, power) {
    const a = cos(v.yaw),
      b = sin(v.yaw);
    looseOf(v).forEach((q, i) => {
      if ((v.lost || 0) >> i & 1 || Math.random() > power) return;
      const dx = v.x + q.at[0] * a + q.at[2] * b - x,
        dy = v.y + q.at[1] - y,
        dz = v.z - q.at[0] * b + q.at[2] * a - z,
        l = Math.hypot(dx, dy, dz) || 1;
      this.shed(v, i, dx / l, max(0.2, dy / l), dz / l, 1.1 + power);
    });
  }
  hurtVehicle(v, amount, attacker, plate = -1, ammo = false) {
    const damage = min(v.hp, Math.round(amount));
    v.hp -= damage;
    this.libro.golpe(v, attacker, damage);
    let killed = false;
    if (!v.hp) {
      // Los livianos pegan un salto al explotar; los restos siguen con el envión que traían.
      if (!v.kind && v.pitch !== undefined) {
        const a = Math.random() * 6.28;
        this.shove(v, v.x + sin(a), v.y, v.z + cos(a), 3.2);
      }
      v.respawn = this.garage[garageKind(v)];
      for (const id of [...v.seats]) {
        if (this.clients.has(id)) {
          const c = this.clients.get(id);
          this.kill(c, attacker, -1);
          // Los ocupantes salen despedidos desde el centro del vehículo que explota.
          this.fling(c, v.x, v.y + 0.4, v.z, v.kind === 1 ? 0.9 : 0.75);
          killed = true;
        }
      }
      // Cómo terminan los restos del blindado (la torreta vuela, la munición se cocina o arde)
      // y la semilla con la que todos ven volar las mismas piezas.
      const wreck = v.kind === 1 ? wreckFate(plate, ammo) : 0;
      // Qué le falta a los restos (torreta.js). Si la munición se cocina, a veces la torreta vuela después.
      v.lost = v.kind ? ((Math.random() * 128) | 0) << 1 | (wreck === WRECK_POP ? 1 : 0) : lostWheels(WHEELS[isTruck(v) ? 'truck' : isCargo(v) ? 'cargo' : isQuad(v) ? 'quad' : 'jeep'].length);
      v.popAt = wreck === WRECK_COOK && Math.random() < 0.35 ? this.time + 4 + Math.random() * 5 : 0;
      this.event('destroy', { lost: v.lost, vehicle: v.id, id: attacker.id, x: v.x, y: v.y, z: v.z, type: v.kind || 0, yaw: v.yaw, ty: v.ty || 0, wreck, plate, seed: (Math.random() * 1e9) | 0 });
    }
    return killed ? -damage : damage;
  }
  // Cañón del blindado: proyectil rápido con caída, explota al impactar.
  cannon(c, v) {
    if (v.cool > 0 || v.hp <= 0) return;
    const p = c.p;
    // Se terminó lo que estaba cargado: el cargador pasa solo a la otra munición, si queda.
    if (!(v.shells[v.shell] > 0)) {
      if (!pickShell(v, 1 - v.shell) && this.time - (v.dryAt ?? -9) > 1.2) {
        v.dryAt = this.time;
        say(c.ws, { t: 'event', kind: 'dry' });
      }
      return;
    }
    const shells = shellsOf(v),
      kind = v.shell,
      load = shells.kinds[kind];
    v.shells[kind]--;
    v.cool = shells.reload;
    p.protect = 0;
    c.lastFire = this.time;
    const yaw = v.yaw + (v.ty || 0),
      pitch = v.tp || 0;
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    const x = v.x + dx * CANNON.barrel,
      y = v.y + CANNON.pivot + dy * CANNON.barrel,
      z = v.z + dz * CANNON.barrel;
    const drop = 9.81 / (2 * CANNON.speed ** 2);
    let range = obstacleDistance(x, y, z, dx, dy, dz, 700, drop),
      car = null,
      seen = null, // el blindado como lo veía el tirador (compensación de lag)
      target = null;
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      const w = then ? { ...now, ...then.vehicles[now.id] } : now;
      if (w.id === v.id) continue;
      const t = vehicleHit(w, x, y, z, dx, dy, dz, drop).t;
      if (t < range) (range = t), (car = now), (seen = w);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (!this.standing(other, p.team) || (q.vehicle >= 0 && !(q.trip > 0))) continue;
      const {face,body}=soldierHit(q,x,y,z,dx,dy,dz,drop);const t=min(face,body);
      if (t < range) (range = t), (target = other), (car = seen = null);
    }
    const tx = x + dx * range,
      ty = y + dy * range - drop * range * range,
      tz = z + dz * range;
    // Contra otro blindado decide la placa: inclinación, espesor efectivo, perforación a esa
    // distancia y la chance de rebotar (penetration.js).
    let armor = null;
    // La placa se decide con el tanque donde estaba en la pantalla del tirador, que es donde
    // está el punto de impacto; con el de ahora, un tanque en marcha cambiaba de placa.
    if (car?.kind === 1 && car.hp > 0 && car.team !== p.team) {
      const hit = armorHit(seen, { x: tx, y: ty, z: tz }, { x: dx, y: dy - 2 * drop * range, z: dz }, range, Math.random, false, shellSpec(load, kind === HE));
      armor = { target: car.id, shooter: p.id, res: hit.result, plate: hit.plate, angle: hit.angle, eff: hit.eff, pen: hit.pen, ammo: hit.ammo };
      if (hit.ricochet) Object.assign(armor, { rx: hit.ricochet.x, ry: hit.ricochet.y, rz: hit.ricochet.z });
    }
    const penetrated = armor?.res !== RICOCHET;
    this.shatter(crossed(x, y, z, dx, dy, dz, range, drop), x, y, z);
    this.event('cannon', { bounce:!penetrated, shell: kind, id: p.id, vehicle: v.id, x, y, z, tx, ty, tz });
    if (this.phase !== 'playing') return;
    this.flight(range/CANNON.speed,()=>{
    let hits = 0,
      kills = 0;
    if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      // Contra 4×4 y cuatriciclo: el pesado los destruye de un tiro; el del IFV necesita dos
      // para el 4×4 y uno para el cuatriciclo, con cualquiera de las dos municiones.
      let amount = load.jeep;
      if (armor) {
        this.event('plate', { x: tx, y: ty, z: tz, id: p.id, zone: PLATES[armor.plate].name, angle: armor.angle, penetrated: armor.res === PIERCED, shell: kind, dx, dy: dy - 2 * drop * range, dz, ...armor });
        // Perforación: daño según la zona (la munición detonada lo destruye de una). Sin
        // perforar, solo el golpe y las esquirlas de adentro; el rebote apenas raspa.
        const base = load.direct;
        amount =
          armor.res === PIERCED
            ? armor.ammo
              ? car.hp
              : base * PLATES[armor.plate].dmg * (0.9 + 0.2 * Math.random())
            : base * (armor.res === RICOCHET ? 0.03 : load.blocked);
        this.mark(car, seen, armor.plate, tx, tz, amount);
      }
      const r = this.hurtVehicle(car, amount, p, armor?.res === PIERCED ? armor.plate : -1, !!armor?.ammo);
      hits++;
      if (r < 0) kills++;
      // Al rebotar el proyectil sigue de largo: no explota contra la chapa.
      if (armor?.res === RICOCHET) {
        if (hits) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
        return;
      }
    }
    if (target && target.p.hp>0 && target.p.team !== p.team && target.p.protect <= 0) {
      target.p.hp = 0;
      this.kill(target, p, 2);
      this.fling(target, tx, ty, tz, 1.2);
      hits++;
      kills++;
    }
    const r = this.explode(tx, ty, tz, p.id, p.team, load.radius, load.damage, load.carRadius, load.carDamage, car, 2);
    if (coast) hits += this.hurtObras(tx, ty, tz, DANO.canon(load), p);
    hits += r.hits;
    kills += r.kills;
    if (hits) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
    });
  }
  // Golpe de un proyectil en el blindaje: queda anotado en la zona, para la pantalla del tanque.
  mark(car, seen, plate, x, z, amount) {
    const add = min(1, amount / kindOf(car).hp * 1.6 + 0.06),
      lx = (x - seen.x) * cos(seen.yaw) - (z - seen.z) * sin(seen.yaw),
      lz = (x - seen.x) * sin(seen.yaw) + (z - seen.z) * cos(seen.yaw);
    if (plate >= 5) return void (car.scar = min(1, (car.scar || 0) + add));
    const zone = plate === 2 ? (lx < 0 ? 2 : 3) : plate === 3 || (plate === 4 && lz > 0) ? 1 : 0;
    car.dents[zone] = min(1, car.dents[zone] + add);
  }
  // Ametralladora pesada de la camioneta o de la escotilla del tanque: sale por la línea de mira del artillero, así pega donde
  // marca el alza a cualquier distancia (la caída se compensa como en un arma puesta en cero a 150 m).
  heavy(c, v) {
    const p = c.p,
      g = gunState(v);
    if (v.hp <= 0 || g.hot || this.time < (g.mgAt || 0)) return;
    // La cadencia no cae en pasos exactos del servidor: el resto se arrastra al tiro siguiente.
    g.mgAt = max(g.mgAt || 0, this.time - DT) + 60 / HMG.rpm - 1e-6;
    g.heat = min(1, (g.heat || 0) + HMG.heat);
    if (g.heat >= 1) g.hot = true;
    p.protect = 0;
    c.lastFire = this.time;
    const s = hmgSight(v),
      yaw = Math.atan2(-s.d.x, -s.d.z),
      zero = (9.81 / (2 * HMG.speed ** 2)) * 150,
      out = HMG.back + 0.35;
    this.mounted(c, v, s.x + s.d.x * out, s.y + s.d.y * out, s.z + s.d.z * out, yaw, Math.asin(clamp(s.d.y, -1, 1)) + zero, { ...HMG, kill: 5, shot: { coax: true, gun: 9 } });
  }
  // Ametralladora coaxial: la dispara el comandante desde la boca montada a la derecha del
  // mantelete. Balas comunes, sin munición limitada, pero se recalienta (COAX.heat/cool).
  coax(c) {
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (v?.kind !== 1 || p.seat !== 0 || v.hp <= 0 || v.hot || this.time < (v.mgAt || 0)) return;
    v.mgAt = this.time + 60 / COAX.rpm - 1e-6;
    v.heat = min(1, (v.heat || 0) + COAX.heat);
    if (v.heat >= 1) v.hot = true;
    p.protect = 0;
    c.lastFire = this.time;
    const then = this.past(c.input.vt);
    // Adónde apunta la mira: el mismo punto que marca el anillo del cañón (con la caída del
    // proyectil del cañón). La coaxial apunta desde su boca a ese punto, compensando la caída de
    // su propia bala, así pega en la marca a cualquier distancia y no solo a 36 m.
    const cy = v.yaw + (v.ty || 0),
      cp = v.tp || 0,
      ax = -sin(cy) * cos(cp),
      ay = sin(cp),
      az = -cos(cy) * cos(cp),
      ox = v.x + ax * CANNON.barrel,
      oy = v.y + CANNON.pivot + ay * CANNON.barrel,
      oz = v.z + az * CANNON.barrel,
      cdrop = 9.81 / (2 * CANNON.speed ** 2);
    let aim = obstacleDistance(ox, oy, oz, ax, ay, az, 700, cdrop);
    for (const now of this.vehicles) {
      if (now.id === v.id) continue;
      const w = then ? { ...now, ...then.vehicles[now.id] } : now;
      aim = min(aim, vehicleHit(w, ox, oy, oz, ax, ay, az, cdrop).t);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (!this.standing(other, p.team) || other.p === p || (q.vehicle >= 0 && !(q.trip > 0))) continue;
      const { body, face } = soldierHit(q, ox, oy, oz, ax, ay, az, cdrop);
      aim = min(aim, body, face);
    }
    aim = clamp(aim, 12, 700);
    const rx = cos(cy),
      rz = -sin(cy);
    const x = v.x + rx * COAX.x + ax * COAX.z,
      y = v.y + CANNON.pivot + COAX.y + ay * COAX.z,
      z = v.z + rz * COAX.x + az * COAX.z;
    const gx = ox + ax * aim - x,
      gz = oz + az * aim - z,
      flat = Math.hypot(gx, gz),
      gy = oy + ay * aim - cdrop * aim * aim - y + DROP * flat * flat;
    this.mounted(c, v, x, y, z, Math.atan2(-gx, -gz), Math.atan2(gy, flat), { ...COAX, speed: 850, kill: 3, shot: { coax: true } });
  }
  // Bala de un arma montada (coaxial o pesada) desde un punto y con una dirección ya resueltos.
  mounted(c, v, x, y, z, aimYaw, aimPitch, spec) {
    const p = c.p,
      then = this.past(c.input.vt),
      drop = 9.81 / (2 * spec.speed ** 2);
    const angle = Math.random() * 2 * Math.PI,
      radius = Math.sqrt(Math.random()) * spec.spread;
    const yaw = aimYaw + cos(angle) * radius,
      pitch = aimPitch + sin(angle) * radius;
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    let range = obstacleDistance(x, y, z, dx, dy, dz, 520, drop),
      target = null,
      car = null,
      item = null,
      head = false;
    for (const now of this.vehicles) {
      if (now.id === v.id) continue;
      const w = then ? { ...now, ...then.vehicles[now.id] } : now;
      const t = vehicleHit(w, x, y, z, dx, dy, dz, drop).t;
      if (t < range) (range = t), (car = now);
      const g = looseHit(w, x, y, z, dx, dy, dz, drop);
      if (g.i >= 0 && g.t <= range + (car === now ? 0.4 : 0)) (item = [now, g.i]), (range = min(range, g.t));
      else if (car === now) item = null;
      const s = guardHit(w, x, y, z, dx, dy, dz, drop);
      if (s < range) (range = s), (car = now), (item = null);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (!this.standing(other, p.team) || other.p === p || q.vehicle === v.id) continue;
      if (this.vehicles[q.vehicle]?.kind === 1 && !onHatch(q) && !(q.trip > 0)) continue; // dentro del blindado
      const {body,face}=soldierHit(q,x,y,z,dx,dy,dz,drop);
      if (min(body, face) < range) {
        range = min(body, face);
        target = other;
        car = item = null;
        head = face <= body;
      }
    }
    this.shatter(crossed(x, y, z, dx, dy, dz, range, drop), x, y, z);
    const shot = encodeShot({ id: p.id, x, y, z, tx: x + dx * range, ty: y + dy * range - drop * range * range, tz: z + dz * range, ...spec.shot, tracer: (v.rounds = (v.rounds || 0) + 1) % TRACER_EVERY === 0 });
    for (const { ws } of this.clients.values()) if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(shot);
    if (this.phase !== 'playing') return;
    this.flight(range/spec.speed,()=>{
    if (item) this.jar(item[0], item[1], spec.damage, dx, dy, dz);
    let damage = 0,
      ko = false,
      kill = false;
    if (target && target.p.hp>0 && target.p.team !== p.team && target.p.protect <= 0) {
      const q = target.p;
      const raw = Math.round(spec.damage * (1 - 0.3 * clamp((range - 80) / 150, 0, 1)) * (head ? 1.85 : 1)),
        before = q.hp;
      damage = min(q.hp, raw);
      q.hp -= damage;
      if ((head || !q.hp) && this.knock(target, raw, before, p, !head)) (damage = before - q.hp), (ko = true);
      this.event('blood',{x:x+dx*range,y:y+dy*range-drop*range*range,z:z+dz*range,dx,dy:dy-2*drop*range,dz,head});
      target.rest = 0;
      this.gash(target, damage, p);
      say(target.ws, { t: 'event', kind: 'hurt', id: p.id, damage, x: v.x, z: v.z });
      if (q.hp <= 0) {
        kill = true;
        this.kill(target, p, spec.kill, head);
      }
    } else if (target && target.p.hp <= 0 && target.p.down && target.p.team !== p.team) {
      damage = head ? FINISH.life : spec.damage;
      this.event('blood', { x: x + dx * range, y: y + dy * range - drop * range * range, z: z + dz * range, dx, dy: dy - 2 * drop * range, dz, head });
      kill = this.finish(target, p, spec.kill, damage, dx, dy, dz);
    } else if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      damage = this.hurtVehicle(car, lightArmor(car) && spec.light ? spec.light : kindOf(car).bullet * spec.car, p);
      kill = damage < 0;
      damage = abs(damage);
    }
    if (damage) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: target?.p.id ?? -1, damage, head, kill, ko });
    });
  }
  // Explosión: daño que cae con la distancia; las paredes cubren casi todo.
  blast(g) {
    this.event('blast', { id: g.owner, x: g.x, y: g.y, z: g.z });
    if (this.phase !== 'playing') return;
    const owner = this.clients.get(g.owner);
    const { hits, kills } = this.explode(g.x, g.y, g.z, g.owner, g.team, GRENADE.radius, GRENADE.damage, GRENADE.carVsRadius, GRENADE.carDamage),
      built = coast ? this.hurtObras(g.x, g.y, g.z, DANO.granada, owner?.p ?? { id: g.owner, team: g.team }) : 0;
    if (owner && hits + built) say(owner.ws, { t: 'event', kind: 'hit', id: g.owner, target: -1, damage: 0, head: false, kill: kills > 0 });
  }
  // Vidrios que se rompen: por una bala, una explosión o alguien que salta por la ventana.
  shatter(list, x, y, z) {
    for (const g of list) {
      if (g.broken) continue;
      g.broken = true;
      const d = hypot(g.x - x, g.y + g.h / 2 - y, g.z - z) || 1;
      this.event('glass', { i: g.i, dx: r2((g.x - x) / d), dz: r2((g.z - z) / d) });
    }
  }
  // F sobre una puerta: la abre o la cierra.
  door(c) {
    const p = c.p;
    if (p.vehicle >= 0 || p.hp <= 0 || p.drag || this.time < (c.doorAt || 0)) return;
    const d = doorNear(p);
    if (!d) return;
    c.doorAt = this.time + 0.35;
    const people = [...this.clients.values()].map((o) => o.p).filter((o) => o.hp > 0 && o.vehicle < 0);
    if (turnDoor(d, people)) this.event('door', { i: d.i, open: d.solid.fallen });
  }
  openings() {
    this.doorAt = (this.doorAt || 0) + 1;
    if (this.doorAt % 3) return;
    const list = [],
      bots = [];
    for (const { p, isBot } of this.clients.values())
      if (p.hp > 0 && p.vehicle < 0) {
        list.push(p);
        if (isBot) bots.push(p);
        const hit = bumped(p);
        if (hit.length) this.shatter(hit, p.x - (p.vx || 0), p.y + 1, p.z - (p.vz || 0));
      }
    tickDoors(bots, list, DT * 3, (d, open) => this.event('door', { i: d.i, open }));
  }
  // La onda aturde a cualquiera que esté cerca, sea del bando que sea y aunque no lo lastime.
  shock(x, y, z, radius) {
    const far = radius * SHOCK.reach;
    for (const { p } of this.clients.values()) {
      if (p.hp <= 0 || p.protect > 0) continue;
      const v = this.vehicles[p.vehicle],
        inside = v && !onHatch(p) && !(p.trip > 0);
      if (inside && v.kind === 1) continue;
      const cy = p.y + (p.prone ? 0.3 : p.crouch ? 0.9 : 1.5),
        d = hypot(p.x - x, cy - y, p.z - z);
      if (d >= far) continue;
      const wall = d > 0.5 && obstacleDistance(x, y + 0.25, z, (p.x - x) / d, (cy - y - 0.25) / d, (p.z - z) / d, d) < d - 0.3,
        k = (1 - d / far) * (wall ? SHOCK.cover : 1) * (inside ? 0.6 : 1);
      if (k < 0.12) continue;
      p.stun = max(p.stun || 0, SHOCK.time[0] + (SHOCK.time[1] - SHOCK.time[0]) * k);
      p.sprint = false;
    }
  }
  explode(gx, gy, gz, ownerId, team, radius, power, carRadius, carPower, skip = null, weapon = 1) {
    this.shatter(nearPanes(gx, gy + 0.3, gz, radius * 1.15), gx, gy, gz);
    const g = { x: gx, y: gy, z: gz, owner: ownerId, team };
    const owner = this.clients.get(g.owner),
      attacker = owner?.p ?? { id: g.owner, team: g.team, kills: 0 };
    let hits = 0,
      kills = 0;
    this.shock(gx, gy, gz, radius);
    for (const target of [...this.clients.values()]) {
      const q = target.p;
      // Adentro de un vehículo la chapa cubre, pero el que asoma por la escotilla del tanque no: le
      // llega lo que le pega de la cintura para arriba.
      const hatch = onHatch(q);
      const self = q.id === g.owner,
        down = q.hp <= 0;
      if ((down && !(q.down && this.time - (target.downAt ?? 0) > FINISH.grace)) || q.protect > 0 || (q.vehicle >= 0 && !hatch && !(q.trip > 0))) continue;
      if (q.team === g.team && !self) continue;
      const cy = q.y + (hatch ? 1.35 : q.prone ? 0.25 : q.crouch ? 0.6 : 1),
        d = hypot(q.x - g.x, cy - g.y, q.z - g.z);
      if (d >= radius) continue;
      const ux = (q.x - g.x) / (d || 1),
        uy = (cy - g.y - 0.25) / (d || 1),
        uz = (q.z - g.z) / (d || 1);
      const cover = obstacleDistance(g.x, g.y + 0.25, g.z, ux, uy, uz, d) < d - 0.3 ? 0.15 : 1;
      // Fuerza de la onda en ese punto (0 a 1): de ella sale el daño y, si mata, cuánto vuela.
      const wave = (1 - d / radius) ** 1.3 * cover * (hatch ? 0.6 : 1);
      if (down) {
        // Herido en el piso: la onda lo termina, y si es fuerte además lo despide.
        if (!this.finish(target, attacker, 1, power * wave, ux, 0.4, uz)) continue;
        if (wave >= BLOWN) this.fling(target, g.x, g.y, g.z, wave);
        if (!self) hits++, kills++;
        continue;
      }
      const damage = min(q.hp, Math.round(power * wave)),
        before = q.hp;
      if (damage <= 0) continue;
      q.hp -= damage;
      // Si la onda no lo despide, puede quedar noqueado y levantarse solo.
      if (!q.hp && wave < BLOWN) this.knock(target, damage, before, attacker, true);

      target.rest = 0;
      this.gash(target, damage, self ? { ...attacker, kills: 0, team: 1 - q.team } : attacker);
      say(target.ws, { t: 'event', kind: 'hurt', id: g.owner, damage, x: g.x, z: g.z });
      if (!self) hits++;
      if (q.hp <= 0) {
        if (!self) kills++;
        this.kill(target, self ? { ...attacker, kills: 0, team: 1 - q.team } : attacker, weapon);
        // Onda fuerte: vuela y queda muerto. Si apenas lo remata, cae herido y se puede reanimar.
        if (wave >= BLOWN) this.fling(target, g.x, g.y, g.z, wave);
      }
    }
    for (const v of this.vehicles) {
      if (v.hp <= 0 || v === skip || v.team === g.team || inBase(v, v.team)) continue;
      const d = hypot(v.x - g.x, v.y + 0.8 - g.y, v.z - g.z);
      if (d >= carRadius) continue;
      const r = this.hurtVehicle(v, carPower * (1 - d / carRadius) * (v.kind === 1 ? 0.5 : 1), attacker);
      if (v.hp > 0) this.shove(v, g.x, g.y, g.z, (1 - d / carRadius) * min(5, carPower / 110));
      if (v.hp > 0 && !v.kind) this.shake(v, g.x, g.y, g.z, 1 - d / carRadius);
      this.dent(v, g.x, g.z, (1 - d / carRadius) * (v.kind === 1 ? 0.15 : 0.45));
      hits++;
      if (r < 0) kills++;
    }
    return { hits, kills };
  }
  // Marca de tirador: el equipo del tirador ve al rival en el mapa unos segundos.
  spot(by, q) {
    if (q.spotted > this.time + SPOT - 1) return;
    q.spotted = this.time + SPOT;
    for (const { p, ws } of this.clients.values())
      if (p.team === by.team) say(ws, { t: 'event', kind: 'spot', id: q.id, by: by.id, dur: SPOT });
  }
  // Un golpe abre o agranda la herida. by: a quién se le anota la baja si se desangra.
  gash(c, damage, by) {
    const p = c.p;
    this.libro.golpe(c, by, damage);
    if (p.hp <= 0) return;
    c.gash = (c.gash || 0) + damage;
    c.clot = 0;
    c.bledBy = by;
    // Volteado de un golpe al cuerpo: sangra, pero no tanto como para morirse sin despertar.
    if (p.ko > 0) c.gash = min(c.gash, WOUND.heavy - 1);
    p.wound = max(p.ko > 0 ? 0 : p.wound || 0, c.gash >= WOUND.heavy ? 2 : c.gash >= WOUND.light ? 1 : 0);
  }
  heal(c) {
    c.p.wound = c.gash = c.clot = 0;
  }
  bleed(c, home) {
    const p = c.p;
    if (!p.wound) return;
    // En la base lo atienden apenas deja de recibir golpes.
    if (home && c.rest >= 2) return this.heal(c);
    // Recién golpeado todavía no pierde: el sangrado pesa después del tiroteo, no adentro.
    if (c.rest < WOUND.wait) return;
    // Mientras aprieta la venda pierde la mitad.
    const loss = WOUND.rate[p.wound] * DT * (c.wrap || c.nursed > this.time - DT * 1.5 ? 0.5 : 1);
    if (p.wound === 1) {
      p.hp = max(min(p.hp, WOUND.floor), p.hp - loss);
      if ((c.clot += DT) >= WOUND.clot) this.heal(c);
      return;
    }
    if (p.protect > 0) return;
    p.hp -= loss;
    if (p.hp > 0) return;
    this.kill(c, c.bledBy ?? { id: p.id, team: 1 - p.team, kills: 0 }, -4);
  }
  // ¿Aprieta el gatillo de algo? El que maneja un auto no tiene arma en las manos; el comandante del
  // blindado, el cañón y la coaxial.
  shooting(c, input) {
    const { seat, vehicle } = c.p,
      v = this.vehicles[vehicle];
    return v && seat === 0 && v.kind !== 1 ? false : !!(input.fire || (v?.kind === 1 && seat === 0 && input.coax));
  }
  // Arriba de un vehículo también se puede: el que maneja suelta una mano y sigue manejando.
  // Empezar o cortar un vendaje: primero la herida propia; si no, la del compañero más cercano.
  bandage(c) {
    const p = c.p;
    if (c.wrap) return void (c.wrap = null);
    if (!p.bandages || p.hp <= 0 || p.drag || p.ragdoll > 0 || p.throwing > 0 || this.shooting(c, c.input)) return;
    let to = p.wound ? c : null;
    if (!to && p.vehicle < 0) {
      let bd = WOUND.reach;
      for (const o of this.clients.values()) {
        const q = o.p,
          d = dist(q, p);
        if (o !== c && q.team === p.team && q.hp > 0 && q.wound && q.vehicle < 0 && !o.wrap && abs(q.y - p.y) < 1.6 && d < bd) (bd = d), (to = o);
      }
    }
    if (!to) return;
    c.wrap = { to, left: wrapTime(c.role, to !== c) };
    p.reload = 0;
    c.pending = false;
    this.event('wrap', { id: p.id, to: to.p.id, time: c.wrap.left });
  }
  wrapping(c, input) {
    const p = c.p,
      w = c.wrap;
    if (w) {
      const q = w.to.p,
        mate = w.to !== c;
      // Se corta si dispara, lanza, reanima, se queda sin manos o el compañero se aleja o cae.
      if (this.shooting(c, input) || (input.toss && p.vehicle < 0) || input.revive || p.drag || p.ragdoll > 0 || !q.wound || q.hp <= 0 || !this.clients.has(q.id) ||
        (mate && (dist(p, q) > WOUND.lose || abs(p.y - q.y) > 1.8 || p.vehicle >= 0 || q.vehicle >= 0))) {
        c.wrap = null;
        c.shot = max(c.shot || 0, 0.25);
      } else {
        if (mate) w.to.nursed = this.time;
        w.left -= DT;
        if (w.left <= 1e-6) {
          c.wrap = null;
          c.shot = max(c.shot || 0, 0.25);
          p.bandages--;
          this.heal(w.to);
          q.hp = min(100, q.hp + WOUND.heal);
          this.event('wrapped', { id: p.id, to: q.id });
        }
      }
    }
    p.wrap = c.wrap ? c.wrap.left : 0;
    p.wrapMate = !!c.wrap && c.wrap.to !== c;
  }
  // Agarrar o soltar a un compañero caído. Cualquiera puede arrastrar; reanimar, solo el médico.
  grab(c) {
    if (c.hauling) return this.letGo(c);
    const p = c.p;
    if (p.hp <= 0 || p.vehicle >= 0 || p.ragdoll > 0 || !p.ground || p.reload > 0) return;
    let best = null,
      bd = DRAG.reach;
    for (const o of this.clients.values()) {
      const q = o.p,
        d = dist(q, p);
      if (o !== c && q.team === p.team && q.hp <= 0 && q.down && !q.blown && q.respawn > 0.3 && !q.hauled && abs(q.y - p.y) < 1 && d < bd) (bd = d), (best = o);
    }
    if (!best) return;
    c.hauling = best;
    p.drag = best.p.hauled = true;
    this.event('grab', { id: p.id, to: best.p.id });
  }
  letGo(c) {
    if (!c.hauling) return;
    c.hauling.p.hauled = false;
    c.hauling = null;
    c.p.drag = false;
  }
  haul() {
    for (const c of this.clients.values()) {
      if (c.hauling === undefined || c.hauling === null) {
        c.p.drag = false;
        continue;
      }
      const p = c.p,
        o = c.hauling,
        q = o.p;
      if (p.hp <= 0 || p.vehicle >= 0 || p.ragdoll > 0 || c.input.revive || q.hp > 0 || !q.down || !this.clients.has(q.id) || q.respawn <= 0.05) {
        this.letGo(c);
        continue;
      }
      const dx = p.x - q.x,
        dz = p.z - q.z,
        d = hypot(dx, dz);
      if (d > DRAG.lose || abs(p.y - q.y) > 1.6) {
        this.letGo(c);
        continue;
      }
      if (d > DRAG.length) {
        // Tira del cuerpo; las paredes lo frenan como a cualquier otro.
        const k = min(d - DRAG.length, DRAG.speed * 1.6 * DT) / d;
        q.x += dx * k;
        q.z += dz * k;
        const rest = q.respawn;
        stepPlayer(q, { ...idle(q), prone: true }, DT, this.vehicles);
        q.respawn = rest;
      }
      // Boca arriba, con la cabeza del lado de quien lo arrastra; así queda cuando lo suelta.
      q.fall = packFall(BACK, sideOfFall(q.fall) < 0);
      q.yaw = Math.atan2(dx, dz);
    }
  }
  // Lo que hacen las clases cada paso: el médico cura y reanima, el apoyo reparte munición.
  roles() {
    if (this.phase !== 'playing') {
      for (const c of this.clients.values()) c.reviving = 0;
      return;
    }
    const all = [...this.clients.values()],
      foot = all.filter(({ p }) => p.hp > 0 && p.vehicle < 0 && !(p.ragdoll > 0)),
      medics = foot.filter((c) => c.role === 1),
      supports = foot.filter((c) => c.role === 2);
    for (const c of all) {
      const p = c.p;
      if (p.hp <= 0) {
        // Muerto por una explosión fuerte: no hay nada que reanimar.
        if (p.blown) {
          c.reviving = p.revive = 0;
          continue;
        }
        // Caído: un médico de su equipo lo levanta si se queda al lado manteniendo apretado
        // REANIMAR, sin moverse ni recibir daño. Si suelta, se aleja o lo hieren, se corta.
        const busy = c.medic && c.medic.helping === c ? c.medic : null;
        const medic =
          p.down && p.respawn > 0
            ? [busy, ...medics].find(
                (m) => m && this.clients.get(m.p.id) === m && m.p.hp > 0 && m.p.team === p.team && m.input.revive && (!m.helping || m.helping === c) &&
                  dist(m.p, p) <= MEDIC.reach && abs(m.p.y - p.y) < 2 && !(m.rest < DT * 1.5),
              )
            : null;
        if (!medic) {
          if (c.reviving > 0) {
            say(c.ws, { t: 'event', kind: 'reviveStop', to: p.id });
            if (c.medic) say(c.medic.ws, { t: 'event', kind: 'reviveStop', id: c.medic.p.id, to: p.id });
          }
          if (c.medic?.helping === c) c.medic.helping = null;
          c.medic = null;
          c.reviving = p.revive = 0;
          continue;
        }
        if (!c.reviving) {
          say(c.ws, { t: 'event', kind: 'reviving', id: medic.p.id, to: p.id });
          say(medic.ws, { t: 'event', kind: 'reviving', id: medic.p.id, to: p.id });
        }
        c.medic = medic;
        medic.helping = c;
        c.reviving += DT;
        p.revive = min(1, c.reviving / MEDIC.revive);
        if (c.reviving >= MEDIC.revive) {
          medic.helping = null;
          c.medic = null;
          this.revive(c, medic);
        }
        continue;
      }
      if (c.helping && (c.helping.p.hp > 0 || !c.input.revive)) c.helping = null;
      if (p.vehicle >= 0) continue;
      if (p.hp < 100 && !p.wound && c.rest >= MEDIC.calm) {
        const medic = medics.find((m) => m !== c && m.p.team === p.team && dist(m.p, p) <= MEDIC.radius);
        if (medic) {
          const before = p.hp;
          p.hp = min(100, p.hp + MEDIC.heal * DT);
          c.healed = (c.healed || 0) + p.hp - before;
          if (c.healed >= 10 || p.hp >= 100) {
            this.libro.curo(medic, c, c.healed);
            say(c.ws, { t: 'event', kind: 'aid', type: 'heal', id: medic.p.id, to: p.id, amount: Math.round(c.healed) });
            say(medic.ws, { t: 'event', kind: 'aid', type: 'heal', id: medic.p.id, to: p.id, amount: Math.round(c.healed) });
            c.healed = 0;
          }
        }
      }
      const box = supports.find((s) => s.p.team === p.team && dist(s.p, p) <= SUPPORT.radius);
      if (!box) continue;
      c.box = countdown(c.box ?? SUPPORT.every);
      if (c.box) continue;
      c.box = SUPPORT.every;
      c.boxes = (c.boxes || 0) + 1;
      let gave = false;
      const fill = (gun, slot) => {
        const W = weaponOf(gun, gunKit(gun, c.mounted));
        if (slot.reserve < W.reserve) {
          slot.reserve = min(W.reserve, slot.reserve + Math.ceil(W.mag * (gun === LAUNCHER ? 1 : 0.5)));
          gave = true;
        }
      };
      if (p.gun !== 5 && p.gun !== LAUNCHER) fill(p.gun, p);
      // Lo guardado también: el fusil mientras usa la pistola y al revés.
      for (const gun of [c.primary, c.secondary]) if (gun !== p.gun && c.inventory?.[gun]) fill(gun, c.inventory[gun]);
      if (c.boxes % 2 === 0 && p.bandages < WOUND.kits[c.role]) (p.bandages++, (gave = true));
      if (gave) {
        say(c.ws, { t: 'event', kind: 'aid', type: 'ammo', id: box.p.id, to: p.id });
        this.libro.repartio(box, c);
        if (box !== c) say(box.ws, { t: 'event', kind: 'aid', type: 'ammo', id: box.p.id, to: p.id });
      }
    }
  }
  // Compañero caído al alcance del médico (para quedarse quieto apenas empieza a reanimar).
  downNear(c) {
    const p = c.p;
    if (p.vehicle >= 0) return false;
    for (const o of this.clients.values()) {
      const q = o.p;
      if (q.hp <= 0 && q.down && q.respawn > 0 && q.team === p.team && dist(q, p) <= MEDIC.reach && abs(q.y - p.y) < 2) return true;
    }
    return false;
  }
  revive(c, medic) {
    const p = c.p;
    c.reviving = 0;
    c.helping = null;
    // Se levanta donde está, con poca vida, aturdido un momento y sin protección.
    Object.assign(p, { hp: MEDIC.reviveHp, respawn: 0, protect: 0, ragdoll: 0, vy: 0, vehicle: -1, seat: -1, trip: 0, tripT: 0, tripOut: false, reload: 0, rise: 0, throwing: 0, down: false, revive: 0, stun: MEDIC.stun, prone: true, crouch: true, pose: 2 });
    Object.assign(c, { queue: [], rest: 0, pending: false, shot: 0, input: idle(p) });
    this.scores[p.team] += 1;
    this.event('revive', { id: medic.p.id, to: p.id });
  }
  capture() {
    if (coast) this.stepSupplies(DT, { places: points, zoneRadius, docks, isCargo }), this.stepObras(), this.showPiles();
    this.scoreTimer = countdown(this.scoreTimer);
    for (const [i, pt] of this.points.entries()) {
      const count = [0, 0];
      for (const { p } of this.clients.values()) {
        if (p.hp > 0 && dist(p, points[i]) <= zoneRadius(points[i])) count[p.team]++;
      }
      pt.contested = !!(count[0] && count[1]);
      if (!pt.contested && (count[0] || count[1])) {
        const team = count[0] ? 0 : 1,
          sign = team === 0 ? -1 : 1;
        const speed = min(2, 1 + 0.5 * (count[team] - 1));
        pt.progress = clamp(pt.progress + (sign * DT * speed) / 8, -1, 1);
        if (pt.owner !== -1 && pt.owner !== team && pt.progress * sign >= -1e-8) pt.owner = -1;
        if (pt.progress * sign > 1 - 1e-8 && pt.owner !== team) {
          pt.owner = team;
          // El que captura se queda con todo el depósito (y con las obras, que son del sector); y siempre hay algo para reaparecer ahí enseguida.
          if (coast) pt.supply = max(SUPPLY.stash, pt.supply * SUPPLY.loot);
          pt.progress = sign;
          this.event('capture', { point: i, team });
          if (coast) for (const c of this.clients.values()) if (c.p.team === team && c.p.hp > 0 && dist(c.p, points[i]) <= zoneRadius(points[i])) this.merit(c, 'capturar', OBRA.capturar, 0, { point: i });
        }
      }
      if (pt.owner !== -1 && !pt.contested && !this.scoreTimer) this.scores[pt.owner]++;
    }
    if (!this.scoreTimer) this.scoreTimer = 1;
    // Empatados al final: tiempo extra, define el próximo punto.
    this.left = max(0, this.left - DT);
    if (this.left < 1e-6 && this.scores[0] !== this.scores[1]) {
      this.phase = 'ended';
      this.untilReset = 10;
      this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.event('win', { team: this.winner });
    }
  }
  // Parado en la base, el camión de munición repone proyectiles de los dos tipos.
  rearm(v) {
    const { kinds, supply } = shellsOf(v);
    if (abs(v.speed) > 2 || !inBase(v, v.team) || kinds.every((k, i) => v.shells[i] >= k.stock)) return void (v.fill = 0);
    for (v.fill = (v.fill || 0) + supply * DT; v.fill >= 1; v.fill--) kinds.forEach((k, i) => (v.shells[i] = min(k.stock, v.shells[i] + 1)));
  }
  updateVehicle(v) {
    if (v.absent || (v.prep > 0 && v.hp > 0)) return;
    if (v.respawn > 0) v.respawn = countdown(v.respawn);
    // La munición que se estaba cocinando termina de detonar.
    if (v.popAt && this.time >= v.popAt) (v.popAt = 0), !v.hp && (v.lost |= 1);
    const driver = this.clients.get(v.seats[0]),
      gunner = this.clients.get(v.seats[gunSeat(v)]);
    v.cool = countdown(v.cool || 0);
    const chill = (g, gun, shooter) => {
      if (!(g?.heat > 0)) return;
      g.heat = max(0, g.heat - gun.cool * DT);
      if (g.hot && g.heat <= gun.resume) g.hot = false;
      // El tirador ve el calor de su ametralladora en la mira (unas 8 veces por segundo).
      if (shooter && (g.hot !== g.sentHot || (this.tickCount || 0) % 4 === 0))
        say(shooter.ws, { t: 'event', kind: 'coaxHeat', heat: Math.round(g.heat * 100) / 100, hot: !!g.hot });
      g.sentHot = !!g.hot;
    };
    if (isTruck(v)) chill(v, HMG, gunner);
    else chill(v, COAX, driver), chill(v.top, HMG, gunner);
    if (v.kind === 1 && driver && !(driver.p.trip > 0) && v.hp > 0) {
      aimTurret(v, driver.input.yaw, driver.input.pitch, DT);
      pickShell(v, driver.input.shell);
      this.rearm(v);
    }
    // Después de la torreta: el afuste viaja con ella y el arma vuelve a buscar la mira.
    if (gunner && !(gunner.p.trip > 0) && v.hp > 0) aimHmg(v, gunner.input.yaw, gunner.input.pitch, DT);
    if (driver || v.seats.some((id, i) => i > 0 && id !== null) || (v.hp === kindOf(v).hp && dist(v, garages[v.id]) < 0.2))
      this.parked[v.id] = 0;
    else this.parked[v.id] += DT;
    // Destruido: espera su tiempo. Abandonado (sano o dañado): vuelve a la base al minuto.
    if ((!v.hp && !v.respawn) || (v.hp > 0 && this.parked[v.id] >= 60)) {
      const spawn = garages[v.id],
        k = kindOf(v);
      // Los pedidos en un taller no vuelven a la base: su lugar queda libre para otro.
      if (spawn.extra) {
        if (!v.hp || (this.parked[v.id] >= OBRA.lost && ![...this.clients.values()].some(({ p }) => p.hp > 0 && dist(p, v) < 50))) this.retire(v);
        return;
      }
      // No aparecer encima de nadie.
      const blocked = [...this.clients.values()].some(
        ({ p }) => p.hp > 0 && p.vehicle < 0 && abs(p.x - spawn.x) < k.d + 0.6 && abs(p.z - spawn.z) < k.d + 0.6,
      );
      if (!blocked && clearVehicle({ ...v, team: spawn.team }, spawn.x, spawn.z, spawn.yaw, this.vehicles)) {
        this.vehicles[v.id] = newVehicle(spawn, v.id);
        this.parked[v.id] = 0;
        return;
      }
      if (!v.hp) v.respawn = 1;
    }
    if (v.hp > 0) {
      if (driver) v.leaving = null;
      stepVehicle(v, v.leaving ? this.rollOut(v) : driver && !(driver.p.trip > 0) ? driver.input : driver ? {} : { hand: abs(v.speed) < 1.5 }, DT, this.vehicles);
      if (v.awake) this.bumps(v, driver);
      if (driver && abs(v.speed) > 1.5) this.runOver(v, driver);
    } else if (v.awake) stepVehicle(v, {}, DT, this.vehicles); // los restos siguen rodando hasta frenarse
  }
  tick() {
    this.time += DT;
    this.tickCount = (this.tickCount || 0) + 1;
    while(this.flights.length && this.flights[0].at<=this.time+1e-8){
      const flight=this.flights.shift();
      if(this.phase==='playing')flight.apply();
    }
    if (!this.clients.size) return;
    if (this.phase === 'ended') {
      this.untilReset = countdown(this.untilReset);
      if (!this.untilReset) this.reset();
      return;
    }
    // Bots de la práctica: deciden su entrada antes de que se aplique la de todos.
    if (this.bots) this.bots.step();
    for (const c of this.clients.values()) {
      const p = c.p;
      if (c.queue.length) {
        c.input = c.queue.shift();
        p.seq = c.input.seq;
      } else if (this.time - c.lastInput > 0.3) c.input = { ...idle(p), peso: c.input?.peso, modo: c.input?.modo };
      if (p.hp <= 0) {
        // Rendirse: reaparece en la base, pero no antes de minRespawn desde que cayó.
        if ((c.input.giveup || c.sale) && p.down && !(c.reviving > 0)) {
          p.respawn = min(p.respawn, max(DT, MEDIC.minRespawn - (this.time - (c.downAt ?? this.time))));
          c.input.giveup = c.sale = false;
        }
        // Mientras un médico lo reanima, la cuenta para reaparecer espera.
        // Arrastrado, un compañero le aprieta la herida: se desangra más lento.
        if (p.hauled) p.respawn = max(DT, p.respawn - DT * DRAG.bleed);
        else if (!(c.reviving > 0 && p.respawn <= DT * 2)) p.respawn = countdown(p.respawn);
        if (!p.respawn && !this.waits(c)) this.spawn(c);
        continue;
      }
      // Noqueado: no hace nada hasta despertar.
      if (p.ko > 0) {
        Object.assign(c.input, { f: 0, s: 0, prone: true });
        for (const k of ['fire', 'ads', 'coax', 'jump', 'toss', 'reload', 'use', 'swap', 'drag', 'bandage', 'revive', 'sprint']) c.input[k] = false;
        c.pending = false;
      }
      // El vehículo arrancó antes de que llegara a la puerta: se queda donde está.
      const ride = p.trip > 0 ? this.vehicles[p.vehicle] : null;
      if (ride && abs(ride.speed || 0) > BOARD_SPEED + 0.5 && walkingUp(p, ride)) {
        const out = this.roomAt(p, ride, ...toLocal(ride, p.x, p.z), null);
        if (out) this.unseat(p), Object.assign(p, out);
      }
      // Subiendo o bajando de un vehículo: tiene las manos en la puerta.
      if (p.trip > 0) {
        Object.assign(c.input, { f: 0, s: 0 });
        // Volver a tocar "usar" mientras sube es arrepentirse.
        if (c.input.use && !p.tripOut) this.useJeep(c);
        for (const k of ['fire', 'ads', 'coax', 'jump', 'toss', 'reload', 'use', 'swap', 'drag', 'bandage', 'revive', 'sprint', 'hand']) c.input[k] = false;
        c.pending = false;
      }
      c.shot = max(-DT, (c.shot || 0) - DT);
      c.use = countdown(c.use);
      if (c.input.drag) this.grab(c);
      if (c.input.bandage) this.bandage(c);
      if (c.input.use) this.useJeep(c);
      else if (c.input.swap) c.p.vehicle >= 0 ? this.swapSeat(c) : this.door(c);
    }
    for (const v of this.vehicles) this.updateVehicle(v);
    for (const c of this.clients.values()) {
      const { p, input } = c;
      if (c.spawned === this.time) continue;
      if (p.hp <= 0) {
        // Caído: no se mueve; el paso solo lo deja apoyado en el piso.
        if (p.down && p.respawn > 0 && !p.hauled) stepPlayer(p, input, DT, this.vehicles);
        p.fell = 0;
        continue;
      }
      // Médico reanimando: agachado y quieto mientras mantiene apretado.
      if (input.revive && c.role === 1 && (c.helping || this.downNear(c))) Object.assign(input, { f: 0, s: 0, sprint: false, fire: false, ads: false, crouch: true, jump: false });
      if (coast) this.obrar(c, input);
      // Prismáticos en los ojos: las dos manos ocupadas, el arma cuelga.
      p.larga = !!input.larga && p.hp > 0 && p.vehicle < 0 && !p.drag && !p.build && !(p.ko > 0) && !(p.reload > 0) && !(p.wrap > 0) && !(p.ragdoll > 0);
      if (p.larga) Object.assign(input, { sprint: false, ads: false, fire: false }), (c.pending = false);
      stepPlayer(p, input, DT, this.vehicles);
      if (p.vehicle >= 0 && p.tripOut && (!p.trip || (c.backing && atDoor(p, this.vehicles[p.vehicle])))) this.stepOff(c), (c.backing = false);
      else if (!p.tripOut) c.backing = false;
      if (p.fell) this.landed(c);
      p.protect = countdown(p.protect);
      const WEAPON=weaponOf(p.gun,p.kit); const home = inBase(p, p.team);
      if (home && this.time - c.lastFire > 6) p.protect = max(p.protect, 0.1);
      c.rest += DT;
      this.wrapping(c, input);
      this.bleed(c, home);
      if (p.hp <= 0) continue;
      if (p.hp < 100 && !p.wound && c.rest >= (home ? 2 : c.role === 1 ? MEDIC.selfRest : 8)) {
        p.hp = min(100, p.hp + 1);
        c.rest -= home ? 0.04 : 0.1;
      }
      if (home && ((c.nextKit !== undefined && c.mounted !== c.nextKit) || c.role !== cleanRole(c.nextRole) || c.primary !== cleanPrimary(c.nextPrimary, c.nextRole) || c.secondary !== cleanSecondary(c.nextSecondary))) this.mount(c);
      const stock = coast && !home && (p.reserve < WEAPON.reserve || p.bandages < WOUND.kits[c.role] || c.inventory?.[LAUNCHER]?.reserve < 1) ? this.refillAt(c) : null;
      c.supply = home || stock ? countdown(c.supply) : 1;
      if (!c.supply) {
        if (stock) stock.supply -= OBRA.refill;
        p.reserve = min(WEAPON.reserve, p.reserve + WEAPON.mag);
        p.bandages = min(WOUND.kits[c.role], p.bandages + 1);
        // El lanzacohetes guardado también se repone en la base, de a un cohete.
        const tube = c.inventory?.[LAUNCHER];
        if (tube && p.gun !== LAUNCHER) {
          tube.reserve = min(WEAPONS[LAUNCHER].reserve + 1 - tube.ammo, tube.reserve + 1);
        }
        c.supply = 1;
      }
      c.toss = countdown(c.toss);
      p.throwing = countdown(p.throwing);
      if (input.toss && !p.drag && c.toss <= 0 && p.grenades > 0 && p.vehicle < 0 && p.reload <= 0 && !c.wrap) this.toss(c, input.soft === true);
      if (p.bag > 0) {
        p.ads = p.sprint = false;
        if (!(p.bag = countdown(p.bag))) this.changeGun(c, c.bagFor ?? c.primary, true);
      } else if (p.reload > 0) {
        p.reload = countdown(p.reload);
        if (!p.reload) {
          const add = min(WEAPON.mag - p.ammo, p.reserve);
          p.ammo += add;
          p.reserve -= add;
        }
      } else if (!(p.ko > 0) && (input.reload || p.ammo === 0) && p.ammo < WEAPON.mag && p.reserve > 0 && !c.wrap && !this.busyHands(p)) {
        p.reload = WEAPON.reload;
      }
      input.shell = null;
      input.drag = input.bandage = input.jump = input.use = input.swap = input.reload = input.toss = false;
    }
    this.openings();
    this.haul();
    this.roles();
    for (const c of this.clients.values()) {
      if (!c.input.fire && !c.pending) c.cuenta = 0;
      if (c.p.hp > 0 && (c.input.fire || c.pending)) this.fire(c);
    }
    for (const c of this.clients.values()) if (c.p.hp > 0 && c.input.coax) this.coax(c);
    for (const c of this.clients.values()) if (c.tossing && (this.time >= c.tossing.at || c.p.hp <= 0)) this.release(c);
    for (const g of this.grenades) {
      const before=g.bounced||0;
      const ox = g.x, oy = g.y, oz = g.z;
      stepGrenade(g, DT, this.vehicles);
      const pane = smashed(ox, oy, oz, g);
      if (pane) {
        this.shatter([pane], ox, oy, oz);
        g.vx *= GLASS_DRAG; g.vy *= GLASS_DRAG; g.vz *= GLASS_DRAG;
      }
      if((g.bounced||0)>before && (!g.landed || g.landed-g.fuse>0.24)){
        g.landed=g.fuse; this.event('drop',{x:g.x,y:g.y,z:g.z});
      }
      g.fuse = countdown(g.fuse);
      if (!g.fuse) this.blast(g);
    }
    this.grenades = this.grenades.filter((g) => g.fuse > 0);
    if (this.phase === 'playing') this.capture();
    this.libro.paso();
    this.remember();
  }
  state() {
    return {
      t: 'state',
      time: this.time,
      phase: this.phase,
      scores: this.scores,
      winner: this.winner,
      reset: this.untilReset,
      players: [...this.clients.values()].map((c) => c.p),
      vehicles: this.vehicles,
      points: this.points,
      port: this.port,
      obras: this.obras,
      seaTime: this.seaTime,
      grenades: this.grenades,
      left: this.left,
    };
  }
  publish() {
    if (!this.clients.size) return;
    const frame = encodeState(this.state());
    for (const { ws } of this.clients.values()) {
      if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(frame);
    }
  }
}
Object.assign(Match.prototype, supplies, construccion, { say: (ws, msg) => say(ws, msg), newVehicle: (g, id) => newVehicle(g, id) });
