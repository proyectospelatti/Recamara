// El progreso guardado con el nombre: el mismo en la PC y en el celular, sin que un equipo le pise lo suyo al otro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hayPhp, sitioLocal } from './sitio-local.js';
import { anotar, desempacar, empacar, expDe, fusionar, vacio } from '../src/perfil.js';
test('La cuenta en varios equipos', { skip: !hayPhp && 'no hay PHP en esta máquina' }, async (t) => {
  const s = await sitioLocal({ ajustes: "['oficial' => '" + 'k'.repeat(64) + "']" }),
    A = 'a'.repeat(32),
    { pedir } = s;
  t.after(() => s.cerrar());
  const jugar = (eq, exp) => {
    const p = vacio(eq);
    anotar(p, { id: 'partida' + eq, e: exp }, 'valle');
    return p;
  };
  const celu = jugar('celular00001', 900),
    pc = jugar('computadora1', 500);
  let marca = '';
  await t.test('sin nombre registrado no se guarda nada', async () => {
    assert.equal((await pedir('prog-guardar', { llave: A, dato: empacar(celu), base: '' })).error, 'nadie');
    assert.equal((await pedir('prog-leer', { llave: A })).error, 'nadie');
    assert.equal((await pedir('vinculo-crear', { llave: A })).error, 'nadie');
  });
  await t.test('el celular guarda, y al volver a leer está igual', async () => {
    await pedir('nombre-pedir', { nombre: 'Lucas', llave: A });
    assert.deepEqual([(await pedir('prog-leer', { llave: A })).dato, (await pedir('prog-leer', { llave: A })).marca], ['', '']);
    const r = await pedir('prog-guardar', { llave: A, dato: empacar(celu), base: '' });
    assert.match(r.marca, /^[a-f0-9]{16}$/);
    marca = r.marca;
    assert.equal((await pedir('prog-leer', { llave: A })).dato, empacar(celu));
  });
  await t.test('la PC no lo pisa: recibe lo que hay, junta y recién ahí queda la suma de los dos', async () => {
    const r = await pedir('prog-guardar', { llave: A, dato: empacar(pc), base: '' });
    assert.ok(r.otro);
    const los2 = fusionar(pc, desempacar(r.otro));
    assert.equal(expDe(los2), expDe(celu) + expDe(pc));
    assert.equal((await pedir('prog-guardar', { llave: A, dato: empacar(los2), base: r.marca })).otro, undefined);
    // El celular todavía tenía la marca vieja: tampoco pisa.
    const c = await pedir('prog-guardar', { llave: A, dato: empacar(celu), base: marca });
    assert.equal(expDe(fusionar(celu, desempacar(c.otro))), expDe(los2));
  });
  await t.test('el código de otro equipo sirve una vez y trae cuenta y progreso', async () => {
    const { codigo } = await pedir('vinculo-crear', { llave: A });
    assert.match(codigo, /^[a-z2-9]{8}$/);
    const crudo = readdirSync(s.datos).filter((f) => f.startsWith('salas.sqlite')).map((f) => readFileSync(s.datos + '/' + f, 'latin1')).join('');
    assert.ok(!crudo.includes(codigo) && !crudo.includes(A), 'ni el código ni el secreto quedan en la base');
    const r = await pedir('vinculo-usar', { codigo });
    assert.deepEqual([r.llave, r.nombre], [A, 'Lucas']);
    assert.equal(expDe(desempacar(r.dato)), expDe(celu) + expDe(pc));
    assert.equal((await pedir('vinculo-usar', { codigo })).error, 'codigo');
    // Pedir uno nuevo anula el anterior.
    const uno = (await pedir('vinculo-crear', { llave: A })).codigo;
    await pedir('vinculo-crear', { llave: A });
    assert.equal((await pedir('vinculo-usar', { codigo: uno })).error, 'codigo');
  });
  await t.test('basura, y probar códigos al azar, se frena', async () => {
    for (const dato of ['', 1, null, 'x'.repeat(40001)]) assert.equal((await pedir('prog-guardar', { llave: A, dato })).http, 400);
    let ultimo;
    for (let i = 0; i < 14; i++) ultimo = await pedir('vinculo-usar', { codigo: 'zzzzzzz' + (2 + (i % 8)) });
    assert.equal(ultimo.http, 429);
  });
  await t.test('borrar el nombre borra también el progreso guardado', async () => {
    await pedir('nombre-soltar', { llave: A });
    await pedir('nombre-pedir', { nombre: 'Lucas', llave: A });
    assert.equal((await pedir('prog-leer', { llave: A })).dato, '');
  });
});
