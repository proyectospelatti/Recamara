import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { LAUNCHER, LMG, SNIPER, ROLES, MEDIC, KIT, WEAPONS, loadoutOf, cleanLoadout, gunKit, eyeHeight } from '../src/shared.js';

const mock = () => ({
  readyState: 1,
  bufferedAmount: 0,
  events: [],
  send(data) {
    this.events.push(typeof data === 'string' ? JSON.parse(data) : readMessage(new Uint8Array(data), new Map()));
  },
  close() {},
});
const run = (m, n) => {
  for (let i = 0; i < n; i++) m.tick();
};
// n pasos con una entrada fija (por ejemplo, mantener REANIMAR).
let holdSeq = 1e6;
const hold = (m, c, n, extra) => {
  for (let i = 0; i < n; i++) {
    m.input(c, { seq: ++holdSeq, f: 0, s: 0, yaw: c.p.yaw, pitch: 0, ...extra });
    m.tick();
  }
};
// Soldado a pie, lejos de las bases, sin protección.
const put = (c, x, z, extra = {}) =>
  Object.assign(c.p, { x, z, y: height(x, z), vehicle: -1, seat: -1, protect: 0, ragdoll: 0, rise: 0, reload: 0, ...extra });
const kinds = (c, kind) => c.ws.events.filter((e) => e?.t === 'event' && e.kind === kind);

test('Clases: cada una lleva sus armas', () => {
  assert.deepEqual(loadoutOf(1, 4, 0), [1, 4, 5]);
  assert.deepEqual(loadoutOf(0, 4, 1), [2, 4, 5]);
  assert.deepEqual(loadoutOf(0, 4, 2), [LMG, 4, 5, LAUNCHER]);
  assert.deepEqual(loadoutOf(0, 4, 3), [SNIPER, 4, 5]);
  assert.deepEqual(cleanLoadout({ role: 1, primary: 3 }), { role: 1, primary: 3, secondary: 4 });
  assert.deepEqual(cleanLoadout({ role: 9, primary: 8 }), { role: 0, primary: 0, secondary: 4 });
  // El rifle del tirador lleva siempre la mira 4×, aunque se elija otra.
  assert.equal(gunKit(SNIPER, KIT.SUPP | 16), KIT.SUPP | 12);
  const m = new Match();
  const s = m.join(mock(), 'Asalto', 0, { role: 0 }),
    t = m.join(mock(), 'Tirador', 0, { role: 3 }),
    a = m.join(mock(), 'Apoyo', 0, { role: 2, primary: 0 });
  assert.equal(t.p.gun, SNIPER);
  assert.equal(t.p.kit, 12);
  assert.equal(t.p.grenades, ROLES[3].grenades);
  assert.equal(t.p.role, 3);
  assert.equal(a.p.gun, LMG);
  assert.equal(a.p.ammo, WEAPONS[LMG].mag);
  t.switchAt = 0;
  m.changeGun(t, LAUNCHER);
  assert.equal(t.p.gun, SNIPER, 'el tirador no lleva lanzacohetes');
  s.switchAt = 0;
  m.changeGun(s, LAUNCHER);
  assert.equal(s.p.gun, 0, 'el asalto no lleva lanzacohetes');
  a.switchAt = 0;
  m.changeGun(a, LAUNCHER);
  assert.equal(a.p.gun, LAUNCHER, 'el apoyo lleva lanzacohetes');
});

test('Clases: cambiar de clase en la base se aplica al momento', () => {
  const m = new Match();
  const a = m.join(mock(), 'A'),
    b = m.join(mock(), 'B');
  run(m, 2);
  assert.equal(a.p.role, 0);
  m.setKit(a, 0, { role: 1, primary: 3 });
  assert.equal(a.p.role, 1);
  assert.equal(a.p.gun, 3);
  assert.equal(a.p.grenades, 1);
  assert.ok(a.ws.events.some((e) => e.t === 'loadout' && e.role === 1 && e.primary === 3));
  // Lejos de la base espera a reaparecer.
  put(b, 0, -40);
  m.setKit(b, 0, { role: 2 });
  assert.equal(b.p.role, 0);
  m.kill(b, a.p, 0);
  run(m, Math.round(MEDIC.bleed * 30) + 10);
  assert.equal(b.p.role, 2);
  assert.equal(b.p.gun, LMG);
});

