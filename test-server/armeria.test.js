// Armería: lo que ofrece y los números que muestra tienen que ser los mismos que aplica la partida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KIT, WEAPONS, ROLES, SECONDARIES, cleanKit, gunKit, weaponOf, allowedGun, SNIPER, REVOLVER, LMG } from '../src/shared.js';
import { ZONES, STATS, GUN_INFO, zoneOf, chosen, withOption, blocked, closedZone, fixedPart, read, changes, rackFor, mountedNames } from '../src/armory-data.js';

const ALL = [...new Set([...ROLES.flatMap((r) => r.primaries), ...SECONDARIES])];

test('elegir una opción deja el kit limpio y no toca las otras zonas', () => {
  for (const start of [0, KIT.SUPP | KIT.GRIP | 16, KIT.COMP | KIT.BIPOD | 24 | KIT.EXT | KIT.LASER | KIT.TRACER])
    for (const z of ZONES)
      z.options.forEach((o, i) => {
        const kit = withOption(z, start, i);
        assert.equal(cleanKit(kit), kit, z.key + '/' + o.key);
        assert.equal(chosen(z, kit), i);
        for (const other of ZONES) if (other !== z) assert.equal(chosen(other, kit), chosen(other, start));
      });
  for (const z of ZONES) assert.equal(z.bits.length, z.options.length);
});
test('una opción se puede tocar solo si la partida la monta, y si no, dice por qué', () => {
  for (const g of ALL)
    for (const z of ZONES)
      z.options.forEach((o, i) => {
        const why = blocked(g, z, i),
          mounts = chosen(z, gunKit(g, withOption(z, 0, i))) === i;
        assert.equal(!why, mounts, WEAPONS[g].name + ' ' + z.key + '/' + o.key);
        if (why) assert.ok(why.length > 12 && why.length < 60, why);
      });
  assert.ok(closedZone(SNIPER, zoneOf('mira')) && closedZone(REVOLVER, zoneOf('cargador')) && closedZone(LMG, zoneOf('inferior')));
  assert.equal(closedZone(REVOLVER, zoneOf('boca')), null, 'el revólver lleva compensador');
  assert.equal(fixedPart(SNIPER, zoneOf('mira')), 'Mira 4× fija');
  assert.equal(closedZone(0, zoneOf('mira')), null);
});
test('los datos son los de la partida y las diferencias tienen el signo correcto', () => {
  const stat = (k) => STATS.find((s) => s.key === k);
  for (const g of ALL) {
    const w = weaponOf(g, gunKit(g, KIT.EXT));
    assert.equal(read(stat('cargador'), g, KIT.EXT).text, String(w.mag));
    assert.equal(read(stat('recarga'), g, KIT.EXT).v, w.reload);
    for (const s of STATS) {
      const r = read(s, g, 1023);
      assert.ok(Number.isFinite(r.v) && r.bar > 0 && r.bar <= 1, WEAPONS[g].name + ' ' + s.key);
    }
  }
  const by = (a, b) => Object.fromEntries(changes({ gun: 0, kit: a }, { gun: 0, kit: b }).map((d) => [d.stat.key, d]));
  const ext = by(0, KIT.EXT);
  assert.equal(ext.cargador.diff, '+10');
  assert.equal(ext.cargador.sense, 1);
  assert.equal(ext.recarga.sense, -1, 'recargar más lento es peor aunque el número suba');
  assert.equal(by(0, KIT.SUPP).sigilo.sense, 1);
  assert.equal(by(0, KIT.SUPP).alcance.sense, -1);
  assert.equal(by(KIT.COMP, 0).control.sense, -1);
  assert.equal(by(0, KIT.BIPOD).apoyado.sense, 1);
  assert.equal(by(0, 12).aumento.to.text, '4×');
  assert.deepEqual(by(0, 0), {});
});
test('la tira muestra solo lo que la clase puede llevar', () => {
  ROLES.forEach((r, role) => {
    const [a, b] = rackFor(role);
    for (const g of a.guns) assert.ok(allowedGun(g, g, 4, role), WEAPONS[g].name);
    for (const g of b.guns) assert.ok(allowedGun(g, a.guns[0], g, role));
    for (const g of [...a.guns, ...b.guns]) assert.equal(GUN_INFO[g].length, 3);
  });
  assert.deepEqual(mountedNames(0), []);
  assert.deepEqual(mountedNames(KIT.SUPP | KIT.EXT | 16), ['Holo compacta', 'Silenciador', 'Cargador ampliado']);
});
