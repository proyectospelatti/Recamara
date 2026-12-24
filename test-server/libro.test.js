// Experiencia calculada por el servidor en una partida común: qué se paga, topes y bloqueos por el rango permanente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { attend } from '../src/portero.js';
import { practice } from '../src/practice.js';
import { points } from '../src/map.js';
import { KIT, DT } from '../src/shared.js';
import { PISO, PREMIOS, FRENOS, topePartida, rangoDe } from '../src/rangos.js';
import { readMessage, placas } from '../src/codec.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() { this.closed = true; } });
const exps = (c) => c.ws.events.filter((e) => e.t === 'exp');
const pasa = (m, s) => { for (let i = 0; i < s / DT; i++) m.tick(); };
let n = 0;
const entra = (m, o = {}, side) => m.join(mock(), 'J' + ++n, o.kit ?? 0, { role: 0, primary: 0, secondary: 4, exp: 0, ...o }, side);
// Dos bandos de personas, ya jugando y lejos de las bases.
function duelo(a = {}, b = {}) {
  const m = new Match(),
    x = entra(m, a, 0),
    y = entra(m, b, 1);
  pasa(m, 0.2);
  assert.equal(m.phase, 'playing');
  return { m, x, y };
}
const baja = (m, quien, victima, head = false) => {
  victima.p.hp = 50;
  victima.p.protect = 0;
  m.kill(victima, quien.p, 0, head);
  m.spawn(victima);
};

