// Actualización obligatoria: el dueño pone en su panel desde qué versión se puede jugar por internet. Si esta es
// anterior, se avisa al abrir y en cada intento de entrar en línea. Sin internet se sigue jugando igual.
import { VERSION } from './salas.js';
import { $ } from './controls.js';
const mia = Number(VERSION.split('.').pop()) || 0;
let minima = 0,
  dicho = false;
export const vieja = () => minima > mia;
export function pide(n) {
  minima = Number.isInteger(n) && n > 0 ? n : 0;
  if (!vieja()) document.getElementById('vieja')?.remove();
  // Nunca interrumpe una partida empezada: espera a estar en el menú.
  else if (!dicho && $('game').hidden && !$('menu').hidden) (dicho = true), avisar();
}
export function avisar() {
  if (document.getElementById('vieja')) return;
  const app = globalThis.C17Red?.tienda,
    box = document.createElement('section');
  box.id = 'vieja';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'viejaT');
  box.innerHTML =
    '<article><div class="sube" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 15.500V4M7 9l5-5 5 5"/><path class="base" d="M4 15v5h16v-5"/></svg></div>' +
    '<h2 id="viejaT">HAY UNA VERSIÓN NUEVA</h2><p>Para jugar por internet todos tienen que tener la misma versión. ' +
    (app ? 'Actualizá desde Play Store: tu progreso no se pierde.' : 'Bajá la última y volvé a entrar: tu progreso no se pierde.') +
    '</p><p class="cual"><span>TENÉS LA ' + mia + '</span><i></i><b>HACE FALTA LA ' + minima + '</b></p><div class="row">' +
    (app ? '<button type="button" class="cta ir">ACTUALIZAR</button>' : '') +
    '<button type="button" class="no">' + (app ? 'JUGAR SIN INTERNET' : 'ENTENDIDO') + '</button></div></article>';
  document.body.append(box);
  const ir = box.querySelector('.ir'),
    no = box.querySelector('.no');
  if (ir) ir.onclick = () => globalThis.C17Red.tienda();
  no.onclick = () => box.remove();
  (ir || no).focus({ preventScroll: true });
}