test('Médico: cura a los aliados cerca y reanima a los caídos', () => {
  const m = new Match();
  const medic = m.join(mock(), 'Médico', 0, { role: 1 }),
    foe = m.join(mock(), 'Rival'),
    ally = m.join(mock(), 'Aliado'),
    foe2 = m.join(mock(), 'Rival 2');
  assert.equal(medic.p.team, ally.p.team);
  run(m, 2);
  put(medic, 10, -60);
  put(ally, 13, -60, { hp: 40 });
  put(foe, 120, 60);
  put(foe2, 130, 60);
  ally.rest = MEDIC.calm;
  run(m, 60);
  assert.ok(ally.p.hp > 50, 'se curó: ' + ally.p.hp);
  assert.ok(kinds(ally, 'aid').some((e) => e.type === 'heal'));
  // Lejos del médico no cura más rápido que lo normal.
  put(ally, 60, -60, { hp: 40 });
  ally.rest = MEDIC.calm;
  run(m, 30);
  assert.ok(ally.p.hp < 42);
  // Caído al lado del médico: si el médico no mantiene REANIMAR, no pasa nada.
  put(ally, 12, -60);
  m.kill(ally, foe.p, 0);
  assert.equal(ally.p.down, true);
  assert.equal(ally.p.respawn, MEDIC.bleed);
  run(m, Math.ceil(MEDIC.revive * 30) + 5);
  assert.equal(ally.p.hp, 0, 'quedarse parado al lado ya no reanima');
  // Manteniendo REANIMAR lo levanta: poca vida, aturdido y sin protección.
  const score = m.scores[ally.p.team];
  hold(m, medic, Math.ceil(MEDIC.revive * 30) + 3, { revive: true });
  assert.equal(ally.p.hp, MEDIC.reviveHp);
  assert.equal(ally.p.down, false);
  assert.ok(ally.p.stun > 0, 'se levanta aturdido');
  assert.equal(ally.p.protect, 0, 'sin protección al levantarse');
  assert.ok(Math.hypot(ally.p.x - 12, ally.p.z + 60) < 0.5, 'se levanta donde cayó');
  assert.equal(m.scores[ally.p.team] >= score + 1, true);
  assert.ok(ally.ws.events.some((e) => e.kind === 'revive' && e.to === ally.p.id));
  // El aturdimiento pasa y no deja correr mientras dura.
  run(m, Math.ceil(MEDIC.stun * 30) + 2);
  assert.equal(ally.p.stun, 0);
  // Si suelta a mitad de camino, se corta y hay que empezar de nuevo.
  put(ally, 12, -60);
  m.kill(ally, foe.p, 0);
  hold(m, medic, 30, { revive: true });
  assert.ok(ally.p.revive > 0.3 && ally.p.hp === 0);
  hold(m, medic, 2, {});
  assert.equal(ally.p.revive, 0, 'al soltar se corta');
  assert.ok(kinds(ally, 'reviveStop').length > 0);
  // Mientras lo reanima, el médico queda agachado y quieto aunque quiera moverse.
  const mx = medic.p.x;
  hold(m, medic, 20, { revive: true, f: 1 });
  assert.equal(medic.p.crouch, true);
  assert.ok(Math.abs(medic.p.x - mx) < 0.05, 'el médico no se mueve mientras reanima');
  hold(m, medic, 2, {});
  // El caído queda tendido: ni se mueve ni gira, por más que lo intente.
  put(medic, 80, -60);
  run(m, 2);
  const ax = ally.p.x, az = ally.p.z;
  hold(m, ally, 60, { f: 1, yaw: 0 });
  const crawl = Math.hypot(ally.p.x - ax, ally.p.z - az);
  assert.ok(crawl < 0.02, 'no se mueve: ' + crawl);
  assert.equal(ally.p.prone, true);
  // Rendirse: no antes de minRespawn desde que cayó; después reaparece en la base.
  put(ally, 70, -60);
  m.kill(ally, foe.p, 0);
  hold(m, ally, 1, { giveup: true });
  run(m, Math.round((MEDIC.minRespawn - 1) * 30));
  assert.equal(ally.p.hp, 0, 'todavía no puede reaparecer');
  run(m, 2 * 30);
  assert.equal(ally.p.hp, 100);
  assert.ok(Math.hypot(ally.p.x - 70, ally.p.z + 60) > 20);
  // Sin médico ni rendirse, se desangra y reaparece en la base.
  put(ally, 70, -60);
  m.kill(ally, foe.p, 0);
  run(m, Math.round(MEDIC.bleed * 30) - 30);
  assert.equal(ally.p.hp, 0);
  run(m, 45);
  assert.equal(ally.p.hp, 100);
  assert.ok(Math.hypot(ally.p.x - 70, ally.p.z + 60) > 20);
});

