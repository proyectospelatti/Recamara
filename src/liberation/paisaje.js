// Dibujo del istmo: terreno por parches, mar y lagunas, caminos, sierras de fondo, bosque y objetos de Blender.
// world.js lo usa solo en ese mapa y le presta sus materiales (H).
import * as T from 'three';
import { height, solids, library, seeded, piers, depots } from '../map.js';
import { barco } from '../barco.js';
import { shipAt } from './suministros.js';
import { SUPPLY } from './suministros.js';
import { SIZE, HALF, CELL, lakes, LAKE_Y, roadLines, roadNear, paved, waterAt, wild, forest, sectors, shore } from './terreno.js';
import { broadleaf, needles, scales, broadCrown, pineCrown, cypressCrown, shrub, thicket, foliage, leafPhoto, trunk } from '../trees.js';
import { bushes } from '../matorrales.js';
import { rustling, FLAT_TRIM } from '../matas.js';
import { rankLeaves, thinning, arriving, parte } from '../fundido.js';
import { abrirGrupo, abrirCalcos, LoteLib, moldeLib, materialLib } from '../props-liberation-mallas.js';
import { PROPS } from '../props-liberation.js';
import { soltar } from '../memoria.js';
import base from './base.bin';
import costa from './costa.bin';
import ciudad from './ciudad.bin';
import campo from './campo.bin';
import obrasBin from './obras.bin';
import calcos from './calcos.webp';
const { min, max, abs, floor, hypot, sin, cos, sqrt, PI } = Math;
const clamp = (x) => max(0, min(1, x)),
  ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x)),
  mix = (a, b, k) => a + (b - a) * k;

