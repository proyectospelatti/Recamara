// Rangos, experiencia y desbloqueos. Pura lógica: la usan el servidor (libro.js), la página (progreso.js) y
// las pruebas. Hay dos escalafones y no se mezclan:
//   permanente: 40 rangos que se guardan para siempre y habilitan el equipo en todos los modos menos Liberation;
//   partida: 12 grados de Liberation, que arrancan de cero en cada partida para todos y se borran al terminar.
// Todo se gana jugando. El equipo del primer rango ya es competitivo: lo que se desbloquea da variedad.
import { ROLES, SECONDARIES, WEAPONS, cleanKit, cleanLoadout } from './shared.js';
import { ZONES, chosen, withOption, zoneOf } from './armory-data.js';

// ---------- Escalafón permanente ----------
// Cada grupo tiene su propia insignia (insignias.js). [nombre completo, corto para la tabla].
const ESCALAFON = [
  ['tropa', [['Recluta', 'REC'], ['Conscripto', 'CTO'], ['Soldado de Segunda', 'SD2'], ['Soldado de Primera', 'SD1'], ['Soldado Distinguido', 'SDD'], ['Dragoneante', 'DRG']]],
  ['cabos', [['Cabo Segundo', 'CB2'], ['Cabo', 'CBO'], ['Cabo Primero', 'CB1'], ['Cabo Principal', 'CBP'], ['Cabo Mayor', 'CBM']]],
  ['sargentos', [['Sargento Segundo', 'SG2'], ['Sargento', 'SGT'], ['Sargento Primero', 'SG1'], ['Sargento Ayudante', 'SGA'], ['Sargento Principal', 'SGP'], ['Sargento Mayor', 'SGM']]],
  ['suboficiales', [['Suboficial Segundo', 'SO2'], ['Suboficial Primero', 'SO1'], ['Suboficial Ayudante', 'SOA'], ['Suboficial Principal', 'SOP'], ['Suboficial Mayor', 'SOM']]],
  ['oficiales', [['Alférez', 'ALF'], ['Subteniente', 'STE'], ['Teniente', 'TTE'], ['Teniente Primero', 'TT1'], ['Capitán Ayudante', 'CPA'], ['Capitán', 'CAP']]],
  ['jefes', [['Mayor', 'MAY'], ['Comandante', 'CTE'], ['Comandante Mayor', 'CMY'], ['Teniente Coronel', 'TCL'], ['Coronel', 'CNL'], ['Coronel Mayor', 'CNM']]],
  ['generales', [['Brigadier', 'BRG'], ['General de Brigada', 'GBR'], ['General de División', 'GDV'], ['General de Cuerpo', 'GCP'], ['Capitán General', 'CGL'], ['Mariscal de la Cota', 'M17']]],
];
export const RANGOS = ESCALAFON.flatMap(([grupo, list]) => list.map(([nombre, corto], i) => ({ nombre, corto, grupo, paso: i + 1, de: list.length }))).map((r, i) => ({ n: i + 1, ...r }));
export const MAXIMO = RANGOS.length;
const redondo = (v) => Math.round(v / 50) * 50;
// Lo que cuesta pasar del rango n al siguiente: los tres primeros caen en la primera partida; el último pide
// muchas decenas de horas.
export const costo = (n) => redondo(400 + 300 * (n - 1) + 25 * (n - 1) ** 2);
const escalones = (costos) => costos.reduce((a, c) => [...a, a[a.length - 1] + c], [0]);
// PISO[n - 1]: experiencia total con la que se llega al rango n.
export const PISO = escalones(Array.from({ length: MAXIMO - 1 }, (_, i) => costo(i + 1)));

// ---------- Grados de Liberation (por partida) ----------
export const GRADOS = [
  ['Desembarcado', 'I'], ['Explorador', 'II'], ['Avanzada', 'III'], ['Cabeza de Playa', 'IV'], ['Punta de Lanza', 'V'], ['Veterano del Istmo', 'VI'],
  ['Jefe de Pelotón', 'VII'], ['Jefe de Sección', 'VIII'], ['Jefe de Compañía', 'IX'], ['Jefe de Sector', 'X'], ['Señor de la Costa', 'XI'], ['Libertador', 'XII'],
].map(([nombre, corto], i) => ({ n: i + 1, nombre, corto, grupo: 'partida', paso: i + 1, de: 12 }));
export const PISO_PARTIDA = [0, 200, 500, 900, 1450, 2100, 2850, 3700, 4650, 5700, 6800, 8000];

