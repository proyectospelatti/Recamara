// Quién habla, cuándo y sin pisarse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVoices, LINES, ORDER, voiceOf, toneOf } from '../src/voces.js';
const P = (o) => ({ id: 1, team: 0, x: 0, y: 0, z: 0, hp: 100, down: false, reload: 0, throwing: 0, kills: 0, vehicle: -1, ammo: 20, reserve: 90, stun: 0, name: 'Sgto. Vega', ...o });
function stage(mode = 2) {
  const heard = [], text = [], v = makeVoices({ play: (voice, kind, pos, tone) => (heard.push({ voice, kind, pos, tone }), 1.2), show: (name, t) => text.push(name + ': ' + t), mode: () => mode, luck: () => 0 });
  const run = (secs, players, more = {}) => { for (let i = 0; i < secs * 30; i++) v.update(1 / 30, { players, vehicles: [], points: [], grenades: [], ...more }, players[0], { x: 0, z: 0 }); };
  return { heard, text, v, run };
}
test('Todas las frases tienen texto y lugar en el orden de las grabaciones', () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(LINES).sort());
  for (const k of ORDER) assert.ok(LINES[k].text.length > 5 && LINES[k].gap > 0);
});
test('El herido pide médico, un compañero avisa, y agradece cuando lo levantan', () => {
  const { heard, text, run } = stage(), me = P(), a = P({ id: 2, x: 6 }), b = P({ id: 3, x: 10 });
  run(1, [me, a, b]);
  run(6, [me, { ...a, down: true, hp: 0 }, b]);
  assert.equal(heard[0].kind, 'herido');
  assert.equal(heard[1].kind, 'caido');
  assert.ok(text[0].includes('médico'));
  run(4, [me, a, b]);
  assert.equal(heard.at(-1).kind, 'gracias');
});
test('Recarga solo si venía tirando, y no se repite enseguida', () => {
  const { heard, v, run } = stage(), me = P(), a = P({ id: 2, x: 6 });
  run(1, [me, a]);
  run(1, [me, { ...a, reload: 2 }]);
  assert.equal(heard.length, 0, 'recargó tranquilo');
  run(1, [me, a]);
  v.event({ kind: 'shot', id: 2, x: 6, y: 1, z: 0, tx: 40, ty: 1, tz: 0 }, { players: [me, a] });
  run(3, [me, { ...a, reload: 2 }]);
  assert.ok(heard.some((h) => h.kind === 'recarga') || heard.some((h) => h.kind === 'contacto'));
  const n = heard.filter((h) => h.kind === 'recarga').length;
  run(1, [me, a]); run(2, [me, { ...a, reload: 2 }]);
  assert.equal(heard.filter((h) => h.kind === 'recarga').length, n);
});
test('Al enemigo se lo oye de cerca, en su idioma y sin texto; de lejos no', () => {
  const near = stage(), me = P(), foe = P({ id: 9, team: 1, x: 20 });
  near.run(1, [me, foe]);
  near.run(3, [me, { ...foe, throwing: 0.5 }]);
  assert.equal(near.heard[0].kind, 'tiro');
  assert.ok(near.heard[0].voice >= 2);
  assert.equal(near.text.length, 0);
  const far = stage();
  far.run(1, [me, { ...foe, x: 45 }]);
  far.run(3, [me, { ...foe, x: 45, throwing: 0.5 }]);
  assert.equal(far.heard.length, 0);
  const mine = stage(1);
  mine.run(1, [me, foe]);
  mine.run(3, [me, { ...foe, throwing: 0.5 }]);
  assert.equal(mine.heard.length, 0, 'con SOLO MI BANDO no se oye al enemigo');
});
test('Nadie se pisa: entre dos frases del mismo bando hay una pausa', () => {
  const { heard, run } = stage(), me = P(), list = [2, 3, 4, 5].map((id) => P({ id, x: id * 2 }));
  run(1, [me, ...list]);
  let n = 0;
  run(0.6, [me, ...list.map((p) => ({ ...p, vehicle: 0 }))]);
  n = heard.length;
  assert.ok(n <= 1, 'hablaron ' + n + ' a la vez');
});
test('La voz y el tono de cada uno no cambian', () => {
  for (let id = 1; id < 40; id++) {
    const v = voiceOf({ id, team: id % 2 }), t = toneOf({ id });
    assert.ok(v >= 0 && v < 4 && (v >> 1) === id % 2 && t > 0.9 && t < 1.1);
  }
});
