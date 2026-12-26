// Suministros de Liberation: cada bando recibe barcos en su puerto, un camión lleva la carga a los sectores
// propios y con esa carga se reaparece ahí. Solo cuentas: lo usan el servidor (match.js), los bots y el dibujo.
export const SUPPLY = {
  start: 500, // lo que hay en cada puerto al empezar
  port: 1500, // lo más que entra en un puerto
  ship: 200, // lo que descarga cada barco
  every: 150, // segundos entre barcos
  dock: 38, // cuándo descarga, contando desde que asoma
  truck: 100, // carga de un camión
  rate: 14, // unidades por segundo al cargar o descargar
  sector: 400, // lo más que guarda un sector
  spawn: 10, // cuánto cuesta reaparecer en un sector
  stash: 60, // reserva que queda al capturar: alcanza para seis reapariciones
  loot: 1, // parte que queda cuando cambia de manos: el que captura se lleva todo
  reach: 18, // a qué distancia del muelle de carga se llena un camión
  points: 5, // puntos por llevar un camión lleno
};
// Dónde está el barco, según los segundos desde que asomó: d, metros hasta el muelle; turn, 0 llegando, 1 yéndose.
const ease = (u) => ((u = Math.max(0, Math.min(1, u))), u * u * (3 - 2 * u));
export function shipAt(t) {
  if (t < 32) return { d: 520 * (1 - ease(t / 32) ** 0.8), turn: 0 };
  if (t < 62) return { d: 0, turn: 0 };
  if (t < 104) return { d: 520 * ease((t - 62) / 42) ** 1.4, turn: 1 };
  return null;
}
// Se mezcla en Match. this.port: depósito de cada puerto; pt.supply: el de cada sector; v.load: el de cada camión.
export const supplies = {
  stockSupplies(points) {
    this.port = [SUPPLY.start, SUPPLY.start];
    this.seaTime = SUPPLY.dock + 12; // el primer barco ya está por irse
    for (const p of points) p.supply = 0;
  },
  stepSupplies(DT, { places, zoneRadius, docks, isCargo }) {
    const was = this.seaTime;
    this.seaTime = (this.seaTime + DT) % SUPPLY.every;
    if (was < SUPPLY.dock && this.seaTime >= SUPPLY.dock) {
      for (const t of [0, 1]) this.port[t] = Math.min(SUPPLY.port, this.port[t] + SUPPLY.ship);
      this.event('ship', { n: SUPPLY.ship });
    }
    const q = SUPPLY.rate * DT;
    for (const v of this.vehicles) {
      if (!isCargo(v)) continue;
      v.busy = 0;
      if (v.hp <= 0) {
        v.load = 0;
        continue;
      }
      // Hace falta alguien al volante y el camión detenido.
      if (v.seats[0] === null || Math.abs(v.speed) > 0.8) continue;
      const dock = docks[v.team];
      if (Math.hypot(v.x - dock.x, v.z - dock.z) < SUPPLY.reach) {
        const n = Math.min(q, SUPPLY.truck - (v.load || 0), this.port[v.team]);
        if (n > 0) (v.load = (v.load || 0) + n), (this.port[v.team] -= n), (v.busy = 1);
        continue;
      }
      if (!(v.load > 0)) continue;
      const i = places.findIndex((at, i) => this.points[i].owner === v.team && Math.hypot(at.x - v.x, at.z - v.z) <= zoneRadius(at));
      if (i < 0) continue;
      const pt = this.points[i],
        n = Math.min(q, v.load, SUPPLY.sector - pt.supply);
      if (n <= 0) continue;
      v.load = Math.max(0, v.load - n);
      if (v.load < 1e-6) v.load = 0;
      pt.supply += n;
      v.busy = 2;
      v.sent = (v.sent || 0) + n;
      if (v.sent >= SUPPLY.truck - 1e-6) {
        v.sent -= SUPPLY.truck;
        this.merit(this.clients.get(v.seats[0]), 'abastecer', SUPPLY.points, SUPPLY.points, { point: i });
        this.event('delivery', { team: v.team, point: i, id: v.seats[0] ?? -1 });
      }
    }
  },
  // ¿Se puede reaparecer en este sector?
  canSpawnAt(team, i) {
    const pt = this.points[i];
    return !!pt && pt.owner === team && !pt.contested && pt.supply >= SUPPLY.spawn;
  },
};
