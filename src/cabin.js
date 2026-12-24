import * as T from 'three';
import { parts, group, rad, V } from './parts.js';
import { sleeve } from './sleeve.js';
import { glove, cuffAt } from './gloves.js';
import { LETTERS, points, bases, bounds, mapId, MAPS } from './map.js';
import { plate as sheet, SHEET } from './carto.js';
// Interiores que se ven en primera persona. Van en un grupo aparte que solo se cuelga del vehículo
// en el que va el jugador: los demás no lo dibujan. Los instrumentos funcionan de verdad.
const black = 0x161817,
  soft = 0x1f2220,
  dark = 0x2b2e2b,
  grey = 0x4a4d48,
  steel = 0x83877f,
  radioGreen = 0x3d4334,
  red = 0xa3281c;

function canvas(w, h, draw, live = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (live) t.generateMipmaps = false, (t.minFilter = T.LinearFilter);
  t.userData = { x, w, h };
  return t;
}
// Cara impresa: se lee al sol y brilla apenas, como un instrumento con luz propia.
const face = (map, glow = 0.35, alpha = false) =>
  new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.42, metalness: 0, transparent: alpha, depthWrite: !alpha });
function card(map, w, h, pos, rot, glow, alpha) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), face(map, glow, alpha));
  m.position.set(...pos);
  m.rotation.set(...rot, 'YXZ');
  return m;
}
const plate = (text, w = 256, h = 64, ink = '#d9d5bd', back = null, size = 30) =>
  canvas(w, h, (x) => {
    if (back) (x.fillStyle = back), x.fillRect(0, 0, w, h);
    x.fillStyle = ink;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const rows = text.split('\n');
    x.font = `bold ${size}px "Arial Narrow",Arial,sans-serif`;
    rows.forEach((r, i) => x.fillText(r, w / 2, h / 2 + (i - (rows.length - 1) / 2) * size * 1.15));
  });

// Reloj de aguja: escala impresa, aro, aguja y vidrio. Devuelve un grupo con la cara hacia +Z.
const FROM = 2.36,
  SWEEP = 4.72;
function dial(r, { top, step, label, unit = '', hot = 1, marks = null }) {
  const g = group(),
    tex = canvas(256, 256, (x) => {
      x.fillStyle = '#0d0f0f';
      x.beginPath();
      x.arc(128, 128, 128, 0, 7);
      x.fill();
      x.translate(128, 128);
      const n = Math.round(top / step);
      for (let i = 0; i <= n * 5; i++) {
        const u = i / (n * 5),
          a = -FROM + SWEEP * u,
          big = i % 5 === 0;
        x.save();
        x.rotate(a);
        x.fillStyle = u >= hot ? '#d8402c' : '#e9e4cf';
        x.fillRect(big ? -3 : -1.4, -116, big ? 6 : 2.8, big ? 22 : 12);
        x.restore();
      }
      x.fillStyle = '#e9e4cf';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = 'bold 27px "Arial Narrow",Arial,sans-serif';
      for (let i = 0; i <= n; i++) {
        const a = -FROM + (SWEEP * i) / n,
          s = marks ? marks[i] : String(i * step);
        if (s) x.fillText(s, Math.sin(a) * 76, -Math.cos(a) * 76);
      }
      x.font = 'bold 22px "Arial Narrow",Arial,sans-serif';
      x.fillStyle = '#a9a692';
      x.fillText(label, 0, 42);
      if (unit) (x.font = '18px Arial'), x.fillText(unit, 0, 66);
    });
  const plateM = new T.Mesh(new T.CircleGeometry(r, 36), face(tex, 0.4));
  g.add(plateM);
  const { ring, end } = parts(1);
  ring(0x5b5e58, [0, 0, 0.004], r * 1.04, r * 0.09, [0, 0, 0], 32);
  ring(black, [0, 0, 0.001], r * 1.13, r * 0.08, [0, 0, 0], 32);
  g.add(end('metal'));
  const needle = group(),
    ink = new T.MeshStandardMaterial({ color: 0xff6a2a, emissive: 0xff4a10, emissiveIntensity: 0.7, roughness: 0.5 }),
    hand = new T.Mesh(new T.BoxGeometry(r * 0.055, r * 0.95, 0.0015).translate(0, r * 0.32, 0), ink),
    cap = new T.Mesh(new T.CylinderGeometry(r * 0.12, r * 0.14, 0.004, 14).rotateX(rad), new T.MeshStandardMaterial({ color: 0x111312, roughness: 0.6 }));
  needle.add(hand, cap);
  needle.position.z = 0.0045;
  g.add(needle);
  const glass = new T.Mesh(new T.CircleGeometry(r, 28), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0.2, depthWrite: false }));
  glass.position.z = 0.008;
  g.add(glass);
  let shown = 0;
  g.userData.set = (v, dt = 1) => {
    shown += (Math.max(0, Math.min(1.03, v / top)) - shown) * (1 - Math.exp(-dt * 9));
    needle.rotation.z = FROM - SWEEP * shown;
  };
  g.userData.set(0);
  return g;
}
function lamp(color, pos, r = 0.006) {
  const m = new T.Mesh(new T.CylinderGeometry(r, r, 0.004, 12).rotateX(rad), new T.MeshStandardMaterial({ color: new T.Color(color).multiplyScalar(0.18), emissive: color, emissiveIntensity: 0, roughness: 0.3 }));
  m.position.set(...pos);
  m.userData.lit = (on) => (m.material.emissiveIntensity = on ? 1.7 : 0);
  return m;
}
// Vidrio sucio: polvo en las esquinas y el arco que limpia la escobilla.
const grime = (seed) =>
  canvas(256, 160, (x, w, h) => {
    let s = seed;
    const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    x.fillStyle = 'rgba(176,160,126,.17)';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      const px = r() * w,
        py = r() * h,
        e = Math.max(Math.abs(px / w - 0.5), Math.abs(py / h - 0.5)) * 2;
      if (r() > e * e) continue;
      x.fillStyle = `rgba(${166 + r() * 30},${148 + r() * 26},${112 + r() * 24},${0.05 + r() * 0.13})`;
      x.beginPath();
      x.arc(px, py, 0.5 + r() * r() * 2.6, 0, 7);
      x.fill();
    }
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = 'rgba(0,0,0,.93)';
    x.beginPath();
    x.moveTo(w * 0.5, h * 1.02);
    x.arc(w * 0.5, h * 1.02, h * 0.92, Math.PI * 1.06, Math.PI * 1.94);
    x.fill();
  });

