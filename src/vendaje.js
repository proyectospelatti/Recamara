// Vendarse en primera persona. El antebrazo izquierdo herido se cruza delante de la vista; la mano derecha saca
// el sobre, lo abre de un tirón con los dientes, aprieta el apósito contra la herida, le da las vueltas con el
// rollo tirante (el brazo acusa cada tirón), pega la punta con la palma y la izquierda prueba si cierra el puño.
// La venda queda puesta en la manga. A un compañero se lo venda igual, con las dos manos adelante, sobre él.
import * as T from 'three';
import { cloth as gloveCloth } from './gloves.js';
import { makeHand, gripOf } from './manos.js';
import { local } from './huesos.js';
import { sleeve } from './sleeve.js';

const { PI, sin, cos, min, max, sqrt, abs } = Math,
  V = (...a) => new T.Vector3(...a),
  sat = (x) => max(0, min(1, x)),
  ease = (x) => ((x = sat(x)), x * x * (3 - 2 * x));
const TURNS = 4,
  SIDES = 40,
  FROM = 0.05, // desde la muñeca, metros por el antebrazo
  PITCH = 0.026,
  WIDE = 0.05,
  WOUND_AT = 0.5, // dónde está la herida: ángulo alrededor del brazo
  WOUND_S = 0.112; // y metros desde la muñeca
// Momentos del vendaje, en fracción del total. Los usan también el sonido y el soldado en tercera persona.
export const BEAT = { grab: 0.1, rip: 0.17, press: 0.248, wrap: 0.3, seal: 0.8, test: 0.915 };
// Vuelta por la que va (0 antes de empezar, TURNS + 1 al pegar la punta).
export const turnOf = (u) => (u < BEAT.wrap ? 0 : u < BEAT.seal ? 1 + Math.floor(((u - BEAT.wrap) / (BEAT.seal - BEAT.wrap)) * TURNS) : TURNS + 1);
// Para el soldado en tercera persona: cuánto aprieta el apósito, el tirón que rasga el sobre y el de cada vuelta.
export const wrapPress = (u) => ease((u - BEAT.rip - 0.045) / 0.045) * (1 - ease((u - BEAT.wrap + 0.012) / 0.03));
export const wrapYank = (u) => ease((u - BEAT.rip + 0.012) / 0.028) * (1 - ease((u - BEAT.rip - 0.02) / 0.05));
export const wrapTug = (u) => (u > BEAT.wrap && u < BEAT.seal ? max(0, cos(PI * 2 * TURNS * ((u - BEAT.wrap) / (BEAT.seal - BEAT.wrap)) - 5.2)) ** 2 : 0);
export { TURNS as WRAPS };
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
// Mano en su propio marco: muñeca en el origen, dedos hacia -Z y dorso hacia +Y.
const posture = (dedos, pulgar) => ({ p: V(), q: new T.Quaternion(), bones: local({ dedos, pulgar }) }),
  PALM = 0.036, // de la muñeca al fin del puño del guante
  HANDS = {
    ease: posture([[2, 24, 36, 22], [0, 30, 42, 24], [0, 36, 46, 26], [-3, 42, 48, 28]], [4, -4, 0, 16, 18]),
    fist: posture([[0, 66, 82, 46], [0, 68, 84, 48], [0, 68, 82, 46], [0, 66, 78, 44]], [30, -6, 14, 30, 34]),
    stretch: posture([[5, 2, 8, 4], [1, 2, 8, 4], [-3, 4, 9, 5], [-8, 6, 12, 8]], [-10, -14, 0, 2, 2]),
    flat: posture([[1, 14, 16, 10], [0, 14, 16, 10], [0, 16, 18, 10], [0, 20, 20, 12]], [6, 6, 0, 10, 8]),
  };
