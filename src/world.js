import { stoneVertices, stoneFar } from './stone.js';
import * as T from 'three';
import { trunk, palm, broadCrown, pineCrown, cypressCrown, shrub, thicket, foliage, leafPhoto, broadleaf, needles, scales } from './trees.js';
import { photosReady } from './fotos.js';
import { unaVez, enPlaca } from './memoria.js';
import { bushes } from './matorrales.js';
import { closeBushes, rustling, FLAT_TRIM } from './matas.js';
import { crearRelieve } from './relieve.js';
import { tenderSuelo, inclinacion, LEE_NORMAL, USA_NORMAL } from './suelo.js';
import { noise, field, hillPoint, AROUND, RINGS } from './cerros.js';
import { rankLeaves, thinning, parte } from './fundido.js';
import { life } from './vida.js';
import { CELL, height, smoothHeight, objects, solids, points, bases, vehicles, road, flank, outer, roadDistance, laneDistance, seeded, desert, coast, city, CALLES, PLAZA, calzada, pavimento, LETTERS, bounds, inside, soil, MILL, millHole, millOpen, library } from './map.js';
import { flags } from './banderas.js';
import { furnish } from './props.js';
import { landscape, surfaceOf } from './liberation/paisaje.js';
import { vestir, pieza } from './ciudad-dibujo.js';
import { grassMaterial, Ring, plant } from './pasto.js';
import { waterAt, HALF, enLote } from './liberation/terreno.js';
import { surfaceArray, surfU, meanU, COUNT, SURF_PARS, LAYERS } from './materials.js';

// Valle Norte y Quebrada Roja. Superficies, vegetación y cielo se generan acá, sin archivos.
const { abs, sin, cos, floor, min, max, sqrt, PI } = Math;
const tau = 2 * PI,
  X = 420,
  Z = 336;
const skyFog = desert ? 0xdcc6a4 : city ? 0xc9c3b4 : 0xd9d7c7;
const lightDir = (desert ? new T.Vector3(-0.72, 0.62, -0.58) : city ? new T.Vector3(-0.72, 0.5, -0.46) : new T.Vector3(-0.54, 0.58, -0.91)).normalize();
// ---------- Superficies compartidas ----------
// tier: nivel de calidad (0 a 3). Los materiales del mundo leen de acá la textura por capas y la
// sombra lejana, que se calcula una sola vez para todo el mapa.
const skinned = [];
let tier = 2,
  shadeTier = 2; // la de los programas ya compilados: al cambiar de calidad en plena partida llega un rato después
const
  farU = { value: null },
  farM = { value: new T.Matrix4() },
  farOn = { value: 0 };
const LAYER_OF = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 9: 14, 11: 9, 12: 12, 13: 13, 14: 8, 16: 6, 17: 7, 18: 11, 19: 19, 20: 4, 21: 14, 22: 18, 23: 15 };
const LIGHTS = T.ShaderChunk.lights_fragment_begin.replace(
  /(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;)/,
  `$1
    {
      // Más allá de la sombra de cerca sigue la del mapa entero.
      vec3 nearUV=vDirectionalShadowCoord[i].xyz/vDirectionalShadowCoord[i].w;
      vec2 edge2=abs(nearUV.xy-.5)*2.;
      float outer=smoothstep(.86,.99,max(edge2.x,edge2.y));
      if(farOn>.5&&outer>0.){
        vec3 fc=(farM*vec4(vWp+vWn*.35,1.)).xyz;
        vec2 px=vec2(1./float(textureSize(farShadow,0).x));
        float fs=.25*(texture(farShadow,vec3(fc.xy+px*vec2(-.6,-.2),fc.z-.0009))+texture(farShadow,vec3(fc.xy+px*vec2(.2,-.6),fc.z-.0009))+texture(farShadow,vec3(fc.xy+px*vec2(.6,.2),fc.z-.0009))+texture(farShadow,vec3(fc.xy+px*vec2(-.2,.6),fc.z-.0009)));
        if(fc.x>0.&&fc.x<1.&&fc.y>0.&&fc.y<1.)directLight.color*=mix(1.,fs,outer);
      }
    }`,
);
const WP_VERT = `
  {
    vec4 wp4=vec4(transformed,1.);vec3 wn3=objectNormal;
    #ifdef USE_INSTANCING
      wp4=instanceMatrix*wp4;mat3 im3=mat3(instanceMatrix);
      wn3/=vec3(dot(im3[0],im3[0]),dot(im3[1],im3[1]),dot(im3[2],im3[2]));wn3=im3*wn3;
    #endif
    vWp=(modelMatrix*wp4).xyz;vWn=normalize(mat3(modelMatrix)*wn3);
  }`;
