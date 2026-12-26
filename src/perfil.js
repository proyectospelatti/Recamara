// El perfil guardado: experiencia y estadísticas de siempre. Pura lógica (también corre en Node): forma,
// limpieza de datos rotos, fusión de dos copias y código para llevarlo a otro equipo.
//
// Cada equipo (celular o PC) anota solo en su propia cuenta, y esas cuentas nunca bajan. El total es la suma de
// todas. Por eso juntar dos copias es siempre quedarse, cuenta por cuenta, con la más alta: no se pierde lo que se
// jugó en ninguno de los dos, ni se suma dos veces al juntar de nuevo lo mismo.
import { resumen, sellar, abrirSello } from './control.js';
import { EXP_MAX, LOGROS, cosmetico, limpiaExp, porDia, rangoDe } from './rangos.js';
export const VERSION = 1;
// Totales de una cuenta. segundos: tiempo jugado; curado: vida devuelta a compañeros.
export const TOTALES = ['exp', 'segundos', 'partidas', 'ganadas', 'bajas', 'cabezas', 'muertes', 'asistencias', 'tiros', 'aciertos', 'curado', 'levantados', 'capturas', 'defensas', 'vehiculos', 'entregas', 'construidos'];
// Cómo se llama cada uno en la ficha que manda el servidor (libro.js).
const FICHA = { b: 'bajas', c: 'cabezas', m: 'muertes', a: 'asistencias', t: 'tiros', i: 'aciertos', h: 'curado', l: 'levantados', z: 'capturas', d: 'defensas', v: 'vehiculos', k: 'entregas', o: 'construidos', s: 'segundos', p: 'partidas', g: 'ganadas' };
export const MAPAS = ['valle', 'quebrada', 'istmo', 'ceniza'];
const entero = (v, top = 1e9) => (Number.isFinite(+v) && +v > 0 ? Math.min(top, Math.floor(+v)) : 0);
const idOk = (s) => typeof s === 'string' && /^[a-z0-9]{8,24}$/.test(s);
export function idNuevo(azar = globalThis.crypto) {
  const b = new Uint8Array(12);
  if (azar?.getRandomValues) azar.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.random() * 256;
  return [...b].map((v) => (v % 36).toString(36)).join('');
}
const cuentaVacia = () => ({ ...Object.fromEntries(TOTALES.map((k) => [k, 0])), armas: {}, mapas: {} });
export const vacio = (eq = idNuevo()) => ({ v: VERSION, eq, cuentas: { [eq]: cuentaVacia() }, puesto: { emblema: 'cumbre', pintura: 'fabrica', at: 0 }, dia: { d: '', exp: 0 }, partidas: [], visto: 1, logros: {}, tiene: {} });