// modo: 'permanente', 'partida' o 'libre' (práctica: todo a mano, pero se dice qué rango pide).
export const pisosDe = (modo) => (modo === 'partida' ? PISO_PARTIDA : PISO);
export const tablaDe = (modo) => (modo === 'partida' ? GRADOS : RANGOS);
export const EXP_MAX = 50e6;
export const limpiaExp = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(EXP_MAX, Math.floor(+v)) : 0);
export function rangoDe(exp, modo = 'permanente') {
  const piso = pisosDe(modo);
  let n = 1;
  while (n < piso.length && exp >= piso[n]) n++;
  return n;
}
// Dónde está parado: rango, cuánto lleva del escalón y cuánto le falta.
export function avance(exp, modo = 'permanente') {
  exp = limpiaExp(exp);
  const piso = pisosDe(modo),
    n = rangoDe(exp, modo),
    tope = n >= piso.length,
    desde = piso[n - 1],
    hasta = tope ? desde : piso[n];
  return { n, rango: tablaDe(modo)[n - 1], exp, desde, hasta, k: tope ? 1 : (exp - desde) / (hasta - desde), falta: tope ? 0 : hasta - exp, tope };
}

// ---------- Experiencia ----------
// exp: lo que vale cada una; tope: lo más que se puede juntar con eso cada 15 minutos de partida (sin tope, solo
// valen los generales). uno/varios: cómo se nombra en la partida y en el resumen.
export const PREMIOS = {
  baja: { exp: 100, uno: 'BAJA', varios: 'Bajas' },
  cabeza: { exp: 50, uno: 'A LA CABEZA', varios: 'Tiros a la cabeza' },
  asist: { exp: 50, uno: 'ASISTENCIA', varios: 'Asistencias' },
  defender: { exp: 50, uno: 'DEFENDISTE LA POSICIÓN', varios: 'Defensas' },
  tripulacion: { exp: 40, uno: 'BAJA DE TU TRIPULACIÓN', varios: 'Bajas de tu tripulación', tope: 800 },
  noqueo: { exp: 30, uno: 'LO NOQUEASTE', varios: 'Noqueos', tope: 450 },
  remate: { exp: 20, uno: 'REMATADO', varios: 'Remates', tope: 400 },
  vehiculo: { exp: 150, uno: 'VEHÍCULO DESTRUIDO', varios: 'Vehículos destruidos', tope: 3500 },
  averia: { exp: 60, uno: 'AYUDASTE A DESTRUIRLO', varios: 'Vehículos averiados', tope: 900 },
  tomar: { exp: 50, uno: 'VEHÍCULO ENEMIGO TOMADO', varios: 'Vehículos tomados', tope: 150 },
  capturar: { exp: 150, uno: 'POSICIÓN TOMADA', varios: 'Posiciones tomadas', tope: 2700 },
  levantar: { exp: 120, uno: 'COMPAÑERO REANIMADO', varios: 'Compañeros reanimados', tope: 2400 },
  vendar: { exp: 25, uno: 'COMPAÑERO VENDADO', varios: 'Compañeros vendados', tope: 500 },
  curar: { exp: 8, uno: 'CURANDO', varios: 'Curaciones', tope: 1000 },
  municion: { exp: 10, uno: 'MUNICIÓN REPARTIDA', varios: 'Munición repartida', tope: 700 },
  entrega: { exp: 250, uno: 'SUMINISTROS ENTREGADOS', varios: 'Suministros entregados', tope: 2500 },
  construir: { exp: 80, uno: 'CONSTRUISTE', varios: 'Construcciones', tope: 1200 },
  terminar: { exp: 30, uno: 'PARTIDA TERMINADA', varios: 'Partida terminada' }, // por minuto jugado de verdad
  ganar: { exp: 40, uno: 'VICTORIA', varios: 'Victoria' }, // por minuto jugado de verdad
  podio: { exp: 200, uno: 'ENTRE LOS TRES MEJORES', varios: 'Entre los tres mejores' },
};
// Lo que vale destruir cada tipo de vehículo (los nombres son los de garageKind).
export const VEHICULO = { tank: [350, 'TANQUE DESTRUIDO'], ifv: [250, 'BLINDADO DESTRUIDO'], truck: [170, 'CAMIONETA DESTRUIDA'], cargo: [170, 'CAMIÓN DESTRUIDO'], jeep: [130, '4×4 DESTRUIDO'], quad: [80, 'CUATRICICLO DESTRUIDO'] };
// Contra bots se gana menos, según su nivel (recluta, soldado, veterano).
export const CONTRA_BOTS = [0.5, 0.65, 0.8];
// Frenos contra el abuso. minuto: lo más que se junta en 60 s; base y porMinuto: tope de la partida según lo
// jugado; repetida: la misma víctima (o el mismo compañero levantado) va valiendo menos; dia: a partir de cuánto
// el mismo día rinde una cuarta parte (lo cuenta la página, no el servidor).
export const FRENOS = { minuto: 1800, base: 1500, porMinuto: 900, repetida: [6, 12], ventana: 600, resto: [1, 0.5, 0.2], dia: 60000, pasado: 0.25 };
export const topePartida = (minutos) => FRENOS.base + FRENOS.porMinuto * Math.max(0, minutos);
export const porRepetida = (veces) => FRENOS.resto[veces < FRENOS.repetida[0] ? 0 : veces < FRENOS.repetida[1] ? 1 : 2];
// Cuánto entra de una ganancia, según lo que ya se juntó en el día.
export function porDia(yaHoy, gana) {
  const llena = Math.max(0, Math.min(gana, FRENOS.dia - yaHoy));
  return Math.floor(llena + (gana - llena) * FRENOS.pasado);
}

