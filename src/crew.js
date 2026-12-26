// Cómo pelean los bots arriba de un vehículo. Se suma a la clase Bots (bots.js).
//
// Blindados:
//  - Se paran donde el terreno o una casa les tapa el casco y dejan afuera solo la torreta; si no
//    hay un lugar así, usan un escondite con un lugar al lado para asomarse: tiran, retroceden
//    marcha atrás mientras recargan y vuelven a salir.
//  - Le muestran el frente (apenas girado, para que rebote) a quien les tira, nunca la cola.
//  - Tocados, buscan reparo contra el que los tocó; muy dañados se van para atrás a emboscar.
//  - El liviano no va de frente contra el pesado: le busca el costado.
//  - Apuntan a la parte débil, a los pies de la infantería, y primero al que lleva el lanzacohetes.
// Camioneta: frena a media distancia de la zona, tapada si puede, y el artillero la cubre; cambia
// de lugar cada tanto y cuando le pegan.
// Transportes: dejan a la gente en un lugar tapado y hacen zigzag si les están tirando.
// Todo sale de lo que ven, de por dónde les pegan y de lo que avisa el equipo por radio.
import { DT, CANNON, HMG, GUNNER, HATCH, LAUNCHER, HMG_UP, AP, HE, shellsOf, gunFloor, gunYaw, gunPitch, onHatch, inBase, kindOf, isQuad, isTruck, isCargo, zoneRadius, lightArmor, heavyArmor } from './shared.js';
import { points, bases, height, docks } from './map.js';
import { SUPPLY } from './liberation/suministros.js';
import { nearestFree, carFree, parkedOn } from './nav.js';

const { sin, cos, atan2, hypot, min, max, abs, exp, sqrt, PI, sign } = Math;
const random = () => Math.random();
const clamp = (x, a, b) => min(b, max(a, x));
const wrap = (a) => atan2(sin(a), cos(a));
const yawTo = (dx, dz) => atan2(-dx, -dz);
const rand = (a, b) => a + random() * (b - a);
const dist = (p, q) => hypot(q.x - p.x, q.z - p.z);
const SHELL_DROP = 9.81 / (2 * CANNON.speed ** 2);

const life = (v) => v.hp / kindOf(v).hp;

