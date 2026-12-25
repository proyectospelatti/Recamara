// Explosiones con volumen. Cada bocanada es un cartel con densidad, relieve y detalle propios:
//  - la densidad se carcome con la edad, así el humo se deshilacha en vez de solo aclararse;
//  - el relieve recibe la luz del sol, así se ve redondo y no como una mancha;
//  - el calor pasa de blanco a amarillo, naranja y rojo oscuro, y lo que se enfría queda como
//    humo negro: el fuego y su humo son la misma bocanada, no dos capas.
// Se dibuja todo en una llamada, ordenado de atrás hacia adelante y mezclado con alfa
// premultiplicado: el fuego suma luz y el humo tapa, en el mismo material.
import { unaVez } from './memoria.js';
import * as T from 'three';
import { height } from './map.js';
import { makeFilms } from './peliculas.js';

const { random, min, max, sin, cos, abs, hypot, PI, floor } = Math;
const rnd = (a, b) => a + random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

// Atlas de 2×2 bocanadas distintas: R densidad, G y B relieve (normal x, y), A detalle fino.
function puffs(cell) {
  const n = cell * 2,
    data = new Uint8Array(n * n * 4),
    perm = new Uint8Array(512);
  let seed = 90210;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = floor(r() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const val = (x, y) => {
    const xi = floor(x),
      yi = floor(y),
      fx = x - xi,
      fy = y - yi,
      u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy),
      h = (a, b) => perm[(perm[a & 255] + b) & 511] / 255;
    const a = h(xi, yi),
      b = h(xi + 1, yi),
      c = h(xi, yi + 1),
      d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  // Ruido "inflado": suma de lomos redondos, como una coliflor.
  const billow = (x, y) => {
    let s = 0,
      a = 0.55,
      f = 1;
    for (let o = 0; o < 4; o++) {
      s += a * (1 - abs(2 * val(x * f + o * 17, y * f - o * 9) - 1));
      a *= 0.5;
      f *= 2.1;
    }
    return s;
  };
  const H = new Float32Array(cell * cell);
  for (let q = 0; q < 4; q++) {
    const ox = (q & 1) * cell,
      oy = (q >> 1) * cell,
      sx = 13.7 * q + 3,
      sy = 7.1 * q + 5;
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const u = (x + 0.5) / cell - 0.5,
          v = (y + 0.5) / cell - 0.5,
          wob = (val(u * 5 + sx, v * 5 + sy) - 0.5) * 0.16,
          d = hypot(u, v) * 2 + wob;
        const dome = Math.sqrt(max(0, 1 - d * d));
        H[y * cell + x] = d >= 1 ? 0 : dome * (0.42 + 0.66 * billow(u * 4.2 + sx, v * 4.2 + sy));
      }
    const at = (x, y) => H[min(cell - 1, max(0, y)) * cell + min(cell - 1, max(0, x))];
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const h = at(x, y),
          k = cell / 26,
          nx = (at(x - 1, y) - at(x + 1, y)) * k,
          ny = (at(x, y - 1) - at(x, y + 1)) * k,
          l = Math.sqrt(nx * nx + ny * ny + 1),
          i = ((y + oy) * n + x + ox) * 4;
        data[i] = min(255, h * 255);
        data[i + 1] = 128 + (127 * nx) / l;
        data[i + 2] = 128 + (127 * ny) / l;
        data[i + 3] = 255 * val((x / cell) * 22 + sx, (y / cell) * 22 + sy);
      }
  }
  const tex = new T.DataTexture(data, n, n);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping; // las películas usan su detalle fino repetido
  tex.needsUpdate = true;
  return unaVez(tex);
}