test('Una baja, un tiro a la cabeza y una asistencia; el aviso llega solo a quien la ganó', () => {
  const { m, x, y } = duelo(),
    z = entra(m, {}, 0);
  m.gash(y, 40, z.p);
  baja(m, x, y, true);
  pasa(m, 0.4);
  assert.equal(x.libro.e, PREMIOS.baja.exp + PREMIOS.cabeza.exp);
  assert.equal(z.libro.e, PREMIOS.asist.exp);
  assert.equal(y.libro.e, 0);
  const last = exps(x).filter((e) => e.n).at(-1);
  assert.equal(last.e, 150);
  assert.deepEqual(last.n.map((q) => q[0]), ['baja', 'cabeza']);
  assert.ok(!exps(y).some((e) => e.n));
  assert.deepEqual([x.libro.ficha.b, x.libro.ficha.c, y.libro.ficha.m, z.libro.ficha.a], [1, 1, 1, 1]);
});
test('No pagan: matarse solo, el fuego amigo, los bots como ganadores ni la espera sin rivales', () => {
  const { m, x, y } = duelo(),
    z = entra(m, {}, 0);
  m.kill(x, { id: x.p.id, team: 1, kills: 0 }, -2);
  m.kill(z, { ...x.p }, 0);
  pasa(m, 0.3);
  assert.equal(x.libro.e, 0);
  const solo = new Match(),
    c = entra(solo);
  pasa(solo, 0.3);
  solo.libro.suma(c, 'capturar');
  assert.equal(c.libro.e, 0, 'nadie enfrente');
  assert.equal(solo.libro.suma(c, 'cualquiera'), 0);
  assert.ok(y);
});
test('Contra bots se gana menos, y más cuanto mejores son', () => {
  const vale = [0, 1, 2].map((level) => {
    const m = new Match();
    m.setRoom({ n: 2, level, together: true });
    const c = entra(m),
      bot = [...m.clients.values()].find((q) => q.isBot && q.p.team !== c.p.team);
    pasa(m, 0.2);
    const e = c.libro.e;
    baja(m, c, bot);
    assert.ok([...m.clients.values()].filter((q) => q.isBot).every((q) => q.libro.e === 0));
    return c.libro.e - e;
  });
  assert.ok(vale[0] >= 50 && vale[0] < vale[1] && vale[1] < vale[2] && vale[2] < 100, vale.join());
});
test('Curar, vendar, levantar, repartir munición, tomar una posición y defenderla', () => {
  const { m, x, y } = duelo(),
    z = entra(m, {}, 0);
  m.libro.curo(x, z, 10);
  m.event('wrapped', { id: x.p.id, to: z.p.id });
  m.event('wrapped', { id: x.p.id, to: x.p.id });
  m.event('revive', { id: x.p.id, to: z.p.id });
  m.libro.repartio(x, z);
  const suma = PREMIOS.curar.exp + PREMIOS.vendar.exp + PREMIOS.levantar.exp + PREMIOS.municion.exp;
  assert.equal(x.libro.e, suma, 'vendarse a uno mismo no paga');
  Object.assign(x.p, { x: points[0].x, z: points[0].z });
  m.points[0].owner = 0;
  m.event('capture', { point: 0, team: 0 });
  assert.equal(x.libro.e, suma + PREMIOS.capturar.exp);
  assert.equal(z.libro.e, 0, 'solo los que estaban ahí');
  baja(m, x, y);
  assert.equal(x.libro.e, suma + PREMIOS.capturar.exp + PREMIOS.baja.exp + PREMIOS.defender.exp);
  assert.deepEqual([x.libro.ficha.l, x.libro.ficha.z, x.libro.ficha.d, x.libro.ficha.h], [1, 1, 1, 10]);
});
test('Un vehículo vale según cuál es; ayudar a romperlo también paga', () => {
  const { m, x, y } = duelo(),
    z = entra(m, {}, 0),
    tanque = m.vehicles.find((v) => v.kind === 1 && v.team === 1);
  assert.ok(y);
  m.hurtVehicle(tanque, 200, z.p);
  m.hurtVehicle(tanque, 1e6, x.p);
  assert.equal(x.libro.cuentas.vehiculo[1], 350);
  assert.equal(z.libro.e, PREMIOS.averia.exp);
  const mio = m.vehicles.find((v) => v.kind === 0 && v.team === 0),
    antes = x.libro.e;
  m.hurtVehicle(mio, 1e6, { id: x.p.id, team: 1, kills: 0 });
  assert.equal(x.libro.e, antes, 'chocar el propio no paga');
});
test('Contra el abuso: la misma víctima rinde cada vez menos y hay tope por minuto y por partida', () => {
  const { m, x, y } = duelo(),
    paga = [];
  for (let i = 0; i < 14; i++) {
    const e = x.libro.e;
    baja(m, x, y);
    pasa(m, 8);
    paga.push(x.libro.e - e);
  }
  assert.deepEqual([paga[0], paga[6], paga[12]], [100, 50, 20]);
  // Alguien que regala todo junto: no pasa del tope por minuto.
  const q = duelo();
  for (let i = 0; i < 400; i++) q.m.libro.suma(q.x, 'baja');
  assert.equal(q.x.libro.e, FRENOS.minuto);
  for (let k = 0; k < 6; k++) {
    pasa(q.m, 61);
    for (let i = 0; i < 400; i++) q.m.libro.suma(q.x, 'baja');
  }
  const min = (q.m.time - q.x.libro.desde) / 60;
  assert.ok(q.x.libro.e <= topePartida(min) + 1, q.x.libro.e + ' en ' + min.toFixed(1) + ' min');
  // Un premio con techo propio no pasa de ahí.
  const w = duelo();
  for (let k = 0; k < 5; k++) for (let i = 0; i < 50; i++) w.m.libro.suma(w.x, 'tomar');
  assert.equal(w.x.libro.cuentas.tomar[1], PREMIOS.tomar.tope);
});
test('Al terminar: victoria y tiempo jugado de verdad, con el desglose; quedarse quieto no cobra', () => {
  const { m, x, y } = duelo();
  for (let k = 0; k < 4 * 60 * 30; k++) {
    // El primero juega; el otro no toca nada.
    if (k % 10 === 0) m.input(x, { seq: k + 1, yaw: k / 100, pitch: 0, f: 0, s: 0 });
    if (k % 2400 === 0) baja(m, x, y);
    m.tick();
  }
  const antes = x.libro.e;
  m.scores = [50, 10];
  m.left = 0.02;
  pasa(m, 0.2);
  assert.equal(m.phase, 'ended');
  const fin = exps(x).find((e) => e.fin),
    otro = exps(y).find((e) => e.fin);
  assert.ok(fin.fin.gano && !otro.fin.gano);
  assert.equal(fin.fin.puesto, 1);
  assert.ok(x.libro.e >= antes + 4 * 60, 'cobró el cierre');
  assert.equal(fin.e, Object.values(fin.fin.cuentas).reduce((a, q) => a + q[1], 0), 'el desglose suma el total');
  assert.deepEqual([fin.s.p, fin.s.g], [1, 1]);
  assert.ok(fin.s.s > 220 && fin.s.s < 260);
  assert.equal(otro.e, 0);
  assert.equal(otro.s.p, 0);
  // La próxima arranca de cero, con otro número, y lo ganado quedó en el permanente.
  const id = m.libro.id;
  pasa(m, 10.2);
  assert.notEqual(m.libro.id, id);
  assert.equal(x.libro.e, 0);
  assert.equal(x.exp0, fin.e);
});
test('El rango permanente bloquea: el servidor corrige el equipo pedido, y al subir deja usarlo', () => {
  const kit = KIT.SUPP | 12 | KIT.EXT;
  const { m, x } = duelo({ kit, primary: 1, secondary: 17, exp: 0 });
  assert.equal(x.nextKit & (KIT.SUPP | KIT.EXT), 0);
  assert.equal(x.nextKit & 28, 16, 'la 4× pasa a punto rojo');
  assert.deepEqual([x.primary, x.secondary], [0, 4]);
  m.setKit(x, kit, { role: 0, primary: 10, secondary: 4 });
  assert.equal(x.nextPrimary, 0);
  x.exp0 = PISO[39];
  m.setKit(x, kit, { role: 0, primary: 10, secondary: 17 });
  assert.deepEqual([x.nextKit, x.nextPrimary, x.nextSecondary], [kit, 10, 17]);
  // Quien ya tenía rango entra con lo suyo.
  const alto = entra(m, { kit, primary: 1, exp: PISO[30] });
  assert.deepEqual([alto.nextKit, alto.primary], [kit, 1]);
  // Datos raros en la experiencia: cuenta como cero.
  for (const exp of ['x', -5, NaN, {}, null]) assert.equal(entra(m, { exp }).exp0, 0);
});
test('Por la red siempre se controla, aunque no se mande el dato; bots y práctica no', async () => {
  const m = new Match(),
    ws = mock(),
    seat = attend(m, ws);
  seat.hear(JSON.stringify({ t: 'join', name: 'Tramposo', kit: KIT.SUPP | 12, role: 0, primary: 1, secondary: 17 }));
  const c = [...m.clients.values()][0];
  assert.ok(c.controla && c.primary === 0 && !(c.nextKit & KIT.SUPP));
  const hola = ws.events.find((e) => e.t === 'welcome').prog;
  assert.deepEqual([hola.modo, hola.lib, hola.e], ['permanente', false, 0]);
  seat.bye();
  // En la práctica libre no se saca nada; con los bloqueos puestos, sí.
  for (const bloqueos of [false, true]) {
    const s = practice();
    await new Promise((ok) => (s.onopen = ok));
    s.send(JSON.stringify({ t: 'join', name: 'Yo', kit: KIT.SUPP | 12, role: 0, primary: 1, secondary: 17, exp: 0, bots: { n: 2, level: 0, bloqueos } }));
    assert.equal(s.dev.c.primary, bloqueos ? 0 : 1);
    assert.equal(!!(s.dev.c.nextKit & KIT.SUPP), !bloqueos);
    assert.ok([...s.dev.m.clients.values()].filter((q) => q.isBot).every((q) => !q.controla));
    s.close();
  }
});
test('La insignia viaja con el nombre, y un servidor viejo sin ese dato no rompe nada', () => {
  const { m, x, y } = duelo({ exp: PISO[11], emblema: 'puma', pintura: 'no-existe' });
  const r = x.ws.events.filter((e) => e.t === 'roster').at(-1),
    roster = new Map();
  readMessage(JSON.stringify(r), roster);
  assert.deepEqual(placas.get(x.p.id), { rango: 12, grado: 0, emblema: 'puma', pintura: '' });
  assert.equal(placas.get(y.p.id).rango, 1);
  readMessage(JSON.stringify({ t: 'roster', players: r.players.map((q) => q.slice(0, 3)) }), roster);
  assert.equal(placas.size, 0);
  assert.equal(roster.get(x.p.id), x.p.name);
  // Subir de rango en plena partida lo ven los demás.
  const antes = y.ws.events.filter((e) => e.t === 'roster').length;
  x.exp0 = PISO[12] - 50;
  m.libro.suma(x, 'baja');
  pasa(m, 0.6);
  assert.ok(y.ws.events.filter((e) => e.t === 'roster').length > antes);
  assert.equal(rangoDe(x.exp0 + x.libro.e), 13);
});
test('Quien se corta y vuelve a la misma partida sigue con lo suyo, sin cobrarlo dos veces', () => {
  const { m, x } = duelo({ eq: 'equipo000001', exp: 1000 });
  entra(m, {}, 0);
  m.libro.suma(x, 'baja', 3);
  assert.equal(x.libro.e, 300);
  m.leave(x);
  // La página ya había sumado esos 300.
  const v = entra(m, { eq: 'equipo000001', exp: 1300 });
  assert.equal(v.libro.e, 300);
  assert.equal(v.exp0, 1000);
  // Otro con el mismo identificador al mismo tiempo entra de cero.
  assert.equal(entra(m, { eq: 'equipo000001', exp: 0 }).libro.e, 0);
});
