// Vehículos que se desarman al explotar. El 4×4 y el cuatriciclo pierden ruedas y chapas que
// salen volando y quedan desparramadas. El blindado termina de tres maneras, según dónde lo
// perforaron (penetration.js decide y el servidor avisa en 'destroy'):
//  - la munición detona: la torreta sale despedida, gira en el aire y cae a unos metros,
//    con una columna de fuego que sigue saliendo del anillo;
//  - la munición se cocina: estallidos y chorros de fuego por las escotillas durante unos
//    segundos, y a veces termina volando la torreta igual;
//  - solo se incendia: chapas y ruedas sueltas y el fuego de siempre.
// Las piezas usan la semilla del aviso, así todos ven lo mismo. Al reaparecer el vehículo
// vuelve entero y los restos se limpian.
import * as T from 'three';
import * as audio from './sound.js';
import { height } from './map.js';
import { obstacleDistance } from './collision.js';
import { WRECK_POP, WRECK_COOK } from './penetration.js';
import { launch, advance, popped, STEP } from './torreta.js';
import explosionJeep from './sonidos/explosion-jeep.mp3';
import torretaVuela from './sonidos/torreta-vuela.mp3';
import municion from './sonidos/municion-cocinandose.mp3';
import restos from './sonidos/restos-caen.mp3';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const GLOW = 0,
  SMOKE = 1,
  STREAK = 2,
  STAR = 3;
