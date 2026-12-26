// Efectos de combate: fogonazos, trazadoras, impactos por material, humo, chispas,
// casquillos, marcas de bala y la explosión del 4×4. Todo en pocas llamadas de dibujo.
import * as T from 'three';
import { desert, coast, city, pavimento, height, ground as field, rooms, roadDistance, roofOf, roofTopAt, chimneyOf } from './map.js';
import { paved, roadNear } from './liberation/terreno.js';
import { kindOf, nearby } from './shared.js';
import { leavesOnRay } from './matorrales.js';
import { stir } from './matas.js';
import { surfaceAt, rockTop } from './collision.js';
import { landAt } from './cerros.js';
import { makeBlood } from './sangre.js';
import { touch } from './controls.js';
import * as audio from './sound.js';
import { makeBoom } from './boom.js';
import { Fogonazos } from './fogonazo.js';
import { Hojarasca } from './hojarasca.js';

const { random, min, max, sin, cos, abs, hypot, PI } = Math;
const rnd = (a, b) => a + random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---------- Atlas de 2×2: brillo, humo, estela, estrella ----------
function atlas() {
  const c = document.createElement('canvas'),
    S = 128;
  c.width = c.height = S * 2;
  const x = c.getContext('2d');
  // 0: brillo radial
  let g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,250,235,.85)');
  g.addColorStop(0.45, 'rgba(255,230,190,.28)');
  g.addColorStop(1, 'rgba(255,220,170,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  // 1: bocanada de humo con bordes irregulares
  x.save();
  x.translate(S, 0);
  let seed = 9;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const a = r() * PI * 2,
      d = r() * S * 0.2,
      cx = S / 2 + cos(a) * d,
      cy = S / 2 + sin(a) * d,
      rad = S * (0.14 + r() * 0.16);
    g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,.34)');
    g.addColorStop(0.6, 'rgba(255,255,255,.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  x.restore();
  // 2: estela (eje largo horizontal)
  x.save();
  x.translate(0, S);
  g = x.createLinearGradient(0, S / 2 - 10, 0, S / 2 + 10);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(4, S / 2 - 10, S - 8, 20);
  const fade = x.createLinearGradient(0, 0, S, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.25, 'rgba(0,0,0,0)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = fade;
  x.fillRect(0, 0, S, S);
  x.restore();
  // 3: estrella del fogonazo, cuatro pétalos desiguales y núcleo
  x.save();
  x.translate(S, S);
  x.translate(S / 2, S / 2);
  for (const [a, l, w] of [
    [0, 0.5, 0.09],
    [PI / 2, 0.36, 0.08],
    [PI, 0.44, 0.09],
    [-PI / 2, 0.3, 0.07],
    [PI / 4, 0.22, 0.05],
    [-3 * PI / 4, 0.25, 0.05],
  ]) {
    x.save();
    x.rotate(a);
    g = x.createLinearGradient(0, 0, S * l, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, -S * w);
    x.quadraticCurveTo(S * l * 0.5, -S * w * 0.5, S * l, 0);
    x.quadraticCurveTo(S * l * 0.5, S * w * 0.5, 0, S * w);
    x.fill();
    x.restore();
  }
  g = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(-S / 2, -S / 2, S, S);
  x.restore();
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const CANNON_SPEED = 400;
const GLOW = 0,
  SMOKE = 1,
  STREAK = 2,
  STAR = 3;

const vertex = /* glsl */ `
attribute vec2 corner;
attribute vec3 center;
attribute vec3 dir;
attribute vec4 tint;
attribute vec4 info; // tamaño, giro, cuadro, estiramiento
varying vec2 vUv;
varying vec4 vTint;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  if (info.w > 0.0) {
    // Estela orientada según la dirección real: se acorta al mirarla de frente.
    vec3 d = normalize(mat3(modelViewMatrix) * dir + vec3(1e-5, 0.0, 0.0));
    mvPosition.xyz += d * corner.x * info.w;
    vec2 side = normalize(vec2(-d.y, d.x) + vec2(0.0, 1e-5));
    mvPosition.xy += side * corner.y * info.x;
  } else {
    float c = cos(info.y), s = sin(info.y);
    mvPosition.xy += mat2(c, s, -s, c) * corner * info.x;
  }
  gl_Position = projectionMatrix * mvPosition;
  vec2 cell = vec2(mod(info.z, 2.0), 1.0 - floor(info.z / 2.0)) * 0.5;
  vUv = cell + (corner * 0.5 + 0.5) * 0.5;
  vTint = tint;
  #include <fog_vertex>
}`;
const fragment = /* glsl */ `
uniform sampler2D map;
uniform float additive;
varying vec2 vUv;
varying vec4 vTint;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vTint.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb * t.rgb, a);
  #include <fog_fragment>
  if (additive > 0.5) gl_FragColor.rgb *= a;
  #include <colorspace_fragment>
}`;

// Un sistema guarda partículas en arreglos planos y las vuelca a un único mesh.
class System {
  constructor(scene, map, size, additive) {
    this.size = size;
    this.n = 0;
    this.p = []; // estado por partícula
    const g = new T.BufferGeometry(),
      corner = new Float32Array(size * 8),
      index = new Uint32Array(size * 6);
    for (let i = 0; i < size; i++) {
      corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
      index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    }
    g.setIndex(new T.BufferAttribute(index, 1));
    g.setAttribute('corner', new T.BufferAttribute(corner, 2));
    this.center = new T.BufferAttribute(new Float32Array(size * 12), 3).setUsage(T.DynamicDrawUsage);
    this.dir = new T.BufferAttribute(new Float32Array(size * 12), 3).setUsage(T.DynamicDrawUsage);
    this.tint = new T.BufferAttribute(new Float32Array(size * 16), 4).setUsage(T.DynamicDrawUsage);
    this.info = new T.BufferAttribute(new Float32Array(size * 16), 4).setUsage(T.DynamicDrawUsage);
    for (const [k, a] of Object.entries({ center: this.center, dir: this.dir, tint: this.tint, info: this.info }))
      g.setAttribute(k, a);
    g.boundingSphere = new T.Sphere(V(), 1e6);
    const m = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { map: { value: null }, additive: { value: +additive } }]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    });
    m.uniforms.map.value = map;
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh);
  }
  // o: { pos, vel, life, size:[a,b], color, alpha, frame, drag, grav, rot, spin, stretch, bounce, fadeIn, curve }
  add(o) {
    if (this.p.length >= this.size) this.p.shift();
    const c = new T.Color(o.color ?? 0xffffff);
    this.p.push({
      x: o.pos.x,
      y: o.pos.y,
      z: o.pos.z,
      vx: o.vel?.x || 0,
      vy: o.vel?.y || 0,
      vz: o.vel?.z || 0,
      age: -(o.delay || 0),
      life: o.life,
      s0: o.size[0],
      s1: o.size[1],
      r: c.r,
      g: c.g,
      b: c.b,
      a: o.alpha ?? 1,
      frame: o.frame ?? GLOW,
      drag: o.drag || 0,
      grav: o.grav || 0,
      rot: o.rot ?? random() * PI * 2,
      spin: o.spin || 0,
      stretch: o.stretch || 0,
      fixed: o.dir || null,
      bounce: o.bounce || 0,
      fadeIn: o.fadeIn || 0,
      curve: o.curve ?? 1,
      cool: o.cool || 0,
    });
  }
  update(dt) {
    const C = this.center.array,
      D = this.dir.array,
      Ti = this.tint.array,
      I = this.info.array;
    let w = 0;
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      q.age += dt;
      if (q.age >= q.life) continue;
      this.p[w++] = q;
      if (q.age < 0) {
        for (let k = 0; k < 16; k++) Ti[(w - 1) * 16 + k] = 0;
        continue;
      }
      const f = Math.exp(-q.drag * dt);
      q.vx *= f;
      q.vz *= f;
      q.vy = q.vy * f - q.grav * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.bounce) {
        const h = height(q.x, q.z);
        if (q.y < h) {
          q.y = h;
          q.vy = abs(q.vy) * q.bounce;
          q.vx *= 0.5;
          q.vz *= 0.5;
        }
      }
      q.rot += q.spin * dt;
      const t = q.age / q.life,
        size = q.s0 + (q.s1 - q.s0) * (1 - (1 - t) ** 2),
        fadeIn = q.fadeIn ? min(1, q.age / q.fadeIn) : 1,
        alpha = q.a * fadeIn * (1 - t) ** q.curve,
        j = w - 1;
      // Las chispas se enfrían del blanco al naranja oscuro.
      const heat = q.cool ? 1 - t : 1;
      let dx = q.vx,
        dy = q.vy,
        dz = q.vz;
      if (q.fixed) [dx, dy, dz] = [q.fixed.x, q.fixed.y, q.fixed.z];
      const sl = hypot(dx, dy, dz) || 1;
      for (let k = 0; k < 4; k++) {
        C.set([q.x, q.y, q.z], j * 12 + k * 3);
        D.set([dx / sl, dy / sl, dz / sl], j * 12 + k * 3);
        Ti.set([q.r * heat + (1 - heat) * q.r, q.g * (0.45 + 0.55 * heat), q.b * heat * heat, alpha], j * 16 + k * 4);
        I.set(
          [size, q.rot, q.frame, q.stretch ? (q.fixed ? q.stretch : min(q.stretch, sl * 0.022)) : 0],
          j * 16 + k * 4,
        );
      }
    }
    this.p.length = w;
    this.n = w;
    this.mesh.geometry.setDrawRange(0, w * 6);
    if (w) for (const a of [this.center, this.dir, this.tint, this.info]) a.needsUpdate = true;
  }
}