// Tableta de mapa: el terreno real centrado en el vehículo, con zonas, bases y compañeros. El
// norte queda arriba y la flecha marca el rumbo; las zonas que no entran se indican en el borde.
const MPP = 0.95; // metros por punto de pantalla
// Tableta apagada, o arrancando: marca y barra de carga.
function bootMap({ x, w, h }, k) {
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#060807';
  x.fillRect(0, 0, w, h);
  if (k < 0.3) return;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#9ec96a';
  x.font = 'bold 34px monospace';
  x.fillText('NAV-TÁC', w / 2, h / 2 - 18);
  x.strokeStyle = '#9ec96a';
  x.lineWidth = 2;
  x.strokeRect(w / 2 - 82, h / 2 + 18, 164, 12);
  x.fillRect(w / 2 - 79, h / 2 + 21, 158 * Math.min(1, (k - 0.3) / 0.6), 6);
}
function drawMap({ x, w, h }, s) {
  const top = 26,
    cx = w / 2,
    cz = top + (h - top) / 2,
    px = s?.x ?? bases[0].x,
    pz = s?.z ?? bases[0].z,
    sx = (v) => cx + (v - px) / MPP,
    sz = (v) => cz + (v - pz) / MPP;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = mapId === 'quebrada' ? '#4a3a26' : '#22301f';
  x.fillRect(0, 0, w, h);
  x.drawImage(sheet, sx(-SHEET.x), sz(-SHEET.z), (2 * SHEET.x) / MPP, (2 * SHEET.z) / MPP);
  const hold = (v, a, b) => Math.max(a, Math.min(b, v));
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const mark = (p, text, color) => {
    const u = hold(sx(p.x), 20, w - 20),
      v = hold(sz(p.z), top + 20, h - 20);
    x.save();
    x.translate(u, v);
    x.fillStyle = 'rgba(8,12,10,.86)';
    x.strokeStyle = color;
    x.lineWidth = 3;
    x.beginPath();
    x.arc(0, 0, 15, 0, 7);
    x.fill();
    x.stroke();
    x.fillStyle = color;
    x.font = 'bold 20px Arial';
    x.fillText(text, 0, 1);
    x.restore();
  };
  bases.forEach((b, i) => mark(b, '■', i ? '#ff9a4a' : '#6fd3f0'));
  points.forEach((p, i) => mark(p, LETTERS[i], '#fff3c4'));
  if (s) {
    x.save();
    x.translate(cx, cz);
    x.rotate(-s.yaw);
    x.fillStyle = '#8dff6a';
    x.strokeStyle = '#0b120a';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -17);
    x.lineTo(12, 13);
    x.lineTo(0, 6);
    x.lineTo(-12, 13);
    x.closePath();
    x.stroke();
    x.fill();
    x.restore();
  }
  x.fillStyle = '#0b0e0c';
  x.fillRect(0, 0, w, 26);
  x.fillStyle = '#9fd68a';
  x.font = 'bold 18px monospace';
  x.textAlign = 'left';
  x.fillText('GPS  ' + (MAPS?.[mapId]?.title || 'COTA 17').toUpperCase(), 9, 14);
  if (s) {
    x.textAlign = 'right';
    x.fillText(Math.round(((((-s.yaw * 180) / Math.PI) % 360) + 360) % 360) + '°', w - 9, 14);
  }
}

