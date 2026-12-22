// Plancheta del terreno: relieve, caminos y casas. La comparten el radar, el mapa grande (hud.js) y
// la tableta de los vehículos (cabin.js).
import { height, bases, road, flank, outer, lanes, objects, desert, bounds } from './map.js';
// Medio ancho y medio alto, en metros. Sobra alrededor del campo para que el radar no se corte.
export const SHEET = { x: 530, z: 407 };
export const plate = document.createElement('canvas');
plate.width = 4 * SHEET.x;
plate.height = 4 * SHEET.z;
function cartography() {
  let ctx = plate.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 2 * SHEET.x, 2 * SHEET.z);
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
  ctx.strokeStyle = '#a59e80';
  for (let f of [2, -2, 1, -1, 0]) {
    ctx.lineWidth = f ? (f % 2 ? 2.25 : 1.9) : 4;
    ctx.beginPath();
    for (let x = -bases[1].x; x <= bases[1].x; x++) ctx.lineTo(x, !f ? road(x) : f % 2 ? flank(x, f) : outer(x, f / 2));
    ctx.stroke();
  }
  for (const l of lanes) {
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(l, -74);
    ctx.lineTo(l, 74);
    ctx.stroke();
  }
  for (let b of objects) {
    if (b.kind === 'adobe') {
      // Planta de la casa: gris si es ruina, clara si tiene techo, con la escalera marcada.
      ctx.fillStyle = b.variant === 9 ? '#2b2118' : b.variant === 0 ? '#8d7759' : b.variant === 2 ? '#f0dcb6' : '#dcc398';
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
