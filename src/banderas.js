// Banderas de tela. Cada una es una malla de partículas con peso, tomada de la driza, y un viento que cambia de
// fuerza y de rumbo: con poco viento cuelga y se pliega, con una ráfaga se estira y flamea. Mientras se toma un
// punto se arría la que está y se iza la del otro bando. Las explosiones la sacuden y las balas la agujerean.
import { carga } from './alivio.js';
import * as T from 'three';

const { sin, cos, min, max, abs, sqrt, floor, PI, random } = Math,
  sat = (x) => max(0, min(1, x)),
  ease = (x) => ((x = sat(x)), x * x * (3 - 2 * x));

// ---------- Viento ----------
// Ruido suave de una sola variable: entre 0 y 1.
const hash = (i) => {
  const s = sin(i * 127.1 + 311.7) * 43758.5453;
  return s - floor(s);
};
const drift = (x) => {
  const i = floor(x);
  return hash(i) + (hash(i + 1) - hash(i)) * ease(x - i);
};
// Fuerza (m/s) y rumbo del viento. Calmas de unos segundos, viento parejo y ráfagas que entran rápido y aflojan de a poco.
export function windAt(t, out = {}) {
  const lull = ease((drift(t * 0.071 + 7) - 0.18) / 0.4),
    beat = t / 9.5,
    k = beat - floor(beat),
    gust = hash(floor(beat) + 40) * ease(k / 0.13) * (1 - ease((k - 0.2) / 0.62));
  out.speed = 1.6 + 4.2 * lull + 5.6 * gust * (0.45 + 0.55 * lull) + 0.9 * (drift(t * 0.9) - 0.5);
  out.turn = 0.9 * (drift(t * 0.045 + 3) - 0.5) + 0.35 * (drift(t * 0.31 + 90) - 0.5) + 0.25 * gust;
  return out;
}

