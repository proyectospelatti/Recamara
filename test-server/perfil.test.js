// El progreso guardado: anotar, juntar dos copias, datos rotos, código de traspaso y archivo de la PC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { anotar, codigoDe, cumplidos, desempacar, empacar, expDe, fusionar, idNuevo, leerCodigo, sanear, tiene, totales, vacio, TOPE_PARTIDA } from '../src/perfil.js';
import { sellar, abrirSello } from '../src/control.js';
import { FRENOS, PISO } from '../src/rangos.js';

const ficha = (o) => ({ b: 0, c: 0, m: 0, a: 0, t: 0, i: 0, h: 0, l: 0, z: 0, d: 0, v: 0, k: 0, o: 0, s: 0, p: 0, g: 0, w: {}, ...o });
const jugado = (id = idNuevo(), e = 3000, partida = 'aaa') => {
  const p = vacio(id);
  anotar(p, { id: partida, e, s: ficha({ b: 12, c: 3, m: 7, t: 400, i: 90, s: 900, p: 1, g: 1, w: { 0: [10, 350, 80, 3] } }) }, 'valle', '2026-12-24');
  return p;
};

test('Anotar usa el total de la partida: repetir, perder o desordenar avisos no cambia la cuenta', () => {
  const p = vacio();
  assert.equal(anotar(p, { id: 'm1', e: 100 }, 'valle'), 100);
  assert.equal(anotar(p, { id: 'm1', e: 100 }, 'valle'), 0);
  assert.equal(anotar(p, { id: 'm1', e: 450 }, 'valle'), 350);
  assert.equal(anotar(p, { id: 'm1', e: 300 }, 'valle'), 0, 'uno viejo que llega tarde');
  anotar(p, { id: 'm2', e: 50 }, 'valle');
  assert.equal(anotar(p, { id: 'm1', e: 450 }, 'valle'), 0, 'volver a la anterior no la cobra de nuevo');
  assert.equal(expDe(p), 500);
  const s = ficha({ b: 5, t: 60, i: 20, s: 300, w: { 0: [5, 60, 20, 1] } });
  anotar(p, { id: 'm2', e: 50, s }, 'quebrada');
  anotar(p, { id: 'm2', e: 50, s }, 'quebrada');
  const t = totales(p);
  assert.deepEqual([t.bajas, t.tiros, t.aciertos, t.segundos], [5, 60, 20, 300]);
  assert.deepEqual(t.armas[0], [5, 60, 20, 1]);
  assert.deepEqual(t.mapas.quebrada, [0, 0, 300]);
});
test('Topes de la página: ninguna partida da una fortuna, venga de donde venga, y el día rinde menos al pasarse', () => {
  const p = vacio();
  anotar(p, { id: 'x', e: 9e9, s: ficha({ b: 1e9, g: 50, p: 50, t: 1e12 }) }, 'valle', '2026-12-24');
  assert.ok(expDe(p) <= TOPE_PARTIDA);
  const t = totales(p);
  assert.ok(t.ganadas === 1 && t.partidas === 1 && t.bajas <= 1500);
  const q = vacio();
  for (let i = 0; i < 30; i++) anotar(q, { id: 'p' + i, e: 5000 }, 'valle', '2026-12-24');
  assert.equal(expDe(q), FRENOS.dia + (150000 - FRENOS.dia) * FRENOS.pasado);
  anotar(q, { id: 'otro', e: 5000 }, 'valle', '2026-12-25');
  assert.equal(expDe(q), FRENOS.dia + (150000 - FRENOS.dia) * FRENOS.pasado + 5000, 'al otro día, de nuevo entero');
  for (const raro of [null, {}, { id: 5, e: 10 }, { id: 'a', e: 'x' }, { id: 'a', e: -5, s: 7 }, { id: 'a', e: 1, s: { w: { x: 1, 0: 'no' } } }]) assert.doesNotThrow(() => anotar(vacio(), raro, 'valle'));
});
test('Juntar dos equipos no pierde ni duplica experiencia', () => {
  const celu = jugado(idNuevo(), 3000, 'a'),
    pc = jugado(idNuevo(), 1800, 'b');
  const juntos = fusionar(celu, pc);
  assert.equal(expDe(juntos), 4800);
  assert.equal(totales(juntos).bajas, 24);
  assert.equal(juntos.eq, celu.eq, 'cada equipo sigue anotando en su cuenta');
  // Da igual el orden y repetirlo.
  assert.equal(expDe(fusionar(pc, celu)), 4800);
  assert.equal(expDe(fusionar(juntos, pc)), 4800);
  assert.equal(expDe(fusionar(fusionar(juntos, celu), pc)), 4800);
  // Los dos siguen jugando sin conexión después de haberse juntado, y se vuelven a encontrar.
  const pc2 = fusionar(pc, celu);
  anotar(juntos, { id: 'c', e: 500 }, 'valle', '2026-12-24');
  anotar(pc2, { id: 'd', e: 700 }, 'valle', '2026-12-24');
  assert.equal(expDe(fusionar(juntos, pc2)), 4800 + 1200);
  // Una copia vieja de este mismo equipo no baja nada.
  assert.equal(expDe(fusionar(juntos, celu)), 5300);
});
test('Juntar: gana el adorno elegido más nuevo, y los logros se suman', () => {
  const a = jugado(),
    b = jugado();
  a.puesto = { emblema: 'puma', pintura: 'fabrica', at: 50 };
  b.puesto = { emblema: 'faro', pintura: 'monte', at: 90 };
  a.logros.primera = 10;
  b.logros.primera = 5;
  b.logros.bajas100 = 7;
  const j = fusionar(a, b);
  assert.equal(j.puesto.emblema, 'faro');
  assert.deepEqual(j.logros, { primera: 5, bajas100: 7 });
});
test('Datos rotos: nunca lanza y rescata lo que se puede', () => {
  const p = jugado(),
    text = empacar(p);
  assert.deepEqual(desempacar(text), sanear(p));
  for (const roto of ['', '{', 'null', '[]', '{}', text.slice(0, -5), text.replace('3000', '9999'), '{"cota17":1,"r":"x","d":"{}"}', undefined, 42]) assert.equal(desempacar(roto), null);
  for (const raro of [null, 5, 'x', [], {}, { cuentas: 5 }, { cuentas: {} }, { cuentas: { 'MAL ID': {} } }]) assert.equal(sanear(raro), null);
  const s = sanear({ eq: p.eq, cuentas: { [p.eq]: { exp: -5, bajas: 'x', tiros: 1e99, armas: { 0: 'no', zz: [1], 4: [1, 2, 3, 4, 5] }, mapas: 7 } }, puesto: { emblema: 'no-existe' }, logros: { primera: -1, inventado: 5 }, visto: 'x', dia: 3, partidas: 'x' });
  assert.equal(expDe(s), 0);
  assert.deepEqual(s.cuentas[p.eq].armas, { 4: [1, 2, 3, 4] });
  assert.equal(s.puesto.emblema, 'cumbre');
  assert.deepEqual(s.logros, {});
  assert.equal(expDe(fusionar(null, p)), 3000);
  assert.equal(expDe(fusionar('basura', undefined)), 0);
});
test('Código de traspaso: ida y vuelta, y avisa si está mal copiado', () => {
  const p = fusionar(jugado(idNuevo(), 123456 > TOPE_PARTIDA ? 90000 : 123456, 'a'), jugado(idNuevo(), 4321, 'b'));
  cumplidos(p);
  const cod = codigoDe(p),
    r = leerCodigo(cod);
  assert.match(cod, /^C17(-[2-9A-HJ-NP-Z]{1,5})+$/);
  assert.ok(!r.error, r.error);
  assert.deepEqual(totales(r.perfil), totales(p));
  assert.deepEqual(Object.keys(r.perfil.logros), Object.keys(p.logros));
  // Copiado con espacios, saltos o en minúsculas también vale.
  assert.ok(leerCodigo('  ' + cod.toLowerCase().replaceAll('-', ' \n') + ' ').perfil);
  // Traerlo dos veces no suma dos veces.
  const nuevo = vacio();
  assert.equal(expDe(fusionar(fusionar(nuevo, r.perfil), r.perfil)), expDe(p));
  // Cualquier letra cambiada o cortada se nota.
  const abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  for (let i = 4; i < cod.length; i++) {
    if (cod[i] === '-') continue;
    const otra = abc[(abc.indexOf(cod[i]) + 7) % 31];
    assert.ok(leerCodigo(cod.slice(0, i) + otra + cod.slice(i + 1)).error, 'letra ' + i);
  }
  for (const n of [1, 5, 13, 14, 40]) assert.ok(leerCodigo(cod.slice(0, -n)).error);
  for (const raro of ['', null, 'hola', 'C17', 'C17-0000', 'C17-22222-22222-222', 'x'.repeat(5000)]) assert.ok(leerCodigo(raro).error);
  assert.equal(expDe(leerCodigo(codigoDe(vacio())).perfil || vacio()), 0);
});
test('Los adornos se habilitan por rango o por logro', () => {
  const p = vacio();
  assert.ok(tiene(p, 'fabrica') && !tiene(p, 'monte') && !tiene(p, 'relampago') && !tiene(p, 'no-existe'));
  p.cuentas[p.eq].exp = PISO[9];
  p.cuentas[p.eq].cabezas = 100;
  assert.deepEqual(cumplidos(p, 77).map((l) => l.id), ['cabezas100']);
  assert.deepEqual(cumplidos(p), [], 'se avisa una sola vez');
  assert.ok(tiene(p, 'monte') && tiene(p, 'relampago') && !tiene(p, 'cota17'));
});
test('Archivo de la PC: se reemplaza entero, deja copia y rechaza lo dañado', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'c17-'));
  process.env.C17_PERFIL = dir;
  const { leerPerfil, guardarPerfil } = await import('../src/archivo.js');
  assert.deepEqual(await leerPerfil(), []);
  const a = empacar(jugado()),
    b = empacar(jugado());
  assert.ok(await guardarPerfil(a));
  assert.ok(await guardarPerfil(b));
  assert.equal(await guardarPerfil(b.slice(9)), false);
  assert.deepEqual(await leerPerfil(), [b, a]);
  // Se cortó la luz a mitad de camino: queda la copia.
  await writeFile(join(dir, 'progreso.json'), (await readFile(join(dir, 'progreso.json'), 'utf8')).slice(0, 80));
  assert.deepEqual(await leerPerfil(), [a]);
  assert.ok(abrirSello(sellar('{}')) === '{}');
  await rm(dir, { recursive: true });
});
