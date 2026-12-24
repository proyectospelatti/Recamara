// Subir y bajar de los vehículos: en campo abierto, pegado a paredes, encerrado entre otros vehículos,
// en pendiente, en movimiento, y todo lo que puede cortar la maniobra a la mitad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { height, solids, bounds, garage, field } from './subir-lugares.js';
import { chassisOf, kindOf, seatCount, seatSpot, clearVehicle, stepPlayer, gunSeat, DT, isQuad } from '../src/shared.js';
import { obstacleDistance, lastHit } from '../src/collision.js';
import { toLocal, toWorld, tripping, kindName } from '../src/subida.js';
import { encodeState, decodeState } from '../src/codec.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
const rnd = ((s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32))(77);
// Una partida con un soldado por asiento y los vehículos guardados lejos.
function stage(n = 4) {
  const m = new Match(),
    men = Array.from({ length: n }, (_, i) => m.join(mock(), 'S' + i, 0, {}, 0));
  m.tick();
  // Un rival mirando desde su base: sin nadie enfrente la partida no arranca.
  const rival = m.join(mock(), 'Rival', 0, {}, 1);
  for (const c of men) (c.p.team = 0), (c.p.protect = 0);
  rival.p.team = 1;
  m.tick();
  assert.equal(m.phase, 'playing');
  m.vehicles.forEach((v, i) => ((v.team = 0), away(v, i)));
  return { m, men };
}
const away = (v, i) => Object.assign(v, { x: bounds.x - 8 - i * 9, z: bounds.z - 8, speed: 0, seats: Array(seatCount(v)).fill(null) });
const put = (v, x, z, yaw = 0) => Object.assign(v, { x, z, yaw, y: height(x, z), speed: 0, hp: kindOf(v).hp });
const stand = (c, x, z) => Object.assign(c.p, { x, z, y: height(x, z), vehicle: -1, seat: -1, trip: 0, tripOut: false, hp: 100, ko: 0, ragdoll: 0, vy: 0, vx: 0, vz: 0, pose: 0, prone: false, crouch: false });
const press = (m, c, more = {}) => ((c.use = 0), m.input(c, { seq: c.serial + 1, yaw: c.p.yaw, pitch: 0, use: true, ...more }), m.tick());
// ¿El soldado parado ahí choca con algo? (lo empuja la física)
function stuck(m, p) {
  const o = { ...p, vehicle: -1, seat: -1, trip: 0, tripOut: false, vy: 0, vx: 0, vz: 0 };
  stepPlayer(o, { f: 0, s: 0, yaw: 0, pitch: 0 }, DT, m.vehicles);
  return Math.hypot(o.x - p.x, o.z - p.z);
}
const scrapes = {}; // maniobras que rozaron algo
// Corre la maniobra hasta el final y controla cada paso.
function ride(m, c, v, label) {
  const p = c.p,
    k = kindOf(v);
  let last = null,
    n = 0;
  while (p.trip > 0) {
    assert.ok(Number.isFinite(p.x + p.y + p.z), label + ': posición válida');
    if (last) {
      const jump = Math.hypot(p.x - last.x, p.z - last.z);
      assert.ok(jump < 0.36, `${label}: salto de ${jump.toFixed(2)} m`);
      assert.ok(Math.abs(p.y - last.y) < 0.4, `${label}: salto en altura ${(p.y - last.y).toFixed(2)}`);
      // Trepando pasa por arriba de lo bajo (un cajón); caminando no.
      // Adentro de la planta del vehículo ya no cuenta: el tanque aplasta bolsas y arbustos.
      const [lx, lz] = toLocal(v, last.x, last.z);
      if (jump > 1e-3 && (Math.abs(lx) > k.w || Math.abs(lz) > k.d)) {
        const d = obstacleDistance(last.x, p.tripWay % 4 ? Math.min(last.y, Math.max(v.y, height(last.x, last.z))) + 1 : last.y + 1.3, last.z, (p.x - last.x) / jump, 0, (p.z - last.z) / jump, jump, 0, true);
        const [hx, hz] = toLocal(v, last.x + ((p.x - last.x) / jump) * d, last.z + ((p.z - last.z) / jump) * d),
          under = Math.abs(hx) < k.w + 0.12 && Math.abs(hz) < k.d + 0.12;
        if (!under && d < jump - 1e-6) (scrapes[label] ||= `${label}: atraviesa una pared (vía ${p.tripWay} lado ${p.tripSide} desde ${p.tripA?.map((q) => q.toFixed(2))} en ${toLocal(v, p.x, p.z).map((q) => q.toFixed(2))} falta ${p.trip.toFixed(2)} d ${d.toFixed(2)} con ${lastHit.shape?.kind})`);
      }
    }
    last = { x: p.x, y: p.y, z: p.z };
    m.tick();
    assert.ok(++n < 160, label + ': no termina nunca');
  }
  return n;
}
function seated(m, c, v, label) {
  const p = c.p,
    [x, y, z] = seatSpot(p, v),
    [wx, wz] = toWorld(v, x, z);
  assert.equal(p.vehicle, v.id, label + ': quedó arriba');
  assert.equal(v.seats[p.seat], p.id);
  if (p.seat !== gunSeat(v)) assert.ok(Math.hypot(p.x - wx, p.z - wz) < 0.05, label + ': quedó en su asiento');
}
function outside(m, c, v, label) {
  const p = c.p,
    k = kindOf(v),
    [lx, lz] = toLocal(v, p.x, p.z);
  assert.equal(p.vehicle, -1, label + ': se bajó');
  assert.ok(!v.seats.includes(p.id), label + ': liberó el asiento');
  if (!isQuad(v)) assert.ok(Math.abs(lx) > k.w || Math.abs(lz) > k.d, label + ': quedó adentro del vehículo');
  assert.ok(stuck(m, p) < 0.06, label + ': quedó metido en algo');
  assert.ok(Math.abs(p.y - height(p.x, p.z)) < 1.7);
}
const KINDS = [0, 4, 6, 8, 10]; // 4×4, tanque, blindado, cuatriciclo, camioneta