// ---------- Tela ----------
// Partículas de una grilla de nu × nv; la columna 0 va cosida a la driza. Coordenadas del mapa, en metros.
export class Cloth {
  constructor(w, h, nu, nv) {
    Object.assign(this, { w, h, nu, nv, n: nu * nv, furl: 1, swirl: 0 });
    const n = this.n;
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3); // posición anterior
    this.nor = new Float32Array(n * 3);
    this.fold = new Float32Array(n);
    this.v = new Float32Array(n * 3);
    const a = [],
      rest = [],
      stiff = [],
      dx = w / (nu - 1),
      dy = h / (nv - 1),
      link = (i, j, l, k) => (a.push(i, j), rest.push(l), stiff.push(k));
    const at = (i, j) => j * nu + i;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        if (i + 1 < nu) link(at(i, j), at(i + 1, j), dx, 1);
        if (j + 1 < nv && i) link(at(i, j), at(i, j + 1), dy, 1);
        if (i + 1 < nu && j + 1 < nv) link(at(i, j), at(i + 1, j + 1), sqrt(dx * dx + dy * dy), 0.55), link(at(i + 1, j), at(i, j + 1), sqrt(dx * dx + dy * dy), 0.55);
        // Contra el doblez: poca, es tela.
        if (i + 2 < nu) link(at(i, j), at(i + 2, j), dx * 2, 0.05);
        if (j + 2 < nv && i) link(at(i, j), at(i, j + 2), dy * 2, 0.05);
      }
    this.link = new Uint16Array(a);
    this.rest = new Float32Array(rest);
    this.stiff = new Float32Array(stiff);
  }
  // Acomodarla de entrada, ya abierta hacia (dx, dz).
  lay(x, top, z, dx, dz) {
    const { nu, nv, w, h, p, q } = this;
    for (let j = 0, k = 0; j < nv; j++)
      for (let i = 0; i < nu; i++, k += 3) {
        const u = i / (nu - 1);
        p[k] = x + dx * u * w * 0.9;
        p[k + 1] = top - (j / (nv - 1)) * h - u * u * 0.5;
        p[k + 2] = z + dz * u * w * 0.9;
      }
    q.set(p);
    this.v.fill(0);
    this.shade();
  }
  // Un paso. (x, z) y top: dónde está tomada; (wx, wz): viento; swirl avanza con él y mueve los remolinos.
  step(dt, x, top, z, wx, wz, pole) {
    const { nu, nv, n, p, q, v, nor, link, rest, stiff, furl, w, h } = this,
      speed = sqrt(wx * wx + wz * wz) || 1e-6,
      ax = wx / speed,
      az = wz / speed,
      size = h * (0.12 + 0.88 * furl);
    this.swirl += speed * 0.72 * dt;
    const s = this.swirl,
      calm = Math.exp(-0.16 * dt),
      drag = 4.3 * dt; // aire contra una tela de 150 g/m²
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const u = i % nu;
      if (!u) continue;
      const along = (u / (nu - 1)) * w,
        y = p[k + 1];
      // Remolinos que nacen en el mástil y bajan por la tela con el viento.
      const a1 = 2.35 * (along - s) + y * 1.1,
        a2 = 4.6 * (along - s * 1.13) - y * 2.3 + 1.7,
        a3 = 8.3 * (along - s * 0.94) + y * 3.9,
        side = speed * (0.05 + 0.3 * min(1, along)) * (0.62 * sin(a1) + 0.42 * sin(a2) * (0.6 + 0.4 * sin(s * 0.7)) + 0.24 * sin(a3)),
        lift = speed * 0.16 * sin(a2 * 0.7 + 2);
      const rx = wx - az * side - v[k],
        ry = lift - v[k + 1],
        rz = wz + ax * side - v[k + 2],
        nx = nor[k],
        ny = nor[k + 1],
        nz = nor[k + 2],
        face = rx * nx + ry * ny + rz * nz,
        push = face * min(0.9, drag * abs(face)),
        rub = min(0.5, 0.05 * speed * dt);
      v[k] = (v[k] + nx * push + rx * rub) * calm;
      v[k + 1] = (v[k + 1] + ny * push + ry * rub * 0.4 - 9.81 * dt) * calm;
      v[k + 2] = (v[k + 2] + nz * push + rz * rub) * calm;
      q[k] = p[k];
      q[k + 1] = p[k + 1];
      q[k + 2] = p[k + 2];
      p[k] += v[k] * dt;
      p[k + 1] += v[k + 1] * dt;
      p[k + 2] += v[k + 2] * dt;
    }
    // El borde de la driza: firme arriba y abajo, con algo de panza en el medio.
    for (let j = 0; j < nv; j++) {
      const k = j * nu * 3,
        r = j / (nv - 1),
        sag = 0.012 * speed * 4 * r * (1 - r);
      q[k] = p[k];
      q[k + 1] = p[k + 1];
      q[k + 2] = p[k + 2];
      p[k] = x + ax * min(0.12, sag);
      p[k + 1] = top - r * size;
      p[k + 2] = z + az * min(0.12, sag);
    }
    for (let it = 0; it < 2; it++)
      for (let c = 0, m = rest.length; c < m; c++) {
        const ia = link[c * 2],
          ib = link[c * 2 + 1],
          a = ia * 3,
          b = ib * 3,
          fa = ia % nu ? 1 : 0,
          fb = ib % nu ? 1 : 0;
        if (!(fa + fb)) continue;
        const dx = p[b] - p[a],
          dy = p[b + 1] - p[a + 1],
          dz = p[b + 2] - p[a + 2],
          l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
          g = ((l - rest[c] * furl) / l / (fa + fb)) * stiff[c];
        if (fa) (p[a] += dx * g), (p[a + 1] += dy * g), (p[a + 2] += dz * g);
        if (fb) (p[b] -= dx * g), (p[b + 1] -= dy * g), (p[b + 2] -= dz * g);
      }
    // La tela no se estira: nadie queda más lejos de su punto de agarre que lo que mide.
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const u = i % nu;
      if (!u) continue;
      const e = (i - u) * 3,
        far = (u / (nu - 1)) * w * furl * 1.01;
      let dx = p[k] - p[e],
        dy = p[k + 1] - p[e + 1],
        dz = p[k + 2] - p[e + 2];
      const l = dx * dx + dy * dy + dz * dz;
      if (l > far * far) {
        const g = far / sqrt(l);
        p[k] = p[e] + dx * g;
        p[k + 1] = p[e + 1] + dy * g;
        p[k + 2] = p[e + 2] + dz * g;
      }
      // El mástil está ahí: la tela lo rodea.
      dx = p[k] - pole.x;
      dz = p[k + 2] - pole.z;
      const d = dx * dx + dz * dz;
      if (d < pole.r * pole.r) {
        const g = pole.r / (sqrt(d) || 1e-6);
        p[k] = pole.x + dx * g;
        p[k + 2] = pole.z + dz * g;
      }
      v[k] = (p[k] - q[k]) / dt;
      v[k + 1] = (p[k + 1] - q[k + 1]) / dt;
      v[k + 2] = (p[k + 2] - q[k + 2]) / dt;
    }
    this.shade();
  }
  // Normales y pliegues (cuánto se hunde cada punto respecto de los vecinos), de la misma grilla.
  shade() {
    const { nu, nv, p, nor, fold } = this;
    for (let j = 0, i = 0; j < nv; j++)
      for (let u = 0; u < nu; u++, i++) {
        const l = (u ? i - 1 : i) * 3,
          r = (u < nu - 1 ? i + 1 : i) * 3,
          t = (j ? i - nu : i) * 3,
          b = (j < nv - 1 ? i + nu : i) * 3,
          ax = p[r] - p[l],
          ay = p[r + 1] - p[l + 1],
          az = p[r + 2] - p[l + 2],
          bx = p[t] - p[b],
          by = p[t + 1] - p[b + 1],
          bz = p[t + 2] - p[b + 2];
        let x = ay * bz - az * by,
          y = az * bx - ax * bz,
          z = ax * by - ay * bx;
        const s = 1 / (sqrt(x * x + y * y + z * z) || 1e-6),
          k = i * 3;
        nor[k] = x *= s;
        nor[k + 1] = y *= s;
        nor[k + 2] = z *= s;
        const inside = u && u < nu - 1;
        fold[i] = inside ? ((p[l] + p[r]) / 2 - p[k]) * x + ((p[l + 1] + p[r + 1]) / 2 - p[k + 1]) * y + ((p[l + 2] + p[r + 2]) / 2 - p[k + 2]) * z : 0;
      }
  }
  // Golpe de aire desde (x, y, z): lo que está cerca sale más rápido.
  blow(x, y, z, power, reach) {
    const { p, v, n, nu } = this;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (!(i % nu)) continue;
      const dx = p[k] - x,
        dy = p[k + 1] - y,
        dz = p[k + 2] - z,
        d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
      if (d > reach) continue;
      const g = (power * (1 - d / reach) ** 2) / d;
      v[k] += dx * g;
      v[k + 1] += dy * g;
      v[k + 2] += dz * g;
    }
  }
  // Por dónde la cruza una bala que va de a hasta b: { u, v } sobre la tela, o null.
  pierce(a, b) {
    const { nu, nv, p } = this,
      dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const tri = (i, j, k) => {
      const ax = p[i * 3],
        ay = p[i * 3 + 1],
        az = p[i * 3 + 2],
        ex = p[j * 3] - ax,
        ey = p[j * 3 + 1] - ay,
        ez = p[j * 3 + 2] - az,
        fx = p[k * 3] - ax,
        fy = p[k * 3 + 1] - ay,
        fz = p[k * 3 + 2] - az,
        hx = dy * fz - dz * fy,
        hy = dz * fx - dx * fz,
        hz = dx * fy - dy * fx,
        det = ex * hx + ey * hy + ez * hz;
      if (abs(det) < 1e-9) return null;
      const sx = a.x - ax,
        sy = a.y - ay,
        sz = a.z - az,
        u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) return null;
      const qx = sy * ez - sz * ey,
        qy = sz * ex - sx * ez,
        qz = sx * ey - sy * ex,
        v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) return null;
      const t = (fx * qx + fy * qy + fz * qz) / det;
      return t >= 0 && t <= 1 ? [u, v] : null;
    };
    for (let j = 0; j < nv - 1; j++)
      for (let i = 0; i < nu - 1; i++) {
        const k = j * nu + i;
        let h = tri(k, k + 1, k + nu);
        if (h) return { u: (i + h[0]) / (nu - 1), v: (j + h[1]) / (nv - 1) };
        h = tri(k + nu + 1, k + nu, k + 1);
        if (h) return { u: (i + 1 - h[0]) / (nu - 1), v: (j + 1 - h[1]) / (nv - 1) };
      }
    return null;
  }
}