// Tablero, puertas, piso y palancas del 4×4 y la camioneta. Todo se ubica respecto del volante.
function cab(kind) {
  const g = group(),
    tk = kind === 'truck',
    hx = tk ? -0.41 : -0.46,
    hz = tk ? -0.556 : -0.296,
    W = tk ? 0.825 : 0.835,
    zf = hz - 0.085, // frente del tablero
    zb = tk ? -0.9 : -0.69,
    fy = tk ? 0.735 : 0.86, // piso
    zm = (zf + zb) / 2,
    zd = zf - zb;
  const live = { dials: [], lamps: {} };
  g.userData.live = live;
  const P = parts(2), // plásticos
    M = parts(1), // metal
    F = parts(2); // telas
  // Tablero: caja mate, acolchado superior con costura y borde inferior
  P.b(soft, [0, 1.115, zm], [W * 2, 0.225, zd], null, 0.02);
  P.b(black, [0, 1.247, zm + 0.012], [W * 2, 0.058, zd + 0.045], null, 0.026);
  P.b(0x55564a, [0, 1.2235, zf + 0.0325], [W * 1.96, 0.0025, 0.003]);
  P.b(black, [0, 1.0, zf + 0.006], [W * 2, 0.03, 0.03], null, 0.012);
  // Piso, mamparo y alfombras de goma acanaladas
  P.b(dark, [0, fy - 0.02, (zb + 0.25 + hz) / 2], [W * 2, 0.03, hz + 0.25 - zb + 0.35]);
  P.b(dark, [0, (fy + 1.02) / 2, zb + 0.015], [W * 2, 1.04 - fy, 0.03]);
  for (const s of [-1, 1]) {
    const x = s * Math.abs(hx);
    P.b(0x111312, [x, fy + 0.004, hz + 0.0], [0.52, 0.014, 0.56], null, 0.006);
    for (let i = 0; i < 11; i++) P.b(0x1c1f1d, [x - 0.22 + i * 0.044, fy + 0.013, hz], [0.016, 0.008, 0.5]);
    P.b(0x111312, [x, fy + 0.09, zb + 0.06], [0.52, 0.2, 0.014], [-0.6, 0, 0]);
  }
  // Pedales con goma antideslizante
  for (const [dx, w, h] of [[-0.13, 0.07, 0.07], [0, 0.07, 0.07], [0.125, 0.05, 0.13]]) {
    M.rod(grey, [hx + dx, fy + 0.27, hz - 0.3], [hx + dx, fy + 0.13, hz - 0.2], 0.009, 0.009, 8);
    M.b(steel, [hx + dx, fy + 0.12, hz - 0.195], [w, h, 0.01], [-0.6, 0, 0], 0.003);
    for (let i = -1; i <= 1; i++) P.b(black, [hx + dx, fy + 0.121 + i * h * 0.28, hz - 0.187 - i * h * 0.19], [w * 0.92, 0.01, 0.01], [-0.6, 0, 0], 0.003);
  }
  // Columna con palancas de luces y limpiaparabrisas
  P.rod(black, [hx, 1.12, zf - 0.02], [hx, 1.252, hz - 0.03], 0.046, 0.04, 16);
  for (const s of [-1, 1]) {
    P.rod(black, [hx + s * 0.035, 1.262, hz - 0.055], [hx + s * 0.155, 1.3, hz - 0.075], 0.0065, 0.0055, 8);
    P.b(black, [hx + s * 0.165, 1.303, hz - 0.077], [0.045, 0.017, 0.013], [0, 0, s * 0.3], 0.005);
  }
  M.rod(steel, [hx + 0.058, 1.19, hz - 0.07], [hx + 0.075, 1.195, hz - 0.05], 0.011, 0.011, 12); // llave
  M.b(steel, [hx + 0.083, 1.198, hz - 0.042], [0.004, 0.024, 0.016], null, 0.002);
  // Tablero de instrumentos inclinado hacia el conductor
  const tip = -0.5,
    n = V(0, Math.sin(-tip), Math.cos(tip)),
    up = V(0, Math.cos(tip), Math.sin(tip)),
    at = (dx, dy, dz = 0) => {
      const c = V(hx + dx, 1.318, hz - 0.185);
      return c.addScaledVector(up, dy).addScaledVector(n, 0.056 + dz);
    };
  P.b(black, [hx, 1.318, hz - 0.185], [0.42, 0.15, 0.11], [tip, 0, 0], 0.024);
  P.b(soft, at(0, 0.0, -0.001).toArray(), [0.385, 0.122, 0.006], [tip, 0, 0], 0.003);
  P.b(black, at(0, 0.076, 0.012).toArray(), [0.42, 0.016, 0.06], [tip, 0, 0], 0.007); // visera
  const put = (o, dx, dy, dz = 0.003) => {
    o.position.copy(at(dx, dy, dz));
    o.rotation.x = tip;
    g.add(o);
    return o;
  };
  live.speed = put(dial(0.048, { top: tk ? 120 : 110, step: tk ? 20 : 10, label: 'km/h', hot: 0.9, marks: tk ? null : ['0', '', '20', '', '40', '', '60', '', '80', '', '100', ''] }), -0.062, 0.004);
  live.rpm = put(dial(0.048, { top: 5, step: 1, label: 'RPM', unit: 'x1000', hot: 0.84 }), 0.062, 0.004);
  live.oil = put(dial(0.0235, { top: 1, step: 0.5, label: 'ACEITE', hot: 2, marks: ['0', '', '10'] }), -0.151, 0.026);
  live.volt = put(dial(0.0235, { top: 1, step: 0.5, label: 'VOLT', hot: 2, marks: ['8', '', '16'] }), 0.151, 0.026);
  live.fuel = put(dial(0.0235, { top: 1, step: 0.25, label: tk ? 'GASOIL' : 'NAFTA', hot: 2, marks: ['V', '', '½', '', 'LL'] }), -0.151, -0.031);
  live.temp = put(dial(0.0235, { top: 1, step: 0.5, label: 'TEMP', hot: 0.8, marks: ['F', '', 'C'] }), 0.151, -0.031);
  for (const [k, c, dx] of [['hand', 0xff2a1a, -0.024], ['engine', 0xffa51a, -0.008], ['oilLow', 0xff2a1a, 0.008], ['beam', 0x2a7dff, 0.024]]) {
    live.lamps[k] = lamp(c, [0, 0, 0], 0.0052);
    put(live.lamps[k], dx, -0.053);
  }
  // Consola central: radio militar con visor, perillas, teclado y micrófono con cable en espiral
  const rx = 0.0,
    ry = 1.115,
    rz = zf + 0.04;
  M.b(radioGreen, [rx, ry, rz], [0.3, 0.165, 0.1], null, 0.008);
  M.b(0x2c3127, [rx, ry, rz + 0.051], [0.285, 0.15, 0.006], null, 0.003);
  for (const s of [-1, 1]) {
    M.rod(steel, [rx + s * 0.158, ry - 0.06, rz + 0.045], [rx + s * 0.158, ry + 0.06, rz + 0.045], 0.006, 0.006, 8);
    for (const y of [-0.06, 0.06]) M.rod(steel, [rx + s * 0.146, ry + y, rz + 0.045], [rx + s * 0.158, ry + y, rz + 0.045], 0.006, 0.006, 8);
    for (const y of [-0.064, 0.064]) M.rod(steel, [rx + s * 0.132, ry + y, rz + 0.052], [rx + s * 0.132, ry + y, rz + 0.057], 0.005, 0.005, 6);
  }
  for (const [x, y, r] of [[-0.105, 0.036, 0.016], [-0.105, -0.028, 0.021], [0.108, 0.036, 0.014]]) {
    M.rod(black, [rx + x, ry + y, rz + 0.053], [rx + x, ry + y, rz + 0.075], r, r * 0.88, 16);
    M.b(0xe5e0ca, [rx + x, ry + y + r * 0.55, rz + 0.0755], [0.0022, r * 0.7, 0.0015]);
  }
  for (let i = 0; i < 12; i++) P.b(i === 11 ? red : 0x14171a, [rx - 0.035 + (i % 4) * 0.026, ry - 0.012 - Math.floor(i / 4) * 0.021, rz + 0.057], [0.019, 0.015, 0.007], null, 0.003);
  g.add(card(canvas(256, 72, (x) => {
    x.fillStyle = '#16240f';
    x.fillRect(0, 0, 256, 72);
    x.fillStyle = '#a8f060';
    x.font = 'bold 34px monospace';
    x.fillText('38.500', 10, 36);
    x.font = 'bold 17px monospace';
    x.fillText('MHz  CIF', 146, 34);
    x.fillText('CH 04 ALFA   ▮▮▮▯', 10, 61);
  }), 0.128, 0.036, [rx + 0.005, ry + 0.043, rz + 0.0555], [0, 0, 0], 0.9));
  g.add(card(plate('RT-17  VHF', 256, 48, '#c9c6ad', null, 26), 0.075, 0.014, [rx + 0.108, ry + 0.008, rz + 0.0555], [0, 0, 0], 0.1, true));
  // Micrófono colgado de su gancho
  P.b(black, [rx + 0.205, ry + 0.045, zf + 0.04], [0.05, 0.075, 0.032], [0, 0, 0.08], 0.013);
  for (let i = 0; i < 4; i++) P.b(0x050606, [rx + 0.205, ry + 0.066 - i * 0.008, zf + 0.0565], [0.03, 0.003, 0.002]);
  P.b(grey, [rx + 0.178, ry + 0.045, zf + 0.04], [0.008, 0.034, 0.018], null, 0.003);
  for (let i = 0; i < 22; i++) {
    const u = i / 21,
      y = ry + 0.005 - 0.15 * Math.sin(u * Math.PI * 0.9) - 0.02 * u,
      x = rx + 0.205 - 0.085 * u;
    P.ring(black, [x, y, zf + 0.052 + 0.008 * Math.sin(u * 3)], 0.0088, 0.0027, [0, rad * 0.9, 0.5], 9);
  }
  // Llaves basculantes con rótulo; dos con tapa roja
  const names = ['FAROS', 'BALIZA', 'VENT', 'MALAC', 'BOMBA'];
  M.b(0x2a2d2a, [0.4, 1.182, zf + 0.008], [0.25, 0.05, 0.012], null, 0.004);
  names.forEach((t, i) => {
    const x = 0.305 + i * 0.0475,
      guard = i > 2;
    M.rod(steel, [x, 1.186, zf + 0.012], [x, 1.186, zf + 0.018], 0.009, 0.009, 10);
    M.rod(steel, [x, 1.186, zf + 0.016], [x, 1.186 + (i % 2 ? 0.012 : -0.012), zf + 0.038], 0.0032, 0.0042, 8);
    if (guard) for (const s of [-1, 1]) P.b(red, [x + s * 0.0105, 1.19, zf + 0.028], [0.003, 0.03, 0.03], null, 0.001);
    if (guard) P.b(red, [x, 1.204, zf + 0.03], [0.022, 0.004, 0.032], [0.35, 0, 0], 0.001);
    g.add(card(plate(t, 128, 32, '#d8d4bf', null, 25), 0.043, 0.0108, [x, 1.166, zf + 0.0145], [0, 0, 0], 0.25, true));
  });
  // Guantera, manija y agarradera del acompañante
  P.b(0x272a27, [0.56, 1.075, zf + 0.004], [0.42, 0.115, 0.012], null, 0.006);
  M.b(steel, [0.56, 1.117, zf + 0.014], [0.05, 0.014, 0.01], null, 0.004);
  g.add(card(plate('PESO MÁX. 850 kg\nPRESIÓN 2,4 / 2,8 bar', 256, 72, '#c9b978', '#23261f', 22), 0.13, 0.036, [0.66, 1.055, zf + 0.0112], [0, 0, 0], 0.12));
  M.rod(black, [0.34, 1.222, zf + 0.055], [0.76, 1.222, zf + 0.055], 0.0125, 0.0125, 12);
  for (const x of [0.35, 0.75]) M.rod(black, [x, 1.222, zf + 0.055], [x, 1.21, zf], 0.011, 0.011, 10);
  // Salidas de aire
  for (const x of [-W + 0.07, W - 0.07]) {
    P.ring(black, [x, 1.16, zf + 0.008], 0.036, 0.007, [0, 0, 0], 20);
    for (let i = -2; i <= 2; i++) P.b(0x0c0e0d, [x, 1.16 + i * 0.013, zf + 0.008], [0.064 - Math.abs(i) * 0.012, 0.004, 0.014], [0.5, 0, 0]);
  }
  // Tableta de navegación en su soporte, girada hacia el conductor
  const px = -0.05,
    pz = zf - 0.03;
  P.rod(black, [px, 1.26, pz - 0.02], [px, 1.33, pz - 0.015], 0.012, 0.012, 10);
  // Todo el soporte gira con el mismo cuaternión que la pantalla: con otro orden de ejes el marco y
  // la pantalla quedaban a unos grados y una esquina se metía adentro.
  const lean = new T.Quaternion().setFromEuler(new T.Euler(-0.32, -0.32, 0, 'YXZ'));
  P.b(black, [px, 1.372, pz], [0.205, 0.145, 0.018], lean, 0.012);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const o = V(sx * 0.098, sy * 0.068, 0.002).applyEuler(new T.Euler(-0.32, -0.32, 0, 'YXZ'));
    P.b(0x30342f, [px + o.x, 1.372 + o.y, pz + o.z], [0.028, 0.028, 0.026], lean, 0.009);
  }
  live.map = canvas(440, 300, (x, w, h) => drawMap({ x, w, h }), true);
  {
    const o = V(0, 0, 0.0098).applyEuler(new T.Euler(-0.32, -0.32, 0, 'YXZ'));
    g.add(card(live.map, 0.176, 0.12, [px + o.x, 1.372 + o.y, pz + o.z], [-0.32, -0.32, 0], 0.75));
  }
  // Brújula, carta plegada con su lápiz y paquete de vendas sobre el tablero
  P.rod(black, [0.27, 1.272, zf - 0.05], [0.27, 1.292, zf - 0.05], 0.03, 0.026, 18);
  live.compass = group();
  live.compass.position.set(0.27, 1.312, zf - 0.05);
  {
    const ball = new T.Mesh(new T.SphereGeometry(0.0245, 20, 14), face(canvas(256, 64, (x) => {
      x.fillStyle = '#101312';
      x.fillRect(0, 0, 256, 64);
      x.fillStyle = '#f0ead2';
      x.font = 'bold 25px Arial';
      x.textAlign = 'center';
      ['S', 'O', 'N', 'E'].forEach((t, i) => x.fillText(t, 32 + i * 64, 40));
      for (let i = 0; i < 32; i++) x.fillRect(i * 8, 46, 1.5, i % 4 ? 5 : 9);
    }), 0.3));
    live.compass.add(ball);
    g.add(live.compass);
  }
  const sheet = canvas(256, 192, (x, w, h) => {
    x.fillStyle = '#cfc6a4';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8d8a5e';
    for (let i = 0; i < 13; i++) {
      x.beginPath();
      for (let a = 0; a <= 64; a++) {
        const t = a / 10.2,
          r = 12 + i * 11 + 6 * Math.sin(t * 3 + i * 0.7) + 5 * Math.sin(t * 5);
        x.lineTo(150 + Math.cos(t) * r * 1.3, 88 + Math.sin(t) * r);
      }
      x.stroke();
    }
    x.strokeStyle = '#3f6fb0';
    for (let i = 1; i < 8; i++) x.strokeRect(i * 32, 0, 0.5, h), x.strokeRect(0, i * 32, w, 0.5);
    x.strokeStyle = '#c03a22';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(20, 160);
    x.lineTo(90, 110);
    x.lineTo(150, 90);
    x.lineTo(220, 40);
    x.stroke();
    x.strokeRect(138, 78, 24, 24);
    x.fillStyle = 'rgba(80,66,40,.25)';
    x.fillRect(127, 0, 2, h);
    x.fillRect(0, 95, w, 2);
  });
  g.add(card(sheet, 0.27, 0.19, [0.56, 1.2795, zm + 0.0], [-rad, 0, 0.12], 0.05));
  P.rod(0xb98a2a, [0.47, 1.283, zm + 0.05], [0.6, 1.283, zm + 0.075], 0.0035, 0.0035, 6);
  // Palanca de cambios con fuelle, la de tracción y el freno de mano
  F.b(black, [0.0, fy + 0.06, hz + 0.1], [0.17, 0.09, 0.2], null, 0.035);
  P.rod(steel, [0.0, fy + 0.09, hz + 0.09], [0.015, 1.105, hz + 0.075], 0.0095, 0.0075, 10);
  P.e(black, [0.015, 1.122, hz + 0.074], [0.024, 0.026, 0.024], null, 16);
  g.add(card(plate('1 3 5\n├┼┤\n2 4 R', 96, 96, '#efe9d4', null, 26), 0.03, 0.03, [0.015, 1.149, hz + 0.074], [-rad, 0, 0], 0.2, true));
  P.rod(steel, [0.055, fy + 0.09, hz + 0.16], [0.075, 1.0, hz + 0.18], 0.0075, 0.0065, 8);
  P.e(red, [0.075, 1.012, hz + 0.18], [0.017, 0.019, 0.017], null, 12);
  live.brake = group();
  live.brake.position.set(-0.07, fy + 0.05, hz + 0.24);
  {
    const B = parts(1);
    B.rod(steel, [0, 0, 0], [0, 0.03, -0.2], 0.0085, 0.0085, 8);
    B.rod(black, [0, 0.028, -0.18], [0, 0.048, -0.31], 0.0145, 0.016, 12);
    B.rod(steel, [0, 0.048, -0.31], [0, 0.05, -0.322], 0.007, 0.007, 8);
    live.brake.add(B.end('polymer'));
    g.add(live.brake);
  }
  // Matafuego en los pies del acompañante, con manómetro y precinto
  M.rod(red, [W - 0.09, fy + 0.02, hz - 0.12], [W - 0.09, fy + 0.27, hz - 0.12], 0.045, 0.045, 18);
  M.e(red, [W - 0.09, fy + 0.27, hz - 0.12], [0.045, 0.03, 0.045]);
  M.rod(steel, [W - 0.09, fy + 0.29, hz - 0.12], [W - 0.09, fy + 0.325, hz - 0.12], 0.012, 0.012, 10);
  P.b(black, [W - 0.11, fy + 0.34, hz - 0.12], [0.08, 0.012, 0.018], [0, 0, 0.2], 0.004);
  M.b(steel, [W - 0.09, fy + 0.15, hz - 0.12], [0.1, 0.018, 0.1], null, 0.004);
  // Puertas por dentro: tapizado, apoyabrazos, manija, levantavidrios, bolsillo y parlante. Van colgadas de
  // cada puerta, así giran con ella. El 4×4 tiene puertas de caño abiertas: ahí no llevan nada.
  g.userData.pads = {};
  if (tk)
    for (const s of [-1, 1]) {
      const x = s * (W + 0.002),
        z = hz + 0.32,
        P = parts(2),
        M = parts(1),
        F = parts(2);
      F.b(0x2d302b, [x, 1.02, z], [0.02, 0.33, 0.84], null, 0.008);
      P.b(0x1c1f1c, [x - s * 0.006, 1.02, z], [0.014, 0.014, 0.8], null, 0.004);
      F.b(soft, [x - s * 0.035, 1.075, z + 0.08], [0.06, 0.045, 0.36], null, 0.02);
      M.b(steel, [x - s * 0.018, 1.135, z - 0.2], [0.014, 0.026, 0.1], null, 0.005);
      M.b(black, [x - s * 0.026, 1.135, z - 0.21], [0.01, 0.014, 0.07], null, 0.004);
      M.rod(steel, [x - s * 0.01, 0.98, z - 0.16], [x - s * 0.035, 0.98, z - 0.16], 0.014, 0.014, 12);
      M.rod(steel, [x - s * 0.032, 0.98, z - 0.16], [x - s * 0.036, 0.925, z - 0.09], 0.006, 0.006, 8);
      P.rod(black, [x - s * 0.036, 0.925, z - 0.09], [x - s * 0.066, 0.925, z - 0.09], 0.01, 0.012, 10);
      P.b(0x232622, [x - s * 0.03, 0.9, z + 0.05], [0.055, 0.11, 0.5], null, 0.014);
      // Botella, carta enrollada y cargadores en el bolsillo
      P.rod(s < 0 ? 0x5f7d8c : 0x4d5237, [x - s * 0.032, 0.88, z - 0.1], [x - s * 0.032, 1.0, z - 0.1], 0.028, 0.026, 14);
      P.rod(0xe5e2d6, [x - s * 0.032, 1.0, z - 0.1], [x - s * 0.032, 1.018, z - 0.1], 0.013, 0.013, 10);
      P.rod(0xcfc6a4, [x - s * 0.034, 0.9, z + 0.05], [x - s * 0.03, 1.03, z + 0.12], 0.017, 0.017, 10);
      for (let i = 0; i < 2; i++) M.b(0x24282a, [x - s * 0.032, 0.95, z + 0.18 + i * 0.05], [0.026, 0.13, 0.034], [0.12, 0, 0], 0.005);
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < (r ? r * 7 : 1); i++) {
          const a = (i / (r * 7 || 1)) * 6.283;
          P.rod(0x080a09, [x - s * 0.0095, 1.085 + Math.sin(a) * r * 0.014, z - 0.33 + Math.cos(a) * r * 0.014], [x - s * 0.0115, 1.085 + Math.sin(a) * r * 0.014, z - 0.33 + Math.cos(a) * r * 0.014], 0.0042, 0.0042, 6);
        }
      P.b(black, [s * (W + 0.018), 1.258, z + 0.03], [0.055, 0.018, 1.0], null, 0.008);
      const pad = (g.userData.pads[s < 0 ? 'doorL' : 'doorR'] = group());
      pad.add(P.end('polymer'), M.end('metal'), F.end('canvas'));
    }
  // Agarradera del parante
  if (tk)
    for (const s of [-1, 1]) {
      P.rod(black, [s * 0.815, 1.3, -0.905], [s * 0.708, 1.85, -0.49], 0.027, 0.024, 12);
      P.rod(black, [s * 0.76, 1.42, -0.76], [s * 0.7, 1.7, -0.55], 0.0105, 0.0105, 10);
      for (const [y, z2, q] of [[1.42, -0.76, 0.79], [1.7, -0.55, 0.735]]) P.rod(black, [s * (q - 0.03), y, z2], [s * (q + 0.01), y + 0.01, z2 - 0.03], 0.0105, 0.0105, 8);
    }
  // Espejo interior, chapas de identificación colgadas y, en la camioneta, techo tapizado y parasoles
  const my = tk ? 1.79 : 1.7,
    mz = tk ? -0.5 : -0.655;
  P.rod(black, [0, my + 0.055, mz - 0.03], [0, my, mz], 0.007, 0.007, 8);
  P.b(black, [0, my, mz], [0.22, 0.06, 0.022], new T.Quaternion().setFromEuler(new T.Euler(0.12, -0.18, 0, 'YXZ')), 0.012);
  {
    const glass = new T.Mesh(new T.PlaneGeometry(0.2, 0.045), new T.MeshStandardMaterial({ color: 0xaebcc2, metalness: 0.95, roughness: 0.08, envMapIntensity: 1.3 }));
    const o = V(0, 0, 0.0118).applyEuler(new T.Euler(0.12, -0.18, 0, 'YXZ'));
    glass.position.set(o.x, my + o.y, mz + o.z);
    glass.rotation.set(0.12, -0.18, 0, 'YXZ');
    g.add(glass);
  }
  live.tags = group();
  live.tags.position.set(0.03, my - 0.012, mz + 0.004);
  {
    const D = parts(1);
    for (let i = 0; i < 14; i++) D.e(steel, [0.0015 * Math.sin(i), -0.006 * i, 0], [0.0021, 0.0021, 0.0021], null, 6);
    D.b(steel, [-0.004, -0.108, 0.001], [0.021, 0.038, 0.0016], [0, 0, 0.12], 0.0007);
    D.b(steel, [0.006, -0.106, 0.004], [0.021, 0.038, 0.0016], [0, 0.25, -0.16], 0.0007);
    live.tags.add(D.end('steel'));
    g.add(live.tags);
  }
  if (tk) {
    F.b(0x6a6554, [0, 1.892, -0.1], [1.43, 0.012, 0.78], null, 0.005);
    for (const z of [-0.3, 0.05]) F.b(0x57523f, [0, 1.885, z], [1.42, 0.006, 0.008]);
    for (const s of [-1, 1]) {
      F.b(0x5d5845, [s * 0.36, 1.868, -0.42], [0.5, 0.014, 0.17], [0.22, 0, 0], 0.006);
      P.rod(black, [s * 0.6, 1.872, -0.49], [s * 0.12, 1.872, -0.49], 0.005, 0.005, 6);
      for (const x of [0.25, 0.47]) P.b(black, [s * x, 1.8595, -0.42], [0.016, 0.006, 0.175], [0.22, 0, 0], 0.002);
    }
    P.b(black, [0, 1.88, -0.2], [0.12, 0.018, 0.07], null, 0.006);
    P.b(0xe8e2c8, [0, 1.87, -0.2], [0.09, 0.006, 0.045], null, 0.003);
    F.b(black, [0, 1.9, -0.5], [1.4, 0.03, 0.05], null, 0.012);
  } else {
    // Trabas del parabrisas rebatible
    for (const s of [-1, 1]) {
      M.b(steel, [s * 0.79, 1.27, -0.655], [0.03, 0.05, 0.025], null, 0.006);
      M.rod(steel, [s * 0.79, 1.29, -0.64], [s * 0.76, 1.33, -0.625], 0.006, 0.006, 8);
    }
  }
  // Asientos: fundas de lona con costuras y cinturones de cuatro puntas
  for (const s of [-1, 1]) {
    const x = s * Math.abs(hx),
      z = tk ? -0.1 : 0.14,
      y = tk ? 0.96 : 1.088;
    F.b(0x4d4b3c, [x, y, z], [0.47, 0.03, 0.48], null, 0.014);
    for (let i = -2; i <= 2; i++) F.b(0x3a382d, [x + i * 0.085, y + 0.015, z], [0.006, 0.004, 0.45]);
    for (const q of [-1, 1]) {
      F.b(black, [x + q * 0.15, y + 0.02, z + 0.05], [0.042, 0.006, 0.38], [0, q * 0.32, 0], 0.002);
      M.b(steel, [x + q * 0.075, y + 0.027, z - 0.09], [0.05, 0.012, 0.04], [0, q * 0.32, 0], 0.004);
    }
  }
  // Plaqueta de datos y calcomanía de advertencia
  g.add(card(plate(tk ? 'CAMIONETA TÁCTICA 4×4\nVELOCIDAD MÁX. 99 km/h' : 'UTILITARIO 4×4\nVELOCIDAD MÁX. 90 km/h', 320, 80, '#1b1d18', '#b9b28c', 25), 0.15, 0.036, [hx - 0.19, 1.055, zf + 0.003], [0, 0, 0], 0.05));
  g.add(P.end('polymer'), M.end('metal'), F.end('canvas'));
  // Parabrisas con polvo y el arco de la escobilla
  if (tk) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([[-0.83, 1.272, -0.935], [0.83, 1.272, -0.935], [0.72, 1.885, -0.505], [-0.72, 1.885, -0.505]].flat(), 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 2, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    const t = grime(77);
    t.wrapS = T.RepeatWrapping;
    g.add(new T.Mesh(geo, new T.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, side: T.DoubleSide })));
  } else
    for (const s of [-1, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.81, 0.49), new T.MeshLambertMaterial({ map: grime(41 + s), transparent: true, depthWrite: false }));
      m.position.set(s * 0.43, 1.485, -0.698);
      m.rotation.x = -0.06;
      g.add(m);
    }
  for (const o of [g, ...Object.values(g.userData.pads)]) o.traverse((m) => m.isMesh && (m.castShadow = false));
  return g;
}

