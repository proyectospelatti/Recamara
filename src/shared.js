// La cámara y la simulación emplean coordenadas de Three.js, en metros y segundos.
import { vehicles as fleet, height, coast, depthAt, bounds, bases, solids, roofOf, roofTopAt, chimneyOf, chimneyCapOf } from './map.js';
import { tripAt } from './subida.js';
import { rockTop, segmentHit } from './collision.js';
import { popped, resting } from './torreta.js';

export const DT = 1 / 30;
// Caída: hasta safe metros no pasa nada (un muro, un escalón alto, la planta baja de una casa); de ahí
// en más cada metro lastima, y desde unos 11 m mata. impact: metros de caída según la velocidad al pisar.
export const FALL = { safe: 3.4, per: 13, heavy: 30 };
export const fallHeight = (speed) => (speed * speed) / 23;
export const fallDamage = (speed) => max(0, Math.round((fallHeight(speed) - FALL.safe) * FALL.per));
// Lo que tarda el fusil en salir de la posición de pique y quedar listo para disparar.
export const RISE = 7 * DT;
// Después de un disparo el soldado se queda en posición de tiro este tiempo antes de poder
// volver a correr. Se cuenta desde que el tiro sale, así un toque de gatillo corriendo no
// baja el arma, dispara y la vuelve a cruzar en el acto.
export const HOLD = 24 * DT;
// Inercia al dejar de correr: el cuerpo sigue un instante con su impulso, como alguien que lleva
// equipo encima. decel: m/s² con que frena (de 7,4 m/s a cero en ~0,4 s, ~1,4 m de envión);
// prone: tirarse cuerpo a tierra corta el envión más rápido. time: tope de la ventana.
// Fuera de esa ventana caminar, trotar y cambiar de dirección siguen siendo instantáneos.
export const BRAKE = { time: 0.6, decel: 19, prone: 32 };
// Duración de cada partida, en segundos: gana quien tenga más puntos cuando se acaba el tiempo.
export const MATCH_TIME = coast ? 60 * 60 : 15 * 60;
export const CAPTURE_RADIUS = 16;
// Radio de una zona: en el istmo cada sector tiene el suyo.
export const zoneRadius = (pt) => pt.r ?? CAPTURE_RADIUS;
// Agua: a pie se vadea hasta el pecho; los vehículos, hasta el eje. Más hondo no se puede entrar.
export const WADE = 1.25,
  FORD = 0.7;
export const BASE_RADIUS = 20;
export const USE_RADIUS = 4.6;
export const JEEP_HP = 450;
export const WEAPONS = [{ name: 'AR-4', mag: 30, reserve: 120, rpm: 600, reload: 2.4, damage: 34, speed:850 },
 {name:'FAL-7',mag:20,reserve:100,rpm:480,reload:2.7,damage:48,speed:805},
 {name:'C-9',mag:32,reserve:128,rpm:780,reload:2.1,damage:26,speed:415},
 {name:'P-9',mag:17,reserve:68,rpm:375,reload:1.6,damage:29,speed:365},
 {name:'P-45',mag:10,reserve:50,rpm:305,reload:1.85,damage:41,speed:285},
 {name:'CUCHILLO',mag:1,reserve:0,rpm:88,reload:1,damage:80,speed:Infinity},
 // Lanzacohetes antitanque: un cohete en el tubo y uno de repuesto por vida.
 {name:'LC-90',mag:1,reserve:1,rpm:20,reload:3.4,damage:0,speed:115,rocket:true},
 // Ametralladora liviana del apoyo: caja de 100, pesada de pie y precisa apoyada (agachado o
 // cuerpo a tierra). hip y ads multiplican la dispersión; brace, la de apoyada.
 {name:'AL-100',mag:100,reserve:200,rpm:680,reload:5.2,damage:28,speed:830,hip:1.3,ads:2.6,brace:0.45,move:1.4},
 // Rifle de cerrojo del tirador: mira 4× fija, casi sin dispersión al apuntar y muy imprecisa
 // desde la cadera. A la cabeza mata de un tiro; al cuerpo deja al rival con muy poca vida.
 // falloff: daño que pierde lejos (el resto pierde 0,32).
 {name:'TP-8',mag:5,reserve:25,rpm:48,reload:3.6,damage:92,speed:900,hip:3.4,ads:0.18,move:2,falloff:0.08},
 // 9: reservado (en los disparos es la ametralladora pesada de la camioneta).
 {name:'—',mag:1,reserve:0,rpm:60,reload:1,damage:0,speed:850},
 // like: arma cuya familia comparte (forma de empuñarla, de recargar y de sonar).
 // KR-47: pega más que el AR-4 y se abre más en ráfaga.
 {name:'KR-47',mag:30,reserve:120,rpm:560,reload:2.6,damage:41,speed:715,hip:1.15,ads:1.35,move:1.15,like:1},
 // SG-12: escopeta semiautomática con cargador. Nueve postas que a más de 30 m ya casi no hacen
 // nada. pellets: postas; from y span: dónde empieza a perder daño y en cuántos metros.
 {name:'SG-12',mag:8,reserve:40,rpm:190,reload:2.8,damage:15,speed:400,pellets:9,cone:0.034,hip:1,ads:1,move:1,falloff:0.85,from:11,span:26,like:1},
 // SB-5: subfusil muy estable, el más preciso de los cortos.
 {name:'SB-5',mag:30,reserve:120,rpm:720,reload:2.2,damage:25,speed:400,hip:0.8,ads:0.8,move:0.75,falloff:0.42,like:2},
 // RS-14: fusil de precisión semiautomático. Dos tiros al cuerpo, sin accionar cerrojo.
 {name:'RS-14',mag:20,reserve:80,rpm:250,reload:2.9,damage:57,speed:855,hip:2.2,ads:0.42,move:1.6,falloff:0.14,like:1},
 // RP-60: ametralladora ligera de tambor. Menos tiros que la AL-100, pero se recarga en la mitad.
 {name:'RP-60',mag:60,reserve:180,rpm:620,reload:3.3,damage:33,speed:745,hip:1.25,ads:1.9,brace:0.5,move:1.3,like:1},
 {name:'P-17',mag:17,reserve:68,rpm:420,reload:1.55,damage:27,speed:360,like:3},
 // R-357: revólver. Seis tiros que pesan; se vacía y se carga entero.
 {name:'R-357',mag:6,reserve:36,rpm:165,reload:2.5,damage:68,speed:440,hip:1.3,ads:0.85,falloff:0.4,like:4},
 // PM-9: pistola ametralladora, para salir de un apuro.
 {name:'PM-9',mag:20,reserve:80,rpm:900,reload:1.75,damage:20,speed:350,hip:1.45,ads:2.2,falloff:0.5,like:3}];
export const KR47 = 10, SHOTGUN = 11, SB5 = 12, RS14 = 13, RP60 = 14, P17 = 15, REVOLVER = 16, PM9 = 17;
// Arma de la que copia agarre, recarga y sonido (ella misma si es de las primeras).
export const familyOf = (g) => WEAPONS[g]?.like ?? g;
export const PRIMARIES = [0, 1, 2, 3, 7, 8, 10, 11, 12, 13, 14];
export const SECONDARIES = [4, 15, 16, 17];
export const KNIFE = 5;
// Corriendo a fondo, en m/s (22 km/h: un soldado con todo el equipo encima).
export const RUN = 6.2;
// Cansancio (p.tired): 0 descansado, 1 sin aire. run: segundos que se aguanta a fondo; hop: lo que gasta un
// salto; rest y walk: segundos para reponerse del todo quieto y caminando; back: cuánto hay que recuperar para
// volver a correr después de agotarse. Las armas pesadas cansan más.
export const WIND = { run: 12, hop: 0.07, rest: 8, walk: 15, back: 0.25 };
const LOAD = { 6: 1.5, 7: 1.35, 8: 1.15 };
function breathe(p, dt) {
  const was = p.tired || 0;
  p.tired = clamp(was + (p.sprint ? (dt * (LOAD[p.gun] || 1)) / WIND.run : -dt / (p.moving && p.vehicle < 0 ? WIND.walk : WIND.rest)), 0, 1);
  if (p.tired >= 1) p.spent = true;
  else if (p.tired <= 1 - WIND.back) p.spent = false;
}
export const LAUNCHER = 6;
export const LMG = 7;
export const SNIPER = 8;
// Armas cortas (pistolas): se montan más atrás y solo aceptan silenciador.
export const isShort = (g) => g === 3 || g === 4 || g === 15 || g === 16 || g === 17;
// Clases. primaries: fusiles que puede elegir; launcher: lleva el LC-90; grenades: granadas por vida.
// glyph: marca corta que se ve en las etiquetas, el mapa y la tabla.
export const ROLES = [
  { key: 'asalto', name: 'ASALTO', glyph: '▲', primaries: [0, 1, 10, 11], launcher: false, grenades: 2 },
  { key: 'medico', name: 'MÉDICO', glyph: '✚', primaries: [2, 12, 3, 11], launcher: false, grenades: 1 },
  { key: 'apoyo', name: 'APOYO', glyph: '■', primaries: [LMG, 14], launcher: true, grenades: 2 },
  { key: 'tirador', name: 'TIRADOR', glyph: '◎', primaries: [SNIPER, 13], launcher: false, grenades: 1 },
];
export const cleanRole = (r) => (Number.isInteger(r) && ROLES[r] ? r : 0);
// Médico: cura a los aliados cercanos que no reciben daño hace un rato y reanima a los caídos.
// Reanimar: el médico mantiene apretado REANIMAR agachado al lado (revive s). El caído se
// queda tendido sin moverse y se desangra en bleed s; puede rendirse y reaparecer, pero no
// antes de minRespawn s desde que cayó. Se levanta aturdido (stun s) y sin protección.
// Arrastrar a un compañero caído: quien lo agarra camina despacio y no dispara; el cuerpo lo
// sigue a length metros y se desangra a mitad de ritmo mientras tanto.
export const DRAG = { reach: 1.9, speed: 1.95, length: 1.2, lose: 2.7, bleed: 0.5 };
export const MEDIC = { radius: 6, heal: 7, calm: 1.5, reach: 2.6, revive: 2.5, reviveHp: 35, selfRest: 4, bleed: 20, minRespawn: 6, stun: 2.5 };
// Heridas y vendas. Cada golpe suma: desde light sangra (se pierde vida hasta floor y a los clot
// segundos se corta sola) y desde heavy es una hemorragia, que mata si nadie la venda. Empieza wait
// segundos después del último golpe, así no acorta los tiroteos. Mientras sangra no se recupera vida. rate: vida por segundo; self y mate: segundos que lleva vendarse o
// vendar a un compañero (el médico tarda medic veces eso); heal: vida que devuelve.
export const WOUND = { light: 14, heavy: 46, rate: [0, 0.8, 2.4], floor: 12, clot: 20, wait: 1, self: 3, mate: 2.4, medic: 0.62, heal: 12, reach: 2.1, lose: 2.7, walk: 0.3, kits: [3, 6, 3, 3] };
// Tiro en la cabeza: mata, salvo una de cada cinco veces (chance) que el casco lo salva y queda
// noqueado en el piso entre min y max segundos; ahí lo pueden rematar. Despierta tirado, con poca
// vida y mareado. life: vida que le queda; again: segundos sin repetir.
// body: chance de que un golpe mortal que no fue a la cabeza lo voltee sin dejarlo caído: queda en el piso
// unos segundos (short) y se levanta solo, con algo más de vida (left) y sangrando.
export const KO = { min: 7, max: 10, chance: 0.2, life: [8, 20], stun: 2.6, again: 12, body: 0.38, short: [3, 5.5], left: [14, 30] };
// Onda de una explosión en el que está cerca: hasta reach veces el radio del daño lo aturde, entre time[0] y
// time[1] segundos según lo cerca. Aturdido camina lento, no corre y la puntería se le abre hasta spread veces.
export const SHOCK = { reach: 2.1, time: [0.7, 4.6], cover: 0.45, spread: 3.2 };
export const dizzy = (p) => (p.stun > 0 ? min(1, p.stun / 2) : 0);
// Rematar a un herido en el piso. life: daño que aguanta al cuerpo (en la cabeza o con el cuchillo,
// uno solo); grace: segundos desde que cae en los que las balas siguen de largo; score: puntos.
export const FINISH = { life: 60, grace: 0.9, score: 1 };
export const wrapTime = (role, mate) => (mate ? WOUND.mate : WOUND.self) * (role === 1 ? WOUND.medic : 1);
// Apoyo: los aliados cerca (y él mismo) recuperan munición, granadas y cohetes con el tiempo.
export const SUPPORT = { radius: 8, every: 3.5, grenadeEvery: 3, rocketEvery: 3 };
// Tirador: el rival que recibe un tiro suyo queda marcado en el mapa del equipo.
export const SPOT = 8;
// Cohete del LC-90 (carga hueca). speed y gravity: vuelo lento con poca caída, hay que
// adelantar al blanco. pen: mm que perfora a cualquier distancia (no pierde con el vuelo);
// ricochet: ángulos contra la placa entre los que la espoleta puede no funcionar y el cohete
// se desvía. direct: daño al perforar (por la zona de la placa); soft: contra 4×4 y
// cuatriciclo. arm: metros que vuela antes de armarse (más cerca no explota). La explosión es
// más chica que la del cañón: la carga hueca va hacia adelante, no para los costados.
export const ROCKET = {
  speed: 115, gravity: 4, pen: 165, ricochet: [72, 85], direct: 520, soft: 520, blocked: 0.1,
  arm: 12, range: 320, radius: 4, damage: 95, carRadius: 3, carDamage: 120,
  spread: 0.026, adsSpread: 0.0035, dud: 45,
  // La mitad de chance que el cañón de detonar la munición: un soldado con suerte no debería
  // volar un tanque entero de un solo cohete muy seguido.
  ammo: 0.5,
  // El tubo siempre va descargado: al sacarlo (draw) hay que meterle el cohete, y para guardarlo, sacárselo (stow).
  draw: 0.9, stow: 1.8,
};
export const cleanPrimary = (g, role = 0) => {
  const list = ROLES[cleanRole(role)].primaries;
  return list.includes(g) ? g : list[0];
};
export const cleanSecondary = (g) => (SECONDARIES.includes(g) ? g : 4);
export const cleanLoadout = (l) => {
  const role = cleanRole(l?.role);
  return { role, primary: cleanPrimary(l?.primary, role), secondary: cleanSecondary(l?.secondary) };
};
export const loadoutOf = (primary = 0, secondary = 4, role = 0) => {
  const r = cleanRole(role);
  return [cleanPrimary(primary, r), cleanSecondary(secondary), KNIFE, ...(ROLES[r].launcher ? [LAUNCHER] : [])];
};
export const allowedGun = (gun, primary = 0, secondary = 4, role = 0) => loadoutOf(primary, secondary, role).includes(gun);
export const velocity=(gun,quiet)=>WEAPONS[gun||0].speed*(quiet?.95:1);
// Accesorios del fusil, como bits: silenciador, láser y mira 2×.
//   32 compensador (va en la boca: excluye al silenciador), 64 empuñadura delantera, 256 bípode
//   (los dos van en el riel de abajo: uno u otro) y 128 cargador ampliado.
export const KIT = { SUPP: 1, LASER: 2, SCOPE: 4, COMP: 32, GRIP: 64, EXT: 128, BIPOD: 256, TRACER: 512,
  // Linterna (sola, o junto al láser: módulo combinado) y diseños de cada pieza, que van de 0 a 3:
  // SV silenciador, GREEN láser verde, GV agarre, OV mira.
  LIGHT: 1024, SV: 2048, GREEN: 8192, GV: 16384, OV: 65536 };
