import * as T from 'three';
import { parts, group } from './parts.js';
import { blenderModel } from './modelos.js';
import { isShort, KIT, REVOLVER } from './shared.js';
const cache = {};
// Dónde encastra el cargador de las armas largas (las cortas lo llevan en su propio origen).
const SEAT = [0, 0.026, -0.1];
// Armas nuevas: vienen de Blender. Se separan las piezas que se mueven para las animaciones.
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
  } else move('action', [0, 0, 0], m.action);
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
  else if (!isShort(slot)) mag.position.set(...SEAT);
  out.add(mag);
  return out;
}
// Cargador ampliado: cambia el cargador entero o, en las primeras armas, le agrega el suplemento.
const EXT_OF = { 0: 'mag', 1: 'mag', 2: 'mag', 3: 'pmag', 4: 'pmag', 8: 'mag8' };
function extended(gun, slot, on, detail) {
  const old = EXT_OF[slot],
    holder = old === 'mag' ? gun.children.find((o) => o.name === 'mag') : gun.children.find((o) => o.name === 'variant' + slot)?.getObjectByName(old ?? 'mag' + slot);
  if (!holder) return;
  if (!old) {
    const ext = holder.children.find((o) => o.name === 'ext');
    for (const o of holder.children) if (ext) o.visible = o.name === (on ? 'ext' : 'std');
    return;
  }
  let more = holder.children.find((o) => o.name === 'ext');
  if (on && !more) {
    more = blenderModel('ext', detail)[old].clone();
    more.name = 'ext';
    holder.add(more);
  }
  if (more) more.visible = on;
}

function bore(z, r = 0.005) {
  const m = new T.Mesh(new T.CircleGeometry(r, 14), new T.MeshBasicMaterial({ color: 0x050606 }));
  m.position.set(0, 0.09, z);
  m.rotation.y = Math.PI;
  return m;
}

