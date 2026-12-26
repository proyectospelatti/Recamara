// Reglas de una partida propia (CREAR PARTIDA → REGLAS): cámara, granadas, vehículos, clases, armas y accesorios.
// Solo se puede sacar o limitar. Nadie que crea una partida puede regalar lo que se desbloquea con el rango: eso queda en
// manos del dueño del juego, en su panel. Por eso las armas con las que se empieza no se pueden prohibir.
import { MAPS } from './map.js';
import { GARAGE, LAUNCHER, ROLES, SECONDARIES, WEAPONS, cleanGarage } from './shared.js';
import { ZONES } from './armory-data.js';
import { rangoArma } from './rangos.js';
import { carteles, limpiaNorma } from './normas.js';
const BASICAS = new Set([...new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])].filter((g) => rangoArma(g, 'permanente') <= 1));
export const vacias = () => ({ vista: 0, clases: [], armas: [], piezas: [], granadas: false });
// La norma tal como la puede poner un jugador.
export const normaPropia = (o) => limpiaNorma(o && { ...o, armas: (Array.isArray(o.armas) ? o.armas : []).filter((g) => !BASICAS.has(g)) });
const AUTOS = { quad: 'Cuatriciclo', jeep: '4×4', truck: 'Camioneta 12,7', cargo: 'Camión', ifv: 'Blindado', tank: 'Tanque' },
  RITMO = [['NO', () => 0], ['RÁPIDO', (d) => Math.round(d / 2)], ['NORMAL', (d) => d], ['LENTO', (d) => Math.min(250, d * 2)]];
