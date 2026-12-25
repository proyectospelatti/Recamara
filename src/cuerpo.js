// Cuerpo del soldado hecho en Blender (blender/soldado.py). Una sola malla por nivel de detalle,
// con pesos suaves: codos, rodillas, hombros y cintura doblan sin cortes.
import * as T from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import raw from './modelos/soldado.bin';
import { gastar } from './memoria.js';

let head = null,
  data = null;
function open() {
  if (head) return;
  const bytes = unzlibSync(raw),
    n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  data = bytes.slice(4 + n).buffer;
  gastar(raw);
}
// Colores por bando: [oliva, árido].
const DYE = {
  cloth: [0xffffff, 0xffffff],
  web: [0x535c42, 0x8b7a5d],
  trim: [0x3f4632, 0x6c5d47],
  band: [0x3099bd, 0xe8752a],
  leather: [0x4a4334, 0x64553f],
  velcro: [0x464f36, 0x786a51],
  edge: [0x8e926f, 0xc8b18c],
  black: [0x222622, 0x25231f],
  rubber: [0x30322e, 0x3a342b],
  steel: [0x494a43, 0x54503f],
  mask: [0x2c302a, 0x3b3329],
  scarf: [0x86795a, 0x5f5240],
  skin: [0xa07d66, 0xa07d66],
  glass: [0x131b20, 0x1b140c],
  lens: [0x2f86a6, 0xe07a24], // lente espejada con el color del bando
};
// Pose en la que se modeló: por hueso, la inversa de su matriz (lleva del cuerpo al hueso).
export function restInverses() {
  open();
  return head.reposo.map((r) => new T.Matrix4().set(r[0], r[3], r[6], r[9], r[1], r[4], r[7], r[10], r[2], r[5], r[8], r[11], 0, 0, 0, 1).invert());
}
export function bodyGeometry(team, level) {
  open();
  const [o1, nv, o2, ni] = head.niveles[level],
    p = new Int16Array(data, o1, nv * 5),
    n = new Int8Array(data, o1 + nv * 10, nv * 3),
    e = new Uint8Array(data, o1 + nv * 13, nv * 5),
    pos = new Float32Array(nv * 3),
    rest = new Float32Array(nv * 3),
    uv = new Float32Array(nv * 2),
    col = new Float32Array(nv * 3),
    stuff = new Uint8Array(nv * 4),
    ids = new Uint8Array(nv * 4),
    w = new Uint8Array(nv * 4),
    inv = restInverses(),
    v = new T.Vector3(),
    dye = head.colores.map((c) => new T.Color((DYE[c] ?? DYE.trim)[team]));
  for (let i = 0; i < nv; i++) {
    v.set(p[i * 5] / 16000, p[i * 5 + 1] / 16000, p[i * 5 + 2] / 16000).toArray(pos, i * 3);
    uv[i * 2] = p[i * 5 + 3] / 30000;
    uv[i * 2 + 1] = p[i * 5 + 4] / 8000;
    let [ao, c, b0, b1, k] = [e[i * 5], e[i * 5 + 1], e[i * 5 + 2], e[i * 5 + 3], e[i * 5 + 4]];
    // En la pose de modelado la manga roza el muslo: ese vértice no debe seguir a la pierna, o al
    // levantar el brazo queda una punta de tela estirada.
    const armBone = (b) => b >= 9 && b <= 14,
      legBone = (b) => b >= 3 && b <= 8;
    if ((armBone(b0) && legBone(b1)) || (armBone(b1) && legBone(b0))) k = armBone(b0) ? 255 : 0;
    const // Sombra de contacto: el hueco entre el equipo y la tela queda más oscuro.
      shade = 0.2 + 0.95 * Math.pow(ao / 255, 1.25);
    col.set([dye[c].r * shade, dye[c].g * shade, dye[c].b * shade], i * 3);
    stuff.set(head.stuff[c], i * 4);
    // El hueso dominante va primero: el material lo usa para saber qué parte es.
    ids.set(k >= 128 ? [b0, b1, 0, 0] : [b1, b0, 0, 0], i * 4);
    w.set(k >= 128 ? [k, 255 - k, 0, 0] : [255 - k, k, 0, 0], i * 4);
    v.applyMatrix4(inv[k >= 128 ? b0 : b1]).toArray(rest, i * 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(new Int8Array(n), 3, true));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setAttribute('rest', new T.BufferAttribute(rest, 3));
  g.setAttribute('stuff', new T.BufferAttribute(stuff, 4));
  g.setAttribute('skinIndex', new T.BufferAttribute(ids, 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(w, 4, true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(data, o2, ni), 1));
  return g;
}
