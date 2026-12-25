// Cuántos logran entrar a una partida y cuántos no, y por qué. Lo que sale bien solo se suma. Cuando alguien no puede
// entrar, al panel del dueño le llega qué pasó y con qué nombre de jugador, para poder ayudarlo: sin esto, al que su red
// no lo deja entrar se va y nunca nos enteramos. Está explicado en sitio/privacidad.
import { ask, VERSION, zone } from './salas.js';
import { progreso } from './progreso.js';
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
// El detalle de un intento fallido. Lo que no salió por falta de internet se manda la próxima vez.
const KEY2 = 'c17.fallas';
async function report(one) {
  let all = [];
  try {
    all = JSON.parse(localStorage.getItem(KEY2)) || [];
  } catch {}
  all = [...(Array.isArray(all) ? all : []), one].slice(-5);
  const left = [];
  for (const f of all)
    try {
      await ask('falla', { ...f, hace: Math.max(0, Math.round((Date.now() - f.at) / 1000)) }, 7000);
    } catch (e) {
      if (e.code === 'red') left.push(f);
    }
  try {
    left.length ? localStorage.setItem(KEY2, JSON.stringify(left)) : localStorage.removeItem(KEY2);
  } catch {}
}
// ¿Se llega al servidor por una página común? Si se llega, lo que cortan es la conexión del juego; si no, el servidor
// entero. En la app de Android no se puede saber: ella misma frena las páginas de afuera, y siempre parecía que sí.
async function reaches(url) {
  if (globalThis.C17Red) return false;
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
// url: la del servidor oficial, o nada si era la partida de otro jugador. opened: la conexión llegó a abrirse. late: se
// cumplió el tiempo. said: el servidor explicó por qué no. text: lo que leyó la persona. ms: cuánto tardó en fallar el
// primer intento (al instante: la dirección está bloqueada; varios segundos: nadie contesta).
export async function missed(url, { opened, late, said, text = '', room = '', ms = 0 }) {
  const que = late ? 'tiempo' : opened || !url ? (said ? 'rechazo' : 'cortada') : (await reaches(url)) ? 'bloqueado' : 'lejos';
  if (url) await count(que);
  await report({ at: Date.now(), que, red: net(), equipo: phone ? 'cel' : 'pc', version: VERSION, nombre: progreso.perfil.nom?.n || '', sala: String(room).slice(0, 40), propia: !url, texto: String(text).slice(0, 160), ms: Math.round(ms), pais: zone });
}
// Los arranques anteriores quedaron en la pantalla de carga: se avisa recién ahora, que el juego sí abrió.
export const sinCargar = (n, video) =>
  report({ at: Date.now(), que: 'carga', red: net(), equipo: phone ? 'cel' : 'pc', version: VERSION, nombre: progreso.perfil.nom?.n || '', sala: '', propia: false, texto: (n + ' de seguido · ' + video + ' · ' + (navigator.deviceMemory || '?') + ' GB · Chrome ' + (/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] || '?')).slice(0, 160), ms: 0, pais: zone });
