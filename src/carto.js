// Plancheta del terreno: relieve, caminos y casas. La comparten el radar, el mapa grande (hud.js) y
// la tableta de los vehículos (cabin.js).
import { roadLines, shore, lakeAt, forest } from './liberation/terreno.js';
import { city, CALLES, PLAZA, coast, solids, library, height, bases, road, flank, outer, lanes, objects, desert, bounds } from './map.js';
// Medio ancho y medio alto, en metros. Sobra alrededor del campo para que el radar no se corte.
export const SHEET = coast ? { x: 1150, z: 1150 } : city ? { x: 265, z: 203.5 } : { x: 530, z: 407 };
export const plate = document.createElement('canvas');
// Puntos por metro: la ciudad es chica y se dibuja al doble de detalle.
const PPM = city ? 4 : 2;
plate.width = coast ? 2300 : 2 * PPM * SHEET.x;
plate.height = coast ? 2300 : 2 * PPM * SHEET.z;
// El istmo: mar, playas, relieve con curvas de nivel, bosques, caminos y casas.
function chart() {
  const ctx = plate.getContext('2d'),
    n = 1150,
    im = ctx.createImageData(n, n),
    d = im.data;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 4) {
      const x = 2 * i - 1149,
        z = 2 * j - 1149,
        out = Math.abs(x) > 1024 || Math.abs(z) > 1024,
        h = out ? -3 : height(x, z),
        sea = h < 0 && shore(x, z) < 30,
        lake = !out && h < 14 && lakeAt(x, z) < 1.06;
      let c;
      if (out) c = [21, 38, 46];
      else if (sea) c = h > -1.2 ? [70, 112, 116] : h > -5 ? [44, 80, 90] : [29, 57, 68];
      else if (lake) c = [52, 92, 104];
      else {
        const lit = Math.max(-1.6, Math.min(1.6, height(x - 3, z - 3) - h)) * -17,
          line = Math.floor(h / 10) !== Math.floor(height(x + 2, z) / 10) || Math.floor(h / 10) !== Math.floor(height(x, z + 2) / 10) ? 16 : 0,
          sand = h < 2.2 ? 1 : 0,
          wood = forest(x, z) > 0.42 ? 1 : 0,
          base = sand ? [150, 138, 104] : wood ? [50, 74, 50] : [92, 100, 70];
        c = base.map((v) => v + lit + line + h * 0.28);
      }
      (d[k] = c[0]), (d[k + 1] = c[1]), (d[k + 2] = c[2]), (d[k + 3] = 255);
    }
  const small = document.createElement('canvas');
  small.width = small.height = n;
  small.getContext('2d').putImageData(im, 0, 0);
  ctx.drawImage(small, 0, 0, 2300, 2300);
  ctx.setTransform(1, 0, 0, 1, 1150, 1150);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const pass of [0, 1])
    for (const r of roadLines) {
      ctx.strokeStyle = pass ? (r.paved ? '#d9cfa6' : '#b9a677') : '#2a2a20';
      ctx.lineWidth = r.w * (r.paved ? 0.9 : 0.7) + (pass ? 0 : 2.6);
      ctx.beginPath();
      for (const [x, z] of r.line) ctx.lineTo(x, z);
      ctx.stroke();
    }
  const box = (b, c) => ((ctx.fillStyle = c), ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d));
  for (const b of objects) if (b.kind !== 'rock' && b.kind !== 'pole') box(b, '#1d1a14'), box({ ...b, w: b.w - 1.6, d: b.d - 1.6 }, b.kind === 'villa' ? '#e6dcc0' : '#b9b3a2');
  for (const o of library) if (o.obra === undefined && o.k !== 'alambrado' && o.k !== 'cerco_tablas') for (const s of o.solids) if (s.w * s.d > 1.2) box(s, o.k.startsWith('muelle') ? '#b08d5e' : '#40443c');
  ctx.strokeStyle = '#f7eed124';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let q = -1000; q <= 1000; q += 200) ctx.moveTo(q, -1024), ctx.lineTo(q, 1024), ctx.moveTo(-1024, q), ctx.lineTo(1024, q);
  ctx.stroke();
}
function cartography() {
  if (coast) return chart();
  let ctx = plate.getContext('2d');
  ctx.setTransform(PPM, 0, 0, PPM, PPM * SHEET.x, PPM * SHEET.z);
  for (let z = -SHEET.z; z < SHEET.z; z += 2)
    for (let x = -SHEET.x; x < SHEET.x; x += 2) {
      let h = height(x, z),
        out = Math.max(0, Math.abs(x) - bounds.x, Math.abs(z) - bounds.z),
        shade = Math.round(Math.min(96, 5 + 4 * h + 35 * Math.max(-1.4, Math.min(1.4, height(x - 2, z - 1) - h))));
      if (h % 3 >= 0 && h % 3 < 0.25) shade += 20;
      ctx.fillStyle = desert ? 'rgb(' + (92 + shade) + ',' + (76 + shade) + ',' + (54 + 0.8 * shade) + ')' : 'rgb(' + (47 + shade) + ',' + (58 + shade) + ',' + (48 + 0.85 * shade) + ')';
      ctx.fillRect(x, z, 2, 2);
      // Fuera del campo: el relieve sigue, apagado y rayado, en vez de cortarse en negro.
      if (out) {
        ctx.fillStyle = (x + z) % 12 ? 'rgba(12,16,14,.42)' : 'rgba(239,184,92,.3)';
        ctx.fillRect(x, z, 2, 2);
      }
    }
  if (city) {
    // Manzanas, veredas, calzada y plaza.
    ctx.fillStyle = '#6f7263';
    ctx.fillRect(-bounds.x - 13, -bounds.z - 15, 2 * bounds.x + 26, 2 * bounds.z + 30);
    for (const [q, c] of [['v', '#8d8f88'], ['m', '#4d5150']])
      for (const s of CALLES) {
        ctx.fillStyle = c;
        const a = Math.max(-SHEET.x, s.a), l = Math.min(SHEET.x, s.b) - a;
        s.eje === 'x' ? ctx.fillRect(a, s.en - s[q], l, 2 * s[q]) : ctx.fillRect(s.en - s[q], a, 2 * s[q], l);
      }
    ctx.fillStyle = '#a39d88';
    ctx.fillRect(-PLAZA.x, -PLAZA.z, 2 * PLAZA.x, 2 * PLAZA.z);
  }
  ctx.strokeStyle = '#a59e80';
  for (let f of city ? [] : [2, -2, 1, -1, 0]) {
    ctx.lineWidth = f ? (f % 2 ? 2.25 : 1.9) : 4;
    ctx.beginPath();
    for (let x = -bases[1].x; x <= bases[1].x; x++) ctx.lineTo(x, !f ? road(x) : f % 2 ? flank(x, f) : outer(x, f / 2));
    ctx.stroke();
  }
  for (const l of city ? [] : lanes) {
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(l, -74);
    ctx.lineTo(l, 74);
    ctx.stroke();
  }
  for (let b of objects) {
    if (city && b.h < 0.6) continue; // cordones y veredas
    if (b.kind === 'adobe') {
      // Planta de la casa: gris si es ruina, clara si tiene techo, con la escalera marcada.
      ctx.fillStyle = b.variant === 9 ? (city ? '#6b675c' : '#2b2118') : b.variant === 0 ? '#8d7759' : b.variant === 2 ? '#f0dcb6' : '#dcc398';
      ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
      if (b.variant === 1 || b.variant === 2) {
        ctx.strokeStyle = '#5c4630';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
      }
      continue;
    }
    ctx.fillStyle = b.kind === 'villa' ? (b.floors > 1 ? '#efe6cb' : '#d8cfb4') : '#18251ec9';
    ctx.fillRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    if (b.kind === 'villa') {
      ctx.strokeStyle = '#5a503f';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
    }
  }
  ctx.strokeStyle = '#efb85caa';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(-bounds.x, -bounds.z, 2 * bounds.x, 2 * bounds.z);
  ctx.setLineDash([]);
  ctx.strokeStyle = '#f7eed135';
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  for (let x = -400; x <= 400; x += 50) {
    ctx.moveTo(x, -287);
    ctx.lineTo(x, 287);
  }
  for (let z = -250; z <= 250; z += 50) {
    ctx.moveTo(-410, z);
    ctx.lineTo(410, z);
  }
  ctx.stroke();
}
cartography();