// Cuatriciclo: tablero digital, levas, cables, llaves y las manos en los puños. Va colgado del
// manubrio, así dobla con él; los brazos se tienden cada cuadro hasta los hombros.
function bars() {
  const g = group(),
    live = {};
  g.userData.live = live;
  const P = parts(2),
    M = parts(1);
  P.b(black, [0, 0.215, -0.045], [0.19, 0.11, 0.05], [-0.72, 0, 0], 0.02);
  P.b(soft, [0, 0.232, -0.026], [0.165, 0.086, 0.012], [-0.72, 0, 0], 0.006);
  live.screen = canvas(256, 128, () => {}, true);
  g.add(card(live.screen, 0.142, 0.07, [0, 0.2372, -0.0212], [-0.72, 0, 0], 0.85));
  for (const s of [-1, 1]) P.b(grey, [s * 0.079, 0.215, 0.0], [0.012, 0.016, 0.01], [-0.72, 0, 0], 0.004);
  // Llave de contacto con cinta, y toma de 12 V
  M.rod(steel, [0.075, 0.165, 0.012], [0.075, 0.185, 0.03], 0.013, 0.012, 14);
  M.b(steel, [0.075, 0.197, 0.04], [0.004, 0.026, 0.018], [-0.72, 0, 0], 0.002);
  P.b(red, [0.082, 0.165, 0.058], [0.012, 0.055, 0.003], [0.2, 0.3, 0.1], 0.001);
  P.rod(black, [-0.075, 0.165, 0.012], [-0.075, 0.183, 0.028], 0.014, 0.014, 14);
  // Abrazadera central con sus bulones
  M.b(0x3a3d3a, [0, 0.145, 0.002], [0.1, 0.034, 0.05], null, 0.008);
  for (const x of [-0.034, 0.034]) for (const z of [-0.014, 0.018]) M.rod(steel, [x, 0.16, z], [x, 0.167, z], 0.0055, 0.0055, 6);
  for (const s of [-1, 1]) {
    // Comandos, levas con dedos marcados, depósitos de freno y mangueras
    P.b(black, [s * 0.262, 0.153, 0.032], [0.05, 0.044, 0.046], [0, -s * 0.37, 0], 0.012);
    P.b(s > 0 ? red : 0xc9a22c, [s * 0.262, 0.178, 0.036], [0.018, 0.008, 0.014], [0, -s * 0.37, 0], 0.003);
    P.b(grey, [s * 0.255, 0.158, 0.058], [0.02, 0.014, 0.008], [0, -s * 0.37, 0], 0.003);
    M.rod(steel, [s * 0.255, 0.15, -0.002], [s * 0.4, 0.156, 0.028], 0.0075, 0.0065, 10);
    M.rod(steel, [s * 0.4, 0.156, 0.028], [s * 0.425, 0.157, 0.044], 0.0065, 0.009, 10);
    M.b(0x202322, [s * 0.215, 0.178, 0.0], [0.056, 0.03, 0.036], [0, -s * 0.2, 0], 0.007);
    M.b(0xc9b468, [s * 0.215, 0.1785, 0.0185], [0.024, 0.014, 0.002], [0, -s * 0.2, 0]);
    const hose = [V(s * 0.2, 0.17, -0.01), V(s * 0.14, 0.215, -0.08), V(s * 0.09, 0.14, -0.13), V(s * 0.05, -0.02, -0.11)],
      curve = new T.CatmullRomCurve3(hose);
    for (let i = 0; i < 12; i++) P.rod(black, curve.getPoint(i / 12).toArray(), curve.getPoint((i + 1) / 12).toArray(), 0.005, 0.005, 7);
    // Estrías de los puños y tope
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      P.ring(0x0f1110, [s * (0.308 + 0.115 * u), 0.1556 + 0.009 * u, 0.0505 + 0.045 * u], 0.0215, 0.0022, [0, rad - s * 0.37, 0], 14);
    }
  }
  P.b(black, [0.262, 0.136, 0.07], [0.036, 0.012, 0.03], [0.3, -0.37, 0], 0.005); // acelerador de pulgar
  g.add(P.end('polymer'), M.end('metal'));
  g.traverse((m) => m.isMesh && (m.castShadow = false));
  return g;
}
const _w = V(0, 0, 0),
  _o = V(0, 0, 0),
  _s = V(0, 0, 0),
  _e = V(0, 0, 0);
