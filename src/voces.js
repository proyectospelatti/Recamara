// Voces de combate. Cada soldado avisa lo que le pasa (recarga, granada, herido, tanque a la vista) en el idioma de su
// bando: inglés los americanos y ruso los rusos. Para el bando propio sale el texto en castellano.
// Acá se decide quién habla, cuándo y que no se pisen; el sonido lo pone sound.js con src/sonidos/voces.
const { hypot, min, max, random, abs } = Math;
// texto: lo que se lee; gap: segundos hasta que el mismo bando repita esa frase; prio: 3 interrumpe la espera.
export const LINES = {
  contacto: { text: '¡Contacto! ¡Enemigo a la vista!', gap: 22, prio: 1 },
  recarga: { text: '¡Recargando! ¡Cubrime!', gap: 9, prio: 1 },
  granada: { text: '¡Granada! ¡Al piso!', gap: 4, prio: 3 },
  tiro: { text: '¡Va granada!', gap: 6, prio: 2 },
  herido: { text: '¡Me dieron! ¡Necesito un médico!', gap: 5, prio: 3 },
  aguanta: { text: '¡Aguantá! ¡Ya voy!', gap: 6, prio: 2 },
  baja: { text: '¡Le di! ¡Uno menos!', gap: 14, prio: 1 },
  caido: { text: '¡Hombre caído! ¡Hombre caído!', gap: 14, prio: 2 },
  tanque: { text: '¡Tanque! ¡Blindado enemigo!', gap: 40, prio: 3 },
  tomado: { text: '¡Posición asegurada! ¡Es nuestra!', gap: 10, prio: 2 },
  pierden: { text: '¡Nos están tomando la posición!', gap: 45, prio: 2 },
  avanzar: { text: '¡Avancen! ¡Vamos, vamos!', gap: 30, prio: 1 },
  cubro: { text: '¡Fuego de cobertura!', gap: 18, prio: 1 },
  apretados: { text: '¡Nos tienen clavados!', gap: 30, prio: 1 },
  gracias: { text: '¡Gracias, hermano!', gap: 5, prio: 2 },
  subir: { text: '¡Subite! ¡Vamos!', gap: 14, prio: 1 },
  vacio: { text: '¡Me quedé sin munición!', gap: 12, prio: 2 },
  cubrirse: { text: '¡A cubierto!', gap: 12, prio: 2 },
  tirador: { text: '¡Francotirador! ¡Cabeza abajo!', gap: 40, prio: 2 },
};
export const ORDER = ['contacto', 'recarga', 'granada', 'tiro', 'herido', 'aguanta', 'baja', 'caido', 'tanque', 'tomado', 'pierden', 'avanzar', 'cubro', 'apretados', 'gracias', 'subir', 'vacio', 'cubrirse', 'tirador'];
const HEAR = { own: 46, foe: 32 }, // hasta dónde se los oye
  TALK = 1.5, // pausa entre dos frases del mismo bando
  AGAIN = 5; // pausa del mismo soldado
