import { Group } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { MEDIC, GRENADE } from '../src/shared.js';
import { makeSoldier } from '../src/soldier.js';
import { fling, drop, updateRagdolls, ragdollOf } from '../src/ragdoll.js';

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
let holdSeq = 0;
// El médico mantiene apretado REANIMAR.
const hold = (m, c, n, extra) => {
  for (let i = 0; i < n; i++) {
    m.input(c, { seq: ++holdSeq, f: 0, s: 0, yaw: c.p.yaw, pitch: 0, ...extra });
    m.tick();
  }
};
const put = (c, x, z, extra = {}) =>
  Object.assign(c.p, { x, z, y: height(x, z), vehicle: -1, seat: -1, protect: 0, ragdoll: 0, rise: 0, reload: 0, ...extra });
const kinds = (c, kind) => c.ws.events.filter((e) => e?.t === 'event' && e.kind === kind);

function setup() {
  const m = new Match();
  const medic = m.join(mock(), 'Médico', 0, { role: 1 }),
    foe = m.join(mock(), 'Rival'),
    ally = m.join(mock(), 'Aliado'),
    foe2 = m.join(mock(), 'Rival 2');
  run(m, 2);
  put(medic, 10, -60);
  put(foe, 120, 60);
  put(foe2, 130, 60);
  return { m, medic, foe, ally };
}

test('Explosión fuerte: el cuerpo sale despedido, todos reciben el mismo vuelo y no se reanima', () => {
  const { m, medic, foe, ally } = setup();
  put(ally, 12, -60);
  // Granada a un metro: mata y despide.
  m.blast({ owner: foe.p.id, team: foe.p.team, x: 12.8, y: ally.p.y + 0.3, z: -60.4 });
  assert.equal(ally.p.hp, 0);
  assert.equal(ally.p.blown, true);
  const flings = kinds(medic, 'fling');
  assert.equal(flings.length, 1);
  const f = flings[0];
  assert.equal(f.id, ally.p.id);
  assert.ok(f.s >= 0.45 && f.s <= 1.2, 'fuerza ' + f.s);
  assert.ok(Number.isInteger(f.seed));
  // Todos ven la misma explosión con la misma semilla.
  assert.deepEqual(kinds(foe, 'fling')[0], f);
  // El estado avisa que está muerto del todo (sin agrandar el paquete).
  const s = decodeState(encodeState(m.state()), new Map());
  const q = s.players.find((p) => p.id === ally.p.id);
  assert.equal(q.blown, true);
  assert.equal(q.vehicle, -1);
  assert.equal(s.players.find((p) => p.id === medic.p.id).blown, false);
  // No queda caído arrastrándose y el médico al lado no lo puede levantar: reaparece en la base
  // con la espera de siempre, no con la del caído que se desangra.
  assert.equal(ally.p.down, false);
  assert.ok(ally.p.respawn <= MEDIC.minRespawn);
  hold(m, medic, Math.ceil(MEDIC.revive * 30) + 5, { revive: true });
  assert.equal(ally.p.hp, 0);
  assert.equal(kinds(ally, 'revive').length, 0);
  run(m, MEDIC.minRespawn * 30);
  assert.ok(ally.p.hp > 0, 'reapareció');
  assert.equal(ally.p.blown, false);
});

test('Explosión que apenas remata a un herido: cae sin volar y el médico lo reanima', () => {
  const { m, medic, foe, ally } = setup();
  put(ally, 12, -60, { hp: 12 });
  // Granada lejos (cerca del borde del radio): la onda es floja.
  m.blast({ owner: foe.p.id, team: foe.p.team, x: 12 + GRENADE.radius * 0.7, y: ally.p.y + 0.5, z: -60 });
  assert.equal(ally.p.hp, 0);
  assert.notEqual(ally.p.blown, true);
  assert.equal(kinds(medic, 'fling').length, 0);
  assert.equal(ally.p.down, true, 'queda caído');
  hold(m, medic, Math.ceil(MEDIC.revive * 30) + 3, { revive: true });
  assert.equal(ally.p.hp, MEDIC.reviveHp, 'el médico lo levantó');
});

