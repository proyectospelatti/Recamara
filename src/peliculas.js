// Explosiones simuladas de verdad (herramientas/explosiones/fluido.c): cada una es una película de 6×6 cuadros con el
// humo, cuánta luz le llega de cada lado, el fuego y hacia dónde se mueve cada punto. Acá se la reproduce en un solo
// cartel que mira a la cámara: entre cuadro y cuadro el humo se corre siguiendo su movimiento, el sol lo ilumina desde
// donde está en el mapa y el fuego lo alumbra por dentro. Todas van en una sola llamada de dibujo.
import { unaVez, gastar, justito } from './memoria.js';
import * as T from 'three';
import { track, openPhoto } from './fotos.js';
import { windAt } from './banderas.js';
import granadaA from './texturas/pelicula_granada_a.webp';
import granadaB from './texturas/pelicula_granada_b.webp';
import proyectilA from './texturas/pelicula_proyectil_a.webp';
import proyectilB from './texturas/pelicula_proyectil_b.webp';
import combustibleA from './texturas/pelicula_combustible_a.webp';
import combustibleB from './texturas/pelicula_combustible_b.webp';

const { min, max, sqrt, random } = Math;
// size: metros que abarca el cuadro; end: segundos; brillo del fuego. Lo mismo que en fluido.c.
export const FILMS = {
  granada: { i: 0, size: 10.5, end: 2.4, files: [granadaA, granadaB], fire: 1.25 },
  proyectil: { i: 1, size: 10, end: 2.9, files: [proyectilA, proyectilB], fire: 1.6 },
  combustible: { i: 2, size: 12.5, end: 3.8, files: [combustibleA, combustibleB], fire: 1.9 },
};
const COUNT = 36,
  START = 0.018,
  BEND = 1 / 1.55;
// En qué cuadro va la película a los t segundos.
export const frameAt = (t, end) => min(COUNT - 1, COUNT * max(0, (t - START) / (end - START)) ** BEND);

async function unpack(side) {
  const data = new Uint8Array(side * side * 4 * 6),
    c = document.createElement('canvas'),
    g = c.getContext('2d', { willReadFrequently: true });
  c.width = c.height = side * 2;
  for (const { i, files } of Object.values(FILMS))
    for (let f = 0; f < 2; f++) {
      const im = await openPhoto(files[f]);
      g.drawImage(im, 0, 0, side * 2, side * 2);
      im.close?.();
      gastar(files[f]);
      // Cuatro planos grises, dos arriba y dos abajo: uno por canal.
      for (let q = 0; q < 4; q++) {
        const src = g.getImageData((q & 1) * side, (q >> 1) * side, side, side).data;
        for (let n = 0, o = (i * 2 + f) * side * side * 4 + q; n < src.length; n += 4, o += 4) data[o] = src[n];
        await new Promise((r) => setTimeout(r));
      }
    }
  c.width = c.height = 0;
  const t = new T.DataArrayTexture(data, side, side, 6);
  t.format = T.RGBAFormat;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return unaVez(t);
}