const FAR_PARS = `
varying vec3 vWp;varying vec3 vWn;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
precision highp sampler2DShadow;
uniform sampler2DShadow farShadow;uniform mat4 farM;uniform float farOn;
#endif
`;
// Agrega al material la posición en el mundo, la sombra lejana y lo que pida `patch`.
function skin(mat, name, patch) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    before?.call(mat, sh, r);
    Object.assign(sh.uniforms, { surf: surfU, surfMean: meanU, farShadow: farU, farM, farOn });
    sh.vertexShader = 'varying vec3 vWp;varying vec3 vWn;\n' + sh.vertexShader.replace('#include <project_vertex>', WP_VERT + '\n#include <project_vertex>');
    if (!sh.vertexShader.includes('beginnormal_vertex')) throw Error('sin normal');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS);
    patch?.(sh);
    sh.fragmentShader = FAR_PARS + SURF_PARS + sh.fragmentShader;
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => name + shadeTier + (key ? key() : '');
  skinned.push(mat);
  return mat;
}
// Relieve: inclina la normal según la altura guardada en la textura. Solo de cerca.
const BUMP = `
  if(surfK>.0){normal=normalize(normal-surfK*(mat3(viewMatrix)*surfT));}
`;
// Caras planas (construcciones): el dibujo se apoya en cada pared con medidas reales.
const PLANAR = `
vec3 surfT=vec3(0.);float surfK=0.;
vec4 planar(float layer,vec3 p,vec3 n){
  int li=int(layer+.5);
  vec3 U=abs(n.y)>.97?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n)),V=cross(n,U);
  vec2 q=vec2(dot(p,U),dot(p,V))/SURF_SIZE[li];
  vec4 a=texture(surf,vec3(q,layer));
  float far=distance(p,cameraPosition);
  #if TIER > 0
    float near=1.-smoothstep(16.,48.,far);
    if(near>.0){
      float e=1./512.;
      float hx=texture(surf,vec3(q+vec2(e,0.),layer)).a-a.a,hy=texture(surf,vec3(q+vec2(0.,e),layer)).a-a.a;
      surfT=U*hx+V*hy;surfK=near*(li==2||li==3||li==14||li==11?7.:5.);
    }
  #endif
  // Manchas grandes para que no se note que se repite.
  float big=.86+.45*(texture(surf,vec3(q*.171+.37,16.)).a-.466)+.27*(texture(surf,vec3(q.yx*.083+.11,10.)).a-.517);
  a.rgb=surfLin(a.rgb)*(.55+.55*big)*mix(.72,1.08,a.a);
  // Revoques: chorreaduras de lluvia que bajan por la pared y manchas de humedad.
  if((li==1||li==6||li==7)&&abs(n.y)<.5){
    float run=texture(surf,vec3(dot(p,U)*.23,p.y*.021+.4,16.)).a;
    float spot=texture(surf,vec3(q*.31+.17,10.)).a;
    a.rgb*=mix(vec3(1.),vec3(.70,.69,.64),smoothstep(.44,.62,run)*.75);
    a.rgb*=mix(vec3(1.),vec3(.80,.82,.74),smoothstep(.54,.66,spot)*.6);
  }
  return a;
}
`;
const clamp = (x) => max(0, min(1, x));
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const mix = (a, b, t) => a + (b - a) * t;
const vec = (x, y, z) => new T.Vector3(x, y, z);
function paint(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
function texture(ctx) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function dataTexture(data, w, h, tile = true) {
  const tex = new T.DataTexture(data, w, h);
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  if (tile) tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.needsUpdate = true;
  return unaVez(tex);
}
function cloudNoise() {
  const n = 256,
    data = new Uint8Array(n * n * 4);
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      let val = 0,
        w = 1;
      for (let k = 8; k <= 256; k *= 2, w *= 0.55) {
        const i = (x * k) / n,
          j = (z * k) / n,
          a = floor(i),
          b = floor(j);
        const f = (u, v) => field[(u % k) + 256 * (v % k)];
        val +=
          w *
          mix(
            mix(f(a, b), f(a + 1, b), smooth(i - a)),
            mix(f(a, b + 1), f(a + 1, b + 1), smooth(i - a)),
            smooth(j - b),
          );
      }
      const i = 4 * (x + n * z);
      data[i] = val * 116;
      data[i + 1] = field[x + 256 * z] * 255;
      data[i + 3] = 255;
    }
  return dataTexture(data, n, n);
}
function sky(scene) {
  const time = { value: 0 };
  const dome = new T.Mesh(
    new T.SphereGeometry(coast ? 3900 : 1500, 36, 22),
    new T.ShaderMaterial({
      uniforms: { time, clouds: { value: cloudNoise() }, sunDir: { value: lightDir } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform sampler2D clouds;
      uniform float time;
      uniform vec3 sunDir;
      varying vec3 ray;
      void main() {
        vec3 v=normalize(ray);
        float y=max(.0,v.y);
        float s=max(.0,dot(v,sunDir));
        vec3 c=mix(${desert ? 'vec3(.86,.70,.48)' : 'vec3(.80,.805,.76)'},${desert ? 'vec3(.16,.33,.50)' : 'vec3(.113,.302,.53)'},smoothstep(-.1,${desert ? '.52' : '.66'},pow(y,.74)));
        c+=vec3(.34,.20,.073)*pow(s,6.)+vec3(.056,.028,0.)*pow(1.-y,5.);
        vec2 uv=v.xz/(.065+y)*.117+vec2(time*.0008,-time*.00019);
        float f=texture2D(clouds,uv).r;
        float b=texture2D(clouds,uv*3.69+.14).r;
        float a=texture2D(clouds,uv*10.+.24).r;
        float cc=f*.7+b*.22+a*.08;
        float cloud=smoothstep(${desert ? '.56,.74' : '.49,.64'},cc)*smoothstep(.02,.16,y);
        vec3 cumulus=mix(vec3(1.,.965,.88),vec3(.49,.552,.62),smoothstep(.52,.77,cc));
        cumulus+=vec3(.38,.21,.09)*pow(s,4.);
        c=mix(c,cumulus,cloud*.93);
        float glow=pow(s,42.)*.69+pow(s,530.)*1.6+smoothstep(.99981,.99988,s)*8.;
        c+=vec3(1.,.76,.43)*glow*(1.-cloud*.6);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.renderOrder = 900;
  dome.frustumCulled = false;
  scene.add(dome);
  return (t, p) => {
    time.value = t;
    dome.position.copy(p);
  };
}

// Two packed detail channels. A blade-strewn sod and a fine granular lane
// share a fetch. A second, much larger octave hides tile repetition.
function soilTexture() {
  const n = 512,
    c = paint(n),
    rand = seeded(7739),
    im = c.createImageData(n, n);
  for (let j = 0, i = 0; j < n; j++)
    for (let x = 0; x < n; x++, i += 4) {
      let a = noise(x / 8, j / 8) - 0.5,
        b = noise(x / 32, j / 32) - 0.5,
        d = rand() - 0.5;
      im.data[i] = 116 + a * 97 + b * 52 + d * 110;
      im.data[i + 1] = 130 + a * 57 + b * 44 + d * 88;
      im.data[i + 2] = 128 + a * 66 + d * 84;
      im.data[i + 3] = 255;
    }
  c.putImageData(im, 0, 0);
  for (let i = 0; i < 23500; i++) {
    const x = rand() * n,
      y = rand() * n,
      l = 1 + rand() * 8,
      angle = rand() * tau;
    c.strokeStyle = rand() < 0.54 ? '#ed8a8199' : '#0b6a7655';
    c.lineWidth = 0.39 + rand() * 0.88;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + l * cos(angle), y + l * sin(angle));
    c.stroke();
  }
  for (let i = 0; i < 2250; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = 0.16 + rand() ** 3 * 2.55;
    c.fillStyle = '#613735b0';
    c.beginPath();
    c.ellipse(x, y, r, r * 0.74, x, 0, tau);
    c.fill();
    c.fillStyle = rand() < 0.38 ? '#9abab6' : '#7b8e88';
    c.beginPath();
    c.ellipse(x - 0.3, y - 0.59, r * 0.83, r * 0.56, x, 0, tau);
    c.fill();
  }
  const tex = new T.CanvasTexture(c.canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
function landTexture() {
  const w = X * 4,
    h = Z * 4,
    data = new Uint8ClampedArray(w * h * 4);
  const yards = city ? [] : bases.concat(points, vehicles);
  for (let i = 0; i < w; i++) {
    const x = (i + 0.5) * 0.5 - X,
      r = road(x),
      a = flank(x, -1),
      b = flank(x, 1),
      oa = outer(x, -1),
      ob = outer(x, 1);
    const dr = 1 / sqrt(1 + (road(x + 0.5) - road(x - 0.5)) ** 2);
    const da = 1 / sqrt(1 + (flank(x + 0.5, -1) - flank(x - 0.5, -1)) ** 2);
    const db = 1 / sqrt(1 + (flank(x + 0.5, 1) - flank(x - 0.5, 1)) ** 2);
    for (let j = 0, k = i * 4; j < h; j++, k += 4 * w) {
      const z = (j + 0.5) * 0.5 - Z;
      const A = noise(x * 0.019, z * 0.019),
        B = noise(x * 0.062, z * 0.062);
      const C = noise(x * 0.29, z * 0.29),
        F = field[(i & 255) + ((j & 255) << 8)];
      const s = abs(z - r) * dr,
        t = min(abs(z - a) * da, abs(z - b) * db, abs(z - oa) + 0.2, abs(z - ob) + 0.2);
      const grain = C - 0.5 + (F - 0.5) * 0.32;
      const edge = min(s - 2.45, t - 1.39) + grain * 0.8 + (B - 0.5) * 0.93;
      let dirt = 1 - smooth((edge + 0.25) * 0.68);
      if (desert) {
        // Calles del pueblo: tierra apisonada entre las casas, que se pierde hacia los médanos.
        const town = 1 - smooth((Math.hypot(x * 0.8, z * 1.25) - 88 + grain * 22) / 26);
        dirt = max(dirt, 1 - smooth((laneDistance(x, z) - 2.1 + grain * 1.6) * 0.6), town * 0.78);
      }
      if (dirt < 1)
        for (let u = 0; u < yards.length; u++) {
          const p = yards[u],
            dx = x - p.x,
            dz = z - p.z;
          if (abs(dx) < 16 && abs(dz) < 16)
            dirt = max(dirt, smooth((11 - sqrt(dx * dx + dz * dz) + grain * 4) * 0.38) * 0.87);
        }
      const track = 1 - smooth((abs((s < 4 ? s : t) - 0.85 + grain * 0.17) - 0.11) * 3);
      const straw = smooth((A * 0.77 + B * 0.36 + C * 0.22 - 0.44) * 2.44);
      // Prados más verdes y húmedos en las hondonadas, que cortan el amarillo parejo.
      const lush = smooth((noise(x * 0.011 + 31, z * 0.011 - 7) * 0.8 + B * 0.3 - 0.6) * 3.2) * (1 - straw * 0.7);
      const pebble = F > 0.93 ? 0.8 : F < 0.05 ? 1.12 : 1;
      const f = 0.93 + (A - 0.5) * 0.27 + (B - 0.5) * 0.21 + grain * 0.15;
      const dry = 0.89 + 0.17 * B + grain * 0.15 + (track * 0.087 - 0.055) * dirt;
      const ruts = 1 - track * 0.16;
      data[k] = mix(mix(99 + 61 * straw, 88, lush * 0.75) * f, 163 * dry * ruts * pebble, dirt);
      data[k + 1] = mix(mix(113 + 27 * straw, 112, lush * 0.75) * f, 132 * dry * ruts * pebble, dirt);
      data[k + 2] = mix(mix(51 + 21 * straw, 50, lush * 0.75) * f, 96 * dry * ruts * pebble, dirt);
      if (desert) {
        const red = smooth((noise(x * 0.013 + 9, z * 0.013 + 4) * 0.8 + B * 0.35 - 0.52) * 2.6),
          v = 0.9 + (A - 0.5) * 0.22 + (B - 0.5) * 0.16 + grain * 0.1,
          q = (0.92 + 0.14 * B + grain * 0.12) * ruts * pebble;
        data[k] = mix(mix(214, 196, red) * v, 186 * q, dirt);
        data[k + 1] = mix(mix(168, 131, red) * v, 150 * q, dirt);
        data[k + 2] = mix(mix(115, 84, red) * v, 112 * q, dirt);
      }
      data[k + 3] = 255 * dirt;
      if (city) {
        // Calzada en gris parejo (el asfalto lo pone el shader); en los terrenos, tierra pisada con yuyos.
        const p = pavimento(x, z),
          borde = smooth((p - 26) / 40),
          tierra = 1 - smooth((noise(x * 0.09 + 7, z * 0.09) * 0.7 + C * 0.4 + borde * 0.8 - 0.5) * 3),
          v = 0.82 + 0.3 * B + grain * 0.2;
        if (p < 0.15) (data[k] = data[k + 1] = data[k + 2] = 200), (data[k + 3] = 255);
        else (data[k] = mix(96 + 40 * straw, 128, tierra) * v), (data[k + 1] = mix(98 + 22 * straw, 112, tierra) * v), (data[k + 2] = mix(58, 90, tierra) * v), (data[k + 3] = 255 * tierra);
      }
    }
  }
  // Tierra arada con sus surcos, barro de corral y manchas quemadas de los cráteres.
  const TONE = { tilled: [92, 80, 48], straw: [168, 140, 74], mud: desert ? [150, 112, 76] : [104, 84, 58], burnt: desert ? [112, 84, 62] : [70, 60, 46] };
  for (const s of soil) {
    const [cr, cg, cb] = TONE[s.tone],
      hw = s.w / 2,
      hd = s.d / 2;
    for (let i = max(0, floor((s.x - hw - 2 + X) * 2)); i < min(w, (s.x + hw + 2 + X) * 2); i++)
      for (let j = max(0, floor((s.z - hd - 2 + Z) * 2)); j < min(h, (s.z + hd + 2 + Z) * 2); j++) {
        const x = (i + 0.5) * 0.5 - X,
          z = (j + 0.5) * 0.5 - Z,
          n = noise(x * 0.31, z * 0.31),
          out = s.round ? Math.hypot(x - s.x, z - s.z) - hw : max(abs(x - s.x) - hw, abs(z - s.z) - hd),
          k = smooth(0.5 - (out + (n - 0.5) * (s.round ? 1.8 : 2.4)) * (s.round ? 0.75 : 0.6)) * 0.9;
        if (k <= 0) continue;
        const q = (4 * (j * w + i)) | 0,
          f = (0.86 + 0.3 * n) * (s.row ? 0.93 + 0.09 * sin(((z - s.z) / s.row) * 6.2832) : 1);
        data[q] = mix(data[q], cr * f, k);
        data[q + 1] = mix(data[q + 1], cg * f, k);
        data[q + 2] = mix(data[q + 2], cb * f, k);
        data[q + 3] = max(data[q + 3], 215 * k);
      }
  }
  // Baked contact shadows help preserve depth past the sun's shadow frustum.
  for (const o of objects) {
    const tree = o.kind === 'tree',
      oak = tree && !o.variant;
    const sx = (o.x + X) * 2,
      sz = (o.z + Z) * 2;
    if (o.name === 'calle') continue;
    const spread = tree ? (oak ? 8 : 6) : 3.5;
    const u = o.w + spread,
      v = o.d + spread;
    for (let i = max(0, floor(sx - u)); i < min(w, sx + u); i++)
      for (let j = max(0, floor(sz - v)); j < min(h, sz + v); j++) {
        const a = max(0, abs(i - sx) - o.w),
          b = max(0, abs(j - sz) - o.d);
        const shade = 1 - smooth(1 - sqrt(a * a + b * b) / spread) * (tree ? 0.36 : 0.43);
        const k = (j * w + i) * 4;
        data[k] *= shade;
        data[k + 1] *= shade;
        data[k + 2] *= shade;
      }
  }
  const tex = dataTexture(new Uint8Array(data.buffer), w, h, false);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
let soilMap = null; // color del suelo, también para el pasto
// inclina: la inclinación de cada punto del terreno (suelo.js), de cols × rows.
const groundMaterial = (map, inclina, cols, rows) => {
  soilMap = map;
  // Tres materiales mezclados por altura: el del lugar (pasto o arena), tierra en caminos y patios
  // y roca en las laderas. Cada uno con su grano, su relieve y dos escalas para que no se repita.
  return skin(new T.MeshLambertMaterial({ map }), 'suelo', (sh) => {
    // En BAJA las manchas grandes se leen una vez por vértice, no por píxel.
    if (shadeTier < 1) {
      sh.vertexShader = 'uniform highp sampler2DArray surf;varying float vWide;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWide=mix(.72,1.3,clamp(.533+.66*(textureLod(surf,vec3(vWp.xz*.043+.4,16.),6.).a-.466),0.,1.))*mix(.9,1.1,clamp(.86+.66*(textureLod(surf,vec3(vWp.zx*.017,10.),5.).a-.517),0.,1.));');
      sh.fragmentShader = 'varying float vWide;\n' + sh.fragmentShader;
    }
    sh.uniforms.inclina = { value: inclina };
    sh.fragmentShader =
      `#define TIER ${shadeTier}
      uniform sampler2D inclina;vec3 gWn;
      uniform vec3 surfMean[${COUNT}];
      vec3 surfT=vec3(0.);float surfK=0.;
      // Cada foto dividida por su color medio (surfMean, ya calculado): queda solo el dibujo.
      vec4 lay(vec2 q,int l){vec4 a=texture(surf,vec3(q,float(l)));a.rgb=surfLin(a.rgb)*surfMean[l];return a;}
      ` +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      ${LEE_NORMAL(`(vMapUv*vec2(${cols - 1}.,${rows - 1}.)+.5)/vec2(${cols}.,${rows}.)`)}
      vec4 biome=texture2D(map,vMapUv,-1.1);
      vec2 gp=vWp.xz;float far=distance(vWp,cameraPosition);
      const int LA=${desert ? '10' : '24'};
      vec2 qa=gp/SURF_SIZE[${desert ? 10 : 24}],qb=gp.yx/SURF_SIZE[16]+.31,qc=gp/SURF_SIZE[17];
      // El camino solo se lee donde lo hay, y el prado donde no lo tapa del todo.
      vec4 A=vec4(1.,1.,1.,.5),B=A;
      #if TIER > 0
        A=lay(qa,LA);
        if(biome.a>.05)B=lay(qb,16);
      #else
        float mid=smoothstep(10.,42.,far);
        if(biome.a<.92&&mid<1.)A=lay(qa,LA);
        if(biome.a>.05&&far<130.)B=lay(qb,16);
      #endif
      ${desert ? 'float plaza=1.-smoothstep(13.5,17.,length(gp)+1.6*(biome.r-.4));if(plaza>0.){vec4 P=lay(gp/SURF_SIZE[11],11);P.rgb*=1.12;B=mix(B,P,smoothstep(.2,.6,plaza*.9+.5*(P.a-.5)));}' : ''}
      ${desert ? '' : `// Hojarasca y ramitas en manchones, sobre todo donde el pasto ya es oscuro.
      #if TIER > 1
      float lit=texture(surf,vec3(gp*.021+.13,16.)).a+.35*(texture(surf,vec3(gp.yx*.11,16.)).a-.466);
      lit=smoothstep(.50,.62,lit)*.8*smoothstep(130.,50.,far);
      if(lit>0.){vec4 L=lay(gp/SURF_SIZE[25],25);A=mix(A,vec4(L.rgb*vec3(1.18,.92,.86),L.a),smoothstep(.35,.65,lit*.9+.4*(L.a-A.a)));}
      #endif`}
      float slope=smoothstep(.80,.62,gWn.y);
      float kb=clamp((biome.a-.5)*2.4+.5+(B.a-A.a)*1.1,0.,1.);
      vec3 det=mix(A.rgb,B.rgb,kb);
      // Variación grande, para que el dibujo no se note repetido.
      #if TIER > 0
      vec3 wide=vec3(mix(.72,1.3,clamp(.533+.66*(texture(surf,vec3(gp*.043+.4,16.)).a-.466),0.,1.)))*mix(vec3(.9),vec3(1.1),clamp(.86+.66*(texture(surf,vec3(gp.yx*.017,10.)).a-.517),0.,1.));
      #else
      vec3 wide=vec3(vWide);
      #endif
      det*=wide;
      // Lejos el grano fino se promedia solo: queda el dibujo grande.
      ${desert ? '' : '\n      #if TIER > 0\n      float mid=smoothstep(10.,42.,far);\n      #endif\n      if(mid>0.&&far<420.){vec3 bigM=lay(gp.yx/12.7+.2,LA).rgb;\n      #if TIER > 1\n      bigM*=mix(vec3(1.),lay(gp/47.+.6,LA).rgb,.55*smoothstep(40.,120.,far));\n      #endif\n      det=mix(det,wide*mix(vec3(1.),bigM,.9),mid*(1.-.6*kb));}'}
      det=mix(det,wide,smoothstep(${desert ? '55.,130.' : '150.,420.'},far));
      vec3 land=biome.rgb*clamp(det,.18,2.4);
      #if TIER < 1
      if(slope>.0){vec4 C=lay(vec2(vWp.x+vWp.z,vWp.y*1.6)/5.,17);
        float hu=texture(surf,vec3(gp*.013+.27,10.)).a,ks=smoothstep(.25,.75,slope*1.3+(C.a-.5)*.6+(hu-.517)*1.5*(1.-slope*.55));
        land=mix(land,mix(${desert ? 'vec3(.40,.235,.13),vec3(.33,.19,.115)' : 'vec3(.25,.215,.16),vec3(.20,.20,.185)'},smoothstep(.44,.6,hu))*C.rgb*vWide,ks);}
      #else
      if(slope>.0){vec4 C=lay(qc,17);vec4 C2=lay(vec2(vWp.x+vWp.z,vWp.y*1.6)/7.,17);float vt=texture(surf,vec3((vWp.x+vWp.z)*.011,vWp.y*.043,16.)).a,hu=texture(surf,vec3(gp*.013+.27,10.)).a;
        // Vetas, bloques y manchones de tierra: una ladera de piedra nunca es de un solo gris.
        float ks=smoothstep(.25,.75,slope*1.3+(C.a-A.a)*.6+(hu-.517)*1.5*(1.-slope*.55));
        vec3 stone=mix(${desert ? 'vec3(.40,.235,.13),vec3(.33,.19,.115)' : 'vec3(.25,.215,.16),vec3(.20,.20,.185)'},smoothstep(.44,.6,hu))*mix(C.rgb,C2.rgb,.6)*mix(.62,1.38,smoothstep(.34,.6,vt));
        land=mix(land,stone,ks);}
      #endif
      ${city ? `{
        // Calles: distancia al borde de la calzada más cercana, y con eso asfalto gastado, parches, cordón sucio y marcas.
        float cd=99.,eje=99.,largo=0.,ancho=0.;
        ${CALLES.map((c) => { const [u, w] = c.eje === 'x' ? ['gp.x', 'gp.y'] : ['gp.y', 'gp.x']; return `{float w=${w}-(${c.en.toFixed(1)}),q=max(abs(w)-${c.m.toFixed(1)},max((${c.a.toFixed(1)})-${u},${u}-(${c.b.toFixed(1)})));if(q<cd){cd=q;eje=w;largo=${u};ancho=${c.m.toFixed(1)};}}`; }).join(' ')}
        if(cd<.3){
          vec4 g3=texture(surf,vec3(gp/1.3,7.)),g2=texture(surf,vec3(gp.yx*.09+.3,16.));
          vec3 as=vec3(.088,.088,.09)*(.66+.8*g3.a)*(.76+.6*g2.a);
          float parche=smoothstep(.56,.585,texture(surf,vec3(gp*.034,10.)).a);as*=mix(1.,.62,parche);
          as=mix(as,vec3(.20,.175,.14)*(.7+.6*g2.a),smoothstep(-1.1,.0,cd+(g2.a-.466)*1.6)*.75);
          #if TIER > 0
          float gr=abs(texture(surf,vec3(gp*.11+.4,17.)).a-.5);as*=mix(.45,1.,smoothstep(.0,.022,gr+smoothstep(14.,40.,far)*.05));
          #endif
          float cruce=min(abs(abs(gp.x)-36.),abs(abs(gp.x)-74.));
          float gasto=smoothstep(.40,.6,g3.a+.3*(g2.a-.45))*(1.-smoothstep(70.,150.,far));
          float raya=smoothstep(.09,.06,abs(eje))*step(fract(largo/6.),.5)*step(5.5,ancho>4.?cruce:9.);
          float senda=ancho>4.?step(abs(cruce-6.),1.1)*step(fract(eje/1.1),.5):0.;
          as=mix(as,vec3(.56,.54,.47),max(raya,senda)*gasto*.8*step(cd,-.25));
          as*=biome.rgb/surfLin(vec3(200./255.));
          land=mix(as,land,smoothstep(.0,.25,cd));
        }
      }` : ''}
      diffuseColor.rgb*=land;
      #if TIER > 1
        float near=1.-smoothstep(9.,34.,far);
        if(near>0.){
          float e=1./512.;
          vec2 g1=vec2(texture(surf,vec3(qa+vec2(e,0.),float(LA))).a,texture(surf,vec3(qa+vec2(0.,e),float(LA))).a)-A.a;
          vec2 g2=vec2(texture(surf,vec3(qb+vec2(0.,e),16.)).a,texture(surf,vec3(qb+vec2(e,0.),16.)).a)-texture(surf,vec3(qb,16.)).a;
          vec2 g3=mix(g1*${desert ? '4.' : '2.6'},g2*5.,kb);
          surfT=vec3(g3.x,0.,g3.y);surfK=near;
        }
      #endif
    `,
        )
        .replace('#include <normal_fragment_begin>', USA_NORMAL)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP);
  });
};
function ground(scene, mobile) {
  const cols = (2 * X) / CELL + 1,
    rows = (2 * Z) / CELL + 1,
    normal = (i, j) => {
      const x = i * CELL - X,
        z = j * CELL - Z,
        a = smoothHeight(x - 1, z) - smoothHeight(x + 1, z),
        b = smoothHeight(x, z - 1) - smoothHeight(x, z + 1),
        f = 1 / sqrt(4 + a * a + b * b);
      return [a * f, 2 * f, b * f];
    };
  return tenderSuelo(scene, groundMaterial(landTexture(), inclinacion(cols, rows, normal), cols, rows), { cols, rows, paso: CELL, lx: X, lz: Z, height, normal, angulo: mobile ? 0.0012 : 0.0009 });
}

// Los cerros de alrededor: se guardan todos sus puntos en dos texturas (color e inclinación) y la malla lleva solo los
// que hacen falta para la silueta, según lo más cerca que se los puede mirar. No cambia nunca: se arma una vez.
function hills(scene) {
  const N = AROUND,
    K = RINGS,
    cols = N + 1,
    full = new T.BufferGeometry(),
    p = [],
    ind = [],
    lejos = [],
    tono = new Uint16Array(N * (K + 1) * 4);
  for (let k = 0; k <= K; k++)
    for (let i = 0; i < N; i++) {
      const { x, y, z, out, n1, n2, n3, range } = hillPoint(k, i),
        q = k * N + i;
      p.push(x, y, z);
      lejos.push(out);
      const c = new T.Color(0x707646).lerp(new T.Color(0x223b2f), smooth(out / 85) * (0.34 + n3 * 0.56));
      c.lerp(new T.Color(0x566376), range).multiplyScalar(0.69 + n1 * 0.77);
      if (desert) c.set(0xc08a5c).lerp(new T.Color(0x9a5a3c), n2 * 0.9).multiplyScalar(0.8 + n1 * 0.35);
      [c.r, c.g, c.b, 1].forEach((v, a) => (tono[q * 4 + a] = T.DataUtils.toHalfFloat(v)));
      if (k < K) {
        const b = k * N + ((i + 1) % N);
        ind.push(q, b, b + N, q, b + N, q + N);
      }
    }
  full.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  full.setIndex(ind);
  full.computeVertexNormals();
  const nor = full.attributes.normal,
    colores = new T.DataTexture(tono, N, K + 1, T.RGBAFormat, T.HalfFloatType);
  colores.minFilter = colores.magFilter = T.LinearFilter;
  colores.wrapS = T.RepeatWrapping;
  colores.needsUpdate = true;
  const pos = new Float32Array(cols * (K + 1) * 3),
    uv = new Float32Array(cols * (K + 1) * 2);
  for (let k = 0, q = 0; k <= K; k++)
    for (let i = 0; i < cols; i++, q++) {
      for (let a = 0; a < 3; a++) pos[q * 3 + a] = p[(k * N + (i % N)) * 3 + a];
      uv[q * 2] = (i + 0.5) / N;
      uv[q * 2 + 1] = (k + 0.5) / (K + 1);
    }
  const v = (q, a) => pos[q * 3 + a],
    [ix, n] = crearRelieve({
      cols,
      rows: K + 1,
      vuelta: true,
      otra: true,
      // Pegado al campo van todos, que ahí también pegan las balas; más afuera, lo que se corre visto desde el borde.
      desvio: (q, a, b) => {
        const out = lejos[((q / cols) | 0) * N + ((q % cols) % N)];
        if (out < 45) return 9;
        return Math.hypot(...[0, 1, 2].map((e) => v(q, e) - (v(a, e) + v(b, e)) / 2)) / (0.002 * (out + 20));
      },
    }).elegir();
  // En ocho gajos: los que quedan a la espalda no se dibujan. Miran al revés que el suelo: los anillos van hacia afuera.
  const mat = hillMaterial({ colores, inclina: inclinacion(N, K + 1, (i, k) => [nor.getX(k * N + i), 0, nor.getZ(k * N + i)], true) }),
    P = new T.BufferAttribute(pos, 3),
    U = new T.BufferAttribute(uv, 2),
    gajos = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < n; i += 3) gajos[min(7, (((ix[i] % cols) + (ix[i + 1] % cols) + (ix[i + 2] % cols)) / 3 / N) * 8 | 0)].push(ix[i + 2], ix[i + 1], ix[i]);
  const caja = new T.Box3(),
    punto = new T.Vector3();
  for (const g of gajos) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', P);
    geo.setAttribute('uv', U);
    geo.setIndex(new T.BufferAttribute(Uint16Array.from(g), 1));
    caja.makeEmpty();
    for (const q of g) caja.expandByPoint(punto.fromBufferAttribute(P, q));
    geo.boundingSphere = caja.getBoundingSphere(new T.Sphere());
    const m = new T.Mesh(geo, mat);
    m.renderOrder = 6;
    m.name = 'cerros';
    m.matrixAutoUpdate = false;
    scene.add(m);
  }
}
// mapas: color e inclinación en texturas (los cerros aliviados); sin eso, los colores van en cada punto.
function hillMaterial(mapas) {
  const slopes = cloudNoise();
  const mat = new T.MeshLambertMaterial({ vertexColors: !mapas });
  mat.customProgramCacheKey = () => 'cerro' + !!mapas;
  mat.onBeforeCompile = (s) => {
    s.uniforms.slopes = { value: slopes };
    if (mapas) {
      s.uniforms.colores = { value: mapas.colores };
      s.uniforms.inclina = { value: mapas.inclina };
      s.vertexShader = 'varying vec2 vPt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPt=uv;');
      s.fragmentShader =
        'varying vec2 vPt;uniform sampler2D colores;uniform sampler2D inclina;vec3 gWn;\n' +
        s.fragmentShader.replace('#include <color_fragment>', LEE_NORMAL('vPt') + 'diffuseColor.rgb*=texture2D(colores,vPt).rgb;').replace('#include <normal_fragment_begin>', USA_NORMAL);
    }
    s.vertexShader =
      'varying vec3 location;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      location=position;
    `,
      );
    s.fragmentShader =
      'varying vec3 location;uniform sampler2D slopes;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 uvHill=location.xz*.008+location.y*.002;
      float crags=texture2D(slopes,uvHill).r;
      float ridge=texture2D(slopes,uvHill*4.1).r;
      diffuseColor.rgb*=.45+.67*ridge+.51*crags;
      ${desert ? 'float bands=texture2D(slopes,vec2(location.y*.021+crags*.12,.37)).r;diffuseColor.rgb*=mix(vec3(.72,.62,.58),vec3(1.18,1.1,1.),smoothstep(.35,.6,bands));' : ''}
    `,
        )
        .replace(
          '#include <fog_fragment>',
          `
      float haze=1.-exp(-max(.0,vFogDepth-30.)*.00225);
      vec3 distant=mix(fogColor,${desert ? 'vec3(.78,.68,.56)' : 'vec3(.72,.78,.83)'},smoothstep(200.,760.,vFogDepth));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,distant,haze);
    `,
        );
  };
  return mat;
}

// Suelo bajo un vehículo, para el sonido de la rodadura: el camino principal es de ripio
// (piedra), las huellas de los costados y los patios de tierra, las hondonadas verdes y
// húmedas de barro, encima de una construcción asfalto (cemento) y el resto césped. Usa las
// mismas cuentas que la textura del suelo (landTexture).
export function vehicleSurface(x, y, z) {
  if (coast) return y > height(x, z) + 0.25 ? 'asfalto' : surfaceOf(x, z);
  if (city || y > height(x, z) + 0.25) return 'asfalto';
  const s = abs(z - road(x)),
    t = min(abs(z - flank(x, -1)), abs(z - flank(x, 1)));
  if (desert) return laneDistance(x, z) < 3 || s < 3 || Math.hypot(x * 0.8, z * 1.25) < 88 ? 'tierra' : 'tierra';
  if (s < 2.9) return 'piedra';
  if (t < 1.9) return 'tierra';
  for (const p of bases.concat(points, vehicles)) if (Math.hypot(x - p.x, z - p.z) < 10) return 'tierra';
  const A = noise(x * 0.019, z * 0.019),
    B = noise(x * 0.062, z * 0.062),
    C = noise(x * 0.29, z * 0.29);
  const straw = smooth((A * 0.77 + B * 0.36 + C * 0.22 - 0.44) * 2.44);
  const lush = smooth((noise(x * 0.011 + 31, z * 0.011 - 7) * 0.8 + B * 0.3 - 0.6) * 3.2) * (1 - straw * 0.7);
  return lush > 0.72 ? 'barro' : 'cesped';
}
export function makeWorld(scene, renderer, quality = 2) {
  tier = shadeTier = quality;
  scene.background = new T.Color(skyFog);
  scene.fog = new T.FogExp2(desert ? 0xd8bf9b : city ? 0xbdb8aa : 0xc5c8be, desert ? 0.00235 : city ? 0.0042 : coast ? 0.00092 : 0.00216);
  const ambient = desert ? new T.HemisphereLight(0xcfe0f5, 0xc79a68, 1.55) : new T.HemisphereLight(0xd3e4ff, city ? 0xa39a88 : 0x9c8f6c, city ? 1.65 : 1.5);
  const sun = new T.DirectionalLight(desert ? 0xffd9a0 : city ? 0xffd3a0 : 0xffdca4, desert ? 3.45 : 3.6);
  const mobile = matchMedia('(pointer: coarse)').matches;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  sun.castShadow = true;
  let pixels = 1024;
  surfaceArray(renderer, mobile ? 512 : 1024, mobile ? [2, 3, 4, 4][quality] : 8);
  sun.shadow.bias = -0.00034;
  sun.shadow.normalBias = 0.057;
  scene.add(ambient, sun, sun.target);
  const horizon = sky(scene),
    banners = flags(
      scene,
      points.map((p, i) => ({ x: p.x, y: height(p.x, p.z), z: p.z, letter: LETTERS[i] })),
      { mobile, lightDir, color: desert ? 0xffd9a0 : 0xffdca4, masts: library.filter((o) => o.k.startsWith('mastil_')).map((o) => ({ x: o.x, y: o.y, z: o.z, us: o.k === 'mastil_us' })) },
    );
  const shoreline = coast ? landscape(scene, { skin, triplanar, plants, leaves, noise, field, dataTexture, cloudNoise, hillMaterial, groundMaterial, cards, indoors, lightDir, tier: () => shadeTier }, mobile) : null;
  const urbana = city ? vestir(scene, { skin, celular: mobile }) : null;
  if (!coast) hills(scene);
  const piso = coast ? null : ground(scene, mobile);
  let lupa = 1;
  const structures = buildVillage(scene);
  const furniture = furnish(scene, lightDir, mobile);
  const alive = life(scene, furniture.mat, mobile, scene.fog?.color ?? (desert ? 0xd9b48c : 0xa9bcc6));
  const grass = vegetation(scene, mobile);
  const look = vec(0, 0, 0);
  const sx = vec(0, 1, 0).cross(lightDir).normalize(),
    sy = lightDir.clone().cross(sx);
  // Calidad: tamaño y alcance de la sombra de cerca, sombra lejana, relieve y pasto.
  let unit = 0.05,
    shade = 2;
  // Recompilar los materiales de golpe congelaba el celular uno o dos segundos justo cuando ya venía lento. Se arman
  // copias, la placa las compila de fondo y recién cuando están listas se cambian todas juntas.
  let eye = null, // cámara de la última vuelta; sin ella todavía no se dibujó nada
    turn = 0;
  function reshade(q) {
    if (q === shadeTier) return;
    shadeTier = q;
    const mine = ++turn,
      swap = () => {
        if (mine === turn) for (const m of skinned) m.needsUpdate = true;
      };
    if (!eye || !renderer.compileAsync) return swap();
    const stand = new T.Group(),
      twins = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || twins.has(o.material) || !skinned.includes(o.material)) return;
      const m = o.material.clone();
      m.onBeforeCompile = o.material.onBeforeCompile;
      m.customProgramCacheKey = o.material.customProgramCacheKey;
      twins.set(o.material, m);
      // Un representante de cada uno, con su misma forma de dibujarse. No llega a la pantalla.
      const p = Object.create(o, { material: { value: m }, parent: { value: null, writable: true }, children: { value: [] } });
      stand.children.push(p);
    });
    const done = () => {
      swap();
      setTimeout(() => twins.forEach((m) => m.dispose()), 4000);
    };
    renderer.compileAsync(stand, eye, scene).then(done, done);
  }
  const setTier = (q) => {
    tier = q;
    // Sombras bajas: la mitad de definición, más cerca y sin las de lejos.
    const reach = [30, 39, 44, 58][q] * (shade < 2 ? 0.72 : 1);
    pixels = [1024, mobile ? 1024 : 2048, 2048, 4096][q] / (shade < 2 ? 2 : 1);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 5, far: 205 });
    sun.shadow.camera.updateProjectionMatrix();
    if (sun.shadow.mapSize.x !== pixels) {
      sun.shadow.mapSize.set(pixels, pixels);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    sun.shadow.radius = mobile && q === 0 ? 0 : 1; // una lectura por píxel en vez de cuatro
    unit = (2 * reach) / pixels;
    farOn.value = q > 0 && shade > 1 && farU.value ? 1 : 0;
    grass.setTier(q);
    furniture.setTier(q);
    shoreline?.setTier(q);
    urbana?.setTier(q);
    reshade(q);
  };
  farU.value = farShadow(scene, renderer, mobile ? 2048 : 4096);
  // Las hojas son fotos que se abren de fondo: cuando están, se vuelve a calcular la sombra con su silueta.
  photosReady().then(() => {
    const old = farU.value;
    farU.value = farShadow(scene, renderer, mobile ? 2048 : 4096);
    old?.dispose();
    shoreline?.baked();
  });
  setTier(quality);
  let smashed = null;
  const follow = (camera) => {
    camera.getWorldDirection(look);
    const x = camera.position.x + look.x * 15,
      z = camera.position.z + look.z * 15;
    const target = sun.target.position.set(x, height(x, z) + 1, z);
    const a = target.dot(sx),
      b = target.dot(sy);
    target.addScaledVector(sx, Math.round(a / unit) * unit - a);
    target.addScaledVector(sy, Math.round(b / unit) * unit - b);
    sun.position.copy(sun.target.position).addScaledVector(lightDir, 105);
  };
  sun.position.copy(lightDir).multiplyScalar(105);
  return {
    // Vista del menú: dónde se para la cámara en cada mapa.
    view: city ? { x: -26, z: 14, up: 3.4, yaw: -1.12 } : coast ? { x: -168, z: 74, up: 7, yaw: -0.95 } : desert ? { x: -31, z: 9.4, up: 3.1, yaw: -1.22 } : { x: -68, z: 37, up: 4.65, yaw: -0.65 },
    setTier,
    sparse: (on) => furniture.sparse(on),
    lean: (k) => grass.lean(k),
    // Cuánto acerca la lente de la mira: el terreno lejano se afina en la misma medida.
    lupa: (k) => (lupa = k),
    reach: (k) => grass.reach(k),
    shadows(level) {
      if (level === shade) return;
      shade = level;
      setTier(tier);
    },
    pile: (i, n) => shoreline?.pile(i, n),
    sail: (sea, t, dt, p) => shoreline?.sail(sea, t, dt, p),
    sun,
    lightDir,
    glass: furniture.glass,
    crush: furniture.crush,
    // Aplastado por un blindado, y todo de vuelta en pie al empezar otra partida.
    smash(b) {
      smashed ??= b;
      for (const s of b.soft || [b]) structures.smash(s), furniture.smash(s), shoreline?.crush(s);
    },
    mend() {
      smashed = null;
      banners.renew();
      structures.mend(), furniture.mend(), shoreline?.mend();
    },
    flags: banners,
    update(t, dt, camera, points) {
      eye = camera;
      if (smashed && !smashed.fallen) this.mend();
      follow(camera);
      horizon(t, camera.position);
      banners.update(t, dt, camera, points);
      structures(t, camera);
      const zoom = min(3, max(1, 60 / max(12, camera.fov))) * lupa;
      camera.getWorldDirection(look);
      const yaw = Math.atan2(-look.x, -look.z),
        ancho = (360 / PI) * Math.atan(Math.tan((camera.fov * PI) / 360) * camera.aspect);
      (piso || shoreline?.piso)?.update(camera.position, yaw, zoom, ancho);
      grass.piedras(camera.position, yaw, zoom, ancho);
      shoreline?.update(t, dt, camera);
      urbana?.update(t, camera.position);
      furniture.update(t, dt, camera);
      alive(t, dt, camera);
      camera.getWorldDirection(look);
      grass(t, camera.position, Math.atan2(-look.x, -look.z), min(3, max(1, 60 / max(12, camera.fov))));
    },
  };
}
// Sombra de todo lo fijo, vista desde el sol una sola vez: casas, árboles y rocas la proyectan
// también a cientos de metros, donde no llega la sombra que se recalcula en cada cuadro.
function farShadow(scene, renderer, size) {
  const depth = new T.DepthTexture(size, size, size > 2048 ? T.UnsignedIntType : T.UnsignedShortType);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  const rt = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: depth, depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false });
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1600);
  cam.position.copy(lightDir).multiplyScalar(700);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  // Encuadre justo del mapa visto desde el sol.
  const box = new T.Box3(),
    v = new T.Vector3();
  for (const x of [-bounds.x - 4, bounds.x + 4]) for (const z of [-bounds.z - 4, bounds.z + 4]) for (const y of coast ? [-2, 150] : [-6, 34]) box.expandByPoint(v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse));
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 5, far: -box.min.z + 5 });
  cam.updateProjectionMatrix();
  const stage = new T.Scene(),
    plain = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !(o.castShadow || o.userData.farOnly) || !o.userData.fixed) return;
    const cut = o.material.alphaTest > 0,
      m = cut ? new T.MeshBasicMaterial({ map: o.material.map, alphaTest: 0.45, side: T.DoubleSide, colorWrite: false }) : plain;
    let c;
    if (o.isInstancedMesh) {
      c = new T.InstancedMesh(o.geometry, m, o.count);
      c.instanceMatrix = o.instanceMatrix;
    } else c = new T.Mesh(o.geometry, m);
    c.frustumCulled = false;
    c.matrixAutoUpdate = false;
    c.matrix.copy(o.matrixWorld);
    stage.add(c);
  });
  const was = renderer.getRenderTarget(),
    auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(stage, cam);
  renderer.setRenderTarget(was);
  renderer.shadowMap.autoUpdate = auto;
  farM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  return depth;
}
// A single atlas keeps the chapel, farmhouses, utility poles, military
// hardware and windmill in just a handful of spatially batched meshes.
function architecture() {
  // Puertas, ventanas y cajones con letras van en este atlas; el resto usa las capas repetidas.
  const K = matchMedia('(pointer: coarse)').matches ? 1 : 2,
    c = paint(1024 * K),
    rand = seeded(25177);
  c.scale(K, K);
  const box = (s, x, y, w, h) => {
    c.fillStyle = s;
    c.fillRect(x, y, w, h);
  };
  const line = (s, x, y, X, Y, w) => {
    c.strokeStyle = s;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  };
  function planks(bg, step) {
    box(bg, 0, 0, 256, 256);
    for (let x = 0; x < 256; x += step) {
      box('#24160893', x, 0, 2, 256);
      box('#ecd6a953', x + 2, 0, 1, 256);
      box('rgba(18,13,9,' + rand() * 0.2 + ')', x + 3, 0, step - 3, 256);
    }
    for (let j = 0; j < 280; j++)
      box(rand() < 0.5 ? '#2d1a1144' : '#ffd78d20', rand() * 256, rand() * 256, rand() * 1.7, rand() * 90);
  }
  for (let t = 0; t < 16; t++) {
    c.save();
    c.translate((t & 3) * 256, (t >> 2) * 256);
    c.beginPath();
    c.rect(0, 0, 256, 256);
    c.clip();
    box('#ededeb', 0, 0, 256, 256);
    if (t === 1) {
      box('#efe6d3', 0, 0, 256, 256);
      for (let i = 0; i < 630; i++) {
        const y = rand() * 256;
        box('#655b4912', rand() * 256, y, 1 + rand() * 9, rand() * 25);
      }
      const gradient = c.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, '#251a0e77');
      gradient.addColorStop(0.12, '#241b1200');
      gradient.addColorStop(0.77, '#201e1300');
      gradient.addColorStop(1, '#47362695');
      box(gradient, 0, 0, 256, 256);
      // Manchas grandes y suaves de revoque envejecido.
      for (let i = 0; i < 26; i++) {
        const x = rand() * 256,
          y = rand() * 256,
          r = 14 + rand() * 40,
          g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rand() < 0.5 ? '#6e5c3e1c' : '#fff6e214');
        g.addColorStop(1, '#00000000');
        box(g, x - r, y - r, 2 * r, 2 * r);
      }
      // Humedad que sube del suelo, con borde irregular.
      c.fillStyle = '#4a4a3446';
      c.beginPath();
      c.moveTo(0, 256);
      for (let x = 0; x <= 256; x += 8) c.lineTo(x, 214 - 18 * noise(x * 0.05, 3.1) - 9 * rand());
      c.lineTo(256, 256);
      c.fill();
      c.fillStyle = '#3d4a2c2e';
      c.beginPath();
      c.moveTo(0, 256);
      for (let x = 0; x <= 256; x += 6) c.lineTo(x, 236 - 10 * noise(x * 0.09, 7.3) - 5 * rand());
      c.lineTo(256, 256);
      c.fill();
      // Chorreaduras de lluvia bajo el alero.
      for (let i = 0; i < 55; i++) {
        const x = rand() * 256,
          l = 20 + rand() ** 2 * 120,
          g = c.createLinearGradient(0, 10, 0, 10 + l);
        g.addColorStop(0, '#3b2f1f40');
        g.addColorStop(1, '#3b2f1f00');
        box(g, x, 10, 1.5 + rand() * 3, l);
      }
      // Revoque caído que deja ver piedra y ladrillo.
      for (let i = 0; i < 5; i++) {
        const x = 15 + rand() * 220,
          y = 70 + rand() * 160,
          w = 14 + rand() * 26,
          h = 8 + rand() * 16;
        c.save();
        c.beginPath();
        for (let a = 0; a < 12; a++) {
          const q = (a / 12) * tau,
            k = 0.7 + rand() * 0.45;
          c.lineTo(x + cos(q) * w * k, y + sin(q) * h * k);
        }
        c.closePath();
        c.fillStyle = '#7d6a55';
        c.fill();
        c.clip();
        for (let by = y - h; by < y + h; by += 5)
          for (let bx = x - w - ((by / 5) % 2) * 5; bx < x + w; bx += 10)
            box(rand() < 0.5 ? '#9b5a3c' : '#a88f70', bx + 0.6, by + 0.6, 8.8, 3.8);
        c.restore();
        c.strokeStyle = '#fffaf0aa';
        c.lineWidth = 1.2;
        c.stroke();
      }
      // Fisuras finas.
      for (let i = 0; i < 7; i++) {
        let x = rand() * 256,
          y = 30 + rand() * 180;
        c.strokeStyle = '#3e3324a0';
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 8; k++) c.lineTo((x += (rand() - 0.5) * 12), (y += 3 + rand() * 6));
        c.stroke();
      }
    } else if (t === 2 || t === 14) {
      const slate = t === 14;
      box(slate ? '#292c31' : '#583523', 0, 0, 256, 256);
      for (let y = 0; y < 256; y += 16)
        for (let x = 0; x < 256; x += 8) {
          box(slate ? '#5d636a' : '#ae5a38', x, y, 7.5, 14);
          box('#f5cf9b66', x, y, 2.5, 14);
          box('rgba(23,14,8,' + rand() * 0.31 + ')', x, y, 8, 16);
          box('#ffddab73', x, y + 13, 8, 1);
          // Algunas tejas cambiadas (más nuevas o más oscuras).
          const r = rand();
          if (r < 0.05) box(slate ? '#757d85aa' : '#c86b44aa', x, y, 7.5, 14);
          else if (r < 0.1) box('#1c120a55', x, y, 7.5, 14);
        }
      // Musgo y líquenes en manchas, más hacia abajo del techo.
      for (let i = 0; i < 40; i++) {
        const x = rand() * 256,
          y = 60 + rand() ** 0.7 * 196,
          r = 6 + rand() * 18,
          g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, slate ? '#7f8a5277' : '#6d7a3c70');
        g.addColorStop(0.6, slate ? '#7f8a5233' : '#6d7a3c30');
        g.addColorStop(1, '#00000000');
        box(g, x - r, y - r, 2 * r, 2 * r);
      }
      for (let i = 0; i < 160; i++) box(rand() < 0.6 ? '#c9c27c99' : '#e2ddb088', rand() * 256, rand() * 256, 1 + rand() * 2.5, 1 + rand() * 2);
      // Lavado de lluvia: canales verticales levemente más oscuros.
      for (let x = 0; x < 256; x += 8) if (rand() < 0.3) box('#1a100820', x, 0, 8, 256);
    } else if (t === 3) {
      box('#796d5a', 0, 0, 256, 256);
      for (let y = 0; y < 256; y += 37) {
        for (let x = -rand() * 31; x < 256; ) {
          const w = 19 + rand() * 40;
          box('#c1b8a3', x, y, w - 1, 33);
          box('#e9dcc9', x, y, w - 1, 2);
          box('rgba(54,44,30,' + rand() * 0.46 + ')', x, y, w - 1, 33);
          if (rand() < 0.22) box('#56653a55', x + rand() * w * 0.5, y + 20, w * 0.5, 13);
          x += w;
        }
      }
      const moss = c.createLinearGradient(0, 180, 0, 256);
      moss.addColorStop(0, '#3f4d2a00');
      moss.addColorStop(1, '#3f4d2a66');
      box(moss, 0, 180, 256, 76);
    } else if (t === 4 || t === 13) {
      for (let x = 0; x < 256; x += 14) {
        box('#989894', x, 0, 14, 256);
        box('#d9dad2', x + 3, 0, 11, 256);
        box('#fffff7', x + 3, 0, 1, 256);
        box('#6f716c', x + 1, 0, 1, 256);
      }
      if (t === 13) {
        box('#414644', 0, 0, 256, 256);
        for (let y = 0; y < 256; y += 12) {
          box('#686f70', 0, y, 256, 10);
          box('#94978c', 0, y, 256, 2);
        }
      }
      for (let i = 0; i < 100; i++) box('#653c1d40', rand() * 256, rand() * 248, rand() * 2, rand() * 48);
      for (let j of [0, 242]) box('#c2c3bc', 0, j, 256, 14);
      if (t === 4) {
        box('#e3dbc2', 20, 45, 38, 24);
        box('#4e514a', 23, 48, 32, 4);
        box('#e8e6dc', 214, 31, 26, 6);
        box('#e8e6dc', 214, 40, 26, 6);
      }
    } else if (t === 5) planks('#99704f', 12);
    else if (t === 6) {
      box('#423e36', 0, 0, 256, 256);
      for (let x of [1, 202]) {
        box('#536755', x, 0, 53, 255);
        for (let y = 9; y < 249; y += 9) {
          box('#304034', x + 5, y, 43, 6);
          box('#71816b', x + 5, y + 5, 43, 1);
        }
      }
      box('#e9decd', 60, 0, 136, 256);
      for (let x of [68, 133])
        for (let y of [10, 91, 172]) {
          const g = c.createLinearGradient(0, y, 0, y + 74);
          g.addColorStop(0, '#11191d');
          g.addColorStop(1, y > 95 ? '#293435' : '#60757a');
          box(g, x, y, 55, 73);
          box('#141c1b', x, y, 55, 4);
        }
      box('#070f1175', 0, 0, 256, 15);
    } else if (t === 7) {
      planks('#685943', 31);
      box('#29363b', 21, 20, 214, 74);
      for (let x of [74, 124, 174]) box('#968771', x, 20, 6, 74);
      box('#968771', 21, 55, 214, 5);
      box('#38291c', 0, 99, 256, 7);
      box('#a4937b', 0, 106, 256, 4);
      box('#e1bd68', 188, 154, 32, 6);
      box('#312419', 0, 243, 256, 13);
    } else if (t === 8) {
      planks('#7d6350', 16);
      box('#361f11', 125, 0, 7, 256);
      for (let x of [0, 129]) {
        line('#af936e', x, 0, x + 119, 255, 13);
        line('#af936e', x, 255, x + 119, 0, 13);
      }
      for (let y of [7, 229]) box('#b19872', 0, y, 256, 16);
    } else if (t === 9) {
      box('#4d4836', 0, 0, 256, 256);
      for (let j = 0; j < 4; j++)
        for (let i = -1; i < 6; i++) {
          const x = (i + (j % 2) * 0.5) * 48,
            y = j * 64;
          const g = c.createLinearGradient(0, y, 0, y + 64);
          g.addColorStop(0, '#776344');
          g.addColorStop(0.24, '#dfd0a6');
          g.addColorStop(0.83, '#b0a07d');
          g.addColorStop(1, '#635535');
          c.fillStyle = g;
          c.beginPath();
          c.roundRect(x, y + 2, 47, 61, 10);
          c.fill();
          box('#49382363', x + 5, y + 38, 38, 2);
        }
    } else if (t === 10) {
      planks('#8d875d', 35);
      for (let x of [0, 233]) {
        box('#4c5037', x, 0, 24, 256);
        for (let y of [8, 239, 108]) box('#202622', x + 9, y, 7, 7);
      }
      for (let y of [7, 95, 217]) {
        box('#a5a16e', 0, y, 256, 26);
        box('#373a2b', 0, y + 26, 256, 6);
      }
      box('#2b2e25', 89, 51, 78, 19);
      box('#d7ceaa', 142, 147, 69, 38);
      c.fillStyle = '#4d4b3d';
      c.font = 'bold 20px monospace';
      c.fillText('C-72', 150, 174);
      box('#c5b54e', 28, 152, 12, 37);
      box('#c5b54e', 47, 152, 12, 37);
    } else if (t === 11) {
      box('#604b39', 0, 0, 256, 256);
      for (let i = 0; i < 1600; i++) {
        const x = rand() * 256,
          y = rand() * 256;
        line(
          rand() < 0.46 ? '#2d201899' : '#96795a88',
          x,
          y,
          x - 3 + rand() * 6,
          y + rand() * 42,
          rand() * 4,
        );
      }
    } else if (t === 12) {
      box('#c1974e', 0, 0, 256, 256);
      for (let i = 0; i < 3000; i++)
        box(rand() > 0.46 ? '#eed1808f' : '#80511e8f', rand() * 256, rand() * 256, rand() * 2, rand() * 26);
      for (let x of [52, 201]) box('#644c31', x, 0, 2, 256);
    } else if (t === 15) {
      box('#48483d', 0, 0, 256, 256);
      for (let x = -64; x < 320; x += 65) line('#c6a44e', x, -5, x + 45, 262, 27);
    }
    c.restore();
  }
  const side = 1024 * K,
    im = c.getImageData(0, 0, side, side);
  for (let y = 0, k = 0; y < side; y++)
    for (let x = 0; x < side; x++, k += 4) {
      const u =
        (rand() - 0.5) * 26 + (noise((x * 0.23) / K, (y * 0.23) / K) - 0.5) * 18 + (noise((x * 0.04) / K, (y * 0.04) / K) - 0.5) * 26;
      im.data[k] += u;
      im.data[k + 1] += u;
      im.data[k + 2] += u;
    }
  c.putImageData(im, 0, 0);
  const atlas = texture(c);
  atlas.anisotropy = 8;
  return skin(new T.MeshLambertMaterial({ map: atlas, vertexColors: true }), 'casas', (sh) => {
    // aSkin: capa del material (-1: atlas) y altura del piso donde se apoya.
    sh.vertexShader = 'attribute vec2 aSkin;varying vec2 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;');
    sh.fragmentShader =
      `#define TIER ${shadeTier}
varying vec2 vSkin;
` +
      sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PLANAR)
        .replace(
          '#include <map_fragment>',
          `
        vec3 gn=normalize(vWn);
        if(vSkin.x<-.5){
          vec4 at=texture2D(map,vMapUv);diffuseColor*=at;
          #if TIER > 0
            // Relieve sacado del propio dibujo: marcos y vidrios con profundidad.
            float ad=1.-smoothstep(8.,30.,distance(vWp,cameraPosition));
            if(ad>0.){vec2 e=vec2(1./1024.,0.);float g0=dot(at.rgb,vec3(.33));
              vec3 U=abs(gn.y)>.97?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),gn)),V=cross(gn,U);
              surfT=U*(dot(texture2D(map,vMapUv+e.xy).rgb,vec3(.33))-g0)+V*(dot(texture2D(map,vMapUv+e.yx).rgb,vec3(.33))-g0);surfK=ad*1.6;}
          #endif
        }else{
          vec4 pl=planar(vSkin.x,vWp,gn);diffuseColor.rgb*=pl.rgb;
        }
        // Salpicadura de barro y humedad al pie, y techo de sombra bajo las salientes.
        float foot=vWp.y-vSkin.y;
        if(abs(gn.y)<.6)diffuseColor.rgb*=mix(${desert ? 'vec3(.80,.66,.52)' : 'vec3(.62,.60,.50)'},vec3(1.),smoothstep(-.05,.75,foot+.25*sin(vWp.x*1.7+vWp.z*2.3)*sin(vWp.x*.6-vWp.z*.9)));
      `,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP);
  });
}

// Texturas PBR dedicadas (512×512) para pisos interiores de casas CQB:
// variante par -> entablonado de madera envejecida; variante impar -> baldosas terracota.
const floorTexCache = new Map();
function houseFloorMat(variant, fw, fd) {
  const kind = variant % 2 === 0 ? 'wood' : 'tile';
  if (!floorTexCache.has(kind)) {
    const N = 512;
    const albC = document.createElement('canvas');
    const bmpC = document.createElement('canvas');
    const rghC = document.createElement('canvas');
    albC.width = bmpC.width = rghC.width = N;
    albC.height = bmpC.height = rghC.height = N;
    const ac = albC.getContext('2d'),
      bc = bmpC.getContext('2d'),
      rc = rghC.getContext('2d');
    const rnd = seeded(kind === 'wood' ? 88411 : 44917);
    if (kind === 'wood') {
      const rows = 8,
        rh = N / rows;
      ac.fillStyle = '#3b2b1d';
      ac.fillRect(0, 0, N, N);
      bc.fillStyle = '#303030';
      bc.fillRect(0, 0, N, N);
      rc.fillStyle = '#ececec';
      rc.fillRect(0, 0, N, N);
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const offset = Math.floor(rnd() * N);
        const segs = 2;
        const sw = N / segs;
        for (let s = -segs; s <= segs; s++) {
          const x = s * sw + offset;
          const tone = 0.8 + rnd() * 0.34;
          const red = Math.round(138 * tone),
            grn = Math.round(98 * tone),
            blu = Math.round(62 * tone);
          const g = ac.createLinearGradient(x, y, x + sw, y + rh);
          g.addColorStop(0, `rgb(${red - 8},${grn - 6},${blu - 4})`);
          g.addColorStop(0.5, `rgb(${red + 7},${grn + 5},${blu + 3})`);
          g.addColorStop(1, `rgb(${red - 10},${grn - 8},${blu - 6})`);
          ac.fillStyle = g;
          ac.fillRect(x + 2, y + 2, sw - 4, rh - 4);
          // Veta de madera longitudinal con curvas suaves.
          for (let i = 0; i < 28; i++) {
            const gy = y + 3 + rnd() * (rh - 6);
            const alpha = 0.08 + rnd() * 0.14;
            ac.strokeStyle = rnd() > 0.35 ? `rgba(54,32,16,${alpha})` : `rgba(186,144,96,${alpha * 0.7})`;
            ac.lineWidth = 1 + rnd() * 1.6;
            ac.beginPath();
            ac.moveTo(x + 2, gy);
            ac.bezierCurveTo(x + sw * 0.33, gy + (rnd() - 0.5) * 8, x + sw * 0.66, gy + (rnd() - 0.5) * 8, x + sw - 2, gy + (rnd() - 0.5) * 4);
            ac.stroke();
          }
          // Nudo ocasional.
          if (rnd() > 0.55) {
            const kx = x + 28 + rnd() * (sw - 56),
              ky = y + 14 + rnd() * (rh - 28),
              kr = 5 + rnd() * 6;
            ac.fillStyle = 'rgba(48,28,14,0.42)';
            ac.beginPath();
            ac.ellipse(kx, ky, kr * 1.8, kr, (rnd() - 0.5) * 0.3, 0, Math.PI * 2);
            ac.fill();
            bc.fillStyle = 'rgba(70,70,70,0.6)';
            bc.beginPath();
            bc.ellipse(kx, ky, kr * 1.8, kr, 0, 0, Math.PI * 2);
            bc.fill();
          }
          // Relieve y rugosidad por tabla.
          const bVal = Math.round(165 + (rnd() - 0.5) * 32);
          bc.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
          bc.fillRect(x + 2, y + 2, sw - 4, rh - 4);
          const rVal = Math.round(148 + (rnd() - 0.5) * 42);
          rc.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
          rc.fillRect(x + 2, y + 2, sw - 4, rh - 4);
          // Cabezas de clavos en los extremos de cada tabla.
          for (const nx of [x + 9, x + sw - 9]) {
            for (const ny of [y + rh * 0.28, y + rh * 0.72]) {
              ac.fillStyle = 'rgba(32,26,20,0.75)';
              ac.beginPath();
              ac.arc(nx, ny, 2.2, 0, Math.PI * 2);
              ac.fill();
              bc.fillStyle = '#404040';
              bc.beginPath();
              bc.arc(nx, ny, 2.2, 0, Math.PI * 2);
              bc.fill();
            }
          }
        }
      }
      // Polvo y microdesgaste sutil.
      for (let i = 0; i < 1600; i++) {
        const px = rnd() * N,
          py = rnd() * N;
        ac.fillStyle = rnd() > 0.5 ? 'rgba(205,190,162,0.06)' : 'rgba(38,26,16,0.08)';
        ac.fillRect(px, py, 2 + rnd() * 5, 1 + rnd() * 2);
      }
    } else {
      // Baldosas terracota/cerámica con juntas de mortero y variación cálida.
      const grid = 4,
        ts = N / grid;
      ac.fillStyle = '#6f6556';
      ac.fillRect(0, 0, N, N);
      bc.fillStyle = '#383838';
      bc.fillRect(0, 0, N, N);
      rc.fillStyle = '#efefef';
      rc.fillRect(0, 0, N, N);
      for (let r = 0; r < grid; r++) {
        for (let c0 = 0; c0 < grid; c0++) {
          const x = c0 * ts,
            y = r * ts;
          const v0 = 0.86 + rnd() * 0.24;
          const red = Math.round(168 * v0),
            grn = Math.round(118 * v0),
            blu = Math.round(86 * v0);
          const g = ac.createLinearGradient(x, y, x + ts, y + ts);
          g.addColorStop(0, `rgb(${red + 10},${grn + 8},${blu + 6})`);
          g.addColorStop(1, `rgb(${red - 12},${grn - 10},${blu - 8})`);
          ac.fillStyle = g;
          ac.beginPath();
          ac.roundRect(x + 4, y + 4, ts - 8, ts - 8, 5);
          ac.fill();
          // Borde biselado claro/oscuro.
          ac.strokeStyle = 'rgba(235,205,175,0.22)';
          ac.lineWidth = 2;
          ac.strokeRect(x + 5, y + 5, ts - 10, ts - 10);
          const bv = Math.round(182 + (rnd() - 0.5) * 28);
          bc.fillStyle = `rgb(${bv},${bv},${bv})`;
          bc.beginPath();
          bc.roundRect(x + 4, y + 4, ts - 8, ts - 8, 5);
          bc.fill();
          const rv = Math.round(138 + (rnd() - 0.5) * 44);
          rc.fillStyle = `rgb(${rv},${rv},${rv})`;
          rc.beginPath();
          rc.roundRect(x + 4, y + 4, ts - 8, ts - 8, 5);
          rc.fill();
          // Moteado y desgaste mineral.
          for (let i = 0; i < 90; i++) {
            const px = x + 6 + rnd() * (ts - 12),
              py = y + 6 + rnd() * (ts - 12);
            ac.fillStyle = rnd() > 0.45 ? 'rgba(92,58,36,0.12)' : 'rgba(232,216,192,0.11)';
            ac.fillRect(px, py, 2 + rnd() * 6, 2 + rnd() * 6);
          }
        }
      }
    }
    const make = (canvas, srgb) => {
      const t = new T.CanvasTexture(canvas);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      return t;
    };
    floorTexCache.set(kind, {
      map: make(albC, true),
      bumpMap: make(bmpC, false),
      roughnessMap: make(rghC, false),
    });
  }
  const base = floorTexCache.get(kind);
  const rx = max(1, fw / 2.2),
    ry = max(1, fd / 2.2);
  const cloneTex = (t) => {
    const c = t.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };
  return new T.MeshStandardMaterial({
    map: cloneTex(base.map),
    bumpMap: cloneTex(base.bumpMap),
    bumpScale: kind === 'wood' ? 0.018 : 0.022,
    roughnessMap: cloneTex(base.roughnessMap),
    roughness: 1,
    metalness: 0.02,
  });
}

// Static scenery is submitted as indexed faces, with per-face material tile
// coordinates. No JS objects or per-building transforms remain at draw time.
class Tira {
  constructor(Tipo) {
    this.a = new Tipo(6144);
    this.length = 0;
  }
  lugar(n) {
    if (this.length + n <= this.a.length) return;
    const b = new this.a.constructor(Math.ceil(this.a.length * 1.6));
    b.set(this.a);
    this.a = b;
  }
  dos(x, y) {
    this.lugar(2);
    this.a[this.length++] = x;
    this.a[this.length++] = y;
  }
  tres(x, y, z) {
    this.lugar(3);
    this.a[this.length++] = x;
    this.a[this.length++] = y;
    this.a[this.length++] = z;
  }
  // Justo del tamaño que quedó, y se suelta lo que sobró.
  fin() {
    const out = this.a.slice(0, this.length);
    this.a = null;
    return out;
  }
}
function batch(material) {
  // Un sector de El Istmo son 260.000 vértices. En listas comunes ocupaban el triple mientras se armaban, y después
  // cada número iba de a cuatro bytes: el color y el lugar en la lámina entran en dos sin que cambie nada a la vista.
  const pos = new Tira(Float32Array),
    col = new Tira(Uint16Array),
    index = new Tira(Uint32Array),
    uv = new Tira(Int16Array),
    skinA = new Tira(Float32Array),
    crates = [],
    color = new T.Color(),
    lugar = (v) => Math.round(v * 32767),
    tono = (v) => Math.round(Math.min(1, v) * 65535);
  let floorY = 0;
  // Tapas y vigas toman el material del cuerpo en vez de quedar lisas.
  const WHOLE = new Set([1, 3, 5, 9, 16, 17, 18, 22]);
  function face(a, b, c, d, t = 0, tint = 0xffffff) {
    if (t === 0 && tint === 0x513c29) t = 5;
    const i = pos.length / 3,
      l = (t % 4) * 0.25 + 0.004,
      bottom = 0.754 - floor(t / 4) * 0.25;
    color.set(tint);
    pos.tres(a[0], a[1], a[2]), pos.tres(b[0], b[1], b[2]), pos.tres(c[0], c[1], c[2]);
    const U = lugar(l), V = lugar(bottom), W = lugar(bottom + 0.242);
    uv.dos(U, V), uv.dos(lugar(l + 0.242), V), uv.dos(lugar(l + (d ? 0.242 : 0.121)), W);
    const cr = tono(color.r), cg = tono(color.g), cb = tono(color.b), capa = LAYER_OF[t] ?? -1;
    for (let j = 0; j < (d ? 4 : 3); j++) col.tres(cr, cg, cb), skinA.dos(capa, floorY);
    index.tres(i, i + 1, i + 2);
    if (d) {
      pos.tres(d[0], d[1], d[2]);
      uv.dos(U, W);
      index.tres(i, i + 2, i + 3);
    }
  }
  function box(x, y, z, w, h, d, tint, t = 0, top = 0, end = t) {
    if (!top && WHOLE.has(t)) top = t;
    const u = x - w / 2,
      v = x + w / 2,
      j = z - d / 2,
      k = z + d / 2,
      b = y + h;
    crates.push(index.length);
    face([u, y, k], [v, y, k], [v, b, k], [u, b, k], t, tint);
    face([v, y, j], [u, y, j], [u, b, j], [v, b, j], t, tint);
    face([u, y, j], [u, y, k], [u, b, k], [u, b, j], end, tint);
    face([v, y, k], [v, y, j], [v, b, j], [v, b, k], end, tint);
    face([u, b, k], [v, b, k], [v, b, j], [u, b, j], top, tint);
    face([u, y, j], [v, y, j], [v, y, k], [u, y, k], top, tint);
  }
  function rod(a, b, r, R, tint, t = 0, n = 6, cap = false) {
    const v = vec(...a),
      w = vec(...b),
      d = w.clone().sub(v).normalize();
    const u = d
      .clone()
      .cross(abs(d.y) < 0.9 ? vec(0, 1, 0) : vec(0, 0, 1))
      .normalize();
    const z = d.clone().cross(u);
    let A, B;
    for (let i = 0; i <= n; i++) {
      const step = (i * tau) / n,
        delta = u.clone().multiplyScalar(cos(step)).addScaledVector(z, sin(step));
      const C = v.clone().addScaledVector(delta, r).toArray(),
        D = w.clone().addScaledVector(delta, R).toArray();
      if (i) {
        face(A, C, D, B, t, tint);
        if (cap) {
          face(b, B, D, null, t, tint);
          face(a, C, A, null, t, tint);
        }
      }
      A = C;
      B = D;
    }
  }
  function mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos.fin(), 3));
    g.setAttribute('color', enPlaca(new T.BufferAttribute(col.fin(), 3, true)));
    g.setAttribute('uv', enPlaca(new T.BufferAttribute(uv.fin(), 2, true)));
    g.setAttribute('aSkin', enPlaca(new T.BufferAttribute(skinA.fin(), 2)));
    g.setIndex(enPlaca(new T.BufferAttribute(index.fin(), 1)));
    g.computeVertexNormals();
    // Hacia dónde mira cada cara: con dos bytes sobra (un error de dos milésimas de grado).
    const n = g.attributes.normal.array, corta = new Int16Array((n.length / 3) * 4);
    for (let i = 0, k = 0; i < n.length; i += 3, k += 4) (corta[k] = Math.round(n[i] * 32767)), (corta[k + 1] = Math.round(n[i + 1] * 32767)), (corta[k + 2] = Math.round(n[i + 2] * 32767));
    g.setAttribute('normal', enPlaca(new T.BufferAttribute(corta, 4, true)));
    const m = new T.Mesh(g, material);
    m.userData.fixed = true;
    m.userData.crates = crates;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  return { face, box, rod, mesh, base: (y) => (floorY = y) };
}
function buildVillage(scene) {
  const material = architecture(),
    cells = new Map();
  const metal = 0x4d5956,
    wood = 0x513c29,
    trim = 0xdbceb7,
    feld = 0x6a7057,
    red = 0xad4832,
    white = 0xf1f0da;
  const accent = [0x368bcf, 0xdd8829],
    tin = [0x657875, 0x9a523a];
  let rotor, previous;
  for (const o of objects) {
    const { x, y, z, w, d, h, kind, variant: v } = o;
    if (kind === 'tree' || kind === 'rock') continue;
    const u = x - w * 0.5,
      j = z - d * 0.5,
      k = z + d * 0.5,
      a = x + w * 0.5,
      H = y + h;
    const LADO = city ? 38 : 64,
      key = floor((x + bounds.x) / LADO) + 100 * floor((z + bounds.z) / LADO);
    if (!cells.has(key)) cells.set(key, batch(material));
    const { box, rod, face, base } = cells.get(key);
    base(kind === 'villa' ? o.baseY + 0.2 : (o.base ?? min(height(u, j), height(a, k), height(u, k), height(a, j))));
    const beam = (A, B, r = 0.062, color = metal, n = 4) => rod(A, B, r, r, color, 0, n);
    const front = (px, py, pz, fw, fh, t, s = 1, color = 0xffffff) => {
      face(
        [px - fw * s * 0.5, py, pz],
        [px + fw * s * 0.5, py, pz],
        [px + fw * s * 0.5, py + fh, pz],
        [px - fw * s * 0.5, py + fh, pz],
        t,
        color,
      );
    };
    const side = (px, py, pz, fw, fh, t, s = 1, color = 0xffffff) => {
      face(
        [px, py, pz + fw * s * 0.5],
        [px, py, pz - fw * s * 0.5],
        [px, py + fh, pz - fw * s * 0.5],
        [px, py + fh, pz + fw * s * 0.5],
        t,
        color,
      );
    };
    if (kind === 'adobe') {
      for (const p of o.parts) {
        if (pieza(p, { face, box, rod })) continue;
        if (p.m === 24) {
          // Tambor: cilindro con sus dos aros.
          rod([p.x, p.y, p.z], [p.x, p.y + p.h, p.z], p.w / 2, p.w / 2, p.c, 0, 14, true);
          for (const q of [0.02, 0.33, 0.66, 0.97]) rod([p.x, p.y + p.h * q - 0.02, p.z], [p.x, p.y + p.h * q + 0.02, p.z], p.w * 0.525, p.w * 0.525, 0x57534a, 0, 14, true);
        } else if (p.m === 11) {
          // Tronco acostado.
          rod([p.x - p.w / 2, p.y + p.h / 2, p.z], [p.x + p.w / 2, p.y + p.h / 2, p.z], p.h / 2, p.h / 2, p.c, 11, 9, true);
        } else box(p.x, p.y, p.z, p.w, p.h, p.d, p.c || 0xffffff, p.m, p.m === 10 ? 10 : 0);
      }
      continue;
    }
    if (kind === 'house' || kind === 'barn' || kind === 'hangar') {
      const home = kind === 'house',
        barn = kind === 'barn';
      const plaster = home ? [0xf9efde, 0xffc992, 0xe1dfc9, 0xe9bb98][v] : barn ? 0xcda48c : 0x819080;
      const rise = min(2.75, d * (home ? 0.284 : barn ? 0.24 : 0.125)),
        ridge = H + rise;
      const t = home ? 1 : barn ? 5 : 4;
      box(x, y, z, w, h, d, plaster, t);
      box(x, y - 0.1, z, w + 0.09, max(0.3, h - (home ? (h > 6 ? 5.72 : 2.91) : 3.2)), d + 0.09, 0xb6b29f, 3);
      for (const s of [-1, 1]) {
        const px = x + s * w * 0.5,
          pz = z + s * d * 0.5;
        face([px, H, z + s * d * 0.5], [px, H, z - s * d * 0.5], [px, ridge, z], null, t, plaster);
        face(
          [x - s * (w * 0.5 + 0.39), H - 0.1, pz + 0.34 * s],
          [x + s * (w * 0.5 + 0.39), H - 0.1, pz + 0.34 * s],
          [x + s * (w * 0.5 + 0.39), ridge, z],
          [x - s * (w * 0.5 + 0.39), ridge, z],
          home ? 2 : barn ? 14 : 4,
          home ? (v === 1 ? 0xdebda5 : 0xffffff) : 0xb3b4ae,
        );
        // Revés del techo: sin esto, el alero se veía transparente desde abajo.
        face([x + s * (w * 0.5 + 0.39), H - 0.16, pz + 0.34 * s], [x - s * (w * 0.5 + 0.39), H - 0.16, pz + 0.34 * s], [x - s * (w * 0.5 + 0.39), ridge - 0.06, z], [x + s * (w * 0.5 + 0.39), ridge - 0.06, z], home || barn ? 5 : 4, home || barn ? 0x7a5a3c : 0x8d8f8a);
        box(x, H - 0.25, pz + s * 0.315, w + 0.8, 0.16, 0.19, home ? wood : metal);
        for (const q of [-1, 1])
          beam(
            [px + s * 0.37, H - 0.13, z + q * (d * 0.5 + 0.34)],
            [px + s * 0.37, ridge, z],
            0.115,
            home ? wood : metal,
          );
        if (home) {
          const floors = h > 6 ? 2 : 1,
            count = max(3, floor(w / 2.45));
          for (let floor = 0; floor < floors; floor++) {
            const b = H - 2.31 - floor * 2.88;
            for (let l = 0; l < count; l++) {
              const cx = x + w * ((l + 0.5) / count - 0.5);
              if (l === Math.floor(count / 2) && floor === floors - 1) {
                const base = height(cx, pz);
                front(cx, base - 0.21, pz + s * 0.041, 1.32, 2.43, 7, s);
                box(cx, base - 0.15, pz + s * 0.18, 1.59, 0.25, 0.44, trim);
                box(cx, base + 2.17, pz + s * 0.12, 1.6, 0.14, 0.34, trim);
              } else {
                front(cx, b, pz + s * 0.042, 1.75, 1.48, 6, s);
                box(cx, b - 0.08, pz + s * 0.07, 1.5, 0.09, 0.18, trim);
                if ((l * 7 + floor * 3 + floors + Math.round(abs(x))) % 5 < 2) {
                  // Cantero con flores bajo la ventana.
                  box(cx, b - 0.02, pz + s * 0.2, 1.05, 0.17, 0.2, 0x7b4a31, 5);
                  for (const q of [-0.38, -0.13, 0.13, 0.38]) box(cx + q, b + 0.13, pz + s * 0.2, 0.2, 0.15 + 0.06 * abs(q), 0.2, 0x5f7d35, 23);
                  for (const q of [-0.3, 0.02, 0.31]) box(cx + q, b + 0.27, pz + s * 0.23, 0.09, 0.08, 0.09, [0xc8402f, 0xe0b23c, 0xd8d2c2][l % 3]);
                }
              }
            }
            for (let q of [-1, 1]) side(px + s * 0.048, b, z + q * d * 0.223, 1.65, 1.49, 6, s);
          }
          side(px + s * 0.05, H + 0.26, z, 0.82, 0.77, 6, s);
          box(px, H - 0.3, pz, 0.135, 0.32, 0.7, wood);
          beam([px, y, pz], [px, H, pz], 0.082, metal, 5);
        } else {
          side(px + s * 0.055, y, z, d * 0.56, h - 0.3, barn ? 8 : 13, s);
          for (let l of [-1, 0, 1]) front(x + l * w * 0.31, H - 1.53, pz + s * 0.04, 1.98, 0.82, 6, s);
          for (const q of [-1, 1]) box(px, y, z + q * d * 0.5, 0.16, h, 0.16, wood);
          if (!barn) box(px + s * 0.07, H - 0.27, z, 0.13, 0.22, d * 0.83, accent[v]);
        }
      }
      beam([u - 0.4, ridge, z], [a + 0.4, ridge, z], 0.12, home ? 0x995036 : metal, 7);
      if (home) {
        box(x + w * 0.26, ridge - 0.9, z + 0.55, 0.72, 2.02, 0.69, 0xd3bca0, 3);
        box(x + w * 0.26, ridge + 1.15, z + 0.55, 0.91, 0.17, 0.82, 0x7a5848);
      }
    } else if (kind === 'villa') {
      const plaster = o.plaster,
        hw = w * 0.5,
        hd = d * 0.5,
        rise = min(2.75, d * 0.284),
        ridge = H + rise;
      for (const p of o.parts) {
        if (p.m !== 'baranda' && pieza(p, { face, box, rod })) continue;
        if (p.m === 'baranda') {
          // Pasamanos con balaustres torneados.
          const long = p.w > p.d,
            L = max(p.w, p.d),
            n = Math.round(L / 0.17);
          const at = (q, yy) => [p.x + (long ? q : 0), p.y + yy, p.z + (long ? 0 : q)];
          rod(at(-L / 2, p.h), at(L / 2, p.h), 0.038, 0.038, p.c, 5, 8, true);
          rod(at(-L / 2, 0.09), at(L / 2, 0.09), 0.026, 0.026, p.c, 5, 6);
          for (let i = 0; i <= n; i++) {
            const q = -L / 2 + (i * L) / n,
              thick = i === 0 || i === n;
            rod(at(q, 0), at(q, p.h * 0.45), thick ? 0.045 : 0.014, thick ? 0.045 : 0.024, p.c, 5, 6);
            rod(at(q, p.h * 0.45), at(q, p.h + (thick ? 0.06 : 0)), thick ? 0.045 : 0.024, thick ? 0.03 : 0.012, p.c, 5, 6);
          }
        } else box(p.x, p.y, p.z, p.w, p.h, p.d, p.c, p.m);
      }
      // Techo a dos aguas: tejas, aleros, tímpanos, cumbrera, canaletas y chimenea.
      for (const s of [-1, 1]) {
        const px = x + s * hw,
          pz = z + s * hd;
        face([px, H, z + s * hd], [px, H, z - s * hd], [px, ridge, z], null, 1, plaster);
        const roof = (dy, t, c) =>
          face([x - s * (hw + 0.39), H - 0.1 + dy, pz + 0.34 * s], [x + s * (hw + 0.39), H - 0.1 + dy, pz + 0.34 * s], [x + s * (hw + 0.39), ridge + dy, z], [x - s * (hw + 0.39), ridge + dy, z], t, c);
        roof(0, 2, v === 1 ? 0xdebda5 : 0xffffff);
        // Revés del alero, de madera.
        face([x + s * (hw + 0.39), H - 0.17, pz + 0.34 * s], [x - s * (hw + 0.39), H - 0.17, pz + 0.34 * s], [x - s * (hw + 0.39), ridge - 0.07, z], [x + s * (hw + 0.39), ridge - 0.07, z], 5, 0x7a5a3c);
        rod([u - 0.4, H - 0.15, pz + s * 0.4], [a + 0.4, H - 0.15, pz + s * 0.4], 0.075, 0.075, metal, 0, 8, true);
        rod([px - s * 0.12, H - 0.15, pz + s * 0.4], [px - s * 0.12, H - 0.6, pz + s * 0.07], 0.045, 0.045, metal, 0, 7);
        rod([px - s * 0.12, H - 0.6, pz + s * 0.07], [px - s * 0.12, o.baseY + 0.25, pz + s * 0.07], 0.045, 0.045, metal, 0, 7);
        for (let q = 0; q < Math.floor(w / 0.9); q++) {
          const rx = u + 0.45 + q * 0.9;
          rod([rx, H - 0.2, pz + s * 0.33], [rx, H + 0.02, pz - s * 0.2], 0.05, 0.05, wood, 5, 5, true);
        }
        for (const q of [-1, 1]) beam([px + s * 0.37, H - 0.13, z + q * (hd + 0.34)], [px + s * 0.37, ridge, z], 0.09, wood, 7);
        // Ojo de buey en el tímpano.
        for (let i = 0; i < 12; i++) {
          const q = (i / 12) * tau,
            q2 = ((i + 1) / 12) * tau;
          beam([px + s * 0.05, H + 0.75 + 0.33 * sin(q), z + 0.33 * cos(q)], [px + s * 0.05, H + 0.75 + 0.33 * sin(q2), z + 0.33 * cos(q2)], 0.05, trim, 6);
          face([px + s * 0.03, H + 0.75, z], [px + s * 0.03, H + 0.75 + 0.31 * sin(q), z + 0.31 * cos(q) ], [px + s * 0.03, H + 0.75 + 0.31 * sin(q2), z + 0.31 * cos(q2)], null, 0, 0x27343a);
          face([px + s * 0.03, H + 0.75, z], [px + s * 0.03, H + 0.75 + 0.31 * sin(q2), z + 0.31 * cos(q2) ], [px + s * 0.03, H + 0.75 + 0.31 * sin(q), z + 0.31 * cos(q)], null, 0, 0x27343a);
        }
      }
      for (let i = 0; i < Math.ceil((w + 0.8) / 0.42); i++) rod([u - 0.4 + i * 0.42, ridge + 0.01, z], [min(a + 0.4, u - 0.4 + (i + 1) * 0.42 + 0.03), ridge + 0.03, z], 0.13, 0.115, 0xa8563c, 2, 8, true);
      box(x + w * 0.26, ridge - 0.9, z + 0.55, 0.72, 2.02, 0.69, 0xd3bca0, 3);
      box(x + w * 0.26, ridge + 1.15, z + 0.55, 0.91, 0.17, 0.82, 0x7a5848);
      for (const q of [-0.17, 0.17]) rod([x + w * 0.26 + q, ridge + 1.3, z + 0.55], [x + w * 0.26 + q, ridge + 1.62, z + 0.55], 0.11, 0.095, 0xa8563c, 0, 9, true);
      // Banda más oscura al pie, por la humedad.
    } else if (kind === 'wall' || kind === 'bags' || kind === 'concrete') {
      const length = max(w, d),
        vertical = d > w;
      const bag = kind === 'bags',
        stone = kind === 'wall';
      const n = Math.ceil(length / (bag ? 3.42 : 4.4)),
        span = length / n;
      for (let a = 0; a < n; a++) {
        const dx = span * (a + 0.5) - length / 2,
          X = x + (vertical ? 0 : dx),
          Z = z + (vertical ? dx : 0);
        const hi = H + 0.14 * (height(X, Z) - height(x, z));
        if (kind === 'concrete') {
          // Barrera vial: pie ancho, talón curvo y lomo angosto.
          const prof = [[0.45, 0], [0.45, 0.1], [0.4, 0.2], [0.25, 0.36], [0.19, 0.5], [0.135, 0.94], [0.1, 1]],
            top = hi - y,
            P = (e, k, q) => (vertical ? [X + e * prof[k][0], y + prof[k][1] * top, Z + q * span * 0.496] : [X + q * span * 0.496, y + prof[k][1] * top, Z + e * prof[k][0]]);
          for (const e of [-1, 1])
            for (let k = 0; k < prof.length - 1; k++) {
              const q = (vertical ? -e : e);
              face(P(e, k, -q), P(e, k, q), P(e, k + 1, q), P(e, k + 1, -q), 17, 0xb4b5ae);
              for (const f of [-1, 1]) face(P(vertical ? -f : f, k, f), P(vertical ? f : -f, k, f), P(vertical ? f : -f, k + 1, f), P(vertical ? -f : f, k + 1, f), 17, 0xa9aaa3);
            }
          face(P(vertical ? -1 : 1, 6, -1), P(vertical ? -1 : 1, 6, 1), P(vertical ? 1 : -1, 6, 1), P(vertical ? 1 : -1, 6, -1), 17, 0xc2c3bb);
          continue;
        }
        const core = bag ? 0.09 : 0; // las bolsas sueltas (props.js) envuelven este cuerpo
        box(
          X,
          y,
          Z,
          vertical ? w - core * 2 : span - (n === 1 ? core * 2 : 0),
          hi - y - core,
          vertical ? span - (n === 1 ? core * 2 : 0) : d - core * 2,
          stone ? (desert ? 0xe2bd8f : 0xddd6bf) : bag ? 0xf3e2c8 : 0xb4b5ae,
          bag ? 9 : stone ? (desert ? 16 : 3) : 17,
          bag ? 9 : 0,
        );
        if (!bag)
          box(
            X,
            hi - 0.055,
            Z,
            vertical ? w + 0.07 : span,
            0.11,
            vertical ? span : d + 0.07,
            stone ? (desert ? 0xc9a57c : 0xb9af9d) : 0x757967,
            stone ? (desert ? 16 : 3) : 15,
          );
      }
    } else if (kind === 'container') {
      box(x, y, z, w, h, d, tin[v], 4, 4);
      for (let i of [-1, 1])
        for (let q of [-1, 1]) {
          box(x + (i * w) / 2, y, z + (q * d) / 2, 0.13, h, 0.13, metal);
          box(x + i * w * 0.5, y, z + q * 0.57, 0.077, h, 0.07, 0xc5b99e);
        }
      box(x, H - 0.04, z, w + 0.07, 0.13, d + 0.07, tin[v], 0, 4);
    } else if (kind === 'silo') {
      rod([x, y, z], [x, H, z], w * 0.5, w * 0.5, 0xcacbc0, 4, 16, true);
      rod([x, H, z], [x, H + 1.35, z], w * 0.54, 0.23, 0x606964, 0, 16);
      for (let i = 1; i < 5; i++)
        rod([x, y + (h * i) / 5, z], [x, y + (h * i) / 5 + 0.06, z], w * 0.51, w * 0.51, metal, 0, 14);
    } else if (kind === 'hay') {
      rod([u, H - w * 0.5, z], [a, H - w * 0.5, z], w * 0.5, w * 0.5, 0xcfc3a4, 12, 22, true);
    } else if (kind === 'tower') {
      const level = H - 2.27;
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) {
          const X = x + s * w * 0.45,
            Z = z + q * d * 0.45;
          box(X, y, Z, 0.22, h, 0.22, wood);
          beam([X, y, Z], [X, level, 2 * z - Z], 0.104, feld);
          beam([X, y, Z], [2 * x - X, level, Z], 0.104, feld);
        }
      }
      box(x, level, z, w, 1.06, d, feld, 4);
      box(x, level + 0.86, z, w + 0.07, 0.13, d + 0.07, accent[v]);
      box(x, H, z, w + 0.92, 0.17, d + 0.92, feld, 4);
      box(x, y, z, w * 0.29, level - y, d * 0.29, feld, 4);
    } else if (kind === 'mill') {
      // Hueco: pared redonda con sus vanos, escalera de caracol, piso alto y balcón (medidas en map.js).
      const M = MILL,
        S = tau / M.n,
        U = y + M.floor,
        R = (Y) => M.foot + ((M.neck - M.foot) * (Y - y)) / h,
        P = (r, j, Y) => [x + r * cos(j * S), Y, z + r * sin(j * S)],
        frame = 0x5a4029,
        stone = 0xb6b29f;
      // Tramo de pared entre dos alturas, por afuera, por adentro o los dos cantos.
      const skin = (j, a, b, out, t, tint, k = 1) => {
        const r = out ? R : (Y) => R(Y) - M.wall,
          [p, q] = out ? [j + k, j] : [j, j + k];
        face(P(r(a), p, a), P(r(a), q, a), P(r(b), q, b), P(r(b), p, b), t, tint);
      };
      const lip = (j0, j1, Y, up, tint, r0 = R(Y) - M.wall, r1 = R(Y)) => {
        for (let j = j0; j < j1; j++) up ? face(P(r0, j, Y), P(r0, j + 1, Y), P(r1, j + 1, Y), P(r1, j, Y), 5, tint) : face(P(r1, j, Y), P(r1, j + 1, Y), P(r0, j + 1, Y), P(r0, j, Y), 5, tint);
      };
      const cheek = (j, a, b, s) => {
        const A = P(R(a) - M.wall, j, a), B = P(R(a), j, a), C = P(R(b), j, b), D = P(R(b) - M.wall, j, b);
        s > 0 ? face(A, B, C, D, 1, white) : face(B, A, D, C, 1, white);
      };
      for (const [y0, y1, holes, t] of [[y, U, [M.door, ...M.low], 1], [U, y + M.roof, [M.exit, ...M.high], 1]]) {
        for (let j = 0; j < M.n; j++) {
          const o = millOpen(holes, j),
            bands = o ? [[y0, y0 + o.y0], [y0 + o.y1, y1]] : [[y0, y1]];
          for (const [a, b] of bands) if (b - a > 0.01) skin(j, a, b, true, t, white), skin(j, a, b, false, t, 0xe9e0cc);
        }
        for (const o of holes) {
          const [a, b] = [o.at - o.half, o.at + o.half],
            Y0 = y0 + o.y0,
            Y1 = y0 + o.y1;
          cheek(a, Y0, Y1, 1), cheek(b, Y0, Y1, -1);
          lip(a, b, Y1, false, white);
          if (o.y0) lip(a, b, Y0, true, stone);
          // Marco de madera por afuera y por adentro.
          for (const off of [0.03, -M.wall - 0.03]) {
            const r = (Y) => R(Y) + off;
            for (const j of [a, b]) beam(P(r(Y0), j, Y0 - 0.05), P(r(Y1), j, Y1 + 0.05), 0.12, frame, 5);
            for (const Y of o.y0 ? [Y0, Y1] : [Y1]) for (let j = a; j < b; j++) beam(P(r(Y), j, Y), P(r(Y), j + 1, Y), 0.13, frame, 5);
          }
        }
      }
      // Zócalo de piedra, cordones y la parte de arriba, ciega.
      const zoc = (j) => millOpen([M.door], j);
      for (let j = 0; j < M.n; j++) {
        const c = P(4.33, j, 0), d2 = P(4.33, j + 1, 0), Y1 = y + (zoc(j) ? 0 : 0.55), i0 = P(R(y) - 0.02, j, 0), i1 = P(R(y) - 0.02, j + 1, 0);
        face([d2[0], o.base, d2[2]], [c[0], o.base, c[2]], [c[0], Y1, c[2]], [d2[0], Y1, d2[2]], 3, stone);
        face([i0[0], Y1, i0[2]], [i1[0], Y1, i1[2]], [d2[0], Y1, d2[2]], [c[0], Y1, c[2]], 3, stone);
        const cut = (v) => [v[0], y, v[2]];
        face(cut([x, 0, z]), cut(P(3.8, j + 1, 0)), cut(P(3.8, j, 0)), undefined, 5, 0xa67c54);
        // Cielo raso.
        face([x, y + M.roof - 0.02, z], P(R(y + M.roof) - 0.2, j, y + M.roof - 0.02), P(R(y + M.roof) - 0.2, j + 1, y + M.roof - 0.02), undefined, 5, 0x8d6a48);
        skin(j, y + M.roof, H, true, 1, white);
        if (!millOpen([M.exit], j)) beam(P(R(U) + 0.03, j, U - 0.12), P(R(U) + 0.03, j + 1, U - 0.12), 0.2, stone, 3);
        // Piso alto: tablas arriba, vigas a la vista abajo, con el hueco de la escalera.
        const inner = millHole(j + 0.5) ? M.stair[0] : R(U) - 0.2;
        face([x, U, z], P(inner, j + 1, U), P(inner, j, U), undefined, 5, 0xb98f62);
        face([x, U - M.slab, z], P(inner, j, U - M.slab), P(inner, j + 1, U - M.slab), undefined, 5, 0x7d5d3e);
        if (inner < 3) {
          face(P(inner, j + 1, U - M.slab), P(inner, j, U - M.slab), P(inner, j, U), P(inner, j + 1, U), 5, frame);
          if (j % 2 === 0) beam(P(inner - 0.12, j, U), P(inner - 0.12, j, U + 0.95), 0.07, frame, 5);
          beam(P(inner - 0.12, j, U + 0.95), P(inner - 0.12, j + 1, U + 0.95), 0.09, 0x6d4f35, 5);
        }
      }
      {
        const e = M.first - (M.steps - 1) * M.turn;
        for (const q of [e, e + M.well * M.turn]) {
          const g = Math.round(q);
          face(P(M.stair[0], g, U - M.slab), P(R(U) - 0.2, g, U - M.slab), P(R(U) - 0.2, g, U), P(M.stair[0], g, U), 5, frame), face(P(R(U) - 0.2, g, U - M.slab), P(M.stair[0], g, U - M.slab), P(M.stair[0], g, U), P(R(U) - 0.2, g, U), 5, frame);
        }
        const g = e + M.well * M.turn + 0.5;
        for (const r of [2.1, 2.7, 3.25]) beam(P(r, g, U), P(r, g, U + 0.95), 0.08, frame, 5);
        beam(P(2.1, g, U + 0.95), P(R(U) - 0.3, g, U + 0.95), 0.09, 0x6d4f35, 5);
      }
      // Escalones: cuñas de tabla gruesa empotradas en la pared, con su pasamanos.
      for (let i = 0; i < M.steps - 1; i++) {
        const a = M.first - (i - 0.53) * M.turn,
          c = M.first - (i + 0.53) * M.turn,
          Y = y + (i + 1) * M.rise,
          [r0, r1] = [M.stair[0], R(Y) - 0.2],
          tint = i % 2 ? 0xa67c54 : 0xb0865c,
          m = (a + c) / 2,
          slab = (p, q) => {
            face(P(r0, q, Y), P(r0, p, Y), P(r1, p, Y), P(r1, q, Y), 5, tint), face(P(r0, p, Y - 0.12), P(r0, q, Y - 0.12), P(r1, q, Y - 0.12), P(r1, p, Y - 0.12), 5, 0x6d4f35);
            face(P(r0, q, Y - 0.12), P(r0, p, Y - 0.12), P(r0, p, Y), P(r0, q, Y), 5, tint);
          };
        slab(a, m), slab(m, c);
        face(P(r0, a, Y - 0.12), P(r1, a, Y - 0.12), P(r1, a, Y), P(r0, a, Y), 5, 0x8a6342);
        face(P(r1, c, Y - 0.12), P(r0, c, Y - 0.12), P(r0, c, Y), P(r1, c, Y), 5, 0x8a6342);
        beam(P(r0 + 0.05, m, Y - 0.1), P(r0 + 0.05, m, Y + 0.9), 0.06, frame, 5);
        if (i) beam(P(r0 + 0.05, m, Y + 0.9), P(r0 + 0.05, m + M.turn, Y + 0.9 - M.rise), 0.075, 0x6d4f35, 5);
      }
      // Eje del mecanismo, que baja por el centro del piso alto.
      rod([x, U, z], [x, y + M.roof, z], 0.16, 0.16, frame, 5, 10);
      // Balcón: tablas, ménsulas y pretil macizo de tablones con su pasamanos.
      const B0 = M.exit.at - M.balcony, B1 = M.exit.at + M.balcony, L = M.ledge;
      for (let j = B0; j < B1; j++) {
        const r0 = R(U) - M.wall;
        face(P(r0, j, U), P(r0, j + 1, U), P(L, j + 1, U), P(L, j, U), 5, 0xb98f62);
        face(P(r0, j + 1, U - 0.16), P(r0, j, U - 0.16), P(L, j, U - 0.16), P(L, j + 1, U - 0.16), 5, 0x6d4f35);
        const wood2 = j % 2 ? 0x8a6342 : 0x7d5b3c, top = U + M.rail - 0.05;
        face(P(L, j + 1, U - 0.16), P(L, j, U - 0.16), P(L, j, top), P(L, j + 1, top), 5, wood2);
        face(P(L - 0.09, j, U), P(L - 0.09, j + 1, U), P(L - 0.09, j + 1, top), P(L - 0.09, j, top), 5, wood2);
        beam(P(L - 0.045, j, top), P(L - 0.045, j + 1, top), 0.15, frame, 5);
      }
      for (const [j, s] of [[B0, 1], [B1, -1]]) {
        const top = U + M.rail - 0.05, a = P(R(U) - 0.1, j, 0), c = P(L, j, 0), at = (v, Y) => [v[0], Y, v[2]];
        for (const f of [0, 1]) (f ? face(at(c, U - 0.16), at(a, U - 0.16), at(a, top), at(c, top), 5, 0x7d5b3c) : face(at(a, U - 0.16), at(c, U - 0.16), at(c, top), at(a, top), 5, 0x7d5b3c));
        beam(at(a, top), at(c, top), 0.15, frame, 5);
      }
      for (const j of [B0 + 0.6, M.exit.at - 2, M.exit.at + 2, B1 - 0.6]) {
        beam(P(R(U) - 0.1, j, U - 0.2), P(L, j, U - 0.2), 0.17, frame, 5);
        beam(P(R(U - 1.35), j, U - 1.35), P(L - 0.35, j, U - 0.22), 0.14, frame, 5);
      }
      rod([x, H, z], [x, H + 3.36, z], 3.35, 0.09, 0x805039, 0, 30);
      rod([x, H - 0.82, z], [x, H - 0.43, z], 3.12, 3.12, wood, 0, 30);
      const blades = batch(material),
        axis = PI * 0.32;
      beam([x, H - 0.71, z], [x + 4.4 * sin(axis), H - 0.71, z + 4.4 * cos(axis)], 0.37, wood, 10);
      for (let i = 0; i < 4; i++) {
        const s = sin((i * PI) / 2),
          c = cos((i * PI) / 2);
        const p = (j, k) => [j * c - k * s, j * s + k * c, 0.01];
        blades.rod(p(0.0, 0), p(8.22, 0), 0.17, 0.098, wood, 0, 6);
        blades.face(p(2, 0), p(8.02, 0), p(8.02, 1.24), p(2, 0.88), 1, 0xe1d5b7);
        blades.face(p(2, 0.88), p(8.02, 1.24), p(8.02, 0), p(2, 0), 1, 0xe1d5b7);
        blades.rod(p(2, 0.88), p(8.1, 1.24), 0.052, 0.057, wood, 0, 4);
        for (let l = 2; l <= 8; l += 0.75)
          blades.rod(p(l, -0.11), p(l, 0.9 + l * 0.06), 0.043, 0.043, wood, 0, 4);
      }
      rotor = blades.mesh();
      rotor.position.set(x + 4.28 * sin(axis), H - 0.71, z + 4.28 * cos(axis));
      rotor.rotation.y = axis;
      scene.add(rotor);
    } else if (kind === 'steeple') {
      box(x, y, z, w, h, d, desert ? 0xe0b98a : 0xe3d2b3, desert ? 16 : 1);
      box(x, H, z, w + 0.47, 0.35, d + 0.47, trim);
      box(x, H - 4.2, z, w + 0.27, 0.36, d + 0.27, trim);
      for (const s of [-1, 1]) {
        front(x, H - 3.29, z + s * (d * 0.5 + 0.038), 2.45, 2.63, 6, s);
        side(x + s * (w * 0.5 + 0.038), H - 3.29, z, 2.45, 2.63, 6, s);
      }
      rod([x, H + 0.3, z], [x, H + 7.9, z], 3.38, 0.14, 0xc9cfd2, 14, 8);
      beam([x, H + 7.65, z], [x, H + 9, z], 0.095);
    } else if (kind === 'radio' || kind === 'mast') {
      if (kind === 'radio') {
        box(x, y, z, w, 3.7, d, feld, 4);
        for (let j = 0; j < 8; j++) {
          const p = y + (j * h) / 8,
            q = p + h / 8;
          const f = (s, r) => [x + s * (1.94 - j * 0.187), p, z + r * (1.94 - j * 0.187)];
          const g = (s, r) => [x + s * (1.94 - (j + 1) * 0.187), q, z + r * (1.94 - (j + 1) * 0.187)];
          const shade = j % 2 ? white : red;
          for (const s of [-1, 1])
            for (const r of [-1, 1]) {
              beam(f(s, r), g(s, r), 0.104, shade, 5);
              beam(f(s, r), g(s, -r), 0.058, shade);
              beam(f(s, r), g(-s, r), 0.058, shade);
              if (s === 1) beam(g(s, r), g(-s, r), 0.089, shade);
              if (r === 1) beam(g(s, r), g(s, -r), 0.089, shade);
            }
        }
        for (const s of [-1, 1]) {
          const Y = H - 9 + s * 3;
          rod([x, Y, z], [x + 2.3 * s, Y + 0.48, z], 0.23, 1.28, white, 0, 16, true);
          beam([x, Y, z], [x + 3.1 * s, Y + 0.73, z], 0.11, metal);
        }
      }
      beam([x, y, z], [x, H + 2.5, z], 0.127, metal, 7);
      box(x, H + 2.32, z, 0.41, 0.53, 0.41, red);
      if (kind === 'mast') box(x, H - 1.13, z, 0.37, 1.26, 0.37, accent[v]);
    } else if (kind === 'pole') {
      rod([x, y, z], [x, H, z], 0.19, 0.115, 0x8d7a64, 5, 9);
      box(x, H - 0.54, z, 0.16, 0.18, 2.08, wood);
      for (const s of [-1, 1]) {
        box(x, H - 0.37, z + s * 0.83, 0.19, 0.34, 0.18, metal);
        if (previous && Math.hypot(previous.x - x, previous.z - z) < 75) {
          let last = [x, H, z + s * 0.83];
          for (let i = 1; i <= 7; i++) {
            const t = i / 7,
              b = [
                mix(x, previous.x, t),
                mix(H, previous.y + previous.h, t) - sin(t * PI) * 1.08,
                mix(z, previous.z, t) + s * 0.83,
              ];
            beam(last, b, 0.017, 0x292628, 3);
            last = b;
          }
        }
      }
      previous = o;
    }
  }
  // La cara de afuera proyecta la sombra: así no se cuela sol entre la pared y el techo.
  material.shadowSide = T.DoubleSide;
  const meshes = [...cells.values()].map((b) => b.mesh());
  for (const m of meshes) scene.add(m), m.geometry.computeBoundingBox();
  // En el istmo y en el celular: de lejos cada manzana se dibuja solo con sus caras grandes.
  const pocket = matchMedia('(pointer: coarse)').matches,
    least = coast ? 1.5 : 0.5;
  const blocks = !coast && !pocket ? [] : meshes.map((m) => {
    const g = m.geometry,
      a = g.attributes.position.array,
      ix = g.index.array,
      big = [],
      crates = new Set(m.userData.crates),
      // Superficie doble del triángulo que arranca en i.
      area = (i) => {
        const [p, q, r] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3],
          ux = a[q] - a[p], uy = a[q + 1] - a[p + 1], uz = a[q + 2] - a[p + 2], vx = a[r] - a[p], vy = a[r + 1] - a[p + 1], vz = a[r + 2] - a[p + 2];
        return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      },
      put = (i) => big.push(ix[i], ix[i + 1], ix[i + 2]),
      // Postes, cables, antenas y torres se recortan contra el cielo: quedan siempre.
      tall = (i) => !coast && a[ix[i] * 3 + 1] - height(a[ix[i] * 3], a[ix[i] * 3 + 2]) > 6.4;
    // Una caja (un escalón, una viga, un zócalo) queda entera o se va entera: quitarle caras sueltas
    // la dejaba hueca y se veía a través. Dos versiones: a media distancia sin lo chico, y de lejos solo el bulto.
    g.computeBoundingSphere();
    const [lite, bulk] = [least, 2.4].map((k) => {
      big.length = 0;
      for (let i = 0; i < ix.length; ) {
        if (crates.has(i)) {
          const faces = [0, 12, 24].map((k) => area(i + k)).sort((x, y) => y - x);
          if (faces[0] > k || (k === least && tall(i))) for (let k = 0; k < 36; k += 3) put(i + k);
          i += 36;
        } else {
          if (area(i) > k || tall(i)) put(i);
          i += 3;
        }
      }
      const out = new T.BufferGeometry();
      for (const n in g.attributes) out.setAttribute(n, g.attributes[n]);
      out.setIndex(enPlaca(new T.BufferAttribute(new Uint32Array(big), 1)));
      out.boundingSphere = g.boundingSphere;
      out.boundingBox = g.boundingBox;
      return out;
    });
    return { m, full: g, lite, bulk, c: g.boundingSphere.center, r: g.boundingSphere.radius };
  });
  const run = (t, cam) => {
    for (const b of blocks) {
      const zoom = max(1, 60 / max(12, cam.fov)),
        d = (Math.hypot(b.c.x - cam.position.x, b.c.z - cam.position.z) - b.r * 0.7) / zoom;
      b.m.geometry = tier > 1 ? (d > 150 ? b.lite : b.full) : d > 105 ? b.bulk : d > 38 ? b.lite : b.full;
    }
    if (rotor) rotor.rotation.z = 0.53 + t * 0.136;
  };
  // Lo que pasó por abajo de un blindado: sus vértices bajan al ras del suelo, desparramados.
  const undo = [];
  run.smash = (b) => {
    const x0 = b.x - b.w / 2 - 0.2,
      x1 = b.x + b.w / 2 + 0.2,
      z0 = b.z - b.d / 2 - 0.2,
      z1 = b.z + b.d / 2 + 0.2;
    for (const m of meshes) {
      const q = m.geometry.boundingBox;
      if (q.min.x > x1 || q.max.x < x0 || q.min.z > z1 || q.max.z < z0) continue;
      const at = m.geometry.attributes.position,
        a = at.array;
      let hit = false;
      for (let i = 0; i < a.length; i += 3) {
        const x = a[i],
          y = a[i + 1],
          z = a[i + 2];
        if (x < x0 || x > x1 || z < z0 || z > z1 || y < b.y - 0.4 || y > b.y + b.h + 0.75) continue;
        const g = height(x, z),
          r = sin(x * 91.7 + y * 47.3 + z * 63.1);
        undo.push([at, i, x, y, z]);
        a[i] = x + 0.17 * r;
        a[i + 2] = z + 0.17 * sin(r * 71);
        a[i + 1] = g + 0.03 + max(0, y - g) * (0.1 + 0.07 * r);
        hit = true;
      }
      if (hit) at.needsUpdate = true;
    }
  };
  run.mend = () => {
    for (const [at, i, x, y, z] of undo) (at.array[i] = x), (at.array[i + 1] = y), (at.array[i + 2] = z), (at.needsUpdate = true);
    undo.length = 0;
  };
  return run;
}
// Branch hierarchies are painted once, then reused as cutout crowns. Distinct
// twigs, shadow clusters and sunlit leaves survive the silhouette at midrange.
function leaves(kind, seed = 0) {
  const c = paint(512),
    rnd = seeded(19571 + kind * 718 + seed);
  const palette =
    kind === 1
      ? ['#142722', '#192d25', '#243c2b', '#2b4837', '#39553c', '#496745', '#607749', '#748954', '#91a564']
      : ['#202c1b', '#26381e', '#384621', '#43552a', '#54672a', '#6b752e', '#808b38', '#9b9c45', '#bdb359'];
  function stroke(x, y, X, Y, w, s) {
    c.strokeStyle = s;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function cluster(x, y, r, v) {
    const shade = (d) => palette[max(0, min(8, floor(v + d)))];
    c.fillStyle = shade(-1.7);
    c.beginPath();
    c.ellipse(x, y, r * 0.84, r * 0.63, 0, 0, tau);
    c.fill();
    for (let i = 0; i < 51; i++) {
      let a = rnd() * tau,
        d = r * sqrt(rnd()) * 1.44,
        dx = cos(a) * d,
        dy = sin(a) * d * 0.76;
      const k = 1.2 + rnd() * r * 0.256;
      c.fillStyle = shade((rnd() - 0.6) * 4 - (dy / r) * 2.35);
      c.beginPath();
      c.ellipse(x + dx, y + dy, k * 0.88, k * 0.62, a, 0, tau);
      c.fill();
    }
  }
  if (kind === 1) {
    // Spruce. The lower whorls splay downwards, the tip grows vertically.
    stroke(256, 512, 257, 14, 8, '#403627');
    for (let i = 88; i >= 0; i--) {
      const a = i / 88,
        j = 14 + a * 419,
        s = i % 2 ? -1 : 1,
        r = (5 + a ** 0.75 * 205) * (0.45 + rnd() * 0.56);
      const count = 4 + floor(r / 14);
      let X = 256,
        Y = j;
      for (let q = 0; q <= count; q++) {
        const p = q / count,
          x = 256 + s * r * p,
          y = j + (a * 84 - 15) * p - p * p * 17;
        stroke(X, Y, x, y, 4 * (1 - p) + 1, '#2f3623');
        cluster(x, y, 4 + rnd() * 6 + a * 7, 1.9 + p * 2.7 + rnd() * 1.7);
        const l = (rnd() * 24 + 8) * (1 - 0.5 * p) * (0.41 + a * 0.87);
        for (let b = 0; b < 9; b++) {
          const u = rnd() * 6;
          stroke(
            x + u,
            y,
            x + s * l * 0.5 + u * 2,
            y - l * rnd(),
            1.5 + rnd() * 2,
            palette[floor(rnd() * 4 + 2 + p * 1.5)],
          );
        }
        X = x;
        Y = y;
      }
    }
  } else {
    const shrub = kind === 3,
      slender = kind === 2;
    const nodes = [];
    if (!shrub) stroke(256, 512, 253, 93, slender ? 16 : 9, '#4d4233');
    const forks = [];
    for (let i = -3; i <= 3; i++) {
      const y = 409 - rnd() * 69,
        x = 256 + i * (shrub ? 35 : 19);
      stroke(256, 461 - rnd() * 36, x, y, 8 + rnd() * 4, '#4e3d28');
      stroke(x, y, x + i * 22, y - 98, 5, '#413420');
      forks.push([x, y]);
    }
    for (let i = 0; i < (shrub || slender ? 124 : 96); i++) {
      let a = rnd() * tau,
        r = sqrt(rnd());
      let x = 256 + sin(a) * r * 188,
        y = (shrub ? 301 : 207) + cos(a) * r * (shrub ? 167 : 151);
      if (seed && !shrub) y += 39 * sin(x * 0.019);
      if (slender) {
        y = 40 + r * 409;
        x = 256 + (rnd() * 2 - 1) * (26 + 189 * sin((PI * y) / 552)) * min(1, y / 185);
      }
      const [bx, by] = forks[min(6, max(0, floor((x - 41) / 61)))];
      const sx = mix(bx, x, 0.49),
        sy = mix(by, y, 0.6) + rnd() * 21;
      stroke(bx, by, sx, sy, 2.2 + rnd() * 3, '#443726');
      stroke(sx, sy, x, y, 1.2 + rnd() * 2, '#4f432c');
      nodes.push({ x, y, r: 13 + rnd() * 24 });
    }
    for (let i = 0; i < nodes.length; i++) {
      const { x, y, r } = nodes[i];
      const v = 1.54 + rnd() * 2.25 + (1 - y / 512) * 2.1 + (x / 512) * 0.52;
      for (let j = 0; j < 6; j++) {
        const a = rnd() * tau,
          rr = r * rnd(),
          dy = rr * sin(a);
        cluster(x + rr * cos(a), y + dy, r * (0.34 + rnd() * 0.38), v - (dy / r) * 1.34);
      }
    }
  }
  return texture(c);
}
// Mata de pasto: las hojas salen de un centro angosto y se abren, cada una desde su altura, así el
// pie no dibuja una raya contra el suelo.
function tuftTexture() {
  const S = 512,
    c = paint(S),
    rnd = seeded(847);
  const blades = Array.from({ length: 210 }, (_, i) => {
    const side = rnd() + rnd() - 1;
    return { i, side, base: S / 2 + side * 118 + (rnd() - 0.5) * 60, lean: side * 150 + (rnd() - 0.5) * 110, l: 90 + rnd() ** 1.4 * 380 * (1 - 0.42 * abs(side)), up: rnd() * rnd() * 26 };
  }).sort((p, q) => q.l - p.l);
  for (const { base: x, lean, l, up } of blades) {
    const y0 = S - up,
      tip = x + lean * (l / 420),
      y1 = max(10, y0 - l),
      mx = x + (tip - x) * 0.3,
      my = y0 - l * 0.62,
      w = 3 + rnd() * 3.4,
      green = rnd() < 0.55,
      g = c.createLinearGradient(x, y0, tip, y1);
    g.addColorStop(0, '#55562a');
    g.addColorStop(0.25, green ? '#55702b' : '#6f7034');
    g.addColorStop(0.6, green ? '#6d8a35' : rnd() > 0.3 ? '#8a8b40' : '#a6924c');
    g.addColorStop(1, green ? '#9bb052' : rnd() > 0.23 ? '#bdb968' : '#cdbd7e');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - w * 0.35, y0);
    c.quadraticCurveTo(mx - w * 0.8, my, tip, y1);
    c.quadraticCurveTo(mx + w * 0.8, my, x + w * 0.35, y0);
    c.fill();
    // Nervadura: media hoja a la sombra.
    c.fillStyle = 'rgba(30,38,10,.28)';
    c.beginPath();
    c.moveTo(x, y0);
    c.quadraticCurveTo(mx, my, tip, y1);
    c.quadraticCurveTo(mx + w * 0.8, my, x + w * 0.35, y0);
    c.fill();
    if (l > 330 && rnd() < 0.4) {
      c.fillStyle = rnd() < 0.5 ? '#bba36a' : '#a99a62';
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.ellipse(tip - (tip - x) * 0.012 * k + (k % 2 ? 2 : -2), y1 + k * 5, 1.8, 4.6, k % 2 ? 0.4 : -0.4, 0, tau);
        c.fill();
      }
    }
  }
  return texture(c);
}
// Flores silvestres: tallos finos con cabezas blancas, amarillas, lilas y alguna amapola.
function flowerTexture() {
  const c = paint(256),
    rnd = seeded(5521),
    heads = ['#e9e4d2', '#e2dcc4', '#e9e4d2', '#d4b845', '#c9a93a', '#9488b4', '#b4513a'];
  for (let i = 0; i < 34; i++) {
    const x = 30 + rnd() * 196,
      l = 70 + rnd() * 150,
      dx = (x - 128) * 0.25 + 20 * (rnd() - 0.5);
    c.strokeStyle = rnd() < 0.5 ? '#5d7330' : '#4b6128';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, 256);
    c.quadraticCurveTo(x + dx * 0.3, 256 - l * 0.6, x + dx, 256 - l);
    c.stroke();
    for (let k = 0; k < 2; k++) {
      c.fillStyle = '#56702d';
      c.beginPath();
      c.ellipse(x + dx * 0.2 + (k ? 6 : -6), 256 - l * (0.25 + k * 0.2), 7, 2.2, k ? -0.6 : 0.6, 0, tau);
      c.fill();
    }
    const col = heads[floor(rnd() * heads.length)],
      r = col === '#b4513a' ? 5.5 : 3 + rnd() * 2.5,
      hx = x + dx,
      hy = 256 - l;
    c.fillStyle = col;
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * tau;
      c.beginPath();
      c.ellipse(hx + cos(a) * r * 0.6, hy + sin(a) * r * 0.45, r * 0.55, r * 0.38, a, 0, tau);
      c.fill();
    }
    c.fillStyle = col === '#b4513a' ? '#2a1d14' : '#c99a2a';
    c.beginPath();
    c.arc(hx, hy, r * 0.28, 0, tau);
    c.fill();
  }
  return texture(c);
}
function cards(count, spread = false) {
  const p = [],
    uv = [],
    ind = [],
    colors = [];
  for (let i = 0; i < count; i++) {
    const a = (PI * i) / count,
      x = 0.5 * cos(a),
      z = 0.5 * sin(a),
      j = i * 4;
    const u = spread ? 0.29 * (i % 2 ? -1 : 1) : 0;
    if (spread === 'fan') {
      const b = (2 * PI * i) / count + 0.3,
        c = cos(b),
        s = sin(b);
      // Nace casi del centro (lo) y se abre hacia afuera (hi).
      const at = (w, d, y) => p.push(w * -s + d * c, y, w * c + d * s);
      at(-0.46, 0.05, 0), at(0.46, 0.05, 0), at(0.52, 0.4, 0.94), at(-0.52, 0.4, 0.94);
    } else p.push(-x, 0, -z, x, 0, z, x - u * z, 1, z + u * x, -x - u * z, 1, -z + u * x);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    ind.push(j, j + 1, j + 2, j, j + 2, j + 3);
    colors.push(0.74, 0.74, 0.68, 0.74, 0.74, 0.68, 1.23, 1.22, 1.13, 1.23, 1.22, 1.13);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(ind);
  g.computeVertexNormals();
  return g;
}
function plants(tex, time, sway = 0, span = { value: 9999 }) {
  const m = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.405, side: T.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal=normalize(normal*.18 + mat3(viewMatrix)*vec3(0.,1.,0.));
    `,
    );
    if (sway) {
      // Copas que se mecen con el viento: más arriba, más movimiento; cada árbol con su fase.
      s.uniforms.tuftTime = time;
      s.vertexShader =
        'uniform float tuftTime;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float ph=dot(instanceMatrix[3].xz,vec2(.13,.21));
        float gust=.6+.4*sin(tuftTime*.37+instanceMatrix[3].x*.02);
        float hy=transformed.y*transformed.y;
        transformed.x+=${sway.toFixed(3)}*hy*gust*sin(tuftTime*1.13+ph);
        transformed.z+=${(sway * 0.6).toFixed(3)}*hy*gust*sin(tuftTime*.91+ph*1.7);
        transformed.xz+=.006*transformed.y*sin(tuftTime*4.3+position.x*9.+position.z*7.+ph);
      `,
        );
    }
    if (!time || sway) {
      // Suppress the narrow, edge-on slivers of a crown when the camera
      // looks directly along one of its cards.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
        diffuseColor.a*=smoothstep(.015,.27,abs(dot(normalize(vNormal),normalize(vViewPosition))));
        #include <alphatest_fragment>
      `,
      );
    } else if (!sway) {
      s.uniforms.tuftTime = time;
      s.uniforms.span = span;
      s.vertexShader =
        'uniform float tuftTime;uniform float span;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec2 delta=instanceMatrix[3].xz-cameraPosition.xz;
        transformed.y*=1.-smoothstep(span*.58,span,length(delta));
        transformed.x+=.061*transformed.y*sin(tuftTime*1.7+dot(instanceMatrix[3].xz,vec2(.61,.44)));
      `,
        );
    }
  };
  m.customProgramCacheKey = () => (sway ? 'leaf' + sway : time ? 'grass' : 'leaf');
  return time && !sway ? m : skin(m, 'hoja');
}
// Troncos y rocas: el mismo material repetido desde los tres ejes, con relieve de cerca.
function triplanar(mat, name, layer, scale, gain) {
  return skin(mat, name, (sh) => {
    sh.fragmentShader =
      `#define TIER ${shadeTier}
      vec3 surfT=vec3(0.);float surfK=0.;
      // Solo se leen los lados que se notan.
      vec4 tri(vec3 p,vec3 w){vec4 c=vec4(0.);
        if(w.x>0.)c+=texture(surf,vec3(p.zy,${layer}.))*w.x;
        if(w.y>0.)c+=texture(surf,vec3(p.xz,${layer}.))*w.y;
        if(w.z>0.)c+=texture(surf,vec3(p.xy,${layer}.))*w.z;return c;}
      ` +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 gn=normalize(vWn),bw=gn*gn;bw*=bw*abs(gn);bw/=bw.x+bw.y+bw.z;bw=max(bw-${shadeTier < 1 ? '.3' : '.03'},0.);bw/=bw.x+bw.y+bw.z;
        vec3 tp=vWp/${scale.toFixed(2)};
        ${name === 'tronco' && !desert ? 'tp.y*=.3;' : ''}
        vec4 tc=tri(tp,bw);vec4 tw=tri(tp*.27+.3,bw);
        diffuseColor.rgb*=surfLin(tc.rgb)*mix(.6,1.5,tw.r)*mix(.6,1.12,tc.a)*${gain.toFixed(2)};
        ${name === 'roca' ? 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*' + (desert ? 'vec3(1.12,1.02,.9)' : 'vec3(.82,.95,.62)') + ',smoothstep(.55,.95,gn.y));' : ''}
        #if TIER > 0
          float near=1.-smoothstep(10.,34.,distance(vWp,cameraPosition));
          if(near>0.){float e=.004;float dx=tri(tp+vec3(e,0.,0.),bw).a-tc.a,dy=tri(tp+vec3(0.,e,0.),bw).a-tc.a,dz=tri(tp+vec3(0.,0.,e),bw).a-tc.a;surfT=vec3(dx,dy,dz);surfT-=gn*dot(gn,surfT);surfK=near*3.2;}
        #endif
      `,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP);
  });
}
function frondTexture() {
  const c = paint(256, 512),
    rnd = seeded(771);
  for (let i = 0; i < 74; i++) {
    const y = 508 - i * 6.7,
      t = i / 74,
      l = 124 * sin(PI * min(1, 0.16 + t * 0.86)) ** 0.7;
    for (const s of [-1, 1]) {
      const dry = rnd() < 0.09;
      c.strokeStyle = dry ? '#a58d4e' : ['#53602f', '#636f38', '#737c45', '#48542c'][(rnd() * 4) | 0];
      c.lineWidth = 4.6 - t * 1.6;
      c.beginPath();
      c.moveTo(128, y);
      c.quadraticCurveTo(128 + s * l * 0.55, y - 16 - rnd() * 6, 128 + s * l * (0.9 + rnd() * 0.1), y - 40 - rnd() * 14);
      c.stroke();
    }
  }
  c.strokeStyle = '#9a8a4c';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(128, 512);
  c.lineTo(128, 14);
  c.stroke();
  return texture(c);
}
// Plantas de las casas, en baldes de 16 m: adentro no crece pasto.
const floors = new Map();
for (const f of inside)
  for (let i = floor((f.x - f.w / 2 - 1) / 16); i <= floor((f.x + f.w / 2 + 1) / 16); i++)
    for (let j = floor((f.z - f.d / 2 - 1) / 16); j <= floor((f.z + f.d / 2 + 1) / 16); j++) {
      const k = i * 1000 + j;
      if (!floors.has(k)) floors.set(k, []);
      floors.get(k).push(f);
    }
