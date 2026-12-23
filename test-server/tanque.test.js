// Tanques: munición perforante y explosiva, ametralladora de la escotilla y lo que viaja por la red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { height, solids } from '../src/map.js';
import { AP, HE, SHELLS, shellsOf, TOP, HATCH, HMG, HMG_UP, CANNON, DT, kindOf, seatCount, mans, onHatch, gunSeat, gunYaw, gunPitch, hmgSight, clearVehicle, inBase, isTruck } from '../src/shared.js';
import { soldierHit, vehicleHit, guardHit } from '../src/targets.js';

const mock = () => ({
  readyState: 1,
  bufferedAmount: 0,
  events: [],
  send(d) {
    this.events.push(typeof d === 'string' ? JSON.parse(d) : readMessage(new Uint8Array(d), new Map()));
  },
  close() {},
});
// Un lugar llano y despejado: que ninguna loma ni pared tape los tiros.
const site = (() => {
  let best = null;
  for (let x = -300; x <= 300; x += 8)
    for (let z = -230; z <= 230; z += 8) {
      if (!clearVehicle({ id: 4, kind: 1, team: 0 }, x, z, 0) || inBase({ x, z }, 0, 40) || inBase({ x, z }, 1, 40)) continue;
      let bad = 0;
      const h = height(x, z);
      for (let a = 0; a < 6.28; a += 0.4) for (let r = 4; r <= 44; r += 5) bad += Math.abs(height(x + Math.cos(a) * r, z + Math.sin(a) * r) - h);
      for (const b of solids) if (Math.hypot(b.x - x, b.z - z) < 46) bad += 6;
      if (!best || bad < best.bad) best = { x, z, bad };
    }
  return best;
})();
function scene(id = 4) {
  const m = new Match();
  m.practice = true;
  m.luck = () => 1;
  const driver = m.join(mock(), 'Comandante', 0, {}, 0),
    gunner = m.join(mock(), 'Escotilla', 0, {}, 0),
    foe = m.join(mock(), 'Rival', 0, {}, 1);
  m.phase = 'playing';
  const v = m.vehicles[id];
  for (const w of m.vehicles) if (w !== v && Math.hypot(w.x - site.x, w.z - site.z) < 70) (w.x = -390), (w.z = 270);
  v.seats.fill(null);
  v.seats[0] = driver.p.id;
  Object.assign(v, { x: site.x, z: site.z, y: height(site.x, site.z), yaw: 0, speed: 0 });
  Object.assign(driver.p, { vehicle: id, seat: 0, protect: 0 });
  if (id < 6) (v.seats[HATCH] = gunner.p.id), Object.assign(gunner.p, { vehicle: id, seat: HATCH, protect: 0 });
  else Object.assign(gunner.p, { x: -380, z: -260 });
  let seq = 0;
  const step = (cmd = {}, gun = {}, enemy = {}) => {
    seq++;
    m.input(driver, { seq, yaw: 0, pitch: 0, ...cmd });
    m.input(gunner, { seq, yaw: gunner.p.yaw, pitch: gunner.p.pitch, ...gun });
    m.input(foe, { seq, yaw: 0, pitch: 0, ...enemy });
    m.tick();
  };
  const place = (p, a, r) => {
    const x = v.x - Math.sin(a) * r,
      z = v.z - Math.cos(a) * r;
    Object.assign(p, { x, z, y: height(x, z), hp: 100, down: false, blown: false, respawn: 0, protect: 0, vehicle: -1, seat: -1, wound: 0 });
  };
  // Apunta el cañón (con su caída) a un punto y tira.
  const shoot = (at, kind) => {
    const d = Math.hypot(at.x - v.x, at.z - v.z) - CANNON.barrel;
    v.shell = kind;
    v.shells[kind] = 9;
    v.cool = 0;
    v.ty = Math.atan2(v.x - at.x, v.z - at.z) - v.yaw;
    v.tp = Math.atan2(at.y - (v.y + CANNON.pivot) + (9.81 / (2 * CANNON.speed ** 2)) * d * d, d);
    m.cannon(driver, v);
    for (let i = 0; i < 8; i++) m.time += DT, flush(m);
  };
  return { m, v, driver, gunner, foe, step, place, shoot };
}
const flush = (m) => {
  while (m.flights.length && m.flights[0].at <= m.time + 1e-8) m.flights.shift().apply();
};
// Daño medio a un soldado parado a r metros de donde pega el proyectil en el piso.
function splash(id, kind, r) {
  const s = scene(id),
    at = { x: s.v.x, z: s.v.z - 26 };
  at.y = height(at.x, at.z);
  s.place(s.foe.p, 0, 200);
  // Primero un tiro para ver dónde cae de verdad; después, el soldado a r metros de ahí.
  s.shoot(at, kind);
  const e = s.driver.ws.events.filter((q) => q.kind === 'cannon').at(-1);
  Object.assign(s.foe.p, { x: e.tx + r, z: e.tz, y: height(e.tx + r, e.tz), hp: 100 });
  s.shoot(at, kind);
  return 100 - s.foe.p.hp;
}
// Daño medio contra el blindado rival visto de costado.
function plate(id, target, kind, yaw = Math.PI / 2, n = 60) {
  let sum = 0;
  const s = scene(id),
    t = s.m.vehicles[target];
  s.place(s.foe.p, 0, 200);
  for (let i = 0; i < n; i++) {
    Object.assign(t, { x: s.v.x, z: s.v.z - 40, y: height(s.v.x, s.v.z - 40), yaw, ty: 0, hp: 1e5, respawn: 0 });
    const was = t.hp;
    s.shoot({ x: t.x, y: t.y + 1.1, z: t.z }, kind);
    // La munición detonada lo destruye de una: acá se cuenta como un impacto fuerte y nada más.
    sum += Math.min(700, was - t.hp);
  }
  return sum / n;
}

