// Matorrales de cerca, en tres dimensiones: tallos que salen del pie, ramas y ramitas con hojas por todos lados.
// De lejos se ven los planos de siempre (trees.js, thicket) y entre unos y otros hay un cambio gradual.
// Se quedan quietos con el viento suave; se sacuden cuando alguien se mueve adentro, cuando los cruza una bala o
// cuando algo explota cerca. El que se queda quieto no los mueve: sirve para emboscar, y moverse delata.
import * as T from 'three';
import { feet, FEET } from './pasto.js';
import { foliage, leafPhoto } from './trees.js';
import { bushes, bushesNear, bushAt } from './matorrales.js';
import { seeded, desert } from './map.js';
const { sin, cos, sqrt, min, max, PI, hypot, abs } = Math;
const tau = PI * 2;

// ---------- Quién los mueve ----------
const MOST = 8;
export const rustle = { value: Array.from({ length: MOST }, () => new T.Vector4(0, 0, 0, 1)) };
const movers = new Map(), // energía de cada uno que anda entre las matas
  knocks = []; // sacudones sueltos: balas, disparos, explosiones
export const stir = (x, z, amp, reach = 1.7, fade = 3.2) => {
  if (knocks.length > 24) knocks.shift();
  knocks.push({ x, z, a: amp, r: reach, fade });
};
// list: { id, x, z, moving, sprint, crouch, prone } de los que están a pie.
export function rustleUpdate(dt, cam, list) {
  const all = [];
  for (const m of movers.values()) m.seen = false;
  for (const p of list) {
    const b = bushAt(p.x, p.z, 0.2);
    let m = movers.get(p.id);
    if (!b && !m) continue;
    if (!m) movers.set(p.id, (m = { a: 0 }));
    m.seen = true;
    const want = b && p.moving ? (p.prone ? 0.3 : p.crouch ? 0.5 : p.sprint ? 1.25 : 0.85) : 0;
    m.a += (want - m.a) * (1 - Math.exp(-dt * (want > m.a ? 11 : 3.4)));
    if (b) (m.x = b.x), (m.z = b.z), (m.r = b.r + 0.35);
    if (m.a < 0.01 && !b) movers.delete(p.id);
    else if (m.a > 0.01) all.push(m);
  }
  for (const [id, m] of movers) if (!m.seen) movers.delete(id);
  for (let i = knocks.length - 1; i >= 0; i--) {
    const k = knocks[i];
    k.a *= Math.exp(-dt * k.fade);
    k.a < 0.02 ? knocks.splice(i, 1) : all.push(k);
  }
  for (const m of all) m.d = (m.x - cam.x) ** 2 + (m.z - cam.z) ** 2;
  all.sort((a, b) => a.d - b.d);
  for (let i = 0; i < MOST; i++) {
    const m = all[i];
    m ? rustle.value[i].set(m.x, m.z, m.a, m.r) : rustle.value[i].set(0, 0, 0, 1);
  }
}

// ---------- Material ----------
// Le agrega a un material instanciado el sacudón, que se abra al paso de la gente y que cambie de cerca a lejos.
const edge = { value: 0 },
  within = { value: 0 }; // 1 cuando la cámara está adentro de una mata
