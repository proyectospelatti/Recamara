// Lo que se mueve en el paisaje: aves en vuelo, columnas de humo a lo lejos y sobre los restos,
// hojas que lleva el viento, arena que corre al ras y las aspas de los molinos de agua. Casi todo
// se calcula en la placa de video: cada grupo es un solo dibujo.
import * as T from 'three';
import { props, height, desert, seeded, bounds } from './map.js';
import { mold } from './molds.js';
const { PI, sin, cos, min, max, floor } = Math,
  rnd = seeded(5150),
  END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// Dos alas y un cuerpo. aSeed: centro del vuelo; aFly: radio, altura, ritmo y fase.
function birds(scene, time, haze) {
  const pos = [0, 0, -0.34, 0.09, 0, 0.02, -0.09, 0, 0.02, 0.09, 0, 0.02, 0, 0, 0.42, -0.09, 0, 0.02],
    flap = [0, 0, 0, 0, 0, 0];
  for (const s of [-1, 1]) {
    pos.push(s * 0.06, 0, -0.12, s * 0.5, 0, -0.16, s * 0.06, 0, 0.14, s * 0.5, 0, -0.16, s * 0.46, 0, 0.08, s * 0.06, 0, 0.14, s * 0.5, 0, -0.16, s * 1.05, 0, 0.1, s * 0.46, 0, 0.08);
    flap.push(0, 0.45, 0, 0.45, 0.42, 0, 0.45, 1, 0.42);
  }
  const flocks = desert ? [[-90, -120, 58, 5], [130, 90, 66, 5], [20, 170, 52, 4]] : [[-120, 90, 46, 11], [60, -110, 52, 9], [220, 60, 48, 10], [-240, -90, 55, 8]],
    seed = [],
    fly = [];
  for (const [x, z, y, n] of flocks) {
    const r = 34 + rnd() * 40,
      w = (desert ? 0.1 : 0.17) + rnd() * 0.05,
      a = rnd() * 6;
    for (let i = 0; i < n; i++) {
      seed.push(x + (rnd() - 0.5) * (desert ? 40 : 6), height(x, z) + y + (rnd() - 0.5) * 9, z + (rnd() - 0.5) * (desert ? 40 : 6));
      // En bandada siguen casi el mismo círculo; las aves grandes del desierto planean sueltas.
      fly.push(r + (rnd() - 0.5) * 16, w * (desert ? 0.8 + rnd() * 0.4 : 1), a + (desert ? rnd() * 6 : i * 0.055 + rnd() * 0.05), rnd() * 6);
    }
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlap', new T.Float32BufferAttribute(flap, 1));
  g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(seed), 3));
  g.setAttribute('aFly', new T.InstancedBufferAttribute(new Float32Array(fly), 4));
  g.instanceCount = seed.length / 3;
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { time, haze },
      side: T.DoubleSide,
      vertexShader: `attribute float aFlap;attribute vec3 aSeed;attribute vec4 aFly;uniform float time;varying float vD;
      void main(){
        float a=aFly.z+time*aFly.y,k=${desert ? '1.5' : '.62'};
        // Aletea por tandas y después planea.
        float beat=sin(time*${desert ? '5.' : '13.'}+aFly.w*3.)*smoothstep(${desert ? '.55,.9' : '-.5,.2'},sin(time*.7+aFly.w));
        vec3 p=position*k;p.y+=aFlap*k*(.16+.55*beat);p.x*=1.-.12*abs(beat)*aFlap;
        float roll=-.32;p.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p.xy;
        vec3 f=vec3(-sin(a),0.,cos(a)),r=vec3(cos(a),0.,sin(a));
        vec3 w=aSeed+vec3(cos(a),0.,sin(a))*aFly.x+vec3(0.,2.5*sin(a*2.+aFly.w),0.)+r*p.x+vec3(0.,p.y,0.)-f*p.z;
        vec4 v=viewMatrix*vec4(w,1.);vD=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform vec3 haze;varying float vD;void main(){gl_FragColor=vec4(mix(vec3(.022,.02,.018),haze,smoothstep(60.,420.,vD)*.75),1.);${END}}`,
    }),
  );
  m.frustumCulled = false;
  scene.add(m);
}