// Agarre que se toma en puño (el angulado no: la mano se apoya detrás).
export const hasPost = (kit) => !!(kit & KIT.GRIP) && styleOf(kit, KIT.GV) !== 3;
export const styleOf = (kit, unit) => Math.floor(kit / unit) & 3;
// Con munición trazadora, una de cada tantas balas deja la estela encendida.
export const TRACER_EVERY = 3;
export const cleanKit = (k) => {
  if (!Number.isInteger(k) || k < 0) return 0;
  const optic = [0, 4, 12, 16, 24].includes(k & 28) ? k & 28 : k & 4;
  let out = (k & 3) | optic | (k & (KIT.EXT | KIT.TRACER | KIT.LIGHT));
  if (k & KIT.COMP && !(k & KIT.SUPP)) out |= KIT.COMP;
  if (k & KIT.SUPP) out |= k & (KIT.SV * 3);
  if ((out & (KIT.LASER | KIT.LIGHT)) === KIT.LASER) out |= k & KIT.GREEN;
  // La mira 2× tiene dos cuerpos; la familia de punto rojo, tres; las otras, uno.
  const ov = styleOf(k, KIT.OV);
  if (ov <= (optic === 4 ? 1 : optic === 16 ? 2 : 0)) out |= ov * KIT.OV;
  return out | (k & KIT.GRIP ? KIT.GRIP | (k & (KIT.GV * 3)) : k & KIT.BIPOD);
};
// El fusil conserva la configuración al pasar a pistola o cuchillo.
export function gunKit(gun,selection){
  const k=cleanKit(selection);
  // El rifle del tirador lleva siempre su mira 4×.
  if (gun===5 || gun===6) return 0;
  if (gun === REVOLVER) return k & (KIT.COMP | KIT.TRACER); // sin cargador ni rosca para silenciador
  if (isShort(gun)) return k & (KIT.SUPP | (k & KIT.SUPP ? KIT.SV * 3 : 0) | KIT.COMP | KIT.EXT | KIT.TRACER);
  // La AL-100, la RP-60 y el TP-8 ya traen bípode; las cortas de hombro no lo admiten.
  const under = [LMG, RP60, SNIPER].includes(gun) ? 0 : [2, SB5, SHOTGUN].includes(gun) ? KIT.GRIP | (KIT.GV * 3) : KIT.GRIP | (KIT.GV * 3) | KIT.BIPOD;
  // La caja de 100 de la AL-100 ya es el cargador más grande.
  const keep = k & (3 | KIT.LIGHT | KIT.GREEN | (KIT.SV * 3) | KIT.COMP | (gun === SHOTGUN ? 0 : KIT.TRACER) | (gun === LMG ? 0 : KIT.EXT) | under);
  return gun === SNIPER ? keep | 12 : keep | (k & (28 | (KIT.OV * 3)));
}
// Carácter de cada diseño. Silenciadores: lejos es lo que pierde de daño (multiplica la pérdida), oye a
// cuántos metros lo escuchan los bots. Clásico, compacto, con funda y monobloque.
export const SUPP_STYLE = [
  { lejos: 1, oye: 26, kick: 1, move: 1, tip: -0.797 },
  { lejos: 0.6, oye: 42, kick: 1, move: 0.92, tip: -0.711 },
  { lejos: 1.15, oye: 17, kick: 1, move: 1.1, tip: -0.799 },
  { lejos: 1.1, oye: 28, kick: 0.86, move: 1.06, tip: -0.791 },
];
// Agarres: tope, vertical, corto y angulado.
export const GRIP_STYLE = [
  { hip: 0.74, move: 0.82, kick: 0.84 },
  { hip: 0.82, move: 0.9, kick: 0.74 },
  { hip: 0.7, move: 0.86, kick: 0.92 },
  { hip: 0.84, move: 0.7, kick: 0.86 },
];
// Arma con sus accesorios puestos: qué cambia cada uno. Es lo que usan el servidor, el tablero y
// los bots, así lo que dice la armería es lo que pasa.
const built = new Map();
export function weaponOf(gun, kit = 0) {
  const base = WEAPONS[gun || 0],
    k = kit & (KIT.SUPP | (KIT.SV * 3) | KIT.COMP | KIT.GRIP | (KIT.GV * 3) | KIT.EXT | KIT.BIPOD);
  if (!k) return base;
  const key = gun * 262144 + k;
  if (!built.has(key)) {
    const w = { ...base };
    if (k & KIT.EXT) (w.mag = Math.round(base.mag * (base.mag >= 60 ? 1.3 : base.mag <= 8 ? 1.5 : 1.34))), (w.reload = Math.round(base.reload * 112) / 100);
    if (k & KIT.COMP) (w.ads = (base.ads ?? 1) * 0.8), (w.kick = 0.7);
    if (k & KIT.SUPP) {
      const q = SUPP_STYLE[styleOf(k, KIT.SV)];
      w.kick = (w.kick ?? 1) * q.kick;
      w.move = (base.move ?? 1) * q.move;
    }
    if (k & KIT.GRIP) {
      const q = GRIP_STYLE[styleOf(k, KIT.GV)];
      w.hip = (base.hip ?? 1) * q.hip;
      w.move = (w.move ?? 1) * q.move;
      w.kick = (w.kick ?? 1) * q.kick;
    }
    if (k & KIT.BIPOD) (w.brace = (base.brace ?? 1) * 0.42), (w.hip = (base.hip ?? 1) * 1.08);
    built.set(key, w);
  }
  return built.get(key);
}
export const JEEP_W = 1.01,
  JEEP_D = 2.25;
// Tipos de vehículo. w y d son medias medidas de la huella; h la altura del casco.
export const KINDS = [
  { name: 'jeep', w: JEEP_W, d: JEEP_D, h: 1.38, hp: JEEP_HP, use: USE_RADIUS, bullet: 18 },
  { name: 'apc', w: 1.55, d: 3.35, h: 2.05, hp: 1800, use: 5.8, bullet: 3 },
];
// Por la red viaja solo el número de cada vehículo: el tipo sale de la lista del mapa.
export const lightArmor=v=>v?.kind===1 && (v.light || v.id===6 || v.id===7 || !!(v.id>11 && fleet[v.id]?.light));
export const heavyArmor = (v) => v?.kind === 1 && !lightArmor(v);
export const isQuad = (v) => v?.kind === 0 && (v.quad || v.id === 8 || v.id === 9 || !!(v.id > 11 && fleet[v.id]?.quad));
// Asientos: el 4×4 lleva cuatro (chofer, acompañante y dos atrás, sobre los cajones de las
// ruedas); el cuatriciclo y los blindados, dos. Posición de cada uno: [costado, hacia atrás].
// Camioneta con ametralladora: chofer, artillero parado en la caja y acompañante.
export const isTruck = (v) => v?.kind === 0 && (v.truck || v.id === 10 || v.id === 11 || !!(v.id > 11 && fleet[v.id]?.truck));
// Camión de carga: chofer y acompañante en la cabina; lleva los suministros de Liberation.
export const isCargo = (v) => v?.kind === 0 && !!(v.cargo || (v.id > 11 && fleet[v.id]?.cargo));
export const GUNNER = 1;
// ¿Este jugador está parado en la ametralladora? (asoma entero: le pueden pegar en el cuerpo)
// Tanque pesado: el tercer asiento es la escotilla de la torreta, con otra ametralladora pesada.
export const HATCH = 2;
export const onHatch = (p) => (p.vehicle === 4 || p.vehicle === 5) && p.seat === HATCH;
export const mans = (p) => ((p.vehicle === 10 || p.vehicle === 11 || (p.vehicle > 11 && fleet[p.vehicle]?.truck)) && p.seat === GUNNER) || onHatch(p);
// Asiento de la ametralladora pesada de cada vehículo (-1 si no lleva).
export const gunSeat = (v) => (isTruck(v) ? GUNNER : heavyArmor(v) ? HATCH : -1);
export const seatCount = (v) => (!v || lightArmor(v) || isQuad(v) || isCargo(v) ? 2 : v.kind || isTruck(v) ? 3 : 4);
// En qué orden se ocupan y se recorren los asientos: en el tanque la ametralladora va antes que el
// lugar de adentro, que es solo para viajar.
const SEAT_ORDER = [[0, 1], [0, 1, 2], [0, 1, 2, 3]],
  HEAVY_ORDER = [0, HATCH, 1];
