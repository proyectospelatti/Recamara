// Tela camuflada de cada bando: la usan el uniforme y las mangas en primera persona.
import { unaVez } from './memoria.js';
import * as T from 'three';
const { sqrt, max, min, sin, cos } = Math,
  tau = Math.PI * 2;
// Layered shapes, flecks, ripstop weft and a plain webbing strip. Seeded.
// An atlas avoids additional material batches on mobile.
const camos = [];
export function textile(team) {
  return (camos[team] ??= weave(team));
}
function weave(team) {
  let seed = 5436;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const w = 512,
    h = 512,
    grid = 384,
    bytes = new Uint8Array(w * h * 4),
    swatch = new Uint8Array(grid * h);
  const palette = team
    ? [0xae9873, 0xc6b18a, 0x917d5e, 0x75644c, 0x5c4e3c, 0xd0bd97]
    : [0x6c7152, 0x8c8b66, 0x545b40, 0x5e4e38, 0x33382a, 0x9f9873];
  for (let layer = 0; layer < 3; layer++) {
    for (let q = 0; q < [89, 216, 840][layer]; q++) {
      let x = random() * grid,
        y = random() * h,
        r = [24, 10, 3][layer] * (random() * 0.8 + 0.45);
      const c = layer === 0 ? 1 + Math.floor(random() * 3) : [0, 2, 3, 4, 5][Math.floor(random() * 5)];
      const a = random() * tau,
        bend = (random() - 0.5) * 0.8;
      for (let t = 0; t < 7; t++) {
        const rx = r * (0.35 + 0.85 * random()),
          ry = r * (0.3 + 0.63 * random());
        for (let j = -Math.floor(ry); j < ry; j++) {
          const s = rx * sqrt(max(0, 1 - (j * j) / (ry * ry)));
          const row = ((Math.floor(y) + j + h) % h) * grid;
          for (let i = -Math.floor(s); i < s; i++) swatch[row + ((Math.floor(x) + i + grid) % grid)] = c;
        }
        x += cos(a + bend * t) * r * 0.6;
        y += sin(a + bend * t) * r * 0.46;
      }
    }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 4 * (x + w * y);
      const s = x < grid ? palette[swatch[x + y * grid]] : 0xffffff;
      const thread = (x % 8 === 0 || y % 8 === 0 ? -0.038 : 0.012) + ((x + y * 3) % 4 === 0 ? -0.05 : 0.008);
      const k = x > 507 ? 1 : 0.97 + thread + (random() - 0.5) * 0.14;
      bytes[i] = min(255, (s >> 16) * k);
      bytes[i + 1] = min(255, ((s >> 8) & 255) * k);
      bytes[i + 2] = min(255, (s & 255) * k);
      bytes[i + 3] = 255;
    }
  const tex = new T.DataTexture(bytes, w, h);
  tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return unaVez(tex);
}

