import { cloth } from './gloves.js';
import { part } from './ahorro.js';
import { makeHand, gripOf } from './manos.js';
import {sleeve} from './sleeve.js';
import { buildWrap } from './vendaje.js';
import * as T from 'three';
import { parts, label, group, rad, V, applyEnv } from './parts.js';
import { blenderModel } from './modelos.js';
import { equip, IRONS } from './variants.js';
import { hasPost, KIT, styleOf } from './shared.js';
import { fitKit, scopeLensMaterial, SUPP, LASER, LIGHT, SCOPE, GRIP as POST_GRIP } from './kit.js';
import { rocketModel } from './rocket-model.js';
import { track, reloadPose, reloadHits, hasReload, magName, carryPose, cutPose, KICK, REST, setRest } from './gunplay.js';
import { isShort, REVOLVER } from './shared.js';
import { setBipod } from './kit.js';
const k = 0x1a1d1c,
  d = 0x303331,
  g = 0x51554e,
  l = 0x717267,
  s = 0x9c9983,
  br = 0x736b53;
let small;
// Recarga del LC-90 por la boca, como se carga a mano un lanzacohetes de verdad:
// 1. Baja el tubo del hombro y lo para delante del pecho, con la boca arriba y cerca.
// 2. La mano izquierda suelta la empuñadura, busca un cohete en la cintura y lo trae.
// 3. Tomándolo cerca de la cola lo emboca, corre la mano hasta la ojiva y lo baja,
// 4. y con la palma sobre la punta lo empuja hasta que traba (golpe seco en el tubo).
// 5. Vuelve a la empuñadura delantera y sube el tubo al hombro con un leve asentamiento.
// u va de 0 a 1 en los 3,4 s de recarga. El tubo se ubica por su boca, en el espacio de la cámara;
// cohete y mano, en el espacio del arma (eje del tubo en y 0.12).
const ROCKET_SCALE = 0.92,
  TUBE_Y = 0.12,
  MOUTH_Z = -0.634,
  SEAT_Z = MOUTH_Z + 0.445 * ROCKET_SCALE, // la punta queda donde está la ojiva fija del tubo cargado
  READY_Z = MOUTH_Z - 0.06 - 0.3 * ROCKET_SCALE, // la cola espera a 6 cm de la boca
  FIRST_Z = -0.79,
  HALF_Z = -0.53,
  SEAT_U = 0.74;
const smooth = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  },
  smoother = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * x * (x * (x * 6 - 15) + 10);
  },
  mixN = (p, q, t) => p + (q - p) * t;
const MOUTH = new T.Vector3(0.02, -0.095, -0.5), // boca del tubo durante la carga
  TILT = new T.Quaternion().setFromEuler(new T.Euler(0.8, 0.42, 0.1, 'YXZ')),
  POUCH = new T.Vector3(-0.27, -0.47, -0.36), // cintura, fuera de cuadro (espacio de la cámara)
  POUCH_Q = new T.Quaternion().setFromEuler(new T.Euler(0.15, -0.75, 0.3, 'YXZ')),
  SHOULDER = new T.Vector3(-0.25, -0.27, 0.02),
  ALIGNED = new T.Quaternion(),
  // La mano abraza el cohete por debajo, girada para que el antebrazo venga desde abajo.
  HOLD_Q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.75),
  UNDER = new T.Vector3(0, -0.055, 0).applyQuaternion(HOLD_Q),
  // Para el empuje final la palma se apoya sobre la punta.
  PUSH_Q = new T.Quaternion().setFromEuler(new T.Euler(1.35, -0.25, 0.55, 'YXZ')),
  PUSH_HAND = new T.Vector3(0.0, -0.005, -0.445 * ROCKET_SCALE - 0.032);
const tr = {
  hold: 0, jolt: 0, nudge: 0, settle: 0, rocket: false, seated: false,
  rp: new T.Vector3(), rq: new T.Quaternion(), hp: new T.Vector3(), hq: new T.Quaternion(),
};
const _a = new T.Vector3(), _b = new T.Vector3(), _c = new T.Vector3(), _qa = new T.Quaternion(), _qb = new T.Quaternion(), _inv = new T.Quaternion();
// Lo mismo para el soldado visto de afuera. eye: marco de sus ojos { position, quaternion }; gun: su arma, que
// queda acomodada para la carga. Devuelve dónde va la mano izquierda (en el marco del arma) y muestra el cohete.
const _eq = new T.Quaternion(),
  outer = { position: new T.Vector3(), quaternion: new T.Quaternion() },
  CARRY = new T.Vector3(0, -0.2, 0.06); // la boca, algo más abajo que en primera persona: deja ver la cara
