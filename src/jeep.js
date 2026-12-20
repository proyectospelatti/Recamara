import * as T from 'three';
import { parts, group, rad, shadow, label } from './parts.js';
import { height } from './map.js';
const black = 0x1c201f,
  tire = 0x272826,
  grey = 0x555647,
  steel = 0x797d75,
  dark = 0x383930;
let cache = [],
  wheelGeo,
  driverRig;
export function drivingHands(helm) {
  if (!driverRig) {
    let { rod, e, b, end } = parts();
    for (let s of [-1, 1]) {
      const x = s * 0.143,
        y = 0.098;
      // Guantes y mangas en el sistema de coordenadas del volante
      e(0x3e392c, [x, y, 0.032], [0.055, 0.052, 0.036], [0.02, 0, s * 0.58]);
      e(0x2b2922, [x + s * 0.014, y + 0.006, 0.053], [0.044, 0.034, 0.02], [0, 0.15, s * -0.88]);
      for (let i = 0; i < 4; i++) {
        let a = 0.42 + i * 0.137,
          u = 0.181 * Math.cos(a),
          v = 0.181 * Math.sin(a);
        rod(0x484336, [s * u, v, 0.042], [s * u * 1.135, v * 1.135, 0.006], 0.014, 0.013, 9);
        e(0x343128, [s * u * 1.1, v * 1.1, 0.027], [0.015, 0.014, 0.016]);
        rod(0x3b362c, [s * u * 1.135, v * 1.135, 0.006], [s * u * 1.04, v * 1.04, -0.033], 0.013, 0.011, 9);
      }
      rod(0x494131, [s * 0.132, 0.07, 0.054], [s * 0.087, 0.108, 0.027], 0.02, 0.016);
      e(0x3d382e, [s * 0.087, 0.108, 0.027], [0.016, 0.017, 0.017]);
      rod(0x33312b, [x, y, 0.026], [s * 0.196, 0.031, 0.102], 0.04, 0.055);
      rod(0x2c302a, [s * 0.182, 0.042, 0.09], [s * 0.228, 0.008, 0.119], 0.056, 0.061);
      rod(0x51513e, [s * 0.225, 0.01, 0.117], [s * 0.355, -0.092, 0.304], 0.063, 0.079);
      for (let j = 0; j < 6; j++)
        rod(
          j % 2 ? 0x626248 : 0x434536,
          [s * (0.219 + 0.023 * j), 0.016 - j * 0.017, 0.115 + j * 0.031],
          [s * (0.241 + 0.023 * j), -0.005 - 0.017 * j, 0.144 + 0.031 * j],
          0.068 + 0.003 * j,
          0.061 + 0.002 * j,
          11,
        );
    }
    driverRig = end();
  }
  if (driverRig.parent !== helm) helm.add(driverRig);
}
export function hideHands() {
  driverRig?.removeFromParent();
}
function rubber() {
  if (wheelGeo) return wheelGeo.clone();
  const { b, rod, ring, end } = parts();
  rod(tire, [-0.167, 0, 0], [0.167, 0, 0], 0.434, 0.434, 28);
  ring(black, [0, 0, 0], 0.3, 0.15, [0, rad, 0], 32);
  for (let a = 0; a < Math.PI * 2 - 0.01; a += Math.PI / 15) {
    b(black, [0, 0.443 * Math.cos(a), 0.443 * Math.sin(a)], [0.336, 0.034, 0.057], [a, 0.16, 0]);
  }
  for (let s of [-1, 1]) {
    let x = 0.17 * s;
    ring(black, [x, 0, 0], 0.356, 0.019, [0, rad, 0]);
    ring(grey, [x, 0, 0], 0.235, 0.017, [0, rad, 0]);
    rod(dark, [x * 0.96, 0, 0], [x * 1.13, 0, 0], 0.228, 0.209, 20);
    rod(grey, [x * 1.12, 0, 0], [x * 1.36, 0, 0], 0.12, 0.095);
    for (let i = 0; i < 8; i++) {
      let y = Math.cos((i * Math.PI) / 4),
        z = Math.sin((i * Math.PI) / 4);
      rod(black, [x, y * 0.172, z * 0.172], [x * 1.14, y * 0.172, z * 0.172], 0.031, 0.027, 8);
      rod(steel, [x * 1.32, 0.074 * y, 0.074 * z], [x * 1.42, 0.074 * y, 0.074 * z], 0.014, 0.014, 6);
    }
  }
  wheelGeo = end();
  // Cubiertas con tierra seca pegada
  const c = wheelGeo.geometry.attributes.color,
    dirt = new T.Color(0x7a6a50),
    col = new T.Color();
  for (let i = 0; i < c.count; i++) {
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(dirt, 0.3);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  return wheelGeo;
}
// Barro salpicado en la parte baja y polvo sobre las superficies horizontales.
export function weather(geo, base = 0) {
  const p = geo.attributes.position,
    c = geo.attributes.color,
    n = geo.attributes.normal,
    mud = new T.Color(0x4a3c2c),
    dry = new T.Color(0x9a845f),
    dust = new T.Color(0xb3a079),
    col = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i) + base,
      z = p.getZ(i);
    const splash = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 4.3) * Math.cos(z * 7.7 - x * 3.1);
    const low = Math.min(1, Math.max(0, (1.02 - y) / 0.55)) * (0.55 + 0.45 * splash);
    const top = n ? Math.max(0, n.getY(i)) ** 3 * 0.22 : 0;
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    const fleck = Math.sin(x * 31 + y * 17) * Math.sin(z * 23 - y * 29) > 0.55 ? 1 : 0;
    col.lerp(dry, 0.55 * low).lerp(mud, 0.5 * low * fleck).lerp(dust, top);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  c.needsUpdate = true;
}
export function jeep(team) {
  if (cache[team]) return cache[team].clone();
  let v = group(),
    { b, rod, ring, e, end } = parts(),
    olive = team ? 0x907b56 : 0x535844,
    lit = team ? 0xad9767 : 0x6d7359,
    flag = team ? 0xdb7d36 : 0x509cb6;
  v.add(shadow(3.65, 7.4));
  // Bastidor y capó
  b(black, [0, 0.53, 0], [1.48, 0.31, 4.05]);
  b(olive, [0, 0.806, 0], [1.93, 0.27, 4.18], null, 0.033);
  b(olive, [0, 1.03, -1.34], [1.82, 0.5, 1.52], null, 0.037);
  b(lit, [0, 1.28, -1.355], [1.856, 0.086, 1.5], [0.05, 0, 0], 0.022);
  b(black, [0, 1.314, -1.14], [0.76, 0.056, 0.46], [0.05, 0, 0]);
  for (let i = 0; i < 10; i++) b(dark, [0, 1.34, -0.934 - i * 0.042], [0.738, 0.024, 0.026], [0.13, 0, 0]);
  b(dark, [0, 1.221, -0.59], [1.89, 0.27, 0.19], null, 0.025);
  b(black, [0, 1.36, -0.59], [1.91, 0.049, 0.208], null, 0.022);
  b(black, [0, 0.985, -2.102], [1.02, 0.432, 0.026]);
  for (let i = -6; i <= 6; i++) b(olive, [i * 0.078, 0.99, -2.13], [0.04, 0.42, 0.07]);
  b(black, [0, 0.62, -2.183], [2.045, 0.195, 0.186], null, 0.025);
  b(grey, [0, 0.62, 2.142], [2.04, 0.18, 0.184], null, 0.02);
  rod(black, [-0.62, 1.192, -2.272], [0.62, 1.192, -2.272], 0.032);
  // Carrocería, interior y jaula
  b(olive, [0, 1.017, 1.38], [1.93, 0.255, 1.42]);
  b(black, [0, 1.17, 1.36], [1.69, 0.08, 1.24]);
  b(olive, [0, 1.24, 2], [1.96, 0.36, 0.155]);
  b(lit, [0, 1.432, 2.022], [1.93, 0.046, 0.147]);
  for (let s of [-1, 1]) {
    for (let z of [-1.415, 1.4]) {
      let wheel = rubber();
      wheel.position.set(0.878 * s, 0.46, z);
      wheel.name = 'wheel';
      v.add(wheel);
      b(black, [0.888 * s, 0.747, z], [0.268, 0.501, 1.025], null, 0.09);
      b(olive, [0.904 * s, 0.992, z], [0.318, 0.097, 1.128], null, 0.027);
      for (let dir of [-1, 1])
        b(olive, [0.908 * s, 0.799, z + 0.568 * dir], [0.309, 0.482, 0.092], [dir * 0.44, 0, 0]);
    }
    b(olive, [0.924 * s, 1.054, 0.174], [0.106, 0.395, 1.352], null, 0.029);
    b(lit, [0.928 * s, 1.257, 0.153], [0.114, 0.043, 1.44]);
    b(olive, [s * 0.927, 1.243, 1.389], [0.113, 0.377, 1.275]);
    b(black, [s * 0.99, 1.133, 0.575], [0.045, 0.042, 0.18]);
    b(flag, [s * 0.988, 1.063, 0.2], [0.012, 0.28, 0.087]);
    rod(black, [0.993 * s, 0.525, -0.77], [0.993 * s, 0.525, 0.76], 0.045);
    rod(olive, [0.927 * s, 1.27, -0.599], [0.918 * s, 1.986, -0.339], 0.044);
    rod(olive, [0.914 * s, 1.23, 0.755], [0.914 * s, 1.991, 0.705], 0.046);
    rod(olive, [0.913 * s, 1.42, 1.66], [0.914 * s, 1.974, 0.699], 0.041);
    rod(black, [0.942 * s, 1.27, -0.484], [1.075 * s, 1.49, -0.52], 0.022);
    b(black, [s * 1.076, 1.508, -0.513], [0.188, 0.205, 0.068], [0, -s * 0.32, 0], 0.016);
    b(steel, [s * 1.07, 1.51, -0.476], [0.154, 0.177, 0.013], [0, -s * 0.32, 0]);
    rod(dark, [0.721 * s, 1.062, -2.06], [0.721 * s, 1.062, -2.139], 0.144);
    rod(0xd2cba6, [0.721 * s, 1.062, -2.135], [0.721 * s, 1.062, -2.15], 0.114);
    rod(black, [0.59 * s, 0.613, -2.27], [0.59 * s, 1.192, -2.27], 0.034);
    b(0xf29635, [0.741 * s, 0.86, -2.124], [0.187, 0.075, 0.057]);
    b(0xa43a26, [0.858 * s, 1.205, 2.09], [0.127, 0.24, 0.044], null, 0.01);
    rod(black, [0.55 * s, 1.372, -0.55], [0.08 * s, 1.4, -0.533], 0.009);
    b(dark, [s * 0.46, 1.021, 0.14], [0.646, 0.136, 0.703], null, 0.052);
    b(dark, [s * 0.46, 1.334, 0.39], [0.678, 0.786, 0.151], [0.14, 0, 0], 0.066);
    b(grey, [s * 0.46, 1.755, 0.455], [0.417, 0.231, 0.172], [0.14, 0, 0], 0.049);
  }
  b(olive, [0, 2, 0.184], [1.983, 0.093, 1.208], null, 0.045);
  b(dark, [0, 1.937, -0.361], [1.91, 0.088, 0.086]);
  b(grey, [0, 1.096, -0.442], [0.426, 0.427, 0.169], null, 0.025);
  for (let i = 0; i < 4; i++) {
    let x = -0.6 + i * 0.104;
    rod(black, [x, 1.266, -0.493], [x, 1.266, -0.477], 0.049);
    rod(0xede3ca, [x, 1.266, -0.476], [x + 0.024, 1.273, -0.476], 0.003);
  }
  rod(black, [-0.46, 1.158, -0.51], [-0.46, 1.27, -0.295], 0.041);
  // Rueda de auxilio, bidón y antena
  let spare = rubber();
  spare.position.set(-0.24, 1.205, 2.24);
  spare.rotation.y = rad;
  v.add(spare);
  b(olive, [0.61, 1.404, 1.661], [0.36, 0.65, 0.315], null, 0.028);
  b(grey, [0.62, 1.724, 1.669], [0.242, 0.079, 0.082]);
  rod(black, [-0.806, 1.352, 1.94], [-0.827, 2.996, 2.04], 0.017, 0.006, 6);
  for (let z of [2.095, -2.15]) {
    let plate = label(team ? 'V2 • 174' : 'V1 • 172');
    plate.scale.set(0.523, 0.109, 1);
    plate.position.set(z > 0 ? 0.503 : 0, z > 0 ? 1.249 : 0.778, z);
    if (z < 0) plate.rotation.y = Math.PI;
    v.add(plate);
  }
  const body = end(true);
  weather(body.geometry);
  body.name = 'body';
  v.add(body);
  ring(black, [0, 0, 0], 0.177, 0.019);
  for (let i = 0; i < 3; i++)
    rod(dark, [0, 0, 0], [0.17 * Math.sin(i * 2.094), -0.17 * Math.cos(i * 2.094), 0], 0.018);
  rod(black, [0, 0, -0.028], [0, 0, 0.025], 0.054);
  let helm = end();
  helm.name = 'helm';
  helm.position.set(-0.46, 1.265, -0.296);
  v.add(helm);
  // El molde queda guardado aparte: cada 4×4 del juego es una copia limpia.
  cache[team] = v;
  return v.clone();
}
export function tilt(v, half = 1.4) {
  let { x, z, yaw } = v,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    Math.atan((height(x - s * half, z - c * half) - height(x + s * half, z + c * half)) / (half * 2)),
    Math.atan((height(x + c, z - s) - height(x - c, z + s)) / 2),
  ];
}
export function updateJeep(obj, v, dt, steer = 0) {
  obj.visible = v.hp > 0;
  if (!obj.visible) return;
  let [pitch, roll] = tilt(v),
    u = obj.userData;
  // Suspensión: la carrocería sigue al terreno con algo de retardo, se hunde al acelerar o
  // frenar y se inclina hacia afuera en las curvas.
  const speed = v.speed || 0,
    accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00042, -0.07, 0.07);
  const squat = T.MathUtils.clamp(accel * 0.0045, -0.05, 0.05);
  if (u.pitch === undefined) Object.assign(u, { pitch, roll, y: v.y });
  const k = 1 - Math.exp(-dt * 7);
  u.pitch += (pitch + squat - u.pitch) * k;
  u.roll += (roll + lean - u.roll) * k;
  u.y += (v.y - u.y) * (1 - Math.exp(-dt * 16));
  obj.position.set(v.x, u.y + 0.018, v.z);
  obj.rotation.set(u.pitch, v.yaw, u.roll, 'YXZ');
  for (let m of obj.children) {
    if (m.name === 'wheel') {
      m.rotation.order = 'YXZ';
      m.rotation.x -= (speed * dt) / 0.46;
      // Las ruedas delanteras (z negativo) doblan con el volante.
      if (m.position.z < 0) m.rotation.y = -steer * 0.5;
    }
    if (m.name === 'helm')
      m.rotation.set(-0.39, 0, T.MathUtils.lerp(m.rotation.z, -steer * 1.9, 1 - Math.exp(-dt * 14)));
  }
}

