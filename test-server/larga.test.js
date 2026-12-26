// Prismáticos ×10: los lleva cualquier soldado, dejan las manos ocupadas y los demás los ven.
import test from 'node:test';
import assert from 'node:assert/strict';
import './sin-pantalla.js';
const { Match } = await import('../src/match.js');
const { encodeState, decodeState } = await import('../src/codec.js');
const { prismaticos, enManos } = await import('../src/prismaticos.js');
const ws = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
test('con los prismáticos en los ojos no se tira ni se corre, y viaja en el estado', () => {
  for (const role of [0, 1, 2, 3]) {
    const m = new Match(),
      c = m.join(ws(), 'Uno', 0, { role }, 0);
    m.join(ws(), 'Dos', 0, {}, 1);
    m.practice = true;
    let seq = 0;
    const paso = (extra) => (m.input(c, { t: 'input', seq: ++seq, yaw: 0, pitch: 0, f: 0, s: 0, ...extra }), m.tick());
    for (let i = 0; i < 5; i++) paso({});
    const balas = c.p.ammo;
    for (let i = 0; i < 12; i++) paso({ larga: true, fire: true, f: 1, sprint: true });
    assert.ok(c.p.larga && !c.p.sprint && !c.p.ads);
    assert.equal(c.p.ammo, balas);
    const s = decodeState(encodeState(m.state()), new Map());
    assert.ok(s.players.find((p) => p.id === c.p.id).larga);
    assert.equal(s.players.find((p) => p.id === c.p.id).role, c.p.role);
    for (let i = 0; i < 12; i++) paso({ fire: true });
    assert.ok(!c.p.larga && c.p.ammo < balas, 'al guardarlos vuelve a tirar');
  }
});
test('el modelo está en los polígonos justos y termina delante de los ojos', () => {
  const g = prismaticos(),
    n = g.children.map((l) => l.children.reduce((s, q) => s + q.geometry.attributes.position.count / 3, 0));
  assert.ok(n[0] < 900 && n[1] < 480, n.join());
  const h = enManos(g, { x: 0, y: 1.615, z: 0 }, { yaw: 0, pitch: 0 }, 1, 5);
  assert.ok(Math.abs(g.position.y - 1.615) < 0.01 && g.position.z < -0.08 && h.L.x < 0 && h.R.x > 0 && h.k === 1);
});