// Bocanadas que suben, se ensanchan y se van con el viento.
function smoke(scene, time, haze) {
  const list = [];
  const wrecks = props.filter((p) => p.k === 'tanque_quemado' || p.k === 'camion_quemado' || p.k === 'helicoptero');
  wrecks.forEach((p, i) => i % 2 === 0 && list.push({ x: p.x + 0.3, y: p.y + 1.6, z: p.z + 0.6, h: 19, r: 0.55, n: 11, k: 0.42, dark: 1 }));
  // Combates más allá del campo: columnas grandes detrás de las lomas.
  for (const [a, d] of [[0.7, 1.32], [2.4, 1.28], [3.6, 1.36], [5.5, 1.3]]) {
    const x = cos(a) * bounds.x * d,
      z = sin(a) * bounds.z * d * 1.15;
    list.push({ x, y: height(x, z) + 4, z, h: 150, r: 8, n: 13, k: 0.5, dark: a > 3 ? 1 : 0.4 });
  }
  const org = [],
    par = [];
  for (const s of list)
    for (let i = 0; i < s.n; i++) {
      org.push(s.x, s.y, s.z, s.h);
      par.push(i / s.n, s.r, s.k, s.dark + floor(rnd() * 90) * 2);
    }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aOrg', new T.InstancedBufferAttribute(new Float32Array(org), 4));
  g.setAttribute('aPar', new T.InstancedBufferAttribute(new Float32Array(par), 4));
  g.instanceCount = par.length / 4;
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { time, haze },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 aOrg;attribute vec4 aPar;uniform float time;varying vec2 vQ;varying vec3 vA;varying float vS;varying float vD;
      void main(){
        float sd=floor(aPar.w*.5),big=smoothstep(20.,60.,aOrg.w),age=fract(aPar.x+time*mix(.085,.018,big));
        float up=pow(age,.8)*aOrg.w,size=aPar.y*(1.+age*mix(5.5,3.4,big));
        vec3 c=aOrg.xyz+vec3(up*(.16+.42*age)+sin(sd+age*5.)*size*.25,up,up*.12+cos(sd*1.7+age*4.)*size*.25);
        vec4 v=viewMatrix*vec4(c,1.);float a=sd+age*1.4;vQ=position.xy;
        v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*size;
        vA=vec3(age,aPar.z*smoothstep(0.,.08,age)*pow(1.-age,1.2),mod(aPar.w,2.));vS=sd;vD=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform vec3 haze;varying vec2 vQ;varying vec3 vA;varying float vS;varying float vD;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1))+vS)*4375.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      void main(){
        float f=n(vQ*2.1)*.6+n(vQ*4.7+3.)*.4,r=length(vQ);
        float a=smoothstep(1.,.25,r+(f-.5)*.75)*vA.y;if(a<.004)discard;
        vec3 c=mix(vec3(.30,.28,.26),vec3(.055,.05,.047),vA.z*(1.-.55*vA.x));c*=.75+.5*f;
        gl_FragColor=vec4(mix(c,haze,smoothstep(120.,900.,vD)*.8),a*smoothstep(.4,3.,vD));${END}}`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 2;
  scene.add(m);
}

// Hojas y pajitas alrededor de la cámara: una caja que se repite, así alcanza con pocas.
function leaves(scene, time, mobile) {
  const n = mobile ? 70 : 170,
    g = new T.InstancedBufferGeometry(),
    seed = new Float32Array(n * 4).map(() => rnd());
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -1, 0.5, 0.12, 0, 0, 0, 1, -0.5, 0.12, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const eye = { value: new T.Vector3() },
    m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { time, eye },
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec4 aSeed;uniform float time;uniform vec3 eye;varying vec3 vC;varying float vA;
        void main(){
          vec3 box=vec3(34.,11.,34.),go=vec3(${desert ? '3.4,-.12,1.1' : '1.5,-.42,.6'})*(.7+.6*aSeed.w)*time;
          vec3 c=mod(aSeed.xyz*box+go-eye,box)-box*.5;
          c+=vec3(sin(time*1.3+aSeed.x*40.),.6*sin(time*1.9+aSeed.y*30.),cos(time*1.1+aSeed.z*40.))*.45;
          float a=time*(1.5+3.*aSeed.w)+aSeed.x*9.,b=time*(1.+2.5*aSeed.y)+aSeed.z*9.;
          vec3 p=position*(.022+.035*aSeed.w);
          p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;p.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.xz;
          vC=${desert ? 'mix(vec3(.42,.29,.15),vec3(.55,.42,.24),aSeed.y)' : 'mix(vec3(.30,.24,.07),vec3(.16,.21,.06),step(.55,aSeed.y))'};
          vec4 v=viewMatrix*vec4(eye+c+p,1.);vA=smoothstep(17.,11.,length(c))*smoothstep(.5,1.4,-v.z);gl_Position=projectionMatrix*v;}`,
        fragmentShader: `varying vec3 vC;varying float vA;void main(){if(vA<.02)discard;gl_FragColor=vec4(vC,vA);${END}}`,
      }),
    );
  m.frustumCulled = false;
  scene.add(m);
  return eye.value;
}