export const seatOrder = (v) => (heavyArmor(v) ? HEAVY_ORDER : SEAT_ORDER[v.seats.length - 2]);
export const freeSeat = (v) => seatOrder(v).find((i) => v.seats[i] === null) ?? -1;
const SEAT_AT = [
  [-0.46, 0.1],
  [0.46, 0.1],
  [-0.6, 1.35],
  [0.6, 1.35],
];
const TRUCK_SEAT = [
  [-0.41, -0.16],
  [0, 2.0],
  [0.41, -0.16],
];
// Cosas sueltas que llevan los vehículos livianos: con unos tiros se desprenden y salen volando.
// at: centro respecto del vehículo; half: media caja; hp: cuánto aguanta; mass: qué tan pesada es.
export const LOOSE = {
  jeep: [
    { name: 'bidon', at: [0.65, 1.035, 2.22], half: [0.14, 0.25, 0.1], hp: 45, mass: 1, fuel: true },
    { name: 'rueda', at: [0, 1.12, 2.375], half: [0.43, 0.43, 0.14], hp: 120, mass: 1.7 },
    { name: 'pala', at: [-0.5, 1.187, -1.34], half: [0.09, 0.05, 0.5], hp: 25, mass: 0.6 },
    { name: 'hacha', at: [0.52, 1.19, -1.29], half: [0.09, 0.05, 0.4], hp: 25, mass: 0.6 },
    { name: 'plancha', at: [-0.885, 1.4, 1.36], half: [0.04, 0.15, 0.61], hp: 70, mass: 1.1 },
    { name: 'red', at: [0, 2.067, 0.87], half: [0.56, 0.12, 0.12], hp: 60, mass: 0.9 },
    { name: 'bolso', at: [0.93, 1.33, 1.42], half: [0.1, 0.16, 0.29], hp: 60, mass: 0.9 },
    { name: 'bidon', at: [-0.65, 1.035, 2.22], half: [0.14, 0.25, 0.1], hp: 45, mass: 1, fuel: true },
  ],
  truck: [
    { name: 'bidon', at: [0.52, 1.182, 0.67], half: [0.09, 0.26, 0.17], hp: 45, mass: 1, fuel: true },
    { name: 'bidon', at: [0.7, 1.182, 0.67], half: [0.09, 0.26, 0.17], hp: 45, mass: 1, fuel: true },
    { name: 'cajon', at: [-0.62, 1.09, 0.72], half: [0.2, 0.14, 0.23], hp: 80, mass: 1.2 },
    { name: 'municion', at: [0.65, 1.266, 2.4], half: [0.11, 0.1, 0.16], hp: 45, mass: 0.9 },
    { name: 'municion', at: [-0.66, 1.052, 2.38], half: [0.13, 0.11, 0.17], hp: 60, mass: 1 },
    { name: 'red', at: [0, 2.05, 0.12], half: [0.62, 0.1, 0.1], hp: 60, mass: 0.9 },
  ],
  quad: [
    { name: 'bidon', at: [0.335, 1.085, 0.82], half: [0.085, 0.14, 0.18], hp: 45, mass: 1, fuel: true },
    { name: 'bidon', at: [-0.03, 1.05, 0.82], half: [0.16, 0.1, 0.19], hp: 45, mass: 1, fuel: true },
  ],
};
// Reaparición de vehículos, en segundos por tipo. Los blindados tardan mucho más: perderlos pesa.
export const GARAGE = { quad: 35, jeep: 45, truck: 60, cargo: 50, ifv: 100, tank: 120 };
export const garageKind = (v) => (v.kind === 1 ? (lightArmor(v) ? 'ifv' : 'tank') : isQuad(v) ? 'quad' : isTruck(v) ? 'truck' : isCargo(v) ? 'cargo' : 'jeep');
export const cleanGarage = (r) =>
  Object.fromEntries(Object.entries(GARAGE).map(([k, d]) => {
    const n = r?.[k];
    return [k, n === undefined || n === null || !Number.isFinite(Number(n)) ? d : Number(n) <= 0 ? 0 : clamp(Math.round(Number(n)), 5, 250)];
  }));
export const looseOf = (v) => (v.kind || isCargo(v) ? [] : isQuad(v) ? LOOSE.quad : isTruck(v) ? LOOSE.truck : LOOSE.jeep);
const CARGO_SEAT = [[-0.41, -0.16], [0.41, -0.16]];
const QUAD_SEAT = [[0, 0.08], [0, 0.56]]; // en fila, sobre el asiento
export const seatAt = (seat, v) => (isQuad(v) ? QUAD_SEAT[seat] || QUAD_SEAT[1] : isTruck(v) ? TRUCK_SEAT[seat] || TRUCK_SEAT[2] : isCargo(v) ? CARGO_SEAT[seat] || CARGO_SEAT[1] : SEAT_AT[seat] || SEAT_AT[1]);
// Hasta dónde puede girar cada acompañante sin que el arma choque con la carrocería o con otro:
// [derecha, izquierda] en radianes desde el frente. Los de atrás tienen adelante los respaldos; el de
// la derecha, al chofer a su izquierda. Chofer, artilleros y los de adentro de un blindado: sin límite acá.
const ARC = { jeep: [null, [-2.35, 0.32], [-0.5, 2.6], [-2.6, 0.5]], truck: [null, null, [-1.95, 0.25]], cargo: [null, [-1.95, 0.25]], quad: [null, [-1.95, 1.95]] };
export const seatArc = (v, seat) => (!v || v.kind ? null : ARC[isQuad(v) ? 'quad' : isTruck(v) ? 'truck' : isCargo(v) ? 'cargo' : 'jeep'][seat] || null);
const turnOf = (v, yaw) => Math.atan2(sin(yaw - v.yaw), cos(yaw - v.yaw));
export const inArc = (v, seat, yaw) => {
  const a = seatArc(v, seat),
    t = turnOf(v, yaw);
  return !a || (t >= a[0] && t <= a[1]);
};
// Rumbo permitido más cercano al pedido.
export const clampSeat = (v, seat, yaw) => {
  const a = seatArc(v, seat);
  if (!a) return yaw;
  let t = turnOf(v, yaw);
  if (t >= a[0] && t <= a[1]) return yaw;
  const lo = abs(Math.atan2(sin(t - a[0]), cos(t - a[0]))),
    hi = abs(Math.atan2(sin(t - a[1]), cos(t - a[1])));
  return yaw + (lo < hi ? a[0] : a[1]) - t;
};
// Ametralladora pesada 12,7 de la camioneta. y, z: pivote respecto del vehículo; back y up: dónde
// queda el ojo del artillero respecto del pivote (detrás y arriba, mirando por el alza); muzzle:
// largo hasta la boca. rpm, damage: cadencia y daño; car multiplica el daño que una bala de fusil
// le hace a cada vehículo y light al blindado liviano. heat, cool y resume: como la coaxial.
export const HMG = { y: 2.42, z: 1.42, back: 0.76, up: 0.19, muzzle: 1.52, floor: 0.96, rpm: 480, speed: 890, damage: 52, car: 2.5, light: 12, spread: 0.0042, heat: 0.044, cool: 0.2, resume: 0.35, turn: 6.5 };
// Cuánto se puede bajar el caño: sobre la cabina choca con el techo; a los costados y atrás, libre.
export const hmgFloor = (ty) => {
  const a = abs(Math.atan2(sin(ty), cos(ty)));
  return a < 0.62 ? -0.1 : a > 1 ? -0.5 : -0.1 - (0.4 * (a - 0.62)) / 0.38;
};
export const HMG_UP = 0.85;
// Ametralladora de la escotilla del tanque. x, z: centro de la escotilla respecto del eje de la
// torreta; y: altura del muñón sobre el piso del tanque; reach: radio del afuste, que lleva el arma
// alrededor de la escotilla; floor: cuánto baja el caño antes de tocar el techo. gy y gp: giro
// respecto de la torreta y elevación (en el mundo). guard: escudo, en el marco del arma.
export const TOP = { x: -0.45, y: 2.88, z: 0.5, reach: 0.66, floor: -0.42, guard: { z: -0.34, w: 0.5, side: 0.19, low: -0.3, mid: 0.07, high: 0.34 } };
export const gunFloor = (v, rel) => (v.kind ? TOP.floor : hmgFloor(rel));
export const gunYaw = (v) => v.yaw + (v.ty || 0) + (v.kind ? v.gy || 0 : 0);
export const gunPitch = (v) => (v.kind ? v.gp : v.tp) || 0;
// Rumbo de una puntería (en el mundo) medido sobre el piso inclinado del vehículo.
function onDeck(v, yaw, pitch) {
  const [a, b] = slope(v, 2.6),
    h = yaw - v.yaw,
    x = -sin(h) * cos(pitch),
    y = sin(pitch),
    z = -cos(h) * cos(pitch),
    y1 = y * cos(a) + z * sin(a);
  return Math.atan2(-(x * cos(b) + y1 * sin(b)), -(z * cos(a) - y * sin(a)));
}
// Muñón del arma en el marco del vehículo.
export function gunPivot(v) {
  if (!v.kind) return [0, HMG.y, HMG.z];
  const a = onDeck(v, v.yaw + (v.ty || 0), v.tp || 0),
    b = onDeck(v, gunYaw(v), v.gp || 0);
  return [TOP.x * cos(a) + TOP.z * sin(a) - sin(b) * TOP.reach, TOP.y, TOP.z * cos(a) - TOP.x * sin(a) - cos(b) * TOP.reach];
}
export function aimHmg(v, yaw, pitch, dt) {
  if (v.kind) {
    const base = v.yaw + (v.ty || 0),
      was = v.gy || 0,
      d = Math.atan2(sin(yaw - base - was), cos(yaw - base - was)),
      r = HMG.turn * dt;
    v.gy = Math.atan2(sin(was + clamp(d, -r, r)), cos(was + clamp(d, -r, r)));
    v.gp = (v.gp || 0) + clamp(clamp(pitch, TOP.floor, HMG_UP) - (v.gp || 0), -r, r);
    return v;
  }
  const ty = v.ty || 0,
    d = Math.atan2(sin(yaw - v.yaw - ty), cos(yaw - v.yaw - ty)),
    r = HMG.turn * dt;
  v.ty = Math.atan2(sin(ty + clamp(d, -r, r)), cos(ty + clamp(d, -r, r)));
  const p = clamp(pitch, hmgFloor(v.ty), HMG_UP);
  v.tp = (v.tp || 0) + clamp(p - (v.tp || 0), -r, r);
  return v;
}
// Inclinación del vehículo por el terreno (cabeceo y rolido), la misma que se dibuja.
export function slope(v, half = 1.4) {
  const c = cos(v.yaw),
    s = sin(v.yaw),
    w = isQuad(v) ? 0.52 : 1;
  if (isQuad(v)) half = 0.85;
  return [
    Math.atan((height(v.x - s * half, v.z - c * half) - height(v.x + s * half, v.z + c * half)) / (half * 2)),
    Math.atan((height(v.x + c * w, v.z - s * w) - height(v.x - c * w, v.z + s * w)) / (2 * w)),
  ];
}
// Ejes del vehículo inclinado (costado, arriba, atrás) y su punto de apoyo.
export function axesOf(v) {
  const [a, b] = slope(v, v.kind ? 2.6 : 1.4),
    ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), c = cos(v.yaw), s = sin(v.yaw),
    out = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
  return { X: out(cb, sb * ca, sb * sa), Y: out(-sb, cb * ca, cb * sa), Z: out(0, -sa, ca), s: [1, 1, 1], o: [v.x, v.y, v.z] };
}
// Lo que ocupa cada vehículo para el cuerpo del soldado: [x, z, medio ancho, medio largo, alto]. El
// cuatriciclo no es un cajón: ejes con ruedas adelante y atrás, y el cuerpo angosto en el medio.
const QUAD_BODY = [[0, -0.71, 0.66, 0.36, 0.94], [0, 0.71, 0.66, 0.38, 1.06], [0, 0, 0.3, 0.4, 0.94], [0, 0, 0.6, 0.3, 0.37], [0, -0.32, 0.48, 0.1, 1.14]];
const pushCar = (p, v, k) => {
  if (!isQuad(v)) {
    if (p.y < v.y + k.h + 0.65) pushOut(p, v.x, v.z, k.w, k.d, cos(v.yaw), sin(v.yaw));
    return;
  }
  const c = cos(v.yaw),
    s = sin(v.yaw);
  for (const [x, z, w, d, h] of QUAD_BODY) if (p.y < v.y + h) pushOut(p, v.x + x * c + z * s, v.z - x * s + z * c, w, d, c, s);
};
// La torreta que voló y quedó en el piso: redonda, para que nadie se trabe contra ella.
function pushTurret(p, v) {
  const { o } = resting(v),
    dx = p.x - o[0],
    dz = p.z - o[2],
    d = hypot(dx, dz),
    r = 1.05 + RADIUS;
  if (d >= r || d < 1e-4 || p.y > o[1] + 0.7) return;
  p.x = o[0] + (dx / d) * r;
  p.z = o[2] + (dz / d) * r;
}
// Un punto del vehículo (marco propio, frente hacia -Z) llevado al mundo con su inclinación.
export function onCar(v, lx, ly, lz) {
  const [a, b] = slope(v, v.kind ? 2.6 : 1.4),
    x1 = lx * cos(b) - ly * sin(b),
    y1 = lx * sin(b) + ly * cos(b),
    y2 = y1 * cos(a) - lz * sin(a),
    z2 = y1 * sin(a) + lz * cos(a);
  return { x: v.x + x1 * cos(v.yaw) + z2 * sin(v.yaw), y: v.y + y2, z: v.z - x1 * sin(v.yaw) + z2 * cos(v.yaw) };
}
// Hacia dónde queda el arriba del vehículo, con su cabeceo y rolido.
export function deckUp(v) {
  const o = onCar(v, 0, 0, 0),
    q = onCar(v, 0, 1, 0);
  return { x: q.x - o.x, y: q.y - o.y, z: q.z - o.z };
}
// Ojo del artillero y dirección a la que mira el caño.
export function hmgSight(v) {
  const o = onCar(v, ...gunPivot(v)),
    yaw = gunYaw(v),
    tp = gunPitch(v),
    d = { x: -sin(yaw) * cos(tp), y: sin(tp), z: -cos(yaw) * cos(tp) },
    u = deckUp(v);
  // El ojo queda arriba del arma según la inclinación del vehículo, igual que se dibuja.
  const k = u.x * d.x + u.y * d.y + u.z * d.z,
    n = hypot((u.x -= d.x * k), (u.y -= d.y * k), (u.z -= d.z * k));
  (u.x /= n), (u.y /= n), (u.z /= n);
  return { x: o.x - d.x * HMG.back + u.x * HMG.up, y: o.y - d.y * HMG.back + u.y * HMG.up, z: o.z - d.z * HMG.back + u.z * HMG.up, d, pivot: o };
}
const lightKind={...KINDS[1],name:'ifv',w:1.36,d:2.75,hp:900};
const quadKind = { name: 'quad', w: 0.67, d: 1.1, h: 1.22, hp: 220, use: 3.8, bullet: 26 };
const truckKind = { name: 'truck', w: 0.98, d: 2.7, h: 1.5, hp: 420, use: 4.9, bullet: 19 };
const cargoKind = { name: 'cargo', w: 1.06, d: 3.05, h: 2.05, hp: 520, use: 5.2, bullet: 16 };
export const kindOf = (v) => (lightArmor(v) ? lightKind : isQuad(v) ? quadKind : isTruck(v) ? truckKind : isCargo(v) ? cargoKind : KINDS[v?.kind || 0]);
// Ametralladora coaxial del blindado (7,62): cadencia, daño por bala y dispersión.
// x, y, z: boca respecto del pivote del cañón (derecha, arriba, adelante). car multiplica el
// daño que una bala de fusil le hace a cada vehículo.
// heat: calor por bala; cool: lo que enfría por segundo (también mientras tira); resume: al
// recalentarse deja de tirar hasta enfriar a este nivel. Ráfagas cortas nunca la traban; el
// gatillo apretado sin parar la traba a los ~6 s (unas 68 balas) por ~3 s.
export const COAX = { rpm: 650, damage: 30, spread: 0.006, car: 1.3, x: 0.28, y: -0.06, z: 1.5, heat: 0.035, cool: 0.22, resume: 0.35 };
export const CANNON = { reload: 4, speed: 400, radius: 6, damage: 115, direct: 380, jeep: 520, pivot: 2.12, barrel: 3.5, lightSoft: 0.5 };
// Cañón automático del blindado liviano (IFV): recarga corta y granada chica. Con la explosión del
// pesado tiraba casi 3 veces más fuego explosivo contra la infantería que el propio tanque.
export const AUTOCANNON = { reload: 1.45, radius: 3.8, damage: 80, carRadius: 3, carDamage: 90 };
// Munición del cañón, elegida por quien maneja. [perforante, explosiva] de cada blindado.
//  - stock: proyectiles que carga; swap: segundos que cuesta cambiar lo que hay en la recámara;
//    supply: proyectiles de cada tipo por segundo que repone parado en la base.
//  - pen multiplica la perforación del proyectil y direct es el daño al perforar; blocked, la parte
//    que pasa sin perforar. jeep: impacto directo en un vehículo sin blindaje.
//  - radius, damage: explosión contra la gente; carRadius, carDamage: contra vehículos cercanos.
// La perforante lleva una carga mínima: hay que pegarle al soldado. La explosiva casi no perfora
// (salvo una chapa fina de atrás), pero limpia lo que hay alrededor de donde cae.
export const AP = 0,
  HE = 1;
