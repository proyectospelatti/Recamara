// El taller: crear y configurar un servidor oficial. Todo arranca permitido; se toca lo que NO va. Guarda por el mismo
// camino que las demás acciones (act, en panel.js) y el servidor revisa todo otra vez.
'use strict';
const AUTO = {
  quad: '<circle cx="14" cy="27" r="6"/><circle cx="42" cy="27" r="6"/><path d="M8 20c4-5 11-5 14-1l4 3h6l3-4c4-3 10-3 13 2M24 19l3-5h7l3 4M40 16l-3-7h-4"/>',
  jeep: '<circle cx="14" cy="28" r="5"/><circle cx="42" cy="28" r="5"/><path d="M9 27H5V16l12-1 5-8h20l3 8h6v12h-4M19 28h18M22 7l-2 8h25M32 7v8"/>',
  truck: '<circle cx="14" cy="28" r="5"/><circle cx="43" cy="28" r="5"/><path d="M9 27H4v-8l9-2 5-7h11v9h23v8h-4M19 28h19M38 19v-7M31 9l14 3"/>',
  cargo: '<circle cx="12" cy="28" r="4.500"/><circle cx="36" cy="28" r="4.500"/><circle cx="47" cy="28" r="4.500"/><path d="M7 27H3V16l4-6h9v14M20 24V6c10-3 22-3 32 0v18H18M17 28h14M28 5v19M40 4.500V24"/>',
  ifv: '<circle cx="12" cy="28" r="4"/><circle cx="23" cy="28" r="4"/><circle cx="34" cy="28" r="4"/><circle cx="45" cy="28" r="4"/><path d="M4 22l7-8h36l5 9-3 3H6zM24 14l2-6h13l2 6M26 10H8"/>',
  tank: '<path d="M8 22h42l3 4-4 6H10l-6-6zM12 22l4-5h30l3 5M22 17l2-8h16l5 8M23 12H2"/><circle cx="14" cy="27" r="2"/><circle cx="24" cy="27" r="2"/><circle cx="34" cy="27" r="2"/><circle cx="44" cy="27" r="2"/>',
};
const CAMARA = [
  [0, 'Libre', 'Cada uno elige', '<circle cx="18" cy="18" r="7"/><path d="M3 18c8-13 22-13 30 0-8 13-22 13-30 0zM39 27l4-8 4 8M43 9v10"/><circle cx="43" cy="7" r="3"/>'],
  [1, 'Primera persona', 'Todos por los ojos', '<circle cx="25" cy="18" r="7"/><path d="M7 18c9-15 27-15 36 0-9 15-27 15-36 0z"/><circle cx="25" cy="18" r="1.500"/>'],
  [3, 'Tercera persona', 'Todos desde atrás', '<circle cx="17" cy="9" r="4"/><path d="M10 31l3-15h8l3 15M35 13h9v9h-9zM35 16l-5-3v9l5-3"/>'],
];
let catalog = null,
  draft = null;
