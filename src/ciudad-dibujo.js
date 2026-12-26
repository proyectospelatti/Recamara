// Lo que la ciudad dibuja aparte del resto: paredes rotas, toldos y rejas (piezas), letreros, tizne e impactos (un solo
// dibujo con una lámina pintada al cargar), columnas de humo con fuego, y los objetos de Blender del istmo.
import * as T from 'three';
import { calcos, humos, library, seeded } from './map.js';
import { LoteLib, abrirGrupo, abrirCalcos } from './props-liberation-mallas.js';
import base from './liberation/base.bin';
import costa from './liberation/costa.bin';
import urbe from './liberation/ciudad.bin';
import campo from './liberation/campo.bin';
import lamina from './liberation/calcos.webp';
const { sin, cos, abs, min, max, PI, floor, hypot } = Math;

// ---------- Piezas ----------
// Devuelve true si la pieza era de las de acá. face/box/rod: las del armador de casas (world.js).
export function pieza(p, { face, box, rod }) {
  if (p.m === 'cuna') {
    const [ax, az] = p.A, [bx, bz] = p.B, l = hypot(bx - ax, bz - az) || 1,
      nx = (-(bz - az) / l) * (p.t / 2), nz = ((bx - ax) / l) * (p.t / 2),
      P = (x, y, z, s) => [x + nx * s, y, z + nz * s],
      [a0, a1, b0, b1] = p.dn ? [p.ha, p.y0, p.hb, p.y0] : [p.y0, p.ha, p.y0, p.hb],
      ladrillo = 0xa8674a,
      // Del lado de adentro sigue la pintura del ambiente.
      adentro = p.rev && (p.I[0] - ax) * nx + (p.I[1] - az) * nz > 0 ? 1 : -1,
      cara = (s) => (p.rev && s === adentro ? [1, p.rev[0]] : [p.mm, p.c]);
    face(P(ax, a0, az, 1), P(bx, b0, bz, 1), P(bx, b1, bz, 1), P(ax, a1, az, 1), ...cara(1));
    face(P(bx, b0, bz, -1), P(ax, a0, az, -1), P(ax, a1, az, -1), P(bx, b1, bz, -1), ...cara(-1));
    if (p.dn) face(P(ax, a0, az, -1), P(bx, b0, bz, -1), P(bx, b0, bz, 1), P(ax, a0, az, 1), 3, ladrillo);
    else face(P(ax, a1, az, 1), P(bx, b1, bz, 1), P(bx, b1, bz, -1), P(ax, a1, az, -1), 3, ladrillo);
    face(P(ax, a0, az, -1), P(ax, a0, az, 1), P(ax, a1, az, 1), P(ax, a1, az, -1), 3, ladrillo), face(P(bx, b0, bz, 1), P(bx, b0, bz, -1), P(bx, b1, bz, -1), P(bx, b1, bz, 1), 3, ladrillo);
    return true;
  }
  if (p.m === 'tabla') {
    const [ax, az] = p.A, [bx, bz] = p.B, l = hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * p.t, nz = ((bx - ax) / l) * p.t, h = p.h / 2;
    const Q = (s) => [[ax + nx * s, p.ya - h, az + nz * s], [bx + nx * s, p.yb - h, bz + nz * s], [bx + nx * s, p.yb + h, bz + nz * s], [ax + nx * s, p.ya + h, az + nz * s]], F = Q(1), B = Q(-1);
    face(F[0], F[1], F[2], F[3], 5, p.c), face(B[1], B[0], B[3], B[2], 5, p.c), face(F[3], F[2], B[2], B[3], 5, p.c), face(B[0], B[1], F[1], F[0], 5, p.c);
    return true;
  }
  if (p.m === 'baranda' || p.m === 'reja') {
    const largo = p.w > p.d, L = max(p.w, p.d), reja = p.m === 'reja', n = max(2, Math.round(L / (reja ? 0.13 : 0.16)));
    const at = (q, y) => [p.x + (largo ? q : 0), p.y + y, p.z + (largo ? 0 : q)];
    for (const y of reja ? [0.04, p.h * 0.5, p.h - 0.04] : [0.08, p.h - 0.02]) rod(at(-L / 2, y), at(L / 2, y), y > 0.5 && !reja ? 0.026 : 0.018, y > 0.5 && !reja ? 0.026 : 0.018, p.c, 0, 5);
    for (let i = 0; i <= n; i++) rod(at(-L / 2 + (i * L) / n, 0), at(-L / 2 + (i * L) / n, p.h), i % n ? 0.009 : 0.02, i % n ? 0.009 : 0.02, p.c, 0, 4);
    return true;
  }
  if (p.m === 'toldo') {
    // Lona con caída, festón y dos caños; está rasgada en una punta.
    const y = p.y, b = p.baja, n = 6, k = (a, c, t) => a + (c - a) * t;
    for (let i = 0; i < n; i++) {
      const t = i / n, u = (i + 1) / n, comba = (v) => 0.07 * sin(v * PI), corte = i === n - 1 ? 0.45 : 0,
        P = (v, w, dy) => [k(k(p.A[0], p.B[0], v), k(p.D[0], p.C[0], v), w), y - b * w - comba(v) * w + dy, k(k(p.A[1], p.B[1], v), k(p.D[1], p.C[1], v), w)],
        c = i % 2 ? 0xd8cfba : p.c;
      face(P(t, 0, 0), P(t, 1, 0), P(u, 1 - corte, 0), P(u, 0, 0), 22, c), face(P(u, 0, -0.01), P(u, 1 - corte, -0.01), P(t, 1, -0.01), P(t, 0, -0.01), 22, c);
      if (!corte) face(P(t, 1, -0.22), P(u, 1, -0.18), P(u, 1, 0), P(t, 1, 0), 22, c), face(P(u, 1, -0.18), P(t, 1, -0.22), P(t, 1, 0), P(u, 1, 0), 22, c);
    }
    for (const [q, r] of [[p.A, p.D], [p.B, p.C]]) rod([q[0], y - 0.5, q[1]], [r[0], y - b, r[1]], 0.014, 0.014, 0x3a3f41, 0, 5);
    rod([p.D[0], y - b, p.D[1]], [p.C[0], y - b, p.C[1]], 0.016, 0.016, 0x3a3f41, 0, 5);
    return true;
  }
  if (p.m === 'punta') {
    rod([p.x, p.y, p.z], [p.x, p.y + p.h, p.z], p.r * 1.25, 0.05, p.c, 14, 8);
    rod([p.x, p.y + p.h - 0.1, p.z], [p.x, p.y + p.h + 1.1, p.z], 0.035, 0.03, 0x3a3f41, 0, 5), rod([p.x - 0.3, p.y + p.h + 0.75, p.z], [p.x + 0.3, p.y + p.h + 0.75, p.z], 0.03, 0.03, 0x3a3f41, 0, 5);
    return true;
  }
  if (p.m === 'monton') {
    const at = (i, j) => {
      const e = sin(i * 12.9 + j * 78.2 + p.x) * 43758.5, r = e - floor(e), y = p.g[i * (p.nz + 1) + j];
      return [p.x + (i / p.nx - 0.5) * p.w + (y ? (r - 0.5) * 0.22 : 0), y ? p.y + y + (r - 0.5) * 0.16 : p.y - 0.12, p.z + (j / p.nz - 0.5) * p.d + (y ? (0.5 - r) * 0.22 : 0)];
    };
    for (let i = 0; i < p.nx; i++) for (let j = 0; j < p.nz; j++) {
      const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], e = abs(sin(i * 3.7 + j * 5.3 + p.z)), c = e > 0.72 ? 0xa07a64 : e > 0.35 ? 0x9b9488 : 0x8a8478;
      if (q.every((v) => v[1] < p.y - 0.1)) continue;
      face(q[0], q[1], q[2], null, 3, c), face(q[0], q[2], q[3], null, 3, c);
    }
    return true;
  }
  if (p.rugoso) {
    // Bloque de derrumbe: la tapa va torcida para que no parezca un cajón.
    const e = (k) => 0.05 * sin(p.x * 7 + k * 2.3 + p.z * 3), X = [p.x - p.w / 2, p.x + p.w / 2], Z = [p.z - p.d / 2, p.z + p.d / 2], y = p.y, H = p.y + p.h,
      A = [X[0] + e(1), H + e(2), Z[0] + e(3)], B = [X[1] + e(4), H + e(5), Z[0] + e(6)], C = [X[1] + e(7), H + e(8), Z[1] + e(9)], D = [X[0] + e(10), H + e(11), Z[1] + e(12)],
      a = [X[0], y, Z[0]], b = [X[1], y, Z[0]], c = [X[1], y, Z[1]], d = [X[0], y, Z[1]];
    face(D, C, B, A, 17, p.c), face(d, c, C, D, 3, p.c), face(b, a, A, B, 3, p.c), face(a, d, D, A, 3, p.c), face(c, b, B, C, 3, p.c);
    return true;
  }
  return false;
}

