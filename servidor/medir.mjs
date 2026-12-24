// Cuánta gente aguanta este equipo: abre salas de verdad, les conecta jugadores que caminan y tiran, y mide el tiempo por
// paso y el uso de procesador. Uso: node servidor/medir.mjs [segundos] [salas]  (por ejemplo "valle:8:1:24,istmo:12:1:24")
import { WebSocket } from 'ws';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
if (process.argv[2] === 'servidor') {
  const { start } = await import('./oficial.mjs');
  const s = start({ ...process.env, PUERTO: '0', CLAVE: '', SITIO: '' });
  process.send({ port: await s.ready });
  setInterval(() => process.send({ salas: [...s.rooms.values()].map((r) => ({ id: r.id, max: r.spec.max, ...r.info, ahora: undefined })), cpu: process.cpuUsage(), mem: process.memoryUsage().rss, at: Date.now() }), 1000);
} else {
  const secs = Number(process.argv[2] || 30),
    spec = process.argv[3] || 'valle:16:1:32,quebrada:16:1:32,istmo:16:1:32',
    child = fork(fileURLToPath(import.meta.url), ['servidor'], { env: { ...process.env, SALAS: spec, MAX_SALAS: String(spec.split(',').length) } });
  let last = null,
    ports,
    bytes = 0;
  const got = new Promise((r) => (ports = r));
  child.on('message', (m) => (m.port ? ports(m.port) : (last = m)));
  const port = await got;
  while (!last?.salas.length || last.salas.some((r) => r.paso === undefined)) await new Promise((r) => setTimeout(r, 200));
  const people = [];
  for (const r of last.salas)
    for (let i = 0; i < r.max; i++) {
      const ws = new WebSocket('ws://127.0.0.1:' + port + '/' + r.id, { headers: { 'x-forwarded-for': '10.0.' + people.length + '.1' } });
      let seq = 0,
        yaw = Math.random() * 6.28;
      ws.on('error', () => {});
      ws.on('message', (d) => (bytes += d.length));
      ws.on('open', () => {
        ws.send(JSON.stringify({ t: 'join', name: 'P' + i, kit: 0, e: 'pc' }));
        ws.timer = setInterval(() => ws.send(JSON.stringify({ t: 'input', seq: ++seq, yaw: (yaw += (Math.random() - 0.5) * 0.2), pitch: 0, f: 1, s: 0, sprint: seq % 200 < 120, fire: seq % 90 < 12, crouch: false, vt: null })), 33);
      });
      people.push(ws);
      await new Promise((r) => setTimeout(r, 30));
    }
  await new Promise((r) => setTimeout(r, 8000));
  const a = last,
    b0 = bytes,
    peak = [];
  for (let i = 0; i < secs; i++) await new Promise((r) => setTimeout(r, 1000)), peak.push(...last.salas.map((r) => r.peor || 0));
  const s = (last.at - a.at) / 1000,
    cpu = (last.cpu.user + last.cpu.system - a.cpu.user - a.cpu.system) / 1e6 / s;
  peak.sort((x, y) => x - y);
  console.log(JSON.stringify({ salas: last.salas.map((r) => r.id + ': ' + r.gente + ' personas, ' + r.soldados + ' soldados, ' + r.paso.toFixed(2) + ' ms por paso'), personas: people.filter((w) => w.readyState === 1).length, nucleos: +cpu.toFixed(2), peorPaso95: +peak[Math.floor(peak.length * 0.95)].toFixed(1), memoriaMB: Math.round(last.mem / 1e6), subidaMbps: +(((bytes - b0) * 8) / 1e6 / s).toFixed(1), procesador: readFileSync('/proc/cpuinfo', 'utf8').match(/model name\s*:\s*(.*)/)?.[1] }, null, 1));
  child.kill();
  process.exit(0);
}
