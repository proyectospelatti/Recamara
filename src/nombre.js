// Nombre de jugador: se elige la primera vez que se abre el juego y es de una sola persona. Lo registra el sitio
// (sitio/salas/api.php, nombre-…). El secreto que prueba que es de uno queda en el progreso, así vuelve solo con Google
// Play Juegos al cambiar de celular. Sin internet se juega igual y se registra después.
import { ask } from './salas.js';
import { $, touch } from './controls.js';
import { progreso } from './progreso.js';
const azar = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
const mio = () => progreso.perfil.nom || null;
const MAL = {
  corto: 'Tiene que tener 3 letras o más.',
  largo: 'Hasta 16 letras.',
  signos: 'Solo letras, números, espacio, punto, guion y guion bajo.',
  reservado: 'Ese nombre está reservado para el juego.',
  feo: 'Ese nombre no se puede usar.',
  ocupado: 'Ya lo tiene otra persona. ¿Sos vos? Tocá «Ya juego en otro equipo».',
};
let pase = '',
  paseDe = '', // de qué llave es
  caja = null,
  hecho = () => {},
  pintar = () => {};
export const paseDeNombre = () => (pase ? { nombre17: pase } : {});
export const registrado = () => !!mio();
// Lo que se puede escribir, sin espacios de más.
const limpio = (s) => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/ +/g, ' ').trim().slice(0, 16).trim();

