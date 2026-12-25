// Pasto en anillos. Cerca, matas chicas y tupidas; después, matas más anchas y separadas; lejos, manchones anchos
// que se confunden con el suelo. Cada mata aparece y se va a su propia distancia y creciendo de a poco, y cuanto
// más lejos más toma el color exacto del suelo que tiene abajo: así no se ve dónde empieza ni dónde termina.
// Las matas viven en una grilla que da la vuelta sobre sí misma: al caminar solo se calculan las que entran.
import * as T from 'three';
const { floor, max, min, sin, cos } = Math;
// Los que pisan cerca: x, z, radio y fuerza. Las matas se abren a su paso (main.js los pone cada cuadro).
export const FEET = 6;
export const feet = { value: Array.from({ length: FEET }, () => new T.Vector4(0, 0, 0, 0)) };
const wrap = (i, m) => ((i % m) + m) % m;

// land: textura del color del suelo (alfa: tierra); half: medio ancho y medio largo del mapa.
export function grassMaterial(H, tex, { time, land, half, wind = 0.061, fan = false }) {
  const u = { soft: { value: 5 }, inA: { value: -2 }, inB: { value: -1 }, outA: { value: 10 }, outB: { value: 20 }, blend: { value: new T.Vector2(6, 40) } },
    m = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.405, side: T.DoubleSide, vertexColors: true });
  m.userData.ring = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { tuftTime: time, land: { value: land }, landHalf: { value: half } });
    s.vertexShader =
      'uniform float tuftTime,inA,inB,outA,outB,soft;uniform sampler2D land;uniform vec2 landHalf,blend;varying vec4 vLand;varying float vTop;varying vec2 root2;\n' +
      s.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `// Las que no se ven (atrás, a los costados o todavía sin crecer) terminan acá: tres de cada cuatro.
        vec2 root=instanceMatrix[3].xz;
        float away=length(root-cameraPosition.xz),own=fract(sin(dot(root,vec2(12.9898,78.233)))*43758.5453);
        // Aparece y se va creciendo muy de a poco, cada mata en su lugar del anillo.
        float a0=mix(inA,inB,own),b0=mix(outA,outB,own);
        float grown=smoothstep(a0,a0+soft*.7,away)*(1.-smoothstep(b0-soft,b0,away));
        vec4 there=projectionMatrix*viewMatrix*vec4(instanceMatrix[3].xyz,1.);
        if(grown<.02||there.w<-4.||abs(there.x)>there.w+4.*projectionMatrix[0][0]){gl_Position=vec4(0.,0.,2.,1.);return;}
        #include <beginnormal_vertex>`,
      ).replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 foot=(instanceMatrix*vec4(position.x,0.,position.z,1.)).xz;
        vec4 soil=textureLod(land,(foot+landHalf)/(2.*landHalf),0.);
        // En los caminos y patios de tierra ralea hasta desaparecer.
        grown*=1.-smoothstep(.34,.72,soil.a);
        vTop=position.y;root2=fract(root*.37)*6.28;
        vLand=vec4(soil.rgb,smoothstep(blend.x,blend.y,away));
        float wide=length(instanceMatrix[0].xyz);
        // El pasto no se abre ni se aplasta con nadie: queda siempre parado.
        transformed.y*=grown;
        transformed.x+=${wind.toFixed(3)}*transformed.y*sin(tuftTime*1.7+dot(root,vec2(.61,.44)))/max(.6,wide);
      `,
      );
    s.fragmentShader =
      'varying vec4 vLand;varying float vTop;varying vec2 root2;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // De lejos los mipmaps adelgazan las hojas: se recupera la cobertura.
          vec2 tx=dFdx(vMapUv)*512.,ty=dFdy(vMapUv)*512.;
          diffuseColor.a*=1.+.3*max(0.,.5*log2(max(dot(tx,tx),dot(ty,ty))));
          // El pie de la mata termina en hojitas desparejas, no en una línea recta.
          diffuseColor.a*=smoothstep(0.,.16,vTop+.045*sin(vMapUv.x*71.)+.035*sin(vMapUv.x*173.));
          // Los costados también terminan en hojas desparejas: si no, desde arriba se ve el borde recto del plano.
          diffuseColor.a*=smoothstep(.0,.07,.5-abs(vMapUv.x-.5)-.05-.035*sin(vTop*31.+root2.x)-.03*sin(vTop*67.+root2.y));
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
    this.mesh.renderOrder = 3; // antes que el suelo: lo que tapa no se pinta dos veces
    this.cells = new Int32Array(most * most * 2);
    this.n = 0;
    this.u = this.v = NaN;
    this.pending = false;
    scene.add(this.mesh);
  }
  // reach: hasta dónde llega. from: dónde empieza (la mitad aparece antes). thin: fracción del alcance donde empieza a ralear.
  // room: hasta dónde puede llegar sin rehacer la grilla. El cambio de alcance se hace andando (glide), nunca de golpe.
  size(reach, from = -9, thin = 0.5, room = reach) {
    const n = min(this.most, 2 * Math.ceil(room / this.step / 2) * 2),
      edge = max(0, (n / 2 - 4) * this.step),
      out = min(reach, edge);
    this.goal = { outB: out, outA: out * thin, inA: from < 0 ? -40 : from * 0.55, inB: from < 0 ? -30 : from, soft: min(30, max(5, out * 0.42)) };
    this.want = n;
    if (!this.n || !this.moved) this.jump();
    else if (n > this.n) this.grid(n);
  }
  grid(n) {
    this.n = n;
    this.mesh.count = n * n;
    this.cells.fill(0x7fffffff);
    this.u = NaN;
    this.whole = true; // la primera pasada, entera
  }
  jump() {
    const r = this.mesh.material.userData.ring;
    for (const k in this.goal) r[k].value = this.goal[k];
    if (this.n !== this.want) this.grid(this.want);
    this.mesh.visible = this.n > 0 && this.goal.outB > 0;
  }
  // Acerca el alcance al pedido, en unos tres segundos.
  glide(dt) {
    this.moved = true;
    if (!this.goal) return;
    const r = this.mesh.material.userData.ring;
    let far = 0;
    for (const k in this.goal) {
      const d = this.goal[k] - r[k].value,
        s = max(2, Math.abs(this.goal.outB - r.outB.value)) * dt * 0.9;
      r[k].value += max(-s, min(s, d));
      far = max(far, Math.abs(this.goal[k] - r[k].value));
    }
    this.mesh.visible = r.outB.value > 0.5;
    if (far > 0.01) return;
    this.goal = null;
    if (this.want < this.n) this.grid(this.want);
  }
  // Devuelve cuántas matas calculó. budget: tope por cuadro; lo que falta queda para el siguiente.
  update(x, z, budget) {
    const { n, step } = this;
    if (!n) return 0;
    if (this.whole) (budget = 1e9), (this.whole = false);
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
