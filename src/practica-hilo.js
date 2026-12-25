// La práctica en su propio hilo: acá corre la partida entera (bots, balas, vehículos) y la página solo dibuja.
// build.mjs lo arma aparte y viaja como texto dentro del juego; quien lo abre es practice.js.
import { local } from './practice-local.js';
const sala = local();
let pasos = 0;
sala.onmessage = ({ data }) => {
  if (typeof data === 'string') return self.postMessage(data);
  // Los estados son binarios: se copia solo su parte y se entrega sin volver a copiar.
  const b = data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data;
  self.postMessage(b, [b]);
};
sala.onopen = () => self.postMessage('vivo');
self.onmessage = ({ data }) => {
  const paso = data.startsWith('{"t":"input"');
  try {
    sala.send(data);
  } finally {
    if (paso) {
      self.postMessage(['paso']);
      if (++pasos % 30 === 0) self.postMessage(['costo', sala.cost]);
    }
  }
};
