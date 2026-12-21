import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armorHit, plateAt, wreckFate, RICOCHET, BLOCKED, PIERCED, WRECK_POP, WRECK_FIRE, WRECK_COOK } from '../src/penetration.js';

const tank = (o = {}) => ({ id: 5, kind: 1, x: 0, y: 0, z: 0, yaw: 0, ty: 0, ...o });
const many = (f, n = 400) => Array.from({ length: n }, f);

test('Blindaje: el glacis inclinado de frente rebota o aguanta, nunca perfora', () => {
  const res = many(() => armorHit(tank(), { x: 0, y: 1.2, z: -3.35 }, { x: 0, y: 0, z: 1 }, 100));
  assert.ok(res.every((r) => r.plate === 0 && r.angle >= 68 && r.angle <= 72), 'glacis a unos 70°');
  assert.ok(res.every((r) => r.result !== PIERCED), 'no perfora de frente');
  const bounced = res.filter((r) => r.result === RICOCHET).length;
  assert.ok(bounced > 60 && bounced < 260, 'rebota a veces: ' + bounced);
  assert.ok(res.filter((r) => r.result === RICOCHET).every((r) => r.ricochet && r.ricochet.y > 0.4), 'el rebote sale hacia arriba, por encima del casco');
});

test('Blindaje: de costado y en ángulo recto perfora; muy rasante rebota', () => {
  const side = many(() => armorHit(tank(), { x: 1.55, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, 80));
  assert.ok(side.every((r) => r.plate === 2 && r.angle === 0 && r.result === PIERCED));
  const graze = many(() => armorHit(tank(), { x: 1.55, y: 1, z: 0 }, { x: -0.087, y: 0, z: -0.996 }, 80));
  assert.ok(graze.every((r) => r.result === RICOCHET && r.angle >= 84), 'a 85° siempre rebota');
});

test('Blindaje: la trasera y el frente bajo son puntos débiles; el rumbo del tanque cuenta', () => {
  const rear = armorHit(tank(), { x: 0, y: 1, z: 3.35 }, { x: 0, y: 0, z: -1 }, 50);
  assert.equal(rear.plate, 3);
  assert.equal(rear.result, PIERCED);
  const low = armorHit(tank(), { x: 0, y: 0.6, z: -3.35 }, { x: 0, y: 0, z: 1 }, 50);
  assert.equal(low.plate, 1);
  assert.equal(low.result, PIERCED, 'frente bajo: ' + low.eff + ' mm');
  // El mismo tiro de costado contra un tanque girado 90° pega en el frente.
  const turned = plateAt(tank({ yaw: Math.PI / 2 }), { x: -3.35, y: 0.6, z: 0 }, { x: 1, y: 0, z: 0 });
  assert.equal(turned.plate, 1);
});

test('Blindaje: la torreta tiene su propio blindaje y gira con el cañón', () => {
  assert.equal(plateAt(tank(), { x: 0, y: 1.9, z: 1.8 }, { x: 0, y: 0, z: -1 }).plate, 7, 'trasera de la torreta');
  assert.equal(plateAt(tank(), { x: 0.95, y: 1.9, z: 0.3 }, { x: -1, y: 0, z: 0 }).plate, 6, 'costado de la torreta');
  // Torreta girada 90°: su frente queda del lado izquierdo del casco.
  const t = tank({ ty: Math.PI / 2 });
  const res = many(() => armorHit(t, { x: -1.2, y: 1.9, z: 0 }, { x: 1, y: 0, z: 0 }, 60));
  assert.ok(res.every((r) => r.plate === 5 && r.angle >= 18 && r.angle <= 22), 'frente de la torreta');
  const pierced = res.filter((r) => r.result === PIERCED).length;
  assert.ok(pierced > 80 && pierced < 360, 'frente de torreta: a veces aguanta: ' + pierced);
  assert.ok(res.every((r) => r.result !== RICOCHET));
});

test('Restos: la munición detonada vuela la torreta; las chances dependen de la zona', () => {
  assert.equal(wreckFate(2, true), WRECK_POP);
  const fates = (plate) => many(() => wreckFate(plate), 4000);
  const pops = (plate) => fates(plate).filter((f) => f === WRECK_POP).length / 4000;
  assert.ok(pops(7) > 0.5, 'trasera de torreta: vuela seguido');
  assert.ok(pops(3) < 0.1, 'motor: casi nunca vuela');
  assert.ok(pops(-1) < 0.1, 'granadas: casi nunca vuela');
  assert.ok(fates(2).includes(WRECK_COOK) && fates(2).includes(WRECK_FIRE));
});

test('Cañón contra blindado: de costado perfora, de frente el glacis lo para y el rebote no explota', async () => {
  const { Match } = await import('../src/match.js');
  const { readMessage } = await import('../src/codec.js');
  const { height } = await import('../src/map.js');
  const mock = () => ({
    readyState: 1,
    bufferedAmount: 0,
    events: [],
    send(data) {
      this.events.push(typeof data === 'string' ? JSON.parse(data) : readMessage(new Uint8Array(data), new Map()));
    },
    close() {},
  });
  const m = new Match();
  const a = m.join(mock(), 'A'),
    b = m.join(mock(), 'B');
  for (let i = 0; i < 2; i++) m.tick();
  const mine = m.vehicles.find((v) => v.kind === 1 && v.team === a.p.team),
    foe = m.vehicles.find((v) => v.kind === 1 && v.team === b.p.team);
  const place = (v, x, z, yaw) => Object.assign(v, { x, z, y: height(x, z), yaw, ty: 0, speed: 0 });
  const fire = (aimY) => {
    place(mine, 0, -60, 0);
    const d = Math.hypot(foe.x - mine.x, foe.z - mine.z);
    mine.ty = 0;
    mine.tp = Math.atan2(foe.y + aimY - (mine.y + 2.12), d - 3.5);
    mine.cool = 0;
    a.ws.events.length = 0;
    b.ws.events.length = 0;
    m.cannon(a, mine);
    for (let i = 0; i < 6; i++) m.tick();
    const e = a.ws.events.find((e) => e.kind === 'plate');
    return e && { armor: e };
  };
  // De costado (rumbo 90°): perfora.
  place(foe, 0, -100, Math.PI / 2);
  foe.hp = 1800;
  const side = fire(1.0);
  assert.ok(side.armor, 'el evento trae el resultado del blindaje');
  assert.equal(side.armor.target, foe.id);
  assert.equal(side.armor.plate, 2);
  assert.equal(side.armor.res, 2, 'perfora el costado');
  assert.ok(foe.hp <= 1800 - 300, 'daño de perforación: ' + (1800 - foe.hp));
  // De frente contra el glacis: nunca perfora; daño chico.
  let pierced = 0,
    bounced = 0;
  for (let i = 0; i < 40; i++) {
    place(foe, 0, -100, Math.PI);
    foe.hp = 1800;
    const e = fire(1.25);
    assert.equal(e.armor.plate, 0, 'pega en el glacis');
    if (e.armor.res === 2) pierced++;
    if (e.armor.res === 0) {
      bounced++;
      assert.ok(foe.hp >= 1800 - 15, 'el rebote apenas raspa');
      assert.ok(!b.ws.events.some((x) => x.kind === 'blast'));
    } else assert.ok(foe.hp >= 1800 - 45, 'sin perforar: solo el golpe');
  }
  assert.equal(pierced, 0);
  assert.ok(bounced > 0, 'algún rebote');
  // Destruido: el aviso dice cómo terminan los restos.
  place(foe, 0, -100, Math.PI / 2);
  foe.hp = 10;
  fire(1.0);
  const end = a.ws.events.find((e) => e.kind === 'destroy' && e.vehicle === foe.id);
  assert.ok(end && [0, 1, 2].includes(end.wreck) && Number.isInteger(end.seed));
});
