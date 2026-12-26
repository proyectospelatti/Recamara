import { seatCount } from './shared.js';
import { coast, lotes as lots, vehicles as fleet } from './map.js';
import { inicial } from './liberation/obras.js';
// Formato binario de la red. El estado completo con 32 jugadores ocupa ~1,5 kB
// (antes ~3,6 kB en JSON). Posiciones con 2 cm de resolución.
// En el istmo (±1024 m) no entra con 2 cm en 16 bits: ahí va con 3,3 cm.
const POS = coast ? 30 : 50,
  PHASES = ['waiting', 'playing', 'ended'],
  TAU = Math.PI * 2;
export const STATE = 1,
  SHOT = 2;
const q16 = (v, s) => Math.max(-32768, Math.min(32767, Math.round(v * s)));
const u8 = (v, s = 1) => Math.max(0, Math.min(255, Math.round(v * s)));
const angle = (a) => Math.round((((a % TAU) + TAU) % TAU) * (65535 / TAU)) & 65535;
const PLAYER = 41,
  GRENADE = 9,
  VEHICLE = 30,
  POINT = 4,
  HEAD = 20,
  TANK = 8,
  TRIP = 8,
  OBRA = 7;

export function encodeState(s) {
  // Los lugares libres de la flota para pedidos no viajan: del otro lado se completan.
  if (coast) s = { ...s, vehicles: s.vehicles.filter((v) => !(v.absent && fleet[v.id]?.extra)) };
  const grenades = s.grenades || [],
    works = (s.obras || []).flatMap((ob, i) => ((lots[i]?.base === undefined ? ob.progress || ob.ruin : ob.job) ? [i] : [])),
    hands = s.obras ? s.players.flatMap((p, i) => (p.build ? [i] : [])) : [];
  const buf = new ArrayBuffer(
      HEAD + s.players.length * (PLAYER+13) + s.vehicles.length * (VEHICLE + 7) + s.vehicles.filter((v) => v.kind === 1).length * TANK + s.vehicles.length * 5 + s.vehicles.filter((v) => v.awake).length * 12 + 2 + s.points.length * POINT + grenades.length * GRENADE + s.players.length + s.players.filter((p) => p.trip > 0).length * TRIP + (s.port ? s.points.length * 2 + 6 + s.vehicles.length : 0) + (s.obras ? 2 + works.length * OBRA + hands.length : 0),
    ),
    d = new DataView(buf);
  let o = 0;
  d.setUint8(o++, STATE);
  d.setFloat64(o, s.time);
  o += 8;
  d.setUint8(o++, Math.max(0, PHASES.indexOf(s.phase)));
  d.setInt8(o++, s.winner);
  d.setUint8(o++, u8(s.reset, 10));
  d.setUint16(o, Math.min(65535, s.scores[0]));
  d.setUint16(o + 2, Math.min(65535, s.scores[1]));
  o += 4;
  d.setUint8(o++, s.players.length);
  d.setUint8(o++, s.vehicles.length);
  d.setUint8(o++, s.points.length);
  d.setUint8(o++, grenades.length);
  o = HEAD;
  for (const p of s.players) {
    d.setUint16(o, p.id);
    d.setUint16(
      o + 2,
      p.team |
        (p.prone << 13) | (p.crouch << 1) |
        (p.sprint << 2) |
        (p.ads << 3) |
        (p.moving << 4) |
        (p.ground << 5) |
        // Accesorios (silenciador, láser, mira 2×) y láser encendido.
        ((p.kit & 24)<<11) | ((p.kit & 7) << 6) |
        ((p.beam ? 1 : 0) << 9) |
        // Pasos que le faltan al arma para salir del pique (0 a 7).
        (Math.min(7, Math.round((p.rise || 0) * 30)) << 10),
    );
    d.setInt16(o + 4, q16(p.x, POS));
    d.setInt16(o + 6, q16(p.y, POS));
    d.setInt16(o + 8, q16(p.z, POS));
    d.setInt16(o + 10, q16(p.vy || 0, 100));
    d.setUint16(o + 12, angle(p.yaw));
    d.setInt16(o + 14, q16(p.pitch, 10000));
    d.setUint8(o + 16, u8(p.hp));
    d.setUint8(o + 17, u8(p.ammo));
    d.setUint8(o + 18, u8(p.reserve));
    // Hasta 6,3 s: las ametralladoras tardan más de 5 en recargar. Nunca llega como 0 si falta algo.
    d.setUint8(o + 19, p.reload > 0 ? Math.max(1, u8(p.reload, 40)) : 0);
    // Hasta 31 s (el caído se desangra en 20 s), de a 1/8 s.
    d.setUint8(o + 20, u8(p.respawn, 8));
    d.setUint8(o + 21, u8(p.protect, 40));
    // -2: muerto por una explosión fuerte (sin reanimar); a pie, como -1.
    d.setInt8(o + 22, p.hp <= 0 && p.blown ? -2 : p.vehicle);
    d.setInt8(o + 23, p.seat);
    d.setUint16(o + 24, Math.min(65535, p.kills));
    d.setUint16(o + 26, Math.min(65535, p.deaths));
    d.setUint32(o + 28, (Math.max(-1, p.seq) + 1) >>> 0);
    d.setUint8(o + 32, p.gun || 0);
    d.setUint8(o + 33, p.grenades ?? 0);
    d.setUint8(o + 34, u8(p.throwing || 0, 100));
    // Pasos que le faltan para poder volver a correr después de disparar.
    d.setUint8(o + 35, Math.min(255, Math.round((p.calm || 0) * 30)));
    // Velocidad en el piso y ventana de inercia al frenar: sin esto el cliente rehace sus pasos
    // sin el envión que trae y el freno se ve a los saltos.
    d.setInt16(o + 36, q16(p.vx || 0, 100));
    d.setInt16(o + 38, q16(p.vz || 0, 100));
    d.setUint8(o + 40, Math.min(255, Math.round((p.brake || 0) * 30)));
    o += PLAYER;
  }
  for (const v of s.vehicles) {
    d.setUint8(o, v.id);
    d.setUint8(o + 1, v.team);
    d.setInt16(o + 2, q16(v.x, POS));
    d.setInt16(o + 4, q16(v.y, POS));
    d.setInt16(o + 6, q16(v.z, POS));
    d.setUint16(o + 8, angle(v.yaw));
    d.setInt16(o + 10, q16(v.speed, 100));
    d.setInt8(o + 12, Math.round((v.steer || 0) * 100));
    d.setUint16(o + 13, Math.max(0, Math.round(v.hp)));
    d.setUint8(o + 15, v.absent ? 255 : Math.min(250, Math.ceil(v.respawn || 0)));
    d.setUint16(o + 16, v.seats[0] ?? 0);
    d.setUint16(o + 18, v.seats[1] ?? 0);
    d.setUint8(o + 20, v.kind || 0);
    d.setUint16(o + 21, angle(v.ty || 0));
    d.setInt16(o + 23, q16(v.tp || 0, 10000));
    d.setUint8(o + 25, u8(v.cool || 0, 50)); // hasta 5,1 s de recarga
    for (let k = 0; k < 4; k++) d.setUint8(o + 26 + k, u8(v.dents?.[k] || 0, 255));
    o += VEHICLE;
  }
  for (const pt of s.points) {
    d.setInt8(o, pt.owner);
    d.setInt16(o + 1, q16(pt.progress, 10000));
    d.setUint8(o + 3, pt.contested ? 1 : 0);
    o += POINT;
  }
  for (const g of grenades) {
    d.setUint16(o, g.id);
    d.setInt16(o + 2, q16(g.x, POS));
    d.setInt16(o + 4, q16(g.y, POS));
    d.setInt16(o + 6, q16(g.z, POS));
    d.setUint8(o + 8, u8(g.fuse, 40));
    o += GRENADE;
  }
  for(const p of s.players) d.setUint8(o++,p.squad??0);
  // Clase de cada jugador (0 asalto, 1 médico, 2 apoyo, 3 tirador).
  for(const p of s.players) d.setUint8(o++,(p.role??0)|(p.drag?16:0)|(p.hauled?32:0)|(p.larga&&p.hp>0?64:0));
  // Caído (bit 7) y avance de la reanimación (0 a 100); pasos de aturdimiento que le quedan.
  for (const p of s.players) d.setUint8(o++, (p.down ? 128 : 0) | Math.min(100, Math.round((p.revive || 0) * 100)));
  for (const p of s.players) d.setUint8(o++, Math.min(255, Math.round((p.stun || 0) * 30)));
  // Resto de los accesorios (compensador, empuñadura, cargador ampliado y bípode).
  for (const p of s.players) (d.setUint16(o, ((p.kit || 0) >> 5) & 65535), (o += 2));
  // Herida (0 a 2), vendas que le quedan y si está vendando a otro; segundos que le faltan.
  for (const p of s.players) {
    d.setUint8(o++, (p.wound || 0) | (Math.min(7, p.bandages ?? 0) << 2) | (p.wrapMate ? 32 : 0));
    d.setUint8(o++, p.wrap > 0 ? Math.max(1, u8(p.wrap, 40)) : 0);
  }
  // Asientos de atrás (el 4×4 lleva cuatro).
  for (const v of s.vehicles) {
    d.setUint16(o, v.seats[2] ?? 0);
    d.setUint16(o + 2, v.seats[3] ?? 0);
    o += 4;
  }
  // Freno de mano y derrape (ángulo entre el casco y el rumbo, 1/80 de radián: hasta ±90°).
  for (const v of s.vehicles) {
    d.setInt8(o++, Math.max(-127, Math.min(127, Math.round((v.slip || 0) * 80))));
    d.setUint8(o++, v.hand ? 1 : 0);
  }
  // Tiempo que le queda a la partida, en décimas de segundo.
  d.setUint16(o, Math.min(65535, Math.round((s.left ?? 0) * 10)));
  o += 2;
  // Segundos que le faltan a cada noqueado para despertar.
  for (const p of s.players) d.setUint8(o++, p.ko > 0 ? Math.max(1, u8(p.ko, 24)) : 0);
  // Cosas sueltas que ya perdió cada vehículo liviano (un bit por cosa).
  for (const v of s.vehicles) d.setUint8(o++, (v.lost || 0) & 255);
  // Postura continua (0 de pie, 1 agachado, 2 cuerpo a tierra).
  for (const p of s.players) d.setUint8(o++, Math.round((p.pose ?? (p.prone ? 2 : p.crouch ? 1 : 0)) * 120));
  // En qué postura quedó cada herido (caidos.js).
  for (const p of s.players) d.setUint8(o++, p.fall || 0);
  // Blindados: munición cargada, proyectiles de cada tipo, ametralladora de la escotilla y golpes
  // en la torreta.
  for (const v of s.vehicles)
    if (v.kind === 1) {
      d.setUint8(o, v.shell || 0);
      d.setUint8(o + 1, u8(v.shells?.[0] || 0));
      d.setUint8(o + 2, u8(v.shells?.[1] || 0));
      d.setUint16(o + 3, angle(v.gy || 0));
      d.setInt16(o + 5, q16(v.gp || 0, 10000));
      d.setUint8(o + 7, u8(v.scar || 0, 255));
      o += TANK;
    }
  // Segundos que le faltan para sacarle el cohete al lanzacohetes y guardarlo.
  for (const p of s.players) d.setUint8(o++, p.bag > 0 ? Math.max(1, u8(p.bag, 60)) : 0);
  // Cansancio (0 a 1) y si se quedó sin aire para correr (bit 7).
  for (const p of s.players) d.setUint8(o++, Math.round((p.tired || 0) * 127) | (p.spent ? 128 : 0));
  // Cómo está cada vehículo en el espacio: cabeceo, rolido y, si se está moviendo, su velocidad y su giro
  // (el que maneja los necesita para adelantarse con la misma cuenta que el servidor).
  for (const v of s.vehicles) {
    d.setInt16(o, q16(v.pitch || 0, 10000));
    d.setInt16(o + 2, q16(v.roll || 0, 10000));
    d.setUint8(o + 4, (v.awake ? 128 : 0) | Math.min(127, Math.round((v.raise || 0) * 60)));
    o += 5;
    if (!v.awake) continue;
    for (const [q, k] of [[v.vx, 200], [v.vy, 200], [v.vz, 200], [v.wx, 2000], [v.wy, 2000], [v.wz, 2000]]) d.setInt16(o, q16(q || 0, k)), (o += 2);
  }
  // Subiendo o bajando de un vehículo: cuánto falta (0 = no) y, solo entonces, por dónde va.
  for (const p of s.players) {
    d.setUint8(o++, p.trip > 0 ? Math.max(1, u8(p.trip, 50)) : 0);
    if (!(p.trip > 0)) continue;
    d.setUint8(o, u8(p.tripT, 50));
    d.setUint8(o + 1, (p.tripOut ? 1 : 0) | (p.tripSide > 0 ? 2 : 0) | ((p.tripWay || 0) << 2));
    for (let i = 0; i < 3; i++) d.setInt16(o + 2 + i * 2, q16(p.tripA[i], POS));
    o += TRIP;
  }
  if (s.port) {
    for (const pt of s.points) d.setUint16(o, Math.round((pt.supply || 0) * 10)), (o += 2);
    d.setUint16(o, Math.round(s.port[0]));
    d.setUint16(o + 2, Math.round(s.port[1]));
    d.setUint16(o + 4, Math.round((s.seaTime || 0) * 100));
    o += 6;
    for (const v of s.vehicles) d.setUint8(o++, Math.min(127, Math.ceil(v.load || 0)) | (v.busy ? 128 : 0));
  }
  // Obras empezadas (las demás no pesan nada): avance, cuánto les queda de vida, restos y pedido en curso; y quién martilla.
  if (s.obras) {
    d.setUint8(o++, works.length);
    for (const i of works) {
      const { progress, life, ruin, job } = s.obras[i];
      d.setUint8(o, i);
      d.setUint8(o + 1, progress >= 1 ? 250 : Math.min(249, Math.ceil(progress * 250)));
      d.setUint8(o + 2, Math.max(1, u8(life, 255)));
      d.setUint8(o + 3, ruin > 0 && !progress ? 1 : 0);
      d.setUint8(o + 4, job ? job.v : 255);
      d.setUint8(o + 5, job ? job.k : 0);
      d.setUint8(o + 6, job ? Math.max(1, u8(job.left, 5)) : 0);
      o += OBRA;
    }
    d.setUint8(o++, hands.length);
    for (const i of hands) d.setUint8(o++, i);
  }
  return buf;
}