test('Desde cualquier lado y en todos los asientos se sube y se baja, sin saltos', () => {
  const { m, men } = stage(4),
    [gx, gz] = garage;
  for (const id of KINDS) {
    const v = m.vehicles[id],
      k = kindOf(v);
    for (let a = 0; a < 16; a++) {
      put(v, gx, gz, 0.7);
      v.seats.fill(null);
      men.forEach((c, i) => stand(c, gx + 30 + i * 2, gz));
      const crew = men.slice(0, seatCount(v));
      crew.forEach((c, i) => {
        const t = ((a + i * 3) / 16) * Math.PI * 2,
          dx = Math.sin(t),
          dz = Math.cos(t),
          r = Math.min((k.w + 0.5) / (Math.abs(dx) + 1e-6), (k.d + 0.5) / (Math.abs(dz) + 1e-6)),
          far = Math.min(r + 0.2, k.use - 0.05),
          [x, z] = toWorld(v, dx * far, dz * far);
        stand(c, x, z);
        const label = `${kindName(v)} lado ${a} asiento ${i}`;
        press(m, c);
        assert.equal(c.p.vehicle, v.id, label);
        assert.ok(tripping(c.p), label + ': no es instantáneo');
        ride(m, c, v, label);
        seated(m, c, v, label);
      });
      for (const c of crew) {
        const label = `${kindName(v)} bajar asiento ${c.p.seat}`;
        press(m, c);
        assert.equal(c.p.vehicle, v.id, label + ': sigue arriba mientras baja');
        ride(m, c, v, label);
        outside(m, c, v, label);
        stand(c, gx + 40, gz + c.p.id);
      }
      away(v, id);
    }
  }
});