// ---------- Casquillos de latón ----------
// De qué es la parte de arriba de cada construcción, para el ruido del casquillo al caer.
// Lo que no figura es concreto o piedra.
const FLOOR = {
  case: 'wood',
  housecover: 'wood',
  housefloor: 'wood',
  barn: 'wood',
  tower: 'wood',
  mill: 'wood',
  pole: 'wood',
  container: 'metal',
  metalbox: 'metal',
  hangar: 'metal',
  silo: 'metal',
  radio: 'metal',
  mast: 'metal',
  bags: 'soft',
  fardo: 'soft',
  hay: 'soft',
  tree: 'soft',
};
class Shells {
  constructor(scene, size) {
    const geo = new T.CylinderGeometry(0.0048, 0.0048, 0.045, 7).rotateZ(PI / 2);
    const mat = new T.MeshStandardMaterial({ color: 0xc9a04a, metalness: 0.85, roughness: 0.32 });
    this.mesh = new T.InstancedMesh(geo, mat, size);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.size = size;
    this.list = [];
    this.vehicles = [];
    this.m = new T.Matrix4();
    this.q = new T.Quaternion();
    this.e = new T.Euler();
    scene.add(this.mesh);
  }
  add(pos, vel, loud) {
    if (this.list.length >= this.size) this.list.shift();
    this.list.push({ p: pos.clone(), v: vel, r: V(rnd(0, 6), rnd(0, 6), 0), s: V(rnd(-30, 30), rnd(-25, 25), rnd(-30, 30)), age: 0, rest: false, loud, hits: 0 });
  }
  update(dt) {
    let n = 0;
    for (const c of this.list) {
      c.age += dt;
      if (c.age > 7) continue;
      this.list[n++] = c;
      if (!c.rest) {
        const before = c.p.y;
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        // ¿Cae sobre un vehículo? Pica en la chapa (piso del 4×4 o techo del blindado) y
        // después sigue hasta el suelo.
        if (!c.metal)
          for (const v of this.vehicles) {
            const k = kindOf(v),
              top = v.y + (v.kind === 1 ? k.h : 0.8);
            if (before < top || c.p.y >= top) continue;
            const co = cos(v.yaw),
              si = sin(v.yaw),
              x = (c.p.x - v.x) * co - (c.p.z - v.z) * si,
              z = (c.p.x - v.x) * si + (c.p.z - v.z) * co;
            if (abs(x) > k.w || abs(z) > k.d) continue;
            c.metal = true;
            c.hits++;
            c.p.y = top;
            c.v.set(c.v.x * 0.5, abs(c.v.y) * 0.4, c.v.z * 0.5);
            audio.casing('metal', c.loud ? null : c.p);
            break;
          }
        // ¿Cae sobre el techo o el piso de una construcción? Desde ahí ese es su suelo, y el
        // material dice cómo suena.
        if (c.floor === undefined)
          for (const b of nearby(c.p.x, c.p.z)) {
            if (b.fallen || b.kind === 'tree' || b.kind === 'fence' || b.kind === 'lona') continue;
            if (abs(c.p.x - b.x) > b.w / 2 || abs(c.p.z - b.z) > b.d / 2 || c.p.y >= b.y + b.h + 0.5) continue;
            // Sobre una roca cae en su superficie real, no en la tapa de la caja.
            const top = b.kind === 'rock' ? rockTop(b, c.p.x, c.p.z) : b.y + b.h;
            if (top === null || before < top || c.p.y >= top) continue;
            c.floor = top + 0.005;
            c.on = FLOOR[b.kind] || 'concrete';
            break;
          }
        c.r.addScaledVector(c.s, dt);
        const h = max(height(c.p.x, c.p.z) + 0.005, c.floor ?? -1e9);
        if (c.p.y < h) {
          c.p.y = h;
          // Sobre concreto, madera, metal o pasto, las grabaciones del latón; en el ripio de los
          // caminos y en bolsas o fardos, el tintineo.
          if (c.hits++ === 0) {
            const on = c.on || (roadDistance(c.p.x, c.p.z) < 3.2 ? 'soft' : 'grass');
            on !== 'soft' ? audio.casing(on, c.loud ? null : c.p) : audio.tink(c.loud ? null : c.p);
          }
          c.v.set(c.v.x * 0.45, abs(c.v.y) * 0.32, c.v.z * 0.45);
          c.s.multiplyScalar(0.5);
          if (abs(c.v.y) < 0.35) {
            c.rest = true;
            c.r.x = PI / 2 * Math.round(c.r.x / (PI / 2));
            c.r.z = 0;
          }
        }
      }
      const shrink = c.age > 6 ? 7 - c.age : 1;
      this.m.compose(c.p, this.q.setFromEuler(this.e.set(c.r.x, c.r.y, c.r.z)), V(shrink, shrink, shrink));
      this.mesh.setMatrixAt(n - 1, this.m);
    }
    this.list.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Marcas de bala ----------
class Holes {
  constructor(scene, size) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    let g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(10,8,6,1)');
    g.addColorStop(0.22, 'rgba(18,15,12,.95)');
    g.addColorStop(0.4, 'rgba(40,34,28,.55)');
    g.addColorStop(1, 'rgba(60,52,42,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    // grietas finas
    x.strokeStyle = 'rgba(15,12,10,.6)';
    x.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + random() * 0.5;
      x.beginPath();
      x.moveTo(32 + cos(a) * 6, 32 + sin(a) * 6);
      x.lineTo(32 + cos(a + 0.2) * 18, 32 + sin(a + 0.2) * 18);
      x.stroke();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, size);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.size = size;
    this.next = 0;
    this.m = new T.Matrix4();
    this.q = new T.Quaternion();
    this.color = new T.Color();
    this.mesh.setColorAt(0, this.color.setScalar(1));
    scene.add(this.mesh);
  }
  add(pos, normal, scale, shade) {
    this.q.setFromUnitVectors(V(0, 0, 1), normal);
    this.q.multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), random() * PI * 2));
    const s = scale * rnd(0.8, 1.25);
    this.m.compose(pos.clone().addScaledVector(normal, 0.008), this.q, V(s, s, s));
    const i = this.next;
    this.next = (this.next + 1) % this.size;
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, shade<0?this.color.setHex(0x930e08):this.color.setScalar(shade));
    this.mesh.count = max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Marcas de cubiertas (freno de mano y derrapes) ----------