function model(slot) {
  const out = group();
  const metal = parts(),
    steel = parts(),
    wood = parts(),
    poly = parts(),
    rub = parts(),
    // Pieza móvil de cada arma (corredera, portacerrojo o cerrojo): va en su propio grupo
    // 'action' para que el arma en primera persona la mueva en cada disparo.
    act = parts(),
    actMetal = parts(),
    actPoly = parts(),
    actRub = parts();
  const action = (pivot = [0, 0, 0]) => {
    const a = group(),
      inner = group();
    a.name = 'action';
    a.position.set(...pivot);
    inner.position.set(-pivot[0], -pivot[1], -pivot[2]);
    inner.add(act.end('steel'), actMetal.end('metal'), actPoly.end('polymer'), actRub.end('rubber'));
    a.add(inner);
    a.userData.pivot = pivot;
    return a;
  };
  const blk = 0x171a19,
    park = 0x353936,
    gun = 0x454a49,
    satin = 0x9ea29d,
    walnut = 0x714328,
    walnutDark = 0x56311d,
    od = 0x2a2f2a,
    boreCol = 0x080909;

  if (slot === 5) {
    // Cuchillo táctico tipo bayoneta: hoja clip-point biselada en acero satinado,
    // vaceador, dentado dorsal, guarda metálica, empuñadura estriada y pomo.
    const shape = new T.Shape();
    shape.moveTo(0.04, 0.077);
    shape.lineTo(0.205, 0.077);
    shape.quadraticCurveTo(0.258, 0.082, 0.304, 0.114); // filo curvo hasta la punta
    shape.lineTo(0.236, 0.123); // lomo clip-point
    shape.lineTo(0.04, 0.123);
    shape.closePath();
    const bladeGeo = new T.ExtrudeGeometry(shape, {
      depth: 0.0044,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    // Girar del plano XY (+X adelante) al eje -Z de las armas.
    bladeGeo.translate(0, 0, -0.0022);
    bladeGeo.rotateY(Math.PI / 2);
    steel.add(bladeGeo, satin, [0, 0, 0]);
    // Filo brillante inferior y vaceador oscuro (fuller).
    steel.b(0xc9ceca, [0, 0.077, -0.145], [0.003, 0.007, 0.195], null, 0.001);
    metal.b(park, [0, 0.106, -0.132], [0.0095, 0.0085, 0.145], null, 0.001);
    // Dentado táctico en el lomo.
    for (let i = 0; i < 9; i++) {
      steel.b(0x7c8280, [0, 0.1255, -0.056 - i * 0.01], [0.006, 0.0045, 0.0045], [0.35, 0, 0]);
    }
    // Guarda con ojal de bayoneta y pomo metálico.
    metal.b(park, [0, 0.098, -0.036], [0.022, 0.076, 0.013], null, 0.003);
    metal.ring(gun, [0, 0.132, -0.036], 0.011, 0.0028, [0, 0, 0], 14);
    metal.b(park, [0, 0.09, 0.088], [0.03, 0.044, 0.02], null, 0.004);
    metal.rod(gun, [0, 0.09, 0.096], [0, 0.09, 0.106], 0.009, 0.007, 10);
    // Empuñadura anatómica con anillos de cuero/goma.
    for (let i = 0; i < 7; i++) {
      const z = -0.022 + i * 0.0155;
      rub.rod(i % 2 ? 0x262622 : 0x3a2e22, [0, 0.094, z], [0, 0.094, z + 0.0135], 0.0165 + (i === 3 ? 0.002 : 0), 0.016 + (i === 3 ? 0.002 : 0), 14);
    }
    rub.rod(0x20211e, [0, 0.094, -0.032], [0, 0.094, 0.08], 0.014, 0.014, 12);
    out.add(steel.end('steel'), metal.end('metal'), rub.end('rubber'));
    return out;
  }

  if (slot === 6) {
    // LC-90: lanzacohetes antitanque con tubo de fibra de vidrio texturizado (tejido, desgaste,
    // rayones y franja de advertencia), abrazaderas metálicas con bulones, tobera trasera
    // quemada y mira lateral abierta con retícula verde iluminada para apuntar con claridad.
    const Y = 0.12,
      R = 0.045;
    let tubeMap = null;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 256;
      const cx = cv.getContext('2d');
      const grad = cx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#444c33');
      grad.addColorStop(0.5, '#596342');
      grad.addColorStop(1, '#3c432d');
      cx.fillStyle = grad;
      cx.fillRect(0, 0, 512, 256);
      // Trama sutil de fibra de vidrio.
      cx.strokeStyle = 'rgba(20,24,14,0.18)';
      cx.lineWidth = 1;
      for (let i = 0; i < 512; i += 8) {
        cx.beginPath();
        cx.moveTo(i, 0);
        cx.lineTo(i, 256);
        cx.stroke();
      }
      for (let j = 0; j < 256; j += 8) {
        cx.beginPath();
        cx.moveTo(0, j);
        cx.lineTo(512, j);
        cx.stroke();
      }
      // Manchas de aceite/polvo y rayones de uso.
      for (let k = 0; k < 220; k++) {
        const x = (k * 73) % 512,
          y = (k * 41) % 256,
          w = 6 + (k % 24),
          h = 2 + (k % 8);
        cx.fillStyle = k % 3 ? 'rgba(24,26,18,0.08)' : 'rgba(165,160,128,0.08)';
        cx.fillRect(x, y, w, h);
      }
      cx.strokeStyle = 'rgba(195,195,175,0.22)';
      cx.lineWidth = 1.2;
      for (let k = 0; k < 26; k++) {
        const x = (k * 97) % 490,
          y = (k * 53) % 240;
        cx.beginPath();
        cx.moveTo(x, y);
        cx.lineTo(x + 14 + (k % 18), y + ((k % 3) - 1) * 4);
        cx.stroke();
      }
      // Franja amarilla de carga HEAT y esténcil táctico.
      cx.fillStyle = '#c9a33a';
      cx.fillRect(426, 0, 16, 256);
      cx.fillStyle = 'rgba(16,18,12,0.72)';
      cx.font = 'bold 20px monospace';
      cx.fillText('LC-90 AT', 220, 72);
      cx.fillText('HEAT-90', 220, 198);
      cx.font = 'bold 12px monospace';
      cx.fillStyle = 'rgba(218,194,108,0.78)';
      cx.fillText('ATENCION · CHORRO TRASERO', 56, 134);
      tubeMap = new T.CanvasTexture(cv);
      tubeMap.colorSpace = T.SRGBColorSpace;
      tubeMap.wrapS = T.ClampToEdgeWrapping;
      tubeMap.wrapT = T.RepeatWrapping;
      tubeMap.anisotropy = 4;
    }
    const tubeMat = new T.MeshStandardMaterial({
      color: tubeMap ? 0xffffff : 0x525a3e,
      map: tubeMap,
      roughness: 0.72,
      metalness: 0.14,
    });
    const tubeGeo = new T.CylinderGeometry(R, R, 0.98, 28, 1, false);
    tubeGeo.rotateX(Math.PI / 2);
    const tubeMesh = new T.Mesh(tubeGeo, tubeMat);
    tubeMesh.position.set(0, Y, -0.07);
    tubeMesh.rotation.z = Math.PI / 2;
    tubeMesh.castShadow = true;
    tubeMesh.receiveShadow = true;
    out.add(tubeMesh);

    const fiberDark = 0x303624;
    // Abrazaderas metálicas de refuerzo con bulones.
    for (const z of [0.36, 0.12, -0.04, -0.3]) {
      metal.rod(fiberDark, [0, Y, z + 0.014], [0, Y, z - 0.014], R + 0.0045, R + 0.0045, 24);
      for (const s of [-1, 1]) steel.b(0x7c827b, [s * (R + 0.004), Y + 0.012, z], [0.006, 0.008, 0.008], null, 0.001);
    }
    // Franja amarilla de relieve y banda de agarre delantera texturizada.
    rub.rod(0x1f221d, [0, Y, -0.18], [0, Y, -0.28], R + 0.0022, R + 0.0022, 24);
    for (let i = 0; i < 4; i++) rub.rod(0x171916, [0, Y, -0.19 - i * 0.025], [0, Y, -0.2 - i * 0.025], R + 0.004, R + 0.004, 24);
    // Paragolpes de goma adelante y boca oscura.
    rub.rod(0x191b18, [0, Y, -0.552], [0, Y, -0.61], R + 0.01, R + 0.0075, 24);
    out.add(bore(-0.612, R - 0.004));
    out.children[out.children.length - 1].position.y = Y;
    // Tobera trasera abocinada, anillo metálico y centro quemado.
    metal.rod(0x282b26, [0, Y, 0.42], [0, Y, 0.51], R + 0.003, R + 0.019, 24);
    steel.rod(0x4b473e, [0, Y, 0.495], [0, Y, 0.512], R + 0.016, R + 0.0195, 24);
    const back = new T.Mesh(new T.CircleGeometry(R + 0.013, 20), new T.MeshBasicMaterial({ color: 0x0a0a09 }));
    back.position.set(0, Y, 0.506);
    out.add(back);
    // Correa: dos argollas y la cinta por debajo.
    for (const z of [0.3, -0.42]) metal.ring(0x2a2d27, [0, Y - R - 0.006, z], 0.012, 0.003, [0, Math.PI / 2, 0], 12);
    rub.b(0x262a20, [0.0, Y - R - 0.03, -0.06], [0.03, 0.004, 0.66], [0.04, 0, 0]);
    // Apoyo de hombro acolchado con nervaduras bajo el tubo.
    rub.b(0x20231c, [0, Y - R - 0.012, 0.19], [0.052, 0.026, 0.16], null, 0.006);
    for (let i = 0; i < 4; i++) rub.b(0x161814, [0, Y - R - 0.025, 0.14 + i * 0.032], [0.054, 0.006, 0.012]);
    // Caja del disparador con seguro, empuñadura con gatillo (en el mismo lugar que la del fusil).
    poly.b(od, [0, Y - R - 0.016, 0.0], [0.04, 0.034, 0.12], null, 0.005);
    poly.b(blk, [0, 0.006, 0.012], [0.039, 0.105, 0.047], [-0.29, 0, 0], 0.005);
    for (let i = 0; i < 5; i++) rub.b(0x191c1a, [0, 0.036 - i * 0.015, 0.018 + i * 0.004], [0.041, 0.005, 0.044], [-0.29, 0, 0]);
    poly.b(blk, [0, 0.03, -0.05], [0.014, 0.007, 0.06]);
    steel.b(0x888c88, [0, 0.042, -0.022], [0.008, 0.022, 0.006], [0.22, 0, 0]);
    metal.b(0xb23a26, [0.022, 0.058, -0.01], [0.006, 0.012, 0.016], null, 0.002); // seguro rojo
    // Empuñadura delantera vertical bajo el tubo.
    poly.b(od, [0, Y - R - 0.012, -0.3], [0.036, 0.024, 0.06], null, 0.004);
    poly.b(blk, [0, 0.03, -0.3], [0.032, 0.08, 0.036], [0.12, 0, 0], 0.006);
    // Mira óptica lateral despejada a la izquierda: ventana amplia y sin poste ni alza que tapen.
    const SX = -0.078,
      SY = 0.204,
      SZ = -0.065;
    metal.b(0x20221e, [-R - 0.01, Y + 0.022, SZ + 0.01], [0.038, 0.018, 0.046], [0, 0, -0.3], 0.003);
    metal.b(0x20221e, [SX, SY - 0.046, SZ], [0.007, 0.042, 0.01], null, 0.001);
    metal.ring(0x161916, [SX, SY, SZ], 0.027, 0.0022, [0, 0, 0], 28);
    // Retícula verde iluminada con punto central y marcas de caída por distancia.
    const retMat = new T.MeshBasicMaterial({ color: 0x7eff72, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false });
    const ret = new T.Group();
    ret.position.set(SX, SY, SZ);
    const rAdd = (w, h, x, y) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, 0.0008), retMat);
      m.position.set(x, y, 0);
      ret.add(m);
    };
    rAdd(0.0022, 0.0022, 0, 0); // punto central
    rAdd(0.0012, 0.012, 0, 0.014); // línea superior
    rAdd(0.014, 0.0012, -0.015, 0); // brazo izquierdo
    rAdd(0.014, 0.0012, 0.015, 0); // brazo derecho
    // Marcas de caída (50 m, 100 m, 150 m) debajo del centro.
    rAdd(0.011, 0.0011, 0, -0.006);
    rAdd(0.0085, 0.0011, 0, -0.012);
    rAdd(0.006, 0.0011, 0, -0.018);
    rAdd(0.001, 0.018, 0, -0.011);
    out.add(ret);
    // Alza trasera baja tipo guía (no tapa el centro de la ventana).
    metal.b(0x1d201c, [SX, SY - 0.029, 0.06], [0.012, 0.008, 0.012], null, 0.001);
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'));
    // Punta del cohete asomando en la boca: se ve solo con el tubo cargado.
    const warhead = group();
    warhead.name = 'warhead';
    const nose = new T.Mesh(new T.ConeGeometry(R - 0.007, 0.085, 22).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x5d6256, metalness: 0.58, roughness: 0.42 }));
    nose.position.set(0, Y, -0.592);
    const noseBand = new T.Mesh(new T.CylinderGeometry(R - 0.011, R - 0.007, 0.012, 22).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0xc9a33a, roughness: 0.5, metalness: 0.1 }));
    noseBand.position.set(0, Y, -0.562);
    const tip = new T.Mesh(new T.SphereGeometry(0.0085, 10, 8), new T.MeshStandardMaterial({ color: 0xb08f4c, metalness: 0.85, roughness: 0.28 }));
    tip.position.set(0, Y, -0.634);
    warhead.add(nose, noseBand, tip);
    out.add(warhead);
    return out;
  }

  if (slot === 7) {
    // AL-100: ametralladora liviana del apoyo. Cajón largo con tapa de alimentación abisagrada,
    // caja de 100 cartuchos de polímero con la cinta entrando por la izquierda, cañón pesado con
    // camisa ventilada y asa de transporte, bípode plegado, culata esqueletada y riel arriba.
    const tan = 0x5a5440,
      tanDark = 0x433f30,
      brass = 0xb08a3e;
    // Cajón de mecanismos y tapa de alimentación con su bisagra y traba.
    metal.b(gun, [0, 0.078, -0.09], [0.054, 0.056, 0.32], null, 0.005);
    // Tapa de alimentación: pieza aparte con la bisagra adelante; se levanta al recargar.
    const lid = parts(),
      lidIn = parts();
    lid.b(park, [0, 0.106, -0.07], [0.058, 0.02, 0.22], null, 0.004);
    metal.rod(blk, [-0.03, 0.104, 0.04], [0.03, 0.104, 0.04], 0.006, 0.006, 10);
    steel.b(0x7d817c, [0.031, 0.1, -0.18], [0.006, 0.014, 0.03], null, 0.002);
    for (let i = 0; i < 6; i++) lid.b(blk, [0, 0.117, -0.0 - i * 0.03], [0.05, 0.004, 0.012]);
    // Riel corto sobre la tapa, a la altura de las miras de las demás armas.
    lid.b(blk, [0, 0.116, -0.115], [0.032, 0.02, 0.27], null, 0.002);
    for (let i = 0; i < 24; i++)
      lid.b(i % 4 === 0 ? 0x454a46 : 0x333735, [0, 0.129, 0.01 - i * 0.01125], [0.037, 0.008, 0.007]);
    // Por dentro: garras que mueven la cinta, y debajo la bandeja donde se apoya.
    lidIn.b(0x9ea29d, [0, 0.0945, -0.09], [0.03, 0.004, 0.12], null, 0.001);
    for (const z of [-0.06, -0.1, -0.13]) lidIn.b(0x6c706a, [0.006, 0.092, z], [0.02, 0.005, 0.01]);
    metal.b(0x15181a, [0, 0.1, -0.08], [0.046, 0.008, 0.19]);
    steel.b(0x7d817c, [-0.004, 0.1045, -0.092], [0.042, 0.002, 0.05], null, 0.0006);
    const cover = group();
    cover.name = 'cover';
    cover.position.set(0, 0.1, -0.25);
    const coverIn = group();
    coverIn.position.set(0, -0.1, 0.25);
    coverIn.add(lid.end('metal'), lidIn.end('steel'));
    cover.add(coverIn);
    out.add(cover);
    // Ventana de expulsión, palanca de carga derecha y selector.
    metal.b(blk, [0.028, 0.072, -0.12], [0.005, 0.024, 0.09]);
    act.b(0x8c908b, [0.0285, 0.072, -0.142], [0.004, 0.019, 0.04], null, 0.001);
    actMetal.b(blk, [0.0302, 0.072, -0.155], [0.0012, 0.006, 0.012]);
    metal.b(blk, [0.031, 0.088, -0.21], [0.006, 0.014, 0.05]);
    poly.rod(blk, [0.034, 0.088, -0.225], [0.052, 0.088, -0.225], 0.007, 0.006, 10);
    metal.b(blk, [-0.028, 0.062, -0.012], [0.005, 0.01, 0.03], [0.3, 0, 0]);
    // Caja de munición con tapa, refuerzos y la cinta de cartuchos que sube al cajón.
    const can = parts();
    can.b(tan, [-0.012, 0.0, -0.1], [0.07, 0.1, 0.12], null, 0.008);
    can.b(tanDark, [-0.012, 0.052, -0.1], [0.074, 0.012, 0.124], null, 0.004);
    for (const z of [-0.06, -0.14]) can.b(tanDark, [-0.012, 0.0, z], [0.073, 0.094, 0.008], null, 0.002);
    can.b(tanDark, [-0.049, -0.005, -0.1], [0.004, 0.05, 0.07], null, 0.002);
    const ammoBox = group();
    ammoBox.name = 'ammoBox';
    ammoBox.add(can.end('polymer'));
    out.add(ammoBox);
    // Cinta: en cada disparo sube un eslabón hacia el cajón.
    const beltSteel = parts(),
      beltMetal = parts();
    for (let i = -1; i < 5; i++) {
      const y = 0.058 + i * 0.007,
        x = -0.03 - i * 0.0025;
      beltSteel.rod(brass, [x - 0.012, y, -0.088 - i * 0.004], [x + 0.012, y, -0.088 - i * 0.004], 0.0042, 0.0034, 8);
      beltMetal.b(blk, [x, y, -0.081 - i * 0.004], [0.026, 0.003, 0.004]);
    }
    const belt = group();
    belt.name = 'belt';
    belt.userData.step = [0.0025, -0.007, 0.004];
    belt.add(beltSteel.end('steel'), beltMetal.end('metal'));
    out.add(belt);
    // Guardamonte, gatillo y empuñadura con estrías.
    metal.b(blk, [0, 0.017, 0.012], [0.014, 0.007, 0.06]);
    steel.b(0x7c807c, [0, 0.032, 0.02], [0.007, 0.022, 0.006], [0.28, 0, 0]);
    poly.b(0x202421, [0, 0.004, 0.05], [0.037, 0.118, 0.047], [-0.27, 0, 0], 0.005);
    for (let i = 0; i < 6; i++) rub.b(0x161816, [0, 0.043 - i * 0.014, 0.044 + i * 0.004], [0.039, 0.005, 0.038], [-0.27, 0, 0]);
    // Culata esqueletada fija con cantonera de goma y monópode plegado.
    poly.b(od, [0, 0.086, 0.12], [0.046, 0.03, 0.17], [0.04, 0, 0], 0.005);
    poly.b(od, [0, 0.03, 0.15], [0.042, 0.022, 0.15], [-0.22, 0, 0], 0.005);
    poly.b(od, [0, 0.055, 0.215], [0.044, 0.1, 0.03], [0.06, 0, 0], 0.005);
    rub.b(blk, [0, 0.058, 0.238], [0.05, 0.13, 0.02], [0.06, 0, 0], 0.006);
    steel.rod(0x5c605c, [0, 0.0, 0.2], [0, 0.0, 0.1], 0.006, 0.006, 8);
    // Camisa del cañón ventilada, asa de transporte y cañón pesado con apagallamas.
    metal.rod(park, [0, 0.085, -0.25], [0, 0.085, -0.5], 0.022, 0.022, 18);
    for (let i = 0; i < 7; i++)
      for (const a of [0.6, -0.6, Math.PI])
        metal.b(0x0b0c0c, [Math.sin(a) * 0.021, 0.085 + Math.cos(a) * 0.021, -0.28 - i * 0.03], [0.008, 0.008, 0.016], [0, 0, -a]);
    metal.b(gun, [0, 0.085, -0.25], [0.05, 0.05, 0.02], null, 0.004);
    steel.rod(0x4b504e, [0, 0.09, -0.5], [0, 0.09, -0.585], 0.013, 0.012, 16);
    metal.rod(blk, [0, 0.09, -0.58], [0, 0.09, -0.624], 0.0155, 0.014, 16);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + 0.4;
      metal.b(0x0b0c0c, [Math.cos(a) * 0.0145, 0.09 + Math.sin(a) * 0.0145, -0.604], [0.004, 0.004, 0.026]);
    }
    metal.rod(blk, [-0.02, 0.112, -0.31], [-0.02, 0.155, -0.33], 0.005, 0.005, 8);
    metal.rod(blk, [-0.02, 0.112, -0.43], [-0.02, 0.155, -0.41], 0.005, 0.005, 8);
    poly.rod(0x202421, [-0.02, 0.158, -0.32], [-0.02, 0.158, -0.42], 0.009, 0.009, 12);
    // Bípode plegado bajo la camisa: bloque, dos patas y sus pies.
    metal.b(blk, [0, 0.056, -0.47], [0.04, 0.02, 0.03], null, 0.003);
    for (const sx of [-1, 1]) {
      steel.rod(0x3b3f3c, [sx * 0.016, 0.052, -0.465], [sx * 0.016, 0.052, -0.27], 0.0055, 0.0055, 8);
      rub.b(blk, [sx * 0.016, 0.052, -0.265], [0.016, 0.012, 0.022], null, 0.003);
    }
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.625, 0.0058), action());
    return out;
  }

  if (slot === 8) {
    // TP-8: rifle de cerrojo del tirador. Chasis de aluminio color arena con culata de agujero
    // para el pulgar, carrillera regulable y cantonera; cajón redondo con cerrojo de bola a la
    // derecha, riel para la mira, cargador de 5, guardamanos flotante con ranuras, cañón grueso
    // acanalado, freno de boca con lumbreras y bípode plegado.
    const fde = 0x8a7b5c,
      fdeDark = 0x6c6047;
    // Cajón redondo y riel de la mira.
    steel.rod(gun, [0, 0.094, 0.04], [0, 0.094, -0.21], 0.021, 0.021, 18);
    metal.b(blk, [0, 0.116, -0.085], [0.03, 0.02, 0.27], null, 0.002);
    for (let i = 0; i < 24; i++)
      metal.b(i % 4 === 0 ? 0x454a46 : 0x333735, [0, 0.129, 0.035 - i * 0.01125], [0.035, 0.008, 0.007]);
    // Cerrojo: manija con bola a la derecha y cola del cerrojo atrás.
    // Gira sobre el eje del cajón y corre hacia atrás: el cuerpo pulido del cerrojo queda a la
    // vista detrás del cajón cuando está abierto.
    act.rod(0x7e827d, [0.012, 0.094, -0.012], [0.05, 0.07, -0.004], 0.0045, 0.0045, 8);
    act.e(0x6c706b, [0.053, 0.067, -0.003], [0.009, 0.009, 0.009], null, 10);
    act.rod(0xb4b8b2, [0, 0.094, 0.036], [0, 0.094, -0.08], 0.0165, 0.0165, 16);
    for (let i = 0; i < 3; i++) actMetal.rod(blk, [0, 0.094, 0.006 - i * 0.022], [0, 0.094, -0.002 - i * 0.022], 0.0168, 0.0168, 16);
    act.rod(0x8c908b, [0, 0.094, 0.04], [0, 0.094, 0.058], 0.014, 0.012, 14);
    metal.b(blk, [0.021, 0.092, -0.09], [0.004, 0.02, 0.06]);
    // Chasis: cuerpo bajo el cajón, pozo del cargador y cargador de 5.
    metal.b(fde, [0, 0.06, -0.08], [0.05, 0.04, 0.28], null, 0.005);
    const clipMetal = parts(),
      clipBrass = parts();
    clipMetal.b(blk, [0, 0.02, -0.075], [0.034, 0.06, 0.056], null, 0.004);
    clipMetal.b(fdeDark, [0, -0.012, -0.075], [0.044, 0.01, 0.064], null, 0.003);
    clipBrass.rod(0xb08a3e, [0, 0.053, -0.05], [0, 0.053, -0.085], 0.0062, 0.006, 10);
    clipBrass.rod(0x9a6a3c, [0, 0.053, -0.085], [0, 0.053, -0.1], 0.0045, 0.0012, 10);
    const mag8 = group();
    mag8.name = 'mag8';
    mag8.add(clipMetal.end('metal'), clipBrass.end('steel'));
    out.add(mag8);
    // Boca del cargador, fija al chasis.
    metal.b(fdeDark, [0, 0.036, -0.041], [0.046, 0.018, 0.008], null, 0.002);
    metal.b(fdeDark, [0, 0.036, -0.109], [0.046, 0.018, 0.008], null, 0.002);
    // Guardamonte, gatillo y empuñadura con apoyo para el pulgar.
    metal.b(fde, [0, 0.017, 0.012], [0.014, 0.007, 0.064]);
    steel.b(0x7c807c, [0, 0.032, 0.02], [0.007, 0.022, 0.006], [0.28, 0, 0]);
    poly.b(0x23251f, [0, 0.004, 0.05], [0.038, 0.118, 0.048], [-0.2, 0, 0], 0.006);
    for (let i = 0; i < 6; i++) rub.b(0x171914, [0, 0.043 - i * 0.014, 0.046 + i * 0.003], [0.04, 0.005, 0.04], [-0.2, 0, 0]);
    // Culata: travesaño superior, carrillera regulable, apoyo inferior y cantonera.
    metal.b(fde, [0, 0.088, 0.17], [0.044, 0.03, 0.24], null, 0.006);
    metal.b(fdeDark, [0, 0.115, 0.17], [0.042, 0.022, 0.15], null, 0.006);
    for (const z of [0.12, 0.2]) steel.rod(0x9ea29d, [0, 0.1, z], [0, 0.112, z], 0.004, 0.004, 8);
    metal.b(fde, [0, 0.022, 0.215], [0.042, 0.024, 0.12], [-0.12, 0, 0], 0.006);
    metal.b(fde, [0, 0.06, 0.08], [0.044, 0.07, 0.024], null, 0.005);
    rub.b(blk, [0, 0.055, 0.292], [0.05, 0.13, 0.024], [0.04, 0, 0], 0.007);
    rub.b(0x2e2f2a, [0, -0.005, 0.27], [0.03, 0.03, 0.03], null, 0.004);
    // Guardamanos flotante con ranuras y riel inferior.
    metal.rod(fde, [0, 0.086, -0.2], [0, 0.086, -0.47], 0.03, 0.03, 8);
    for (let i = 0; i < 6; i++)
      for (const sx of [-1, 1]) metal.b(0x2c2a22, [sx * 0.028, 0.086, -0.235 - i * 0.04], [0.006, 0.012, 0.026]);
    metal.b(fdeDark, [0, 0.052, -0.335], [0.026, 0.012, 0.26], null, 0.002);
    // Cañón acanalado y freno de boca con lumbreras.
    steel.rod(0x3a3e3c, [0, 0.09, -0.47], [0, 0.09, -0.578], 0.0125, 0.0115, 16);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      metal.b(0x151716, [Math.cos(a) * 0.012, 0.09 + Math.sin(a) * 0.012, -0.525], [0.003, 0.003, 0.09], [0, 0, a]);
    }
    metal.b(blk, [0, 0.09, -0.601], [0.034, 0.026, 0.046], null, 0.004);
    for (const z of [-0.588, -0.604])
      for (const sx of [-1, 1]) metal.b(0x050606, [sx * 0.0172, 0.09, z], [0.002, 0.014, 0.008]);
    // Bípode plegado bajo el guardamanos.
    metal.b(blk, [0, 0.04, -0.44], [0.036, 0.016, 0.03], null, 0.003);
    for (const sx of [-1, 1]) {
      steel.rod(0x3b3f3c, [sx * 0.014, 0.036, -0.435], [sx * 0.014, 0.036, -0.26], 0.005, 0.005, 8);
      rub.b(blk, [sx * 0.014, 0.036, -0.255], [0.014, 0.012, 0.02], null, 0.003);
    }
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.625, 0.0056), action([0, 0.094, 0]));
    return out;
  }

  if (slot === 1) {
    // FAL-7: fusil de batalla clásico con madera de nogal, acero fosfatado y riel Picatinny continuo.
    // Cajón de mecanismos superior e inferior con biseles, ventana de expulsión y palanca de montar.
    metal.b(gun, [0, 0.085, -0.17], [0.048, 0.052, 0.44], null, 0.005);
    metal.b(park, [0, 0.055, -0.05], [0.045, 0.036, 0.21], null, 0.004);
    // Ventana de expulsión y cierre metálico derecho.
    metal.b(blk, [0.0235, 0.09, -0.09], [0.005, 0.022, 0.082]);
    act.b(0x8c908b, [0.0245, 0.09, -0.108], [0.004, 0.018, 0.04], null, 0.001);
    actMetal.b(blk, [0.0262, 0.09, -0.12], [0.0012, 0.005, 0.012]);
    // Palanca de carga izquierda, selector, pasadores y retén de cargador.
    metal.b(blk, [-0.026, 0.09, -0.165], [0.006, 0.013, 0.14]);
    // La palanca de carga acompaña al cerrojo en cada disparo (como en los fusiles modernos de
    // palanca reciprocante), así se ve trabajar desde la mira.
    actPoly.rod(blk, [-0.029, 0.09, -0.22], [-0.041, 0.09, -0.22], 0.0065, 0.0055, 10);
    actMetal.b(0x5a5e59, [-0.0292, 0.09, -0.22], [0.0016, 0.009, 0.016]);
    for (const s of [-1, 1]) {
      metal.rod(0x6c706a, [s * 0.025, 0.064, -0.015], [s * 0.028, 0.064, -0.015], 0.0045, 0.0045, 8);
      metal.rod(0x6c706a, [s * 0.025, 0.056, -0.11], [s * 0.028, 0.056, -0.11], 0.004, 0.004, 8);
    }
    metal.b(blk, [-0.025, 0.064, -0.012], [0.005, 0.01, 0.032], [0.3, 0, 0]);
    // Guardamonte y cola de disparador.
    metal.b(blk, [0, 0.017, -0.036], [0.014, 0.007, 0.064]);
    metal.b(blk, [0, 0.032, -0.062], [0.014, 0.03, 0.007], [-0.25, 0, 0]);
    steel.b(0x7c807c, [0, 0.032, -0.028], [0.007, 0.022, 0.006], [0.28, 0, 0]);
    // Boca de cargador reforzada.
    metal.b(park, [0, 0.039, -0.1], [0.046, 0.024, 0.072], null, 0.003);
    // Riel Picatinny continuo a la misma altura que AR-4 (base 0.106..0.126, dientes hasta 0.133).
    metal.b(blk, [0, 0.116, -0.184], [0.032, 0.02, 0.456], null, 0.002);
    for (let i = 0; i < 40; i++)
      metal.b(i % 4 === 0 ? 0x454a46 : 0x333735, [0, 0.129, 0.037 - i * 0.01125], [0.037, 0.008, 0.007]);
    // Culata de madera de nogal con cantonera metálica y anilla.
    wood.b(walnut, [0, 0.056, 0.168], [0.047, 0.082, 0.255], [0.11, 0, 0], 0.007);
    wood.b(walnutDark, [0, 0.084, 0.165], [0.044, 0.026, 0.23], [0.11, 0, 0], 0.005);
    metal.b(blk, [0, 0.041, 0.292], [0.052, 0.114, 0.022], [0.08, 0, 0], 0.004);
    metal.ring(gun, [0, 0.0, 0.24], 0.009, 0.002, [0, Math.PI / 2, 0], 10);
    // Empuñadura ergonómica de polímero con estrías (inclinada hacia atrás).
    poly.b(0x212321, [0, 0.004, 0.01], [0.036, 0.118, 0.046], [-0.27, 0, 0], 0.005);
    for (let i = 0; i < 6; i++) poly.b(0x141614, [0, 0.043 - i * 0.014, 0.002 + i * 0.004], [0.038, 0.005, 0.038], [-0.27, 0, 0]);
    // Guardamanos ventilado de madera de nogal y bandas metálicas.
    wood.b(walnut, [0, 0.073, -0.3], [0.062, 0.074, 0.22], null, 0.008);
    metal.b(park, [0, 0.075, -0.19], [0.064, 0.076, 0.022], null, 0.003);
    metal.b(park, [0, 0.078, -0.408], [0.058, 0.072, 0.02], null, 0.003);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) wood.b(0x231710, [s * 0.031, 0.083, -0.23 - i * 0.042], [0.004, 0.016, 0.026]);
    // Tubo de gases, bloque frontal, cañón pesado estriado y apagallamas.
    metal.rod(blk, [0, 0.109, -0.39], [0, 0.109, -0.47], 0.011, 0.011, 12);
    metal.b(park, [0, 0.1, -0.468], [0.026, 0.042, 0.036], null, 0.003);
    steel.rod(0x4b504e, [0, 0.09, -0.39], [0, 0.09, -0.585], 0.0125, 0.0115, 16);
    metal.rod(blk, [0, 0.09, -0.58], [0, 0.09, -0.624], 0.015, 0.014, 16);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      metal.b(0x0b0c0c, [Math.cos(a) * 0.014, 0.09 + Math.sin(a) * 0.014, -0.606], [0.004, 0.004, 0.022]);
    }
    out.add(metal.end('metal'), steel.end('steel'), wood.end('wood'), poly.end('polymer'), bore(-0.625, 0.0055), action());
    return out;
  }

  if (slot === 2) {
    // C-9: subfusil táctico compacto con culata metálica plegable, guardamanos con rieles y freno 3-lug.
    metal.b(gun, [0, 0.088, -0.145], [0.046, 0.048, 0.37], null, 0.006);
    poly.b(od, [0, 0.056, -0.045], [0.048, 0.038, 0.2], null, 0.005);
    // Ventana de expulsión y cierre metálico.
    metal.b(blk, [0.023, 0.091, -0.082], [0.005, 0.021, 0.068]);
    act.b(0x909490, [0.024, 0.091, -0.098], [0.004, 0.017, 0.032], null, 0.001);
    actMetal.b(blk, [0.0257, 0.091, -0.108], [0.0012, 0.005, 0.01]);
    // Palanca de montar delantera izquierda estilo MP5.
    metal.b(blk, [-0.026, 0.103, -0.26], [0.006, 0.012, 0.12]);
    actRub.rod(blk, [-0.028, 0.103, -0.305], [-0.046, 0.108, -0.305], 0.007, 0.006, 10);
    actMetal.b(0x5a5e59, [-0.0292, 0.103, -0.305], [0.0016, 0.009, 0.014]);
    // Riel Picatinny continuo + soporte delantero sobre el cañón (sin partes flotando).
    metal.b(blk, [0, 0.116, -0.184], [0.032, 0.02, 0.456], null, 0.002);
    for (let i = 0; i < 40; i++)
      metal.b(i % 4 === 0 ? 0x454a46 : 0x333735, [0, 0.129, 0.037 - i * 0.01125], [0.037, 0.008, 0.007]);
    metal.b(park, [0, 0.103, -0.396], [0.034, 0.036, 0.034], null, 0.003);
    // Selector ambidiestro y guardamonte + disparador.
    for (const s of [-1, 1]) {
      metal.b(blk, [s * 0.025, 0.064, -0.005], [0.005, 0.01, 0.026], [0.25, 0, 0]);
      metal.rod(0x6e736d, [s * 0.025, 0.052, -0.095], [s * 0.028, 0.052, -0.095], 0.004, 0.004, 8);
    }
    poly.b(blk, [0, 0.018, -0.036], [0.015, 0.007, 0.062]);
    steel.b(0x7c807c, [0, 0.032, -0.028], [0.007, 0.022, 0.006], [0.28, 0, 0]);
    poly.b(od, [0, 0.038, -0.1], [0.046, 0.026, 0.068], null, 0.004);
    // Empuñadura táctica con paneles laterales estriados (inclinada hacia atrás).
    poly.b(0x202421, [0, 0.005, 0.008], [0.036, 0.116, 0.046], [-0.28, 0, 0], 0.005);
    for (let i = 0; i < 6; i++) rub.b(0x161816, [0, 0.044 - i * 0.013, 0.003 + i * 0.003], [0.038, 0.005, 0.036], [-0.28, 0, 0]);
    // Guardamanos ventilado de polímero con riel lateral y tope delantero.
    poly.b(0x252a26, [0, 0.072, -0.289], [0.065, 0.074, 0.192], null, 0.007);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) poly.b(0x151816, [s * 0.032, 0.078, -0.22 - i * 0.032], [0.004, 0.018, 0.02]);
      metal.b(park, [s * 0.031, 0.088, -0.35], [0.005, 0.018, 0.062]);
    }
    poly.b(blk, [0, 0.022, -0.33], [0.026, 0.036, 0.034], [-0.3, 0, 0], 0.004);
    // Culata retráctil de doble varilla de acero y cantonera de goma.
    metal.b(park, [0, 0.074, 0.048], [0.05, 0.062, 0.026], null, 0.004);
    for (const s of [-1, 1]) steel.rod(0x636866, [s * 0.022, 0.078, 0.052], [s * 0.022, 0.074, 0.27], 0.0065, 0.0065, 10);
    rub.b(blk, [0, 0.055, 0.278], [0.052, 0.104, 0.024], [0.06, 0, 0], 0.006);
    metal.b(gun, [0, 0.082, 0.258], [0.046, 0.028, 0.022], null, 0.003);
    // Cañón compacto y freno de boca de 3 tetones.
    metal.rod(blk, [0, 0.09, -0.39], [0, 0.09, -0.623], 0.0135, 0.0135, 16);
    metal.rod(park, [0, 0.09, -0.585], [0, 0.09, -0.612], 0.0175, 0.0165, 14);
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.624, 0.0052), action());
    return out;
  }

  // Pistolas: P-9 (slot 3, polímero y corredera negra) y P-45 (slot 4, acero inoxidable y nogal).
  const is45 = slot === 4;
  const length = is45 ? 0.228 : 0.194;
  const slideZ = -length / 2 + 0.044;
  // Corredera biselada + ranuras de montaje traseras y delanteras.
  // Todo lo que va arriba del armazón es la corredera: retrocede en cada disparo y queda
  // trabada atrás con el cargador vacío, dejando ver el cañón.
  const slideParts = is45 ? act : actMetal;
  const slideCol = is45 ? 0xa3a59e : park;
  slideParts.b(slideCol, [0, 0.084, slideZ], [0.044, 0.052, length], null, 0.006);
  slideParts.b(is45 ? 0x8f918a : gun, [0, 0.104, slideZ], [0.036, 0.016, length - 0.004], null, 0.004);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++)
      actMetal.b(blk, [s * 0.0225, 0.085, 0.032 - j * 0.0075], [0.0025, 0.034, 0.0032]);
    if (is45)
      for (let j = 0; j < 4; j++)
        actMetal.b(blk, [s * 0.0225, 0.084, -0.145 - j * 0.007], [0.0025, 0.03, 0.003]);
  }
  // Ventana de expulsión y recámara cromada (la recámara es del cañón: no se mueve).
  actMetal.b(blk, [0.014, 0.095, -0.052], [0.018, 0.024, 0.054]);
  steel.b(0xb9bdb7, [0.011, 0.096, -0.052], [0.016, 0.02, 0.046], null, 0.002);
  // Extractor y martillo (visible en P-45, inclinado hacia atrás).
  actMetal.b(blk, [0.0225, 0.09, -0.008], [0.003, 0.008, 0.026]);
  if (is45) steel.b(0x7c7e78, [0, 0.084, 0.052], [0.009, 0.028, 0.018], [0.45, 0, 0], 0.002);
  // Armazón inferior con riel accesorio delantero, guardamonte, controles y cola de castor.
  const frameParts = is45 ? metal : poly;
  const frameCol = is45 ? park : od;
  frameParts.b(frameCol, [0, 0.05, -0.045], [0.041, 0.024, length - 0.022], null, 0.003);
  for (let i = 0; i < 3; i++) metal.b(blk, [0, 0.038, -0.11 - i * 0.018], [0.039, 0.005, 0.008]);
  // Guardamonte redondeado y gatillo.
  frameParts.b(blk, [0, 0.018, -0.042], [0.014, 0.007, 0.068]);
  frameParts.b(blk, [0, 0.032, -0.072], [0.014, 0.028, 0.008], [-0.18, 0, 0]);
  steel.b(0x888c88, [0, 0.036, -0.036], [0.009, 0.026, 0.007], [0.22, 0, 0]);
  // Retén de corredera, desarme y botón de cargador.
  metal.b(blk, [-0.0215, 0.058, -0.012], [0.004, 0.008, 0.028]);
  metal.b(blk, [-0.0215, 0.054, -0.075], [0.004, 0.009, 0.016]);
  metal.rod(blk, [-0.02, 0.03, 0.002], [-0.025, 0.03, 0.002], 0.005, 0.005, 8);
  // Empuñadura ergonómica (inclinada hacia atrás) + base de cargador + cachas de nogal en P-45.
  frameParts.b(frameCol, [0, 0.004, 0.01], [0.039, 0.12, 0.05], [-0.28, 0, 0], 0.005);
  // Cargador: cuerpo dentro de la empuñadura, base a la vista y un cartucho arriba.
  const clip = parts(),
    brass = parts();
  clip.b(blk, [0, -0.056, 0.027], [0.042, 0.014, 0.054], [-0.28, 0, 0], 0.003);
  clip.b(is45 ? 0x84877f : 0x3a3e3b, [0, -0.004, 0.0125], [0.024, 0.1, 0.034], [-0.28, 0, 0], 0.002);
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) brass.rod(0xb08a3e, [s * 0.0118, 0.02 - i * 0.018, 0.006 + i * 0.005], [s * 0.0126, 0.02 - i * 0.018, 0.006 + i * 0.005], 0.0026, 0.0026, 6);
  brass.rod(0xb08a3e, [0, 0.048, 0.008], [0, 0.05, -0.012], 0.0055, 0.0045, 8);
  const pmag = group();
  pmag.name = 'pmag';
  pmag.add(clip.end('metal'), brass.end('steel'));
  out.add(pmag);
  if (is45) {
    for (const s of [-1, 1]) {
      wood.b(walnut, [s * 0.0205, 0.005, 0.01], [0.005, 0.095, 0.038], [-0.28, 0, 0], 0.002);
      for (const y of [-0.026, 0.036]) steel.rod(0x888475, [s * 0.0225, y, 0.01 - y * 0.28], [s * 0.024, y, 0.01 - y * 0.28], 0.0035, 0.0035, 8);
    }
  } else {
    for (let i = 0; i < 6; i++) rub.b(0x191c1a, [0, 0.046 - i * 0.013, 0.004 + i * 0.0035], [0.041, 0.0045, 0.042], [-0.28, 0, 0]);
  }
  // Cañón coaxial (compatible con silenciador en z = +0.414) y miras de 3 puntos.
  steel.rod(blk, [0, 0.09, 0.01], [0, 0.09, -0.21], 0.0145, 0.0145, 16);
  for (const sign of [-1, 1]) {
    actMetal.b(blk, [sign * 0.012, 0.117, 0.027], [0.011, 0.013, 0.016], null, 0.001);
    act.b(0xeae9d4, [sign * 0.011, 0.12, 0.036], [0.0032, 0.0032, 0.002]);
  }
  actMetal.b(blk, [0, 0.116, 0.056 - length], [0.006, 0.013, 0.01]);
  act.b(0xc6ff7a, [0, 0.12, 0.062 - length], [0.0032, 0.0042, 0.002]);
  out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.211, 0.0052), action());
  if (is45) out.add(wood.end('wood'));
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
    tip = kit & KIT.SUPP ? -0.797 : kit & KIT.COMP ? -0.672 : -0.624;
  for (const obj of gun.children) {
    if (obj.name.startsWith('kit-')) {
      obj.position.z = short(slot) ? (obj.name === 'kit-supp' ? 0.414 : obj.name === 'kit-comp' ? (slot === REVOLVER ? 0.392 : 0.414) : obj.name === 'kit-laser' ? 0.22 : 0) : 0;
      if (slot === 6) obj.visible = false;
    } else if (obj.name === 'flash') {
      // El lanzacohetes tira desde la boca del tubo, más alta que el cañón del fusil.
      obj.position.z = slot === 6 ? -0.62 : tip + (short(slot) ? 0.414 : 0);
      obj.position.y = slot === 6 ? 0.12 : 0.09;
    }
    else if (obj.name === 'sight') obj.visible = (slot < 3 || slot === 7 || (slot >= 10 && !isShort(slot))) && !(kit & 28);
    else if (obj.name === 'mag') obj.visible = slot < 3;
    else if (obj.name === 'reloadRocket') obj.visible = false;
    else obj.visible = slot === 0 && !obj.name.startsWith('variant');
  }
  if (slot) {
    const name = 'variant' + slot;
    let item = gun.getObjectByName(name);
    if (!item) {
      item = (cache[slot + (slot >= 10 && !detail ? '-' : '')] ??= slot >= 10 ? imported(slot, detail) : model(slot)).clone();
      item.name = name;
      gun.add(item);
    }
    item.visible = true;
  }
  extended(gun, slot, !!(kit & KIT.EXT), detail);
}