export const SHELLS = {
  heavy: {
    reload: CANNON.reload, swap: 2.4, supply: 1.2,
    kinds: [
      { name: 'PERFORANTE', stock: 20, pen: 1, direct: 460, blocked: 0.08, jeep: 520, radius: 1.6, damage: 45, carRadius: 1.6, carDamage: 40 },
      { name: 'EXPLOSIVA', stock: 16, pen: 0.22, direct: 170, blocked: 0.3, jeep: 480, radius: 9.5, damage: 190, carRadius: 5.5, carDamage: 190 },
    ],
  },
  light: {
    reload: AUTOCANNON.reload, swap: 0.9, supply: 4,
    kinds: [
      { name: 'PERFORANTE', stock: 48, pen: 0.65, direct: 175, blocked: 0.1, jeep: 260, radius: 1.1, damage: 28, carRadius: 1.1, carDamage: 20 },
      { name: 'EXPLOSIVA', stock: 40, pen: 0.15, direct: 55, blocked: 0.3, jeep: 235, radius: 5.4, damage: 112, carRadius: 3.4, carDamage: 95 },
    ],
  },
};
export const shellsOf = (v) => (lightArmor(v) ? SHELLS.light : SHELLS.heavy);
export const loadShells = (v) => shellsOf(v).kinds.map((k) => k.stock);
// Pide otra munición: el cargador saca la que hay y mete la nueva. Devuelve si hubo cambio.
export function pickShell(v, kind) {
  if ((kind !== AP && kind !== HE) || v.kind !== 1 || v.shell === kind || !(v.shells?.[kind] > 0)) return false;
  v.shell = kind;
  v.cool = Math.max(v.cool || 0, shellsOf(v).swap);
  return true;
}
const RADIUS = 0.38,
  STEP = 0.33;
const { min, max, abs, cos, sin, hypot } = Math;
const clamp = (n, a, b) => min(b, max(a, n));
// Postura continua: 0 de pie, 1 agachado, 2 cuerpo a tierra. Cambiarla lleva tiempo (POSE, en
// segundos por tramo): bajar o levantarse no es instantáneo y mientras tanto se apunta peor.
export const POSE = { duck: 0.42, rise: 0.5, drop: 0.72, lift: 0.85 };
export const poseOf = (p) => p.pose ?? (p.prone ? 2 : p.crouch ? 1 : 0);
// Arranca y termina suave: el cuerpo tiene peso.
const glide = (k) => k * k * (3 - 2 * k);
export const eyeHeight = (p) => {
  if (p.vehicle >= 0) return p.trip > 0 ? 1.6 :  p.vehicle === 8 || p.vehicle === 9 || (p.vehicle > 11 && fleet[p.vehicle]?.quad) ? 1.32 : 1.63;
  const q = poseOf(p);
  return q <= 1 ? 1.62 - 0.54 * glide(q) : 1.08 - 0.66 * glide(q - 1);
};
// Cuánto pesa el paso en la puntería: 0 quieto, 1 al trote. Caminando despacio (la rueda del mouse o
// el joystick a medias) el arma se mueve menos y agrupa mejor.
export const strideOf = (p) => min(1.4, (hypot(p.vx || 0, p.vz || 0) / 4.4) ** 1.35);
// Dispersión según la postura: agachado menos que de pie, y tirado todavía menos. En el medio del
// movimiento se abre, así no conviene tirar mientras uno se está agachando.
export const poseSpread = (p) => {
  const q = poseOf(p),
    still = q <= 1 ? 1 - 0.42 * q : 0.58 - 0.26 * (q - 1),
    part = q % 1;
  return still * (1 + (q > 1 ? 5.2 : 3) * part * (1 - part));
};

// Índice de obstáculos estáticos para el paso de física y la predicción del cliente.
const cells = new Map(),
  cell = (v) => Math.floor(v / 12);
for (const b of solids) {
  for (let x = cell(b.x - b.w / 2 - 4); x <= cell(b.x + b.w / 2 + 4); x++) {
    for (let z = cell(b.z - b.d / 2 - 4); z <= cell(b.z + b.d / 2 + 4); z++) {
      const key = x * 1024 + z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(b);
    }
  }
}
// Obstáculos a menos de 4 m de un punto (y alguno más). El istmo tiene casi 28.000: recorrerlos todos en
// cada cuadro, por cada casquillo o cada motor, se comía varios milisegundos.
export const nearby = (x, z) => cells.get(cell(x) * 1024 + cell(z)) || [];
const overlaps = (x, z, w, d) => max(0, abs(x) - w) ** 2 + max(0, abs(z) - d) ** 2 < RADIUS * RADIUS;

function pushOut(p, cx, cz, w, d, c = 1, s = 0) {
  const x = (p.x - cx) * c - (p.z - cz) * s,
    z = (p.x - cx) * s + (p.z - cz) * c;
  let dx = x - clamp(x, -w, w),
    dz = z - clamp(z, -d, d);
  const dist = hypot(dx, dz);
  if (dist >= RADIUS) return;
  if (dist > 0.00001) {
    dx *= RADIUS / dist - 1;
    dz *= RADIUS / dist - 1;
  } else if (w - abs(x) < d - abs(z)) dx = (x < 0 ? -1 : 1) * (w + RADIUS) - x;
  else dz = (z < 0 ? -1 : 1) * (d + RADIUS) - z;
  p.x += dx * c + dz * s;
  p.z += dz * c - dx * s;
}