const indoors = (x, z, pad = 0.25) => floors.get(floor(x / 16) * 1000 + floor(z / 16))?.some((f) => abs(f.x - x) < f.w / 2 + pad && abs(f.z - z) < f.d / 2 + pad);
function vegetation(scene, mobile) {
  const rnd = seeded(1948),
    dummy = new T.Object3D(),
    tint = new T.Color(),
    groups = [[], [], [], [], [], [], []];
  const forest = groups[4];
  function instance(inst, i, x, y, z, w, h, d, a = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  const geoTrunk = trunk(desert, mobile ? 9 : 13);
  const TRUNK = desert ? 0.9 : 0.59;
  const trees = coast ? [] : objects.filter((o) => o.kind === 'tree');
  const slim = trunk(desert, mobile ? 6 : 5),
    palito = trunk(desert, 4, 3), // el de más lejos: a cien metros un tronco tiene tres puntos de ancho
    trunkMat = triplanar(new T.MeshLambertMaterial(), 'tronco', 9, desert ? 0.62 : 1.5, desert ? 2.0 : 1.7),
    SECT = mobile ? 190 : 137, // en el celular pesan más los dibujos que los puntos
    sectors = [];
  // Troncos por sector: de lejos llevan menos lados.
  const sectorOf = (t) => floor((t.x + bounds.x) / SECT) + 10 * floor((t.z + bounds.z) / SECT),
    sizes = new Map(),
    stems = new Map();
  for (const t of trees) sizes.set(sectorOf(t), (sizes.get(sectorOf(t)) || 0) + 1);
  for (const [k, n] of sizes) {
    const m = new T.InstancedMesh(geoTrunk, trunkMat, n);
    m.count = 0;
    m.castShadow = m.receiveShadow = m.userData.fixed = true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    stems.set(k, m);
    scene.add(m);
  }
  const treeRecs = [];
  trees.forEach((o, i) => {
    const { x, z, y, w, h, variant: k } = o;
    const own = stems.get(sectorOf(o)),
      at = own.count++;
    instance(own, at, x, y - 0.2, z, w, h * TRUNK, w, o.phase * 3);
    const gk = k === 4 ? 0 : k === 0 && i % 2 ? 5 : k;
    const solid = solids.find((s) => s.kind === 'tree' && abs(s.x - x) < 0.01 && abs(s.z - z) < 0.01);
    const rec = { x, z, y, w, h, k: gk, trunk: own, ti: at, ci: groups[gk].length, ry: o.phase * 3, solid, fall: 0, stand: null, cw: 0, stem: 0, cry: 0 };
    groups[gk].push(rec);
    treeRecs.push(rec);
  });
  for (const m of stems.values()) {
    m.computeBoundingSphere();
    sectors.push({ stand: m, full: geoTrunk, sparse: slim, small: false, far: null, liso: mobile, palito });
  }
  // A belt of forest on the unplayable slopes, without extra colliders.
  if (!desert && !coast) for (let i = 0; i < (city ? 700 : 1500); i++) {
    let x = rnd() * 880 - 440,
      z = (rnd() > 0.5 ? 1 : -1) * ((city ? 250 : bounds.z) + 38 * rnd());
    if (i % 3 === 0) {
      x = (rnd() > 0.5 ? 1 : -1) * ((city ? 360 : bounds.x) + 2 + rnd() * 31);
      z = rnd() * 630 - 315;
    }
    forest.push({ x, z, h: 8 + rnd() * 13, y: height(x, z) - 2.4 });
  }
  for (let i = 0; i < (coast ? 0 : desert ? 1000 : 1300); i++) {
    const x = rnd() * 816 - 408,
      z = rnd() * 572 - 286;
    if (
      roadDistance(x, z) < 3.8 ||
      indoors(x, z, 0.9) ||
      bases.concat(points, vehicles).some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 60)
    )
      continue;
    if (desert && (Math.hypot(x * 0.8, z * 1.25) < 70 ? solids.some((b) => abs(b.x - x) < b.w / 2 + 0.7 && abs(b.z - z) < b.d / 2 + 0.7) || rnd() < 0.62 : rnd() < 0.3)) continue;
    const h = (0.54 + rnd() ** 2 * 1.37) * (desert ? 0.62 : 1);
    groups[3].push({ x, z, h, y: height(x, z) - 0.15 });
    if (i % 3 === 0) {
      for (let k = 0; k < 3; k++) {
        const a = x + rnd() * 5.5,
          b = z + rnd() * 4;
        if (roadDistance(a, b) > 3.4 && !indoors(a, b, 0.9))
          groups[3].push({ x: a, z: b, h: h * (0.6 + rnd() * 0.42), y: height(a, b) - 0.15 });
      }
    }
  }
  if (!coast) for (const b of bushes) groups[6].push({ x: b.x, z: b.z, h: b.h * 1.12 * FLAT_TRIM[1], r: b.r * FLAT_TRIM[0], y: b.y - 0.12, bush: b });
  const time = { value: 0 };
  // De cerca, tres abanicos volcados hacia afuera: mirada desde arriba la mata se ve redonda y no como una cruz.
  const fan = cards(3, 'fan');
  const low = cards(2),
    dense = mobile ? 0.6 : 1,
    bark = triplanar(new T.MeshLambertMaterial(), 'tronco', 9, 1.5, 1.7);
  // Copas: dos de hoja ancha (roble y uno más claro), pino, ciprés y arbusto; el cinturón lejano
  // de bosque sigue siendo dos tarjetas cruzadas.
  const crowns = [];
  // Las hojas de más se van de a una entre estas distancias, y los arbustos chicos se achican antes de irse.
  const ralea = { value: new T.Vector4(22, 50, 1, 0.6) },
    encoge = { value: new T.Vector2(120, 205) };
  const kinds = {
    0: () => (desert ? [palm(4127, dense), frondTexture()] : [broadCrown(31, dense), leafPhoto('copa', () => broadleaf(92, 5))]),
    1: () => [pineCrown(12, dense), leafPhoto('pino', needles)],
    2: () => [cypressCrown(44, dense), leafPhoto('cipres', scales)],
    3: () => [shrub(7, mobile ? 0.8 : 0.9), leafPhoto(desert ? 'seco' : 'matorral', () => broadleaf(desert ? 66 : 84, 18)), desert ? 0xffffff : 0xdcd4dc],
    6: () => [thicket(5, mobile ? 0.6 : 1), leafPhoto(desert ? 'seco' : 'matorral', () => broadleaf(desert ? 66 : 84, 18)), desert ? 0xffffff : 0xdcd4dc],
    5: () => [broadCrown(87, dense, 1.05, 0.85), leafPhoto('copa', () => broadleaf(92, 5)), 0xf6ecc4],
  };
  // Se reparten en sectores: lo que queda fuera de cuadro no se dibuja y lo lejano lleva menos hojas.
  for (const [k, whole] of groups.entries()) {
    if (!whole.length) continue;
    const palms = desert && k === 0;
    const [shape, tex, color] = kinds[k]?.() || [{ leaves: low }, leafPhoto('pino_lejos', () => leaves(1))];
    // Árboles y arbustos cercanos se mecen; el cinturón lejano de bosque queda quieto (más barato).
    const mat = k === 4 ? plants(tex, time) : skin(foliage(tex, time, palms ? 0.02 : [0.035, 0.022, 0.035, 0.05, 0, 0.035, 0.012][k], color), 'copa');
    if (k === 6) rustling(mat, time, false);
    if (shape.wood || k === 3 || k === 6) {
      rankLeaves(shape.leaves);
      thinning(mat, k === 3 ? { ralea, encoge } : { ralea });
    }
    const thinned = shape.wood || k === 3 || k === 6,
      sparse = thinned ? new T.BufferGeometry() : null;
    if (thinned) {
      for (const n in shape.leaves.attributes) sparse.setAttribute(n, shape.leaves.attributes[n]);
      sparse.setIndex(shape.leaves.index);
      crowns.push([shape.leaves, sparse]);
    }
    const bySector = new Map();
    for (const tree of whole) {
      const key = k === 4 ? floor((tree.x + 500) / 300) + 10 * floor((tree.z + 400) / 300) : floor((tree.x + bounds.x) / SECT) + 10 * floor((tree.z + bounds.z) / SECT);
      if (!bySector.has(key)) bySector.set(key, []);
      bySector.get(key).push(tree);
    }
    for (const group of bySector.values()) {
      const stand = new T.InstancedMesh(shape.leaves, mat, group.length);
      if (k < 3 || k === 5) stand.instanceMatrix.setUsage(T.DynamicDrawUsage);
      let limbs = null;
      if (shape.wood) {
        // Las ramas comparten la matriz de la copa: caen y se hunden con ella.
        limbs = new T.InstancedMesh(shape.wood, bark, group.length);
        limbs.instanceMatrix = stand.instanceMatrix;
        limbs.castShadow = !mobile;
        limbs.receiveShadow = limbs.userData.fixed = true;
        scene.add(limbs);
      }
      group.forEach((tree, i) => {
        const { x, z, y, h } = tree;
        const w = tree.r ? tree.r * 2.3 :
          (palms ? 0.72 : [1.055, 0.51, 0.266, 1.53, 0.62, 1.18][k]) * h * (0.83 + tree.x * 0.00017 + 0.14 * sin(z * 0.85));
        const stem = (palms ? 0.86 : [0.185, 0.055, 0.098, 0, 0, 0.12, 0][k]) * h;
        const cry = rnd() * tau;
        instance(stand, i, x, y + stem, z, w, h - stem, w, cry);
        if (tree.solid !== undefined) {
          tree.stand = stand;
          tree.ci = i;
          tree.cw = w;
          tree.stem = stem;
          tree.cry = cry;
        }
        const shade = rnd() * 0.24 + 0.79;
        tint.setRGB(shade * (0.86 + rnd() * 0.24), shade, shade * (0.78 + rnd() * 0.24));
        if (desert && k === 3) tint.setRGB(shade * 1.5, shade * 1.22, shade * 0.86);
        stand.setColorAt(i, tint);
        // El de cerca (matas.js) sale con el mismo giro y el mismo tono.
        if (tree.bush) (tree.bush.cry = cry), (tree.bush.tint = tint.toArray());
      });
      stand.userData.fixed = k < 3 || k > 4;
      stand.castShadow = k < 3 || k > 4;
      stand.receiveShadow = k !== 4;
      stand.renderOrder = 2;
      stand.computeBoundingSphere();
      if (limbs) limbs.boundingSphere = stand.boundingSphere;
      scene.add(stand);
      if (palms && shape.leaves.userData.half) {
        if (!shape.leaves.userData.ligera) {
          const l = (shape.leaves.userData.ligera = new T.BufferGeometry());
          for (const n in shape.leaves.attributes) l.setAttribute(n, shape.leaves.attributes[n]);
          l.setIndex(shape.leaves.userData.half);
        }
        sectors.push({ stand, full: shape.leaves, sparse: shape.leaves.userData.ligera, small: 0, far: null, liso: mobile });
      }
      if (thinned) sectors.push({ stand, limbs, full: shape.leaves, sparse, small: k === 3 ? 210 : k === 6 ? 460 : 0, far: null });
    }
  }
  // Piedras: cerca, la misma forma con la que se choca; de lejos, una de 28 caras (stone.js); las que quedan atrás o miden
  // menos de un par de píxeles no se mandan. La de la sombra fija va entera y no se dibuja.
  const stones = objects.filter((o) => o.kind === 'rock'),
    corte = (v) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    },
    piel = triplanar(new T.MeshLambertMaterial(), 'roca', 17, 2.6, desert ? 1.45 : 1.0),
    boulder = corte(stoneVertices),
    rock = new T.InstancedMesh(boulder, piel, stones.length),
    piedras = [boulder, corte(stoneFar)].map((g) => {
      const m = new T.InstancedMesh(g, piel, stones.length);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.name = 'piedras';
      scene.add(m);
      return m;
    });
  piedras[0].castShadow = true;
  stones.forEach(({ x, y, z, w, h, d, phase }, i) => {
    instance(rock, i, x, y + h * 0.27, z, w * 0.53, h, d * 0.55, phase * 0.93 - 0.46);
    desert ? tint.setRGB(0.92, 0.6, 0.4).multiplyScalar(0.62 + phase * 0.45) : tint.setScalar(0.55 + phase * 0.36);
    rock.setColorAt(i, tint);
  });
  if (stones.length) for (const m of piedras) m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(stones.length * 3), 3).setUsage(T.DynamicDrawUsage);
  rock.castShadow = rock.userData.fixed = true;
  rock.visible = false;
  scene.add(rock);
  const mirada = { x: 1e9, z: 0, yaw: 9, zoom: 0, abre: 0 };
  const elegirPiedras = (p, yaw, zoom, abre) => {
    const giro = Math.atan2(sin(yaw - mirada.yaw), cos(yaw - mirada.yaw));
    if (Math.hypot(p.x - mirada.x, p.z - mirada.z) < 4 && abs(giro) < 0.2 && abs(zoom - mirada.zoom) < 0.2 && abs(abre - mirada.abre) < 12) return;
    Object.assign(mirada, { x: p.x, z: p.z, yaw, zoom, abre });
    const n = [0, 0],
      dx = -sin(yaw),
      dz = -cos(yaw),
      borde = cos(min(PI, (abre * PI) / 360 + 0.32));
    stones.forEach((s, i) => {
      const x = s.x - p.x,
        z = s.z - p.z,
        d = Math.hypot(x, z),
        size = max(s.w, s.h, s.d);
      if (d > 60 && x * dx + z * dz < borde * d - size) return;
      if (d > size * 520 * zoom) return;
      const k = d > max(60, size * 72 * zoom) ? 1 : 0,
        m = piedras[k],
        q = n[k]++;
      m.instanceMatrix.array.set(rock.instanceMatrix.array.subarray(i * 16, i * 16 + 16), q * 16);
      m.instanceColor.array.set(rock.instanceColor.array.subarray(i * 3, i * 3 + 3), q * 3);
    });
    piedras.forEach((m, k) => {
      m.count = n[k];
      m.visible = n[k] > 0;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    });
  };

  // ---------- Pasto ----------
  const meadow = { skin },
    soil = { time, land: soilMap, half: coast ? new T.Vector2(HALF, HALF) : new T.Vector2(X, Z) },
    blades = leafPhoto('pasto', tuftTexture);
  // ¿Crece pasto acá? gap: medio ancho de la mata, para no meterla en una casa ni en el camino.
  const grows = (x, z, seed, gap) => {
    if (indoors(x, z) || (gap && (indoors(x + gap, z) || indoors(x - gap, z) || indoors(x, z + gap) || indoors(x, z - gap)))) return false;
    if (coast && height(x, z) < waterAt(x, z) + (waterAt(x, z) ? 0.7 : 2.3) + field[seed ^ 77]) return false;
    // El lote de una obra está pisado: tierra pelada, con el borde comido.
    if (coast && enLote(x, z, gap * 0.8 + field[seed ^ 77] * 0.9)) return false;
    const dist = roadDistance(x, z);
    if (dist < 2.93 + gap * 0.6) return false;
    if (coast ? (abs(x) > 700 && bases.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 3000)) || (abs(x) < 215 && dist < 5) : abs(z) < 55 && (abs(x) > bases[1].x - 23 || abs(x) < 149))
      if (coast || bases.some((b) => (b.x - x) ** 2 + z * z < 152) || vehicles.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 43) || points.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 68)) return false;
    return true;
  };
  // En la quebrada solo hay matas secas, salteadas y en manchones fuera de las calles.
  const dry = (x, z, seed) => noise(x * 0.09 + 3, z * 0.09) >= 0.6 && field[seed ^ 2731] >= 0.62 && laneDistance(x, z) >= 3.4;
  const seedOf = (i, j) => (i & 255) + 256 * (j & 255);
  const TUFT = 0.69;
  function tuft(i, j, M, o, C, q) {
    const seed = seedOf(i, j),
      x = (i + field[seed]) * TUFT,
      z = (j + field[seed ^ 4111]) * TUFT;
    if ((desert && !dry(x, z, seed)) || !grows(x, z, seed, 0)) return false;
    const a = field[seed ^ 14562],
      b = field[seed ^ 39339],
      w = (0.67 + b * 0.83) * 1.22;
    plant(M, o, x, height(x, z) - 0.02, z, w, (0.22 + 0.37 * a + 0.29 * noise(x * 0.26, z * 0.26)) * 1.06, b * 13, height, true); // acostada: en pendiente, si no, media mata queda bajo tierra y se ve el corte recto
    // Matas más verdes donde el prado es húmedo, más secas en las lomas.
    const wet = smooth((noise(x * 0.011 + 31, z * 0.011 - 7) - 0.45) * 3);
    if (desert) (C[q] = 1.2 + a * 0.25), (C[q + 1] = 1.02 + a * 0.2), (C[q + 2] = 0.74 + b * 0.16);
    else (C[q] = (0.68 + a * 0.41) * (1 - 0.22 * wet)), (C[q + 1] = (0.75 + a * 0.37) * (1 + 0.05 * wet)), (C[q + 2] = (0.69 + b * 0.44) * (1 - 0.25 * wet));
    return true;
  }
  // Las de más lejos: anchas, acostadas sobre la pendiente.
  const clump = (step, wide, tall) => (i, j, M, o, C, q) => {
    const seed = seedOf(i, j),
      x = (i + field[seed ^ 911]) * step,
      z = (j + field[seed ^ 5333]) * step,
      b = field[seed ^ 39339],
      a = field[seed ^ 14562],
      w = wide * (0.78 + 0.5 * b);
    if (!grows(x, z, seed, w * 0.45)) return false;
    plant(M, o, x, height(x, z) - 0.07, z, w, tall * (0.62 + 0.5 * a + 0.4 * noise(x * 0.26, z * 0.26)), b * 13, height, true);
    const k = 0.84 + a * 0.32;
    C[q] = C[q + 1] = C[q + 2] = k;
    return true;
  };
  const grassRings = [
    new Ring(scene, fan, grassMaterial(meadow, blades, { ...soil, fan: true }), mobile ? 60 : 88, TUFT, tuft),
    // En la quebrada, las mismas matas de una de cada dos celdas: de cerca no cambia nada.
    desert
      ? new Ring(scene, fan, grassMaterial(meadow, blades, { ...soil, fan: true }), mobile ? 72 : 112, TUFT * 2, (i, j, ...k) => tuft(i * 2, j * 2, ...k))
      : new Ring(scene, low, grassMaterial(meadow, blades, { ...soil, wind: 0.05 }), mobile ? 64 : 92, 1.75, clump(1.75, 2.5, 0.5)),
    desert ? null : new Ring(scene, low, grassMaterial(meadow, blades, { ...soil, wind: 0.04 }), mobile ? 52 : 92, 4.4, clump(4.4, 6.2, 0.56)),
    // Manchones de flores en algunas zonas del prado.
    desert
      ? null
      : new Ring(scene, low, grassMaterial(meadow, flowerTexture(), { ...soil, wind: 0.055 }), mobile ? 28 : 44, 1.38, (i, j, M, o, C, q) => {
          const seed = seedOf(i, j),
            x = (i + field[seed ^ 31]) * 1.38,
            z = (j + field[seed ^ 8111]) * 1.38;
          if (noise(x * 0.07 - 5, z * 0.07 + 9) <= 0.66 || roadDistance(x, z) <= 4.5 || !grows(x, z, seed, 0.2)) return false;
          const f = 0.28 + field[seed ^ 913] * 0.22,
            b = field[seed ^ 39339];
          plant(M, o, x, height(x, z) - 0.05, z, f * 1.1, f, b * 9, height, false);
          C[q] = C[q + 1] = C[q + 2] = 0.9 + b * 0.2;
          return true;
        }),
  ];
  // Las flores no toman el color del suelo; el pasto seco de la quebrada, casi nada.
  grassRings[3]?.mesh.material.userData.ring.blend.value.set(90, 900);
  if (desert) for (const g of grassRings) g?.mesh.material.userData.ring.blend.value.set(60, 400);
  const _tf = new T.Matrix4(),
    _tq = new T.Quaternion(),
    _te = new T.Euler(),
    _tp = new T.Vector3(),
    _ts = new T.Vector3(),
    _tBase = new T.Matrix4(),
    _tTilt = new T.Matrix4();
  const thickets = closeBushes(scene, { time, mobile, skin, color: desert ? 0xffffff : 0xdcd4dc });
  let lastT = 0,
    started = false;
  const update = (t, p, yaw = 0, zoom = 1) => {
    thickets.update(p, yaw, zoom);
    const dt = lastT ? min(0.1, max(0, t - lastT)) : 0.016;
    lastT = t;
    time.value = t;
    settle(dt);
    const canopyDirty = new Set();
    for (const tr of treeRecs) {
      if (tr.was && !tr.solid.fallen) {
        // Partida nueva: el árbol vuelve a estar en pie.
        tr.trunk.setMatrixAt(tr.ti, tr.was[0]), canopyDirty.add(tr.trunk);
        if (tr.stand) tr.stand.setMatrixAt(tr.ci, tr.was[1]), canopyDirty.add(tr.stand);
        (tr.was = null), (tr.gone = false), (tr.fall = 0);
      }
      if (tr.solid?.fallen && !tr.was) {
        tr.was = [new T.Matrix4(), new T.Matrix4()];
        tr.trunk.getMatrixAt(tr.ti, tr.was[0]);
        if (tr.stand) tr.stand.getMatrixAt(tr.ci, tr.was[1]);
      }
      if (!tr.solid?.fallen || tr.gone) continue;
      if (tr.fall < 1) {
        tr.fall = min(1, tr.fall + dt * 0.95);
        tr.fallenAge = 0;
        // Acelera por gravedad y apoya el árbol en ~86° sobre el suelo.
        const ang = (tr.fall * tr.fall) * 1.5;
        const yaw = tr.solid.fallYaw || 0;
        _tBase.makeTranslation(tr.x, tr.y, tr.z);
        _tTilt.makeRotationFromQuaternion(_tq.setFromEuler(_te.set(ang, yaw, 0, 'YXZ')));
        _tBase.multiply(_tTilt);
        _tf.compose(_tp.set(0, -0.2, 0), _tq.setFromEuler(_te.set(0, tr.ry, 0)), _ts.set(tr.w, tr.h * TRUNK, tr.w));
        tr.trunk.setMatrixAt(tr.ti, _tTilt.multiplyMatrices(_tBase, _tf));
        canopyDirty.add(tr.trunk);
        if (tr.stand) {
          _tf.compose(_tp.set(0, tr.stem, 0), _tq.setFromEuler(_te.set(0, tr.cry, 0)), _ts.set(tr.cw, tr.h - tr.stem, tr.cw));
          tr.stand.setMatrixAt(tr.ci, _tTilt.multiplyMatrices(_tBase, _tf));
          canopyDirty.add(tr.stand);
        }
      } else {
        tr.fallenAge = (tr.fallenAge || 0) + dt;
        if (tr.fallenAge < 4.5) continue;
        // Luego de ~4.5 s en el suelo, se hunde y desaparece en 1.2 s.
        const fade = min(1, (tr.fallenAge - 4.5) / 1.2);
        const sc = 1 - fade;
        const yaw = tr.solid.fallYaw || 0;
        if (fade >= 1) {
          tr.gone = true;
          _tf.makeScale(0, 0, 0);
          _tf.setPosition(0, -999, 0);
          tr.trunk.setMatrixAt(tr.ti, _tf);
          canopyDirty.add(tr.trunk);
          if (tr.stand) {
            tr.stand.setMatrixAt(tr.ci, _tf);
            canopyDirty.add(tr.stand);
          }
        } else {
          _tBase.makeTranslation(tr.x, tr.y - fade * 1.1, tr.z);
          _tTilt.makeRotationFromQuaternion(_tq.setFromEuler(_te.set(1.5, yaw, 0, 'YXZ')));
          _tBase.multiply(_tTilt);
          _tf.compose(_tp.set(0, -0.2, 0), _tq.setFromEuler(_te.set(0, tr.ry, 0)), _ts.set(tr.w * sc, tr.h * TRUNK * sc, tr.w * sc));
          tr.trunk.setMatrixAt(tr.ti, _tTilt.multiplyMatrices(_tBase, _tf));
          canopyDirty.add(tr.trunk);
          if (tr.stand) {
            _tf.compose(_tp.set(0, tr.stem * sc, 0), _tq.setFromEuler(_te.set(0, tr.cry, 0)), _ts.set(tr.cw * sc, (tr.h - tr.stem) * sc, tr.cw * sc));
            tr.stand.setMatrixAt(tr.ci, _tTilt.multiplyMatrices(_tBase, _tf));
            canopyDirty.add(tr.stand);
          }
        }
      }
    }
    for (const s of canopyDirty) s.instanceMatrix.needsUpdate = true;
    for (const q of sectors) {
      const c = q.stand.boundingSphere,
        d = Math.hypot(c.center.x - p.x, c.center.z - p.z) - c.radius;
      const far = q.palito && mobile && d > (q.far === 2 ? 34 : 40) * (tier < 1 ? 0.7 : 2) ? 2 : (q.liso && tier < 1) || d > (q.far ? 52 : 60) * near ? 1 : 0;
      if (far !== q.far) {
        q.far = far;
        q.stand.geometry = far === 2 ? q.palito : far ? q.sparse : q.full;
      }
      if (q.small) q.stand.visible = d < q.small * near;
      // Las ramas de adentro de la copa no se ven de lejos.
      if (q.limbs) q.limbs.visible = d < (mobile && tier < 1 ? 12 : 95) * near;
    }
    // Pocas por cuadro: al correr no se traba, y las que faltan están lejos, todavía sin crecer.
    let budget = started ? 700 : 1e9;
    started = true;
    for (const g of grassRings) if (g && budget > 0) budget -= g.update(p.x, p.z, budget);
  };
  let lean = 1,
    near = 1, // distancia del detalle fino
    nearGoal = 1,
    tierNow = -1,
    leafGoal = null; // fracción de hojas de cerca y de lejos a la que se va llegando
  const spread = (k) => ((near = k), (ralea.value.x = 22 * k), (ralea.value.y = 50 * k), encoge.value.set(100 * k, 205 * k));
  update.reach = (k) => {
    thickets.reach(k);
    nearGoal = k;
    if (!lastT) spread(k);
  };
  const leafRange = (z, w) => {
    for (const [g, sparse] of crowns) g.setDrawRange(0, parte(g, z)), sparse.setDrawRange(0, parte(g, w));
  };
  // Los cambios de calidad en plena partida se hacen de a poco: nada salta de altura.
  function settle(dt) {
    if (near !== nearGoal) spread(near + max(-dt * 0.15, min(dt * 0.15, nearGoal - near)));
    if (leafGoal) {
      const v = ralea.value,
        s = dt * 0.15;
      v.z += max(-s, min(s, leafGoal[0] - v.z));
      v.w += max(-s, min(s, leafGoal[1] - v.w));
      if (v.z === leafGoal[0] && v.w === leafGoal[1]) leafRange(...leafGoal), (leafGoal = null);
    }
    for (const g of grassRings) g?.glide(dt);
  }
  // Cuánto del alcance del pasto se usa: baja cuando el teléfono no llega.
  update.lean = (k) => {
    if (k === lean) return;
    lean = k;
    if (tierNow >= 0) rings();
  };
  update.setTier = (q) => {
    thickets.setTier(q);
    const z = [0.6, 0.85, 1, 1][q],
      w = [0.3, 0.45, 0.6, 0.8][q];
    if (!lastT) (ralea.value.z = z), (ralea.value.w = w), leafRange(z, w);
    else leafRange(max(z, ralea.value.z), max(w, ralea.value.w)), (leafGoal = [z, w]);
    tierNow = q;
    rings();
  };
  function rings() {
    // Alcance de cada anillo según la calidad.
    const R = (mobile ? [[13, 40, 0], [17, 52, 100], [19, 54, 112], [20, 54, 112]] : [[15, 46, 90], [20, 62, 150], [25, 78, 190], [30, 80, 200]])[tierNow],
      k = lean;
    grassRings[0].size(R[0] * k, -9, 0.42, R[0]);
    desert ? grassRings[1].size(R[1] * k, -9, 0.35, R[1]) : grassRings[1].size(R[1] * k, R[0] * k * 0.8, 0.5, R[1]);
    grassRings[2]?.size(R[2] * k, R[1] * k * 0.75, 0.4, R[2]);
    grassRings[3]?.size(R[0] * k * 1.2, -9, 0.4, R[0] * 1.2);
  }
  update.piedras = elegirPiedras;
  return update;
}