// ---------- Desbloqueos ----------
// Rango que pide cada pieza: [permanente, grado de Liberation].
export const PIEZAS = {
  municion: { normal: [1, 1], trazadora: [7, 6] },
  mira: { hierro: [1, 1], tubo: [1, 2], reflex: [5, 3], holoc: [9, 4], x2: [12, 6], hololar: [17, 8], prisma: [19, 9], x4: [22, 11] },
  lateral: { vacio: [1, 1], linterna: [2, 2], laser: [3, 4], laserverde: [14, 8], combo: [20, 10] },
  boca: { apagallamas: [1, 1], compensador: [4, 3], silenciador: [6, 5], supcorto: [16, 8], supfunda: [21, 9], supmono: [25, 12] },
  miratubo: { fabrica: [1, 1], x2: [5, 4], x4: [15, 8] },
  cargador: { estandar: [1, 1], ampliado: [8, 7] },
  inferior: { vacio: [1, 1], empunadura: [1, 3], vertical: [10, 5], bipode: [13, 7], corto: [18, 8], angulado: [23, 10] },
};
// Cada clase arranca con un arma pareja con el resto. El lanzacohetes, las granadas y el botiquín son de la
// clase: nunca se bloquean. Clave: número del arma en WEAPONS.
export const ARMAS = { 6: [1, 1], 0: [1, 1], 2: [1, 1], 7: [1, 1], 8: [1, 1], 4: [1, 1], 15: [2, 2], 12: [3, 4], 10: [4, 3], 3: [6, 5], 11: [9, 8], 1: [11, 6], 14: [13, 7], 16: [15, 6], 13: [18, 9], 17: [21, 10] };
// Una pieza o un arma que todavía no está en las tablas (recién agregada al juego) no queda regalada.
const SIN_TABLA = { mira: [15, 7], boca: [15, 7], lateral: [15, 7], inferior: [15, 7], cargador: [8, 7], municion: [10, 6], arma: [15, 7] };
const columna = (modo) => (modo === 'partida' ? 1 : 0);
export function rangoPieza(zona, opcion, modo = 'permanente') {
  const z = zoneOf(zona);
  if (!z || z.options[0].key === opcion) return 1;
  return (PIEZAS[zona]?.[opcion] ?? SIN_TABLA[zona] ?? [1, 1])[columna(modo)];
}
export function rangoArma(arma, modo = 'permanente') {
  const base = ROLES.some((r) => r.primaries[0] === arma) || SECONDARIES[0] === arma;
  return base ? 1 : (ARMAS[arma] ?? SIN_TABLA.arma)[columna(modo)];
}
// Lo que está en el juego y todavía no tiene su lugar en las tablas (lo avisa la prueba).
export const sinTabla = () => [
  ...ZONES.flatMap((z) => z.options.filter((o) => !PIEZAS[z.key]?.[o.key]).map((o) => z.key + '.' + o.key)),
  ...[...new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])].filter((g) => !ARMAS[g]).map((g) => 'arma.' + WEAPONS[g].name),
];
// Todo lo que habilita cada rango, para la pantalla de subida, el resumen y el camino de rangos.
export function desbloqueos(modo = 'permanente') {
  const out = [];
  for (const z of ZONES) for (const o of z.options.slice(1)) out.push({ rango: rangoPieza(z.key, o.key, modo), tipo: 'pieza', zona: z.key, opcion: o.key, nombre: o.name, clase: z.title });
  const clases = (g) => ROLES.filter((r) => r.primaries.includes(g)).map((r) => r.name[0] + r.name.slice(1).toLowerCase());
  for (const g of new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])) out.push({ rango: rangoArma(g, modo), tipo: 'arma', arma: g, nombre: WEAPONS[g].name, clase: SECONDARIES.includes(g) ? 'Arma secundaria' : 'Arma · ' + clases(g).join(' y ') });
  if (modo === 'permanente') for (const c of COSMETICOS) if (c.gana?.rango) out.push({ rango: c.gana.rango, tipo: c.tipo, id: c.id, nombre: c.nombre, clase: c.tipo === 'pintura' ? 'Pintura de arma' : 'Emblema' });
  return out.sort((a, b) => a.rango - b.rango);
}
export const nuevosEntre = (antes, ahora, modo = 'permanente') => desbloqueos(modo).filter((d) => d.rango > antes && d.rango <= ahora);
export const proximo = (n, modo = 'permanente') => desbloqueos(modo).find((d) => d.rango > n) || null;