// Comprueba con el sitio que el nombre guardado siga siendo de uno y renueva el pase.
async function confirmar() {
  const m = mio();
  if (!m) return false;
  try {
    const r = await ask('nombre-mio', { llave: m.k });
    pase = r.pase;
    paseDe = m.k;
    if (r.nombre !== m.n) progreso.nombrar({ n: r.nombre, k: m.k });
    pintar(r.nombre);
  } catch (e) {
    if (e.code !== 'nadie') return true; // sin conexión: vale lo guardado
    try {
      pase = (await ask('nombre-pedir', { llave: m.k, nombre: m.n })).pase;
    } catch (x) {
      if (x.code === 'red' || x.code === 'http') return true;
      progreso.nombrar(null);
      return false;
    }
  }
  return true;
}
// poner(nombre): lo muestra en el menú. sugerido(): lo que propone la primera vez. libre(): si se puede abrir la pantalla ahora.
export async function iniciarNombre({ poner, sugerido, libre }) {
  pintar = poner;
  if (mio()) poner(mio().n);
  progreso.on('cambio', () => {
    // Llegó con el progreso guardado en Play Juegos.
    if (!mio()) return;
    pintar(mio().n);
    if (caja && !caja.dataset.cambia) cerrar(), confirmar();
    else if (!pase || paseDe !== mio().k) confirmar();
  });
  // Con Play Juegos se espera un momento: puede traer el nombre solo.
  if (!mio() && progreso.nube.tipo === 'play') await new Promise((r) => setTimeout(r, 3500));
  if ((await confirmar()) || caja) return;
  if (libre()) pedirNombre(sugerido());
}
function cerrar() {
  caja?.remove();
  caja = null;
}
export function pedirNombre(propuesto = '', luego = () => {}) {
  if (caja) return;
  hecho = luego;
  const m = mio(),
    box = (caja = document.createElement('section'));
  box.id = 'nombre17';
  if (m) box.dataset.cambia = 1;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'nombreT');
  box.innerHTML =
    '<form novalidate><div class="dice"><small>' + (m ? 'TU NOMBRE' : 'ANTES DE EMPEZAR') + '</small><h2 id="nombreT">' + (m ? 'CAMBIAR NOMBRE' : 'ELEGÍ TU NOMBRE') + '</h2>' +
    '<p>' + (m ? 'Lo podés cambiar 2 veces por mes. El anterior te queda guardado 30 días.' : 'Es único: mientras juegues, nadie más lo puede usar. Si ya tenés cuenta en otro equipo, no elijas otro: tocá abajo.') + '</p></div>' +
    '<div class="cuelga"><div class="chapa"><i class="ojal"></i><span class="fila">COTA 17<b>WINGLAY</b></span>' +
    '<input id="nombreIn" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-describedby="nombreE" aria-label="Nombre de jugador"><span class="fila baja"><em class="cuenta">0/16</em><b class="serie"></b></span><i class="brillo"></i></div><svg class="cadena" viewBox="0 0 120 200" aria-hidden="true"><path d="M60 197C44 188 34 120 12 0M60 197C76 188 86 120 108 0"/></svg></div>' +
    '<div class="estado" id="nombreE" role="status"><i></i><span></span></div><div class="ideas"></div>' +
    '<div class="pie"><button type="submit" class="cta" disabled>CONFIRMAR</button><button type="button" class="no">' + (m ? 'VOLVER' : 'JUGAR SIN REGISTRARLO') + '</button>' + (m ? '<button type="button" class="borra">Borrar mi nombre</button>' : '<button type="button" class="trae">Ya juego en otro equipo</button>') + '</div></form>';
  document.body.append(box);
  const q = (s) => box.querySelector(s),
    campo = q('input'),
    boton = q('.cta'),
    no = q('.no'),
    llave = m?.k || azar();
  q('.serie').textContent = 'N.º ' + parseInt(llave.slice(0, 6), 16).toString().padStart(8, '0');
  no.hidden = !m;
  let vuelta = 0,
    reloj = 0;
  const decir = (que, texto, ideas = []) => {
    box.dataset.es = que;
    q('.estado span').textContent = texto;
    boton.disabled = que !== 'bien';
    q('.ideas').replaceChildren(
      ...ideas.map((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = s;
        b.style.setProperty('--i', i);
        b.onclick = () => ((campo.value = s), mirar(0));
        return b;
      }),
    );
  };
  const sinRed = () => {
    decir('red', 'Sin conexión: no se puede comprobar ahora. Podés jugar contra bots y registrarlo después.');
    no.hidden = false;
  };
  async function ver() {
    const n = limpio(campo.value),
      v = ++vuelta;
    try {
      const r = await ask('nombre-ver', { nombre: n, llave });
      if (v !== vuelta || caja !== box) return;
      if (r.libre) decir('bien', m && m.n === n ? 'Es el que tenés ahora.' : 'Está libre. ¡Es tuyo si lo confirmás!');
      else decir('mal', MAL[r.motivo] || MAL.feo, (Array.isArray(r.ideas) ? r.ideas : []).slice(0, 3).map(limpio));
      if (m && m.n === n) boton.disabled = true;
    } catch (e) {
      if (v === vuelta && caja === box) e.code === 'muchos' ? decir('mal', e.message) : sinRed();
    }
  }
  function mirar(ms = 420) {
    const n = limpio(campo.value);
    vuelta++;
    clearTimeout(reloj);
    q('.cuenta').textContent = [...n].length + '/16';
    campo.style.setProperty('--n', Math.max(7, [...campo.value].length));
    if ([...n].length < 3) return decir('', n ? MAL.corto : 'Escribí el nombre con el que querés jugar.');
    decir('mira', 'Comprobando si está libre…');
    reloj = setTimeout(ver, ms);
  }
  campo.oninput = () => mirar();
  no.onclick = () => {
    const n = limpio(campo.value);
    if (!m && n.length >= 3) pintar(n);
    cerrar();
  };
  const trae = q('.trae');
  if (trae) trae.onclick = () => (cerrar(), pedirCodigo(() => pedirNombre(propuesto, luego)));
  const borra = q('.borra');
  if (borra)
    borra.onclick = async () => {
      if (borra.textContent !== '¿Seguro? Tocá otra vez') return void (borra.textContent = '¿Seguro? Tocá otra vez');
      try {
        await ask('nombre-soltar', { llave });
      } catch {
        return sinRed();
      }
      pase = '';
      progreso.nombrar(null);
      cerrar();
      pedirNombre('');
    };
  q('form').onsubmit = async (e) => {
    e.preventDefault();
    if (boton.disabled) return;
    const n = limpio(campo.value);
    boton.disabled = true;
    vuelta++;
    clearTimeout(reloj);
    try {
      const r = await ask('nombre-pedir', { nombre: n, llave });
      pase = r.pase;
      progreso.nombrar({ n: r.nombre, k: llave });
      pintar(r.nombre);
      campo.value = r.nombre;
      campo.blur();
      decir('listo', '¡Listo, ' + r.nombre + '! Ese nombre es tuyo.');
      setTimeout(() => caja === box && (cerrar(), hecho()), 1500);
    } catch (e) {
      if (e.code === 'red' || e.code === 'http') sinRed();
      else if (e.code === 'espera') decir('mal', 'Ya lo cambiaste 2 veces este mes. Podés volver a cambiarlo ' + (e.dias === 1 ? 'mañana.' : 'en ' + (e.dias || 'unos') + ' días.'));
      else decir('mal', MAL[e.code] || e.message, (Array.isArray(e.ideas) ? e.ideas : []).slice(0, 3).map(limpio));
    }
  };
  campo.value = limpio(propuesto || m?.n);
  mirar(300);
  if (!touch) campo.focus(), campo.select();
}
// Traer la cuenta de otro equipo con el código corto que se muestra allá. volver(): si se arrepiente.
export function pedirCodigo(volver = () => {}, luego = () => {}) {
  if (caja) return;
  const box = (caja = document.createElement('section'));
  box.id = 'nombre17';
  box.dataset.cambia = 1;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'nombreT');
  box.innerHTML =
    '<form novalidate><div class="dice"><small>UNA SOLA CUENTA</small><h2 id="nombreT">TRAER MI PROGRESO</h2><p>En el otro equipo tocá tu <b>rango</b>, después <b>GUARDADO</b> y <b>USAR EN OTRO EQUIPO</b>. Escribí acá el código que aparece.</p></div>' +
    '<div class="cuelga"><div class="chapa"><i class="ojal"></i><span class="fila">COTA 17<b>WINGLAY</b></span><input id="nombreIn" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" aria-describedby="nombreE" aria-label="Código del otro equipo" placeholder="····-····"><span class="fila baja"><em>CÓDIGO</em><b class="serie">10 MINUTOS</b></span><i class="brillo"></i></div><svg class="cadena" viewBox="0 0 120 200" aria-hidden="true"><path d="M60 197C44 188 34 120 12 0M60 197C76 188 86 120 108 0"/></svg></div>' +
    '<div class="estado" id="nombreE" role="status"><i></i><span></span></div><div class="ideas"></div><div class="pie"><button type="submit" class="cta" disabled>TRAER</button><button type="button" class="no">VOLVER</button></div></form>';
  document.body.append(box);
  const q = (s) => box.querySelector(s),
    campo = q('input'),
    boton = q('.cta'),
    decir = (que, t) => ((box.dataset.es = que), (q('.estado span').textContent = t), (boton.disabled = que !== 'bien'));
  campo.style.setProperty('--n', 9);
  decir('', 'Se juntan los dos progresos: no se pierde nada.');
  campo.oninput = () => {
    const c = campo.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 8);
    campo.value = c.length > 4 ? c.slice(0, 4) + '-' + c.slice(4) : c;
    progreso.cuenta.limpio(c) ? decir('bien', 'Tocá TRAER.') : decir('', 'Son ocho letras y números.');
  };
  q('.no').onclick = () => (cerrar(), volver());
  q('form').onsubmit = async (e) => {
    e.preventDefault();
    if (boton.disabled) return;
    decir('mira', 'Buscando tu cuenta…');
    try {
      const r = await progreso.vincular(progreso.cuenta.limpio(campo.value));
      (pase = r.pase), (paseDe = mio().k);
      pintar(r.nombre);
      campo.blur();
      decir('listo', '¡Listo, ' + r.nombre + '! ' + (r.suma > 0 ? 'Tu progreso ya está acá.' : 'Este equipo ya usa tu cuenta.'));
      setTimeout(() => caja === box && (cerrar(), luego()), 1900);
    } catch (x) {
      decir('mal', x.message);
      boton.disabled = false;
    }
  };
  if (!touch) campo.focus();
}