export const CSS = `
#srv .tabs{display:flex;gap:.35rem}
#srv .tabs button{min-height:2.9rem;padding:0 1.1rem;letter-spacing:.08em;color:#b9c4bd}
#srv .tabs .on{border-color:var(--gold);color:#ffe9bd;background:linear-gradient(150deg,#efb85c38,#132022 75%)}
#srv .tabs button small{margin-left:.5rem;padding:.05rem .4rem;font:800 .8rem Narrow;color:#14100a;background:var(--gold)}
#srv .tabs button small:empty{display:none}
#srv .law{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding-right:.5rem;scrollbar-width:thin;scrollbar-color:#84d5fa55 transparent;min-height:0}
#srv .law section{position:static;display:block;width:auto;height:auto;padding:0;background:none;overflow:visible;margin-bottom:1rem;animation:srvLine .35s ease-out backwards;animation-delay:var(--w,0s)}
#srv .law .cap{margin-bottom:.45rem}
#srv .law h4{margin:.55rem 0 .3rem;font:700 .95rem Narrow;letter-spacing:.05em;color:#cfd6ce}
#srv .chips{display:flex;flex-wrap:wrap;gap:.35rem}
#srv .chips button{min-height:2.7rem;padding:0 .85rem;font-size:.95rem;letter-spacing:.03em;color:#6f7a74;text-decoration:line-through;text-decoration-color:#ff8d66}
#srv .chips .on{color:#eceee4;text-decoration:none;border-color:#84d5fa66;background:linear-gradient(150deg,#84d5fa24,#132022 75%)}
#srv .chips button:disabled{cursor:default;border-style:dashed;opacity:.75}
#srv .cars{display:grid;grid-template-columns:1fr 1fr;gap:.5rem 1rem}
#srv .cars>div{display:grid;gap:.2rem}
#srv .cars b{font:700 .95rem Narrow;letter-spacing:.05em}
#srv .cars .opts button{min-height:2.6rem;font-size:.85rem}
#srv .law .nota{margin:0;font:600 .88rem/1.35 Barlow,sans-serif;color:#a9b5ae}
@media (pointer:coarse){#srv .chips button,#srv .cars .opts button,#srv .tabs button{min-height:3.2rem}}
@media (max-width:760px){#srv .cars{grid-template-columns:1fr}}
`;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (tag === 'button') e.type = 'button';
  return e;
};
// Cuántas cosas cambió respecto de una partida común.
export function cuantas(norma, garage) {
  return carteles(normaPropia(norma)).length + (Object.entries(GARAGE).some(([k, d]) => garage[k] !== d) ? 1 : 0);
}
// Dibuja la pantalla en box. norma y garage se cambian en el lugar; cambio() avisa.
export function dibujar(box, norma, garage, mapa, cambio) {
  const de = (cap, ...hijos) => {
      const s = el('section');
      s.style.setProperty('--w', box.children.length * 0.05 + 's');
      s.append(el('div', 'cap', cap), ...hijos);
      box.append(s);
    },
    // Botones que se prenden y se apagan. lista: lo prohibido. fijo: lo que no se puede sacar.
    fichas = (lista, items, fijo = () => false) => {
      const c = el('div', 'chips');
      for (const [id, nombre] of items) {
        const b = el('button', '', nombre),
          pinta = () => (b.classList.toggle('on', !lista.includes(id)), b.setAttribute('aria-pressed', !lista.includes(id)));
        if (fijo(id)) (b.disabled = true), (b.title = 'Con esta empiezan todos: siempre está');
        b.onclick = () => {
          const i = lista.indexOf(id);
          i < 0 ? lista.push(id) : lista.splice(i, 1);
          pinta();
          cambio();
        };
        pinta();
        c.append(b);
      }
      return c;
    },
    uno = (items, es, elegir) => {
      const o = el('div', 'opts');
      for (const [v, nombre] of items) {
        const b = el('button', es(v) ? 'on' : '', nombre);
        b.onclick = () => {
          elegir(v);
          for (const x of o.children) x.classList.toggle('on', x === b);
          cambio();
        };
        o.append(b);
      }
      return o;
    };
  box.replaceChildren();
  de('CÁMARA', uno([[0, 'A ELECCIÓN'], [1, 'SOLO 1ª PERSONA'], [3, 'SOLO 3ª PERSONA']], (v) => norma.vista === v, (v) => (norma.vista = v)));
  de('GRANADAS', uno([[false, 'CON GRANADAS'], [true, 'SIN GRANADAS']], (v) => norma.granadas === v, (v) => (norma.granadas = v)));
  const cars = el('div', 'cars');
  for (const [k, d] of Object.entries(GARAGE)) {
    if ((k === 'cargo' && mapa !== 'istmo') || MAPS[mapa]?.aPie) continue;
    const f = el('div'),
      cerca = RITMO.reduce((a, r) => (Math.abs(r[1](d) - garage[k]) < Math.abs(a[1](d) - garage[k]) ? r : a));
    f.append(el('b', '', AUTOS[k]), uno(RITMO.map((r) => [r, r[0]]), (r) => r === cerca, (r) => (garage[k] = r[1](d))));
    cars.append(f);
  }
  if (cars.firstChild) de('VEHÍCULOS: CUÁNTO TARDAN EN VOLVER', cars);
  de('CLASES PERMITIDAS', fichas(norma.clases, ROLES.map((r, i) => [i, r.glyph + ' ' + r.name])));
  const vistas = new Set(),
    armas = ROLES.map((r) => {
      const mias = r.primaries.filter((g) => !vistas.has(g) && vistas.add(g));
      return [el('h4', '', r.name), fichas(norma.armas, mias.map((g) => [g, WEAPONS[g].name]), (g) => BASICAS.has(g))];
    }).flat();
  de('ARMAS PERMITIDAS', el('p', 'nota', 'Cada jugador usa las que ya desbloqueó con su rango. Las que sacás acá no las lleva nadie. Las punteadas son con las que se empieza.'), ...armas, el('h4', '', 'SECUNDARIAS Y COHETES'), fichas(norma.armas, [...SECONDARIES, LAUNCHER].map((g) => [g, WEAPONS[g].name]), (g) => BASICAS.has(g)));
  de('ACCESORIOS PERMITIDOS', ...ZONES.flatMap((z) => [el('h4', '', z.title), fichas(norma.piezas, z.options.slice(1).map((o) => [z.key + '.' + o.key, o.name]))]));
  const todo = el('button', 'back', 'VOLVER A LO NORMAL');
  todo.onclick = () => {
    Object.assign(norma, vacias());
    Object.assign(garage, cleanGarage());
    dibujar(box, norma, garage, mapa, cambio);
    cambio();
  };
  box.append(todo);
}
