// El progreso guardado en nuestro servidor, junto al nombre registrado: es lo que hace que la PC y el celular tengan el
// mismo. Se pide con el secreto del nombre (nombre.js); lo que se guarda es el mismo texto que queda en el equipo.
import { ask } from './salas.js';
let marca = ''; // de qué copia del servidor se partió: si allá hay otra, primero se juntan
export const cuenta = {
  hora: 0, // cuándo quedó guardado por última vez en esta sesión
  async traer(llave) {
    const r = await ask('prog-leer', { llave });
    marca = r.marca;
    return r.dato;
  },
  // Devuelve '' si quedó guardado, o lo que había guardado otro equipo mientras tanto.
  async guardar(llave, dato) {
    const r = await ask('prog-guardar', { llave, dato, base: marca });
    marca = r.marca;
    if (r.otro) return r.otro;
    this.hora = Date.now();
    return '';
  },
  async google(credencial, llave) {
    const r = await ask('google-entrar', { credencial, ...(llave ? { llave } : {}) }, 20000);
    marca = r.marca;
    return r;
  },
};