test('Explosiva: mucho más daño y radio contra la infantería; la perforante casi no salpica', () => {
  for (const id of [4, 6]) {
    const near = splash(id, HE, 2),
      ap = splash(id, AP, 2);
    assert.ok(near > 50, id + ' explosiva a 2 m: ' + near);
    assert.ok(ap <= 5, id + ' perforante a 2 m: ' + ap);
  }
  assert.ok(splash(4, HE, 3) >= 100, 'el pesado mata a 3 m');
  const far = splash(4, HE, 6);
  assert.ok(far > 25 && far < 90, 'a 6 m hiere: ' + far);
  assert.ok(splash(6, HE, 6) < far, 'el cañón menor llega menos lejos');
});

test('Perforante: mucho más daño a otros blindados, y el cañón liviano hace menos', () => {
  const heavyAP = plate(4, 5, AP),
    heavyHE = plate(4, 5, HE),
    lightAP = plate(6, 5, AP),
    lightHE = plate(6, 5, HE);
  assert.ok(heavyAP > heavyHE * 4, 'pesado ' + [heavyAP, heavyHE].map(Math.round));
  assert.ok(lightAP > lightHE * 4, 'liviano ' + [lightAP, lightHE].map(Math.round));
  assert.ok(lightAP < heavyAP * 0.55, 'liviano contra pesado ' + [lightAP, heavyAP].map(Math.round));
  // Con la explosiva hacen falta muchos tiros; con la perforante, de costado, unos cuatro.
  const hits = kindOf({ kind: 1, id: 5 }).hp / heavyAP;
  assert.ok(hits > 3 && hits < 5.5, 'tiros de costado ' + hits.toFixed(1));
});

test('Contra un 4×4 sirven las dos: el pesado lo destruye de un tiro', () => {
  for (const kind of [AP, HE]) {
    const s = scene(4),
      t = s.m.vehicles[2];
    s.place(s.foe.p, 0, 200);
    Object.assign(t, { x: s.v.x, z: s.v.z - 35, y: height(s.v.x, s.v.z - 35), yaw: Math.PI / 2 });
    s.shoot({ x: t.x, y: t.y + 0.8, z: t.z }, kind);
    assert.equal(t.hp, 0);
  }
});