// roster: Map id → nombre (llega aparte, solo cuando cambia).
export function decodeState(buf, roster) {
  const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
  const players = [],
    vehicles = [],
    points = [];
  const np = d.getUint8(16),
    nv = d.getUint8(17),
    nq = d.getUint8(18);
  let o = HEAD;
  for (let i = 0; i < np; i++, o += PLAYER) {
    const id = d.getUint16(o),
      f = d.getUint16(o + 2);
    players.push({
      id,
      name: roster?.get(id) ?? 'Soldado ' + id,
      team: f & 1,
      prone: !!(f & 8192), crouch: !!(f & 2),
      sprint: !!(f & 4),
      ads: !!(f & 8),
      moving: !!(f & 16),
      ground: !!(f & 32),
      kit: ((f >> 6) & 7) | ((f>>11)&24),
      beam: !!(f & 512),
      rise: ((f >> 10) & 7) / 30,
      x: d.getInt16(o + 4) / POS,
      y: d.getInt16(o + 6) / POS,
      z: d.getInt16(o + 8) / POS,
      vy: d.getInt16(o + 10) / 100,
      yaw: (d.getUint16(o + 12) * TAU) / 65535,
      pitch: d.getInt16(o + 14) / 10000,
      hp: d.getUint8(o + 16),
      ammo: d.getUint8(o + 17),
      reserve: d.getUint8(o + 18),
      reload: d.getUint8(o + 19) / 40,
      respawn: d.getUint8(o + 20) / 8,
      protect: d.getUint8(o + 21) / 40,
      vehicle: Math.max(-1, d.getInt8(o + 22)),
      blown: d.getInt8(o + 22) === -2,
      seat: d.getInt8(o + 23),
      kills: d.getUint16(o + 24),
      deaths: d.getUint16(o + 26),
      seq: d.getUint32(o + 28) - 1,
      gun: d.getUint8(o + 32),
      grenades: d.getUint8(o + 33),
      throwing: d.getUint8(o + 34) / 100,
      calm: d.getUint8(o + 35) / 30,
      vx: d.getInt16(o + 36) / 100,
      vz: d.getInt16(o + 38) / 100,
      brake: d.getUint8(o + 40) / 30,
    });
  }
  for (let i = 0; i < nv; i++, o += VEHICLE) {
    const a = d.getUint16(o + 16),
      b = d.getUint16(o + 18);
    vehicles.push({
      id: d.getUint8(o),
      team: d.getUint8(o + 1),
      x: d.getInt16(o + 2) / POS,
      y: d.getInt16(o + 4) / POS,
      z: d.getInt16(o + 6) / POS,
      yaw: (d.getUint16(o + 8) * TAU) / 65535,
      speed: d.getInt16(o + 10) / 100,
      steer: d.getInt8(o + 12) / 100,
      hp: d.getUint16(o + 13),
      respawn: d.getUint8(o + 15),
      absent: d.getUint8(o + 15) === 255,
      seats: [a || null, b || null],
      kind: d.getUint8(o + 20),
      ty: Math.atan2(Math.sin((d.getUint16(o + 21) * TAU) / 65535), Math.cos((d.getUint16(o + 21) * TAU) / 65535)),
      tp: d.getInt16(o + 23) / 10000,
      cool: d.getUint8(o + 25) / 50,
      dents: [0, 1, 2, 3].map((k) => d.getUint8(o + 26 + k) / 255),
    });
  }
  for (let i = 0; i < nq; i++, o += POINT)
    points.push({ owner: d.getInt8(o), progress: d.getInt16(o + 1) / 10000, contested: !!d.getUint8(o + 3) });
  const grenades = [];
  for (let i = 0, ng = d.getUint8(19); i < ng; i++, o += GRENADE)
    grenades.push({ id: d.getUint16(o), x: d.getInt16(o + 2) / POS, y: d.getInt16(o + 4) / POS, z: d.getInt16(o + 6) / POS, fuse: d.getUint8(o + 8) / 40 });
  if(d.byteLength>=o+np) for(const p of players) p.squad=d.getUint8(o++);
  if(d.byteLength>=o+np) for(const p of players){const b=d.getUint8(o++);p.role=b&15;p.drag=!!(b&16);p.hauled=!!(b&32);p.larga=!!(b&64);}
  if (d.byteLength >= o + np) for (const p of players) { const b = d.getUint8(o++); p.down = !!(b & 128); p.revive = (b & 127) / 100; }
  if (d.byteLength >= o + np) for (const p of players) p.stun = d.getUint8(o++) / 30;
  if (d.byteLength >= o + np * 2) for (const p of players) (p.kit |= d.getUint16(o) << 5), (o += 2);
  if (d.byteLength >= o + np * 2)
    for (const p of players) {
      const b = d.getUint8(o++);
      p.wound = b & 3;
      p.bandages = (b >> 2) & 7;
      p.wrapMate = !!(b & 32);
      p.wrap = d.getUint8(o++) / 40;
    }
  if (d.byteLength >= o + nv * 4)
    for (const v of vehicles) {
      const c = d.getUint16(o),
        e = d.getUint16(o + 2);
      o += 4;
      const extra = seatCount(v) - 2;
      if (extra > 0) v.seats.push(...[c || null, e || null].slice(0, extra));
    }
  if (d.byteLength >= o + nv * 2)
    for (const v of vehicles) {
      v.slip = d.getInt8(o++) / 80;
      v.hand = !!d.getUint8(o++);
    }
  const left = d.byteLength >= o + 2 ? d.getUint16(o) / 10 : 0;
  if (d.byteLength >= o + 2 + np) for (const p of players) p.ko = d.getUint8(o + 2 + players.indexOf(p)) / 24;
  if (d.byteLength >= o + 2 + np + nv) vehicles.forEach((v, i) => (v.lost = d.getUint8(o + 2 + np + i)));
  if (d.byteLength >= o + 2 + 2 * np + nv) players.forEach((p, i) => (p.pose = d.getUint8(o + 2 + np + nv + i) / 120));
  if (d.byteLength >= o + 2 + 3 * np + nv) players.forEach((p, i) => (p.fall = d.getUint8(o + 2 + 2 * np + nv + i)));
  o += 2 + 3 * np + nv;
  for (const v of vehicles)
    if (v.kind === 1 && d.byteLength >= o + TANK) {
      const a = (d.getUint16(o + 3) * TAU) / 65535;
      v.shell = d.getUint8(o);
      v.shells = [d.getUint8(o + 1), d.getUint8(o + 2)];
      v.gy = Math.atan2(Math.sin(a), Math.cos(a));
      v.gp = d.getInt16(o + 5) / 10000;
      v.scar = d.getUint8(o + 7) / 255;
      o += TANK;
    }
  if (d.byteLength >= o + np) for (const p of players) p.bag = d.getUint8(o++) / 60;
  if (d.byteLength >= o + np)
    for (const p of players) {
      const b = d.getUint8(o++);
      p.tired = (b & 127) / 127;
      p.spent = b > 127;
    }
  for (const v of vehicles) {
    if (d.byteLength < o + 5) break;
    v.pitch = d.getInt16(o) / 10000;
    v.roll = d.getInt16(o + 2) / 10000;
    const b = d.getUint8(o + 4),
      q = (i, k) => d.getInt16(o + 2 * i) / k;
    o += 5;
    v.awake = b > 127;
    v.raise = (b & 127) / 60;
    v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0;
    if (v.awake) Object.assign(v, { vx: q(0, 200), vy: q(1, 200), vz: q(2, 200), wx: q(3, 2000), wy: q(4, 2000), wz: q(5, 2000) }), (o += 12);
    v.spd = v.speed;
  }
  for (const p of players) {
    p.trip = d.byteLength > o ? d.getUint8(o++) / 50 : 0;
    if (!p.trip || d.byteLength < o + TRIP) {
      p.trip = 0;
      continue;
    }
    const f = d.getUint8(o + 1);
    p.tripT = d.getUint8(o) / 50;
    p.tripOut = !!(f & 1);
    p.tripSide = f & 2 ? 1 : -1;
    p.tripWay = f >> 2;
    p.tripA = [0, 1, 2].map((i) => d.getInt16(o + 2 + i * 2) / POS);
    o += TRIP;
  }
  // Istmo: suministros de cada sector, de cada puerto, reloj de los barcos y carga de cada vehículo.
  let port = null,
    seaTime = 0;
  if (coast && d.byteLength >= o + nq * 2 + 6 + nv) {
    for (const pt of points) (pt.supply = d.getUint16(o) / 10), (o += 2);
    port = [d.getUint16(o), d.getUint16(o + 2)];
    seaTime = d.getUint16(o + 4) / 100;
    o += 6;
    for (const v of vehicles) {
      const b = d.getUint8(o++);
      v.load = b & 127;
      v.busy = b & 128 ? 1 : 0;
    }
  }
  let obras = null;
  if (coast && d.byteLength > o) {
    obras = lots.map(inicial);
    for (let n = d.getUint8(o++); n > 0 && d.byteLength >= o + OBRA; n--, o += OBRA) {
      const ob = obras[d.getUint8(o)],
        v = d.getUint8(o + 4);
      if (!ob) continue;
      ob.progress = d.getUint8(o + 1) / 250;
      ob.life = d.getUint8(o + 2) / 255;
      ob.ruin = d.getUint8(o + 3);
      if (v !== 255) ob.job = { v, k: d.getUint8(o + 5), left: d.getUint8(o + 6) / 5 };
      const car = v !== 255 && vehicles.find((q) => q.id === v);
      if (car) car.prep = ob.job.left;
    }
    for (let n = d.byteLength > o ? d.getUint8(o++) : 0; n > 0 && d.byteLength > o; n--) {
      const p = players[d.getUint8(o++)];
      if (p) p.build = true;
    }
  }
  // Los lugares de la flota que no vinieron son los que nadie pidió.
  if (coast && vehicles.length < fleet.length) {
    const came = new Map(vehicles.map((v) => [v.id, v]));
    vehicles.length = 0;
    fleet.forEach((g, id) => vehicles.push(came.get(id) || { ...g, id, y: -60, absent: true, hp: 0, speed: 0, steer: 0, respawn: 255, seats: Array(seatCount({ ...g, id })).fill(null), ty: 0, tp: 0, pitch: 0, roll: 0, cool: 0, dents: [0, 0, 0, 0], lost: 0, load: 0 }));
  }
  return {
    t: 'state',
    obras,
    left,
    time: d.getFloat64(1),
    phase: PHASES[d.getUint8(9)],
    winner: d.getInt8(10),
    reset: d.getUint8(11) / 10,
    scores: [d.getUint16(12), d.getUint16(14)],
    players,
    vehicles,
    points,
    grenades,
    port,
    seaTime,
  };
}

