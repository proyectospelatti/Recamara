// El libro de la partida: quién ganó cuánta experiencia y por qué. Lo lleva el servidor (Match) y cada jugador
// recibe lo suyo; la página nunca lo calcula. De acá sale también qué equipo puede usar cada uno.
// Tres modos: 'permanente' (vale el rango guardado), 'partida' (Liberation: grado propio de esta partida, que
// arranca de cero para todos) y 'libre' (práctica: todo a mano).
import { DT, garageKind, zoneRadius } from './shared.js';
import { coast, mapId, points } from './map.js';
import { PREMIOS, VEHICULO, CONTRA_BOTS, FRENOS, topePartida, porRepetida, rangoDe, limpiaExp, permitir, cosmetico } from './rangos.js';

const CADA = 8, // pasos entre un aviso y el siguiente (unas 4 veces por segundo)
  FICHA = 10, // segundos entre una ficha de estadísticas y la siguiente
  QUIETO = 30; // segundos sin tocar nada para dejar de contar el tiempo
const { min, max, hypot, floor } = Math;
const clave = (id) => (typeof id === 'string' && /^[a-z0-9]{8,24}$/.test(id) ? id : '');
const sello = () => floor(Math.random() * 2 ** 40).toString(36) + Date.now().toString(36).slice(-5);
// Totales de la partida: bajas, tiros a la cabeza, muertes, asistencias, tiros, aciertos, vida curada, levantados,
// capturas, defensas, vehículos, entregas, construcciones, segundos jugados, terminada, ganada y armas.
const ficha = () => ({ b: 0, c: 0, m: 0, a: 0, t: 0, i: 0, h: 0, l: 0, z: 0, d: 0, v: 0, k: 0, o: 0, s: 0, p: 0, g: 0, w: {} });
const hoja = () => ({ e: 0, cuentas: {}, ficha: ficha(), minuto: [], veces: new Map(), nuevo: [], dicho: -1, fichaAt: 0, fin: null });

