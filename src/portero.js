// Atiende a un jugador que se conecta a una partida: el servidor de PC y el celular que hace de anfitrión
// usan las mismas reglas. ws: { readyState, bufferedAmount, send, close }.
import { say, MAX_PLAYERS } from './match.js';
import { mapId } from './map.js';
// Datos del jugador que no son de la partida: experiencia guardada, identificador de su equipo (para recuperar lo
// suyo si se corta) y lo que eligió lucir. exp siempre es un número: sin él, un jugador de red no se bloquearía.
export const pase = (m) => ({ exp: Number(m.exp) || 0, eq: m.eq, emblema: m.emblema, pintura: m.pintura });
// Bocina: la toca quien maneja.
export function bocina(match, client) {
  const v = match.vehicles[client.p.vehicle];
  if (!v || client.p.seat !== 0 || !(v.hp > 0) || !(client.p.hp > 0) || match.time - (client.hornAt ?? -9) < 0.45) return;
  client.hornAt = match.time;
  match.event('bocina', { id: client.p.id, v: v.id });
}
// free: false en los servidores oficiales, donde nadie elige los bots.
export function attend(match, ws, { free = true } = {}) {
  let client,
    last = Date.now(),
    messages = 0;
  const deadline = setTimeout(() => ws.close(1008, 'Falta nombre'), 10000);
  const serve = (m) => {
    if (m.t === 'ping' && Number.isFinite(m.n)) {
      if (client && m.p >= 0 && m.p < 9999) client.ping = Math.round(m.p);
      say(ws, { t: 'pong', n: m.n });
    }
    else if (m.t === 'join' && !client) {
      clearTimeout(deadline);
      // La primera persona que entra decide si la sala lleva bots.
      if (free && m.bots && !match.clients.size) match.setRoom(m.bots), match.setGarage(m.bots.garage);
      client = match.join(ws, m.name, m.kit, { role: m.role, primary: m.primary, secondary: m.secondary, squad: m.squad, ...pase(m) });
      if (client) client.device = m.e === 'cel' ? 'cel' : m.e === 'pc' ? 'pc' : '';
    } else if (!client) return;
    else if (m.t === 'input') match.input(client, m);
    else if (m.t === 'weapon') match.changeGun(client, m.gun);
    else if (m.t === 'spawn') match.setSpawn(client, m.at, m);
    else if (m.t === 'squad') match.setSquad(client, m.squad);
    else if (m.t === 'luce') match.libro.pinta(client, m);
    else if (m.t === 'bocina') bocina(match, client);
    else if (m.t === 'kit')
      match.setKit(
        client,
        m.kit,
        m.primary !== undefined || m.secondary !== undefined || m.role !== undefined ? { role: m.role, primary: m.primary, secondary: m.secondary } : undefined,
      );
  };
  return {
    get client() {
      return client;
    },
    bye() {
      clearTimeout(deadline);
      if (client) match.leave(client);
      client = null;
    },
    hear(text) {
      if (text.length > 2048) return void ws.close(1008, 'Mensaje fuera de protocolo');
      let m;
      try {
        m = JSON.parse(text);
      } catch {
        return void ws.close(1007, 'JSON incorrecto');
      }
      this.take(m);
    },
    // Lo mismo, con el mensaje ya leído (por internet los movimientos llegan de a varios).
    take(m) {
      if (Date.now() - last >= 1000) {
        last = Date.now();
        messages = 0;
      }
      if (++messages > 135) return void ws.close(1008, 'Mensaje fuera de protocolo');
      if (!m || typeof m !== 'object') return;
      try {
        serve(m);
      } catch (e) {
        // Un mensaje raro de uno solo nunca frena la partida de los demás.
        console.warn('Mensaje rechazado: ' + e.message);
        ws.close(1008, 'Mensaje fuera de protocolo');
      }
    },
  };
}
// Ficha de la sala, para quien busca partidas en la red. v: versión del juego.
export function card(match, v) {
  const people = [...match.clients.values()].filter((c) => !c.isBot);
  return { cota17: 1, v, name: people[0]?.p.name || '', map: mapId, players: people.length, max: MAX_PLAYERS, n: match.room?.n || 0, level: match.room?.level ?? 0 };
}
// Cómo va la partida, para el panel del dueño: puntaje, segundos que quedan y las personas (no los bots).
export function tally(match, who) {
  const j = [...match.clients.values()].filter((c) => !c.isBot).map((c) => [c.p.name, c.device || '', c.ping ?? null, c.p.kills, c.p.deaths, c.p.team, who(c)]);
  return { p: match.scores, r: Math.round(match.left), f: match.phase, j };
}
