// Armería, la parte que no dibuja: zonas del arma, opciones de cada una, por qué una pieza no va
// en un arma y qué cambia al ponerla. Los números salen de weaponOf y gunKit, los mismos que usa
// el servidor: lo que dice la armería es lo que pasa.
import { LAUNCHER, ROCKET, KIT, SUPP_STYLE, styleOf, WEAPONS, weaponOf, gunKit, isShort, ROLES, SECONDARIES, LMG, SNIPER, SHOTGUN, REVOLVER } from './shared.js';
import { KICK } from './gunplay.js';
const { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER, LIGHT, GREEN, SV, GV, OV, RV } = KIT;

// Tipo, una línea de carácter y el tipo corto que entra en la tira de armas.
export const GUN_INFO = {
  0: ['Rifle de asalto', 'Equilibrado, sirve para todo', 'Asalto'],
  1: ['Rifle de batalla', 'Pocos tiros y pesados', 'Batalla'],
  10: ['Rifle de asalto', 'Pega fuerte y patea más', 'Asalto'],
  2: ['Subfusil', 'Rápido de cerca', 'Subfusil'],
  12: ['Subfusil', 'El más firme de los cortos', 'Subfusil'],
  3: ['Subfusil 9 mm', 'Corto y liviano', 'Subfusil 9'],
  11: ['Escopeta', 'Letal a menos de 15 m', 'Escopeta'],
  7: ['Ametralladora', 'Caja de 100, mejor apoyada', 'Ametralladora'],
  14: ['Ametralladora', 'Tambor de 60, recarga rápido', 'Ametralladora'],
  8: ['Precisión', 'Cerrojo y mira 4× fija', 'Precisión'],
  13: ['Precisión', 'Semiautomático', 'Precisión'],
  4: ['Pistola .45', 'Pesada y contundente', '.45'],
  15: ['Pistola 9 mm', 'Muchos tiros, fácil de llevar', '9 mm'],
  16: ['Revólver .357', 'Seis tiros que pesan', 'Revólver'],
  6: ['Lanzacohetes', 'Un tiro contra blindados', 'Antitanque'],
  17: ['Pistola automática', 'Para salir de un apuro', 'Automática'],
};

