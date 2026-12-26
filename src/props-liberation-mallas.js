// Objetos del modo Liberation: baja los modelos cuando se piden, arma las mallas y el material
// que comparten todos, y dibuja muchas copias eligiendo el nivel de detalle por distancia.
// El modo clásico no importa este archivo: los .bin y la lámina de calcos viven aparte.
//
//   await cargarProps(['base', 'costa'], { ruta: 'liberation/' });
//   const mat = materialLib();                       // [macizo, calado]; lo comparten todos los objetos
//   const lote = new LoteLib(escena, [{ k: 'hesco_recto', x, y, z, giro, color }]);
//   lote.actualizar(camara.position);                // una vez por cuadro
// Antes tiene que haberse llamado a surfaceArray(renderer, lado): las texturas del mundo son las mismas.
import * as T from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import { surfU, SURF_PARS } from './materials.js';
import { PROPS } from './props-liberation.js';

const filas = new Map(); // nombre -> { data, niveles }
const pedidos = new Map();
const calcos = { value: null };

// Lee un archivo ya bajado (sirve para pruebas y para quien quiera traerlo de otro lado).
export function abrirGrupo(bytes) {
  const b = unzlibSync(bytes),
    n = new DataView(b.buffer, b.byteOffset).getUint32(0, true),
    tabla = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))),
    data = b.slice(4 + n).buffer;
  for (const k in tabla) filas.set(k, { data, niveles: tabla[k], hechas: [] });
}
export async function abrirCalcos(blob) {
  const im = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
    t = new T.Texture(im);
  t.flipY = false;
  t.colorSpace = T.NoColorSpace;
  t.anisotropy = 4;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  calcos.value = t;
}
export function cargarProps(grupos, { ruta = 'liberation/' } = {}) {
  const traer = async (f) => {
    const r = await fetch(ruta + f);
    if (!r.ok) throw new Error('No se pudo bajar ' + f);
    return r;
  };
  const uno = (id, hacer) => {
    if (!pedidos.has(id)) pedidos.set(id, hacer().catch((e) => (pedidos.delete(id), Promise.reject(e))));
    return pedidos.get(id);
  };
  return Promise.all([
    uno('calcos', async () => abrirCalcos(await (await traer('calcos.webp')).blob())),
    ...grupos.map((g) => uno(g, async () => abrirGrupo(new Uint8Array(await (await traer(g + '.bin')).arrayBuffer())))),
  ]);
}
export const hayProp = (k) => filas.has(k);

// Geometría de un nivel: 0 de cerca, 1 liviano, 2 lejano. Grupo 0 lo macizo, grupo 1 lo calado.
export function moldeLib(k, nivel = 0) {
  const f = filas.get(k);
  if (!f) throw new Error('Falta cargar el grupo de ' + k);
  if (f.hechas[nivel]) return f.hechas[nivel];
  let [, , , , ns, nc] = f.niveles[nivel];
  const [esc, a, nv, b] = f.niveles[nivel],
    e = esc * 1e-6,
    p = new Int16Array(f.data, a, nv * 3),
    o = (a + nv * 6 + 3) & ~3, // la fila de posiciones termina alineada a 4
    veta = new Int16Array(f.data, o, nv * 3),
    nor = new Int8Array(f.data, o + nv * 6, nv * 3),
    c = new Uint8Array(f.data, o + nv * 9, nv * 5), // sombra propia, color (3), terminación
    pos = new Float32Array(nv * 3),
    nor4 = new Int8Array(nv * 4),
    col = new Uint8Array(nv * 4),
    surf = new Int16Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    for (let q = 0; q < 3; q++) {
      pos[i * 3 + q] = p[i * 3 + q] * e;
      nor4[i * 4 + q] = nor[i * 3 + q];
      col[i * 4 + q] = c[i * 5 + 1 + q];
      surf[i * 4 + q] = veta[i * 3 + q];
    }
    col[i * 4 + 3] = c[i * 5];
    surf[i * 4 + 3] = c[i * 5 + 4];
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor4, 4, true));
  g.setAttribute('aTono', new T.BufferAttribute(col, 4, true));
  g.setAttribute('aVeta', new T.BufferAttribute(surf, 4));
  let ind = new Uint16Array(f.data, b, ns + nc).slice();
  // El paño de los mástiles es tela que se mueve (banderas.js): acá queda solo el caño.
  if (k.startsWith('mastil_')) {
    const keep = [[], []];
    for (let i = 0; i < ind.length; i += 3) {
      const t = ind.subarray(i, i + 3);
      if (!t.some((q) => pos[q * 3] > 0.2 && pos[q * 3 + 1] > 5)) keep[i < ns ? 0 : 1].push(...t);
    }
    (ns = keep[0].length), (nc = keep[1].length), (ind = new Uint16Array(keep.flat()));
  }
  g.setIndex(new T.BufferAttribute(ind, 1));
  if (ns) g.addGroup(0, ns, 0);
  if (nc) g.addGroup(ns, nc, 1);
  // Obras: hasta qué índice llega cada paso del armado, en lo macizo y en lo calado.
  if (f.niveles[nivel][6]) g.userData.pasos = f.niveles[nivel].slice(6);
  return (f.hechas[nivel] = g);
}
// El mismo molde, pero con su propio corte: sirve para mostrar una obra a medio hacer sin copiar los vértices.
export function moldeEnObra(k, nivel = 0) {
  const m = moldeLib(k, nivel),
    g = new T.BufferGeometry();
  for (const a in m.attributes) g.setAttribute(a, m.attributes[a]);
  g.setIndex(m.index);
  g.boundingSphere = (m.boundingSphere || m.computeBoundingSphere(), m.boundingSphere);
  g.userData.pasos = m.userData.pasos;
  g.userData.entero = m.groups;
  g.groups = m.groups.map((q) => ({ ...q }));
  return g;
}
// t: 0 a 1. Corta en un paso entero, así las piezas aparecen de a una y no por la mitad. Devuelve el paso.
export function cortarObra(g, t) {
  const [a, b] = g.userData.pasos || [[1], [1]],
    n = a.length,
    p = Math.max(0, Math.min(n, Math.round(t * n)));
  g.groups.forEach((q, i) => (q.count = !g.userData.pasos || p === n ? g.userData.entero[i].count : p ? (q.materialIndex ? b : a)[p - 1] : 0));
  return p;
}