export function rustling(mat, time, near) {
  const was = mat.onBeforeCompile,
    key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    was?.call(mat, s, r);
    Object.assign(s.uniforms, { rustle, feet, bushEdge: edge, shakeTime: time, bushIn: within });
    s.vertexShader =
      `uniform vec4 rustle[${MOST}];uniform vec4 feet[${FEET}];uniform float shakeTime;varying float vBushFar;\n${near === 'hojas' ? 'attribute vec3 core;uniform float bushIn;' : ''}\n` +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `${
          near === 'hojas'
            ? // Las ramitas pegadas a los ojos se achican enteras, sin cortes; adentro de la mata, las del medio de la vista
              // hacen lugar hasta más lejos, para poder mirar y apuntar para afuera.
              `{vec3 c=(viewMatrix*modelMatrix*instanceMatrix*vec4(core,1.)).xyz;float far=length(c),mid=c.z<0.?length(c.xy)/max(.05,-c.z):9.;
              float open=smoothstep(.22,.62,far)*mix(1.,mix(smoothstep(1.,2.1,far),1.,smoothstep(.32,.95,mid)),bushIn);
              transformed=mix(core,transformed,smoothstep(.3,.8,open));}`
            : ''
        }
        vec4 bushAt=modelMatrix*instanceMatrix*vec4(transformed,1.);
        vec3 root=instanceMatrix[3].xyz;
        float tall=clamp(bushAt.y-root.y,0.,2.2),stirred=0.;
        for(int i=0;i<${MOST};i++){vec4 q=rustle[i];if(q.z<=0.)continue;stirred=max(stirred,q.z*(1.-smoothstep(q.w*.7,q.w+.6,distance(root.xz,q.xy))));}
        if(stirred>.004){
          // Toda la mata se hamaca y cada ramita tiembla por su cuenta.
          float a=dot(root.xz,vec2(.7,1.3)),b=dot(floor(position*6.),vec3(3.1,5.7,2.3));
          bushAt.xyz+=stirred*tall*(vec3(sin(shakeTime*13.+a),0.,cos(shakeTime*10.7+a*1.7))*.08+vec3(sin(shakeTime*29.+b),cos(shakeTime*34.+b*1.3)*.6,sin(shakeTime*25.+b*1.9))*.042);
        }
        for(int i=0;i<${FEET};i++){
          vec4 f=feet[i];if(f.w<=0.)continue;
          vec2 d=bushAt.xz-f.xy;float l=length(d),k=f.w*(1.-smoothstep(f.z*.3,f.z,l));
          if(f.z>2.)bushAt.y-=k*.62*tall; // un vehículo la aplasta
          else bushAt.xz+=d/max(l,.08)*k*.34*min(1.,tall*1.6);
        }
        vBushFar=distance(root.xz,cameraPosition.xz);
        vec4 mvPosition=viewMatrix*bushAt;
        gl_Position=projectionMatrix*mvPosition;`,
      );
    s.fragmentShader =
      'uniform float bushEdge;varying float vBushFar;\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {float t=smoothstep(bushEdge*.4,bushEdge,vBushFar),n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        ${near ? 'if(t>n)discard;' : ''}${near === 'tallos' ? 'if(smoothstep(.2,.75,length(vViewPosition))<n)discard;' : ''}}`,
      );
    if (near === 'hojas') s.fragmentShader = s.fragmentShader.replace('diffuseColor.a*=smoothstep(.3,1.45,length(vViewPosition));', '');
  };
  mat.customProgramCacheKey = () => (key?.() || '') + ' mata ' + near;
  return mat;
}

