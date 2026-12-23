// Reportar un error: el jugador escribe qué pasó y se manda con una captura y los datos del momento. Nunca
// se manda nada solo. Lo recibe sitio/reportes/enviar.php y se explica en sitio/privacidad.
const HOME = 'https://romantic-blue-jay-72.hostingersite.com/',
  POST = HOME + 'reportes/enviar.php',
  KINDS = [['traba', 'SE TRABÓ'], ['grafico', 'SE VE MAL'], ['control', 'NO RESPONDE'], ['juego', 'JUEGA RARO'], ['idea', 'TENGO UNA IDEA']],
  LATER = 'c17.reportes';
export const PRIVACY = HOME + 'privacidad/';
export const VERSION = document.documentElement.dataset.v || '';
const errors = [],
  trail = [];
// Los últimos errores internos, para adjuntarlos si el jugador reporta.
const keep = (t) => {
  t = String(t || '').slice(0, 480);
  if (t && errors[errors.length - 1] !== t) errors.push(t) > 8 && errors.shift();
};
addEventListener('error', (e) => e.message && keep(e.message + ' ' + (e.error?.stack || e.filename + ':' + e.lineno)));
addEventListener('unhandledrejection', (e) => keep('Promesa: ' + (e.reason?.stack || e.reason)));
export const noteError = keep;
// Un punto por segundo de los últimos 30: ayuda a ver cómo se llegó al problema.
let last = 0,
  frames = 0,
  rate = 0;
export function mark(now, me) {
  frames++;
  if (now - last < 1000) return;
  if (last) rate = Math.round((frames * 1000) / (now - last));
  last = now;
  frames = 0;
  if (me && trail.push([Math.round(me.x * 10) / 10, Math.round(me.z * 10) / 10, rate, Math.round(me.hp)]) > 30) trail.shift();
}
export const clearTrail = () => (trail.length = 0);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
let root,
  kind = '',
  picture = '',
  withPicture = true,
  context = () => ({}),
  busy = false,
  closed = () => {};
