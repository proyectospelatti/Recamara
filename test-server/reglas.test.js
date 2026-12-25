// Quien crea una partida puede limitar el equipo, pero nunca regalar lo que se desbloquea con el rango.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, SECONDARIES } from '../src/shared.js';
import { rangoArma } from '../src/rangos.js';
import { normaPropia, vacias } from '../src/reglas.js';
const { runHall } = await import('../src/sala.js');
const todas = [...new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])];
test('las armas con las que se empieza no se pueden prohibir: siempre queda una que cualquiera tiene', () => {
  const n = normaPropia({ ...vacias(), armas: todas });
  assert.ok(n.armas.length > 0);
  assert.ok(n.armas.every((g) => rangoArma(g, 'permanente') > 1));
  for (const r of ROLES) assert.ok(r.primaries.some((g) => !n.armas.includes(g) && rangoArma(g, 'permanente') <= 1), r.name);
  assert.equal(normaPropia(vacias()), null);
  assert.equal(normaPropia(null), null);
});
test('en una partida propia el rango manda igual, y las reglas elegidas se cumplen', async () => {
  const hall = runHall({ bots: { n: 0, norma: { ...vacias(), granadas: true, vista: 1, armas: todas } }, shut() {} });
  let hola = null;
  hall.socket.onmessage = ({ data }) => typeof data === 'string' && JSON.parse(data).t === 'welcome' && (hola = JSON.parse(data));
  hall.open();
  hall.socket.send(JSON.stringify({ t: 'join', name: 'Nuevo', kit: 0, role: 0, primary: 1, secondary: 15, exp: 0, eq: 'aaaaaaaaaaaa' }));
  await new Promise((r) => setTimeout(r, 60));
  const [c] = hall.match.clients.values();
  assert.equal(hall.match.libro.modo, 'permanente');
  assert.equal(rangoArma(c.p.gun, 'permanente'), 1, 'pidió un arma de rango 11 siendo nuevo');
  assert.equal(c.p.grenades, 0);
  assert.equal(hola.norma.vista, 1);
  hall.socket.close();
});