function quadHands(cloth) {
  const g = group(),
    hands = [-1, 1].map((s) => {
      const f = glove('manubrio', s < 0, true),
        a = sleeve(cloth, 44, 18);
      f.castShadow = false;
      [f.userData.cuff, f.userData.out] = cuffAt('manubrio', s < 0);
      f.position.set(s * 0.365, 0.16, 0.073);
      f.rotation.set(0.25, -s * 0.37, (s * Math.PI) / 2, 'YXZ');
      g.add(a);
      return { s, f, a };
    });
  g.userData.pose = (bar) => {
    bar.updateMatrix();
    for (const { s, f, a } of hands) {
      if (f.parent !== bar) bar.add(f);
      f.updateMatrix();
      _w.copy(f.userData.cuff).applyMatrix4(f.matrix).applyMatrix4(bar.matrix);
      _o.copy(f.userData.out).transformDirection(f.matrix).transformDirection(bar.matrix);
      _s.set(s * 0.2, 1.1, 0.24);
      _o.multiplyScalar(0.25).add(_e.set(s * 1.25, -0.4, 0.15));
      a.userData.pose(_w, _o, _s, s);
    }
  };
  g.userData.hands = hands;
  g.userData.drop = () => hands.forEach(({ f }) => f.removeFromParent());
  return g;
}

