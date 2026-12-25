// Soltar lo que ya no hace falta. En un teléfono de 2 GB, Android cierra el juego si ocupa demasiado, y muchas cosas
// quedaban dos veces: en la memoria y en la placa de video, o comprimidas y ya abiertas.
const nav = globalThis.navigator,
  tactil = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
export const gigas = tactil ? nav?.deviceMemory || 4 : 8;
export const justito = gigas <= 2;
// Textura hecha con datos: apenas la tiene la placa, se suelta la copia. Si se pierde la placa, el juego se carga de nuevo.
export function unaVez(tex) {
  const was = tex.onUpdate;
  tex.onUpdate = (t) => {
    was?.call(tex, t);
    const im = tex.source.data;
    if (im?.data) {
      // Unos 256 puntos salteados, para quien pregunte de qué color es (lejos.js).
      const paso = 4 * Math.max(1, Math.floor(im.data.length / 1024)),
        pocos = (tex.userData.puntos = new Uint8Array(1024));
      for (let i = 0, k = 0; k < 1024 && i + 3 < im.data.length; i += paso) for (let q = 0; q < 4; q++) pocos[k++] = im.data[i + q];
      tex.source.data = { data: null, width: im.width, height: im.height, depth: im.depth };
    }
    tex.onUpdate = was;
  };
  return tex;
}
// Datos de una malla que nadie vuelve a leer: apenas los tiene la placa, se suelta la copia.
export function enPlaca(attr) {
  attr.onUpload(function () {
    this.array = null;
  });
  return attr;
}
// Una malla entera que solo se dibuja: se mide y se suelta toda.
export function soltar(geo) {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  for (const k in geo.attributes) enPlaca(geo.attributes[k]);
  if (geo.index) enPlaca(geo.index);
  return geo;
}
// Archivo comprimido que ya se abrió y no se vuelve a leer: se vacía.
export function gastar(bytes) {
  try {
    if (bytes?.buffer?.byteLength && bytes.byteLength === bytes.buffer.byteLength) structuredClone(bytes.buffer, { transfer: [bytes.buffer] });
  } catch {}
}
// Muestras por segundo del sonido: abierto ocupa más de 100 MB a 48000. Un celular común no pierde nada audible a 32000.
export const muestras = justito ? 24000 : tactil && gigas <= 4 ? 32000 : 0;
