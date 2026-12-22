import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height, panes } from '../src/map.js';
import { launch, preview } from '../src/throw.js';
import { obstacleDistance } from '../src/collision.js';
import { KO, DT, GRENADE } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
function scene(luck = 0) {
  const m = new Match();
  m.practice = true;
  m.luck = () => luck;
  const a = m.join(mock(), 'Uno', 0, {}, 0),
    b = m.join(mock(), 'Dos', 0, {}, 1);
  m.phase = 'playing';
  Object.assign(a.p, { x: 86, z: -100, y: height(86, -100), protect: 0, vehicle: -1, seat: -1 });
  Object.assign(b.p, { x: 86, z: -112, y: height(86, -112), protect: 0, vehicle: -1, seat: -1 });
  const step = (c, s, input = {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) {
      m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: 0, pitch: 0, f: 0, s: 0, ...input });
      m.tick();
    }
  };
  return { m, a, b, step };
}
test('Un tiro en la cabeza que mataba puede dejarlo noqueado: con poca vida, tirado y sin poder actuar', () => {
  const { m, a, b, step } = scene();
  b.p.hp = 40;
  const before = b.p.hp;
  b.p.hp = 0;
  assert.ok(m.knock(b, 63, before, a.p));
  assert.ok(b.p.hp >= 1 && b.p.hp <= KO.life[1], 'vida ' + b.p.hp);
  assert.ok(b.p.ko >= KO.min && b.p.ko <= KO.max);
  const at = { x: b.p.x, z: b.p.z },
    ammo = b.p.ammo;
  step(b, KO.min - 0.3, { f: 1, fire: true, sprint: true });
  assert.ok(b.p.prone && b.p.ko > 0);
  assert.ok(Math.hypot(b.p.x - at.x, b.p.z - at.z) < 0.05, 'no se mueve');
  assert.equal(b.p.ammo, ammo, 'no dispara');
  const s = decodeState(encodeState(m.state()));
  assert.ok(Math.abs(s.players.find((p) => p.id === b.p.id).ko - b.p.ko) < 0.03, 'viaja por la red');
  step(b, 0.8, { prone: true });
  assert.ok(!b.p.ko && b.p.stun > 0 && b.p.prone, 'despierta mareado y en el piso');
  step(b, 1.5, { f: 1, prone: true });
  assert.ok(Math.hypot(b.p.x - at.x, b.p.z - at.z) > 0.3, 'se puede arrastrar a cubierto');
});
test('No se repite enseguida, no agrega vida, y con mala suerte el tiro mata', () => {
  const { m, a, b, step } = scene();
  b.p.hp = 0;
  assert.ok(m.knock(b, 63, 5, a.p));
  assert.ok(b.p.hp < 5);
  step(b, KO.max + 0.2);
  b.p.hp = 0;
  assert.ok(!m.knock(b, 63, 20, a.p), 'dos seguidas no');
  const bad = scene(0.99);
  bad.b.p.hp = 0;
  assert.ok(!bad.m.knock(bad.b, 63, 40, bad.a.p));
  // Aunque el tiro solo no alcanzara a matar, en la cabeza mata igual.
  const hurt = scene(0.99);
  hurt.b.p.hp = 60;
  assert.ok(!hurt.m.knock(hurt.b, 40, 100, hurt.a.p));
  assert.equal(hurt.b.p.hp, 0);
  // Noqueado en el piso se lo puede rematar.
  const down = scene();
  down.b.p.hp = 30;
  assert.ok(down.m.knock(down.b, 40, 70, down.a.p));
  assert.ok(!down.m.knock(down.b, 40, 10, down.a.p) && down.b.p.hp === 0);
});
test('La granada rompe el vidrio de la ventana, sigue adentro y cae donde se dibuja', () => {
  const { m, a } = scene();
  const g = panes.find((q) => q.along && q.y - height(q.x, q.z + 3) < 1.6 && [3, -3].some((k) => obstacleDistance(q.x, q.y + 0.5, q.z + k, 0, 0, -Math.sign(k), 5.5) >= 5)),
    side = [3, -3].find((k) => obstacleDistance(g.x, g.y + 0.5, g.z + k, 0, 0, -Math.sign(k), 5.5) >= 5);
  const shot = { x: g.x, y: g.y + g.h * 0.5, z: g.z + side, vx: 0, vy: 1.4, vz: -Math.sign(side) * 14 };
  const path = [];
  preview(shot, path);
  assert.ok(!g.broken, 'dibujar la curva no rompe nada');
  m.grenades.push({ id: 7, owner: a.p.id, team: 0, ...shot, fuse: GRENADE.fuse });
  let last;
  for (let i = 0; i < 40; i++) m.tick(), (last = m.grenades[0] ?? last);
  assert.ok(g.broken, 'vidrio roto');
  assert.ok(a.ws.events.some((e) => e.kind === 'glass' && e.i === g.i));
  assert.ok(Math.sign(last.z - g.z) === -Math.sign(side), 'pasó para el otro lado');
});
