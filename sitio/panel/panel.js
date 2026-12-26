// Panel del dueño: pregunta cada 3 segundos y muestra solo lo que las salas cuentan. Si algo no reporta, lo dice.
'use strict';
const $ = (s) => document.getElementById(s),
  FICHA = $('tablero').dataset.ficha,
  MAPA = { valle: 'Valle Norte', quebrada: 'Quebrada Roja', istmo: 'El Istmo', ceniza: 'Ciudad Ceniza' },
  MODO = { juntos: 'juntos contra bots', bandos: 'dos bandos', personas: 'solo personas' },
  TIPO = { traba: 'Se trabó', grafico: 'Se ve mal', control: 'No responde', juego: 'Juega raro', idea: 'Idea' },
  trail = {}; // últimos minutos de cada medida, para las líneas
let last = null,
  graph = 'horas',
  fails = 0;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
};
const add = (e, ...k) => (e.append(...k.filter((x) => x !== null && x !== undefined)), e);
const ago = (s) => (s < 60 ? Math.max(1, Math.round(s)) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h ' + Math.round((s % 3600) / 60) + ' min' : Math.round(s / 86400) + ' días');
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const n1 = (v, d = 0) => v.toLocaleString('es-AR', { maximumFractionDigits: d });
const some = (n, a, b) => n + ' ' + (n === 1 ? a : b);
// Vuelve a dibujar un bloque solo si cambió: así no se pierde el foco ni titila.
const seen = {};
function put(id, data, draw) {
  const k = JSON.stringify(data);
  if (seen[id] === k) return;
  seen[id] = k;
  // El foco del teclado queda en el mismo botón aunque el bloque se dibuje de nuevo.
  const box = $(id),
    at = [...box.querySelectorAll('button')].indexOf(document.activeElement);
  box.replaceChildren(...draw());
  if (at >= 0) box.querySelectorAll('button')[at]?.focus({ preventScroll: true });
}
// Con el dedo o el mouse apretado no se redibuja: el botón no se puede ir de abajo.
let held = 0;
addEventListener('pointerdown', () => (held = performance.now()));
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => setTimeout(() => (held = 0), 150));
const met = new Set(); // salas que ya se vieron: solo las nuevas entran animadas
const none = (t) => el('p', 'nada', t);

// ---------- Acciones ----------
function echo(text, bad) {
  const e = $('eco');
  e.textContent = text;
  e.className = bad ? 'mal' : '';
  e.hidden = false;
  clearTimeout(echo.t);
  echo.t = setTimeout(() => (e.hidden = true), 5000);
}
async function act(body) {
  try {
    const r = await fetch('?acto', { method: 'POST', body: JSON.stringify(body), headers: { 'X-Ficha': FICHA, 'Content-Type': 'application/json' } });
    if (r.status === 401) return location.reload();
    const m = await r.json();
    echo(m.ok ? m.dice : m.error === 'ficha' ? 'La sesión cambió. Volvé a cargar la página.' : m.error, !m.ok);
    look();
    return m.ok;
  } catch {
    echo('No se pudo mandar. Revisá tu conexión.', true);
  }
}
function confirmThen(title, text, yes, go, days) {
  const d = $('pregunta');
  d.querySelector('h2').textContent = title;
  d.querySelector('p').textContent = text;
  d.querySelector('[value=si]').textContent = yes;
  $('plazo').hidden = !days;
  d.returnValue = 'no';
  d.onclose = () => d.returnValue === 'si' && go(Number($('plazo').querySelector('select').value));
  d.showModal();
}
$('aviso').onsubmit = (e) => {
  e.preventDefault();
  const texto = $('texto').value.trim();
  if (texto) confirmThen('¿Mandar este anuncio?', '«' + texto + '» lo van a ver ahora todos los que están jugando por internet.', 'ANUNCIAR', async () => (await act({ acto: 'aviso', texto })) && ($('texto').value = ''));
};
$('minima').onsubmit = (e) => {
  e.preventDefault();
  const n = Number($('desde').value);
  if (!Number.isInteger(n) || n < 0) return;
  const go = async () => (await act({ acto: 'minima', n })) && ($('desde').value = '');
  if (n) confirmThen('¿Exigir la versión ' + n + '?', 'Quien tenga una anterior no va a poder jugar por internet hasta actualizar. Antes, fijate que la ' + n + ' ya se pueda bajar en Play Store.', 'EXIGIR', go);
  else confirmThen('¿Dejar de exigir?', 'Se va a poder jugar por internet con cualquier versión compatible.', 'ACEPTAR', go);
};
const button = (text, go) => {
  const b = el('button', '', text);
  b.type = 'button';
  b.onclick = go;
  return b;
};

