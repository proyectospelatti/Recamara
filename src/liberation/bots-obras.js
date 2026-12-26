// Los bots y las obras de Liberation: construyen lo que más falta hace, reparan, piden vehículos y vuelan lo ajeno.
// Se mezcla en Bots como crew.js. Cada tanto un repaso por bando reparte tareas a unos pocos (b.site); el resto sigue peleando.
import { points, lotes, bases, height } from '../map.js';
import { GRENADE, inBase } from '../shared.js';
import { obstacleDistance } from '../collision.js';
import { OBRAS, PEDIDOS, ARSENAL, lugar, LIVIANO, PESADO, alLote, enMundo } from './lotes.js';
import { OBRA, trabajo, lista, noSePuede } from './obras.js';
const { hypot, min, max, abs, atan2 } = Math;
const dist = (p, q) => hypot(q.x - p.x, q.z - p.z);
const yawTo = (dx, dz) => atan2(-dx, -dz);
const RESERVA = 35; // lo que dejan siempre en un sector para que los demás puedan reaparecer
// Lo que más conviene pedir: primero lo pesado; el camión, solo si el bando se quedó sin ninguno.
const GUSTO = { [LIVIANO]: [2, 1, 0, 3], [PESADO]: [5, 4] };
export const siteBrain = {
  planSites() {
    const m = this.m,
      time = m.time;
    if (m.phase !== 'playing' || time < (this.siteAt || 0)) return;
    this.siteAt = time + 3.4;
    for (const team of [0, 1]) {
      const mine = this.list.filter((c) => c.p.team === team && c.p.hp > 0 && c.p.vehicle < 0 && m.clients.has(c.p.id)),
        idle = mine.filter((c) => !c.bot.site && !c.bot.ride && !c.bot.target && !(c.p.ko > 0) && time - c.bot.hurtAt > 5 && !inBase(c.p, team, 30)),
        foe = bases[1 - team],
        jobs = [];
      let busy = mine.filter((c) => c.bot.site && c.bot.site.what !== 'volar').length;
      const have = [0, 0, 0];
      for (const l of lotes) if (l.base === undefined && m.points[l.point].owner === team && lista(m.obras[l.i])) have[l.kind]++;
      for (const l of lotes) {
        // El taller de la base queda para la gente: los bots salen con los vehículos que ya están ahí.
        if (l.base !== undefined) continue;
        const pt = lugar(m, l),
          ob = m.obras[l.i],
          hands = mine.filter((c) => c.bot.site?.i === l.i).length;
        if (pt.owner !== team) {
          // Obra rival: el que ande cerca con granadas la vuela.
          if (pt.owner === 1 - team && ob.progress > 0.2 && !hands) jobs.push({ l, what: 'volar', s: 3, reach: 60, crew: 2 });
          continue;
        }
        if (pt.contested) continue;
        const o = OBRAS[l.kind],
          task = trabajo(ob),
          left = o.cost * (1 - ob.progress);
        if (task === 'construir' && pt.supply > (ob.progress ? 12 : min(RESERVA + left * 0.5, 230))) {
          const s = (ob.progress ? 4 : 0) + [2.6, 2, 2.4][l.kind] - have[l.kind] * 0.9 - dist(points[l.point], foe) / 900 + pt.supply / 400;
          if (hands < 3) jobs.push({ l, what: 'obra', s, reach: 95, crew: 3 - hands });
        } else if (task === 'reparar' && ob.life < 0.75 && pt.supply > RESERVA && !hands) jobs.push({ l, what: 'obra', s: 2.5, reach: 70, crew: 1 });
        else if (!task && l.kind !== ARSENAL && !ob.job && !hands && time > (ob.askAt || 0)) {
          const k = GUSTO[l.kind].find((k) => pt.supply >= PEDIDOS[k].cost + RESERVA && !noSePuede(m, team, l.i, k) && (k !== 3 || !m.vehicles.some((v) => v.team === team && v.hp > 0 && v.cargo)));
          if (k !== undefined) jobs.push({ l, what: 'pedir', k, s: 3.2, reach: 110, crew: 1 });
        }
      }
      jobs.sort((a, b) => b.s - a.s);
      for (const { l, what, k, reach, crew } of jobs) {
        const raid = what === 'volar';
        if (!raid && busy >= max(2, mine.length * 0.4)) continue;
        let n = crew;
        for (const c of idle.filter((c) => !c.bot.site && dist(c.p, l) < reach && (!raid || c.p.grenades > 0)).sort((a, b) => dist(a.p, l) - dist(b.p, l))) {
          if (!n--) break;
          // Cada uno se para en un costado distinto.
          const o = OBRAS[l.kind].lote,
            side = (c.p.id + n) % 2 ? 1 : -1,
            spot = what === 'pedir' ? [side * (o.w - 0.4), -o.frente - 1.2] : [side * (o.w + 1), (((c.p.id * 7) % 5) / 5 - 0.4) * o.atras];
          c.bot.site = { i: l.i, what, k, until: time + 70, at: spot };
          if (!raid) busy++;
        }
      }
    }
  },
  // Devuelve si este bot está con una obra (y ya decidió qué hacer en este paso).
  doSite(c, b, out, setMove, setLook, setSprint) {
    const m = this.m,
      p = c.p,
      time = m.time,
      s = b.site,
      l = lotes[s.i],
      ob = m.obras[s.i],
      own = lugar(m, l).owner === p.team,
      stop = () => ((b.site = null), false);
    if (time > s.until || time - b.hurtAt < 1.5) return stop();
    if (s.what === 'volar') {
      if (own || !ob.progress || p.grenades <= 0) return stop();
      const d = dist(p, l);
      if (d > 26 || d < GRENADE.radius + 3) {
        const k = d > 26 ? 1 : -1;
        setMove(k > 0 ? this.route(c, b, l.x, l.z, 'volar' + s.i) : { x: p.x - l.x, z: p.z - l.z });
        setSprint(k > 0 && d > 40);
        return true;
      }
      setLook({ yaw: yawTo(l.x - p.x, l.z - p.z), pitch: 0.1 });
      if (!b.nade && time > (s.next || 0)) {
        s.next = time + 2.2;
        const [x, z] = enMundo(l, 0, -OBRAS[l.kind].lote.frente * 0.4),
          plan = this.planThrow(c, x, height(x, z), z);
        if (plan) b.nade = { ...plan, at: time + 0.4 };
        else if ((s.tries = (s.tries || 0) + 1) > 2) return stop();
      }
      return true;
    }
    if (!own) return stop();
    if (s.wait !== undefined) {
      // Ya lo pidió: espera al costado y, cuando sale, se sube.
      const v = m.vehicles[s.wait];
      if (!v || v.hp <= 0 || v.absent) return stop();
      if (!(v.prep > 0) && !v.leaving) {
        if (v.seats[0] === null) b.ride = { id: v.id, seat: 0, at: time };
        const mate = this.list.find((o) => o !== c && o.p.team === p.team && o.p.hp > 0 && o.p.vehicle < 0 && !o.bot.ride && !o.bot.target && dist(o.p, v) < 45);
        if (mate && PEDIDOS[s.k].obra !== undefined && [1, 2, 5].includes(s.k)) (mate.bot.site = null), (mate.bot.ride = { id: v.id, seat: s.k === 5 ? 2 : 1, at: time });
        return stop();
      }
      s.until = max(s.until, time + 5);
      const o = OBRAS[l.kind].lote,
        [x, z] = enMundo(l, s.at[0] * 1.25, -o.frente - o.playa * 0.6);
      if (hypot(x - p.x, z - p.z) > 1.2) setMove(this.route(c, b, x, z, 'espera' + s.i));
      else setLook({ yaw: yawTo(v.x - p.x, v.z - p.z), pitch: 0 }), (out.crouch = true);
      return true;
    }
    if (s.what === 'obra' && (!trabajo(ob) || (lugar(m, l).supply < 1 && time > (s.dry ||= time + 6)))) return stop();
    const [x, z] = enMundo(l, ...s.at),
      d = hypot(x - p.x, z - p.z),
      close = s.what === 'obra' ? alLote(l, p.x, p.z, false) < OBRA.reach - 0.5 : alLote(l, p.x, p.z) < OBRA.menu - 0.6;
    if (!close || (d > 1.5 && !s.there)) {
      if (close && time > (s.near ||= time + 4)) s.there = true;
      setMove(this.route(c, b, x, z, 'obra' + s.i + s.what));
      setSprint(d > 12);
      return true;
    }
    s.there = true;
    setLook({ yaw: yawTo(l.x - p.x, l.z - p.z), pitch: -0.35 });
    if (s.what === 'obra') {
      out.build = true;
      s.until = max(s.until, time + 8);
      return true;
    }
    ob.askAt = time + 25;
    if (!m.order(c, s.i, s.k)) return stop();
    s.wait = ob.job.v;
    s.until = time + PEDIDOS[s.k].time + 30;
    return true;
  },
  // Cuánto suma para el camión que un sector tenga obras: a medio hacer, o talleres a los que pedirles.
  wantsLoad(i) {
    let s = 0;
    for (const l of lotes) if (l.point === i && this.m.obras[l.i].progress > 0) s += this.m.obras[l.i].progress < 1 ? 1.2 : l.kind === ARSENAL ? 0.2 : 0.6;
    return min(1.6, s);
  },
  // Obra rival a la vista de un blindado sin otro blanco: adónde tirarle.
  siteTarget(v) {
    if (this.m.time < (v.siteAt || 0)) return v.siteAim || null;
    v.siteAt = this.m.time + 1.5;
    v.siteAim = null;
    for (const l of lotes) {
      if (l.base !== undefined || this.m.points[l.point].owner !== 1 - v.team || !(this.m.obras[l.i].progress > 0.25) || abs(l.x - v.x) > 150 || abs(l.z - v.z) > 150) continue;
      const d = dist(v, l),
        y = v.y + 2.2,
        ty = l.y + 1.4;
      if (d < 18 || d > 150 || obstacleDistance(v.x, y, v.z, (l.x - v.x) / d, (ty - y) / d, (l.z - v.z) / d, d) < d - 7) continue;
      return (v.siteAim = { x: l.x, y: ty, z: l.z });
    }
    return null;
  },
};