// Dónde queda el centro de lo que se agarra, visto desde la muñeca.
const rollGrip = () => {
  const g = gripOf('vertical'),
    q = g.q.clone().invert();
  return { hold: { p: V(), q: new T.Quaternion(), bones: g.bones }, at: g.p.clone().negate().applyQuaternion(q) };
};
// Curva por puntos [momento, ...valores], suave entre uno y otro.
const along = (keys, u, out) => {
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const a = keys[i],
    b = keys[i + 1],
    k = ease((u - a[0]) / (b[0] - a[0]));
  return out.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
};
// Hacia dónde mira el dorso de la derecha según por dónde va alrededor del brazo (grados). Por arriba, la palma
// para abajo; del otro lado, hacia uno; por abajo gira la muñeca y vuelve.
const BACK = [[0, 20], [90, 92], [180, 160], [235, 185], [300, 98], [360, 20]];
const backOf = (a) => {
  const d = ((((a * 180) / PI) % 360) + 360) % 360;
  let i = 0;
  while (d > BACK[i + 1][0]) i++;
  const [x, y] = BACK[i],
    [z, w] = BACK[i + 1];
  return ((y + (w - y) * ease((d - x) / (z - x))) * PI) / 180;
};
// Sangre en la manga, con la tela rota en el medio.
function gash() {
  const c = document.createElement('canvas').getContext('2d');
  c.canvas.width = c.canvas.height = 128;
  let s = 77;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), (s >>> 8) / 16777216);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * PI * 2,
      d = rnd() ** 1.6 * 44,
      r = 4 + rnd() * 17 * (1 - d / 60),
      x = 64 + cos(a) * d * 1.05,
      y = 64 + sin(a) * d * 0.8,
      g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(78,7,6,.6)'), g.addColorStop(0.7, 'rgba(60,5,5,.42)'), g.addColorStop(1, 'rgba(60,5,6,0)');
    c.fillStyle = g, c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.lineWidth = 3, c.strokeStyle = 'rgba(66,6,7,.75)';
  for (let i = 0; i < 3; i++) c.beginPath(), c.moveTo(54 + i * 9, 74), c.quadraticCurveTo(50 + i * 11, 96, 55 + i * 9, 104 + i * 6), c.stroke();
  c.fillStyle = 'rgba(30,3,4,.95)', c.beginPath(), c.ellipse(64, 63, 20, 5.5, 0.35, 0, 7), c.fill();
  c.fillStyle = 'rgba(150,22,18,.8)', c.beginPath(), c.ellipse(63, 62.5, 14, 2.4, 0.35, 0, 7), c.fill();
  const t = new T.CanvasTexture(c.canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
// Sobre del vendaje: bolsita verde aplastada, con su franja.
function pouch() {
  const g = new T.BoxGeometry(0.07, 0.094, 0.024, 8, 10, 2),
    p = g.attributes.position,
    col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.035,
      y = p.getY(i) / 0.047,
      puff = (1 - x ** 4) * (1 - abs(y) ** 5);
    p.setZ(i, p.getZ(i) * (0.12 + 0.88 * puff) + 0.0016 * sin(x * 7 + y * 5) + 0.0011 * sin(y * 13));
    const seam = abs(y) > 0.8 ? 0.72 : 1,
      band = abs(y - 0.12) < 0.13 ? 2.1 : 1;
    col.push(0.115 * seam * band, 0.125 * seam * band, 0.07 * seam * band);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function buildWrap() {
  const gauzeMat = new T.MeshStandardMaterial({ map: gauze(), roughness: 0.95, vertexColors: true, side: T.DoubleSide, envMapIntensity: 0.35 }),
    foil = new T.MeshStandardMaterial({ roughness: 0.46, metalness: 0.05, vertexColors: true, side: T.DoubleSide }),
    skin = gloveCloth(),
    root = new T.Group(),
    band = new T.Group(),
    left = makeHand(skin, true),
    right = makeHand(skin, false),
    armL = sleeve(skin),
    armR = sleeve(skin),
    { hold, at: gripAt } = rollGrip(),
    flatAt = V(0, -0.021, -0.078);
  const white = new T.Color(0xe9e4d6),
    red = new T.Color(0x7d1210),
    c = new T.Color();
  // Radio de la manga a cada altura del antebrazo: lo mismo que dibuja sleeve.js, con sus arrugas.
  const girth = (s) => 0.0515 + 0.011 * sin(min(1, s / 0.15) * PI * 0.5);
  // Vueltas en hélice, encimadas: cada una tapa el borde de la anterior. Eje +z: muñeca a codo.
  const N = TURNS * SIDES + 26,
    START = WOUND_AT - 0.75,
    pos = [],
    col = new Float32Array((N + 1) * 15),
    uv = [],
    idx = [];
  for (let i = 0; i <= N; i++) {
    const n = i / SIDES,
      a = START + n * PI * 2,
      z = FROM + min(TURNS, n) * PITCH;
    for (let j = 0; j < 5; j++) {
      const v = j / 4,
        s = z + v * WIDE,
        r = girth(s) + 0.0008 * n + 0.003 * (1 - v) + 0.0011 * sin(v * PI) + 0.0005 * sin(a * 5 + i);
      pos.push(cos(a) * r, sin(a) * r, s);
      uv.push(n * 9, v * 1.5);
    }
    if (i) for (let j = 0; j < 4; j++) {
      const q = (i - 1) * 5 + j;
      idx.push(q, q + 5, q + 1, q + 1, q + 5, q + 6);
    }
  }
  const spiral = new T.BufferGeometry();
  spiral.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  spiral.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage));
  spiral.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  spiral.setIndex(idx);
  spiral.computeVertexNormals();
  // La sangre va pasando: la primera vuelta se empapa, la última apenas se marca.
  const soak = (k) => {
    for (let i = 0; i <= N; i++) {
      const n = i / SIDES,
        a = START + n * PI * 2;
      for (let j = 0; j < 5; j++) {
        const v = j / 4,
          s = FROM + min(TURNS, n) * PITCH + v * WIDE,
          da = Math.atan2(sin(a - WOUND_AT), cos(a - WOUND_AT)) * 0.058,
          d = sqrt(da * da + (s - WOUND_S) ** 2),
          reach = (0.05 - 0.0062 * n) * k;
        c.copy(white).lerp(red, reach > 0 ? sat(1.35 * (1 - d / reach)) ** 0.7 * (1 - 0.13 * n) : 0).multiplyScalar((j === 0 || j === 4 ? 0.74 : 1) * (0.94 + 0.06 * sin(n * 40)));
        c.toArray(col, (i * 5 + j) * 3);
      }
    }
    spiral.attributes.color.needsUpdate = true;
  };
  soak(0);
  const wraps = new T.Mesh(spiral, gauzeMat);
  // Parche pegado a la manga alrededor de la herida: para la mancha y para el apósito.
  const patch = (wide, long, lift, puff) => {
    const g = new T.PlaneGeometry(1, 1, 12, 8),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 2,
        y = p.getY(i) * 2,
        a = WOUND_AT + x * wide,
        s = WOUND_S + y * long,
        r = girth(s) + lift + puff * (1 - x ** 6) * (1 - y ** 6);
      p.setXYZ(i, cos(a) * r, sin(a) * r, s);
    }
    g.computeVertexNormals();
    return g;
  };
  const blood = new T.Mesh(patch(0.85, 0.05, 0.0022, 0), new T.MeshStandardMaterial({ map: gash(), transparent: true, depthWrite: false, alphaTest: 0.04, roughness: 0.8, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }));
  const paint = (g, k = 1) => (g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [white.r * k, white.g * k, white.b * k]).flat(), 3)), g),
    pad = new T.Mesh(paint(patch(0.56, 0.031, 0.0042, 0.003)), gauzeMat);
  band.add(wraps, blood, pad);
  // Rollo en la mano derecha, que se achica al gastarse, con las vueltas a la vista en las puntas.
  const spool = paint(new T.CylinderGeometry(0.022, 0.022, WIDE * 0.96, 26, 1)),
    ends = spool.attributes.uv,
    tone = spool.attributes.color;
  for (let i = 54; i < ends.count; i++) {
    const m = i % 2 ? 0.8 : 0.93;
    tone.setXYZ(i, white.r * m, white.g * m, white.b * m);
  }
  const roll = new T.Mesh(spool, gauzeMat),
    packet = new T.Mesh(pouch(), foil),
    scrap = new T.Mesh(new T.PlaneGeometry(0.066, 0.03, 6, 3), foil);
  {
    const p = scrap.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 * sin(p.getX(i) * 90) + 0.004 * sin(p.getY(i) * 160)), p.setY(i, p.getY(i) + 0.003 * sin(p.getX(i) * 330));
    scrap.geometry.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: p.count }, () => [0.12, 0.13, 0.075]).flat(), 3));
    scrap.geometry.computeVertexNormals();
  }
  // Tira tirante entre el brazo y el rollo.
  const strip = paint(new T.PlaneGeometry(1, 1, 6, 1), 0.92),
    tail = new T.Mesh(strip, gauzeMat);
  root.add(roll, packet, scrap, tail, left, right, band, armL, armR);
  root.visible = false;
  root.traverse((o) => (o.frustumCulled = false));

  const wrist = V(), elbow = V(), axis = V(), side = V(), up = V(), out = V(), p = V(), q = V(), w = V(), spot = V(), basis = new T.Matrix4(),
    X = V(), Y = V(), Z = V(), r = V(), from = V(), goal = new T.Quaternion(), turn = new T.Quaternion(), flat = V(), limb = V(),
    drop = { t: 9, p: V(), v: V() };
  let seen = 0,
    ripped = false,
    soaked = 0,
    worn = false,
    fresh = true;
  // Marco de una mano: z hacia el codo, y el dorso.
  const frame = (z, y, to) => {
    Z.copy(z).normalize();
    X.crossVectors(y, Z).normalize();
    Y.crossVectors(Z, X);
    return to.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  };
  const layBand = (at, el, twist = 0) => {
    axis.subVectors(el, at).normalize();
    side.crossVectors(p.set(0, 1, 0), axis).normalize();
    up.crossVectors(axis, side);
    if (twist) side.applyAxisAngle(axis, twist), up.applyAxisAngle(axis, twist);
    band.position.copy(at);
    band.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, axis));
  };
  const parts = [roll, packet, scrap, tail, left, right, armL, armR];
  const api = {
    root,
    nod: { x: 0, z: 0 }, // cuánto acompaña la vista
    get worn() {
      return worn;
    },
    set worn(v) {
      worn = !!v;
    },
    // La venda ya puesta, en la manga del brazo que sostiene el arma.
    follow(arm) {
      if (seen > 0) return;
      root.visible = worn && !!arm;
      if (!root.visible) return;
      for (const o of parts) o.visible = false;
      band.visible = wraps.visible = true;
      blood.visible = pad.visible = false;
      spiral.setDrawRange(0, N * 24);
      layBand(arm.userData.wrist, arm.userData.elbow);
    },
    // u: avance (0 a 1); mate: a un compañero. Devuelve cuánto baja el arma (0 a 1).
    // cab: { wrist, elbow, hand, shoulder } cuando va manejando: el brazo izquierdo sigue en el volante
    // (lo dibuja el vehículo) y la derecha lo venda ahí mismo, saliendo y volviendo al volante (hand).
    update(u, mate, dt, t, cab = null) {
      const on = u > 0 && u < 1;
      seen += ((on ? 1 : 0) - seen) * (1 - Math.exp(-dt * (on ? 9 : 11)));
      if (!on && seen < 0.02) {
        if (seen) root.visible = false;
        seen = 0;
        fresh = true;
        api.nod.x = api.nod.z = 0;
        return 0;
      }
      if (on) {
        if (fresh) (ripped = false), (soaked = 0), (drop.t = 9), (fresh = false);
        if (u > BEAT.seal && !mate) worn = true;
        api.u = u;
      }
      u = api.u ?? 0;
      root.visible = true;
      const leave = ease((u - 0.945) / 0.055),
        k = ease(seen) * (1 - leave),
        // Vuelta por vuelta: rápido por arriba, más lento al tirar desde abajo.
        n = sat((u - BEAT.wrap) / (BEAT.seal - BEAT.wrap)) * TURNS,
        seal = ease((u - BEAT.seal) / 0.085),
        spun = n + 0.085 * sin(PI * 2 * n) * (n < TURNS ? 1 : 0),
        winding = u > BEAT.wrap && u < BEAT.seal,
        thin = 1 - 0.6 * sat(n / TURNS),
        low = cab ? 0 : 0.36 * (1 - k),
        rate = 1 - Math.exp(-dt * 16);
      // El apósito contra la herida, y la mancha que va creciendo.
      const press = ease((u - BEAT.rip - 0.045) / 0.045) * (1 - ease((u - BEAT.wrap + 0.012) / 0.03)),
        pain = sat(1 - u / 0.5) * k;
      const damp = Math.round(sat((u - BEAT.press) / 0.6) * 14) / 14;
      if (damp !== soaked) soak((soaked = damp));

      // ---------- Brazo herido ----------
      const R0 = girth(WOUND_S) + 0.004,
        spread = 0.052 + 0.012 * max(0, sin(PI * 2 * spun + START + 3.6)),
        R = R0 + 0.02 * thin + spread * (1 - seal) * ease((u - BEAT.wrap) / 0.03) - 0.006 * press,
        beta = Math.acos(min(1, R0 / R)) * (1 - seal),
        contact = START + spun * PI * 2 + seal * 1.5,
        angle = contact + beta,
        haul = winding ? max(0, cos(angle - 5.5)) ** 2 : 0;
      const twist = cab || mate ? 0 : (winding ? -0.2 * sin(angle - 0.6) : 0) - 0.12 * press + 0.16 * seal * (1 - leave);
      left.visible = armL.visible = !cab;
      if (mate) wrist.set(-0.1, -0.2 - low + 0.005 * sin(angle), -0.47), out.set(-0.42, -0.42, 0.8).normalize();
      else {
        wrist.set(0.082, -0.078 - low, -0.44);
        // Respiración, temblor por el dolor, el empujón del apósito y el tirón de cada vuelta.
        wrist.x += 0.004 * sin(t * 1.7) + pain * 0.0016 * sin(t * 31) + 0.009 * haul;
        wrist.y += 0.005 * sin(t * 2.3) + pain * 0.0018 * sin(t * 37 + 1) - 0.02 * press - 0.011 * haul + 0.012 * seal * (1 - leave);
        wrist.z += -0.012 * press + 0.013 * haul;
        out.set(-0.88, -0.36 + 0.05 * haul - 0.04 * press, 0.3).normalize();
      }
      if (cab) wrist.copy(cab.wrist);
      if (cab) elbow.copy(cab.elbow);
      else {
        elbow.copy(wrist).addScaledVector(out, 0.265);
        armL.userData.pose(wrist, out, q.set(-0.3, -0.42 - low, 0), -1, elbow);
      }
      if (mate) {
        // El miembro del compañero: sin dibujar, un eje que se aleja de uno.
        limb.set(0.22, 0.2, 0.95).normalize();
        axis.copy(limb);
        side.crossVectors(p.set(0, 1, 0), axis).normalize();
        up.crossVectors(axis, side);
        band.visible = false;
        spot.set(0.03, -0.17 - low, -0.52);
      } else {
        layBand(wrist, elbow, twist);
        band.visible = true;
        spot.copy(wrist);
      }
      // Izquierda: medio cerrada; aprieta con el dolor; al final prueba si abre y cierra.
      if (!cab) {
        if (mate) frame(out, q.set(0.25, 0.9, 0.35), left.quaternion);
        else {
          q.set(0, -0.35, -0.94).applyAxisAngle(axis, twist * 1.6);
          frame(out, q, left.quaternion);
        }
        left.position.copy(wrist).addScaledVector(p.set(0, 0, 1).applyQuaternion(left.quaternion), -PALM);
        const tight = mate ? 0 : max(press, 0.5 * haul, u > BEAT.test - 0.075 && u < BEAT.test - 0.02 ? 1 : 0),
          wide = !mate && u > BEAT.test - 0.02 && u < 0.955;
        left.userData.grab(mate ? HANDS.flat : wide ? HANDS.stretch : tight > 0.35 ? HANDS.fist : HANDS.ease, 1 - Math.exp(-dt * (wide || tight > 0.35 ? 19 : 9)));
      }

      // ---------- Vendas ----------
      const laid = contact - START;
      wraps.visible = u > BEAT.wrap;
      spiral.setDrawRange(0, min(N, max(1, Math.round((laid / (PI * 2)) * SIDES))) * 24);
      pad.visible = u > BEAT.press - 0.012 && laid < PI * 2 * 1.12; // tapado por las vueltas, no se dibuja
      blood.visible = u < BEAT.wrap + 0.02;

      // ---------- Mano derecha ----------
      const s = mate ? 0 : FROM + min(TURNS, laid / (PI * 2)) * PITCH + WIDE / 2,
        reachR = mate ? 0.035 + 0.62 * (R - R0) + 0.03 : R;
      r.copy(side).multiplyScalar(cos(angle)).addScaledVector(up, sin(angle));
      // Dónde va el rollo: del bolsillo a la boca, el tirón, la herida, y de ahí alrededor del brazo.
      const rest = cab ? p.copy(cab.hand) : p.set(0.27, -0.52, -0.24);
      from.copy(rest);
      if (cab) flat.copy(cab.hand).lerp(spot, 0.35).add(q.set(0.03, 0.05, 0.02));
      else flat.set(0.022, -0.108, -0.275);
      const yank = ease((u - BEAT.rip + 0.012) / 0.028) * (1 - ease((u - BEAT.rip - 0.02) / 0.05));
      from.lerp(flat, ease((u - 0.02) / (BEAT.grab - 0.02)));
      from.addScaledVector(q.set(0.1, -0.055, -0.05), yank);
      const hit = ease((u - BEAT.rip - 0.012) / 0.06);
      flat.copy(spot).addScaledVector(axis, u < BEAT.wrap ? (mate ? 0 : WOUND_S) + (s - (mate ? 0 : WOUND_S)) * ease((u - BEAT.wrap + 0.03) / 0.03) : s).addScaledVector(r, reachR);
      from.lerp(flat, hit);
      // Al terminar baja por donde vino.
      const gone = ease((u - BEAT.seal - 0.105) / 0.085);
      from.lerp(cab ? p.copy(cab.hand) : p.set(0.24, -0.5, -0.24), max(gone, 1 - ease(seen)));

      // Codo a la derecha y un poco para afuera, según por dónde pasa la mano.
      p.set(0.62, -0.58, 0.55).addScaledVector(axis, mate ? 0 : -0.5).addScaledVector(r, 0.42);
      const d = backOf(angle);
      q.copy(side).multiplyScalar(cos(d)).addScaledVector(up, sin(d)).lerp(r, max(seal, 1 - ease((u - BEAT.wrap) / 0.03)));
      frame(p, q, goal);
      // Con el sobre: la palma hacia uno, a la altura de la boca.
      frame(p.set(0.74, -0.62, 0.28), q.set(0.12, 0.3 + 0.5 * yank, -0.94), turn);
      turn.slerp(goal, hit * (1 - gone));
      right.quaternion.copy(turn);
      const palm = ease((u - BEAT.seal + 0.015) / 0.03);
      right.position.copy(from).sub(p.copy(gripAt).lerp(flatAt, palm).applyQuaternion(right.quaternion));
      right.userData.grab(palm > 0.5 ? HANDS.flat : hold, rate);
      w.set(0, 0, PALM).applyQuaternion(right.quaternion).add(right.position);
      armR.userData.pose(w, q.set(0, 0, 1).applyQuaternion(right.quaternion), cab ? cab.shoulder : p.set(0.27, -0.34, 0.06), 1);
      right.visible = armR.visible = true;

      // ---------- Sobre, rollo y tira ----------
      packet.visible = u < BEAT.rip;
      roll.visible = !packet.visible && palm < 0.6 && u < BEAT.seal + 0.02;
      packet.position.copy(from);
      packet.quaternion.copy(right.quaternion).multiply(turn.setFromEuler(euler.set(0.5, 0.2, 1.35)));
      if (u >= BEAT.rip && !ripped) {
        // El pedazo que queda en los dientes se escupe y cae.
        ripped = true;
        drop.t = 0;
        drop.p.copy(from).add(q.set(-0.05, 0.035, 0.0));
        drop.v.set(-0.28, 0.12, -0.32);
      }
      drop.t += dt;
      scrap.visible = drop.t < 0.8;
      if (scrap.visible) {
        drop.v.y -= 3.2 * dt; // papel: el aire lo frena
        drop.p.addScaledVector(drop.v, dt);
        scrap.position.copy(drop.p);
        scrap.rotation.set(drop.t * 9 + 0.6, drop.t * 5, drop.t * 7);
      }
      roll.position.copy(from);
      const fat = 0.42 + 0.58 * thin;
      roll.scale.set(fat, 1, fat);
      if (hit < 1) roll.quaternion.copy(right.quaternion).multiply(turn.setFromEuler(euler.set(0, 0, PI / 2))).slerp(goal.setFromUnitVectors(p.set(0, 1, 0), axis), hit);
      else roll.quaternion.setFromUnitVectors(p.set(0, 1, 0), axis).multiply(turn.setFromAxisAngle(p.set(0, 1, 0), -spun * 14));
      tail.visible = u > BEAT.wrap - 0.004 && seal < 0.5;
      if (tail.visible) {
        const e = mate ? 0.034 : R0 + 0.002,
          a = strip.attributes.position;
        q.copy(spot).addScaledVector(axis, s).addScaledVector(side, cos(contact) * e).addScaledVector(up, sin(contact) * e);
        // Sale del rollo por el lado de afuera.
        p.copy(from).addScaledVector(r, 0.02 * fat);
        const slack = 0.016 * (1 - haul) * (n > 0.02 ? 1 : 0.2);
        for (let i = 0; i <= 6; i++) {
          const f = i / 6;
          w.lerpVectors(q, p, f);
          w.y -= slack * sin(f * PI);
          for (const [row, h] of [[0, -0.5], [1, 0.5]]) a.setXYZ(row * 7 + i, w.x + axis.x * WIDE * h, w.y + axis.y * WIDE * h, w.z + axis.z * WIDE * h);
        }
        a.needsUpdate = true;
        strip.computeVertexNormals();
      }
      // La vista acompaña: baja a mirar la herida, y cabecea al rasgar y en cada tirón.
      const nod = api.nod,
        soft = 1 - Math.exp(-dt * 10);
      nod.x += ((mate ? 0 : -0.035 * k + 0.022 * yank - 0.007 * haul - 0.012 * press) - nod.x) * soft;
      nod.z += ((mate ? 0 : 0.016 * k + 0.02 * yank + 0.005 * haul) - nod.z) * soft;
      return ease(seen) * (1 - 0.75 * ease((u - 0.93) / 0.07));
    },
  };
  return api;
}
const euler = new T.Euler();