// ---------- Equipo permitido ----------
// Qué pieza se parece más a otra: dentro de cada familia, de la más simple a la más especial.
const FAMILIAS = {
  miratubo: [['x2', 'x4']],
  mira: [['tubo', 'reflex', 'holoc', 'hololar', 'x2', 'prisma', 'x4']],
  boca: [['silenciador', 'supcorto', 'supfunda', 'supmono'], ['compensador']],
  lateral: [['laser', 'laserverde', 'combo'], ['linterna', 'combo']],
  inferior: [['empunadura', 'vertical', 'corto', 'angulado', 'bipode']],
};
function parecida(z, i, sirve) {
  const key = z.options[i].key,
    libre = (k) => sirve(z.key, k);
  for (const f of FAMILIAS[z.key] || []) {
    const at = f.indexOf(key);
    if (at < 0) continue;
    const near = f.filter(libre).sort((a, b) => Math.abs(f.indexOf(a) - at) - Math.abs(f.indexOf(b) - at) || f.indexOf(a) - f.indexOf(b))[0];
    if (near) return z.options.findIndex((o) => o.key === near);
  }
  if (FAMILIAS[z.key]?.some((f) => f.includes(key))) return 0;
  // Una pieza sin familia conocida: la permitida más cercana en la lista de la armería.
  const near = z.options.map((o, k) => k).filter((k) => k && libre(z.options[k].key)).sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0];
  return near ?? 0;
}
// Deja el equipo en lo que habilita el rango. Devuelve { kit, loadout, cambios: [{ de, a, rango }] }: si no hay
// cambios, es el mismo equipo (ya limpio). Nunca falla, venga lo que venga.
export function permitir(kit, loadout, rango, modo = 'permanente') {
  let k = cleanKit(kit);
  const l = cleanLoadout(loadout),
    cambios = [];
  if (modo === 'libre') return { kit: k, loadout: l, cambios };
  const sirve = (zona, opcion) => rangoPieza(zona, opcion, modo) <= rango;
  for (const z of ZONES) {
    const i = chosen(z, k),
      o = z.options[i];
    if (sirve(z.key, o.key)) continue;
    const j = parecida(z, i, sirve);
    k = cleanKit(withOption(z, k, j));
    cambios.push({ zona: z.key, de: o.name, a: z.options[j].name, rango: rangoPieza(z.key, o.key, modo) });
  }
  const gun = (slot, list) => {
    const g = l[slot];
    if (rangoArma(g, modo) <= rango) return;
    l[slot] = list.filter((q) => rangoArma(q, modo) <= rango).sort((a, b) => (WEAPONS[b].like === WEAPONS[g].like) - (WEAPONS[a].like === WEAPONS[g].like))[0] ?? list[0];
    cambios.push({ zona: slot, de: WEAPONS[g].name, a: WEAPONS[l[slot]].name, rango: rangoArma(g, modo) });
  };
  gun('primary', ROLES[l.role].primaries);
  gun('secondary', SECONDARIES);
  return { kit: k, loadout: l, cambios };
}