const made = {};
let on = null,
  tick = 0,
  arms = null;
const swing = { x: 0, z: 0, vx: 0, vz: 0 };
export function hideCabin() {
  if (!on) return;
  on.g.removeFromParent();
  for (const k in on.g.userData.pads) on.g.userData.pads[k].removeFromParent();
  arms?.removeFromParent();
  arms?.userData.drop();
  on = null;
}
// Brazos en el manubrio, para vendarse manejando: con free la mano derecha lo suelta.
export function barArms(free = false) {
  if (!arms?.parent) return null;
  const [left, right] = arms.userData.hands;
  right.f.visible = right.a.visible = !free;
  return { parent: arms.parent, left: left.a, right: right.a };
}
// Deja armadas las tres cabinas mientras carga la partida: la primera vez que uno se acercaba a un vehículo
// se trababa el cuadro.
export const readyCabins = () => ['jeep', 'truck', 'quad'].map((k) => (made[k] ??= k === 'quad' ? bars() : cab(k)));
// Se llama en cada cuadro con el vehículo más cercano (o el propio). off: motor apagado, instrumentos muertos;
// hands: brazos del que maneja el cuatriciclo, solo en primera persona. s: velocidad (m/s), vida 0 a 1, freno, giro, etc.
export function showCabin(obj, kind, s, dt, cloth) {
  if (on && (on.obj !== obj || on.kind !== kind)) hideCabin();
  if (!on) {
    const g = (made[kind] ??= kind === 'quad' ? bars() : cab(kind));
    (kind === 'quad' ? obj.getObjectByName('handlebar') : obj)?.add(g);
    for (const k in g.userData.pads) {
      const door = obj.getObjectByName(k);
      if (door) g.userData.pads[k].position.copy(door.position).negate(), door.add(g.userData.pads[k]);
    }
    on = { obj, kind, g, last: s.speed, rpm: s.off ? 0 : 0.8, lit: 0 };
    tick = 1;
  }
  const { live } = on.g.userData,
    kmh = Math.abs(s.speed) * 3.6,
    acc = dt > 0 ? Math.max(-14, Math.min(14, (s.speed - on.last) / dt)) : 0;
  on.last = s.speed;
  tick += dt;
  // Régimen del motor: cinco marchas repartidas en la velocidad.
  const top = kind === 'truck' ? 27.5 : kind === 'quad' ? 32 : 25,
    gear = Math.min(4, Math.floor((Math.abs(s.speed) / top) * 5)),
    inGear = (Math.abs(s.speed) / top) * 5 - gear;
  on.lit = Math.max(0, Math.min(1, on.lit + (s.off ? -3 : 1.4) * dt));
  on.rpm += (s.off ? -on.rpm : 0.8 + (Math.abs(s.speed) < 0.4 ? 0 : 1.1 + 2.1 * inGear) + 0.5 * Math.abs(s.throttle || 0) - on.rpm) * (1 - Math.exp(-dt * 6));
  if (kind === 'quad') {
    if (s.hands) {
      arms ??= quadHands(cloth);
      if (arms.parent !== obj) obj.add(arms);
      arms.userData.pose(obj.getObjectByName('handlebar'));
    } else if (arms?.parent) arms.removeFromParent(), arms.userData.drop();
    if (tick > 0.1) {
      tick = 0;
      const { x, w, h } = live.screen.userData;
      x.fillStyle = '#0c1512';
      x.fillRect(0, 0, w, h);
      live.screen.needsUpdate = true;
      if (on.lit < 0.3) return;
      x.fillStyle = '#9df0c0';
      x.textBaseline = 'alphabetic';
      x.textAlign = 'right';
      x.font = 'bold 82px "Arial Narrow",Arial,sans-serif';
      x.fillText(Math.round(kmh), 150, 84);
      x.textAlign = 'left';
      x.font = 'bold 20px Arial';
      x.fillText('km/h', 158, 84);
      x.font = 'bold 40px Arial';
      x.fillText(s.speed < -0.3 ? 'R' : Math.abs(s.speed) < 0.3 ? 'N' : gear + 1, 206, 50);
      for (let i = 0; i < 20; i++) {
        x.fillStyle = i / 20 < on.rpm / 5 ? (i > 16 ? '#ff5a3a' : '#9df0c0') : '#20332b';
        x.fillRect(10 + i * 12, 98, 9, 18);
      }
      if (s.hand) (x.fillStyle = '#ff5a3a'), (x.font = 'bold 22px Arial'), x.fillText('(P)', 206, 78);
      if (s.life < 0.4) (x.fillStyle = '#ffa51a'), (x.font = 'bold 17px Arial'), x.fillText('MOTOR', 10, 22);
    }
    return;
  }
  live.speed.userData.set(kmh, dt);
  live.rpm.userData.set(on.rpm, dt);
  live.oil.userData.set(s.off ? 0 : 0.25 + 0.45 * Math.min(1, on.rpm / 3) * (0.35 + 0.65 * s.life), dt);
  live.volt.userData.set(s.off ? 0 : 0.62 + 0.03 * Math.sin(performance.now() / 700), dt);
  live.fuel.userData.set(s.off ? 0 : 0.78, dt);
  live.temp.userData.set(s.off ? 0 : 0.45 + 0.5 * (1 - s.life), dt);
  // Al dar contacto se prenden todos los testigos un instante, como en cualquier tablero.
  const check = !s.off && on.lit < 0.9;
  live.lamps.hand.userData.lit(!s.off && (s.hand || check));
  live.lamps.engine.userData.lit(!s.off && (s.life < 0.5 || check));
  live.lamps.oilLow.userData.lit(check || (!s.off && s.life < 0.3 && performance.now() % 700 < 420));
  live.lamps.beam.userData.lit(false);
  live.brake.rotation.x += ((s.hand ? 0.55 : 0.02) - live.brake.rotation.x) * (1 - Math.exp(-dt * 16));
  live.compass.rotation.y = s.yaw - Math.PI * 0.75;
  // Las chapas cuelgan: péndulo que acusa aceleradas, frenadas, curvas y pozos.
  for (let i = 0, h = Math.min(0.05, dt) / 2; i < 2; i++) {
    const side = -s.steer * s.speed * 0.35;
    swing.vx += (acc * 5.5 - 88 * swing.x - 1.7 * swing.vx + (Math.random() - 0.5) * Math.abs(s.speed) * 3) * h;
    swing.vz += (side * 5.5 - 88 * swing.z - 1.7 * swing.vz + (Math.random() - 0.5) * Math.abs(s.speed) * 3) * h;
    swing.x = Math.max(-0.9, Math.min(0.9, swing.x + swing.vx * h));
    swing.z = Math.max(-0.9, Math.min(0.9, swing.z + swing.vz * h));
  }
  live.tags.rotation.set(-swing.x - s.pitch, 0, swing.z - s.roll);
  if (tick > 0.2) {
    tick = 0;
    on.lit < 0.95 ? bootMap(live.map.userData, on.lit) : drawMap(live.map.userData, s);
    live.map.needsUpdate = true;
  }
}
