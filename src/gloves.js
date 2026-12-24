import * as T from 'three';
import { textile as camo } from './camuflaje.js';
import { makeTex, photograph } from './parts.js';
import { stillHand, gripOf, cuffOf } from './manos.js';

const V = (...a) => new T.Vector3(...a);
// Una por bando para los demás soldados, y la propia, que cambia de bando con el jugador.
const materials = {},
  ownCamo = { value: null };
export const ownTeam = (team) => {
  ownCamo.value = camo(team ? 1 : 0);
};
function hash2(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, p) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi,
    ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p,
    x1 = (x0 + 1) % p,
    y0 = ((yi % p) + p) % p,
    y1 = (y0 + 1) % p;
  const a = hash2(x0, y0),
    b = hash2(x1, y0),
    c = hash2(x0, y1),
    d = hash2(x1, y1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function textile(team = 'own') {
  if (materials[team]) return materials[team];
  const n = 512;
  const alb = new Uint8Array(n * n * 4);
  const bmp = new Uint8Array(n * n * 4);
  const rgh = new Uint8Array(n * n * 4);
  const clampB = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n;
      // Trama cordura / ripstop + micrograno de gamuza/cuero táctico.
      const rip = x % 16 === 0 || y % 16 === 0 ? 1 : 0;
      const twill = ((x + y) % 4 < 2 ? 1 : -1) * 0.5 + (((x - y) & 1) ? 0.25 : -0.25);
      const fiber = (vnoise(u * 48, v * 48, 48) - 0.5) * 0.9;
      const grain = (hash2(x, y) - 0.5) * 0.65;
      const mott = (vnoise(u * 8, v * 8, 8) - 0.5) * 0.8 + (vnoise(u * 18, v * 18, 18) - 0.5) * 0.4;
      const crease = Math.sin(u * Math.PI * 10 + mott * 2.2) * 0.22;
      const i = (y * n + x) * 4;
      const a = clampB(218 + twill * 16 + rip * 18 + fiber * 24 + mott * 26 + grain * 14 + crease * 12);
      const b = clampB(128 + twill * 34 + rip * 48 + fiber * 42 + grain * 30 + mott * 18);
      const ro = clampB(214 - rip * 16 - twill * 10 + mott * 28 + grain * 14);
      alb[i] = alb[i + 1] = alb[i + 2] = a;
      alb[i + 3] = 255;
      bmp[i] = bmp[i + 1] = bmp[i + 2] = b;
      bmp[i + 3] = 255;
      rgh[i] = rgh[i + 1] = rgh[i + 2] = ro;
      rgh[i + 3] = 255;
    }
  }
  const m = new T.MeshStandardMaterial({
    map: makeTex(alb, n, true),
    bumpMap: makeTex(bmp, n),
    bumpScale: 0.0014,
    roughnessMap: makeTex(rgh, n),
    roughness: 1,
    metalness: 0.04,
    vertexColors: true,
    envMapIntensity: 0.35,
  });
  photograph('canvas', m);
  if (team === 'own') ownTeam(0);
  const tex = team === 'own' ? ownCamo : { value: camo(team) };
  // dye: lugar de la manga en la tela camuflada (metros) y si es manga.
  m.onBeforeCompile = (s) => {
    s.uniforms.camoTex = tex;
    s.vertexShader = 'attribute vec3 dye;varying vec3 vDye;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDye=dye;');
    s.fragmentShader =
      'uniform sampler2D camoTex;varying vec3 vDye;\n' +
      s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(vDye.z>.5){vec2 c=vec2(abs(fract(vDye.x*.95/1.47)*2.-1.)*.735,vDye.y*1.42);diffuseColor.rgb*=texture2D(camoTex,c).rgb*1.12;}');
  };
  m.customProgramCacheKey = () => 'guante';
  return (materials[team] = m);
}

// Secciones elípticas en milímetros. Un único búfer por mano, compartido entre soldados.
// Mano quieta en una postura. pose: 'suelta', 'cargador', 'vertical', 'cuchillo' o [arma, 'd' | 'i'].
export function glove(pose, left = true, detail = false, team = 'own') {
  return new T.Mesh(stillHand(pose, left, detail), textile(team));
}
export const cuffAt = (pose, left) => {
  const at = V(), out = V();
  cuffOf(gripOf(pose), left, at, out);
  return [at, out];
};
// Dónde termina el puño y hacia dónde sale el antebrazo, en el espacio de cada mano: la izquierda suelta, la
// izquierda cerrada y la derecha cerrada.
export const [CUFF, CUFF_OUT] = cuffAt('suelta', true),
  [CUFF_L, CUFF_L_OUT] = cuffAt('cargador', true),
  [CUFF_R, CUFF_R_OUT] = cuffAt('cuchillo', false);
// Mano izquierda abierta apoyada en el piso: palma para abajo y dedos hacia adelante (-z), con el antebrazo detrás.
export const FLAT_PALM = new T.Quaternion(-0.3414, -0.2291, 0.8653, -0.2868).normalize();
// Tela de las mangas y los guantes, para las piezas que se arman en otros módulos.
export const cloth=()=>textile();
