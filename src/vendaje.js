// Vendarse en primera persona: el antebrazo izquierdo se cruza delante de la vista y la mano
// derecha le da vueltas con el rollo. Las vueltas quedan puestas en la manga a medida que avanza;
// las primeras se manchan. Vendando a un compañero, las dos manos trabajan adelante, sobre él.
import * as T from 'three';
import { glove, CUFF, CUFF_OUT, CUFF_R, CUFF_R_OUT } from './gloves.js';
import { sleeve } from './sleeve.js';

const { PI, sin, cos, min, max, sqrt } = Math,
  V = (...a) => new T.Vector3(...a),
  sat = (x) => max(0, min(1, x)),
  ease = (x) => ((x = sat(x)), x * x * (3 - 2 * x));
const TURNS = 6,
  SIDES = 30,
  FROM = 0.045, // desde la muñeca, metros por el antebrazo
  PITCH = 0.0205,
  WIDE = 0.043;
// Tela blanca de gasa: trama fina, sin archivos.
function gauze() {
  const n = 64,
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = 226 + ((x % 4 < 2) === (y % 4 < 2) ? 16 : -14) + ((x * 37 + y * 91) % 13) - 6;
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  const t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// Vendarse manejando: cuelga del vehículo un vendaje propio. arms: brazos que da el vehículo.
let ride = null;
const cab = { wrist: null, elbow: null, hand: V(), shoulder: V() };
export function rideWrap(arms, free, u, dt, t) {
  if (!arms || (!(u > 0) && !(ride?.busy > 0))) {
    if (ride) ride.w.root.removeFromParent(), (ride.busy = 0);
    free(false);
    return;
  }
  ride ??= { w: buildWrap(), busy: 0 };
  if (ride.w.root.parent !== arms.parent) arms.parent.add(ride.w.root);
  cab.wrist = arms.left.userData.wrist;
  cab.elbow = arms.left.userData.elbow;
  cab.hand.copy(arms.right.userData.wrist);
  // El hombro derecho: del otro lado del cuerpo, a la altura del codo hacia atrás.
  cab.shoulder.copy(arms.right.userData.elbow).sub(cab.hand).setLength(0.5).add(cab.hand);
  ride.busy = ride.w.update(u, false, dt, t, cab);
  free(ride.busy > 0);
}
export function buildWrap() {
  const cloth = new T.MeshStandardMaterial({ map: gauze(), roughness: 0.95, vertexColors: true, side: T.DoubleSide, envMapIntensity: 0.35 }),
    root = new T.Group(),
    left = new T.Group(),
    right = new T.Group(),
    band = new T.Group(),
    skin = glove('suelta', true, true),
    armL = sleeve(skin.material),
    armR = sleeve(skin.material);
  left.add(skin);
  right.add(glove('cuchillo', false, true));
  // Vueltas en hélice, encimadas: cada una tapa el borde de la anterior. Eje +z: muñeca a codo.
  const N = TURNS * SIDES,
    pos = [],
    col = [],
    uv = [],
    idx = [],
    c = new T.Color(),
    white = new T.Color(0xe9e4d6),
    red = new T.Color(0x7d1210);
  for (let i = 0; i <= N; i++) {
    const a = (i / SIDES) * PI * 2,
      z = FROM + (i / SIDES) * PITCH;
    for (let j = 0; j < 4; j++) {
      const v = j / 3,
        s = z + v * WIDE,
        r = 0.0515 + 0.011 * sin(min(1, s / 0.15) * PI * 0.5) + 0.0035 * (1 - v) + 0.0012 * sin(v * PI) + 0.0006 * sin(a * 5 + i);
      pos.push(cos(a) * r, sin(a) * r, s);
      // Mancha: cerca del centro del vendaje, arriba, que cada vuelta tapa un poco más.
      const da = Math.atan2(sin(a - 0.95), cos(a - 0.95)) * 0.055,
        d = sqrt(da * da + (s - 0.118) ** 2),
        k = sat(1 - d / (0.042 - 0.0045 * (i / SIDES))) ** 0.5 * (1.15 - 0.1 * (i / SIDES));
      c.copy(white).lerp(red, sat(k)).multiplyScalar(0.8 + 0.2 * sin(v * PI));
      col.push(c.r, c.g, c.b);
      uv.push((i / SIDES) * 9, v * 1.4);
    }
    if (i) for (let j = 0; j < 3; j++) {
      const q = (i - 1) * 4 + j;
      idx.push(q, q + 4, q + 1, q + 1, q + 4, q + 5);
    }
  }
  const spiral = new T.BufferGeometry();
  spiral.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  spiral.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  spiral.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  spiral.setIndex(idx);
  spiral.computeVertexNormals();
  band.add(new T.Mesh(spiral, cloth));
  // Rollo en la mano derecha, que se achica al gastarse.
  const paint = (g, k = 1) => (g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [white.r * k, white.g * k, white.b * k]).flat(), 3)), g),
    roll = new T.Mesh(paint(new T.CylinderGeometry(0.021, 0.021, WIDE, 22, 1)), cloth);
  root.add(roll);
  // Tira tirante entre el brazo y el rollo.
  const strip = paint(new T.PlaneGeometry(1, 1, 5, 1), 0.92),
    tail = new T.Mesh(strip, cloth);
  root.add(tail, left, right, band, armL, armR);
  root.visible = false;
  root.traverse((o) => (o.frustumCulled = false));
  const wrist = V(), elbow = V(), axis = V(), side = V(), up = V(), out = V(), p = V(), q = V(), w = V(), off = V(), basis = new T.Matrix4(),
    spin = new T.Quaternion(),
    cuffL = CUFF_OUT.clone().normalize(),
    cuffR = CUFF_R_OUT.clone().normalize();
  // Orienta una mano para que su puño salga hacia dir, con un giro propio, y la ubica.
  const aim = (hand, cuffDir, dir, roll) => {
    hand.quaternion.setFromUnitVectors(cuffDir, dir).premultiply(spin.setFromAxisAngle(dir, roll));
  };
  let seen = 0;
  return {
    root,
    // u: avance (0 a 1); mate: a un compañero. Devuelve cuánto baja el arma (0 a 1).
    // cab: { wrist, elbow, hand, shoulder } cuando va manejando: el brazo izquierdo sigue en el volante
    // (lo dibuja el vehículo) y la derecha lo venda ahí mismo, saliendo y volviendo al volante (hand).
    update(u, mate, dt, t, cab = null) {
      const on = u > 0 && u < 1;
      seen += ((on ? 1 : 0) - seen) * (1 - Math.exp(-dt * (on ? 9 : 11)));
      if (!on && seen < 0.02) {
        root.visible = false;
        seen = 0;
        return 0;
      }
      if (on) this.u = u;
      u = this.u ?? 0;
      root.visible = true;
      const k = ease(seen) * (1 - ease((u - 0.92) / 0.08)),
        work = sat((u - 0.13) / 0.72),
        angle = 1.1 + work * TURNS * PI * 2,
        pull = ease((u - 0.86) / 0.05) * (1 - ease((u - 0.93) / 0.05)),
        low = cab ? 0 : 0.34 * (1 - k);
      left.visible = armL.visible = !cab;
      if (mate) {
        // Una mano aprieta la gasa y la otra pasa la venda alrededor, más adelante.
        wrist.set(-0.1, -0.2 - low + 0.004 * sin(angle), -0.47);
        out.set(-0.42, -0.42, 0.8).normalize();
      } else {
        wrist.set(0.074 + 0.004 * sin(t * 1.7), -0.074 - low + 0.004 * sin(angle), -0.435);
        out.set(-0.88, -0.36, 0.3).normalize();
      }
      if (cab) wrist.copy(cab.wrist);
      aim(left, cuffL, out, mate ? 0.5 : -0.5);
      left.position.copy(wrist).sub(p.copy(CUFF).applyQuaternion(left.quaternion));
      elbow.copy(wrist).addScaledVector(out, 0.265);
      if (cab) elbow.copy(cab.elbow);
      else armL.userData.pose(wrist, out, q.set(-0.3, -0.42 - low, 0), -1, elbow);
      axis.subVectors(elbow, wrist).normalize();
      side.crossVectors(p.set(0, 1, 0), axis).normalize();
      up.crossVectors(axis, side);
      band.visible = !mate;
      band.position.copy(wrist);
      band.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, axis));
      const laid = max(1, Math.round(work * N));
      spiral.setDrawRange(0, laid * 18);
      // Mano derecha: gira alrededor del antebrazo, un poco afuera, con el rollo.
      const s = FROM + work * TURNS * PITCH + WIDE / 2,
        ra = 0.058,
        R = mate ? 0.07 : 0.104 + 0.045 * max(0, -sin(angle + 0.35)) + 0.05 * pull;
      if (mate) off.set(0.075 + R * cos(angle), -0.13 - low + 0.62 * R * sin(angle), -0.5);
      else off.copy(wrist).addScaledVector(axis, s).addScaledVector(side, cos(angle) * R).addScaledVector(up, sin(angle) * R);
      // Al entrar y al salir viene desde abajo a la derecha.
      const ready = ease((u - 0.02) / 0.12) * k;
      off.lerp(cab ? p.copy(cab.hand) : p.set(0.2, -0.46, -0.3), 1 - ready);
      roll.position.copy(off);
      roll.quaternion.setFromUnitVectors(p.set(0, 1, 0), mate ? q.set(0.2, 0.35, 1).normalize() : axis);
      const thin = 1 - 0.55 * work;
      roll.scale.set(thin, 1, thin);
      out.set(0.62, -0.58, 0.55).normalize();
      aim(right, cuffR, out, 0.35 + 0.28 * sin(angle));
      right.position.copy(off).addScaledVector(p.set(0.5, -0.34, 0.5), 0.035);
      w.copy(CUFF_R).applyQuaternion(right.quaternion).add(right.position);
      armR.userData.pose(w, q.copy(CUFF_R_OUT).applyQuaternion(right.quaternion), cab ? cab.shoulder : p.set(0.27, -0.34, 0.06), 1);
      // La tira sale del brazo por la tangente y llega al rollo con una panza chica.
      roll.visible = u < 0.94;
      tail.visible = roll.visible && ready > 0.8;
      if (mate) q.set(0.0, -0.2 - low, -0.52);
      else q.copy(wrist).addScaledVector(axis, s).addScaledVector(side, cos(angle - 0.75) * ra).addScaledVector(up, sin(angle - 0.75) * ra);
      const a = strip.attributes.position,
        wide = mate ? p.set(0.2, 0.35, 1).normalize() : p.copy(axis);
      for (let i = 0; i <= 5; i++) {
        const f = i / 5;
        w.lerpVectors(q, off, f);
        w.y -= 0.012 * sin(f * PI) * (1 - pull);
        for (const [row, h] of [[0, -0.5], [1, 0.5]]) a.setXYZ(row * 6 + i, w.x + wide.x * WIDE * h, w.y + wide.y * WIDE * h, w.z + wide.z * WIDE * h);
      }
      a.needsUpdate = true;
      strip.computeVertexNormals();
      return ease(seen) * (1 - 0.75 * ease((u - 0.9) / 0.1));
    },
  };
}