// Cualquier cosa → una cuenta sana.
function cuentaSana(q) {
  const c = cuentaVacia();
  if (!q || typeof q !== 'object') return c;
  for (const k of TOTALES) c[k] = entero(q[k], k === 'exp' ? EXP_MAX : 1e9);
  c.aciertos = Math.min(c.aciertos, c.tiros || c.aciertos);
  if (q.armas && typeof q.armas === 'object')
    for (const [g, a] of Object.entries(q.armas)) if (/^\d{1,2}$/.test(g) && Array.isArray(a)) c.armas[+g] = [0, 1, 2, 3].map((i) => entero(a[i]));
  if (q.mapas && typeof q.mapas === 'object')
    for (const [m, a] of Object.entries(q.mapas)) if (/^[a-z]{3,12}$/.test(m) && Array.isArray(a)) c.mapas[m] = [0, 1, 2].map((i) => entero(a[i]));
  return c;
}
// Nombre de jugador y el secreto que prueba que es suyo (nombre.js).
const nombreSano = (q) => (typeof q?.n === 'string' && q.n && q.n.length <= 16 && /^[a-f0-9]{32}$/.test(q.k) ? { n: q.n, k: q.k, at: entero(q.at, 4e12) } : null);
// Un perfil leído de cualquier lado: devuelve uno entero y sano, o null si no se puede rescatar nada.
export function sanear(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  // De una versión más nueva del juego: no se toca lo que no se entiende, pero lo conocido sirve igual.
  const eq = idOk(p.eq) ? p.eq : idNuevo(),
    out = vacio(eq);
  let algo = false;
  if (p.cuentas && typeof p.cuentas === 'object')
    for (const [id, c] of Object.entries(p.cuentas).slice(0, 300)) if (idOk(id) && c && typeof c === 'object') (out.cuentas[id] = cuentaSana(c)), (algo = true);
  if (!algo) return null;
  const e = p.puesto || {};
  out.puesto = { emblema: cosmetico(e.emblema)?.tipo === 'emblema' ? e.emblema : 'cumbre', pintura: cosmetico(e.pintura)?.tipo === 'pintura' ? e.pintura : 'fabrica', at: entero(e.at, 4e12) };
  if (typeof p.dia?.d === 'string') out.dia = { d: p.dia.d.slice(0, 10), exp: entero(p.dia.exp, EXP_MAX) };
  if (Array.isArray(p.partidas)) out.partidas = p.partidas.filter((q) => typeof q?.id === 'string').slice(0, RECIENTES).map((q) => ({ id: q.id.slice(0, 40), e: entero(q.e, EXP_MAX), s: q.s && typeof q.s === 'object' ? q.s : {} }));
  if (nombreSano(p.nom)) out.nom = nombreSano(p.nom);
  out.visto = Math.max(1, entero(p.visto, 99));
  for (const l of LOGROS) if (entero(p.logros?.[l.id], 4e12)) out.logros[l.id] = entero(p.logros[l.id], 4e12);
  // Reservado para adornos que no se ganan jugando. Hoy nadie escribe acá: solo se conserva si viene.
  if (p.tiene && typeof p.tiene === 'object') for (const [id, at] of Object.entries(p.tiene).slice(0, 500)) if (cosmetico(id) && entero(at, 4e12)) out.tiene[id] = entero(at, 4e12);
  return out;
}
const mayor = (a, b) => {
  const out = cuentaVacia();
  for (const k of TOTALES) out[k] = Math.max(a[k], b[k]);
  for (const f of ['armas', 'mapas']) for (const k of new Set([...Object.keys(a[f]), ...Object.keys(b[f])])) out[f][k] = (a[f][k] || b[f][k]).map((_, i) => Math.max(a[f][k]?.[i] || 0, b[f][k]?.[i] || 0));
  return out;
};
// Junta dos copias (la de acá y la de la nube, o la de un código). Da lo mismo el orden y repetirlo.
export function fusionar(mio, otro) {
  const a = sanear(mio),
    b = sanear(otro);
  if (!a || !b) return a || b || vacio();
  const out = { ...a, cuentas: { ...a.cuentas } };
  for (const [id, c] of Object.entries(b.cuentas)) out.cuentas[id] = out.cuentas[id] ? mayor(out.cuentas[id], c) : c;
  if (b.puesto.at > a.puesto.at) out.puesto = b.puesto;
  if (b.dia.d > a.dia.d) out.dia = b.dia;
  else if (b.dia.d === a.dia.d) out.dia = { d: a.dia.d, exp: Math.max(a.dia.exp, b.dia.exp) };
  // El nombre registrado viaja con el progreso: vale el último que se eligió.
  if (b.nom && b.nom.at > (a.nom?.at || 0)) out.nom = b.nom;
  out.visto = Math.max(a.visto, b.visto);
  const primero = (x, y) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, Math.min(x[k] || Infinity, y[k] || Infinity)]));
  out.logros = primero(a.logros, b.logros);
  out.tiene = primero(a.tiene, b.tiene);
  return out;
}
// Suma de todas las cuentas.
export function totales(p) {
  const out = cuentaVacia();
  for (const c of Object.values(p.cuentas)) {
    for (const k of TOTALES) out[k] += c[k];
    for (const f of ['armas', 'mapas']) for (const [k, a] of Object.entries(c[f])) out[f][k] = a.map((v, i) => v + (out[f][k]?.[i] || 0));
  }
  out.exp = Math.min(EXP_MAX, out.exp);
  return out;
}
export const expDe = (p) => limpiaExp(Object.values(p.cuentas).reduce((a, c) => a + c.exp, 0));
export const hoy = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

