import * as T from 'three';
import { LEAN } from './bultos.js';
import { surfU, SURF_PARS } from './materials.js';
import { props, rooms, panes, doors, objects, solids, height, seeded, desert } from './map.js';
import { mold } from './molds.js';
import { GRIDS } from './bultos-datos.js';
// Muebles, objetos, puertas y vidrios del mapa. Cada molde se dibuja con copias instanciadas y solo
// entran a la lista las que están cerca: la detallada al lado, la liviana más lejos.
const { min, max, abs, sin, cos, floor, hypot, PI } = Math;
// Hasta dónde se ve cada cosa (metros, en calidad alta). Lo que frena balas se ve de más lejos.
const FAR = { auto: 260, tambor: 170, cajon: 190, tanque: 210, puesto: 190, carro: 190, farol: 190, aljibe: 260, fuente: 260, escombros: 130, aire: 120, tendedero: 120, cantero: 85, saco: 85, banco: 110, lena: 95, barril: 95, bici: 80, frutas: 70, maceta: 65, bolsas: 80, volcada: 80, sillon: 75, ropero: 75, cama: 75, catre: 75, estante: 70, aparador: 70, cocina: 70, mesa: 70, horno: 75 };
const NEAR = { auto: 34, cajon: 13, puesto: 24, aljibe: 26, cantero: 9, saco: 14, maceta: 9, tanque: 26, carro: 22 };
Object.assign(FAR, { tractor: 260, acoplado: 230, pila_fardos: 200, arado: 150, molino_agua: 420, aspas: 420, cerco: 130, tranquera: 170, cartel: 130, espantapajaros: 120, colmenas: 120, bebedero: 140, maiz: 125, trigo: 105, girasol: 110, vid: 130, ruina: 380, crater: 170, tanque_quemado: 340, camion_quemado: 320, helicoptero: 380, carpa: 320, toldo: 300, red_camuflaje: 230, erizo: 190, concertina: 110, garita: 260, cardon: 260, arbusto_seco: 95, neumaticos: 160, chatarra: 170, huesos: 90, palos: 150, apacheta: 200, catre: 90 });
Object.assign(NEAR, { tractor: 26, acoplado: 24, pila_fardos: 24, arado: 18, molino_agua: 40, aspas: 60, cerco: 16, tranquera: 22, cartel: 24, espantapajaros: 20, colmenas: 18, bebedero: 26, maiz: 13, trigo: 11, girasol: 14, vid: 13, ruina: 55, crater: 26, tanque_quemado: 42, camion_quemado: 36, helicoptero: 48, carpa: 40, toldo: 40, red_camuflaje: 26, erizo: 30, concertina: 12, garita: 30, cardon: 34, arbusto_seco: 12, neumaticos: 18, chatarra: 18, huesos: 16, palos: 18, apacheta: 24 });
Object.assign(FAR, { mostrador: 60, gondola: 60, vitrina: 50, butacas: 45, pupitre: 45, camilla: 50, barricada: 90, litera: 50, rack: 60, escritorio: 50, banco_iglesia: 70, altar: 80, heladera: 55, lockers: 50, archivero: 45, cajas: 50, casquillos: 16, papeles: 26, ladrillos: 60, viga: 110, hierros: 60, tubo: 40, pizarron: 45, res: 40, horno_pan: 60 });
Object.assign(NEAR, { casquillos: 7, papeles: 10, ladrillos: 14, viga: 18, hierros: 12, butacas: 8, pupitre: 8, tubo: 7, gondola: 9, vitrina: 9, rack: 9 });
// Sembrados: muchas matas livianas. Los tumba el paso de un vehículo.
const CROPS = new Set(['maiz', 'trigo', 'girasol']);
// Apoyan inclinados según la pendiente: distancia a la que se mide.
// Tramos de 3 m que siguen la bajada del terreno de punta a punta.
const RUN = { cerco: 1.5, palos: 1.5, concertina: 1.5, vid: 1.5, tranquera: 1.75 };
const REACH = [0.5, 0.68, 0.85, 1];
// Lo que está adentro de una casa solo se ve por una puerta o una ventana: de lejos no se dibuja.
const ADENTRO = [26, 36, 55, 75];
// Lo que frena balas se dibuja siempre, en cualquier nivel de calidad: si desapareciera a lo lejos, los
// tiros pegarían contra algo que no se ve. Pasando MID va la versión de pocos triángulos.
const SEEN = 340,
  MID = [24, 32, 50, 64];
