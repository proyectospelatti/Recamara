// El ajuste automático del celular: reacciona en segundos, no se enoja por un tirón y no sube y baja sin parar.
import test from 'node:test';
import assert from 'node:assert/strict';
const { ajuste } = await import('../src/alivio.js');
// Corre la partida con un equipo de mentira. cuesta(nivel, t): ms por cuadro. parte: cuánto de eso es procesador.
function correr(cuesta, segundos, { nivel = 0, parte = 0.3, tiron = () => 0 } = {}) {
  const a = ajuste(7),
    pasos = [];
  let t = 100;
  a.empieza(t);
  while (t < 100 + segundos) {
    const ms = Math.max(16.7, cuesta(nivel, t)) + tiron(t);
    t += ms / 1000;
    const va = a.cuadro(t, ms * parte, nivel);
    if (va !== nivel) pasos.push([+(t - 100).toFixed(1), (nivel = va)]);
  }
  return { nivel, pasos };
}
test('un teléfono muy lento llega a su nivel en menos de doce segundos', () => {
  const r = correr((n) => 70 - n * 5, 40);
  assert.equal(r.nivel, 7);
  assert.ok(r.pasos.at(-1)[0] < 12, JSON.stringify(r.pasos));
});
test('si no da abasto el procesador, va directo a dibujar menos en vez de solo perder definición', () => {
  const r = correr((n) => (n < 3 ? 45 : 22), 20, { parte: 0.95 });
  assert.deepEqual(r.pasos.map((p) => p[1]), [3]);
});
test('uno que anda bien no pierde calidad, ni por un tirón cada tanto', () => {
  assert.deepEqual(correr(() => 16, 60).pasos, []);
  let ultimo = 0;
  assert.deepEqual(correr(() => 16, 60, { tiron: (t) => (t - ultimo > 5 ? ((ultimo = t), 250) : 0) }).pasos, []);
});
test('cuando sobra, recupera; y si lo recuperado no aguanta, no insiste a cada rato', () => {
  assert.equal(correr(() => 16, 240, { nivel: 5 }).nivel, 0);
  const r = correr((n) => (n < 3 ? 30 : 16), 180, { nivel: 3 });
  assert.ok(r.pasos.length <= 6, JSON.stringify(r.pasos));
});