export function loadOutside(u, gun, eye) {
  const k = tubePose(u);
  _eq.copy(eye.quaternion).invert();
  outer.quaternion.copy(_eq).multiply(gun.quaternion);
  outer.position.copy(gun.position).sub(eye.position).applyQuaternion(_eq);
  const from = _a.set(0, TUBE_Y, MOUTH_Z).applyQuaternion(outer.quaternion).add(outer.position).lerp(_b.copy(MOUTH).add(CARRY), k.hold);
  outer.quaternion.slerp(TILT, k.hold);
  outer.position.copy(_b.set(0, TUBE_Y, MOUTH_Z).applyQuaternion(outer.quaternion).negate().add(from));
  outer.position.addScaledVector(_b.set(0, 0, 1).applyQuaternion(outer.quaternion), 0.022 * k.jolt + 0.01 * k.nudge);
  tubeHands(u, outer);
  gun.quaternion.copy(eye.quaternion).multiply(outer.quaternion);
  gun.position.copy(outer.position).applyQuaternion(eye.quaternion).add(eye.position);
  const shell = spareRocket(gun);
  shell.visible = k.rocket;
  shell.position.copy(k.rp);
  shell.quaternion.copy(k.rq);
  return k;
}
// El cohete que viaja en la mano, colgado del arma.
export function spareRocket(gun) {
  let rr = gun.userData.reloadRocket;
  if (!rr) {
    rr = rocketModel();
    rr.name = 'reloadRocket';
    const flame = rr.getObjectByName('flame');
    if (flame) flame.visible = false;
    // Aletas plegadas: así el cohete entra en el tubo sin que asomen por las paredes.
    rr.traverse((m) => m.isMesh && m.geometry.type === 'BoxGeometry' && (m.scale.y = 0.42));
    rr.scale.setScalar(ROCKET_SCALE);
    rr.visible = false;
    gun.add(rr);
    gun.userData.reloadRocket = rr;
  }
  return rr;
}
// Mano pegada al cohete: offset y giro de la mano en el espacio del cohete.
function handOn(rp, rq, off, hq, outP, outQ) {
  outP.copy(off).applyQuaternion(rq).add(rp);
  outQ.copy(rq).multiply(hq);
}
// Primero la pose del tubo; después, ya con el arma ubicada, la mano y el cohete.
function tubePose(u) {
  const down = smoother(u / 0.19),
    up = smoother((u - 0.81) / 0.19);
  tr.hold = down * (1 - up);
  // Golpe al trabar el cohete y un pequeño empujón cuando entra la cola.
  tr.jolt = u > SEAT_U ? Math.exp(-(u - SEAT_U) * 34) * Math.sin((u - SEAT_U) * 70) : 0;
  tr.nudge = u > 0.44 && u < 0.52 ? Math.sin((Math.PI * (u - 0.44)) / 0.08) : 0;
  tr.settle = u > 0.9 ? Math.sin((Math.PI * (u - 0.9)) / 0.1) : 0;
  return tr;
}
function tubeHands(u, rig) {
  tr.rocket = u > 0.19 && u < SEAT_U;
  tr.seated = u >= SEAT_U;
  const { rp, rq, hp, hq } = tr;
  // La cintura está fija respecto del cuerpo, no del tubo.
  _inv.copy(rig.quaternion).invert();
  const pouch = _c.copy(POUCH).sub(rig.position).applyQuaternion(_inv);
  const pouchQ = _qb.copy(_inv).multiply(POUCH_Q);
  // Cohete.
  if (u < 0.42) {
    const c = smoother((u - 0.19) / 0.23),
      arc = Math.sin(Math.PI * c);
    rp.set(0, TUBE_Y, READY_Z).sub(pouch).multiplyScalar(c).add(pouch);
    // Sube en arco por la izquierda y se alinea recién al llegar arriba de la boca.
    rp.x -= 0.09 * arc;
    rp.z -= 0.05 * arc;
    rq.slerpQuaternions(pouchQ, ALIGNED, smoother((u - 0.23) / 0.19));
  } else {
    const p = Math.max(0, Math.min(1, (u - 0.67) / (SEAT_U - 0.67)));
    rp.set(0, TUBE_Y, READY_Z);
    rp.z = mixN(rp.z, FIRST_Z, smooth((u - 0.42) / 0.09));
    rp.z = mixN(rp.z, HALF_Z, smooth((u - 0.555) / 0.075));
    // Empuje final: acelera hasta el tope, así el golpe se siente.
    rp.z = mixN(rp.z, SEAT_Z, p * p * (2 - p) * 0.35 + p * p * 0.65);
    rq.identity();
  }
  // Mano izquierda: a qué altura del cohete lo tiene (cerca de la cola y, después, en la ojiva).
  const slide = smoother((u - 0.5) / 0.06),
    grip = _a.copy(UNDER);
  grip.z += mixN(0.05, -0.17, slide);
  grip.addScaledVector(UNDER, 0.28 * Math.sin(Math.PI * slide));
  if (u < 0.19) {
    // Suelta la empuñadura y baja a buscar el cohete (sale de cuadro por abajo).
    handOn(pouch, pouchQ, grip, HOLD_Q, _b, _qa);
    const g = smoother((u - 0.03) / 0.15);
    hp.copy(REST.pos).lerp(_b, g);
    hq.slerpQuaternions(ALIGNED, _qa, g);
  } else if (u < 0.63) {
    handOn(rp, rq, grip, HOLD_Q, hp, hq);
  } else if (u < 0.78) {
    // Suelta por debajo y apoya la palma sobre la punta; empuja hasta que traba.
    const g = smoother((u - 0.625) / 0.05);
    handOn(rp, rq, grip, HOLD_Q, _b, _qa);
    if (u >= SEAT_U) rp.z = SEAT_Z;
    handOn(rp, rq, PUSH_HAND, PUSH_Q, hp, _qb);
    hp.lerp(_b, 1 - g);
    hp.y -= 0.03 * Math.sin(Math.PI * g);
    hp.z -= 0.04 * Math.sin(Math.PI * g);
    hq.slerpQuaternions(_qa, _qb, g);
  } else {
    // Vuelve a la empuñadura delantera por el costado del tubo.
    const g = smoother((u - 0.78) / 0.13);
    handOn(_a.set(0, TUBE_Y, SEAT_Z), ALIGNED, PUSH_HAND, PUSH_Q, _b, _qb);
    hp.copy(_b).lerp(REST.pos, g);
    hp.x -= 0.075 * Math.sin(Math.PI * g);
    hp.y -= 0.05 * Math.sin(Math.PI * g);
    hq.slerpQuaternions(_qb, ALIGNED, g);
  }
  return tr;
}
export function rifle(detail = false) {
  if (!detail && small) return small.clone();
  // El arma en sí la pone variants.js; acá van las miras del riel y el fogonazo.
  const root = group(),
    irons = blenderModel('sight', detail),
    sight = group();
  sight.name = 'sight';
  // El alza va aparte: en la AL-100 sube con la tapa de alimentación.
  for (const n of ['front', 'rear']) {
    const o = irons[n].clone();
    o.name = n;
    sight.add(o);
  }
  root.add(sight);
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
  // Por defecto, el AR-4.
  equip(root, 0);
  if (!detail) small = root;
  return root;
}
// Agarre del cuchillo: inclinación del mango en el puño, centro del puño y pose de guardia.
const SHOULDER_R = new T.Vector3(0.23, -0.27, 0.08);
export const KNIFE = { tilt: 0.95, grip: new T.Vector3(0.004, 0, 0), rest: [0.1, 0.45, -0.05, -0.03, 0, 0] };
// Poses de la mano izquierda (espacio de la cámara): [x, y, z, giro x, giro y, giro z].
const HOLD_NADE = [-0.13, -0.135, -0.41, 0.8, -0.55, 0.15];
const REST_NADE = [-0.28, -0.56, -0.3, 0.2, 0.5, 0.2],
  OVER = [[0, ...HOLD_NADE], [0.13, -0.27, 0.0, -0.2, 1.0, 0.25, 0.55], [0.26, -0.13, 0.05, -0.56, 0.1, 0.1, 0.1], [0.42, -0.02, -0.12, -0.62, -0.32, -0.1, -0.15], [0.66, -0.08, -0.46, -0.44, -0.2, 0.1, 0], [1, ...REST_NADE]],
  UNDER_ARM = [[0, ...HOLD_NADE], [0.13, -0.25, -0.4, -0.16, 0.9, 0.2, 0.2], [0.26, -0.15, -0.2, -0.56, -0.1, 0.1, 0.05], [0.42, -0.12, -0.06, -0.62, -0.5, 0, 0], [0.66, -0.16, -0.42, -0.46, -0.3, 0.1, 0], [1, ...REST_NADE]];