// Terminaciones, en el orden de MAT en blender/liberation.py:
// [capa de foto, metros por repetición, relieve, rugosidad, cuánto varía, metal, cuánto se nota la foto]
const ACABADO = [
  [0, 2.2, 0.003, 0.6, 0.25, 0.06, 1], // paint
  [5, 1.6, 0.005, 0.72, 0.2, 0, 1], // wood
  [22, 0.55, 0.002, 0.95, 0, 0, 1.2], // cloth
  [16, 2.4, 0.013, 0.9, 0.1, 0, 1], // clay
  [20, 1.9, 0.006, 0.85, 0.1, 0.12, 1], // rust
  [0, 1.3, 0.002, 0.5, 0.25, 0.25, 1], // steel
  [15, 1.5, 0, 0.85, 0, 0, 0.3], // leaf
  [0, 2, 0, 0.5, 0, 0, 0], // glow
  [20, 1.7, 0.008, 0.88, 0.1, 0.15, 1], // burnt
  [7, 3.4, 0.006, 0.88, 0.1, 0, 1], // hormigon
  [0, 2, 0, 0.07, 0.1, 0.5, 0], // vidrio
  [0, 2, 0, 0.88, 0.1, 0, 0.25], // goma
  [0, 2, 0.001, 0.55, 0.15, 0, 0.5], // plastico
  [22, 0.42, 0.004, 0.97, 0, 0, 1.5], // saco
  [0, 2, 0, 0.7, 0.1, 0, 0], // calco
  [0, 2, 0, 0.85, 0, 0, 0], // calado
  [9, 1.2, 0.02, 0.95, 0, 0, 1], // corteza
  [12, 1.4, 0.016, 0.95, 0, 0, 1], // paja
  [1, 3.4, 0.004, 0.92, 0, 0, 1], // revoque
  [17, 2.6, 0.02, 0.92, 0, 0, 1], // roca
  [2, 3.6, 0.02, 0.85, 0, 0, 1], // teja
  [21, 1.5, 0.004, 0.78, 0.15, 0.12, 0.5], // oxida
  [22, 0.9, 0.003, 0.95, 0, 0, 1], // lona
  [3, 2.6, 0.016, 0.92, 0, 0, 1], // piedra
  [0, 2.2, 0.0008, 0.36, 0.1, 0.1, 0.35], // auto
];
// Color medio de cada foto (0 a 255): se divide por él y queda el color de la pieza.
const MEDIO = { 0: [218, 216, 214], 1: [229, 219, 201], 2: [164, 92, 59], 3: [163, 153, 133], 5: [158, 137, 109], 7: [198, 195, 189], 9: [104, 85, 64], 12: [213, 179, 100], 15: [110, 112, 101], 16: [144, 142, 136], 17: [178, 173, 163], 20: [104, 74, 58], 21: [190, 178, 160], 22: [190, 186, 176] };
const lin = (v) => Math.pow(v / 255, 2.2).toFixed(4);
const TABLAS = `
const vec4 ACA[${ACABADO.length}]=vec4[${ACABADO.length}](${ACABADO.map((a) => `vec4(${a[0].toFixed(1)},${a[1].toFixed(2)},${a[2].toFixed(4)},${a[6].toFixed(2)})`).join(',')});
const vec3 RUG[${ACABADO.length}]=vec3[${ACABADO.length}](${ACABADO.map((a) => `vec3(${a[3].toFixed(2)},${a[4].toFixed(2)},${a[5].toFixed(2)})`).join(',')});
const vec3 MED[${ACABADO.length}]=vec3[${ACABADO.length}](${ACABADO.map((a) => `vec3(${MEDIO[a[0]].map(lin).join(',')})`).join(',')});
`;
let grano = null;
// Ruido suave que se repite sin costura: manchas, óxido y chorreaduras.
function ruido() {
  if (grano) return grano;
  const n = 256,
    data = new Uint8Array(n * n * 4).fill(255);
  let s = 9173;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), (s >>> 8) / 16777216);
  for (let c = 0; c < 3; c++) {
    const oct = [8, 32, 128].map((k) => ({ k, v: Float32Array.from({ length: k * k }, rnd) }));
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let t = 0;
        oct.forEach(({ k, v }, o) => {
          const u = (x / n) * k,
            w = (y / n) * k,
            i = Math.floor(u),
            j = Math.floor(w),
            a = (u - i) ** 2 * (3 - 2 * (u - i)),
            b = (w - j) ** 2 * (3 - 2 * (w - j)),
            f = (p, q) => v[(p % k) + k * (q % k)];
          t += [0.5, 0.3, 0.2][o] * ((f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b);
        });
        data[4 * (y * n + x) + c] = t * 255;
      }
  }
  grano = new T.DataTexture(data, n, n);
  grano.wrapS = grano.wrapT = T.RepeatWrapping;
  grano.magFilter = T.LinearFilter;
  grano.minFilter = T.LinearMipmapLinearFilter;
  grano.generateMipmaps = true;
  grano.needsUpdate = true;
  return grano;
}

