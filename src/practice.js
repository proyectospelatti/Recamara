import { local } from './practice-local.js';
// La partida de práctica corre en su propio hilo (practica-hilo.js): los bots piensan ahí y la página solo dibuja, que
// en un celular modesto es la diferencia entre ir fluido y a los tirones. Hacia afuera se comporta como un socket.
// Con el panel de desarrollo, o si este equipo no puede abrir el hilo, corre en la página como siempre.
// codigo: el texto del hilo (lo arma build.mjs). mapa: el que cargó la página.
let listo = null;
function abrir(codigo, mapa, por = 0) {
  const texto = 'self.localStorage={getItem:(k)=>k==="c17.map"?' + JSON.stringify(mapa) + ':null,setItem(){}};\n' + codigo;
  let at = '';
  const w = new Worker(por ? 'data:text/javascript;charset=utf-8,' + encodeURIComponent(texto) : (at = URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }))));
  const h = { w, vive: false, falla: false, cuando: () => {} };
  w.onmessage = ({ data }) => {
    if (data !== 'vivo') return;
    h.vive = true;
    if (at) URL.revokeObjectURL(at);
    h.cuando();
  };
  w.onerror = (e) => {
    e.preventDefault?.();
    if (!h.vive) (h.falla = true), h.cuando();
  };
  return h;
}
// Se llama al abrir la pantalla de práctica: mientras se eligen los bots, el hilo ya va levantando el mapa.
export function preparar(codigo, mapa) {
  if (listo || !codigo || typeof Worker === 'undefined') return;
  try {
    listo = abrir(codigo, mapa);
  } catch {}
}
export function practice(devStep, { codigo = '', mapa = 'valle' } = {}) {
  if (!codigo || typeof Worker === 'undefined') return local(devStep);
  let h = null,
    dentro = null, // la de la página, si el hilo no se pudo abrir
    van = 0, // pasos pedidos que todavía no volvieron
    cost = 0,
    intento = 0;
  const socket = {
    readyState: 0,
    practice: true,
    // Con el hilo atrasado se espera: encolar pasos solo sumaría demora.
    get bufferedAmount() {
      return van > 5 ? 1e6 : 0;
    },
    get dev() {
      return dentro?.dev || null;
    },
    get cost() {
      return dentro ? dentro.cost : cost;
    },
    send(text) {
      if (socket.readyState !== 1) return;
      if (dentro) return dentro.send(text);
      if (text.startsWith('{"t":"input"')) van++;
      h.w.postMessage(text);
    },
    close() {
      if (socket.readyState === 3) return;
      socket.readyState = 3;
      if (dentro) dentro.close();
      else h?.w.terminate();
    },
  };
  const abierta = () => {
    if (socket.readyState) return;
    socket.readyState = 1;
    socket.onopen?.();
  };
  const enPagina = () => {
    h = null;
    dentro = local(devStep);
    dentro.onmessage = (e) => socket.readyState === 1 && socket.onmessage?.(e);
    dentro.onopen = abierta;
  };
  const seguir = () => {
    if (socket.readyState === 3) return h?.w.terminate();
    if (h.falla) {
      h.w.terminate();
      return intento++ ? enPagina() : probar(() => abrir(codigo, mapa, 1));
    }
    h.w.onmessage = ({ data }) => {
      if (Array.isArray(data)) return void (data[0] === 'costo' ? (cost = data[1]) : data[0] === 'paso' && (van = Math.max(0, van - 1)));
      if (socket.readyState === 1) socket.onmessage?.({ data });
    };
    // Un error suelto adentro no corta la partida; queda anotado como los demás de la página.
    h.w.onerror = (e) => {
      e.preventDefault?.();
      setTimeout(() => {
        throw Error('práctica: ' + (e.message || 'error'));
      });
    };
    abierta();
  };
  function probar(nuevo) {
    try {
      h = nuevo();
    } catch {
      return enPagina();
    }
    h.cuando = seguir;
    if (h.vive || h.falla) queueMicrotask(seguir);
  }
  const ya = listo;
  listo = null;
  probar(() => ya || abrir(codigo, mapa));
  return socket;
}