// ---------- Bloques ----------
function people(s, own) {
  const a = s.ahora;
  if (!a) return [el('p', 'dato', 'Esta sala todavía no contó cómo va.')];
  if (!a.j.length) return [];
  const ul = el('ul', 'gente');
  for (const [name, dev, ping, kills, deaths, team, who] of a.j) {
    const host = !own && !who,
      li = el('li'),
      menu = el('menu');
    li.style.setProperty('--b', team ? 'var(--ambar)' : 'var(--azul)');
    menu.append(
      button('Expulsar', () => confirmThen('¿Expulsar a ' + name + '?', host ? 'Es quien aloja la sala: se cierra para todos.' : 'Sale de la partida ahora. Puede volver a entrar.', 'EXPULSAR', () => act({ acto: 'expulsar', sala: s.id, quien: who, nombre: name }))),
      button('Bloquear', () => confirmThen('¿Bloquear a ' + name + '?', 'Sale ahora y ese equipo no puede entrar ni crear partidas por internet. Si reinstala el juego, el bloqueo deja de reconocerlo.', 'BLOQUEAR', (dias) => act({ acto: 'bloquear', sala: s.id, quien: who, nombre: name, dias }), true)),
    );
    add(ul, add(li, add(el('span'), name, host ? el('small', '', '  anfitrión') : null), el('small', '', [dev === 'cel' ? 'celular' : dev === 'pc' ? 'PC' : 'sin dato', ping === null ? 'ping —' : ping + ' ms', kills + '/' + deaths].join(' · ')), menu));
  }
  return [ul];
}
// El servidor configurado al que pertenece una sala oficial (las de más, que se abren solas, llevan una x y un número).
const confOf = (s) => last?.servidores.find((c) => s.id.split('-').slice(2).join('-').replace(/x\d+$/, '') === c.id);
const remove = (c) => confirmThen('¿Eliminar «' + c.nombre + '»?', 'Se cierra ahora, sale quien esté jugando, y se pierde su configuración.', 'ELIMINAR', () => act({ acto: 'eliminar', id: c.id }));
// Guardado, pero todavía sin sala: está abriendo, o el servidor no reporta.
function pending(c, live) {
  const card = el('article', 'sala of abriendo'),
    face = el('div', 'cara');
  face.style.setProperty('--m', 'url(/arte/mapa-' + c.mapa + '.jpg)');
  add(face, el('h3', '', c.nombre), el('p', 'sub', live ? 'Abriendo. Tarda unos 15 segundos.' : 'Va a abrir cuando el servidor vuelva a reportar.'), el('i', 'barra'));
  return add(card, face, add(el('div', 'pies'), button('Configurar', () => openTaller(c)), button('Eliminar', () => remove(c))));
}
function room(s, own, i) {
  const a = s.ahora,
    card = el('article', 'sala' + (own ? ' of' : '') + (own && !s.abierta ? ' cerrada' : '')),
    face = el('div', 'cara'),
    data = el('div', 'dato'),
    feet = el('div', 'pies');
  if (!met.has(s.id)) met.add(s.id), card.classList.add('nueva'), (card.style.animationDelay = i * 0.05 + 's');
  face.style.setProperty('--m', 'url(/arte/mapa-' + s.mapa + '.jpg)');
  add(face, el('h3', '', s.nombre), el('p', 'sub', [MAPA[s.mapa], MODO[s.modo], s.tropas ? s.tropas + ' vs ' + s.tropas : own ? 'sin bots' : '', ...(s.reglas || []).map((r) => r.toLowerCase())].filter(Boolean).join(' · ')));
  if (a) {
    const t = el('div', 'tanteo'),
      bar = el('i'),
      [x, y] = [el('u', 'a'), el('u', 'b')];
    x.style.flexGrow = a.p[0] || (a.p[1] ? 0 : 1);
    y.style.flexGrow = a.p[1] || (a.p[0] ? 0 : 1);
    add(face, add(t, el('b', 'a', a.p[0]), add(bar, x, y), el('b', 'b', a.p[1])));
  }
  const fact = (k, v) => add(el('span'), k + ' ', el('b', '', v));
  const pings = (a?.j || []).map((p) => p[2]).filter((p) => p !== null).sort((p, q) => p - q);
  add(
    data,
    fact('Personas', s.gente + ' de ' + s.tope),
    a ? fact('Quedan', a.f === 'waiting' ? 'esperando gente' : a.f === 'ended' ? 'terminó' : clock(a.r)) : null,
    fact('Ping', pings.length ? pings[pings.length >> 1] + ' ms' : 'sin datos'),
    own ? fact('Paso', n1(s.paso, 1) + ' ms') : fact('Abierta hace', ago(s.edad)),
    own ? null : fact('Aloja', s.equipo === 'cel' ? 'un celular' : 'una PC'),
    own ? null : fact('Versión', s.version || '¿?'),
    s.clave ? fact('Con', 'contraseña') : null,
  );
  const conf = own && confOf(s);
  if (conf) feet.append(button('Configurar', () => openTaller(conf, s.gente)));
  if (own && !s.abierta) feet.append(button('Volver a abrir', () => act({ acto: 'abrir', sala: s.id })));
  feet.append(button('Reiniciar partida', () => confirmThen('¿Reiniciar «' + s.nombre + '»?', 'El puntaje vuelve a cero y todos reaparecen en su base. Nadie sale de la sala.', 'REINICIAR', () => act({ acto: 'reiniciar', sala: s.id }))));
  if (!own || s.abierta) feet.append(button('Cerrar sala', () => confirmThen('¿Cerrar «' + s.nombre + '»?', (s.gente ? some(s.gente, 'persona sale', 'personas salen') + ' de la partida. ' : '') + (own ? 'Queda cerrada hasta que la vuelvas a abrir.' : 'Quien la creó puede abrir otra.'), 'CERRAR', () => act({ acto: 'cerrar', sala: s.id }))));
  if (conf) feet.append(button('Eliminar', () => remove(conf)));
  return add(card, face, data, ...people(s, own), feet);
}
function gauge(key, name, value, unit, extra, high, top) {
  const box = el('div', 'medida' + (high ? ' alta' : ''));
  add(box, el('small', '', name), el('b', '', value === null ? '—' : value), el('em', '', value === null ? ' sin dato' : ' ' + unit + (extra ? ' · ' + extra : '')));
  const t = trail[key] || [];
  if (t.length > 1) {
    const max = top || Math.max(...t, 1e-6) * 1.15,
      s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
      p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 100 30');
    s.setAttribute('preserveAspectRatio', 'none');
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', t.map((v, i) => (i ? 'L' : 'M') + ((100 * i) / (t.length - 1)).toFixed(1) + ' ' + (29 - 28 * Math.min(1, v / max)).toFixed(1)).join(''));
    s.append(p);
    box.append(s);
  }
  return box;
}
function machine(o) {
  const e = o.equipo,
    push = (k, v) => v !== null && ((trail[k] ||= []).push(v), trail[k].length > 60 && trail[k].shift()),
    step = o.salas.reduce((a, s) => a + s.paso, 0),
    net = (v) => (v === null ? null : n1((v * 8) / 1e6, 1)),
    gb = (v) => n1(v / 1e9, 1);
  push('cpu', e.cpu), push('mem', e.mem === null ? null : (100 * e.mem) / e.memTotal), push('paso', step), push('sube', e.sube), push('baja', e.baja);
  $('equipo').replaceChildren(
    gauge('cpu', 'Procesador', e.cpu === null ? null : n1(e.cpu), '%', e.propia === null ? '' : 'juego ' + n1(e.propia) + ' %', e.cpu > 80, 100),
    gauge('mem', 'Memoria', e.mem === null ? null : gb(e.mem), 'de ' + gb(e.memTotal || 0) + ' GB', '', e.mem / e.memTotal > 0.85, 100),
    gauge('paso', 'Paso, todas las salas', n1(step, 1), 'de 33 ms', '', step > 20, 33.3),
    gauge('sube', 'Red, sube', net(e.sube), 'Mb/s'),
    gauge('baja', 'Red, baja', net(e.baja), 'Mb/s'),
    gauge('disco', 'Disco', e.disco === null ? null : gb(e.disco), 'de ' + gb(e.discoTotal || 0) + ' GB', '', e.disco / e.discoTotal > 0.85),
  );
}
function chart(d) {
  const list = d[graph],
    top = Math.max(4, ...list.map((q) => q.v || 0)),
    step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => top / s <= 4) || 2000,
    high = Math.ceil(top / step) * step;
  put('grafico', [graph, list], () => {
    const field = el('div', 'campo'),
      axis = el('div', 'eje'),
      tip = el('div', 'pista');
    tip.hidden = true;
    for (let v = step; v <= high; v += step) {
      const r = add(el('div', 'raya'), el('span', '', v));
      r.style.bottom = (100 * v) / high + '%';
      field.append(r);
    }
    list.forEach((q, i) => {
      const c = add(el('button', 'col' + (q.v === null ? ' sin' : '')), el('i')),
        words = q.t + ': ' + (q.v === null ? 'sin muestras' : 'máximo ' + q.v + ', promedio ' + n1(q.p, 1));
      c.type = 'button';
      c.style.setProperty('--v', (100 * (q.v || 0)) / high + '%');
      c.style.setProperty('--i', i);
      c.setAttribute('aria-label', words);
      c.onmouseenter = c.onfocus = () => {
        tip.textContent = words;
        tip.hidden = false;
        tip.style.left = 'clamp(6rem,calc(2rem + (100% - 2rem)*' + (i + 0.5) / list.length + '),calc(100% - 6rem))';
      };
      c.onmouseleave = c.onblur = () => (tip.hidden = true);
      field.append(c);
      axis.append(el('span', '', i % (graph === 'horas' ? 4 : 6) ? '' : q.t));
    });
    return [field, axis, tip];
  });
  $('notag').textContent = 'Lo más alto de cada ' + (graph === 'horas' ? 'hora' : 'día') + '. Cuenta a las personas en partidas por internet; la práctica con bots y el mismo wifi no se miden. Rayado: sin muestras.';
}
for (const b of document.querySelectorAll('.elige button'))
  b.onclick = () => {
    graph = b.dataset.g;
    for (const o of document.querySelectorAll('.elige button')) o.classList.toggle('on', o === b);
    if (last) chart(last);
  };
