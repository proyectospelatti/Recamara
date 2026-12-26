import * as T from 'three';
import { group } from './parts.js';
import { blenderModel } from './modelos.js';
import { muzzleTip } from './kit.js';
import { isShort, KIT, LMG, REVOLVER } from './shared.js';
const cache = {};
// Altura de la línea de mira de las armas con alza y guion propios (las demás usan los del riel: 0,174).
// Centro óptico del lanzacohetes.
export const TUBO_X = -0.078, TUBO_Y = 0.204;
export const IRONS = { 1: 0.1425, 10: 0.1395, 11: 0.138, 12: 0.1435, 14: 0.1395 };
// Dónde encastra el cargador de las armas largas (las cortas lo llevan en su propio origen).
const SEAT = [0, 0.026, -0.1];
// Las armas vienen de Blender. Se separan las piezas que se mueven para las animaciones.
function imported(slot, detail) {
  const out = group(),
    m = blenderModel(String(slot), detail),
    move = (name, pivot, ...parts) => {
      const a = group(),
        inner = group();
      a.name = name;
      a.position.set(...pivot);
      a.userData.pivot = pivot;
      inner.position.set(-pivot[0], -pivot[1], -pivot[2]);
      for (const p of parts) if (p) inner.add(p.clone());
      a.add(inner);
      out.add(a);
      return a;
    };
  out.add(m.body.clone());
  // Armas clásicas: el riel aparece con una óptica puesta y le deja el lugar el alza propia.
  for (const k of ['riel', 'alza'])
    if (m[k]) {
      const g = m[k].clone();
      g.name = k;
      out.add(g);
    }
  if (slot === REVOLVER) {
    // El tambor cuelga de un brazo (crane): sale a la izquierda para cargar y gira en cada tiro.
    const crane = group(),
      at = [-0.006, 0.044, 0];
    crane.name = 'crane';
    crane.position.set(...at);
    const drum = group();
    drum.name = 'cylinder';
    drum.position.set(0 - at[0], 0.0775 - at[1], 0);
    for (const k of ['cylinder', 'rounds']) {
      const g = m[k].clone();
      g.name = k === 'rounds' ? 'rounds' : '';
      g.position.set(0, -0.0775, 0);
      drum.add(g);
    }
    crane.add(drum);
    out.add(crane);
    move('action', [0, 0.066, 0.03], m.action);
  } else move('action', slot === 8 ? [0, 0.094, 0] : [0, 0, 0], m.action); // el cerrojo del TP-8 gira en su eje
  if (slot === LMG) {
    // AL-100: tapa con bisagra adelante, caja que se cambia y cinta que avanza un eslabón por tiro.
    move('cover', [0, 0.1, -0.25], m.cover);
    const box = m.box.clone(),
      belt = m.belt.clone();
    box.name = 'ammoBox';
    belt.name = 'belt';
    belt.userData.step = [0.0024, -0.007, 0];
    out.add(box, belt);
    return out;
  }
  const mag = group();
  mag.name = 'mag' + slot;
  for (const k of ['std', 'ext']) {
    const g = m['mag/' + k]?.clone();
    if (!g) continue;
    g.name = k;
    g.visible = k === 'std';
    mag.add(g);
  }
  if (slot === REVOLVER) mag.visible = false;
  else if (!isShort(slot) && slot !== 8) mag.position.set(...SEAT);
  out.add(mag);
  return out;
}
// Cargador ampliado: cambia el cargador entero.
function extended(gun, slot, on) {
  const mag = gun.children.find((o) => o.name === 'variant' + slot)?.getObjectByName('mag' + slot),
    ext = mag?.children.find((o) => o.name === 'ext');
  if (ext) for (const o of mag.children) o.visible = o.name === (on ? 'ext' : 'std');
}

