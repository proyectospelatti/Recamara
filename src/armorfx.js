// Impactos del cañón contra el blindaje: lo que se ve y se oye en cada resultado.
// Rebote: chispazo, el proyectil sale desviado con su trazador y el chirrido que se aleja.
// Sin perforar: golpe sordo, chispas y polvo de la chapa. Perforación: fogonazo, esquirlas
// que salen del agujero y el chasquido del metal que cede. El aviso en pantalla dice placa,
// ángulo y espesor efectivo a quien disparó y a quien recibió.
import * as T from 'three';
import * as audio from './sound.js';
import { note } from './hud.js';
import { PLATES, RICOCHET, PIERCED } from './penetration.js';
import rebote1 from './sonidos/rebote-1.mp3';
import rebote2 from './sonidos/rebote-2.mp3';
import noPenetra from './sonidos/blindaje-no-penetra.mp3';
import penetra from './sonidos/blindaje-penetra.mp3';

const { random } = Math;
const rnd = (a, b) => a + random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const GLOW = 0,
  SMOKE = 1,
  STREAK = 2,
  STAR = 3;

const sounds = {
  ricochet: [audio.loadClip(rebote1), audio.loadClip(rebote2)],
  blocked: audio.loadClip(noPenetra),
  pierced: audio.loadClip(penetra),
};
let lastRicochet = -1;

function cone(dir, spread) {
  return dir
    .clone()
    .add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(spread))
    .normalize();
}

// fx: el sistema de partículas del juego. who(): { id, car } para saber si el tiro es propio o
// si va uno adentro del tanque golpeado.
export function armorEffects(fx, who) {
  const { glow, dust } = fx.debug,
    many = fx.many;

  function sparks(p, dir, count, speed, spread) {
    for (let i = 0; i < many(count); i++)
      glow.add({ pos: p, vel: cone(dir, spread).multiplyScalar(rnd(speed * 0.4, speed)), life: rnd(0.25, 0.7), size: [0.04, 0.022], stretch: 0.5, color: random() < 0.5 ? 0xffd08a : 0xffb060, frame: STREAK, grav: 9.8, bounce: 0.35, cool: 1, drag: 0.5 });
  }

  function ricochet(p, dir, a) {
    const out = V(a.rx, a.ry, a.rz).normalize();
    fx.flash(p, 260, 0.12);
    glow.add({ pos: p, life: 0.1, size: [0.8, 2.2], color: 0xfff0c8, alpha: 1, frame: STAR, curve: 0.8 });
    glow.add({ pos: p, life: 0.16, size: [1.2, 2.8], color: 0xffa040, alpha: 0.7, frame: GLOW });
    // Chispas que siguen al proyectil desviado
    sparks(p, out, 26, 30, 0.45);
    // El proyectil sigue con su trazador por donde salió
    const len = rnd(140, 220),
      speed = 330;
    glow.add({ pos: p.clone().addScaledVector(out, 2), vel: out.clone().multiplyScalar(speed), dir: out, life: len / speed, size: [0.07, 0.07], stretch: 2.6, color: 0xffcf80, alpha: 1, frame: STREAK, curve: 0.2, grav: 3 });
    dust.add({ pos: p, vel: out.clone().multiplyScalar(1.5), life: 1.2, size: [0.3, 1.4], color: 0x6e6a62, alpha: 0.4, frame: SMOKE, drag: 2.2 });
    let i = random() < 0.5 ? 0 : 1;
    if (i === lastRicochet && random() < 0.7) i = 1 - i;
    lastRicochet = i;
    return { clip: sounds.ricochet[i], vol: 1.15, ref: 26 };
  }

  function blocked(p, dir) {
    fx.flash(p, 420, 0.16);
    glow.add({ pos: p, life: 0.14, size: [1.4, 3.4], color: 0xfff0c8, alpha: 1, frame: STAR, curve: 1.2 });
    const back = dir.clone().negate();
    sparks(p, back, 34, 20, 0.9);
    // Pintura y polvo que se desprenden de la chapa
    for (let i = 0; i < many(6); i++)
      dust.add({ pos: p, vel: cone(back, 0.8).multiplyScalar(rnd(1, 3)), life: rnd(1.2, 2.2), size: [0.3, rnd(1.4, 2.2)], color: random() < 0.5 ? 0x5b564d : 0x8c7a5d, alpha: 0.5, frame: SMOKE, drag: 2, spin: rnd(-1, 1), fadeIn: 0.04 });
    return { clip: sounds.blocked, vol: 1.2, ref: 24 };
  }

  function pierced(p, dir) {
    fx.flash(p, 520, 0.2);
    glow.add({ pos: p, life: 0.12, size: [1.2, 3.8], color: 0xffffff, alpha: 1, frame: STAR, curve: 1 });
    glow.add({ pos: p, life: 0.22, size: [1, 3], color: 0xff8a2a, alpha: 0.8, frame: GLOW, curve: 1.3 });
    // Esquirlas al rojo que salen hacia atrás del agujero y por el otro lado
    sparks(p, dir.clone().negate(), 18, 16, 0.7);
    sparks(p.clone().addScaledVector(dir, 1.2), dir, 30, 26, 0.5);
    // Humo negro que empieza a salir del agujero
    for (let i = 0; i < many(8); i++)
      dust.add({ pos: p, delay: rnd(0, 0.5), vel: V(rnd(-0.4, 0.4), rnd(1, 2.4), rnd(-0.4, 0.4)), life: rnd(2, 3.4), size: [0.3, rnd(1.6, 2.6)], color: 0x24211e, alpha: 0.55, frame: SMOKE, drag: 1, spin: rnd(-0.6, 0.6), fadeIn: 0.1 });
    return { clip: sounds.pierced, vol: 1.25, ref: 24 };
  }

  // a: el aviso 'plate' del servidor, que llega cuando el proyectil alcanza la chapa.
  return (a) => {
    const p = V(a.x, a.y, a.z),
      dir = V(a.dx ?? 0, a.dy ?? 0, a.dz ?? 1).normalize();
    const { id, car } = who();
    if (a.res === undefined) a.res = a.penetrated ? PIERCED : RICOCHET;
    const inside = car && car.id === a.target,
      s = a.res === RICOCHET ? ricochet(p, dir, a) : a.res === PIERCED ? pierced(p, dir) : blocked(p, dir);
    // Adentro del tanque golpeado suena encima, sin viaje; afuera, desde el punto del impacto.
    audio.playClip(s.clip, inside ? null : { x: p.x, y: p.y, z: p.z }, s.vol * (inside ? 0.95 : 1) * rnd(0.94, 1.04), rnd(0.95, 1.04), s.ref, { wet: inside ? 0.05 : 0.22 });
    // Aviso: a quien disparó, qué pasó y dónde; a la tripulación, que le dieron.
    const plate = PLATES[a.plate]?.name ?? a.zone ?? '';
    const what = a.res === RICOCHET ? 'REBOTE' : a.res === PIERCED ? (a.ammo ? 'MUNICIÓN DETONADA' : 'PENETRACIÓN') : 'NO PENETRÓ';
    if (inside) note(a.res === RICOCHET ? 'REBOTÓ EN EL BLINDAJE  ·  ' + plate : a.res === PIERCED ? '¡NOS PERFORARON!  ·  ' + plate : 'IMPACTO EN EL BLINDAJE  ·  ' + plate);
    else if (a.id === id)
      note(what + '  ·  ' + plate + '  ·  ' + a.angle + '°  ·  ' + a.eff + ' / ' + a.pen + ' mm');
  };
}