function split(id, counts, empty) {
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  put(id, counts, () =>
    all
      ? Object.entries(counts).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
          const p = add(el('div', 'parte'), el('span', '', k), el('i'), el('b', '', n));
          p.querySelector('i').style.setProperty('--v', (100 * n) / all + '%');
          return p;
        })
      : [none(empty)],
  );
}
const shownBy = {};
function roll(id, to) {
  const from = shownBy[id] || 0,
    t0 = performance.now();
  shownBy[id] = to;
  if (from === to) return void ($(id).textContent = to);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 600);
    $(id).textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1 && shownBy[id] === to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function signal(d) {
  const live = d.oficiales.filter((o) => o.hace <= 14),
    s = $('senal');
  let bad = true,
    text;
  if (!d.vinculado) text = 'El servidor oficial todavía no está vinculado con el sitio: falta poner su clave.';
  else if (live.length) (bad = false), (text = 'Servidor oficial al día. Versión ' + live.map((o) => o.version + (o.saliendo ? ' (terminando partidas)' : '')).join(' y ') + ', encendido hace ' + ago(live[0].equipo.encendido || 0) + '.');
  else text = d.oficiales.length ? 'El servidor oficial NO REPORTA desde hace ' + ago(Math.min(...d.oficiales.map((o) => o.hace))) + '. Las salas oficiales no se ven en el juego.' : 'El servidor oficial está vinculado, pero no reportó en las últimas 24 horas.';
  s.textContent = text;
  s.className = bad ? 'mal' : 'bien';
  return live;
}
function draw(d) {
  last = d;
  const live = signal(d),
    main = live.find((o) => !o.saliendo) || live[0],
    own = live.flatMap((o) => o.salas),
    all = [...own, ...d.salas];
  roll('n', d.abiertos);
  $('desdeya').textContent = d.minima ? 'Ahora se pide la ' + d.minima + ' o más nueva. Con 0 se deja de pedir.' : 'Ahora no se pide ninguna.';
  roll('j', d.conectados[0] + d.conectados[1]);
  $('reparto').textContent = d.conectados[0] + ' en oficiales, ' + d.conectados[1] + ' en salas de jugadores';
  if (main) machine(main);
  else $('equipo').replaceChildren(), Object.keys(trail).forEach((k) => delete trail[k]);
  const waiting = d.servidores.filter((c) => !own.some((s) => confOf(s) === c));
  $('nuevo').disabled = d.servidores.length >= d.maximo;
  $('nuevo').title = $('nuevo').disabled ? 'El VPS aguanta ' + d.maximo + ' a la vez' : '';
  put('oficiales', [own, d.servidores], () => (own.length || (d.vinculado && waiting.length) ? [...own.map((s, i) => room(s, true, i)), ...waiting.map((c) => pending(c, live.length))] : [none(d.vinculado ? 'Sin datos: el servidor oficial no está reportando.' : 'Van a aparecer cuando el servidor oficial esté instalado y vinculado.')]));
  put('propias', d.salas, () => (d.salas.length ? d.salas.map((s, i) => room(s, false, i)) : [none('Nadie tiene una sala abierta ahora.')]));
  chart(d);
  const dev = { PC: 0, Celular: 0, 'Sin dato': 0 },
    ver = {};
  for (const s of all) for (const p of s.ahora?.j || []) dev[p[1] === 'pc' ? 'PC' : p[1] === 'cel' ? 'Celular' : 'Sin dato']++;
  for (const o of live) ver[o.version || '¿?'] = (ver[o.version || '¿?'] || 0) + o.salas.reduce((a, s) => a + s.gente, 0);
  for (const s of d.salas) ver[s.version || '¿?'] = (ver[s.version || '¿?'] || 0) + s.gente;
  split('aparatos', dev, 'Nadie está jugando ahora.');
  split('versiones', ver, 'Nadie está jugando ahora.');
  const line = (text, small, cls) => add(el('div', 'renglon'), el('span', '', text), el('small', cls, small));
  put('reportes', d.reportes, () =>
    d.reportes.length
      ? d.reportes.map((r) => {
          const a = add(el('a', 'renglon'), el('span', '', (r.estado === 'nuevo' ? '● ' : '') + (TIPO[r.tipo] || '') + ': ' + (r.texto || 'sin comentario')), el('small', '', new Date(r.fecha * 1000).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) + ' · ' + (r.version || '¿?')));
          a.href = '/reportes/#r' + r.codigo;
          return a;
        })
      : [none('No hay reportes.')],
  );
  const when = (t) => new Date(t * 1000).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  // De los que tocan un servidor: cuántos entran, y a los demás qué los frena.
  put('entradas', d.entradas, () => {
    const sum = (q, r) => d.entradas.reduce((a, e) => a + (e.que === q && (!r || e.red === r) ? e.n : 0), 0),
      all = d.entradas.reduce((a, e) => a + e.n, 0);
    if (!all) return [none('Todavía no hay datos: los junta la versión 140 o más nueva.')];
    return [
      ['entro', 'Entraron', ''],
      ['lejos', 'No llegan al servidor', 'su red o un bloqueador lo tapa'],
      ['bloqueado', 'Llegan, pero les cortan el juego', 'filtro de la red o VPN'],
      ['tiempo', 'Tardó demasiado', 'conexión muy lenta'],
      ['cortada', 'Se les cortó al entrar', ''],
      ['rechazo', 'El servidor no los dejó', 'lleno, bloqueado o versión vieja'],
    ].flatMap(([k, name, why]) => {
      const n = sum(k);
      if (!n && k !== 'entro') return [];
      const row = add(el('div', 'entrada' + (k === 'entro' ? ' bien' : '')), el('span', '', name), el('b', '', n + ' · ' + Math.round((n / all) * 100) + '%'), el('i'), el('small', '', [why, ...[['wifi', 'wifi'], ['datos', 'datos móviles']].map(([r, t]) => (sum(k, r) ? sum(k, r) + ' con ' + t : ''))].filter(Boolean).join(' · ')));
      row.style.setProperty('--k', n / all);
      return [row];
    });
  });
  // Uno por uno: a quién le pasó, qué fue y qué conviene decirle.
  const CAUSA = {
    lejos: (f) => (f.ms && f.ms < 1500 ? ['Su red le bloquea la dirección del servidor', 'Que pruebe con otra red, o que apague el bloqueador de anuncios, el antivirus o la VPN.'] : ['El servidor no le contesta', 'Su red no llega al servidor. Que pruebe con otra red o con datos móviles.']),
    bloqueado: () => ['Llega al servidor, pero le cortan la conexión del juego', 'Suele ser una red de trabajo o de escuela, un antivirus o una VPN.'],
    tiempo: () => ['Tardó demasiado', 'Conexión muy lenta o inestable.'],
    cortada: (f) => [f.propia ? 'No pudo conectarse con quien creó la partida' : 'Se le cortó al entrar', f.propia ? 'Alguna de las dos redes no deja la conexión directa. Los servidores oficiales no tienen ese problema.' : 'Si se repite, mirá los errores del servidor.'],
    rechazo: (f) => ['El servidor no lo dejó entrar', f.texto],
    carga: (f) => ['Se quedó en la pantalla de carga', 'Al teléfono no le alcanza la memoria o tiene Android System WebView viejo. ' + f.texto],
  };
  put('fallas', d.fallas, () =>
    d.fallas.length
      ? d.fallas.map((f) => {
          const [que, consejo] = (CAUSA[f.que] || CAUSA.cortada)(f),
            r = add(el('div', 'renglon'), el('span', '', (f.nombre || 'Sin registrar') + ': ' + que), el('small', '', when(f.fecha)));
          r.append(el('small', 'porque', [consejo, f.sala && 'Quiso entrar a «' + f.sala + '»', f.equipo === 'cel' ? 'celular' : 'PC', { wifi: 'wifi', datos: 'datos móviles' }[f.red], f.version && 'versión ' + f.version, f.pais].filter(Boolean).join(' · ')));
          return r;
        })
      : [none('Nadie tuvo problemas. Acá aparece cada persona que no pudo entrar, con el motivo (desde la versión 141).')],
  );
  $('cuantosn').textContent = d.nombres.length || '';
  const busca = $('busca').value.trim().toLowerCase(),
    cuales = d.nombres.filter((n) => n.nombre.toLowerCase().includes(busca));
  put('nombres', cuales, () =>
    cuales.length
      ? cuales.map((n) => {
          const r = line(n.nombre, (n.hasta ? 'nombre anterior, reservado hasta el ' + new Date(n.hasta * 1000).toLocaleDateString('es-AR') : 'usado por última vez el ' + when(n.visto)) + (n.progreso ? ' · con progreso' : ''));
          r.append(button('Liberar', () => confirmThen('¿Liberar «' + n.nombre + '»?', 'Lo va a poder elegir cualquiera. Si quien lo tiene vuelve a abrir el juego antes de que otro lo elija, lo recupera.', 'LIBERAR', () => act({ acto: 'soltar', canon: n.canon }))));
          return r;
        })
      : [none(d.nombres.length ? 'Ningún nombre coincide.' : 'Todavía no se registró nadie.')],
  );
  put('errores', [d.errores, live.length > 0], () => (d.errores.length ? d.errores.map((e) => add(el('div', 'renglon'), el('small', '', when(e.fecha)), el('pre', '', e.texto))) : [none(live.length ? 'Ninguno en los últimos 3 días.' : 'Sin errores guardados. Ojo: el servidor no está reportando.')]));
  put('registro', [d.registro, d.registro.map((r) => !+r.hecha && d.ahora - r.creada > 60)], () => (d.registro.length ? d.registro.map((r) => line(r.texto, +r.hecha ? when(r.creada) + ' · cumplida' : d.ahora - r.creada > 60 ? when(r.creada) + ' · la sala no contestó' : 'esperando a la sala…', +r.hecha ? '' : d.ahora - r.creada > 60 ? 'falla' : 'espera')) : [none('Todavía no hiciste ninguna acción.')]));
  put('bloqueos', d.bloqueos, () => (d.bloqueos.length ? d.bloqueos.map((b) => { const r = line(b.nombre, 'hasta el ' + new Date(b.hasta * 1000).toLocaleDateString('es-AR')); r.lastChild.after(button('Desbloquear', () => confirmThen('¿Desbloquear a ' + b.nombre + '?', 'Va a poder entrar otra vez.', 'DESBLOQUEAR', () => act({ acto: 'desbloquear', quien: b.marca })))); r.style.gridTemplateColumns = 'minmax(0,1fr) auto auto'; return r; }) : [none('Nadie está bloqueado.')]));
}
$('busca').oninput = () => last && draw(last);
$('nuevo').onclick = () => openTaller(null);
let timer = 0;
async function look() {
  clearTimeout(timer);
  if (!document.hidden) {
    try {
      const r = await fetch('?datos', { signal: AbortSignal.timeout(9000) });
      if (r.status === 401) return location.reload();
      if (!r.ok) throw Error();
      const d = await r.json();
      fails = 0;
      if (!held || performance.now() - held > 5000) draw(d);
    } catch (e) {
      if (++fails > 1) ($('senal').textContent = 'El panel perdió la conexión con el sitio: lo que ves es de hace ' + ago(last ? Date.now() / 1000 - last.ahora : 0) + '.'), ($('senal').className = 'mal');
    }
  }
  timer = setTimeout(look, 3000);
}
document.addEventListener('visibilitychange', () => document.hidden || look());
look();
