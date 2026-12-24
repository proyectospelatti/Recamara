// Servidores que arma el dueño: las reglas se cumplen en la partida, y lo que guarda el panel llega al VPS y abre salas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { WebSocket } from 'ws';
import { hayPhp, sitioLocal } from './sitio-local.js';
import { limpiaNorma, cumplir, carteles } from '../src/normas.js';
import { catalogo } from '../herramientas/catalogo.mjs';
import { KIT, ROLES, SECONDARIES, LAUNCHER } from '../src/shared.js';
const { Match } = await import('../src/match.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  tubo = () => ({ readyState: 1, bufferedAmount: 0, l: [], send(d) { if (typeof d === 'string') this.l.push(JSON.parse(d)); }, close() {} });
test('el catálogo del panel está al día', () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL('../sitio/panel/catalogo.json', import.meta.url))), JSON.parse(JSON.stringify(catalogo())), 'corré herramientas/catalogo.mjs');
});
test('una norma mal armada nunca deja a nadie sin arma', () => {
  assert.equal(limpiaNorma({}), null);
  assert.equal(limpiaNorma({ clases: [0, 1, 2, 3], vista: 9, armas: ['x', 99], piezas: ['mira.nada'] }), null);
  const todas = catalogo().armas.map((a) => a.id),
    n = limpiaNorma({ armas: todas });
  assert.deepEqual(n.armas, [LAUNCHER]);
  // Sin ametralladoras no hay clase de apoyo.
  assert.deepEqual(limpiaNorma({ armas: [7, 14] }).clases, [2]);
  assert.deepEqual(carteles(limpiaNorma({ vista: 1, granadas: true })), ['SOLO 1ª PERSONA', 'SIN GRANADAS']);
  const r = cumplir(limpiaNorma({ clases: [3], armas: [0], piezas: ['mira.x4', 'boca.silenciador'] }), KIT.SUPP | 12, { role: 3, primary: 8, secondary: 4 });
  assert.deepEqual([r.loadout.role, r.loadout.primary, r.kit], [0, 1, 0]);
});
test('en la partida: clases, armas, accesorios, granadas, lanzacohetes y vehículos, también para los bots', () => {
  const m = new Match();
  m.setRoom({ n: 8, level: 1, together: false });
  m.setGarage({ tank: 0, jeep: 0 });
  m.setNorma({ clases: [3], armas: [0, 4, LAUNCHER], piezas: ['boca.silenciador', 'mira.x2'], granadas: true });
  const ws = tubo(),
    c = m.join(ws, 'Ana', KIT.SUPP | KIT.SCOPE, { role: 3, primary: 8, secondary: 4 });
  for (let i = 0; i < 120; i++) m.tick();
  assert.ok(ws.l.find((q) => q.t === 'welcome').norma.granadas);
  assert.equal(m.clients.size, 16);
  for (const q of m.clients.values()) {
    assert.ok(q.role !== 3 && ROLES[q.role].primaries.includes(q.primary) && q.primary !== 0, 'clase y arma permitidas');
    assert.ok(SECONDARIES.includes(q.secondary) && q.secondary !== 4);
    assert.equal(q.p.grenades, 0);
    assert.ok(!(q.p.kit & KIT.SUPP) || q.p.kit & (KIT.SV * 3));
  }
  m.setKit(c, KIT.SUPP, { role: 2, primary: 7, secondary: 4 });
  assert.equal(c.role, 2);
  m.changeGun(c, LAUNCHER);
  assert.notEqual(c.p.gun, LAUNCHER, 'el lanzacohetes no sale');
  assert.ok(m.vehicles.some((v) => v.absent) && m.vehicles.some((v) => !v.absent));
});
test('del panel al servidor: crear, configurar y eliminar', { skip: !hayPhp && 'no hay PHP en esta máquina', timeout: 90000 }, async (t) => {
  const KEY = 'k'.repeat(64),
    s = await sitioLocal({ ajustes: "['oficial' => '" + KEY + "']" }),
    { start } = await import('../servidor/oficial.mjs'),
    o = start({ PUERTO: '0', SALAS: 'valle:4:0:8,quebrada:4:0:8', SITIO: s.base, CLAVE: KEY, CADA: '300' });
  t.after(async () => (await o.stop(), s.cerrar()));
  const port = await o.ready,
    until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await wait(100); assert.ok(f()); };
  await until(() => o.rooms.size === 2 && [...o.rooms.values()].every((r) => r.info));
  writeFileSync(s.datos + '/alta.txt', createHash('sha256').update('llave').digest('hex'));
  const web = s.base.replace('salas/api.php', 'panel/');
  let jar = '';
  const go = async (path, q = {}) => {
    const r = await fetch(web + path, { redirect: 'manual', ...q, headers: { ...(jar ? { Cookie: jar } : {}), ...q.headers } });
    jar = r.headers.get('set-cookie')?.match(/c17dueno=[^;]+/)?.[0] || jar;
    return r;
  };
  let html = await (await go('?alta=llave')).text();
  await go('', { method: 'POST', body: new URLSearchParams({ ficha: html.match(/name="ficha" value="(\w+)"/)[1], alta: 'llave', nueva: 'una-de-prueba' }) });
  html = await (await go('')).text();
  const act = async (m) => (await go('?acto', { method: 'POST', body: JSON.stringify(m), headers: { 'X-Ficha': html.match(/data-ficha="(\w+)"/)[1] } })).json(),
    ver = async () => (await (await go('?datos')).json()).servidores,
    nuevo = { id: '', nombre: 'Solo pistolas <b>', mapa: 'valle', modo: 'bandos', tropas: 0, nivel: 1, tope: 12, vehiculos: ['tank', 'raro'], norma: { vista: 1, clases: [], armas: [], piezas: ['mira.x4'], granadas: true } };
  assert.deepEqual((await ver()).map((c) => c.id), ['valle1', 'quebrada1', 'istmo1']);
  for (const mala of [{ ...nuevo, nombre: 'x' }, { ...nuevo, mapa: 'luna' }, { ...nuevo, norma: { ...nuevo.norma, clases: [0, 1, 2, 3] } }, { ...nuevo, norma: { ...nuevo.norma, armas: [4, 15, 16, 17] } }]) assert.ok((await act({ acto: 'guardar', servidor: mala })).error);
  // Alguien juega en Valle: que se cree otro servidor no lo toca.
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/valle1');
  await new Promise((r) => ws.on('open', r));
  for (const id of ['quebrada1', 'istmo1']) assert.equal((await act({ acto: 'eliminar', id })).ok, true);
  assert.equal((await act({ acto: 'guardar', servidor: nuevo })).ok, true);
  const id = (await ver()).at(-1).id;
  await until(() => o.rooms.has(id) && o.rooms.get(id).info && !o.rooms.has('quebrada1') && !o.rooms.has('istmo1'));
  await wait(700);
  const r = (await s.pedir('listar', { sello: '301541dee0' })).oficiales.find((q) => q.id.endsWith(id));
  assert.deepEqual([r.nombre, r.modo, r.tope, r.reglas], ['Solo pistolas', 'personas', 12, ['VEHÍCULOS LIMITADOS', 'SOLO 1ª PERSONA', 'ACCESORIOS LIMITADOS', 'SIN GRANADAS']]);
  // Cambiarlo lo reinicia con lo nuevo.
  assert.equal((await act({ acto: 'guardar', servidor: { ...nuevo, id, nombre: 'Otro nombre' } })).ok, true);
  await until(() => o.rooms.get(id)?.name === 'Otro nombre' && o.rooms.get(id).info);
  for (let i = 0; i < 3; i++) await act({ acto: 'guardar', servidor: { ...nuevo, nombre: 'Lleno ' + i } });
  assert.match((await act({ acto: 'guardar', servidor: nuevo })).error, /aguanta 5/);
});
