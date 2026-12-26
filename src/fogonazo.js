// Fogonazo del arma, a la manera de los juegos grandes: el fuego no se simula al tirar, se calcula una sola vez al
// cargar y queda en una lámina con doce formas distintas, de frente y de costado, en dos momentos cada una (el golpe
// blanco y los gases que se abren). Al disparar se muestra una al azar, girada y con otro tamaño: nunca se repite igual
// y cuesta uno o dos dibujos chicos. El color sale de cuánto quema cada punto, del blanco al naranja oscuro.
import * as T from 'three';
const { random, PI } = Math;
export const FORMAS = 8; // columnas: ocho formas; filas: frente golpe, frente gases, costado golpe, costado gases
const HORNO = `
precision highp float;varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p=p*2.03+7.1;a*=.5;}return r;}
void main(){
  vec2 g=vUv*vec2(${FORMAS}.,4.),c=floor(g),u=fract(g)*2.-1.;float s=c.x*17.3+c.y*3.7,fila=3.-c.y,q=0.;
  if(fila<1.5){
    // De frente: lenguas que salen entre las ranuras del bocacha, desparejas, y un centro que encandila.
    float t=fila,r=length(u),a=atan(u.y,u.x);
    vec2 w=vec2(fb(u*2.6+s),fb(u*2.6+s+31.))-.5;
    vec2 v=u+w*(.34+.4*t);float r2=length(v),a2=atan(v.y,v.x);
    float k=3.+floor(h(vec2(s,1.))*3.),L=0.;
    for(int i=0;i<6;i++){if(float(i)>=k)break;float A=6.283*(float(i)+.45*h(vec2(s,float(i))))/k+s,l=.45+.5*h(vec2(s+3.,float(i))),d=abs(mod(a2-A+3.14159,6.28318)-3.14159);
      L=max(L,smoothstep(l,.0,r2)*smoothstep(.55*(1.-r2*.6),.0,d));}
    q=L*(1.15-.45*t)+smoothstep(.42-.1*t,.0,r2)*(1.25-.5*t);
    q*=.72+.62*fb(u*(5.+3.*t)+s*2.);
    q*=smoothstep(1.,.72,r);
  }else{
    // De costado: el chorro nace angosto en -x, se hincha en dos o tres bochas y se deshilacha.
    float t=fila-2.;vec2 p=vec2(u.x*.5+.5,u.y);
    vec2 w=vec2(fb(vec2(p.x*3.,p.y*2.)+s),fb(vec2(p.x*3.,p.y*2.)+s+19.))-.5;
    p+=w*vec2(.16,.5+.4*t)*smoothstep(.0,.35,p.x);
    float largo=.62+.34*h(vec2(s,2.)),boch=.5+.5*cos(p.x*(13.+5.*h(vec2(s,5.)))-.6),an=(.10+.30*sqrt(max(p.x,0.))*(.55+.45*boch))*(1.+.35*t);
    q=smoothstep(an,an*.12,abs(p.y))*smoothstep(largo+.08,largo-.4,p.x)*smoothstep(-.02,.03,p.x);
    q*=(1.35-p.x*(.75+.3*t)-.3*t)*(.62+.8*fb(vec2(p.x*6.-t*3.,p.y*7.)+s));
    q*=smoothstep(1.,.8,abs(u.y))*smoothstep(1.,.86,u.x);
  }
  gl_FragColor=vec4(vec3(clamp(q*.8,0.,1.)),1.);
}`;
let lamina = null;
export function hornear(renderer, celular) {
  const lado = celular ? 64 : 128,
    rt = new T.WebGLRenderTarget(lado * FORMAS, lado * 4, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }),
    m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HORNO, depthTest: false, depthWrite: false })),
    s = new T.Scene(),
    was = renderer.getRenderTarget();
  m.frustumCulled = false;
  s.add(m);
  renderer.setRenderTarget(rt), renderer.render(s, new T.Camera()), renderer.setRenderTarget(was);
  m.geometry.dispose(), m.material.dispose();
  lamina = rt.texture;
  U.lamina.value = lamina;
}
const U = { lamina: { value: null } };
// Del calor al color: blanco, amarillo, naranja y rojo oscuro.
const COLOR = `uniform sampler2D lamina;varying vec2 vUv;varying float vFuerza;
vec3 brasa(float q){return vec3(1.7,.42,.07)*smoothstep(.02,.4,q)*.75+vec3(1.1,.72,.25)*smoothstep(.28,.72,q)+vec3(1.,.95,.85)*smoothstep(.62,1.,q)*1.4;}
void main(){float q=texture2D(lamina,vUv).r*vFuerza;if(q<.012)discard;gl_FragColor=vec4(brasa(q),1.);
#include <colorspace_fragment>
}`;
const mezcla = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false };

