// Postproceso para PC (calidad ALTA y ULTRA): la escena se dibuja con rango alto de luz y después
// se le suma oclusión de contacto (rincones y pies de las paredes), resplandor de lo muy brillante
// y un revelado suave de color. En el celular no se usa.
import * as T from 'three';

// En los bordes suavizados la tarjeta calcula puntos apenas fuera del triángulo y salen luces imposibles
// (negativas, enormes o sin valor) y opacidades fuera de 0 a 1. Se recortan acá, antes de que el resplandor las agrande.
T.ShaderChunk.opaque_fragment += `
gl_FragColor.rgb=vec3(gl_FragColor.r>0.&&!isnan(gl_FragColor.r)?min(gl_FragColor.r,3.):0.,gl_FragColor.g>0.&&!isnan(gl_FragColor.g)?min(gl_FragColor.g,3.):0.,gl_FragColor.b>0.&&!isnan(gl_FragColor.b)?min(gl_FragColor.b,3.):0.);
gl_FragColor.a=gl_FragColor.a>0.&&!isnan(gl_FragColor.a)?min(gl_FragColor.a,1.):0.;
`;
const VERT = 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms, vertexShader: VERT, fragmentShader: 'precision highp float;in vec2 vUv;out vec4 o;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
// Un solo píxel sin valor (división por cero en una hoja de canto, por ejemplo) se desparramaba con el
// resplandor y dejaba una mancha negra: se descarta antes de mezclarlo con los vecinos.
const SAFE = 'vec3 ok(vec3 c){bvec3 g=greaterThanEqual(c,vec3(0.));bvec3 h=lessThan(c,vec3(64.));return vec3(g.r&&h.r&&!isnan(c.r)?c.r:0.,g.g&&h.g&&!isnan(c.g)?c.g:0.,g.b&&h.b&&!isnan(c.b)?c.b:0.);}\n';
const u = (value) => ({ value });

