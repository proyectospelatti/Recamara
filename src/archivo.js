// El progreso en un archivo del programa, para la PC: así no se pierde al borrar los datos del navegador o cambiar
// de navegador. Se escribe entero en un archivo aparte y recién después reemplaza al anterior, que queda de copia.
import { mkdir, readFile, rename, writeFile, copyFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { abrirSello } from './control.js';
const TOPE = 400000;
export const carpeta = () => process.env.C17_PERFIL || (process.platform === 'win32' ? join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'Cota17') : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'cota17'));
const leer = async (name) => {
  try {
    const t = await readFile(join(carpeta(), name), 'utf8');
    return abrirSello(t) ? t : null;
  } catch {
    return null;
  }
};
// Las copias sanas que haya, la más nueva primero.
export const leerPerfil = async () => [...new Set([await leer('progreso.json'), await leer('progreso.copia.json')])].filter(Boolean);
let turno = Promise.resolve(false);
export function guardarPerfil(text) {
  if (typeof text !== 'string' || text.length > TOPE || !abrirSello(text)) return Promise.resolve(false);
  // De a uno por vez: dos guardados juntos no se pisan.
  return (turno = turno.then(async () => {
    try {
      const at = (n) => join(carpeta(), n);
      await mkdir(carpeta(), { recursive: true });
      await writeFile(at('progreso.nuevo.json'), text);
      if (await leer('progreso.json')) await copyFile(at('progreso.json'), at('progreso.copia.json'));
      await rename(at('progreso.nuevo.json'), at('progreso.json'));
      return true;
    } catch {
      return false;
    }
  }));
}
// GET y POST /perfil del programa de la PC. Solo contesta a la página del juego abierta en esta misma máquina.
export async function atenderPerfil(req, res) {
  const host = req.headers.host || '',
    propia = /^(::1|::ffff:127\.|127\.)/.test(req.socket.remoteAddress || '') && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host),
    origen = req.headers.origin,
    sitio = req.headers['sec-fetch-site'];
  if (!propia || (origen && origen !== 'http://' + host) || (sitio && sitio !== 'same-origin' && sitio !== 'none')) return void (res.writeHead(403), res.end());
  const listo = (code, o) => (res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }), res.end(JSON.stringify(o)));
  if (req.method === 'GET') return listo(200, { copias: await leerPerfil() });
  if (req.method !== 'POST') return void (res.writeHead(405, { Allow: 'GET, POST' }), res.end());
  const parts = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > TOPE) return void (res.writeHead(413), res.end(), req.destroy());
    parts.push(part);
  }
  const ok = await guardarPerfil(Buffer.concat(parts).toString('utf8'));
  listo(ok ? 200 : 400, { ok });
}