// ---------- En las manos ----------
// Tres carteles en la boca del cañón: uno de frente y dos cruzados a lo largo del chorro. Van en una sola malla.
export function enMano() {
  const pos = [], cel = [], ix = [];
  const cartel = (pts, fila) => {
    const i = pos.length / 3;
    pts.forEach((p) => pos.push(...p)), cel.push(0, 0, fila, 1, 0, fila, 1, 1, fila, 0, 1, fila), ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const f = 0.13, L = 0.36, a = 0.1;
  cartel([[-f, -f, -0.02], [f, -f, -0.02], [f, f, -0.02], [-f, f, -0.02]], 0);
  cartel([[0, -a, 0.01], [0, -a, -L], [0, a, -L], [0, a, 0.01]], 2);
  cartel([[-a, 0, 0.01], [-a, 0, -L], [a, 0, -L], [a, 0, 0.01]], 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)), g.setAttribute('aCel', new T.Float32BufferAttribute(cel, 3)), g.setIndex(ix);
  const mat = new T.ShaderMaterial({
    ...mezcla, side: T.DoubleSide,
    uniforms: { lamina: U.lamina, forma: { value: 0 }, momento: { value: 0 }, fuerza: { value: 1 }, medida: { value: new T.Vector2(1, 1) } },
    vertexShader: `attribute vec3 aCel;uniform float forma,momento,fuerza;uniform vec2 medida;varying vec2 vUv;varying float vFuerza;
      void main(){float col=mod(forma+aCel.z*1.5,${FORMAS}.),fila=aCel.z+momento;vUv=vec2((col+mix(.02,.98,aCel.x))/${FORMAS}.,1.-(fila+1.-mix(.02,.98,aCel.y))/4.);vFuerza=fuerza;
        vec3 p=position;p.z*=medida.y;p.xy*=medida.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: COLOR,
  });
  const m = new T.Mesh(g, mat);
  m.name = 'llama';
  m.frustumCulled = false;
  // Tiro nuevo: otra forma, otro giro y otro largo.
  m.userData.tiro = (k = 1) => {
    const u = mat.uniforms;
    u.forma.value = Math.floor(random() * FORMAS);
    u.medida.value.set((0.85 + random() * 0.5) * k, (0.75 + random() * 0.7) * k);
    m.rotation.z = random() * PI * 2;
  };
  // vivo: de 1 (recién salió) a 0.
  m.userData.paso = (vivo) => {
    const u = mat.uniforms;
    u.momento.value = vivo < 0.55 ? 1 : 0;
    u.fuerza.value = vivo < 0.55 ? 0.35 + vivo * 1.1 : 1.15;
  };
  return m;
}

// ---------- En el mundo ----------
// Los de los demás soldados y los de las ametralladoras: todos juntos en un solo dibujo.
const CUANTOS = 24;
export class Fogonazos {
  constructor(scene) {
    const g = new T.InstancedBufferGeometry();
    // Dos carteles por disparo: el de frente mira siempre a la cámara; el del chorro gira sobre su propio eje.
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, 0, -1, 1, 1, -1, 1, 1, 1, 1, 0, 1, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const at = (k, n) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(CUANTOS * n), n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    };
    this.lugar = at('aLugar', 4), this.rumbo = at('aRumbo', 4), this.nace = at('aNace', 2);
    this.nace.array.fill(-9);
    this.t = { value: 0 };
    this.i = 0;
    this.fin = -1;
    this.m = new T.Mesh(g, new T.ShaderMaterial({
      ...mezcla, side: T.DoubleSide,
      uniforms: { lamina: U.lamina, t: this.t },
      vertexShader: `attribute vec4 aLugar;attribute vec4 aRumbo;attribute vec2 aNace;uniform float t;varying vec2 vUv;varying float vFuerza;
        void main(){float v=1.-(t-aNace.x)/aNace.y;if(v<=0.||v>1.001){gl_Position=vec4(2.,2.,2.,1.);return;}
          float s=aLugar.w,forma=floor(aRumbo.w),giro=fract(aRumbo.w)*6.283,mom=v<.5?1.:0.;vec4 m=viewMatrix*vec4(aLugar.xyz,1.);vec3 d=mat3(viewMatrix)*aRumbo.xyz;vec2 c;float fila;
          if(position.z<.5){c=position.xy*.5+.5;fila=0.;mat2 R=mat2(cos(giro),-sin(giro),sin(giro),cos(giro));m.xy+=R*position.xy*s*(.62+.3*(1.-v));}
          else{c=vec2(position.x,position.y*.5+.5);fila=2.;vec2 e=normalize(vec2(-d.y,d.x)+vec2(0.,1e-4));m.xyz+=d*position.x*s*(2.1+.5*(1.-v));m.xy+=e*position.y*s*.62;}
          vUv=vec2((mod(forma+fila*1.5,${FORMAS}.)+mix(.02,.98,c.x))/${FORMAS}.,1.-(fila+mom+1.-mix(.02,.98,c.y))/4.);
          vFuerza=(mom>.5?.3+v:1.12)/(1.+max(0.,-m.z-60.)*.004);gl_Position=projectionMatrix*m;}`,
      fragmentShader: COLOR,
    }));
    this.m.frustumCulled = this.m.visible = false;
    this.m.renderOrder = 4;
    scene.add(this.m);
  }
  // s: medio ancho en metros; dura: segundos.
  add(p, d, s, dura = 0.05) {
    const i = (this.i = (this.i + 1) % CUANTOS);
    this.lugar.array.set([p.x, p.y, p.z, s * (0.8 + random() * 0.5)], i * 4);
    this.rumbo.array.set([d.x, d.y, d.z, Math.floor(random() * FORMAS) + random() * 0.99], i * 4);
    this.nace.array.set([this.t.value, dura], i * 2);
    this.lugar.needsUpdate = this.rumbo.needsUpdate = this.nace.needsUpdate = true;
    this.fin = Math.max(this.fin, this.t.value + dura);
  }
  update(dt) {
    this.t.value += dt;
    // Sin tiros en el aire no se dibuja nada.
    this.m.visible = this.t.value < this.fin + 0.02;
  }
}
