// Lo que manda otro equipo nunca se usa como viene: un anfitrión con el juego tocado podría mandar índices que no
// existen, números absurdos o textos con HTML. sane() devuelve el mensaje limpio, o null si no se entiende.
import { vehicles as garages, points, MAPS } from './map.js';
import { WEAPONS, ROLES } from './shared.js';
import { placas } from './codec.js';
const FAR = 5000,
  num = (n, top = 1e7) => Number.isFinite(n) && Math.abs(n) <= top,
  text = (s) => s.replace(/[<>&"'`\\\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').slice(0, 160);
function clean(v, deep) {
  if (typeof v === 'string') return text(v);
  if (typeof v === 'number') return num(v, 1e10) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  if (typeof v !== 'object' || deep > 5) return null;
  if (Array.isArray(v)) return v.slice(0, 8192).map((x) => clean(x, deep + 1));
  const out = {};
  let n = 0;
  for (const k of Object.keys(v)) if (/^\w{1,24}$/.test(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && ++n < 60) out[k] = clean(v[k], deep + 1);
  return out;
}
const inside = (q) => num(q.x, FAR) && num(q.y, FAR) && num(q.z, FAR);
function goodState(s) {
  const { players, vehicles } = s;
  if (!(s.time >= 0) || !(s.time < 1e8) || !s.phase || !s.players.length || players.length > 32 || vehicles.length !== garages.length || s.points.length !== points.length || s.grenades.length > 120) return false;
  if (s.winner < -1 || s.winner > 1) return false;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.id !== i || v.kind !== (garages[i].kind || 0) || v.team > 1 || !inside(v)) return false;
  }
  const ids = new Set();
  for (const p of players) {
    if (ids.has(p.id) || !WEAPONS[p.gun] || p.vehicle >= vehicles.length || p.seat > 5 || !inside(p)) return false;
    ids.add(p.id);
    if (!ROLES[p.role]) p.role = 0;
    if (!(p.squad >= 0 && p.squad < 4)) p.squad = 0;
  }
  for (const pt of s.points) if (pt.owner < -1 || pt.owner > 1) return false;
  return true;
}
// binary: llegó como cuadro o tiro. Los textos nunca pueden hacerse pasar por eso.
export function sane(m, binary) {
  if (!m || typeof m !== 'object') return null;
  if (binary) return m.t === 'state' ? (goodState(m) ? m : null) : WEAPONS[m.gun] && inside(m) && num(m.tx, FAR * 2) ? m : null;
  if (m.t === 'state' || typeof m.t !== 'string') return null;
  const c = clean(m, 0);
  if (c.t === 'welcome') {
    if (!Number.isInteger(c.id) || (c.map !== undefined && !Object.hasOwn(MAPS, String(c.map)))) return null;
    if (c.room && !(c.room.n >= 2 && c.room.n <= 16 && ['0', '1', '2'].includes(String(c.room.level)))) c.room = null;
  }
  if (c.t === 'event' && typeof c.kind !== 'string') return null;
  return c;
}
// Nombres del equipo anfitrión: van directo a la tabla de nombres, así que se limpian ahí.
export function saneRoster(roster) {
  for (const [id, name] of roster) if (typeof name !== 'string' || text(name) !== name || name.length > 24) roster.set(id, text(String(name)).slice(0, 18) || 'Soldado');
  if (roster.size > 64) roster.clear();
  for (const [id, q] of placas) if (!Number.isInteger(q.rango) || q.rango > 200 || !(q.grado >= 0 && q.grado <= 200) || !/^[\w-]{0,30}$/.test(q.emblema) || !/^[\w-]{0,30}$/.test(q.pintura)) placas.delete(id);
}
