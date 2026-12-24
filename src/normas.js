// Reglas propias de un servidor: las arma el dueño en el panel y las hace cumplir la partida. Se guarda solo lo que
// está PROHIBIDO, así un arma nueva queda permitida sin tocar los servidores que ya existen. null: sin reglas.
//   vista: 0 libre, 1 solo primera persona, 3 solo tercera · clases: [números] · armas: [números; el 6 es el LC-90]
//   piezas: ['zona.opcion'] · granadas: true si no hay
import { ROLES, SECONDARIES, WEAPONS, LAUNCHER, cleanKit, cleanLoadout } from './shared.js';
import { ZONES, chosen, withOption } from './armory-data.js';
const PIEZAS = new Set(ZONES.flatMap((z) => z.options.slice(1).map((o) => z.key + '.' + o.key)));
const PRIMARIAS = [...new Set(ROLES.flatMap((r) => r.primaries))];
const lista = (l, sirve) => (Array.isArray(l) ? [...new Set(l.filter(sirve))] : []);
export function limpiaNorma(o) {
  if (!o || typeof o !== 'object') return null;
  const n = {
    vista: [1, 3].includes(o.vista) ? o.vista : 0,
    clases: lista(o.clases, (i) => Number.isInteger(i) && !!ROLES[i]),
    armas: lista(o.armas, (g) => PRIMARIAS.includes(g) || SECONDARIES.includes(g) || g === LAUNCHER),
    piezas: lista(o.piezas, (p) => PIEZAS.has(p)),
    granadas: o.granadas === true,
  };
  // Nadie puede quedar sin nada que llevar: si se prohibió todo, esa parte no cuenta.
  if (SECONDARIES.every((g) => n.armas.includes(g))) n.armas = n.armas.filter((g) => !SECONDARIES.includes(g));
  if (PRIMARIAS.every((g) => n.armas.includes(g))) n.armas = n.armas.filter((g) => !PRIMARIAS.includes(g));
  const vacia = (r) => r.primaries.every((g) => n.armas.includes(g));
  if (ROLES.every((r, i) => n.clases.includes(i) || vacia(r))) n.clases = [];
  // Una clase a la que no le queda ninguna primaria no se puede elegir.
  n.clases = ROLES.map((_, i) => i).filter((i) => n.clases.includes(i) || vacia(ROLES[i]));
  return n.vista || n.clases.length || n.armas.length || n.piezas.length || n.granadas ? n : null;
}
export const vetada = (n, o) => !!n && (o.type === 'gun' ? n.armas.includes(o.gun) : o.type === 'role' ? n.clases.includes(o.role) : n.piezas.includes(o.zone + '.' + o.option));
// Deja un equipo como lo pide la norma. puede: qué armas habilita el rango; si ninguna permitida entra en el rango,
// manda la norma. azar: para los bots, que no elijan todos lo mismo.
export function cumplir(n, kit, loadout, { puede = () => true, azar = null } = {}) {
  let k = cleanKit(kit);
  const l = cleanLoadout(loadout);
  if (!n) return { kit: k, loadout: l };
  const una = (list) => (azar ? list[Math.floor(azar() * list.length)] : list[0]);
  if (n.clases.includes(l.role)) l.role = una(ROLES.map((_, i) => i).filter((i) => !n.clases.includes(i)));
  const arma = (slot, todas) => {
    if (todas.includes(l[slot]) && !n.armas.includes(l[slot])) return;
    const van = todas.filter((g) => !n.armas.includes(g)),
      mias = van.filter(puede),
      de = mias.length ? mias : van,
      igual = de.filter((g) => WEAPONS[g].like !== undefined && WEAPONS[g].like === WEAPONS[l[slot]].like);
    l[slot] = una(igual.length ? igual : de);
  };
  arma('primary', ROLES[l.role].primaries);
  arma('secondary', SECONDARIES);
  for (const z of ZONES) if (vetada(n, { zone: z.key, option: z.options[chosen(z, k)].key })) k = cleanKit(withOption(z, k, 0));
  return { kit: k, loadout: l };
}
// Lo que se anuncia al entrar y en la lista de servidores.
export function carteles(n) {
  if (!n) return [];
  const t = [];
  if (n.vista) t.push(n.vista === 1 ? 'SOLO 1ª PERSONA' : 'SOLO 3ª PERSONA');
  if (n.clases.length || n.armas.length) t.push('EQUIPO LIMITADO');
  if (n.piezas.length) t.push(n.piezas.length === PIEZAS.size ? 'SIN ACCESORIOS' : 'ACCESORIOS LIMITADOS');
  if (n.granadas) t.push('SIN GRANADAS');
  return t;
}