const LEAVE = 0.2 / 0.78,
  slide = new T.Matrix4();
function buildThrow(material) {
  const root = group(),
    hand = group(),
    arm = sleeve(material),
    bomb = group(),
    ring = group(),
    m = blenderModel('nade');
  const mano = makeHand(cloth(), true);
  hand.add(mano);
  bomb.add(m.body.clone(), m.lever.clone());
  ring.add(m.ring.clone());
  // La palanca queda del lado de la palma: la mano la aprieta hasta el momento de lanzar.
  bomb.position.set(0.018, 0.014, -0.004);
  bomb.rotation.y = Math.PI;
  hand.add(bomb);
  // La derecha suelta el arma un momento, engancha la anilla y se la lleva de un tirón.
  const mate = group(),
    fist = makeHand(cloth(), false),
    mateArm = sleeve(material),
    hook = new T.Vector3(),
    way = new T.Vector3();
  mate.add(fist);
  root.add(hand, arm, mate, mateArm, ring);
  root.visible = false;
  root.traverse((o) => (o.frustumCulled = false));
  const at = [0, 0, 0, 0, 0, 0],
    turn = new T.Euler(0, 0, 0, 'YXZ'),
    clamp = (x) => Math.max(0, Math.min(1, x)),
    ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
  let up = 0,
    from = null,
    pulled = 0;
  return {
    root,
    // held: preparada; toss: avance del lanzamiento del servidor (0 a 1). Devuelve cuánto baja el arma.
    update(held, toss, soft, dt, t) {
      up = toss > 0 ? 1 : up + ((held ? 1 : 0) - up) * (1 - Math.exp(-dt * (held ? 11 : 9)));
      if (up < 0.02 && !(toss > 0)) {
        root.visible = false;
        from = null;
        pulled = 0;
        return 0;
      }
      root.visible = true;
      let dip = 0.62 * ease(up);
      if (toss > 0) {
        const w = clamp((toss - (1 - 0.78 / 1.05)) / (0.78 / 1.05));
        track(soft ? UNDER_ARM : OVER, w, at);
        // Arranca desde donde estaba la mano, sin saltos.
        from ??= [...HOLD_NADE];
        bomb.visible = w < LEAVE;
        dip = w < 0.5 ? 0.62 + 0.3 * ease(w / 0.25) : 0.92 * (1 - ease((w - 0.5) / 0.45));
        pulled = 1;
        up = w > 0.97 ? 0 : 1;
      } else {
        const k = ease(up);
        for (let i = 0; i < 6; i++) at[i] = REST_NADE[i] + (HOLD_NADE[i] - REST_NADE[i]) * k;
        at[1] += 0.004 * Math.sin(t * 2.1) * k;
        at[0] += 0.002 * Math.sin(t * 1.3) * k;
        bomb.visible = true;
        pulled = held && up > 0.8 ? Math.min(1, pulled + dt * 2) : held ? pulled : 0;
        // Tiro corto: la mano espera más abajo, con la palma para arriba.
        if (soft) (at[1] -= 0.05 * k), (at[5] -= 0.2 * k);
      }
      hand.position.set(at[0], at[1], at[2]);
      hand.quaternion.setFromEuler(turn.set(at[3], at[4], at[5], 'YXZ'));
      // La anilla sale con la mano derecha: llega (hasta 0,42), tira y se va para abajo.
      hand.updateMatrix();
      bomb.updateMatrix();
      ring.matrixAutoUpdate = false;
      ring.matrix.multiplyMatrices(hand.matrix, bomb.matrix);
      hook.set(-0.011, 0.046, 0).applyMatrix4(ring.matrix);
      const reach = ease(pulled / 0.42),
        tug = ease((pulled - 0.42) / 0.3),
        gone = ease((pulled - 0.62) / 0.38);
      way.set(0.17 * (1 - reach) + 0.15 * tug + 0.12 * gone, -0.24 * (1 - reach) - 0.02 * tug - 0.42 * gone, 0.1 * (1 - reach) + 0.06 * tug + 0.06 * gone);
      mate.visible = mateArm.visible = pulled > 0 && pulled < 1 && !(toss > 0);
      ring.visible = pulled < 1 && !(toss > 0) && root.visible;
      if (mate.visible) {
        mate.position.copy(hook).add(way).add(_a.set(0.034, -0.012, 0.03));
        mate.quaternion.setFromEuler(turn.set(0.25, 0.75, -0.35 - 0.5 * tug, 'YXZ'));
        fist.userData.grab(gripOf('cuchillo'), 1);
        fist.userData.cuff(_a, _b);
        _a.applyQuaternion(mate.quaternion).add(mate.position);
        mateArm.userData.pose(_a, _b.applyQuaternion(mate.quaternion), SHOULDER_R, 1);
        // Enganchada: viaja con el puño.
        if (tug > 0) ring.matrix.premultiply(slide.makeTranslation(way.x, way.y, way.z));
      }
      // Al soltarla, los dedos se abren.
      mano.userData.grab(gripOf(bomb.visible ? 'granada' : 'suelta'), 1 - Math.exp(-dt * 26));
      mano.userData.cuff(_a, _b);
      _a.applyQuaternion(hand.quaternion).add(hand.position);
      arm.userData.pose(_a, _b.applyQuaternion(hand.quaternion), SHOULDER);
      return dip;
    },
  };
}
// El arma en la mano se dibuja con otras luces que el mundo. Compartiendo material con las armas y los vehículos de
// afuera, three rehacía sus programas dos veces por cuadro: acá cada material tiene su gemelo, igual en todo.
const gemelos = new WeakMap(),
  propios = new WeakSet();