const vertex = /* glsl */ `
attribute vec4 place;  // base, y tamaño
attribute vec4 play;   // cuadro, película, espejo, opacidad
attribute vec4 look;   // color del humo, fuego
attribute vec2 more;   // en el aire (sin piso), semilla
varying vec2 vUv;
flat varying vec4 vPlay;
varying vec4 vLook;
varying vec2 vMore;
varying vec3 vSun;
varying float vNear;
uniform vec3 sun;
#include <fog_pars_vertex>
void main() {
  vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]),
       right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + vec3(1e-5, 0.0, 0.0)),
       camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // Parado sobre el piso; visto desde arriba se recuesta algo hacia la cámara.
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), camUp, 0.45 * abs(eye.y)));
  float far = distance(cameraPosition, place.xyz), low = 0.07;
  // El cartel sigue un poco por debajo del piso: ahí va la parte de la nube que está más cerca de uno.
  float h = (position.y * 0.5 + 0.5) * (1.0 + low) - low;
  vec3 world = place.xyz + (right * position.x * 0.5 + up * (h - 0.06 * more.x)) * place.w;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // La nube tiene cuerpo: tapa también lo que está hasta un radio más cerca que su centro.
  vec4 front = projectionMatrix * vec4(mvPosition.xy, min(mvPosition.z + min(place.w * 0.2, far * 0.45), -0.08), 1.0);
  gl_Position.z = front.z / front.w * gl_Position.w;
  vUv = vec2(position.x * 0.5 + 0.5, 1.0 - h);
  if (play.z < 0.0) vUv.x = 1.0 - vUv.x;
  vSun = vec3(dot(sun, right) * play.z, dot(sun, up), dot(sun, cross(right, up)));
  vNear = smoothstep(0.4, 2.2, -mvPosition.z);
  vPlay = play; vLook = look; vMore = more;
  #include <fog_vertex>
}`;
const fragment = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray film;
uniform sampler2D grain;
uniform vec3 sunColor;
uniform vec3 airColor;
varying vec2 vUv;
flat varying vec4 vPlay;
varying vec4 vLook;
varying vec2 vMore;
varying vec3 vSun;
varying float vNear;
#include <common>
#include <fog_pars_fragment>
vec2 cell(vec2 uv, float f) {
  // Un margen de medio punto para no leer el cuadro de al lado.
  uv = clamp(uv, 0.004, 0.996);
  return (vec2(mod(f, 6.0), floor(f / 6.0)) + uv) / 6.0;
}
void main() {
  // El borde de abajo es redondo, como la base de la nube vista desde arriba, y se deshace contra el suelo.
  float side = vUv.x * 2.0 - 1.0, h = 1.0 - vUv.y, foot = h + 0.07 * (1.0 - side * side) * (1.0 - vMore.x) * max(0.0, 1.0 - h);
  if (foot < 0.0) discard;
  vec2 at = vec2(vUv.x, 1.0 - foot);
  float f0 = floor(vPlay.x), f1 = min(35.0, f0 + 1.0), w = vPlay.x - f0, a = vPlay.y * 2.0, b = a + 1.0;
  vec2 m0 = (texture(film, vec3(cell(at, f0), b)).ba - 0.502) * 0.12, m1 = (texture(film, vec3(cell(at, f1), b)).ba - 0.502) * 0.12;
  vec2 u0 = at - m0 * w, u1 = at + m1 * (1.0 - w);
  vec4 A = mix(texture(film, vec3(cell(u0, f0), a)), texture(film, vec3(cell(u1, f1), a)), w);
  vec4 B = mix(texture(film, vec3(cell(u0, f0), b)), texture(film, vec3(cell(u1, f1), b)), w);
  // Detalle fino que viaja con el humo: carcome los bordes y da textura de cerca.
  float g = texture2D(grain, vUv * 1.7 + vMore.y - vec2(0.0, vPlay.x * 0.004)).a - 0.5, g2 = texture2D(grain, vUv * 4.1 - vMore.y).a - 0.5;
  float d = A.a, rough = (g * 0.75 + g2 * 0.45) * d * (1.0 - d) * 2.2;
  float al = clamp(d + rough, 0.0, 1.0) * vPlay.w * vNear;
  // En el aire no hay piso que corte la nube: se desvanece por abajo.
  al *= mix(smoothstep(-0.01, 0.075, foot + (g * 0.8 + g2 * 0.4) * 0.09), smoothstep(0.0, 0.16, h), vMore.x);
  // Lo que quedó tibio ya no brilla: es humo.
  float e = max(0.0, pow(max(0.0, B.r) / 0.62, 2.22) - 0.045) * vLook.w;
  if (al < 0.004 && e < 0.004) discard;
  vec3 s = vSun, q = s * s;
  float back = (1.0 - d * 0.82) * 0.75;
  float lit = q.x * (s.x > 0.0 ? A.r : A.g) + q.y * (s.y > 0.0 ? A.b : 0.15) + q.z * (s.z > 0.0 ? B.g : back);
  vec3 tint = vLook.rgb;
  vec3 smoke = tint * (sunColor * lit * (1.0 + g * 0.35 + g2 * 0.3) + airColor * (0.34 + 0.66 * A.b));
  // El fuego alumbra el humo que lo rodea.
  float glow = min(1.0, pow(max(0.0, textureLod(film, vec3(cell(at, f0), b), 4.0).r) / 0.62, 2.4) * vLook.w);
  smoke += (tint * 0.6 + 0.12) * vec3(2.6, 0.92, 0.24) * glow;
  e *= 1.0 + g * 0.7 + g2 * 0.5;
  vec3 fire = 1.0 - exp(-e * vec3(6.4, 1.75, 0.34) * (0.55 + 0.9 * sqrt(e)));
  #ifdef USE_FOG
    float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    smoke = mix(smoke, fogColor, ff);
    fire *= 1.0 - ff * 0.7;
  #endif
  float hot = clamp(max(fire.r, fire.g), 0.0, 1.0);
  vec3 c = linearToOutputTexel(vec4(smoke, 1.0)).rgb * al * (1.0 - hot * 0.9) + linearToOutputTexel(vec4(fire, 1.0)).rgb * vNear * vPlay.w;
  gl_FragColor = vec4(c, max(al, hot * vNear * vPlay.w));
}`;

// alListo: para mandar la película a la placa enseguida y no guardarla dos veces hasta la primera explosión.
let alListo = null;
export const alAbrirPelicula = (f) => (alListo = f);
export function makeFilms(scene, touch, grain, sunDir) {
  const most = touch ? 5 : 9,
    geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const [k, n] of [['place', 4], ['play', 4], ['look', 4], ['more', 2]]) geo.setAttribute(k, (A[k] = new T.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(T.DynamicDrawUsage)));
  geo.instanceCount = 0;
  const mat = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { film: { value: null }, grain: { value: null }, sun: { value: sunDir.clone() }, sunColor: { value: new T.Color(1.5, 1.32, 1.08) }, airColor: { value: new T.Color(0.42, 0.47, 0.55) } }]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    }),
    mesh = new T.Mesh(geo, mat);
  mat.uniforms.grain.value = grain;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.4;
  mesh.visible = false;
  scene.add(mesh);
  let list = [],
    ready = false;
  track(
    unpack(justito ? 512 : touch ? 1024 : 1536).then((t) => {
      mat.uniforms.film.value = t;
      ready = true;
      alListo?.(t);
    }),
  );
  const wind = {},
    col = new T.Color();
  return {
    get ready() {
      return ready;
    },
    mesh,
    // k: tamaño; tint: color del humo; air: lejos del piso.
    play(name, p, { k = 1, tint = 0x4a443e, air = false, fire = 1, delay = 0 } = {}) {
      const f = FILMS[name];
      if (!ready || !f) return false;
      if (list.length >= most) list.shift();
      col.set(tint);
      list.push({ f, x: p.x, y: p.y, z: p.z, k, size: f.size * k, age: -delay, slow: sqrt(max(0.5, k)) * (0.94 + 0.12 * random()), flip: random() < 0.5 ? -1 : 1, r: col.r, g: col.g, b: col.b, fire: f.fire * fire, air: air ? 1 : 0, seed: random(), far: 0 });
      return true;
    },
    update(dt, cam) {
      if (!list.length) return void (mesh.visible = false);
      windAt(performance.now() / 1000, wind);
      let w = 0;
      for (const q of list) {
        q.age += dt;
        // Con la película terminada el humo sigue abriéndose y se deshace.
        if (q.age < q.f.end * q.slow * 2.3) list[w++] = q;
      }
      list.length = w;
      const c = cam.position;
      for (const q of list) q.far = (q.x - c.x) ** 2 + (q.z - c.z) ** 2;
      list.sort((a, b) => b.far - a.far);
      let n = 0;
      for (const q of list) {
        if (q.age < 0) continue;
        const t = q.age / q.slow,
          u = t / q.f.end,
          away = max(0, t - 0.5) * 0.16 * wind.speed;
        A.place.setXYZW(n, q.x + away * 0.62, q.y, q.z + away * 0.78, q.size * (1 + 0.16 * max(0, u - 0.6)));
        A.play.setXYZW(n, frameAt(t, q.f.end), q.f.i, q.flip, 1 - T.MathUtils.smoothstep(u, 0.8, 2.3));
        A.look.setXYZW(n, q.r, q.g, q.b, q.fire);
        A.more.setXY(n, q.air, q.seed);
        n++;
      }
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n) for (const a of Object.values(A)) a.needsUpdate = true;
    },
    clear() {
      list = [];
      mesh.visible = false;
    },
  };
}
