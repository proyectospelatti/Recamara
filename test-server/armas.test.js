// Armas nuevas y accesorios: qué se puede montar, qué cambia y que viaje bien por la red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { WEAPONS, KIT, ROLES, SECONDARIES, cleanKit, gunKit, weaponOf, familyOf, isShort, SHOTGUN, REVOLVER, RP60, LMG, SNIPER } from '../src/shared.js';
import { hasReload, reloadPose, magName } from '../src/gunplay.js';
import { rifle } from '../src/rifle.js';
import { launch, preview } from '../src/throw.js';
import { eyeHeight } from '../src/shared.js';
import { fitKit } from '../src/kit.js';
import { equip } from '../src/variants.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { this.events.push(typeof d === 'string' ? JSON.parse(d) : readMessage(new Uint8Array(d), new Map())); }, close() {} });
const run = (m, n) => { for (let i = 0; i < n; i++) m.tick(); };
const ALL = [...new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])];

test('cada arma elegible tiene datos, familia y recarga completa', () => {
  for (const g of ALL) {
    const w = WEAPONS[g];
    assert.ok(w.damage > 0 && w.mag > 0 && w.reserve <= 255 && w.reload < 2.55 * 3, w.name);
    assert.ok(hasReload(g), w.name + ' sin recarga');
    for (const dry of [false, true])
      for (let u = 0; u <= 1; u += 0.02) {
        const p = reloadPose(g, Math.min(u, 0.999), dry);
        for (const v of [...p.gun, p.magPos.x, p.magPos.y, p.magPos.z, p.hand.x, p.back, p.grab]) assert.ok(Number.isFinite(v), w.name);
      }
    assert.ok(familyOf(g) < 9);
  }
});
test('los accesorios que no van juntos no se montan juntos', () => {
  assert.equal(cleanKit(KIT.SUPP | KIT.COMP), KIT.SUPP);
  assert.equal(cleanKit(KIT.GRIP | KIT.BIPOD), KIT.GRIP);
  assert.equal(gunKit(REVOLVER, 511), 0, 'el revólver no lleva silenciador ni cargador');
  assert.equal(gunKit(REVOLVER, KIT.COMP), KIT.COMP);
  for (const g of [LMG, RP60, SNIPER]) assert.equal(gunKit(g, KIT.BIPOD) & KIT.BIPOD, 0, 'ya trae bípode');
  assert.equal(gunKit(15, KIT.LASER | KIT.GRIP | 4), 0);
});
test('el kit completo llega igual a los demás jugadores', () => {
  const m = new Match(), a = m.join(mock(), 'A', 0, { role: 0, primary: 10, secondary: 16 }, 0);
  for (const kit of [KIT.COMP | KIT.EXT | KIT.GRIP | 16 | KIT.LASER, KIT.SUPP | KIT.BIPOD | KIT.EXT | 24, 0]) {
    a.p.kit = kit;
    const s = decodeState(encodeState(m.state ? m.state() : m.snapshot()));
    assert.equal(s.players[0].kit, kit);
    assert.equal(s.players[0].gun, 10);
  }
});
test('cargador ampliado: más balas y vuelve a la reserva lo que sobra', () => {
  const m = new Match(), a = m.join(mock(), 'A', KIT.EXT, { role: 0, primary: 10 }, 0);
  assert.equal(a.p.ammo, 40);
  assert.ok(weaponOf(10, KIT.EXT).reload > WEAPONS[10].reload);
  a.nextKit = 0;
  const all = a.p.ammo + a.p.reserve;
  m.mount(a);
  assert.equal(a.p.ammo, 30);
  assert.equal(a.p.ammo + a.p.reserve, all);
});
test('escopeta: de cerca un solo aviso con todas las postas; de lejos casi nada', () => {
  for (const [far, min, max] of [[5, 85, 135], [60, 0, 30]]) {
    const m = new Match(), wa = mock(), a = m.join(wa, 'A', 0, { role: 0, primary: SHOTGUN }, 0), b = m.join(mock(), 'B', 0, { role: 0 }, 1);
    m.phase = 'playing';
    let total = 0;
    const x = 86, z = 0;
    Object.assign(a.p, { x, z, y: height(x, z), protect: 0, ground: true, yaw: 0, pitch: 0 });
    Object.assign(b.p, { x, z: z - far, y: height(x, z), protect: 0, hp: 255, ground: true });
    a.p.ads = true;
    a.p.pitch = -0.02 - 0.25 / far;
    wa.events.length = 0;
    a.shot = 0;
    m.fire(a);
    assert.equal(a.p.ammo, 7, 'un cartucho por tiro');
    for (let i = 0; i < 20; i++) { Object.assign(b.p, { x, z: z - far, y: height(x, z), vy: 0 }); m.tick(); }
    const hits = wa.events.filter((e) => e.kind === 'hit');
    assert.ok(hits.length <= 1, 'un solo aviso');
    total = hits[0]?.damage ?? 0;
    assert.ok(total >= min && total <= max * 1.9, far + ' m: ' + total);
    assert.equal(wa.events.filter((e) => e.kind === 'shot' && !e.pellet).length, 1);
  }
});
test('los modelos se arman con su cargador y muestran el ampliado', () => {
  const g = rifle(false);
  for (const slot of ALL.filter((s) => s >= 10)) {
    fitKit(g, gunKit(slot, KIT.EXT));
    equip(g, slot);
    const v = g.getObjectByName('variant' + slot);
    assert.ok(v.visible && v.getObjectByName(magName(slot)) && v.getObjectByName('action'), WEAPONS[slot].name);
    if (slot !== REVOLVER) assert.equal(v.getObjectByName('ext').visible, true);
    fitKit(g, 0);
    equip(g, slot);
    if (slot !== REVOLVER) assert.equal(v.getObjectByName('ext').visible, false);
    assert.equal(isShort(slot), slot >= 15);
  }
});
test('el tiempo de recarga viaja completo, aun en las armas lentas', () => {
  const m = new Match(), a = m.join(mock(), 'A', KIT.EXT, { role: 2 }, 0);
  for (const g of ALL) {
    const total = weaponOf(g, gunKit(g, KIT.EXT)).reload;
    a.p.gun = g;
    let last = 9;
    for (let left = total; left > 0; left -= 1 / 15) {
      a.p.reload = left;
      const got = decodeState(encodeState(m.state())).players[0].reload;
      assert.ok(Math.abs(got - left) < 0.026, WEAPONS[g].name + ': ' + left + ' llegó como ' + got);
      assert.ok(got < last);
      last = got;
    }
  }
});
test('granada: cae donde muestra la trayectoria, la corta queda cerca y si muere se le cae', () => {
  const land = (soft, die) => {
    const m = new Match(), a = m.join(mock(), 'A', 0, { role: 0 }, 0);
    m.phase = 'playing';
    Object.assign(a.p, { x: 86, z: 0, y: height(86, 0), protect: 0, yaw: 0, pitch: 0.12, ground: true });
    const path = preview(launch({ x: a.p.x, y: a.p.y + eyeHeight(a.p), z: a.p.z }, 0, 0.12, soft, a.p), []);
    m.toss(a, soft);
    if (die) (a.p.hp = 0), (a.p.respawn = 5);
    let g;
    for (let i = 0; i < 88; i++) { m.tick(); g = m.grenades[0] ?? g; }
    return [path.end, g];
  };
  const [end, far] = land(false);
  assert.ok(Math.hypot(end[0] - far.x, end[2] - far.z) < 0.6, 'coincide con lo dibujado: ' + Math.hypot(end[0] - far.x, end[2] - far.z));
  assert.ok(-far.z > 14, 'larga: ' + -far.z);
  const [, near] = land(true);
  assert.ok(-near.z > 3 && -near.z < 12, 'corta: ' + -near.z);
  const [, dropped] = land(false, true);
  assert.ok(Math.hypot(dropped.x - 86, dropped.z) < 2.5, 'se le cae a los pies');
});
test('los diseños nuevos de accesorios viajan enteros y cada uno arma su modelo', () => {
  const { LIGHT, LASER, GREEN, SV, GV, OV, SUPP, GRIP, SCOPE } = KIT;
  assert.equal(cleanKit(LASER | GREEN | LIGHT), LASER | LIGHT, 'el combinado no lleva variante');
  assert.equal(cleanKit(SV * 2 | GV * 3 | OV), 0, 'un diseño sin su pieza no existe');
  assert.equal(cleanKit(16 | OV * 3), 16);
  assert.equal(cleanKit(12 | OV), 12);
  const m = new Match(), a = m.join(mock(), 'A', 0, { role: 0 }, 0);
  for (const kit of [SUPP | SV * 3 | GRIP | GV * 3 | 16 | OV * 2 | LASER | LIGHT, SUPP | SV | LASER | GREEN | SCOPE | OV, GRIP | GV * 2 | LIGHT]) {
    assert.equal(cleanKit(kit), kit);
    a.p.kit = kit;
    assert.equal(decodeState(encodeState(m.state ? m.state() : m.snapshot())).players[0].kit, kit);
  }
});

test('precargar el RPG al aparecer conserva solo los accesorios elegidos', () => {
  const kit = KIT.SUPP | KIT.GRIP;
  const m = new Match(), c = m.join(mock(), 'A', kit, { role: 0 }, 0);
  const g = rifle(false);
  for (const selection of [kit, KIT.SUPP]) {
    m.setKit(c, selection);
    m.spawn(c);
    assert.equal(c.p.kit, selection);
    fitKit(g, c.p.kit);
    equip(g, c.p.gun);
    equip(g, 6);
    assert.equal(g.getObjectByName('kit-supp').visible, false);
    equip(g, c.p.gun);
    for (const [name, bit] of [['supp', KIT.SUPP], ['grip', KIT.GRIP]])
      assert.equal(g.getObjectByName('kit-' + name).visible, !!(selection & bit), name);
  }
});