// Tiras finas apoyadas en el suelo, una por tramo de rueda. Anillo fijo: las más viejas se
// reemplazan solas. La textura tiene bordes suaves y el dibujo de la banda de rodamiento.
class Marks {
  constructor(scene, size) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 64;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.18, 'rgba(0,0,0,.75)');
    g.addColorStop(0.5, 'rgba(0,0,0,.95)');
    g.addColorStop(0.82, 'rgba(0,0,0,.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 64);
    // Tacos de la cubierta: franjas más claras en diagonal.
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = 'rgba(0,0,0,.45)';
    for (let y = -8; y < 72; y += 8) {
      x.beginPath();
      x.moveTo(4, y);
      x.lineTo(15, y + 3);
      x.lineTo(15, y + 5.5);
      x.lineTo(4, y + 2.5);
      x.fill();
      x.beginPath();
      x.moveTo(28, y + 4);
      x.lineTo(17, y + 7);
      x.lineTo(17, y + 9.5);
      x.lineTo(28, y + 6.5);
      x.fill();
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapT = T.RepeatWrapping;
    const geo = new T.PlaneGeometry(1, 1);
    geo.rotateX(-PI / 2);
    const mat = new T.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.mesh = new T.InstancedMesh(geo, mat, size);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.size = size;
    this.next = 0;
    this.m = new T.Matrix4();
    this.q = new T.Quaternion();
    this.e = new T.Euler(0, 0, 0, 'YXZ');
    this.c = new T.Color();
    this.mesh.setColorAt(0, this.c.setScalar(1));
    scene.add(this.mesh);
  }
  // Tramo de a hasta b (con su altura), ancho w, tono (0 negro, 1 claro) y fuerza (0 a 1).
  add(a, b, w, tone, power) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    this.e.set(-Math.atan2(dy, len), Math.atan2(dx, dz), 0);
    this.q.setFromEuler(this.e);
    this.m.compose(V((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.025, (a.z + b.z) / 2), this.q, V(w, 1, len + 0.04));
    const i = this.next;
    this.next = (this.next + 1) % this.size;
    this.mesh.setMatrixAt(i, this.m);
    // Cuanto más fuerte el derrape, más oscura la goma que queda.
    const k = 1 - 0.75 * power;
    this.mesh.setColorAt(i, this.c.setRGB(tone.r + (1 - tone.r) * k, tone.g + (1 - tone.g) * k, tone.b + (1 - tone.b) * k));
    this.mesh.count = max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
  clear() {
    this.mesh.count = 0;
    this.next = 0;
  }
}

export function makeFx(scene) {
  const map = atlas(),
    base = touch ? 0.55 : 1;
  let budget = base; // cuánto humo, chispas y polvo se tira: baja con el ajuste de EFECTOS
  const glow = new System(scene, map, Math.round(1200 * base), true),
    dust = new System(scene, map, Math.round(900 * base), false),
    shells = new Shells(scene, touch ? 30 : 60),
    holes = new Holes(scene, touch ? 60 : 120),
    marks = new Marks(scene, touch ? 180 : 420),
    boom = makeBoom(scene, touch);
  // Última huella de cada rueda que está derrapando (clave: vehículo y rueda).
  const tracks = new Map();
  const TONE_DUST = desert ? 0xc9a273 : 0xa8946f;
  const TONE = {
    asfalto: new T.Color(0x0b0a09),
    piedra: new T.Color(0x1a1816),
    tierra: new T.Color(0x3a2a1a),
    barro: new T.Color(0x2a1d12),
    cesped: new T.Color(0x24301a),
  };
  // Una sola luz puntual siempre presente: no cambia la cantidad de luces ni recompila shaders.
  const light = new T.PointLight(0xffb565, 0, 16, 2);
  light.castShadow = false;
  scene.add(light);
  const llamas = new Fogonazos(scene),
    hojas = new Hojarasca(scene, touch);
  let lightLife = 0,
    lightPeak = 0,
    lightDur = 1;
  const pending = [],
    fires = [];
  const many = (k) => Math.max(1, Math.round(k * budget));
  const gore = makeBlood(scene, { dust, pending, many });

  function flashLight(pos, power, dur) {
    if (power < light.intensity) return;
    light.position.copy(pos);
    lightPeak = power;
    lightLife = lightDur = dur;
  }
  function cone(dir, spread) {
    const v = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(spread);
    return dir.clone().add(v).normalize();
  }
  // ojo: el arma está en las manos, en primera persona; ahí el fuego lo dibuja la propia arma (rifle.js).
  let bocanada = 0; // último tiro propio: en ráfaga el humo no se amontona delante de la vista
  function muzzle(pos, dir, near, own, ojo) {
    if (!ojo) llamas.add(pos, dir, 0.4, 0.055);
    // Chispas de pólvora con estela
    for (let i = 0; i < many(ojo ? 3 : near ? 5 : 2); i++)
      glow.add({ pos, vel: cone(dir, 0.38).multiplyScalar(rnd(16, 34)), life: rnd(0.06, 0.17), size: [0.013, 0.008], stretch: 0.28, color: 0xffe0a8, frame: STREAK, drag: 4, cool: 1 });
    // Humo y bocanada de gases. Del arma propia, en plena ráfaga, apenas un velo que se va enseguida: no tapa lo que se apunta.
    const now = performance.now(),
      sigue = own && now - bocanada < 260;
    if (own) bocanada = now;
    for (let i = 0; i < (sigue ? 1 : many(near ? (own ? 2 : 3) : 1)); i++)
      dust.add({
        pos: pos.clone().addScaledVector(dir, rnd(0.05, 0.34)),
        vel: dir.clone().multiplyScalar(own ? rnd(2.4, 4.2) : rnd(0.9, 2.2)).add(V(rnd(-0.22, 0.22), rnd(0.25, 0.65), rnd(-0.22, 0.22))),
        life: own ? rnd(0.25, 0.45) : rnd(0.9, 1.75),
        size: [0.07, own ? rnd(0.3, 0.5) : rnd(0.5, 0.85)],
        color: i === 0 ? 0xd8d2c6 : 0xb8b2a6,
        alpha: own ? (sigue ? 0.08 : 0.16) : 0.35,
        frame: SMOKE,
        drag: 1.8,
        spin: rnd(-1.1, 1.1),
        fadeIn: 0.04,
      });
    // Pegado al piso, la misma luz encandilaría: baja con la altura.
    if (near) flashLight(pos, (own ? 6.5 : 15) * min(1, 0.22 + 0.7 * max(0, pos.y - height(pos.x, pos.z))), 0.065);
  }
  // Los gases de la boca del arma, cerca del piso, barren la tierra hacia adelante y a los costados: cuerpo a tierra levanta
  // bastante, agachado apenas y parado nada. En una ráfaga cada tiro agrega poco, así la nube se arma sola sin costar más.
  let barrido = 0;
  function sweep(a, dir, power, own, room) {
    const y = height(a.x, a.z),
      up = a.y - y;
    if (up < -0.3 || up > 1.15) return;
    const now = performance.now(),
      burst = now - barrido < 260;
    barrido = now;
    const hard = !room && (city ? pavimento(a.x, a.z) < 0.3 : coast && paved(a.x, a.z) && roadNear(a.x, a.z) < 0.3),
      road = !desert && !hard && (coast ? roadNear(a.x, a.z) < 0.6 : roadDistance(a.x, a.z) < 3.2),
      // El pasto agarra la tierra: sale menos polvo, y alguna brizna.
      loose = room ? 0.35 : hard ? 0.3 : desert ? 1.15 : road ? 1 : 0.75,
      k = (1 - max(0, up) / 1.15) ** 1.2 * power * loose * (dir.y > 0.25 ? 0.5 : 1);
    if (k < 0.06) return;
    const color = room ? 0xb5aea2 : hard ? 0x9a968e : desert ? 0xc9a273 : road ? 0xa38d6b : 0x8c8060,
      low = up < 0.45, // cuerpo a tierra: la boca del arma va al ras
      n = many(burst ? (low ? 2.4 : 1.5) : low ? 7 : 3.5);
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1,
        f = rnd(0.35, 1),
        v = V(dir.x * f - dir.z * s * rnd(0.1, 0.75), 0, dir.z * f + dir.x * s * rnd(0.1, 0.75)),
        x = a.x + dir.x * rnd(0.1, 0.7) - dir.z * s * 0.1,
        z = a.z + dir.z * rnd(0.1, 0.7) + dir.x * s * 0.1;
      boom.puff({ pos: V(x, height(x, z) + 0.06, z), vel: v.multiplyScalar(rnd(2.2, 5) * (0.5 + 0.5 * k)).add(V(0, rnd(0.25, 0.8), 0)), loose: true, life: rnd(0.7, 1.5), size: [0.14, rnd(0.6, 1.15) * (0.55 + 0.5 * k)], color, alpha: min(0.8, (own ? 0.62 : 0.8) * (0.35 + k)), shade: 0.95, drag: 3.2, rise: 0.12, grow: 2.6, wear: 0 });
    }
    // Granitos de tierra que saltan.
    if (!room && !hard && (!burst || random() < 0.5))
      for (let i = 0; i < many((low ? 9 : 4) * k); i++)
        dust.add({ pos: V(a.x + dir.x * 0.4, y + 0.05, a.z + dir.z * 0.4), vel: cone(V(dir.x, 0.7, dir.z).normalize(), 0.6).multiplyScalar(rnd(1.5, 3.8)), life: rnd(0.3, 0.6), size: [rnd(0.012, 0.03), 0.012], color: !desert && !road && i % 2 ? 0x55652e : 0x5f4c33, alpha: 1, frame: SMOKE, grav: 9.8, curve: 0.2 });
  }
  function tracer(a, b, bright,speed=850) {
    const d = b.clone().sub(a),
      len = d.length();
    if (len < 5) return;
    d.divideScalar(len);
    const half = min(2.6, len * 0.12);
    glow.add({
      pos: a.clone().addScaledVector(d, half),
      vel: d.clone().multiplyScalar(speed).add(V(0,4.905*len/speed,0)),grav:9.81,
      dir: d,
      life: max(0.02, (len - half * 2) / speed),
      size: [bright ? 0.03 : 0.018, bright ? 0.03 : 0.018],
      stretch: half,
      color: bright ? 0xffa060 : 0xffd8a0,
      alpha: bright ? 1 : 0.55,
      frame: STREAK,
      curve: 0.15,
    });
  }
  // Bala trazadora: la base arde y deja un destello largo que se ve de lejos, de noche o de día.
  // Verde la del bando ámbar y roja anaranjada la del azul, para distinguir de quién viene.
  const TRACE = [
    { core: 0xfff1d6, halo: 0xff5a24 },
    { core: 0xf2ffd8, halo: 0x52f03c },
  ];
  function trace(a, b, speed, team, dist) {
    const d = b.clone().sub(a),
      len = d.length();
    if (len < 4) return;
    d.divideScalar(len);
    // Se enciende a unos metros de la boca, como las de verdad: de cerca no encandila al tirador.
    const lit = min(9, len * 0.2),
      from = a.clone().addScaledVector(d, lit),
      go = len - lit,
      life = max(0.05, go / speed),
      vel = d.clone().multiplyScalar(speed).add(V(0, (4.905 * go) / speed, 0)),
      c = TRACE[team] || TRACE[0],
      tail = min(7, go * 0.3),
      wide = 1 + min(1.6, dist / 160); // de lejos se engorda un poco para que no desaparezca
    glow.add({ pos: from, vel, grav: 9.81, dir: d, life, size: [0.2 * wide, 0.2 * wide], stretch: tail, color: c.halo, alpha: 0.5, frame: STREAK, curve: 0.1 });
    glow.add({ pos: from, vel, grav: 9.81, dir: d, life, size: [0.055 * wide, 0.055 * wide], stretch: tail * 0.72, color: c.core, alpha: 1, frame: STREAK, curve: 0.1 });
    glow.add({ pos: from.clone().addScaledVector(d, tail * 0.6), vel, grav: 9.81, life, size: [0.15 * wide, 0.15 * wide], color: c.halo, alpha: 0.8, frame: GLOW, curve: 0.1 });
    // Al llegar, la base sigue ardiendo: a veces rebota y se va dando tumbos.
    if (len < 510)
      pending.push({ at: len / speed, run: () => {
        glow.add({ pos: b.clone().addScaledVector(d, -0.05), life: 0.16, size: [0.3, 0.75], color: c.halo, alpha: 0.9, frame: STAR, curve: 0.7 });
        if (random() < 0.42) {
          const up = V(d.x, Math.abs(d.y) * 0.5 + rnd(0.12, 0.5), d.z).normalize();
          glow.add({ pos: b.clone().addScaledVector(d, -0.15), vel: cone(up, 0.35).multiplyScalar(rnd(45, 110)), life: rnd(0.5, 1.1), size: [0.09, 0.03], stretch: 0.9, color: c.halo, frame: STREAK, grav: 9.8 });
        }
      } });
  }
  // ¿Qué se golpeó en el punto final del disparo?
  function surface(p, dir, players, vehicles) {
    for (const q of players) {
      if ((q.hp <= 0 && !q.down) || q.vehicle >= 0) continue;
      if (q.hp <= 0 || q.ko > 0) {
        // Tendido: el cuerpo ocupa más a lo largo y casi nada de alto.
        if (hypot(q.x - p.x, q.z - p.z) < 1.2 && p.y > q.y + 0.06 && p.y < q.y + 1.05) return { kind: 'flesh', n: dir.clone().negate() };
        continue;
      }
      if (hypot(q.x - p.x, q.z - p.z) < 0.55 && p.y > q.y - 0.1 && p.y < q.y + 1.95) return { kind: 'flesh', n: dir.clone().negate() };
    }
    for (const v of vehicles) {
      const c = cos(v.yaw),
        s = sin(v.yaw),
        x = (p.x - v.x) * c - (p.z - v.z) * s,
        z = (p.x - v.x) * s + (p.z - v.z) * c;
      const k = kindOf(v);
      if (abs(x) < k.w + 0.25 && abs(z) < k.d + 0.25 && p.y > v.y - 0.1 && p.y < v.y + k.h + 0.9) {
        // Cara del vehículo que recibió el tiro: la que mira al tirador y queda más cerca del punto.
        const lx = dir.x * c - dir.z * s,
          lz = dir.x * s + dir.z * c,
          faces = [
            [lx > 0 ? abs(x + k.w) : 9, -1, 0, 0],
            [lx < 0 ? abs(x - k.w) : 9, 1, 0, 0],
            [lz > 0 ? abs(z + k.d) : 9, 0, 0, -1],
            [lz < 0 ? abs(z - k.d) : 9, 0, 0, 1],
            [dir.y < -0.05 ? abs(p.y - v.y - k.h) : 9, 0, 1, 0],
          ].sort((a, b) => a[0] - b[0])[0],
          // La chapa nunca es del todo plana: cada tiro encuentra una inclinación un poco distinta.
          n = V(faces[1] * c + faces[3] * s + rnd(-0.12, 0.12), faces[2] + rnd(0, 0.22), -faces[1] * s + faces[3] * c + rnd(-0.12, 0.12)).normalize();
        return { kind: 'metal', armor: true, n: faces[0] < 9 && n.dot(dir) < -0.05 ? n : dir.clone().negate() };
      }
    }
    // Construcciones, rocas, troncos y postes: el punto exacto de la superficie y su normal.
    const s = surfaceAt(p.x, p.y, p.z, dir.x, dir.y, dir.z);
    if (s) {
      p.set(s.x, s.y, s.z);
      const k = s.of.kind,
        roof = (s.shape === 'gable' || s.shape === 'sheet') && (k === 'house' || k === 'houseroof');
      const kind = k === 'tree' ? 'wood' : roof ? 'stone' : FLOOR[k] === 'soft' ? 'dirt' : ['metal', 'wood'].includes(FLOOR[k]) ? FLOOR[k] : 'stone';
      return { kind, y: p.y, n: V(...s.n) };
    }
    const h = landAt(p.x, p.z);
    if (abs(p.y - h) < 0.45) {
      const k = 0.4,
        n = V(landAt(p.x - k, p.z) - landAt(p.x + k, p.z), 2 * k, landAt(p.x, p.z - k) - landAt(p.x, p.z + k)).normalize();
      return { kind: 'dirt', n, y: h };
    }
    return null;
  }
  // Bala contra chapa: destello, abanico de chispas pegado a la chapa, esquirlas al rojo que caen
  // picando, humo de pintura quemada y, según el ángulo, la bala que sale rebotada.
  function steelHit(p, dir, n, hit, far, near) {
    const k = hit.power || 1,
      graze = 1 - abs(dir.dot(n)), // 0 de frente, 1 al ras
      slide = dir.clone().addScaledVector(n, -dir.dot(n)), // por dónde resbala
      out = dir.clone().reflect(n),
      at = p.clone().addScaledVector(n, 0.03),
      size = Math.sqrt(k);
    glow.add({ pos: at, life: 0.045, size: [0.2 * size, 0.5 * size], color: 0xffffff, alpha: 1, frame: GLOW });
    glow.add({ pos: at, life: 0.08, size: [0.34 * size, 0.85 * size], color: 0xffe2b0, alpha: 1, frame: STAR });
    glow.add({ pos: at, life: 0.15, size: [0.5 * size, 1.15 * size], color: 0xff8a28, alpha: 0.55, frame: GLOW });
    if (near < 45) flashLight(at, 14 * k, 0.07);
    // Punto al rojo donde pegó, que se apaga enseguida.
    glow.add({ pos: at, life: 0.5, size: [0.05 * size, 0.03], color: 0xff7a28, alpha: 0.9, frame: GLOW, cool: 0.8 });
    // Abanico: las chispas salen casi al ras de la chapa y tiran hacia donde seguía la bala.
    const tangent = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).cross(n).normalize(),
      other = tangent.clone().cross(n);
    for (let i = 0, c = many((far ? 9 : 44) * size); i < c; i++) {
      const a = rnd(0, PI * 2),
        v = tangent.clone().multiplyScalar(cos(a)).addScaledVector(other, sin(a)).multiplyScalar(rnd(0.35, 1)).addScaledVector(slide, 1.5 * graze + 0.25).addScaledVector(n, rnd(0.12, 0.75)).normalize(),
        fast = random() ** 1.6;
      glow.add({ pos: at, vel: v.multiplyScalar((5 + 27 * fast) * size), life: rnd(0.2, 0.5) + 0.45 * random() ** 3, size: [rnd(0.026, 0.044), 0.014], stretch: rnd(0.35, 0.8), curve: 0.45, color: i % 4 === 0 ? 0xfff4d8 : i % 4 === 1 ? 0xff9c40 : 0xffc470, frame: STREAK, grav: 9.8, bounce: 0.36, drag: rnd(1.2, 3), cool: 1 });
    }
    if (!far) {
      // Algunas chispas revientan en el aire y se abren en otras más finas.
      for (let i = 0; i < many(3 * size); i++) {
        const v = cone(out, 0.8).multiplyScalar(rnd(7, 13)),
          t = rnd(0.1, 0.24);
        glow.add({ pos: at, vel: v, life: t + 0.03, size: [0.04, 0.034], stretch: 0.5, color: 0xffd890, frame: STREAK, grav: 9.8, curve: 0.2 });
        pending.push({ at: t, run: () => {
          const q = at.clone().addScaledVector(v, t).add(V(0, -4.9 * t * t, 0));
          glow.add({ pos: q, life: 0.05, size: [0.05, 0.12], color: 0xfff2d0, frame: GLOW });
          for (let j = 0; j < 5; j++) glow.add({ pos: q, vel: v.clone().multiplyScalar(0.35).add(V(rnd(-4, 4), rnd(-3, 4), rnd(-4, 4))), life: rnd(0.1, 0.28), size: [0.024, 0.01], stretch: 0.3, color: 0xffc060, curve: 0.5, frame: STREAK, grav: 9.8, drag: 2, cool: 1 });
        } });
      }
      // Gotas de metal fundido: pesadas, caen y pican en el piso mientras se enfrían.
      for (let i = 0; i < many(5 * size); i++)
        glow.add({ pos: at, vel: cone(n, 0.8).multiplyScalar(rnd(1.5, 5)).addScaledVector(slide, 2), life: rnd(0.8, 1.7), size: [rnd(0.045, 0.075), 0.03], color: 0xffa040, frame: GLOW, grav: 9.8, bounce: 0.42, curve: 0.3, cool: 1 });
      // Escamas de pintura y óxido.
      for (let i = 0; i < many(6 * size); i++)
        dust.add({ pos: at, vel: cone(n, 0.8).multiplyScalar(rnd(1.5, 5)), life: rnd(0.4, 0.9), size: [rnd(0.018, 0.034), 0.012], color: i % 2 ? 0x2d2f28 : 0x5a5a44, alpha: 1, frame: SMOKE, grav: 10, bounce: 0.2, spin: rnd(-9, 9), curve: 0.3 });
    }
    // Humo: soplido corto y claro hacia afuera, nube gris que queda y un hilo que sigue saliendo.
    for (let i = 0; i < (far ? 1 : 3); i++)
      dust.add({ pos: at, vel: cone(n, 0.35).multiplyScalar(rnd(2, 4.5) * size), life: rnd(0.35, 0.6), size: [0.05, rnd(0.35, 0.6) * size], color: 0xb9b4a8, alpha: 0.5, frame: SMOKE, drag: 5, spin: rnd(-2, 2) });
    for (let i = 0; i < (far ? 1 : 2); i++)
      dust.add({ pos: at, vel: n.clone().multiplyScalar(rnd(0.5, 1.1)).add(V(rnd(-0.2, 0.2), rnd(0.3, 0.7), rnd(-0.2, 0.2))), life: rnd(1.3, 2.2), size: [0.12, rnd(0.8, 1.25) * size], color: i ? 0x6a675f : 0x8e8a80, alpha: 0.42, frame: SMOKE, drag: 1.5, spin: rnd(-0.9, 0.9), fadeIn: 0.05 });
    if (!far && hit.armor && random() < 0.6)
      for (let i = 0; i < many(4); i++)
        dust.add({ pos: at, delay: 0.12 + i * 0.13, vel: V(rnd(-0.08, 0.08), rnd(0.45, 0.8), rnd(-0.08, 0.08)).addScaledVector(n, 0.12), life: rnd(0.9, 1.4), size: [0.03, rnd(0.2, 0.34)], color: 0x9c988e, alpha: 0.3, frame: SMOKE, drag: 0.7, spin: rnd(-1, 1), fadeIn: 0.12 });
    // La bala: de frente se aplasta y casi siempre queda ahí; al ras sale desviada y al rojo.
    if (near < 170 && random() < 0.22 + 0.75 * graze) {
      const speed = (32 + 85 * graze) * rnd(0.75, 1.15),
        d = out.clone().multiplyScalar(0.55).add(slide.clone().multiplyScalar(0.6)).add(V(rnd(-0.22, 0.22), rnd(-0.05, 0.3), rnd(-0.22, 0.22)));
      if (d.dot(n) < 0.08) d.addScaledVector(n, 0.1 - d.dot(n));
      hotRound(at.clone().addScaledVector(n, 0.05), d.normalize().multiplyScalar(speed), size);
      audio.ricochet(p);
    }
  }
  // Balas rebotadas: vuelan al rojo con su estela, pican en el piso o en una pared y quedan humeando.
  const rounds = [];
  function hotRound(p, v, size) {
    if (rounds.length >= many(16)) rounds.shift();
    rounds.push({ p, v, size, heat: 1, hops: 0, still: 0, next: 0 });
  }
  function moveRounds(dt) {
    for (let i = rounds.length - 1; i >= 0; i--) {
      const b = rounds[i];
      if (b.still) {
        b.still -= dt;
        b.next -= dt;
        if (b.next <= 0) {
          b.next = 0.16;
          dust.add({ pos: b.p, vel: V(rnd(-0.05, 0.05), rnd(0.25, 0.45), rnd(-0.05, 0.05)), life: 0.8, size: [0.015, 0.13], color: 0xaaa69b, alpha: 0.28, frame: SMOKE, drag: 0.6, fadeIn: 0.08 });
        }
        if (b.still <= 0) rounds.splice(i, 1);
        continue;
      }
      b.heat -= dt * 0.55;
      const from = b.p.clone();
      let hit = null;
      b.v.multiplyScalar(Math.exp(-0.35 * dt));
      b.v.y -= 9.81 * dt;
      const speed = b.v.length(),
        steps = Math.ceil(min(8, (speed * dt) / 0.5)),
        d = b.v.clone().divideScalar(speed || 1);
      for (let k = 0; k < steps && !hit; k++) {
        b.p.addScaledVector(b.v, dt / steps);
        const h = height(b.p.x, b.p.z);
        if (b.p.y <= h) {
          b.p.y = h + 0.01;
          hit = { kind: 'dirt', n: V(height(b.p.x - 0.4, b.p.z) - height(b.p.x + 0.4, b.p.z), 0.8, height(b.p.x, b.p.z - 0.4) - height(b.p.x, b.p.z + 0.4)).normalize() };
        } else if (b.p.y < h + 14) {
          const w = surfaceAt(b.p.x, b.p.y, b.p.z, d.x, d.y, d.z);
          if (w && hypot(w.x - b.p.x, w.y - b.p.y, w.z - b.p.z) < 0.5) {
            b.p.set(w.x, w.y, w.z);
            hit = { kind: 'stone', n: V(...w.n) };
          }
        }
      }
      // Estela del tramo recorrido en este cuadro, y la punta encendida.
      const run = from.distanceTo(b.p),
        c = b.heat > 0.6 ? 0xffd9a0 : b.heat > 0.3 ? 0xffa050 : 0xff6a2a;
      // Debajo del brillo va la misma estela en color pleno: contra el cielo claro también se ve al rojo.
      if (run > 0.01) dust.add({ pos: from.clone().add(b.p).multiplyScalar(0.5), dir: d, life: 0.13, size: [0.05 * b.size, 0.02], stretch: max(0.12, run * 0.62), color: 0xff7420, alpha: 0.85 * max(0.3, b.heat), frame: STREAK, curve: 0.8 });
      dust.add({ pos: b.p, life: 0.035, size: [0.07 * b.size, 0.06], color: 0xff6a18, alpha: 0.9, frame: GLOW });
      if (run > 0.01) glow.add({ pos: from.clone().add(b.p).multiplyScalar(0.5), dir: d, life: 0.13, size: [0.045 * b.size, 0.02], stretch: max(0.12, run * 0.62), color: c, alpha: 0.9 * max(0.25, b.heat), frame: STREAK, curve: 1.1 });
      glow.add({ pos: b.p, life: 0.035, size: [0.13 * b.size, 0.1], color: c, alpha: max(0.3, b.heat), frame: GLOW });
      if (hit) {
        const into = b.v.dot(hit.n);
        if (into < 0) b.v.addScaledVector(hit.n, -1.45 * into).multiplyScalar(hit.kind === 'dirt' ? 0.34 : 0.45);
        b.p.addScaledVector(hit.n, 0.03);
        b.hops++;
        dust.add({ pos: b.p, vel: hit.n.clone().multiplyScalar(1.4), life: rnd(0.5, 0.9), size: [0.06, rnd(0.35, 0.6)], color: hit.kind === 'dirt' ? 0x9a8160 : 0xc2baab, alpha: 0.5, frame: SMOKE, drag: 2.6 });
        for (let k = 0; k < many(speed > 25 ? 7 : 2); k++) glow.add({ pos: b.p, vel: cone(hit.n, 0.9).multiplyScalar(rnd(2, 8)), life: rnd(0.1, 0.3), size: [0.026, 0.01], stretch: 0.26, curve: 0.6, color: 0xffb050, frame: STREAK, grav: 9.8, bounce: 0.3, cool: 1 });
        if (b.hops === 1 && speed > 30) audio.ricochet(b.p);
        if (b.hops > 3 || b.v.length() < 2.2) {
          b.still = 1.3;
          glow.add({ pos: b.p, life: 1.3, size: [0.06, 0.035], color: 0xff6a24, alpha: 0.85, frame: GLOW, cool: 0.7 });
        }
      } else if (b.heat < -0.6) rounds.splice(i, 1);
    }
  }
  function impact(p, dir, hit, camPos) {
    if (hit.kind === 'shell') {
      shellHit(p, dir, hit);
      return;
    }
    audio.impact(hit.kind, hit.kind === 'dirt' ? { x: p.x, y: hit.y??p.y, z: p.z } : p);
    const n = hit.n,
      near = p.distanceTo(camPos),
      far = near > 140;
    const bounce = dir.clone().reflect(n);
    if (hit.kind==='stone' && Math.abs(dir.dot(n))<.32) audio.ricochet(p);
    if (hit.kind === 'dirt') {
      p.y = hit.y??p.y;
      dust.add({ pos: p, vel: n.clone().multiplyScalar(1.4), life: rnd(1.2, 1.9), size: [0.2, rnd(1.1, 1.5)], color: 0x9a8160, alpha: 0.7, frame: SMOKE, drag: 2.6, spin: rnd(-1, 1), fadeIn: 0.03 });
      for (let i = 0; i < 3; i++)
        dust.add({ pos: p, vel: cone(n, 0.25).multiplyScalar(rnd(3.5, 6)), life: rnd(0.45, 0.7), size: [0.1, 0.55], color: 0x7d6649, alpha: 0.75, frame: SMOKE, drag: 2.5, grav: 6, spin: rnd(-2, 2) });
      if (!far)
        for (let i = 0; i < many(7); i++)
          dust.add({ pos: p, vel: cone(n, 0.7).multiplyScalar(rnd(2, 5.5)), life: rnd(0.4, 0.8), size: [rnd(0.04, 0.07), 0.03], color: 0x4d3e2c, alpha: 1, frame: SMOKE, grav: 11, bounce: 0.2, curve: 0.3 });
      holes.add(p, n, 0.2, 0.75);
    } else if (hit.kind === 'wood') {
      dust.add({ pos: p, vel: n.clone().multiplyScalar(1.2), life: rnd(0.8, 1.4), size: [0.12, rnd(0.75, 1.15)], color: 0xb08a5e, alpha: 0.55, frame: SMOKE, drag: 2.6, spin: rnd(-1.4, 1.4), fadeIn: 0.02 });
      if (!far) {
        for (let i = 0; i < many(8); i++)
          dust.add({ pos: p, vel: cone(n, 0.85).multiplyScalar(rnd(2.5, 7)), life: rnd(0.4, 0.85), size: [rnd(0.028, 0.055), 0.018], color: random() < 0.5 ? 0x8a5d33 : 0x5c3c20, alpha: 1, frame: SMOKE, grav: 11, bounce: 0.28, spin: rnd(-9, 9), curve: 0.3 });
      }
      holes.add(p, n, 0.14, 0.65);
    } else if (hit.kind === 'stone') {
      dust.add({ pos: p, vel: n.clone().multiplyScalar(1.2), life: rnd(1.1, 1.9), size: [0.16, rnd(1.0, 1.45)], color: 0xc8bfb0, alpha: 0.68, frame: SMOKE, drag: 2.4, spin: rnd(-1.1, 1.1), fadeIn: 0.03 });
      if (!far) {
        for (let i = 0; i < many(7); i++)
          dust.add({ pos: p, vel: cone(n, 0.85).multiplyScalar(rnd(2.5, 6.8)), life: rnd(0.38, 0.75), size: [rnd(0.024, 0.048), 0.015], color: 0x9d9584, alpha: 1, frame: SMOKE, grav: 10.5, bounce: 0.28, spin: rnd(-6, 6), curve: 0.3 });
        for (let i = 0; i < many(4); i++)
          glow.add({ pos: p, vel: cone(bounce, 0.55).multiplyScalar(rnd(7, 16)), life: rnd(0.08, 0.22), size: [0.024, 0.012], stretch: 0.28, color: 0xffd088, frame: STREAK, grav: 9, cool: 1 });
      }
      glow.add({ pos: p, life: 0.055, size: [0.18, 0.35], color: 0xffe8c2, alpha: 0.8, frame: GLOW });
      holes.add(p, n, 0.17, 0.6);
    } else if (hit.kind === 'metal') {
      steelHit(p, dir, n, hit, far, near);

    } else if (hit.kind === 'flesh') {
      dust.add({ pos: p, vel: dir.clone().multiplyScalar(1.2), life: 0.35, size: [0.1, 0.42], color: 0x6e1912, alpha: 0.55, frame: SMOKE, drag: 4 });
      for (let i = 0; i < many(5); i++)
        dust.add({ pos: p, vel: cone(dir, 0.6).multiplyScalar(rnd(1, 3)), life: rnd(0.3, 0.5), size: [0.02, 0.012], color: 0x5a120d, alpha: 0.9, frame: SMOKE, grav: 9.8, curve: 0.5 });
    }
  }
  // Vidrio que estalla: esquirlas que brillan y caen, y un polvillo claro.
  function shatter(g, dx, dz, camPos) {
    const far = hypot(g.x - camPos.x, g.z - camPos.z) > 70;
    for (let i = 0; i < many(far ? 8 : 34); i++) {
      const a = rnd(-0.5, 0.5) * g.w,
        p = V(g.x + (g.along ? a : 0), g.y + random() * g.h, g.z + (g.along ? 0 : a));
      (i % 3 ? dust : glow).add({ pos: p, vel: V(dx * rnd(0.6, 4.5) + rnd(-0.9, 0.9), rnd(-0.6, 1.6), dz * rnd(0.6, 4.5) + rnd(-0.9, 0.9)), life: rnd(0.6, 1.3), size: [rnd(0.02, 0.055), 0.016], color: i % 2 ? 0xdcebee : 0xa9c4c9, alpha: i % 3 ? 0.9 : 0.55, frame: i % 3 ? SMOKE : STAR, grav: 10, bounce: 0.22, spin: rnd(-14, 14), curve: 0.25 });
    }
    for (let i = 0; i < 2; i++) dust.add({ pos: V(g.x, g.y + g.h * 0.5, g.z), vel: V(dx * 0.8, -0.2, dz * 0.8), life: 0.7, size: [0.3, 0.9], color: 0xdfe6e6, alpha: 0.18, frame: SMOKE, drag: 2 });
    audio.glass({ x: g.x, y: g.y + g.h * 0.5, z: g.z });
  }
  // Destello, chispas y brasas comunes a toda explosión. k: tamaño (1 = granada).
  function spray(p, k, sparks, embers) {
    const c = p.clone().add(V(0, 0.5 * k, 0));
    glow.add({ pos: c, life: 0.07, size: [2.6 * k, 5.2 * k], color: 0xffffff, alpha: 1, frame: GLOW, curve: 0.8 });
    glow.add({ pos: c, life: 0.1, size: [1.7 * k, 3.4 * k], color: 0xffe9c0, alpha: 1, frame: STAR });
    glow.add({ pos: c, life: 0.34, size: [2.6 * k, 5.6 * k], color: 0xff9440, alpha: 0.42, frame: GLOW, curve: 1.6 });
    for (let i = 0; i < many(sparks); i++)
      glow.add({ pos: c, vel: V(rnd(-1, 1), rnd(-0.05, 1.1), rnd(-1, 1)).normalize().multiplyScalar(rnd(11, 34) * Math.sqrt(k)), life: rnd(0.2, 0.75), size: [0.028, 0.012], stretch: 0.6, color: i % 3 ? 0xffc878 : 0xfff1cc, frame: STREAK, grav: 9.8, bounce: 0.3, cool: 1, drag: 1.2 });
    // Brasas que suben con el aire caliente y se apagan de a poco.
    for (let i = 0; i < many(embers); i++)
      glow.add({ pos: p.clone().add(V(rnd(-0.8, 0.8) * k, rnd(0.3, 1.4) * k, rnd(-0.8, 0.8) * k)), vel: V(rnd(-1.6, 1.6), rnd(1.8, 5.5), rnd(-1.6, 1.6)), delay: rnd(0.05, 0.5), life: rnd(1.2, 2.8), size: [0.03, 0.012], color: 0xff9a3a, alpha: 0.95, frame: GLOW, drag: 0.9, grav: 0.8, cool: 0.7 });
  }
  function scorch(p, size) {
    holes.add(V(p.x, height(p.x, p.z), p.z), UP, size, 0.8);
    holes.add(V(p.x + rnd(-0.3, 0.3), height(p.x, p.z), p.z + rnd(-0.3, 0.3)), UP, size * 0.55, 0.5);
  }
  // Vehículo que vuela: bola de fuego de combustible, columna negra, chapa al rojo y charcos ardiendo.
  function explosion(p, camPos, silent = false) {
    flashLight(p.clone().add(V(0, 1.8, 0)), 1300, 0.7);
    spray(p, 2.1, 46, 26);
    boom.burst(p.clone().add(V(0, 0.6, 0)), { k: 2.2, fuel: 1, smoke: 1, soil: 0.35, chunks: 22, chunk: 0x3a3d34, hot: 0.9, film: { name: 'combustible', k: 1.45, tint: 0x24201d } });
    // Segundo golpe: el tanque de combustible, un instante después y corrido.
    pending.push({ at: rnd(0.16, 0.26), run: () => boom.burst(p.clone().add(V(rnd(-0.9, 0.9), 1.3, rnd(-0.9, 0.9))), { k: 1.5, fuel: 1, smoke: 0.35, soil: 0, chunks: 5, hot: 1, air: true, film: { name: 'combustible', k: 0.8, tint: 0x2b2622 } }) });
    for (let i = 0; i < many(5); i++) {
      const a = rnd(0, PI * 2),
        r = rnd(1.6, 4),
        x = p.x + cos(a) * r,
        z = p.z + sin(a) * r;
      fires.push({ p: V(x, height(x, z) + 0.1, z), s: rnd(0.35, 0.75), left: rnd(3, 7), next: rnd(0.1, 0.4) });
    }
    scorch(p, 6);
    // Los vehículos suenan con sus grabaciones (wreck.js); el sintetizado queda de respaldo.
    if (!silent) audio.explosion(p);
  }

  // Explosión adentro de una casa: el polvo que levantó queda suspendido en la habitación un rato
  // (hasta unos 25 s) y se va yendo. Manchones grandes y casi transparentes, y motas que flotan.
  let hung = -1e4;
  const roomAt = (p) => rooms.find((q) => p.x > q.x0 - 0.2 && p.x < q.x1 + 0.2 && p.z > q.z0 - 0.2 && p.z < q.z1 + 0.2 && p.y > q.y0 - 0.4 && p.y < q.y1);
  function hangDust(p, k = 1) {
    const r = roomAt(p);
    const now = performance.now();
    if (!r || now - hung < 400) return;
    hung = now;
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      h = r.y1 - r.y0,
      // Lejos de las paredes: así el manchón no asoma del otro lado.
      size = min(1.5, 0.36 * min(w, d, h * 1.3)),
      place = (gap) => V(rnd(r.x0 + min(gap, w * 0.4), r.x1 - min(gap, w * 0.4)), rnd(r.y0 + (gap > 0.3 ? min(gap * 1.15, h * 0.45) : 0.3), r.y1 - (gap > 0.3 ? min(gap, h * 0.35) : 0.3)), rnd(r.z0 + min(gap, d * 0.4), r.z1 - min(gap, d * 0.4)));
    for (let i = 0; i < many(min(20, 6 + w * d * 0.45) * k); i++) {
      const at = place(size * 0.8);
      dust.add({ pos: at, vel: V(rnd(-0.05, 0.05), rnd(-0.025, 0.02), rnd(-0.05, 0.05)), delay: rnd(0, 0.5), life: rnd(13, 25), size: [size * 0.6, size * rnd(0.9, 1.25)], color: random() < 0.6 ? 0xc6b79d : 0xa99a83, alpha: rnd(0.15, 0.24), frame: SMOKE, fadeIn: 1.3, spin: rnd(-0.06, 0.06), curve: 0.9 });
    }
    for (let i = 0; i < many(46 * k); i++)
      dust.add({ pos: place(0.15), vel: V(rnd(-0.07, 0.07), rnd(-0.03, 0.035), rnd(-0.07, 0.07)), delay: rnd(0, 0.8), life: rnd(10, 24), size: [rnd(0.008, 0.018), rnd(0.006, 0.014)], color: 0xf2e6cc, alpha: rnd(0.5, 0.9), frame: GLOW, fadeIn: 1, curve: 0.7 });
  }
  // Granada: seca y con poco fuego; lo que manda es la tierra que salta y la onda rasante.
  function grenade(p) {
    const ground = height(p.x, p.z);
    p = V(p.x, max(p.y, ground), p.z);
    flashLight(p.clone().add(V(0, 0.85, 0)), 520, 0.22);
    spray(p, 1, 34, 8);
    const room = roomAt(p);
    boom.burst(p, { k: 1, fuel: 0.28, smoke: 0.4, soil: 1, chunks: 16, film: { name: 'granada', k: room ? 0.62 : 1, tint: room ? 0x8f8778 : 0x857358 } });
    scorch(p, 2.8);
    hangDust(p);
    audio.grenade(p);
  }
  // Proyectil de cañón o cohete: más fuego que una granada y un cono de tierra hacia donde venía.
  // spec: munición del cañón ({ shell: 0 perforante, 1 explosiva; light }). El cohete no la trae.
  function shellHit(p, dir, spec) {
    // Se perdió más allá del terreno: no hay contra qué explotar.
    if (abs(p.x) > field.x || abs(p.z) > field.z) return;
    const ground = height(p.x, p.z);
    p = V(p.x, max(p.y, ground), p.z);
    if (spec?.shell !== 0) hangDust(p, 1.2);
    if (spec?.shell === 0) return dartHit(p, dir, spec, ground);
    if (spec?.shell === 1) return fragHit(p, dir, spec, ground);
    flashLight(p.clone().add(V(0, 1, 0)), 850, 0.32);
    spray(p, 1.5, 40, 16);
    boom.burst(p, { k: 1.5, fuel: 0.62, smoke: 0.6, soil: p.y - ground < 0.8 ? 1.2 : 0.2, chunks: 20, hot: 0.5, air: p.y - ground > 1.6, film: { name: 'proyectil', k: roomAt(p) ? 0.65 : 1.1, tint: 0x4d453c } });
    for (let i = 0; i < many(6); i++)
      boom.puff({ pos: p, vel: V(dir.x * rnd(3, 9) + rnd(-2, 2), rnd(2, 6), dir.z * rnd(3, 9) + rnd(-2, 2)), life: rnd(0.9, 1.7), size: [0.4, rnd(1.4, 2.1)], heat: 0.8, cool: 0.3, color: 0x57493a, alpha: 0.85, drag: 2.4, rise: -1.5 });
    scorch(p, 4);
    audio.explosion(p);
  }

  // Perforante: no explota. Un destello blanco y seco, chispas largas que siguen de largo y rebotan
  // en abanico, y apenas un golpe de polvo.
  function dartHit(p, dir, spec, ground) {
    const k = spec.light ? 0.6 : 1,
      low = p.y - ground < 0.5,
      n = low ? V(height(p.x - 0.5, p.z) - height(p.x + 0.5, p.z), 1, height(p.x, p.z - 0.5) - height(p.x, p.z + 0.5)).normalize() : dir.clone().negate(),
      skip = dir.clone().reflect(n).normalize();
    flashLight(p.clone().addScaledVector(n, 0.4), 420 * k, 0.1);
    glow.add({ pos: p, life: 0.07, size: [0.9 * k, 2.5 * k], color: 0xffffff, alpha: 1, frame: STAR, curve: 0.8 });
    glow.add({ pos: p, life: 0.13, size: [0.5 * k, 1.5 * k], color: 0xffd9a0, alpha: 0.8, frame: GLOW });
    for (let i = 0; i < many(30 * k); i++)
      glow.add({ pos: p, vel: cone(i % 3 ? skip : n, i % 3 ? 0.42 : 0.95).multiplyScalar(rnd(9, 34)), life: rnd(0.2, 0.62), size: [0.034, 0.012], stretch: 0.55, color: random() < 0.55 ? 0xfff2d0 : 0xffc066, frame: STREAK, grav: 9.8, bounce: 0.4, cool: 1, drag: 0.4 });
    if (low)
      for (let i = 0; i < many(7 * k); i++)
        boom.puff({ pos: p, vel: cone(skip, 0.35).multiplyScalar(rnd(3, 9)), life: rnd(0.6, 1.2), size: [0.16, rnd(0.6, 1.1) * k], color: 0x9a8362, alpha: 0.7, drag: 3, rise: -0.8 });
    else dust.add({ pos: p, vel: n.clone().multiplyScalar(1.6), life: rnd(0.8, 1.3), size: [0.16, 1.1 * k], color: 0xb9b0a2, alpha: 0.5, frame: SMOKE, drag: 2.6 });
    if (low) scorch(p, 0.9 * k);
    audio.shellHit(p, 0, spec.light);
  }
  // Explosiva: bola de fuego, mucha tierra, metralla al rojo que sale rasante para todos lados y pica
  // en el piso, y una nube de polvo que queda flotando.
  function fragHit(p, dir, spec, ground) {
    const k = spec.light ? 0.62 : 1,
      air = p.y - ground;
    flashLight(p.clone().add(V(0, 1.2, 0)), 1050 * k, 0.36);
    spray(p, 1.7 * k, 46 * k, 18);
    boom.burst(p, { k: 1.75 * k, fuel: 0.6, smoke: 0.75, soil: air < 0.8 ? 1.7 : 0.25, chunks: 30 * k, hot: 0.7, air: air > 1.6, film: { name: 'proyectil', k: 1.35 * k * (roomAt(p) ? 0.6 : 1), tint: 0x5a4f42 } });
    for (let i = 0; i < many(34 * k); i++) {
      const a = rnd(0, PI * 2),
        d = V(cos(a), rnd(0.02, 0.34), sin(a)).normalize(),
        v = rnd(26, 52) * (0.7 + 0.3 * k);
      glow.add({ pos: p.clone().add(V(0, 0.35, 0)), vel: d.clone().multiplyScalar(v), life: rnd(0.22, 0.5), size: [0.045, 0.016], stretch: 0.75, color: random() < 0.5 ? 0xffb45a : 0xff8a34, frame: STREAK, grav: 9.8, bounce: 0.25, cool: 1, drag: 0.9 });
      // Cada tanto una esquirla pica en el suelo y levanta su propia tierrita.
      if (i % 3 === 0) {
        const r = rnd(2.5, 8.5) * k,
          x = p.x + d.x * r,
          z = p.z + d.z * r,
          y = height(x, z);
        if (abs(y - ground) < 1.5)
          pending.push({ at: r / v, run: () => dust.add({ pos: V(x, y + 0.05, z), vel: V(d.x * 1.2, rnd(1.4, 2.8), d.z * 1.2), life: rnd(0.5, 0.95), size: [0.07, rnd(0.4, 0.75)], color: 0x97805d, alpha: 0.65, frame: SMOKE, drag: 2.4, grav: 2 }) });
      }
    }
    for (let i = 0; i < many(9 * k); i++) {
      const a = rnd(0, PI * 2),
        r = rnd(0.6, 3.2) * k;
      dust.add({ pos: V(p.x + cos(a) * r, max(p.y, ground) + rnd(0.4, 1.6), p.z + sin(a) * r), delay: rnd(0.3, 0.9), vel: V(cos(a) * 0.5, rnd(0.1, 0.45), sin(a) * 0.5), life: rnd(4.5, 7.5), size: [1.1 * k, rnd(3, 4.6) * k], color: 0xa38d6b, alpha: 0.3, frame: SMOKE, drag: 0.6, spin: rnd(-0.25, 0.25), fadeIn: 0.7 });
    }
    void dir;
    scorch(p, 5 * k);
    audio.shellHit(p, 1, spec.light);
  }

  // Cañón del blindado: fogonazo, chorros del freno de boca, polvo alrededor y proyectil.
  function cannon(m, camPos) {
    const a = V(m.x, m.y, m.z),
      b = V(m.tx, m.ty, m.tz),
      dir = b.clone().sub(a).normalize(),
      side = dir.clone().cross(UP).normalize();
    flashLight(a.clone().addScaledVector(dir, 1), 700, 0.14);
    glow.add({ pos: a.clone().addScaledVector(dir, 0.6), life: 0.08, size: [1.6, 3.4], color: 0xffe2a8, alpha: 1, frame: STAR, curve: 0.7 });
    glow.add({ pos: a.clone().addScaledVector(dir, 1.2), life: 0.12, size: [2.4, 5.5], color: 0xff9a3c, alpha: 0.85, frame: GLOW, curve: 1.3 });
    for (let i = 0; i < 4; i++) {
      const d = cone(dir, 0.1);
      glow.add({ pos: a.clone().addScaledVector(d, 1.2 + i * 0.4), dir: d, life: 0.07, size: [0.22, 0.3], stretch: rnd(1.1, 1.8), color: 0xffc070, alpha: 0.95, frame: STREAK });
    }
    // Freno de boca: los gases salen a chorro hacia los costados y adelante, frenan enseguida y quedan flotando. Es humo
    // suelto (loose): pocas bocanadas grandes y transparentes, que cuestan menos que muchas chicas y opacas.
    const gas = (pos, vel, o) => boom.puff({ pos, vel, loose: true, drag: 3.4, rise: 0.35, color: 0xaaa498, shade: 0.95, grow: 3.4, wear: 0, spin: rnd(-0.35, 0.35), ...o });
    for (const s of [-1, 1]) {
      glow.add({ pos: a.clone().addScaledVector(side, s * 0.4), vel: side.clone().multiplyScalar(s * 10), life: 0.1, size: [0.6, 1.4], color: 0xffa050, alpha: 0.8, frame: GLOW, drag: 6 });
      for (let i = 0; i < many(4); i++)
        gas(a.clone().addScaledVector(side, s * rnd(0.2, 0.6)), side.clone().multiplyScalar(s * rnd(5, 15)).addScaledVector(dir, rnd(-2, 1.5)).add(V(0, rnd(0, 0.9), 0)), { life: rnd(1.3, 2.3), size: [0.35, rnd(1.5, 2.3)], heat: i ? 0 : 0.8, cool: 0.07, alpha: 0.62 });
    }
    for (let i = 0; i < many(8); i++)
      gas(a.clone().addScaledVector(dir, rnd(0.4, 1.6)), dir.clone().multiplyScalar(3 + 17 * (i / 8)).add(cone(UP, 1).multiplyScalar(rnd(0.2, 1.4))), { life: rnd(1.6, 3), size: [0.4, rnd(1.7, 2.9)], heat: i < 3 ? 0.9 : 0, cool: rnd(0.06, 0.12), alpha: 0.68 - 0.045 * i });
    // La boca sigue humeando un momento.
    for (let i = 0; i < many(3); i++) gas(a.clone(), V(rnd(-0.2, 0.2), rnd(0.5, 0.9), rnd(-0.2, 0.2)).addScaledVector(dir, 0.5), { delay: 0.35 + i * 0.32, life: rnd(1.2, 1.9), size: [0.1, rnd(0.5, 0.85)], alpha: 0.6, drag: 0.8, rise: 0.5 });
    // La onda barre el suelo: un anillo de tierra que corre a ras del piso, más fuerte hacia donde apunta el caño, y una
    // cortina que se levanta despacio y queda flotando. Cuanto más bajo está el caño, más levanta.
    const base = height(a.x, a.z),
      near = Math.max(0, 1 - Math.max(0, a.y - base) / 6),
      soil = desert ? 0xc9a273 : roadDistance(a.x, a.z) < 3.2 ? 0xa38d6b : 0x968864,
      wide = m.vehicle >= 6 ? 0.65 : 1;
    if (near > 0.05) {
      const yaw = Math.atan2(dir.x, dir.z);
      for (let i = 0, R = many(14); i < R; i++) {
        const ang = yaw + ((i + 0.5) / R - 0.5) * PI * 2 + rnd(-0.15, 0.15),
          o = V(sin(ang), 0, cos(ang)),
          front = 0.55 + 0.45 * Math.max(0, cos(ang - yaw)),
          r = rnd(0.5, 2.6),
          x = a.x + o.x * r,
          z = a.z + o.z * r;
        gas(V(x, height(x, z) + 0.25, z), o.multiplyScalar(rnd(7, 15) * front * wide).add(V(0, rnd(0.2, 0.8), 0)), { life: rnd(1.5, 2.8), size: [0.5, rnd(1.7, 2.9) * wide], color: soil, alpha: 0.8 * near, rise: 0.18, drag: 2.5 });
      }
      for (let i = 0, R = many(7); i < R; i++) {
        const side2 = rnd(-1, 1) * 3.2,
          f = rnd(-1, 7) * wide,
          x = a.x + dir.x * f + dir.z * side2,
          z = a.z + dir.z * f - dir.x * side2;
        gas(V(x, height(x, z) + 0.5, z), V(dir.x * 1.2, rnd(0.4, 0.9), dir.z * 1.2), { delay: rnd(0.08, 0.35), life: rnd(3, 5.2), size: [0.9, rnd(2.6, 3.9) * wide], color: soil, alpha: 0.5 * near, rise: 0.22, drag: 0.7 });
      }
    }
    // Proyectil trazador
    const len = a.distanceTo(b);
    if (len > 6)
      glow.add({ pos: a.clone().addScaledVector(dir, 3), vel: dir.clone().multiplyScalar(CANNON_SPEED).add(V(0,4.905*len/CANNON_SPEED,0)),grav:9.81, dir, life: (len - 3) / CANNON_SPEED, size: m.shell === 0 ? [0.05, 0.05] : [0.1, 0.1], stretch: m.shell === 0 ? 4.6 : 2.2, color: m.shell === 0 ? 0xeaffe2 : 0xffb45e, alpha: 1, frame: STREAK, curve: 0.1 });
    // Impacto. Si rebota en un blindado no explota: el rebote lo dibuja armorfx.js con el aviso 'plate'.
    if (!m.bounce) pending.push({ at: len / CANNON_SPEED, p: b, dir, hit: { kind: 'shell', n: UP, shell: m.shell, light: m.vehicle >= 6 } });
  }

  // Caño caliente después de una ráfaga larga: un hilo que sube, se ondula y se deshace. k: 0 a 1, cuánto calor le queda.
  function barrel(p, k, own) {
    const t = performance.now() * 0.001,
      w = 0.07 * sin(t * 2.1) + 0.04 * sin(t * 5.3);
    dust.add({
      pos: p.clone().add(V(rnd(-0.006, 0.006), 0.008, rnd(-0.006, 0.006))),
      vel: V(0.09 + w, rnd(0.34, 0.5) + 0.16 * k, 0.05 - w),
      life: rnd(0.6, 0.85) + 0.2 * k,
      size: [own ? 0.012 : 0.02, rnd(0.07, 0.12) + 0.05 * k],
      color: 0xd6d2ca,
      alpha: (own ? 0.22 : 0.24) + 0.13 * k,
      frame: SMOKE,
      drag: 0.7,
      spin: rnd(-1.6, 1.6),
      fadeIn: 0.05,
    });
  }
  // Motor dañado: humo que sube (más negro cuanto peor) y llamas al final.
  function damaged(p, k) {
    boom.haze(p.clone().add(V(rnd(-0.2, 0.2), 0, rnd(-0.2, 0.2))), 0.75 + 0.35 * k, k > 0.6 ? 0x24201d : 0x6a655c, 0.35 + 0.4 * k, 1.5 + k);
    if (k > 0.75) boom.flame(p, 0.85, false);
  }
  // Choque: chispas de chapa, vidrio y tierra.
  function crash(p, power) {
    const k = Math.min(1, power);
    for (let i = 0; i < many(6 + 10 * k); i++)
      glow.add({ pos: p, vel: V(rnd(-1, 1), rnd(0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(3, 9)), life: rnd(0.2, 0.5), size: [0.02, 0.012], stretch: 0.25, color: 0xffd090, frame: STREAK, grav: 9.8, bounce: 0.3, cool: 1 });
    for (let i = 0; i < many(4 + 8 * k); i++)
      glow.add({ pos: p, vel: V(rnd(-1, 1), rnd(0.3, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 6)), life: rnd(0.6, 1.2), size: [0.03, 0.02], color: 0xcfe4ea, alpha: 0.8, frame: GLOW, grav: 9.8, bounce: 0.2 });
    dust.add({ pos: p, vel: V(0, 0.6, 0), life: 1.4, size: [0.5, 2 + 1.5 * k], color: 0x9c8664, alpha: 0.5, frame: SMOKE, drag: 2 });
  }

  let shotCount = 0;
  return {
    barrel,
    shatter,
    damaged(p, k) {
      damaged(V(p.x, p.y, p.z), k);
    },
    crash(p, power) {
      crash(V(p.x, p.y, p.z), power);
    },
    // Ruedas que derrapan: marca en el suelo desde su último punto y, en tierra, una nube que
    // sale despedida. wheels: [{ x, y, z }], power de 0 a 1, along: dirección de avance.
    // Hojas que se sueltan de una mata: al rozarla o cuando la cruza una bala.
    leaves(p, dir, n = 5) {
      hojas.soltar(p.x, p.y, p.z, 0.25, n, (dir?.x || 0) * 1.6, 0.8, (dir?.z || 0) * 1.6);
    },
    // Detonación: vuelan hojas de lo que haya alrededor.
    hojarasca(p, k) {
      hojas.onda(p, k, min(1, budget));
    },
    // Polvareda que dejan las ruedas y las orugas en la tierra: crece con la velocidad y queda flotando.
    // Polvareda baja al asentar una pieza de obra.
    polvo(p) {
      for (let i = 0; i < many(5); i++) dust.add({ pos: V(p.x + rnd(-0.8, 0.8), p.y, p.z + rnd(-0.8, 0.8)), vel: V(rnd(-0.6, 0.6), rnd(0.25, 0.7), rnd(-0.6, 0.6)), life: rnd(1, 1.8), size: [0.15, rnd(0.8, 1.4)], color: 0xa08a68, alpha: 0.34, frame: SMOKE, drag: 1.6, spin: rnd(-0.8, 0.8), fadeIn: 0.08 });
    },
    trail(wheels, speed, surface, along, dt, big = 1) {
      const soil = surface === 'tierra' ? 1 : surface === 'barro' ? 0.45 : surface === 'cesped' ? 0.3 : 0.08,
        k = Math.min(1, (speed - 3) / 14) * soil;
      if (k <= 0.02) return;
      for (const w of wheels)
        if (random() < dt * 15 * k * budget)
          dust.add({
            pos: V(w.x + rnd(-0.2, 0.2), w.y + 0.2, w.z + rnd(-0.2, 0.2)),
            vel: V(-along.x * rnd(0.3, 1.6) + rnd(-0.6, 0.6), rnd(0.35, 1.2), -along.z * rnd(0.3, 1.6) + rnd(-0.6, 0.6)),
            life: rnd(1.6, 3.4),
            size: [0.4 * big, rnd(1.8, 3.4) * big * (0.6 + 0.5 * k)],
            color: TONE_DUST,
            alpha: 0.3 * (0.4 + 0.6 * k),
            frame: SMOKE,
            drag: 1.7,
            spin: rnd(-0.6, 0.6),
            fadeIn: 0.1,
          });
    },
    skid(key, wheels, power, surface, along, dt) {
      const soft = surface === 'tierra' || surface === 'barro' || surface === 'cesped',
        tone = TONE[surface] || TONE.tierra;
      wheels.forEach((w, i) => {
        const id = key + ':' + i,
          last = tracks.get(id);
        if (power <= 0) {
          tracks.delete(id);
          return;
        }
        if (!last || Math.hypot(w.x - last.x, w.z - last.z) > 3) tracks.set(id, { x: w.x, y: w.y, z: w.z });
        else if (Math.hypot(w.x - last.x, w.z - last.z) > 0.45) {
          marks.add(last, w, i < 2 ? 0.26 : 0.2, tone, power);
          tracks.set(id, { x: w.x, y: w.y, z: w.z });
        }
        // Tierra y polvo que levanta la goma (en piedra y asfalto, humo claro de cubierta).
        if (random() < dt * (soft ? 26 : 12) * power * budget)
          dust.add({
            pos: V(w.x, w.y + 0.12, w.z),
            vel: V(-along.x * rnd(0.6, 2.2) + rnd(-0.5, 0.5), rnd(0.3, 1.1), -along.z * rnd(0.6, 2.2) + rnd(-0.5, 0.5)),
            life: rnd(0.9, 1.7),
            size: [0.18, rnd(0.9, 1.5) * (0.6 + 0.6 * power)],
            color: soft ? (surface === 'cesped' ? 0x8c8463 : 0xa08a66) : 0xb9b5ad,
            alpha: (soft ? 0.42 : 0.26) * (0.5 + 0.5 * power),
            frame: SMOKE,
            drag: 2.2,
            spin: rnd(-1.2, 1.2),
            fadeIn: 0.05,
          });
        // Terrones que salen volando de las ruedas en tierra blanda.
        if (soft && random() < dt * 14 * power * budget)
          dust.add({
            pos: V(w.x, w.y + 0.1, w.z),
            vel: V(-along.x * rnd(1.5, 4) + rnd(-1, 1), rnd(1.2, 3), -along.z * rnd(1.5, 4) + rnd(-1, 1)),
            life: rnd(0.5, 0.9),
            size: [rnd(0.03, 0.06), 0.03],
            color: surface === 'cesped' ? 0x3c3a22 : 0x4d3a26,
            alpha: 1,
            frame: SMOKE,
            grav: 11,
            bounce: 0.2,
            spin: rnd(-8, 8),
            curve: 0.3,
          });
      });
    },
    cannon(m, cam) {
      cannon(m, cam.position);
    },
    blood(m, cam) {
      const p = V(m.x, m.y, m.z),
        dir = V(m.dx, m.dy, m.dz).normalize(),
        dist = p.distanceTo(cam.position);
      audio.impact('flesh', p);
      if (gore.on) gore.hit(p, dir, { head: m.head, dist });
      // Sin sangre: un golpe de polvo en la ropa, para saber igual que pegó.
      else for (let i = 0; i < 3; i++) dust.add({ pos: p.clone(), vel: cone(dir, 0.6).multiplyScalar(rnd(0.5, 1.8)), life: rnd(0.3, 0.55), size: [0.06, 0.34], color: 0x8d8674, alpha: 0.5, frame: SMOKE, drag: 4 });
    },
    // Gotas que deja en el piso un herido que camina, y charco debajo de un caído.
    drip: (p, heavy) => gore.drip(p, heavy),
    pool: (p, s) => gore.pool(p, s),
    gore,
    blast(m) {
      // El cohete pega más fuerte que una granada: bola de fuego y polvo como el cañón.
      if (m.rocket) shellHit(V(m.x, m.y, m.z), V(m.dx || 0, m.dy ?? -1, m.dz || 0));
      else grenade(V(m.x, m.y, m.z));
    },
    // m: evento 'shot'. own: es mi disparo. muzzlePos: dónde dibujar la boca del cañón.
    amount(k) {
      budget = base * k;
    },
    shot(m, own, muzzlePos, cam, players, vehicles, eject, quiet = false) {
      shells.vehicles = vehicles || [];
      const a = own ? muzzlePos : V(m.x, m.y, m.z),
        b = V(m.tx, m.ty, m.tz),
        dir = b.clone().sub(V(m.x, m.y, m.z)).normalize(),
        dist = a.distanceTo(cam.position);
      shotCount++;
      if (!own && m.boca) a.copy(m.boca);
      else if (!own) {
        // Boca del arma de otro soldado: adelante, a la derecha y un poco abajo de los ojos.
        const right = dir.clone().cross(UP).normalize();
        a.addScaledVector(dir, quiet ? 0.95 : 0.78).addScaledVector(right, 0.1).add(V(0, -0.13, 0));
      }
      if (quiet) {
        // Con silenciador apenas un destello en la punta y un hilo de humo.
        if (dist < 120) {
          glow.add({ pos: a, life: 0.04, size: [0.06, 0.1], color: 0xffc888, alpha: own ? 0.25 : 0.4, frame: GLOW });
          if (!own || performance.now() - bocanada > 260) (bocanada = own ? performance.now() : bocanada), dust.add({ pos: a.clone().addScaledVector(dir, 0.05), vel: dir.clone().multiplyScalar(own ? 1.4 : 0.5).add(V(0, 0.25, 0)), life: own ? rnd(0.3, 0.5) : rnd(0.6, 1.1), size: [0.04, 0.22], color: 0xc9c3b6, alpha: own ? 0.1 : 0.2, frame: SMOKE, drag: 1.6, fadeIn: 0.05 });
        }
      } else if (dist < 320) muzzle(a, dir, dist < 70, own, own && dist < 1.3);
      if (dist < 90) sweep(a, dir, (quiet ? 0.45 : 1) * (m.pellet ? 0 : 1), own, !!roomAt(a));
      if (m.tracer) trace(a, b, m.speed || 850, m.team || 0, dist);
      else tracer(a, b, false, m.speed);
      // loud: vaina mía, suena en primera persona. Las ajenas suenan donde caen.
      if (own && eject) shells.add(eject.pos, eject.vel, eject.own ?? true);
      else if (!own && dist < 30) {
        const right = dir.clone().cross(UP).normalize();
        shells.add(a.clone().addScaledVector(dir, -0.55), right.multiplyScalar(rnd(1.5, 2.5)).add(V(0, rnd(1.2, 2), 0)), false);
      }
      if (dist < 90 || b.distanceTo(cam.position) < 60)
        for (const q of leavesOnRay(m.x, m.y, m.z, m.tx, m.ty, m.tz))
          if (Math.hypot(q.x - cam.position.x, q.z - cam.position.z) < 70) pending.push({ at: Math.hypot(q.x - m.x, q.z - m.z) / (m.speed || 850), run: () => (this.leaves(q, dir, many(5)), stir(q.b.x, q.b.z, 0.55, q.b.r, 5)) });
      const range = V(m.x, m.y, m.z).distanceTo(b);
      if (range > 515) return;
      const hit = surface(b, dir, players, vehicles);
      // Calibre: la pesada pega casi el doble; pistolas y subfusiles, menos.
      if (hit) hit.power = m.gun === 9 ? 2.2 : (m.speed || 850) < 480 ? 0.7 : 1;
      if (hit && hit.kind!=="flesh") pending.push({ at: range / (m.speed||850), p: b, dir, hit });
    },
    // Posta de escopeta: estela corta y, al llegar, su propio impacto (más chico y sin sonido).
    pellet(m, from, players, vehicles) {
      const a = from || V(m.x, m.y, m.z),
        b = V(m.tx, m.ty, m.tz),
        dir = b.clone().sub(V(m.x, m.y, m.z)).normalize(),
        range = V(m.x, m.y, m.z).distanceTo(b);
      if (random() < 0.4) tracer(a, b, false, m.speed);
      if (range > 138) return;
      const hit = surface(b, dir, players, vehicles);
      if (!hit || hit.kind === 'flesh') return;
      pending.push({ at: range / (m.speed || 400), run: () => {
        holes.add(b, hit.n, 0.09, 0.6);
        dust.add({ pos: b, vel: hit.n.clone().multiplyScalar(1.1), life: rnd(0.5, 0.9), size: [0.08, 0.42], color: hit.kind === 'wood' ? 0xb08a5e : hit.kind === 'dirt' ? 0x8a7355 : 0xc8bfb0, alpha: 0.5, frame: SMOKE, drag: 2.6 });
        if (hit.kind === 'metal') {
          glow.add({ pos: b, life: 0.06, size: [0.12, 0.26], color: 0xffe0a8, frame: STAR });
          for (let i = 0; i < many(5); i++) glow.add({ pos: b, vel: cone(hit.n, 0.9).multiplyScalar(rnd(4, 14)), life: rnd(0.14, 0.34), size: [0.016, 0.007], stretch: 0.28, color: 0xffcf80, frame: STREAK, grav: 9.8, bounce: 0.34, cool: 1 });
          if (random() < 0.3) hotRound(b.clone().addScaledVector(hit.n, 0.06), cone(dir.clone().reflect(hit.n), 0.5).multiplyScalar(rnd(30, 70)), 0.7);
        }
      } });
    },
    // Fogonazo grande de la ametralladora pesada, con el polvo que levanta el estampido.
    blaze(pos, dir, own) {
      llamas.add(pos, dir, 0.66, 0.06);
      // El propio artillero no: el humo le taparía el alza.
      if (!own) dust.add({ pos: pos.clone().addScaledVector(dir, 0.3), vel: dir.clone().multiplyScalar(3).add(V(0, 0.4, 0)), life: rnd(0.7, 1.2), size: [0.16, 0.95], color: 0xcfc8ba, alpha: 0.2, frame: SMOKE, drag: 2.4, spin: rnd(-1, 1) });
    },
    explode(m, cam) {
      explosion(V(m.x, m.y, m.z), cam.position, !!m.silent);
    },
    update(dt, cam) {
      for (let i = pending.length - 1; i >= 0; i--) {
        const e = pending[i];
        e.at -= dt;
        if (e.at <= 0) {
          e.run ? e.run() : impact(e.p, e.dir, e.hit, cam.position);
          pending.splice(i, 1);
        }
      }
      for (let i = fires.length - 1; i >= 0; i--) {
        const f = fires[i];
        f.left -= dt;
        f.next -= dt;
        if (f.left <= 0) fires.splice(i, 1);
        else if (f.next <= 0) {
          f.next = 0.09 / budget;
          boom.flame(f.p, f.s * min(1, f.left / 1.5), f.s > 0.5);
        }
      }
      moveRounds(dt);
      boom.update(dt, cam);
      llamas.update(dt);
      hojas.update(dt);
      glow.update(dt);
      dust.update(dt);
      gore.update(dt);
      shells.update(dt);
      lightLife = max(0, lightLife - dt);
      light.intensity = lightPeak * (lightLife / lightDur) ** 2;
    },
    boom,
    debug: { glow, dust, holes, shells, pending, boom },
    // Para efectos de otros módulos (blindaje, restos): mismas partículas y la misma luz.
    flash(p, power, dur) {
      flashLight(p, power, dur);
    },
    many,
    clear() {
      pending.length = fires.length = rounds.length = 0;
      boom.clear();
      glow.p.length = dust.p.length = shells.list.length = 0;
      marks.clear();
      gore.clear();
      tracks.clear();
      light.intensity = lightLife = 0;
      this.update(0, { position: V() });
    },
  };
}
