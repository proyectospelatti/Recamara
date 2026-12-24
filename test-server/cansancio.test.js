// Aguante al correr: cuánto dura, cómo se recupera y qué pasa al quedarse sin aire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RUN, WIND, stepPlayer } from '../src/shared.js';
import { height } from '../src/map.js';
import { encodeState, decodeState } from '../src/codec.js';

const soldier = (extra) => ({ id: 1, team: 0, x: -3, z: -30, y: height(-3, -30), vy: 0, yaw: 0, pitch: 0, hp: 100, vehicle: -1, seat: -1, ground: true, kills: 0, deaths: 0, seq: 0, gun: 0, kit: 0, ...extra });
const run = { f: 1, s: 0, yaw: 0, pitch: 0, sprint: true },
  walk = { f: 1, s: 0, yaw: 0, pitch: 0 },
  still = { f: 0, s: 0, yaw: 0, pitch: 0 };
// Siempre en el mismo lugar: acá importa el aire, no contra qué choca.
const hold = (p, input, seconds, until = () => false) => {
  let t = 0;
  while (t < seconds - 1e-9 && !until(p)) {
    stepPlayer(p, input, DT);
    Object.assign(p, { x: -3, z: -30, y: height(-3, -30), ground: true, vy: 0 });
    t += DT;
  }
  return t;
};

test('Se aguanta a fondo unos doce segundos y después se baja al trote', () => {
  const p = soldier(),
    t = hold(p, run, 30, (q) => q.spent);
  assert.ok(Math.abs(t - WIND.run) < 0.2, 'aguantó ' + t.toFixed(2) + ' s');
  stepPlayer(p, run, DT);
  assert.ok(!p.sprint && p.moving, 'sigue, pero trotando');
  // Con el botón de correr apretado vuelve a correr recién con un cuarto del aire.
  const back = hold(p, run, 30, (q) => q.sprint);
  assert.ok(Math.abs(back - WIND.walk * WIND.back) < 0.3, 'volvió a correr a los ' + back.toFixed(2) + ' s');
  const z = p.z;
  stepPlayer(p, run, DT);
  assert.ok(Math.abs(Math.abs(p.z - z) - RUN * DT) < 1e-6, 'y a fondo');
});

test('Quieto se repone antes que caminando, y el lanzacohetes cansa más', () => {
  const a = soldier({ tired: 1, spent: true }),
    b = soldier({ tired: 1, spent: true });
  const rest = hold(a, still, 30, (q) => !q.tired),
    stroll = hold(b, walk, 30, (q) => !q.tired);
  assert.ok(Math.abs(rest - WIND.rest) < 0.2 && Math.abs(stroll - WIND.walk) < 0.2, rest.toFixed(1) + ' y ' + stroll.toFixed(1));
  const heavy = hold(soldier({ gun: 6 }), run, 30, (q) => q.spent);
  assert.ok(heavy < WIND.run * 0.72, 'con el lanzacohetes ' + heavy.toFixed(1) + ' s');
});

test('Saltar gasta aire y no lo pasa de la raya', () => {
  const p = soldier({ tired: 0.5 });
  stepPlayer(p, { ...still, jump: true }, DT);
  assert.ok(p.vy > 0 && Math.abs(p.tired - 0.5 - WIND.hop) < 0.01, String(p.tired));
  const q = soldier({ tired: 0.99 });
  stepPlayer(q, { ...still, jump: true }, DT);
  assert.equal(q.tired, 1);
});

test('El cansancio viaja por la red sin correr lo que viene después', () => {
  const base = { time: 5, phase: 'playing', winner: -1, reset: 0, scores: [1, 2], vehicles: [], points: [], grenades: [], left: 90 };
  const players = [soldier({ tired: 0.5, spent: true, bag: 1.2 }), soldier({ id: 2, tired: 1, spent: true, trip: 0.8, tripT: 2, tripSide: 1, tripWay: 2, tripA: [1, 0, -2] }), soldier({ id: 3 })];
  const out = decodeState(encodeState({ ...base, players })).players;
  assert.ok(Math.abs(out[0].tired - 0.5) < 0.005 && out[0].spent && Math.abs(out[0].bag - 1.2) < 0.02);
  assert.ok(out[1].tired === 1 && out[1].spent && Math.abs(out[1].trip - 0.8) < 0.02 && out[1].tripWay === 2 && Math.abs(out[1].tripA[2] + 2) < 0.02);
  assert.ok(out[2].tired === 0 && !out[2].spent);
});
