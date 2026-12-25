// Cuántos logran entrar a un servidor oficial y cuántos no, y por qué. Solo suma: no viaja ni el nombre, ni un número de
// equipo, ni nada que diga quién es. Sin esto, al que su red no lo deja entrar se va y nunca nos enteramos.
import { ask } from './salas.js';
import { phone } from './anfitrion.js';
const KEY = 'c17.entradas';
const net = () => ({ wifi: 'wifi', ethernet: 'wifi', cellular: 'datos' })[navigator.connection?.type] || 'otra';
// Lo que no se pudo avisar (sin internet) queda anotado y sale con el próximo aviso.
const kept = () => {
  try {
    const l = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(l) ? l.slice(0, 6) : [];
  } catch {
    return [];
  }
};
const keep = (l) => {
  try {
    l.length ? localStorage.setItem(KEY, JSON.stringify(l.slice(-6))) : localStorage.removeItem(KEY);
  } catch {}
};
async function count(what) {
  const all = [...kept(), [what, net()]];
  keep([]);
  for (const [i, [que, red]] of all.entries())
    try {
      await ask('entrada', { que, red, equipo: phone ? 'cel' : 'pc' }, 7000);
    } catch (e) {
      if (e.code === 'red') return keep(all.slice(i));
    }
}
// ¿Se llega al servidor por una página común? Si se llega, lo que cortan es la conexión del juego; si no, el servidor entero.
async function reaches(url) {
  const stop = new AbortController(),
    t = setTimeout(() => stop.abort(), 6000);
  try {
    await fetch(new URL('/', url.replace(/^ws/, 'http')), { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: stop.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}
export const entered = () => void count('entro');
// opened: la conexión llegó a abrirse. late: se cumplió el tiempo. said: el servidor explicó por qué no.
export async function missed(url, { opened, late, said }) {
  await count(late ? 'tiempo' : opened ? (said ? 'rechazo' : 'cortada') : (await reaches(url)) ? 'bloqueado' : 'lejos');
}