// Roca: la forma real. Empuja al jugador por la línea al centro hasta donde la roca queda
// a la altura de un escalón; lo que es más bajo se puede pisar.
function rockPush(p, b, ledge) {
  let ox = p.x - b.x,
    oz = p.z - b.z,
    dist = hypot(ox, oz);
  const reach = max(b.w, b.d) * 0.6;
  if (dist > reach + RADIUS) return;
  if (dist < 1e-4) (ox = 1), (oz = 0), (dist = 1e-4);
  const ux = ox / dist,
    uz = oz / dist;
  const tall = (r) => {
    const t = rockTop(b, b.x + ux * r, b.z + uz * r);
    return t !== null && t > ledge;
  };
  let lo = max(0, dist - RADIUS),
    hi = reach;
  if (!tall(lo) || tall(hi)) return;
  for (let i = 0; i < 9; i++) {
    const m = (lo + hi) / 2;
    if (tall(m)) lo = m;
    else hi = m;
  }
  p.x = b.x + ux * (hi + RADIUS);
  p.z = b.z + uz * (hi + RADIUS);
}
// Tronco: círculo del ancho real del tronco al pie.
function trunkPush(p, b) {
  const r = 0.565 * b.w + RADIUS,
    ox = p.x - b.x,
    oz = p.z - b.z,
    dist = hypot(ox, oz);
  if (dist >= r) return;
  if (dist < 1e-5) return void (p.x = b.x + r);
  p.x = b.x + (ox / dist) * r;
  p.z = b.z + (oz / dist) * r;
}
function solidPush(p, b, ledge) {
  if (b.kind === 'rock') rockPush(p, b, ledge);
  else if (b.kind === 'tree') trunkPush(p, b);
  else pushOut(p, b.x, b.z, b.w / 2, b.d / 2);
}

export function inBase(p, team, radius = BASE_RADIUS) {
  const b = bases[team];
  return !!b && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < radius * radius;
}

// Cuánto envión le queda al soldado mientras frena, para la animación: adelante (0 a 1) y de
// costado (-1 a 1, positivo a su derecha). Fuera de la ventana de inercia es cero.
export function braking(p) {
  if (!(p.brake > 0) || p.vehicle >= 0 || !(p.hp > 0)) return { f: 0, s: 0 };
  const vx = p.vx || 0,
    vz = p.vz || 0;
  return {
    f: clamp((-vx * sin(p.yaw) - vz * cos(p.yaw)) / RUN, 0, 1),
    s: clamp((vx * cos(p.yaw) - vz * sin(p.yaw)) / RUN, -1, 1),
  };
}

// Dónde va el cuerpo de este asiento, en el marco del vehículo.
export function seatSpot(p, v) {
  if (p.seat === gunSeat(v)) {
    const [px, py, pz] = gunPivot(v),
      a = gunYaw(v) - v.yaw;
    return [px + sin(a) * HMG.back, py + HMG.up - 1.63, pz + cos(a) * HMG.back];
  }
  const [x, z] = seatAt(p.seat, v);
  return [x, 0, z];
}
// Más rápido que esto (m/s; 11 km/h) un vehículo que pasa no se puede abordar.
export const BOARD_SPEED = 3;
export const boarding = (p, v) => tripAt(p, v, kindOf(v), seatSpot(p, v), height);
export function seatPlayer(p, v) {
  if (p.trip > 0) {
    const at = boarding(p, v);
    p.x = at.x;
    p.y = at.y;
    p.z = at.z;
  } else   if (p.seat === gunSeat(v)) {
    // Parado detrás de la ametralladora: camina alrededor del pedestal al girarla (en el tanque,
    // asomado de la escotilla, gira con el afuste).
    const o = onCar(v, ...gunPivot(v)),
      yaw = gunYaw(v);
    p.x = o.x + sin(yaw) * HMG.back;
    p.z = o.z + cos(yaw) * HMG.back;
    p.y = o.y + HMG.up - 1.63;
  } else {
    const [x, back] = seatAt(p.seat, v);
    p.x = v.x + x * cos(v.yaw) + back * sin(v.yaw);
    p.z = v.z - x * sin(v.yaw) + back * cos(v.yaw);
    p.y = v.y;
  }
  p.vy = 0;
  p.vx = p.vz = 0;
  p.prone = p.crouch = p.sprint = p.moving = false;
  p.pose = 0;
  p.rise = p.calm = p.brake = 0;
  p.ground = true;
  return p;
}

