// Cuánta gente tiene el juego abierto ahora. Cada tanto avisa «sigo acá» con un número al azar que nace y muere con esta
// apertura: no dice quién es ni sirve para seguirlo. En segundo plano no cuenta. Sin internet, no pasa nada.
import { ask, tell } from './salas.js';
import { pide } from './vieja.js';
const CADA = 40000,
  yo = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 32).toString(32)).join('');
let reloj = 0,
  gente = 0,
  oyente = () => {};
async function late() {
  clearTimeout(reloj);
  if (document.hidden) return;
  try {
    const r = await ask('presente', { yo }, 7000),
      n = r.abiertos;
    pide(r.minima);
    if (Number.isInteger(n) && n >= 0) oyente((gente = n));
  } catch {
    oyente((gente = 0));
  }
  clearTimeout(reloj);
  reloj = setTimeout(late, CADA);
}
export function contarme(f) {
  oyente = f;
  document.addEventListener('visibilitychange', () => (document.hidden ? (clearTimeout(reloj), tell('chau', { yo })) : late()));
  addEventListener('pagehide', () => tell('chau', { yo }));
  setTimeout(late, 1500);
}
export const abiertos = () => gente;