async function send(body) {
  const stop = new AbortController(),
    t = setTimeout(() => stop.abort(), 20000);
  try {
    // Texto simple: así el navegador no hace una consulta previa que la app bloquearía.
    const r = await fetch(POST, { method: 'POST', body, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal }),
      m = await r.json().catch(() => ({}));
    return m.ok ? { code: m.codigo } : { error: r.status === 429 ? 'Mandaste varios seguidos. Probá de nuevo en un rato.' : 'El servidor no lo pudo recibir. Probá de nuevo en un rato.', final: r.status < 500 && r.status !== 429 };
  } catch {
    return { offline: true };
  } finally {
    clearTimeout(t);
  }
}
const waiting = () => {
  try {
    return JSON.parse(localStorage.getItem(LATER) || '[]');
  } catch {
    return [];
  }
};
const store = (list) => {
  try {
    localStorage.setItem(LATER, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
};
// Los que el jugador mandó sin internet salen la próxima vez que abre el juego.
export async function flush() {
  let list = waiting();
  while (list.length) {
    const r = await send(list[0]);
    if (r.offline || (r.error && !r.final)) return;
    list = waiting().slice(1);
    store(list);
  }
}
function build() {
  root = el('section');
  root.id = 'report';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Reportar un error');
  document.body.append(root);
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') e.preventDefault(), close();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
}
export const isReporting = () => !!root && !root.hidden;
export function close() {
  if (!root || root.hidden || busy) return;
  root.hidden = true;
  root.replaceChildren();
  picture = '';
  closed();
}
export function openReport({ shot, info, onClose = () => {} }) {
  if (!root) build();
  context = info;
  closed = onClose;
  picture = shot || '';
  withPicture = !!picture;
  kind = '';
  form();
  root.hidden = false;
}
function form() {
  const box = el('form', 'box'),
    main = el('div', 'main'),
    chips = el('div', 'chips'),
    text = el('textarea'),
    count = el('small', 'count', '0 / 800'),
    say = el('p', 'say'),
    row = el('div', 'row'),
    go = el('button', 'cta', 'ENVIAR'),
    back = el('button', 'back', 'CANCELAR');
  say.setAttribute('aria-live', 'polite');
  box.append(el('h2', '', 'REPORTAR UN ERROR'));
  if (picture) {
    const side = el('figure'),
      img = el('img'),
      cut = el('button', 'cut', 'NO MANDAR LA CAPTURA');
    img.src = picture;
    img.alt = 'Captura del juego que se va a mandar';
    cut.type = 'button';
    cut.onclick = () => {
      withPicture = !withPicture;
      side.classList.toggle('off', !withPicture);
      cut.textContent = withPicture ? 'NO MANDAR LA CAPTURA' : 'MANDAR LA CAPTURA';
    };
    side.append(img, cut);
    box.append(side);
  } else box.classList.add('solo');
  chips.setAttribute('role', 'radiogroup');
  chips.setAttribute('aria-label', '¿Qué pasó?');
  for (const [k, name] of KINDS) {
    const b = el('button', '', name);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.onclick = () => {
      kind = k;
      for (const o of chips.children) o.setAttribute('aria-checked', String(o === b));
      say.textContent = '';
    };
    chips.append(b);
  }
  text.maxLength = 800;
  text.rows = 3;
  text.placeholder = 'Contá qué hiciste y qué pasó. Por ejemplo: me subí al jeep y quedé trabado en la puerta.';
  text.setAttribute('aria-label', 'Qué pasó');
  text.oninput = () => (count.textContent = text.value.length + ' / 800');
  back.type = 'button';
  back.onclick = close;
  const legal = el('p', 'legal', 'Se manda lo que escribas' + (picture ? ', la captura' : '') + ', tu posición en el mapa y los datos técnicos del equipo. No escribas datos personales.');
  row.append(go, back);
  main.append(chips, text, count, say, row, legal);
  box.append(main);
  box.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!kind) return void (say.textContent = 'Elegí qué pasó.');
    if (text.value.trim().length < 4) return void ((say.textContent = 'Contá en pocas palabras qué pasó.'), text.focus());
    busy = true;
    box.classList.add('busy');
    go.disabled = back.disabled = true;
    go.textContent = 'ENVIANDO…';
    say.textContent = '';
    const data = { cota17: 1, tipo: kind, texto: text.value.trim(), version: VERSION, equipo: navigator.userAgent, pantalla: innerWidth + '×' + innerHeight + ' · ' + devicePixelRatio, memoria: navigator.deviceMemory || null, fps: rate || null, errores: errors.slice(), rastro: trail.slice(), ...context() },
      full = JSON.stringify(withPicture && picture ? { ...data, captura: picture } : data);
    const r = await send(full);
    busy = false;
    if (r.code) return done(r.code);
    if (r.offline) {
      const list = waiting().slice(-4);
      // Si con la captura no entra, se guarda sin ella.
      if (store([...list, full]) || store([...list, JSON.stringify(data)])) return done('');
    }
    box.classList.remove('busy');
    go.disabled = back.disabled = false;
    go.textContent = 'ENVIAR';
    say.textContent = r.error || 'No hay internet y no se pudo guardar. Probá más tarde.';
  };
  root.replaceChildren(box);
}
function done(code) {
  const box = el('div', 'box sent'),
    ok = el('button', 'cta', 'LISTO');
  box.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><path d="M19 33l9 9 18-20"/></svg>';
  box.append(el('h2', '', code ? '¡GRACIAS!' : 'QUEDÓ GUARDADO'));
  if (code) {
    const p = el('p', '', 'Recibimos tu reporte. Su código es ');
    p.append(el('b', '', code), '. Con él lo podés borrar desde la página de privacidad.');
    box.append(p);
  } else box.append(el('p', '', 'No hay internet ahora. Se manda solo la próxima vez que abras el juego con conexión.'));
  ok.type = 'button';
  ok.onclick = close;
  box.append(ok);
  root.replaceChildren(box);
  ok.focus();
}