// A pie, y se refiere al piso bajo los pies. Al subir al jeep se refiere a su chasis.
// Vuelo del panel de desarrollo: solo lo enciende la práctica local, para quien la juega.
export const devFly = { id: -1 };
export function stepPlayer(p, input, dt, vehicles = []) {
  if (dt <= 0) return p;
  if (devFly.id === p.id && p.hp > 0 && p.vehicle < 0) {
    p.yaw = input.yaw ?? p.yaw;
    p.pitch = input.pitch ?? p.pitch;
    const f = input.f || 0, s = input.s || 0, k = (input.sprint ? 48 : 13) * dt, flat = cos(p.pitch);
    p.x = clamp(p.x + (-sin(p.yaw) * f * flat + cos(p.yaw) * s) * k, -bounds.x + 1, bounds.x - 1);
    p.z = clamp(p.z + (-cos(p.yaw) * f * flat - sin(p.yaw) * s) * k, -bounds.z + 1, bounds.z - 1);
    p.y = clamp(p.y + sin(p.pitch) * f * k, height(p.x, p.z), 160);
    return Object.assign(p, { vx: 0, vy: 0, vz: 0, fell: 0, ragdoll: 0, brake: 0, ground: true, moving: false, sprint: false, ads: !!input.ads, prone: false, crouch: false, pose: 0 });
  }
  // Caído: queda tendido donde cayó, sin moverse ni girar; solo puede mirar alrededor.
  const down = p.hp <= 0;
  if (down) {
    if (!p.down || p.vehicle >= 0) return p;
    input = { f: 0, s: 0, yaw: p.yaw, pitch: input.pitch, prone: true };
  }
  p.stun = p.stun > dt + 1e-8 ? p.stun - dt : 0;
  // Noqueado: tendido e inmóvil hasta despertar; después sigue mareado un rato.
  if (p.ko > 0 && !down) {
    p.ko = p.ko > dt + 1e-8 ? p.ko - dt : 0;
    if (!p.ko) p.stun = KO.stun;
    input = { f: 0, s: 0, yaw: p.yaw, pitch: p.pitch, prone: true };
  }
  p.yaw = input.yaw ?? p.yaw;
  p.pitch = input.pitch ?? p.pitch;
  // Arrastrando a un herido: sin correr, saltar, apuntar ni tirarse al piso.
  if (p.drag && !down) input = { ...input, sprint: false, jump: false, ads: false, prone: false, fire: false };
  // Vendándose (o vendando): se puede caminar despacio, nada más.
  if (p.wrap > 0 && !down) input = { ...input, sprint: false, jump: false, ads: false, fire: false };
  p.ads = !!input.ads && p.seat !== 0;
  if (p.vehicle >= 0) {
    const v = vehicles.find((v) => v.id === p.vehicle);
    if (v) p.yaw = clampSeat(v, p.seat, p.yaw);
    p.sprint = false;
    breathe(p, dt);
    p.trip = max(0, (p.trip || 0) - dt);
    if (p.trip < 1e-6) p.trip = 0;
    if (v && (p.trip > 0 || p.tripOut)) p.ads = false;
    // Terminó de bajar: queda parado afuera hasta que el servidor confirme el lugar.
    if (v && p.tripOut && !p.trip) {
      const at = boarding(p, v);
      return Object.assign(p, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0 });
    }
    return v ? seatPlayer(p, v) : p;
  }
  if (p.ragdoll > 0) {
    p.ragdoll = max(0, p.ragdoll - dt);
    p.prone = p.crouch = true;
    p.pose = 2;
    p.ads = p.sprint = p.moving = false;
    p.brake = 0;
    const damp = Math.exp(-dt * (p.ground ? 3.8 : 0.4));
    p.vx = (p.vx || 0) * damp;
    p.vz = (p.vz || 0) * damp;
    const rdx = p.vx,
      rdz = p.vz;
    const n = max(1, Math.ceil(dt / DT - 1e-7)),
      amount = dt / n;
    for (let i = 0; i < n; ++i) {
      p.x += rdx * amount;
      p.z += rdz * amount;
      p.x = clamp(p.x, -bounds.x + RADIUS, bounds.x - RADIUS);
      p.z = clamp(p.z, -bounds.z + RADIUS, bounds.z - RADIUS);
      for (const b of nearby(p.x, p.z)) {
        if (b.fallen) continue;
        if (b.y + b.h > p.y + 0.05 && b.y < p.y + 0.54) solidPush(p, b, p.y + 0.05);
      }
      for (const v of vehicles) {
        const k = kindOf(v);
        if (abs(p.x - v.x) < k.d + 1 && abs(p.z - v.z) < k.d + 1 && p.y + 0.54 > v.y)
          pushCar(p, v, k);
        if (popped(v)) pushTurret(p, v);
      }
      p.vy = (p.vy || 0) - 11.5 * amount;
      p.y += p.vy * amount;
      const fl = height(p.x, p.z);
      if (p.y <= fl) {
        p.y = fl;
        p.fell = max(p.fell || 0, -p.vy);
        p.vy = 0;
        p.ground = true;
      } else p.ground = false;
    }
    return p;
  }
  const wasProne=p.prone; let low = !!input.prone;
  if(!low && wasProne) for(const b of nearby(p.x,p.z))
    if(b.y>=p.y+0.54 && b.y<p.y+1.26 && overlaps(p.x-b.x,p.z-b.z,b.w/2,b.d/2))low=true;
  let bent = low || !!input.crouch;
  if (!bent) {
    for (const b of nearby(p.x, p.z)) {
      if (b.y > p.y + 1.22 && b.y < p.y + 1.81 && overlaps(p.x - b.x, p.z - b.z, b.w / 2, b.d / 2)) {
        bent = true;
        break;
      }
    }
  }
  // La postura va hacia la pedida a su ritmo; prone y crouch cambian a mitad de camino.
  const goal = low ? 2 : bent ? 1 : 0;
  let pose = poseOf(p);
  if (down || p.ko > 0) pose = 2;
  for (let left = dt; pose !== goal && left > 1e-9; ) {
    const falling = goal > pose,
      upper = falling ? pose < 1 : pose <= 1, // tramo entre de pie y agachado
      pause = upper ? (falling ? POSE.duck : POSE.rise) : falling ? POSE.drop : POSE.lift,
      stop = falling ? min(goal, upper ? 1 : 2) : max(goal, upper ? 0 : 1),
      need = abs(stop - pose) * pause;
    if (need <= left + 1e-9) (pose = stop), (left -= need);
    else (pose += (falling ? left : -left) / pause), (left = 0);
  }
  p.pose = pose;
  p.prone = pose >= 1.5;
  p.crouch = pose >= 0.5;
  const f = input.f || 0,
    s = input.s || 0;
  const mag = hypot(f, s);
  p.moving = mag > 0.05;
  // Al dejar de correr el arma tarda RISE en volver al frente: mientras tanto no se vuelve a
  // correr y el servidor guarda el disparo para cuando el arma llega.
  const was = p.sprint,
    rise = p.rise || 0,
    calm = p.calm || 0,
    tick = (t) => (t > dt + 1e-8 ? t - dt : 0);
  p.sprint = !!input.sprint && !p.ads && !(p.pose > 0.25) && !input.fire && !(rise > 0) && !(calm > 0) && !(p.stun > 0) && !p.spent && f > 0.1;
  breathe(p, dt);
  p.rise = was && !p.sprint ? RISE : tick(rise);
  // Con el gatillo apretado se mantiene la posición de tiro; si el arma todavía sale del pique,
  // la espera cuenta desde que llega al frente y dispara.
  p.calm = input.fire ? max(tick(calm), p.rise + HOLD) : tick(calm);
  // Al soltar la carrera (por frenar, apuntar, disparar, agacharse o tirarse) se abre la ventana
  // de inercia; volver a correr la cierra.
  p.brake = p.sprint ? 0 : was ? BRAKE.time : tick(p.brake || 0);
  const speed = (p.drag ? DRAG.speed : (p.prone ? 0.92 : p.crouch ? 2.15 : p.sprint ? RUN : p.ads ? 2.4 : 4.4) * (p.wrap > 0 ? WOUND.walk : 1) * (p.stun > 0 ? 0.6 : 1)) / max(1, mag);
  const inDx = (-sin(p.yaw) * f + cos(p.yaw) * s) * speed;
  const inDz = (-cos(p.yaw) * f - sin(p.yaw) * s) * speed;
  let dx, dz;
  if (p.ground && p.brake > 0 && Number.isFinite(p.vx) && Number.isFinite(p.vz)) {
    // Con la inercia la velocidad va hacia la pedida a ritmo limitado: frena (y gira) con peso.
    // Al llegar se cierra la ventana y se vuelve al control instantáneo de siempre.
    const ex = inDx - p.vx,
      ez = inDz - p.vz,
      gap = hypot(ex, ez),
      cap = (goal === 2 ? BRAKE.prone : BRAKE.decel) * dt;
    if (gap > cap) {
      p.vx += (ex * cap) / gap;
      p.vz += (ez * cap) / gap;
    } else {
      p.vx = inDx;
      p.vz = inDz;
      p.brake = 0;
    }
    dx = p.vx;
    dz = p.vz;
  } else if (p.ground) {
    dx = p.vx = inDx;
    dz = p.vz = inDz;
  } else {
    dx = p.vx ?? inDx;
    dz = p.vz ?? inDz;
  }
  if (input.jump && p.ground && !(p.pose > 0.12)) {
    let top=0;
    const ax=p.x+dx*0.22, az=p.z+dz*0.22;
    if(f>0.15) for(const b of nearby(ax,az)){
      if(b.fallen || !overlaps(ax-b.x,az-b.z,b.w/2,b.d/2))continue;
      const h=(b.kind==='rock'?rockTop(b,ax,az)??-1e9:b.y+b.h)-p.y;
      if(h>STEP && h<=1.32)top=max(top,h);
    }
    p.vy = top ? Math.sqrt(23*(top+0.13)) : 3.65;
    p.tired = min(1, p.tired + WIND.hop);
    p.ground = false;
  }
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    amount = dt / n;
  const size = p.prone ? 0.54 : p.crouch ? 1.26 : 1.81;
  for (let i = 0; i < n; ++i) {
    const ox = p.x,
      oz = p.z,
      wade = coast && p.y < height(ox, oz) + 0.3 ? depthAt(ox, oz) : 0,
      slow = wade > 0.25 ? 1 - 0.5 * min(1, wade / WADE) : 1;
    p.x += dx * amount * slow;
    p.z += dz * amount * slow;
    if (coast && depthAt(p.x, p.z) > WADE && p.y < height(p.x, p.z) + 1.6) {
      // Se sigue por la orilla, sin entrar más.
      if (depthAt(ox, p.z) <= WADE) p.x = ox;
      else if (depthAt(p.x, oz) <= WADE) p.z = oz;
      else if (depthAt(p.x, p.z) >= depthAt(ox, oz)) (p.x = ox), (p.z = oz);
    }
    const ledge = p.y + (p.ground ? STEP : 0.001);
    for (let pass = 0; pass < 2; pass++) {
      p.x = clamp(p.x, -bounds.x + RADIUS, bounds.x - RADIUS);
      p.z = clamp(p.z, -bounds.z + RADIUS, bounds.z - RADIUS);
      if (inBase(p, 1 - p.team)) {
        const b = bases[1 - p.team],
          bx = p.x - b.x,
          bz = p.z - b.z;
        const distance = hypot(bx, bz) || 1;
        p.x = b.x + ((bx || (!bz ? 1 : 0)) * BASE_RADIUS) / distance;
        p.z = b.z + (bz * BASE_RADIUS) / distance;
      }
      for (const b of nearby(p.x, p.z)) {
        if (b.fallen) continue;
        if (b.y + b.h > ledge && b.y < p.y + size) solidPush(p, b, ledge);
        const ch = chimneyOf(b);
        if (ch && ch.y + ch.h > ledge && ch.y < p.y + size) pushOut(p, ch.x, ch.z, ch.w / 2, ch.d / 2);
        const cap = chimneyCapOf(b);
        if (cap && cap.y + cap.h > ledge && cap.y < p.y + size) pushOut(p, cap.x, cap.z, cap.w / 2, cap.d / 2);
        const rf = roofOf(b);
        if (rf && p.y + size > rf.base && p.y < rf.top) {
          if (rf.type === 'gable') {
            if (overlaps(p.x - rf.x, p.z - rf.z, rf.hw, rf.hd)) {
              const cz = min(rf.hd, abs(p.z - rf.z));
              const rise = max(0.01, rf.top - rf.base);
              const top = rf.base + rise * (1 - cz / rf.hd);
              if (p.y >= rf.base - 0.1 && top > ledge + (p.ground ? 0.08 : 0)) {
                // Empuja solo hasta la cota de la pendiente en Z o el borde en X, no fuera de toda la casa.
                const safeHd = max(0, rf.hd * (1 - max(0, p.y - rf.base) / rise));
                const dzOut = max(0, safeHd - abs(p.z - rf.z));
                const dxOut = max(0, rf.hw + RADIUS - abs(p.x - rf.x));
                if (abs(p.x - rf.x) >= rf.hw - 0.02 || dxOut < dzOut) {
                  p.x = rf.x + (p.x < rf.x ? -1 : 1) * (rf.hw + RADIUS);
                } else {
                  const sgn = p.z < rf.z ? -1 : 1;
                  p.z = rf.z + sgn * (safeHd + 0.002);
                }
              }
            }
          } else if (rf.type === 'slab') {
            if (p.y >= rf.base - 0.1 && rf.top > ledge + (p.ground ? 0.08 : 0)) pushOut(p, rf.x, rf.z, rf.hw, rf.hd);
          } else {
            const top = roofTopAt(b, p.x, p.z);
            if (top !== null && top > ledge + (p.ground && p.y >= rf.base - 0.1 ? 0.08 : 0)) {
              const rx = p.x - rf.x,
                rz = p.z - rf.z,
                rd = hypot(rx, rz) || 1;
              if (rd < rf.r + RADIUS) {
                const want = max(0, rf.r * (1 - (max(0, p.y - rf.base) / max(0.01, rf.top - rf.base)) * (1 - rf.rTop / rf.r))) + RADIUS;
                if (rd < want) {
                  p.x = rf.x + (rx / rd) * want;
                  p.z = rf.z + (rz / rd) * want;
                }
              }
            }
          }
        }
      }
      for (const v of vehicles) {
        const k = kindOf(v);
        if (abs(p.x - v.x) < k.d + 1 && abs(p.z - v.z) < k.d + 1 && p.y + size > v.y)
          pushCar(p, v, k);
        if (popped(v)) pushTurret(p, v);
      }
    }
    let floor = height(p.x, p.z),
      ceiling = Infinity;
    for (const b of nearby(p.x, p.z)) {
      if (b.fallen) continue;
      if (b.kind === 'rock') {
        // Sobre una roca se pisa su superficie, no la tapa de la caja.
        const top = overlaps(p.x - b.x, p.z - b.z, b.w / 2, b.d / 2) ? rockTop(b, p.x, p.z) : null;
        if (top !== null && top <= ledge) floor = max(floor, top);
      } else if (overlaps(p.x - b.x, p.z - b.z, b.w / 2, b.d / 2)) {
        if (b.y + b.h <= ledge) floor = max(floor, b.y + b.h);
        if (b.y >= p.y + size) ceiling = min(ceiling, b.y - size);
      }
      const ch = chimneyOf(b);
      if (ch && overlaps(p.x - ch.x, p.z - ch.z, ch.w / 2, ch.d / 2) && ch.y + ch.h <= ledge)
        floor = max(floor, ch.y + ch.h);
      const cap = chimneyCapOf(b);
      if (cap && overlaps(p.x - cap.x, p.z - cap.z, cap.w / 2, cap.d / 2) && cap.y + cap.h <= ledge)
        floor = max(floor, cap.y + cap.h);
      const rf = roofOf(b);
      if (rf) {
        if ((rf.type === 'gable' || rf.type === 'slab') && overlaps(p.x - rf.x, p.z - rf.z, rf.hw, rf.hd)) {
          if (rf.base >= p.y + size) ceiling = min(ceiling, rf.base - size);
          const cz = min(rf.hd, abs(p.z - rf.z));
          const top = rf.type === 'slab' ? rf.top : rf.base + (rf.top - rf.base) * (1 - cz / rf.hd);
          if (top <= ledge + 0.08 && p.y >= (rf.eave ?? rf.base) - 0.35) floor = max(floor, top);
        } else {
          const top = roofTopAt(b, p.x, p.z);
          if (top !== null && top <= ledge + 0.08 && p.y >= (rf.eave ?? rf.base) - 0.35)
            floor = max(floor, top);
        }
      }
    }
    p.vy = (p.vy || 0) - 11.5 * amount;
    p.y += p.vy * amount;
    if (p.y > ceiling) {
      p.y = ceiling;
      p.vy = 0;
    }
    p.ground = p.y <= floor + (p.ground ? STEP : 0);
    if (p.ground) {
      p.y = floor;
      p.fell = max(p.fell || 0, -p.vy);
      p.vy = 0;
    }
  }
  return p;
}

