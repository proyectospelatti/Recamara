import * as T from 'three';
// Brazo en primera persona con codo de verdad: la manga se vuelve a tender en cada cuadro
// siguiendo muñeca, codo y hombro, así el brazo se dobla y nunca queda como un palo recto.
const FORE = 0.265,
  UPPER = 0.3,
  // Sigue más allá del hombro, hacia atrás de la cámara: nunca se ve dónde termina la manga.
  TAIL = 0.45,
  FULL = 92,
  ROUND = 30;
const V = () => new T.Vector3();
const C1 = V(), C2 = V(), P = V(), D = V(), A = V(), U = V(), N = V(), back = V(), reach = V(), bend = V(), E = V(), prev = V();
const POCKET = globalThis.matchMedia?.('(pointer: coarse)').matches;
export function sleeve(material, RINGS = POCKET ? 62 : FULL, SIDES = POCKET ? 20 : ROUND) {
  const count = (RINGS + 1) * (SIDES + 1),
    pos = new Float32Array(count * 3),
    nor = new Float32Array(count * 3),
    col = new Float32Array(count * 3),
    spot = new Float32Array(count * 3),
    uv = new Float32Array(count * 2),
    idx = [],
    len = FORE + UPPER + TAIL;
  for (let j = 0; j <= RINGS; j++)
    for (let k = 0; k <= SIDES; k++) {
      const i = j * (SIDES + 1) + k,
        s = (j / RINGS) * len * 1000,
        a = (k / SIDES) * Math.PI * 2;
      // Lugar en la tela camuflada: queda pegado a la manga, no se corre al doblar el brazo.
      spot.set([Math.abs(a - Math.PI) * 0.05, s / 1000, 1], i * 3);
      const shade = j === 0 ? 0.6 : 1;
      col.set([shade, shade, shade], i * 3);
      uv.set([(k / SIDES) * 5, s / 72], i * 2);
      if (j && k) {
        const q = i - SIDES - 2;
        idx.push(q, q + 1, i - 1, i - 1, q + 1, i);
      }
    }
  // Todo lo que depende solo del lugar en la tela se calcula una vez: por cuadro queda apenas acomodar los puntos.
  const wide = SIDES + 1,
    turnC = Float32Array.from({ length: wide }, (_, k) => Math.cos((k / SIDES) * Math.PI * 2)),
    turnS = Float32Array.from({ length: wide }, (_, k) => Math.sin((k / SIDES) * Math.PI * 2)),
    base = new Float32Array(RINGS + 1), // grosor de cada anillo
    fold = new Float32Array(count), // pliegues
    pinch = new Float32Array(count), // arrugas apretadas del lado de adentro del codo
    tip = new Float32Array(count), // cuánto inclina la normal cada pliegue
    tipIn = new Float32Array(count);
  for (let j = 0; j <= RINGS; j++) {
    const s = (j / RINGS) * len,
      toElbow = (s - FORE) / 0.06,
      crease = Math.exp(-toElbow * toElbow);
    // Puño ajustado, antebrazo lleno, manga floja en el codo y brazo más grueso.
    base[j] = 0.0405 + 0.0105 * Math.sin(Math.min(1, s / 0.15) * Math.PI * 0.5) + 0.012 * T.MathUtils.smoothstep(s, FORE - 0.05, FORE + 0.16) - 0.004 * crease -
      // La boca de la manga entra debajo del puño del guante: nunca queda abierta a la vista.
      0.009 * (1 - T.MathUtils.smoothstep(s, 0, 0.03));
    for (let k = 0; k <= SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2,
        i = j * wide + k,
        oval = 1 + 0.05 * Math.abs(turnC[k]);
      fold[i] = (1 + 0.03 * Math.sin(s * 118 + Math.cos(a * 3) * 1.8) + 0.016 * Math.sin(a * 5 + s * 60)) * oval;
      pinch[i] = 0.075 * crease * Math.sin(s * 330 + Math.sin(a * 2)) * oval;
      // La normal se inclina con el pliegue: se nota la arruga aunque la malla sea liviana.
      tip[i] = -0.252 * Math.cos(s * 118 + Math.cos(a * 3) * 1.8);
      tipIn[i] = -0.54 * crease * Math.cos(s * 330 + Math.sin(a * 2));
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setAttribute('dye', new T.BufferAttribute(spot, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.name = 'sleeve';
  mesh.userData.elbow = E.clone();
  mesh.userData.wrist = E.clone();
  // wrist: centro del puño; out: hacia dónde sale el antebrazo de la mano; shoulder: hombro.
  mesh.userData.pose = (wrist, out, shoulder, side = -1, fixed = null) => {
    reach.subVectors(shoulder, wrist);
    const full = reach.length(),
      d = Math.min(full, FORE + UPPER - 0.012);
    // Si no llega, el hombro acompaña: queda fuera de cuadro.
    reach.divideScalar(full || 1);
    const end = C2.copy(wrist).addScaledVector(reach, d),
      along = (FORE * FORE - UPPER * UPPER + d * d) / (2 * d),
      h = Math.sqrt(Math.max(0, FORE * FORE - along * along));
    // El codo se abre hacia donde apunta la muñeca, y siempre algo para abajo y afuera.
    bend.copy(out).addScaledVector(D.set(0.45 * side, -0.75, 0), 0.6);
    bend.addScaledVector(reach, -bend.dot(reach));
    if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0);
    E.copy(wrist).addScaledVector(reach, along).addScaledVector(bend.normalize(), h);
    if (fixed) {
      // Codo puesto a mano (vendaje): el antebrazo queda recto y el hombro acompaña.
      bend.subVectors(fixed, E).addScaledVector(reach, 1e-4).normalize();
      E.copy(fixed);
      end.subVectors(shoulder, E).setLength(UPPER).add(E);
    }
    mesh.userData.elbow.copy(E);
    mesh.userData.wrist.copy(wrist);
    back.copy(shoulder).add(D.set(0.08 * side, -0.16, 0.3));
    const sx = end.x, sy = end.y, sz = end.z;
    // Curva: sale siguiendo la muñeca, dobla redondeado en el codo y termina en el hombro.
    const at = (t, o) => {
      const s = t * (FORE + UPPER + TAIL),
        r = 0.075;
      if (s > FORE + UPPER - 0.08) {
        // Curva suave hacia el cuerpo.
        const q = Math.min(1, (s - FORE - UPPER + 0.08) / (TAIL + 0.08));
        C1.set(sx, sy, sz).sub(E).normalize();
        N.set(sx, sy, sz).addScaledVector(C1, -0.08);
        o.copy(N).addScaledVector(C1, 0.3 * q * (1 - q)).lerp(back, q * q);
      } else if (s < FORE - r) o.lerpVectors(wrist, E, s / FORE);
      else if (s > FORE + r) o.set(sx, sy, sz).sub(E).multiplyScalar((s - FORE) / UPPER).add(E);
      else {
        const q = (s - FORE + r) / (2 * r);
        C1.lerpVectors(wrist, E, 1 - r / FORE);
        N.set(sx, sy, sz).sub(E).multiplyScalar(r / UPPER).add(E);
        o.set(0, 0, 0).addScaledVector(C1, (1 - q) * (1 - q)).addScaledVector(E, 2 * q * (1 - q)).addScaledVector(N, q * q);
      }
      // Los primeros centímetros respetan la dirección del puño.
      if (s < 0.09) {
        const w = 1 - s / 0.09;
        o.lerp(N.copy(wrist).addScaledVector(out, s), w * w * 0.85);
      }
      return o;
    };
    A.set(0, 0, 1);
    for (let j = 0; j <= RINGS; j++) {
      const t = j / RINGS;
      at(t, P);
      at(Math.min(1, t + 0.008), D).sub(at(Math.max(0, t - 0.008), prev)).normalize();
      U.crossVectors(D, A).normalize();
      A.crossVectors(U, D).normalize();
      const thick = base[j];
      for (let k = 0; k <= SIDES; k++) {
        const n = j * wide + k,
          i = n * 3,
          c = turnC[k],
          q = turnS[k];
        let x = A.x * c + U.x * q,
          y = A.y * c + U.y * q,
          z = A.z * c + U.z * q;
        const inner = Math.max(0, -(x * bend.x + y * bend.y + z * bend.z)),
          r = thick * (fold[n] + inner * pinch[n]);
        pos[i] = P.x + x * r;
        pos[i + 1] = P.y + y * r;
        pos[i + 2] = P.z + z * r;
        const lean = tip[n] + inner * tipIn[n];
        (x += D.x * lean), (y += D.y * lean), (z += D.z * lean);
        const one = 1 / Math.sqrt(x * x + y * y + z * z);
        nor[i] = x * one;
        nor[i + 1] = y * one;
        nor[i + 2] = z * one;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  return mesh;
}
