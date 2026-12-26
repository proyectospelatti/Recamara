// Hojas que saltan de arbustos, macetas, sembrados y copas cuando algo detona cerca. Cada hoja se escribe una sola vez,
// al soltarse (de dónde sale, con qué envión y cuándo toca el piso); de ahí en más la mueve la placa de video. Todas
// van en un solo dibujo, y cuando no hay ninguna en el aire no se dibuja nada.
import * as T from 'three';
import { bushesNear } from './matorrales.js';
import { objects, props, height, desert } from './map.js';
const { random, min, max, hypot, exp, PI, floor } = Math;
const rnd = (a, b) => a + random() * (b - a);
const PLANTAS = { maceta: [0.5, 5], cantero: [0.4, 9], maiz: [1.1, 5], girasol: [0.9, 4], trigo: [0.5, 2], vid: [0.8, 6], arbusto_seco: [0.5, 6] }; // alto de las hojas y cuántas
const VERDES = desert ? [0x8a8450, 0x77754f, 0xa8935c, 0x6d6a42] : [0x4f6a2c, 0x5f7d35, 0x3f5a2c, 0x7d8a3c, 0x8a7a3c];
const CAE = 1.25, // metros por segundo a los que cae una hoja sola
  FRENO = 2.1;
const lado = 16, baldes = new Map();
const balde = (x, z) => floor(x / lado) * 4096 + floor(z / lado);
let listo = false;
function ordenar() {
  listo = true;
  const pon = (o) => {
    const k = balde(o.x, o.z);
    baldes.has(k) ? baldes.get(k).push(o) : baldes.set(k, [o]);
  };
  for (const o of objects) if (o.kind === 'tree') pon({ x: o.x, z: o.z, y: o.y + o.h * 0.62, r: o.h * 0.24, n: 26 });
  for (const p of props) if (PLANTAS[p.k]) pon({ x: p.x, z: p.z, y: p.y + PLANTAS[p.k][0], r: 0.3, n: PLANTAS[p.k][1] });
}
export class Hojarasca {
  constructor(scene, celular) {
    this.tope = celular ? 200 : 460;
    const g = new T.InstancedBufferGeometry();
    // Una hoja doblada por la nervadura: dos triángulos por mitad.
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -1, 0.42, 0.16, -0.1, 0, 0, 1, -0.42, 0.16, -0.1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, n) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(this.tope * n), n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    };
    this.a = at('aSale', 4), this.b = at('aEnvion', 4), this.c = at('aTinte', 4), this.d = at('aPiso', 3);
    this.a.array.fill(-99);
    this.t = { value: 0 };
    this.i = 0;
    this.fin = -1;
    this.m = new T.Mesh(g, new T.ShaderMaterial({
      side: T.DoubleSide, fog: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog]),
      vertexShader: `attribute vec4 aSale;attribute vec4 aEnvion;attribute vec4 aTinte;attribute vec3 aPiso;uniform float t;varying vec3 vC;
        #include <fog_pars_vertex>
        void main(){float e=t-aSale.w;if(e<0.||e>aPiso.z){gl_Position=vec4(2.,2.,2.,1.);return;}
          // Envión que el aire frena, caída pareja y vaivén; al tocar el piso queda acostada.
          float s=min(e,aPiso.y),f=(1.-exp(-${FRENO.toFixed(2)}*s))/${FRENO.toFixed(2)},q=aEnvion.w,suelta=smoothstep(.15,.9,s);
          vec3 p=aSale.xyz+aEnvion.xyz*f;p.y-=${CAE.toFixed(2)}*(s-f);
          p.xz+=vec2(sin(s*3.1+q*20.),cos(s*2.6+q*33.))*.13*suelta;p.y=max(p.y,aPiso.x+.012);
          float quieta=step(aPiso.y,e),a=q*40.+s*(9.-5.*suelta)*(q>.5?1.:-1.),b=(1.-quieta)*(sin(s*4.3+q*17.)*.9+(1.-suelta)*s*12.);
          vec3 v=position*aTinte.w*(1.-smoothstep(aPiso.z-.7,aPiso.z,e));
          v.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*v.yz;v.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xz;
          vec3 n=vec3(0.,cos(b),sin(b));vC=aTinte.rgb*(1.+.9*abs(n.y)+.5*fract(q*7.));
          vec4 mvPosition=viewMatrix*vec4(p+v,1.);gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec3 vC;
        #include <fog_pars_fragment>
        void main(){gl_FragColor=vec4(gl_FrontFacing?vC:vC*1.25+.035,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    this.m.material.uniforms.t = this.t;
    this.m.frustumCulled = this.m.visible = false;
    scene.add(this.m);
    this.color = new T.Color();
  }
  // Suelta n hojas en una bola de radio r; vx, vy, vz: envión.
  soltar(x, y, z, r, n, vx, vy, vz, espera = 0) {
    for (let k = 0; k < n; k++) {
      const i = (this.i = (this.i + 1) % this.tope),
        a = rnd(0, PI * 2), d = r * random() ** 0.5, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = y + rnd(-0.5, 0.5) * r,
        f = rnd(0.35, 1.15), ex = vx * f + rnd(-1.4, 1.4), ey = vy * f + rnd(-0.4, 1.6), ez = vz * f + rnd(-1.4, 1.4),
        piso = height(px + ex / FRENO, pz + ez / FRENO);
      // Cuándo llega al piso: se busca una sola vez.
      let s = 0.2;
      for (let q = 0; q < 24 && py + (ey * (1 - exp(-FRENO * s))) / FRENO - CAE * (s - (1 - exp(-FRENO * s)) / FRENO) > piso; q++) s += 0.22;
      const nace = this.t.value + espera + random() * 0.05, vida = s + rnd(2.5, 5.5);
      this.a.array.set([px, max(py, height(px, pz) + 0.05), pz, nace], i * 4), this.b.array.set([ex, ey, ez, random()], i * 4);
      this.color.set(VERDES[(random() * VERDES.length) | 0]), this.c.array.set([this.color.r, this.color.g, this.color.b, rnd(0.035, 0.075)], i * 4), this.d.array.set([piso, s, vida], i * 3);
      this.fin = max(this.fin, nace + vida);
    }
    for (const q of [this.a, this.b, this.c, this.d]) q.needsUpdate = true;
  }
  // Onda de una explosión: p, dónde; k, tamaño (1 = granada); cuantas: ajuste de EFECTOS (0 a 1).
  onda(p, k, cuantas = 1) {
    if (!listo) ordenar();
    const R = 5.2 + 3.4 * k;
    let queda = floor(this.tope * 0.42 * min(1, cuantas));
    const da = (x, y, z, r, n) => {
      const dx = x - p.x, dy = y - p.y, dz = z - p.z, d = hypot(dx, dy * 0.7, dz);
      if (d > R + r || queda <= 0) return;
      const cerca = 1 - d / (R + r), m = min(queda, Math.round(n * cuantas * (0.35 + cerca * 1.5))), v = (5 + 11 * cerca) * min(1.6, 0.7 + 0.3 * k) / max(0.8, d);
      queda -= m;
      // El sonido y la onda llegan un instante después a lo que está más lejos.
      if (m > 0) this.soltar(x, y, z, r, m, dx * v, max(1.2, dy * v * 0.6) + 3.4 * cerca, dz * v, d * 0.006);
    };
    for (const b of bushesNear(p.x, p.z, R + 2)) da(b.x, b.y + b.h * 0.55, b.z, b.r, 60);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of baldes.get(balde(p.x + i * lado, p.z + j * lado)) || []) da(o.x, o.y, o.z, o.r, o.n);
  }
  update(dt) {
    this.t.value += dt;
    this.m.visible = this.t.value < this.fin;
  }
}