// Prueba de ejes separadores entre la huella girada del jeep y otra caja.
function boxOverlap(x, z, c, s, w, d, bc = 1, bs = 0, W = JEEP_W, D = JEEP_D) {
  const parallel = abs(c * bc + s * bs),
    cross = abs(c * bs - s * bc);
  return (
    abs(x * c - z * s) < W + w * parallel + d * cross &&
    abs(x * s + z * c) < D + w * cross + d * parallel &&
    abs(x * bc - z * bs) < w + W * parallel + D * cross &&
    abs(x * bs + z * bc) < d + W * cross + D * parallel
  );
}
// ¿La roca, con su forma real, queda dentro de la huella del vehículo más alta que el paragolpes?
function rockBlocks(b, x, z, c, s, k, y, climb = 0.38) {
  const lim = y + climb;
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) {
      const lx = j * k.w,
        lz = i * k.d * 0.5;
      const t = rockTop(b, x + lx * c + lz * s, z - lx * s + lz * c);
      if (t !== null && t > lim) return true;
    }
  // El centro de una roca chica puede quedar entre los puntos de muestra.
  const rx = (b.x - x) * c - (b.z - z) * s,
    rz = (b.x - x) * s + (b.z - z) * c;
  if (abs(rx) < k.w && abs(rz) < k.d) {
    const t = rockTop(b, b.x, b.z);
    if (t !== null && t > lim) return true;
  }
  return false;
}
// ¿Se puede subir a este vehículo? A los propios, y a los del otro bando que quedaron vacíos lejos de su base.
export const mayBoard = (p, v) => v.team === p.team || (v.seats.every((s) => s === null) && !inBase(v, v.team, BASE_RADIUS + 6));
export function clearVehicle(v, x, z, yaw, vehicles = []) {
  const c = cos(yaw),
    s = sin(yaw),
    k = kindOf(v);
  if (
    abs(x) + abs(c) * k.w + abs(s) * k.d > bounds.x ||
    abs(z) + abs(c) * k.d + abs(s) * k.w > bounds.z ||
    inBase({ x, z }, 1 - v.team, BASE_RADIUS + 2.5)
  )
    return false;
  // En el agua solo puede moverse hacia donde es menos honda.
  if (coast && depthAt(x, z) > FORD && depthAt(x, z) >= depthAt(v.x, v.z)) return false;
  const y = height(x, z);
  for (const b of nearby(x, z)) {
    if (b.fallen) continue;
    if (b.kind === 'fence' || (v.kind === 1 && (b.kind === 'tree' || b.soft))) continue;
    if (b.y + b.h > y + (v.kind === 1 ? 0.5 : 0.21) && b.y < y + k.h + 0.67 && boxOverlap(x - b.x, z - b.z, c, s, b.w / 2, b.d / 2, 1, 0, k.w, k.d))
      if (b.kind !== 'rock' || rockBlocks(b, x, z, c, s, k, y, v.kind === 1 ? 0.95 : 0.38)) return false;
  }
  for (const b of vehicles) {
    if (b.id === v.id || abs(x - b.x) > 9 || abs(z - b.z) > 9) continue;
    const o = kindOf(b);
    if (boxOverlap(x - b.x, z - b.z, c, s, o.w, o.d, cos(b.yaw), sin(b.yaw), k.w, k.d)) return false;
  }
  return true;
}
// Tumba árboles que toca un vehículo pesado en movimiento; devuelve los recién caídos.
// Aplica resistencia real según el grosor del tronco y el peso del vehículo.
// Lo recién tumbado, para que la página le ponga sonido una sola vez.
export const felled = [];
// Los alambrados y cercos los tumba cualquier vehículo, casi sin frenar.
export function knockTrees(v, applyResistance = false) {
  if (abs(v.speed || 0) < 0.5 && abs(v.steer || 0) < 0.05) return [];
  const c = cos(v.yaw),
    s = sin(v.yaw),
    k = kindOf(v),
    light = lightArmor(v),
    out = [];
  for (const b of nearby(v.x, v.z)) {
    if (b.fallen || !(b.kind === 'fence' || (v.kind === 1 && (b.kind === 'tree' || b.soft)))) continue;
    if (boxOverlap(v.x - b.x, v.z - b.z, c, s, b.w / 2 + 0.25, b.d / 2 + 0.25, 1, 0, k.w, k.d)) {
      b.fallen = true;
      b.fallYaw = Math.atan2(b.x - v.x, b.z - v.z);
      out.push(b);
      if (felled.length < 40) felled.push(b);
      if (b.soft) {
        // Cajones, bolsas, tapias bajas, tambores: los aplasta y sigue. La piedra frena un poco más.
        for (const o of b.soft) o.fallen = true;
        const spd = abs(v.speed || 0),
          keep = b.kind === 'wall' || b.kind === 'concrete' || b.kind === 'metalbox' ? 0.78 : 0.9;
        if (applyResistance) v.speed = Math.sign(v.speed || 0) * max(min(spd, 1.8), spd * keep);
      } else if (b.kind === 'fence') {
        if (applyResistance) v.speed = (v.speed || 0) * (v.kind === 1 ? 0.985 : 0.93);
      } else if (applyResistance) {
        const thick = clamp(((b.w + b.d) * 0.5) / 0.8, 0.7, 1.6);
        const keep = light ? clamp(0.64 - 0.1 * (thick - 1), 0.5, 0.72) : clamp(0.76 - 0.08 * (thick - 1), 0.62, 0.8);
        const cut = (light ? 0.85 : 0.55) * thick;
        const spd = abs(v.speed || 0);
        if (spd > 0.05) v.speed = Math.sign(v.speed) * max(0, spd * keep - cut);
        v.treeDrag = max(v.treeDrag || 0, 0.28 + 0.12 * thick);
      }
    }
  }
  return out;
}

// Freno de mano (input.hand): traba las ruedas traseras. Frena por arrastre, el motor deja de
// empujar y, si se dobla con velocidad, la cola se suelta: el casco gira más de lo que gira el
// rumbo y el vehículo cruza de costado. slip es el ángulo entre hacia dónde apunta y hacia dónde
// va; al soltar el freno las ruedas recuperan agarre y el derrape se endereza solo.
export const HAND = { jeep: { drag: 6.8, grip: 3, turn: 1.35, lag: 0.72 }, quad: { drag: 8, grip: 3.6, turn: 1.2, lag: 0.75 }, armor: 9 };
// Del centro al eje trasero (en el camión, al medio de sus dos ejes de atrás).
const REAR = { quad: 0.71, jeep: 1.4, truck: 1.575, cargo: 2.1 };
export function stepVehicle(v, input, dt, vehicles = []) {
  if (v.hp <= 0 || dt <= 0) return v;
  if (v.kind === 1) return stepArmor(v, input, dt, vehicles);
  const f = clamp(input.f || 0, -1, 1),
    want = clamp(input.s || 0, -1, 1),
    hand = !!input.hand;
  v.hand = hand;
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    slice = dt / n;
  for (let i = 0; i < n; ++i) {
    // El volante gira hacia lo pedido de forma gradual y vuelve solo al centro.
    const steer = v.steer || 0,
      rate = (want && want * steer >= 0 ? 3.2 : 5.5) * slice;
    v.steer = abs(want - steer) <= rate ? want : steer + Math.sign(want - steer) * rate;
    const qd = isQuad(v),
      tk = isTruck(v),
      cg = isCargo(v),
      heavy = cg ? 1 - 0.0022 * (v.load || 0) : 1, // cargado sale más pesado
      hb = qd ? HAND.quad : HAND.jeep;
    const s = abs(v.speed),
      slip = v.slip || 0,
      // De costado las cubiertas raspan y comen velocidad.
      scrub = slip ? 7 * abs(sin(slip)) : 0;
    if (hand) {
      // Ruedas traseras trabadas: frena por arrastre (algo menos que el freno de pie, que suma)
      // y el acelerador no tracciona.
      const pedal = f && f * v.speed < 0 ? abs(f) * (qd ? 18 : 14) * 0.6 : 0;
      v.speed = Math.sign(v.speed) * max(0, s - slice * (hb.drag + pedal + scrub));
    } else if (f && f * v.speed < 0) v.speed += f * slice * (qd ? 18 : 14); // freno
    else if (f > 0) v.speed = min(qd ? 32 : tk ? 27.5 : cg ? 23 : 25, v.speed + f * slice * ((qd ? 13.5 : tk ? 9.4 : cg ? 7.6 * heavy : 9) - 0.2 * s)); // empuje
    else if (f < 0) v.speed = max(qd ? -9 : -7.5, v.speed + f * slice * (qd ? 6 : 4.5));
    else v.speed = Math.sign(v.speed) * max(0, s - slice * ((qd ? 2.2 : 1.6) + 0.05 * s)); // freno motor y rodadura
    if (scrub && !hand) v.speed = Math.sign(v.speed) * max(0, abs(v.speed) - slice * scrub);
    if (abs(v.speed) < 0.001) {
      v.speed = 0;
      v.slip = 0;
      break;
    }
    // Modelo de bicicleta: distancia entre ejes más corta y ágil en el cuatriciclo. Con la cola
    // suelta el volante muerde mucho más a alta velocidad.
    const angle = hand
      ? (v.steer * (qd ? 0.68 : 0.6)) / (1 + (qd ? 0.07 : 0.04) * s)
      : (v.steer * (qd ? 0.68 : 0.6)) / (1 + 0.06 * s + 0.006 * s * s);
    const turn = ((v.speed * Math.tan(angle)) / (qd ? 1.65 : tk ? 3.15 : cg ? 3.7 : 2.8)) * slice * (hand ? hb.turn : 1);
    let moved = 0;
    if (turn) {
      // Gira sobre el eje de atrás, que es el que no dobla: la trompa barre para el costado y la cola sigue
      // la huella. Con las ruedas de atrás trabadas pivotea casi sobre el medio.
      const yaw = v.yaw - turn,
        back = REAR[qd ? 'quad' : tk ? 'truck' : cg ? 'cargo' : 'jeep'] * (hand ? 0.25 : 1),
        px = v.x - back * (sin(yaw) - sin(v.yaw)),
        pz = v.z - back * (cos(yaw) - cos(v.yaw));
      if (clearVehicle(v, px, pz, yaw, vehicles)) (v.x = px), (v.z = pz), (v.yaw = yaw), (moved = turn);
      else if (clearVehicle(v, v.x, v.z, yaw, vehicles)) (v.yaw = yaw), (moved = turn);
    }
    // Derrape: el rumbo se queda atrás del casco mientras las ruedas traseras no agarran.
    let sl = v.slip || 0;
    if (hand && s > 2.5) sl += moved * hb.lag;
    sl *= Math.exp(-slice * (hand ? 0.8 : hb.grip + (s < 4 ? 8 : 0)));
    if (!hand && abs(sl) < 0.006) sl = 0;
    // Pasado el costado (más de 90°) el vehículo ya va de culata: se sigue de reversa.
    if (abs(sl) > Math.PI / 2) {
      sl -= Math.sign(sl) * Math.PI;
      v.speed = -v.speed;
    }
    v.slip = sl;
    const dir = v.yaw + v.slip;
    const x = v.x - sin(dir) * v.speed * slice,
      z = v.z - cos(dir) * v.speed * slice;
    if (!clearVehicle(v, x, z, v.yaw, vehicles)) {
      v.speed = 0;
      v.slip = 0;
      break;
    }
    v.x = x;
    v.z = z;
    v.y = height(x, z);
    knockTrees(v, true);
  }
  return v;
}

