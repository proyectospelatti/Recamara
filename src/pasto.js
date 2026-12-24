// Pasto en anillos. Cerca, matas chicas y tupidas; después, matas más anchas y separadas; lejos, manchones anchos
// que se confunden con el suelo. Cada mata aparece y se va a su propia distancia y creciendo de a poco, y cuanto
// más lejos más toma el color exacto del suelo que tiene abajo: así no se ve dónde empieza ni dónde termina.
// Las matas viven en una grilla que da la vuelta sobre sí misma: al caminar solo se calculan las que entran.
import * as T from 'three';
const { floor, max, min, sin, cos } = Math;
// Los que pisan cerca: x, z, radio y fuerza. El pasto y las matas se abren a su paso (main.js los pone cada cuadro).
export const FEET = 6;
export const feet = { value: Array.from({ length: FEET }, () => new T.Vector4(0, 0, 0, 0)) };
export const PART = `uniform vec4 feet[${FEET}];
// Cuánto corre a un punto lo que pasa cerca: hacia afuera, y cuánto lo aplasta.
vec3 parting(vec2 at){vec3 o=vec3(0.);for(int i=0;i<${FEET};i++){vec4 f=feet[i];if(f.w<=0.)continue;vec2 d=at-f.xy;float l=length(d),k=f.w*(1.-smoothstep(f.z*.25,f.z,l));o+=vec3(d/max(l,.05)*k,k);}return o;}
`;
const wrap = (i, m) => ((i % m) + m) % m;