// Arena (o polvo del camino) que corre pegada al suelo, en lenguas largas.
function sand(scene, time, mobile) {
  const n = mobile ? 12 : 24,
    list = Array.from({ length: n }, () => ({ age: 1e3, life: 1, x: 0, z: 0, s: 1 })),
    mat = new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: 'attribute float aA;varying vec2 vU;varying float vA;varying float vS;varying float vD;void main(){vU=uv;vA=aA;vS=instanceMatrix[3].z;vec4 v=viewMatrix*instanceMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}',
      fragmentShader: `uniform float time;varying vec2 vU;varying float vA;varying float vS;varying float vD;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      void main(){vec2 q=vU*vec2(5.,3.)-vec2(time*1.6,-floor(vS));float f=n(q)*.55+n(q*vec2(2.3,3.1))*.45;
        float a=smoothstep(.34,.85,f)*sin(vU.x*3.14)*sin(vU.y*3.14)*vA*smoothstep(1.,4.,vD);
        gl_FragColor=vec4(${desert ? '.80,.60,.40' : '.45,.38,.27'},a*${desert ? '.75' : '.22'});${END}}`,
    }),
    g = new T.PlaneGeometry(1, 1, 6, 1).rotateX(-PI / 2),
    fade = new T.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(T.DynamicDrawUsage);
  g.setAttribute('aA', fade);
  const mesh = new T.InstancedMesh(g, mat, n),
    m = new T.Matrix4(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    Z = new T.Vector3();
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return (dt, eye) => {
    list.forEach((o, i) => {
      o.age += dt;
      if (o.age > o.life) {
        const a = Math.random() * 6.28,
          d = 6 + Math.random() * 38;
        Object.assign(o, { age: 0, life: 2.5 + Math.random() * 3, x: eye.x + cos(a) * d, z: eye.z + sin(a) * d, s: 5 + Math.random() * 7, y: Math.abs(eye.y - height(eye.x, eye.z)) > 12 ? -50 : 0 });
      }
      o.x += dt * 4.6;
      o.z += dt * 1.5;
      const e = o.s / 2,
        hy = (x, z) => height(x, z) + 0.13;
      X.set(o.s, hy(o.x + e, o.z + e * 0.32) - hy(o.x - e, o.z - e * 0.32), o.s * 0.32);
      Z.set(-o.s * 0.1, hy(o.x - 0.5, o.z + 1) - hy(o.x + 0.5, o.z - 1), o.s * 0.3);
      m.makeBasis(X, Y.crossVectors(Z, X).normalize(), Z).setPosition(o.x, hy(o.x, o.z) + o.y, o.z);
      mesh.setMatrixAt(i, m);
      fade.array[i] = min(1, o.age * 1.5, max(0, (o.life - o.age) * 1.2));
    });
    mesh.instanceMatrix.needsUpdate = fade.needsUpdate = true;
  };
}

// Rueda de aspas de cada molino de agua, girando con rachas.
function rotors(scene, mat) {
  const list = props.filter((p) => p.k === 'molino_agua');
  if (!list.length) return () => {};
  const g = mold('aspas');
  g.setAttribute('aDim', new T.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1));
  const mesh = new T.InstancedMesh(g, mat, list.length),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler(),
    s = new T.Vector3(1, 1, 1),
    p = new T.Vector3();
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  list.forEach((_, i) => mesh.setColorAt(i, new T.Color(0xffffff)));
  scene.add(mesh);
  return (t) => {
    list.forEach((o, i) => {
      const yaw = o.yaw + 0.18 * sin(t * 0.13 + i);
      e.set(0, yaw, t * 1.5 + 1.2 * sin(t * 0.21 + i) + i, 'YXZ');
      mesh.setMatrixAt(i, m.compose(p.set(o.x - sin(yaw) * 0.55, o.y + 7.75, o.z - cos(yaw) * 0.55), q.setFromEuler(e), s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function life(scene, mat, mobile, tone) {
  const time = { value: 0 },
    haze = { value: new T.Color(tone) };
  birds(scene, time, haze);
  smoke(scene, time, haze);
  const eye = leaves(scene, time, mobile),
    dust = sand(scene, time, mobile),
    turn = rotors(scene, mat);
  return (t, dt, cam) => {
    time.value = t;
    eye.copy(cam.position);
    dust(min(0.1, dt), cam.position);
    turn(t);
  };
}
