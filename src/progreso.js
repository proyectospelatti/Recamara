// El progreso del jugador en la página: carga y guarda el perfil, anota lo que avisa el servidor y dice qué equipo
// está habilitado. No dibuja nada: eso lo hace progreso-ui.js. La experiencia nunca se calcula acá.
import { avance, permitir, rangoArma, rangoDe, rangoPieza, tablaDe, limpiaExp, nuevosEntre, pisosDe } from './rangos.js';
import { anotar, codigoDe, cumplidos, desempacar, empacar, expDe, fusionar, leerCodigo, tiene, totales, vacio } from './perfil.js';
import { nube, alCambiar } from './nube.js';
import { cuenta } from './cuenta.js';
import { ask } from './salas.js';

const CLAVE = 'c17.progreso',
  COPIA = 'c17.progreso.copia',
  ROTO = 'c17.progreso.roto',
  GOOGLE = 'c17.google'; // secreto de la cuenta unida a Google
const lee = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const pone = (k, v) => {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
};
const oyentes = new Map();
const avisar = (que, dato) => (oyentes.get(que) || []).forEach((fn) => fn(dato));

// ---------- Carga ----------
let perfil,
  rescate = ''; // si lo guardado estaba roto: 'copia' (se recuperó) o 'nuevo' (se empezó de cero)
{
  const raw = lee(CLAVE),
    main = raw && desempacar(raw),
    copia = lee(COPIA),
    spare = !main && copia ? desempacar(copia) : null;
  perfil = main || spare || vacio();
  if (raw && !main) (rescate = spare ? 'copia' : 'nuevo'), pone(ROTO, raw.slice(0, 200000)); // queda aparte por si se puede rescatar a mano
  if (main) pone(COPIA, raw); // la copia siempre es una que ya se leyó bien
}
let escrito = '',
  sucio = false,
  reloj = 0,
  subidoAt = 0,
  subiendo = null,
  subido = '';
// Guarda en la página. Otra ventana del juego pudo haber guardado: primero se junta lo suyo.
function guardar(fuerte = false) {
  clearTimeout(reloj);
  reloj = 0;
  if (!sucio && !fuerte) return;
  const raw = lee(CLAVE);
  if (raw && raw !== escrito) {
    const otro = desempacar(raw);
    if (otro) perfil = fusionar(perfil, otro);
  }
  const text = empacar(perfil);
  if (pone(CLAVE, text)) (escrito = text), (sucio = false);
  else if (!guardar.lleno) (guardar.lleno = true), avisar('aviso', 'No hay lugar para guardar el progreso en este equipo.');
  if (fuerte && escrito) pone(COPIA, escrito);
  if (fuerte || performance.now() - subidoAt > 60000) subir();
  if (fuerte || performance.now() - cuentaAt > 60000) alServidor();
}
function tocar() {
  sucio = true;
  reloj ||= setTimeout(guardar, 2000);
}
// Sube a la nube o al archivo del programa. De a una por vez; si falla, se reintenta con el próximo guardado.
async function subir() {
  if (!nube.tipo || subiendo || !listo || escrito === subido) return;
  if (nube.tipo === 'play' && !nube.estado().sesion) return;
  subidoAt = performance.now();
  const text = escrito || empacar(perfil),
    t = totales(perfil);
  let otras = null;
  subiendo = nube.guardar(text, { exp: t.exp, segundos: t.segundos, rango: avance(t.exp).rango.nombre }).then(
    (r) => (Array.isArray(r) ? (otras = r) : r && (subido = text)),
    () => {},
  );
  await subiendo;
  subiendo = null;
  // Otro equipo guardó mientras tanto: se junta lo suyo y se sube el resultado.
  if (otras && juntar(otras)) (sucio = true), guardar(true);
  if (nube.tipo === 'play') nube.puntaje(t.exp);
}
// Con el nombre registrado, el progreso también queda en nuestro servidor: así es el mismo en la PC y en el celular.
let cuentaAt = 0,
  cuentaDe = '', // con qué llave se leyó lo que había allá
  cuentaVa = null,
  cuentaTexto = '';
