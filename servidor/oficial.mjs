// Servidor oficial de Cota 17: varias salas en un solo proceso, con WebSocket, que se anuncian solas en BUSCAR SERVIDOR
// y obedecen al panel del dueño. Se configura con variables (ver servidor/LEEME.md). No guarda direcciones ni nombres.
import { createServer } from 'node:http';
import { Worker } from 'node:worker_threads';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync, statfsSync } from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { seal, SIRVE, SIRVE_ISTMO } from '../sello.mjs';
import { GARAGE } from '../src/shared.js';
import { limpiaNorma, carteles } from '../src/normas.js';
const TITLES = { valle: 'Valle Norte', quebrada: 'Quebrada Roja', istmo: 'El Istmo', ceniza: 'Ciudad Ceniza' };
export function start(env = process.env) {
  const port = Number(env.PUERTO ?? 8801),
    base = String(env.URL_BASE || 'ws://127.0.0.1:' + port).replace(/\/$/, ''), // wss://dominio/a
    post = env.PUESTO || 'a',
    zone = env.ZONA || '',
    key = env.CLAVE || '',
    site = env.SITIO || '',
    most = Number(env.MAX_SALAS || 5),
    version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version,
    mark = seal(),
    rooms = new Map(),
    faults = [],
    done = [];
  // Los servidores que armó el dueño en el panel. Hasta que el sitio conteste no se abre nada: si no contesta, van los de fábrica.
  let cfg = -1,
    ready4 = !site || !key;
  let blocked = new Set(),
    leaving = 0,
    next = 1,
    closed = false;
  const fault = (t) => {
    t = String(t?.stack || t).slice(0, 390);
    console.error(t);
    if (faults.length < 30) faults.push(t);
  };
  // SALAS=mapa:tropas:nivel:personas,…  Tropas 0: solo personas.
  const word = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
  let wanted = String(env.SALAS || 'valle:16:1:32,quebrada:16:1:32,istmo:16:1:32').split(',').map((s) => {
    const [map, n, level, max] = s.trim().split(':');
    if (!TITLES[map]) throw Error('Mapa desconocido en SALAS: ' + map);
    return { map, n: Math.min(16, Math.max(0, n | 0)), level: Math.min(2, Math.max(0, level | 0)), max: Math.min(32, Math.max(2, max | 0 || 24)) };
  });
  const times = {};
  for (const s of wanted) (times[s.map] = (times[s.map] || 0) + 1), (s.id = s.map + times[s.map]), (s.name = TITLES[s.map] + ' ' + times[s.map]);
  // Un servidor como lo guarda el panel → como lo usa la sala. Null si no se entiende.
  function fromPanel(o) {
    if (!o || !/^[a-z0-9]{2,12}$/.test(o.id) || !TITLES[o.mapa]) return null;
    const n = o.tropas > 1 ? Math.min(16, o.tropas | 0) : 0,
      off = Array.isArray(o.vehiculos) ? o.vehiculos.filter((k) => Object.hasOwn(GARAGE, k)) : [];
    return {
      id: o.id, name: word(o.nombre, 32) || TITLES[o.mapa], map: o.mapa, n, level: Math.min(2, Math.max(0, o.nivel | 0)), max: Math.min(32, Math.max(2, o.tope | 0 || 32)),
      ...(n && o.modo === 'juntos' ? { together: true } : {}),
      ...(off.length ? { off } : {}),
      ...(limpiaNorma(o.norma) ? { norma: limpiaNorma(o.norma) } : {}),
    };
  }
  // Deja abiertas justo las salas de la lista. La que no cambió ni se entera; la que cambió vuelve a empezar.
  function adopt(list) {
    wanted = list.slice(0, most);
    for (const r of [...rooms.values()]) {
      const spec = wanted.find((s) => s.id === r.spec.id);
      if (spec && JSON.stringify(spec) === JSON.stringify(r.spec)) continue;
      for (const ws of r.guests.values()) part(ws, spec ? 'El dueño cambió la configuración de este servidor. Volvé a entrar desde la lista.' : 'El dueño del juego cerró este servidor.');
      rooms.delete(r.id);
      r.worker.terminate();
    }
    for (const s of wanted) if (!rooms.has(s.id)) open(s);
  }
  function open(spec, extra = false) {
    let i = 1;
    while (extra && rooms.has(spec.id + 'x' + ++i));
    const id = spec.id + (extra ? 'x' + i : ''),
      r = { id, spec, extra, name: extra ? spec.name.slice(0, 29) + ' ' + i : spec.name, guests: new Map(), info: null, open: true, heard: Date.now(), empty: Date.now(), falls: 0 };
    rooms.set(id, r);
    boot(r);
    return r;
  }
  function boot(r) {
    const { spec } = r;
    r.heard = Date.now();
    r.info = null;
    const w = (r.worker = new Worker(new URL('./sala.mjs', import.meta.url), { env: { ...process.env, C17_MAPA: spec.map, CLAVE: '' }, workerData: { tope: spec.max, bots: spec.n > 1 ? { n: spec.n, level: spec.level, together: !!spec.together } : null, garage: spec.off ? Object.fromEntries(spec.off.map((k) => [k, 0])) : null, norma: spec.norma || null }, resourceLimits: { maxOldGenerationSizeMb: 512 } }));
    w.on('message', ([what, id, data]) => {
      if (w !== r.worker) return;
      if (what === 'todos') {
        for (const i of id) {
          const ws = r.guests.get(i);
          // Con la conexión tapada se saltea el cuadro: el próximo trae todo.
          if (ws?.readyState === 1 && ws.bufferedAmount < 9000) ws.send(data);
        }
      } else if (what === 'di') {
        const ws = r.guests.get(id);
        if (ws?.readyState !== 1) return;
        if (ws.bufferedAmount > 400000) return ws.terminate();
        ws.send(data);
      } else if (what === 'fuera') part(r.guests.get(id), data);
      else if (what === 'info') (r.info = id), (r.heard = Date.now());
    });
    w.on('error', (e) => fault('Sala ' + r.id + ': ' + (e.stack || e)));
    w.on('exit', () => {
      if (w !== r.worker || closed || rooms.get(r.id) !== r) return;
      for (const ws of r.guests.values()) part(ws, 'La sala tuvo un problema y se está reiniciando.');
      r.guests.clear();
      setTimeout(() => !closed && rooms.get(r.id) === r && boot(r), Math.min(30000, 1000 * 2 ** Math.min(5, r.falls++)));
    });
  }
  const part = (ws, why) => {
    if (ws?.readyState !== 1) return;
    ws.send(JSON.stringify({ t: 'fin', why }));
    ws.close(1000);
  };
  // El pase lo firma el sitio (salas/_base.php, paseNombre) con la clave que comparten.
  const suyo = (pase, name) => {
    const [, v, f] = /^(\d{10})\.([a-f0-9]{32})$/.exec(pase) || [];
    return !!f && typeof name === 'string' && v * 1000 > Date.now() && timingSafeEqual(Buffer.from(f), Buffer.from(createHmac('sha256', key).update('nombre|' + v + '|' + name).digest('hex').slice(0, 32)));
  };
  const gente = () => [...rooms.values()].reduce((a, r) => a + r.guests.size, 0);
  const load = () => [...rooms.values()].reduce((a, r) => a + (r.info?.paso || 0), 0) / (1000 / 30);

  // ---------- Conexiones ----------
  const http = createServer((q, s) => {
    s.setHeader('Cache-Control', 'no-store');
    if (q.url !== '/salud') return s.writeHead(404).end();
    s.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: ready4 && [...rooms.values()].every((r) => r.info), version, sello: mark, gente: gente(), saliendo: !!leaving }));
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false }),
    from = new Map(); // conexiones por dirección, solo en memoria
  http.on('upgrade', (q, sock, head) => {
    const r = rooms.get(q.url.split('?')[0].slice(1)),
      ip = String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',').pop().trim();
    if (!r || !r.open || leaving || (from.get(ip) || 0) >= 40 || r.guests.size >= r.spec.max + 4) return sock.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    from.set(ip, (from.get(ip) || 0) + 1);
    sock.on('close', () => (from.get(ip) > 1 ? from.set(ip, from.get(ip) - 1) : from.delete(ip)));
    wss.handleUpgrade(q, sock, head, (ws) => {
      const id = next++;
      let n = 0,
        since = Date.now(),
        joined = false;
      ws.alive = true;
      r.guests.set(id, ws);
      r.worker.postMessage(['entra', id, 'c' + id]);
      ws.on('error', () => ws.terminate());
      ws.on('pong', () => (ws.alive = true));
      ws.on('close', () => {
        if (r.guests.get(id) !== ws) return;
        r.guests.delete(id);
        r.worker.postMessage(['sale', id]);
      });
      ws.on('message', (d, binary) => {
        if (ws.readyState !== 1) return;
        if (Date.now() - since > 1000) (since = Date.now()), (n = 0);
        if (binary || ++n > 200) return ws.terminate();
        let text = d.toString();
        if (!joined && text.startsWith('{"t":"join"')) {
          joined = true;
          let m;
          try {
            const j = JSON.parse(text);
            m = j.marca;
            // Un nombre sin el pase del sitio entra igual, pero se ve que no está registrado: nadie se hace pasar por otro.
            if (key && !suyo(j.nombre17, j.name)) text = JSON.stringify({ ...j, nombre17: undefined, name: ('Inv. ' + word(j.name, 40)).slice(0, 16).trim() });
          } catch {}
          if (/^[a-f0-9]{32}$/.test(m)) {
            const h = createHash('sha256').update('c17|' + m).digest('hex').slice(0, 24);
            if (blocked.has(h)) return part(ws, 'El dueño del juego bloqueó este equipo en las partidas por internet.');
            r.worker.postMessage(['marca', id, h]);
          }
        }
        r.worker.postMessage(['dice', id, text]);
      });
    });
  });
  const beat = setInterval(() => {
    for (const ws of wss.clients) ws.alive ? ((ws.alive = false), ws.ping()) : ws.terminate();
    for (const r of rooms.values()) if (Date.now() - r.heard > 20000) fault('La sala ' + r.id + ' dejó de contestar: se reinicia.'), (r.heard = Date.now()), r.worker.terminate();
  }, 10000);

  // ---------- Medidas del equipo ----------
  let cpuWas = null,
    netWas = null,
    ownWas = process.cpuUsage(),
    ownAt = Date.now();
  const line = (f) => readFileSync(f, 'utf8');
  function machine() {
    const out = { memTotal: os.totalmem(), carga: os.loadavg()[0], encendido: Math.round(process.uptime()) };
    const own = process.cpuUsage(ownWas),
      ms = Math.max(1, Date.now() - ownAt);
    out.propia = (own.user + own.system) / 10 / ms;
    ownWas = process.cpuUsage();
    ownAt = Date.now();
    try {
      const c = line('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1).map(Number),
        all = c.slice(0, 8).reduce((a, b) => a + b),
        idle = c[3] + c[4];
      if (cpuWas) out.cpu = (100 * (1 - (idle - cpuWas.idle) / Math.max(1, all - cpuWas.all)));
      cpuWas = { all, idle };
      out.mem = out.memTotal - 1024 * Number(line('/proc/meminfo').match(/MemAvailable:\s+(\d+)/)[1]);
      let rx = 0, tx = 0;
      for (const l of line('/proc/net/dev').split('\n').slice(2)) {
        const [name, ...v] = l.trim().split(/[:\s]+/);
        if (/^(eth|en)/.test(name)) (rx += +v[0]), (tx += +v[8]);
      }
      if (netWas) (out.baja = ((rx - netWas.rx) * 1000) / (Date.now() - netWas.at)), (out.sube = ((tx - netWas.tx) * 1000) / (Date.now() - netWas.at));
      netWas = { rx, tx, at: Date.now() };
      const d = statfsSync('/');
      out.discoTotal = d.blocks * d.bsize;
      out.disco = out.discoTotal - d.bavail * d.bsize;
    } catch {}
    return out;
  }

  // ---------- Lista y panel ----------
  let hour = 0,
    talking = false,
    quiet = 0;
  function sheet(end) {
    const busy = load() > 0.75;
    return {
      puesto: post, version, sello: mark, sirve: SIRVE, sirveIstmo: SIRVE_ISTMO, cfg, saliendo: leaving ? 1 : 0, fin: end ? 1 : 0, equipo: machine(), hechas: done.splice(0), errores: faults.splice(0, 10),
      salas: [...rooms.values()].map((r) => ({ id: 'of-' + post + '-' + r.id, nombre: r.name, mapa: r.spec.map, modo: r.spec.n > 1 ? (r.spec.together ? 'juntos' : 'bandos') : 'personas', reglas: [...(r.spec.off ? [r.spec.off.length === Object.keys(GARAGE).length ? 'SIN VEHÍCULOS' : 'VEHÍCULOS LIMITADOS'] : []), ...carteles(r.spec.norma)], tropas: r.spec.n, nivel: r.spec.level, gente: r.guests.size, tope: r.spec.max, zona: zone, url: base + '/' + r.id, abierta: r.open && r.info && !busy ? 1 : 0, paso: r.info?.paso || 0, ahora: r.info?.ahora })),
    };
  }
  async function report(end = false) {
    if (!site || !key || (talking && !end)) return;
    talking = true;
    const s = sheet(end),
      cuerpo = JSON.stringify(s),
      hora = (hour = Math.max(hour + 1, Date.now()));
    try {
      const r = await fetch(site, { method: 'POST', body: JSON.stringify({ cota17: 1, a: 'oficial', hora, cuerpo, firma: createHmac('sha256', key).update(hora + '|' + cuerpo).digest('hex') }), headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(8000) }),
        m = await r.json();
      if (!m.ok) throw Error('el sitio contestó «' + (m.error || r.status) + '»');
      quiet = 0;
      blocked = new Set(m.bloqueos);
      for (const o of m.ordenes) obey(o);
      if (!leaving && !closed && Array.isArray(m.config?.salas) && m.config.n !== cfg) (cfg = m.config.n), adopt(m.config.salas.map(fromPanel).filter(Boolean));
      if (!ready4) (ready4 = true), cfg < 0 && adopt(wanted);
    } catch (e) {
      done.push(...s.hechas);
      faults.unshift(...s.errores);
      if (!ready4 && quiet >= 4 && !closed) (ready4 = true), adopt(wanted);
      if (quiet++ % 40 === 0) console.error('No se pudo avisar a la lista: ' + e.message);
    }
    talking = false;
  }
  function obey({ n, sala, tipo, dato }) {
    done.push(n);
    const r = rooms.get(sala.split('-').slice(2).join('-'));
    if (!r) return;
    if (tipo === 'cerrar') {
      r.open = false;
      for (const ws of r.guests.values()) part(ws, 'El dueño del juego cerró esta sala.');
    } else if (tipo === 'abrir') r.open = true;
    else r.worker.postMessage(['orden', tipo, dato]);
  }
  const news = setInterval(report, Number(env.CADA || 3000));
  // Con todas las salas de un mapa casi llenas se abre otra, si el equipo da; las de más se cierran al quedar vacías.
  const grow = setInterval(() => {
    if (leaving) {
      const late = Date.now() - leaving > Number(env.ESPERA_MIN || 60) * 60000;
      if (late) for (const r of rooms.values()) for (const ws of r.guests.values()) part(ws, 'Hay una versión nueva del servidor. Volvé a entrar desde la lista.');
      if (late || !gente()) stop();
      return;
    }
    for (const spec of wanted) {
      const same = [...rooms.values()].filter((r) => r.spec.id === spec.id);
      if (rooms.size < most && load() < 0.5 && same.every((r) => r.open && r.guests.size >= r.spec.max * 0.85)) open(spec, true);
    }
    for (const r of rooms.values()) {
      if (r.guests.size) r.empty = Date.now();
      else if (r.extra && Date.now() - r.empty > 300000) rooms.delete(r.id), r.worker.terminate();
    }
  }, 5000);
  // Versión nueva: este proceso deja de recibir gente y se va cuando termina la última partida.
  const drain = () => {
    if (leaving) return;
    leaving = Date.now();
    console.log('Saliendo: espera a que terminen ' + gente() + ' jugadores.');
    report();
  };
  let ended;
  const over = new Promise((r) => (ended = r));
  async function stop() {
    if (closed) return over;
    closed = true;
    for (const t of [beat, news, grow]) clearInterval(t);
    for (const r of rooms.values()) for (const ws of r.guests.values()) part(ws, 'El servidor se está reiniciando. Volvé a entrar en un minuto.');
    await Promise.race([report(true), new Promise((r) => setTimeout(r, 3000))]);
    for (const r of rooms.values()) await r.worker.terminate();
    for (const ws of wss.clients) ws.terminate();
    http.close();
    http.closeAllConnections();
    ended();
  }
  if (ready4) adopt(wanted);
  const ready = new Promise((ok, bad) => http.on('error', bad).listen(port, '127.0.0.1', () => ok(http.address().port)));
  setTimeout(report, 50);
  return { ready, stop, drain, over, rooms, load, fault, port: () => http.address().port, info: () => ({ version, mark }) };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const s = start();
  process.on('SIGUSR2', s.drain);
  for (const k of ['SIGTERM', 'SIGINT']) process.on(k, s.stop);
  process.on('uncaughtException', (e) => (s.fault(e), s.stop().then(() => process.exit(1))));
  process.on('unhandledRejection', (e) => s.fault(e));
  s.ready.then((p) => console.log('Cota 17 oficial, puerto ' + p + ', versión ' + s.info().version + ', sello ' + s.info().mark), (e) => (console.error(e.message), process.exit(1)));
  s.over.then(() => process.exit(0));
}
