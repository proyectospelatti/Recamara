// Teclas a gusto en PC. El juego sigue preguntando por la tecla de fábrica (KeyW, Space…); acá se traduce la que se
// apretó de verdad. Si se elige una que ya usaba otra acción, se intercambian: nunca queda una acción sin tecla.
const CLAVE = 'c17.teclas';
export const DE_FABRICA = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC', 'KeyZ', 'KeyR', 'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyL', 'KeyN', 'KeyB', 'KeyX', 'KeyE', 'KeyH', 'KeyV', 'KeyF', 'KeyQ', 'KeyM', 'KeyT'];
const TODAS = new Set(DE_FABRICA),
  // Del juego o del navegador: no se pueden elegir.
  VEDADAS = /^(Escape|F\d+|Meta.*|OS.*|ContextMenu|Enter|NumpadEnter|Tab|PrintScreen|Pause|ScrollLock|NumLock|CapsLock)$|^$/;
let elegida = {}; // tecla de fábrica -> tecla elegida
try {
  const g = JSON.parse(globalThis.localStorage?.getItem(CLAVE) || '{}');
  for (const k in g) if (TODAS.has(k) && typeof g[k] === 'string' && !VEDADAS.test(g[k])) elegida[k] = g[k];
  // Guardado a medias o tocado a mano: dos acciones con la misma tecla no sirven.
  if (new Set(DE_FABRICA.map((k) => elegida[k] ?? k)).size !== DE_FABRICA.length) elegida = {};
} catch {}
let vuelta;
const arma = () => (vuelta = new Map(DE_FABRICA.map((k) => [elegida[k] ?? k, k])));
arma();
const guarda = () => {
  arma();
  try {
    globalThis.localStorage?.setItem(CLAVE, JSON.stringify(elegida));
  } catch {}
};
export const deAccion = (k) => elegida[k] ?? k;
// La tecla apretada, dicha como la de fábrica. Una de fábrica que quedó libre no hace nada.
export const traducir = (code) => vuelta.get(code) ?? (TODAS.has(code) ? '' : code);
export const sePuede = (code) => !VEDADAS.test(code);
export const cambiada = () => Object.keys(elegida).length > 0;
export function elegir(accion, code) {
  if (!TODAS.has(accion) || !sePuede(code)) return false;
  const antes = deAccion(accion),
    otra = vuelta.get(code);
  if (otra && otra !== accion) elegida[otra] = antes;
  elegida[accion] = code;
  for (const k in elegida) if (elegida[k] === k) delete elegida[k];
  guarda();
  return true;
}
export function deFabrica() {
  elegida = {};
  guarda();
}
const NOMBRES = { Space: 'Espacio', ShiftLeft: 'Mayús', ShiftRight: 'Mayús der.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl der.', AltLeft: 'Alt', AltRight: 'Alt Gr', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Borrar', Semicolon: 'Ñ', Comma: ',', Period: '.', Slash: '-', Insert: 'Insert', Delete: 'Supr', Home: 'Inicio', End: 'Fin', PageUp: 'Re Pág', PageDown: 'Av Pág', Backquote: '|', IntlBackslash: '<', Minus: "'", Equal: '¿', BracketLeft: '´', BracketRight: '+', Quote: '{', Backslash: '}' };
export const nombre = (code) => NOMBRES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
// Para los carteles del juego: «E  ·  SUBIR».
export const tecla = (accion) => nombre(deAccion(accion)).toUpperCase();