// Zonas del arma. bits: qué enciende cada opción en el número del kit (la primera es "sin nada").
// row: si el cartel va arriba o abajo del arma; dx: hacia dónde se corre (positivo, hacia la boca).
export const ZONES = [
  {
    key: 'municion', title: 'Munición', bits: [0, TRACER], row: 'top', dx: -2.9,
    options: [
      { key: 'normal', name: 'Normal', text: 'No delata de dónde tirás.' },
      { key: 'trazadora', name: 'Trazadora', text: 'Una de cada 3 brilla: corregís mejor, pero te ven.' },
    ],
  },
  {
    key: 'mira', title: 'Mira', bits: [0, 16 | OV, 16 | (OV * 2), 16, 24, SCOPE, SCOPE | OV, 12], row: 'top', dx: -0.95,
    options: [
      { key: 'hierro', name: 'Alza y guion', text: 'La mira de fábrica, limpia y rápida.' },
      { key: 'tubo', name: 'Punto rojo', text: 'Tubo cerrado con tapas. Punto fino.' },
      { key: 'reflex', name: 'Mini réflex', text: 'Chiquita: tapa muy poco la vista.' },
      { key: 'holoc', name: 'Holo compacta', text: 'Círculo rojo, ventana chica.' },
      { key: 'hololar', name: 'Holo ancha', text: 'Círculo verde, ventana grande.' },
      { key: 'x2', name: 'Mira 2×', text: 'Doble aumento. Tarda más en subir.' },
      { key: 'prisma', name: 'Prismática 2×', text: 'Doble aumento, cuerpo redondo y goma larga.' },
      { key: 'x4', name: 'Mira 4×', text: 'Para lejos. Tarda más en subir.' },
    ],
  },
  {
    key: 'lateral', title: 'Riel lateral', bits: [0, LASER, LASER | GREEN, LIGHT, LASER | LIGHT], row: 'top', dx: 0.3,
    options: [
      { key: 'vacio', name: 'Vacío', text: 'Nada que te delate.' },
      { key: 'laser', name: 'Láser rojo', text: 'Tirás mejor sin apuntar. Los demás ven el punto.' },
      { key: 'laserverde', name: 'Láser verde', text: 'Más compacto. El punto se ve mejor de día.' },
      { key: 'linterna', name: 'Linterna', text: 'Alumbra adentro de las casas y encandila.' },
      { key: 'combo', name: 'Láser y linterna', text: 'Los dos juntos: se prenden a la vez.' },
    ],
  },
  {
    key: 'boca', title: 'Boca del cañón', bits: [0, SUPP, SUPP | SV, SUPP | (SV * 2), SUPP | (SV * 3), COMP], row: 'top', dx: 0.35,
    options: [
      { key: 'apagallamas', name: 'De fábrica', text: 'Daño pleno. Se oye en todo el valle.' },
      { key: 'silenciador', name: 'Silenciador', text: 'Casi sin ruido ni fogonazo. Menos daño de lejos.' },
      { key: 'supcorto', name: 'Silenciador corto', text: 'Pierde menos de lejos, pero tapa menos el ruido.' },
      { key: 'supfunda', name: 'Con funda', text: 'El más callado. Largo y pesado.' },
      { key: 'supmono', name: 'Monobloque', text: 'Silencia y además patea menos.' },
      { key: 'compensador', name: 'Compensador', text: 'Patea menos y agrupa mejor en ráfaga.' },
    ],
  },
  {
    key: 'cargador', title: 'Cargador', bits: [0, EXT], row: 'bottom', dx: -0.95,
    options: [
      { key: 'estandar', name: 'Estándar', text: 'Liviano, recarga normal.' },
      { key: 'ampliado', name: 'Ampliado', text: 'Más balas, pero recarga más lento.' },
    ],
  },
  {
    key: 'inferior', title: 'Riel inferior', bits: [0, GRIP, GRIP | GV, GRIP | (GV * 2), GRIP | (GV * 3), BIPOD], row: 'bottom', dx: 0.55,
    options: [
      { key: 'vacio', name: 'Vacío', text: 'El arma como viene.' },
      { key: 'empunadura', name: 'Tope inclinado', text: 'Parejo: más firme al moverte y sin apuntar.' },
      { key: 'vertical', name: 'Vertical', text: 'El que más controla la patada.' },
      { key: 'corto', name: 'Corto', text: 'El mejor para tirar sin apuntar.' },
      { key: 'angulado', name: 'Angulado', text: 'El mejor para tirar caminando.' },
      { key: 'bipode', name: 'Bípode', text: 'Agachado o cuerpo a tierra casi no se mueve.' },
    ],
  },
  {
    // Solo del lanzacohetes: su mira no es la del fusil.
    key: 'miratubo', title: 'Mira del lanzacohetes', bits: [0, RV, RV * 2], row: 'top', dx: -2.7, gun: LAUNCHER,
    options: [
      { key: 'fabrica', name: 'De fábrica', text: 'Anillo abierto con marcas de caída. Rápida.' },
      { key: 'x2', name: 'Mira 2×', text: 'Doble aumento, con marcas de 50 a 300 m.' },
      { key: 'x4', name: 'Mira 4×', text: 'Para blindados lejanos. Tarda más en subir.' },
    ],
  },
];
export const zoneOf = (key) => ZONES.find((z) => z.key === key);
const maskOf = (zone) => zone.bits.reduce((a, b) => a | b, 0);
// Qué opción de la zona está puesta en un kit, y cómo queda el kit al elegir otra.
export const chosen = (zone, kit) => Math.max(0, zone.bits.indexOf(kit & maskOf(zone)));
export const withOption = (zone, kit, i) => (kit & ~maskOf(zone)) | zone.bits[i];

// Por qué una opción no se puede montar en esta arma (null: va bien). La regla la decide gunKit;
// acá solo se la explica.
export function blocked(gun, zone, i) {
  const bits = zone.bits[i],
    got = gunKit(gun, bits) & maskOf(zone);
  if (got === bits) return null;
  const name = WEAPONS[gun].name;
  if (zone.gun || gun === LAUNCHER) return 'No va en ' + name + '.';
  switch (zone.key) {
    case 'mira':
      return gun === SNIPER ? name + ' viene con su mira 4× fija.' : 'Las armas cortas no tienen riel para miras.';
    case 'boca':
      return 'El cañón del ' + name + ' no tiene rosca para silenciador.';
    case 'cargador':
      return gun === REVOLVER ? 'El revólver se carga en el tambor.' : 'La caja de 100 ya es la más grande.';
    case 'municion':
      return gun === SHOTGUN ? 'Los cartuchos de postas no llevan trazadora.' : name + ' no usa esta munición.';
    case 'inferior':
      return isShort(gun) ? 'Las armas cortas no tienen riel abajo.' : gunKit(gun, GRIP) ? name + ' es corta para un bípode.' : 'Ya trae su propio bípode en ese lugar.';
    default:
      return 'Las armas cortas no tienen riel al costado.';
  }
}
// La zona entera no admite cambios en esta arma: devuelve el motivo.
export function closedZone(gun, zone) {
  const open = zone.options.filter((_, i) => !blocked(gun, zone, i)).length;
  if (open > 1) return null;
  return zone.options.map((_, i) => blocked(gun, zone, i)).find(Boolean) ?? null;
}

// Qué lleva de fábrica en una zona que no se puede cambiar.
export function fixedPart(gun, zone) {
  if (zone.key === 'mira' && gun === SNIPER) return 'Mira 4× fija';
  if (zone.key === 'cargador') return gun === REVOLVER ? 'Tambor de 6' : 'Caja de 100';
  if (zone.key === 'inferior' && !isShort(gun)) return 'Bípode fijo';
  return 'No lleva';
}

