// Entrar a un servidor oficial aunque la red parpadee: si la conexión no llega a abrirse (un corte de un segundo, el
// teléfono pasando de wifi a datos) se intenta dos veces más antes de rendirse. Vive fuera de enlace.js para no cambiar
// el sello de compatibilidad.
const WAITS = [900, 2200];
export const FAR = 'No se pudo llegar al servidor. Probá cambiando entre wifi y datos, o apagá la VPN o el bloqueador de anuncios.';
// make() abre un intento y devuelve algo que se usa como un WebSocket (dial, de enlace.js).
export function insist(make, onRetry = () => {}, waits = WAITS) {
  let ws,
    tries = 0,
    wait,
    opened = false,
    over = false,
    first = 0; // ms que tardó en fallar el primer intento
  const from = performance.now();
  const out = {
    online: true,
    official: true,
    get readyState() {
      return over ? 3 : opened ? ws.readyState : 0;
    },
    // Llegó a abrirse alguna vez: distingue «no llega» de «lo cortaron».
    get opened() {
      return opened;
    },
    get first() {
      return first;
    },
    get bufferedAmount() {
      return ws.bufferedAmount;
    },
    send: (text) => ws.send(text),
    close() {
      over = true;
      clearTimeout(wait);
      ws.close();
    },
  };
  const go = () => {
    let heard = false;
    ws = make();
    ws.onopen = () => ((opened = true), out.onopen?.());
    ws.onmessage = (e) => ((heard = true), out.onmessage?.(e));
    ws.onclose = (why) => {
      if (over) return;
      first ||= performance.now() - from;
      if (!opened && !heard && tries < waits.length) {
        wait = setTimeout(go, waits[tries++]);
        return onRetry(tries);
      }
      over = true;
      out.onclose?.(opened || heard ? why : FAR);
    };
  };
  go();
  return out;
}