test('Cambiar de munición cuesta una recarga corta y se dispara lo que quedó cargado', () => {
  const { v, driver, step } = scene();
  assert.equal(v.shell, AP);
  step({ shell: HE });
  assert.equal(v.shell, HE);
  assert.ok(Math.abs(v.cool - SHELLS.heavy.swap) < DT * 1.5 && SHELLS.heavy.swap < SHELLS.heavy.reload);
  step({ fire: true });
  assert.ok(!driver.ws.events.some((e) => e.kind === 'cannon'), 'mientras cambia no tira');
  // Pedir la que ya está no reinicia nada, y el pedido no queda repitiéndose.
  const left = v.cool;
  step({ shell: HE });
  assert.ok(v.cool < left);
  while (v.cool > 0) step();
  step({ fire: true });
  const e = driver.ws.events.filter((e) => e.kind === 'cannon');
  assert.equal(e.length, 1);
  assert.equal(e[0].shell, HE);
  assert.deepEqual(v.shells, [SHELLS.heavy.kinds[AP].stock, SHELLS.heavy.kinds[HE].stock - 1]);
  assert.ok(Math.abs(v.cool - SHELLS.heavy.reload) < 0.05);
  // Con la recarga larga a medias, cambiar no la acorta.
  step({ shell: AP });
  assert.ok(v.cool > SHELLS.heavy.reload - 0.2);
});

test('Los proyectiles se acaban, pasa solo a la otra munición y la base repone', () => {
  const { m, v, driver, step } = scene();
  v.shells = [1, 1];
  const shots = () => driver.ws.events.filter((e) => e.kind === 'cannon').length;
  for (let i = 0; i < 500; i++) step({ fire: true });
  assert.equal(shots(), 2, 'tira lo que tenía de cada una');
  assert.deepEqual(v.shells, [0, 0]);
  assert.ok(driver.ws.events.some((e) => e.kind === 'dry'), 'avisa que no queda nada');
  for (let i = 0; i < 60; i++) step();
  assert.deepEqual(v.shells, [0, 0], 'en el campo no se repone');
  // A la base: quieto carga, y no pasa del máximo.
  const at = homeOf(v.team);
  Object.assign(v, { x: at.x, z: at.z, y: height(at.x, at.z), speed: 0 });
  for (let i = 0; i < 90; i++) step();
  assert.ok(v.shells[0] >= 3 && v.shells[1] >= 3 && v.shells[0] < 6, 'a los 3 s: ' + v.shells);
  for (let i = 0; i < 700; i++) step();
  assert.deepEqual(v.shells, shellsOf(v).kinds.map((k) => k.stock));
});
function homeOf(team) {
  // Donde nace el tanque ya está dentro de la base.
  const fresh = new Match().vehicles[4 + team];
  assert.ok(inBase(fresh, team));
  return fresh;
}

test('El tanque pesado suma el asiento de la escotilla y viaja entero por la red', () => {
  const { m, v, driver, gunner } = scene();
  assert.equal(seatCount(v), 3);
  assert.equal(seatCount(m.vehicles[6]), 2);
  assert.equal(gunSeat(v), HATCH);
  assert.equal(gunSeat(m.vehicles[6]), -1);
  Object.assign(v, { ty: -2.1, tp: 0.2, gy: 1.3, gp: -0.31, shell: HE, shells: [7, 13], scar: 0.5 });
  Object.assign(m.vehicles[7], { shell: HE, shells: [48, 39] });
  const s = decodeState(encodeState(m.state()), new Map()),
    got = s.vehicles[v.id];
  assert.deepEqual(got.seats, [driver.p.id, null, gunner.p.id]);
  assert.ok(Math.abs(got.gy - 1.3) < 0.01 && Math.abs(got.gp + 0.31) < 0.01 && Math.abs(got.ty + 2.1) < 0.01);
  assert.equal(got.shell, HE);
  assert.deepEqual(got.shells, [7, 13]);
  assert.ok(Math.abs(got.scar - 0.5) < 0.01);
  assert.deepEqual(s.vehicles[7].shells, [48, 39]);
  assert.equal(s.vehicles[0].shells, undefined);
  // Un estado de un servidor anterior (sin estos bytes) se sigue leyendo.
  const old = encodeState(m.state());
  assert.doesNotThrow(() => decodeState(old.slice(0, old.byteLength - 32 - m.clients.size), new Map()));
});

