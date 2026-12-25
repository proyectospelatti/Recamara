// Cohete que se carga y se guarda, vehículos que se roban, golpe al cuerpo que noquea y onda que aturde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height, bases, vehicles as garages } from '../src/map.js';
import { KO, SHOCK, LAUNCHER, LMG, ROCKET, WEAPONS, WOUND, GRENADE, DT, mayBoard, seatCount } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
const kinds = (c, k) => c.ws.events.filter((e) => e.kind === k);
function scene(luck = 0.99, role = 2) {
  const m = new Match();
  m.practice = true;
  m.luck = () => luck;
  const a = m.join(mock(), 'Uno', 0, { role }, 0),
    b = m.join(mock(), 'Dos', 0, { role }, 1);
  m.phase = 'playing';
  Object.assign(a.p, { x: 86, z: -100, y: height(86, -100), protect: 0 });
  Object.assign(b.p, { x: 86, z: -112, y: height(86, -112), protect: 0 });
  const run = (s, input = {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) {
      for (const c of [a, b]) m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: c.p.yaw, pitch: c.p.pitch, f: 0, s: 0, ...(c === a ? input : {}) });
      m.tick();
    }
  };
  return { m, a, b, run };
}

test('El lanzacohetes se saca descargado, se carga solo y recién ahí dispara', () => {
  const { m, a, run } = scene();
  m.changeGun(a, LAUNCHER);
  assert.equal(a.p.gun, LAUNCHER);
  assert.equal(a.p.ammo, 0);
  assert.equal(a.p.reserve, 2);
  const T = ROCKET.draw + WEAPONS[LAUNCHER].reload;
  run(T - 0.2, { fire: true });
  assert.equal(kinds(a, 'rocket').length, 0, 'todavía no puede tirar');
  run(0.4);
  assert.equal(a.p.ammo, 1);
  assert.equal(a.p.reserve, 1);
  run(0.2, { fire: true });
  assert.equal(kinds(a, 'rocket').length, 1);
});

test('Para guardarlo primero le saca el cohete, y no pierde ninguno', () => {
  const { m, a, run } = scene();
  m.changeGun(a, LAUNCHER);
  run(ROCKET.draw + WEAPONS[LAUNCHER].reload + 0.1);
  m.changeGun(a, LMG);
  assert.equal(a.p.gun, LAUNCHER, 'todavía lo tiene en las manos');
  assert.ok(a.p.bag > 0);
  const seen = decodeState(encodeState(m.state())).players.find((p) => p.id === a.p.id);
  assert.ok(Math.abs(seen.bag - a.p.bag) < 0.02, 'los demás lo ven');
  run(ROCKET.stow - 0.2, { fire: true });
  assert.equal(kinds(a, 'rocket').length, 0, 'no se dispara mientras lo guarda');
  run(0.4);
  assert.equal(a.p.gun, LMG);
  assert.equal(a.inventory[LAUNCHER].ammo + a.inventory[LAUNCHER].reserve, 2);
  // Descargado se guarda al instante; arrepentirse a mitad de camino lo deja en las manos.
  run(0.5);
  m.changeGun(a, LAUNCHER);
  run(0.5);
  m.changeGun(a, LMG);
  assert.equal(a.p.gun, LMG, 'a medio cargar se guarda enseguida');
  run(0.5);
  m.changeGun(a, LAUNCHER);
  run(ROCKET.draw + WEAPONS[LAUNCHER].reload + 0.1);
  m.changeGun(a, 4);
  run(0.5);
  m.changeGun(a, LAUNCHER);
  assert.ok(!a.p.bag);
  run(2);
  assert.equal(a.p.gun, LAUNCHER);
  assert.equal(a.p.ammo + a.p.reserve, 2);
});

test('Un vehículo enemigo vacío y lejos de su base se puede tomar; con alguien adentro o en su base, no', () => {
  const { m, a, b, run } = scene();
  const v = m.vehicles.find((q) => q.kind === 0 && !q.quad && q.team === 1);
  Object.assign(v, { x: 86, z: -103, y: height(86, -103), yaw: 0, speed: 0 });
  assert.ok(mayBoard(a.p, v));
  v.seats[0] = b.p.id;
  Object.assign(b.p, { vehicle: v.id, seat: 0 });
  assert.ok(!mayBoard(a.p, v), 'ocupado');
  run(0.1, { use: true });
  assert.equal(a.p.vehicle, -1);
  m.unseat(b.p);
  Object.assign(b.p, { x: 60, z: -160 });
  run(0.5);
  run(DT, { use: true });
  assert.equal(a.p.vehicle, v.id);
  assert.equal(v.team, 0, 'ahora es del que lo tomó');
  assert.equal(kinds(b, 'taken').length, 1, 'avisa');
  run(4);
  assert.equal(v.seats[0], a.p.id);
  // El dueño original ahora le puede tirar, y no se lo puede llevar mientras haya alguien.
  assert.ok(!mayBoard(b.p, v));
  m.hurtVehicle(v, 99999, b.p);
  for (let i = 0; i < 30 * 200 && !m.vehicles[v.id].hp; i++) m.tick();
  assert.equal(m.vehicles[v.id].team, garages[v.id].team, 'el nuevo vuelve a ser del bando de siempre');
  const parked = m.vehicles.find((q) => q.kind === 0 && q.team === 1 && q.hp > 0 && Math.hypot(q.x - bases[1].x, q.z - bases[1].z) < 20);
  if (parked) assert.ok(!mayBoard(a.p, parked), 'en su base está a salvo');
});