// ---------- Forma ----------
// Alto 1 y ancho 1 (se estira a lo que mide cada mata). Devuelve hojas y madera.
const WIDE = 1.3; // ancho sobre alto, para que las hojas no salgan estiradas
export function bushShape(seed, cards) {
  const r = seeded(seed),
    p = [],
    n = [],
    uv = [],
    col = [],
    quads = [],
    core = [],
    wood = { p: [], n: [], c: [], i: [] },
    V = (x, y, z) => new T.Vector3(x, y, z),
    mid = V(0, 0.42, 0),
    out = V(0, 0, 0);
  const card = (at, up, side, s, normal, light, bend) => {
    const b = p.length / 3,
      q = (r() * 4) | 0,
      flip = r() < 0.5,
      heart = at.clone().addScaledVector(up, s * 0.45);
    out.crossVectors(side, up).normalize();
    // Tres franjas a lo largo y plegada en el medio: una ramita, no un cartón.
    for (let j = 0; j < 3; j++)
      for (let i = -1; i <= 1; i++) {
        const t = j / 2,
          fold = (1 - abs(i)) * 0.09 * s * sin(PI * min(1, t + 0.15));
        const c = at.clone().addScaledVector(up, s * t).addScaledVector(side, (i * s) / 2).addScaledVector(out, bend * s * t * t + fold);
        p.push(c.x / WIDE, c.y, c.z / WIDE);
        const m = normal.clone().addScaledVector(side, i * 0.28).normalize();
        n.push(m.x, m.y, m.z);
        // Cada plano lleva las cuatro ramitas del dibujo (dos y dos, una a continuación de la otra), corridas al azar.
        uv.push((q & 1) / 2 + 0.5 + (flip ? -i : i) * 0.496, (q >> 1) / 2 + 0.004 + 0.992 * t);
        core.push(heart.x / WIDE, heart.y, heart.z / WIDE);
        const l = light * (0.72 + 0.36 * t);
        col.push(l, l, l * 0.96);
      }
    const f = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = b + j * 3 + i; f.push(a, a + 1, a + 4, a, a + 4, a + 3); }
    quads.push(f);
  };
  // En el celular, tallos de tres caras y la mitad de las ramas finas.
  const few = cards < 150;
  const limb = (pts, r0, r1, sides = few ? 3 : 5) => {
    const b = wood.p.length / 3,
      d = V(0, 0, 0),
      a = V(0, 0, 0),
      c = V(0, 0, 0);
    pts.forEach((q, j) => {
      d.subVectors(pts[min(j + 1, pts.length - 1)], pts[max(0, j - 1)]).normalize();
      a.crossVectors(d, abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
      c.crossVectors(d, a);
      const w = r0 + ((r1 - r0) * j) / (pts.length - 1);
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * tau,
          nx = a.x * cos(t) + c.x * sin(t),
          ny = a.y * cos(t) + c.y * sin(t),
          nz = a.z * cos(t) + c.z * sin(t);
        wood.p.push((q.x + nx * w) / WIDE, q.y + ny * w, (q.z + nz * w) / WIDE);
        wood.n.push(nx, ny, nz);
        const l = 0.45 + 0.6 * min(1, max(0, q.y));
        wood.c.push(l, l, l);
        if (j && k) {
          const i = b + j * (sides + 1) + k,
            o = i - sides - 1;
          wood.i.push(o - 1, o, i - 1, o, i, i - 1);
        }
      }
    });
  };
  // Masas de follaje: una corona desplomada hacia afuera y otra más alta. La copa queda despareja, no una bola.
  const lobes = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau + (r() - 0.5) * 0.5,
      R = 0.35 + r() * 0.1;
    lobes.push([V(cos(a) * R, 0.3 + r() * 0.13, sin(a) * R), 0.27 + r() * 0.05]);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * tau + 0.6 + (r() - 0.5) * 0.6,
      R = 0.2 + r() * 0.09;
    lobes.push([V(cos(a) * R, 0.6 + r() * 0.12, sin(a) * R), 0.23 + r() * 0.06]);
  }
  lobes.push([V((r() - 0.5) * 0.1, 0.76, (r() - 0.5) * 0.1), 0.22]);
  for (const [c, s] of lobes) {
    const foot = V((r() - 0.5) * 0.12, -0.07, (r() - 0.5) * 0.12),
      bow = V(c.x * 0.35 + foot.x, c.y * 0.48, c.z * 0.35 + foot.z),
      tip = V(c.x * 1.12, c.y + s * 0.35, c.z * 1.12);
    limb([foot, bow, V(c.x * 0.85, c.y * 0.9, c.z * 0.85), tip], 0.013 + r() * 0.005, 0.0035);
    for (let k = 0; k < (few ? 1 : 2); k++) {
      const a = r() * tau;
      limb([bow.clone().lerp(c, 0.25 + 0.4 * k), c.clone().add(V(cos(a) * s * 0.35, s * 0.1, sin(a) * s * 0.35)), c.clone().add(V(cos(a) * s * 0.8, s * (0.2 + r() * 0.4), sin(a) * s * 0.8))], 0.0065, 0.002, few ? 3 : 4);
    }
  }
  const total = lobes.reduce((k, [, s]) => k + s * s, 0);
  for (const [c, s] of lobes) {
    const m = max(3, Math.round((cards * s * s) / total));
    for (let i = 0; i < m; i++) {
      const y = 1 - (1.72 * (i + 0.5)) / m,
        q = sqrt(max(0, 1 - y * y)),
        a = i * 2.39996 + r() * 0.7,
        d = V(cos(a) * q, y, sin(a) * q),
        at = c.clone().addScaledVector(d, s * (0.12 + r() * 0.42)),
        up = d.clone().multiplyScalar(0.9).add(V((r() - 0.5) * 0.7, 0.42 + r() * 0.35, (r() - 0.5) * 0.7)).normalize(),
        side = V(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).cross(up).normalize(),
        size = (0.33 + r() * 0.12) * (few ? 1.22 : 1),
        end = at.clone().addScaledVector(up, size * 0.6),
        far = min(1, hypot(end.x, (end.y - 0.4) * 1.05, end.z) / 0.6),
        normal = end.clone().sub(mid).normalize().multiplyScalar(0.7).addScaledVector(d, 0.4).add(V(0, 0.3, 0)).normalize(),
        // Adentro y abajo no llega la luz.
        light = (0.34 + 0.78 * far ** 1.8) * (0.66 + 0.46 * min(1, max(0, end.y)));
      card(at, up, side, size, normal, light, (r() - 0.35) * 0.5);
    }
  }
  for (let i = quads.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [quads[i], quads[j]] = [quads[j], quads[i]];
  }
  const geo = (o) => {
    const g = new T.BufferGeometry();
    for (const [k, a, s] of [['position', o.p, 3], ['normal', o.n, 3], ['color', o.c, 3], ['uv', o.uv, 2], ['core', o.core, 3]]) if (a) g.setAttribute(k, new T.Float32BufferAttribute(a, s));
    g.setIndex(o.i);
    return g;
  };
  return { leaves: geo({ p, n, uv, core, c: col, i: quads.flat() }), wood: geo(wood) };
}

