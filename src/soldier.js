import { simplify } from './lejos.js';
import { glove, CUFF_L_OUT, CUFF_R_OUT, FLAT_PALM } from './gloves.js';
import { stillHand, gripOf, cuffOf } from './manos.js';
import { bodyGeometry, restInverses } from './cuerpo.js';
import { textile } from './camuflaje.js';
import * as T from 'three';
import { parts, makeTex, photograph } from './parts.js';
import { isShort, REVOLVER, KIT, hasPost } from './shared.js';
import { setRest, REST } from './gunplay.js';
import { loadOutside } from './rifle.js';
import { fallen, fallPose } from './heridos.js';
import { setBipod } from './kit.js';
import { desert } from './map.js';
import { BEAT, WRAPS, wrapPress, wrapYank, wrapTug, bandageFor } from './vendaje.js';

// Infantry. Everything, including the fabric swatches, is authored here in metres.
// A complete LOD fits in one skinned draw. Joints are hidden at fabric overlaps.
const pi = Math.PI,
  tau = pi * 2,
  { sin, cos, sqrt, abs, min, max, pow } = Math;
const sat = (x) => max(0, min(1, x)),
  V = (x, y, z) => new T.Vector3(x, y, z);
const pelvis = 0,
  torso = 1,
  head = 2,
  Lthigh = 3,
  Rthigh = 4,
  Lshin = 5,
  Rshin = 6,
  Lboot = 7,
  Rboot = 8,
  Larm = 9,
  Rarm = 10,
  Lsleeve = 11,
  Rsleeve = 12,
  Lhand = 13,
  Rhand = 14;
const cached = [],
  dyeLip = new T.Color(0x8a4f43);
const SKIN = new T.Color(0xa07d66);

