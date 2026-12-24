// Inercia al dejar de correr: el soldado frena con peso, sin volverse pesado de manejar, y el
// cliente reproduce lo mismo que el servidor a partir del estado que le llega por la red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { DT, RUN, BRAKE, stepPlayer, braking, seatPlayer } from '../src/shared.js';

// Un campo abierto: corriendo derecho 4 m no se choca con nada.
function soldier(x = -3, z = -30, yaw = 0) {
  return { id: 1, team: 0, x, z, y: height(x, z), vy: 0, yaw, pitch: 0, hp: 100, vehicle: -1, seat: -1, ground: true, kills: 0, deaths: 0, seq: 0, gun: 0, kit: 0 };
}
const run = { f: 1, s: 0, yaw: 0, pitch: 0, sprint: true };
const still = { f: 0, s: 0, yaw: 0, pitch: 0 };
function steps(p, input, n) {
  for (let i = 0; i < n; i++) stepPlayer(p, input, DT);
  return p;
}

test('Al dejar de correr el soldado sigue un tramo con su envión y frena en menos de medio segundo', () => {
  const p = steps(soldier(), run, 20);
  assert.ok(p.sprint, 'corriendo');
  const z0 = p.z;
  let stopped = 0;
  for (let i = 1; i <= 30 && !stopped; i++) {
    const before = p.z;
    stepPlayer(p, still, DT);
    if (Math.abs(p.z - before) < 1e-6) stopped = i;
  }
  const slide = Math.abs(p.z - z0);
  assert.ok(slide > 0.75 && slide < 1.5, 'envión ' + slide.toFixed(2) + ' m');
  assert.ok(stopped * DT > 0.3 && stopped * DT < 0.5, 'frenó en ' + (stopped * DT).toFixed(2) + ' s');
  assert.equal(p.brake, 0, 'la ventana se cierra al quedar quieto');
});

test('Caminar sigue frenando en seco y volver a correr no arrastra el freno', () => {
  const p = steps(soldier(), { ...still, f: 1 }, 10);
  const z0 = p.z;
  steps(p, still, 1);
  assert.ok(Math.abs(p.z - z0) < 1e-9, 'caminando no hay envión');
  assert.equal(p.brake || 0, 0);
  // Correr, soltar un instante y volver a correr: vuelve a fondo enseguida.
  steps(p, run, 20);
  steps(p, still, 2);
  assert.ok(p.brake > 0);
  steps(p, run, 9);
  assert.ok(p.sprint && p.brake === 0, 'volvió a correr');
  const z1 = p.z;
  steps(p, run, 1);
  assert.ok(Math.abs(Math.abs(p.z - z1) - RUN * DT) < 1e-6, 'a fondo');
});

test('Frenar para apuntar o agacharse desliza hasta la velocidad nueva, tirarse corta antes', () => {
  const slideTo = (extra) => {
    const p = steps(soldier(), run, 20),
      z0 = p.z;
    steps(p, { ...still, ...extra }, 30);
    return Math.abs(p.z - z0);
  };
  const crouch = slideTo({ crouch: true }),
    prone = slideTo({ prone: true }),
    stop = slideTo({});
  assert.ok(prone < stop * 0.75, 'cuerpo a tierra ' + prone.toFixed(2) + ' vs ' + stop.toFixed(2));
  assert.ok(crouch > 0.5, 'agachado ' + crouch.toFixed(2));
});

test('La animación recibe el envión hacia adelante mientras frena y nada fuera de la ventana', () => {
  const p = steps(soldier(), run, 20);
  assert.deepEqual(braking(p), { f: 0, s: 0 });
  stepPlayer(p, still, DT);
  const b = braking(p);
  assert.ok(b.f > 0.8 && Math.abs(b.s) < 0.01, JSON.stringify(b));
  steps(p, still, 20);
  assert.deepEqual(braking(p), { f: 0, s: 0 });
});

test('En red: el cliente rehace sus pasos desde el estado del servidor y llega al mismo lugar', () => {
  const server = steps(soldier(), run, 20);
  steps(server, still, 3);
  const state = { time: 1, phase: 'playing', scores: [0, 0], winner: -1, reset: 0, players: [server], vehicles: [], points: [], grenades: [] };
  const [copy] = decodeState(new Uint8Array(encodeState(state)), new Map()).players;
  assert.ok(Math.abs(copy.vz - server.vz) < 0.006 && Math.abs(copy.brake - server.brake) < 1e-6, 'viajan la velocidad y el freno');
  // Pasos que el cliente todavía no vio confirmados: tiene que reproducirlos igual.
  const pending = [still, still, { ...still, s: 1 }, still, still, still, still];
  for (const m of pending) {
    stepPlayer(server, m, DT);
    stepPlayer(copy, m, DT);
  }
  const off = Math.hypot(copy.x - server.x, copy.z - server.z);
  assert.ok(off < 0.03, 'diferencia ' + off.toFixed(3) + ' m');
  // Sin la velocidad en el estado el cliente frenaba en seco y saltaba hacia adelante después.
  const old = { ...copy, ...decodeState(new Uint8Array(encodeState(state)), new Map()).players[0], vx: undefined, vz: undefined };
  for (const m of pending) stepPlayer(old, m, DT);
  assert.ok(Math.hypot(old.x - server.x, old.z - server.z) > 0.1, 'el estado viejo no alcanzaba');
});

test('Al caer (ragdoll) o subir a un vehículo no queda envión pendiente', () => {
  assert.ok(BRAKE.time > 0.4);
  const p = steps(soldier(), run, 20);
  steps(p, still, 2);
  assert.ok(p.brake > 0);
  p.ragdoll = 0.5;
  stepPlayer(p, still, DT);
  assert.equal(p.brake, 0);
  const q = steps(soldier(), run, 20);
  steps(q, still, 2);
  seatPlayer(q, { x: q.x, y: q.y, z: q.z, yaw: 0 });
  assert.deepEqual([q.brake, q.vx, q.vz], [0, 0, 0]);
});
