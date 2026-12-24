// Costo puro de una sala en tiempo de procesador (no lo ensucia lo demás que corra en el equipo).
// Uso: C17_MAPA=istmo node servidor/paso.mjs <tropas por bando> <personas> [segundos de partida]
import { deflateSync } from 'node:zlib';
import { Match } from '../src/match.js';
import { attend } from '../src/portero.js';
import { mapId } from '../src/map.js';
const n = Number(process.argv[2] ?? 8),
  people = Number(process.argv[3] ?? 8),
  secs = Number(process.argv[4] ?? 40),
  match = new Match(),
  seats = [];
match.setRoom(n > 1 ? { n, level: 1, together: false } : null);
let raw = null,
  sent = 0;
for (let i = 0; i < people; i++) {
  const s = attend(match, { readyState: 1, bufferedAmount: 0, send: (d) => typeof d !== 'string' && (raw = d), close() {} }, { free: true });
  s.hear(JSON.stringify({ t: 'join', name: 'P' + i, kit: 0 }));
  seats.push({ s, yaw: Math.random() * 6, seq: 0 });
}
const step = [];
let t = process.cpuUsage();
const all = t;
for (let i = 0; i < secs * 30; i++) {
  for (const q of seats) match.input(q.s.client, { seq: ++q.seq, yaw: (q.yaw += Math.random() * 0.2 - 0.1), pitch: 0, f: 1, s: 0, sprint: q.seq % 200 < 120, fire: q.seq % 90 < 12 });
  match.tick();
  if (i % 2) match.publish(), (sent += deflateSync(new Uint8Array(raw), { level: 4 }).length * people);
  if (i % 30 === 29) {
    const u = process.cpuUsage(t);
    step.push((u.user + u.system) / 30000);
    t = process.cpuUsage();
  }
}
step.sort((a, b) => a - b);
const u = process.cpuUsage(all),
  ms = (u.user + u.system) / 1000 / (secs * 30);
console.log(mapId.padEnd(9), n + ' vs ' + n, people + ' personas', match.clients.size + ' soldados', '| paso medio ' + ms.toFixed(2) + ' ms, peor segundo ' + step.at(-1).toFixed(2) + ' ms |', ((100 * ms) / (1000 / 30)).toFixed(1) + ' % de un núcleo |', ((sent * 8) / 1000 / secs / people).toFixed(0) + ' kb/s por persona');
process.exit(0);
