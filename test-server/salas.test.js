// Salas por internet: el PHP de sitio/salas/ corriendo de verdad (con SQLite, o con MySQL si se pasa C17_MYSQL).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import { hayPhp, sitioLocal } from './sitio-local.js';
const my = process.env.C17_MYSQL; // ['base' => …, 'usuario' => …, 'clave' => …]
const KEY = 'k'.repeat(64),
  TURN = "'turn' => ['urls' => ['turn:x.test:3478'], 'secreto' => 'abc'], 'oficial' => '" + KEY + "'";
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
  await t.test('las entradas a los servidores solo suman, y lo raro se rechaza', async () => {
    for (let i = 0; i < 2; i++) assert.equal((await pedir('entrada', { que: 'lejos', red: 'datos', equipo: 'cel' })).ok, true);
    assert.equal((await pedir('entrada', { que: 'entro', red: 'wifi', equipo: 'pc' })).ok, true);
    for (const mal of [{ que: 'otro', red: 'wifi', equipo: 'pc' }, { que: 'entro', red: '<b>', equipo: 'pc' }, { que: 'entro', red: 'wifi' }]) assert.equal((await pedir('entrada', mal)).http, 400);
  });
  await t.test('quien no pudo entrar queda anotado con el motivo, en limpio', async () => {
    const f = { que: 'lejos', red: 'wifi', equipo: 'pc', version: '0.1.141', nombre: 'Lucas <b>', sala: 'Valle Norte 1', texto: 'No se pudo llegar al servidor.', ms: 320, pais: 'AR', hace: 0 };
    assert.equal((await pedir('falla', f)).ok, true);
    assert.equal((await pedir('falla', { que: 'cortada', propia: true, nombre: 7, ms: 'x', pais: '<script>' })).ok, true);
    for (const que of ['entro', 'otra', 1, undefined]) assert.equal((await pedir('falla', { ...f, que })).http, 400);
  });
  await t.test('otra versión no la ve, pero se entera de que hay', async () => {
    const l = await pedir('listar', { sello: 'otrosello1' });
    assert.deepEqual([l.salas.length, l.otras], [0, 1]);
    assert.equal((await pedir('entrar', { id: a.id, sello: 'otrosello1', dato: 'x' })).error, 'version');
  });
  await t.test('STUN siempre, TURN con permiso que vence, y el secreto no sale', async () => {
    assert.equal(a.hielo[0].urls.length, 2);
    const turn = a.hielo[1];
    assert.ok(Number(turn.username) > Date.now() / 1000 + 3600);
    assert.equal(turn.credential, createHmac('sha1', 'abc').update(turn.username).digest('base64'));
    assert.ok(!JSON.stringify(a).includes('abc"'), 'el secreto no viaja');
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
    assert.equal((await fetch(s.base, { method: 'POST', body: 'x'.repeat(50000) })).status, 413);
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
  const firmado = (c, hora = Date.now(), clave = KEY) => {
    const cuerpo = JSON.stringify(c);
    return pedir('oficial', { hora, cuerpo, firma: createHmac('sha256', clave).update(hora + '|' + cuerpo).digest('hex') });
  };
  const parte = { puesto: 'a', version: '0.1.130', sello: SELLO, equipo: { cpu: 12.5 }, errores: ['Se rompió <b>algo</b>'], salas: [{ id: 'of-a-valle1', nombre: 'Valle Norte 1', mapa: 'valle', modo: 'bandos', tropas: 8, nivel: 1, gente: 5, tope: 24, zona: 'BR', url: 'wss://juego.x.test/a/valle1', abierta: 1, paso: 2.1, ahora: { p: [10, 20], r: 300, f: 'playing', j: [['Ana<b>', 'cel', 40, 3, 1, 0, 'a'.repeat(24)]] } }, { id: 'of-a-malo', mapa: 'valle', url: 'javascript:alert(1)' }] };
  await t.test('oficial: solo con la clave, sin repetir pedidos, y aparece aparte', async () => {
    assert.equal((await firmado(parte, Date.now(), 'x'.repeat(64))).error, 'firma');
    assert.equal((await firmado(parte, Date.now() - 200000)).error, 'hora');
    const hora = Date.now();
    assert.equal((await firmado(parte, hora)).ok, true);
    assert.equal((await firmado(parte, hora)).error, 'repetido');
    const l = await pedir('listar', { sello: SELLO });
    assert.equal(l.oficiales.length, 1, 'la de dirección mala no entra');
    assert.deepEqual([l.oficiales[0].nombre, l.oficiales[0].url, l.oficiales[0].gente, l.oficiales[0].ahora], ['Valle Norte 1', 'wss://juego.x.test/a/valle1', 5, undefined]);
    assert.ok(!l.salas.some((q) => q.nombre === 'Valle Norte 1'));
    // Un jugador no puede hacer pasar la suya por oficial.
    const r = await pedir('crear', { ...sala, nombre: 'Trucha', oficial: 1, url: 'wss://x/', id: 'of-a-x' });
    assert.equal((await pedir('listar', { sello: SELLO })).salas.find((q) => q.nombre === 'Trucha').oficial, undefined);
    await pedir('cerrar', { id: r.id, ficha: r.ficha });
  });
  await t.test('panel: solo con contraseña; ve, ordena, y la orden se cumple y queda escrita', async () => {
    const web = s.base.replace('salas/api.php', 'panel/');
    assert.equal((await fetch(web + '?datos')).status, 401);
    assert.equal((await fetch(web + '_datos.php')).status, 404);
    // Alta de un solo uso, como en los reportes: en el servidor queda solo el resumen de la llave.
    writeFileSync(s.datos + '/alta.txt', createHash('sha256').update('llave').digest('hex'));
    let jar = '';
    const go = async (path, o = {}) => {
      const r = await fetch(web + path, { redirect: 'manual', ...o, headers: { ...(jar ? { Cookie: jar } : {}), ...o.headers } });
      const c = r.headers.get('set-cookie')?.match(/c17dueno=[^;]+/)?.[0];
      if (c) jar = c;
      return r;
    };
    const ficha = (html) => html.match(/name="ficha" value="(\w+)"/)[1];
    let html = await (await go('?alta=llave')).text();
    assert.equal((await go('', { method: 'POST', body: new URLSearchParams({ ficha: ficha(html), alta: 'llave', nueva: 'una-de-prueba' }) })).status, 303);
    html = await (await go('')).text();
    assert.ok(html.includes('id="tablero"'));
    assert.ok(!existsSync(s.datos + '/alta.txt'));
    const f = html.match(/data-ficha="(\w+)"/)[1],
      act = async (m, h = f) => (await go('?acto', { method: 'POST', body: JSON.stringify(m), headers: { 'X-Ficha': h } })).json(),
      see = async () => (await go('?datos')).json();
    await firmado(parte);
    let d = await see();
    assert.deepEqual([d.vinculado, d.conectados[0], d.oficiales[0].salas[0].ahora.j[0][0], d.horas.at(-1).v >= 0], [true, 5, 'Ana', true]);
    assert.ok(!JSON.stringify(d).includes('127.0.0.1'));
    assert.equal((await act({ acto: 'aviso', texto: 'hola' }, 'x')).error, 'ficha');
    assert.equal((await act({ acto: 'aviso', texto: 'Reiniciamos <b>ya</b>' })).ok, true);
    const o = (await firmado(parte)).ordenes;
    assert.deepEqual(o.filter((q) => q.sala === 'of-a-valle1').map((q) => [q.tipo, q.dato]), [['aviso', 'Reiniciamos bya/b']]);
    assert.equal((await firmado({ ...parte, hechas: o.map((q) => q.n) })).ordenes.length, 0);
    assert.ok(Number((await see()).registro.find((q) => q.texto.includes('Valle Norte 1')).hecha) > 0);
    // Bloquear: sale, no puede entrar ni crear, y se puede perdonar.
    const marca = '0'.repeat(32),
      r = await pedir('crear', sala),
      v = await pedir('entrar', { id: r.id, sello: SELLO, dato: 'x', marca });
    assert.equal((await act({ acto: 'bloquear', sala: r.id, quien: v.visita, nombre: 'Pesado', dias: 7 })).ok, true);
    assert.deepEqual((await pedir('latido', { id: r.id, ficha: r.ficha })).ordenes.map((q) => [q.tipo, q.dato]), [['expulsar', v.visita]]);
    assert.equal((await pedir('entrar', { id: r.id, sello: SELLO, dato: 'x', marca })).error, 'bloqueado');
    assert.equal((await pedir('crear', { ...sala, marca })).error, 'bloqueado');
    d = await see();
    assert.equal(d.bloqueos[0].nombre, 'Pesado');
    assert.deepEqual((await firmado(parte)).bloqueos, [d.bloqueos[0].marca]);
    assert.equal((await act({ acto: 'desbloquear', quien: d.bloqueos[0].marca })).ok, true);
    assert.equal((await pedir('entrar', { id: r.id, sello: SELLO, dato: 'x', marca })).ok, true);
    await pedir('cerrar', { id: r.id, ficha: r.ficha });
    // Versión mínima: la pone el dueño, viaja con el contador y no se puede pedir una que no salió.
    const yo = 'c'.repeat(12);
    assert.equal((await pedir('presente', { yo })).minima, 0);
    assert.equal((await act({ acto: 'minima', n: 1 })).ok, true);
    assert.equal((await pedir('presente', { yo })).minima, 1);
    assert.equal((await act({ acto: 'minima', n: 1 })).ok, true);
    assert.equal((await see()).minima, 1);
    assert.ok((await act({ acto: 'minima', n: 99999 })).error);
    assert.ok((await act({ acto: 'minima', n: '5; DROP' })).error);
    assert.equal((await act({ acto: 'minima', n: 0 })).ok, true);
    assert.equal((await pedir('presente', { yo })).minima, 0);
    await pedir('chau', { yo });
  });
  await t.test('contador: cuenta a cada juego abierto una vez y lo descuenta al cerrar', async () => {
    const [a1, b1] = ['a'.repeat(12), 'b'.repeat(12)];
    assert.equal((await pedir('presente', { yo: a1 })).abiertos, 1);
    assert.equal((await pedir('presente', { yo: a1 })).abiertos, 1);
    assert.equal((await pedir('presente', { yo: b1 })).abiertos, 2);
    assert.equal((await pedir('chau', { yo: a1 })).abiertos, 1);
    assert.equal((await pedir('presente', { yo: "x' OR 1" })).error, 'formato');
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