test('Pegado a una pared, de costado, de frente y en un pasillo: sube y baja sin atravesarla', () => {
  const { m, men } = stage(2),
    [c, mate] = men,
    walls = solids.filter((b) => b.h > 1.6 && (b.y ?? 0) <= height(b.x, b.z) + 0.3 && Math.max(b.w, b.d) > 4 && Math.abs(b.x) < bounds.x - 15 && Math.abs(b.z) < bounds.z - 15);
  assert.ok(walls.length > 20);
  let ups = 0,
    downs = 0,
    kept = 0;
  for (const id of KINDS) {
    const v = m.vehicles[id],
      k = kindOf(v);
    for (let n = 0; n < walls.length; n += 1 + ((id * 3) % 4)) {
      const b = walls[n];
      for (const side of [-1, 1])
        for (const [turn, gap] of [[0, 0.12], [0, 0.5], [Math.PI, 0.3], [Math.PI / 2, 0.15], [-Math.PI / 2, 0.15], [0.5, 0.6]]) {
          const alongZ = b.d > b.w,
            s = Math.abs(Math.sin(turn)),
            co = Math.abs(Math.cos(turn)),
            reach = (k.w * co + k.d * s) + gap,
            x = alongZ ? b.x + side * (b.w / 2 + reach) : b.x,
            z = alongZ ? b.z : b.z + side * (b.d / 2 + reach),
            yaw = (alongZ ? 0 : Math.PI / 2) + turn;
          m.left = 900;
          put(v, x, z, yaw);
          if (!clearVehicle(v, x, z, yaw, m.vehicles)) continue;
          v.seats.fill(null);
          // Se prueba desde donde de verdad se puede estar parado.
          const t = rnd() * 6.28;
          let at = null;
          for (let q = 0; q < 12 && !at; q++) {
            const dx = Math.sin(t + q * 0.52),
              dz = Math.cos(t + q * 0.52),
              r = Math.min(Math.min((k.w + 0.45) / (Math.abs(dx) + 1e-6), (k.d + 0.45) / (Math.abs(dz) + 1e-6)) + 0.1, k.use - 0.05),
              [px, pz] = toWorld(v, dx * r, dz * r);
            stand(c, px, pz);
            if (stuck(m, c.p) < 0.02) at = [px, pz];
          }
          if (!at) continue;
          const label = `${kindName(v)} contra ${b.kind} ${n} gap ${gap} giro ${turn.toFixed(1)}`;
          press(m, c);
          if (c.p.vehicle !== v.id) { stand(c, garage[0], garage[1]); m.vehicles.forEach((w) => w.seats.fill(null)); continue; } // del otro lado de la pared no se llega
          ride(m, c, v, label);
          seated(m, c, v, label);
          ups++;
          for (let i = 0; i < 12; i++) m.tick();
          press(m, c);
          ride(m, c, v, label + ' bajar');
          if (c.p.vehicle < 0) outside(m, c, v, label + ' bajar'), downs++;
          else seated(m, c, v, label), kept++;
          stand(c, garage[0], garage[1]);
        }
    }
    away(v, id);
  }
  const hit = Object.values(scrapes);
  if (process.env.VER) console.log({ ups, downs, kept, roces: hit.length }, hit.slice(0, 40));
  assert.ok(hit.length < ups * 0.01, `atraviesa algo en ${hit.length} de ${ups}: ${hit[0]}`);
  assert.ok(ups > 300, 'casos: ' + ups);
  assert.ok(kept < ups * 0.03, `encerrados sin salida: ${kept} de ${ups}`);
});

