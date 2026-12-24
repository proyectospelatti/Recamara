// Arma sitio/panel/catalogo.json: las clases, armas, accesorios y vehículos que se pueden permitir o no en un servidor.
// Se corre cuando se suma algo al juego: node --import ./test-server/binarios.mjs herramientas/catalogo.mjs
import { writeFileSync } from 'node:fs';
import { ROLES, WEAPONS, SECONDARIES, LAUNCHER, GARAGE } from '../src/shared.js';
import { ZONES, GUN_INFO } from '../src/armory-data.js';
const primarias = [...new Set(ROLES.flatMap((r) => r.primaries))],
  AUTOS = { quad: 'Cuatriciclo', jeep: '4×4', truck: 'Camioneta con ametralladora', cargo: 'Camión de carga', ifv: 'Blindado liviano', tank: 'Tanque' };
export const catalogo = () => ({
  clases: ROLES.map((r) => ({ nombre: r.name[0] + r.name.slice(1).toLowerCase(), armas: r.primaries })),
  armas: [...primarias, ...SECONDARIES, LAUNCHER].map((g) => ({ id: g, nombre: WEAPONS[g].name, tipo: GUN_INFO[g]?.[0] || 'Lanzacohetes' })),
  primarias, secundarias: SECONDARIES,
  piezas: ZONES.map((z) => ({ id: z.key, nombre: z.title, opciones: z.options.slice(1).map((o) => ({ id: o.key, nombre: o.name })) })),
  vehiculos: Object.keys(GARAGE).map((k) => ({ id: k, nombre: AUTOS[k] })),
});
if (process.argv[1]?.endsWith('catalogo.mjs')) writeFileSync(new URL('../sitio/panel/catalogo.json', import.meta.url), JSON.stringify(catalogo()) + '\n');
