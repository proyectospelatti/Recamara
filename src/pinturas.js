// Pinturas de arma: adornos que se ganan jugando (rangos.js, COSMETICOS). Cada una es un dibujo que se repite sin
// costura, hecho por código; sobre el arma se pone en el polímero, la madera y el pavonado, y el desgaste de los
// cantos queda por encima, como en una pintura de verdad. No agrega mallas: solo cambia el material de las piezas.
import * as T from 'three';
import { materialFor } from './parts.js';

const N = 256;
// Ruido que se repite cada p casilleros.
function ruido(p, semilla) {
  const g = new Float32Array(p * p);
  let s = semilla * 7919 + 17;
  for (let i = 0; i < g.length; i++) (s = (Math.imul(s, 1664525) + 1013904223) >>> 0), (g[i] = s / 4294967296);
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * p,
      y = (((v % 1) + 1) % 1) * p,
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      fa = a * a * (3 - 2 * a),
      fb = b * b * (3 - 2 * b),
      at = (m, n) => g[(n % p) * p + (m % p)];
    return (at(i, j) * (1 - fa) + at(i + 1, j) * fa) * (1 - fb) + (at(i, j + 1) * (1 - fa) + at(i + 1, j + 1) * fa) * fb;
  };
}
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const loma = (u, v, n) => n[0](u, v) * 0.55 + n[1](u, v) * 0.3 + n[2](u, v) * 0.15;
const capas = (k) => [ruido(4, k), ruido(8, k + 1), ruido(18, k + 2)];
// Manchas en varias capas: cada una tapa a la de abajo donde su ruido pasa el corte.
const manchas = (fondo, lista, estira = 1) => {
  const c = lista.map(([color, corte], i) => [hex(color), corte, capas(11 + i * 5)]),
    f = hex(fondo);
  return (u, v) => {
    let out = f;
    for (const [color, corte, n] of c) if (loma(u, v * estira, n) > corte) out = color;
    return out;
  };
};
// Curvas de nivel finas sobre un fondo.
const niveles = (fondo, fondo2, linea, pasos, acento) => {
  const n = capas(41),
    [a, b, l, z] = [fondo, fondo2, linea, acento ?? linea].map(hex);
  return (u, v) => {
    const h = loma(u, v, n) * pasos,
      d = Math.abs(h - Math.round(h)),
      e = 0.004 * pasos,
      grad = Math.hypot(loma(u + 0.004, v, n) - loma(u - 0.004, v, n), loma(u, v + 0.004, n) - loma(u, v - 0.004, n)) * pasos * 0.5 + 1e-4,
      w = Math.max(0, 1 - d / Math.max(e, grad * 1.15)),
      gorda = Math.round(h) % 4 === 0,
      k = Math.min(1, w * (gorda ? 1.5 : 0.8)),
      base = a.map((q, i) => q + (b[i] - q) * Math.min(1, Math.max(0, h / pasos)));
    return base.map((q, i) => q + ((gorda ? z : l)[i] - q) * k);
  };
};
const astillas = (colores) => {
  // Celdas de bordes rectos: cada una toma un color.
  const p = 7,
    r1 = ruido(p, 71),
    r2 = ruido(p, 72),
    r3 = ruido(p, 73),
    cs = colores.map(hex);
  return (u, v) => {
    let best = 9,
      k = 0;
    const x = u * p,
      y = v * p;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const m = Math.floor(x) + i,
          n = Math.floor(y) + j,
          cu = (((m % p) + p) % p) / p,
          cv = (((n % p) + p) % p) / p,
          dx = m + r1(cu, cv) - x,
          dy = (n + r2(cu, cv) - y) * 1.7,
          d = Math.abs(dx) + Math.abs(dy);
        if (d < best) (best = d), (k = r3(cu, cv));
      }
    return cs[Math.min(cs.length - 1, Math.floor(k * cs.length))];
  };
};
const DIBUJOS = {
  monte: () => manchas(0x5b6440, [[0x3f4a2d, 0.52], [0x6f5b3c, 0.6], [0x2b2f22, 0.66]]),
  quebrada: () => manchas(0xb08a5c, [[0x8c5a38, 0.53], [0xd0b283, 0.6], [0x5f4230, 0.67]]),
  litoral: () => manchas(0x6f8791, [[0x44606c, 0.52], [0xb7b39c, 0.61], [0x263a44, 0.665]], 2),
  escarcha: () => astillas([0xe4e8ea, 0xc3cdd2, 0x98a7b0, 0xf4f6f6, 0x6f7f8a]),
  nocturno: () => astillas([0x1d2430, 0x2a3445, 0x161b24, 0x39475d, 0x10141b]),
  curvas: () => niveles(0x232b27, 0x3a463c, 0xa79a72, 13, 0xd8c891),
  cota17: () => niveles(0x14110d, 0x33240f, 0xefb85c, 11, 0xff8a3c),
};
const datos = new Map();
function pinta(id) {
  if (datos.has(id)) return datos.get(id);
  const f = DIBUJOS[id](),
    out = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const c = f(x / N, y / N),
        i = (y * N + x) * 4;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = 255;
    }
  datos.set(id, out);
  return out;
}
export const esPintura = (id) => Object.hasOwn(DIBUJOS, id);
// Imagen para el menú (data:). De fábrica: polímero negro con sus rayas de agarre.
const imagenes = new Map();
export function muestra(id) {
  if (imagenes.has(id)) return imagenes.get(id);
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  if (esPintura(id)) x.putImageData(new ImageData(pinta(id), N, N), 0, 0);
  else {
    const g = x.createLinearGradient(0, 0, N, N);
    g.addColorStop(0, '#3a3e3d');
    g.addColorStop(1, '#17191a');
    x.fillStyle = g;
    x.fillRect(0, 0, N, N);
    x.strokeStyle = '#ffffff12';
    x.lineWidth = 5;
    for (let i = -N; i < N * 2; i += 15) x.beginPath(), x.moveTo(i, 0), x.lineTo(i - 60, N), x.stroke();
  }
  const url = c.toDataURL('image/png');
  imagenes.set(id, url);
  return url;
}
const texturas = new Map();
function textura(id) {
  if (texturas.has(id)) return texturas.get(id);
  const t = new T.DataTexture(new Uint8Array(pinta(id).buffer), N, N);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  texturas.set(id, t);
  return t;
}
// Qué materiales se pintan y cuánto tapa: en el pavonado se deja ver algo del metal.
const TAPA = { polymer: 0.96, wood: 0.96, metal: 0.86, paint: 0.96 };
const materiales = new Map();
function pintado(estilo, id) {
  const key = estilo + '/' + id;
  if (materiales.has(key)) return materiales.get(key);
  const base = materialFor(estilo),
    m = base.clone(),
    tex = textura(id);
  m.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r);
    s.uniforms.pinMap = { value: tex };
    // El dibujo reemplaza el color de la pieza y conserva el grano de su textura. Va antes del desgaste.
    s.fragmentShader =
      'uniform sampler2D pinMap;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 grano=texture2D(map,vMapUv).rgb;
          float g=clamp(dot(grano,vec3(.333))*1.6+.38,.45,1.25);
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(pinMap,vMapUv*.62).rgb*g*.82,${TAPA[estilo].toFixed(2)});
        }`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor*=.35;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=max(roughnessFactor,.52);');
  };
  m.customProgramCacheKey = () => 'pintura-' + estilo;
  m.userData.estilo = estilo;
  materiales.set(key, m);
  return m;
}
// Deja listos los programas de la placa de video, así la primera arma pintada que aparece no traba la partida.
let tibio = false;
export function calentar(renderer, scene, cam) {
  if (tibio) return;
  tibio = true;
  const g = new T.Group(),
    geo = new T.BufferGeometry();
  for (const e in TAPA) g.add(new T.Mesh(geo, pintado(e, 'monte')));
  renderer.compile(g, cam, scene);
}
const deQue = new Map(); // material original → su estilo
// Pone (o saca) la pintura de un arma hecha con rifle(). Se puede llamar en cada cuadro: si no cambió nada, sale.
export function pintar(gun, id) {
  id = esPintura(id) ? id : '';
  if ((gun.userData.pintura || '') === id) return;
  gun.userData.pintura = id;
  // Las variantes se agregan recién cuando se usan: variants.js vuelve a llamar.
  gun.userData.repinta = () => repinta(gun);
  repinta(gun);
}
function repinta(gun) {
  const id = gun.userData.pintura;
  if (!deQue.size) for (const e in TAPA) deQue.set(materialFor(e), e);
  for (const o of gun.children)
    if (o.name.startsWith('variant') || o.name === 'sight')
      o.traverse((m) => {
        if (!m.isMesh) return;
        const estilo = m.userData.estilo ?? deQue.get(m.material);
        if (!estilo) return;
        m.userData.estilo = estilo;
        m.material = id ? pintado(estilo, id) : materialFor(estilo);
      });
}
