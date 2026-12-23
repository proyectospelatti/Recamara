import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { WEAPONS, DT, weaponOf } from '../src/shared.js';
import { RECOIL, makeRecoil, pattern } from '../src/recoil.js';
import { height } from '../src/map.js';

const guns = Object.keys(RECOIL).map(Number);
test('Cada arma dispara a la cadencia que dice', () => {
  const m = new Match();
  m.practice = true;
  const ws = { readyState: 1, bufferedAmount: 0, send() {}, close() {} };
  const a = m.join(ws, 'Uno', 0, { role: 0 }, 0);
  m.join(ws, 'Dos', 0, {}, 1);
  m.phase = 'playing';
  let k = 0;
  for (const g of guns) {
    Object.assign(a.p, { x: 86, z: -100, y: height(86, -100), gun: g, ammo: 200, reserve: 0, reload: 0, rise: 0, kit: 0, hp: 100 });
    a.shot = -DT;
    const secs = 6;
    for (let i = 0; i < secs / DT; i++) {
      m.input(a, { seq: ++k, yaw: 0, pitch: 0.2, f: 0, s: 0, fire: true });
      m.tick();
    }
    const rpm = ((200 - a.p.ammo) / secs) * 60;
    assert.ok(Math.abs(rpm - WEAPONS[g].rpm) < WEAPONS[g].rpm * 0.05 + 12, WEAPONS[g].name + ': ' + rpm + ' en vez de ' + WEAPONS[g].rpm);
  }
});
test('El dibujo del retroceso es propio de cada arma, sube, y vuelve en parte al soltar', () => {
  const seen = new Set();
  for (const g of guns) {
    const ctl = { pitch: 0, yaw: 0 },
      r = makeRecoil(),
      gap = 60 / WEAPONS[g].rpm,
      n = Math.min(10, weaponOf(g, 0).mag);
    let top = 0;
    for (let i = 0; i < n; i++) {
      r.shot(g, 1, { ads: true }, 1, () => 0.5);
      for (let t = 0; t < gap; t += 1 / 60) r.update(ctl, 1 / 60, gap), (top = Math.max(top, ctl.pitch));
    }
    assert.ok(top > 0.02 && top < 0.6, WEAPONS[g].name + ' sube ' + top.toFixed(3));
    for (let i = 0; i < 90; i++) r.update(ctl, 1 / 60, gap);
    assert.ok(ctl.pitch < top * 0.75 && ctl.pitch > -0.001, WEAPONS[g].name + ' vuelve a ' + ctl.pitch.toFixed(3) + ' de ' + top.toFixed(3));
    seen.add(Array.from({ length: 12 }, (_, i) => Object.values(pattern(g, i)).map((v) => v.toFixed(4))).join());
  }
  assert.equal(seen.size, guns.length);
});
test('Si el jugador ya compensó, la mira no se le baja de más', () => {
  const ctl = { pitch: 0, yaw: 0 },
    r = makeRecoil();
  for (let i = 0; i < 12; i++) {
    r.shot(0, 1, { ads: true }, 1, () => 0.5);
    for (let k = 0; k < 6; k++) r.update(ctl, 1 / 60, 0.1), (ctl.pitch -= ctl.pitch * 0.5);
  }
  const at = ctl.pitch;
  for (let i = 0; i < 90; i++) r.update(ctl, 1 / 60, 0.1);
  assert.ok(at - ctl.pitch < 0.012, 'bajó ' + (at - ctl.pitch).toFixed(4));
});
test('con pocos cuadros por segundo la vista no queda torcida por el retroceso', async () => {
  const { makeRecoil } = await import('../src/recoil.js');
  for (const dt of [1 / 60, 1 / 20, 1 / 10, 0.115]) {
    const r = makeRecoil(), ctl = { pitch: 0, yaw: 0 };
    let worst = 0;
    for (let i = 0; i < 80; i++) {
      if (i < 40) r.shot(7, 1, {});
      r.update(ctl, dt);
      worst = Math.max(worst, Math.abs(r.roll));
    }
    assert.ok(worst < 0.12, `dt ${dt}: ${worst}`);
    assert.ok(Math.abs(r.roll) < 1e-3);
  }
});
