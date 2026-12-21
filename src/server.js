// Servidor autoritativo. Sólo los clientes conectados crean soldados.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { bases, points, vehicles as garages, height, bounds, solids } from './map.js';
import {
  DT,
  GOAL,
  USE_RADIUS,
  CAPTURE_RADIUS,
  WEAPONS,
  JEEP_W,
  JEEP_D,
  JEEP_HP,
  eyeHeight,
  inBase,
  seatPlayer,
  stepPlayer,
  stepVehicle,
  clearVehicle,
  GRENADE,
  stepGrenade,
  kindOf,
  CANNON,
  COAX,
  aimTurret,
  KIT,
  cleanKit,
} from './shared.js';
import { encodeState, encodeShot } from './codec.js';

const MAX_PLAYERS = 16,
  REWIND = 0.3,
  WEAPON = WEAPONS[0];
const DROP = 9.81 / (2 * 850 ** 2);
const { sin, cos, hypot, min, max, abs } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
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
const say = (ws, msg) => {
  if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(JSON.stringify(msg));
};
const newVehicle = (g, id) => ({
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
  seats: [null, null],
  respawn: 0,
});
const newPoint = () => ({ owner: -1, progress: 0, contested: false });
const avatar = (id, name, team) => ({ id, name, team, kills: 0, deaths: 0, seq: -1, kit: 0, beam: false });