const vertex = /* glsl */ `
attribute vec3 center;
attribute vec4 shape;  // tamaño, giro, cuadro (de 4 en adelante: humo suelto, sin borde), altura del suelo
attribute vec4 state;  // desgaste (0 a 1), calor (0 a 1), opacidad, brillo del humo
attribute vec3 tint;
varying vec2 vUv;
varying vec4 vState;
varying vec3 vTint;
varying vec2 vSun;
varying float vFront;
varying float vGround;
varying float vLoose;
varying vec2 vAt;
uniform vec3 sun;
#include <fog_pars_vertex>
void main() {
  float c = cos(shape.y), s = sin(shape.y);
  vec2 q = mat2(c, s, -s, c) * position.xy;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]),
       up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 world = center + (right * q.x + up * q.y) * shape.x;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vLoose = step(3.5, shape.z);
  vAt = position.xy;
  float cell = mod(shape.z, 4.0);
  vUv = (vec2(mod(cell, 2.0), floor(cell * 0.5)) + position.xy * 0.496 + 0.5) * 0.5;
  // El sol en el plano del cartel, girado al revés que él.
  vec3 l = mat3(viewMatrix) * sun;
  vSun = mat2(c, -s, s, c) * l.xy;
  vFront = l.z;
  // Se desvanece al tocar el suelo y al llegar a la cámara: sin cortes rectos.
  vGround = smoothstep(-0.05, 0.42, (world.y - shape.w) / max(shape.x, 0.4)) * smoothstep(0.35, 1.8, -mvPosition.z);
  vState = state;
  vTint = tint;
  #include <fog_vertex>
}`;
const fragment = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vState;
varying vec3 vTint;
varying vec2 vSun;
varying float vFront;
varying float vGround;
varying float vLoose;
varying vec2 vAt;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float body = t.r + (t.a - 0.5) * 0.22 * step(0.01, t.r);
  float edge = vState.x * 0.92;
  float a = smoothstep(edge, edge + 0.2 + 0.16 * vState.x, body) * vState.z * vGround;
  vec2 n = (t.gb - 0.5) * 2.0;
  float nz = sqrt(max(0.0, 1.0 - dot(n, n)));
  float light = 0.5 + 0.5 * (dot(n, vSun) + nz * vFront);
  if (vLoose > 0.5) {
    // Humo de verdad: denso en el medio, deshilachado hacia afuera y sin ningún contorno. Otra bocanada, corrida y más
    // grande, le abre huecos que se agrandan con la edad hasta que solo quedan hilachas.
    float hole = texture2D(map, vUv * 0.62 + vec2(vState.x * 0.16 + vLoose, 0.31 - vState.x * 0.1)).r;
    float r2 = dot(vAt, vAt);
    float fall = max(0.0, 1.0 - r2);
    float thick = fall * sqrt(fall) * (0.12 + 1.25 * t.r + (t.a - 0.5) * 0.3) * smoothstep(0.02 + 0.45 * vState.x, 0.5 + 0.4 * vState.x, hole * 0.8 + 0.45 * t.r);
    a = (1.0 - exp(-3.4 * thick)) * (1.0 - vState.x * vState.x) * vState.z * vGround;
    // La luz lo atraviesa: el relieve apenas se insinúa.
    light = mix(0.66 + 0.16 * dot(vAt, vSun), light, 0.4);
    t.r = 0.5 + 0.45 * t.r;
  }
  if (a < 0.004) discard;
  // Los pliegues quedan en sombra.
  vec3 smoke = vTint * vState.w * (0.5 + 1.75 * light * light) * (0.5 + 0.75 * t.r);
  // Temperatura: más caliente en el centro y en los lomos, con vetas.
  float h = clamp(vState.y * (0.3 + 1.15 * body) + (t.a - 0.5) * 0.5 * vState.y - (1.0 - vState.y) * 0.32, 0.0, 1.0);
  vec3 fire = vec3(1.0, 0.13, 0.015) * smoothstep(0.02, 0.35, h) + vec3(0.55, 0.4, 0.06) * smoothstep(0.28, 0.62, h) + vec3(0.35, 0.55, 0.62) * smoothstep(0.62, 0.98, h);
  float burning = smoothstep(0.03, 0.4, h);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float ff = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    smoke = mix(smoke, fogColor, ff);
    fire *= 1.0 - ff * 0.75;
  #endif
  vec3 s = linearToOutputTexel(vec4(smoke, 1.0)).rgb * a * (1.0 - burning * 0.85);
  vec3 f = linearToOutputTexel(vec4(fire, 1.0)).rgb * a * step(0.021, h);
  gl_FragColor = vec4(s + f, a * (1.0 - burning * 0.35));
}`;

// ---------- Escombros con estela ----------
class Debris {
  constructor(scene, size) {
    const geo = new T.IcosahedronGeometry(1, 0),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // Mismo corrimiento para vértices repetidos: el cascote queda cerrado.
      const k = sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7) * 0.5 + 0.5;
      p.setXYZ(i, p.getX(i) * (0.55 + 0.6 * k), p.getY(i) * (0.4 + 0.45 * k), p.getZ(i) * (0.6 + 0.5 * k));
    }
    geo.computeVertexNormals();
    this.mesh = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ color: 0xffffff }), size);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.setColorAt(0, new T.Color(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.size = size;
    this.list = [];
    this.m = new T.Matrix4();
    this.q = new T.Quaternion();
    this.e = new T.Euler();
    this.s = V();
    scene.add(this.mesh);
  }
  add(o) {
    if (this.list.length >= this.size) this.list.shift();
    this.list.push({ p: o.pos.clone(), v: o.vel, r: V(rnd(0, 6), rnd(0, 6), rnd(0, 6)), w: V(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)), s: o.size, c: new T.Color(o.color), age: 0, life: o.life, trail: o.trail || 0, hot: o.hot || 0, next: 0, rest: false });
  }
  update(dt, puff) {
    let n = 0;
    for (const d of this.list) {
      d.age += dt;
      if (d.age > d.life) continue;
      this.list[n++] = d;
      if (!d.rest) {
        d.v.y -= 10.5 * dt;
        d.p.addScaledVector(d.v, dt);
        d.r.addScaledVector(d.w, dt);
        const g = height(d.p.x, d.p.z) + d.s * 0.35;
        if (d.p.y < g) {
          d.p.y = g;
          d.v.set(d.v.x * 0.45, abs(d.v.y) * 0.3, d.v.z * 0.45);
          d.w.multiplyScalar(0.45);
          if (abs(d.v.y) < 0.7) d.rest = true;
        }
        if (d.trail && d.age < 1.3) {
          d.next -= dt;
          if (d.next <= 0) {
            // Más seguido cuanto más rápido va, para que la estela sea continua.
            d.next = min(0.05, 0.16 / max(3, d.v.length()));
            puff(d);
          }
        }
      }
      const k = d.s * min(1, (d.life - d.age) * 2);
      this.m.compose(d.p, this.q.setFromEuler(this.e.set(d.r.x, d.r.y, d.r.z)), this.s.set(k, k, k));
      this.mesh.setMatrixAt(n - 1, this.m);
      this.mesh.setColorAt(n - 1, d.c);
    }
    this.list.length = n;
    this.mesh.count = n;
    if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Onda expansiva: un anillo rasante y una cúpula que se abren en un instante ----------
class Waves {
  constructor(scene) {
    const mat = (code) =>
      new T.ShaderMaterial({
        uniforms: { k: { value: 0 }, power: { value: 0 } },
        vertexShader: 'varying vec3 vP;varying vec3 vN;varying vec3 vE;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vE=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'uniform float k;uniform float power;varying vec3 vP;varying vec3 vN;varying vec3 vE;void main(){' + code + '}',
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      });
    this.pool = Array.from({ length: 3 }, () => {
      const ring = new T.Mesh(
          new T.RingGeometry(0.0, 1, 48, 1).rotateX(-PI / 2),
          mat('float r=length(vP.xz);float a=smoothstep(.62,.93,r)*(1.-smoothstep(.93,1.,r))*(1.-k)*(1.-k)*power;gl_FragColor=vec4(vec3(1.,.93,.8)*a,a);'),
        ),
        dome = new T.Mesh(
          new T.SphereGeometry(1, 24, 14, 0, PI * 2, 0, PI / 2),
          mat('float f=pow(1.-abs(dot(vN,vE)),3.2);float a=f*(1.-k)*(1.-k)*.55*power;gl_FragColor=vec4(vec3(1.,.95,.88)*a,a);'),
        );
      const g = new T.Group();
      g.add(ring, dome);
      g.visible = false;
      ring.renderOrder = dome.renderOrder = 4;
      scene.add(g);
      return { g, ring, dome, age: 9, life: 1, r: 1, power: 1 };
    });
  }
  add(p, r, life, power) {
    const w = this.pool.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a));
    Object.assign(w, { age: 0, life, r, power });
    w.g.position.copy(p);
    w.g.visible = true;
  }
  update(dt) {
    for (const w of this.pool) {
      if (!w.g.visible) continue;
      w.age += dt;
      const k = w.age / w.life;
      if (k >= 1) {
        w.g.visible = false;
        continue;
      }
      const r = w.r * (1 - (1 - k) ** 2.4) + 0.3;
      w.g.scale.set(r, r, r);
      for (const m of [w.ring, w.dome]) {
        m.material.uniforms.k.value = k;
        m.material.uniforms.power.value = w.power;
      }
    }
  }
}

export function makeBoom(scene, touch) {
  const size = touch ? 230 : 460,
    budget = touch ? 0.55 : 1,
    many = (k) => max(1, Math.round(k * budget));
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (n) => new T.InstancedBufferAttribute(new Float32Array(size * n), n).setUsage(T.DynamicDrawUsage),
    A = { center: attr(3), shape: attr(4), state: attr(4), tint: attr(3) };
  for (const [k, a] of Object.entries(A)) geo.setAttribute(k, a);
  geo.instanceCount = 0;
  const mat = new T.ShaderMaterial({
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { map: { value: null }, sun: { value: V(-0.54, 0.58, -0.91).normalize() } }]),
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });
  mat.uniforms.map.value = puffs(touch ? 128 : 256);
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.5;
  scene.add(mesh);
  const debris = new Debris(scene, touch ? 40 : 90),
    waves = new Waves(scene);
  // Las simuladas; mientras no terminaron de abrirse, o si el equipo no puede, quedan las bocanadas.
  const films = makeFilms(scene, touch, mat.uniforms.map.value, mat.uniforms.sun.value);
  let list = [];
  const shocks = [];
  const col = new T.Color();

  // o: pos, vel, life, size:[a,b], heat, cool (s hasta enfriarse), color, shade, alpha, drag, rise, delay
  function puff(o) {
    if (list.length >= size) list.shift();
    col.set(o.color ?? 0x3a3530);
    list.push({
      x: o.pos.x, y: o.pos.y, z: o.pos.z,
      vx: o.vel?.x || 0, vy: o.vel?.y || 0, vz: o.vel?.z || 0,
      age: -(o.delay || 0), life: o.life, a: o.size[0], b: o.size[1],
      heat: o.heat || 0, cool: o.cool || 0.6, r: col.r, g: col.g, bl: col.b,
      shade: o.shade ?? 1, alpha: o.alpha ?? 1, drag: o.drag || 0, rise: o.rise || 0,
      rot: rnd(0, PI * 2), spin: o.spin ?? rnd(-0.5, 0.5), frame: floor(rnd(0, 4)) + (o.loose ? 4 : 0), grow: o.grow ?? 2.6, far: 0,
      ground: height(o.pos.x, o.pos.z), wear: o.wear ?? 0.06,
    });
  }
  // Rastro de un cascote: humo fino; si está al rojo, una llama que se apaga.
  const trail = (d) =>
    puff({ pos: d.p, vel: V(rnd(-0.3, 0.3), rnd(0.1, 0.5), rnd(-0.3, 0.3)), life: rnd(0.8, 1.5) * d.trail, size: [d.s * 2 + 0.1, d.s * 4.5 + 0.46], heat: d.hot * max(0, 1 - d.age * 1.3), cool: 0.22, color: d.hot ? 0x2a2622 : 0x7b6b53, alpha: 0.26, drag: 1.5, rise: 0.3, wear: 0.32 });
  const spread = (up0, up1) => V(rnd(-1, 1), rnd(up0, up1), rnd(-1, 1)).normalize();

  // Explosión completa. k: tamaño (1 = granada). soil: cuánto suelo levanta. fuel: cuánto fuego.
  function burst(p, { k = 1, soil = 1, fuel = 0.4, smoke = 0.5, chunks = 10, chunk = 0x4a3c2a, hot = 0, dust = 0x8d7857, air = false, film = null } = {}) {
    const played = film && films.play(film.name, p, { ...film, air });
    const at = (x = 0, y = 0, z = 0) => V(p.x + x, p.y + y, p.z + z);
    waves.add(at(0, 0.12), 6.5 * k + 1.5, 0.34 + 0.05 * k, 0.5 + 0.12 * k);
    // La onda también empuja lo que hay alrededor: pasto, matas y banderas (main.js).
    shocks.push({ x: p.x, y: p.y, z: p.z, r: 5.5 * k + 1.5, k, age: 0, told: false });
    // Bola de fuego: sale de golpe, se frena en seco y sigue subiendo mientras se enfría.
    const F = many(5 + 13 * fuel);
    for (let i = 0; i < F && !played; i++) {
      const d = spread(-0.15, 1.1),
        out = rnd(0.35, 1);
      puff({
        pos: at(d.x * 0.3 * k, (0.3 + d.y * 0.3) * k, d.z * 0.3 * k),
        vel: d.multiplyScalar(out * (8 + 5 * fuel) * k),
        life: rnd(0.75, 1.5) * (0.65 + 0.6 * fuel) * (0.8 + 0.2 * k),
        size: [0.42 * k, rnd(1.15, 1.75) * k * (0.75 + 0.45 * fuel)],
        heat: rnd(0.85, 1),
        cool: rnd(0.26, 0.6) * (0.55 + 0.85 * fuel) * (0.8 + 0.2 * k),
        color: fuel > 0.6 ? 0x1d1a18 : 0x4a4138,
        alpha: 0.95,
        drag: 5.2 / Math.sqrt(k),
        rise: 1.6 + 1.6 * fuel,
        grow: 3.4,
        spin: rnd(-1.4, 1.4),
      });
    }
    // Chorros de tierra: rayos de bocanadas que salen juntas y se separan por velocidad.
    if (soil > 0) {
      const J = many((played ? 5 : 7) * soil * (fuel > 0.9 && played ? 0.4 : 1));
      for (let j = 0; j < J; j++) {
        const a = (j / J) * PI * 2 + rnd(-0.35, 0.35),
          lean = rnd(0.18, 0.75),
          dir = V(cos(a) * lean, 1, sin(a) * lean).normalize(),
          top = rnd(6, 11.5) * Math.sqrt(k),
          steps = many(4);
        for (let i = 0; i < steps; i++) {
          const f = (i + 1) / steps;
          puff({ pos: at(dir.x * 0.2, 0.1, dir.z * 0.2), vel: V(dir.x, dir.y, dir.z).multiplyScalar(top * (0.35 + 0.65 * f)), life: rnd(0.9, 1.7), size: [(0.42 - 0.2 * f) * k, (1.15 - 0.55 * f) * k], color: random() < 0.4 ? 0x5a4934 : dust, alpha: 0.95, drag: 1.5, rise: -5.5, grow: 2, wear: 0.12 });
        }
      }
    }
    // Polvo rasante que corre por el suelo detrás de la onda.
    if (!air)
      for (let i = 0, R = many(played ? (fuel > 0.9 ? 6 : 8 + 5 * k) : 15 + 5 * k); i < R; i++) {
        const a = (i / R) * PI * 2 + rnd(-0.12, 0.12);
        puff({ pos: at(cos(a) * 0.5 * k, 0.22 * k, sin(a) * 0.5 * k), vel: V(cos(a), rnd(0.02, 0.12), sin(a)).multiplyScalar(rnd(9, 15) * Math.sqrt(k)), life: rnd(1.1, 2.1), size: [0.35 * k, rnd(1.2, 2.0) * k], color: dust, alpha: 0.62, drag: 3.3, rise: 0.25, grow: 2.2, wear: 0.1 });
      }
    // Columna de humo que queda y se inclina con el viento.
    for (let i = 0, S = played ? 0 : many(6 + 14 * smoke); i < S; i++) {
      const h = i / S;
      puff({
        pos: at(rnd(-0.45, 0.45) * k, rnd(0.2, 0.9) * k, rnd(-0.45, 0.45) * k),
        vel: V(rnd(-1.5, 1.5), rnd(0.5, 5.2) * (0.6 + 0.6 * smoke), rnd(-1.5, 1.5)),
        delay: 0.08 + h * (0.25 + 1.1 * smoke),
        life: rnd(2.4, 3.8) * (0.7 + 0.9 * smoke),
        size: [0.55 * k, rnd(1.7, 2.7) * k * (0.8 + 0.35 * smoke)],
        heat: h < 0.3 ? 0.55 * fuel : 0,
        cool: 0.4,
        color: random() < 0.4 ? 0x332e29 : fuel > 0.6 ? 0x4c4640 : random() < 0.5 ? 0x857763 : 0x6d6151,
        alpha: 0.6,
        wear: 0.16,
        drag: 0.9,
        rise: 0.7,
        grow: 1.7,
      });
    }
    // Cascotes: tierra y piedra, o chapa al rojo que deja humo.
    for (let i = 0, C = many(chunks); i < C; i++) {
      const d = spread(0.35, 1.7),
        big = random();
      debris.add({ pos: at(d.x * 0.3, 0.35, d.z * 0.3), vel: d.multiplyScalar(rnd(5, 14) * (0.75 + 0.25 * k)), size: (0.035 + 0.085 * big * big) * (0.7 + 0.3 * k), color: random() < 0.5 ? chunk : 0x2c2620, life: rnd(3.5, 6.5), trail: i < C * (played ? 0.28 : 0.45) ? 0.6 + 0.4 * hot : 0, hot: hot && random() < 0.7 ? hot : 0 });
    }
  }
  // Fuego que queda ardiendo un rato en el suelo o sobre una chapa.
  function flame(p, s = 0.5, smoky = true) {
    puff({ pos: V(p.x + rnd(-0.25, 0.25) * s, p.y, p.z + rnd(-0.25, 0.25) * s), vel: V(rnd(-0.2, 0.2), rnd(1.1, 2.1), rnd(-0.2, 0.2)), life: rnd(0.45, 0.8), size: [0.5 * s, 0.95 * s], heat: 0.95, cool: rnd(0.35, 0.6), color: 0x1c1917, alpha: 0.85, rise: 1.4, drag: 0.6, spin: rnd(-1.6, 1.6), wear: 0.14 });
    if (smoky && random() < 0.6 * budget + 0.2) puff({ pos: V(p.x, p.y + 0.5 * s, p.z), vel: V(rnd(-0.3, 0.3), rnd(1.6, 2.6), rnd(-0.3, 0.3)), life: rnd(2.4, 4), size: [0.42 * s, rnd(1.7, 2.6) * s], color: 0x211e1b, alpha: 0.6, rise: 0.4, drag: 0.5, delay: 0.12, grow: 1.6 });
  }
  function haze(p, s, color, alpha, up = 1.8) {
    puff({ pos: p, vel: V(rnd(-0.3, 0.3), rnd(0.7, 1.3) * up, rnd(-0.3, 0.3)), life: rnd(2, 3.4), size: [0.4 * s, rnd(1.5, 2.3) * s], color, alpha, rise: 0.3, drag: 0.7, grow: 1.6 });
  }

  function update(dt, cam) {
    films.update(dt, cam);
    for (const q of shocks) q.age += dt;
    while (shocks.length && shocks[0].age > 0.9) shocks.shift();
    debris.update(dt, trail);
    waves.update(dt);
    let w = 0;
    const cx = cam?.position?.x ?? 0,
      cy = cam?.position?.y ?? 0,
      cz = cam?.position?.z ?? 0;
    for (const q of list) {
      q.age += dt;
      if (q.age >= q.life) continue;
      list[w++] = q;
      if (q.age < 0) {
        q.far = -1;
        continue;
      }
      const f = Math.exp(-q.drag * dt);
      q.vx = q.vx * f + 0.22 * dt; // viento
      q.vz = q.vz * f + 0.1 * dt;
      q.vy = q.vy * f + q.rise * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.y < q.ground + 0.05) q.y = q.ground + 0.05;
      q.rot += q.spin * dt * (1 - 0.6 * (q.age / q.life));
      q.far = (q.x - cx) ** 2 + (q.y - cy) ** 2 + (q.z - cz) ** 2;
    }
    list.length = w;
    list.sort((a, b) => b.far - a.far);
    const C = A.center.array,
      S = A.shape.array,
      K = A.state.array,
      N = A.tint.array;
    let n = 0;
    for (const q of list) {
      if (q.age < 0) continue;
      const t = q.age / q.life;
      C[n * 3] = q.x;
      C[n * 3 + 1] = q.y;
      C[n * 3 + 2] = q.z;
      S[n * 4] = q.a + (q.b - q.a) * (1 - (1 - t) ** q.grow);
      S[n * 4 + 1] = q.rot;
      S[n * 4 + 2] = q.frame;
      S[n * 4 + 3] = q.ground;
      K[n * 4] = q.wear + (0.96 - q.wear) * t ** 1.5;
      K[n * 4 + 1] = q.heat * max(0, 1 - q.age / q.cool) ** 0.75;
      K[n * 4 + 2] = q.alpha * min(1, q.age / 0.04 + (q.heat ? 1 : 0.15)) * (1 - t ** 3);
      K[n * 4 + 3] = q.shade;
      N[n * 3] = q.r;
      N[n * 3 + 1] = q.g;
      N[n * 3 + 2] = q.bl;
      n++;
    }
    geo.instanceCount = n;
    mesh.visible = n > 0;
    if (n) for (const a of Object.values(A)) a.needsUpdate = true;
  }
  return {
    burst, flame, haze, puff, update, debris, films, shocks,
    get count() {
      return list.length;
    },
    clear() {
      list = [];
      debris.list.length = 0;
      films.clear();
      shocks.length = 0;
      update(0);
    },
  };
}