function alServidor() {
  if (!perfil.nom || cuentaVa) return cuentaVa || Promise.resolve(false);
  cuentaAt = performance.now();
  return (cuentaVa = conServidor().catch(() => false).finally(() => (cuentaVa = null)));
}
async function conServidor() {
  const llave = perfil.nom.k,
    antes = expDe(perfil);
  let otro = cuentaDe === llave ? '' : await cuenta.traer(llave);
  for (let i = 0; i < 4; i++) {
    // De una versión más nueva o dañado: no se le escribe encima.
    if (otro && !juntar([otro])) return false;
    cuentaDe = llave;
    if (otro) {
      const text = empacar(perfil);
      if (pone(CLAVE, text)) escrito = text;
    }
    const va = empacar(perfil);
    if (va === cuentaTexto && !otro) return true;
    if ((otro = await cuenta.guardar(llave, va))) continue;
    cuentaTexto = va;
    break;
  }
  const ahora = expDe(perfil);
  if (ahora > antes) avisar('cambio'), avisar('aviso', 'Progreso sincronizado: ' + avance(ahora).rango.nombre + '.');
  return !otro;
}
let listo = !nube.tipo;
// Suma copias al perfil. Devuelve si se entendieron todas.
function juntar(copias) {
  let bien = true;
  const nom = perfil.nom;
  for (const text of copias) {
    const otro = text && desempacar(text);
    if (otro) perfil = fusionar(perfil, otro);
    else if (text) bien = false;
  }
  // El nombre es el de la cuenta de Google de este equipo, aunque una copia de afuera traiga otro.
  const g = progreso.google;
  if (g && perfil.nom && perfil.nom.k !== g) nom?.k === g ? (perfil.nom = nom) : delete perfil.nom;
  return bien;
}
// Trae lo guardado afuera y lo junta. Se llama al abrir y cuando se inicia sesión en Play Juegos.
async function sincronizar() {
  if (!nube.tipo || (nube.tipo === 'play' && !nube.estado().sesion)) return false;
  try {
    const antes = expDe(perfil);
    // Lo de afuera no se entiende (dañado o de una versión más nueva): no se le escribe encima en esta sesión.
    if (!juntar(await nube.leer())) return avisar('aviso', 'Lo guardado en la nube no se pudo leer. Tu progreso sigue a salvo en este equipo.'), false;
    listo = true;
    cumplidos(perfil).forEach((l) => nube.logro(l.id));
    sucio = true;
    guardar(true);
    const ahora = expDe(perfil);
    if (ahora > antes) avisar('cambio'), avisar('aviso', 'Progreso recuperado: ' + avance(ahora).rango.nombre + '.');
    return true;
  } catch {
    return false;
  }
}
for (const ev of ['pagehide', 'blur']) addEventListener(ev, () => sucio && guardar(true));
document.addEventListener('visibilitychange', () => document.hidden && sucio && guardar(true));

// ---------- La partida ----------
// modo: con qué reglas se juega ('permanente', 'partida', 'libre'); lib: es Liberation (hay grado de partida).
const menu = () => ({ id: '', modo: 'permanente', lib: false, e: 0, mapa: '', dentro: false, inicio: 0, rangoAntes: 0 });
let juego = menu();
const rangoAhora = () => vista || rangoDe(expDe(perfil));
const gradoAhora = () => vistaG || rangoDe(juego.e, 'partida');
// Solo para mirar pantallas desde el panel de desarrollo: no cambia ni guarda nada.
let vista = 0,
  vistaG = 0,
  vistaExp = 0,
  vistaGE = 0;

