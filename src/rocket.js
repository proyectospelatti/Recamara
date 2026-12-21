// Cohete del lanzacohetes LC-90 en el cliente: el cohete que vuela con su llama y su estela de
// humo, el chorro trasero al disparar, el silbido cuando pasa cerca y el ruido de recarga.
// El servidor decide adónde llega ('rocket': origen, punto final, segundos de vuelo y cómo
// termina); acá se dibuja ese mismo vuelo. La explosión es el aviso 'blast' del servidor y el
// golpe contra un blindado, el aviso 'plate' (armorfx.js).
import * as T from 'three';
import * as audio from './sound.js';
import { ROCKET } from './shared.js';
import { rocketModel } from './rocket-model.js';
import disparoMp3 from './sonidos/lanzacohetes/disparo.mp3';
import pasaMp3 from './sonidos/lanzacohetes/cohete-pasa.mp3';
import recargaMp3 from './sonidos/lanzacohetes/recarga.mp3';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const GLOW = 0,
  SMOKE = 1,
  STREAK = 2,
  STAR = 3;
const sounds = {
  fire: audio.loadClip(disparoMp3),
  pass: audio.loadClip(pasaMp3),
  reload: audio.loadClip(recargaMp3),
};

export function makeRockets(scene, fx) {
  const { glow, dust } = fx.debug,
    many = fx.many,
    model = rocketModel(),
    flying = [];

  // Recorrido del servidor: recta con caída. s: metros recorridos.
  const along = (r, s, out) =>
    out.set(r.o.x + r.d.x * s, r.o.y + r.d.y * s - r.drop * s * s, r.o.z + r.d.z * s);

  // m: aviso 'rocket'. start: de dónde sale lo que se ve (la boca del tubo en pantalla).
  function launch(m, start, own, cam) {
    const o = V(m.x, m.y, m.z),
      end = V(m.tx, m.ty, m.tz),
      flat = Math.max(1e-3, Math.hypot(end.x - o.x, end.z - o.z)),
      dy = end.y - o.y,
      drop = ROCKET.gravity / (2 * ROCKET.speed ** 2);
    // Metros recorridos según el servidor (punto final = origen + d·s - caída·s²) y dirección
    // inicial: se despejan juntos en unas pocas vueltas.
    let range = Math.max(0.5, end.distanceTo(o)),
      sin = 0;
    for (let k = 0; k < 4; k++) {
      sin = Math.max(-0.99, Math.min(0.99, (dy + drop * range * range) / range));
      range = flat / Math.sqrt(1 - sin * sin);
    }
    const cos = Math.sqrt(1 - sin * sin),
      d = V(((end.x - o.x) / flat) * cos, sin, ((end.z - o.z) / flat) * cos);
    const r = { o, d, drop, range, fly: Math.max(0.05, m.fly || range / ROCKET.speed), t: 0, mesh: model.clone(), start: start.clone(), offset: start.clone().sub(o), end: m.end | 0, passed: false, puff: 0, pos: start.clone(), prev: start.clone() };
    r.mesh.position.copy(start);
    // lookAt lleva el +Z del objeto hacia el punto: el modelo tiene la punta en -Z, así que se
    // mira hacia atrás para que la ojiva vaya adelante y la llama (+Z) quede detrás.
    r.mesh.lookAt(start.clone().sub(d));
    scene.add(r.mesh);
    flying.push(r);
    // Fogonazo adelante y chorro hacia atrás: la nube que levanta el disparo detrás del tirador.
    fx.flash(start, own ? 380 : 600, 0.16);
    glow.add({ pos: start.clone().addScaledVector(d, 0.3), life: 0.09, size: [0.6, 1.6], color: 0xfff0c8, alpha: 1, frame: STAR, curve: 0.9 });
    const back = start.clone().addScaledVector(d, -1.1),
      behind = d.clone().negate();
    glow.add({ pos: back, life: 0.14, size: [0.8, 2.6], color: 0xffb060, alpha: 0.85, frame: GLOW, curve: 1.2 });
    for (let i = 0; i < many(16); i++) {
      const v = behind.clone().add(V(rnd(-0.5, 0.5), rnd(-0.2, 0.45), rnd(-0.5, 0.5))).normalize().multiplyScalar(rnd(4, 13));
      dust.add({ pos: back.clone(), vel: v, life: rnd(1.6, 3.2), size: [0.4, rnd(2.2, 3.6)], color: Math.random() < 0.5 ? 0xb8ad97 : 0x8d8272, alpha: 0.55, frame: SMOKE, drag: 2.4, spin: rnd(-1, 1), fadeIn: 0.03 });
    }
    for (let i = 0; i < many(10); i++)
      glow.add({ pos: back.clone(), vel: behind.clone().add(V(rnd(-0.4, 0.4), rnd(-0.1, 0.4), rnd(-0.4, 0.4))).normalize().multiplyScalar(rnd(8, 20)), life: rnd(0.15, 0.4), size: [0.05, 0.02], stretch: 0.5, color: 0xffc070, frame: STREAK, grav: 6, cool: 1 });
    audio.playClip(sounds.fire, own ? null : { x: start.x, y: start.y, z: start.z }, own ? 1.05 : 1.3, rnd(0.97, 1.03), 30, { wet: own ? 0.12 : 0.3, priority: own });
    // ¿Pasa cerca de mi cabeza? El silbido llega a lo más fuerte justo al pasar (a los 0,5 s del audio).
    if (!own && cam) {
      const s = cam.position.clone().sub(o).dot(d);
      if (s > 10 && s < r.range + 4) {
        const near = along(r, s, V()),
          gap = near.distanceTo(cam.position);
        if (gap < 14) r.passAt = Math.max(0, s / ROCKET.speed - 0.5);
        r.passGap = gap;
      }
    }
    return r;
  }

  function update(dt, cam) {
    let brightest = null;
    for (let i = flying.length - 1; i >= 0; i--) {
      const r = flying[i];
      r.t += dt;
      if (r.passAt !== undefined && !r.passed && r.t >= r.passAt) {
        r.passed = true;
        const near = along(r, Math.min(r.range, (r.passAt + 0.5) * ROCKET.speed), V());
        audio.playClip(sounds.pass, { x: near.x, y: near.y, z: near.z }, 1.15 * (1 - r.passGap / 14) + 0.25, rnd(0.96, 1.04), 12, { wet: 0.12 });
      }
      const u = Math.min(1, r.t / r.fly);
      r.prev.copy(r.pos);
      // Sobre el recorrido del servidor, corrido al principio hasta la boca que se ve en pantalla.
      along(r, u * r.range, r.pos);
      r.pos.addScaledVector(r.offset, Math.max(0, 1 - u * 6));
      r.mesh.position.copy(r.pos);
      if (r.pos.distanceToSquared(r.prev) > 1e-6) r.mesh.lookAt(r.pos.clone().sub(r.pos.clone().sub(r.prev)));
      const flame = r.mesh.getObjectByName('flame');
      if (flame) flame.scale.set(1 + Math.random() * 0.4, 1, 0.7 + Math.random() * 0.7);
      // Estela: humo blanco grisáceo que queda en el aire y la llama del motor.
      const step = r.pos.distanceTo(r.prev);
      r.puff += step;
      // Una bocanada cada 2,4 m (más espaciadas en el celu, con menos partículas).
      const every = 2.4 / Math.max(0.3, many(20) / 20);
      while (r.puff > every) {
        r.puff -= every;
        const k = r.puff / Math.max(step, 1e-3),
          p = r.pos.clone().lerp(r.prev, Math.min(1, k));
        dust.add({ pos: p, vel: V(rnd(-0.25, 0.25), rnd(0.1, 0.5), rnd(-0.25, 0.25)), life: rnd(1.8, 2.8), size: [0.18, rnd(0.9, 1.5)], color: Math.random() < 0.6 ? 0xd9d4c8 : 0xb9b2a4, alpha: 0.45, frame: SMOKE, drag: 1.2, spin: rnd(-0.8, 0.8), fadeIn: 0.05 });
      }
      glow.add({ pos: r.pos.clone().add(r.mesh.getWorldDirection(V()).multiplyScalar(0.5)), life: 0.06, size: [0.35, 0.5], color: 0xffb860, alpha: 0.9, frame: GLOW });
      if (!brightest || r.pos.distanceToSquared(cam.position) < brightest.pos.distanceToSquared(cam.position)) brightest = r;
      if (u >= 1) {
        // Sin armar: golpe seco y polvo, sin explosión. Al estallar o rebotar se encargan los
        // avisos 'blast' y 'plate'.
        if (r.end === 2) {
          for (let j = 0; j < many(8); j++)
            dust.add({ pos: r.pos.clone(), vel: V(rnd(-2, 2), rnd(0.5, 2.5), rnd(-2, 2)), life: rnd(0.8, 1.5), size: [0.2, 1], color: 0x8c7658, alpha: 0.55, frame: SMOKE, drag: 2.2 });
          glow.add({ pos: r.pos.clone(), life: 0.08, size: [0.3, 0.9], color: 0xffe0a0, alpha: 0.9, frame: STAR });
        }
        scene.remove(r.mesh);
        flying.splice(i, 1);
      }
    }
    // La luz de los efectos (una sola en todo el juego) sigue al cohete más cercano: ilumina
    // el humo y el piso a su paso sin sumar luces a la escena.
    if (brightest) fx.flash(brightest.pos, 38 + Math.random() * 16, 0.07);
  }

  function reload(pos) {
    audio.playClip(sounds.reload, pos, pos ? 0.8 : 0.7, 1, 4, { wet: 0.04 });
  }

  function clear() {
    for (const r of flying) scene.remove(r.mesh);
    flying.length = 0;
  }

  return { launch, update, reload, clear };
}