export function landscape(scene, H, mobile) {
  const { skin, triplanar, plants, leaves, noise, field, dataTexture, cloudNoise, hillMaterial } = H;
  const time = { value: 0 };

  // ---------- Suelo ----------
  // Color de base, 1 m por punto en PC y 2 m en el celular. Alfa: cuánta tierra o arena.
  function land() {
    const n = mobile ? 1024 : 2048,
      s = SIZE / n,
      data = new Uint8Array(n * n * 4),
      W = SIZE / 8 + 1,
      wood = new Float32Array(W * W);
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++) wood[k++] = forest(i * 8 - HALF, j * 8 - HALF);
    const yards = sectors.map((q) => ({ x: q.x, z: q.z, r: q.kind === 'base' ? 62 : q.kind === 'ciudad' ? 0 : q.kind === 'pueblo' ? 26 : q.kind === 'costa' ? 34 : q.kind === 'cerro' ? 32 : 58, m: q.kind === 'base' ? 0.92 : 0.7 }));
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 4) {
        const x = (i + 0.5) * s - HALF,
          z = (j + 0.5) * s - HALF,
          h = height(x, z),
          A = noise(x * 0.019, z * 0.019),
          B = noise(x * 0.062, z * 0.062),
          C = noise(x * 0.29, z * 0.29),
          F = field[(i & 255) + ((j & 255) << 8)],
          grain = C - 0.5 + (F - 0.5) * 0.32,
          level = waterAt(x, z),
          up = h - level,
          u = (x + HALF) / 8,
          v = (z + HALF) / 8,
          a = min(W - 2, floor(u)),
          b = min(W - 2, floor(v)),
          fu = u - a,
          fv = v - b,
          q = b * W + a,
          wd = mix(mix(wood[q], wood[q + 1], fu), mix(wood[q + W], wood[q + W + 1], fu), fv),
          edge = roadNear(x, z);
        let dirt = 1 - ease((edge - 0.5 + grain * 1.7) / 2.2);
        for (const y of yards) if (y.r && abs(x - y.x) < y.r + 12 && abs(z - y.z) < y.r + 12) dirt = max(dirt, y.m * ease((y.r - hypot(x - y.x, z - y.z) + grain * 16 + (B - 0.5) * 18) / 9));
        const straw = ease((A * 0.77 + B * 0.36 + C * 0.22 - 0.5) * 2.2) * 0.8,
          lush = ease((noise(x * 0.011 + 31, z * 0.011 - 7) * 0.8 + B * 0.3 - 0.5) * 3) * (1 - straw * 0.7),
          f = 0.93 + (A - 0.5) * 0.27 + (B - 0.5) * 0.21 + grain * 0.15,
          dry = 0.89 + 0.17 * B + grain * 0.15;
        let r = mix(98 + 50 * straw, 80, lush * 0.8) * f,
          g = mix(114 + 22 * straw, 112, lush * 0.8) * f,
          bl = mix(50 + 18 * straw, 48, lush * 0.8) * f;
        // Bajo los árboles: hojarasca oscura.
        const under = ease((wd - 0.25 + grain * 0.5) * 2) * 0.72;
        (r = mix(r, 74 * f, under)), (g = mix(g, 72 * f, under)), (bl = mix(bl, 42 * f, under));
        (r = mix(r, 156 * dry, dirt)), (g = mix(g, 130 * dry, dirt)), (bl = mix(bl, 97 * dry, dirt));
        // Arena en las playas, barro en las orillas de las lagunas; mojado cerca del agua.
        const sand = 1 - ease((up - (level ? 0.5 : 2.1) - (B - 0.5) * 1.6 - grain * 0.5) / (level ? 0.7 : 0.9));
        if (sand > 0) {
          const wet = 1 - 0.36 * (1 - ease((up - 0.12) / 0.5)),
            [sr, sg, sb] = level ? [128, 112, 82] : [206, 186, 146];
          (r = mix(r, sr * dry * wet, sand)), (g = mix(g, sg * dry * wet, sand)), (bl = mix(bl, sb * dry * wet, sand));
          dirt = max(dirt, sand);
        }
        (data[k] = min(255, r)), (data[k + 1] = min(255, g)), (data[k + 2] = min(255, bl)), (data[k + 3] = 255 * dirt);
      }
    const t = dataTexture(data, n, n, false);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const soil = H.groundMaterial(land());
  // Parches de 128 m. De lejos se dibujan con la mitad de puntos; una pollera tapa las juntas.
  const PATCH = 128,
    patches = [],
    nrm = (x, z) => {
      const a = height(x - 4, z) - height(x + 4, z),
        b = height(x, z - 4) - height(x, z + 4),
        f = 1 / sqrt(64 + a * a + b * b);
      return [a * f, 8 * f, b * f];
    };
  function patch(x0, z0, step, wide = PATCH) {
    const n = wide / step,
      pos = [],
      nor = [],
      uv = [],
      ind = [];
    const put = (x, y, z) => (pos.push(x, y, z), nor.push(...nrm(x, z)), uv.push((x + HALF) / SIZE, (z + HALF) / SIZE));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) put(x0 + i * step, height(x0 + i * step, z0 + j * step), z0 + j * step);
    // Misma diagonal que la física: de (x, z+1) a (x+1, z).
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * (n + 1) + i;
        ind.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
      }
    const rim = [];
    for (let i = 0; i < n; i++) rim.push([i, 0]);
    for (let j = 0; j < n; j++) rim.push([n, j]);
    for (let i = n; i > 0; i--) rim.push([i, n]);
    for (let j = n; j > 0; j--) rim.push([0, j]);
    const s = pos.length / 3;
    for (const [i, j] of rim) put(x0 + i * step, height(x0 + i * step, z0 + j * step) - 2.5, z0 + j * step);
    rim.forEach(([i, j], q) => {
      const [i2, j2] = rim[(q + 1) % rim.length],
        a = j * (n + 1) + i,
        b = j2 * (n + 1) + i2,
        c = s + q,
        d = s + ((q + 1) % rim.length);
      ind.push(a, b, d, a, d, c);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ind);
    return soltar(g);
  }
  for (let x = -HALF; x < HALF; x += PATCH)
    for (let z = -HALF; z < HALF; z += PATCH) {
      const lod = [patch(x, z, CELL), patch(x, z, CELL * 2)],
        m = new T.Mesh(lod[1], soil);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.renderOrder = 5; // el suelo, después de todo lo que lo tapa
      scene.add(m);
      patches.push({ m, lod, x: x + PATCH / 2, z: z + PATCH / 2, near: false });
    }

  // Muy lejos, cuatro parches en uno: la cuarta parte de los dibujos.
  const blocks = [];
  for (let x = -HALF; x < HALF; x += PATCH * 2)
    for (let z = -HALF; z < HALF; z += PATCH * 2) {
      const m = new T.Mesh(patch(x, z, CELL * 4, PATCH * 2), soil);
      m.matrixAutoUpdate = m.visible = false;
      m.receiveShadow = true;
      m.renderOrder = 5;
      scene.add(m);
      blocks.push({ m, x: x + PATCH, z: z + PATCH, on: false, parts: patches.filter((q) => q.x > x && q.x < x + PATCH * 2 && q.z > z && q.z < z + PATCH * 2) });
    }

  // ---------- Caminos ----------
  const ways = [];
  {
    const mat = new T.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    skin(mat, 'camino', (sh) => {
      sh.vertexShader = 'attribute vec4 aWay;varying vec4 vWay;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay=aWay;');
      sh.fragmentShader =
        'varying vec4 vWay;\n' +
        sh.fragmentShader.replace(
          '#include <map_fragment>',
          `{
          // vWay: metros desde el eje, metros recorridos, medio ancho, y tipo (0 ripio, 1 asfalto, 2 asfalto con marcas).
          float w=vWay.z,off=abs(vWay.x),far=distance(vWp,cameraPosition);
          vec2 q=vWp.xz/2.4;
          vec4 G=texture(surf,vec3(q,16.));vec4 g2=texture(surf,vec3(q.yx*.23+.3,16.));vec4 g3=texture(surf,vec3(q*2.7,7.));
          float rag=(g2.a-.466)*1.5+(G.a-.466)*.7;
          vec3 c;float a;
          if(vWay.w>.5){
            // Asfalto gastado: huellas más lisas, parches y grietas claras de polvo hacia el borde.
            float lane=smoothstep(.55,.0,abs(off-w*.5));
            c=vec3(.083,.084,.086)*(.72+.75*g3.a)*(.8+.55*g2.a);
            c*=mix(1.,1.16,lane);
            float patchy=smoothstep(.56,.6,texture(surf,vec3(vWp.xz*.031,10.)).a);
            c*=mix(1.,.72,patchy*.6);
            float dust=smoothstep(w*.62,w*1.02,off+rag*.8);
            c=mix(c,vec3(.27,.215,.15)*(.7+.6*G.a),dust*.85);
            if(vWay.w>1.5){
              float worn=smoothstep(.36,.56,g3.a+.25*(g2.a-.4));
              float mid=smoothstep(.075,.05,off)*step(fract(vWay.y/9.),.5);
              float side=smoothstep(.07,.045,abs(off-(w-.45)));
              c=mix(c,vec3(.62,.6,.52),max(mid,side)*worn*.75*(1.-smoothstep(140.,320.,far)));
            }
            a=1.-smoothstep(w-.35,w+.25,off+rag*.5);
          }else{
            float rut=smoothstep(.62,.15,abs(off-w*.42));
            c=vec3(.30,.235,.158)*(.62+.8*G.a)*(.85+.35*g2.a)*mix(1.06,.8,rut);
            // Lomo con algo de pasto entre las huellas.
            c=mix(c,vec3(.12,.135,.045)*(.6+.8*G.a),smoothstep(.45,.0,off)*smoothstep(.4,.56,g2.a)*.7);
            a=(1.-smoothstep(w*.72,w+.4,off+rag*1.3))*.95;
          }
          diffuseColor=vec4(c,a);
        }`,
        );
    });
    mat.side = T.DoubleSide;
    for (const r of roadLines) {
      const half = r.w / 2 + 0.45,
        type = r.paved ? (r.w >= 8 ? 2 : 1) : 0,
        fine = [];
      let run = 0;
      for (let i = 1; i < r.line.length; i++) {
        const [ax, az] = r.line[i - 1],
          [bx, bz] = r.line[i],
          l = hypot(bx - ax, bz - az),
          n = max(1, Math.round(l / 2));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) fine.push([mix(ax, bx, k / n), mix(az, bz, k / n), run + (l * k) / n]);
        run += l;
      }
      const crossing = (x, z) => roadLines.some((o) => o !== r && o.paved && o.line.some(([a, b]) => hypot(a - x, b - z) < o.w / 2 + 5));
      for (let s = 0; s < fine.length - 1; s += 60) {
        const part = fine.slice(s, s + 61),
          pos = [],
          nor = [],
          way = [],
          ind = [],
          L = 6;
        part.forEach(([x, z, m], i) => {
          const g = s + i,
            p = fine[max(0, g - 1)],
            q = fine[min(fine.length - 1, g + 1)],
            l = hypot(q[0] - p[0], q[1] - p[1]) || 1,
            nx = -(q[1] - p[1]) / l,
            nz = (q[0] - p[0]) / l,
            t = type === 2 && i % 4 === 0 && crossing(x, z) ? 1 : type;
          part[i].t = i % 4 ? part[i - (i % 4)].t : t;
          for (let k = 0; k <= L; k++) {
            const o = (k / L - 0.5) * 2 * half,
              X = x + nx * o,
              Z = z + nz * o;
            pos.push(X, height(X, Z) + (r.paved ? 0.045 : 0.03) + (type === 2 ? 0.01 : 0), Z);
            nor.push(...nrm(X, Z));
            way.push(o, m, r.w / 2, part[i].t);
          }
          if (i) for (let k = 0; k < L; k++) {
            const a = (i - 1) * (L + 1) + k;
            ind.push(a, a + 1, a + L + 1, a + 1, a + L + 2, a + L + 1);
          }
        });
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.setAttribute('aWay', new T.Float32BufferAttribute(way, 4));
        g.setIndex(ind);
        const m = new T.Mesh(g, mat);
        m.receiveShadow = true;
        m.renderOrder = type - 9;
        scene.add(m);
        g.computeBoundingSphere();
        ways.push({ m, c: g.boundingSphere.center, r: g.boundingSphere.radius });
      }
    }
  }

  // ---------- Sierras de fondo, al norte y al sur ----------
  for (const s of [-1, 1]) {
    const xs = [],
      zs = [],
      pos = [],
      col = [],
      ind = [];
    for (let x = -1424; x <= 1424; x += 32) xs.push(x);
    for (let q = 0; q <= 34; q++) zs.push(HALF + 1700 * (q / 34) ** 1.5);
    for (const z of zs)
      for (const x of xs) {
        const out = z - HALF,
          inside = out < 1 && abs(x) <= HALF,
          n = noise(x * 0.007, s * z * 0.007),
          m = noise(x * 0.023, s * z * 0.023),
          on = shore(x, s * z);
        let y = inside ? height(x, s * z) : wild(x, s * z);
        y += ease(out / 420) * ease(on / 260) * (60 + 130 * (1 - abs(2 * noise(x * 0.004, s * z * 0.004) - 1)) + 40 * m);
        pos.push(x, inside ? y - 0.3 : y, s * z);
        const c = new T.Color(0x5b6a3c).lerp(new T.Color(0x24402e), ease(n * 1.4)).lerp(new T.Color(0x6d6f66), ease((y - 150) / 120)).multiplyScalar(0.75 + 0.5 * m);
        if (y < 2.4) c.set(0xbfae88);
        col.push(c.r, c.g, c.b);
      }
    const w = xs.length;
    for (let j = 0; j < zs.length - 1; j++)
      for (let i = 0; i < w - 1; i++) {
        const k = j * w + i;
        s > 0 ? ind.push(k, k + w, k + 1, k + 1, k + w, k + w + 1) : ind.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(ind);
    g.computeVertexNormals();
    scene.add(new T.Mesh(g, hillMaterial()));
  }

  // ---------- Mar y lagunas ----------
  {
    const n = 513,
      data = new Uint8Array(n * n * 4);
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 4) {
        const x = i * 4 - HALF,
          z = j * 4 - HALF;
        data[k] = clamp((waterAt(x, z) - height(x, z) + 1) / 9) * 255;
        data[k + 3] = 255;
      }
    const deep = dataTexture(data, n, n, false);
    deep.generateMipmaps = false;
    deep.minFilter = T.LinearFilter;
    const uniforms = { time, deep: { value: deep }, ruido: { value: cloudNoise() }, sunDir: { value: H.lightDir }, haze: { value: scene.fog.color }, density: { value: scene.fog.density }, calm: { value: 0 } };
    const water = (calm) =>
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...uniforms, calm: { value: calm } },
        vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `uniform float time,density,calm;uniform sampler2D deep,ruido;uniform vec3 sunDir,haze;varying vec3 vP;
        float wave(vec2 p){float t=time*(1.-.6*calm);
          return texture2D(ruido,p*.0105+vec2(t*.004,t*.0021)).r*1.1+texture2D(ruido,p.yx*.031+vec2(-t*.008,t*.006)).r*.6+texture2D(ruido,p*.11+vec2(t*.021,-t*.017)).r*.24;}
        void main(){
          vec3 v=cameraPosition-vP;float far=length(v);v/=far;
          vec2 uv=(vP.xz+${HALF}.)/${SIZE}.;
          float d=texture2D(deep,uv*(512./513.)+.5/513.).r*9.-1.;
          if(max(abs(vP.x),abs(vP.z))>${HALF}.)d=8.;
          if(calm>.5&&d<-.35)discard;
          float e=max(.7,far*.014);
          float h=wave(vP.xz),hx=wave(vP.xz+vec2(e,0.))-h,hz=wave(vP.xz+vec2(0.,e))-h;
          float amp=(calm>.5?.2:.62)*mix(1.,.3,smoothstep(80.,900.,far));
          vec3 n=normalize(vec3(-hx/e*amp,1.,-hz/e*amp));
          float f=.025+.975*pow(1.-max(0.,dot(n,v)),5.);
          vec3 r=reflect(-v,n);r.y=abs(r.y);
          // El mismo cielo que se ve arriba.
          vec3 sky=mix(vec3(.80,.805,.76),vec3(.113,.302,.53),smoothstep(-.1,.66,pow(r.y,.74)));
          vec3 body=mix(vec3(.10,.235,.215),vec3(.018,.075,.098),smoothstep(.2,5.5,d));
          if(calm>.5)body=mix(vec3(.115,.15,.09),vec3(.02,.05,.045),smoothstep(.1,4.,d));
          body*=.72+.5*max(0.,dot(n,sunDir));
          vec3 c=mix(body,sky*(calm>.5?vec3(.60,.67,.62):vec3(.84)),f);
          float s=max(0.,dot(r,sunDir));
          c+=vec3(1.,.84,.6)*(pow(s,380.)*5.+pow(s,60.)*.32)*(1.-.5*calm);
          float a=smoothstep(-.02,.85,d)*.55+smoothstep(.5,3.2,d)*.42;a=mix(a,1.,f);
          // Olas que llegan y se retiran en la orilla.
          if(calm<.5){
            float g=texture2D(ruido,vP.xz*.045).r,k=texture2D(ruido,vP.xz*.21+time*.01).r;
            float ph=d*4.2+time*.62+g*5.;
            float line=smoothstep(.80,.97,sin(ph)*.5+.5)*smoothstep(1.7,.15,d);
            float lap=smoothstep(.30,.05,d+.12*sin(time*.62+g*7.));
            float foam=clamp((line*.8+lap)*smoothstep(.22,.55,k+.12*g),0.,1.);
            c=mix(c,vec3(.86,.88,.85),foam*.8);a=max(a,foam*.85);
          }
          a*=smoothstep(-.06,.06,d);
          float fog=1.-exp(-density*density*far*far);
          // A lo lejos se funde con el horizonte.
          c=mix(c,vec3(.80,.805,.76),max(fog*.82,smoothstep(1500.,3700.,far)));
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
      });
    const sea = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-PI / 2), water(0));
    sea.renderOrder = -4;
    sea.frustumCulled = false;
    scene.add(sea);
    for (const l of lakes) {
      const g = new T.CircleGeometry(1.3, 48).rotateX(-PI / 2).scale(l.rx, 1, l.rz),
        m = new T.Mesh(g, water(1));
      m.position.set(l.x, LAKE_Y, l.z);
      m.rotation.y = l.turn;
      m.renderOrder = -3;
      scene.add(m);
    }
  }

  // ---------- Bosque ----------
  // Cerca de la cámara, árboles enteros con ramas y sombra; a media distancia, copas más ralas; lejos, dos
  // tarjetas cruzadas por árbol. Las de lejos están siempre cargadas y se esconden solas donde hay uno entero.
  const dense = mobile ? 0.6 : 1,
    rnd = seeded(9091),
    M = new T.Matrix4(),
    Q = new T.Quaternion(),
    P = new T.Vector3(),
    S = new T.Vector3(),
    E = new T.Euler(),
    tint = new T.Color(),
    kinds = [
      [broadCrown(31, dense), leafPhoto('copa', () => broadleaf(92, 5)), 0.035, 1.055, 0.185],
      [pineCrown(12, dense), leafPhoto('pino', needles), 0.022, 0.51, 0.055],
      [cypressCrown(44, dense), leafPhoto('cipres', scales), 0.035, 0.266, 0.098],
      [shrub(7, mobile ? 0.8 : 0.9), leafPhoto('matorral', () => broadleaf(84, 18)), 0.05, 1.53, 0, 0xdcd4dc],
      [broadCrown(87, dense, 1.05, 0.85), leafPhoto('copa', () => broadleaf(92, 5)), 0.035, 1.18, 0.12, 0xf6ecc4],
      [thicket(5, mobile ? 0.6 : 1), leafPhoto('matorral', () => broadleaf(84, 18)), 0.045, 1, 0, 0xdcd4dc],
    ],
    fuera = { value: new T.Vector2(80, 100) }, // franja donde el árbol entero pasa a ser tarjeta
    ralea = { value: new T.Vector4(20, 40, 1, 0.6) }, // y donde se le van las hojas de más
    encoge = { value: new T.Vector2(45, 60) }, // los arbustos sueltos se achican hasta el suelo
    CAP = mobile ? [110, 420] : [260, 1100],
    bark = triplanar(new T.MeshLambertMaterial(), 'tronco', 9, 1.5, 1.7),
    stem = [trunk(false, mobile ? 9 : 12), trunk(false, 5)];
  const dyn = (g, mat, n, cast) => {
    const m = new T.InstancedMesh(g, mat, n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const sets = kinds.map(([shape, tex, sway, , , color], k) => {
    const mat = k === 5 ? rustling(skin(foliage(tex, time, 0.012, color), 'copa'), time, false) : skin(foliage(tex, time, sway, color), 'copa'),
      sparse = new T.BufferGeometry();
    rankLeaves(shape.leaves);
    thinning(mat, k === 3 ? { ralea, encoge } : { ralea, fuera });
    for (const n in shape.leaves.attributes) sparse.setAttribute(n, shape.leaves.attributes[n]);
    sparse.setIndex(shape.leaves.index);
    const hi = dyn(shape.leaves, mat, CAP[0], k !== 3),
      lo = dyn(sparse, mat, CAP[1], false);
    hi.setColorAt(0, tint), lo.setColorAt(0, tint);
    hi.instanceColor.setUsage(T.DynamicDrawUsage), lo.instanceColor.setUsage(T.DynamicDrawUsage);
    const limbs = shape.wood ? dyn(shape.wood, bark, CAP[0], true) : null;
    if (limbs) limbs.instanceMatrix = hi.instanceMatrix;
    return { full: shape.leaves, sparse, hi, lo, limbs, trunks: k === 3 || k === 5 ? null : [dyn(stem[0], bark, CAP[0], true), dyn(stem[1], bark, CAP[1], false)] };
  });
  const GRID = 32,
    cells = new Map(),
    list = [];
  const plant = (t) => {
    const [, , , ww, st] = kinds[t.k];
    t.cw = t.r ? t.r * 2.3 : ww * t.h * (0.83 + 0.14 * sin(t.z * 0.85));
    t.stem = st * t.h;
    t.cry = rnd() * 6.283;
    const shade = rnd() * 0.24 + 0.79;
    t.c = [shade * (0.86 + rnd() * 0.24), shade, shade * (0.78 + rnd() * 0.24)];
    if (t.bush) (t.bush.cry = t.cry), (t.bush.tint = t.c);
    const key = floor((t.x + HALF) / GRID) * 100 + floor((t.z + HALF) / GRID);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
    list.push(t);
  };
  for (const o of solids) if (o.kind === 'tree') plant({ x: o.x, z: o.z, y: o.y, h: o.h, w: o.w, k: o.variant === 0 && o.phase > 0.5 ? 4 : o.variant, solid: o, ry: o.phase * 3, fall: 0 });
  for (const b of bushes) plant({ x: b.x, z: b.z, y: b.y - 0.12, h: b.h * 1.12 * FLAT_TRIM[1], r: b.r * FLAT_TRIM[0], w: 0, k: 5, bush: b });
  const trees = list.length;
  // Arbustos: orillas del bosque, banquinas y campo.
  for (let i = 0; i < (mobile ? 6000 : 12000); i++) {
    const x = rnd() * 1840 - 920,
      z = rnd() * 2030 - 1015,
      y = height(x, z),
      F = forest(x, z);
    if (y < waterAt(x, z) + 2.4 || roadNear(x, z) < 1.2 || rnd() > 0.2 + F || H.indoors(x, z, 0.9)) continue;
    if (sectors.some((q) => hypot(q.x - x, q.z - z) < (q.kind === 'base' ? 64 : q.kind === 'ciudad' ? 0 : 24))) continue;
    plant({ x, z, y: y - 0.15, h: 0.54 + rnd() ** 2 * 1.37, w: 0, k: 3 });
  }
  // Tarjetas de lejos, en manchones de 512 m.
  const cardMat = (name, kind) => {
    const m = plants(leafPhoto(name, () => leaves(kind, 0)));
    m.customProgramCacheKey = () => 'lejos' + H.tier();
    arriving(m, fuera);
    return m;
  };
  const farMat = [cardMat('roble_lejos', 0), cardMat('pino_lejos', 1), cardMat('matorral', 3)],
    low = H.cards(2),
    groves = [];
  {
    const by = new Map();
    for (let i = 0; i < trees; i++) {
      const t = list[i],
        k = (t.k === 5 ? 2 : t.k === 1 || t.k === 2 ? 1 : 0) + 3 * (floor((t.x + HALF) / 512) + 8 * floor((t.z + HALF) / 512));
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(t);
    }
    for (const [k, l] of by) {
      const m = new T.InstancedMesh(low, farMat[k % 3], l.length);
      l.forEach((t, i) => {
        const w = t.k === 1 ? t.h * 0.62 : t.k === 2 ? t.h * 0.3 : t.cw * 1.12;
        m.setMatrixAt(i, M.compose(P.set(t.x, t.y - 0.3, t.z), Q.setFromEuler(E.set(0, t.cry, 0)), S.set(w, t.h * 1.03, w)));
        m.setColorAt(i, tint.setRGB(...t.c));
        (t.far = m), (t.fi = i);
      });
      m.userData.fixed = m.userData.farOnly = true;
      m.computeBoundingSphere();
      m.matrixAutoUpdate = false;
      scene.add(m);
      groves.push(m);
    }
  }
  let R = 100,
    near = 50,
    brush = 62,
    lx = 1e9,
    lz = 0,
    lyaw = 0,
    lzoom = 1;
  const active = new Set(); // árboles que están cayendo
  const around = [];
  function forestUpdate(p, yaw, zoom, dt) {
    let dirty = hypot(p.x - lx, p.z - lz) > 3 || abs(Math.atan2(sin(yaw - lyaw), cos(yaw - lyaw))) > 0.16 || zoom !== lzoom;
    for (const t of around)
      if (t.solid && !!t.solid.fallen !== !!t.down) {
        t.down = t.solid.fallen;
        (t.fall = 0), (t.age = 0);
        if (t.down) {
          active.add(t), t.far.setMatrixAt(t.fi, M.makeScale(0, 0, 0));
          t.far.instanceMatrix.needsUpdate = true;
        }
        dirty = true;
      }
    for (const t of active) {
      if (!t.solid.fallen) {
        active.delete(t);
        continue;
      }
      t.fall < 1 ? (t.fall = min(1, t.fall + dt * 0.95)) : (t.age += dt);
      if (t.age < 5.8) dirty = true;
      else active.delete(t);
    }
    if (!dirty) return;
    (lx = p.x), (lz = p.z), (lyaw = yaw), (lzoom = zoom);
    around.length = 0;
    const n = sets.map(() => [0, 0]),
      far = R * zoom,
      close = near * min(zoom, 1.6),
      fx = -sin(yaw),
      fz = -cos(yaw);
    // Se recalcula cada 3 m: las franjas terminan antes, para que al cambiar ya no quede diferencia.
    fuera.value.set(far * 0.8 - 4, far - 4);
    ralea.value.x = close * 0.45, ralea.value.y = close - 4;
    encoge.value.set(brush * zoom * 0.35, brush * zoom - 4);
    for (let i = max(0, floor((p.x - far + HALF) / GRID)); i <= (p.x + far + HALF) / GRID; i++)
      for (let j = max(0, floor((p.z - far + HALF) / GRID)); j <= (p.z + far + HALF) / GRID; j++)
        for (const t of cells.get(i * 100 + j) || []) {
          const dx = t.x - p.x,
            dz = t.z - p.z,
            d = hypot(dx, dz);
          if (d > far) continue;
          if (t.solid) around.push(t);
          if (t.k === 3 && d > brush * zoom) continue;
          // Atrás de la cámara solo lo cercano, por la sombra que tira.
          if (d > 26 && dx * fx + dz * fz < d * 0.1) continue;
          const s = sets[t.k],
            lod = d < close && n[t.k][0] < CAP[0] ? 0 : 1,
            m = lod ? s.lo : s.hi;
          if (lod && n[t.k][1] >= CAP[1]) continue;
          if (t.down && t.age >= 5.7) continue;
          const at = n[t.k][lod]++,
            sink = t.down ? clamp((t.age - 4.5) / 1.2) : 0,
            k = 1 - sink;
          let pre = null;
          if (t.down) {
            pre = new T.Matrix4().makeTranslation(t.x, t.y - sink * 1.1, t.z).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(t.fall * t.fall * 1.5, t.solid.fallYaw || 0, 0, 'YXZ')));
          }
          const place = (y, w, h, a) => {
            pre ? M.compose(P.set(0, y, 0), Q.setFromEuler(E.set(0, a, 0)), S.set(w * k, h * k, w * k)).premultiply(pre) : M.compose(P.set(t.x, t.y + y, t.z), Q.setFromEuler(E.set(0, a, 0)), S.set(w, h, w));
            return M;
          };
          m.setMatrixAt(at, place(t.stem, t.cw, t.h - t.stem, t.cry));
          m.setColorAt(at, tint.setRGB(...t.c));
          if (s.trunks) s.trunks[lod].setMatrixAt(at, place(-0.2, t.w, t.h * 0.59, t.ry));
        }
    sets.forEach((s, k) => {
      s.hi.count = n[k][0];
      s.lo.count = n[k][1];
      if (s.limbs) s.limbs.count = n[k][0];
      if (s.trunks) (s.trunks[0].count = n[k][0]), (s.trunks[1].count = n[k][1]);
      for (const m of [s.hi, s.lo, ...(s.trunks || [])]) {
        m.visible = m.count > 0;
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, m.count * 16);
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    });
  }
  // Partida nueva: todos de pie.
  function regrow() {
    active.clear();
    for (let i = 0; i < trees; i++) {
      const t = list[i];
      if (!t.down) continue;
      t.down = false;
      const w = t.k === 1 ? t.h * 0.62 : t.k === 2 ? t.h * 0.3 : t.cw * 1.12;
      t.far.setMatrixAt(t.fi, M.compose(P.set(t.x, t.y - 0.3, t.z), Q.setFromEuler(E.set(0, t.cry, 0)), S.set(w, t.h * 1.03, w)));
      t.far.instanceMatrix.needsUpdate = true;
    }
    lx = 1e9;
  }

  // ---------- Objetos de Blender ----------
  for (const g of [base, costa, ciudad, campo, obrasBin]) abrirGrupo(g);
  // Las piezas de las obras las dibuja obrador.js según cómo va cada una.
  const fijos = library.filter((o) => o.obra === undefined);
  abrirCalcos(new Blob([calcos], { type: 'image/webp' }));
  const lot = new LoteLib(scene, fijos, { alcance: mobile ? 0.62 : 1, sombras: mobile ? 1 : 2 }),
    copyOf = new Map(),
    count = new Map();
  for (const o of fijos) {
    const i = count.get(o.k) || 0;
    count.set(o.k, i + 1);
    const c = lot.tipos.find((t) => t.k === o.k).copias[i];
    for (const s of o.solids) copyOf.set(s, c);
  }
  // Para la sombra lejana, que se calcula una sola vez: los grandes, en su versión simple.
  const ghosts = [];
  for (const t of lot.tipos) {
    const [a, b, c] = PROPS[t.k].medidas;
    if (a * b * c < 14) continue;
    const m = new T.InstancedMesh(moldeLib(t.k, 2), materialLib(), t.copias.length);
    t.copias.forEach((o, i) => m.setMatrixAt(i, o.m));
    m.userData.fixed = m.userData.farOnly = true;
    m.visible = false;
    scene.add(m);
    ghosts.push(m);
  }
  const wheels = library.filter((o) => o.k === 'molino').map((o) => {
    const m = new T.Mesh(moldeLib('molino_aspas', 0), materialLib()),
      [ex, ey, ez] = PROPS.molino.puntos.eje[0],
      g = new T.Group();
    g.position.set(o.x, o.y, o.z), (g.rotation.y = o.giro), m.position.set(ex, ey, ez);
    m.castShadow = true;
    g.add(m), scene.add(g);
    return m;
  });
  // Cables de alta tensión: cuelgan entre columna y columna.
  {
    const pts = [],
      hang = library.filter((o) => o.k === 'alta_tension').sort((a, b) => a.z - b.z);
    hang.forEach((a, i) => {
      const b = hang.slice(i + 1).find((q) => abs(q.x - a.x) < 60 && q.z - a.z < 260);
      if (!b) return;
      for (const [cx, cy] of PROPS.alta_tension.puntos.cable) {
        const s = Math.sign(cos(a.giro)) || 1,
          q = Math.sign(cos(b.giro)) || 1,
          N = 14,
          len = hypot(b.x - a.x, b.z - a.z),
          sag = len * 0.035,
          f = (t) => [mix(a.x + cx * s, b.x + cx * q * (s === q ? 1 : -1), t), mix(a.y + cy, b.y + cy, t) - 4 * sag * t * (1 - t), mix(a.z, b.z, t)];
        for (let k = 0; k < N; k++) pts.push(...f(k / N), ...f((k + 1) / N));
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x23272a, transparent: true, opacity: 0.75 })));
  }

  // ---------- Barcos de suministros ----------
  // Uno por bando. Llega costeando, atraca en la punta del muelle, descarga y sigue de largo.
  const ships = piers.map((q) => {
    const g = barco();
    g.visible = false;
    scene.add(g);
    return { g, q, crates: g.children.filter((m) => m.name === 'carga') };
  });
  const berth = (q, t) => {
    const s = shipAt(t);
    if (!s) return null;
    const k = s.turn ? -s.d : s.d;
    return [q.x - q.side * (6 + s.d * 0.3), q.z + q.side * k];
  };
  let tide = -1,
    goal = null, // alcance del bosque al que se llega de a poco
    low4 = 300;
  function sail(sea, t, dt, p) {
    if (tide < 0 || abs(sea - tide) > 0.6) tide = sea;
    else tide += dt + (sea - tide) * min(1, dt * 2);
    for (const { g, q, crates } of ships) {
      const a = berth(q, tide),
        b = a && berth(q, tide + 0.4);
      g.visible = !!b && hypot(a[0] - p.x, a[1] - p.z) < 1600;
      if (!g.visible) continue;
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        run = hypot(dx, dz) / 0.4;
      if (run > 0.15) g.userData.yaw = Math.atan2(-dx, -dz);
      const base = q.side > 0 ? 0 : PI,
        want = run > 0.15 ? g.userData.yaw : base;
      let r = Math.atan2(sin(want - g.rotation.y), cos(want - g.rotation.y));
      g.rotation.y += r * min(1, dt * 1.2);
      // Se mece con el mar, más andando que amarrado.
      g.rotation.x = 0.012 * sin(t * 0.7) - min(0.02, run * 0.0012);
      g.rotation.z = 0.02 * sin(t * 0.53 + q.side);
      g.position.set(a[0], 0.08 * sin(t * 0.9 + q.side), a[1]);
      for (const m of crates) m.visible = tide < SUPPLY.dock + 6;
    }
  }
  const look = new T.Vector3();
  let zoomWas = 1;
  return {
    // Las sombras fijas ya se calcularon: las copias que solo servían para eso se van.
    baked() {
      for (const m of ghosts) m.removeFromParent(), m.dispose();
    },
    sail,
    // Pallets del depósito de un sector: n de 0 a 3.
    pile(i, n) {
      depots[i].pile.forEach((it, k) => {
        const c = copyOf.get(it.solids[0]);
        c.whole ??= c.m.clone();
        c.m = k < n ? c.whole.clone() : new T.Matrix4().makeScale(0, 0, 0).setPosition(it.x, -50, it.z);
      });
      lot.ultima.x = 1e9;
    },
    crush(s) {
      const c = copyOf.get(s);
      if (!c || c.whole) return;
      c.whole = c.m.clone();
      c.m.multiply(M.makeScale(1.05, 0.1, 1.05));
      lot.ultima.x = 1e9;
    },
    mend() {
      for (const c of copyOf.values()) if (c.whole) (c.m = c.whole), (c.whole = null);
      lot.ultima.x = 1e9;
      regrow();
    },
    setTier(q) {
      goal = [[58, 78, 105, 140][q] * (mobile ? 0.85 : 1), [30, 40, 52, 66][q], [52, 62, 76, 90][q]];
      if (!time.value) [R, near, brush] = goal;
      low4 = q === 0 ? 200 : 300;
      ralea.value.z = [0.6, 0.85, 1, 1][q], ralea.value.w = [0.3, 0.42, 0.55, 0.7][q];
      lx = 1e9;
      for (const s of sets) s.full.setDrawRange(0, parte(s.full, [0.6, 0.85, 1, 1][q])), s.sparse.setDrawRange(0, parte(s.sparse, [0.3, 0.42, 0.55, 0.7][q]));
      lot.alcance = [0.5, 0.65, 0.85, 1][q] * (mobile ? 0.8 : 1);
      lot.ultima.x = 1e9;
    },
    update(t, dt, cam) {
      time.value = t;
      const p = cam.position,
        zoom = min(3, max(1, 60 / max(12, cam.fov)));
      cam.getWorldDirection(look);
      for (const q of patches) {
        const d = max(abs(q.x - p.x), abs(q.z - p.z)) - PATCH / 2,
          on = d < (mobile ? low4 : 430) + (q.near ? 25 : 0);
        if (on !== q.near) (q.near = on), (q.m.geometry = q.lod[on ? 0 : 1]);
      }
      for (const b of blocks) {
        const on = max(abs(b.x - p.x), abs(b.z - p.z)) - PATCH > (mobile ? 330 : 700) * zoom - (b.on ? 30 : 0);
        if (on === b.on) continue;
        b.m.visible = b.on = on;
        for (const q of b.parts) q.m.visible = !on;
      }
      for (const w of ways) w.m.visible = hypot(w.c.x - p.x, w.c.z - p.z) - w.r < (mobile ? 270 : 400);
      if (goal) {
        const go = (a, b) => a + max(-dt * 9, min(dt * 9, b - a));
        (R = go(R, goal[0])), (near = go(near, goal[1])), (brush = go(brush, goal[2]));
        lx = 1e9;
        if (R === goal[0] && near === goal[1] && brush === goal[2]) goal = null;
      }
      forestUpdate(p, Math.atan2(-look.x, -look.z), zoom, dt);
      const reach = lot.alcance;
      lot.alcance = reach * zoom;
      lot.actualizar(p, abs(zoom - zoomWas) > 0.05);
      lot.alcance = reach;
      zoomWas = zoom;
      wheels.forEach((w, i) => (w.rotation.z = t * (0.7 + 0.1 * i)));
    },
  };
}
export const surfaceOf = (x, z) => (paved(x, z) && roadNear(x, z) < 0.3 ? 'asfalto' : roadNear(x, z) < 0.6 ? 'piedra' : height(x, z) < waterAt(x, z) + 1.6 ? 'barro' : forest(x, z) > 0.5 ? 'tierra' : 'cesped');