export function makePost(renderer) {
  let W = 0,
    H = 0,
    tier = 2;
  const half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false },
    main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthBuffer: true, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }),
    ao = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { ...half, type: T.UnsignedByteType })),
    glow = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(4, 4, half)),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    stage = new T.Scene(),
    flat = new T.Camera();
  main.depthTexture.minFilter = main.depthTexture.magFilter = T.NearestFilter;
  quad.frustumCulled = false;
  stage.add(quad);
  const run = (mat, target) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(stage, flat);
  };
  const px = new T.Vector2(),
    proj = new T.Vector4();
  const occl = pass({ depth: u(main.depthTexture), px: u(px), proj: u(proj), nf: u(new T.Vector2()), taps: u(12) }, `
    uniform highp sampler2D depth;uniform vec2 px,nf;uniform vec4 proj;uniform int taps;
    float Z(vec2 q){float d=texture(depth,q).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
    vec3 P(vec2 q){float z=Z(q);return vec3((q*2.-1.)*proj.xy*z,-z);}
    void main(){
      // A mitad de tamaño, el centro de cada punto cae justo entre dos de la profundidad y el redondeo elegía cualquiera: en
      // algunas filas la normal salía torcida y aparecía una franja oscura fija en la pantalla. Se lee siempre en el centro.
      vec2 u=(floor(vUv/px+.25)+.5)*px;
      vec3 p=P(u);float z=-p.z;if(z>140.){o=vec4(1.,z,0.,1.);return;}
      // Normal con el vecino más parecido, para no ensuciar los bordes.
      vec3 a=P(u+vec2(px.x,0.))-p,b=p-P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y))-p,d=p-P(u-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
      float R=mix(.55,2.2,smoothstep(4.,60.,z)),r=R/(z*proj.y*2.);r=min(r,.16);
      float t=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.28318,s=0.;
      for(int i=0;i<taps;i++){float k=(float(i)+.5)/float(taps),g=t+float(i)*2.39996;vec2 q=u+vec2(cos(g)*proj.y/proj.x,sin(g))*r*k;
        // Fuera de la pantalla no hay profundidad que leer.
        if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;
        vec3 v=P(q)-p;float l=dot(v,v);s+=max(0.,dot(v,n)-.02-.0016*z)/(l+.02*R)*smoothstep(R*R*2.2,0.,l);}
      float f=clamp(1.-s*1.9*R/float(taps),0.,1.);o=vec4(mix(f,1.,smoothstep(80.,140.,z)),clamp(z/140.,0.,1.),0.,1.);}`);
  const blur = pass({ map: u(null), dir: u(new T.Vector2()) }, `
    uniform sampler2D map;uniform vec2 dir;
    void main(){vec4 c=texture(map,vUv);float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 t=texture(map,vUv+dir*float(i));float k=exp(-abs(t.g-c.g)*220.)*(1.-abs(float(i))*.2);s+=t.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}`);
  const bright = pass({ map: u(main.texture), px: u(new T.Vector2()) }, SAFE + `
    uniform sampler2D map;uniform vec2 px;
    vec3 g(vec2 d){vec3 c=min(ok(texture(map,vUv+d*px).rgb),vec3(12.));float l=max(c.r,max(c.g,c.b));return c*max(0.,l-1.02)/max(l,.001)/(1.+l*.12);}
    void main(){o=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.);}`);
  const down = pass({ map: u(null), px: u(new T.Vector2()) }, `
    uniform sampler2D map;uniform vec2 px;
    void main(){vec3 c=texture(map,vUv).rgb*4.;c+=texture(map,vUv+px).rgb+texture(map,vUv-px).rgb+texture(map,vUv+vec2(px.x,-px.y)).rgb+texture(map,vUv-vec2(px.x,-px.y)).rgb;o=vec4(c/8.,1.);}`);
  const up = pass({ map: u(null), px: u(new T.Vector2()) }, `
    uniform sampler2D map;uniform vec2 px;
    void main(){vec3 c=vec3(0.);c+=texture(map,vUv+vec2(-2.,0.)*px).rgb+texture(map,vUv+vec2(2.,0.)*px).rgb+texture(map,vUv+vec2(0.,2.)*px).rgb+texture(map,vUv+vec2(0.,-2.)*px).rgb;c+=2.*(texture(map,vUv+px).rgb+texture(map,vUv-px).rgb+texture(map,vUv+vec2(px.x,-px.y)).rgb+texture(map,vUv-vec2(px.x,-px.y)).rgb);o=vec4(c/12.*.72,1.);}`);
  up.blending = T.AdditiveBlending;
  up.transparent = true;
  const show = pass({ map: u(main.texture), ao: u(ao[0].texture), glow: u(glow[0].texture), px: u(px), sun: u(new T.Vector3()), aspect: u(1.7) }, SAFE + `
    uniform sampler2D map,ao,glow;uniform vec2 px;uniform vec3 sun;uniform float aspect;
    // Curva de película suave: respeta los tonos medios y dobla solo las luces fuertes.
    vec3 film(vec3 c){vec3 k=max(vec3(0.),c-.62);return min(c,vec3(.62))+.38*(1.-exp(-k/.38));}
    void main(){
      vec3 raw=texture(map,vUv).rgb,c=ok(raw);
      vec3 m=.25*(ok(texture(map,vUv+vec2(px.x,0.)).rgb)+ok(texture(map,vUv-vec2(px.x,0.)).rgb)+ok(texture(map,vUv+vec2(0.,px.y)).rgb)+ok(texture(map,vUv-vec2(0.,px.y)).rgb));
      if(!(raw.r>=0.&&raw.g>=0.&&raw.b>=0.)&&dot(c,c)==0.)c=m;
      c=max(vec3(0.),c+clamp(c-m,vec3(-.05),vec3(.05))*.45);
      float a=texture(ao,vUv).r;
      // En la sombra se nota más que a pleno sol.
      float l=dot(c,vec3(.25,.6,.15));c*=mix(1.,a,mix(.92,.6,smoothstep(.25,.9,l)));
      c+=texture(glow,vUv).rgb*.42;
      if(sun.z>0.){vec2 d=(vUv-sun.xy)*vec2(aspect,1.);c+=vec3(1.,.72,.42)*exp(-dot(d,d)*7.)*.09*sun.z;}
      c=film(c*1.07);
      vec3 s=pow(c,vec3(1./2.2));
      s=mix(s,s*s*(3.-2.*s),.2);float g=dot(s,vec3(.3,.59,.11));s=mix(vec3(g),s,1.1);
      vec2 v=vUv-.5;s*=1.-.34*pow(dot(v,v)*1.7,1.5);
      s+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
      o=vec4(s,1.);}`);
  const spot = new T.Vector3();
  const size = (w, h) => {
    if (w === W && h === H) return;
    W = w;
    H = h;
    main.setSize(w, h);
    ao.forEach((t) => t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
    glow.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    px.set(1 / w, 1 / h);
  };
  return {
    main,
    setTier: (q) => (tier = q),
    // Desde acá la escena se dibuja en el lienzo intermedio.
    begin(w, h) {
      size(w, h);
      renderer.setRenderTarget(main);
    },
    end(cam, lightDir) {
      const auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      const t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
      proj.set(t * cam.aspect, t, 0, 0);
      occl.uniforms.nf.value.set(cam.near, cam.far);
      occl.uniforms.taps.value = tier > 2 ? 20 : 11;
      run(occl, ao[0]);
      blur.uniforms.map.value = ao[0].texture;
      blur.uniforms.dir.value.set(2 / W, 0);
      run(blur, ao[1]);
      blur.uniforms.map.value = ao[1].texture;
      blur.uniforms.dir.value.set(0, 2 / H);
      run(blur, ao[0]);
      bright.uniforms.px.value.set(1 / W, 1 / H);
      run(bright, glow[0]);
      for (let i = 1; i < glow.length; i++) {
        down.uniforms.map.value = glow[i - 1].texture;
        down.uniforms.px.value.set(1 / glow[i - 1].width, 1 / glow[i - 1].height);
        run(down, glow[i]);
      }
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      for (let i = glow.length - 1; i > 0; i--) {
        up.uniforms.map.value = glow[i].texture;
        up.uniforms.px.value.set(0.5 / glow[i].width, 0.5 / glow[i].height);
        run(up, glow[i - 1]);
      }
      renderer.autoClear = clear;
      // Dónde está el sol en la pantalla, para un velo cálido al mirarlo.
      spot.copy(cam.position).addScaledVector(lightDir, 500).project(cam);
      const ahead = spot.z < 1 && Math.abs(spot.x) < 1.6 && Math.abs(spot.y) < 1.6;
      show.uniforms.sun.value.set(spot.x / 2 + 0.5, spot.y / 2 + 0.5, ahead ? 1 : 0);
      show.uniforms.aspect.value = cam.aspect;
      run(show, null);
      renderer.shadowMap.autoUpdate = auto;
    },
  };
}
