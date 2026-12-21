import * as T from 'three';
import { parts, label, group, rad, V } from './parts.js';
import { fitKit, scopeLensMaterial, SUPP, LASER, SCOPE } from './kit.js';
const k = 0x1a1d1c,
  d = 0x303331,
  g = 0x51554e,
  l = 0x717267,
  s = 0x9c9983,
  br = 0x736b53;
let small;
export function rifle(detail = false) {
  if (!detail && small) return small.clone();
  let root = group(),
    { b, e, ring, rod, end } = parts(),
    round = detail ? 0.005 : 0;
  // Culata telescópica, carrillera y tubo
  rod(k, [0, 0.08, 0.04], [0, 0.08, 0.277], 0.019);
  b(d, [0, 0.064, 0.215], [0.045, 0.063, 0.148], null, round);
  b(g, [0, 0.09, 0.211], [0.058, 0.036, 0.143], null, round);
  b(k, [0, 0.041, 0.282], [0.053, 0.133, 0.025], [0.08, 0, 0], round);
  b(d, [0, 0.012, 0.238], [0.037, 0.03, 0.092], [0.56, 0, 0]);
  b(k, [0, 0.006, 0.012], [0.039, 0.105, 0.047], [0.29, 0, 0], round);
  b(g, [0, -0.043, 0.027], [0.042, 0.011, 0.051], [0.29, 0, 0]);
  b(k, [0, 0.012, -0.038], [0.015, 0.008, 0.057]);
  b(d, [0, 0.027, -0.03], [0.009, 0.025, 0.009], [0.24, 0, 0]);
  // Cajón de mecanismos y guardamanos ventilado
  b(g, [0, 0.061, -0.036], [0.052, 0.052, 0.184], null, round);
  b(d, [0, 0.094, -0.045], [0.056, 0.047, 0.211], null, round);
  rod(d, [0, 0.089, -0.154], [0, 0.089, -0.438], 0.036, 0.034, 8);
  b(g, [0, 0.089, -0.301], [0.068, 0.046, 0.242], null, round);
  b(d, [0, 0.11, -0.29], [0.051, 0.029, 0.271], null, round);
  b(k, [0, 0.064, -0.3], [0.054, 0.03, 0.26], null, round);
  rod(k, [0, 0.09, -0.43], [0, 0.09, -0.612], 0.011);
  for (let z of [-0.452, -0.576, -0.606]) rod(d, [0, 0.09, z + 0.011], [0, 0.09, z - 0.011], 0.0155);
  b(d, [0, 0.12, -0.184], [0.029, 0.012, 0.492]);
  for (let i = 0; i < (detail ? 43 : 15); i++) {
    let z = 0.053 - i * (detail ? 0.01125 : 0.032);
    b(i % 4 === 0 ? 0x434743 : 0x393e3b, [0, 0.129, z], [0.037, 0.008, detail ? 0.007 : 0.023]);
  }
  for (let side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      b(k, [0.034 * side, 0.09, -0.199 - i * 0.033], [0.002, 0.012, 0.023], null, detail ? 0.0008 : 0);
      b(k, [0.022 * side, 0.115, -0.2 - i * 0.033], [0.003, 0.012, 0.02], [0, 0, side * 0.78]);
    }
    if (detail) {
      for (let z of [-0.285, -0.17, -0.123, -0.004, 0.032]) {
        let x = side * (z < -0.145 ? 0.034 : 0.028),
          y = z < -0.145 ? 0.075 : 0.063;
        rod(l, [x, y, z], [x + side * 0.002, y, z], 0.004, 0.004, 8);
        rod(k, [x, y, z], [x + side * 0.0026, y, z], 0.002, 0.002, 6);
      }
      b(k, [0.028 * side, 0.09, -0.069], [0.005, 0.018, 0.078], null, 0.002);
      b(l, [side * 0.031, 0.09, -0.073], [0.003, 0.011, 0.061]);
      b(k, [side * 0.022, 0.118, 0.052], [0.054, 0.012, 0.02], [0, 0.1 * side, 0], 0.003);
      b(g, [side * 0.026, 0.139, -0.022], [0.01, 0.021, 0.07], null, 0.002);
    }
  }
  b(d, [0, 0.046, -0.1], [0.056, 0.04, 0.067], [0.07, 0, 0], round);
  b(k, [0, 0.03, -0.307], [0.035, 0.082, 0.041], [-0.22, 0, 0], round);
  // Mira tubular: ventana abierta y anillos de goma
  b(k, [0, 0.145, -0.019], [0.044, 0.025, 0.084], null, round);
  b(g, [0, 0.155, -0.019], [0.064, 0.015, 0.075], null, round);
  // El tubo de la mira va en una pieza aparte: se saca al montar la mira 2× (kit.js).
  root.add(end(true));
  for (let z of [-0.066, 0.025]) ring(d, [0, 0.194, z], 0.036, 0.006, undefined, detail ? 40 : 14);
  for (let i = 0; i < (detail ? 36 : 16); i++) {
    let a = (i * Math.PI * 2) / (detail ? 36 : 16);
    b(
      d,
      [0.035 * Math.cos(a), 0.194 + 0.035 * Math.sin(a), -0.021],
      [0.007, detail ? 0.007 : 0.015, 0.09],
      [0, 0, a],
    );
  }
  rod(k, [0.031, 0.194, -0.021], [0.055, 0.194, -0.021], 0.017);
  rod(g, [0.05, 0.194, -0.021], [0.06, 0.194, -0.021], 0.018);
  rod(k, [0, 0.226, -0.023], [0, 0.244, -0.023], 0.015);
  if (detail) {
    for (let z of [0.03, 0.022, -0.055, -0.073])
      ring(z === 0.022 ? l : k, [0, 0.194, z], 0.0365, 0.003, undefined, 40);
    for (let i = 0; i < 24; i++) {
      let a = (i * Math.PI) / 12;
      rod(
        g,
        [0.015 * Math.sin(a), 0.234, -0.023 + 0.015 * Math.cos(a)],
        [0.015 * Math.sin(a), 0.243, -0.023 + 0.015 * Math.cos(a)],
        0.0013,
        0.0013,
        5,
      );
    }
    b(s, [0, 0.237, -0.007], [0.002, 0.004, 0.002]);
  }
  const sight = end(true);
  sight.name = 'sight';
  root.add(sight);
  if (detail) {
    b(k, [0, 0.139, 0.041], [0.026, 0.016, 0.019], null, 0.003);
    for (let i of [-1, 1]) {
      rod(d, [i * 0.013, 0.134, 0.043], [i * 0.013, 0.156, 0.043], 0.004);
      rod(l, [i * 0.013, 0.149, 0.048], [i * 0.013, 0.152, 0.048], 0.0015);
    }
    let txt = label('A  R   •   0  4');
    txt.position.set(0, 0.104, 0.062);
    txt.scale.set(0.057, 0.011, 1);
    root.add(txt);
    let lens = new T.Mesh(
      new T.CircleGeometry(0.032, 32),
      new T.MeshBasicMaterial({ color: 0x579f91, transparent: true, opacity: 0.115, depthWrite: false }),
    );
    lens.position.set(0, 0.194, 0.027);
    sight.add(lens);
    let dot = new T.Mesh(new T.CircleGeometry(0.00115, 12), new T.MeshBasicMaterial({ color: 0xff3820 }));
    dot.position.set(0, 0.194, 0.031);
    dot.name = 'dot';
    sight.add(dot);
  }
  root.add(end(true));
  for (let i = 0; i < 4; i++) {
    b(i === 0 ? g : d, [0, -i * 0.033, -0.005 * i * i], [0.037, 0.046, 0.06], [i * 0.18, 0, 0], round);
    if (detail)
      for (let a of [-1, 1])
        b(k, [a * 0.019, -i * 0.033, -0.005 * i * i], [0.002, 0.022, 0.04], [i * 0.18, 0, 0]);
  }
  let mag = end(true);
  mag.position.set(0, 0.026, -0.1);
  mag.name = 'mag';
  root.add(mag);
  let flash = group();
  flash.name = 'flash';
  flash.position.set(0, 0.09, -0.624);
  const flame = new T.MeshBasicMaterial({
    color: 0xffdb82,
    transparent: true,
    blending: T.AdditiveBlending,
    opacity: 0.92,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    let a = i * 2.4,
      m = new T.Mesh(new T.ConeGeometry(0.026, 0.18 / (1 + i * 0.21), 6), flame);
    m.position.z = -0.046;
    m.rotation.set(-rad + Math.sin(a) * 0.43, 0, Math.cos(a) * 0.48);
    flash.add(m);
  }
  if (detail) {
    // Estrella frontal y halo: se giran y escalan distinto en cada disparo.
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.translate(64, 64);
    for (const [a, l, w] of [[0, 62, 9], [1.57, 44, 8], [3.14, 54, 9], [-1.57, 38, 7], [0.8, 28, 5], [-2.3, 30, 5]]) {
      x.save();
      x.rotate(a);
      const g = x.createLinearGradient(0, 0, l, 0);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(0, -w);
      x.quadraticCurveTo(l / 2, -w / 2, l, 0);
      x.quadraticCurveTo(l / 2, w / 2, 0, w);
      x.fill();
      x.restore();
    }
    const core = x.createRadialGradient(0, 0, 0, 0, 0, 30);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.5, 'rgba(255,220,160,.5)');
    core.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = core;
    x.fillRect(-64, -64, 128, 128);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const star = new T.Mesh(
      new T.PlaneGeometry(0.2, 0.2),
      new T.MeshBasicMaterial({ map: tex, color: 0xffd08a, transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    );
    star.name = 'star';
    star.position.z = -0.03;
    flash.add(star);
    const side = star.clone();
    side.name = 'side';
    side.rotation.y = Math.PI / 2;
    side.scale.set(1.6, 0.55, 1);
    side.position.z = -0.08;
    flash.add(side);
  }
  flash.visible = false;
  root.add(flash);
  root.userData.detail = detail;
  if (!detail) small = root;
  return root;
}
function arm(side) {
  let { b, e, rod, end } = parts(),
    gl = 0x413e32,
    cloth = 0x62654a,
    leather = 0x302e28;
  const left = side < 0;
  // origen de la mano en la empuñadura
  let wrist = left ? [-0.067, -0.021, 0.052] : [0.036, -0.027, 0.064],
    elbow = left ? [-0.496, -0.128, 0.338] : [0.153, -0.214, 0.32];
  rod(cloth, wrist, elbow, 0.046, 0.084, 14);
  for (let i = 0; i < 12; i++) {
    let p = V(...wrist).lerp(V(...elbow), (i + 1) / 14),
      q = p.clone().lerp(V(...elbow), 0.1),
      r = 0.044 + 0.003 * i;
    rod([0x4d513a, 0x565b43, 0x747153, 0x626449][i % 4], p.toArray(), q.toArray(), r + 0.005, r - 0.002, 13);
  }
  let u = V(...wrist),
    v = V(...elbow);
  rod(leather, u.toArray(), u.clone().lerp(v, 0.165).toArray(), 0.051, 0.054);
  rod(gl, u.clone().lerp(v, 0.03).toArray(), u.clone().lerp(v, 0.136).toArray(), 0.052, 0.055);
  if (left) {
    for (let j = 0; j < 6; j++)
      b(
        j % 2 ? 0x555748 : 0x686657,
        [-0.084 - j * 0.005, -0.017 + j * 0.001, 0.049 + j * 0.004],
        [0.006, 0.079, 0.082],
        [0.08, 0.6, -0.13],
      );
  }
  e(gl, [side * 0.032, -0.008, 0.018], [0.035, 0.055, 0.059], [0, 0, -side * 0.3]);
  e(leather, [side * 0.052, -0.003, 0.005], [0.022, 0.046, 0.041], [0, 0, -side * 0.3]);
  for (let i = 0; i < 4; i++) {
    let y = 0.021 - i * 0.019,
      x = side * (0.037 - 0.002 * i),
      tip = left ? -0.021 : -0.023;
    let a = [x, y, -0.006],
      h = [x * 0.68, y, tip - 0.012],
      c = [-side * 0.016, y - 0.002, tip - 0.014];
    rod(gl, a, h, 0.013, 0.012, 8);
    rod(gl, h, c, 0.012, 0.009, 8);
    e(leather, h, [0.012, 0.012, 0.013]);
    e(gl, c, [0.009, 0.009, 0.009]);
    e(0x53503f, [x * 1.34, y, -0.009], [0.012, 0.011, 0.015]);
  }
  rod(gl, [side * 0.023, 0.017, 0.057], [-side * 0.028, 0.027, 0.023], 0.021, 0.016);
  e(gl, [-side * 0.025, 0.029, 0.019], [0.017, 0.017, 0.025]);
  if (left) {
    rod(gl, [-0.04, 0.014, 0.023], [-0.038, 0.043, -0.055], 0.016, 0.013);
    e(gl, [-0.036, 0.042, -0.055], [0.013, 0.013, 0.019]);
  }
  let arm = end();
  grainArm(arm);
  return arm;
}
function grainArm(mesh) {
  let { position: p, color: c } = mesh.geometry.attributes;
  for (let j = 0; j < p.count; j += 3) {
    let z = p.getZ(j),
      x = p.getX(j),
      y = p.getY(j);
    if (z < 0.134) continue;
    let a = Math.sin(z * 228 + x * 109) + Math.cos(y * 140 + x * 128) + Math.cos(y * 679 + z * 77),
      v = a > 1.6 ? 0.54 : a < -0.97 ? 1.28 : 1;
    for (let i = j; i < j + 3; i++) c.setXYZ(i, c.getX(i) * v, c.getY(i) * v, c.getZ(i) * v);
  }
}
export function firstPerson() {
  let scene = new T.Scene(),
    cam = new T.PerspectiveCamera(60, 2, 0.01, 4),
    rig = group(),
    gun = rifle(true),
    lh = arm(-1),
    rh = arm(1);
  rig.add(gun, lh, rh);
  scene.add(rig, new T.HemisphereLight(0xfff8eb, 0xb8ae97, 1.68));
  let sun = new T.DirectionalLight(0xffe4b9, 2.5);
  sun.position.set(-2, 4, 1);
  scene.add(sun);
  let sky = new T.DirectionalLight(0xcae4ff, 1);
  sky.position.set(2, 1, -1);
  scene.add(sky);
  let mag = gun.getObjectByName('mag'),
    dot = gun.getObjectByName('dot'),
    dotHome = dot.position.clone(),
    dotAim = new T.Vector3(),
    flash = gun.getObjectByName('flash'),
    star = flash.getObjectByName('star'),
    side = flash.getObjectByName('side'),
    sway = 0,
    last = 0,
    kick = 0,
    clock = -1,
    // Mezclas con resorte críticamente amortiguado: arrancan y frenan suave, sin el tirón del
    // primer cuadro que tiene una mezcla exponencial simple.
    runBlend = 0,
    runVel = 0,
    moveBlend = 0,
    moveVel = 0,
    // Peso al apuntar: el arma acompaña la mirada con retraso y se acomoda al frenar.
    lagY = 0,
    lagYV = 0,
    lagP = 0,
    lagPV = 0,
    adsLag = 0,
    adsVel = 0,
    // Fase del balanceo al caminar. Se acumula para que cambiar de ritmo (trotar ↔ correr)
    // no haga saltar el arma: multiplicar el tiempo total por una frecuencia que cambia
    // la hacía sacudirse varias veces en el medio segundo de la transición.
    stride = 0;
  // Retroceso con resorte amortiguado: empuje atrás, cabeceo arriba y un desvío lateral al azar.
  const recoil = { z: 0, vz: 0, p: 0, vp: 0, y: 0, vy: 0 };
  const spring = (k, d, dt) => {
    for (const [x, v] of [['z', 'vz'], ['p', 'vp'], ['y', 'vy']]) {
      recoil[v] += (-k * recoil[x] - d * recoil[v]) * dt;
      recoil[x] += recoil[v] * dt;
    }
  };
  // Luz del fogonazo sobre las manos y el arma. Siempre existe para no recompilar materiales.
  const blaze = new T.PointLight(0xffb060, 0, 1.6, 2);
  scene.add(blaze);
  const ease = (x, v, target, w, dt) => {
    // Un paso de resorte críticamente amortiguado (w = rapidez). Devuelve [posición, velocidad].
    const e = Math.exp(-w * dt),
      d = x - target,
      j = (v + w * d) * dt;
    return [target + (d + j) * e, (v - w * j) * e];
  };
  const draw = function (renderer, aspect, t, ads, run, moving, fire, reload, dy, toss = 0, lift = 0) {
    if (fire > last + 0.3) {
      // Disparo nuevo: forma distinta cada vez y un pequeño golpe lateral.
      star.rotation.z = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 0.55;
      star.scale.set(s, s, 1);
      side.scale.set(1.2 + Math.random() * 0.9, 0.45 + Math.random() * 0.25, 1);
      side.rotation.x = Math.random() * Math.PI;
      flash.rotation.z = Math.random() * Math.PI * 2;
      kick = (Math.random() - 0.5) * 0.02;
      recoil.vz += 0.75;
      recoil.vp += 1.4 + Math.random() * 0.5;
      recoil.vy += (Math.random() - 0.5) * 1.1;
    }
    last = fire;
    kick *= 0.8;
    const dt = clock < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, t - clock));
    clock = t;
    for (let i = 0; i < 2; i++) spring(260, 22, dt / 2);
    [runBlend, runVel] = ease(runBlend, runVel, run, 13, dt);
    run = Math.min(1, Math.max(0, runBlend));
    [moveBlend, moveVel] = ease(moveBlend, moveVel, moving, 12, dt);
    moving = Math.min(1, Math.max(0, moveBlend));
    // Inercia del arma: girar la empuja en contra y un resorte apenas sub-amortiguado la trae de
    // vuelta, así al frenar se pasa un poquito y se asienta. En reposo vuelve exacto al centro.
    const heft = 0.6 + 0.4 * ads;
    const targetY=-.038*Math.tanh(dy/(dt*3.2))*heft;
    const targetP=-.03*Math.tanh(lift/(dt*3.2))*heft;
    for (let i = 0; i < 2; i++) {
      lagYV += (196*(targetY-lagY) - 28*lagYV) * (dt / 2);
      lagY += lagYV * (dt / 2);
      lagPV += (196*(targetP-lagP) - 28*lagPV) * (dt / 2);
      lagP += lagPV * (dt / 2);
      // Al subir el arma a la cara llega un instante tarde y se acomoda.
      adsVel += (-150 * (adsLag - ads) - 17 * adsVel) * (dt / 2);
      adsLag += adsVel * (dt / 2);
    }
    lagY = Math.max(-0.06, Math.min(0.06, lagY));
    lagP = Math.max(-0.05, Math.min(0.05, lagP));
    const settle = adsLag - ads,
      // Respiración: un ocho lento y chico. Solo desplaza el arma, sin girarla, así la mira
      // sigue apuntando al mismo lugar aunque se mueva un poco en pantalla.
      bx = Math.sin(t * 1.15) * ads,
      by = Math.sin(t * 2.3 + 0.8) * ads;
    stride = (stride + dt * (10 + 4.5 * run)) % (Math.PI * 2);
    const s = 1 - ads,
      r = Math.sin(Math.PI * reload),
      w = Math.sin(stride) * moving,
      hop = Math.abs(Math.cos(stride)) * moving * run;
    sway = T.MathUtils.lerp(sway, -targetY*.4, 1-Math.exp(-dt*13));
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    // Al correr el arma cruza el pecho, inclinada y con un rebote por cada paso.
    rig.position.set(
      s * (0.179 + 0.008 * w + sway * 0.22) - 0.05 * r - 0.06 * run * s + 0.012 * w * run,
      -0.194 -
        s * (0.056 + 0.035 * run) +
        0.005 * s * Math.sin(t * 2) +
        0.007 * w * s -
        0.035 * r +
        fire * 0.006 -
        0.022 * hop -
        0.018 * moving * s * (1 - run),
      -0.419 + 0.099 * ads + 0.032 * fire - 0.03 * r + recoil.z * (0.6 + 0.4 * s) + 0.03 * run,
    );
    // Peso al apuntar: respiración, un paso que se siente al caminar apuntando y el acomodo.
    rig.position.x += 0.0016 * bx + 0.0014 * w * ads;
    rig.position.y += 0.0022 * by + 0.0026 * Math.abs(w) * ads * moving - 0.02 * settle;
    // Con la mira 2× el ojo se acerca al ocular: la mira se ve grande, en 3D, y alrededor
    // sigue el resto de la pantalla.
    rig.position.z += eyeIn * ads;
    // Desde la cadera el cañón apunta a la mira del centro: su eje cruza el centro de la
    // pantalla a unos 25 m. Antes estaba girado 9° a la izquierda y apenas hacia abajo.
    rig.rotation.set(
      0.008 * s + 0.055 * fire + 0.23 * r - 0.42 * run * s + 0.008 * w * s + recoil.p * (0.35 + 0.65 * s),
      0.01 * s + sway * s + 0.5 * run * s - 0.2 * r + recoil.y * 0.4,
      -0.033 * s - 0.68 * r + 0.42 * run * s + 0.05 * run * w * s,
      'YXZ',
    );
    rig.rotation.x += lagP - 0.05 * settle;
    rig.rotation.y += lagY;
    const pistol=gun.userData.slot===3 || gun.userData.slot===4;
    if(pistol)rig.position.y+=.074*ads;
    lh.visible=gun.userData.slot<3 || pistol;
    if(gun.userData.slot===5){
      const u=(performance.now()-(gun.userData.slash||-1000))/400;
      const slash=u<1?Math.sin(Math.PI*u):0;
      rig.rotation.y+=slash*.94;rig.position.x-=slash*.29;rig.position.z-=slash*.25;
    }
    rig.rotation.z += 0.004 * bx - lagY * 0.35;
    let a = Math.sin(Math.PI * Math.min(1, reload * 1.7)),
      grab = Math.min(1, reload * 9, (1 - reload) * 4);
    mag.position.set(0, 0.026 - a * 0.255, -0.1 + 0.04 * a);
    lh.position.set(-0.015 * grab, 0.026 - 0.25 * a - 0.099 * grab, -0.307 + 0.2 * grab + 0.03 * a);
    if(pistol)lh.position.set(-.04,.002-.2*a,-.042+.03*grab);
    lh.rotation.z = 0.24 * r;
    rig.rotation.z += kick;
    // Granada: el fusil baja y se inclina mientras la otra mano lanza.
    if (toss > 0) {
      const dip = Math.sin(Math.PI * Math.min(1, toss * 1.15));
      rig.position.y -= 0.22 * dip;
      rig.position.x += 0.06 * dip;
      rig.rotation.x -= 0.5 * dip;
      rig.rotation.z -= 0.45 * dip;
    }
    // El punto rojo, como en una mira réflex de verdad, se queda sobre el blanco aunque el arma
    // se balancee: marca siempre adonde van las balas (el centro de la pantalla).
    dot.position.copy(dotHome);
    if (ads > 0.01) {
      rig.updateMatrixWorld();
      dot.getWorldPosition(dotAim);
      dotAim.set(0, 0, dotAim.z);
      // El punto va dentro de la mira (que se puede cambiar): se lleva a su espacio.
      dot.parent.worldToLocal(dotAim);
      dot.position.lerp(dotAim, Math.min(1, ads * ads));
    }
    flash.visible = fire > 0.62;
    star.material.opacity = Math.min(1, (fire - 0.62) * 4);
    blaze.position.set(rig.position.x, rig.position.y + 0.05, rig.position.z - 0.55);
    blaze.intensity = fire > 0.55 ? (quiet ? 0.25 : 1.6) * fire * fire : 0;
    flash.updateWorldMatrix(true, false);
    flash.getWorldPosition(draw.muzzle);
    if (lens) {
      lens.material.uniforms.map.value = draw.scope.map;
      lens.material.uniforms.uOn.value = draw.scope.on;
    }
    if (gun.userData.kit & LASER) {
      eye ??= gun.getObjectByName('laserEye');
      eye.getWorldPosition(draw.laser);
      draw.laserDir.set(0, 0, -1).applyQuaternion(rig.quaternion);
    }
    renderer.clearDepth();
    renderer.render(scene, cam);
  };
  draw.muzzle = new T.Vector3(0.18, -0.1, -1.04);
  draw.fov = cam.fov;
  // Accesorios: el láser informa dónde está su lente y hacia dónde apunta el arma.
  let quiet = false,
    eye = null,
    lens = null,
    eyeIn = 0;
  const lensMat = scopeLensMaterial();
  draw.kit = (kit) => {
    fitKit(gun, kit);
    quiet = !!(kit & SUPP);
    eyeIn = kit & SCOPE ? 0.14 : 0;
    lens = kit & SCOPE ? gun.getObjectByName('scopeLens') : null;
    if (lens) lens.material = lensMat;
  };
  // Imagen de la mira 2×: textura y cuánto se ve (0 = vidrio oscuro, 1 = ojo en el ocular).
  draw.scope = { map: null, on: 0 };
  draw.gun = gun;
  draw.laser = new T.Vector3();
  draw.laserDir = new T.Vector3(0, 0, -1);
  draw.recoil = recoil;
  return draw;
}
