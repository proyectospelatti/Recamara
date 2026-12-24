// Liberation: el grado es de esta partida. Arranca de cero para todos, el rango permanente no da nada, se recupera al
// volver a la misma y se borra en una nueva. La experiencia igual suma al permanente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'istmo';
const { Match } = await import('../src/match.js');
const { coast } = await import('../src/map.js');
const { KIT, DT } = await import('../src/shared.js');
const { PISO, PISO_PARTIDA, PREMIOS, rangoPieza } = await import('../src/rangos.js');
const { readMessage, placas } = await import('../src/codec.js');

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
const pasa = (m, s) => { for (let i = 0; i < s / DT; i++) m.tick(); };
let n = 0;
const entra = (m, o = {}, side) => m.join(mock(), 'J' + ++n, o.kit ?? 0, { role: 0, primary: 0, secondary: 4, exp: 0, ...o }, side);
const TODO = KIT.SUPP | 12 | KIT.EXT | KIT.LASER | KIT.GRIP | KIT.TRACER;

test('El rango permanente más alto no desbloquea nada en Liberation: todos arrancan igual', () => {
  assert.ok(coast);
  const m = new Match(),
    mariscal = entra(m, { kit: TODO, primary: 1, secondary: 17, exp: PISO[39] }, 0),
    recluta = entra(m, { kit: TODO, primary: 1, secondary: 17, exp: 0 }, 1);
  assert.equal(mariscal.nextKit, 0);
  assert.deepEqual([mariscal.nextKit, mariscal.primary, mariscal.secondary], [recluta.nextKit, recluta.primary, recluta.secondary]);
  const hola = mariscal.ws.events.find((e) => e.t === 'welcome').prog;
  assert.deepEqual([hola.modo, hola.lib, hola.e], ['partida', true, 0]);
  // En la tabla se ven los dos: el rango de siempre y el grado de esta partida.
  readMessage(JSON.stringify(recluta.ws.events.filter((e) => e.t === 'roster').at(-1)), new Map());
  assert.deepEqual([placas.get(mariscal.p.id).rango, placas.get(mariscal.p.id).grado], [40, 1]);
});
test('Subir en la partida va habilitando el equipo', () => {
  const m = new Match(),
    c = entra(m, {}, 0);
  entra(m, {}, 1);
  pasa(m, 0.2);
  m.setKit(c, 16 | KIT.OV);
  assert.equal(c.nextKit, 0, 'ni el punto rojo');
  c.libro.e = PISO_PARTIDA[rangoPieza('mira', 'tubo', 'partida') - 1];
  m.setKit(c, 16 | KIT.OV);
  assert.equal(c.nextKit, 16 | KIT.OV);
  m.setKit(c, TODO);
  assert.ok(!(c.nextKit & KIT.SUPP));
  c.libro.e = PISO_PARTIDA.at(-1);
  m.setKit(c, TODO, { primary: 1 });
  assert.deepEqual([c.nextKit, c.nextPrimary], [TODO, 1]);
});
test('Se corta y vuelve a la misma partida: recupera grado, equipo y tanteador', () => {
  const m = new Match(),
    c = entra(m, { eq: 'celular00001', exp: 5000 }, 0);
  entra(m, {}, 1);
  entra(m, {}, 0);
  pasa(m, 0.2);
  c.libro.e = PISO_PARTIDA[6];
  m.setKit(c, KIT.SUPP | 4, { role: 0, primary: 10, secondary: 15 });
  c.p.kills = 9;
  c.p.deaths = 4;
  m.leave(c);
  const v = entra(m, { eq: 'celular00001', exp: 5000 + PISO_PARTIDA[6], kit: 0, primary: 0 });
  assert.equal(v.libro.e, PISO_PARTIDA[6]);
  assert.equal(m.libro.grado(v), 7);
  assert.deepEqual([v.nextKit, v.primary, v.secondary, v.p.kills, v.p.deaths], [KIT.SUPP | 4, 10, 15, 9, 4]);
  const hola = v.ws.events.find((e) => e.t === 'welcome').prog;
  assert.deepEqual([hola.e, hola.kit, hola.primary], [PISO_PARTIDA[6], KIT.SUPP | 4, 10], 'la página recibe su equipo');
  assert.equal(v.exp0, 5000);
  // Con otro identificador, o sin él, se arranca de cero.
  m.leave(v);
  assert.equal(entra(m, { eq: 'otrocelu0002' }).libro.e, 0);
  assert.equal(entra(m, { eq: '../../raro' }).libro.e, 0);
});
test('Partida nueva: el grado y el arsenal vuelven a cero, también para quien se había cortado; el permanente crece', () => {
  const m = new Match(),
    c = entra(m, { eq: 'celular00001', exp: 1000 }, 0),
    ido = entra(m, { eq: 'celular00002', exp: 0 }, 0);
  entra(m, {}, 1);
  pasa(m, 0.2);
  for (const q of [c, ido]) (q.libro.e = PISO_PARTIDA[8]), m.setKit(q, TODO);
  assert.ok(c.nextKit & KIT.SUPP);
  m.leave(ido);
  const id = m.libro.id;
  m.scores = [9, 1];
  m.left = 0.02;
  pasa(m, 0.2);
  const fin = c.ws.events.filter((e) => e.t === 'exp').find((e) => e.fin);
  assert.ok(fin.e >= PISO_PARTIDA[8]);
  pasa(m, 10.3);
  assert.notEqual(m.libro.id, id);
  assert.deepEqual([c.libro.e, m.libro.grado(c), c.nextKit, c.mounted], [0, 1, 0, 0]);
  assert.equal(c.exp0, 1000 + fin.e, 'lo ganado sumó al permanente');
  assert.equal(entra(m, { eq: 'celular00002' }).libro.e, 0);
  // Y el aviso de la partida nueva lleva otro número y cuenta de cero.
  pasa(m, 0.5);
  const last = c.ws.events.filter((e) => e.t === 'exp').at(-1);
  assert.deepEqual([last.id, last.e], [m.libro.id, 0]);
});
test('Llevar suministros y construir pagan', () => {
  const m = new Match(),
    c = entra(m, {}, 0);
  entra(m, {}, 1);
  pasa(m, 0.2);
  m.event('delivery', { team: 0, point: 1, id: c.p.id });
  m.event('built', { id: c.p.id });
  m.event('built', { id: c.p.id, exp: 200 });
  assert.equal(c.libro.e, PREMIOS.entrega.exp + PREMIOS.construir.exp + 200);
  assert.deepEqual([c.libro.ficha.k, c.libro.ficha.o], [1, 2]);
  m.event('obra', { what: 'lista', i: 0, team: 0, by: [c.p.id, 999] });
  m.event('obra', { what: 'destruida', i: 0, id: c.p.id });
  assert.equal(c.libro.ficha.o, 3);
});