export const crewBrain = {
  // ---------- Qué lo amenaza ----------
  senseHull(c, b, v) {
    const time = this.m.time;
    if (b.hull !== v.id) Object.assign(b, { hull: v.id, hullHp: v.hp, threat: null, nest: null, search: null, hitAt: -99, peekOut: false, peekAt: 0, hideUntil: 0, post: null, postHeld: 0 });
    if (v.hp < b.hullHp - 12) {
      b.hitAt = time;
      if (b.nest) b.nest.hits = (b.nest.hits || 0) + 1;
      // De dónde vino: el cañón o el cohete rival que acaba de tirar.
      let ago = 2.2;
      for (const o of this.m.clients.values()) {
        const q = o.p;
        if (q.team === c.p.team || q.hp <= 0) continue;
        const from = q.vehicle >= 0 ? this.m.vehicles[q.vehicle] : null,
          t = time - (o.lastFire ?? -99);
        if (t >= ago || !(from ? from.kind === 1 && q.seat === 0 : q.gun === LAUNCHER)) continue;
        ago = t;
        const at = from || q;
        b.threat = { x: at.x + rand(-4, 4), z: at.z + rand(-4, 4), t: time, id: from ? 'v' + from.id : q.id, armor: !!from, heavy: !!from && !lightArmor(from) };
      }
    }
    b.hullHp = v.hp;
    const seen = b.vehicle;
    if (seen?.kind === 1 && seen.hp > 0) b.threat = { x: seen.x, z: seen.z, t: time, id: 'v' + seen.id, armor: true, heavy: !lightArmor(seen), yaw: seen.yaw };
    else if (b.target?.p.gun === LAUNCHER && b.vis) b.threat = { x: b.target.p.x, z: b.target.p.z, t: time, id: b.target.p.id, armor: false };
    if (b.threat && time - b.threat.t > 8) b.threat = null;
    return b.threat;
  },
  // ¿Se ve desde un punto a otro? (alturas ya sumadas al terreno)
  clearTo(ax, ay, az, bx, by, bz) {
    return this.visible(ax, ay, az, bx, by, bz, max(1, hypot(bx - ax, bz - az)), 0.8);
  },
  // Buscar un lugar tapado. Se reparte en varios pasos (dos lugares por vez) para no frenar el juego.
  seekNest(b, v, ask) {
    b.search = { ...ask, left: 16, best: null, score: -Infinity };
  },
  stepSearch(b, v, mode) {
    const s = b.search;
    if (!s || this.looks <= 0) return;
    this.looks--;
    const foe = s.from,
      ey = height(foe.x, foe.z) + (foe.armor === false ? 1.5 : 2.1),
      top = mode === 2 ? 2.05 : 1.5;
    for (let n = 0; n < 2 && s.left > 0; n++) {
      s.left--;
      const a = rand(-PI, PI),
        r = sqrt(random()) * s.r,
        x = s.x + cos(a) * r,
        z = s.z + sin(a) * r;
      if (!carFree(x, z, mode) || parkedOn(x, z, mode) || inBase({ x, z }, 1 - v.team, 42) || hypot(x - foe.x, z - foe.z) < 26) continue;
      const y = height(x, z);
      const turret = this.clearTo(foe.x, ey, foe.z, x, y + top, z),
        hull = turret && this.clearTo(foe.x, ey, foe.z, x, y + 0.9, z);
      if (hull) continue;
      let score = 1.4,
        peek = null;
      if (turret) score = 3; // casco tapado, torreta afuera
      else if (mode === 2) {
        const a0 = rand(-PI, PI);
        for (let i = 0; i < 4 && !peek; i++) {
          const px = x + cos(a0 + (i * PI) / 2) * 8,
            pz = z + sin(a0 + (i * PI) / 2) * 8;
          if (this.carLine(x, z, px, pz, mode) && this.clearTo(foe.x, ey, foe.z, px, height(px, pz) + top, pz)) peek = { x: px, z: pz };
        }
        if (peek) score = 2.6;
      } else score = 3;
      score -= hypot(x - v.x, z - v.z) / 45 + r / 50;
      // De nada sirve un reparo perfecto desde donde no se ve la zona.
      if (s.zone && (turret || peek)) {
        const e = peek || { x, z },
          d = hypot(e.x - s.zone.x, e.z - s.zone.z);
        if (d < 75 && this.clearTo(e.x, height(e.x, e.z) + top, e.z, s.zone.x, height(s.zone.x, s.zone.z) + 1.3, s.zone.z)) score += 1.6;
      }
      // Que nadie del equipo esté usando el mismo lugar.
      for (const o of this.m.vehicles) if (o !== v && o.hp > 0 && hypot(o.x - x, o.z - z) < 8) score -= 3;
      if (score > s.score) (s.score = score), (s.best = { x, z, peek, down: turret });
    }
    if (s.left > 0) return;
    const f = s.best || { ...(nearestFree(s.x, s.z, 6, mode) || { x: s.x, z: s.z }), open: true };
    b.nest = { ...f, key: s.key, from: { x: foe.x, z: foe.z, guess: !!foe.guess }, at: this.m.time, hits: 0 };
    b.search = null;
    b.peekOut = false;
  },

  // ---------- Manejo ----------
  brakeCar(v, out) {
    out.f = v.speed > 0.4 ? -1 : v.speed < -0.4 ? 1 : 0;
    out.s = 0;
  },
  // Un vehículo quieto (un resto, sobre todo) cruzado adelante: apuntar a su costado más despejado y
  // mantener el lado hasta pasarlo.
  skirt(b, v, to, mode) {
    const k = kindOf(v),
      L = hypot(to.x - v.x, to.z - v.z) || 1,
      ux = (to.x - v.x) / L,
      uz = (to.z - v.z) / L;
    let hit = null,
      near = Infinity;
    for (const o of this.m.vehicles) {
      if (o === v || o.absent || o.y < -40 || abs(o.speed || 0) > 1.5) continue;
      const rx = o.x - v.x,
        rz = o.z - v.z,
        along = rx * ux + rz * uz,
        q = kindOf(o),
        a = o.yaw - atan2(-ux, -uz),
        wide = q.w * abs(cos(a)) + q.d * abs(sin(a)) + k.w + 0.7,
        deep = q.w * abs(sin(a)) + q.d * abs(cos(a)) + k.d;
      if (along < 0 || along - deep > min(L, 14) || abs(rx * uz - rz * ux) > wide || along > near) continue;
      near = along;
      hit = { o, wide, along };
    }
    if (!hit) return (b.skirt = null), to;
    const { o, wide } = hit,
      side = (s) => ({ x: o.x + uz * s * (wide + 0.6), z: o.z - ux * s * (wide + 0.6) }),
      cost = (s) => {
        const p = side(s);
        return hypot(p.x - v.x, p.z - v.z) + (carFree(p.x, p.z, mode) ? 0 : 60) + (parkedOn(p.x, p.z, mode) ? 25 : 0) + (this.carLine(v.x, v.z, p.x, p.z, mode) ? 0 : 12);
      };
    if (b.skirt?.id !== o.id || b.carStuck > (b.skirt.stuck || 0) + 1) b.skirt = { id: o.id, s: b.skirt?.id === o.id ? -b.skirt.s : cost(1) < cost(-1) ? 1 : -1, stuck: b.carStuck };
    return side(b.skirt.s);
  },
  // Avanzar hacia un punto con velocidad según la curva y lo que haya adelante. back: marcha atrás.
  steerCar(c, b, v, out, to, remain, mode, top, back = false) {
    const time = this.m.time,
      armor = mode === 2;
    if (time < b.revUntil) {
      out.f = b.revF ?? -1;
      out.s = b.revS;
      return;
    }
    let want;
    if (!back) to = this.skirt(b, v, to, mode);
    if (back) {
      const a = wrap(yawTo(v.x - to.x, v.z - to.z) - v.yaw);
      out.s = clamp(a * 2.4 * (v.speed < -0.2 ? 1 : -1), -1, 1);
      out.f = abs(a) > 0.9 ? 0 : -1;
      want = 4;
    } else {
      const a = wrap(yawTo(to.x - v.x, to.z - v.z) - v.yaw);
      want = min(top, max(3, top - abs(a) * 13), remain * 0.6 + 2);
      if (!armor && abs(a) > 1.3) want = 4;
      const fx = -sin(v.yaw),
        fz = -cos(v.yaw);
      // Algo adelante que no se ve en el camino (un vehículo, una esquina): bajar la velocidad.
      if (v.speed > 5) {
        const reach = 3 + v.speed * 0.55;
        for (const o of this.m.vehicles)
          if (o !== v && o.hp > 0 && hypot(o.x - v.x - fx * reach * 0.6, o.z - v.z - fz * reach * 0.6) < reach * 0.6 + 2) want = min(want, 5);
        if (!armor && !this.carLine(v.x, v.z, v.x + fx * reach, v.z + fz * reach, mode)) want = min(want, 6);
      }
      // Compañeros a pie adelante: no llevárselos puestos.
      if (v.speed > 2.5)
        for (const o of this.m.clients.values()) {
          const q = o.p;
          if (q.team !== v.team || q.hp <= 0 || q.vehicle >= 0) continue;
          const rx = q.x - v.x,
            rz = q.z - v.z,
            along = rx * fx + rz * fz;
          if (along > 1 && along < 5 + v.speed * 0.9 && abs(rx * fz - rz * fx) < 2.2) want = min(want, 2.2);
        }
      if (armor && abs(a) > 0.7) want = 1.5; // el blindado gira sobre sí
      out.s = clamp(-a * (armor ? 2.6 : 2), -1, 1);
      out.f = v.speed < want - 0.8 ? 1 : v.speed > want + 1.5 ? -0.7 : 0.1;
    }
    // Trabado contra algo: al revés de como venía y con el volante cambiado.
    if (time - b.carStuckAt > 1.4) {
      const moved = hypot(v.x - b.carX, v.z - b.carZ),
        // Un blindado que quiere girar sobre sí y no gira: quedó montado en una roca. Sale derecho para atrás.
        perched = armor && want <= 2.5 && abs(out.s) > 0.6 && abs(wrap(v.yaw - (b.carYaw ?? 9))) < 0.12;
      if (moved < 0.8 && (want > 2.5 || perched)) {
        b.carStuck++;
        b.revUntil = time + (perched ? rand(2, 3.2) : rand(1.1, 1.6));
        b.revF = back ? 1 : -1;
        b.revS = perched && b.carStuck % 2 ? 0 : -sign(out.s || (random() < 0.5 ? 1 : -1));
        if (b.carStuck % 3 === 0) b.carPathAt = -99;
        if (b.carStuck > 4 && armor) (b.nest = null), (b.carStuck = 0);
      } else if (moved > 3) b.carStuck = 0;
      b.carStuckAt = time;
      b.carX = v.x;
      b.carZ = v.z;
      b.carYaw = v.yaw;
    }
  },
  // Chofer o comandante.
  drive(c, b, out) {
    const p = c.p,
      v = this.m.vehicles[p.vehicle],
      human = v.seats.map((id) => this.m.clients.get(id)).find((o) => o && !o.bot);
    out.yaw = v.yaw;
    out.pitch = 0;
    this.senseHull(c, b, v);
    // Adónde: la zona del escuadrón (o la del jugador que lleva de acompañante).
    let plan = this.plans[p.team].get((human?.p ?? p).squad ?? 0);
    if (!(plan >= 0)) plan = human ? this.nearestPoint(human.p) : 1;
    return v.kind === 1 ? this.driveArmor(c, b, v, out, plan, human) : this.driveLight(c, b, v, out, plan, human);
  },
  // ¿Viene corriendo el que va a la ametralladora? Se lo espera, salvo que les estén pegando.
  awaitMate(b, v, seat, secs) {
    const time = this.m.time;
    if (v.seats[seat] !== null || time - b.hitAt < 2) return false;
    const mate = this.list.find((o) => o.bot.ride?.id === v.id && o.bot.ride.seat === seat && o.p.hp > 0 && o.p.vehicle < 0);
    if (!mate || time - mate.bot.ride.at > secs || dist(mate.p, v) > 45) return false;
    b.carStuckAt = time;
    (b.carX = v.x), (b.carZ = v.z), (b.carStuck = 0);
    return true;
  },
  // Camión de suministros: carga en el puerto, lleva al sector propio que más lo necesita y vuelve.
  driveCargo(c, b, v, out) {
    const m = this.m,
      time = m.time,
      hold = () => {
        this.brakeCar(v, out);
        b.carStuckAt = time;
        (b.carX = v.x), (b.carZ = v.z), (b.carStuck = 0);
      };
    if (v.hp < kindOf(v).hp * 0.22 || b.carStuck > 9) {
      this.brakeCar(v, out);
      if (abs(v.speed) < 4) (out.use = true), (b.restAt = time + 20), (b.carStuck = 0);
      return out;
    }
    const dock = docks[v.team],
      load = v.load || 0;
    // Se decide de a un viaje: lleno (o el puerto vacío) sale; vacío, vuelve.
    if (b.haul !== 'out' && (load > SUPPLY.truck - 1 || (load > 30 && m.port[v.team] < 1))) (b.haul = 'out'), (b.drop = -1);
    if (b.haul === 'out' && load <= 0) b.haul = 'in';
    b.haul ??= 'in';
    if (b.haul === 'out' && (b.drop === undefined || b.drop < 0 || m.points[b.drop].owner !== v.team || m.points[b.drop].supply >= SUPPLY.sector - 1)) {
      const foe = bases[1 - v.team];
      let best = -1,
        top = -1e9;
      points.forEach((at, i) => {
        const pt = m.points[i];
        if (pt.owner !== v.team || pt.supply > SUPPLY.sector - 40) return;
        // Primero los más vacíos, los de adelante y los que no están peleando.
        const s = (SUPPLY.sector - pt.supply) / 100 - dist(at, foe) / 420 - dist(at, v) / 900 - (pt.contested ? 1.5 : 0) + (this.wantsLoad?.(i) || 0) + random() * 0.4;
        if (s > top) (top = s), (best = i);
      });
      b.drop = best;
    }
    const at = b.haul === 'out' && b.drop >= 0 ? points[b.drop] : dock,
      spot = at === dock ? dock : nearestFree(at.x, at.z, 8, 1) || at,
      far = dist(v, at),
      arrived = at === dock ? far < SUPPLY.reach - 5 : far < zoneRadius(at) * 0.72;
    if (arrived) hold();
    else this.steerCar(c, b, v, out, this.carRoute(c, b, v, spot.x, spot.z, 1), max(6, far), 1, 17);
    if (b.target) out.yaw = yawTo(b.target.p.x - c.p.x, b.target.p.z - c.p.z);
    return out;
  },
  driveLight(c, b, v, out, plan, human) {
    if (isCargo(v)) return this.driveCargo(c, b, v, out);
    const p = c.p,
      time = this.m.time,
      k = kindOf(v),
      threat = b.threat;
    // La camioneta espera un momento al artillero que viene corriendo: sin él no pelea.
    if (isTruck(v) && !human && this.awaitMate(b, v, GUNNER, 22)) {
      this.brakeCar(v, out);
      return out;
    }
    // Muy dañado: frenar y bajarse.
    if ((!human && v.hp < k.hp * 0.28) || b.carStuck > 6) {
      this.brakeCar(v, out);
      if (abs(v.speed) < 4) (out.use = true), (b.restAt = time + 20);
      return out;
    }
    const at = points[plan],
      own = bases[p.team],
      foe = bases[1 - p.team],
      // Con artillero arriba es una posición de fuego: se queda a tiro de la zona.
      armed = isTruck(v) && v.seats[GUNNER] !== null;
    if (armed && b.post && (b.postHeld || 0) > 0 && (time - b.postHeld > 28 || (time - b.hitAt < 0.3 && time - b.postHeld > 3))) (b.post = null), (b.postHeld = 0), (b.nest = null);
    if (!b.post || b.post.point !== plan) {
      const a = atan2(own.z - at.z, own.x - at.x) + rand(-0.6, 0.6) * (armed ? 1.6 : 1),
        r = armed ? rand(20, 34) : rand(12, 18);
      const f = nearestFree(at.x + cos(a) * r, at.z + sin(a) * r, 6, 1) || at;
      b.post = { x: f.x, z: f.z, point: plan };
      // Y mientras viaja, busca ahí cerca un lugar tapado del lado del que viene el rival.
      const l = dist(at, foe) || 1;
      this.seekNest(b, v, { key: 'drop' + plan, x: f.x, z: f.z, r: 11, from: { x: at.x + ((foe.x - at.x) / l) * 60, z: at.z + ((foe.z - at.z) / l) * 60, armor: true, guess: true } });
    }
    // Un cañón o un cohete lo tiene a tiro y falta mucho: bajar a la gente detrás de algo, ya.
    if (threat && time - threat.t < 1 && dist(v, b.post) > 45 && !b.search && b.nest?.key !== 'now' && dist(v, threat) < 130)
      this.seekNest(b, v, { key: 'now', x: v.x, z: v.z, r: 32, from: threat });
    this.stepSearch(b, v, 1);
    if (b.nest && !b.nest.open && b.nest !== b.post && !(armed && b.nest.key !== 'now') && (b.nest.key === 'now' || b.nest.key === 'drop' + plan)) b.post = Object.assign(b.nest, { point: plan });
    const goal = b.post,
      remain = dist(v, goal);
    // Un rival a pie justo adelante: acelerar y llevárselo puesto.
    const prey = !human && b.target && b.vis ? b.target.p : null,
      pd = prey ? dist(v, prey) : 99;
    if (!armed && prey && prey.vehicle < 0 && prey.gun !== LAUNCHER && pd < 32 && life(v) > 0.45 && abs(wrap(yawTo(prey.x - v.x, prey.z - v.z) - v.yaw)) < 0.5 && this.carLine(v.x, v.z, prey.x, prey.z, 1)) {
      this.steerCar(c, b, v, out, prey, 40, 1, isQuad(v) ? 20 : 17);
    } else if (remain > 5) {
      const danger = time - b.hitAt < 3 || (threat && time - threat.t < 4);
      this.steerCar(c, b, v, out, this.carRoute(c, b, v, goal.x, goal.z, 1), remain, 1, isQuad(v) ? 20 : 17);
      // Zigzag bajo fuego.
      if (danger && v.speed > 7 && remain > 18) out.s = clamp(out.s + 0.5 * sin(time * 2.7 + b.phase * 20), -1, 1);
    } else {
      this.brakeCar(v, out);
      if (armed) {
        if (!b.postHeld) b.postHeld = time;
        b.carStuckAt = time;
        (b.carX = v.x), (b.carZ = v.z), (b.carStuck = 0);
      } else if (abs(v.speed) < 1.2 && !human) (out.use = true), (b.restAt = time + 20);
    }
    if (b.target) out.yaw = yawTo(b.target.p.x - p.x, b.target.p.z - p.z);
    return out;
  },
  driveArmor(c, b, v, out, plan, human) {
    const p = c.p,
      time = this.m.time,
      k = kindOf(v),
      light = lightArmor(v),
      left = life(v),
      at = points[plan],
      own = bases[p.team],
      foe = bases[1 - p.team],
      hot = time - b.hitAt < 3.5;
    // Perdido (casi destruido, o muy dañado y con el rival encima): salir antes de que explote.
    if (!human && (left < 0.14 || (left < 0.26 && hot))) {
      this.brakeCar(v, out);
      if (abs(v.speed) < 4) (out.use = true), (b.restAt = time + 20);
      return out;
    }
    if (!human && heavyArmor(v) && this.awaitMate(b, v, HATCH, 14)) {
      this.brakeCar(v, out);
      this.gunnery(c, b, v, out, plan, b.threat || { ...at, guess: true });
      return out;
    }
    // Casi sin proyectiles: vuelve a la base y se queda hasta cargar.
    const store = shellsOf(v).kinds,
      filled = min(...store.map((q, i) => v.shells[i] / q.stock));
    if (!human) b.restock = b.restock ? filled < 0.8 : v.shells[0] + v.shells[1] < (light ? 9 : 4);
    if (b.restock && !human) {
      if (dist(v, own) > 13) this.steerCar(c, b, v, out, this.carRoute(c, b, v, own.x, own.z, 2), dist(v, own), 2, light ? 15 : 11);
      else {
        this.brakeCar(v, out);
        b.carStuckAt = time;
        (b.carX = v.x), (b.carZ = v.z), (b.carStuck = 0), (b.nest = null);
      }
      this.gunnery(c, b, v, out, plan, b.threat || { ...at, guess: true });
      return out;
    }
    // Quién lo amenaza; si no ve a nadie, lo que avisan por radio o de dónde debería venir.
    let threat = b.threat;
    if (!threat)
      for (const r of this.radio[p.team].values())
        if (r.armor && time - r.t < 5 && dist(r, v) < 150 && (!threat || dist(r, v) < dist(threat, v))) threat = r;
    const fl = dist(at, foe) || 1,
      from = threat || { x: at.x + ((foe.x - at.x) / fl) * 80, z: at.z + ((foe.z - at.z) / fl) * 80, armor: true, guess: true };
    if (b.threat) b.quietAt = time;
    // Zona ajena y nadie a la vista hace rato: entrar a tomarla (el blindado también suma).
    const push = this.m.points[plan].owner !== p.team && time - (b.quietAt ?? 0) > 3 && left > 0.45;
    const low = left < 0.42,
      key = plan + (low ? 'r' : push ? 'p' : ''),
      n = b.nest;
    // ¿Sirve todavía el lugar? Cambia la zona, el rival aparece por otro lado o ya lo tienen medido.
    let fresh = !n || n.key !== key;
    if (n && !fresh && threat && time - n.at > 7) {
      const turn = abs(wrap(yawTo(from.x - n.x, from.z - n.z) - yawTo(n.from.x - n.x, n.from.z - n.z)));
      if (turn > 0.75 || (n.from.guess && dist(v, n) > 30) || n.hits >= 2) fresh = true;
    }
    if (fresh && !b.search) {
      const ol = dist(v, own) || 1;
      let x, z, r;
      if (low) {
        const step = min(34, max(0, ol - 40));
        (x = v.x + ((own.x - v.x) / ol) * step), (z = v.z + ((own.z - v.z) / ol) * step), (r = 26);
      } else if (threat && light && threat.heavy && left > 0.55 && this.lvl.cover > 0.6) {
        // El liviano contra el pesado: por el costado, del lado que le queda más cerca.
        const dx = v.x - threat.x,
          dz = v.z - threat.z,
          l = hypot(dx, dz) || 1,
          s = b.phase < 0.5 ? 1 : -1;
        (x = threat.x + (dx / l) * 28 - (dz / l) * 52 * s), (z = threat.z + (dz / l) * 28 + (dx / l) * 52 * s), (r = 24);
      } else if (b.threat && hot && dist(v, at) > 45) (x = v.x), (z = v.z), (r = 30);
      else {
        const l = dist(at, own) || 1;
        const back = push ? 7 : 30;
        (x = at.x + ((own.x - at.x) / l) * back), (z = at.z + ((own.z - at.z) / l) * back), (r = push ? 8 : 22);
      }
      this.seekNest(b, v, { key, x, z, r, from, zone: low ? null : at });
    }
    this.stepSearch(b, v, 2);
    // Asomarse cuando está por cargar; esconderse apenas tira o si le pegan.
    const nest = b.nest;
    let pos = nest || { x: v.x, z: v.z };
    if (nest?.peek) {
      if (!b.threat) b.peekOut = true;
      else if (b.peekOut) {
        const shot = light ? time - b.peekAt > 4.6 : v.cool > CANNON.reload - 0.5 || time - b.peekAt > 9;
        if (time - b.peekAt > 0.6 && (shot || time - b.hitAt < 0.3)) {
          b.peekOut = false;
          b.hideUntil = time + (light ? rand(2, 3.2) : rand(1.2, 2));
        }
      } else if (time > b.hideUntil && v.cool < 1.3) {
        b.peekOut = true;
        b.peekAt = time;
      }
      if (b.peekOut) pos = nest.peek;
    }
    const remain = dist(v, pos),
      reach = nest?.peek ? 2.2 : 3.5;
    if (nest && remain > (b.parked ? reach + 2 : reach)) {
      b.parked = false;
      const near = remain < 24 && this.carLine(v.x, v.z, pos.x, pos.z, 2),
        to = near ? pos : this.carRoute(c, b, v, pos.x, pos.z, 2),
        behind = abs(wrap(yawTo(v.x - pos.x, v.z - pos.z) - v.yaw)) < 1.1;
      // De cerca y con un rival enfrente, marcha atrás: el frente queda siempre hacia él.
      const back = near && behind && (b.threat || remain < 9);
      let top = light ? 15 : 11;
      if (b.vehicle && v.cool < 0.9 && !hot) top = min(top, 5); // casi cargado: despacio, para acertar
      this.steerCar(c, b, v, out, to, remain, 2, top, back);
    } else if (nest) {
      b.parked = true;
      b.carStuckAt = time;
      b.carX = v.x;
      b.carZ = v.z;
      b.carStuck = 0;
      this.brakeCar(v, out);
      // Casco hacia el rival, girado unos 17°: la chapa del frente rinde más y rebota más.
      const a = wrap(yawTo(from.x - v.x, from.z - v.z) + (b.phase < 0.5 ? 0.3 : -0.3) - v.yaw);
      if (abs(a) > 0.14 && abs(v.speed) < 1) out.s = clamp(-a * 2.2, -1, 1);
    } else this.brakeCar(v, out);
    this.gunnery(c, b, v, out, plan, from);
    return out;
  },

  // Artillero de la camioneta o de la escotilla del tanque: ráfagas con pausas para que no se recaliente, primero al del
  // lanzacohetes, después a la infantería y a los vehículos que la bala puede lastimar.
  manGun(c, b, out) {
    const p = c.p,
      v = this.m.vehicles[p.vehicle],
      lvl = this.lvl,
      time = this.m.time,
      heat = (v.kind ? v.top : v) || {};
    this.senseHull(c, b, v);
    const man = b.target && b.vis ? b.target.p : null,
      car = b.vehicle && b.vehicle.hp > 0 && (b.vehicle.kind !== 1 || lightArmor(b.vehicle)) ? b.vehicle : null;
    let at = null,
      vel = null;
    if (man && (!car || man.gun === LAUNCHER || dist(p, man) < dist(p, car) + 25)) (at = { x: man.x, y: man.y + (man.prone ? 0.3 : man.crouch ? 0.75 : 1.15), z: man.z }), (vel = { x: man.vx || 0, z: man.vz || 0 });
    else if (car) (at = { x: car.x, y: car.y + 0.95, z: car.z }), (vel = b.vehicleVel);
    if (!at) {
      const a = (b.alert && time - b.alert.t < 3 && b.alert) || b.threat;
      const plan = this.plans[p.team].get(p.squad ?? 0),
        z = a || points[plan >= 0 ? plan : 1],
        near = !a && dist(v, z) < 14;
      const want = near ? v.yaw : yawTo(z.x - p.x, z.z - p.z);
      b.yaw = wrap(b.yaw + clamp(wrap(want + 0.55 * sin(time * 0.5 + b.phase * 9) - b.yaw), -lvl.turn * 0.5 * DT, lvl.turn * 0.5 * DT));
      b.pitch *= 0.9;
      out.yaw = b.yaw;
      out.pitch = b.pitch;
      return out;
    }
    const eye = p.y + 1.63,
      d = max(1, hypot(at.x - p.x, at.z - p.z)),
      fly = d / HMG.speed,
      lead = lvl.recoil < 1 ? 1 : lvl.recoil < 1.2 ? 0.75 : 0.4,
      x = at.x + (vel?.x || 0) * fly * lead,
      z = at.z + (vel?.z || 0) * fly * lead,
      yaw = yawTo(x - p.x, z - p.z),
      pitch = atan2(at.y - eye, d) + (9.81 / (2 * HMG.speed ** 2)) * (d - 150),
      lim = lvl.turn * 0.8 * DT;
    // Arma pesada sobre un vehículo que se mueve: gira algo más lento y tiembla más que un fusil.
    b.yaw = wrap(b.yaw + clamp(wrap(yaw - b.yaw) * min(1, lvl.snap * DT * 1.6), -lim, lim));
    b.pitch += clamp((pitch - b.pitch) * min(1, lvl.snap * DT * 1.6), -lim, lim);
    b.eY *= exp(-DT / lvl.settle);
    b.eP *= exp(-DT / lvl.settle);
    const wob = lvl.floor * (1.1 + abs(v.speed) * 0.16) * (1 + (heat.heat || 0)),
      ph = b.phase * 20;
    out.yaw = wrap(b.yaw + b.eY * 0.7 + wob * sin(time * 2.3 + ph));
    out.pitch = b.pitch + b.eP * 0.5 + wob * 0.8 * sin(time * 3.1 + ph);
    // Si el caño no baja lo suficiente (la cabina o el techo en el medio) no gasta balas en el techo.
    const rel = wrap(yaw - v.yaw);
    if (time < b.fireAfter || pitch < gunFloor(v, rel) - 0.02 || pitch > HMG_UP || heat.hot) return out;
    const off = hypot(wrap(gunYaw(v) - yaw), gunPitch(v) - pitch);
    if (off > max(0.012, (car && at.y === car.y + 0.95 ? 1.5 : 0.7) / d) * lvl.loose || this.allyInLine(c, at, d) || this.carBetween(p, eye, at, at.y === car?.y + 0.95 || !b.target ? (car?.id ?? -1) : b.target.p.vehicle)) return out;
    if (time > b.coaxUntil && time > b.coaxRest) {
      b.coaxUntil = time + rand(0.6, 1.4);
      b.coaxRest = b.coaxUntil + rand(0.45, 1.1) * (lvl.recoil > 1.2 ? 1.5 : 1) * ((heat.heat || 0) > 0.55 ? 2.2 : 1);
    }
    if (time < b.coaxUntil) out.fire = true;
    return out;
  },

  // Munición según el blanco: perforante contra blindados, explosiva contra lo demás. Cambiarla
  // cuesta una recarga corta, así que no la cambia a cada rato ni con un tiro ya listo y el blanco
  // encima (la que tiene puesta algo hace).
  pickRound(b, v, out, want, d) {
    const time = this.m.time;
    if (v.shell === want || !(v.shells[want] > 0)) return void (b.roundAt = 0);
    b.roundAt ||= time;
    const ready = v.cool <= 0;
    if (time - (b.roundSwap ?? -9) < 4 || time - b.roundAt < (ready ? 0.5 : 0.15)) return;
    if (ready && want === HE && d < 14) return;
    b.roundSwap = time;
    out.shell = want;
  },
  // Torreta: a quién, a qué parte y cuándo.
  gunnery(c, b, v, out, plan, from) {
    const lvl = this.lvl,
      time = this.m.time,
      pivot = v.y + CANNON.pivot,
      light = lightArmor(v);
    let at = null,
      vel = { x: 0, z: 0 },
      infantry = false,
      blind = false;
    // Al que asoma por la escotilla de un tanque no se le apunta a él, sino al tanque.
    const man = b.target && b.vis && !onHatch(b.target.p) ? b.target.p : null,
      car = b.vehicle && b.vehicle.hp > 0 ? b.vehicle : null;
    // El del lanzacohetes primero, después los vehículos y después el resto.
    if (man && (!car || man.gun === LAUNCHER || (car.kind !== 1 && dist(v, man) < 35))) {
      const d = dist(v, man);
      // A los pies: si pasa de largo, igual explota al lado.
      at = { x: man.x, y: man.y + (d > 25 ? 0.35 : 0.9), z: man.z };
      vel = { x: man.vx || 0, z: man.vz || 0 };
      infantry = true;
    } else if (car) {
      // De frente al pesado: abajo, donde la chapa no está tan inclinada. De costado, al medio.
      const face = abs(wrap(yawTo(v.x - car.x, v.z - car.z) - car.yaw)),
        smart = lvl.recoil <= 1;
      at = { x: car.x, y: car.y + (car.kind === 1 ? (face < 0.7 && smart ? 0.72 : 1.1) : 0.9), z: car.z };
      vel = b.vehicleVel || vel;
    } else if (light && b.lost && time - b.lost.t < 2.5 && lvl.recoil <= 1 && dist(v, b.lost) > 18 && dist(v, b.lost) < 140) {
      // Se escondió recién: un cañonazo a la cobertura.
      at = { x: b.lost.x, y: b.lost.y + 0.6, z: b.lost.z };
      infantry = blind = true;
    }
    else if (!man && !car && this.m.obras?.length && (at = this.siteTarget(v))) infantry = blind = true;
    if (at) this.pickRound(b, v, out, infantry || car?.kind !== 1 ? HE : AP, dist(v, at));
    if (!at) {
      // Sin blanco: vigila por donde vino el tiro, el aviso o por donde debería venir el rival.
      const a = b.alert && time - b.alert.t < 3 ? b.alert : from || points[plan];
      out.yaw = wrap(yawTo(a.x - v.x, a.z - v.z) + (from?.guess ? 0.5 : 0.2) * sin(time * 0.4 + b.phase * 7));
      out.pitch = 0;
      return;
    }
    const d = max(1, hypot(at.x - v.x, at.z - v.z)),
      fly = d / CANNON.speed,
      lead = lvl.recoil < 1 ? 1 : lvl.recoil < 1.2 ? 0.7 : 0.35;
    const x = at.x + vel.x * fly * lead,
      z = at.z + vel.z * fly * lead;
    const desYaw = yawTo(x - v.x, z - v.z),
      desPitch = atan2(at.y - pivot + SHELL_DROP * d * d, d);
    // Un poco de error del artillero, que se cierra, y el temblor de la mano en los mandos.
    b.eY *= exp(-DT / lvl.settle);
    const wob = lvl.floor * (1.4 + abs(v.speed) * 0.12),
      ph = b.phase * 20;
    out.yaw = wrap(desYaw + b.eY * 0.4 + wob * sin(time * 1.9 + ph));
    out.pitch = clamp(desPitch + wob * 0.6 * sin(time * 2.6 + ph), -0.14, 0.36);
    const err = abs(wrap(v.yaw + (v.ty || 0) - desYaw)) + abs((v.tp || 0) - out.pitch);
    const tol = max(0.006, (infantry ? 1.6 : 1.1) / d) * lvl.loose;
    if (time < b.fireAfter) return;
    // Otro vehículo atravesado: el proyectil le pegaría a él.
    const shut = this.carBetween({ x: v.x, z: v.z, vehicle: v.id }, v.y + CANNON.pivot, at, infantry ? (man?.vehicle ?? -1) : (car?.id ?? -1));
    if (shut && !blind) {
      // Tapado un rato: deja ese lugar y busca otro desde donde tirar.
      b.shutSince ??= time;
      if (time - b.shutSince > 1.2) (b.nest = null), (b.shutSince = time);
      return;
    }
    b.shutSince = undefined;
    if (err < tol && v.cool <= 0 && (!infantry || d > 10) && !this.allyInLine(c, at, d)) out.fire = true;
    // Coaxial en ráfagas cortas contra infantería y vehículos sin blindaje, sin recalentarla.
    if (blind || !(infantry || car.kind === 0) || d > (light ? 120 : 150) || v.hot || (v.heat || 0) > 0.6) return;
    if (time > b.coaxUntil && time > b.coaxRest) {
      b.coaxUntil = time + rand(0.35, 0.8);
      b.coaxRest = b.coaxUntil + rand(0.7, 1.4) * (lvl.recoil > 1.2 ? 1.4 : 1);
    }
    if (time < b.coaxUntil && err < max(0.012, 0.9 / d) * lvl.loose) out.coax = true;
  },
};