// La mata de planos se ve siempre: es la que da la forma, igual de lejos que de cerca. Las ramitas en tres dimensiones le
// aparecen adentro de a poco al acercarse, sin pasarse del contorno, así la mata no cambia de forma ni de alto. [ancho, alto]
const TRIM = [0.76, 0.8];
export const FLAT_TRIM = [1.17, 1.17];
// ---------- Las de alrededor ----------
export function closeBushes(scene, { time, mobile, skin, color = 0xffffff }) {
  const CAP = mobile ? 14 : 34,
    SPARE = 8, // de más, para que el borde se achique de a poco cuando hay muchas juntas
    REACH = mobile ? 10 : 18,
    kinds = mobile ? 2 : 3,
    tex = leafPhoto(desert ? 'ramitas_secas' : 'ramitas', null, mobile ? 512 : 1024),
    mat = rustling(skin(foliage(tex, time, 0.012, color), 'copa'), time, 'hojas'),
    bark = rustling(new T.MeshLambertMaterial({ color: desert ? 0x8d7c68 : 0x5d4b38, vertexColors: true }), time, 'tallos'),
    sets = [];
  // El dibujo se repite: los planos arrancan en cualquiera de las cuatro ramitas.
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  for (let k = 0; k < kinds; k++) {
    const { leaves, wood } = bushShape(411 + k * 37, mobile ? 112 : 230);
    const m = new T.InstancedMesh(leaves, mat, CAP + SPARE),
      w = new T.InstancedMesh(wood, bark, CAP + SPARE);
    for (const q of [m, w]) {
      q.instanceMatrix.setUsage(T.DynamicDrawUsage);
      q.frustumCulled = false;
      q.receiveShadow = true;
      q.count = 0;
      scene.add(q);
    }
    m.name = 'matas';
    w.instanceMatrix = m.instanceMatrix;
    m.setColorAt(0, new T.Color(1, 1, 1));
    m.instanceColor.setUsage(T.DynamicDrawUsage);
    sets.push({ m, w, full: leaves.index.count });
  }
  const M = new T.Matrix4(),
    Q = new T.Quaternion(),
    P = new T.Vector3(),
    S = new T.Vector3(),
    UP = new T.Vector3(0, 1, 0),
    C = new T.Color();
  let lx = 1e9,
    lz = 0,
    lk = 0,
    lyaw = 0,
    lt = 0,
    reach = 1,
    on = true,
    goal = 0, // hasta dónde van las de ramas; el borde (edge) lo sigue sin saltos
    most = 1e9;
  return {
    sets,
    // Calidad baja: más cerca y con menos hojas; en la mínima, solo los planos.
    setTier(q) {
      on = q > 0 || !mobile;
      const part = [0.5, 0.75, 1, 1][q] ?? 1;
      for (const s of sets) s.m.geometry.setDrawRange(0, 24 * Math.floor((s.full * part) / 24));
      lx = 1e9;
    },
    reach(k) {
      reach = k;
      lx = 1e9;
    },
    update(p, yaw, zoom) {
      const b = bushAt(p.x, p.z, 0.25),
        inside = on && b && p.y < b.y + b.h + 0.2 ? 1 : 0;
      within.value += (inside - within.value) * min(1, max(0, time.value - lt) * 7);
      const dt = min(0.1, max(0, time.value - lt));
      lt = time.value;
      if (edge.value !== goal) {
        const from = max(0, edge.value),
          step = max(5, abs(goal - from) * 1.2) * dt;
        edge.value = min(most, from + max(-step, min(step, goal - from))) || -1;
        if (!goal && edge.value < 0.3) edge.value = -1;
      }
      const wide = zoom > 1.25;
      if (hypot(p.x - lx, p.z - lz) < 0.8 && zoom === lk && (!wide || abs(Math.atan2(sin(yaw - lyaw), cos(yaw - lyaw))) < 0.08)) return;
      (lx = p.x), (lz = p.z), (lk = zoom), (lyaw = yaw);
      const far = on ? REACH * reach * min(2.2, zoom) : 0;
      const fx = -sin(yaw),
        fz = -cos(yaw),
        near = [];
      if (far)
        for (const b of bushesNear(p.x, p.z, far)) {
          const dx = b.x - p.x,
            dz = b.z - p.z,
            d = hypot(dx, dz);
          if (d > far || !b.tint) continue;
          // Con la mira, solo lo que entra en el cuadro.
          if (wide && d > 9 && dx * fx + dz * fz < d * 0.8) continue;
          near.push([d, b]);
        }
      near.sort((a, b) => a[0] - b[0]);
      most = near.length > CAP + SPARE ? near[CAP + SPARE][0] : 1e9;
      goal = near.length > CAP ? near[CAP][0] : far;
      if (near.length > CAP + SPARE) near.length = CAP + SPARE;
      if (edge.value > most) edge.value = most;
      const count = sets.map(() => 0);
      for (const [, b] of near) {
        const k = b.id % kinds,
          s = sets[k].m,
          w = b.r * 2.3 * TRIM[0];
        s.setMatrixAt(count[k], M.compose(P.set(b.x, b.y - 0.12, b.z), Q.setFromAxisAngle(UP, b.cry || 0), S.set(w, b.h * 1.12 * TRIM[1], w)));
        s.setColorAt(count[k]++, C.setRGB(...b.tint).multiplyScalar(1.14));
      }
      sets.forEach(({ m, w }, k) => {
        m.count = w.count = count[k];
        m.visible = w.visible = count[k] > 0;
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
    },
  };
}
export const anyBushes = () => bushes.length > 0;