// ---------- Granadas ----------
const EXACT = new Set(['rock', 'tree', 'radio', 'mast', 'pole', 'hay', 'silo', 'mill']);
function bounceAt(g, hit, R) {
  const [nx, ny, nz] = hit.n;
  g.bounced = (g.bounced || 0) + 1;
  g.x = hit.x + nx * (R + 1e-3);
  g.y = hit.y + ny * (R + 1e-3);
  g.z = hit.z + nz * (R + 1e-3);
  const dot = g.vx * nx + g.vy * ny + g.vz * nz;
  if (dot < 0) {
    const floor = ny > 0.6,
      rest = floor ? 0.3 : 0.35;
    g.vx -= (1 + rest) * dot * nx;
    g.vy -= (1 + rest) * dot * ny;
    g.vz -= (1 + rest) * dot * nz;
    g.vx *= floor ? 0.68 : 0.8;
    g.vz *= floor ? 0.68 : 0.8;
    if (floor && abs(g.vy) < 0.5) g.vy = 0;
  }
}
export const GRENADE = { fuse: 3, radius: 8.5, damage: 125, carVsRadius: 6, carDamage: 230, max: 2, speed: 15.5 };
// Rebote exacto contra una caja alineada (entrada continua por losas; si ya estaba dentro, sale por la cara más cercana).
function bounceBox(g, ox, oy, oz, b, R) {
  const minX = b.x - b.w / 2 - R, maxX = b.x + b.w / 2 + R;
  const minY = b.y - R, maxY = b.y + b.h + R;
  const minZ = b.z - b.d / 2 - R, maxZ = b.z + b.d / 2 + R;
  const dx = g.x - ox, dy = g.y - oy, dz = g.z - oz;
  // Prueba de segmento continuo contra la AABB expandida.
  let t0 = 0, t1 = 1, nx = 0, ny = 0, nz = 0;
  const axes = [
    [ox, dx, minX, maxX, -1, 0, 0],
    [oy, dy, minY, maxY, 0, -1, 0],
    [oz, dz, minZ, maxZ, 0, 0, -1],
  ];
  for (const [o, d, lo, hi, ax, ay, az] of axes) {
    if (abs(d) < 1e-8) {
      if (o < lo || o > hi) return false;
    } else {
      let a = (lo - o) / d, c = (hi - o) / d, sgn = 1;
      if (a > c) { const tmp = a; a = c; c = tmp; sgn = -1; }
      if (a > t0) { t0 = a; nx = ax * sgn; ny = ay * sgn; nz = az * sgn; }
      if (c < t1) t1 = c;
      if (t0 > t1) return false;
    }
  }
  g.bounced = (g.bounced || 0) + 1;
  if (t0 > 0 && (nx || ny || nz)) {
    g.x = ox + dx * t0 + nx * 1e-4;
    g.y = oy + dy * t0 + ny * 1e-4;
    g.z = oz + dz * t0 + nz * 1e-4;
    const dot = g.vx * nx + g.vy * ny + g.vz * nz;
    if (dot < 0) {
      const rest = ny !== 0 ? 0.3 : 0.35;
      g.vx -= (1 + rest) * dot * nx;
      g.vy -= (1 + rest) * dot * ny;
      g.vz -= (1 + rest) * dot * nz;
      if (ny !== 0) { g.vx *= 0.68; g.vz *= 0.68; }
      else { g.vx *= 0.8; g.vz *= 0.8; }
      if (ny > 0 && abs(g.vy) < 0.5) g.vy = 0;
    }
    return true;
  }
  // Si el origen ya estaba dentro de la caja: expulsar por la cara más cercana.
  const pen = [
    [g.x - minX, -1, 0, 0, minX - 1e-4],
    [maxX - g.x, 1, 0, 0, maxX + 1e-4],
    [g.y - minY, 0, -1, 0, minY - 1e-4],
    [maxY - g.y, 0, 1, 0, maxY + 1e-4],
    [g.z - minZ, 0, 0, -1, minZ - 1e-4],
    [maxZ - g.z, 0, 0, 1, maxZ + 1e-4],
  ];
  let best = pen[0];
  for (let i = 1; i < pen.length; i++) if (pen[i][0] < best[0]) best = pen[i];
  const [, bx, by, bz, edge] = best;
  if (bx) g.x = edge;
  else if (by) g.y = edge;
  else g.z = edge;
  const dot = g.vx * bx + g.vy * by + g.vz * bz;
  if (dot < 0) {
    const rest = by !== 0 ? 0.3 : 0.35;
    g.vx -= (1 + rest) * dot * bx;
    g.vy -= (1 + rest) * dot * by;
    g.vz -= (1 + rest) * dot * bz;
    if (by > 0 && abs(g.vy) < 0.5) g.vy = 0;
  }
  return true;
}
function bounceVehicle(g, ox, oy, oz, v, R) {
  if (v.hp <= 0) return false;
  const k = kindOf(v),
    reach = max(k.w, k.d) + 1.5;
  if (abs(g.x - v.x) > reach && abs(ox - v.x) > reach) return false;
  if (abs(g.z - v.z) > reach && abs(oz - v.z) > reach) return false;
  const c = cos(v.yaw), s = sin(v.yaw);
  const toLocal = (wx, wy, wz) => {
    const rx = wx - v.x, rz = wz - v.z;
    return { x: rx * c - rz * s, y: wy - v.y, z: rx * s + rz * c };
  };
  const lo = toLocal(ox, oy, oz), lc = toLocal(g.x, g.y, g.z);
  const lv = { x: g.vx * c - g.vz * s, y: g.vy, z: g.vx * s + g.vz * c };
  const tmp = { x: lc.x, y: lc.y, z: lc.z, vx: lv.x, vy: lv.y, vz: lv.z, bounced: g.bounced || 0 };
  const boxes = isQuad(v) ? QUAD_BODY.map(([x, z, w, d, h]) => ({ x, y: 0, z, w: w * 2, h, d: d * 2 })) : [{ x: 0, y: 0, z: 0, w: k.w * 2, h: k.h, d: k.d * 2 }];
  if (!boxes.some((b) => bounceBox(tmp, lo.x, lo.y, lo.z, b, R))) return false;
  g.x = v.x + tmp.x * c + tmp.z * s;
  g.y = v.y + tmp.y;
  g.z = v.z - tmp.x * s + tmp.z * c;
  g.vx = tmp.vx * c + tmp.vz * s;
  g.vy = tmp.vy;
  g.vz = -tmp.vx * s + tmp.vz * c;
  g.bounced = tmp.bounced;
  return true;
}
// Rebota en el terreno, cajas del mapa y vehículos, con fricción. y es el centro de la granada.
export function stepGrenade(g, dt, vehicles = []) {
  const R = 0.05,
    n = max(1, Math.ceil(dt / (DT / 4))),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    g.vy -= 9.8 * h;
    const ox = g.x,
      oy = g.y,
      oz = g.z;
    g.x += g.vx * h;
    g.y += g.vy * h;
    g.z += g.vz * h;
    for (const b of nearby(g.x, g.z)) {
      if (b.fallen || b.kind === 'fence') continue;
      // Formas curvas o caladas: rebote contra lo que se ve, no contra la caja.
      if (EXACT.has(b.kind)) {
        const hit = segmentHit(b, ox, oy, oz, g.x, g.y, g.z);
        if (hit) bounceAt(g, hit, R);
        continue;
      }
      const ch = chimneyOf(b);
      if (ch && bounceBox(g, ox, oy, oz, ch, R)) continue;
      const cap = chimneyCapOf(b);
      if (cap && bounceBox(g, ox, oy, oz, cap, R)) continue;
      const top = roofTopAt(b, g.x, g.z);
      const rf = top !== null ? roofOf(b) : null;
      if (top !== null && g.y - R < top && g.y + R >= rf.base) {
        g.bounced = (g.bounced || 0) + 1;
        if (oy <= rf.base + 1e-6) {
          // Golpe desde abajo del alero: rebota hacia abajo, no salta arriba del techo.
          g.y = rf.base - R;
          g.vy = -abs(g.vy) * 0.35;
          g.vx *= 0.7;
          g.vz *= 0.7;
          continue;
        }
        g.y = top + R;
        let nx = 0, ny = 1, nz = 0;
        if (rf.type === 'gable') {
          const slope = (rf.top - rf.base) / rf.hd;
          nz = (g.z >= rf.z ? 1 : -1) * slope;
        } else if (rf.type === 'cone') {
          const dx = g.x - rf.x, dz = g.z - rf.z, dl = hypot(dx, dz) || 1;
          const slope = (rf.top - rf.base) / max(0.01, rf.r - rf.rTop);
          nx = (dx / dl) * slope;
          nz = (dz / dl) * slope;
        }
        const nl = hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        const dot = g.vx * nx + g.vy * ny + g.vz * nz;
        if (dot < 0) {
          g.vx = (g.vx - 1.3 * dot * nx) * 0.72;
          g.vy = g.vy - 1.3 * dot * ny;
          g.vz = (g.vz - 1.3 * dot * nz) * 0.72;
          if (abs(g.vy) < 0.5) g.vy = 0;
        }
        continue;
      }
      bounceBox(g, ox, oy, oz, b, R);
    }
    for (const v of vehicles) bounceVehicle(g, ox, oy, oz, v, R);
    const floor = height(g.x, g.z) + R;
    if (g.y < floor) {
      const k = 0.4,
        nx = height(g.x - k, g.z) - height(g.x + k, g.z),
        ny = 2 * k,
        nz = height(g.x, g.z - k) - height(g.x, g.z + k),
        l = hypot(nx, ny, nz);
      const ux = nx / l,
        uy = ny / l,
        uz = nz / l,
        dot = g.vx * ux + g.vy * uy + g.vz * uz;
      if (dot < 0) {
        if (dot < -1.5) g.bounced = (g.bounced || 0) + 1;
        // Rebote con poca energía y fricción en la tangente.
        g.vx = (g.vx - (1 + 0.3) * dot * ux) * 0.7;
        g.vy = g.vy - (1 + 0.3) * dot * uy;
        g.vz = (g.vz - (1 + 0.3) * dot * uz) * 0.7;
        if (abs(g.vy) < 0.6) g.vy = 0;
      }
      g.y = floor;
    }
    g.x = clamp(g.x, -bounds.x + 1, bounds.x - 1);
    g.z = clamp(g.z, -bounds.z + 1, bounds.z - 1);
  }
  return g;
}

// Blindado de orugas: pesado, acelera despacio, frena fuerte y gira sobre su eje.
const NUDGE = [0.06, 0.16].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [cos((i * Math.PI) / 4) * r, sin((i * Math.PI) / 4) * r]));
function stepArmor(v, input, dt, vehicles) {
  const f = clamp(input.f || 0, -1, 1),
    want = clamp(input.s || 0, -1, 1);
  v.hand = !!input.hand;
  const n = max(1, Math.ceil(dt / DT - 1e-7)),
    slice = dt / n;
  for (let i = 0; i < n; ++i) {
    const steer = v.steer || 0,
      rate = (want && want * steer >= 0 ? 2.4 : 4) * slice;
    v.steer = abs(want - steer) <= rate ? want : steer + Math.sign(want - steer) * rate;
    const s = abs(v.speed);
    // Freno de mano: orugas trabadas, se clava sin girar y el motor no empuja.
    if (input.hand) v.speed = Math.sign(v.speed) * max(0, s - slice * HAND.armor);
    else if (f && f * v.speed < 0) v.speed += f * slice * 10;
    else if (f > 0) v.speed = min(lightArmor(v)?18:13, v.speed + f * slice * ((lightArmor(v)?5.4:3.8) - 0.2 * s));
    else if (f < 0) v.speed = max(-5, v.speed + f * slice * 2.6);
    else v.speed = Math.sign(v.speed) * max(0, s - slice * (2.4 + 0.12 * s));
    if (v.treeDrag > 0) {
      v.treeDrag = max(0, v.treeDrag - slice);
      const sd = abs(v.speed);
      if (sd > 0.05) v.speed = Math.sign(v.speed) * max(0, sd - slice * (3.2 + 0.35 * sd));
    }
    if (abs(v.speed) < 0.001) v.speed = 0;
    // Las orugas giran el casco aun quieto; en marcha atrás el giro se invierte.
    const turn = input.hand ? 0 : v.steer * slice * (0.82 - 0.03 * abs(v.speed)) * (v.speed < -0.2 ? -1 : 1);
    if (turn) {
      if (clearVehicle(v, v.x, v.z, v.yaw - turn, vehicles)) v.yaw -= turn;
      else
        // Una esquina contra algo firme: se corre un poco al costado y termina de girar.
        for (const [ox, oz] of NUDGE) {
          if (!clearVehicle(v, v.x + ox, v.z + oz, v.yaw - turn, vehicles)) continue;
          (v.x += ox), (v.z += oz), (v.yaw -= turn), (v.y = height(v.x, v.z));
          break;
        }
      knockTrees(v, false);
    }
    if (!v.speed) continue;
    let x = v.x - sin(v.yaw) * v.speed * slice,
      z = v.z - cos(v.yaw) * v.speed * slice;
    if (!clearVehicle(v, x, z, v.yaw, vehicles)) {
      // De refilón contra una casa o una roca: resbala a lo largo en vez de clavarse.
      const ax = abs(x - v.x),
        az = abs(z - v.z),
        alongX = ax >= az;
      const step = Math.max(ax, az),
        share = step / (hypot(ax, az) || 1);
      if (share > 0.45 && share < 0.9999 && clearVehicle(v, alongX ? x : v.x, alongX ? v.z : z, v.yaw, vehicles)) alongX ? (z = v.z) : (x = v.x);
      else if (share < 0.9999 && clearVehicle(v, alongX ? v.x : x, alongX ? z : v.z, v.yaw, vehicles)) alongX ? (x = v.x) : (z = v.z);
      else {
        v.speed = 0;
        continue;
      }
      v.speed *= 1 - 2.2 * slice;
    }
    v.x = x;
    v.z = z;
    v.y = height(x, z);
    knockTrees(v, true);
  }
  return v;
}
// La torreta sigue la mira del conductor con giro pesado. ty es relativo al casco.
export function aimTurret(v, yaw, pitch, dt) {
  const want = Math.atan2(sin(yaw - v.yaw), cos(yaw - v.yaw)),
    d = Math.atan2(sin(want - (v.ty || 0)), cos(want - (v.ty || 0)));
  v.ty = (v.ty || 0) + clamp(d, -1.05 * dt, 1.05 * dt);
  v.ty = Math.atan2(sin(v.ty), cos(v.ty));
  const p = clamp(pitch, -0.14, 0.36);
  v.tp = (v.tp || 0) + clamp(p - (v.tp || 0), -0.6 * dt, 0.6 * dt);
  return v;
}
