import test from 'node:test';
import assert from 'node:assert/strict';
import { insist, FAR } from '../src/insistir.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const line = (plan) => {
  const made = [];
  return { made, make: () => { const s = { readyState: 0, bufferedAmount: 0, sent: [], send(t) { this.sent.push(t); }, close() { this.readyState = 3; } }, ok = plan[made.length]; made.push(s);
    setTimeout(() => (ok ? ((s.readyState = 1), s.onopen()) : ((s.readyState = 3), s.onclose('x'))), 2); return s; } };
};
test('insiste si no abre, y entra al tercer intento', async () => {
  const l = line([0, 0, 1]), seen = [];
  let open = 0;
  const s = insist(l.make, (n) => seen.push(n), [3, 3]);
  s.onopen = () => open++;
  s.onclose = () => assert.fail('no debía cerrarse');
  await wait(60);
  assert.deepEqual([l.made.length, seen, open, s.readyState], [3, [1, 2], 1, 1]);
  s.send('a');
  assert.deepEqual(l.made[2].sent, ['a']);
});
test('se rinde una sola vez, con un consejo; y si ya estaba adentro no reintenta', async () => {
  const l = line([0, 0, 0]), ends = [];
  const s = insist(l.make, undefined, [3, 3]);
  s.onclose = (w) => ends.push(w);
  await wait(60);
  assert.deepEqual([l.made.length, ends, s.readyState], [3, [FAR], 3]);
  const k = line([1]), cut = [];
  const q = insist(k.make, undefined, [3, 3]);
  q.onclose = (w) => cut.push(w);
  await wait(20);
  k.made[0].onclose('Se cortó');
  await wait(20);
  assert.deepEqual([k.made.length, cut], [1, ['Se cortó']]);
});
test('cancelar mientras espera corta los reintentos', async () => {
  const l = line([0, 0, 0]), s = insist(l.make, undefined, [30, 30]);
  s.onclose = () => assert.fail('cancelado: no avisa');
  await wait(10);
  s.close();
  await wait(60);
  assert.equal(l.made.length, 1);
});
