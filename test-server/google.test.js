// Entrar con Google: una cuenta por persona, la misma en todos los equipos, y ninguna credencial falsa pasa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hayPhp, sitioLocal } from './sitio-local.js';
import { anotar, desempacar, empacar, expDe, vacio } from '../src/perfil.js';
const AUD = /GOOGLE_ID = '([^']+)'/.exec(readFileSync(new URL('../sitio/salas/_base.php', import.meta.url), 'utf8'))[1],
  b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
test('Entrar con Google', { skip: !hayPhp && 'no hay PHP en esta máquina' }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'c17-goo-')),
    par = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }),
    buena = par(),
    ajena = par();
  writeFileSync(join(dir, 'claves.json'), JSON.stringify({ uno: buena.publicKey }));
  const s = await sitioLocal({ ajustes: "['oficial' => '" + 'k'.repeat(64) + "', 'google_claves' => '" + join(dir, 'claves.json') + "']" });
  t.after(() => (s.cerrar(), rmSync(dir, { recursive: true, force: true })));
  const ya = Math.floor(Date.now() / 1000),
    cred = (mas = {}, clave = buena.privateKey, cab = {}) => {
      const x = b64({ alg: 'RS256', kid: 'uno', ...cab }) + '.' + b64({ iss: 'https://accounts.google.com', aud: AUD, sub: '10987654321', email: 'persona@ejemplo.com', iat: ya, exp: ya + 3600, ...mas });
      return x + '.' + createSign('RSA-SHA256').update(x).sign(clave).toString('base64url');
    },
    entra = (credencial, llave) => s.pedir('google-entrar', { credencial, ...(llave ? { llave } : {}) }),
    A = 'a'.repeat(32);
  await t.test('nada falso pasa', async () => {
    const x = cred().split('.');
    for (const c of ['', 'a.b.c', cred({}, ajena.privateKey), cred({ aud: 'otra' }), cred({ iss: 'https://malo.com' }), cred({ exp: ya - 600 }), cred({ sub: '' }), cred({}, buena.privateKey, { alg: 'none' }), cred({}, buena.privateKey, { kid: 'dos' }), x[0] + '.' + b64({ iss: 'https://accounts.google.com', aud: AUD, sub: '1111111', exp: ya + 3600 }) + '.' + x[2]])
      assert.equal((await entra(c)).error, 'google');
  });
  await t.test('el celular une su cuenta y la PC la encuentra con nombre y progreso', async () => {
    const p = vacio('celular00001');
    anotar(p, { id: 'partida1', e: 700 }, 'valle');
    await s.pedir('nombre-pedir', { nombre: 'Lucas', llave: A });
    await s.pedir('prog-guardar', { llave: A, dato: empacar(p), base: '' });
    assert.equal((await entra(cred(), A)).llave, A);
    const pc = await entra(cred(), 'b'.repeat(32));
    assert.deepEqual([pc.ajena, pc.llave, pc.nombre, expDe(desempacar(pc.dato))], [false, A, 'Lucas', 700]);
    assert.ok(pc.pase);
  });
  await t.test('otra persona en el mismo equipo no se lleva esa cuenta', async () => {
    const r = await entra(cred({ sub: '222222222' }), A);
    assert.notEqual(r.llave, A);
    assert.match(r.llave, /^[a-f0-9]{32}$/);
    assert.deepEqual([r.ajena, r.nombre, r.dato], [true, '', '']);
    assert.equal((await entra(cred({ sub: '222222222' }))).llave, r.llave);
  });
  await t.test('no queda ni el correo, ni el número de cuenta, ni el secreto', () => {
    const crudo = readdirSync(s.datos).filter((f) => f.startsWith('salas.sqlite')).map((f) => readFileSync(s.datos + '/' + f, 'latin1')).join('');
    for (const x of ['persona@ejemplo', '10987654321', A]) assert.ok(!crudo.includes(x), x);
  });
  await t.test('borrar la cuenta borra también la unión con Google', async () => {
    await s.pedir('nombre-soltar', { llave: A });
    assert.notEqual((await entra(cred())).llave, A);
  });
});