test('Un golpe mortal al cuerpo a veces voltea: se levanta solo, con poca vida y sangrando', () => {
  const { m, a, b, run } = scene(0.1);
  b.p.hp = 30;
  b.p.hp = 0;
  assert.ok(m.knock(b, 48, 30, a.p, true));
  m.gash(b, 48, a.p);
  assert.ok(b.p.hp >= Math.min(29, KO.left[0]) && b.p.hp < 30);
  assert.ok(b.p.ko >= KO.short[0] && b.p.ko <= KO.short[1]);
  assert.equal(b.p.wound, 1, 'sangra, pero no se muere dormido');
  assert.ok(!b.p.down && !b.p.deaths);
  run(KO.short[1] + 0.3);
  assert.ok(b.p.hp > 0 && !b.p.ko, 'despierta sin ayuda');
  b.p.hp = 0;
  assert.ok(!m.knock(b, 48, 20, a.p, true), 'dos seguidas no');
});

test('Una explosión cerca aturde aunque no lastime; lejos, detrás de nada, no', () => {
  const { m, a, b, run } = scene();
  a.p.protect = b.p.protect = 0;
  a.p.stun = b.p.stun = 0;
  const R = GRENADE.radius;
  b.p.x = 86 + R * 1.3;
  b.p.y = height(b.p.x, b.p.z);
  a.p.x = 86 - R * 4;
  a.p.y = height(a.p.x, a.p.z);
  m.blast({ owner: a.p.id, team: 0, x: 86, y: height(86, b.p.z) + 0.6, z: b.p.z });
  assert.equal(b.p.hp, 100);
  assert.ok(b.p.stun > SHOCK.time[0] && b.p.stun < SHOCK.time[1], 'aturdido ' + b.p.stun);
  assert.ok(!a.p.stun);
  run(SHOCK.time[1]);
  assert.ok(!b.p.stun, 'se le pasa');
  assert.ok(WOUND && seatCount);
});

test('Los bots le tiran al lugar donde vieron esconderse a un rival', async () => {
  const { Bots } = await import('../src/bots.js');
  const m = new Match();
  m.practice = true;
  const me = m.join(mock(), 'Yo', 0, {}, 0);
  m.addBots({ allies: 0, enemies: 2, level: 2 }, me);
  m.phase = 'playing';
  for (let i = 0; i < 5; i++) m.tick();
  assert.ok(Bots && m.bots.list.length >= 2);
  const c = m.bots.list[0],
    b = c.bot;
  Object.assign(c.p, { x: 86, z: -100, y: height(86, -100), vehicle: -1, hp: 100, protect: 0, reload: 0, gun: 0, ammo: 30 });
  let aim = null,
    pinned = 0;
  // Muchas pérdidas de vista: la mayoría de las veces lo clava, y siempre apuntando a ese lugar.
  for (let k = 0; k < 40; k++) {
    b.lost = { id: me.p.id, x: 86, y: height(86, -130), z: -130, t: m.time - 0.5 - k * 0.01 };
    m.bots.list[1].bot.pin = null;
    if (m.bots.suppress(c, b, (at) => (aim = at))) {
      pinned++;
      assert.ok(Math.hypot(aim.x - 86, aim.z + 130) < 1.3 && aim.pin);
    }
  }
  assert.ok(pinned > 15, 'clava ' + pinned + ' de 40');
  b.lost.t = m.time - 20;
  assert.ok(!m.bots.suppress(c, b, () => {}), 'después de un rato lo deja');
});

test('La granada propia lastima igual que a un enemigo a la misma distancia', () => {
  const { m, a, b } = scene();
  Object.assign(a.p, { x: 83, z: -100, y: height(86, -100), hp: 100 });
  Object.assign(b.p, { x: 89, z: -100, y: height(86, -100), hp: 100 });
  m.explode(86, height(86, -100), -100, a.p.id, a.p.team, GRENADE.radius ?? 7, 60, 0, 0);
  assert.ok(a.p.hp < 100);
  assert.equal(a.p.hp, b.p.hp);
});