// Parte cada malla del tubo en dos: lo que es del anillo (arriba y a la izquierda) y el resto.
function sinAro(body, aro) {
  const out = body.clone();
  body.updateMatrixWorld(true);
  out.updateMatrixWorld(true);
  const v = new T.Vector3(),
    parte = [];
  out.traverse((o) => o.isMesh && parte.push(o));
  for (const o of parte) {
    const g = o.geometry,
      P = g.attributes.position,
      n = g.index ? g.index.count : P.count,
      si = [],
      no = [];
    for (let t = 0; t < n; t += 3) {
      const q = [0, 1, 2].map((j) => (g.index ? g.index.getX(t + j) : t + j));
      v.set(0, 0, 0);
      for (const i of q) v.x += P.getX(i) / 3, (v.y += P.getY(i) / 3), (v.z += P.getZ(i) / 3);
      v.applyMatrix4(o.matrixWorld);
      (v.x < -0.036 && v.y > 0.1705 ? si : no).push(...q);
    }
    if (!si.length) continue;
    const de = (ix) => ((o2) => (o2.setIndex(ix), o2))(g.clone());
    const pieza = new T.Mesh(de(si), o.material);
    pieza.applyMatrix4(o.matrixWorld);
    aro.add(pieza);
    o.geometry = de(no);
  }
  return out;
}
// Cuchillo y lanzacohetes: una sola pieza; el cohete que asoma se oculta al disparar.
function model(slot, detail) {
  const out = group(),
    m = blenderModel(String(slot), detail);
  if (slot !== 6) return out.add(m.body.clone()), out;
  // El anillo de puntería va aparte: con una mira 2× o 4× se saca y queda solo el soporte.
  const aro = group();
  aro.name = 'aro';
  out.add(sinAro(m.body, aro), aro);
  const warhead = m.warhead.clone();
  warhead.name = 'warhead';
  // Retícula verde iluminada con punto central y marcas de caída (50, 100 y 150 m).
  const mat = new T.MeshBasicMaterial({ color: 0x7eff72, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false }),
    ret = group();
  ret.position.set(-0.078, 0.204, -0.065);
  for (const [w, h, x, y] of [[0.0022, 0.0022, 0, 0], [0.0012, 0.012, 0, 0.014], [0.014, 0.0012, -0.015, 0], [0.014, 0.0012, 0.015, 0], [0.011, 0.0011, 0, -0.006], [0.0085, 0.0011, 0, -0.012], [0.006, 0.0011, 0, -0.018], [0.001, 0.018, 0, -0.011]]) {
    const o = new T.Mesh(new T.BoxGeometry(w, h, 0.0008), mat);
    o.position.set(x, y, 0);
    ret.add(o);
  }
  aro.add(ret);
  out.add(warhead);
  return out;
}

// Pistolas (y el cuchillo): se arman más atrás, con su propio cañón corto.
const short = (slot) => isShort(slot) || slot === 5;
export function equip(gun, slot = 0) {
  if (gun.userData.slot === slot && gun.userData.mounted === gun.userData.kit) return;
  gun.userData.slot = slot;
  gun.userData.mounted = gun.userData.kit;
  const kit = gun.userData.kit || 0,
    detail = !!gun.userData.detail,
    tip = muzzleTip(kit) ?? -0.624;
  for (const obj of gun.children) {
    if (obj.name.startsWith('kit-')) {
      obj.position.z = short(slot) ? (obj.name === 'kit-supp' ? 0.414 : obj.name === 'kit-comp' ? (slot === REVOLVER ? 0.392 : 0.414) : obj.name === 'kit-laser' ? 0.22 : 0) : 0;
      // La precarga del RPG usa el mismo modelo que vuelve a las manos.
      obj.visible = (slot !== 6 || obj.name === 'kit-scope') && slot !== 5 && !!obj.userData.fitted;
      // En el lanzacohetes la mira va sobre el soporte de la izquierda, donde estaba el anillo.
      if (obj.name === 'kit-scope') obj.position.set(slot === 6 ? TUBO_X : 0, slot === 6 ? TUBO_Y - 0.194 : 0, slot === 6 ? -0.02 : 0);
    } else if (obj.name === 'flash') {
      // El lanzacohetes tira desde la boca del tubo, más alta que el cañón del fusil.
      obj.position.z = slot === 6 ? -0.62 : tip + (short(slot) ? 0.414 : 0);
      obj.position.y = slot === 6 ? 0.12 : 0.09;
    }
    else if (obj.name === 'sight') obj.visible = slot !== 5 && slot !== 6 && slot !== 8 && !isShort(slot) && !(slot in IRONS) && !(kit & 28);
    else if (obj.name === 'reloadRocket') obj.visible = false;
    else obj.visible = false;
  }
  {
    const name = 'variant' + slot;
    let item = gun.getObjectByName(name);
    if (!item) {
      item = (cache[slot + (detail ? '' : '-')] ??= slot === 5 || slot === 6 ? model(slot, detail) : imported(slot, detail)).clone();
      item.name = name;
      gun.add(item);
    }
    item.visible = true;
    if (slot === 6) item.getObjectByName('aro').visible = !(kit & 28);
    if (slot in IRONS)
      for (const o of item.children)
        if (o.name === 'riel') o.visible = !!(kit & 28);
        else if (o.name === 'alza') o.visible = !(kit & 28);
  }
  extended(gun, slot, !!(kit & KIT.EXT));
  gun.userData.repinta?.(); // pinturas.js: la pieza recién puesta lleva la pintura del arma
}
