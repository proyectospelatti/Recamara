// Busca salas abiertas en la red de esta PC: pregunta a cada dirección del wifi por los dos puertos del juego.
import { get } from 'node:http';
export const PORTS = [47817, 8787];
const ask = (host, port) =>
  new Promise((done) => {
    let text = '';
    const req = get({ host, port, path: '/sala', timeout: 700, agent: false }, (res) => {
      if (res.statusCode !== 200) return res.destroy(), done(null);
      res.setEncoding('utf8');
      res.on('data', (d) => ((text += d), text.length > 1024 && res.destroy()));
      res.on('close', () => {
        try {
          const m = JSON.parse(text);
          done(m.cota17 === 1 ? { at: host + ':' + port, room: JSON.stringify(m) } : null);
        } catch {
          done(null);
        }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(null));
  });
export async function nearby(mine, own) {
  const jobs = [];
  for (const ip of mine.slice(0, 3)) {
    const net = ip.slice(0, ip.lastIndexOf('.') + 1);
    for (let i = 1; i < 255; i++) for (const port of PORTS) if (!(net + i === ip && port === own)) jobs.push([net + i, port]);
  }
  const out = [];
  await Promise.all(Array.from({ length: 96 }, async () => { for (let j; (j = jobs.pop()); ) { const r = await ask(...j); if (r) out.push(r); } }));
  return out;
}
