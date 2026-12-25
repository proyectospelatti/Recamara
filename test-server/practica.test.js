// La práctica en su propio hilo se comporta como un socket, y si el hilo no abre sigue en la página.
import test from 'node:test';
import assert from 'node:assert/strict';
const { practice } = await import('../src/practice.js');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const paso = JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, f: 0, s: 0 });
class Hilo {
  static todos = [];
  constructor(at) {
    this.at = at;
    this.recibido = [];
    Hilo.todos.push(this);
    queueMicrotask(() => (Hilo.falla-- > 0 ? this.onerror({ message: 'bloqueado' }) : this.onmessage({ data: 'vivo' })));
  }
  postMessage(d) {
    this.recibido.push(d);
  }
  terminate() {
    this.cerrado = true;
  }
}
const con = async (falla, fn) => {
  Hilo.falla = falla;
  Hilo.todos = [];
  globalThis.Worker = Hilo;
  const crear = URL.createObjectURL;
  URL.createObjectURL = () => 'blob:prueba';
  try {
    await fn();
  } finally {
    delete globalThis.Worker;
    URL.createObjectURL = crear;
  }
};
test('la partida va al hilo y vuelve; si se atrasa, se deja de pedirle pasos', () =>
  con(0, async () => {
    const s = practice(null, { codigo: '0', mapa: 'valle' }),
      llego = [];
    let abierta = 0;
    s.onopen = () => abierta++;
    s.onmessage = (e) => llego.push(e.data);
    await espera(5);
    const [w] = Hilo.todos;
    assert.equal(abierta, 1);
    assert.equal(s.dev, null);
    for (let i = 0; i < 6; i++) s.send(paso);
    assert.equal(w.recibido.length, 6);
    assert.ok(s.bufferedAmount > 60000, 'seis pasos sin contestar: no se piden más');
    w.onmessage({ data: ['paso'] });
    w.onmessage({ data: ['costo', 3.5] });
    w.onmessage({ data: '{"t":"pong"}' });
    assert.equal(s.bufferedAmount, 0);
    assert.equal(s.cost, 3.5);
    assert.deepEqual(llego, ['{"t":"pong"}'], 'los avisos internos no llegan al juego');
    s.close();
    assert.ok(w.cerrado);
    w.onmessage({ data: 'tarde' });
    assert.equal(llego.length, 1);
  }));
test('si el equipo no deja abrir el hilo, prueba de otra forma y después corre en la página', () =>
  con(2, async () => {
    const s = practice(null, { codigo: '0', mapa: 'valle' }),
      tipos = new Set();
    s.onmessage = (e) => tipos.add(typeof e.data === 'string' ? JSON.parse(e.data).t : 'estado');
    s.onopen = () => s.send(JSON.stringify({ t: 'join', name: 'Prueba', kit: 0 }));
    await espera(30);
    assert.equal(Hilo.todos.length, 2);
    assert.match(Hilo.todos[1].at, /^data:text\/javascript/);
    s.send(paso);
    await espera(5);
    assert.ok(tipos.has('welcome') && tipos.has('estado'), [...tipos].join());
    assert.equal(s.bufferedAmount, 0);
    s.close();
  }));
