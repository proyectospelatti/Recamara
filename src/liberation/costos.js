// Lo que cuesta equiparse en Liberation, en suministros de la base donde te equipás. El fusil y la pistola básicos de
// cada clase, con las miras de fábrica, son gratis. Lo usan el servidor (que cobra) y la armería (que lo muestra).
import { KIT, LAUNCHER, ROLES, SECONDARIES, cleanLoadout, gunKit } from '../shared.js';
const { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER, LIGHT, GREEN, SV, GV, OV, RV } = KIT;
export const COSTO_ARMA = { 0: 0, 1: 4, 10: 4, 11: 5, 2: 0, 12: 4, 3: 2, 7: 0, 14: 5, 8: 0, 13: 6, 4: 0, 15: 1, 16: 3, 17: 3 };
// Por zona del arma (las mismas claves y el mismo orden que ZONES en armory-data.js): bits de cada opción y su costo.
export const COSTO_PIEZA = {
  municion: { bits: [0, TRACER], cost: [0, 1] },
  mira: { bits: [0, 16 | OV, 16 | (OV * 2), 16, 24, SCOPE, SCOPE | OV, 12], cost: [0, 2, 2, 2, 2, 3, 3, 4] },
  lateral: { bits: [0, LASER, LASER | GREEN, LIGHT, LASER | LIGHT], cost: [0, 2, 3, 1, 3] },
  boca: { bits: [0, SUPP, SUPP | SV, SUPP | (SV * 2), SUPP | (SV * 3), COMP], cost: [0, 4, 3, 5, 6, 2] },
  miratubo: { bits: [0, RV, RV * 2], cost: [0, 3, 4] },
  cargador: { bits: [0, EXT], cost: [0, 3] },
  inferior: { bits: [0, GRIP, GRIP | GV, GRIP | (GV * 2), GRIP | (GV * 3), BIPOD], cost: [0, 2, 2, 2, 3, 2] },
};
for (const z of Object.values(COSTO_PIEZA)) z.mask = z.bits.reduce((a, b) => a | b, 0);
// Lo que lleva puesto un equipo, pieza por pieza: [clave, costo]. Las piezas que ninguna de las dos armas admite no cuentan.
export function piezas({ role = 0, primary = 0, secondary = 4, kit = 0 }) {
  const out = [];
  if (COSTO_ARMA[primary]) out.push(['arma' + primary, COSTO_ARMA[primary]]);
  if (COSTO_ARMA[secondary]) out.push(['arma' + secondary, COSTO_ARMA[secondary]]);
  const a = gunKit(primary, kit),
    b = gunKit(secondary, kit),
    tubo = ROLES[role]?.launcher ? gunKit(LAUNCHER, kit) : 0;
  for (const [k, z] of Object.entries(COSTO_PIEZA)) {
    // El TP-8 trae su mira 4× de fábrica: no se cobra.
    if (k === 'mira' && primary === 8) continue;
    const i = k === 'miratubo' ? Math.max(0, z.bits.indexOf(tubo & z.mask)) : Math.max(z.bits.indexOf(a & z.mask), z.bits.indexOf(b & z.mask), 0);
    if (z.cost[i]) out.push([k + i, z.cost[i]]);
  }
  return out;
}
// Costo de pasar de un equipo a otro: solo se paga lo que no se tenía puesto. Sin el segundo, el equipo entero.
export function costoEquipo(quiere, tiene = null) {
  const had = new Set(tiene ? piezas(tiene).map(([k]) => k) : []);
  return piezas(quiere).reduce((s, [k, c]) => s + (had.has(k) ? 0 : c), 0);
}
// Lo gratis de cada clase.
export const basico = (role) => ({ ...cleanLoadout({ role, primary: ROLES[role]?.primaries[0], secondary: SECONDARIES[0] }), kit: 0 });