// Versión de lejos de un molde: los vértices que caen en el mismo cubito se juntan en uno, y las caras
// que se quedaron sin superficie desaparecen. Las cosas finas (una torre de caños) piden más cubitos.
export function coarse(g) {
  if ((g.index ? g.index.count : g.attributes.position.count) / 3 <= 460) return g.clone();
  let far;
  for (let n = 9; n < 27; n += 3) {
    far = merged(g, n);
    if (far.attributes.position.count / 3 > 130) break;
  }
  return far;
}
function merged(g, n) {
  const P = g.attributes.position,
    C = g.attributes.color,
    S = g.attributes.aSurf,
    ix = g.index,
    m = ix ? ix.count : P.count;
  g.computeBoundingBox();
  const { min: lo, max: hi } = g.boundingBox,
    c = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / n,
    cells = new Map(),
    of = [];
  for (let i = 0; i < P.count; i++) {
    const v = [P.getX(i), P.getY(i), P.getZ(i)],
      k = floor((v[0] - lo.x) / c) * 10000 + floor((v[1] - lo.y) / c) * 100 + floor((v[2] - lo.z) / c);
    let q = cells.get(k);
    if (!q) cells.set(k, (q = { id: cells.size, n: 0, p: [0, 0, 0], c: [0, 0, 0], s: [S.getX(i), S.getY(i), S.getZ(i), S.getW(i)] }));
    q.n++;
    for (let a = 0; a < 3; a++) (q.p[a] += v[a]), (q.c[a] += C.getComponent(i, a));
    of.push(q);
  }
  for (const q of cells.values()) (q.p = q.p.map((v) => v / q.n)), (q.c = q.c.map((v) => v / q.n));
  const pos = [],
    nor = [],
    col = [],
    surf = [],
    seen = new Set(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    o = new T.Vector3();
  for (let t = 0; t < m; t += 3) {
    const f = [0, 1, 2].map((j) => of[ix ? ix.getX(t + j) : t + j]);
    if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) continue;
    const first = f.indexOf(f.reduce((x, y) => (y.id < x.id ? y : x))),
      key = [0, 1, 2].map((j) => f[(first + j) % 3].id).join();
    if (seen.has(key)) continue;
    seen.add(key);
    o.fromArray(f[0].p);
    a.fromArray(f[1].p).sub(o).cross(b.fromArray(f[2].p).sub(o)).normalize();
    for (const q of f) pos.push(...q.p), nor.push(a.x, a.y, a.z), col.push(...q.c), surf.push(...q.s);
  }
  const far = new T.BufferGeometry();
  for (const [k, list, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aSurf', surf, 4]]) far.setAttribute(k, new T.Float32BufferAttribute(list, w));
  return far;
}
// Trigo de cerca: cada espiga con sus granos y barbas en lugar de un rombo liso. Se arma sobre los tallos
// del molde (ocho vértices cada uno: cuatro del tallo y cuatro de la espiga).
function wheat(old, light, rough) {
  const P = old.attributes.position.array,
    C = old.attributes.color.array,
    pos = [],
    nor = [],
    col = [],
    surf = [],
    a = new T.Vector3(),
    b = new T.Vector3(),
    up = new T.Vector3(),
    side = new T.Vector3(),
    q = new T.Vector3(),
    face = new T.Vector3();
  const v = (at, x, y, k, c) => {
    q.copy(at).addScaledVector(side, x).addScaledVector(up, y);
    pos.push(q.x, q.y, q.z);
    nor.push(face.x, 0.55, face.z);
    col.push(c[0] * k, c[1] * k, c[2] * k);
    surf.push(-0.09, 0.99, -0.02, 6);
  };
  const stems = P.length / 24;
  for (let i = 0; i < stems; i++) {
    const o = i * 24,
      ear = [C[o + 12], C[o + 13], C[o + 14]],
      turn = i * 2.4;
    a.set((P[o] + P[o + 3]) / 2, 0, (P[o + 2] + P[o + 5]) / 2);
    b.set(P[o + 12], P[o + 13], P[o + 14]);
    up.copy(b).sub(a).normalize();
    side.set(Math.cos(turn), 0, Math.sin(turn));
    face.set(-side.z, 0, side.x);
    const len = a.distanceTo(b),
      w = rough ? 0.018 : 0.0055,
      tall = 0.085 + 0.03 * ((i * 0.618) % 1);
    v(a, -w, 0, 0.74, ear), v(a, w, 0, 0.74, ear), v(b, 0, 0.004, 1, ear);
    if (rough) {
      // De lejos: angosta, para que no se vean rombos.
      v(b, -0.021, 0.035, 1, ear), v(b, 0.021, 0.035, 1, ear), v(b, 0, tall + 0.035, 1.1, ear);
      v(b, 0.021, 0.035, 0.9, ear), v(b, -0.021, 0.035, 0.9, ear), v(b, 0, -0.012, 0.8, ear);
      continue;
    }
    // Una hoja seca que cae a mitad del tallo.
    if (!light) v(a, 0, len * 0.42, 0.7, ear), v(a, 0.006, len * 0.47, 0.7, ear), v(a, 0.15 * (i % 2 ? 1 : -1), len * 0.45, 0.85, ear);
    // Granos encimados: dientes hacia los costados y arriba, alternados en claro y oscuro.
    const rows = light ? 3 : 5;
    for (let r = 0; r < rows; r++) {
      const y = (tall * r) / rows,
        h = tall / rows,
        g = 0.0125 * (1 - 0.45 * (r / rows)) * (r ? 1 : 0.75);
      v(b, 0, y - h * 0.15, 0.62, ear), v(b, g, y + h * 1.05, 1.12, ear), v(b, 0, y + h * 1.3, 0.92, ear);
      v(b, 0, y - h * 0.15, 0.62, ear), v(b, 0, y + h * 1.3, 0.92, ear), v(b, -g, y + h * 1.05, 1.02, ear);
    }
    // Barbas finas que se abren.
    for (const k of light ? [-1, 1] : [-1.5, -0.6, 0.5, 1.4]) v(b, 0.004 * k - 0.0013, tall * 0.55, 1, ear), v(b, 0.004 * k + 0.0013, tall * 0.55, 1, ear), v(b, 0.02 * k, tall + 0.055, 1.25, ear);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('aSurf', new T.Float32BufferAttribute(surf, 4));
  return g;
}
export function noiseTexture() {
  const n = 256,
    rnd = seeded(4242),
    base = [8, 32, 128].map((k) => ({ k, v: Array.from({ length: 3 }, () => Float32Array.from({ length: k * k }, rnd)) })),
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        base.forEach(({ k, v }, o) => {
          const u = (x / n) * k,
            w = (y / n) * k,
            i = floor(u),
            j = floor(w),
            a = (u - i) ** 2 * (3 - 2 * (u - i)),
            b = (w - j) ** 2 * (3 - 2 * (w - j)),
            f = (p, q) => v[c][(p % k) + k * (q % k)];
          s += [0.5, 0.3, 0.2][o] * ((f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b);
        });
        data[4 * (y * n + x) + c] = s * 255;
        data[4 * (y * n + x) + 3] = 255;
      }
  const t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// La foto se apoya en la cara que más mira hacia cada eje; `lean` le da relieve.
const PHOTO_PARS = `
vec4 box(float l,vec3 p,float size){
  vec3 a=abs(vON);p/=size;
  vec4 c=texture(surf,vec3(a.y>.62?p.xz:a.x>a.z?p.zy:p.xy,l));
  c.rgb=surfLin(c.rgb);return c;
}
vec3 lean(vec3 n,vec3 at,float h,float face){
  vec3 x=dFdx(at),y=dFdy(at),r=cross(y,n),q=cross(n,x);
  float d=dot(x,r)*face;vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*q);
  return normalize(max(abs(d),1e-9)*n-g);
}
`;
export function surface(noise) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: T.DoubleSide, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: noise };
    s.uniforms.surf = surfU;
    s.vertexShader =
      'attribute vec4 aSurf;attribute float aDim;varying vec4 vSurf;varying vec3 vObj;varying float vDim;varying float vSeed;varying vec3 vON;\n' +
      s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=aSurf;vObj=position;vON=normal;vDim=aDim;vSeed=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.53);')
        // El color de cada copia tiñe solo las piezas marcadas.
        .replace('#include <color_vertex>', 'vColor.xyz=color;\n#ifdef USE_INSTANCING_COLOR\nif(aSurf.w>9.)vColor.xyz*=instanceColor.xyz;\n#endif');
    s.fragmentShader =
      'uniform sampler2D grain;varying vec4 vSurf;varying vec3 vObj;varying float vDim;varying float vSeed;varying vec3 vON;float sR=1.;float sM=0.;float sE=0.;float sH=0.;float sB=0.;\n' +
      SURF_PARS +
      PHOTO_PARS +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float k=mod(floor(vSurf.w+.5),10.);
            vec3 g=normalize(vSurf.xyz+1e-5),o=vObj+vSeed*3.7;
            float al=dot(o,g);vec3 q=o-g*al;
            vec3 t=normalize(cross(g,abs(g.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(g,t);
            vec2 w=vec2(dot(q,t),dot(q,b));
            vec3 blot=texture2D(grain,(o.xy+o.zz*vec2(.71,.37))*.9).rgb;
            float big=blot.r;
            if(k<.5){float f=texture2D(grain,o.xz*3.+o.y).g;diffuseColor.rgb*=.8+.34*big;sR=.62+.25*f;sM=.05;}
            else if(k<1.5){
              float a=texture2D(grain,vec2((w.x+w.y*.8)*2.3,al*.16)).r,f=texture2D(grain,vec2((w.x-w.y)*7.,al*.55)).g;
              float ring=.5+.5*sin((a*9.+(w.x+w.y)*22.)*3.14);
              diffuseColor.rgb*=(.62+.5*a)*(.84+.2*ring)*(.86+.3*f);
              diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.5,.46),smoothstep(.62,.8,big)*.6);sR=.66+.25*f;}
            else if(k<2.5){
              float f=texture2D(grain,o.xy*9.+o.z*7.).g;
              float near=1.-smoothstep(2.,7.,length(vViewPosition));
              float weave=mix(.5,.5+.25*(sin(o.x*900.)+sin((o.y+o.z)*900.)),near*.6);
              diffuseColor.rgb*=(.74+.4*big)*(.86+.22*f)*(.9+.2*weave);sR=.95;}
            else if(k<3.5){float f=texture2D(grain,o.xy*4.+o.z*3.).g;diffuseColor.rgb*=(.7+.46*big)*(.82+.34*f);sR=.8+.15*f;}
            else if(k<4.5){
              // Pintura quemada: óxido por manchas, hollín y chorreaduras.
              float f=texture2D(grain,o.xy*2.6+o.z*1.9).g,d=texture2D(grain,vec2((o.x+o.z)*2.2,o.y*.25)).b;
              vec3 fine=texture2D(grain,o.zy*vec2(1.3,1.7)+o.x*.8).rgb;
              float r=smoothstep(.43,.55,fine.r*.7+big*.3);
              vec3 rust=mix(vec3(.13,.055,.028),vec3(.34,.155,.07),smoothstep(.3,.7,f));
              diffuseColor.rgb=mix(diffuseColor.rgb*(.62+.4*f),rust,r);
              // Hollín arriba, donde subieron las llamas, y chorreaduras suaves.
              float soot=smoothstep(.55,1.05,vObj.y+.5*(fine.g-.5));
              diffuseColor.rgb*=mix(1.,.42,soot*step(.95,vSurf.w-9.))*(.8+.3*d);
              sR=mix(.62,.95,r);sM=mix(.35,.12,r);}
            else if(k<5.5){float f=texture2D(grain,o.xz*3.+o.y*2.).g;diffuseColor.rgb*=.72+.42*big;sR=.34+.34*f;sM=.75;}
            else if(k<6.5){diffuseColor.rgb*=.75+.5*big;sR=.8;}
            else if(k<7.5){sE=1.;sR=.5;}
            else if(k>8.5){
              // Loza y espejo: lisos y con brillo, con mugre en los bajos y algún chorreado.
              float f=texture2D(grain,vec2((o.x+o.z)*1.6,o.y*.22)).g;
              diffuseColor.rgb*=mix(vec3(1.),vec3(.8,.72,.58),smoothstep(.56,.78,f)*.55)*(.93+.12*big);sR=.16+.2*f;}
            else{
              // Chapa quemada: tizne parejo, óxido fino hacia los bordes de abajo y restos de pintura.
              float f=texture2D(grain,o.xy*3.4+o.z*2.3).g,m=texture2D(grain,o.zy*1.15+o.x*.6).b,s=texture2D(grain,vec2((o.x+o.z)*5.,o.y*.4)).r;
              vec3 rust=mix(vec3(.12,.062,.036),vec3(.27,.14,.075),f);
              float r=smoothstep(.36,.68,m*.6+f*.25+s*.2)*.8;
              diffuseColor.rgb=mix(diffuseColor.rgb*(.55+.5*f),rust,r)*(.8+.35*s);
              sR=mix(.7,.95,r);sM=.2;}
            // Encima, la foto del material de verdad, con medidas reales.
            vec4 ph=vec4(1.,1.,1.,.5);
            if(k<.5){ph=box(0.,o,2.2);ph.rgb/=.72;sR=mix(sR,.9,1.-ph.g);sB=.004;}
            else if(k<1.5){
              // Una sola tabla de la foto, con la veta a lo largo de cada pieza.
              float ac=abs(fract((w.x+w.y)*2.6)*2.-1.);
              ph=texture(surf,vec3(.455+.085*(ac-.5)*2.,al*.7+vSeed,5.));ph.rgb=surfLin(ph.rgb)/vec3(.34,.25,.155);sB=.006;}
            else if(k<2.5){ph=box(22.,o,.55);ph.rgb/=.49;ph.rgb=mix(vec3(1.),ph.rgb,1.5);sB=.0022;}
            else if(k<3.5){ph=box(16.,o,1.6);ph.rgb/=.27;sB=.014;}
            else if(k<4.5){ph=box(20.,o,1.9);diffuseColor.rgb=mix(diffuseColor.rgb*4.,vec3(1.05,1.,.95),.6);sB=.007;}
            else if(k<5.5){ph=box(0.,o,1.3);ph.rgb/=.72;sB=.003;}
            else if(k>7.5&&k<8.5){ph=mix(box(20.,o,1.7),box(23.,o,1.4),smoothstep(.35,.6,big));diffuseColor.rgb=mix(diffuseColor.rgb*5.,vec3(.95,.9,.86),.6);sB=.01;}
            if(k<5.5||(k>7.5&&k<8.5)){diffuseColor.rgb*=clamp(ph.rgb,.12,2.4);sH=ph.a*sB*(1.-smoothstep(9.,26.,length(vViewPosition)));}
            // Colores gastados por el sol: menos saturados y un punto más bajos.
            if(k<6.5||k>7.5){float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,k>1.5&&k<2.5?.7:.78)*(k>8.5?.82:.66);}
            // Mugre y sombra propia contra el piso.
            diffuseColor.rgb*=mix(.62,1.,smoothstep(-.02,.22,vObj.y+(vObj.y<-.03?1.:0.)))*vDim;
          }`,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(sB>0.)normal=lean(normal,-vViewPosition,sH,faceDirection);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*sE*1.6;');
  };
  m.customProgramCacheKey = () => 'props';
  return m;
}
const _m = new T.Matrix4(),
  _q = new T.Quaternion(),
  _p = new T.Vector3(),
  _s = new T.Vector3(),
  _e = new T.Euler(),
  _c = new T.Color(),
  _v = new T.Vector3();
const _s2 = new T.Matrix4(),
  _fall = new T.Matrix4();
const within = (x, y, z) => rooms.some((r) => x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1 && y > r.y0 - 0.2 && y < r.y1 + 0.2);

// Filas de bolsas de arena alrededor del cuerpo macizo de cada trinchera.
function sandbags(list) {
  for (const o of objects) {
    if (o.kind !== 'bags') continue;
    const vert = o.d > o.w,
      L = max(o.w, o.d),
      W = min(o.w, o.d),
      n = Math.max(1, Math.round(L / 0.62)),
      rnd = seeded(((o.x + 900) * 31 + (o.z + 900) * 77) | 0);
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + ((i + 0.5) * L) / n,
        X = o.x + (vert ? 0 : a),
        Z = o.z + (vert ? a : 0),
        top = o.y + o.h + 0.14 * (height(X, Z) - height(o.x, o.z)),
        low = min(height(X, Z), height(X + (vert ? 0.3 : 0), Z + (vert ? 0 : 0.3))) - 0.06,
        rows = Math.max(2, Math.round((top - low) / 0.18)),
        sy = (top - low) / rows / 0.18;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2 ? 0.5 : 0) * (L / n);
        if (r % 2 && i === n - 1) {
          // Medias bolsas en las dos puntas: la fila queda trabada y pareja.
          for (const e of [-1, 1]) {
            const q = e * (L / 2 - L / n / 4);
            list.push({ k: 'saco', x: o.x + (vert ? 0 : q), y: low + (r * (top - low)) / rows, z: o.z + (vert ? q : 0), yaw: vert ? PI / 2 : 0, s: [(L / n / 0.62) * 0.54, sy * 1.05, (W / 0.66) * 1.05], c: 0xffffff });
          }
          continue;
        }
        const X2 = X + (vert ? 0 : off),
          Z2 = Z + (vert ? off : 0);
        list.push({ k: 'saco', x: X2, y: low + (r * (top - low)) / rows, z: Z2, yaw: (vert ? PI / 2 : 0) + (rnd() - 0.5) * 0.09, s: [(L / n / 0.62) * 1.02, sy * 1.06, (W / 0.66) * (1.04 + rnd() * 0.05)], c: 0xffffff });
      }
    }
  }
}
// Sombras de contacto en los rincones de cada ambiente, un solo dibujo para todo el mapa.
function corners(scene) {
  const pos = [],
    col = [],
    idx = [];
  const quad = (a, b, c, d, k) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    col.push(0, 0, 0, k, 0, 0, 0, k, 0, 0, 0, 0, 0, 0, 0, 0);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const g = 0.016;
  for (const { x0, x1, y0, y1, z0, z1, round } of rooms) {
    if (round) continue; // sin rincones
    const a = x0 + g,
      b = x1 - g,
      c = z0 + g,
      d = z1 - g;
    for (const [y, w, k] of [[y0 + 0.02, 0.7, 0.5], [y1 - g, 0.8, 0.42]]) {
      quad([a, y, c], [b, y, c], [b, y, c + w], [a, y, c + w], k), quad([a, y, d], [b, y, d], [b, y, d - w], [a, y, d - w], k);
      quad([a, y, c], [a, y, d], [a + w, y, d], [a + w, y, c], k), quad([b, y, c], [b, y, d], [b - w, y, d], [b - w, y, c], k);
    }
    for (const [x, q] of [[a, 1], [b, -1]])
      for (const [z, r] of [[c, 1], [d, -1]]) quad([x, y0, z], [x, y1, z], [x + q * 0.6, y1, z], [x + q * 0.6, y0, z], 0.36), quad([x, y0, z], [x, y1, z], [x, y1, z + r * 0.6], [x, y0, z + r * 0.6], 0.36);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.frustumCulled = false;
  m.renderOrder = 1;
  scene.add(m);
}
// Haces de sol que entran por las ventanas, con polvo flotando.
function shafts(scene, light, noise) {
  const pos = [],
    fade = [],
    idx = [];
  for (const p of panes) {
    const nx = p.along ? 0 : 1,
      nz = p.along ? 1 : 0;
    for (const s of [-1, 1]) {
      // s: hacia adentro.
      const r = rooms.find((q) => p.x + nx * s * 0.5 > q.x0 && p.x + nx * s * 0.5 < q.x1 && p.z + nz * s * 0.5 > q.z0 && p.z + nz * s * 0.5 < q.z1 && p.y + 0.4 > q.y0 && p.y + 0.4 < q.y1);
      if (!r || -(light.x * nx + light.z * nz) * s < 0.12) continue;
      const w = p.w / 2 - 0.04,
        at = [[-w, 0.05], [w, 0.05], [w, p.h - 0.05], [-w, p.h - 0.05]].map(([a, h]) => [p.x + (p.along ? a : 0), p.y + h, p.z + (p.along ? 0 : a)]);
      const i = pos.length / 3;
      for (const [x, y, z] of at) {
        const t = min((y - r.y0) / light.y, 5.5);
        pos.push(x, y, z, x - light.x * t, y - light.y * t, z - light.z * t);
        fade.push(1, 0);
      }
      for (let k = 0; k < 4; k++) {
        const a = i + k * 2,
          b = i + ((k + 1) % 4) * 2;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
      idx.push(i, i + 4, i + 5, i, i + 5, i + 1); // plano del medio, para que tenga cuerpo
    }
  }
  if (!pos.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('fade', new T.Float32BufferAttribute(fade, 1));
  g.setIndex(idx);
  const mat = new T.ShaderMaterial({
    uniforms: { grain: { value: noise }, time: { value: 0 }, tone: { value: new T.Color(desert ? 0xffd39a : 0xffe6bd) } },
    vertexShader: 'attribute float fade;varying float vF;varying vec3 vP;varying float vD;void main(){vF=fade;vP=position;vec4 m=viewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform sampler2D grain;uniform float time;uniform vec3 tone;varying float vF;varying vec3 vP;varying float vD;
      void main(){
        float n=texture2D(grain,vP.xy*.35+vP.z*.21+time*.006).r;
        vec2 g=(vP.xy+vP.zz*vec2(.6,.3))*16.+vec2(time*.12,-time*.2);vec2 c=floor(g),f=fract(g)-.5;
        float h=fract(sin(dot(c,vec2(12.9,78.2)))*43758.5);
        float mote=smoothstep(.16,.02,length(f-(h-.5)*.6))*step(.93,h)*(1.-smoothstep(3.,8.,vD));
        float a=(.03+.055*n)*smoothstep(0.,.75,vF)*(1.-smoothstep(16.,30.,vD))*smoothstep(.2,1.,vD);
        gl_FragColor=vec4(tone,a+mote*.3*vF);
      }`,
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  });
  const m = new T.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  scene.add(m);
  return mat.uniforms.time;
}

