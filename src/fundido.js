// Cambios de detalle que no se notan: nada aparece, desaparece ni cambia de forma de golpe.
// - Copas: las hojas que la versión de lejos no tiene se esfuman en su lugar con la distancia, sin moverse; cuando se
//   cambia de malla ya son iguales.
// - Objetos y árboles lejanos: las dos versiones se cruzan punto por punto en una franja, sin que ninguna falte.
import * as T from 'three';
const NOISE = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))';

// Cuántas hojas de más (fracción) están achicándose a la vez. La malla de lejos tiene que incluirlas: parte(k).
const MARGEN = 0.35;
export const parte = (g, k) => 6 * Math.floor((g.index.count * Math.min(1, k * (1 + MARGEN))) / 6);
// Lugar de cada hoja en el orden de dibujo (0 a 1): las últimas son las que faltan de lejos.
export function rankLeaves(geo) {
  if (geo.attributes.puesto) return geo;
  const ix = geo.index,
    rank = new Float32Array(geo.attributes.position.count);
  for (let i = 0; i < ix.count; i++) rank[ix.getX(i)] = (6 * Math.floor(i / 6)) / ix.count;
  geo.setAttribute('puesto', new T.BufferAttribute(rank, 1));
  return geo;
}
// ralea: { value: Vector4 } = desde y hasta qué distancia se ralea, fracción de hojas de cerca y de lejos.
// fuera: { value: Vector2 } (opcional) = franja donde se funde y la reemplaza la tarjeta lejana.
// encoge: { value: Vector2 } (opcional) = franja donde se achica hasta el suelo.
export function thinning(mat, { ralea, fuera, encoge }) {
  const was = mat.onBeforeCompile,
    key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    was?.call(mat, s, r);
    s.uniforms.ralea = ralea;
    if (fuera) s.uniforms.fuera = fuera;
    if (encoge) s.uniforms.encoge = encoge;
    s.vertexShader =
      'attribute float puesto;uniform vec4 ralea;' + (fuera ? 'varying float vLejos;' : '') + (encoge ? 'uniform vec2 encoge;' : '') + 'varying float vHoja;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float lejosDe=distance(instanceMatrix[3].xz,cameraPosition.xz);
        ${fuera ? 'vLejos=lejosDe;' : ''}
        // La hoja que le toca irse se esfuma punto por punto donde está: si se achicara, al acercarse se la vería crecer.
        float corte=mix(ralea.z,ralea.w,clamp((lejosDe-ralea.x)/(ralea.y-ralea.x),0.,1.))*${(1 + MARGEN).toFixed(2)};
        vHoja=clamp((corte-puesto)/(corte*${(MARGEN / (1 + MARGEN)).toFixed(4)})*2.5-.75,0.,1.);
        transformed*=step(.001,vHoja);
        ${encoge ? 'transformed*=1.-smoothstep(encoge.x,encoge.y,lejosDe);' : ''}`,
      );
    s.fragmentShader = 'varying float vHoja;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(vHoja<=${NOISE})discard;`);
    if (fuera)
      s.fragmentShader =
        'uniform vec2 fuera;varying float vLejos;\n' +
        s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(smoothstep(fuera.x,fuera.y,vLejos)>${NOISE})discard;`);
  };
  mat.customProgramCacheKey = () => (key?.() || '') + ' ralea' + (fuera ? ' f' : '') + (encoge ? ' e' : '');
  return mat;
}
// La tarjeta lejana entra en la misma franja, con los puntos que la otra deja.
export function arriving(mat, fuera) {
  const was = mat.onBeforeCompile,
    key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    was?.call(mat, s, r);
    s.uniforms.fuera = fuera;
    s.vertexShader =
      'uniform vec2 fuera;varying float vLejos;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLejos=distance(instanceMatrix[3].xz,cameraPosition.xz);transformed*=step(fuera.x,vLejos);');
    s.fragmentShader =
      'uniform vec2 fuera;varying float vLejos;\n' +
      s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(smoothstep(fuera.x,fuera.y,vLejos)<=${NOISE})discard;`);
  };
  mat.customProgramCacheKey = () => (key?.() || '') + ' llega';
  return mat;
}

// ---------- Objetos con niveles (LoteLib) ----------
// Cada malla lleva sus límites en un atributo que no cambia: entra de x a y, se va de z a w. Sin él, se ve entera.
export const CRUCE = 0.16; // ancho de la franja, en fracción de la distancia del cambio
export function bandGeometry(geo) {
  const g = new T.BufferGeometry();
  for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
  g.setIndex(geo.index);
  for (const q of geo.groups) g.addGroup(q.start, q.count, q.materialIndex);
  const a = new T.InstancedBufferAttribute(new Float32Array(4), 4, false, 1e6);
  a.setUsage(T.DynamicDrawUsage);
  g.setAttribute('tramo', a);
  return g;
}
export function setBand(mesh, from, to) {
  const a = mesh.geometry.attributes.tramo;
  a.setXYZW(0, from ? from * (1 - CRUCE) : -2, from || -1, to * (1 - CRUCE), to);
  a.needsUpdate = true;
}
export const BAND_VERTEX = 'attribute vec4 tramo;flat varying vec2 vTramo;\n';
export const BAND_AT = `vTramo=vec2(1.,0.);
  #ifdef USE_INSTANCING
    if(tramo.w>1.5){float d=distance((modelMatrix*instanceMatrix[3]).xz,cameraPosition.xz);vTramo=vec2(smoothstep(tramo.x,tramo.y,d),smoothstep(tramo.z,tramo.w,d));}
  #endif`;
export const BAND_FRAGMENT = 'flat varying vec2 vTramo;\n';
export const BAND_CUT = `{float n=${NOISE};if(vTramo.x<=n&&vTramo.x<1.||vTramo.y>n)discard;}`;
