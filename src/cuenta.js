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
  codigo: (llave) => ask('vinculo-crear', { llave }),
  async usar(codigo) {
    const r = await ask('vinculo-usar', { codigo });
    marca = r.marca;
    return r;
  },
  // Lo que escribió la persona, en limpio. '' si no puede ser un código.
  limpio(t) {
    const c = String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return /^[a-z2-9]{8}$/.test(c) ? c : '';
  },
};
