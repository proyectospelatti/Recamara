import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match, MAX_PLAYERS, say } from './match.js';
import { DT } from './shared.js';
import { mapId, MAPS } from './map.js';
export { Match, soldierHit, vehicleHit } from './match.js';
const { min } = Math;

export function createGameServer({ticket='',servePage=true}={}) {
  const route=ticket?'/j/'+ticket:'';
  const match = new Match();
  // Servidor propio: BOTS=8 deja siempre la sala completa con bots (8 por bando). BOTS_NIVEL: 0 a 2.
  if (Number(process.env.BOTS) > 1) match.defaultRoom = match.setRoom({ n: process.env.BOTS, level: process.env.BOTS_NIVEL ?? 1, together: process.env.BOTS_JUNTOS !== '0' });
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    if (path === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (path === route+'/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          map: mapId,
          players: match.humans()[0] + match.humans()[1],
          bots: match.clients.size - match.humans()[0] - match.humans()[1],
          maxPlayers: MAX_PLAYERS,
          phase: match.phase,
        }),
      );
      return;
    }
    if (servePage && (path===(route||'/') || (!route && path==='/index.html'))) {
      try {
        const page = await readFile(new URL('../public/index.html', import.meta.url));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(page);
        return;
      } catch {
        /* Es válido instalar únicamente el servidor. */
      }
    }
    res.writeHead(404);
    res.end('404');
  });
  const wss = new WebSocketServer({ server, path: route||'/', maxPayload: 2048, perMessageDeflate: false });
  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_PLAYERS + 8) {
      ws.close(1013, 'Servidor ocupado');
      return;
    }
    let client,
      last = Date.now(),
      messages = 0;
    const deadline = setTimeout(() => ws.close(1008, 'Falta nombre'), 10000);
    ws.alive = true;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('close', () => {
      clearTimeout(deadline);
      match.leave(client);
    });
    ws.on('message', (data, binary) => {
      if (ws.readyState !== 1) return;
      if (Date.now() - last >= 1000) {
        last = Date.now();
        messages = 0;
      }
      if (++messages > 135 || binary) {
        ws.close(1008, 'Mensaje fuera de protocolo');
        return;
      }
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        ws.close(1007, 'JSON incorrecto');
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping' && Number.isFinite(m.n)) say(ws, { t: 'pong', n: m.n });
      else if (m.t === 'join' && !client) {
        clearTimeout(deadline);
        // La primera persona que entra decide si la sala lleva bots.
        if (m.bots && !match.clients.size) match.setRoom(m.bots), match.setGarage(m.bots.garage);
        client = match.join(ws, m.name, m.kit, { role: m.role, primary: m.primary, secondary: m.secondary, squad: m.squad });
      } else if (m.t === 'input' && client) match.input(client, m);
      else if(m.t==='weapon' && client) match.changeGun(client,m.gun);
      else if (m.t === 'spawn' && client) match.setSpawn(client, m.at);
      else if (m.t === 'squad' && client) match.setSquad(client, m.squad);
      else if (m.t === 'kit' && client)
        match.setKit(
          client,
          m.kit,
          m.primary !== undefined || m.secondary !== undefined || m.role !== undefined
            ? { role: m.role, primary: m.primary, secondary: m.secondary }
            : undefined,
        );
    });
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      if (ws.readyState === 1) {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 10000);
  // Un reloj fijo de 30 Hz con un máximo de 4 pasos si el sistema se atrasa.
  let prev = performance.now(),
    acc = 0,
    ticks = 0;
  const clock = setInterval(() => {
    const now = performance.now();
    acc = min(DT * 4, acc + (now - prev) / 1000);
    prev = now;
    while (acc >= DT) {
      match.tick();
      if (++ticks % 2 === 0) match.publish();
      acc -= DT;
    }
  }, 10);
  server.on('close', () => {
    clearInterval(clock);
    clearInterval(heartbeat);
  });
  return { server, wss, match };
}

export function lanAddresses(host, interfaces = networkInterfaces()) {
  const localIPv4 = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/;
  const result = [];
  for (const [label, entries] of Object.entries(interfaces)) {
    if (
      /loopback|virtualbox|vmware|bluetooth|vethernet|wsl|vpn|wireguard|tailscale|zerotier|hyper-v/i.test(
        label,
      )
    )
      continue;
    for (const net of entries || []) {
      if (net.internal || net.family !== 'IPv4' || !localIPv4.test(net.address)) continue;
      if (host === '0.0.0.0' || host === '::' || host === net.address) result.push(net.address);
    }
  }
  return [...new Set(result)];
}

function showAddress(host, port) {
  const pc =
    host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '[::1]' : host.includes(':') ? '[' + host + ']' : host;
  console.log('\n  COTA 17   /   ' + MAPS[mapId].title + '   /   Servidor activo');
  console.log('\n  En esta PC, abrí http://' + pc + ':' + port + '/');
  if (process.platform === 'win32' && host !== '127.0.0.1' && host !== 'localhost') {
    const ips = lanAddresses(host);
    if (ips.length) {
      console.log('\n  En Android, conectate a la misma red privada que la PC.');
      console.log('  En el campo SERVIDOR del juego, ingresá la dirección de tu red.\n');
      for (const ip of ips) console.log('      ' + ip + ':' + port);
      console.log('\n  Cada jugador elige un indicativo y toca ENTRAR EN PARTIDA.');
      console.log('  Con dos jugadores comienza la puntuación.');
    } else {
      console.log('\n  No se encontró una dirección IPv4 de red privada.');
      console.log('  Revisá la conexión Wi-Fi o Ethernet y reiniciá el servidor.');
    }
    console.log('  Si Windows pide permiso, autorizá solo redes privadas de confianza.');
  }
  console.log('\n  Dejá esta ventana abierta mientras juegan. Ctrl+C detiene el servidor.\n');
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('El puerto no es válido. Usá un número entero entre 1 y 65535.');
    process.exit(1);
  }
  const { server, wss } = createGameServer();
  wss.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error('El puerto ' + port + ' está ocupado. Si ya hay un servidor abierto, usá esa ventana.');
      console.error('Para cambiar de puerto, configurá la variable PORT antes de iniciar el servidor.');
    } else if (error.code === 'EACCES') {
      console.error('El sistema denegó el acceso al puerto ' + port + '. Elegí otro puerto con PORT.');
    } else console.error('No se pudo iniciar el servidor. Revisá HOST y PORT. Código ' + error.code + '.');
    process.exit(1);
  });
  server.listen(port, host, () => showAddress(host, server.address().port));
}