const uno = (s) => $('taller').querySelector(s);
async function openTaller(from, people = 0) {
  try {
    catalog ||= await (await fetch('catalogo.json?v=1')).json();
  } catch {
    return echo('No se pudo abrir. Revisá tu conexión.', true);
  }
  draft = structuredClone(from || { id: '', nombre: '', mapa: 'valle', modo: 'bandos', tropas: 16, nivel: 1, tope: 32, vehiculos: [], norma: { vista: 0, clases: [], armas: [], piezas: [], granadas: false } });
  draft.gente = people;
  build();
  $('taller').showModal();
  uno('.hoja2').scrollTop = 0;
}
// Fichas que se prenden y se apagan. list: lo prohibido.
function chips(items, list, repaint, cls = '') {
  const box = el('div', 'fichas ' + cls);
  for (const it of items) {
    const b = el('button', 'ficha');
    b.type = 'button';
    if (it.svg) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 56 36" aria-hidden="true">' + it.svg + '</svg>');
    add(b, el('b', '', it.nombre), it.tipo ? el('small', '', it.tipo) : null);
    const show = () => (b.classList.toggle('no', list.includes(it.id)), b.setAttribute('aria-pressed', !list.includes(it.id)));
    b.onclick = () => {
      const at = list.indexOf(it.id);
      at < 0 ? list.push(it.id) : list.splice(at, 1);
      show();
      repaint();
    };
    b.show = show;
    show();
    box.append(b);
  }
  return box;
}
function group(title, items, list, cls, extra) {
  const head = el('div', 'cabeza'),
    all = button('', () => {
      const off = items.every((it) => list.includes(it.id));
      for (const it of items) {
        const at = list.indexOf(it.id);
        if (off && at >= 0) list.splice(at, 1);
        if (!off && at < 0) list.push(it.id);
      }
      box.querySelectorAll('.ficha').forEach((b) => b.show());
      paint();
    });
  const count = el('small'),
    paint = () => {
      const n = items.filter((it) => !list.includes(it.id)).length;
      count.textContent = n === items.length ? 'todo permitido' : n ? n + ' de ' + items.length : 'nada';
      all.textContent = n ? 'Quitar todo' : 'Permitir todo';
      resume();
    },
    box = chips(items, list, paint, cls);
  add(head, el('h4', '', title), count, items.length > 1 ? all : null);
  const g = add(el('div', 'grupo'), head, box, extra);
  setTimeout(paint);
  return g;
}
// Elegir una entre varias.
function choice(items, get, set, cls = '') {
  const box = el('div', 'elegir ' + cls);
  const show = () => [...box.children].forEach((b, i) => (b.classList.toggle('on', items[i][0] === get()), b.setAttribute('aria-pressed', items[i][0] === get())));
  for (const [v, name, text, svg, map] of items) {
    const b = el('button');
    b.type = 'button';
    if (map) b.style.setProperty('--m', 'url(/arte/mapa-' + map + '.jpg)');
    if (svg) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 50 36" aria-hidden="true">' + svg + '</svg>');
    add(b, el('b', '', name), text ? el('small', '', text) : null);
    b.onclick = () => (set(v), show(), resume());
    box.append(b);
  }
  show();
  box.show = show;
  return box;
}
function slider(name, min, max, step, get, set, say) {
  const l = el('label', 'regla'),
    out = el('output'),
    r = el('input');
  Object.assign(r, { type: 'range', min, max, step });
  const show = () => ((r.value = get()), (out.textContent = say(get())), r.style.setProperty('--p', (100 * (get() - r.min)) / (r.max - r.min) + '%'));
  r.oninput = () => (set(+r.value), show(), resume());
  add(l, add(el('span'), name, out), r);
  l.show = show;
  l.input = r;
  show();
  return l;
}
const part = (title, text, ...k) => add(el('section', 'tramo'), add(el('div', 'rotulo'), el('h3', '', title), text ? el('p', '', text) : null), add(el('div'), ...k));
function build() {
  const d = draft,
    n = d.norma,
    box = $('taller'),
    face = el('div', 'frente');
  const name = el('input');
  Object.assign(name, { maxLength: 32, value: d.nombre, placeholder: 'Nombre del servidor', id: 'tnombre', autocomplete: 'off' });
  name.setAttribute('aria-label', 'Nombre del servidor');
  name.oninput = () => ((d.nombre = name.value), resume());
  add(face, el('p', 'sobre', d.id ? 'CONFIGURAR SERVIDOR' : 'SERVIDOR NUEVO'), name, el('p', 'cuenta'));
  const troops = slider('Soldados por bando', 2, 16, 1, () => Math.max(2, d.tropas), (v) => (d.tropas = v), (v) => v + ' vs ' + v),
    level = choice([[0, 'Recluta'], [1, 'Soldado'], [2, 'Veterano']], () => d.nivel, (v) => (d.nivel = v)),
    sides = choice([['bandos', 'Dos bandos', 'Personas en los dos lados'], ['juntos', 'Todos contra bots', 'Las personas van del mismo lado']], () => d.modo, (v) => ((d.modo = v), limit())),
    bots = add(el('div', 'conbots'), troops, sides, el('p', 'chico', 'Dificultad'), level),
    people = slider('Personas como máximo', 2, 32, 1, () => d.tope, (v) => (d.tope = v), String);
  function limit() {
    const top = d.tropas && d.modo === 'juntos' ? 16 : 32;
    people.input.max = top;
    d.tope = Math.min(d.tope, top);
    people.show();
  }
  const hasBots = choice([[true, 'Con bots', 'Llenan los lugares libres'], [false, 'Sin bots', 'Solo personas']], () => d.tropas > 0, (v) => {
    d.tropas = v ? d.tropas || 16 : 0;
    if (v && d.modo === 'personas') d.modo = 'bandos';
    bots.classList.toggle('plegado', !v);
    bots.inert = !v;
    troops.show();
    sides.show();
    limit();
  });
  bots.classList.toggle('plegado', !d.tropas);
  bots.inert = !d.tropas;
  limit();
  const guns = (ids) => ids.map((g) => catalog.armas.find((a) => a.id === g)),
    seen = new Set();
  const boom = [{ id: 'granadas', nombre: 'Granadas', tipo: 'De mano' }, { ...catalog.armas.find((a) => a.id === 6) }],
    boomList = [...(n.granadas ? ['granadas'] : []), ...(n.armas.includes(6) ? [6] : [])];
  draft.listo = () => {
    n.granadas = boomList.includes('granadas');
    n.armas = n.armas.filter((g) => g !== 6);
    if (boomList.includes(6)) n.armas.push(6);
  };
  const sheet = add(
    el('div', 'hoja2'),
    part('Mapa', '', choice(Object.entries(MAPA).map(([k, v]) => [k, v, '', '', k]), () => d.mapa, (v) => ((d.mapa = v), face.style.setProperty('--m', 'url(/arte/mapa-' + v + '.jpg)')), 'mapas2')),
    part('Soldados', 'Los bots le dejan el lugar a cada persona que entra.', hasBots, bots, people),
    part('Cámara', '', choice(CAMARA, () => n.vista, (v) => (n.vista = v))),
    part('Vehículos', 'Tocá los que no van.', group('En el mapa', catalog.vehiculos.map((v) => ({ ...v, svg: AUTO[v.id] })), d.vehiculos, 'autos', el('p', 'chico', 'En El Istmo, los camiones de carga llevan los suministros: sin ellos no hay reabastecimiento.'))),
    part('Clases', '', group('Clases permitidas', catalog.clases.map((c, i) => ({ id: i, nombre: c.nombre })), n.clases)),
    part('Armas', 'Quien traiga un arma que no va recibe otra parecida.', ...catalog.clases.map((c) => group(c.nombre, guns(c.armas.filter((g) => !seen.has(g) && seen.add(g))), n.armas)), group('Pistolas', guns(catalog.secundarias), n.armas), group('Explosivos', boom, boomList)),
    part('Accesorios', '', ...catalog.piezas.map((z) => group(z.nombre, z.opciones.map((o) => ({ id: z.id + '.' + o.id, nombre: o.nombre })), n.piezas))),
  );
  face.style.setProperty('--m', 'url(/arte/mapa-' + d.mapa + '.jpg)');
  const save = button(d.id ? 'GUARDAR' : 'CREAR SERVIDOR', async () => {
    if (d.nombre.trim().length < 3) return echo('Poné un nombre de 3 letras o más.', true), name.focus();
    draft.listo();
    const { gente, listo, ...servidor } = draft;
    save.disabled = true;
    if (await act({ acto: 'guardar', servidor })) box.close();
    save.disabled = false;
  });
  const quit = button('Cancelar', () => box.close());
  quit.className = 'suave';
  box.replaceChildren(face, sheet, add(el('div', 'base'), el('p', 'chico', d.id ? 'Al guardar, el servidor se reinicia' + (d.gente ? ' y ' + some(d.gente, 'persona tiene', 'personas tienen') + ' que volver a entrar.' : '.') : 'Abre solo, unos 15 segundos después de crearlo.'), quit, save));
  resume();
}
// Resumen de una línea, arriba, siempre al día.
function resume() {
  const p = uno('.cuenta');
  if (!p) return;
  const d = draft,
    n = d.norma,
    v = catalog.vehiculos.length - d.vehiculos.length;
  p.textContent = [MAPA[d.mapa], d.tropas ? d.tropas + ' vs ' + d.tropas + (d.modo === 'juntos' ? ' contra bots' : ' con bots') : 'sin bots', 'hasta ' + d.tope + ' personas', n.vista ? 'solo ' + n.vista + 'ª persona' : 'cámara libre', v ? (v === catalog.vehiculos.length ? 'todos los vehículos' : some(v, 'vehículo', 'vehículos')) : 'sin vehículos'].join('  ·  ');
}