// ---------- Tercera persona ----------
// Venda en el antebrazo izquierdo, y lo que lleva la derecha: el sobre o el rollo. fore: hueso del antebrazo
// (del codo hacia -Y); hand: el de la mano derecha.
let kit3 = null;
export function bandageFor(fore, hand) {
  if (!kit3) {
    const mat = new T.MeshStandardMaterial({ map: gauze(), roughness: 0.95, vertexColors: true, side: T.DoubleSide, envMapIntensity: 0.35 }),
      ring = new T.CylinderGeometry(1, 1, 0.12, 20, 24, true).translate(0, 0.06, 0),
      p = ring.attributes.position,
      uv = ring.attributes.uv,
      col = [],
      c = new T.Color(),
      red = new T.Color(0x7d1210);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        x = p.getX(i),
        z = p.getZ(i),
        // Vueltas encimadas, inclinadas como una hélice.
        f = (((y / 0.024 + Math.atan2(z, x) / (PI * 2)) % 1) + 1) % 1,
        r = 0.0505 + 0.0075 * (y / 0.12) + 0.0028 * f;
      p.setXYZ(i, x * r, y, z * r);
      const d = Math.hypot(y - 0.066, (Math.atan2(z, x) + 1.9) * 0.05);
      c.setRGB(0.81, 0.77, 0.67).lerp(red, sat(1.2 * (1 - d / 0.034)) * 0.85).multiplyScalar(f < 0.12 ? 0.72 : 1);
      col.push(c.r, c.g, c.b);
      uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 5);
    }
    ring.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    ring.computeVertexNormals();
    const spool = new T.CylinderGeometry(0.023, 0.023, 0.05, 14, 1);
    spool.setAttribute('color', new T.Float32BufferAttribute(Array(spool.attributes.position.count).fill([0.8, 0.76, 0.66]).flat(), 3));
    kit3 = { mat, ring, spool, pouch: pouch(), foil: new T.MeshStandardMaterial({ roughness: 0.46, vertexColors: true, side: T.DoubleSide }) };
  }
  const band = new T.Mesh(kit3.ring, kit3.mat),
    roll = new T.Mesh(kit3.spool, kit3.mat),
    packet = new T.Mesh(kit3.pouch, kit3.foil);
  band.position.y = -0.232;
  band.castShadow = true;
  fore.add(band);
  hand.add(roll, packet);
  roll.position.set(0, -0.012, 0);
  packet.rotation.set(0.4, 0.3, 1.3);
  const show = (n, item, spent) => {
    band.visible = n > 0.03;
    band.scale.y = max(0.05, n);
    packet.visible = item === 1;
    roll.visible = item === 2;
    roll.scale.x = roll.scale.z = 1 - 0.55 * spent;
  };
  show(0, 0, 0);
  return { show };
}