// ---------- Lámina ----------
// Letreros a la izquierda; manchas a la derecha. Todo en blanco y negro con transparencia, salvo los letreros.
const TEXTOS = ['MUNICIPALIDAD', 'BAR LA ESQUINA', 'FARMACIA', 'CINE AURORA', 'PANADERÍA', 'SERVICENTRO', 'GALERÍA', 'CLÍNICA', 'FERRETERÍA', 'COMISARÍA', 'DEPÓSITO', 'BOMBEROS', 'ESCUELA N.º 12', 'CORREO', 'TALLER', 'CARNICERÍA', 'LAVADERO', 'CLUB DE BOX', 'BIBLIOTECA'];
const LUGAR = {};
function pintar(lado) {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  const g = c.getContext('2d'), q = seeded(5150), S = lado / 1024;
  g.scale(S, S);
  // Letreros: 10 filas por 2 columnas de 270 x 50.
  TEXTOS.forEach((t, i) => {
    const x = (i % 2) * 272, y = floor(i / 2) * 51;
    LUGAR[t] = [x / 1024, y / 1024, 270 / 1024, 50 / 1024];
    g.save();
    g.beginPath(), g.rect(x, y, 270, 50), g.clip();
    g.font = '700 38px Narrow, "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center', g.textBaseline = 'middle';
    const w = g.measureText(t).width;
    g.translate(x + 135, y + 27), g.scale(min(1, 250 / w), 1);
    g.fillStyle = '#e4dcc4', g.fillText(t, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    // Despintado y tiros.
    for (let k = 0; k < 60; k++) g.globalAlpha = 0.3 + q() * 0.6, g.beginPath(), g.ellipse((q() - 0.5) * 290, (q() - 0.5) * 48, q() * 5 + 0.5, q() * 2 + 0.4, q() * 3, 0, 7), g.fill();
    g.restore();
  });
  const zona = (k, x, y, w, h, f) => {
    LUGAR[k] = [x / 1024, y / 1024, w / 1024, h / 1024];
    g.save(), g.beginPath(), g.rect(x, y, w, h), g.clip(), g.translate(x, y), f(w, h), g.restore();
  };
  // Tizne que sube desde una ventana.
  zona('tizne', 550, 0, 230, 250, (w, h) => {
    for (let i = 0; i < 460; i++) {
      const t = q() ** 1.5, x = w / 2 + (q() - 0.5) * w * (0.42 + t * 0.3), y = h - t * h * 0.92, r = 9 + q() * 26 * (0.5 + t), a = 0.085 * (1 - t) ** 0.8, e = g.createRadialGradient(x, y, 0, x, y, r);
      e.addColorStop(0, 'rgba(14,12,11,' + a + ')'), e.addColorStop(1, 'rgba(14,12,11,0)'), (g.fillStyle = e), g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
  // Estallido: mancha radial con lenguas y salpicado.
  zona('estallido', 784, 0, 240, 240, (w, h) => {
    const m = w / 2;
    for (let i = 0; i < 150; i++) {
      const a = q() * 6.283, l = m * (0.35 + q() * 0.62), x = m + cos(a) * l * 0.4, y = m + sin(a) * l * 0.4;
      g.save(), g.translate(x, y), g.rotate(a), g.scale(1, 0.16 + q() * 0.14);
      const e = g.createRadialGradient(0, 0, 0, 0, 0, l * 0.62);
      e.addColorStop(0, 'rgba(18,15,13,.2)'), e.addColorStop(1, 'rgba(18,15,13,0)'), (g.fillStyle = e), g.fillRect(-l, -l, 2 * l, 2 * l), g.restore();
    }
    for (let i = 0; i < 90; i++) { const a = q() * 6.283, l = m * (0.3 + 0.66 * q()); g.fillStyle = 'rgba(30,25,21,' + (0.25 + q() * 0.4) + ')', g.beginPath(), g.ellipse(m + cos(a) * l, m + sin(a) * l, 1 + q() * 3.4, 0.6 + q() * 1.2, a, 0, 7), g.fill(); }
  });
  // Alrededor de un boquete: hollín en lenguas hacia afuera, con el medio limpio (ahí está el agujero).
  zona('aro', 550, 500, 230, 230, (w, h) => {
    const m = w / 2;
    for (let i = 0; i < 150; i++) {
      const a = q() * 6.283, l = m * (0.2 + q() * 0.26), c = m * 0.62;
      g.save(), g.translate(m + cos(a) * c, m + sin(a) * c), g.rotate(a), g.scale(1, 0.3 + q() * 0.3);
      const e = g.createRadialGradient(0, 0, 0, 0, 0, l);
      e.addColorStop(0, 'rgba(20,17,15,.24)'), e.addColorStop(1, 'rgba(20,17,15,0)'), (g.fillStyle = e), g.fillRect(-l, -l, 2 * l, 2 * l), g.restore();
    }
    g.globalCompositeOperation = 'destination-out';
    const e = g.createRadialGradient(m, m, m * 0.4, m, m, m * 0.56);
    e.addColorStop(0, 'rgba(0,0,0,1)'), e.addColorStop(1, 'rgba(0,0,0,0)'), (g.fillStyle = e), g.fillRect(0, 0, w, h), g.globalCompositeOperation = 'source-over';
  });
  // Ráfaga en la pared: revoque saltado alrededor de cada agujero.
  zona('impactos', 550, 256, 230, 230, (w, h) => {
    const ang = -0.35;
    for (let i = 0; i < 19; i++) {
      const t = (i / 18 - 0.5) * w * 0.78, x = w / 2 + cos(ang) * t + (q() - 0.5) * 34, y = h / 2 + sin(ang) * t + (q() - 0.5) * 40, r = 5 + q() * 8;
      g.fillStyle = 'rgba(196,184,164,.92)', g.beginPath();
      for (let k = 0; k <= 9; k++) { const a = (k / 9) * 6.283, l = r * (0.7 + 0.6 * q()); k ? g.lineTo(x + cos(a) * l, y + sin(a) * l) : g.moveTo(x + cos(a) * l, y + sin(a) * l); }
      g.fill();
      g.strokeStyle = 'rgba(60,50,42,.5)', (g.lineWidth = 1.1), g.stroke();
      const e = g.createRadialGradient(x, y, 0, x, y, r * 0.5);
      e.addColorStop(0, 'rgba(16,13,11,.96)'), e.addColorStop(0.55, 'rgba(34,28,24,.85)'), e.addColorStop(1, 'rgba(60,50,42,0)'), (g.fillStyle = e), g.beginPath(), g.arc(x, y, r * 0.5, 0, 7), g.fill();
      if (q() < 0.4) { g.strokeStyle = 'rgba(40,34,29,.5)', (g.lineWidth = 0.8), g.beginPath(), g.moveTo(x, y); let a = q() * 6.28, X = x, Y = y; for (let k = 0; k < 5; k++) (a += (q() - 0.5) * 1.2), (X += cos(a) * 6), (Y += sin(a) * 6), g.lineTo(X, Y); g.stroke(); }
    }
  });
  // Mancha de aceite y hollín en la calzada.
  zona('mancha', 784, 256, 240, 240, (w, h) => {
    for (let i = 0; i < 120; i++) {
      const a = q() * 6.283, l = w * 0.3 * q() ** 0.6, x = w / 2 + cos(a) * l * 1.2, y = h / 2 + sin(a) * l, r = 10 + q() * 32, e = g.createRadialGradient(x, y, 0, x, y, r);
      e.addColorStop(0, 'rgba(12,12,13,.13)'), e.addColorStop(1, 'rgba(12,12,13,0)'), (g.fillStyle = e), g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace, (t.anisotropy = 4);
  return t;
}
function pegar(scene, skin, celular) {
  const mat = skin(new T.MeshLambertMaterial({ map: pintar(celular ? 1024 : 2048), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'calcos');
  // Por barrio, para no dibujar los que quedan a la espalda.
  const barrios = new Map();
  for (const c of calcos) {
    const k = floor((c.x + 200) / 60) * 10 + floor((c.z + 200) / 70);
    barrios.has(k) ? barrios.get(k).push(c) : barrios.set(k, [c]);
  }
  for (const l of barrios.values()) {
    const pos = [], nor = [], uv = [], ix = [];
    for (const { k, x, y, z, w, h, yaw, piso } of l) {
      const r = LUGAR[k];
      if (!r) continue;
      const i = pos.length / 3, c = cos(yaw), s = sin(yaw);
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        if (piso) pos.push(x + a * w * c + b * h * s, y, z - a * w * s + b * h * c), nor.push(0, 1, 0);
        else pos.push(x + a * w * c, y + b * h, z - a * w * s), nor.push(s, 0, c);
        uv.push(r[0] + (a + 0.5) * r[2], 1 - (r[1] + (0.5 - b) * r[3]));
      }
      piso ? ix.push(i, i + 2, i + 1, i, i + 3, i + 2) : ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)), g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)), g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)), g.setIndex(ix);
    const m = new T.Mesh(g, mat);
    m.receiveShadow = true, (m.renderOrder = 6), (m.userData.fixed = true);
    scene.add(m);
  }
}

// ---------- Humo y fuego ----------
// Bocanadas que suben, se abren y se inclinan con el viento. Un solo dibujo para todos los focos.
function humareda(scene, celular) {
  const POR = celular ? 9 : 16, n = humos.length * POR + humos.filter((h) => h.fuego).length * 5,
    foco = new Float32Array(n * 4), dato = new Float32Array(n * 4), q = seeded(909);
  let i = 0;
  for (const h of humos) {
    for (let k = 0; k < POR; k++, i++) foco.set([h.x, h.y, h.z, h.s], i * 4), dato.set([k / POR, q(), q(), 0], i * 4);
    if (h.fuego) for (let k = 0; k < 5; k++, i++) foco.set([h.x + (q() - 0.5) * 0.5 * h.s, h.y - 0.1, h.z + (q() - 0.5) * 0.5 * h.s, h.s], i * 4), dato.set([k / 5, q(), q(), 1], i * 4);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)), g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aFoco', new T.InstancedBufferAttribute(foco, 4)), g.setAttribute('aDato', new T.InstancedBufferAttribute(dato, 4)), (g.instanceCount = n);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: { t: { value: 0 }, bruma: { value: new T.Color(0xb9b7ae) } },
    vertexShader: `uniform float t;attribute vec4 aFoco;attribute vec4 aDato;varying vec2 u;varying vec4 v;varying float far;
      void main(){u=position.xy;float s=aFoco.w,f=aDato.w;
        float vida=fract(aDato.x+t*mix(.05/sqrt(max(s,.6)),1.5,f)*(.8+.4*aDato.y));
        vec3 p=aFoco.xyz;float r;
        if(f>.5){r=s*.42*(1.-vida*.75);p.y+=vida*s*.95;p.x+=sin(t*7.+aDato.y*40.)*.05*s;}
        else{float alto=vida*s*13.;p.y+=alto+.3*s;p.x+=alto*.42+sin(aDato.y*30.+vida*7.)*s*.5;p.z+=alto*.2+cos(aDato.z*30.+vida*6.)*s*.45;r=s*(.45+vida*3.);}
        float a=aDato.y*6.28+(f>.5?0.:vida*1.6)*(aDato.z>.5?1.:-1.);mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a));
        vec4 m=viewMatrix*vec4(p,1.);far=-m.z;m.xy+=(f>.5?position.xy*vec2(.62,1.25):R*position.xy)*r;
        v=vec4(vida,f,aDato.y,smoothstep(0.,.12,vida)*(1.-smoothstep(.45,1.,vida)));gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform vec3 bruma;varying vec2 u;varying vec4 v;varying float far;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){float d=length(u),z=n(u*2.3+v.z*31.)*.65+n(u*5.+v.z*17.)*.35;
        if(v.y>.5){float k=smoothstep(1.,.1,length(u*vec2(1.25,1.)+vec2((z-.5)*.7,.25)))*v.w*1.5;vec3 c=mix(vec3(1.5,.32,.05),vec3(1.7,1.05,.42),smoothstep(.35,.9,k));gl_FragColor=vec4(c,k);}
        else{float a=smoothstep(1.,.25,d+(z-.5)*.75)*v.w*.5;vec3 c=mix(vec3(.055,.05,.047),vec3(.2,.19,.18),v.x*.8+z*.2);c*=.8+.4*smoothstep(-.6,.8,u.y);
          c=mix(c,bruma,1.-exp(-far*far*.0000085));gl_FragColor=vec4(c,a);}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;if(v.y>.5)gl_FragColor.a*=.25;
      }`,
  });
  const m = new T.Mesh(g, mat);
  m.frustumCulled = false, (m.renderOrder = 9);
  scene.add(m);
  return mat.uniforms.t;
}

export function vestir(scene, { skin, celular }) {
  for (const g of [base, costa, urbe, campo]) abrirGrupo(g);
  abrirCalcos(new Blob([lamina], { type: 'image/webp' }));
  const lote = new LoteLib(scene, library, { alcance: celular ? 0.62 : 1, sombras: celular ? 1 : 2 });
  pegar(scene, skin, celular);
  const reloj = humareda(scene, celular);
  // Lo aplastado no existe acá (no hay vehículos), así que alcanza con mover el humo y elegir niveles.
  return {
    update(t, ojo) {
      reloj.value = t % 3600;
      lote.actualizar(ojo);
    },
    setTier(q) {
      lote.alcance = [0.45, 0.62, 0.85, 1][q] * (celular ? 0.8 : 1);
      lote.ultima.x = 1e9;
    },
  };
}