// ---------- Datos ----------
const lim = (v) => Math.max(0.4, Math.min(10, v));
const coma = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');
// get: número real; bar: 0 a 10 para la barra; good: 1 conviene que suba, -1 que baje, 0 da igual.
// side: solo aparece cuando cambia (no ocupa lugar fijo en el tablero).
export const STATS = [
  { key: 'dano', name: 'Daño', good: 1, get: (g, k, w) => (g === LAUNCHER ? ROCKET.direct : w.damage * (w.pellets || 1)), text: (v, w) => (w.pellets ? w.pellets + '×' + w.damage : String(v)), bar: (v, w) => (v / 100) * (w.pellets ? 7.4 : 10) },
  { key: 'cadencia', name: 'Tiros/min', good: 1, get: (g, k, w) => w.rpm, text: String, bar: (v) => v / 90 },
  { key: 'cargador', name: 'Cargador', good: 1, get: (g, k, w) => w.mag, text: String, bar: (v) => 1 + Math.sqrt(v) * 0.88 },
  { key: 'recarga', name: 'Recarga', good: -1, get: (g, k, w) => w.reload, text: (v) => coma(v) + ' s', bar: (v) => 11.4 - v * 2 },
  { key: 'precision', name: 'Precisión', good: 1, get: (g, k, w) => lim(10 - (w.ads ?? 1) * 2.6 - (w.pellets ? 4 : 0)) },
  { key: 'control', name: 'Control', good: 1, get: (g, k, w) => lim(9.6 - (KICK[g]?.p ?? 1.6) * 1.25 * (w.kick ?? 1)) },
  { key: 'alcance', name: 'Alcance', good: 1, get: (g, k, w) => lim((w.pellets ? 1.6 : 3 + 7 * (1 - (w.falloff ?? 0.32))) * (k & SUPP ? 1 - 0.14 * SUPP_STYLE[styleOf(k, SV)].lejos : 1) * (isShort(g) ? 0.62 : 1)) },
  { key: 'cadera', name: 'Sin apuntar', good: 1, get: (g, k, w) => lim(9.4 - (w.hip ?? 1) * 3.6 * (k & LASER ? 0.65 : 1)) },
  { key: 'sigilo', name: 'Sigilo', good: 1, get: (g, k) => 3 + (k & SUPP ? 8.4 - SUPP_STYLE[styleOf(k, SV)].oye * 0.092 : 0) - (k & LASER ? 2 : 0) - (k & LIGHT ? 2.4 : 0) - (k & TRACER ? 1.5 : 0) },
  { key: 'moviendo', name: 'En movimiento', good: 1, side: true, get: (g, k, w) => lim(9.4 - (w.move ?? 1) * 3.6) },
  { key: 'apoyado', name: 'Apoyado', good: 1, side: true, get: (g, k, w) => lim(9.4 - (w.hip ?? 1) * (w.brace ?? 1) * 3.6) },
  { key: 'aumento', name: 'Aumento', good: 0, side: true, get: (g, k) => ({ 4: 2, 12: 4 })[k & 28] || 1, text: (v) => v + '×' },
];
// Un dato para un arma con un kit elegido (se filtra lo que esa arma no lleva).
export function read(stat, gun, kit) {
  const k = gunKit(gun, kit),
    w = weaponOf(gun, k),
    v = stat.get(gun, k, w);
  return { v, text: stat.text ? stat.text(v, w) : coma(v), bar: lim(stat.bar ? stat.bar(v, w) : v) / 10 };
}
// Qué cambia entre dos equipos: [{ stat, from, to, diff, sense }]. sense: 1 mejora, -1 empeora, 0 neutro.
export function changes(a, b) {
  const out = [];
  for (const stat of STATS) {
    const from = read(stat, a.gun, a.kit),
      to = read(stat, b.gun, b.kit),
      d = to.v - from.v;
    if (Math.abs(d) < 0.05) continue;
    const n = Math.abs(d),
      whole = Number.isInteger(from.v) && Number.isInteger(to.v);
    out.push({ stat, from, to, diff: (d > 0 ? '+' : '−') + (whole ? n : coma(n)), sense: Math.sign(d) * stat.good });
  }
  return out;
}

// Armas para la tira: las primarias de la clase y todas las secundarias.
export const rackFor = (role) => [
  { slot: 'primary', title: 'Primaria', guns: ROLES[role]?.primaries ?? ROLES[0].primaries },
  { slot: 'secondary', title: 'Secundaria', guns: SECONDARIES },
  ...(ROLES[role]?.launcher ? [{ slot: 'tubo', title: 'Lanzacohetes', guns: [LAUNCHER] }] : []),
];
// Nombres de lo que está puesto (para el resumen del menú).
export const mountedNames = (kit) =>
  ['mira', 'boca', 'lateral', 'inferior', 'cargador', 'municion'].flatMap((key) => {
    const z = zoneOf(key),
      i = chosen(z, kit);
    return i ? [key === 'cargador' ? 'Cargador ampliado' : z.options[i].name] : [];
  });