test('Vehículo destruido: los ocupantes salen despedidos', () => {
  const m = new Match();
  const a = m.join(mock(), 'Chofer'),
    b = m.join(mock(), 'Rival');
  run(m, 2);
  const v = m.vehicles.find((v) => v.team === a.p.team && v.kind !== 1);
  Object.assign(v, { x: 0, z: -40, y: height(0, -40) });
  put(a, 0, -40);
  v.seats[0] = a.p.id;
  Object.assign(a.p, { vehicle: v.id, seat: 0 });
  m.hurtVehicle(v, 99999, b.p);
  assert.equal(a.p.hp, 0);
  assert.equal(a.p.blown, true);
  assert.equal(kinds(b, 'fling').filter((e) => e.id === a.p.id).length, 1);
});

// La física del cuerpo, con el modelo real del soldado.
function body(seed, x = 12, z = -60) {
  const root = makeSoldier(0);
  root.position.set(x, height(x, z), z);
  root.rotation.y = 0.4;
  root.animate({ t: 0, dt: 0.016, low: 1 });
  const g = height(x, z);
  fling(root, x + 0.9, g + 0.3, z - 0.4, 0.9, seed);
  return root;
}
function simulate(root, seconds) {
  const b = ragdollOf(root);
  let top = -Infinity,
    far = 0;
  const start = b.p[0].clone();
  for (let t = 0; t < seconds; t += 1 / 60) {
    updateRagdolls(1 / 60);
    top = Math.max(top, b.p[0].y - height(b.p[0].x, b.p[0].z));
    far = Math.max(far, Math.hypot(b.p[0].x - start.x, b.p[0].z - start.z));
  }
  return { b, top, far };
}

test('Ragdoll: vuela, cae, respeta los huesos, se duerme y es igual con la misma semilla', () => {
  const r1 = body(1234);
  const lengths = ragdollOf(r1).links.filter((l) => l.lo === l.hi).map((l) => [l, l.lo]);
  const { b, top, far } = simulate(r1, 8);
  assert.ok(top > 1.2, 'sube: ' + top.toFixed(2));
  assert.ok(far > 2, 'se aleja: ' + far.toFixed(2));
  assert.ok(b.asleep, 'quedó quieto');
  for (const p of b.p) assert.ok(p.y > height(p.x, p.z) - 0.02, 'nada bajo tierra');
  for (const [l, len] of lengths) {
    const d = b.p[l.a].distanceTo(b.p[l.b]);
    assert.ok(Math.abs(d - len) / len < 0.05, 'hueso ' + l.a + '-' + l.b + ' ' + d.toFixed(3) + ' vs ' + len.toFixed(3));
  }
  // Huesos y arma con valores finitos.
  r1.updateMatrixWorld(true);
  for (const bone of r1.userData.bones) assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
  // Misma semilla, mismo vuelo (otra pantalla).
  const r2 = body(1234);
  const b2 = simulate(r2, 8).b;
  for (let i = 0; i < b.p.length; i++) assert.ok(b.p[i].distanceTo(b2.p[i]) < 1e-6);
  // Al reaparecer se suelta y vuelve a la animación.
  drop(r1);
  drop(r2);
  assert.equal(ragdollOf(r1), null);
});

test('Ragdoll: con muchos cuerpos a la vez, los más viejos se asientan y no se traba', () => {
  const roots = [];
  for (let i = 0; i < 12; i++) roots.push(body(100 + i, -20 + i * 3, -60));
  const moving = roots.filter((r) => !ragdollOf(r).asleep).length;
  assert.ok(moving <= 6, 'en movimiento: ' + moving);
  // Se queda con la mejor de seis tandas: en una máquina ocupada con otra cosa, la suma mide a la máquina.
  let ms = Infinity;
  for (let k = 0; k < 6; k++) {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) updateRagdolls(1 / 60);
    ms = Math.min(ms, (performance.now() - t0) / 20);
  }
  assert.ok(ms < 4, 'un cuadro con 6 cuerpos tarda ' + ms.toFixed(2) + ' ms');
  for (const r of roots) drop(r);
});