export class Libro {
  constructor(match) {
    this.m = match;
    this.guardados = new Map(); // Liberation y salas: lo de quien se cortó, por su identificador de equipo
    this.id = sello();
    this.todos = false; // las pruebas pueden medir también a los bots
    this.anulado = false;
  }
  get modo() {
    return this.m.practice && !this.m.bloqueos ? 'libre' : coast ? 'partida' : 'permanente';
  }
  // Partida nueva: cuenta de cero. Lo ganado ya se sumó al permanente de cada uno; el grado de Liberation se borra.
  nueva() {
    this.id = sello();
    this.guardados.clear();
    this.anulado = false;
    for (const c of this.m.clients.values()) {
      if (c.libro) c.exp0 = limpiaExp(c.exp0 + c.libro.e);
      this.abre(c);
      this.permiso(c);
    }
  }
  // El panel de desarrollo está tocando la partida: ya no suma.
  anular() {
    this.anulado = true;
  }
  abre(c) {
    c.libro = hoja();
    c.libro.desde = this.m.time;
    c.libro.fichaAt = this.m.time + FICHA;
    c.libro.placa = this.rango(c) + '/' + this.grado(c);
  }
  // Entra alguien. o.exp: la experiencia permanente que dice tener (no hay cuenta que la confirme: solo sirve para
  // habilitar equipo y mostrar el rango). Sin ese dato (bots y pruebas) no se bloquea nada.
  entra(c, o) {
    c.eq = clave(o?.eq);
    c.controla = o?.exp !== undefined && !c.isBot;
    c.exp0 = limpiaExp(o?.exp);
    this.luce(c, o);
    // Un mismo equipo conectado dos veces: el segundo entra como uno nuevo.
    if (c.eq && [...this.m.clients.values()].some((q) => q !== c && q.eq === c.eq)) c.eq = '';
    const was = c.eq && this.guardados.get(c.eq);
    if (was) {
      this.guardados.delete(c.eq);
      c.libro = was.libro;
      c.libro.dicho = -1;
      c.exp0 = max(0, c.exp0 - was.libro.e); // la página ya sumó lo de esta misma partida
      if (this.modo === 'partida') Object.assign(c, was.equipo), (c.vuelve = true);
      c.p.kills = was.kills;
      c.p.deaths = was.deaths;
    } else this.abre(c);
    this.permiso(c);
  }
  // Emblema y pintura elegidos, si existen. El rango que piden lo cuida la página: son solo adorno.
  luce(c, o) {
    if (!o) return;
    if (o.emblema !== undefined) c.p.emblema = cosmetico(o.emblema)?.tipo === 'emblema' ? o.emblema : '';
    if (o.pintura !== undefined) c.p.pintura = cosmetico(o.pintura)?.tipo === 'pintura' ? o.pintura : '';
  }
  // Cambió algo desde el menú de pausa: se lo muestra a los demás. La experiencia solo puede haber crecido
  // (por ejemplo, llegó lo guardado en la nube).
  pinta(c, o) {
    if (!c.controla || this.m.time - (c.pintaAt ?? -9) < 1) return;
    c.pintaAt = this.m.time;
    this.luce(c, o);
    if (o.exp !== undefined) c.exp0 = max(c.exp0, limpiaExp(o.exp) - c.libro.e);
    this.m.roster();
  }
  sale(c) {
    if (!c.eq || !c.libro || c.isBot || this.m.phase === 'ended') return;
    this.guardados.set(c.eq, { libro: c.libro, kills: c.p.kills, deaths: c.p.deaths, equipo: { nextKit: c.nextKit, nextRole: c.nextRole, nextPrimary: c.nextPrimary, nextSecondary: c.nextSecondary } });
    if (this.guardados.size > 200) this.guardados.delete(this.guardados.keys().next().value);
  }
  expDe(c) {
    return this.modo === 'partida' || (coast && this.modo === 'libre') ? c.libro.e : c.exp0 + c.libro.e;
  }
  rango(c) {
    return rangoDe(c.exp0 + c.libro.e);
  }
  grado(c) {
    return rangoDe(c.libro.e, 'partida');
  }
  // Saca del equipo pedido lo que el rango no habilita.
  permiso(c) {
    if (!c.controla || !c.libro) return;
    const modo = this.modo;
    if (modo === 'libre') return;
    const r = permitir(c.nextKit, { role: c.nextRole, primary: c.nextPrimary, secondary: c.nextSecondary }, modo === 'partida' ? this.grado(c) : this.rango(c), modo);
    if (!r.cambios.length) return;
    c.nextKit = r.kit;
    c.nextPrimary = r.loadout.primary;
    c.nextSecondary = r.loadout.secondary;
  }
  // Lo que se le dice al entrar: qué partida es, con qué reglas y cuánto lleva en ella.
  saludo(c) {
    const o = { id: this.id, modo: this.modo, lib: coast, e: c.libro.e, mapa: mapId };
    if (c.vuelve) (o.kit = c.nextKit), (o.role = c.nextRole), (o.primary = c.nextPrimary), (o.secondary = c.nextSecondary);
    c.vuelve = false;
    return o;
  }
  // Lo que ve el resto al lado del nombre: rango, grado de la partida, emblema y pintura. Los bots no llevan.
  placa(c) {
    return c.controla ? [this.rango(c), coast ? this.grado(c) : 0, c.p.emblema || '', c.p.pintura || ''] : [0, 0, '', ''];
  }

