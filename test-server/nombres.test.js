// Nombres de jugador: únicos, con dueño, y la sala oficial distingue a quien no lo registró.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { sitioLocal, hayPhp } from './sitio-local.js';
import { start } from '../servidor/oficial.mjs';
import { readMessage } from '../src/codec.js';
import { empacar, desempacar, fusionar, vacio } from '../src/perfil.js';
const L = (c) => c.repeat(32),
  K = 'k'.repeat(64);
test('Nombres de jugador', { skip: !hayPhp && 'falta PHP' }, async (t) => {
  const s = await sitioLocal({ ajustes: "['oficial' => '" + K + "']" });
  t.after(() => s.cerrar());
  const pide = (nombre, llave) => s.pedir('nombre-pedir', { nombre, llave }),
    ver = (nombre, llave) => s.pedir('nombre-ver', { nombre, ...(llave ? { llave } : {}) });
  await t.test('uno por persona, sin importar mayúsculas, acentos ni signos', async () => {
    assert.equal((await ver('Lucás')).libre, true);
    const a = await pide('Lucás', L('a'));
    assert.equal(a.nombre, 'Lucás');
    for (const otro of ['Lucás', 'lucas', 'LUCAS', 'lu_cas', 'Lu.c-as', '1ucas']) {
      const r = await ver(otro);
      assert.deepEqual([r.libre, r.motivo], [false, 'ocupado'], otro);
      assert.ok(r.ideas.length);
      assert.equal((await pide(otro, L('b'))).error, 'ocupado', otro);
    }
    for (const i of (await ver('Lucas')).ideas) assert.equal((await ver(i)).libre, true, i);
    assert.equal((await ver('lucas', L('a'))).libre, true); // el dueño puede cambiarle las mayúsculas
    assert.equal((await pide('LUCAS', L('a'))).nombre, 'LUCAS');
    assert.equal((await s.pedir('nombre-mio', { llave: L('a') })).nombre, 'LUCAS');
    assert.equal((await s.pedir('nombre-mio', { llave: L('c') })).error, 'nadie');
  });
  await t.test('nombres que no van', async () => {
    for (const [n, m] of [['ab', 'corto'], ['', 'corto'], ['a'.repeat(17), 'largo'], ['x<b>y', 'signos'], ['Лукас', 'signos'], ['123456', 'signos'], ['a  b c', 'signos'], ['Cota17 dev', 'reservado'], ['WinglayGames', 'reservado'], ['Oficial', 'reservado'], ['Sdo. Coria', 'reservado'], ['Inv. Ana', 'reservado'], ['puto', 'feo']]) assert.equal((await ver(n)).motivo, m, n);
    assert.equal((await ver('Cotaro')).libre, true);
    assert.equal((await pide("a' OR 1=1", L('d'))).error, 'signos');
    assert.equal((await pide('Ana', 'corta')).error, 'formato');
  });
  await t.test('dos a la vez: queda uno solo', async () => {
    const r = await Promise.all([...'123456'].map((c) => pide('Relampago', L(c))));
    assert.equal(r.filter((q) => q.ok).length, 1);
    assert.equal(r.filter((q) => q.error === 'ocupado').length, 5);
  });
  await t.test('cambiarlo: el anterior queda guardado, dos por mes, y se puede volver', async () => {
    const k = L('e');
    for (const n of ['Primero', 'Segundo', 'Tercero']) assert.equal((await pide(n, k)).ok, true, n);
    assert.equal((await pide('Primero', L('f'))).error, 'ocupado');
    const r = await pide('Cuarto', k);
    assert.deepEqual([r.error, r.dias], ['espera', 30]);
    assert.equal((await pide('Primero', k)).ok, true);
    assert.equal((await s.pedir('nombre-mio', { llave: k })).nombre, 'Primero');
    assert.equal((await s.pedir('nombre-soltar', { llave: k })).ok, true);
    for (const n of ['Primero', 'Segundo', 'Tercero']) assert.equal((await ver(n)).libre, true, n);
  });
  await t.test('en la sala oficial, sin pase o con uno ajeno se ve que no está registrado', async () => {
    const o = start({ PUERTO: '0', SITIO: s.base, CLAVE: K, SALAS: 'valle:0:1:8', CADA: '400' });
    t.after(() => o.stop());
    const port = await o.ready;
    for (let i = 0; i < 200 && ![...o.rooms.values()].some((r) => r.info); i++) await new Promise((r) => setTimeout(r, 100));
    const entra = async (name, nombre17) => {
      const ws = new WebSocket('ws://127.0.0.1:' + port + '/valle1'),
        roster = new Map();
      ws.binaryType = 'arraybuffer';
      let id;
      const listo = new Promise((ok) => ws.on('message', (d, bin) => {
        const m = readMessage(bin ? d : d.toString(), roster);
        if (m?.t === 'welcome') id = m.id;
        if (id !== undefined && roster.has(id)) ok(roster.get(id));
      }));
      await new Promise((r) => ws.on('open', r));
      ws.send(JSON.stringify({ t: 'join', name, kit: 0, ...(nombre17 ? { nombre17 } : {}) }));
      const n = await listo;
      ws.close();
      return n;
    };
    const p = (await s.pedir('nombre-mio', { llave: L('a') })).pase;
    assert.equal(await entra('LUCAS', p), 'LUCAS');
    assert.equal(await entra('LUCAS'), 'Inv. LUCAS');
    assert.equal(await entra('OTRO', p), 'Inv. OTRO');
    assert.equal(await entra('LUCAS', p.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), 'Inv. LUCAS');
    assert.equal(await entra('LUCAS', '1000000000.' + p.split('.')[1]), 'Inv. LUCAS');
  });
});
test('Un nombre que nadie usa vuelve a quedar libre', { skip: !hayPhp && 'no hay PHP en esta máquina' }, async (t) => {
  const s = await sitioLocal();
  t.after(() => s.cerrar());
  // Corre las fechas para atrás, como si hubieran pasado los días.
  const envejecer = (canon, creado, visto) => execFileSync('php', ['-r', '$d = new PDO("sqlite:" . $argv[1]); $d->prepare("UPDATE c17_nombres SET creado = ?, visto = ? WHERE canon = ?")->execute([time() - $argv[3] * 86400, time() - $argv[4] * 86400, $argv[2]]);', join(s.datos, 'salas.sqlite'), canon, creado, visto]);
  const libre = async (nombre) => (await s.pedir('nombre-ver', { nombre })).libre;
  await s.pedir('nombre-pedir', { nombre: 'Halcon', llave: L('a') });
  await s.pedir('nombre-pedir', { nombre: 'Puma', llave: L('b') });
  await s.pedir('prog-guardar', { llave: L('b'), dato: 'x', base: '' });
  await s.pedir('nombre-pedir', { nombre: 'Tero', llave: L('c') });
  envejecer('haicon', 6, 6);
  assert.equal(await libre('Halcon'), false);
  // Se probó una vez y nada más: a los 7 días. Con progreso, o si volvió a jugar otro día: a los 45.
  envejecer('haicon', 8, 8);
  envejecer('puma', 44, 44);
  envejecer('tero', 44, 40);
  assert.deepEqual([await libre('Halcon'), await libre('Puma'), await libre('Tero')], [true, false, false]);
  // Mientras no lo pida otro, quien vuelve lo encuentra como estaba.
  assert.equal((await s.pedir('nombre-mio', { llave: L('a') })).nombre, 'Halcon');
  assert.equal(await libre('Halcon'), false);
  envejecer('haicon', 8, 8);
  assert.equal((await s.pedir('nombre-pedir', { nombre: 'HALCÓN', llave: L('d') })).nombre, 'HALCÓN');
  assert.equal((await s.pedir('nombre-mio', { llave: L('a') })).error, 'nadie');
  envejecer('puma', 46, 46);
  assert.equal(await libre('Puma'), true);
});
test('El nombre viaja con el progreso y gana el último elegido', () => {
  const a = { ...vacio(), nom: { n: 'Ana', k: L('a'), at: 5 } },
    b = { ...vacio(), nom: { n: 'Beto', k: L('b'), at: 9 } };
  assert.equal(desempacar(empacar(a)).nom.n, 'Ana');
  assert.equal(fusionar(a, b).nom.n, 'Beto');
  assert.equal(fusionar(b, a).nom.n, 'Beto');
  assert.equal(fusionar(vacio(), a).nom.n, 'Ana');
  assert.equal(fusionar({ ...vacio(), nom: { n: 'x', k: 'mal' } }, vacio()).nom, undefined);
});