test('Ragdoll: las piernas no se cruzan ni entran en el torso, las rodillas no se doblan al revés', () => {
  const v = (b, i, j, u) => b.p[i].clone().lerp(b.p[j], u),
    gap = (b, [i, j], [k, l]) => {
      let m = 9;
      for (let u = 0; u <= 1; u += 0.125) for (let w = 0; w <= 1; w += 0.125) m = Math.min(m, v(b, i, j, u).distanceTo(v(b, k, l, w)));
      return m;
    };
  let frames = 0,
    crossed = 0,
    back = 0;
  for (let k = 0; k < 6; k++) {
    const r = body(700 + k, 12 + k * 2, -60),
      b = ragdollOf(r);
    for (let t = 0; t < 4 && !b.asleep; t += 1 / 60) {
      updateRagdolls(1 / 60);
      if (t < 0.4) continue;
      frames++;
      if (gap(b, [9, 11], [10, 12]) < 0.13 || gap(b, [11, 13], [12, 14]) < 0.11 || gap(b, [11, 13], [0, 1]) < 0.17 || gap(b, [12, 14], [0, 1]) < 0.17) crossed++;
      const right = b.p[4].clone().sub(b.p[3]).normalize();
      for (let i = 0; i < 2; i++) {
        const thigh = b.p[11 + i].clone().sub(b.p[9 + i]).normalize(),
          front = right.clone().cross(thigh);
        if (front.lengthSq() > 0.2 && b.p[13 + i].clone().sub(b.p[11 + i]).normalize().dot(front.normalize()) > 0.35) back++;
      }
    }
    assert.ok(b.asleep, 'se queda quieto');
    drop(r);
  }
  assert.ok(crossed < frames * 0.02, 'cruzadas ' + crossed + ' de ' + frames);
  assert.ok(back < frames * 0.02, 'rodillas al revés ' + back + ' de ' + frames);
});
test('Ragdoll: choca contra un vehículo en vez de atravesarlo', () => {
  const x = 20, z = -60, g = height(x, z), r = makeSoldier(0);
  r.position.set(x, g, z);
  r.animate({ t: 0, dt: 0.016, low: 1 });
  const car = { id: 1, x: x + 2.6, y: g, z, yaw: 0, w: 1, h: 1.6, d: 2.2 };
  fling(r, x - 0.8, g + 0.3, z, 0.8, 5);
  const b = ragdollOf(r);
  let inside = 0;
  for (let t = 0; t < 5; t += 1 / 60) {
    updateRagdolls(1 / 60, [car]);
    for (const p of b.p) if (Math.abs(p.x - car.x) < 0.95 && Math.abs(p.z - car.z) < 2.1 && p.y < g + 1.5) inside++;
  }
  assert.equal(inside, 0);
  drop(r);
});
test('Ragdoll: el arma cae con el cuerpo, colgada de la correa', () => {
  for (let seed = 1; seed < 9; seed++) {
    const gun = new Group(),
      root = makeSoldier(0, gun, 0);
    root.position.set(10, height(10, -60), -60);
    root.animate({ t: 1, dt: 1 / 60, speed: 3, pitch: 0, low: 0, crouch: 0, prone: 0, reload: 0, swap: 1, fire: 0, dead: 0, strafe: 0, seated: false, slot: 0 });
    root.updateMatrixWorld(true);
    const body = fling(root, 10.6, root.position.y + 0.2, -59.2, 1.1, seed * 977);
    let far = 0;
    for (let i = 0; i < 60 * 6 && !body.asleep; i++) {
      updateRagdolls(1 / 60);
      far = Math.max(far, gun.position.distanceTo(root.userData.bones[1].position));
    }
    drop(root);
    assert.ok(far < 0.95, `semilla ${seed}: el arma se alejó ${far.toFixed(2)} m`);
  }
});