  // ---------- Anotar ----------
  hayRival(c) {
    for (const q of this.m.clients.values()) if (q.p.team !== c.p.team) return true;
    return false;
  }
  // Suma n veces un premio. o: { exp: otro valor, k: multiplicador, texto }. Devuelve lo que entró.
  suma(quien, que, n = 1, o = {}) {
    const c = typeof quien === 'object' ? quien : this.m.clients.get(quien),
      p = PREMIOS[que];
    if (!c || !p || !c.libro || (c.isBot && !this.todos) || this.anulado || (this.m.phase !== 'playing' && !o.cierre)) return 0;
    if (!o.cierre && !this.hayRival(c)) return 0;
    const L = c.libro,
      t = this.m.time,
      juega = (t - L.desde) / 60,
      cta = (L.cuentas[que] ??= [0, 0]);
    let exp = floor((o.exp ?? p.exp) * n * (o.k ?? 1));
    if (p.tope) exp = min(exp, max(0, p.tope * max(1, juega / 15) - cta[1]));
    if (!o.cierre) {
      while (L.minuto.length && L.minuto[0][0] < t - 60) L.minuto.shift();
      exp = min(exp, FRENOS.minuto - L.minuto.reduce((a, q) => a + q[1], 0));
    }
    exp = floor(max(0, min(exp, topePartida(max(1, juega)) - L.e)));
    cta[0] += o.cuenta ?? n;
    cta[1] += exp;
    L.e += exp;
    if (exp && !o.cierre) L.minuto.push([t, exp]);
    if (exp || o.texto) L.nuevo.push(o.texto ? [que, o.cuenta ?? n, exp, o.texto] : [que, o.cuenta ?? n, exp]);
    return exp;
  }
  // La misma víctima (o el mismo compañero) una y otra vez rinde cada vez menos.
  // peso: cuánto cuenta cada repetición.
  repite(c, que, id, peso = 1) {
    const k = que + id,
      t = this.m.time,
      list = (c.libro.veces.get(k) || []).filter((q) => q > t - FRENOS.ventana);
    c.libro.veces.set(k, [...list, t]);
    return porRepetida(list.length * peso);
  }
  contra(c) {
    return c.isBot ? CONTRA_BOTS[min(2, max(0, this.m.bots?.level ?? 1))] ?? 0.65 : 1;
  }
  persona(id) {
    const c = this.m.clients.get(id);
    return c?.libro && (!c.isBot || this.todos) ? c : null;
  }
  // Daño a un soldado o a un vehículo, para las asistencias.
  golpe(quien, a, damage) {
    if (!(damage > 0) || !this.persona(a?.id)) return;
    const h = (quien.golpes ??= new Map());
    h.set(a.id, [(h.get(a.id)?.[0] || 0) + damage, this.m.time]);
  }
  ayudaron(quien, menos, minimo) {
    const out = [];
    for (const [id, [d, t]] of quien.golpes || []) if (id !== menos && d >= minimo && t > this.m.time - 25) out.push(id);
    quien.golpes?.clear();
    return out;
  }
  tiro(c, arma) {
    if (!c.libro || this.m.phase !== 'playing') return;
    c.libro.ficha.t++;
    (c.libro.ficha.w[arma] ??= [0, 0, 0, 0])[1]++;
  }
  acierto(c, arma) {
    if (!c.libro || arma === 5) return;
    c.libro.ficha.i++;
    (c.libro.ficha.w[arma] ??= [0, 0, 0, 0])[2]++;
  }
  enZona(p, team) {
    return points.some((at, i) => this.m.points[i].owner === team && hypot(at.x - p.x, at.z - p.z) <= zoneRadius(at) + 6);
  }
  // Escucha los avisos que la partida ya manda a todos: ahí está casi todo lo que vale.
  oye(kind, i) {
    const m = this.m,
      f = this[OIDOS[kind]];
    if (f && m.clients.size) f.call(this, i, m);
  }
  alCaer({ killer, victim, weapon, head }, m) {
    const v = m.clients.get(victim),
      c = this.persona(killer);
    if (v?.libro) v.libro.ficha.m++;
    if (!v) return;
    const k = this.contra(v);
    for (const id of this.ayudaron(v, killer, 25)) {
      const q = this.persona(id);
      if (q && q.p.team !== v.p.team && this.suma(q, 'asist', 1, { k })) q.libro.ficha.a++;
    }
    if (!c || c === v || c.p.team === v.p.team) return;
    const r = k * this.repite(c, 'b', victim),
      F = c.libro.ficha;
    F.b++;
    if (weapon === 0) (F.w[c.p.gun] ??= [0, 0, 0, 0])[0]++, head && F.w[c.p.gun][3]++;
    this.suma(c, 'baja', 1, { k: r });
    if (head) F.c++, this.suma(c, 'cabeza', 1, { k: r });
    if (this.enZona(v.p, c.p.team) || this.enZona(c.p, c.p.team)) F.d++, this.suma(c, 'defender', 1, { k: r });
    // El que maneja también pelea: cobra las bajas que hace su artillero.
    const ride = m.vehicles[c.p.vehicle],
      chofer = ride && c.p.seat !== 0 ? this.persona(ride.seats[0]) : null;
    if (chofer && chofer !== c) this.suma(chofer, 'tripulacion', 1, { k: r });
  }
  alRematar({ killer, victim }, m) {
    const v = m.clients.get(victim),
      c = this.persona(killer);
    if (c && v && c !== v && c.p.team !== v.p.team) this.suma(c, 'remate', 1, { k: this.contra(v) });
  }
  alNoquear({ id, by }, m) {
    const v = m.clients.get(id),
      c = this.persona(by);
    if (c && v && c !== v && c.p.team !== v.p.team) this.suma(c, 'noqueo', 1, { k: this.contra(v) * this.repite(c, 'n', id) });
  }
  alDestruir({ vehicle, id }, m) {
    const v = m.vehicles[vehicle],
      c = this.persona(id);
    if (!v) return;
    const lista = this.ayudaron(v, id, 60);
    // Chocar el propio, o romper uno vacío del otro bando estacionado en su base, no vale.
    if (c && v.team !== c.p.team) {
      const [exp, texto] = VEHICULO[garageKind(v)] || VEHICULO.jeep;
      c.libro.ficha.v++;
      this.suma(c, 'vehiculo', 1, { exp, texto, k: this.repite(c, 'v', vehicle, 3) });
    }
    for (const q of lista) if (this.persona(q)?.p.team !== v.team) this.suma(q, 'averia');
  }
  alLevantar({ id, to }) {
    const c = this.persona(id);
    if (!c || id === to) return;
    c.libro.ficha.l++;
    this.suma(c, 'levantar', 1, { k: this.repite(c, 'l', to, 2) });
  }
  alVendar({ id, to }) {
    const c = this.persona(id);
    if (c && id !== to) this.suma(c, 'vendar', 1, { k: this.repite(c, 'w', to) });
  }
  alTomar({ point, team }, m) {
    for (const c of m.clients.values())
      if (this.persona(c.p.id) && c.p.team === team && c.p.hp > 0 && hypot(points[point].x - c.p.x, points[point].z - c.p.z) <= zoneRadius(points[point])) {
        c.libro.ficha.z++;
        this.suma(c, 'capturar', 1, { k: this.repite(c, 'z', point, 2) });
      }
  }
  alRobar({ id }) {
    this.suma(id, 'tomar');
  }
  alEntregar({ id }) {
    const c = this.persona(id);
    if (c) c.libro.ficha.k++, this.suma(c, 'entrega');
  }
  alConstruir({ id, exp }) {
    const c = this.persona(id);
    if (c) c.libro.ficha.o++, this.suma(c, 'construir', 1, { exp: Number.isFinite(exp) ? min(400, max(0, exp)) : undefined });
  }
  // Obras de Liberation: cobra cada uno de los que la levantaron.
  alObrar({ what, by }) {
    if (what === 'lista' && Array.isArray(by)) for (const id of by) this.alConstruir({ id });
  }
  // Curar y repartir munición llegan de a poco, sin aviso general.
  curo(medico, to, vida) {
    const c = this.persona(medico.p?.id);
    if (!c || c === to) return;
    c.libro.ficha.h += Math.round(vida);
    this.suma(c, 'curar', vida / 10, { cuenta: 1 });
  }
  repartio(apoyo, to) {
    const c = this.persona(apoyo.p?.id);
    if (c && c !== to) this.suma(c, 'municion');
  }
  // Se terminó: lo jugado de verdad, la victoria y el podio, y a cada uno su resumen.
  alTerminar({ team }, m) {
    const orden = [...m.clients.values()].sort((a, b) => b.p.kills - a.p.kills || a.p.deaths - b.p.deaths);
    for (const c of m.clients.values()) {
      if (!this.persona(c.p.id)) continue;
      const L = c.libro,
        F = L.ficha,
        min_ = F.s / 60,
        gano = c.p.team === team,
        puesto = orden.indexOf(c) + 1,
        // Hay que haber jugado: quedarse mirando no cobra el cierre.
        jugo = min_ >= 2 && L.e >= 100;
      F.p = min_ >= 2 ? 1 : 0;
      F.g = F.p && gano ? 1 : 0;
      if (jugo) {
        this.suma(c, 'terminar', min_, { cierre: true, cuenta: 1 });
        if (gano) this.suma(c, 'ganar', min_, { cierre: true, cuenta: 1 });
        if (puesto <= 3 && orden.length >= 6) this.suma(c, 'podio', 1, { cierre: true, exp: [200, 140, 80][puesto - 1] });
      }
      L.fin = { gano, puesto, de: orden.length, cuentas: L.cuentas, bajas: c.p.kills, muertes: c.p.deaths };
      this.avisa(c, true);
    }
  }

