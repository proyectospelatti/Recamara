import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match, MAX_PLAYERS } from './match.js';
import { attend, card } from './portero.js';
import { nearby } from './vecinos.js';
import { atenderPerfil } from './archivo.js';
import { DT } from './shared.js';
import { mapId, MAPS } from './map.js';
export { Match, soldierHit, vehicleHit } from './match.js';
const { min } = Math;

export function createGameServer({ticket='',servePage=true,remap=null}={}) {
  const route=ticket?'/j/'+ticket:'';
  const match = new Match();
  let seal;
  // Servidor propio: BOTS=8 deja siempre la sala completa con bots (8 por bando). BOTS_NIVEL: 0 a 2.
  if (Number(process.env.BOTS) > 1) match.defaultRoom = match.setRoom({ n: process.env.BOTS, level: process.env.BOTS_NIVEL ?? 1, together: process.env.BOTS_JUNTOS !== '0' });
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Progreso guardado en esta PC: solo existe en el programa de casa, no en un servidor.
    if (path === '/perfil' && !route && remap) return void atenderPerfil(req, res).catch(() => res.destroy());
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
    // Mismo wifi: la ficha de esta sala y, solo para quien juega en esta PC, las que hay en la red.
    if (!route && (path === '/sala' || path === '/red')) {
      const own = /^(::1|::ffff:127\.|127\.)/.test(req.socket.remoteAddress || '');
      if (path === '/red' && !own) return void (res.writeHead(403), res.end());
      seal ??= readFile(new URL('../public/index.html', import.meta.url), 'latin1').then((t) => t.slice(0, 400).match(/data-red="(\w+)"/)?.[1] || '', () => '');
      const mine = card(match, await seal);
      // Quien crea la partida en esta PC elige el mapa desde el juego: el programa vuelve a arrancar con ese.
      const ask = new URLSearchParams(req.url.split('?')[1] || '').get('mapa');
      if (path === '/red' && ask !== null) {
        const people = match.humans()[0] + match.humans()[1],
          turn = remap && !people && ask !== mapId && Object.hasOwn(MAPS, ask) && req.headers['sec-fetch-site'] !== 'cross-site';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ map: mapId, turn: !!turn, busy: people > 0 }), () => turn && setTimeout(remap, 120, ask));
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(path === '/sala' ? mine : { ip: lanAddresses('0.0.0.0'), open: match.humans()[0] + match.humans()[1] > 0, room: mine, rooms: req.url.includes('buscar') ? await nearby(lanAddresses('0.0.0.0'), server.address().port) : [] }));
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
    const guest = attend(match, ws);
    ws.alive = true;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('close', () => guest.bye());
    ws.on('message', (data, binary) => {
      if (ws.readyState === 1) binary ? ws.close(1008, 'Mensaje fuera de protocolo') : guest.hear(data.toString());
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
  // En la PC de casa (lo marca Jugar-Cota17.cmd) este proceso solo cuida al que tiene la partida, para poder
  // cambiarle el mapa: el mapa se arma una única vez al arrancar.
  if (process.env.C17_CASA === '1') {
    let child;
    const start = (map) => {
      child = spawn(process.execPath, [fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, C17_CASA: '2', ...(map ? { C17_MAPA: map } : {}) } });
      child.on('exit', (code) => (code >= 64 && Object.keys(MAPS)[code - 64] ? start(Object.keys(MAPS)[code - 64]) : process.exit(code ?? 0)));
    };
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));
    start();
  } else run(host, port);
}
function run(host, port) {
  const { server, wss } = createGameServer({ remap: process.env.C17_CASA === '2' ? (map) => process.exit(64 + Object.keys(MAPS).indexOf(map)) : null });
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