// Cada soldado tiene siempre la misma voz (dos por bando) y su propio tono.
export const voiceOf = (p) => p.team * 2 + (p.id % 2);
export const toneOf = (p) => 0.95 + ((p.id * 7919) % 11) / 100;
// play(voz, frase, posición o nada si es uno mismo, tono): devuelve los segundos que dura o 0 si no está.
// show(nombre, texto): cartel para el bando propio. mode(): 0 sin voces, 1 solo mi bando, 2 todas.
export function makeVoices({ play, show, mode, luck = random, sees = () => true }) {
  let was = new Map(),
    clock = 0,
    next = 0,
    shots = new Map(),
    seen = {},
    owners = [];
  const queue = [],
    said = new Map(),
    busy = [0, 0],
    lastOf = new Map(),
    throws = new Set();
  const want = (p, kind, delay = 0, chance = 1) => {
    if (luck() < chance && queue.length < 12 && !queue.some((q) => q.kind === kind && q.id === p.id)) queue.push({ id: p.id, kind, at: clock + delay });
  };
  const nearest = (list, x, z, team, reach, not) => {
    let best = null,
      d = reach;
    for (const p of list) {
      if (p.team !== team || p.id === not || !(p.hp > 0)) continue;
      const k = hypot(p.x - x, p.z - z);
      if (k < d) (d = k), (best = p);
    }
    return best;
  };
  return {
    queue,
    reset() {
      was = new Map();
      shots = new Map();
      queue.length = 0;
      seen = {};
      owners = [];
      throws.clear();
      said.clear();
      lastOf.clear();
    },
    // Eventos de la partida.
    event(m, state) {
      if (!state || !mode()) return;
      const who = (n) => state.players.find((p) => p.id === n);
      if (m.kind === 'shot') {
        const p = who(m.id);
        if (!p) return;
        const last = shots.get(p.id) ?? -99;
        shots.set(p.id, clock);
        if (clock - last > 12) want(p, 'contacto', 0.5, 0.35);
        if (m.sniper) {
          const t = nearest(state.players, m.tx, m.tz, 1 - p.team, 14);
          if (t && hypot(m.tx - m.x, m.tz - m.z) > 80) want(t, 'tirador', 0.6, 0.5);
        }
      } else if (m.kind === 'blast' || m.kind === 'destroy') {
        for (const team of [0, 1]) {
          const p = nearest(state.players, m.x, m.z, team, 16);
          if (p) want(p, 'cubrirse', 0.7, 0.3);
        }
      } else if (m.kind === 'reviving') {
        const p = who(m.id);
        if (!p) return;
        want(p, 'aguanta', 0.1, 0.9);
        const other = nearest(state.players, p.x, p.z, p.team, 20, p.id);
        if (other) want(other, 'cubro', 1.6, 0.5);
      }
    },
    update(dt, state, me, ear) {
      clock += dt;
      if (!state || !mode()) return;
      if (clock >= next) {
        next = clock + 0.2;
        const now = new Map();
        for (const p of state.players) {
          const o = was.get(p.id);
          now.set(p.id, { reload: p.reload, throwing: p.throwing, down: !!p.down, kills: p.kills, hp: p.hp, vehicle: p.vehicle, dry: p.ammo === 0 && p.reserve === 0, cry: o?.cry ?? 0 });
          if (!o || hypot(p.x - ear.x, p.z - ear.z) > 60) continue;
          const live = p.hp > 0 && !p.down,
            hot = clock - (shots.get(p.id) ?? -99) < 5;
          if (live && p.reload > 0 && !(o.reload > 0) && hot) want(p, 'recarga', 0.15, 0.6);
          if (live && p.throwing > 0 && !(o.throwing > 0)) want(p, 'tiro', 0.1, 0.85);
          if (live && now.get(p.id).dry && !o.dry && hot) want(p, 'vacio', 0.2, 0.9);
          if (p.down && !o.down) {
            want(p, 'herido', 0.9, 0.95);
            now.get(p.id).cry = clock + 8 + luck() * 5;
            const mate = nearest(state.players, p.x, p.z, p.team, 25, p.id);
            if (mate) want(mate, 'caido', 1.8, 0.55);
          } else if (p.down && clock > o.cry) want(p, 'herido', 0, 0.8), (now.get(p.id).cry = clock + 9 + luck() * 6);
          if (live && o.down) want(p, 'gracias', 0.7, 0.9);
          if (live && p.kills > o.kills) want(p, 'baja', 0.45, 0.35);
          if (live && p.vehicle >= 0 && o.vehicle < 0 && nearest(state.players, p.x, p.z, p.team, 12, p.id)) want(p, 'subir', 0.4, 0.45);
          if (live && p.stun > 0.6 && hot) want(p, 'apretados', 0.6, 0.12);
        }
        was = now;
        // Granada en el piso cerca de alguien: avisa el que la tiene más cerca, sea del bando que sea.
        for (const g of state.grenades || []) {
          if (throws.has(g.id) || g.fuse > 2.6) continue;
          for (const team of [0, 1]) {
            const p = nearest(state.players, g.x, g.z, team, 7);
            if (p && abs(p.y - g.y) < 3) throws.add(g.id), want(p, 'granada', 0.05, 0.9);
          }
          if (throws.size > 60) throws.clear();
        }
        for (const v of state.vehicles) {
          if (v.kind !== 1 || !(v.hp > 0) || v.absent || v.respawn > 0) continue;
          if (hypot(v.x - ear.x, v.z - ear.z) > 150 || clock - (seen[v.id] ?? -99) < 45) continue;
          const team = v.crew ?? v.team;
          const p = nearest(state.players, ear.x, ear.z, 1 - team, 40);
          if (p && p.vehicle < 0 && !p.down && sees(p, v)) (seen[v.id] = clock), want(p, 'tanque', 0.3, 0.9);
        }
        (state.points || []).forEach((q, i) => {
          const o = owners[i];
          owners[i] = { owner: q.owner, progress: q.progress };
          if (!o || !this.places?.[i]) return;
          const at = this.places[i];
          if (q.owner >= 0 && q.owner !== o.owner) {
            const p = nearest(state.players, at.x, at.z, q.owner, 60);
            if (p) want(p, 'tomado', 0.8, 0.95), want(p, 'avanzar', 6, 0.5);
          } else if (q.owner >= 0 && q.owner === o.owner && abs(q.progress) < abs(o.progress) - 0.001) {
            const p = nearest(state.players, at.x, at.z, q.owner, 60);
            if (p) want(p, 'pierden', 0.3, 0.6);
          }
        });
      }
      for (let i = 0; i < queue.length; i++) {
        const q = queue[i];
        if (clock < q.at) continue;
        const p = state.players.find((n) => n.id === q.id),
          line = LINES[q.kind],
          mine = me && q.id === me.id,
          own = !me || p?.team === me.team,
          d = p && !mine ? hypot(p.x - ear.x, p.z - ear.z) : 0;
        const drop = !p || (q.kind === 'herido' ? !p.down : !(p.hp > 0) || p.down) || d > (own ? HEAR.own : HEAR.foe) || (!own && mode() < 2) || clock - q.at > (line.prio > 1 ? 2.2 : 1.2) || clock - (said.get(p.team + q.kind) ?? -99) < line.gap || clock - (lastOf.get(q.id) ?? -99) < AGAIN;
        if (drop) {
          queue.splice(i--, 1);
          continue;
        }
        if (clock < busy[p.team] && line.prio < 3) continue; // espera a que el otro termine
        queue.splice(i--, 1);
        const secs = play(voiceOf(p), q.kind, mine ? null : { x: p.x, y: p.y + (p.down ? 0.4 : 1.55), z: p.z }, toneOf(p));
        if (!secs) continue;
        busy[p.team] = clock + secs + TALK * (0.5 + luck());
        said.set(p.team + q.kind, clock);
        lastOf.set(q.id, clock);
        if (own && !mine && line.text) show(p.name, line.text, min(3.4, max(1.6, secs + 1)));
      }
    },
  };
}
