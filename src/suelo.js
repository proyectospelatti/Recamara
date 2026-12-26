// Dibuja el terreno de relieve.js: una sola malla con todos los puntos y la lista de triángulos que hace falta desde donde
// está la cámara. La luz sale de una textura con la inclinación de cada punto, así que con menos triángulos se ve igual.
import * as T from 'three';
import { crearRelieve, cuerda, torsion, BLOQUE } from './relieve.js';
const { abs, min, max, hypot, cos, PI, round } = Math;
// Textura con la inclinación (x, z) de cada punto, suavizada entre ellos.
export function inclinacion(cols, rows, normal, vuelta = false) {
  const d = new Uint16Array(cols * rows * 2);
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const [x, , z] = normal(i, j);
      d[k++] = T.DataUtils.toHalfFloat(x);
      d[k++] = T.DataUtils.toHalfFloat(z);
    }
  const t = new T.DataTexture(d, cols, rows, T.RGFormat, T.HalfFloatType);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.generateMipmaps = false;
  if (vuelta) t.wrapS = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
// En el sombreador: gWn, la inclinación leída de la textura en at (0 a 1 de punta a punta), y la luz que la usa.
export const LEE_NORMAL = (at) => `vec2 gI=texture2D(inclina,${at}).rg;gWn=vec3(gI.x,sqrt(max(0.,1.-dot(gI,gI))),gI.y);`;
export const USA_NORMAL = '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(gWn,0.)).xyz);nonPerturbedNormal=normal;';

// cols × rows puntos cada paso metros, desde (-lx, -lz). angulo: cuánto se puede correr el piso, en metros por metro de
// distancia. cuida(x, z): dónde el dibujo no puede correrse casi nada (multiplica el error).
export function tenderSuelo(scene, mat, { cols, rows, paso, lx, lz, height, normal, angulo, cuida }) {
  const n = cols * rows,
    H = new Float32Array(n),
    pos = new Float32Array(n * 3),
    nor = new Int8Array(n * 4),
    uv = new Uint16Array(n * 2);
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < cols; i++, k++) {
      const x = i * paso - lx,
        z = j * paso - lz,
        q = normal(i, j);
      pos[k * 3] = x;
      pos[k * 3 + 1] = H[k] = height(x, z);
      pos[k * 3 + 2] = z;
      for (let a = 0; a < 3; a++) nor[k * 4 + a] = round(q[a] * 127);
      uv[k * 2] = round((i / (cols - 1)) * 65535);
      uv[k * 2 + 1] = round((j / (rows - 1)) * 65535);
    }
  const recta = cuerda(H),
    peso = cuida && Float32Array.from({ length: n }, (_, k) => cuida(pos[k * 3], pos[k * 3 + 2])),
    R = crearRelieve({ cols, rows, paso, alabeo: torsion(H), desvio: peso ? (i, a, b) => recta(i, a, b) * peso[i] : recta }),
    grande = n > 65535,
    Tipo = grande ? Uint32Array : Uint16Array,
    geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.BufferAttribute(nor, 4, true));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2, true));
  geo.boundingSphere = new T.Sphere(new T.Vector3(), hypot(lx, lz) + 400);
  const m = new T.Mesh(geo, mat);
  m.receiveShadow = true;
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.renderOrder = 5; // el suelo, después de todo lo que lo tapa
  m.name = 'suelo';
  scene.add(m);
  let lista = null,
    x = 1e9,
    z = 1e9,
    k = 0,
    rumbo = 9,
    abre = 0;
  const sale = (a, cuantos) => {
    let ix = geo.index;
    if (!ix || ix.array.length < cuantos) {
      ix = new T.BufferAttribute(new Tipo(Math.ceil((cuantos * 1.35) / 3) * 3), 1);
      ix.setUsage(T.DynamicDrawUsage);
      // El tamaño de un buffer no se cambia: el viejo se suelta y se arma otro.
      if (geo.index) geo.dispose();
      geo.setIndex(ix);
    }
    return ix;
  };
  // En un mapa grande no se mandan los bloques que quedaron atrás.
  const manda = (yaw, fov) => {
    const [a, total, inicio] = lista,
      ix = sale(a, total);
    let q = 0;
    if (!grande) ix.array.set(a.subarray(0, (q = total)));
    else {
      const lado = BLOQUE * paso,
        nx = (cols - 1) / BLOQUE,
        dx = -Math.sin(yaw),
        dz = -Math.cos(yaw),
        borde = cos(min(PI, (fov * PI) / 360 + 0.75));
      for (let b = 0; b + 1 < inicio.length; b++) {
        const bx = ((b % nx) + 0.5) * lado - lx - x,
          bz = (Math.floor(b / nx) + 0.5) * lado - lz - z,
          d = hypot(bx, bz);
        if (d > lado * 1.6 && bx * dx + bz * dz < borde * d - lado * 0.75) continue;
        ix.array.set(a.subarray(inicio[b], inicio[b + 1]), q);
        q += inicio[b + 1] - inicio[b];
      }
      // Medias celdas sueltas de las juntas: van todas.
      ix.array.set(a.subarray(inicio.at(-1), total), q);
      q += total - inicio.at(-1);
    }
    ix.clearUpdateRanges();
    ix.addUpdateRange(0, q);
    ix.needsUpdate = true;
    geo.setDrawRange(0, q);
  };
  return {
    mesh: m,
    // lupa: cuánto acerca la mira. yaw: hacia dónde mira la cámara; ancho: su campo de visión horizontal, en grados.
    update(p, yaw, lupa = 1, ancho = 90) {
      const nk = min(4, max(1, round(lupa * 2) / 2)) / angulo,
        corrido = hypot(p.x - x, p.z - z) > 7 || nk !== k,
        giro = grande && (abs(Math.atan2(Math.sin(yaw - rumbo), Math.cos(yaw - rumbo))) > 0.5 || abs(ancho - abre) > 25);
      if (!corrido && !giro) return;
      if (corrido) {
        x = p.x;
        z = p.z;
        k = nk;
        lista = R.elegir((x + lx) / paso, (z + lz) / paso, k);
      }
      rumbo = yaw;
      abre = ancho;
      manda(yaw, ancho);
    },
  };
}