export function furnish(scene, light, mobile) {
  const noise = noiseTexture(),
    mat = surface(noise),
    all = props.slice(),
    kinds = new Map();
  for (const o of objects) if (o.kind === 'case') all.push({ k: 'cajon', x: o.x, y: o.y + 0.03, z: o.z, yaw: 0, s: [o.w, o.h - 0.03, o.d] });
  sandbags(all);
  for (const p of all) {
    if (!kinds.has(p.k)) kinds.set(p.k, []);
    const s = Array.isArray(p.s) ? p.s : [p.s, p.s, p.s],
      flat = p.k === 'lampara' || p.k === 'aire' || p.k === 'tanque' || p.k === 'cantero' || p.k === 'saco';
    // Lo que apoya afuera acompaña la pendiente.
    const m = new T.Matrix4().compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, p.yaw, 0)), _s.set(...s));
    if (LEAN[p.k]) {
      const e = LEAN[p.k],
        n = _v.set(height(p.x - e, p.z) - height(p.x + e, p.z), 2 * e, height(p.x, p.z - e) - height(p.x, p.z + e)).normalize();
      if (abs(p.y - height(p.x, p.z)) < 0.6) {
        m.premultiply(new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z)).premultiply(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n.clone())));
        // En una loma las puntas quedarían en el aire: se hunde hasta que apoyan.
        let gap = 0;
        const c = sin(p.yaw) * e * 1.6,
          d = cos(p.yaw) * e * 1.6,
          own = height(p.x, p.z);
        for (const t of e > 0.9 ? [-1, 1] : []) gap = max(gap, own - (n.x * c * t + n.z * d * t) / n.y - height(p.x + c * t, p.z + d * t));
        m.premultiply(new T.Matrix4().makeTranslation(p.x, own - 0.03 - min(0.35, gap), p.z));
      }
    } else if (RUN[p.k]) {
      const e = RUN[p.k],
        c = cos(p.yaw),
        n = sin(p.yaw);
      // Se cizalla: los postes quedan a plomo y los hilos acompañan la bajada.
      _s2.identity().elements[1] = (height(p.x + c * e, p.z - n * e) - height(p.x - c * e, p.z + n * e)) / (2 * e);
      m.multiply(_s2);
    }
    const techado = p.k !== 'saco' && within(p.x, p.y + (p.k === 'lampara' || p.k === 'tubo' ? -0.3 : 0.1), p.z) ;
    const dim = techado ? 0.74 : 1;
    kinds.get(p.k).push({ techado, x: p.x, y: p.y, z: p.z, m, c: p.c === undefined || p.k === 'cuadro' ? 0xffffff : p.k === 'cama' || p.k === 'catre' ? [0x7d3a34, 0x3f6480, 0x5d6b3a, 0xb8862f][p.c % 4] : p.c, dim, solid: p.solid });
  }
  const sets = [];
  const make = (name, count, lo, cast) => {
    const g = lo === 2 ? name === 'molino_agua' ? mold(name, true) : coarse(mold(name, true)) : lo && mobile && name === 'saco' ? merged(mold(name, true), 5) : name === 'trigo' ? wheat(mold(name, lo), mobile, lo) : mold(name, lo);
    g.setAttribute('aDim', new T.InstancedBufferAttribute(new Float32Array(count).fill(1), 1).setUsage(T.DynamicDrawUsage));
    const mesh = new T.InstancedMesh(g, mat, count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, _c.set(0xffffff));
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  };
  const thin = new Set(['casquillos', 'papeles', 'tubo', 'hierros', 'radiador', 'pizarron', 'cartelera', 'ladrillos', 'alfombra', 'cuadro', 'tapiz', 'lampara', 'almohadon']);
  for (const [k, list] of kinds) {
    const cap = min(list.length, k === 'saco' ? (mobile ? 700 : 2200) : CROPS.has(k) ? (mobile ? 700 : 1700) : 260);
    sets.push({ k, list, cap, hi: make(k, min(list.length, k === 'saco' ? 400 : CROPS.has(k) ? 320 : 60), false, !thin.has(k)), lo: make(k, cap, true, !thin.has(k) && !CROPS.has(k) && !(mobile && k === 'saco')), fa: GRIDS[k] ? make(k, list.length, 2, false) : null, alto: 0, far: FAR[k] ?? 60, near: k === 'trigo' && mobile ? 7.5 : (NEAR[k] ?? 11) });
  }
  // Tamaño de cada cosa: una maceta a cien metros no llega a tres puntos en la pantalla de un teléfono.
  for (const s of sets) {
    const g = s.lo.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    s.alto = g.boundingBox.getSize(_v).length() * s.list.reduce((a, o) => max(a, o.m.getMaxScaleOnAxis()), 0);
  }
  // Puertas: dos hojas por vano. a: apertura actual (0 a 1).
  const leaves = [make('hoja', doors.length * 2 || 1, false, true), make('hoja', doors.length * 2 || 1, true, true)],
    swing = doors.map(() => 0);
  // Vidrios enteros y rotos.
  const quad = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    glassMat = new T.MeshStandardMaterial({ color: 0x9fb8bd, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.5 }),
    whole = new T.InstancedMesh(quad, glassMat, panes.length || 1),
    shard = new T.InstancedMesh(mold('roto'), new T.MeshStandardMaterial({ color: 0xc5d8da, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.55, side: T.DoubleSide }), panes.length || 1);
  shard.geometry.deleteAttribute('color');
  let glassDirty = true;
  for (const m of [whole, shard]) (m.frustumCulled = false), (m.renderOrder = 3), (m.count = 0), scene.add(m);
  corners(scene);
  const dust = shafts(scene, light, noise);
  let tier = 2,
    spare = 1, // mapa más despejado, en MUY BAJA
    lx = 1e9,
    lz = 1e9,
    lyaw = 9,
    last = 0;
  // Matas por celdas de 4 m, para aplastarlas donde pasa un vehículo.
  const rows = new Map(),
    ck = (x, z) => floor(x / 4) * 1000 + floor(z / 4);
  for (const k of CROPS)
    for (const o of kinds.get(k) || []) {
      const q = ck(o.x, o.z);
      if (!rows.has(q)) rows.set(q, []);
      rows.get(q).push(o);
    }
  // Acostado hacia donde empujó el vehículo (yaw), al ras del suelo.
  const flat = (o, yaw, ang) => {
    o.m0 = o.m.clone();
    _fall.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(cos(yaw), 0, -sin(yaw)), ang));
    _fall.setPosition(o.x, height(o.x, o.z) + 0.05, o.z);
    o.m.premultiply(_s2.makeTranslation(-o.x, -height(o.x, o.z), -o.z)).premultiply(_fall);
  };
  let stale = false;
  // Aplastado: queda chato en el lugar, algo torcido.
  function smash(b) {
    for (const [k, list] of kinds)
      if (!CROPS.has(k))
        for (const o of list) {
          if (o.down || o.solid || abs(o.x - b.x) > b.w / 2 + 0.3 || abs(o.z - b.z) > b.d / 2 + 0.3 || o.y > b.y + b.h + 0.3 || o.y < b.y - 0.6) continue;
          o.m0 = o.m.clone();
          o.down = true;
          const g = height(o.x, o.z);
          _fall.makeRotationFromEuler(_e.set(0.09 * sin(o.x * 7), 0.4 * sin(o.z * 5), 0.09 * cos(o.x * 5 + o.z)));
          _fall.multiply(_s2.makeScale(1.12, 0.13, 1.12)).setPosition(o.x, g + 0.03, o.z);
          o.m.premultiply(_s2.makeTranslation(-o.x, -g, -o.z)).premultiply(_fall);
          stale = true;
        }
  }
  function mend() {
    for (const list of kinds.values()) for (const o of list) if (o.m0) (o.m = o.m0), (o.m0 = null), (o.down = false);
    stale = true;
  }
  function crush(x, z, yaw, hw, hd) {
    const c = cos(yaw),
      n = sin(yaw);
    let hits = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const o of rows.get(ck(x + i * 4, z + j * 4)) || []) {
          if (o.down) continue;
          const dx = o.x - x,
            dz = o.z - z;
          if (abs(dx * c - dz * n) > hw + 0.15 || abs(dx * n + dz * c) > hd) continue;
          o.down = true;
          flat(o, yaw + PI + ((o.x * 7.3) % 1) * 0.7, 1.38);
          hits++;
        }
    if (hits) stale = true;
    return hits;
  }
  const put = (mesh, i, o) => {
    if (o.solid?.fallen && !o.down) (o.down = true), flat(o, o.solid.fallYaw || 0, 1.45);
    else if (o.down && o.solid && !o.solid.fallen) (o.m = o.m0), (o.down = false);
    mesh.setMatrixAt(i, o.m);
    mesh.setColorAt(i, _c.set(o.c));
    mesh.geometry.attributes.aDim.array[i] = o.dim;
  };
  const flush = (mesh, n) => {
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = mesh.geometry.attributes.aDim.needsUpdate = true;
  };
  function update(t, dt, cam) {
    if (dust) dust.value = t;
    const p = cam.position;
    cam.getWorldDirection(_v);
    const yaw = Math.atan2(_v.x, _v.z),
      turn = abs(Math.atan2(sin(yaw - lyaw), cos(yaw - lyaw))),
      zoom = min(3, 60 / max(12, cam.fov)); // con mira telescópica se ve más lejos
    const moved = hypot(p.x - lx, p.z - lz) > 1.6 || turn > 0.2 || t - last > 0.5 || stale;
    stale = false;
    if (moved) {
      (lx = p.x), (lz = p.z), (lyaw = yaw), (last = t);
      const k = REACH[tier] * spare * zoom,
        fx = sin(yaw),
        fz = cos(yaw),
        // Lo que queda fuera de la pantalla, con margen para el giro que falta para volver a contar. Mirando muy
        // arriba o muy abajo entra más ancho.
        lado = tier > 1 || abs(_v.y) > 0.5 ? 0.12 : max(0.12, cos(min(1.45, Math.atan(Math.tan((cam.fov * PI) / 360) * cam.aspect) + 0.3))),
        dentro = ADENTRO[tier] * (spare < 1 ? 0.8 : 1) * zoom;
      for (const s of sets) {
        const far = s.fa ? min(SEEN, tier > 1 ? 1e9 : s.alto * (spare < 1 ? 85 : 130)) * max(1, zoom) : s.far * k,
          near = s.near * (tier < 2 ? 0.6 : 1) * (spare < 1 ? 0.45 : 1) * zoom,
          mid = s.fa ? max(near, min(s.far, MID[tier] * (spare < 1 ? 0.6 : 1) * zoom)) : far;
        let n = 0,
          m = 0,
          e = 0;
        for (const o of s.list) {
          const dx = o.x - p.x,
            dz = o.z - p.z;
          if (abs(dx) > far || abs(dz) > far) continue;
          const d = hypot(dx, dz);
          // Atrás de la cámara solo queda lo cercano, por la sombra.
          if (d > far || (d > 14 && dx * fx + dz * fz < d * lado) || (o.techado && d > dentro)) continue;
          if (d < near && n < s.hi.instanceMatrix.count) put(s.hi, n++, o);
          else if (d < mid && m < s.cap) put(s.lo, m++, o);
          else if (s.fa) put(s.fa, e++, o);
        }
        flush(s.hi, n), flush(s.lo, m);
        if (s.fa) flush(s.fa, e);
      }
    }
    // Las hojas giran hacia adentro, con un envión corto.
    let n = 0,
      m = 0;
    const reach = 130 * REACH[tier] * spare * zoom;
    for (const d of doors) {
      const goal = d.solid.fallen ? 1 : 0;
      if (swing[d.i] !== goal) swing[d.i] += max(-dt * 2.2, min(dt * 5, goal - swing[d.i]));
      const dist = hypot(d.x - p.x, d.z - p.z);
      if (dist > reach) continue;
      const a = swing[d.i],
        ang = 1.75 * a * (2 - a) + 0.05 * sin(a * 9) * (1 - a),
        base = d.along ? 0 : PI / 2;
      for (const s of [-1, 1]) {
        // s: hoja izquierda o derecha; la bisagra va contra el marco.
        const hx = d.x + (d.along ? s * d.w * 0.5 : 0),
          hz = d.z + (d.along ? 0 : s * d.w * 0.5);
        const face = (d.along ? s < 0 : s > 0) ? base : base + PI;
        const dir = (d.along ? s * d.out : s * d.out) * ang * (d.along ? 1 : -1);
        _m.compose(_p.set(hx, d.y, hz), _q.setFromEuler(_e.set(0, face + dir * -1, 0)), _s.set(d.w * 0.496, d.h, 1));
        const mesh = leaves[dist < 13 * zoom ? 0 : 1],
          i = mesh === leaves[0] ? n++ : m++;
        mesh.setMatrixAt(i, _m);
        mesh.setColorAt(i, _c.set(d.c));
      }
    }
    flush(leaves[0], n), flush(leaves[1], m);
    if (glassDirty) {
      glassDirty = false;
      let a = 0,
        b = 0;
      for (const g of panes) {
        _m.compose(_p.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(0, g.along ? 0 : PI / 2, 0)), _s.set(g.w, g.h, 1));
        if (g.broken) shard.setMatrixAt(b++, _m);
        else whole.setMatrixAt(a++, _m);
      }
      whole.count = a;
      shard.count = b;
      whole.instanceMatrix.needsUpdate = shard.instanceMatrix.needsUpdate = true;
    }
  }
  return { update, crush, smash, mend, mat, setTier: (q) => ((tier = q), (lx = 1e9)), sparse: (on) => ((spare = on ? 0.6 : 1), (lx = 1e9)), glass: () => (glassDirty = true) };
}
