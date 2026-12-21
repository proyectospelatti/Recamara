import * as T from 'three';
import { parts, group } from './parts.js';
const cache = [];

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
    rub = parts();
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
    // LC-90: lanzacohetes antitanque de un tubo de fibra verde oliva. Tubo con anillos de refuerzo,
    // paragolpes de goma adelante, tobera trasera abocinada para el chorro, empuñadura con
    // gatillo y seguro, empuñadura delantera, apoyo de hombro y mira plegable a la izquierda
    // con anillo y retícula. La punta del cohete se ve en la boca mientras está cargado.
    const fiber = 0x4c5338,
      fiberDark = 0x3a402b,
      band = 0xc9a33a,
      Y = 0.12,
      R = 0.045;
    // Tubo principal en tres tramos (el del medio, un poco más claro y gastado).
    poly.rod(fiber, [0, Y, 0.42], [0, Y, 0.12], R, R, 24);
    poly.rod(0x535b3e, [0, Y, 0.12], [0, Y, -0.3], R, R, 24);
    poly.rod(fiber, [0, Y, -0.3], [0, Y, -0.56], R, R, 24);
    // Anillos de refuerzo y franja amarilla de carga explosiva.
    for (const z of [0.36, 0.12, -0.3]) metal.rod(fiberDark, [0, Y, z + 0.012], [0, Y, z - 0.012], R + 0.004, R + 0.004, 24);
    poly.rod(band, [0, Y, -0.47], [0, Y, -0.49], R + 0.0012, R + 0.0012, 24);
    // Paragolpes de goma adelante y boca oscura.
    rub.rod(0x1b1d1a, [0, Y, -0.552], [0, Y, -0.61], R + 0.009, R + 0.007, 24);
    out.add(bore(-0.612, R - 0.004));
    out.children[out.children.length - 1].position.y = Y;
    // Tobera trasera abocinada, con su interior quemado.
    metal.rod(0x2b2e28, [0, Y, 0.42], [0, Y, 0.505], R + 0.002, R + 0.016, 24);
    const back = new T.Mesh(new T.CircleGeometry(R + 0.012, 20), new T.MeshBasicMaterial({ color: 0x0a0a09 }));
    back.position.set(0, Y, 0.5);
    out.add(back);
    // Correa: dos argollas y la cinta por debajo.
    for (const z of [0.3, -0.42]) metal.ring(0x2a2d27, [0, Y - R - 0.006, z], 0.012, 0.003, [0, Math.PI / 2, 0], 12);
    rub.b(0x262a20, [0.0, Y - R - 0.03, -0.06], [0.03, 0.004, 0.66], [0.04, 0, 0]);
    // Apoyo de hombro acolchado bajo el tubo, detrás de la empuñadura.
    rub.b(0x23261f, [0, Y - R - 0.012, 0.19], [0.05, 0.026, 0.16], null, 0.006);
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
    // Mira plegable a la izquierda: soporte, marco, anillo con retícula y alza trasera.
    metal.b(0x20221e, [-R - 0.006, Y + 0.012, -0.02], [0.014, 0.03, 0.06], null, 0.003);
    metal.b(0x20221e, [-0.068, 0.178, -0.04], [0.006, 0.07, 0.008], null, 0.001);
    metal.ring(0x161816, [-0.068, 0.19, -0.04], 0.017, 0.0024, [0, 0, 0], 20);
    steel.b(0x9adf72, [-0.068, 0.19, -0.04], [0.0012, 0.026, 0.0008]);
    steel.b(0x9adf72, [-0.068, 0.19, -0.04], [0.026, 0.0012, 0.0008]);
    for (let i = 0; i < 3; i++) steel.b(0x9adf72, [-0.068, 0.181 - i * 0.006, -0.04], [0.008 - i * 0.002, 0.0008, 0.0008]);
    metal.b(0x20221e, [-0.068, 0.17, 0.1], [0.006, 0.05, 0.006], null, 0.001);
    metal.ring(0x161816, [-0.068, 0.19, 0.1], 0.004, 0.0016, [0, 0, 0], 12);
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'));
    // Punta del cohete asomando en la boca: se ve solo con el tubo cargado.
    const warhead = group();
    warhead.name = 'warhead';
    const nose = new T.Mesh(new T.ConeGeometry(R - 0.008, 0.07, 20).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x55594f, metalness: 0.55, roughness: 0.45 }));
    nose.position.set(0, Y, -0.585);
    const tip = new T.Mesh(new T.SphereGeometry(0.008, 10, 8), new T.MeshStandardMaterial({ color: 0xa08a52, metalness: 0.8, roughness: 0.3 }));
    tip.position.set(0, Y, -0.62);
    warhead.add(nose, tip);
    out.add(warhead);
    return out;
  }

  if (slot === 1) {
    // FAL-7: fusil de batalla clásico con madera de nogal, acero fosfatado y riel Picatinny continuo.
    // Cajón de mecanismos superior e inferior con biseles, ventana de expulsión y palanca de montar.
    metal.b(gun, [0, 0.085, -0.17], [0.048, 0.052, 0.44], null, 0.005);
    metal.b(park, [0, 0.055, -0.05], [0.045, 0.036, 0.21], null, 0.004);
    // Ventana de expulsión y cierre metálico derecho.
    metal.b(blk, [0.0235, 0.09, -0.09], [0.005, 0.022, 0.082]);
    steel.b(0x8c908b, [0.0225, 0.09, -0.09], [0.004, 0.018, 0.068]);
    // Palanca de carga izquierda, selector, pasadores y retén de cargador.
    metal.b(blk, [-0.026, 0.09, -0.165], [0.006, 0.013, 0.14]);
    poly.rod(blk, [-0.029, 0.09, -0.22], [-0.041, 0.09, -0.22], 0.0065, 0.0055, 10);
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
    out.add(metal.end('metal'), steel.end('steel'), wood.end('wood'), poly.end('polymer'), bore(-0.625, 0.0055));
    return out;
  }

  if (slot === 2) {
    // C-9: subfusil táctico compacto con culata metálica plegable, guardamanos con rieles y freno 3-lug.
    metal.b(gun, [0, 0.088, -0.145], [0.046, 0.048, 0.37], null, 0.006);
    poly.b(od, [0, 0.056, -0.045], [0.048, 0.038, 0.2], null, 0.005);
    // Ventana de expulsión y cierre metálico.
    metal.b(blk, [0.023, 0.091, -0.082], [0.005, 0.021, 0.068]);
    steel.b(0x909490, [0.022, 0.091, -0.082], [0.004, 0.017, 0.054]);
    // Palanca de montar delantera izquierda estilo MP5.
    metal.b(blk, [-0.026, 0.103, -0.26], [0.006, 0.012, 0.12]);
    rub.rod(blk, [-0.028, 0.103, -0.305], [-0.046, 0.108, -0.305], 0.007, 0.006, 10);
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
    out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.624, 0.0052));
    return out;
  }

  // Pistolas: P-9 (slot 3, polímero y corredera negra) y P-45 (slot 4, acero inoxidable y nogal).
  const is45 = slot === 4;
  const length = is45 ? 0.228 : 0.194;
  const slideZ = -length / 2 + 0.044;
  // Corredera biselada + ranuras de montaje traseras y delanteras.
  const slideParts = is45 ? steel : metal;
  const slideCol = is45 ? 0xa3a59e : park;
  slideParts.b(slideCol, [0, 0.084, slideZ], [0.044, 0.052, length], null, 0.006);
  slideParts.b(is45 ? 0x8f918a : gun, [0, 0.104, slideZ], [0.036, 0.016, length - 0.004], null, 0.004);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++)
      metal.b(blk, [s * 0.0225, 0.085, 0.032 - j * 0.0075], [0.0025, 0.034, 0.0032]);
    if (is45)
      for (let j = 0; j < 4; j++)
        metal.b(blk, [s * 0.0225, 0.084, -0.145 - j * 0.007], [0.0025, 0.03, 0.003]);
  }
  // Ventana de expulsión y recámara cromada.
  metal.b(blk, [0.014, 0.095, -0.052], [0.018, 0.024, 0.054]);
  steel.b(0xb9bdb7, [0.011, 0.096, -0.052], [0.016, 0.02, 0.046], null, 0.002);
  // Extractor y martillo (visible en P-45, inclinado hacia atrás).
  metal.b(blk, [0.0225, 0.09, -0.008], [0.003, 0.008, 0.026]);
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
  metal.b(blk, [0, -0.056, 0.027], [0.042, 0.014, 0.054], [-0.28, 0, 0], 0.003);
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
    metal.b(blk, [sign * 0.012, 0.117, 0.027], [0.011, 0.013, 0.016], null, 0.001);
    steel.b(0xeae9d4, [sign * 0.011, 0.12, 0.036], [0.0032, 0.0032, 0.002]);
  }
  metal.b(blk, [0, 0.116, 0.056 - length], [0.006, 0.013, 0.01]);
  steel.b(0xc6ff7a, [0, 0.12, 0.062 - length], [0.0032, 0.0042, 0.002]);
  out.add(metal.end('metal'), steel.end('steel'), poly.end('polymer'), rub.end('rubber'), bore(-0.211, 0.0052));
  if (is45) out.add(wood.end('wood'));
  return out;
}

