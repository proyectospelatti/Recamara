// Salas por internet: el PHP de sitio/salas/ corriendo de verdad (con SQLite, o con MySQL si se pasa C17_MYSQL).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import { hayPhp, sitioLocal } from './sitio-local.js';
const my = process.env.C17_MYSQL; // ['base' => …, 'usuario' => …, 'clave' => …]
const TURN = "'turn' => ['urls' => ['turn:x.test:3478'], 'secreto' => 'abc'], 'fijos' => [['nombre' => 'Oficial', 'mapa' => 'istmo', 'url' => 'wss://juego.x.test/'], ['nombre' => 'Mala', 'url' => 'javascript:alert(1)']]";
const SELLO = 'aabbccddee',
  sala = { nombre: 'Sala de prueba', mapa: 'quebrada', modo: 'juntos', tropas: 8, nivel: 2, tope: 4, clave: 1, zona: 'AR', equipo: 'pc', version: '0.1.125', sello: SELLO };
test('Salas por internet', { skip: !hayPhp && 'no hay PHP en esta máquina' }, async (t) => {
  const s = await sitioLocal({ ajustes: '[' + (my ? "'mysql' => " + my + ', ' : '') + TURN + ']' }),
    { pedir } = s;
  t.after(() => s.cerrar());
  let a;
  await t.test('se crea, se ve en la lista, y la ficha no se publica ni se guarda', async () => {
    a = await pedir('crear', sala);
    assert.equal(a.http, 200, JSON.stringify(a));
    assert.match(a.id, /^[a-z2-9]{12}$/);
    assert.match(a.ficha, /^[a-f0-9]{48}$/);
    assert.equal(a.cambio, false);
    const l = await pedir('listar', { sello: SELLO });
    assert.equal(l.salas.length, 1);
    assert.deepEqual(l.salas[0], { id: a.id, nombre: 'Sala de prueba', mapa: 'quebrada', modo: 'juntos', tropas: 8, nivel: 2, gente: 1, tope: 4, clave: 1, zona: 'AR', equipo: 'pc', version: '0.1.125' });
    if (!my) {
      const crudo = readdirSync(s.datos).filter((f) => f.startsWith('salas.sqlite')).map((f) => readFileSync(s.datos + '/' + f, 'latin1')).join('');
      assert.ok(crudo.includes('Sala de prueba'), 'las tablas se crearon solas');
      assert.ok(!crudo.includes(a.ficha), 'la ficha no queda en la base');
      assert.ok(!crudo.includes('127.0.0.1'), 'la dirección no queda en la base');
    }
  });
  await t.test('otra versión no la ve, pero se entera de que hay', async () => {
    const l = await pedir('listar', { sello: 'otrosello1' });
    assert.deepEqual([l.salas.length, l.otras], [0, 1]);
    assert.equal((await pedir('entrar', { id: a.id, sello: 'otrosello1', dato: 'x' })).error, 'version');
  });
  await t.test('STUN siempre, TURN con permiso que vence, y solo servidores fijos wss', async () => {
    assert.equal(a.hielo[0].urls.length, 2);
    const turn = a.hielo[1];
    assert.ok(Number(turn.username) > Date.now() / 1000 + 3600);
    assert.equal(turn.credential, createHmac('sha1', 'abc').update(turn.username).digest('base64'));
    assert.ok(!JSON.stringify(a).includes('abc"'), 'el secreto no viaja');
    assert.deepEqual((await pedir('listar', { sello: SELLO })).fijos, [{ nombre: 'Oficial', mapa: 'istmo', url: 'wss://juego.x.test/' }]);
  });
  await t.test('oferta, respuesta y candidatos van y vienen; lo entregado se borra recién cuando se confirma', async () => {
    const v = await pedir('entrar', { id: a.id, sello: SELLO, dato: '{"sdp":"oferta ñ"}' });
    assert.equal(v.http, 200);
    let b = await pedir('latido', { id: a.id, ficha: a.ficha, gente: 1 });
    assert.deepEqual(b.cartas.map((c) => [c.de, c.tipo, c.dato]), [[v.visita, 'oferta', '{"sdp":"oferta ñ"}']]);
    assert.equal((await pedir('latido', { id: a.id, ficha: a.ficha, gente: 1 })).cartas.length, 1, 'sin confirmar sigue ahí');
    assert.equal((await pedir('latido', { id: a.id, ficha: a.ficha, gente: 1, hasta: b.cartas[0].n })).cartas.length, 0);
    assert.equal((await pedir('carta', { id: a.id, ficha: a.ficha, visita: v.visita, tipo: 'respuesta', dato: 'R' })).ok, true);
    assert.equal((await pedir('carta', { id: a.id, ficha: v.ficha, visita: v.visita, tipo: 'hielo', dato: 'H' })).ok, true);
    b = await pedir('buzon', { id: a.id, ficha: v.ficha, visita: v.visita });
    assert.deepEqual(b.cartas.map((c) => [c.tipo, c.dato]), [['respuesta', 'R']]);
    b = await pedir('latido', { id: a.id, ficha: a.ficha, gente: 3 });
    assert.deepEqual(b.cartas.map((c) => [c.de, c.tipo, c.dato]), [[v.visita, 'hielo', 'H']]);
    assert.equal((await pedir('listar', { sello: SELLO })).salas[0].gente, 3);
  });
  await t.test('sin la ficha no se edita, no se cierra ni se lee correo ajeno', async () => {
    const v = await pedir('entrar', { id: a.id, sello: SELLO, dato: 'x' }),
      falsa = 'a'.repeat(48);
    for (const [q, m] of [['latido', {}], ['cerrar', {}], ['buzon', { visita: v.visita }], ['carta', { visita: v.visita, tipo: 'no', dato: 'x' }]])
      for (const ficha of [falsa, undefined, '', 1, ['x'], "' OR 1=1 --"]) assert.equal((await pedir(q, { id: a.id, ficha, ...m })).http, 403, q + ' ' + ficha);
    // La visita tampoco es dueña de la sala.
    assert.equal((await pedir('cerrar', { id: a.id, ficha: v.ficha })).http, 403);
    assert.equal((await pedir('buzon', { id: a.id, visita: v.visita, ficha: a.ficha })).http, 403);
  });
  await t.test('basura: no rompe nada y contesta con error', async () => {
    for (const body of ['', 'x', '[]', '1', '{"cota17":1}', '{"cota17":1,"a":["x"]}', '{"cota17":1,"a":"noexiste"}', '{"cota17":2,"a":"listar"}', '['.repeat(500)]) {
      const r = await fetch(s.base, { method: 'POST', body });
      assert.equal(r.status, 400, body.slice(0, 30));
    }
    assert.equal((await fetch(s.base, { method: 'POST', body: 'x'.repeat(13000) })).status, 413);
    assert.equal((await fetch(s.base)).status, 405);
    assert.equal((await pedir('entrar', { id: a.id, sello: SELLO, dato: 'x'.repeat(8001) })).http, 400);
    assert.equal((await pedir('entrar', { id: a.id, sello: SELLO, dato: { x: 1 } })).http, 400);
    assert.equal((await pedir('entrar', { id: 'zzzzzzzzzzzz', sello: SELLO, dato: 'x' })).error, 'cerrada');
    const raro = await pedir('crear', { nombre: ['x'], mapa: 'luna', modo: 7, tropas: 1e9, nivel: -4, tope: 99999, clave: 'si', zona: '<b>', equipo: null, version: '<script>', sello: 'raro12345' });
    assert.equal(raro.http, 200);
    const r = (await pedir('listar', { sello: 'raro12345' })).salas[0];
    assert.deepEqual([r.nombre, r.mapa, r.modo, r.tropas, r.nivel, r.tope, r.clave, r.zona, r.equipo, r.version], ['Valle Norte', 'valle', 'juntos', 16, 0, 16, 0, '', 'pc', '']);
    await pedir('cerrar', { id: raro.id, ficha: raro.ficha });
  });
  await t.test('nombres: sin HTML ni insultos', async () => {
    for (const [de, a, cambio] of [['<b>Los   pibes</b> "x"', 'Los pibes x', false], ['P u T 4', 'Quebrada Roja', true], ['Computadora 1', 'Computadora 1', false], ['x'.repeat(60), 'x'.repeat(24), false], ['🔥', 'Quebrada Roja', true]]) {
      const r = await pedir('crear', { ...sala, nombre: de });
      assert.deepEqual([r.nombre, r.cambio], [a, cambio]);
      await pedir('cerrar', { id: r.id, ficha: r.ficha });
    }
  });
  await t.test('sala llena: no se entra', async () => {
    const r = await pedir('crear', { ...sala, tope: 2 });
    await pedir('latido', { id: r.id, ficha: r.ficha, gente: 2 });
    assert.equal((await pedir('entrar', { id: r.id, sello: SELLO, dato: 'x' })).error, 'llena');
    await pedir('cerrar', { id: r.id, ficha: r.ficha });
  });
  await t.test('traspaso: solo quien tiene el secreto encuentra la continuación', async () => {
    const linaje = 'b'.repeat(48);
    assert.equal((await pedir('heredera', { linaje })).id, null);
    const r = await pedir('crear', { ...sala, linaje });
    assert.equal((await pedir('heredera', { linaje })).id, r.id);
    assert.equal((await pedir('heredera', { linaje: 'c'.repeat(48) })).id, null);
    assert.equal((await pedir('heredera', {})).id, null);
    assert.ok(!JSON.stringify(await pedir('listar', { sello: SELLO })).includes(createHash('sha256').update(linaje).digest('hex')));
    await pedir('cerrar', { id: r.id, ficha: r.ficha });
  });
  await t.test('cerrar la saca de la lista; sin latidos se va sola', { timeout: 40000 }, async () => {
    const muda = await pedir('crear', { ...sala, nombre: 'Muda' });
    assert.equal((await pedir('cerrar', { id: a.id, ficha: a.ficha })).ok, true);
    assert.equal((await pedir('latido', { id: a.id, ficha: a.ficha })).error, 'cerrada');
    assert.deepEqual((await pedir('listar', { sello: SELLO })).salas.map((q) => q.nombre), ['Muda']);
    await new Promise((r) => setTimeout(r, 15500));
    assert.equal((await pedir('listar', { sello: SELLO })).salas.length, 0);
    assert.equal((await pedir('entrar', { id: muda.id, sello: SELLO, dato: 'x' })).error, 'cerrada');
  });
  await t.test('freno por dirección', async () => {
    const r = await Promise.all(Array.from({ length: 16 }, () => pedir('crear', sala)));
    assert.ok(r.some((q) => q.error === 'muchos'), 'no se pueden abrir salas sin fin');
    assert.ok(r.filter((q) => q.ok).length <= 13);
    for (const q of r) if (q.ok) await pedir('cerrar', { id: q.id, ficha: q.ficha });
    let frenado = 0;
    for (let i = 0; i < 45; i++) if ((await pedir('crear', sala)).http === 429) frenado++;
    assert.ok(frenado > 5);
  });
  assert.ok(existsSync(s.datos + '/sal.txt'));
});