// Abolladuras: hunde y arruga la carrocería en la zona del golpe y deja el metal raspado.
// dents = [frente, cola, izquierda, derecha], de 0 a 1.
const scratch = new T.Color(0x2e2c27),
  bare = new T.Color(0x8d8c84);
export function deformJeep(obj, dents) {
  const key = dents.map((d) => Math.round(d * 24)).join(',');
  if (obj.userData.dentKey === key) return;
  obj.userData.dentKey = key;
  const body = obj.getObjectByName('body');
  if (!body) return;
  if (!obj.userData.base) {
    // Cada 4×4 necesita su propia copia para deformarse por separado.
    body.geometry = body.geometry.clone();
    obj.userData.base = {
      pos: Float32Array.from(body.geometry.attributes.position.array),
      col: Float32Array.from(body.geometry.attributes.color.array),
    };
  }
  const P = body.geometry.attributes.position,
    C = body.geometry.attributes.color,
    { pos, col } = obj.userData.base,
    c = new T.Color();
  const [front, rear, left, right] = dents;
  const sat = (x) => Math.max(0, Math.min(1, x));
  for (let i = 0; i < P.count; i++) {
    let x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    // Ruido fijo por posición: arrugas irregulares, no un hundimiento liso.
    const n = Math.sin(x * 23.1 + y * 17.3) * Math.cos(z * 19.7 - y * 11.2),
      n2 = Math.sin(x * 7.3 - z * 5.1 + y * 9.7);
    const tf = sat((-z - 1.15) / 1.05) ** 1.4 * front,
      tr = sat((z - 1.35) / 0.85) ** 1.4 * rear,
      tl = sat((-x - 0.62) / 0.38) * left * (0.55 + 0.45 * Math.sin(z * 2.3 + 1)),
      tg = sat((x - 0.62) / 0.38) * right * (0.55 + 0.45 * Math.sin(z * 2.1 - 0.7));
    // Frente y cola se acortan; la chapa se pliega en acordeón y el capó se levanta en pico.
    const fold = Math.sin(z * 14 + x * 3) * 0.5 + 0.5;
    z += 0.72 * tf - 0.6 * tr;
    y += (n * 0.08 + n2 * 0.04) * (tf + tr) + 0.16 * tf * fold * sat((y - 0.85) / 0.5) - 0.06 * tr * sat((y - 0.9) / 0.5);
    // Costados: cuenco hundido con arrugas.
    x += 0.34 * tl - 0.34 * tg;
    y += n * 0.05 * (tl + tg);
    x *= 1 - 0.08 * (tf + tr);
    P.setXYZ(i, x, y, z);
    // Raspones: chapa clara donde se pelo la pintura y pliegues oscuros.
    const wear = Math.min(1, tf + tr + tl + tg);
    c.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
    if (n2 > 0.35) c.lerp(bare, 0.7 * wear);
    else if (n < -0.3) c.lerp(scratch, 0.8 * wear);
    else c.lerp(scratch, 0.3 * wear);
    C.setXYZ(i, c.r, c.g, c.b);
  }
  P.needsUpdate = C.needsUpdate = true;
  body.geometry.computeVertexNormals();
}