  // ---------- Mandar ----------
  paso() {
    const m = this.m;
    for (const c of m.clients.values()) {
      if (!c.libro || c.isBot) continue;
      if (m.phase === 'playing' && this.activo(c)) c.libro.ficha.s += DT;
      if ((m.tickCount + c.p.id) % CADA === 0) this.avisa(c);
    }
  }
  // Está jugando: movió algo hace poco (mandar la misma entrada sin tocar nada no cuenta).
  activo(c) {
    const q = c.input,
      t = this.m.time;
    if (!q) return false;
    const h = q.f * 3 + q.s * 7 + q.yaw * 11 + q.pitch * 13 + (q.fire ? 1 : 0);
    if (h !== c.gesto) (c.gesto = h), (c.gestoAt = t);
    return t - (c.gestoAt ?? -99) < QUIETO;
  }
  avisa(c, ya = false) {
    const L = c.libro,
      t = this.m.time,
      toca = ya || (t >= L.fichaAt && this.m.phase === 'playing');
    if (!L.nuevo.length && L.dicho === L.e && !toca) return;
    // e: total de la partida (el que vale); n: lo recién ganado, para los carteles; s: la ficha.
    const msg = { t: 'exp', id: this.id, e: L.e };
    if (L.nuevo.length) msg.n = L.nuevo.splice(0, 12);
    if (toca) (L.fichaAt = t + FICHA), (msg.s = { ...L.ficha, s: Math.round(L.ficha.s) });
    if (L.fin) (msg.fin = L.fin), (L.fin = null);
    L.dicho = L.e;
    this.di(c, msg);
    // Subió de rango o de grado: el resto lo ve al lado de su nombre.
    const at = this.rango(c) + '/' + this.grado(c);
    if (L.placa !== at) (L.placa = at), this.m.roster();
  }
  di(c, msg) {
    const ws = c.ws;
    if (ws.hear) return;
    if (ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(JSON.stringify(msg));
  }
}
const OIDOS = { kill: 'alCaer', finish: 'alRematar', ko: 'alNoquear', destroy: 'alDestruir', revive: 'alLevantar', wrapped: 'alVendar', capture: 'alTomar', taken: 'alRobar', delivery: 'alEntregar', built: 'alConstruir', obra: 'alObrar', win: 'alTerminar' };