test('Se sube primero el que maneja, después la ametralladora, y F recorre en ese orden', () => {
  const { m, v, driver, gunner, foe, step } = scene();
  v.seats.fill(null);
  for (const c of [driver, gunner]) Object.assign(c.p, { vehicle: -1, seat: -1 });
  const near = (c, dx) => Object.assign(c.p, { x: v.x + dx, z: v.z, y: height(v.x + dx, v.z) });
  near(driver, 3);
  near(gunner, -3);
  Object.assign(foe.p, { x: 200, z: 180 });
  step({ use: true });
  step({}, { use: true });
  assert.equal(driver.p.seat, 0);
  assert.equal(gunner.p.seat, HATCH);
  for (let i = 0; i < 150; i++) step();
  step({}, { swap: true });
  assert.equal(gunner.p.seat, 1);
  for (let i = 0; i < 15; i++) step();
  step({}, { swap: true });
  assert.equal(gunner.p.seat, HATCH);
  void m;
});

test('La torreta lleva el arma, pero la ametralladora apunta por su cuenta y pega donde marca', () => {
  const { m, v, foe, step, place } = scene();
  for (let k = 0; k < 8; k++) {
    place(foe.p, (k * Math.PI) / 4, 32);
    if (v.top) (v.top.heat = 0), (v.top.hot = false);
    for (let n = 0; n < 80 && foe.p.hp > 0; n++) {
      const s = hmgSight(v);
      // El comandante gira la torreta para otro lado mientras tanto.
      step({ yaw: 2.4 * Math.sin(n / 25) }, { yaw: Math.atan2(s.x - foe.p.x, s.z - foe.p.z), pitch: Math.atan2(foe.p.y + 1 - s.y, Math.hypot(foe.p.x - s.x, foe.p.z - s.z)), fire: n > 18 });
    }
    assert.ok(foe.p.hp <= 0, 'rumbo ' + k * 45);
    assert.equal(v.hp, kindOf(v).hp, 'no se tira a sí mismo');
  }
  assert.equal(foe.ws.events.filter((e) => e.kind === 'kill').at(-1)?.weapon, 5);
  // Topes del caño
  for (let i = 0; i < 60; i++) step({}, { yaw: 1, pitch: -1.3 });
  assert.ok(Math.abs(gunPitch(v) - TOP.floor) < 0.01);
  assert.ok(Math.abs(Math.atan2(Math.sin(gunYaw(v) - 1), Math.cos(gunYaw(v) - 1))) < 0.02);
  for (let i = 0; i < 60; i++) step({}, { yaw: 1, pitch: 1.3 });
  assert.ok(Math.abs(gunPitch(v) - HMG_UP) < 0.01);
  void m;
});

test('El calor de la escotilla va aparte del de la coaxial', () => {
  const { v, driver, gunner, step } = scene();
  for (let i = 0; i < 300 && !v.top?.hot; i++) step({}, { yaw: 0, pitch: 0.4, fire: true });
  assert.ok(v.top.hot && !(v.heat > 0), 'se recalienta sola');
  step();
  assert.ok(gunner.ws.events.some((e) => e.kind === 'coaxHeat' && e.hot));
  assert.ok(!driver.ws.events.some((e) => e.kind === 'coaxHeat'));
  const n = () => driver.ws.events.filter((e) => e.kind === 'shot' && e.gun !== 9).length;
  step({ coax: true });
  assert.equal(n(), 1, 'la coaxial sigue tirando');
  assert.ok(HMG.heat > 0);
});