// ---------- Cosméticos ----------
// Solo se ven: no cambian nada del juego. gana: cómo se consigue jugando (rango o logro). venta queda reservado
// para más adelante, siempre en null: hoy no hay compras y ninguna parte del juego lo lee como disponible.
export const COSMETICOS = [
  { id: 'fabrica', tipo: 'pintura', nombre: 'De fábrica', gana: { rango: 1 }, venta: null },
  { id: 'monte', tipo: 'pintura', nombre: 'Monte', gana: { rango: 10 }, venta: null },
  { id: 'quebrada', tipo: 'pintura', nombre: 'Quebrada', gana: { rango: 15 }, venta: null },
  { id: 'litoral', tipo: 'pintura', nombre: 'Litoral', gana: { rango: 24 }, venta: null },
  { id: 'escarcha', tipo: 'pintura', nombre: 'Escarcha', gana: { rango: 28 }, venta: null },
  { id: 'nocturno', tipo: 'pintura', nombre: 'Nocturno', gana: { rango: 32 }, venta: null },
  { id: 'curvas', tipo: 'pintura', nombre: 'Curvas de nivel', gana: { rango: 36 }, venta: null },
  { id: 'cota17', tipo: 'pintura', nombre: 'Cota 17', gana: { rango: 40 }, venta: null },
  { id: 'cumbre', tipo: 'emblema', nombre: 'Cumbre', gana: { rango: 1 }, venta: null },
  { id: 'molino', tipo: 'emblema', nombre: 'Molino', gana: { rango: 3 }, venta: null },
  { id: 'puma', tipo: 'emblema', nombre: 'Puma', gana: { rango: 8 }, venta: null },
  { id: 'cardon', tipo: 'emblema', nombre: 'Cardón', gana: { rango: 11 }, venta: null },
  { id: 'faro', tipo: 'emblema', nombre: 'Faro', gana: { rango: 26 }, venta: null },
  { id: 'condor', tipo: 'emblema', nombre: 'Cóndor', gana: { rango: 30 }, venta: null },
  { id: 'tormenta', tipo: 'emblema', nombre: 'Tormenta', gana: { rango: 34 }, venta: null },
  { id: 'relampago', tipo: 'emblema', nombre: 'Relámpago', gana: { logro: 'cabezas100' }, venta: null },
  { id: 'samaritano', tipo: 'emblema', nombre: 'Samaritano', gana: { logro: 'levantar50' }, venta: null },
  { id: 'martillo', tipo: 'emblema', nombre: 'Martillo', gana: { logro: 'vehiculos25' }, venta: null },
];
export const cosmetico = (id) => COSMETICOS.find((c) => c.id === id) || null;

// ---------- Logros ----------
// de: qué total del perfil mira y cuánto pide. play: la clave en android/juegos.properties.
export const LOGROS = [
  { id: 'primera', nombre: 'Bautismo de fuego', texto: 'Terminá tu primera partida.', de: ['partidas', 1] },
  { id: 'bajas100', nombre: 'Curtido', texto: 'Llegá a 100 bajas.', de: ['bajas', 100] },
  { id: 'bajas1000', nombre: 'Leyenda del valle', texto: 'Llegá a 1000 bajas.', de: ['bajas', 1000] },
  { id: 'cabezas100', nombre: 'Pulso firme', texto: '100 bajas con tiro a la cabeza.', de: ['cabezas', 100] },
  { id: 'levantar50', nombre: 'Nadie queda atrás', texto: 'Reanimá a 50 compañeros.', de: ['levantados', 50] },
  { id: 'capturas50', nombre: 'Tierra ganada', texto: 'Tomá 50 posiciones.', de: ['capturas', 50] },
  { id: 'vehiculos25', nombre: 'Chatarrero', texto: 'Destruí 25 vehículos.', de: ['vehiculos', 25] },
  { id: 'entregas20', nombre: 'La carga llega', texto: 'Entregá 20 cargas de suministros.', de: ['entregas', 20] },
  { id: 'ganar10', nombre: 'Bandera arriba', texto: 'Ganá 10 partidas.', de: ['ganadas', 10] },
  { id: 'ganar50', nombre: 'Costumbre de ganar', texto: 'Ganá 50 partidas.', de: ['ganadas', 50] },
];
