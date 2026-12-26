// Construcción en Liberation: talleres de vehículos y arsenal de campaña. Reglas y cuentas; se mezcla en Match igual
// que suministros.js. La página usa las mismas funciones para saber qué se puede hacer y plantar los choques.
//
// this.obras tiene una ficha por lote: { progress, life, ruin, job, ... }. No llevan bando: son de quien tenga el sector,
// así al capturarlo se queda con todo y lo usa enseguida.
//   progress: 0 a 1. life: 0 a 1. ruin: segundos que quedan de los restos. job: { v, k, left, total, by } un pedido en curso.
import { lotes, obras as piezasDe, vehicles as garages, points, height } from '../map.js';
import { DT, ROLES, kindOf, garageKind, zoneRadius } from '../shared.js';
import { OBRAS, PEDIDOS, ARSENAL, lugar, alLote, enMarco, enMundo } from './lotes.js';
import { SUPPLY } from './suministros.js';
import { costoEquipo, basico } from './costos.js';
const { min, max, abs, hypot } = Math;
export const OBRA = {
  reach: 2.6, // a cuántos metros del borde se trabaja
  menu: 3, // y a cuántos se le pide algo al taller o al arsenal
  crew: 0.7, // lo que suma cada compañero que ayuda
  most: 4, // hasta cuántas veces más rápido
  repair: 0.5, // reparar del todo tarda esta parte de lo que tardó en hacerse
  repairCost: 0.35, // y gasta esta parte de los suministros
  ruin: 200, // segundos que quedan los restos
  lost: 240, // segundos hasta que se retira un vehículo pedido y abandonado
  warn: 14, // segundos entre avisos de ataque
  refill: 1, // lo que gasta en suministros cada reposición de balas y vendas en el arsenal
  nade: 4, // cada granada, que solo se da si la piden
  role: 2, // cambiar de clase: viene con las granadas y las vendas de su dotación
  reparar: 3, // puntos por dejar una obra como nueva
  capturar: 10, // lo que vale para cada uno tomar un sector
};
// A qué altura del avance se termina el piso y el armazón: la obra crece en tres etapas.
export const ETAPAS = [0.26, 0.62, 1];
export const etapa = (progress) => (progress >= 1 ? 3 : progress >= ETAPAS[1] ? 2 : progress >= ETAPAS[0] ? 1 : 0);
// Cuánto lleva armado de una etapa (0 a 1).
export const parte = (progress, k) => max(0, min(1, (progress - (k ? ETAPAS[k - 1] : 0)) / (ETAPAS[k] - (k ? ETAPAS[k - 1] : 0))));
export const nueva = () => ({ progress: 0, life: 1, ruin: 0, job: null });
// Cómo arranca cada lote: vacío, salvo los de las bases, que ya están hechos.
export const inicial = (l) => (l.base === undefined ? nueva() : { ...nueva(), progress: 1 });
export const lista = (ob) => ob.progress >= 1;
// Pone o saca los cajones de choque de una obra según cómo está. La llaman el servidor y la página.
export function plantar(i, ob) {
  const it = piezasDe[i],
    e = etapa(ob.progress);
  it.partes.forEach((q, k) => q.solids.forEach((s) => (s.fallen = k >= e)));
  it.ruina.solids.forEach((s) => (s.fallen = !(ob.ruin > 0 && !ob.progress)));
  it.andamio.solids.forEach((s) => (s.fallen = !(e > 0 && e < 3)));
}
// La obra que tiene a mano alguien parado en (x, z), o -1. playa: vale también la salida del taller.
export function obraEn(x, z, reach, playa = false, ok = () => true) {
  let best = -1,
    bd = reach;
  for (const l of lotes) {
    if (abs(l.x - x) > 26 || abs(l.z - z) > 26) continue;
    const d = alLote(l, x, z, playa);
    if (d <= bd && ok(l) && (d < bd || best < 0)) (bd = d), (best = l.i);
  }
  return best;
}
// Qué puede hacer con las manos: 'construir', 'reparar' o null.
export const trabajo = (ob) => (ob.progress < 1 ? 'construir' : ob.life < 1 ? 'reparar' : null);
// Cuántos tiene ya el bando de un pedido, y el primer lugar libre de la flota.
export function cupo(vehicles, team, k) {
  let used = 0,
    free = -1;
  garages.forEach((g, id) => {
    if (!g.extra || g.pedido !== k || g.team !== team) return;
    if (vehicles[id] && !vehicles[id].absent) used++;
    else if (free < 0) free = id;
  });
  return { used, free };
}
// ¿Hay un vehículo en el taller o tapando la salida?
export function ocupado(l, vehicles, skip = -1, playa = true) {
  const o = OBRAS[l.kind].lote;
  return vehicles.some((v) => {
    if (v.absent || v.id === skip || abs(v.x - l.x) > 26 || abs(v.z - l.z) > 26) return false;
    const [a, b] = enMarco(l, v.x, v.z),
      r = kindOf(v).w + 0.3;
    return abs(a) < o.w - 1.4 + r && b < o.atras && b > -o.frente - (playa ? o.playa : 0) - r;
  });
}
// Por qué no se le puede pedir esto al taller (null: se puede). s: { obras, points, vehicles }.
export function noSePuede(s, team, i, k) {
  const l = lotes[i],
    ob = s.obras?.[i],
    q = PEDIDOS[k];
  if (!l || !ob || !q || q.obra !== l.kind || !lista(ob)) return 'NO HAY TALLER';
  const pt = lugar(s, l);
  if (pt.owner !== team) return 'EL SECTOR NO ES TUYO';
  if (pt.contested) return 'SECTOR EN DISPUTA';
  if (ob.job) return 'YA HAY UN PEDIDO EN CURSO';
  if (pt.supply < q.cost) return 'FALTAN SUMINISTROS';
  if (cupo(s.vehicles, team, k).free < 0) return 'CUPO COMPLETO';
  if (ocupado(l, s.vehicles)) return 'HAY UN VEHÍCULO EN LA SALIDA';
  return null;
}
// Lo que puede usarse de un arsenal, o por qué no.
export function noHayArsenal(s, team, i) {
  const l = lotes[i];
  if (!l || l.kind !== ARSENAL || !lista(s.obras?.[i] || nueva())) return 'NO HAY ARSENAL';
  if (lugar(s, l).owner !== team) return 'EL SECTOR NO ES TUYO';
  if (lugar(s, l).contested) return 'SECTOR EN DISPUTA';
  return null;
}
// Dónde se arma el vehículo adentro del taller (metros desde el centro, hacia el fondo).
const FOSA = [0.2, 1.7];
// Daño a una obra según con qué le pegan. Los cañones salen de su munición.
export const DANO = { granada: 300, cohete: 480, canon: (load) => load.carDamage * 2.2 + load.direct * 0.6 };