test('Arrepentirse mientras sube: en cualquier vehículo y momento queda parado afuera, sin saltos y con el lugar libre', () => {
  const { m, men } = stage(1),
    [c] = men,
    spot = { x: field[0], z: field[1] };
  let tried = 0;
  for (const id of [0, 4, 6, 8, 10])
    for (const part of [0.1, 0.3, 0.55, 0.8, 0.95])
      for (const a of [0.4, 2.1, 4]) {
        const v = m.vehicles[id],
          label = `${kindName(v)} al ${part * 100} % desde ${a}`;
        m.vehicles.forEach((o, i) => o !== v && away(o, i));
        put(v, spot.x, spot.z, 0.7), (v.seats = Array(seatCount(v)).fill(null)), (v.team = 0);
        const r = Math.min(kindOf(v).use - 0.2, kindOf(v).d + 0.6);
        stand(c, v.x + Math.sin(a) * r, v.z + Math.cos(a) * r);
        press(m, c);
        if (!(c.p.trip > 0)) continue;
        tried++;
        const seat = c.p.seat,
          T = c.p.tripT;
        while (c.p.trip > T * (1 - part)) m.input(c, { seq: c.serial + 1, yaw: 0, pitch: 0 }), m.tick();
        const at = { x: c.p.x, z: c.p.z };
        press(m, c);
        assert.ok(Math.hypot(c.p.x - at.x, c.p.z - at.z) < 0.45, label + ': no salta');
        let n = 0,
          last = { x: c.p.x, z: c.p.z };
        while (c.p.vehicle >= 0 && n++ < 200) {
          m.input(c, { seq: c.serial + 1, yaw: 0, pitch: 0 }), m.tick();
          assert.ok(Math.hypot(c.p.x - last.x, c.p.z - last.z) < 0.5, label + ': recorrido parejo');
          last = { x: c.p.x, z: c.p.z };
        }
        assert.equal(c.p.vehicle, -1, label + ': queda afuera');
        assert.equal(v.seats[seat], null, label + ': deja el lugar');
        assert.ok(n < 30 * T * part + 12, label + ': no tarda más que lo que ya había subido');
        assert.ok(stuck(m, c.p) < 0.05 && c.p.trip === 0 && !c.p.tripOut, label + ': parado y libre');
        // Y puede volver a subir enseguida.
        press(m, c);
        assert.ok(c.p.trip > 0 && !c.p.tripOut, label + ': vuelve a subir');
      }
  assert.ok(tried > 50);
});
test('Encerrado entre otros vehículos: sale por donde haya lugar, y si no hay, sigue sentado', () => {
  const { m, men } = stage(1),
    [c] = men,
    [gx, gz] = garage,
    v = m.vehicles[0],
    k = kindOf(v);
  for (const gap of [0.2, 0.6, 1.1, 1.6])
    for (const shut of [[-1], [1], [-1, 1], ['ends']]) {
      put(v, gx, gz, 0);
      [4, 5].forEach((id, i) => {
        const w = m.vehicles[id],
          s = [-1, 1][i];
        if (shut.includes('ends')) put(w, gx, gz + s * (k.d + kindOf(w).d + gap));
        else if (shut.includes(s)) put(w, gx + s * (k.w + kindOf(w).w + gap), gz);
        else away(w, id);
      });
      v.seats.fill(null);
      const spot = shut.length === 2 ? [0, k.d + 0.5] : shut[0] === 'ends' ? [-(k.w + 0.5), 0] : [-shut[0] * (k.w + 0.5), 0.3],
        [x, z] = toWorld(v, ...spot),
        label = `entre tanques ${shut} a ${gap}`;
      stand(c, x, z);
      press(m, c);
      assert.equal(c.p.vehicle, 0, label);
      ride(m, c, v, label);
      seated(m, c, v, label);
      for (let i = 0; i < 12; i++) m.tick();
      press(m, c);
      ride(m, c, v, label + ' bajar');
      outside(m, c, v, label + ' bajar');
    }
});

test('Vehículo en marcha: el que sube viaja con él, y al bajar en movimiento queda bien parado o rueda', () => {
  const { m, men } = stage(2),
    [driver, c] = men,
    v = m.vehicles[0],
    [gx, gz] = garage;
  for (const speed of [0, 3, 5, 9, 16])
    for (const out of [false, true]) {
      put(v, gx - 0, gz, 0.4);
      v.seats.fill(null);
      const [x, z] = toWorld(v, 1.9, 0.4);
      for (const [q, dx] of [[driver, 0], [c, 0.5]]) {
        stand(q, x + dx, z);
        press(m, q);
        if (q === driver || out) while (q.p.trip > 0) m.tick();
      }
      const label = `${out ? 'baja' : 'sube'} a ${speed} m/s`;
      if (out) press(m, c);
      v.speed = speed;
      let n = 0;
      while (c.p.trip > 0 && n++ < 150) {
        m.input(driver, { seq: driver.serial + 1, yaw: 0, pitch: 0, f: speed > 3 ? 1 : 0 });
        m.tick();
        const [lx, lz] = toLocal(v, c.p.x, c.p.z);
        if (c.p.vehicle >= 0) assert.ok(Math.hypot(lx, lz) < 6, label + ': va con el vehículo');
      }
      assert.ok(n < 150);
      // Si arranca fuerte antes de que llegue a la puerta, se queda a pie.
      if (!out && speed > 3.5) assert.ok(c.p.vehicle === -1 && c.p.hp > 0 && !c.p.trip, label);
      else if (!out) seated(m, c, v, label);
      else if (c.p.vehicle < 0) assert.ok(stuck(m, c.p) < 0.4 || c.p.ragdoll > 0, label);
      for (const q of [driver, c]) q.p.vehicle >= 0 && m.unseat(q.p);
    }
});