// ---------- Dibujo de cada bandera ----------
// Arriba el frente y abajo el dorso, con la letra dada vuelta: se lee bien de los dos lados.
const DYE = [
  { field: '#d8d0b8', dark: '#3c4440', ink: '#2c3330' }, // de nadie
  { field: '#1d6fc4', dark: '#0e2f5c', ink: '#f1efe6' },
  { field: '#e58519', dark: '#3a2413', ink: '#fbf4e4' },
];
const PW = 512,
  PH = 320;
function art(c, side, letter, y) {
  const { field, dark, ink } = DYE[side + 1];
  c.save();
  c.beginPath(), c.rect(0, y, PW, PH), c.clip();
  c.translate(0, y);
  c.fillStyle = field;
  c.fillRect(0, 0, PW, PH);
  if (side === 0) {
    // Franja oscura abajo y tres galones contra el mástil.
    c.fillStyle = dark;
    c.fillRect(0, PH - 62, PW, 62);
    c.fillStyle = ink;
    c.fillRect(0, PH - 72, PW, 7);
    for (let i = 0; i < 3; i++) {
      const x = 44 + i * 34;
      c.beginPath(), c.moveTo(x, 62), c.lineTo(x + 46, 124), c.lineTo(x, 186), c.lineTo(x + 19, 186), c.lineTo(x + 65, 124), c.lineTo(x + 19, 62), c.closePath(), c.fill();
    }
  } else if (side === 1) {
    // Cuña oscura desde el mástil, con filo claro.
    c.fillStyle = ink;
    c.beginPath(), c.moveTo(0, 0), c.lineTo(34, 0), c.lineTo(206, PH / 2), c.lineTo(34, PH), c.lineTo(0, PH), c.closePath(), c.fill();
    c.fillStyle = dark;
    c.beginPath(), c.moveTo(0, 0), c.lineTo(8, 0), c.lineTo(182, PH / 2), c.lineTo(8, PH), c.lineTo(0, PH), c.closePath(), c.fill();
    c.fillStyle = field;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        r = i % 2 ? 13 : 36;
      c.lineTo(68 + cos(a) * r, PH / 2 + sin(a) * r);
    }
    c.closePath(), c.fill();
  } else {
    c.fillStyle = dark;
    c.fillRect(0, 26, PW, 13), c.fillRect(0, PH - 39, PW, 13);
  }
  const cx = side < 0 ? PW / 2 : 338,
    cy = side === 0 ? 128 : PH / 2;
  c.save();
  c.translate(cx, cy);
  if (y) c.scale(-1, 1);
  c.font = '800 ' + (side === 0 ? 196 : 218) + 'px Narrow, "Arial Narrow", sans-serif';
  c.textAlign = 'center', c.textBaseline = 'middle';
  c.lineWidth = 15, c.lineJoin = 'round', c.strokeStyle = side < 0 ? '#ece6d2' : dark;
  c.strokeText(letter, 0, 10);
  c.fillStyle = ink;
  c.fillText(letter, 0, 10);
  c.restore();
  c.restore();
}
// Bandera de los Estados Unidos y de Rusia, las de los mástiles de las bases en la costa.
function nation(c, us, y) {
  c.save();
  c.translate(0, y);
  if (us) {
    for (let i = 0; i < 13; i++) (c.fillStyle = i % 2 ? '#ece8dc' : '#a3202f'), c.fillRect(0, (i * PH) / 13, PW, PH / 13 + 1);
    c.fillStyle = '#20305a', c.fillRect(0, 0, PW * 0.4, (PH * 7) / 13);
    c.fillStyle = '#ece8dc';
    for (let r = 0; r < 9; r++)
      for (let k = 0; k < (r % 2 ? 5 : 6); k++) {
        const x = PW * 0.4 * ((k + (r % 2 ? 1 : 0.5)) / 6),
          v = ((PH * 7) / 13) * ((r + 1) / 10);
        c.beginPath();
        for (let q = 0; q < 10; q++) {
          const a = (q * PI) / 5 - PI / 2,
            s = q % 2 ? 2.7 : 7;
          c.lineTo(x + cos(a) * s, v + sin(a) * s);
        }
        c.fill();
      }
  } else ['#e9e7e0', '#25479a', '#b8302c'].forEach((k, i) => ((c.fillStyle = k), c.fillRect(0, (i * PH) / 3, PW, PH / 3 + 1)));
  c.restore();
}
// Uso: costuras, dobladillo, ojales, desteñido y mugre. Y el borde de afuera deshilachado.
function wear(c, y, seed) {
  let s = seed * 7919 + 17;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), (s >>> 8) / 16777216);
  c.save();
  c.beginPath(), c.rect(0, y, PW, PH), c.clip();
  c.translate(0, y);
  let g = c.createLinearGradient(PW * 0.55, 0, PW, 0);
  g.addColorStop(0, 'rgba(255,246,222,0)'), g.addColorStop(1, 'rgba(255,246,222,.2)');
  c.fillStyle = g, c.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * PW,
      v = rnd() * PH,
      r = 14 + rnd() * 62;
    g = c.createRadialGradient(x, v, 0, x, v, r);
    g.addColorStop(0, i % 3 ? 'rgba(46,38,26,.11)' : 'rgba(255,250,235,.09)'), g.addColorStop(1, 'rgba(46,38,26,0)');
    c.fillStyle = g, c.fillRect(x - r, v - r, r * 2, r * 2);
  }
  // Refuerzo de lona del lado del mástil, con sus dos ojales, y dobladillos cosidos.
  c.fillStyle = 'rgba(226,218,196,.92)', c.fillRect(0, 0, 17, PH);
  c.fillStyle = 'rgba(0,0,0,.2)';
  c.fillRect(17, 0, 2, PH), c.fillRect(0, 9, PW, 1.5), c.fillRect(0, PH - 10, PW, 1.5), c.fillRect(PW - 22, 0, 1.5, PH), c.fillRect(PW - 28, 0, 1.5, PH);
  for (const v of [14, PH - 14]) {
    c.fillStyle = '#7d6a3a', c.beginPath(), c.arc(9, v, 6.5, 0, 7), c.fill();
    c.fillStyle = '#1c1812', c.beginPath(), c.arc(9, v, 3, 0, 7), c.fill();
  }
  // Paños cosidos.
  c.fillStyle = 'rgba(0,0,0,.1)';
  for (const v of [PH / 3, (PH * 2) / 3]) c.fillRect(17, v, PW, 1.5);
  c.restore();
}
function fray(c, seed) {
  let s = seed * 104729 + 5;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), (s >>> 8) / 16777216);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  const bites = [];
  for (let v = 0; v < PH; v += 3 + rnd() * 5) bites.push([v, 1 + rnd() * 5 + (rnd() < 0.09 ? 8 + rnd() * 26 : 0)]);
  for (const y of [0, PH]) for (const [v, d] of bites) c.beginPath(), c.moveTo(PW + 1, y + v - 3), c.lineTo(PW - d, y + v), c.lineTo(PW + 1, y + v + 3), c.fill();
  c.restore();
}