// Disparo: tirador, boca, punto final y si lleva silenciador. 16 bytes en lugar de ~150.
export function encodeShot(m) {
  // Las trazadoras llevan un byte más: así el resto de los tiros no pesa nada extra.
  const buf = new ArrayBuffer(m.tracer ? 17 : 16),
    d = new DataView(buf);
  d.setUint8(0, SHOT);
  d.setUint16(1, m.id);
  [m.x, m.y, m.z, m.tx, m.ty, m.tz].forEach((v, i) => d.setInt16(3 + i * 2, q16(v, i < 3 ? POS : 25)));
  d.setUint8(15, ((m.gun||0)<<2) | (m.quiet ? 1 : 0) | (m.coax ? 2 : 0) | (m.pellet ? 128 : 0)); // bit 2: ametralladora coaxial del blindado
  return buf;
}
export function decodeShot(buf) {
  const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
  const v = (i) => d.getInt16(3 + i * 2) / (i < 3 ? POS : 25);
  const flags = d.byteLength > 15 ? d.getUint8(15) : 0,
    quiet = !!(flags & 1);
  return { t: 'event', kind: 'shot', gun:(flags>>2)&31, pellet: !!(flags & 128), weapon: flags & 2 ? 1 : 0, id: d.getUint16(1), x: v(0), y: v(1), z: v(2), tx: v(3), ty: v(4), tz: v(5), quiet, tracer: d.byteLength > 16 };
}

// Rango, grado de la partida, emblema y pintura de cada jugador (libro.js): viajan con los nombres. Los bots no
// llevan, y un servidor viejo no los manda.
export const placas = new Map();
// Lee cualquier mensaje del servidor (texto o binario). roster se actualiza solo.
export function readMessage(data, roster) {
  if (typeof data === 'string') {
    const m = JSON.parse(data);
    if (m.t === 'roster') {
      roster.clear();
      placas.clear();
      for (const [id, name, , rango, grado, emblema, pintura] of m.players) {
        roster.set(id, name);
        if (rango > 0) placas.set(id, { rango, grado: grado || 0, emblema: String(emblema || ''), pintura: String(pintura || '') });
      }
    }
    if (m.t === 'state') for (const p of m.players) roster.set(p.id, p.name);
    return m;
  }
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  if (bytes[0] === STATE) return decodeState(bytes, roster);
  if (bytes[0] === SHOT) return decodeShot(bytes);
  return null;
}
