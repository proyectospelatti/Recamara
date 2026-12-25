// Dónde se guarda el progreso además de la página: Google Play Juegos en Android (android/juegos/Juegos.java, que
// solo existe si la app se compiló con el identificador), el archivo del programa en la PC, o en ningún otro lado.
// Todos se usan igual:
//   leer()               → lista de copias (dos o más si varios equipos guardaron a la vez)
//   guardar(texto, info) → true si quedó, o la lista de copias si afuera había algo que esta página no conocía
//                          (no se pisa: hay que juntarlo y volver a guardar). info: { exp, segundos, rango }.
const play = window.C17Nube || null,
  pc = window.cotaPC?.leerPerfil ? window.cotaPC : null,
  // El programa de la PC sirve el juego en esta misma máquina y guarda el archivo.
  casa = !play && !pc && location.protocol === 'http:' && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);

// Android contesta llamando a window.cotaNube({ que, n, ... }): cada pedido lleva su número.
const espera = new Map(),
  oyentes = [];
let numero = 0;
export const alCambiar = (fn) => oyentes.push(fn);
if (play)
  window.cotaNube = (m) => {
    if (m.n && espera.has(m.n)) {
      espera.get(m.n)(m);
      espera.delete(m.n);
    } else for (const fn of oyentes) fn(m);
  };
const pedir = (hacer, ms = 20000) =>
  new Promise((ok) => {
    const n = ++numero;
    espera.set(n, ok);
    setTimeout(() => espera.delete(n) && ok({ error: 'tiempo' }), ms);
    try {
      hacer(n);
    } catch (e) {
      espera.delete(n);
      ok({ error: String(e) });
    }
  });

export const nube = {
  // 'play', 'archivo' o '' (solo en la página).
  tipo: play ? 'play' : pc || casa ? 'archivo' : '',
  // { sesion, jugador } de Google Play Juegos.
  estado() {
    try {
      return play ? JSON.parse(play.estado()) : { sesion: false };
    } catch {
      return { sesion: false };
    }
  },
  // El ingreso con Google de la app de Play: { credencial } o { error: 'cancelado' | 'sincuenta' | … }.
  conGoogle: typeof play?.google === 'function',
  google: (id) => pedir((n) => play.google(n, id), 180000),
  olvidarGoogle() {
    try {
      play?.olvidar?.();
    } catch {}
  },
  entrar: () => (play ? pedir((n) => play.entrar(n), 120000) : Promise.resolve({ error: 'no' })),
  async leer() {
    if (play) {
      const m = await pedir((n) => play.leer(n));
      if (m.error) throw Error(m.error);
      return m.copias || [];
    }
    if (pc) return [await pc.leerPerfil()].flat().filter(Boolean);
    if (casa) {
      const r = await fetch('/perfil');
      if (r.status === 404 || r.status === 403) throw Error('no');
      return (await r.json()).copias || [];
    }
    return [];
  },
  async guardar(texto, info) {
    if (play) {
      const m = await pedir((n) => play.guardar(n, texto, JSON.stringify(info)));
      return m.copias?.length ? m.copias : !m.error;
    }
    if (pc) return !!(await pc.guardarPerfil(texto));
    if (casa) return (await fetch('/perfil', { method: 'POST', body: texto, headers: { 'Content-Type': 'application/json' }, keepalive: texto.length < 60000 })).ok;
    return false;
  },
  // Logros y tabla de posiciones: solo en Play Juegos y solo si están cargados sus identificadores.
  logro(id) {
    try {
      play?.logro(id);
    } catch {}
  },
  puntaje(exp) {
    try {
      play?.puntaje(String(exp));
    } catch {}
  },
  ver(que) {
    try {
      play?.ver(que);
    } catch {}
  },
};
