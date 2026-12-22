import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const V = (...p) => new T.Vector3(...p),
  rad = Math.PI / 2,
  group = () => new T.Group();

const matCache = new Map(),
  envCache = new WeakMap();

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hash2(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi,
    ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period,
    x1 = (x0 + 1) % period,
    y0 = ((yi % period) + period) % period,
    y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed),
    b = hash2(x1, y0, seed),
    c = hash2(x0, y1, seed),
    d = hash2(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(u, v, base, seed, oct = 4) {
  let sum = 0,
    amp = 0.5,
    norm = 0,
    freq = base;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(u * freq, v * freq, freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
function makeTex(data, n, srgb = false, repeat = 1) {
  const t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Genera mapas PBR (albedo neutro, bump y rugosidad) sin assets externos.
function buildSet(style) {
  const n = 256,
    alb = new Uint8Array(n * n * 4),
    bump = new Uint8Array(n * n * 4),
    rough = new Uint8Array(n * n * 4),
    r = rng(style.length * 9173 + style.charCodeAt(0) * 131);
  const clampB = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const put = (i, a, b, ro) => {
    const A = clampB(a),
      B = clampB(b),
      R = clampB(ro);
    alb.set([A, A, A, 255], i);
    bump.set([B, B, B, 255], i);
    rough.set([R, R, R, 255], i);
  };
  if (style === 'metal' || style === 'steel') {
    const isSteel = style === 'steel';
    const streak = new Float32Array(n);
    for (let y = 0; y < n; y++) streak[y] = (r() - 0.5) * 2;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const brush = streak[y] * 0.45 + (vnoise(u * 8, v * 96, 96, 17) - 0.5) * 0.7;
        const mottle = fbm(u, v, 6, 43, 3) - 0.5;
        const speck = r() > 0.996 ? (r() - 0.5) * 2 : 0;
        const baseA = isSteel ? 236 : 222;
        const a = baseA + brush * (isSteel ? 22 : 16) + mottle * (isSteel ? 14 : 24) + speck * 35;
        const b = 128 + brush * 48 + mottle * 26 + speck * 60;
        const ro = (isSteel ? 56 : 96) - brush * 12 + mottle * 28;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 1.5),
      bumpMap = makeTex(bump, n, false, 1.5),
      roughnessMap = makeTex(rough, n, false, 1.5);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: isSteel ? 0.0009 : 0.0014,
      roughnessMap,
      roughness: 1,
      metalness: isSteel ? 0.86 : 0.64,
      envMapIntensity: isSteel ? 1.05 : 0.82,
    });
  }
  if (style === 'wood') {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const warp = fbm(u, v, 4, 71, 3) * 0.42;
        const ring = Math.sin((v * 14 + warp * 9) * Math.PI * 2) * 0.5 + 0.5;
        const pore = vnoise(u * 48, v * 16, 48, 103);
        const streak = fbm(u, v, 8, 211, 2);
        const a = 186 + ring * 54 + streak * 24 - (pore > 0.78 ? 38 : 0);
        const b = 112 + ring * 44 - (pore > 0.78 ? 55 : 0);
        const ro = 132 + (1 - ring) * 28 + (pore > 0.78 ? 42 : 0);
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 1.2),
      bumpMap = makeTex(bump, n, false, 1.2),
      roughnessMap = makeTex(rough, n, false, 1.2);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0022,
      roughnessMap,
      roughness: 1,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
  }
  if (style === 'polymer') {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const stipple = (r() - 0.5) * 0.7 + (vnoise(u * 64, v * 64, 64, 157) - 0.5) * 0.9;
        const mott = fbm(u, v, 8, 193, 3) - 0.5;
        const a = 228 + stipple * 22 + mott * 18;
        const b = 128 + stipple * 68;
        const ro = 198 + mott * 24 - stipple * 14;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 2),
      bumpMap = makeTex(bump, n, false, 2),
      roughnessMap = makeTex(rough, n, false, 2);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0024,
      roughnessMap,
      roughness: 1,
      metalness: 0.04,
      envMapIntensity: 0.35,
    });
  }
  if (style === 'rubber') {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const grain = (r() - 0.5) * 0.9;
        const mott = fbm(u, v, 10, 311, 3) - 0.5;
        const a = 220 + grain * 24 + mott * 28;
        const b = 128 + grain * 70 + mott * 26;
        const ro = 230 + mott * 16 - grain * 10;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 2.5),
      bumpMap = makeTex(bump, n, false, 2.5),
      roughnessMap = makeTex(rough, n, false, 2.5);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0028,
      roughnessMap,
      roughness: 1,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
  }
  if (style === 'canvas') {
    // Lona militar tejida: trama cruzada, pliegues suaves y acabado mate.
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const warp = Math.sin(u * 128 * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(v * 128 * Math.PI * 2) * 0.5 + 0.5;
        const weave = (x + y) % 2 ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3;
        const crease = fbm(u, v, 4, 613, 3) - 0.5;
        const dirt = fbm(u, v, 9, 733, 3) - 0.5;
        const a = 212 + (weave - 0.5) * 30 + crease * 32 + dirt * 22;
        const b = 128 + (weave - 0.5) * 58 + crease * 42;
        const ro = 236 + dirt * 18 - weave * 10;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 3),
      bumpMap = makeTex(bump, n, false, 3),
      roughnessMap = makeTex(rough, n, false, 3);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0034,
      roughnessMap,
      roughness: 1,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
  }
  if (style === 'tread') {
    // Caucho pesado con textura rugosa, polvo en grietas y desgaste en aristas.
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const grain = (r() - 0.5) * 0.9 + (vnoise(u * 48, v * 48, 48, 823) - 0.5) * 0.7;
        const mud = fbm(u, v, 6, 881, 4);
        const pit = vnoise(u * 24, v * 24, 24, 919);
        const a = 204 + grain * 24 + (mud - 0.5) * 44 - (pit > 0.8 ? 30 : 0);
        const b = 128 + grain * 78 + (mud - 0.5) * 38 - (pit > 0.8 ? 48 : 0);
        const ro = 224 + (mud - 0.5) * 28 - grain * 10;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 2),
      bumpMap = makeTex(bump, n, false, 2),
      roughnessMap = makeTex(rough, n, false, 2);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0042,
      roughnessMap,
      roughness: 1,
      metalness: 0.04,
      envMapIntensity: 0.24,
    });
  }
  if (style === 'armor') {
    // Blindaje laminado (RHA): textura martillada/picada, cordones de soldadura, chorreaduras y polvo.
    const streak = new Float32Array(n);
    for (let x = 0; x < n; x++) streak[x] = (r() - 0.5) * 2;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n,
          v = y / n;
        const roll = fbm(u, v, 6, 401, 4) - 0.5;
        const pit = vnoise(u * 36, v * 36, 36, 443) - 0.5;
        const drip = streak[x] * 0.35 * (0.4 + 0.6 * fbm(u, v * 0.35, 4, 479, 2));
        const fine = (r() - 0.5) * 0.45;
        const weld =
          x < 3 || x > 252 || y < 3 || y > 252 || Math.abs(x - 128) < 2 || Math.abs(y - 128) < 2
            ? Math.sin((x + y) * 1.4) * 0.5 + 0.5
            : 0;
        const wear = weld > 0.2 && roll > -0.02 ? 20 : 0;
        const scratch = vnoise(u * 96, v * 8, 96, 521) > 0.91 && pit > 0.05 ? 24 : 0;
        const a = 216 + roll * 36 + pit * 20 - drip * 22 + fine * 14 - weld * 16 + wear + scratch;
        const b = 128 + roll * 44 + pit * 36 + fine * 22 + weld * 58 + scratch * 0.8;
        const ro = 148 + roll * 42 + drip * 26 - wear * 1.8 - scratch * 1.6;
        put(4 * (y * n + x), a, b, ro);
      }
    const map = makeTex(alb, n, true, 2),
      bumpMap = makeTex(bump, n, false, 2),
      roughnessMap = makeTex(rough, n, false, 2);
    return new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.0045,
      roughnessMap,
      roughness: 1,
      metalness: 0.32,
      envMapIntensity: 0.68,
    });
  }
  // 'paint': chapa militar pintada con desgaste sutil, chorreaduras, rayones, uniones de panel y remaches.
  const streak = new Float32Array(n);
  for (let x = 0; x < n; x++) streak[x] = (r() - 0.5) * 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n;
      const mott = fbm(u, v, 5, 509, 4) - 0.5;
      const drip = streak[x] * 0.28 * (0.35 + 0.65 * fbm(u, v * 0.4, 4, 541, 2));
      const fine = (r() - 0.5) * 0.45;
      const scratch = vnoise(u * 80, v * 6, 80, 587) > 0.92 && mott > 0.02 ? 22 : 0;
      const seam = x === 0 || y === 0 || x === 128 || y === 128 ? -1 : x === 1 || y === 1 || x === 129 || y === 129 ? 0.35 : 0;
      const rx = ((x + 8) % 128) - 8,
        ry = ((y + 8) % 128) - 8;
      const rivet =
        (Math.abs(rx) < 3 && (y % 32 === 16 || y % 32 === 15) && Math.hypot(rx - 0, (y % 32) - 15.5) < 2.2) ||
        (Math.abs(ry) < 3 && (x % 32 === 16 || x % 32 === 15) && Math.hypot((x % 32) - 15.5, ry - 0) < 2.2)
          ? 1
          : 0;
      const edgeWear = (x < 3 || x > 253 || y < 3 || y > 253 || Math.abs(x - 128) < 2 || Math.abs(y - 128) < 2) && mott > 0.06 ? 22 : 0;
      const a = 222 + mott * 34 - drip * 16 + fine * 14 + seam * 40 + rivet * 18 + edgeWear + scratch;
      const b = 128 + mott * 32 + fine * 20 + seam * 62 + rivet * 48 + scratch * 0.6;
      const ro = 158 + mott * 36 + drip * 18 - edgeWear * 1.5 - rivet * 18 - scratch * 1.4;
      put(4 * (y * n + x), a, b, ro);
    }
  const map = makeTex(alb, n, true, 1.5),
    bumpMap = makeTex(bump, n, false, 1.5),
    roughnessMap = makeTex(rough, n, false, 1.5);
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap,
    bumpScale: 0.0034,
    roughnessMap,
    roughness: 1,
    metalness: 0.18,
    envMapIntensity: 0.58,
  });
}