// Intersección rayo-caja, en el sistema de coordenadas de la caja.
function rayBox(x, y, z, dx, dy, dz, w, h, d, drop = 0) {
  let lo = 0,
    hi = Infinity;
  if (abs(dx) < 1e-9) {
    if (abs(x) > w) return Infinity;
  } else {
    const u = (-w - x) / dx,
      v = (w - x) / dx;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  if (abs(dz) < 1e-9) {
    if (abs(z) > d) return Infinity;
  } else {
    const u = (-d - z) / dz,
      v = (d - z) / dz;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  // Al cruzar la huella horizontal resolver y(t) = y + dy*t - drop*t².
  if (drop) {
    const entry = y + lo * (dy - drop * lo);
    if (entry >= 0 && entry <= h) return lo;
    const disc = dy * dy + 4 * drop * (y - (entry > h ? h : 0));
    if (disc < 0) return Infinity;
    const t = (dy + (entry > h ? 1 : -1) * Math.sqrt(disc)) / (2 * drop);
    return t >= lo && t <= hi ? t : Infinity;
  }
  if (abs(dy) < 1e-9) {
    if (y < 0 || y > h) return Infinity;
  } else {
    const u = -y / dy,
      v = (h - y) / dy;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
  }
  return lo <= hi ? lo : Infinity;
}
function obstacleDistance(x, y, z, dx, dy, dz, range, drop = 0) {
  for (const b of solids) {
    const t = rayBox(x - b.x, y - b.y, z - b.z, dx, dy, dz, b.w / 2, b.h, b.d / 2, drop);
    if (t < range) range = t;
  }
  for (let t = 0.5; t < range; t += 0.75) {
    const tx = x + dx * t,
      tz = z + dz * t;
    if (abs(tx) > bounds.x + 1 || abs(tz) > bounds.z + 1 || height(tx, tz) >= y + t * (dy - drop * t))
      return t;
  }
  return range;
}

export class Match {
  constructor() {
    this.nextId = 1;
    this.time = 0;
    this.clients = new Map();
    this.history = [];
    this.reset();
  }
  reset() {
    this.phase = 'waiting';
    this.started = false;
    this.scores = [0, 0];
    this.winner = -1;
    this.untilReset = 0;
    this.scoreTimer = 1;
    this.vehicles = garages.map(newVehicle);
    this.parked = garages.map(() => 0);
    this.points = points.map(newPoint);
    this.grenades = [];
    this.nextGrenade = 1;
    this.rebalance();
    for (const c of this.clients.values()) {
      c.p.kills = c.p.deaths = 0;
      this.spawn(c);
    }
    this.event('reset');
    this.checkPhase();
  }
  event(kind, info = {}) {
    for (const { ws } of this.clients.values()) say(ws, { t: 'event', kind, ...info });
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
      c.p.team = 1 - side;
      count[side]--;
      count[1 - side]++;
      this.spawn(c);
      this.event('team', { id: c.p.id, team: c.p.team });
    }
    this.roster();
  }
  // Los nombres viajan aparte y solo cuando cambia la lista de jugadores.
  roster() {
    const msg = { t: 'roster', players: [...this.clients.values()].map(({ p }) => [p.id, p.name, p.team]) };
    for (const { ws } of this.clients.values()) say(ws, msg);
  }
  // Posiciones de un momento pasado, para revisar impactos como los veía el tirador.
  past(when) {
    const h = this.history;
    if (!h.length || !Number.isFinite(when) || when >= this.time - 1e-6) return null;
    when = max(when, this.time - REWIND);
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
        [...this.clients.values()].map(({ p }) => [p.id, { x: p.x, y: p.y, z: p.z, crouch: p.crouch, vehicle: p.vehicle }]),
      ),
      vehicles: this.vehicles.map((v) => ({ x: v.x, y: v.y, z: v.z, yaw: v.yaw })),
    });
    while (this.history.length && this.history[0].time < this.time - REWIND - 0.1) this.history.shift();
  }
  checkPhase() {
    if (this.phase === 'ended') return;
    const count = this.counts();
    if (!count[0] || !count[1]) {
      this.phase = 'waiting';
      for (const pt of this.points) pt.contested = false;
      return;
    }
    if (this.phase === 'playing') return;
    if (!this.started) {
      this.started = true;
      this.vehicles = garages.map(newVehicle);
      this.parked.fill(0);
      for (const c of this.clients.values()) this.spawn(c);
    }
    this.phase = 'playing';
    this.event('start');
  }
  spawn(c) {
    const { p } = c,
      base = bases[p.team];
    const occupied = [...this.clients.values()].map((o) => o.p).filter((o) => o !== p && o.hp > 0);
    let x = base.x,
      z = base.z;
    for (let i = 0; i < 24; i++) {
      x = base.x + (p.team ? -1 : 1) * [0, 2.5, -2.5, 4][Math.floor(i / 6)];
      z = [0, 2, -2, 4, -4, 5.25][i % 6];
      const pos = { x, z };
      if (
        !occupied.some((o) => dist(pos, o) < 1.15) &&
        !this.vehicles.some((v) => v.hp > 0 && dist(pos, v) < 3)
      )
        break;
    }
    Object.assign(p, {
      x,
      z,
      y: height(x, z),
      vy: 0,
      yaw: ((p.team ? 1 : -1) * Math.PI) / 2,
      pitch: 0,
      hp: 100,
      gun: 0,
      // Al reaparecer se monta el equipo elegido en la armería.
      kit: c.nextKit ?? p.kit ?? 0,
      beam: false,
      ammo: WEAPON.mag,
      reserve: WEAPON.reserve,
      grenades: GRENADE.max,
      throwing: 0,
      reload: 0,
      respawn: 0,
      protect: 5,
      crouch: false,
      sprint: false,
      rise: 0,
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
      lastFire: -Infinity,
      serial: p.seq,
    });
  }
  join(ws, name, kit) {
    if (this.clients.size >= MAX_PLAYERS) {
      say(ws, { t: 'error', message: 'La partida está llena.' });
      ws.close(1008, 'Partida llena');
      return;
    }
    const id = this.nextId++,
      count = this.counts();
    const team = count[0] <= count[1] ? 0 : 1;
    const p = avatar(id, safeName(name) || 'Soldado ' + id, team);
    const c = { p, ws, nextKit: cleanKit(kit) };
    this.clients.set(id, c);
    this.spawn(c);
    say(ws, { t: 'welcome', id, team });
    this.checkPhase();
    this.roster();
    say(ws, this.state());
    return c;
  }
  // Armería: el cambio se aplica enseguida si está muerto, en su base o fuera de juego;
  // si no, al reaparecer o al volver a la base.
  setKit(c, kit) {
    const p = c.p;
    c.nextKit = cleanKit(kit);
    if (p.hp <= 0 || this.phase !== 'playing' || inBase(p, p.team)) this.mount(c);
  }
  mount(c) {
    const p = c.p;
    p.kit = c.nextKit;
    if (!(p.kit & KIT.LASER)) p.beam = false;
  }
  leave(c) {
    if (!c || !this.clients.delete(c.p.id)) return;
    this.unseat(c.p);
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
    c.p.beam = m.beam === true && !!(c.p.kit & KIT.LASER);
    // Cada mensaje es un paso de 1/30 s del cliente. Se aplican en orden, uno por paso del
    // servidor, para que la predicción del cliente coincida y no haya correcciones bruscas.
    c.queue.push({
      seq: m.seq,
      f: axis(m.f),
      s: axis(m.s),
      yaw: m.yaw % (2 * Math.PI),
      pitch: clamp(m.pitch, -1.55, 1.55),
      sprint: m.sprint === true,
      crouch: m.crouch === true,
      ads: m.ads === true,
      jump: m.jump === true,
      reload: m.reload === true,
      use: m.use === true,
      fire: m.fire === true,
      coax: m.coax === true,
      toss: m.toss === true,
      // Momento del servidor que el jugador veía en pantalla (para rebobinar al disparar).
      vt: Number.isFinite(m.vt) ? m.vt : null,
    });
    // Si la red acumula demasiados, se descarta el más viejo sin perder sus acciones únicas.
    while (c.queue.length > 3) {
      const old = c.queue.shift(),
        next = c.queue[0];
      for (const k of ['jump', 'reload', 'use', 'fire', 'toss']) next[k] ||= old[k];
    }
  }
  unseat(p) {
    const v = this.vehicles[p.vehicle];
    if (v && v.seats[p.seat] === p.id) v.seats[p.seat] = null;
    p.vehicle = p.seat = -1;
  }
  useJeep(c) {
    if (c.use > 0) return;
    c.use = 0.35;
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (v) {
      // Preferir la puerta propia. Probar las demás salidas si hay una pared.
      const side = p.seat === 0 ? -1 : 1,
        k = kindOf(v),
        sx = k.w + 1,
        sz = k.d + 1;
      for (const [lx, lz] of [
        [sx * side, 0],
        [-sx * side, 0],
        [0, sz],
        [0, -sz],
        [sx * side, sz - 1.25],
        [-sx * side, sz - 1.25],
        [sx * side, 1.25 - sz],
        [-sx * side, 1.25 - sz],
      ]) {
        const x = v.x + lx * cos(v.yaw) + lz * sin(v.yaw);
        const z = v.z - lx * sin(v.yaw) + lz * cos(v.yaw);
        const out = { ...p, x, z, y: height(x, z), vehicle: -1, seat: -1, vy: 0 };
        stepPlayer(out, idle(p), DT, this.vehicles);
        if (hypot(out.x - x, out.z - z) > 0.05 || abs(out.y - v.y) > 1.6) continue;
        const dx = x - p.x,
          dz = z - p.z,
          length = hypot(dx, dz);
        if (obstacleDistance(p.x, p.y + 1, p.z, dx / length, 0, dz / length, length) < length) continue;
        this.unseat(p);
        Object.assign(p, out);
        break;
      }
      return;
    }
    const near = this.vehicles
      .filter(
        (j) =>
          j.hp > 0 &&
          j.team === p.team &&
          j.seats.includes(null) &&
          dist(p, j) <= kindOf(j).use &&
          abs(p.y - j.y) < kindOf(j).h + 0.8,
      )
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (!near) return;
    const d = dist(p, near);
    if (d > 0 && obstacleDistance(p.x, p.y + 1, p.z, (near.x - p.x) / d, 0, (near.z - p.z) / d, d) < d)
      return;
    p.vehicle = near.id;
    p.seat = near.seats.indexOf(null);
    near.seats[p.seat] = p.id;
    seatPlayer(p, near);
  }
  kill(c, attacker, weapon) {
    const p = c.p;
    this.unseat(p);
    p.hp = 0;
    p.deaths++;
    p.respawn = 6;
    p.reload = p.protect = p.rise = 0;
    p.ads = p.moving = p.sprint = false;
    c.pending = false;
    attacker.kills++;
    this.scores[attacker.team] += 2;
    this.event('kill', { killer: attacker.id, victim: p.id, weapon });
  }
  fire(c) {
    const p = c.p,
      ride = this.vehicles[p.vehicle];
    if (ride?.kind === 1) {
      if (p.seat === 0) this.cannon(c, ride);
      return;
    }
    if (!p.ammo || p.reload > 0 || p.seat === 0) {
      c.pending = false;
      return;
    }
    // Saliendo del pique: el disparo espera a que el arma esté al frente y sale adonde apunta.
    if (p.rise > 0) {
      c.pending = true;
      return;
    }
    if (c.shot > 0) return;
    c.pending = false;
    c.shot = 60 / WEAPON.rpm;
    p.ammo--;
    p.protect = 0;
    c.lastFire = this.time;
    // El láser encendido cierra la dispersión sin apuntar.
    const spread =
      (p.ads ? 0.0012 : 0.0105 * (p.beam ? 0.65 : 1)) * (p.crouch ? 0.62 : 1) * (p.moving ? 2 : 1) +
      (!p.ground ? 0.035 : 0);
    const angle = Math.random() * 2 * Math.PI,
      radius = Math.sqrt(Math.random()) * spread;
    const pitch = p.pitch + sin(angle) * radius,
      yaw = p.yaw + cos(angle) * radius;
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch);
    const x = p.x,
      y = p.y + eyeHeight(p),
      z = p.z;
    let range = obstacleDistance(x, y, z, dx, dy, dz, 520, DROP),
      target = null,
      car = null,
      head = false;
    // Compensación de lag: los demás se revisan donde estaban en la pantalla del tirador.
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      const v = then ? { ...now, ...then.vehicles[now.id] } : now,
        k = kindOf(v);
      if (v.id === p.vehicle) continue; // los restos quemados también frenan las balas
      const a = cos(v.yaw),
        b = sin(v.yaw);
      const t = rayBox(
        (x - v.x) * a - (z - v.z) * b,
        y - v.y,
        (x - v.x) * b + (z - v.z) * a,
        dx * a - dz * b,
        dy,
        dx * b + dz * a,
        k.w,
        k.h,
        k.d,
        DROP,
      );
      if (t < range) {
        range = t;
        car = now;
      }
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (q.hp <= 0 || other.p === p || (p.vehicle >= 0 && q.vehicle === p.vehicle)) continue;
      if (this.vehicles[q.vehicle]?.kind === 1) continue; // dentro del blindado
      const hx = x - q.x,
        hz = z - q.z,
        hy = y - q.y - eyeHeight(q);
      const hyAtTarget = hy - DROP * (hx * dx + hy * dy + hz * dz) ** 2;
      const proj = -(hx * dx + hyAtTarget * dy + hz * dz);
      const r2 = 0.205 ** 2 - (hx * hx + hyAtTarget * hyAtTarget + hz * hz - proj * proj);
      const face = proj > 0 && r2 >= 0 ? max(0, proj - Math.sqrt(r2)) : Infinity;
      const body =
        q.vehicle >= 0
          ? Infinity
          : rayBox(hx, y - q.y, hz, dx, dy, dz, 0.305, eyeHeight(q) - 0.14, 0.305, DROP);
      if (min(body, face) < range) {
        range = min(body, face);
        target = other;
        car = null;
        head = face <= body;
      }
    }
    const shot = encodeShot({
      id: p.id,
      x,
      y,
      z,
      tx: x + dx * range,
      ty: y + dy * range - DROP * range * range,
      tz: z + dz * range,
      quiet: !!(p.kit & KIT.SUPP),
    });
    for (const { ws } of this.clients.values()) if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(shot);
    if (this.phase !== 'playing') return;
    let damage = 0,
      kill = false;
    if (target && target.p.team !== p.team && target.p.protect <= 0) {
      const q = target.p;
      // El silenciador baja un poco la velocidad de la bala: pierde daño antes.
      const scale = p.kit & KIT.SUPP ? 1 - 0.38 * clamp((range - 45) / 125, 0, 1) : 1 - 0.32 * clamp((range - 65) / 135, 0, 1);
      damage = min(q.hp, Math.round(WEAPON.damage * scale * (head ? 1.85 : 1)));
      q.hp -= damage;
      target.rest = 0;
      say(target.ws, { t: 'event', kind: 'hurt', id: p.id, damage, x: p.x, z: p.z });
      if (q.hp <= 0) {
        kill = true;
        this.kill(target, p, 0);
      }
    } else if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      damage = this.hurtVehicle(car, kindOf(car).bullet, p);
      kill = damage < 0;
      damage = abs(damage);
    }
    if (damage)
      say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: target?.p.id ?? -1, damage, head, kill });
  }
  // Lanza una granada en la dirección de la mira, con un poco de elevación.
  toss(c) {
    const p = c.p;
    c.toss = 1.1;
    p.grenades--;
    p.throwing = 0.6;
    p.protect = 0;
    c.lastFire = this.time;
    const dx = -sin(p.yaw) * cos(p.pitch),
      dy = sin(p.pitch),
      dz = -cos(p.yaw) * cos(p.pitch);
    const y = p.y + eyeHeight(p) - 0.1,
      reach = min(0.5, obstacleDistance(p.x, y, p.z, dx, dy, dz, 0.6) - 0.1);
    this.grenades.push({
      id: this.nextGrenade++ % 65535 || 1,
      owner: p.id,
      team: p.team,
      x: p.x + dx * reach,
      y: y + dy * reach,
      z: p.z + dz * reach,
      vx: dx * GRENADE.speed,
      vy: dy * GRENADE.speed + 2.6,
      vz: dz * GRENADE.speed,
      fuse: GRENADE.fuse,
    });
  }
  // Choque contra una pared u otro vehículo: el 4×4 pierde vida y se abolla en la zona del golpe.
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
        say(c.ws, { t: 'event', kind: 'hurt', id: -1, damage: hurt, x: v.x, z: v.z });
        if (!c.p.hp) this.kill(c, { id: c.p.id, team: 1 - c.p.team, kills: 0 }, -2);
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
  hurtVehicle(v, amount, attacker) {
    const damage = min(v.hp, Math.round(amount));
    v.hp -= damage;
    let killed = false;
    if (!v.hp) {
      v.speed = 0;
      v.respawn = v.kind === 1 ? 30 : 20;
      for (const id of [...v.seats]) {
        if (this.clients.has(id)) {
          this.kill(this.clients.get(id), attacker, -1);
          killed = true;
        }
      }
      this.event('destroy', { vehicle: v.id, id: attacker.id, x: v.x, y: v.y, z: v.z, type: v.kind || 0 });
    }
    return killed ? -damage : damage;
  }
  // Cañón del blindado: proyectil rápido con caída, explota al impactar.
  cannon(c, v) {
    if (v.cool > 0 || v.hp <= 0) return;
    v.cool = CANNON.reload;
    const p = c.p;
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
      target = null;
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      const w = then ? { ...now, ...then.vehicles[now.id] } : now,
        k = kindOf(w);
      if (w.id === v.id) continue;
      const a = cos(w.yaw),
        b = sin(w.yaw);
      const t = rayBox((x - w.x) * a - (z - w.z) * b, y - w.y, (x - w.x) * b + (z - w.z) * a, dx * a - dz * b, dy, dx * b + dz * a, k.w, k.h, k.d, drop);
      if (t < range) (range = t), (car = now);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (q.hp <= 0 || q.vehicle >= 0) continue;
      const t = rayBox(x - q.x, y - q.y, z - q.z, dx, dy, dz, 0.32, eyeHeight(q) + 0.1, 0.32, drop);
      if (t < range) (range = t), (target = other), (car = null);
    }
    const tx = x + dx * range,
      ty = y + dy * range - drop * range * range,
      tz = z + dz * range;
    this.event('cannon', { id: p.id, vehicle: v.id, x, y, z, tx, ty, tz });
    if (this.phase !== 'playing') return;
    let hits = 0,
      kills = 0;
    if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      const r = this.hurtVehicle(car, car.kind === 1 ? CANNON.direct : CANNON.jeep, p);
      hits++;
      if (r < 0) kills++;
    }
    if (target && target.p.team !== p.team && target.p.protect <= 0) {
      target.p.hp = 0;
      this.kill(target, p, 2);
      hits++;
      kills++;
    }
    const r = this.explode(tx, ty, tz, p.id, p.team, CANNON.radius, CANNON.damage, 4.5, 160, car);
    hits += r.hits;
    kills += r.kills;
    if (hits) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: -1, damage: 0, head: false, kill: kills > 0 });
  }
  // Ametralladora coaxial: la dispara el comandante y sale paralela al cañón, desde la boca
  // montada a la derecha del mantelete. Balas comunes, sin munición limitada.
  coax(c) {
    const p = c.p,
      v = this.vehicles[p.vehicle];
    if (v?.kind !== 1 || p.seat !== 0 || v.hp <= 0 || this.time < (v.mgAt || 0)) return;
    v.mgAt = this.time + 60 / COAX.rpm - 1e-6;
    p.protect = 0;
    c.lastFire = this.time;
    const angle = Math.random() * 2 * Math.PI,
      radius = Math.sqrt(Math.random()) * COAX.spread;
    const yaw = v.yaw + (v.ty || 0) + cos(angle) * radius,
      pitch = (v.tp || 0) + sin(angle) * radius;
    const dx = -sin(yaw) * cos(pitch),
      dy = sin(pitch),
      dz = -cos(yaw) * cos(pitch),
      rx = cos(yaw),
      rz = -sin(yaw);
    const x = v.x + rx * COAX.x + dx * COAX.z,
      y = v.y + CANNON.pivot + COAX.y + dy * COAX.z,
      z = v.z + rz * COAX.x + dz * COAX.z;
    let range = obstacleDistance(x, y, z, dx, dy, dz, 520, DROP),
      target = null,
      car = null,
      head = false;
    const then = this.past(c.input.vt);
    for (const now of this.vehicles) {
      if (now.id === v.id) continue;
      const w = then ? { ...now, ...then.vehicles[now.id] } : now,
        k = kindOf(w),
        a = cos(w.yaw),
        b = sin(w.yaw);
      const t = rayBox((x - w.x) * a - (z - w.z) * b, y - w.y, (x - w.x) * b + (z - w.z) * a, dx * a - dz * b, dy, dx * b + dz * a, k.w, k.h, k.d, DROP);
      if (t < range) (range = t), (car = now);
    }
    for (const other of this.clients.values()) {
      const q = then?.players.has(other.p.id) ? { ...other.p, ...then.players.get(other.p.id) } : other.p;
      if (q.hp <= 0 || other.p === p || q.vehicle === v.id) continue;
      if (this.vehicles[q.vehicle]?.kind === 1) continue; // dentro del blindado
      const hx = x - q.x,
        hz = z - q.z,
        hy = y - q.y - eyeHeight(q);
      const hyAtTarget = hy - DROP * (hx * dx + hy * dy + hz * dz) ** 2;
      const proj = -(hx * dx + hyAtTarget * dy + hz * dz);
      const r2 = 0.205 ** 2 - (hx * hx + hyAtTarget * hyAtTarget + hz * hz - proj * proj);
      const face = proj > 0 && r2 >= 0 ? max(0, proj - Math.sqrt(r2)) : Infinity;
      const body = q.vehicle >= 0 ? Infinity : rayBox(hx, y - q.y, hz, dx, dy, dz, 0.305, eyeHeight(q) - 0.14, 0.305, DROP);
      if (min(body, face) < range) {
        range = min(body, face);
        target = other;
        car = null;
        head = face <= body;
      }
    }
    const shot = encodeShot({ id: p.id, x, y, z, tx: x + dx * range, ty: y + dy * range - DROP * range * range, tz: z + dz * range, coax: true });
    for (const { ws } of this.clients.values()) if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(shot);
    if (this.phase !== 'playing') return;
    let damage = 0,
      kill = false;
    if (target && target.p.team !== p.team && target.p.protect <= 0) {
      const q = target.p;
      damage = min(q.hp, Math.round(COAX.damage * (1 - 0.3 * clamp((range - 80) / 150, 0, 1)) * (head ? 1.85 : 1)));
      q.hp -= damage;
      target.rest = 0;
      say(target.ws, { t: 'event', kind: 'hurt', id: p.id, damage, x: v.x, z: v.z });
      if (q.hp <= 0) {
        kill = true;
        this.kill(target, p, 3);
      }
    } else if (car && car.hp > 0 && car.team !== p.team && !inBase(car, car.team)) {
      damage = this.hurtVehicle(car, kindOf(car).bullet * COAX.car, p);
      kill = damage < 0;
      damage = abs(damage);
    }
    if (damage) say(c.ws, { t: 'event', kind: 'hit', id: p.id, target: target?.p.id ?? -1, damage, head, kill });
  }
  // Explosión: daño que cae con la distancia; las paredes cubren casi todo.
  blast(g) {
    this.event('blast', { id: g.owner, x: g.x, y: g.y, z: g.z });
    if (this.phase !== 'playing') return;
    const owner = this.clients.get(g.owner);
    const { hits, kills } = this.explode(g.x, g.y, g.z, g.owner, g.team, GRENADE.radius, GRENADE.damage, GRENADE.carVsRadius, GRENADE.carDamage);
    if (owner && hits) say(owner.ws, { t: 'event', kind: 'hit', id: g.owner, target: -1, damage: 0, head: false, kill: kills > 0 });
  }
  explode(gx, gy, gz, ownerId, team, radius, power, carRadius, carPower, skip = null) {
    const g = { x: gx, y: gy, z: gz, owner: ownerId, team };
    const owner = this.clients.get(g.owner),
      attacker = owner?.p ?? { id: g.owner, team: g.team, kills: 0 };
    let hits = 0,
      kills = 0;
    for (const target of [...this.clients.values()]) {
      const q = target.p;
      if (q.hp <= 0 || q.protect > 0 || q.vehicle >= 0) continue;
      const self = q.id === g.owner;
      if (q.team === g.team && !self) continue;
      const cy = q.y + (q.crouch ? 0.6 : 1),
        d = hypot(q.x - g.x, cy - g.y, q.z - g.z);
      if (d >= radius) continue;
      const ux = (q.x - g.x) / (d || 1),
        uy = (cy - g.y - 0.25) / (d || 1),
        uz = (q.z - g.z) / (d || 1);
      const cover = obstacleDistance(g.x, g.y + 0.25, g.z, ux, uy, uz, d) < d - 0.3 ? 0.15 : 1;
      const damage = min(q.hp, Math.round(power * (1 - d / radius) ** 1.3 * cover * (self ? 0.6 : 1)));
      if (damage <= 0) continue;
      q.hp -= damage;
      target.rest = 0;
      say(target.ws, { t: 'event', kind: 'hurt', id: g.owner, damage, x: g.x, z: g.z });
      if (!self) hits++;
      if (q.hp <= 0) {
        if (!self) kills++;
        this.kill(target, self ? { ...attacker, kills: 0, team: 1 - q.team } : attacker, 1);
      }
    }
    for (const v of this.vehicles) {
      if (v.hp <= 0 || v === skip || v.team === g.team || inBase(v, v.team)) continue;
      const d = hypot(v.x - g.x, v.y + 0.8 - g.y, v.z - g.z);
      if (d >= carRadius) continue;
      const r = this.hurtVehicle(v, carPower * (1 - d / carRadius) * (v.kind === 1 ? 0.5 : 1), attacker);
      this.dent(v, g.x, g.z, (1 - d / carRadius) * (v.kind === 1 ? 0.15 : 0.45));
      hits++;
      if (r < 0) kills++;
    }
    return { hits, kills };
  }
  capture() {
    this.scoreTimer = countdown(this.scoreTimer);
    for (const [i, pt] of this.points.entries()) {
      const count = [0, 0];
      for (const { p } of this.clients.values()) {
        if (p.hp > 0 && dist(p, points[i]) <= CAPTURE_RADIUS) count[p.team]++;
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
          pt.progress = sign;
          this.event('capture', { point: i, team });
        }
      }
      if (pt.owner !== -1 && !pt.contested && !this.scoreTimer) this.scores[pt.owner]++;
    }
    if (!this.scoreTimer) this.scoreTimer = 1;
    if (max(...this.scores) >= GOAL && this.scores[0] !== this.scores[1]) {
      this.phase = 'ended';
      this.untilReset = 10;
      this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.event('win', { team: this.winner });
    }
  }
  updateVehicle(v) {
    if (v.respawn > 0) v.respawn = countdown(v.respawn);
    const driver = this.clients.get(v.seats[0]);
    v.cool = countdown(v.cool || 0);
    if (v.kind === 1 && driver && v.hp > 0) aimTurret(v, driver.input.yaw, driver.input.pitch, DT);
    if (driver || v.seats[1] !== null || (v.hp === kindOf(v).hp && dist(v, garages[v.id]) < 0.2))
      this.parked[v.id] = 0;
    else this.parked[v.id] += DT;
    // Destruido: espera su tiempo. Abandonado (sano o dañado): vuelve a la base al minuto.
    if ((!v.hp && !v.respawn) || (v.hp > 0 && this.parked[v.id] >= 60)) {
      const spawn = garages[v.id],
        k = kindOf(v);
      // No aparecer encima de nadie.
      const blocked = [...this.clients.values()].some(
        ({ p }) => p.hp > 0 && p.vehicle < 0 && abs(p.x - spawn.x) < k.d + 0.6 && abs(p.z - spawn.z) < k.d + 0.6,
      );
      if (!blocked && clearVehicle(v, spawn.x, spawn.z, spawn.yaw, this.vehicles)) {
        this.vehicles[v.id] = newVehicle(spawn, v.id);
        this.parked[v.id] = 0;
        return;
      }
      if (!v.hp) v.respawn = 1;
    }
    if (v.hp > 0) {
      const before = v.speed;
      stepVehicle(v, driver?.input ?? {}, DT, this.vehicles);
      // Choque: la velocidad cae de golpe porque algo frenó al vehículo.
      const drop = abs(before) - abs(v.speed);
      if (abs(before) > 5 && drop > 4) this.crash(v, drop, before > 0 ? 0 : 1, driver);
    }
  }
  tick() {
    this.time += DT;
    if (!this.clients.size) return;
    if (this.phase === 'ended') {
      this.untilReset = countdown(this.untilReset);
      if (!this.untilReset) this.reset();
      return;
    }
    for (const c of this.clients.values()) {
      const p = c.p;
      if (c.queue.length) {
        c.input = c.queue.shift();
        p.seq = c.input.seq;
      } else if (this.time - c.lastInput > 0.3) c.input = idle(p);
      if (p.hp <= 0) {
        p.respawn = countdown(p.respawn);
        if (!p.respawn) this.spawn(c);
        continue;
      }
      c.shot = countdown(c.shot);
      c.use = countdown(c.use);
      if (c.input.use) this.useJeep(c);
    }
    for (const v of this.vehicles) this.updateVehicle(v);
    for (const c of this.clients.values()) {
      const { p, input } = c;
      if (p.hp <= 0 || c.spawned === this.time) continue;
      stepPlayer(p, input, DT, this.vehicles);
      p.protect = countdown(p.protect);
      const home = inBase(p, p.team);
      if (home && this.time - c.lastFire > 6) p.protect = max(p.protect, 0.1);
      c.rest += DT;
      if (p.hp < 100 && c.rest >= (home ? 2 : 8)) {
        p.hp = min(100, p.hp + 1);
        c.rest -= home ? 0.04 : 0.1;
      }
      if (home && c.nextKit !== undefined && p.kit !== c.nextKit) this.mount(c);
      c.supply = home ? countdown(c.supply) : 1;
      if (!c.supply) {
        p.reserve = min(WEAPON.reserve, p.reserve + WEAPON.mag);
        p.grenades = min(GRENADE.max, p.grenades + 1);
        c.supply = 1;
      }
      c.toss = countdown(c.toss);
      p.throwing = countdown(p.throwing);
      if (input.toss && c.toss <= 0 && p.grenades > 0 && p.vehicle < 0 && p.reload <= 0) this.toss(c);
      if (p.reload > 0) {
        p.reload = countdown(p.reload);
        if (!p.reload) {
          const add = min(WEAPON.mag - p.ammo, p.reserve);
          p.ammo += add;
          p.reserve -= add;
        }
      } else if ((input.reload || p.ammo === 0) && p.ammo < WEAPON.mag && p.reserve > 0 && p.seat !== 0) {
        p.reload = WEAPON.reload;
      }
      input.jump = input.use = input.reload = input.toss = false;
    }
    for (const c of this.clients.values()) if (c.p.hp > 0 && (c.input.fire || c.pending)) this.fire(c);
    for (const c of this.clients.values()) if (c.p.hp > 0 && c.input.coax) this.coax(c);
    for (const g of this.grenades) {
      stepGrenade(g, DT);
      g.fuse = countdown(g.fuse);
      if (!g.fuse) this.blast(g);
    }
    this.grenades = this.grenades.filter((g) => g.fuse > 0);
    if (this.phase === 'playing') this.capture();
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
      grenades: this.grenades,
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

export function createGameServer() {
  const match = new Match();
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    if (path === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (path === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          players: match.clients.size,
          maxPlayers: MAX_PLAYERS,
          phase: match.phase,
        }),
      );
      return;
    }
    if (path === '/' || path === '/index.html') {
      try {
        const page = await readFile(new URL('../public/index.html', import.meta.url));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(page);
        return;
      } catch {
        /* Es válido instalar únicamente el servidor. */
      }
    }
    res.writeHead(404);
    res.end('404');
  });
  const wss = new WebSocketServer({ server, path: '/', maxPayload: 2048, perMessageDeflate: false });
  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_PLAYERS + 8) {
      ws.close(1013, 'Servidor ocupado');
      return;
    }
    let client,
      last = Date.now(),
      messages = 0;
    const deadline = setTimeout(() => ws.close(1008, 'Falta nombre'), 10000);
    ws.alive = true;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('close', () => {
      clearTimeout(deadline);
      match.leave(client);
    });
    ws.on('message', (data, binary) => {
      if (ws.readyState !== 1) return;
      if (Date.now() - last >= 1000) {
        last = Date.now();
        messages = 0;
      }
      if (++messages > 135 || binary) {
        ws.close(1008, 'Mensaje fuera de protocolo');
        return;
      }
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        ws.close(1007, 'JSON incorrecto');
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping' && Number.isFinite(m.n)) say(ws, { t: 'pong', n: m.n });
      else if (m.t === 'join' && !client) {
        clearTimeout(deadline);
        client = match.join(ws, m.name, m.kit);
      } else if (m.t === 'input' && client) match.input(client, m);
      else if (m.t === 'kit' && client) match.setKit(client, m.kit);
    });
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      if (ws.readyState === 1) {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 10000);
  // Un reloj fijo de 30 Hz con un máximo de 4 pasos si el sistema se atrasa.
  let prev = performance.now(),
    acc = 0,
    ticks = 0;
  const clock = setInterval(() => {
    const now = performance.now();
    acc = min(DT * 4, acc + (now - prev) / 1000);
    prev = now;
    while (acc >= DT) {
      match.tick();
      if (++ticks % 2 === 0) match.publish();
      acc -= DT;
    }
  }, 10);
  server.on('close', () => {
    clearInterval(clock);
    clearInterval(heartbeat);
  });
  return { server, wss, match };
}

