// Lista de partidas por internet y buzón para encontrarse con el anfitrión: pedidos cortos a sitio/salas/api.php.
// Por acá no pasa la partida, solo la presentación entre los dos equipos.
import { PRIVACY, VERSION } from './reporte.js';
const seal = document.documentElement.dataset.red || '';
// Para probar con el sitio en esta misma PC. No acepta ninguna otra dirección.
export const local = (() => {
  try {
    return localStorage.getItem('c17.salas')?.match(/^http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?\/[\w/.-]*$/)?.[0];
  } catch {}
})();
const API = local || PRIVACY.replace('privacidad/', 'salas/api.php');
// Un número al azar de este equipo (no dice quién es): deja que el dueño del juego bloquee a quien molesta.
export const deviceMark = (() => {
  try {
    let m = localStorage.getItem('c17.marca');
    if (!/^[a-f0-9]{32}$/.test(m)) localStorage.setItem('c17.marca', (m = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')));
    return m;
  } catch {
    return '';
  }
})();
const WHY = {
  cerrada: 'Esa partida ya se cerró.',
  llena: 'La partida se llenó.',
  version: 'El anfitrión tiene otra versión del juego.',
  muchos: 'Demasiados pedidos seguidos. Esperá un minuto.',
  bloqueado: 'El dueño del juego bloqueó este equipo en las partidas por internet.',
  codigo: 'Ese código no existe o ya venció. Pedí uno nuevo en el otro equipo.',
  nadie: 'Primero registrá tu nombre.',
  google: 'Google no confirmó la cuenta. Probá otra vez.',
  lleno: 'No entran más partidas en la lista. Probá en un rato.',
};
export async function ask(what, m = {}, ms = 9000) {
  const stop = new AbortController(),
    t = setTimeout(() => stop.abort(), ms);
  let r, body;
  try {
    // Texto simple: así el navegador no hace una consulta previa que la app bloquearía.
    r = await fetch(API, { method: 'POST', body: JSON.stringify({ cota17: 1, a: what, sello: seal, ...m }), headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
    body = await r.json();
  } catch {
    throw Object.assign(Error('No hay conexión con la lista de partidas. Revisá tu internet.'), { code: 'red' });
  } finally {
    clearTimeout(t);
  }
  if (body?.ok) return body;
  throw Object.assign(Error(WHY[body?.error] || 'La lista de partidas no está disponible. Probá en un rato.'), { code: body?.error || 'http', dias: body?.dias, ideas: body?.ideas });
}
// Al cerrar la página no hay tiempo de esperar una respuesta.
export const tell = (what, m) => {
  try {
    navigator.sendBeacon(API, new Blob([JSON.stringify({ cota17: 1, a: what, ...m })], { type: 'text/plain' }));
  } catch {}
};
export const cleanIce = (list) =>
  (Array.isArray(list) ? list : []).slice(0, 4).flatMap((s) => {
    const urls = [].concat(s?.urls || []).filter((u) => /^(stun|turns?):[\w.:-]+(\?transport=(udp|tcp))?$/.test(u));
    return urls.length ? [{ urls, ...(s.username ? { username: String(s.username), credential: String(s.credential) } : {}) }] : [];
  });
export { seal, VERSION };

// ---------- Ping estimado ----------
// Sin conectarse no se puede medir. El huso horario dice en qué país está cada uno, y la distancia alcanza para saber
// si una partida va a andar fluida o no. Al entrar se ve el ping de verdad.
const ZONES = {
  AR: ['ARGENTINA', -34.6, -58.4], UY: ['URUGUAY', -34.9, -56.2], PY: ['PARAGUAY', -25.3, -57.6], BR: ['BRASIL', -23.5, -46.6], CL: ['CHILE', -33.4, -70.7],
  BO: ['BOLIVIA', -16.5, -68.1], PE: ['PERÚ', -12, -77], EC: ['ECUADOR', -2.2, -79.9], CO: ['COLOMBIA', 4.7, -74.1], VE: ['VENEZUELA', 10.5, -66.9],
  CE: ['CENTROAMÉRICA', 9.9, -84.1], CB: ['CARIBE', 18.5, -69.9], MX: ['MÉXICO', 19.4, -99.1], 'US-E': ['EE. UU. ESTE', 40.7, -74], 'US-C': ['EE. UU. CENTRO', 41.9, -87.6],
  'US-O': ['EE. UU. OESTE', 34, -118.2], ES: ['ESPAÑA', 40.4, -3.7], PT: ['PORTUGAL', 38.7, -9.1], EU: ['EUROPA', 50.1, 8.7], AF: ['ÁFRICA', 6.5, 3.4], AS: ['ASIA', 22, 90], OC: ['OCEANÍA', -33.9, 151.2],
};
const TOWNS = {
  UY: 'Montevideo', PY: 'Asuncion', CL: 'Santiago|Punta_Arenas|Coyhaique|Easter', BO: 'La_Paz', PE: 'Lima', EC: 'Guayaquil|Galapagos', CO: 'Bogota', VE: 'Caracas',
  BR: 'Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Noronha|Brazil',
  CE: 'Costa_Rica|Panama|Guatemala|El_Salvador|Tegucigalpa|Managua|Belize', CB: 'Havana|Cuba|Santo_Domingo|Puerto_Rico|Port-au-Prince|Jamaica|Curacao|Martinique|Barbados|Port_of_Spain',
  MX: 'Mexico|Monterrey|Tijuana|Cancun|Merida|Chihuahua|Ciudad_Juarez|Hermosillo|Mazatlan|Matamoros|Ojinaga|Bahia_Banderas',
  'US-E': 'New_York|Detroit|Toronto|Montreal|Halifax|Kentucky|Indiana|Louisville|Indianapolis|Eastern', 'US-O': 'Los_Angeles|Phoenix|Vancouver|Anchorage|Honolulu|Boise|Denver|Edmonton|Pacific$', 'US-C': 'Chicago|Winnipeg|Regina|Menominee|North_Dakota',
  ES: 'Madrid|Canary|Ceuta', PT: 'Lisbon|Azores|Madeira',
};
export function zoneOf(tz) {
  tz = String(tz || '');
  if (/^America\/(Argentina\/|Buenos_Aires|Cordoba|Mendoza|Rosario|Catamarca|Jujuy)/.test(tz)) return 'AR';
  for (const z in TOWNS) if (new RegExp('/(' + TOWNS[z] + ')').test(tz) || new RegExp('^(' + TOWNS[z] + ')').test(tz)) return z;
  return { Europe: 'EU', Africa: 'AF', Asia: 'AS', Indian: 'AS', Australia: 'OC', Pacific: 'OC' }[tz.split('/')[0]] || '';
}
export const zone = zoneOf((() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {} })());
export const zoneName = (z) => ZONES[z]?.[0] || '';
export function guessPing(z, from = zone) {
  const a = ZONES[z],
    b = ZONES[from];
  if (!a || !b) return null;
  if (a === b) return 20;
  const r = Math.PI / 180,
    h = Math.sin(((a[1] - b[1]) * r) / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(((a[2] - b[2]) * r) / 2) ** 2;
  return Math.max(25, Math.round((16 + 2 * 6371 * Math.asin(Math.sqrt(h)) * 0.0205) / 5) * 5);
}

// ---------- Correspondencia del que entra ----------
// Deja la oferta en el buzón de la sala y va mirando la respuesta.
export async function knock(id, data) {
  const v = await ask('entrar', { id, dato: data, marca: deviceMark }),
    who = { id, visita: v.visita, ficha: v.ficha };
  let on = true;
  return {
    send: (dato) => ask('carta', { ...who, tipo: 'hielo', dato }).catch(() => {}),
    stop: () => (on = false),
    async listen(fn) {
      let hasta = 0,
        wait = 700;
      while (on) {
        await new Promise((r) => setTimeout(r, wait));
        if (!on) return;
        const box = await ask('buzon', { ...who, hasta }).catch((e) => ({ dead: e.code === 'cerrada' }));
        if (!on) return;
        if (box.dead) return void fn('no', 'cerrada');
        for (const c of box.cartas || []) (hasta = c.n), await fn(c.tipo, c.dato);
      }
    },
  };
}
// Hacia dónde queda cada partida en el radar (0 arriba, en radianes). En el mismo país se reparten por su código.
export function zoneSide(z, id, from = zone) {
  const a = ZONES[z],
    b = ZONES[from];
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  if (!a || !b || a === b) return (h / 2 ** 32) * 2 * Math.PI;
  return Math.atan2(a[2] - b[2], a[1] - b[1]) + (h / 2 ** 32 - 0.5) * 0.5;
}