function armarMaterial(calado) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 1, side: T.DoubleSide, envMapIntensity: 0.55 });
  if (calado) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: ruido() };
    s.uniforms.surf = surfU;
    s.uniforms.calcos = calcos;
    s.vertexShader =
      BAND_VERTEX + 'attribute vec4 aVeta;attribute vec4 aTono;varying vec3 vVeta;varying vec4 vTono;varying vec3 vObj;varying vec3 vON;varying float vSeed;varying vec3 vPinta;flat varying int vK;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${BAND_AT}
        vVeta=aVeta.xyz/32767.;vTono=aTono;vObj=position;vON=normal;vSeed=0.;vPinta=vec3(1.);
        int k0=int(aVeta.w+.5);vK=k0&31;
        #ifdef USE_INSTANCING
          vSeed=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.53);
        #endif
        #ifdef USE_INSTANCING_COLOR
          if(k0>31)vPinta=instanceColor;
        #endif`,
      ).replace('#include <color_vertex>', '');
    s.fragmentShader =
      BAND_FRAGMENT + 'uniform sampler2D grain;uniform sampler2D calcos;varying vec3 vVeta;varying vec4 vTono;varying vec3 vObj;varying vec3 vON;varying float vSeed;varying vec3 vPinta;flat varying int vK;float sR=1.;float sM=0.;float sE=0.;float sH=0.;\n' +
      SURF_PARS +
      TABLAS +
      `vec3 lean(vec3 n,vec3 at,float h,float face){
        vec3 x=dFdx(at),y=dFdy(at),r=cross(y,n),q=cross(n,x);
        float d=dot(x,r)*face;vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*q);
        return normalize(max(abs(d),1e-9)*n-g);}\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `${BAND_CUT}{
            int k=vK;
            vec3 o=vObj+vSeed*3.7,c;float ao=.3+.7*vTono.a;
            float cerca=1.-smoothstep(9.,30.,length(vViewPosition));
            vec3 big=texture2D(grain,(o.xy+o.zz*vec2(.71,.37))*.55).rgb;
            vec3 fino=texture2D(grain,o.xy*2.6+o.z*1.9).rgb;
            ${calado
              ? `vec4 q=texture2D(calcos,vVeta.xy);
                 if(q.a<.45)discard;
                 c=surfLin(q.rgb)*(.8+.4*big.r)*vPinta;sR=.85;`
              : `if(k==14){c=surfLin(texture2D(calcos,vVeta.xy).rgb)*(.85+.3*big.r);sR=.62;}
            else{
              c=surfLin(vTono.rgb)*vPinta;
              vec4 A=ACA[k];vec3 g=normalize(vVeta+1e-5);vec3 n=abs(vON);vec3 p=o/A.y;vec2 uv;
              if(k==1){
                // Una sola tabla de la foto, con la veta a lo largo de cada pieza.
                float al=dot(o,g);vec3 t=normalize(cross(g,abs(g.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(g,t);
                float nt=abs(dot(vON,t)),nb=abs(dot(vON,b)),x=dot(o,nt<nb?t:b);
                if(abs(dot(vON,g))>.75)al=dot(o,b)*.4,x=dot(o,t);
                uv=vec2(.455+.17*(abs(fract(x*2.6)*2.-1.)-.5),al*.7+vSeed);
              }else uv=n.y>.62?p.xz:n.x>n.z?p.zy:p.xy;
              vec4 ph=texture(surf,vec3(uv,A.x));
              vec3 f=clamp(surfLin(ph.rgb)/MED[k],.12,2.4);
              c*=(.76+.44*big.r)*mix(vec3(1.),f,min(A.w,1.))*(A.w>1.?mix(vec3(1.),f,A.w-1.):vec3(1.));
              sR=RUG[k].x+RUG[k].y*(big.g*2.-1.);sM=RUG[k].z;sH=ph.a*A.z*cerca;
              float d=texture2D(grain,vec2((o.x+o.z)*1.7,o.y*.13)).b;
              if(k==0||k==5||k==21||k==24){
                // Chapa: óxido por manchas y chorreado hacia abajo; más cuanto más cerca del piso.
                float t=big.g*.42+fino.r*.36+d*.22-.05*smoothstep(0.,1.6,vObj.y);
                if(k==24)t=t*.9-.02+.05*smoothstep(.7,.2,vObj.y);
                float r=smoothstep(.57,.66,t)*(k==5?.25:.8);
                c*=(.88+.24*d)*(k==5?1.3:1.);c=mix(c,c*vec3(.62,.5,.42),smoothstep(.5,.6,t)*(k==5?.15:.45));
                c=mix(c,mix(vec3(.17,.085,.05),vec3(.42,.21,.105),fino.g),r);sR=mix(sR,.93,r);sM*=1.-r;
              }else if(k==8){
                // Quemado: tizne parejo, óxido fino y restos de pintura.
                float r=smoothstep(.4,.62,big.b*.6+fino.g*.4);
                c=mix(c*(.45+.4*fino.r),vec3(.2,.105,.06)*(.5+fino.g),r*.75)*(.62+.6*d);
                // Ceniza clara y hollín por zonas, más tizne hacia arriba.
                c=mix(c,vec3(.036,.032,.029)*(.6+.8*fino.b),smoothstep(.42,.62,big.r*.7+fino.b*.2+.1*smoothstep(.3,1.6,vObj.y))*.8);
                c=mix(c,vec3(.27,.25,.23)*fino.g,smoothstep(.6,.75,big.g*.6+fino.r*.4)*.5);
              }else if(k==9){c*=.82+.3*d;}
              else if(k==10){c*=1.1;sR=.06+.14*smoothstep(.45,.8,big.g);c+=vec3(.035,.033,.028)*smoothstep(.45,.75,fino.g*.5+big.b*.5);}
              else if(k==7){sE=1.;}
            }
            // Polvo y barro contra el piso.
            float b=smoothstep(.5,-.04,vObj.y+(fino.b-.5)*.35);
            if(k!=7)c=mix(c,vec3(.17,.135,.095)*(.6+.8*fino.r),b*.5);`}
            // Colores gastados por el sol, a tono con el resto del mapa.
            if(sE<.5){float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.76)*.72;}
            diffuseColor.rgb=c*ao;
          }`,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(sH>0.)normal=lean(normal,-vViewPosition,sH,faceDirection);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sR,.05,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*sE*1.6;');
  };
  m.customProgramCacheKey = () => 'lib' + (calado ? 'c' : 'm');
  return m;
}
let mats = null;
export const materialLib = () => (mats ??= [armarMaterial(false), armarMaterial(true)]);
// Sombra de lo calado: la red deja pasar el sol por los agujeros.
let sombra = null;
export function sombraCalada() {
  if (sombra) return sombra;
  sombra = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  sombra.onBeforeCompile = (s) => {
    s.uniforms.calcos = calcos;
    s.vertexShader = 'attribute vec4 aVeta;varying vec3 vC;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=vec3(aVeta.xy/32767.,(int(aVeta.w+.5)&31)==15?1.:0.);');
    s.fragmentShader = 'uniform sampler2D calcos;varying vec3 vC;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if(vC.z>.5&&texture2D(calcos,vC.xy).a<.45)discard;');
  };
  return sombra;
}
// Un objeto suelto (para mostrarlo en la mano o como fantasma al construir).
export function mallaLib(k, nivel = 0) {
  const m = new T.Mesh(moldeLib(k, nivel), materialLib());
  m.castShadow = m.receiveShadow = true;
  if (m.geometry.groups.some((g) => g.materialIndex === 1)) m.customDepthMaterial = sombraCalada();
  return m;
}

import { bandGeometry, setBand, CRUCE, BAND_VERTEX, BAND_AT, BAND_FRAGMENT, BAND_CUT } from './fundido.js';
const _m = new T.Matrix4(),
  _q = new T.Quaternion(),
  _p = new T.Vector3(),
  _s = new T.Vector3(),
  _e = new T.Euler(),
  _c = new T.Color(),
  _b = new T.Sphere();
// Muchas copias de muchos objetos: por cada objeto y nivel, una sola malla instanciada.
// lista: [{ k, x, y, z, giro, esc, color, m }] (m: matriz propia, si no alcanza con girar).
export class LoteLib {
  constructor(escena, lista, { alcance = 1, sombras = 2 } = {}) {
    this.alcance = alcance; // acerca o aleja los cambios de nivel (celular: 0.6)
    this.grupo = new T.Group();
    this.tipos = [];
    this.ultima = new T.Vector3(1e9, 0, 0);
    const por = new Map();
    for (const o of lista) por.has(o.k) ? por.get(o.k).push(o) : por.set(o.k, [o]);
    for (const [k, l] of por) {
      const n = l.length,
        mallas = [0, 1, 2].map((nivel) => {
          const m = new T.InstancedMesh(bandGeometry(moldeLib(k, nivel)), materialLib(), n);
          m.setColorAt(0, _c.set(0xffffff));
          m.count = 0;
          m.boundingSphere = new T.Sphere();
          m.castShadow = nivel < sombras;
          m.receiveShadow = true;
          if (m.geometry.groups.some((g) => g.materialIndex === 1)) m.customDepthMaterial = sombraCalada();
          this.grupo.add(m);
          return m;
        });
      const copias = l.map((o) => ({
        x: o.x,
        z: o.z,
        c: new T.Color(o.color ?? PROPS[k].colores?.[Math.abs((o.x * 7 + o.z * 13) | 0) % PROPS[k].colores.length] ?? 0xffffff),
        m: o.m ?? new T.Matrix4().compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(0, o.giro ?? 0, 0)), _s.setScalar(o.esc ?? 1)),
      }));
      this.tipos.push({ k, lod: PROPS[k].lod, mallas, copias });
    }
    escena.add(this.grupo);
  }
  actualizar(ojo, forzar = false) {
    if (!forzar && ojo.distanceToSquared(this.ultima) < 4) return;
    this.ultima.copy(ojo);
    for (const { lod, mallas, copias } of this.tipos) {
      const n = [0, 0, 0],
        L = lod.map((d) => d * this.alcance);
      for (const m of mallas) m.boundingSphere.makeEmpty();
      mallas.forEach((m, v) => setBand(m, v ? L[v - 1] : 0, L[v]));
      for (const o of copias) {
        const d = (o.x - ojo.x) ** 2 + (o.z - ojo.z) ** 2,
          e = Math.sqrt(d);
        // En la franja donde se cruzan van los dos niveles (con lo que se puede caminar hasta la próxima cuenta).
        for (let v = 0; v < 3; v++) {
          if (e > L[v] + 2 || (v && e < L[v - 1] * (1 - CRUCE) - 2)) continue;
          mallas[v].setMatrixAt(n[v], o.m);
          // Dónde están las copias a la vista: si quedan todas a la espalda, no se las dibuja.
          mallas[v].boundingSphere.union(_b.copy((mallas[v].geometry.boundingSphere ?? (mallas[v].geometry.computeBoundingSphere(), mallas[v].geometry.boundingSphere))).applyMatrix4(o.m));
          mallas[v].setColorAt(n[v]++, o.c);
        }
      }
      mallas.forEach((m, v) => {
        m.count = n[v];
        m.visible = n[v] > 0;
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
    }
  }
  quitar() {
    this.grupo.removeFromParent();
    for (const { mallas } of this.tipos) for (const m of mallas) m.dispose();
  }
}
