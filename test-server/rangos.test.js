// Curva de rangos, tablas de desbloqueo y equipo permitido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANGOS, GRADOS, PISO, PISO_PARTIDA, MAXIMO, PIEZAS, ARMAS, COSMETICOS, LOGROS, avance, rangoDe, rangoArma, rangoPieza, permitir, desbloqueos, sinTabla, nuevosEntre, porDia, porRepetida, topePartida, FRENOS } from '../src/rangos.js';
import { ZONES, withOption, zoneOf, chosen, blocked } from '../src/armory-data.js';
import { ROLES, SECONDARIES, KIT, cleanKit } from '../src/shared.js';
import { insignia, ficha, emblema } from '../src/insignias.js';

const armar = (o) => Object.entries(o).reduce((k, [zona, op]) => withOption(zoneOf(zona), k, zoneOf(zona).options.findIndex((q) => q.key === op)), 0);
const puesto = (kit, zona) => zoneOf(zona).options[chosen(zoneOf(zona), kit)].key;

test('Entre 30 y 50 rangos, con nombre e insignia propios, y la curva siempre pide más', () => {
  assert.ok(MAXIMO >= 30 && MAXIMO <= 50);
  assert.equal(new Set(RANGOS.map((r) => r.nombre)).size, MAXIMO);
  assert.equal(new Set(RANGOS.map((r) => r.corto)).size, MAXIMO);
  const limpia = (s) => s.replace(/in\d+/g, '').replace(/aria-label="[^"]*"/, '');
  assert.equal(new Set(RANGOS.map((r) => limpia(insignia(r.n)))).size, MAXIMO, 'dibujos distintos');
  assert.equal(new Set(GRADOS.map((r) => limpia(ficha(r.n)))).size, GRADOS.length);
  for (const c of COSMETICOS.filter((q) => q.tipo === 'emblema')) assert.match(emblema(c.id), /^<svg /);
  for (const piso of [PISO, PISO_PARTIDA]) {
    assert.equal(piso[0], 0);
    for (let i = 2; i < piso.length; i++) assert.ok(piso[i] - piso[i - 1] > piso[i - 1] - piso[i - 2], 'escalón ' + i);
  }
  // Una primera partida común (unos 2500) ya sube tres rangos; el último pide cientos de partidas.
  assert.ok(rangoDe(2500) >= 3 && rangoDe(2500) <= 5);
  assert.ok(PISO[MAXIMO - 1] / 3000 > 200);
});
test('Los grados de Liberation: de 10 a 12, la primera mira enseguida y todo cerca de la hora', () => {
  assert.ok(GRADOS.length >= 10 && GRADOS.length <= 12);
  assert.equal(PISO_PARTIDA.length, GRADOS.length);
  const mira = Math.min(...Object.values(PIEZAS.mira).map((q) => q[1]).filter((q) => q > 1));
  // A 60 por minuto (jugar tranquilo) la primera mira cae antes de los 10 minutos.
  assert.ok(PISO_PARTIDA[mira - 1] / 60 < 10);
  // Jugando bien (unos 140 por minuto), todo cerca de la hora.
  assert.ok(PISO_PARTIDA.at(-1) / 140 > 45 && PISO_PARTIDA.at(-1) / 140 < 70);
});
test('avance: dónde está parado, cuánto falta y qué pasa en la cima', () => {
  assert.deepEqual([avance(0).n, avance(0).k, avance(0).falta], [1, 0, PISO[1]]);
  assert.equal(avance(PISO[4]).n, 5);
  assert.equal(avance(PISO[4] - 1).n, 4);
  assert.ok(avance(9e9).tope && avance(9e9).falta === 0 && avance(9e9).k === 1);
  for (const raro of [NaN, -5, undefined, null, 'x', Infinity]) assert.ok(avance(raro).n >= 1);
});
test('Todas las piezas y armas del juego tienen su lugar en las dos tablas', () => {
  assert.deepEqual(sinTabla(), [], 'falta ubicarlas en PIEZAS o ARMAS (rangos.js)');
  for (const z of ZONES) assert.equal(rangoPieza(z.key, z.options[0].key), 1, 'sin accesorio, siempre');
  for (const modo of ['permanente', 'partida']) for (const d of desbloqueos(modo)) assert.ok(d.rango >= 1 && d.rango <= (modo === 'partida' ? 12 : MAXIMO) && d.nombre && d.clase);
  // Una pieza nueva que nadie ubicó no queda regalada.
  assert.ok(rangoPieza('mira', 'inventada') > 1 && rangoPieza('mira', 'inventada', 'partida') > 1);
});
test('El equipo del primer rango es competitivo: cada clase con su arma, y punto rojo y agarre de entrada', () => {
  for (const r of ROLES) assert.ok(r.primaries.some((g) => rangoArma(g) === 1));
  assert.equal(rangoArma(SECONDARIES[0]), 1);
  assert.equal(rangoPieza('mira', 'tubo'), 1);
  assert.equal(rangoPieza('inferior', 'empunadura'), 1);
  // Lo que cambia números de verdad llega temprano: nada de eso queda para los rangos altos.
  for (const [zona, op, n] of [['boca', 'compensador', 6], ['cargador', 'ampliado', 10], ['boca', 'silenciador', 8]]) assert.ok(rangoPieza(zona, op) <= n);
  // En los rangos altos solo quedan adornos.
  assert.ok(desbloqueos().filter((d) => d.rango > 25).every((d) => ['pintura', 'emblema'].includes(d.tipo)));
});
test('Un equipo con piezas bloqueadas pasa a lo más parecido y lo cuenta', () => {
  const kit = armar({ mira: 'x4', boca: 'supmono', lateral: 'laserverde', inferior: 'bipode', cargador: 'ampliado', municion: 'trazadora' }),
    quiere = { role: 0, primary: 1, secondary: 17 };
  const r1 = permitir(kit, quiere, 1);
  assert.deepEqual(['mira', 'boca', 'lateral', 'inferior', 'cargador', 'municion'].map((z) => puesto(r1.kit, z)), ['tubo', 'apagallamas', 'vacio', 'empunadura', 'estandar', 'normal']);
  assert.deepEqual([r1.loadout.primary, r1.loadout.secondary], [0, 4]);
  assert.equal(r1.cambios.length, 8);
  assert.ok(r1.cambios.every((c) => c.de && c.a && c.rango > 1));
  const r6 = permitir(kit, quiere, 12);
  assert.equal(puesto(r6.kit, 'mira'), 'x2', 'de la 4× a la 2×, no a un punto rojo');
  assert.equal(puesto(r6.kit, 'boca'), 'silenciador');
  assert.equal(puesto(r6.kit, 'lateral'), 'laser');
  assert.equal(r6.loadout.primary, 1);
  const todo = permitir(kit, quiere, MAXIMO);
  assert.deepEqual([todo.kit, todo.cambios.length], [cleanKit(kit), 0]);
  assert.deepEqual(permitir(kit, quiere, 1, 'libre').cambios, [], 'en la práctica libre no se toca nada');
  for (const raro of [null, undefined, -1, 'x', 1e12, {}]) assert.ok(permitir(raro, raro, 1).loadout.primary >= 0);
});
test('permitir nunca deja pasar algo de un rango mayor, con cualquier combinación', () => {
  for (const modo of ['permanente', 'partida'])
    for (let n = 1; n <= 12; n += modo === 'partida' ? 1 : 3)
      for (let k = 0; k < 262144; k += 1013) {
        const rol = k % 4,
          r = permitir(k, { role: rol, primary: ROLES[rol].primaries[k % ROLES[rol].primaries.length], secondary: SECONDARIES[k % 4] }, n, modo);
        for (const z of ZONES) assert.ok(rangoPieza(z.key, z.options[chosen(z, r.kit)].key, modo) <= n, modo + n + z.key);
        assert.ok(rangoArma(r.loadout.primary, modo) <= n && rangoArma(r.loadout.secondary, modo) <= n);
        assert.ok(ROLES[rol].primaries.includes(r.loadout.primary));
      }
});
test('Frenos: lo repetido rinde menos, el día tiene techo y la partida también', () => {
  assert.deepEqual([0, 5, 6, 11, 12, 99].map(porRepetida), [1, 1, 0.5, 0.5, 0.2, 0.2]);
  assert.equal(porDia(0, 1000), 1000);
  assert.equal(porDia(FRENOS.dia, 1000), 250);
  assert.equal(porDia(FRENOS.dia - 400, 1000), 400 + 150);
  assert.ok(topePartida(15) < 20000 && topePartida(120) < 125000);
});
test('Los adornos se ganan jugando y nada está a la venta', () => {
  for (const c of COSMETICOS) {
    assert.equal(c.venta, null);
    assert.ok(c.gana?.rango <= MAXIMO || LOGROS.some((l) => l.id === c.gana?.logro), c.id);
  }
  assert.equal(nuevosEntre(1, 4).length, desbloqueos().filter((d) => d.rango > 1 && d.rango <= 4).length);
  assert.ok(blocked && KIT.SUPP === 1 && ARMAS[0][0] === 1);
});
