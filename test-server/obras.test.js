// Construcción en Liberation: talleres, arsenal, pedidos, captura y destrucción.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'istmo';
const { points, bases, solids, lotes, obras, vehicles, height, roadDistance, depthAt } = await import('../src/map.js');
const { kindOf, zoneRadius, onHatch, GRENADE } = await import('../src/shared.js');
const { Match } = await import('../src/match.js');
const { SUPPLY } = await import('../src/liberation/suministros.js');
const { OBRAS, PEDIDOS, LIVIANO, PESADO, ARSENAL, enMundo, enMarco, alLote } = await import('../src/liberation/lotes.js');
const { OBRA, ETAPAS, etapa, cupo, noSePuede, plantar } = await import('../src/liberation/obras.js');
const { costoEquipo, basico, COSTO_PIEZA } = await import('../src/liberation/costos.js');
const { ZONES } = await import('../src/armory-data.js');
const { KIT } = await import('../src/shared.js');
const { encodeState, decodeState } = await import('../src/codec.js');
const { snapshot } = await import('../src/openings.js');
function game() {
  const m = new Match(),
    said = [],
    ws = () => {
      const log = [];
      said.push(log);
      return { readyState: 1, bufferedAmount: 0, send: (d) => typeof d === 'string' && log.push(JSON.parse(d)), close() {} };
    },
    c = m.join(ws(), 'Uno', 0, {}, 0),
    r = m.join(ws(), 'Dos', 0, {}, 1),
    d = m.join(ws(), 'Tres', 0, {}, 0);
  m.practice = true;
  const run = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { for (const q of [c, r, d]) (q.lastInput = m.time), (q.p.protect = 99); f?.(); m.tick(); } };
  run(0.1);
  return { m, c, r, d, run, said };
}
const lote = (point, kind) => lotes.find((l) => l.point === point && l.kind === kind);
const put = (c, l, a, b) => { const [x, z] = enMundo(l, a, b); Object.assign(c.p, { x, z, y: height(x, z), vx: 0, vz: 0, vehicle: -1, seat: -1, hp: 100 }); };
const own = (m, i, team, supply = 400) => Object.assign(m.points[i], { owner: team, progress: team ? 1 : -1, supply });
const hammer = (...cs) => () => cs.forEach((c) => (c.input.build = true));
const done = (m, l, progress = 1) => (Object.assign(m.obras[l.i], { progress, life: 1 }), plantar(l.i, m.obras[l.i]));
const side = (l) => OBRAS[l.kind].lote.w + 1;