export function lanAddresses(host, interfaces = networkInterfaces()) {
  const localIPv4 = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/;
  const result = [];
  for (const [label, entries] of Object.entries(interfaces)) {
    if (
      /loopback|virtualbox|vmware|bluetooth|vethernet|wsl|vpn|wireguard|tailscale|zerotier|hyper-v/i.test(
        label,
      )
    )
      continue;
    for (const net of entries || []) {
      if (net.internal || net.family !== 'IPv4' || !localIPv4.test(net.address)) continue;
      if (host === '0.0.0.0' || host === '::' || host === net.address) result.push(net.address);
    }
  }
  return [...new Set(result)];
}

function showAddress(host, port) {
  const pc =
    host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '[::1]' : host.includes(':') ? '[' + host + ']' : host;
  console.log('\n  COTA 17   /   VALLE NORTE   /   Servidor activo');
  console.log('\n  En esta PC, abrí http://' + pc + ':' + port + '/');
  if (process.platform === 'win32' && host !== '127.0.0.1' && host !== 'localhost') {
    const ips = lanAddresses(host);
    if (ips.length) {
      console.log('\n  En Android, conectate a la misma red privada que la PC.');
      console.log('  En el campo SERVIDOR del juego, ingresá la dirección de tu red.\n');
      for (const ip of ips) console.log('      ' + ip + ':' + port);
      console.log('\n  Cada jugador elige un indicativo y toca ENTRAR EN PARTIDA.');
      console.log('  Con dos jugadores comienza la puntuación.');
    } else {
      console.log('\n  No se encontró una dirección IPv4 de red privada.');
      console.log('  Revisá la conexión Wi-Fi o Ethernet y reiniciá el servidor.');
    }
    console.log('  Si Windows pide permiso, autorizá solo redes privadas de confianza.');
  }
  console.log('\n  Dejá esta ventana abierta mientras juegan. Ctrl+C detiene el servidor.\n');
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('El puerto no es válido. Usá un número entero entre 1 y 65535.');
    process.exit(1);
  }
  const { server, wss } = createGameServer();
  wss.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error('El puerto ' + port + ' está ocupado. Si ya hay un servidor abierto, usá esa ventana.');
      console.error('Para cambiar de puerto, configurá la variable PORT antes de iniciar el servidor.');
    } else if (error.code === 'EACCES') {
      console.error('El sistema denegó el acceso al puerto ' + port + '. Elegí otro puerto con PORT.');
    } else console.error('No se pudo iniciar el servidor. Revisá HOST y PORT. Código ' + error.code + '.');
    process.exit(1);
  });
  server.listen(port, host, () => showAddress(host, server.address().port));
}