test('El de la escotilla asoma de la cintura para arriba: le pegan de costado y de atrás, el escudo lo cubre de frente', () => {
  const { m, v, gunner, driver, foe, step } = scene();
  for (let i = 0; i < 10; i++) step({}, { yaw: 0, pitch: 0 });
  const p = gunner.p;
  assert.ok(mans(p) && onHatch(p) && !mans(driver.p));
  const from = (dy, a) => [p.x - Math.sin(a) * 20, p.y + dy, p.z - Math.cos(a) * 20, Math.sin(a), 0, Math.cos(a)];
  const shot = (dy, a) => {
    const r = from(dy, a),
      hit = soldierHit(p, ...r, 0),
      own = Math.min(hit.body, hit.face),
      steel = Math.min(vehicleHit(v, ...r, 0).t, guardHit(v, ...r, 0));
    return own < steel ? 'soldado' : steel < 60 ? 'chapa' : 'nada';
  };
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    assert.equal(shot(1.35, a), 'soldado', 'pecho desde ' + a);
    assert.equal(shot(1.63, a), 'soldado', 'cabeza desde ' + a);
    assert.equal(shot(0.7, a), 'chapa', 'las piernas van adentro');
  }
  assert.equal(shot(1.3, 0), 'chapa', 'de frente el escudo para la bala');
  assert.equal(shot(1.66, 0), 'soldado', 'pero asoma la cabeza');
  // Con un fusil de verdad, desde el costado.
  Object.assign(foe.p, { x: v.x + 18, z: v.z + p.z - v.z, hp: 100, protect: 0, vehicle: -1 });
  foe.p.y = height(foe.p.x, foe.p.z);
  for (let i = 0; i < 40 && p.hp > 0; i++) {
    const eye = foe.p.y + 1.62;
    step({}, { yaw: 0, pitch: 0 }, { yaw: Math.atan2(foe.p.x - p.x, foe.p.z - p.z), pitch: Math.atan2(p.y + 1.45 - eye, Math.hypot(foe.p.x - p.x, foe.p.z - p.z)), ads: true, fire: i > 10 });
  }
  assert.ok(p.hp <= 0, 'cae');
  assert.equal(v.seats[HATCH], null, 'y deja libre el asiento');
  assert.ok(driver.p.hp === 100, 'el de adentro ni se entera');
  void m;
});

test('Una explosión al lado lastima al que asoma, no al que va adentro', () => {
  const { m, v, gunner, driver, foe, step } = scene();
  step();
  m.explode(v.x + 2.2, v.y + 2.2, v.z, foe.p.id, 1, SHELLS.heavy.kinds[HE].radius, SHELLS.heavy.kinds[HE].damage, 0.1, 0);
  assert.ok(gunner.p.hp < 70 && gunner.p.hp > 0, 'queda con ' + gunner.p.hp);
  assert.equal(driver.p.hp, 100);
});

test('Los bots eligen la munición según el blanco y completan la escotilla', () => {
  const want = { ap: 0, he: 0, wrongAp: 0, wrongHe: 0 };
  let rode = 0,
    fired = 0;
  // Cada partida es distinta: hasta cuatro, para no depender de la suerte de una.
  for (let game = 0; game < 4 && rode <= 60; game++) {
  const m = new Match();
  m.practice = true;
  const me = m.join(mock(), 'Yo', 0, {}, 0);
  m.addBots({ allies: 9, enemies: 9, level: 1 }, me);
  const real = m.cannon.bind(m);
  m.cannon = (c, v) => {
    const before = v.shells[0] + v.shells[1];
    real(c, v);
    if (v.shells[0] + v.shells[1] < before && c.bot) {
      const man = c.bot.target && c.bot.vis && !onHatch(c.bot.target.p),
        armor = c.bot.vehicle?.kind === 1;
      if (man && !armor) v.shell === HE ? want.he++ : want.wrongHe++;
      if (armor && !man) v.shell === AP ? want.ap++ : want.wrongAp++;
    }
  };
  for (let i = 0; i < 30 * 150; i++) {
    m.input(me, { seq: i, yaw: 0, pitch: 0 });
    m.tick();
    for (const v of m.vehicles) if (v.kind === 1 && !isTruck(v) && v.seats[2] != null && m.clients.get(v.seats[2])?.bot) rode++;
    fired = want.ap + want.he + want.wrongAp + want.wrongHe;
  }
  }
  assert.ok(rode > 60, 'alguien viajó en la escotilla: ' + rode);
  if (fired > 6) assert.ok(want.ap + want.he > (want.wrongAp + want.wrongHe) * 1.5, JSON.stringify(want));
  console.log('munición de los bots', JSON.stringify(want), 'escotilla', Math.round(rode / 30) + ' s');
});