const PARS = `
varying float vFold;varying vec2 vCloth;uniform sampler2D dye;uniform vec3 sunView;uniform vec3 sunColor;
`;
function clothMaterial(tex, light) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, side: T.DoubleSide, alphaTest: 0.5, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { dye: { value: tex }, sunView: light.view, sunColor: light.color });
    s.vertexShader = 'attribute float aFold;varying float vFold;varying vec2 vCloth;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFold=aFold;vCloth=uv;');
    s.fragmentShader =
      PARS +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      float face=gl_FrontFacing?1.:-1.;
      vec4 cloth=texture2D(dye,vec2(vCloth.x,clamp(vCloth.y,.004,.996)*.5+(gl_FrontFacing?.5:.0)));
      diffuseColor*=cloth;
      // Trama: solo de cerca, cuando un hilo ocupa más que un punto de la pantalla.
      vec2 yarn=vCloth*vec2(640.,400.);
      float near=1.-smoothstep(.25,.9,max(fwidth(yarn.x),fwidth(yarn.y)));
      diffuseColor.rgb*=1.+near*.13*(sin(yarn.x*6.2832)*sin(yarn.y*6.2832));
      // En el fondo de cada pliegue entra menos luz.
      float hollow=clamp(vFold*face*60.,-.6,1.);
      diffuseColor.rgb*=1.-.5*max(.0,hollow)+.14*max(.0,-hollow);
    `,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
      // A contraluz la tela deja pasar el sol, teñido de su color.
      float through=max(.0,-dot(normal,sunView));
      reflectedLight.directDiffuse+=diffuseColor.rgb*sunColor*through*(.115+.05*(1.-abs(hollow)));
    `,
        );
  };
  m.customProgramCacheKey = () => 'bandera';
  return m;
}
function clothShadow(tex) {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, alphaTest: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.dye = { value: tex };
    s.vertexShader = 'varying vec2 vCloth;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth=uv;');
    s.fragmentShader = 'varying vec2 vCloth;uniform sampler2D dye;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor*=texture2D(dye,vec2(vCloth.x,vCloth.y*.5+.5));');
  };
  m.customProgramCacheKey = () => 'sombra de bandera';
  return m;
}