export const construccion = {
  resetObras() {
    this.obras = lotes.map(inicial);
    this.crew = new Map();
    this.obras.forEach((ob, i) => plantar(i, ob));
    for (const c of this.clients.values()) c.spawnAt = -1;
  },
  // Todo lo que se hace por el bando en Liberation pasa por acá: abastecer, construir, reparar, obra-destruida, capturar.
  // value: lo que vale para quien lo hizo; team: lo que suma el marcador; info: de qué obra o sector se trata.
  merit(c, kind, value, team = 0, info = {}) {
    if (!c) return;
    if (team) this.scores[c.p.team] += team;
    if (value > 0) this.tell(c, { kind: 'merit', what: kind, value, ...info });
  },
  // Aviso para uno, o para los de un bando.
  tell(c, info) {
    this.say(c.ws, { t: 'event', ...info });
  },
  tellTeam(team, info) {
    for (const c of this.clients.values()) if (c.p.team === team) this.tell(c, info);
  },
  // ---------- Trabajar ----------
  // Tiene apretado CONSTRUIR: si hay obra a mano se queda quieto martillando. El avance se suma en stepObras.
  obrar(c, input) {
    const p = c.p;
    p.build = false;
    if (!input.build || this.phase !== 'playing' || p.hp <= 0 || p.vehicle >= 0 || p.drag || p.ko > 0 || p.ragdoll > 0 || p.wrap > 0 || p.throwing > 0 || !p.ground) return;
    const i = obraEn(p.x, p.z, OBRA.reach, false, (l) => lugar(this, l).owner === p.team && trabajo(this.obras[l.i]));
    if (i < 0) return;
    if (!this.crew.has(i)) this.crew.set(i, []);
    this.crew.get(i).push(c);
    p.build = true;
    p.reload = 0;
    c.pending = false;
    Object.assign(input, { f: 0, s: 0, sprint: false, fire: false, ads: false, jump: false, toss: false, reload: false });
  },
  advance(i, crew) {
    const l = lotes[i],
      ob = this.obras[i],
      o = OBRAS[l.kind],
      pt = lugar(this, l),
      team = crew[0].p.team,
      speed = min(OBRA.most, 1 + OBRA.crew * (crew.length - 1)),
      fixing = ob.progress >= 1;
    let d = (DT * speed) / (o.time * (fixing ? OBRA.repair : 1));
    d = min(d, fixing ? 1 - ob.life : 1 - ob.progress);
    const price = o.cost * (fixing ? OBRA.repairCost : 1);
    if (pt.supply < d * price) d = max(0, pt.supply) / price;
    // Sin suministros o con un vehículo encima no se puede seguir: se lo dice cada tanto a los que martillan.
    const why = d < 1e-9 ? 'FALTAN SUMINISTROS' : !fixing && ocupado(l, this.vehicles, -1, false) ? 'SACÁ EL VEHÍCULO DEL LUGAR' : '';
    if (why) {
      if (this.time - (ob.toldAt ?? -9) > 2) (ob.toldAt = this.time), crew.forEach((c) => this.tell(c, { kind: 'obra', what: 'frenada', i, why }));
      return;
    }
    pt.supply = max(0, pt.supply - d * price);
    ob.work ??= new Map();
    for (const c of crew) ob.work.set(c, (ob.work.get(c) || 0) + d / crew.length);
    if (fixing) {
      ob.life = min(1, ob.life + d);
      if (ob.life > 1 - 1e-6) (ob.life = 1), this.settleWork(ob, i, 'reparar', OBRA.reparar, 0);
      return;
    }
    if (!ob.progress) {
      ob.ruin = 0;
      ob.life = 1;
      this.tellTeam(team, { kind: 'obra', what: 'empieza', i, id: crew[0].p.id });
    }
    const was = etapa(ob.progress);
    ob.progress = min(1, ob.progress + d);
    if (ob.progress > 1 - 1e-6) ob.progress = 1;
    if (etapa(ob.progress) !== was || was === 0) plantar(i, ob);
    if (ob.progress < 1) return;
    this.event('obra', { what: 'lista', i, team, by: [...ob.work.keys()].map((c) => c.p.id) });
    this.settleWork(ob, i, 'construir', o.points, o.points);
  },
  // Reparte lo que vale el trabajo entre los que martillaron, según cuánto hizo cada uno.
  settleWork(ob, i, kind, value, team) {
    let sum = 0,
      first = true;
    for (const w of ob.work?.values() || []) sum += w;
    for (const [c, w] of ob.work || []) {
      if (!this.clients.has(c.p.id)) continue;
      this.merit(c, kind, max(1, Math.round((value * w) / (sum || 1))), first ? team : 0, { i });
      first = false;
    }
    ob.work = null;
  },
  stepObras() {
    for (const [i, crew] of this.crew) this.advance(i, crew);
    this.crew.clear();
    this.obras.forEach((ob, i) => {
      if (ob.ruin > 0 && !(ob.ruin = max(0, ob.ruin - DT))) plantar(i, ob);
      if (!ob.job) return;
      const { job } = ob,
        v = this.vehicles[job.v];
      if (!v || v.hp <= 0 || v.absent) return void (ob.job = null);
      job.left = max(0, job.left - DT);
      v.prep = max(DT, job.left);
      // Terminado: sale solo, cuando la salida está libre.
      if (job.left > 0 || ocupado(lotes[i], this.vehicles, v.id)) return;
      v.prep = 0;
      v.leaving = { i, left: 14 };
      ob.job = null;
      this.tellTeam(v.team, { kind: 'pedido', what: 'listo', i, k: job.k, vehicle: v.id, id: job.by });
    });
  },
  // ---------- Destruir ----------
  // Una explosión cerca: lastima a la obra de quien sea, también a la propia (el que se retira la puede volar).
  hurtObras(x, y, z, amount, by, reach = 5.5) {
    let hits = 0;
    for (const l of lotes) {
      const ob = this.obras[l.i];
      if (l.base !== undefined || !ob.progress || abs(l.x - x) > 24 || abs(l.z - z) > 24) continue;
      const d = hypot(alLote(l, x, z, false), max(0, y - l.y - 4.6));
      if (d >= reach) continue;
      ob.life -= (amount * (1 - d / reach) ** 0.7) / (OBRAS[l.kind].hp * max(0.3, ob.progress));
      const owner = this.points[l.point].owner,
        foe = owner !== by.team;
      if (foe) hits++;
      if (ob.life > 0) {
        if (owner >= 0 && this.time - (ob.warnAt ?? -99) > OBRA.warn) (ob.warnAt = this.time), this.tellTeam(owner, { kind: 'obra', what: 'ataque', i: l.i });
        continue;
      }
      this.dropObra(l.i, by, foe);
    }
    return hits;
  },
  dropObra(i, by, foe) {
    const l = lotes[i],
      ob = this.obras[i],
      c = this.clients.get(by.id),
      done = ob.progress;
    if (ob.job) {
      const v = this.vehicles[ob.job.v];
      if (v?.hp > 0) this.hurtVehicle(v, v.hp, by);
    }
    this.obras[i] = Object.assign(nueva(), { ruin: OBRA.ruin });
    plantar(i, this.obras[i]);
    this.event('obra', { what: 'destruida', i, id: by.id, team: by.team, foe, x: l.x, y: l.y, z: l.z });
    if (foe && c) this.merit(c, 'obra-destruida', max(1, Math.round(OBRAS[l.kind].points * done)), Math.round(OBRAS[l.kind].points * done), { i });
  },
  // ---------- Pedir vehículos ----------
  order(c, i, k) {
    const p = c.p,
      no = (why) => (this.tell(c, { kind: 'pedido', what: 'no', i, k, why }), false);
    if (!Number.isInteger(i) || !Number.isInteger(k) || p.hp <= 0 || p.vehicle >= 0 || p.ko > 0 || this.phase !== 'playing') return false;
    const l = lotes[i];
    if (!l || alLote(l, p.x, p.z) > OBRA.menu + 0.6) return no('ACERCATE AL TALLER');
    const why = noSePuede(this, p.team, i, k) || (PEDIDOS[k] && !this.garage[garageKind({ ...PEDIDOS[k].g, id: -1 })] ? 'NO DISPONIBLE EN ESTA PARTIDA' : null);
    if (why) return no(why);
    const q = PEDIDOS[k],
      id = cupo(this.vehicles, p.team, k).free,
      [x, z] = enMundo(l, 0, FOSA[l.kind]);
    lugar(this, l).supply -= q.cost;
    this.vehicles[id] = Object.assign(this.newVehicle({ ...garages[id], extra: false, x, z, yaw: l.giro }, id), { prep: q.time });
    this.parked[id] = 0;
    this.obras[i].job = { v: id, k, left: q.time, total: q.time, by: p.id };
    this.tellTeam(p.team, { kind: 'pedido', what: 'ok', i, k, id: p.id });
    return true;
  },
  // Entrada de un vehículo recién armado que sale solo del taller, despacio y frenando si hay alguien adelante.
  rollOut(v) {
    const { leaving } = v,
      l = lotes[leaving.i],
      o = OBRAS[l.kind].lote,
      k = kindOf(v),
      [, b] = enMarco(l, v.x, v.z),
      stop = { hand: true };
    if ((leaving.left -= DT) <= 0 || b <= -o.frente - k.d - 0.7) return (v.leaving = null), stop;
    for (const { p } of this.clients.values()) {
      if (p.hp <= 0 || p.vehicle >= 0 || abs(p.x - v.x) > 12 || abs(p.z - v.z) > 12) continue;
      const [pa, pb] = enMarco(l, p.x, p.z);
      if (abs(pa) < k.w + 0.7 && pb < b && pb > b - k.d - 2.4) return (leaving.left += DT * 0.7), stop;
    }
    return { f: v.speed < 2.1 ? 0.6 : 0, s: 0 };
  },
  // Un vehículo pedido que se perdió o quedó tirado lejos de todos: su lugar vuelve al cupo.
  retire(v) {
    this.vehicles[v.id] = this.newVehicle(garages[v.id], v.id);
    this.parked[v.id] = 0;
  },
  // ---------- Arsenal ----------
  arsenalAt(p) {
    return obraEn(p.x, p.z, OBRA.menu, false, (l) => l.kind === ARSENAL && !noHayArsenal(this, p.team, l.i));
  },
  // Cambia el equipo en el frente y lo cobra del sector. El pedido pasa por setKit, el mismo lugar que valida lo que
  // manda cualquier jugador: ahí es donde va cualquier otro control sobre lo que puede llevar.
  arsenal(c, m) {
    const p = c.p,
      no = (why) => (this.tell(c, { kind: 'arsenal', ok: false, why }), false);
    if (p.hp <= 0 || p.vehicle >= 0 || p.ko > 0 || this.phase !== 'playing') return false;
    const i = this.arsenalAt(p);
    if (i < 0) return no('ACERCATE AL ARSENAL');
    if (m.nade === true) return this.buyNade(c, i);
    const was = [c.nextKit, c.nextRole, c.nextPrimary, c.nextSecondary],
      pt = lugar(this, lotes[i]);
    this.setKit(c, m.kit, { role: m.role, primary: m.primary, secondary: m.secondary });
    const cost = costoEquipo({ role: c.nextRole, primary: c.nextPrimary, secondary: c.nextSecondary, kit: c.nextKit }, { role: c.role, primary: c.primary, secondary: c.secondary, kit: c.mounted || 0 }) + (c.nextRole !== c.role ? OBRA.role : 0),
      pago = lotes[i].base === undefined ? cost : 0; // en la base el equipo no se cobra
    if (pt.supply < pago) {
      [c.nextKit, c.nextRole, c.nextPrimary, c.nextSecondary] = was;
      return no('FALTAN SUMINISTROS');
    }
    pt.supply -= pago;
    this.mount(c);
    p.reload = 0;
    this.tell(c, { kind: 'arsenal', ok: true, i, cost: pago });
    return true;
  },
  // Las granadas no se reponen solas en ningún lado: acá se piden de a una y se pagan.
  buyNade(c, i) {
    const pt = lugar(this, lotes[i]),
      why = c.p.grenades >= ROLES[c.role].grenades ? 'YA LLEVÁS TODAS LAS GRANADAS' : pt.supply < OBRA.nade ? 'FALTAN SUMINISTROS' : null;
    if (why) return this.tell(c, { kind: 'arsenal', ok: false, why }), false;
    pt.supply -= OBRA.nade;
    c.p.grenades++;
    this.tell(c, { kind: 'arsenal', ok: true, nade: true, i, cost: OBRA.nade });
    return true;
  },
  // Al lado de un arsenal propio se reponen balas y vendas como en la base, a cuenta de los suministros del sector.
  refillAt(c) {
    if (!(c.p.hp > 0) || c.p.vehicle >= 0) return null;
    const i = this.arsenalAt(c.p);
    return i >= 0 && lugar(this, lotes[i]).supply >= OBRA.refill ? lugar(this, lotes[i]) : null;
  },
  // ---------- Reaparecer ----------
  // Cuánto sale volver en un sector con el equipo elegido; los bots pagan solo el lugar.
  spawnCost(c) {
    return SUPPLY.spawn + (c.bot || c.isBot ? 0 : costoEquipo({ role: c.role, primary: c.primary, secondary: c.secondary, kit: c.mounted || 0 }));
  },
  // Si el sector no alcanza para el equipo elegido, sale con lo básico.
  thrift(c) {
    const i = c.spawnAt ?? -1;
    if (c.bot || c.isBot || i < 0 || !this.started || !this.canSpawnAt(c.p.team, i) || this.points[i].supply >= this.spawnCost(c)) return;
    const b = basico(c.role);
    Object.assign(c, { mounted: 0, primary: b.primary, secondary: b.secondary });
    this.tell(c, { kind: 'arsenal', ok: false, basic: true, why: 'SIN SUMINISTROS PARA TU EQUIPO  ·  SALISTE CON LO BÁSICO' });
  },
  // Lugares del sector para volver cerca de una obra: alrededor del lote, del lado de atrás.
  nearObra(i) {
    const own = lotes.filter((l) => l.point === i && this.obras[l.i].progress > 0 && hypot(l.x - points[i].x, l.z - points[i].z) < zoneRadius(points[i]) + 30);
    if (!own.length) return null;
    const l = own[(Math.random() * own.length) | 0],
      o = OBRAS[l.kind].lote,
      side = Math.random() < 0.5 ? -1 : 1,
      [x, z] = enMundo(l, side * (o.w + 1 + Math.random() * 2.5), -o.frente + Math.random() * (o.atras + o.frente + 2));
    return { x, z, y: height(x, z) };
  },
};