const MAX_PIECES = 70;
const sounds = {
  jeep: audio.loadClip(explosionJeep),
  pop: audio.loadClip(torretaVuela),
  cook: audio.loadClip(municion),
  debris: audio.loadClip(restos),
};
// Azar con semilla (mulberry32): mismas piezas en todos los clientes.
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Copia de una pieza con su geometría completa. clone() pasa userData por JSON, y ahí está guardada
// la geometría entera de cada nivel de detalle: hay que sacarla antes de copiar.
function twin(o) {
  const kept = [];
  o.traverse((c) => (kept.push([c, c.userData, c.geometry]), c.userData.fullGeo && (c.geometry = c.userData.fullGeo), (c.userData = {})));
  const copy = o.clone();
  for (const [c, u, g] of kept) (c.userData = u), g && (c.geometry = g);
  return copy;
}
export function makeWrecks(scene, fx) {
  const { glow, dust } = fx.debug,
    many = fx.many;
  const pieces = [],
    wrecks = new Map(); // id del vehículo -> estado de sus restos
  const burnt = new T.MeshStandardMaterial({ color: 0x2b2723, roughness: 1, metalness: 0.2 }),
    scorched = new T.MeshStandardMaterial({ color: 0x4a4334, roughness: 0.95, metalness: 0.25 }),
    _m = new T.Matrix4(),
    _inv = new T.Matrix4(),
    _s = V(1, 1, 1),
    // Una sola caja para todas las chapas (se estira con la escala): antes cada chapa creaba
    // una geometría nueva que nunca se liberaba y en una partida larga se juntaban cientos.
    plate = new T.BoxGeometry(1, 1, 1);

  function play(clip, p, vol, ref, o = {}) {
    return audio.playClip(clip, p ? { x: p.x, y: p.y, z: p.z } : null, vol, o.rate ?? 1, ref, { wet: 0.32, ...o });
  }

  // Pieza suelta: una malla (rueda o chapa) con su propia física simple.
  function piece(mesh, pos, vel, spin, owner, life = 40, fire = 0) {
    mesh.position.copy(pos);
    mesh.castShadow = true;
    scene.add(mesh);
    const p = { mesh, vel, spin, owner, life, fire, rest: false, size: 0.4, base: mesh.scale.clone() };
    const box = new T.Box3().setFromObject(mesh);
    p.size = Math.max(0.15, box.getSize(V()).length() * 0.3);
    pieces.push(p);
    while (pieces.length > MAX_PIECES) drop(pieces[0]);
    return p;
  }
  function drop(p) {
    scene.remove(p.mesh);
    pieces.splice(pieces.indexOf(p), 1);
  }

  // Chapas: cajas finas con el color del vehículo quemado.
  function panels(at, yaw, count, rnd, owner, power, big) {
    for (let i = 0; i < count; i++) {
      const w = (big ? 0.5 : 0.3) + rnd() * (big ? 0.8 : 0.6),
        d = (big ? 0.4 : 0.25) + rnd() * (big ? 0.7 : 0.5);
      const h = 0.04 + rnd() * 0.05,
        m = new T.Mesh(plate, rnd() < 0.5 ? burnt : scorched);
      m.scale.set(w, h, d);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      const a = yaw + rnd() * Math.PI * 2,
        out = power * (0.4 + rnd() * 0.8);
      piece(m, at.clone().add(V(Math.sin(a) * 0.6, 0.6 + rnd() * 0.8, Math.cos(a) * 0.6)), V(Math.sin(a) * out, power * (0.8 + rnd() * 1.1), Math.cos(a) * out), V(rnd() * 12 - 6, rnd() * 12 - 6, rnd() * 12 - 6), owner, 40, rnd() < 0.4 ? 2 + rnd() * 3 : 0);
    }
  }
  // Ruedas que salen despedidas: se esconden las del vehículo y vuela una copia quemada. Cuáles son lo
  // decide el servidor (un bit por rueda), así las balas no pegan donde ya no hay nada.
  const allWheels = (obj) => obj.children.filter((m) => m.name === 'wheel');
  function wheels(obj, mask, rnd, owner, power, fly = true) {
    const out = [];
    allWheels(obj).forEach((w, i) => {
      if (!((mask >> i) & 1)) return;
      obj.updateMatrixWorld(true);
      const pos = w.getWorldPosition(V()),
        side = pos.clone().sub(obj.position).setY(0).normalize();
      w.visible = false;
      out.push(w);
      if (!fly) return;
      const copy = twin(w);
      copy.traverse((m) => m.isMesh && (m.material = burnt));
      w.getWorldQuaternion(copy.quaternion);
      piece(copy, pos, side.multiplyScalar(power * (0.6 + rnd() * 0.7)).add(V(0, power * (0.9 + rnd() * 0.8), 0)), V(rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4), owner, 40, rnd() < 0.5 ? 3 : 0);
    });
    return out;
  }

  // Columna de fuego hacia arriba (munición que detona o chorro por las escotillas).
  function jet(p, power, k = 1) {
    for (let i = 0; i < many(6 * k); i++)
      glow.add({ pos: p.clone().add(V(Math.random() * 0.6 - 0.3, 0, Math.random() * 0.6 - 0.3)), vel: V(Math.random() * 2 - 1, power * (0.6 + Math.random() * 0.6), Math.random() * 2 - 1), life: 0.35 + Math.random() * 0.4, size: [0.6, 1.8 + power * 0.08], color: Math.random() < 0.5 ? 0xff8a2a : 0xffc060, alpha: 0.9, frame: SMOKE, drag: 1.6, spin: Math.random() * 4 - 2, curve: 1.3 });
    for (let i = 0; i < many(5 * k); i++)
      glow.add({ pos: p, vel: V(Math.random() * 4 - 2, power * (0.7 + Math.random() * 0.8), Math.random() * 4 - 2), life: 0.3 + Math.random() * 0.6, size: [0.03, 0.02], stretch: 0.5, color: 0xffd090, frame: STREAK, grav: 9.8, cool: 1 });
  }
  function pop(p, big) {
    fx.flash(p.clone().add(V(0, 1, 0)), big ? 1400 : 300, big ? 0.6 : 0.12);
    glow.add({ pos: p, life: big ? 0.3 : 0.1, size: big ? [3, 10] : [0.6, 2.2], color: 0xfff0c0, alpha: 1, frame: big ? GLOW : STAR, curve: 1.4 });
    jet(p, big ? 18 : 9, big ? 3 : 1);
    if (big)
      for (let i = 0; i < many(24); i++)
        dust.add({ pos: p.clone().add(V(Math.random() * 2 - 1, 1 + Math.random() * 3, Math.random() * 2 - 1)), vel: V(Math.random() * 2 - 1, 3 + Math.random() * 6, Math.random() * 2 - 1), delay: Math.random() * 0.8, life: 4 + Math.random() * 4, size: [1, 4 + Math.random() * 3], color: Math.random() < 0.6 ? 0x24201c : 0x3d3630, alpha: 0.55, frame: SMOKE, drag: 0.8, spin: Math.random() - 0.5, fadeIn: 0.2 });
  }

  // La torreta sale despedida: la cuenta es la misma que hace el servidor (torreta.js) y cada cuadro se
  // lleva al marco del casco. rest: ya estaba en el piso cuando se entró a la partida.
  function blow(w, obj, s, rest = false) {
    const node = obj.getObjectByName('turret');
    if (!node || w.turret) return;
    const fly = launch({ ...s, id: w.id, kind: 1, hp: 0 });
    if (rest) for (let i = 0; i < 900 && fly.rest < 1; i++) advance(fly);
    w.turret = { node, home: node.position.clone(), fly, spare: 0 };
    if (rest) return;
    pop(V(...fly.o), true);
    w.burn = Math.max(w.burn, 9);
  }

  function destroy(m, obj) {
    if (!obj) return;
    const rnd = seeded(m.seed ?? (Math.random() * 1e9) | 0),
      p = V(m.x, m.y, m.z),
      yaw = m.yaw ?? obj.rotation.y,
      tank = m.type === 1;
    const old = wrecks.get(m.vehicle);
    if (old) reset(m.vehicle, obj);
    const w = { id: m.vehicle, obj, t: 0, rnd, p, hidden: [], burn: 0, cook: 0, nextPop: 0, clips: [], fate: m.wreck | 0 };
    wrecks.set(m.vehicle, w);
    if (!tank) {
      // 4×4 o cuatriciclo: tanque de nafta que revienta, ruedas y chapas por el aire.
      w.clips.push(play(sounds.jeep, p, 1.25, 30));
      w.hidden = wheels(obj, m.lost || 0, rnd, m.vehicle, 6);
      panels(p, yaw, 7 + Math.floor(rnd() * 5), rnd, m.vehicle, 7, false);
      w.burn = 5;
      w.debrisAt = 1.1;
      return;
    }
    w.hidden = wheels(obj, 1 << Math.floor(rnd() * allWheels(obj).length), rnd, m.vehicle, 5);
    panels(p, yaw, 5 + Math.floor(rnd() * 4), rnd, m.vehicle, 6, true);
    w.debrisAt = 1.4;
    if (w.fate === WRECK_POP) {
      w.clips.push(play(sounds.pop, p, 1.4, 40));
      blow(w, obj, { x: m.x, y: m.y, z: m.z, yaw, ty: m.ty || 0, lost: m.lost || 1 });
    } else {
      w.clips.push(play(sounds.jeep, p, 1.3, 34, { rate: 0.82 }));
      if (w.fate === WRECK_COOK) {
        w.cook = 11 + rnd() * 4;
        w.clips.push(play(sounds.cook, p, 1.15, 22, { at: 0.6 }));
      }
      w.burn = 6;
    }
  }

  // Vuelve el vehículo entero (reaparición) y limpia sus restos.
  function reset(id, obj) {
    const w = wrecks.get(id);
    if (!w) return;
    wrecks.delete(id);
    for (const h of w.hidden) h.visible = true;
    if (w.turret) {
      w.turret.node.position.copy(w.turret.home);
      w.turret.node.rotation.set(0, 0, 0);
    }
    for (const c of w.clips) if (c && c.choke) c.choke.gain.value = 0;
    for (const p of [...pieces]) if (p.owner === id) drop(p);
  }

  // Cada cuadro, después de dibujar el vehículo: restos encima y torreta en su vuelo.
  function vehicle(s, obj, dt) {
    let w = wrecks.get(s.id);
    if (!w) {
      // Restos que ya estaban cuando se entró a la partida: lo que les falta, sin explosión.
      if (s.hp > 0 || s.absent || (!popped(s) && (s.kind === 1 || !s.lost))) return;
      wrecks.set(s.id, (w = { id: s.id, obj, t: 9, rnd: Math.random, p: V(s.x, s.y, s.z), hidden: s.kind ? [] : wheels(obj, s.lost, Math.random, s.id, 0, false), burn: 0, cook: 0, nextPop: 0, clips: [], fate: 0 }));
      if (popped(s)) blow(w, obj, s, true);
    }
    if (s.hp > 0) return reset(s.id, obj);
    w.t += dt;
    const hull = obj.position;
    if (w.debrisAt && w.t >= w.debrisAt) {
      w.debrisAt = 0;
      play(sounds.debris, hull, 0.9, 14);
    }
    // Munición que se cocina: estallidos y chorros por las escotillas.
    if (w.cook > 0) {
      w.cook -= dt;
      w.nextPop -= dt;
      if (w.nextPop <= 0) {
        w.nextPop = 0.12 + w.rnd() * 0.55;
        obj.updateMatrixWorld(true);
        const hatch = V(w.rnd() * 1.2 - 0.6, 2.1, w.rnd() * 2.4 - 0.8).applyMatrix4(obj.matrixWorld);
        pop(hatch, false);
      }
    }
    // A veces la munición que se cocina termina volando la torreta igual (lo decide el servidor).
    if (popped(s) && !w.turret) {
      w.cook = Math.min(w.cook, 1.5);
      w.clips.push(play(sounds.pop, hull, 1.35, 40));
      blow(w, obj, s);
    }
    // Fuego que sale del anillo de la torreta o del casco abierto.
    if (w.burn > 0) {
      w.burn -= dt;
      audio.blaze(w.id, { x: hull.x, y: hull.y + 1.2, z: hull.z }, w.burn / 2.5);
      if (Math.random() < dt * 22) jet(V(hull.x, hull.y + (w.turret ? 1.6 : 1.9), hull.z), w.turret ? 7 : 4, 0.6);
    }
    const tt = w.turret;
    if (tt) {
      const q = tt.fly;
      tt.spare = Math.min(0.2, tt.spare + dt);
      for (; tt.spare >= STEP; tt.spare -= STEP) {
        if (q.rest >= 1) continue;
        const hit = advance(q);
        if (!q.hits && Math.random() < STEP * 30)
          dust.add({ pos: V(...q.o), vel: V(0, 0.5, 0), life: 2.4, size: [0.6, 2.2], color: 0x262220, alpha: 0.5, frame: SMOKE, drag: 1, spin: Math.random() - 0.5 });
        if (hit && q.hits === 1) {
          play(sounds.debris, V(...q.o), 1.1, 16, { rate: 0.85 });
          for (let i = 0; i < many(14); i++)
            dust.add({ pos: V(...q.o), vel: V(Math.random() * 6 - 3, 1 + Math.random() * 2.5, Math.random() * 6 - 3), life: 1.4 + Math.random(), size: [0.6, 2.4], color: 0x8c7658, alpha: 0.6, frame: SMOKE, drag: 2.2, spin: Math.random() * 2 - 1 });
        }
      }
      // Del mundo al marco del casco, que puede seguir hundiéndose o inclinándose.
      obj.updateMatrixWorld(true);
      _m.set(q.X[0], q.Y[0], q.Z[0], q.o[0], q.X[1], q.Y[1], q.Z[1], q.o[1], q.X[2], q.Y[2], q.Z[2], q.o[2], 0, 0, 0, 1);
      _inv.copy(obj.matrixWorld).invert().multiply(_m);
      _inv.decompose(tt.node.position, tt.node.quaternion, _s);
    }
  }

  // Cosa suelta de un vehículo liviano (bidón, rueda de auxilio, planchas...) arrancada por un tiro
  // o una explosión: sale para donde iba la bala, girando, rebota y queda apoyada de plano.
  function shed(obj, i, m, spec, speed = 0) {
    const part = obj?.children.find((c) => c.name === 'loose' && c.userData.loose === i);
    if (!part || !part.visible) return;
    const rnd = seeded(m.seed || 1),
      copy = twin(part),
      pos = V(),
      quat = new T.Quaternion();
    obj.updateMatrixWorld(true);
    part.getWorldPosition(pos);
    part.getWorldQuaternion(quat);
    part.visible = false;
    copy.traverse((c) => {
      if (m.burnt && c.isMesh) c.material = burnt;
    });
    copy.quaternion.copy(quat);
    // Siempre se despega del vehículo: un poco para arriba y para afuera, además del empujón.
    const out = pos.clone().sub(obj.position).setY(0).normalize(),
      k = (m.power || 1) / spec.mass,
      vel = V(m.dx, m.dy * 0.6, m.dz).multiplyScalar(4.6 * k).addScaledVector(out, 1.1 + rnd() * 1.3);
    vel.y += 2.3 + rnd() * 1.9 * k;
    vel.x -= Math.sin(obj.rotation.y) * speed;
    vel.z -= Math.cos(obj.rotation.y) * speed;
    const p = piece(copy, pos, vel, V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(17 / Math.sqrt(spec.mass)), obj.id, 45, m.burnt && spec.fuel ? 5 : 0);
    // Eje más corto: hacia ahí queda acostada al apoyarse.
    const [a, b, c] = spec.half,
      thin = Math.min(a, b, c);
    Object.assign(p, { loose: true, low: thin, long: Math.max(a, b, c), flat: a === thin ? V(1, 0, 0) : b === thin ? V(0, 1, 0) : V(0, 0, 1), soft: /red|bolso|lona|funda/.test(spec.name), leak: spec.fuel && !m.burnt ? 1.6 : 0, clean: obj });
    if (p.leak)
      for (let n = 0; n < many(12); n++)
        dust.add({ pos: pos.clone(), vel: V(m.dx, m.dy, m.dz).multiplyScalar(-1.5 - rnd() * 2).add(V(rnd() * 2 - 1, rnd() * 2, rnd() * 2 - 1)), life: 0.5 + rnd() * 0.4, size: [0.04, 0.02], stretch: 0.3, color: 0xb59a52, alpha: 0.8, frame: STREAK, grav: 9.8 });
    return p;
  }
  // Tiro que todavía no la arranca: la cosa se sacude en sus correas.
  const jolts = new Map();
  function jar(obj, i) {
    const part = obj?.children.find((c) => c.name === 'loose' && c.userData.loose === i);
    if (part?.visible) jolts.set(part, { t: 0, from: jolts.get(part)?.from || part.rotation.clone(), s: Math.random() < 0.5 ? 1 : -1 });
  }
  const _turn = new T.Quaternion(),
    _axis = V(),
    _up = V(0, 1, 0);
  function tumble(p, dt) {
    const at = p.mesh.position,
      w = p.spin.length();
    if (p.leak > 0) {
      p.leak -= dt;
      if (Math.random() < dt * 40) dust.add({ pos: at.clone(), vel: V(Math.random() - 0.5, 0.3, Math.random() - 0.5), life: 0.6, size: [0.035, 0.02], stretch: 0.25, color: 0xb59a52, alpha: 0.75, frame: STREAK, grav: 9.8 });
    }
    // Paredes y objetos: rebota en vez de atravesarlos.
    const fast = p.vel.length();
    if (fast > 0.8) {
      _axis.copy(p.vel).divideScalar(fast);
      const go = fast * dt + 0.12;
      if (obstacleDistance(at.x, at.y, at.z, _axis.x, _axis.y, _axis.z, go, 0, true) < go && at.y > height(at.x, at.z) + 0.2) {
        p.vel.x *= -0.35;
        p.vel.z *= -0.35;
        if (!p.soft) audio.impact('metal', { x: at.x, y: at.y, z: at.z });
      }
    }
    p.vel.y -= 9.81 * dt;
    at.addScaledVector(p.vel, dt);
    if (w > 0.01) p.mesh.quaternion.premultiply(_turn.setFromAxisAngle(_axis.copy(p.spin).divideScalar(w), w * dt));
    // Cuánto sobresale para abajo según cómo está girada.
    _axis.copy(p.flat).applyQuaternion(p.mesh.quaternion);
    const lie = Math.abs(_axis.y),
      floor = height(at.x, at.z) + p.low * lie + p.long * 0.55 * (1 - lie);
    if (at.y > floor) return;
    at.y = floor;
    const hit = -p.vel.y;
    if (hit > 1.6) {
      const where = { x: at.x, y: at.y, z: at.z };
      p.soft ? audio.grenadeDrop && audio.impact('dirt', where) : audio.bounce(where);
      dust.add({ pos: at.clone(), vel: V(0, 0.5, 0), life: 0.9, size: [0.2, 0.9], color: 0x8c7658, alpha: 0.35, frame: SMOKE, drag: 2 });
    }
    p.vel.y = hit > 1 ? hit * (p.soft ? 0.12 : 0.34) : 0;
    p.vel.x *= p.soft ? 0.4 : 0.66;
    p.vel.z *= p.soft ? 0.4 : 0.66;
    p.spin.multiplyScalar(0.55);
    if (hit < 1.2) {
      // Últimos bamboleos: cae sobre su cara más ancha.
      if (_axis.y < 0) _axis.negate();
      const left = _axis.angleTo(_up);
      p.spin.set(0, 0, 0);
      if (left > 0.02) p.mesh.quaternion.premultiply(_turn.setFromUnitVectors(_axis, _up).slerp(new T.Quaternion(), Math.exp(-dt * 9)));
      else if (p.vel.lengthSq() < 0.05) p.rest = true;
    }
  }
  function update(dt) {
    for (const [part, j] of jolts) {
      j.t += dt;
      const k = Math.max(0, 1 - j.t / 0.45);
      part.rotation.copy(j.from);
      part.rotation.z += j.s * 0.13 * k * k * Math.cos(j.t * 38);
      part.rotation.x += 0.08 * k * k * Math.sin(j.t * 31);
      if (!k) jolts.delete(part);
    }
    for (const p of [...pieces]) {
      p.life -= dt;
      if (p.life <= 0) {
        drop(p);
        continue;
      }
      if (p.life < 3) p.mesh.scale.copy(p.base).multiplyScalar(Math.max(0.01, p.life / 3));
      if (p.rest) continue;
      if (p.loose) {
        tumble(p, dt);
        continue;
      }
      p.vel.y -= 9.81 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      if (p.fire > 0) {
        p.fire -= dt;
        if (Math.random() < dt * 25)
          glow.add({ pos: p.mesh.position.clone(), vel: V(0, 1.2, 0), life: 0.3 + Math.random() * 0.3, size: [0.25, 0.7], color: 0xff9a3c, alpha: 0.8, frame: SMOKE, curve: 1.2, spin: Math.random() * 2 - 1 });
        if (Math.random() < dt * 10)
          dust.add({ pos: p.mesh.position.clone(), vel: V(0, 1.4, 0), life: 1.8, size: [0.3, 1.3], color: 0x2a2622, alpha: 0.4, frame: SMOKE, drag: 1, fadeIn: 0.1 });
      }
      const ground = height(p.mesh.position.x, p.mesh.position.z) + p.size * 0.35;
      if (p.mesh.position.y < ground) {
        p.mesh.position.y = ground;
        if (p.vel.y < -3 && Math.random() < 0.5)
          dust.add({ pos: p.mesh.position.clone(), vel: V(0, 0.8, 0), life: 1, size: [0.3, 1.2], color: 0x8c7658, alpha: 0.5, frame: SMOKE, drag: 2 });
        p.vel.y = Math.abs(p.vel.y) * 0.28;
        p.vel.x *= 0.55;
        p.vel.z *= 0.55;
        p.spin.multiplyScalar(0.5);
        if (p.vel.lengthSq() < 0.6) p.rest = true;
      }
    }
  }

  function clear() {
    for (const [id, w] of wrecks) reset(id, w.obj);
    for (const p of [...pieces]) drop(p);
  }

  return { destroy, vehicle, update, clear, shed, jar };
}