// Mástil: base de cemento, caño que se afina, tope con bola, roldana, cornamusa y la driza de ida y vuelta.
function poleShape(H, rope) {
  const parts = [],
    add = (g, hex) => {
      const c = new T.Color(hex),
        n = g.attributes.position.count,
        a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute('color', new T.BufferAttribute(a, 3));
      g.deleteAttribute('uv');
      parts.push(g.index ? g.toNonIndexed() : g);
    };
  add(new T.CylinderGeometry(0.3, 0.4, 0.34, 10).translate(0, 0.02, 0), 0x8f8c82);
  add(new T.CylinderGeometry(0.15, 0.17, 0.07, 10).translate(0, 0.22, 0), 0x3b4042);
  for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(0.018, 0.018, 0.06, 6).translate(cos(i * PI * 0.5 + 0.6) * 0.13, 0.27, sin(i * PI * 0.5 + 0.6) * 0.13), 0x24282a);
  add(new T.CylinderGeometry(0.036, 0.072, H, 12, 1, true).translate(0, H / 2 + 0.2, 0), 0xb4b8b8);
  add(new T.CylinderGeometry(0.066, 0.075, 0.05, 12).translate(0, H * 0.36, 0), 0x7b8082);
  add(new T.CylinderGeometry(0.07, 0.05, 0.07, 12).translate(0, H + 0.22, 0), 0x63686a);
  add(new T.SphereGeometry(0.085, 14, 10).translate(0, H + 0.32, 0), 0xc39a3c);
  add(new T.CylinderGeometry(0.035, 0.035, 0.03, 10).rotateX(PI / 2).translate(rope, H + 0.12, 0), 0x3b4042);
  add(new T.CylinderGeometry(0.012, 0.012, 0.16, 6).translate(rope * 0.8, 1.35, 0), 0x3b4042);
  // Dos cabos de la driza y la vuelta que queda atada en la cornamusa.
  for (const s of [-0.018, 0.018]) add(new T.CylinderGeometry(0.0065, 0.0065, H - 1.2, 4, 1, true).translate(rope, H / 2 + 0.75, s), 0xd9d3c2);
  add(new T.TorusGeometry(0.05, 0.009, 5, 10).scale(1, 1.6, 1).translate(rope, 1.33, 0), 0xd9d3c2);
  const size = parts.reduce((a, g) => a + g.attributes.position.count * 3, 0),
    out = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const a = new Float32Array(size);
    let o = 0;
    for (const g of parts) a.set(g.attributes[k].array, o), (o += g.attributes[k].array.length);
    out.setAttribute(k, new T.BufferAttribute(a, 3));
  }
  return out;
}