// Anota lo que avisó el servidor. m: { id, e, s, mapa }: e y s son los totales de ESA partida, no lo nuevo: así un
// aviso repetido, perdido o una reconexión no suman de más ni de menos. Devuelve cuánta experiencia entró.
export function anotar(p, m, mapa, fecha = hoy()) {
  if (typeof m?.id !== 'string' || !m.id) return 0;
  const id = m.id.slice(0, 40);
  let u = p.partidas.find((q) => q.id === id);
  if (!u) p.partidas = [(u = { id, e: 0, s: {} }), ...p.partidas].slice(0, RECIENTES);
  const c = (p.cuentas[p.eq] ??= cuentaVacia()),
    // Lo más que puede dar una partida, venga de donde venga.
    e = Math.min(entero(m.e, EXP_MAX), TOPE_PARTIDA),
    gana = Math.max(0, e - u.e);
  if (p.dia.d !== fecha) p.dia = { d: fecha, exp: 0 };
  const entra = porDia(p.dia.exp, gana);
  if (gana) (u.e = e), (p.dia.exp += gana), (c.exp = Math.min(EXP_MAX, c.exp + entra));
  if (m.s && typeof m.s === 'object') {
    const era = u.s,
      dif = (k, top) => Math.min(top, Math.max(0, entero(m.s[k]) - entero(era[k]))),
      won = dif('g', 1),
      done = dif('p', 1),
      secs = dif('s', 9000);
    for (const [k, name] of Object.entries(FICHA)) c[name] += k === 'g' ? won : k === 'p' ? done : k === 's' ? secs : dif(k, k === 't' || k === 'i' || k === 'h' ? 60000 : 1500);
    for (const [g, a] of Object.entries(m.s.w || {})) {
      if (!/^\d{1,2}$/.test(g) || !Array.isArray(a)) continue;
      const mine = (c.armas[g] ??= [0, 0, 0, 0]);
      for (let i = 0; i < 4; i++) mine[i] += Math.min(60000, Math.max(0, entero(a[i]) - entero(era.w?.[g]?.[i])));
    }
    if (MAPAS.includes(mapa) && (won || done || secs)) {
      const q = (c.mapas[mapa] ??= [0, 0, 0]);
      (q[0] += done), (q[1] += won), (q[2] += secs);
    }
    u.s = JSON.parse(JSON.stringify(m.s));
  }
  return entra;
}
const RECIENTES = 12; // partidas de las que se recuerda cuánto ya se anotó, por si se vuelve a entrar
export const TOPE_PARTIDA = 125000; // más de dos horas al máximo ritmo que permite el servidor
// Logros recién cumplidos: los marca y los devuelve.
export function cumplidos(p, ahora = Date.now()) {
  const t = totales(p);
  return LOGROS.filter((l) => !p.logros[l.id] && t[l.de[0]] >= l.de[1] && (p.logros[l.id] = ahora));
}
// ¿Tiene este adorno? Por rango, por logro o (más adelante) porque está en p.tiene.
export function tiene(p, id) {
  const c = cosmetico(id);
  if (!c) return false;
  if (p.tiene[id]) return true;
  if (c.gana?.rango) return rangoDe(expDe(p)) >= c.gana.rango;
  return !!(c.gana?.logro && p.logros[c.gana.logro]);
}

// ---------- Guardado con control ----------
export const empacar = (p) => sellar(JSON.stringify(p), VERSION);
// Lee lo empacado. Null si está roto o no es de este juego.
export function desempacar(text) {
  try {
    return sanear(JSON.parse(abrirSello(text)));
  } catch {
    return null;
  }
}
const enc = new TextEncoder(),
  dec = new TextDecoder();