test('Apoyo: reparte munición a los aliados cerca, pero no granadas ni cohetes', () => {
  const m = new Match();
  const sup = m.join(mock(), 'Apoyo', 0, { role: 2 }),
    foe = m.join(mock(), 'Rival'),
    ally = m.join(mock(), 'Aliado');
  run(m, 2);
  put(sup, 10, -60);
  sup.switchAt = 0;
  m.changeGun(sup, LAUNCHER);
  sup.p.ammo = 0;
  sup.p.reserve = 0;
  put(ally, 14, -60, { reserve: 0, grenades: 0 });
  put(foe, 120, 60);
  run(m, 30 * 12);
  assert.ok(ally.p.reserve >= 30, 'recibió cargadores: ' + ally.p.reserve);
  assert.equal(ally.p.grenades, 0, 'las granadas no se reponen solas');
  assert.ok(kinds(ally, 'aid').some((e) => e.type === 'ammo'));
  assert.ok(ally.p.reserve <= WEAPONS[ally.p.gun].reserve);
  assert.equal(sup.p.ammo + sup.p.reserve, 0, 'el apoyo no se recarga cohetes solo en el campo');
  sup.switchAt = 0;
  m.changeGun(sup, LMG);
  run(m, 30 * 12);
  assert.equal(sup.inventory[LAUNCHER].ammo + sup.inventory[LAUNCHER].reserve, 0, 'tampoco con el LC-90 guardado');
});

test('Tirador: el rival que recibe un tiro queda marcado para su equipo', () => {
  const m = new Match();
  const sniper = m.join(mock(), 'Tirador', 0, { role: 3 }),
    foe = m.join(mock(), 'Rival'),
    ally = m.join(mock(), 'Aliado');
  run(m, 2);
  put(sniper, 0, -60, { ads: true, moving: false, ground: true, crouch: false });
  put(foe, 0, -110);
  put(ally, 30, -60);
  const p = sniper.p,
    eye = p.y + eyeHeight(p),
    dz = foe.p.z - p.z;
  p.yaw = 0;
  p.pitch = Math.atan2(foe.p.y + 1.25 - eye, Math.abs(dz));
  sniper.shot = 0;
  sniper.input = { ...sniper.input, vt: undefined };
  m.fire(sniper);
  run(m, 10);
  assert.ok(foe.p.hp < 100, 'le pegó');
  assert.ok(kinds(ally, 'spot').some((e) => e.id === foe.p.id));
  assert.equal(kinds(foe, 'spot').length, 0, 'el rival no se entera');
});

test('Escuadrones: se puede elegir uno con lugar', () => {
  const m = new Match();
  const cs = Array.from({ length: 12 }, (_, i) => m.join(mock(), 'J' + i));
  const blue = cs.filter((c) => c.p.team === 0);
  assert.equal(m.setSquad(blue[0], 2), true);
  assert.equal(blue[0].p.squad, 2);
  for (const c of blue.slice(1, 4)) m.setSquad(c, 2);
  assert.equal(blue.filter((c) => c.p.squad === 2).length, 4);
  assert.equal(m.setSquad(blue[4], 2), false, 'lleno');
  const c = m.join(mock(), 'Con escuadrón', 0, { squad: 3 });
  assert.equal(c.p.squad, 3);
  // Viaja en el estado junto con la clase.
  c.p.role = 2;
  const s = decodeState(new Uint8Array(encodeState(m.state())), new Map());
  const mine = s.players.find((q) => q.id === c.p.id);
  assert.equal(mine.squad, 3);
  assert.equal(mine.role, 2);
});