export const progreso = {
  nube,
  rescate,
  on(que, fn) {
    oyentes.set(que, [...(oyentes.get(que) || []), fn]);
  },
  get perfil() {
    return perfil;
  },
  get exp() {
    return vista ? vistaExp : expDe(perfil);
  },
  get juego() {
    return juego;
  },
  avance: () => (vista ? avance(vistaExp) : avance(expDe(perfil))),
  avancePartida: () => avance(vistaG ? vistaGE : juego.e, 'partida'),
  totales: () => totales(perfil),
  tiene: (id) => (vista ? true : tiene(perfil, id)),
  // Con qué rango se decide lo que está habilitado ahora mismo.
  get modo() {
    return juego.modo;
  },
  // Las tablas que se muestran: en Liberation, las de la partida (aunque sea práctica).
  get tablas() {
    return juego.lib ? 'partida' : 'permanente';
  },
  rango: () => (juego.lib ? gradoAhora() : rangoAhora()),
  // Lo que se manda al entrar a una partida.
  pase: () => ({ exp: expDe(perfil), eq: perfil.eq, emblema: perfil.puesto.emblema, pintura: perfil.puesto.pintura }),
  // Deja un equipo en lo que se puede usar con estas reglas.
  permitir(kit, loadout, modo = juego.modo, rango) {
    return permitir(kit, loadout, rango ?? (modo === 'partida' ? gradoAhora() : rangoAhora()), modo);
  },
  // Para la armería (gancho offer): null si está a mano; si no, qué rango pide y cuánto falta. En la práctica
  // libre no bloquea, pero igual dice qué rango pide en las demás partidas.
  oferta(o) {
    const t = this.tablas,
      pide = o.type === 'gun' ? rangoArma(o.gun, t) : rangoPieza(o.zone, o.option, t),
      tengo = this.rango();
    if (pide <= tengo) return null;
    const r = tablaDe(t)[pide - 1],
      a = t === 'partida' ? this.avancePartida() : this.avance(),
      meta = avanceDesde(pide, t),
      name = t === 'partida' ? 'Grado ' + r.corto : 'Rango ' + pide;
    return { ...(juego.modo === 'libre' ? { pide: name } : { locked: name }), rango: pide, nombre: r.nombre, falta: Math.max(0, meta - a.exp), k: Math.min(0.999, a.exp / meta), tablas: t };
  },
  // ---------- Avisos del servidor ----------
  entrar(m) {
    const p = m.prog || { id: '', modo: 'libre', lib: false, e: 0, mapa: '' };
    juego = { id: p.id, modo: p.modo, lib: !!p.lib, e: limpiaExp(p.e), mapa: p.mapa, dentro: true, inicio: expDe(perfil), rangoAntes: rangoAhora() };
    if (p.id) anotar(perfil, { id: p.id, e: p.e }, p.mapa);
    if (juego.e) juego.inicio = Math.max(0, expDe(perfil) - juego.e); // volvió a una que ya venía jugando
    avisar('entrar', juego);
    return p;
  },
  // t:'exp'. e: total de esta partida; n: lo recién ganado; s: ficha; fin: cierre.
  aviso(m) {
    if (!juego.dentro || typeof m.id !== 'string') return;
    // Empezó otra partida en el mismo servidor.
    if (m.id !== juego.id) {
      const lib = juego.lib;
      juego = { ...juego, id: m.id, e: 0, inicio: expDe(perfil), rangoAntes: rangoAhora() };
      avisar('nueva', { lib });
    }
    const r0 = rangoAhora(),
      g0 = gradoAhora();
    anotar(perfil, m, juego.mapa);
    juego.e = limpiaExp(m.e);
    const r1 = rangoAhora(),
      g1 = gradoAhora(),
      nuevos = cumplidos(perfil);
    nuevos.forEach((l) => nube.logro(l.id));
    if (m.n?.length) avisar('gana', m.n);
    if (juego.lib && g1 > g0) avisar('grado', { antes: g0, ahora: g1, nuevos: nuevosEntre(g0, g1, 'partida') });
    if (r1 > r0) avisar('rango', { antes: r0, ahora: r1, nuevos: nuevosEntre(r0, r1) });
    if (nuevos.length) avisar('logros', nuevos);
    avisar('cambio');
    if (m.fin) {
      avisar('fin', { ...m.fin, exp: juego.e, antes: juego.inicio, ahora: expDe(perfil), rangoAntes: juego.rangoAntes, grado: juego.lib ? g1 : 0, lib: juego.lib });
      sucio = true;
      guardar(true);
    } else tocar();
  },
  salir() {
    if (!juego.dentro) return;
    juego = menu();
    sucio = true;
    guardar(true);
    avisar('cambio');
  },
  // ---------- Personalizar ----------
  poner(tipo, id) {
    if (!this.tiene(id)) return false;
    perfil.puesto = { ...perfil.puesto, [tipo]: id, at: Date.now() };
    sucio = true;
    guardar(true);
    avisar('puesto', perfil.puesto);
    return true;
  },
  // Nombre registrado: { n, k } o null al soltarlo.
  nombrar(n) {
    if (n) perfil.nom = { ...n, at: Date.now() };
    else delete perfil.nom;
    sucio = true;
    guardar(true);
  },
  // ---------- La cuenta: el mismo progreso en todos los equipos ----------
  cuenta,
  alServidor,
  // La cuenta unida a Google en este equipo, o ''.
  get google() {
    const k = lee(GOOGLE);
    return /^[a-f0-9]{32}$/.test(k) ? k : '';
  },
  // Con lo que da Google: une la cuenta de este equipo, o trae la que esa persona ya tenía y junta los dos progresos.
  async entrarGoogle(credencial) {
    const era = perfil.nom?.k,
      r = await cuenta.google(credencial, era);
    // Lo que hay acá es de otra persona: no se le suma a la que entra.
    if (r.ajena) (perfil = vacio()), pone(CLAVE, (escrito = empacar(perfil))), pone(COPIA, escrito);
    if (r.dato && !juntar([r.dato])) throw Error('Tu progreso es de una versión más nueva. Actualizá el juego.');
    cuentaDe = r.llave;
    cuentaTexto = '';
    pone(GOOGLE, r.llave);
    if (r.nombre) this.nombrar({ n: r.nombre, k: r.llave });
    // La cuenta es la de Google y todavía no tiene nombre: el que había acá se registra con ella.
    else if (era !== r.llave) this.nombrar(null);
    if (!r.ajena && era && era !== r.llave && r.nombre && (await alServidor())) ask('nombre-soltar', { llave: era }).catch(() => {});
    avisar('cambio');
    return r;
  },
  // Este equipo queda como recién instalado.
  vaciar() {
    clearTimeout(reloj);
    perfil = vacio();
    sucio = false;
    for (const k of [CLAVE, COPIA, ROTO, GOOGLE, 'c17.name']) localStorage.removeItem(k);
  },
  // ---------- Llevar a otro equipo ----------
  codigo: () => codigoDe(perfil),
  importar(text) {
    const r = leerCodigo(text);
    if (r.error) return r;
    const antes = expDe(perfil);
    perfil = fusionar(perfil, r.perfil);
    cumplidos(perfil).forEach((l) => nube.logro(l.id));
    sucio = true;
    guardar(true);
    avisar('cambio');
    return { suma: expDe(perfil) - antes, exp: expDe(perfil) };
  },
  sincronizar,
  // Ver las pantallas con otro rango sin tocar lo guardado (panel de desarrollo y fotos).
  probar(n = 0, g = 0) {
    vista = n;
    vistaG = g;
    vistaExp = n ? Math.round(avanceDesde(n) + 0.4 * (avanceDesde(n + 1) - avanceDesde(n))) : 0;
    vistaGE = g ? Math.round(avanceDesde(g, 'partida') + 0.4 * (avanceDesde(g + 1, 'partida') - avanceDesde(g, 'partida'))) : 0;
    avisar('cambio');
  },
};
// Experiencia con la que se llega a un rango.
const avanceDesde = (n, modo = 'permanente') => {
  const p = pisosDe(modo);
  return p[Math.min(p.length, Math.max(1, n)) - 1];
};
if (nube.tipo) setTimeout(sincronizar, 600);
setTimeout(alServidor, 2500);
// Play Juegos terminó de iniciar sesión (tarda un momento después de abrir la app).
alCambiar((m) => m.que === 'sesion' && sincronizar());