export function equip(gun, slot = 0) {
  if (gun.userData.slot === slot && gun.userData.mounted === gun.userData.kit) return;
  gun.userData.slot = slot;
  gun.userData.mounted = gun.userData.kit;
  for (const obj of gun.children) {
    if (obj.name.startsWith('kit-')) {
      obj.position.z = slot >= 3 ? (obj.name === 'kit-supp' ? 0.414 : obj.name === 'kit-laser' ? 0.22 : 0) : 0;
      if (slot === 6) obj.visible = false;
    } else if (obj.name === 'flash') {
      // El lanzacohetes tira desde la boca del tubo, más alta que el cañón del fusil.
      obj.position.z = slot === 6 ? -0.62 : (gun.userData.kit & 1 ? -0.797 : -0.624) + (slot >= 3 ? 0.414 : 0);
      obj.position.y = slot === 6 ? 0.12 : 0.09;
    }
    else if (obj.name === 'sight') obj.visible = slot < 3 && !(gun.userData.kit & 28);
    else if (obj.name === 'mag') obj.visible = slot < 3;
    else obj.visible = slot === 0 && !obj.name.startsWith('variant');
  }
  if (slot) {
    const name = 'variant' + slot;
    let item = gun.getObjectByName(name);
    if (!item) {
      item = (cache[slot] ??= model(slot)).clone();
      item.name = name;
      gun.add(item);
    }
    item.visible = true;
  }
}
