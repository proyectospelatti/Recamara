// Dónde se puede construir en Liberation y qué. Son solo datos y cuentas chicas: lo usan el terreno (que empareja el
// suelo de cada lote), el mapa, el servidor, los bots y el dibujo.
//
// Los lotes son fijos y están elegidos a mano, uno por obra y por sector: con el piso nivelado, a mano del camino, sin
// tapar calles ni puertas y, en los sectores pares, en el mismo lugar para los dos bandos.
//
// Medidas del lote en metros, con el frente hacia -z como todos los objetos: ancho (medio), fondo hacia atrás y hacia el
// frente de la construcción, y playa libre adelante, por donde salen los vehículos.
export const OBRAS = [
  { key: 'liviano', name: 'TALLER LIVIANO', corto: 'LIVIANO', cost: 120, time: 45, hp: 950, points: 10, lote: { w: 4.9, atras: 5.4, frente: 5.4, playa: 8 } },
  { key: 'pesado', name: 'TALLER PESADO', corto: 'PESADO', cost: 240, time: 80, hp: 1700, points: 15, lote: { w: 5.6, atras: 6.6, frente: 6.6, playa: 9.5 } },
  { key: 'arsenal', name: 'ARSENAL DE CAMPAÑA', corto: 'ARSENAL', cost: 80, time: 30, hp: 700, points: 8, lote: { w: 4.1, atras: 3.4, frente: 3.4, playa: 2.2 } },
];
export const LIVIANO = 0,
  PESADO = 1,
  ARSENAL = 2;
// Lo que se le pide a cada taller. cost: suministros; time: segundos de armado; max: cuántos puede tener el bando a la vez.
export const PEDIDOS = [
  { key: 'quad', name: 'CUATRICICLO', nota: '2 lugares · explorar rápido', obra: LIVIANO, cost: 15, time: 8, max: 2, g: { kind: 0, quad: true } },
  { key: 'jeep', name: 'JEEP 4×4', nota: '4 lugares · patrulla', obra: LIVIANO, cost: 30, time: 12, max: 2, g: { kind: 0 } },
  { key: 'truck', name: 'JEEP ARTILLERO', nota: '3 lugares · ametralladora 12,7', obra: LIVIANO, cost: 50, time: 15, max: 2, g: { kind: 0, truck: true } },
  { key: 'cargo', name: 'CAMIÓN DE CARGA', nota: '2 lugares · lleva 100 suministros', obra: LIVIANO, cost: 40, time: 15, max: 1, g: { kind: 0, cargo: true } },
  { key: 'ifv', name: 'BLINDADO LIVIANO', nota: '2 lugares · cañón automático', obra: PESADO, cost: 110, time: 25, max: 2, g: { kind: 1, light: true } },
  { key: 'tank', name: 'TANQUE', nota: '3 lugares · cañón de 120', obra: PESADO, cost: 180, time: 40, max: 1, g: { kind: 1 } },
];
// Lugares de la flota que quedan guardados para los pedidos: primero los del bando 0 y después los del 1.
export const flota = (rincon) =>
  [0, 1].flatMap((team) => PEDIDOS.flatMap((q, pedido) => Array.from({ length: q.max }, () => ({ ...rincon(team), yaw: 0, team, ...q.g, extra: true, pedido }))));
// Por sector: [obra, x, z desde el centro, cuartos de vuelta]. En la ciudad los cuartos se suman al giro de sus calles.
// El par de cada sector lleva lo mismo dado vuelta. En los dos cerros no hay taller pesado: la subida no es para tanques.
const PARES = { caletasur: 'caletanorte', molinos: 'vado', aerodromo: 'cuartel', antena: 'fuerte' };
const PLANOS = {
  caletasur: [[0, -46.5, 0, 3], [1, -48, -16.5, 0], [2, -36.5, -16.5, 3]],
  molinos: [[0, -18, 27, 0], [1, 25.5, 19.5, 1], [2, 16.5, 7.5, 1]],
  aerodromo: [[0, 9, -24, 3], [1, 31.5, 6, 0], [2, 18, 1.5, 1]],
  antena: [[0, 12, 18, 1], [2, -19, 4, 3]],
  aserradero: [[0, 16.5, -19.5, 2], [1, -10.5, -28.5, 1], [2, 16.5, 7.5, 1]],
  cantera: [[0, 28.5, 6, 1], [1, -31.5, -7.5, 3], [2, 13.5, -12, 2]],
  estacion: [[0, 3, 40.5, 1], [1, 19.5, -37.5, 0], [2, -13.5, -10.5, 2]],
  plaza: [[0, -10.5, -10.5, 3], [1, -24, -27, 0], [2, 12, -13.5, 2]],
  fabrica: [[0, 30, 4.5, 3], [1, -12, 47, 3], [2, 12, -13.5, 2]],
};
// Lo que cada puerto tiene hecho desde el principio, a metros del centro de la base (a, hacia el frente): un taller liviano
// y el arsenal donde se cambia de equipo. No se rompen ni se capturan y gastan del depósito del puerto.
const DE_BASE = [[0, 32, 28, 0], [2, 11, 16, 0]];
for (const a in PARES) PLANOS[PARES[a]] = PLANOS[a].map(([k, x, z, q]) => [k, -x, -z, (q + 2) % 4]);
// sectors: los de terreno.js; giro: el de las calles de la ciudad. Cada lote: { i, kind, point, sector, x, z, giro, c, s }.
export function hacerLotes(sectors, giro) {
  const out = [];
  sectors
    .filter((s) => s.team === undefined)
    .forEach((s, point) => {
      for (const [kind, dx, dz, q] of PLANOS[s.id] || []) {
        const g = (q * Math.PI) / 2 - (s.kind === 'ciudad' ? giro : 0);
        out.push({ i: out.length, kind, point, sector: s.id, x: s.x + dx, z: s.z + dz, giro: g, c: Math.cos(g), s: Math.sin(g) });
      }
    });
  for (const s of sectors.filter((s) => s.team !== undefined))
    for (const [kind, a, b, q] of DE_BASE) {
      const f = s.team ? -1 : 1,
        g = ((q + (s.team ? 2 : 0)) * Math.PI) / 2;
      out.push({ i: out.length, kind, point: -1, base: s.team, sector: s.id, x: s.x + a * f, z: s.z + b * f, giro: g, c: Math.cos(g), s: Math.sin(g) });
    }
  return out;
}
// De quién es un lote y de dónde salen sus suministros: del sector o, en las bases, del puerto. s: partida o estado recibido.
export const lugar = (s, l) =>
  l.base === undefined
    ? s.points[l.point]
    : {
        owner: l.base,
        contested: false,
        get supply() {
          return s.port?.[l.base] ?? 0;
        },
        set supply(n) {
          s.port[l.base] = n;
        },
      };
// Del mundo al marco del lote y al revés.
export const enMarco = (l, x, z) => [(x - l.x) * l.c - (z - l.z) * l.s, (x - l.x) * l.s + (z - l.z) * l.c];
export const enMundo = (l, a, b) => [l.x + a * l.c + b * l.s, l.z - a * l.s + b * l.c];
// Metros que faltan para entrar al rectángulo del lote (0 adentro). playa: cuenta también la salida.
export function alLote(l, x, z, playa = true) {
  const { w, atras, frente, playa: p } = OBRAS[l.kind].lote,
    [a, b] = enMarco(l, x, z);
  return Math.hypot(Math.max(0, Math.abs(a) - w), Math.max(0, b - atras, -b - frente - (playa ? p : 0)));
}