export function materialFor(style = 'paint') {
  if (!matCache.has(style)) matCache.set(style, buildSet(style));
  return matCache.get(style);
}

// Pintura de camuflaje para vehículos: manchas grandes proyectadas sobre la chapa según hacia
// dónde mira cada cara, así siguen de una pieza a la otra. Multiplica el color de la pieza;
// las insignias, los faros y las luces quedan como están.
const camoTex = [];
function camoTexture(team) {
  if (camoTex[team]) return camoTex[team];
  const n = 256,
    data = new Uint8Array(n * n * 4),
    // Factores sobre el color base (128 = igual): marrón, casi negro y claro.
    tones = team
      ? [[118, 104, 88], [84, 76, 66], [152, 150, 144]]
      : [[148, 108, 82], [50, 52, 50], [150, 154, 132]];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n,
        // Deformar las coordenadas da bordes sinuosos, no manchas redondas.
        wx = (vnoise(u * 6, v * 6, 6, 811) - 0.5) * 0.16,
        wy = (vnoise(u * 6, v * 6, 6, 823) - 0.5) * 0.16,
        a = fbm(u + wx, v + wy, 3, 839, 2),
        b = fbm(u + wy, v - wx, 3, 853, 2),
        c = fbm(u - wx, v + wy, 4, 877, 2);
      const t = a > 0.56 ? tones[0] : b > 0.6 ? tones[1] : c > 0.63 ? tones[2] : null,
        i = 4 * (y * n + x);
      data[i] = t ? t[0] : 128;
      data[i + 1] = t ? t[1] : 128;
      data[i + 2] = t ? t[2] : 128;
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return (camoTex[team] = tex);
}
export function camoFor(style, team) {
  const key = 'camo-' + style + team;
  if (matCache.has(key)) return matCache.get(key);
  const m = materialFor(style).clone(),
    tex = camoTexture(team ? 1 : 0);
  m.onBeforeCompile = (s) => {
    s.uniforms.camoMap = { value: tex };
    s.vertexShader =
      'varying vec3 vCamoP;varying vec3 vCamoN;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamoP=position;vCamoN=normal;');
    s.fragmentShader =
      'uniform sampler2D camoMap;varying vec3 vCamoP;varying vec3 vCamoN;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 an=abs(vCamoN);
          vec2 cuv=an.y>.62?vCamoP.xz:an.x>.62?vCamoP.zy+vec2(.31,.17):vCamoP.xy+vec2(.63,.41);
          vec3 tone=texture2D(camoMap,cuv*.29).rgb*1.99;
          float hi=max(vColor.r,max(vColor.g,vColor.b));
          float keep=step(vColor.b,vColor.g*1.15)*step(vColor.r,vColor.g*2.3)*(1.-smoothstep(.5,.62,hi));
          diffuseColor.rgb*=mix(vec3(1.),tone,keep*.92);
        }`,
      );
  };
  m.customProgramCacheKey = () => key;
  matCache.set(key, m);
  return m;
}

// Mapa de entorno procedural (PMREM): da reflejos realistas al acero, miras y vidrios.
export function applyEnv(scene, renderer, studio = false) {
  if (!renderer || !scene) return;
  let store = envCache.get(renderer);
  if (!store) {
    store = {};
    envCache.set(renderer, store);
  }
  const key = studio ? 'studio' : 'outdoor';
  if (!store[key]) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 64);
    if (studio) {
      g.addColorStop(0.0, '#f4efe4');
      g.addColorStop(0.28, '#c5d4e2');
      g.addColorStop(0.5, '#595f62');
      g.addColorStop(0.56, '#38342d');
      g.addColorStop(1.0, '#181a1b');
    } else {
      g.addColorStop(0.0, '#6a97c7');
      g.addColorStop(0.32, '#bfd0da');
      g.addColorStop(0.5, '#ded7c5');
      g.addColorStop(0.56, '#7a6f52');
      g.addColorStop(1.0, '#3a3829');
    }
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 64);
    // Luz principal cálida y contra-luz fría suave.
    const drawSpot = (px, py, r, col) => {
      const rg = x.createRadialGradient(px, py, 0, px, py, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, 128, 64);
    };
    if (studio) {
      drawSpot(32, 16, 22, 'rgba(255,244,218,0.95)');
      drawSpot(98, 22, 20, 'rgba(170,214,255,0.85)');
      drawSpot(64, 52, 28, 'rgba(239,184,92,0.35)');
    } else {
      drawSpot(42, 17, 16, 'rgba(255,235,190,0.95)');
      drawSpot(104, 24, 20, 'rgba(190,220,248,0.45)');
    }
    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    store[key] = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
  }
  scene.environment = store[key];
}

// round: subdivisiones de los bordes redondeados. 2 para lo que se ve de cerca (armas, manos),
// 1 para vehículos y equipo (mismo aspecto, un tercio de los triángulos), 0 los deja rectos.
export function parts(round = 2) {
  let g = [];
  function add(geo, c, p, r) {
    if (geo.index) {
      let tmp = geo;
      geo = tmp.toNonIndexed();
      tmp.dispose();
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2));
    }
    let col = new T.Color(c),
      a = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) col.toArray(a, i);
    geo.setAttribute('color', new T.BufferAttribute(a, 3));
    if (r instanceof T.Quaternion) geo.applyQuaternion(r);
    else if (r) geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...r)));
    geo.translate(...p);
    g.push(geo);
  }
  function b(c, p, d, r, k = 0) {
    add(k && round ? new RoundedBoxGeometry(...d, round, k) : new T.BoxGeometry(...d), c, p, r);
  }
  function e(c, p, d, r, n = 12) {
    add(new T.SphereGeometry(1, n, Math.round(n * 0.7)).scale(...d), c, p, r);
  }
  function rod(c, a, z, r, t = r, n = 12) {
    let u = V(...a),
      v = V(...z),
      l = u.distanceTo(v),
      q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.clone().sub(u).normalize());
    add(new T.CylinderGeometry(t, r, l, n), c, u.lerp(v, 0.5).toArray(), q);
  }
  function ring(c, p, R, r, rot = [0, 0, 0], n = 24) {
    add(new T.TorusGeometry(R, r, 7, n), c, p, rot);
  }
  // Separa las piezas chicas (bulones, costuras, nervios) en una malla aparte, 'detail', que se
  // deja de dibujar de lejos. Devuelve la malla principal con el detalle colgado al lado.
  function split(style, size = 0.13) {
    const all = g,
      small = [],
      big = [];
    for (const geo of all) {
      geo.computeBoundingSphere();
      (geo.boundingSphere.radius < size ? small : big).push(geo);
    }
    g = small;
    const fine = end(style);
    fine.name = 'detail';
    fine.castShadow = false;
    g = big;
    return [end(style), fine];
  }
  function end(style = false) {
    if (!g.length) return new T.Group();
    let geo = mergeGeometries(g);
    g.forEach((o) => o.dispose());
    g = [];
    const key = typeof style === 'string' ? style : style ? 'metal' : 'paint';
    let m = new T.Mesh(geo, materialFor(key));
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  }
  return { b, e, rod, ring, end, add, split };
}
export function label(text, color = '#dbdfc9', font = 'bold 48px monospace') {
  let c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  let x = c.getContext('2d');
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(text, 256, 40, 510);
  let m = new T.CanvasTexture(c);
  m.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: m, transparent: true, depthWrite: false }),
  );
}
export function shadow(w, h) {
  let c = document.createElement('canvas');
  c.height = c.width = 64;
  let x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#000b');
  g.addColorStop(0.52, '#0008');
  g.addColorStop(1, '#0000');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  let obj = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  obj.rotation.x = -rad;
  obj.position.y = 0.06;
  return obj;
}