// land: textura del color del suelo (alfa: tierra); half: medio ancho y medio largo del mapa.
export function grassMaterial(H, tex, { time, land, half, wind = 0.061, fan = false }) {
  const u = { inA: { value: -2 }, inB: { value: -1 }, outA: { value: 10 }, outB: { value: 20 }, blend: { value: new T.Vector2(6, 40) } },
    m = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.405, side: T.DoubleSide, vertexColors: true });
  m.userData.ring = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { tuftTime: time, land: { value: land }, landHalf: { value: half }, feet });
    s.vertexShader =
      'uniform float tuftTime,inA,inB,outA,outB;uniform sampler2D land;uniform vec2 landHalf,blend;varying vec4 vLand;varying float vTop;\n' +
      PART +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 root=instanceMatrix[3].xz,foot=(instanceMatrix*vec4(position.x,0.,position.z,1.)).xz;
        float away=length(root-cameraPosition.xz),own=fract(sin(dot(root,vec2(12.9898,78.233)))*43758.5453);
        // Aparece y se va creciendo, cada mata en su lugar del anillo.
        float a0=mix(inA,inB,own),b0=mix(outA,outB,own);
        float grown=smoothstep(a0,a0+5.,away)*(1.-smoothstep(b0-5.,b0,away));
        vec4 soil=textureLod(land,(foot+landHalf)/(2.*landHalf),0.);
        // En los caminos y patios de tierra ralea hasta desaparecer.
        grown*=1.-smoothstep(.34,.72,soil.a);
        vTop=position.y;
        vLand=vec4(soil.rgb,smoothstep(blend.x,blend.y,away));
        float wide=length(instanceMatrix[0].xyz);
        vec3 push=away<9.?parting(root):vec3(0.);
        transformed.y*=grown*(1.-.55*min(1.,push.z));
        transformed.x+=${wind.toFixed(3)}*transformed.y*sin(tuftTime*1.7+dot(root,vec2(.61,.44)))/max(.6,wide);
        if(push.z>0.){vec3 ax=instanceMatrix[0].xyz/(wide*wide);vec3 az=instanceMatrix[2].xyz/dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz);transformed.x+=dot(ax.xz,push.xy)*.34*position.y;transformed.z+=dot(az.xz,push.xy)*.34*position.y;}
      `,
      );
    s.fragmentShader =
      'varying vec4 vLand;varying float vTop;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // De lejos los mipmaps adelgazan las hojas: se recupera la cobertura.
          vec2 tx=dFdx(vMapUv)*512.,ty=dFdy(vMapUv)*512.;
          diffuseColor.a*=1.+.3*max(0.,.5*log2(max(dot(tx,tx),dot(ty,ty))));
          // El pie de la mata termina en hojitas desparejas, no en una línea recta.
          diffuseColor.a*=smoothstep(0.,.16,vTop+.045*sin(vMapUv.x*71.)+.035*sin(vMapUv.x*173.));
${fan ? `          // Las hojas nacen juntas y se abren: sin esto el pie se ve como una tabla.
          diffuseColor.a*=1.-smoothstep(-.05,.05,abs(vMapUv.x-.5)-(.13+.72*vTop+.05*sin(vTop*37.+vMapUv.x*19.)));` : ''}
          // Una hoja vista de canto sería un palito: se borra.
          vec3 cut=cross(dFdx(vViewPosition),dFdy(vViewPosition));
          diffuseColor.a*=smoothstep(.05,.3,abs(dot(cut,vViewPosition))/max(1e-9,length(cut)*length(vViewPosition)));
          float leaf=dot(diffuseColor.rgb,vec3(.3,.59,.11));`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,vLand.rgb*mix(.66,1.24,vTop)*mix(.74,1.26,smoothstep(.04,.26,leaf)),mix(.2,.94,vLand.a));`,
        )
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(normal*.18*(1.-vLand.a)+mat3(viewMatrix)*vec3(0.,1.,0.));');
  };
  m.customProgramCacheKey = () => 'pradera' + wind + fan;
  return H.skin(m, 'hoja');
}

// Una grilla de n × n matas alrededor de la cámara. make(i, j) devuelve la mata de esa celda, o nada.
export class Ring {
  constructor(scene, geo, mat, most, step, make) {
    this.most = most;
    this.step = step;
    this.make = make;
    this.mesh = new T.InstancedMesh(geo, mat, most * most);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(most * most * 3).fill(1), 3).setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.cells = new Int32Array(most * most * 2);
    this.n = 0;
    this.u = this.v = NaN;
    this.pending = false;
    scene.add(this.mesh);
  }
  // reach: hasta dónde llega. from: dónde empieza (la mitad aparece antes). thin: fracción del alcance donde empieza a ralear.
  size(reach, from = -9, thin = 0.5) {
    const n = min(this.most, 2 * Math.ceil(reach / this.step / 2) * 2);
    this.n = n;
    this.reach = reach;
    this.mesh.visible = n > 0;
    this.mesh.count = n * n;
    this.cells.fill(0x7fffffff);
    this.u = NaN;
    const r = this.mesh.material.userData.ring,
      edge = max(0, (n / 2 - 4) * this.step);
    r.outB.value = min(reach, edge);
    r.outA.value = r.outB.value * thin;
    r.inA.value = from < 0 ? -20 : from * 0.55;
    r.inB.value = from < 0 ? -10 : from;
  }
  // Devuelve cuántas matas calculó. budget: tope por cuadro; lo que falta queda para el siguiente.
  update(x, z, budget) {
    const { n, step } = this;
    if (!n) return 0;
    const u = 4 * floor(x / (4 * step)) + 2,
      v = 4 * floor(z / (4 * step)) + 2;
    if (u === this.u && v === this.v && !this.pending) return 0;
    this.u = u;
    this.v = v;
    this.pending = false;
    const h = n / 2,
      M = this.mesh.instanceMatrix.array,
      C = this.mesh.instanceColor.array,
      cells = this.cells;
    let done = 0;
    for (let i = u - h; i < u + h; i++) {
      const row = wrap(i, n) * n;
      for (let j = v - h; j < v + h; j++) {
        const k = row + wrap(j, n);
        if (cells[2 * k] === i && cells[2 * k + 1] === j) continue;
        if (done >= budget) {
          this.pending = true;
          continue;
        }
        cells[2 * k] = i;
        cells[2 * k + 1] = j;
        done++;
        if (!this.make(i, j, M, 16 * k, C, 3 * k)) M.fill(0, 16 * k, 16 * k + 16);
      }
    }
    if (done) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
    return done;
  }
}
// Matriz de una mata: girada, y con la base acostada sobre la pendiente (las anchas no quedan volando).
export function plant(M, o, x, y, z, w, h, turn, height, lie) {
  const c = w * cos(turn),
    s = w * sin(turn);
  M[o] = c;
  M[o + 1] = lie ? height(x + c / 2, z - s / 2) - height(x - c / 2, z + s / 2) : 0;
  M[o + 2] = -s;
  M[o + 3] = 0;
  M[o + 4] = 0;
  M[o + 5] = h;
  M[o + 6] = 0;
  M[o + 7] = 0;
  M[o + 8] = s;
  M[o + 9] = lie ? height(x + s / 2, z + c / 2) - height(x - s / 2, z - c / 2) : 0;
  M[o + 10] = c;
  M[o + 11] = 0;
  M[o + 12] = x;
  M[o + 13] = y;
  M[o + 14] = z;
  M[o + 15] = 1;
}