// ---------- Código para llevar el progreso a otro equipo ----------
// Letras y números sin los que se confunden (0 y O, 1 I y L). Adentro van las cuentas en bytes y, al final, el control.
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 31 signos
export function codigoDe(p) {
  const out = [VERSION],
    num = (v) => {
      v = Math.floor(v);
      while (v > 127) out.push((v % 128) | 128), (v = Math.floor(v / 128));
      out.push(v);
    },
    str = (s) => {
      const b = enc.encode(s);
      out.push(b.length, ...b);
    };
  // Las cuentas de otros equipos que quedaron vacías no viajan.
  const list = Object.entries(p.cuentas).filter(([, c]) => c.exp || c.segundos || c.bajas);
  num(list.length);
  for (const [id, c] of list) {
    str(id);
    for (const k of TOTALES) num(c[k]);
    const armas = Object.entries(c.armas),
      mapas = Object.entries(c.mapas);
    num(armas.length);
    for (const [g, a] of armas) num(+g), a.forEach(num);
    num(mapas.length);
    for (const [m, a] of mapas) str(m), a.forEach(num);
  }
  const logros = LOGROS.map((l, i) => (p.logros[l.id] ? i : -1)).filter((i) => i >= 0);
  num(logros.length);
  logros.forEach(num);
  const [a, b] = resumen(Uint8Array.from(out));
  out.push(a & 255, (a >>> 8) & 255, (a >>> 16) & 255, b & 255, (b >>> 8) & 255);
  // De a 8 bytes → 13 signos (31^13 > 2^64); el resto, con los signos justos.
  let s = '';
  for (let i = 0; i < out.length; i += 8) {
    const part = out.slice(i, i + 8);
    let v = 0n;
    for (const q of part) v = v * 256n + BigInt(q);
    let t = '';
    for (let k = 0; k < SIGNOS[part.length]; k++) (t = ABC[Number(v % 31n)] + t), (v /= 31n);
    s += t;
  }
  return 'C17-' + s.match(/.{1,5}/g).join('-');
}
const SIGNOS = [0, 2, 4, 5, 7, 9, 10, 12, 13];
// Lee un código. Devuelve { perfil } o { error } con el motivo en palabras.
export function leerCodigo(text) {
  const s = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!s) return { error: 'Pegá el código que te dio el otro equipo.' };
  if (!s.startsWith('C17')) return { error: 'Ese texto no es un código de Cota 17.' };
  const body = s.slice(3),
    bytes = [];
  for (const ch of body) if (!ABC.includes(ch)) return { error: 'El código tiene un signo que no corresponde: ' + ch };
  for (let i = 0; i < body.length; i += 13) {
    const part = body.slice(i, i + 13),
      n = SIGNOS.indexOf(part.length);
    if (n < 1) return { error: 'El código está incompleto. Copialo entero.' };
    let v = 0n;
    for (const ch of part) v = v * 31n + BigInt(ABC.indexOf(ch));
    if (v >> BigInt(n * 8)) return { error: 'El código tiene un error. Copialo de nuevo.' };
    const q = [];
    for (let k = 0; k < n; k++) q.unshift(Number(v & 255n)), (v >>= 8n);
    bytes.push(...q);
  }
  const data = Uint8Array.from(bytes.slice(0, -5)),
    [a, b] = resumen(data);
  if (bytes.length < 8 || [a & 255, (a >>> 8) & 255, (a >>> 16) & 255, b & 255, (b >>> 8) & 255].some((v, i) => v !== bytes[bytes.length - 5 + i])) return { error: 'El código está incompleto o tiene un error. Copialo de nuevo.' };
  if (data[0] > VERSION) return { error: 'El código es de una versión más nueva del juego. Actualizá este equipo.' };
  let o = 1;
  const num = () => {
      let v = 0,
        k = 1,
        q;
      do {
        if (o >= data.length) throw 1;
        q = data[o++];
        v += (q & 127) * k;
        k *= 128;
      } while (q > 127);
      return v;
    },
    str = () => {
      const n = data[o++];
      if (o + n > data.length) throw 1;
      return dec.decode(data.subarray(o, (o += n)));
    };
  try {
    const p = { v: VERSION, cuentas: {}, logros: {} };
    for (let n = num(); n > 0; n--) {
      const c = (p.cuentas[str()] = { armas: {}, mapas: {} });
      for (const k of TOTALES) c[k] = num();
      for (let k = num(); k > 0; k--) c.armas[num()] = [num(), num(), num(), num()];
      for (let k = num(); k > 0; k--) c.mapas[str()] = [num(), num(), num()];
    }
    for (let n = num(); n > 0; n--) {
      const l = LOGROS[num()];
      if (l) p.logros[l.id] = 1;
    }
    const perfil = sanear(p);
    return perfil ? { perfil } : { error: 'Ese equipo todavía no tenía progreso para pasar.' };
  } catch {
    return { error: 'El código está dañado. Volvé a generarlo.' };
  }
}