test('Bajarse en marcha: despacio camina, más rápido salta y cae con envión, a fondo rueda', () => {
  const [gx, gz] = field;
  for (const id of [0, 8, 10])
    for (const speed of [1, 4, 9, 18]) {
      const { m, men } = stage(1),
        [c] = men,
        v = m.vehicles[id],
        label = `${kindName(v)} a ${speed} m/s`;
      put(v, gx, gz, 0);
      stand(c, gx - 1.9, gz);
      press(m, c);
      while (c.p.trip > 0) m.tick();
      for (let i = 0; i < 12; i++) m.tick();
      put(v, gx, gz, 0);
      v.speed = speed;
      press(m, c);
      assert.equal(c.p.tripWay === 5, speed >= 2.2, label + ': salta');
      let n = 0,
        rolled = false,
        last = null;
      while (c.p.trip > 0) {
        last = { x: c.p.x, z: c.p.z };
        v.speed = speed; // sin nadie frenando
        m.tick();
        assert.ok(Math.hypot(c.p.x - last.x, c.p.z - last.z) < 0.35 + speed * DT * 1.6, label + ': sin saltos');
        n++;
      }
      if (speed >= 2.2) assert.ok(n <= 14, label + ': rápido');
      assert.equal(c.p.vehicle, -1, label);
      rolled = c.p.ragdoll > 0;
      assert.equal(rolled, speed >= 6, label + ': rueda');
      if (speed > 1) assert.ok(-c.p.vz > speed * 0.5, `${label}: conserva el envión (${c.p.vz})`);
      const z0 = c.p.z;
      for (let i = 0; i < 90; i++) m.tick();
      if (speed > 1) assert.ok(z0 - c.p.z > speed * 0.05, label + ': sigue unos pasos');
      assert.ok(stuck(m, c.p) < 0.06 && c.p.hp === 100, label);
    }
});

test('Si algo corta la maniobra (muere, lo noquean, explota, se va) no queda nadie a medias', () => {
  const [gx, gz] = field;
  for (const out of [false, true])
    for (const cut of ['muere', 'explota', 'se va', 'noqueado'])
      for (const wait of [1, 8, 18]) {
        const { m, men } = stage(2),
          [c, other] = men,
          v = m.vehicles[0],
          label = `${cut} ${out ? 'bajando' : 'subiendo'} a los ${wait}`;
        put(v, gx, gz, 0);
        stand(c, gx + 1.9, gz);
        stand(other, gx - 30, gz);
        press(m, c);
        if (out) {
          while (c.p.trip > 0) m.tick();
          for (let i = 0; i < 12; i++) m.tick();
          press(m, c);
        }
        for (let i = 0; i < wait; i++) m.tick();
        assert.ok(c.p.trip > 0, label);
        if (cut === 'muere') m.kill(c, other, 0);
        else if (cut === 'explota') m.explode(v.x, v.y + 1, v.z, 999, 1, 3, 40, 6, 9999);
        else if (cut === 'se va') m.leave(c);
        else c.p.ko = 2;
        for (let i = 0; i < 160; i++) m.tick();
        assert.ok(!(c.p.trip > 0), label + ': la maniobra terminó');
        if (cut === 'muere' || cut === 'se va') assert.ok(!v.seats.includes(c.p.id), label + ': asiento libre');
        if (c.p.vehicle < 0 && c.p.hp > 0 && cut !== 'se va') assert.ok(stuck(m, c.p) < 0.06, label);
        // El asiento se puede volver a ocupar.
        if (cut === 'explota') assert.equal(v.hp, 0, label);
        if (v.hp > 0 && cut !== 'noqueado') {
          stand(other, gx - 1.9, gz);
          press(m, other);
          assert.equal(other.p.vehicle, 0, label);
          assert.equal(other.p.seat, 0, label);
        }
      }
});

test('Apretar muchas veces, pedir el mismo asiento a la vez y cambiar de lugar no rompe nada', () => {
  const { m, men } = stage(4),
    v = m.vehicles[0],
    [gx, gz] = garage;
  put(v, gx, gz, 0);
  men.forEach((c, i) => stand(c, gx + (i % 2 ? 1.9 : -1.9), gz - 0.6 + i * 0.4));
  for (const c of men) m.input(c, { seq: c.serial + 1, yaw: 0, pitch: 0, use: true });
  m.tick();
  assert.deepEqual([...v.seats].sort(), men.map((c) => c.p.id).sort(), 'cada uno en su asiento');
  for (let n = 0; n < 900; n++) {
    for (const c of men) m.input(c, { seq: c.serial + 1, yaw: rnd() * 6, pitch: 0, use: rnd() < 0.3, swap: rnd() < 0.2, fire: rnd() < 0.3, f: rnd() * 2 - 1 });
    m.tick();
    for (const c of men) {
      const p = c.p;
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      const held = m.vehicles.flatMap((w) => w.seats.map((id, s) => [w.id, s, id])).filter((q) => q[2] === p.id);
      assert.equal(held.length, p.vehicle >= 0 ? 1 : 0, 'un solo asiento por soldado');
      if (held.length) assert.deepEqual(held[0].slice(0, 2), [p.vehicle, p.seat]);
    }
  }
});