function tailor(team, level) {
  const close = level === 0,
    mid = level <= 1;
  const cloth = 0xffffff,
    web = team ? 0x8b7a5d : 0x535c42,
    trim = team ? 0x665843 : 0x3b422e,
    band = team ? 0xe8752a : 0x3099bd,
    leather = team ? 0x60523f : 0x484234,
    velcro = team ? 0x786a51 : 0x464f36,
    edge = team ? 0xc8b18c : 0x8e926f,
    black = 0x222622,
    rubber = 0x30322e,
    steel = 0x494a43,
    mask = team ? 0x564e41 : 0x3e4239;
  const positions = [],
    colors = [],
    uv = [],
    ids = [],
    weights = [],
    // De qué está hecho cada punto: tela, cordura, piel y vidrio (lo demás es goma o cuero).
    stuff = [],
    fabric = new Set([web, trim, velcro, edge, band, mask]),
    indices = [];
  const rotate = new T.Matrix4(),
    v = V(),
    dye = new T.Color();
  let bone = pelvis;
  const axis = (x = 0, y = 0, z = 0, a = 0, b = 0, c = 0) =>
    rotate.makeRotationFromEuler(new T.Euler(a, b, c, 'YXZ')).setPosition(x, y, z);
  const joint = (b) => {
    bone = b;
    rotate.identity();
  };
  // Piel y vidrio los marca la forma de cada pieza mientras se arma.
  let bare = 0,
    glassy = false;
  const signedPow = (n, e) => Math.sign(n) * pow(abs(n), e);
  // Analytic vertex occlusion. Cavity terms stay anchored to the individual
  // moving pieces, so nothing has to be recomputed per frame.
  function occlusion({ x, y, z }, col) {
    const ax = abs(x);
    const at = (a, r) => sat(1 - abs(a / r));
    const box = (a, b, c) => at(a[0], a[1]) * at(b[0], b[1]) * at(c[0], c[1]);
    let o = 1;
    if (bone === torso) {
      if (col === cloth) {
        o *= 0.59 + 0.36 * sat((ax - 0.11) * 9);
        o *= 1 - 0.51 * at(y - 0.143, 0.081);
      }
      if (y < 0.51 && y > 0.106) {
        o *= 1 - 0.49 * box([y - 0.257, 0.161], [x, 0.245], [z + 0.149, 0.058]);
        o *= 1 - 0.36 * box([y - 0.357, 0.219], [x, 0.212], [z - 0.151, 0.084]);
        o *= 1 - 0.31 * at(ax - 0.173, 0.061) * at(y - 0.394, 0.146);
        o *= 1 - 0.34 * box([y - 0.262, 0.109], [x, 0.166], [z - 0.268, 0.038]);
        o *= 1 - 0.25 * at(y - 0.191, 0.049);
      }
      o *= 1 - 0.4 * at(y - 0.548, 0.079) * at(ax, 0.21);
      o *= 1 - 0.43 * at(y - 0.605, 0.042) * at(ax, 0.14);
    } else if (bone === head) {
      o *= 1 - 0.52 * at(y + 0.104, 0.045);
      o *= 1 - 0.39 * at(y - 0.025, 0.078) * sat((0.124 - ax) * 23);
      if (col === mask) o *= 1 - 0.43 * at(y + 0.026, 0.021);
      if (col === cloth) o *= 0.65 + 0.36 * sat((y - 0.016) * 10);
      if (col === black || col === trim) o *= 1 - 0.38 * at(y + 0.004, 0.021);
    } else if (bone === pelvis) {
      o *= 0.45 + 0.53 * sat((0.128 - y) * 10);
      o *= 1 - 0.44 * at(ax - 0.144, 0.058) * at(y - 0.024, 0.09);
      o *= 1 - 0.51 * at(y - 0.005, 0.046);
    } else if (bone <= Rthigh) {
      o *= 1 - 0.56 * at(y + 0.001, 0.119);
      o *= 1 - 0.45 * at(y + 0.383, 0.06);
      if (col === cloth) o *= 1 - 0.42 * at(ax - 0.091, 0.051) * at(y + 0.203, 0.14);
      o *= 1 - 0.3 * at(y + 0.343, 0.026);
    } else if (bone <= Rshin) {
      o *= 1 - 0.39 * at(y + 0.001, 0.105) * sat((z + 0.113) * 27);
      o *= 1 - 0.46 * at(y + 0.094, 0.039) * sat((-z + 0.016) * 18);
      o *= 1 - 0.38 * at(y + 0.31, 0.082);
    } else if (bone <= Rboot) {
      o *= 1 - 0.57 * at(y - 0.073, 0.072);
      o *= 1 - 0.53 * at(y + 0.099, 0.072);
    } else if (bone <= Rarm) {
      o *= 1 - 0.37 * at(y + 0.306, 0.084);
      if (col === cloth) o *= 1 - 0.36 * at(ax - 0.08, 0.047) * at(y + 0.12, 0.117);
      o *= 1 - 0.3 * at(y + 0.237, 0.04);
    } else if (bone <= Rsleeve) {
      o *= 1 - 0.47 * at(y + 0.013, 0.076);
      o *= 1 - 0.39 * at(y + 0.266, 0.047);
    } else {
      o *= 1 - 0.42 * at(x, 0.044);
      o *= 1 - 0.37 * at(z - 0.059, 0.049);
    }
    return max(0.23, o);
  }
  // Ring format [height, width radius, depth radius, forward offset (-Z), horizontal offset,
  // ambient term]. Negative ambient values mark contact shadows. Irregular pleats
  // displace both position and vertex shade, not just the normal.
  function shell(col, rings, n = 12, power = 1, crease = 0, shape = null) {
    const start = positions.length / 3,
      end = rings.length - 1;
    n = close ? n : mid ? max(5, Math.round(n * 0.62)) : max(4, Math.round(n * 0.395));
    let mean = 0;
    for (const row of rings) mean += row[1] + row[2];
    const width = min(1, (mean / rings.length) * 4.25);
    let k = 0;
    for (let j = 0; j <= end; j++) {
      if (
        !close &&
        j !== 0 &&
        j !== end &&
        ((mid && end >= 6 && j % 3 === 2) || (!mid && end >= 3 && j % 2 === 1))
      )
        continue;
      const [h, rx, rz, oz = 0, ox = 0, ambient = 1] = rings[j];
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          a = tau * (f + (n === 4 ? 0.125 : 0));
        let x = signedPow(sin(a), power),
          z = signedPow(cos(a), power),
          shade = ambient;
        let r = 1,
          dy = 0;
        if (crease && j && j < end) {
          const wave = sin(a * 3.0 + j * 0.85 + bone) * 0.62 + cos(a * 5.0 - j * 1.6) * 0.33;
          const ridge = sin(a * 2.0 + j * 2.45);
          r += crease * (wave * 0.066 + ridge * 0.057);
          dy = crease * (wave * 0.012 + sin(a + 0.5 * j) * 0.008);
          shade *= 1 + crease * (0.17 * wave + 0.135 * ridge);
        }
        v.set(x * rx * r + ox, h + dy, z * rz * r + oz);
        dye.setHex(col);
        bare = 0;
        if (shape) shade *= shape(v, j, i, x, z, dye);
        v.applyMatrix4(rotate);
        shade *= occlusion(v, col);
        positions.push(v.x, v.y, v.z);
        colors.push(dye.r * shade, dye.g * shade, dye.b * shade);
        if (col === cloth) {
          const u = 0.5 + (0.5 - f) * width + (1 - width) * 0.34 * sin(34 * bone + start);
          uv.push(0.006 + u * 0.735, 0.5 + (h + dy - (rings[0][0] + rings[end][0]) / 2) * 1.42);
        } else {
          uv.push(0.774 + 0.195 * f, 0.5 + (h + dy - (rings[0][0] + rings[end][0]) / 2) * 1.53);
        }
        stuff.push(col === cloth ? 1 : 0, (fabric.has(col) ? 1 : 0) * (1 - bare), bare, glassy ? 1 : 0);
        ids.push(bone, 0, 0, 0);
        weights.push(1, 0, 0, 0);
        if (i && k) {
          const t = start + (n + 1) * k + i;
          indices.push(t - n - 2, t - n - 1, t, t, t - 1, t - n - 2);
        }
      }
      if (!k || j === end) {
        const b = start + k * (n + 1);
        for (let i = 1; i < n - 1; i++)
          if (!k) indices.push(b, b + i + 1, b + i);
          else indices.push(b, b + i, b + i + 1);
      }
      k++;
    }
  }
  // Beveled rectangles, soft edged padded pockets and straps.
  function pad(col, x, y, z, w, h, d, r = 0.12, n = 8) {
    const g = min(h * 0.32, w * r, d * r),
      a = w * 0.5,
      b = h * 0.5,
      c = d * 0.5;
    if (!g || !close || min(h, w, d) < 0.009)
      shell(
        col,
        [
          [y - b, a, c, z, x, 0.83],
          [y + b, a, c, z, x, 1.03],
        ],
        n,
        0.23,
      );
    else
      shell(
        col,
        [
          [y - b, a - g, c - g, z, x, 0.62],
          [y - b + g, a, c, z, x, 0.94],
          [y + b - g, a, c, z, x, 1],
          [y + b, a - g, c - g, z, x, 1.08],
        ],
        n,
        0.31,
      );
  }
  function blob(col, x, y, z, a, b, c, n = 10) {
    shell(
      col,
      [
        [y - b, a * 0.38, c * 0.38, z, x, 0.62],
        [y - b * 0.6, a * 0.84, c * 0.84, z, x, 0.83],
        [y, a, c, z, x],
        [y + b * 0.6, a * 0.84, c * 0.84, z, x],
        [y + b, a * 0.36, c * 0.36, z, x],
      ],
      n,
    );
  }
  function pipe(col, pts, r, n = 5) {
    const pos = new T.Vector3(),
      tip = V(),
      dir = V(),
      m = rotate.clone();
    for (let j = 1; j < pts.length; j++) {
      pos.fromArray(pts[j - 1]);
      tip.fromArray(pts[j]);
      dir.subVectors(tip, pos);
      const len = dir.length();
      if (!len) continue;
      rotate
        .makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()))
        .setPosition(pos)
        .premultiply(m);
      shell(
        col,
        [
          [-r * 0.5, r, r],
          [len + r * 0.5, r, r],
        ],
        n,
      );
    }
    rotate.copy(m);
  }
  function pocket(x, y, z, w, h, d, sz = 1) {
    pad(trim, x, y, z, w, h, d, 0.17, 12);
    const top = y + h * 0.24,
      face = z + sz * d * 0.49;
    if (mid) {
      pad(web, x, top, face, w * 1.03, h * 0.45, 0.016, 0.23);
      pad(velcro, x, y, face + sz * 0.008, w * 0.35, h * 0.31, 0.009);
      if (close) {
        pad(edge, x, top + h * 0.13, face + sz * 0.008, w * 0.81, 0.002, 0.003);
        pad(trim, x, y - h * 0.12, face + sz * 0.013, w * 0.25, 0.014, 0.006);
      }
    }
  }

  // Hips, underlayer, load bearing belt.
  joint(pelvis);
  shell(
    cloth,
    [
      [-0.114, 0.11, 0.074, 0.006, 0, 0.58],
      [-0.075, 0.159, 0.111, 0.008],
      [-0.018, 0.17, 0.134, 0.013],
      [0.047, 0.165, 0.121, 0.009],
      [0.11, 0.15, 0.111, 0.006, 0, 0.6],
    ],
    18,
    0.79,
    0.47,
  );
  shell(
    trim,
    [
      [0.022, 0.166, 0.124, 0.011, 0, 0.52],
      [0.033, 0.176, 0.134, 0.011],
      [0.084, 0.174, 0.129, 0.011],
    ],
    20,
    0.78,
  );
  pad(steel, 0, 0.056, -0.129, 0.083, 0.047, 0.018);
  if (mid) {
    pad(black, 0, 0.056, -0.138, 0.051, 0.026, 0.006);
    pad(steel, 0, 0.056, -0.142, 0.026, 0.018, 0.005);
    for (let s of [-1, 1]) {
      axis(0.103 * s, 0.055, -0.104, 0, -s * 0.38);
      pad(web, 0, 0, 0, 0.024, 0.067, 0.027);
      axis(s * 0.176, 0.004, -0.018, 0, -s * 1.47);
      pocket(0, 0, -0.009, 0.094, 0.151, 0.072, -1);
      axis(s * 0.118, 0.014, 0.119, 0, s * 0.58);
      pocket(0, 0, 0, 0.112, 0.118, 0.069, 1);
    }
  }

  joint(torso);
  // Under the armour, broad deltoids, compressed at the waist.
  shell(
    cloth,
    [
      [0.023, 0.168, 0.126, 0.003, 0, 0.53],
      [0.056, 0.176, 0.134],
      [0.086, 0.167, 0.132],
      [0.111, 0.174, 0.136],
      [0.147, 0.167, 0.128, 0, 0, 0.71],
      [0.184, 0.165, 0.124],
      [0.219, 0.166, 0.122, 0, 0, 0.67],
      [0.263, 0.175, 0.127],
      [0.359, 0.19, 0.132],
      [0.437, 0.205, 0.135],
      [0.497, 0.219, 0.121],
      [0.544, 0.211, 0.099],
      [0.568, 0.139, 0.091],
      [0.599, 0.084, 0.077],
    ],
    22,
    0.89,
    0.56,
  );
  // Carrier with fitted trapezoid silhouette, elastic cummerbund.
  shell(
    trim,
    [
      [0.154, 0.148, 0.139, 0, 0, 0.48],
      [0.173, 0.177, 0.156],
      [0.257, 0.191, 0.161],
      [0.343, 0.19, 0.164],
      [0.427, 0.174, 0.158],
      [0.485, 0.139, 0.142],
      [0.515, 0.117, 0.13],
    ],
    20,
    0.74,
  );
  pad(web, 0, 0.349, -0.145, 0.297, 0.294, 0.056, 0.2, 14);
  if (mid) {
    for (let s of [-1, 1]) {
      // Shoulder webbing folds over the top to the rear plate.
      axis(0.123 * s, 0.506, -0.095, -0.38, 0, -s * 0.135);
      pad(web, 0, 0, 0, 0.086, 0.19, 0.071, 0.17);
      pad(trim, 0, 0.013, -0.039, 0.079, 0.064, 0.014);
      if (close) {
        pad(black, 0, -0.009, -0.043, 0.074, 0.03, 0.019);
        pad(web, 0, -0.01, -0.052, 0.043, 0.037, 0.008);
      }
      axis(0.137 * s, 0.555, 0.017, 0.08);
      pad(trim, 0, 0, 0, 0.084, 0.059, 0.177, 0.15);
      axis(0, 0, 0);
      for (let j = 0; j < 3; j++) pad(web, s * 0.186, 0.228 + j * 0.048, 0, 0.021, 0.029, 0.171, 0.04);
    }
    // Front webbing and identification tab.
    for (let j = 0; j < 3; j++) {
      const y = 0.361 + j * 0.037;
      pad(velcro, 0, y, -0.174, 0.264, 0.027, 0.007, 0, 12);
      if (close) for (let x = -0.108; x < 0.12; x += 0.043) pad(trim, x, y, -0.178, 0.004, 0.027, 0.003);
    }
    pad(trim, -0.018, 0.44, -0.18, 0.168, 0.054, 0.005);
    pad(black, -0.048, 0.44, -0.185, 0.085, 0.037, 0.004, 0);
    if (close) {
      for (let x of [-0.067, -0.053, -0.032]) pad(edge, x, 0.438, -0.188, 0.009, 0.022, 0.003, 0);
      pad(edge, -0.039, 0.448, -0.188, 0.022, 0.005, 0.003, 0);
      pad(edge, -0.039, 0.43, -0.188, 0.022, 0.005, 0.003, 0);
    }
    pad(band, 0.041, 0.44, -0.185, 0.031, 0.027, 0.005, 0);
    for (let i = -1; i <= 1; i++) {
      axis(i * 0.095, 0.245, -0.191 + i * i * 0.012, 0, -i * 0.19);
      pad(black, 0, 0.069, 0.004, 0.074, 0.078, 0.039, 0.14);
      pad(web, 0, 0, 0, 0.093, 0.147, 0.071, 0.19, 12);
      if (close) {
        pad(trim, 0, 0.045, -0.037, 0.088, 0.032, 0.008);
        pad(trim, 0, -0.011, -0.037, 0.088, 0.026, 0.008);
        pad(trim, 0, 0.101, 0, 0.022, 0.023, 0.053);
        pad(edge, 0, 0.096, -0.029, 0.016, 0.024, 0.006);
        pad(velcro, 0, -0.054, -0.035, 0.075, 0.012, 0.009);
      }
    }
    axis(0.177, 0.28, -0.11, 0, -0.91);
    pocket(0, 0, 0, 0.084, 0.186, 0.071, -1);
    axis(-0.18, 0.24, -0.101, 0, 0.97);
    pocket(0, 0, 0, 0.089, 0.132, 0.071, -1);
    axis();
    // Push-to-talk switch, cable, radio aerial.
    pad(black, 0.128, 0.411, -0.176, 0.057, 0.092, 0.029);
    if (close) {
      for (let j = 0; j < 5; j++) pad(steel, 0.128, 0.398 + j * 0.009, -0.19, 0.046, 0.004, 0.006);
      pipe(
        black,
        [
          [0.144, 0.444, -0.179],
          [0.159, 0.49, -0.145],
          [0.144, 0.578, -0.081],
          [0.153, 0.582, 0.033],
          [0.156, 0.51, 0.125],
        ],
        0.005,
      );
    }
    pad(black, 0.164, 0.371, 0.142, 0.073, 0.19, 0.082);
    pad(web, 0.165, 0.329, 0.154, 0.089, 0.167, 0.082);
    pipe(
      black,
      [
        [0.18, 0.436, 0.14],
        [0.187, 0.525, 0.145],
      ],
      0.009,
    );
    pipe(
      black,
      [
        [0.187, 0.525, 0.145],
        [0.214, 0.825, 0.186],
      ],
      0.0035,
    );
  } else pad(web, 0, 0.236, -0.172, 0.275, 0.149, 0.09);
  axis();
  // Assault pack with a compression strap, flat cargo pouch and grab handle.
  pad(trim, 0, 0.337, 0.172, 0.294, 0.395, 0.145, 0.27, 14);
  pad(web, 0, 0.355, 0.219, 0.25, 0.333, 0.125, 0.29, 16);
  if (mid) {
    pocket(0, 0.281, 0.28, 0.224, 0.174, 0.068, 1);
    for (let s of [-1, 1]) {
      pad(trim, s * 0.132, 0.299, 0.213, 0.054, 0.24, 0.092);
      pad(trim, s * 0.077, 0.347, 0.274, 0.031, 0.309, 0.016);
      pad(black, s * 0.077, 0.416, 0.281, 0.037, 0.047, 0.02);
      if (close) {
        pad(web, s * 0.077, 0.413, 0.295, 0.026, 0.019, 0.009);
        pad(velcro, s * 0.138, 0.291, 0.225, 0.064, 0.026, 0.115);
      }
    }
    pad(velcro, 0, 0.455, 0.283, 0.111, 0.055, 0.017);
    pad(band, 0, 0.455, 0.296, 0.067, 0.018, 0.008);
    pad(trim, 0, 0.536, 0.198, 0.129, 0.043, 0.028);
    pad(black, 0, 0.532, 0.207, 0.073, 0.029, 0.022);
    if (close) {
      // Torniquete táctico (TQ) en el frente del chaleco.
      pad(black, -0.095, 0.155, -0.198, 0.036, 0.115, 0.032, 0.15);
      pad(0xb5342a, -0.095, 0.192, -0.214, 0.032, 0.018, 0.008);
      pad(steel, -0.095, 0.165, -0.216, 0.03, 0.01, 0.008);
      // Granada de mano en arnés lateral izquierdo.
      axis(-0.185, 0.245, -0.155, 0.08, 0.45);
      blob(0x3b4832, 0, 0, 0, 0.031, 0.042, 0.031);
      pad(steel, 0, 0.046, 0, 0.022, 0.022, 0.022, 0.2);
      pad(0xb5342a, 0, 0.052, -0.014, 0.012, 0.018, 0.006);
      axis();
      // Cantimplora / bolsa lateral derecha y mosquetón metálico en la mochila.
      pad(trim, 0.17, 0.275, 0.205, 0.068, 0.16, 0.085, 0.25);
      pad(black, 0.17, 0.365, 0.205, 0.042, 0.024, 0.042, 0.3);
      pad(steel, -0.125, 0.465, 0.255, 0.018, 0.042, 0.012);
    }
  }
  // Neck and folded scarf.
  shell(
    mask,
    [
      [0.553, 0.074, 0.08, 0, 0.011],
      [0.663, 0.074, 0.079, 0, 0.034],
      [0.718, 0.067, 0.079, 0, 0.04],
    ],
    12,
  );
  shell(
    velcro,
    [
      [0.532, 0.109, 0.112, -0.018, 0, 0.46],
      [0.557, 0.13, 0.122, -0.018],
      [0.588, 0.116, 0.126, -0.016, 0, 0.63],
      [0.598, 0.122, 0.114, -0.016],
      [0.617, 0.108, 0.116, -0.023],
      [0.629, 0.096, 0.105, -0.02, 0, 0.59],
    ],
    18,
    0.83,
    0.8,
  );

  // Face origin is the eye line, approx. 16cm under helmet crown.
  joint(head);
  // Cara: mandíbula, boca, nariz y pómulos esculpidos. El pasamontañas de los que lo llevan lo
  // pinta el material sobre la misma malla (makeSoldier elige uno para cada soldado).
  const jaw = [
      [-0.128, 0.034, 0.05, -0.026, 0, 0.5],
      [-0.121, 0.048, 0.073, -0.03, 0, 0.7],
      [-0.108, 0.061, 0.09, -0.026],
      [-0.089, 0.071, 0.097, -0.021],
      [-0.064, 0.079, 0.103, -0.016],
      [-0.039, 0.085, 0.108, -0.012],
      [-0.012, 0.089, 0.111, -0.003],
      [0.027, 0.092, 0.111],
      [0.078, 0.086, 0.099],
      [0.115, 0.065, 0.075],
    ],
    fine = [];
  // De cerca, anillos cada pocos milímetros entre el mentón y la nariz.
  if (close)
    for (let y = -0.128; y < 0.0001; y += 0.0052) {
      const i = max(1, jaw.findIndex((q) => q[0] >= y)),
        p0 = jaw[i - 1],
        p1 = jaw[i],
        t = sat((y - p0[0]) / (p1[0] - p0[0]));
      fine.push([y, ...[1, 2, 3, 4, 5].map((q) => (p0[q] ?? (q === 5 ? 1 : 0)) * (1 - t) + (p1[q] ?? (q === 5 ? 1 : 0)) * t)]);
    }
  const bump = (d, w) => Math.exp(-((d / w) ** 2));
  shell(
    SKIN.getHex(),
    close ? [...fine, ...jaw.slice(7)] : jaw,
    close ? 44 : 20,
    0.94,
    0,
    (p, j, i, x, z, c) => {
      bare = 1;
      const front = sat((-z - 0.15) / 0.5),
        y = p.y,
        w = p.x; // metros desde el centro
      if (!front) return 0.8;
      if (!close) {
        p.z -= 0.022 * front * bump(w, 0.016) * bump(y + 0.036, 0.018);
        return 0.92;
      }
      const ridge = bump(w, 0.0085 + 0.006 * sat((-y - 0.01) * 30)) * sat((0.02 - y) * 22) * sat((y + 0.053) * 130),
        wings = (bump(w - 0.0135, 0.0065) + bump(w + 0.0135, 0.0065)) * bump(y + 0.043, 0.0075),
        cheek = (bump(w - 0.05, 0.02) + bump(w + 0.05, 0.02)) * bump(y + 0.028, 0.016),
        mouth = bump(w, 0.024),
        upper = mouth * bump(y + 0.0665, 0.0062),
        lower = mouth * bump(y + 0.0785, 0.0068),
        line = bump(w, 0.027) * bump(y + 0.0722, 0.0032),
        under = bump(w, 0.02) * bump(y + 0.09, 0.006),
        chin = bump(w, 0.024) * bump(y + 0.106, 0.013),
        fold = (bump(w - 0.029, 0.0055) + bump(w + 0.029, 0.0055)) * bump(y + 0.057, 0.016),
        hollow = (bump(w - 0.053, 0.014) + bump(w + 0.053, 0.014)) * bump(y + 0.074, 0.02);
      p.z -= front * (0.013 * ridge * (1 + 1.1 * sat((-y - 0.004) * 26)) + 0.0065 * wings + 0.004 * cheek + 0.0052 * upper + 0.0062 * lower - 0.0055 * line - 0.0045 * under + 0.0075 * chin - 0.0028 * fold - 0.0045 * hollow);
      // Labios, orificios de la nariz y surcos.
      const lips = sat(1.5 * (upper + lower) - 0.35);
      c.lerp(dyeLip, 0.55 * lips);
      const nostril = (bump(w - 0.0075, 0.0042) + bump(w + 0.0075, 0.0042)) * bump(y + 0.0535, 0.0042);
      return (0.95 + 0.14 * ridge + 0.05 * cheek) * (1 - 0.62 * line) * (1 - 0.7 * nostril) * (1 - 0.2 * fold) * (1 - 0.2 * under) * (1 - 0.14 * hollow);
    },
  );
  if (mid) {
    // Respirator fabric seams and jaw straps.
    for (let s of [-1, 1]) {
      pipe(
        trim,
        [
          [0.099 * s, 0.019, -0.03],
          [0.08 * s, -0.066, -0.043],
          [0.047 * s, -0.108, -0.072],
          [0.019 * s, -0.119, -0.086],
        ],
        0.009,
      );
      if (close) {
        pipe(
          black,
          [
            [0.099 * s, 0.007, 0.03],
            [0.081 * s, -0.054, 0.023],
            [0.065 * s, -0.081, -0.045],
          ],
          0.006,
        );
      }
    }
    // Antifaz / antiparras balísticas tácticas con marco envolvente, ventilaciones y lente iridiscente.
    shell(
      trim,
      [
        [-0.018, 0.1, 0.118, -0.004],
        [0.029, 0.103, 0.119, -0.004],
      ],
      20,
      0.92,
    );
    // Una sola pieza: marco de goma y lente curva que envuelve la cara de sien a sien, más baja a
    // los costados y con el hueco de la nariz abajo.
    axis(0, 0.002, 0);
    const wrap = (tall, dip) => (p, j, i, x, z) => {
      const side = sat((abs(p.x) - 0.045) / 0.05);
      p.y *= 1 - 0.42 * side * side;
      if (p.y < 0) p.y += dip * Math.exp(-((p.x / 0.02) ** 2)) * sat(-p.y / tall);
      // De la sien para atrás se mete debajo de la correa.
      if (z > -0.12) (p.x *= 0.86), (p.z *= 0.8);
    };
    const gasket = wrap(0.04, 0.017),
      visor = wrap(0.031, 0.015);
    shell(
      black,
      [
        [-0.041, 0.091, 0.112, -0.004, 0, 0.7],
        [-0.038, 0.095, 0.124, -0.004],
        [-0.02, 0.0965, 0.127, -0.004],
        [0.02, 0.0965, 0.127, -0.004],
        [0.037, 0.095, 0.123, -0.004],
        [0.04, 0.091, 0.112, -0.004],
      ],
      34,
      0.9,
      0,
      (p, j, i, x, z) => (gasket(p, j, i, x, z), 1),
    );
    glassy = true;
    shell(
      team ? 0x3b2c1a : 0x1a2e38,
      [
        [-0.031, 0.094, 0.124, -0.004],
        [-0.029, 0.0965, 0.1295, -0.004],
        [-0.012, 0.0985, 0.1325, -0.004],
        [0.008, 0.0985, 0.1325, -0.004],
        [0.027, 0.0965, 0.129, -0.004],
        [0.03, 0.094, 0.1235, -0.004],
      ],
      34,
      0.9,
      0,
      (p, j, i, x, z, c) => {
        const sheen = pow(sat((p.y + 0.016) * 26), 2) * 1.35;
        visor(p, j, i, x, z);
        if (team) c.setRGB(0.08 + 0.34 * sheen, 0.065 + 0.24 * sheen, 0.05 + 0.12 * sheen);
        else c.setRGB(0.03 + 0.085 * sheen, 0.042 + 0.125 * sheen, 0.05 + 0.155 * sheen);
        return 1;
      },
    );
    glassy = false;
    if (close) {
      // Ventilaciones arriba y hebillas de la correa.
      for (let v = -3; v <= 3; v++) {
        const x = v * 0.016;
        pad(rubber, x, 0.0395, -0.004 - 0.119 * sqrt(1 - (x / 0.096) ** 2), 0.01, 0.005, 0.01);
      }
      for (const s of [-1, 1]) {
        pad(black, s * 0.1, 0.001, -0.03, 0.008, 0.036, 0.024);
        pad(edge, s * 0.1035, 0.001, -0.03, 0.004, 0.022, 0.007);
      }
    }
    axis();
  } else pad(black, 0, 0, -0.099, 0.184, 0.066, 0.057);
  // Sculpted high cut, rim and cloth helmet cover.
  const rim = (p, j, i, x, z) => {
    p.y += max(0, z) * -0.073 * sat(1.1 - (p.y - 0.045) / 0.095) + 0.011 * abs(x);
    return 0.97;
  };
  shell(
    black,
    [
      [0.026, 0.113, 0.15, -0.003],
      [0.039, 0.121, 0.157, -0.003],
      [0.048, 0.118, 0.151, -0.003],
    ],
    22,
    0.93,
    0,
    rim,
  );
  shell(
    cloth,
    [
      [0.039, 0.119, 0.156, -0.004, 0, 0.65],
      [0.055, 0.126, 0.159, -0.003, 0, 0.97],
      [0.075, 0.12, 0.147, 0, 0, 0.93],
      [0.105, 0.11, 0.135],
      [0.132, 0.091, 0.107],
      [0.153, 0.065, 0.078],
      [0.163, 0.034, 0.048],
      [0.166, 0.014, 0.018],
    ],
    24,
    0.93,
    0,
    rim,
  );
  if (mid) {
    for (let s of [-1, 1]) {
      axis(0.112 * s, 0.05, -0.002, 0, (s * pi) / 2);
      pad(trim, 0, 0.026, 0.005, 0.138, 0.034, 0.015);
      pad(black, -0.025 * s, 0.019, 0.011, 0.104, 0.018, 0.013);
      if (close) {
        for (let i = -2; i <= 2; i++) pad(steel, 0.019 * i - 0.026 * s, 0.02, 0.02, 0.009, 0.009, 0.004, 0);
        pipe(
          velcro,
          [
            [s * 0.018, 0.019, 0.01],
            [s * 0.062, 0.036, -0.002],
            [s * 0.095, 0.046, -0.019],
          ],
          0.006,
        );
        pad(velcro, 0, 0.062, -0.018, 0.107, 0.034, 0.023);
      }
      // Hearing protection.
      axis(0.102 * s, -0.016, 0.009, 0.17, (s * pi) / 2, 0.05 * s);
      pad(black, 0, 0, 0, 0.083, 0.111, 0.04, 0.23, 12);
      pad(trim, 0, 0, 0.015, 0.078, 0.102, 0.037, 0.28, 14);
      if (close) {
        pad(steel, 0, 0.012, 0.034, 0.05, 0.042, 0.008);
        pad(black, 0, 0.015, 0.038, 0.031, 0.011, 0.005);
        pipe(
          black,
          [
            [0.029, 0.074, 0.011],
            [0.029, 0.018, 0.032],
            [0.015, -0.002, 0.035],
          ],
          0.004,
        );
        pipe(
          black,
          [
            [-0.029, 0.069, 0.011],
            [-0.031, 0.036, 0.032],
            [-0.022, 0.013, 0.036],
          ],
          0.004,
        );
      }
    }
    axis();
    if (close) {
      // Radio boom and helmet seams.
      pipe(
        black,
        [
          [-0.117, -0.049, -0.008],
          [-0.114, -0.077, -0.049],
          [-0.089, -0.081, -0.098],
          [-0.05, -0.075, -0.132],
        ],
        0.0036,
        6,
      );
      blob(black, -0.045, -0.077, -0.132, 0.025, 0.014, 0.015);
      for (let s of [-1, 1]) {
        pipe(
          trim,
          [
            [s * 0.065, 0.061, -0.134],
            [s * 0.056, 0.122, -0.102],
            [s * 0.043, 0.157, -0.033],
            [s * 0.047, 0.157, 0.042],
            [s * 0.057, 0.122, 0.098],
            [s * 0.063, 0.038, 0.13],
          ],
          0.0035,
        );
      }
    }
    axis(0, 0.072, -0.147, -0.29);
    pad(trim, 0, 0.003, 0.001, 0.086, 0.073, 0.019, 0.25);
    pad(black, 0, 0, -0.009, 0.057, 0.06, 0.014);
    pad(steel, 0, -0.006, -0.017, 0.041, 0.036, 0.013);
    if (close) {
      pad(black, 0, -0.003, -0.025, 0.032, 0.019, 0.006);
      for (let s of [-1, 1]) pad(edge, 0.03 * s, -0.019, -0.015, 0.008, 0.009, 0.007);
      // Visor nocturno PVS-31 abatido sobre la frente (brazo articulado + puente + dos tubos).
      pad(steel, 0, 0.035, -0.045, 0.022, 0.062, 0.024);
      pad(black, 0, 0.072, -0.052, 0.092, 0.026, 0.032, 0.2);
      for (let s of [-1, 1]) {
        pipe(
          black,
          [
            [s * 0.032, 0.076, -0.078],
            [s * 0.032, 0.092, -0.01],
          ],
          0.019,
          10,
        );
        pipe(
          steel,
          [
            [s * 0.032, 0.075, -0.082],
            [s * 0.032, 0.077, -0.074],
          ],
          0.02,
          10,
        );
        pad(0x28474c, s * 0.032, 0.076, -0.084, 0.024, 0.024, 0.005, 0.4);
      }
    }
    axis();
    pad(trim, 0, 0.042, 0.142, 0.117, 0.066, 0.03);
    pad(velcro, 0, 0.038, 0.157, 0.095, 0.044, 0.009);
    pad(band, 0, 0.036, 0.162, 0.05, 0.016, 0.005);
    if (close) {
      // Baliza IR superior y cable del paquete de baterías trasero.
      pad(black, 0, 0.172, 0.012, 0.042, 0.018, 0.062, 0.22);
      pad(edge, 0, 0.181, 0.012, 0.018, 0.008, 0.028);
      pipe(
        black,
        [
          [0.038, 0.045, 0.148],
          [0.055, 0.095, 0.12],
          [0.028, 0.16, 0.055],
          [0.012, 0.17, 0.032],
        ],
        0.0038,
        6,
      );
    }
  }
  for (const s of [-1, 1]) {
    const id = s > 0 ? 1 : 0;
    joint(Lthigh + id);
    shell(
      cloth,
      [
        [-0.47, 0.061, 0.068, -0.009, 0, 0.57],
        [-0.428, 0.08, 0.09, -0.009],
        [-0.396, 0.082, 0.092, -0.01, 0, 0.78],
        [-0.365, 0.087, 0.103, -0.011],
        [-0.319, 0.084, 0.092],
        [-0.292, 0.092, 0.103, 0, 0, 0.84],
        [-0.264, 0.094, 0.103],
        [-0.222, 0.095, 0.105, 0, 0, 0.87],
        [-0.156, 0.1, 0.111],
        [-0.095, 0.104, 0.119, 0, 0, 0.96],
        [-0.032, 0.094, 0.119, 0.004],
        [0.037, 0.074, 0.094, 0.004, 0, 0.6],
      ],
      16,
      0.94,
      1,
    );
    if (mid) {
      axis(s * 0.087, -0.207, 0.004, 0.08, s * 1.62, 0);
      pocket(0, 0, 0, 0.138, 0.175, 0.051, 1);
      if (close) {
        pad(trim, 0, -0.041, 0.026, 0.018, 0.081, 0.005);
        pad(web, 0, -0.05, 0.029, 0.116, 0.012, 0.008);
      }
      axis();
      shell(
        velcro,
        [
          [-0.346, 0.088, 0.104, -0.006],
          [-0.315, 0.093, 0.105, -0.006],
        ],
        14,
      );
    }

    joint(Lshin + id);
    shell(
      cloth,
      [
        [-0.395, 0.061, 0.07, 0, 0, 0.67],
        [-0.361, 0.078, 0.073],
        [-0.335, 0.082, 0.087, 0, 0, 0.81],
        [-0.302, 0.075, 0.081],
        [-0.278, 0.082, 0.092, 0.012],
        [-0.244, 0.074, 0.087, 0.011, 0, 0.78],
        [-0.182, 0.081, 0.099, 0.016],
        [-0.138, 0.079, 0.092, 0.015],
        [-0.106, 0.075, 0.088, 0.011, 0, 0.74],
        [-0.076, 0.082, 0.089, 0.006],
        [-0.049, 0.074, 0.079, 0.003],
        [0.005, 0.081, 0.081],
        [0.05, 0.069, 0.063, 0, 0, 0.54],
      ],
      14,
      0.9,
      1.07,
    );
    axis(0, -0.018, -0.081, 0.085);
    pad(trim, 0, 0, 0, 0.142, 0.158, 0.05, 0.3, 12);
    if (mid) {
      pad(leather, 0, -0.002, -0.019, 0.121, 0.135, 0.032, 0.24, 12);
      if (close) {
        for (let j = -1; j <= 1; j++) pad(trim, 0, j * 0.028, -0.036, 0.085 - abs(j) * 0.016, 0.01, 0.008);
        for (let x of [-1, 1])
          for (let y of [-1, 1]) blob(steel, 0.05 * x, 0.045 * y, -0.028, 0.006, 0.006, 0.005, 6);
      }
    }

    joint(Lboot + id);
    shell(
      black,
      [
        [-0.1, 0.056, 0.137, -0.052],
        [-0.09, 0.064, 0.144, -0.054],
        [-0.062, 0.064, 0.143, -0.054],
      ],
      14,
      0.72,
    );
    shell(
      leather,
      [
        [-0.067, 0.064, 0.144, -0.055, 0, 0.68],
        [-0.038, 0.063, 0.143, -0.053],
        [-0.019, 0.06, 0.122, -0.031],
        [-0.001, 0.057, 0.097, -0.004],
        [0.046, 0.06, 0.078, 0.008],
        [0.098, 0.063, 0.076, 0.006],
        [0.139, 0.066, 0.076, 0.006, 0, 0.6],
      ],
      14,
      0.76,
      0.23,
    );
    if (mid) {
      pad(rubber, 0, -0.043, -0.159, 0.113, 0.045, 0.084, 0.25, 12);
      axis(0, 0.02, -0.084, 0.55);
      pad(trim, 0, 0, 0, 0.082, 0.141, 0.026, 0.06);
      if (close) {
        for (let j = -2; j <= 2; j++) pad(leather, 0, j * 0.024, -0.015, 0.077, 0.007, 0.011);
        axis();
        for (let j = -2; j <= 2; j++) pad(rubber, 0, -0.087, -0.053 + j * 0.043, 0.123, 0.024, 0.023, 0);
        pad(trim, 0, 0.034, 0.077, 0.037, 0.162, 0.018);
      }
    }

    joint(Larm + id);
    shell(
      cloth,
      [
        [-0.344, 0.051, 0.059, 0, 0, 0.52],
        [-0.313, 0.068, 0.079],
        [-0.281, 0.062, 0.071, 0, 0, 0.84],
        [-0.25, 0.07, 0.082],
        [-0.216, 0.07, 0.077],
        [-0.176, 0.084, 0.085],
        [-0.119, 0.081, 0.091, 0, 0, 0.86],
        [-0.076, 0.087, 0.098],
        [-0.027, 0.09, 0.098],
        [0.028, 0.078, 0.088],
        [0.053, 0.066, 0.068],
        [0.074, 0.037, 0.045],
      ],
      16,
      0.97,
      0.84,
    );
    shell(
      band,
      [
        [-0.229, 0.077, 0.084, 0, 0, 0.7],
        [-0.222, 0.0795, 0.0855],
        [-0.2, 0.0835, 0.0885],
        [-0.193, 0.0825, 0.0875, 0, 0, 0.8],
      ],
      14,
      0.94,
      0.2,
    );
    if (mid) {
      axis(s * 0.081, -0.091, 0, 0, s * pi * 0.5);
      pad(web, 0, 0, 0, 0.135, 0.157, 0.036, 0.2);
      pad(velcro, 0, 0.016, 0.019, 0.113, 0.104, 0.013);
      pad(black, 0, 0.015, 0.026, 0.08, 0.059, 0.006);
      pad(band, 0, 0.016, 0.031, 0.055, 0.032, 0.005);
      if (close) {
        pad(black, 0.009 * s, 0.012, 0.034, 0.009, 0.036, 0.002, 0);
        pad(edge, -0.007 * s, 0.016, 0.035, 0.023, 0.007, 0.003, 0);
        pad(trim, 0, -0.052, 0.017, 0.119, 0.007, 0.008);
      }
      axis();
      pad(trim, 0, -0.293, 0.055, 0.114, 0.127, 0.066, 0.23, 12);
      if (close) pad(leather, 0, -0.311, 0.082, 0.094, 0.093, 0.029, 0.3, 12);
    }
    joint(Lsleeve + id);
    shell(
      cloth,
      [
        [-0.301, 0.044, 0.044, 0, 0, 0.58],
        [-0.277, 0.046, 0.05],
        [-0.251, 0.061, 0.061],
        [-0.229, 0.054, 0.056, 0, 0, 0.79],
        [-0.195, 0.065, 0.068],
        [-0.159, 0.064, 0.067, 0, 0, 0.77],
        [-0.118, 0.076, 0.076],
        [-0.079, 0.072, 0.072],
        [-0.033, 0.073, 0.075],
        [0.01, 0.068, 0.068],
        [0.046, 0.044, 0.048],
      ],
      14,
      0.94,
      1.05,
    );
    shell(
      trim,
      [
        [-0.303, 0.049, 0.05],
        [-0.262, 0.056, 0.056],
      ],
      12,
    );
    if (mid && s < 0) {
      shell(
        black,
        [
          [-0.292, 0.055, 0.055],
          [-0.269, 0.056, 0.06],
        ],
        12,
      );
      pad(rubber, -0.049, -0.28, 0.006, 0.023, 0.048, 0.044);
      if (close) pad(0x748678, -0.063, -0.28, 0.006, 0.007, 0.03, 0.031);
    }

    // En primer plano usamos guantes articulados sobre los huesos de las manos.
    if(close)continue;
    joint(Lhand + id);
    if (s === 1) {
      blob(black, 0.033, -0.007, 0.012, 0.037, 0.072, 0.05, 12);
      pad(leather, 0.052, 0.003, 0.005, 0.043, 0.092, 0.08, 0.3);
      if (mid) {
        for (let j = 0; j < 4; j++) {
          const y = 0.04 - 0.025 * j,
            z = j === 0 ? -0.038 : -0.021 + 0.009 * j;
          blob(rubber, 0.022, y, z, 0.032, 0.015, 0.022);
          blob(leather, -0.001, y, z - 0.01, 0.029, 0.014, 0.014);
        }
        blob(leather, -0.022, 0.026, 0.027, 0.016, 0.029, 0.041);
        blob(black, -0.03, 0.017, 0.002, 0.016, 0.015, 0.034);
      }
    } else {
      blob(black, 0, -0.032, 0.013, 0.061, 0.036, 0.069);
      blob(leather, -0.04, -0.012, 0.02, 0.031, 0.042, 0.064);
      if (mid) {
        for (let j = 0; j < 4; j++) {
          const z = -0.038 + 0.025 * j;
          blob(rubber, 0.032, -0.033, z, 0.026, 0.022, 0.015);
          blob(leather, 0.049, -0.007, z, 0.015, 0.035, 0.014);
        }
        blob(leather, -0.048, 0.035, 0.007, 0.017, 0.043, 0.031);
        blob(black, -0.045, 0.047, -0.017, 0.017, 0.021, 0.037);
      }
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('stuff', new T.Float32BufferAttribute(stuff, 4));
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Two-bone IK: both legs plant on the ground. Both hands follow the independently
// aimed weapon, including the supporting hand's trip to the vest on reload.
function clothPBR() {
  const n = 512,
    bmp = new Uint8Array(n * n * 4),
    rgh = new Uint8Array(n * n * 4);
  const clampB = (v) => Math.max(0, Math.min(255, Math.round(v)));
  let s = 31337;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const rip = x % 16 === 0 || y % 16 === 0 ? -46 : 12;
      const weave = ((x + y) & 1) ? 18 : -18;
      const twill = ((x * 2 + y) % 8 < 3) ? 8 : -8;
      const noise = (rnd() - 0.5) * 24;
      const b = clampB(132 + rip + weave + twill + noise);
      const r = clampB(218 + (rip < 0 ? 18 : -6) + (rnd() - 0.5) * 22 - twill);
      const i = 4 * (y * n + x);
      bmp[i] = bmp[i + 1] = bmp[i + 2] = b;
      bmp[i + 3] = 255;
      rgh[i] = rgh[i + 1] = rgh[i + 2] = r;
      rgh[i + 3] = 255;
    }
  // Al llegar la foto de la lona, su trama reemplaza a esta.
  const set = { map: null, bumpMap: makeTex(bmp, n, false, 5), roughnessMap: makeTex(rgh, n, false, 5) };
  return photograph('canvas', set);
}
let ripPBR;
// Equipo propio de cada clase, para reconocerla de lejos y de espaldas. Cada clase se arma una
// sola vez por bando y se fusiona en pocas mallas (tela, metal y polímero) que comparten todos.
const kitMolds = new Map();
function roleMold(team, role, far = 0) {
  const key = far * 8 + team * 4 + role;
  if (kitMolds.has(key)) return kitMolds.get(key);
  const col = {
      dark: team ? 0x5c4f3b : 0x2f3528,
      cloth: team ? 0x9b8662 : 0x4b563a,
      camo: team ? 0x7d6d4c : 0x3b492d,
      camo2: team ? 0xb09a72 : 0x5c6943,
      armor: team ? 0x6f6047 : 0x394031,
      strap: team ? 0x4b4030 : 0x23291f,
      white: 0xd9d8cf,
      red: 0xb0241f,
      brass: 0xb99a4a,
      tube: 0x4b5535,
      metal: 0x2b2d2e,
      black: 0x17191a,
      accent: team ? 0xff9e71 : 0x84d5fa,
    },
    // De lejos, los mismos volúmenes con bordes rectos.
    c = parts(far ? 0 : 1), // tela, en el pecho
    p = parts(far ? 0 : 1), // piezas duras, en el pecho
    h = parts(far ? 0 : 1), // casco
    b = parts(far ? 0 : 1); // lanzacohetes en la espalda: aparte, desaparece cuando lo tiene en las manos
  let seed = 77 + (key % 8) * 131;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // Cruz roja sobre blanco mirando hacia n (0 atrás, 1 adelante) o a un costado.
  const cross = (to, x, y, z, k, yaw = 0, rx = 0) => {
    const at = (dz) => [x + Math.sin(yaw) * dz, y, z + Math.cos(yaw) * dz];
    to.b(col.white, [x, y, z], [0.084 * k, 0.084 * k, 0.012], [rx, yaw, 0], 0.004);
    to.b(col.red, at(0.0055), [0.058 * k, 0.019 * k, 0.006], [rx, yaw, 0]);
    to.b(col.red, at(0.0055), [0.019 * k, 0.058 * k, 0.006], [rx, yaw, 0]);
  };
  if (role === 0) {
    // ASALTO: cizalla y soga en la espalda, granadas de humo, y panel de brecha con el parche.
    c.b(col.cloth, [0.045, 0.425, -0.186], [0.1, 0.07, 0.022], null, 0.008);
    p.b(col.accent, [0.045, 0.428, -0.199], [0.066, 0.036, 0.006], null, 0.002);
    for (const s of [-1, 1]) p.b(col.black, [0.045 + s * 0.01, 0.428, -0.203], [0.028, 0.007, 0.004], [0, 0, s * 0.6]);
    c.b(col.dark, [-0.085, 0.41, -0.192], [0.062, 0.09, 0.042], null, 0.012);
    for (const s of [0, 1]) {
      // Granadas de humo en el costado
      p.rod(s ? col.cloth : col.metal, [-0.205, 0.2, -0.1 + s * 0.055], [-0.205, 0.29, -0.1 + s * 0.055], 0.022, 0.022, 12);
      p.rod(s ? col.accent : 0xc9c4ae, [-0.205, 0.24, -0.1 + s * 0.055], [-0.205, 0.256, -0.1 + s * 0.055], 0.0228, 0.0228, 12);
      p.rod(col.metal, [-0.205, 0.29, -0.1 + s * 0.055], [-0.205, 0.312, -0.1 + s * 0.055], 0.011, 0.009, 8);
    }
    // Cizalla cruzada sobre la mochila
    const A = [-0.13, 0.62, 0.335],
      B = [0.09, 0.2, 0.345];
    for (const s of [-1, 1]) {
      p.rod(0x8c2f22, [A[0] + s * 0.012, A[1] - 0.09, A[2]], [B[0] + s * 0.024, B[1], B[2]], 0.0085, 0.0095, 8);
      p.rod(col.black, [B[0] - 0.045 + s * 0.02, B[1] + 0.09, B[2]], [B[0] + s * 0.024, B[1] - 0.005, B[2]], 0.0125, 0.0125, 8);
    }
    p.b(0x6d706c, [A[0] + 0.004, A[1] - 0.05, A[2]], [0.036, 0.1, 0.016], [0, 0, 0.48], 0.004);
    c.b(col.strap, [-0.045, 0.45, 0.345], [0.09, 0.02, 0.03], [0, 0, 0.48], 0.004);
    // Soga enrollada colgada de la mochila
    for (let i = 0; i < 4; i++) c.ring(i % 2 ? 0x8d7f5c : 0x776a4b, [0.115, 0.27, 0.318 + i * 0.011], 0.052 + (i % 2) * 0.006, 0.0085, [0, 0, 0], 16);
    c.b(col.strap, [0.115, 0.327, 0.334], [0.022, 0.032, 0.056], null, 0.004);
    p.rod(col.metal, [-0.17, 0.5, 0.16], [-0.2, 0.78, 0.19], 0.0035, 0.0022, 6);
  } else if (role === 1) {
    // MÉDICO: botiquín blanco sobre la mochila, bolsillos con cruz, torniquetes y tijera.
    c.b(col.white, [0, 0.29, 0.352], [0.25, 0.235, 0.088], null, 0.03);
    c.b(0xb9b8ad, [0, 0.378, 0.354], [0.256, 0.026, 0.096], null, 0.01);
    for (const s of [-1, 1]) {
      c.b(col.strap, [s * 0.086, 0.29, 0.356], [0.019, 0.24, 0.092], null, 0.006);
      p.b(col.black, [s * 0.086, 0.33, 0.404], [0.027, 0.03, 0.008], null, 0.003);
      c.b(col.white, [s * 0.152, 0.27, 0.332], [0.052, 0.15, 0.078], null, 0.02);
      // Cruces a los costados de la mochila
      cross(p, s * 0.149, 0.43, 0.225, 0.78, (s * Math.PI) / 2);
    }
    cross(p, 0, 0.29, 0.399, 1.25);
    c.rod(col.cloth, [-0.13, 0.155, 0.31], [0.13, 0.155, 0.31], 0.04, 0.042, 14);
    for (const x of [-0.08, 0.08]) c.b(col.strap, [x, 0.155, 0.31], [0.02, 0.088, 0.088], null, 0.02);
    cross(p, 0.062, 0.425, -0.194, 0.78, Math.PI);
    // Torniquetes naranjas y tijera en el pecho
    for (const x of [-0.05, -0.09]) {
      c.b(0xd0672a, [x, 0.415, -0.192], [0.026, 0.084, 0.02], null, 0.006);
      p.rod(col.black, [x, 0.385, -0.206], [x, 0.44, -0.206], 0.0045, 0.0045, 6);
    }
    p.rod(0x9ea3a0, [-0.13, 0.36, -0.175], [-0.125, 0.43, -0.178], 0.006, 0.004, 6);
    for (const s of [-1, 1]) p.ring(0xc7452c, [-0.13 + s * 0.013, 0.345, -0.178], 0.012, 0.0036, [0, 0, 0], 10);
    cross(h, 0.06, 0.092, -0.119, 0.5, Math.PI - 0.5, 0.52);
    cross(h, 0, 0.118, 0.142, 0.55, 0, -0.42);
  } else if (role === 2) {
    // APOYO: hombreras y cuello blindados, cinta cruzada, cajas de munición y el LC-90 en la espalda.
    for (const s of [-1, 1]) {
      p.b(col.armor, [s * 0.262, 0.492, 0.0], [0.05, 0.15, 0.19], [0, 0, -s * 0.2], 0.022);
      p.b(col.armor, [s * 0.271, 0.394, 0.0], [0.042, 0.075, 0.17], [0, 0, -s * 0.06], 0.018);
      p.b(col.strap, [s * 0.272, 0.434, 0.0], [0.046, 0.014, 0.18], [0, 0, -s * 0.12], 0.004);
      for (const z of [-0.06, 0.06]) p.rod(col.metal, [s * 0.276, 0.53, z], [s * 0.288, 0.528, z], 0.007, 0.007, 8);
      // Cajas de munición a los costados del vientre
      p.b(col.dark, [s * 0.1, 0.235, -0.252], [0.105, 0.115, 0.066], null, 0.012);
      p.b(col.strap, [s * 0.1, 0.284, -0.254], [0.112, 0.022, 0.074], null, 0.006);
    }
    for (let i = 0; i < 9; i++) {
      const a = -1.95 + i * 0.488;
      p.b(col.armor, [Math.sin(a) * 0.135, 0.575, 0.012 - Math.cos(a) * -0.125], [0.07, 0.07, 0.026], [0, a, 0], 0.01);
    }
    // Cinta de cartuchos en bandolera
    for (let i = 0; i < 15; i++) {
      const k = i / 14,
        x = -0.135 + 0.27 * k,
        y = 0.5 - 0.17 * k,
        z = -0.196 - 0.026 * Math.sin(k * Math.PI) - 0.028 * k;
      p.rod(col.brass, [x - 0.012, y - 0.022, z], [x + 0.012, y + 0.022, z], 0.0062, 0.0058, 7);
      p.rod(0x8f5b38, [x + 0.012, y + 0.022, z], [x + 0.018, y + 0.034, z], 0.0045, 0.0015, 7);
      if (i % 2) p.b(col.black, [x, y - 0.002, z + 0.005], [0.022, 0.009, 0.005], [0, 0, -0.5]);
    }
    // LC-90 en diagonal: tubo, abrazaderas, tobera, mira plegada y cohete de repuesto.
    const at = (t, off = 0) => [0.17 - 0.36 * t + off, 0.12 + 0.62 * t, 0.372];
    b.rod(col.tube, at(-0.12), at(1.02), 0.041, 0.041, 18);
    for (const t of [0.12, 0.45, 0.8]) b.rod(col.metal, at(t), at(t + 0.035), 0.0455, 0.0455, 18);
    b.rod(0xc9a33a, at(0.9), at(0.92), 0.0422, 0.0422, 18);
    b.rod(col.metal, at(-0.12), at(-0.21), 0.043, 0.06, 18);
    b.rod(col.black, at(1.02), at(1.045), 0.047, 0.046, 18);
    b.b(col.metal, [at(0.62)[0] + 0.045, at(0.62)[1] + 0.03, 0.385], [0.034, 0.055, 0.04], [0, 0, 0.53], 0.006);
    const mate = (t) => [at(t)[0] + 0.082, at(t)[1] + 0.052, 0.35];
    p.rod(0x5d6256, mate(0.1), mate(0.62), 0.024, 0.024, 12);
    p.rod(col.red, mate(0.62), mate(0.645), 0.0345, 0.0345, 12);
    p.rod(0x5d6256, mate(0.645), mate(0.83), 0.036, 0.003, 14);
    for (const t of [0.25, 0.7]) c.b(col.strap, [at(t)[0] + 0.03, at(t)[1] + 0.018, 0.365], [0.19, 0.026, 0.104], [0, 0, 0.53], 0.012);
  } else {
    // TIRADOR: ala de sombrero, flecos de camuflaje, telémetro y antena larga.
    const frond = (to, x, y, z, len, w, rx, ry, rz, i) => {
      const tint = [col.camo, col.camo2, team ? 0x94815a : 0x4f5f36, team ? 0x66573b : 0x2f3a24, team ? 0xa8905f : 0x78773f][i % 5];
      // Hoja angosta que termina en punta, doblada al medio.
      const g = new T.BufferGeometry(),
        a = w / 2;
      const q = [-a, 0, 0, a, 0, 0, a * 0.7, -len * 0.55, 0.012, -a * 0.7, -len * 0.55, 0.012, 0, -len, 0.002],
        ix = [0, 1, 2, 0, 2, 3, 3, 2, 4],
        flat = [],
        uv = [];
      for (const side of [0, 1])
        for (let t = 0; t < ix.length; t += 3)
          for (const v of side ? [ix[t], ix[t + 2], ix[t + 1]] : [ix[t], ix[t + 1], ix[t + 2]]) {
            flat.push(q[v * 3], q[v * 3 + 1], q[v * 3 + 2]);
            uv.push(q[v * 3] * 6 + 0.5, q[v * 3 + 1] * 6);
          }
      g.setAttribute('position', new T.Float32BufferAttribute(flat, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      to.add(g, tint, [x, y, z], [rx, ry, rz]);
    };
    // Capa sobre los hombros y flecos que caen por la espalda y los brazos
    for (const s of [-1, 1]) c.b(col.camo, [s * 0.155, 0.535, 0.03], [0.2, 0.045, 0.21], [0, 0, -s * 0.2], 0.024);
    c.b(col.camo2, [0, 0.55, 0.13], [0.26, 0.07, 0.12], [0.2, 0, 0], 0.03);
    for (let i = 0; i < 90; i++) {
      const x = -0.27 + 0.54 * rnd(),
        back = rnd() < 0.74,
        row = rnd();
      if (back) frond(c, x * 0.85, 0.57 - row * 0.26, 0.2 + 0.15 * smoothStep(row * 3.4) + rnd() * 0.012, 0.13 + rnd() * 0.1, 0.028 + rnd() * 0.02, -0.12 - rnd() * 0.25, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, i);
      else {
        const s = x < 0 ? -1 : 1;
        frond(c, s * (0.252 + rnd() * 0.02), 0.545 - row * 0.09, -0.08 + rnd() * 0.18, 0.1 + rnd() * 0.08, 0.022 + rnd() * 0.014, 0, s * (1.2 + rnd() * 0.6), s * 0.2, i);
      }
    }
    p.b(col.camo2, [0.07, 0.425, -0.2], [0.082, 0.062, 0.044], null, 0.012);
    for (const x of [0.052, 0.088]) p.rod(0x27343a, [x, 0.425, -0.222], [x, 0.425, -0.228], 0.0125, 0.0125, 12);
    p.rod(col.metal, [0.17, 0.5, 0.17], [0.2, 0.95, 0.2], 0.004, 0.002, 6);
    // Ala blanda de sombrero, apenas caída a los lados, y flecos alrededor del casco
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      h.b(i % 3 ? col.camo : col.camo2, [Math.sin(a) * 0.127, 0.066 - 0.012 * Math.abs(Math.sin(a)), Math.cos(a) * 0.145], [0.062, 0.012, 0.075], [0.24, a, 0], 0.004);
    }
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2,
        front = Math.cos(a) < -0.45,
        up = rnd();
      frond(h, Math.sin(a) * (0.127 - 0.05 * up), 0.085 + 0.07 * up, Math.cos(a) * (0.146 - 0.05 * up), front ? 0.035 + rnd() * 0.02 : 0.07 + rnd() * 0.06, 0.02 + rnd() * 0.014, -0.5 - 0.5 * up, a, (rnd() - 0.5) * 0.8, i);
    }
  }
  const mold = { chest: [c.end('canvas'), p.end('polymer')], head: [h.end('canvas')], tube: role === 2 ? [b.end('polymer')] : [] };
  for (const list of Object.values(mold)) for (const m of list) m.castShadow = m === mold.chest[0] || role === 2;
  kitMolds.set(key, mold);
  return mold;
}
// En una pantalla de celular el detalle fino deja de distinguirse antes.
const PALM_SIZE = globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.55 : 1;
const UP3 = new T.Vector3(0, 1, 0),
  side3 = new T.Vector3(),
  flat3 = new T.Vector3(),
  goal3 = new T.Vector3();
const smoothStep = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
function buildRoleKits(team, chest, face) {
  let worn = [],
    tube = null,
    now = -1;
  const wear = (role = 0) => {
    const r = Number.isInteger(role) && role >= 0 && role <= 3 ? role : 0;
    if (r === now) return;
    now = r;
    for (const m of worn) m.removeFromParent();
    const near = roleMold(team, r, 0),
      far = roleMold(team, r, 1);
    worn = [];
    tube = null;
    for (const [bone, part] of [[chest, 'chest'], [face, 'head'], [chest, 'tube']])
      near[part].forEach((m, i) => {
        if (!m.isMesh) return;
        const lod = new T.LOD();
        lod.addLevel(m.clone(), 0, 0.1);
        const back = far[part][i].clone();
        back.castShadow = false;
        lod.addLevel(back, 14 * PALM_SIZE, 0.1);
        // A más de 70 m no se distingue: se deja de dibujar.
        lod.addLevel(new T.Group(), 70, 0.1);
        bone.add(lod);
        worn.push(lod);
        if (part === 'tube') tube = lod;
      });
  };
  wear.tube = (on, tuck) => {
    if (!tube) return;
    tube.visible = on;
    // Ajustar la correa y recoger el tubo contra la mochila al trepar.
    tube.position.set(-0.08 * tuck, -0.035 * tuck, -0.06 * tuck);
    tube.rotation.z = -0.29 * tuck;
  };
  return wear;
}
// Material del soldado: una sola pasada para todo el cuerpo, pero cada parte se ve de lo que es.
// Tela con pliegues y desgaste, cordura con costuras, piel con barba o pintura, y vidrio que refleja.
// El barro sube desde las botas y se junta en rodillas, codos y asiento.
const HEAD = `
attribute vec4 stuff;attribute vec3 rest;varying vec4 vStuff;varying vec3 vRest;varying float vBone;varying float vMine;
`;
const LOOK = `
varying vec4 vStuff;varying vec3 vRest;varying float vBone;varying float vMine;uniform float uSelf;
uniform vec4 uStain[5];uniform vec4 uPath[5];uniform int uStains;
uniform vec4 uLook;uniform vec4 uFace;uniform vec3 uTone;uniform vec3 uDirt;uniform vec3 uKnit;
float sHash(vec3 p){p=fract(p*.3183099+vec3(.11,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float sNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(sHash(i),sHash(i+vec3(1,0,0)),f.x),mix(sHash(i+vec3(0,1,0)),sHash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(sHash(i+vec3(0,0,1)),sHash(i+vec3(1,0,1)),f.x),mix(sHash(i+vec3(0,1,1)),sHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float sBlood=0.;
// Manchas de sangre: alrededor del camino que hizo la bala por el cuerpo (chica donde entró, grande donde salió),
// con el borde irregular y corrida para abajo por la tela.
float sStain(float big,float mid){
 float k=0.;
 for(int i=0;i<5;i++){
  if(i>=uStains)break;
  if(abs(vBone-uPath[i].w)>.5)continue;
  vec3 q=vRest-uStain[i].xyz;float a=dot(q,uPath[i].xyz);q-=uPath[i].xyz*a;
  q.y*=q.y<0.?.52:1.2;
  float R=uStain[i].w*(a>0.?1.35:.85),d=length(q)-(mid-.5)*.055-(big-.5)*.05;
  k=max(k,1.-smoothstep(R*.5,R,d));
 }
 return k;}
float isBone(float a,float b){return step(a-.5,vBone)*step(vBone,b+.5);}
// Pliegues: arrugas que cruzan el brazo o la pierna, más marcadas cerca de las articulaciones.
float sFold(vec3 q){
 float w=sNoise(q*vec3(9.,7.,9.)+uLook.x);
 float a=sNoise(vec3(q.x*11.,q.y*30.+w*5.,q.z*11.)+uLook.x*3.);
 float b=sNoise(vec3(q.x*26.,q.y*58.+w*9.,q.z*26.)+7.);
 a=1.-abs(a*2.-1.);b=1.-abs(b*2.-1.);
 return a*a*.72+b*b*.28;}
float sKnit(){return uFace.z*step(1.5,vBone)*step(vBone,2.5)*smoothstep(-.03,-.036,vRest.y-.35*max(0.,abs(vRest.x)-.045));}
`;
const SURFACE = `#include <color_fragment>
float sNear=1.-smoothstep(14.,30.,vViewPosition.z);
vec3 sP=vRest+vBone*vec3(1.7,.9,2.3);
float sBig=sNoise(sP*7.+uLook.x*5.),sMid=sNoise(sP*31.),sTiny=sNear>0.?sNoise(sP*210.):.5;
float sMask=vStuff.z*sKnit(),sSkin=vStuff.z-sMask,sGlass=vStuff.w,sCloth=vStuff.x,sWeb=vStuff.y+sMask;
float sWear=0.,sF=0.;
{
 vec3 c=diffuseColor.rgb;float l=dot(c,vec3(.3,.59,.11));
 // Tela: colores lavados por el sol y sombra adentro de cada pliegue.
 if(sCloth>.01){sF=sFold(sP);
  vec3 k=mix(c,vec3(l),.13+.16*uLook.z);k=mix(k,k*1.22+.012,uLook.z*.55);
  k*=.74+.42*smoothstep(.05,.75,sF);k*=.92+.17*sBig;c=mix(c,k,sCloth);}
 // Cordura y cinta: trama horizontal, roces claros en los bordes y costuras.
 if(sWeb>.01){float close=sNear*smoothstep(4.5,2.,vViewPosition.z),t=.5+.25*(sin((vRest.x+vRest.z)*1500.)+sin(vRest.y*1500.));
  // Costura de refuerzo cada 2,5 cm, como la cinta MOLLE.
  float row=abs(fract(vRest.y*40.)-.5);
  vec3 k=c*(.95+.1*mix(.5,t,close))*(.84+.3*sBig)*(1.-.13*smoothstep(.455,.49,row)*sNear);sWear=smoothstep(.62,.9,sMid)*smoothstep(.35,.7,sBig);
  k=mix(k,vec3(l)*1.35+.02,.3*sWear);c=mix(c,k,vStuff.y);}
 // Goma, cuero y metal pintado: rayas y polvo.
 float hard=clamp(1.-sCloth-vStuff.y-vStuff.z-sGlass,0.,1.);
 c=mix(c,c*(.82+.3*sBig)+vec3(.035,.032,.027)*smoothstep(.55,.95,sMid),hard);
 // Piel: tono propio, rojez en nariz y pómulos, poros, barba de varios días y pintura de cara.
 if(sSkin>.01){
  vec3 k=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.2)*1.06*uTone;float y=vRest.y,x=abs(vRest.x),fr=smoothstep(-.04,-.09,vRest.z);
  k=mix(k,k*vec3(1.17,.86,.8),fr*.65*exp(-pow((y+.036)/.017,2.))*(.35+.65*smoothstep(.0,.05,x)+exp(-pow(x/.012,2.))));
  k*=.93+.1*sMid+.07*(sTiny-.5)*sNear;
  float beard=uFace.x*.85*smoothstep(-.05,-.071,y+.12*max(0.,x-.045))*(1.-.75*exp(-pow((y+.0725)/.011,2.)-pow(x/.026,2.)))*(.75+.25*sMid);
  k=mix(k,vec3(.045,.036,.03)+k*.16,beard*(.5+.5*mix(.5,smoothstep(.35,.7,sTiny),sNear)));
  float st=sNoise(vec3(vRest.x*19.+vRest.y*34.+uLook.x,vRest.y*21.-vRest.x*12.,uLook.x*2.));
  k=mix(k,st>.57?vec3(.028,.034,.022):vec3(.105,.115,.062),uFace.y*fr*smoothstep(.4,.47,abs(st-.5)+.36)*.82);
  k=mix(k,k*.75,.5*smoothstep(.5,.85,sBig));
  c=mix(c,k,sSkin/max(.001,vStuff.z));}
 if(sMask>.01){float rib=.5+.5*sin(vRest.x*1500.);c=mix(c,uKnit*(.8+.3*mix(.5,rib,sNear))*(.85+.3*sBig)*(.55+.6*l/.25),clamp(sMask,0.,1.));}
 // Lente: oscuro, lo que se ve es el reflejo.
 // Lente espejada: cielo arriba, horizonte y suelo abajo, con dos franjas de brillo en diagonal.
 float sMir=sGlass*smoothstep(.06,.16,l);vec3 sLen=c;
 c=mix(c,vec3(.012,.014,.016)+c*.35,sGlass);
 if(sMir>.0){float h=vRest.y-.008+.12*abs(vRest.x)*abs(vRest.x)*8.;vec3 m=mix(sLen*.16,sLen*.62,smoothstep(-.03,-.004,h));m=mix(m,sLen*1.15+.1,smoothstep(-.004,.0,h)*(1.-smoothstep(.0,.03,h)));
  float b=vRest.x+vRest.y*.7;m+=(.34*smoothstep(.004,.0,abs(b-.034)-.007)+.2*smoothstep(.003,.0,abs(b-.054)-.002));c=mix(c,m,sMir);}
 // Barro y polvo.
 float y=vRest.y;
 float d=isBone(7.,8.)*.85+isBone(5.,6.)*mix(.85,.12,smoothstep(-.4,-.05,y))+isBone(5.,6.)*.55*smoothstep(-.1,0.,y)*smoothstep(.02,-.05,vRest.z)
  +isBone(3.,4.)*.4*smoothstep(-.28,-.42,y)+isBone(0.,0.)*.22+isBone(1.,1.)*.12+isBone(2.,2.)*.1+isBone(9.,10.)*.16+isBone(11.,12.)*mix(.18,.5,smoothstep(-.09,0.,y))+isBone(13.,14.)*.35;
 float dn=smoothstep(.95-d*uLook.y,1.35-d*uLook.y*.9,sBig*.62+sMid*.38+.35*d);
 dn=clamp(dn+.16*d*uLook.y,0.,.88)*(1.-.75*sGlass)*(1.-.55*vStuff.z);
 c=mix(c,uDirt*(.72+.5*sMid),dn*.8);
 if(uStains>0){sBlood=sStain(sBig,sMid)*(1.-.45*sGlass);c=mix(c,vec3(.105,.0075,.005)*(.7+.75*sMid),sBlood*.93);dn*=1.-sBlood;}
 diffuseColor.rgb=c;
 sWear=max(sWear,dn);
}
`;
const looks = [
  // tono de piel, barba, pintura de cara, pasamontañas
  [[1.06, 1.03, 1.0], 0.55, 0, 0],
  [[0.94, 0.9, 0.86], 0.25, 0.9, 0],
  [[1.1, 1.1, 1.1], 0.1, 0, 1],
  [[0.72, 0.64, 0.58], 0.75, 0, 0],
  [[1.0, 0.97, 0.92], 0.95, 0, 0],
  [[0.5, 0.42, 0.37], 0.4, 0, 0],
  [[1.12, 1.08, 1.05], 0.35, 0.75, 0],
  [[0.86, 0.78, 0.7], 0.3, 0, 1],
];
function dress(base, team) {
  const mat = base.clone(),
    u = {
      uLook: { value: new T.Vector4(0, 0.8, 0.4, 0) }, // semilla, suciedad, desgaste, corrimiento del camuflaje
      uStain: { value: Array.from({ length: 5 }, () => new T.Vector4()) }, // punto en el hueso y radio
      uPath: { value: Array.from({ length: 5 }, () => new T.Vector4()) }, // hacia dónde iba la bala, y hueso
      uStains: { value: 0 },
      uSelf: { value: 0 }, // el cuerpo propio desde los ojos: sin cabeza ni brazos (la sombra los conserva)
      uFace: { value: new T.Vector4(0.5, 0, 0, 0) },
      uTone: { value: new T.Vector3(1, 1, 1) },
      uDirt: { value: new T.Color(desert ? 0xa3845c : 0x5a4932) },
      uKnit: { value: new T.Color(team ? 0x6d5d48 : 0x3f4437) },
    };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff=stuff;vRest=rest;vBone=skinIndex.x;\nvMine=vBone>8.5||abs(vBone-2.)<.5?1.:.0;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LOOK)
      .replace('#include <map_fragment>', 'if(uSelf*vMine>.5||(uSelf>1.5&&abs(vBone-1.)<.1&&vRest.y>.41))discard;\ndiffuseColor.rgb*=mix(vec3(.92),texture2D(map,vMapUv+vec2(0.,uLook.w*vStuff.x)).rgb,vStuff.x);')
      .replace('#include <color_fragment>', SURFACE)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(sCloth+.9*sWeb+.72*clamp(1.-sCloth-vStuff.y-vStuff.z-sGlass,0.,1.))+(.5+.16*sMid)*sSkin,.05,1.);
        roughnessFactor=mix(mix(roughnessFactor,.97,.7*sWear),.07+.25*sWear,sGlass);
        roughnessFactor=mix(roughnessFactor,.46,sBlood*.85);`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor*(1.-vStuff.z),.42,sGlass);')
      .replace(
        '#include <normal_fragment_maps>',
        `#ifdef USE_BUMPMAP
        {
          // Relieve de la trama (no sobre la piel ni el vidrio) y, encima, el de los pliegues.
          vec2 dh=dHdxy_fwd()*(1.-vStuff.z)*(1.-sGlass);
          float h=(sF*sCloth*.0105+sTiny*sSkin*.0009+sMid*(sSkin*.0012+sWeb*.0016))*sNear;
          dh+=vec2(dFdx(h),dFdy(h));
          normal=perturbNormalArb(-vViewPosition,normal,dh,faceDirection);
        }
        #endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          // Pelusa de la tela y borde de la piel a contraluz.
          float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.5);
          outgoingLight+=diffuseColor.rgb*rim*(.16*(sCloth+sWeb)+.22*sSkin)*(reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.02)));
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'soldado';
  mat.userData.blood = u;
  mat.userData.vary = (n) => {
    const r = (k) => ((Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1,
      [tone, beard, paint, knit] = looks[Math.floor(r(1) * looks.length)];
    u.uLook.value.set(r(2) * 20, 0.55 + 0.5 * r(3), r(4), r(5));
    u.uFace.value.set(beard, paint, knit, 0);
    u.uTone.value.fromArray(tone);
  };
  return mat;
}
// Cuánto patea cada arma (1: fusil de asalto).
const PUNCH = { 1: 1.35, 2: 0.6, 3: 0.75, 4: 1.05, 5: 0, 6: 1.9, 7: 0.85, 8: 2, 10: 1.2, 11: 1.75, 12: 0.55, 13: 1.5, 14: 0.95, 15: 0.75, 16: 1.5, 17: 0.6 };
// Dónde queda cada arma guardada, respecto del torso.
const turnTo = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ')),
  STOW = {
    long: { p: new T.Vector3(-0.1, 0.12, -0.19), q: turnTo(-1.05, 0.75, 0.35) },
    short: { p: new T.Vector3(0.235, 0.02, -0.01), q: turnTo(-1.42, 0, 0) },
    knife: { p: new T.Vector3(0.08, 0.26, -0.22), q: turnTo(-0.6, 0.9, 0) },
    tube: { p: new T.Vector3(0.18, 0.42, 0.12), q: turnTo(0.95, 0.35, 0) },
  };
export function makeSoldier(team, rifle, role = 0) {
  const root = new T.Group();
  root.name = team ? 'Escuadra · árido' : 'Escuadra · oliva';
  ripPBR ??= clothPBR();
  const art = (cached[team] ??= {
    geometry: [0, 1, 2].map((level) => bodyGeometry(team, level)).flatMap((g, k) => (k === 2 && PALM_SIZE < 1 ? [g, simplify(g, 0.042)] : g)),
    mat: new T.MeshStandardMaterial({
      map: textile(team),
      bumpMap: ripPBR.bumpMap,
      bumpScale: 0.0052,
      roughnessMap: ripPBR.roughnessMap,
      roughness: 1,
      metalness: 0.04,
      vertexColors: true,
      envMapIntensity: 0.42,
    }),
  });
  // Misma malla y mismo programa para todos; cambian la cara, la mugre y el dibujo del camuflaje.
  const skin = dress(art.mat, team);
  skin.userData.vary(role * 3 + 1);
  const bones = Array.from({ length: 15 }, () => new T.Bone());
  root.add(...bones);
  const skeleton = new T.Skeleton(bones, restInverses()),
    lod = new T.LOD();
  art.geometry.forEach((geometry, k) => {
    const mesh = new T.SkinnedMesh(geometry, skin);
    mesh.bind(skeleton, new T.Matrix4());
    mesh.castShadow = k < 2;
    mesh.receiveShadow = true;
    mesh.boundingSphere = new T.Sphere(V(0, 0.83, 0), 1.85);
    lod.addLevel(mesh, k === 3 ? 42 : [0, 9, 27][k] * PALM_SIZE, 0.12);
  });
  root.add(lod);
  // Mano de apoyo en el arma, izquierda cerrada, derecha en el arma y puño del cuchillo.
  const hands=[[0,'i'],'cargador',[0,'d'],'cuchillo'].map((name,i)=>{
    const mesh=glove(name,i<2,false,team?1:0);
    bones[i<2?Lhand:Rhand].add(mesh);
    return mesh;
  });
  rifle = rifle || new T.Group();
  root.add(rifle);
  // Para el cuerpo suelto (ragdoll.js): huesos y arma del soldado.
  root.userData.bones = bones;
  root.userData.gun = rifle;
  const hip = bones[pelvis],
    chest = bones[torso],
    face = bones[head];
  // La cabeza propia no se dibuja en primera persona: la cámara va ahí.
  root.userData.face = face;
  // Mochila de cada clase: acostado, la espalda queda más levantada.
  const PACK = [0, 0.03, 0.055, 0.03];
  let worn = role || 0;
  const kits = buildRoleKits(team, chest, face),
    setRole = (r) => kits((worn = Number.isInteger(r) && r >= 0 && r <= 3 ? r : 0));
  setRole(role);
  root.userData.setRole = setRole;
  // Mancha del tiro que entró en p (mundo) yendo hacia dir. Se agranda despacio, como la tela que se empapa.
  const blood = skin.userData.blood,
    soak = [];
  let stained = 0;
  root.userData.stain = (p, dir, size = 0.075) => {
    let best = 1e9,
      bone = torso;
    root.updateMatrixWorld();
    for (let b = pelvis; b <= Rsleeve; b++) {
      if (b === Lboot || b === Rboot) continue;
      point.copy(p).applyMatrix4(inverseOf.copy(bones[b].matrixWorld).invert());
      // Distancia al eje del hueso: el tronco va para arriba; brazos y piernas, para abajo.
      const [lo, hi, r] = b === torso ? [0.05, 0.5, 0.17] : b === pelvis ? [-0.06, 0.06, 0.15] : b === head ? [-0.06, 0.12, 0.1] : [-0.36, 0, b < Larm ? 0.08 : 0.055],
        d = Math.hypot(point.x, point.y - max(lo, min(hi, point.y)), point.z) - r;
      if (d < best) (best = d), (bone = b);
    }
    const i = stained++ % 5;
    inverseOf.copy(bones[bone].matrixWorld).invert();
    point.copy(p).applyMatrix4(inverseOf);
    blood.uStain.value[i].set(point.x, point.y, point.z, size * 0.45);
    point.copy(dir).transformDirection(inverseOf);
    blood.uPath.value[i].set(point.x, point.y, point.z, bone);
    blood.uStains.value = min(5, stained);
    soak[i] = size * (bone === head ? 0.7 : bone >= Larm ? 0.75 : 1);
  };
  let bound = false, // venda puesta en el brazo izquierdo
    swathe = null,
    tied = 0;
  root.userData.wash = () => {
    stained = blood.uStains.value = soak.length = 0;
    bound = false;
    swathe?.show(0, 0, 0);
  };
  root.userData.bind = () => (bound = true);
  // Cuerpo propio visto desde los ojos: la cabeza y los brazos no se dibujan (los brazos y el arma los pone la
  // primera persona), pero la sombra es la del soldado entero, con un arma simple que solo hace sombra.
  let stand = null;
  root.userData.self = (on) => {
    // En el celular el cuerpo propio va siempre con la malla liviana: se ve de reojo y se dibuja en cada cuadro.
    if (PALM_SIZE < 1 && lod.autoUpdate === !!on) {
      lod.autoUpdate = !on;
      if (on) lod.levels.forEach((l, k) => (l.object.visible = k === 1));
    }
    blood.uSelf.value = +on; // 2: sentado, además sin el cuello de la chaqueta, que queda a la altura de la vista
    root.userData.mine = !!on;
    for (const b of [face, bones[Lhand], bones[Rhand], bones[Lsleeve]]) b.visible = !on;
    if (on && !stand) {
      const g = new T.BoxGeometry(0.05, 0.09, 0.78).translate(0, 0.03, -0.18);
      stand = new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      stand.castShadow = true;
      root.add(stand);
    }
    if (stand) (stand.visible = !!on && rifle.visible), stand.position.copy(rifle.position), stand.quaternion.copy(rifle.quaternion);
    if (on) rifle.visible = false;
  };
  // Dónde quedan los ojos respecto del soldado, ya animado.
  root.userData.eyes = (to) => to.set(0, 0.09, -0.1).applyQuaternion(face.quaternion).add(face.position);
  root.userData.neck = (to) => to.copy(face.position);
  root.userData.soak = (dt) => {
    for (let i = 0; i < soak.length; i++) blood.uStain.value[i].w += (soak[i] * 1.5 - blood.uStain.value[i].w) * (1 - Math.exp(-dt * 0.55));
  };
  const inverseOf = new T.Matrix4(),
    m = new T.Matrix4(),
    axisX = V(),
    axisY = V(),
    axisZ = V();
  function orient(b, a, z, pole, len) {
    b.position.copy(a);
    axisY.subVectors(a, z);
    b.scale.y = axisY.length() / len;
    axisY.normalize();
    axisX.crossVectors(axisY, pole).normalize();
    axisZ.crossVectors(axisX, axisY);
    b.quaternion.setFromRotationMatrix(m.makeBasis(axisX, axisY, axisZ));
  }
  const mid = V(),
    dir = V(),
    bend = V();
  function solve(b1, b2, a, z, pole, l1, l2) {
    dir.subVectors(z, a);
    const len = max(0.01, dir.length());
    dir.multiplyScalar(1 / len);
    const x = (len * len + l1 * l1 - l2 * l2) / (2 * len);
    const y = sqrt(max(0.0003, l1 * l1 - x * x));
    bend.copy(pole).addScaledVector(dir, -dir.dot(pole)).normalize();
    mid.copy(a).addScaledVector(dir, x).addScaledVector(bend, y);
    // The knee sits in front of the leg, elbow behind the arm.
    if (b1 <= Rthigh) bend.negate();
    orient(bones[b1], a, mid, bend, l1);
    orient(bones[b2], mid, z, bend, l2);
  }
  const start = V(),
    point = V(),
    pole = V(),
    target = V(),
    hint = V();
  let phase = 0,
    cycle = 0,
    move = 0,
    roam = 0,
    // Acompañante del cuatri: de qué lado del conductor saca el fusil (-1 derecha, 1 izquierda).
    aimSide = -1,
    aimYaw = -0.65,
    // Envión al frenar: resorte apenas sub-amortiguado, el torso se va adelante, se pasa un
    // poquito para atrás y se asienta.
    lunge = 0,
    lungeV = 0,
    lurch = 0,
    lurchV = 0;
  // Cargador (o caja) del arma que lleva puesta, para moverlo con la mano al recargar.
  const pieces = {},
    inverse = new T.Quaternion(),
    flat = new T.Quaternion(),
    turned = new T.Euler();
  // Retroceso: cada tiro es un empujón y el cuerpo lo devuelve con resortes. El arma vuelve rápido al hombro
  // (back), la boca sube y baja más lento (rise), se va un poco de costado (side) y el torso acompaña (body).
  const kick = { back: 0, vBack: 0, rise: 0, vRise: 0, side: 0, vSide: 0, body: 0, vBody: 0, was: 0 };
  let tubeLoad = null; // cargando el lanzacohetes: por dónde va la mano
  const tubeEye = { position: new T.Vector3(), quaternion: new T.Quaternion() };
  let carrying = null,
    heldBy = -1;
  const cuffs = [V(), V(), V()];
  // Inercia del cuerpo: aceleración, giro en el lugar, salto, caída, golpes y cansancio.
  // quirk: desfase propio de cada soldado (sale de su número, igual en todas las pantallas).
  let quirk = 7.3;
  root.userData.setQuirk = (n) => {
    quirk = (n * 7.919) % 40;
    skin.userData.vary(n);
  };
  const lag = [0, 0], // cuánto quedó atrás cada pie al girar en el lugar
    swing = [0, 0], // paso en curso para acomodarlo (1 a 0)
    swung = [0, 0],
    jolted = { x: 0, z: 0, vx: 0, vz: 0 };
  const lyingPose = fallen();
  let runX = 0,
    runZ = 0,
    bank = 0,
    hop = 0,
    drop = 0,
    squash = 0,
    squashV = 0,
    wasAir = false,
    tired = 0,
    lungs = 0;
  function loadPiece(slot) {
    if (pieces[slot]) return pieces[slot];
    const o = rifle.getObjectByName('variant' + slot)?.getObjectByName(slot === 7 ? 'ammoBox' : 'mag' + slot);
    if (o) {
      o.userData.home ??= o.position.clone();
      pieces[slot] = o;
    }
    return o;
  }
  // El cargador vacío cae al piso y queda ahí unos segundos.
  let shed = false,
    spent = null;
  function letGo(load) {
    shed = true;
    if (!root.parent) return;
    if (spent) spent.o.removeFromParent();
    const o = load.clone();
    rifle.updateWorldMatrix(true, false);
    load.parent.updateWorldMatrix(true, false);
    o.position.copy(load.userData.home);
    o.updateMatrix();
    o.applyMatrix4(load.parent.matrixWorld);
    o.visible = true;
    root.parent.add(o);
    setTimeout(() => o.removeFromParent(), 9000);
    spent = { o, vy: -0.3, left: 5, floor: root.position.y + 0.02, turn: 3 + (quirk % 3) };
  }
  function dropSpent(dt) {
    if (!spent) return;
    const { o } = spent;
    if (o.position.y > spent.floor) {
      spent.vy -= 9.8 * dt;
      o.position.y = max(spent.floor, o.position.y + spent.vy * dt);
      o.rotation.x += spent.turn * dt;
      o.rotation.z += spent.turn * 0.6 * dt;
      if (o.position.y === spent.floor) o.rotation.set(0, o.rotation.y, pi / 2);
    }
    if ((spent.left -= dt) < 0 || o.parent !== root.parent) o.removeFromParent(), (spent = null);
  }
  let posture,
    ghost = null,
    melt = 0;
  const lastRoot = new T.Matrix4(),
    ghostAt = new T.Matrix4(),
    ghostScale = new T.Vector3();
  root.animate = ({
    t = 0,
    dt = 0.016,
    speed = 0,
    prone = 0, crouch = 0,
    pitch = 0,
    reload = 0,
    fire = 0,
    dead = 0,
    strafe = 0,
    back = null,
    low = 0,
    toss = 0,
    ready = 0,
    seated = false,
    driver = false,
    steer = 0,
    // Cuatriciclo: se va a horcajadas, con las manos en el manubrio y los pies en los apoyapiés.
    // El soldado va parado en el sistema del cuatri, con la cadera sobre el asiento (y 0.88).
    quad = false,
    // Acompañante del cuatri: cuánto gira el torso hacia donde mira (las piernas siguen al cuatri).
    twist = 0,
    tumble = 0,
    surge = 0,
    sway = 0,
    // En el aire y velocidad vertical (salto y caída), giro del cuerpo en rad/s, golpe recibido
    // en este cuadro ({x, z} hacia dónde lo empuja).
    air = false,
    vy = 0,
    turn = 0,
    jolt = null,
    // Caído y herido (0 a 1) y en qué postura queda (el byte que manda el servidor, ver caidos.js).
    down = 0,
    fall: lying = 0,
    // Artillero de la camioneta: parado, con las manos en las empuñaduras de la ametralladora.
    mount = false,
    // Arrastrando a un caído (haul) o siendo arrastrado (hauled), de 0 a 1.
    haul = 0,
    hauled = 0,
    // Vendándose (o vendando a otro): peso de la pose, de 0 a 1, y si es a un compañero.
    wrap = 0,
    wrapMate = false,
    // Por dónde va (0 a 1): sobre, tirón, apósito, vueltas y punta pegada (los momentos son los de vendaje.js).
    wrapU = 0,
    // Cambiando de arma: 0 a 0,5 guarda la que lleva; de 0,5 a 1 saca la otra.
    swap = 1,
    // Subiendo o bajando de un vehículo: de dónde se agarra cada mano (puntos del mundo, con su peso w) y
    // k, cuánto soltó el arma, que queda colgada de la correa delante del pecho.
    // Tirándose o levantándose: la izquierda se apoya en el piso (0 a 1).
    prop = 0,
    // Cansancio de verdad (0 a 1); sin dato, se calcula por lo que corre.
    tired: spent = null,
    grab = null,
    // Trepando a un vehículo: postura de la toma (abordar.js), con su peso w.
    board = null,
  } = {}) => {
    // Sentarse o pararse (o agarrar la ametralladora) no es un corte: el cuerpo pasa de una postura a
    // la otra desde donde estaba en el mundo.
    const seat = seated ? (quad ? 2 : 1) : mount ? 3 : 0;
    if (posture !== seat && posture !== undefined && root.visible) {
      ghost = [...bones, rifle].map((b) => [b, b.position.clone(), b.quaternion.clone()]);
      root.updateMatrix();
      ghostAt.copy(root.matrix).invert().multiply(lastRoot).decompose(point, flat, ghostScale);
      for (const g of ghost) g[1].applyQuaternion(flat).add(point), g[2].premultiply(flat);
      // Si apareció en otro lado (cambio de asiento, reaparición), no hay nada que fundir.
      melt = point.length() < 1.2 ? 1 : 0;
    }
    posture = seat;
    if (wrap > 0) (low = max(low, wrap)), (reload = toss = 0), wrapMate && (crouch = max(crouch, 0.4 * wrap));
    if (wrapU > 0) tied = wrapU;
    const dress = wrap > 0 ? smoothStep(wrap) : 0;
    if (haul > 0) (low = max(low, haul)), (crouch = max(crouch, 0.34 * haul)), (reload = toss = 0);
    if (mount) speed = crouch = prone = low = reload = toss = strafe = 0;
    if (wrap > 0 && seated && driver) low = 0;
    if (seated) {
      speed = 0;
      crouch = 0;
      dead = 0;
      ready = 0;
      tumble = 0;
    }
    const slot=rifle.userData.slot||0;
    dropSpent(dt);
    const post=setRest(slot,hasPost(rifle.userData.kit||0)).glove==='hold';
    const open=slot!==5&&!post&&!(seated&&driver)&&!mount&&(reload<.1||reload>.93)&&!(toss>0)&&!(down>0)&&!grab&&!(dress>.35);
    if(heldBy!==slot){
      heldBy=slot;
      hands[0].geometry=stillHand([slot,'i'],true,false);
      hands[0].position.copy(REST.pos).negate();
      hands[2].geometry=stillHand([slot,'d'],false,false);
      // Muñecas: dónde termina cada guante, para que la manga llegue justo ahí.
      cuffOf(gripOf([slot,'i']),true,cuffs[0],hint);
      cuffs[0].sub(REST.pos);
      cuffOf(gripOf(slot===5?'cuchillo':[slot,'d']),false,cuffs[2],hint);
    }
    if(hands[1].userData.post!==post){
      hands[1].userData.post=post;
      hands[1].geometry=stillHand(post?'vertical':'cargador',true,false);
      cuffOf(gripOf(post?'vertical':'cargador'),true,cuffs[1],hint);
    }
    hands[0].visible=lod.levels[0].object.visible && open;
    hands[1].visible=lod.levels[0].object.visible && !open;
    hands[2].visible=lod.levels[0].object.visible && slot!==5;
    hands[3].visible=lod.levels[0].object.visible && slot===5;
    if(slot===5&&!rifle.userData.knifeSet){
      // Mismo agarre que en primera persona: el mango por dentro del puño, en diagonal.
      const item=rifle.getObjectByName('variant5');
      if(item){
        item.rotation.set(.95,0,0);
        item.position.set(.004,0,0).sub(point.set(0,.094,.03).applyQuaternion(item.quaternion));
        rifle.userData.knifeSet=true;
      }
    }
    if (rifle.userData.kit) setBipod(rifle, prone || crouch ? 1 : 0, dt);
    dead = sat(dead);
    // Herido: se le aflojan las rodillas y va directo a su postura en el piso (heridos.js).
    down = seated ? 0 : sat(down);
    const hurt = smoothStep((down - 0.08) / 0.92) ** 1.35,
      ache = hurt > 0 ? fallPose(lying, t, quirk, lyingPose, PACK[worn]) : null;
    prone = seated ? 0 : prone * (1 - max(dead, sat(tumble))); crouch = sat(crouch)*(1-prone);
    pitch = max(-1.12, min(1.12, pitch));
    strafe = max(-1, min(1, strafe));
    low = sat(low);
    move += (sat(speed / 1.48) - move) * (1 - Math.exp(-dt * 10));
    if (seated || dead > 0) surge = sway = 0;
    for (let i = 0, h = Math.min(0.05, dt) / 2; i < 2; i++) {
      lungeV += (150 * (surge - lunge) - 15 * lungeV) * h;
      lunge += lungeV * h;
      lurchV += (150 * (sway - lurch) - 15 * lurchV) * h;
      lurch += lurchV * h;
    }
    const brace = lunge * (1 - prone);
    const h = Math.min(0.05, dt),
      upright = seated ? 0 : (1 - prone) * (1 - dead) * (1 - hurt);
    // Inclinarse al arrancar y hacia adentro de la curva.
    const goX = speed * strafe,
      goZ = speed * (back ?? -sqrt(max(0, 1 - strafe * strafe)));
    runX += (goX - runX) * (1 - Math.exp(-h * 5));
    runZ += (goZ - runZ) * (1 - Math.exp(-h * 5));
    const thrust = max(-1, min(1, (runZ - goZ) * 0.22)) * upright,
      thrustSide = max(-1, min(1, (goX - runX) * 0.22)) * upright;
    bank += (max(-1, min(1, turn * speed * 0.045)) * upright - bank) * (1 - Math.exp(-h * 7));
    // Salto: las piernas se recogen, se estiran para tocar el piso y las rodillas amortiguan.
    air = air && !seated && dead === 0;
    hop += (+air - hop) * (1 - Math.exp(-h * (air ? 11 : 20)));
    if (air) drop = max(drop, -vy);
    else {
      if (wasAir) squashV += min(3.4, 0.9 + drop * 0.42);
      drop = 0;
    }
    wasAir = air;
    squashV += (-170 * squash - 19 * squashV) * h;
    squash += squashV * h;
    if (fire > kick.was + 0.3) {
      const g = PUNCH[slot] ?? 1,
        hand = isShort(slot);
      kick.vBack += (hand ? 0.75 : 1.05) * g;
      kick.vRise += (hand ? 2.1 : 1.05) * g * (0.85 + 0.3 * Math.random());
      kick.vSide += (Math.random() - 0.42) * 0.7 * g;
      kick.vBody += 0.62 * g;
    }
    kick.was = fire;
    for (let i = 0, q = min(dt, 0.066) / 4; i < 4; i++) {
      kick.vBack += (-520 * kick.back - 36 * kick.vBack) * q;
      kick.back += kick.vBack * q;
      kick.vRise += (-210 * kick.rise - 21 * kick.vRise) * q;
      kick.rise += kick.vRise * q;
      kick.vSide += (-240 * kick.side - 20 * kick.vSide) * q;
      kick.side += kick.vSide * q;
      kick.vBody += (-130 * kick.body - 17 * kick.vBody) * q;
      kick.body += kick.vBody * q;
    }
    // Tiro recibido: el torso acusa el golpe y vuelve.
    if (jolt) {
      jolted.vx += jolt.x * 5.6;
      jolted.vz += jolt.z * 5.6;
    }
    for (const k of ['x', 'z']) {
      jolted['v' + k] += (-190 * jolted[k] - 16 * jolted['v' + k]) * h;
      jolted[k] += jolted['v' + k] * h;
    }
    const gait = move * (1 - dead) * (1 - hop),
      sprint = sat((speed - 4.7) * 0.68) * gait * (1 - crouch);
    // Ciclo de marcha en vueltas (0 a 1). Más cadencia y menos apoyo cuanto más rápido.
    // Agachado y cuerpo a tierra, pasos cortos y seguidos: la pierna doblada no llega más lejos.
    const freq = 0.95 + 0.17 * speed + 0.75 * crouch - 0.28 * prone,
      duty = max(0.3, min(0.62, 0.64 - 0.045 * speed));
    const before = cycle;
    if (speed > 0.05) cycle = (cycle + dt * freq) % 1;
    // Cada pie apoya el talón al empezar su fase de apoyo: el izquierdo en 0, el derecho en 0.5.
    if (move > 0.35 && !seated && dead === 0 && speed > 0.05 && (cycle < before || (before < 0.5 && cycle >= 0.5)))
      if (hop < 0.3) root.userData.footfall = (root.userData.footfall || 0) + 1;
    phase = cycle * tau;
    // Paso que recorre la cadera mientras un pie está apoyado: así el pie no patina.
    roam += (min(1.05, (speed * duty) / freq) - roam) * (1 - Math.exp(-dt * 8));
    // Después de correr respira más hondo y más rápido, y tarda en recuperarse.
    if (spent !== null) tired += (spent - tired) * (1 - Math.exp(-h * 4));
    else tired += (sprint - tired) * (1 - Math.exp(-h * (sprint > tired ? 0.35 : 0.16)));
    lungs += h * (2.3 + 3.6 * tired);
    const inhale = sin(lungs) * (0.35 + tired) * (1 - dead),
      breath = inhale * 0.008 * (1 - 0.7 * gait);
    // Quieto: pasa el peso de una pierna a la otra.
    const idle = (1 - gait) * (1 - hop) * upright * (1 - crouch),
      sag = sin(t * 0.41 + quirk) * idle;
    const drift = sin(phase) * gait,
      step = cos(2 * tau * (cycle - duty / 2)) * gait;
    // Al morir primero se aflojan las rodillas y después cae el cuerpo.
    const buckle = sat(dead * 2.2) * (1 - sat((dead - 0.45) * 3)),
      fall = max(sat(tumble), sat((dead - 0.18) / 0.82) ** 2 * (3 - 2 * sat((dead - 0.18) / 0.82)));
    crouch = max(crouch, buckle * 0.75, 0.8 * sat(down * 2.6) * (1 - prone) * (1 - hurt));
    // Caminar agachado: la cadera sube lo justo para que las rodillas no toquen el piso, y el
    // torso se echa adelante para no levantar la cabeza.
    const stalk = crouch * gait * upright;
    const bob = 0.022 + 0.044 * sprint;
    const waist = seated
      ? quad ? 0.985 + (driver ? 0 : 0.03) : 1.1
      : 0.936 - 0.463 * crouch + 0.17 * stalk - (0.04 + 0.05 * sprint) * gait - bob * (0.5 + 0.5 * step) + breath - 0.05 * brace - max(-0.05, min(0.3, squash * 1.5)) * (1 - 0.6 * crouch) - 0.008 * abs(sag);
    const hipY = (waist*(1-prone)+0.145*prone) * (1 - fall) + 0.157 * fall;
    // Al frenar los pies se clavan adelante y la cadera queda un poco atrás.
    const crawl = gait * prone;
    hip.position.set(0.028 * drift + 0.026 * sag + 0.045 * thrustSide, hipY, 0.57*prone + 0.087 * crouch + 0.156 * fall + 0.06 * brace - 0.05 * thrust);
    hip.rotation.set(
      (0.08 - 0.16 * crouch) * (1 - prone) - 1.44 * prone - 0.2 * stalk + fall * 1.42 - 0.05 * sprint * upright - 0.14 * hop,
      -0.09 + (0.15 + 0.08 * sprint) * cos(phase) * gait + 0.45 * (lag[0] + lag[1]) * 0.5 * upright + 0.2 * crawl * cos(phase),
      -0.052 * drift * (1 - prone) + 0.045 * sag + 0.07 * bank - 0.2 * crawl * sin(phase),
      'YXZ',
    );
    chest.position.copy(hip.position);
    chest.position.y += 0.021 + fall * 0.061 - (seated ? 0.038 : 0);
    const tilt = -0.135 - 0.3 * stalk - 0.113 * sprint + 0.43 * pitch - 0.192 * crouch - 0.9 * kick.body + 0.079 * ready - 0.24 * brace - 0.1 * sprint - 0.2 * thrust - 0.55 * max(0, squash) - 0.1 * hop + 0.014 * inhale;
    const pronePitch = max(-0.42, min(0.75, pitch));
    const effPitch = pitch * (1 - prone) + pronePitch * prone;
    chest.rotation.set(
      (tilt * (1 - prone) + (-1.2 + 0.22 * max(0, pronePitch)) * prone) * (1 - fall) + 1.56 * fall,
      -0.29 + (0.085 + 0.08 * sprint) * drift - 0.24 * crawl * cos(phase) - 0.25 * jolted.x,
      -0.029 - 0.052 * drift - 0.22 * fall - 0.16 * crawl * sin(phase) - 0.16 * lurch * (1 - prone) - 0.05 * sag + 0.13 * bank - 0.14 * thrustSide - 0.5 * jolted.x * (1 - fall),
      'YXZ',
    );
    chest.rotation.x += 0.75 * jolted.z * (1 - fall) * (1 - 0.6 * prone);
    if (mount) {
      // De frente al arma, apenas echado hacia adelante; el retroceso le sacude los hombros.
      chest.rotation.y = 0;
      chest.rotation.x = -0.1 + 0.16 * pitch + 0.6 * kick.body;
    }
    // Recarga amplia, para que se entienda de lejos y también de atrás: sube el caño a la derecha de la
    // cabeza, mira el arma, deja caer el cargador vacío y busca otro en el cinturón con el codo afuera.
    const rise = reload > 0 && slot !== 5 && slot !== 6 ? smoothStep(reload / 0.13) * (1 - smoothStep((reload - 0.86) / 0.14)) * (1 - 0.85 * prone) * (1 - fall) * (seated ? 0.35 : 1) : 0,
      dig = rise * smoothStep((reload - 0.3) / 0.1) * (1 - smoothStep((reload - 0.47) / 0.11));
    chest.rotation.x -= 0.09 * rise;
    chest.rotation.y += 0.1 * rise + 0.13 * dig;
    chest.rotation.z += 0.12 * dig;
    if (toss > 0) chest.rotation.y += 0.35 * sin(pi * toss) - 0.25 * sat((toss - 0.45) / 0.3);
    if (seated) chest.rotation.set(driver ? -0.15 : -0.185, driver ? 0 : -0.16, 0, 'YXZ');
    let sideAim = 0,
      crossed = 0;
    if (seated && !quad && !driver) {
      // Acompañante del 4×4: sentado para adelante, gira cintura y torso hacia donde apunta.
      // Hacia el lado del conductor no puede cruzarle el arma por la cara: la sube y espera.
      crossed = smoothStep((twist - 0.22) / 0.4) * (1 - smoothStep((twist - 2.1) / 0.35));
      twist += (0.12 - twist) * crossed;
      sideAim = twist;
      hip.rotation.set(-0.02, twist * 0.12, 0, 'YXZ');
      chest.rotation.set(-0.15, twist * 0.84 - 0.16 * Math.cos(twist), 0, 'YXZ');
    }
    if (seated && quad) {
      twist = max(-1.35, min(1.35, twist));
      // El acompañante no puede tirar a través del conductor: mirando adelante saca el fusil
      // por un costado (derecho salvo que mire a la izquierda) y lo sigue cuando gira.
      if (!driver) {
        if (twist > 0.45) aimSide = 1;
        else if (twist < -0.2) aimSide = -1;
        const want = aimSide > 0 ? max(twist, 0.65) : min(twist, -0.65);
        aimYaw += (want - aimYaw) * (1 - Math.exp(-dt * 7));
        sideAim = aimYaw;
      }
      hip.rotation.set(-0.02, sideAim * 0.15, 0, 'YXZ');
      // El conductor se inclina hacia el manubrio; el acompañante va más erguido y gira el torso.
      chest.rotation.set(driver ? -0.36 : -0.16, driver ? 0 : sideAim * 0.8 - 0.16, 0, 'YXZ');
    }
    if (haul > 0) chest.rotation.x -= 0.3 * haul;
    if (board) {
      const w = board.w;
      hip.position.lerp(target.set(0, 0.936, 0), w);
      hip.quaternion.slerp(flat.setFromEuler(turned.set(0.42 * board.lean, 0, 0.6 * board.bank, 'YXZ')), w);
      chest.position.lerp(target.set(0, 0.957, 0), w);
      chest.quaternion.slerp(flat.setFromEuler(turned.set(board.lean, 0.35 * board.look, board.bank, 'YXZ')), w);
    }
    if (ache) {
      hip.position.lerp(ache.hip, hurt);
      hip.quaternion.slerp(ache.hipQ, hurt);
      chest.position.lerp(ache.chest, hurt);
      chest.quaternion.slerp(ache.chestQ, hurt);
    }
    face.position
      .set(0.054 - 0.029 * ready - 0.03 * prone, 0.679 - 0.022 * crouch + 0.014 * ready + 0.035 * prone, -0.061 - 0.04 * prone)
      .applyQuaternion(chest.quaternion)
      .add(chest.position);
    face.rotation.set(
      (-0.066 + effPitch * 0.81 + 0.042 * sprint + 0.24 * prone + 0.42 * stalk) * (1 - fall) + 1.62 * fall,
      -0.046 + 0.1 * fall + 0.074 * ready + sideAim * 0.94,
      -0.178 - 0.041 * drift - 0.51 * fall + 0.151 * ready,
      'YXZ',
    );
    if (!seated && fall < 0.5 && !(hurt > 0.5)) {
      // La cabeza se mantiene pareja aunque el torso se mueva y, de patrulla, mira alrededor.
      const scan = sin(t * 0.53 + quirk) * sin(t * 0.21 + quirk * 1.7);
      face.rotation.y += 0.75 * scan * low * (1 - 0.65 * gait) * (1 - 0.5 * prone) - (0.04 + 0.05 * sprint) * drift;
      face.rotation.x += 0.05 * low * sin(t * 0.37 + quirk) + 0.9 * jolted.z + 0.03 * step * sprint;
      face.rotation.z += 0.03 * drift - 0.09 * bank - 0.7 * jolted.x;
    }
    face.rotation.x -= 0.2 * rise + 0.12 * dig;
    // Mira lo que venda; al rasgar el sobre, tira con la cabeza.
    if (dress > 0) (face.rotation.x -= dress * (0.34 - pitch * 0.5 - 0.42 * wrapYank(tied) - 0.1 * sat((0.17 - tied) * 12))), (face.rotation.y += dress * 0.16);
    face.rotation.z += 0.08 * rise;
    // Stock remains seated at the shoulder. In +X pitch, forward (-Z) turns upward.
    const exchange = slot === 6 ? 0 : pow(max(0, sin(reload * pi)), 0.69);
    // Arma baja (patrulla): la culata baja del hombro al pecho y el cañón apunta al suelo.
    const throwDip = toss > 0 ? pow(max(0, sin(pi * sat(toss))), 0.65) : 0;
    const rest = max(low, throwDip * 0.75) * (1 - sprint) * (1 - exchange) * (1 - 0.88 * prone);
    point
      .set(
        0.114 + 0.047 * ready - 0.035 * rest + 0.12 * prone,
        0.468 - 0.070 * ready - 0.105 * rest - 0.04 * prone + (0.006 + 0.016 * sprint) * step + 0.003 * inhale + 0.03 * hop - 0.12 * max(0, squash),
        -0.138 + 0.036 * ready - 0.07 * rest - 0.08 * prone - 0.085 * crawl * cos(phase),
      )
      .applyQuaternion(chest.quaternion)
      .add(chest.position);
    rifle.rotation.set(
      (effPitch * (1 - 0.6 * rest) + kick.rise - 0.435 * sprint + 0.182 * exchange - 0.368 * ready - 0.72 * rest - 0.16 * brace) *
        (1 - fall) -
        0.087 * fall +
        1.12 * crossed,
      0.054 + 0.6 * kick.side + 0.365 * sprint + 0.223 * exchange + 0.251 * fall + 0.814 * ready + 0.34 * rest + sideAim + 0.07 * sprint * drift - 0.2 * crawl * cos(phase) + 0.45 * crawl * low - 0.3 * jolted.x,
      -0.053 - 0.085 * drift - 0.668 * exchange - 0.195 * sprint + 1.51 * fall - 0.115 * ready - 1.0 * crawl * (1 - fall),
      'YXZ',
    );
    if (rise > 0) {
      const heavy = isShort(slot) ? 0.42 : slot === 7 ? 0.5 : 1;
      rifle.rotation.x += (0.6 * heavy - 0.182 * exchange) * rise + 0.05 * sin(sat((reload - 0.57) / 0.08) * pi) * rise;
      rifle.rotation.y -= (0.12 + 0.223 * exchange + 0.1 * heavy) * rise;
      rifle.rotation.z += 0.14 * exchange * rise;
      point.add(hint.set(0.03 * rise, -0.02 * rise, -0.05 * rise));
    }
    rifle.position
      .set(0, -0.084, 0.29 + kick.back)
      .applyQuaternion(rifle.quaternion)
      .negate()
      .add(point);
    // Cambio de arma: el fusil baja a la cadera izquierda, colgado de la correa; la pistola va a su funda,
    // en la cadera derecha; el cuchillo, al chaleco; el lanzacohetes, a la espalda.
    const stow = swap < 1 && !(fall > 0.2) && !mount ? smoothStep(swap < 0.5 ? swap / 0.46 : (1 - swap) / 0.46) : 0;
    if (stow > 0) {
      const at = STOW[slot === 6 ? 'tube' : slot === 5 ? 'knife' : isShort(slot) ? 'short' : 'long'];
      rifle.quaternion.slerp(inverse.copy(chest.quaternion).multiply(at.q), stow);
      rifle.position.lerp(point.copy(at.p).applyQuaternion(chest.quaternion).add(chest.position), stow);
    }
    // Lanzacohetes: baja el tubo, trae el cohete y lo mete por la boca, igual que en primera persona.
    tubeLoad = null;
    kits.tube(slot !== 6, seated ? 1 : grab?.k || 0);
    if (slot === 6 && reload > 0 && !(fall > 0.05) && !(down > 0) && !mount && stow < 0.5) {
      tubeEye.quaternion.copy(chest.quaternion);
      tubeEye.position.copy(face.position);
      tubeLoad = loadOutside(reload, rifle, tubeEye);
    } else if (rifle.userData.reloadRocket) rifle.userData.reloadRocket.visible = false;
    // Garantía matemática anti-penetración: la boca no entra al suelo y el eje del arma nunca invade la cabeza/casco.
    if (fall < 0.1 && !seated && !ache) {
      if (prone > 0.3) {
        const muzzleY = target.set(0, 0.02, -0.55).applyQuaternion(rifle.quaternion).add(rifle.position).y;
        const floorMin = 0.05;
        if (muzzleY < floorMin) rifle.position.y += (floorMin - muzzleY) * prone;
      }
      start.set(0, 0.02, 0.3).applyQuaternion(rifle.quaternion).add(rifle.position);
      target.set(0, 0.02, -0.55).applyQuaternion(rifle.quaternion).add(rifle.position);
      pole.subVectors(target, start);
      const len2 = pole.lengthSq() || 1;
      const u = max(0, min(1, hint.subVectors(face.position, start).dot(pole) / len2));
      hint.copy(start).addScaledVector(pole, u); // punto más cercano sobre el arma
      pole.subVectors(hint, face.position);
      const minClear = 0.175;
      const d = pole.length();
      if (d < minClear) {
        if (d < 1e-4) pole.set(1, 0, 0);
        else pole.divideScalar(d);
        rifle.position.addScaledVector(pole, minClear - d);
      }
    }
    rifle.position.lerp(point.set(0.474, 0.045, 0.34), fall);
    if (ache) {
      face.quaternion.slerp(ache.faceQ, hurt);
      // El arma se le cae de las manos y queda al lado.
      const loose = smoothStep(down * 1.6);
      rifle.position.lerp(ache.gun, loose);
      rifle.quaternion.slerp(ache.gunQ, loose);
    }
    if (seated && driver) face.rotation.set(0.015, -0.14 * steer, 0);
    if (mount) face.rotation.set(-0.05 + pitch * 0.8, 0, 0, 'YXZ');
    // Mira adónde va a pisar o a agarrarse; al final, al frente.
    if (board) face.quaternion.slerp(flat.setFromEuler(turned.set(-0.34 * sin(pi * sat(board.u * 1.15)), max(-0.9, min(0.9, 1.5 * board.look)), 0.4 * board.bank, 'YXZ')), board.w);
    if (grab && grab.k > 0 && !seated) {
      // Colgada de la correa: cruzada en el pecho con la boca para abajo, se mece con el paso.
      const short = isShort(slot) || slot === 5;
      point.set(short ? 0.2 : 0.07, short ? -0.03 : 0.27, short ? -0.02 : -0.25).applyQuaternion(chest.quaternion).add(chest.position);
      flat.setFromEuler(turned.set(-1.28, 0.62 + 0.05 * drift, 0.2, 'YXZ')).premultiply(chest.quaternion);
      rifle.position.lerp(point, grab.k);
      rifle.quaternion.slerp(flat, grab.k);
      root.updateMatrixWorld();
    }
    if (dress > 0 && !(seated && driver) && !(grab?.k > 0)) {
      // Para vendarse suelta el arma: cuelga de la correa al costado derecho, con la boca para abajo.
      const short = isShort(slot) || slot === 5;
      point.set(short ? 0.2 : 0.2, short ? -0.03 : 0.12, short ? -0.02 : -0.13).applyQuaternion(chest.quaternion).add(chest.position);
      flat.setFromEuler(turned.set(-1.36, 0.25 + 0.05 * sin(t * 1.7), 0.12, 'YXZ')).premultiply(chest.quaternion);
      rifle.position.lerp(point, dress);
      rifle.quaternion.slerp(flat, dress);
      root.updateMatrixWorld();
    }
    rifle.visible = !mount && (!seated || !driver);
    for (let i = 0; i <= 1; i++) {
      const s = i * 2 - 1,
        arm = bones[Lhand + i],
        toe = bones[Lboot + i];
      // Hacia dónde se camina, en coordenadas del soldado (+X derecha, -Z adelante).
      let tx = strafe,
        tz = back ?? -sqrt(max(0, 1 - strafe * strafe));
      const tl = Math.hypot(tx, tz);
      if (tl < 0.01) (tx = 0), (tz = -1);
      else (tx /= tl), (tz /= tl);
      const u = (cycle + 0.5 * i) % 1;
      let along, lift, roll;
      if (u < duty) {
        // Apoyo: el pie queda quieto en el suelo y la cadera avanza sobre él.
        const k = u / duty;
        along = roam * (0.5 - k);
        lift = 0;
        roll = 0.24 * sat(1 - k * 5) - 0.45 * sat((k - 0.7) / 0.3);
      } else {
        // Vuelo: el pie se despega con la punta, sube y se adelanta para apoyar el talón.
        const w = (u - duty) / (1 - duty),
          e = w * w * (3 - 2 * w);
        along = roam * (e - 0.5);
        // Corriendo, el talón sube rápido hacia la cola y la pierna vuelve plegada.
        lift = pow(sin(pi * pow(w, 1 - 0.3 * sprint)), 1.2);
        along -= 0.2 * sprint * sin(pi * w) * (1 - w);
        roll = -0.6 * sin(pi * min(1, w * 1.35)) + 0.3 * sat((w - 0.72) / 0.28);
      }
      along *= gait * (1 - 0.35 * prone);
      lift *= gait;
      const shift = s * (0.146 * (1 - gait) + 0.244 * crouch * (1 - gait));
      const rise = lift * (0.085 + 0.05 * min(1, speed / 4.4) + 0.2 * sprint) * (1 - 0.55 * prone);
      const feetFall = max(sat((dead - 0.35) / 0.65), sat((tumble - 0.1) / 0.5));
      toe.position.set(
        s * (0.184 - 0.06 * gait + 0.05 * crouch + 0.131 * fall) + along * tx,
        0.1 + rise + max(0, s) * 0.11 * crouch * (1 - gait),
        shift + along * tz + 1.32*prone,
      );
      toe.rotation.set(
        roll * gait - max(0, s) * 0.96 * crouch * (1 - gait) - 0.68 * fall,
        -s * (0.22 + 0.18 * crouch + 0.72 * fall),
        -0.2 * tx * lift,
        'YXZ',
      );
      if (!seated) {
        // Girar en el lugar: el pie queda plantado hasta que el cuerpo le gana, y ahí da el paso.
        lag[i] -= turn * h;
        const hold = (1 - gait) ** 2 * (1 - hop) * upright;
        if (hold < 0.4) (lag[i] *= Math.exp(-h * 14)), (swing[i] = 0);
        else if (swing[i] > 0) {
          swing[i] = max(0, swing[i] - h / 0.24);
          const w = 1 - swing[i];
          lag[i] = swung[i] * (1 - w * w * (3 - 2 * w));
        } else if (abs(lag[i]) > 0.34 && swing[1 - i] < 0.25 && abs(lag[i]) >= abs(lag[1 - i]) - 0.02) {
          swing[i] = 1;
          swung[i] = max(-1.1, min(1.1, lag[i]));
        }
        const a = lag[i] * hold,
          px = toe.position.x,
          pz = toe.position.z;
        toe.position.x = px * cos(a) + pz * sin(a);
        toe.position.z = pz * cos(a) - px * sin(a);
        toe.position.y += 0.075 * sin(pi * swing[i]) * hold;
        toe.rotation.y += a;
        toe.rotation.x -= 0.25 * sin(pi * swing[i]) * hold;
        // Arrastrarse: la rodilla se abre hacia afuera y empuja.
        toe.position.x += s * 0.15 * lift * prone;
        toe.rotation.y -= s * 0.45 * lift * prone;
        if (hop > 0.01) {
          // Subiendo, rodillas arriba (una más que la otra); bajando, piernas listas para el piso.
          const land = sat((-vy - 0.5) / 3);
          point.set(s * 0.145, (i ? 0.3 : 0.4) * (1 - 0.68 * land), (i ? 0.2 : -0.24) * (1 - 0.4 * land));
          toe.position.lerp(point, hop * (1 - prone));
          toe.rotation.x += (-0.55 + 0.45 * land) * hop * (1 - prone);
        }
      }
      if (prone > 0.01) {
        // Cuerpo a tierra: piernas apoyadas y abiertas, con la punta de la bota hacia afuera. Al
        // avanzar, una rodilla sube por el costado y empuja mientras la otra pierna queda estirada.
        const pull = crawl * (0.5 - 0.5 * cos(tau * u)),
          idleBend = 0.24 * (i ? 0 : 1) * (1 - crawl);
        point.set(s * (0.2 + 0.16 * pull + 0.1 * idleBend), 0.098 + 0.03 * pull, 1.375 - 0.4 * pull - 0.3 * idleBend);
        toe.position.lerp(point, prone);
        axisY.set(s * 0.16 * pull, 0.06, -1).normalize();
        axisZ.set(-s * 0.84, 0.54, 0);
        axisZ.addScaledVector(axisY, -axisZ.dot(axisY)).normalize();
        axisX.crossVectors(axisY, axisZ);
        flat.setFromRotationMatrix(m.makeBasis(axisX, axisY, axisZ));
        toe.quaternion.slerp(flat, prone);
      }
      if (seated) {
        toe.position.set(0.159 * s, 0.864, -0.481);
        toe.rotation.set(0.35, -s * 0.107, 0, 'YXZ');
      }
      if (seated && quad) {
        // Botas apoyadas en los apoyapiés (arriba en y 0.42), a los costados del motor.
        toe.position.set(s * 0.33, 0.52, driver ? -0.11 : -0.24);
        toe.rotation.set(0.04, -s * 0.22, 0, 'YXZ');
      }
      toe.position.lerp(point.set(s * 0.301, 0.132, -0.631 + 0.036 * s), feetFall * feetFall);
      // Cada cuerpo queda distinto: una pierna doblada.
      if (fall > 0 && i === +(quirk % 1 < 0.5)) toe.position.add(point.set(s * 0.1, 0, 0.1 + 0.2 * ((quirk * 7) % 1)).multiplyScalar(fall));
      toe.rotation.x += 2.04 * fall;
      if (ache) {
        toe.position.lerp(ache.feet[i].pos, hurt);
        toe.quaternion.slerp(ache.feet[i].q, hurt);
      }
      if (board) {
        const f = board.feet[i];
        toe.position.lerp(point.set(f.x, f.y, f.z), board.w);
        toe.quaternion.slerp(flat.setFromEuler(turned.set(-0.5 * f.air, f.yaw - s * 0.12, 0, 'YXZ')), board.w);
      }
      start
        .set(s * 0.091, 0, 0)
        .applyQuaternion(hip.quaternion)
        .add(hip.position);
      pole.set(s * (0.161 + 0.389 * crouch + 0.38 * fall) + 0.25 * tx * gait, -0.211, -1 + 1.18 * fall);
      // Agachado al caminar, rodillas apenas abiertas; en el piso, hacia el costado y nunca hacia abajo.
      pole.x -= s * 0.22 * stalk;
      pole.lerp(hint.set(s, 0.03, -0.35), prone);
      pole.lerp(hint.set(s * 0.21, 1, -0.12), fall);
      if (seated) pole.set(s * 0.155, 1, -1);
      if (seated && quad) pole.set(s * 0.62, 1, -1);
      if (ache) pole.lerp(ache.feet[i].pole, hurt);
      if (board) {
        // La rodilla apunta para donde va el pie y sube cuando el pie queda alto.
        const high = smoothStep((toe.position.y - start.y + 0.78) / 0.5),
          a = board.feet[i].yaw * 0.6;
        pole.lerp(hint.set(-sin(a) + s * (0.16 + 0.12 * high), -0.21 + 1.15 * high, -cos(a)), board.w);
        // La pierna no se estira: si no llega, se levanta el talón.
        const far = hint.subVectors(toe.position, start).length() - 0.838;
        root.userData.reach = max(root.userData.reach || 0, far);
        if (far > 0) toe.position.addScaledVector(hint.normalize(), -far);
      }
      solve(Lthigh + i, Lshin + i, start, toe.position, pole, 0.437, 0.414);
      start
        .set(0.203 * s, 0.499, -0.012)
        .applyQuaternion(chest.quaternion)
        .add(chest.position);
      // La izquierda va al mismo lugar del arma que en primera persona.
      if (i) arm.position.set(0, 0, 0);
      else {
        arm.position.copy(REST.pos);
        // Un poco más atrás que en primera persona: el codo queda doblado y no con el brazo estirado.
        if (open && !isShort(slot)) arm.position.z += 0.05;
      }
      arm.position
        .applyQuaternion(rifle.quaternion)
        .add(rifle.position);
      if (i === 0 && slot !== 5) {
        const load = loadPiece(slot);
        if (carrying && (carrying !== load || !(reload > 0))) {
          // Terminó o cambió de arma: el cargador vuelve a su lugar.
          carrying.position.copy(carrying.userData.home);
          carrying.visible = carrying.name !== 'mag' + REVOLVER;
          carrying = null;
        }
        if (reload > 0 && slot !== 6) {
          // Mismos momentos que en primera persona (gunplay.js): toma el cargador, lo saca, va al
          // chaleco, trae otro, lo traba y cierra el arma. El cargador viaja en la mano.
          const pouch = smoothStep((reload - 0.3) / 0.1) * (1 - smoothStep((reload - 0.47) / 0.11)),
            top = smoothStep((reload - 0.7) / 0.1) * (1 - smoothStep((reload - 0.92) / 0.07));
          target.set(-0.097, 0.296, -0.242).lerp(hint.set(-0.29, 0.015, -0.1), sat(rise * 1.4)).applyQuaternion(chest.quaternion).add(chest.position);
          hint.set(-0.053, -0.103, -0.138).applyQuaternion(rifle.quaternion).add(rifle.position);
          arm.position.lerp(hint, smoothStep(reload / 0.2) * (1 - smoothStep((reload - 0.66) / 0.1))).lerp(target, pouch);
          hint.set(-0.07, 0.1, isShort(slot) ? 0 : -0.12 + 0.07 * smoothStep((reload - 0.82) / 0.08)).applyQuaternion(rifle.quaternion).add(rifle.position);
          arm.position.lerp(hint, top);
          if (load) {
            const away = reload > (rise > 0.3 && slot !== REVOLVER ? 0.44 : 0.33) && reload < 0.585;
            load.visible = slot === REVOLVER ? reload > 0.45 && reload < 0.72 : !(reload > (rise > 0.3 ? 0.31 : 0.42) && reload < 0.45);
            if (rise > 0.3 && !seated && slot !== REVOLVER && reload > 0.31 && reload < 0.45 && !shed) letGo(load);
            load.position.copy(load.userData.home);
            if (away) {
              inverse.copy(rifle.quaternion).invert();
              point.copy(arm.position).sub(rifle.position).applyQuaternion(inverse);
              load.position.add(point.sub(hint.set(-0.053, -0.103, -0.138)));
            }
            carrying = load;
            if (reload > 0.6) shed = false;
          }
        } else if (tubeLoad) arm.position.copy(tubeLoad.hp).applyQuaternion(rifle.quaternion).add(rifle.position);
      }
      if (i === 0 && stow > 0) {
        // La de apoyo suelta el arma y acompaña la correa; vuelve a tomarla cuando la nueva sube.
        target.set(-0.17, 0.2, -0.24).applyQuaternion(chest.quaternion).add(chest.position);
        arm.position.lerp(target, smoothStep(stow * 1.5));
      }
      if (i === 0 && toss > 0) {
        // Lanzamiento realista: la mano lleva la granada atrás y arriba del hombro y luego se extiende hacia adelante.
        const k = sat((toss - 0.32) / 0.42),
          swing = k * k * (3 - 2 * k);
        target.set(-0.38, 0.8, 0.34).lerp(hint.set(-0.08, 0.72, -0.7), swing);
        target.applyQuaternion(chest.quaternion).add(chest.position);
        arm.position.lerp(target, pow(sin(pi * sat(toss)), 0.52));
      }
      if (i === 0) {
        let hg = arm.getObjectByName('heldGrenade');
        if (!hg) {
          hg = new T.Group();
          hg.name = 'heldGrenade';
          const gb = new T.Mesh(new T.SphereGeometry(0.048, 10, 8), new T.MeshStandardMaterial({ color: 0x3b4832, roughness: 0.72, metalness: 0.2 }));
          gb.scale.set(0.88, 1.18, 0.88);
          const cap = new T.Mesh(new T.CylinderGeometry(0.02, 0.022, 0.032, 8), new T.MeshStandardMaterial({ color: 0x8e9596, roughness: 0.35, metalness: 0.8 }));
          cap.position.y = 0.06;
          hg.add(gb, cap);
          hg.position.set(0.0, 0.03, -0.05);
          arm.add(hg);
        }
        hg.visible = toss > 0.02 && toss < 0.72 && !seated && fall < 0.1;
      }
      if (i === 0 && slot === 5) {
        // Cuchillo: la izquierda queda libre, en guardia delante del pecho.
        target.set(-0.17, 0.3 - 0.12 * low, -0.27).applyQuaternion(chest.quaternion).add(chest.position);
        arm.position.copy(target);
      }
      if (i === 0 && haul > 0) {
        // La mano izquierda va abajo y adelante, agarrada de la correa del chaleco del herido.
        target.set(-0.13, 0.52 + 0.02 * sin(phase * 2) * gait, -0.52);
        arm.position.lerp(target, smoothStep(haul));
      }
      if (dress > 0 && !(seated && driver)) {
        // El antebrazo izquierdo cruzado delante del pecho: tiembla de dolor, cede cuando le aprietan la herida
        // y acusa cada tirón. A un compañero, las dos manos adelante. La derecha se resuelve más abajo.
        if (i === 0) {
          const hurt = 0.004 * sin(t * 31) * sat(1 - tied * 2),
            push = wrapPress(tied),
            tug = wrapTug(tied);
          if (wrapMate) target.set(-0.1, 0.2 - 0.02 * push, -0.5);
          else target.set(0.13 + 0.012 * tug, 0.31 + hurt - 0.03 * push - 0.015 * tug, -0.35 + 0.02 * tug - 0.012 * push);
          target.applyQuaternion(chest.quaternion).add(chest.position);
          arm.position.lerp(target, dress);
        }
      }
      if (i === 0) arm.position.lerp(hint.set(-0.523, 0.101, 0.302), fall);
      arm.quaternion.copy(rifle.quaternion);
      if (i === 0 && prop > 0 && !seated) {
        // Palma abierta contra el suelo, adelante y al costado del hombro.
        target.set(-0.27, 0.06, start.z - 0.3);
        arm.position.lerp(target, smoothStep(prop));
        arm.quaternion.slerp(flat.setFromEuler(turned.set(0, 0.18, 0, 'YXZ')).multiply(FLAT_PALM), smoothStep(prop));
      }
      if (i === 0 && tubeLoad) arm.quaternion.multiply(tubeLoad.hq);
      if (ache) {
        // Las manos sueltan el arma antes de que el cuerpo llegue al piso.
        const k = smoothStep(down * 1.8);
        arm.position.lerp(ache.hands[i].pos, k);
        arm.quaternion.slerp(ache.hands[i].q, k);
      }
      if (seated && driver && !quad) {
        const a = -steer * 0.82;
        arm.position.set(s * 0.169 * cos(a), 1.288 + s * 0.169 * sin(a), -0.388 - s * 0.073 * sin(a));
        arm.rotation.set(-0.17, s * 0.59, 0);
      }
      if (seated && driver && quad) {
        // Puños del manubrio: el manubrio pivota en (0, 0.93, -0.44) respecto del soldado y gira
        // -0.3825 · steer (igual que en quad.js), así las manos lo acompañan al doblar.
        const a = -steer * 0.3825,
          gx = s * 0.37,
          gz = 0.075;
        arm.position.set(gx * cos(a) + gz * sin(a), 1.09, -0.42 - gx * sin(a) + gz * cos(a));
        arm.rotation.set(-0.55, -s * 0.55 + a, s * 0.1, 'YXZ');
      }
      if (dress > 0 && i) {
        // La derecha: al bolsillo, a la boca a rasgar el sobre, aprieta el apósito y da las vueltas alrededor del
        // antebrazo izquierdo, que ya está resuelto (codo en Lsleeve, mano en Lhand); al final alisa la punta.
        const elbow = bones[Lsleeve].position,
          mate = bones[Lhand].position,
          n = sat((tied - BEAT.wrap) / (BEAT.seal - BEAT.wrap)) * WRAPS,
          seal = smoothStep(sat((tied - BEAT.seal) / 0.085)),
          a = -0.25 + (n + 0.085 * sin(pi * 2 * n)) * pi * 2 + seal * 1.5 + 0.7 * (1 - seal);
        hint.subVectors(elbow, mate).normalize();
        if (wrapMate) hint.set(0.22, 0.2, 0.95).normalize();
        side3.crossVectors(UP3, hint).normalize();
        flat3.crossVectors(hint, side3);
        const reach = wrapMate ? 0.075 : 0.125 - 0.035 * seal - 0.03 * wrapPress(tied);
        goal3.copy(wrapMate ? target.set(0.05, 0.2, -0.52).applyQuaternion(chest.quaternion).add(chest.position) : target.lerpVectors(mate, elbow, 0.42 + 0.07 * n));
        goal3.addScaledVector(side3, cos(a) * reach).addScaledVector(flat3, sin(a) * reach);
        const pouch = target.set(0.21, -0.02, -0.12).applyQuaternion(chest.quaternion).add(chest.position),
          mouth = hint.set(0.05 + 0.1 * wrapYank(tied), 0.49 - 0.07 * wrapYank(tied), -0.24).applyQuaternion(chest.quaternion).add(chest.position);
        pouch.lerp(mouth, smoothStep(sat((tied - 0.03) / (BEAT.grab - 0.03)))).lerp(goal3, smoothStep(sat((tied - BEAT.rip - 0.012) / 0.06)));
        arm.position.lerp(pouch, dress * (1 - smoothStep(sat((tied - 0.93) / 0.07))));
      }
      if (mount && !(wrap > 0)) {
        // Las empuñaduras quedan 0,33 m adelante y 0,19 m debajo del ojo, y suben y bajan con el arma.
        const c = cos(pitch),
          n = sin(pitch);
        arm.position.set(s * 0.1, 1.63 + 0.33 * n - 0.19 * c, -0.33 * c - 0.19 * n + 0.5 * kick.back);
        arm.rotation.set(-0.1 + pitch, s * 0.3, s * 0.12, 'YXZ');
      }
      if (grab) {
        const g = i ? grab.R : grab.L;
        if (!seated) {
          // Lo que no está agarrado cae al costado y acompaña el paso.
          const beat = sin(phase + (i ? 0 : pi)) * gait;
          hint.set(s * 0.29, 0.04 + 0.05 * abs(beat), -0.13 - 0.16 * beat).applyQuaternion(chest.quaternion).add(chest.position);
          arm.position.lerp(hint, grab.k);
        }
        if (g.w > 0) arm.position.lerp(root.worldToLocal(target.set(g.x, g.y, g.z)), g.w);
        // El puño sigue la línea del antebrazo.
        hint.subVectors(start, arm.position).normalize();
        hint.y -= 0.35;
        flat.setFromUnitVectors(i ? CUFF_R_OUT : CUFF_L_OUT, hint.normalize());
        arm.quaternion.slerp(flat, seated ? g.w : max(grab.k, g.w));
      }
      if (dress > 0 && !(seated && driver && !i)) {
        // La muñeca sigue al antebrazo: la izquierda sale del codo cruzada; la derecha viene de abajo y afuera.
        if (i) hint.set(0.62, -0.62, 0.42);
        else hint.set(-0.9, -0.22, 0.36);
        flat.setFromUnitVectors(i ? CUFF_R_OUT : CUFF_L_OUT, hint.normalize().applyQuaternion(chest.quaternion));
        arm.quaternion.slerp(flat, dress);
      }
      const wide = i ? 0 : dig;
      pole.set(s * (i && !mount ? 0.65 : mount ? 0.8 : 0.289), -0.98, 0.54).lerp(hint.set(s * 0.836, -0.44, -0.12), fall);
      if (wide > 0) pole.lerp(hint.set(-1, -0.15, 0.75), wide);
      // En el piso los codos se abren y se apoyan.
      if (prone > 0) pole.lerp(hint.set(s, -0.42, 0.25), prone);
      if (ache) pole.lerp(ache.hands[i].pole, hurt);
      // Vendándose los codos se abren: el izquierdo a la altura del pecho y el derecho levantado.
      if (dress > 0 && !(seated && driver && !i)) pole.lerp(hint.set(i ? 0.95 : -0.9, i ? -0.35 : -0.55, i ? -0.1 : 0.1), dress);
      // A small wrist overlap ensures the gloves meet both sleeves.
      point
        .copy(cuffs[i ? 2 : open ? 0 : 1])
        .applyQuaternion(arm.quaternion)
        .add(arm.position);
      // El brazo no se estira: si no llega, la mano se corre hacia atrás por el guardamanos (o se
      // queda más cerca del cuerpo, si no está en el arma).
      const far = target.subVectors(point, start).length() - 0.606;
      if (far > 0 && (grab || !(post && i === 0 && !(haul > 0) && !ache))) {
        if (i === 0 && open && !isShort(slot) && !(haul > 0) && !(wrap > 0)) {
          hint.set(0, 0, 1).applyQuaternion(rifle.quaternion);
          hint.multiplyScalar(min(0.13, far / max(0.35, -hint.dot(target) / (far + 0.606))));
        } else hint.copy(target).setLength(-far);
        arm.position.add(hint);
        point.add(hint);
      }
      solve(Larm + i, Lsleeve + i, start, point, pole, 0.311, 0.297);
    }
    if (dress > 0 || bound) {
      const n = wrapMate || !(dress > 0) ? (bound ? 1 : 0) : max(bound ? 1 : 0, sat((tied - BEAT.press) / (BEAT.seal - BEAT.press)));
      if (n > 0.9 && !wrapMate && dress > 0) bound = true;
      swathe ??= bandageFor(bones[Lsleeve], bones[Rhand]);
      swathe.show(n, dress > 0.3 && tied > 0.05 && tied < BEAT.seal + 0.03 ? (tied < BEAT.rip ? 1 : 2) : 0, sat((tied - BEAT.wrap) / (BEAT.seal - BEAT.wrap)));
    }
    if (melt > 0) {
      melt = max(0, melt - dt / 0.3);
      const w = melt * melt * (3 - 2 * melt);
      for (const [b, at, turnTo] of ghost) b.position.lerp(at, w), b.quaternion.slerp(turnTo, w);
      if (!melt) ghost = null;
    }
    // El arma nunca se despega de la mano que la empuña: al pasar de una postura a otra (bajar de un vehículo, soltar la
    // ametralladora) venía desde donde estaba guardada y se la veía sola en el aire. Colgada, guardándose o caída, no.
    if (rifle.visible && !ache && !(fall > 0.05) && !(stow > 0) && !(dress > 0) && !(grab?.k > 0) && slot !== 5) {
      const hand = bones[Rhand];
      if (rifle.position.distanceToSquared(hand.position) > 0.0225) rifle.position.copy(hand.position), rifle.quaternion.copy(hand.quaternion);
    }
    root.updateMatrix();
    lastRoot.copy(root.matrix);
  };
  root.animate({});
  return root;
}