test('los lotes están libres, nivelados, en seco y fuera del camino, en los trece sectores', () => {
  assert.equal(new Set(lotes.filter((l) => l.base === undefined).map((l) => l.point)).size, points.length);
  assert.equal(obras.length, lotes.length);
  for (const l of lotes) {
    const { w, atras, frente, playa } = OBRAS[l.kind].lote,
      name = (points[l.point]?.name ?? 'Base ' + l.base) + ' ' + OBRAS[l.kind].key;
    let lo = 1e9, hi = -1e9;
    for (let a = -w; a <= w; a += w / 8)
      for (let b = -frente - playa; b <= atras; b += 0.7) {
        const [x, z] = enMundo(l, a, b);
        assert.ok(depthAt(x, z) === 0 && roadDistance(x, z) - 2.6 > -0.1, name + ' en el agua o en el camino');
        if (b >= -frente) (lo = Math.min(lo, height(x, z))), (hi = Math.max(hi, height(x, z)));
        for (const s of solids) if (s.obra === undefined && Math.abs(s.x - x) < s.w / 2 + 0.2 && Math.abs(s.z - z) < s.d / 2 + 0.2) assert.fail(name + ' tapado por ' + s.kind);
      }
    assert.ok(hi - lo < 0.4, name + ' con desnivel ' + (hi - lo).toFixed(2));
  }
});
test('cada pieza del arma tiene su costo, en el mismo orden que la armería', () => {
  for (const z of ZONES) assert.deepEqual([COSTO_PIEZA[z.key].bits, COSTO_PIEZA[z.key].cost.length], [z.bits, z.options.length], z.key);
  for (const role of [0, 1, 2, 3]) assert.equal(costoEquipo(basico(role)), 0);
  assert.equal(costoEquipo({ role: 0, primary: 1, secondary: 4, kit: KIT.SUPP }), 8);
  assert.equal(costoEquipo({ role: 0, primary: 1, secondary: 4, kit: KIT.SUPP }, { role: 0, primary: 1, secondary: 4, kit: 0 }), 4);
});
test('construir gasta los suministros del sector, crece por etapas y suma puntos', () => {
  const { m, c, run, said } = game(),
    l = lote(2, LIVIANO), o = OBRAS[LIVIANO];
  own(m, 2, 0);
  put(c, l, side(l), 0);
  run(o.time * 0.5, hammer(c));
  const ob = m.obras[l.i];
  assert.ok(Math.abs(ob.progress - 0.5) < 0.02 && c.p.build, 'a la mitad: ' + ob.progress);
  assert.ok(Math.abs(m.points[2].supply - (400 - o.cost / 2)) < 3);
  assert.equal(etapa(ob.progress), 1);
  assert.ok(obras[l.i].partes[1].solids.every((s) => s.fallen), 'el armazón todavía no frena a nadie');
  const x = c.p.x, before = m.scores[0];
  c.input.f = 1;
  run(o.time * 0.5 + 0.5, () => { hammer(c)(); });
  assert.equal(ob.progress, 1);
  assert.ok(Math.abs(c.p.x - x) < 0.5, 'martillando no camina');
  assert.ok(m.scores[0] >= before + o.points);
  assert.ok(obras[l.i].partes.every((q) => q.solids.every((s) => !s.fallen)));
  assert.ok(said[0].some((e) => e.kind === 'merit' && e.what === 'construir' && e.value === o.points));
  assert.ok(said[1].some((e) => e.kind === 'obra' && e.what === 'lista' && e.by[0] === c.p.id));
});
test('entre dos se termina antes y el mérito se reparte', () => {
  const { m, c, d, run, said } = game(), l = lote(3, ARSENAL), o = OBRAS[ARSENAL];
  own(m, 3, 0);
  put(c, l, side(l), 0), put(d, l, -side(l), 0);
  run(o.time / (1 + OBRA.crew) + 0.3, hammer(c, d));
  assert.equal(m.obras[l.i].progress, 1);
  assert.deepEqual([0, 2].map((i) => said[i].find((e) => e.what === 'construir')?.value), [4, 4]);
});
test('no se construye en un sector ajeno, ni sin suministros, ni lejos, ni con un vehículo encima', () => {
  const { m, c, run } = game(), l = lote(2, LIVIANO), ob = m.obras[l.i];
  put(c, l, side(l), 0);
  own(m, 2, 1), run(1, hammer(c)), assert.equal(ob.progress, 0);
  own(m, 2, 0, 0), run(1, hammer(c)), assert.equal(ob.progress, 0);
  own(m, 2, 0), put(c, l, side(l) + 5, 0), run(1, hammer(c)), assert.equal(ob.progress, 0);
  put(c, l, side(l), 0);
  const v = m.vehicles[0], [x, z] = enMundo(l, 0, 0);
  Object.assign(v, { x, z, y: height(x, z) }), run(1, hammer(c)), assert.equal(ob.progress, 0);
});
test('el que captura se queda con las obras y los suministros, y los usa enseguida', () => {
  const { m, c, r, run } = game(), l = lote(2, LIVIANO);
  own(m, 2, 0, 333), done(m, l);
  Object.assign(m.points[2], { progress: -0.2 });
  Object.assign(r.p, { x: points[2].x, z: points[2].z, y: height(points[2].x, points[2].z) });
  Object.assign(c.p, { x: bases[0].x, z: bases[0].z });
  run(25, () => (r.p.hp = 100));
  assert.equal(m.points[2].owner, 1);
  assert.equal(m.points[2].supply, 333);
  put(r, l, 0, -8);
  assert.equal(m.order(c, l.i, 1), false, 'el que lo perdió ya no pide');
  assert.equal(m.order(r, l.i, 1), true);
  assert.equal(m.points[2].supply, 333 - PEDIDOS[1].cost);
});
test('el pedido cobra, tarda, sale solo del taller y no pisa a nadie', () => {
  for (const [kind, k] of [[LIVIANO, 0], [LIVIANO, 1], [LIVIANO, 2], [LIVIANO, 3], [PESADO, 4], [PESADO, 5]]) {
    const { m, c, d, run } = game(), l = lote(4, kind), q = PEDIDOS[k];
    own(m, 4, 0), done(m, l), put(c, l, side(l) - 1, -OBRAS[kind].lote.frente - 1);
    assert.equal(noSePuede(m, 0, l.i, k), null);
    assert.ok(m.order(c, l.i, k));
    assert.equal(m.points[4].supply, 400 - q.cost);
    const v = m.vehicles[m.obras[l.i].job.v];
    assert.ok(!v.absent && v.prep > 0 && v.team === 0 && alLote(l, v.x, v.z, false) === 0);
    assert.equal(m.order(c, l.i, k), false, 'de a uno');
    c.use = 0; put(c, l, 2.6, 0), m.useJeep(c), assert.equal(c.p.vehicle, -1, 'no se sube a uno a medio armar');
    put(c, l, side(l) + 3, 4);
    // Alguien parado en la salida: espera sin tocarlo.
    put(d, l, 0, -OBRAS[kind].lote.frente - 1.5);
    const stand = [d.p.x, d.p.z];
    run(q.time + 4);
    assert.ok(!(v.prep > 0) && Math.hypot(d.p.x - stand[0], d.p.z - stand[1]) < 0.1 && d.p.hp > 0, q.key + ' empujó a alguien');
    put(d, l, side(l) + 3, 0);
    run(12);
    const out = alLote(l, v.x, v.z, false);
    assert.ok(out > kindOf(v).d * 0.8 && Math.abs(v.speed) < 0.3 && v.hp === kindOf(v).hp, q.key + ' quedó a ' + out.toFixed(1) + ' hp ' + v.hp);
    if (q.key === 'tank') assert.ok(onHatch({ vehicle: v.id, seat: 2 }));
    assert.match(noSePuede(m, 0, l.i, k), /SALIDA|CUPO/);
  }
});
test('cupo por bando, y el lugar se libera cuando el vehículo se pierde o queda abandonado', () => {
  const { m, c, run } = game(), l = lote(4, PESADO);
  own(m, 4, 0), done(m, l), put(c, l, side(l) - 1, -8);
  assert.ok(m.order(c, l.i, 5));
  const id = m.obras[l.i].job.v;
  run(PEDIDOS[5].time + 14);
  Object.assign(m.vehicles[id], { x: points[4].x - 60, z: points[4].z + 60 });
  own(m, 4, 0);
  assert.equal(noSePuede(m, 0, l.i, 5), 'CUPO COMPLETO');
  assert.equal(noSePuede(m, 0, l.i, 4), null);
  m.hurtVehicle(m.vehicles[id], 9999, { id: -1, team: 1, kills: 0 });
  assert.ok(m.vehicles[id].hp === 0 && !m.vehicles[id].absent, 'quedan los restos');
  m.vehicles[id].respawn = 0.1, run(1);
  assert.equal(cupo(m.vehicles, 0, 5).used, 0);
  assert.ok(m.order(c, l.i, 4));
  const w = m.obras[l.i].job.v;
  run(PEDIDOS[4].time + 14);
  m.parked[w] = OBRA.lost - 1, put(c, l, 200, 0), run(3);
  assert.ok(m.vehicles[w].absent);
});
test('se destruye con explosivos, da puntos al rival, deja restos y se vuelve a construir', () => {
  const { m, c, r, run, said } = game(), l = lote(2, ARSENAL), o = OBRAS[ARSENAL];
  own(m, 2, 0), done(m, l), put(c, l, 30, 0);
  const boom = () => m.blast({ owner: r.p.id, team: 1, x: l.x, y: l.y + 0.2, z: l.z }), before = m.scores[1];
  boom();
  assert.ok(m.obras[l.i].life < 1 && m.obras[l.i].progress === 1);
  assert.ok(said[0].some((e) => e.kind === 'obra' && e.what === 'ataque') && !said[1].some((e) => e.what === 'ataque'));
  boom(), boom();
  assert.equal(m.obras[l.i].progress, 0);
  assert.equal(m.scores[1] - before, o.points);
  assert.ok(said[1].some((e) => e.kind === 'merit' && e.what === 'obra-destruida'));
  assert.ok(obras[l.i].partes.every((q) => q.solids.every((s) => s.fallen)) && obras[l.i].ruina.solids.some((s) => !s.fallen));
  put(c, l, side(l), 0), run(1, hammer(c));
  assert.ok(m.obras[l.i].progress > 0 && obras[l.i].ruina.solids.every((s) => s.fallen));
  run(OBRA.ruin + 1);
});
test('el que se retira puede volar lo suyo, sin puntos; y lo dañado se repara', () => {
  const { m, c, run, said } = game(), l = lote(2, LIVIANO);
  own(m, 2, 0), done(m, l);
  const score = m.scores[0], boom = () => m.blast({ owner: c.p.id, team: 0, x: l.x, y: l.y + 0.2, z: l.z });
  boom();
  const hurt = m.obras[l.i].life, had = m.points[2].supply;
  put(c, l, side(l), 0), run(OBRAS[LIVIANO].time * OBRA.repair, hammer(c));
  assert.ok(hurt < 0.8 && m.obras[l.i].life === 1);
  assert.ok(m.points[2].supply < had && said[0].some((e) => e.what === 'reparar'));
  while (m.obras[l.i].progress) boom();
  assert.ok(!said[0].some((e) => e.what === 'obra-destruida'));
  void score, GRENADE;
});
test('volar el taller con un pedido adentro también rompe el vehículo', () => {
  const { m, c, r, run } = game(), l = lote(4, PESADO);
  own(m, 4, 0), done(m, l), put(c, l, side(l) - 1, -8), m.order(c, l.i, 5);
  const v = m.vehicles[m.obras[l.i].job.v];
  run(1);
  m.dropObra(l.i, r.p, true);
  assert.equal(v.hp, 0);
  run(1);
  assert.equal(m.obras[l.i].job, null);
});
test('el arsenal cobra solo lo nuevo, valida en el servidor y vende las granadas de a una', () => {
  const { m, c, run } = game(), l = lote(2, ARSENAL), kit = KIT.SUPP | KIT.LASER;
  own(m, 2, 0, 100), put(c, l, 0, -1.2);
  assert.equal(m.arsenal(c, { kit, role: 0, primary: 0, secondary: 4 }), false, 'sin arsenal no hay nada');
  done(m, l);
  assert.ok(m.arsenal(c, { kit, role: 0, primary: 10, secondary: 4 }));
  assert.equal(m.points[2].supply, 100 - 4 - 4 - 2);
  assert.deepEqual([c.primary, c.mounted, c.p.gun], [10, kit, 10]);
  assert.ok(m.arsenal(c, { kit, role: 0, primary: 10, secondary: 4 }));
  assert.equal(m.points[2].supply, 90, 'lo que ya tenía no se vuelve a pagar');
  m.arsenal(c, { kit: 1e9, role: 77, primary: 'x', secondary: 99 });
  assert.ok(c.primary === 0 && c.role === 0, 'lo inválido se limpia');
  own(m, 2, 0, 1);
  assert.equal(m.arsenal(c, { kit: kit | KIT.EXT, role: 0, primary: 1, secondary: 4 }), false);
  assert.equal(c.nextPrimary, 0, 'sin suministros no queda pedido para después');
  own(m, 2, 0, 50), (c.p.grenades = 0);
  run(5);
  assert.equal(c.p.grenades, 0, 'las granadas no se reponen solas');
  const left = m.points[2].supply;
  assert.ok(m.arsenal(c, { nade: true }) && m.arsenal(c, { nade: true }) && !m.arsenal(c, { nade: true }));
  assert.equal(m.points[2].supply, left - 2 * OBRA.nade);
  own(m, 2, 1);
  assert.equal(m.arsenal(c, { nade: true }), false);
  put(c, l, 0, -20), own(m, 2, 0);
  assert.equal(m.arsenal(c, { kit: 0, role: 0, primary: 0, secondary: 4 }), false, 'lejos no');
});
test('el arsenal repone balas a cuenta del sector', () => {
  const { m, c, run } = game(), l = lote(2, ARSENAL);
  own(m, 2, 0, 100), done(m, l), put(c, l, 0, -1.2), (c.p.reserve = 0);
  run(6);
  assert.ok(c.p.reserve >= 90 && m.points[2].supply < 100 && m.points[2].supply > 90, c.p.reserve + ' ' + m.points[2].supply);
});
test('reaparecer con equipo caro cuesta más; si no alcanza, se sale con lo básico', () => {
  const { m, c, run } = game(),
    die = () => (m.kill(c, m.clients.get(c.p.id), 0), (c.p.respawn = 1 / 30), run(0.2));
  own(m, 8, 0, 100), m.setSpawn(c, 8), m.setKit(c, KIT.SUPP, { role: 0, primary: 1, secondary: 4 });
  die();
  assert.equal(m.points[8].supply, 100 - SUPPLY.spawn - 8);
  assert.equal(c.p.gun, 1);
  own(m, 8, 0, 12), die();
  assert.equal(m.points[8].supply, 2);
  assert.deepEqual([c.p.gun, c.mounted], [0, 0]);
  assert.ok(Math.hypot(c.p.x - points[8].x, c.p.z - points[8].z) <= zoneRadius(points[8]));
});
test('con una obra en el sector se reaparece cerca de ella', () => {
  const { m, c, run } = game(), l = lote(4, ARSENAL);
  let near = 0;
  own(m, 4, 0), done(m, l), m.setSpawn(c, 4);
  for (let i = 0; i < 8; i++) own(m, 4, 0), m.kill(c, r0(m), 0), (c.p.respawn = 1 / 30), run(0.2), (near += alLote(l, c.p.x, c.p.z) < 9);
  assert.ok(near >= 6, near + ' de 8');
});
const r0 = (m) => ({ id: -1, team: 1, kills: 0, m });
test('el estado viaja compacto y el que entra tarde ve todo', () => {
  const { m, c, run } = game(), l = lote(4, PESADO), a = lote(2, LIVIANO), z = lote(3, ARSENAL),
    empty = encodeState(m.state()).byteLength;
  own(m, 4, 0), done(m, l), done(m, a, 0.4), (m.obras[z.i].ruin = 50), put(c, l, side(l) - 1, -8), m.order(c, l.i, 5);
  m.obras[l.i].life = 0.5;
  run(2);
  c.p.build = true;
  const buf = encodeState(m.state()), s = decodeState(buf);
  assert.ok(buf.byteLength - empty < 140, 'pesa ' + (buf.byteLength - empty));
  assert.deepEqual([s.obras[l.i].progress, etapa(s.obras[a.i].progress), s.obras[z.i].ruin], [1, 1, 1]);
  assert.ok(Math.abs(s.obras[l.i].life - 0.5) < 0.01 && Math.abs(s.obras[l.i].job.left - (PEDIDOS[5].time - 2)) < 0.4);
  assert.equal(s.vehicles.length, vehicles.length);
  s.vehicles.forEach((v, i) => assert.equal(v.id, i));
  const v = s.vehicles[s.obras[l.i].job.v];
  assert.ok(v.prep > 0 && !v.absent && v.hp > 0);
  assert.ok(s.players.find((p) => p.id === c.p.id).build);
  assert.ok(!snapshot().down.some((i) => solids[i].obra !== undefined));
});
test('en una partida nueva vuelve todo a cero', () => {
  const { m, c } = game(), l = lote(4, PESADO);
  own(m, 4, 0), done(m, l), put(c, l, side(l) - 1, -8), m.order(c, l.i, 5), m.setSpawn(c, 4), (m.port = [900, 20]), (m.vehicles.find((v) => v.cargo).load = 80);
  m.reset();
  assert.ok(m.obras.every((ob, i) => ob.progress === (lotes[i].base === undefined ? 0 : 1) && !ob.job && !ob.ruin && ob.life === 1));
  assert.ok(m.points.every((pt) => pt.supply === 0 && pt.owner === -1));
  assert.deepEqual([m.port, m.scores, c.spawnAt], [[SUPPLY.start, SUPPLY.start], [0, 0], -1]);
  assert.ok(m.vehicles.every((v, i) => !v.load && !!vehicles[i].extra === !!v.absent));
  assert.ok(solids.every((s) => s.obra === undefined || lotes[s.obra].base !== undefined || s.fallen), 'no quedan choques de obras');
});
test('cada base trae su taller liviano y su arsenal: se piden 4×4, camioneta, cuatriciclo y camión, y no se rompen', () => {
  for (const team of [0, 1]) {
    const l = lotes.find((q) => q.base === team && q.kind === LIVIANO),
      a = lotes.find((q) => q.base === team && q.kind === ARSENAL);
    assert.ok(l && a && obras[l.i].partes[2].solids.length);
    for (const k of [0, 1, 2, 3]) {
      const { m, c, run } = game();
      c.p.team = team;
      m.port = [300, 300];
      put(c, l, side(l) - 1, -8);
      assert.ok(m.order(c, l.i, k), PEDIDOS[k].name);
      assert.equal(m.port[team], 300 - PEDIDOS[k].cost);
      const v = m.vehicles[m.obras[l.i].job.v];
      run(PEDIDOS[k].time + 14);
      const [, b] = enMarco(l, v.x, v.z);
      assert.ok(v.hp > 0 && !v.prep && b < -OBRAS[LIVIANO].lote.frente, PEDIDOS[k].name + ' no salió: ' + b.toFixed(1));
      m.hurtObras(l.x, l.y + 1, l.z, 9000, { id: 0, team: 1 - team });
      assert.equal(m.obras[l.i].progress, 1);
    }
    const { m, c } = game();
    c.p.team = team;
    put(c, a, 0, -4.5);
    const had = m.port[team];
    assert.ok(m.arsenal(c, { kit: KIT.SUPP, role: 0, primary: 1, secondary: 4 }));
    assert.deepEqual([c.primary, m.port[team]], [1, had], 'en la base el equipo no se cobra');
  }
});
void ETAPAS;
