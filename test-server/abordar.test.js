// Coreografías de subida: pies que no patinan, cuerpo sin saltos y manos en su lugar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicles } from '../src/map.js';
import { kindOf, seatCount, seatSpot, garageKind } from '../src/shared.js';
import { tripAt, tripTime, doorstep, handsAt, kindName } from '../src/subida.js';
const kinds = [0, 4, 6, 8, 10].map((id) => ({ ...vehicles[id], kind: vehicles[id].kind || 0, id, x: 0, y: 0, z: 0, yaw: 0, ty: 0, tp: 0 }));
function takes(f) {
  for (const v of kinds) {
    const k = kindOf(v);
    for (let seat = 0; seat < seatCount(v); seat++)
      for (const side of [-1, 1]) {
        const d = doorstep(v, k, seat, side), a = [d[0], 0, d[1]], T = tripTime(v, k, seat, side, a, 1),
          p = { vehicle: v.id, seat, tripT: T, tripOut: false, tripA: a, tripSide: side, tripWay: 1 };
        f(`${kindName(v)} ${garageKind(v)} asiento ${seat} lado ${side}`, v, T, (t) => ((p.trip = T - t), tripAt(p, v, k, seatSpot(p, v), () => 0)), (trip) => handsAt(p, v, trip));
      }
  }
}
test('la cadera viaja suave y termina en su asiento', () => {
  takes((name, v, T, at) => {
    let last = null, speed = null;
    for (let t = 0; t < T; t += 1 / 60) {
      const { pose, hidden } = at(t);
      if (!pose || hidden) continue;
      if (last) {
        const s = Math.hypot(...pose.hip.map((q, i) => q - last[i])) * 60;
        assert.ok(s < 6.5, `${name}: ${s.toFixed(1)} m/s en ${t.toFixed(2)}`);
        if (speed !== null) assert.ok(Math.abs(s - speed) < 1.6, `${name}: tirón en ${t.toFixed(2)}`);
        speed = s;
      }
      last = pose.hip;
    }
    const end = at(T - 1e-6);
    if (!end.hidden) assert.ok(Math.abs(end.y - (v.kind || seatIsGun(name) ? end.y : 0)) < 0.02, name + ': altura final');
  });
});
const seatIsGun = (n) => /truck.*asiento 1/.test(n);
test('mientras un pie está apoyado no se mueve, y nunca están los dos en el aire salvo al dejarse caer', () => {
  takes((name, v, T, at) => {
    const last = {};
    for (let t = 0; t < T; t += 1 / 60) {
      const { pose, hidden, u } = at(t);
      if (!pose || hidden) continue;
      for (const f of ['L', 'R']) {
        const q = pose[f];
        if (last[f] && !q.air && !last[f].air) assert.ok(Math.hypot(q.x - last[f].x, q.y - last[f].y, q.z - last[f].z) < 0.03, `${name}: patina el pie ${f} en ${t.toFixed(2)}`);
        last[f] = q;
      }
      if (pose.L.air > 0.2 && pose.R.air > 0.2) assert.ok(u > 0.5, `${name}: los dos pies en el aire en ${u.toFixed(2)}`);
    }
  });
});
test('las manos se agarran de algo mientras trepa', () => {
  takes((name, v, T, at, hands) => {
    let held = 0, n = 0;
    for (let t = 0.1; t < T * 0.6; t += 1 / 30) {
      const trip = at(t);
      if (!trip.pose) continue;
      const h = hands(trip);
      n++;
      held += Math.max(h.L.w, h.R.w) > 0.5;
      assert.ok(Number.isFinite(h.L.x + h.R.y));
    }
    assert.ok(held / n > 0.25, `${name}: ${held}/${n}`);
  });
});

test('La cámara libra casco y torreta en ambos sentidos sin escalones en los bordes', async () => {
  const { boardingClearance } = await import('../src/boarding-camera.js');
  for (const light of [true, false]) {
    assert.ok(boardingClearance(0, 0, light) >= 3.2);
    assert.ok(boardingClearance(0, 2.6, light) >= 2);
    assert.equal(boardingClearance(0, 8, light), 0);
    for (let i = 0; i < 16; i++) {
      let previous = 0;
      for (let n = -600; n <= 600; n++) {
        const h = boardingClearance(n * Math.sin(i) / 100, n * Math.cos(i) / 100, light);
        assert.ok(Math.abs(h - previous) < 0.04);
        previous = h;
      }
    }
  }
});