function aparte(root) {
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m?.isMeshStandardMaterial || propios.has(m)) return;
    // La manga de tela y la piel del brazo comparten material y se arman distinto: uno para cada una.
    const k = o.isSkinnedMesh ? 1 : o.isInstancedMesh ? 2 : 0;
    let all = gemelos.get(m);
    if (!all) gemelos.set(m, (all = []));
    if (!all[k]) {
      const t = (all[k] = m.clone());
      t.onBeforeCompile = m.onBeforeCompile;
      t.customProgramCacheKey = m.customProgramCacheKey;
      propios.add(t);
    }
    o.material = all[k];
  });
}
export function firstPerson() {
  let scene = new T.Scene(),
    cam = new T.PerspectiveCamera(60, 2, 0.01, 4),
    rig = group(),
    gun = rifle(true),
    lh = group(), rh = group();
  // Mano izquierda sin manga: el brazo es uno solo, con codo, y sirve para todas las poses. Con la
  // manga pegada al guante, al recargar se veía un palo recto cruzando la pantalla.
  const left=makeHand(cloth(),true),right=makeHand(cloth(),false);
  lh.add(left);
  rh.add(right);
  rig.add(gun, lh, rh);
  // Brazo izquierdo con codo (en el espacio de la cámara).
  const arm=sleeve(cloth(),64,26),
    armFrom=new T.Vector3(),
    armOut=new T.Vector3();
  // Agarre de cada arma respecto del lugar donde descansa la mano de apoyo.
  const rests={};
  const restGrip=(slot)=>{
    if(!rests[slot]){
      const g=gripOf([slot,'i']);
      rests[slot]={...g,p:g.p.clone().sub(_a.set(-REST.pos.x,REST.pos.y,REST.pos.z))};
    }
    return rests[slot];
  };
  arm.visible=false;
  scene.add(arm);
  // El del cuchillo: también con codo, así el tajo nunca muestra dónde termina la manga.
  const armR=sleeve(cloth(),64,26);
  armR.visible=false;
  scene.add(armR);
  // Granada en la mano izquierda: brazo propio con codo, y el seguro con su anilla.
  const throwing = buildThrow(cloth());
  scene.add(throwing.root);
  const wrapping = buildWrap();
  scene.add(wrapping.root);
  const hemi = new T.HemisphereLight(0xe6eefb, 0xa89c80, 1.4);
  scene.add(rig, hemi);
  let sun = new T.DirectionalLight(0xffe4b9, 2.5);
  sun.position.set(-2, 4, 1);
  scene.add(sun);
  let sky = new T.DirectionalLight(0xcae4ff, 1);
  sky.position.set(2, 1, -1);
  scene.add(sky);
  let flash = part(gun, 'flash'),
    star = part(flash, 'star'),
    side = part(flash, 'side'),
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
    stride = 0,
    // Envión al frenar después de correr: el arma sigue de largo hacia adelante y abajo, y un
    // resorte apenas sub-amortiguado la trae de vuelta (draw.surge y draw.sway, 0 a 1).
    lunge = 0,
    lungeV = 0,
    lurch = 0,
    lurchV = 0;
  // Retroceso con resorte amortiguado: empuje atrás, cabeceo arriba y un desvío lateral al azar.
  const recoil = { z: 0, vz: 0, p: 0, vp: 0, y: 0, vy: 0, r: 0, vr: 0 };
  const spring = (k, d, dt) => {
    for (const [x, v] of [['z', 'vz'], ['p', 'vp'], ['y', 'vy'], ['r', 'vr']]) {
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
  // Pieza móvil de cada arma: corredera de las pistolas, portacerrojo en la ventana de los
  // fusiles y cerrojo del TP-8. travel: cuánto retrocede (m); hold: se traba atrás sin balas.
  const ACTION = { 0: [0.032, 1], 1: [0.036, 1], 2: [0.03, 0], 3: [0.03, 1], 4: [0.034, 1], 7: [0.036, 0], 8: [0.074, 1], 10: [0.036, 0], 11: [0.036, 1], 12: [0.03, 0], 13: [0.036, 1], 14: [0.036, 0], 15: [0.03, 1], 16: [0, 0], 17: [0.028, 1] };
  const act = { slot: -1, node: null, shotAt: -9, lastRound: false, held: false, releaseAt: -9 };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => ((x = clamp01(x)), x * x * (3 - 2 * x));
  // Recarga en curso: vacía o no (se decide al empezar), dónde va y el arma con la que empezó.
  const load = { on: false, dry: false, u: 0, slot: -1, cut: 0, slashAt: -1e9, vel: new T.Vector3() };
  const piece = (name) => {
    const key = 'piece-' + (gun.userData.slot || 0) + name;
    let o = gun.userData[key];
    if (!o) {
      o = part(gun, 'variant' + gun.userData.slot)?.getObjectByName(name);
      if (!o) return null;
      o.userData.home = o.position.clone();
      gun.userData[key] = o;
    }
    return o;
  };
  function unload(slot) {
    const root = part(gun, 'variant' + slot);
    const o = root?.getObjectByName(magName(slot));
    if (o) {
      if (o.userData.home) o.position.copy(o.userData.home);
      o.quaternion.identity();
      o.visible = slot !== REVOLVER;
    }
    const belt = root?.getObjectByName('belt');
    if (belt) belt.visible = true;
    root?.getObjectByName('cover')?.quaternion.identity();
    if (gun.userData.lidMoved) {
      gun.userData.lidMoved = false;
      for (const k of [sightRear, ...gun.children.filter((c) => c.name.startsWith('kit-') && !/supp|laser/.test(c.name))]) k?.quaternion.identity(), k?.position.set(0, 0, 0);
    }
  }
  // Tapa de la AL-100: gira en su bisagra delantera y se lleva el alza y la mira montada.
  const HINGE = new T.Vector3(0, 0.1, -0.25),
    lidQ = new T.Quaternion();
  function openCover(angle) {
    if (gun.userData.slot !== 7 && !gun.userData.lidMoved) return;
    if (gun.userData.slot !== 7) angle = 0;
    lidQ.setFromAxisAngle(tmpA.set(1, 0, 0), angle);
    const cover = part(gun, 'variant7')?.getObjectByName('cover');
    if (cover) cover.quaternion.copy(lidQ);
    for (const o of [sightRear, ...gun.children.filter((c) => c.name.startsWith('kit-') && !/supp|laser/.test(c.name))]) {
      if (!o) continue;
      o.quaternion.copy(lidQ);
      o.position.copy(HINGE).applyQuaternion(lidQ).negate().add(HINGE);
    }
    gun.userData.lidMoved = angle !== 0;
  }
  const tmpA = new T.Vector3(),
    tmpQ = new T.Quaternion(),
    sightRear = part(gun, 'rear');
  // Revólver: en cada tiro cae el martillo y el tambor avanza un sexto de vuelta.
  let spun = 0;
  function wheelgun(t, man) {
    const v = part(gun, 'variant' + REVOLVER);
    if (!v || !act.node) return 0;
    const w = (v.userData.wheel ??= { crane: v.getObjectByName('crane'), drum: v.getObjectByName('cylinder'), rounds: v.getObjectByName('rounds') }),
      u = t - act.shotAt;
    if (act.count !== act.shotAt) (act.count = act.shotAt), u >= 0 && u < 1 && spun++;
    const k = u >= 0 ? smooth((u - 0.06) / 0.14) : 1;
    w.drum.rotation.z = ((spun - 1 + k) * Math.PI) / 3;
    // El martillo pega, vuelve atrás mientras gira el tambor y descansa.
    act.node.rotation.x = u >= 0 && u < 0.3 ? 0.55 * Math.sin(Math.PI * smooth((u - 0.03) / 0.25)) : 0;
    w.crane.rotation.z = man ? 1.5 * man.crane : 0;
    w.rounds.visible = man ? man.loaded : true;
    return 0;
  }
  function moveAction(t, man = null) {
    const slot = gun.userData.slot;
    if (act.slot !== slot || !act.node) {
      act.slot = slot;
      act.node = part(gun, 'variant' + slot)?.getObjectByName('action');
      act.shotAt = act.releaseAt = -9;
      act.held = act.lastRound = false;
    }
    if (slot === REVOLVER) return wheelgun(t, man);
    const cfg = ACTION[slot];
    if (!act.node || !cfg) return 0;
    const [travel, canHold] = cfg,
      u = t - act.shotAt,
      bolt = slot === 8;
    // Sin balas queda abierta. lastRound cubre el instante hasta que llega del servidor que el
    // cargador quedó vacío, así no vuelve adelante para después irse atrás de nuevo.
    const wantHold = !!canHold && !(t - (act.manualAt ?? -9) < 0.4) && (gun.userData.dry || (act.lastRound && u >= 0 && u < 0.7));
    if (act.held && !wantHold) act.releaseAt = t;
    act.held = wantHold;
    if (man) {
      // Durante la recarga lo mueve la coreografía; al terminar no vuelve a trabarse.
      act.manualAt = t;
      act.held = false;
      act.releaseAt = -9;
      act.lastRound = false;
    }
    const r = t - act.releaseAt;
    let back = 0,
      lift = 0;
    if (bolt) {
      // Cerrojo: levantar la manija, atrás, adelante y bajarla, después del culatazo.
      lift = smooth((u - 0.3) / 0.1);
      back = smooth((u - 0.4) / 0.15);
      if (!wantHold) {
        back *= 1 - smooth((u - 0.62) / 0.14);
        lift *= 1 - smooth((u - 0.76) / 0.1);
      }
      if (wantHold && u > 1) lift = back = 1;
      if (man) (lift = man.lift), (back = man.back);
      else if (!wantHold) {
        // Sonido del cerrojo al trabajarlo después de cada tiro.
        const was = act.cycle ?? 9;
        if (was < 0.42 && u >= 0.42) draw.stage?.(8, 0.13, false);
        if (was < 0.7 && u >= 0.7) draw.stage?.(8, 0.875, false);
      }
      act.cycle = u;
      if (r >= 0 && r < 0.26) {
        back = Math.max(back, 1 - smooth(r / 0.14));
        lift = Math.max(lift, 1 - smooth((r - 0.14) / 0.1));
      }
      act.node.rotation.z = 1.05 * lift;
      // La mano derecha suelta la empuñadura, toma la bola de la manija y la acompaña.
      let grab = smooth((u - 0.2) / 0.09) * (wantHold && u > 0.5 ? 1 : 1 - smooth((u - 0.86) / 0.12));
      if (wantHold && u > 1) grab = 1;
      if (r >= 0 && r < 0.4) grab = Math.max(grab, 1 - smooth((r - 0.24) / 0.12));
      if (man) grab = man.grab;
      if (grab > 0) {
        const c = Math.cos(1.05 * lift),
          sn = Math.sin(1.05 * lift),
          kx = 0.053 * c + 0.027 * sn,
          ky = 0.053 * sn - 0.027 * c;
        rh.position.x += grab * kx;
        rh.position.y += grab * (ky + 0.094 - 0.035);
        rh.position.z += grab * (travel * back - 0.003);
      }
    } else {
      const pistol = isShort(slot),
        up = pistol ? 0.022 : 0.018,
        down = pistol ? 0.065 : 0.045;
      // Golpe atrás casi instantáneo y vuelta que acelera hasta cerrar de golpe.
      if (u >= 0 && u < up) back = 1 - (1 - u / up) ** 2;
      else if (u >= up && u < up + down) back = 1 - ((u - up) / down) ** 2;
      if (wantHold && (u >= up || u < 0 || gun.userData.dry)) back = 1;
      if (r >= 0 && r < down) back = Math.max(back, 1 - (r / down) ** 2);
      if (man) back = (man.back * (man.travel || travel)) / travel;
      if (man && man.grab > 0) {
        // AL-100: la derecha deja la empuñadura y tira de la palanca de carga.
        const reachK = man.grab;
        const [ax, ay, az] = man.reach ?? [0.055, 0.075, -0.2];
        rh.position.x += reachK * ax;
        rh.position.y += reachK * ay;
        rh.position.z += reachK * (az + travel * back);
      }
    }
    act.node.position.z = (act.node.userData.pivot?.[2] ?? 0) + travel * back;
    if (slot === 7) {
      // Cinta de la ametralladora: arranca un eslabón más abajo y sube mientras el cerrojo vuelve.
      const belt = (act.belt ??= part(gun, 'variant7')?.getObjectByName('belt'));
      if (belt) {
        const k = u >= 0 && u < 0.075 ? 1 - smooth(u / 0.075) : 0,
          [sx, sy, sz] = belt.userData.step;
        belt.position.set(sx * k, sy * k, sz * k);
      }
    }
    return bolt && !man ? Math.max(lift, back) : 0;
  }
  const draw = function (renderer, aspect, t, ads, run, moving, fire, reload, dy, toss = 0, lift = 0, swap = 1) {
    if (fire > last + 0.3) {
      // Disparo nuevo: forma distinta cada vez y un pequeño golpe lateral.
      star.rotation.z = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 0.55;
      star.scale.set(s, s, 1);
      side.scale.set(1.2 + Math.random() * 0.9, 0.45 + Math.random() * 0.25, 1);
      side.rotation.x = Math.random() * Math.PI;
      flash.rotation.z = Math.random() * Math.PI * 2;
      kick = (Math.random() - 0.5) * 0.02;
      act.shotAt = t;
      act.lastRound = !!gun.userData.lastRound;
      // Cada arma patea distinto, también apuntando: el golpe va más hacia atrás, al hombro, y
      // la mira se queda en el ojo.
      const kc = KICK[gun.userData.slot] || KICK[0],
        at = Math.min(1, ads);
      recoil.vz += kc.z;
      recoil.vz += kc.z * 0.35 * at;
      recoil.vp += (kc.p * (1 - at) + (1.1 + kc.p * 0.55) * at) * (0.85 + Math.random() * 0.3);
      recoil.vy += (Math.random() - 0.5) * kc.y;
      recoil.vr += (Math.random() * 0.7 + 0.3) * (Math.random() < 0.7 ? -1 : 1) * kc.r * (1 - 0.7 * at);
    }
    last = fire;
    kick *= 0.8;
    const dt = clock < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, t - clock));
    clock = t;
    const kick0 = KICK[gun.userData.slot] || KICK[0];
    for (let i = 0, n = Math.ceil(dt / 0.01); i < n; i++) spring(kick0.k, kick0.d, dt / n);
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
    for (let i = 0; i < 2; i++) {
      lungeV += (170 * ((draw.surge || 0) - lunge) - 16 * lungeV) * (dt / 2);
      lunge += lungeV * (dt / 2);
      lurchV += (170 * ((draw.sway || 0) - lurch) - 16 * lurchV) * (dt / 2);
      lurch += lurchV * (dt / 2);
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
      // El lanzacohetes tiene su propia recarga (más abajo): no hereda el giro de la del fusil.
      r = gun.userData.slot === 6 || hasReload(gun.userData.slot) ? 0 : Math.sin(Math.PI * reload),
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
      -0.033 * s - 0.68 * r + 0.42 * run * s + 0.05 * run * w * s + recoil.r * 0.5,
      'YXZ',
    );
    // Agachándose o parándose: el arma baja y se ladea con el cuerpo. Tirándose: queda en la derecha, volcada
    // a un costado, mientras la izquierda aguanta el peso.
    const duck = draw.duck || 0,
      prop = draw.prop ? T.MathUtils.smoothstep(draw.prop, 0, 1) : 0,
      free = 1 - 0.55 * ads;
    rig.position.y -= (0.05 * Math.abs(duck) + 0.012 * duck) * free + 0.075 * prop;
    rig.position.x += 0.018 * duck * free + 0.05 * prop;
    rig.position.z += 0.02 * Math.abs(duck) * free + 0.05 * prop;
    rig.rotation.z += -0.2 * duck * free - 0.62 * prop;
    rig.rotation.x += 0.1 * duck * free + 0.16 * prop;
    rig.rotation.y += 0.05 * duck * free + 0.3 * prop;
    rig.rotation.x += lagP - 0.05 * settle;
    rig.rotation.y += lagY;
    // Al frenar: menos al apuntar (los brazos lo sostienen), pero se nota igual.
    const heave = lunge * (1 - 0.6 * ads);
    rig.position.y -= 0.026 * heave;
    rig.position.z -= 0.04 * heave;
    rig.position.x += 0.012 * lurch * (1 - 0.6 * ads);
    rig.rotation.x -= 0.13 * heave;
    rig.rotation.z -= 0.09 * lurch * (1 - 0.6 * ads);
    const pistol=isShort(gun.userData.slot);
    const tube=gun.userData.slot===6;
    setRest(gun.userData.slot,hasPost(gun.userData.kit||0));
    if(pistol)rig.position.y+=.074*ads;
    else if(tube){
      // Lanzacohetes: siempre al hombro; desde la cadera queda más arriba y a la derecha.
      rig.position.y+=.035*s;rig.position.x+=.03*s;
    }
    else if(!lens&&!holo)rig.position.y+=.020*ads;
    lh.visible=gun.userData.slot!==5;
    let tubeHand=null;
    if(tube){
      const w=(gun.userData.warhead??=part(gun, 'warhead'));
      const rr=spareRocket(gun);
      if(reload>0){
        const k=tubePose(reload);
        // Del hombro a la pose de carga: se interpola la boca del tubo, que es lo que se mira.
        const from=_a.set(0,TUBE_Y,MOUTH_Z).applyQuaternion(rig.quaternion).add(rig.position).lerp(MOUTH,k.hold);
        from.y-=.05*Math.sin(Math.PI*k.hold);
        rig.quaternion.slerp(TILT,k.hold);
        rig.position.copy(_b.set(0,TUBE_Y,MOUTH_Z).applyQuaternion(rig.quaternion).negate().add(from));
        // El golpe del cohete empuja el tubo a lo largo de su eje.
        rig.position.addScaledVector(_b.set(0,0,1).applyQuaternion(rig.quaternion),.022*k.jolt+.01*k.nudge);
        rig.position.y-=.012*k.settle;
        rig.rotation.x-=.05*k.jolt+.02*k.settle;
        tubeHands(reload,rig);
        rr.visible=k.rocket;
        if(k.rocket){
          rr.position.copy(k.rp);
          rr.quaternion.copy(k.rq);
        }
        if(w)w.visible=k.seated;
        tubeHand=k;
      }else{
        rr.visible=false;
        if(w)w.visible=gun.userData.loaded!==false;
      }
    }else if(gun.userData.reloadRocket){
      gun.userData.reloadRocket.visible=false;
    }
    if(gun.userData.slot===5){
      const at=gun.userData.slash??-1e9;
      if(at!==load.slashAt){
        // Golpes seguidos se encadenan; después de una pausa se empieza de nuevo por el tajo.
        load.cut=at-load.slashAt<1300?load.cut+1:0;
        load.slashAt=at;
      }
      const u=(performance.now()-at)/480;
      if(u>=0&&u<1){
        const c=cutPose(load.cut,u);
        rig.position.x+=c[0];rig.position.y+=c[1];rig.position.z+=c[2];
        // La hoja se tiende hacia adelante y barre de lado a lado; el puntazo va de frente.
        const swing=Math.sin(Math.PI*Math.min(1,u*1.25)),stab=load.cut%3===2;
        rig.rotation.x+=c[3]-(stab?.95:.6)*swing;rig.rotation.y+=c[4];rig.rotation.z-=c[5]*(stab?.3:.85);
        rig.position.y+=.05*swing;
      }
    }
    rig.rotation.z += 0.004 * bx - lagY * 0.35;
    const slot = gun.userData.slot || 0,
      staged = reload > 0 && hasReload(slot),
      isKnife = slot === 5;
    let pose = null;
    // Se cambió de arma con la recarga a medias: la que quedó atrás vuelve a estar cerrada y con su
    // cargador puesto, así al sacarla de nuevo no aparece desarmada.
    if (load.on && load.slot !== slot) {
      unload(load.slot);
      load.on = false;
      load.u = 0;
    }
    if (staged) {
      if (!load.on || load.slot !== slot || reload < load.u - 0.2) Object.assign(load, { on: true, dry: !!gun.userData.dry, u: 0, slot });
      pose = reloadPose(slot, reload, load.dry);
      reloadHits(slot, load.dry, load.u, reload, (z, p, y, roll, at) => {
        draw.stage?.(slot, at, load.dry);
        recoil.vz += z;
        recoil.vp += p;
        recoil.vy += y;
        recoil.vr += roll;
      });
      load.u = reload;
      const g = pose.gun;
      rig.position.x += g[0];
      rig.position.y += g[1];
      rig.position.z += g[2];
      rig.rotation.x += g[3];
      rig.rotation.y += g[4];
      rig.rotation.z += g[5];
    }
    // Cargador (o caja): lo lleva la mano, cae solo o está puesto.
    if (load.on) {
      const o = piece(magName(slot));
      if (o) {
        const seat = pose?.abs ? tmpA.set(0, 0, 0) : o.userData.home;
        if (pose) {
          o.position.copy(pose.magPos);
          o.position.add(seat);
          o.quaternion.copy(pose.magQ);
          if (pose.falling) {
            // Caída libre en el mundo: la gravedad se pasa al sistema del arma, que está ladeada.
            const s = pose.falling * (draw.reloadTime || 2);
            load.vel.set(0, -1, 0).applyQuaternion(tmpQ.copy(rig.quaternion).invert());
            o.position.addScaledVector(load.vel, 0.35 * s + 4.9 * s * s);
            o.rotateX(-1.6 * s);
            o.rotateZ(1.1 * s);
          }
          o.visible = pose.magOn;
        } else {
          o.position.copy(seat);
          o.quaternion.identity();
          o.visible = slot !== REVOLVER;
        }
      }
      if (slot === 7) {
        openCover(pose ? pose.cover : 0);
        const belt = part(gun, 'variant7')?.getObjectByName('belt');
        if (belt) belt.visible = pose ? pose.belt : true;
      }
      if (!pose) {
        load.on = false;
        load.u = 0;
      }
    }
    // Mano izquierda.
    const handGlove = tubeHand ? (reload < 0.07 || reload > 0.865 ? 'hold' : 'reach') : pose ? pose.glove : REST.glove;
    const ease1 = 1 - Math.exp(-dt * 20);
    left.userData.grab(handGlove === 'mag' ? gripOf('cargador') : handGlove === 'hold' ? gripOf('vertical') : handGlove === 'reach' ? gripOf('suelta') : restGrip(gun.userData.slot), ease1);
    right.userData.grab(isKnife ? gripOf('cuchillo') : gripOf([gun.userData.slot, 'd']), ease1);
    // El índice aprieta el gatillo.
    if (!isKnife && fire > 0.05) right.userData.flex(2, 0.22 * Math.min(1, fire * 1.6)), right.userData.flex(3, 0.12 * Math.min(1, fire * 1.6));
    rh.position.set(0, isKnife ? 0.086 : 0, isKnife ? 0.012 : 0);
    if (isKnife) {
      // El mango pasa por dentro del puño, en diagonal por la palma: la hoja sale por el lado del
      // índice, con el filo hacia adelante. El arma gira respecto de la mano, no al revés.
      gun.quaternion.setFromAxisAngle(tmpA.set(1, 0, 0), KNIFE.tilt);
      gun.position.copy(KNIFE.grip).add(rh.position).sub(tmpA.set(0, 0.094, 0.03).applyQuaternion(gun.quaternion));
      rig.rotation.x += KNIFE.rest[0];
      rig.rotation.y += KNIFE.rest[1];
      rig.rotation.z += KNIFE.rest[2];
      rig.position.x += KNIFE.rest[3];
      rig.position.y += KNIFE.rest[4];
      rig.position.z += KNIFE.rest[5];
    } else if (gun.position.lengthSq() > 0) gun.position.set(0, 0, 0), gun.quaternion.identity();
    if (tubeHand) {
      lh.position.copy(tubeHand.hp);
      lh.quaternion.copy(tubeHand.hq);
    } else if (pose) {
      lh.position.copy(pose.hand);
      lh.quaternion.copy(pose.handQ);
    } else {
      lh.position.copy(REST.pos);
      lh.quaternion.identity();
    }
    rig.rotation.z += kick;
    // Cerrojo del TP-8 abierto: el arma se inclina un poco hacia la mano que lo trabaja.
    const open = moveAction(t, pose);
    if (open) {
      // Para trabajar el cerrojo el arma se inclina, sube y se aleja un poco: así el cerrojo
      // queda a la vista desde la cadera. Apuntando apenas se mueve y la mira sigue en el ojo.
      const k = open * (1 - 0.75 * ads);
      rig.rotation.z += 0.34 * k;
      rig.rotation.x += 0.1 * k;
      rig.rotation.y += 0.12 * k;
      rig.position.x -= 0.035 * k;
      rig.position.y += 0.045 * k;
      rig.position.z -= 0.06 * k;
    }
    setBipod(gun, draw.braced ? 1 : 0, dt);
    // Granada: el fusil baja y se inclina mientras la otra mano la prepara y la lanza.
    const wrapDip = wrapping.update(draw.wrap || 0, !!draw.wrapMate, dt, t),
      dip = Math.max(throwing.update(draw.nade || 0, toss, !!draw.soft, dt, t), wrapDip);
    if (dip > 0.35 && !tubeHand) lh.visible = false;
    if (dip > 0) {
      rig.position.y -= 0.22 * dip;
      rig.position.x += 0.06 * dip;
      rig.rotation.x -= 0.5 * dip;
      rig.rotation.z -= 0.45 * dip;
      rig.position.y -= 0.3 * wrapDip;
    }
    // Cambio de arma: guarda la actual hacia abajo y levanta la nueva con asentamiento.
    if (swap < 1) {
      const c = carryPose(slot, swap);
      rig.position.x += c[0];
      rig.position.y += c[1];
      rig.position.z += c[2];
      rig.rotation.x += c[3];
      rig.rotation.y += c[4];
      rig.rotation.z += c[5];
      // Al sacar, la mano de apoyo llega un instante después y toma el arma.
      if (swap >= 0.5 && !tube) {
        const late = 1 - smooth((swap - 0.62) / 0.33);
        lh.position.y -= 0.2 * late;
        lh.position.x -= 0.07 * late;
        lh.position.z += 0.05 * late;
      }
      if (swap >= 0.5 && load.swap < 0.5) recoil.vr += slot === 7 ? 0.9 : 0.5;
    }
    load.swap = swap;
    // Mantener el centro óptico sobre la línea de visión al apoyar la culata.
    if(ads>.4 && !toss && !reload && swap>=.85){
      const eye=tube?V(-.078,.204,-.065):lens?lens.position:V(0,pistol?.12:holo?.194:IRONS[gun.userData.slot]??.174,holo?.039:.026);
      const projected=eye.clone().applyQuaternion(rig.quaternion).add(rig.position);
      const weight=T.MathUtils.smoothstep(ads,.4,.98);
      rig.position.x-=projected.x*weight;
      rig.position.y-=projected.y*weight;
      if(tube)rig.position.z-=0.06*weight;
    }
    if(holo){
      rig.updateMatrixWorld();
      const center=holo.parent.localToWorld(new T.Vector3(0,.194,.039));
      center.x=center.y=0;
      holo.parent.worldToLocal(center);
      holo.position.set(0,.194,.039).lerp(center,ads);
      holo.visible=ads>.4 && swap>=.85 && Math.abs(center.x)<holo.userData.win[0] && Math.abs(center.y-.194)<holo.userData.win[1];
    }
    flash.visible = fire > 0.62;
    star.material.opacity = Math.min(1, (fire - 0.62) * 4);
    blaze.position.set(rig.position.x, rig.position.y + 0.05, rig.position.z - 0.55);
    blaze.intensity = fire > 0.55 ? (quiet ? 0.25 : 1.6) * fire * fire : 0;
    armR.visible=rh.visible;
    if(armR.visible){
      _qa.copy(rig.quaternion).multiply(rh.quaternion);
      right.userData.cuff(_a,armOut);
      _a.applyQuaternion(_qa).add(_b.copy(rh.position).applyQuaternion(rig.quaternion)).add(rig.position);
      armR.userData.pose(_a,armOut.applyQuaternion(_qa),SHOULDER_R,1);
    }
    if (prop > 0 && !toss && !tubeHand) {
      // La palma va del arma al suelo y vuelve.
      left.userData.grab(gripOf('suelta'), 1 - Math.exp(-dt * 16));
      _qa.copy(rig.quaternion).invert();
      lh.position.lerp(_a.copy(draw.palm).sub(rig.position).applyQuaternion(_qa), prop);
      lh.quaternion.slerp(_qa.multiply(draw.palmQ), prop);
    }
    arm.visible=lh.visible;
    if(arm.visible){
      _qa.copy(rig.quaternion).multiply(lh.quaternion);
      left.userData.cuff(armFrom,armOut);
      armFrom.applyQuaternion(_qa).add(_b.copy(lh.position).applyQuaternion(rig.quaternion)).add(rig.position);
      arm.userData.pose(armFrom,armOut.applyQuaternion(_qa),SHOULDER);
    }
    wrapping.follow(arm.visible && !draw.bare ? arm : null);
    rig.updateMatrixWorld(true);
    flash.getWorldPosition(draw.muzzle);
    if (lens) {
      lens.material.uniforms.map.value = draw.scope.map;
      lens.material.uniforms.uOn.value = draw.scope.on;
      lens.material.uniforms.uRaw.value = draw.scope.raw ? 1 : 0;
    }
    if (gun.userData.kit & (LASER | LIGHT)) {
      eye = part(gun, 'laserEye');
      const bulb = part(gun, 'lampEye');
      if (bulb) bulb.getWorldPosition(draw.lamp);
      if (eye || bulb) {
        eye?.getWorldPosition(draw.laser);
        draw.laserDir.set(0, 0, -1).applyQuaternion(rig.quaternion).normalize();
      }
    }
    // Solo las manos (el artillero de la camioneta vendándose).
    rig.visible=!draw.bare;
    if(draw.bare)arm.visible=armR.visible=false;
    renderer.clearDepth();
    if (!scene.environment) applyEnv(scene, renderer, false);
    renderer.render(scene, cam);
  };
  // Deja un arma lista en la placa (piezas, texturas y programas) dibujándola una vez donde no se ve. Si no, se
  // trababa el cuadro la primera vez que se la sacaba.
  draw.wrapping = wrapping;
  draw.warm = (renderer, target, slot) => {
    const was = gun.userData.slot,
      hidden = [],
      show = (o) => o.traverse((q) => (q.visible || (hidden.push(q), (q.visible = true)), 0));
    equip(gun, slot);
    if (!scene.environment) applyEnv(scene, renderer, false);
    for (const o of gun.children) if (o.visible || (slot === 6 && o.name === 'reloadRocket')) show(o);
    show(throwing.root);
    show(wrapping.root);
    aparte(scene);
    const loose = [];
    scene.traverse((o) => o.isMesh && o.frustumCulled && (loose.push(o), (o.frustumCulled = false)));
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    for (const o of loose) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
    equip(gun, was);
  };
  // dir: hacia el sol, visto desde la cámara. lit: 1 al sol, 0 a la sombra.
  draw.sunlight = (dir, lit) => {
    sun.position.copy(dir).multiplyScalar(5);
    sun.intensity = 0.25 + 3.1 * lit;
    hemi.intensity = 1.05 + 0.35 * lit;
    sky.intensity = 0.55 + 0.45 * lit;
    scene.environmentIntensity = 0.55 + 0.5 * lit;
  };
  draw.muzzle = new T.Vector3(0.18, -0.1, -1.04);
  draw.palm = new T.Vector3(-0.2, -0.5, -0.4);
  draw.palmQ = new T.Quaternion();
  draw.fov = cam.fov;
  // Accesorios: el láser informa dónde está su lente y hacia dónde apunta el arma.
  let quiet = false,
    eye = null,
    holo = null, lens = null,
    eyeIn = 0;
  const lensMat = scopeLensMaterial();
  draw.kit = (kit) => {
    fitKit(gun, kit);
    quiet = !!(kit & SUPP);
    eye = kit & (LASER | LIGHT) ? part(gun, 'laserEye') : null;
    draw.laser.set(0, 0, 0);
    // Con las miras de punto el ojo queda cerca del vidrio: el aro se ve grande y no como un puntito a lo lejos.
    eyeIn = kit & SCOPE ? 0.14 : (kit & 24) === 16 ? [0.06, 0.15, 0.095][styleOf(kit, KIT.OV)] ?? 0.06 : kit & 16 ? 0.052 : 0;
    holo = kit&16 ? part(gun, 'holoDot') : null;
    lensMat.uniforms.uFour.value=kit&8?1:0;
    lens = kit & SCOPE ? part(gun, 'scopeLens') : null;
    if (lens) lens.material = lensMat;
  };
  // Imagen de la mira 2×: textura y cuánto se ve (0 = vidrio oscuro, 1 = ojo en el ocular).
  draw.scope = { map: null, on: 0 };
  draw.gun = gun;
  draw.laser = new T.Vector3();
  draw.lamp = new T.Vector3();
  draw.laserDir = new T.Vector3(0, 0, -1);
  draw.recoil = recoil;
  return draw;
}