const TALL = 7.6, // metros de mástil
  HIGH = 7.52, // borde de arriba, izada
  LOW = 3.5; // y arriada
// Qué bandera y a qué altura según cómo va la captura (de −1 a 1): la de nadie baja en la primera mitad y la del
// bando que toma el punto sube en la segunda. Sale solo del avance, así que quien entra tarde ve lo mismo.
export function hoist(progress) {
  const a = min(1, abs(progress));
  return a < 0.5 ? { side: -1, up: 1 - a * 2 } : { side: progress < 0 ? 0 : 1, up: a * 2 - 1 };
}

// spots: { x, y, z, letter } de cada punto; masts: { x, y, z, us } de los mástiles que ya tiene el mapa.
export function flags(scene, spots, { mobile = false, lightDir, color = 0xffdca4, turn = 0.9, masts = [] } = {}) {
  const light = { view: { value: new T.Vector3() }, color: { value: new T.Color(color).multiplyScalar(3.2) } },
    [NU, NV] = mobile ? [19, 11] : [27, 16],
    list = [],
    breeze = {},
    a = new T.Vector3(),
    ball = new T.Sphere(),
    frustum = new T.Frustum(),
    view = new T.Matrix4();
  const poles = poleShape(TALL, 0.1),
    steel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  const heading = (t) => {
    windAt(t, breeze);
    const h = turn + breeze.turn;
    breeze.x = cos(h) * breeze.speed;
    breeze.z = sin(h) * breeze.speed;
    return breeze;
  };
  const build = (spot, w, h, high) => {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.canvas.width = PW;
    ctx.canvas.height = PH * 2;
    const tex = new T.CanvasTexture(ctx.canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const cloth = new Cloth(w, h, NU, NV),
      geo = new T.BufferGeometry(),
      uv = [],
      ind = [];
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) uv.push(i / (NU - 1), 1 - j / (NV - 1));
    for (let j = 0; j < NV - 1; j++)
      for (let i = 0; i < NU - 1; i++) {
        const k = j * NU + i;
        ind.push(k, k + NU, k + 1, k + 1, k + NU, k + NU + 1);
      }
    geo.setIndex(ind);
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    for (const [k, arr, n] of [['position', cloth.p, 3], ['normal', cloth.nor, 3], ['aFold', cloth.fold, 1]]) geo.setAttribute(k, new T.BufferAttribute(arr, n).setUsage(T.DynamicDrawUsage));
    const mesh = new T.Mesh(geo, clothMaterial(tex, light));
    mesh.customDepthMaterial = clothShadow(tex);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const f = { spot, w, h, high, ctx, tex, cloth, mesh, side: null, up: 1, holes: 0, owed: 0, fresh: 0, dirty: false, wait: 0, pole: { x: spot.x, z: spot.z, r: 0.085 }, rx: spot.x + cos(turn) * 0.1, rz: spot.z + sin(turn) * 0.1 };
    cloth.swirl = random() * 40;
    list.push(f);
    return f;
  };
  const paint = (f, side) => {
    f.side = side;
    f.holes = 0;
    const { ctx, spot } = f,
      seed = (spot.letter?.charCodeAt(0) || (spot.us ? 3 : 5)) + side * 31;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, PW, PH * 2);
    for (const y of [0, PH]) {
      if (spot.letter) art(ctx, side, spot.letter, y);
      else nation(ctx, spot.us, y);
      wear(ctx, y, seed);
    }
    fray(ctx, seed);
    f.tex.needsUpdate = true;
  };
  for (const s of spots) {
    const pole = new T.Mesh(poles, steel);
    pole.position.set(s.x, s.y, s.z);
    pole.rotation.y = -turn;
    pole.castShadow = pole.receiveShadow = true;
    scene.add(pole);
    paint(build(s, 3, 1.88, HIGH), -1);
  }
  for (const s of masts) paint(build(s, 2.5, 1.45, 7.84), 0);
  {
    const b = heading(0);
    for (const f of list) f.cloth.lay(f.rx, f.spot.y + f.high, f.rz, b.x / b.speed, b.z / b.speed);
  }
  // Agujero de bala: borde chamuscado e irregular, en el frente y en el dorso.
  const pit = (f, u, v) => {
    const { ctx } = f,
      r = 3.4 + random() * 2.6;
    for (const y of [0, PH]) {
      const x = u * PW,
        z = y + v * PH;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(38,28,18,.55)';
      ctx.beginPath(), ctx.arc(x, z, r * 1.7, 0, 7), ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * PI * 2,
          l = r * (0.65 + 0.6 * hash(i + u * 91));
        ctx.lineTo(x + cos(q) * l, z + sin(q) * l);
      }
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    f.holes++;
    f.dirty = true;
  };
  let clock = 0;
  return {
    list,
    // points: { owner, progress } de cada punto (o nada, en el menú).
    update(t, dt, camera, points) {
      dt = min(dt, 0.1);
      clock += dt;
      light.view.value.copy(lightDir).transformDirection(camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      heading(clock);
      list.forEach((f, i) => {
        const { spot, cloth, mesh } = f,
          pt = spot.letter ? points?.[i] : null,
          goal = spot.letter ? hoist(pt ? pt.progress : 0) : { side: 0, up: 1 };
        // Lo que se tira de la driza por segundo: aunque el avance salte, la tela va de a poco.
        if (goal.side !== f.side) {
          f.up = max(0, f.up - dt * 1.3);
          if (f.up <= 0 || !f.seen) paint(f, goal.side), (f.up = f.seen ? 0 : goal.up);
        } else f.up += max(-dt * 1.3, min(dt * 1.3, goal.up - f.up));
        f.seen = true;
        cloth.furl = 0.1 + 0.9 * ease(f.up / 0.16);
        // Con el mapa ya corriendo y el arma disparando, la imagen se vuelve a subir de a tandas.
        f.wait -= dt;
        if (f.dirty && f.wait <= 0) (f.dirty = false), (f.wait = 0.12), (f.tex.needsUpdate = true);
        ball.center.set(spot.x, spot.y + 5.4, spot.z);
        ball.radius = 4.6;
        const far = camera.position.distanceTo(ball.center);
        mesh.visible = far < 620;
        // Fuera de la vista no se calcula, salvo que su sombra pueda verse.
        if (!mesh.visible || (far > 45 && !frustum.intersectsSphere(ball))) return void (f.owed = 0);
        f.owed = min(f.owed + dt, 0.1);
        const h = far < 70 ? 1 / 120 : 1 / 75;
        if (far > 70 && (f.skip = !f.skip)) return;
        // En un equipo justo, las que se ven chicas ondean con menos cálculo: de lejos no se distingue.
        if (carga.flojo && far > 45 && (f.turno = (f.turno + 1) % (far > 140 ? 6 : 3) || 0)) return void (f.owed = min(f.owed, 2 * h));
        const n = min(carga.flojo ? (far > 45 ? 2 : 6) : 12, floor(f.owed / h)),
          top = spot.y + LOW + (f.high - LOW) * f.up;
        for (let k = 0; k < n; k++) cloth.step(h, f.rx, top, f.rz, breeze.x, breeze.z, f.pole);
        f.owed -= n * h;
        if (!n) return;
        const { position, normal, aFold } = mesh.geometry.attributes;
        position.needsUpdate = normal.needsUpdate = aFold.needsUpdate = true;
      });
    },
    blast(x, y, z, size = 1) {
      for (const f of list) if ((x - f.spot.x) ** 2 + (z - f.spot.z) ** 2 < 900) f.cloth.blow(x, y, z, 34 * size, 26);
    },
    shot(from, to) {
      for (const f of list) {
        a.set(f.spot.x, f.spot.y + LOW + (f.high - LOW) * f.up - 0.9, f.spot.z);
        const dx = to.x - from.x,
          dy = to.y - from.y,
          dz = to.z - from.z,
          l = dx * dx + dy * dy + dz * dz,
          k = sat(((a.x - from.x) * dx + (a.y - from.y) * dy + (a.z - from.z) * dz) / (l || 1));
        if ((from.x + dx * k - a.x) ** 2 + (from.y + dy * k - a.y) ** 2 + (from.z + dz * k - a.z) ** 2 > 12) continue;
        const h = f.cloth.pierce(from, to);
        if (!h) continue;
        if (f.holes < 60) pit(f, h.u, h.v);
        // La tela acusa el golpe y vuelve.
        const q = f.cloth,
          m = sqrt(l) || 1;
        for (let i = 0; i < q.n; i++) {
          const du = ((i % q.nu) / (q.nu - 1) - h.u) * q.w,
            dv = (floor(i / q.nu) / (q.nv - 1) - h.v) * q.h,
            g = 5.5 * Math.exp(-(du * du + dv * dv) * 9) / m;
          q.v[i * 3] += dx * g;
          q.v[i * 3 + 1] += dy * g;
          q.v[i * 3 + 2] += dz * g;
        }
      }
    },
    // Partida nueva: banderas sin agujeros.
    renew() {
      for (const f of list) if (f.holes) paint(f, f.side);
    },
  };
}
