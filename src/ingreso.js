// Entrar con Google: hace falta una vez para jugar. En la web lo hace el botón de Google; en Android, el selector de
// cuentas del teléfono (android/juegos/Juegos.java). De Google solo se usa el número que identifica la cuenta: el sitio lo
// resume y descarta el resto. Después se puede jugar sin internet, porque la cuenta queda en este equipo.
import { progreso } from './progreso.js';
import { nube } from './nube.js';
// El mismo que comprueba sitio/salas/_base.php. Es público.
const ID = '167362430914-kn8ojuptf2ugt8rhsoi5e2co5suhvtft.apps.googleusercontent.com';
const SITIO = 'https://cota17arsenal.online/jugar/';
const android = !!window.C17Red || !!window.C17Nube;
export const adentro = () => !!progreso.google;
// Google solo muestra su botón en estas direcciones (Google Cloud, cliente «Cota 17 web»).
const vale = () => /^https:\/\/(www\.)?cota17arsenal\.online$/.test(location.origin) || /^http:\/\/localhost(:8787)?$/.test(location.origin);
let kit = null;
const cargar = () =>
  (kit ||= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? ok(window.google.accounts.id) : mal());
    s.onerror = () => (s.remove(), (kit = null), mal());
    document.head.append(s);
    setTimeout(mal, 15000);
  }));
let abierta = null;
// Se cumple cuando la persona ya entró. No hay forma de cerrarla sin entrar.
export function ingresar() {
  if (adentro()) return Promise.resolve();
  return (abierta ||= new Promise((listo) => {
    const box = document.createElement('section');
    box.id = 'nombre17';
    box.className = 'ingreso';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'ingresoT');
    box.innerHTML =
      '<form novalidate><div class="dice"><small>ANTES DE EMPEZAR</small><h2 id="ingresoT">IDENTIFICATE, SOLDADO</h2><p>Con tu cuenta de Google, tu nombre, tu rango y tu progreso son los mismos en la PC y en el celular. Se entra una sola vez y es gratis.</p></div>' +
      '<div class="cuelga"><div class="chapa"><i class="ojal"></i><span class="fila">COTA 17<b>WINGLAY</b></span><span class="quien" aria-hidden="true">SIN NOMBRE</span><span class="fila baja"><em>IDENTIFICACIÓN</em><b class="serie">PENDIENTE</b></span><i class="brillo"></i></div><svg class="cadena" viewBox="0 0 120 200" aria-hidden="true"><path d="M60 197C44 188 34 120 12 0M60 197C76 188 86 120 108 0"/></svg></div>' +
      '<div class="estado" role="status"><i></i><span></span></div><div class="conG"></div><p class="letra">No guardamos tu correo ni vemos tu contraseña. <a href="https://cota17arsenal.online/privacidad/" target="_blank" rel="noopener">Privacidad</a></p></form>';
    document.body.append(box);
    // Lo que se escribe acá no maneja al soldado ni abre menús.
    for (const e of ['keydown', 'keyup']) box.addEventListener(e, (ev) => ev.stopPropagation());
    const q = (s) => box.querySelector(s),
      lugar = q('.conG'),
      decir = (que, t) => ((box.dataset.es = que), (q('.estado span').textContent = t));
    q('form').onsubmit = (e) => e.preventDefault();
    const boton = (texto, hacer) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cta';
      b.textContent = texto;
      b.onclick = hacer;
      lugar.replaceChildren(b);
      return b;
    };
    async function con(credencial, otra) {
      decir('mira', 'Buscando tu cuenta…');
      try {
        const r = await progreso.entrarGoogle(credencial);
        q('.quien').textContent = r.nombre || 'BIENVENIDO';
        q('.serie').textContent = 'CONFIRMADA';
        decir('listo', r.nombre ? '¡Hola de nuevo, ' + r.nombre + '!' : '¡Listo! Ahora elegí tu nombre.');
        lugar.replaceChildren();
        setTimeout(() => {
          box.remove();
          abierta = null;
          listo();
        }, 1300);
      } catch (e) {
        decir(e.code === 'red' ? 'red' : 'mal', e.code === 'red' ? 'Sin conexión. La primera vez hace falta internet para entrar.' : e.code === 'google' ? 'Google no confirmó la cuenta. Probá otra vez.' : e.message);
        otra?.();
      }
    }
    let vueltas = 0;
    async function telefono() {
      decir('mira', 'Elegí tu cuenta…');
      const m = await nube.google(ID);
      if (m.credencial) return con(m.credencial, pedir);
      // Android avisa «cancelado» también cuando Google rechaza el ingreso después de elegir la cuenta.
      if (m.error === 'cancelado') decir('', ++vueltas > 1 ? '¿Elegiste tu cuenta y volvió acá? Actualizá el juego desde Google Play y probá en un rato.' : 'Tocá el botón cuando quieras entrar.');
      else decir('mal', m.error === 'sincuenta' ? 'Este teléfono no tiene una cuenta de Google. Agregala en los ajustes y volvé.' : 'No se pudo abrir el ingreso. Revisá tu internet y probá otra vez.');
      pedir();
    }
    const pedir = () => boton('ENTRAR CON GOOGLE', telefono);
    async function web() {
      decir('mira', 'Conectando con Google…');
      try {
        const id = await cargar();
        id.initialize({ client_id: ID, callback: (r) => con(r.credential, web), auto_select: true, ux_mode: 'popup', context: 'signin' });
        lugar.replaceChildren();
        id.renderButton(lugar, { theme: 'filled_black', size: 'large', shape: 'rectangular', text: 'continue_with', locale: 'es-419', width: Math.min(360, Math.max(240, lugar.clientWidth || 320)) });
        if (box.dataset.es === 'mira') decir('', 'Tocá el botón y elegí tu cuenta.');
      } catch {
        decir('red', 'No se pudo conectar con Google. Revisá tu internet, o el bloqueador de anuncios si usás uno.');
        boton('REINTENTAR', web);
      }
    }
    if (nube.conGoogle) decir('', 'Tocá el botón y elegí tu cuenta.'), pedir();
    else if (android) {
      decir('mal', 'Esta copia de la app no puede entrar con Google. Instalá la de Google Play: es la misma y se actualiza sola.');
      boton('IR A GOOGLE PLAY', () => window.C17Red?.tienda?.());
    } else if (vale()) web();
    else if (location.hostname === '127.0.0.1') location.hostname = 'localhost';
    else {
      decir('', 'Para entrar, el juego se abre en su sitio.');
      boton('ABRIR COTA17ARSENAL.ONLINE', () => (location.href = SITIO));
    }
  }));
}
// Deja este equipo listo para otra persona, después de guardar lo último en el servidor. false si no se pudo guardar.
export async function salir() {
  if (progreso.perfil.nom && !(await progreso.alServidor())) return false;
  window.google?.accounts?.id?.disableAutoSelect?.();
  nube.olvidarGoogle();
  progreso.vaciar();
  location.reload();
  return true;
}