test('Mientras sube no dispara ni maneja, le pueden pegar, y el recorrido viaja entero por la red', () => {
  const { m, men } = stage(2),
    [c, foe] = men,
    v = m.vehicles[4],
    [gx, gz] = field; // lejos de la base: adentro está protegido
  put(v, gx, gz, 0);
  stand(c, gx + 2.2, gz + 3);
  press(m, c, { fire: true, f: 1 });
  const ammo = c.p.ammo;
  for (let i = 0; i < 12; i++) {
    m.input(c, { seq: c.serial + 1, yaw: 1, pitch: 0, f: 1, fire: true });
    m.tick();
    const got = decodeState(encodeState(m.state()), new Map()).players.find((p) => p.id === c.p.id);
    assert.ok(Math.abs(got.trip - c.p.trip) < 0.02 && Math.abs(got.tripT - c.p.tripT) < 0.02);
    assert.equal(got.tripOut, false);
    assert.equal(got.tripSide, c.p.tripSide);
    assert.equal(got.tripWay, c.p.tripWay);
    got.tripA.forEach((q, j) => assert.ok(Math.abs(q - c.p.tripA[j]) < 0.011));
  }
  assert.equal(c.p.ammo, ammo);
  assert.equal(v.speed, 0);
  // Yendo a la escotilla de un tanque todavía está expuesto.
  foe.p.team = 1;
  Object.assign(foe.p, { x: c.p.x + 12, z: c.p.z, y: height(c.p.x + 12, c.p.z), protect: 0 });
  c.p.protect = 0;
  const dx = c.p.x - foe.p.x,
    dz = c.p.z - foe.p.z;
  for (let i = 0; i < 20 && c.p.hp === 100; i++) {
    m.input(foe, { seq: foe.serial + 1, ads: true, fire: true, yaw: Math.atan2(-(c.p.x - foe.p.x), -(c.p.z - foe.p.z)), pitch: Math.atan2(c.p.y + 1.1 - foe.p.y - 1.62, Math.hypot(dx, dz)) });
    c.p.protect = 0;
    m.tick();
  }
  assert.ok(c.p.hp < 100, 'le pegan mientras sube');
});

test('A un vehículo que pasa rápido no se le puede subir; despacio sí', () => {
  const { m, men } = stage(1),
    [c] = men,
    v = m.vehicles[0],
    [gx, gz] = garage;
  for (const [speed, can] of [[0, true], [2, true], [5, false], [-6, false], [16, false]]) {
    put(v, gx, gz, 0.4);
    v.seats.fill(null);
    v.speed = speed;
    const [x, z] = toWorld(v, -1.6, 0.4);
    stand(c, x, z);
    c.use = 0;
    m.useJeep(c);
    assert.equal(c.p.vehicle >= 0, can, speed + ' m/s');
    if (c.p.vehicle >= 0) m.unseat(c.p);
  }
});

test('con el techo en el suelo se puede salir desde cualquier asiento', () => {
  const { m, men: [c] } = stage();
  for (const id of [0, 4, 6, 8, 10]) {
    const v = put(m.vehicles[id], ...field);
    v.roll = Math.PI;
    v.y += chassisOf(v).hi;
    for (let seat = 0; seat < seatCount(v); seat++) {
      stand(c, v.x, v.z);
      Object.assign(c.p, { vehicle: id, seat });
      v.seats[seat] = c.p.id;
      c.use = 0;
      m.useJeep(c);
      assert.equal(c.p.vehicle, -1, kindName(v) + ' asiento ' + seat);
      assert.equal(v.seats[seat], null);
      assert.ok(stuck(m, c.p) < 0.05 && c.p.y >= height(c.p.x, c.p.z) - 0.05);
    }
    away(v, id);
  }
});
