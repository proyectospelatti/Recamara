// Levanta sitio/ con PHP en esta máquina, con sus datos en una carpeta temporal, para probar las salas de verdad.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const hayPhp = spawnSync('php', ['-r', 'exit(extension_loaded("pdo_sqlite") && extension_loaded("mbstring") ? 0 : 1);']).status === 0;
export async function sitioLocal({ ajustes = '', puerto = 0, workers = 4 } = {}) {
  const port = puerto || (await new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }));
  const datos = mkdtempSync(join(tmpdir(), 'c17-salas-'));
  if (ajustes) writeFileSync(join(datos, 'salas.php'), '<?php return ' + ajustes + ';');
  const child = spawn('php', ['-S', '127.0.0.1:' + port, '-t', fileURLToPath(new URL('../sitio', import.meta.url))], { env: { ...process.env, C17_DATOS: datos, PHP_CLI_SERVER_WORKERS: String(workers) }, stdio: 'ignore', detached: true });
  const base = 'http://127.0.0.1:' + port + '/salas/api.php';
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base)).status === 405) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }
  return {
    base,
    datos,
    async pedir(a, m = {}) {
      const r = await fetch(base, { method: 'POST', body: JSON.stringify({ cota17: 1, a, ...m }), headers: { 'Content-Type': 'text/plain;charset=UTF-8' } });
      return { http: r.status, ...(await r.json()) };
    },
    cerrar() {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {}
      rmSync(datos, { recursive: true, force: true });
    },
  };
}
